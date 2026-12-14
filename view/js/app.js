/* ===== Núcleo compartido: usuario, simulador, mapa geográfico, pestañas =====
   Los modelos (modelos/<nombre>/) se conectan con window.APP.registrar(). */
(function(){
var $=function(i){return document.getElementById(i)};
function ic(n){return '<svg class="i"><use href="#i-'+n+'"/></svg>'}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}

var D = window.LOF_DATA;
if(!D){
  document.body.insertAdjacentHTML('afterbegin','<p style="padding:12px;color:#b91c1c">Error: no se encontró data/data.js</p>');
  return;
}

// Banderas dibujadas en SVG puro (funcionan sin internet y en cualquier navegador)
var FLAGS_SVG = {
  'RU': '<rect width="18" height="4" y="0" fill="#fff"/><rect width="18" height="4" y="4" fill="#0039a6"/><rect width="18" height="4" y="8" fill="#d52b1e"/>',
  'BO': '<rect width="18" height="4" y="0" fill="#d52b1e"/><rect width="18" height="4" y="4" fill="#f9e300"/><rect width="18" height="4" y="8" fill="#007934"/>',
  'NO': '<rect width="18" height="12" fill="#ba0c2f"/><rect width="3" height="12" x="5" fill="#fff"/><rect width="18" height="3" y="4.5" fill="#fff"/><rect width="1.6" height="12" x="5.7" fill="#00205b"/><rect width="18" height="1.6" y="5.2" fill="#00205b"/>',
  'DE': '<rect width="18" height="4" y="0" fill="#000"/><rect width="18" height="4" y="4" fill="#dd0000"/><rect width="18" height="4" y="8" fill="#ffce00"/>',
  'BR': '<rect width="18" height="12" fill="#009c3b"/><polygon points="9,1.5 16.5,6 9,10.5 1.5,6" fill="#ffdf00"/><circle cx="9" cy="6" r="2.7" fill="#002776"/>',
  'US': '<rect width="18" height="12" fill="#b22234"/><rect width="18" height="1.7" y="1.7" fill="#fff"/><rect width="18" height="1.7" y="5.1" fill="#fff"/><rect width="18" height="1.7" y="8.5" fill="#fff"/><rect width="8" height="6.8" fill="#3c3b6e"/>',
  'GB': '<rect width="18" height="12" fill="#012169"/><path d="M0,0 L18,12 M18,0 L0,12" stroke="#fff" stroke-width="2.2"/><path d="M0,0 L18,12 M18,0 L0,12" stroke="#c8102e" stroke-width="1.1"/><rect width="4" height="12" x="7" fill="#fff"/><rect width="18" height="4" y="4" fill="#fff"/><rect width="2.4" height="12" x="7.8" fill="#c8102e"/><rect width="18" height="2.4" y="4.8" fill="#c8102e"/>',
  'FR': '<rect width="6" height="12" x="0" fill="#002395"/><rect width="6" height="12" x="6" fill="#fff"/><rect width="6" height="12" x="12" fill="#ed2939"/>',
  'CA': '<rect width="4.5" height="12" x="0" fill="#d80621"/><rect width="9" height="12" x="4.5" fill="#fff"/><rect width="4.5" height="12" x="13.5" fill="#d80621"/><polygon points="9,3 10.5,6 12,5.5 10.5,8.5 7.5,8.5 6,5.5 7.5,6" fill="#d80621"/>',
  'IN': '<rect width="18" height="4" y="0" fill="#ff9933"/><rect width="18" height="4" y="4" fill="#fff"/><rect width="18" height="4" y="8" fill="#138808"/><circle cx="9" cy="6" r="1.6" fill="none" stroke="#000080" stroke-width="0.7"/>',
  'UA': '<rect width="18" height="6" y="0" fill="#0057b7"/><rect width="18" height="6" y="6" fill="#ffd700"/>',
  'PL': '<rect width="18" height="6" y="0" fill="#fff"/><rect width="18" height="6" y="6" fill="#dc143c"/>',
  'NL': '<rect width="18" height="4" y="0" fill="#ae1c28"/><rect width="18" height="4" y="4" fill="#fff"/><rect width="18" height="4" y="8" fill="#21468b"/>',
  'RO': '<rect width="6" height="12" x="0" fill="#002b7f"/><rect width="6" height="12" x="6" fill="#fcd116"/><rect width="6" height="12" x="12" fill="#ce1126"/>',
  'CH': '<rect width="18" height="12" fill="#d52b1e"/><rect width="2.4" height="7" x="7.8" y="2.5" fill="#fff"/><rect width="7" height="2.4" x="5.5" y="4.8" fill="#fff"/>',
  'TH': '<rect width="18" height="2" y="0" fill="#a51931"/><rect width="18" height="2" y="2" fill="#f4f5f8"/><rect width="18" height="4" y="4" fill="#2d2a4a"/><rect width="18" height="2" y="8" fill="#f4f5f8"/><rect width="18" height="2" y="10" fill="#a51931"/>',
  'DK': '<rect width="18" height="12" fill="#c60c30"/><rect width="2.2" height="12" x="5.2" fill="#fff"/><rect width="18" height="2.2" y="4.9" fill="#fff"/>'
};

var PAISES_DB = {
  'RU': { nombre: 'Rusia', flag: '🇷🇺', coords: [55.75,37.6] },
  'BO': { nombre: 'Bolivia', flag: '🇧🇴', coords: [-16.5,-64.7] },
  'NO': { nombre: 'Noruega', flag: '🇳🇴', coords: [59.9,10.7] },
  'DE': { nombre: 'Alemania', flag: '🇩🇪', coords: [52.5,13.4] },
  'BR': { nombre: 'Brasil', flag: '🇧🇷', coords: [-15.8,-47.9] },
  'US': { nombre: 'Estados Unidos', flag: '🇺🇸', coords: [38.9,-77] },
  'GB': { nombre: 'Reino Unido', flag: '🇬🇧', coords: [51.5,-0.1] },
  'FR': { nombre: 'Francia', flag: '🇫🇷', coords: [48.8,2.3] },
  'CA': { nombre: 'Canadá', flag: '🇨🇦', coords: [45.4,-75.7] },
  'IN': { nombre: 'India', flag: '🇮🇳', coords: [28.6,77.2] },
  'UA': { nombre: 'Ucrania', flag: '🇺🇦', coords: [50.4,30.5] },
  'PL': { nombre: 'Polonia', flag: '🇵🇱', coords: [52.2,21.0] },
  'NL': { nombre: 'Países Bajos', flag: '🇳🇱', coords: [52.3,4.9] },
  'RO': { nombre: 'Rumania', flag: '🇷🇴', coords: [44.4,26.1] },
  'CH': { nombre: 'Suiza', flag: '🇨🇭', coords: [46.9,7.4] },
  'TH': { nombre: 'Tailandia', flag: '🇹🇭', coords: [13.7,100.5] },
  'DK': { nombre: 'Dinamarca', flag: '🇩🇰', coords: [55.6,12.5] }
};

// Los ejemplos mantienen su selección original. La tabla admite todo el mapa.
var nombresRegion = new Intl.DisplayNames(['es'], { type: 'region' });
function paisEnMapa(code){
  return Object.hasOwn(PAISES_DB, code) || !!(window.COORDS_PAISES && Object.hasOwn(window.COORDS_PAISES, code));
}
function getPaisInfo(code) {
  if(!PAISES_DB[code] && paisEnMapa(code)){
    return { nombre: nombresRegion.of(code), flag: '🌍', coords: window.COORDS_PAISES[code] };
  }
  return PAISES_DB[code] || { nombre: code, flag: '🌍', coords: [0, 0] };
}

function flagHtml(code, w) {
  var svgBody = FLAGS_SVG[code];
  if (!svgBody) return '🌍';
  var width = w || 16;
  var height = Math.round(width * 0.67);
  return '<svg viewBox="0 0 18 12" width="' + width + '" height="' + height + '" style="vertical-align:-1px;border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.15);margin-right:4px;flex-shrink:0">' + svgBody + '</svg>';
}

function flagSvgNode(code, x, y, w, h) {
  var svgBody = FLAGS_SVG[code];
  if (!svgBody) return '';
  return '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" viewBox="0 0 18 12">' + svgBody + '</svg>';
}

var usuariosDB = D.usuarios_reales;
var usuarioActivo = usuariosDB[0];
var atks = D.ataques_reales || [];
var atkIdx = 0, simId = 0;

// Estado inicial coherente con el usuario seleccionado
var S = { c: usuarioActivo.pais, a: 0, i: 0, d: 0, h: usuarioActivo.hora };
$('hora').value = S.h;
var paisNuevoForzado = null;

// Modelos registrados (cada uno vive en modelos/<carpeta>/)
var modulos = {};

var AYUDA_SIM = 'Elige un tipo de acceso y pulsa una fila para ver qué dice cada modelo.';
var norms = [], viajs = [], tot = {};
var TIPOS = {
  normal: { lst: 'lst-normal', sum: 'sum-normal', nombre: 'Acceso normal', desc: 'Todo habitual', ico: 'home', vacio: 'Tu CSV no tiene accesos normales utilizables.' },
  viaje:  { lst: 'lst-viaje',  sum: 'sum-viaje',  nombre: 'Viaje legítimo', desc: 'Otro país, sin fraude', ico: 'plane', vacio: 'Tu CSV no tiene accesos legítimos desde otro país.' },
  fraude: { lst: 'lst-fraude', sum: 'sum-fraude', nombre: 'Fraude real', desc: 'Toma de cuenta', ico: 'warn', vacio: '' }
};
var abierto = null;
function ocultarListas(){ Object.keys(TIPOS).forEach(function(t){ var e = $(TIPOS[t].lst); if(e) e.hidden = (t !== abierto); }); }
function abrir(t){ abierto = (abierto === t) ? null : t; ocultarListas(); resumenListas(); }
var sel = { tipo: null, i: -1 };
function listaDe(t){ return t === 'fraude' ? atks : (t === 'normal' ? norms : viajs); }
function totalDe(t){ return (tot && tot[t]) || listaDe(t).length; }
function rutaFraude(a){
  var h = getPaisInfo(a.home), d = getPaisInfo(a.pais);
  return a.pais === a.home ? flagHtml(a.home, 14) + esc(h.nombre) + ' (mismo país)' : flagHtml(a.home, 14) + esc(h.nombre) + ' → ' + flagHtml(a.pais, 14) + esc(d.nombre);
}
function marcarFila(){
  Object.keys(TIPOS).forEach(function(t){
    document.querySelectorAll('#' + TIPOS[t].lst + ' [data-i]').forEach(function(b){ b.classList.toggle('on', sel.tipo === t && +b.dataset.i === sel.i); });
  });
}
function resumenListas(){
  Object.keys(TIPOS).forEach(function(t){
    var T = TIPOS[t], b = $(T.sum); if(!b) return;
    var n = totalDe(t);
    b.innerHTML = ic(T.ico) + '<span><b>' + T.nombre + '</b><small>' + T.desc + ' · ' + (n ? n.toLocaleString('es') + ' en tu CSV' : (t === 'fraude' ? 'ejemplo' : 'sin datos')) + '</small></span>';
    b.classList.toggle('open', abierto === t);
    b.classList.toggle('sel', sel.tipo === t);
    b.setAttribute('aria-expanded', abierto === t ? 'true' : 'false');
  });
  var sa = $('sel-actual'); if(!sa) return;
  if(sel.tipo){
    var T2 = TIPOS[sel.tipo], a = sel.item || listaDe(sel.tipo)[sel.i];
    sa.hidden = false; sa.className = 'sel-actual t-' + sel.tipo;
    sa.innerHTML = ic(T2.ico) + '<b>Simulando ' + (sel.item && sel.item.etiqueta ? sel.item.etiqueta : T2.nombre.toLowerCase() + ' ' + (sel.item ? 'de la fila ' + sel.item.fila + ' (Excel)' : sel.i + 1)) + ':</b> ' + (a ? rutaFraude(a) : 'ejemplo');
  } else sa.hidden = true;
}
function cancelSim(){
  if(window.MapaSim) MapaSim.limpiar();
  simId++; sel = { tipo: null, i: -1 }; marcarFila(); resumenListas();
  if($('sim-paso')) $('sim-paso').textContent = AYUDA_SIM;
}
function otroPais(){ return usuarioActivo.pais === 'BO' ? 'US' : 'BO'; }

function renderSelectUsuarios() {
  var sel = $('user-select'); if(!sel) return;
  sel.innerHTML = usuariosDB.map(function(u) {
    var info = getPaisInfo(u.pais);
    return '<option value="' + esc(u.id) + '">[' + esc(u.pais) + '] ' + esc(u.id) + ' — ' + esc(info.nombre) + ' (' + esc(u.disp) + ')</option>';
  }).join('');
  sel.value = usuarioActivo.id;
}

if($('user-select')) $('user-select').onchange = function(e) {
  var id = e.target.value;
  if (id === '__atk') return;
  cancelSim();

  var optAtk = $('opt-atk');
  if (optAtk) optAtk.remove();

  usuarioActivo = usuariosDB.find(function(u) { return u.id === id; });

  S = { c: usuarioActivo.pais, a: 0, i: 0, d: 0, h: usuarioActivo.hora };
  paisNuevoForzado = null;

  $('hora').value = usuarioActivo.hora;
  render();
};
renderSelectUsuarios();

// Accesos rápidos. Añadir el destino activo si viene del catálogo ampliado.
var paisesUnicos = Object.keys(PAISES_DB).sort();

function botonPais(code){
  var b = document.createElement('button');
  var info = getPaisInfo(code);
  b.innerHTML = flagHtml(code, 16) + '<span>' + code + '</span>';
  b.title = info.nombre;
  b.dataset.c = code;
  $('country').appendChild(b);
  return b;
}
paisesUnicos.forEach(botonPais);

function setCountry(c){
  cancelSim();
  S.c = c;
  if(c !== usuarioActivo.pais && S.a === 0 && S.i === 0){ S.a = 1; S.i = 1; }
  if(c === usuarioActivo.pais){ S.a = 0; S.i = 0; }
  render();
}
$('country').onclick = function(e){ var b = e.target.closest('[data-c]'); if(b) setCountry(b.dataset.c); };

document.querySelectorAll('.seg[data-k]').forEach(function(g){
  g.onclick=function(e){
    var v=e.target.dataset.v; if(v===undefined) return;
    cancelSim(); S[g.dataset.k]=+v; render();
  }
});
$('hora').oninput=function(){ cancelSim(); S.h=+this.value; render(); };

document.querySelectorAll('[data-p]').forEach(function(b){
  b.onclick=function(){
    cancelSim();
    var p = b.dataset.p;
    if(p === 'casa') { S={c: usuarioActivo.pais, a:0, i:0, d:0, h:usuarioActivo.hora}; }
    else if (p === 'bol') { S={c: otroPais(), a:1, i:1, d:1, h:4}; }
    else if (p === 'viaje') { S={c: otroPais(), a:1, i:1, d:0, h:usuarioActivo.hora}; }
    $('hora').value = S.h;
    render();
  }
});

// Respeta los minutos (14.37 -> 14:22)
function fh(h){
  var tot=Math.round(h*60), hh=Math.floor(tot/60)%24, mm=tot%60;
  return (hh<10?'0':'')+hh+':'+(mm<10?'0':'')+mm;
}

var LAND_D = window.MAPA_LAND_D || "";
var BORD_D = window.MAPA_BORD_D || "";

function pj(la,lo){return[(lo+180)*2,(84-la)*2.25]}
function hav(a,b){var r=Math.PI/180,dl=(b[0]-a[0])*r,dn=(b[1]-a[1])*r,x=Math.sin(dl/2)*Math.sin(dl/2)+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dn/2)*Math.sin(dn/2);return 12742*Math.asin(Math.sqrt(x))}

