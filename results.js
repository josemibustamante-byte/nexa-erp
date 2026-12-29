'use strict';

let resultsFilters;
let resultsRecordedFilters;
let resultsSimulation=false;
let filtersBeforeSimulation;
const resultsViewPreference='nexa-results-view';
let resultsDemo=true;
try{resultsDemo=sessionStorage.getItem(resultsViewPreference)!=='recorded';}catch{}
let resultsImpactMode='drivers';
let resultsExample='';
let resultsProductFocus='';
const resultsChartModes={weekday:'Por día de la semana',hourly:'Por hora',daily:'Por fecha'};
const resultsWeekdays=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const resultsWeekdayIndex=date=>(new Date(date+'T00:00:00Z').getUTCDay()+6)%7;
const resultsImpactModes={drivers:'Cambios del período',most:'Productos más vendidos',least:'Productos menos vendidos',waste:'Mermas registradas',products:'Comparar productos',ticket:'Aporte al ticket promedio'};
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

const resultsClassFrequencies={
 weekly:'1 vez por semana',twice:'2 veces por semana',single:'Clase suelta',unknown:'Frecuencia sin informar'
};

function resultsClassFrequency(name){
 const normalized=normalizeSaleText(name);
 if(/clase suelta/.test(normalized))return 'single';
 const days=new Set(normalized.match(/lunes|martes|miercoles|jueves|viernes|sabado|domingo/g)??[]);
 return days.size===2?'twice':days.size===1?'weekly':'unknown';
}

function resultsLineCategory(category,name){
 const normalized=normalizeSaleText(category||'');
 if(/^(bebida|bebidas|agua|aguas|alcohol|bebidas sin alcohol|bebidas alcoholicas|jugos)$/.test(normalized))return 'Bebidas';
 if(normalized==='membresias'&&/\btickets?\b/.test(normalizeSaleText(name)))return 'Tickets';
 return category||'Sin clasificar';
}

function resultsSaleLines(workspace){
 const products=new Map(workspace.products.map(product=>[product.code,product]));
 const byName=new Map();
 for(const product of workspace.products)byName.set(product.name,byName.has(product.name)?null:product);
 const services=new Map(plans.map(plan=>[plan.name,plan.type==='Membresía'?'Membresías':'Tickets']));
 const dailyPasses=plans.filter(plan=>plan.days===1&&plan.visits===1);
 const dailyNames=new Set(dailyPasses.map(plan=>normalizeSaleText(plan.name)));
 const dailyCodes=new Set(dailyPasses.map(plan=>plan.code));
 return workspace.sales.filter(isRecordedSale).flatMap(sale=>{
  const credit=Boolean(sale.creditOf)||sale.documentType==='Nota de crédito'||sale.total<0;
  const time=sale.createdAt?new Date(sale.createdAt):null;
  const hour=time&&!Number.isNaN(time.getTime())?saleTime.format(time).slice(0,2):'';
  return sale.lines.map(line=>{
   const service=!line.productCode&&services.get(line.name);
   const product=line.productCode?products.get(line.productCode):!service?byName.get(line.name):null;
   const category=resultsLineCategory(line.productCategory??product?.category??service,line.name);
   const name=category==='Arriendo'&&sale.monthlyAggregate?'Arriendo · sin desglose':line.name;
   const code=line.productCode??product?.code??'recorded:'+category+':'+normalizeSaleText(name);
   const historical=Number.isFinite(line.unitCost);
   const normalizedName=normalizeSaleText(line.name);
   const dailyEntry=!line.productCode&&!product&&(
    dailyNames.has(normalizedName)||dailyCodes.has(line.code)||
    /^(entrada|ticket|pase) diari[oa]$/.test(normalizedName)||
    (sale.monthlyAggregate&&category==='Tickets'&&normalizedName.startsWith('entradas · total mensual'))
   );
   const requiresCost=!dailyEntry&&!credit;
   const registeredCost=historical?line.unitCost:sale.historicalImport?null:product?.cost;
   const assumedCost=requiresCost&&!Number.isFinite(registeredCost)?
    approximateUnitCost(line.price,category):null;
   const unitCost=Number.isFinite(registeredCost)?registeredCost:assumedCost;
   const amount=(line.qty*line.price-(line.discountAmount??0))*(credit?-1:1);
   return {date:sale.date,hour,saleId:sale.id,credit,name,productCode:code,monthlyAggregate:sale.monthlyAggregate===true,historicalImport:sale.historicalImport===true,
    summaryOnly:Boolean(sale.monthlyAggregate&&!line.productCode),frequency:category==='Clases'?resultsClassFrequency(name):'',
    units:line.qty*(credit?-1:1),category,amount,
    cost:requiresCost&&Number.isFinite(unitCost)?unitCost*line.qty:0,
    estimated:requiresCost&&!historical&&Number.isFinite(registeredCost),
    assumedCost:assumedCost!==null,
    unknown:requiresCost&&!Number.isFinite(unitCost)};
  });
 });
}

function summarizeResults(lines,from,to){
 const summary={sales:0,cost:0,estimated:0,assumed:0,unknown:0,count:0,groups:new Map()};
 for(const line of lines){
  if(!resultsLineInRange(line,from,to))continue;
  summary.sales+=line.amount;
  summary.cost+=line.cost;
  summary.estimated+=Number(line.estimated);
  summary.assumed+=Number(Boolean(line.assumedCost));
  summary.unknown+=Number(line.unknown);
  summary.count++;
  summary.groups.set(line.category,(summary.groups.get(line.category)??0)+line.amount);
 }
 if(summary.unknown)summary.cost=null;
 summary.profit=summary.cost===null?null:summary.sales-summary.cost;
 summary.margin=summary.profit!==null&&summary.sales>0?summary.profit/summary.sales*100:null;
 return summary;
}

const resultsKpiLabels={sales:'Ventas netas',cost:'Costo de venta',profit:'Resultado',margin:'Margen sobre ventas'};

function resultsKpiRow(title,values,range='',compact=false){
 return `<section class="results-kpi-row ${compact?'results-kpi-delta':''}"><div class="between"><h2>${title}</h2>${range?`<small>${range}</small>`:''}</div>
  <div class="cards results-kpis">${Object.entries(resultsKpiLabels).map(([key,label])=>
   `<article class="card results-metric ${key==='profit'?'results-highlight':''}"><h3>${label}</h3><div class="results-kpi-value">${values[key]}</div></article>`
  ).join('')}</div></section>`;
}

function resultsPeriodValues(summary,incomplete){
 return {
  sales:incomplete&&!summary.count?null:summary.sales,
  cost:incomplete?null:summary.cost,
  profit:incomplete?null:summary.profit,
  margin:incomplete?null:summary.margin
 };
}

function resultsKpiRows(current,comparison,partial,partialCompare,filters){
 const actual=resultsPeriodValues(current,partial.length>0);
 const reference=resultsPeriodValues(comparison,partialCompare.length>0);
 const rowValues=values=>Object.fromEntries(Object.entries(values).map(([key,value])=>[key,
  `<strong>${value===null?'Sin datos':key==='margin'?resultsPercent.format(value)+' %':clp(value)}</strong>`]));
 const actualRow=resultsKpiRow(filters.mode==='single'?'Período seleccionado':'Período actual',rowValues(actual),resultsRange(filters.from,filters.to));
 if(filters.mode==='single')return actualRow;
 const variations=Object.fromEntries(Object.keys(resultsKpiLabels).map(key=>{
  if(partial.length||partialCompare.length||actual[key]===null||reference[key]===null)
   return [key,'<strong>Sin datos</strong>'];
  const difference=actual[key]-reference[key];
  const effect=key==='cost'?-difference:difference;
  const tone=effect>0?'finance-positive':effect<0?'finance-negative':'';
  const arrow=difference>0?'↑ ':difference<0?'↓ ':'';
  const value=key==='margin'?(difference>0?'+':difference<0?'−':'')+resultsPercent.format(Math.abs(difference))+' pp':resultsSigned(difference);
  return [key,`<strong class="${tone}">${arrow}${value}</strong>${key==='margin'?'':`<small>${resultsVariation(difference,reference[key])}</small>`}`];
 }));
 return actualRow+
  resultsKpiRow('Período comparado',rowValues(reference),resultsRange(filters.compareFrom,filters.compareTo))+
  resultsKpiRow('Variación',variations,'',true);
}

function resultsVariation(amount,base){
 if(!base)return amount===0?'0 %':'Sin base porcentual';
 const sign=amount>0?'+':amount<0?'−':'';
 return sign+resultsPercent.format(Math.abs(amount/base)*100)+' %';
}

