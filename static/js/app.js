const API = '';
let abonoDeudaId = null;

const hoy = new Date();

function diasRestantes(fechaStr) {
  const f = new Date(fechaStr + 'T00:00:00');
  return Math.ceil((f - hoy) / 86400000);
}

function fmt(n) {
  return 'Q ' + parseFloat(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function estadoBadge(estado, fechaStr) {
  if (estado === 'pagado') return '<span class="badge badge-pagado">Pagado</span>';
  const dias = diasRestantes(fechaStr);
  if (dias < 0)  return '<span class="badge badge-vencido">Vencido</span>';
  if (dias <= 3) return '<span class="badge badge-pendiente">⚠ ' + dias + 'd</span>';
  return '<span class="badge badge-pendiente">Pendiente</span>';
}

function showSection(id, el) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item, .mmenu-item').forEach(n => n.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  if (el) el.classList.add('active');
  if (id === 'dashboard')  cargarDashboard();
  if (id === 'historial')  cargarHistorial();
  if (id === 'servicios')  cargarServicios();
  if (id === 'deudas')     cargarDeudas();
}

// ── Dashboard ────────────────────────────────────────
async function cargarDashboard() {
  const [txRes, balRes, sRes, dRes] = await Promise.all([
    fetch(API + '/transacciones'),
    fetch(API + '/balance'),
    fetch(API + '/servicios'),
    fetch(API + '/deudas')
  ]);
  const txs  = await txRes.json();
  const bal  = await balRes.json();
  const svcs = await sRes.json();
  const dds  = await dRes.json();

  document.getElementById('total-ingresos').textContent = fmt(bal.ingresos);
  document.getElementById('total-gastos').textContent   = fmt(bal.gastos);
  document.getElementById('total-servicios').textContent = fmt(bal.pendiente_servicios);
  document.getElementById('total-deudas').textContent   = fmt(bal.pendiente_deudas);
  const balEl = document.getElementById('total-balance');
  balEl.textContent  = fmt(bal.balance);
  balEl.style.color  = bal.balance >= 0 ? 'var(--green)' : 'var(--red)';

  // Alertas
  const alertas = document.getElementById('alertas');
  let html = '';
  svcs.filter(s => s.estado === 'pendiente').forEach(s => {
    const d = diasRestantes(s.fecha_pago);
    if (d < 0)  html += `<div class="alerta alerta-rojo">⚠ Servicio <strong>${s.nombre}</strong> venció hace ${Math.abs(d)} día(s). Q${s.monto}</div>`;
    else if (d <= 3) html += `<div class="alerta alerta-yellow">🔔 Servicio <strong>${s.nombre}</strong> vence en ${d} día(s). Q${s.monto}</div>`;
  });
  dds.filter(d => d.estado !== 'pagado').forEach(d => {
    const dias = diasRestantes(d.fecha_limite);
    if (dias < 0)  html += `<div class="alerta alerta-rojo">⚠ Deuda <strong>${d.nombre}</strong> venció hace ${Math.abs(dias)} día(s).</div>`;
    else if (dias <= 3) html += `<div class="alerta alerta-yellow">🔔 Deuda <strong>${d.nombre}</strong> vence en ${dias} día(s).</div>`;
  });
  alertas.innerHTML = html;

  const recientes = [...txs].reverse().slice(0, 8);
  document.getElementById('tabla-recientes').innerHTML =
    recientes.length
      ? recientes.map(t => `<tr>
          <td>${t.fecha}</td>
          <td>${t.descripcion}</td>
          <td><span class="badge badge-${t.tipo}">${t.tipo}</span></td>
          <td style="font-weight:600;color:${t.tipo==='ingreso'?'var(--green)':'var(--red)'}">${fmt(t.monto)}</td>
          <td><button class="btn-del" onclick="eliminarTx(${t.id})">✕</button></td>
        </tr>`).join('')
      : '<tr><td colspan="5" style="text-align:center;color:var(--text2);padding:24px">Sin transacciones</td></tr>';
}

// ── Transacciones ────────────────────────────────────
async function guardar() {
  const desc  = document.getElementById('f-desc').value.trim();
  const monto = parseFloat(document.getElementById('f-monto').value);
  const tipo  = document.getElementById('f-tipo').value;
  const cat   = document.getElementById('f-categoria').value;
  const fecha = document.getElementById('f-fecha').value;
  const msg   = document.getElementById('msg');
  if (!desc || !monto || !fecha) { msg.style.color='var(--red)'; msg.textContent='Completa todos los campos.'; return; }
  await fetch(API+'/transaccion', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({descripcion:desc,monto,tipo,categoria:cat,fecha}) });
  msg.style.color='var(--green)'; msg.textContent='✓ Transacción guardada.';
  document.getElementById('f-desc').value=''; document.getElementById('f-monto').value='';
  setTimeout(()=>msg.textContent='', 3000);
}

