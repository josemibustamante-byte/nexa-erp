'use strict';

const saleDocumentTypes=['Boleta','Factura','Nota de crédito'];
const saleDocumentFiles=new Map();
const saleTime=new Intl.DateTimeFormat('es-CL',{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZone:'America/Santiago'});
const historyFilters={from:today(),to:today(),type:'',query:'',method:'',seller:'',recordedOnly:false};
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

function saleDiscountDetail(sale){
 return sale.discountPercent>0?'Descuento: '+sale.discountPercent.toLocaleString('es-CL')+' % · '+clp(sale.discountAmount):'';
}

function salesHistoryRows(){
 const {from,to,type,query,method,seller}=historyFilters;
 if(from&&to&&from>to)return '<tr><td colspan="6">La fecha inicial debe ser anterior o igual a la final.</td></tr>';
 const term=normalizeSaleText(query);
 const matches=[...data.sales].reverse().filter(sale=>{
  const documentType=saleDocumentFiles.get(sale.id)?.type??sale.documentType;
  return (!historyFilters.recordedOnly||isRecordedSale(sale))&&(!from||sale.date>=from)&&(!to||sale.date<=to)&&(!type||type===documentType)&&(!method||method===sale.method)&&
   (!seller||seller===(sale.seller||sale.operator))&&
   (!term||sale.lines.some(line=>normalizeSaleText(line.name).includes(term)||
    [line.productCode,line.code].some(code=>code&&normalizeSaleText(code).includes(term))));
 }).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt??'').localeCompare(a.createdAt??''));
 return matches.map(sale=>{
  const file=saleDocumentFiles.get(sale.id);
  const id=esc(sale.id);
  const detail=sale.lines.map(line=>line.qty+' × '+line.name).join(', ');
  const type=sale.historicalImport?'Importación histórica':file?.type??sale.documentType??'Sin clasificar';
  const summary=sale.monthlyAggregate?'<details><summary>Ver desglose del total mensual</summary><ul class="list">'+
   sale.lines.map(line=>'<li>'+esc(line.productCode?line.qty+' × '+line.name:line.name)+'</li>').join('')+'</ul></details>':esc(detail);
  const discount=saleDiscountDetail(sale);
  return `<tr><td>${esc(sale.date)}<br><small>${sale.monthlyAggregate?'Resumen mensual histórico':sale.createdAt?saleTime.format(new Date(sale.createdAt)):'Sin hora registrada'}</small></td><td>${summary}${sale.operator?`<br><small>Registró ${esc(sale.operator)}</small>`:''}${sale.seller?`<br><small>Vendedor: ${esc(sale.seller)}</small>`:''}${discount?`<br><small>${esc(discount)}</small>`:''}</td>${td(sale.method)}${td(clp(sale.total))}${td(type)}<td>
   ${sale.historicalImport?'<small>Sin comprobante individual</small>':`<div class="row sale-document-actions"><button class="btn" data-document-view="${id}">Ver</button>
   <button class="btn" data-document-download="${id}">Descargar</button></div>`}</td></tr>`;
 }).join('')||'<tr><td colspan="6">No encontramos ventas con esos filtros.</td></tr>';
}

function salesHistory(){
 const methods=[...new Set([...paymentMethods,...data.sales.map(sale=>sale.method).filter(Boolean)])];
 return `<section id="sales-history" class="card operation-section"><h2>Ventas registradas</h2>
  <form id="sales-history-filters" class="sales-history-filters">
   <label>Desde <input type="date" name="from" value="${esc(historyFilters.from)}"></label>
   <label>Hasta <input type="date" name="to" value="${esc(historyFilters.to)}"></label>
   <label>Tipo de documento <select name="type"><option value="">Todos</option>${saleDocumentTypes.map(type=>`<option ${type===historyFilters.type?'selected':''}>${type}</option>`).join('')}</select></label>
   <label>Buscar producto <input type="search" name="query" value="${esc(historyFilters.query)}" placeholder="Nombre o código"></label>
   <label>Forma de pago <select name="method"><option value="">Todas</option>${methods.map(method=>`<option ${method===historyFilters.method?'selected':''}>${esc(method)}</option>`).join('')}</select></label>
   <label>Vendedor <select name="seller"><option value="">Todos</option>
    ${saleSellers().map(name=>`<option ${name===historyFilters.seller?'selected':''}>${esc(name)}</option>`).join('')}
   </select></label>
   <button type="submit" class="btn primary">Aplicar filtros</button>
   <button type="reset" class="btn">Limpiar</button>
   ${historyFilters.recordedOnly?'<small>Sin registros de ejemplo</small>':''}
  </form>
  <div class="table-wrap" tabindex="0" role="region" aria-label="Ventas registradas"><table><thead><tr><th>Fecha y hora</th><th>Detalle</th><th>Medio de pago</th><th>Total</th><th>Tipo de documento</th><th>Respaldo</th></tr></thead>
  <tbody id="sales-history-results">${salesHistoryRows()}</tbody></table></div>
  <dialog id="sale-document-dialog" class="sale-document-dialog" aria-label="Respaldo del documento"></dialog></section>`;
}

