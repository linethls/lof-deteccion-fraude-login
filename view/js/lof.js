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
function score(q){ return modeloLOF.score(q); }
construir();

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
  var S = ctx.S, home = ctx.home, infoHome = ctx.infoHome, infoDest = ctx.infoDest, u = ctx.usuario;

  $('rf-flag').textContent=infoHome.flag;
  $('rf-name').textContent=infoHome.nombre;
  $('rf').textContent=infoDest.flag;
  $('rn').textContent=infoDest.nombre;

  var l=score(buildQuery(ctx));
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
  if(!w.length)w.push([ic('check'),'Todo coincide con sus hábitos: mismo país, red, IP y dispositivo, en su horario.']);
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
A.lofActualizar = function(){ construir(); A.render(); };
})();