async function eliminarTx(id) {
  await fetch(API+`/transaccion/${id}`, {method:'DELETE'});
  cargarDashboard();
}

async function cargarHistorial() {
  const txs = await (await fetch(API+'/transacciones')).json();
  document.getElementById('tabla-historial').innerHTML =
    txs.length
      ? [...txs].reverse().map(t => `<tr>
          <td>${t.fecha}</td><td>${t.descripcion}</td><td>${t.categoria}</td>
          <td><span class="badge badge-${t.tipo}">${t.tipo}</span></td>
          <td style="font-weight:600;color:${t.tipo==='ingreso'?'var(--green)':'var(--red)'}">${fmt(t.monto)}</td>
          <td><button class="btn-del" onclick="eliminarTxH(${t.id})">✕</button></td>
        </tr>`).join('')
      : '<tr><td colspan="6" style="text-align:center;color:var(--text2);padding:24px">Sin transacciones</td></tr>';
}

async function eliminarTxH(id) {
  await fetch(API+`/transaccion/${id}`, {method:'DELETE'});
  cargarHistorial();
}

// ── Servicios ─────────────────────────────────────────
async function guardarServicio() {
  const nombre = document.getElementById('s-nombre').value.trim();
  const monto  = parseFloat(document.getElementById('s-monto').value);
  const cat    = document.getElementById('s-categoria').value;
  const fecha  = document.getElementById('s-fecha').value;
  const notas  = document.getElementById('s-notas').value.trim();
  const msg    = document.getElementById('msg-s');
  if (!nombre || !monto || !fecha) { msg.style.color='var(--red)'; msg.textContent='Completa todos los campos.'; return; }
  await fetch(API+'/servicio', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({nombre,monto,categoria:cat,fecha_pago:fecha,notas}) });
  msg.style.color='var(--green)'; msg.textContent='✓ Servicio agregado.';
  document.getElementById('s-nombre').value=''; document.getElementById('s-monto').value=''; document.getElementById('s-notas').value='';
  setTimeout(()=>msg.textContent='', 3000);
  cargarServicios();
}

async function cargarServicios() {
  const svcs = await (await fetch(API+'/servicios')).json();
  document.getElementById('tabla-servicios').innerHTML =
    svcs.length
      ? [...svcs].reverse().map(s => `<tr>
          <td><strong>${s.nombre}</strong>${s.notas?'<br><span style="color:var(--text2);font-size:12px">'+s.notas+'</span>':''}</td>
          <td>${s.categoria}</td>
          <td style="color:var(--yellow);font-weight:600">${fmt(s.monto)}</td>
          <td>${s.fecha_pago}</td>
          <td>${estadoBadge(s.estado, s.fecha_pago)}</td>
          <td style="display:flex;gap:4px;align-items:center">
            ${s.estado==='pendiente'?`<button class="btn-pagar" onclick="pagarServicio(${s.id})">✓ Pagar</button>`:''}
            <button class="btn-del" onclick="eliminarServicio(${s.id})">✕</button>
          </td>
        </tr>`).join('')
      : '<tr><td colspan="6" style="text-align:center;color:var(--text2);padding:24px">Sin servicios registrados</td></tr>';
}

async function pagarServicio(id) {
  await fetch(API+`/servicio/${id}/pagar`, {method:'PUT'});
  cargarServicios();
}

async function eliminarServicio(id) {
  await fetch(API+`/servicio/${id}`, {method:'DELETE'});
  cargarServicios();
}

