(function(){
var M = window.METRICAS || {};
var ORDEN = ['lof','dl','iforest'];
var METS = [
  {k:'accuracy',  n:'Accuracy',  s:'Accesos bien clasificados'},
  {k:'precision', n:'Precisión', s:'Alertas que eran ataques reales'},
  {k:'recall',    n:'Recall',    s:'Ataques atrapados'},
  {k:'f1',        n:'F1',        s:'Equilibrio entre recall y precisión'}
];
var sel = {lof:true, dl:true, iforest:true};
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

// La tabla accesible contiene los mismos valores que las barras.
function grafica(modelos){
  var chart = $('comp-chart');
  chart.replaceChildren();
  if(!modelos.length) return;
  function nodo(parent,tag,clase,texto){
    var el = document.createElement(tag);
    el.className = clase;
    if(texto) el.textContent = texto;
    parent.appendChild(el);
    return el;
  }
  var leyenda = nodo(chart,'div','comp-leyenda');
  modelos.forEach(function(m){
    var d = M[m] || {};
    nodo(leyenda,'span','',(d.nombre || m)+(d.referencia?' · referencia':d.anterior?' · guardada':'')).dataset.modelo = m;
  });
  var scroll = nodo(chart,'div','comp-scroll');
  var plot = nodo(scroll,'div','comp-plot');
  for(var i=0;i<=100;i+=20){
    var linea = nodo(plot,'div','comp-linea');
    linea.style.bottom = i+'%';
    nodo(linea,'span','',i+' %');
  }
  METS.forEach(function(x){
    var grupo = nodo(plot,'div','comp-grupo');
    nodo(grupo,'strong','comp-metrica',x.k==='accuracy'?'Exactitud':x.n);
    modelos.forEach(function(m){
      var v = val(m,x.k), etiqueta = v===null?'—':pct(v);
      var barra = nodo(grupo,'div','comp-barra');
      barra.dataset.modelo = m;
      barra.style.height = (v===null?0:100*v)+'%';
      barra.title = ((M[m] || {}).nombre || m)+' · '+x.n+' · '+(v===null?'Sin datos':etiqueta);
      nodo(barra,'b','',etiqueta);
    });
  });
}

function tabla(){
  var act = ORDEN.filter(function(m){ return sel[m]; });
  grafica(act.some(function(m){ return !pendiente(m); }) ? act : []);
  var conDatos = act.filter(function(m){ return !pendiente(m); });
  var best = {};
  var comparable = conDatos.length >= 2 && conDatos.every(function(m){
    return M[m].hash_test && M[m].hash_test === M[conDatos[0]].hash_test;
  });
  METS.forEach(function(x){
    if(!comparable) return;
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
      var d=M[m]||{}, total=typeof d.tp==='number'?d.tp+d.fp+d.fn+d.tn:null;
      h += '<tr'+(esBest?' class="best"':'')+'><td>'+nom+(d.referencia?'<small style="display:block">Referencia · rba_reducido.csv · 3 épocas · percentil 95</small>':pend?'<small style="display:block">Carga un CSV en Inicio y entrena los 3 modelos.</small>':d.anterior?'<small style="display:block">Última evaluación guardada</small>':'')+(total!==null?'<small style="display:block;color:var(--mu)">Prueba: '+total+' accesos · '+(d.tp+d.fn)+' ataques</small>':'')+'</td>';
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
  n.textContent = !conDatos.length
    ? 'Sin resultados todavía: carga un CSV en Inicio y pulsa «Entrenar los 3 modelos».'
    : conDatos.length < 2
    ? 'Selecciona al menos dos modelos con resultados para ver cuál gana en cada métrica (★).'
    : comparable ? '★ marca el mejor valor de cada métrica entre modelos con la misma huella de prueba.' : 'Comparación descriptiva: no se ha verificado que los modelos usen exactamente los mismos datos de prueba. No se declara un ganador.';
}

$('modelsel').onclick = function(e){
  var b = e.target.closest('[data-m]'); if(!b) return;
  sel[b.dataset.m] = !sel[b.dataset.m];
  chips(); tabla();
};
var card = $('comp-table').closest('.card');
if(card){
  var intro=card.querySelector('.res-sub');
  if(intro) intro.textContent='Las casillas solo muestran u ocultan modelos en la gráfica y la tabla. Para actualizar las métricas, carga tu CSV en Inicio y pulsa «Entrenar los 3 modelos»: los tres usan las mismas cuentas y la misma prueba.';
  var notas=card.querySelectorAll('.note');
  notas.forEach(function(n){if(n.id!=='comp-note' && n.textContent.indexOf('accuracy')!==-1)n.textContent='En datos desbalanceados, Accuracy por sí sola puede ser engañosa. Considera también Precision, Recall y F1.';});
}
chips(); tabla();
// Lo usan js/entrenamiento.js y la pestaña Deep Learning para publicar sus resultados.
window.COMPARACION = {
  refrescar: function(seleccionar){
    (seleccionar || []).forEach(function(m){ if(m in sel) sel[m] = true; });
    chips(); tabla();
  }
};
})();