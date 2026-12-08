"""Arranque: python -m vendix_api   (desde la carpeta backend, con el entorno virtual activado)."""
from __future__ import annotations

import sys

import uvicorn

from .config import ConfigError, load_settings
from .main import create_app


def main() -> int:
    try:
        settings = load_settings()
    except ConfigError as e:
        print(f"Configuración inválida: {e}", file=sys.stderr)
        return 2
    if not settings.datos.exists():
        print(f"Aviso: todavía no existe el archivo de datos {settings.datos} (revisá VENDIX_DATOS en .env)", file=sys.stderr)
    print(f"VendiX API en http://{settings.host}:{settings.port}  ·  salud: /api/salud  ·  documentación: /api/docs")
    uvicorn.run(create_app(settings), host=settings.host, port=settings.port, log_level="info")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
