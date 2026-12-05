"use strict";

function inspectModels() {
  const x = active.row[6];
  const j = Number(el("unit").value)-1, bias = DATA.bias[0][j];
  el("unitLabel").textContent = j+1;
  const sum = x.reduce((s,v,i)=>s+v*DATA.weights[0][i][j],0);
  el("products").innerHTML = x.map((v,i)=>{
    const w=DATA.weights[0][i][j];
    return "<tr>"+[labels[i],fmt(v),fmt(w),fmt(v*w)].map(t=>"<td>"+t+"</td>").join("")+"</tr>";
  }).join("");
  el("activation").textContent = "Suma de productos "+fmt(sum)+" + sesgo ("+fmt(bias)+") = "+fmt(sum+bias)+
    ". Activación tanh = "+fmt(Math.tanh(sum+bias))+".";
}

// Agrupar empates evita que el orden de dos casos con igual puntaje altere la AP.
function precisionRecall() {
  const sorted=records.map(({row,score})=>[score,row[5]]).sort((a,b)=>b[0]-a[0]);
  const positives=sorted.reduce((s,r)=>s+r[1],0);
  if(!positives)return {points:[],ap:null};
  const points=[[0,1]];
  let tp=0, ap=0, i=0;
  while(i<sorted.length){
    const score=sorted[i][0], before=tp;
    do { tp+=sorted[i++][1] } while(i<sorted.length && sorted[i][0]===score);
    const precision=tp/i;
    ap+=(tp-before)*precision/positives;
    points.push([tp/positives,precision]);
  }
  return {points,ap};
}

function drawPR() {
  const c=canvas("pr"); if(!c)return;
  const positives=records.reduce((n,r)=>n+r.row[5],0);
  el("prContext").textContent=fmt(records.length,0)+" accesos de prueba · "+fmt(positives,0)+" incidentes etiquetados.";
  const font="12px Inter, Segoe UI, sans-serif";
  if(!positives){
    el("prTitle").textContent="Alertas del autoencoder";
    el("prCaption").textContent="La prueba contiene cero incidentes etiquetados. Para calcular sensibilidad se necesita al menos uno. La barra cuenta los accesos que superan el umbral del autoencoder.";
    el("pr").setAttribute("aria-label","Número de alertas del autoencoder");
    const n=records.filter(r=>r.score>thresholds[0]).length;
    const {ctx,w}=c,start=104,space=Math.max(12,w-start-56),length=space*n/Math.max(1,n),y=38;
    ctx.font="14px Inter, Segoe UI, sans-serif";
    ctx.fillStyle=css("--tx");ctx.fillText("Autoencoder",0,y+15);
    ctx.fillStyle=css("--soft");ctx.fillRect(start,y,space,20);
    ctx.fillStyle=css("--ok");ctx.fillRect(start,y,length,20);
    ctx.fillStyle=css("--tx");ctx.fillText(fmt(n,0),start+length+6,y+15);
    return;
  }
  el("prTitle").textContent="Precisión y sensibilidad";
  el("prCaption").textContent="Verde · Autoencoder. El círculo indica el umbral elegido cuando el modelo emite alertas. La línea punteada muestra la proporción de incidentes en prueba.";
  el("pr").setAttribute("aria-label","Curva de precisión y sensibilidad del autoencoder");
  const {ctx,w,h}=c,l=49,r=w-16,t=13,b=h-36;
  ctx.font=font;ctx.fillStyle=css("--mu");ctx.lineWidth=1;
  for(let i=0;i<=4;i++){
    const y=b-(b-t)*i/4;
    ctx.fillText(25*i+"%",4,y+4);ctx.strokeStyle=css("--bd");
    ctx.beginPath();ctx.moveTo(l,y);ctx.lineTo(r,y);ctx.stroke();
  }
  const base=records.filter(x=>x.row[5]).length/records.length;
  ctx.setLineDash([3,4]);ctx.strokeStyle=css("--mu");ctx.beginPath();
  ctx.moveTo(l,b-base*(b-t));ctx.lineTo(r,b-base*(b-t));ctx.stroke();ctx.setLineDash([]);
  const color=css("--ok");
  ctx.strokeStyle=color;ctx.lineWidth=2.5;ctx.beginPath();
  rankings[0].points.forEach(([rec,prec],j)=>{const x=l+rec*(r-l),y=b-prec*(b-t);if(j)ctx.lineTo(x,y);else ctx.moveTo(x,y)});
  ctx.stroke();
  const flagged=records.filter(record=>record.score>thresholds[0]);
  if(flagged.length){
    const correct=flagged.reduce((n,record)=>n+record.row[5],0);
    ctx.beginPath();ctx.arc(l+(r-l)*correct/positives,b-(b-t)*correct/flagged.length,5,0,2*Math.PI);
    ctx.fillStyle=color;ctx.fill();ctx.strokeStyle=css("--card");ctx.lineWidth=1.5;ctx.stroke();
  }
  ctx.fillStyle=css("--mu");ctx.font=font;
  ctx.fillText("Precisión",l+3,t+10);ctx.fillText("0%",l,b+16);ctx.fillText("100%",r-30,b+16);
  ctx.fillText("Sensibilidad",(l+r)/2-30,b+26);
}

