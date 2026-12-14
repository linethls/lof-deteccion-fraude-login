"use strict";
const el = id => document.getElementById(id);
// Dentro de la página principal (iframe) el CSV llega desde Inicio y los resultados se publican en la comparación.
const embedded = window.parent !== window;
if (embedded && window.frameElement) {
  const syncTheme = () => {
    const theme = parent.getComputedStyle(parent.document.body);
    for (const key of ["--bg","--card","--tx","--mu","--bd","--pri","--ok","--wa","--bad","--soft"]) {
      const value = theme.getPropertyValue(key);
      if (value) document.documentElement.style.setProperty(key,value);
    }
  };
  syncTheme();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change",syncTheme);
}

const parentOrigin = location.origin === "null" ? "*" : location.origin;
const avisar = (tipo, datos = {}) => { if (embedded) parent.postMessage({ tipo, ...datos }, parentOrigin); };
let ultimaMetrica = null;
const fmt = (n,d=4) => n.toLocaleString("es-MX",{minimumFractionDigits:d,maximumFractionDigits:d});
// Lee un color del tema (claro/oscuro) para los gráficos dibujados en canvas
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const labels = ["Rareza del país","Rareza del navegador","Rareza del dispositivo","País nuevo para la cuenta","Navegador nuevo para la cuenta","Dispositivo nuevo para la cuenta","Cuenta con historial","Hora (seno escalado)","Hora (coseno escalado)","Intento fallido"];
function forward(x, model=DATA){
  const layers=[x];
  model.weights.forEach((w,i)=>{
    const z=model.bias[i].map((b,j)=>x.reduce((s,a,k)=>s+a*w[k][j],b));
    x=z.map(v=>i===3?1/(1+Math.exp(-v)):Math.tanh(v));
    layers.push(x);
  });
  return layers;
}
function error(x,out){return x.reduce((s,v,i)=>s+(v-out[i])**2,0)/x.length}
const DATA={loss:[]};
let records=[], rankings=[];
let thresholds=[], candidates=[],current=0;
let manualAccess, active, epochLayers=[];
function readManual(){
  const country=el("country").value.trim().toUpperCase();
  const typed=el("browser").value.trim();
  const browser=Object.keys(DATA.frequencies[1]).find(v=>v.toLowerCase()===typed.toLowerCase()) || typed;
  const values=[country,browser,el("device").value];
  const n=DATA.counts[1];
  const rarity=values.map((v,i)=>{
    const freq=DATA.frequencies[i];
    const count=Object.hasOwn(freq,v)?freq[v]:0;
    return Math.log((n+1)/(count+1))/Math.log(n+1);
  });
  const history=Number(el("history").value);
  const novelty=["newCountry","newBrowser","newDevice"].map(id=>history*Number(el(id).checked));
  const [hour,minute]=el("hour").value.split(":").map(Number);
  const phi=(hour+minute/60)*Math.PI/12;
  const x=[...rarity,...novelty,history,(1+Math.sin(phi))/2,(1+Math.cos(phi))/2,Number(el("failed").value)];
  const layers=forward(x);
  return {row:[null,el("hour").value,...values,null,x],layers,score:error(x,layers[4])};
}
function bars(id,x,out){
  el(id).innerHTML='<p class="key"><i></i> Entrada <i></i> Reconstrucción <small>Escala de 0 a 1</small></p>'+
    labels.map((label,i)=>'<div class="pair"><span>'+label+'</span><div><b style="width:'+100*x[i]+'%"></b><b style="width:'+100*out[i]+'%"></b></div><small>'+fmt(x[i],2)+' / '+fmt(out[i],2)+'</small></div>').join("");
}
function inspectEpoch(){
  const i=Number(el("epoch").value)-1,x=active.row[6],out=epochLayers[i][4];
  el("epochLabel").textContent=(i+1)+" de "+DATA.epochs.length;
  el("epochScore").textContent="Error de este acceso: "+fmt(error(x,out),5)+" · Promedio de entrenamiento: "+fmt(DATA.loss[i][0],5);
  el("trainingContext").textContent=el("context").textContent;
  curve();
}
function percentile(values,p){
  const i=(values.length-1)*p/100,frac=i-Math.floor(i);
  return values[Math.floor(i)]*(1-frac)+values[Math.ceil(i)]*frac;
}
function refresh(){
  thresholds=DATA.calibration.map(a=>percentile(a,+el("pct").value));
  el("pval").textContent=el("pct").value;
  candidates=records.filter(({row,score})=>{
    switch(el("filter").value){
      case "alert":return score>thresholds[0];
      case "ordinary":return score<=thresholds[0];
      case "attack":return !!row[5];
      default:return true;
    }
  });
  if(!candidates.length){
    el("filter").value="all";candidates=records;
    el("filterNotice").textContent="Ningún acceso coincide con ese filtro. Se muestran todos.";
  }else el("filterNotice").textContent="";
  const sel=el("record");
  sel.replaceChildren(...candidates.map(({row},i)=>new Option("#"+row[0]+" · "+row[1].slice(0,10),String(i))));
  current=Math.max(0,candidates.findIndex(r=>r.row[0]===Number(sel.dataset.selected)));
  if(candidates.length){sel.value=String(current);showRecord()}
  evaluate();
}
function canvas(id){
  const c=el(id),w=c.clientWidth,h=c.clientHeight;
  if(!w||!h)return null;
  const d=window.devicePixelRatio||1;
  c.width=w*d;c.height=h*d;
  const ctx=c.getContext("2d");ctx.scale(d,d);
  return {ctx,w,h};
}
// Animación: la señal recorre la red capa por capa (codifica, resume y decodifica).
const net={layers:null,t0:0,pausedAt:null,running:false};
const STEP=1100,HOLD=1400,CYCLE=4*STEP+2*HOLD; // ms
const PHASES=["Codificando: 10 señales → 8 neuronas","Codificando: 8 neuronas → 3 valores","Código latente: el acceso resumido en 3 números",
  "Decodificando: 3 valores → 8 neuronas","Decodificando: 8 neuronas → 10 señales","Reconstrucción: el anillo rojo marca lo que más falló"];
