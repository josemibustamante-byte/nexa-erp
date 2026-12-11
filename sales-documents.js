'use strict';

const saleDocumentTypes=['Boleta','Factura','Nota de crédito'];
const saleDocumentFiles=new Map();
const saleTime=new Intl.DateTimeFormat('es-CL',{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZone:'America/Santiago'});
const historyFilters={from:'',to:'',type:'',query:''};
const acceptedDocumentTypes=['application/pdf','image/jpeg','image/png','image/webp'];
const documentDb=new Promise((resolve,reject)=>{
 const request=indexedDB.open('nexa-sale-documents',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('documents',{keyPath:'saleId'});
 request.onsuccess=()=>resolve(request.result);
 request.onerror=()=>reject(request.error);
});

function refreshSalesHistory(){
 const results=app.querySelector('#sales-history-results');
 if(results)results.innerHTML=salesHistoryRows();
}

documentDb.then(db=>{
 const request=db.transaction('documents').objectStore('documents').getAll();
 request.onsuccess=()=>{
  for(const record of request.result)saleDocumentFiles.set(record.saleId,record);
  refreshSalesHistory();
 };
}).catch(()=>{});

function salesHistoryRows(){
 const {from,to,type,query}=historyFilters;
 if(from&&to&&from>to)return '<tr><td colspan="5">La fecha inicial debe ser anterior o igual a la final.</td></tr>';
 const matches=[...data.sales].reverse().filter(sale=>{
  const documentType=saleDocumentFiles.get(sale.id)?.type??sale.documentType;
  return (!from||sale.date>=from)&&(!to||sale.date<=to)&&(!type||type===documentType)&&
   (!query||sale.lines.some(line=>normalizeSaleText(line.name).includes(normalizeSaleText(query))));
 }).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt??'').localeCompare(a.createdAt??''));
 return matches.map(sale=>{
  const file=saleDocumentFiles.get(sale.id);
  const id=esc(sale.id);
  const detail=sale.lines.map(line=>line.qty+' × '+line.name).join(', ');
  const type=file?.type??sale.documentType??'Sin clasificar';
  return `<tr><td>${esc(sale.date)}<br><small>${sale.createdAt?saleTime.format(new Date(sale.createdAt)):'Sin hora registrada'}</small></td>${td(detail)}${td(sale.method)}${td(clp(sale.total))}<td>
   <div class="sale-document-type">${esc(type)}${file?' · '+esc(file.blob.name):''}</div>
   <div class="row sale-document-actions">${file?`<button class="btn" data-document-view="${id}">Ver</button><button class="btn" data-document-download="${id}">Descargar</button>`:''}
   <button class="btn" data-document-attach="${id}">${file?'Reemplazar':'Adjuntar'}</button></div></td></tr>`;
 }).join('')||'<tr><td colspan="5">No encontramos ventas con esos filtros.</td></tr>';
}

function salesHistory(){
 return `<section class="card operation-section"><h2>Ventas registradas</h2>
  <form id="sales-history-filters" class="sales-history-filters">
   <label>Desde <input type="date" name="from" value="${esc(historyFilters.from)}"></label>
   <label>Hasta <input type="date" name="to" value="${esc(historyFilters.to)}"></label>
   <label>Tipo de documento <select name="type"><option value="">Todos</option>${saleDocumentTypes.map(type=>`<option ${type===historyFilters.type?'selected':''}>${type}</option>`).join('')}</select></label>
   <label>Buscar producto <input type="search" name="query" value="${esc(historyFilters.query)}" placeholder="Ej. Entrada diaria"></label>
   <button type="button" class="btn" data-history-today>Hoy</button>
   <button type="reset" class="btn">Limpiar</button>
  </form>
  <div class="table-wrap" tabindex="0" role="region" aria-label="Ventas registradas"><table><thead><tr><th>Fecha y hora</th><th>Detalle</th><th>Medio de pago</th><th>Total</th><th>Respaldo del documento</th></tr></thead>
  <tbody id="sales-history-results">${salesHistoryRows()}</tbody></table></div>
  <dialog id="sale-document-dialog" class="sale-document-dialog" aria-label="Respaldo del documento"></dialog></section>`;
}

