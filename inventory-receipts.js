'use strict';

const productSalePrice = product => product.price ?? Math.max(100, Math.ceil(product.cost * 1.6 / 100) * 100);
const inventoryMarginFormat = new Intl.NumberFormat('es-CL',{style:'percent',maximumFractionDigits:1});

function inventoryMargin(product){
 if(!Number.isFinite(product.cost))return '<small class="muted">Sin costo registrado</small>';
 const price=productSalePrice(product);
 const margin=(price-product.cost)/price;
 const label=margin<0?'Bajo costo':margin<.30?'Margen bajo':'Margen';
 return `<small class="inventory-margin ${margin<.30?'inventory-margin-warning':''}">${label} · ${inventoryMarginFormat.format(margin)}</small>`;
}

const goodsDialog=document.querySelector('#goods-receipt');
const goodsDocumentTypes=['Sin documento','Factura','Guía de despacho','Boleta','Otro'];
let goodsLines=[];
const goodsCost=lines=>lines.reduce((sum,line)=>sum+line.quantity*line.cost,0);

function inventoryMovementRecords(){
 const receipts=data.goodsReceipts??[];
 const receiptIds=new Set(receipts.map(receipt=>receipt.id));
 const purchases=receipts.flatMap(receipt=>receipt.lines.map(line=>({
  ...line,date:receipt.date,supplier:receipt.supplier,document:[receipt.documentType,receipt.documentNumber].filter(Boolean).join(' '),
  type:'in',purchase:true,amount:line.quantity*line.cost,note:receipt.note
 })));
 const otherMovements=(data.stockMovements??[]).filter(move=>!receiptIds.has(move.receiptId))
  .map(move=>({...move,purchase:Boolean(move.receiptId)}));
 return [...purchases,...otherMovements].sort((a,b)=>b.date.localeCompare(a.date));
}

function goodsReceiptHistory(){
 const movements=inventoryMovementRecords().filter(move=>move.purchase);
 return `<details class="card stock-movement-history"><summary>Historial de recepciones</summary>
 ${movements.length?`<div class="table-wrap" tabindex="0" role="region" aria-label="Historial de recepciones"><table>
 <thead><tr><th>Fecha</th><th>Producto</th><th>Proveedor</th><th>Tipo</th><th>Unidades</th><th>Factura</th><th>Monto</th></tr></thead>
 <tbody>${movements.map(move=>`<tr>${td(move.date.split('-').reverse().join('/'))}<td>${esc(move.product)}
  ${move.note?`<br><small class="stock-movement-note">${esc(move.note)}</small>`:''}</td>${td(move.supplier||'—')}
  ${td('Entrada por recepción')}${td(move.quantity)}
  ${td(move.document||'—')}${td(move.amount==null?'—':clp(move.amount))}</tr>`).join('')}</tbody></table></div>`:
 '<p>Aún no hay recepciones registradas.</p>'}</details>`;
}

function stockAdjustmentHistory(){
 const adjustments=inventoryMovementRecords().filter(move=>!move.purchase);
 return `<details class="card stock-movement-history"><summary>Historial de ajustes de stock</summary>
 ${adjustments.length?`<div class="table-wrap" tabindex="0" role="region" aria-label="Historial de ajustes de stock"><table>
 <thead><tr><th>Fecha</th><th>Producto</th><th>Ajuste</th><th>Unidades</th><th>Observación</th></tr></thead>
 <tbody>${adjustments.map(move=>`<tr>${td(move.date.split('-').reverse().join('/'))}${td(move.product)}
  ${td(stockAdjustmentLabels[move.type]??'—')}${td(move.quantity)}<td class="stock-movement-note">${esc(move.note||'—')}</td></tr>`).join('')}</tbody>
 </table></div>`:'<p>Aún no hay ajustes de stock registrados.</p>'}</details>`;
}

