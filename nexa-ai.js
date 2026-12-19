'use strict';

const nexaHistoryKey = key + ':cangre-boulder:assistant';
const nexaPrompts = [
 '¿Cuánto vendimos hoy?', 'Compara las ventas de este mes con el anterior',
 '¿Qué productos tienen stock crítico?', 'Gráfico de ventas de los últimos seis meses'
];
const micPath = 'M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M8 22h8';
paths.microfono = micPath;

// Read adapter for the current single-workspace, browser-local deployment.
const isRecordedProduct = product => !demoProductCodes.has(product.code);
// A sale registered at checkout remains a recorded sale even when it uses the starter catalog.
const isRecordedSale = sale => !/^(sample|demo)-/.test(sale.id) && !/^(sample|demo)-/.test(sale.creditOf??'');

function recordedCashMovements() {
 const sales = new Set(data.sales.filter(isRecordedSale).map(sale => sale.id));
 return data.movements.filter(move => move.saleId ? sales.has(move.saleId) :
  !demoMovementKeys.has(JSON.stringify([move.name,move.date,move.amount])));
}

function nexaDataSnapshot() {
 return {
  sales: data.sales.filter(isRecordedSale),
  movements: recordedCashMovements(),
  products: data.products.filter(isRecordedProduct),
  customers: data.customers.filter(customer => !customer.id.startsWith('demo-')),
  tasks: data.tasks.filter(task => !demoTaskNames.has(task[0]))
 };
}

const nexaNumber = new Intl.NumberFormat('es-CL', {maximumFractionDigits: 1});
const nexaDate = date => date.split('-').reverse().join('/');
const nexaMonthEnd = month => dateOffset(shiftMonth(month,1)+'-01',-1);
const nexaSalesLink = (from,to) => ({module:'ventas',label:'Ver ventas del período',from,to});
const nexaCashLink = month => ({module:'finanzas',label:'Ver movimientos en Resultados',month});
const nexaRangeLabel = (from,to) => from===to ? nexaDate(from) : nexaDate(from)+' al '+nexaDate(to);

function nexaPeriod(q, now, defaultPeriod) {
 const month=now.slice(0,7);
 if (/mes (pasad|anterior)/.test(q) && !/este mes|actual|compar/.test(q)) {
  const previous=shiftMonth(month,-1);
  return [previous+'-01',nexaMonthEnd(previous)];
 }
 if (/ayer/.test(q)) return [dateOffset(now,-1),dateOffset(now,-1)];
 if (/hoy|esta jornada/.test(q)) return [now,now];
 if (/ano|anual/.test(q)) return [now.slice(0,4)+'-01',now];
 if (/semana|(?:ultimos? )?(?:7|siete) dias/.test(q)) return [dateOffset(now,-6),now];
 if (/mes|mensual/.test(q) || defaultPeriod==='month') return [month+'-01',now];
 if (defaultPeriod==='year') return [now.slice(0,4)+'-01',now];
 return [now,now];
}

