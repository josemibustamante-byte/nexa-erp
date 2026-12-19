'use strict';

const paymentMethods = ['Efectivo', 'Débito', 'Crédito', 'Transferencia'];
const quickEntries = [
 {code:'alto-normal',label:'Alto normal',name:'Entrada horario alto normal',price:7500},
 {code:'alto-sub25',label:'Alto Sub-25',name:'Entrada horario alto Sub-25',price:6500},
 {code:'bajo-normal',label:'Bajo normal',name:'Entrada horario bajo normal',price:5500},
 {code:'bajo-sub25',label:'Bajo Sub-25',name:'Entrada horario bajo Sub-25',price:4500}
];
const plans = [
 ...quickEntries.map(entry=>({...entry,type:'Pase',days:1,visits:1})),
 {code: 'entrada', name: 'Entrada diaria', price: 6500, type: 'Pase', days: 1, visits: 1},
 {code: 'mensual', name: 'Membresía mensual', price: 42000, type: 'Membresía', days: 30, visits: null},
 {code: 'cinco', name: 'Pase de cinco visitas', price: 27000, type: 'Pase', days: 60, visits: 5}
];
const team = ['Camila', 'Diego', 'Valentina', 'Felipe'];
const shiftNames = ['Apertura', 'Tarde', 'Cierre'];
function dateOffset(date, days) {
 const value = new Date(date + 'T12:00:00Z');
 value.setUTCDate(value.getUTCDate() + days);
 return value.toISOString().slice(0, 10);
}

if (!data.sales) {
 const sampleSales = [
  {id: 'sample-1', offset: -1, method: 'Tarjeta', name: 'Entrada diaria', qty: 6, price: 6500},
  {id: 'sample-2', offset: -2, method: 'Efectivo', name: 'Entrada diaria', qty: 4, price: 6500},
  {id: 'sample-3', offset: -3, method: 'Transferencia', name: 'Membresía mensual', qty: 2, price: 42000}
 ];
 data.sales = sampleSales.map(({id, offset, method, name, qty, price}) => ({
  id, date: dateOffset(today(), offset), method, total: qty * price, lines: [{name, qty, price}]
 }));
 data.movements.push(...data.sales.map(sale => ({
  name: 'Venta demo · ' + sale.lines[0].name, date: sale.date, amount: sale.total, saleId: sale.id
 })));
}
data.closures ??= [];
data.dismissedAlerts ??= [];
data.customers ??= [
 {id: 'demo-ana', name: 'Ana Rojas', passes: [{name: 'Membresía mensual', expires: dateOffset(today(), 3), visits: null}]},
 {id: 'demo-mateo', name: 'Mateo Silva', passes: [{name: 'Pase de cinco visitas', expires: dateOffset(today(), 22), visits: 3}]},
 {id: 'demo-javi', name: 'Javiera Mora', passes: [{name: 'Membresía mensual', expires: dateOffset(today(), -4), visits: null}]}
];
data.tasks.forEach((task, index) => {
 task[2] ??= team[index % team.length];
 task[3] ??= shiftNames[index === 0 ? 0 : index === data.tasks.length - 1 ? 2 : 1];
 task[4] ??= ['08:00', '12:00', '16:00', '21:00'][index % 4];
});


paths.clientes = 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M21 21v-2a4 4 0 0 0-3-4';
const operations = {ventas: salesPage, clientes: customersPage, clases: classesPage};
let cart = [];
let saleQuery = '';
let saleCustomer = '';
let saleMethod = '';
let saleDiscount=0;
let saleDocumentType = 'Boleta';
let saleSeller = '';
function saleSellers(){
 const known=sharedMember?['José Miguel','Pato',sharedMember.display_name]:team;
 return [...new Set([...known,...(data.cashOpenings??[]).map(entry=>entry.operator),...data.sales.flatMap(sale=>[sale.seller,sale.operator])].filter(Boolean))]
  .sort((a,b)=>a.localeCompare(b,'es-CL'));
}
function selectedSaleSeller(){
 return saleSeller||sharedMember?.display_name||activeCashOpening(today())?.operator||'';
}
let creditSource = '';
const normalizeSaleText = (value) => value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const sku = (key) => {
 if (key.startsWith('plan:')) return plans.find(p => p.code === key.slice(5));
 const product = data.products.find(p => p.code === key.slice(4));
 return product && {name: product.name, price: productSalePrice(product), product};
};
const settlementMethods = date => data.sales.some(sale => sale.date===date && sale.method==='Tarjeta')
 ? [...paymentMethods,'Tarjeta'] : paymentMethods;
