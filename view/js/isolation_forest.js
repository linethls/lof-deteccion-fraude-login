(function(){
  'use strict';
  const $ = id => document.getElementById(id);
  const root = document.querySelector('.if-panel');
  let d;
  const pct = x => (100*x).toFixed(2).replace('.',',')+' %';
  const dec = x => Number(x).toFixed(6);
  const features = ['hora_sin','hora_cos','login_ok','pais_nuevo','asn_nuevo','ip_nueva','dispositivo_nuevo','seg_desde_ultimo'];
  const labels = [['Accuracy','accuracy','Proporción total de aciertos'],['Precisión','precision','Alertas que fueron ataques reales'],['Recall','recall','Ataques reales que fueron detectados'],['F1','f1','Media armónica de precisión y recall'],['ROC-AUC','auc','Capacidad de ordenar ataques por encima de accesos normales'],['Average Precision','ap','Resumen de la curva precisión–recall']];
  // Mismo cálculo que -IsolationForest.score_samples de scikit-learn.
  function score(x){
    x = Float32Array.from(x); let total=0;
    for(const tree of d.arboles){
      let i=0, depth=0;
      while(tree[i][0] !== -1){const [l,r,f,t]=tree[i];i=x[f]<=t?l:r;depth++;}
      total+=depth+tree[i][4];
    }
    return Math.pow(2,-total/d.normalizador);
  }
  function table(headers, rows, selected=-1){
    const t=document.createElement('table');t.className='if-table';
    const head=t.createTHead().insertRow();headers.forEach(x=>{const th=document.createElement('th');th.scope='col';th.textContent=x;head.append(th);});
    const body=t.createTBody();rows.forEach((r,i)=>{const tr=body.insertRow();if(i===selected)tr.className='if-selected';r.forEach(x=>{tr.insertCell().textContent=x;});});return t;
  }
  function show(s, real, x, raw){
    const alerta=s>=d.umbral,v=$('if-verdict');
    v.className='verdict '+(alerta?'v-bad':'v-ok');
    v.querySelector('h2').textContent=alerta?'Acceso sospechoso':'Sin alerta de anomalía';
    $('if-score').textContent=dec(s);
    $('if-real').textContent=real===undefined?'Caso simulado, sin etiqueta real.':'Etiqueta real de prueba: '+(real?'toma de cuenta':'sin toma de cuenta')+' · '+(alerta===Boolean(real)?'Clasificación correcta':'Clasificación incorrecta');
    $('if-action').textContent=alerta?'Acción sugerida: solicitar verificación adicional (MFA).':'Acción sugerida: mantener los controles habituales.';
    $('if-gauge').hidden=false;
    $('if-gauge').style.setProperty('--if-cutoff',`${100*d.umbral}%`);$('if-cut').style.left=`${100*d.umbral}%`;$('if-cut').title='Umbral: '+dec(d.umbral);
    $('if-marker').style.left=`${100*s}%`;$('if-marker').title='Puntaje: '+dec(s);$('if-marker').style.background=alerta?'var(--bad)':'var(--ok)';
    raw=raw||x.map((z,i)=>z*d.escala[i]+d.media[i]);
    $('if-features').replaceChildren(table(['Característica','Antes de escalar','Entrada al modelo'],features.map((f,i)=>[f,Number(raw[i]).toFixed(4),Number(Math.fround(x[i])).toFixed(4)])));
  }
  $('if-form').addEventListener('submit',e=>{
    e.preventDefault();if(!d)return;
    const hour=Number($('if-hour').value),sec=Number($('if-seconds').value),checked=id=>Number($(id).checked);
    const raw=[Math.sin(2*Math.PI*hour/24),Math.cos(2*Math.PI*hour/24),checked('if-login'),checked('if-country'),checked('if-asn'),checked('if-ip'),checked('if-device'),Math.log1p(sec)];
    const x=raw.map((v,i)=>(v-d.media[i])/d.escala[i]);$('if-example').value='';show(score(x),undefined,x,raw);
  });
  const presets=[[14,3600,1,0,0,0,0],[14,3600,1,1,0,1,0],[3,60,1,1,1,1,1],[3,60,0,1,1,1,1]];
  root.querySelectorAll('[data-if-preset]').forEach(b=>{b.disabled=true;b.addEventListener('click',()=>{
    if(!d)return;const a=presets[Number(b.dataset.ifPreset)];$('if-hour').value=a[0];$('if-seconds').value=a[1];['if-login','if-country','if-asn','if-ip','if-device'].forEach((id,i)=>$(id).checked=Boolean(a[i+2]));$('if-form').requestSubmit();
  });});
  $('if-example').addEventListener('change',e=>{if(e.target.value==='')return;const ex=d.ejemplos[Number(e.target.value)];show(score(ex.x),ex.real,ex.x);});
  const NS='http://www.w3.org/2000/svg';
  function svgEl(name,attrs={},text){const e=document.createElementNS(NS,name);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));if(text!==undefined)e.textContent=text;return e;}
  function add(s,name,attrs,text){const e=svgEl(name,attrs,text);s.append(e);return e;}
  function figure(title,desc){const fig=document.createElement('figure');const cap=document.createElement('figcaption');cap.textContent=title;const s=svgEl('svg',{viewBox:'0 0 480 290',role:'img','aria-label':desc});const msg=document.createElement('p');msg.className='if-chart-note';msg.textContent=desc;fig.append(cap,s,msg);$('if-plots').append(fig);return [s,msg];}
  const L=58,R=455,T=16,B=237;
  function axes(s,xlabel,ylabel,xmin=0,xmax=1,ymax=1){
    const sx=x=>L+(R-L)*(x-xmin)/(xmax-xmin),sy=y=>B-(B-T)*y/ymax;
    for(let i=0;i<=5;i++){
      const x=xmin+(xmax-xmin)*i/5,y=ymax*i/5;
      add(s,'line',{x1:sx(x),x2:sx(x),y1:T,y2:B,class:'if-gridline'});add(s,'line',{x1:L,x2:R,y1:sy(y),y2:sy(y),class:'if-gridline'});
      add(s,'text',{x:sx(x),y:B+17,'text-anchor':'middle',class:'if-axis'},x.toFixed(2));add(s,'text',{x:L-7,y:sy(y)+4,'text-anchor':'end',class:'if-axis'},y.toFixed(ymax===1?1:0));
    }
    add(s,'path',{d:`M${L} ${T}V${B}H${R}`,class:'if-axisline'});
    add(s,'text',{x:(L+R)/2,y:282,'text-anchor':'middle',class:'if-axis'},xlabel);
    add(s,'text',{x:14,y:(T+B)/2,transform:`rotate(-90 14 ${(T+B)/2})`,'text-anchor':'middle',class:'if-axis'},ylabel);
    return [sx,sy];
  }
  function curve(title,points,isROC){
    const desc=isROC?`ROC-AUC: ${pct(d.metricas.auc)} · línea discontinua: referencia aleatoria.`:`Average Precision: ${pct(d.metricas.ap)} · línea discontinua: prevalencia de ataques (${pct(d.ataques/d.n_test)}).`;
    const [s,msg]=figure(title,desc),[sx,sy]=axes(s,isROC?'Tasa de falsos positivos':'Recall',isROC?'Tasa de verdaderos positivos':'Precisión');
    const ref=isROC?[[0,0],[1,1]]:[[0,d.ataques/d.n_test],[1,d.ataques/d.n_test]];
    add(s,'polyline',{points:ref.map(([x,y])=>`${sx(x)},${sy(y)}`).join(' '),class:'if-ref'});
    let path='';points.forEach(([x,y],i)=>{path+=i===0?`M${sx(x)} ${sy(y)}`:isROC?`L${sx(x)} ${sy(y)}`:`V${sy(y)}H${sx(x)}`;});
    add(s,'path',{d:path,class:'if-curve'});
    const dot=add(s,'circle',{r:4,fill:'var(--pri)',stroke:'var(--card)','stroke-width':2,visibility:'hidden'});
    s.addEventListener('pointermove',e=>{const pt=s.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const transform=s.getScreenCTM();if(!transform)return;const p=pt.matrixTransform(transform.inverse());let best=points[0],dist=Infinity;for(const q of points){const v=(sx(q[0])-p.x)**2+(sy(q[1])-p.y)**2;if(v<dist){best=q;dist=v;}}dot.setAttribute('cx',sx(best[0]));dot.setAttribute('cy',sy(best[1]));dot.setAttribute('visibility','visible');msg.textContent=(isROC?'Falsos positivos: ':'Recall: ')+pct(best[0])+' · '+(isROC?'Ataques detectados: ':'Precisión: ')+pct(best[1]);});
    s.addEventListener('pointerleave',()=>{dot.setAttribute('visibility','hidden');msg.textContent=desc;});
  }
  function matrix(){
    const m=d.metricas,[s,msg]=figure('Matriz de confusión',`TN ${m.tn} · FP ${m.fp} · FN ${m.fn} · TP ${m.tp}`);
    const a=[['Normal sin alerta',m.tn,'var(--ok)'],['Falsa alerta',m.fp,'var(--wa)'],['Ataque omitido',m.fn,'var(--bad)'],['Ataque detectado',m.tp,'var(--ok)']];
    add(s,'text',{x:191,y:20,'text-anchor':'middle',class:'if-axis'},'Sin alerta');add(s,'text',{x:355,y:20,'text-anchor':'middle',class:'if-axis'},'Con alerta');
    add(s,'text',{x:99,y:94,'text-anchor':'end',class:'if-axis'},'Normal');add(s,'text',{x:99,y:200,'text-anchor':'end',class:'if-axis'},'Ataque');
    a.forEach(([name,n,c],i)=>{let x=111+(i%2)*164,y=35+Math.floor(i/2)*106;const g=add(s,'g',{tabindex:0,role:'img','aria-label':`${name}: ${n}`});add(g,'rect',{x,y,width:158,height:100,rx:7,fill:c,'fill-opacity':.11,stroke:c,'stroke-opacity':.6});add(g,'text',{x:x+79,y:y+45,'text-anchor':'middle',fill:c,'font-size':28,'font-weight':700},n);add(g,'text',{x:x+79,y:y+68,'text-anchor':'middle',class:'if-axis'},name);add(g,'title',{},`${name}: ${n}`);});
    add(s,'text',{x:270,y:270,'text-anchor':'middle',class:'if-axis'},'Predicción del modelo (filas: etiqueta real)');
  }
  function histogram(h){
    const desc='Azul: normales · naranja: ataques · línea discontinua: umbral fijado en validación.';
    const [s,msg]=figure('Distribución de puntajes',desc),max=Math.max(...h.normal,...h.ataque,1),lo=Math.min(h.bins[0],d.umbral),hi=Math.max(h.bins.at(-1),d.umbral),[sx,sy]=axes(s,'Puntaje de anomalía','% dentro de cada clase',lo,hi,Math.ceil(max/5)*5);
    h.normal.forEach((v,i)=>{const left=sx(h.bins[i]),w=sx(h.bins[i+1])-left;for(const [j,arr,col,name] of [[0,h.normal,'var(--pri)','Normal'],[1,h.ataque,'var(--wa)','Ataque']]){const val=arr[i],rect=add(s,'rect',{x:left+j*w/2,y:sy(val),width:w/2,height:B-sy(val),fill:col,'fill-opacity':.85});add(rect,'title',{},`${name}: ${val.toFixed(2)} % · ${h.bins[i].toFixed(3)}–${h.bins[i+1].toFixed(3)}`);rect.addEventListener('pointerenter',()=>{msg.textContent=`Intervalo ${h.bins[i].toFixed(3)}–${h.bins[i+1].toFixed(3)} · normales: ${h.normal[i].toFixed(2)} % · ataques: ${h.ataque[i].toFixed(2)} %`;});}});
    add(s,'line',{x1:sx(d.umbral),x2:sx(d.umbral),y1:T,y2:B,class:'if-threshold-line'});s.addEventListener('pointerleave',()=>msg.textContent=desc);
  }
  function fallbackPlots(){
    for(const [nombre,titulo] of [['matriz_confusion.png','Matriz de confusión'],['curva_roc.png','Curva ROC'],['curva_precision_recall.png','Curva Precision–Recall'],['distribucion_scores.png','Distribución de puntajes']]){const fig=document.createElement('figure'),cap=document.createElement('figcaption'),img=document.createElement('img');cap.textContent=titulo;img.alt=titulo;img.src='data/isolation_forest/'+nombre;fig.append(cap,img);$('if-plots').append(fig);}
  }
  function limpiar(){
    $('if-metrics').replaceChildren();$('if-plots').replaceChildren();$('if-summary').textContent='';
    $('if-example').replaceChildren(new Option('Seleccionar ejemplo',''));
    $('if-features').textContent='Evalúa un acceso para ver sus variables.';
    $('if-gauge').hidden=true;$('if-verdict').className='verdict';$('if-verdict').querySelector('h2').textContent='Sin evaluar';
    $('if-score').textContent='—';$('if-real').textContent='';$('if-action').textContent='';
  }
  function aplicarModelo(data){
    d=data;for(const e of d.ejemplos){if(Math.abs(score(e.x)-e.score)>1e-10)throw Error('Puntaje de control incompatible');}
    $('if-status').textContent=`Prueba: ${d.n_test} accesos · ${d.ataques} tomas de cuenta. Umbral fijado en validación.`;
    for(const [label,key,explanation] of labels){const el=document.createElement('div');el.className='if-metric';const small=document.createElement('small');small.textContent=label;const strong=document.createElement('strong');strong.textContent=pct(d.metricas[key]);const p=document.createElement('span');p.className='if-metric-note';p.textContent=explanation;el.append(small,strong,p);$('if-metrics').append(el);}
    const m=d.metricas;$('if-summary').textContent=`Detectó ${m.tp} de ${d.ataques} ataques; generó ${m.fp} falsas alertas y omitió ${m.fn} ataques. Accuracy de clasificar todo como normal: ${pct((d.n_test-d.ataques)/d.n_test)}.`;
    $('if-threshold').textContent=dec(d.umbral);$('if-config').textContent=`${d.configuracion.arboles} árboles · ${d.configuracion.max_samples} muestras por árbol · 8 variables estandarizadas.`;
    d.ejemplos.forEach((e,i)=>$('if-example').add(new Option(e.nombre,String(i))));$('if-submit').disabled=false;$('if-example').disabled=false;root.querySelectorAll('[data-if-preset]').forEach(b=>b.disabled=false);
  }
  function aplicarDetalles(v){
    if(v.hash_test!==d.hash_test||Object.keys(d.configuracion).some(k=>v.configuracion[k]!==d.configuracion[k]))throw Error('Detalles de otra versión');
    const selected=v.validacion.findIndex(a=>a.arboles===d.configuracion.arboles&&a.max_samples===d.configuracion.max_samples);
    $('if-training').replaceChildren(table(['Árboles','Muestras','AP','ROC-AUC','Precisión','Recall','F1','Umbral'],v.validacion.map(a=>[a.arboles,a.max_samples,pct(a.AP),pct(a.AUC),pct(a.Precision),pct(a.Recall),pct(a.F1),dec(a.umbral)]),selected));
    matrix();curve('Curva ROC',v.roc,true);curve('Curva Precision–Recall',v.pr,false);histogram(v.hist);
  }
  // Lo usa js/entrenamiento.js al entrenar con un CSV: reemplaza el modelo y los gráficos de esta pestaña.
  window.IF_API={cargar(data,detalles){
    limpiar();
    try{aplicarModelo(data);aplicarDetalles(detalles);}
    catch(e){$('if-status').textContent='No se pudo mostrar el modelo entrenado. '+e.message;console.error(e);}
  }};
  const entrenado=window.ENTRENADOR&&window.ENTRENADOR.resultados&&window.ENTRENADOR.resultados.iforest;
  if(entrenado){window.IF_API.cargar(entrenado.modelo,entrenado.detalles);return;}
  fetch('data/isolation_forest/modelo.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(data=>{
    aplicarModelo(data);
    return fetch('data/isolation_forest/detalles.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(aplicarDetalles).catch(e=>{$('if-training').textContent='Ejecuta exportar_detalles.py para cargar las configuraciones y los gráficos interactivos.';$('if-plots').replaceChildren();fallbackPlots();console.warn(e);});
  }).catch(e=>{$('if-status').textContent='No se pudo cargar el modelo. Ejecuta exportar.py y recarga la página. '+e.message;console.error(e);});
})();
