'use strict';

let resultsFilters;
let resultsSpan=6;
const resultsPercent=new Intl.NumberFormat('es-CL',{maximumFractionDigits:1});
const resultsDate=value=>value.split('-').reverse().join('/');
const resultsMonthEnd=month=>dateOffset(shiftMonth(month,1)+'-01',-1);
const resultsRange=(from,to)=>resultsDate(from)+' – '+resultsDate(to);
const resultsSigned=value=>(value>0?'+':value<0?'−':'')+clp(Math.abs(value));

function setResultsMonth(month){
 const previous=shiftMonth(month,-1);
 resultsFilters={category:'',from:month+'-01',to:resultsMonthEnd(month),
  compareFrom:previous+'-01',compareTo:resultsMonthEnd(previous)};
}

function resultsSaleLines(){
 const products=new Map(data.products.map(product=>[product.code,product]));
 const byName=new Map();
 for(const product of data.products)byName.set(product.name,byName.has(product.name)?null:product);
 const services=new Map(plans.map(plan=>[plan.name,plan.type==='Membresía'?'Membresías':'Entradas y pases']));
 return data.sales.filter(isRecordedSale).flatMap(sale=>{
  const credit=Boolean(sale.creditOf)||sale.documentType==='Nota de crédito'||sale.total<0;
  return sale.lines.map(line=>{
   const service=!line.productCode&&services.get(line.name);
   const product=line.productCode?products.get(line.productCode):!service?byName.get(line.name):null;
   const category=line.productCategory??product?.category??service;
   const historical=Number.isFinite(line.unitCost);
   const unitCost=historical?line.unitCost:product?.cost;
   const requiresCost=!service&&!credit;
   const amount=(line.qty*line.price-(line.discountAmount??0))*(credit?-1:1);
   return {date:sale.date,category:category||'Sin clasificar',amount,
    cost:requiresCost&&Number.isFinite(unitCost)?unitCost*line.qty:0,
    estimated:requiresCost&&!historical&&Number.isFinite(unitCost),
    unknown:requiresCost&&!Number.isFinite(unitCost)};
  });
 });
}

function summarizeResults(lines,from,to){
 const summary={sales:0,cost:0,estimated:0,unknown:0,count:0,groups:new Map()};
 for(const line of lines){
  if(line.date<from||line.date>to)continue;
  summary.sales+=line.amount;
  summary.cost+=line.cost;
  summary.estimated+=Number(line.estimated);
  summary.unknown+=Number(line.unknown);
  summary.count++;
  summary.groups.set(line.category,(summary.groups.get(line.category)??0)+line.amount);
 }
 summary.profit=summary.unknown?null:summary.sales-summary.cost;
 summary.margin=summary.profit!==null&&summary.sales>0?summary.profit/summary.sales*100:null;
 return summary;
}

function resultsMetric(label,current,previous,kind='money'){
 const margin=kind==='margin';
 const value=current===null?'Sin datos':margin?resultsPercent.format(current)+' %':clp(current);
 const difference=current!==null&&previous!==null?current-previous:null;
 const change=difference===null?'Comparación no disponible':margin?
  (difference>0?'+':'')+resultsPercent.format(difference)+' pp vs. comparación':
  resultsSigned(difference)+' vs. comparación'+(previous>0?' · '+resultsPercent.format(difference/previous*100)+' %':'');
 return `<article class="card results-metric ${kind==='result'?'results-highlight':''}"><h2>${label}</h2><strong>${value}</strong><small>${change}</small></article>`;
}

function resultsVariation(amount,base,example){
 const sign=amount>0?'+':amount<0?'−':'';
 const percent=base?Math.abs(amount/base)*100:amount===0?0:example;
 return sign+resultsPercent.format(percent)+' %'+(!base&&amount!==0?' · Ejemplo':'');
}