function stockKardex(){
 const byCode=new Map();
 const byName=new Map();
 for(const product of data.products){
  const row={product,purchases:0,sales:0,adjustments:0,waste:0};
  byCode.set(product.code,row);
  byName.set(product.name,byName.has(product.name)?null:row);
 }
 const findProduct=(code,name)=>code?byCode.get(code):byName.get(name);
 for(const move of inventoryMovementRecords()){
  const row=findProduct(move.code,move.product);
  if(!row)continue;
  if(move.purchase)row.purchases+=move.quantity;
  else if(move.type==='waste')row.waste+=move.quantity;
  else if(move.type==='in'||move.type==='out')row.adjustments+=(move.type==='in'?1:-1)*move.quantity;
 }
 for(const sale of data.sales){
  if(!isRecordedSale(sale)||sale.historicalImport||sale.creditOf||sale.documentType==='Nota de crédito'||sale.total<0)continue;
  for(const line of sale.lines){
   // Older tickets have names only. Services in those tickets never deducted inventory.
   if(!line.productCode&&plans.some(plan=>plan.name===line.name))continue;
   const row=findProduct(line.productCode,line.name);
   if(row)row.sales+=line.qty;
  }
 }
 return `<details class="card stock-movement-history"><summary>Movimiento de stock (Kardex)</summary>
 <div class="row kardex-search"><input type="search" id="kardex-query" aria-label="Buscar producto en Kardex" placeholder="Buscar producto por nombre o código" aria-controls="kardex-rows">
 <button type="button" class="btn" data-kardex-clear>Mostrar todos</button></div>
 <p><small>Saldo final = entradas o compras − salidas o ventas + ajustes netos − mermas. Las entradas incluyen el stock inicial. En productos antiguos, el saldo inicial se reconstruye con el stock actual y los movimientos disponibles.</small></p>
 <div class="table-wrap" tabindex="0" role="region" aria-label="Kardex de inventario"><table class="kardex-table">
 <thead><tr><th>Producto</th><th>Código del producto</th><th>Entradas o compras</th><th>Salidas o ventas</th><th>Ajustes</th><th>Mermas</th><th>Saldo final</th></tr></thead>
 <tbody id="kardex-rows">${[...byCode.values()].map(({product,purchases,sales,adjustments,waste})=>{
  const opening=product.openingStock??(product.stock-purchases+sales-adjustments+waste);
  const entries=opening+purchases;
  const balance=entries-sales+adjustments-waste;
  return `<tr data-kardex-product="${esc(normalizeSaleText(product.name+' '+product.code))}">${td(product.name)}${td(product.code)}${td(entries)}
   ${td(sales)}<td class="${adjustments<0?'kardex-loss':''}">${adjustments>0?'+'+adjustments:adjustments}</td>
   <td class="${waste>0?'kardex-loss':''}">${waste}</td><td><strong>${balance}</strong></td></tr>`;
 }).join('')||'<tr><td colspan="7">No hay productos registrados.</td></tr>'}
 <tr id="kardex-no-matches" hidden><td colspan="7">No hay productos que coincidan con la búsqueda.</td></tr></tbody></table></div></details>`;
}

app.addEventListener('input',event=>{
 if(event.target.id!=='kardex-query')return;
 const term=normalizeSaleText(event.target.value);
 const rows=[...app.querySelectorAll('[data-kardex-product]')];
 for(const row of rows)row.hidden=!row.dataset.kardexProduct.includes(term);
 app.querySelector('#kardex-no-matches').hidden=!rows.length||rows.some(row=>!row.hidden);
});
app.addEventListener('click',event=>{
 if(!event.target.closest('[data-kardex-clear]'))return;
 const input=app.querySelector('#kardex-query');
 input.value='';
 input.dispatchEvent(new Event('input',{bubbles:true}));
 input.focus();
});

function refreshGoodsLines(){
 goodsDialog.querySelector('tbody').innerHTML=goodsLines.map((line,index)=>`<tr>${td(line.quantity)}${td(line.product)}
  ${td(line.code)}${td(clp(line.cost))}${td(clp(line.quantity*line.cost))}
  <td><button type="button" class="btn" data-goods-line="${index}" aria-label="Quitar ${esc(line.product)}">Quitar</button></td></tr>`).join('')||
  '<tr><td colspan="6">Escanea o busca un producto para agregarlo.</td></tr>';
 const units=goodsLines.reduce((sum,line)=>sum+line.quantity,0);
 goodsDialog.querySelector('[data-goods-total]').textContent=units+' unidades · Costo total '+clp(goodsCost(goodsLines));
 goodsDialog.querySelector('[data-goods-save]').disabled=!goodsLines.length;
}

function openGoodsReceipt(){
 refreshStoredWorkspace();
 goodsLines=[];
 goodsDialog.innerHTML=`<div class="between"><h2 id="goods-receipt-title">Recibir productos</h2><button type="button" class="btn" data-goods-close>Cerrar</button></div>
 <form id="goods-details" class="goods-fields">
  <label>Proveedor<input name="supplier" maxlength="100" placeholder="Nombre del proveedor"></label>
  <label>Tipo de documento<select name="documentType">${options(goodsDocumentTypes)}</select></label>
  <label>Número de documento<input name="documentNumber" maxlength="30"></label>
  <label class="goods-note">Observación<textarea name="note" rows="2" maxlength="300"></textarea></label>
 </form>
 <form id="goods-line" class="goods-fields goods-line">
  <label>Producto o código<input name="lookup" list="goods-products" required autocomplete="off" placeholder="Escanea o escribe el código"></label>
  <datalist id="goods-products">${data.products.map(p=>`<option value="${esc(p.code)}">${esc(p.name)}</option>`).join('')}</datalist>
  ${field('Unidades','quantity','number','min="1" max="999999" value="1"')}
  ${field('Costo unitario (CLP)','cost','number','min="0" max="999999999"')}
  <button class="btn" type="submit">Agregar producto</button>
 </form>
 <div class="goods-error" role="alert"></div>
 <div class="table-wrap" tabindex="0" role="region" aria-label="Productos por recibir">
  <table><thead><tr><th>Unidades</th><th>Producto</th><th>Código</th><th>Costo unitario</th><th>Subtotal</th><th>Acción</th></tr></thead><tbody></tbody></table>
 </div>
 <div class="between goods-receipt-footer"><strong data-goods-total role="status"></strong>
  <button type="button" class="btn primary" data-goods-save>Finalizar recepción</button></div>`;
 refreshGoodsLines();
 goodsDialog.showModal();
 goodsDialog.querySelector('[name=lookup]').focus();
}

