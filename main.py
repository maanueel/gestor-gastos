from fastapi import FastAPI, Request
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel
from typing import Optional
from datetime import date
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
import io, json, os

app = FastAPI(title="Gestor de Gastos")
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

DATA_FILE = "data.json"

def cargar():
    if os.path.exists(DATA_FILE):
        with open(DATA_FILE, "r") as f:
            return json.load(f)
    return {"transacciones": [], "contador": 1, "servicios": [], "s_contador": 1, "deudas": [], "d_contador": 1}

def guardar_data(data):
    with open(DATA_FILE, "w") as f:
        json.dump(data, f, default=str)

def asegurar_campos(data):
    if "servicios" not in data: data["servicios"] = []
    if "s_contador" not in data: data["s_contador"] = 1
    if "deudas" not in data: data["deudas"] = []
    if "d_contador" not in data: data["d_contador"] = 1
    return data

# ── Modelos ──────────────────────────────────────────
class Transaccion(BaseModel):
    descripcion: str
    monto: float
    tipo: str
    categoria: str
    fecha: date = date.today()

class Servicio(BaseModel):
    nombre: str
    monto: float
    fecha_pago: date
    categoria: str = "Servicio"
    notas: str = ""

class Deuda(BaseModel):
    nombre: str
    monto_total: float
    monto_pagado: float = 0
    fecha_limite: date
    categoria: str = "Deuda"
    notas: str = ""

# ── Rutas base ────────────────────────────────────────
@app.get("/")
def index(request: Request):
    return templates.TemplateResponse(request, "index.html")

# ── Transacciones ─────────────────────────────────────
@app.post("/transaccion")
def agregar(t: Transaccion):
    data = asegurar_campos(cargar())
    nueva = t.dict()
    nueva["id"] = data["contador"]
    nueva["fecha"] = str(nueva["fecha"])
    data["transacciones"].append(nueva)
    data["contador"] += 1
    guardar_data(data)
    return nueva

@app.get("/transacciones")
def listar():
    return asegurar_campos(cargar())["transacciones"]

@app.get("/balance")
def balance():
    data = asegurar_campos(cargar())
    txs = data["transacciones"]
    ingresos = sum(t["monto"] for t in txs if t["tipo"] == "ingreso")
    gastos = sum(t["monto"] for t in txs if t["tipo"] == "gasto")
    pendiente_servicios = sum(s["monto"] for s in data["servicios"] if s["estado"] == "pendiente")
    pendiente_deudas = sum(d["monto_total"] - d["monto_pagado"] for d in data["deudas"] if d["estado"] != "pagado")
    return {
        "ingresos": ingresos,
        "gastos": gastos,
        "balance": ingresos - gastos,
        "pendiente_servicios": pendiente_servicios,
        "pendiente_deudas": pendiente_deudas
    }

@app.delete("/transaccion/{id}")
def eliminar(id: int):
    data = asegurar_campos(cargar())
    data["transacciones"] = [t for t in data["transacciones"] if t["id"] != id]
    guardar_data(data)
    return {"ok": True}

@app.delete("/transacciones/todas")
def eliminar_todas():
    data = asegurar_campos(cargar())
    data["transacciones"] = []
    data["contador"] = 1
    guardar_data(data)
    return {"ok": True}

# ── Servicios ─────────────────────────────────────────
@app.post("/servicio")
def agregar_servicio(s: Servicio):
    data = asegurar_campos(cargar())
    nuevo = s.dict()
    nuevo["id"] = data["s_contador"]
    nuevo["fecha_pago"] = str(nuevo["fecha_pago"])
    nuevo["estado"] = "pendiente"
    data["servicios"].append(nuevo)
    data["s_contador"] += 1
    guardar_data(data)
    return nuevo

@app.get("/servicios")
def listar_servicios():
    return asegurar_campos(cargar())["servicios"]

@app.put("/servicio/{id}/pagar")
def pagar_servicio(id: int):
    data = asegurar_campos(cargar())
    for s in data["servicios"]:
        if s["id"] == id:
            s["estado"] = "pagado"
            # Registrar como gasto automáticamente
            gasto = {
                "id": data["contador"],
                "descripcion": f"Pago: {s['nombre']}",
                "monto": s["monto"],
                "tipo": "gasto",
                "categoria": s["categoria"],
                "fecha": str(date.today())
            }
            data["transacciones"].append(gasto)
            data["contador"] += 1
            break
    guardar_data(data)
    return {"ok": True}

@app.delete("/servicio/{id}")
def eliminar_servicio(id: int):
    data = asegurar_campos(cargar())
    data["servicios"] = [s for s in data["servicios"] if s["id"] != id]
    guardar_data(data)
    return {"ok": True}

