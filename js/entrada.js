/* Spartan Salary · entrada: ingreso, registro con imagen de seguridad, permisos obligatorios, notificaciones, ubicación y presencia. */
(function () {
  'use strict';
  const SS = window.SS, { esc, $ } = SS, CFG = window.SS_CFG || {};
  const app = () => $('#app');
  const CATS = ['IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

  SS.pantallaCargando = (txt) => {
    app().innerHTML = `<div class="entrada"><div class="cargando"><img class="casco" src="img/casco.webp" alt="">
      <div class="loader" aria-hidden="true"><i></i><i></i><i></i></div><p class="sub" style="margin:0">${esc(txt || 'Preparando tu sueldo…')}</p></div></div>`;
  };

  // ---------- ingreso ----------
  SS.pantallaIngreso = (msg) => {
    app().innerHTML = `<div class="entrada"><form id="fIng" autocomplete="on" novalidate>
      <img class="casco" src="img/casco.webp" alt="Spartan Salary">
      <h1>Spartan <span>Salary</span></h1><p class="lema">Iniciá sesión para continuar</p>
      <label class="campo"><span>Usuario</span><input class="in" name="usuario" autocomplete="username" autocapitalize="none" required></label>
      <label class="campo"><span>Contraseña</span><input class="in" name="clave" type="password" autocomplete="current-password" required></label>
      <label class="chk"><input type="checkbox" name="recordar" checked> Recordar mi cuenta en este dispositivo</label>
      <p class="err" id="eIng">${esc(msg || '')}</p>
      <button class="btn ancho" type="submit">Ingresar</button>
      <p style="text-align:center;margin-top:18px;color:var(--tx3);font-size:14px">¿No tenés cuenta? <a href="#" id="aReg">Crear usuario</a></p>
    </form></div>`;
    $('#aReg').onclick = e => { e.preventDefault(); SS.pantallaRegistro(); };
    $('#fIng').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, err = $('#eIng'); err.textContent = '';
      if (!f.usuario.value.trim() || !f.clave.value) { err.textContent = 'Completá usuario y contraseña'; return; }
      await SS.conBoton(f.querySelector('button[type=submit]'), async () => {
        try {
          const s = await SS.llamar('login', [f.usuario.value, f.clave.value, f.recordar.checked]);
          SS.guardarSesion(s, f.recordar.checked);
          SS.sonar('ok');
          await SS.entrar();
        } catch (x) { err.textContent = x.message; SS.sonar('mal'); }
      });
    };
  };

  // ---------- registro (pendiente de aprobación) ----------
  SS.pantallaRegistro = () => {
    let img = '';
    app().innerHTML = `<div class="entrada" style="justify-content:flex-start"><form id="fReg" novalidate>
      <img class="casco" src="img/casco.webp" alt="" style="width:86px">
      <h1>Crear usuario</h1><p class="lema">El administrador aprueba tu cuenta antes de que puedas entrar.</p>
      <label class="campo"><span>Nombre y apellido</span><input class="in" name="nombre" autocomplete="name" required></label>
      <label class="campo"><span>Usuario</span><input class="in" name="usuario" autocomplete="username" autocapitalize="none" minlength="3" maxlength="30" required></label>
      <label class="campo"><span>Gmail</span><input class="in" name="email" type="email" autocomplete="email" placeholder="tunombre@gmail.com" required></label>
      <label class="campo"><span>Categoría</span><select class="in" name="categoria" required><option value="">Elegí tu categoría</option>${CATS.map(c => `<option>${c}</option>`).join('')}</select></label>
      <label class="campo"><span>Contraseña (mínimo 8)</span><input class="in" name="clave" type="password" autocomplete="new-password" minlength="8" required></label>
      <label class="campo"><span>Repetí la contraseña</span><input class="in" name="clave2" type="password" autocomplete="new-password" required></label>
      <div class="campo"><span class="k" style="display:block;margin-bottom:8px">Imagen de seguridad</span>
        <p class="sub" style="margin:0 0 10px">La vas a ver cada vez que entres: si no es la tuya, no escribas tu contraseña.</p>
        <div class="avs" id="avs">${SS.AVATARES.map(a => `<button type="button" data-av="${a}" aria-label="Imagen ${a.slice(2)}"><img src="img/${a}.jpg" alt=""></button>`).join('')}</div></div>
      <p class="err" id="eReg"></p>
      <button class="btn ancho" type="submit">Enviar solicitud</button>
      <p style="text-align:center;margin-top:16px;font-size:14px"><a href="#" id="aIng">Ya tengo cuenta</a></p>
    </form></div>`;
    $('#aIng').onclick = e => { e.preventDefault(); SS.pantallaIngreso(); };
    $('#avs').onclick = e => { const b = e.target.closest('[data-av]'); if (!b) return; img = b.dataset.av; document.querySelectorAll('#avs button').forEach(x => x.classList.toggle('on', x === b)); };
    $('#fReg').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, err = $('#eReg'); err.textContent = '';
      const v = n => f[n].value.trim();
      if (v('nombre').split(/\s+/).length < 2) return void (err.textContent = 'Escribí tu nombre y apellido');
      if (v('usuario').length < 3) return void (err.textContent = 'El usuario debe tener al menos 3 caracteres');
      if (!/@(gmail|googlemail)\.com$/i.test(v('email'))) return void (err.textContent = 'Ingresá un Gmail válido (tunombre@gmail.com)');
      if (!f.categoria.value) return void (err.textContent = 'Elegí tu categoría');
      if (f.clave.value.length < 8) return void (err.textContent = 'La contraseña debe tener al menos 8 caracteres');
      if (f.clave.value !== f.clave2.value) return void (err.textContent = 'Las contraseñas no coinciden');
      if (!img) return void (err.textContent = 'Elegí una imagen de seguridad');
      await SS.conBoton(f.querySelector('button[type=submit]'), async () => {
        try {
          await SS.llamar('registrar', [v('usuario'), f.clave.value, v('email'), true, v('nombre'), img, f.categoria.value]);
          app().innerHTML = `<div class="entrada"><div class="caja" style="text-align:center"><img class="casco" src="img/casco.webp" alt="">
            <h1>¡Solicitud enviada!</h1><p class="lema">Cuando el administrador apruebe tu cuenta te va a llegar un aviso y vas a poder ingresar con tu usuario y contraseña.</p>
            <button class="btn ancho" id="bVolver">Volver al ingreso</button></div></div>`;
          $('#bVolver').onclick = () => SS.pantallaIngreso();
        } catch (x) { err.textContent = x.message; SS.sonar('mal'); }
      });
    };
  };

  // ---------- permisos obligatorios (como Finance) ----------
  const permisoClave = () => 'ss_perm:' + ((SS.sesion || {}).usuario || '');
  const permisosOk = () => {
    try {
      if (localStorage.getItem(permisoClave()) !== 'si') return false;
      if ('Notification' in window && Notification.permission === 'denied') return false;
      return true;
    } catch (_) { return true; }
  };
  SS.pedirPermisos = () => new Promise(listo => {
    if (permisosOk()) return listo(true);
    app().innerHTML = `<div class="entrada"><div class="caja">
      <img class="casco" src="img/casco.webp" alt="" style="width:90px">
      <h1 style="font-size:23px">¿Aceptás todos los permisos que necesita la app?</h1>
      <p class="lema">Los necesitamos para avisarte cuándo subís, cuándo llega el recibo y para que la app funcione completa.</p>
      <div class="permiso"><i>🔔</i><span><b>Notificaciones</b><small>Subida, recibo, paritarias y recordatorio del día</small></span></div>
      <div class="permiso"><i>📍</i><span><b>Ubicación</b><small>Solo la ciudad aproximada al abrir la app</small></span></div>
      <div class="permiso" style="border:0"><i>📷</i><span><b>Cámara y archivos</b><small>Para subir el PDF o la foto del recibo</small></span></div>
      <p class="sub" style="margin:14px 0">Tu celular te va a mostrar un aviso por cada uno: tocá "Permitir".</p>
      <div class="acciones"><button class="btn sec" id="pNo">No</button><button class="btn" id="pSi">Sí, acepto</button></div></div></div>`;
    $('#pNo').onclick = () => bloqueo(listo);
    $('#pSi').onclick = async () => {
      let ok = true;
      try { if ('Notification' in window && Notification.permission !== 'granted') ok = (await Notification.requestPermission()) === 'granted'; } catch (_) { }
      const geo = await pedirUbicacion(true);
      if (geo === 'denied') ok = false;
      if (!ok) return bloqueo(listo);
      try { localStorage.setItem(permisoClave(), 'si'); } catch (_) { }
      SS.pushRefrescar(true);
      listo(true);
    };
  });
  function bloqueo(listo) {
    app().innerHTML = `<div class="entrada"><div class="caja">
      <img class="casco" src="img/casco.webp" alt="" style="width:80px;filter:grayscale(.6) drop-shadow(0 0 12px rgba(255,77,94,.4));animation:none">
      <h1 style="font-size:23px">No podés continuar desde este dispositivo</h1>
      <p class="lema">Para ingresar a la app es necesario aceptar sus permisos.</p>
      <details class="c" style="background:#0B120E"><summary style="cursor:pointer;font-weight:700">¿Cómo lo soluciono?</summary>
        <p class="sub" style="margin:10px 0 0;line-height:1.5">En Android: mantené apretado el ícono de la app → Información → Permisos → Permitir.<br>En iPhone: Ajustes → Notificaciones → Spartan Salary → Permitir.<br>En la compu: tocá el candado al lado de la dirección → Permisos → Permitir.</p></details>
      <p style="text-align:center;margin:18px 0 6px;font-weight:700">¿Querés continuar o cerrar?</p>
      <div class="acciones"><button class="btn sec" id="bCerrar">Cerrar</button><button class="btn" id="bSeguir">Continuar</button></div>
      <p class="sub" style="text-align:center;margin-top:12px">Código de error: SS-301</p></div></div>`;
    $('#bSeguir').onclick = () => { try { localStorage.removeItem(permisoClave()); } catch (_) { } SS.pedirPermisos().then(listo); };
    $('#bCerrar').onclick = () => { SS.salir(); listo(false); };
  }

  // ---------- ubicación aproximada (con permiso; una vez por apertura) ----------
  function pedirUbicacion(primera) {
    return new Promise(ok => {
      if (!('geolocation' in navigator)) return ok('no');
      navigator.geolocation.getCurrentPosition(p => {
        SS.api('ubicacion', p.coords.latitude, p.coords.longitude, SS.dispositivo()).catch(() => { });
        ok('granted');
      }, err => ok(err && err.code === 1 ? 'denied' : 'error'), { enableHighAccuracy: false, timeout: primera ? 20000 : 12000, maximumAge: 600000 });
    });
  }
  SS.ubicacionAlAbrir = () => { if ((SS.pref || {}).sinUbicacion) return; try { navigator.permissions.query({ name: 'geolocation' }).then(s => { if (s.state === 'granted') pedirUbicacion(false); }).catch(() => { }); } catch (_) { } };

  // ---------- presencia (latido mientras la app está a la vista) ----------
  let latT = 0;
  SS.latidos = () => {
    clearInterval(latT);
    const l = () => { if (document.visibilityState === 'visible' && SS.sesion) SS.api('latido', SS.dispositivo()).catch(() => { }); };
    l(); latT = setInterval(l, 60000);
    document.addEventListener('visibilitychange', l);
  };

  // ---------- notificaciones push (Firebase Cloud Messaging) ----------
  const FCM_JS = 'https://www.gstatic.com/firebasejs/10.12.2/';
  let fcm = null;
  SS.pushSoporta = () => !!(CFG.FCM && CFG.FCM_VAPID && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
  const cargarJs = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar el servicio de notificaciones.')); document.head.appendChild(s); });
  async function fcmListo() {
    if (fcm) return fcm;
    if (!window.firebase) { await cargarJs(FCM_JS + 'firebase-app-compat.js'); await cargarJs(FCM_JS + 'firebase-messaging-compat.js'); }
    if (!window.firebase.apps.length) window.firebase.initializeApp(CFG.FCM);
    fcm = window.firebase.messaging();
    fcm.onMessage(p => {
      const d = (p && p.data) || {};
      navigator.serviceWorker.ready.then(r => r.showNotification(d.titulo || 'Spartan Salary', { body: d.texto || '', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: d.tag || ('ss-' + Date.now()), data: { ir: d.ir || '' } })).catch(() => { });
      SS.sonar('aviso'); SS.refrescarAvisos();
    });
    return fcm;
  }
  SS.pushActivar = async () => {
    if (!SS.pushSoporta()) throw new Error('Las notificaciones todavía no están configuradas en esta instalación.');
    if (Notification.permission === 'denied') throw new Error('Las notificaciones están bloqueadas. Activalas en los ajustes del celular.');
    if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') throw new Error('No diste el permiso de notificaciones');
    const m = await fcmListo(), reg = await navigator.serviceWorker.ready;
    const t = await m.getToken({ vapidKey: CFG.FCM_VAPID, serviceWorkerRegistration: reg });
    if (!t) throw new Error('No se pudo registrar este dispositivo');
    await SS.api('pushRegistrar', t, SS.dispositivo());
    try { localStorage.setItem('ss_push', t); localStorage.setItem('ss_push_t', String(Date.now())); } catch (_) { }
    return t;
  };
  SS.pushRefrescar = (forzar) => {
    try {
      if (!SS.pushSoporta() || !SS.sesion || Notification.permission !== 'granted') return;
      fcmListo().catch(() => { });
      if (!forzar && localStorage.getItem('ss_push') && Date.now() - Number(localStorage.getItem('ss_push_t') || 0) < 864e5) return;
      SS.pushActivar().catch(() => { });
    } catch (_) { }
  };

  // ---------- avisos (campanita) ----------
  SS.refrescarAvisos = async () => {
    try {
      const r = await SS.api('avisosResumen'); SS.estado.avisos = r;
      const b = document.querySelector('a[href="#avisos"].btn-ic');
      if (b) { const v = b.querySelector('.badge'); if (v) v.remove(); if (r.noLeidos) b.insertAdjacentHTML('beforeend', `<span class="badge">${r.noLeidos > 9 ? '9+' : r.noLeidos}</span>`); }
    } catch (_) { }
  };
})();
