/* Paneles 1, 2 y 3 de Deep Learning e Isolation Forest.
   Misma tarjeta que la pestaña LOF, pero cada modelo explica con SUS propias reglas:
   - Deep Learning: qué señales no logró reconstruir el autoencoder (error de reconstrucción).
   - Isolation Forest: qué variables facilitaron aislar el acceso y en cuántos pasos lo logró el bosque.
   Si un modelo no entrega su explicación, se usa el texto general de antes. */
(function(){
var TABS = { 'Autoencoder':'tab-dl', 'Isolation Forest':'tab-iforest' };
function e(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function n(v){ return Number(v).toPrecision(3).replace('.', ','); }
function d2(v){ return Number(v).toFixed(2).replace('.', ','); }
function d1(v){ return Number(v).toFixed(1).replace('.', ','); }
function ic(x){ return '<svg class="i"><use href="#i-' + x + '"/></svg>'; }
function mapa(puntos, S, cosas, col){
  var s = '<rect x="40" y="10" width="400" height="180" rx="8" fill="none" stroke="var(--bd)"/>', k;
  for(k = 0; k <= 4; k++) s += '<text x="30" y="' + (188 - k*43) + '" font-size="10" fill="var(--mu)" text-anchor="end">' + k + '</text>';
  for(k = 0; k <= 24; k += 6) s += '<text x="' + (40 + k/24*400) + '" y="205" font-size="10" fill="var(--mu)" text-anchor="middle">' + k + 'h</text>';
  s += '<text x="240" y="224" font-size="11" fill="var(--mu)" text-anchor="middle">Hora del acceso</text><text transform="translate(10,100) rotate(-90)" font-size="11" fill="var(--mu)" text-anchor="middle">Cosas nuevas (0 a 4)</text>';
  (puntos || []).forEach(function(p, i){
    s += '<circle cx="' + (40 + p[0]/24*400 + Math.sin(i*12.9)*2.5) + '" cy="' + (188 - p[1]*43 + Math.cos(i*7.3)*3) + '" r="2.6" fill="var(--dot)" opacity=".55"/>';
  });
  var x = 40 + S.h/24*400, y = 188 - cosas*43;
  return s + '<circle class="pulse" cx="' + x + '" cy="' + y + '" r="9" fill="' + col + '" opacity=".35"/><circle cx="' + x + '" cy="' + y + '" r="7" fill="' + col + '" stroke="#fff" stroke-width="2"/>';
}

// Tabla comparativa de 3 columnas: [nombre, valor (texto), tercera columna (texto), marcar en rojo]
function tablaCmp(cab, filas){
  return '<div class="cmp"><table><thead><tr><th>' + e(cab[0]) + '</th><th>' + e(cab[1]) + '</th><th>' + e(cab[2]) + '</th></tr></thead><tbody>' +
    filas.map(function(f){
      return '<tr><td>' + e(f[0]) + '</td><td class="act-v">' + e(f[1]) + '</td><td class="act-v" style="color:var(--' + (f[3] ? 'bad' : 'ok') + ')">' + e(f[2]) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
}

/* ---------- Deep Learning: reglas del autoencoder ---------- */
var ICONO_DL = ['globe', 'laptop', 'laptop', 'globe', 'laptop', 'laptop', 'info', 'clock', 'clock', 'warn'];
function explicarDL(v, lvl){
  var s = v.razones;
  if(!s || !s.length) return null;
  var total = s.reduce(function(a, x){ return a + x.err; }, 0) || 1;
  var ord = s.map(function(x, i){ return { i: i, x: x, parte: x.err / total }; }).sort(function(a, b){ return b.x.err - a.x.err; });
  var clave = ord.filter(function(o, k){ return k === 0 || o.parte >= 0.15; }).slice(0, 3);
  var w = [];
  if(lvl){
    clave.forEach(function(o){
      w.push([ICONO_DL[o.i], '«<b>' + e(o.x.nombre) + '</b>» entró como <b>' + d2(o.x.entrada) + '</b> y la red lo reconstruyó como <b>' + d2(o.x.salida) +
        '</b>: explica el ' + Math.round(o.parte * 100) + ' % del error.']);
    });
  }else{
    var p = ord[0];
    w.push(['check', 'La red reconstruyó bien este acceso. Lo que más le costó fue «' + e(p.x.nombre) + '» (entró ' + d2(p.x.entrada) + ' y salió ' + d2(p.x.salida) + '), pero el error total queda bajo el umbral.']);
  }
  w.push([lvl ? 'activity' : 'info', 'El autoencoder mide cuánto le cuesta reconstruir este acceso (<b>puntaje ' + n(v.score) + '</b>, alerta desde ' + n(v.umbral) + ').']);
  var marcadas = clave.map(function(o){ return o.i; });
  var tabla = tablaCmp(['Señal que más le costó', 'Entrada', 'Reconstrucción'], ord.slice(0, 3).map(function(o){
    return [o.x.nombre, d2(o.x.entrada), d2(o.x.salida), lvl && marcadas.indexOf(o.i) >= 0];
  }));
  var barras = '<p class="dlb-key"><i></i> Entrada <i></i> Reconstrucción <small>Escala de 0 a 1</small></p><div class="dlb">' +
    s.map(function(x, i){
      var dura = lvl && marcadas.indexOf(i) >= 0;
      return '<div class="row' + (dura ? ' dura' : '') + '"><span>' + e(x.nombre) + '</span><div class="trk"><b style="width:' + (100 * Math.min(1, Math.max(0, x.entrada))) + '%"></b><b style="width:' +
        (100 * Math.min(1, Math.max(0, x.salida))) + '%"></b></div><small>' + d2(x.entrada) + ' / ' + d2(x.salida) + '</small></div>';
    }).join('') + '</div>';
  return { w: w, tabla: tabla, titulo3: 'Qué le costó reconstruir', tercero: barras };
}

/* ---------- Isolation Forest: reglas del bosque de aislamiento ---------- */
var ICONO_IF = { hora: 'clock', pais: 'globe', asn: 'wifi', ip: 'server', disp: 'laptop' };
function explicarIF(v, lvl){
  var o = v.iso;
  if(!o || !o.vars) return null;
  var act = o.vars.filter(function(x){ return x.aporte >= 0.005; }).sort(function(a, b){ return b.aporte - a.aporte; }).slice(0, 4);
  var w = act.map(function(x){
    return [ICONO_IF[x.id], '<b>' + e(x.nombre) + '</b> (' + e(x.valor) + ') lo hace más fácil de aislar: sin eso el puntaje bajaría de ' + n(o.score) + ' a ' + n(x.sin) + '.'];
  });
  if(!w.length) w.push([lvl ? 'info' : 'check', lvl ? 'Ninguna variable se aparta de sus hábitos, así que esta alerta puede ser una falsa alarma.' : 'Ninguna variable se aparta de sus hábitos: los árboles necesitan muchas preguntas para aislarlo.']);
  var pasos = o.caminoAcceso != null ? ' Los árboles lo aislaron en <b>' + d1(o.caminoAcceso) + ' pasos</b> de media; hay alerta si bastan menos de ' + d1(o.caminoUmbral) + '.' : '';
  w.push([lvl ? 'activity' : 'info', 'El bosque mide qué tan rápido logra aislar este acceso (<b>puntaje ' + n(v.score) + '</b>, alerta desde ' + n(v.umbral) + ').' + pasos]);
  var tabla = tablaCmp(['Variable', 'Acceso actual', 'Aporte al puntaje'], o.vars.map(function(x){
    return [x.nombre, x.valor, x.aporte >= 0.005 ? '+' + Number(x.aporte).toFixed(3).replace('.', ',') : 'Sin aporte', x.aporte >= 0.005];
  }));
  var tercero = '';
  if(o.caminoAcceso != null){
    var max = Math.max(o.caminoTipico * 1.25, o.caminoAcceso * 1.1, 1), pos = function(p){ return Math.min(98, Math.max(2, p / max * 100)); };
    tercero = '<div class="iso-eje"><div class="iso-m arriba" style="left:' + pos(o.caminoAcceso) + '%"><span>Este acceso · ' + d1(o.caminoAcceso) + '</span></div>' +
      '<div class="iso-m abajo" style="left:' + pos(o.caminoUmbral) + '%"><span>Alerta si &lt; ' + d1(o.caminoUmbral) + '</span></div>' +
      '<div class="iso-m abajo" style="left:' + pos(o.caminoTipico) + '%"><span>Típico ≈ ' + d1(o.caminoTipico) + '</span></div></div>' +
      '<div class="iso-lg"><span>Pocos pasos · muy raro</span><span>Muchos pasos · normal</span></div>' +
      '<p class="iso-txt">Cada árbol hace preguntas sobre las variables (hora, país, red, IP, dispositivo…) hasta dejar el acceso solo. Un acceso raro queda solo en pocos pasos; uno común necesita muchos.</p>';
  }else{
    tercero = '<p class="iso-txt">No hay datos del bosque para calcular los pasos de aislamiento.</p>';
  }
  return { w: w, tabla: tabla, titulo3: 'Qué tan rápido se aisló', tercero: tercero };
}

function pintar(vs, c){
  var S = c.S, u = c.usuario, it = c.item, H = c.infoHome, D = c.infoDest, casa = S.c === u.pais;
  // Si es una fila de la tabla sin cambios, se usa el mismo puntaje que se ve en la tabla.
  var fila = it && it.sc && S.c === it.pais && S.a === it.asn_nuevo && S.i === it.ip_nueva && S.d === it.dispositivo_nuevo && S.h === it.hora;
  var dh = Math.abs(S.h - u.hora); dh = Math.min(dh, 24 - dh);
  vs.forEach(function(v){
    var tab = document.getElementById(TABS[v.nombre]); if(!tab) return;
    var box = tab.querySelector(':scope > .panel-modelo');
    if(!box){ box = document.createElement('div'); box.className = 'panel-modelo'; tab.prepend(box); }
    box.hidden = !c.hayDatos || !v.ok; if(box.hidden) return;
    var dl = v.nombre === 'Autoencoder', score = v.score, lvl = v.lvl, t = fila ? it.sc[v.nombre] : null;
    if(t != null){ score = t; lvl = (dl ? t > v.umbral : t >= v.umbral) ? Math.max(1, v.lvl) : 0; }
    var col = ['var(--ok)', 'var(--wa)', 'var(--bad)'][lvl], pin = Math.min(98, Math.max(2, score / (v.umbral * 2.2) * 100));
    // Explicación con las reglas propias del modelo
    var ex = null;
    try { ex = dl ? explicarDL(v, lvl) : explicarIF(v, lvl); } catch(err){ console.error(err); ex = null; }
    var w = [], tabla, tercero;
    if(ex){
      w = ex.w; tabla = ex.tabla;
      tercero = '<div class="card card-m3"><div class="step"><b>3</b> ' + ex.titulo3 + '</div>' + ex.tercero + '</div>';
    }else{
      if(!casa) w.push(['globe', 'Se conecta desde <b>' + e(D.nombre) + '</b>, pero el usuario siempre entra desde <b>' + e(H.nombre) + '</b>.']);
      if(S.a) w.push(['wifi', 'La <b>red (ASN)</b> no coincide con su proveedor habitual.']);
      if(S.i) w.push(['server', 'Es una <b>IP nunca vista</b> para esta cuenta.']);
      if(S.d) w.push(['laptop', 'Es un <b>dispositivo o navegador nuevo</b>.']);
      if(dh > 6) w.push(['clock', 'A las <b>' + c.fh(S.h) + '</b> es muy distinto a su hora habitual (~' + c.fh(u.hora) + ').']);
      var nada = !w.length;
      if(nada) w.push(['check', 'Todo coincide con sus hábitos: mismo país, red, IP y dispositivo, en su horario.']);
      if(lvl || !nada) w.push([lvl ? 'activity' : 'info', (dl ? 'El autoencoder mide cuánto le cuesta reconstruir este acceso' : 'El bosque mide qué tan rápido logra aislar este acceso') +
        ' (<b>puntaje ' + n(score) + '</b>, alerta desde ' + n(v.umbral) + ').' + (lvl && nada ? ' Como no cambió nada, puede ser una falsa alarma.' : '')]);
      var celda = function(texto, mal){ return '<td class="act-v" style="color:var(--' + (mal ? 'bad' : 'ok') + ')">' + e(texto) + '</td>'; };
      var red = S.a === 1 || S.i === 1;
      tabla = '<div class="cmp"><table><thead><tr><th>Característica</th><th class="ok">Habitual (Huella)</th><th class="bad">Acceso Actual</th></tr></thead><tbody>' +
        '<tr><td>Hora</td><td class="home">' + c.fh(u.hora) + ' hrs</td>' + celda(c.fh(S.h) + ' hrs', dh > 6) + '</tr>' +
        '<tr><td>Dispositivo</td><td class="home">' + e(u.disp) + '</td>' + celda(S.d ? 'Nuevo / Desconocido' : 'Habitual', S.d) + '</tr>' +
        '<tr><td>Red / IP</td><td class="home">Habitual</td>' + celda(red ? 'Nueva / Desconocida' : 'Habitual', red) + '</tr></tbody></table></div>';
      tercero = '<div class="card card-vecinos"><div class="step"><b>3</b> Mapa de vecinos</div><div class="mp"><svg viewBox="0 0 450 230" role="img" aria-label="Accesos normales y el acceso nuevo" style="position:absolute;inset:0;width:100%;height:100%">' +
        mapa(c.puntos, S, (casa ? 0 : 1) + S.a + S.i + S.d, col) + '</svg></div><div class="lg"><span><i style="background:var(--dot)"></i>Accesos normales</span><span><i style="background:' + col + '"></i>Acceso nuevo</span></div></div>';
    }
    box.innerHTML = '<div class="lof-grid"><div class="card"><div class="step"><b>1</b> ¿Qué dice el modelo ' + v.nombre + '?</div>' +
      '<div class="route"><div class="c"><span>' + e(H.flag) + '</span><b>' + e(H.nombre) + '</b><br><small>Hogar</small></div><div class="ln' + (casa ? '' : ' hot') + '"></div>' +
      '<div class="c"><span>' + e(D.flag) + '</span><b>' + e(D.nombre) + '</b><br><small>Acceso actual</small></div></div>' +
      '<div class="verdict ' + ['v-ok', 'v-wa', 'v-bad'][lvl] + '"><div class="ico">' + ic(['shield-ok', 'warn', 'shield-bad'][lvl]) + '</div><h2>' + ['Acceso normal', 'Acceso sospechoso', 'Muy sospechoso'][lvl] + '</h2><p>' +
      (lvl ? 'Este inicio de sesión se aparta de lo normal: ' + v.nombre + ' lo marca como una posible toma de cuenta.' : 'Se parece a cómo entra el usuario normalmente.') + '</p></div>' +
      '<div class="gauge"><div class="pin" style="left:' + pin + '%"><span>' + (dl ? 'AE ' : 'IF ') + n(score) + '</span></div></div><div class="gl"><span>Normal</span><span>Alerta</span><span>Muy raro</span></div>' +
      '<div class="act"><b>Acción:</b> ' + ['Se permite el acceso.', 'Pide verificación adicional (código al celular).', 'Exige MFA y avisa al dueño por un canal seguro.'][lvl] + '</div>' +
      tabla + '</div>' +
      '<div class="card"><div class="step"><b>2</b> ¿Por qué lo marcó?</div><ul class="why">' + w.map(function(x){ return '<li><span>' + ic(x[0]) + '</span><span>' + x[1] + '</span></li>'; }).join('') + '</ul></div></div>' +
      tercero;
  });
}
window.PanelModelo = { pintar: pintar };
})();
