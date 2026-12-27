/* Tema antes de pintar, para que no parpadee. */
(function () { try {
  // Color de la marca (casco, botón de ingreso, pantalla de carga): 'verde' como Finance o 'rojo' como el ícono nuevo.
  var MARCA = 'verde';
  var p = JSON.parse(localStorage.getItem('ss_pref') || '{}'), t = p.tema || 'noche', h = document.documentElement;
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'dia' : 'noche';
  h.dataset.tema = t; h.dataset.marca = localStorage.getItem('ss_marca') || MARCA;
  if (p.acento) h.dataset.acento = p.acento;
  if (/^(poppins|lora|mono)$/.test(p.fuente || '')) {
    h.dataset.fuente = p.fuente;
    var l = document.createElement('link'); l.id = 'fuentesWeb'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Lora:wght@400;500;600;700&family=Poppins:wght@400;500;600;700;800&family=Roboto+Mono:wght@400;500;600;700&display=swap';
    document.head.appendChild(l);
  }
} catch (e) {} })();

// al recargar con la sesión abierta y datos guardados no se muestra la pantalla de carga (la app pinta lo último al instante)
try { if ((sessionStorage.getItem('ss_ses') || localStorage.getItem('ss_ses')) && (sessionStorage.getItem('ss_datos') || localStorage.getItem('ss_datos'))) document.documentElement.classList.add('rapido'); } catch (_) { }
