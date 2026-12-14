/* ===== Datos del data set · IA =====
   Tabla con TODOS los registros del CSV cargado en Inicio, un buscador que mira todas las columnas
   (también los números) y, al lado de cada fila, el veredicto: fraude (y de qué tipo) o no fraude.
   El veredicto sale de LOF e Isolation Forest ya entrenados (ENTRENADOR.puntuarFilas). */
(function(){
'use strict';
var $ = function(i){ return document.getElementById(i); };
var A = window.APP, E = window.ENTRENADOR;
if(!$('card-tabla-datos') || !A || !E) return;

var esc = A.esc;
var fmt = function(n){ return String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };

/* Pasa a minúsculas y quita acentos SIN cambiar la longitud (así se pueden resaltar coincidencias). */
function plegar(s){
  s = String(s); var o = '';
  for(var i = 0; i < s.length; i++){
    var c = s.charAt(i), n = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    o += n.length ? n.charAt(0) : c;
  }
  return o;
}

var rows = [];          // una entrada por registro del CSV
var vista = [];         // índices de `rows` que cumplen búsqueda + filtro
var IA = null;          // null = sin entrenar; 'calculando'; 'listo'
var q = '', filtro = 'todos', pagina = 0, porPagina = 1, terminos = [];
var UMB = { lof: null, iff: null };   // umbrales de cada modelo
var elegida = -1;       // fila simulada
var token = 0;          // descarta cálculos viejos si se carga otro CSV

/* ---------- Construcción de las filas ---------- */
function construir(){
  var est = E.estado, f = est && est.filas, b = est && est.base;
  rows = [];
  if(!f || !b) return;
  // Hora habitual de cada cuenta: promedio circular de sus accesos legítimos (para detectar «hora inusual»).
  var ang = new Map();
  f.forEach(function(r, i){
    if(r.incident) return;
    var a = ang.get(r.user) || [0, 0]; a[0] += b.X[i][0]; a[1] += b.X[i][1]; ang.set(r.user, a);
  });
  // Hogar de cada cuenta (país más frecuente) y su primer acceso legítimo: igual que el simulador.
  var primero = new Map(), paises = new Map(), r2 = function(v){ return Math.round(v * 100) / 100; };
  b.orden.forEach(function(i){
    var r = f[i]; if(r.incident) return;
    if(!primero.has(r.user)) primero.set(r.user, r);
    var m = paises.get(r.user) || new Map(); m.set(r.values[0], (m.get(r.values[0]) || 0) + 1); paises.set(r.user, m);
  });
  var hogar = function(u){
    var mejor = null, bc = -1, m = paises.get(u); if(!m) return null;
    m.forEach(function(c, p){ if(c > bc || (c === bc && p < mejor)){ mejor = p; bc = c; } });
    return mejor;
  };
  rows = f.map(function(r, i){
    var x = b.X[i], a = ang.get(r.user), inusual = 0;
    if(a && (a[0] || a[1])){
      var hh = ((Math.atan2(a[0], a[1]) * 24 / (2 * Math.PI)) % 24 + 24) % 24, h = r.minute / 60, d = Math.abs(h - hh);
      inusual = Math.min(d, 24 - d) > 6 ? 1 : 0;
    }
    var code = r.values[0], nombre = A.getPaisInfo(code).nombre;
    var o = { n: r.excel || r.line + 1, ix: r.indice || '', user: r.user, date: r.date, code: code, pais: nombre, nav: r.values[1], disp: r.values[2], os: r.os, ip: r.ip, asn: r.asn,
              ok: !r.failed, real: !!r.incident,
              nov: { pais: x[3], asn: x[4], ip: x[5], disp: x[6], hora: inusual },
              ia: null, lof: false, iff: false, tipo: '', chips: [], sim: null };
    var home = hogar(r.user), p0 = primero.get(r.user);
    if(home && p0 && A.paisConocido(home) && A.paisConocido(code))
      o.sim = { fila: o.n, id: r.user, home: home, pais: code, real: !!r.incident, disp: p0.values[2] + ' (' + p0.values[1].slice(0, 15) + ')',
                hora: r2(r.minute / 60), hora_home: r2(p0.minute / 60), pais_nuevo: x[3], asn_nuevo: x[4], ip_nueva: x[5], dispositivo_nuevo: x[6] };
    o.base = plegar([o.n, o.ix, o.user, o.date, code, nombre, o.nav, o.disp, o.os, o.ip, o.asn, o.ok ? 'login exitoso' : 'login fallido',
                     o.real ? 'toma de cuenta fraude real' : 'legitimo'].join(' | '));
    o.hay = o.base;
    return o;
  });
}

/* ---------- Veredicto de la IA ---------- */
function describir(o){
  var N = o.nov, c = [];
  if(N.pais) c.push('país nuevo');
  if(N.asn) c.push('red (ASN) nueva');
  if(N.ip) c.push('IP nueva');
  if(N.disp) c.push('dispositivo nuevo');
  if(N.hora) c.push('hora inusual');
  if(!o.ok) c.push('login fallido');
  var n = N.pais + N.asn + N.ip + N.disp, tipo;
  if(n >= 2) tipo = N.pais ? 'Posible toma de cuenta desde otro país' : 'Posible toma de cuenta';
  else if(n === 1) tipo = N.pais ? 'Acceso desde otro país' : N.ip ? 'Acceso desde una IP nueva' : N.asn ? 'Acceso desde una red nueva' : 'Acceso desde un dispositivo nuevo';
  else tipo = N.hora ? 'Acceso a hora inusual' : 'Comportamiento atípico';
  return { tipo: tipo, chips: c };
}
function aplicarVeredictos(res){
  UMB = { lof: res.umbralLof, iff: res.umbralIf, dl: res.umbralDl };
  rows.forEach(function(o, i){
    var l = res.lof ? res.lof[i] >= res.umbralLof : false, f = res.iforest ? res.iforest[i] >= res.umbralIf : false;
    o.sl = res.lof ? res.lof[i] : null; o.si = res.iforest ? res.iforest[i] : null;
    var p = res.dl && res.dl[i] !== null ? res.dl[i] > res.umbralDl : false;
    o.sd = res.dl ? res.dl[i] : null; o.dl = p;
    o.lof = l; o.iff = f; o.ia = (l || f || p) ? 1 : 0;
    var d = o.ia ? describir(o) : { tipo: '', chips: [] };
    o.tipo = d.tipo; o.chips = d.chips;
    o.hay = o.base + ' | ' + plegar(o.ia ? 'fraude ' + d.tipo + ' ' + d.chips.join(' ') + (l ? ' lof' : '') + (f ? ' isolation forest' : '') + (p ? ' autoencoder deep learning' : '') : 'no es fraude normal') +
            (o.ia && !o.real ? ' falsa alarma' : '') + (!o.ia && o.real ? ' fraude omitido' : '');
  });
}

/* ---------- Búsqueda ---------- */
function leerTerminos(txt){
  var out = [], re = /"([^"]+)"|(\S+)/g, m;
  while((m = re.exec(txt))) out.push(plegar(m[1] || m[2]));
  return out;
}
function exacta(o, t){
  return String(o.n) === t || o.ix === t || plegar(o.user) === t || plegar(o.ip) === t || plegar(o.asn) === t || plegar(o.code) === t || plegar(o.pais) === t;
}
function filtrar(){
  terminos = leerTerminos(q.trim());
  var lista = [];
  for(var i = 0; i < rows.length; i++){
    var o = rows[i];
    if(filtro === 'ia-fraude' && o.ia !== 1) continue;
    if(filtro === 'ia-normal' && o.ia !== 0) continue;
    var ok = true;
    for(var k = 0; k < terminos.length; k++){ if(o.hay.indexOf(terminos[k]) < 0){ ok = false; break; } }
    if(ok) lista.push(i);
  }
  // Con un solo término, las coincidencias exactas (p. ej. la fila #150) salen primero.
  if(terminos.length === 1 && lista.length > 1){
    var t = terminos[0], ex = [], resto = [];
    lista.forEach(function(i){ (exacta(rows[i], t) ? ex : resto).push(i); });
    lista = ex.concat(resto);
  }
  vista = lista; pagina = 0;
}