function goodsError(text){
 goodsDialog.querySelector('.goods-error').textContent=text;
}

function selectGoodsProduct(input){
 const term=normalizeSaleText(input.value);
 if(!term)return null;
 const exact=data.products.find(p=>p.code===input.value.trim());
 if(exact)return exact;
 const matches=data.products.filter(p=>normalizeSaleText(p.name).includes(term));
 return matches.length===1?matches[0]:null;
}

app.addEventListener('click',event=>{
 if(event.target.closest('[data-goods-open]'))openGoodsReceipt();
});

goodsDialog.addEventListener('keydown',event=>{
 const input=event.target;
 if(event.key!=='Enter'||input.name!=='lookup')return;
 event.preventDefault();
 const product=selectGoodsProduct(input);
 if(!product){goodsError('Código o producto no encontrado. Elige un producto de la lista o agrégalo primero en Inventario.');return;}
 input.value=product.code;
 input.form.elements.cost.value=product.cost;
 input.form.elements.quantity.select();
 goodsError('');
});
goodsDialog.addEventListener('change',event=>{
 if(event.target.name!=='lookup')return;
 const product=selectGoodsProduct(event.target);
 if(product)event.target.form.elements.cost.value=product.cost;
});
goodsDialog.addEventListener('submit',event=>{
 event.preventDefault();
 if(event.target.id!=='goods-line')return;
 const {lookup,quantity,cost}=event.target.elements;
 const product=selectGoodsProduct(lookup);
 if(!product){goodsError('Selecciona un producto registrado antes de agregar la línea.');return;}
 goodsLines.push({code:product.code,product:product.name,quantity:Number(quantity.value),cost:Number(cost.value)});
 refreshGoodsLines();
 event.target.reset();
 goodsError('');
 lookup.focus();
});

async function finishGoodsReceipt(){
 if(!goodsLines.length)return;
 if(goodsDialog.querySelector('[name=lookup]').value.trim()){goodsError('Agrega el producto que estás ingresando o limpia su código antes de finalizar.');return;}
 refreshStoredWorkspace();
 const products=new Map(data.products.map(product=>[product.code,product]));
 if(goodsLines.some(line=>!products.has(line.code))){goodsError('Uno de los productos ya no está disponible en Inventario.');return;}
 const details=Object.fromEntries(new FormData(goodsDialog.querySelector('#goods-details')));
 const receipt={
  id:crypto.randomUUID(),date:today(),supplier:details.supplier.trim(),
  documentType:details.documentType,documentNumber:details.documentNumber.trim(),note:details.note.trim(),lines:goodsLines
 };
 const movementNote=['Recepción de productos',receipt.supplier,
  receipt.documentNumber?`${receipt.documentType} ${receipt.documentNumber}`:'',receipt.note].filter(Boolean).join(' · ');
 const movements=data.stockMovements??=[];
 for(const line of goodsLines){
  const product=products.get(line.code);
  product.price=productSalePrice(product);
  product.stock+=line.quantity;
  product.cost=line.cost;
  movements.unshift({date:receipt.date,product:line.product,code:line.code,type:'in',quantity:line.quantity,note:movementNote,receiptId:receipt.id});
 }
 (data.goodsReceipts??=[]).unshift(receipt);
 message='Recepción registrada. '+await save();
 goodsLines=[];
 goodsDialog.close();
 render();
 app.querySelector('[data-goods-open]').focus();
}

goodsDialog.addEventListener('click',handleWorkspaceAction(async event=>{
 const button=event.target.closest('button');
 if(!button)return;
 if(button.hasAttribute('data-goods-close'))goodsDialog.close();
 if(button.hasAttribute('data-goods-save'))await finishGoodsReceipt();
 if(button.hasAttribute('data-goods-line')){
  goodsLines.splice(Number(button.dataset.goodsLine),1);
  refreshGoodsLines();
  goodsDialog.querySelector('[name=lookup]').focus();
 }
}));
