/* Métricas de cada modelo para la comparación en Inicio.
   Cada compañero completa SOLO su bloque. Dos formas válidas:
   (a) con la matriz de confusión: tp, fp, fn, tn  -> se calcula todo solo
   (b) con los valores directos (0 a 1): accuracy, precision, recall, f1
   Mientras estén en null, el modelo aparece como "Pendiente". */
window.METRICAS = {
  lof:     { nombre: 'LOF',              tp: 17, fp: 73, fn: 18, tn: 1957 },
  dl:      { nombre: 'Deep Learning',    accuracy: null, precision: null, recall: null, f1: null },
  iforest: { nombre: 'Isolation Forest', accuracy: null, precision: null, recall: null, f1: null }
};