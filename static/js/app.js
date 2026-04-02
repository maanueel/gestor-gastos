const API = '';

function showSection(id) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  event.currentTarget.classList.add('active');
  if (id === 'dashboard' || id === 'historial') cargarDatos();
}

function fmt(n) {
  return 'Q ' + parseFloat(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function fila(t) {
  return `<tr>
    <td>${t.fecha}</td>
    <td>${t.descripcion}</td>
    <td>${t.categoria}</td>
    <td><span class="badge badge-${t.tipo}">${t.tipo}</span></td>
    <td style="font-weight:600;color:${t.tipo==='ingreso'?'var(--green)':'var(--red)'}">${fmt(t.monto)}</td>
    <td><button class="btn-del" onclick="eliminar(${t.id})">✕</button></td>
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
  document.getElementById('total-balance').textContent = fmt(bal.balance);
  document.getElementById('total-balance').style.color =
    bal.balance >= 0 ? 'var(--green)' : 'var(--red)';

  const recientes = [...txs].reverse().slice(0, 8);
  document.getElementById('tabla-recientes').innerHTML = recientes.map(fila).join('');

  const hist = document.getElementById('tabla-historial');
  if (hist) hist.innerHTML = [...txs].reverse().map(fila).join('');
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

function exportar() {
  window.location.href = API + '/exportar';
}

// Fecha de hoy por defecto
document.getElementById('f-fecha').value = new Date().toISOString().split('T')[0];

cargarDatos();