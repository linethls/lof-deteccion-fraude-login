"use strict";

let liveSeries=null;
let pendingDataset=null;
function drawLiveLoss(){
  const chart=canvas("liveLoss");if(!chart)return;
  const values=liveSeries||DATA.loss;
  const last=values.at(-1);
  el("lossNow").textContent=last?"Época "+values.length+" · error de entrenamiento "+fmt(last[0],5)+" · error de calibración "+fmt(last[1],5):"Esperando la primera época.";
  const {ctx,w,h}=chart,left=48,right=w-20,top=14,bottom=h-32;
  const max=Math.max(.001,...values.flat())*1.05;
  ctx.font="12px Inter, Segoe UI, sans-serif";
  for(let i=0;i<=4;i++){
    const y=top+(bottom-top)*i/4;ctx.fillStyle=css("--mu");
    ctx.fillText(fmt(max*(1-i/4),3),2,y+4);
    ctx.beginPath();ctx.strokeStyle=css("--bd");ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();
  }
  [css("--ok"),css("--wa")].forEach((color,j)=>{
    ctx.strokeStyle=ctx.fillStyle=color;ctx.lineWidth=2;ctx.beginPath();
    const coords=values.map((v,i)=>[left+(right-left)*i/Math.max(1,values.length-1),bottom-v[j]/max*(bottom-top)]);
    coords.forEach(([x,y],i)=>{if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});ctx.stroke();
    coords.forEach(([x,y])=>{ctx.beginPath();ctx.arc(x,y,2.3,0,Math.PI*2);ctx.fill()});
  });
  ctx.fillStyle=css("--mu");ctx.fillText("Época 1",left,h-7);if(values.length>1)ctx.fillText(String(values.length),right-10,h-7);
}

const csvColumns=["User ID","Login Timestamp","Country","Browser Name and Version","Device Type","Login Successful","Is Account Takeover"];
async function readAccesses(file){
  // Conserva los identificadores como texto y lee por bloques incluso los CSV de varios GB.
  const reader=file.stream().pipeThrough(new TextDecoderStream()).getReader();
  const result=[];let indexes=null,field="",row=[],quoted=false,afterQuote=false,delimiter=",",header=true;
  const bool=(s,line)=>{
    if(/^(true|1)$/i.test(s))return 1;if(/^(false|0)$/i.test(s))return 0;
    throw Error("Booleano inválido en el registro "+line+". Usa True, False, 1 o 0.");
  };
  function finishRow(){
    row.push(field.trim());field="";
    if(row.some(Boolean)){
      if(!indexes){
        indexes=csvColumns.map(c=>row.indexOf(c));
        const missing=csvColumns.filter((_,i)=>indexes[i]<0);
        if(missing.length)throw Error("Faltan columnas: "+missing.join(", "));
      }else{
        const vals=indexes.map(i=>row[i]||""),[user,date,...rest]=vals,line=result.length+1;
        const ts=/^(\d{4}-\d{2}-\d{2})[ T](\d\d):(\d\d)(?::(\d\d)(\.\d+)?)?$/.exec(date);
        if(!user||!ts||+ts[2]>23||+ts[3]>59||+(ts[4]||0)>59||!Number.isFinite(Date.parse(ts[1]+"T00:00:00Z")))
          throw Error("Revisa el usuario y la fecha del registro "+line+". Formato: AAAA-MM-DD HH:MM:SS.");
        result.push({user,date:date.replace("T"," "),values:rest.slice(0,3),minute:+ts[2]*60 + +ts[3],failed:1-bool(rest[3],line),incident:bool(rest[4],line),line});
      }
    }
    row=[];
  }
  try{
    for(;;){
      const {value,done}=await reader.read();if(done)break;
      for(const ch of value){
        if(quoted){
          if(ch==='"'){quoted=false;afterQuote=true}else field+=ch;
        }else if(ch==='"'&&(afterQuote||!field)){if(afterQuote)field+='"';quoted=true;afterQuote=false}
        else if(ch==="\n"){finishRow();header=false;afterQuote=false;if(result.length===30001)return result}
        else if(ch===delimiter||(header&&ch===";"&&row.length===0)){delimiter=ch;row.push(field.trim());field="";afterQuote=false}
        else if(ch!=="\r"){field+=ch;afterQuote=false}
      }
    }
    if(quoted)throw Error("El CSV contiene comillas sin cerrar.");
    if(field||row.length)finishRow();
    return result;
  }finally{await reader.cancel();reader.releaseLock()}
}

