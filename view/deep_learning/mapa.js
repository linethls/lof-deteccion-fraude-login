"use strict";

const groupColors=["#3978c5","#cc693a","#21917c","#9957b0","#917323"];
let projectionWeights, trainingPoints=[], centres=[], mapped=[];
function distance2(a,b){return (a[0]-b[0])**2+(a[1]-b[1])**2}
function closest(point,centers){
  let best=0;
  for(let i=1;i<centers.length;i++)if(distance2(point,centers[i])<distance2(point,centers[best]))best=i;
  return best;
}
function fitGroups(points,k){
  const seeds=[points[0]];
  while(seeds.length<k){
    let farthest=points[0], max=0;
    for(const p of points){
      const d=distance2(p,seeds[closest(p,seeds)]);
      if(d>max){max=d;farthest=p}
    }
    if(max===0)break;
    seeds.push(farthest);
  }
  let centers=seeds.map(p=>p.slice(0,2));
  for(let step=0;step<100;step++){
    const sums=centers.map(()=>[0,0,0]);
    for(const point of points){
      const s=sums[closest(point,centers)];s[0]+=point[0];s[1]+=point[1];s[2]++;
    }
    const next=sums.map(([x,y,n],i)=>n?[x/n,y/n]:centers[i]);
    const converged=next.every((c,i)=>distance2(c,centers[i])<1e-10);
    centers=next;if(converged)break;
  }
  return centers;
}
function drawMap(){
  const frame=canvas("scatter");if(!frame||!active)return;
  const k=Number(el("k").value);
  if(projectionWeights!==DATA.weights){
    projectionWeights=DATA.weights;
    trainingPoints=DATA.trainX.map(x=>forward(x)[2].slice(0,2));
    centres=[];
  }
  if(centres.length!==k)centres=fitGroups(trainingPoints,k);
  const {ctx,w,h}=frame;
  const left=40,right=w-19,top=20,bottom=h-41;
  const px=x=>left+(x+1)*(right-left)/2,py=y=>bottom-(y+1)*(bottom-top)/2;
  ctx.fillStyle=css("--soft");ctx.fillRect(left,top,right-left,bottom-top);
  ctx.font="12px Inter, Segoe UI, sans-serif";ctx.lineWidth=1;
  for(const n of [-1,-.5,0,.5,1]){
    ctx.strokeStyle=css("--bd");ctx.beginPath();ctx.moveTo(px(n),top);ctx.lineTo(px(n),bottom);
    ctx.moveTo(left,py(n));ctx.lineTo(right,py(n));ctx.stroke();
    ctx.fillStyle=css("--mu");ctx.fillText(String(n),px(n)-7,bottom+15);ctx.fillText(String(n),left-27,py(n)+4);
  }
  ctx.fillText("Coordenada 2",left,13);ctx.fillText("Coordenada 1",(left+right)/2-35,h-2);
  mapped=records.map(record=>{
    const z=record.layers[2], group=closest(z,centres), x=px(z[0]),y=py(z[1]);
    ctx.fillStyle=groupColors[group];ctx.globalAlpha=.53;
    ctx.beginPath();ctx.arc(x,y,2.4,0,2*Math.PI);ctx.fill();
    return {x,y,record};
  });
  ctx.globalAlpha=1;
  centres.forEach(c=>{
    const x=px(c[0]),y=py(c[1]);ctx.beginPath();ctx.moveTo(x-5,y-5);ctx.lineTo(x+5,y+5);
    ctx.moveTo(x+5,y-5);ctx.lineTo(x-5,y+5);ctx.strokeStyle=css("--card");ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle=css("--tx");ctx.lineWidth=2;ctx.stroke();
  });
  const z=active.layers[2],x=px(z[0]),y=py(z[1]);
  ctx.beginPath();ctx.arc(x,y,8,0,2*Math.PI);ctx.lineWidth=5;ctx.strokeStyle=css("--card");ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle=css("--tx");ctx.stroke();
  el("mapKey").innerHTML=centres.map((_,i)=>'<span><i style="background:'+groupColors[i]+'"></i>Grupo '+(i+1)+'</span>').join("")+"<span>× Centro</span><span>◯ Selección</span>";
  el("mapInfo").textContent=(active.row[0]===null?"Tu simulación":"Acceso #"+active.row[0])+" · Grupo "+(closest(z,centres)+1)+" · Coordenadas ("+fmt(z[0],2)+", "+fmt(z[1],2)+")";
}
function choosePoint(event){
  const rect=el("scatter").getBoundingClientRect(),p=[event.clientX-rect.left,event.clientY-rect.top];
  let nearest=null,limit=12**2;
  for(const item of mapped){
    const d=distance2(p,[item.x,item.y]);
    if(d<limit){nearest=item.record;limit=d}
  }
  if(!nearest)return;
  el("source").value="dataset";el("manual").hidden=true;el("examples").hidden=false;
  el("filter").value="all";el("record").dataset.selected=String(nearest.row[0]);refresh();
}
function usePreset(changed){
  el("source").value="manual";el("examples").hidden=true;el("manual").hidden=false;el("editor").hidden=true;
  const values={country:changed?"BR":"NO",browser:changed?"Firefox 120":"Chrome Mobile 81.0.4044",
    device:changed?"tablet":"mobile",hour:"13:00",history:"1",failed:changed?"1":"0"};
  for(const [id,value] of Object.entries(values))el(id).value=value;
  for(const id of ["newCountry","newBrowser","newDevice"])el(id).checked=changed;
  el("novelty").disabled=false;el("browser").setCustomValidity("");el("formStatus").textContent="";
  manualAccess=readManual();showRecord();
}
