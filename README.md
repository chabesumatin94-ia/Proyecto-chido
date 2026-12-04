# Tienda de Cartas

Sistema de administración para tienda de cartas: inventario de productos cerrados,
cartas sueltas y otros productos, ventas, apartados con pago adelantado, preventas,
eventos, reporte semanal de ventas y registro de interacciones de los clientes.

## Arquitectura

- **Frontend:** HTML semántico, CSS y JavaScript puro (módulos, sin frameworks).
  Dos temas con botón para alternarlos: el encargado usa por defecto un tema oscuro TCG
  (fondo casi negro, barra morada, botones blancos y panel con sidebar), inspirado en
  tiendas como THE WARP ZONE; el cliente usa un tema claro crema rosado tipo Centro
  Pokémon, con icono de cartas abanicadas. La preferencia se guarda por rol.
- **Visor 3D:** al pulsar un producto (o «Ver en 3D») se abre la carta en tres
  dimensiones con transformaciones CSS: arrastrar para girar, rueda para acercar,
  clic derecho para mover, doble clic o «Voltear» para ver el reverso. Incluye
  reflejo holográfico, brillo que cambia con el ángulo y sombra, sin librerías
  externas.
- **Imágenes de productos:** cada producto puede llevar una imagen (ruta dentro de
  `assets/img/productos/` o URL `http(s)`). El catálogo la muestra en la tarjeta y el
  visor 3D la usa como cara frontal. Las cartas sueltas usan las imágenes originales
  de TCGdex; el campo `imagen` se valida en el servidor.
- **Backend:** Python 3 estándar (`http.server` + `sqlite3`). Sin paquetes externos.
- **Sesiones:** cookies `HttpOnly` + `SameSite=Lax`, tokens aleatorios y contraseñas
  hasheadas con PBKDF2-HMAC-SHA256.
- **Datos:** SQLite temporal en `data/tienda.db` (ignorado por Git), preparado para
  migrarse a otra base de datos más adelante.

## Estructura

```
.
├── index.html            # Interfaz (acceso + panel por rol + visor 3D + descripción)
├── css/styles.css        # Estilos responsivos (temas y visor 3D)
├── js/main.js            # Controlador: sesión, paneles, formularios, sondeo y visor 3D
├── js/theme-init.js      # Aplica el tema guardado antes de pintar (permite CSP sin scripts inline)
├── server.py             # Servidor HTTP + API REST + SQLite
├── db/schema.sql         # Esquema de la base de datos
├── tests/test_api.py     # Prueba de extremo a extremo de la API
├── data/                 # SQLite generada en ejecución (no se sube)
├── assets/img/           # Fondo del acceso e imágenes de productos
├── docs/                 # Especificación en PDF
├── informe/reporte.tex   # Fuente LaTeX del reporte técnico
├── informe/reporte.pdf   # Reporte compilado (27 páginas)
├── diagramas/            # Diagramas usados por el reporte (PNG)
├── CLAUDE.md             # Guía de trabajo
└── bitacora.md           # Registro de cambios
```

El reporte técnico está en `informe/reporte.tex` y su PDF en
`informe/reporte.pdf`. Para regenerarlo con `pdflatex` (también funciona con
XeLaTeX o LuaLaTeX):

```powershell
cd informe
pdflatex reporte.tex
pdflatex reporte.tex
```

La segunda pasada actualiza el índice. El reporte no se publica en la web: la
lista blanca de archivos estáticos solo sirve `index.html`, `css/`, `js/`,
`docs/` y `assets/`.

## Ejecutar en local

No hay que instalar dependencias; solo Python 3.

```powershell
python server.py
```

Abrir <http://localhost:8000>.

### Credenciales iniciales

El servidor crea al primer arranque al encargado:

- Correo: `encargado@tienda.local`
- Contraseña: `Admin12345`

Se pueden cambiar antes del primer arranque con variables de entorno:

```powershell
$env:TIENDA_ADMIN_EMAIL = "tu-correo@tienda.com"
$env:TIENDA_ADMIN_PASSWORD = "una-contraseña-segura"
python server.py
```

> En producción no uses la contraseña de ejemplo: define una contraseña fuerte antes
> del primer arranque con `TIENDA_ADMIN_PASSWORD`, o cámbiala después en la base de
> datos. La instancia desplegada usa una contraseña distinta de `Admin12345`.

Los clientes se registran desde la pestaña **Crear perfil**. El registro solo crea
cuentas con rol `cliente`; no existe un formulario público para crear encargados.

### Permisos

| Acción | Cliente | Encargado |
| --- | --- | --- |
| Ver inventario y disponibilidad | Sí | Sí |
| Apartar productos con pago adelantado | Sí | No |
| Ver sus apartados / ver todos | Sus propios | Todos |
| Registrar productos y ventas | No | Sí |
| Administrar preventas y eventos | No | Sí |
| Reporte semanal y actividad | No | Sí |

