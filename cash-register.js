'use strict';

const cashDenominations=[20000,10000,5000,2000,1000,500,100,50,10,5,1];
const cashOpening=date=>(data.cashOpenings??[]).find(entry=>entry.date===date);
const cashMoves=date=>(data.cashDrawerMoves??[]).filter(entry=>entry.date===date);

function cashSection(){
 const path=location.hash;
 if(path==='#ventas/apertura')return 'apertura';
 if(path==='#ventas/cierre')return 'cierre';
 return '';
}

function cashNavigation(){
 return `<div class="cash-subnav" aria-label="Opciones de caja">
  <a href="#ventas/apertura" ${cashSection()==='apertura'?'aria-current="page"':''}>Apertura de caja</a>
  <a href="#ventas/cierre" ${cashSection()==='cierre'?'aria-current="page"':''}>Cierre de caja</a></div>`;
}

function cashCount(form){
 const denominations=Object.fromEntries(cashDenominations.map(value=>[value,Number(form.elements['denom-'+value].value)]));
 const total=cashDenominations.reduce((sum,value)=>sum+value*denominations[value],0);
 return {denominations,total};
}

function cashCounter(label){
 return `<div class="table-wrap" tabindex="0" role="region" aria-label="${label}"><table class="cash-counter">
  <thead><tr><th scope="col">Denominación</th><th scope="col">Cantidad</th><th scope="col">Subtotal</th></tr></thead>
  <tbody>${cashDenominations.map(value=>`<tr><th scope="row">${value>=1000?'Billete':'Moneda'} de ${clp(value)}</th>
   <td><input type="number" min="0" max="9999" step="1" inputmode="numeric" name="denom-${value}" aria-label="Cantidad de ${clp(value)}" placeholder="0"></td>
   <td data-cash-subtotal="${value}">${clp(0)}</td></tr>`).join('')}</tbody>
  <tfoot><tr><th scope="row" colspan="2">${label}</th><td><strong data-cash-count role="status">${clp(0)}</strong></td></tr></tfoot>
 </table></div>`;
}

function cashOpeningPage(){
 const date=today(), opening=cashOpening(date);
 return heading('Apertura de caja','Cuenta el efectivo que dejarás como fondo inicial.', '<a class="btn" href="#ventas">Volver a Ventas</a>')+
  (closedToday()?'<section class="card"><p>La caja de hoy ya está cerrada.</p><a href="#ventas/cierre">Ver cierre de caja</a></section>':
   opening?`<section class="card"><h2>Caja abierta</h2><p>Fondo inicial: <strong>${clp(opening.total)}</strong></p>
    <p>${esc(opening.operator)} · ${saleTime.format(new Date(opening.createdAt))}</p><a class="btn primary" href="#ventas">Ir a Ventas</a></section>`:
   `<form id="open-cash" class="card operation-form"><label>Responsable<input name="operator" maxlength="80" required autocomplete="name"></label>
    ${cashCounter('Fondo inicial')}<div><button class="btn primary">Guardar apertura</button></div></form>`);
}

function cashClosingTotals(date){
 const expected=expectedPayments(date);
 const opening=cashOpening(date).total;
 const moves=cashMoves(date);
 const deposits=moves.reduce((sum,move)=>sum+Math.max(0,move.amount),0);
 const withdrawals=moves.reduce((sum,move)=>sum+Math.max(0,-move.amount),0);
 const cashSales=expected.Efectivo;
 expected.Efectivo=opening+cashSales+deposits-withdrawals;
 return {opening,cashSales,deposits,withdrawals,expected};
}

function cashDifference(amount){
 return amount===0?'Cuadra':(amount<0?'Faltan ':'Sobran ')+clp(Math.abs(amount));
}

function cashClosingPage(){
 const title=heading('Cierre de caja','Compara el efectivo contado y los pagos conciliados con lo registrado.', '<a class="btn" href="#ventas">Volver a Ventas</a>');
 const date=today(), closure=data.closures.find(entry=>entry.date===date);
 if(closure)return title+cashClosureHistory(date.slice(0,7));
 if(!cashOpening(date))return title+'<section class="card"><p>Primero registra la apertura de caja.</p><a class="btn primary" href="#ventas/apertura">Ir a Apertura</a></section>';
 const {opening,cashSales,deposits,withdrawals,expected}=cashClosingTotals(date);
 return title+`<div class="cards cash-summary">
  ${metric('Fondo inicial',clp(opening),'finanzas')}${metric('Ventas netas en efectivo',clp(cashSales),'ventas')}
  ${metric('Ingresos al cajón',clp(deposits),'finanzas')}${metric('Retiros del cajón',clp(withdrawals),'finanzas')}
  ${metric('Efectivo esperado',clp(expected.Efectivo),'finanzas')}</div>
  <form id="close-cash" class="card operation-form" data-expected-cash="${expected.Efectivo}">
   <label>Responsable<input name="operator" maxlength="80" required autocomplete="name"></label>
   ${cashCounter('Efectivo contado')}
   <p data-cash-difference role="status">${cashDifference(-expected.Efectivo)}</p>
   <h2>Conciliar otros medios de pago</h2>
   <div class="table-wrap" tabindex="0" role="region" aria-label="Pagos electrónicos"><table class="cash-counter">
    <thead><tr><th>Forma de pago</th><th>Esperado</th><th>Confirmado</th><th>Diferencia</th></tr></thead>
    <tbody>${Object.entries(expected).filter(([method])=>method!=='Efectivo').map(([method,amount])=>`<tr>${td(method)}${td(clp(amount))}
     <td><input type="number" min="-999999999" max="999999999" step="1" name="payment-${esc(method)}" aria-label="Monto confirmado en ${esc(method)}" data-payment-expected="${amount}" required ${amount===0?'value="0"':''}></td>
     <td data-payment-difference>—</td></tr>`).join('')}</tbody>
   </table></div>
   <div><button class="btn primary">Guardar cierre</button></div>
  </form>`;
}

