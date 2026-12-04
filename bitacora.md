# Bitácora

Registro cronológico de cambios, decisiones y avances del proyecto.

Formato de cada entrada:

```
## YYYY-MM-DD — Título breve
- **Qué:** cambio o trabajo realizado.
- **Por qué:** motivo o contexto.
- **Archivos:** archivos afectados.
- **Estado:** completado / pendiente / en progreso.
```

---

## 2026-12-02 — Imágenes para cartas legendarias del inventario local

- **Qué:** se descargaron imágenes WebP de baja resolución desde TCGdex para Mewtwo, Lugia, Rayquaza, Articuno, Zapdos y Moltres. Se asignó una imagen distinta a cada uno de los seis productos con tipo «suelta» de la base local.
- **Por qué:** mostrar ilustraciones de cartas en el catálogo y el visor 3D, en lugar de dejar las entradas genéricas sin imagen.
- **Archivos:** `assets/img/productos/legendarias/*.webp`, `data/tienda.db`, `bitacora.md`.
- **Estado:** completado solo en local; no se modificó ni desplegó el sitio publicado.
- **Origen de imágenes:** TCGdex, repositorio `tcgdex/cards-database`; las imágenes se guardaron dentro del proyecto para que la página local no dependa de cargar el CDN en cada visita.

---

## 2026-11-26 — Creación de documentos base

- **Qué:** se creó `CLAUDE.md` con las convenciones de trabajo del repositorio (idioma, estructura, flujo y reglas para no modificar artefactos de entrada) y se inició esta bitácora.
- **Por qué:** el repositorio no contenía documentación de guía ni registro de cambios; se necesita un punto de partida para documentar el trabajo futuro.
- **Archivos:** `CLAUDE.md`, `bitacora.md`.
- **Estado:** completado.

### Observaciones del estado inicial

- Rama actual: `main`, sincronizada con `origin/main`.
- Archivos sin seguimiento (untracked) detectados antes del cambio: `Diagrama 4.png`, `Diagrama de estados.png`, `cd.png`. Se dejaron intactos.
- El repositorio contiene dos copias del PDF de especificación y cuatro imágenes de diagramas; aún no hay código fuente ni sistema de build.
- No se pudo extraer el texto del PDF con las herramientas disponibles; la descripción del proyecto se basó en los nombres de los archivos.
- No se realizaron `commit` ni `push`.

---

## 2026-11-26 — Reorganización como sitio estático (HTML/CSS/JS)

- **Qué:** se definió el stack (HTML, CSS y JavaScript puro, sin frameworks ni build) y se reorganizó el repositorio:
  - `index.html`: página principal con cabecera, galería de diagramas, enlaces a los PDF y footer.
  - `css/styles.css`: estilos responsivos y del visor de imágenes.
  - `js/main.js`: lightbox de la galería (clic, botón cerrar, clic fuera, tecla Escape) y año del footer.
  - `assets/img/`: los cuatro diagramas, renombrados a minúsculas con guiones.
  - `docs/`: los dos PDF, renombrados a minúsculas con guiones.
  - `README.md`: instrucciones de uso local y despliegue en VPS con nginx.
  - `CLAUDE.md`: actualizado con la nueva estructura, el stack y las convenciones de rutas relativas.
- **Por qué:** preparar el repositorio para subirlo a GitHub y desplegarlo como sitio estático en una VPS; los nombres con espacios y paréntesis dificultan las URLs y el despliegue.
- **Archivos:** `index.html`, `css/styles.css`, `js/main.js`, `README.md`, `CLAUDE.md`, `bitacora.md`, más los movimientos de imágenes y PDF.
- **Estado:** completado.

### Correspondencia de nombres

| Antes | Después |
| --- | --- |
| `diagrama.png` | `assets/img/diagrama.png` |
| `Diagrama 4.png` | `assets/img/diagrama-4.png` |
| `Diagrama de estados.png` | `assets/img/diagrama-de-estados.png` |
| `cd.png` | `assets/img/cd.png` |
| `Proyecto modelo de software.pdf` | `docs/proyecto-modelo-de-software.pdf` |
| `Proyecto modelo de software (2).pdf` | `docs/proyecto-modelo-de-software-copia.pdf` |

### Pendiente

- Revisar que los textos de las tarjetas coincidan con el contenido real de cada diagrama (el PDF se extrajo más tarde; las imágenes siguen sin poder leerse con este modelo).
- Configurar el dominio y nginx en la VPS al desplegar.
- No se realizaron `commit` ni `push`.

---

## 2026-11-26 — Desarrollo del sistema completo (backend SQLite + login real)

### Decisiones previas (según lo consultado al usuario)

- **Persistencia:** SQLite temporal, pensado para migrar después a otro motor.
- **Roles:** login real (no selector de rol ni login simulado).
- **Instalaciones:** se autorizó instalar lo necesario, pero se eligió **no instalar nada**:
  Python 3 ya incluye `sqlite3`, `http.server`, `hashlib` y `secrets`. El frontend sigue
  siendo HTML, CSS y JavaScript puro; se agregó un backend Python estándar porque un
  login real y SQLite no pueden funcionar en un sitio puramente estático.

### Lectura de la especificación

- La herramienta de lectura no pudo abrir el PDF directamente, así que se extrajo el texto
  con un script temporal en Python puro (`zlib` + análisis de operadores `TJ`/`Tm`).
- De la especificación se obtuvieron: inventario de tres tipos de producto, ventas,
  apartados con pago adelantado, preventas, eventos, reporte semanal, interacciones
  del cliente y los permisos de cliente y encargado.
- Los cuatro PNG no pudieron leerse (el modelo no acepta imágenes); los títulos de la
  galería siguen siendo genéricos y quedan pendientes de revisión visual.

### Backend nuevo