function shuffled(array){
  for(let i=array.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));[array[i],array[j]]=[array[j],array[i]];
  }
  return array;
}
// Misma huella que js/entrenamiento.js: si coincide, Deep Learning se probó con los mismos accesos que LOF e Isolation Forest.
function cyrb53(str){
  let h1=0xdeadbeef,h2=0x41c6ce57;
  for(let i=0;i<str.length;i++){const ch=str.charCodeAt(i);h1=Math.imul(h1^ch,2654435761);h2=Math.imul(h2^ch,1597334677)}
  h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);
  h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
  return (4294967296*(2097151&h2)+(h1>>>0)).toString(16);
}
function huella(pares){
  return cyrb53(pares.slice().sort((a,b)=>a[0]-b[0]).map(p=>p[0]+":"+p[1]).join(","));
}
// groupOf (opcional): reparto de cuentas ya hecho en Inicio (0 entrenamiento, 1 calibración, 2 prueba).
function prepareDataset(raw,name,groupOf,truncatedFlag){
  const truncated=truncatedFlag ?? raw.length>30000;
  const rows=raw.slice(0,30000).sort((a,b)=>a.date.localeCompare(b.date));
  let group;
  if(groupOf){
    if(groupOf.size<3)throw Error("Se requieren al menos tres cuentas para separar entrenamiento, calibración y prueba.");
    if(rows.some(r=>!groupOf.has(r.user)))throw Error("El reparto de cuentas no coincide con el archivo.");
    group=groupOf;
  }else{
    const accounts=shuffled([...new Set(rows.map(r=>r.user))]);
    if(accounts.length<3)throw Error("Se requieren al menos tres cuentas para separar entrenamiento, calibración y prueba.");
    const endTrain=Math.max(1,Math.min(accounts.length-2,Math.round(accounts.length*.6)));
    const endCal=Math.min(accounts.length-1,Math.max(endTrain+1,Math.round(accounts.length*.8)));
    group=new Map(accounts.map((user,i)=>[user,i<endTrain?0:i<endCal?1:2]));
  }
  const frequencies=Array.from({length:3},()=>Object.create(null));
  const fit=rows.filter(r=>group.get(r.user)===0&&!r.incident);
  if(fit.length<2)throw Error("Faltan accesos sin incidente en las cuentas de entrenamiento.");
  for(const r of fit)r.values.forEach((v,i)=>frequencies[i][v]=(frequencies[i][v]||0)+1);
  const data={frequencies,name,truncated,trainX:[],calX:[],rows:[],epochs:[],loss:[]},history=new Map();
  for(const r of rows){
    const seen=history.get(r.user),a=r.minute*Math.PI/720;
    const x=r.values.map((v,i)=>Math.log((fit.length+1)/((frequencies[i][v]||0)+1))/Math.log(fit.length+1));
    x.push(...r.values.map((v,i)=>Number(!!seen&&!seen[i].has(v))),Number(!!seen),(1+Math.sin(a))/2,(1+Math.cos(a))/2,r.failed);
    const past=seen||[new Set(),new Set(),new Set()];r.values.forEach((v,i)=>past[i].add(v));history.set(r.user,past);
    const g=group.get(r.user);
    if(g===2)data.rows.push([r.line,r.date.slice(0,19),...r.values,r.incident,x]);
    else if(!r.incident)(g===0?data.trainX:data.calX).push(x);
  }
  if(!data.calX.length)throw Error("Faltan accesos sin incidente para calibrar el umbral.");
  data.calibration=[[]];
  const sizes=[10,8,3,8,10];data.initial={weights:[],bias:[]};
  for(let i=1;i<sizes.length;i++){
    const scale=Math.sqrt(6/(sizes[i]+sizes[i-1]));
    data.initial.weights.push(Array.from({length:sizes[i-1]},()=>Array.from({length:sizes[i]},()=>(2*Math.random()-1)*scale)));
    data.initial.bias.push(Array(sizes[i]).fill(0));
  }
  data.counts=[rows.length,data.trainX.length,data.calX.length,data.rows.length];
  data.hash_test=huella(data.rows.map(r=>[r[0],r[5]]));
  return data;
}
function renderSample(counts){
  const labels=["Total","Entrenamiento","Calibración","Prueba"];
  el("prep").innerHTML=labels.map((label,i)=>"<div><dt>"+label+"</dt><dd>"+fmt(counts[i],0)+"</dd></div>").join("");
}