function receiptNumber(sale){
 const type=sale.documentType;
 const salesThroughReceipt=data.sales.slice(0,data.sales.indexOf(sale)+1);
 const number=salesThroughReceipt.filter(entry=>entry.documentType===type).length;
 return String(number).padStart(2,'0');
}

function receiptImage(sale,type,number){
 const canvas=document.createElement('canvas');
 canvas.width=720;
 const context=canvas.getContext('2d');
 context.font='21px sans-serif';
 const details=sale.lines.flatMap(line=>{
  const text=line.qty+' × '+line.name+'  ·  '+clp(line.qty*line.price);
  const wrapped=[];
  let row='';
  for(const word of text.split(' ')){
   const next=row?row+' '+word:word;
   if(row&&context.measureText(next).width>630){wrapped.push(row);row=word;}
   else row=next;
  }
  return [...wrapped,row];
 });
 const discount=saleDiscountDetail(sale);
 if(discount)details.push(discount);
 canvas.height=360+details.length*32;
 context.fillStyle='#fff';
 context.fillRect(0,0,canvas.width,canvas.height);
 context.fillStyle='#087b76';
 context.fillRect(0,0,canvas.width,10);
 context.font='bold 32px sans-serif';
 context.fillText('Cangre Boulder',40,66);
 context.fillStyle='#10253b';
 context.font='bold 25px sans-serif';
 context.fillText('Comprobante interno · '+type,40,106);
 context.font='19px sans-serif';
 context.fillText(sale.date+(sale.createdAt?' · '+saleTime.format(new Date(sale.createdAt)):''),40,145);
 context.fillText('Medio de pago: '+sale.method,40,173);
 const label=saleDocumentTypes.includes(type)?'Número de '+type.toLocaleLowerCase('es-CL'):'Número de respaldo';
 context.fillText(label+': '+number,40,201,640);
 context.font='21px sans-serif';
 details.forEach((line,index)=>context.fillText(line,40,246+index*32,640));
 context.font='bold 27px sans-serif';
 context.fillText('Total: '+clp(sale.total),40,266+details.length*32);
 context.font='17px sans-serif';
 context.fillText('Respaldo de NEXA · Sin validez tributaria',40,canvas.height-33);
 return canvas.toDataURL('image/png');
}

function showSaleDocument(action,id){
 const sale=data.sales.find(entry=>entry.id===id);
 if(!sale)return;
 const dialog=app.querySelector('#sale-document-dialog');
 const record=saleDocumentFiles.get(id);
 const type=record?.type??sale.documentType??'Sin clasificar';
 const number=receiptNumber(sale);
 const url=record?URL.createObjectURL(record.blob):receiptImage(sale,type,number);
 const filename=record?.blob.name??'respaldo-'+type.toLocaleLowerCase('es-CL').replaceAll(' ','-')+'-'+number+'.png';
 if(action==='download'){
  const link=document.createElement('a');
  link.href=url;
  link.download=filename;
  link.click();
  if(record)setTimeout(()=>URL.revokeObjectURL(url),1000);
  return;
 }
 dialog.innerHTML=`<div class="between"><h2>Respaldo</h2><button class="btn" data-document-close>Cerrar</button></div>
  <p class="sale-document-file-name">${esc(type)}</p>${record?.blob.type==='application/pdf'
  ?`<iframe src="${url}" title="Vista previa del PDF"></iframe>`
  :`<img src="${url}" alt="Comprobante de la venta">`}
  <a class="btn" href="${url}" download="${esc(filename)}">Descargar archivo</a>`;
 if(record)dialog.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
 dialog.showModal();
}

app.addEventListener('reset',event=>{
 if(event.target.id!=='sales-history-filters')return;
 event.preventDefault();
 const wasRecordedOnly=historyFilters.recordedOnly;
 historyFilters.recordedOnly=false;
 if(wasRecordedOnly){
  Object.assign(historyFilters,{from:'',to:'',type:'',query:'',method:'',seller:''});
  render();
  return;
 }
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
 if(d.documentClose!==undefined)button.closest('dialog').close();
 if(d.documentView)showSaleDocument('view',d.documentView);
 if(d.documentDownload)showSaleDocument('download',d.documentDownload);
});
app.addEventListener('submit',event=>{
 if(event.target.id!=='sales-history-filters')return;
 event.preventDefault();
 Object.assign(historyFilters,Object.fromEntries(new FormData(event.target)));
 refreshSalesHistory();
});
