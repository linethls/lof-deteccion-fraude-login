/* Carga cada modelo por separado: html/<archivo>.html + css/<archivo>.css + js/<archivo>.js
   Requiere abrir la página con un servidor (Live Server o python -m http.server). */
(function(){
var MODELOS = [
  { id:'lof',     nombre:'LOF',              archivo:'lof' },
  { id:'dl',      nombre:'Autoencoder',       archivo:'deep_learning' },
  { id:'iforest', nombre:'Isolation Forest', archivo:'isolation_forest' }
];

function cargarCSS(href){
  var l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = href;
  document.head.appendChild(l);
}
function cargarJS(src){
  var s = document.createElement('script');
  s.src = src;
  document.body.appendChild(s);
}

MODELOS.forEach(function(m){
  var panel = document.getElementById('tab-' + m.id);
  var version = m.id === 'dl' ? '?v=12' : '?v=13';
  fetch('html/' + m.archivo + '.html' + version)
    .then(function(r){ if(!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
    .then(function(html){
      panel.innerHTML = html;
      cargarCSS('css/' + m.archivo + '.css' + version);
      cargarJS('js/' + m.archivo + '.js' + (m.id === 'dl' ? '?v=9' : m.id === 'lof' ? '?v=14' : version));
    })
    .catch(function(e){
      panel.innerHTML = '<div class="card vacio"><h2>No se pudo cargar ' + m.nombre + '</h2>' +
        '<p>Abre la página con Live Server o con <code>python -m http.server</code>. Detalle: ' + e.message + '</p></div>';
    });
});
})();