function drawMap(lvl,col){
  var s='<rect x="-5" y="-5" width="730" height="330" fill="#0a1322"/>';
  if(LAND_D) s+='<path d="'+LAND_D+'" fill="#243652" stroke="#5b7399" stroke-width=".7" stroke-linejoin="round"/>';
  if(BORD_D) s+='<path d="'+BORD_D+'" fill="none" stroke="#3e5578" stroke-width=".4" stroke-linejoin="round"/>';

  var infoHome = getPaisInfo(usuarioActivo.pais);
  var infoDest = getPaisInfo(S.c);
  var homeLL = infoHome.coords;
  var h=pj.apply(null,homeLL), sel = (S.c !== usuarioActivo.pais), t=pj.apply(null,infoDest.coords);

  // 1. Países secundarios, discretos
  paisesUnicos.forEach(function(code){
    if(code===S.c || code===usuarioActivo.pais) return;
    var info = getPaisInfo(code);
    if(info.coords[0]===0) return;
    var p=pj.apply(null,info.coords);
    s+='<g data-c="'+code+'" style="cursor:pointer;opacity:.75"><circle cx="'+p[0]+'" cy="'+p[1]+'" r="6.5" fill="#1e293b" stroke="#64748b" stroke-width="1.2"/>'+flagSvgNode(code, p[0]-5, p[1]-3.3, 10, 6.6)+'</g>';
  });

  // 2. Línea elevada encima de los países secundarios
  if(sel && infoHome.coords[0]!==0 && infoDest.coords[0]!==0){
    var mx=(h[0]+t[0])/2;
    var distPx=Math.hypot(t[0]-h[0], t[1]-h[1]);
    var lift=Math.max(55, distPx*0.28);
    var my=Math.max(24, (h[1]+t[1])/2 - lift);
    s+='<path d="M'+h[0]+','+h[1]+' Q'+mx+','+my+' '+t[0]+','+t[1]+'" fill="none" stroke="#0a1322" stroke-width="5.5" stroke-linecap="round" opacity=".75"/>';
    s+='<path class="arc" d="M'+h[0]+','+h[1]+' Q'+mx+','+my+' '+t[0]+','+t[1]+'" fill="none" stroke="'+col+'" stroke-width="3.2" stroke-linecap="round"/>';
  }

  // 3. Pines de Hogar y Destino
  var activos = sel ? [usuarioActivo.pais, S.c] : [usuarioActivo.pais];
  activos.forEach(function(code){
    var info = getPaisInfo(code);
    if(info.coords[0]===0) return;
    var p=pj.apply(null,info.coords), on=(code===S.c), hm=(code===usuarioActivo.pais);
    var w = on ? 14 : 11;
    var ht = w * 0.67;
    s+='<g data-c="'+code+'" style="cursor:pointer"><circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+(on?12.5:10)+'" fill="'+(on&&sel?col:'#ffffff')+'" stroke="'+(hm?'#7aa2f7':'#ffffff')+'" stroke-width="2.2"/>'+flagSvgNode(code, p[0]-w/2, p[1]-ht/2, w, ht)+'</g>';
  });

  // 4. Etiquetas de texto en la capa superior
  if(infoHome.coords[0]!==0){
    var hogarArriba = !sel || (h[1] <= t[1] && h[1] > 45) || h[1] > 260;
    var dyH = hogarArriba ? -17 : 24;
    var ancH = (sel && Math.abs(h[0]-t[0]) < 70) ? (h[0] <= t[0] ? 'end' : 'start') : 'middle';
    var dxH = ancH==='end' ? -10 : (ancH==='start' ? 10 : 0);
    s+='<text x="'+(h[0]+dxH)+'" y="'+(h[1]+dyH)+'" font-size="11.5" font-weight="800" fill="#93c5fd" stroke="#0a1322" stroke-width="3.5" paint-order="stroke" text-anchor="'+ancH+'">Hogar: '+esc(infoHome.nombre)+'</text>';
  }
  if(sel && infoDest.coords[0]!==0){
    var destAbajo = (t[1] >= h[1] && t[1] < 275) || t[1] < 45;
    var dyT = destAbajo ? 25 : -17;
    var ancT = (Math.abs(h[0]-t[0]) < 70) ? (t[0] >= h[0] ? 'start' : 'end') : 'middle';
    var dxT = ancT==='start' ? 10 : (ancT==='end' ? -10 : 0);
    s+='<text x="'+(t[0]+dxT)+'" y="'+(t[1]+dyT)+'" font-size="12" font-weight="800" fill="#ffffff" stroke="#0a1322" stroke-width="3.5" paint-order="stroke" text-anchor="'+ancT+'">'+esc(infoDest.nombre)+'</text>';
  }

  $('mapsvg').innerHTML=s;
  var d=hav(homeLL, infoDest.coords);
  $('mapi').innerHTML=sel?'<span>'+ic('ruler')+' Distancia: <b>'+Math.round(d).toLocaleString('es')+' km</b></span><span>'+ic('plane')+' En avión: <b>~'+Math.round(d/850)+' h</b></span><span>'+(lvl?ic('flag')+' Salto geográfico difícil de explicar':ic('info')+' Acceso poco habitual')+'</span>':'<span>'+ic('home')+' El acceso viene del país habitual del usuario</span>';
}
$('mapsvg').onclick=function(e){ var g=e.target.closest('[data-c]'); if(g) setCountry(g.dataset.c); };

