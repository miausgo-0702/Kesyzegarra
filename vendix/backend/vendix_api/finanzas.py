"""Finanzas de VendiX en Python: la misma cuenta que js/modules/finanzas.js (Finanzas.report).

Se mantiene a propósito la misma lógica y los mismos nombres de campos que la versión en
JavaScript, para que el reporte de la API y la pantalla Finanzas den exactamente lo mismo.
Si cambia una, hay que cambiar la otra (lo controla tests/test_finanzas.py).
"""
from __future__ import annotations

import math
import re
from datetime import date, datetime, time, tzinfo
from typing import Any, Iterable

NOT_CASH = ("Cuenta corriente", "Nota de crédito")   # ventas que no entran como dinero en el momento
_NUM = re.compile(r"^\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?")
_YMD = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def n(v: Any) -> float:
    """Igual que U.n: parseFloat del texto (con coma decimal); lo inválido vale 0."""
    if isinstance(v, bool) or v is None:
        return 0.0
    if isinstance(v, (int, float)):
        return float(v) if math.isfinite(v) else 0.0
    m = _NUM.match(str(v).replace(",", ".", 1))
    if not m:
        return 0.0
    x = float(m.group(0))
    return x if math.isfinite(x) else 0.0


def r2(v: float) -> float:
    """Igual que Math.round(v * 100) / 100: .5 hacia arriba (no al par como round()).
    No se usa floor(x + 0.5): esa suma en coma flotante redondea 267.49999… a 268."""
    x = v * 100
    f = math.floor(x)
    return (f + 1 if x - f >= 0.5 else f) / 100


def parse_date(s: Any, tz: tzinfo | None) -> datetime | None:
    """Igual que U.parseDate: 'AAAA-MM-DD' es el mediodía local; un ISO sin zona es hora local."""
    if not s:
        return None
    txt = str(s)
    try:
        if _YMD.match(txt):
            d = datetime.combine(date.fromisoformat(txt), time(12, 0))
        else:
            d = datetime.fromisoformat(txt.replace("Z", "+00:00"))
    except ValueError:
        return None
    local = tz or datetime.now().astimezone().tzinfo
    return d.replace(tzinfo=local) if d.tzinfo is None else d.astimezone(local)


def local_day(s: Any, tz: tzinfo | None) -> str:
    d = parse_date(s, tz)
    return d.strftime("%Y-%m-%d") if d else ""


def payments_of(s: dict[str, Any]) -> list[dict[str, Any]]:
    """Igual que Sales.paymentsOf: las ventas viejas tenían un solo medio de pago."""
    pays = s.get("payments")
    if isinstance(pays, list) and pays:
        return [{"method": p.get("method"), "amount": n(p.get("amount"))} for p in pays if isinstance(p, dict)]
    return [{"method": s.get("payment") or "Efectivo", "amount": n(s.get("total"))}]


def pay_label(s: dict[str, Any]) -> str:
    ps = payments_of(s)
    return " + ".join(str(p["method"]) for p in ps) if len(ps) > 1 else str(ps[0]["method"])


def _sum(items: Iterable[Any], f) -> float:
    total = 0.0
    for x in items:
        total += n(f(x))
    return total


def entries(state: dict[str, Any], desde: str, hasta: str, tz: tzinfo | None = None) -> list[dict[str, Any]]:
    """Todos los movimientos de dinero del período, en orden de fecha (Finanzas.entries)."""
    def in_range(d: str) -> bool:
        return bool(d) and desde <= d <= hasta

    def coll(name: str) -> list[dict[str, Any]]:
        v = state.get(name)
        return [x for x in v if isinstance(x, dict)] if isinstance(v, list) else []

    out: list[dict[str, Any]] = []
    for s in coll("sales"):
        if s.get("status") == "cancelled" or not in_range(local_day(s.get("date"), tz)):
            continue
        dev = s.get("type") == "devolucion"
        sign = -1 if dev else 1
        cost = sign * _sum(s.get("items") or [], lambda i: n(i.get("cost")) * abs(n(i.get("qty"))))
        pays = payments_of(s)
        out.append({
            "at": s.get("date"), "kind": "devolucion" if dev else "venta", "ref": s.get("number"),
            "detail": f"{s.get('customerName') or 'Consumidor final'} · {pay_label(s)}",
            "amount": n(s.get("total")), "cost": cost,
            "cash": _sum([p for p in pays if p["method"] not in NOT_CASH], lambda p: p["amount"]),
            "pays": pays, "user": s.get("userName") or "",
        })
    for p in coll("purchases"):
        d = local_day(p.get("receivedAt") or p.get("date"), tz)
        if p.get("status") != "received" or not in_range(d):
            continue
        total = n(p.get("total"))
        out.append({
            "at": p.get("receivedAt") or p.get("date"), "kind": "compra", "ref": p.get("number"),
            "detail": f"{p.get('supplierName') or 'Sin proveedor'} · {p.get('payment') or '-'}",
            "amount": -total, "method": p.get("payment"), "cash": 0 if p.get("payment") == "Cuenta corriente" else -total,
        })
    for e in coll("expenses"):
        if not in_range(e.get("date") or ""):
            continue
        amt = n(e.get("amount"))
        out.append({
            "at": f"{e.get('date')}T12:00:00", "kind": "gasto", "ref": e.get("category"),
            "detail": e.get("description") or e.get("category"), "amount": -amt, "method": e.get("method"),
            "cash": -amt, "id": e.get("id"), "user": e.get("userName") or "",
        })
    for c in coll("cashSessions"):
        for m in c.get("movements") or []:
            if not isinstance(m, dict) or not in_range(local_day(m.get("at"), tz)) or m.get("expenseId"):
                continue   # los retiros que pagan un gasto ya figuran como gasto
            kind = "cobro" if m.get("type") == "cobro" else "retiro" if m.get("type") == "retiro" else "ingreso"
            amt = -n(m.get("amount")) if kind == "retiro" else n(m.get("amount"))
            out.append({"at": m.get("at"), "kind": kind, "ref": c.get("number"), "detail": m.get("note") or "-",
                        "amount": amt, "method": m.get("method") or "Efectivo", "cash": amt, "user": m.get("user") or ""})
    products = {p.get("id"): p for p in coll("products")}
    for m in coll("movements"):
        if m.get("ref") != "MERMA" or not in_range(local_day(m.get("date"), tz)):
            continue
        p = products.get(m.get("productId")) or {}
        qty = abs(n(m.get("qty")))
        out.append({"at": m.get("date"), "kind": "merma", "ref": "Merma",
                    "detail": f"{m.get('productName')} · {qty:.0f} u. · {m.get('reason') or ''}",
                    "amount": -qty * n(p.get("cost")), "cash": 0})

    def ts(x: dict[str, Any]) -> float:
        d = parse_date(x.get("at"), tz)
        return d.timestamp() if d else 0.0
    out.sort(key=ts)   # sort estable, como Array.prototype.sort de los navegadores actuales
    return out


