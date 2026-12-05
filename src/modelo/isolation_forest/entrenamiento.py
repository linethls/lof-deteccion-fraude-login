
from pathlib import Path
import numpy as np
import pandas as pd
import joblib

from sklearn.ensemble import IsolationForest
from sklearn.metrics import (
    average_precision_score,
    roc_auc_score,
    precision_score,
    recall_score,
    f1_score
)

# 1. Rutas del proyecto
RAIZ = Path(__file__).resolve().parents[3]

PROC = RAIZ / "datos" / "procesado"
MODELOS = RAIZ / "modelos"
RESULTADOS = RAIZ / "resultados"

MODELOS.mkdir(parents=True, exist_ok=True)
RESULTADOS.mkdir(parents=True, exist_ok=True)

# 2. Cargar datos compartidos
X_train = np.load(PROC / "X_train_s.npy")
y_train = np.load(PROC / "y_train.npy")

X_val = np.load(PROC / "X_val_s.npy")
y_val = np.load(PROC / "y_val.npy")

# Entrenamiento con accesos normales
X_normal = X_train[y_train == 0]

print("\n=== ISOLATION FOREST V3 ===")
print("Entrenamiento:", X_normal.shape)
print("Validacion:", X_val.shape)
print("Ataques en validacion:", y_val.sum())

# 3. Configuraciones a evaluar
arboles = [100, 200, 300]
muestras = [128, 256, 512]

resultados = []
mejor_ap = -1
mejor_modelo = None
mejor_configuracion = None

# 4. Entrenamiento y validacion
for n in arboles:
    for m in muestras:

        modelo = IsolationForest(
            n_estimators=n,
            max_samples=m,
            contamination="auto",
            random_state=42,
            n_jobs=-1
        )

        modelo.fit(X_normal)

        # Mayor puntuacion = mayor anomalia
        scores = -modelo.score_samples(X_val)

        # Umbral definido en validacion
        umbral = float(np.percentile(scores, 95))

        pred = (scores >= umbral).astype(int)

        ap = average_precision_score(y_val, scores)
        auc = roc_auc_score(y_val, scores)

        precision = precision_score(
            y_val, pred, zero_division=0
        )

        recall = recall_score(
            y_val, pred, zero_division=0
        )

        f1 = f1_score(
            y_val, pred, zero_division=0
        )

        configuracion = {
            "arboles": n,
            "max_samples": m,
            "umbral": umbral,
            "AP": ap,
            "AUC": auc,
            "Precision": precision,
            "Recall": recall,
            "F1": f1
        }

        resultados.append(configuracion)

        print(
            f"Arboles: {n} | "
            f"Muestras: {m} | "
            f"AP: {ap:.4f} | "
            f"AUC: {auc:.4f} | "
            f"F1: {f1:.4f}"
        )

        # Seleccion por Average Precision
        if ap > mejor_ap:
            mejor_ap = ap
            mejor_modelo = modelo
            mejor_configuracion = configuracion.copy()

# 5. Tabla comparativa
tabla = pd.DataFrame(resultados)

tabla = tabla.sort_values(
    "AP", ascending=False
)

print("\n=== RESULTADOS DE VALIDACION ===")
print(tabla.round(4).to_string(index=False))

print("\n=== MEJOR CONFIGURACION ===")

for clave, valor in mejor_configuracion.items():
    print(f"{clave}: {valor}")

# 6. Guardar modelo y umbral
joblib.dump(
    {
        "modelo": mejor_modelo,
        "configuracion": mejor_configuracion
    },
    MODELOS / "isolation_forest_v3.joblib"
)

# 7. Guardar resultados
tabla.to_csv(
    RESULTADOS / "isolation_forest_validacion.csv",
    index=False
)

print("\nModelo y resultados guardados correctamente.")