- **`server.py`:** servidor HTTP con API REST, sesiones y autorización.
  - Contraseñas hasheadas con PBKDF2-HMAC-SHA256 (210 000 iteraciones) y comparación
    con `hmac.compare_digest`.
  - Tokens de sesión aleatorios guardados como hash SHA-256, cookies `HttpOnly`,
    `SameSite=Lax`, `Max-Age` de 12 horas y `Secure` cuando nginx indica HTTPS.
  - Comprobación de `Origin` en peticiones que modifican datos.
  - Consultas SQL parametrizadas y verificación de permisos en cada endpoint.
  - Encargado inicial creado automáticamente si no existe.
- **`db/schema.sql`:** tablas `users`, `sessions`, `products`, `sales`, `reservations`,
  `presales`, `events` y `activity`, con claves foráneas e índices.
- Endpoints implementados: registro, login, logout, `me`, productos (alta/lista/edición),
  ventas (alta/lista), apartados (alta/lista/cambio de estado), preventas (alta/lista/cambio
  de estado), eventos (alta/lista), reporte semanal y actividad.

### Frontend desarrollado

- **`index.html`:** vista de acceso con pestañas login/registro y panel por rol.
  Cliente: resumen, inventario, mis apartados, preventas y eventos.
  Encargado: además productos, ventas, reportes y actividad.
- **`css/styles.css`:** estilos completos y responsivos (tarjetas, tablas, formularios,
  diálogos, badges de estado, visor de imágenes y avisos).
- **`js/main.js`:** controlador con `fetch`, manejo de sesión, render de tablas y tarjetas,
  formularios, diálogos de apartado y edición de stock, y sondeo del inventario cada
  15 segundos (aproximación a "tiempo real" sin websockets).

### Correcciones durante el desarrollo

- **Bloqueo SQLite al apartar:** `reservation_create` abría una segunda conexión para
  registrar la actividad dentro de una transacción abierta, lo que producía
  `database is locked`. Se cambió para insertar la actividad con la misma conexión.
- **Campo "tipo de producto":** se añadió la columna `categoria` a `products` (con
  migración automática para la base ya creada) para respetar los tres datos que la
  especificación pide para "otros productos".
- **Peticiones paralelas fallidas en el navegador:** al cargar el resumen, dos `fetch`
  simultáneos terminaron en `ERR_NETWORK_CHANGED`. Se hicieron secuenciales.
- **Proceso viejo en el puerto:** al reiniciar se mató el wrapper de PowerShell en vez
  del proceso Python; se corrigió deteniendo el PID de Python antes de relanzar.

### Verificación

- **`tests/test_api.py`** (nuevo, dentro del repo): 19 comprobaciones de extremo a extremo
  con la biblioteca estándar. Todas pasan: sin sesión 401, registro, catálogo, permisos
  403, login del encargado, alta de los tres tipos de producto, apartado, venta, eventos,
  preventas, reporte, actividad, cancelación con devolución de stock y logout.
- **Navegador integrado:** sin errores de consola tras la corrección. Se verificó el panel
  del encargado (9 productos, 2 apartados, 2 ventas, 2 preventas, 2 eventos, 9 registros
  de actividad y reporte con total $90.00) y el del cliente (5 secciones, formularios de
  encargado ocultos, alta de un apartado desde el diálogo).
- `python -m py_compile server.py`: sintaxis correcta.

### Documentación y archivos

- **`README.md`:** reescrito con arquitectura, credenciales, permisos, ejecución local,
  pruebas, despliegue en VPS con systemd + nginx y guía de migración de SQLite.
- **`CLAUDE.md`:** actualizado con el stack real, estructura, comandos y reglas de
  autorización en servidor.
- **`.gitignore`** (nuevo): ignora `__pycache__`, `*.pyc` y `data/*.db` para no subir
  la base con datos de prueba.
- **`tests/test_api.py`** (nuevo): prueba repetible de la API.
- **`bitacora.md`:** esta entrada.

### Archivos

`server.py`, `db/schema.sql`, `tests/test_api.py`, `.gitignore`, `index.html`,
`css/styles.css`, `js/main.js`, `README.md`, `CLAUDE.md`, `bitacora.md`.

### Pendiente

- Cambiar la contraseña del encargado antes de exponer el sistema a Internet.
- Revisar visualmente los diagramas solo si se vuelven a publicar (ver entrada siguiente: ya no están en la página).
- Configurar dominio, HTTPS (certbot) y nginx en la VPS.
- Migrar SQLite a otro motor cuando se requiera acceso multiusuario compartido.
- No se realizaron `commit` ni `push`.

---

## 2026-11-26 — Descripción del sistema y corrección de alineación

- **Qué:**
  - Se sustituyó la sección "Diagramas del modelo" por una sección "El sistema" con una
    introducción breve y seis tarjetas de comodidades (existencias, apartados, calendario,
    ventas y reportes, acceso por rol e historial de actividad).
  - Se eliminaron el visor de imágenes (lightbox), sus estilos y su lógica en JavaScript.
    Los PNG se conservan en `assets/img/` como referencia, pero ya no se publican.
  - Se cambió el enlace de la cabecera de "Diagramas" a "El sistema" (`#sistema`).
  - Se corrigió el layout: `.panel-tabs` tenía `margin: 0`, lo que anulaba el centrado
    del contenedor y dejaba las pestañas pegadas al borde izquierdo. Ahora se centran
    con `margin-inline: auto`, `justify-content: center` y `flex-wrap`.
  - Se amplió el margen lateral del contenedor (de 2rem a 3rem) y se añadió padding
    interior a `.hero`, `.panel` y `.section--sistema` para que el contenido no quede
    junto al borde.
  - Se actualizaron `README.md`, `CLAUDE.md` y esta bitácora.