// Resalta el escenario de prueba que coincide con los campos actuales
function marcarEscenario(){
  var u = usuarioActivo, o = otroPais();
  var act = {
    casa:  S.c === u.pais && !S.a && !S.i && !S.d && S.h === u.hora,
    bol:   S.c === o && S.a && S.i && S.d && S.h === 4,
    viaje: S.c === o && S.a && S.i && !S.d && S.h === u.hora
  };
  document.querySelectorAll('[data-p]').forEach(function(b){ b.classList.toggle('on', !!act[b.dataset.p]); });
}

// Isolation Forest: usa IF_API si existe; si no, calcula con el modelo guardado por el entrenador.
function puntuarIF(raw){
  var api = window.IF_API;
  if(api && api.puntuar){ var r0 = api.puntuar(raw); if(r0) return r0; }
  var E = window.ENTRENADOR, m = E && E.resultados && E.resultados.iforest && E.resultados.iforest.modelo;
  if(!m) return null;
  var x = Float32Array.from(raw.map(function(v, i){ return (v - m.media[i]) / m.escala[i]; })), total = 0;
  m.arboles.forEach(function(tree){
    var i = 0, d = 0;
    while(tree[i][0] !== -1){ var nd = tree[i]; i = x[nd[2]] <= nd[3] ? nd[0] : nd[1]; d++; }
    total += d + tree[i][4];
  });
  return { score: Math.pow(2, -total / m.normalizador), umbral: m.umbral };
}
// Explicación propia de Isolation Forest. Se vuelve a puntuar el MISMO acceso con cada variable puesta en su valor habitual:
// lo que baja el puntaje es lo que facilitó aislarlo. También se traduce el puntaje a "pasos" promedio de los árboles.
function explicarIF(pais, base, rBase){
  var E = window.ENTRENADOR, m = E && E.resultados && E.resultados.iforest && E.resultados.iforest.modelo;
  if(!m || !rBase) return null;
  var c = m.normalizador / m.arboles.length, t0 = 2 * Math.PI * usuarioActivo.hora / 24;
  function sin(i, valor){ var r = base.slice(); r[i] = valor; return puntuarIF(r); }
  var cf = [
    { id: 'hora', nombre: 'Hora del acceso', valor: fh(S.h), r: (function(){ var r = base.slice(); r[0] = Math.sin(t0); r[1] = Math.cos(t0); return puntuarIF(r); })() },
    { id: 'pais', nombre: 'País nuevo para la cuenta', valor: pais ? 'Sí' : 'No', r: pais ? sin(3, 0) : null },
    { id: 'asn',  nombre: 'Red (ASN) nueva', valor: S.a ? 'Sí' : 'No', r: S.a ? sin(4, 0) : null },
    { id: 'ip',   nombre: 'IP nunca vista', valor: S.i ? 'Sí' : 'No', r: S.i ? sin(5, 0) : null },
    { id: 'disp', nombre: 'Dispositivo nuevo', valor: S.d ? 'Sí' : 'No', r: S.d ? sin(6, 0) : null }
  ];
  return {
    score: rBase.score,
    vars: cf.map(function(x){
      var a = x.r ? Math.max(0, rBase.score - x.r.score) : 0;
      return { id: x.id, nombre: x.nombre, valor: x.valor, aporte: a, sin: rBase.score - a };
    }),
    caminoAcceso: -Math.log2(rBase.score) * c,
    caminoUmbral: -Math.log2(rBase.umbral) * c,
    caminoTipico: c
  };
}
// Deep Learning: esta función se ejecuta DENTRO del iframe (usa sus variables DATA, thresholds, forward y error).
function dlPuntuar(a){
  if(!DATA.weights || !DATA.frequencies || !DATA.counts || !thresholds.length) return null;
  var dev = String(a.disp).split(' (')[0], bro = String(a.disp).slice(dev.length + 2, -1), nuevo = '\u0000nuevo';
  var browser = a.dispNuevo ? nuevo : (Object.keys(DATA.frequencies[1]).find(function(k){ return k.indexOf(bro) === 0; }) || bro);
  var values = [a.pais, browser, a.dispNuevo ? nuevo : dev], n = DATA.counts[1];
  var rarity = values.map(function(v, i){ var f = DATA.frequencies[i], c = Object.prototype.hasOwnProperty.call(f, v) ? f[v] : 0; return Math.log((n + 1) / (c + 1)) / Math.log(n + 1); });
  var phi = a.hora * Math.PI / 12;
  var x = rarity.concat([a.paisNuevo ? 1 : 0, a.dispNuevo ? 1 : 0, a.dispNuevo ? 1 : 0, 1, (1 + Math.sin(phi)) / 2, (1 + Math.cos(phi)) / 2, 0]);
  return { score: error(x, forward(x)[4]), umbral: thresholds[0] };
}
function puntuarDL(a){
  var fr = document.querySelector('#tab-dl .dl-frame'), w = fr && fr.contentWindow;
  if(!w) return null;
  if(typeof w.puntuarAcceso === 'function') return w.puntuarAcceso(a);
  return w.eval('(' + dlPuntuar.toString() + ')')(a);
}
// Refresca el panel cuando termina de entrenar Isolation Forest o Deep Learning
var ultFirma = '';
setInterval(function(){
  var E = window.ENTRENADOR, f = (E && E.resultados && E.resultados.iforest ? 'i' : '') + (D.desdeCSV ? 'l' : '');
  if(f !== ultFirma){ ultFirma = f; render(); }
}, 700);
window.addEventListener('message', function(e){
  var m = e.data; if(m && (m.tipo === 'dl-fin' || m.tipo === 'dl-metricas')) setTimeout(render, 80);
});

