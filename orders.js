'use strict';

paths.agenda='M4 5h16v15H4z M4 9h16 M8 3v4 M16 3v4 M8 13h2 M14 13h2 M8 17h2';
const orderStages={received:'Recibido',working:'En trabajo',ready:'Listo para entregar',delivered:'Entregado',cancelled:'Cancelado'};
const finishedOrder=order=>order.stage==='delivered'||order.stage==='cancelled';
const orderDate=date=>date?date.split('-').reverse().join('/'):'—';
const orderDialog=document.querySelector('#order-dialog');
let orderView='list';
let orderQuery='';
let orderStageFilter='';
let orderMetricFilter='';
const orderMetrics={
 active:{label:'Pedidos activos',icon:'agenda',matches:order=>!finishedOrder(order)},
 working:{label:'En trabajo',icon:'tareas',stage:'working',matches:order=>order.stage==='working'},
 today:{label:'Entregas para hoy',icon:'agenda',matches:(order,date)=>!finishedOrder(order)&&order.due===date},
 overdue:{label:'Entregas vencidas',icon:'alertas',matches:(order,date)=>!finishedOrder(order)&&Boolean(order.due)&&order.due<date},
 cancelled:{label:'Pedidos cancelados',icon:'alertas',stage:'cancelled',matches:order=>order.stage==='cancelled'}
};

function orderNumberLabel(order){
 return Number.isSafeInteger(order.number)&&order.number>0?'P-'+String(order.number).padStart(3,'0'):'';
}

function orderDisplayName(order){
 return [orderNumberLabel(order),order.title].filter(Boolean).join(' · ')||order.customer||'Pedido';
}

function assignOrderNumbers(orders){
 let last=orders.reduce((max,order)=>orderNumberLabel(order)?Math.max(max,order.number):max,0);
 const pending=orders.filter(order=>!orderNumberLabel(order)).sort((a,b)=>
  (a.createdAt??a.received??'').localeCompare(b.createdAt??b.received??'')||a.id.localeCompare(b.id));
 for(const order of pending)order.number=++last;
}

function orderStatus(order){
 return `<span class="order-status order-stage-${esc(order.stage)}">${esc(orderStages[order.stage])}</span>`;
}

function ordersPage(){
 const orders=data.orders??[];
 const now=today();
 return heading('Agenda y pedidos','Organiza fechas de trabajo y entrega, y sigue el avance de cada pedido.',
  '<button type="button" class="btn primary" data-order-create>+ Nuevo pedido</button>')+
  `<div class="cards orders-metrics" role="group" aria-label="Filtros rápidos de pedidos">
   ${Object.entries(orderMetrics).map(([key,definition])=>`<button type="button" class="card metric order-metric"
    data-order-metric="${key}" aria-controls="orders-results" aria-pressed="${orderMetricFilter===key}">
    ${icon(definition.icon)}<span>${definition.label}</span>
    <strong>${orders.filter(order=>definition.matches(order,now)).length}</strong>
   </button>`).join('')}</div>
  <section class="card orders-board">
   <div class="row orders-tabs" aria-label="Vista de pedidos">
    <button type="button" class="btn ${orderView==='list'?'selected':''}" data-order-view="list" aria-pressed="${orderView==='list'}">Pedidos</button>
    <button type="button" class="btn ${orderView==='agenda'?'selected':''}" data-order-view="agenda" aria-pressed="${orderView==='agenda'}">Agenda</button>
   </div>
   <div class="row orders-filters">
    <label>Buscar pedido <input id="order-search" type="search" value="${esc(orderQuery)}" placeholder="N.º, pedido, cliente o producto" aria-controls="orders-results"></label>
    <label>Etapa <select id="order-stage-filter"><option value="">Todas las etapas</option>${orderStageOptions(orderStageFilter)}</select></label>
   </div>
   <div id="orders-results">${orderResults()}</div>
  </section>`;
}

