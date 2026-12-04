const state = {
  user: null,
  panel: 'resumen',
  productos: [],
  pollId: null,
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const PANELS = {
  cliente: [
    { id: 'resumen', label: 'Resumen' },
    { id: 'catalogo', label: 'Inventario' },
    { id: 'apartados', label: 'Mis apartados' },
    { id: 'preventas', label: 'Preventas' },
    { id: 'eventos', label: 'Eventos' },
  ],
  encargado: [
    { id: 'resumen', label: 'Resumen' },
    { id: 'catalogo', label: 'Inventario' },
    { id: 'apartados', label: 'Apartados' },
    { id: 'productos', label: 'Productos' },
    { id: 'ventas', label: 'Ventas' },
    { id: 'preventas', label: 'Preventas' },
    { id: 'eventos', label: 'Eventos' },
    { id: 'reportes', label: 'Reportes' },
    { id: 'actividad', label: 'Actividad' },
  ],
};

const TIPO_LABELS = {
  cerrado: 'Producto cerrado',
  suelta: 'Carta suelta',
  otro: 'Otro producto',
};

// Comunicación con la API --------------------------------------------------

async function api(path, options = {}) {
  const config = { credentials: 'same-origin', method: options.method || 'GET' };
  const headers = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    config.body = JSON.stringify(options.body);
  }
  config.headers = headers;
  const response = await fetch(path, config);
  let data = {};
  try {
    data = await response.json();
  } catch (_) {
    data = {};
  }
  if (!response.ok) {
    throw new Error(data.error || `Error ${response.status}`);
  }
  return data;
}

let toastTimer = null;

function toast(message, isError = false) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.toggle('toast--error', isError);
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 3500);
}

function showError(id, message) {
  const element = $(id);
  element.textContent = message || '';
  element.hidden = !message;
}