/* ---------- Pintado ---------- */
function resaltar(texto){
  texto = String(texto);
  if(!terminos.length) return esc(texto);
  var p = plegar(texto), marca = new Array(texto.length).fill(false), hubo = false;
  terminos.forEach(function(t){
    if(!t) return;
    for(var i = p.indexOf(t); i >= 0; i = p.indexOf(t, i + t.length)){ hubo = true; for(var j = i; j < i + t.length; j++) marca[j] = true; }
  });
  if(!hubo) return esc(texto);
  var out = '', abierto = false;
  for(var k = 0; k < texto.length; k++){
    if(marca[k] && !abierto){ out += '<mark>'; abierto = true; }
    if(!marca[k] && abierto){ out += '</mark>'; abierto = false; }
    out += esc(texto.charAt(k));
  }
  return out + (abierto ? '</mark>' : '');
}
function num(v){ return Number(v).toPrecision(3).replace('.', ','); }
/* Puntaje de cada modelo frente a su umbral: es lo que decide si hay alerta. */
function puntajes(o){
  var l = [];
  if(o.sl !== null && o.sl !== undefined) l.push('LOF ' + num(o.sl) + (o.lof ? ' ≥ ' : ' < ') + num(UMB.lof));
  if(o.si !== null && o.si !== undefined) l.push('Isolation Forest ' + num(o.si) + (o.iff ? ' ≥ ' : ' < ') + num(UMB.iff));
  if(o.sd !== null && o.sd !== undefined) l.push('Autoencoder ' + num(o.sd) + (o.dl ? ' > ' : ' ≤ ') + num(UMB.dl));
  return l.join(' · ');
}
function habituales(o){
  var N = o.nov, h = [];
  if(!N.pais) h.push('mismo país de siempre');
  if(!N.asn) h.push('red (ASN) habitual');
  if(!N.ip) h.push('IP ya conocida');
  if(!N.disp) h.push('dispositivo conocido');
  if(!N.hora) h.push('hora habitual');
  if(o.ok) h.push('login exitoso');
  return h;
}
function celdaIA(o){
  if(IA === null) return '<span class="td-pill td-pend">Sin entrenar</span>';
  if(IA === 'calculando') return '<span class="td-pill td-pend">Calculando…</span>';
  var aviso = (o.ia && !o.real) ? '<em class="td-mal">Falsa alarma: en tu CSV es legítimo</em>' : (!o.ia && o.real) ? '<em class="td-mal">Fraude omitido: en tu CSV es toma de cuenta</em>' : '';
  if(o.ia){
    var m = [o.lof ? 'LOF' : '', o.iff ? 'Isolation Forest' : '', o.dl ? 'Autoencoder' : ''].filter(Boolean).join(' + ');
    return '<span class="td-pill td-fraude">Fraude</span><span class="td-det"><b>' + esc(o.tipo) + '</b>' +
           (o.chips.length ? '<small>Cambió: ' + o.chips.map(esc).join(' · ') + '</small>' : '') +
           '<small class="td-pj"><b>Por qué:</b> lo marca ' + esc(m) + ' (' + esc(puntajes(o)) + ')</small>' + aviso + '</span>';
  }
  var d = describir(o), todo = !d.chips.length;
  return '<span class="td-pill td-ok">No es fraude</span><span class="td-det"><b>' + (todo ? 'Todo coincide con sus hábitos' : 'Hay cambios, pero los modelos no los ven sospechosos') + '</b>' +
         (todo ? '' : '<small>Cambió: ' + d.chips.map(esc).join(' · ') + '</small>') +
         '<small class="td-hab">✓ ' + esc(habituales(o).join(' · ')) + '</small>' +
         '<small class="td-pj"><b>Por qué no:</b> ningún modelo supera su umbral (' + esc(puntajes(o)) + ')</small>' + aviso + '</span>';
}
function botonSim(o, idx){
  var listo = IA === 'listo' && A.simuladorListo && A.simuladorListo();
  var motivo = !listo ? 'Entrena los 3 modelos para simular este acceso' : !o.sim ? 'No se puede simular: la cuenta no tiene historial legítimo o su país no está en el mapa' : 'Simular este acceso arriba';
  return '<button type="button" class="td-play" data-i="' + idx + '" title="' + motivo + '"' + (listo && o.sim ? '' : ' disabled') + '><svg class="i"><use href="#i-play"/></svg>Simular</button>';
}
function fila(o, idx){
  var cls = ((IA === 'listo' && o.ia) ? ' td-fr' : '') + (idx === elegida ? ' td-sel' : ''); cls = cls ? ' class="' + cls.trim() + '"' : '';
  return '<tr' + cls + '><td class="td-n">' + resaltar(o.n) + '</td><td class="td-ix td-m">' + resaltar(o.ix) + '</td><td class="td-u">' + resaltar(o.user) + '</td><td class="td-nw">' + resaltar(o.date) + '</td>' +
    '<td class="td-nw">' + A.flagHtml(o.code, 14) + resaltar(o.pais) + (o.pais !== o.code ? ' <small class="td-c">' + resaltar(o.code) + '</small>' : '') + '</td>' +
    '<td>' + resaltar(o.nav) + '<small class="td-s2">' + resaltar(o.disp) + ' · ' + resaltar(o.os) + '</small></td>' +
    '<td class="td-nw td-m">' + resaltar(o.ip) + '<small class="td-s2">ASN ' + resaltar(o.asn) + '</small></td>' +
    '<td class="td-nw ' + (o.ok ? '' : 'td-bad') + '">' + (o.ok ? 'Exitoso' : 'Fallido') + '</td>' +
    '<td class="td-nw ' + (o.real ? 'td-bad' : '') + '">' + (o.real ? 'Toma de cuenta' : 'Legítimo') + '</td>' +
    '<td class="td-sim">' + botonSim(o, idx) + '</td><td class="td-ia">' + celdaIA(o) + '</td></tr>';
}
function resumen(){ /* sin franja de totales encima del buscador */ }
function pintar(){
  var hay = rows.length > 0, paginas = Math.max(1, Math.ceil(vista.length / porPagina));
  pagina = Math.min(pagina, paginas - 1);
  $('td-q').disabled = !hay;
  $('td-tabla').classList.toggle('td-sin-indice', !rows.some(function(o){ return o.ix; }));
  // La tabla solo aparece cuando buscas algo o eliges un filtro; así no empuja el simulador ni el mapa.
  var ver = hay && vista.length && (q.trim() || filtro !== 'todos');
  $('td-scroll').hidden = !ver;
  $('td-pie').hidden = !ver;
  
  document.querySelectorAll('#td-filtros button').forEach(function(b){
    var on = b.dataset.f === filtro, nec = b.dataset.f.indexOf('ia-') === 0;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.disabled = !hay || (nec && IA !== 'listo');
    b.title = (nec && IA !== 'listo') ? 'Entrena los 3 modelos para usar este filtro' : '';
  });
  resumen();
  if(!hay) return;
  var ini = pagina * porPagina, tr = vista.slice(ini, ini + porPagina).map(function(i){ return fila(rows[i], i); }).join('');
  $('td-cuerpo').innerHTML = tr;
  $('td-scroll').scrollTop = 0;
  $('td-pagina').textContent = (porPagina === 1 ? 'Resultado ' : 'Página ') + fmt(pagina + 1) + ' de ' + fmt(paginas);
  $('td-prim').disabled = $('td-ant').disabled = pagina === 0;
  $('td-sig').disabled = $('td-ult').disabled = pagina >= paginas - 1;
  var info;
  if(!vista.length) info = 'Ningún registro coincide' + (q.trim() ? ' con «' + q.trim() + '»' : '') + '. Prueba con otro número o palabra, o cambia el filtro.';
  else if(!ver) info = fmt(rows.length) + ' registros.';
  else if(porPagina === 1) {
    info = 'Resultado ' + fmt(pagina + 1) + ' de ' + fmt(vista.length) + (vista.length !== rows.length ? ' coincidencias' : ' registros') + (terminos.length === 1 && vista.length > 1 ? ' (la coincidencia exacta va primero)' : '') + '. Usa ‹ › para ver el siguiente.';
    if(IA === null) info += ' Entrena los 3 modelos para ver el veredicto.';
  } else {
    info = 'Mostrando ' + fmt(ini + 1) + '–' + fmt(Math.min(vista.length, ini + porPagina)) + ' de ' + fmt(vista.length) + (vista.length !== rows.length ? ' coincidencias (' + fmt(rows.length) + ' registros en total)' : ' registros');
    if(IA === null) info += '. Entrena los 3 modelos para ver el veredicto.';
    if(E.estado && E.estado.truncado) info += ' · El CSV se recortó a sus primeros ' + fmt(rows.length) + ' registros.';
  }
  $('td-info').textContent = info;
}
function refrescar(){ filtrar(); pintar(); }