function orderStageOptions(selected){
 return Object.entries(orderStages).map(([id,label])=>`<option value="${id}" ${id===selected?'selected':''}>${label}</option>`).join('');
}

function orderResults(){
 const term=normalizeSaleText(orderQuery);
 const date=today();
 const metric=orderMetrics[orderMetricFilter];
 const orders=(data.orders??[]).filter(order=>
  (!metric||metric.matches(order,date))&&(!orderStageFilter||order.stage===orderStageFilter)&&
  normalizeSaleText([orderNumberLabel(order),order.title,order.customer,...(order.items??[]).map(item=>item.name)].join(' ')).includes(term));
 if(!orders.length)return `<p role="status">${data.orders?.length?'No hay pedidos que coincidan con los filtros.':'Aún no hay pedidos. Crea uno para empezar.'}</p>`;
 if(orderView==='agenda')return orderAgenda(orders);
 const expanded=new Set([...app.querySelectorAll('.order-breakdown[open]')].map(detail=>detail.dataset.orderBreakdown));
 const rows=[...orders].sort((a,b)=>b.received.localeCompare(a.received)||b.createdAt.localeCompare(a.createdAt));
 return `<div class="table-wrap" tabindex="0" role="region" aria-label="Listado de pedidos"><table class="orders-table">
  <thead><tr><th>Pedido</th><th>Cliente</th><th>Recibido</th><th>Inicio previsto</th><th>Entrega</th><th>Etapa</th><th>Detalle</th></tr></thead>
  <tbody>${rows.map(order=>`<tr><td>${orderBreakdown(order,expanded.has(order.id))}</td>${td(order.customer||'—')}${td(orderDate(order.received))}
   ${td(orderDate(order.start))}<td class="${order.due&&order.due<today()&&!finishedOrder(order)?'order-overdue':''}">${orderDate(order.due)}</td>
   <td>${orderStatus(order)}</td><td><button type="button" class="btn" data-order-id="${esc(order.id)}" aria-label="Ver pedido ${esc(orderDisplayName(order))}">Ver pedido</button></td></tr>`).join('')}</tbody>
 </table></div>`;
}

function orderBreakdown(order,open){
 const items=order.items??[];
 return `<details class="order-breakdown" data-order-breakdown="${esc(order.id)}" ${open?'open':''}>
  <summary><strong>${esc(orderDisplayName(order))}</strong></summary>
  ${items.length?`<ul>${items.map(item=>`<li>${esc(item.quantity)} × ${esc(item.name)}</li>`).join('')}</ul>`:
   '<p>Sin productos registrados.</p>'}
  ${order.description?`<p class="muted">${esc(order.description)}</p>`:''}
 </details>`;
}

function orderItemFields(item={name:'',quantity:1}){
 return `<div class="order-item-line">
  <label>Producto <input name="itemName" maxlength="100" placeholder="Ej. Set Orbe" value="${esc(item.name)}"></label>
  <label>Cantidad <input type="number" name="itemQuantity" inputmode="numeric" min="1" max="9999" step="1" value="${esc(item.quantity)}"></label>
  <button type="button" class="btn" data-order-remove-item aria-label="Quitar producto">×</button>
 </div>`;
}

function orderAgenda(orders){
 const days=new Map();
 for(const order of orders){
  const events=[[order.received,'Pedido recibido'],[order.start,'Inicio previsto'],[order.due,'Entrega prevista']];
  for(const [date,label] of events){
   if(!date)continue;
   if(!days.has(date))days.set(date,[]);
   days.get(date).push({label,order});
  }
 }
 return `<div class="orders-agenda" aria-label="Agenda por fecha">${[...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,events])=>`
  <section class="orders-day"><h3>${orderDate(date)}${date===today()?' · Hoy':''}</h3><ul class="list">
  ${events.map(({label,order})=>`<li class="between"><div><strong>${esc(orderDisplayName(order))}</strong><small>${label}${order.customer?' · '+esc(order.customer):''}</small></div>
   <div class="row">${orderStatus(order)}<button type="button" class="btn" data-order-id="${esc(order.id)}" aria-label="Ver pedido ${esc(orderDisplayName(order))}">Ver pedido</button></div></li>`).join('')}
  </ul></section>`).join('')}</div>`;
}