// Veredicto de cada modelo para el acceso simulado: {nombre, ok, lvl (0/1/2), score, umbral}
// Fila real del CSV que se está simulando (null si cambiaste algún dato a mano).
function filaActual(){
  var it = sel.tipo ? (sel.item || listaDe(sel.tipo)[sel.i]) : null, E = window.ENTRENADOR, f = E && E.estado && E.estado.filas;
  if(!it || it.etiqueta || !f || S.c !== it.pais || S.a !== it.asn_nuevo || S.i !== it.ip_nueva || S.d !== it.dispositivo_nuevo || S.h !== it.hora) return null;
  return f.find(function(r){ return r.user === it.id && r.values[0] === it.pais && Math.round(r.minute / 60 * 100) / 100 === it.hora && (it.fila == null || (r.excel || r.line + 1) === it.fila); }) || null;
}
// Un voto por modelo activo, independientemente de la magnitud del puntaje.
var niveles = [
  { titulo: 'Acceso normal', accion: 'Se permite el acceso.', color: '#34d399', icono: 'shield-ok' },
  { titulo: 'Acceso sospechoso', accion: 'Se requiere verificación adicional.', color: '#fbbf24', icono: 'warn' },
  { titulo: 'Alto riesgo de fraude', accion: 'Se recomienda verificar la identidad y revisar el acceso.', color: '#fb923c', icono: 'warn' },
  { titulo: 'Riesgo muy alto de fraude', accion: 'Se recomienda suspender el acceso hasta verificar la identidad.', color: '#f87171', icono: 'shield-bad' }
];
function riesgo(vs, regla){
  var activos = vs.filter(function(v){ return v.ok; });
  var votos = activos.filter(function(v){ return v.lvl > 0; }).length;
  var nivel = niveles[votos];
  return { n: activos.length, alertas: votos, color: nivel.color, icono: nivel.icono,
    titulo: activos.length ? nivel.titulo : 'Sin modelos disponibles',
    accion: !activos.length ? 'Entrena los modelos para evaluar el acceso.' :
      (regla && !votos ? 'Se requiere verificación por la regla de comparación.' : nivel.accion),
    regla: regla || '' };
}
function veredictos(){
  var pais = (paisNuevoForzado !== null) ? paisNuevoForzado : ((S.c === usuarioActivo.pais) ? 0 : 1);
  var t = 2 * Math.PI * S.h / 24, out = [], r;
  var L = window.APP && window.APP.ultimoLOF;
  out.push(L ? { nombre: 'LOF', ok: true, lvl: L.puntaje < L.umbral ? 0 : (L.puntaje < L.umbral * 1.6 ? 1 : 2), score: L.puntaje, umbral: L.umbral } : { nombre: 'LOF', ok: false });
  var baseIF = [Math.sin(t), Math.cos(t), 1, pais, S.a, S.i, S.d, Math.log1p(86400)], iso = null;
  try { r = puntuarIF(baseIF); } catch(e){ r = null; }
  try { iso = r ? explicarIF(pais, baseIF, r) : null; } catch(e){ iso = null; }
  out.push(r ? { nombre: 'Isolation Forest', ok: true, lvl: r.score < r.umbral ? 0 : ((r.score - r.umbral) / (1 - r.umbral) >= 0.5 ? 2 : 1), score: r.score, umbral: r.umbral, iso: iso } : { nombre: 'Isolation Forest', ok: false });
  try { r = puntuarDL({ fila: filaActual(), mostrar: !!sel.tipo, pais: S.c, paisNuevo: pais, dispNuevo: S.d, disp: usuarioActivo.disp, hora: S.h }); } catch(e){ r = null; }
  out.push(r ? { nombre: 'Autoencoder', ok: true, lvl: r.score <= r.umbral ? 0 : (r.score <= r.umbral * 1.6 ? 1 : 2), score: r.score, umbral: r.umbral, razones: r.senales || null } : { nombre: 'Autoencoder', ok: false });
  // Al terminar la animación, conservar los puntajes exactos de los dos formularios.
  var it = sel.item;
  if(it && it.modelos && S.c === it.pais && S.a === it.asn_nuevo && S.i === it.ip_nueva && S.d === it.dispositivo_nuevo && S.h === it.hora){
    return it.modelos.map(function(m, i){ return Object.assign({}, out[i], m); });
  }
  return out;
}

