'use strict';

const cashShifts={am:'Turno AM',pm:'Turno PM',single:'Turno único'};
const cashShiftLabel=shift=>Object.hasOwn(cashShifts,shift)?cashShifts[shift]:'Sin turno registrado';
const cashDenominations=[20000,10000,5000,2000,1000,500,100,50,10,5,1];
const cashOpening=date=>(data.cashOpenings??[]).findLast(entry=>entry.date===date);
const cashClosureFor=(date,turnId)=>data.closures.findLast(entry=>entry.date===date&&(entry.cashTurnId??'')===(turnId??''));
const activeCashOpening=date=>{
 const opening=cashOpening(date);
 return opening&&!cashClosureFor(date,opening.id)?opening:null;
};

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

function cashReportButton(kind,entry,label='Ver comprobante'){
 const turnId=kind==='apertura'?entry.id:entry.cashTurnId;
 return `<button type="button" class="btn" data-cash-report="${kind}" data-cash-date="${esc(entry.date)}" data-cash-turn="${esc(turnId??'')}">${label}</button>`;
}

function cashOpeningPanel(){
 const date=today(),opening=cashOpening(date);
 return `<section id="cash-opening" class="card cash-panel"><div class="between cash-panel-heading">
 <div><h2>Apertura de caja</h2>
 ${opening?`<p>${cashDate(date)} · ${cashTime(opening)} · ${cashShiftLabel(opening.shift)} · ${esc(opening.operator)} · Fondo ${clp(opening.total)}</p>`:
  `<p>${cashDate(date)} · ${cashClosureFor(date)?'Caja cerrada':'Pendiente de apertura'}</p>`}</div>
 <div class="row">
  ${opening?cashReportButton('apertura',opening):''}
  ${activeCashOpening(date)?'<button type="button" class="btn cash-close-action" data-close-cash-panel>Cierre de caja</button>':'<button type="button" class="btn cash-open-action" data-open-cash-panel>Apertura de caja</button>'}
  <a class="btn" href="#ventas/historial">Historial de aperturas y cierres</a>
 </div></div></section>`;
}

function cashClosingTotals(opening){
 const includeEarlier=!opening.id||opening.includeEarlierSales;
 const sales=data.sales.filter(sale=>sale.date===opening.date&&sale.method==='Efectivo'&&
  (sale.cashTurnId?(sale.cashTurnId===opening.id):includeEarlier));
 const moves=includeEarlier?(data.cashDrawerMoves??[]).filter(entry=>entry.date===opening.date):[];
 const movementTotal=moves.reduce((sum,move)=>sum+move.amount,0);
 return opening.total+sumSaleTotals(sales)+movementTotal;
}

function cashDifference(amount){
 return amount===0?'Cuadra':(amount<0?'Faltan ':'Sobran ')+clp(Math.abs(amount));
}

function cashClosingPanel(){
 const date=today(),opening=cashOpening(date),closure=cashClosureFor(date,opening?.id);
 return `<section id="cash-closing" class="card operation-section cash-panel"><div class="between cash-panel-heading">
 <div><h2>Cierre de caja</h2><p>${closure?`Cerrada · ${cashShiftLabel(closure.shift??opening?.shift)} · ${cashTime(closure)}${closure.operator?' · '+esc(closure.operator):''} · ${cashDifference(closure.counted.Efectivo-closure.expected.Efectivo)}`:
  activeCashOpening(date)?cashShiftLabel(opening.shift)+' · Cuenta el efectivo para cerrar la caja.':'Disponible después de abrir la caja.'}</p></div>
 ${closure?cashReportButton('cierre',closure):`<button type="button" class="btn cash-close-action" data-close-cash-panel ${activeCashOpening(date)?'':'disabled'}>Cerrar caja</button>`}
 </div></section>`;
}

