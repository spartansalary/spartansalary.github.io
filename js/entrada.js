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
    SS.colorBarra();
  };
  const errLogin = (el, msg) => { el.textContent = msg; el.classList.remove('ok'); const c = $('.lg-caja'); if (c) { c.classList.remove('lg-shake'); void c.offsetWidth; c.classList.add('lg-shake'); } };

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
        <p class="lg-msg" id="eIng" role="status">${esc(msg || '')}</p>
        <button class="lg-btn" type="submit">Ingresar</button>
        <p class="lg-alt">¿No tenés cuenta? <button type="button" id="aReg">Crear usuario</button></p>
      </form>`);
    $('#aReg').onclick = () => SS.pantallaRegistro();
    $('#aOlv').onclick = () => restaurar();
    const ctasEl = $('.lg-ctas');
    if (ctasEl) ctasEl.onclick = async e => {
      const o = e.target.closest('[data-olvidar]');
      if (o) { SS.olvidarCuenta(o.dataset.olvidar); return SS.pantallaIngreso('', $('#fIng').usuario.value); }
      const b = e.target.closest('[data-cuenta]'); if (!b) return;
      const c = SS.cuentas().find(x => x.u === b.dataset.cuenta); if (!c) return;
      const err = $('#eIng'); err.textContent = '';
      const caja = b.closest('.lg-caja'); if (caja.classList.contains('ocupada')) return; caja.classList.add('ocupada');
      await SS.conBoton($('#fIng button[type=submit]'), async () => {
        try { const s = await SS.llamar('canjearDispositivo', [c.d]); SS.guardarSesion(s, true); SS.snd('login'); SS.estado.loginNuevo = true; await SS.entrar(); }
        catch (x) { if (x.red) { errLogin(err, x.message); SS.snd('error'); return; } SS.olvidarCuenta(c.u); SS.pantallaIngreso('Volvé a ingresar con tu contraseña', c.u); SS.snd('error'); SS.zumbido(); }
      }, SS.cargandoBtn('Ingresando…'));
      caja.classList.remove('ocupada');
    };
    $('#fIng').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, err = $('#eIng'); err.textContent = '';
      if (!f.usuario.value.trim() || !f.clave.value) { errLogin(err, 'Completá usuario y contraseña'); SS.snd('error'); return; }
      await SS.conBoton(f.querySelector('button[type=submit]'), async () => {
        try {
          const s = await SS.llamar('login', [f.usuario.value, f.clave.value, f.recordar.checked]);
          if (s.cambiarClave) return SS.pantallaClaveNueva(s.usuario, f.clave.value, f.recordar.checked);
          fallos = {}; SS.guardarSesion(s, f.recordar.checked);
          SS.snd('login'); SS.estado.loginNuevo = true;
          await SS.entrar();
        } catch (x) {
          errLogin(err, x.message); SS.snd('error');
          const k = f.usuario.value.trim().toLowerCase(); if (/incorrectos/.test(x.message) && (fallos[k] = (fallos[k] || 0) + 1) === 3) ofrecer();
        }
      }, SS.cargandoBtn('Ingresando…'));
    };
  };

  // ---------- restaurar la contraseña (como Finance): llega una provisoria al Gmail y al entrar se elige una nueva ----------
  let fallos = {};
  async function restaurar() {
    const f = $('#fIng'), err = $('#eIng'), u = f.usuario.value.trim(); err.textContent = ''; err.classList.remove('ok');
    if (!u) { errLogin(err, 'Escribí tu usuario y tocá de nuevo "restaurar tu contraseña"'); SS.snd('error'); f.usuario.focus(); return; }
    const caja = f.closest('.lg-caja'); if (caja.classList.contains('ocupada')) return; caja.classList.add('ocupada');
    await SS.conBoton(f.querySelector('button[type=submit]'), async () => {
      try {
        await SS.llamar('restaurarClave', [u]); f.clave.value = '';
        err.classList.add('ok'); err.textContent = 'Si tu cuenta tiene un Gmail cargado, te enviamos una contraseña provisoria. Revisá tu correo (también spam) e ingresá con ella.'; SS.snd('guardar');
      } catch (x) { errLogin(err, /no permitida/i.test(x.message) ? 'Todavía no está disponible. Pedile al administrador que te cambie la contraseña.' : x.message); SS.snd('error'); }
    }, SS.cargandoBtn('Enviando…'));
    caja.classList.remove('ocupada'); f.clave.focus();
  }
  const ofrecer = async () => { if (await SS.confirmar('🔑 ¿Olvidaste tu contraseña?', 'Fallaste 3 veces. Podés restaurarla: te mandamos una contraseña provisoria al Gmail que cargaste en tu cuenta.', 'Restaurar')) setTimeout(restaurar, 0); };
  SS.pantallaClaveNueva = (usuario, prov, rec) => {
    marcoLogin('Elegí tu contraseña nueva', 'Entraste con la provisoria: ahora poné la tuya', `
      <form id="fNue" autocomplete="on" novalidate>
        <input type="text" name="usuario" autocomplete="username" value="${esc(usuario)}" hidden>
        <label class="lg-f"><span>Contraseña nueva</span>${clave('nuPass', 'clave', 'Mínimo 8 caracteres', 'new-password')}</label>
        <label class="lg-f"><span>Repetir contraseña</span>${clave('nuPass2', 'clave2', 'Repetí tu contraseña', 'new-password')}</label>
        <p class="lg-msg" id="eNue" role="status"></p>
        <button class="lg-btn" type="submit">Guardar y entrar</button>
        <p class="lg-alt"><button type="button" id="aCan">Cancelar</button></p>
      </form>`);
    $('#aCan').onclick = () => SS.pantallaIngreso('', usuario); $('#fNue').clave.focus();
    $('#fNue').onsubmit = async e => {
      e.preventDefault(); const f = e.target, err = $('#eNue'), mal = m => { errLogin(err, m); SS.snd('error'); }; err.textContent = '';
      if (f.clave.value.length < 8) return mal('La contraseña debe tener al menos 8 caracteres');
      if (f.clave.value !== f.clave2.value) return mal('Las contraseñas no coinciden');
      await SS.conBoton(f.querySelector('button[type=submit]'), async () => {
        try { const s = await SS.llamar('cambiarConProvisoria', [usuario, prov, f.clave.value, rec]); fallos = {}; SS.guardarSesion(s, rec); SS.snd('login'); SS.estado.loginNuevo = true; await SS.entrar(); }
        catch (x) { mal(x.message); }
      }, SS.cargandoBtn('Guardando…'));
    };
  };

  // ---------- registro (pendiente de aprobación) ----------
  SS.pantallaRegistro = () => {
    let img = '', ped = null;
    marcoLogin('Creá tu cuenta', 'Pedí tu cuenta y el administrador la aprobará', `
      <form id="fReg" autocomplete="on" novalidate>
        <label class="lg-f"><span>Usuario</span><input class="lg-in" name="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30" placeholder="Tu usuario"></label>
        <label class="lg-f"><span>Contraseña</span>${clave('rgPass', 'clave', 'Tu contraseña', 'new-password')}</label>
        <label class="lg-f"><span>Repetir contraseña</span>${clave('rgPass2', 'clave2', 'Repetí tu contraseña', 'new-password')}</label>
        <label class="lg-f"><span>Nombre</span><input class="lg-in" name="nombre" autocomplete="given-name" maxlength="30" placeholder="Ej: Franco"></label>
        <label class="lg-f"><span>Apellido</span><input class="lg-in" name="apellido" autocomplete="family-name" maxlength="30" placeholder="Ej: Perez"></label>
        <label class="lg-pdf"><i>${SS.ic.subir}</i><span><b>Subí tu último recibo (PDF)</b><small>Opcional. Completa tu empresa y categoría, y te habilitan más rápido.</small></span><input type="file" accept="application/pdf" class="sr" name="recibo"></label>
        <p class="lg-nota lg-priv" hidden>El PDF queda guardado en el Drive privado del administrador, para verificar tus datos.</p>
        <label class="lg-f"><span>Empresa</span><input class="lg-in" name="empresa" autocomplete="organization" maxlength="60" placeholder="Nombre de tu empresa"></label>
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
    $('#fReg').recibo.onchange = async e => {
      const f = $('#fReg'), a = e.target.files[0], caja = $('.lg-pdf'), t = $('b', caja), s = $('small', caja), err = $('#eReg'); if (!a) return; e.target.value = '';
      ped = null; err.textContent = ''; f.categoria.disabled = false; caja.classList.remove('listo'); $('.lg-priv').hidden = true; t.textContent = 'Leyendo…'; s.textContent = a.name;
      try {
        const l = await SS.leerReciboPedido(a); if (!f.isConnected) return; ped = l;
        f.categoria.value = l.categoria; f.categoria.disabled = true;   // la categoría la dice el recibo
        if (l.empresa) f.empresa.value = l.empresa;
        caja.classList.remove('mal'); caja.classList.add('listo'); $('.lg-priv').hidden = false; t.textContent = 'Recibo de ' + SS.nombreMes(l.periodo).toLowerCase() + ' listo'; s.textContent = 'Categoría ' + l.categoria + ' · tocá para cambiarlo';
      } catch (x) { t.textContent = 'Subí tu último recibo (PDF)'; s.textContent = 'Opcional. ' + x.message; caja.classList.add('mal'); setTimeout(() => caja.classList.remove('mal'), 2500); SS.snd('error'); }
    };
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
      if (v('empresa').length < 2) return mal('Escribí el nombre de tu empresa');
      if (!f.categoria.value) return mal('Elegí tu categoría');
      if (!img) return mal('Elegí tu imagen de seguridad');
      if (!/@(gmail|googlemail)\.com$/i.test(v('email'))) return mal('Ingresá un Gmail válido (tunombre@gmail.com)');
      await SS.conBoton(f.querySelector('button[type=submit]'), async () => {
        try {
          await SS.llamar('registrar', [v('usuario'), f.clave.value, v('email'), true, v('nombre') + ' ' + v('apellido'), img, f.categoria.value, v('empresa'), ped ? Object.assign({}, ped, { empresa: v('empresa') }) : null]);
          SS.snd('guardar');
          marcoLogin('¡Solicitud enviada!', 'Cuando el administrador apruebe tu cuenta te va a llegar un aviso y vas a poder ingresar con tu usuario y contraseña.',
            '<button class="lg-btn" id="bVolver" style="margin-top:22px">Volver al ingreso</button>');
          $('#bVolver').onclick = () => SS.pantallaIngreso('', v('usuario'));
        } catch (x) { mal(x.message); }
      }, SS.cargandoBtn('Enviando…'));
    };
  };

  // ---------- permisos obligatorios (como Finance) ----------
  const permisoClave = () => 'ss_perm:' + ((SS.sesion || {}).usuario || '');
  const NOM_PERM = { notificaciones: 'Notificaciones', ubicacion: 'Ubicación', camara: 'Cámara' };
  const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const aceptados = () => { try { return JSON.parse(localStorage.getItem(permisoClave() + ':ok') || '{}'); } catch (_) { return {}; } };
  const anotar = k => { try { localStorage.setItem(permisoClave() + ':ok', JSON.stringify(Object.assign(aceptados(), { [k]: 1 }))); } catch (_) { } };
  /** Estado de cada permiso: 'granted', 'denied', 'prompt' (todavía no contestó) o 'na' (este equipo no lo tiene, por ejemplo una compu sin cámara). */
  async function estadoPermisos() {
    const r = {}, ya = aceptados();
    const q = async (name, k) => {
      let s = null; try { s = (await navigator.permissions.query({ name })).state; } catch (_) { }
      // el iPhone vuelve a preguntar en cada apertura y algunos navegadores no informan: vale lo que ya aceptó
      r[k] = (s === null || (s === 'prompt' && esIOS)) ? (ya[k] ? 'granted' : 'prompt') : s;
    };
    r.notificaciones = 'Notification' in window ? ({ granted: 'granted', denied: 'denied' }[Notification.permission] || 'prompt') : 'na';
    if ('geolocation' in navigator) await q('geolocation', 'ubicacion'); else r.ubicacion = 'na';
    const md = navigator.mediaDevices; let hay = false;
    try { hay = !!(md && md.getUserMedia) && (await md.enumerateDevices()).some(d => d.kind === 'videoinput'); } catch (_) { }
    if (hay) await q('camera', 'camara'); else r.camara = 'na';
    return r;
  }
  const faltan = (e, est) => Object.keys(e).filter(k => e[k] !== 'granted' && e[k] !== 'na' && (!est || e[k] === est));
  SS.permisosFaltan = async () => faltan(await estadoPermisos());
  /** Pide, uno por uno, los que faltan. */
  async function pedirTodos() {
    // primero, y sin esperar nada antes: el iPhone solo deja pedirlo en el mismo toque del botón
    try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch (_) { }
    const f = faltan(await estadoPermisos());
    if (f.includes('ubicacion') && await pedirUbicacion(true) !== 'denied') anotar('ubicacion');
    if (f.includes('camara')) try { const st = await navigator.mediaDevices.getUserMedia({ video: true }); st.getTracks().forEach(t => t.stop()); anotar('camara'); } catch (_) { }
    return estadoPermisos();
  }
  const soltar = listo => { SS.estado.bloqueado = false; try { localStorage.setItem(permisoClave(), 'si'); } catch (_) { } SS.pushRefrescar(true); listo(true); };
  SS.pedirPermisos = async () => {
    const e = await estadoPermisos();
    let dijoSi = true; try { dijoSi = localStorage.getItem(permisoClave()) === 'si'; } catch (_) { }
    if (!faltan(e).length && dijoSi) return true;   // la primera vez se explica para qué son, aunque el equipo ya los tenga dados
    SS.estado.bloqueado = true; SS.splashFin();
    return new Promise(listo => { if (faltan(e, 'denied').length) bloqueo(listo, e); else pregunta(listo, e); });
  };
  function pregunta(listo, e) {
    const camara = e.camara !== 'na';
    app().innerHTML = `<div class="entrada"><div class="caja">
      <img class="casco" src="img/casco-neon.webp" alt="" style="width:90px">
      <h1 style="font-size:23px">¿Aceptás todos los permisos que necesita la app?</h1>
      <p class="lema">Los necesitamos para avisarte cuándo subís, cuándo llega el recibo y para que la app funcione completa.</p>
      <div class="permiso"><i>🔔</i><span><b>Notificaciones</b><small>Subida, recibo, paritarias y recordatorio del día</small></span></div>
      <div class="permiso" style="border:0"><i>📷</i><span><b>Cámara y archivos</b><small>Para subir el PDF o la foto del recibo</small></span></div>
      <p class="sub" style="margin:14px 0">Te van a aparecer los avisos de notificaciones${camara ? ', ubicación y cámara' : ' y ubicación'}: tocá "Permitir" en cada uno. De la ubicación se guarda la zona aproximada al abrir la app, y la ve el administrador.</p>
      <div class="acciones"><button class="btn sec" id="pNo">No</button><button class="btn" id="pSi">Sí, acepto</button></div></div></div>`;
    $('#pNo').onclick = () => bloqueo(listo, e);
    $('#pSi').onclick = async ev => {
      const b = ev.currentTarget; b.disabled = $('#pNo').disabled = true; b.innerHTML = SS.cargandoBtn('Pidiendo…');
      const e2 = await pedirTodos(); if (faltan(e2).length) bloqueo(listo, e2); else soltar(listo);
    };
  }
  function bloqueo(listo, e) {
    const f = faltan(e).map(k => NOM_PERM[k]);
    SS.estado.bloqueado = true; SS.splashFin();
    app().innerHTML = `<div class="entrada"><div class="caja" id="bloq">
      <img class="casco" src="img/casco-neon.webp" alt="" style="width:80px;filter:grayscale(.6) drop-shadow(0 0 12px rgba(255,77,94,.4));animation:none">
      <h1 style="font-size:23px">No podés continuar desde este dispositivo</h1>
      <p class="lema">Para ingresar a la app es necesario aceptar sus permisos.${f.length ? `<br>Falta: <b>${esc(f.join(', '))}</b>` : ''}</p>
      <details class="bq"><summary>¿Cómo lo soluciono?</summary>
        <div><b>📱 Android</b><ol><li>Mantené apretado el ícono de la app y tocá <em>Información</em>.</li><li>Entrá en <em>Permisos</em>.</li><li>Permití notificaciones, ubicación y cámara.</li></ol></div>
        <div><b>🍏 iPhone</b><ol><li>Notificaciones: <em>Ajustes → Notificaciones → Spartan Salary</em>.</li><li>Ubicación y cámara: <em>Ajustes → Safari</em>.</li></ol></div>
        <div><b>💻 Compu</b><ol><li>Tocá el candado al lado de la dirección.</li><li>En <em>Permisos</em>, poné <em>Permitir</em> en los que falten.</li></ol></div>
        <div><b>🔄 Que la app vuelva a preguntar</b><ol><li>En Chrome: <em>⋮ → Configuración → Configuración de sitios</em>.</li><li>Buscá spartansalary.github.io y tocá <em>Restablecer permisos</em>.</li><li>Cerrá la app y volvé a abrirla.</li></ol></div></details>
      <p style="text-align:center;margin:18px 0 6px;font-weight:700">¿Querés continuar o cerrar?</p>
      <div class="acciones"><button class="btn sec" id="bCerrar">Cerrar</button><button class="btn" id="bSeguir">Continuar</button></div>
      <p class="sub" style="text-align:center;margin-top:12px">Código de error: SS-301</p></div></div>`;
    const caja = $('#bloq'), fin = () => { document.removeEventListener('visibilitychange', volver); };
    // si los habilitó desde los ajustes, al volver a la app sigue sola
    const volver = async () => { if (!caja.isConnected) return fin(); if (document.visibilityState !== 'visible') return; const e2 = await estadoPermisos(); if (!faltan(e2).length && caja.isConnected) { fin(); soltar(listo); } };
    if (f.length) document.addEventListener('visibilitychange', volver);
    $('#bSeguir').onclick = async ev => {
      const b = ev.currentTarget; b.disabled = true; b.innerHTML = SS.cargandoBtn('Verificando…');
      const e2 = await pedirTodos(); if (!caja.isConnected) return; fin(); if (faltan(e2).length) bloqueo(listo, e2); else soltar(listo);
    };
    $('#bCerrar').onclick = () => { fin(); SS.estado.bloqueado = false; SS.salir(); listo(false); };
  }
  // si saca un permiso con la app abierta, al volver se bloquea
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || SS.estado.bloqueado || !SS.sesion || !SS.estado.datos) return;
    const e = await estadoPermisos(); if (!faltan(e, 'denied').length || SS.estado.bloqueado || !SS.sesion) return;
    document.querySelectorAll('#capas > *').forEach(x => x.remove());
    if (await SS.pedirPermisos()) SS.ir();
  });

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
      const hay = r.noLeidos > (noLeidosAnt || 0); noLeidosAnt = r.noLeidos;
      if ((hay || llego) && SS.estado.avRecargar) SS.estado.avRecargar();
      const b = document.querySelector('a[href="#avisos"].btn-ic');
      if (b) { const v = b.querySelector('.badge'); if (v) v.remove(); if (r.noLeidos) b.insertAdjacentHTML('beforeend', `<span class="badge">${r.noLeidos > 9 ? '9+' : r.noLeidos}</span>`); }
    } catch (_) { }
  };
})();
