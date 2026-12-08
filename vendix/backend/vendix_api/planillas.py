"""Validación de planillas de productos (.xlsx o .csv) antes de importarlas en VendiX.

Reconoce las columnas con los mismos nombres que la pantalla Importar (js/modules/importar.js)
y devuelve, fila por fila, qué está mal y por qué. No modifica nada: solo revisa.
"""
from __future__ import annotations

import csv
import io
import re
import unicodedata
from typing import Any

from openpyxl import load_workbook

# Mismos alias que SPECS.productos en importar.js (en el mismo orden de prioridad)
CAMPOS: list[tuple[str, str, list[str]]] = [
    ("code", "Código interno", ["codigo", "codigointerno", "sku", "id", "item", "cod", "codigoarticulo", "articulo"]),
    ("barcode", "Código de barras", ["codigodebarras", "barcode", "ean", "upc", "barras", "codbarras"]),
    ("name", "Nombre / Descripción", ["nombre", "descripcion", "producto", "detalle", "denominacion", "nomproducto", "nombreproducto", "articulo"]),
    ("category", "Categoría / Rubro", ["categoria", "rubro", "familia", "grupo", "departamento", "seccion", "linea"]),
    ("brand", "Marca", ["marca", "fabricante", "proveedormarca"]),
    ("cost", "Precio de costo", ["costo", "preciodecosto", "costounitario", "preciocompra", "pcosto", "costoarticulo"]),
    ("price", "Precio de venta", ["precio", "preciodeventa", "pventa", "preciofinal", "pvp", "importe", "precioventa", "valor"]),
    ("wholesalePrice", "Precio mayorista", ["preciomayorista", "preciopormayor", "mayorista", "preciomayor"]),
    ("stock", "Stock", ["stock", "existencia", "cantidad", "saldo", "stockactual", "inventario"]),
    ("minStock", "Stock mínimo", ["stockminimo", "minimo", "puntodepedido", "stockmin"]),
    ("unit", "Unidad", ["unidad", "umed", "medida", "unidadmedida"]),
    ("tax", "IVA %", ["iva", "tasadeiva", "alicuota", "impuesto"]),
]
NUMERICOS = ("cost", "price", "wholesalePrice", "stock", "minStock", "tax")
MAX_FILAS = 50_000
MAX_ERRORES = 500


class PlanillaError(ValueError):
    """La planilla no se puede leer (formato, tamaño, sin encabezados)."""


def normalize(s: Any) -> str:
    """Igual que U.normalize: minúsculas, sin acentos ni signos."""
    t = unicodedata.normalize("NFD", str(s if s is not None else "").lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", t)


def parse_num(v: Any) -> float | None:
    """Como pn() de importar.js, pero devuelve None si la celda no tiene un número
    (importar.js lo tomaría como 0: acá se avisa)."""
    if v is None or (isinstance(v, str) and not v.strip()):
        return None
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = re.sub(r"[^\d,.\-]", "", str(v).strip())
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".", 1)
    elif "," in s:
        s = s.replace(",", ".", 1)
    try:
        return float(s)
    except ValueError:
        return None


def auto_map(headers: list[str]) -> dict[str, str]:
    """Para cada campo, la columna que le corresponde (igual criterio que autoMap)."""
    out: dict[str, str] = {}
    norm = [(h, normalize(h)) for h in headers]
    for key, _, aliases in CAMPOS:
        found = next((h for h, nh in norm if nh in aliases), "")
        if not found:
            found = next((h for h, nh in norm if any(len(a) > 3 and a in nh for a in aliases)), "")
        out[key] = found
    return out


def _leer(nombre: str, contenido: bytes) -> tuple[list[str], list[list[Any]]]:
    ext = nombre.lower().rsplit(".", 1)[-1] if "." in nombre else ""
    if ext in ("xlsx", "xlsm"):
        try:
            wb = load_workbook(io.BytesIO(contenido), read_only=True, data_only=True)
        except Exception as e:  # openpyxl tira varios tipos según el daño
            raise PlanillaError(f"No se pudo abrir la planilla de Excel: {e}") from e
        ws = wb.worksheets[0]
        filas = [list(r) for r in ws.iter_rows(values_only=True, max_row=MAX_FILAS + 1)]
        wb.close()
    elif ext in ("csv", "txt"):
        texto = None
        for enc in ("utf-8-sig", "cp1252", "latin-1"):
            try:
                texto = contenido.decode(enc)
                break
            except UnicodeDecodeError:
                continue
        try:
            dialect = csv.Sniffer().sniff(texto[:4096], delimiters=",;\t|")
        except csv.Error:
            dialect = csv.excel
        filas = list(csv.reader(io.StringIO(texto), dialect))[: MAX_FILAS + 1]
    else:
        raise PlanillaError("Formato no admitido: subí un archivo .xlsx o .csv")
    # la primera fila con contenido son los encabezados
    while filas and not any(str(c or "").strip() for c in filas[0]):
        filas.pop(0)
    if not filas:
        raise PlanillaError("La planilla está vacía")
    headers = [str(c).strip() if c is not None else "" for c in filas[0]]
    return headers, filas[1:]