const resultsComparisonHead=label=>`<colgroup><col class="results-comparison-name"></colgroup><colgroup span="2"></colgroup><colgroup><col></colgroup>
 <thead><tr><th scope="col" rowspan="2">${label}</th><th scope="colgroup" colspan="2">Período</th><th scope="col" rowspan="2">Variación</th></tr>
 <tr><th scope="col">Actual</th><th scope="col">Comparado</th></tr></thead>`;

function resultsComparisonCells(now,previous){
 return td(clp(now))+td(clp(previous))+resultsVariationCell(now,previous);
}

function resultsVariationCell(now,previous){
 const delta=now-previous;
 const direction=delta>0?'finance-positive':delta<0?'finance-negative':'';
 const percent=delta===0?'Sin variación':previous===0?'Sin base':resultsVariation(delta,previous);
 return `<td class="results-comparison-variation ${direction}"><strong>${resultsSigned(delta)}</strong><small>${percent}</small></td>`;
}

function resultsImpact(detail,highlights){
 return `<section class="card" id="results-impact"><div class="between results-chart-head"><h2>Qué movió el resultado</h2>
  ${resultsModeSelect('results-impact-mode','Ver análisis',resultsImpactModes,resultsImpactMode)}</div>
  ${resultsImpactMode==='drivers'?highlights:detail}</section>`;
}

function resultsBusinessLines(current,comparison){
 const names=[...new Set([...current.groups.keys(),...(comparison?.groups.keys()??[])])].sort((a,b)=>a.localeCompare(b,'es-CL'));
 const rows=names.map(name=>({name,now:current.groups.get(name)??0,previous:comparison?.groups.get(name)??0}));
 const values=rows.flatMap(({now,previous})=>comparison?[now,previous]:[now]);
 const low=values.reduce((min,value)=>Math.min(min,value),0);
 const high=values.reduce((max,value)=>Math.max(max,value),0);
 const span=high-low||1;
 const bar=(value,tone)=>`<div class="results-category-track" style="--zero:${-low/span*100}%">
   <i class="${tone}" style="left:${(Math.min(0,value)-low)/span*100}%;width:${Math.abs(value)/span*100}%"></i>
  </div>`;
 const salesCells=(now,previous)=>td(clp(now))+(comparison?td(clp(previous)):'');
 return `<details id="results-business-lines" class="card operation-section" ${app.querySelector('#results-business-lines')?.open?'open':''}>
  <summary>Ventas por categoría de negocio</summary>
  <div class="table-wrap" tabindex="0" role="region" aria-label="Ventas por categoría de negocio">
   <table class="results-category-table ${comparison?'results-category-table-compare':''}">
   <thead><tr><th scope="col">Categoría</th>
    <th scope="col"><i class="results-category-swatch results-category-current" aria-hidden="true"></i>${comparison?'Actual':'Ventas netas'}</th>
    ${comparison?'<th scope="col"><i class="results-category-swatch results-category-previous" aria-hidden="true"></i>Comparado</th>':''}
    <th scope="col" class="results-category-plot">Ventas netas</th>
    ${comparison?'<th scope="col">Variación</th>':''}
   </tr></thead>
   <tbody>${rows.map(({name,now,previous})=>`<tr><th scope="row">${esc(name)}</th>${salesCells(now,previous)}
    <td class="results-category-plot"><div class="results-category-bars" aria-hidden="true">
     ${bar(now,'results-category-current')}${comparison?bar(previous,'results-category-previous'):''}
    </div></td>
    ${comparison?resultsVariationCell(now,previous):''}</tr>`).join('')||
    `<tr><td colspan="${comparison?5:3}">No hay ventas para los filtros seleccionados.</td></tr>`}</tbody>
   <tfoot><tr><th scope="row">Total ventas</th>${salesCells(current.sales,comparison?.sales)}<td></td>
    ${comparison?resultsVariationCell(current.sales,comparison.sales):''}</tr></tfoot>
   </table>
  </div>
 </details>`;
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
 const direction=delta<0?'finance-negative':delta>0?'finance-positive':'';
 return `<td>${value===null?'Sin datos':clp(value)}<small class="results-monthly-variation ${direction}">${percent}</small></td>`;
}

const resultsMonthlyGoal=15000000;
const resultsReports={analysis:'Análisis de ventas',goal:'Meta y cumplimiento de las ventas'};
const resultsReportFilters={};

function resultsBarChart(series,labels,keys,id,{variation=false,scale=false,figures=true}={}){
 const values=series.flatMap(row=>keys.map(key=>row[key]??0));
 const max=values.reduce((largest,value)=>Math.max(largest,value),1);
 const min=values.reduce((smallest,value)=>Math.min(smallest,value),0);
 const rawStep=Math.max(1,(max-min)/4);
 const unit=10**Math.floor(Math.log10(rawStep));
 const step=[1,2,2.5,5,10].find(multiple=>multiple*unit>=rawStep)*unit;
 const upper=scale?Math.ceil(max/step)*step:max;
 const lower=scale?Math.floor(min/step)*step:min;
 const divisions=scale?Math.round((upper-lower)/step):4;
 const baseline=upper/(upper-lower)*100;
 return `<div class="results-chart-scroll" tabindex="0" role="region" aria-label="Gráfico ${esc(id)}">
  <div class="${scale?'results-chart-with-scale':''}">
  ${scale?`<div class="results-chart-scale" aria-label="Escala de ventas netas en pesos">
   ${Array.from({length:divisions+1},(_,index)=>`<span style="--tick:${100*index/divisions}%">${clp(Math.round(upper-index*step))}</span>`).join('')}
  </div>`:''}
  <div class="results-chart" style="--months:${series.length};--baseline:${baseline}%;--grid-step:${100/divisions}%">
  ${series.map(row=>`<div class="results-chart-month"><div class="results-chart-bars">
   ${keys.map((key,index)=>{
    const value=row[key],height=Math.abs(value??0)/(upper-lower)*100;
    return `<span class="results-bar results-bar-${index}" style="--bar-height:${height}%;--bar-top:${baseline-(value>0?height:0)}%"
     title="${esc(row.fullLabel)} · ${labels[index]}: ${value===null?'Sin datos':clp(value)}" aria-hidden="true"></span>`;
   }).join('')}</div><small title="${esc(row.fullLabel)}">${esc(row.label)}</small></div>`).join('')}
  </div></div></div>
  ${resultsChartFigures(series,labels,keys,id,variation,figures)}`;
}

function resultsChartFigures(series,labels,keys,id,variation=false,figures=true){
 return `<div class="row results-legend">${labels.map((label,index)=>`<span><i class="results-bar-${index}"></i>${label}</span>`).join('')}</div>
  ${figures?`<details class="operation-section" id="${id}-figures" ${(app.querySelector('#'+id+'-figures')?.open??(id==='comparison'))?'open':''}><summary>Ver cifras del gráfico</summary>
   <div class="table-wrap"><table><thead><tr><th>Intervalo</th>${labels.map(label=>`<th>${label}</th>`).join('')}</tr></thead>
   <tbody>${series.map(row=>`<tr>${td(row.fullLabel)}${keys.map(key=>variation&&row.previous?resultsChartCell(row,row.previous,key):td(row[key]===null?'Sin datos':clp(row[key]))).join('')}</tr>`).join('')}</tbody>
   </table></div></details>`:''}`;
}

function resultsPeriodLineChart(lines,from,to){
 const monthly=lines.some(line=>line.monthlyAggregate)||new Date(to)-new Date(from)>62*86400000;
 const series=monthly?[]:resultsAnalysisSeries(lines,{from,to,mode:'daily'});
 if(monthly){
  const byMonth=resultsGroupLines(lines.map(line=>({...line,month:line.date.slice(0,7)})),'month');
  for(let month=from.slice(0,7);month<=to.slice(0,7);month=shiftMonth(month,1)){
   const start=month===from.slice(0,7)?from:month+'-01';
   const end=month===to.slice(0,7)?to:resultsMonthEnd(month);
   series.push({label:month.slice(5)+'/'+month.slice(0,4),fullLabel:resultsRange(start,end),
    ...summarizeResults(byMonth.get(month)??[],start,end)});
  }
 }
 return `<p class="muted">${monthly?'Agrupado por mes.':'Agrupado por día.'}</p>`+resultsSalesLineChart(series,'period');
}