# ── Deudas ────────────────────────────────────────────
@app.post("/deuda")
def agregar_deuda(d: Deuda):
    data = asegurar_campos(cargar())
    nueva = d.dict()
    nueva["id"] = data["d_contador"]
    nueva["fecha_limite"] = str(nueva["fecha_limite"])
    nueva["estado"] = "pendiente"
    data["deudas"].append(nueva)
    data["d_contador"] += 1
    guardar_data(data)
    return nueva

@app.get("/deudas")
def listar_deudas():
    return asegurar_campos(cargar())["deudas"]

@app.put("/deuda/{id}/pagar")
def pagar_deuda(id: int, monto: float):
    data = asegurar_campos(cargar())
    for d in data["deudas"]:
        if d["id"] == id:
            d["monto_pagado"] = min(d["monto_pagado"] + monto, d["monto_total"])
            if d["monto_pagado"] >= d["monto_total"]:
                d["estado"] = "pagado"
            gasto = {
                "id": data["contador"],
                "descripcion": f"Abono: {d['nombre']}",
                "monto": monto,
                "tipo": "gasto",
                "categoria": d["categoria"],
                "fecha": str(date.today())
            }
            data["transacciones"].append(gasto)
            data["contador"] += 1
            break
    guardar_data(data)
    return {"ok": True}

@app.delete("/deuda/{id}")
def eliminar_deuda(id: int):
    data = asegurar_campos(cargar())
    data["deudas"] = [d for d in data["deudas"] if d["id"] != id]
    guardar_data(data)
    return {"ok": True}

# ── Exportar Excel ────────────────────────────────────
@app.get("/exportar")
def exportar():
    data = asegurar_campos(cargar())
    wb = openpyxl.Workbook()

    # Hoja transacciones
    ws1 = wb.active
    ws1.title = "Transacciones"
    h_fill = PatternFill("solid", fgColor="1E293B")
    h_font = Font(bold=True, color="FFFFFF", size=11)
    i_fill = PatternFill("solid", fgColor="D1FAE5")
    g_fill = PatternFill("solid", fgColor="FEE2E2")
    headers = ["ID", "Fecha", "Descripción", "Categoría", "Tipo", "Monto"]
    widths  = [6, 14, 30, 18, 12, 14]
    for i, (h, w) in enumerate(zip(headers, widths), 1):
        c = ws1.cell(row=1, column=i, value=h)
        c.font = h_font; c.fill = h_fill
        c.alignment = Alignment(horizontal="center")
        ws1.column_dimensions[c.column_letter].width = w
    for ri, t in enumerate(data["transacciones"], 2):
        f = i_fill if t["tipo"] == "ingreso" else g_fill
        for ci, v in enumerate([t["id"], t["fecha"], t["descripcion"], t["categoria"], t["tipo"], t["monto"]], 1):
            c = ws1.cell(row=ri, column=ci, value=v)
            c.fill = f
            c.alignment = Alignment(horizontal="left" if ci == 3 else "center")

    # Hoja servicios
    ws2 = wb.create_sheet("Servicios")
    for i, (h, w) in enumerate(zip(["ID","Nombre","Monto","Fecha Pago","Estado","Notas"], [6,25,14,14,12,30]), 1):
        c = ws2.cell(row=1, column=i, value=h)
        c.font = h_font; c.fill = h_fill
        c.alignment = Alignment(horizontal="center")
        ws2.column_dimensions[c.column_letter].width = w
    for ri, s in enumerate(data["servicios"], 2):
        for ci, v in enumerate([s["id"], s["nombre"], s["monto"], s["fecha_pago"], s["estado"], s.get("notas","")], 1):
            ws2.cell(row=ri, column=ci, value=v).alignment = Alignment(horizontal="center")

    # Hoja deudas
    ws3 = wb.create_sheet("Deudas")
    for i, (h, w) in enumerate(zip(["ID","Nombre","Total","Pagado","Restante","Fecha Límite","Estado"], [6,25,14,14,14,14,12]), 1):
        c = ws3.cell(row=1, column=i, value=h)
        c.font = h_font; c.fill = h_fill
        c.alignment = Alignment(horizontal="center")
        ws3.column_dimensions[c.column_letter].width = w
    for ri, d in enumerate(data["deudas"], 2):
        restante = d["monto_total"] - d["monto_pagado"]
        for ci, v in enumerate([d["id"], d["nombre"], d["monto_total"], d["monto_pagado"], restante, d["fecha_limite"], d["estado"]], 1):
            ws3.cell(row=ri, column=ci, value=v).alignment = Alignment(horizontal="center")

    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=finanzas.xlsx"}
    )