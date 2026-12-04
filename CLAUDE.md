# CLAUDE.md

Guía para que Claude (y cualquier colaborador) trabaje en este repositorio.

## Idioma

- El proyecto se documenta en **español**.
- Respuestas, comentarios y entradas de bitácora en español, salvo que se indique lo contrario.

## Descripción del proyecto

**Sistema de administración para tienda de cartas** (según `docs/proyecto-modelo-de-software.pdf`):
inventario de productos cerrados, cartas sueltas y otros productos; ventas; apartados
con pago adelantado; preventas; eventos; reporte semanal; registro de interacciones;
y dos roles con permisos distintos (cliente y encargado).

## Stack

- **Frontend:** HTML, CSS y JavaScript puro (módulos ES). Sin frameworks ni librerías.
- **Backend:** Python 3 estándar, `http.server` + `sqlite3`. Sin paquetes pip.
- **Persistencia:** SQLite temporal en `data/tienda.db`, a migrar después.
- **Autenticación:** login real con contraseñas PBKDF2 y sesiones en cookie `HttpOnly`.

No hay pasos de build. **No instalar dependencias** salvo petición explícita.

## Estilo visual (TCG oscuro / Centro Pokémon)

Estilo inspirado en tiendas TCG como THE WARP ZONE, aplicado en `css/styles.css` con
**dos temas** (`data-theme` en `<html>`, asignado en `js/main.js`). El botón «Tema claro /
Tema oscuro» de la cabecera permite alternarlos; la elección se guarda por rol en
`localStorage` (`tienda-tema-<rol>`) y el rol define el tema por defecto.

- **`oscuro` (encargado y pantalla de acceso):** fondo casi negro `#0D0D0D`, superficies
  `#151517` / `#1B1B1E`, texto `#F5F5F5`, `color-scheme: dark`. La barra superior es
  morada (`#0A0412`), los botones principales son blancos con texto oscuro y el panel del
  encargado usa **sidebar fijo + área de contenido** con tablas y tarjetas.
- **`clinica` (cliente):** tema claro inspirado en los Centros Pokémon: fondo crema
  rosado `#FFF6F2` con degradados rosa, rojo y amarillo suaves, superficies `#FFFDFB` /
  `#FFF0F2`, texto `#111827` y `color-scheme: light`. En lugar del marco de carta, la marca
  lleva un icono de tres cartas abanicadas (CSS puro) que simula sostenerlas con la mano.
  El rojo es el color de marca; los estados correctos usan azul suave para no confundirlos
  con errores.

Colores base (se reasignan según el tema mediante variables CSS):

- **Blanco `#F5F5F5`**: botones principales y acentos del tema oscuro.
- **Morado `#0A0412` / violeta**: barra superior del tema oscuro y brillos de fondo.
- **Amarillo `#FACC15`**: botones principales en el tema `clinica` (texto oscuro).
- **Rojo `#EF4444`**: alertas, estados cancelados/agotados y color de marca en `clinica`.
- **Gris oscuro `#111827`**: texto del tema claro.

Regla importante: **no usar azul, amarillo y rojo fuertes al mismo tiempo** en una misma
sección. En `oscuro` mandan el blanco y el morado; en `clinica` manda el rojo, con amarillo
en botones y azul solo en tonos suaves. Mantener los derivados (`--color-primary-soft`,
`--color-accent-soft`, `--color-danger-soft`) para fondos de badges y estados.

## Estructura

```
.
├── index.html            # Interfaz: acceso, panel por rol, visor 3D y descripción del sistema
├── css/styles.css        # Estilos responsivos (temas y visor 3D)
├── js/main.js            # API fetch, sesión, paneles, formularios, sondeo y visor 3D
├── js/theme-init.js      # Tema antes de pintar (permite CSP sin scripts inline)
├── server.py             # Servidor HTTP, API REST, SQLite, sesiones y permisos
├── db/schema.sql         # Esquema de la base de datos
├── tests/test_api.py     # Prueba de extremo a extremo de la API
├── assets/img/           # Fondo del acceso y fotos de productos
├── docs/                 # Especificación (PDF)
├── informe/              # Reporte técnico en LaTeX (fuente y PDF de 27 páginas)
├── diagramas/            # Diagramas usados por el reporte (PNG)
├── README.md             # Uso, credenciales, permisos, VPS y migración
├── CLAUDE.md             # Esta guía
└── bitacora.md           # Registro cronológico de cambios y decisiones
```

## Comandos

```powershell
python server.py             # Levantar en http://localhost:8000
python tests/test_api.py     # Probar la API con el servidor activo
python -m py_compile server.py
```

Encargado inicial: `encargado@tienda.local` / `Admin12345` (solo si no existe otro
encargado; se puede cambiar con `TIENDA_ADMIN_EMAIL` y `TIENDA_ADMIN_PASSWORD`).
La instancia desplegada usa una contraseña fuerte distinta; no la escribas en el
repositorio ni en la bitácora.

## Convenciones

- **No modificar** los PDF ni las imágenes sin una solicitud explícita; son artefactos de entrada.
- La lógica de negocio y la autorización viven en `server.py`; el frontend solo consume la API.
- Verificar permisos **en el servidor** para cada endpoint; ocultar botones en el HTML no basta.
- Usar consultas SQL parametrizadas. Nunca concatenar datos del usuario en SQL.
- Todas las rutas web son relativas. Nombres de archivo en minúsculas con guiones.
- Todo cambio relevante se registra en `bitacora.md` con fecha, qué, por qué y archivos.
- Antes de borrar o sobrescribir archivos existentes, revisar `git status` y confirmar.

## Notas

- La ruta del repositorio es `C:\ModeloDeSoftware`.
- `data/tienda.db` y `__pycache__/` están ignorados por Git; no subir la base con datos de prueba.
- La suposición de "tiempo real" se implementa por sondeo cada 15 segundos del catálogo.
- La antigua sección de diagramas se sustituyó por una descripción del sistema y sus
  comodidades; los PNG de diagramas viven en `diagramas/` porque los usa el
  reporte, pero ya no se muestran en la página.
- Las fotos de productos viven en `assets/img/productos/` (incluida la subcarpeta
  `legendarias/`). La columna `products.imagen` acepta rutas `assets/...` o URL
  `http(s)` y se valida con `image_field`; las cartas sueltas usan las imágenes
  originales de TCGdex y el resto de productos conserva sus fotos de tienda.
- En producción, nginx debe enviar `X-Forwarded-Proto` para que las cookies usen `Secure`.
- `_serve_static` usa una **lista blanca**: solo se publican `index.html`, `css/`, `js/`,
  `docs/` y `assets/`. Si se añade un archivo público nuevo, actualizar esa lista.
- La CSP no permite scripts inline. Cualquier script debe ir en un archivo de `js/`.
- La VPS usa HTTPS con Let's Encrypt (certbot), UFW (22/80/443) y fail2ban para SSH.
  No guardar contraseñas ni claves privadas en el repositorio.
- Si se agrega una sección o un endpoint, actualizar `index.html`, `js/main.js`, `server.py`,
  `README.md`, esta guía y `bitacora.md`.