function nexaProductSales(q,sales,now){
 // Extract the requested item after common sales phrases, leaving date and courtesy words out.
 const request=q.match(/\b(?:vendimos|vendio|vendieron|ventas)\s+(?:en|de)\s+(.+)/)?.[1]??
  q.match(/\bcuantas?\s+(.+?)\s+(?:vendimos|se vendieron|se vendio)\b/)?.[1];
 if(!request)return null;
 const term=request.replace(/\b(?:por favor|hoy(?: dia)?|ayer|esta jornada|(?:este|el) mes(?: pasado| anterior)?|esta semana|este ano|(?:los )?ultimos? (?:seis|6) meses|(?:los )?ultimos? (?:siete|7) dias)\b.*$/,'')
  .replace(/[^a-z0-9 -]/g,' ').trim().replace(/^(?:la|las|el|los)\s+/,'');
 if(!term||/^(?:total|general|clp|pesos|caja)$/.test(term))return null;
 const normalizeItem=value=>normalizeSaleText(value)
  .replace(/\b(?:barritas?|barras?)\b/g,'barra').replace(/[^a-z0-9 -]/g,' ');
 const words=normalizeItem(term).split(/\s+/).filter(Boolean);
 const [from,to]=nexaPeriod(q,now,'day');
 const grouped=new Map();
 for(const sale of sales){
  if(sale.date<from||sale.date>to)continue;
  const sign=sale.creditOf||sale.total<0?-1:1;
  for(const line of sale.lines){
   const name=normalizeItem(line.name);
   const tokens=name.split(/\s+/);
   if(!words.every(word=>tokens.includes(word)||tokens.includes(word.replace(/s$/,''))||line.productCode===word))continue;
   const row=grouped.get(line.name)??{units:0,amount:0};
   row.units+=sign*line.qty;
   row.amount+=sign*(line.qty*line.price-(line.discountAmount??0));
   grouped.set(line.name,row);
  }
 }
 if(!grouped.size)return {text:'No encontré ventas de «'+term+'» del '+nexaRangeLabel(from,to)+'.'};
 const rows=[...grouped].sort(([a],[b])=>a.localeCompare(b,'es-CL'));
 const units=rows.reduce((total,[,row])=>total+row.units,0);
 const amount=rows.reduce((total,[,row])=>total+row.amount,0);
 return {text:'Ventas de «'+term+'» del '+nexaRangeLabel(from,to)+', con las devoluciones descontadas.',
  cards:[['Unidades netas',nexaNumber.format(units)],['Monto de los productos',clp(amount)]],
  table:{columns:['Producto','Unidades netas','Monto'],rows:rows.map(([name,row])=>[name,nexaNumber.format(row.units),clp(row.amount)])}};
}

function nexaSalesAnalysis(q, sales, now) {
 const month=now.slice(0,7);
 if (/graf|evoluc|tendencia|seis meses|6 meses/.test(q)) {
  const from=shiftMonth(month,-5)+'-01';
  const included=sales.filter(s=>s.date>=from&&s.date<=now);
  if (!included.length) return {text:'No hay ventas registradas en los últimos seis meses.',links:[nexaSalesLink(from,now)]};
  const chart=Array.from({length:6},(_,index)=>{
   const period=shiftMonth(month,index-5);
   const entries=included.filter(s=>s.date.startsWith(period));
   return {label:financeLabel(period),amount:entries.length?sumSaleTotals(entries):null};
  });
  return {text:'Ventas registradas de los últimos seis meses. El mes actual está en curso. Los meses sin registros aparecen sin monto.',chart,
   cards:[['Total del período',clp(sumSaleTotals(included))]],links:[nexaSalesLink(from,now)]};
 }
 if (/compar|contra el mes|versus/.test(q)) {
  const day=Number(now.slice(-2));
  const prior=shiftMonth(month,-1);
  const priorEnd=dateOffset(prior+'-01',Math.min(day,Number(nexaMonthEnd(prior).slice(-2)))-1);
  const periods=[[month+'-01',now],[prior+'-01',priorEnd]];
  const lists=periods.map(([from,to])=>sales.filter(s=>s.date>=from&&s.date<=to));
  const [current,previous]=lists.map(list=>list.length?sumSaleTotals(list):null);
  const comparable=current!==null&&previous!==null;
  let text='Comparación de ventas del mes en curso con los mismos días del mes anterior. ';
  text+=!comparable?'Faltan ventas registradas en uno o ambos períodos para calcular la variación.':
   previous<=0?'El total anterior no es positivo, por lo que la variación porcentual no se puede calcular.':
    'Variación de '+nexaNumber.format((current-previous)/previous*100)+'% respecto al período anterior.';
  return {text,table:{columns:['Período','Ventas registradas'],rows:periods.map(([from,to],index)=>
   [nexaRangeLabel(from,to),lists[index].length?clp(sumSaleTotals(lists[index])):'Sin registros'])},
   cards:comparable?[['Diferencia',clp(current-previous)]]:[],
   links:periods.map(([from,to],index)=>({...nexaSalesLink(from,to),label:index?'Ver período anterior':'Ver período actual'}))};
 }
 const [from,to]=nexaPeriod(q,now,'day');
 const included=sales.filter(s=>s.date>=from&&s.date<=to);
 const links=[nexaSalesLink(from,to)];
 if (!included.length) {
  const latest=sales.reduce((date,sale)=>sale.date>date&&sale.date<=now?sale.date:date,'');
  const detail=latest?'La fecha de venta más reciente en este navegador es '+nexaDate(latest)+'.':
   'Este navegador aún no tiene ventas de caja guardadas.';
  return {text:'No hay ventas registradas para '+nexaRangeLabel(from,to)+'.',detail,
   links:latest?[...links,{...nexaSalesLink(latest,latest),label:'Ver la fecha más reciente'}]:links};
 }
 const sorted=[...included].sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt??'').localeCompare(a.createdAt??''));
 return {
  text:'Ventas registradas del '+nexaRangeLabel(from,to)+'. El total incorpora las notas de crédito.',
  cards:[['Ventas',clp(sumSaleTotals(included))],['Ventas registradas',nexaNumber.format(included.filter(s=>!s.creditOf).length)]],
  table:{columns:['Fecha','Detalle','Total'],rows:sorted.slice(0,8).map(s=>
   [nexaDate(s.date),s.lines.map(line=>line.qty+' × '+line.name).join(', '),clp(s.total)])},
  ...(included.length>8?{detail:'Se muestran los 8 movimientos más recientes.'}:{}),links
 };
}

