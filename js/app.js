/* Spartan Salary · arranque: sesión, permisos, datos y primera pantalla. */
(function () {
  'use strict';
  const SS = window.SS;

  SS.entrar = async (yaPintado) => {
    if (SS.sesion && SS.sesion.cambiarClave) return SS.pantallaCambioForzado();      // entró con una contraseña provisoria: primero elige una nueva
    const ok = await SS.pedirPermisos();
    if (!ok) return;
    if (!yaPintado) SS.pantallaCargando();
    try { await SS.cargarDatos(); }
    catch (e) { if (!SS.sesion) return; SS.pantallaIngreso(e.message); return; }
    // administradores: la lluvia de código solo al iniciar sesión (no al recargar); tapa la pantalla antes de pintar el inicio
    const lluvia = SS.esAdmin() && SS.estado.loginNuevo;
    SS.estado.loginNuevo = false;
    if (lluvia) { try { SS.lluvia(); } catch (_) { } }
    if (yaPintado) { if (!/^#?cargar/.test(location.hash) && !document.querySelector('.hoja')) SS.ir(); } else SS.ir();
    SS.refrescarAvisos(); SS.latidos(); SS.ubicacionAlAbrir(); SS.pushRefrescar();
  };

  SS.iniciar = async () => {
    SS.aplicarTema();
    // al recargar con la sesión abierta: se muestra enseguida lo último que había (sin pantalla negra) y se actualiza de fondo
    const copia = SS.sesion && SS.sesion.token ? SS.datosGuardados() : null;
    const sp = document.getElementById('splash');
    if (copia && sp) sp.hidden = true;
    document.documentElement.classList.remove('rapido');
    if (copia) {
      SS.estado.datos = copia; SS.estado.mesesCargados = {};
      SS.ir();
      try { const u = await SS.llamar('validarSesion', [SS.sesion.token]); Object.assign(SS.sesion, u); return SS.entrar(true); }
      catch (_) { SS.estado.datos = null; SS.pantallaCargando(); }
    }
    if (!copia && SS.sesion && SS.sesion.token) {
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
    // cuando entra una versión nueva, la app se recarga sola una vez (salvo que estés cargando un día)
    const habiaSW = !!navigator.serviceWorker.controller; let recargando = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!habiaSW || recargando || /^#?cargar/.test(location.hash) || document.querySelector('.hoja')) return;
      recargando = true; location.reload();
    });
  }
  // al volver a la app se actualiza la campanita
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && SS.estado.datos) SS.refrescarAvisos(); });

  SS.iniciar();
})();
