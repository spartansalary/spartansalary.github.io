/* Spartan Salary · efectos (como Finance): sonidos de la app, alertas con confeti, vibración, zumbido de pantalla,
   pantalla de carga con barra y la lluvia de código para los administradores. */
(function () {
  'use strict';
  const SS = window.SS, P = () => SS.pref;

  // ---------- preferencias de sonido y alertas (en ss_pref) ----------
  const cfg = () => {
    const p = P();
    return {
      on: p.sonidos !== false, vol: p.volumen == null ? 100 : Math.min(100, Math.max(0, +p.volumen)),
      off: p.sndOff || {}, conf: p.conf || 'n', vib: p.vibrar !== false, zumb: p.zumb !== false, alerta: p.alerta !== false
    };
  };
  SS.efCfg = cfg;

  // ---------- audio (mp3 de la carpeta sonidos/, se decodifican la primera vez) ----------
  const ARCH = ['login', 'notif', 'borrar', 'alerta', 'error', 'guardar', 'ingreso', 'tecla0', 'tecla1', 'tecla2', 'tecla3', 'tecla4'];
  const ALIAS = { toque: 'borrar' };
  const buf = {}; let actx = null, cargado = false, pend = null;
  function audio() {
    try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; if (!actx) actx = new AC(); if (actx.state === 'suspended') actx.resume(); return actx; } catch (_) { return null; }
  }
  function cargar(a) {
    if (cargado) return; cargado = true;
    ARCH.forEach(k => fetch('sonidos/' + k + '.mp3').then(r => r.arrayBuffer()).then(b => new Promise((ok, ko) => a.decodeAudioData(b, ok, ko))).then(bf => { buf[k] = bf; }).catch(() => { }));
  }
  /** Suena k (guardar, ingreso, borrar, notif, alerta, error, login, toque, tecla). forzar = aunque esté apagado (vista previa). */
  SS.snd = function (k, vol, reint, forzar, b) {
    const c = cfg();
    if (!forzar && (!c.on || c.off[k])) return;
    const a = audio(); if (!a) return;
    if (a.state !== 'running') {           // sin un toque previo el navegador no deja sonar: queda en espera
      if (k === 'tecla' || k === 'toque') return;
      pend = { k, vol, f: forzar, t: Date.now() };
      try { a.resume().then(() => { if (pend && Date.now() - pend.t < 8000) { const p = pend; pend = null; SS.snd(p.k, p.vol, 0, p.f); } }).catch(() => { }); } catch (_) { }
      return;
    }
    cargar(a);
    const bf = buf[b || ALIAS[k] || k];
    if (!bf) { if ((reint || 0) < 6) setTimeout(() => SS.snd(k, vol, (reint || 0) + 1, forzar, b), 250); return; }
    try {
      const o = a.createBufferSource(), g = a.createGain(); o.buffer = bf; g.gain.value = (vol == null ? 0.9 : vol) * c.vol / 100;
      o.connect(g); g.connect(a.destination); o.start();
    } catch (_) { }
  };
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => {
    setTimeout(() => {
      try { const a = audio(); if (a && a.state === 'running') cargar(a); } catch (_) { }
      if (pend && Date.now() - pend.t < 8000) { const p = pend; pend = null; SS.snd(p.k, p.vol, 0, p.f); }
    }, 80);
  }, { passive: true }));

  // un clic por cada tecla y un "pop" al tocar botones y tarjetas
  let tecN = 0, tapT = 0, tecT = 0;
  document.addEventListener('input', e => {
    const t = e.target, tg = (t && t.tagName) || '';
    if (!(tg === 'TEXTAREA' || (tg === 'INPUT' && !/^(checkbox|radio|range|file|color|button|submit|date|month|time)$/i.test(t.type || 'text')))) return;
    const it = e.inputType || ''; if (it && !/^(insert|delete)/.test(it)) return;
    const n = performance.now(); if (n - tecT < 25) return; tecT = n;
    let k; do { k = Math.floor(Math.random() * 5); } while (k === tecN); tecN = k;
    SS.snd('tecla', .75, 0, false, 'tecla' + k);
  }, true);
  document.addEventListener('click', e => {
    try {
      let el = e.target, ok = false;
      for (let i = 0; el && el.nodeType === 1 && i < 7 && !ok; i++, el = el.parentElement) {
        if (el.disabled || el.hasAttribute('data-sin-sonido')) return;
        if (el.classList && (el.classList.contains('cf-play') || el.classList.contains('cf-sw'))) return;
        const tg = el.tagName;
        if (tg === 'BUTTON' || tg === 'A' || tg === 'SELECT' || tg === 'SUMMARY' || tg === 'LABEL' || /^(button|switch|tab|menuitem)$/.test(el.getAttribute('role') || '') || (tg === 'INPUT' && /^(checkbox|radio|button|submit)$/.test(el.type))) ok = true;
      }
      if (!ok) return;
      const n = performance.now(); if (n - tapT < 70) return; tapT = n;
      SS.snd('toque', .55);
    } catch (_) { }
  }, true);

  // ---------- vibración, zumbido de pantalla, confeti y alertas ----------
  const vib = pat => { try { if (cfg().vib && navigator.vibrate) navigator.vibrate(pat); } catch (_) { } };
  SS.vibPrev = () => { try { navigator.vibrate && navigator.vibrate([140, 70, 140]); } catch (_) { } };
  SS.zumbido = forzar => {
    try {
      if (!forzar && !cfg().zumb) return;
      const capas = [...document.querySelectorAll('.hoja-velo .hoja, .pago-ov > *')];
      const el = capas.length ? capas[capas.length - 1] : (document.querySelector('#vista') || document.querySelector('.entrada'));
      if (el) { el.classList.remove('sf-zumb'); void el.offsetWidth; el.classList.add('sf-zumb'); setTimeout(() => el.classList.remove('sf-zumb'), 520); }
      vib([70, 40, 70, 40, 110]);
    } catch (_) { }
  };
  function confeti(forzar) {
    try {
      const nivel = cfg().conf; if (nivel === 'off' && !forzar) return;
      if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const c = document.createElement('canvas'), W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
      c.width = W * dpr; c.height = H * dpr; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:300';
      document.body.appendChild(c);
      const x = c.getContext('2d'); x.scale(dpr, dpr);
      const cols = ['#34d399', '#f5b83d', '#60a5fa', '#fb7185', '#c084fc', '#f97316'], N = Math.round((W < 600 ? 70 : 120) * ({ p: .45, n: 1, m: 1.9, off: 1 }[nivel] || 1));
      const Pt = Array.from({ length: N }, () => ({ x: W / 2 + (Math.random() - .5) * W * .3, y: H * .28, vx: (Math.random() - .5) * 11, vy: -Math.random() * 10 - 3, w: 5 + Math.random() * 6, h: 3 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[(Math.random() * cols.length) | 0] }));
      const ini = performance.now();
      (function paso(t) {
        const e = t - ini; x.clearRect(0, 0, W, H);
        Pt.forEach(p => { p.vy += .28; p.vx *= .992; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.globalAlpha = Math.max(0, 1 - e / 2600); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); });
        if (e < 2600) requestAnimationFrame(paso); else c.remove();
      })(ini);
    } catch (_) { }
  }
  SS.confetiPrev = () => confeti(true);
  let alertaT = 0;
  /** Aviso nuevo en pantalla: confeti, sonido y vibración (una vez por tanda). */
  SS.alerta = () => {
    if (document.hidden || Date.now() - alertaT < 4000) return;
    alertaT = Date.now();
    if (!cfg().alerta) return;
    confeti(); SS.snd('alerta'); vib([140, 70, 140, 70, 220]);
  };
  /** Notificación común (campanita): solo sonido. */
  SS.notif = () => { if (document.hidden || Date.now() - alertaT < 4500 || !cfg().alerta) return; SS.snd('notif'); vib([90]); };
  /** Sonido según el aviso: error = zumbido; guardado, recibo o eliminación = su sonido. */
  SS.toastSnd = (msg, ok) => {
    try {
      const m = String(msg || '');
      if (!ok) { SS.snd('error'); SS.zumbido(); return; }
      if (/copi|sesi[oó]n|bienvenid|activad|desactiv|apagad|encendid|no hay|compart|actualizando|cargando|enviada/i.test(m)) return;
      if (/elimin|borr|quit|cancel|anul|descart/i.test(m)) { if (performance.now() - tapT < 500) return; return SS.snd('borrar'); }
      if (/recibo|sueldo|cobro|pago/i.test(m) && /guard|carg|agreg|regist|acredit/i.test(m)) return SS.snd('ingreso');
      SS.snd('guardar');
    } catch (_) { }
  };
  // compatibilidad con los llamados de antes
  SS.sonar = tipo => { if (tipo === 'mal') { SS.snd('error'); SS.zumbido(); } else if (tipo === 'aviso') SS.alerta(); else if (tipo === 'login') SS.snd('login'); else SS.snd('guardar'); };

  // ---------- pantalla de carga (como Finance: logo con aro, casco neón, barra y porcentaje) ----------
  let spT = 0, spV = 0;
  const sp = () => document.getElementById('splash');
  const pintarPct = () => {
    const b = document.getElementById('spBar'), t = document.getElementById('spPct');
    if (b) b.style.width = spV + '%'; if (t) t.textContent = Math.round(spV) + ' %';
  };
  SS.splash = () => {
    const s = sp(); if (!s) return;
    if (s.hidden || s.classList.contains('fuera')) { s.hidden = false; s.classList.remove('fuera'); spV = 0; pintarPct(); }
    clearInterval(spT);
    spT = setInterval(() => { spV = Math.min(92, spV + Math.max(.4, (92 - spV) * .06)); pintarPct(); }, 120);
  };
  SS.splashFin = () => new Promise(listo => {
    const s = sp(); clearInterval(spT);
    if (!s || s.hidden) return listo();
    spV = 100; pintarPct();
    setTimeout(() => { s.classList.add('fuera'); setTimeout(() => { s.hidden = true; listo(); }, 320); }, 260);
  });
  if (sp() && !sp().hidden) SS.splash();

  // ---------- lluvia de código (administradores, después de la carga) ----------
  /** Dura 3,5 segundos y se corta sola. */
  SS.lluvia = (ms) => new Promise(listo => {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return listo();
    const cv = document.createElement('canvas'); cv.className = 'lluvia'; cv.setAttribute('aria-hidden', 'true');
    document.body.append(cv);
    // la barra de arriba del celular también va en negro mientras dura (en modo día quedaba blanca)
    const meta = document.querySelector('meta[name="theme-color"]'), colorAntes = meta && meta.content;
    if (meta) meta.content = '#000000';
    const html = document.documentElement, fondoAntes = html.style.background; html.style.background = '#000';
    const ctx = cv.getContext('2d');
    cv.width = innerWidth; cv.height = innerHeight;
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%^&*アイウエオカキクケコ'.split('');
    const fontSize = 16, columns = Math.floor(cv.width / fontSize);
    const drops = Array(columns).fill(1);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
    function draw() {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = '#39FF14';
      ctx.font = fontSize + 'px monospace';
      for (let i = 0; i < drops.length; i++) {
        const text = chars[Math.floor(Math.random() * chars.length)];
        ctx.fillText(text, i * fontSize, drops[i] * fontSize);
        if (drops[i] * fontSize > cv.height && Math.random() > 0.975) drops[i] = 0;
        drops[i]++;
      }
    }
    const iv = setInterval(draw, 35);
    let fin = false;
    const terminar = () => {
      if (fin) return; fin = true; clearTimeout(to);
      cv.classList.add('fuera');
      setTimeout(() => { clearInterval(iv); cv.remove(); if (meta) meta.content = colorAntes; html.style.background = fondoAntes; listo(); }, 600);
    };
    const to = setTimeout(terminar, ms || 3500);
  });
})();