// Panel de veredicto en Inicio: los 3 modelos juntos
function veredictoInicio(r, infoDest, vs){
  var lvl = r.alertas;
  var box = $('vd-inicio');
  if(!box) return;
  var activos = vs.filter(function(v){ return v.ok; });
  if(!activos.length){ box.hidden = true; return; }
  box.hidden = false; box.className = 'vd-inicio v' + lvl;
  var u = usuarioActivo, w = [], n = function(v){ return Number(v).toPrecision(3).replace('.', ','); };
  if(S.c !== u.pais) w.push('País distinto: ' + infoDest.nombre);
  if(S.a) w.push('Red (ASN) nueva');
  if(S.i) w.push('IP nunca vista');
  if(S.d) w.push('Dispositivo nuevo');
  var dh = Math.abs(S.h - u.hora); dh = Math.min(dh, 24 - dh);
  if(dh > 6) w.push('Hora inusual: ' + fh(S.h));
  if(r.regla) w.push(r.regla);
  $('vdi-ico').innerHTML = ic(r.icono);
  $('vdi-sub').textContent = lvl + ' de ' + activos.length + ' modelos marcan alerta';
  $('vdi-t').textContent = r.titulo;
  $('vdi-chips').innerHTML = w.length ? w.map(function(x){ return '<li class="bad">' + esc(x) + '</li>'; }).join('')
                                      : '<li class="ok">Sin cambios destacados en los datos comparados</li>';
  $('vdi-modelos').innerHTML = vs.map(function(v){
    if(!v.ok) return '<div class="vm lx"><b>' + v.nombre + '</b><span class="e">Sin entrenar</span><small>—</small></div>';
    return '<div class="vm l' + v.lvl + '"><b>' + v.nombre + '</b><span class="e">' + ['Normal', 'Sospechoso', 'Muy sospechoso'][v.lvl] + '</span><small>puntaje ' + n(v.score) + ' · umbral ' + n(v.umbral) + '</small></div>';
  }).join('');
  $('vdi-act').textContent = r.accion;
  $('vdi-nota').textContent = 'Cada modelo aporta un voto. El nivel indica riesgo estimado y no confirma un fraude.';
}

