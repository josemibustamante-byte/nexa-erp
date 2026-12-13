'use strict';

const cashDenominations=[20000,10000,5000,2000,1000,500,100,50,10,5,1];
const cashOpening=date=>(data.cashOpenings??[]).find(entry=>entry.date===date);
const cashMoves=date=>(data.cashDrawerMoves??[]).filter(entry=>entry.date===date);

function cashSection(){
 const path=location.hash;
 if(path==='#ventas/apertura')return 'apertura';
 if(path==='#ventas/cierre')return 'cierre';
 if(path==='#ventas/historial')return 'historial';
 return '';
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

const cashDate=date=>date.split('-').reverse().join('/');
const cashTime=entry=>entry?.createdAt?saleTime.format(new Date(entry.createdAt)):'—';

function cashOpeningPanel(){
 const date=today(),opening=cashOpening(date);
 const isOpen=cashSection()==='apertura'||app.querySelector('#cash-opening')?.open;
 const state=opening?`<span class="cash-panel-meta">${cashDate(date)} · ${cashTime(opening)} · ${esc(opening.operator)} · Fondo ${clp(opening.total)}</span>`:'';
 return `<details id="cash-opening" class="card cash-panel" ${isOpen?'open':''}><summary><strong>Apertura de caja</strong>${state}</summary>
  ${opening?`<dl class="cash-opening-data"><div><dt>Fecha</dt><dd>${cashDate(date)}</dd></div>
   <div><dt>Hora</dt><dd>${cashTime(opening)}</dd></div><div><dt>Responsable</dt><dd>${esc(opening.operator)}</dd></div>
   <div><dt>Fondo inicial</dt><dd>${clp(opening.total)}</dd></div></dl>`:
   closedToday()?'<p>La caja de hoy ya está cerrada.</p>':
   `<form id="open-cash" class="operation-form"><p><strong>Fecha:</strong> ${cashDate(date)}. La hora se registra al guardar.</p>
    <label>Responsable<input name="operator" maxlength="80" required autocomplete="name"></label>
    ${cashCounter('Fondo inicial')}<div><button class="btn primary">Guardar apertura</button></div></form>`}
 </details>`;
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

function cashClosingPanel(){
 const date=today(),closure=data.closures.find(entry=>entry.date===date);
 const isOpen=cashSection()==='cierre'||app.querySelector('#cash-closing')?.open;
 const title=`<details id="cash-closing" class="card operation-section cash-panel" ${isOpen?'open':''}><summary><strong>Cierre de caja</strong>
  ${closure?`<span class="cash-panel-meta">Cerrada · ${cashDifference(closure.counted.Efectivo-closure.expected.Efectivo)}</span>`:''}</summary>`;
 if(closure)return title+cashClosureDetails(closure,true)+'</details>';
 if(!cashOpening(date))return title+'<p>Primero registra la apertura de caja.</p><a class="btn" href="#ventas/apertura">Ir a Apertura</a></details>';
 const {opening,cashSales,deposits,withdrawals,expected}=cashClosingTotals(date);
 return title+cashDrawerMoves()+`<div class="cards cash-summary">
  ${metric('Fondo inicial',clp(opening),'finanzas')}${metric('Ventas netas en efectivo',clp(cashSales),'ventas')}
  ${metric('Ingresos al cajón',clp(deposits),'finanzas')}${metric('Retiros del cajón',clp(withdrawals),'finanzas')}
  ${metric('Efectivo esperado',clp(expected.Efectivo),'finanzas')}</div>
  <form id="close-cash" class="operation-form" data-expected-cash="${expected.Efectivo}">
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
  </form></details>`;
}

function cashDrawerMoves(){
 const movements=cashMoves(today());
 return `<details id="cash-drawer-moves" class="card operation-section" ${app.querySelector('#cash-drawer-moves')?.open?'open':''}><summary>Ingresos y retiros de efectivo</summary>
  <form id="move-cash" class="row operation-form">
   ${select('Movimiento','type','<option value="in">Ingreso al cajón</option><option value="out">Retiro del cajón</option>')}
   ${field('Monto (CLP)','amount','number','min="1" max="999999999" step="1"')}
   ${field('Motivo','reason','text','maxlength="120"')}<button class="btn primary">Registrar movimiento</button>
  </form>
  <ul class="list">${movements.map(move=>`<li class="between"><span>${esc(move.reason)}</span><strong>${clp(move.amount)}</strong></li>`).join('')}</ul>
 </details>`;
}

function cashClosureDetails(closure,open=false){
 return `<details class="goods-history-entry" ${open?'open':''}><summary>
  ${cashDate(closure.date)}${closure.operator?' · '+esc(closure.operator):''}
  · Diferencia en efectivo: ${clp(closure.counted.Efectivo-closure.expected.Efectivo)}</summary>
  ${closure.createdAt?`<p>Hora del cierre: ${cashTime(closure)} · Fondo inicial: ${clp(closure.opening)}</p>`:''}
  <div class="table-wrap"><table><thead><tr><th>Forma de pago</th><th>Esperado</th><th>Contado o confirmado</th><th>Diferencia</th></tr></thead>
  <tbody>${Object.entries(closure.expected).map(([method,amount])=>`<tr>${td(method)}${td(clp(amount))}${td(clp(closure.counted[method]))}${td(clp(closure.counted[method]-amount))}</tr>`).join('')}</tbody></table></div>
 </details>`;
}

function cashClosureHistory(month){
 const closures=[...data.closures].filter(entry=>entry.date.startsWith(month+'-')).sort((a,b)=>b.date.localeCompare(a.date));
 return `<section class="card operation-section"><h2>Historial de cierres de caja</h2>
 ${closures.map(closure=>cashClosureDetails(closure)).join('')||'<p>Aún no hay cierres registrados para este mes.</p>'}</section>`;
}

function cashJournalPage(){
 const openings=new Map((data.cashOpenings??[]).map(entry=>[entry.date,entry]));
 const closures=new Map(data.closures.map(entry=>[entry.date,entry]));
 const dates=[...new Set([...openings.keys(),...closures.keys()])].sort().reverse();
 return heading('Historial de caja','Revisa las aperturas y cierres registrados.', '<a class="btn" href="#ventas">Volver a Ventas</a>')+
  `<section class="card"><div class="row cash-journal-counts"><strong>Aperturas: ${openings.size}</strong><strong>Cierres: ${closures.size}</strong></div>
  <div class="table-wrap" tabindex="0" role="region" aria-label="Historial de aperturas y cierres"><table>
   <thead><tr><th>Fecha</th><th>Abrió</th><th>Hora de apertura</th><th>Fondo inicial</th><th>Cerró</th><th>Hora de cierre</th><th>Efectivo contado</th><th>Diferencia en efectivo</th></tr></thead>
   <tbody>${dates.map(date=>{
    const opening=openings.get(date),closure=closures.get(date);
    return `<tr>${td(cashDate(date))}${td(opening?.operator??'—')}${td(cashTime(opening))}
     ${td(opening?clp(opening.total):'—')}${td(closure?.operator??(closure?'—':'Sin cierre'))}${td(cashTime(closure))}
     ${td(closure?clp(closure.counted.Efectivo):'—')}${td(closure?clp(closure.counted.Efectivo-closure.expected.Efectivo):'—')}</tr>`;
   }).join('')||'<tr><td colspan="8">Aún no hay aperturas ni cierres registrados.</td></tr>'}</tbody></table></div></section>
   ${closures.size?`<section class="card operation-section"><h2>Detalle de cierres</h2>${dates.filter(date=>closures.has(date)).map(date=>cashClosureDetails(closures.get(date))).join('')}</section>`:''}`;
}

function scrollCashSection(){
 const id={apertura:'cash-opening',cierre:'cash-closing'}[cashSection()];
 if(id)document.getElementById(id)?.scrollIntoView({block:'start'});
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

app.addEventListener('click',event=>{
 if(!event.target.closest('[data-open-cash-panel]'))return;
 const opening=app.querySelector('#cash-opening');
 opening.open=true;
 opening.scrollIntoView({block:'start'});
 opening.querySelector('[name=operator]')?.focus({preventScroll:true});
});
