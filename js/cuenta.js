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
  SS.pantallas.perfil = p => {
    const u = SS.sesion || {}, D = SS.D(), cfg = D.config || {}, adm = SS.esAdmin();
    const vistas = adm ? CATS : (u.categoriasVistas && u.categoriasVistas.length ? u.categoriasVistas : [u.categoria]);
    const pf0 = SS.D().perfil || {};
    let cat = u.categoria, pago = SS.desfasePago() ? 'vencido' : 'mismo', corte = SS.cortePago(), ingreso = u.ingreso || '';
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
            <span class="k sub-k" style="margin-top:12px">¿Qué días entran en cada recibo?</span>
            <div class="segs"><button type="button" class="seg${corte === 1 ? ' on' : ''}" data-corte="1">Mes completo</button><button type="button" class="seg${corte > 1 ? ' on' : ''}" data-corte="${corte > 1 ? corte : 16}">Del día… al día…</button></div>
            <label class="campo pf-corte" style="margin:8px 0 0${corte > 1 ? '' : ';display:none'}"><span>Empieza el día</span><select class="in" name="corte">${Array.from({ length: 27 }, (_, i) => i + 2).map(d => `<option value="${d}"${d === (corte > 1 ? corte : 16) ? ' selected' : ''}>${d} (hasta el ${d - 1} del mes siguiente)</option>`).join('')}</select></label>
            <p class="sub pf-pago" style="margin:8px 0 0"></p>
            <label class="campo" style="margin:12px 0 0"><span>Valor por día de licencia (opcional)</span><input class="in num monto" inputmode="decimal" name="valorLicencia" value="${Number(pf0.valorLicencia) > 0 ? SS.fmtMonto(Number(pf0.valorLicencia)) : ''}" placeholder="La app usa tu promedio de 6 meses"></label>
            <label class="campo" style="margin:8px 0 0"><span>¿De qué recibo sacaste ese valor?</span><input class="in" type="month" name="valorLicenciaMes" value="${esc(pf0.valorLicenciaMes || '')}"></label>
            <p class="sub" style="margin:6px 0 0">Está en tu recibo: el importe de "Días enfermedad" dividido por la cantidad de días. Con el mes, la app lo sube sola con cada aumento.</p></div>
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
      <section class="c g12 mb-card"><div class="tit"><span class="k">Mis bonos</span><span class="sub">Cómo te pagan los bonos en tu empresa</span></div><div class="mb-lista"></div>
        <button class="btn sec chico" data-mb-nuevo style="margin-top:12px">+ Agregar bono</button> <a class="btn sec chico" href="#bonos" style="margin-top:12px">Completar con mis recibos</a></section>
    </div>`);
    if (p && p.ver === 'bonos') setTimeout(() => { const c = v.querySelector('.mb-card'); if (c) c.scrollIntoView({ block: 'center' }); }, 60);
    // ----- bonos propios: cada usuario explica cómo se paga y carga sus valores -----
    const misBonos = () => (SS.D().perfil || {}).misBonos || [];
    const pintarBonos = () => {
      const ls = misBonos();
      v.querySelector('.mb-lista').innerHTML = ls.length ? ls.map(b => `<div class="mb-f"><div><b>${esc(b.nombre)}</b><small>${esc(b.como || '')}</small>
          ${b.tramos && b.tramos.length ? `<div class="mb-tr">${b.tramos.map(t => `<span><small>${SS.fmtN(t.desde)}${t.hasta !== '' && t.hasta != null ? ' a ' + SS.fmtN(t.hasta) : ' o más'}</small><b class="num">${SS.fmtPesos(t.valor)}</b></span>`).join('')}</div>` : `<small>${SS.fmtPesos(b.valor)} por ${esc(b.unidad || 'unidad')}</small>`}</div>
          <button class="btn-ic" data-mb-ed="${b.id}" aria-label="Editar">${SS.ic.lapiz}</button><button class="btn-ic borrar-r" data-mb-del="${b.id}" aria-label="Eliminar">${SS.ic.basura}</button></div>`).join('')
        : '<p class="sub" style="margin:0">Si tu empresa paga un bono por horas de bombeo, por etapa o por pozo, cargalo acá con su tabla. Después lo sumás en Cargar día, en el mes que corresponde.</p>';
    };
    pintarBonos();
    const guardarMisBonos = async ls => { const pf = await SS.api('guardarPerfil', { misBonos: ls }); SS.D().perfil = Object.assign({}, SS.D().perfil, pf && pf.misBonos ? pf : { misBonos: ls }); pintarBonos(); };
    const editarBono = b => {
      b = b ? JSON.parse(JSON.stringify(b)) : { id: Date.now(), nombre: '', unidad: 'horas de bombeo', criterio: 'Promedio de horas de bombeo del mes', como: '', valor: 0, tramos: [{ desde: 10, hasta: 11.99, valor: 0 }] };
      let modo = b.tramos && b.tramos.length ? 'tabla' : 'fijo';
      const filaT = (t, i) => `<div class="mb-tf" data-i="${i}"><input class="in num" inputmode="decimal" name="td" value="${t.desde === '' ? '' : String(t.desde).replace('.', ',')}" aria-label="Desde"><span>a</span><input class="in num" inputmode="decimal" name="th" value="${t.hasta === '' || t.hasta == null ? '' : String(t.hasta).replace('.', ',')}" placeholder="o más" aria-label="Hasta"><input class="in num monto" inputmode="decimal" name="tv" value="${t.valor ? SS.fmtMonto(t.valor) : ''}" placeholder="$ por unidad" aria-label="Valor"><button type="button" class="btn-ic" data-tq="${i}" aria-label="Quitar">${SS.ic.x}</button></div>`;
      const { h, cerrar } = SS.hoja(`<h2>${b.nombre ? 'Editar bono' : 'Nuevo bono'}</h2>
        <label class="campo"><span>Nombre</span><input class="in" name="nombre" maxlength="40" value="${esc(b.nombre)}" placeholder="Ej.: Bono productividad"></label>
        <label class="campo"><span>¿Cómo se paga? (explicalo con tus palabras)</span><textarea class="in" name="como" rows="3" maxlength="400" placeholder="Ej.: Por cada hora de bombeo. El valor sale de la tabla de mi categoría (VII a IX) y mi cuadrilla (16), según el promedio de horas de bombeo del mes.">${esc(b.como || '')}</textarea></label>
        <label class="campo"><span>Se cuenta en</span><input class="in" name="unidad" maxlength="30" value="${esc(b.unidad || '')}" placeholder="Ej.: horas de bombeo, etapas, pozos"></label>
        <div class="segs" style="margin:4px 0 12px"><button type="button" class="seg${modo === 'fijo' ? ' on' : ''}" data-modo="fijo">Valor fijo</button><button type="button" class="seg${modo === 'tabla' ? ' on' : ''}" data-modo="tabla">Tabla por tramos</button></div>
        <div class="mb-fijo"${modo === 'fijo' ? '' : ' hidden'}><label class="campo"><span>Valor por unidad</span><input class="in num monto" inputmode="decimal" name="valor" value="${b.valor ? SS.fmtMonto(b.valor) : ''}"></label></div>
        <div class="mb-tabla"${modo === 'tabla' ? '' : ' hidden'}><label class="campo"><span>¿Qué número elige el tramo?</span><input class="in" name="criterio" maxlength="40" value="${esc(b.criterio || '')}" placeholder="Ej.: Promedio de horas de bombeo"></label>
          <p class="sub" style="margin:0 0 8px">Cargá la fila de tu categoría y tu cuadrilla: desde, hasta y el valor de cada tramo.</p>
          <div class="mb-tfs">${(b.tramos || []).map(filaT).join('')}</div><button type="button" class="btn sec chico" data-tmas style="margin-top:8px">+ Tramo</button></div>
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
      const leerT = () => [...h.querySelectorAll('.mb-tf')].map(f => ({ desde: SS.numAR(f.querySelector('[name=td]').value) || 0, hasta: (x => x == null ? '' : x)(SS.numAR(f.querySelector('[name=th]').value)), valor: SS.numAR(f.querySelector('[name=tv]').value) || 0 }));
      h.addEventListener('click', e => {
        const m = e.target.closest('[data-modo]'); if (m) { modo = m.dataset.modo; h.querySelectorAll('[data-modo]').forEach(x => x.classList.toggle('on', x === m)); h.querySelector('.mb-fijo').hidden = modo !== 'fijo'; h.querySelector('.mb-tabla').hidden = modo !== 'tabla'; }
        if (e.target.closest('[data-tmas]')) { const ts = leerT(), u = ts[ts.length - 1]; ts.push({ desde: u ? Math.floor((u.hasta === '' ? u.desde : u.hasta) + 1) : 0, hasta: '', valor: 0 }); h.querySelector('.mb-tfs').innerHTML = ts.map(filaT).join(''); }
        const q = e.target.closest('[data-tq]'); if (q) { const ts = leerT(); ts.splice(Number(q.dataset.tq), 1); h.querySelector('.mb-tfs').innerHTML = ts.map(filaT).join(''); }
      });
      h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
        const g = n => h.querySelector(`[name=${n}]`).value.trim();
        const nb = { id: b.id, nombre: g('nombre') || 'Bono', como: g('como'), unidad: g('unidad'), criterio: g('criterio'), valor: modo === 'fijo' ? SS.numAR(g('valor')) || 0 : 0, tramos: modo === 'tabla' ? leerT().filter(t => t.valor > 0) : [] };
        if (modo === 'tabla' && !nb.tramos.length) throw new Error('Cargá al menos un tramo con su valor');
        if (modo === 'fijo' && !nb.valor) throw new Error('Escribí el valor por unidad');
        await guardarMisBonos(misBonos().filter(x => x.id !== b.id).concat([nb]));
        cerrar(); SS.toast('Bono guardado');
      });
    };
    v.querySelector('.mb-card').addEventListener('click', async e => {
      if (e.target.closest('[data-mb-nuevo]')) return editarBono();
      const ed = e.target.closest('[data-mb-ed]'); if (ed) return editarBono(misBonos().find(x => String(x.id) === ed.dataset.mbEd));
      const del = e.target.closest('[data-mb-del]');
      if (del) { const b = misBonos().find(x => String(x.id) === del.dataset.mbDel); if (!b || !await SS.confirmar('Eliminar bono', 'Se elimina "' + b.nombre + '". Los bonos ya sumados en meses anteriores dejan de calcularse.', 'Eliminar', true)) return;
        return SS.conBoton(del, () => guardarMisBonos(misBonos().filter(x => x !== b)).then(() => SS.toast('Bono eliminado'))); }
    });
    const pintarDinamico = () => {
      const ok = vistas.includes(cat);
      v.querySelector('.pf-catnota').innerHTML = cat === u.categoria && ok ? '' : ok ? `Vas a pasar a <b>${esc(SS.CAT_LBL(cat))}</b>. Ya tenés sus valores habilitados.`
        : `${SS.ic.candado} Podés pasar a <b>${esc(SS.CAT_LBL(cat))}</b>, pero sus valores no se muestran hasta que subas un recibo de esa categoría en <a href="#recibo">Control del recibo</a>. Así nadie ve lo que cobran las otras categorías.`;
      v.querySelector('.pf-catnota').className = 'pf-catnota' + (ok ? '' : ' bloq');
      const f2 = d => String(d).padStart(2, '0');
      v.querySelector('.pf-pago').textContent = corte > 1
        ? (pago === 'vencido' ? `Ej.: a fines de marzo cobrás las horas del ${f2(corte)}/01 al ${f2(corte - 1)}/02.` : `Ej.: a fines de febrero cobrás las horas del ${f2(corte)}/01 al ${f2(corte - 1)}/02.`)
        : (pago === 'vencido' ? 'Ej.: en enero cobrás las horas de diciembre.' : 'Ej.: en enero cobrás las horas de enero.');
      const a = SS.antiguedadDe(ingreso);
      v.querySelector('.pf-ant').innerHTML = a ? `Antigüedad al día de hoy: <b>${a.txt}</b>` : 'Cargá la fecha para calcular tu antigüedad.';
      const vac = a ? [14, 21, 28, 35][a.a < 5 ? 0 : a.a < 10 ? 1 : a.a < 20 ? 2 : 3] : null;
      v.querySelector('.pf-usa').innerHTML = a ? `<div><b class="h">${a.a}</b><span>${a.a === 1 ? 'año' : 'años'} de antigüedad en el recibo</span></div><div><b class="h">${vac}</b><span>días de vacaciones por año</span></div><div><b class="h">${SS.fmtN(val('antiguedadPct') * a.a)}%</b><span>del básico por antigüedad</span></div>` : '';
    };
    pintarDinamico();
    v.querySelector('[name=ingreso]').addEventListener('input', e => { ingreso = e.target.value; pintarDinamico(); });
    v.querySelector('[name=corte]').addEventListener('change', e => { corte = Number(e.target.value) || 16; pintarDinamico(); });
    v.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if ('imagen' in b.dataset) return SS.elegirImagen();
      if (b.dataset.cat) { cat = b.dataset.cat; v.querySelectorAll('[data-cat]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); pintarDinamico(); return; }
      if (b.dataset.corte) { corte = Number(b.dataset.corte); if (corte > 1) corte = Number(v.querySelector('[name=corte]').value) || 16; v.querySelectorAll('[data-corte]').forEach(x => x.classList.toggle('on', x === b)); v.querySelector('.pf-corte').style.display = corte > 1 ? '' : 'none'; pintarDinamico(); return; }
      if (b.dataset.pago) { pago = b.dataset.pago; v.querySelectorAll('[data-pago]').forEach(x => x.classList.toggle('on', x === b)); pintarDinamico(); return; }
      if ('guardar' in b.dataset) return SS.conBoton(b, async () => {
        await SS.api('cambiarMiCategoria', cat, ingreso);
        localStorage.setItem('ss-pago', pago); localStorage.setItem('ss-corte', String(corte)); SS.estado.mesRecibo = '';
        const valorLicencia = SS.numAR(v.querySelector('[name=valorLicencia]').value) || 0;
        const valorLicenciaMes = v.querySelector('[name=valorLicenciaMes]').value || (valorLicencia ? SS.mesISO() : '');
        const pf = await SS.api('guardarPerfil', { pago, corte, valorLicencia, valorLicenciaMes });
        SS.D().perfil = Object.assign({}, pf, pf && pf.pago ? {} : { pago }, pf && pf.corte ? {} : { corte }, pf && 'valorLicencia' in pf ? {} : { valorLicencia, valorLicenciaMes });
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

  // ================= CONFIGURACIONES (igual que Finance) =================
  const ACENTOS = [['violeta', 'Violeta', '#8b5cf6'], ['azul', 'Azul', '#3b82f6'], ['rosado', 'Rosado', '#ec4899'], ['', 'Verde', '#39FF14'], ['naranja', 'Naranja', '#ff7a45']];
  const FUENTES = [['', 'Default', 'Inter, system-ui, sans-serif'], ['poppins', 'Poppins', "'Poppins', sans-serif"], ['lora', 'Lora', "'Lora', Georgia, serif"], ['mono', 'Roboto Mono', "'Roboto Mono', ui-monospace, monospace"]];
  const SND_EV = [
    ['toque', 'Toques en la app', 'Un “pop” al tocar cualquier botón o tarjeta'],
    ['tecla', 'Teclado al escribir', 'Un clic por cada tecla que escribís'],
    ['login', 'Inicio de sesión', 'Al ingresar a tu cuenta'],
    ['guardar', 'Dato guardado', 'Al guardar o cargar un día'],
    ['ingreso', 'Recibo guardado', 'Monedas al guardar tu recibo o un cobro'],
    ['borrar', 'Eliminación', 'Al eliminar un dato'],
    ['notif', 'Notificación', 'Aviso común de la campanita'],
    ['alerta', 'Alerta con confeti', 'Aviso nuevo en pantalla'],
    ['error', 'Falta un dato o error', 'Acompaña al zumbido de pantalla']
  ];
  SS.pantallas.ajustes = () => {
    const perfil = SS.D().perfil || {}, yo = SS.sesion || {}, adm = SS.esAdmin();
    const recordado = () => { try { return !!localStorage.getItem('ss_ses'); } catch (_) { return false; } };
    const sw = (id, on) => `<button type="button" class="cf-sw${on ? ' on' : ''}" role="switch" aria-checked="${!!on}" data-sw="${id}" aria-label="Activar o apagar"></button>`;
    const play = id => `<button type="button" class="cf-play" data-pv="${id}" aria-label="Probar">▶</button>`;
    const fila = (ic, t, d, der, st) => `<div class="cf-row"${st ? ` style="${st}"` : ''}>${ic ? `<span class="cf-ic">${ic}</span>` : ''}<span class="cf-tx"><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span>${der || ''}</div>`;
    const cab = (t, d, der) => `<div class="cf-cab"><span><p class="cf-lbl">${t}</p><small>${d}</small></span>${der || ''}</div>`;
    const tile = (k, ic, t, d, href) => `<${href ? `a href="${href}"` : `button type="button" data-cf="${k}"`} class="c cf-tile cf-t-${k}"><span class="cf-ti">${ic}</span><span class="cf-tt"><b>${t}</b><small>${d}</small></span><i class="cf-go">›</i></${href ? 'a' : 'button'}>`;
    const v = SS.pintar('ajustes', 'Configuraciones', 'Apariencia, sonidos, alertas y cuenta', `<div class="grilla cf">
      <section class="c g6 cf-user"><button type="button" class="cf-av" data-yo-img aria-label="Cambiar imagen de seguridad">${SS.avatar(yo.imagen, 54)}</button>
        <div class="cf-un"><b>${esc(yo.usuario || '')}</b><small>${adm ? '🛡️ Administrador' : 'Usuario'}${yo.email ? ' · ' + esc(yo.email) : ''}</small></div>
        <button type="button" class="cf-out" data-salir>${SS.ic.salir}<span>Cerrar sesión</span></button></section>
      <div class="g6">${adm ? tile('usu', '👥', 'Administrar usuarios', 'Altas, bajas, actividad y ubicaciones', '#admin-usuarios') : tile('datos', '🪪', 'Mis datos', 'Categoría, ingreso y sueldo fijo', '#perfil')}</div>
      <div class="g6">${tile('usuario', '👤', 'Cambiar nombre de usuario', 'Elegí otro nombre para ingresar')}</div>
      <div class="g6">${tile('clave', '🔑', 'Cambiar contraseña', 'Actualizá tu clave de acceso')}</div>
      ${yo.planilla ? `<a class="g6 cf-hoja" href="${esc(yo.planilla)}" target="_blank" rel="noopener"><span class="cf-ti">📄</span><span class="cf-tt"><b>Abrir mi planilla</b><small>Tus datos en Google Sheets</small></span><i class="cf-go">↗</i></a>` : ''}
      <section class="c g6 cf-card">${cab('Color del tema', 'Color de acentos y botones')}<div class="cf-acentos" id="cfAcentos"></div></section>
      <section class="c g6 cf-card">${cab('Apariencia', 'Elegí cómo se ve la app')}<div class="cf-temas" id="cfTemas"></div>
        <p class="cf-sub2">Colores del calendario</p><div class="cf-cal">${[['k-dia', 'D', 'Día'], ['k-noche', 'N', 'Noche'], ['k-franco', 'F', 'Franco'], ['k-fer', 'F', 'Feriado'], ['k-vac', 'V', 'Vacac.'], ['k-ft', 'F', 'Franco tr.']].map(([c, l, n]) => `<span class="${c}"><i>${l}</i>${n}</span>`).join('')}</div></section>
      <section class="c g6 cf-card">${cab('Tipografía', 'Elegí la letra de la app')}<div class="cf-fuentes" id="cfFuentes"></div></section>
      <section class="c g6 cf-card cf-fix">${cab('Alertas', 'Vista previa y personalización')}<div class="cf-box" id="cfAlertas"></div></section>
      <section class="c g6 cf-card cf-fix">${cab('Sonidos', 'Volumen y cada sonido de la app', '<b class="cf-val" id="cfSndVal"></b>')}<div class="cf-box"><div id="cfSndTop"></div><div id="cfSndLista"></div></div></section>
      <section class="c g6 cf-card">${cab('Notificaciones', 'Recordatorios y avisos de tu trabajo', '<a class="cf-link" href="#avisos">Ver mis avisos ›</a>')}<div class="cf-box" id="cfNotif"></div></section>
      <section class="c g6 cf-card">${cab('Privacidad y cuenta', 'Tu ubicación y este dispositivo')}<div class="cf-box" id="cfPriv"></div><p class="sub cf-ver">Spartan Salary · ${esc((window.SS_CFG || {}).VERSION || '')}</p></section>
</div>`);

    const marcar = () => {
      const P = SS.pref, c = SS.efCfg(), rec = perfil.recordatorio === undefined ? '21:00' : perfil.recordatorio;
      v.querySelector('#cfTemas').innerHTML = [['noche', '🌙', 'Noche'], ['dia', '☀️', 'Día'], ['auto', '🌓', 'Automático']].map(([k, e, n]) => `<button type="button" class="tema-op${(P.tema || 'noche') === k ? ' sel' : ''}" data-tema-op="${k}"><span>${e}</span>${n}</button>`).join('');
      v.querySelector('#cfAcentos').innerHTML = ACENTOS.map(([k, n, col]) => `<button type="button" class="dot-acento${(ACENTOS.some(a => a[0] === P.acento) ? P.acento : '') === k ? ' sel' : ''}" data-acento-op="${k}" aria-label="${n}" title="${n}" style="background:${col};--dot:${col}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${k ? '#fff' : '#041004'}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>`).join('');
      const fu = FUENTES.some(f => f[0] === P.fuente) ? P.fuente : '';
      v.querySelector('#cfFuentes').innerHTML = FUENTES.map(([k, n, f]) => `<button type="button" class="fuente-op${fu === k ? ' sel' : ''}" data-fuente-op="${k}" aria-label="${n}"><b style="font-family:${f}">Aa</b><small style="font-family:${f}">${n}</small></button>`).join('');
      const niv = [['off', 'Apagado'], ['p', 'Poco'], ['n', 'Normal'], ['m', 'Mucho']];
      v.querySelector('#cfAlertas').innerHTML =
        fila('🔔', 'Alerta de avisos nuevos', 'Confeti y sonido cuando llega un aviso a la pantalla', play('__alerta') + sw('__alerta', c.alerta)) +
        `<div class="cf-row" style="display:block"><div class="cf-row0"><span class="cf-ic">🎉</span><span class="cf-tx"><b>Confeti</b><small>Cantidad de confeti de la alerta</small></span>${play('__confeti')}</div>
          <div class="cf-seg">${niv.map(n => `<button type="button" data-conf="${n[0]}" class="${c.conf === n[0] ? 'on' : ''}">${n[1]}</button>`).join('')}</div></div>` +
        fila('📳', 'Vibración', 'En el celular, al sonar una alerta', play('__vib') + sw('__vib', c.vib)) +
        fila('📍', 'Zumbido de pantalla', 'La pantalla se sacude si falta un dato', play('__zumb') + sw('__zumb', c.zumb));
      v.querySelector('#cfSndVal').textContent = c.on ? 'Activos' : 'Apagados';
      const top = v.querySelector('#cfSndTop');
      if (!top.firstChild) top.innerHTML = fila('🔊', 'Sonidos de la app', 'Activa o apaga todos los sonidos', '<span data-sw-all></span>') + fila('🎚️', 'Volumen', `<span id="cfVolTxt">${c.vol}%</span>`, `<input type="range" id="cfVol" min="0" max="100" step="5" value="${c.vol}" class="cf-range">`);
      top.querySelector('[data-sw-all]').innerHTML = sw('__all', c.on);
      const lista = v.querySelector('#cfSndLista'); lista.classList.toggle('cf-apag', !c.on);
      lista.innerHTML = SND_EV.map(e => fila('', e[1], e[2], play(e[0]) + sw(e[0], !c.off[e[0]]))).join('');
      const perm = !('Notification' in window) ? ['r', 'No disponible'] : Notification.permission === 'granted' ? ['v', 'Activas'] : Notification.permission === 'denied' ? ['r', 'Bloqueadas'] : ['a', 'Sin activar'];
      v.querySelector('#cfNotif').innerHTML =
        fila('⏰', 'Recordatorio para cargar el día', rec ? 'Si a las ' + rec + ' no cargaste, te avisamos' : 'Apagado', `<select class="in cf-hora" data-rec ${rec ? '' : 'disabled'}>${['18:00', '19:00', '20:00', '21:00', '22:00', '23:00'].map(h => `<option ${rec === h ? 'selected' : ''}>${h}</option>`).join('')}</select>${sw('rec', !!rec)}`) +
        fila('🚚', 'Aviso antes de subir', 'El día antes de empezar tu bloque, según tu diagrama', sw('subida', perfil.avisoSubida !== 'no')) +
        fila('📱', 'Notificaciones en este dispositivo', `<span class="tag ${perm[0]}">${perm[1]}</span>`, '<button type="button" class="cf-mini" data-push>Activar</button><button type="button" class="cf-mini" data-probar>Probar</button>') +
        `<a class="cf-row cf-a" href="#contador"><span class="cf-ic">💰</span><span class="cf-tx"><b>${esc((P.contador && P.contador.nombre) || 'Próximo cobro')}</b><small>${P.contador && P.contador.activo ? 'Contador de cobro arriba en Inicio · tocá para configurarlo' : 'Contador oculto · tocá para configurarlo'}</small></span><i class="cf-go">›</i></a>`;
      v.querySelector('#cfPriv').innerHTML =
        fila('📍', 'Compartir ubicación aproximada', 'Solo al abrir la app · la ve el administrador', sw('ubicacion', !P.sinUbicacion)) +
        fila('🔐', 'Recordar este dispositivo', 'Entrás sin contraseña por 30 días', sw('recordar', recordado())) +
        `<a class="cf-row cf-a" href="#perfil"><span class="cf-ic">🪪</span><span class="cf-tx"><b>Mis datos</b><small>Nombre, categoría y fecha de ingreso</small></span><i class="cf-go">›</i></a>`;
    };
    marcar();

    const guardarPerfil = async (cambio, t) => { try { SS.D().perfil = Object.assign(perfil, await SS.api('guardarPerfil', cambio)); SS.toast('Guardado'); } catch (x) { SS.toast(x.message, true); } marcar(); };
    v.addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      const ds = t.dataset;
      if (ds.temaOp) { SS.guardarPref({ tema: ds.temaOp }); return SS.ir(); }
      if (ds.acentoOp !== undefined) { SS.guardarPref({ acento: ds.acentoOp }); return SS.ir(); }
      if (ds.fuenteOp !== undefined) { SS.guardarPref({ fuente: ds.fuenteOp }); return marcar(); }
      if (ds.conf) { SS.guardarPref({ conf: ds.conf }); if (ds.conf !== 'off') SS.confetiPrev(); return marcar(); }
      if (ds.pv) {
        const id = ds.pv;
        if (id === '__alerta') { SS.confetiPrev(); SS.snd('alerta', undefined, 0, true); SS.vibPrev(); }
        else if (id === '__confeti') SS.confetiPrev();
        else if (id === '__vib') SS.vibPrev();
        else if (id === '__zumb') { SS.snd('error', undefined, 0, true); SS.zumbido(true); }
        else if (id === 'tecla') SS.snd('tecla', .75, 0, true, 'tecla' + Math.floor(Math.random() * 5));
        else SS.snd(id, undefined, 0, true);
        return;
      }
      if (ds.sw) {
        const id = ds.sw, c = SS.efCfg();
        if (id === '__all') { SS.guardarPref({ sonidos: !c.on }); if (!c.on) SS.snd('guardar', undefined, 0, true); }
        else if (id === '__alerta') SS.guardarPref({ alerta: !c.alerta });
        else if (id === '__vib') { SS.guardarPref({ vibrar: !c.vib }); if (!c.vib) SS.vibPrev(); }
        else if (id === '__zumb') SS.guardarPref({ zumb: !c.zumb });
        else if (id === 'rec') return guardarPerfil({ recordatorio: t.classList.contains('on') ? '' : (v.querySelector('[data-rec]').value || '21:00') });
        else if (id === 'subida') return guardarPerfil({ avisoSubida: !t.classList.contains('on') });
        else if (id === 'ubicacion') {
          const on = SS.pref.sinUbicacion; SS.guardarPref({ sinUbicacion: !on });
          if (on) { if (SS.ubicacionAlAbrir) SS.ubicacionAlAbrir(); SS.toast('Ubicación activada'); }
          else { try { await SS.api('ubicacionBorrar'); } catch (_) { } SS.toast('Dejamos de registrar tu ubicación'); }
        } else if (id === 'recordar') {
          try { if (!recordado()) { SS.guardarSesion(SS.sesion, true); SS.toast('Este dispositivo queda recordado'); } else { localStorage.removeItem('ss_ses'); localStorage.removeItem('ss_disp'); SS.olvidarCuenta(yo.usuario); SS.toast('La próxima vez te va a pedir la contraseña'); } } catch (_) { }
        } else { const off = Object.assign({}, c.off); off[id] ? delete off[id] : off[id] = 1; SS.guardarPref({ sndOff: off }); }
        return marcar();
      }
      if (ds.cf === 'clave' || ds.cf === 'usuario') return SS.cambiarCuenta(ds.cf);
      if ('push' in ds) return SS.conBoton(t, async () => { await SS.pushActivar(); SS.toast('Notificaciones activas en este dispositivo'); marcar(); });
      if ('probar' in ds) return SS.conBoton(t, async () => { const r = await SS.api('pushProbar'); SS.toast(r.ok ? 'Enviada: revisá tu celular' : (r.detalle || 'No se pudo enviar'), !r.ok); });
    });
    v.addEventListener('input', e => { if (e.target.id === 'cfVol') { v.querySelector('#cfVolTxt').textContent = e.target.value + '%'; SS.guardarPref({ volumen: Number(e.target.value) }); } });
    v.addEventListener('change', e => {
      if (e.target.id === 'cfVol') SS.snd('guardar', undefined, 0, true);
      if (e.target.matches('[data-rec]')) guardarPerfil({ recordatorio: e.target.value });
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
