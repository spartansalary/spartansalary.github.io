/* Spartan Salary · arranque: sesión, permisos, datos y primera pantalla. */
(function () {
  'use strict';
  const SS = window.SS;

  SS.entrar = async () => {
    const ok = await SS.pedirPermisos();
    if (!ok) return;
    SS.pantallaCargando();
    try { await SS.cargarDatos(); }
    catch (e) { if (!SS.sesion) return; SS.pantallaIngreso(e.message); return; }
    SS.ir();
    SS.refrescarAvisos(); SS.latidos(); SS.ubicacionAlAbrir(); SS.pushRefrescar();
    // administradores: lluvia de código después de la carga (una vez por apertura; se corta sola a los 3,5 s)
    try {
      if (SS.esAdmin() && !sessionStorage.getItem('ss_lluvia')) { sessionStorage.setItem('ss_lluvia', '1'); await SS.splashFin(); SS.lluvia(); }
    } catch (_) { }
  };

  SS.iniciar = async () => {
    SS.aplicarTema();
    if (SS.sesion && SS.sesion.token) {
      SS.pantallaCargando();
      try { const u = await SS.llamar('validarSesion', [SS.sesion.token]); Object.assign(SS.sesion, u); return SS.entrar(); }
      catch (_) { /* sesión vencida: se prueba con el dispositivo recordado */ }
    }
    const dt = SS.tokenDispositivo();
    if (dt) {
      SS.pantallaCargando();
      try { const s = await SS.llamar('canjearDispositivo', [dt]); SS.guardarSesion(s, true); return SS.entrar(); }
      catch (_) { SS.olvidarSesion(true); }
    }
    SS.pantallaIngreso();
  };

  // tocar una notificación con la app abierta
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.ssIr) { location.hash = e.data.ssIr; SS.refrescarAvisos(); } });
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
  }
  // al volver a la app se actualiza la campanita
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && SS.estado.datos) SS.refrescarAvisos(); });

  SS.iniciar();
})();