const stillNet=matchMedia("(prefers-reduced-motion: reduce)");
function network(layers){
  if(net.layers!==layers){net.layers=layers;net.t0=performance.now();if(net.pausedAt!==null)net.pausedAt=net.t0+CYCLE-1}
  if(stillNet.matches&&net.pausedAt===null){net.pausedAt=net.t0+CYCLE-1;el("netPlay").textContent="Reproducir animación"}
  drawNetwork(net.pausedAt??performance.now());
  if(!net.running){net.running=true;requestAnimationFrame(tickNetwork)}
}
function tickNetwork(now){
  if(net.pausedAt===null)drawNetwork(now);
  requestAnimationFrame(tickNetwork);
}
function drawNetwork(now){
  const c=el("network"),w=c.clientWidth,h=c.clientHeight,layers=net.layers;
  if(!w||!h||!layers)return;
  const d=window.devicePixelRatio||1;
  if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d)}
  const ctx=c.getContext("2d");ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
  // Línea de tiempo: dos pasos de codificación, pausa, dos de decodificación, pausa.
  const t=Math.max(0,now-net.t0)%CYCLE;
  let edge=-1,p=0,reached,phase;
  if(t<2*STEP){edge=Math.floor(t/STEP);p=(t%STEP)/STEP;reached=edge;phase=edge}
  else if(t<2*STEP+HOLD){reached=2;phase=2}
  else if(t<4*STEP+HOLD){const u=t-2*STEP-HOLD;edge=2+Math.floor(u/STEP);p=(u%STEP)/STEP;reached=edge;phase=edge+1}
  else{reached=4;phase=5}
  if(el("netPhase").textContent!==PHASES[phase])el("netPhase").textContent=PHASES[phase];
  const points=layers.map((layer,i)=>layer.map((v,j)=>[14+i*(w-28)/4,h/2+(j-(layer.length-1)/2)*(h-34)/10]));
  points.slice(0,-1).forEach((layer,i)=>{
    // Cuánto aporta cada conexión para este acceso: activación × peso.
    const flow=layer.map((_,j)=>points[i+1].map((_,k)=>Math.abs(layers[i][j]*DATA.weights[i][j][k])));
    const max=Math.max(...flow.flat())||1;
    layer.forEach(([x,y],j)=>points[i+1].forEach(([xx,yy],k)=>{
      const s=flow[j][k]/max;
      ctx.strokeStyle="rgba(155,234,193,"+(.05+(i<reached?.22*s:0))+")";ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);ctx.stroke();
      if(i!==edge||s<.05)return;
      const color=layers[i][j]*DATA.weights[i][j][k]<0?"228,172,129":"130,232,188";
      const at=q=>[x+(xx-x)*q,y+(yy-y)*q],[ax,ay]=at(Math.max(0,p-.18)),[bx,by]=at(p);
      ctx.strokeStyle="rgba("+color+","+(.2+.8*s)+")";ctx.lineWidth=1+1.5*s;
      ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();
      ctx.fillStyle="rgb("+color+")";ctx.beginPath();ctx.arc(bx,by,1+1.6*s,0,2*Math.PI);ctx.fill();
    }));
  });
  const beat=(Math.sin(now/260)+1)/2;
  points.forEach((layer,i)=>layer.forEach(([x,y],j)=>{
    const v=layers[i][j],on=i<=reached,r=(i===2?8:4.5)+(on&&i===reached?1.8*beat:0);
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fillStyle=on?(v<0?"#e4ac81":"#82e8bc"):"#2b3b55";
    ctx.globalAlpha=on?.4+.6*Math.min(1,Math.abs(v)):1;
    ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=on?(i===2?18:8)*Math.min(1,Math.abs(v)):0;
    ctx.fill();ctx.globalAlpha=1;ctx.shadowBlur=0;
    if(i===4&&reached===4){
      const e=Math.min(1,(layers[0][j]-v)**2*4);
      if(e>.08){ctx.strokeStyle="rgba(248,113,113,"+(.35+.65*e)+")";ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,r+3+beat,0,2*Math.PI);ctx.stroke()}
    }
  }));
}
el("netPlay").onclick=()=>{
  const now=performance.now();
  if(net.pausedAt===null){net.pausedAt=now;el("netPlay").textContent="Reproducir animación"}
  else{net.t0=now;net.pausedAt=null;el("netPlay").textContent="Pausar animación"}
};
function showRecord(){
  current=Number(el("record").value);
  const chosen=el("source").value==="manual"?manualAccess:candidates[current];
  if(active!==chosen){
    active=chosen;
    epochLayers=DATA.epochs.map(model=>forward(active.row[6],model));
  }
  const {row,layers,score}=active,alarm=score>thresholds[0];
  if(row[0]!==null)el("record").dataset.selected=String(row[0]);
  el("verdict").textContent=alarm?"Acceso con alerta":"Acceso sin alerta";
  el("verdict").className=alarm?"alert":"ordinary";
  el("score").textContent=fmt(score,5);
  el("why").textContent="El error "+(alarm?"supera el umbral de ":"queda en o por debajo del umbral de ")+fmt(thresholds[0],5)+".";
  el("truth").textContent=row[0]===null?"Simulación manual · El resultado expresa rareza del acceso.":"Etiqueta RBA · "+(row[5]?"Toma de cuenta":"Sin toma de cuenta registrada");
  el("context").textContent=[row[0]===null?"Tu acceso":"Acceso #"+row[0],row[1],row[2],row[3],row[4],row[6][9]?"Intento fallido":"Inicio exitoso"].join("  ·  ");
  el("latent").textContent="Código latente   [ "+layers[2].map(v=>fmt(v,3)).join("   ")+ " ]";
  network(layers);
  inspectModels();
  inspectEpoch();
  const signals=row[6].map((v,j)=>({j,v,out:layers[4][j],e:(v-layers[4][j])**2})).sort((a,b)=>b.e-a.e);
  el("driver").textContent="Mayor diferencia: "+labels[signals[0].j]+".";
  el("eventStage").textContent=(row[0]===null?"Hora simulada: ":"Fecha y hora del registro: ")+row[1]+". Resultado del intento: "+(row[6][9]?"fallido":"exitoso")+".";
  el("modelStage").textContent="La mayor diferencia aparece en «"+labels[signals[0].j]+"». Al promediar las diez diferencias al cuadrado, el error es "+fmt(score,5)+". El umbral es "+fmt(thresholds[0],5)+". "+(alarm?"El error lo supera y activa una alerta para revisión.":"El error queda dentro del límite y el acceso pasa sin alerta.");
  el("labelStage").textContent=row[0]===null?"Este ejemplo manual carece de etiqueta. Para comprobar un caso conocido, elige un registro del dataset.":
    (row[5]?(alarm?"Incidente detectado: el dataset marca toma de cuenta y la red emitió una alerta.":"Incidente pasado por alto: el dataset marca toma de cuenta y la red dejó pasar el acceso."):
    (alarm?"Falsa alarma según la etiqueta: la red emitió una alerta para un acceso sin toma de cuenta registrada.":"El acceso pasó sin alerta y el dataset lo registra sin toma de cuenta."));
  drawMap();
  el("leading").textContent="La mayor diferencia corresponde a «"+labels[signals[0].j]+"». Las diez diferencias al cuadrado se promedian para obtener el error del acceso.";
  el("signals").innerHTML=signals.map(s=>'<tr><td>'+labels[s.j]+'</td><td>'+fmt(s.v,3)+'</td><td>'+fmt(s.out,3)+'</td><td><span class="bar" style="width:'+60*s.e/signals[0].e+'px"></span>'+fmt(s.e,5)+'</td></tr>').join("");
}
function openDetectedIncident(){
  const incidents=records.filter(r=>r.row[5]);
  const detected=incidents.find(r=>r.score>thresholds[0]);
  if(detected){
    el("source").value="dataset";el("manual").hidden=true;el("examples").hidden=false;
    el("filter").value="attack";el("record").dataset.selected=String(detected.row[0]);refresh();
    el("incidentTitle").textContent="Toma de cuenta detectada · Acceso #"+detected.row[0];
    el("incidentHint").textContent=detected.row[1]+" · "+(detected.row[6][9]?"Intento fallido":"Inicio exitoso")+
      ". El autoencoder emitió una alerta: error "+fmt(detected.score,5)+", umbral "+fmt(thresholds[0],5)+". El dataset identifica este acceso como toma de cuenta.";
  }else{
    el("incidentTitle").textContent=incidents.length?"Ningún incidente detectado":"Prueba sin incidentes etiquetados";
    el("incidentHint").textContent=incidents.length?"Hay "+incidents.length+" registros de toma de cuenta en la prueba. Ninguno superó el umbral del autoencoder ("+fmt(thresholds[0],5)+").":
      "Los "+fmt(records.length,0)+" accesos de prueba tienen etiqueta de acceso sin toma de cuenta.";
  }
  el("incidentDialog").showModal();
}
function confusionTable(name,rows){
  const labels=[["Normal sin alerta","Falsa alerta"],["Ataque omitido","Ataque detectado"]];
  const cell=(value,i,j)=>{
    const color=i===j?"ok":i?"bad":"wa";
    return '<td style="--resultado:var(--'+color+')">'+fmt(value,0)+'<small>'+labels[i][j]+'</small></td>';
  };
  return '<figure><figcaption>'+name+'</figcaption><table class="heatmap"><thead><tr><th>Etiqueta real</th><th>Sin alerta</th><th>Alerta</th></tr></thead><tbody>'+
    rows.map((row,i)=>'<tr><th scope="row">'+(i?'Toma de cuenta':'Sin marca')+'</th>'+row.map((value,j)=>cell(value,i,j)).join('')+'</tr>').join('')+'</tbody></table></figure>';
}
function scoreHistogram(name){
  const scores=records.map(r=>r.score), threshold=thresholds[0];
  const lo=scores.reduce((a,b)=>Math.min(a,b),threshold);
  const hi=scores.reduce((a,b)=>Math.max(a,b),threshold);
  const pad=Math.max((hi-lo)*.035,.0001), min=Math.max(0,lo-pad),max=hi+pad;
  const bins=30, step=(max-min)/bins, counts=[Array(bins).fill(0),Array(bins).fill(0)],totals=[0,0];
  scores.forEach((s,i)=>{
    const group=records[i].row[5]?1:0;
    counts[group][Math.min(bins-1,Math.max(0,Math.floor((s-min)/step)))]++;totals[group]++;
  });
  const pct=counts.map((group,i)=>group.map(n=>100*n/(totals[i]||1)));
  const ceiling=Math.max(5,5*Math.ceil(Math.max(...pct.flat())/5));
  const left=48,top=26,width=360,height=172,bottom=top+height,barWidth=width/bins;
  const parts=['<svg viewBox="0 0 430 250" role="img" aria-label="Distribución de puntajes de '+name+'"><text x="6" y="15">% del grupo</text>'];
  for(let i=0;i<=4;i++){
    const y=bottom-i*height/4;
    parts.push('<line class="grid" x1="'+left+'" y1="'+y+'" x2="'+(left+width)+'" y2="'+y+'"/><text x="43" y="'+(y+4)+'" text-anchor="end">'+fmt(ceiling*i/4,1)+'</text>');
    parts.push('<text x="'+(left+i*width/4)+'" y="218" text-anchor="middle">'+fmt(min+i*(max-min)/4,3)+'</text>');
  }
  pct.forEach((group,i)=>group.forEach((v,j)=>{
    if(!v)return;
    const h=height*v/ceiling;
    parts.push('<rect class="'+(i?'h1':'h0')+'" x="'+(left+j*barWidth)+'" y="'+(bottom-h)+'" width="'+barWidth+'" height="'+h+'" opacity=".8"><title>'+
      (i?'Toma de cuenta':'Sin marca')+' · '+fmt(min+j*step,4)+' a '+fmt(min+(j+1)*step,4)+' · '+counts[i][j]+' accesos ('+fmt(v,1)+' %)</title></rect>');
  }));
  const x=left+(threshold-min)*width/(max-min);
  parts.push('<line class="th" x1="'+x+'" x2="'+x+'" y1="'+top+'" y2="'+bottom+'"/><text x="228" y="241" text-anchor="middle">Puntaje de anomalía</text></svg>');
  return '<figure><figcaption>'+name+'</figcaption>'+parts.join('')+'<small>Umbral '+fmt(threshold,4)+' · Sin marca: '+fmt(totals[0],0)+' · Tomas de cuenta: '+fmt(totals[1],0)+'</small></figure>';
}
function evaluate(){
  el("evaluationIntro").textContent="Sobre "+fmt(records.length,0)+" accesos de prueba, "+records.filter(r=>r.row[5]).length+" tienen una toma de cuenta registrada. Percentil de calibración actual: "+el("pct").value+".";
  const rate=(a,b)=>b?fmt(100*a/b,1)+" %":"Sin casos";
  let vp=0,fp=0,fn=0,vn=0;
  for(const {score,row} of records){
    const pred=score>thresholds[0];
    if(row[5]){if(pred)vp++;else fn++}else{if(pred)fp++;else vn++}
  }
  el("metrics").innerHTML="<tr>"+["Autoencoder",fmt(thresholds[0],4),vp+fp,rate(vp+fp,records.length),vp,fp,fn,vn,rate(vp,vp+fp),rate(vp,vp+fn),rate(2*vp,2*vp+fp+fn),rankings[0].ap===null?"Sin incidentes":fmt(rankings[0].ap,4)].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
  el("confusion").innerHTML=confusionTable("Autoencoder",[[vn,fp],[fn,vp]]);
  el("scoreHistograms").innerHTML=scoreHistogram("Autoencoder");
  ultimaMetrica={vp,fp,fn,vn};
  avisar("dl-metricas",{version:DATA.version,tp:vp,fp,fn,tn:vn,hash_test:DATA.hash_test||null});
  renderFeed();drawPR();
}
function curve(){
  if(!active || pendingDataset)return;
  const frame=canvas("curve");if(!frame)return;
  const series=DATA.loss.map((pair,i)=>[...pair,error(active.row[6],epochLayers[i][4])]);
  const {ctx,w,h}=frame, top=Math.max(...series.flat())*1.04;
  ctx.font="12px Inter, Segoe UI, sans-serif";ctx.fillStyle=css("--mu");
  for(let i=0;i<=4;i++){
    const y=16+(h-44)*i/4;
    ctx.fillText(fmt(top*(1-i/4),2),0,y+4);
    ctx.strokeStyle=css("--bd");ctx.beginPath();ctx.moveTo(38,y);ctx.lineTo(w-6,y);ctx.stroke();
  }
  [css("--ok"),css("--wa"),css("--viol")].forEach((color,j)=>{
    ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=2;
    series.forEach((pair,i)=>{
      const x=38+i*(w-48)/Math.max(1,DATA.loss.length-1),y=16+(1-pair[j]/top)*(h-44);
      if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    });ctx.stroke();
  });
  ctx.fillText("Época 1",38,h-5);ctx.fillText(String(series.length),w-24,h-5);
  const selected=Number(el("epoch").value)-1;
  ctx.fillStyle=css("--viol");ctx.beginPath();
  ctx.arc(38+selected*(w-48)/Math.max(1,series.length-1),16+(1-series[selected][2]/top)*(h-44),4,0,2*Math.PI);ctx.fill();
}
el("lossText").textContent="Verde · promedio del entrenamiento. Ocre · promedio de calibración.";

