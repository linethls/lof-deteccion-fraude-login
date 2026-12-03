(function(){
var M = window.METRICAS || {};
var ORDEN = ['lof','dl','iforest'];
var METS = [
  {k:'accuracy',  n:'Accuracy',  s:'Accesos bien clasificados'},
  {k:'precision', n:'Precisión', s:'Alertas que eran ataques reales'},
  {k:'recall',    n:'Recall',    s:'Ataques atrapados'},
  {k:'f1',        n:'F1',        s:'Equilibrio entre recall y precisión'}
];
var sel = {lof:false, dl:false, iforest:false};
var $ = function(i){return document.getElementById(i)};

function div(a,b){ return b ? a/b : 0; }
function val(m,k){
  var d = M[m]; if(!d) return null;
  if(typeof d.tp === 'number'){
    var p = div(d.tp, d.tp+d.fp), r = div(d.tp, d.tp+d.fn);
    if(k==='recall') return r;
    if(k==='precision') return p;
    if(k==='f1') return div(2*p*r, p+r);
    if(k==='accuracy') return div(d.tp+d.tn, d.tp+d.tn+d.fp+d.fn);
  }
  return (typeof d[k] === 'number') ? d[k] : null;
}
function pendiente(m){ return METS.every(function(x){ return val(m,x.k)===null; }); }
function pct(v){ return (v*100).toFixed(1).replace('.',',')+' %'; }

function chips(){
  $('modelsel').innerHTML = ORDEN.map(function(m){
    var nom = (M[m] && M[m].nombre) || m;
    return '<button data-m="'+m+'" class="'+(sel[m]?'on':'')+'" role="checkbox" aria-checked="'+sel[m]+'">'+nom+'<span class="ck"></span></button>';
  }).join('');
}

function tabla(){
  var act = ORDEN.filter(function(m){ return sel[m]; });
  var conDatos = act.filter(function(m){ return !pendiente(m); });
  var best = {};
  METS.forEach(function(x){
    if(conDatos.length < 2) return;
    best[x.k] = Math.max.apply(null, conDatos.map(function(m){ return val(m,x.k); }));
  });

  var h = '<thead><tr><th>Modelo</th>'+METS.map(function(x){
    return '<th>'+x.n+'<small>'+x.s+'</small></th>';
  }).join('')+'</tr></thead><tbody>';

  if(!act.length){
    h += '<tr><td colspan="'+(METS.length+1)+'" style="color:var(--mu)">Selecciona al menos un modelo para comparar.</td></tr>';
  } else {
    act.forEach(function(m){
      var nom = (M[m] && M[m].nombre) || m, pend = pendiente(m);
      var esBest = !pend && METS.some(function(x){ return best[x.k] !== undefined && val(m,x.k) === best[x.k]; });
      h += '<tr'+(esBest?' class="best"':'')+'><td>'+nom+''+'</td>';
      METS.forEach(function(x){
        var v = val(m,x.k);
        if(v === null){ h += '<td><div class="m" style="color:var(--mu)">—</div><div class="mbar"><i style="width:0"></i></div></td>'; return; }
        var top = best[x.k] !== undefined && v === best[x.k];
        h += '<td><div class="m"'+(top?' style="color:var(--pri)"':'')+'>'+pct(v)+(top?' ★':'')+'</div><div class="mbar"><i style="width:'+(v*100)+'%;'+(top?'background:var(--pri)':'')+'"></i></div></td>';
      });
      h += '</tr>';
    });
  }
  $('comp-table').innerHTML = h + '</tbody>';

  var n = $('comp-note');
  n.textContent = conDatos.length < 2
    ? 'Selecciona al menos dos modelos con resultados para ver cuál gana en cada métrica (★).'
    : '★ marca el mejor valor de cada métrica entre los modelos seleccionados.';
}

$('modelsel').onclick = function(e){
  var b = e.target.closest('[data-m]'); if(!b) return;
  sel[b.dataset.m] = !sel[b.dataset.m];
  chips(); tabla();
};
chips(); tabla();
})();