function orderHistory(order){
 return `<section class="order-history"><h3>Historial del pedido</h3><ol class="list">
  ${[...order.history].reverse().map(entry=>`<li><strong>${esc(entry.label)}</strong><small>${orderDate(today(new Date(entry.at)))} · ${saleTime.format(new Date(entry.at))}</small>
   ${entry.note?`<p>${esc(entry.note)}</p>`:''}</li>`).join('')}</ol></section>`;
}

function openOrderDialog(id){
 refreshStoredWorkspace();
 const order=(data.orders??[]).find(entry=>entry.id===id);
 if(id&&!order)return;
 orderDialog.innerHTML=`<header class="between"><h2 id="order-dialog-title">${order?'Detalle del pedido':'Nuevo pedido'}</h2>
  <button type="button" class="btn" data-order-close>Cerrar</button></header>
  <form id="order-editor" class="operation-form" data-order-edit="${esc(order?.id??'')}">
   <div class="orders-fields">
    <label>N.º de pedido <input readonly value="${esc(orderNumberLabel(order??{})||'Se asigna al guardar')}"></label>
    <label>Nombre del pedido (opcional) <input name="title" maxlength="100" value="${esc(order?.title??'')}"></label>
    <label>Cliente (opcional) <input name="customer" maxlength="100" value="${esc(order?.customer??'')}"></label>
    <label>Fecha de solicitud <input name="received" type="date" required value="${esc(order?.received??today())}"></label>
    <label>Inicio previsto <input name="start" type="date" value="${esc(order?.start??'')}"></label>
    <label>Entrega prevista <input name="due" type="date" value="${esc(order?.due??'')}"></label>
    <label>Etapa <select name="stage" required>${orderStageOptions(order?.stage??'received')}</select></label>
   </div>
   <fieldset class="order-items">
    <legend>Productos del pedido</legend>
    <div data-order-items>${order?.items?.length?order.items.map(orderItemFields).join(''):orderItemFields()}</div>
    <button type="button" class="btn" data-order-add-item>+ Agregar producto</button>
   </fieldset>
   <label>Detalle del pedido <textarea name="description" rows="3" maxlength="500">${esc(order?.description??'')}</textarea></label>
   ${order?'<label>Nota para el historial (opcional) <textarea name="historyNote" rows="2" maxlength="300"></textarea></label>':''}
   <div data-order-error role="alert"></div>
   <div><button class="btn primary">${order?'Guardar cambios':'Crear pedido'}</button></div>
  </form>${order?orderHistory(order):''}`;
 orderDialog.showModal();
 orderDialog.querySelector('[name=title]').focus();
}

app.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button)return;
 const metric=button.dataset.orderMetric;
 if(Object.hasOwn(orderMetrics,metric)){
  orderMetricFilter=orderMetricFilter===metric?'':metric;
  orderStageFilter=orderMetrics[orderMetricFilter]?.stage??'';
  orderView='list';
  render();
  app.querySelector('[data-order-metric="'+metric+'"]').focus();
  return;
 }
 if(button.hasAttribute('data-order-create'))openOrderDialog();
 if(button.dataset.orderId)openOrderDialog(button.dataset.orderId);
 if(button.dataset.orderView){
  orderView=button.dataset.orderView;
  render();
  app.querySelector('[data-order-view="'+orderView+'"]').focus();
 }
});

app.addEventListener('input',event=>{
 if(event.target.id!=='order-search')return;
 orderQuery=event.target.value;
 app.querySelector('#orders-results').innerHTML=orderResults();
});

