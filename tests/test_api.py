"""Prueba de extremo a extremo de la API. Solo usa la biblioteca estándar.

Ejecutar con el servidor levantado:
    python tests/test_api.py

Los datos que crea son de demostración y quedan en data/tienda.db.
"""

import http.cookiejar
import json
import os
import secrets
import urllib.error
import urllib.request

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:8000")


class Client:
    def __init__(self):
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self.jar)
        )

    def call(self, method, path, payload=None):
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        request = urllib.request.Request(
            BASE + path,
            data=data,
            method=method,
            headers={"Content-Type": "application/json"},
        )
        try:
            with self.opener.open(request, timeout=8) as response:
                return response.status, json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read().decode("utf-8"))


def check(label, condition, extra=""):
    print(("OK   " if condition else "FAIL ") + label + (" " + str(extra) if extra else ""))
    if not condition:
        raise SystemExit(1)


anon = Client()
status, body = anon.call("GET", "/api/products")
check("productos requieren sesión", status == 401, (status, body))

cliente = Client()
email = "ana" + secrets.token_hex(3) + "@ejemplo.com"
status, body = cliente.call(
    "POST",
    "/api/auth/register",
    {"nombre": "Ana", "email": email, "password": "clave12345"},
)
check("registro de cliente", status == 201, (status, body))

status, body = cliente.call("GET", "/api/products")
check("catálogo disponible para cliente", status == 200, status)

status, body = cliente.call("GET", "/api/reports/weekly")
check("cliente no ve reportes", status == 403, status)

encargado = Client()
status, body = encargado.call(
    "POST",
    "/api/auth/login",
    {"email": "encargado@tienda.local", "password": "Admin12345"},
)
check("login encargado", status == 200, (status, body))

products = [
    {
        "tipo": "cerrado",
        "nombre": "Sobre Edición Base",
        "tipo_juego": "Juego A",
        "set_name": "Base",
        "precio_preventa": 8.5,
        "precio_venta": 12.0,
        "cantidad": 10,
    },
    {
        "tipo": "suelta",
        "nombre": "Carta Legendaria",
        "tipo_juego": "Juego A",
        "set_name": "Base",
        "rareza": "Legendaria",
        "condicion": "NM",
        "precio_venta": 45.0,
        "cantidad": 4,
    },
    {
        "tipo": "otro",
        "nombre": "Tapete",
        "tipo_producto": "Tapete",
        "precio_venta": 20.0,
        "cantidad": 7,
    },
]
ids = []
for product in products:
    status, body = encargado.call("POST", "/api/products", product)
    check("crear " + product["tipo"], status == 201, (status, body))
    ids.append(body["id"])

status, body = cliente.call(
    "POST",
    "/api/reservations",
    {
        "producto_id": ids[0],
        "cantidad": 2,
        "pago_adelantado": 17.0,
        "fecha_entrega": "2026-12-15",
    },
)
check("cliente aparta producto", status == 201, (status, body))
reservation_id = body["id"]

status, body = encargado.call("POST", "/api/sales", {"producto_id": ids[1], "cantidad": 1})
check("encargado registra venta", status == 201, (status, body))

status, body = encargado.call("GET", "/api/sales")
check("listado de ventas", status == 200 and len(body["ventas"]) >= 1, status)

status, body = encargado.call(
    "POST",
    "/api/events",
    {
        "nombre": "Torneo de apertura",
        "fecha": "2026-12-20",
        "lugar": "Tienda",
        "descripcion": "Torneo mensual",
    },
)
check("crear evento", status == 201, (status, body))

status, body = encargado.call(
    "POST",
    "/api/presales",
    {
        "nombre": "Expansión Oscura",
        "tipo_juego": "Juego A",
        "set_name": "Oscura",
        "fecha_llegada": "2026-12-10",
        "precio_preventa": 15.0,
    },
)
check("crear preventa", status == 201, (status, body))

status, body = encargado.call("GET", "/api/reports/weekly")
check("reporte semanal", status == 200 and body["resumen"]["ventas"] >= 1, body["resumen"])

status, body = encargado.call("GET", "/api/activity")
check(
    "registro de actividad del cliente",
    status == 200 and any(item["accion"] == "apartado" for item in body["actividad"]),
    status,
)

status, body = encargado.call(
    "PATCH", f"/api/reservations/{reservation_id}", {"estado": "cancelado"}
)
check("cancelar apartado", status == 200, (status, body))

status, body = encargado.call("GET", "/api/products")
stock = next(p["cantidad"] for p in body["productos"] if p["id"] == ids[0])
check("cancelación devuelve stock", stock == 10, stock)

status, body = cliente.call("POST", "/api/auth/logout", {})
check("cerrar sesión", status == 200, status)

status, body = cliente.call("GET", "/api/products")
check("sesión cerrada bloquea catálogo", status == 401, status)

print("\nTodas las comprobaciones pasaron.")
