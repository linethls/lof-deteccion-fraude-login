/* Isolation Forest: lógica propia de este modelo.
   Cuando esté lista, descomenta y completa:

(function(){
  var A = window.APP;            // utilidades y estado compartidos (A.ic, A.esc, A.fh, A.datos)
  A.registrar('iforest', {
    render: function(ctx){       // se llama cada vez que cambia el acceso o el usuario
      // ctx.S       = { c, a, i, d, h }  país, red, IP, dispositivo, hora
      // ctx.usuario = dueño de la cuenta   ctx.home = ¿viene de su país habitual?
      // Devuelve 0 (normal), 1 (sospechoso) o 2 (muy sospechoso).
      return 0;
    }
  });
})();
*/