function openCashCounter(kind){
 const opening=kind==='apertura';
 const dialog=document.querySelector('#cash-count-dialog');
 const date=today();
 refreshStoredWorkspace();
 const active=activeCashOpening(date);
 if(Boolean(active)===opening){render();return;}
 const expected=opening?0:cashClosingTotals(active);
 dialog.innerHTML=`<header class="between"><h2>${opening?'Apertura':'Cierre'} de caja</h2><button type="button" class="btn" data-cash-dismiss>Cancelar</button></header>
  <form id="${opening?'open-cash':'close-cash'}" class="operation-form" data-expected-cash="${expected}" data-cash-turn="${esc(active?.id??'')}" data-cash-date="${date}">
   <p>${cashDate(date)}. La hora se registra al guardar.</p>
   <label>Responsable<input name="operator" value="${esc(sharedMember?.display_name??'')}" maxlength="80" required autocomplete="name"></label>
   ${opening?`<fieldset class="cash-shift"><legend>Turno</legend><div class="row">
    ${Object.entries(cashShifts).map(([value,label])=>`<label><input type="radio" name="shift" value="${value}" required> ${label}</label>`).join('')}
   </div></fieldset>`:`<p>${cashShiftLabel(active.shift)}</p>`}
   ${cashCounter(opening?'Fondo inicial':'Efectivo contado')}
   ${opening?'':`<p>Efectivo esperado: <strong data-cash-expected>${clp(expected)}</strong> · <span data-cash-difference role="status">${cashDifference(-expected)}</span></p>`}
   <p data-cash-form-message role="alert"></p>
   <div><button class="btn primary">${opening?'Guardar apertura':'Guardar cierre'}</button></div>
  </form>`;
 if(!dialog.open)dialog.showModal();
 dialog.querySelector('[name=operator]').focus();
}

function cashClosureDetails(closure,open=false){
 return `<details class="goods-history-entry" ${open?'open':''}><summary>
  ${cashDate(closure.date)}${closure.operator?' · '+esc(closure.operator):''}
  · Diferencia en efectivo: ${clp(closure.counted.Efectivo-closure.expected.Efectivo)}</summary>
  ${closure.createdAt?`<p>Hora del cierre: ${cashTime(closure)} · Fondo inicial: ${clp(closure.opening)}</p>`:''}
  <p>${cashReportButton('cierre',closure)}</p>
  <div class="table-wrap"><table><thead><tr><th>Forma de pago</th><th>Esperado</th><th>Contado o confirmado</th><th>Diferencia</th></tr></thead>
  <tbody>${Object.entries(closure.expected).map(([method,amount])=>`<tr>${td(method)}${td(clp(amount))}${td(clp(closure.counted[method]))}${td(clp(closure.counted[method]-amount))}</tr>`).join('')}</tbody></table></div>
 </details>`;
}

const cashJournalExamples=[
 {date:'2026-12-10',opening:{date:'2026-12-10',createdAt:'2026-12-10T13:00:00Z',operator:'Camila (ejemplo)',shift:'am',total:50000},
  closure:{date:'2026-12-10',createdAt:'2026-12-10T23:00:00Z',operator:'Diego (ejemplo)',opening:50000,expected:{Efectivo:116000},counted:{Efectivo:116000}}},
 {date:'2026-12-09',opening:{date:'2026-12-09',createdAt:'2026-12-09T13:15:00Z',operator:'Diego (ejemplo)',shift:'single',total:40000},
  closure:{date:'2026-12-09',createdAt:'2026-12-09T23:10:00Z',operator:'Camila (ejemplo)',opening:40000,expected:{Efectivo:87500},counted:{Efectivo:87000}}}
];

function cashJournalTable(rows,examples=false){
 return `<div class="table-wrap" tabindex="0" role="region" aria-label="${examples?'Ejemplos ficticios':'Historial de aperturas y cierres'}"><table>
  <thead><tr><th>Fecha</th><th>Turno</th><th>Abrió</th><th>Hora de apertura</th><th>Fondo inicial</th><th>Cerró</th><th>Hora de cierre</th><th>Efectivo contado</th><th>Diferencia en efectivo</th>${examples?'':'<th>Comprobantes</th>'}</tr></thead>
  <tbody>${rows.map(({date,opening,closure})=>`<tr>${td(cashDate(date))}${td(cashShiftLabel(opening?.shift??closure?.shift))}${td(opening?.operator??'—')}${td(cashTime(opening))}
   ${td(opening?clp(opening.total):'—')}${td(closure?.operator??(closure?'—':'Sin cierre'))}${td(cashTime(closure))}
   ${td(closure?clp(closure.counted.Efectivo):'—')}${td(closure?clp(closure.counted.Efectivo-closure.expected.Efectivo):'—')}
   ${examples?'':`<td><div class="row">${opening?cashReportButton('apertura',opening,'Apertura'):''}
   ${closure?cashReportButton('cierre',closure,'Cierre'):''}</div></td>`}</tr>`).join('')||
   '<tr><td colspan="10">Aún no hay aperturas ni cierres registrados.</td></tr>'}</tbody></table></div>`;
}