function nexaRanking(q,snapshot,now,customers) {
 const [from,to]=nexaPeriod(q,now,customers?'year':'month');
 const products=snapshot.products;
 const codes=new Map(products.map(product=>[product.code,product.name]));
 const uniqueNames=new Map();
 for (const product of products) uniqueNames.set(product.name,uniqueNames.has(product.name)?null:product.code);
 const clientNames=new Map(snapshot.customers.map(c=>[c.id,c.name]));
 const totals=new Map();
 const links=[nexaSalesLink(from,to)];
 for (const sale of snapshot.sales) {
  if (sale.date<from||sale.date>to) continue;
  if (customers) {
   if (clientNames.has(sale.customer)) totals.set(sale.customer,(totals.get(sale.customer)??0)+sale.total);
  } else {
   for (const line of sale.lines) {
    const code=line.productCode??uniqueNames.get(line.name);
    if (!codes.has(code)) continue;
    const quantity=line.qty*(sale.creditOf||sale.total<0?-1:1);
    totals.set(code,(totals.get(code)??0)+quantity);
   }
  }
 }
 const ranked=[...totals].filter(([,total])=>total>0).sort((a,b)=>b[1]-a[1]);
 if (!ranked.length) return {text:customers?'No hay compras con cliente identificado y saldo de compras positivo en este período.':'No hay unidades vendidas netas asociadas a productos registrados en este período.',links};
 const labels=customers?clientNames:codes;
 return {
  text:(customers?'Clientes con mayor monto de compras registradas, sin contar las ventas anónimas.':'Productos con más unidades vendidas, descontando las devoluciones.')+' '+nexaRangeLabel(from,to)+'.',
  table:{columns:customers?['Cliente','Monto']:['Producto','Unidades'],rows:ranked.slice(0,5).map(([id,total])=>[labels.get(id),customers?clp(total):nexaNumber.format(total)])},links
 };
}

function nexaCashResponse(q,movements,now) {
 const currentMonth=now.slice(0,7);
 const month=/mes (anterior|pasado)/.test(q)?shiftMonth(currentMonth,-1):currentMonth;
 const row=monthlyCashTotals(movements).get(month);
 const links=[nexaCashLink(month)];
 const period=financeLabel(month);
 const profit=/utilidad|ganancia|rentabili|beneficio|margen/.test(q);
 if (!row) return {text:'No hay movimientos de caja registrados para '+period+'.'+
  (profit?' NEXA tampoco dispone de los costos históricos necesarios para calcular la utilidad.':''),links};
 const flow=clp(row.income-row.expenses);
 const text=profit?'La utilidad contable no se puede calcular con los datos disponibles. Falta el costo histórico de lo vendido y el detalle contable. Este es el flujo de caja de '+period+'.':
  /gast|egres|desembol/.test(q)?'Egresos registrados en Resultados para '+period+'. Incluyen las devoluciones registradas como egresos.':'Resumen de caja de '+period+'.';
 return {text,cards:[['Ingresos',clp(row.income)],['Egresos',clp(row.expenses)],['Flujo de caja',flow]],links};
}

