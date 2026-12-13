'use strict';

const productSalePrice = product => product.price ?? Math.max(100, Math.ceil(product.cost * 1.6 / 100) * 100);
const inventoryMarginFormat = new Intl.NumberFormat('es-CL',{style:'percent',maximumFractionDigits:1});

function inventoryMargin(product){
 const price=productSalePrice(product);
 const margin=(price-product.cost)/price;
 const label=margin<0?'Bajo costo':margin<.30?'Margen bajo':'Margen';
 return `<small class="inventory-margin ${margin<.30?'inventory-margin-warning':''}">${label} · ${inventoryMarginFormat.format(margin)}</small>`;
}

const goodsDialog=document.querySelector('#goods-receipt');
const goodsDocumentTypes=['Sin documento','Factura','Guía de despacho','Boleta','Otro'];
let goodsLines=[];
const goodsCost=lines=>lines.reduce((sum,line)=>sum+line.quantity*line.cost,0);

function goodsReceiptHistory(){
 const receipts=data.goodsReceipts??[];
 return `<details class="card stock-movement-history"><summary>Historial de recepciones</summary>
 ${receipts.length?receipts.map(receipt=>`<details class="goods-history-entry"><summary>${esc(receipt.date.split('-').reverse().join('/'))} ·
 ${esc(receipt.supplier||'Proveedor sin indicar')} · ${esc(receipt.documentType)} ${esc(receipt.documentNumber)} · ${clp(goodsCost(receipt.lines))}</summary>
 ${receipt.note?`<p class="stock-movement-note">${esc(receipt.note)}</p>`:''}
 <div class="table-wrap"><table><thead><tr><th>Código</th><th>Producto</th><th>Unidades</th><th>Costo unitario</th><th>Subtotal</th></tr></thead>
 <tbody>${receipt.lines.map(line=>`<tr>${td(line.code)}${td(line.product)}${td(line.quantity)}${td(clp(line.cost))}${td(clp(line.quantity*line.cost))}</tr>`).join('')}</tbody></table></div></details>`).join(''):
 '<p>Aún no hay recepciones registradas.</p>'}</details>`;
}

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

function finishGoodsReceipt(){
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
  movements.unshift({date:receipt.date,product:line.product,type:'in',quantity:line.quantity,note:movementNote,receiptId:receipt.id});
 }
 (data.goodsReceipts??=[]).unshift(receipt);
 goodsLines=[];
 message='Recepción registrada. '+save();
 goodsDialog.close();
 render();
 app.querySelector('[data-goods-open]').focus();
}

goodsDialog.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button)return;
 if(button.hasAttribute('data-goods-close'))goodsDialog.close();
 if(button.hasAttribute('data-goods-save'))finishGoodsReceipt();
 if(button.hasAttribute('data-goods-line')){
  goodsLines.splice(Number(button.dataset.goodsLine),1);
  refreshGoodsLines();
  goodsDialog.querySelector('[name=lookup]').focus();
 }
});