function cashJournalPage(){
 const openings=data.cashOpenings??[];
 const rows=openings.map(opening=>({date:opening.date,opening,closure:cashClosureFor(opening.date,opening.id)}));
 const linkedClosures=new Set(rows.map(row=>row.closure));
 for(const closure of data.closures){
  if(!linkedClosures.has(closure))rows.push({date:closure.date,closure});
 }
 rows.sort((a,b)=>b.date.localeCompare(a.date)||
  (b.opening?.createdAt??b.closure?.createdAt??'').localeCompare(a.opening?.createdAt??a.closure?.createdAt??''));
 return heading('Historial de aperturas y cierres','Revisa las jornadas registradas y descarga sus comprobantes.', '<a class="btn" href="#ventas">Volver a Ventas</a>')+
  `<section class="card"><div class="row cash-journal-counts"><strong>Aperturas: ${openings.length}</strong><strong>Cierres: ${data.closures.length}</strong></div>
  <p class="muted">${sharedMember?'Historial guardado en la base compartida.':'Historial guardado en este navegador.'}</p>
  ${cashJournalTable(rows)}</section>
  ${data.closures.length?`<details class="card operation-section"><summary>Detalle de cierres</summary>
   ${rows.filter(row=>row.closure).map(row=>cashClosureDetails(row.closure)).join('')}</details>`:''}
  <details class="card operation-section" ${rows.length?'':'open'}><summary>Ejemplos ficticios</summary>
  <p>Datos de demostración para ver el formato del historial.</p>${cashJournalTable(cashJournalExamples,true)}</details>`;
}

function cashReportImage(kind,entry){
 const opening=kind==='apertura';
 const title=opening?'Apertura de caja':'Cierre de caja';
 const difference=opening?0:entry.counted.Efectivo-entry.expected.Efectivo;
 const rows=[['Fecha',cashDate(entry.date)],['Hora',cashTime(entry)],['Responsable',entry.operator??'—'],['Turno',cashShiftLabel(entry.shift)],
  ...(opening?[['Fondo inicial',clp(entry.total)]]:[
   ...(entry.opening==null?[]:[['Fondo inicial',clp(entry.opening)]]),
   ['Efectivo esperado',clp(entry.expected.Efectivo)],['Efectivo contado',clp(entry.counted.Efectivo)],
   ['Resultado',cashDifference(difference)]
  ])];
 const denominations=cashDenominations.filter(value=>entry.denominations?.[value]>0);
 const canvas=document.createElement('canvas');
 canvas.width=720;
 canvas.height=170+rows.length*37+(denominations.length?45+denominations.length*28:0);
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#087b76';ctx.fillRect(0,0,canvas.width,10);
 ctx.fillStyle='#10253b';ctx.font='bold 32px sans-serif';ctx.fillText('NEXA · Cangre Boulder',36,56);
 ctx.font='bold 25px sans-serif';ctx.fillText(title,36,94);
 ctx.font='20px sans-serif';
 rows.forEach(([label,value],index)=>{
  const y=138+index*37;
  ctx.textAlign='left';ctx.fillText(label,36,y);
  const hasDifference=label==='Resultado'&&difference!==0;
  ctx.fillStyle=hasDifference?'#a32735':'#10253b';
  ctx.font=hasDifference?'bold 20px sans-serif':'20px sans-serif';
  ctx.textAlign='right';ctx.fillText(value,684,y,425);
  ctx.fillStyle='#10253b';
  ctx.font='20px sans-serif';
 });
 if(denominations.length){
  const y=151+rows.length*37;
  ctx.textAlign='left';ctx.font='bold 17px sans-serif';ctx.fillText('Detalle del conteo',36,y);
  ctx.font='17px sans-serif';
  denominations.forEach((value,index)=>ctx.fillText(entry.denominations[value]+' × '+clp(value)+' = '+clp(value*entry.denominations[value]),36,y+28+index*28));
 }
 return {title,canvas};
}

function showCashReport(kind,entry){
 const {title,canvas}=cashReportImage(kind,entry);
 const dialog=document.querySelector('#cash-report-dialog');
 const url=canvas.toDataURL('image/png');
 dialog.innerHTML=`<header class="between"><h2>${title}</h2><button type="button" class="btn" data-cash-dismiss>Cerrar</button></header>
  <img src="${url}" alt="Comprobante de ${kind} de ${cashDate(entry.date)}. Responsable: ${esc(entry.operator??'—')}">
  <div class="row"><a class="btn primary" href="${url}" download="${kind}-caja-${entry.date}.png">Descargar comprobante</a></div>`;
 if(navigator.share&&navigator.canShare){
  const actions=dialog.querySelector('.row');
  canvas.toBlob(blob=>{
   if(!blob||!actions.isConnected)return;
   const file=new File([blob],`${kind}-caja-${entry.date}.png`,{type:'image/png'});
   const payload={title,files:[file]};
   if(!navigator.canShare(payload))return;
   const button=document.createElement('button');
   button.type='button';
   button.className='btn';
   button.textContent='Compartir';
   button.addEventListener('click',async()=>{
    try{await navigator.share(payload)}catch(error){
     if(error.name!=='AbortError')button.textContent='Usa Descargar comprobante';
    }
   });
   actions.append(button);
  },'image/png');
 }
 if(!dialog.open)dialog.showModal();
}

