from pathlib import Path
import hashlib
import json
import re
import shutil

import joblib
import numpy as np
from sklearn.metrics import (accuracy_score, precision_score, recall_score,
                             f1_score, roc_auc_score, average_precision_score,
                             confusion_matrix)

RAIZ = Path(__file__).resolve().parents[3]
PROC = RAIZ / 'datos' / 'procesado'
RES = RAIZ / 'resultados' / 'isolation_forest'
DEST = RAIZ / 'view' / 'data' / 'isolation_forest'
DEST.mkdir(parents=True, exist_ok=True)

archivo = joblib.load(RAIZ / 'modelos' / 'isolation_forest_v3.joblib')
modelo = archivo['modelo']
config = archivo['configuracion']
umbral = float(config['umbral'])
scaler = joblib.load(RAIZ / 'modelos' / 'scaler.joblib')
X = np.load(PROC / 'X_test_s.npy')
y = np.load(PROC / 'y_test.npy')
assert X.shape == (len(y), 8) and modelo.n_features_in_ == 8
assert scaler.n_features_in_ == 8 and not modelo.bootstrap
scores = -modelo.score_samples(X)
pred = (scores >= umbral).astype(int)
tn, fp, fn, tp = map(int, confusion_matrix(y, pred, labels=[0, 1]).ravel())
metricas = dict(accuracy=accuracy_score(y,pred), precision=precision_score(y,pred,zero_division=0),
                recall=recall_score(y,pred,zero_division=0), f1=f1_score(y,pred,zero_division=0),
                auc=roc_auc_score(y,scores), ap=average_precision_score(y,scores),
                tn=tn, fp=fp, fn=fn, tp=tp)

def c(n):
    if n <= 1: return 0.0
    if n == 2: return 1.0
    return float(2*(np.log(n-1)+np.euler_gamma)-2*(n-1)/n)

# Exportar los árboles reales y la corrección de longitud de cada hoja.
# Formato: [izquierda, derecha, característica global, umbral, corrección].
arboles = []
for est, features in zip(modelo.estimators_, modelo.estimators_features_):
    t = est.tree_
    arboles.append([[int(l), int(r), int(features[f]) if f >= 0 else -1,
                     float(v) if f >= 0 else 0, c(int(n)) if l == -1 else 0]
                    for l,r,f,v,n in zip(t.children_left,t.children_right,t.feature,t.threshold,t.n_node_samples)])

def score_exportado(x):
    x = np.asarray(x, dtype=np.float32)
    total = 0.0
    for arbol in arboles:
        i, depth = 0, 0
        while arbol[i][0] != -1:
            l,r,f,v,_ = arbol[i]
            i = l if x[f] <= v else r
            depth += 1
        total += depth + arbol[i][4]
    return 2 ** (-total / (len(arboles)*c(modelo.max_samples_)))

# Comprobar equivalencia antes de publicar el modelo para el navegador.
calculados = np.array([score_exportado(x) for x in X])
np.testing.assert_allclose(calculados, scores, rtol=1e-10, atol=1e-12)
assert np.array_equal(calculados >= umbral, pred), 'Predicciones distintas en el umbral'

h = hashlib.sha256()
for nombre in ['X_test_s.npy','y_test.npy']:
    h.update((PROC / nombre).read_bytes())
huella = h.hexdigest()
# Ejemplos de prueba sin identificadores de usuario ni IP reales.
ejemplos = []
for nombre, mascara in [('Normal sin alerta',(y==0)&(pred==0)),
                        ('Ataque detectado',(y==1)&(pred==1)),
                        ('Falsa alerta',(y==0)&(pred==1)),
                        ('Ataque omitido',(y==1)&(pred==0))]:
    indices = np.flatnonzero(mascara)
    if len(indices):
        i = int(indices[0])
        ejemplos.append(dict(nombre=nombre, x=X[i].tolist(), real=int(y[i]), score=float(scores[i])))

data = dict(metricas=metricas, configuracion=config, umbral=umbral,
            n_test=len(y), ataques=int(y.sum()), hash_test=huella,
            media=scaler.mean_.tolist(), escala=scaler.scale_.tolist(),
            normalizador=len(arboles)*c(modelo.max_samples_), arboles=arboles, ejemplos=ejemplos)
(DEST / 'modelo.json').write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',',':')), encoding='utf-8')
for nombre in ['matriz_confusion.png','curva_roc.png','curva_precision_recall.png','distribucion_scores.png']:
    shutil.copyfile(RES / nombre, DEST / nombre)

# Actualizar solamente el bloque de Isolation Forest en el archivo común.
archivo_m = RAIZ / 'view' / 'data' / 'metricas.js'
texto = archivo_m.read_text(encoding='utf-8-sig')
bloque = 'iforest: ' + json.dumps(dict(nombre='Isolation Forest', tp=tp, fp=fp, fn=fn, tn=tn,
                                       hash_test=huella), ensure_ascii=False)
nuevo, n = re.subn(r'\biforest\s*:\s*\{[^{}]*\}', lambda _: bloque, texto, count=1)
if n != 1:
    raise RuntimeError('No se encontró el bloque iforest en metricas.js')
archivo_m.write_text(nuevo, encoding='utf-8')
print(f'Exportación lista: {DEST}')
print(f'Verificación: {len(X)} puntajes equivalentes al modelo Python.')
print(f'TP={tp}, FP={fp}, FN={fn}, TN={tn}; huella de prueba: {huella}')
