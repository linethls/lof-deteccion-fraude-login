/* Métricas de cada modelo para la comparación en Inicio.
   Cada compañero completa SOLO su bloque. Dos formas válidas:
   (a) con la matriz de confusión: tp, fp, fn, tn  -> se calcula todo solo
   (b) con los valores directos (0 a 1): accuracy, precision, recall, f1
   Mientras estén en null, el modelo aparece como "Pendiente". */
window.METRICAS = {
  lof:     { nombre: 'LOF',              tp: 17, fp: 73, fn: 18, tn: 1957 },
  dl:      { nombre: 'Deep Learning',    referencia: true, tp: 13, fp: 208, fn: 15, tn: 3623, hash_test: '93e674b21a798' },
  iforest: {"nombre": "Isolation Forest", "tp": 15, "fp": 93, "fn": 14, "tn": 2044, "hash_test": "7d19b56b61772373a6fef4f39a38d3423fdd7d0a459b476b9d91e69ef5a0b054"}
};