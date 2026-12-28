'use strict';

function simulationNumber(key){
 let value=0;
 for(const character of key)value=(Math.imul(value,31)+character.charCodeAt(0))>>>0;
 return value;
}

function canSimulateProduct(line){
 return line.monthlyAggregate&&!line.summaryOnly&&line.productCode&&
  Number.isSafeInteger(line.units)&&line.units>0&&Number.isSafeInteger(line.amount)&&line.amount>=0;
}

function approximateUnitCost(unitPrice,category){
 if(!Number.isFinite(unitPrice)||unitPrice<0)return null;
 const rate=category==='Bebidas'?.35:category==='Snacks'?.30:.33;
 return Math.round(unitPrice*rate);
}

function simulateProductSales(lines,{preserveCosts=false}={}){
 const source=lines.filter(canSimulateProduct);
 const latest=new Map();
 for(const line of source){
  if(!latest.has(line.productCode)||latest.get(line.productCode).date<line.date)latest.set(line.productCode,line);
 }
 const costs=new Map([...latest].map(([code,line])=>{
  return [code,approximateUnitCost(line.amount/line.units,line.category)];
 }));
 return source.flatMap(line=>{
  const month=line.date.slice(0,7);
  const days=Number(resultsMonthEnd(month).slice(8));
  const key=month+'|'+line.productCode;
  const weights=Array.from({length:days},(_,day)=>1+simulationNumber(key+'/day/'+(day+1))%5);
  const totalWeight=weights.reduce((sum,weight)=>sum+weight,0);
  const slots=new Map();
  let throughDay=0,allocatedUnits=0;
  const unitCost=costs.get(line.productCode);
  for(let day=1;day<=days;day++){
   throughDay+=weights[day-1];
   const dayEnd=Math.floor(line.units*throughDay/totalWeight);
   const date=month+'-'+String(day).padStart(2,'0');
   while(allocatedUnits<dayEnd){
    const index=allocatedUnits++;
    const time=simulationNumber(key+'/time/'+day+'/'+index)%660;
    const hour=String(11+Math.floor(time/60)).padStart(2,'0');
    const minute=String(time%60).padStart(2,'0');
    const slot=date+'T'+hour+':'+minute;
    const entry=slots.get(slot)??{
     ...line,date,hour,time:hour+':'+minute,saleId:'simulation:'+line.saleId+':'+line.productCode+':'+slot,
     units:0,amount:0,cost:0,unitCost,monthlyAggregate:false,estimatedDate:true,
     unknown:preserveCosts&&line.unknown,estimated:preserveCosts&&line.estimated
    };
    entry.units++;
    entry.amount+=Math.floor((index+1)*line.amount/line.units)-Math.floor(index*line.amount/line.units);
    entry.cost+=preserveCosts?Math.floor((index+1)*line.cost/line.units)-Math.floor(index*line.cost/line.units):unitCost;
    slots.set(slot,entry);
   }
  }
  return [...slots.values()];
 }).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)||a.name.localeCompare(b.name,'es-CL'));
}

function estimateMonthlySaleDates(lines,months){
 if(!months.size)return lines;
 const monthly=lines.filter(line=>line.monthlyAggregate&&months.has(line.date.slice(0,7)));
 const remaining=lines.filter(line=>!line.monthlyAggregate||!months.has(line.date.slice(0,7)));
 const products=simulateProductSales(monthly,{preserveCosts:true});
 const summaries=monthly.filter(line=>!canSimulateProduct(line)).flatMap(line=>{
  const month=line.date.slice(0,7);
  const days=Number(resultsMonthEnd(month).slice(8));
  const portion=(amount,index)=>Math.floor((index+1)*amount/days)-Math.floor(index*amount/days);
  return Array.from({length:days},(_,index)=>({
   ...line,date:dateOffset(month+'-01',index),units:portion(line.units,index),
   amount:portion(line.amount,index),cost:portion(line.cost,index),monthlyAggregate:false,estimatedDate:true
  }));
 });
 return [...remaining,...products,...summaries];
}

function addHistoricalAnalysisTimes(lines,from,to){
 const months=new Set(['2026-09','2026-10','2026-11'].filter(month=>
  month+'-01'<=to&&resultsMonthEnd(month)>=from));
 const isHistorical=line=>line.historicalImport&&months.has(line.date.slice(0,7));
 const imported=lines.filter(isHistorical);
 if(!imported.length)return lines;
 const expanded=estimateMonthlySaleDates(imported,months);
 return [...lines.filter(line=>!isHistorical(line)),...expanded.map(line=>{
  if(line.hour&&!line.estimatedDate)return line;
  if(line.hour&&line.time)return line;
  const key=line.saleId+'|'+line.date;
  const slot=simulationNumber(key+'|'+simulationNumber(key+'|horario'))%660;
  return {...line,hour:String(11+Math.floor(slot/60)).padStart(2,'0'),estimatedHour:true};
 })];
}

function downloadResultsSimulation(lines){
 const escape=value=>'"'+String(value).replace(/"/g,'""')+'"';
 const spreadsheetText=value=>/^[=+\-@\t\r\n]/.test(value)?"'"+value:value;
 const rows=[
  ['Fecha simulada','Hora simulada','Código','Producto','Categoría','Unidades','Venta CLP','Costo unitario estimado CLP','Costo total estimado CLP','Origen'],
  ...lines.map(line=>[line.date,line.time,spreadsheetText(line.productCode),spreadsheetText(line.name),
   spreadsheetText(line.category),line.units,line.amount,line.unitCost,line.cost,'Simulación'])
 ];
 const csv='\uFEFF'+rows.map(row=>row.map(escape).join(';')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');
 link.href=url;
 link.download='nexa-ventas-simuladas.csv';
 link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