function nexaExecutiveSummary(snapshot,now) {
 const month=now.slice(0,7);
 const from=month+'-01';
 const sales=snapshot.sales.filter(sale=>sale.date>=from&&sale.date<=now);
 const cash=monthlyCashTotals(snapshot.movements).get(month);
 const risks=stockRisk(snapshot.products);
 return {
  text:'Resumen ejecutivo de '+financeLabel(month)+'. Las ventas se muestran hasta hoy y la caja corresponde al mes seleccionado en Resultados.',
  cards:[
   ['Ventas',sales.length?clp(sumSaleTotals(sales)):'Sin registros'],
   ['Egresos',cash?clp(cash.expenses):'Sin registros'],
   ['Flujo de caja',cash?clp(cash.income-cash.expenses):'Sin registros'],
   ['Productos por reponer',snapshot.products.length?nexaNumber.format(risks.length):'Sin inventario registrado']
  ],
  links:[nexaSalesLink(from,now),nexaCashLink(month),{module:'inventario',label:'Ver productos por reponer'}]
 };
}

// Providers return the same presentation data. The local one has no write operations.
const nexaLocalProvider = {
 answer(question,snapshot,now) {
  const q=normalizeSaleText(question);
  if (/\b(borra(?:r)?|elimina(?:r)?|modifica(?:r)?|registra(?:r)?|crea(?:r)?|anula(?:r)?|agrega(?:r)?|descuenta|ajusta(?:r)?)\b/.test(q))
   return {text:'NEXA IA puede consultar y analizar los datos. Para registrar un cambio, abre el módulo correspondiente.'};
  if (/deud|por cobrar|moros|quien.*debe|clientes?.*(pendiente|por pagar)|saldo pendiente/.test(q))
   return {text:'NEXA aún no registra cuentas por cobrar ni saldos pendientes por cliente. Las ventas registradas no permiten saber quién debe dinero.'};
  if (/resumen ejecutivo|resumen del negocio|como va el negocio|estado general/.test(q)) return nexaExecutiveSummary(snapshot,now);
  if (/client|quien/.test(q)&&/compr|gast|mejor|mayor|top|vend/.test(q)) return nexaRanking(q,snapshot,now,true);
  if (/mas vend|mas sal|top|ranking/.test(q)&&!/stock/.test(q)) return nexaRanking(q,snapshot,now,false);
  if (/stock|repon|reposic|inventario|agotad|quedan poc/.test(q)) {
   const rows=stockRisk(snapshot.products);
   const links=[{module:'inventario',label:'Ver productos por reponer'}];
   if (!snapshot.products.length) return {text:'No hay productos de inventario registrados fuera del catálogo de ejemplo.',links};
   return {text:rows.length?'Productos agotados o por debajo de su umbral de stock crítico.':'Los productos registrados alcanzan o superan su umbral de stock crítico y ninguno está agotado.',
    cards:[['Productos por reponer',nexaNumber.format(rows.length)]],
    ...(rows.length?{table:{columns:['Producto','Stock','Stock crítico'],rows:rows.map(p=>[p.name,p.stock,p.min])}}:{}),links};
  }
  if (/gast|egres|caja|finanz|resultados|flujo|utilidad|ganancia|margen|rentabili|beneficio|ingreso/.test(q)) return nexaCashResponse(q,snapshot.movements,now);
  if (/vent|vend|factur|recaud|graf|cuanto.*(?:hicimos|entro)/.test(q)) return nexaProductSales(q,snapshot.sales,now)??nexaSalesAnalysis(q,snapshot.sales,now);
  if (/tarea/.test(q)) {
   const rows=snapshot.tasks.filter(task=>!task[1]);
   return {text:!snapshot.tasks.length?'No hay tareas registradas fuera de las tareas de ejemplo.':rows.length?'Tareas pendientes del equipo.':'Todas las tareas registradas están completadas.',
    ...(rows.length?{table:{columns:['Tarea','Responsable','Hora'],rows:rows.map(([name,,person,,time])=>[name,person,time])}}:{}),
    links:[{module:'tareas',label:'Abrir Tareas'}]};
  }
  return {text:'Puedo consultar ventas, productos más vendidos, compras por cliente, stock, tareas y flujo de caja. Prueba con «¿Cuánto vendimos hoy?».'};
 }
};

