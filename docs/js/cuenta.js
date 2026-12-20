/* Spartan Salary · perfil, ajustes (tema, colores, letra, sonidos, notificaciones) y notificaciones recibidas. */
(function () {
  'use strict';
  const SS = window.SS, { esc } = SS;
  const CATS = ['IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

  // ================= PERFIL =================
  SS.pantallas.perfil = () => {
    const u = SS.sesion || {}, p = SS.D().perfil || {};
    const v = SS.pintar('perfil', 'Mi perfil', '@' + u.usuario, `<div class="grilla">
      <section class="c g5" style="text-align:center">${SS.avatar(u.imagen, 96, true).replace('class="av', 'style="margin:6px auto 12px" class="av')}
        <b class="h" style="font-size:20px;display:block">${esc(u.nombre || u.usuario)}</b><span class="sub">@${esc(u.usuario)} · ${esc(SS.CAT_LBL(u.categoria))}${u.rol === 'admin' ? ' · Administrador' : ''}</span>
        <p class="k" style="margin:18px 0 8px;text-align:left">Imagen de seguridad</p><div class="avs" id="pAvs" style="grid-template-columns:repeat(6,1fr)">${SS.AVATARES.map(a => `<button data-av="${a}" class="${a === u.imagen ? 'on' : ''}" aria-label="Imagen ${a.slice(2)}"><img src="img/${a}.jpg" alt=""></button>`).join('')}</div></section>
      <section class="c g7"><div class="tit"><h3>Datos de trabajo</h3></div>
        <label class="campo"><span>Nombre y apellido</span><input class="in" name="nombre" value="${esc(u.nombre || '')}"></label>
        <div class="segs"><label class="campo" style="flex:1"><span>Categoría</span><select class="in" name="categoria">${CATS.map(c => `<option ${c === u.categoria ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
          <label class="campo" style="flex:1"><span>Fecha de ingreso</span><input class="in" type="date" name="ingreso" value="${esc(u.ingreso || '')}"></label></div>
        <label class="campo"><span>Años de antigüedad reconocidos (si no cargás la fecha de ingreso)</span><input class="in" type="number" min="0" max="60" name="antig" value="${esc(p.antiguedadAnios || 0)}"></label>
        <div class="segs"><label class="campo" style="flex:1"><span>Lugar habitual</span><input class="in" name="lugar" maxlength="60" value="${esc(p.lugar || '')}"></label>
          <label class="campo" style="flex:1"><span>Dormís en</span><select class="in" name="aloj">${[['hotel', 'Hotel'], ['trailer', 'Tráiler'], ['casa', 'Casa']].map(([k, n]) => `<option value="${k}" ${p.alojamiento === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
        <button class="btn ancho" data-guardar>Guardar</button></section>
      <section class="c g6"><div class="tit"><h3>Bonos del mes</h3></div><p class="sub" style="margin-top:0">Desmontaje y productividad: el administrador carga el valor; vos cargás cuántos te tocaron.</p>
        ${(p.bonos || []).slice().reverse().map((b, i) => `<div class="fila"><span>${esc(SS.nombreMes(b.mes))} · ${b.tipo === 'productividad' ? 'Productividad' : 'Desmontaje'} × ${b.cantidad}</span><button class="btn-ic" data-qbono="${(p.bonos.length - 1 - i)}" aria-label="Quitar">${SS.ic.basura}</button></div>`).join('') || '<p class="sub">Sin bonos cargados.</p>'}
        <div class="segs" style="margin-top:10px"><input class="in" type="month" name="bMes" value="${SS.mesISO()}" aria-label="Mes"><select class="in" name="bTipo" aria-label="Tipo"><option value="desmontaje">Desmontaje</option><option value="productividad">Productividad</option></select><input class="in" type="number" min="0" name="bCant" value="1" aria-label="Cantidad" style="max-width:90px"></div>
        <button class="btn sec chico" style="margin-top:10px" data-bono>Agregar bono</button></section>
      <section class="c g6"><div class="tit"><h3>Seguridad</h3></div>
        <button class="btn sec ancho" data-clave>Cambiar contraseña</button>
        <button class="btn sec ancho" style="margin-top:10px" data-usuario>Cambiar nombre de usuario</button></section></div>`);
    let img = u.imagen;
    v.addEventListener('click', async e => {
      const a = e.target.closest('[data-av]');
      if (a) { img = a.dataset.av; v.querySelectorAll('#pAvs button').forEach(x => x.classList.toggle('on', x === a)); await SS.conBoton(null, async () => { const r = await SS.api('miPerfil', null, img); Object.assign(SS.sesion, r); SS.guardarSesion(SS.sesion, true); SS.toast('Imagen actualizada'); SS.ir(); }); }
      const b = e.target.closest('button'); if (!b) return;
      const q = n => v.querySelector(`[name=${n}]`).value;
      if ('guardar' in b.dataset) await SS.conBoton(b, async () => {
        if (q('nombre').trim() !== (u.nombre || '')) { const r = await SS.api('miPerfil', q('nombre'), null); Object.assign(SS.sesion, r); }
        await SS.api('cambiarMiCategoria', q('categoria'), q('ingreso'));
        SS.D().perfil = await SS.api('guardarPerfil', { antiguedadAnios: Number(q('antig')) || 0, lugar: q('lugar'), alojamiento: q('aloj') });
        Object.assign(SS.sesion, { categoria: q('categoria'), ingreso: q('ingreso') }); SS.guardarSesion(SS.sesion, true);
        SS.toast('Perfil guardado'); SS.ir();
      });
      if ('bono' in b.dataset) await SS.conBoton(b, async () => { const bonos = (p.bonos || []).concat([{ mes: q('bMes'), tipo: q('bTipo'), cantidad: Number(q('bCant')) || 0 }]); SS.D().perfil = await SS.api('guardarPerfil', { bonos }); SS.ir(); });
      if (b.dataset.qbono) await SS.conBoton(b, async () => { const bonos = (p.bonos || []).filter((_, i) => i !== Number(b.dataset.qbono)); SS.D().perfil = await SS.api('guardarPerfil', { bonos }); SS.ir(); });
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
