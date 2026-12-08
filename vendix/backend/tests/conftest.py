import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from vendix_api.config import Settings
from vendix_api.main import create_app

TZ = "America/Argentina/Buenos_Aires"   # UTC-3 todo el año


def estado_ejemplo():
    """Un negocio chico con números fáciles de verificar a mano (diciembre 2026, hora de Argentina)."""
    item = lambda pid, qty, price, cost: {"productId": pid, "name": pid, "qty": qty, "price": price, "cost": cost, "subtotal": qty * price}
    return {
        "rev": 7, "updatedAt": "2026-12-05T10:00:00-03:00",
        "state": {
            "meta": {"business": {"name": "Kiosco de prueba"}},
            "products": [
                {"id": "coca", "name": "Coca 500", "barcode": "7790001", "cost": 800, "price": 1500, "stock": 10, "active": True},
                {"id": "pan", "name": "Pan", "barcode": "7790002", "cost": 450, "price": 900, "stock": -2, "active": True},
                {"id": "chicle", "name": "Chicle", "barcode": "7790001", "cost": 300, "price": 200, "stock": 5, "active": True},
            ],
            "sales": [
                # 3/12 10:00 local · efectivo · 2 cocas: vende 3000, cuesta 1600
                {"id": "v1", "number": "VTA-1", "date": "2026-12-03T13:00:00.000Z", "total": 3000, "status": "confirmed", "type": "venta",
                 "payment": "Efectivo", "items": [item("coca", 2, 1500, 800)]},
                # 3/12 22:30 local = 4/12 01:30 UTC: tiene que contar el día 3, no el 4
                {"id": "v2", "number": "VTA-2", "date": "2026-12-04T01:30:00.000Z", "total": 1800, "status": "confirmed", "type": "venta",
                 "payments": [{"method": "Mercado Pago", "amount": 1000}, {"method": "Cuenta corriente", "amount": 800}], "items": [item("pan", 2, 900, 450)]},
                # anulada: no cuenta
                {"id": "v3", "number": "VTA-3", "date": "2026-12-03T15:00:00.000Z", "total": 99999, "status": "cancelled", "type": "venta", "payment": "Efectivo", "items": [item("coca", 1, 1500, 800)]},
                # devolución de 1 pan el 4/12
                {"id": "d1", "number": "VTA-4", "date": "2026-12-04T14:00:00.000Z", "total": -900, "status": "confirmed", "type": "devolucion",
                 "payments": [{"method": "Efectivo", "amount": -900}], "items": [item("pan", -1, 900, 450)]},
                # venta vieja con un solo medio de pago y total como texto con coma
                {"id": "v5", "number": "VTA-5", "date": "2026-11-20T15:00:00.000Z", "total": "1500,5", "status": "confirmed", "payment": "Tarjeta débito", "items": [item("coca", 1, 1500, 800)]},
            ],
            "purchases": [
                {"id": "c1", "number": "COM-1", "date": "2026-12-01T12:00:00Z", "receivedAt": "2026-12-02T12:00:00Z", "status": "received", "total": 8000, "payment": "Transferencia", "supplierName": "Distri"},
                {"id": "c2", "number": "COM-2", "date": "2026-12-02T12:00:00Z", "receivedAt": "2026-12-02T13:00:00Z", "status": "received", "total": 5000, "payment": "Cuenta corriente"},
                {"id": "c3", "number": "COM-3", "date": "2026-12-02T12:00:00Z", "status": "ordered", "total": 7000, "payment": "Transferencia"},
            ],
            "expenses": [
                {"id": "g1", "date": "2026-12-01", "category": "Alquiler", "description": "Local", "amount": 1000, "method": "Transferencia"},
                {"id": "g2", "date": "2026-12-04", "category": "Luz / gas / agua", "amount": 300, "method": "Efectivo"},
            ],
            "cashSessions": [
                {"id": "k1", "number": "CAJ-1", "status": "closed", "movements": [
                    {"at": "2026-12-03T18:00:00Z", "type": "cobro", "amount": 500, "method": "Efectivo", "note": "cobro"},
                    {"at": "2026-12-03T19:00:00Z", "type": "retiro", "amount": 200, "note": "retiro"},
                    {"at": "2026-12-04T19:00:00Z", "type": "retiro", "amount": 300, "note": "Gasto: luz", "expenseId": "g2"},
                ]},
                {"id": "k2", "number": "CAJ-2", "status": "open", "userName": "Lucía", "openedAt": "2026-12-01T11:00:00Z", "movements": []},
            ],
            "movements": [
                {"id": "m1", "date": "2026-12-04T12:00:00Z", "productId": "coca", "productName": "Coca 500", "qty": -1, "ref": "MERMA", "reason": "Vencido"},
                {"id": "m2", "date": "2026-12-04T12:00:00Z", "productId": "coca", "productName": "Coca 500", "qty": -5, "ref": "VTA-1"},
            ],
            "customers": [{"id": "cli1", "name": "María"}],
            "users": [{"id": "u1", "username": "admin", "pinHash": "secreto"}],
        },
    }


@pytest.fixture
def datos_path(tmp_path: Path) -> Path:
    p = tmp_path / "kiosco-compartido.json"
    p.write_text("﻿" + json.dumps(estado_ejemplo(), ensure_ascii=False), encoding="utf-8")
    return p


@pytest.fixture
def make_client(datos_path):
    def _make(**kw):
        s = Settings(datos=kw.pop("datos", datos_path), tz_name=TZ, **kw).validate()
        return TestClient(create_app(s))
    return _make


@pytest.fixture
def client(make_client):
    return make_client()
