/* Deep Learning: el iframe avisa de su altura para que crezca con el contenido
   y la pestaña haga scroll con la página, igual que LOF e Isolation Forest. */
(function(){
  var frame = document.querySelector('#tab-dl .dl-frame');
  if(!frame) return;
  // Compartir la misma tabla y sus filtros entre Inicio y Deep Learning.
  var panel = document.getElementById('tab-dl');
  var tabla = document.getElementById('comp-table').closest('.card');
  var inicio = document.createComment('comparacion');
  tabla.before(inicio);
  function colocarTabla(){
    if(panel.classList.contains('on')) panel.append(tabla);
    else inicio.after(tabla);
  }
  new MutationObserver(colocarTabla).observe(panel, {attributes:true, attributeFilter:['class']});
  colocarTabla();
  window.addEventListener('message', function(e){
    if(e.source !== frame.contentWindow) return;
    if(!e.data || e.data.tipo !== 'dl-altura') return;
    frame.style.height = e.data.alto + 'px';
  });
})();
