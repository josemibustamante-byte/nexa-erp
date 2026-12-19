'use strict';

const minimarketCatalog = [
 ['Bebidas',[
  ['Agua sin gas 600 ml',340,650,48],['Agua con gas 600 ml',390,750,36],
  ['Bebida cola 350 ml',520,950,60],['Bebida cola sin azúcar 1,5 L',1030,1790,24],
  ['Jugo de naranja 1 L',990,1690,16],['Té helado de durazno 500 ml',610,1090,7]
 ]],
 ['Snacks',[
  ['Papas fritas clásicas 140 g',1050,1790,32],['Ramitas de queso 90 g',600,1090,20],
  ['Galletas de avena 120 g',630,1190,15],['Chocolate amargo 80 g',1150,1990,11],
  ['Maní tostado 100 g',490,890,28],['Mix de frutos secos 150 g',1280,2290,0]
 ]],
 ['Abarrotes',[
  ['Arroz grano largo 1 kg',970,1590,45],['Tallarines 400 g',640,1090,36],
  ['Salsa de tomate 200 g',380,690,32],['Aceite de maravilla 1 L',1940,2890,24],
  ['Azúcar granulada 1 kg',790,1290,30],['Harina sin polvos 1 kg',780,1250,26],
  ['Atún al agua 160 g',1030,1790,18],['Lentejas 1 kg',1400,2290,10],
  ['Sal fina 1 kg',380,690,21],['Café instantáneo 100 g',2790,4290,9]
 ]],
 ['Lácteos y huevos',[
  ['Leche entera 1 L',840,1390,36],['Leche sin lactosa 1 L',990,1590,22],
  ['Yogur de frutilla 125 g',280,550,32],['Queso laminado 250 g',2170,3290,13],
  ['Mantequilla con sal 250 g',1920,2990,14],['Huevos blancos 12 un.',2230,3590,18]
 ]],
 ['Panadería',[
  ['Pan de molde blanco 500 g',1170,1890,19],['Pan de molde integral 500 g',1270,2090,10],
  ['Tortillas de trigo 8 un.',1100,1790,14],['Queque de vainilla 300 g',1250,2190,5]
 ]],
 ['Congelados',[
  ['Papas prefritas 1 kg',1750,2790,20],['Choclo congelado 500 g',780,1390,16],
  ['Hamburguesas de vacuno 4 un.',1910,2990,12],['Helado de vainilla 1 L',1790,2990,0]
 ]],
 ['Limpieza',[
  ['Lavalozas limón 750 ml',950,1590,23],['Cloro tradicional 1 L',540,990,30],
  ['Detergente líquido 1 L',1430,2390,18],['Bolsas de basura 10 un.',620,1190,24],
  ['Papel higiénico 4 rollos',1250,1990,30],['Toalla de papel 2 rollos',990,1690,8]
 ]],
 ['Cuidado personal',[
  ['Jabón de tocador 90 g',400,790,24],['Pasta dental 90 g',920,1690,21],
  ['Champú familiar 400 ml',1490,2490,12],['Cepillo de dientes suave',490,990,18],
  ['Toallas higiénicas 10 un.',980,1790,0],['Pañuelos desechables 10 un.',220,450,32]
 ]]
].flatMap(([category,items],group)=>items.map(([name,cost,price,stock],index)=>({
 name,category,cost,price,stock,openingStock:stock,min:index%3===0?8:10,
 code:`MM-${group+1}${String(index+1).padStart(2,'0')}`
})));

async function loadMinimarketCatalog(){
 if(data.minimarketCatalogLoaded)return;
 const existingCodes=new Set(data.products.map(product=>product.code));
 data.products.push(...structuredClone(minimarketCatalog.filter(product=>!existingCodes.has(product.code))));
 data.minimarketCatalogLoaded=true;
 await saveSharedWorkspace();
}
