/* Deep Learning: el iframe avisa de su altura para que crezca con el contenido
   y la pestaña haga scroll con la página, igual que LOF e Isolation Forest. */
(function(){
  var frame = document.querySelector('#tab-dl .dl-frame');
  if(!frame) return;
  window.addEventListener('message', function(e){
    if(e.source !== frame.contentWindow) return;
    if(!e.data || e.data.tipo !== 'dl-altura') return;
    frame.style.height = e.data.alto + 'px';
  });
})();