function render(){
  var home=(S.c === usuarioActivo.pais);
  var infoHome = getPaisInfo(usuarioActivo.pais);
  var infoDest = getPaisInfo(S.c);

  var extra = $('country').querySelector('[data-extra]');
  if(extra && extra.dataset.c !== S.c) extra.remove();
  if(!paisesUnicos.includes(S.c) && paisEnMapa(S.c) && !extra?.isConnected) botonPais(S.c).dataset.extra = '1';
  document.querySelectorAll('#country button').forEach(function(b){b.classList.toggle('on',b.dataset.c===S.c)});
  document.querySelectorAll('.seg[data-k]').forEach(function(g){g.querySelectorAll('button').forEach(function(b){var on=+b.dataset.v===S[g.dataset.k];b.classList.toggle('on',on);b.classList.toggle('warn',on&&b.dataset.v==='1')})});
  $('hv').textContent=fh(S.h);

  // Cada modelo registrado calcula su veredicto: 0 normal, 1 sospechoso, 2 muy sospechoso.

  var ctx = { S:S, usuario:usuarioActivo, paisNuevoForzado:paisNuevoForzado,
              home:home, infoHome:infoHome, infoDest:infoDest, datos:D };
  Object.keys(modulos).forEach(function(id){
    try {
      modulos[id].render(ctx);
    } catch(err){ console.error('Error en el módulo "'+id+'":', err); }
  });
  var vs = veredictos();
  var r = riesgo(vs, sel.item && sel.item.regla);
  drawMap(r.alertas, r.color);
  marcarEscenario();
  veredictoInicio(r, infoDest, vs);
  if(window.PanelModelo) PanelModelo.pintar(vs, { S: S, usuario: usuarioActivo, item: sel.item, hayDatos: !!D.desdeCSV, fh: fh, infoHome: infoHome, infoDest: infoDest, puntos: D.trainPts });
}

