-- ════════════════════════════════════════════════════════════════
-- SOUS-TRAITANCE : LE DONNEUR D'ORDRE CHOISIT SON SOUS-TRAITANT (23/12/2026) — peut être relancé.
--   • plus de choix de destinataires : une sous-traitance part à toutes les fleets validées qui peuvent l'assurer
--   • accept_subcontract n'attribue plus la course : elle enregistre une acceptation en attente (offers « pending »)
--   • api_subcontract_assign : le donneur d'ordre attribue la course à une des fleets qui ont accepté
--   • le sous-traitant peut annuler son acceptation tant que rien n'est attribué (driver_withdraw_offer)
-- ride_targets reste utilisée uniquement pour réserver BLAB-DEMO01 au compte de démo des stores.
-- api_subcontract_create et api_fleet_directory restent pour les versions de l'app déjà installées.
-- Prérequis : subcontract_targets.sql, subcontract_push.sql, client_notif_prefs.sql, edge_calls.sql.
-- ════════════════════════════════════════════════════════════════

-- Nom affiché d'une fleet
create or replace function public._fleet_name(p_uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(company_name), ''), nullif(trim(concat_ws(' ', first_name, last_name)), ''), 'Un chauffeur partenaire')
    from profiles where id = p_uid;
$$;
revoke all on function public._fleet_name(uuid) from public, anon, authenticated;

-- ── Visibilité : sous-traitances réservées aux fleets validées ──
drop policy if exists rides_select_scoped on public.rides;
create policy rides_select_scoped on public.rides
  for select to authenticated
  using (
       client_id = auth.uid()
    or driver_id = auth.uid()
    or public._api_admin()
    or (status in ('waiting','offers') and public.is_fleet() and public.fleet_can_serve(vehicle_type, passengers)
        and (not coalesce(is_subcontract, false) or (public.is_validated_fleet() and public.ride_target_ok(id))))
    or public.has_offer_on_ride(id)
  );