function installDataset(data){
  Object.assign(DATA,data);
  records=data.rows.map(row=>({row}));el("filter").value="all";el("record").dataset.selected="";
  el("source").value="dataset";el("manual").hidden=true;el("examples").hidden=false;
  feedPosition=null;stopFeed();active=null;
  manualAccess=readManual();
  ["countries","browsers"].forEach((id,i)=>el(id).replaceChildren(...Object.keys(data.frequencies[i]).sort().map(v=>new Option(v,v))));
  el("datasetName").textContent="Datos activos · "+data.name;
  renderSample(data.counts);
  el("csvStatus").textContent="Dataset listo."+(data.truncated?" Se aplicó el límite de 30 000 registros.":"");
}
function updateAccess(){
  const trained=!!DATA.rows && !pendingDataset;
  const prepared=trained || !!pendingDataset;
  for(const button of document.querySelectorAll("[data-view],[data-next]")){
    const view=button.dataset.view || button.dataset.next;
    button.disabled=view==="aprendizaje"?!prepared:view!=="datos"&&!trained;
    if(button.dataset.next)button.hidden=button.disabled;
  }
  el("sampleSummary").hidden=el("fileBanner").hidden=!prepared;
  if(embedded){el("uploadBox").hidden=true;el("embedNotice").hidden=prepared}
  el("epoch").closest("article").hidden=el("curve").closest("article").hidden=!trained;
}
// Prepara el dataset (leído aquí o recibido desde Inicio) y lo deja pendiente de entrenar.
function cargarCrudo(raw,name,truncated,groupOf){
  const data=prepareDataset(raw,name,groupOf,truncated);
  pendingDataset=data;
  el("datasetName").textContent="Archivo preparado · "+name;
  renderSample(data.counts);updateAccess();
  el("csvStatus").textContent=name+" preparado · "+fmt(data.counts[0],0)+" registros.";
  el("fitStatus").textContent=name+" preparado. Elige las épocas y pulsa Entrenar con el CSV.";
  el("fit").textContent="Entrenar con el CSV";
  liveSeries=[];el("liveReconstruction").hidden=true;el("fitReport").hidden=true;el("progress").value=0;
  return data;
}
function bindDataset(){
  el("csvFile").onchange=async()=>{
    const file=el("csvFile").files[0];
    if(!file){el("csvStatus").textContent="Selecciona un archivo CSV.";return}
    el("csvFile").disabled=true;el("fit").disabled=true;
    try{
      el("csvStatus").textContent="Leyendo "+file.name+"…";
      cargarCrudo(await readAccesses(file),file.name);
    }catch(e){el("csvFile").value="";el("csvStatus").textContent=e.message}
    finally{el("csvFile").disabled=false;el("fit").disabled=false}
  };
}