function showSaleDocument(action,id){
 const sale=data.sales.find(entry=>entry.id===id);
 if(!sale)return;
 const dialog=app.querySelector('#sale-document-dialog');
 const record=saleDocumentFiles.get(id);
 if(action==='attach'){
  const type=record?.type??sale.documentType;
  dialog.innerHTML=`<form id="sale-document-upload">
   <h2>Adjuntar respaldo</h2>
   <label>Tipo de documento <select name="type" required><option value="">Seleccionar</option>${saleDocumentTypes.map(option=>`<option ${option===type?'selected':''}>${option}</option>`).join('')}</select></label>
   <label>Archivo PDF o foto <input type="file" name="document" accept="${acceptedDocumentTypes.join(',')}" required></label>
   <small>Hasta 15 MB. Se guarda en este navegador.</small><p role="alert" class="finance-negative"></p>
   <div class="row"><button class="btn primary">Guardar respaldo</button><button type="button" class="btn" data-document-close>Cancelar</button></div>
  </form>`;
  dialog.dataset.saleId=id;
 }else{
  if(!record)return;
  const url=URL.createObjectURL(record.blob);
  if(action==='download'){
   const link=document.createElement('a');
   link.href=url;
   link.download=record.blob.name;
   link.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
   return;
  }
  dialog.innerHTML=`<div class="between"><h2>${esc(record.type)}</h2><button class="btn" data-document-close>Cerrar</button></div>
   <p class="sale-document-file-name">${esc(record.blob.name)}</p>${record.blob.type==='application/pdf'
   ?`<iframe src="${url}" title="Vista previa del PDF"></iframe>`
   :`<img src="${url}" alt="Respaldo de la venta">`}
   <a class="btn" href="${url}" download="${esc(record.blob.name)}">Descargar archivo</a>`;
  dialog.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
 }
 dialog.showModal();
}

app.addEventListener('input',event=>{
 if(event.target.form?.id!=='sales-history-filters')return;
 historyFilters[event.target.name]=event.target.value;
 refreshSalesHistory();
});
app.addEventListener('reset',event=>{
 if(event.target.id!=='sales-history-filters')return;
 event.preventDefault();
 for(const input of event.target.elements){
  if(!input.name)continue;
  input.value='';
  historyFilters[input.name]='';
 }
 refreshSalesHistory();
});
app.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button)return;
 const d=button.dataset;
 if(d.historyToday!==undefined){
  const form=button.form;
  historyFilters.from=form.elements.from.value=today();
  historyFilters.to=form.elements.to.value=today();
  refreshSalesHistory();
 }
 if(d.documentClose!==undefined)button.closest('dialog').close();
 if(d.documentAttach)showSaleDocument('attach',d.documentAttach);
 if(d.documentView)showSaleDocument('view',d.documentView);
 if(d.documentDownload)showSaleDocument('download',d.documentDownload);
});
app.addEventListener('submit',async event=>{
 const form=event.target;
 if(form.id==='sales-history-filters'){event.preventDefault();return;}
 if(form.id!=='sale-document-upload')return;
 event.preventDefault();
 const values=new FormData(form);
 const blob=values.get('document');
 const error=form.querySelector('[role=alert]');
 if(!acceptedDocumentTypes.includes(blob?.type)||blob.size>15*1024*1024){
  error.textContent='Selecciona un PDF, JPG, PNG o WEBP de hasta 15 MB.';
  return;
 }
 if(!saleDocumentTypes.includes(values.get('type')))return;
 const dialog=form.closest('dialog');
 const record={saleId:dialog.dataset.saleId,type:values.get('type'),blob};
 const submit=form.querySelector('button.primary');
 submit.disabled=true;
 try{
  const db=await documentDb;
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('documents','readwrite');
   tx.objectStore('documents').put(record);
   tx.oncomplete=resolve;
   tx.onerror=()=>reject(tx.error);
   tx.onabort=()=>reject(tx.error);
  });
  saleDocumentFiles.set(record.saleId,record);
  dialog.close();
  refreshSalesHistory();
 }catch{
  error.textContent='No se pudo guardar el archivo. Intenta nuevamente.';
  submit.disabled=false;
 }
});