create or replace function public.fleets_for_ride(p_ride uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select distinct v.fleet_id from fleet_vehicles v, rides r
   where r.id = p_ride and coalesce(v.active, true) and coalesce(v.status, '') <> 'rejected'
     and (coalesce(r.vehicle_type, '') = '' or v.vehicle_class = any(coalesce(_class_vehicles(r.vehicle_type), array[r.vehicle_type])))
     and _veh_seats(v.seats, v.vehicle_class) >= greatest(coalesce(r.passengers, 1), 1)
     and (not coalesce(r.is_subcontract, false)
          or exists (select 1 from profiles p where p.id = v.fleet_id and p.role = 'driver' and p.fleet_verified = 'validated'))
     and public.ride_target_ok(p_ride, v.fleet_id);
$$;
revoke all on function public.fleets_for_ride(uuid) from public, anon, authenticated;
grant execute on function public.fleets_for_ride(uuid) to service_role;

-- Anciennes versions de l'app : la sélection envoyée est ignorée, la course part à tout le monde
create or replace function public.api_subcontract_create(p jsonb, p_targets uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if coalesce((p ->> 'is_subcontract')::boolean, false) is not true then
    raise exception 'Réservé aux sous-traitances' using errcode = '22023';
  end if;
  return public.api_ride_create(p);
end $$;
revoke all on function public.api_subcontract_create(jsonb, uuid[]) from public, anon;
grant execute on function public.api_subcontract_create(jsonb, uuid[]) to authenticated;

-- ── Accepter : acceptation en attente du choix du donneur d'ordre ──
create or replace function public.accept_subcontract(p_ride uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := _api_uid(); r rides%rowtype;
begin
  if not is_validated_fleet() then
    raise exception 'Votre flotte doit être validée par Bleenr' using errcode = '42501';
  end if;
  if not ride_target_ok(p_ride, uid) then
    raise exception 'Cette sous-traitance ne vous est pas proposée' using errcode = '42501';
  end if;
  if not fleet_assets_ready() then
    raise exception 'Vous devez avoir au moins un véhicule et un chauffeur vérifiés pour accepter une course (documents à jour)' using errcode = '42501';
  end if;
  select * into r from rides where id = p_ride for update;
  if not found or not coalesce(r.is_subcontract, false) or r.client_id = uid or r.status not in ('waiting','offers') then
    return false;
  end if;
  if not fleet_can_serve(r.vehicle_type, r.passengers) then
    raise exception 'Votre flotte n''a pas de véhicule de la gamme demandée avec assez de places' using errcode = '42501';
  end if;
  perform _api_trusted(true);
  insert into offers (ride_id, driver_id, price, status) values (p_ride, uid, r.final_price, 'pending')
  on conflict (ride_id, driver_id) do update
    set price = excluded.price, status = 'pending', outdated_at = null, outdated_reason = null;
  perform _api_trusted(false);
  return true;
end $$;
revoke all on function public.accept_subcontract(uuid) from public, anon;
grant execute on function public.accept_subcontract(uuid) to authenticated;

-- ── Attribuer : le donneur d'ordre choisit une des acceptations ──
create or replace function public.api_subcontract_assign(p_offer uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := _api_uid(); r rides%rowtype; o offers%rowtype; v_ride uuid;
begin
  select ride_id into v_ride from offers where id = p_offer;
  select * into r from rides where id = v_ride for update;   -- même ordre de verrous que accept_subcontract
  if not found or r.client_id <> uid or not coalesce(r.is_subcontract, false) then
    raise exception 'Cette acceptation n''est plus disponible' using errcode = '42501';
  end if;
  if r.status not in ('waiting','offers') then
    raise exception 'Cette course est déjà attribuée ou annulée' using errcode = '42501';
  end if;
  select * into o from offers where id = p_offer for update;
  if not found or o.status <> 'pending' then
    raise exception 'Ce chauffeur a annulé son acceptation' using errcode = '42501';
  end if;
  if o.outdated_at is not null or o.price is distinct from r.final_price then
    raise exception 'La course a changé depuis cette acceptation : le chauffeur doit l''accepter à nouveau' using errcode = '42501';
  end if;
  if not exists (select 1 from profiles where id = o.driver_id and role = 'driver' and fleet_verified = 'validated') then
    raise exception 'Le compte de ce chauffeur n''est plus validé' using errcode = '42501';
  end if;

  perform _api_trusted(true);
  update offers set status = 'accepted' where id = p_offer;
  update offers set status = 'rejected' where ride_id = r.id and id <> p_offer and status = 'pending';
  update rides set status = 'confirmed', driver_id = o.driver_id where id = r.id;   -- push au sous-traitant : notify-drivers
  perform _api_trusted(false);

  perform _api_notify(o.driver_id, 'offer_accepted', 'Course attribuée',
    _fleet_name(uid) || ' vous a attribué la sous-traitance ' || _ride_label(r) || '. Assignez un véhicule et un chauffeur.', r.id);
  perform _send_mail_hook('ride_confirmed_driver', o.driver_id, _ride_mail_data(r) || jsonb_build_object(
    'subcontract', 'yes', 'price', replace(to_char(r.final_price, 'FM999999990.00'), '.', ',') || ' € HTVA'));
  return true;
end $$;
revoke all on function public.api_subcontract_assign(uuid) from public, anon;
grant execute on function public.api_subcontract_assign(uuid) to authenticated;

-- ── Annuler son acceptation (ou retirer son offre sur une course client, inchangé) ──
create or replace function public.driver_withdraw_offer(p_offer uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_ride uuid; v_price numeric; r rides%rowtype; v_left int;
begin
  -- course verrouillée d'abord, comme api_subcontract_assign (annulation et attribution simultanées)
  perform 1 from public.rides where id = (select ride_id from public.offers where id = p_offer and driver_id = auth.uid()) for update;
  delete from public.offers
   where id = p_offer
     and driver_id = auth.uid()
     and status = 'pending'
  returning ride_id, price into v_ride, v_price;

  if v_ride is null then
    return false;                       -- pas son offre, ou déjà acceptée / refusée
  end if;

  select count(*) into v_left from public.offers where ride_id = v_ride and status = 'pending';

  update public.rides
     set status = 'waiting'
   where id = v_ride
     and status = 'offers'
     and v_left = 0;

  select * into r from public.rides where id = v_ride;
  if found and r.client_id is not null and r.status in ('waiting','offers') then
    if coalesce(r.is_subcontract, false) then
      perform _api_notify(r.client_id, 'offer_withdrawn', 'Acceptation annulée',
        _fleet_name(auth.uid()) || ' n''est plus disponible pour votre sous-traitance ' || _ride_label(r) || '.', r.id);
      perform _edge_post('notify-drivers', jsonb_build_object('type', 'SUB_WITHDRAW', 'who', _fleet_name(auth.uid()),
        'record', jsonb_build_object('id', r.id, 'client_id', r.client_id, 'booking_code', r.booking_code)));
      return true;
    end if;
    insert into public.notifications (user_id, type, title, body, ride_id, read)
    values (r.client_id, 'offer_withdrawn', 'Une offre a été retirée',
            'Un chauffeur a retiré son offre sur votre demande ' || coalesce(r.booking_code, '') ||
            case when v_left = 0 then '. Votre demande reste visible par les chauffeurs.'
                 else '. Il vous reste ' || v_left || ' offre' || case when v_left > 1 then 's' else '' end || '.' end,
            r.id, false);
  end if;
  return true;
end $$;
revoke all on function public.driver_withdraw_offer(uuid) from public, anon;
grant execute on function public.driver_withdraw_offer(uuid) to authenticated;

-- ── Acceptation reçue : cloche, e-mail et push au donneur d'ordre (les courses clients gardent « offre reçue ») ──
create or replace function public.trg_offers_client_mails()
returns trigger language plpgsql security definer set search_path = public as $$
declare r rides%rowtype; chg text[] := '{}'; v_who text;
begin
  select * into r from rides where id = new.ride_id;
  if not found or r.client_id is null then return new; end if;

  if tg_op = 'INSERT' then
    -- Offre créée déjà acceptée : pas d'« offre reçue »
    if coalesce(new.status, 'pending') <> 'pending' then return new; end if;
    if coalesce(r.is_subcontract, false) then
      v_who := _fleet_name(new.driver_id);
      perform _api_notify(r.client_id, 'offer_received', 'Sous-traitance acceptée',
        v_who || ' accepte votre sous-traitance ' || _ride_label(r) || '. Choisissez à qui attribuer la course.', r.id);
      perform _send_mail_hook('offer_received', r.client_id, _ride_mail_data(r) || jsonb_build_object(
        'subcontract', 'yes', 'company', v_who, 'price', replace(to_char(r.final_price, 'FM999999990.00'), '.', ',') || ' € HTVA'));
      perform _edge_post('notify-drivers', jsonb_build_object('type', 'SUB_ACCEPT', 'who', v_who,
        'record', jsonb_build_object('id', r.id, 'client_id', r.client_id, 'booking_code', r.booking_code)));
      return new;
    end if;
    -- Nouvelle offre (prix TVAC affiché au client)
    perform _send_mail_hook('offer_received', r.client_id, _ride_mail_data(r) ||
      jsonb_build_object('price', replace(to_char(round(coalesce(new.price,0) * 1.06, 2), 'FM999999990.00'), '.', ',') || ' €'));
    -- Notification dans l'application (cloche) — met aussi l'écran du client à jour
    insert into notifications (user_id, type, title, body, ride_id, read)
    values (r.client_id, 'offer_received', 'Nouvelle offre reçue',
            'Un chauffeur vous propose ' || replace(to_char(round(coalesce(new.price,0) * 1.06, 2), 'FM999999990.00'), '.', ',') ||
            ' € TVAC pour votre demande ' || coalesce(r.booking_code, '') || '.',
            r.id, false);
    return new;
  end if;

  -- Véhicule / chauffeur modifiés sur une mission attribuée
  if new.status = 'accepted' and r.status in ('confirmed','active') then
    if new.vehicle_id is distinct from old.vehicle_id then chg := array_append(chg, 'véhicule'); end if;
    if new.fleet_driver_id is distinct from old.fleet_driver_id then chg := array_append(chg, 'chauffeur'); end if;
    if array_length(chg, 1) > 0 then
      perform _send_mail_hook('assignment_changed', r.client_id,
        _ride_mail_data(r) || _ride_assignment_data(r.id) ||
        jsonb_build_object('changes', array_to_string(chg, ' et ')));
    end if;
  end if;
  return new;
end $$;

create or replace function public.trg_offers_client_updates()
returns trigger language plpgsql security definer set search_path = public as $$
declare r rides%rowtype; o offers%rowtype; v_price text;
begin
  if tg_op = 'DELETE' then o := old; else o := new; end if;
  select * into r from rides where id = o.ride_id;
  if not found or r.client_id is null then return null; end if;

  -- Véhicule / chauffeur modifiés sur une mission attribuée → cloche (l'e-mail part de offers_client_mails)
  if tg_op = 'UPDATE' and new.status = 'accepted' and r.status in ('confirmed','active')
     and (new.vehicle_id is distinct from old.vehicle_id or new.fleet_driver_id is distinct from old.fleet_driver_id) then
    perform _api_notify(r.client_id, 'assignment_changed', 'Votre course a été mise à jour',
      'Le transporteur a modifié ' ||
      case when new.vehicle_id is distinct from old.vehicle_id and new.fleet_driver_id is distinct from old.fleet_driver_id then 'le véhicule et le chauffeur'
           when new.vehicle_id is distinct from old.vehicle_id then 'le véhicule' else 'le chauffeur' end ||
      ' de votre course ' || coalesce(r.booking_code, '') || '.', r.id);
    return null;
  end if;
  if r.status not in ('waiting','offers') then return null; end if;
  if coalesce(r.is_subcontract, false) then return null; end if;   -- prix fixe ; annulation : driver_withdraw_offer
  v_price := replace(to_char(round(coalesce(o.price,0) * 1.06, 2), 'FM999999990.00'), '.', ',') || ' €';

  if tg_op = 'UPDATE' then
    if old.status <> 'pending' or new.status <> 'pending'
       or (new.price is not distinct from old.price and new.message is not distinct from old.message) then
      return null;
    end if;
    perform _api_notify(r.client_id, 'offer_updated', 'Offre mise à jour',
      'Un chauffeur a modifié son offre sur votre demande ' || coalesce(r.booking_code, '') || ' : ' || v_price || ' TVAC.', r.id);
    perform _send_mail_hook('offer_updated', r.client_id, _ride_mail_data(r) ||
      jsonb_build_object('price', v_price, 'action', 'updated'));
  elsif old.status = 'pending' then
    -- retrait : la cloche est envoyée par driver_withdraw_offer
    perform _send_mail_hook('offer_updated', r.client_id, _ride_mail_data(r) ||
      jsonb_build_object('price', v_price, 'action', 'withdrawn'));
  end if;
  return null;
end $$;

notify pgrst, 'reload schema';