La disponibilidad se considera "en tiempo real" por sondeo: el catálogo se actualiza
cada 15 segundos y también al usar el botón **Actualizar**.

## Pruebas

Con el servidor en marcha:

```powershell
python tests/test_api.py
```

Comprueba registro, login, permisos por rol, alta de los tres tipos de producto,
apartados, ventas, eventos, preventas, reporte, actividad y cierre de sesión.
Crea datos de demostración en `data/tienda.db`.

Para empezar de cero, con el servidor detenido:

```powershell
Remove-Item data\tienda.db
python server.py
```

## Despliegue en una VPS

1. Clonar el repositorio en `/var/www/tienda-cartas` (o copiar los archivos con
   `scp`/`sftp`) y crear un usuario de servicio sin login:

   ```bash
   sudo useradd --system --home /var/www/tienda-cartas --shell /usr/sbin/nologin tienda
   sudo chown -R tienda:tienda /var/www/tienda-cartas
   ```

2. Crear el servicio systemd (el servidor escucha solo en `127.0.0.1:8000`):

   ```ini
   # /etc/systemd/system/tienda-cartas.service
   [Unit]
   Description=Sistema Tienda de Cartas
   After=network.target

   [Service]
   User=tienda
   Group=tienda
   WorkingDirectory=/var/www/tienda-cartas
   ExecStart=/usr/bin/python3 server.py
   Restart=always
   Environment=HOST=127.0.0.1
   Environment=PORT=8000
   # Recomendado en producción: define la cuenta inicial antes del primer arranque.
   # Environment=TIENDA_ADMIN_EMAIL=encargado@tudominio.com
   # Environment=TIENDA_ADMIN_PASSWORD=cambia-esta-clave
   NoNewPrivileges=true
   PrivateTmp=true
   ProtectSystem=full

   [Install]
   WantedBy=multi-user.target
   ```

3. Habilitar: `sudo systemctl daemon-reload && sudo systemctl enable --now tienda-cartas`.

4. nginx como proxy inverso (asegura `X-Forwarded-Proto` para las cookies `Secure`):

   Sin dominio, usa `server_name _;` y accede por la IP del servidor.

   ```nginx
   server {
       listen 80;
       server_name example.com;

       location / {
           proxy_pass http://127.0.0.1:8000;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```

5. `sudo nginx -t && sudo systemctl reload nginx` y añadir HTTPS con certbot.

### Seguridad en producción

La instancia desplegada aplica estas medidas:

- **HTTPS real** con Let's Encrypt (certbot) y renovación automática; HTTP redirige a
  HTTPS. El certificado cubre dos nombres que apuntan a la misma IP:
  `d68ae294-fb9a-4f84-96a0-6ffea9040ca7.clouding.host` (nombre del VPS en Clouding) y
  `46-183-114-65.sslip.io` (alias DNS gratuito de respaldo). La IP directa redirige al
  dominio de Clouding.
- **Cabeceras:** `Strict-Transport-Security`, `Content-Security-Policy` (sin scripts
  inline; el tema se aplica desde `js/theme-init.js`), `Permissions-Policy`,
  `X-Content-Type-Options`, `X-Frame-Options` y `Referrer-Policy`. nginx oculta su
  versión con `server_tokens off`.
- **Límite de intentos** en `/api/auth/login` y `/api/auth/register` (nginx devuelve
  `429` tras varios intentos seguidos).
- **Firewall UFW** con solo `22`, `80` y `443` abiertos; el puerto `8000` queda en
  `127.0.0.1`.
- **fail2ban** activo para SSH (baneo de 1 hora tras 5 fallos).
- **Lista blanca de archivos estáticos:** solo se publican `index.html`, `css/`,
  `js/`, `docs/` y `assets/`. El código, la base de datos, las pruebas y la
  documentación de trabajo responden `404`.
- **Permisos:** `data/` en `700` y la base SQLite en `600`.
- **Sesiones:** cookie `HttpOnly`, `SameSite=Lax` y `Secure` cuando nginx indica HTTPS.

Recomendaciones pendientes: usar una clave SSH en lugar de contraseña para `root`,
desactivar `PasswordAuthentication` y, si se consigue un dominio propio, añadirlo al
certificado con `certbot --nginx --expand -d <dominio>`.

## Migración futura de SQLite

El esquema usa tipos SQL estándar y todas las consultas están en `server.py`.
Para migrar a PostgreSQL/MySQL: crear las mismas tablas en el nuevo motor, reemplazar
`connect()` por un pool de conexiones y ajustar las funciones de fecha si el motor
las expresa de otra forma (`datetime('now')`). La interfaz no cambia.