bindDataset();
el("filter").onchange=refresh;el("pct").oninput=refresh;
el("lossText").textContent+=" Violeta · error del acceso seleccionado; el punto indica la época elegida.";

el("manual").oninput=()=>{
  el("novelty").disabled=el("history").value==="0";
  el("browser").setCustomValidity(el("browser").value.trim()?"":"Escribe un navegador.");
  el("formStatus").textContent="Cambios pendientes de analizar.";
};
el("manual").onsubmit=event=>{
  event.preventDefault();
  manualAccess=readManual();showRecord();
  el("formStatus").textContent="Análisis actualizado.";
  el("editor").hidden=true;
  el("verdict").scrollIntoView({block:"center"});
};
el("source").onchange=()=>{
  const manual=el("source").value==="manual";
  el("manual").hidden=!manual;el("examples").hidden=manual;showRecord();
};
el("epoch").oninput=inspectEpoch;
el("k").onchange=drawMap;
el("scatter").onclick=choosePoint;
el("editCase").onclick=()=>{
  el("editor").hidden=false;
  el("source").value="manual";el("source").onchange();el("country").focus();
};
el("familiar").onclick=()=>usePreset(false);
el("changed").onclick=()=>usePreset(true);
el("chooseTest").onclick=()=>{
  el("editor").hidden=false;el("source").value="dataset";
  el("source").onchange();el("record").focus();
};
el("unit").oninput=inspectModels;
async function entrenarAhora(){
  const ok=await continueTraining(pendingDataset);
  if(ok && pendingDataset && DATA.rows===pendingDataset.rows){
    pendingDataset=null;el("fit").textContent="Continuar entrenamiento";
    updateAccess();showRecord();curve();drawPR();renderFeed();
  }
  return ok;
}
// Lo llama la página principal (Inicio) para obtener el veredicto del autoencoder en el acceso simulado.
window.puntuarAcceso=function(a){
  if(!DATA.weights||!DATA.frequencies||!DATA.counts||!thresholds.length)return null;
  const dev=String(a.disp).split(" (")[0],bro=String(a.disp).slice(dev.length+2,-1);
  const nuevo="\u0000nuevo",browser=a.dispNuevo?nuevo:(Object.keys(DATA.frequencies[1]).find(k=>k.startsWith(bro))||bro);
  const values=[a.pais,browser,a.dispNuevo?nuevo:dev],n=DATA.counts[1];
  const rarity=values.map((v,i)=>{const f=DATA.frequencies[i],c=Object.hasOwn(f,v)?f[v]:0;return Math.log((n+1)/(c+1))/Math.log(n+1)});
  const nov=[a.paisNuevo?1:0,a.dispNuevo?1:0,a.dispNuevo?1:0],phi=a.hora*Math.PI/12;
  const x=[...rarity,...nov,1,(1+Math.sin(phi))/2,(1+Math.cos(phi))/2,0];
  // Si es un registro real del CSV, se usan sus mismas variables (igual puntaje que en la tabla).
  const real=a.fila&&vectores.get(a.fila.line),v=real||x;
  if(a.mostrar){try{mostrarDeInicio({...a,fila:real?a.fila:null,navegador:browser===nuevo?"Navegador nuevo":browser,equipo:dev},v)}catch(err){console.error(err)}}
  const out=forward(v)[4];
  // "senales": lo que entró y lo que la red reconstruyó, para explicar el veredicto con las reglas del autoencoder.
  return {score:error(v,out),umbral:thresholds[0],senales:labels.map((nombre,i)=>({nombre,entrada:v[i],salida:out[i],err:(v[i]-out[i])**2}))};
};
// Puntúa TODAS las filas del CSV para la tabla de Inicio, con las mismas variables que usa la prueba.
const vectores=new Map();
let ultimoDeInicio="";
// Muestra en esta pestaña el dato elegido en Inicio (decisión, red, neuronas y reconstrucción).
function mostrarDeInicio(a,x){
  const f=a.fila,clave=JSON.stringify([a.fila&&a.fila.line,x,DATA.epochs.length]);
  if(clave===ultimoDeInicio||pendingDataset)return;
  ultimoDeInicio=clave;
  const layers=forward(x),score=error(x,layers[4]),hh=Math.floor(a.hora),mm=Math.round((a.hora-hh)*60);
  const row=[f?f.line:null,f?f.date.slice(0,19):String(hh).padStart(2,"0")+":"+String(mm).padStart(2,"0"),a.pais,f?f.values[1]:a.navegador,f?f.values[2]:a.equipo,f?f.incident:0,x];
  manualAccess={row,layers,score};el("source").value="manual";showRecord();
  el("context").textContent="Dato elegido en Inicio  ·  "+el("context").textContent;
}
function puntuarTodas(raw){
  const n=DATA.counts[1],history=new Map(),out=new Array(raw.length).fill(null);vectores.clear();
  for(const i of raw.map((r,i)=>i).sort((a,b)=>raw[a].date.localeCompare(raw[b].date))){
    const r=raw[i],seen=history.get(r.user),a=r.minute*Math.PI/720;
    const x=r.values.map((v,j)=>{const f=DATA.frequencies[j],c=Object.hasOwn(f,v)?f[v]:0;return Math.log((n+1)/(c+1))/Math.log(n+1)});
    x.push(...r.values.map((v,j)=>Number(!!seen&&!seen[j].has(v))),Number(!!seen),(1+Math.sin(a))/2,(1+Math.cos(a))/2,r.failed);
    const past=seen||[new Set(),new Set(),new Set()];r.values.forEach((v,j)=>past[j].add(v));history.set(r.user,past);
    out[i]=error(x,forward(x)[4]);vectores.set(r.line,x);
  }
  return out;
}
el("fit").onclick=entrenarAhora;
el("goInicio").onclick=()=>avisar("ir-inicio");
// Mensajes de la página principal: recibir el dataset de Inicio y entrenar a pedido.
window.addEventListener("message",async e=>{
  if(!embedded || e.source!==parent || (parentOrigin!=="*" && e.origin!==parentOrigin))return;
  const m=e.data;if(!m||typeof m!=="object")return;
  if(m.tipo==="dl-puntuar"){
    const listo=!pendingDataset&&thresholds.length&&DATA.weights&&DATA.hash_test===m.hash;
    avisar("dl-puntajes",{id:m.id,scores:listo?puntuarTodas(m.filas):null,umbral:listo?thresholds[0]:null});
  }else if(m.tipo==="dl-dataset"){
    try{
      const data=cargarCrudo(m.filas,m.nombre,m.truncado,new Map(m.grupos));
      data.version=m.version;
      if(m.hash && data.hash_test!==m.hash)throw Error("El conjunto de prueba del autoencoder no coincide con el de LOF e Isolation Forest.");
      avisar("dl-dataset-ok");
    }catch(err){pendingDataset=null;updateAccess();avisar("dl-error",{texto:err.message})}
  }else if(m.tipo==="dl-entrenar"){
    if(!pendingDataset){avisar("dl-error",{texto:"El autoencoder no tiene un dataset preparado."});return}
    el("extra").value=String(m.epocas);
    if(el("extra").value!==String(m.epocas))el("extra").value="3";
    const ok=await entrenarAhora();
    if(ok){
      const r=ultimaMetrica,p=v=>(100*v).toFixed(1).replace(".",",")+" %",rec=r.vp+r.fn?r.vp/(r.vp+r.fn):0,pre=r.vp+r.fp?r.vp/(r.vp+r.fp):0;
      avisar("dl-fin",{resumen:"Listo · detecta "+r.vp+" de "+(r.vp+r.fn)+" ataques · Recall "+p(rec)+" · F1 "+p(rec+pre?2*rec*pre/(rec+pre):0)});
    }
  }
});
el("play").onclick=playFeed;
el("rewind").onclick=()=>{stopFeed();feedPosition=1;renderFeed()};
el("download").onclick=downloadAlerts;
el("toTraining").onclick=()=>{
  el("aprendizaje").scrollIntoView({block:"start"});
};
el("record").onchange=showRecord;
el("showIncident").onclick=openDetectedIncident;
el("next").onclick=()=>{el("record").value=String((current+1)%candidates.length);showRecord()};
window.addEventListener("resize",()=>{drawLiveLoss();curve();drawPR();if(!el("detector").hidden){if(active)network(active.layers);drawMap();renderFeed()}});
if(embedded){el("pageText").textContent="El CSV se carga en Inicio. Aquí puedes seguir el entrenamiento del autoencoder y revisar sus resultados."}
updateAccess();
avisar("dl-listo");
// Ajusta la altura del iframe al contenido (lo recibe js/deep_learning.js en la página principal)
(function(){
  let last=0;
  function enviar(){
    const h=Math.ceil(document.documentElement.getBoundingClientRect().height);
    if(h&&h!==last){last=h;parent.postMessage({tipo:"dl-altura",alto:h},"*")}
  }
  new ResizeObserver(enviar).observe(document.documentElement);
  window.addEventListener("load",enviar);
})();