from fastapi import FastAPI, Request
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel
from typing import List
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
    return {"transacciones": [], "contador": 1}

def guardar_data(data):
    with open(DATA_FILE, "w") as f:
        json.dump(data, f, default=str)

class Transaccion(BaseModel):
    descripcion: str
    monto: float
    tipo: str
    categoria: str
    fecha: date = date.today()

@app.get("/")
def index(request: Request):
    return templates.TemplateResponse(request, "index.html")

@app.post("/transaccion")
def agregar(t: Transaccion):
    data = cargar()
    nueva = t.dict()
    nueva["id"] = data["contador"]
    nueva["fecha"] = str(nueva["fecha"])
    data["transacciones"].append(nueva)
    data["contador"] += 1
    guardar_data(data)
    return nueva

@app.get("/transacciones")
def listar():
    return cargar()["transacciones"]

@app.get("/balance")
def balance():
    txs = cargar()["transacciones"]
    ingresos = sum(t["monto"] for t in txs if t["tipo"] == "ingreso")
    gastos = sum(t["monto"] for t in txs if t["tipo"] == "gasto")
    return {"ingresos": ingresos, "gastos": gastos, "balance": ingresos - gastos}

@app.delete("/transaccion/{id}")
def eliminar(id: int):
    data = cargar()
    data["transacciones"] = [t for t in data["transacciones"] if t["id"] != id]
    guardar_data(data)
    return {"ok": True}

@app.delete("/transacciones/todas")
def eliminar_todas():
    guardar_data({"transacciones": [], "contador": 1})
    return {"ok": True}

@app.get("/exportar")
def exportar():
    txs = cargar()["transacciones"]
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Transacciones"

    header_fill = PatternFill("solid", fgColor="1E293B")
    header_font = Font(bold=True, color="FFFFFF", size=11)
    ingreso_fill = PatternFill("solid", fgColor="D1FAE5")
    gasto_fill = PatternFill("solid", fgColor="FEE2E2")

    headers = ["ID", "Fecha", "Descripción", "Categoría", "Tipo", "Monto"]
    col_widths = [6, 14, 30, 18, 12, 14]

    for i, (h, w) in enumerate(zip(headers, col_widths), 1):
        cell = ws.cell(row=1, column=i, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center")
        ws.column_dimensions[cell.column_letter].width = w

    for row_i, t in enumerate(txs, 2):
        row_fill = ingreso_fill if t["tipo"] == "ingreso" else gasto_fill
        values = [t["id"], t["fecha"], t["descripcion"], t["categoria"], t["tipo"], t["monto"]]
        for col_i, val in enumerate(values, 1):
            cell = ws.cell(row=row_i, column=col_i, value=val)
            cell.fill = row_fill
            cell.alignment = Alignment(horizontal="center" if col_i != 3 else "left")

    last = len(txs) + 2
    ingresos = sum(t["monto"] for t in txs if t["tipo"] == "ingreso")
    gastos = sum(t["monto"] for t in txs if t["tipo"] == "gasto")
    ws.cell(row=last, column=5, value="INGRESOS").font = Font(bold=True, color="059669")
    ws.cell(row=last, column=6, value=ingresos).font = Font(bold=True, color="059669")
    ws.cell(row=last+1, column=5, value="GASTOS").font = Font(bold=True, color="DC2626")
    ws.cell(row=last+1, column=6, value=gastos).font = Font(bold=True, color="DC2626")
    ws.cell(row=last+2, column=5, value="BALANCE").font = Font(bold=True)
    ws.cell(row=last+2, column=6, value=ingresos - gastos).font = Font(bold=True)

    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=gastos.xlsx"}
    )