// El simulador reproduce fraudes REALES (D.ataques_reales) con el hogar,
// dispositivo y hora habitual de la víctima. Si no hay fraudes, usa uno sintético.
// Listas de accesos reales del CSV (cada fila se puede simular)
function filaLista(t, a, i){
  var c = [], dh = Math.abs(a.hora - a.hora_home); dh = Math.min(dh, 24 - dh);
  if(t !== 'normal'){
    if(a.asn_nuevo) c.push('Red nueva');
    if(a.ip_nueva) c.push('IP nueva');
    if(a.dispositivo_nuevo) c.push('Dispositivo nuevo');
    if(dh > 6) c.push('Hora inusual');
  }
  return '<button type="button" class="fr t-' + t + '" data-i="' + i + '" title="Cuenta …' + esc(String(a.id).slice(-5)) + ' · ' + esc(a.disp) + '">' +
    '<span class="fr-n">' + (i + 1) + '</span>' +
    '<span class="fr-m"><b>' + rutaFraude(a) + '<em>' + fh(a.hora) + '</em></b>' +
    (c.length ? '<span class="fr-c">' + c.map(function(x){ return '<i>' + esc(x) + '</i>'; }).join('') + '</span>' : '') + '</span>' +
    '<span class="fr-go">' + ic('play') + '</span></button>';
}
function renderLista(t){
  var T = TIPOS[t], box = $(T.lst); if(!box) return;
  var l = listaDe(t);
  if(!l.length){
    box.innerHTML = t === 'fraude'
      ? '<button type="button" class="fr t-fraude" data-i="0"><span class="fr-n">1</span><span class="fr-m"><b>Fraude de ejemplo (sintético)</b><small>Tu CSV no tiene fraudes utilizables: otro país, red, IP y dispositivo nuevos, a las 4:00</small></span><span class="fr-go">' + ic('play') + '</span></button>'
      : '<p class="fr-vacio">' + T.vacio + '</p>';
    return;
  }
  box.innerHTML = l.slice(0, 150).map(function(a, i){ return filaLista(t, a, i); }).join('');
}
function renderListas(){ Object.keys(TIPOS).forEach(renderLista); ocultarListas(); marcarFila(); resumenListas(); }
Object.keys(TIPOS).forEach(function(t){
  var T = TIPOS[t];
  $(T.lst).onclick = function(e){ var b = e.target.closest('[data-i]'); if(b) simular(t, +b.dataset.i); };
  $(T.sum).onclick = function(){ abrir(t); };
});