const sumSaleTotals = sales => sales.reduce((sum, sale) => sum + sale.total, 0);
const expectedPayments = (date) => Object.fromEntries(settlementMethods(date).map(method => [
 method, sumSaleTotals(data.sales.filter(s => s.date === date && s.method === method))
]));
const saleTotal = () => cart.reduce((sum, line) => sum + sku(line.key).price * line.qty, 0);
const discountPercent=value=>Number.isInteger(value)&&value>=0&&value<=100;
const saleDiscountAmount=(subtotal,percent)=>Math.round(subtotal*percent/100);
function checkoutTotals(subtotal,percent){
 const discount=saleDiscountAmount(subtotal,percent);
 const total=subtotal-discount;
 const net=Math.round(total/1.19);
 return {discount,total,net,tax:total-net};
}
const options = (values) => values.map(value => `<option>${esc(value)}</option>`).join('');
const td = (value) => `<td>${esc(value)}</td>`;

function salesPage() {
 const section=cashSection();
 if(section==='historial')return cashJournalPage();
 const date = today();
 const expected = expectedPayments(date);
 const total = Object.values(expected).reduce((sum, value) => sum + value, 0);
 const checkout = activeCashOpening(date)?saleWorkspace():
  `<section class="card"><h2>Nueva venta</h2><p>Abre un turno de caja para registrar ventas.</p>
  <button type="button" class="btn primary" data-open-cash-panel>Abrir caja</button></section>`;
 return heading('Ventas y caja', 'Registra ventas y cuadra el efectivo del turno.') +
  `<div class="cards sales-metrics">${metric('Ventas registradas hoy', clp(total), 'ventas')}${paymentMethods.map(m => metric(m, clp(expected[m]), 'finanzas')).join('')}</div>
  ${cashOpeningPanel()}
  ${checkout}
  ${cashClosingPanel()}
  ${salesHistory()}`;
}

function saleCatalog() {
 const query=normalizeSaleText(saleQuery);
 if(!query)return '';
 const items=[
  ...data.products.map(p=>({key:'sku:'+p.code,code:p.code,name:p.name,category:p.category,price:sku('sku:'+p.code).price,stock:p.stock})),
  ...plans.map(p=>({key:'plan:'+p.code,code:p.code,name:p.name,category:p.type,price:p.price}))
 ];
 const matches=items.filter(item=>normalizeSaleText([item.name,item.code,item.category].join(' ')).includes(query));
 if(!matches.length)return '<p class="pos-empty">No encontramos artículos con esa búsqueda.</p>';
 return `<section><h3>Resultados de búsqueda</h3><div class="pos-search-list">${matches.map(item=>{
  const quantity=cart.find(line=>line.key===item.key)?.qty??0;
  const available=Math.min(999,item.stock??999)-quantity;
  const stockLabel=item.stock===0?'<span class="pos-stock-empty">Sin stock</span>':item.stock+' en stock';
  return `<div class="pos-search-result">
   <div class="pos-result-info"><strong>${esc(item.name)}</strong><small>${esc(item.category)}${item.stock===undefined?'':' · '+stockLabel}</small></div>
   <b>${clp(item.price)}</b>
   <button type="button" class="btn pos-add" data-add-item="${esc(item.key)}" aria-label="Añadir ${esc(item.name)}" ${available>0?'':'disabled'}>${available>0?'+ Añadir':item.stock===0?'Agotado':'Límite alcanzado'}</button>
  </div>`;
 }).join('')}</div></section>`;
}

