-- Inscription : le profil n'est créé qu'une fois le code validé (e-mail ou téléphone confirmé).
-- Supabase crée la ligne auth.users dès l'envoi du code (signInWithOtp) ; sans validation,
-- aucun profil n'apparaît, et la ligne auth.users est purgée après 24 h.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions', 'pg_temp'
as $function$
begin
  -- Inscription par code pas encore validée : pas de profil
  if new.email_confirmed_at is null and new.phone_confirmed_at is null then
    return new;
  end if;
  insert into public.profiles (id, first_name, last_name, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'first_name', ''),
    coalesce(new.raw_user_meta_data->>'last_name', ''),
    coalesce(new.raw_user_meta_data->>'phone', new.phone),
    case when new.raw_user_meta_data->>'role' in ('client','driver') then new.raw_user_meta_data->>'role' else 'client' end
  )
  on conflict (id) do nothing;
  return new;
end;
$function$;

-- Code validé : l'e-mail (ou le téléphone) passe à confirmé → création du profil
drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed
  after update of email_confirmed_at, phone_confirmed_at on auth.users
  for each row
  when ((old.email_confirmed_at is null and new.email_confirmed_at is not null)
     or (old.phone_confirmed_at is null and new.phone_confirmed_at is not null))
  execute function public.handle_new_user();

-- Purge des inscriptions jamais validées (code non saisi, adresse erronée…)
create or replace function public.purge_unconfirmed_signups()
returns integer
language plpgsql
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $function$
declare n integer;
begin
  delete from auth.users u
  where u.email_confirmed_at is null
    and u.phone_confirmed_at is null
    and u.last_sign_in_at is null
    and u.created_at < now() - interval '24 hours'
    and not exists (select 1 from public.profiles p where p.id = u.id);
  get diagnostics n = row_count;
  return n;
end $function$;

revoke all on function public.purge_unconfirmed_signups() from public, anon, authenticated;

select cron.schedule('bleenr_purge_unconfirmed_signups', '40 * * * *', 'select public.purge_unconfirmed_signups()');