function resultsComparison(current,comparison){
 const names=[...new Set([...current.groups.keys(),...comparison.groups.keys()])].sort((a,b)=>a.localeCompare(b,'es-CL'));
 const deltas=names.map(name=>{
  const base=comparison.groups.get(name)??0;
  return [name,(current.groups.get(name)??0)-base,base];
 });
 const costDelta=comparison.cost-current.cost;
 const items=[...deltas.filter(([,amount])=>amount!==0),['Costo operacional',costDelta,comparison.cost]].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
 const impact=current.profit!==null&&comparison.profit!==null?current.profit-comparison.profit:null;
 return {
  drivers:`<section class="card"><h2>Qué movió el resultado</h2><p class="muted">Impacto en el resultado frente al período de comparación.</p>
   <ul class="list results-drivers">${items.map(([name,amount,base],index)=>{
    const direction=amount<0?'finance-negative':amount>0?'finance-positive':'';
    return `<li class="between"><span><span class="results-direction ${direction}" aria-hidden="true">${amount>0?'↑':amount<0?'↓':'–'}</span>${esc(name)}</span>
     <span class="results-driver-value ${direction}"><strong>${resultsSigned(amount)}</strong><small>${resultsVariation(amount,base,[12.5,8.4,19.2,6.3,4.8][index%5])}</small></span></li>`;
   }).join('')}</ul>
   <p class="between results-total"><strong>Impacto total</strong><span class="results-driver-value ${impact<0?'finance-negative':impact>0?'finance-positive':''}"><strong>${impact===null?'Sin costos completos':resultsSigned(impact)}</strong>
    ${impact===null?'':`<small>${resultsVariation(impact,comparison.profit,9.4)}</small>`}</span></p></section>`,
  breakdown:`<section class="card"><h2>Ventas por línea de negocio</h2>
   <div class="table-wrap" tabindex="0" role="region" aria-label="Ventas por línea de negocio"><table>
   <thead><tr><th>Categoría o línea</th><th>Comparación</th><th>Período</th><th>Variación</th></tr></thead><tbody>
    ${deltas.map(([name,amount])=>`<tr>${td(name)}${td(clp(comparison.groups.get(name)??0))}${td(clp(current.groups.get(name)??0))}${td(resultsSigned(amount))}</tr>`).join('')||
     '<tr><td colspan="4">No hay ventas para los filtros seleccionados.</td></tr>'}
   </tbody><tfoot><tr><th scope="row">Total ventas</th>${td(clp(comparison.sales))}${td(clp(current.sales))}${td(resultsSigned(current.sales-comparison.sales))}</tr></tfoot></table></div></section>`
 };
}

function resultsChart(lines,end){
 const endMonth=end.slice(0,7);
 const series=Array.from({length:resultsSpan},(_,index)=>{
  const month=shiftMonth(endMonth,index-resultsSpan+1);
  const summary=summarizeResults(lines,month+'-01',month===endMonth?end:resultsMonthEnd(month));
  return {month,...summary};
 });
 const values=series.flatMap(row=>[row.sales,row.cost,row.profit??0]);
 const max=Math.max(1,...values), min=Math.min(0,...values);
 const baseline=max/(max-min)*100;
 const labels=['Ventas','Costo operacional','Resultado operacional'];
 return `<section class="card"><div class="between results-chart-head"><div><h2>Evolución mensual</h2><p class="muted">${financeLabel(series[0].month)} a ${resultsDate(end)}</p></div>
  <div class="row">${[6,12].map(span=>`<button type="button" class="btn ${span===resultsSpan?'selected':''}" data-results-span="${span}" aria-pressed="${span===resultsSpan}">${span} meses</button>`).join('')}</div></div>
  <div class="results-chart-scroll"><div class="results-chart" style="--months:${series.length};--baseline:${baseline}%">
  ${series.map(row=>`<div class="results-chart-month"><div class="results-chart-bars">${[row.sales,row.cost,row.profit].map((value,index)=>{
   const height=Math.abs(value??0)/(max-min)*100;
   return `<span class="results-bar results-bar-${index}" style="--bar-height:${height}%;--bar-top:${baseline-(value>0?height:0)}%"
    title="${labels[index]}: ${value===null?'Sin datos':clp(value)}" aria-hidden="true"></span>`;
  }).join('')}</div><small>${financeLabel(row.month,'short')}</small></div>`).join('')}
  </div></div>
  <div class="row results-legend">${labels.map((label,index)=>`<span><i class="results-bar-${index}"></i>${label}</span>`).join('')}</div>
  <details class="operation-section"><summary>Ver cifras del gráfico</summary><div class="table-wrap"><table><thead><tr><th>Mes</th>${labels.map(label=>`<th>${label}</th>`).join('')}</tr></thead>
   <tbody>${series.map(row=>`<tr>${td(financeLabel(row.month))}${td(clp(row.sales))}${td(clp(row.cost))}${td(row.profit===null?'Sin datos':clp(row.profit))}</tr>`).join('')}</tbody>
  </table></div></details></section>`;
}

function resultsCash(from,to){
 const movements=recordedCashMovements().filter(move=>move.date>=from&&move.date<=to).sort((a,b)=>b.date.localeCompare(a.date));
 const income=movements.reduce((sum,move)=>sum+Math.max(0,move.amount),0);
 const expenses=movements.reduce((sum,move)=>sum+Math.max(0,-move.amount),0);
 return `<section class="card" id="results-cash"><h2>Flujo de caja registrado</h2><p class="muted">Movimientos de todo el negocio en el período principal.</p>
 <ul class="list results-drivers"><li class="between"><span>Cobros</span><strong>${clp(income)}</strong></li>
 <li class="between"><span>Pagos y devoluciones</span><strong>${clp(expenses)}</strong></li></ul>
 <p class="between results-total"><strong>Cobros menos pagos</strong><strong>${resultsSigned(income-expenses)}</strong></p>
 <details><summary>Ver movimientos</summary>
  <div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Descripción</th><th>Monto</th></tr></thead><tbody>
  ${movements.map(move=>`<tr>${td(resultsDate(move.date))}${td(move.name)}${td(clp(move.amount))}</tr>`).join('')||'<tr><td colspan="3">Sin movimientos registrados.</td></tr>'}
  </tbody></table></div></details></section>`;
}