- **Por qué:** el usuario pidió reemplazar los diagramas por una descripción del sistema
  y sus comodidades, y corregir que resumen, inventario y demás apartados aparecieran
  demasiado pegados a la izquierda.
- **Archivos:** `index.html`, `css/styles.css`, `js/main.js`, `README.md`, `CLAUDE.md`,
  `bitacora.md`.
- **Estado:** completado.

### Verificación en navegador

- Sin errores de consola tras recargar la página.
- `#sistema` presente con 6 tarjetas; no quedan elementos `.gallery-item` ni `#lightbox`.
- `#panel-tabs` ahora está en `left: 24px`, alineado con el resto de secciones y con
  `justify-content: center`.
- `#panel-resumen` mantiene `left: 24px` y añade ~27 px de padding interior.

### Pendiente

- No se realizaron `commit` ni `push`.

---

## 2026-11-26 — Estilo visual Pokémon/TCG

- **Qué:** se adoptó la paleta indicada por el usuario y se aplicó en `css/styles.css`:
  - Azul `#2563EB` como color principal (marca, cabecera, enlaces, pestañas activas,
    estados correctos y tonos suaves para badges).
  - Amarillo `#FACC15` para botones principales, borde superior de la tarjeta de acceso
    y subrayado decorativo de los títulos de sección.
  - Rojo `#EF4444` **solo** para errores, alertas, ofertas y estados cancelados/agotados.
  - Blanco `#FFFFFF` en superficies y gris oscuro `#111827` en texto y avisos.
  - Se eliminaron los verdes y ámbar anteriores: los estados "correcto/pendiente" ahora
    usan azul y amarillo suaves, y "cancelado/agotado" usa rojo suave.
  - Se añadió la sección **Estilo visual (TCG / Pokémon)** a `CLAUDE.md` con la paleta
    y la regla de no combinar los tres colores fuertes a la vez.
- **Por qué:** el usuario pidió un estilo más llamativo y juvenil, con azul principal,
  amarillo en botones y rojo reservado para alertas/ofertas.
- **Archivos:** `css/styles.css`, `CLAUDE.md`, `bitacora.md`.
- **Estado:** completado.

### Verificación en navegador

- Sin errores de consola tras recargar la página.
- Valores calculados: marca `rgb(37, 99, 235)`, botón principal `rgb(250, 204, 21)`
  con texto `rgb(17, 24, 39)`, borde superior de cabecera azul y subrayado de títulos
  amarillo.

### Pendiente

- No se realizaron `commit` ni `push`.

---

## 2026-11-26 — Tema oscuro de tienda de cartas

- **Qué:** se transformó la interfaz en un tema oscuro sin romper la paleta TCG:
  - Fondo base gris oscuro `#111827` con dos degradados radiales muy suaves (azul y un
    toque amarillo) que dan profundidad sin competir con el contenido.
  - Superficies elevadas `#1B2434` / `#162032`, textos claros `#F8FAFC`, bordes `#2B374A`
    y `color-scheme: dark` para que selects y diálogos nativos también sean oscuros.
  - Azul `#2563EB` sigue siendo principal: cabecera, marca, pestaña activa, enlaces,
    precios, estados correctos y borde superior de tarjetas y estadísticas.
  - Amarillo `#FACC15` sigue en botones principales (con texto oscuro `#111827` para
    contraste), borde de la tarjeta de acceso y subrayados.
  - Rojo `#EF4444` queda exclusivamente en errores, avisos y estados cancelados/agotados.
  - Se añadió un pequeño marco de carta TCG junto a la marca y un leve brillo azul al
    pasar el cursor por las tarjetas de producto, para reforzar la sensación de tienda
    de cartas sin usar imágenes nuevas.
  - Se ajustaron campos, tablas, diálogos y avisos al fondo oscuro (incluido el toast
    de error en rojo con texto blanco).
- **Por qué:** el usuario pidió un tema un poco oscuro pero que conservara las
  indicaciones anteriores y se sintiera como estar dentro de una tienda de cartas Pokémon.
- **Archivos:** `css/styles.css`, `CLAUDE.md`, `README.md`, `bitacora.md`.
- **Estado:** completado.

### Verificación en navegador

- Sin errores de consola al recargar y al navegar por los paneles.
- Valores calculados: esquema `dark`, fondo de cabecera `rgba(17, 24, 39, 0.92)`,
  botón principal amarillo `rgb(250, 204, 21)` con texto `rgb(17, 24, 39)`,
  campos `rgb(14, 23, 39)` con texto claro, pestaña activa azul, tablas y diálogos
  con fondo oscuro.
- No se pudo inspeccionar una captura de pantalla porque este modelo no acepta imágenes;
  la comprobación se hizo con estilos calculados y consola del navegador.

### Pendiente

- No se realizaron `commit` ni `push`.

---

## 2026-11-26 — Temas por rol: encargado oscuro / cliente Centro Pokémon

- **Qué:** se hizo que el tema dependa del rol con el atributo `data-theme` en `<html>`:
  - `oscuro` para el encargado y la pantalla de acceso: se conserva el tema de la entrada
    anterior (fondo `#111827`, azul principal, marco de carta TCG).
  - `clinica` para el cliente: tema claro tipo Centro Pokémon con fondo `#F6F8FB`,
    superficies blancas, texto `#111827`, `color-scheme: light`, cruz blanca sobre
    cuadro rojo en la marca, bordes de tarjeta rojos suaves y degradado de fondo rojo
    muy tenue.
  - El amarillo `#FACC15` sigue en los botones principales de ambos temas (con texto
    oscuro). Para no confundir estados correctos con errores, en `clinica` los badges
    "confirmado/abierta" y el stock disponible usan azul suave (`#E0E7FF` + `#1D4ED8`).
  - `js/main.js` aplica el tema en `showApp(user.rol)` y lo guarda en `localStorage`;
    `showLogin()` vuelve al tema oscuro. `index.html` lee el valor guardado en un script
    pequeño del `<head>` para evitar el parpadeo al recargar.
  - Se extrajeron a variables (`--header-bg`, `--bg-glow`, `--bg-glow-2`,
    `--card-border-accent`, `--card-hover-shadow`) los colores que antes estaban fijos,
    para que cada tema pueda redefinirlos sin duplicar reglas.
  - Se actualizaron `CLAUDE.md`, `README.md` y esta bitácora con la regla por rol.
