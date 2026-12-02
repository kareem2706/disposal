// ── Page d'accueil : toujours chargée (landing.js), sans le code de l'application ──
// « Se connecter / Créer un compte » : charge l'application (app.js) puis ouvre l'écran de connexion.
// Quand app.js est chargé, il remplace cette fonction par la vraie (js/20-routing-notifications.js).
window.showLandingAuth = function(mode){
  var stub = window.showLandingAuth;
  _loadApp().then(function(){ if(window.showLandingAuth !== stub) window.showLandingAuth(mode); });
};

// Landing (thème 11/2026) — hero 3D, carrousel des 5 étapes et véhicules (morphing 2D) pilotés par le défilement,
// effets liés au défilement (variables CSS --sp, --hp, --p, --e : voir css/04-landing.css)
document.getElementById('screen-landing') && (function(){
  var L = document.getElementById('screen-landing');
  var $ = function(id){ return document.getElementById(id); };
  var nav = $('ld-nav'), hero = $('ld-hero');
  var story = $('ld-story');
  var chaps = [].slice.call(story.querySelectorAll('.ld-chap'));
  var cfCards = [].slice.call(story.querySelectorAll('.ld-cf-card'));
  var cfBar = $('ld-cf-bar');
  var sps = [].slice.call(L.querySelectorAll('[data-sp]'));
  var rvs = [].slice.call(L.querySelectorAll('.ld-rv'));
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
  var N = chaps.length, cur = -1;

  function clamp(v){ return v < 0 ? 0 : v > 1 ? 1 : v; }
  function viewH(){ return L.clientHeight || innerHeight; }
  function prog(el){ var r = el.getBoundingClientRect(), t = el.offsetHeight - viewH(); return t > 0 ? clamp(-r.top / t) : 0; }

  // cities marquee
  function setCities(){
    var cities = t('ld.cities').split('|');
    var ch = cities.map(function(c){ return '<span class="ld-city">'+c+'</span>'; }).join('');
    $('ld-cities').innerHTML = ch + ch;
  }
  setCities();

  // classes : véhicules en 2D (flat design) qui se transforment l'un en l'autre au défilement.
  // Chaque véhicule a la même structure (carrosserie 36 points, vitres 6 points, 5 montants, 3 roues, phares) :
  // le défilement interpole tous les nombres et les couleurs entre deux véhicules voisins.
  var CLS = [ { c:'Economy', pax:3, bag:3 }, { c:'Business', pax:3, bag:3 }, { c:null, pax:3, bag:3 }, { c:'Van', pax:7, bag:7 }, { c:null, pax:50, bag:50 } ];
  // Silhouettes relevées sur les photos des véhicules (échelle commune : ~96 px par mètre, sol à y = 264).
  // body : arrière-bas, 34 points du profil supérieur (de l'arrière vers l'avant), avant-bas ; glass : 6 points ;
  // pil : montants (5, les inutiles superposés) ; w1/w2/w3 : roues [x, rayon] ; head/tail : feux [x, y, l, h] ; sill : ligne chromée
  var FLEET = [
    // Economy — Skoda Octavia Combi
    {"body":[[178.6,237.6],[174.4,206.5],[175.4,202.9],[178.5,200.5],[183.5,162.1],[190.6,157.3],[199.5,151.3],[210.2,145.4],[222.7,132.2],[236.7,130.4],[252.3,128.0],[269.1,123.8],[287.2,124.4],[306.3,123.2],[326.2,122.6],[346.8,122.0],[367.9,122.0],[389.3,123.2],[410.7,125.0],[432.1,128.6],[453.2,135.8],[473.8,146.6],[493.7,158.5],[512.8,166.3],[530.9,167.5],[547.7,169.3],[563.3,172.3],[577.3,175.3],[589.8,179.5],[600.5,183.7],[609.4,187.9],[616.5,194.5],[621.5,211.9],[624.6,217.9],[625.6,218.5],[620.8,242.4]],"glass":[[225.3,163.3],[233.7,146.6],[250.5,134.6],[431.5,132.8],[463.2,147.8],[487.8,168.1]],"pil":[291.2,376.3,376.3,376.3,376.3],"w1":[277.5,33.6],"w2":[545.3,33.6],"w3":[277.5,0],"head":[584.9,194.5,30.0,6.0],"tail":[181.0,170.5,34.8,7.8],"sill":251.4,"col":"#151917","dark":"#070908"},
    // Business — Mercedes Classe E
    {"body":[[166.8,232.5],[162.4,197.9],[163.5,195.4],[166.7,186.6],[172.0,169.0],[179.4,157.6],[188.8,157.0],[200.1,155.1],[213.2,152.0],[228.0,146.9],[244.4,139.4],[262.2,132.5],[281.2,125.5],[301.3,121.1],[322.3,118.0],[344.0,116.7],[366.2,116.7],[388.7,118.0],[411.3,119.9],[433.8,125.5],[456.0,136.2],[477.7,148.8],[498.7,158.9],[518.8,159.5],[537.8,161.4],[555.6,163.3],[572.0,165.8],[586.8,168.3],[599.9,171.5],[611.2,175.3],[620.6,179.0],[628.0,183.4],[633.3,187.8],[636.5,196.7],[637.6,201.1],[631.3,246.4]],"glass":[[271.3,158.9],[286.4,141.3],[315.3,127.4],[418.6,126.2],[450.0,135.6],[490.3,158.9]],"pil":[384.6,384.6,384.6,384.6,384.6],"w1":[265.0,36.5],"w2":[567.1,36.5],"w3":[265.0,0],"head":[609.3,182.2,21.4,6.3],"tail":[171.8,165.8,31.5,7.6],"sill":241.3,"col":"#151917","dark":"#070908"},
    // Première — Mercedes Classe S
    {"body":[[155.4,241.0],[151.4,223.4],[152.5,199.0],[155.9,191.5],[161.4,178.0],[169.2,159.7],[179.0,157.0],[190.8,154.2],[204.6,152.2],[220.1,149.5],[237.2,141.4],[255.8,133.2],[275.7,125.8],[296.7,119.7],[318.7,117.0],[341.4,115.0],[364.6,115.0],[388.2,115.6],[411.8,118.3],[435.4,123.8],[458.6,134.6],[481.3,146.8],[503.3,160.3],[524.3,161.7],[544.2,163.7],[562.8,165.8],[579.9,167.8],[595.4,170.5],[609.2,173.9],[621.0,175.9],[630.8,180.0],[638.6,183.4],[644.1,186.1],[647.5,190.2],[648.6,192.9],[645.9,246.4]],"glass":[[266.5,159.7],[278.7,140.7],[305.8,124.4],[421.0,123.1],[453.5,134.6],[498.2,163.1]],"pil":[380.4,380.4,380.4,380.4,380.4],"w1":[260.4,35.2],"w2":[577.5,35.2],"w3":[260.4,0],"head":[617.5,188.1,28.5,6.8],"tail":[160.8,169.2,31.2,8.1],"sill":236.9,"col":"#151917","dark":"#070908"},
    // Van — Mercedes Classe V
    {"body":[[145.7,235.2],[142.2,218.3],[143.4,216.3],[146.9,206.7],[152.7,136.4],[160.7,92.2],[170.9,89.5],[183.2,87.9],[197.4,87.2],[213.5,86.4],[231.2,86.0],[250.5,85.6],[271.1,84.9],[292.9,84.5],[315.7,84.5],[339.2,84.1],[363.3,84.5],[387.7,84.9],[412.3,85.6],[436.7,86.8],[460.8,88.3],[484.3,93.3],[507.1,104.8],[528.9,117.9],[549.5,131.4],[568.8,142.1],[586.5,150.6],[602.6,155.6],[616.8,160.2],[629.1,164.8],[639.3,170.6],[647.3,182.1],[653.1,204.4],[656.6,235.6],[657.8,237.1],[654.7,240.9]],"glass":[[184.1,139.8],[189.5,105.2],[206.1,93.3],[440.6,94.1],[520.1,133.3],[531.7,151.4]],"pil":[308.7,427.1,427.1,427.1,427.1],"w1":[238.7,31.9],"w2":[581.6,31.9],"w3":[238.7,0],"head":[607.8,166.7,38.4,8.5],"tail":[150.3,146.7,9.2,26.9],"sill":235.9,"col":"#151917","dark":"#070908"},
    // Autocar — Mercedes Sprinter
    {"body":[[64.0,217.0],[64.0,201.0],[65.5,38.1],[70.1,19.4],[77.6,14.5],[88.1,8.3],[101.4,8.2],[117.3,8.1],[135.9,8.0],[156.8,7.8],[180.0,7.6],[205.1,7.4],[232.0,7.2],[260.4,7.0],[290.1,6.7],[320.8,6.6],[352.2,6.9],[384.0,7.2],[416.0,7.4],[447.8,7.7],[479.2,8.0],[509.9,8.2],[539.6,14.9],[568.0,35.8],[594.9,60.2],[620.0,84.5],[643.2,106.2],[664.1,123.9],[682.7,131.3],[698.6,137.7],[711.9,144.5],[722.4,150.1],[729.9,164.4],[734.5,190.8],[736.0,215.2],[735.1,229.4]],"glass":[[96.0,126.4],[97.7,60.7],[111.9,46.5],[523.8,48.3],[582.4,73.1],[619.7,124.6]],"pil":[214.9,346.3,499.0,499.0,499.0],"w1":[215.8,36.4],"w2":[646.3,36.4],"w3":[215.8,0],"head":[685.4,152.1,39.1,10.7],"tail":[65.8,122.9,14.2,53.3],"sill":223.2,"col":"#151917","dark":"#070908"}
  ];
  var clsSec = $('ld-classes'), clsInfo = $('ld-cls-info');
  var rail = [].slice.call($('ld-cls-rail').children);
  var fq = -1, curCls = -1;
  var F = {};
  ['body','rock','glass','beam','shadow','lane','head','tail','a1','a2','a3','w1','w2','w3'].forEach(function(k){ F[k] = $('lf-'+k); });
  var pils = [].slice.call($('lf-pil').children);
  function lerp(a, b, t){ return a + (b - a) * t; }
  function lerpA(a, b, t){ return a.map(function(v, i){ return Array.isArray(v) ? lerpA(v, b[i], t) : lerp(v, b[i], t); }); }
  function lerpC(a, b, t){
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
    var r = Math.round(lerp(x>>16, y>>16, t)), g = Math.round(lerp(x>>8&255, y>>8&255, t)), bl = Math.round(lerp(x&255, y&255, t));
    return 'rgb('+r+','+g+','+bl+')';
  }
  function pathOf(pts){ return 'M' + pts.map(function(p){ return p[0].toFixed(1)+' '+p[1].toFixed(1); }).join('L') + 'Z'; }
  // Contour aux angles arrondis : chaque sommet est remplacé par une courbe de rayon rad (limité par les côtés)
  function roundPath(pts, rad){
    var n = pts.length, d = '';
    for(var i = 0; i < n; i++){
      var p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      var la = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
      var ra = Math.min(rad, la * 0.5), rb = Math.min(rad, lb * 0.5);
      var p1 = [p[0] + (a[0] - p[0]) * ra / la, p[1] + (a[1] - p[1]) * ra / la];
      var p2 = [p[0] + (b[0] - p[0]) * rb / lb, p[1] + (b[1] - p[1]) * rb / lb];
      d += (i ? 'L' : 'M') + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + 'Q' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d + 'Z';
  }
  function setWheel(g, arch, w, col, ang){
    var cx = w[0], r = w[1], cy = 264 - r, c = g.children;
    g.style.display = r < 2 ? 'none' : ''; arch.style.display = r < 2 ? 'none' : '';
    // passage de roue : demi-cercle sombre au-dessus de la roue
    var R = r + 4;
    arch.setAttribute('d', 'M'+(cx-R).toFixed(1)+' '+cy.toFixed(1)+'A'+R.toFixed(1)+' '+R.toFixed(1)+' 0 0 1 '+(cx+R).toFixed(1)+' '+cy.toFixed(1)+'Z'); arch.setAttribute('fill', col);
    c[0].setAttribute('cx', cx); c[0].setAttribute('cy', cy); c[0].setAttribute('r', r);
    c[1].setAttribute('cx', cx); c[1].setAttribute('cy', cy); c[1].setAttribute('r', r * .66);
    var rs = r * .42, per = 2 * Math.PI * rs / 6;
    c[2].setAttribute('cx', cx); c[2].setAttribute('cy', cy); c[2].setAttribute('r', rs);
    c[2].setAttribute('stroke-width', (r * .3).toFixed(1)); c[2].setAttribute('stroke-dasharray', (per * .32).toFixed(1)+' '+(per * .68).toFixed(1));
    c[2].setAttribute('transform', 'rotate('+ang.toFixed(1)+' '+cx.toFixed(1)+' '+cy.toFixed(1)+')');
    c[3].setAttribute('cx', cx); c[3].setAttribute('cy', cy); c[3].setAttribute('r', r * .13);
  }
  // q : 0 (Economy) → 4 (Autocar). Chaque véhicule reste un instant affiché avant de se transformer.
  function drawFleet(q){
    q = Math.max(0, Math.min(FLEET.length - 1, q));
    if(Math.abs(q - fq) < 0.0005) return; fq = q;
    var i = Math.min(FLEET.length - 2, Math.floor(q)), u = q - i;
    var t = Math.max(0, Math.min(1, (u - 0.28) / 0.44)); t = t * t * (3 - 2 * t);
    var A = FLEET[i], B = FLEET[i+1];
    var body = lerpA(A.body, B.body, t), glass = lerpA(A.glass, B.glass, t), pil = lerpA(A.pil, B.pil, t);
    var w1 = lerpA(A.w1, B.w1, t), w2 = lerpA(A.w2, B.w2, t), w3 = lerpA(A.w3, B.w3, t);
    var hd = lerpA(A.head, B.head, t), tl = lerpA(A.tail, B.tail, t);
    var col = lerpC(A.col, B.col, t), dark = lerpC(A.dark, B.dark, t);
    F.body.setAttribute('d', roundPath(body, 22)); F.body.setAttribute('fill', col); F.body.setAttribute('stroke', col);
    F.glass.setAttribute('d', roundPath(glass, 12));
    var gys = glass.map(function(g){ return g[1]; }), gy0 = Math.min.apply(null, gys) - 4, gy1 = Math.max.apply(null, gys) + 4;
    pils.forEach(function(l, k){ l.setAttribute('x1', pil[k]); l.setAttribute('x2', pil[k]); l.setAttribute('y1', gy0); l.setAttribute('y2', gy1); l.setAttribute('stroke', col); });
    var sill = lerp(A.sill, B.sill, t), rx0 = w1[0] + w1[1] + 8, rx1 = w2[0] - w2[1] - 8;
    F.rock.setAttribute('x', rx0.toFixed(1)); F.rock.setAttribute('width', Math.max(0, rx1 - rx0).toFixed(1)); F.rock.setAttribute('y', (sill - 1.3).toFixed(1)); F.rock.setAttribute('height', 2.6);
    F.head.setAttribute('x', hd[0]); F.head.setAttribute('y', hd[1]); F.head.setAttribute('width', hd[2]); F.head.setAttribute('height', hd[3]);
    F.tail.setAttribute('x', tl[0]); F.tail.setAttribute('y', tl[1]); F.tail.setAttribute('width', tl[2]); F.tail.setAttribute('height', tl[3]);
    var bx = hd[0] + hd[2], by = hd[1] + hd[3] / 2;
    F.beam.setAttribute('d', 'M'+bx+' '+(by-3)+'L'+(bx+110)+' '+(by-22)+'L'+(bx+110)+' '+(by+30)+'L'+bx+' '+(by+3)+'Z');
    var bxs = body.map(function(p){ return p[0]; }), x0 = Math.min.apply(null, bxs), x1 = Math.max.apply(null, bxs);
    F.shadow.setAttribute('cx', (x0 + x1) / 2); F.shadow.setAttribute('rx', (x1 - x0) / 2 + 10);
    var ang = q * 540;
    setWheel(F.w1, F.a1, w1, dark, ang); setWheel(F.w2, F.a2, w2, dark, ang); setWheel(F.w3, F.a3, w3, dark, ang);
    F.lane.setAttribute('stroke-dashoffset', (q * 320).toFixed(1));
    var k = Math.round(q);
    if(k !== curCls) showCls(k);
  }
  function clsName(k){ return CLS[k].c || t('ld.cls'+k+'_name'); }
  function fillRail(){ rail.forEach(function(b, k){ b.textContent = clsName(k); }); }
  function showCls(k){
    curCls = k;
    clsInfo.innerHTML = '<div class="in"><h3>'+clsName(k)+'</h3><div class="models">'+t('ld.cls'+k+'_models')+'</div>'
      + '<div class="specs"><span><b>'+CLS[k].pax+'</b>'+t('ld.pax_max')+'</span><span><b>'+CLS[k].bag+'</b>'+t('ld.bags')+'</span></div>'
      + '<p>'+t('ld.cls'+k+'_desc')+'</p><button type="button" class="ld-btn lime">'+t('ld.demander_classe')+'</button></div>';
    rail.forEach(function(b, j){ b.classList.toggle('on', j===k); b.setAttribute('aria-pressed', j===k ? 'true' : 'false'); });
  }
  clsInfo.addEventListener('click', function(e){ if(e.target.closest('.ld-btn')) showLandingAuth('register'); });
  // clic sur une classe : défilement jusqu'à ce véhicule (sans animation possible : affichage direct)
  var fleetAnim = 0;
  rail.forEach(function(b, k){ b.onclick = function(){
    var range = clsSec.offsetHeight - viewH();
    if(reduced || range <= 0){
      var from = fq < 0 ? 0 : fq, t0 = performance.now();
      cancelAnimationFrame(fleetAnim);
      var step = function(now){ var u = Math.min(1, (now - t0) / 700); drawFleet(from + (k - from) * u); if(u < 1) fleetAnim = requestAnimationFrame(step); };
      fleetAnim = requestAnimationFrame(step); return;
    }
    L.scrollTo({ top: clsSec.offsetTop + range * (k / (FLEET.length - 1)) * 0.94 + range * 0.03, behavior:'smooth' });
  }; });
  fillRail(); drawFleet(1);
  // changement de langue : contenus construits en JS
  window._i18nRefresh = function(){
    setCities(); fillRail(); var _k = curCls; curCls = -1; showCls(_k);
    if(window._auSideSync) window._auSideSync();
    var _p = !!window._loginPwdMode;
    var _b = document.getElementById('btn-email-submit'); if(_b && !_b.disabled) _b.textContent = _p ? t('au.login_btn') : t('au.recevoir_un_code');
    var _l = document.getElementById('login-mode-link'); if(_l) _l.textContent = _p ? t('au.code_instead') : t('au.login_with_pwd');
    var _r = document.getElementById('btn-reg-submit'); if(_r && !_r.disabled) _r.textContent = t('au.recevoir_un_code');
  };

  // booking widget
  var mode = 'trajet';
  [].slice.call(L.querySelectorAll('[data-ld-mode]')).forEach(function(b, _, all){
    b.onclick = function(){
      mode = b.getAttribute('data-ld-mode');
      all.forEach(function(x){ x.classList.toggle('on', x===b); });
      $('ld-to-wrap').style.display = mode==='trajet' ? '' : 'none';
      $('ld-dur-wrap').style.display = mode==='heure' ? '' : 'none';
    };
  });
  // Chrome (gestionnaire de mots de passe) remplissait « Arrivée » avec l'e-mail enregistré :
  // les champs restent en lecture seule (jamais remplis par le navigateur) jusqu'à ce que l'utilisateur les touche
  ['ld-from','ld-to'].forEach(function(id){
    var el = $(id); if(!el) return;
    var clr = function(){ if(el.value.indexOf('@') > -1 && !el.dataset.typed) el.value = ''; };
    var unlock = function(){ if(el.hasAttribute('readonly')){ el.removeAttribute('readonly'); clr(); } };
    ['pointerdown','touchstart','focus','keydown'].forEach(function(ev){ el.addEventListener(ev, unlock); });
    el.addEventListener('input', function(e){ if(e.isTrusted && e.inputType) el.dataset.typed='1'; });
    [0, 300, 1200, 3000].forEach(function(ms){ setTimeout(clr, ms); });
  });
  var d = $('ld-date'); if(d && !d.value){ var _tm = new Date(Date.now()+864e5); d.value = _tm.toISOString().slice(0,10); }
  // Arrivée depuis une page service / ville : formulaire prérempli (?from=…&to=…&mode=heure), puis adresse nettoyée
  try{
    var _qs = new URLSearchParams(location.search), _pf = false;
    if(_qs.get('mode') === 'heure'){ var _hb = L.querySelector('[data-ld-mode="heure"]'); if(_hb) _hb.click(); _pf = true; }
    ['from','to'].forEach(function(k){ var v = _qs.get(k), el = $('ld-' + k); if(v && el){ el.value = v.slice(0, 200); el.dataset.typed = '1'; _pf = true; } });
    if(_pf){ ['from','to','mode'].forEach(function(k){ _qs.delete(k); }); var _s = _qs.toString(); history.replaceState(history.state, '', location.pathname + (_s ? '?' + _s : '') + (location.hash === '#ld-hero' ? '' : location.hash)); }
  }catch(e){}
  $('ld-book-go').onclick = function(){
    try{ sessionStorage.setItem('bleenr_landing_draft', JSON.stringify({ mode:mode, from:$('ld-from').value, to:$('ld-to').value, duration:$('ld-dur').value, date:$('ld-date').value, time:$('ld-time').value })); }catch(e){}
    _ldDemo({ mode:mode, from:$('ld-from').value, to:$('ld-to').value, dur:$('ld-dur').value, durTxt:$('ld-dur').selectedOptions[0] ? $('ld-dur').selectedOptions[0].textContent : '', date:$('ld-date').value, time:$('ld-time').value });
  };

  // Aperçu de l'application avec des données de test (aucune donnée n'est envoyée)
  function _ldDemo(f){
    // Captures des vrais écrans de l'espace client (assets/landing/demo, une série par langue)
    var lg = ['fr','en','es'].indexOf(currentLang) > -1 ? currentLang : 'fr';
    var screens = [0,1,2,3,4,5].map(function(i){ return { t:t('dm.s' + i + '_t'), c:t('dm.s' + i + '_c'),
      h:'<img class="ldd-img" src="assets/landing/demo/' + (i + 1) + '-' + lg + '.webp" alt="" loading="' + (i ? 'lazy' : 'eager') + '" draggable="false">' }; });

    var old = document.getElementById('ld-demo'); if(old) old.remove();
    var o = document.createElement('div');
    o.id = 'ld-demo'; o.className = 'ldd'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = '<button class="ldd-x" aria-label="' + t('dm.close') + '">✕</button>'
      + '<div class="ldd-head"><div class="ld-eye">' + t('dm.ov_eye') + '</div><h2 class="ld-serif">' + t('dm.ov_title') + '</h2><p>' + t('dm.ov_lead') + '</p></div>'
      + '<div class="ldd-steps">' + screens.map(function(s, i){ return '<button class="ldd-st" data-i="' + i + '"><span>' + (i + 1) + '</span>' + s.t + '</button>'; }).join('') + '</div>'
      + '<div class="ldd-stage"><button class="ldd-nav p" aria-label="' + t('dm.prev') + '">‹</button><div class="ldd-win"><div class="ldd-bar"><i></i><i></i><i></i><b>bleenr.com</b></div><div class="ldd-vp"><div class="ldd-scale">'
      + screens.map(function(s){ return '<div class="ldd-scr">' + s.h + '</div>'; }).join('') + '</div></div></div><button class="ldd-nav n" aria-label="' + t('dm.next') + '">›</button></div>'
      + '<div class="ldd-cap"></div>'
      + '<div class="ldd-foot"><button class="ld-btn" id="ld-demo-go">' + t('dm.create_account') + '</button><p>' + t('dm.free_already') + ' <a id="ld-demo-login">' + t('dm.login') + '</a></p></div>';
    L.appendChild(o);

    var vp = o.querySelector('.ldd-vp'), sc = o.querySelector('.ldd-scale'), scr = o.querySelectorAll('.ldd-scr'), sts = o.querySelectorAll('.ldd-st'), cap = o.querySelector('.ldd-cap');
    var fit = function(){ var k = vp.clientWidth / 1280; sc.style.transform = 'scale(' + k + ')'; vp.style.height = Math.round(760 * k) + 'px'; };
    var cur = 0, timer = null;
    var show = function(i){ cur = (i + screens.length) % screens.length;
      [].forEach.call(scr, function(x, j){ x.classList.toggle('on', j === cur); });
      [].forEach.call(sts, function(x, j){ x.classList.toggle('on', j === cur); });
      cap.textContent = screens[cur].c; };
    var stop = function(){ if(timer){ clearInterval(timer); timer = null; } };
    [].forEach.call(sts, function(b){ b.onclick = function(){ stop(); show(+b.getAttribute('data-i')); }; });
    o.querySelector('.ldd-nav.p').onclick = function(){ stop(); show(cur - 1); };
    o.querySelector('.ldd-nav.n').onclick = function(){ stop(); show(cur + 1); };
    var tx = null; vp.addEventListener('touchstart', function(e){ tx = e.touches[0].clientX; }, { passive:true });
    vp.addEventListener('touchend', function(e){ if(tx == null) return; var d = e.changedTouches[0].clientX - tx; tx = null; if(Math.abs(d) > 40){ stop(); show(cur + (d < 0 ? 1 : -1)); } });
    fit(); show(0); window.addEventListener('resize', fit);
    timer = setInterval(function(){ show(cur + 1); }, 5000);

    var close = function(){ stop(); window.removeEventListener('resize', fit); o.classList.remove('in'); document.removeEventListener('keydown', esc); setTimeout(function(){ o.remove(); }, 350); };
    var esc = function(e){ if(e.key === 'Escape') close(); else if(e.key === 'ArrowRight'){ stop(); show(cur + 1); } else if(e.key === 'ArrowLeft'){ stop(); show(cur - 1); } };
    document.addEventListener('keydown', esc);
    o.querySelector('.ldd-x').onclick = close;
    $('ld-demo-go').onclick = function(){ close(); showLandingAuth('register'); };
    $('ld-demo-login').onclick = function(){ close(); showLandingAuth('login'); };
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ o.classList.add('in'); fit(); }); });
  }

  // « Recevoir des offres » du hero : même simulation que le bouton du formulaire (demande, offres, paiement…)
  $('ld-hero-go').onclick = function(){ $('ld-book-go').click(); };

  // carte de réservation : inclinaison 3D qui suit la souris (au repos pendant la saisie)
  // Safari (Mac) : un bloc flouté (backdrop-filter) dans un parent incliné en 3D est rendu en image floue → pas d'inclinaison sur Safari
  var isSafari = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent || '');
  if(isSafari) document.documentElement.classList.add('is-safari');
  if(!reduced && canHover && !isSafari){
    var tiltEl = $('ld-book-tilt'), tRaf = 0;
    var tiltTo = function(rx, ry){ tiltEl.style.setProperty('--rx', rx.toFixed(2)+'deg'); tiltEl.style.setProperty('--ry', ry.toFixed(2)+'deg'); };
    hero.addEventListener('pointermove', function(e){
      if(tRaf) return;
      tRaf = requestAnimationFrame(function(){
        tRaf = 0;
        if(tiltEl.querySelector('input:focus,select:focus')){ tiltTo(0, 0); return; }
        var r = hero.getBoundingClientRect();
        tiltTo(-((e.clientY - r.top) / r.height - 0.5) * 10, ((e.clientX - r.left) / r.width - 0.5) * 14);
      });
    });
    hero.addEventListener('pointerleave', function(){ tiltTo(0, 0); });
    tiltEl.addEventListener('focusin', function(e){ if(/^(INPUT|SELECT)$/.test(e.target.tagName)) tiltTo(0, 0); });
  }

  // in-page links
  [].slice.call(L.querySelectorAll('[data-ld-go]')).forEach(function(b){
    b.onclick = function(){ var t = $(b.getAttribute('data-ld-go')); if(t) L.scrollTo({ top: t.offsetTop - (t.id==='ld-story' ? 0 : 60), behavior:'smooth' }); };   // les 5 étapes : section épinglée, plein écran
  });

  // les 5 étapes : carrousel 3D (la photo active au centre, les autres pivotent sur les côtés)
  function setChap(i){
    if(i === cur) return; cur = i;
    chaps.forEach(function(c,j){ c.classList.toggle('on', j===i); });
    cfCards.forEach(function(c,j){
      var o = j - i, a = Math.abs(o);
      c.style.transform = 'translateX(calc(-50% + '+(o*62)+'%)) translateZ('+(-a*260)+'px) rotateY('+(-o*32)+'deg)';
      c.style.opacity = a > 2 ? 0 : (a === 0 ? 1 : a === 1 ? 0.7 : 0.3);
      c.style.zIndex = 10 - a;
      c.tabIndex = a > 2 ? -1 : 0;
    });
    cfBar.style.transform = 'scaleX('+((i+1)/N)+')';
  }
  // clic sur une photo ou une flèche : on fait défiler la page jusqu'à l'étape (le défilement reste le seul pilote)
  function goChap(i){
    i = Math.max(0, Math.min(N-1, i));
    var range = story.offsetHeight - viewH();
    if(reduced || range <= 0){ setChap(i); return; }
    L.scrollTo({ top: story.offsetTop + range * ((i + 0.5) / N), behavior:'smooth' });
  }
  cfCards.forEach(function(c,j){ c.onclick = function(){ goChap(j); }; });
  $('ld-cf-prev').onclick = function(){ goChap(cur - 1); };
  $('ld-cf-next').onclick = function(){ goChap(cur + 1); };

  var ticking = false;
  function frame(){
    ticking = false;
    var top = L.scrollTop || 0, vh = viewH();
    nav.classList.toggle('solid', top > vh * 0.7);
    rvs.forEach(function(el){ if(!el.classList.contains('in') && el.getBoundingClientRect().top < vh * 0.9) el.classList.add('in'); });
    L.style.setProperty('--sp', clamp(top / Math.max(1, L.scrollHeight - vh)).toFixed(4));
    if(reduced) return;
    if(top < vh * 1.4) L.style.setProperty('--hp', clamp(top / (hero.offsetHeight || vh)).toFixed(3));
    // --p : traversée de l'écran (0 → 1) ; --e : entrée dans l'écran (0 → 1)
    sps.forEach(function(el){
      var r = el.getBoundingClientRect();
      if(r.bottom < -300 || r.top > vh + 300) return;
      el.style.setProperty('--p', clamp((vh - r.top) / (vh + r.height)).toFixed(3));
      el.style.setProperty('--e', clamp((vh - r.top) / (vh * 0.5)).toFixed(3));
    });
    var sr = story.getBoundingClientRect();
    if(sr.bottom > 0 && sr.top < vh) setChap(Math.min(N-1, Math.floor(prog(story) * N)));
    var cr = clsSec.getBoundingClientRect();
    if(cr.bottom > 0 && cr.top < vh) drawFleet(Math.max(0, Math.min(1, (prog(clsSec) - 0.03) / 0.94)) * (FLEET.length - 1));
  }
  function onScroll(){ if(!ticking){ ticking = true; requestAnimationFrame(frame); } }

  [].slice.call(L.querySelectorAll('.ld-img')).forEach(function(w){ var im = w.querySelector('img'), ph = w.querySelector('.ld-ph'); if(im && ph && im.complete && im.naturalWidth) ph.style.display = 'none'; });
  L.addEventListener('scroll', onScroll, { passive:true });
  window.addEventListener('resize', onScroll, { passive:true });
  setChap(0); frame();
  if(reduced) rvs.forEach(function(el){ el.classList.add('in'); });
})();

// Codes de campagne (utm_*) retirés de l'adresse dès l'ouverture : la navigation du site garde la même
// adresse d'une page à l'autre, ils restaient donc affichés pendant toute la visite.
(function(){
  try{
    var q = new URLSearchParams(location.search), had = false;
    ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'].forEach(function(k){ if(q.has(k)){ q.delete(k); had = true; } });
    if(had) history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash);
  }catch(e){}
})();

// Lien direct vers l'inscription fleet (e-mails, campagnes) : https://www.bleenr.com/?inscription=fleet
_onReady(function(){
  try{
    var q = new URLSearchParams(location.search);
    if((q.get('inscription') || '').toLowerCase() !== 'fleet') return;
    q.delete('inscription');
    ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'].forEach(function(k){ q.delete(k); });   // adresse propre
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash);
    _loadApp().then(function(){
      if(typeof currentUser !== 'undefined' && currentUser) return;   // déjà connecté : rien à faire
      window.showLandingAuth('register');
      setTimeout(function(){ try{ selectRole('driver'); regNextStep(); }catch(e){} }, 60);
    });
  }catch(e){}
});