// Adam por minibatch. La copia privada mantiene coherentes los resultados visibles mientras se ajustan los pesos.
async function continueTraining(imported=null) {
  const data=imported || DATA;
  const button=el("fit"); if(button.disabled)return false;
  button.disabled=true;el("extra").disabled=true;el("csvFile").disabled=true;
  el("fitLoss").replaceChildren();el("fitReport").hidden=false;el("progress").value=0;
  const epochs=Number(el("extra").value), start=data.epochs.length;
  const model=structuredClone(data.epochs.at(-1) || data.initial);
  const zeros=()=>model.weights.map(w=>Array.from({length:w.length+1},()=>new Float64Array(w[0].length)));
  const m=zeros(),v=zeros(),g=zeros();
  const snapshots=[],losses=[],order=data.trainX.map((_,i)=>i);
  const score=x=>error(x,forward(x,model).at(-1));
  const example=imported?data.rows[0]:active.row;
  liveSeries=data.loss;drawLiveLoss();el("liveReconstruction").hidden=true;
  let step=0;
  try{
    for(let epoch=0;epoch<epochs;epoch++){
      for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
      for(let off=0;off<order.length;off+=128){
        const batch=Math.min(128,order.length-off);
        g.forEach(layer=>layer.forEach(row=>row.fill(0)));
        for(let k=0;k<batch;k++){
          const x=data.trainX[order[off+k]], a=forward(x,model), out=a.at(-1);
          let delta=out.map((o,j)=>2*(o-x[j])*o*(1-o)/(x.length*batch));
          for(let l=model.weights.length-1;l>=0;l--){
            const w=model.weights[l], grad=g[l], prev=new Float64Array(w.length);
            for(let j=0;j<delta.length;j++){
              grad[w.length][j]+=delta[j];
              for(let i=0;i<w.length;i++){
                grad[i][j]+=a[l][i]*delta[j];
                prev[i]+=w[i][j]*delta[j];
              }
            }
            delta=prev.map((d,i)=>d*(1-a[l][i]**2));
          }
        }
        step++;
        g.forEach((layer,l)=>layer.forEach((row,i)=>{
          const params=i===model.weights[l].length?model.bias[l]:model.weights[l][i];
          row.forEach((grad,j)=>{
            const mi=m[l][i],vi=v[l][i];
            mi[j]=.9*mi[j]+.1*grad;vi[j]=.999*vi[j]+.001*grad**2;
            params[j]-=.001*(mi[j]/(1-.9**step))/(Math.sqrt(vi[j]/(1-.999**step))+1e-8);
          });
        }));
        if(step%8===0){
          el("progress").value=(epoch+(off+batch)/order.length)/epochs;
          el("fitStatus").textContent="Ajustando época "+(start+epoch+1)+" · "+fmt(off+batch,0)+" accesos";
          avisar("dl-progreso",{texto:"Época "+(epoch+1)+" de "+epochs+" · "+fmt(off+batch,0)+" accesos",valor:(epoch+(off+batch)/order.length)/epochs});
          await new Promise(resolve=>setTimeout(resolve,0));
        }
      }
      snapshots.push(structuredClone(model));
      losses.push([data.trainX,data.calX].map(xs=>xs.reduce((s,x)=>s+score(x),0)/xs.length));
      liveSeries=data.loss.concat(losses);drawLiveLoss();
      el("liveReconstruction").hidden=false;
      el("liveRecord").textContent=(example[0]===null?"Tu simulación":"Acceso #"+example[0])+" · época "+(start+epoch+1)+" · error "+fmt(score(example[6]),5);
      bars("liveBars",example[6],forward(example[6],model).at(-1));
      const [trainLoss,calLoss]=losses.at(-1);
      el("fitLoss").insertAdjacentHTML("beforeend","<tr><td>"+(start+epoch+1)+"</td><td>"+fmt(trainLoss,5)+"</td><td>"+fmt(calLoss,5)+"</td></tr>");
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    const calibration=data.calX.map(score).sort((a,b)=>a-b);
    Object.assign(data,model);data.epochs.push(...snapshots);data.loss.push(...losses);
    data.calibration[0]=calibration;
    if(imported)installDataset(imported);
    for(const record of records){
      record.layers=forward(record.row[6]);record.score=error(record.row[6],record.layers.at(-1));
    }
    manualAccess.layers=forward(manualAccess.row[6]);manualAccess.score=error(manualAccess.row[6],manualAccess.layers.at(-1));
    active=null;rankings[0]=precisionRecall();
    el("epoch").max=DATA.epochs.length;el("epoch").value=DATA.epochs.length;
    el("totalEpochs").textContent=DATA.epochs.length+" ÉPOCAS";
    refresh();el("progress").value=1;
    el("fitStatus").textContent="Época "+DATA.epochs.length+" completada · umbral y métricas actualizados.";
    return true;
  }catch(e){el("fitStatus").textContent="El entrenamiento se interrumpió: "+e.message;avisar("dl-error",{texto:"El entrenamiento se interrumpió: "+e.message});return false}
  finally{button.disabled=false;el("extra").disabled=false;el("csvFile").disabled=false;liveSeries=DATA.loss;drawLiveLoss()}
}

let feedPosition=null, timer=null;
function scorePlot(id){
  const frame=canvas(id);if(!frame)return;
  const {ctx,w,h}=frame,l=12,r=w-18,t=20,b=h-40;
  const threshold=thresholds[0],scoreOf=item=>item.score;
  const max=1.06*records.reduce((m,item)=>Math.max(m,scoreOf(item)),Math.max(.001,threshold));
  const scale=v=>l+v/max*(r-l);
  ctx.fillStyle=css("--soft");ctx.fillRect(l,t,r-l,b-t);
  for(let category=0;category<3;category++){
    ctx.fillStyle=[css("--dot"),css("--wa"),css("--bad")][category];
    ctx.globalAlpha=category===0?.5:.95;
    for(let i=0;i<feedPosition;i++){
      const item=records[i],score=scoreOf(item);
      if((item.row[5]?2:Number(score>threshold))!==category)continue;
      const jitter=((i+1)*.61803398875)%1;
      ctx.beginPath();ctx.arc(scale(score),t+5+jitter*(b-t-10),category===2?4.1:2.15,0,2*Math.PI);ctx.fill();
    }
  }
  ctx.globalAlpha=1;ctx.strokeStyle=css("--pri");ctx.lineWidth=2.5;
  ctx.beginPath();ctx.moveTo(scale(threshold),t);ctx.lineTo(scale(threshold),b);ctx.stroke();
  ctx.font="12px Inter, Segoe UI, sans-serif";ctx.fillStyle=css("--pri");
  ctx.fillText("Umbral "+fmt(threshold,4),Math.max(l,Math.min(r-87,scale(threshold)-40)),14);
  ctx.strokeStyle=css("--mu");ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(l,b);ctx.lineTo(r,b);ctx.stroke();
  ctx.fillStyle=css("--mu");ctx.textAlign="center";
  for(let i=0;i<=4;i++)ctx.fillText(fmt(max*i/4,2),Math.min(w-18,Math.max(18,scale(max*i/4))),b+15);
  ctx.fillText("Error de reconstrucción",w/2,h-4);ctx.textAlign="start";
}
function renderFeed(){
  if(feedPosition===null)feedPosition=records.length;
  if(el("detector").hidden)return;
  const batch=records.slice(Math.max(0,feedPosition-8),feedPosition).reverse();
  el("feed").innerHTML=batch.map(({row,score})=>"<tr>"+[row[0],row[1],score>thresholds[0]?"Alerta":"Sin alerta",row[5]?"Sí":"No"].map(s=>"<td>"+s+"</td>").join("")+"</tr>").join("");
  let alerts=0,detected=0;
  for(let i=0;i<feedPosition;i++){
    const item=records[i];
    if(item.score>thresholds[0]){alerts++;detected+=item.row[5]}
  }
  el("playState").textContent="Procesados "+fmt(feedPosition,0)+" / "+fmt(records.length,0)+" · alertas del autoencoder: "+fmt(alerts,0)+" · incidentes detectados: "+detected+" / "+records.reduce((n,item)=>n+item.row[5],0);
  el("feedProgress").max=records.length;el("feedProgress").value=feedPosition;
  scorePlot("aePlot");
}
function stopFeed(){clearInterval(timer);timer=null;el("play").textContent="Reproducir"}
function playFeed(){
  if(timer!==null){stopFeed();return}
  if(feedPosition===records.length)feedPosition=0;
  el("play").textContent="Pausar";
  timer=setInterval(()=>{
    feedPosition=Math.min(records.length,feedPosition+Math.max(1,Math.ceil(records.length/Number(el("speed").value))));
    renderFeed();if(feedPosition===records.length)stopFeed();
  },240);
}
function downloadAlerts(){
  const lines=[["registro","fecha","incidente_etiquetado","puntaje_ae","umbral_ae","alerta_ae"]];
  for(const {row,score} of records){
    if(score>thresholds[0])lines.push([row[0],row[1],row[5],score,thresholds[0],1]);
  }
  const url=URL.createObjectURL(new Blob([lines.map(r=>r.join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="alertas-rba.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