- **Por qué:** el usuario pidió que el encargado mantuviera el tema oscuro y que el
  cliente común tuviera un tema de color parecido al de los hospitales Pokémon, sin
  perder la paleta TCG acordada.
- **Archivos:** `css/styles.css`, `js/main.js`, `index.html`, `CLAUDE.md`, `README.md`,
  `bitacora.md`.
- **Estado:** completado.

### Verificación en navegador

- Encargado: `data-theme="oscuro"`, esquema `dark`, cabecera `rgba(17, 24, 39, 0.92)`,
  marca azul claro y botón amarillo.
- Cliente recién registrado: `data-theme="clinica"`, esquema `light`, cabecera blanca,
  marca roja con cruz blanca, botón amarillo y stock disponible en azul suave.
- Al recargar con sesión de cliente se mantiene `clinica`; al cerrar sesión vuelve a
  `oscuro` y al entrar como encargado se restaura `oscuro`.
- Sin errores de consola en las comprobaciones finales.

### Pendiente

- No se realizaron `commit` ni `push`.

---

## 2026-11-26 — Fondo crema rosado e icono de cartas para el cliente

- **Qué:**
  - El tema `clinica` pasa a tener fondo crema rosado `#FFF6F2` (antes `#F6F8FB`),
    superficies `#FFFDFB` / `#FFF0F2`, bordes rosados y texto secundario cálido.
  - Se añadió un tercer degradado de fondo (`--bg-glow-3`) y se cambiaron los existentes
    a rosa `rgba(244, 114, 182, 0.2)`, rojo suave y amarillo suave para dar más color
    sin saturar ni usar los tres colores fuertes a la vez.
  - Se reemplazó la cruz blanca sobre cuadro rojo de la marca por un icono de **tres
    cartas abanicadas**, hecho solo con CSS (`index.html` añade `.brand-icon` con tres
    `<i>`), con una curva inferior que sugiere la mano que las sostiene. El marco de carta
    del tema oscuro se mantiene intacto: el icono nuevo solo se muestra en `clinica`.
  - Se actualizaron `CLAUDE.md`, `README.md` y esta bitácora.
- **Por qué:** el usuario pidió un fondo crema clarito algo rosado con más color y que
  el cuadro con cruz se cambiara por cartas como si se sostuvieran con la mano.
- **Archivos:** `index.html`, `css/styles.css`, `CLAUDE.md`, `README.md`, `bitacora.md`.
- **Estado:** completado.

### Verificación en navegador

- Cliente: fondo calculado `rgb(255, 246, 242)`, degradados rosa/rojo/amarillo presentes,
  icono visible con tres cartas rotadas `-20°`, `0°` y `20°` y bordes superiores rojos;
  botón principal amarillo.
- Encargado: se mantiene el tema oscuro; el icono nuevo no se muestra y sigue el marco
  de carta azul original.
- Tras recargar con sesión de cliente se conserva `clinica` y no hay errores de consola.
  La comprobación visual directa no fue posible porque este modelo no acepta imágenes.

### Pendiente

- No se realizaron `commit` ni `push`.

---

## 2026-12-01 — Se retoma el registro obligatorio en la bitácora

- **Qué:** se acordó volver a registrar en esta bitácora todo cambio o trabajo relevante que se realice de ahora en adelante: código, configuración, documentación, pruebas y verificaciones.
- **Por qué:** el usuario pidió explícitamente que todo lo que se haga quede registrado nuevamente en la bitácora.
- **Archivos:** `bitacora.md`.
- **Estado:** completado.

### Alcance

- Aplica a los cambios y tareas del proyecto dentro de `C:\ModeloDeSoftware`.
- Los trabajos externos al repositorio se registrarán solo si el usuario lo indica, para no mezclar entregables académicos o ajustes de otros programas con la bitácora del proyecto.
- No se realizaron `commit` ni `push`.

---

## 2026-12-01 — Rediseño visual oscuro tipo THE WARP ZONE

- **Qué:** se rediseñó la interfaz completa (acceso, panel del encargado y tienda del
  cliente) con un estilo oscuro inspirado en las capturas de THE WARP ZONE, **conservando
  el backend Python** y el tema claro `clinica`.
  - `css/styles.css`: nueva paleta oscura (fondo `#0D0D0D`, superficies `#151517` /
    `#1B1B1E`, barra superior morada `#0A0412`, botones blancos), fondos con brillos
    morados, tarjetas de producto con portada generada, tablas y formularios afinados.
  - `index.html`: cabecera con franja superior y marca de dos líneas, botón de tema;
    inicio de sesión convertido en portada de tienda (hero, etiquetas y tarjeta de
    acceso); hero del panel con tarjetas TCG decorativas; panel del encargado con
    **sidebar + área de contenido**; botones de acceso rápido a catálogo y preventas;
    chips de filtro por tipo en el catálogo. Los formularios de acceso usan `method="post"`
    para que una falla de JavaScript no exponga la contraseña en la URL.
  - `js/main.js`: renderizado de portadas de producto, precios con separador de miles,
    hero distinto según el rol, botón para alternar tema y preferencia guardada por rol
    (`tienda-tema-<rol>`), manteniendo el tema por defecto (`oscuro` para encargado y
    acceso, `clinica` para cliente). El hero del resumen ahora se oculta al cambiar de
    sección, como el resto de paneles.
  - `server.py`: los archivos estáticos envían `Cache-Control: no-cache` para que el
    navegador no muestre CSS/JS viejos tras una actualización.
  - `README.md` y `CLAUDE.md`: se actualizó la descripción de los temas y la paleta.