const nexaPanel=document.querySelector('#nexa-ai-panel');
const nexaLaunch=document.querySelector('#nexa-ai-launch');
const SpeechInput=window.SpeechRecognition||window.webkitSpeechRecognition;
nexaLaunch.innerHTML=icon('microfono');
let nexaChat=[];
try { nexaChat=JSON.parse(sessionStorage.getItem(nexaHistoryKey))??[]; } catch {}
let nexaDraft='';
let nexaVoice=null;

function nexaReplyMarkup(answer) {
 const cards=answer.cards?.map(([label,value])=>`<div><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`).join('');
 const table=answer.table;
 const max=Math.max(1,...(answer.chart??[]).map(point=>Math.abs(point.amount??0)));
 return `<p>${esc(answer.text)}</p>
  ${cards?`<div class="nexa-ai-indicators">${cards}</div>`:''}
  ${table?`<div class="table-wrap" tabindex="0" role="region" aria-label="Resultados de la consulta"><table><thead><tr>${table.columns.map(column=>`<th scope="col">${esc(column)}</th>`).join('')}</tr></thead>
   <tbody>${table.rows.map(row=>`<tr>${row.map(value=>td(value??'—')).join('')}</tr>`).join('')}</tbody></table></div>`:''}
  ${answer.chart?`<ul class="nexa-ai-chart" aria-label="Ventas mensuales">${answer.chart.map(point=>`<li>
   <span>${esc(point.label)}</span><strong>${point.amount===null?'Sin registros':clp(point.amount)}</strong>
   <span class="nexa-ai-track" aria-hidden="true"><span class="${point.amount<0?'negative':''}" style="width:${Math.abs(point.amount??0)/max*100}%"></span></span>
   </li>`).join('')}</ul>`:''}
  ${answer.detail?`<small>${esc(answer.detail)}</small>`:''}
  ${answer.links?.length?`<div class="row nexa-ai-links">${answer.links.map(link=>
   `<button type="button" class="btn" data-nexa-link="${esc(JSON.stringify(link))}">${esc(link.label)}</button>`).join('')}</div>`:''}`;
}

function nexaMessages() {
 return nexaChat.length?nexaChat.map(({question,answer})=>`
  <div class="assistant-message assistant-message-user"><div class="bubble me"><small class="assistant-message-label">Tú</small>${esc(question)}</div></div>
  <div class="assistant-message">${icon('asistente')}<div class="bubble"><small class="assistant-message-label">NEXA IA</small>${nexaReplyMarkup(answer)}</div></div>
 `).join(''):'<p>¿Qué quieres saber sobre tu negocio?</p>';
}

function nexaConversation() {
 return `<section class="assistant-conversation nexa-ai-conversation">
  <div class="row assistant-prompts" aria-label="Consultas sugeridas">${nexaPrompts.map(prompt=>
   `<button type="button" class="btn" data-ask="${esc(prompt)}">${esc(prompt)}</button>`).join('')}</div>
  <div class="chat" data-nexa-log role="log" aria-label="Conversación con NEXA IA" tabindex="0">${nexaMessages()}</div>
  <form class="composer" data-nexa-compose>
   <button type="button" class="btn nexa-ai-mic" data-nexa-mic aria-label="Dictar pregunta" aria-pressed="false" ${SpeechInput?'':'disabled'}>${icon('microfono')}</button>
   <input name="question" aria-label="Tu pregunta o transcripción" placeholder="Escribe o dicta una pregunta…" value="${esc(nexaDraft)}" required maxlength="360" autocomplete="off">
   <button class="btn primary">Enviar</button>
  </form>
  <small data-nexa-status role="status">${SpeechInput?'Puedes revisar y editar la transcripción antes de enviarla.':'El dictado no está disponible en este navegador. Puedes escribir tu consulta.'}</small>
 </section>`;
}

