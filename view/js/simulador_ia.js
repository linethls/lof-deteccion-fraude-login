/* ===== Simulador: dos logins de la MISMA cuenta, un solo veredicto =====
   Botón «Simular» de Inicio (tarjeta «Nuevo inicio de sesión»). Se llenan dos accesos seguidos de una misma cuenta, se puntúan con LOF,
   Isolation Forest y Autoencoder ya entrenados (mismas variables y umbrales que la tabla) y se explica por qué
   se marca el par como fraude o lo deja pasar (incluye viaje imposible entre ambos), y qué tendría que cambiar. */
(function(){
'use strict';
var $ = function(i){ return document.getElementById(i); };
var A = window.APP, E = window.ENTRENADOR;
if(!A || !E || !$('sia-abrir') || !$('sia')) return;
var esc = A.esc;
var n3 = function(v){ return Number(v).toFixed(3).replace('.', ','); };
var EXTRA = Object.keys(window.COORDS_PAISES);
var SOSP = ['RU','NO','US','BR','IN','DE','TH'];
var SEN = [{ k: 'pais', n: 'País' }, { k: 'ip', n: 'IP' }, { k: 'disp', n: 'Dispositivo' }, { k: 'asn', n: 'Red (ASN)' }, { k: 'hora', n: 'Hora' }, { k: 'fallo', n: 'Login fallido' }];
var construido = null, ref = null, porUser = null, glob = null;

function listo(){ return !!(E.estado && E.estado.filas && E.estado.base); }
function clave(dev, os, nav){ return dev + '|' + os + '|' + nav; }
function fh(h){ var t = Math.round(h * 60) % 1440; return ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2); }

/* ---------- Historial de cada cuenta (solo accesos legítimos) ---------- */
function indice(){
  var f = E.estado.filas;
  if(ref === f) return;
  ref = f; porUser = new Map(); glob = { nav: new Map(), os: new Map(), dev: new Map(), pais: new Map() };
  var sum = function(m, k){ if(k) m.set(k, (m.get(k) || 0) + 1); };
  f.forEach(function(r){
    sum(glob.nav, r.values[1]); sum(glob.dev, r.values[2]); sum(glob.os, r.os); sum(glob.pais, r.values[0]);
    if(r.incident) return;
    var a = porUser.get(r.user); if(!a) porUser.set(r.user, a = []); a.push(r);
  });
}
function topDe(rows, fn){
  var m = new Map(), mejor = '', c = 0;
  rows.forEach(function(r){ var k = fn(r); if(k) m.set(k, (m.get(k) || 0) + 1); });
  m.forEach(function(v, k){ if(v > c){ mejor = k; c = v; } });
  return mejor;
}
function perfil(user){
  indice();
  var h = user ? porUser.get(user) || [] : [], p = { n: h.length, pais: new Set(), asn: new Set(), ip: new Set(), disp: new Set(), ultimo: '' }, sx = 0, sy = 0;
  h.forEach(function(r){
    p.pais.add(r.values[0]); p.asn.add(r.asn); p.ip.add(r.ip); p.disp.add(clave(r.values[2], r.os, r.values[1]));
    if(r.date > p.ultimo) p.ultimo = r.date;
    var a = 2 * Math.PI * r.minute / 1440; sx += Math.sin(a); sy += Math.cos(a);
  });
  p.hora = h.length ? ((Math.atan2(sx, sy) * 24 / (2 * Math.PI)) % 24 + 24) % 24 : 12;
  p.top = { pais: topDe(h, function(r){ return r.values[0]; }), asn: topDe(h, function(r){ return r.asn; }), ip: topDe(h, function(r){ return r.ip; }),
            nav: topDe(h, function(r){ return r.values[1]; }), os: topDe(h, function(r){ return r.os; }), dev: topDe(h, function(r){ return r.values[2]; }) };
  return p;
}
function otro(m, actual){
  var l = Array.from(m.entries()).sort(function(a, b){ return b[1] - a[1]; });
  for(var i = 0; i < l.length; i++) if(l[i][0] !== actual) return l[i][0];
  return actual;
}
function otroPais(p){ return SOSP.find(function(c){ return !p.pais.has(c); }) || 'RU'; }

/* ---------- Registros de ejemplo ---------- */
function fechaSug(p, hora){
  var base = p.ultimo ? new Date(p.ultimo.replace(' ', 'T').slice(0, 19) + 'Z') : new Date(Date.UTC(2023, 0, 1));
  if(isNaN(base)) base = new Date(Date.UTC(2023, 0, 1));
  var gap = Math.max(3600, Math.expm1(E.estado.base.mean[7]) || 86400), m = Math.round(hora * 60) % 1440;
  var d = new Date(base.getTime() + gap * 1000);
  d.setUTCHours(Math.floor(m / 60), m % 60, 0, 0);
  if(d <= base) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 16);
}
// Acceso legítimo real de la cuenta con su combinación de dispositivo más frecuente (así nada resulta «nuevo»)
function filaTipica(user){
  var m = new Map(), mejor = null;
  (porUser.get(user) || []).forEach(function(r){
    var k = clave(r.values[2], r.os, r.values[1]), e = m.get(k); if(!e) m.set(k, e = { n: 0 }); e.n++; e.r = r;
    if(!mejor || e.n >= mejor.n) mejor = e;
  });
  return mejor && mejor.r;
}
function habitual(user){
  var p = perfil(user), t = p.top, r = filaTipica(user);
  if(r) return { user: user, fecha: fechaSug(p, p.hora), pais: r.values[0], ip: r.ip, asn: r.asn, nav: r.values[1], os: r.os, dev: r.values[2], ok: true };
  return { user: user, fecha: fechaSug(p, p.hora), pais: t.pais || 'BO', ip: t.ip, asn: t.asn, nav: t.nav, os: t.os, dev: t.dev, ok: true };
}
function sospechoso(user){
  var p = perfil(user), t = p.top, i = 1, ip, asn = 64500, hora = (p.hora + 12) % 24;
  do { ip = '203.0.113.' + (i++); } while(p.ip.has(ip));
  while(p.asn.has(String(asn))) asn++;
  return { user: user, fecha: fechaSug(p, hora), pais: otroPais(p), ip: ip, asn: String(asn), nav: otro(glob.nav, t.nav), os: otro(glob.os, t.os), dev: otro(glob.dev, t.dev), ok: true };
}