- **Por qué:** el usuario pidió aplicar el estilo de las capturas a toda la aplicación,
  manteniendo los dos temas y la funcionalidad actual.
- **Archivos:** `index.html`, `css/styles.css`, `js/main.js`, `server.py`, `README.md`,
  `CLAUDE.md`, `bitacora.md`.
- **Estado:** completado.

### Verificación

- `python -m py_compile server.py`: sin errores.
- `python tests/test_api.py` con el servidor activo: todas las comprobaciones pasaron.
- En navegador (1000 × 700): sin errores de consola ni desbordamiento horizontal.
  - Encargado: sidebar de 250 px, hero y estadísticas en rejilla (3 columnas, 5
    indicadores), los 9 paneles cargan con sus tablas y el tema por defecto es `oscuro`.
    Los chips de tipo filtran el catálogo (Todo, Sellado, Cartas sueltas, Otros).
  - Cliente: tema por defecto `clinica` (fondo calculado `rgb(255, 246, 242)`), tarjetas
    de producto con su portada y botón de apartado cuando hay existencias.
  - Botón de tema: alterna `oscuro` ↔ `clinica`, actualiza su etiqueta y guarda la
    elección por rol sin afectar al otro rol.
- No se pudo revisar la apariencia por captura porque este modelo no acepta imágenes; la
  comprobación fue por geometría y estilos calculados.

### Pendiente

- No se realizaron `commit` ni `push`.

---

## 2026-12-01 — Despliegue en servidor Clouding con nginx

- **Qué:** se publicó el sistema en el servidor de Clouding (Ubuntu 22.04, Python 3.10)
  sin dominio, usando la IP y nginx como proxy inverso.
  - Se creó el usuario de servicio `tienda` (sin login) y se instaló la app en
    `/var/www/tienda-cartas`.
  - `server.py`: el host de escucha ahora se toma de la variable `HOST` (por defecto
    `0.0.0.0`); en producción el servicio usa `HOST=127.0.0.1` y `PORT=8000`.
  - Servicio systemd `tienda-cartas.service` con `Restart=always`, `NoNewPrivileges`,
    `PrivateTmp` y `ProtectSystem=full`.
  - nginx: sitio `tienda-cartas` como `default_server` en el puerto 80, proxy a
    `127.0.0.1:8000` y cabecera `X-Forwarded-Proto`. Se deshabilitó el sitio `default`
    de Ubuntu (el archivo sigue en `sites-available`).
  - `index.html`: se eliminó la ayuda con las credenciales del encargado del HTML para
    que no queden expuestas en el servidor público (siguen documentadas en `README.md`).
  - `README.md`: instrucciones de despliegue actualizadas (usuario de servicio, `HOST`,
    `server_name _` para acceso por IP).
- **Por qué:** publicar el sistema en el servidor del usuario, que ya tenía nginx
  instalado, manteniendo el backend Python y sin depender de un dominio.
- **Archivos:** `server.py`, `README.md`, `index.html`, `bitacora.md` (además de los
  archivos del rediseño que se desplegaron).
- **Estado:** completado.
- **Verificación:** servicio `active`; `http://<IP>/` responde 200, `/api/auth/me` 401 sin
  sesión, login de encargado 200 a través de nginx, CSS 200, consola del navegador sin
  errores propios y base de datos nueva sin productos.
- **Pendiente:** configurar dominio y HTTPS con certbot; mientras no haya HTTPS, el
  acceso viaja por HTTP. En esta etapa la contraseña seguía siendo la de `README.md`
  (se cambió en el endurecimiento posterior).

---

## 2026-12-01 — Endurecimiento de seguridad y HTTPS

- **Qué:** se aseguró la instancia pública sin cambiar el stack.
  - HTTPS real con Let's Encrypt para `46-183-114-65.sslip.io` (alias DNS gratuito que
    apunta a la IP), redirección de HTTP a HTTPS para el dominio y para la IP, y
    renovación automática con `certbot.timer` (simulación de renovación correcta).
  - nginx: `server_tokens off`, HSTS, CSP (sin scripts inline), `Permissions-Policy` y
    límite de intentos en `/api/auth/login` y `/api/auth/register` (respuesta 429).
  - `js/theme-init.js`: el script de tema salió del HTML para poder aplicar una CSP
    estricta (`script-src 'self'`).
  - `server.py`: `_serve_static` pasó a una **lista blanca**; solo se publican
    `index.html`, `css/`, `js/`, `docs/` y `assets/`. `README.md`, `bitacora.md`,
    `CLAUDE.md`, `server.py`, `tests/`, `db/` y `data/` responden 404.
  - Contraseña del encargado cambiada por una fuerte y sesiones abiertas invalidadas
    (la contraseña no se registra aquí; se entregó por el chat).
  - Permisos: `data/` en `700` y `tienda.db` en `600`.
  - UFW activo con solo 22/80/443; fail2ban para SSH (1 hora tras 5 fallos).
  - `README.md` y `CLAUDE.md` actualizados con la sección de seguridad y la lista blanca.
- **Por qué:** el sitio quedó público en internet y necesitaba cifrado, contraseña
  fuerte, protección ante fuerza bruta y no exponer archivos internos.
- **Archivos:** `server.py`, `index.html`, `js/theme-init.js`, `README.md`, `CLAUDE.md`,
  `bitacora.md`; configuración del servidor (`/etc/nginx`, systemd, UFW, fail2ban).
