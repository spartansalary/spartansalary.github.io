/* Spartan Salary · entrada: ingreso, registro con imagen de seguridad, permisos obligatorios, notificaciones, ubicación y presencia. */
(function () {
  'use strict';
  const SS = window.SS, { esc, $ } = SS, CFG = window.SS_CFG || {};
  const app = () => $('#app');
  const CATS = ['IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

  // pantalla de carga: la de Finance (logo con aro, casco neón, barra y porcentaje)
  SS.pantallaCargando = () => { SS.splash(); };

  const OJO = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/></svg>';
  const ESCUDO = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg>';
  const clave = (id, nombre, ph, ac) => `<div class="lg-rel"><input class="lg-in" id="${id}" name="${nombre}" type="password" autocomplete="${ac}" placeholder="${ph}"><button type="button" class="ojo-btn" data-ojo="${id}" aria-label="Mostrar contraseña">${OJO}</button></div>`;
  // marco de las dos pantallas: panel de marca a la izquierda (compu) y formulario a la derecha
  const marcoLogin = (titulo, sub, cuerpo) => {
    SS.splashFin();
    app().innerHTML = `<div class="login">
      <div class="lg-marca"><div class="neon-casco lg-logo" role="img" aria-label="Spartan Salary"></div><h1>Spartan Salary</h1><p>Tus horas, tu recibo y tu sueldo bajo control. Tus datos, solo tuyos.</p></div>
      <div class="lg-caja lg-entra">
        <div class="lg-cel"><div class="neon-casco lg-logo" role="img" aria-label="Spartan Salary"></div><h1>Spartan Salary</h1></div>
        <div class="lg-cab"><h2>${titulo}</h2><p>${sub}</p></div>
        ${cuerpo}
      </div></div>`;
    app().querySelectorAll('[data-ojo]').forEach(b => b.onclick = () => { const i = $('#' + b.dataset.ojo); i.type = i.type === 'password' ? 'text' : 'password'; b.classList.toggle('on', i.type === 'text'); b.setAttribute('aria-label', i.type === 'text' ? 'Ocultar contraseña' : 'Mostrar contraseña'); });
  };
  const errLogin = (el, msg) => { el.textContent = msg; el.classList.remove('ok'); const c = $('.lg-caja'); if (c) { c.classList.remove('lg-shake'); void c.offsetWidth; c.classList.add('lg-shake'); } };

  // ---------- restaurar contraseña ----------
  const fallos = {};
  const normU = u => String(u || '').trim().toLowerCase();
  const restaurar = async usuario => {
    const err = $('#eIng'); usuario = String(usuario || '').trim();
    if (!usuario) { errLogin(err, 'Escribí tu usuario y tocá de nuevo “restaurar tu contraseña”'); const i = $('#fIng').usuario; if (i) i.focus(); return; }
    await SS.conBoton($('#fIng button[type=submit]'), async () => {
      try {
        await SS.llamar('restaurarClave', [usuario]);
        err.classList.add('ok'); err.textContent = 'Si tu cuenta tiene un Gmail cargado, te enviamos una contraseña provisoria. Revisá tu correo (también spam) e ingresá con ella.';
        const c = $('#lgPass'); if (c) { c.value = ''; c.focus(); }
      } catch (x) { errLogin(err, x.message); SS.snd('error'); }
    });
  };

  // ---------- cambio obligatorio después de entrar con la contraseña provisoria ----------
  SS.pantallaCambioForzado = () => {
    const prov = SS.estado.provTmp || '';
    marcoLogin('Elegí tu contraseña nueva', 'Ingresaste con una contraseña provisoria', `
      <form id="fForz" autocomplete="off" novalidate>
        ${prov ? '' : `<label class="lg-f"><span>Contraseña provisoria</span>${clave('fzProv', 'prov', 'La que te llegó al mail', 'off')}</label>`}
        <label class="lg-f"><span>Contraseña nueva (mínimo 8 caracteres)</span>${clave('fzNueva', 'nueva', 'Tu contraseña nueva', 'new-password')}</label>
        <label class="lg-f"><span>Repetir contraseña nueva</span>${clave('fzNueva2', 'nueva2', 'Repetí la contraseña nueva', 'new-password')}</label>
        <p class="lg-msg" id="eForz"></p>
        <button class="lg-btn" type="submit">Guardar y entrar</button>
        <p class="lg-alt"><button type="button" id="aCancelF">Cancelar</button></p>
      </form>`);
    $('#aCancelF').onclick = () => { SS.estado.provTmp = ''; SS.olvidarSesion(false); SS.pantallaIngreso(); };
    $('#fForz').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, err = $('#eForz'); err.textContent = '';
      const p = prov || f.prov.value, n = f.nueva.value;
      if (!p) { errLogin(err, 'Escribí la contraseña provisoria'); SS.snd('error'); return; }
      if (n.length < 8) { errLogin(err, 'La contraseña nueva debe tener al menos 8 caracteres'); SS.snd('error'); return; }
      if (n !== f.nueva2.value) { errLogin(err, 'Las contraseñas nuevas no coinciden'); SS.snd('error'); return; }
      await SS.conBoton(f.querySelector('button[type=submit]'), async () => {
        try {
          const rec = SS.estado.recTmp !== false;
          const s = await SS.api('cambiarMiClave', p, n, rec);
          SS.estado.provTmp = ''; SS.guardarSesion(s, rec);
          SS.snd('login'); SS.estado.loginNuevo = true;
          await SS.entrar();
        } catch (x) { errLogin(err, x.message); SS.snd('error'); }
      });
    };
  };

  // ---------- ingreso ----------
  SS.pantallaIngreso = (msg, usuario) => {
    const ctas = SS.cuentas();
    marcoLogin('Iniciá sesión', 'Ingresá con tu usuario y contraseña', `
      ${ctas.length ? `<div class="lg-ctas"><p>Tocá tu cuenta para entrar</p>${ctas.map(c => `<div class="lg-cta">
        <button type="button" class="lg-cta-b" data-cuenta="${esc(c.u)}">${c.img ? SS.avatar(c.img, 36) : `<span class="lg-ini">${esc(c.u.charAt(0))}</span>`}<span><b>${esc(c.u)}</b><small>Entrar sin escribir la contraseña</small></span></button>
        <button type="button" class="lg-cta-x" data-olvidar="${esc(c.u)}" aria-label="Quitar ${esc(c.u)}">×</button></div>`).join('')}</div>` : ''}
      <form id="fIng" autocomplete="on" novalidate>
        <label class="lg-f"><span>Usuario</span><input class="lg-in" name="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Tu usuario" value="${esc(usuario || '')}"></label>
        <label class="lg-f"><span>Contraseña</span>${clave('lgPass', 'clave', 'Tu contraseña', 'current-password')}</label>
        <label class="lg-chk"><input type="checkbox" name="recordar" checked> Recordar mi cuenta en este dispositivo</label>
        <p class="lg-olv"><button type="button" id="aOlv">¿Querés restaurar tu contraseña?</button></p>
        <p class="lg-msg" id="eIng">${esc(msg || '')}</p>
        <button class="lg-btn" type="submit">Ingresar</button>
        <p class="lg-alt">¿No tenés cuenta? <button type="button" id="aReg">Crear usuario</button></p>
      </form>`);
    $('#aReg').onclick = () => SS.pantallaRegistro();
    $('#aOlv').onclick = () => restaurar($('#fIng').usuario.value);
    const ctasEl = $('.lg-ctas');
    if (ctasEl) ctasEl.onclick = async e => {
      const o = e.target.closest('[data-olvidar]');
      if (o) { SS.olvidarCuenta(o.dataset.olvidar); return SS.pantallaIngreso('', $('#fIng').usuario.value); }
      const b = e.target.closest('[data-cuenta]'); if (!b) return;
      const c = SS.cuentas().find(x => x.u === b.dataset.cuenta); if (!c) return;
      const err = $('#eIng'); err.textContent = '';
      await SS.conBoton(b, async () => {
        try { const s = await SS.llamar('canjearDispositivo', [c.d]); SS.guardarSesion(s, true); SS.snd('login'); SS.estado.loginNuevo = true; await SS.entrar(); }
        catch (x) { SS.olvidarCuenta(c.u); SS.pantallaIngreso('Volvé a ingresar con tu contraseña', c.u); SS.snd('error'); SS.zumbido(); }
      });
    };
    $('#fIng').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, err = $('#eIng'); err.textContent = '';
      if (!f.usuario.value.trim() || !f.clave.value) { errLogin(err, 'Completá usuario y contraseña'); SS.snd('error'); return; }
      await SS.conBoton(f.querySelector('button[type=submit]'), async () => {
        try {
          const s = await SS.llamar('login', [f.usuario.value, f.clave.value, f.recordar.checked]);
          delete fallos[normU(f.usuario.value)];
          if (s.cambiarClave) { SS.estado.provTmp = f.clave.value; SS.estado.recTmp = f.recordar.checked; SS.guardarSesion(s, false); SS.snd('login'); return SS.entrar(); }   // entró con la provisoria: tiene que elegir una nueva
          SS.guardarSesion(s, f.recordar.checked);
          SS.snd('login'); SS.estado.loginNuevo = true;
          await SS.entrar();
        } catch (x) {
          errLogin(err, x.message); SS.snd('error');
          if (/incorrectos/i.test(x.message)) {                          // a los 3 intentos fallidos se ofrece restaurar la contraseña
            const k = normU(f.usuario.value); fallos[k] = (fallos[k] || 0) + 1;
            if (fallos[k] >= 3) { fallos[k] = 0; SS.confirmar('¿Olvidaste tu contraseña?', 'Fallaste 3 veces. Podés restaurarla: te mandamos una contraseña provisoria al Gmail que cargaste en tu cuenta.', 'Restaurar contraseña').then(si => { if (si) restaurar(f.usuario.value); }); }
          }
        }
      });
    };
  };

  // ---------- registro (pendiente de aprobación) ----------
  SS.pantallaRegistro = () => {
    let img = '';
    marcoLogin('Creá tu cuenta', 'Pedí tu cuenta y el administrador la aprobará', `
      <form id="fReg" autocomplete="on" novalidate>
        <label class="lg-f"><span>Usuario</span><input class="lg-in" name="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30" placeholder="Tu usuario"></label>
        <label class="lg-f"><span>Contraseña</span>${clave('rgPass', 'clave', 'Tu contraseña', 'new-password')}</label>
        <label class="lg-f"><span>Repetir contraseña</span>${clave('rgPass2', 'clave2', 'Repetí tu contraseña', 'new-password')}</label>
        <label class="lg-f"><span>Nombre</span><input class="lg-in" name="nombre" autocomplete="given-name" maxlength="30" placeholder="Ej: Franco"></label>
        <label class="lg-f"><span>Apellido</span><input class="lg-in" name="apellido" autocomplete="family-name" maxlength="30" placeholder="Ej: Perez"></label>
        <label class="lg-f"><span>Categoría</span><select class="lg-in" name="categoria"><option value="">Elegí tu categoría</option>${CATS.map(c => `<option value="${c}">Categoría ${c}</option>`).join('')}</select></label>
        <div class="lg-av"><button type="button" class="lg-av-tg" aria-expanded="false"><span class="lg-av-pv">${ESCUDO}</span><span class="lg-av-tx">Elegí tu imagen de seguridad</span><i aria-hidden="true">▾</i></button>
          <div class="lg-av-pn" hidden><p>La vas a ver cada vez que entres: si no es la tuya, no escribas tu contraseña.</p>
            <div class="lg-av-grid">${SS.AVATARES.map(a => `<button type="button" data-av="${a}" aria-label="Imagen ${a.slice(2)}"><img src="img/${a}.jpg" alt=""></button>`).join('')}</div></div></div>
        <label class="lg-f"><span>Tu Gmail</span><input class="lg-in" name="email" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="tunombre@gmail.com"></label>
        <p class="lg-nota">El administrador tiene que aprobar tu solicitud. Cuando lo haga, se crea tu planilla personal de Google Sheets; con tu Gmail te la compartimos para abrirla desde el celular.</p>
        <label class="lg-chk"><input type="checkbox" name="recordar" checked> Recordar mi cuenta en este dispositivo</label>
        <p class="lg-msg" id="eReg"></p>
        <button class="lg-btn" type="submit">Solicitar cuenta</button>
        <p class="lg-alt">¿Ya tenés cuenta? <button type="button" id="aIng">Ingresar</button></p>
      </form>`);
    $('#aIng').onclick = () => SS.pantallaIngreso();
    const dd = $('.lg-av'), tg = $('.lg-av-tg', dd), pn = $('.lg-av-pn', dd);
    tg.onclick = () => { pn.hidden = !pn.hidden; tg.setAttribute('aria-expanded', String(!pn.hidden)); tg.classList.toggle('open', !pn.hidden); };
    pn.onclick = e => {
      const b = e.target.closest('[data-av]'); if (!b) return; img = b.dataset.av; $('#eReg').textContent = '';
      pn.querySelectorAll('[data-av]').forEach(x => x.classList.toggle('on', x === b));
      $('.lg-av-pv', dd).innerHTML = `<img src="img/${img}.jpg" alt="">`; $('.lg-av-tx', dd).textContent = 'Imagen elegida · tocá para cambiar';
      pn.hidden = true; tg.setAttribute('aria-expanded', 'false'); tg.classList.remove('open');
    };
    $('#fReg').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, err = $('#eReg'); err.textContent = '';
      const v = n => f[n].value.trim();
      const mal = m => { errLogin(err, m); SS.snd('error'); };
      if (v('usuario').length < 3) return mal('El usuario debe tener al menos 3 caracteres');
      if (f.clave.value.length < 8) return mal('La contraseña debe tener al menos 8 caracteres');
      if (f.clave.value !== f.clave2.value) return mal('Las contraseñas no coinciden');
      if (!v('nombre') || !v('apellido')) return mal('Escribí tu nombre y apellido');
      if (!f.categoria.value) return mal('Elegí tu categoría');
      if (!img) return mal('Elegí tu imagen de seguridad');
      if (!/@(gmail|googlemail)\.com$/i.test(v('email'))) return mal('Ingresá un Gmail válido (tunombre@gmail.com)');
      await SS.conBoton(f.querySelector('button[type=submit]'), async () => {
        try {
          await SS.llamar('registrar', [v('usuario'), f.clave.value, v('email'), true, v('nombre') + ' ' + v('apellido'), img, f.categoria.value]);
          SS.snd('guardar');
          marcoLogin('¡Solicitud enviada!', 'Cuando el administrador apruebe tu cuenta te va a llegar un aviso y vas a poder ingresar con tu usuario y contraseña.',
            '<button class="lg-btn" id="bVolver" style="margin-top:22px">Volver al ingreso</button>');
          $('#bVolver').onclick = () => SS.pantallaIngreso('', v('usuario'));
        } catch (x) { mal(x.message); }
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
    SS.splashFin();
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
    SS.splashFin();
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
      SS.refrescarAvisos(true);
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
  let noLeidosAnt = null;
  SS.refrescarAvisos = async (llego) => {
    try {
      const r = await SS.api('avisosResumen'); SS.estado.avisos = r;
      // aviso nuevo con la app abierta: confeti, sonido y vibración (como Finance)
      if (noLeidosAnt !== null && r.noLeidos > noLeidosAnt) SS.alerta(); else if (llego) SS.notif();
      noLeidosAnt = r.noLeidos;
      const b = document.querySelector('a[href="#avisos"].btn-ic');
      if (b) { const v = b.querySelector('.badge'); if (v) v.remove(); if (r.noLeidos) b.insertAdjacentHTML('beforeend', `<span class="badge">${r.noLeidos > 9 ? '9+' : r.noLeidos}</span>`); }
    } catch (_) { }
  };
})();
