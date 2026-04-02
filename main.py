from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel
from typing import List, Optional
from datetime import date
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
import io

app = FastAPI(title="Gestor de Gastos")

app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

class Transaccion(BaseModel):
    descripcion: str
    monto: float
    tipo: str
    categoria: str
    fecha: date = date.today()

transacciones: List[dict] = []
contador = 1

@app.get("/")
def index(request: Request):
    return templates.TemplateResponse("index.html", {"request": request})

@app.post("/transaccion")
def agregar(t: Transaccion):
    global contador
    nueva = t.dict()
    nueva["id"] = contador
    transacciones.append(nueva)
    contador += 1
    return nueva

@app.get("/transacciones")
def listar():
    return transacciones

@app.get("/balance")
def balance():
    ingresos = sum(t["monto"] for t in transacciones if t["tipo"] == "ingreso")
    gastos = sum(t["monto"] for t in transacciones if t["tipo"] == "gasto")
    return {"ingresos": ingresos, "gastos": gastos, "balance": ingresos - gastos}

@app.delete("/transaccion/{id}")
def eliminar(id: int):
    global transacciones
    transacciones = [t for t in transacciones if t["id"] != id]
    return {"ok": True}

@app.get("/exportar")
def exportar():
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

    for row_i, t in enumerate(transacciones, 2):
        row_fill = ingreso_fill if t["tipo"] == "ingreso" else gasto_fill
        values = [t["id"], str(t["fecha"]), t["descripcion"], t["categoria"], t["tipo"], t["monto"]]
        for col_i, val in enumerate(values, 1):
            cell = ws.cell(row=row_i, column=col_i, value=val)
            cell.fill = row_fill
            cell.alignment = Alignment(horizontal="center" if col_i != 3 else "left")

    # Totales
    last = len(transacciones) + 2
    ws.cell(row=last, column=4, value="INGRESOS").font = Font(bold=True, color="059669")
    ws.cell(row=last, column=5, value="GASTOS").font = Font(bold=True, color="DC2626")
    ws.cell(row=last, column=6, value=sum(t["monto"] for t in transacciones if t["tipo"]=="ingreso")).font = Font(bold=True, color="059669")
    ws.cell(row=last+1, column=5, value="BALANCE").font = Font(bold=True)
    ingresos = sum(t["monto"] for t in transacciones if t["tipo"]=="ingreso")
    gastos = sum(t["monto"] for t in transacciones if t["tipo"]=="gasto")
    ws.cell(row=last+1, column=6, value=ingresos - gastos).font = Font(bold=True)

    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=gastos.xlsx"}
    )