/* ---------- Puntuación ---------- */
function contexto(r, prev){
  var p = perfil(r.user), m = /^(\d{4}-\d{2}-\d{2})[T ](\d\d):(\d\d)/.exec(r.fecha);
  if(!m) return { error: 'Escribe una fecha y hora válidas.' };
  // Sin historial, el primer acceso es la única referencia para el segundo.
  if(!p.n && prev){
    p.referencia = true;
    p.top = prev;
    p.hora = Number(prev.fecha.slice(11, 13)) + Number(prev.fecha.slice(14, 16)) / 60;
    p.pais.add(prev.pais);
    if(prev.ip) p.ip.add(prev.ip);
    if(prev.asn) p.asn.add(prev.asn);
    p.disp.add(clave(prev.dev, prev.os, prev.nav));
  }
  if(!r.pais) return { error: 'Elige el país de conexión.' };
  var h = +m[2] + +m[3] / 60, b = E.estado.base;
  var nuevo = function(set, v){ return (p.n || (p.referencia && set.size)) && v && !set.has(v) ? 1 : 0; };
  var nov = [nuevo(p.pais, r.pais), nuevo(p.asn, r.asn), nuevo(p.ip, r.ip), nuevo(p.disp, r.dev || r.os || r.nav ? clave(r.dev, r.os, r.nav) : '')];
  var seg = b.mean[7];
  var ant = prev ? prev.fecha.slice(0, 16) + ':00' : (p.ultimo ? p.ultimo.replace(' ', 'T').slice(0, 19) : '');
  if(ant){
    var d = (Date.parse(m[1] + 'T' + m[2] + ':' + m[3] + ':00Z') - Date.parse(ant + 'Z')) / 1000;
    if(d > 0 || (p.referencia && d === 0)) seg = Math.log1p(d);
  }
  var dh = Math.abs(h - p.hora); dh = Math.min(dh, 24 - dh);
  return { p: p, h: h, ok: r.ok, nov: nov, seg: seg, pais: r.pais, disp: r.dev + ' (' + r.nav + ')', inusual: (p.n || p.referencia) && dh > 6 ? 1 : 0 };
}
function modelos(c){
  var b = E.estado.base, R = E.resultados, t = 2 * Math.PI * c.h / 24, out = [], s, u, r;
  var raw = [Math.sin(t), Math.cos(t), c.ok ? 1 : 0, c.nov[0], c.nov[1], c.nov[2], c.nov[3], c.seg];
  var z = raw.map(function(v, j){ return (v - b.mean[j]) / b.sd[j]; });
  if(R.lof && R.lof.obj){ s = R.lof.obj.score(R.lof.v6(z)); u = R.lof.thr; out.push({ id: 'lof', nombre: 'LOF', ok: true, score: s, umbral: u, lvl: s < u ? 0 : (s < u * 1.6 ? 1 : 2) }); }
  else out.push({ id: 'lof', nombre: 'LOF', ok: false });
  r = null; try { r = A.puntuarIF(raw); } catch(e){}
  out.push(r ? { id: 'if', nombre: 'Isolation Forest', ok: true, score: r.score, umbral: r.umbral, lvl: r.score < r.umbral ? 0 : ((r.score - r.umbral) / (1 - r.umbral) >= 0.5 ? 2 : 1) } : { id: 'if', nombre: 'Isolation Forest', ok: false });
  r = null; try { r = A.puntuarDL({ fila: null, mostrar: false, pais: c.pais, paisNuevo: c.nov[0], dispNuevo: c.nov[3], disp: c.disp, hora: c.h }); } catch(e){}
  out.push(r ? { id: 'dl', nombre: 'Autoencoder', ok: true, score: r.score, umbral: r.umbral, lvl: r.score <= r.umbral ? 0 : (r.score <= r.umbral * 1.6 ? 1 : 2) } : { id: 'dl', nombre: 'Autoencoder', ok: false });
  return Object.assign({ mods: out }, A.riesgo(out));
}

