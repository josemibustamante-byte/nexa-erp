'use strict';

const paymentMethods = ['Efectivo', 'Tarjeta', 'Transferencia'];
const plans = [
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
const operations = {ventas: salesPage, clientes: customersPage};
let cart = [];
let itemSelection = '';
const sku = (key) => {
 if (key.startsWith('plan:')) return plans.find(p => p.code === key.slice(5));
 const product = data.products.find(p => p.code === key.slice(4));
 return product && {name: product.name, price: Math.max(100, Math.ceil(product.cost * 1.6 / 100) * 100), product};
};
const closedToday = () => data.closures.some(c => c.date === today());
const expectedPayments = (date) => Object.fromEntries(paymentMethods.map(method => [
 method, data.sales.filter(s => s.date === date && s.method === method).reduce((sum, s) => sum + s.total, 0)
]));
const saleTotal = () => cart.reduce((sum, line) => sum + sku(line.key).price * line.qty, 0);
const options = (values) => values.map(value => `<option>${esc(value)}</option>`).join('');
const customerOptions = () => data.customers.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
const td = (value) => `<td>${esc(value)}</td>`;

function salesPage() {
 const date = today();
 const expected = expectedPayments(date);
 const total = Object.values(expected).reduce((sum, value) => sum + value, 0);
 const choices = [
  ...plans.map(p => ['plan:' + p.code, p.name, p.price]),
  ...data.products.filter(p => p.stock > 0).map(p => ['sku:' + p.code, p.name, sku('sku:' + p.code).price])
 ];
 const checkout = closedToday() ? '<p>La caja de hoy está cerrada.</p>' : `
 <form id="add-cart" class="row">
  <label>Artículo <select name="item">${choices.map(([key, name, price]) => `<option value="${esc(key)}" ${key === itemSelection ? 'selected' : ''}>${esc(name)} · ${clp(price)}</option>`).join('')}</select></label>
  ${field('Cantidad', 'qty', 'number', 'min="1" max="999" value="1"')}<button class="btn">Agregar</button>
 </form>
 <ul class="list">${cart.map((line, index) => `<li class="between"><span>${line.qty} × ${esc(sku(line.key).name)}</span><strong>${clp(line.qty * sku(line.key).price)}</strong><button class="btn" data-remove-line="${index}" aria-label="Quitar ${esc(sku(line.key).name)}">Quitar</button></li>`).join('') || '<li>Agrega artículos para iniciar una venta.</li>'}</ul>
 <form id="checkout" class="operation-form">
  <label>Cliente <select name="customer"><option value="">Venta sin cliente</option>${customerOptions()}</select></label>
  ${select('Medio de pago', 'method', options(paymentMethods))}
  <button class="btn primary" ${cart.length ? '' : 'disabled'}>Registrar venta · ${clp(saleTotal())}</button>
 </form>`;
 return heading('Ventas y caja', 'Registra ventas y concilia los pagos del turno.') +
  `<div class="cards">${metric('Ventas registradas hoy', clp(total), 'ventas')}${paymentMethods.map(m => metric(m, clp(expected[m]), 'finanzas')).join('')}</div>
  <div class="split"><section class="card"><h2>Nueva venta</h2>${checkout}</section>
  <section class="card"><h2>Cierre de caja</h2>
  ${closedToday() ? '<p>El cierre de hoy ya está registrado.</p>' : `<form id="close-cash" class="operation-form">${paymentMethods.map((m, i) => field(`${m} recibido · esperado ${clp(expected[m])}`, 'count' + i, 'number', 'min="0" max="999999999" value="' + expected[m] + '"')).join('')}<button class="btn primary">Guardar cierre</button></form>`}
  <ul class="list">${[...data.closures].reverse().slice(0, 5).map(c => `<li><strong>${esc(c.date)}</strong> · Diferencia total ${clp(c.difference)}<small>${paymentMethods.map(m => ` ${m}: ${clp(c.counted[m] - c.expected[m])}`).join(' ·')}</small></li>`).join('')}</ul></section></div>
  <section class="card"><h2>Ventas registradas</h2><div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Detalle</th><th>Medio</th><th>Total</th></tr></thead><tbody>
  ${[...data.sales].reverse().map(s => `<tr>${td(s.date)}${td(s.lines.map(l => l.qty + ' × ' + l.name).join(', '))}${td(s.method)}${td(clp(s.total))}</tr>`).join('') || '<tr><td colspan="4">Aún no hay ventas registradas.</td></tr>'}</tbody></table></div></section>`;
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

function registerSale(form) {
 if (closedToday()) return 'La caja de hoy está cerrada.';
 if (!cart.length || !paymentMethods.includes(form.method)) return 'Completa la venta.';
 const customer = data.customers.find(c => c.id === form.customer);
 if (cart.some(line => line.key.startsWith('plan:')) && !customer) return 'Selecciona un cliente para asociar el pase o la membresía.';
 const lines = cart.map(line => ({...line, item: sku(line.key)}));
 if (lines.some(l => !l.item || (l.item.product && l.qty > l.item.product.stock))) return 'Hay productos sin stock suficiente.';
 const date = today();
 const total = saleTotal();
 const id = globalThis.crypto.randomUUID();
 for (const {item, qty} of lines) {
  if (item.product) item.product.stock -= qty;
  else for (let i = 0; i < qty; i++) customer.passes.push({
   name: item.name, expires: dateOffset(date, item.days - 1), visits: item.visits
  });
 }
 data.sales.push({id, date, total, method: form.method, customer: customer?.id, lines: lines.map(({item, qty}) => ({name: item.name, price: item.price, qty}))});
 data.movements.push({name: 'Venta · ' + lines.map(l => l.item.name).join(', '), date, amount: total, saleId: id});
 cart = [];
 return save();
}

function operationSubmit(event) {
 const id = event.target.id;
 if (!['add-cart', 'checkout', 'close-cash', 'add-customer', 'add-task'].includes(id)) return;
 event.preventDefault();
 const f = Object.fromEntries(new FormData(event.target));
 if (id === 'add-cart') {
  const item = sku(f.item);
  const line = cart.find(l => l.key === f.item);
  const qty = Number(f.qty) + (line?.qty ?? 0);
  itemSelection = f.item;
  if (!item || qty > 999 || (item.product && qty > item.product.stock)) message = 'La cantidad supera el stock disponible o el máximo.';
  else {
   if (line) line.qty = qty;
   else cart.push({key: f.item, qty});
   message = 'Artículo agregado.';
  }
 }
 if (id === 'checkout') message = registerSale(f);
 if (id === 'close-cash') {
  if (closedToday()) message = 'Ya existe un cierre para hoy.';
  else if (cart.length) message = 'Termina o vacía la venta pendiente antes de cerrar.';
  else {
   const date = today();
   const expected = expectedPayments(date);
   const counted = Object.fromEntries(paymentMethods.map((method, i) => [method, Number(f['count' + i])]));
   const difference = paymentMethods.reduce((sum, m) => sum + counted[m] - expected[m], 0);
   data.closures.push({date, expected, counted, difference});
   message = 'Cierre registrado. Diferencia: ' + clp(difference) + '. ' + save();
  }
 }
 if (id === 'add-customer' && f.name.trim()) {
  data.customers.push({id: globalThis.crypto.randomUUID(), name: f.name.trim(), passes: []});
  message = save();
 }
 if (id === 'add-task' && f.name.trim()) {
  data.tasks.push([f.name.trim(), false, f.assignee, f.shift, f.time]);
  message = save();
 }
 render();
}

function operationClick(event) {
 const d = event.target.closest('button')?.dataset;
 if (!d) return;
 if (d.removeLine !== undefined) {
  cart.splice(Number(d.removeLine), 1);
  render();
 }
 if (d.visit) {
  const p = data.customers.find(c => c.id === d.visit)?.passes[Number(d.pass)];
  if (p?.visits > 0 && p.expires >= today()) {
   p.visits--;
   message = save();
   render();
  }
 }
 if (d.resolve) {
  if (!data.dismissedAlerts.includes(d.resolve)) data.dismissedAlerts.push(d.resolve);
  message = save();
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

function cashExplanation(question) {
 const end = today();
 const start = dateOffset(end, -6);
 const priorStart = dateOffset(start, -7);
 const current = data.movements.filter(m => m.date >= start && m.date <= end);
 const previous = data.movements.filter(m => m.date >= priorStart && m.date < start);
 const sum = list => list.reduce((total, m) => total + m.amount, 0);
 const cumulative = income() - expenses();
 if (!current.length && !previous.length) return `Flujo histórico registrado: ${clp(cumulative)}. No hay movimientos en las últimas dos semanas para identificar una variación.`;
 const difference = sum(current) - sum(previous);
 const relevant = /baj|diferenc|cambi|compar/.test(question)
  ? [...current, ...previous].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 5)
  : [...current].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
 return `Flujo de los últimos 7 días: ${clp(sum(current))}. Período anterior: ${clp(sum(previous))}. Variación: ${clp(difference)}.\nMovimientos registrados:\n${relevant.map(m => `• ${m.date} · ${m.name} · ${clp(m.amount)}`).join('\n')}`;
}

app.addEventListener('submit', operationSubmit);
app.addEventListener('click', operationClick);
render();