app.addEventListener('change',event=>{
 if(event.target.id!=='order-stage-filter')return;
 orderStageFilter=event.target.value;
 orderMetricFilter='';
 render();
 app.querySelector('#order-stage-filter').focus();
});

orderDialog.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button)return;
 if(button.hasAttribute('data-order-close'))orderDialog.close();
 const items=orderDialog.querySelector('[data-order-items]');
 if(button.hasAttribute('data-order-add-item')){
  items.insertAdjacentHTML('beforeend',orderItemFields());
  items.lastElementChild.querySelector('[name=itemName]').focus();
 }
 if(button.hasAttribute('data-order-remove-item')){
  const line=button.closest('.order-item-line');
  const next=line.nextElementSibling??line.previousElementSibling;
  line.remove();
  (next?.querySelector('[name=itemName]')??orderDialog.querySelector('[data-order-add-item]')).focus();
 }
});

orderDialog.addEventListener('submit',handleWorkspaceAction(async event=>{
 const form=event.target;
 if(form.id!=='order-editor')return;
 event.preventDefault();
 const f=Object.fromEntries(new FormData(form));
 const error=text=>{orderDialog.querySelector('[data-order-error]').textContent=text};
 const items=[];
 for(const line of form.querySelectorAll('.order-item-line')){
  const name=line.querySelector('[name=itemName]').value.trim();
  const quantity=line.querySelector('[name=itemQuantity]').valueAsNumber;
  if(!name&&quantity===1)continue;
  if(!name||!Number.isInteger(quantity)||quantity<1||quantity>9999)
   return error('Completa el nombre y la cantidad de cada producto o quita la línea.');
  items.push({name,quantity});
 }
 const values={items,title:f.title.trim(),customer:f.customer.trim(),received:f.received,start:f.start,due:f.due,stage:f.stage,description:f.description.trim()};
 if(!values.title&&!values.customer&&!items.length&&!values.description)return error('Agrega un nombre, cliente, producto o detalle para identificar el pedido.');
 if(!Object.hasOwn(orderStages,values.stage))return error('Elige una etapa del pedido.');
 if((values.start&&values.start<values.received)||(values.due&&values.due<(values.start||values.received)))
  return error('Revisa las fechas. La solicitud debe ir antes del inicio y de la entrega.');
 refreshStoredWorkspace();
 const id=form.dataset.orderEdit;
 const orders=data.orders??=[];
 const at=new Date().toISOString();
 if(id){
  const current=orders.find(order=>order.id===id);
  if(!current)return error('Este pedido ya no está disponible.');
  const changes=[];
  if(current.stage!==values.stage)changes.push(orderStages[current.stage]+' → '+orderStages[values.stage]);
  const labels={received:'Solicitud',start:'Inicio previsto',due:'Entrega prevista'};
  for(const key of Object.keys(labels)){
   if(current[key]!==values[key])changes.push(labels[key]+': '+orderDate(current[key])+' → '+orderDate(values[key]));
  }
  if(current.title!==values.title||current.customer!==values.customer||current.description!==values.description)changes.push('Datos del pedido actualizados');
  if(JSON.stringify(current.items??[])!==JSON.stringify(items))changes.push('Productos del pedido actualizados');
  const note=f.historyNote.trim();
  if(!changes.length&&!note&&orderNumberLabel(current))return error('Haz un cambio o escribe una nota para guardar.');
  if(changes.length||note)(current.history??=[]).push({at,label:changes.join(' · ')||'Nota de seguimiento',note});
  Object.assign(current,values);
 }else{
  orders.push({...values,id:crypto.randomUUID(),createdAt:at,history:[{at,label:'Pedido creado · '+orderStages[values.stage]}]});
  orderQuery='';
  orderStageFilter='';
  orderMetricFilter='';
 }
 assignOrderNumbers(orders);
 message=(id?'Pedido actualizado. ':'Pedido creado. ')+await save();
 orderDialog.close();
 render();
}));
