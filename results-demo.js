'use strict';

const resultsDemoCatalog=[
 ['Agua mineral 500 ml','Bebidas',900],['Bebida energética','Bebidas',2100],['Café latte','Bebidas',2400],
 ['Jugo natural','Bebidas',1900],['Barra de proteína','Snacks',2200],['Galleta de avena','Snacks',1500],
 ['Mix de frutos secos','Snacks',2500],['Barra vegana','Snacks',2500],['Magnesio líquido','Equipamiento',8500],
 ['Cinta para dedos','Equipamiento',4900],['Cepillo de escalada','Equipamiento',6800],
 ['Polera Cangre','Merchandising',14000],['Botella reutilizable','Merchandising',9500],
 ['Bolsa deportiva','Merchandising',7000],['Toalla deportiva','Merchandising',5500]
];
let resultsDemoCache;

function resultsDemoWorkspace(){
 const endMonth=shiftMonth(today().slice(0,7),-1);
 if(resultsDemoCache?.endMonth===endMonth)return resultsDemoCache;
 const firstMonth=shiftMonth(endMonth,-23);
 const from=firstMonth+'-01',to=resultsMonthEnd(endMonth);
 const products=resultsDemoCatalog.map(([name,category,price],index)=>({code:'preview-product-'+index,name,category,price}));
 const sales=[],movements=[],stockMovements=[];
 let seed=721983;
 const randomInt=(min,max)=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return min+Math.floor(seed/4294967296*(max-min+1));
 };
 const pick=items=>items[randomInt(0,items.length-1)];
 let currentMonth='',monthlyVariation=100,drinkWeight=1;
 for(let date=from;date<=to;date=dateOffset(date,1)){
  const month=date.slice(0,7);
  if(month!==currentMonth){
   currentMonth=month;
   monthlyVariation=randomInt(75,140);
   drinkWeight=randomInt(1,3);
  }
  const day=new Date(date+'T12:00:00Z').getUTCDay();
  const tickets=Math.max(1,Math.round((randomInt(5,12)+(day===0||day===6?4:0))*monthlyVariation/100));
  const pool=[...products,...products.filter(product=>product.category==='Bebidas').flatMap(product=>Array(drinkWeight).fill(product))];
  for(let index=0;index<tickets;index++){
   const lines=Array.from({length:randomInt(1,3)},()=>{
    const product=pick(pool);
    const price=Math.round(product.price*randomInt(80,125)/10000)*100;
    const qty=randomInt(1,product.category==='Bebidas'||product.category==='Snacks'?4:2);
    const unitCost=Math.round(price*randomInt(43,69)/100);
    const discountAmount=randomInt(1,10)===1?Math.round(price*qty*.1):0;
    return {name:product.name,productCode:product.code,productCategory:product.category,price,qty,unitCost,discountAmount};
   });
   const total=lines.reduce((sum,line)=>sum+line.qty*line.price-line.discountAmount,0);
   const hour=String(randomInt(12,23)).padStart(2,'0');
   const minute=String(randomInt(0,59)).padStart(2,'0');
   const id='preview-sale-'+sales.length;
   sales.push({id,date,createdAt:`${date}T${hour}:${minute}:00Z`,total,method:pick(['Efectivo','Débito','Crédito','Transferencia']),lines});
   movements.push({date,amount:total,name:'Cobro de venta de ejemplo',saleId:id});
  }
  if(randomInt(1,5)===1){
   const product=pick(products);
   stockMovements.push({date,code:product.code,product:product.name,productCategory:product.category,
    type:'waste',quantity:randomInt(1,5),note:pick(['Producto dañado','Envase abierto','Vencimiento','Deterioro en almacenamiento'])});
  }
  if(day===3)movements.push({date,amount:-randomInt(250,420)*1000,name:'Pago de reposición de ejemplo'});
 }
 const cleaning=[
  {name:'Desinfectante de superficies',price:3400},
  {name:'Paño de microfibra',price:2200},
  {name:'Limpiador multiuso',price:2900}
 ].map((product,index)=>({...product,code:'preview-cleaning-'+index,category:'Limpieza'}));
 products.push(...cleaning);
 const tickets=plans.filter(plan=>['entrada','alto-normal','cinco'].includes(plan.code));
 for(let date=from;date<=to;date=dateOffset(date,1)){
  const month=Number(date.slice(5,7));
  for(const [index,product] of [...cleaning,...tickets].entries()){
   const demand=(month+index)%2===0?7:3;
   if(randomInt(1,10)>demand)continue;
   const qty=randomInt(1,index<3?3:4);
   const price=Math.round(product.price*randomInt(90,110)/10000)*100;
   const line={name:product.name,qty,price,discountAmount:0,
    ...(product.code.startsWith('preview-cleaning')?{productCode:product.code,productCategory:product.category,unitCost:Math.round(price*.55)}:{})};
   const id='preview-sale-'+sales.length,total=qty*price;
   sales.push({id,date,createdAt:date+'T19:00:00Z',total,method:pick(['Efectivo','Débito','Crédito','Transferencia']),lines:[line]});
   movements.push({date,amount:total,name:'Cobro de venta de ejemplo',saleId:id});
  }
 }
 resultsDemoCache={endMonth,from,to,products,sales,movements,stockMovements};
 return resultsDemoCache;
}