function cashDrawerMoves(){
 const movements=cashMoves(today());
 return `<details class="card operation-section"><summary>Ingresos y retiros de efectivo</summary>
  <form id="move-cash" class="row operation-form">
   ${select('Movimiento','type','<option value="in">Ingreso al cajón</option><option value="out">Retiro del cajón</option>')}
   ${field('Monto (CLP)','amount','number','min="1" max="999999999" step="1"')}
   ${field('Motivo','reason','text','maxlength="120"')}<button class="btn primary">Registrar movimiento</button>
  </form>
  <ul class="list">${movements.map(move=>`<li class="between"><span>${esc(move.reason)}</span><strong>${clp(move.amount)}</strong></li>`).join('')}</ul>
 </details>`;
}

function cashClosureHistory(month){
 const closures=[...data.closures].filter(entry=>entry.date.startsWith(month+'-')).sort((a,b)=>b.date.localeCompare(a.date));
 return `<section class="card operation-section"><h2>Historial de cierres de caja</h2>
 ${closures.map(closure=>`<details class="goods-history-entry" ${cashSection()==='cierre'&&closure.date===today()?'open':''}><summary>
  ${esc(closure.date.split('-').reverse().join('/'))}${closure.operator?' · '+esc(closure.operator):''}
  · Diferencia en efectivo: ${clp(closure.counted.Efectivo-closure.expected.Efectivo)}</summary>
  ${closure.createdAt?`<p>Hora del cierre: ${saleTime.format(new Date(closure.createdAt))} · Fondo inicial: ${clp(closure.opening)}</p>`:''}
  <div class="table-wrap"><table><thead><tr><th>Forma de pago</th><th>Esperado</th><th>Contado o confirmado</th><th>Diferencia</th></tr></thead>
  <tbody>${Object.entries(closure.expected).map(([method,amount])=>`<tr>${td(method)}${td(clp(amount))}${td(clp(closure.counted[method]))}${td(clp(closure.counted[method]-amount))}</tr>`).join('')}</tbody></table></div>
 </details>`).join('')||'<p>Aún no hay cierres registrados para este mes.</p>'}</section>`;
}

app.addEventListener('input',event=>{
 const input=event.target,form=input.form;
 if(!form||!['open-cash','close-cash'].includes(form.id))return;
 if(input.name.startsWith('denom-')){
  const {denominations,total}=cashCount(form);
  const value=Number(input.name.slice(6));
  form.querySelector('[data-cash-subtotal="'+value+'"]').textContent=clp(value*denominations[value]);
  form.querySelector('[data-cash-count]').textContent=clp(total);
  if(form.id==='close-cash')form.querySelector('[data-cash-difference]').textContent=cashDifference(total-Number(form.dataset.expectedCash));
 }
 if(input.name.startsWith('payment-')){
  input.closest('tr').querySelector('[data-payment-difference]').textContent=input.value===''?'—':clp(Number(input.value)-Number(input.dataset.paymentExpected));
 }
});

app.addEventListener('submit',event=>{
 const form=event.target;
 if(!['open-cash','close-cash','move-cash'].includes(form.id))return;
 event.preventDefault();
 const notify=text=>{app.querySelector('#notice').textContent=text};
 refreshStoredWorkspace();
 const now=new Date(),date=today(now),createdAt=now.toISOString();
 if(closedToday())return notify('La caja de hoy ya está cerrada.');
 if(form.id==='move-cash'){
  if(!cashOpening(date))return notify('Primero abre la caja.');
  const reason=form.elements.reason.value.trim();
  if(!reason)return notify('Escribe el motivo del movimiento.');
  const amount=Number(form.elements.amount.value)*(form.elements.type.value==='in'?1:-1);
  if(amount<0&&cashClosingTotals(date).expected.Efectivo+amount<0)return notify('El retiro supera el efectivo esperado en caja.');
  (data.cashDrawerMoves??=[]).push({date,createdAt,amount,reason});
 }else{
  const operator=form.elements.operator.value.trim();
  if(!operator)return notify('Escribe el nombre del responsable.');
  const count=cashCount(form);
  if(form.id==='open-cash'){
   if(cashOpening(date))return notify('La caja de hoy ya está abierta.');
   (data.cashOpenings??=[]).push({date,createdAt,operator,...count});
  }else{
   if(!cashOpening(date))return notify('Primero abre la caja.');
   if(cart.length)return notify('Termina o vacía la venta pendiente antes de cerrar.');
   const {expected,opening}=cashClosingTotals(date);
   const methods=Object.keys(expected).filter(method=>method!=='Efectivo');
   if(expected.Efectivo!==Number(form.dataset.expectedCash)||methods.some(method=>Number(form.elements.namedItem('payment-'+method)?.dataset.paymentExpected)!==expected[method])){
    message='Los movimientos de caja cambiaron. Revisa los nuevos montos antes de cerrar.';
    render();
    return;
   }
   const counted={Efectivo:count.total,...Object.fromEntries(methods.map(method=>[method,Number(form.elements['payment-'+method].value)]))};
   const difference=Object.keys(expected).reduce((sum,method)=>sum+counted[method]-expected[method],0);
   data.closures.push({date,createdAt,operator,opening,expected,counted,difference,denominations:count.denominations});
  }
 }
 message=save();
 render();
});
