/* ===== Entrenamiento conjunto en el navegador (LOF, Deep Learning, Isolation Forest) =====
   Un solo CSV en formato RBA alimenta a los tres modelos:
   - Las cuentas se reparten una sola vez (60 % entrenamiento, 20 % validación/calibración, 20 % prueba),
     separando antes las cuentas con toma de cuenta para que la prueba tenga ataques.
   - LOF e Isolation Forest se entrenan aquí (mismas variables y recetas que los scripts de Python).
   - Deep Learning se entrena dentro de su pestaña (iframe) y devuelve su matriz de confusión por mensaje.
   - Los tres usan el mismo conjunto de prueba, con una huella (hash) que permite comprobarlo en la tabla. */
(function(){
'use strict';
var $ = function(i){ return document.getElementById(i); };
var A = window.APP;
var M = window.METRICAS = window.METRICAS || {};
var ORI = (location.origin && location.origin !== 'null') ? location.origin : '*';
var tick = function(){ return new Promise(function(r){ setTimeout(r, 0); }); };

/* ---------- Utilidades ---------- */
function crearRng(seed){
  var a = seed >>> 0;
  return function(){
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function mezclar(arr, rnd){
  for(var i = arr.length - 1; i > 0; i--){
    var j = Math.floor(rnd() * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}
function percentil(valores, p){
  var v = Array.prototype.slice.call(valores).sort(function(a, b){ return a - b; });
  if(!v.length) return 0;
  var i = (v.length - 1) * p / 100, lo = Math.floor(i), hi = Math.ceil(i);
  return v[lo] + (v[hi] - v[lo]) * (i - lo);
}
function mediana(v){
  var s = v.slice().sort(function(a, b){ return a - b; }), n = s.length;
  if(!n) return 0;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}
function cyrb53(str){
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for(var i = 0; i < str.length; i++){
    var ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}
/* Misma función en deep_learning/dataset.js: si ambas dan lo mismo, la prueba es idéntica. */
function huella(pares){
  var s = pares.slice().sort(function(a, b){ return a[0] - b[0]; }).map(function(p){ return p[0] + ':' + p[1]; }).join(',');
  return cyrb53(s);
}
var fmt = function(n){ return String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
var pct1 = function(v){ return (v * 100).toFixed(1).replace('.', ',') + ' %'; };

/* ---------- LOF (compartido con js/lof.js) ----------
   Mismo algoritmo que sklearn LocalOutlierFactor(novelty=True): devuelve el factor LOF (≈1 = normal). */
function crearLOF(X, K){
  var N = X.length, dim = X[0].length, k = Math.max(1, Math.min(K, N - 1));
  var d = new Float64Array(N), tmp = new Float64Array(N);
  var kd = new Float64Array(N), lrd = new Float64Array(N), nb = new Array(N);
  function distancias(q, excluir){
    for(var i = 0; i < N; i++){
      if(i === excluir){ d[i] = Infinity; continue; }
      var p = X[i], s = 0;
      for(var j = 0; j < dim; j++){ var t = q[j] - p[j]; s += t * t; }
      d[i] = Math.sqrt(s);
    }
  }
  function vecinos(kk){
    tmp.set(d); tmp.sort();
    var lim = tmp[kk - 1], idx = [], i;
    for(i = 0; i < N && idx.length < kk; i++) if(d[i] < lim) idx.push(i);
    for(i = 0; i < N && idx.length < kk; i++) if(d[i] === lim) idx.push(i);
    return idx;
  }
  for(var i = 0; i < N; i++){ distancias(X[i], i); nb[i] = vecinos(k); kd[i] = tmp[k - 1]; }
  for(i = 0; i < N; i++){
    distancias(X[i], i);
    var s = 0;
    for(var m = 0; m < nb[i].length; m++){ var o = nb[i][m]; s += Math.max(kd[o], d[o]); }
    lrd[i] = 1 / (s / nb[i].length + 1e-12);
  }
  function score(q){
    var kk = Math.min(K, N);
    distancias(q, -1);
    var idx = vecinos(kk), s = 0, l = 0;
    for(var m = 0; m < idx.length; m++){ var o = idx[m]; s += Math.max(kd[o], d[o]); l += lrd[o]; }
    var lq = 1 / (s / kk + 1e-12);
    return l / kk / lq;
  }
  return { score: score, N: N };
}

/* ---------- Isolation Forest ---------- */
function cIF(n){
  if(n <= 1) return 0;
  if(n === 2) return 1;
  return 2 * (Math.log(n - 1) + 0.5772156649015329) - 2 * (n - 1) / n;
}
/* Formato de cada nodo: [izquierda, derecha, variable, umbral, corrección de hoja] (igual que exportar.py). */
function crearArbol(Z, filas, psi, rnd){
  var nodos = [], dim = Z[0].length, maxProf = Math.ceil(Math.log2(Math.max(psi, 2)));
  function construir(ix, prof){
    var id = nodos.length; nodos.push(null);
    var n = ix.length;
    if(n <= 1 || prof >= maxProf){ nodos[id] = [-1, -1, -1, 0, cIF(n)]; return id; }
    var orden = mezclar(Array.from({ length: dim }, function(_, j){ return j; }), rnd);
    for(var oi = 0; oi < orden.length; oi++){
      var f = orden[oi], lo = Infinity, hi = -Infinity, i;
      for(i = 0; i < n; i++){ var v = Z[ix[i]][f]; if(v < lo) lo = v; if(v > hi) hi = v; }
      if(!(hi > lo)) continue;
      var t = lo + rnd() * (hi - lo);
      if(!(t < hi)) t = (lo + hi) / 2;
      var izq = [], der = [];
      for(i = 0; i < n; i++) (Z[ix[i]][f] <= t ? izq : der).push(ix[i]);
      if(!izq.length || !der.length) continue;
      nodos[id] = [0, 0, f, t, 0];
      nodos[id][0] = construir(izq, prof + 1);
      nodos[id][1] = construir(der, prof + 1);
      return id;
    }
    nodos[id] = [-1, -1, -1, 0, cIF(n)];
    return id;
  }
  construir(filas, 0);
  return nodos;
}
function crearBosque(Z, nArboles, maxSamples, rnd){
  var n = Z.length, psi = Math.min(maxSamples, n), arboles = [];
  var todos = Array.from({ length: n }, function(_, i){ return i; });
  for(var t = 0; t < nArboles; t++){
    var muestra = mezclar(todos.slice(), rnd).slice(0, psi);
    arboles.push(crearArbol(Z, muestra, psi, rnd));
  }
  return { arboles: arboles, normalizador: nArboles * cIF(psi), max_samples: psi };
}
/* Idéntico a score() de js/isolation_forest.js (x en Float32 como sklearn). */
function puntuarIF(bosque, x){
  var xf = Float32Array.from(x), total = 0;
  for(var a = 0; a < bosque.arboles.length; a++){
    var arbol = bosque.arboles[a], i = 0, prof = 0;
    while(arbol[i][0] !== -1){ var nodo = arbol[i]; i = xf[nodo[2]] <= nodo[3] ? nodo[0] : nodo[1]; prof++; }
    total += prof + arbol[i][4];
  }
  return Math.pow(2, -total / bosque.normalizador);
}

/* ---------- Métricas ---------- */
function confusion(scores, ys, umbral){
  var tp = 0, fp = 0, fn = 0, tn = 0;
  for(var i = 0; i < scores.length; i++){
    var alerta = scores[i] >= umbral;
    if(ys[i]){ if(alerta) tp++; else fn++; } else { if(alerta) fp++; else tn++; }
  }
  return { tp: tp, fp: fp, fn: fn, tn: tn };
}
function razones(c){
  var div = function(a, b){ return b ? a / b : 0; };
  var p = div(c.tp, c.tp + c.fp), r = div(c.tp, c.tp + c.fn);
  return { precision: p, recall: r, f1: div(2 * p * r, p + r), accuracy: div(c.tp + c.tn, c.tp + c.tn + c.fp + c.fn) };
}
function curvas(scores, ys){
  var n = scores.length, P = 0, i;
  for(i = 0; i < n; i++) P += ys[i] ? 1 : 0;
  var N = n - P;
  var ord = Array.from({ length: n }, function(_, k){ return k; }).sort(function(a, b){ return scores[b] - scores[a]; });
  var roc = [[0, 0]], pr = [[0, 1]], tp = 0, fp = 0, ap = 0, auc = 0, rPrev = 0, fprPrev = 0, tprPrev = 0;
  i = 0;
  while(i < n){
    var s = scores[ord[i]];
    while(i < n && scores[ord[i]] === s){ if(ys[ord[i]]) tp++; else fp++; i++; }
    var tpr = P ? tp / P : 0, fpr = N ? fp / N : 0, prec = tp / (tp + fp);
    roc.push([fpr, tpr]); pr.push([tpr, prec]);
    auc += (fpr - fprPrev) * (tpr + tprPrev) / 2; ap += (tpr - rPrev) * prec;
    rPrev = tpr; fprPrev = fpr; tprPrev = tpr;
  }
  if(!P || !N){ auc = 0.5; ap = P ? ap : 0; }
  return { roc: roc, pr: pr, auc: auc, ap: ap, positivos: P };
}
function histograma(scores, ys){
  var lo = Infinity, hi = -Infinity, i;
  for(i = 0; i < scores.length; i++){ if(scores[i] < lo) lo = scores[i]; if(scores[i] > hi) hi = scores[i]; }
  if(!(hi > lo)){ lo -= 0.001; hi += 0.001; }
  var nb = 30, bins = [], cnt = [new Array(nb).fill(0), new Array(nb).fill(0)], tot = [0, 0];
  for(i = 0; i <= nb; i++) bins.push(lo + (hi - lo) * i / nb);
  for(i = 0; i < scores.length; i++){
    var g = ys[i] ? 1 : 0, b = Math.min(nb - 1, Math.floor((scores[i] - lo) / (hi - lo) * nb));
    cnt[g][b]++; tot[g]++;
  }
  return { bins: bins,
           normal: cnt[0].map(function(c){ return 100 * c / Math.max(1, tot[0]); }),
           ataque: cnt[1].map(function(c){ return 100 * c / Math.max(1, tot[1]); }) };
}

/* ---------- Lectura del CSV (mismo formato que deep_learning/dataset.js, más columnas opcionales) ---------- */
var COLS = ['User ID', 'Login Timestamp', 'Country', 'Browser Name and Version', 'Device Type', 'Login Successful', 'Is Account Takeover'];
var EXTRA = ['IP Address', 'ASN', 'OS Name and Version'];
var LIMITE = 30000;
async function leerCSV(file){
  var reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  var out = [], idx = null, ext = null, ixCol = -1, extras = false, faltanExtra = [], field = '', row = [], quoted = false, afterQuote = false, delimiter = ',', header = true, nl = 0, filaIni = 0;
  function bool(s, linea){
    if(/^(true|1)$/i.test(s)) return 1;
    if(/^(false|0)$/i.test(s)) return 0;
    throw Error('Booleano inválido en el registro ' + linea + '. Usa True, False, 1 o 0.');
  }
  function cerrarFila(){
    row.push(field.trim()); field = '';
    if(row.some(Boolean)){
      if(!idx){
        idx = COLS.map(function(c){ return row.indexOf(c); });
        ixCol = row.indexOf('index'); if(ixCol < 0 && row[0] === '') ixCol = 0;
        var faltan = COLS.filter(function(_, i){ return idx[i] < 0; });
        if(faltan.length) throw Error('Faltan columnas: ' + faltan.join(', '));
        ext = EXTRA.map(function(c){ return row.indexOf(c); });
        faltanExtra = EXTRA.filter(function(_, i){ return ext[i] < 0; });
        extras = !faltanExtra.length;
      } else {
        var vals = idx.map(function(i){ return row[i] || ''; }), user = vals[0], date = vals[1], rest = vals.slice(2), linea = out.length + 1;
        var ts = /^(\d{4}-\d{2}-\d{2})[ T](\d\d):(\d\d)(?::(\d\d)(\.\d+)?)?$/.exec(date);
        if(!user || !ts || +ts[2] > 23 || +ts[3] > 59 || +(ts[4] || 0) > 59 || !Number.isFinite(Date.parse(ts[1] + 'T00:00:00Z')))
          throw Error('Revisa el usuario y la fecha del registro ' + linea + '. Formato: AAAA-MM-DD HH:MM:SS.');
        var r = { user: user, date: date.replace('T', ' '), values: rest.slice(0, 3), minute: +ts[2] * 60 + +ts[3],
                  failed: 1 - bool(rest[3], linea), incident: bool(rest[4], linea), line: linea, excel: filaIni + 1, indice: ixCol >= 0 ? row[ixCol] || '' : '' };
        r.ip = ext[0] >= 0 ? row[ext[0]] || '' : ''; r.asn = ext[1] >= 0 ? row[ext[1]] || '' : ''; r.os = ext[2] >= 0 ? row[ext[2]] || '' : '';
        out.push(r);
      }
    }
    row = [];
  }
  try{
    for(;;){
      var res = await reader.read();
      if(res.done) break;
      var value = res.value;
      for(var c = 0; c < value.length; c++){
        var ch = value[c];
        if(quoted){
          if(ch === '"'){ quoted = false; afterQuote = true; } else { if(ch === '\n') nl++; field += ch; }
        } else if(ch === '"' && (afterQuote || !field)){ if(afterQuote) field += '"'; quoted = true; afterQuote = false; }
        else if(ch === '\n'){ nl++; cerrarFila(); filaIni = nl; header = false; afterQuote = false; if(out.length === LIMITE + 1) return { filas: out, extras: extras, faltan: faltanExtra }; }
        else if(ch === delimiter || (header && ch === ';' && row.length === 0)){ delimiter = ch; row.push(field.trim()); field = ''; afterQuote = false; }
        else if(ch !== '\r'){ field += ch; afterQuote = false; }
      }
    }
    if(quoted) throw Error('El CSV contiene comillas sin cerrar.');
    if(field || row.length) cerrarFila();
    return { filas: out, extras: extras, faltan: faltanExtra };
  } finally { await reader.cancel(); reader.releaseLock(); }
}

/* ---------- Partición por cuenta ---------- */
function asignarGrupos(filas){
  var conAtaque = new Map();
  filas.forEach(function(r){
    if(!conAtaque.has(r.user)) conAtaque.set(r.user, false);
    if(r.incident) conAtaque.set(r.user, true);
  });
  var cuentas = Array.from(conAtaque.keys()).sort();
  if(cuentas.length < 3) throw Error('Se requieren al menos tres cuentas para separar entrenamiento, validación y prueba.');
  var rnd = crearRng(42), grupo = new Map();
  [true, false].forEach(function(atacada){
    var lista = mezclar(cuentas.filter(function(u){ return conAtaque.get(u) === atacada; }), rnd), n = lista.length;
    if(!n) return;
    var finTr = Math.max(1, Math.min(n - 2, Math.round(n * 0.6)));
    var finCal = Math.min(n - 1, Math.max(finTr + 1, Math.round(n * 0.8)));
    lista.forEach(function(u, i){ grupo.set(u, i < finTr ? 0 : i < finCal ? 1 : 2); });
  });
  return grupo;
}

/* ---------- Variables de LOF e Isolation Forest (mismas 8 que preprocesamiento/variables.py) ---------- */
function calcularBase(filas, grupo){
  var n = filas.length;
  var orden = filas.map(function(_, i){ return i; }).sort(function(a, b){
    var x = filas[a], y = filas[b];
    return x.user < y.user ? -1 : x.user > y.user ? 1 : x.date < y.date ? -1 : x.date > y.date ? 1 : x.line - y.line;
  });
  var X = new Array(n), diffs = [], prev = -1, vistos = null, tPrev = 0;
  for(var k = 0; k < n; k++){
    var i = orden[k], r = filas[i], primero = prev < 0 || filas[prev].user !== r.user;
    if(primero) vistos = [new Set(), new Set(), new Set(), new Set()];
    var claves = [r.values[0], r.asn, r.ip, r.values[2] + '|' + r.os + '|' + r.values[1]];
    var nov = claves.map(function(v, j){ var nuevo = !vistos[j].has(v); vistos[j].add(v); return nuevo && !primero ? 1 : 0; });
    var t = Date.parse(r.date.replace(' ', 'T') + 'Z') / 1000, seg = NaN;
    if(!primero){ seg = t - tPrev; diffs.push(seg); }
    var h = r.minute / 60;
    X[i] = [Math.sin(2 * Math.PI * h / 24), Math.cos(2 * Math.PI * h / 24), 1 - r.failed, nov[0], nov[1], nov[2], nov[3], seg];
    tPrev = t; prev = i;
  }
  var med = mediana(diffs);
  for(i = 0; i < n; i++) X[i][7] = Math.log1p(Number.isNaN(X[i][7]) ? med : Math.max(0, X[i][7]));
  var g = filas.map(function(r){ return grupo.get(r.user); });
  var mean = new Array(8).fill(0), sd = new Array(8).fill(0), cnt = 0, j;
  for(i = 0; i < n; i++){ if(g[i] !== 0) continue; cnt++; for(j = 0; j < 8; j++) mean[j] += X[i][j]; }
  for(j = 0; j < 8; j++) mean[j] /= Math.max(1, cnt);
  for(i = 0; i < n; i++){ if(g[i] !== 0) continue; for(j = 0; j < 8; j++) sd[j] += Math.pow(X[i][j] - mean[j], 2); }
  for(j = 0; j < 8; j++){ sd[j] = Math.sqrt(sd[j] / Math.max(1, cnt)); if(!(sd[j] > 0)) sd[j] = 1; }
  var Z = X.map(function(x){ return Float64Array.from(x, function(v, jj){ return (v - mean[jj]) / sd[jj]; }); });
  var idx = { fit: [], val: [], test: [] };
  for(i = 0; i < n; i++){
    if(g[i] === 0 && !filas[i].incident) idx.fit.push(i);
    else if(g[i] === 1) idx.val.push(i);
    else if(g[i] === 2) idx.test.push(i);
  }
  var ys = function(lista){ return lista.map(function(i){ return filas[i].incident; }); };
  return { X: X, Z: Z, mean: mean, sd: sd, g: g, orden: orden, idx: idx, yVal: ys(idx.val), yTest: ys(idx.test),
           hash: huella(idx.test.map(function(i){ return [filas[i].line, filas[i].incident]; })) };
}

/* ---------- Estado e interfaz ---------- */
var estado = { filas: null, nombre: '', truncado: false, extras: false, grupo: null, base: null, ocupado: false,
               dlListo: false, dlPromesa: null, dlUsado: false, sel: { lof: true, dl: true, iforest: true } };
var NOMBRES = { lof: 'LOF', dl: 'Autoencoder', iforest: 'Isolation Forest' };
var ORDEN = ['lof', 'dl', 'iforest'];
var E = window.ENTRENADOR = { resultados: {}, crearLOF: crearLOF, huella: huella };

function estadoModelo(m, texto, clase, valor){
  var tr = document.querySelector('#ds-prog [data-m="' + m + '"]');
  if(!tr) return;
  tr.className = clase || '';
  var st = tr.querySelector('.st');
  st.firstChild.textContent = clase === 'ok' ? 'Listo' : texto;
  var p = tr.querySelector('progress');
  if(typeof valor === 'number'){ p.hidden = false; p.value = valor; } else if(valor === null){ p.hidden = true; }
  if(clase === 'ok') pintarMetricas(m);
}
/* Solo los ataques detectados: Precisión, Recall y F1 ya están en «Comparación de modelos». */
function pintarMetricas(m){
  var tr = document.querySelector('#ds-prog [data-m="' + m + '"]'), d = M[m];
  if(!tr || !d || typeof d.tp !== 'number') return;
  tr.querySelector('.mt').textContent = d.tp + ' de ' + (d.tp + d.fn);
}
function mensaje(texto, error){
  var o = $('ds-estado'); o.textContent = texto; o.className = 'note' + (error ? ' ds-error' : '');
}
/* Siempre se entrenan los tres modelos con el mismo CSV: así comparten partición y prueba, y las métricas son comparables. */
function pintarChips(){
  var b = $('ds-entrenar');
  b.textContent = 'Entrenar los 3 modelos';
  b.disabled = !estado.filas || estado.ocupado;
  $('ds-epocas-fila').hidden = false;
}
function activo(m){ return true; }
function pintarProgreso(){
  $('ds-prog').innerHTML = ORDEN.filter(activo).map(function(m){
    return '<tr data-m="' + m + '"><td class="nm">' + NOMBRES[m] + '</td><td class="st">En espera<progress max="1" value="0" hidden></progress></td>' +
           '<td class="mt">—</td></tr>';
  }).join('');
  $('ds-tabla').hidden = !estado.filas;
}
function pintarResumen(){
  var f = estado.filas, b = estado.base, cnt = function(l){ return l.length; };
  var ataquesTest = b.yTest.reduce(function(s, v){ return s + v; }, 0);
  var ataques = f.reduce(function(s, r){ return s + r.incident; }, 0);
  var cuentas = new Set(f.map(function(r){ return r.user; })).size;
  var trozos = [['Accesos', f.length], ['Cuentas', cuentas], ['Tomas de cuenta', ataques],
                ['Entrenamiento', cnt(b.idx.fit)], ['Validación', cnt(b.idx.val)], ['Prueba', fmt(cnt(b.idx.test)) + ' (' + ataquesTest + ' ataques)']];
  $('ds-resumen').hidden = false;
  $('ds-resumen').innerHTML = trozos.map(function(t){ return '<div><dt>' + t[0] + '</dt><dd>' + (typeof t[1] === 'number' ? fmt(t[1]) : t[1]) + '</dd></div>'; }).join('');
  return ataquesTest;
}

async function alCargarArchivo(){
  var file = $('ds-file').files[0];
  if(!file){ mensaje('Selecciona un archivo CSV.'); return; }
  $('ds-file').disabled = true; $('ds-entrenar').disabled = true;
  estado.filas = null; estado.dlPromesa = null; estado.dlUsado = false;
  try{
    mensaje('Leyendo ' + file.name + '…');
    var lec = await leerCSV(file);
    estado.truncado = lec.filas.length > LIMITE;
    estado.filas = lec.filas.slice(0, LIMITE);
    estado.extras = lec.extras; estado.nombre = file.name;
    if(!estado.filas.length) throw Error('El archivo no tiene registros.');
    estado.grupo = asignarGrupos(estado.filas);
    mensaje('Preparando variables…'); await tick();
    estado.base = calcularBase(estado.filas, estado.grupo);
    dlVersion++;
    // Las métricas anteriores eran de otro conjunto de prueba: los tres modelos quedan pendientes hasta entrenarlos con este CSV.
    if(A.vaciar) A.vaciar();
    M.lof = { nombre: 'LOF' };
    M.dl = { nombre: 'Autoencoder' };
    M.iforest = { nombre: 'Isolation Forest' };
    try { sessionStorage.removeItem('dl-evaluacion'); } catch(e){ console.warn(e); }
    window.COMPARACION.refrescar();
    var ataquesTest = pintarResumen();
    var aviso = file.name + ' listo: ' + fmt(estado.filas.length) + ' accesos' + (estado.truncado ? ' (se usaron solo los primeros ' + fmt(LIMITE) + ')' : '') + '.';
    if(!lec.extras) aviso += ' Faltan las columnas ' + lec.faltan.join(', ') + ': LOF e Isolation Forest las tratarán como «sin cambios» y serán menos precisos.';
    if(!ataquesTest) aviso += ' La prueba no tiene tomas de cuenta: Recall y F1 saldrán en 0 %.';
    var totalAtaques = estado.filas.reduce(function(n, r){ return n + r.incident; }, 0);
    if(!totalAtaques) aviso = 'Atención: este CSV no tiene ninguna fila con Is Account Takeover = True en los ' + fmt(estado.filas.length) + ' registros leídos. Los modelos entrenan, pero no habrá ataques para medir ni para el simulador. Usa un CSV que incluya tomas de cuenta. ' + aviso;
    mensaje(aviso, !totalAtaques);
    pintarChips(); pintarProgreso();
    dlCargarDataset().catch(function(e){ console.warn('Deep Learning aún no recibió el dataset:', e.message); });
  }catch(e){
    estado.filas = null; $('ds-file').value = ''; $('ds-resumen').hidden = true;
    mensaje(e.message, true); pintarChips(); pintarProgreso();
  }finally{ $('ds-file').disabled = false; pintarChips(); document.dispatchEvent(new CustomEvent('dataset:cargado')); }
}
/* Sin ASN/IP no hay variables para LOF/IF, pero la partición y la huella siguen siendo válidas para Deep Learning. */
function calcularBaseMinima(){
  var f = estado.filas, idx = { fit: [], val: [], test: [] };
  f.forEach(function(r, i){
    var g = estado.grupo.get(r.user);
    if(g === 0 && !r.incident) idx.fit.push(i); else if(g === 1) idx.val.push(i); else if(g === 2) idx.test.push(i);
  });
  return { idx: idx, yVal: idx.val.map(function(i){ return f[i].incident; }), yTest: idx.test.map(function(i){ return f[i].incident; }),
           hash: huella(idx.test.map(function(i){ return [f[i].line, f[i].incident]; })) };
}

/* ---------- Entrenamiento de LOF ---------- */
async function entrenarLOF(){
  var b = estado.base, f = estado.filas, D = A.datos, rnd = crearRng(7);
  var IDX6 = [0, 1, 3, 4, 5, 6], PESOS = [1, 1, 3, 3, 3, 3], K = 50;
  var v6 = function(z){ return IDX6.map(function(c, k){ return z[c] * PESOS[k]; }); };
  estadoModelo('lof', 'Ajustando con accesos normales…', 'run', 0);
  await tick();
  var fit = mezclar(b.idx.fit.slice(), rnd), nFit = Math.min(2000, fit.length);
  if(nFit < 2) throw Error('Faltan accesos normales en las cuentas de entrenamiento.');
  var usados = fit.slice(0, nFit);
  var Xfit = usados.map(function(i){ return v6(b.Z[i]); });
  var lof = crearLOF(Xfit, K);
  async function puntuar(lista, etiqueta){
    var out = new Float64Array(lista.length);
    for(var i = 0; i < lista.length; i++){
      out[i] = lof.score(v6(b.Z[lista[i]]));
      if(i % 250 === 249){ estadoModelo('lof', etiqueta + ' ' + fmt(i + 1) + ' / ' + fmt(lista.length), 'run', i / lista.length); await tick(); }
    }
    return out;
  }
  var sVal = await puntuar(b.idx.val, 'Validación');
  var thr = b.idx.val.length ? percentil(sVal, 95) : 1;
  var sTest = await puntuar(b.idx.test, 'Prueba');
  var c = confusion(sTest, b.yTest, thr), cu = curvas(sTest, b.yTest);
  // Tabla de variantes de LOF (mismas definiciones que evaluar_final.py, calculadas con este CSV):
  // umbral = percentil 95 de validación; AP y AUC sobre la prueba.
  function metricasVariante(sv, st){
    var u = sv.length ? percentil(sv, 95) : 1, cc = confusion(st, b.yTest, u), rr = razones(cc), cv = curvas(st, b.yTest);
    return { ap: cv.ap, auc: cv.auc, recall: rr.recall, precision: rr.precision, f1: rr.f1, accuracy: rr.accuracy };
  }
  var sumaNov = function(i){ var z = b.Z[i]; return z[3] + z[4] + z[5] + z[6]; };
  var vBase = metricasVariante(b.idx.val.map(sumaNov), b.idx.test.map(sumaNov));
  estadoModelo('lof', 'Variante con 8 variables (k = 20)…', 'run', 0.9);
  await tick();
  var lof8 = crearLOF(usados.map(function(i){ return b.Z[i]; }), 20);
  var sv8 = b.idx.val.map(function(i){ return lof8.score(b.Z[i]); });
  await tick();
  var st8 = b.idx.test.map(function(i){ return lof8.score(b.Z[i]); });
  var rzM = razones(c);
  var variantes = [
    { nombre: 'Línea base', sub: 'Suma de novedades', m: vBase },
    { nombre: 'LOF con 8 variables', sub: 'k = 20', m: metricasVariante(sv8, st8) },
    { nombre: 'LOF mejorado', sub: 'Novedades ×3, k = 50', m: { ap: cu.ap, auc: cu.auc, recall: rzM.recall, precision: rzM.precision, f1: rzM.f1, accuracy: rzM.accuracy } }
  ];
  // Puntos del gráfico de vecinos (hora y nº de novedades), como exportar_para_html.py
  var pts = mezclar(usados.slice(), rnd).slice(0, 400).map(function(i){
    var x = b.X[i], ang = Math.atan2(x[0], x[1]), hora = ((ang * 24 / (2 * Math.PI)) % 24 + 24) % 24;
    return [Math.round(hora * 100) / 100, x[3] + x[4] + x[5] + x[6]];
  });
  D.scaler_mean = IDX6.map(function(j){ return b.mean[j]; });
  D.scaler_scale = IDX6.map(function(j){ return b.sd[j]; });
  D.features_sub = ['hora_sin', 'hora_cos', 'pais_nuevo', 'asn_nuevo', 'ip_nueva', 'dispositivo_nuevo'];
  D.pesos = PESOS; D.k = K; D.THR = thr; D.X_train_s = Xfit.map(function(r){ return r.map(function(v){ return Math.round(v * 1e4) / 1e4; }); });
  D.trainPts = pts; D.n_train_total = b.idx.fit.length;
  var demo = construirDemo();
  D.desdeCSV = true;
  // Histograma de puntajes (los valores muy altos se agrupan en el último intervalo para que se vea la zona útil)
  var tope = Math.max(percentil(sTest, 99), thr * 1.6), sTestRec = Array.prototype.map.call(sTest, function(v){ return Math.min(v, tope); });
  var hist = histograma(sTestRec, b.yTest);
  E.resultados.lof = { obj: lof, v6: v6, c: c, cu: cu, variantes: variantes, hist: hist, topeHist: tope, n: b.yTest.length, thr: thr, demo: { usuarios: demo.usuarios.length, ataques: demo.ataques.length } };
  M.lof = { nombre: 'LOF', tp: c.tp, fp: c.fp, fn: c.fn, tn: c.tn, hash_test: b.hash };
  if(typeof A.lofActualizar === 'function') A.lofActualizar();
  if(typeof A.reemplazarUsuarios === 'function' && demo.usuarios.length) A.reemplazarUsuarios(demo.usuarios, demo.ataques, demo.normales, demo.viajes, demo.totales);
  estadoModelo('lof', '', 'ok', null);
}

/* Usuarios y ataques reales del CSV para el selector de dueño y el simulador (igual que exportar_para_html.py). */
function construirDemo(){
  var f = estado.filas, b = estado.base, rnd = crearRng(42);
  var round2 = function(v){ return Math.round(v * 100) / 100; };
  var disp = function(r){ return r.values[2] + ' (' + r.values[1].slice(0, 15) + ')'; };
  var atacados = new Set();
  f.forEach(function(r){ if(r.incident) atacados.add(r.user); });
  var vistos = new Set(), cand = [];
  f.forEach(function(r){
    if(atacados.has(r.user) || vistos.has(r.user) || !A.paisConocido(r.values[0])) return;
    vistos.add(r.user); cand.push(r);
  });
  var usuarios = mezclar(cand, rnd).slice(0, 200).map(function(r){
    return { id: r.user, pais: r.values[0], disp: disp(r), hora: round2(r.minute / 60) };
  });
  var primero = new Map(), paises = new Map();
  b.orden.forEach(function(i){
    var r = f[i]; if(r.incident) return;
    if(!primero.has(r.user)) primero.set(r.user, r);
    var m = paises.get(r.user) || new Map(); m.set(r.values[0], (m.get(r.values[0]) || 0) + 1); paises.set(r.user, m);
  });
  var hogar = function(u){
    var best = null, bc = -1;
    paises.get(u).forEach(function(c, p){ if(c > bc || (c === bc && p < best)){ best = p; bc = c; } });
    return best;
  };
  // Nivel 1 (como el script de Python): el país nuevo debe coincidir con el historial.
  // Nivel 2 (si no hay ninguno): se acepta cualquier toma de cuenta con hogar y país conocidos.
  function reunir(estricto){
    var lista = [];
    b.orden.forEach(function(i){
      var r = f[i]; if(!r.incident || !primero.has(r.user)) return;
      var home = hogar(r.user), pais = r.values[0];
      if(!A.paisConocido(home) || !A.paisConocido(pais)) return;
      var x = b.X[i], nuevoPais = pais !== home ? 1 : 0;
      if(estricto && x[3] !== nuevoPais) return;
      var p0 = primero.get(r.user);
      lista.push({ id: r.user, home: home, pais: pais, disp: disp(p0), hora: round2(r.minute / 60), hora_home: round2(p0.minute / 60),
                   pais_nuevo: nuevoPais, asn_nuevo: x[4], ip_nueva: x[5], dispositivo_nuevo: x[6] });
    });
    return lista;
  }
  var ataques = reunir(true);
  if(!ataques.length) ataques = reunir(false);
  mezclar(ataques, rnd);
  // Accesos legítimos reales: "normales" (todo habitual) y "viajes" (la misma cuenta, sin fraude, desde otro país)
  var normales = [], viajes = [];
  b.orden.forEach(function(i){
    var r = f[i]; if(r.incident || !primero.has(r.user) || r === primero.get(r.user)) return;
    var home = hogar(r.user), pais = r.values[0];
    if(!A.paisConocido(home) || !A.paisConocido(pais)) return;
    var x = b.X[i], p0 = primero.get(r.user);
    var it = { id: r.user, home: home, pais: pais, disp: disp(p0), hora: round2(r.minute / 60), hora_home: round2(p0.minute / 60),
               pais_nuevo: pais !== home ? 1 : 0, asn_nuevo: x[4], ip_nueva: x[5], dispositivo_nuevo: x[6] };
    if(pais !== home) viajes.push(it); else if(!x[4] && !x[5] && !x[6]) normales.push(it);
  });
  mezclar(normales, rnd); mezclar(viajes, rnd);
  return { usuarios: usuarios, ataques: ataques, normales: normales.slice(0, 300), viajes: viajes.slice(0, 300),
           totales: { normal: normales.length, viaje: viajes.length, fraude: ataques.length } };
}

/* ---------- Entrenamiento de Isolation Forest ---------- */
async function entrenarIF(){
  var b = estado.base, f = estado.filas, rnd = crearRng(42);
  var ARBOLES = [100, 200, 300], MUESTRAS = [128, 256, 512];
  estadoModelo('iforest', 'Preparando…', 'run', 0);
  await tick();
  var Zfit = b.idx.fit.map(function(i){ return b.Z[i]; });
  if(Zfit.length < 2) throw Error('Faltan accesos normales en las cuentas de entrenamiento.');
  var Zval = b.idx.val.map(function(i){ return b.Z[i]; });
  var tabla = [], mejor = null, hechos = 0, total = ARBOLES.length * MUESTRAS.length;
  for(var a = 0; a < ARBOLES.length; a++){
    for(var m = 0; m < MUESTRAS.length; m++){
      estadoModelo('iforest', 'Configuración ' + (hechos + 1) + ' de ' + total + ' (' + ARBOLES[a] + ' árboles, ' + MUESTRAS[m] + ' muestras)', 'run', hechos / total);
      await tick();
      var bosque = crearBosque(Zfit, ARBOLES[a], MUESTRAS[m], rnd);
      var sv = Zval.map(function(z){ return puntuarIF(bosque, z); });
      var umbral = sv.length ? percentil(sv, 95) : 0.5;
      var cv = confusion(sv, b.yVal, umbral), rz = razones(cv), cu = curvas(sv, b.yVal);
      var fila = { arboles: ARBOLES[a], max_samples: MUESTRAS[m], umbral: umbral, AP: cu.ap, AUC: cu.auc,
                   Precision: rz.precision, Recall: rz.recall, F1: rz.f1 };
      tabla.push(fila);
      if(!mejor || fila.AP > mejor.fila.AP) mejor = { fila: fila, bosque: bosque };
      hechos++;
    }
  }
  tabla.sort(function(x, y){ return y.AP - x.AP; });
  var cfg = Object.assign({}, mejor.fila), bosqueFinal = mejor.bosque;
  estadoModelo('iforest', 'Evaluando en prueba…', 'run', 0.95);
  await tick();
  var sTest = b.idx.test.map(function(i){ return puntuarIF(bosqueFinal, b.Z[i]); });
  var c = confusion(sTest, b.yTest, cfg.umbral), rz = razones(c), cu = curvas(sTest, b.yTest);
  var ejemplos = [];
  [['Normal sin alerta', 0, false], ['Ataque detectado', 1, true], ['Falsa alerta', 0, true], ['Ataque omitido', 1, false]].forEach(function(e){
    for(var i = 0; i < sTest.length; i++){
      if(b.yTest[i] === e[1] && (sTest[i] >= cfg.umbral) === e[2]){
        var z = Array.from(b.Z[b.idx.test[i]]);
        ejemplos.push({ nombre: e[0], x: z, real: e[1], score: puntuarIF(bosqueFinal, z) }); break;
      }
    }
  });
  var ataques = b.yTest.reduce(function(s, v){ return s + v; }, 0);
  var modelo = { metricas: { accuracy: rz.accuracy, precision: rz.precision, recall: rz.recall, f1: rz.f1, auc: cu.auc, ap: cu.ap,
                             tn: c.tn, fp: c.fp, fn: c.fn, tp: c.tp },
                 configuracion: cfg, umbral: cfg.umbral, n_test: b.yTest.length, ataques: ataques, hash_test: b.hash,
                 media: b.mean, escala: b.sd, normalizador: bosqueFinal.normalizador, arboles: bosqueFinal.arboles, ejemplos: ejemplos };
  var detalles = { hash_test: b.hash, configuracion: cfg, validacion: tabla, roc: cu.roc, pr: cu.pr, hist: histograma(sTest, b.yTest) };
  E.resultados.iforest = { modelo: modelo, detalles: detalles, bosque: bosqueFinal };
  M.iforest = { nombre: 'Isolation Forest', tp: c.tp, fp: c.fp, fn: c.fn, tn: c.tn, hash_test: b.hash };
  if(window.IF_API) window.IF_API.cargar(modelo, detalles);
  estadoModelo('iforest', '', 'ok', null);
}

/* ---------- Deep Learning (pestaña en iframe) ---------- */
var dlVersion = 0, referenciaDL = M.dl;
var dlEspera = null, dlListoRes = [];
function dlFrame(){ return document.querySelector('#tab-dl .dl-frame'); }
function dlEnviar(msg){
  var fr = dlFrame();
  if(!fr || !fr.contentWindow) throw Error('La pestaña de Deep Learning todavía no cargó.');
  fr.contentWindow.postMessage(msg, ORI);
}
function dlEsperar(tipos){ return new Promise(function(res, rej){ dlEspera = { tipos: tipos, res: res, rej: rej }; }); }
function dlListo(){
  if(estado.dlListo) return Promise.resolve();
  return new Promise(function(res, rej){
    var t = setTimeout(function(){ rej(Error('La pestaña de Deep Learning no respondió. Abre la página con un servidor (Live Server o python -m http.server).')); }, 15000);
    dlListoRes.push(function(){ clearTimeout(t); res(); });
  });
}
function dlCargarDataset(){
  if(estado.dlPromesa) return estado.dlPromesa;
  estado.dlPromesa = (async function(){
    await dlListo();
    var espera = dlEsperar(['dl-dataset-ok']);
    dlEnviar({ tipo: 'dl-dataset', version: dlVersion, nombre: estado.nombre, truncado: estado.truncado, hash: estado.base.hash,
               filas: estado.filas.map(function(r){ return { user: r.user, date: r.date, values: r.values, minute: r.minute, failed: r.failed, incident: r.incident, line: r.line }; }),
               grupos: Array.from(estado.grupo.entries()) });
    await espera;
  })();
  estado.dlPromesa.catch(function(){ estado.dlPromesa = null; });
  return estado.dlPromesa;
}
async function entrenarDL(epocas){
  estadoModelo('dl', 'Preparando el autoencoder…', 'run', 0);
  // Cada entrenamiento parte de pesos nuevos: si el dataset ya se usó, se vuelve a enviar.
  if(estado.dlUsado) estado.dlPromesa = null;
  await dlCargarDataset();
  estado.dlUsado = true;
  var fin = dlEsperar(['dl-fin']);
  dlEnviar({ tipo: 'dl-entrenar', epocas: epocas });
  var res = await fin;
  estadoModelo('dl', '', 'ok', null);
  if(A.render) A.render();
}
// Pide al iframe el puntaje de Deep Learning de cada fila (null si no está entrenado con este CSV).
var dlPend = {}, dlPid = 0;
function dlPuntajes(){
  return new Promise(function(res){
    var id = ++dlPid, t = setTimeout(function(){ delete dlPend[id]; res(null); }, 30000);
    dlPend[id] = function(m){ clearTimeout(t); delete dlPend[id]; res(m); };
    dlEnviar({ tipo: 'dl-puntuar', id: id, hash: estado.base.hash,
      filas: estado.filas.map(function(r){ return { user: r.user, date: r.date, values: r.values, minute: r.minute, failed: r.failed, line: r.line }; }) });
  });
}
window.addEventListener('message', function(e){
  var fr = dlFrame();
  if(!fr || e.source !== fr.contentWindow) return;
  if(ORI !== '*' && e.origin !== ORI) return;
  var m = e.data;
  if(!m || typeof m !== 'object' || typeof m.tipo !== 'string') return;
  switch(m.tipo){
    case 'dl-listo':
      estado.dlListo = true; estado.dlPromesa = null; estado.dlUsado = false;
      dlListoRes.splice(0).forEach(function(f){ f(); });
      if(estado.filas) dlCargarDataset().catch(function(){});
      break;
    case 'dl-progreso':
      estadoModelo('dl', String(m.texto || 'Entrenando…'), 'run', typeof m.valor === 'number' ? m.valor : undefined);
      break;
    case 'dl-metricas':
      if(m.version !== dlVersion || !estado.filas || m.hash_test !== estado.base.hash) return;
      estado.dlUsado = true;
      M.dl = { nombre: 'Autoencoder', tp: m.tp, fp: m.fp, fn: m.fn, tn: m.tn, hash_test: m.hash_test };
      estadoModelo('dl', '', 'ok', null);
      try { sessionStorage.setItem('dl-evaluacion', JSON.stringify(M.dl)); } catch(e){ console.warn(e); }
      window.COMPARACION.refrescar(['dl']);
      // Si cambia el modelo o su umbral fuera del botón principal, la tabla se recalcula.
      if(!estado.ocupado) document.dispatchEvent(new CustomEvent('dataset:entrenado'));
      if(A.render) A.render();
      break;
    case 'dl-puntajes':
      if(dlPend[m.id]) dlPend[m.id](m);
      break;
    case 'ir-inicio': {
      var tab = document.querySelector('.tab[data-tab="principal"]'); if(tab) tab.click();
      var ds = $('card-dataset'); if(ds) ds.scrollIntoView({ behavior: 'smooth', block: 'start' });
      break;
    }
    case 'dl-error':
      if(dlEspera){ var w = dlEspera; dlEspera = null; w.rej(Error(m.texto || 'Error en el autoencoder')); }
      break;
    default:
      if(dlEspera && dlEspera.tipos.indexOf(m.tipo) >= 0){ var w2 = dlEspera; dlEspera = null; w2.res(m); }
  }
});

/* ---------- Veredicto por fila (tabla «Datos del data set») ----------
   Puntúa TODAS las filas del CSV con los modelos ya entrenados y con sus mismos umbrales.
   LOF solo depende de la hora y de las 4 novedades, así que se cachea por combinación. */
E.estado = estado;
E.puntuarFilas = async function(progreso){
  var b = estado.base, f = estado.filas, r = E.resultados, n = f ? f.length : 0, out = { lof: null, iforest: null, dl: null, umbralLof: null, umbralIf: null, umbralDl: null, cancelado: false };
  if(!b || !n) return out;
  var t0 = Date.now(), i;
  var avisar = async function(txt, v){ if(Date.now() - t0 > 40){ if(progreso) progreso(txt, v); await tick(); t0 = Date.now(); } return estado.base !== b; };
  if(estado.dlUsado){
    if(progreso) progreso('Autoencoder', 0);
    var d = await dlPuntajes();
    if(estado.base !== b){ out.cancelado = true; return out; }
    if(d && d.scores){ out.dl = d.scores; out.umbralDl = d.umbral; }
  }
  if(r.lof && r.lof.obj){
    var sl = new Float64Array(n), cache = new Map();
    for(i = 0; i < n; i++){
      var x = b.X[i], key = f[i].minute + ':' + x[3] + x[4] + x[5] + x[6], s = cache.get(key);
      if(s === undefined){ s = r.lof.obj.score(r.lof.v6(b.Z[i])); cache.set(key, s); }
      sl[i] = s;
      if(await avisar('LOF', i / n / 2)){ out.cancelado = true; return out; }
    }
    out.lof = sl; out.umbralLof = r.lof.thr;
  }
  if(r.iforest && r.iforest.bosque){
    var si = new Float64Array(n);
    for(i = 0; i < n; i++){
      si[i] = puntuarIF(r.iforest.bosque, b.Z[i]);
      if(await avisar('Isolation Forest', 0.5 + i / n / 2)){ out.cancelado = true; return out; }
    }
    out.iforest = si; out.umbralIf = r.iforest.modelo.umbral;
  }
  return out;
};

/* ---------- Botón principal ---------- */
async function entrenar(){
  if(estado.ocupado || !estado.filas) return;
  var lista = ORDEN.filter(activo);
  if(!lista.length) return;
  estado.ocupado = true; $('ds-file').disabled = true; pintarChips(); pintarProgreso();
  mensaje('Entrenando…');
  var hechos = [], fallos = [];
  async function paso(m, fn){
    try{ await fn(); hechos.push(m); }
    catch(err){ console.error(m, err); fallos.push(NOMBRES[m] + ': ' + err.message); estadoModelo(m, 'Error: ' + err.message, 'err', null); }
  }
  if(lista.indexOf('lof') >= 0) await paso('lof', entrenarLOF);
  if(lista.indexOf('iforest') >= 0) await paso('iforest', entrenarIF);
  if(lista.indexOf('dl') >= 0) await paso('dl', function(){ return entrenarDL(Number($('ds-epocas').value)); });
  estado.ocupado = false; $('ds-file').disabled = false; pintarChips();
  if(window.COMPARACION) window.COMPARACION.refrescar(hechos);
  if(hechos.length) document.dispatchEvent(new CustomEvent('dataset:entrenado'));
  mensaje(fallos.length ? 'Terminó con errores. ' + fallos.join(' · ') : 'Entrenamiento completo.', fallos.length > 0);
  if(hechos.length){ var t = $('comp-table'); if(t) t.closest('.card').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
}

$('ds-file').onchange = alCargarArchivo;
$('ds-entrenar').onclick = entrenar;
pintarChips(); pintarProgreso();
})();