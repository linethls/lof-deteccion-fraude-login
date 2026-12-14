/* Animación del acceso sobre el mapa: la conexión viaja hacia la cuenta (hogar) y el escudo decide. */
(function(){
var NS = 'http://www.w3.org/2000/svg', raf = 0, ultimo = null;
var COL = { ok:'#34d399', wa:'#fbbf24', bad:'#f87171', base:'#93c5fd' };
var CASOS = {
  bloqueado: { col:'bad', t:'Fraude bloqueado', s:'El sistema detectó al intruso y la conexión no llegó a la cuenta.' },
  escapado:  { col:'bad', t:'Fraude no detectado', s:'Era un fraude real, pero el sistema lo dejó entrar.' },
  falsa:     { col:'wa',  t:'Falsa alarma', s:'Era legítimo: el sistema pidió verificar y después lo dejó pasar.' },
  legitimo:  { col:'ok',  t:'Acceso legítimo permitido', s:'El sistema no vio nada raro y la conexión entró directo.' }
};
function cont(){ var m = document.getElementById('mapsvg'); return m && m.parentNode; }
function el(tag, at, padre){
  var e = document.createElementNS(NS, tag);
  Object.keys(at).forEach(function(k){ e.setAttribute(k, at[k]); });
  if(padre) padre.appendChild(e);
  return e;
}
function capa(){
  var c = cont(), svg = document.getElementById('mapfx'), box = document.getElementById('mapcartel');
  if(!svg){
    svg = el('svg', { id:'mapfx', viewBox:'0 0 720 320', 'aria-hidden':'true' }, c);
    box = document.createElement('div'); box.id = 'mapcartel'; box.setAttribute('role', 'status'); c.appendChild(box);
    box.addEventListener('click', function(e){ if(e.target.closest('button') && ultimo) lanzar(ultimo); });
  }
  return { svg: svg, box: box };
}
function cartel(box, col, titulo, texto, repetir){
  box.hidden = false; box.style.borderColor = COL[col];
  box.innerHTML = '<b style="color:' + COL[col] + '"></b><span></span>' + (repetir ? '<button type="button">Repetir</button>' : '');
  box.querySelector('b').textContent = titulo; box.querySelector('span').textContent = texto;
}
function limpiar(){
  cancelAnimationFrame(raf);
  var svg = document.getElementById('mapfx'), box = document.getElementById('mapcartel');
  if(svg) svg.textContent = '';
  if(box) box.hidden = true;
}
function paso(texto){ if(!cont()) return; cartel(capa().box, 'base', 'Simulando acceso', texto, false); }

/* o: { origen:[x,y], hogar:[x,y], desde, mismo, real, alerta, fuente } */
function lanzar(o){
  limpiar(); ultimo = o;
  var k = capa(), svg = k.svg, caso = o.real ? (o.alerta ? 'bloqueado' : 'escapado') : (o.alerta ? 'falsa' : 'legitimo');
  var C = CASOS[caso], col = COL[C.col], h = o.hogar;
  // Mismo país: el origen se separa del hogar para que el recorrido se vea.
  var a = o.mismo ? [h[0] + (h[0] > 120 ? -90 : 90), h[1] + (h[1] < 230 ? 55 : -55)] : o.origen;
  var lift = o.mismo ? 40 : Math.max(55, Math.hypot(h[0]-a[0], h[1]-a[1]) * 0.28);
  var d = 'M' + a + ' Q' + (a[0]+h[0])/2 + ',' + Math.max(24, (a[1]+h[1])/2 - lift) + ' ' + h;
  el('path', { d:d, fill:'none', stroke:'#0a1322', 'stroke-width':6 }, svg);
  var ruta = el('path', { d:d, fill:'none', stroke:COL.base, 'stroke-width':1.5, 'stroke-dasharray':'3 5' }, svg);
  var L = ruta.getTotalLength(), rastro = el('path', { d:d, fill:'none', stroke:COL.base, 'stroke-width':3.5, 'stroke-linecap':'round', 'stroke-dasharray':L, 'stroke-dashoffset':L }, svg);
  // El escudo está a una distancia fija antes de la cuenta.
  var corte = 0.95; while(corte > 0.3){ var q = ruta.getPointAtLength(L*corte); if(Math.hypot(q.x-h[0], q.y-h[1]) >= 24) break; corte -= 0.01; }
  var escudo = el('circle', { cx:h[0], cy:h[1], r:24, fill:'none', stroke:COL.base, 'stroke-width':2, opacity:.5 }, svg);
  var casa = el('circle', { cx:h[0], cy:h[1], r:7, fill:COL.base, stroke:'#0a1322', 'stroke-width':2 }, svg);
  if(o.mismo) el('circle', { cx:a[0], cy:a[1], r:4, fill:COL.base }, svg);
  var tx = el('text', { x:a[0], y:a[1] + (a[1] > 285 ? -10 : 18), fill:'#fff', 'font-size':11, 'font-weight':700, 'text-anchor':'middle', stroke:'#0a1322', 'stroke-width':3.5, 'paint-order':'stroke' }, svg);
  tx.textContent = o.mismo ? 'Conexión local' : ''; // el mapa ya rotula el país
  var ondas = [0,1,2].map(function(){ return el('circle', { r:0, fill:'none', stroke:col, 'stroke-width':2.5, opacity:0 }, svg); });
  var chispas = [0,1,2,3,4,5,6,7].map(function(){ return el('circle', { r:2.8, fill:col, opacity:0 }, svg); });
  var bola = el('circle', { r:6, fill:'#fff', stroke:COL.base, 'stroke-width':3 }, svg);
  var marca = el('path', { d:'', fill:'none', stroke:col, 'stroke-width':4, 'stroke-linecap':'round', 'stroke-linejoin':'round' }, svg);

  var VIAJE = 1700, ESPERA = caso === 'falsa' ? 1300 : (caso === 'bloqueado' ? 0 : 150), ENTRA = caso === 'bloqueado' ? 0 : 450, FINAL = 1500;
  var quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, t0 = null, fase = '';
  function poner(f){ var p = ruta.getPointAtLength(L*f); bola.setAttribute('cx', p.x); bola.setAttribute('cy', p.y); rastro.setAttribute('stroke-dashoffset', L*(1-f)); return p; }
  function pintar(c){ [rastro, escudo, bola].forEach(function(e){ e.setAttribute('stroke', c); }); }
  function cuadro(ts){
    if(t0 === null) t0 = quieto ? ts - (VIAJE + ESPERA + ENTRA + FINAL) : ts;
    var t = ts - t0, fin = VIAJE + ESPERA + ENTRA;
    if(t < VIAJE){
      var u = t / VIAJE; poner(corte * u * u * (3 - 2*u));
      if(fase !== 'v'){ fase = 'v'; cartel(k.box, 'base', 'Intentando entrar…', 'La conexión viaja hacia la cuenta.', false); }
    } else if(t < VIAJE + ESPERA){
      poner(corte);
      if(caso === 'falsa'){
        pintar(COL.wa); escudo.setAttribute('opacity', .6 + .4*Math.sin(t/110));
        if(fase !== 'e'){ fase = 'e'; cartel(k.box, 'wa', 'Verificando identidad…', 'El sistema sospecha: pide un código al celular.', false); }
      }
    } else if(t < fin){
      var v = (t - VIAJE - ESPERA) / ENTRA; poner(corte + (1-corte)*v);
      pintar(col); escudo.setAttribute('opacity', caso === 'escapado' ? .15 : .7);
    } else {
      var w = Math.min(1, (t - fin) / FINAL), pos = poner(caso === 'bloqueado' ? corte : 1);
      pintar(col); casa.setAttribute('fill', caso === 'bloqueado' ? COL.ok : col);
      escudo.setAttribute('opacity', caso === 'escapado' ? .15 : 1); escudo.setAttribute('stroke-width', caso === 'bloqueado' ? 5 : 2.5);
      var centro = caso === 'bloqueado' ? pos : { x:h[0], y:h[1] };
      ondas.forEach(function(e, i){
        var f = Math.max(0, Math.min(1, w*1.6 - i*0.3));
        e.setAttribute('cx', centro.x); e.setAttribute('cy', centro.y); e.setAttribute('r', 8 + f*(o.real ? 55 : 38)); e.setAttribute('opacity', f ? 1-f : 0);
      });
      if(caso === 'bloqueado'){
        bola.setAttribute('opacity', 0);
        chispas.forEach(function(e, i){ var g = i*Math.PI/4; e.setAttribute('cx', pos.x + Math.cos(g)*34*w); e.setAttribute('cy', pos.y + Math.sin(g)*34*w); e.setAttribute('opacity', 1-w); });
      }
      var x = h[0] - 40, y = h[1];
      marca.setAttribute('d', caso === 'bloqueado' || caso === 'escapado'
        ? 'M'+(x-8)+','+(y-8)+' l16,16 M'+(x+8)+','+(y-8)+' l-16,16'
        : 'M'+(x-10)+','+y+' l7,7 l13,-15');
      if(fase !== 'f'){ fase = 'f'; cartel(k.box, C.col, C.t, C.s + ' (Según ' + o.fuente + '.)', true); }
      if(w >= 1) return;
    }
    raf = requestAnimationFrame(cuadro);
  }
  raf = requestAnimationFrame(cuadro);
}
window.MapaSim = { lanzar: lanzar, limpiar: limpiar, paso: paso };
})();