- **Estado:** completado.
- **Verificación:** HTTPS 200 con certificado válido; HTTP→HTTPS 301 por dominio y por
  IP; login con la contraseña nueva 200 y con `Admin12345` 401; cookie `Secure`,
  `HttpOnly` y `SameSite=Lax`; archivos internos 404; renovación simulada correcta;
  UFW y fail2ban activos; navegador sin errores de CSP y con los 9 paneles y el cambio
  de tema funcionando. `py_compile` correcto.
- **Pendiente:** sustituir el alias `sslip.io` por un dominio propio cuando exista, y
  pasar SSH a clave pública para desactivar la contraseña de `root`.
- No se realizaron `commit` ni `push`.

---

## 2026-12-01 — Dominio de Clouding y certificado ampliado

- **Qué:** el VPS tiene un nombre DNS propio de Clouding,
  `d68ae294-fb9a-4f84-96a0-6ffea9040ca7.clouding.host`, que antes devolvía 404 porque
  nginx solo conocía el alias `sslip.io`.
  - Se añadió el nombre de Clouding a los dos bloques de nginx (HTTP y HTTPS) y se
    mantuvo `sslip.io` como alias. La IP directa redirige al dominio de Clouding.
  - Se amplió el certificado de Let's Encrypt (`certbot --nginx --expand`) para que
    cubra ambos nombres; renovación automática simulada correctamente.
  - `README.md` actualizado con los dos nombres del certificado.
- **Por qué:** el usuario entra por el nombre que Clouding asigna al VPS y recibía 404.
- **Archivos:** `README.md`, `bitacora.md`; configuración de nginx y certificado en el
  servidor.
- **Estado:** completado.
- **Verificación:** `https://d68ae294-fb9a-4f84-96a0-6ffea9040ca7.clouding.host/`
  responde 200 con certificado válido; HTTP→HTTPS 301 para ambos nombres y para la IP;
  login 200 en el dominio nuevo; navegador con tema oscuro, 9 paneles y sin errores de
  CSP; `certbot renew --dry-run` correcto.
- No se realizaron `commit` ni `push`.

---

## 2026-12-01 — Reporte técnico en LaTeX

- **Qué:** se creó `informe/reporte.tex`, un documento en LaTeX con:
  - portada, resumen ejecutivo e índice;
  - introducción, objetivos, alcance y definiciones;
  - arquitectura, estructura del repositorio y flujo de una petición;
  - modelo de datos (tablas, relaciones y reglas de negocio);
  - los cuatro diagramas de `assets/img/` (`diagrama.png`, `diagrama-4.png`,
    `diagrama-de-estados.png` y `cd.png`);
  - funcionamiento de la página: acceso y sesiones, matriz de permisos, paneles por
    rol, catálogo, operaciones principales, temas y API REST;
  - seguridad y despliegue, pruebas y verificación;
  - la bitácora completa convertida de Markdown a LaTeX;
  - estado actual, pendientes y conclusiones.
  - `README.md` y `CLAUDE.md`: se añadió `informe/` a la estructura y las
    instrucciones para compilar con `pdflatex`.
- **Por qué:** el usuario pidió un reporte en LaTeX que reuniera los diagramas, la
  bitácora y la explicación de cómo funciona la página.
- **Archivos:** `informe/reporte.tex`, `informe/reporte.pdf`, `README.md`,
  `CLAUDE.md`, `bitacora.md`.
- **Estado:** completado. El reporte se compiló con MiKTeX 25.12 y `pdflatex`
  (dos pasadas para el índice): 27 páginas, sin errores ni desbordes.
- **Verificación:** el `.tex` incluye las cuatro figuras; se comprobaron el balance
  de entornos, listas y llaves, la ausencia de caracteres Unicode no soportados y
  que no contiene credenciales. El PDF se generó correctamente con
  `pdflatex -interaction=nonstopmode -halt-on-error`.
- **Privacidad:** `informe/` no está en la lista blanca de archivos estáticos, por
  lo que el reporte no se publica en la web.
- No se realizaron `commit` ni `push`.

---

## 2026-12-01 — Visor 3D interactivo del producto

- **Qué:** se añadió un visor 3D de carta que se abre al pulsar la portada de un
  producto en el catálogo o su botón «Ver en 3D». Se implementó con transformaciones
  CSS 3D y JavaScript puro, sin librerías:
  - **Girar:** arrastrar con el botón izquierdo (con inercia y límite de inclinación).
  - **Zoom:** rueda del ratón, entre 0.55× y 2.6×.
  - **Mover:** arrastrar con el botón derecho (el menú contextual queda bloqueado).
  - **Voltear:** doble clic, botón «Voltear» o tecla `F`/espacio; «Centrar» o `R`
    reinician la vista. Las flechas giran y `+`/`-` ajustan el zoom.
  - **Efectos:** reflejo holográfico que se desplaza con el giro, brillo que cambia
    según el ángulo, sombra de suelo que se encoge al girar, perspectiva y reverso
    con diseño propio.
  - La cara frontal se genera con los datos del producto (nombre, tipo, set,
    rareza, condición y precio) y el color del arte cambia según el tipo.
- **Por qué:** el usuario pidió ver la carta en 3D e interactuar con ella en lugar
  de mostrar solo una portada plana.
- **Archivos:** `index.html` (diálogo `#dialogo-carta`), `js/main.js`
  (`abrirCarta`, `pintarCarta`, `configurarVisorCarta`, `carta3d`), `css/styles.css`
  (visor, caras, holografía, sombra y adaptación móvil), `README.md`.