function resultsComparisonLineChart(period,baseline,filters){
 const ranges=[[filters.from,filters.to],[filters.compareFrom,filters.compareTo]];
 const longest=Math.max(...ranges.map(([start,end])=>(Date.parse(end)-Date.parse(start))/86400000+1));
 const monthly=longest>62,weekly=!monthly&&longest>14;
 const bucketSeries=(lines,[from,to])=>{
  const months=new Set(!monthly?lines.filter(line=>line.monthlyAggregate).map(line=>line.date.slice(0,7)):[]);
  const detailed=estimateMonthlySaleDates(lines,months);
  const buckets=[];
  let accumulatedSales=0;
  for(let start=from;start<=to;){
   const end=[to,monthly?resultsMonthEnd(start.slice(0,7)):dateOffset(start,weekly?6:0)].sort()[0];
   accumulatedSales+=summarizeResults(detailed,start,end).sales;
   buckets.push({sales:accumulatedSales,
    label:monthly?start.slice(5,7)+'/'+start.slice(0,4):start.slice(8)+'/'+start.slice(5,7),
    fullLabel:start===end?resultsDate(start):resultsRange(start,end)});
   start=dateOffset(end,1);
  }
  return {buckets,estimated:months.size>0};
 };
 const actual=bucketSeries(period,ranges[0]),compared=bucketSeries(baseline,ranges[1]);
 const rows=Array.from({length:Math.max(actual.buckets.length,compared.buckets.length)},(_,index)=>{
  const now=actual.buckets[index],previous=compared.buckets[index];
  const reference=[now?.label,previous?.label].filter(Boolean).join(' / ');
  return {label:weekly?'Semana '+(index+1):reference,reference:weekly?reference:'',
   fullLabel:'Actual: '+(now?.fullLabel??'—')+' · Comparado: '+(previous?.fullLabel??'—'),
   sales:now?.sales??null,comparedSales:previous?.sales??null,
   salesDate:now?.fullLabel,comparedSalesDate:previous?.fullLabel};
 });
 rows.unshift({label:'Inicio',fullLabel:'Inicio de ambos períodos',sales:0,comparedSales:0});
 const metrics=[
  {key:'sales',label:'Ventas netas actuales acumuladas',color:'#2563b2'},
  {key:'comparedSales',label:'Ventas netas comparadas acumuladas',color:'#b83242'}
 ];
 return `<div class="results-line-comparison">
  <p class="muted">Ventas netas acumuladas desde $0, con cortes por ${monthly?'mes':weekly?'semana':'día'}. Las fechas del eje muestran actual / comparado.</p>
  ${actual.estimated||compared.estimated?'<p class="muted">Los totales mensuales sin desglose se distribuyen con fechas estimadas.</p>':''}
  ${resultsSalesLineChart(rows,'comparison',metrics)}
  <p><strong>Total al cierre</strong> · Actual ${clp(actual.buckets.at(-1).sales)} · Comparado ${clp(compared.buckets.at(-1).sales)}</p>
 </div>`;
}

function resultsSalesLineChart(series,id,metrics=[{key:'sales',label:'Ventas netas',color:'#078a81'}]){
 const values=series.flatMap(row=>metrics.map(({key})=>row[key]??0));
 const min=Math.min(0,...values),max=Math.max(1,...values);
 const x=index=>series.length===1?334:90+488*index/(series.length-1);
 const y=value=>170-150*(value-min)/(max-min);
 const ticks=Array.from({length:5},(_,index)=>min+(max-min)*index/4);
 const labelCount=Math.min(5,series.length);
 const labelIndexes=new Set(Array.from({length:labelCount},(_,i)=>labelCount===1?0:Math.round(i*(series.length-1)/(labelCount-1))));
 return `<svg viewBox="0 0 600 ${series.some(row=>row.reference)?216:200}" width="100%" role="img" aria-label="Evolución de ventas netas" font-size="12">
   ${ticks.map((value,index)=>index>0&&Math.round(value)===Math.round(ticks[index-1])?'':`<line x1="90" x2="578" y1="${y(value)}" y2="${y(value)}" stroke="#d8e2ea"></line>
    <text x="84" y="${y(value)+4}" fill="currentColor" text-anchor="end">${clp(Math.round(value))}</text>`).join('')}
   ${series.map((row,index)=>labelIndexes.has(index)
    ?`<text x="${x(index)}" y="190" text-anchor="${index===series.length-1&&series.length>1?'end':'middle'}" fill="currentColor">${esc(row.label)}${row.reference?`<tspan x="${x(index)}" dy="14">${esc(row.reference)}</tspan>`:''}</text>`:'').join('')}
   ${metrics.map(({key,label,color})=>{
    const path=series.map((row,index)=>row[key]===null?'':`${index===0||series[index-1][key]===null?'M':'L'}${x(index)} ${y(row[key])}`).join(' ');
    return `<path d="${path}" fill="none" stroke="${color}" stroke-width="2"></path>
     ${series.map((row,index)=>row[key]===null?'':`<circle cx="${x(index)}" cy="${y(row[key])}" r="3" fill="${color}">
      <title>${esc(row[key+'Date']??row.fullLabel)} · ${label}: ${clp(row[key])}</title></circle>`).join('')}`;
   }).join('')}
  </svg>
  ${resultsChartFigures(series,metrics.map(metric=>metric.label),metrics.map(metric=>metric.key),id)}`;
}