function simular(t, i, item){
  cancelSim();
  var my = ++simId, T = TIPOS[t], l = listaDe(t), a = item || (l.length ? l[i] : null), fin;
  abierto = null; ocultarListas();
  sel = { tipo: t, i: item ? -1 : (l.length ? i : 0), item: item || null }; marcarFila(); resumenListas();

  if (a) {
    usuarioActivo = { id: a.id, pais: a.home, disp: a.disp, hora: a.hora_home };
    fin = { c: a.pais, a: a.asn_nuevo, i: a.ip_nueva, d: a.dispositivo_nuevo, h: a.hora };
    paisNuevoForzado = a.pais_nuevo;
  } else {
    var dest = ['US','NO','DE','RU','BR','BO','GB','FR','CA','IN'].find(function(p){ return p !== usuarioActivo.pais; });
    fin = { c: dest, a: 1, i: 1, d: 1, h: 4 };
  }

  S = { c: usuarioActivo.pais, a: 0, i: 0, d: 0, h: usuarioActivo.hora };
  var init = Object.assign({}, S);
  $('hora').value = S.h;
  render();

  var TXT = t === 'fraude'
    ? { a: 'La red (ASN) cambia a una desconocida.', i: 'Aparece una IP nunca vista para esta cuenta.', d: 'Entra desde un dispositivo nuevo.', h: 'A una hora inusual para su dueño.', c: 'Y se conecta desde otro país.' }
    : { a: 'Se conecta desde otra red (ASN).', i: 'Con una IP que no había usado.', d: 'Desde un dispositivo nuevo.', h: 'A una hora distinta de la habitual.', c: 'Y desde otro país.' };
  var FIN = { fraude: 'Listo: este acceso era un fraude real. Mira qué modelos lo detectaron.',
              normal: 'Listo: este acceso era legítimo. Ningún modelo debería marcarlo.',
              viaje:  'Listo: este acceso era legítimo. Si algún modelo marca alerta, es una falsa alarma.' }[t];
  if(item && item.modelos) FIN = 'Simulación finalizada. ' + riesgo(item.modelos, item.regla).titulo + '.';
  // Al terminar de cargar los datos, el mapa anima el intento de acceso y su resultado.
  function enMapa(){
    if(!window.MapaSim) return;
    var r = riesgo(veredictos(), item && item.regla);
    var d = getPaisInfo(S.c);
    MapaSim.lanzar({ origen: pj.apply(null, d.coords), hogar: pj.apply(null, getPaisInfo(usuarioActivo.pais).coords),
      mismo: S.c === usuarioActivo.pais, riesgo: r });
  }
  var total = ['a','i','d','h','c'].filter(function(k){ return fin[k] !== init[k]; }).length, np = 0, paso = $('sim-paso');
  var quien = item && item.etiqueta ? item.etiqueta + '. ' : item ? 'Fila ' + item.fila + ' de tu Excel (' + T.nombre.toLowerCase() + '). ' : T.nombre + ' ' + (i + 1) + (a ? ' del CSV' : ' de ejemplo') + '. ';
  if (!total) { paso.textContent = quien + FIN; enMapa(); return; }
  paso.textContent = quien + 'Este es el acceso habitual de su dueño; ahora ' + (t === 'fraude' ? 'el atacante cambia' : 'cambian') + ' un dato cada vez…';
  var tt = 0;
  ['a','i','d','h','c'].forEach(function(k){
    if (fin[k] === init[k]) return;
    tt += 900;
    var idx = ++np;
    setTimeout(function(){
      if (my !== simId) return;
      paso.textContent = 'Paso ' + idx + ' de ' + total + ': ' + TXT[k];
      S[k] = fin[k];
      if (k === 'h') $('hora').value = S.h;
      render();
      if(window.MapaSim) MapaSim.paso(TXT[k]);
    }, tt);
  });
  setTimeout(function(){ if (my === simId){ paso.textContent = FIN; enMapa(); } }, tt + 1000);
}
renderListas();

// Sin CSV entrenado no hay dueño de cuenta, simulador ni mapa: solo el aviso de «Sin datos todavía».
function setSinDatos(v){
  var barra = $('user-select') && $('user-select').closest('.card'), grid = document.querySelector('.main-grid');
  if(barra) barra.style.display = v ? 'none' : '';
  if(grid) grid.style.display = v ? 'none' : '';
  var av = $('aviso-vacio'); if(av) av.style.display = v ? '' : 'none';
}
setSinDatos(true);

// Pestañas (Inicio / LOF / Deep Learning / Isolation Forest)
document.querySelectorAll('.tab').forEach(function(b){
  b.onclick=function(){
    document.querySelectorAll('.tab').forEach(function(t){
      var on=(t===b); t.classList.toggle('on',on); t.setAttribute('aria-selected',on);
    });
    document.querySelectorAll('.tabpanel').forEach(function(p){
      p.classList.toggle('on', p.id==='tab-'+b.dataset.tab);
    });
    var ds = $('card-dataset'); if(ds) ds.hidden = (b.dataset.tab !== 'principal');
  };
});

// Reemplaza los dueños de cuenta y los ataques del simulador (al entrenar con otro CSV)
function reemplazarUsuarios(usuarios, ataques, normales, viajes, totales){
  cancelSim();
  var optAtk = $('opt-atk'); if(optAtk) optAtk.remove();
  usuariosDB = usuarios; atks = ataques || []; atkIdx = 0;
  norms = normales || []; viajs = viajes || []; tot = totales || {};
  renderListas();
  usuarioActivo = usuariosDB[0];
  S = { c: usuarioActivo.pais, a: 0, i: 0, d: 0, h: usuarioActivo.hora };
  paisNuevoForzado = null;
  $('hora').value = S.h;
  renderSelectUsuarios();
  render();
  setSinDatos(false);
}

// API para los modelos (modelos/<carpeta>/<nombre>.js)
window.APP = {
  riesgo: riesgo,
  ic: ic, esc: esc, fh: fh, getPaisInfo: getPaisInfo, flagHtml: flagHtml, datos: D,
  paisConocido: function(c){ return Object.prototype.hasOwnProperty.call(PAISES_DB, c); },
  paisEnMapa: paisEnMapa,
  reemplazarUsuarios: reemplazarUsuarios,
  // Puntuadores de Isolation Forest y Deep Learning para accesos escritos a mano (js/simulador_ia.js)
  puntuarIF: puntuarIF, puntuarDL: puntuarDL,
  // Al cargar un CSV nuevo: se borra lo calculado con el anterior hasta volver a entrenar.
  vaciar: function(){
    cancelSim(); D.desdeCSV = false; setSinDatos(true);
    if(typeof window.APP.lofVaciar === 'function') window.APP.lofVaciar();
    if(window.IF_API && window.IF_API.vaciar) window.IF_API.vaciar();
  },
  estado: function(){ return { S:S, usuario:usuarioActivo, paisNuevoForzado:paisNuevoForzado }; },
  registrar: function(id, mod){ modulos[id] = mod; render(); },
  render: render,
  // Simula un acceso cualquiera del CSV (lo usa la tabla «Datos del data set»). Devuelve false si aún no hay simulador.
  simularAcceso: function(item){
    if(!item || !D.desdeCSV) return false;
    simular(item.real === true || item.real === 1 ? 'fraude' : (item.pais !== item.home ? 'viaje' : 'normal'), 0, item);
    return true;
  },
  simuladorListo: function(){ return !!D.desdeCSV; }
};

render();
})();