const money = (value) => `$${Number(value || 0).toLocaleString('es-MX', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;
const shortDate = (value) => String(value || '').slice(0, 10);

function formValues(form) {
  const values = {};
  new FormData(form).forEach((value, key) => { values[key] = String(value).trim(); });
  return values;
}

// Utilidades de DOM --------------------------------------------------------

function buildTable(headers, rows) {
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  headers.forEach((text) => {
    const th = document.createElement('th');
    th.textContent = text;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  rows.forEach((cells) => {
    const tr = document.createElement('tr');
    cells.forEach((cell) => {
      const td = document.createElement('td');
      if (cell instanceof Node) td.appendChild(cell);
      else td.textContent = cell === null || cell === undefined ? '—' : String(cell);
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  if (rows.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = headers.length;
    td.textContent = 'No hay registros todavía.';
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  return table;
}

function setTable(selector, headers, rows) {
  $(selector).replaceChildren(buildTable(headers, rows));
}

function stateBadge(value) {
  const span = document.createElement('span');
  span.className = `state state--${value}`;
  span.textContent = value;
  return span;
}

function stockBadge(quantity) {
  const span = document.createElement('span');
  span.className = `stock ${quantity === 0 ? 'stock--out' : quantity < 5 ? 'stock--low' : 'stock--ok'}`;
  span.textContent = quantity === 0 ? 'Agotado' : `${quantity} disponibles`;
  return span;
}

function actionButton(label, action, id, small = true) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `button button--secondary${small ? ' button--small' : ''}`;
  button.textContent = label;
  button.dataset.accion = action;
  button.dataset.id = id;
  return button;
}

function urlImagen(value) {
  return typeof value === 'string' && /^(assets\/|https?:\/\/)/i.test(value) ? value : '';
}

// Sesión y navegación ------------------------------------------------------

async function init() {
  attachListeners();
  actualizarBotonTema();
  updateYear();

  try {
    const data = await api('/api/auth/me');
    showApp(data.user);
  } catch (_) {
    showLogin();
  }
}

const TEMAS_POR_ROL = { encargado: 'oscuro', cliente: 'clinica', acceso: 'oscuro' };
const TEMAS = new Set(['oscuro', 'clinica']);

function temaGuardado(rol) {
  try {
    const clave = rol ? `tienda-tema-${rol}` : 'tienda-tema';
    const valor = localStorage.getItem(clave);
    return TEMAS.has(valor) ? valor : null;
  } catch (_) {
    return null;
  }
}

function actualizarBotonTema() {
  const boton = $('#btn-tema');
  if (!boton) return;
  const esOscuro = document.documentElement.dataset.theme !== 'clinica';
  boton.textContent = esOscuro ? 'Tema claro' : 'Tema oscuro';
  boton.setAttribute('aria-label', esOscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
}

function aplicarTema(rol) {
  const tema = temaGuardado(rol) || TEMAS_POR_ROL[rol] || 'oscuro';
  document.documentElement.dataset.theme = tema;
  try { localStorage.setItem('tienda-tema', tema); } catch (_) { /* almacenamiento no disponible */ }
  actualizarBotonTema();
}

function alternarTema() {
  const actual = document.documentElement.dataset.theme === 'clinica' ? 'oscuro' : 'clinica';
  document.documentElement.dataset.theme = actual;
  try {
    localStorage.setItem('tienda-tema', actual);
    localStorage.setItem(`tienda-tema-${state.user ? state.user.rol : 'acceso'}`, actual);
  } catch (_) { /* almacenamiento no disponible */ }
  actualizarBotonTema();
}

function configurarHero(user) {
  const titulo = $('#hero-titulo');
  const esEncargado = user.rol === 'encargado';
  $('#hero-eyebrow').textContent = esEncargado
    ? 'Panel de control'
    : 'Cartas TCG · Sellado · Preventas';
  $('#hero-texto').textContent = esEncargado
    ? 'Existencias, ventas y calendario del sistema en un solo lugar.'
    : 'Explora el inventario, aparta tus preventas y paga al recogerlas.';

  titulo.replaceChildren();
  if (esEncargado) {
    titulo.append('Hola, ');
    const span = document.createElement('span');
    span.id = 'saludo-nombre';
    span.textContent = user.nombre;
    titulo.append(span);
  } else {
    titulo.textContent = 'Tu próxima carta está aquí.';
  }
}

function showLogin() {
  aplicarTema('acceso');
  state.user = null;
  $('#vista-login').hidden = false;
  $('#vista-app').hidden = true;
  delete $('#vista-app').dataset.rol;
  $('#nav-principal').hidden = true;
  $('#session').hidden = true;
  $$('.panel, #panel-resumen').forEach((panel) => { panel.hidden = true; });
  clearInterval(state.pollId);
}

function showApp(user) {
  aplicarTema(user.rol);
  state.user = user;
  $('#vista-login').hidden = true;
  $('#vista-app').hidden = false;
  $('#vista-app').dataset.rol = user.rol;
  $('#nav-principal').hidden = false;
  $('#session').hidden = false;
  $('#usuario-nombre').textContent = user.nombre;
  configurarHero(user);
  const badge = $('#usuario-rol');
  badge.textContent = user.rol;
  badge.className = `badge badge--${user.rol}`;

  const isManager = user.rol === 'encargado';
  $('#form-preventa').hidden = !isManager;
  $('#form-evento').hidden = !isManager;
  $('#btn-nuevo-apartado').hidden = isManager;
  $('#apartados-desc').textContent = isManager
    ? 'Todas las reservas de los clientes. Puedes confirmarlas o cancelarlas.'
    : 'Tus reservas con pago adelantado.';

  renderPanelTabs();
  selectPanel('resumen');
  clearInterval(state.pollId);
  state.pollId = setInterval(() => {
    if (state.panel === 'catalogo' || state.panel === 'resumen') {
      loadProducts(true).catch(() => {});
    }
  }, 15000);
}

function renderPanelTabs() {
  const container = $('#panel-tabs');
  container.replaceChildren();
  PANELS[state.user.rol].forEach((item) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `panel-tab${item.id === state.panel ? ' is-active' : ''}`;
    button.textContent = item.label;
    button.dataset.panel = item.id;
    container.appendChild(button);
  });
}

function selectPanel(id) {
  const allowed = PANELS[state.user.rol].some((item) => item.id === id);
  state.panel = allowed ? id : 'resumen';
  $$('.panel, #panel-resumen').forEach((panel) => {
    panel.hidden = panel.id !== `panel-${state.panel}`;
  });
  $$('.panel-tab').forEach((tab) => {
    tab.classList.toggle('is-active', tab.dataset.panel === state.panel);
  });
  loadPanel(state.panel);
}

async function loadPanel(id) {
  const loaders = {
    resumen: loadResumen,
    catalogo: loadProducts,
    apartados: loadReservations,
    productos: loadAdminProducts,
    ventas: loadSales,
    preventas: loadPresales,
    eventos: loadEvents,
    reportes: loadReport,
    actividad: loadActivity,
  };
  try {
    await loaders[id]();
  } catch (error) {
    toast(error.message, true);
  }
}

// Carga de datos -----------------------------------------------------------

async function ensureProducts() {
  if (state.productos.length === 0) await loadProducts(true);
  return state.productos;
}

async function loadProducts(silent = false) {
  const data = await api('/api/products');
  state.productos = data.productos;
  renderCatalog();
  updateProductSelects();
  if (!silent) updateStatsFromProducts();
}

function sincronizarChips() {
  const tipo = $('#filtro-tipo').value;
  $$('#chips-tipo .chip').forEach((chip) => {
    chip.classList.toggle('is-active', chip.dataset.tipo === tipo);
    chip.setAttribute('aria-pressed', String(chip.dataset.tipo === tipo));
  });
}

function renderCatalog() {
  const query = $('#filtro-busqueda').value.toLowerCase().trim();
  const tipo = $('#filtro-tipo').value;
  const filtered = state.productos.filter((product) => {
    const matchesTipo = !tipo || product.tipo === tipo;
    const text = `${product.nombre} ${product.tipo_juego || ''} ${product.set_name || ''} ${product.categoria || ''}`.toLowerCase();
    return matchesTipo && (!query || text.includes(query));
  });

  const container = $('#lista-productos');
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'No hay productos que coincidan con el filtro.';
    container.replaceChildren(empty);
    return;
  }

  container.replaceChildren(...filtered.map((product) => {
    const card = document.createElement('article');
    card.className = 'product-card';
    const title = document.createElement('h3');
    title.className = 'product-card__title';
    title.textContent = product.nombre;
    const metaParts = [TIPO_LABELS[product.tipo], product.categoria, product.tipo_juego, product.set_name, product.rareza, product.condicion].filter(Boolean);
    const meta = document.createElement('p');
    meta.className = 'product-card__meta';
    meta.textContent = metaParts.join(' · ');
    const footer = document.createElement('div');
    footer.className = 'product-card__footer';
    const price = document.createElement('span');
    price.className = 'price';
    price.textContent = money(product.precio_venta);
    footer.append(price, stockBadge(product.cantidad));
    const media = document.createElement('button');
    media.type = 'button';
    media.className = `product-card__media product-card__media--${product.tipo}`;
    media.dataset.accion = 'ver';
    media.dataset.id = product.id;
    media.setAttribute('aria-label', `Ver ${product.nombre} en 3D`);
    const badge = document.createElement('span');
    badge.className = 'product-card__badge';
    badge.textContent = '3D';
    badge.setAttribute('aria-hidden', 'true');
    const imagen = urlImagen(product.imagen);
    if (imagen) {
      media.classList.add('product-card__media--imagen');
      const img = document.createElement('img');
      img.className = 'product-card__img';
      img.src = imagen;
      img.alt = product.nombre;
      img.loading = 'lazy';
      media.append(img);
    } else {
      const glyph = document.createElement('span');
      glyph.className = 'product-card__glyph';
      glyph.textContent = product.tipo === 'suelta' ? 'Carta' : product.tipo === 'cerrado' ? 'Sellado' : 'Accesorio';
      media.append(glyph);
    }
    media.append(badge);
    card.append(media, title, meta, footer);

    card.appendChild(actionButton('Ver en 3D', 'ver', product.id));
    if (state.user.rol === 'cliente' && product.cantidad > 0) {
      card.appendChild(actionButton('Apartar', 'apartar', product.id));
    } else if (state.user.rol === 'encargado') {
      card.appendChild(actionButton('Editar', 'editar', product.id));
    }
    return card;
  }));
}

// Visor 3D de carta --------------------------------------------------------

const GLIFOS_CARTA = { suelta: 'CARTA', cerrado: 'SELLADO', otro: 'ACCESORIO' };

const carta3d = {
  rx: -18,
  ry: 0,
  zoom: 1,
  panX: 0,
  panY: 0,
  puntero: null,
  ultimoX: 0,
  ultimoY: 0,
  vx: 0,
  vy: 0,
  inercia: 0,
  temporizador: 0,
};

function limitar(valor, minimo, maximo) {
  return Math.min(maximo, Math.max(minimo, valor));
}

function aplicarCarta() {
  const carta = $('#carta-3d');
  if (!carta) return;
  carta.style.transform = `translate3d(${carta3d.panX}px, ${carta3d.panY}px, 0) rotateX(${carta3d.rx}deg) rotateY(${carta3d.ry}deg) scale(${carta3d.zoom})`;

  const giro = carta3d.ry % 360;
  const luzX = 50 + limitar(giro * 0.55, -42, 42);
  const luzY = 34 - limitar(carta3d.rx * 0.7, -30, 30);
  carta.style.setProperty('--luz-x', `${luzX}%`);
  carta.style.setProperty('--luz-y', `${luzY}%`);
  carta.style.setProperty('--holo-x', `${50 + giro * 1.2}%`);
  carta.style.setProperty('--holo-y', `${50 - carta3d.rx * 1.1}%`);
  carta.style.setProperty('--holo-tono', `${giro * 1.6}deg`);
  carta.style.setProperty('--holo-opacidad', String(0.16 + Math.min(0.4, Math.abs(giro) / 150)));
  carta.style.setProperty('--luz-opacidad', String(0.2 + Math.min(0.38, Math.abs(giro) / 230)));

  const escena = $('#carta-escena');
  if (escena) {
    escena.style.setProperty('--sombra-escala', String(1 - Math.min(0.5, Math.abs(giro) / 220)));
    escena.style.setProperty('--sombra-opacidad', String(0.55 - Math.min(0.28, Math.abs(giro) / 260)));
  }
}

function animarCarta() {
  const escena = $('#carta-escena');
  if (!escena) return;
  escena.classList.add('is-animando');
  clearTimeout(carta3d.temporizador);
  carta3d.temporizador = setTimeout(() => escena.classList.remove('is-animando'), 460);
}

function detenerInerciaCarta() {
  if (carta3d.inercia) cancelAnimationFrame(carta3d.inercia);
  carta3d.inercia = 0;
}

function reiniciarCarta(animar = true) {
  detenerInerciaCarta();
  Object.assign(carta3d, { rx: -18, ry: 0, zoom: 1, panX: 0, panY: 0, vx: 0, vy: 0 });
  const escena = $('#carta-escena');
  if (escena) escena.classList.remove('is-agarrando', 'is-moviendo');
  if (animar) {
    animarCarta();
  } else if (escena) {
    escena.classList.remove('is-animando');
  }
  aplicarCarta();
}

function girarCarta(grados) {
  detenerInerciaCarta();
  carta3d.ry += grados;
  animarCarta();
  aplicarCarta();
}

function iniciarInerciaCarta() {
  const escena = $('#carta-escena');
  if (!escena) return;
  detenerInerciaCarta();
  escena.classList.add('is-agarrando');
  const paso = () => {
    carta3d.ry += carta3d.vx;
    carta3d.rx = limitar(carta3d.rx + carta3d.vy, -80, 80);
    carta3d.vx *= 0.92;
    carta3d.vy *= 0.92;
    aplicarCarta();
    if (Math.abs(carta3d.vx) > 0.08 || Math.abs(carta3d.vy) > 0.08) {
      carta3d.inercia = requestAnimationFrame(paso);
    } else {
      carta3d.inercia = 0;
      escena.classList.remove('is-agarrando');
    }
  };
  carta3d.inercia = requestAnimationFrame(paso);
}

function pintarCarta(producto) {
  const carta = $('#carta-3d');
  if (!carta) return;
  carta.dataset.tipo = producto.tipo;
  const imagen = urlImagen(producto.imagen);
  carta.classList.toggle('carta-3d--imagen', Boolean(imagen));
  const frente = carta.querySelector('.carta-3d__cara--frente');
  if (frente) frente.style.backgroundImage = imagen ? `url("${imagen}")` : '';
  $('#carta-nombre').textContent = producto.nombre;
  $('#carta-tipo-cara').textContent = TIPO_LABELS[producto.tipo] || 'Producto';
  $('#carta-glifo').textContent = GLIFOS_CARTA[producto.tipo] || 'TCG';
  $('#carta-precio').textContent = money(producto.precio_venta);
  const detalle = [producto.tipo_juego, producto.set_name, producto.categoria, producto.rareza, producto.condicion]
    .filter(Boolean)
    .join(' · ');
  $('#carta-detalle').textContent = detalle || 'Producto de la tienda';
  $('#carta-titulo').textContent = producto.nombre;
  $('#carta-tipo').textContent = TIPO_LABELS[producto.tipo] || 'Producto';
  $('#carta-meta').textContent = [producto.set_name, producto.rareza, producto.condicion, producto.categoria]
    .filter(Boolean)
    .join(' · ');
}

function abrirCarta(id) {
  const producto = state.productos.find((item) => String(item.id) === String(id));
  const dialogo = $('#dialogo-carta');
  if (!producto || !dialogo) return;
  pintarCarta(producto);
  reiniciarCarta(false);
  if (!dialogo.open) dialogo.showModal();
  $('#carta-escena').focus({ preventScroll: true });
}

function configurarVisorCarta() {
  const escena = $('#carta-escena');
  const dialogo = $('#dialogo-carta');
  if (!escena || !dialogo) return;

  escena.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.button !== 2) return;
    event.preventDefault();
    detenerInerciaCarta();
    carta3d.puntero = event.button === 2 ? 'mover' : 'girar';
    carta3d.ultimoX = event.clientX;
    carta3d.ultimoY = event.clientY;
    carta3d.vx = 0;
    carta3d.vy = 0;
    clearTimeout(carta3d.temporizador);
    escena.classList.remove('is-animando');
    escena.classList.add('is-agarrando');
    escena.classList.toggle('is-moviendo', carta3d.puntero === 'mover');
    try { escena.setPointerCapture(event.pointerId); } catch (_) { /* puntero sintético */ }
  });

  escena.addEventListener('pointermove', (event) => {
    if (!carta3d.puntero) return;
    const dx = event.clientX - carta3d.ultimoX;
    const dy = event.clientY - carta3d.ultimoY;
    carta3d.ultimoX = event.clientX;
    carta3d.ultimoY = event.clientY;
    if (carta3d.puntero === 'mover') {
      carta3d.panX = limitar(carta3d.panX + dx, -180, 180);
      carta3d.panY = limitar(carta3d.panY + dy, -140, 140);
    } else {
      carta3d.ry += dx * 0.45;
      carta3d.rx = limitar(carta3d.rx - dy * 0.35, -80, 80);
      carta3d.vx = dx * 0.45;
      carta3d.vy = -dy * 0.35;
    }
    aplicarCarta();
  });

  const soltar = (event) => {
    if (!carta3d.puntero) return;
    const modo = carta3d.puntero;
    carta3d.puntero = null;
    escena.classList.remove('is-moviendo');
    if (escena.hasPointerCapture(event.pointerId)) escena.releasePointerCapture(event.pointerId);
    if (modo === 'girar' && (Math.abs(carta3d.vx) > 0.4 || Math.abs(carta3d.vy) > 0.4)) {
      iniciarInerciaCarta();
    } else {
      escena.classList.remove('is-agarrando');
    }
  };
  escena.addEventListener('pointerup', soltar);
  escena.addEventListener('pointercancel', soltar);

  escena.addEventListener('contextmenu', (event) => event.preventDefault());

  escena.addEventListener('wheel', (event) => {
    event.preventDefault();
    const factor = Math.exp(-event.deltaY * 0.0014);
    carta3d.zoom = limitar(carta3d.zoom * factor, 0.55, 2.6);
    aplicarCarta();
  }, { passive: false });

  escena.addEventListener('dblclick', () => girarCarta(180));

  escena.addEventListener('keydown', (event) => {
    const tecla = event.key;
    let cambio = false;
    if (tecla === 'ArrowLeft') { carta3d.ry -= 12; cambio = true; }
    else if (tecla === 'ArrowRight') { carta3d.ry += 12; cambio = true; }
    else if (tecla === 'ArrowUp') { carta3d.rx = limitar(carta3d.rx - 8, -80, 80); cambio = true; }
    else if (tecla === 'ArrowDown') { carta3d.rx = limitar(carta3d.rx + 8, -80, 80); cambio = true; }
    else if (tecla === '+' || tecla === '=') { carta3d.zoom = limitar(carta3d.zoom + 0.15, 0.55, 2.6); cambio = true; }
    else if (tecla === '-' || tecla === '_') { carta3d.zoom = limitar(carta3d.zoom - 0.15, 0.55, 2.6); cambio = true; }
    else if (tecla === 'r' || tecla === 'R') { reiniciarCarta(); event.preventDefault(); return; }
    else if (tecla === ' ' || tecla === 'f' || tecla === 'F') { girarCarta(180); event.preventDefault(); return; }
    if (cambio) {
      event.preventDefault();
      animarCarta();
      aplicarCarta();
    }
  });

  dialogo.addEventListener('close', () => {
    detenerInerciaCarta();
    clearTimeout(carta3d.temporizador);
    carta3d.puntero = null;
    escena.classList.remove('is-agarrando', 'is-moviendo', 'is-animando');
  });

  dialogo.addEventListener('click', (event) => {
    if (event.target === dialogo) dialogo.close();
  });

  $$('[data-carta]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.carta === 'reset') reiniciarCarta();
      if (button.dataset.carta === 'girar') girarCarta(180);
    });
  });
}

function updateProductSelects() {
  const saleSelect = $('#venta-producto');
  const available = state.productos.filter((product) => product.cantidad > 0);
  saleSelect.replaceChildren(...available.map((product) => {
    const option = document.createElement('option');
    option.value = product.id;
    option.textContent = `${product.nombre} (${product.cantidad}) — ${money(product.precio_venta)}`;
    return option;
  }));

  const apartadoSelect = $('#apartado-producto');
  apartadoSelect.replaceChildren(...available.map((product) => {
    const option = document.createElement('option');
    option.value = product.id;
    option.textContent = `${product.nombre} (${product.cantidad} disponibles)`;
    return option;
  }));
}

async function loadAdminProducts() {
  await loadProducts(true);
  const rows = state.productos.map((product) => {
    const detail = [product.tipo_juego, product.set_name, product.categoria, product.rareza, product.condicion].filter(Boolean).join(' · ');
    return [
      product.id,
      product.nombre,
      TIPO_LABELS[product.tipo],
      detail || '—',
      money(product.precio_venta),
      product.cantidad,
      actionButton('Editar', 'editar', product.id),
    ];
  });
  setTable('#lista-admin-productos', ['ID', 'Nombre', 'Tipo', 'Detalles', 'Precio', 'Stock', ''], rows);
}

async function loadReservations() {
  const data = await api('/api/reservations');
  const rows = data.apartados.map((item) => {
    const productoTexto = state.user.rol === 'encargado' && item.cliente
      ? `${item.producto} — ${item.cliente}`
      : item.producto;
    const cells = [
      item.id,
      productoTexto,
      item.cantidad,
      money(item.pago_adelantado),
      shortDate(item.fecha_entrega),
      stateBadge(item.estado),
    ];
    if (state.user.rol === 'encargado') {
      const select = document.createElement('select');
      ['pendiente', 'confirmado', 'cancelado'].forEach((optionValue) => {
        const option = document.createElement('option');
        option.value = optionValue;
        option.textContent = optionValue;
        option.selected = optionValue === item.estado;
        select.appendChild(option);
      });
      select.dataset.apartado = item.id;
      cells.push(select);
    }
    return cells;
  });
  const headers = state.user.rol === 'encargado'
    ? ['ID', 'Producto', 'Cant.', 'Adelanto', 'Entrega', 'Estado', 'Cambiar estado']
    : ['ID', 'Producto', 'Cant.', 'Adelanto', 'Entrega', 'Estado'];
  setTable('#lista-apartados', headers, rows);
}

async function loadPresales() {
  const data = await api('/api/presales');
  const rows = data.preventas.map((item) => {
    const cells = [
      item.nombre,
      item.tipo_juego || '—',
      item.set_name || '—',
      shortDate(item.fecha_llegada),
      money(item.precio_preventa),
      stateBadge(item.estado),
    ];
    if (state.user.rol === 'encargado') {
      const select = document.createElement('select');
      ['abierta', 'cerrada'].forEach((optionValue) => {
        const option = document.createElement('option');
        option.value = optionValue;
        option.textContent = optionValue;
        option.selected = optionValue === item.estado;
        select.appendChild(option);
      });
      select.dataset.preventa = item.id;
      cells.push(select);
    }
    return cells;
  });
  const headers = state.user.rol === 'encargado'
    ? ['Producto', 'Juego', 'Set', 'Llegada', 'Precio', 'Estado', 'Cambiar estado']
    : ['Producto', 'Juego', 'Set', 'Llegada', 'Precio', 'Estado'];
  setTable('#lista-preventas', headers, rows);
}

async function loadEvents() {
  const data = await api('/api/events');
  const rows = data.eventos.map((item) => [
    item.nombre,
    shortDate(item.fecha),
    item.lugar || '—',
    item.descripcion || '—',
  ]);
  setTable('#lista-eventos', ['Evento', 'Fecha', 'Lugar', 'Descripción'], rows);
}

async function loadSales() {
  await ensureProducts();
  const data = await api('/api/sales');
  const rows = data.ventas.map((item) => [
    item.id,
    item.producto,
    item.cantidad,
    money(item.precio_unit),
    money(item.total),
    shortDate(item.fecha),
    item.encargado,
  ]);
  setTable('#lista-ventas', ['ID', 'Producto', 'Cant.', 'Unitario', 'Total', 'Fecha', 'Encargado'], rows);
}

async function loadReport() {
  const data = await api('/api/reports/weekly');
  const stats = [
    { value: data.resumen.ventas, label: 'Ventas en 7 días' },
    { value: money(data.resumen.total), label: 'Total vendido' },
  ];
  $('#reporte-resumen').replaceChildren(...stats.map((item) => {
    const div = document.createElement('div');
    div.className = 'stat';
    const value = document.createElement('span');
    value.className = 'stat__value';
    value.textContent = item.value;
    const label = document.createElement('span');
    label.className = 'stat__label';
    label.textContent = item.label;
    div.append(value, label);
    return div;
  }));
  setTable(
    '#reporte-dias',
    ['Día', 'Ventas', 'Total'],
    data.dias.map((row) => [row.dia, row.ventas, money(row.total)])
  );
  setTable(
    '#reporte-top',
    ['Producto', 'Unidades', 'Total'],
    data.top_productos.map((row) => [row.nombre, row.unidades, money(row.total)])
  );
}

async function loadActivity() {
  const data = await api('/api/activity');
  const rows = data.actividad.map((item) => [
    shortDate(item.fecha),
    item.cliente,
    item.accion,
    item.detalle || '—',
  ]);
  setTable('#lista-actividad', ['Fecha', 'Cliente', 'Acción', 'Detalle'], rows);
}

async function loadResumen() {
  await ensureProducts();
  const events = await api('/api/events');
  const presales = await api('/api/presales');
  const total = state.productos.reduce((sum, product) => sum + product.cantidad, 0);
  const stats = [
    { value: state.productos.length, label: 'Productos registrados' },
    { value: total, label: 'Unidades disponibles' },
    { value: presales.preventas.length, label: 'Preventas en calendario' },
    { value: events.eventos.length, label: 'Eventos' },
  ];
  if (state.user.rol === 'encargado') {
    const report = await api('/api/reports/weekly');
    stats.push({ value: money(report.resumen.total), label: 'Ventas últimos 7 días' });
  }
  $('#stats').replaceChildren(...stats.map((item) => {
    const div = document.createElement('div');
    div.className = 'stat';
    const value = document.createElement('span');
    value.className = 'stat__value';
    value.textContent = item.value;
    const label = document.createElement('span');
    label.className = 'stat__label';
    label.textContent = item.label;
    div.append(value, label);
    return div;
  }));
}

function updateStatsFromProducts() {
  if (state.panel === 'catalogo') renderCatalog();
}

// Acciones -----------------------------------------------------------------

function openApartado(productId) {
  const dialog = $('#dialogo-apartado');
  showError('#apartado-error', '');
  if (productId) $('#apartado-producto').value = productId;
  dialog.showModal();
}

function openStock(productId) {
  const product = state.productos.find((item) => String(item.id) === String(productId));
  if (!product) return;
  const form = $('#form-stock');
  form.elements.namedItem('id').value = product.id;
  form.elements.namedItem('cantidad').value = product.cantidad;
  form.elements.namedItem('precio_venta').value = product.precio_venta;
  showError('#stock-error', '');
  $('#dialogo-stock').showModal();
}

async function submitAuth(formId, endpoint, errorId) {
  const values = formValues($(formId));
  showError(errorId, '');
  try {
    const data = await api(endpoint, { method: 'POST', body: values });
    showApp(data.user);
    toast(`Bienvenido, ${data.user.nombre}.`);
  } catch (error) {
    showError(errorId, error.message);
  }
}

async function submitSimple(form, endpoint, message, onDone) {
  const values = formValues(form);
  const payload = { ...values };
  Object.keys(payload).forEach((key) => {
    if (payload[key] === '') {
      delete payload[key];
      return;
    }
    if (['cantidad', 'producto_id'].includes(key)) payload[key] = Number(payload[key]);
    if (['precio_unit', 'precio_venta', 'precio_preventa', 'pago_adelantado'].includes(key)) payload[key] = Number(payload[key]);
  });
  try {
    await api(endpoint, { method: 'POST', body: payload });
    form.reset();
    toast(message);
    if (onDone) await onDone();
  } catch (error) {
    toast(error.message, true);
  }
}

function updateProductFields() {
  const tipo = $('#producto-tipo').value;
  $$('.campo-dinamico').forEach((label) => {
    const visible = label.dataset.tipo.split(' ').includes(tipo);
    label.hidden = !visible;
    const input = label.querySelector('input, select');
    input.required = visible && (
      (tipo === 'cerrado' && ['tipo_juego', 'precio_preventa'].includes(input.name)) ||
      (tipo === 'suelta' && ['tipo_juego', 'rareza', 'condicion'].includes(input.name)) ||
      (tipo === 'otro' && input.name === 'tipo_producto')
    );
  });
}

function updateYear() {
  $('#year').textContent = new Date().getFullYear();
}

// Registro de eventos ------------------------------------------------------

function attachListeners() {
  $('#form-login').addEventListener('submit', (event) => {
    event.preventDefault();
    submitAuth('#form-login', '/api/auth/login', '#auth-error');
  });
  $('#form-register').addEventListener('submit', (event) => {
    event.preventDefault();
    submitAuth('#form-register', '/api/auth/register', '#auth-error');
  });

  $$('[data-auth]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const isRegister = tab.dataset.auth === 'register';
      $$('[data-auth]').forEach((other) => {
        const active = other === tab;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-selected', String(active));
      });
      $('#form-login').hidden = isRegister;
      $('#form-register').hidden = !isRegister;
      showError('#auth-error', '');
    });
  });

  $('#btn-logout').addEventListener('click', async () => {
    try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch (_) { /* ignore */ }
    showLogin();
    toast('Sesión cerrada.');
  });

  $('#btn-tema').addEventListener('click', alternarTema);

  $('#panel-tabs').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-panel]');
    if (tab) selectPanel(tab.dataset.panel);
  });
  $('#panel-resumen').addEventListener('click', (event) => {
    const button = event.target.closest('[data-panel]');
    if (button) selectPanel(button.dataset.panel);
  });
  $('#nav-principal').addEventListener('click', (event) => {
    const link = event.target.closest('[data-ir]');
    if (link) selectPanel(link.dataset.ir);
  });

  $('#filtro-busqueda').addEventListener('input', renderCatalog);
  $('#filtro-tipo').addEventListener('change', () => {
    sincronizarChips();
    renderCatalog();
  });
  $('#chips-tipo').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-tipo]');
    if (!chip) return;
    $('#filtro-tipo').value = chip.dataset.tipo;
    sincronizarChips();
    renderCatalog();
  });
  $('#btn-recargar').addEventListener('click', async () => {
    try { await loadProducts(); toast('Inventario actualizado.'); }
    catch (error) { toast(error.message, true); }
  });

  $('#producto-tipo').addEventListener('change', updateProductFields);
  updateProductFields();

  $('#form-producto').addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    const payload = {
      tipo: values.tipo,
      nombre: values.nombre,
      precio_venta: Number(values.precio_venta),
      cantidad: Number(values.cantidad),
    };
    ['tipo_juego', 'set_name', 'rareza', 'condicion', 'tipo_producto', 'precio_preventa', 'imagen'].forEach((key) => {
      if (values[key]) payload[key] = key === 'precio_preventa' ? Number(values[key]) : values[key];
    });
    try {
      await api('/api/products', { method: 'POST', body: payload });
      event.currentTarget.reset();
      updateProductFields();
      toast('Producto registrado.');
      await loadPanel(state.panel);
    } catch (error) {
      toast(error.message, true);
    }
  });

  $('#form-venta').addEventListener('submit', (event) => {
    event.preventDefault();
    submitSimple(event.currentTarget, '/api/sales', 'Venta registrada.', () => loadPanel('ventas'));
  });
  $('#form-preventa').addEventListener('submit', (event) => {
    event.preventDefault();
    submitSimple(event.currentTarget, '/api/presales', 'Preventa registrada.', () => loadPanel('preventas'));
  });
  $('#form-evento').addEventListener('submit', (event) => {
    event.preventDefault();
    submitSimple(event.currentTarget, '/api/events', 'Evento organizado.', () => loadPanel('eventos'));
  });

  $('#btn-nuevo-apartado').addEventListener('click', () => openApartado());

  $('#lista-productos').addEventListener('click', (event) => {
    const button = event.target.closest('[data-accion]');
    if (!button) return;
    if (button.dataset.accion === 'ver') abrirCarta(button.dataset.id);
    if (button.dataset.accion === 'apartar') openApartado(button.dataset.id);
    if (button.dataset.accion === 'editar') openStock(button.dataset.id);
  });
  $('#lista-admin-productos').addEventListener('click', (event) => {
    const button = event.target.closest('[data-accion="editar"]');
    if (button) openStock(button.dataset.id);
  });

  $('#form-apartado').addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    try {
      await api('/api/reservations', {
        method: 'POST',
        body: {
          producto_id: Number(values.producto_id),
          cantidad: Number(values.cantidad),
          pago_adelantado: Number(values.pago_adelantado),
          fecha_entrega: values.fecha_entrega,
        },
      });
      $('#dialogo-apartado').close();
      event.currentTarget.reset();
      toast('Producto apartado.');
      await loadPanel('apartados');
      await loadProducts(true);
    } catch (error) {
      showError('#apartado-error', error.message);
    }
  });

  $('#form-stock').addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    try {
      await api(`/api/products/${values.id}`, {
        method: 'PATCH',
        body: { cantidad: Number(values.cantidad), precio_venta: Number(values.precio_venta) },
      });
      $('#dialogo-stock').close();
      toast('Producto actualizado.');
      await loadPanel(state.panel);
    } catch (error) {
      showError('#stock-error', error.message);
    }
  });

  $$('[data-cerrar]').forEach((button) => {
    button.addEventListener('click', () => {
      document.getElementById(button.dataset.cerrar).close();
    });
  });

  configurarVisorCarta();

  $('#lista-apartados').addEventListener('change', async (event) => {
    const select = event.target.closest('[data-apartado]');
    if (!select) return;
    try {
      await api(`/api/reservations/${select.dataset.apartado}`, {
        method: 'PATCH',
        body: { estado: select.value },
      });
      toast('Estado del apartado actualizado.');
      await loadPanel('apartados');
      await loadProducts(true);
    } catch (error) {
      toast(error.message, true);
      await loadPanel('apartados');
    }
  });

  $('#lista-preventas').addEventListener('change', async (event) => {
    const select = event.target.closest('[data-preventa]');
    if (!select) return;
    try {
      await api(`/api/presales/${select.dataset.preventa}`, {
        method: 'PATCH',
        body: { estado: select.value },
      });
      toast('Estado de la preventa actualizado.');
    } catch (error) {
      toast(error.message, true);
      await loadPanel('preventas');
    }
  });
}

init();