function resultsClassification(catalog,filter){
 const option=(value,label,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;
 const names=[...new Set(catalog.map(item=>item.category))].sort((a,b)=>a.localeCompare(b,'es-CL'));
 const available=new Map(catalog.filter(item=>(!filter.category||item.category===filter.category)&&
  (!filter.frequency||item.frequency===filter.frequency)).map(item=>[item.productCode,item.name]));
 const products=[...available].filter(([code])=>code).sort(([,a],[,b])=>a.localeCompare(b,'es-CL'));
 return `<div class="results-classification">
  <label>Categoría <select name="category">${option('','Todas las categorías',filter.category)}${names.map(name=>option(name,name,filter.category)).join('')}</select></label>
  ${filter.category==='Clases'?`<label>Frecuencia <select name="frequency">
   ${option('','Todas las frecuencias',filter.frequency)}
   ${Object.entries(resultsClassFrequencies).filter(([key])=>catalog.some(item=>item.frequency===key)).map(([key,label])=>option(key,label,filter.frequency)).join('')}
  </select></label>`:''}
  <label>Producto <select name="product">${option('','Todos los productos',filter.product)}${products.map(([code,name])=>option(code,name,filter.product)).join('')}</select></label></div>`;
}

function resultsFilteredLines(lines,{category,product,frequency}){
 return lines.filter(line=>(!category||line.category===category)&&(!product||line.productCode===product)&&(!frequency||line.frequency===frequency));
}

function resultsGroupLines(lines,key){
 const groups=new Map();
 for(const line of lines){
  const value=line[key];
  if(!groups.has(value))groups.set(value,[]);
  groups.get(value).push(line);
 }
 return groups;
}

function resultsAnalysisSeries(lines,{from,to,mode}){
 if(mode==='hourly'){
  const grouped=resultsGroupLines(lines,'hour');
  return Array.from({length:24},(_,hour)=>{
   const key=String(hour).padStart(2,'0'),label=key+':00';
   return {label,fullLabel:label,...summarizeResults(grouped.get(key)??[],from,to)};
  });
 }
 if(mode==='weekday'){
  const buckets=resultsWeekdays.map(()=>[]);
  for(const line of lines)buckets[resultsWeekdayIndex(line.date)].push(line);
  return resultsWeekdays.map((day,index)=>({label:day.slice(0,3),fullLabel:day,
   ...summarizeResults(buckets[index],from,to)}));
 }
 const grouped=resultsGroupLines(lines,'date');
 const series=[];
 for(let day=from;day<=to;day=dateOffset(day,1)){
  series.push({label:day.slice(8)+'/'+day.slice(5,7),fullLabel:resultsDate(day),
   ...summarizeResults(grouped.get(day)??[],day,day)});
 }
 return series;
}

const resultsGoalModes={daily:'Por día',weekly:'Por semana'};

function resultsGoalWeek(date){
 return dateOffset(date,-resultsWeekdayIndex(date));
}

function resultsGoalSettings(category){
 const goals=data.salesGoals;
 if(!category)return goals;
 return Object.hasOwn(goals?.categories??{},category)?goals.categories[category]:undefined;
}

function resultsGoalAllocation(date,settings){
 const weekly=settings?.weekly?.[resultsGoalWeek(date)]??settings?.recurringWeekly?.default;
 const month=date.slice(0,7);
 const amount=weekly??settings?.monthly?.[month];
 if(amount===undefined)return null;
 const index=weekly===undefined?Number(date.slice(8)):resultsWeekdayIndex(date)+1;
 const length=weekly===undefined?Number(resultsMonthEnd(month).slice(8)):7;
 return {rate:amount/length,rounded:Math.round(amount*index/length)-Math.round(amount*(index-1)/length)};
}

function resultsDailyGoal(date,category=''){
 const goal=resultsGoalAllocation(date,resultsGoalSettings(category));
 if(category)return goal?.rounded??null;
 const categories=Object.values(data.salesGoals?.categories??{});
 if(goal)return goal.rounded;
 if(categories.length)return categories.reduce((sum,settings)=>sum+(resultsGoalAllocation(date,settings)?.rounded??0),0);
 const index=Number(date.slice(8)),length=Number(resultsMonthEnd(date.slice(0,7)).slice(8));
 return Math.round(resultsMonthlyGoal*index/length)-Math.round(resultsMonthlyGoal*(index-1)/length);
}

function resultsGoalConflict(goals,frequency,key){
 const categories=Object.values(goals.categories??{});
 if(!categories.length)return '';
 const dates=new Set();
 const addRange=(from,to)=>{
  for(let day=from;day<=to;day=dateOffset(day,1))dates.add(day);
 };
 if(frequency==='monthly')addRange(key+'-01',resultsMonthEnd(key));
 else if(frequency==='weekly')addRange(key,dateOffset(key,6));
 else{
  const allSettings=[goals,...categories];
  for(const settings of allSettings){
   for(const month of Object.keys(settings.monthly??{}))addRange(month+'-01',resultsMonthEnd(month));
   for(const week of Object.keys(settings.weekly??{}))addRange(week,dateOffset(week,6));
  }
  const recurringTotal=categories.reduce((sum,settings)=>sum+(settings.recurringWeekly?.default??0),0);
  const recurringLimit=goals.recurringWeekly?.default;
  if(recurringLimit!==undefined&&recurringTotal>recurringLimit)
   return 'Las metas semanales de las categorías suman '+clp(recurringTotal)+' y superan la meta general de '+clp(recurringLimit)+'.';
 }
 const affectedMonths=new Set([...dates].map(day=>day.slice(0,7)));
 for(const [month,limit] of Object.entries(goals.monthly??{})){
  if(!affectedMonths.has(month))continue;
  let allocated=0;
  const end=resultsMonthEnd(month);
  for(let day=month+'-01';day<=end;day=dateOffset(day,1)){
   allocated+=categories.reduce((sum,settings)=>sum+(resultsGoalAllocation(day,settings)?.rounded??0),0);
  }
  if(allocated>limit){
   return 'No se puede guardar. En '+financeLabel(month)+', las metas de las categorías sumarían '+clp(allocated)+
    ' y la meta general del mes es '+clp(limit)+'. Ajusta la meta de la categoría o aumenta la meta general del mes.';
  }
 }
 for(const day of dates){
  const hasWeeklyLimit=(goals.weekly?.[resultsGoalWeek(day)]??goals.recurringWeekly?.default)!==undefined;
  if(!hasWeeklyLimit)continue;
  const general=resultsGoalAllocation(day,goals);
  const allocated=categories.reduce((sum,settings)=>sum+(resultsGoalAllocation(day,settings)?.rate??0),0);
  if(allocated-general.rate>0.0001)
   return 'Para el '+resultsDate(day)+', las metas de categoría superan la meta general al repartirlas entre los días. Ajusta el monto o aumenta la meta general.';
 }
 return '';
}

function resultsGoalChart(lines,{from,to,mode,category}){
 const weekly=mode==='weekly';
 const months=new Set();
 for(let month=from.slice(0,7);month<=to.slice(0,7);month=shiftMonth(month,1))months.add(month);
 const estimated=lines.some(line=>line.monthlyAggregate&&months.has(line.date.slice(0,7)));
 const reportLines=estimated?estimateMonthlySaleDates(lines,months):lines;
 const byDate=resultsGroupLines(resultsInRange(reportLines,from,to),'date');
 const series=[];
 let days=0,missingDays=0,generalTotal=0,allocatedTotal=0;
 const categorySettings=Object.values(data.salesGoals?.categories??{});
 for(let day=from;day<=to;day=dateOffset(day,1)){
  const target=resultsDailyGoal(day,category);
  generalTotal+=category?resultsDailyGoal(day):target;
  if(!category)allocatedTotal+=categorySettings.reduce((sum,settings)=>sum+(resultsGoalAllocation(day,settings)?.rounded??0),0);
  if(!weekly||day===from||resultsWeekdayIndex(day)===0){
   series.push({label:weekly?'Semana '+(series.length+1):day.slice(8)+'/'+day.slice(5,7),
    start:day,fullLabel:resultsDate(day),sales:0,target:0,missingDays:0});
  }
  const bucket=series.at(-1);
  bucket.fullLabel=bucket.start===day?resultsDate(day):resultsRange(bucket.start,day);
  bucket.sales+=(byDate.get(day)??[]).reduce((sum,line)=>sum+line.amount,0);
  bucket.target+=target??0;
  if(target===null){
   missingDays++;
   bucket.missingDays++;
  }
  days++;
 }
 const sales=series.reduce((sum,row)=>sum+row.sales,0);
 const target=series.reduce((sum,row)=>sum+row.target,0);
 const pct=target&&!missingDays?sales/target*100:null;
 const hasGoals=missingDays<days;
 const missingLabel=hasGoals?'Meta incompleta':'Sin meta';
 const amount=sales-target;
 const recurring=resultsGoalSettings(category)?.recurringWeekly?.default;
 return (estimated?'<p class="muted">Los totales históricos se reparten de forma estimada en los intervalos parciales.</p>':'')+
  (recurring?`<p><strong>Meta base por semana completa:</strong> ${clp(recurring)}</p>`:'')+
  (!category&&categorySettings.length?`<p><strong>Asignado a categorías:</strong> ${clp(allocatedTotal)} ·
   ${allocatedTotal>target?`<strong class="finance-negative">Exceso sobre la meta general: ${clp(allocatedTotal-target)}</strong>`:'Por repartir: '+clp(target-allocatedTotal)}</p>`:'')+
  (category&&hasGoals&&generalTotal>0?`<p><strong>Parte de la meta general:</strong> ${resultsPercent.format(target/generalTotal*100)} %</p>`:'')+
  (missingDays?`<p class="muted">${hasGoals?'Hay fechas del período sin meta de categoría.':'Esta categoría aún no tiene metas para las fechas elegidas.'}</p>`:'')+
  resultsBarChart(series.map(row=>row.missingDays?{...row,target:null}:row),['Ventas netas',weekly?'Meta semanal':'Meta diaria'],['sales','target'],'goal',{scale:true,figures:false})+
  `<div class="results-goal-kpis">
   ${[['Venta actual',clp(sales)],['Meta del período',missingDays?missingLabel:clp(target)],['Meta diaria promedio',missingDays?missingLabel:clp(Math.round(target/days))],['Variación en pesos',missingDays?missingLabel:resultsSigned(amount),missingDays?'':amount<0?'finance-negative':'finance-positive'],
    ['Cumplimiento',pct===null?(missingDays?missingLabel:'Sin meta'):resultsPercent.format(pct)+' %'],['Pendiente',pct===null?(missingDays?missingLabel:'Sin meta'):resultsPercent.format(Math.max(0,100-pct))+' %']].map(([label,value,tone])=>
    `<div><small>${label}</small><strong class="${tone??''}">${value}</strong></div>`).join('')}
  </div>
  <section class="operation-section"><h3>Cumplimiento ${weekly?'por semana':'por día'}</h3>
   <div class="table-wrap" tabindex="0" role="region" aria-label="Cumplimiento de la meta"><table>
    <thead><tr><th>${weekly?'Semana':'Fecha'}</th><th>Ventas netas</th><th>Meta</th><th>Cumplimiento</th><th>Saldo frente a la meta</th></tr></thead>
    <tbody>${series.map(row=>{
     const delta=row.sales-row.target;
     const tone=row.missingDays?'':delta<0?'finance-negative':'finance-positive';
     const balance=row.missingDays?'Sin meta completa':delta<0?'Faltaron '+clp(-delta):delta>0?'Superada por '+clp(delta):'Meta alcanzada';
     return `<tr><th scope="row">${row.fullLabel}</th>${td(clp(row.sales))}${td(row.missingDays?'Sin meta completa':clp(row.target))}
      ${td(row.target&&!row.missingDays?resultsPercent.format(row.sales/row.target*100)+' %':'Sin meta')}<td class="${tone}">${balance}</td></tr>`;
    }).join('')}</tbody>
   </table></div>
  </section>`;
}

function resultsWeekdayFigures(lines){
 const dated=[...resultsGroupLines(lines,'date')].sort(([a],[b])=>a.localeCompare(b));
 return `<details class="operation-section" id="analysis-figures" ${app.querySelector('#analysis-figures')?.open?'open':''}><summary>Ver cifras del gráfico</summary>
  ${lines.some(line=>line.summaryOnly)?'<p class="muted">Las unidades se muestran cuando existe el desglose completo de la fecha.</p>':''}
  <div class="table-wrap"><table><thead><tr><th>Día</th><th>Fecha</th><th>Unidades vendidas</th><th>Ventas netas</th></tr></thead>
  <tbody>${dated.map(([date,rows])=>{
   const units=rows.some(line=>line.summaryOnly)?'Sin desglose':resultsPercent.format(rows.reduce((sum,line)=>sum+line.units,0));
   const sales=rows.reduce((sum,line)=>sum+line.amount,0);
   return `<tr><th scope="row">${resultsWeekdays[resultsWeekdayIndex(date)]}</th>${td(resultsDate(date))}${td(units)}${td(clp(sales))}</tr>`;
  }).join('')}</tbody></table></div>
 </details>`;
}

function resultsReportOutput(kind,state,allLines){
 const lines=resultsFilteredLines(allLines,state);
 if(state.from>state.to||!state.from||!state.to)return '<p role="alert">Selecciona un rango de fechas válido.</p>';
 if(kind==='goal')return `<p class="muted">La meta del período suma las metas diarias de las fechas elegidas. Las metas semanales tienen prioridad sobre las mensuales. Si el rango corta una semana, se cuenta solo la parte de los días incluidos. ${state.category?'Se usa la meta de '+esc(state.category)+'.':'Se usa la meta general del negocio.'}</p>`+
  resultsGoalChart(lines,state);
 const {from,to}=state;
 const reportLines=addHistoricalAnalysisTimes(lines,from,to);
 const period=reportLines.filter(line=>line.monthlyAggregate?line.date>=from&&line.date.slice(0,7)+'-01'<=to:resultsLineInRange(line,from,to));
 const dated=period.filter(line=>!line.monthlyAggregate);
 const eligible=state.mode==='hourly'?dated.filter(line=>line.hour):dated;
 const notes=[
  ...(state.mode==='weekday'?['Suma de cada día de la semana dentro del período.']:[]),
  ...(state.mode==='hourly'?[from===to?'Horarios del '+resultsDate(from)+'.':'Cada barra horaria reúne las ventas de esa hora en todo el período.']:[]),
  ...(period.some(line=>line.monthlyAggregate)?['Se excluyen los totales mensuales sin desglose por fecha.']:[]),
  ...(state.mode==='hourly'&&dated.some(line=>!line.hour)?['Se excluyen las ventas sin hora registrada.']:[]),
  ...(eligible.some(line=>line.estimatedDate)?['Incluye fechas estimadas para ventas históricas.']:[]),
  ...(state.mode==='hourly'&&eligible.some(line=>line.estimatedDate||line.estimatedHour)?['Incluye horarios de prueba para el histórico sin hora.']:[])
 ];
 const context=notes.map(note=>`<p class="muted">${note}</p>`).join('');
 if(!eligible.length)return context+'<p>No hay ventas con el detalle necesario para estos filtros.</p>';
 const series=resultsAnalysisSeries(eligible,{...state,from,to});
 const peak=series.reduce((best,row)=>row.sales>best.sales?row:best);
 return context+(peak.sales>0?`<p><strong>Mayor venta neta:</strong> ${esc(peak.fullLabel)} · ${clp(peak.sales)}</p>`:'')+
  resultsBarChart(series,['Ventas netas'],['sales'],kind,{scale:true,figures:state.mode!=='weekday'})+
  (state.mode==='weekday'?resultsWeekdayFigures(eligible):'');
}

function resultsReportPanel(kind,allLines,catalog,month){
 const state=resultsReportFilters[kind]??={category:'',product:'',
  from:month+'-01',to:resultsMonthEnd(month),mode:kind==='goal'?'weekly':'weekday'};
 const modes=kind==='goal'?resultsGoalModes:resultsChartModes;
 const heading=`<h2>${resultsReports[kind]}</h2>`;
 const panel=kind==='goal'?
  `<details id="results-goal-panel" class="card results-report" ${app.querySelector('#results-goal-panel')?.open?'open':''}><summary>${resultsReports[kind]}</summary>`:
  `<section class="card results-report results-sales-analysis">${heading}`;
 return `${panel}
  <form data-results-report="${kind}" class="${kind==='goal'?'results-goal-filters':''}">
   <div class="results-analysis-period-controls">
    <fieldset><legend>Período</legend>
    ${resultsRangePicker('Elegir fechas','from','to',state.from,state.to,true)}
    </fieldset>
    <fieldset><legend>Agrupación</legend>
    <select name="mode" id="results-${kind}-mode" aria-label="Agrupación">
     ${Object.entries(modes).map(([value,label])=>`<option value="${value}" ${value===state.mode?'selected':''}>${label}</option>`).join('')}
    </select>
    </fieldset>
   </div>
   <fieldset data-report-classification><legend>Clasificación</legend>${resultsClassification(catalog,state)}</fieldset>
   ${kind==='goal'?'<button type="button" class="btn primary" data-register-sales-goal>Registrar metas</button>':''}
  </form><div data-report-output>${resultsReportOutput(kind,state,allLines)}</div>${kind==='goal'?'</details>':'</section>'}`;
}

function resultsLineInRange(line,from,to){
 return line.date>=from&&line.date<=to&&(!line.monthlyAggregate||from<=line.date.slice(0,7)+'-01');
}
const resultsInRange=(lines,from,to)=>lines.filter(line=>resultsLineInRange(line,from,to));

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
 if(lines.some(line=>line.monthlyAggregate||line.estimatedDate))return {count:0,value:null};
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

function resultsProductRanking(period,ascending=false){
 const ranking=[...resultsProducts(period.filter(line=>!line.summaryOnly)).values()].filter(row=>row.units>0);
 ranking.sort((a,b)=>(ascending?a.units-b.units:b.units-a.units)||b.amount-a.amount||a.name.localeCompare(b.name,'es-CL'));
 return resultsProductTable('Hasta cinco productos, ordenados por unidades netas vendidas.',
  ['Producto','Unidades netas','Ventas netas'],
  ranking.slice(0,5).map(row=>[row.name,row.units,clp(row.amount)]),
  'No hay productos con unidades netas vendidas para estos filtros.');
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
 if(resultsImpactMode==='most'||resultsImpactMode==='least')
  return resultsProductRanking(period,resultsImpactMode==='least');
 const ticket=resultsImpactMode==='ticket';
 if(ticket&&[...period,...baseline].some(line=>line.monthlyAggregate||line.estimatedDate))return '<p>El ticket promedio requiere ventas individuales de ambos períodos.</p>';
 if(resultsExample){
  const rows=ticket?[['Barra de proteína',1800,2150],['Agua mineral',1200,1450],['Otros artículos',2000,2000]]:
   [['Energética',60000,49200],['Agua mineral',40000,32800]];
  return resultsProductComparison('Ejemplo ficticio para revisar cómo se ve la comparación.',
   rows.map(([name,previous,now])=>({name,previous,now})));
 }
 const rows=resultsProductDifferences(period,baseline,ticket).filter(row=>!resultsProductFocus||row.code===resultsProductFocus);
 const description=ticket?'Aporte en pesos por producto al promedio del ticket, dentro de los filtros actuales.':'Compara las ventas netas de cada producto entre ambos períodos.';
 return resultsProductComparison(rows.length>5?description+' Se muestran los cinco productos con mayor variación absoluta.':description,rows.slice(0,5))+
  (resultsProductFocus?'<button type="button" class="btn" data-results-clear-product>Ver todos los productos de la categoría</button>':'');
}

function resultsHighlights(period,baseline){
 const picks=resultsProductDifferences(period,baseline).slice(0,5);
 return `<section class="results-integrated-highlights"><h3>Cambios destacados</h3>
  ${resultsProductComparison('Ventas netas por producto en ambos períodos.',picks)}
 </section>`;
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

function showRecordedResults(month){
 resultsDemo=false;
 resultsSimulation=false;
 setResultsMonth(month);
 resultsExample='';
}

function resultsContext(){
 const workspace=resultsDemo?resultsDemoWorkspace():data;
 if(!resultsFilters)setResultsMonth(resultsDemo?workspace.endMonth:today().slice(0,7));
 const {from,to,compareFrom,compareTo}=resultsFilters;
 const recordedLines=resultsSaleLines(workspace);
 const simulation=page==='finanzas'&&resultsSimulation&&!resultsDemo;
 const allLines=simulation?simulateProductSales(recordedLines):recordedLines;
 const canSimulate=!resultsDemo&&recordedLines.some(canSimulateProduct);
 const filtered=resultsFilteredLines(allLines,resultsFilters);
 const comparing=resultsFilters.mode!=='single';
 const estimatedMonths=new Set([
  ...resultsIncompleteMonths(filtered,from,to),...(comparing?resultsIncompleteMonths(filtered,compareFrom,compareTo):[])
 ]);
 const lines=estimateMonthlySaleDates(filtered,estimatedMonths);
 const hasImportedCatalog=workspace.products.some(product=>product.importSource)||workspace.sales.some(sale=>sale.historicalImport);
 const catalog=[
  ...workspace.products.filter(product=>!simulation&&(!hasImportedCatalog||product.importSource)).map(product=>({
   category:resultsLineCategory(product.category,product.name),productCode:product.code,name:product.name
  })),
  ...allLines
 ];
 const period=resultsInRange(lines,from,to),baseline=comparing?resultsInRange(lines,compareFrom,compareTo):[];
 return {workspace,allLines,catalog,lines,period,baseline,simulation,canSimulate,estimatedMonths};
}

function resultsIncompleteMonths(lines,from,to){
 return [...new Set(lines.filter(line=>line.monthlyAggregate&&line.date>=from&&
  line.date.slice(0,7)+'-01'<=to&&!resultsLineInRange(line,from,to)).map(line=>line.date.slice(0,7)))].sort();
}

function resultsPeriodNotice(months,label,period){
 if(!months.length)return '';
 return `<div class="card operation-section" role="status">
  <strong>${label} incompleto para datos mensuales</strong>
  <p>Quedó fuera el total de ${esc(months.map(month=>financeLabel(month)).join(', '))}. El archivo no trae ventas diarias para ese total.</p>
  <button type="button" class="btn" data-results-expand-period="${period}">Incluir mes${months.length===1?'':'es'} completo${months.length===1?'':'s'}</button>
 </div>`;
}

function finance(){
 const {workspace,allLines,catalog,lines,period,baseline,simulation,canSimulate,estimatedMonths}=resultsContext();
 const {category,product,from,to,compareFrom,compareTo}=resultsFilters;
 const comparing=resultsFilters.mode!=='single';
 const current=summarizeResults(lines,from,to),comparison=summarizeResults(comparing?lines:[],compareFrom,compareTo);
 const partial=resultsIncompleteMonths(lines,from,to);
 const partialCompare=comparing?resultsIncompleteMonths(lines,compareFrom,compareTo):[];
 const comparable=comparing&&!partial.length&&!partialCompare.length;
 const drivers=comparable?resultsImpact(resultsProductDetail(period,baseline,resultsFilters,workspace),resultsHighlights(period,baseline)):'';
 const breakdown=comparable||(!comparing&&!partial.length)?resultsBusinessLines(current,comparing?comparison:null):'';
 const units=(product||(!comparing&&category))&&period.length&&!period.some(line=>line.summaryOnly)?period.reduce((sum,line)=>sum+line.units,0):null;
 const referenceUnits=product&&baseline.length&&!baseline.some(line=>line.summaryOnly)?baseline.reduce((sum,line)=>sum+line.units,0):null;
 const notes=[
  'Ventas después de descuentos y devoluciones, sobre montos registrados. Las entradas diarias se consideran sin costo directo.',
  ...(allLines.some(line=>line.monthlyAggregate)?['Los totales históricos se conservan íntegros al comparar meses completos.']:[]),
  ...(current.estimated||comparison.estimated?['Para ventas antiguas sin costo guardado, se usa el costo actual como estimación.']:[]),
  ...(current.assumed||comparison.assumed?['Costos estimados para ventas sin costo registrado: 35 % del precio para bebidas, 30 % para snacks y 33 % para los demás artículos y servicios.']:[]),
  ...(current.unknown||comparison.unknown?['Faltan costos unitarios históricos. El costo, el resultado y el margen de esos períodos quedan sin datos.']:[])
 ];
 return heading('Resultados','Consulta las ventas, el costo de venta y el margen de uno o dos períodos.',
  `<div class="row">${resultsDemo||simulation?'':'<button class="btn" data-open="cash">Registrar movimiento de caja</button>'}
   ${canSimulate?`<button type="button" class="btn ${simulation?'primary':''}" data-results-simulation aria-pressed="${simulation}">${simulation?'Volver al histórico':'Simular ventas por día'}</button>`:''}
   ${simulation?'':`<button type="button" class="btn ${resultsDemo?'primary':''}" data-results-demo>${resultsDemo?'Volver a datos registrados':'Ver demo de dos años'}</button>`}</div>`)+
  `${resultsDemo?`<div class="card results-demo-banner"><strong>Demostración · Datos ficticios</strong><span>${resultsRange(workspace.from,workspace.to)} · 24 meses completos</span></div>`:''}
  ${simulation?`<div class="card results-demo-banner">
   <strong>Simulación · Productos del histórico</strong>
   <span>Los totales mensuales son los del Excel. Fechas, horas y costos son supuestos de prueba. Costo estimado: 35 % para bebidas, 30 % para snacks y 33 % para otros productos, sobre el precio promedio del último mes con ventas del producto.</span>
   <button type="button" class="btn" data-results-download-simulation>Descargar CSV de la simulación</button>
  </div>`:''}
  <form id="results-filters" class="card results-filters">
  <fieldset data-main-classification><legend>Clasificación</legend>${resultsClassification(catalog,resultsFilters)}</fieldset>
  <input type="hidden" name="mode" value="${comparing?'compare':'single'}">
  <fieldset><legend><button type="button" class="btn" data-results-period-mode="single" aria-pressed="${!comparing}">Seleccionar período</button></legend>
   <div data-results-period-slot="single" ${comparing?'hidden':''}>${comparing?'':resultsRangePicker('Período seleccionado','from','to',from,to)}</div>
  </fieldset>
  <fieldset><legend><button type="button" class="btn" data-results-period-mode="compare" aria-pressed="${comparing}">Comparación</button></legend>
   <div data-results-period-slot="compare" ${comparing?'':'hidden'}>
    ${comparing?resultsRangePicker('Período actual','from','to',from,to):''}
    ${resultsRangePicker('Período comparado','compareFrom','compareTo',compareFrom,compareTo)}
   </div>
  </fieldset>
  <button type="submit" class="btn primary">Aplicar filtros</button><div id="results-filter-error" role="alert"></div>
  <p class="muted results-mode-hint" role="status" hidden></p>
  </form>
  <p class="results-period muted"><strong>${comparing?'Período actual':'Período seleccionado'}:</strong> ${resultsRange(from,to)}${comparing?` · <strong>Período comparado:</strong> ${resultsRange(compareFrom,compareTo)}`:''}${category?' · '+esc(category):''}${product?' · '+esc(catalog.find(item=>item.productCode===product)?.name??product):''}</p>
  ${resultsPeriodNotice(partial,'Período actual','current')}
  ${resultsPeriodNotice(partialCompare,'Período comparado','reference')}
  ${estimatedMonths.size?`<div class="card operation-section" role="status"><strong>Fechas estimadas</strong>
   <p>Se repartieron los totales mensuales de ${esc([...estimatedMonths].sort().map(month=>financeLabel(month)).join(', '))}. Las ventas con fecha registrada conservan su día original.</p></div>`:''}
  ${resultsKpiRows(current,comparison,partial,partialCompare,resultsFilters)}
  <p class="muted results-note">${notes.join(' ')}</p>
  ${units!==null?`<p class="results-note"><strong>${resultsPercent.format(units)} unidades netas vendidas</strong>${comparable&&referenceUnits!==null?` · ${resultsPercent.format(referenceUnits)} en el comparado`:''}</p>`:''}
  <details id="results-comparison-panel" class="card operation-section results-comparison-panel" ${app.querySelector('#results-comparison-panel')?.open?'open':''}>
   <summary>${comparing?'Evolución por período y qué movió el resultado':'Ventas y productos del período'}</summary>
   <div class="results-grid results-comparison-grid">
   <section class="card"><h2>Evolución por período</h2>
   ${comparing?resultsComparisonLineChart(period,baseline,resultsFilters):resultsPeriodLineChart(period,from,to)}</section>${comparing?(drivers??''):`<section class="card" id="results-period-products">
    <h2>Productos más vendidos</h2>
    ${resultsProductRanking(period)}
   </section>`}
   </div></details>
  <hr class="results-separator">
  ${comparable&&!simulation?resultsImprovements(resultsImprovementProposals(period,baseline,resultsFilters,workspace)):''}
  <div class="results-reports">${Object.keys(resultsReports).map(kind=>resultsReportPanel(kind,allLines,catalog,resultsDemo?workspace.endMonth:simulation?(allLines.at(-1)?.date.slice(0,7)??today().slice(0,7)):today().slice(0,7))).join('')}</div>
  ${breakdown}`;
}

app.addEventListener('click',event=>{
 if(event.target.closest('[data-results-download-simulation]')){
  if(resultsSimulation)downloadResultsSimulation(resultsContext().allLines);
  return;
 }
 if(!event.target.closest('[data-results-simulation]'))return;
 if(resultsSimulation){
  resultsSimulation=false;
  resultsFilters=filtersBeforeSimulation;
 }else{
  const lastMonth=resultsContext().allLines.filter(canSimulateProduct).map(line=>line.date.slice(0,7)).sort().at(-1);
  if(!lastMonth)return;
  filtersBeforeSimulation=resultsFilters;
  resultsSimulation=true;
  setResultsMonth(lastMonth);
 }
 for(const kind of Object.keys(resultsReportFilters))delete resultsReportFilters[kind];
 resultsImpactMode='drivers';
 resultsProductFocus='';
 render();
 app.querySelector('[data-results-simulation]')?.focus({preventScroll:true});
});

app.addEventListener('click',event=>{
 const button=event.target.closest('[data-results-expand-period]');
 if(!button)return;
 const {lines}=resultsContext();
 const [start,end]=button.dataset.resultsExpandPeriod==='current'?['from','to']:['compareFrom','compareTo'];
 const months=resultsIncompleteMonths(lines,resultsFilters[start],resultsFilters[end]);
 if(!months.length)return;
 const monthStart=months[0]+'-01',monthEnd=resultsMonthEnd(months.at(-1));
 resultsFilters={...resultsFilters,
  [start]:monthStart<resultsFilters[start]?monthStart:resultsFilters[start],
  [end]:monthEnd>resultsFilters[end]?monthEnd:resultsFilters[end]};
 render();
 app.querySelector('#results-filters').elements.namedItem(end).closest('[data-results-range]').querySelector('button').focus({preventScroll:true});
});

function resultsRangePicker(label,start,end,from,to,allowSingle=false){
 const range=from===to?resultsDate(from):resultsRange(from,to);
 return `<div data-results-range data-range-label="${label}">
  <input type="hidden" name="${start}" value="${esc(from)}">
  <input type="hidden" name="${end}" value="${esc(to)}">
  <button type="button" class="btn" data-range-open aria-haspopup="dialog" aria-label="${label}: ${range}">${label} · ${range}</button>
  <dialog class="results-range-calendar" ${allowSingle?'data-allow-single':''} aria-label="${label}"></dialog>
 </div>`;
}

const resultsCalendarMonth=new Intl.DateTimeFormat('es-CL',{month:'long',year:'numeric',timeZone:'UTC'});
const resultsCalendarDay=new Intl.DateTimeFormat('es-CL',{dateStyle:'full',timeZone:'UTC'});

function renderResultsCalendar(dialog,month,start,end,pending){
 const first=new Date(month+'-01T00:00:00Z');
 const offset=(first.getUTCDay()+6)%7;
 const count=Number(resultsMonthEnd(month).slice(-2));
 dialog.dataset.month=month;
 dialog.innerHTML=`<div class="between">
  <button type="button" class="btn" data-range-month="-1" aria-label="Mes anterior">‹</button>
  <strong aria-live="polite">${resultsCalendarMonth.format(first)}</strong>
  <button type="button" class="btn" data-range-month="1" aria-label="Mes siguiente">›</button>
 </div>
 <p aria-live="polite">${pending?'Desde '+resultsDate(start)+'. Elige la fecha de término.':'Elige la fecha de inicio.'}</p>
 <div class="results-calendar-days">
  ${['Lu','Ma','Mi','Ju','Vi','Sá','Do'].map(day=>`<span aria-hidden="true">${day}</span>`).join('')}
  ${'<span></span>'.repeat(offset)}
  ${Array.from({length:count},(_,i)=>{
   const date=month+'-'+String(i+1).padStart(2,'0');
   const selected=date>=start&&date<=end;
   return `<button type="button" data-range-date="${date}" aria-label="${resultsCalendarDay.format(new Date(date+'T00:00:00Z'))}" aria-pressed="${selected}">${i+1}</button>`;
  }).join('')}
 </div>
 ${pending&&dialog.hasAttribute('data-allow-single')?`<button type="button" class="btn primary" data-range-date="${start}">Solo este día</button>`:''}
 <button type="button" class="btn" data-range-cancel>Cancelar</button>`;
}

app.addEventListener('click',event=>{
 const button=event.target.closest('[data-results-period-mode]');
 if(!button)return;
 const form=button.form;
 const mode=button.dataset.resultsPeriodMode;
 const current=form.elements.from.closest('[data-results-range]');
 const slot=form.querySelector(`[data-results-period-slot="${mode}"]`);
 const label=mode==='single'?'Período seleccionado':'Período actual';
 form.elements.mode.value=mode;
 current.dataset.rangeLabel=label;
 current.querySelector('dialog').setAttribute('aria-label',label);
 updateResultsRangeLabel(current);
 slot.prepend(current);
 for(const item of form.querySelectorAll('[data-results-period-slot]'))item.hidden=item!==slot;
 for(const item of form.querySelectorAll('[data-results-period-mode]'))item.setAttribute('aria-pressed',String(item===button));
 const hint=form.querySelector('.results-mode-hint');
 const appliedMode=resultsFilters.mode??'compare';
 hint.hidden=mode===appliedMode;
 hint.textContent=hint.hidden?'':mode==='compare'
  ?'Elige los rangos y presiona Aplicar filtros para ver la comparación.'
  :'Elige el rango y presiona Aplicar filtros para ver un solo período.';
});

function updateResultsRangeLabel(picker){
 const [from,to]=picker.querySelectorAll('input[type=hidden]');
 const trigger=picker.querySelector('[data-range-open]');
 const range=from.value===to.value?resultsDate(from.value):resultsRange(from.value,to.value);
 trigger.textContent=picker.dataset.rangeLabel+' · '+range;
 trigger.setAttribute('aria-label',picker.dataset.rangeLabel+': '+range);
}

app.addEventListener('click',event=>{
 const button=event.target.closest('[data-results-range] button');
 if(!button)return;
 const picker=button.closest('[data-results-range]');
 const dialog=picker.querySelector('dialog');
 const [from,to]=picker.querySelectorAll('input');
 const trigger=picker.querySelector('[data-range-open]');
 if(button===trigger){
  delete dialog.dataset.start;
  renderResultsCalendar(dialog,from.value.slice(0,7),from.value,to.value,false);
  dialog.showModal();
  dialog.querySelector('[aria-pressed="true"]')?.focus();
  return;
 }
 if(button.hasAttribute('data-range-cancel')){
  dialog.close();
  return;
 }
 const start=dialog.dataset.start;
 const date=button.dataset.rangeDate;
 if(button.dataset.rangeMonth){
  renderResultsCalendar(dialog,shiftMonth(dialog.dataset.month,Number(button.dataset.rangeMonth)),start??from.value,start??to.value,Boolean(start));
  dialog.querySelector(`[data-range-month="${button.dataset.rangeMonth}"]`).focus();
 }else if(!start){
  dialog.dataset.start=date;
  renderResultsCalendar(dialog,dialog.dataset.month,date,date,true);
  dialog.querySelector(`[data-range-date="${date}"]`).focus();
 }else{
  [from.value,to.value]=[start,date].sort();
  updateResultsRangeLabel(picker);
  dialog.close();
  to.dispatchEvent(new Event('change',{bubbles:true}));
 }
});

app.addEventListener('submit',event=>{
 if(event.target.id!=='results-filters')return;
 event.preventDefault();
 const values=Object.fromEntries(new FormData(event.target));
 if(values.from>values.to||(values.mode!=='single'&&values.compareFrom>values.compareTo)){
  app.querySelector('#results-filter-error').textContent='En cada período, la fecha Desde debe ser anterior o igual a Hasta.';
  return;
 }
 resultsFilters=values;
 resultsExample='';
 resultsProductFocus='';
 render();
 if(values.mode==='single')app.querySelector('#results-comparison-panel').open=true;
 app.querySelector('#results-filters [type=submit]').focus();
});

app.addEventListener('change',event=>{
 const field=event.target;
 const form=field.form;
 const classificationChanged=field.name==='category'||field.name==='frequency';
 if(form?.id==='results-filters'&&classificationChanged){
  const state=Object.fromEntries(new FormData(form));
  state.product='';
  if(field.name==='category')state.frequency='';
  form.querySelector('[data-main-classification]').innerHTML='<legend>Clasificación</legend>'+
   resultsClassification(resultsContext().catalog,state);
  form.elements.namedItem(field.name)?.focus();
  return;
 }
 if(form?.dataset.resultsReport){
  const kind=form.dataset.resultsReport;
  const state=Object.fromEntries(new FormData(form));
  const {allLines,catalog}=resultsContext();
  if(classificationChanged){
   state.product='';
   if(field.name==='category')state.frequency='';
   form.querySelector('[data-report-classification]').innerHTML='<legend>Clasificación</legend>'+resultsClassification(catalog,state);
   form.elements.namedItem(field.name)?.focus();
  }
  resultsReportFilters[kind]=state;
  form.nextElementSibling.innerHTML=resultsReportOutput(kind,state,allLines);
  return;
 }
 if(field.id!=='results-impact-mode'||!Object.hasOwn(resultsImpactModes,field.value))return;
 resultsImpactMode=field.value;
 resultsExample='';
 resultsProductFocus='';
 render();
 app.querySelector('#results-impact-mode').focus();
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
 resultsExample=button.dataset.resultsExample==='yes'?(kind==='ticket'?'ticket':'beverages'):'';
 resultsProductFocus=kind==='product'?item:'';
 if(kind==='category'&&!resultsExample)resultsFilters={...resultsFilters,category:item,product:'',frequency:''};
 render();
 const panel=app.querySelector('#results-impact');
 const accordion=panel?.closest('details');
 if(!accordion)return;
 accordion.open=true;
 panel.scrollIntoView({block:'start'});
 panel.querySelector('select').focus({preventScroll:true});
});

app.addEventListener('click',event=>{
 if(!event.target.closest('[data-results-demo]'))return;
 if(resultsDemo){
  showRecordedResults(today().slice(0,7));
  if(resultsRecordedFilters)resultsFilters=resultsRecordedFilters;
 }else{
  resultsRecordedFilters=resultsFilters;
  resultsDemo=true;
  setResultsMonth(resultsDemoWorkspace().endMonth);
 }
 try{sessionStorage.setItem(resultsViewPreference,resultsDemo?'demo':'recorded');}catch{}
 for(const kind of Object.keys(resultsReportFilters))delete resultsReportFilters[kind];
 resultsImpactMode='drivers';
 resultsExample='';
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

const resultsGoalEditor=document.querySelector('#results-goal-editor');

function populateResultsGoalEditor(form){
 const frequency=form.elements.frequency.value;
 const monthly=frequency==='monthly';
 const weekly=frequency==='weekly';
 const month=form.elements.month;
 const date=form.elements.date;
 month.disabled=!monthly;
 date.disabled=!weekly;
 month.closest('label').hidden=!monthly;
 date.closest('label').hidden=!weekly;
 const key=monthly?month.value:weekly?(date.value&&resultsGoalWeek(date.value)):'default';
 const savedAmount=resultsGoalSettings(form.dataset.goalCategory)?.[frequency]?.[key];
 form.elements.amount.value=savedAmount??'';
 form.querySelector('[type=submit]').textContent=frequency==='recurringWeekly'?'Guardar para todas las semanas':'Guardar meta';
 form.querySelector('[data-goal-editor-period]').textContent=weekly&&key?'Semana del '+resultsRange(key,dateOffset(key,6)):
  frequency==='recurringWeekly'?(savedAmount===undefined?'Aún no hay una meta guardada para todas las semanas.':
   'Meta guardada para cada semana: '+clp(savedAmount)+'.'):'';
 form.querySelector('[data-goal-editor-rule]').textContent=frequency==='recurringWeekly'
  ?'Se aplica también al cambiar de mes. Las metas de semanas específicas tienen prioridad.'
  :'Una meta semanal reemplaza la parte de la meta mensual correspondiente a esa semana.';
 form.querySelector('[role=alert]').textContent='';
}

app.addEventListener('click',event=>{
 if(!event.target.closest('[data-register-sales-goal]'))return;
 const {from:start,to:end,mode,category=''}=resultsReportFilters.goal;
 resultsGoalEditor.innerHTML=`<form id="register-results-goal" data-goal-category="${esc(category)}">
  <h2 id="results-goal-editor-title">Registrar metas</h2>
  <p><strong>${category?esc(category):'Todas las categorías · Meta general'}</strong></p>
  <label>Tipo de meta <select name="frequency"><option value="monthly" ${mode!=='weekly'?'selected':''}>Mensual</option><option value="recurringWeekly" ${mode==='weekly'?'selected':''}>Cada semana</option><option value="weekly">Una semana específica</option></select></label>
  ${field('Mes','month','month','required value="'+esc(start.slice(0,7))+'"')}
  ${field('Fecha de la semana','date','date','required value="'+esc(start)+'"')}
  <p class="muted" data-goal-editor-period></p>
  ${field('Meta de ventas netas (CLP)','amount','number','required min="1" max="999999999999" step="1"')}
  <p class="muted" data-goal-editor-rule></p>
  <p role="alert"></p>
  <div class="row"><button type="button" class="btn" data-close-goal-editor>Cancelar</button><button type="submit" class="btn primary">Guardar meta</button></div>
 </form>`;
 const form=resultsGoalEditor.querySelector('form');
 populateResultsGoalEditor(form);
 if(mode==='weekly'&&!form.elements.amount.value){
  const prior=Object.entries(resultsGoalSettings(category)?.weekly??{})
   .filter(([week])=>week<=end&&dateOffset(week,6)>=start)
   .sort(([a],[b])=>b.localeCompare(a))[0];
  if(prior){
   form.elements.amount.value=prior[1];
   form.querySelector('[data-goal-editor-period]').textContent=
    'Aún no hay una meta guardada para todas las semanas. Sugerencia: '+clp(prior[1])+' de la semana del '+resultsDate(prior[0])+'.';
  }
 }
 resultsGoalEditor.showModal();
});

resultsGoalEditor.addEventListener('click',event=>{
 if(event.target.closest('[data-close-goal-editor]'))resultsGoalEditor.close();
});

resultsGoalEditor.addEventListener('change',event=>{
 if(['frequency','month','date'].includes(event.target.name))populateResultsGoalEditor(event.target.form);
});

resultsGoalEditor.addEventListener('cancel',event=>{
 if(resultsGoalEditor.querySelector('form')?.inert)event.preventDefault();
});

resultsGoalEditor.addEventListener('submit',async event=>{
 event.preventDefault();
 const form=event.target;
 if(form.inert)return;
 const {frequency,month,date,amount}=Object.fromEntries(new FormData(form));
 const value=Number(amount);
 if(!Number.isSafeInteger(value)||value<1)return;
 const key=frequency==='monthly'?month:frequency==='weekly'?resultsGoalWeek(date):'default';
 const {goalCategory}=form.dataset;
 const goals=data.salesGoals??{};
 const settings=resultsGoalSettings(goalCategory)??{};
 const updated={...settings,[frequency]:{...settings[frequency],[key]:value}};
 const nextGoals=goalCategory?{...goals,categories:{...goals.categories,[goalCategory]:updated}}:updated;
 const conflict=resultsGoalConflict(nextGoals,frequency,key);
 if(conflict){
  form.querySelector('[role=alert]').textContent=conflict;
  return;
 }
 const submit=form.querySelector('[type=submit]');
 const submitLabel=submit.textContent;
 form.inert=true;
 submit.textContent='Guardando…';
 form.querySelector('[role=alert]').textContent='';
 data.salesGoals=nextGoals;
 try{
  const saved=await save();
  const cadence=frequency==='recurringWeekly'?'por semana':frequency==='monthly'?'para el mes elegido':'para la semana elegida';
  message=`Meta de ${clp(value)} ${cadence} · ${goalCategory||'Meta general'}. ${saved}`;
 }catch(error){
  form.querySelector('[role=alert]').textContent=error.message;
  return;
 }finally{
  submit.textContent=submitLabel;
  form.inert=false;
 }
 resultsGoalEditor.close();
 render();
 app.querySelector('[data-register-sales-goal]')?.focus({preventScroll:true});
});