- **Estado:** completado.
- **Verificación:** probado en el navegador integrado a 1000×700: giro por arrastre
  (`rotateY` 0→54°), zoom (`scale` 1.4), movimiento con clic derecho
  (`translate3d(48px, 32px)`), volteo (la cara visible pasa de frente a reverso),
  reinicio, cierre con `Esc` y sin errores de consola ni violaciones de CSP.
- No se realizaron `commit` ni `push`.

---

## 2026-12-01 — Despliegue del visor 3D en producción

- **Qué:** se subieron al VPS los tres archivos que faltaban del visor:
  `index.html`, `css/styles.css` y `js/main.js`. Se ajustaron propietario
  (`tienda:tienda`) y permisos (`644`).
- **Por qué:** el visor solo existía en la copia local; el sitio público seguía
  sirviendo la versión anterior del catálogo.
- **Archivos:** `index.html`, `css/styles.css`, `js/main.js` en
  `/var/www/tienda-cartas`.
- **Estado:** completado.
- **Respaldo:** `/var/backups/tienda-cartas/pre-visor-20261202-000504` (copia de
  los archivos anteriores y de la documentación).
- **Verificación:** los MD5 del VPS coinciden con los locales; el sitio público
  responde `200` y sirve `dialogo-carta`, `carta-3d` y `abrirCarta`; la página
  carga sin errores de JavaScript (el `401` de `/api/...` es esperado sin sesión).
- **Pendiente:** la base de producción tiene `0` productos, así que el catálogo
  público sigue vacío hasta cargar inventario.
- No se realizaron `commit` ni `push`.

---

## 2026-12-01 — Catálogo de ejemplo y encargado nuevo en producción

- **Qué:** se cargaron **6 productos de ejemplo** (dos cartas sueltas, dos
  productos sellados y dos accesorios) en la base de producción y se creó el
  usuario `encargado2@tienda.local` con rol `encargado` y una contraseña
  permanente.
- **Por qué:** el catálogo público estaba vacío y no se conocía la contraseña del
  encargado original. Así el cliente ya ve inventario y se puede probar el visor
  3D en la URL pública.
- **Archivos:** base `data/tienda.db` del VPS (no se versiona). La contraseña se
  guardó fuera del repositorio, en el equipo local; no se escribe aquí.
- **Estado:** completado.
- **Respaldo previo:** `/var/backups/tienda-cartas/tienda-pre-seed-20261202-000927.db`.
- **Verificación:** el login por API responde `200` y `/api/products` devuelve
  los 6 productos; el usuario nuevo figura con rol `encargado`. El script de
  carga se eliminó del servidor después de ejecutarlo.
- No se realizaron `commit` ni `push`.

---

## 2026-12-01 — Reversión del fondo cinematográfico del acceso

- **Qué:** se retiró el fondo de Pokébola gigante de la pantalla de acceso y se restauró
  el diseño anterior: fondo normal del tema, cabecera opaca y el bloque de texto
  promocional visible junto al formulario en dos columnas. Se eliminaron del CSS las
  reglas `.acceso-fondo`, `.acceso-pokebola`, sus variantes del tema `clinica` y los
  ajustes `body:has(#vista-login ...)`, y se quitó el contenedor del fondo del HTML.
- **Por qué:** el usuario rechazó el resultado («se ve horrible» y le faltaba el texto
  que se había ocultado) y pidió volver a como estaba antes.
- **Archivos:** `index.html`, `css/styles.css`, `bitacora.md`.
- **Estado:** revertido en local; no se desplegó ningún cambio del fondo al VPS.
- **Verificación:** el acceso vuelve a mostrar el texto y el formulario en su rejilla de
  dos columnas, sin desbordamiento horizontal y sin errores de JavaScript.
- No se realizaron `commit` ni `push`.

---

## 2026-12-01 — Fondo del acceso con imagen

- **Qué:** la pantalla de acceso usa como fondo la imagen `Dark Smoky Emblem
  Wallpaper.png` (emblema ahumado a la izquierda, resto negro), copiada a
  `assets/img/fondo-acceso.png`. La imagen se aplica como fondo del `body` mientras se
  ve el acceso, fija, con `cover` y alineada a la izquierda: queda detrás de la
  cabecera, el texto y el formulario, sin taparlos. Se eliminaron el fondo CSS de
  Pokébola (`.login-background`, `.background-art`, `.pokeball`) y los bloques que se
  habían añadido antes.
- **Por qué:** el usuario pidió borrar la Pokébola dibujada con CSS y dejar solo una
  imagen de fondo, sin superponerse al contenido.
- **Archivos:** `assets/img/fondo-acceso.png` (nuevo), `css/styles.css` (sección
  «Acceso»), `index.html` (sin el contenedor del fondo), `README.md`, `CLAUDE.md`,
  `bitacora.md`.
- **Decisión:** el emblema ocupa la parte izquierda de la imagen, por eso
  `background-position: left center` deja libre la zona derecha del formulario. En el
  tema `clinica` se mantiene el fondo crema del acceso, ya que un fondo negro con texto
  oscuro no contrastaría.
- **Estado:** completado en local; pendiente de desplegar al VPS.
- **Verificación:** el navegador carga `/assets/img/fondo-acceso.png`; la franja
  izquierda queda iluminada y la derecha casi en negro, el texto y el formulario se
  muestran encima sin desbordamiento horizontal ni errores de JavaScript.
- No se realizaron `commit` ni `push`.

---

## 2026-12-01 — Despliegue del fondo del acceso a producción

- **Qué:** se subieron a producción `index.html`, `css/styles.css`,
  `assets/img/fondo-acceso.png`, `README.md`, `CLAUDE.md` y `bitacora.md`. La pantalla de
  acceso ya muestra la imagen del emblema ahumado como fondo fijo detrás del contenido.