function saleWorkspace() {
 const quantity = cart.reduce((sum, line) => sum + line.qty, 0);
 const isCredit=saleDocumentType==='Nota de crédito';
 const sources=creditableSales();
 const creditSale=sources.find(sale=>sale.id===creditSource);
 const subtotal=isCredit?(creditSale?.total??0):saleTotal();
 const totals=checkoutTotals(subtotal,isCredit?0:saleDiscount);
 const paymentChoices=paymentMethods;
 return `<div class="pos-layout"><section class="card pos-catalog">
  <div class="between"><h2>Nueva venta</h2><button type="button" class="btn pos-cart-link" data-show-cart>Ver carrito (${quantity})</button></div>
  <label class="pos-search">Buscar artículos
   <input id="sale-search" type="search" placeholder="Busca un producto, pase o código" value="${esc(saleQuery)}">
  </label>
  <small class="pos-scan-help">Escanea un código aquí. Si el lector no envía Enter, presiónalo tú.</small>
  <div id="sale-catalog">${saleCatalog()}</div>
 </section>
 <section class="card pos-checkout" tabindex="-1">
  <div class="between pos-checkout-heading"><h2>Carrito de venta</h2>${badge(quantity + (quantity === 1 ? ' artículo' : ' artículos'))}</div>
  ${cart.length ? `<ul class="list pos-lines">${cart.map(({key, qty}, index) => {
   const item = sku(key);
   const name = esc(item.name);
   return `<li><div class="between"><strong>${name}</strong><b>${clp(qty * item.price)}</b></div>
    <div class="between"><small>${clp(item.price)} c/u</small><div class="pos-quantity">
     <button type="button" class="btn" data-decrease-item="${index}" aria-label="Restar una unidad de ${name}">−</button>
     <span aria-label="Cantidad">${qty}</span>
     <button type="button" class="btn" data-add-item="${esc(key)}" aria-label="Sumar una unidad de ${name}" ${qty >= Math.min(999, item.product?.stock ?? 999) ? 'disabled' : ''}>+</button>
     <button type="button" class="btn pos-remove" data-remove-line="${index}" aria-label="Quitar ${name}">Quitar</button>
    </div></div></li>`;
  }).join('')}</ul>` : `<div class="pos-empty">${icon('ventas')}<strong>Tu carrito está vacío</strong><span>Elige un artículo para empezar.</span></div>`}
  <form id="checkout" class="operation-form" data-cash-turn="${esc(activeCashOpening(today())?.id??'')}">
   <div class="checkout-document-seller">
   <label>Tipo de documento <select name="documentType">${saleDocumentTypes.map(type => `<option ${type===saleDocumentType?'selected':''}>${type}</option>`).join('')}</select></label>
   <label>Vendedor <select name="seller" required><option value="">Selecciona vendedor</option>
    ${saleSellers().map(name=>`<option ${name===selectedSaleSeller()?'selected':''}>${esc(name)}</option>`).join('')}
   </select></label></div>
   ${isCredit?`<label>Venta original <select name="creditSource" required><option value="">Seleccionar venta</option>
    ${sources.map(sale=>`<option value="${esc(sale.id)}" ${creditSource===sale.id?'selected':''}>${esc(sale.date)} · ${esc(sale.lines.map(line=>line.name).join(', '))} · ${clp(sale.total)}</option>`).join('')}</select></label>
    <small>Registra el ajuste completo. Devuelve stock o ajusta pases por separado si corresponde.</small>`:''}
   <fieldset class="pos-payment"><legend>${isCredit?'Medio de devolución':'Medio de pago'}</legend><div>
    ${paymentChoices.map(method => `<label><input type="radio" name="method" value="${method}" required ${saleMethod === method ? 'checked' : ''}><span>${method}</span></label>`).join('')}
   </div></fieldset>
   ${isCredit?'':`<label>Cliente (opcional)
    <select name="customer"><option value="">Venta sin cliente</option>
    ${data.customers.map(c => `<option value="${esc(c.id)}" ${saleCustomer === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
   </label>
   <label>Descuento (%) <input name="discount" type="number" min="0" max="100" step="1" value="${saleDiscount}"></label>`}
   <div class="pos-totals">
    ${isCredit?'':`<div class="between"><span>Subtotal</span><strong>${clp(subtotal)}</strong></div>
    <div class="between"><span>Descuento</span><strong data-checkout-total="discount">${clp(totals.discount)}</strong></div>`}
    <div class="between"><span>Total neto</span><strong data-checkout-total="net">${clp(totals.net)}</strong></div>
    <div class="between"><span>IVA (19%)</span><strong data-checkout-total="tax">${clp(totals.tax)}</strong></div>
    <div class="between pos-total"><span>${isCredit?'Total a devolver':'Total a cobrar'}</span><strong data-checkout-total="total">${clp(totals.total)}</strong></div>
   </div>
   <button class="btn primary pos-confirm" ${(isCredit?creditSale:cart.length)?'':'disabled'}>${isCredit?'Registrar nota de crédito':'Confirmar venta'}</button>
  </form>
 </section></div>`;
}

function passState(pass) {
 if (pass.expires < today()) return 'Vencido';
 if (pass.visits === 0) return 'Sin visitas';
 return pass.expires <= dateOffset(today(), 7) ? 'Por vencer' : 'Vigente';
}

function customersPage() {
 return heading('Clientes y membresías', 'Revisa vigencia y visitas disponibles.') +
  `<section class="card"><h2>Nuevo cliente</h2><form id="add-customer" class="row">${field('Nombre', 'name', 'text', 'maxlength="80"')}<button class="btn primary">Agregar cliente</button></form></section>
  <section class="card operation-section"><h2>Registro de clientes</h2><div class="table-wrap"><table><thead><tr><th>Cliente</th><th>Plan</th><th>Vencimiento</th><th>Visitas</th><th>Estado</th><th>Acción</th></tr></thead><tbody>
  ${data.customers.flatMap(c => c.passes.length ? c.passes.map((p, i) => {
   const status = passState(p);
   return `<tr>${td(c.name)}${td(p.name)}${td(p.expires)}${td(p.visits ?? 'Ilimitadas')}<td>${badge(status, status !== 'Vigente')}</td><td>${p.visits > 0 && p.expires >= today() ? `<button class="btn" data-visit="${esc(c.id)}" data-pass="${i}">Usar visita</button>` : ''}</td></tr>`;
  }) : [`<tr>${td(c.name)}<td colspan="5">Sin pase o membresía</td></tr>`]).join('')}</tbody></table></div></section>`;
}

function creditableSales(){
 const credited=new Set(data.sales.map(sale=>sale.creditOf));
 return data.sales.filter(sale=>sale.total>0&&!credited.has(sale.id)).sort((a,b)=>b.date.localeCompare(a.date));
}

async function registerCredit(form){
 if(!paymentMethods.includes(form.method))return 'Selecciona el medio de devolución.';
 const sale=creditableSales().find(entry=>entry.id===form.creditSource);
 if(!sale)return 'Selecciona una venta que todavía no tenga nota de crédito.';
 const id=globalThis.crypto.randomUUID();
 const createdAt=new Date().toISOString();
 const date=today(new Date(createdAt));
 data.sales.push({id,date,createdAt,cashTurnId:activeCashOpening(date)?.id,operator:sharedMember?.display_name,seller:form.seller,total:-sale.total,method:form.method,customer:sale.customer,
  documentType:'Nota de crédito',creditOf:sale.id,lines:sale.lines,discountPercent:sale.discountPercent,discountAmount:sale.discountAmount});
 data.movements.push({name:'Nota de crédito · '+sale.lines.map(line=>line.name).join(', '),date,amount:-sale.total,saleId:id});
 const saved=await save();
 creditSource='';
 saleDocumentType='Boleta';
 saleMethod='';
 return 'Nota de crédito registrada por '+clp(sale.total)+'. '+saved;
}

async function registerSale(form) {
 if (!activeCashOpening(today())) return 'Abre la caja antes de registrar una venta.';
 if(!saleSellers().includes(form.seller))return 'Selecciona el vendedor.';
 if(form.documentType==='Nota de crédito')return registerCredit(form);
 if (!cart.length || !paymentMethods.includes(form.method)) return 'Completa la venta.';
 const customer = data.customers.find(c => c.id === form.customer);
 const lines = cart.map(line => ({...line, item: sku(line.key)}));
 if (lines.some(l => !l.item || (l.item.product && l.qty > l.item.product.stock))) return 'Hay productos sin stock suficiente.';
 const createdAt = new Date().toISOString();
 const date = today(new Date(createdAt));
 const percent=Number(form.discount??0);
 if(!discountPercent(percent))return 'Ingresa un descuento entero entre 0 y 100 %.';
 const {discount,total}=checkoutTotals(saleTotal(),percent);
 const id = globalThis.crypto.randomUUID();
 for (const {item, qty} of lines) {
  if (item.product) item.product.stock -= qty;
  else if(customer) for (let i = 0; i < qty; i++) customer.passes.push({
   name: item.name, expires: dateOffset(date, item.days - 1), visits: item.visits
  });
 }
 let runningSubtotal=0;
 const saleLines=lines.map(({item,qty})=>{
  const previousDiscount=saleDiscountAmount(runningSubtotal,percent);
  runningSubtotal+=item.price*qty;
  return {name:item.name,code:item.product?.code??item.code,price:item.price,qty,discountAmount:saleDiscountAmount(runningSubtotal,percent)-previousDiscount,
   ...(item.product?{productCode:item.product.code,productCategory:item.product.category,unitCost:item.product.cost}:{})};
 });
 data.sales.push({id,date,createdAt,cashTurnId:activeCashOpening(date)?.id,operator:sharedMember?.display_name,seller:form.seller,total,method:form.method,discountPercent:percent,discountAmount:discount,
  documentType:saleDocumentTypes.includes(form.documentType)?form.documentType:'Boleta',customer:customer?.id,lines:saleLines});
 data.movements.push({name: 'Venta · ' + lines.map(l => l.item.name).join(', '), date, amount: total, saleId: id});
 const saved=await save();
 cart = [];
 saleDiscount=0;
 saleCustomer = '';
 saleMethod = '';
 saleDocumentType = 'Boleta';
 saleQuery = '';
 return 'Venta registrada por ' + clp(total) + '. ' + saved;
}

async function operationSubmit(event) {
 const id = event.target.id;
 if (!['checkout', 'add-customer', 'add-task'].includes(id)) return;
 event.preventDefault();
 const f = Object.fromEntries(new FormData(event.target));
 if (id === 'checkout') {
  const displayedTotal=saleTotal();
  refreshStoredWorkspace();
  const active=activeCashOpening(today());
  if(active&&(active.id??'')!==event.target.dataset.cashTurn){
   message='El turno de caja cambió. Revisa el carrito antes de volver a confirmar.';
  }else{
   message=f.documentType!=='Nota de crédito'&&saleTotal()!==displayedTotal
    ?'Cambió el precio de un artículo en otra pestaña. Revisa el total antes de confirmar.'
    :await registerSale(f);
  }
 }
 if (id === 'add-customer' && f.name.trim()) {
  data.customers.push({id: globalThis.crypto.randomUUID(), name: f.name.trim(), passes: []});
  message = await save();
 }
 if (id === 'add-task' && f.name.trim()) {
  data.tasks.push([f.name.trim(), false, f.assignee, f.shift, f.time]);
  message = await save();
 }
 render();
}

function addSaleItem(key){
 if(!activeCashOpening(today())||saleDocumentType==='Nota de crédito')return false;
 const item=sku(key);
 const line=cart.find(entry=>entry.key===key);
 const current=line?.qty??0;
 if(!item||current>=Math.min(999,item.product?.stock??999))return false;
 if(line)line.qty++;
 else cart.push({key,qty:1});
 message=item.name+' agregado al carrito.';
 return true;
}

async function operationClick(event) {
 const d = event.target.closest('button')?.dataset;
 if (!d) return;
 if (d.showCart !== undefined) app.querySelector('.pos-checkout').focus();
 if(d.addItem&&addSaleItem(d.addItem)){
  render();
  const buttons = [...app.querySelectorAll('[data-add-item]')];
  buttons.find(button => button.dataset.addItem === d.addItem && !button.disabled)?.focus();
 }
 if (d.decreaseItem !== undefined) {
  const index = Number(d.decreaseItem);
  const line = cart[index];
  if (line.qty === 1) cart.splice(index, 1);
  else line.qty--;
  render();
  app.querySelector('[data-decrease-item="' + index + '"]')?.focus();
 }
 if (d.removeLine !== undefined) {
  cart.splice(Number(d.removeLine), 1);
  render();
 }
 if (d.visit) {
  const p = data.customers.find(c => c.id === d.visit)?.passes[Number(d.pass)];
  if (p?.visits > 0 && p.expires >= today()) {
   p.visits--;
   message = await save();
   render();
  }
 }
 if (d.resolve) {
  if (!data.dismissedAlerts.includes(d.resolve)) data.dismissedAlerts.push(d.resolve);
  message = await save();
  render();
 }
}

function operationalAlerts() {
 const stock = stockRisk().map(p => `<li class="between"><div><strong>${esc(p.name)}</strong><small> · ${p.stock} disponibles, mínimo ${p.min}</small></div><button class="btn" data-replenish="${esc(p.code)}">Reponer stock</button></li>`);
 const memberships = data.customers.flatMap(c => c.passes
  .filter(p => passState(p) === 'Por vencer')
  .map(p => `<li class="between"><span>${esc(c.name)} · ${esc(p.name)} vence el ${esc(p.expires)}</span><a href="#clientes">Ver cliente</a></li>`));
 const delivery = data.dismissedAlerts.includes('delivery') ? '' : '<li class="between"><span>Entrega de cafetería a las 16:00</span><button class="btn" data-resolve="delivery">Marcar recibida</button></li>';
 return `<ul class="list">${[...stock, ...memberships, delivery].join('') || '<li>No hay alertas de stock, membresías ni entregas.</li>'}</ul>`;
}

function operationalTasks() {
 return `<section class="card operation-section"><h2>Asignar tarea por turno</h2><form class="row operation-form" id="add-task">
 ${field('Tarea', 'name', 'text', 'maxlength="80"')}${select('Responsable', 'assignee', options(team))}
 ${select('Turno', 'shift', options(shiftNames))}${field('Hora', 'time', 'time')}
 <button class="btn primary">Asignar tarea</button></form></section>`;
}

app.addEventListener('keydown',event=>{
 if(event.target.id!=='sale-search'||event.key!=='Enter'||event.repeat)return;
 event.preventDefault();
 const code=event.target.value.trim();
 if(!code)return;
 const product=data.products.find(item=>item.code===code);
 if(!product){
  message='No encontramos un producto con ese código. Regístralo en Inventario o agrégalo desde los resultados.';
  app.querySelector('#notice').textContent=message;
  event.target.select();
  return;
 }
 if(!addSaleItem('sku:'+product.code)){
  message=saleDocumentType==='Nota de crédito'?'Cambia a boleta o factura para agregar productos.':'No queda stock disponible para agregar otra unidad.';
  app.querySelector('#notice').textContent=message;
  event.target.select();
  return;
 }
 saleQuery='';
 render();
 app.querySelector('#sale-search').focus();
});
app.addEventListener('input', event => {
 if (event.target.id !== 'sale-search') return;
 saleQuery = event.target.value;
 app.querySelector('#sale-catalog').innerHTML = saleCatalog();
});
app.addEventListener('input',event=>{
 const input=event.target;
 if(input.form?.id!=='checkout'||input.name!=='discount'||!input.validity.valid)return;
 saleDiscount=Number(input.value);
 const totals=checkoutTotals(saleTotal(),saleDiscount);
 for(const value of input.form.querySelectorAll('[data-checkout-total]')){
  value.textContent=clp(totals[value.dataset.checkoutTotal]);
 }
});
app.addEventListener('change', event => {
 if (event.target.form?.id !== 'checkout') return;
 if (event.target.name === 'seller') saleSeller = event.target.value;
 if (event.target.name === 'customer') saleCustomer = event.target.value;
 if(event.target.name==='documentType'||event.target.name==='creditSource'){
  const name=event.target.name;
  if(name==='documentType')saleDocumentType=event.target.value;
  else creditSource=event.target.value;
  render();
  app.querySelector('#checkout [name="'+name+'"]').focus();
 }
 if (event.target.name === 'method') saleMethod = event.target.value;
});
app.addEventListener('submit', handleWorkspaceAction(operationSubmit));
app.addEventListener('click', handleWorkspaceAction(operationClick));

paths.clases = 'M4 5h16v15H4z M8 3v4 M16 3v4 M4 10h16 M8 16l2-3 2 2 2-3 3 4';
const classLevels = ['Principiante', 'Intermedio', 'Infantil'];
data.classes ??= [
 {id: 'intro', name: 'Iniciación al boulder', level: 'Principiante', instructor: 'Camila', date: dateOffset(today(), 1), time: '18:00', capacity: 8, attendees: ['demo-ana', 'demo-mateo']},
 {id: 'technique', name: 'Técnica de pies y equilibrio', level: 'Intermedio', instructor: 'Diego', date: dateOffset(today(), 2), time: '19:00', capacity: 6, attendees: ['demo-mateo']},
 {id: 'kids', name: 'Boulder infantil', level: 'Infantil', instructor: 'Valentina', date: dateOffset(today(), 3), time: '11:00', capacity: 8, attendees: []}
];

const classStarted = (lesson) => {
 const time = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit'
 }).format(new Date());
 return lesson.date < today() || (lesson.date === today() && lesson.time <= time);
};

function classesPage() {
 const lessons = [...data.classes].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
 const upcoming = lessons.filter(lesson => !classStarted(lesson));
 const free = upcoming.reduce((sum, lesson) => sum + lesson.capacity - lesson.attendees.length, 0);
 return heading('Clases', 'Agenda de escalada, cupos e inscripciones de Cangre Boulder.') +
  `<div class="cards">${metric('Próximas clases', upcoming.length, 'clases')}${metric('Inscripciones próximas', upcoming.reduce((sum, l) => sum + l.attendees.length, 0), 'clientes')}${metric('Cupos disponibles', free, 'clases')}</div>
  <details class="card"><summary>Programar clase</summary><form id="add-class" class="row operation-form">
  ${field('Nombre de la clase', 'name', 'text', 'maxlength="80"')}${select('Nivel', 'level', options(classLevels))}
  ${select('Instructor', 'instructor', options(team))}${field('Fecha', 'date', 'date', 'min="' + today() + '"')}${field('Hora', 'time', 'time')}
  ${field('Cupos', 'capacity', 'number', 'min="1" max="100" value="8"')}<button class="btn primary">Guardar clase</button></form></details>
  <div class="class-grid operation-section">${lessons.map(classCard).join('')}</div>`;
}

function classCard(lesson) {
 const started = classStarted(lesson);
 const free = lesson.capacity - lesson.attendees.length;
 const customers = data.customers.filter(c => !lesson.attendees.includes(c.id));
 return `<section class="card class-card">
  <div class="between">${icon('clases')}${badge(started ? 'Horario pasado' : free ? free + ' cupos libres' : 'Sin cupos', !started && !free)}</div>
  <h2>${esc(lesson.name)}</h2>
  <p class="muted">${esc(lesson.level)} · ${esc(lesson.instructor)}</p>
  <p><strong>${esc(lesson.date.split('-').reverse().join('/'))} · ${esc(lesson.time)}</strong></p>
  <progress value="${lesson.attendees.length}" max="${lesson.capacity}" aria-label="Cupos ocupados"></progress>
  <small>${lesson.attendees.length} de ${lesson.capacity} inscritos</small>
  <ul class="list">${lesson.attendees.map(id => {
   const name = data.customers.find(c => c.id === id)?.name ?? 'Cliente';
   return `<li class="between"><span>${esc(name)}</span>${started ? '' : `<button class="btn" data-cancel-class="${esc(lesson.id)}" data-customer="${esc(id)}" aria-label="Quitar a ${esc(name)}">Quitar</button>`}</li>`;
  }).join('')}</ul>
  ${!started && free && customers.length ? `<form class="operation-form" data-enroll-class="${esc(lesson.id)}">
  ${select('Cliente', 'customer', customers.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join(''))}
  <button class="btn primary">Inscribir</button></form>` : ''}</section>`;
}

app.addEventListener('submit', handleWorkspaceAction(async event => {
 const form = event.target;
 if (form.id !== 'add-class' && !form.dataset.enrollClass) return;
 event.preventDefault();
 const values = Object.fromEntries(new FormData(form));
 if (form.id === 'add-class') {
  const lesson = {...values, name: values.name.trim(), capacity: Number(values.capacity), attendees: []};
  if (!lesson.name || classStarted(lesson)) {
   message = 'Ingresa un nombre y un horario futuro.';
   app.querySelector('#notice').textContent = message;
   return;
  }
  lesson.id = globalThis.crypto.randomUUID();
  data.classes.push(lesson);
 } else {
  const lesson = data.classes.find(c => c.id === form.dataset.enrollClass);
  if (!lesson || classStarted(lesson) || lesson.attendees.length >= lesson.capacity ||
   lesson.attendees.includes(values.customer) || !data.customers.some(c => c.id === values.customer)) {
   message = 'El cliente o el cupo ya no está disponible.';
   render();
   return;
  }
  lesson.attendees.push(values.customer);
 }
 message = await save();
 render();
}));

app.addEventListener('click', handleWorkspaceAction(async event => {
 const action = event.target.closest('[data-cancel-class]')?.dataset;
 if (!action) return;
 const lesson = data.classes.find(c => c.id === action.cancelClass);
 if (!lesson || classStarted(lesson)) return;
 lesson.attendees = lesson.attendees.filter(id => id !== action.customer);
 message = await save();
 render();
}));

startSharedWorkspace();