function nexaAssistantPage() {
 return heading('NEXA IA','Consulta los registros de Cangre Boulder disponibles en este navegador.',badge('Solo lectura'))+
  `<div class="card nexa-ai-card">${nexaConversation()}</div>`;
}

function scrollNexaChat(root) {
 const log=root.querySelector('[data-nexa-log]');
 if (log) log.scrollTop=log.scrollHeight;
}

function refreshNexaChats() {
 for (const root of [app,nexaPanel]) {
  const log=root.querySelector('[data-nexa-log]');
  if (!log) continue;
  log.innerHTML=nexaMessages();
  root.querySelector('[name="question"]').value=nexaDraft;
  scrollNexaChat(root);
 }
}

function submitNexaQuestion(question) {
 if (!question) return;
 stopNexaVoice(true);
 refreshStoredWorkspace();
 const answer=nexaLocalProvider.answer(question,nexaDataSnapshot(),today());
 nexaChat=[...nexaChat,{question,answer}].slice(-25);
 try { sessionStorage.setItem(nexaHistoryKey,JSON.stringify(nexaChat)); } catch {}
 nexaDraft='';
 refreshNexaChats();
}

function openNexaPanel() {
 nexaPanel.innerHTML=`<header class="between"><h2>NEXA IA</h2>
  <button type="button" class="btn" data-nexa-close>Cerrar</button></header>${nexaConversation()}`;
 nexaPanel.showModal();
 scrollNexaChat(nexaPanel);
 nexaPanel.querySelector('[data-nexa-close]').focus();
}

function setNexaVoiceState(form,listening,message) {
 const button=form.querySelector('[data-nexa-mic]');
 button.setAttribute('aria-pressed',String(listening));
 button.setAttribute('aria-label',listening?'Detener dictado':'Dictar pregunta');
 form.parentElement.querySelector('[data-nexa-status]').textContent=message;
}

function stopNexaVoice(cancel=false) {
 if (!nexaVoice) return;
 const {recognition,form,clearPause}=nexaVoice;
 clearPause();
 if (cancel) {
  nexaVoice=null;
  recognition.abort();
  setNexaVoiceState(form,false,'Puedes dictar o escribir tu pregunta.');
 } else {
  recognition.stop();
 }
}

