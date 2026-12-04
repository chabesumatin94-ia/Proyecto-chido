"""Servidor del sistema de administración para tienda de cartas.

Usa solo la biblioteca estándar de Python: HTTP + SQLite + sesiones con
contraseñas hasheadas (PBKDF2). El frontend es HTML, CSS y JavaScript puro.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "data" / "tienda.db"
SCHEMA_PATH = ROOT / "db" / "schema.sql"
SESSION_HOURS = 12
PBKDF2_ITERATIONS = 210_000
MAX_BODY = 1_000_000
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def connect() -> sqlite3.Connection:
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS
    )
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, iterations, salt_hex, expected = stored.split("$")
        if algorithm != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            bytes.fromhex(salt_hex),
            int(iterations),
        )
        return hmac.compare_digest(digest.hex(), expected)
    except (ValueError, TypeError):
        return False


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def utc_now_sql() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with connect() as con:
        con.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        columns = {row["name"] for row in con.execute("PRAGMA table_info(products)")}
        if "categoria" not in columns:
            con.execute("ALTER TABLE products ADD COLUMN categoria TEXT")
        if "imagen" not in columns:
            con.execute("ALTER TABLE products ADD COLUMN imagen TEXT")
        manager = con.execute(
            "SELECT id FROM users WHERE rol = 'encargado' LIMIT 1"
        ).fetchone()
        if manager is None:
            email = os.environ.get("TIENDA_ADMIN_EMAIL", "encargado@tienda.local")
            password = os.environ.get("TIENDA_ADMIN_PASSWORD", "Admin12345")
            con.execute(
                "INSERT INTO users (nombre, email, password_hash, rol) "
                "VALUES (?, ?, ?, 'encargado')",
                ("Encargado", email, hash_password(password)),
            )
            print(f"Usuario encargado creado: {email} / {password}")


# Validación de entrada -----------------------------------------------------

def text_field(data: dict, key: str, max_len: int = 160, required: bool = True) -> str:
    value = data.get(key)
    if value is None:
        if required:
            raise ValueError(f"Falta el campo {key}.")
        return ""
    value = str(value).strip()
    if required and not value:
        raise ValueError(f"El campo {key} no puede estar vacío.")
    if len(value) > max_len:
        raise ValueError(f"El campo {key} es demasiado largo.")
    return value


def image_field(data: dict) -> str | None:
    """Ruta local dentro de assets/ o URL http(s) de la imagen del producto."""
    value = text_field(data, "imagen", 300, False)
    if not value:
        return None
    if value.startswith(("assets/", "http://", "https://")):
        return value
    raise ValueError("La imagen debe ser una ruta dentro de assets/ o una URL http(s).")


def int_field(data: dict, key: str, minimum: int = 0, maximum: int = 100000) -> int:
    value = data.get(key)
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ValueError(f"El campo {key} debe ser un número entero.")
    if number < minimum or number > maximum:
        raise ValueError(f"El campo {key} está fuera de rango.")
    return number


def float_field(data: dict, key: str, minimum: float = 0.0) -> float:
    value = data.get(key)
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"El campo {key} debe ser un número.")
    if number < minimum:
        raise ValueError(f"El campo {key} no puede ser negativo.")
    return round(number, 2)


def date_field(data: dict, key: str, required: bool = True) -> str:
    value = text_field(data, key, 10, required)
    if not value:
        return ""
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        raise ValueError(f"El campo {key} debe tener formato AAAA-MM-DD.")
    return value


class AppHandler(BaseHTTPRequestHandler):
    server_version = "TiendaCartas/1.0"

    # Helpers de respuesta --------------------------------------------------

    def _security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")

    def _json(self, status: int, payload: dict, cookie: str | None = None) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._security_headers()
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(body)

    def _error(self, status: int, message: str) -> None:
        self._json(status, {"error": message})

    def _handle(self, action) -> None:
        try:
            action()
        except ValueError as exc:
            self._error(400, str(exc))
        except sqlite3.IntegrityError:
            self._error(409, "El registro ya existe o viola una restricción.")
        except sqlite3.Error as exc:
            print(f"Error SQLite: {exc}")
            self._error(500, "Error de base de datos.")
        except Exception as exc:
            print(f"Error inesperado: {exc}")
            self._error(500, "Error interno del servidor.")

    def _body(self) -> dict:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY:
            raise ValueError("Cuerpo de petición inválido o demasiado grande.")
        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ValueError("El cuerpo debe ser JSON válido.")
        if not isinstance(data, dict):
            raise ValueError("El cuerpo debe ser un objeto JSON.")
        return data

    def _origin_ok(self) -> bool:
        origin = self.headers.get("Origin")
        if not origin:
            return True
        return urlparse(origin).netloc == self.headers.get("Host", "")

    def _check_origin(self) -> bool:
        if self._origin_ok():
            return True
        self._error(403, "Origen no permitido.")
        return False

    # Sesiones --------------------------------------------------------------

    def _token(self) -> str | None:
        cookie = SimpleCookie()
        cookie.load(self.headers.get("Cookie", ""))
        morsel = cookie.get("session")
        return morsel.value if morsel else None

    def _user(self) -> dict | None:
        token = self._token()
        if not token:
            return None
        with connect() as con:
            row = con.execute(
                "SELECT u.id, u.nombre, u.email, u.rol "
                "FROM sessions s JOIN users u ON u.id = s.user_id "
                "WHERE s.token_hash = ? AND s.expires_at > datetime('now')",
                (token_hash(token),),
            ).fetchone()
        return dict(row) if row else None

    def _require(self, *roles: str) -> dict | None:
        user = self._user()
        if user is None:
            self._error(401, "Inicia sesión para continuar.")
            return None
        if roles and user["rol"] not in roles:
            self._error(403, "No tienes permiso para realizar esta acción.")
            return None
        return user

    def _session_cookie(self, token: str) -> str:
        cookie = (
            f"session={token}; Path=/; HttpOnly; SameSite=Lax; "
            f"Max-Age={SESSION_HOURS * 3600}"
        )
        if self.headers.get("X-Forwarded-Proto") == "https":
            cookie += "; Secure"
        return cookie

    def _log(self, user_id: int, action: str, detail: str = "") -> None:
        with connect() as con:
            con.execute(
                "INSERT INTO activity (usuario_id, accion, detalle) VALUES (?, ?, ?)",
                (user_id, action, detail),
            )

    # Archivos estáticos ----------------------------------------------------

    def _serve_static(self, path: str) -> None:
        relative = path.lstrip("/") or "index.html"
        target = (ROOT / relative).resolve()
        try:
            parts = target.relative_to(ROOT).parts
        except ValueError:
            self._error(404, "No encontrado.")
            return
        # Lista blanca: solo se publican los archivos de la interfaz. El código,
        # la base de datos, las pruebas y la documentación de trabajo quedan fuera.
        public_dirs = {"css", "js", "docs", "assets"}
        public_root_files = {"index.html"}
        is_public = (parts and parts[0] in public_dirs) or (
            len(parts) == 1 and parts[0] in public_root_files
        )
        if not is_public:
            self._error(404, "No encontrado.")
            return
        if not target.is_file():
            self._error(404, "No encontrado.")
            return

        mime = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if target.suffix == ".js":
            mime = "text/javascript; charset=utf-8"
        elif target.suffix == ".css":
            mime = "text/css; charset=utf-8"
        elif target.suffix == ".html":
            mime = "text/html; charset=utf-8"

        body = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        # Sin ETag: obliga al navegador a revalidar los archivos locales.
        self.send_header("Cache-Control", "no-cache")
        self._security_headers()
        self.end_headers()
        self.wfile.write(body)

    # Enrutado --------------------------------------------------------------

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        self.query = parse_qs(parsed.query)
        routes = {
            "/api/auth/me": self.auth_me,
            "/api/products": self.products_list,
            "/api/sales": self.sales_list,
            "/api/reservations": self.reservations_list,
            "/api/presales": self.presales_list,
            "/api/events": self.events_list,
            "/api/reports/weekly": self.report_weekly,
            "/api/activity": self.activity_list,
        }
        if path in routes:
            self._handle(routes[path])
        elif path.startswith("/api/"):
            self._error(404, "Ruta no encontrada.")
        else:
            self._handle(lambda: self._serve_static(path))

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        routes = {
            "/api/auth/register": self.auth_register,
            "/api/auth/login": self.auth_login,
            "/api/auth/logout": self.auth_logout,
            "/api/products": self.product_create,
            "/api/sales": self.sale_create,
            "/api/reservations": self.reservation_create,
            "/api/presales": self.presale_create,
            "/api/events": self.event_create,
        }
        if path not in routes:
            self._error(404, "Ruta no encontrada.")
        elif self._check_origin():
            self._handle(routes[path])

    def do_PATCH(self) -> None:
        path = urlparse(self.path).path
        match = re.fullmatch(r"/api/(products|reservations|presales)/(\d+)", path)
        if not match:
            self._error(404, "Ruta no encontrada.")
        elif not self._check_origin():
            return
        elif match.group(1) == "products":
            self._handle(lambda: self.product_update(int(match.group(2))))
        elif match.group(1) == "reservations":
            self._handle(lambda: self.reservation_update(int(match.group(2))))
        else:
            self._handle(lambda: self.presale_update(int(match.group(2))))

    def do_DELETE(self) -> None:
        self._error(405, "Método no permitido.")

    # Autenticación ---------------------------------------------------------

    def auth_me(self) -> None:
        user = self._user()
        if not user:
            self._error(401, "Sin sesión activa.")
            return
        self._json(200, {"user": user})

    def auth_register(self) -> None:
        data = self._body()
        nombre = text_field(data, "nombre")
        email = text_field(data, "email", 200).lower()
        password = text_field(data, "password", 200)
        if not EMAIL_RE.match(email):
            raise ValueError("Escribe un correo válido.")
        if len(password) < 8:
            raise ValueError("La contraseña debe tener al menos 8 caracteres.")
        with connect() as con:
            cur = con.execute(
                "INSERT INTO users (nombre, email, password_hash, rol) "
                "VALUES (?, ?, ?, 'cliente')",
                (nombre, email, hash_password(password)),
            )
            user_id = cur.lastrowid
        self._log(user_id, "registro", "Creación de perfil de cliente")
        self._login_session(user_id, email, "cliente", nombre, 201)

    def auth_login(self) -> None:
        data = self._body()
        email = text_field(data, "email", 200).lower()
        password = text_field(data, "password", 200)
        with connect() as con:
            row = con.execute(
                "SELECT id, nombre, email, rol, password_hash FROM users WHERE email = ?",
                (email,),
            ).fetchone()
        if row is None or not verify_password(password, row["password_hash"]):
            self._error(401, "Correo o contraseña incorrectos.")
            return
        self._log(row["id"], "login", "Inicio de sesión")
        self._login_session(row["id"], row["email"], row["rol"], row["nombre"], 200)

    def _login_session(
        self, user_id: int, email: str, role: str, nombre: str, status: int
    ) -> None:
        token = secrets.token_urlsafe(32)
        expires = (
            datetime.now(timezone.utc) + timedelta(hours=SESSION_HOURS)
        ).strftime("%Y-%m-%d %H:%M:%S")
        with connect() as con:
            con.execute(
                "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                (token_hash(token), user_id, expires),
            )
        self._json(
            status,
            {"user": {"id": user_id, "nombre": nombre, "email": email, "rol": role}},
            cookie=self._session_cookie(token),
        )

    def auth_logout(self) -> None:
        token = self._token()
        if token:
            with connect() as con:
                con.execute(
                    "DELETE FROM sessions WHERE token_hash = ?", (token_hash(token),)
                )
        self._json(
            200,
            {"ok": True},
            cookie="session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
        )

    # Productos -------------------------------------------------------------

    def products_list(self) -> None:
        if not self._user():
            self._error(401, "Inicia sesión para continuar.")
            return
        tipo = self.query.get("tipo", [""])[0]
        search = self.query.get("q", [""])[0].strip()
        if tipo not in {"", "cerrado", "suelta", "otro"}:
            tipo = ""
        sql = "SELECT * FROM products WHERE 1 = 1"
        params: list = []
        if tipo:
            sql += " AND tipo = ?"
            params.append(tipo)
        if search:
            sql += " AND (nombre LIKE ? OR set_name LIKE ? OR tipo_juego LIKE ?)"
            params.extend([f"%{search}%"] * 3)
        sql += " ORDER BY id DESC"
        with connect() as con:
            rows = con.execute(sql, params).fetchall()
        self._json(200, {"productos": [dict(row) for row in rows]})

    def product_create(self) -> None:
        user = self._require("encargado")
        if not user:
            return
        data = self._body()
        tipo = text_field(data, "tipo").lower()
        if tipo not in {"cerrado", "suelta", "otro"}:
            raise ValueError("Tipo de producto no válido.")
        nombre = text_field(data, "nombre")
        precio_venta = float_field(data, "precio_venta")
        cantidad = int_field(data, "cantidad", 0, 100000)
        categoria = text_field(data, "tipo_producto", 80, False)
        tipo_juego = text_field(data, "tipo_juego", required=False)
        set_name = text_field(data, "set_name", required=False)
        rareza = text_field(data, "rareza", 40, False)
        condicion = text_field(data, "condicion", 40, False)
        imagen = image_field(data)
        precio_preventa = float_field(data, "precio_preventa") if data.get("precio_preventa") not in (None, "") else None
        if tipo == "cerrado" and not tipo_juego:
            raise ValueError("El producto cerrado necesita tipo de juego.")
        if tipo == "suelta" and (not tipo_juego or not rareza or not condicion):
            raise ValueError("La carta suelta necesita juego, rareza y condición.")
        if tipo == "otro" and not categoria:
            raise ValueError("Indica el tipo de producto (figura, tapete, dados...).")
        with connect() as con:
            cur = con.execute(
                "INSERT INTO products (tipo, nombre, categoria, tipo_juego, set_name, "
                "rareza, condicion, precio_preventa, precio_venta, cantidad, imagen) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    tipo,
                    nombre,
                    categoria or None,
                    tipo_juego or None,
                    set_name or None,
                    rareza or None,
                    condicion or None,
                    precio_preventa,
                    precio_venta,
                    cantidad,
                    imagen,
                ),
            )
        self._json(201, {"id": cur.lastrowid, "mensaje": "Producto registrado."})

    def product_update(self, product_id: int) -> None:
        if not self._require("encargado"):
            return
        data = self._body()
        updates: list[str] = []
        params: list = []
        for key, column, cast in (
            ("cantidad", "cantidad", lambda v: int_field(data, key, 0, 100000)),
            ("precio_venta", "precio_venta", lambda v: float_field(data, key)),
            ("precio_preventa", "precio_preventa", lambda v: float_field(data, key)),
            ("imagen", "imagen", lambda v: image_field(data)),
        ):
            if key in data:
                updates.append(f"{column} = ?")
                params.append(cast(data[key]))
        if not updates:
            raise ValueError("No hay campos para actualizar.")
        params.append(product_id)
        with connect() as con:
            cur = con.execute(
                f"UPDATE products SET {', '.join(updates)} WHERE id = ?", params
            )
            if cur.rowcount == 0:
                self._error(404, "Producto no encontrado.")
                return
        self._json(200, {"mensaje": "Producto actualizado."})

    # Ventas ----------------------------------------------------------------

    def sale_create(self) -> None:
        user = self._require("encargado")
        if not user:
            return
        data = self._body()
        product_id = int_field(data, "producto_id", 1)
        cantidad = int_field(data, "cantidad", 1, 100000)
        with connect() as con:
            product = con.execute(
                "SELECT id, nombre, precio_venta, cantidad FROM products WHERE id = ?",
                (product_id,),
            ).fetchone()
            if product is None:
                self._error(404, "Producto no encontrado.")
                return
            if product["cantidad"] < cantidad:
                self._error(400, "No hay existencias suficientes.")
                return
            precio = (
                float_field(data, "precio_unit")
                if "precio_unit" in data
                else product["precio_venta"]
            )
            total = round(precio * cantidad, 2)
            con.execute(
                "UPDATE products SET cantidad = cantidad - ? WHERE id = ?",
                (cantidad, product_id),
            )
            cur = con.execute(
                "INSERT INTO sales (producto_id, usuario_id, cantidad, precio_unit, total) "
                "VALUES (?, ?, ?, ?, ?)",
                (product_id, user["id"], cantidad, precio, total),
            )
        self._json(201, {"id": cur.lastrowid, "total": total, "mensaje": "Venta registrada."})

    def sales_list(self) -> None:
        if not self._require("encargado"):
            return
        with connect() as con:
            rows = con.execute(
                "SELECT s.id, s.cantidad, s.precio_unit, s.total, s.fecha, "
                "p.nombre AS producto, u.nombre AS encargado "
                "FROM sales s JOIN products p ON p.id = s.producto_id "
                "JOIN users u ON u.id = s.usuario_id "
                "ORDER BY s.id DESC LIMIT 50"
            ).fetchall()
        self._json(200, {"ventas": [dict(row) for row in rows]})

    # Apartados -------------------------------------------------------------

    def reservation_create(self) -> None:
        user = self._require("cliente")
        if not user:
            return
        data = self._body()
        product_id = int_field(data, "producto_id", 1)
        cantidad = int_field(data, "cantidad", 1, 100000)
        pago = float_field(data, "pago_adelantado")
        entrega = date_field(data, "fecha_entrega", False)
        with connect() as con:
            product = con.execute(
                "SELECT id, nombre, precio_venta, cantidad FROM products WHERE id = ?",
                (product_id,),
            ).fetchone()
            if product is None:
                self._error(404, "Producto no encontrado.")
                return
            if product["cantidad"] < cantidad:
                self._error(400, "No hay existencias suficientes para apartar.")
                return
            con.execute(
                "UPDATE products SET cantidad = cantidad - ? WHERE id = ?",
                (cantidad, product_id),
            )
            cur = con.execute(
                "INSERT INTO reservations (producto_id, usuario_id, cantidad, "
                "pago_adelantado, fecha_entrega) VALUES (?, ?, ?, ?, ?)",
                (product_id, user["id"], cantidad, pago, entrega or None),
            )
            con.execute(
                "INSERT INTO activity (usuario_id, accion, detalle) VALUES (?, ?, ?)",
                (
                    user["id"],
                    "apartado",
                    f"{cantidad} x {product['nombre']} por ${pago:.2f}",
                ),
            )
        self._json(201, {"id": cur.lastrowid, "mensaje": "Producto apartado."})

    def reservations_list(self) -> None:
        user = self._user()
        if not user:
            self._error(401, "Inicia sesión para continuar.")
            return
        if user["rol"] == "encargado":
            sql = (
                "SELECT r.*, p.nombre AS producto, u.nombre AS cliente "
                "FROM reservations r JOIN products p ON p.id = r.producto_id "
                "JOIN users u ON u.id = r.usuario_id ORDER BY r.id DESC"
            )
            params: tuple = ()
        else:
            sql = (
                "SELECT r.*, p.nombre AS producto FROM reservations r "
                "JOIN products p ON p.id = r.producto_id "
                "WHERE r.usuario_id = ? ORDER BY r.id DESC"
            )
            params = (user["id"],)
        with connect() as con:
            rows = con.execute(sql, params).fetchall()
        self._json(200, {"apartados": [dict(row) for row in rows]})

    def reservation_update(self, reservation_id: int) -> None:
        if not self._require("encargado"):
            return
        data = self._body()
        estado = text_field(data, "estado").lower()
        if estado not in {"confirmado", "cancelado", "pendiente"}:
            raise ValueError("Estado no válido.")
        with connect() as con:
            row = con.execute(
                "SELECT id, producto_id, cantidad, estado FROM reservations WHERE id = ?",
                (reservation_id,),
            ).fetchone()
            if row is None:
                self._error(404, "Apartado no encontrado.")
                return
            if estado == "cancelado" and row["estado"] != "cancelado":
                con.execute(
                    "UPDATE products SET cantidad = cantidad + ? WHERE id = ?",
                    (row["cantidad"], row["producto_id"]),
                )
            if estado == "pendiente" and row["estado"] == "cancelado":
                self._error(400, "Un apartado cancelado no se puede reactivar.")
                return
            con.execute(
                "UPDATE reservations SET estado = ? WHERE id = ?",
                (estado, reservation_id),
            )
        self._json(200, {"mensaje": "Apartado actualizado."})

    # Preventas -------------------------------------------------------------

    def presales_list(self) -> None:
        if not self._user():
            self._error(401, "Inicia sesión para continuar.")
            return
        with connect() as con:
            rows = con.execute("SELECT * FROM presales ORDER BY fecha_llegada").fetchall()
        self._json(200, {"preventas": [dict(row) for row in rows]})

    def presale_create(self) -> None:
        if not self._require("encargado"):
            return
        data = self._body()
        nombre = text_field(data, "nombre")
        fecha = date_field(data, "fecha_llegada")
        precio = float_field(data, "precio_preventa")
        tipo_juego = text_field(data, "tipo_juego", required=False)
        set_name = text_field(data, "set_name", required=False)
        with connect() as con:
            cur = con.execute(
                "INSERT INTO presales (nombre, tipo_juego, set_name, fecha_llegada, precio_preventa) "
                "VALUES (?, ?, ?, ?, ?)",
                (nombre, tipo_juego or None, set_name or None, fecha, precio),
            )
        self._json(201, {"id": cur.lastrowid, "mensaje": "Preventa registrada."})

    def presale_update(self, presale_id: int) -> None:
        if not self._require("encargado"):
            return
        data = self._body()
        estado = text_field(data, "estado").lower()
        if estado not in {"abierta", "cerrada"}:
            raise ValueError("Estado no válido.")
        with connect() as con:
            cur = con.execute(
                "UPDATE presales SET estado = ? WHERE id = ?", (estado, presale_id)
            )
            if cur.rowcount == 0:
                self._error(404, "Preventa no encontrada.")
                return
        self._json(200, {"mensaje": "Preventa actualizada."})

    # Eventos ---------------------------------------------------------------

    def events_list(self) -> None:
        if not self._user():
            self._error(401, "Inicia sesión para continuar.")
            return
        with connect() as con:
            rows = con.execute("SELECT * FROM events ORDER BY fecha").fetchall()
        self._json(200, {"eventos": [dict(row) for row in rows]})

    def event_create(self) -> None:
        user = self._require("encargado")
        if not user:
            return
        data = self._body()
        nombre = text_field(data, "nombre")
        fecha = date_field(data, "fecha")
        lugar = text_field(data, "lugar", required=False)
        descripcion = text_field(data, "descripcion", 400, False)
        with connect() as con:
            cur = con.execute(
                "INSERT INTO events (nombre, fecha, lugar, descripcion) VALUES (?, ?, ?, ?)",
                (nombre, fecha, lugar or None, descripcion or None),
            )
        self._json(201, {"id": cur.lastrowid, "mensaje": "Evento organizado."})

    # Reportes y actividad --------------------------------------------------

    def report_weekly(self) -> None:
        if not self._require("encargado"):
            return
        with connect() as con:
            days = con.execute(
                "SELECT date(fecha) AS dia, COUNT(*) AS ventas, "
                "ROUND(SUM(total), 2) AS total "
                "FROM sales WHERE fecha >= datetime('now', '-7 days') "
                "GROUP BY dia ORDER BY dia"
            ).fetchall()
            summary = con.execute(
                "SELECT COUNT(*) AS ventas, ROUND(COALESCE(SUM(total), 0), 2) AS total "
                "FROM sales WHERE fecha >= datetime('now', '-7 days')"
            ).fetchone()
            top = con.execute(
                "SELECT p.nombre, SUM(s.cantidad) AS unidades, "
                "ROUND(SUM(s.total), 2) AS total "
                "FROM sales s JOIN products p ON p.id = s.producto_id "
                "GROUP BY p.id ORDER BY total DESC LIMIT 5"
            ).fetchall()
        self._json(
            200,
            {
                "dias": [dict(row) for row in days],
                "resumen": dict(summary),
                "top_productos": [dict(row) for row in top],
            },
        )

    def activity_list(self) -> None:
        if not self._require("encargado"):
            return
        with connect() as con:
            rows = con.execute(
                "SELECT a.id, a.accion, a.detalle, a.fecha, u.nombre AS cliente "
                "FROM activity a JOIN users u ON u.id = a.usuario_id "
                "ORDER BY a.id DESC LIMIT 100"
            ).fetchall()
        self._json(200, {"actividad": [dict(row) for row in rows]})


def main() -> None:
    init_db()
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer((host, port), AppHandler)
    display = "localhost" if host in {"0.0.0.0", "::"} else host
    print(f"Sistema disponible en http://{display}:{port}")
    print("Detener con Ctrl+C")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