/* ---------- Eventos ---------- */
var espera = null;
$('td-q').addEventListener('input', function(){ q = this.value; clearTimeout(espera); espera = setTimeout(refrescar, 120); });
$('td-filtros').addEventListener('click', function(e){
  var b = e.target.closest('button[data-f]'); if(!b || b.disabled) return;
  filtro = b.dataset.f; refrescar();
});
$('td-cuerpo').addEventListener('click', function(e){
  var b = e.target.closest('.td-play'); if(!b || b.disabled) return;
  var i = +b.dataset.i, o = rows[i];
  if(!o || !o.sim || !A.simularAcceso(Object.assign({ ia: o.ia, sc: { 'Autoencoder': o.sd, 'Isolation Forest': o.si } }, o.sim))) return;
  elegida = i;
  document.querySelectorAll('#td-cuerpo tr.td-sel').forEach(function(t){ t.classList.remove('td-sel'); });
  b.closest('tr').classList.add('td-sel');
  var destino = document.querySelector('.card-geo');
  if(destino) destino.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('td-por').onchange = function(){ porPagina = +this.value; pagina = 0; pintar(); };
$('td-prim').onclick = function(){ pagina = 0; pintar(); };
$('td-ant').onclick = function(){ pagina = Math.max(0, pagina - 1); pintar(); };
$('td-sig').onclick = function(){ pagina++; pintar(); };
$('td-ult').onclick = function(){ pagina = Math.ceil(vista.length / porPagina) - 1; pintar(); };

document.addEventListener('dataset:cargado', function(){
  token++; IA = null; elegida = -1; construir();
  if(!rows.length){ q = ''; $('td-q').value = ''; filtro = 'todos'; vista = []; pintar(); $('td-info').textContent = 'Carga un CSV en «Dataset de entrenamiento» para ver aquí tus datos.'; return; }
  if(filtro.indexOf('ia-') === 0) filtro = 'todos';
  refrescar();
});
document.addEventListener('dataset:entrenado', async function(){
  if(!rows.length) return;
  var mio = ++token;
  IA = 'calculando'; pintar();
  var res;
  try{
    res = await E.puntuarFilas(function(txt, v){ if(mio === token) $('td-info').textContent = 'Calculando el veredicto (' + txt + ')… ' + Math.round(v * 100) + ' %'; });
  }catch(err){ console.error(err); if(mio === token){ IA = null; pintar(); $('td-info').textContent = 'No se pudo calcular el veredicto: ' + err.message; } return; }
  if(mio !== token || res.cancelado) return;
  if(!res.lof && !res.iforest && !res.dl){ IA = null; pintar(); return; }
  aplicarVeredictos(res);
  IA = 'listo';
  refrescar();
});

pintar();
})();