// ── Deudas ────────────────────────────────────────────
async function guardarDeuda() {
  const nombre = document.getElementById('d-nombre').value.trim();
  const monto  = parseFloat(document.getElementById('d-monto').value);
  const cat    = document.getElementById('d-categoria').value;
  const fecha  = document.getElementById('d-fecha').value;
  const notas  = document.getElementById('d-notas').value.trim();
  const msg    = document.getElementById('msg-d');
  if (!nombre || !monto || !fecha) { msg.style.color='var(--red)'; msg.textContent='Completa todos los campos.'; return; }
  await fetch(API+'/deuda', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({nombre,monto_total:monto,categoria:cat,fecha_limite:fecha,notas}) });
  msg.style.color='var(--green)'; msg.textContent='✓ Deuda agregada.';
  document.getElementById('d-nombre').value=''; document.getElementById('d-monto').value=''; document.getElementById('d-notas').value='';
  setTimeout(()=>msg.textContent='', 3000);
  cargarDeudas();
}

async function cargarDeudas() {
  const dds = await (await fetch(API+'/deudas')).json();
  document.getElementById('tabla-deudas').innerHTML =
    dds.length
      ? [...dds].reverse().map(d => {
          const restante = d.monto_total - d.monto_pagado;
          const pct = Math.min(100, Math.round((d.monto_pagado / d.monto_total)*100));
          return `<tr>
            <td><strong>${d.nombre}</strong>${d.notas?'<br><span style="color:var(--text2);font-size:12px">'+d.notas+'</span>':''}</td>
            <td style="color:var(--red)">${fmt(d.monto_total)}</td>
            <td style="color:var(--green)">${fmt(d.monto_pagado)}</td>
            <td>
              ${fmt(restante)}
              <div class="barra-deuda"><div class="barra-fill" style="width:${pct}%"></div></div>
              <span style="font-size:11px;color:var(--text2)">${pct}%</span>
            </td>
            <td>${d.fecha_limite}</td>
            <td>${estadoBadge(d.estado, d.fecha_limite)}</td>
            <td style="display:flex;gap:4px;align-items:center">
              ${d.estado!=='pagado'?`<button class="btn-abonar" onclick="abrirAbono(${d.id},'${d.nombre}')">+ Abono</button>`:''}
              <button class="btn-del" onclick="eliminarDeuda(${d.id})">✕</button>
            </td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="7" style="text-align:center;color:var(--text2);padding:24px">Sin deudas registradas</td></tr>';
}

function abrirAbono(id, nombre) {
  abonoDeudaId = id;
  document.getElementById('modal-deuda-nombre').textContent = nombre;
  document.getElementById('abono-monto').value = '';
  document.getElementById('modal-abono').style.display = 'flex';
}

function cerrarAbono() {
  document.getElementById('modal-abono').style.display = 'none';
  abonoDeudaId = null;
}

async function confirmarAbono() {
  const monto = parseFloat(document.getElementById('abono-monto').value);
  if (!monto || monto <= 0) return;
  await fetch(API+`/deuda/${abonoDeudaId}/pagar?monto=${monto}`, {method:'PUT'});
  cerrarAbono();
  cargarDeudas();
}

async function eliminarDeuda(id) {
  await fetch(API+`/deuda/${id}`, {method:'DELETE'});
  cargarDeudas();
}

// ── Historial limpiar ─────────────────────────────────
function confirmarLimpiar() { document.getElementById('modal-limpiar').style.display='flex'; }
function cerrarModal() { document.getElementById('modal-limpiar').style.display='none'; }
async function limpiarTodo() {
  await fetch(API+'/transacciones/todas', {method:'DELETE'});
  cerrarModal(); cargarHistorial();
}

// ── Exportar ──────────────────────────────────────────
function exportar() { window.location.href = API+'/exportar'; }

// ── Menú hamburguesa ──────────────────────────────────
function toggleMenu() {
  document.getElementById('mobile-menu').classList.toggle('open');
  document.getElementById('menu-overlay').classList.toggle('open');
}
function closeMenu() {
  document.getElementById('mobile-menu').classList.remove('open');
  document.getElementById('menu-overlay').classList.remove('open');
}

// ── Init ──────────────────────────────────────────────
document.getElementById('f-fecha').value = new Date().toISOString().split('T')[0];
cargarDashboard();