function startNexaVoice(form) {
 if (!SpeechInput) return;
 if (nexaVoice?.form===form) {
  stopNexaVoice();
  return;
 }
 stopNexaVoice(true);
 const recognition=new SpeechInput();
 const input=form.elements.question;
 let transcribed=false;
 let pauseTimer;
 const clearPause=()=>clearTimeout(pauseTimer);
 recognition.lang='es-CL';
 recognition.interimResults=true;
 recognition.continuous=true;
 const active=()=>nexaVoice?.recognition===recognition && form.isConnected;
 recognition.onstart=()=>{if(active())setNexaVoiceState(form,true,'Escuchando…')};
 recognition.onspeechstart=clearPause;
 recognition.onspeechend=()=>{
  if (!active()) return;
  clearPause();
  pauseTimer=setTimeout(()=>{if(active())stopNexaVoice()},10000);
 };
 recognition.onresult=event=>{
  if (!active()) return;
  const transcript=Array.from(event.results,result=>result[0].transcript).join(' ').trim();
  if (!transcript) return;
  transcribed=true;
  input.value=transcript.slice(0,input.maxLength);
  nexaDraft=input.value;
 };
 recognition.onerror=event=>{
  if (!active()) return;
  clearPause();
  nexaVoice=null;
  const text={
   'not-allowed':'El navegador bloqueó el micrófono. Puedes habilitarlo en los permisos del sitio o escribir.',
   'audio-capture':'No encontramos un micrófono disponible. Puedes escribir tu consulta.',
   'no-speech':'No se detectó voz. Vuelve a pulsar el micrófono y habla cuando aparezca «Escuchando…».',
   'network':'El navegador no pudo conectar con su servicio de reconocimiento de voz.',
   'service-not-allowed':'Este navegador no permite usar su servicio de reconocimiento de voz.',
   'language-not-supported':'El servicio de voz de este navegador no admite español de Chile.',
   'aborted':'El navegador interrumpió el dictado.'
  }[event.error]??'El navegador informó un error de dictado ('+(event.error||'sin código')+').';
  const fallback=/Windows/.test(navigator.userAgent)?' Haz clic en el cuadro y pulsa Windows + H para dictar.':' Puedes escribir tu consulta en el cuadro.';
  setNexaVoiceState(form,false,text+fallback);
 };
 recognition.onend=()=>{
  if (!active()) return;
  clearPause();
  nexaVoice=null;
  setNexaVoiceState(form,false,transcribed?'Revisa la transcripción y presiona Enviar.':'El dictado terminó sin transcripción. Vuelve a pulsar el micrófono o escribe tu consulta.');
 };
 try {
  nexaVoice={recognition,form,clearPause};
  setNexaVoiceState(form,true,'Activando micrófono…');
  recognition.start();
 } catch {
  nexaVoice=null;
  setNexaVoiceState(form,false,'No se pudo iniciar el dictado. Puedes escribir tu consulta.');
 }
}

function openNexaModule(link) {
 if (!['ventas','finanzas','inventario','tareas'].includes(link.module)) return;
 refreshStoredWorkspace();
 stopNexaVoice(true);
 if (nexaPanel.open) nexaPanel.close();
 if (link.module==='ventas') {
  Object.assign(historyFilters,{from:link.from,to:link.to,type:'',query:'',method:'',seller:'',recordedOnly:true});
 } else if (link.module==='finanzas') {
  showRecordedResults(link.month);
 } else if (link.module==='inventario') {
  query='';
  category='';
  inventoryPage=1;
  inventoryStockFilter='';
  inventoryRiskOnly=true;
 }
 const showResults=()=>{
  const target=app.querySelector(link.module==='ventas'?'#sales-history-filters':link.module==='finanzas'?'#results-cash':'h1');
  target?.scrollIntoView({block:'start'});
  if (target) {
   if (!target.hasAttribute('tabindex')) target.tabIndex=-1;
   target.focus({preventScroll:true});
  }
 };
 if (page===link.module) {
  render();
  showResults();
 } else {
  window.addEventListener('hashchange',showResults,{once:true});
  location.hash=link.module;
 }
}

nexaLaunch.addEventListener('click',openNexaPanel);
nexaPanel.addEventListener('close',()=>{if(nexaPanel.contains(nexaVoice?.form??null))stopNexaVoice(true)});
window.addEventListener('hashchange',()=>{if(nexaVoice&&!nexaVoice.form.isConnected)stopNexaVoice(true)});
document.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if (!button) return;
 if (button.hasAttribute('data-nexa-close')) nexaPanel.close();
 if (button.hasAttribute('data-nexa-mic')) startNexaVoice(button.form);
 if (button.dataset.nexaLink) openNexaModule(JSON.parse(button.dataset.nexaLink));
 if (button.dataset.ask) {
  submitNexaQuestion(button.dataset.ask);
  if (page!=='asistente'&&!nexaPanel.open) location.hash='asistente';
 }
});
document.addEventListener('input',event=>{
 if (event.target.form?.hasAttribute('data-nexa-compose')) nexaDraft=event.target.value;
});
document.addEventListener('submit',event=>{
 if (!event.target.hasAttribute('data-nexa-compose')) return;
 event.preventDefault();
 submitNexaQuestion(event.target.elements.question.value.trim());
 event.target.elements.question.focus();
});
