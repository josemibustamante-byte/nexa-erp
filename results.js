'use strict';

let resultsFilters;
let resultsRecordedFilters;
let resultsDemo=false;
let resultsImpactMode='drivers';
let resultsProductFocus='';
const resultsChartModes={daily:'Por día',weekly:'Por semana',monthly:'Por mes',hourly:'Por hora',category:'Por categoría',product:'Por producto'};
const resultsImpactModes={drivers:'Cambios del período',most:'Productos más vendidos',least:'Productos menos vendidos',waste:'Mermas registradas',products:'Comparar productos',ticket:'Aporte al ticket promedio'};
const resultsPercent=new Intl.NumberFormat('es-CL',{maximumFractionDigits:1});
const resultsDate=value=>value.split('-').reverse().join('/');
const resultsMonthEnd=month=>dateOffset(shiftMonth(month,1)+'-01',-1);
const resultsRange=(from,to)=>resultsDate(from)+' – '+resultsDate(to);
const resultsSigned=value=>(value>0?'+':value<0?'−':'')+clp(Math.abs(value));

function setResultsMonth(month){
 const previous=shiftMonth(month,-1);
 const current=today();
 const monthToDate=!resultsDemo&&month===current.slice(0,7);
 const lastDay=Math.min(Number(current.slice(8)),Number(resultsMonthEnd(previous).slice(8)));
 resultsFilters={category:'',from:month+'-01',to:monthToDate?current:resultsMonthEnd(month),
  compareFrom:previous+'-01',compareTo:monthToDate?previous+'-'+String(lastDay).padStart(2,'0'):resultsMonthEnd(previous)};
}