function resultsGoal(sales){
 const goal=15000000;
 const progress=Math.max(0,sales)/goal;
 return `<section class="card"><h2>Meta de ventas</h2><p class="muted">Referencia mensual del prototipo.</p>
  <div class="between"><span>${clp(sales)} de ${clp(goal)}</span><strong>${resultsPercent.format(progress*100)} %</strong></div>
  <progress class="results-goal" value="${Math.min(progress,1)}" max="1" aria-label="Avance de la meta de ventas"></progress></section>`;
}

function finance(){
 if(!resultsFilters)setResultsMonth(today().slice(0,7));
 const {category,from,to,compareFrom,compareTo}=resultsFilters;
 const allLines=resultsSaleLines();
 const categoryOptions=[...new Set([...categories,...allLines.map(line=>line.category)])].sort((a,b)=>a.localeCompare(b,'es-CL'));
 const lines=category?allLines.filter(line=>line.category===category):allLines;
 const current=summarizeResults(lines,from,to),comparison=summarizeResults(lines,compareFrom,compareTo);
 const {drivers,breakdown}=resultsComparison(current,comparison);
 const month=to.slice(0,7);
 const showGoal=!category&&from===month+'-01'&&to===resultsMonthEnd(month);
 const notes=[
  'Ventas después de descuentos y devoluciones, sobre montos registrados. El costo operacional considera solo productos de inventario vendidos.',
  ...(current.estimated||comparison.estimated?['Para ventas antiguas sin costo guardado, se usa el costo actual como estimación.']:[]),
  ...(current.unknown||comparison.unknown?['Hay líneas sin costo identificable. Se muestra el costo conocido y se omite el resultado del período incompleto.']:[])
 ];
 return heading('Resultados','Compara las ventas, el costo operacional y el margen entre períodos.',
  '<button class="btn" data-open="cash">Registrar movimiento de caja</button>')+
  `<form id="results-filters" class="card results-filters">
  <fieldset><legend>Categoría</legend><select name="category" aria-label="Categoría"><option value="">Todas las categorías</option>${categoryOptions.map(name=>`<option ${name===category?'selected':''}>${esc(name)}</option>`).join('')}</select></fieldset>
  <fieldset><legend>Período principal</legend><div class="row">
   ${field('Desde','from','date','value="'+esc(from)+'"')}${field('Hasta','to','date','value="'+esc(to)+'"')}</div></fieldset>
  <fieldset><legend>Comparar con</legend><div class="row">
   ${field('Desde','compareFrom','date','value="'+esc(compareFrom)+'"')}${field('Hasta','compareTo','date','value="'+esc(compareTo)+'"')}</div></fieldset>
  <button class="btn primary">Aplicar filtros</button><div id="results-filter-error" role="alert"></div>
  </form>
  <p class="results-period muted"><strong>Período:</strong> ${resultsRange(from,to)} · <strong>Comparación:</strong> ${resultsRange(compareFrom,compareTo)}${category?' · '+esc(category):''}</p>
  <div class="cards results-kpis">
   ${resultsMetric('Ventas netas',current.sales,comparison.sales)}
   ${resultsMetric('Costo operacional',current.cost,comparison.cost)}
   ${resultsMetric('Resultado operacional',current.profit,comparison.profit,'result')}
   ${resultsMetric('Margen sobre ventas',current.margin,comparison.margin,'margin')}
  </div><p class="muted results-note">${notes.join(' ')}</p>
  <div class="results-grid">${resultsChart(lines,to)}${drivers}${breakdown}<div class="results-side">${showGoal?resultsGoal(current.sales):''}${resultsCash(from,to)}</div></div>`;
}

app.addEventListener('submit',event=>{
 if(event.target.id!=='results-filters')return;
 event.preventDefault();
 const values=Object.fromEntries(new FormData(event.target));
 if(values.from>values.to||values.compareFrom>values.compareTo){
  app.querySelector('#results-filter-error').textContent='En cada período, la fecha Desde debe ser anterior o igual a Hasta.';
  return;
 }
 resultsFilters=values;
 render();
 app.querySelector('#results-filters button').focus();
});

app.addEventListener('click',event=>{
 const button=event.target.closest('[data-results-span]');
 if(!button)return;
 resultsSpan=Number(button.dataset.resultsSpan);
 render();
 app.querySelector('[data-results-span="'+resultsSpan+'"]').focus();
});