def validar_productos(nombre: str, contenido: bytes, existentes: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    headers, filas = _leer(nombre, contenido)
    mapa = auto_map(headers)
    if not mapa["name"]:
        raise PlanillaError("No encontré la columna del nombre del producto (Nombre, Descripción, Producto…)")
    idx = {h: i for i, h in enumerate(headers)}
    errores: list[dict[str, Any]] = []
    avisos: list[dict[str, Any]] = []
    vistos_barcode: dict[str, int] = {}
    vistos_code: dict[str, int] = {}
    bc_existentes: dict[str, Any] = {}
    for p in existentes or []:   # como DB.findProduct: vale el primero con ese código
        b = str(p.get("barcode") or "").strip()
        if b and b not in bc_existentes:
            bc_existentes[b] = p.get("name")
    ok = vacias = 0

    def celda(fila: list[Any], campo: str) -> Any:
        col = mapa.get(campo)
        if not col:
            return None
        i = idx[col]
        return fila[i] if i < len(fila) else None

    def problema(lista: list, fila_n: int, campo: str, mensaje: str) -> None:
        if len(errores) + len(avisos) < MAX_ERRORES:
            lista.append({"fila": fila_n, "columna": mapa.get(campo) or campo, "mensaje": mensaje})

    for k, fila in enumerate(filas):
        fila_n = k + 2   # +1 por el encabezado, +1 porque Excel cuenta desde 1
        if not any(str(c if c is not None else "").strip() for c in fila):
            vacias += 1
            continue
        mal = False
        nombre_p = str(celda(fila, "name") or "").strip()
        if not nombre_p:
            problema(errores, fila_n, "name", "Falta el nombre del producto")
            mal = True
        nums: dict[str, float | None] = {}
        for campo in NUMERICOS:
            crudo = celda(fila, campo)
            v = parse_num(crudo)
            nums[campo] = v
            if crudo not in (None, "") and v is None:
                problema(errores, fila_n, campo, f"«{crudo}» no es un número")
                mal = True
            elif v is not None and v < 0 and campo != "stock":
                problema(errores, fila_n, campo, "No puede ser negativo")
                mal = True
        if mapa["price"] and nums["price"] in (None, 0):
            problema(avisos, fila_n, "price", "Sin precio de venta: se importa con precio 0")
        if nums["price"] and nums["cost"] and nums["cost"] > nums["price"]:
            problema(avisos, fila_n, "price", f"El costo ({nums['cost']:g}) es mayor que el precio ({nums['price']:g})")
        if nums["stock"] is not None and nums["stock"] < 0:
            problema(avisos, fila_n, "stock", "Stock negativo")
        if nums["tax"] is not None and nums["tax"] not in (0, 10.5, 21, 27):
            problema(avisos, fila_n, "tax", f"IVA {nums['tax']:g}% poco común (los habituales son 0, 10,5, 21 y 27)")
        bc = str(celda(fila, "barcode") or "").strip()
        if bc.endswith(".0") and bc[:-2].isdigit():
            bc = bc[:-2]   # Excel guarda los códigos numéricos como 7790000000000.0
        if bc:
            if not bc.isdigit():
                problema(avisos, fila_n, "barcode", f"Código de barras con caracteres raros: {bc}")
            if bc in vistos_barcode:
                problema(errores, fila_n, "barcode", f"Código de barras repetido (también en la fila {vistos_barcode[bc]})")
                mal = True
            else:
                vistos_barcode[bc] = fila_n
            if bc in bc_existentes:
                problema(avisos, fila_n, "barcode", f"Ya existe en VendiX ({bc_existentes[bc]}): se va a actualizar")
        cod = str(celda(fila, "code") or "").strip()
        if cod:
            if cod in vistos_code:
                problema(errores, fila_n, "code", f"Código interno repetido (también en la fila {vistos_code[cod]})")
                mal = True
            else:
                vistos_code[cod] = fila_n
        if not mal:
            ok += 1

    total = len(filas) - vacias
    return {
        "archivo": nombre,
        "columnas": {k: v for k, v in mapa.items() if v},
        "columnas_sin_usar": [h for h in headers if h and h not in mapa.values()],
        "filas": total,
        "filas_validas": ok,
        "filas_con_error": total - ok,
        "errores": errores,
        "avisos": avisos,
        "recortado": len(errores) + len(avisos) >= MAX_ERRORES,
        "listo_para_importar": total > 0 and ok == total,
    }
