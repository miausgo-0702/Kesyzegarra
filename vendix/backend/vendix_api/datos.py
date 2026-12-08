"""Lectura (solo lectura) del archivo de datos de VendiX.

serve.ps1 guarda escribiendo un archivo temporal y reemplazando kiosco-compartido.json.
En Windows ese reemplazo puede coincidir con una lectura: se reintenta unas veces.
Se guarda en memoria el último estado leído y solo se vuelve a leer si el archivo cambió.
"""
from __future__ import annotations

import json
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

COLLECTIONS = (
    "products", "categories", "suppliers", "customers", "purchases", "sales", "remitos",
    "movements", "users", "logs", "priceHistory", "cashSessions", "expenses",
)


class DatosError(Exception):
    """No se pudieron leer los datos. `codigo` sirve para la respuesta de la API."""

    def __init__(self, mensaje: str, codigo: str):
        super().__init__(mensaje)
        self.codigo = codigo


@dataclass(frozen=True)
class Snapshot:
    state: dict[str, Any]
    rev: int
    updated_at: str | None
    mtime: float
    size: int

    def all(self, coll: str) -> list[dict[str, Any]]:
        v = self.state.get(coll)
        return v if isinstance(v, list) else []


class DatosStore:
    def __init__(self, path: Path, reintentos: int = 4, espera: float = 0.15):
        self.path = Path(path)
        self.reintentos = reintentos
        self.espera = espera
        self._lock = threading.Lock()
        self._cache: Snapshot | None = None

    def info(self) -> dict[str, Any]:
        """Estado del archivo, sin interpretar su contenido (para /api/salud)."""
        p = self.path
        if not p.exists():
            return {"ruta": str(p), "existe": False}
        st = p.stat()
        return {"ruta": str(p), "existe": True, "tamano_bytes": st.st_size, "modificado": st.st_mtime}

    def snapshot(self) -> Snapshot:
        try:
            st = self.path.stat()
        except FileNotFoundError as e:
            raise DatosError(f"No existe el archivo de datos: {self.path}", "datos_no_encontrados") from e
        with self._lock:
            c = self._cache
            if c and c.mtime == st.st_mtime and c.size == st.st_size:
                return c
            ultimo: Exception | None = None
            for i in range(self.reintentos):
                try:
                    raw = self.path.read_bytes()
                    doc = json.loads(raw.decode("utf-8-sig"))
                    break
                except (PermissionError, json.JSONDecodeError, UnicodeDecodeError, FileNotFoundError) as e:
                    ultimo = e
                    time.sleep(self.espera * (i + 1))
            else:
                if isinstance(ultimo, (json.JSONDecodeError, UnicodeDecodeError)):
                    raise DatosError(f"El archivo de datos está dañado o a medio guardar: {ultimo}", "datos_invalidos") from ultimo
                raise DatosError(f"No se pudo leer el archivo de datos: {ultimo}", "datos_ilegibles") from ultimo
            if not isinstance(doc, dict):
                raise DatosError("El archivo de datos no tiene el formato de VendiX", "datos_invalidos")
            # serve.ps1 guarda {rev, updatedAt, state}; un respaldo exportado puede ser el state directo
            state = doc.get("state") if isinstance(doc.get("state"), dict) else doc
            for k in COLLECTIONS:
                if not isinstance(state.get(k), list):
                    state[k] = []
            try:
                rev = int(doc.get("rev") or 0)
            except (TypeError, ValueError):
                rev = 0
            self._cache = Snapshot(state=state, rev=rev, updated_at=doc.get("updatedAt"), mtime=st.st_mtime, size=st.st_size)
            return self._cache