- **Por qué:** el usuario aprobó el resultado («quedó vergas») y pidió subirlo al servidor.
- **Respaldo previo:** `/var/backups/tienda-cartas/pre-fondo-imagen-20261202-033103`
  (index, CSS, assets, README, CLAUDE y bitácora anteriores).
- **Método:** copia a `/tmp/deploy-fondo` y `install -o tienda -g tienda -m 644` en
  `/var/www/tienda-cartas`; después se borró el directorio temporal.
- **Verificación:** los MD5 del VPS coinciden con los locales; el servicio
  `tienda-cartas` sigue activo; `GET /` responde `200` y ya no incluye
  `login-background`; `GET /css/styles.css` responde `200` y contiene `fondo-acceso`;
  `GET /assets/img/fondo-acceso.png` responde `200` con `image/png` y `825478` bytes. En
  el navegador la URL pública aplica la imagen con `cover` alineada a la izquierda, sin
  errores de consola ni desbordamiento.
- **Pendiente:** no se reinició el servicio porque solo cambiaron archivos estáticos.
- No se realizaron `commit` ni `push`.

---

## 2026-12-03 — Imágenes de productos y cartas originales de TCGdex

- **Qué:** el catálogo y el visor 3D ya muestran una foto por producto. Se añadió la
  columna `products.imagen`, el campo «Imagen» en el formulario de registro y el soporte
  de imagen en las tarjetas del catálogo. Las cartas sueltas (Charizard ex y Pikachu ex)
  usan las imágenes originales descargadas de TCGdex; los productos cerrados, el tapete y
  las fundas conservan sus fotos de tienda.
- **Por qué:** el usuario pidió que los artículos fueran visibles con la imagen de la
  carta y que solo se cambiaran los artículos que son cartas.
- **Backend:** `db/schema.sql` declara `imagen TEXT`; `init_db` agrega la columna si falta;
  `image_field` valida rutas `assets/...` o URL `http(s)`; el alta (`POST`) y la
  actualización (`PATCH`) aceptan el campo. Se rechazan valores como `javascript:`.
- **Frontend:** `js/main.js` pinta `product-card__img` cuando hay imagen y usa la foto como
  cara frontal del visor 3D (`carta-3d--imagen`); `css/styles.css` ajusta ambos estados en
  los temas `oscuro` y `clinica`.
- **Imágenes:** `assets/img/productos/charizard-ex.png` y `pikachu-ex.png` son las cartas
  originales de TCGdex (`sv03-223` y `sv08-238`, 600×825). El resto de fotos
  (`sobre-escarlata-purpura.jpg`, `etb-corona-zenith.jpg`, `tapete-charizard.jpg`,
  `fundas-matte-100.jpg`) se mantienen sin cambios.
- **Despliegue:** respaldos `/var/backups/tienda-cartas/pre-imagenes-20261202-035425`
  (código, assets y base) y `/var/backups/tienda-cartas/pre-tcgdex-20261203-082357`
  (cartas anteriores). Se subieron `server.py`, `index.html`, `css/styles.css`,
  `js/main.js`, `db/schema.sql` y las fotos; se reinició `tienda-cartas` para aplicar la
  migración y quedó `active`.
- **Verificación:** los MD5 del VPS coinciden con los locales; `/api/products` devuelve las
  seis rutas de imagen; las seis imágenes responden `200` con su `Content-Type`; en el
  navegador las tarjetas cargan con sus fotos (600×825 en las cartas), el visor 3D usa la
  imagen como frente y no hay errores de consola ni desbordamiento horizontal.
- No se realizaron `commit` ni `push`.

---

## 2026-12-03 — Limpieza de productos de prueba en producción

- **Qué:** se eliminaron 17 productos duplicados llamados «Miguelito ex» (ids 7 a 23) que
  se habían creado por pruebas del formulario de registro.
- **Por qué:** el usuario pidió borrarlos. Antes de eliminar se comprobó que no tuvieran
  ventas ni apartados asociados (0 y 0).
- **Respaldo:** `/var/backups/tienda-cartas/tienda-pre-borrar-miguelito-20261203-082649.db`.
- **Verificación:** el catálogo de producción quedó con los 6 productos reales (Charizard
  ex, Pikachu ex, Sobre Escarlata y Púrpura, Elite Trainer Box Corona Zenith, Tapete de
  juego Charizard y Fundas Matte 100 uds.) y el servicio sigue `active`.
- No se realizaron `commit` ni `push`.

---

## 2026-12-03 — Reporte en GitHub y diagramas en su propia carpeta

- **Qué:** se subió el reporte técnico (`informe/reporte.tex` y `informe/reporte.pdf`) a
  GitHub (`origin/main`, commits `d22c585` «informe» y `4271dcc` «diagramas»). Después,
  los cuatro diagramas que usa el reporte se movieron a una carpeta dedicada en la raíz,
  `diagramas/`, y `\graphicspath` apunta a ella (`{../diagramas/}{diagramas/}`). El PDF se
  recompiló con `pdflatex` (dos pasadas, 27 páginas).
- **Por qué:** el repositorio remoto tenía el `.tex` sin las figuras y no se podía
  compilar; el usuario pidió una carpeta para los diagramas, fuera de `informe/`.
- **Archivos:** `diagramas/` (nuevo: `diagrama.png`, `diagrama-4.png`,
  `diagrama-de-estados.png`, `cd.png`), `informe/reporte.tex`, `informe/reporte.pdf`,
  `README.md`, `CLAUDE.md`, `bitacora.md`.
- **Estado:** `informe/` (fuente y PDF) y `diagramas/` publicados en `main`; el resto del
  proyecto sigue sin `commit`. Producción no cambia: la página no usa esos PNG.
- **Verificación:** `pdflatex -interaction=nonstopmode -halt-on-error` termina sin errores
  ni figuras faltantes; el PDF conserva 27 páginas y un tamaño equivalente al anterior.

