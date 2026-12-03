import subprocess, sys, webbrowser, time

py = sys.executable

print("1/3 Evaluando modelo LOF...")
subprocess.run([py, "src/modelo/evaluar_final.py"], check=True)

print("2/3 Exportando datos para la web...")
subprocess.run([py, "src/exportar_para_html.py"], check=True)

print("3/3 Abriendo interfaz en http://localhost:5500/index.html ...")
server = subprocess.Popen([py, "-m", "http.server", "5500", "--bind", "127.0.0.1", "--directory", "view"])
time.sleep(1.5)
webbrowser.open("http://localhost:5500/index.html")

try:
    server.wait()
except KeyboardInterrupt:
    server.terminate()