function resultsSaleLines(workspace){
 const products=new Map(workspace.products.map(product=>[product.code,product]));
 const byName=new Map();
 for(const product of workspace.products)byName.set(product.name,byName.has(product.name)?null:product);
 const services=new Map(plans.map(plan=>[plan.name,plan.type==='Membresía'?'Membresías':'Tickets']));
 return workspace.sales.filter(isRecordedSale).flatMap(sale=>{
  const credit=Boolean(sale.creditOf)||sale.documentType==='Nota de crédito'||sale.total<0;
  const time=sale.createdAt?new Date(sale.createdAt):null;
  const hour=time&&!Number.isNaN(time.getTime())?saleTime.format(time).slice(0,2):'';
  const lines=sale.lines??[];
  const listedGross=lines.map(line=>Math.max(0,line.qty*line.price-(line.discountAmount??0)));
  const grossSum=listedGross.reduce((sum,gross)=>sum+gross,0);
  const receiptGross=Number.isFinite(sale.total)?Math.abs(sale.total):grossSum;
  let grossThroughLine=0,netThroughLine=0;
  return lines.map((line,index)=>{
   const service=!line.productCode&&services.get(line.name);
   const product=line.productCode?products.get(line.productCode):!service?byName.get(line.name):null;
   const category=line.productCategory??product?.category??service;
   const historical=Number.isFinite(line.unitCost);
   const unitCost=historical?line.unitCost:product?.cost;
   // Allocate receipt rounding across its lines so every classification adds up to the VAT-exclusive receipt.
   grossThroughLine+=listedGross[index];
   const allocatedGross=grossSum?Math.round(receiptGross*grossThroughLine/grossSum):index===lines.length-1?receiptGross:0;
   const net=checkoutTotals(allocatedGross,0).net;
   const amount=(net-netThroughLine)*(credit?-1:1);
   netThroughLine=net;
   // Credit notes reverse receipts. Inventory returns are recorded separately.
   const requiresCost=!credit;
   return {date:sale.date,hour,saleId:sale.id,credit,name:line.name,productCode:line.productCode??product?.code??(service?'service:'+line.name:undefined),
    units:line.qty*(credit?-1:1),category:category||'Sin clasificar',amount,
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
 if(summary.unknown)summary.cost=null;
 summary.profit=summary.cost===null?null:summary.sales-summary.cost;
 summary.margin=summary.profit!==null&&summary.sales!==0?summary.profit/summary.sales*100:null;
 return summary;
}

const resultsFinancialMetrics=[
 {key:'sales',label:'Ventas netas'},
 {key:'cost',label:'Costo de venta'},
 {key:'profit',label:'Margen monetario'},
 {key:'margin',label:'Margen porcentual'}
];

function resultsDisplay(value,key){
 if(value==null)return 'Sin datos';
 return key==='margin'?resultsPercent.format(value)+' %':clp(value);
}

function resultsVariation(amount,base){
 if(base==null||base===0)return 'Sin base porcentual';
 const percent=amount/base*100;
 return (percent>0?'+':percent<0?'−':'')+resultsPercent.format(Math.abs(percent))+' %';
}

function resultsDelta(value,reference,key){
 if(value==null||reference==null)return '<span class="muted">Sin datos para comparar</span>';
 const delta=value-reference;
 const favorable=key==='cost'?-delta:delta;
 const tone=favorable>0?'finance-positive':favorable<0?'finance-negative':'';
 const arrow=delta>0?'↑ ':delta<0?'↓ ':'';
 const difference=key==='margin'?
  (delta>0?'+':delta<0?'−':'')+resultsPercent.format(Math.abs(delta))+' pp':
  resultsSigned(delta);
 return `<span class="${tone}">${arrow}${difference}</span>${key==='margin'?'':` <small>· ${resultsVariation(delta,reference)}</small>`}`;
}

function resultsMetric(metric,current,reference){
 const {key,label}=metric;
 return `<article class="card results-metric ${key==='profit'?'results-highlight':''}">
  <h2>${label}</h2><strong>${resultsDisplay(current[key],key)}</strong>
  <div class="results-metric-variation">${resultsDelta(current[key],reference[key],key)}</div>
  <small>Referencial: ${resultsDisplay(reference[key],key)}</small>
 </article>`;
}

function resultsFinancialTable(current,reference,filter){
 const rows=[
  ['Período referencial',resultsRange(filter.compareFrom,filter.compareTo),reference],
  ['Período a evaluar',resultsRange(filter.from,filter.to),current]
 ];
 return `<section class="card results-financial-table"><h2>Cuadro comparativo de resultados</h2>
  <div class="table-wrap" tabindex="0" role="region" aria-label="Cuadro comparativo de resultados"><table>
  <thead><tr><th scope="col">Período</th>${resultsFinancialMetrics.map(metric=>`<th scope="col">${metric.label}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(([label,range,summary])=>`<tr><th scope="row">${label}<small>${range}</small></th>
   ${resultsFinancialMetrics.map(({key})=>td(resultsDisplay(summary[key],key))).join('')}</tr>`).join('')}
  </tbody><tfoot><tr><th scope="row">Variación</th>${resultsFinancialMetrics.map(({key})=>`<td>${resultsDelta(current[key],reference[key],key)}</td>`).join('')}</tr></tfoot>
  </table></div></section>`;
}

const resultsComparisonHead=label=>`<colgroup><col class="results-comparison-name"></colgroup><colgroup span="2"></colgroup><colgroup><col></colgroup>
 <thead><tr><th scope="col" rowspan="2">${label}</th><th scope="colgroup" colspan="2">Período</th><th scope="col" rowspan="2">Variación</th></tr>
 <tr><th scope="col">A evaluar</th><th scope="col">Referencial</th></tr></thead>`;

function resultsComparisonCells(now,previous){
 const delta=now-previous;
 const direction=delta>0?'finance-positive':delta<0?'finance-negative':'';
 const percent=previous===0?'Sin base':resultsVariation(delta,previous);
 return `${td(clp(now))}${td(clp(previous))}<td class="results-comparison-variation ${direction}"><strong>${resultsSigned(delta)}</strong><small>${percent}</small></td>`;
}

function resultsComparison(current,comparison,detail){
 const names=[...new Set([...current.groups.keys(),...comparison.groups.keys()])].sort((a,b)=>a.localeCompare(b,'es-CL'));
 const deltas=names.map(name=>{
  const base=comparison.groups.get(name)??0;
  return [name,(current.groups.get(name)??0)-base,base];
 });
 const costImpact=current.cost==null||comparison.cost==null?[]:[['Impacto del costo de venta',comparison.cost-current.cost,comparison.cost]];
 const items=[...deltas.filter(([,amount])=>amount!==0),...costImpact].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
 const impact=current.profit!==null&&comparison.profit!==null?current.profit-comparison.profit:null;
 return {
  drivers:`<section class="card" id="results-impact"><div class="between results-chart-head"><h2>Qué movió el resultado</h2>
   ${resultsModeSelect('results-impact-mode','Ver análisis',resultsImpactModes,resultsImpactMode)}</div>
   ${resultsImpactMode==='drivers'?`<p class="muted">Hasta cinco cambios con mayor impacto. El total considera todos los cambios.</p>
   <ul class="list results-drivers">${items.slice(0,5).map(([name,amount,base])=>{
    const direction=amount<0?'finance-negative':amount>0?'finance-positive':'';
    return `<li class="between"><span><span class="results-direction ${direction}" aria-hidden="true">${amount>0?'↑':amount<0?'↓':'–'}</span>${esc(name)}</span>
     <span class="results-driver-value ${direction}"><strong>${resultsSigned(amount)}</strong><small>${resultsVariation(amount,base)}</small></span></li>`;
   }).join('')}</ul>
   <p class="between results-total"><strong>Impacto total</strong><span class="results-driver-value ${impact<0?'finance-negative':impact>0?'finance-positive':''}"><strong>${impact===null?'Sin costos completos':resultsSigned(impact)}</strong>
    ${impact===null?'':`<small>${resultsVariation(impact,comparison.profit)}</small>`}</span></p>`:detail}</section>`,
  breakdown:`<details id="results-business-lines" class="card operation-section" ${app.querySelector('#results-business-lines')?.open?'open':''}><summary>Ventas por línea de negocio</summary>
   <div class="table-wrap" tabindex="0" role="region" aria-label="Ventas por línea de negocio"><table class="results-comparison-table">
   ${resultsComparisonHead('Categoría o línea')}<tbody>
    ${deltas.map(([name])=>`<tr>${td(name)}${resultsComparisonCells(current.groups.get(name)??0,comparison.groups.get(name)??0)}</tr>`).join('')||
     '<tr><td colspan="4">No hay ventas para los filtros seleccionados.</td></tr>'}
   </tbody><tfoot><tr><th scope="row">Total ventas</th>${resultsComparisonCells(current.sales,comparison.sales)}</tr></tfoot></table></div></details>`
 };
}

function resultsModeSelect(id,label,modes,selected){
 return `<label class="results-view-select">${label}<select id="${id}">${Object.entries(modes).map(([value,name])=>
  `<option value="${value}" ${value===selected?'selected':''}>${name}</option>`).join('')}</select></label>`;
}

function resultsChartCell(row,previous,key){
 const value=row[key],base=previous?.[key];
 const comparable=row.count>0&&previous?.count>0&&value!==null&&base!==null&&base!==0&&
  (key==='sales'||(!row.unknown&&!previous.unknown));
 const delta=comparable?value-base:null;
 const percent=delta===null?'Sin base':resultsVariation(delta,base);
 const effect=key==='cost'?-delta:delta;
 const direction=effect<0?'finance-negative':effect>0?'finance-positive':'';
 return `<td>${value===null?'Sin datos':clp(value)}<small class="results-monthly-variation ${direction}">${percent}</small></td>`;
}

const resultsMoneySeries=['Ventas netas','Costo de venta','Margen monetario'];
const resultsMoneyKeys=['sales','cost','profit'];
const resultsMonthlyGoal=15000000;
const resultsReports={monthly:'Ventas mensuales',analysis:'Análisis de ventas',goal:'Meta y cumplimiento de las ventas'};
const resultsReportFilters={};

function resultsBarChart(series,labels,keys,id,{variation=false}={}){
 if(!series.length)return '<p class="muted">No hay ventas registradas para este período y clasificación.</p>';
 const values=series.flatMap(row=>keys.map(key=>row[key]??0));
 const max=values.reduce((largest,value)=>Math.max(largest,value),1);
 const min=values.reduce((smallest,value)=>Math.min(smallest,value),0);
 const baseline=max/(max-min)*100;
 return `<div class="results-chart-wrap"><div class="results-chart-scroll" tabindex="0" role="region" aria-label="Gráfico ${esc(id)}">
  <div class="results-chart" style="--months:${series.length};--baseline:${baseline}%">
  ${series.map(row=>{
   const info=[row.fullLabel,...keys.map((key,index)=>labels[index]+' '+resultsDisplay(row[key],key))].join(' · ');
   return `<button type="button" class="results-chart-month results-chart-point" data-results-chart-info="${esc(info)}" aria-label="${esc(info)}"><span class="results-chart-bars">
   ${keys.map((key,index)=>{
    const value=row[key],height=Math.abs(value??0)/(max-min)*100;
    return `<span class="results-bar results-bar-${index}" style="--bar-height:${height}%;--bar-top:${baseline-(value>0?height:0)}%"
     title="${esc(row.fullLabel)} · ${labels[index]}: ${resultsDisplay(value,key)}" aria-hidden="true" ></span>`;
   }).join('')}</span><small title="${esc(row.fullLabel)}">${esc(row.label)}</small></button>`;
  }).join('')}
  </div></div>
  <p class="muted results-chart-readout" data-results-chart-readout aria-live="polite">Selecciona una barra para ver sus cifras.</p>
  <div class="row results-legend">${labels.map((label,index)=>`<span><i class="results-bar-${index}"></i>${label}</span>`).join('')}</div>
  <details class="operation-section" id="${id}-figures" ${(app.querySelector('#'+id+'-figures')?.open??(id==='comparison'))?'open':''}><summary>Ver cifras del gráfico</summary>
   <div class="table-wrap"><table><thead><tr><th scope="col">Período</th>${labels.map(label=>`<th>${label}</th>`).join('')}</tr></thead>
   <tbody>${series.map(row=>`<tr>${td(row.fullLabel)}${keys.map(key=>variation&&row.previous?resultsChartCell(row,row.previous,key):td(resultsDisplay(row[key],key))).join('')}</tr>`).join('')}</tbody>
   </table></div></details></div>`;
}

function resultsClassification(catalog,filter){
 const option=(value,label,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;
 const names=[...new Set(catalog.map(item=>item.category))].sort((a,b)=>a.localeCompare(b,'es-CL'));
 const available=new Map(catalog.filter(item=>!filter.category||item.category===filter.category).map(item=>[item.productCode,item.name]));
 const products=[...available].filter(([code])=>code).sort(([,a],[,b])=>a.localeCompare(b,'es-CL'));
 return `<div class="results-classification">
  <label>Categoría <select name="category">${option('','Todas las categorías',filter.category)}${names.map(name=>option(name,name,filter.category)).join('')}</select></label>
  <label>Producto <select name="product">${option('','Todos los productos',filter.product)}${products.map(([code,name])=>option(code,name,filter.product)).join('')}</select></label></div>`;
}

function resultsFilteredLines(lines,{category,product}){
 return lines.filter(line=>(!category||line.category===category)&&(!product||line.productCode===product));
}

function resultsMonthlySeries(lines,month,span){
 return Array.from({length:span},(_,index)=>{
  const key=shiftMonth(month,index-span+1),prior=shiftMonth(key,-1);
  return {label:financeLabel(key,'short'),fullLabel:financeLabel(key),
   ...summarizeResults(lines,key+'-01',resultsMonthEnd(key)),
   previous:summarizeResults(lines,prior+'-01',resultsMonthEnd(prior))};
 });
}

function resultsAnalysisSeries(lines,{from,to,mode}){
 const groups=new Map();
 for(const line of lines){
  let key,label;
  if(mode==='hourly'){
   if(!line.hour)continue;
   key=label=line.hour+':00';
  }else if(mode==='monthly'){
   key=line.date.slice(0,7);
   label=financeLabel(key);
  }else if(mode==='weekly'){
   const weekday=new Date(line.date+'T12:00:00Z').getUTCDay();
   key=dateOffset(line.date,-((weekday+6)%7));
   label=resultsRange(key<from?from:key,dateOffset(key,6)>to?to:dateOffset(key,6));
  }else if(mode==='category'){
   key=label=line.category;
  }else if(mode==='product'){
   key=line.productCode??line.name;
   label=line.name;
  }else{
   key=line.date;
   label=resultsDate(key);
  }
  if(!groups.has(key))groups.set(key,{label,lines:[]});
  groups.get(key).lines.push(line);
 }
 return [...groups].sort(([a,x],[b,y])=>mode==='category'||mode==='product'?
  x.label.localeCompare(y.label,'es-CL'):a.localeCompare(b)).map(([,group])=>({
  label:group.label,fullLabel:group.label,...summarizeResults(group.lines,from,to)
 }));
}

function resultsGoalChart(lines,month,span){
 const buckets=span===1?Array.from({length:Math.ceil(Number(resultsMonthEnd(month).slice(8))/7)},(_,index)=>{
  const from=dateOffset(month+'-01',index*7);
  const to=[dateOffset(from,6),resultsMonthEnd(month)].sort()[0];
  return {label:'Semana '+(index+1),fullLabel:resultsRange(from,to),...summarizeResults(lines,from,to),
   target:resultsMonthlyGoal*(Number(to.slice(8))-Number(from.slice(8))+1)/Number(resultsMonthEnd(month).slice(8))};
 }):resultsMonthlySeries(lines,month,span).map(row=>({...row,target:resultsMonthlyGoal}));
 let sales=0,target=0;
 const series=buckets.map(row=>({...row,sales:(sales+=row.sales),target:Math.round(target+=row.target)}));
 target=resultsMonthlyGoal*span;
 const pct=sales/target*100;
 const amount=sales-target;
 return resultsBarChart(series,['Ventas acumuladas','Meta acumulada'],['sales','target'],'goal')+
  `<div class="results-goal-kpis">
   ${[['Venta actual',clp(sales)],['Meta del período',clp(target)],['Variación en pesos',resultsSigned(amount),amount<0?'finance-negative':'finance-positive'],
    ['Cumplimiento',resultsPercent.format(pct)+' %'],['Pendiente',resultsPercent.format(Math.max(0,100-pct))+' %']].map(([label,value,tone])=>
    `<div><small>${label}</small><strong class="${tone??''}">${value}</strong></div>`).join('')}
  </div>`;
}

function resultsReportOutput(kind,state,allLines){
 const lines=resultsFilteredLines(allLines,state);
 if(kind==='goal')return '<p class="muted">Meta mensual de referencia de todo el negocio. Los filtros muestran el aporte de la selección a esa meta.</p>'+
  resultsGoalChart(lines,state.month,Number(state.span));
 if(kind==='monthly')return resultsBarChart(resultsMonthlySeries(lines,state.month,Number(state.span)),
  resultsMoneySeries,resultsMoneyKeys,kind,{variation:true});
 if(state.from>state.to||!state.from||!state.to)return '<p role="alert">Selecciona un rango de fechas válido.</p>';
 const period=resultsInRange(lines,state.from,state.to);
 return (state.mode==='hourly'&&period.some(line=>!line.hour)?'<p class="muted">La vista por hora incluye las ventas con hora registrada.</p>':'')+
  resultsAnalysisCharts(resultsAnalysisSeries(period,state));
}

function resultsAnalysisCharts(series){
 if(!series.length)return '<p class="muted">No hay ventas registradas para este período y clasificación.</p>';
 return (series.some(row=>row.unknown)?'<p class="muted">Los grupos con artículos o servicios sin costo registrado muestran el costo y el margen como Sin datos.</p>':'')+
  resultsBarChart(series,['Ventas netas','Costo de venta'],['sales','cost'],'analysis')+
  '<h3 class="operation-section">Margen porcentual</h3>'+
  resultsBarChart(series,['Margen porcentual'],['margin'],'analysis-margin');
}

function resultsReportPanel(kind,allLines,catalog,month){
 const state=resultsReportFilters[kind]??={month,span:kind==='monthly'?'6':'1',category:'',product:'',
  from:month+'-01',to:!resultsDemo&&month===today().slice(0,7)?today():resultsMonthEnd(month),mode:'daily'};
 const spans=kind==='goal'?[1,6,12]:[1,6,12,24];
 const heading=`<h2>${resultsReports[kind]}</h2>`;
 const panel=kind==='goal'?
  `<details id="results-goal-panel" class="card results-report" ${app.querySelector('#results-goal-panel')?.open?'open':''}><summary>${resultsReports[kind]}</summary>`:
  `<section class="card results-report">${heading}`;
 return `${panel}
  <form data-results-report="${kind}">
   <fieldset><legend>Período</legend><div class="results-classification">
   ${field('Mes','month','month','value="'+esc(state.month)+'"')}
   ${kind==='analysis'?
    field('Desde','from','date','value="'+esc(state.from)+'"')+field('Hasta','to','date','value="'+esc(state.to)+'"'):
    `<label>Ver <select name="span">${spans.map(span=>`<option value="${span}" ${Number(state.span)===span?'selected':''}>${span===1?'Mes seleccionado':span+' meses'}</option>`).join('')}</select></label>`}
   </div></fieldset>
   ${kind==='analysis'?resultsModeSelect('results-analysis-mode','Agrupar ventas',resultsChartModes,state.mode):''}
   <fieldset data-report-classification><legend>Clasificación</legend>${resultsClassification(catalog,state)}</fieldset>
  </form><div data-report-output>${resultsReportOutput(kind,state,allLines)}</div>${kind==='goal'?'</details>':'</section>'}`;
}

const resultsInRange=(lines,from,to)=>lines.filter(line=>line.date>=from&&line.date<=to);

function resultsProducts(lines){
 const products=new Map();
 for(const line of lines){
  if(!line.productCode)continue;
  const product=products.get(line.productCode)??{name:line.name,units:0,amount:0};
  product.units+=line.units;
  product.amount+=line.amount;
  products.set(line.productCode,product);
 }
 return products;
}

function resultsAverageTicket(lines){
 const receipts=lines.filter(line=>!line.credit);
 const count=new Set(receipts.map(line=>line.saleId)).size;
 return {count,value:count?receipts.reduce((total,line)=>total+line.amount,0)/count:null};
}

function resultsProductTable(heading,columns,rows,empty){
 return `<p class="muted">${heading}</p><div class="table-wrap"><table><thead><tr>${columns.map(label=>`<th>${label}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(row=>`<tr>${row.map(td).join('')}</tr>`).join('')||`<tr><td colspan="${columns.length}">${empty}</td></tr>`}</tbody></table></div>`;
}

function resultsProductComparison(description,rows){
 return `<p class="muted">${description}</p><div class="table-wrap" tabindex="0" role="region" aria-label="Comparación por producto"><table class="results-comparison-table">
  ${resultsComparisonHead('Producto')}<tbody>
  ${rows.map(row=>`<tr>${td(row.name)}${resultsComparisonCells(row.now,row.previous)}</tr>`).join('')||
    '<tr><td colspan="4">No hay productos para comparar.</td></tr>'}</tbody></table></div>`;
}

function resultsProductDifferences(period,baseline,ticket=false){
 const initial=ticket?resultsAverageTicket(baseline).count:1;
 const current=ticket?resultsAverageTicket(period).count:1;
 const before=resultsProducts(ticket?baseline.filter(line=>!line.credit):baseline);
 const after=resultsProducts(ticket?period.filter(line=>!line.credit):period);
 return [...new Set([...before.keys(),...after.keys()])].map(code=>{
  const name=after.get(code)?.name??before.get(code).name;
  const previous=(before.get(code)?.amount??0)/Math.max(1,initial),now=(after.get(code)?.amount??0)/Math.max(1,current);
  return {code,name,previous,now,delta:now-previous};
 }).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||a.name.localeCompare(b.name,'es-CL'));
}

function resultsWasteRecords(workspace,filter){
 const byCode=new Map(workspace.products.map(p=>[p.code,p.category]));
 const byName=new Map();
 for(const p of workspace.products)byName.set(p.name,byName.has(p.name)?null:p.category);
 return (workspace.stockMovements??[]).filter(move=>move.type==='waste'&&move.date>=filter.from&&move.date<=filter.to&&
   (!filter.product||move.code===filter.product)&&
   (!filter.category||(move.productCategory??(move.code?byCode.get(move.code):byName.get(move.product)))===filter.category));
}

function resultsProductDetail(period,baseline,filter,workspace){
 if(resultsImpactMode==='drivers')return '';
 if(resultsImpactMode==='waste'){
  const waste=resultsWasteRecords(workspace,filter);
  const units=waste.reduce((sum,move)=>sum+move.quantity,0);
  return resultsProductTable(`${units} unidades registradas como merma en el período principal.`,['Fecha','Producto','Unidades','Motivo'],
   [...waste].sort((a,b)=>b.date.localeCompare(a.date)).map(move=>[resultsDate(move.date),move.product,move.quantity,move.note||'—']),
   'No hay mermas registradas para estos filtros.');
 }
 if(resultsImpactMode==='most'||resultsImpactMode==='least'){
  const ranking=[...resultsProducts(period).values()].filter(row=>row.units>0);
  ranking.sort((a,b)=>(resultsImpactMode==='most'?b.units-a.units:a.units-b.units)||a.name.localeCompare(b.name,'es-CL'));
  return resultsProductTable('Hasta cinco productos, ordenados por unidades netas vendidas. Incluye solo productos con ventas netas positivas.',
   ['Producto','Unidades netas','Ventas netas'],ranking.slice(0,5).map(row=>[row.name,row.units,clp(row.amount)]),'No hay productos vendidos para estos filtros.');
 }
 const ticket=resultsImpactMode==='ticket';
 const rows=resultsProductDifferences(period,baseline,ticket).filter(row=>!resultsProductFocus||row.code===resultsProductFocus);
 const description=ticket?'Aporte en pesos por producto al promedio del ticket, dentro de los filtros actuales.':'Compara las ventas netas de cada producto entre ambos períodos.';
 return resultsProductComparison(rows.length>5?description+' Se muestran los cinco productos con mayor variación absoluta.':description,rows.slice(0,5))+
  (resultsProductFocus?'<button type="button" class="btn" data-results-clear-product>Ver todos los productos de la categoría</button>':'');
}

function resultsHighlights(period,baseline,category,current,comparison){
 let ideas;
 if(category){
  const products=resultsProductDifferences(period,baseline);
  const growth=products.find(row=>row.delta>0);
  const decline=products.find(row=>row.delta<0);
  const picks=[growth,decline].filter(Boolean);
  for(const row of products){
   if(picks.length>=2)break;
   if(!picks.includes(row))picks.push(row);
  }
  ideas=picks.map(row=>({kind:'product',item:row.code,topic:row.name,before:row.previous,after:row.now,
   context:row===growth?'Mayor alza en ventas':row===decline?'Mayor caída en ventas':'Otra variación en la categoría',action:'Ver comparación del producto'}));
 }else{
  const older=resultsAverageTicket(baseline).value,newer=resultsAverageTicket(period).value;
  const names=[...new Set([...current.groups.keys(),...comparison.groups.keys()])];
  const categoriesByChange=names.filter(name=>name!=='Sin clasificar').map(name=>{
   const before=comparison.groups.get(name)??0,after=current.groups.get(name)??0;
   return {name,before,after};
  }).sort((a,b)=>Math.abs(b.after-b.before)-Math.abs(a.after-a.before)||a.name.localeCompare(b.name,'es-CL'));
  const biggest=categoriesByChange[0];
  ideas=[
   ...(older!==null&&newer!==null?[{kind:'ticket',topic:'El ticket promedio neto',before:older,after:newer,action:'Ver qué productos explican el cambio'}]:[]),
   ...(biggest?[{kind:'category',item:biggest.name,topic:'Ventas de '+biggest.name,before:biggest.before,after:biggest.after,
    context:'Mayor impacto por categoría',action:'Comparar productos'}]:[])
  ];
 }
 return `<section class="card results-highlights"><h2>Cambios destacados</h2>
  ${ideas.length?`<div class="results-highlight-list">${ideas.map(idea=>{
   const {before,after}=idea;
   const delta=after-before;
   const change=delta===0?'Sin variación':(delta>0?'↑ ':'↓ ')+
    (before!==0?resultsPercent.format(Math.abs(delta/before)*100)+' %':resultsSigned(delta));
   const direction=delta<0?'finance-negative':delta>0?'finance-positive':'';
   return `<article>${idea.context?`<small class="results-highlight-context">${idea.context}</small>`:''}
    <strong>${esc(idea.topic)}</strong> <strong class="${direction}">${change}</strong>
    <p>Pasó de ${clp(before)} a ${clp(after)}.${before===0&&delta!==0?' Sin ventas en la comparación.':''}</p>
    <button type="button" class="btn" data-results-highlight="${idea.kind}" data-results-item="${esc(idea.item??'')}">${idea.action} →</button></article>`;
  }).join('')}</div>`:'<p>No hay ventas de productos para destacar en esta categoría.</p>'}
  ${category&&ideas.length===1?'<p class="muted results-note">Solo hay un producto con ventas en los períodos elegidos.</p>':''}</section>`;
}

function resultsImprovementProposals(period,baseline,filter,workspace){
 const products=workspace.products.filter(product=>(!filter.category||product.category===filter.category)&&(!filter.product||product.code===filter.product));
 const byCode=new Map(products.map(product=>[product.code,product]));
 const soldNow=resultsProducts(period.filter(line=>!line.credit));
 const soldBefore=resultsProducts(baseline.filter(line=>!line.credit));
 const differences=resultsProductDifferences(period,baseline);
 const waste=resultsWasteRecords(workspace,filter);
 const wasteByProduct=new Map();
 for(const move of waste){
  const key=move.code??move.product;
  const item=wasteByProduct.get(key)??{name:move.product,units:0};
  item.units+=move.quantity;
  wasteByProduct.set(key,item);
 }
 const wasteProposals=[...wasteByProduct.values()].sort((a,b)=>b.units-a.units).map(item=>({
  topic:'Reducir merma',name:item.name,evidence:`${item.units} unidades registradas como merma en el período actual.`,
  action:'Revisa el motivo y la fecha de vencimiento. Si se repite, compra lotes más pequeños y exhibe primero las unidades aptas que vencen antes.',
  target:'waste'
 }));
 const unsoldProducts=products.filter(product=>!soldNow.has(product.code)&&(
  product.stock>0&&(period.length>0||soldBefore.has(product.code))||
  product.stock==null&&soldBefore.has(product.code)
 )).sort((a,b)=>(soldBefore.get(b.code)?.units??0)-(soldBefore.get(a.code)?.units??0));
 const unsoldCodes=new Set(unsoldProducts.map(product=>product.code));
 const visibilityProposals=unsoldProducts.map(unsold=>{
  const previous=soldBefore.get(unsold.code)?.units??0;
  return {topic:'Dar visibilidad',name:unsold.name,
   evidence:previous?`De ${previous} unidades vendidas en el período comparado a 0 en el actual.`:'0 unidades vendidas en el período actual y stock disponible hoy.',
   action:'Ponlo a la vista en el mostrador y mide si se vende durante la próxima semana. Si sigue sin salir, prueba un pack con un producto de mayor rotación.',
   target:previous?'product':'',code:unsold.code};
 });
 const salesProposals=differences.filter(row=>row.previous>0&&row.delta<0&&!unsoldCodes.has(row.code)).map(decline=>{
  const product=byCode.get(decline.code);
  const price=product?(product.price??productSalePrice(product)):null;
  const floor=product&&Number.isFinite(product.cost)?Math.ceil(product.cost/.7):null;
  const promotion=floor&&price>floor?
   `Si pruebas un descuento, usa ${clp(floor)} como precio mínimo de referencia para conservar un margen del 30 % al costo actual.`:
   floor?'Prioriza la exhibición o un pack y revisa el margen antes de descontar.':'Si haces un pack o descuento de prueba, calcula primero el margen con el costo vigente.';
  return {topic:'Recuperar ventas',name:decline.name,
   evidence:`Pasó de ${clp(decline.previous)} a ${clp(decline.now)} (${resultsVariation(decline.delta,decline.previous)}).`,
   action:'Revisa si estuvo disponible y visible. '+promotion,target:'product',code:decline.code};
 });
 const groups=[wasteProposals,visibilityProposals,salesProposals];
 return [...groups.map(group=>group[0]).filter(Boolean),...groups.flatMap(group=>group.slice(1))].slice(0,4);
}

function resultsImprovements(proposals){
 return `<details class="card results-improvements" ${app.querySelector('details.results-improvements')?.open?'open':''}><summary>Propuestas de mejora</summary>
  <p class="muted">Acciones para probar según el período y la categoría seleccionados.${resultsDemo?' Basadas en datos ficticios.':''}</p>
  ${proposals.length?`<div class="results-improvement-list">${proposals.map(proposal=>`<article>
   <h3>${proposal.topic}</h3><strong>${esc(proposal.name)}</strong><p class="results-improvement-evidence">${esc(proposal.evidence)}</p>
   <p>${esc(proposal.action)}</p>${proposal.target?`<button type="button" class="btn" data-results-highlight="${proposal.target}" data-results-item="${esc(proposal.code??'')}">${proposal.target==='waste'?'Ver mermas':'Ver comparación'} →</button>`:''}
  </article>`).join('')}</div>`:'<p>No se detectaron caídas, productos sin ventas con stock disponible ni mermas para estos filtros.</p>'}</details>`;
}

function resultsCash(from,to,source){
 const movements=source.filter(move=>move.date>=from&&move.date<=to).sort((a,b)=>b.date.localeCompare(a.date));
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

function showRecordedResults(month){
 resultsDemo=false;
 setResultsMonth(month);
}

function resultsContext(){
 const workspace=resultsDemo&&!sharedMember?resultsDemoWorkspace():data;
 if(!resultsFilters)setResultsMonth(resultsDemo?workspace.endMonth:today().slice(0,7));
 const {from,to,compareFrom,compareTo}=resultsFilters;
 const allLines=resultsSaleLines(workspace);
 const lines=resultsFilteredLines(allLines,resultsFilters);
 const catalog=[
  ...workspace.products.map(product=>({category:product.category,productCode:product.code,name:product.name})),
  ...plans.map(plan=>({category:plan.type==='Membresía'?'Membresías':'Tickets',productCode:'service:'+plan.name,name:plan.name})),
  ...allLines
 ];
 const period=resultsInRange(lines,from,to),baseline=resultsInRange(lines,compareFrom,compareTo);
 return {workspace,allLines,catalog,lines,period,baseline};
}

function finance(){
 const {workspace,allLines,catalog,lines,period,baseline}=resultsContext();
 const {category,product,from,to,compareFrom,compareTo}=resultsFilters;
 const current=summarizeResults(lines,from,to),comparison=summarizeResults(lines,compareFrom,compareTo);
 const {drivers,breakdown}=resultsComparison(current,comparison,resultsProductDetail(period,baseline,resultsFilters,workspace));
 const notes=[
  'Ventas sin IVA, después de descuentos y notas de crédito. El costo usa los valores registrados por artículo.',
  ...(current.estimated||comparison.estimated?['Para ventas antiguas sin costo guardado, se usa el costo actual como estimación.']:[]),
  ...(current.unknown||comparison.unknown?['Hay productos o servicios sin costo registrado. El costo y el margen de esos períodos quedan sin datos.']:[])
 ];
 return heading('Resultados','Compara las ventas, el costo de venta y el margen entre períodos.',
  `<div class="row">${resultsDemo?'':'<button class="btn" data-open="cash">Registrar movimiento de caja</button>'}
   ${sharedMember?'':`<button type="button" class="btn ${resultsDemo?'primary':''}" data-results-demo>${resultsDemo?'Volver a datos registrados':'Ver demo de dos años'}</button>`}</div>`)+
  `${resultsDemo?`<div class="card results-demo-banner"><strong>Demostración · Datos ficticios</strong><span>${resultsRange(workspace.from,workspace.to)} · 24 meses completos</span></div>`:''}
  <h2 class="results-sales-title">Ventas comparativas</h2>
  <form id="results-filters" class="card results-filters">
  <fieldset data-main-classification><legend>Clasificación</legend>${resultsClassification(catalog,resultsFilters)}</fieldset>
  <fieldset><legend>Período referencial</legend><div class="row">
   ${field('Desde','compareFrom','date','value="'+esc(compareFrom)+'"')}${field('Hasta','compareTo','date','value="'+esc(compareTo)+'"')}</div></fieldset>
  <fieldset><legend>Período a evaluar</legend><div class="row">
   ${field('Desde','from','date','value="'+esc(from)+'"')}${field('Hasta','to','date','value="'+esc(to)+'"')}</div></fieldset>
  <div id="results-filter-error" role="alert"></div>
  </form>
  <p class="results-period muted"><strong>Período a evaluar:</strong> ${resultsRange(from,to)} · <strong>Período referencial:</strong> ${resultsRange(compareFrom,compareTo)}${category?' · '+esc(category):''}${product?' · '+esc(catalog.find(item=>item.productCode===product)?.name??product):''}</p>
  <div class="cards results-kpis">
   ${resultsFinancialMetrics.map(metric=>resultsMetric(metric,current,comparison)).join('')}
  </div><p class="muted results-note">${notes.join(' ')} ${current.count?'':'Sin ventas registradas en el período a evaluar.'}</p>
  ${resultsFinancialTable(current,comparison,resultsFilters)}
  ${resultsHighlights(period,baseline,category,current,comparison)}
  <div class="results-grid results-comparison-grid">
   <section class="card"><h2>Evolución por período</h2>
   ${resultsBarChart([
    {...current,label:'A evaluar',fullLabel:'A evaluar · '+resultsRange(from,to),previous:comparison},
    {...comparison,label:'Referencial',fullLabel:'Referencial · '+resultsRange(compareFrom,compareTo)}
   ],resultsMoneySeries,resultsMoneyKeys,'comparison',{variation:true})}</section>${drivers}
  </div>
  <hr class="results-separator">
  ${resultsImprovements(resultsImprovementProposals(period,baseline,resultsFilters,workspace))}
  <div class="results-reports">${Object.keys(resultsReports).map(kind=>resultsReportPanel(kind,allLines,catalog,resultsDemo?workspace.endMonth:today().slice(0,7))).join('')}</div>
  ${resultsCash(from,to,resultsDemo?workspace.movements:recordedCashMovements())}
  ${breakdown}`;
}

function applyResultsFilters(form,focusName){
 const values=Object.fromEntries(new FormData(form));
 if(!form.checkValidity()||values.from>values.to||values.compareFrom>values.compareTo){
  form.querySelector('#results-filter-error').textContent='Completa ambos períodos. La fecha Desde debe ser anterior o igual a Hasta.';
  return;
 }
 resultsFilters=values;
 resultsProductFocus='';
 render();
 if(focusName)app.querySelector('#results-filters').elements.namedItem(focusName)?.focus({preventScroll:true});
}

app.addEventListener('submit',event=>{
 if(event.target.id!=='results-filters')return;
 event.preventDefault();
 applyResultsFilters(event.target,document.activeElement?.name);
});

app.addEventListener('change',event=>{
 const field=event.target;
 const form=field.form;
 if(form?.id==='results-filters'){
  if(field.name==='category'){
   form.querySelector('[data-main-classification]').innerHTML='<legend>Clasificación</legend>'+
    resultsClassification(resultsContext().catalog,{category:field.value,product:''});
  }
  applyResultsFilters(form,field.name);
  return;
 }
 if(form?.dataset.resultsReport){
  const kind=form.dataset.resultsReport;
  const state=Object.fromEntries(new FormData(form));
  if(kind==='analysis')state.mode=form.querySelector('#results-analysis-mode').value;
  if(field.name==='month'&&kind==='analysis'&&state.month){
   form.elements.from.value=state.from=state.month+'-01';
   form.elements.to.value=state.to=resultsMonthEnd(state.month);
  }
  if(!state.month)return;
  const {allLines,catalog}=resultsContext();
  if(field.name==='category'){
   state.product='';
   form.querySelector('[data-report-classification]').innerHTML='<legend>Clasificación</legend>'+resultsClassification(catalog,state);
   form.elements.category.focus();
  }
  resultsReportFilters[kind]=state;
  form.nextElementSibling.innerHTML=resultsReportOutput(kind,state,allLines);
  return;
 }
 if(field.id!=='results-impact-mode'||!Object.hasOwn(resultsImpactModes,field.value))return;
 resultsImpactMode=field.value;
 resultsProductFocus='';
 render();
 app.querySelector('#results-impact-mode').focus();
});

app.addEventListener('click',event=>{
 const point=event.target.closest('[data-results-chart-info]');
 if(!point)return;
 point.closest('.results-chart-wrap').querySelector('[data-results-chart-readout]').textContent=point.dataset.resultsChartInfo;
});

app.addEventListener('submit',event=>{
 if(event.target.matches('[data-results-report]'))event.preventDefault();
});

app.addEventListener('click',event=>{
 const button=event.target.closest('[data-results-highlight]');
 if(!button)return;
 const kind=button.dataset.resultsHighlight;
 const item=button.dataset.resultsItem;
 resultsImpactMode=kind==='ticket'?'ticket':kind==='waste'?'waste':'products';
 resultsProductFocus=kind==='product'?item:'';
 if(kind==='category')resultsFilters={...resultsFilters,category:item,product:''};
 render();
 const panel=app.querySelector('#results-impact');
 panel.scrollIntoView({block:'start'});
 panel.querySelector('select').focus({preventScroll:true});
});

app.addEventListener('click',event=>{
 if(sharedMember||!event.target.closest('[data-results-demo]'))return;
 if(resultsDemo){
  showRecordedResults(today().slice(0,7));
  if(resultsRecordedFilters)resultsFilters=resultsRecordedFilters;
 }else{
  resultsRecordedFilters=resultsFilters;
  resultsDemo=true;
  setResultsMonth(resultsDemoWorkspace().endMonth);
 }
 for(const kind of Object.keys(resultsReportFilters))delete resultsReportFilters[kind];
 resultsImpactMode='drivers';
 resultsProductFocus='';
 render();
 app.querySelector('[data-results-demo]').focus();
});

app.addEventListener('click',event=>{
 if(!event.target.closest('[data-results-clear-product]'))return;
 resultsProductFocus='';
 render();
 app.querySelector('#results-impact-mode').focus({preventScroll:true});
});
