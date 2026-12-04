// Aplica el tema guardado antes de pintar la página para evitar destellos.
try {
  document.documentElement.dataset.theme = localStorage.getItem('tienda-tema') || 'oscuro';
} catch (_) {
  document.documentElement.dataset.theme = 'oscuro';
}
