const API = '';

function showSection(id, el) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item, .bnav-item').forEach(n => n.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  if (el) el.classList.add('active');
  if (id === 'dashboard' || id === 'historial') cargarDatos();
}

function fmt(n) {
  return 'Q ' + parseFloat(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function fila(t, cols) {
  const monto = `<td style="font-weight:600;color:${t.tipo==='ingreso'?'var(--green)':'var(--red)'}">${fmt(t.monto)}</td>`;
  const del = `<td><button class="btn-del" onclick="eliminar(${t.id})">✕</button></td>`;
  if (cols === 'corto') {
    return `<tr>
      <td>${t.fecha}</td>
      <td>${t.descripcion}</td>
      <td><span class="badge badge-${t.tipo}">${t.tipo}</span></td>
      ${monto}${del}
    </tr>`;
  }
  return `<tr>
    <td>${t.fecha}</td>
    <td>${t.descripcion}</td>
    <td>${t.categoria}</td>
    <td><span class="badge badge-${t.tipo}">${t.tipo}</span></td>
    ${monto}${del}
  </tr>`;
}

async function cargarDatos() {
  const [txRes, balRes] = await Promise.all([
    fetch(API + '/transacciones'),
    fetch(API + '/balance')
  ]);
  const txs = await txRes.json();
  const bal = await balRes.json();

  document.getElementById('total-ingresos').textContent = fmt(bal.ingresos);
  document.getElementById('total-gastos').textContent = fmt(bal.gastos);
  const balEl = document.getElementById('total-balance');
  balEl.textContent = fmt(bal.balance);
  balEl.style.color = bal.balance >= 0 ? 'var(--green)' : 'var(--red)';

  const recientes = [...txs].reverse().slice(0, 8);
  document.getElementById('tabla-recientes').innerHTML =
    recientes.length ? recientes.map(t => fila(t, 'corto')).join('') :
    '<tr><td colspan="5" style="text-align:center;color:var(--text2);padding:24px">Sin transacciones</td></tr>';

  const hist = document.getElementById('tabla-historial');
  if (hist) hist.innerHTML =
    txs.length ? [...txs].reverse().map(t => fila(t, 'largo')).join('') :
    '<tr><td colspan="6" style="text-align:center;color:var(--text2);padding:24px">Sin transacciones</td></tr>';
}

async function guardar() {
  const desc = document.getElementById('f-desc').value.trim();
  const monto = parseFloat(document.getElementById('f-monto').value);
  const tipo = document.getElementById('f-tipo').value;
  const cat = document.getElementById('f-categoria').value;
  const fecha = document.getElementById('f-fecha').value;
  const msg = document.getElementById('msg');

  if (!desc || !monto || !fecha) {
    msg.style.color = 'var(--red)';
    msg.textContent = 'Por favor completa todos los campos.';
    return;
  }

  await fetch(API + '/transaccion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ descripcion: desc, monto, tipo, categoria: cat, fecha })
  });

  msg.style.color = 'var(--green)';
  msg.textContent = '✓ Transacción guardada correctamente.';
  document.getElementById('f-desc').value = '';
  document.getElementById('f-monto').value = '';
  setTimeout(() => msg.textContent = '', 3000);
}

async function eliminar(id) {
  await fetch(API + `/transaccion/${id}`, { method: 'DELETE' });
  cargarDatos();
}

function confirmarLimpiar() {
  document.getElementById('modal').style.display = 'flex';
}

function cerrarModal() {
  document.getElementById('modal').style.display = 'none';
}

async function limpiarTodo() {
  await fetch(API + '/transacciones/todas', { method: 'DELETE' });
  cerrarModal();
  cargarDatos();
}

function exportar() {
  window.location.href = API + '/exportar';
}

document.getElementById('f-fecha').value = new Date().toISOString().split('T')[0];
cargarDatos();

// Menú hamburguesa móvil
function toggleMenu() {
  document.getElementById('mobile-menu').classList.toggle('open');
  document.getElementById('menu-overlay').classList.toggle('open');
}

function closeMenu() {
  document.getElementById('mobile-menu').classList.remove('open');
  document.getElementById('menu-overlay').classList.remove('open');
}