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
      if ('clave' in b.dataset) {
        const { h, cerrar } = SS.hoja(`<h2>Cambiar contraseña</h2><label class="campo"><span>Contraseña actual</span><input class="in" type="password" name="a" autocomplete="current-password"></label>
          <label class="campo"><span>Nueva (mínimo 8)</span><input class="in" type="password" name="n" autocomplete="new-password"></label><label class="campo"><span>Repetila</span><input class="in" type="password" name="r" autocomplete="new-password"></label>
          <p class="sub">Se cierran las sesiones en tus otros dispositivos.</p><div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Cambiar</button></div>`);
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
          const g = n => h.querySelector(`[name=${n}]`).value;
          if (g('n') !== g('r')) throw new Error('Las contraseñas nuevas no coinciden');
          const s = await SS.api('cambiarMiClave', g('a'), g('n'), true); SS.guardarSesion(s, true); cerrar(); SS.toast('Contraseña cambiada');
        });
      }
      if ('usuario' in b.dataset) {
        const { h, cerrar } = SS.hoja(`<h2>Cambiar nombre de usuario</h2><label class="campo"><span>Nuevo usuario</span><input class="in" name="u" autocapitalize="none"></label>
          <label class="campo"><span>Tu contraseña</span><input class="in" type="password" name="c" autocomplete="current-password"></label><div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Cambiar</button></div>`);
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
          const s = await SS.api('cambiarMiUsuario', h.querySelector('[name=u]').value, h.querySelector('[name=c]').value, true); SS.guardarSesion(s, true); cerrar(); SS.toast('Usuario cambiado'); SS.ir();
        });
      }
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
    const P = SS.pref, perfil = SS.D().perfil || {};
    const ACENTOS = [['', 'Verde neón', '#39FF14'], ['azul', 'Azul', '#3DB4FF'], ['naranja', 'Naranja', '#FF9F1C'], ['violeta', 'Violeta', '#B26BFF'], ['rojo', 'Rojo', '#FF4D5E']];
    const notif = 'Notification' in window ? Notification.permission : 'no';
    const v = SS.pintar('ajustes', 'Ajustes', 'Este dispositivo', `<div class="grilla">
      <section class="c g6"><div class="tit"><h3>Apariencia</h3></div>
        <p class="k">Tema</p><div class="segs" style="margin-bottom:14px">${[['noche', 'Noche'], ['dia', 'Día'], ['auto', 'Automático']].map(([k, n]) => `<button class="seg${P.tema === k ? ' on' : ''}" data-tema-set="${k}">${n}</button>`).join('')}</div>
        <p class="k">Color</p><div class="chips" style="margin-bottom:14px">${ACENTOS.map(([k, n, c]) => `<button class="chip${(P.acento || '') === k ? ' on' : ''}" data-acento="${k}"><i class="pt" style="background:${c};border-radius:50%"></i>${n}</button>`).join('')}</div>
        <p class="k">Tamaño de letra</p><div class="segs">${[['chica', 'Chica'], ['', 'Normal'], ['grande', 'Grande']].map(([k, n]) => `<button class="seg${(P.letra || '') === k ? ' on' : ''}" data-letra="${k}">${n}</button>`).join('')}</div></section>
      <section class="c g6"><div class="tit"><h3>Sonidos y notificaciones</h3></div>
        <label class="chk"><input type="checkbox" data-sonidos ${P.sonidos ? 'checked' : ''}> Sonidos al guardar y en los avisos</label>
        <div class="fila"><span>Notificaciones en este dispositivo</span><span class="tag ${notif === 'granted' ? 'v' : 'r'}">${notif === 'granted' ? 'Activas' : notif === 'denied' ? 'Bloqueadas' : 'Sin activar'}</span></div>
        <div class="acciones"><button class="btn sec chico" data-push>Activar de nuevo</button><button class="btn sec chico" data-probar>Enviar una de prueba</button></div>
        <label class="campo" style="margin-top:14px"><span>Recordatorio para cargar el día</span><select class="in" data-rec>${['', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00'].map(h => `<option value="${h}" ${(perfil.recordatorio === undefined ? '21:00' : perfil.recordatorio) === h ? 'selected' : ''}>${h || 'No recordarme'}</option>`).join('')}</select></label>
        <p class="sub">Te llega solo los días que trabajás según tu diagrama y si todavía no cargaste las horas. El día antes de subir también te avisa.</p></section>
      <section class="c g6"><div class="tit"><h3>Contador de cobro</h3></div><p class="sub" style="margin-top:0">${P.contador && P.contador.activo ? 'Se muestra arriba en Inicio.' : 'Está oculto.'}</p><button class="btn sec chico" data-ir="contador">Configurar contador</button></section>
      <section class="c g6"><div class="tit"><h3>Ubicación</h3></div><p class="sub" style="margin-top:0">Al abrir la app se guarda solo la ciudad aproximada. Nadie más que el administrador la ve.</p></section>
      <section class="c g12"><button class="btn peligro ancho" data-salir>${SS.ic.salir} Cerrar sesión</button><p class="sub" style="text-align:center;margin-top:10px">Spartan Salary</p></section></div>`);
    v.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.temaSet) { SS.guardarPref({ tema: b.dataset.temaSet }); SS.ir(); }
      if (b.dataset.acento !== undefined) { SS.guardarPref({ acento: b.dataset.acento }); SS.ir(); }
      if (b.dataset.letra !== undefined) { SS.guardarPref({ letra: b.dataset.letra }); SS.ir(); }
      if ('push' in b.dataset) await SS.conBoton(b, async () => { await SS.pushActivar(); SS.toast('Notificaciones activas en este dispositivo'); SS.ir(); });
      if ('probar' in b.dataset) await SS.conBoton(b, async () => { const r = await SS.api('pushProbar'); SS.toast(r.ok ? 'Enviada: revisá tu celular' : (r.detalle || 'No se pudo enviar'), !r.ok); });
    });
    v.addEventListener('change', async e => {
      if (e.target.matches('[data-sonidos]')) SS.guardarPref({ sonidos: e.target.checked });
      if (e.target.matches('[data-rec]')) { try { SS.D().perfil = await SS.api('guardarPerfil', { recordatorio: e.target.value }); SS.toast('Recordatorio guardado'); } catch (x) { SS.toast(x.message, true); } }
    });
  };

  // ================= NOTIFICACIONES (campanita) =================
  SS.pantallas.avisos = async () => {
    const v = SS.pintar('avisos', 'Notificaciones', '', '<div id="av"><div class="esqueleto"></div><div class="esqueleto"></div></div>');
    let lista = [];
    try { lista = await SS.api('avisos'); SS.api('avisosLeidos').then(() => SS.refrescarAvisos()).catch(() => { }); } catch (e) { SS.toast(e.message, true); }
    const cont = document.getElementById('av'); if (!cont) return;
    const ICO = { registro: '🙋', paritaria: '📈', recordatorio: '⏰', feriado: '📅', bienvenida: '🎉', info: '📣' };
    const pintar = () => {
      cont.innerHTML = `<section class="c">${lista.length ? lista.map(a => `<div class="fila" style="align-items:flex-start">
        <span style="display:flex;gap:10px"><span style="font-size:20px">${ICO[a.tipo] || '🔔'}</span><span><b style="color:var(--tx)">${esc(a.titulo)}</b>${a.leido ? '' : ' <span class="tag v">Nuevo</span>'}<br><small class="sub">${esc(a.texto)}</small><br><small class="sub">${esc(a.fecha)}${a.de ? ' · ' + esc(a.de) : ''}</small>
        ${a.tipo === 'registro' && a.estado === 'pendiente' && SS.esAdmin() ? `<div class="acciones" style="margin-top:8px"><button class="btn peligro chico" data-reg="${esc(a.datos.usuario)}" data-ok="0">Rechazar</button><button class="btn chico" data-reg="${esc(a.datos.usuario)}" data-ok="1">Aprobar</button></div>` : a.tipo === 'registro' && a.estado ? `<br><span class="tag">${esc(a.estado)}</span>` : ''}</span></span>
        <button class="btn-ic" data-borrar="${a.id}" aria-label="Eliminar">${SS.ic.basura}</button></div>`).join('') : '<p class="vacio">No tenés notificaciones.</p>'}</section>`;
    };
    pintar();
    cont.addEventListener('click', async e => {
      const r = e.target.closest('[data-reg]');
      if (r) await SS.conBoton(r, async () => { await SS.api('adminResolverRegistro', r.dataset.reg, r.dataset.ok === '1'); SS.toast(r.dataset.ok === '1' ? 'Usuario aprobado' : 'Solicitud rechazada'); lista = await SS.api('avisos'); pintar(); });
      const b = e.target.closest('[data-borrar]');
      if (b) await SS.conBoton(b, async () => { await SS.api('avisosEliminar', [Number(b.dataset.borrar)]); lista = lista.filter(x => String(x.id) !== b.dataset.borrar); pintar(); });
    });
  };
})();
