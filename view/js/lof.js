/* ===== Modelo LOF: algoritmo, veredicto y explicación =====
   Se conecta al núcleo con APP.registrar(). Devuelve 0, 1 o 2 en render(). */
(function(){
var $=function(i){return document.getElementById(i)};
var A = window.APP, ic = A.ic, esc = A.esc, fh = A.fh;
var D = A.datos;

var THR, K, X_train, N, modeloLOF;

// El algoritmo vive en js/entrenamiento.js (ENTRENADOR.crearLOF) para que las métricas
// de la comparación y este simulador usen exactamente el mismo cálculo.
function construir(){
  THR = D.THR; K = D.k; X_train = D.X_train_s; N = X_train.length;
  modeloLOF = window.ENTRENADOR.crearLOF(X_train, K);
  $('disclaimer').innerHTML = "Modelo real cargado: <b>" + D.n_train_total + "</b> accesos normales, umbral de alerta = <b>" + THR.toFixed(3) + "</b>.";
}
var fmt = function(n){ return Number(n).toLocaleString('es'); };
var d3 = function(v){ return v.toFixed(3).replace('.', ','); };
var p1 = function(v){ return (v * 100).toFixed(1).replace('.', ',') + ' %'; };
var celda = function(v){ return '<div class="m">' + d3(v) + '</div><div class="mbar"><i style="width:' + (v * 100).toFixed(1) + '%"></i></div>'; };
// Resultados de LOF en la prueba del CSV cargado (los calcula js/entrenamiento.js)
function mostrar(){
  var r = window.ENTRENADOR && window.ENTRENADOR.resultados.lof; if(!r) return;
  var c = r.c, cu = r.cu, P = c.tp + c.fn, alertas = c.tp + c.fp;
  var rec = P ? c.tp / P : 0, pre = alertas ? c.tp / alertas : 0;
  var f1m = (rec + pre) ? 2 * rec * pre / (rec + pre) : 0, acc = r.n ? (c.tp + c.tn) / r.n : 0;
  $('lof-vacio').style.display = 'none'; $('lof-contenido').style.display = '';
  $('lof-res-sub').innerHTML = 'Prueba con <b>' + fmt(r.n) + ' accesos</b>, de los cuales <b>' + fmt(P) + ' eran ataques reales</b>. Barras más largas = mejor resultado.';
  var vs = r.variantes || [], mejorAuc = vs.reduce(function(a, v){ return v.m.auc > a ? v.m.auc : a; }, -1);
  $('lof-t-body').innerHTML = vs.map(function(v){
    var esMejor = v.m.auc === mejorAuc;
    return '<tr' + (esMejor ? ' class="best"' : '') + '><td>' + (esMejor ? '★ ' : '') + v.nombre + '<small>' + v.sub + '</small></td>' +
      '<td>' + celda(v.m.ap) + '</td><td>' + celda(v.m.auc) + '</td><td>' + celda(v.m.recall) + '</td><td>' + celda(v.m.precision) + '</td><td>' + celda(v.m.f1) + '</td><td>' + celda(v.m.accuracy) + '</td></tr>';
  }).join('');
  $('lof-gloss').innerHTML =
    '<div><b>Recall ' + p1(rec) + '</b><span>De ' + fmt(P) + ' ataques reales, el modelo detectó ' + fmt(c.tp) + '.</span></div>' +
    '<div><b>Precisión ' + p1(pre) + '</b><span>De cada 100 alertas, unas ' + Math.round(pre * 100) + ' fueron ataques reales.</span></div>' +
    '<div><b>F1 ' + p1(f1m) + '</b><span>Un solo número que equilibra recall y precisión.</span></div>' +
    '<div><b>Accuracy ' + p1(acc) + '</b><span>De cada 100 accesos, ' + Math.round(acc * 100) + ' se clasificaron bien (normales y ataques).</span></div>' +
    '<div><b>AUC ' + d3(cu.auc) + '</b><span>Qué tan bien separa lo normal de lo raro (0,5 = azar).</span></div>' +
    '<div><b>AP ' + d3(cu.ap) + '</b><span>Resume la calidad de las alertas (el azar equivale a la proporción de ataques).</span></div>';
  $('lof-tn').textContent = fmt(c.tn); $('lof-fp').textContent = fmt(c.fp);
  $('lof-fn').textContent = fmt(c.fn); $('lof-tp').textContent = fmt(c.tp);
  graficas(r);
  $('lof-cm-nota').innerHTML = 'El modelo detectó el <b>' + p1(rec) + '</b> de los ataques (' + fmt(c.tp) + ' de ' + fmt(P) + ') y lanzó ' + fmt(alertas) + ' alertas, de las cuales ' + fmt(c.tp) + ' eran reales.';
}
/* ===== Gráficas de resultados (SVG, mismo estilo que Isolation Forest) ===== */
var NS = 'http://www.w3.org/2000/svg';
var GL = 58, GR = 455, GT = 16, GB = 237;
var dc = function(v, n){ return Number(v).toFixed(n).replace('.', ','); };
function svgEl(name, attrs, text){
  var e = document.createElementNS(NS, name);
  Object.keys(attrs || {}).forEach(function(k){ e.setAttribute(k, attrs[k]); });
  if(text !== undefined) e.textContent = text;
  return e;
}
function add(s, name, attrs, text){ var e = svgEl(name, attrs, text); s.appendChild(e); return e; }
function figura(titulo, desc){
  var fig = document.createElement('figure'), cap = document.createElement('figcaption');
  cap.textContent = titulo;
  var s = svgEl('svg', { viewBox: '0 0 480 290', role: 'img', 'aria-label': titulo + '. ' + desc });
  var msg = document.createElement('p'); msg.className = 'lof-chart-note'; msg.textContent = desc;
  fig.appendChild(cap); fig.appendChild(s); fig.appendChild(msg);
  $('lof-plots').appendChild(fig);
  return [s, msg];
}
function ejes(s, xlabel, ylabel, xmin, xmax, ymax, dx){
  var sx = function(x){ return GL + (GR - GL) * (x - xmin) / (xmax - xmin); };
  var sy = function(y){ return GB - (GB - GT) * y / ymax; };
  for(var i = 0; i <= 5; i++){
    var x = xmin + (xmax - xmin) * i / 5, y = ymax * i / 5;
    add(s, 'line', { x1: sx(x), x2: sx(x), y1: GT, y2: GB, 'class': 'lof-gridline' });
    add(s, 'line', { x1: GL, x2: GR, y1: sy(y), y2: sy(y), 'class': 'lof-gridline' });
    add(s, 'text', { x: sx(x), y: GB + 17, 'text-anchor': 'middle', 'class': 'lof-axis' }, dc(x, dx === undefined ? 2 : dx));
    add(s, 'text', { x: GL - 7, y: sy(y) + 4, 'text-anchor': 'end', 'class': 'lof-axis' }, dc(y, ymax === 1 ? 1 : 0));
  }
  add(s, 'path', { d: 'M' + GL + ' ' + GT + 'V' + GB + 'H' + GR, 'class': 'lof-axisline' });
  if(xlabel) add(s, 'text', { x: (GL + GR) / 2, y: 282, 'text-anchor': 'middle', 'class': 'lof-axis' }, xlabel);
  add(s, 'text', { x: 14, y: (GT + GB) / 2, transform: 'rotate(-90 14 ' + ((GT + GB) / 2) + ')', 'text-anchor': 'middle', 'class': 'lof-axis' }, ylabel);
  return [sx, sy];
}
function curva(titulo, puntos, esROC, r){
  var prev = r.cu.positivos / (r.n || 1);
  var desc = esROC ? 'AUC: ' + dc(r.cu.auc, 3) + ' · línea discontinua: referencia aleatoria (0,5).'
                   : 'Average Precision: ' + dc(r.cu.ap, 3) + ' · línea discontinua: proporción de ataques (' + p1(prev) + ').';
  var fm = figura(titulo, desc), s = fm[0], msg = fm[1];
  var ax = ejes(s, esROC ? 'Tasa de falsos positivos' : 'Recall', esROC ? 'Tasa de verdaderos positivos' : 'Precisión', 0, 1, 1), sx = ax[0], sy = ax[1];
  var ref = esROC ? [[0, 0], [1, 1]] : [[0, prev], [1, prev]];
  add(s, 'polyline', { points: ref.map(function(q){ return sx(q[0]) + ',' + sy(q[1]); }).join(' '), 'class': 'lof-ref' });
  var d = '';
  puntos.forEach(function(q, i){ d += i === 0 ? 'M' + sx(q[0]) + ' ' + sy(q[1]) : (esROC ? 'L' + sx(q[0]) + ' ' + sy(q[1]) : 'V' + sy(q[1]) + 'H' + sx(q[0])); });
  add(s, 'path', { d: d, 'class': 'lof-curve' });
  var dot = add(s, 'circle', { r: 4, fill: 'var(--pri)', stroke: 'var(--card)', 'stroke-width': 2, visibility: 'hidden' });
  s.addEventListener('pointermove', function(e){
    var pt = s.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    var tr = s.getScreenCTM(); if(!tr) return;
    var pp = pt.matrixTransform(tr.inverse()), best = puntos[0], dist = Infinity;
    puntos.forEach(function(q){ var v = Math.pow(sx(q[0]) - pp.x, 2) + Math.pow(sy(q[1]) - pp.y, 2); if(v < dist){ best = q; dist = v; } });
    dot.setAttribute('cx', sx(best[0])); dot.setAttribute('cy', sy(best[1])); dot.setAttribute('visibility', 'visible');
    msg.textContent = (esROC ? 'Falsos positivos: ' : 'Recall: ') + p1(best[0]) + ' · ' + (esROC ? 'Ataques detectados: ' : 'Precisión: ') + p1(best[1]);
  });
  s.addEventListener('pointerleave', function(){ dot.setAttribute('visibility', 'hidden'); msg.textContent = desc; });
}
function histograma(r){
  var h = r.hist; if(!h) return;
  var desc = 'Azul: accesos normales · naranja: ataques · línea discontinua: umbral fijado en validación (' + dc(r.thr, 3) + '). El último intervalo agrupa los puntajes más altos.';
  var fm = figura('Distribución de puntajes LOF', desc), s = fm[0], msg = fm[1];
  var max = Math.max.apply(null, h.normal.concat(h.ataque, [1])), lo = Math.min(h.bins[0], r.thr), hi = Math.max(h.bins[h.bins.length - 1], r.thr);
  var ax = ejes(s, 'Puntaje LOF (≈ 1 = normal)', '% dentro de cada clase', lo, hi, (max > 25 ? Math.ceil(max / 25) * 25 : Math.max(5, Math.ceil(max / 5) * 5)), 1), sx = ax[0], sy = ax[1];
  h.normal.forEach(function(_, i){
    var left = sx(h.bins[i]), w = sx(h.bins[i + 1]) - left;
    [[0, h.normal, 'var(--pri)', 'Normal'], [1, h.ataque, 'var(--wa)', 'Ataque']].forEach(function(g){
      var val = g[1][i], rect = add(s, 'rect', { x: left + g[0] * w / 2, y: sy(val), width: w / 2, height: GB - sy(val), fill: g[2], 'fill-opacity': .85 });
      add(rect, 'title', {}, g[3] + ': ' + dc(val, 2) + ' % · ' + dc(h.bins[i], 2) + '–' + dc(h.bins[i + 1], 2));
      rect.addEventListener('pointerenter', function(){ msg.textContent = 'Intervalo ' + dc(h.bins[i], 2) + '–' + dc(h.bins[i + 1], 2) + ' · normales: ' + dc(h.normal[i], 2) + ' % · ataques: ' + dc(h.ataque[i], 2) + ' %'; });
    });
  });
  add(s, 'line', { x1: sx(r.thr), x2: sx(r.thr), y1: GT, y2: GB, 'class': 'lof-threshold-line' });
  s.addEventListener('pointerleave', function(){ msg.textContent = desc; });
}
function comparacion(r){
  var vs = r.variantes || []; if(!vs.length) return;
  var mets = [['AP', 'ap'], ['AUC', 'auc'], ['Recall', 'recall'], ['Precisión', 'precision'], ['F1', 'f1']];
  var cols = ['var(--dot)', 'var(--wa)', 'var(--pri)'];
  var desc = 'Mide cada variante de LOF con las mismas métricas. Barras más altas = mejor resultado.';
  var fm = figura('Comparación de variantes de LOF', desc), s = fm[0], msg = fm[1];
  var ax = ejes(s, '', 'Valor de la métrica (0 a 1)', 0, mets.length, 1, 0), sy = ax[1];
  // En este gráfico el eje X son categorías: se tapan los números del eje y se escriben los nombres.
  var gw = (GR - GL) / mets.length, bw = Math.min(22, (gw - 14) / vs.length);
  s.querySelectorAll('text').forEach(function(t){ if(t.getAttribute('text-anchor') === 'middle' && Number(t.getAttribute('y')) === GB + 17) t.parentNode.removeChild(t); });
  mets.forEach(function(m, j){
    var cx = GL + gw * (j + .5);
    add(s, 'text', { x: cx, y: GB + 17, 'text-anchor': 'middle', 'class': 'lof-axis' }, m[0]);
    vs.forEach(function(v, i){
      var val = v.m[m[1]], x = cx - bw * vs.length / 2 + i * bw;
      var rect = add(s, 'rect', { x: x + 1, y: sy(val), width: bw - 2, height: GB - sy(val), rx: 2, fill: cols[i % cols.length], 'fill-opacity': .9 });
      add(rect, 'title', {}, v.nombre + ' · ' + m[0] + ': ' + dc(val, 3));
      rect.addEventListener('pointerenter', function(){ msg.textContent = v.nombre + ' (' + v.sub + ') · ' + m[0] + ': ' + dc(val, 3); });
    });
  });
  vs.forEach(function(v, i){
    var x = GL + i * 145;
    add(s, 'rect', { x: x, y: 271, width: 10, height: 10, rx: 2, fill: cols[i % cols.length] });
    add(s, 'text', { x: x + 15, y: 280, 'class': 'lof-axis' }, v.nombre);
  });
  s.addEventListener('pointerleave', function(){ msg.textContent = desc; });
}
function graficas(r){
  var cont = $('lof-plots'); if(!cont) return;
  cont.innerHTML = '';
  curva('Curva ROC', r.cu.roc, true, r);
  curva('Curva Precision–Recall', r.cu.pr, false, r);
  histograma(r);
  comparacion(r);
}
function score(q){ return modeloLOF.score(q); }

// Primero estandarizar con el scaler y DESPUÉS multiplicar por el peso,
// igual que en exportar_para_html.py (X_fit = normales[:, sin_cont] * pesos).
function buildQuery(ctx){
  var S = ctx.S;
  var pais = (ctx.paisNuevoForzado !== null) ? ctx.paisNuevoForzado : ((S.c === ctx.usuario.pais) ? 0 : 1);
  var t = 2*Math.PI*S.h/24;
  var q_raw = {
    hora_sin: Math.sin(t), hora_cos: Math.cos(t), login_ok: 1,
    pais_nuevo: pais, asn_nuevo: S.a, ip_nueva: S.i, dispositivo_nuevo: S.d, seg_desde_ultimo: Math.log1p(86400)
  };
  var q = [];
  for (var k=0; k<D.features_sub.length; k++) {
    var feat = D.features_sub[k];
    q.push(((q_raw[feat] - D.scaler_mean[k]) / D.scaler_scale[k]) * D.pesos[k]);
  }
  return q;
}

function actualizarTabla(ctx){
  var S = ctx.S, u = ctx.usuario;
  var dh = Math.abs(S.h - u.hora); dh = Math.min(dh, 24 - dh);

  $('tbl-hora-home').textContent = fh(u.hora) + ' hrs';
  var th = $('tbl-hora-act');
  th.textContent = fh(S.h) + ' hrs';
  th.style.color = dh > 6 ? 'var(--bad)' : 'var(--ok)';

  $('tbl-disp-home').textContent = u.disp;
  var td = $('tbl-disp-act');
  td.textContent = S.d ? 'Nuevo / Desconocido' : 'Habitual';
  td.style.color = S.d ? 'var(--bad)' : 'var(--ok)';

  var tr = $('tbl-red-act');
  var redNueva = (S.a === 1 || S.i === 1);
  tr.textContent = redNueva ? 'Nueva / Desconocida' : 'Habitual';
  tr.style.color = redNueva ? 'var(--bad)' : 'var(--ok)';
}

function render(ctx){
  if(!modeloLOF) return 0;
  var S = ctx.S, home = ctx.home, infoHome = ctx.infoHome, infoDest = ctx.infoDest, u = ctx.usuario;

  $('rf-flag').textContent=infoHome.flag;
  $('rf-name').textContent=infoHome.nombre;
  $('rf').textContent=infoDest.flag;
  $('rn').textContent=infoDest.nombre;

  var l=score(buildQuery(ctx));
  A.ultimoLOF={puntaje:l,umbral:THR};
  var lvl=l<THR?0:(l<THR*1.6?1:2);

  $('ln').className='ln'+(home?'':' hot');
  $('vd').className='verdict '+['v-ok','v-wa','v-bad'][lvl];
  $('vi').innerHTML=ic(['shield-ok','warn','shield-bad'][lvl]);
  $('vt').textContent=['Acceso normal','Acceso sospechoso','Muy sospechoso'][lvl];
  $('vs').textContent=lvl===0?'Se parece a cómo entra el usuario normalmente.':'Este inicio de sesión está aislado de los hábitos del usuario: LOF lo marca como una posible toma de cuenta.';
  var mx=THR*2.2;$('pin').style.left=Math.min(98,Math.max(2,l/mx*100))+'%';$('pv').textContent='LOF '+l.toFixed(1);
  $('act').innerHTML=lvl===0?'<b>Acción:</b> Se permite el acceso.':
  lvl===1?'<b>Acción:</b> Pide verificación adicional (código al celular).':
  '<b>Acción:</b> Exige MFA y avisa al dueño por un canal seguro.';

  var w=[];
  if(!home)w.push([ic('globe'),'Se conecta desde <b>'+esc(infoDest.nombre)+'</b>, pero el usuario siempre entra desde <b>'+esc(infoHome.nombre)+'</b>.']);
  if(S.a)w.push([ic('wifi'),'La <b>red (ASN)</b> no coincide con su proveedor habitual.']);
  if(S.i)w.push([ic('server'),'Es una <b>IP nunca vista</b> para esta cuenta.']);
  if(S.d)w.push([ic('laptop'),'Es un <b>dispositivo o navegador nuevo</b>.']);
  var dh=Math.abs(S.h-u.hora); dh=Math.min(dh,24-dh);
  if(dh>6)w.push([ic('clock'),'A las <b>'+fh(S.h)+'</b> es muy distinto a su hora habitual (~'+fh(u.hora)+').']);
  if(!w.length)w.push([ic('check'),lvl?'No cambió país, red, IP ni dispositivo, pero queda algo alejado de sus vecinos normales (<b>LOF = '+l.toFixed(2)+'</b>, alerta desde '+THR.toFixed(2)+'). Puede ser una falsa alarma.':'Todo coincide con sus hábitos: mismo país, red, IP y dispositivo, en su horario.']);
  else w.push([ic(lvl?'activity':'info'),'Cuantas más cosas nuevas se juntan a la vez, más lejos queda de sus vecinos normales (<b>LOF = '+l.toFixed(1)+'</b>, alerta desde '+THR.toFixed(1)+').']);
  $('why').innerHTML=w.map(function(x){return'<li><span>'+x[0]+'</span><span>'+x[1]+'</span></li>'}).join('');

  var s='<rect x="40" y="10" width="400" height="180" rx="8" fill="none" stroke="var(--bd)"/>';
  for(var k=0;k<=4;k++)s+='<text x="30" y="'+(188-k*43)+'" font-size="10" fill="var(--mu)" text-anchor="end">'+k+'</text>';
  for(var k=0;k<=24;k+=6)s+='<text x="'+(40+k/24*400)+'" y="205" font-size="10" fill="var(--mu)" text-anchor="middle">'+k+'h</text>';
  s+='<text x="240" y="224" font-size="11" fill="var(--mu)" text-anchor="middle">Hora del acceso</text><text transform="translate(10,100) rotate(-90)" font-size="11" fill="var(--mu)" text-anchor="middle">Cosas nuevas (0 a 4)</text>';

  D.trainPts.forEach(function(p,ix){
    var jx=(Math.sin(ix*12.9)*.5)*5, jy=Math.cos(ix*7.3)*6;
    s+='<circle cx="'+(40+p[0]/24*400+jx)+'" cy="'+(188-p[1]*43+jy*0.5)+'" r="2.6" fill="var(--dot)" opacity=".55"/>';
  });

  var col=['var(--ok)','var(--wa)','var(--bad)'][lvl],qx=40+S.h/24*400,qy=188-((home?0:1)+S.a+S.i+S.d)*43;
  s+='<circle class="pulse" cx="'+qx+'" cy="'+qy+'" r="9" fill="'+col+'" opacity=".35"/><circle cx="'+qx+'" cy="'+qy+'" r="7" fill="'+col+'" stroke="#fff" stroke-width="2"/>';
  $('sv').innerHTML=s; $('ld').style.background=col;

  actualizarTabla(ctx);
  return lvl;
}

A.registrar('lof', { render: render });
// Lo llama js/entrenamiento.js cuando se reentrena LOF con un CSV nuevo
A.lofActualizar = function(){ construir(); mostrar(); A.render(); };
A.lofVaciar = function(){
  modeloLOF = null; A.ultimoLOF = null;
  $('lof-vacio').style.display = ''; $('lof-contenido').style.display = 'none';
};
if(D.desdeCSV){ construir(); mostrar(); }
})();