function scrollCashSection(){
 const id={apertura:'cash-opening',cierre:'cash-closing'}[cashSection()];
 if(id)document.getElementById(id)?.scrollIntoView({block:'start'});
}

document.addEventListener('input',event=>{
 const input=event.target,form=input.form;
 if(!form||!['open-cash','close-cash'].includes(form.id)||!input.name.startsWith('denom-'))return;
 const {denominations,total}=cashCount(form);
 const value=Number(input.name.slice(6));
 form.querySelector('[data-cash-subtotal="'+value+'"]').textContent=clp(value*denominations[value]);
 form.querySelector('[data-cash-count]').textContent=clp(total);
 if(form.id==='close-cash')form.querySelector('[data-cash-difference]').textContent=cashDifference(total-Number(form.dataset.expectedCash));
});

document.addEventListener('submit',handleWorkspaceAction(async event=>{
 const form=event.target;
 if(!['open-cash','close-cash'].includes(form.id))return;
 event.preventDefault();
 const notify=text=>{form.querySelector('[data-cash-form-message]').textContent=text};
 refreshStoredWorkspace();
 const now=new Date(),date=today(now),createdAt=now.toISOString();
 if(form.dataset.cashDate!==date)return notify('Cambió la fecha. Cierra y vuelve a abrir el contador.');
 const operator=form.elements.operator.value.trim();
 if(!operator)return notify('Escribe el nombre del responsable.');
 const count=cashCount(form);
 let entry;
 const opening=form.id==='open-cash';
 if(opening){
  if(activeCashOpening(date))return notify('Ya hay un turno abierto.');
  const includeEarlierSales=!cashOpening(date)&&!data.closures.some(closure=>closure.date===date);
  const shift=form.elements.shift.value;
  if(!Object.hasOwn(cashShifts,shift))return notify('Selecciona el turno.');
  entry={id:crypto.randomUUID(),date,createdAt,operator,shift,includeEarlierSales,...count};
 }else{
  const active=activeCashOpening(date);
  if(!active||(active.id??'')!==form.dataset.cashTurn)return notify('El turno cambió. Cierra y vuelve a abrir el contador.');
  if(cart.length)return notify('Termina o vacía la venta pendiente antes de cerrar.');
  const expected={Efectivo:cashClosingTotals(active)};
  if(expected.Efectivo!==Number(form.dataset.expectedCash)){
   form.dataset.expectedCash=expected.Efectivo;
   form.querySelector('[data-cash-difference]').textContent=cashDifference(count.total-expected.Efectivo);
   form.querySelector('[data-cash-expected]').textContent=clp(expected.Efectivo);
   return notify('Cambió el efectivo esperado. Revisa el monto antes de volver a guardar.');
  }
  const counted={Efectivo:count.total};
  const difference=counted.Efectivo-expected.Efectivo;
  entry={date,createdAt,operator,shift:active.shift,cashTurnId:active.id,opening:active.total,expected,counted,difference,denominations:count.denominations};
 }
 const records=opening?(data.cashOpenings??=[]):data.closures;
 const wasInMemory=changesOnlyInMemory;
 records.push(entry);
 const savedMessage=await save();
 if(changesOnlyInMemory){
  records.pop();
  changesOnlyInMemory=wasInMemory;
  return notify('El navegador no pudo guardar el registro. El conteo sigue aquí. Vuelve a intentar para dejarlo en el historial.');
 }
 form.closest('dialog').close();
 message=savedMessage;
 render();
 showCashReport(opening?'apertura':'cierre',entry);
}));

document.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button)return;
 if(button.hasAttribute('data-cash-dismiss'))button.closest('dialog').close();
 if(button.hasAttribute('data-open-cash-panel'))openCashCounter('apertura');
 if(button.hasAttribute('data-close-cash-panel'))openCashCounter('cierre');
 const {cashReport,cashDate:date,cashTurn:turnId}=button.dataset;
 if(!cashReport)return;
 const entry=cashReport==='apertura'?(data.cashOpenings??[]).find(opening=>opening.date===date&&(opening.id??'')===turnId):cashClosureFor(date,turnId);
 if(entry)showCashReport(cashReport,entry);
});