/* ---------- «¿Y si…?»: qué cambiaría el resultado ---------- */
function activa(c, k){ return k === 'pais' ? c.nov[0] : k === 'asn' ? c.nov[1] : k === 'ip' ? c.nov[2] : k === 'disp' ? c.nov[3] : k === 'hora' ? c.inusual : (c.ok ? 0 : 1); }
function variante(c, k, valor){
  var v = Object.assign({}, c, { nov: c.nov.slice() }), t = c.p.top;
  if(k === 'pais'){ v.nov[0] = valor; v.pais = valor ? otroPais(c.p) : (t.pais || c.pais); }
  else if(k === 'asn') v.nov[1] = valor;
  else if(k === 'ip') v.nov[2] = valor;
  else if(k === 'disp'){ v.nov[3] = valor; if(!valor) v.disp = (t.dev || 'desktop') + ' (' + (t.nav || '') + ')'; }
  else if(k === 'hora'){ v.h = valor ? (c.p.hora + 12) % 24 : c.p.hora; v.inusual = valor; }
  else v.ok = valor ? 0 : 1;
  return v;
}
function nom(k){ return SEN.find(function(s){ return s.k === k; }).n; }
function cambios(c, res){
  var out = [], act = SEN.filter(function(s){ return activa(c, s.k); }), ina = SEN.filter(function(s){ return !activa(c, s.k); });
  if(!c.p.n) return ['Esta cuenta no tiene historial en el CSV, así que no hay hábitos con qué comparar.'];
  if(res.alertas){
    act.forEach(function(s){
      var r = modelos(variante(c, s.k, 0));
      if(!r.alertas) out.push('Si «' + s.n + '» fuera la habitual, ya no sería fraude.');
      else if(r.alertas < res.alertas) out.push('Si «' + s.n + '» fuera la habitual, las alertas bajarían de ' + res.alertas + ' a ' + r.alertas + ' modelos.');
    });
    if(!out.length) out.push('Ninguna señal sola lo explica: es la combinación de ' + act.map(function(s){ return s.n.toLowerCase(); }).join(' + ') + '. Con todo habitual pasaría como normal.');
  } else {
    ina.forEach(function(s){
      var r = modelos(variante(c, s.k, 1));
      if(r.alertas) out.push('Si «' + s.n + '» fuera nueva, se marcaría (' + r.alertas + ' de ' + r.n + ' modelos).');
    });
    if(!out.length){
      var v = c, usadas = [];
      for(var i = 0; i < ina.length; i++){
        v = variante(v, ina[i].k, 1); usadas.push(ina[i].n.toLowerCase());
        if(modelos(v).alertas){ out.push('Ninguna señal sola lo marcaría; hace falta combinar: ' + usadas.join(' + ') + '.'); break; }
      }
      if(!out.length) out.push('Ni cambiando todas las señales lo marcaría con estos modelos entrenados.');
    }
  }
  return out;
}

/* ---------- Resultado de un registro ---------- */
var FRASE = {
  lof: [function(m){ return 'Tiene vecinos normales muy parecidos (' + n3(m.score) + ' < ' + n3(m.umbral) + ').'; }, function(m){ return 'Queda lejos de los accesos normales más parecidos (' + n3(m.score) + ' ≥ ' + n3(m.umbral) + ').'; }],
  'if': [function(m){ return 'Cuesta aislarlo con cortes al azar: se parece a la mayoría (' + n3(m.score) + ' < ' + n3(m.umbral) + ').'; }, function(m){ return 'Los árboles lo aíslan en muy pocos cortes: es raro (' + n3(m.score) + ' ≥ ' + n3(m.umbral) + ').'; }],
  dl: [function(m){ return 'El autoencoder lo reconstruye casi sin error (' + n3(m.score) + ' ≤ ' + n3(m.umbral) + ').'; }, function(m){ return 'El autoencoder no logra reconstruirlo bien (error ' + n3(m.score) + ' > ' + n3(m.umbral) + ').'; }]
};
function chips(c, r){
  var P = A.getPaisInfo, p = c.p, t = p.top;
  if(!p.n) return '<li class="wa">Cuenta sin historial en el CSV: se evalúa como primer acceso (sin novedades)</li>';
  var l = [
    [c.nov[0], 'País ' + (c.nov[0] ? 'nuevo' : 'habitual') + ': ' + esc(P(c.pais).nombre)],
    [c.nov[1], 'Red (ASN) ' + (c.nov[1] ? 'nueva' : 'habitual') + (r.asn ? ': ' + esc(r.asn) : '')],
    [c.nov[2], 'IP ' + (c.nov[2] ? 'nunca vista' : 'habitual') + (r.ip ? ': ' + esc(r.ip) : '')],
    [c.nov[3], 'Dispositivo ' + (c.nov[3] ? 'nuevo' : 'habitual')],
    [c.inusual, c.inusual ? 'Hora inusual: ' + fh(c.h) + ' (habitual ~' + fh(p.hora) + ')' : 'Hora habitual: ' + fh(c.h)],
    [!c.ok, c.ok ? 'Login exitoso' : 'Login fallido']
  ];
  return l.map(function(x){ return '<li class="' + (x[0] ? 'bad' : 'ok') + '">' + x[1] + '</li>'; }).join('');
}

