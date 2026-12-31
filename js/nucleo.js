/* Spartan Salary · núcleo: estado, servidor, utilidades, íconos, diseño general (menú, cabecera, barra), contador y selector de mes. */
(function () {
  'use strict';
  const SS = window.SS = { pantallas: {}, estado: { mes: '', datos: null, avisos: { noLeidos: 0, pendientes: 0 } } };
  const CFG = window.SS_CFG || {};

  // ---------- utilidades ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const pad = n => String(n).padStart(2, '0');
  const hoyISO = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const mesISO = d => (d || new Date()).getFullYear() + '-' + pad((d || new Date()).getMonth() + 1);
  const masDias = (f, n) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const masMeses = (m, n) => { const [y, mm] = m.split('-').map(Number); const d = new Date(y, mm - 1 + n, 1); return mesISO(d); };
  const diasDelMes = m => { const [y, mm] = m.split('-').map(Number); return new Date(y, mm, 0).getDate(); };
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const MES_C = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const nombreMes = m => { const [y, mm] = m.split('-').map(Number); return MESES[mm - 1].replace(/^./, c => c.toUpperCase()) + ' ' + y; };
  const fechaLarga = f => { const d = new Date(f + 'T12:00:00'); return DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()]; };
  const fechaCorta = f => f ? f.split('-').reverse().join('/') : '';
  // Montos como en el recibo: puntos de miles, coma decimal y el signo $ adelante ($ 1.100.500,20)
  const fmtPesos = (n, dec) => (n < 0 ? '−' : '') + '$ ' + Math.abs(Number(n) || 0).toLocaleString('es-AR', { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 });
  const fmtH = n => { n = Math.round((Number(n) || 0) * 100) / 100; return (Number.isInteger(n) ? n : n.toLocaleString('es-AR', { maximumFractionDigits: 2 })) + ' h'; };
  const fmtN = (n, d) => (Number(n) || 0).toLocaleString('es-AR', { maximumFractionDigits: d == null ? 2 : d });
  /** Número escrito como en Argentina (1.234.567,89) o con punto decimal (0.06). */
  const numAR = v => {
    let t = String(v == null ? '' : v).trim().replace(/\s|\$/g, ''); if (!t) return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if ((t.match(/\./g) || []).length > 1 || /^\d{1,3}\.\d{3}$/.test(t)) t = t.replace(/\./g, '');
    const n = Number(t); return isFinite(n) ? n : null;
  };
  /** Valor para un campo de monto: $ 1.201.130 o $ 5.500,50 (vacío si no hay número). */
  const fmtMonto = v => { const n = typeof v === 'number' ? v : numAR(v); if (n == null || v === '' || v == null) return ''; const d = Math.round(n * 100) % 100 !== 0; return '$ ' + n.toLocaleString('es-AR', { minimumFractionDigits: d ? 2 : 0, maximumFractionDigits: 2 }); };
  // los campos con clase "monto" se ordenan solos al salir: puntos de miles y $
  document.addEventListener('focusout', e => { const i = e.target; if (i && i.classList && i.classList.contains('monto') && i.value.trim()) { const f = fmtMonto(i.value); if (f) i.value = f; } });
  const CAT_LBL = c => c ? 'Categoría ' + c : 'Sin categoría';
  Object.assign(SS, { numAR, esc, $, $$, pad, hoyISO, mesISO, masDias, masMeses, diasDelMes, MESES, MES_C, DIAS, nombreMes, fechaLarga, fechaCorta, fmtPesos, fmtMonto, fmtH, fmtN, CAT_LBL });

  // ---------- preferencias del dispositivo (como Finance) ----------
  const PREF_DEF = { tema: 'noche', acento: '', fuente: '', sonidos: true, volumen: 100, vibrar: true, zumb: true, alerta: true, conf: 'n', sndOff: {}, contador: { activo: true, nombre: 'Próximo cobro', modo: 'dia', dia: 5, dia2: 20, hora: '09:00' } };
  SS.pref = (() => { try { return Object.assign({}, PREF_DEF, JSON.parse(localStorage.getItem('ss_pref') || '{}')); } catch (_) { return Object.assign({}, PREF_DEF); } })();
  SS.guardarPref = cambios => { Object.assign(SS.pref, cambios); try { localStorage.setItem('ss_pref', JSON.stringify(SS.pref)); } catch (_) { } SS.aplicarTema(); };
  // tipografías de Finance (Poppins, Lora y Roboto Mono): se descargan solo si se eligen
  SS.cargarFuentes = () => {
    if (document.getElementById('fuentesWeb')) return;
    const l = document.createElement('link'); l.id = 'fuentesWeb'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Lora:wght@400;500;600;700&family=Poppins:wght@400;500;600;700;800&family=Roboto+Mono:wght@400;500;600;700&display=swap';
    document.head.appendChild(l);
  };
  SS.aplicarTema = () => {
    const h = document.documentElement; let t = SS.pref.tema;
    if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'dia' : 'noche';
    h.dataset.tema = t;
    if (SS.pref.acento) h.dataset.acento = SS.pref.acento; else delete h.dataset.acento;
    const fu = ['poppins', 'lora', 'mono'].includes(SS.pref.fuente) ? SS.pref.fuente : '';
    if (fu) { h.dataset.fuente = fu; SS.cargarFuentes(); } else delete h.dataset.fuente;
    SS.colorBarra();
  };
  /** Barra de arriba del celular: negra en el ingreso y la pantalla de carga (son siempre oscuras); adentro, la del tema. */
  SS.colorBarra = () => { const m = $('meta[name="theme-color"]'), sp = $('#splash'), negra = $('.login') || (sp && !sp.hidden); if (m) m.content = negra ? '#000000' : document.documentElement.dataset.tema === 'dia' ? '#F6F4F4' : '#080506'; };
  try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (SS.pref.tema === 'auto') SS.aplicarTema(); }); } catch (_) { }

  // los sonidos, alertas y la pantalla de carga están en efectos.js

  // ---------- sesión ----------
  const SES = 'ss_ses', DISP = 'ss_disp', SALIO = 'ss_salio';
  SS.sesion = (() => { try { return JSON.parse(sessionStorage.getItem(SES) || localStorage.getItem(SES) || 'null'); } catch (_) { return null; } })();
  SS.guardarSesion = (s, recordar) => {
    const ant = SS.sesion && SS.sesion.usuario !== s.usuario ? SS.sesion.usuario : '';
    SS.sesion = s;
    try {
      sessionStorage.removeItem(SALIO); sessionStorage.setItem(SES, JSON.stringify(s));
      if (recordar) localStorage.setItem(SES, JSON.stringify(s)); else localStorage.removeItem(SES);
      if (recordar && s.dispositivo) localStorage.setItem(DISP, s.dispositivo);
    } catch (_) { }
    if (recordar && s.dispositivo) SS.recordarCuenta(s, ant);
    else { const l = SS.cuentas(), c = l.find(x => x.u === s.usuario); if (c && c.img !== (s.imagen || '')) { c.img = s.imagen || ''; guardarCuentas(l); } }   // cambió la foto: también en el ingreso
  };
  // cuentas guardadas en este dispositivo ("Tocá tu cuenta para entrar", como Finance)
  const CTAS = 'ss_cuentas';
  SS.cuentas = () => { try { return JSON.parse(localStorage.getItem(CTAS) || '[]').filter(c => c && c.u && c.d); } catch (_) { return []; } };
  const guardarCuentas = l => { try { localStorage.setItem(CTAS, JSON.stringify(l.slice(0, 5))); } catch (_) { } };
  SS.recordarCuenta = (s, ant) => guardarCuentas([{ u: s.usuario, d: s.dispositivo, img: s.imagen || '', n: s.nombre || '' }].concat(SS.cuentas().filter(c => c.u !== s.usuario && c.u !== ant)));
  SS.olvidarCuenta = u => guardarCuentas(SS.cuentas().filter(c => c.u !== u));
  // Abrir un apartado en otra pestaña sin "Recordar mi cuenta": la sesión vive solo en su pestaña, así que la nueva
  // se la pide a la que ya está abierta (mismo navegador y misma web). No queda nada guardado al cerrar todas.
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel('ss_pestanas') : null;
  if (canal) canal.addEventListener('message', e => {
    const m = e.data || {}; if (m.t !== 'pido' || !SS.sesion || !SS.sesion.token || !SS.estado.datos) return;
    canal.postMessage({ t: 'doy', para: m.id, s: SS.sesion, d: SS.estado.datos });
  });
  SS.pedirSesion = () => new Promise(listo => {
    try { if (!canal || SS.sesion || sessionStorage.getItem(SALIO)) return listo(false); } catch (_) { return listo(false); }
    const id = Math.random().toString(36).slice(2);
    const fin = ok => { clearTimeout(t); canal.removeEventListener('message', oir); listo(ok); };
    const oir = e => {
      const m = e.data || {}; if (m.t !== 'doy' || m.para !== id) return;
      SS.sesion = m.s;
      try { sessionStorage.setItem(SES, JSON.stringify(m.s)); sessionStorage.setItem('ss_datos', JSON.stringify({ u: m.s.usuario, d: m.d })); } catch (_) { }
      fin(true);
    };
    const t = setTimeout(() => fin(false), 400);
    canal.addEventListener('message', oir); canal.postMessage({ t: 'pido', id });
  });
  SS.olvidarSesion = todo => {
    try { sessionStorage.setItem(SALIO, '1'); } catch (_) { }
    SS.sesion = null; SS.estado.datos = null; delete SS.estado.pedido;
    try { sessionStorage.removeItem(SES); localStorage.removeItem(SES); sessionStorage.removeItem('ss_datos'); localStorage.removeItem('ss_datos'); if (todo) localStorage.removeItem(DISP); } catch (_) { }
  };
  SS.tokenDispositivo = () => { try { return localStorage.getItem(DISP) || ''; } catch (_) { return ''; } };

  // ---------- servidor ----------
  async function llamar(fn, args, intento) {
    if (!CFG.API) throw new Error('La app todavía no está conectada al servidor (falta la URL de Apps Script en config.js).');
    let r;
    try {
      r = await fetch(CFG.API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn, args: args || [] }), redirect: 'follow' });
    } catch (e) { throw Object.assign(new Error(navigator.onLine === false ? 'Sin conexión. Revisá tus datos o el WiFi.' : 'No se pudo conectar con el servidor. Probá de nuevo.'), { red: true }); }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('Respuesta inesperada del servidor (' + r.status + ').'); }
    if (!j.ok) {
      // el servidor estaba ocupado con otro guardado: no se escribió nada, así que se reintenta solo
      if (/candado|lock/i.test(j.error || '') && (intento || 0) < 3) { await new Promise(r => setTimeout(r, 1200 * ((intento || 0) + 1))); return llamar(fn, args, (intento || 0) + 1); }
      if (j.error === 'SESION') { const e = new Error('Tu sesión venció. Volvé a ingresar.'); e.sesion = true; throw e; }
      throw new Error(j.error || 'Error del servidor');
    }
    return j.r;
  }
  SS.llamar = llamar;
  SS.api = async (nombre, ...args) => {
    if (!SS.sesion) { const e = new Error('Tu sesión venció. Volvé a ingresar.'); e.sesion = true; throw e; }
    // si cambian los días, los bonos o la escala, el saldo a favor acumulado se vuelve a calcular
    if (/^(guardar|borrar)/.test(nombre) && !/Recibo|Resumen|Ubicacion|Uso/.test(nombre)) try { Object.keys(localStorage).filter(k => k.startsWith('ss-favn-')).forEach(k => localStorage.removeItem(k)); } catch (_) { }
    try { return await llamar('api', [SS.sesion.token, nombre, args]); }
    catch (e) {
      if (e.sesion) {
        // con el dispositivo recordado se pide una sesión nueva sin escribir la contraseña
        const dt = SS.tokenDispositivo();
        if (dt) {
          try { const s = await llamar('canjearDispositivo', [dt]); SS.guardarSesion(s, true); return await llamar('api', [s.token, nombre, args]); }
          catch (x) { if (x.red) throw x; /* si no, se pide ingresar de nuevo */ }
        }
        SS.olvidarSesion(true); SS.toast('Tu sesión venció. Volvé a ingresar.', true); SS.iniciar();
      }
      throw e;
    }
  };

  // ---------- avisos en pantalla ----------
  let toastT = 0, centro = null;
  SS.toast = (txt, mal) => {
    // con el loader del centro a la vista, el "listo" sale junto con el tilde; un error corta el tilde
    if (centro) { if (!mal) { centro.aviso = txt; return; } centro.mal = true; }
    const c = $('#capas'); const v = $('.toast', c); if (v) v.remove();
    const t = document.createElement('div'); t.className = 'toast' + (mal ? ' mal' : ''); t.setAttribute('role', 'status'); t.textContent = txt; c.appendChild(t);
    if (SS.toastSnd) SS.toastSnd(txt, !mal);
    clearTimeout(toastT); toastT = setTimeout(() => t.remove(), mal ? 4600 : 2600);
  };
  /** "Cargando" del centro de la pantalla (como Finance): dos arcos que giran, un punto y las letras en ola. */
  const ARCOS = '<svg viewBox="0 0 64 64" aria-hidden="true"><g class="cg-a"><circle cx="32" cy="32" r="28" pathLength="360" stroke-dasharray="180 180" opacity=".35"/><circle cx="32" cy="32" r="28" pathLength="360" stroke-dasharray="92 268"/></g><g class="cg-b"><circle cx="32" cy="32" r="16" pathLength="360" stroke-dasharray="178 182" opacity=".3"/><circle cx="32" cy="32" r="16" pathLength="360" stroke-dasharray="86 274" opacity=".8"/></g><circle class="cg-p" cx="32" cy="32" r="4"/></svg>';
  SS.cargandoHTML = `<div class="cargando" role="status" aria-label="Cargando">${ARCOS}<span aria-hidden="true">${[...'Cargando'].map((l, i) => `<i style="animation-delay:${(i * .1).toFixed(1)}s">${l}</i>`).join('')}</span></div>`;
  SS.cargandoBtn = t => `<span class="cg-btn">${ARCOS}<span>${t}</span></span>`;
  // ---------- loader del centro (como Finance): el botón se vuelve un círculo que va al medio; verde = guardar o aprobar, rojo = borrar ----------
  let desde = null;   // el botón que se tocó en la confirmación: de ahí sale el círculo
  const caja = b => { const r = b.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, rad: getComputedStyle(b).borderRadius }; };
  const salir = c => { if (c.o) { c.o.classList.add('fin'); setTimeout(() => c.o.remove(), 260); } };
  const mostrarCentro = c => {
    const o = document.createElement('div'), r = c.r, S = 78, W = innerWidth, H = innerHeight, ve = r && r.w > 0 && r.y + r.h > 0 && r.y < H;
    o.id = 'centro'; o.className = c.rojo ? 'rojo' : ''; o.setAttribute('role', 'status');
    o.innerHTML = `<div class="ce-f"></div><div class="ce-c"><i></i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><p class="ce-t">${esc(c.texto || '')}</p><span class="solo-lector">${c.rojo ? 'Borrando' : 'Guardando'}</span>`;
    const k = o.querySelector('.ce-c'), pon = (x, y, w, h, rad) => Object.assign(k.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', borderRadius: rad });
    if (ve) pon(r.x, r.y, r.w, r.h, r.rad); else pon((W - S) / 2, (H - S) / 2, S, S, '50%');
    document.body.appendChild(o); c.o = o; c.t = Date.now(); k.getBoundingClientRect();
    o.classList.add('va'); pon((W - S) / 2, (H - S) / 2, S, S, '50%');
  };
  /** Texto debajo del loader, para lo que tarda (ej.: "Guardando 2 de 9…"). */
  SS.avance = txt => { if (!centro) return; centro.texto = txt; const p = centro.o && centro.o.querySelector('.ce-t'); if (p) p.textContent = txt; };
  /** Corre fn con el loader del centro y al terminar muestra el tilde. modo: 'rojo' para lo que borra, o el HTML que va adentro del botón (ingreso y registro). */
  SS.conBoton = async (btn, fn, modo) => {
    if (btn && btn.disabled) return;
    const enBoton = /^</.test(modo || ''), txt = btn ? btn.innerHTML : '', d = desde && Date.now() - desde.t < 400 ? desde : null; desde = null;
    if (!enBoton && centro) return;   // ya hay una acción en curso
    if (btn) { btn.disabled = true; if (enBoton) btn.innerHTML = modo; }
    const c = enBoton ? null : { rojo: modo === 'rojo' || !!(d && d.rojo), r: d ? d.r : btn ? caja(btn) : null };
    // lo que falla enseguida (un dato sin completar) no llega a mostrar el loader
    let espera = 0; if (c) { centro = c; espera = setTimeout(() => { mostrarCentro(c); if (btn && !d) btn.style.visibility = 'hidden'; }, 40); }
    const volver = () => { if (btn) { btn.disabled = false; btn.style.visibility = ''; if (enBoton) btn.innerHTML = txt; } };
    try {
      const r = await fn(); if (!c) return r;
      clearTimeout(espera); if (centro === c) centro = null;
      if (c.mal) { salir(c); return r; }
      if (!c.o) mostrarCentro(c);
      // terminó: se deja de tapar la pantalla, sale el tilde y se va solo
      c.o.classList.add('libre');
      setTimeout(() => { c.o.classList.add('ok'); if (c.aviso) SS.toast(c.aviso); setTimeout(() => salir(c), 900); }, Math.max(0, 650 - (Date.now() - c.t)));
      return r;
    } catch (e) {
      clearTimeout(espera); if (c) { if (centro === c) centro = null; salir(c); }
      SS.toast(e.message || String(e), true);
    } finally { volver(); }
  };

  // hoja que sube desde abajo (en la compu, diálogo centrado)
  // plena: en el celular ocupa toda la pantalla, como una pantalla nueva, y se cierra también con "atrás"
  SS.hoja = (html, alAbrir, plena) => {
    plena = plena && !matchMedia('(min-width: 1024px)').matches;
    const v = document.createElement('div'); v.className = 'hoja-velo' + (plena ? ' plena' : '');
    v.innerHTML = '<div class="hoja" role="dialog" aria-modal="true">' + html + '</div>';
    let enHist = false;
    const atras = () => { enHist = false; cerrar(); };
    const cerrar = () => { v.remove(); document.removeEventListener('keydown', tecla); window.removeEventListener('popstate', atras); if (enHist) { enHist = false; history.back(); } };
    if (plena) { history.pushState({ hoja: 1 }, '', location.href); enHist = true; window.addEventListener('popstate', atras); }
    const tecla = e => { if (e.key === 'Escape') cerrar(); };
    v.addEventListener('click', e => { if (e.target === v || e.target.closest('[data-cerrar]')) cerrar(); });
    document.addEventListener('keydown', tecla);
    $('#capas').appendChild(v);
    const h = $('.hoja', v);
    const f = h.querySelector('input,select,textarea,button'); if (f && f.focus && matchMedia('(min-width: 700px)').matches) f.focus();
    if (alAbrir) alAbrir(h, cerrar);
    return { h, cerrar };
  };
  SS.confirmar = (titulo, texto, si, peligro) => new Promise(ok => {
    const { h, cerrar } = SS.hoja(`<h2>${esc(titulo)}</h2><p class="sub" style="font-size:14px">${esc(texto)}</p>
      <div class="acciones"><button class="btn sec" data-r="0">Cancelar</button><button class="btn ${peligro ? 'peligro' : ''}" data-r="1">${esc(si || 'Aceptar')}</button></div>`);
    h.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { if (b.dataset.r === '1') desde = { r: caja(b), rojo: !!peligro, t: Date.now() }; cerrar(); ok(b.dataset.r === '1'); } });
  });

  // ---------- íconos ----------
  const I = (d, w) => `<svg width="${w || 20}" height="${w || 20}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  SS.ic = {
    inicio: I('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>', 22),
    cal: I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', 22),
    mas: I('<path d="M12 5v14M5 12h14"/>', 26),
    est: I('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', 22),
    recibo: I('<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h7M9 17h7"/>', 22),
    menu: I('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    campana: I('<path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 01-3.4 0"/>'),
    reloj: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 16),
    izq: I('<path d="M15 18l-6-6 6-6"/>'), der: I('<path d="M9 6l6 6-6 6"/>'),
    deuda: I('<path d="M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>'),
    bono: I('<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>'),
    diagrama: I('<path d="M3 12a9 9 0 0115.5-6.3L21 8"/><path d="M21 3v5h-5M21 12a9 9 0 01-15.5 6.3L3 16"/><path d="M3 21v-5h5"/>'),
    franco: I('<path d="M12 3v3M12 18v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M3 12h3M18 12h3"/><circle cx="12" cy="12" r="4"/>'),
    aumento: I('<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>'),
    vac: I('<path d="M2 21h20M6 21l6-15 6 15M9 14h6"/>'),
    comp: I('<path d="M16 3h5v5M21 3l-7 7M8 21H3v-5M3 21l7-7"/>'),
    perfil: I('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>'),
    ajustes: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z"/>'),
    usuarios: I('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2a5 5 0 016 4.8"/>'),
    config: I('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'),
    mapa: I('<path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>'),
    salir: I('<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>'),
    basura: I('<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>', 18),
    lapiz: I('<path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>', 18),
    check: I('<path d="M20 6L9 17l-5-5"/>', 18),
    x: I('<path d="M18 6L6 18M6 6l12 12"/>', 18),
    sol: I('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    luna: I('<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>'),
    subir: I('<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', 22),
    candado: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>', 14),
    viaje: I('<path d="M3 13l2-5a2 2 0 012-1.4h10A2 2 0 0119 8l2 5v5h-2a2 2 0 01-4 0H9a2 2 0 01-4 0H3z"/>', 16)
  };

  // ---------- imágenes ----------
  SS.AVATARES = ['av1', 'av2', 'av3', 'av4', 'av6', 'av7', 'av8', 'av9', 'av10', 'av11', 'av12'];
  SS.avatar = (img, px, anillo) => `<img class="av${anillo ? ' anillo' : ''}" src="img/${SS.AVATARES.includes(img) ? img : 'av7'}.jpg" alt="" style="width:${px || 48}px;height:${px || 48}px">`;
  SS.primerNombre = () => { const u = SS.sesion || {}; const n = (u.nombre || u.usuario || '').trim().split(' ')[0]; return n ? n.charAt(0).toUpperCase() + n.slice(1) : ''; };
  SS.esAdmin = () => !!(SS.sesion && SS.sesion.rol === 'admin');

  // ---------- contador "Próximo cobro" (como Finance) ----------
  function proximoCobro(cfg, desde) {
    const ahora = desde || new Date();
    const [hh, mm] = String(cfg.hora || '09:00').split(':').map(Number);
    const cand = [];
    for (let k = 0; k < 3; k++) {
      const y = ahora.getFullYear(), m = ahora.getMonth() + k;
      const ult = new Date(y, m + 1, 0).getDate();
      if (cfg.modo === 'habil') {
        let d = new Date(y, m, ult, hh, mm); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1); cand.push(d);
      } else {
        cand.push(new Date(y, m, Math.min(Number(cfg.dia) || 5, ult), hh, mm));
        if (cfg.modo === 'dos') cand.push(new Date(y, m, Math.min(Number(cfg.dia2) || 20, ult), hh, mm));
      }
    }
    return cand.filter(d => d > ahora).sort((a, b) => a - b)[0];
  }
  SS.proximoCobro = proximoCobro;
  /** El servidor usa el contador de cobro para mandar el aviso "Hoy cobrás": se copia al perfil cuando cambia. */
  SS.sincronizarCobro = () => {
    const c = SS.pref.contador || {}, pf = (SS.D() || {}).perfil; if (!pf || !SS.sesion) return;
    const q = { modo: c.modo || 'dia', dia: Number(c.dia) || 5, dia2: Number(c.dia2) || 20, hora: c.hora || '09:00' }, a = pf.cobro || {};
    if (a.modo === q.modo && a.dia === q.dia && a.dia2 === q.dia2 && a.hora === q.hora) return;
    SS.api('guardarPerfil', { cobro: q }).then(r => { if (r && SS.D().perfil) SS.D().perfil.cobro = r.cobro || q; }).catch(() => { });
  };
  let cuentaT = 0, ultVals = [];
  SS.contadorHTML = () => {
    const c = SS.pref.contador || {};
    if (!c.activo) return `<div class="cab-titulo">Spartan Salary</div>`;
    const p = proximoCobro(c);
    const dia = p ? p.getDate() + ' ' + MES_C[p.getMonth()].toLowerCase() : '';
    return `<button class="contador" data-ir="contador" aria-label="${esc(c.nombre || 'Próximo cobro')}: tocá para configurar">
      <span class="contador-et">${SS.ic.reloj}<span>${esc(c.nombre || 'Próximo cobro').replace(/ /, '<br>')}</span><em>${dia}</em></span>
      <span class="flip">${['Días', 'Horas', 'Min', 'Seg'].map((u, i) => `<span><span class="tile" data-t="${i}"><b>00</b></span><small>${u}</small></span>`).join('')}</span></button>`;
  };
  function tic() {
    const c = SS.pref.contador || {}; const tiles = $$('.tile[data-t]');
    if (!c.activo || !tiles.length) return;
    const p = proximoCobro(c); if (!p) return;
    let s = Math.max(0, Math.floor((p - new Date()) / 1000));
    const v = [Math.floor(s / 86400), Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60].map(x => pad(Math.min(x, 99)));
    tiles.forEach(t => { const i = +t.dataset.t, b = t.firstChild; if (b.textContent !== v[i]) { b.textContent = v[i]; if (ultVals.length) { t.classList.remove('cambia'); void t.offsetWidth; t.classList.add('cambia'); } } });
    ultVals = v;
  }
  SS.arrancarContador = () => { clearInterval(cuentaT); ultVals = []; tic(); cuentaT = setInterval(tic, 1000); };

  // ---------- selector de mes (como Finance) ----------
  // aguinaldos en el selector: "2026-06S" = aguinaldo de junio, "2026-12S" = aguinaldo de diciembre
  SS.esSAC = m => /^\d{4}-(06|12)S$/.test(m || '');
  SS.nombrePeriodo = m => SS.esSAC(m) ? 'Aguinaldo ' + nombreMes(m.slice(0, 7)).toLowerCase() : nombreMes(m);
  /** Mes siguiente o anterior; con aguinaldos, después de junio y de diciembre viene su aguinaldo. */
  SS.pasoPeriodo = (m, n, conSAC) => {
    if (!conSAC) return masMeses(m, n);
    if (SS.esSAC(m)) return n > 0 ? masMeses(m.slice(0, 7), 1) : m.slice(0, 7);
    const sig = masMeses(m, n);
    if (n > 0 && /-(06|12)$/.test(m)) return m + 'S';
    if (n < 0 && /-(06|12)$/.test(sig)) return sig + 'S';
    return sig;
  };
  SS.mesbarHTML = (m, conAnio) => `<div class="mesbar" style="position:relative">
    <button class="fl" data-mes="-1" aria-label="Mes anterior">${SS.ic.izq}</button>
    <button class="mes" data-mespick aria-haspopup="dialog">${conAnio ? m.slice(0, 4) : SS.nombrePeriodo(m)}</button>
    <button class="fl" data-mes="1" aria-label="Mes siguiente">${SS.ic.der}</button></div>`;
  SS.conectarMesbar = (raiz, valor, alCambiar, conAnio, conSAC) => {
    raiz.addEventListener('click', e => {
      const b = e.target.closest('[data-mes]');
      if (b && b.closest('.mesbar')) { alCambiar(conAnio ? (Number(valor().slice(0, 4)) + Number(b.dataset.mes)) + valor().slice(4) : SS.pasoPeriodo(valor(), Number(b.dataset.mes), conSAC)); return; }
      if (e.target.closest('[data-mespick]')) abrirPicker(e.target.closest('.mesbar'), valor(), alCambiar, conAnio, conSAC);
    });
  };
  function abrirPicker(bar, actual, alCambiar, soloAnio, conSAC) {
    const viejo = $('.mespick-fondo'); if (viejo) { viejo.remove(); return; }
    let anio = Number(actual.slice(0, 4));
    // se abre centrado en la pantalla, sobre un fondo oscuro, para que siempre se vea entero
    const fondo = document.createElement('div'); fondo.className = 'mespick-fondo';
    const p = document.createElement('div'); p.className = 'mespick'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true');
    const cerrar = () => { fondo.remove(); document.removeEventListener('keydown', esc); };
    const esc = ev => { if (ev.key === 'Escape') cerrar(); };
    const pintar = () => {
      p.innerHTML = `<div class="anio"><button class="btn-ic" data-a="-1" aria-label="Año anterior">${SS.ic.izq}</button><span>${anio}</span><button class="btn-ic" data-a="1" aria-label="Año siguiente">${SS.ic.der}</button></div>
        ${soloAnio ? `<button class="btn ancho" data-anio>Ver ${anio}</button>` : `<div class="meses">${MES_C.map((n, i) => `<button data-m="${anio}-${pad(i + 1)}" class="${actual === anio + '-' + pad(i + 1) ? 'on' : ''}">${n}</button>`).join('')}</div>${conSAC ? `<div class="meses sac">${['06', '12'].map(x => `<button data-m="${anio}-${x}S" class="${actual === anio + '-' + x + 'S' ? 'on' : ''}">Aguinaldo ${x === '06' ? 'junio' : 'diciembre'}</button>`).join('')}</div>` : ''}`}`;
    };
    pintar();
    p.addEventListener('click', e => {
      e.stopPropagation();
      const a = e.target.closest('[data-a]'); if (a) { anio += Number(a.dataset.a); pintar(); return; }
      const m = e.target.closest('[data-m]'); if (m) { cerrar(); alCambiar(m.dataset.m); return; }
      if (e.target.closest('[data-anio]')) { cerrar(); alCambiar(anio + actual.slice(4)); }
    });
    fondo.addEventListener('click', e => { if (e.target === fondo) cerrar(); });
    document.addEventListener('keydown', esc);
    fondo.appendChild(p); document.body.appendChild(fondo);
  }

  // ---------- diseño general ----------
  const MENU = [
    ['Principal', [['inicio', 'Inicio', 'inicio'], ['calendario', 'Calendario', 'cal'], ['cargar', 'Cargar día', 'mas'], ['recibo', 'Recibo', 'recibo'], ['deuda', 'Horas adeudadas', 'deuda']]],
    ['Trabajo', [['diagrama', 'Mi diagrama', 'diagrama'], ['bonos', 'Mis bonos cobrados', 'bono'], ['francos', 'Francos trabajados', 'franco'], ['vacaciones', 'Vacaciones y aguinaldo', 'vac']]],
    ['Análisis', [['estadisticas', 'Estadísticas', 'est'], ['comparativas', 'Comparativas', 'comp'], ['aumentos', 'Aumentos y paritarias', 'aumento']]],
    ['Cuenta', [['perfil', 'Mi perfil', 'perfil'], ['avisos', 'Notificaciones', 'campana']]]
  ];
  const MENU_ADMIN = ['Administración', [['admin-usuarios', 'Usuarios', 'usuarios'], ['admin-config', 'Sueldos y paritarias', 'config']]];
  const menuItems = actual => (SS.esAdmin() ? MENU.concat([MENU_ADMIN]) : MENU).map(([t, its]) => `<h6>${t}</h6>` + its.map(([k, n, ic]) =>
    `<a href="#${k}" class="it${actual === k ? ' on' : ''}">${SS.ic[ic].replace(/width="2\d"|height="2\d"/g, m => m.replace(/\d+/, '20'))}<span>${n}</span></a>`).join('')).join('');

  SS.marco = (vista, titulo, subtitulo, html) => {
    const u = SS.sesion || {};
    const av = SS.estado.avisos || {};
    const campana = `<a href="#avisos" class="btn-ic" aria-label="Notificaciones">${SS.ic.campana}${av.noLeidos ? `<span class="badge">${av.noLeidos > 9 ? '9+' : av.noLeidos}</span>` : ''}</a>`;
    const conContador = vista === 'inicio';
    const nav = [['inicio', 'Inicio', 'inicio'], ['calendario', 'Calendario', 'cal'], ['cargar', '', 'mas'], ['estadisticas', 'Estadísticas', 'est'], ['recibo', 'Recibo', 'recibo']];
    return `<aside class="lado" aria-label="Menú">
      <div class="lado-logo"><span class="logo-red"><i class="neon-casco"></i></span><div><b>Spartan Salary</b><small>Horas y sueldo</small></div></div>
      <nav>${menuItems(vista)}</nav>
      <button class="salir" data-salir>${SS.ic.salir}<span>Cerrar sesión</span></button>
      <div class="lado-yo"><button type="button" class="yo-img" data-yo-img aria-label="Cambiar imagen de seguridad">${SS.avatar(u.imagen, 38)}<span style="flex:1;min-width:0"><b>${esc(u.usuario)}</b><small>${SS.esAdmin() ? '<i class="yo-adm"></i>Administrador' : esc(CAT_LBL(u.categoria))}</small></span></button><a href="#ajustes" class="btn-ic" aria-label="Configuraciones">${SS.ic.ajustes}</a></div>
    </aside>
    <div class="cuerpo">
      <header class="cab">
        <button class="btn-ic solo-cel" data-cajon aria-label="Abrir menú">${SS.ic.menu}</button>
        ${conContador ? `<div class="solo-cel" style="flex:1;display:flex;min-width:0">${SS.contadorHTML()}</div>` : `<div class="cab-t solo-cel"><b>${esc(titulo)}</b>${subtitulo ? `<small>${esc(subtitulo)}</small>` : ''}</div>`}
        <div class="cab-t solo-web"><b>${esc(titulo)}</b>${subtitulo ? `<small>${esc(subtitulo)}</small>` : ''}</div>
        <div class="solo-web cab-centro">${SS.contadorHTML()}</div>
        <span class="solo-web tema-seg" role="group" aria-label="Tema">${[['dia', 'Tema día', SS.ic.sol], ['noche', 'Tema noche', SS.ic.luna]].map(([k, n, ic]) => `<button type="button" data-poner-tema="${k}" aria-label="${n}" aria-pressed="${(document.documentElement.dataset.tema === 'dia' ? 'dia' : 'noche') === k}" class="${(document.documentElement.dataset.tema === 'dia' ? 'dia' : 'noche') === k ? 'on' : ''}">${ic}</button>`).join('')}</span>
        ${campana}
        ${vista !== 'cargar' ? '<a href="#cargar" class="btn chico solo-web cab-cargar">+ Cargar día</a>' : ''}
      </header>
      <main class="contenido" id="vista">${html}</main>
      <nav class="nav" aria-label="Secciones">${nav.map(([k, n, ic]) => k === 'cargar'
        ? `<a href="#cargar" class="mas" aria-label="Cargar día">${SS.ic.mas}</a>`
        : `<a href="#${k}" class="${vista === k ? 'on' : ''}">${SS.ic[ic]}${n}</a>`).join('')}</nav>
    </div>
    <div class="velo" data-velo></div>
    <aside class="cajon" aria-label="Menú" data-cajon-panel>
      <div class="cajon-logo"><span class="logo-red"><i class="neon-casco"></i></span><div><b>Spartan Salary</b><small>Horas y sueldo</small></div></div>
      <nav>${menuItems(vista)}</nav>
      <div class="cajon-pie"><button class="salir" data-salir>${SS.ic.salir}<span>Cerrar sesión</span></button>
        <div class="lado-yo"><button type="button" class="yo-img" data-yo-img aria-label="Cambiar imagen de seguridad">${SS.avatar(u.imagen, 38)}<span style="flex:1;min-width:0"><b>${esc(u.usuario)}</b><small>${SS.esAdmin() ? '<i class="yo-adm"></i>Administrador' : esc(CAT_LBL(u.categoria))}</small></span></button><a href="#ajustes" class="btn-ic" aria-label="Configuraciones">${SS.ic.ajustes}</a></div></div>
    </aside>`;
  };

  // eventos comunes del marco
  document.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-cajon]')) { $('[data-cajon-panel]').classList.add('on'); $('[data-velo]').classList.add('on'); return; }
    if (t.closest('[data-velo]') || (t.closest('.cajon a'))) { const c = $('[data-cajon-panel]'); if (c) { c.classList.remove('on'); $('[data-velo]').classList.remove('on'); } }
    // la campanita abre siempre lo que llegó sin leer, también si ya estabas en Notificaciones
    if (t.closest('.cab a[href="#avisos"]')) { SS.estado.avPanel = 'recibidas'; SS.estado.avFiltro = 'noleidas'; if (SS.ruta().vista === 'avisos') { e.preventDefault(); SS.ir(); } return; }
    if (t.closest('[data-salir]')) { SS.salir(); return; }
    if (t.closest('[data-yo-img]')) { if (SS.elegirImagen) SS.elegirImagen(); return; }
    const pt = t.closest('[data-poner-tema]'); if (pt) { SS.guardarPref({ tema: pt.dataset.ponerTema }); SS.ir(); return; }
    if (t.closest('[data-cambiar-tema]')) { SS.guardarPref({ tema: document.documentElement.dataset.tema === 'dia' ? 'noche' : 'dia' }); SS.ir(); return; }
    const ir = t.closest('[data-ir]'); if (ir && ir.dataset.ir === 'contador') { SS.pantallas.contador(); }
  });

  SS.salir = async () => {
    try { if (SS.sesion) SS.api('latidoFin').catch(() => { }); } catch (_) { }
    SS.olvidarSesion(true);
    location.hash = '';
    SS.iniciar();
  };

  // ---------- rutas ----------
  // nombres que manda el servidor en las notificaciones del celular
  const ALIAS = { usuarios: 'admin-usuarios', notificaciones: 'avisos' };
  SS.ruta = () => { const h = decodeURIComponent(location.hash.slice(1)); const [v, q] = h.split('?'); const p = {}; (q || '').split('&').forEach(x => { const [a, b] = x.split('='); if (a) p[a] = b || ''; }); return { vista: ALIAS[v] || v || 'inicio', p }; };
  SS.ir = (vista) => {
    if (vista && ('#' + vista) !== location.hash) { location.hash = vista; return; }
    if (SS.estado.bloqueado) return;   // faltan permisos: no se pinta ninguna pantalla
    const { vista: v, p } = SS.ruta();
    if (SS.nombresBonos) SS.nombresBonos();
    const f = SS.pantallas[v] || SS.pantallas.inicio;
    if (v.startsWith('admin') && !SS.esAdmin()) { location.hash = 'inicio'; return; }
    try { f(p); } catch (e) { console.error(e); SS.toast('No se pudo abrir la pantalla: ' + e.message, true); }
    window.scrollTo(0, 0);
    SS.arrancarContador();
  };
  window.addEventListener('hashchange', () => { if (SS.estado.datos) SS.ir(); });
  SS.pintar = (vista, titulo, subtitulo, html) => {
    // mientras la pantalla busca sus datos va el "Cargando" del centro; se va solo al pintar el contenido
    html = html.replace(/(<div id="\w+">)(?:<div class="esqueleto"[^>]*><\/div>)+/, '$1' + SS.cargandoHTML);
    $('#app').innerHTML = SS.marco(vista, titulo, subtitulo, html);
    SS.colorBarra(); if (SS.splashFin) SS.splashFin().then(SS.colorBarra);
    document.title = titulo + ' · Spartan Salary';
    ultVals = []; tic();
    return $('#vista');
  };

  // ---------- datos del usuario ----------
  SS.cargarDatos = async () => {
    const d = await SS.api('inicio');
    SS.estado.datos = d; SS.guardarDatos();
    if (d.usuario) { Object.assign(SS.sesion, d.usuario); SS.guardarSesion(SS.sesion, !!localStorage.getItem('ss_ses')); }
    SS.estado.mesesCargados = {};
    SS.sincronizarCobro(); SS.limpiarBonos().catch(() => { });
    SS.pintarPago(d.pago);
    return d;
  };

  // ---------- Pago mensual: pantalla que bloquea la app mientras hay una cuota por pagar (como Finance) ----------
  let pagoEl = null, pagoTimer = null, pagoVerif = false;
  const esCBU = t => /^\d{22}$/.test(String(t || ''));
  function cerrarPago() { clearInterval(pagoTimer); pagoTimer = null; if (pagoEl) { pagoEl.remove(); pagoEl = null; } }
  SS.pintarPago = e => {
    if (!e || !e.debe || SS.esAdmin()) { if (pagoEl) { cerrarPago(); SS.toast('¡Pago acreditado! Gracias'); } return; }
    const [y, m] = String(e.periodo).split('-'), mes = SS.nombreMes ? SS.nombreMes(e.periodo) : m + '/' + y;
    if (!pagoEl) { pagoEl = document.createElement('div'); pagoEl.className = 'pago-ov'; pagoEl.setAttribute('role', 'dialog'); document.body.appendChild(pagoEl); pagoEl.addEventListener('click', onPagoClick); }
    const quedan = (e.avisosMax || 2) - (e.avisos || 0);
    pagoEl.innerHTML = `<div class="pg"><div class="pg-top"><div class="pg-emoji">💳</div><h2>Pago mensual</h2>
        <p>Para seguir usando Spartan Salary, abonás la cuota de <b>${SS.esc(mes)}</b>. Se paga el día 1 de cada mes.</p></div>
      <section class="c pg-monto"><small>Monto a pagar</small><b class="num">${SS.fmtPesos(e.monto)}</b></section>
      ${e.revision ? `<section class="c" style="text-align:center"><div class="pg-emoji" style="font-size:30px">⏳</div><b style="display:block;margin-top:6px">Estamos verificando tu transferencia</b><p class="sub" style="margin:4px 0 0">Apenas se confirme, la app se desbloquea sola.</p>
          ${quedan > 0 ? `<button class="pg-b gris" data-pg="transf" style="margin-top:12px">Avisar de nuevo (te queda ${quedan})</button>` : `<p class="sub" style="margin:10px 0 0">Ya avisaste ${e.avisosMax || 2} veces. Esperá la confirmación del administrador.</p>`}</section>`
      : `${e.mp ? `<button class="pg-b pri" data-pg="mp">💳 Pagar con tarjeta o Mercado Pago</button><p class="pg-nota">Crédito, débito o dinero en tu cuenta de Mercado Pago. Se abre la pantalla de pago y volvés a la app al terminar.</p>` : ''}
        <section class="c pg-tr"><b>🏦 Pagar por transferencia</b><p>Transferí desde tu banco o billetera ${esCBU(e.alias) ? 'al CBU' : 'al alias'}:</p>
          <div class="pg-al"><span style="font-size:${esCBU(e.alias) ? '13.5px' : '16px'}">${SS.esc(e.alias || '—')}</span><button class="pg-copiar" data-pg="copiar">Copiar</button></div>
          <button class="pg-b gris" data-pg="transf">Ya transferí</button></section>`}
      <p class="pg-msg" id="pgMsg"></p>
      <button class="pg-b gris" data-pg="ver">Verificar</button>
      <button class="pg-b rojo" data-pg="salir">Cerrar sesión</button></div>`;
    pagoEl._e = e;
    if (!pagoTimer) pagoTimer = setInterval(() => { if (!document.hidden) verificarPago(true); }, 20000);
  };
  setInterval(() => { if (!document.hidden && !pagoEl && SS.sesion && SS.sesion.token && !SS.esAdmin()) SS.api('estadoPago').then(SS.pintarPago, () => { }); }, 1800000);
  const pgMsg = (t, mal) => { const el = pagoEl && pagoEl.querySelector('#pgMsg'); if (el) { el.textContent = t || ''; el.classList.toggle('mal', !!mal); } };
  async function verificarPago(silencioso) {
    if (pagoVerif) return; pagoVerif = true;
    const bv = !silencioso && pagoEl && pagoEl.querySelector('[data-pg=ver]');
    if (bv) { bv.disabled = true; bv.textContent = 'Verificando…'; pgMsg(''); }
    try {
      const r = await SS.api('verificarPago'); const sigue = pagoEl && r && r.debe; SS.pintarPago(r);
      if (!silencioso && sigue) pgMsg(r.revision ? 'Tu transferencia todavía no fue confirmada. Cuando el administrador la confirme, se desbloquea sola.' : 'Todavía no vemos el pago. Si ya pagaste, esperá unos segundos y tocá Verificar de nuevo.');
    } catch (er) { if (!silencioso) pgMsg('No se pudo verificar: ' + er.message, true); }
    pagoVerif = false; if (bv && bv.isConnected) { bv.disabled = false; bv.textContent = 'Verificar'; }
  }
  async function onPagoClick(ev) {
    const b = ev.target.closest('[data-pg]'); if (!b || !pagoEl) return;
    const a = b.dataset.pg, e = pagoEl._e || {};
    if (a === 'ver') return verificarPago(false);
    if (a === 'salir') { cerrarPago(); return SS.salir(); }
    if (a === 'copiar') {
      const t = e.alias || '';
      try { await navigator.clipboard.writeText(t); } catch (_) { const x = document.createElement('textarea'); x.value = t; document.body.appendChild(x); x.select(); try { document.execCommand('copy'); } catch (__) { } x.remove(); }
      return SS.toast(esCBU(t) ? 'CBU copiado' : 'Alias copiado');
    }
    const txt0 = b.textContent; b.disabled = true; b.textContent = a === 'mp' ? 'Abriendo Mercado Pago…' : 'Enviando…'; pgMsg('');
    try {
      if (a === 'mp') {
        const r = await SS.api('pagarMP');
        if (r && r.pagado) return verificarPago(true);
        if (r && r.url) {
          if (!pagoEl.querySelector('.pg-mplink')) b.insertAdjacentHTML('afterend', `<a class="pg-mplink" href="${SS.esc(r.url)}" target="_top" rel="noopener">Si no se abrió, tocá acá para pagar</a>`);
          location.href = r.url;
        }
      } else if (a === 'transf') {
        const r = await SS.api('avisarTransferencia'); SS.pintarPago(r);
        if (r && r.debe && r.revision) pgMsg('Listo, le avisamos al administrador. Cuando lo confirme, la app se desbloquea sola.');
        return;
      }
    } catch (er) { pgMsg(er.message, true); }
    if (b.isConnected) { b.disabled = false; b.textContent = txt0; }
  }
  SS.D = () => SS.estado.datos || {};
  // copia de los datos en este dispositivo, para abrir al instante al recargar (se borra al cerrar sesión)
  const DAT = 'ss_datos';
  const dondeDatos = () => localStorage.getItem(SES) ? localStorage : sessionStorage;
  SS.guardarDatos = () => { try { const d = SS.estado.datos; if (d && SS.sesion) dondeDatos().setItem(DAT, JSON.stringify({ u: SS.sesion.usuario, d })); } catch (_) { } };
  SS.datosGuardados = () => { try { const x = JSON.parse(sessionStorage.getItem(DAT) || localStorage.getItem(DAT) || 'null'); return x && SS.sesion && x.u === SS.sesion.usuario ? x.d : null; } catch (_) { return null; } };
  window.addEventListener('pagehide', SS.guardarDatos);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') SS.guardarDatos(); });
  /** Perfil para los cálculos: suma la fecha de ingreso (la antigüedad se cuenta sola mes a mes). */
  /** 1 = cobra a mes vencido (en enero, las horas de diciembre); 0 = cobra en el mismo mes. */
  /** Día en que empieza el período de horas (1 = mes calendario; 16 = del 16 de un mes al 15 del siguiente). */
  SS.cortePago = () => { const c = Number((SS.D().perfil || {}).corte || localStorage.getItem('ss-corte') || 1); return c >= 1 && c <= 28 ? Math.round(c) : 1; };
  SS.rangoPeriodo = mes => SSMotor.rangoPeriodo(mes, SS.cortePago());
  /** "del 16/01 al 15/02" o "" si es el mes calendario. */
  SS.rangoTxt = mes => { if (SS.cortePago() === 1) return ''; const r = SS.rangoPeriodo(mes), f = x => x.slice(8) + '/' + x.slice(5, 7); return 'del ' + f(r.desde) + ' al ' + f(r.hasta); };
  SS.desfasePago = () => { const p = (SS.D().perfil || {}).pago || localStorage.getItem('ss-pago') || 'vencido'; return p === 'mismo' ? 0 : 1; };
  SS.aumentosPropios = () => { const p = SS.D().perfil || {}; if (Array.isArray(p.aumentos)) return p.aumentos; try { return JSON.parse(localStorage.getItem('ss-aumentos') || '[]'); } catch (_) { return []; } };
  SS.perfilCalc = () => Object.assign({}, SS.D().perfil || {}, { ingreso: (SS.sesion || {}).ingreso || '', aumentos: SS.aumentosPropios() });
  /** Días registrados de un mes (los trae del servidor si no están). */
  // meses que se están bajando ahora (para no pedir dos veces el mismo)
  const bajando = {};
  function bajarMes(m) {
    const ya = SS.estado.mesesCargados || (SS.estado.mesesCargados = {});
    if (ya[m]) return Promise.resolve();
    if (!bajando[m]) bajando[m] = SS.api('mes', m).then(r => {
      const D = SS.D(); ya[m] = 1;
      D.dias = (D.dias || []).filter(d => d.fecha.slice(0, 7) !== m).concat(r.dias || []).sort((a, b) => a.fecha.localeCompare(b.fecha));
    }).finally(() => { delete bajando[m]; });
    return bajando[m];
  }
  const hayQueBajar = m => { const ya = SS.estado.mesesCargados || {}; return !ya[m] && !(SS.D().dias || []).some(d => d.fecha.slice(0, 7) === m) && !estaEnVentana(m); };
  // recibo guardado de un mes: se pide una vez y queda en memoria (al guardar o borrar se olvida)
  const recCache = {};
  // (dura un minuto: si lo cargaste en otro equipo o pestaña, se vuelve a pedir)
  SS.reciboDe = async mes => { const c = recCache[mes]; if (!c || Date.now() - c.t > 60000) { const r = await SS.api('recibos', mes); recCache[mes] = { v: r[0] || null, t: Date.now() }; } return recCache[mes].v; };
  SS.olvidarRecibo = mes => { delete recCache[mes]; };
  SS.diasDeMeses = async meses => {
    // todos los meses que faltan a la vez (antes era uno detrás del otro)
    await Promise.all(meses.filter(hayQueBajar).map(bajarMes));
    // y de fondo los meses de al lado, para que el próximo cambio de mes sea al instante
    const m0 = meses.slice().sort()[0], m1 = meses.slice().sort().pop();
    setTimeout(() => [masMeses(m0, -1), masMeses(m0, -2), masMeses(m1, 1)].filter(hayQueBajar).forEach(m => bajarMes(m).catch(() => { })), 300);
    return SS.D().dias || [];
  };
  function estaEnVentana(m) { const h = mesISO(); return m >= masMeses(h, -3) && m <= masMeses(h, 2); }

  /** Sueldo (escala, valores y paritarias) con el que se pagan las horas de un mes: el del recibo que las trae.
      A mes vencido, las horas de julio se cobran en el recibo de agosto, con la escala y la SNR de agosto. */
  SS.sueldoMes = mes => {
    // los bonos se cargan en el mes trabajado, no en el del recibo que los paga
    const pago = masMeses(mes, SS.desfasePago()), pf = SS.perfilCalc();
    pf.bonos = (pf.bonos || []).filter(b => b.mes === mes).map(b => Object.assign({}, b, { mes: pago }));
    const s = SSMotor.sueldoDe(pago, (SS.sesion || {}).categoria, SS.D().config, pf);
    // cuánto de los bonos es montaje/desmontaje: se muestra y se compara aparte de la productividad
    const esMontaje = b => b.tipo === 'desmontaje' || /montaje/i.test(((pf.misBonos || []).find(x => 'u:' + x.id === b.tipo) || {}).nombre || '');
    s.bonoMontaje = Math.round(pf.bonos.reduce((t, b, i) => t + (esMontaje(b) ? s.bonos[i] || 0 : 0), 0) * 100) / 100;
    return s;
  };
  /** Liquidación estimada de un mes con el motor (días del mes + el día anterior por los turnos que cruzan la medianoche). */
  /** Complemento de presentismo trimestral: 8,38658% del básico, en el recibo que paga marzo, junio, septiembre o diciembre.
      Sale de los recibos: el trimestre con una licencia por enfermedad o accidente no lo trajo. */
  const PCT_COMPL_TRIM = 8.38658;
  SS.complPresTrim = (mes, basico, dias) => {
    if (Number(mes.slice(5)) % 3) return 0;
    const desde = masMeses(mes, -2) + '-01', hasta = mes + '-31';
    const pierde = (dias || SS.D().dias || []).some(r => r.clase === 'licencia' && r.fecha >= desde && r.fecha <= hasta && /enfermedad|accidente/i.test(r.lugar || 'Enfermedad'));
    return pierde ? 0 : Math.round((basico || 0) * PCT_COMPL_TRIM) / 100;
  };
  /** valorLic: valor del día de licencia que trae el recibo de ese mes (si no, el del recibo más cercano o el promedio). */
  SS.calcularMes = (mes, dias, sinLic, valorLic) => {
    const D = SS.D(), u = SS.sesion || {};
    const rg = SS.rangoPeriodo(mes);
    const desde = masDias(rg.desde, -1), hasta = rg.hasta;
    const regs = (dias || D.dias || []).filter(d => d.fecha >= desde && d.fecha <= hasta);
    const sueldo = SS.sueldoMes(mes);
    if (!sinLic && regs.some(r => r.clase === 'licencia')) sueldo.valorDiaLicencia = valorLic > 0 ? valorLic : SS.valorDiaLicencia(mes, dias).valor;
    sueldo.complPresTrim = sinLic ? 0 : SS.complPresTrim(mes, sueldo.basico, dias);
    const r = SSMotor.calcularMes(mes, regs, sueldo, (D.config || {}).feriados, D.diagrama || [], SS.cortePago());
    r.sueldo = sueldo;
    return r;
  };
  // Valor del día de licencia: sale solo de los recibos guardados que trajeron una. Queda anotado en el dispositivo: [{ mes del recibo, v }].
  const claveLic = () => 'ss-lic-' + ((SS.sesion || {}).usuario || '');
  const firmaRec = () => (SS.D().recibos || []).map(r => r.periodo).sort().join();
  const licLeer = () => { try { return JSON.parse(localStorage.getItem(claveLic()) || 'null') || { f: null, ls: [] }; } catch (_) { return { f: null, ls: [] }; } };
  /** recs = recibos con su detalle [{ periodo, datos }]; reemplaza lo anotado. Devuelve si cambió algo. */
  SS.tomarLicencias = recs => {
    const ls = recs.filter(r => /^\d{4}-\d{2}$/.test(r.periodo)).map(r => { const l = SS.licenciaDelRecibo(r.datos); return { mes: masMeses(r.periodo, SS.desfasePago()), v: l ? l.valorDia : 0 }; }).filter(x => x.v > 0).sort((a, b) => a.mes.localeCompare(b.mes));
    const antes = JSON.stringify(licLeer().ls);
    try { localStorage.setItem(claveLic(), JSON.stringify({ f: firmaRec(), ls })); } catch (_) { }
    return antes !== JSON.stringify(ls);
  };
  /** Al abrir la app: si cambiaron los recibos (o es un dispositivo nuevo) los vuelve a leer de fondo. siempre = aunque la lista sea la misma. */
  SS.leerLicencias = async siempre => {
    if (!siempre && licLeer().f === firmaRec()) return false;
    return SS.tomarLicencias((SS.D().recibos || []).length ? await SS.api('recibos') : []);
  };
  /** Lo que se paga por cada día de licencia: el del recibo más cercano que trajo una, con los aumentos que hubo, o el promedio del remunerativo de los 6 meses anteriores ÷ 30. */
  SS.valorDiaLicencia = (mes, dias) => {
    const pago = masMeses(mes, SS.desfasePago()), ls = licLeer().ls, x = ls.filter(l => l.mes <= pago).pop() || ls[0];
    if (x) {
      const fijo = m => { const s = SSMotor.sueldoDe(m, (SS.sesion || {}).categoria, SS.D().config, SS.perfilCalc()); return s.basico + s.antiguedad + s.pazSocial + s.adicionalCampo; };
      const f0 = fijo(x.mes), f1 = fijo(pago);
      return { valor: f0 > 0 && f1 > 0 ? Math.round(x.v * f1 / f0 * 100) / 100 : x.v, como: 'recibo', ref: x.mes };
    }
    const rems = [];
    for (let i = 1; i <= 6; i++) { const m = masMeses(mes, -i), c = SS.calcularMes(m, dias, true).liquidacion; if (c.diasTrabajados > 0) rems.push(c.remunerativo); }
    return rems.length ? { valor: Math.round(rems.reduce((a, b) => a + b, 0) / rems.length / 30 * 100) / 100, como: 'promedio', meses: rems.length } : { valor: 0, como: 'fijo' };
  };
  SS.feriadoDe = f => ((SS.D().config || {}).feriados || []).find(x => x.fecha === f);
  SS.tipoDia = f => SSMotor.tipoDelDia(f, SS.D().diagrama || []);
  SS.vacacionesEn = f => (SS.D().vacaciones || []).find(v => f >= v.desde && f <= v.hasta);

  // ---------- gráfico de barras apiladas (una escala) ----------
  SS.barras = (filas, series, opt) => {
    opt = opt || {};
    const W = opt.ancho || 620, H = opt.alto || 220, iz = 40, ab = 26, ar = 10, de = 6;
    const max = Math.max(1, ...filas.map(f => series.reduce((s, k) => s + (f[k.k] || 0), 0)));
    const paso = Math.pow(10, Math.floor(Math.log10(max))), tope = Math.ceil(max / paso) * paso;
    const bw = (W - iz - de) / filas.length, gw = Math.min(28, bw * 0.62);
    const y = v => H - ab - (v / tope) * (H - ab - ar);
    let s = `<svg class="graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.titulo || 'Gráfico')}">`;
    for (let i = 0; i <= 4; i++) { const v = tope * i / 4, yy = y(v); s += `<line class="${i ? 'grid' : 'eje'}" x1="${iz}" x2="${W - de}" y1="${yy}" y2="${yy}"/><text x="${iz - 6}" y="${yy + 4}" text-anchor="end">${opt.fmt ? opt.fmt(v) : fmtN(v, 0)}</text>`; }
    filas.forEach((f, i) => {
      const x = iz + i * bw + (bw - gw) / 2; let acum = 0; const tot = series.reduce((a, k) => a + (f[k.k] || 0), 0);
      const tip = `<b>${esc(f.etiqueta)}</b>` + series.map(k => `<div><span class="pt" style="background:${k.c}"></span> ${esc(k.n)}: ${opt.fmt ? opt.fmt(f[k.k] || 0) : fmtN(f[k.k] || 0)}</div>`).join('') + (series.length > 1 ? `<div style="margin-top:4px">Total: ${opt.fmt ? opt.fmt(tot) : fmtN(tot)}</div>` : '');
      series.forEach((k, j) => {
        const v = f[k.k] || 0; if (v <= 0) return;
        const y0 = y(acum), y1 = y(acum + v); acum += v;
        const alto = Math.max(0, y0 - y1 - (j ? 2 : 0));
        const ult = series.slice(j + 1).every(z => !(f[z.k] > 0));
        s += ult ? `<path d="M${x},${y1 + alto} V${y1 + 4} q0,-4 4,-4 h${gw - 8} q4,0 4,4 V${y1 + alto} Z" fill="${k.c}"/>` : `<rect x="${x}" y="${y1}" width="${gw}" height="${alto}" fill="${k.c}"/>`;
      });
      s += `<rect x="${iz + i * bw}" y="${ar}" width="${bw}" height="${H - ab - ar}" fill="transparent" data-tip="${esc(tip)}"/>`;
      s += `<text x="${x + gw / 2}" y="${H - 8}" text-anchor="middle">${esc(f.corto || f.etiqueta)}</text>`;
    });
    return s + '</svg>';
  };
  /** Gráfico de torta con el centro vacío y sus referencias al lado: partes = [{ n, v, c (color), d (detalle) }]. */
  SS.torta = (partes, opt) => {
    opt = opt || {}; const f = opt.fmt || fmtN, tot = partes.reduce((a, p) => a + (p.v || 0), 0), R = 48, r = 31, C = 50, aro = (color, mas) => `<circle cx="${C}" cy="${C}" r="${(R + r) / 2}" fill="none" stroke="${color}" stroke-width="${R - r}" ${mas}/>`;
    const pc = p => tot ? Math.round(p.v / tot * 100) : 0, tip = p => esc(`<b>${esc(p.n)}</b>${f(p.v)} · ${pc(p)}%`);
    let ang = -Math.PI / 2, s = '';
    partes.filter(p => p.v > 0).forEach(p => {
      if (p.v >= tot) { s += aro(p.c, `data-tip="${tip(p)}"`); return; }
      const b = ang + p.v / tot * 2 * Math.PI, xy = (a, q) => (C + q * Math.cos(a)).toFixed(2) + ' ' + (C + q * Math.sin(a)).toFixed(2), g = b - ang > Math.PI ? 1 : 0;
      s += `<path d="M${xy(ang, R)} A${R} ${R} 0 ${g} 1 ${xy(b, R)} L${xy(b, r)} A${r} ${r} 0 ${g} 0 ${xy(ang, r)} Z" fill="${p.c}" data-tip="${tip(p)}"/>`; ang = b;
    });
    return `<div class="tta"><div class="tta-g"><svg viewBox="0 0 100 100" role="img" aria-label="${esc((opt.titulo || 'Gráfico') + ': ' + partes.map(p => p.n + ' ' + f(p.v) + ', ' + pc(p) + '%').join('; '))}">${tot ? s : aro('', 'class="tta-no"')}</svg>${tot ? `<span><b class="num">${f(tot)}</b> en total</span>` : ''}</div>
      ${tot ? `<ul>${partes.map(p => `<li><i style="background:${p.c}"></i><span><b>${esc(p.n)}</b><small>${esc(p.d || '')}</small></span><span class="tta-v"><b class="num">${f(p.v)}</b><small>${pc(p)}%</small></span></li>`).join('')}</ul>` : `<p class="sub">${esc(opt.vacio || 'Sin datos.')}</p>`}</div>`;
  };
  // tooltip de los gráficos
  let tipEl = null;
  const tipMover = e => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { if (tipEl) { tipEl.remove(); tipEl = null; } return; }
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; document.body.appendChild(tipEl); }
    tipEl.innerHTML = t.getAttribute('data-tip');
    const x = (e.touches ? e.touches[0].clientX : e.clientX), yy = (e.touches ? e.touches[0].clientY : e.clientY);
    const an = tipEl.offsetWidth; tipEl.style.left = Math.max(8, x + 12 + an + 8 > innerWidth ? x - an - 12 : x + 12) + 'px'; tipEl.style.top = Math.max(8, yy - tipEl.offsetHeight - 12) + 'px';
  };
  document.addEventListener('mousemove', tipMover); document.addEventListener('touchstart', tipMover, { passive: true });
  document.addEventListener('scroll', () => { if (tipEl) { tipEl.remove(); tipEl = null; } }, { passive: true });

  SS.dispositivo = () => {
    const ua = navigator.userAgent;
    const so = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iPhone' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : 'Otro';
    const nav = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : '';
    const pwa = matchMedia('(display-mode: standalone)').matches || navigator.standalone ? ' · App' : '';
    return so + (nav ? ' · ' + nav : '') + pwa;
  };
})();