def report(state: dict[str, Any], desde: str, hasta: str, tz: tzinfo | None = None, incluir_movimientos: bool = False) -> dict[str, Any]:
    """Resultado, flujo de dinero, cobros por medio de pago, gastos por rubro y totales por día (Finanzas.report)."""
    e = entries(state, desde, hasta, tz)
    of = lambda k: [x for x in e if x["kind"] == k]   # noqa: E731
    vd = of("venta") + of("devolucion")
    ventas = _sum(of("venta"), lambda x: x["amount"])
    devol = -_sum(of("devolucion"), lambda x: x["amount"])
    neto = ventas - devol
    costo = _sum(vd, lambda x: x["cost"])
    bruta = neto - costo
    gastos = -_sum(of("gasto"), lambda x: x["amount"])
    mermas = -_sum(of("merma"), lambda x: x["amount"])
    ganancia = bruta - gastos - mermas

    by_pay: dict[str, float] = {}
    for x in vd:
        for p in x["pays"]:
            by_pay[p["method"]] = by_pay.get(p["method"], 0) + n(p["amount"])
    gastos_cat: dict[str, float] = {}
    for x in of("gasto"):
        gastos_cat[x["ref"]] = gastos_cat.get(x["ref"], 0) + -x["amount"]
    days: dict[str, dict[str, float]] = {}
    for x in e:
        d = local_day(x["at"], tz)
        day = days.setdefault(d, {"ventas": 0.0, "ganancia": 0.0})
        if x["kind"] in ("venta", "devolucion"):
            day["ventas"] += x["amount"]
            day["ganancia"] += x["amount"] - x["cost"]
        if x["kind"] in ("gasto", "merma"):
            day["ganancia"] += x["amount"]

    entra = {"ventas": _sum(vd, lambda x: x["cash"]), "cobros": _sum(of("cobro"), lambda x: x["amount"]),
             "ingresos": _sum(of("ingreso"), lambda x: x["amount"])}
    sale = {"compras": -_sum(of("compra"), lambda x: x["cash"]), "gastos": gastos,
            "retiros": -_sum(of("retiro"), lambda x: x["amount"])}
    out = {
        "desde": desde, "hasta": hasta,
        "ventas": r2(ventas), "devol": r2(devol), "neto": r2(neto), "costo": r2(costo), "bruta": r2(bruta),
        "gastos": r2(gastos), "mermas": r2(mermas), "ganancia": r2(ganancia),
        "compras": r2(-_sum(of("compra"), lambda x: x["amount"])),
        "comprasCC": r2(-_sum([x for x in of("compra") if x.get("method") == "Cuenta corriente"], lambda x: x["amount"])),
        "tickets": len(of("venta")),
        "byPay": {k: r2(v) for k, v in by_pay.items()},
        "gastosCat": {k: r2(v) for k, v in gastos_cat.items()},
        "days": {k: {"ventas": r2(v["ventas"]), "ganancia": r2(v["ganancia"])} for k, v in sorted(days.items())},
        "entra": {k: r2(v) for k, v in entra.items()},
        "sale": {k: r2(v) for k, v in sale.items()},
        "entraTotal": r2(entra["ventas"] + entra["cobros"] + entra["ingresos"]),
        "saleTotal": r2(sale["compras"] + sale["gastos"] + sale["retiros"]),
        "movimientos": len(e),
    }
    if incluir_movimientos:
        out["e"] = [{k: v for k, v in x.items() if k != "pays"} for x in e]
    return out
