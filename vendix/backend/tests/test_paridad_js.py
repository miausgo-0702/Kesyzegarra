"""El reporte en Python tiene que dar igual que Finanzas.report de JavaScript.

fixtures/paridad-js.json se generó en el navegador con los datos de la demo de VendiX:
el estado y lo que devolvió Finanzas.report (js/modules/finanzas.js) para varios períodos.
Si este test falla, una de las dos versiones de la cuenta cambió y la otra no.
"""
import json
from pathlib import Path
from zoneinfo import ZoneInfo

from vendix_api.finanzas import report

FIX = json.loads((Path(__file__).parent / "fixtures" / "paridad-js.json").read_text(encoding="utf-8"))


def diferencias(js, py, ruta=""):
    out = []
    if isinstance(js, dict):
        for k in js:
            if k == "e":
                continue
            if k not in py:
                out.append(f"{ruta}{k}: falta en Python")
            else:
                out += diferencias(js[k], py[k], f"{ruta}{k}.")
    elif isinstance(js, (int, float)) and abs(js - py) > 0.011:
        out.append(f"{ruta[:-1]}: js={js} python={py}")
    return out


def test_igual_que_javascript():
    tz = ZoneInfo("America/Argentina/Buenos_Aires")
    assert len(FIX["results"]) >= 3
    for caso in FIX["results"]:
        py = report(FIX["state"], caso["a"], caso["z"], tz)
        assert py["tickets"] > 0
        assert diferencias(caso["r"], py) == [], (caso["a"], caso["z"])
