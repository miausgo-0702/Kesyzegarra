"""El reporte tiene que dar lo mismo que la pantalla Finanzas (js/modules/finanzas.js)."""
from zoneinfo import ZoneInfo

from conftest import TZ, estado_ejemplo
from vendix_api.finanzas import local_day, n, r2, report


def test_numeros_como_U_n():
    assert n("1500,5") == 1500.5
    assert n("12abc") == 12 and n("abc") == 0 and n(None) == 0 and n(True) == 0 and n(float("inf")) == 0


def test_redondeo_como_Math_round():
    # Valores sacados de Node: Math.round(v * 100) / 100
    js = {1.005: 1, 2.675: 2.68, -0.125: -0.12, 1.255: 1.25, 0.285: 0.28, -2.5: -2.5}
    for v, esperado in js.items():
        assert r2(v) == esperado, v


def test_dia_local():
    tz = ZoneInfo(TZ)
    assert local_day("2026-12-04T01:30:00.000Z", tz) == "2026-12-03"   # 22:30 del 3 en Argentina
    assert local_day("2026-12-04", tz) == "2026-12-04"
    assert local_day("", tz) == "" and local_day("cualquier cosa", tz) == ""


def test_resultado_del_periodo():
    r = report(estado_ejemplo()["state"], "2026-12-01", "2026-12-31", ZoneInfo(TZ))
    assert r["ventas"] == 4800          # 3000 + 1800 (la anulada no cuenta)
    assert r["devol"] == 900
    assert r["neto"] == 3900
    assert r["costo"] == 1600 + 900 - 450
    assert r["bruta"] == 3900 - 2050
    assert r["gastos"] == 1300
    assert r["mermas"] == 800           # 1 coca a costo actual
    assert r["ganancia"] == 1850 - 1300 - 800
    assert r["tickets"] == 2
    assert r["byPay"] == {"Efectivo": 2100, "Mercado Pago": 1000, "Cuenta corriente": 800}
    assert r["gastosCat"] == {"Alquiler": 1000, "Luz / gas / agua": 300}
    assert r["compras"] == 13000 and r["comprasCC"] == 5000
    # Flujo: la cuenta corriente no entra como dinero; el retiro que pagó la luz no se cuenta dos veces
    assert r["entra"] == {"ventas": 3000 + 1000 - 900, "cobros": 500, "ingresos": 0}
    assert r["sale"] == {"compras": 8000, "gastos": 1300, "retiros": 200}
    assert r["entraTotal"] == 3600 and r["saleTotal"] == 9500
    assert r["days"]["2026-12-03"] == {"ventas": 4800, "ganancia": 4800 - 1600 - 900}


def test_periodo_limita_por_dia_local():
    r = report(estado_ejemplo()["state"], "2026-12-04", "2026-12-04", ZoneInfo(TZ))
    assert r["ventas"] == 0 and r["devol"] == 900   # la venta de las 22:30 del 3 no entra el 4


def test_movimientos_ordenados():
    r = report(estado_ejemplo()["state"], "2026-11-01", "2026-12-31", ZoneInfo(TZ), incluir_movimientos=True)
    fechas = [x["at"] for x in r["e"]]
    assert r["e"][0]["ref"] == "VTA-5" and r["ventas"] == 6300.5 and len(fechas) == r["movimientos"]
