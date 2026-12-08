"""API de VendiX (FastAPI).

Rutas:
  GET  /api/salud                       estado del servicio y del archivo de datos (sin clave)
  GET  /api/diagnostico                 conteos y problemas de datos que conviene revisar
  GET  /api/finanzas/resumen            mismo resultado que la pantalla Finanzas
  POST /api/planillas/productos/validar revisa una planilla .xlsx/.csv antes de importarla

Todas las respuestas de error tienen la forma {"ok": false, "codigo": "...", "error": "mensaje en español"}.
"""
from __future__ import annotations

import hmac
import platform
from datetime import date, datetime, timedelta
from typing import Any

from fastapi import Depends, FastAPI, File, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import __version__
from .config import Settings, load_settings
from .datos import COLLECTIONS, DatosError, DatosStore
from .finanzas import local_day, n, report
from .planillas import PlanillaError, validar_productos


class ApiError(Exception):
    def __init__(self, status: int, codigo: str, mensaje: str):
        super().__init__(mensaje)
        self.status, self.codigo, self.mensaje = status, codigo, mensaje


def _err(status: int, codigo: str, mensaje: str, **extra: Any) -> JSONResponse:
    return JSONResponse({"ok": False, "codigo": codigo, "error": mensaje, **extra}, status_code=status)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    store = DatosStore(settings.datos)
    app = FastAPI(title="VendiX API", version=__version__, docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")
    app.state.settings, app.state.store = settings, store

    app.add_middleware(
        CORSMiddleware, allow_origins=list(settings.cors), allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "X-VendiX-Token", "Content-Type"],
    )

    # ---------- errores ----------
    @app.exception_handler(ApiError)
    async def _api_error(_: Request, e: ApiError):
        return _err(e.status, e.codigo, e.mensaje)

    @app.exception_handler(DatosError)
    async def _datos_error(_: Request, e: DatosError):
        return _err(503, e.codigo, str(e))

    @app.exception_handler(PlanillaError)
    async def _planilla_error(_: Request, e: PlanillaError):
        return _err(422, "planilla_invalida", str(e))

    @app.exception_handler(RequestValidationError)
    async def _validacion(_: Request, e: RequestValidationError):
        campos = [".".join(str(p) for p in x.get("loc", ())[1:]) or "pedido" for x in e.errors()]
        return _err(422, "parametros_invalidos", "Revisá estos datos del pedido: " + ", ".join(sorted(set(campos))))

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, e: HTTPException):
        mensajes = {404: "No existe esa dirección de la API", 405: "Método no permitido en esta dirección"}
        return _err(e.status_code, "http_" + str(e.status_code), mensajes.get(e.status_code, str(e.detail)))

    @app.exception_handler(Exception)
    async def _inesperado(_: Request, e: Exception):
        return _err(500, "error_interno", f"Error inesperado en el servicio: {type(e).__name__}")

    # ---------- seguridad ----------
    def requiere_clave(request: Request) -> None:
        if not settings.token:
            return
        dada = request.headers.get("x-vendix-token", "")
        auth = request.headers.get("authorization", "")
        if not dada and auth.lower().startswith("bearer "):
            dada = auth[7:].strip()
        if not dada or not hmac.compare_digest(dada, settings.token):
            raise ApiError(401, "clave_requerida", "Falta la clave de la API o es incorrecta (encabezado X-VendiX-Token)")

    def rango(desde: str | None, hasta: str | None) -> tuple[str, str]:
        hoy = date.today()
        try:
            d = date.fromisoformat(desde) if desde else hoy.replace(day=1)
            h = date.fromisoformat(hasta) if hasta else hoy
        except ValueError:
            raise ApiError(422, "fecha_invalida", "Las fechas van como AAAA-MM-DD, por ejemplo 2026-12-01")
        if d > h:
            d, h = h, d
        if (h - d).days > 3660:
            raise ApiError(422, "rango_muy_largo", "El período no puede superar los 10 años")
        return d.isoformat(), h.isoformat()

    # ---------- rutas ----------
    @app.get("/api/salud")
    def salud() -> dict[str, Any]:
        """Sirve para saber si el servicio anda (no pide clave ni muestra datos del negocio)."""
        info = store.info()
        datos_ok, problema, rev = False, None, None
        if info["existe"]:
            try:
                snap = store.snapshot()
                datos_ok, rev = True, snap.rev
            except DatosError as e:
                problema = str(e)
        else:
            problema = "No existe el archivo de datos"
        version_file = settings.app_dir / "version.txt"
        return {
            "ok": datos_ok, "servicio": "vendix-api", "version_api": __version__,
            "version_vendix": version_file.read_text(encoding="utf-8").strip() if version_file.exists() else None,
            "python": platform.python_version(),
            "datos": {"existe": info["existe"], "legible": datos_ok, "rev": rev, "tamano_bytes": info.get("tamano_bytes"),
                      "modificado": datetime.fromtimestamp(info["modificado"]).isoformat(timespec="seconds") if info.get("modificado") else None,
                      "problema": problema},
            "clave_requerida": bool(settings.token),
        }

    @app.get("/api/diagnostico", dependencies=[Depends(requiere_clave)])
    def diagnostico() -> dict[str, Any]:
        snap = store.snapshot()
        tz = settings.tz
        prods = snap.all("products")
        ventas = [s for s in snap.all("sales") if s.get("status") != "cancelled"]
        ultima = max((s.get("date") or "" for s in ventas), default="") or None
        problemas: list[dict[str, Any]] = []

        def add(tipo: str, cantidad: int, detalle: str, ejemplos: list[str]) -> None:
            if cantidad:
                problemas.append({"tipo": tipo, "cantidad": cantidad, "detalle": detalle, "ejemplos": ejemplos[:5]})

        activos = [p for p in prods if p.get("active") is not False]
        sin_precio = [p for p in activos if n(p.get("price")) <= 0 and not p.get("recipe")]
        add("productos_sin_precio", len(sin_precio), "Productos activos con precio de venta 0", [str(p.get("name")) for p in sin_precio])
        neg = [p for p in activos if n(p.get("stock")) < 0]
        add("stock_negativo", len(neg), "Productos con stock negativo (se vendió más de lo cargado)", [f"{p.get('name')} ({n(p.get('stock')):g})" for p in neg])
        bajo_costo = [p for p in activos if n(p.get("cost")) > 0 and n(p.get("price")) > 0 and n(p.get("cost")) > n(p.get("price"))]
        add("precio_menor_al_costo", len(bajo_costo), "Se venden por debajo del costo", [str(p.get("name")) for p in bajo_costo])
        bcs: dict[str, list[str]] = {}
        for p in prods:
            bc = str(p.get("barcode") or "").strip()
            if bc:
                bcs.setdefault(bc, []).append(str(p.get("name")))
        rep = {k: v for k, v in bcs.items() if len(v) > 1}
        add("codigo_barras_repetido", len(rep), "Códigos de barras usados por más de un producto", [f"{k}: {', '.join(v)}" for k, v in rep.items()])
        vacias = [s for s in ventas if not s.get("items")]
        add("ventas_sin_productos", len(vacias), "Ventas guardadas sin ningún producto", [str(s.get("number")) for s in vacias])
        ahora = datetime.now().astimezone()
        viejas = []
        for c in snap.all("cashSessions"):
            if c.get("status") != "open" or not c.get("openedAt"):
                continue
            try:
                abierta = datetime.fromisoformat(str(c["openedAt"]).replace("Z", "+00:00"))
            except ValueError:
                continue
            if abierta.tzinfo and ahora - abierta > timedelta(hours=24):
                viejas.append(f"{c.get('number')} de {c.get('userName')}")
        add("caja_abierta_mas_de_24h", len(viejas), "Cajas abiertas hace más de un día (¿se olvidó el cierre?)", viejas)

        return {
            "ok": True, "rev": snap.rev, "actualizado": snap.updated_at,
            "cantidades": {k: len(snap.all(k)) for k in COLLECTIONS if k not in ("users", "logs")},
            "usuarios": len(snap.all("users")),
            "ultima_venta": ultima, "ultima_venta_dia": local_day(ultima, tz) if ultima else None,
            "problemas": problemas,
        }

    @app.get("/api/finanzas/resumen", dependencies=[Depends(requiere_clave)])
    def finanzas_resumen(
        desde: str | None = Query(None, description="AAAA-MM-DD (por defecto, el 1° del mes)"),
        hasta: str | None = Query(None, description="AAAA-MM-DD (por defecto, hoy)"),
        movimientos: bool = Query(False, description="Incluir cada movimiento del período"),
    ) -> dict[str, Any]:
        d, h = rango(desde, hasta)
        snap = store.snapshot()
        return {"ok": True, "rev": snap.rev, **report(snap.state, d, h, settings.tz, incluir_movimientos=movimientos)}

    @app.post("/api/planillas/productos/validar", dependencies=[Depends(requiere_clave)])
    async def validar_planilla(archivo: UploadFile = File(...)) -> dict[str, Any]:
        limite = settings.max_planilla_mb * 1024 * 1024
        contenido = await archivo.read(limite + 1)
        if len(contenido) > limite:
            raise ApiError(413, "planilla_muy_grande", f"La planilla supera los {settings.max_planilla_mb} MB")
        if not contenido:
            raise ApiError(422, "planilla_vacia", "El archivo está vacío")
        existentes: list[dict[str, Any]] = []
        try:
            existentes = store.snapshot().all("products")
        except DatosError:
            pass   # se puede validar igual, sin comparar con los productos cargados
        return {"ok": True, **validar_productos(archivo.filename or "planilla", contenido, existentes)}

    return app
