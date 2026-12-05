"""Genera detalles de la interfaz sin reentrenar ni alterar métricas comunes."""
from pathlib import Path
import hashlib
import json
import numpy as np
import pandas as pd
import joblib
from sklearn.metrics import roc_curve, precision_recall_curve, confusion_matrix

RAIZ = Path(__file__).resolve().parents[3]
PROC = RAIZ / 'datos' / 'procesado'
DEST = RAIZ / 'view' / 'data' / 'isolation_forest'
RES = RAIZ / 'resultados'
base = json.loads((DEST / 'modelo.json').read_text(encoding='utf-8'))
h = hashlib.sha256()
for nombre in ['X_test_s.npy', 'y_test.npy']:
    h.update((PROC / nombre).read_bytes())
if h.hexdigest() != base['hash_test']:
    raise ValueError('Los datos de prueba cambiaron. Verifica la versión del modelo y los datos.')
archivo = joblib.load(RAIZ / 'modelos' / 'isolation_forest_v3.joblib')
modelo, config = archivo['modelo'], archivo['configuracion']
X, y = (np.load(PROC / n) for n in ['X_test_s.npy','y_test.npy'])
scores = -modelo.score_samples(X)
# Verificar el modelo exportado con los ejemplos y la matriz de confusión.
if config != base['configuracion']:
    raise ValueError('La configuración no coincide con modelo.json. Ejecuta exportar.py primero.')
for e in base['ejemplos']:
    np.testing.assert_allclose(-modelo.score_samples(np.array([e['x']]))[0], e['score'], atol=1e-10, rtol=0)
pred = scores >= base['umbral']
assert list(confusion_matrix(y, pred, labels=[0,1]).ravel()) == [base['metricas'][k] for k in ['tn','fp','fn','tp']]
val = pd.read_csv(RES / 'isolation_forest_validacion.csv').sort_values('AP', ascending=False)
cols = ['arboles','max_samples','umbral','AP','AUC','Precision','Recall','F1']
val = val[cols]
fpr,tpr,_ = roc_curve(y,scores,drop_intermediate=False)
p,r,_ = precision_recall_curve(y,scores)
bins = np.linspace(float(scores.min()), float(scores.max()), 31)
if bins[0] == bins[-1]: bins = np.linspace(bins[0]-.001,bins[-1]+.001,31)
hist = {'bins': bins.tolist()}
for etiqueta,nombre in [(0,'normal'),(1,'ataque')]:
    conteos,_ = np.histogram(scores[y==etiqueta],bins=bins)
    hist[nombre] = (100*conteos/max(1,int((y==etiqueta).sum()))).tolist()
resultado = {'hash_test':base['hash_test'], 'configuracion':config,
    'validacion':val.to_dict(orient='records'),
    'roc':np.column_stack([fpr,tpr]).tolist(),
    'pr':np.column_stack([r[::-1],p[::-1]]).tolist(), 'hist':hist}
(DEST / 'detalles.json').write_text(json.dumps(resultado,ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf-8')
print('Detalles exportados:', DEST / 'detalles.json')
print('Configuraciones de validación:', len(val))
print('No se modificó el modelo, el umbral ni los archivos de LOF.')
