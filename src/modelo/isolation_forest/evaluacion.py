
from pathlib import Path
import numpy as np
import pandas as pd
import joblib
import matplotlib.pyplot as plt

from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
    average_precision_score,
    confusion_matrix,
    ConfusionMatrixDisplay,
    classification_report,
    RocCurveDisplay,
    PrecisionRecallDisplay
)

# 1. Rutas
RAIZ = Path(__file__).resolve().parents[3]

PROC = RAIZ / "datos" / "procesado"
MODELOS = RAIZ / "modelos"
RESULTADOS = RAIZ / "resultados" / "isolation_forest"

RESULTADOS.mkdir(parents=True, exist_ok=True)

# 2. Cargar modelo entrenado
archivo = joblib.load(
    MODELOS / "isolation_forest_v3.joblib"
)

modelo = archivo["modelo"]
configuracion = archivo["configuracion"]

umbral = configuracion["umbral"]

# 3. Cargar datos de prueba
X_test = np.load(PROC / "X_test_s.npy")
y_test = np.load(PROC / "y_test.npy")

# 4. Generar predicciones
scores = -modelo.score_samples(X_test)

pred = (scores >= umbral).astype(int)

# 5. Calcular metricas
metricas = {
    "Accuracy": accuracy_score(y_test, pred),
    "Precision": precision_score(
        y_test, pred, zero_division=0
    ),
    "Recall": recall_score(
        y_test, pred, zero_division=0
    ),
    "F1": f1_score(
        y_test, pred, zero_division=0
    ),
    "ROC_AUC": roc_auc_score(y_test, scores),
    "AP": average_precision_score(y_test, scores)
}

print("\n=== ISOLATION FOREST V3 ===")
print("Registros de prueba:", len(X_test))
print("Ataques reales:", y_test.sum())
print("Alertas generadas:", pred.sum())
print("Umbral:", umbral)

print("\n=== METRICAS DE PRUEBA ===")

for nombre, valor in metricas.items():
    print(f"{nombre}: {valor:.4f} ({valor * 100:.2f}%)")

# 6. Matriz de confusion
matriz = confusion_matrix(
    y_test, pred, labels=[0, 1]
)

tn, fp, fn, tp = matriz.ravel()

print("\n=== MATRIZ DE CONFUSION ===")
print("Verdaderos negativos:", tn)
print("Falsos positivos:", fp)
print("Falsos negativos:", fn)
print("Verdaderos positivos:", tp)

print("\n=== REPORTE DE CLASIFICACION ===")

print(classification_report(
    y_test,
    pred,
    labels=[0, 1],
    target_names=["Normal", "Ataque"],
    zero_division=0
))

# 7. Guardar metricas
metricas.update({
    "TN": tn,
    "FP": fp,
    "FN": fn,
    "TP": tp,
    "Umbral": umbral
})

pd.DataFrame([metricas]).to_csv(
    RESULTADOS / "metricas_test.csv",
    index=False
)

# 8. Guardar predicciones
pd.DataFrame({
    "valor_real": y_test,
    "prediccion": pred,
    "score_anomalia": scores
}).to_csv(
    RESULTADOS / "predicciones_test.csv",
    index=False
)

# 9. Graficar matriz de confusion
ConfusionMatrixDisplay(
    confusion_matrix=matriz,
    display_labels=["Normal", "Ataque"]
).plot(cmap="Blues")

plt.title("Isolation Forest - Matriz de confusion")
plt.tight_layout()
plt.savefig(
    RESULTADOS / "matriz_confusion.png",
    dpi=150
)
plt.close()

# 10. Curva ROC
RocCurveDisplay.from_predictions(
    y_test, scores
)

plt.title("Isolation Forest - Curva ROC")
plt.tight_layout()
plt.savefig(
    RESULTADOS / "curva_roc.png",
    dpi=150
)
plt.close()

# 11. Curva Precision-Recall
PrecisionRecallDisplay.from_predictions(
    y_test, scores
)

plt.title("Isolation Forest - Precision Recall")
plt.tight_layout()
plt.savefig(
    RESULTADOS / "curva_precision_recall.png",
    dpi=150
)
plt.close()

# 12. Distribucion de puntajes
plt.figure(figsize=(10, 5))

plt.hist(
    scores[y_test == 0],
    bins=40,
    alpha=0.6,
    density=True,
    label="Normal"
)

plt.hist(
    scores[y_test == 1],
    bins=40,
    alpha=0.6,
    density=True,
    label="Ataque"
)

plt.axvline(
    umbral,
    color="red",
    linestyle="--",
    label="Umbral"
)

plt.xlabel("Puntuacion de anomalia")
plt.ylabel("Densidad")
plt.title("Distribucion de puntuaciones")
plt.legend()
plt.tight_layout()

plt.savefig(
    RESULTADOS / "distribucion_scores.png",
    dpi=150
)

plt.close()

print("\nResultados guardados en:")
print(RESULTADOS)
