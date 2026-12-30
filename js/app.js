/* Spartan Salary · arranque: sesión, permisos, datos y primera pantalla. */
(function () {
  'use strict';
  const SS = window.SS;

  SS.entrar = async (yaPintado) => {
    const ok = await SS.pedirPermisos();
    if (!ok) return;
    if (!yaPintado) SS.pantallaCargando();
    try { await SS.cargarDatos(); }
    catch (e) { if (!SS.sesion) return; if (e.red) return SS.sinConexion(true); SS.pantallaIngreso(e.message); return; }
    // administradores: la lluvia de código solo al iniciar sesión (no al recargar); tapa la pantalla antes de pintar el inicio
    const lluvia = SS.esAdmin() && SS.estado.loginNuevo;
    SS.estado.loginNuevo = false;
    if (lluvia) { try { SS.lluvia(); } catch (_) { } }
    if (yaPintado) { if (!/^#?cargar/.test(location.hash) && !document.querySelector('.hoja')) SS.ir(); } else SS.ir();
    SS.refrescarAvisos(); SS.latidos(); SS.ubicacionAlAbrir(); SS.pushRefrescar(); SS.preguntarComoEmpezar();
    SS.leerLicencias().then(c => { if (c && /^#?(inicio|calendario|estadisticas)?$/.test(location.hash) && !document.querySelector('.hoja')) SS.ir(); }).catch(() => { });
  };

  SS.iniciar = async () => {
    SS.aplicarTema();
    if (!SS.sesion) await SS.pedirSesion();
    // al recargar con la sesión abierta: se muestra enseguida lo último que había (sin pantalla negra) y se actualiza de fondo
    const copia = SS.sesion && SS.sesion.token ? SS.datosGuardados() : null;
    const sp = document.getElementById('splash');
    if (copia && sp) sp.hidden = true;
    document.documentElement.classList.remove('rapido');
    if (copia) {
      if (!await SS.pedirPermisos()) return;
      SS.estado.datos = copia; SS.estado.mesesCargados = {};
      SS.ir();
      try { const u = await SS.llamar('validarSesion', [SS.sesion.token]); Object.assign(SS.sesion, u); return SS.entrar(true); }
      catch (e) { if (e.red) return SS.sinConexion(true); SS.estado.datos = null; SS.pantallaCargando(); }
    }
    if (!copia && SS.sesion && SS.sesion.token) {
      SS.pantallaCargando();
      try { const u = await SS.llamar('validarSesion', [SS.sesion.token]); Object.assign(SS.sesion, u); return SS.entrar(); }
      catch (e) { if (e.red) return SS.sinConexion(true); /* sesión vencida: se prueba con el dispositivo recordado */ }
    }
    const dt = SS.tokenDispositivo();
    if (dt) {
      SS.pantallaCargando();
      try { const s = await SS.llamar('canjearDispositivo', [dt]); SS.guardarSesion(s, true); return SS.entrar(); }
      catch (e) { if (e.red) return SS.sinConexion(true); SS.olvidarSesion(true); }
    }
    SS.pantallaIngreso();
  };

  // tocar una notificación con la app abierta
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.ssIr) { const h = '#' + e.data.ssIr; if (location.hash !== h) location.hash = h; else if (!/^#cargar/.test(h) && SS.estado.datos) SS.ir(); SS.refrescarAvisos(); } });
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
    // cuando entra una versión nueva, la app se recarga sola una vez (salvo que estés cargando un día)
    const habiaSW = !!navigator.serviceWorker.controller; let recargando = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!habiaSW || recargando || /^#?cargar/.test(location.hash) || document.querySelector('.hoja')) return;
      recargando = true; location.reload();
    });
  }
  // al volver a la app se actualiza la campanita
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && SS.estado.datos) SS.refrescarAvisos(); });

  // ---------- sin conexión (como Finance): tapa la app y sigue sola cuando vuelve internet ----------
  let alArrancar = false, buscando = 0;
  const capaOff = () => document.getElementById('sinRed');
  // se pregunta con HEAD porque el service worker no lo contesta con lo guardado: si responde, hay internet de verdad
  const hayRed = async () => { try { return navigator.onLine !== false && (await fetch('config.js', { method: 'HEAD', cache: 'no-store' })).ok; } catch (_) { return false; } };
  const volvio = () => { clearTimeout(buscando); if (alArrancar) return location.reload(); const d = capaOff(); if (d) d.remove(); };
  const buscar = async () => { clearTimeout(buscando); if (!capaOff()) return; if (await hayRed()) return volvio(); if (navigator.onLine !== false) buscando = setTimeout(buscar, 2500); };
  /** arranque: la app no llegó a abrir, así que al volver la conexión se recarga (la sesión queda guardada). */
  SS.sinConexion = arranque => {
    if (arranque) alArrancar = true;
    if (capaOff()) return;
    const d = document.createElement('div'); d.id = 'sinRed'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'srT'); d.setAttribute('aria-describedby', 'srX');
    d.innerHTML = `<div class="sr-in"><div class="sr-ico"><svg viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="sr-wf"><path d="M16 52a62 62 0 0188 0"/><path d="M30 67a42 42 0 0160 0"/><path d="M44 82a22 22 0 0132 0"/></g><circle cx="60" cy="96" r="6"/><path class="sr-x" d="M20 20l80 80"/></svg></div>
      <h2 id="srT">Sin conexión a internet</h2><p id="srX">No pudimos conectarnos. Revisá tu Wi-Fi o tus datos móviles y volvé a intentar. Apenas vuelva la conexión, la app sigue sola.</p><button type="button" class="sr-b">Reintentar</button></div>`;
    document.body.appendChild(d);
    const b = d.querySelector('.sr-b'); b.focus({ preventScroll: true });
    d.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); b.focus(); } e.stopPropagation(); });
    b.onclick = async () => { if (b.disabled) return; b.disabled = true; b.innerHTML = SS.cargandoBtn('Comprobando…'); const [ok] = await Promise.all([hayRed(), new Promise(r => setTimeout(r, 700))]); if (ok) return volvio(); b.disabled = false; b.textContent = 'Reintentar'; b.focus(); };
  };
  window.addEventListener('offline', () => SS.sinConexion());
  window.addEventListener('online', buscar);

  if (navigator.onLine === false) SS.sinConexion(true); else SS.iniciar();
})();
