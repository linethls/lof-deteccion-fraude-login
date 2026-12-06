/* Métricas de cada modelo para la comparación en Inicio.
   Todo parte vacío: se llena solo cuando se carga un CSV en Inicio y se pulsan «Entrenar los 3 modelos».
   Cada modelo publica su matriz de confusión (tp, fp, fn, tn) y la huella de la prueba (hash_test). */
window.METRICAS = {
  lof:     { nombre: 'LOF' },
  dl:      { nombre: 'Deep Learning' },
  iforest: { nombre: 'Isolation Forest' }
};