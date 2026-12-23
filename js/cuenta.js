/* Spartan Salary · perfil, ajustes (tema, colores, letra, sonidos, notificaciones) y notificaciones recibidas. */
(function () {
  'use strict';
  const SS = window.SS, { esc } = SS;
  const CATS = ['IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

  // ================= PERFIL =================
  /** Antigüedad desde la fecha de ingreso hasta hoy: { a, m, d, txt }. */
  SS.antiguedadDe = ingreso => {
    if (!ingreso) return null;
    const i = new Date(ingreso + 'T12:00:00'), h = new Date(); h.setHours(12, 0, 0, 0);
    if (i > h) return { a: 0, m: 0, d: 0, txt: 'todavía no empezó' };
    let a = h.getFullYear() - i.getFullYear(), m = h.getMonth() - i.getMonth(), d = h.getDate() - i.getDate();
    if (d < 0) { m--; d += new Date(h.getFullYear(), h.getMonth(), 0).getDate(); }
    if (m < 0) { a--; m += 12; }
    const p = [a ? a + (a === 1 ? ' año' : ' años') : '', m ? m + (m === 1 ? ' mes' : ' meses') : '', d ? d + (d === 1 ? ' día' : ' días') : ''].filter(Boolean);
    return { a, m, d, txt: p.length ? (p.length > 1 ? p.slice(0, -1).join(', ') + ' y ' + p[p.length - 1] : p[0]) : 'hoy empezó' };
  };

  // ================= MIS DATOS =================
  SS.pantallas.perfil = () => {
    const u = SS.sesion || {}, D = SS.D(), cfg = D.config || {}, adm = SS.esAdmin();
    const vistas = adm ? CATS : (u.categoriasVistas && u.categoriasVistas.length ? u.categoriasVistas : [u.categoria]);
    let cat = u.categoria, pago = SS.desfasePago() ? 'vencido' : 'mismo', ingreso = u.ingreso || '';
    const hoy = SS.hoyISO(), hist = (D.diagrama || []).filter(h => h.desde <= hoy).sort((a, b) => a.desde.localeCompare(b.desde)).pop();
    const diagTxt = hist ? hist.bloques.map(b => b.dias + ' ' + (b.tipo === 'franco' ? 'franco' : b.turno === 'noche' ? 'noche' : b.turno === 'base' ? 'base' : 'día')).join(' · ') : 'Sin cargar';
    const totPar = (cfg.paritarias || []).reduce((t, x) => t + x.pct, 0), nProp = SS.aumentosPropios().length;
    const acceso = (href, ic, t, d) => `<a class="pf-ac" href="#${href}"><i class="pf-ic">${SS.ic[ic]}</i><span><b>${t}</b><small>${d}</small></span>${SS.ic.der}</a>`;
    const S = SSMotor.sueldoDe(SS.mesISO(), u.categoria, cfg, SS.perfilCalc()), vh = SSMotor.valorHora(S);
    const val = k => { const x = (cfg.valores || []).filter(v => v.clave === k && v.desde <= SS.mesISO()).sort((a, b) => b.desde.localeCompare(a.desde))[0]; return x ? x.valor : (cfg.defecto || {})[k] || 0; };
    const ant0 = SS.antiguedadDe(ingreso);
    const v = SS.pintar('perfil', 'Mis datos', '@' + u.usuario + ' · ' + SS.CAT_LBL(u.categoria) + ' · Servicios especiales', `<div class="grilla">
      <section class="c g4 col pf-yo">
        <button class="pf-av" data-imagen aria-label="Cambiar imagen de seguridad">${SS.avatar(u.imagen, 92, true)}<i>${SS.ic.lapiz}</i></button>
        <b class="h pf-nom">${esc(u.nombre || u.usuario)}</b>
        <span class="sub pf-us">@${esc(u.usuario)}${adm ? ' · Administrador' : ''}</span>
        <div class="pf-tags"><span class="pill p-vig">${esc(SS.CAT_LBL(u.categoria))}</span>${ant0 ? `<span class="pill">${ant0.a} ${ant0.a === 1 ? 'año' : 'años'} en la empresa</span>` : ''}</div>
        <div class="pf-datos">
          <div><span>Nombre y apellido</span><b>${esc(u.nombre || '—')}</b></div>
          <div><span>Usuario</span><b>@${esc(u.usuario)}</b></div>
          ${u.email ? `<div><span>Gmail</span><b>${esc(u.email)}</b></div>` : ''}
          <div><span>Categorías habilitadas</span><b>${adm ? 'Todas' : esc(vistas.join(', '))}</b></div>
        </div>
        <p class="sub" style="margin:10px 0 0;font-size:12px">El nombre lo cambia el administrador. La imagen se cambia tocándola o desde tu usuario en el menú.</p>
        <div class="acciones al-pie" style="margin-top:14px"><button class="btn sec chico" data-clave>Cambiar contraseña</button><button class="btn sec chico" data-usuario>Cambiar usuario</button></div></section>
      <section class="c g8 col"><div class="tit"><span class="k">Datos de trabajo</span></div>
        <span class="k sub-k">Categoría</span>
        <div class="pf-cats" role="radiogroup" aria-label="Categoría">${CATS.map(c => `<button type="button" class="pf-cat${c === cat ? ' on' : ''}${vistas.includes(c) ? '' : ' bloq'}" data-cat="${c}" role="radio" aria-checked="${c === cat}" title="${vistas.includes(c) ? '' : 'Subí un recibo de esta categoría para ver sus valores'}">${c}${vistas.includes(c) ? '' : SS.ic.candado}</button>`).join('')}</div>
        <p class="pf-catnota"></p>
        <div class="pf-2">
          <div><span class="k sub-k">¿Con qué horas te pagan?</span>
            <div class="segs"><button type="button" class="seg${pago === 'vencido' ? ' on' : ''}" data-pago="vencido">Mes vencido</button><button type="button" class="seg${pago === 'mismo' ? ' on' : ''}" data-pago="mismo">Mismo mes</button></div>
            <p class="sub pf-pago" style="margin:8px 0 0"></p></div>
          <div><label class="campo" style="margin:0"><span>Fecha de ingreso a la empresa</span><input class="in" type="date" name="ingreso" value="${esc(ingreso)}" max="${hoy}"></label>
            <p class="sub pf-ant" style="margin:8px 0 0"></p></div>
        </div>
        <div class="pf-usa"></div>
        <button class="btn ancho al-pie" data-guardar style="margin-top:16px">Guardar</button></section>
      <section class="c g6 col"><div class="tit"><span class="k">Tu sueldo fijo hoy</span><span class="sub">${esc(SS.nombreMes(SS.mesISO()))}</span></div>
        ${S.sinEscala ? `<p class="vacio">${vistas.includes(u.categoria) ? 'Todavía no hay escala cargada para tu categoría.' : 'Los valores de la categoría ' + esc(u.categoria) + ' se habilitan cuando subís un recibo de esa categoría en Control del recibo.'}</p>` : `
        <div class="fila"><span>Básico</span><b class="num">${SS.fmtPesos(S.basico)}</b></div>
        <div class="fila"><span>Antigüedad${ant0 ? ' · ' + ant0.a + ' × ' + SS.fmtN(val('antiguedadPct')) + '%' : ''}</span><b class="num">${SS.fmtPesos(S.antiguedad)}</b></div>
        <div class="fila"><span>Paz social</span><b class="num">${SS.fmtPesos(S.pazSocial)}</b></div>
        <div class="fila"><span>Adicional torre/campo</span><b class="num">${SS.fmtPesos(S.adicionalCampo)}</b></div>
        <div class="fila pf-tot"><span><b>Valor hora</b> <small class="sub">(suma ÷ 180)</small></span><b class="num pos">${SS.fmtPesos(vh)}</b></div>`}</section>
      <section class="c g6 col"><div class="tit"><span class="k">Tu configuración</span></div>
        ${acceso('diagrama', 'diagrama', 'Mi diagrama', esc(diagTxt))}
        ${acceso('aumentos', 'aumento', 'Aumentos', (cfg.paritarias || []).length ? SS.fmtN(totPar) + '% de paritaria' + (nProp ? ' · ' + nProp + (nProp === 1 ? ' aumento propio' : ' aumentos propios') : '') : 'Sin paritarias cargadas')}
        ${acceso('vacaciones', 'vac', 'Vacaciones', 'Te corresponden ' + (ant0 ? [14, 21, 28, 35][ant0.a < 5 ? 0 : ant0.a < 10 ? 1 : ant0.a < 20 ? 2 : 3] : 14) + ' días por año')}
        ${acceso('ajustes', 'ajustes', 'Configuraciones', 'Tema, avisos, ubicación y contador de cobro')}</section>
    </div>`);
    const pintarDinamico = () => {
      const ok = vistas.includes(cat);
      v.querySelector('.pf-catnota').innerHTML = cat === u.categoria && ok ? '' : ok ? `Vas a pasar a <b>${esc(SS.CAT_LBL(cat))}</b>. Ya tenés sus valores habilitados.`
        : `${SS.ic.candado} Podés pasar a <b>${esc(SS.CAT_LBL(cat))}</b>, pero sus valores no se muestran hasta que subas un recibo de esa categoría en <a href="#recibo">Control del recibo</a>. Así nadie ve lo que cobran las otras categorías.`;
      v.querySelector('.pf-catnota').className = 'pf-catnota' + (ok ? '' : ' bloq');
      v.querySelector('.pf-pago').textContent = pago === 'vencido' ? 'Ej.: en enero cobrás las horas de diciembre.' : 'Ej.: en enero cobrás las horas de enero.';
      const a = SS.antiguedadDe(ingreso);
      v.querySelector('.pf-ant').innerHTML = a ? `Antigüedad al día de hoy: <b>${a.txt}</b>` : 'Cargá la fecha para calcular tu antigüedad.';
      const vac = a ? [14, 21, 28, 35][a.a < 5 ? 0 : a.a < 10 ? 1 : a.a < 20 ? 2 : 3] : null;
      v.querySelector('.pf-usa').innerHTML = a ? `<div><b class="h">${a.a}</b><span>${a.a === 1 ? 'año' : 'años'} de antigüedad en el recibo</span></div><div><b class="h">${vac}</b><span>días de vacaciones por año</span></div><div><b class="h">${SS.fmtN(val('antiguedadPct') * a.a)}%</b><span>del básico por antigüedad</span></div>` : '';
    };
    pintarDinamico();
    v.querySelector('[name=ingreso]').addEventListener('input', e => { ingreso = e.target.value; pintarDinamico(); });
    v.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if ('imagen' in b.dataset) return SS.elegirImagen();
      if (b.dataset.cat) { cat = b.dataset.cat; v.querySelectorAll('[data-cat]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); pintarDinamico(); return; }
      if (b.dataset.pago) { pago = b.dataset.pago; v.querySelectorAll('[data-pago]').forEach(x => x.classList.toggle('on', x === b)); pintarDinamico(); return; }
      if ('guardar' in b.dataset) return SS.conBoton(b, async () => {
        await SS.api('cambiarMiCategoria', cat, ingreso);
        localStorage.setItem('ss-pago', pago); SS.estado.mesRecibo = '';
        const pf = await SS.api('guardarPerfil', { pago });
        SS.D().perfil = Object.assign({}, pf, pf && pf.pago ? {} : { pago });
        Object.assign(SS.sesion, { categoria: cat, ingreso }); SS.guardarSesion(SS.sesion, !!localStorage.getItem('ss_ses'));
        SS.toast('Datos guardados'); SS.ir();
      });
      if ('clave' in b.dataset) SS.cambiarCuenta('clave');
      if ('usuario' in b.dataset) SS.cambiarCuenta('usuario');
    });
  };

  /** Cambiar contraseña o nombre de usuario (desde Mis datos y Configuraciones). */
  SS.cambiarCuenta = tipo => {
    if (tipo === 'clave') {
      const { h, cerrar } = SS.hoja(`<h2>Cambiar contraseña</h2><label class="campo"><span>Contraseña actual</span><input class="in" type="password" name="a" autocomplete="current-password"></label>
        <label class="campo"><span>Nueva (mínimo 8)</span><input class="in" type="password" name="n" autocomplete="new-password"></label><label class="campo"><span>Repetila</span><input class="in" type="password" name="r" autocomplete="new-password"></label>
        <p class="sub">Se cierran las sesiones en tus otros dispositivos.</p><div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Cambiar</button></div>`);
      h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
        const g = n => h.querySelector(`[name=${n}]`).value;
        if (g('n') !== g('r')) throw new Error('Las contraseñas nuevas no coinciden');
        const s = await SS.api('cambiarMiClave', g('a'), g('n'), true); SS.guardarSesion(s, true); cerrar(); SS.toast('Contraseña cambiada');
      });
      return;
    }
    const { h, cerrar } = SS.hoja(`<h2>Cambiar nombre de usuario</h2><label class="campo"><span>Nuevo usuario</span><input class="in" name="u" autocapitalize="none"></label>
      <label class="campo"><span>Tu contraseña</span><input class="in" type="password" name="c" autocomplete="current-password"></label><div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Cambiar</button></div>`);
    h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
      const s = await SS.api('cambiarMiUsuario', h.querySelector('[name=u]').value, h.querySelector('[name=c]').value, true); SS.guardarSesion(s, true); cerrar(); SS.toast('Usuario cambiado'); SS.ir();
    });
  };

  /** Imagen de seguridad (como Finance): se abre tocando tu usuario en el menú o la foto de Mis datos. */
  SS.elegirImagen = () => {
    const u = SS.sesion || {}; let img = u.imagen;
    const { h, cerrar } = SS.hoja(`<div class="img-seg"><h2>Imagen de seguridad actual</h2><div class="img-act">${SS.avatar(img, 96, true)}</div>
      <p class="sub">Seleccioná la imagen para reemplazar tu avatar. Es una medida de seguridad para proteger tu cuenta: la ves cada vez que entrás.</p>
      <div class="img-grid">${SS.AVATARES.map(a => `<button type="button" data-av="${a}" class="${a === img ? 'on' : ''}" aria-label="Imagen ${a.slice(2)}"><img src="img/${a}.jpg" alt=""><i>${SS.ic.check}</i></button>`).join('')}</div>
      <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div></div>`);
    h.addEventListener('click', e => { const a = e.target.closest('[data-av]'); if (!a) return; img = a.dataset.av; h.querySelectorAll('[data-av]').forEach(x => x.classList.toggle('on', x === a)); h.querySelector('.img-act').innerHTML = SS.avatar(img, 96, true); });
    h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
      if (img === u.imagen) return cerrar();
      const r = await SS.api('miPerfil', null, img); Object.assign(SS.sesion, r); SS.guardarSesion(SS.sesion, !!localStorage.getItem('ss_ses')); cerrar(); SS.toast('Imagen actualizada'); SS.ir();
    });
  };

  // ================= AJUSTES =================
  SS.pantallas.ajustes = () => {
    const P = SS.pref, perfil = SS.D().perfil || {}, yo = SS.sesion || {}, adm = SS.esAdmin();
    const ACENTOS = [['', 'Verde neón', '#39FF14'], ['naranja', 'Naranja', '#FF9F1C'], ['violeta', 'Violeta', '#B26BFF'], ['azul', 'Azul', '#3DB4FF'], ['celeste', 'Celeste', '#22D3EE'], ['rojo', 'Rojo', '#FF4D5E'], ['amarillo', 'Amarillo', '#F2C230']];
    const LETRAS = [['', 'Moderna'], ['clasica', 'Clásica'], ['sistema', 'Sistema']], TAM = ['chica', '', 'grande'], TAMN = ['Chica', 'Normal', 'Grande'];
    const TONOS = [['casco', 'Casco (por defecto)', 'metálico corto'], ['sirena', 'Sirena de base', 'para el aviso de subida'], ['pulso', 'Pulso neón', 'suave'], ['silbato', 'Silbato de torre', 'fuerte']];
    const rec = perfil.recordatorio === undefined ? '21:00' : perfil.recordatorio, subida = perfil.avisoSubida !== 'no';
    const recordado = (() => { try { return !!localStorage.getItem('ss_ses'); } catch (_) { return false; } })();
    const sw = (k, on, extra) => `<input type="checkbox" class="sw" data-sw="${k}" ${on ? 'checked' : ''} ${extra || ''}>`;
    const fila = (t, d, der, ic) => `<div class="cf-f">${ic ? `<span class="pf-ic">${ic}</span>` : ''}<span class="cf-t"><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span>${der}</div>`;
    const ir = (href, t, d, ic, ext) => `<a class="cf-f cf-a" href="${href}"${ext ? ' target="_blank" rel="noopener"' : ''}>${ic ? `<span class="pf-ic">${ic}</span>` : ''}<span class="cf-t"><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span><i class="cf-go">${ext ? '↗' : SS.ic.der}</i></a>`;
    const tam = Math.max(0, TAM.indexOf(P.letra || ''));
    const v = SS.pintar('ajustes', 'Configuraciones', 'Tema, colores, sonidos y avisos', `<div class="grilla">
      <section class="c g8 cf-yo"><button class="yo-img" data-yo-img aria-label="Cambiar imagen">${SS.avatar(yo.imagen, 56)}</button><span class="cf-t"><b>${esc(yo.nombre || yo.usuario || '')}</b><small>@${esc(yo.usuario || '')} · ${adm ? 'Administrador' : 'Usuario'}${yo.categoria ? ' · Cat. ' + esc(yo.categoria) : ''}</small></span>
        <button class="us-b ro" data-salir>${SS.ic.salir} Cerrar sesión</button></section>
      ${adm ? `<a class="c g4 cf-tile" href="#admin-usuarios"><span class="pf-ic">${SS.ic.usuarios}</span><span class="cf-t"><b>Administrar usuarios</b><small>Altas, cobros, actividad y ubicaciones</small></span><i class="cf-go">${SS.ic.der}</i></a>`
        : `<a class="c g4 cf-tile" href="#perfil"><span class="pf-ic">${SS.ic.perfil}</span><span class="cf-t"><b>Mis datos</b><small>Categoría, ingreso y sueldo fijo</small></span><i class="cf-go">${SS.ic.der}</i></a>`}
      <button class="c g4 cf-tile" data-cf="usuario"><span class="pf-ic">${SS.ic.perfil}</span><span class="cf-t"><b>Cambiar nombre de usuario</b><small>Elegí otro nombre para ingresar</small></span><i class="cf-go">${SS.ic.der}</i></button>
      <button class="c g4 cf-tile" data-cf="clave"><span class="pf-ic">${SS.ic.candado}</span><span class="cf-t"><b>Cambiar contraseña</b><small>Actualizá tu clave de acceso</small></span><i class="cf-go">${SS.ic.der}</i></button>
      ${yo.planilla ? `<a class="c g4 cf-tile" href="${esc(yo.planilla)}" target="_blank" rel="noopener"><span class="pf-ic">${SS.ic.recibo}</span><span class="cf-t"><b>Abrir mi planilla</b><small>Tus datos en Google Sheets</small></span><i class="cf-go">↗</i></a>` : '<div class="g4"></div>'}

      <section class="c g6"><div class="tit"><h3>Tema</h3><small class="sub">${{ noche: 'Noche', dia: 'Día', auto: 'Automático' }[P.tema] || 'Noche'}</small></div>
        <div class="cf-temas">${[['noche', 'Noche'], ['dia', 'Día'], ['auto', 'Automático']].map(([k, n]) => `<button class="cf-tema${P.tema === k ? ' on' : ''}" data-tema-set="${k}"><span class="cf-prev ${k}"><i></i><i></i><i></i></span>${n}</button>`).join('')}</div>
        <p class="sub" style="font-size:12.5px">Automático sigue al celular o la compu: de día claro, de noche oscuro.</p>
        <div class="tit" style="margin-top:16px"><h3>Color de acento</h3><small class="sub">${(ACENTOS.find(x => x[0] === (P.acento || '')) || ACENTOS[0])[1]}</small></div>
        <div class="cf-dots">${ACENTOS.map(([k, n, c]) => `<button class="cf-dot${(P.acento || '') === k ? ' on' : ''}" data-acento="${k}" style="--d:${c}" aria-label="${n}" title="${n}">${SS.ic.check}</button>`).join('')}</div>
        <div class="tit" style="margin-top:16px"><h3>Letra</h3></div>
        <div class="cf-letras">${LETRAS.map(([k, n]) => `<button class="cf-letra${(P.fuente || '') === k ? ' on' : ''}" data-fuente="${k}"><b class="f-${k || 'moderna'}">Aa</b><small>${n}</small></button>`).join('')}</div>
        ${fila('Tamaño de letra', '', `<b class="pos" id="cfTamV">${TAMN[tam]}</b>`)}
        <input type="range" class="cf-rango" min="0" max="2" step="1" value="${tam}" data-tam></section>

      <section class="c g6"><div class="tit"><h3>Sonidos</h3><small class="sub">${P.sonidos ? 'Activados' : 'Apagados'}</small></div>
        ${fila('Sonidos de la app', 'Al guardar, al cargar el día y en los avisos', sw('sonidos', P.sonidos))}
        ${fila('Volumen', '', `<b class="pos" id="cfVolV">${P.volumen ?? 70}%</b>`)}
        <input type="range" class="cf-rango" min="0" max="100" step="5" value="${P.volumen ?? 70}" data-vol>
        <div class="cf-tonos">${TONOS.map(([k, n, d]) => `<button class="cf-tono${(P.tono || 'casco') === k ? ' on' : ''}" data-tono="${k}"><i>▶</i><b>${n}</b><small>${d}</small></button>`).join('')}</div>
        ${fila('Vibrar', 'Al guardar y en los avisos (en el celular)', sw('vibrar', P.vibrar))}
        <div class="tit" style="margin-top:16px"><h3>Colores del calendario</h3></div>
        <div class="cf-cal">${[['k-dia', 'D', 'Día'], ['k-noche', 'N', 'Noche'], ['k-franco', 'F', 'Franco'], ['k-fer', 'F', 'Feriado'], ['k-vac', 'V', 'Vacac.'], ['k-ft', 'F', 'Franco tr.']].map(([c, l, n]) => `<span class="${c}"><i>${l}</i>${n}</span>`).join('')}</div></section>

      <section class="c g6"><div class="tit"><h3>Notificaciones</h3><a class="sub" href="#avisos" style="color:var(--acc)">Ver mis avisos ›</a></div>
        ${fila('Recordatorio para cargar el día', rec ? 'Si a las ' + rec + ' no cargaste, te avisamos' : 'Apagado', `<select class="in cf-hora" data-rec ${rec ? '' : 'disabled'}>${['18:00', '19:00', '20:00', '21:00', '22:00', '23:00'].map(h => `<option ${rec === h ? 'selected' : ''}>${h}</option>`).join('')}</select>${sw('rec', !!rec)}`)}
        ${fila('Aviso antes de subir', 'El día antes de empezar tu bloque, según tu diagrama', sw('subida', subida))}
        ${fila('Notificaciones en este dispositivo', '', `<span class="tag ${'Notification' in window && Notification.permission === 'granted' ? 'v' : 'r'}">${!('Notification' in window) ? 'No disponible' : Notification.permission === 'granted' ? 'Activas' : Notification.permission === 'denied' ? 'Bloqueadas' : 'Sin activar'}</span>`)}
        <div class="acciones"><button class="btn sec chico" data-push>Activar de nuevo</button><button class="btn sec chico" data-probar>Enviar una de prueba</button></div>
        <div class="tit" style="margin-top:16px"><h3>Contador de cobro</h3></div>
        ${ir('#contador', esc((P.contador && P.contador.nombre) || 'Próximo cobro'), P.contador && P.contador.activo ? 'Se muestra arriba en Inicio · tocá para configurarlo' : 'Está oculto · tocá para configurarlo', SS.ic.reloj)}</section>

      <section class="c g6"><div class="tit"><h3>Privacidad y cuenta</h3></div>
        ${fila('Compartir ubicación aproximada', 'Solo al abrir la app · la ve el administrador', sw('ubicacion', !P.sinUbicacion), SS.ic.mapa)}
        ${fila('Recordar este dispositivo', 'Entrás sin contraseña por 30 días', sw('recordar', recordado), SS.ic.candado)}
        ${yo.planilla ? ir(esc(yo.planilla), 'Abrir mi planilla de Google Sheets', 'Tus datos son tuyos', SS.ic.recibo, true) : ''}
        ${ir('#perfil', 'Mis datos', 'Nombre, categoría, fecha de ingreso', SS.ic.perfil)}
        <p class="sub" style="text-align:center;margin:14px 0 0;font-size:12px">Spartan Salary · ${esc((window.SS_CFG || {}).VERSION || '')}</p></section></div>`);
    const tono = k => SS.sonar('ok', k);
    v.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const ds = b.dataset;
      if (ds.temaSet) { SS.guardarPref({ tema: ds.temaSet }); return SS.ir(); }
      if (ds.acento !== undefined) { SS.guardarPref({ acento: ds.acento }); return SS.ir(); }
      if (ds.fuente !== undefined) { SS.guardarPref({ fuente: ds.fuente }); return SS.ir(); }
      if (ds.tono) { SS.guardarPref({ tono: ds.tono }); v.querySelectorAll('[data-tono]').forEach(x => x.classList.toggle('on', x === b)); return tono(ds.tono); }
      if (ds.cf === 'clave' || ds.cf === 'usuario') return SS.cambiarCuenta(ds.cf);
      if ('push' in ds) return SS.conBoton(b, async () => { await SS.pushActivar(); SS.toast('Notificaciones activas en este dispositivo'); SS.ir(); });
      if ('probar' in ds) return SS.conBoton(b, async () => { const r = await SS.api('pushProbar'); SS.toast(r.ok ? 'Enviada: revisá tu celular' : (r.detalle || 'No se pudo enviar'), !r.ok); });
    });
    v.addEventListener('input', e => {
      if (e.target.matches('[data-tam]')) { const i = Number(e.target.value); v.querySelector('#cfTamV').textContent = TAMN[i]; SS.guardarPref({ letra: TAM[i] }); }
      if (e.target.matches('[data-vol]')) { v.querySelector('#cfVolV').textContent = e.target.value + '%'; SS.guardarPref({ volumen: Number(e.target.value) }); }
    });
    v.addEventListener('change', async e => {
      const t = e.target;
      if (t.matches('[data-vol]')) tono(P.tono);
      if (t.matches('[data-rec]')) { try { SS.D().perfil = await SS.api('guardarPerfil', { recordatorio: t.value }); SS.toast('Recordatorio a las ' + t.value); } catch (x) { SS.toast(x.message, true); } }
      const k = t.dataset.sw; if (!k) return;
      if (k === 'sonidos') { SS.guardarPref({ sonidos: t.checked }); if (t.checked) tono(P.tono); }
      if (k === 'vibrar') { SS.guardarPref({ vibrar: t.checked }); if (t.checked && navigator.vibrate) navigator.vibrate(60); }
      if (k === 'rec' || k === 'subida') {
        const cambio = k === 'rec' ? { recordatorio: t.checked ? (v.querySelector('[data-rec]').value || '21:00') : '' } : { avisoSubida: t.checked };
        try { SS.D().perfil = await SS.api('guardarPerfil', cambio); SS.toast('Guardado'); if (k === 'rec') SS.ir(); } catch (x) { t.checked = !t.checked; SS.toast(x.message, true); }
      }
      if (k === 'ubicacion') {
        SS.guardarPref({ sinUbicacion: !t.checked });
        if (t.checked) { if (SS.ubicacionAlAbrir) SS.ubicacionAlAbrir(); SS.toast('Ubicación activada'); }
        else { try { await SS.api('ubicacionBorrar'); } catch (_) { } SS.toast('Dejamos de registrar tu ubicación'); }
      }
      if (k === 'recordar') {
        try { if (t.checked) { SS.guardarSesion(SS.sesion, true); SS.toast('Este dispositivo queda recordado'); } else { localStorage.removeItem('ss_ses'); localStorage.removeItem('ss_disp'); SS.toast('La próxima vez te va a pedir la contraseña'); } } catch (_) { }
      }
    });
  };

  // ================= NOTIFICACIONES (como Finance) =================
  const QUE_AVISAMOS = [
    ['⏰', 'Cargar el día', 'Si trabajaste y no cargaste las horas, a la hora que elijas en Configuraciones'],
    ['🚚', 'Subida al campo', 'El día antes de subir según tu diagrama'],
    ['📈', 'Paritarias y escalas', 'Cuando el administrador carga una paritaria o valores nuevos'],
    ['📅', 'Feriados', 'Cuando se carga un feriado: si trabajás ese día, va al 100%'],
    ['💰', 'Día de cobro', 'El día que cobrás, a la hora de tu contador de cobro'],
    ['📣', 'Mensajes del administrador', 'Novedades y avisos importantes para vos']
  ];
  const ICO_AV = { registro: '🙋', paritaria: '📈', recordatorio: '⏰', feriado: '📅', bienvenida: '🎉', info: '📣', cobro: '💰' };
  const IC_SOBRE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3.5 7.5l8.5 6 8.5-6"/></svg>';
  const IC_REC = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13l2.6-7.2A2 2 0 017.5 4.5h9a2 2 0 011.9 1.3L21 13"/><path d="M3 13v5a2 2 0 002 2h14a2 2 0 002-2v-5h-5l-1.5 2.5h-5L8 13z"/></svg>';
  const IC_ENV = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2.5L10.5 13.5"/><path d="M21.5 2.5l-6.8 19-4.2-8-8-4.2z"/></svg>';
  SS.pantallas.avisos = async () => {
    const adm = SS.esAdmin();
    let panel = SS.estado.avPanel || 'recibidas', filtro = SS.estado.avFiltro || 'noleidas';
    if (!adm && panel !== 'recibidas') panel = 'recibidas';
    const v = SS.pintar('avisos', 'Notificaciones', 'Tus avisos en este dispositivo', `<div class="grilla">
      <div class="g5 pila"><section class="c col nt-hero" id="ntHero"></section>
        <section class="c col"><div class="tit"><span class="k">Qué te avisamos</span></div>
          ${QUE_AVISAMOS.concat(adm ? [['🙋', 'Pedidos de cuenta', 'Cuando alguien quiere registrarse y espera tu aprobación']] : []).map(t => `<div class="nt-row"><span class="nt-ic">${t[0]}</span><span><b>${t[1]}</b><small>${t[2]}</small></span></div>`).join('')}</section>
        <div class="nt-cards">${(adm ? [['enviar', IC_SOBRE, 'Enviar notificación', 'Elegí a quién y escribí el mensaje']] : []).concat([['recibidas', IC_REC, 'Recibidas', 'Lo que te llegó']], adm ? [['enviadas', IC_ENV, 'Enviadas', 'Lo que enviaste a los usuarios']] : []).map(([k, ic, t, d]) => `<button type="button" class="nt-card${panel === k ? ' on' : ''}" data-panel="${k}"><span class="nt-cic">${ic}</span><span><b>${t}</b><small>${d}</small></span>${SS.ic.der}</button>`).join('')}</div></div>
      <section class="c g7 col nt-der" id="ntDer"><div class="esqueleto" style="height:200px"></div></section></div>`);
    const hero = v.querySelector('#ntHero'), der = v.querySelector('#ntDer');
    let est = null;
    const pintarHero = () => {
      const soporta = 'Notification' in window, perm = soporta ? Notification.permission : 'na', activa = perm === 'granted';
      const [col, tit, sub] = !soporta ? ['#FFC233', 'Disponible en la app instalada', 'Abrí Spartan Salary desde el ícono de tu pantalla de inicio para recibir las notificaciones.']
        : perm === 'denied' ? ['#FF5A5F', 'Bloqueadas en este dispositivo', 'Habilitalas desde los ajustes del navegador o del celular para recibir los avisos.']
        : activa ? ['#39FF14', 'Activas en este dispositivo', 'Te llegan los avisos aunque la app esté cerrada.'] : ['#FFC233', 'Falta activarlas', 'Activalas para recibir tus avisos en este dispositivo.'];
      hero.innerHTML = `<div class="nt-bell" style="--nc:${col}">${SS.ic.campana}</div><span class="nt-pill" style="--nc:${col}">${tit}</span>
        <p class="sub">${sub}${est && est.dispositivos ? ' · ' + est.dispositivos + (est.dispositivos === 1 ? ' dispositivo registrado' : ' dispositivos registrados') : ''}</p>
        <div class="acciones">${activa ? '' : '<button class="btn chico" data-push>Activar notificaciones</button>'}<button class="btn sec chico" data-probar>Enviar una de prueba</button></div>`;
    };
    pintarHero();
    SS.api('pushEstado').then(r => { est = r; pintarHero(); }).catch(() => { });
    let lista = [], pap = null, env = null, usuarios = null;
    const tarjeta = (a, enPap) => `<div class="nt-av${a.leido || enPap ? '' : ' nuevo'}"><span class="nt-ic">${ICO_AV[a.tipo] || '🔔'}</span>
      <div class="nt-txt"><b>${esc(a.titulo)}</b><p>${esc(a.texto)}</p><small>${esc(a.fecha)}${a.de ? ' · de ' + esc(a.de) : ''}</small>
        ${enPap ? `<div class="nt-pap"><small class="${(a.diasRestantes ?? 7) <= 2 ? 'neg' : ''}">Se elimina para siempre en ${a.diasRestantes ?? 7} ${(a.diasRestantes ?? 7) === 1 ? 'día' : 'días'}</small><button class="btn sec chico" data-restaurar="${a.id}">↩ Restaurar</button></div>` : ''}
        ${a.tipo === 'registro' && a.estado === 'pendiente' && adm && !enPap ? `<div class="acciones" style="margin-top:8px"><button class="btn peligro chico" data-reg="${esc(a.datos.usuario)}" data-ok="0">Rechazar</button><button class="btn chico" data-reg="${esc(a.datos.usuario)}" data-ok="1">Aprobar</button></div>` : a.tipo === 'registro' && a.estado ? `<span class="pill">${esc(a.estado)}</span>` : ''}</div>
      <button class="btn-ic" data-${enPap ? 'borrar-def' : 'borrar'}="${a.id}" aria-label="${enPap ? 'Borrar para siempre' : 'Eliminar'}">${SS.ic.basura}</button></div>`;
    const pintarDer = async () => {
      v.querySelectorAll('[data-panel]').forEach(b => b.classList.toggle('on', b.dataset.panel === panel));
      if (panel === 'enviar') {
        if (!usuarios) { der.innerHTML = '<div class="esqueleto" style="height:200px"></div>'; try { usuarios = (await SS.api('adminListar')).usuarios.filter(u => u.activo); } catch (e) { der.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; } }
        der.innerHTML = `<div class="tit"><span class="k">Enviar notificación</span></div>
          <label class="campo"><span>Para</span><select class="in" name="para"><option value="@todos">Todos los usuarios</option>${usuarios.map(u => `<option value="${esc(u.usuario)}">${esc(u.nombre || u.usuario)} (@${esc(u.usuario)})</option>`).join('')}</select></label>
          <label class="campo"><span>Título</span><input class="in" name="t" maxlength="80" placeholder="Ej.: Nueva escala cargada"></label>
          <label class="campo"><span>Mensaje</span><textarea class="in" name="m" maxlength="500" rows="5"></textarea></label>
          <button class="btn ancho al-pie" data-env>Enviar</button>`;
        return;
      }
      if (panel === 'enviadas') {
        if (!env) { der.innerHTML = '<div class="esqueleto" style="height:200px"></div>'; try { env = await SS.api('avisosEnviados'); } catch (e) { der.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; } }
        der.innerHTML = `<div class="tit"><span class="k">Enviadas</span><span class="sub">${env.length} ${env.length === 1 ? 'mensaje' : 'mensajes'}</span></div>` + (env.length ? env.map(a => `<div class="nt-av"><span class="nt-ic">📣</span><div class="nt-txt"><b>${esc(a.titulo)}</b><p>${esc(a.texto)}</p><small>${esc(a.fecha)} · para ${esc(a.para === '@todos' ? 'todos' : a.para)}</small></div><button class="btn-ic" data-borrar-env="${a.id}" aria-label="Eliminar">${SS.ic.basura}</button></div>`).join('') : '<p class="vacio">Todavía no enviaste notificaciones.</p>');
        return;
      }
      const seg = `<div class="segs nt-seg">${[['noleidas', 'No leídas'], ['leidas', 'Leídas'], ['papelera', 'Eliminadas']].map(([k, n]) => `<button class="seg${filtro === k ? ' on' : ''}" data-filtro="${k}">${n}</button>`).join('')}</div>`;
      if (filtro === 'papelera') {
        if (!pap) { der.innerHTML = seg + '<div class="esqueleto" style="height:160px"></div>'; try { pap = await SS.api('avisosPapelera'); } catch (e) { der.innerHTML = seg + `<p class="err">${esc(e.message)}</p>`; return; } }
        der.innerHTML = seg + '<p class="sub" style="text-align:center;margin:4px 0 10px">Podés restaurar una notificación eliminada durante 7 días. Después se borra sola.</p>' + (pap.length ? pap.map(a => tarjeta(a, true)).join('') : '<p class="vacio">No hay notificaciones eliminadas.</p>');
        return;
      }
      const pend = a => adm && a.tipo === 'registro' && a.estado === 'pendiente';
      const ver = lista.filter(a => filtro === 'leidas' ? a.leido && !pend(a) : !a.leido || pend(a));
      der.innerHTML = seg + (ver.length ? ver.map(a => tarjeta(a, false)).join('') + `<button class="btn sec chico al-pie" data-borrar-todas style="align-self:center;margin-top:12px">Eliminar todas</button>`
        : `<p class="vacio">${filtro === 'leidas' ? 'No tenés notificaciones leídas.' : 'No tenés notificaciones sin leer.'}</p>`);
    };
    try { lista = await SS.api('avisos'); } catch (e) { SS.toast(e.message, true); }
    pintarDer();
    if (lista.some(a => !a.leido)) SS.api('avisosLeidos').then(() => { lista.forEach(a => { a.leido = true; }); SS.refrescarAvisos(); }).catch(() => { });
    v.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const ds = b.dataset;
      if (ds.panel) { panel = SS.estado.avPanel = ds.panel; pintarDer(); return; }
      if (ds.filtro) { filtro = SS.estado.avFiltro = ds.filtro; pintarDer(); return; }
      if ('push' in ds) return SS.conBoton(b, async () => { await SS.pushActivar(); SS.toast('Notificaciones activas en este dispositivo'); pintarHero(); });
      if ('probar' in ds) return SS.conBoton(b, async () => { const r = await SS.api('pushProbar'); SS.toast(r.ok ? 'Enviada: te llega en unos segundos' : (r.detalle || 'No se pudo enviar'), !r.ok); });
      if (ds.reg) return SS.conBoton(b, async () => { await SS.api('adminResolverRegistro', ds.reg, ds.ok === '1'); SS.toast(ds.ok === '1' ? 'Usuario aprobado' : 'Solicitud rechazada'); lista = await SS.api('avisos'); pintarDer(); });
      if (ds.borrar) return SS.conBoton(b, async () => { await SS.api('avisosEliminar', [Number(ds.borrar)]); lista = lista.filter(x => String(x.id) !== ds.borrar); pap = null; pintarDer(); });
      if ('borrarTodas' in ds) { const ids = lista.filter(a => filtro === 'leidas' ? a.leido : !a.leido).map(a => a.id); if (ids.length && await SS.confirmar('Eliminar todas', 'Pasan a Eliminadas y se pueden restaurar durante 7 días.', 'Eliminar', true)) await SS.conBoton(b, async () => { await SS.api('avisosEliminar', ids); lista = lista.filter(a => !ids.includes(a.id)); pap = null; pintarDer(); }); return; }
      if (ds.restaurar) return SS.conBoton(b, async () => { await SS.api('avisosRestaurar', [Number(ds.restaurar)]); pap = null; lista = await SS.api('avisos'); pintarDer(); SS.toast('Notificación restaurada'); });
      if (ds.borrarDef) return SS.conBoton(b, async () => { await SS.api('avisosBorrarDef', [Number(ds.borrarDef)]); pap = pap.filter(x => String(x.id) !== ds.borrarDef); pintarDer(); });
      if (ds.borrarEnv) return SS.conBoton(b, async () => { await SS.api('avisosEliminar', [Number(ds.borrarEnv)]); env = env.filter(x => String(x.id) !== ds.borrarEnv); pintarDer(); });
      if ('env' in ds) return SS.conBoton(b, async () => {
        const q = n => der.querySelector(`[name=${n}]`).value;
        const r = await SS.api('adminEnviarAviso', q('para'), q('t'), q('m'));
        SS.toast('Enviada' + (r.ok ? ' · llegó a ' + r.ok + (r.ok === 1 ? ' celular' : ' celulares') : r.detalle ? ' · ' + r.detalle : '')); env = null; panel = SS.estado.avPanel = 'enviadas'; pintarDer();
      });
    });
  };
})();
