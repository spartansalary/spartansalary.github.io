/* Tema antes de pintar, para que no parpadee. */
(function () { try {
  var p = JSON.parse(localStorage.getItem('ss_pref') || '{}'), t = p.tema || 'noche';
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'dia' : 'noche';
  var h = document.documentElement; h.dataset.tema = t; if (p.acento) h.dataset.acento = p.acento; if (p.letra) h.dataset.letra = p.letra; if (p.fuente) h.dataset.fuente = p.fuente;
} catch (e) {} })();
