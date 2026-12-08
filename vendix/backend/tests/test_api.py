import io

from openpyxl import Workbook

from vendix_api.config import ConfigError, Settings


def test_salud(client):
    r = client.get("/api/salud")
    assert r.status_code == 200
    j = r.json()
    assert j["ok"] is True and j["datos"]["legible"] is True and j["datos"]["rev"] == 7
    assert "users" not in r.text and "secreto" not in r.text


def test_salud_sin_archivo(make_client, tmp_path):
    j = make_client(datos=tmp_path / "no-existe.json").get("/api/salud").json()
    assert j["ok"] is False and j["datos"]["existe"] is False


def test_datos_danados_responde_503_en_espanol(make_client, tmp_path):
    p = tmp_path / "roto.json"; p.write_text("{a medio guardar", encoding="utf-8")
    r = make_client(datos=p).get("/api/finanzas/resumen")
    assert r.status_code == 503 and r.json()["codigo"] == "datos_invalidos" and "dañado" in r.json()["error"]


def test_finanzas_api(client):
    j = client.get("/api/finanzas/resumen", params={"desde": "2026-12-01", "hasta": "2026-12-31"}).json()
    assert j["ok"] and j["neto"] == 3900 and j["ganancia"] == -250 and "e" not in j
    assert "e" in client.get("/api/finanzas/resumen", params={"desde": "2026-12-01", "hasta": "2026-12-31", "movimientos": True}).json()


def test_fecha_invalida(client):
    r = client.get("/api/finanzas/resumen", params={"desde": "3/12/2026"})
    assert r.status_code == 422 and r.json()["codigo"] == "fecha_invalida"


def test_diagnostico(client):
    j = client.get("/api/diagnostico").json()
    tipos = {p["tipo"]: p for p in j["problemas"]}
    assert tipos["stock_negativo"]["cantidad"] == 1
    assert tipos["precio_menor_al_costo"]["ejemplos"] == ["Chicle"]
    assert tipos["codigo_barras_repetido"]["cantidad"] == 1
    assert tipos["caja_abierta_mas_de_24h"]["cantidad"] == 1
    assert j["cantidades"]["sales"] == 5 and "users" not in j["cantidades"]


def test_clave(make_client):
    c = make_client(token="una-clave-larga-de-prueba")
    assert c.get("/api/salud").status_code == 200                      # salud no pide clave
    r = c.get("/api/diagnostico")
    assert r.status_code == 401 and r.json()["codigo"] == "clave_requerida"
    assert c.get("/api/diagnostico", headers={"X-VendiX-Token": "una-clave-larga-de-prueba"}).status_code == 200
    assert c.get("/api/diagnostico", headers={"Authorization": "Bearer una-clave-larga-de-prueba"}).status_code == 200
    assert c.get("/api/diagnostico", headers={"X-VendiX-Token": "otra"}).status_code == 401


def test_red_sin_clave_no_arranca(tmp_path):
    try:
        Settings(datos=tmp_path / "x.json", host="0.0.0.0").validate()
        assert False, "tenía que fallar"
    except ConfigError as e:
        assert "VENDIX_API_TOKEN" in str(e)


def test_ruta_inexistente(client):
    r = client.get("/api/nada")
    assert r.status_code == 404 and r.json()["error"] == "No existe esa dirección de la API"


def _xlsx(filas):
    wb = Workbook(); ws = wb.active
    for f in filas:
        ws.append(f)
    b = io.BytesIO(); wb.save(b); return b.getvalue()


def test_planilla_xlsx(client):
    data = _xlsx([
        ["Código", "Descripción", "Código de barras", "Costo", "Precio de venta", "Stock", "IVA"],
        ["A1", "Yerba 1 kg", 7790001.0, 3100, 5200, 10, 21],
        ["A2", "", 7790099, 10, 20, 1, 21],                 # sin nombre
        ["A1", "Azúcar", 7790100, "abc", 1900, 5, 21],      # código repetido + costo inválido
        [None, None, None, None, None, None, None],         # fila vacía: se ignora
        ["A4", "Fideos", 7790101, 900, 800, -3, 15],        # avisos: costo > precio, stock negativo, IVA raro
    ])
    j = client.post("/api/planillas/productos/validar", files={"archivo": ("lista.xlsx", data)}).json()
    assert j["filas"] == 4 and j["filas_validas"] == 2 and j["listo_para_importar"] is False
    assert j["columnas"]["name"] == "Descripción" and j["columnas"]["price"] == "Precio de venta"
    errores = {(e["fila"], e["mensaje"]) for e in j["errores"]}
    assert (3, "Falta el nombre del producto") in errores
    assert (4, "«abc» no es un número") in errores
    assert any(f == 4 and "repetido" in m for f, m in errores)
    avisos = " ".join(a["mensaje"] for a in j["avisos"])
    assert "Ya existe en VendiX (Coca 500)" in avisos      # 7790001.0 de Excel = 7790001
    assert "mayor que el precio" in avisos and "Stock negativo" in avisos and "IVA 15%" in avisos


def test_planilla_csv_punto_y_coma(client):
    csv = "Nombre;Precio\nLeche;1.900,50\nPan;900\n".encode("cp1252")
    j = client.post("/api/planillas/productos/validar", files={"archivo": ("lista.csv", csv)}).json()
    assert j["listo_para_importar"] is True and j["filas_validas"] == 2


def test_planilla_errores(client, make_client):
    r = client.post("/api/planillas/productos/validar", files={"archivo": ("lista.pdf", b"%PDF")})
    assert r.status_code == 422 and "xlsx" in r.json()["error"]
    r = client.post("/api/planillas/productos/validar", files={"archivo": ("lista.csv", "Precio\n10\n".encode())})
    assert r.status_code == 422 and "nombre" in r.json()["error"]
    chico = make_client(max_planilla_mb=1)
    r = chico.post("/api/planillas/productos/validar", files={"archivo": ("g.csv", b"x" * (1024 * 1024 + 10))})
    assert r.status_code == 413
