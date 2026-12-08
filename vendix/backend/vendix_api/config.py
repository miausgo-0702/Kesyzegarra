"""Configuración por variables de entorno (o archivo .env junto a backend/)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}


class ConfigError(ValueError):
    """Configuración inválida: se explica en español qué corregir."""


@dataclass(frozen=True)
class Settings:
    datos: Path
    host: str = "127.0.0.1"
    port: int = 8765
    token: str = ""
    tz_name: str = ""
    cors: tuple[str, ...] = ("http://localhost:8099", "http://127.0.0.1:8099")
    max_planilla_mb: int = 10
    app_dir: Path = field(default_factory=lambda: BACKEND_DIR.parent / "app")

    @property
    def tz(self):
        """Zona horaria del negocio; None = la de la PC."""
        return ZoneInfo(self.tz_name) if self.tz_name else None

    def validate(self) -> "Settings":
        if not (0 < self.port < 65536):
            raise ConfigError(f"VENDIX_API_PORT inválido: {self.port}")
        if self.host not in LOCAL_HOSTS and len(self.token) < 16:
            raise ConfigError(
                "Para escuchar en la red (VENDIX_API_HOST distinto de 127.0.0.1) hace falta "
                "VENDIX_API_TOKEN con al menos 16 caracteres."
            )
        if self.tz_name:
            try:
                ZoneInfo(self.tz_name)
            except (ZoneInfoNotFoundError, ValueError) as e:
                raise ConfigError(f"VENDIX_TZ desconocida: {self.tz_name}") from e
        if self.max_planilla_mb <= 0:
            raise ConfigError("VENDIX_MAX_PLANILLA_MB tiene que ser mayor que 0")
        return self


def _int(name: str, default: int) -> int:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        return int(raw)
    except ValueError as e:
        raise ConfigError(f"{name} tiene que ser un número: {raw!r}") from e


def load_settings(env_file: Path | None = None) -> Settings:
    """Lee la configuración. Las variables ya definidas en el sistema tienen prioridad sobre el .env."""
    load_dotenv(env_file or BACKEND_DIR / ".env", override=False)
    datos = Path(os.environ.get("VENDIX_DATOS") or BACKEND_DIR.parent / "app" / "datos" / "kiosco-compartido.json")
    if not datos.is_absolute():
        datos = (BACKEND_DIR / datos).resolve()
    cors = tuple(o.strip() for o in os.environ.get("VENDIX_CORS", "http://localhost:8099,http://127.0.0.1:8099").split(",") if o.strip())
    return Settings(
        datos=datos,
        host=os.environ.get("VENDIX_API_HOST", "127.0.0.1").strip() or "127.0.0.1",
        port=_int("VENDIX_API_PORT", 8765),
        token=os.environ.get("VENDIX_API_TOKEN", "").strip(),
        tz_name=os.environ.get("VENDIX_TZ", "").strip(),
        cors=cors,
        max_planilla_mb=_int("VENDIX_MAX_PLANILLA_MB", 10),
    ).validate()