/* ---------- Un login ---------- */
var N_PERFILES = 16;
function idxPerfil(user){ var h = 0, t = String(user); for(var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h % N_PERFILES; }
function fotoPerfil(i){ return 'img/perfiles/p' + ('0' + (i + 1)).slice(-2) + '.png'; }
function perfil_html(x, q){
  var P = A.getPaisInfo, c = x.c, r = x.r, h = c.p.n > 0, pi = P(r.pais);
  var lvl = x.res.alertas, tag = x.res.titulo;
  // Con 2 o 3 alertas se muestra otra persona: quien entra podría no ser el dueño de la cuenta.
  var dueno = idxPerfil(r.user), intruso = lvl >= 2;
  var foto = fotoPerfil(intruso ? (dueno === 12 ? 5 : 12) : dueno);
  var ins = function(mal, bien, nuevo){
    if(!h && !(c.p.referencia && mal)) return '';
    var texto = c.p.referencia ? 'Cambio respecto al login 1' : (mal ? nuevo : bien);
    return '<span class="sia-b ' + (mal ? 'bad' : 'ok') + '">' + texto + '</span>';
  };
  var fila = function(t, v, b){ return '<div><dt>' + t + '</dt><dd>' + v + (b || '') + '</dd></div>'; };
  var disp = [r.dev, r.os, r.nav].filter(Boolean).map(esc).join(' · ');
  return '<div class="sia-prof s' + lvl + '"><div class="sia-av' + (intruso ? ' dif' : '') + '"><img src="' + foto + '" alt="' + (intruso ? 'Posible intruso' : 'Dueño de la cuenta') + '"></div>' +
    '<small class="sia-quien">' + (intruso ? 'Posible intruso' : 'Dueño de la cuenta') + '</small>' +
    '<b class="sia-pn">Login ' + x.k + '</b>' +
    '<span class="sia-ps">' + (r.user ? 'Cuenta …' + esc(String(r.user).slice(-6)) : 'Manual') + ' · ' + esc(r.fecha.replace('T', ' ')) + '</span>' +
    '<span class="sia-tag">' + tag + '</span>' +
    '<dl class="sia-pd">' +
      fila('País', A.flagHtml(r.pais, 18) + esc(pi.nombre), ins(c.nov[0], 'Habitual', 'Nuevo')) +
      fila('IP', esc(r.ip || '—'), ins(c.nov[2], 'Habitual', 'Nueva')) +
      fila('Red (ASN)', esc(r.asn || '—'), ins(c.nov[1], 'Habitual', 'Nueva')) +
      fila('Dispositivo', disp || '—', ins(c.nov[3], 'Habitual', 'Nuevo')) +
      fila('Hora', fh(c.h), ins(c.inusual, 'Habitual', 'Inusual')) +
      fila('Login', r.ok ? 'Exitoso' : 'Fallido', r.ok ? '' : '<span class="sia-b bad">Fallido</span>') +
    '</dl>' +
    '</div>';
}
function detalle(x, q){ return perfil_html(x, q); }
function evaluar(k, prev){
  var r = leer(k), c = contexto(r, prev);
  if(c.error) return { error: 'Login ' + k + ': ' + c.error };
  var res = modelos(c);
  if(!res.n) return { error: 'Ningún modelo está entrenado todavía. Pulsa «Entrenar los 3 modelos».' };
  return { k: k, r: r, c: c, res: res, act: SEN.filter(function(s){ return activa(c, s.k); }).map(function(s){ return s.n.toLowerCase(); }) };
}

/* ---------- La pareja: tiempo y distancia entre los dos logins ---------- */
function ms(f){ return Date.parse(f.slice(0, 16) + ':00Z'); }
function km(a, b){
  var R = 6371, rad = Math.PI / 180, dLa = (b[0] - a[0]) * rad, dLo = (b[1] - a[1]) * rad;
  var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}
function fmt(sec){
  if(sec < 60) return 'menos de 1 minuto';
  if(sec < 3600) return Math.round(sec / 60) + ' min';
  if(sec < 172800){ var h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h + ' h' + (m ? ' ' + m + ' min' : ''); }
  return Math.round(sec / 86400) + ' días';
}
function pareja(a, b){
  var P = A.getPaisInfo, ca = P(a.r.pais).coords, cb = P(b.r.pais).coords;
  var gap = Math.abs(ms(b.r.fecha) - ms(a.r.fecha)) / 1000, mismo = a.r.pais === b.r.pais;
  var conocido = !!((ca[0] || ca[1]) && (cb[0] || cb[1]));
  var dist = mismo || !conocido ? 0 : km(ca, cb), h = gap / 3600;
  var vel = dist ? (h > 0 ? dist / h : Infinity) : 0;
  var imposible = !mismo && (conocido ? (dist > 300 && vel > 900) : gap < 6 * 3600);
  var otroDisp = clave(a.r.dev, a.r.os, a.r.nav) !== clave(b.r.dev, b.r.os, b.r.nav);
  var otraIp = a.r.ip !== b.r.ip && !!(a.c.p.n || (a.r.ip && b.r.ip));
  return { gap: gap, mismo: mismo, dist: dist, vel: vel, imposible: imposible, otroDisp: otroDisp, otraIp: otraIp,
           simult: !imposible && gap < 600 && otroDisp && otraIp, minSeg: dist / 900 * 3600 };
}
function fvel(v){ return isFinite(v) ? Math.round(v).toLocaleString('es') + ' km/h' : 'instantáneo'; }
function chipsPar(a, b, q){
  var P = A.getPaisInfo, l = [[0, 'Tiempo entre accesos: ' + fmt(q.gap)]];
  if(q.mismo) l.push([0, 'Mismo país: ' + esc(P(a.r.pais).nombre)]);
  else if(q.imposible) l.push([1, 'Viaje imposible: ' + esc(P(a.r.pais).nombre) + ' → ' + esc(P(b.r.pais).nombre) + (q.dist ? ' (' + Math.round(q.dist).toLocaleString('es') + ' km en ' + fmt(q.gap) + ', ' + fvel(q.vel) + ')' : ' en ' + fmt(q.gap))]);
  else l.push([2, 'Países distintos: ' + esc(P(a.r.pais).nombre) + ' → ' + esc(P(b.r.pais).nombre) + ' (viaje posible en ' + fmt(q.gap) + ')']);
  l.push([q.simult ? 1 : 0, q.simult ? 'Dos dispositivos e IP distintos casi a la vez' : (q.otroDisp ? 'Dispositivo distinto' : 'Mismo dispositivo')]);
  return l.map(function(x){ return '<li class="' + ['ok', 'bad', 'wa'][x[0]] + '">' + x[1] + '</li>'; }).join('');
}

/* ---------- Veredicto único ---------- */
function veredicto(a, b, q){
  var P = A.getPaisInfo, r = q.decisivo.res, lvl = r.alertas;
  var motivos = [];
  if(q.imposible) motivos.push('Entre el login 1 (' + P(a.r.pais).nombre + ') y el login 2 (' + P(b.r.pais).nombre + ') pasan solo ' + fmt(q.gap) + (q.dist ? ': recorrer ' + Math.round(q.dist).toLocaleString('es') + ' km a ' + fvel(q.vel) + ' no lo hace ninguna persona, así que es viaje imposible (o dos personas con la misma cuenta).' : ', demasiado poco para cambiar de país.'));
  if(q.simult) motivos.push('Los dos logins ocurren con ' + fmt(q.gap) + ' de diferencia desde dispositivos e IP distintos: parecen dos personas usando la cuenta a la vez.');
  [a, b].forEach(function(x){
    if(!x.res.alertas) return;
    var al = x.res.mods.filter(function(m){ return m.ok && m.lvl > 0; }).map(function(m){ return m.nombre; });
    if(!x.c.p.n){
      motivos.push('Login ' + x.k + ': alerta de ' + al.join(', ') + (x.act.length ? '. Señales: ' + x.act.join(', ') : '') + '.');
      return;
    }
    motivos.push('En el login ' + x.k + ', ' + al.join(', ') + (al.length === 1 ? ' lo ve' : ' lo ven') + ' raro' + (x.act.length ? ' (' + x.act.join(', ') + ' no coincide' + (x.act.length === 1 ? '' : 'n') + ' con los hábitos de la cuenta)' : ' por la combinación de variables') + '.');
  });
  var porque = (a.c.p.n ? '' : 'Sin historial, se usa el login 1 como referencia para el login 2. ') +
    (motivos.join(' ') || 'Ningún modelo ni regla de comparación generó alertas.') + ' ' + r.accion;
  var sub = 'Login 1 · ' + a.res.alertas + ' de ' + a.res.n + '  |  Login 2 · ' + b.res.alertas + ' de ' + b.res.n;
  if(q.regla) sub += ' · Aviso adicional: ' + q.regla;
  return '<div class="sia-vd v' + lvl + '">' + A.ic(r.icono) + '<div><small>' + esc(sub) + '</small><b>' + esc(r.titulo) + '</b></div></div>' +
    '<ul class="sia-chips">' + chipsPar(a, b, q) + '</ul>' +
    '<h4>Por qué</h4><p>' + esc(porque) + '</p>' +
    '';
}

/* ---------- Conexión con el mapa y las pestañas de los modelos ---------- */
var ult = null, pendiente, actualizarAlEditar = false;
function itemPara(x, q){
  var p = x.c.p, t = p.top, sc = {};
  x.res.mods.forEach(function(m){ if(m.ok && m.id === 'dl') sc['Autoencoder'] = m.score; if(m.ok && m.id === 'if') sc['Isolation Forest'] = m.score; });
  return { fila: null, manual: !p.n, etiqueta: 'Login ' + x.k + (x.r.user ? ' de la cuenta …' + String(x.r.user).slice(-5) : ' manual'), id: x.r.user || 'Manual', home: t.pais || x.r.pais, pais: x.r.pais,
           modelos: x.res.mods, regla: q.regla, disp: (t.dev || x.r.dev) + ' (' + String(t.nav || x.r.nav).slice(0, 15) + ')',
           hora: Math.round(x.c.h * 100) / 100, hora_home: Math.round((p.n || p.referencia ? p.hora : x.c.h) * 100) / 100,
           pais_nuevo: x.c.nov[0], asn_nuevo: x.c.nov[1], ip_nueva: x.c.nov[2], dispositivo_nuevo: x.c.nov[3], sc: sc };
}
function conectar(x, q, ir){
  if(!A.simularAcceso || !A.simularAcceso(itemPara(x, q))) return;
  if(ir){ var d = document.querySelector('.card-geo'); if(d) d.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
}

/* ---------- Formulario ---------- */
var CAMPOS = ['fecha', 'pais', 'ip', 'asn', 'nav', 'os', 'dev'];
function leer(k){
  var o = { ok: $('sia-' + k + '-ok').dataset.v === '1', user: $('sia-user').value.trim() };
  CAMPOS.forEach(function(c){ o[c] = $('sia-' + k + '-' + c).value.trim(); });
  return o;
}
function marcarOk(k, ok){
  var g = $('sia-' + k + '-ok'); g.dataset.v = ok ? '1' : '0';
  g.querySelectorAll('button').forEach(function(b){ var on = (b.dataset.v === '1') === !!ok; b.classList.toggle('on', on); b.classList.toggle('warn', on && b.dataset.v === '0'); b.setAttribute('aria-pressed', on); });
}
function poner(k, r){ CAMPOS.forEach(function(c){ $('sia-' + k + '-' + c).value = r[c] || ''; }); marcarOk(k, r.ok); }
function listas(h){
  var op = function(fn){ var s = new Set(); h.forEach(function(r){ var v = fn(r); if(v) s.add(v); }); return Array.from(s).slice(0, 60).map(function(v){ return '<option value="' + esc(v) + '">'; }).join(''); };
  [1, 2].forEach(function(k){
    $('sia-dl-' + k + '-ip').innerHTML = op(function(r){ return r.ip; });
    $('sia-dl-' + k + '-asn').innerHTML = op(function(r){ return r.asn; });
    $('sia-dl-' + k + '-nav').innerHTML = op(function(r){ return r.values[1]; });
    $('sia-dl-' + k + '-os').innerHTML = op(function(r){ return r.os; });
  });
}
function formulario(k){
  var f = function(id, lab, inner){ return '<div class="sia-f"><label class="l" for="sia-' + k + '-' + id + '">' + lab + '</label>' + inner + '</div>'; };
  var inp = function(id, lab, lista, ph){
    return f(id, lab, '<input class="sia-in" id="sia-' + k + '-' + id + '" type="text" autocomplete="off" spellcheck="false"' + (lista ? ' list="' + lista + '"' : '') + (ph ? ' placeholder="' + ph + '"' : '') + '>' +
      '<datalist id="' + lista + '"></datalist>');
  };
  return '<fieldset class="sia-reg"><legend>Login ' + k + (k === 1 ? ' · primero' : ' · después') + '</legend>' +
    '<div class="sia-grid">' +
    f('fecha', 'Fecha y hora', '<input class="sia-in" id="sia-' + k + '-fecha" type="datetime-local">') +
    f('pais', 'País de conexión', '<select class="sia-in" id="sia-' + k + '-pais">' + paisesHtml() + '</select>') +
    inp('ip', 'Dirección IP', 'sia-dl-' + k + '-ip', '203.0.113.7') + inp('asn', 'Red (ASN)', 'sia-dl-' + k + '-asn', '64500') +
    inp('nav', 'Navegador y versión', 'sia-dl-' + k + '-nav', 'Chrome 106.0') + inp('os', 'Sistema operativo', 'sia-dl-' + k + '-os', 'Windows 10') +
    f('dev', 'Tipo de dispositivo', '<select class="sia-in" id="sia-' + k + '-dev">' + devHtml() + '</select>') +
    f('ok', 'Resultado del login', '<div class="seg" id="sia-' + k + '-ok" data-v="1"><button type="button" data-v="1" class="on" aria-pressed="true">Exitoso</button><button type="button" data-v="0" aria-pressed="false">Fallido</button></div>') +
    '</div></fieldset>';
}
function paisesHtml(){
  var s = new Set(EXTRA); glob.pais.forEach(function(_, c){ s.add(c); });
  return Array.from(s).sort(function(a, b){ return A.getPaisInfo(a).nombre.localeCompare(A.getPaisInfo(b).nombre, 'es'); })
    .map(function(c){ var i = A.getPaisInfo(c); return '<option value="' + esc(c) + '">' + i.flag + ' ' + esc(i.nombre) + ' (' + esc(c) + ')</option>'; }).join('');
}
function devHtml(){
  var s = new Set(['desktop', 'mobile', 'tablet']); glob.dev.forEach(function(_, d){ s.add(d); });
  return Array.from(s).map(function(d){ return '<option value="' + esc(d) + '">' + esc(d) + '</option>'; }).join('');
}
function elegirUsuario(){
  var act = A.estado && A.estado().usuario, u = act && act.id;
  if(u && porUser.has(u)) return u;
  var mejor = '', n = 0;
  porUser.forEach(function(h, k){ if(!mejor || (n < 5 && h.length > n)){ mejor = k; n = h.length; } });
  return mejor;
}
function limpiar(){ clearTimeout(pendiente); actualizarAlEditar = false; ult = null; ['sia-veredicto', 'sia-res-1', 'sia-res-2'].forEach(function(i){ var b = $(i); if(b) b.innerHTML = ''; }); }

/* ---------- Ejemplos (un solo botón que va rotando) ---------- */
function sumarMin(f, min){ return new Date(ms(f) + min * 60000).toISOString().slice(0, 16); }
var ESC = [
  { n: 'Mismo país, 3 horas después, mismo dispositivo (esperado: normal)', f: function(a){ return Object.assign({}, a, { fecha: sumarMin(a.fecha, 180) }); } },
  { n: 'Casi a la misma hora, pero desde otro país (esperado: fraude por viaje imposible)', f: function(a, s){ return Object.assign({}, a, { fecha: sumarMin(a.fecha, 10), pais: s.pais, ip: s.ip, asn: s.asn }); } },
  { n: 'Mismo país, 12 horas después y con otro dispositivo (esperado: sospechoso)', f: function(a, s){ return Object.assign({}, a, { fecha: sumarMin(a.fecha, 720), nav: s.nav, os: s.os, dev: s.dev, ip: s.ip, asn: s.asn }); } }
], escIdx = 0;
var cuentaActual = '';
function rellenar(u){
  var e = ESC[escIdx % ESC.length], a = habitual(u);
  poner(1, a); poner(2, e.f(a, e === ESC[0] ? null : sospechoso(u)));
  escIdx++;
}
// Solo cambiar de cuenta reemplaza los campos. Simular conserva la edición manual.
function cargarPerfil(){
  var u = $('sia-user').value.trim(), h = porUser.get(u);
  if(u === cuentaActual) return !u || !!h;
  var teniaPerfil = porUser.has(cuentaActual);
  cuentaActual = u;
  escIdx = 0;
  limpiar();
  listas(h || []);
  var aviso = $('sia-perfil');
  aviso.className = 'note';
  aviso.textContent = '';
  if(h){
    rellenar(u);
    aviso.textContent = h.length + (h.length === 1 ? ' acceso sin incidente' : ' accesos sin incidente') + ' · Ambos logins se simulan según el perfil de la cuenta.';
  } else {
    if(teniaPerfil) inicioManual();
    if(u){
      aviso.className = 'sia-err';
      aviso.textContent = E.estado.filas.some(function(r){ return r.user === u; })
        ? 'Esta cuenta solo tiene incidentes registrados. Elige otra cuenta o borra el ID para simular manualmente.'
        : 'ID no encontrado en los datos cargados. Revisa los dígitos y el signo, o borra el ID para simular manualmente.';
    }
  }
  return !u || !!h;
}
function iniciar(){
  var panel = $('sia');
  if(!listo()){ construido = null; panel.innerHTML = '<p class="note">Carga un CSV en «Dataset de entrenamiento» y pulsa «Entrenar los 3 modelos» para poder simular.</p>'; return; }
  indice();
  if(construido === E.estado.filas) return;
  construido = E.estado.filas;
  var us = Array.from(porUser.keys()).slice(0, 3000).map(function(x){ return '<option value="' + esc(x) + '">'; }).join('');
  panel.innerHTML =
    '<datalist id="sia-users">' + us + '</datalist>' +
    '<div class="sia-top"><div class="sia-f sia-fu"><label class="l" for="sia-user">Usuario (ID opcional)</label><input class="sia-in" id="sia-user" type="text" autocomplete="off" spellcheck="false" list="sia-users" placeholder="Sin ID, se compara el login 2 con el 1"></div>' +
    '<button type="button" class="sia-mini" id="sia-rellenar">Rellenar ejemplo</button></div>' +
    '<div id="sia-perfil" role="status"></div>' +
    '<div class="sia-regs">' + formulario(1) + formulario(2) + '</div>' +
    '<div class="sia-acc"><button type="button" class="ds-btn" id="sia-go">Simular</button></div>' +
    '<div class="sia-res sia-full" id="sia-veredicto" aria-live="polite"></div>' +
    '<div class="sia-regs"><div class="sia-res" id="sia-res-1"></div><div class="sia-res" id="sia-res-2"></div></div>' +
    '';
  cuentaActual = '';
  escIdx = 0;
  limpiar();
  inicioManual();
}
function inicioManual(){
  var ahora = new Date();
  var fecha = new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  poner(1, {fecha: sumarMin(fecha, -180), pais: 'BO', dev: 'desktop', ok: true});
  poner(2, {fecha: fecha, pais: 'BO', dev: 'desktop', ok: true});
}
function simular(){
  clearTimeout(pendiente);
  if(!listo()) return iniciar();
  if(!cargarPerfil()){
    $('sia-veredicto').textContent = $('sia-perfil').textContent;
    return;
  }
  actualizarAlEditar = true;
  var v = $('sia-veredicto'), r1 = $('sia-res-1'), r2 = $('sia-res-2'), f1 = $('sia-1-fecha').value, f2 = $('sia-2-fecha').value;
  var err = function(t){ ult = null; v.innerHTML = '<p class="sia-err">' + esc(t) + '</p>'; r1.innerHTML = ''; r2.innerHTML = ''; };
  var a = evaluar(1); if(a.error) return err(a.error);
  if(!f2) return err('Login 2: escribe una fecha y hora válidas.');
  if(!a.c.p.n && ms(f2) < ms(f1)) return err('El login 2 debe ser igual o posterior al login 1.');
  var b = evaluar(2, !a.c.p.n || ms(f2) > ms(f1) ? a.r : null); if(b.error) return err(b.error);
  var q = pareja(a, b);
  q.regla = q.imposible ? 'Viaje imposible' : q.simult ? 'Accesos simultáneos' : '';
  // No sumar votos de dos accesos distintos. En empate se muestra el más reciente.
  q.decisivo = b.res.alertas >= a.res.alertas ? b : a;
  q.decisivo.res = Object.assign(q.decisivo.res, A.riesgo(q.decisivo.res.mods, q.regla));
  v.innerHTML = veredicto(a, b, q); r1.innerHTML = detalle(a, q); r2.innerHTML = detalle(b, q);
  ult = { a: a, b: b, q: q };
  conectar(q.decisivo, q, false);
}

/* ---------- Eventos ---------- */
var panel = $('sia'), btn = $('sia-abrir');
btn.onclick = function(){
  var abrir = panel.hidden;
  btn.textContent = abrir ? 'Cerrar simulador' : 'Abrir simulador';
  panel.hidden = !abrir; btn.setAttribute('aria-expanded', abrir ? 'true' : 'false');
  if(abrir){ iniciar(); panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
};
panel.addEventListener('click', function(e){
  var t = e.target.closest('button'); if(!t) return;
  if(t.id === 'sia-go') return simular();
  if(t.id === 'sia-rellenar'){
    if(!$('sia-user').value.trim()) $('sia-user').value = elegirUsuario();
    var anterior = cuentaActual;
    if(cargarPerfil() && cuentaActual && anterior === cuentaActual){
      limpiar();
      rellenar(cuentaActual);
    }
    return;
  }
  if(t.dataset.ver){ if(ult) conectar(t.dataset.ver === '1' ? ult.a : ult.b, ult.q, true); return; }
  var g = t.closest('.seg[data-v]'); if(g){ marcarOk(g.id.split('-')[1], t.dataset.v === '1'); actualizar(); }
});
function actualizar(){
  clearTimeout(pendiente);
  if(actualizarAlEditar) pendiente = setTimeout(simular, 250);
  else limpiar();
}
function editar(e){
  if(e.target.id === 'sia-user') return cargarPerfil();
  actualizar();
}
panel.addEventListener('input', editar);
panel.addEventListener('change', editar);
['dataset:cargado', 'dataset:entrenado'].forEach(function(ev){ document.addEventListener(ev, function(){ limpiar(); construido = null; if(!panel.hidden) iniciar(); }); });
})();
