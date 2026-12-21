/* Spartan Salary · administración: usuarios, sueldos y paritarias, ubicaciones y uso, comparativa entre compañeros, notificaciones. */
(function () {
  'use strict';
  const SS = window.SS, { esc, fmtPesos, nombreMes, MES_C } = SS;
  const CATS = ['IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const hace = ms => { if (!ms) return 'nunca'; const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'recién' : m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : 'hace ' + Math.round(m / 1440) + ' días'; };

  // ================= USUARIOS =================
  SS.pantallas['admin-usuarios'] = async () => {
    const v = SS.pintar('admin-usuarios', 'Usuarios', 'Administración', '<div id="au"><div class="esqueleto"></div><div class="esqueleto"></div></div>');
    let L;
    try { L = await SS.api('adminListar'); } catch (e) { SS.toast(e.message, true); return; }
    const cont = document.getElementById('au'); if (!cont) return;
    const pintar = () => {
      const us = L.usuarios.slice().sort((a, b) => (a.estado === 'pendiente' ? -1 : 0) - (b.estado === 'pendiente' ? -1 : 0) || (b.online - a.online) || a.usuario.localeCompare(b.usuario));
      cont.innerHTML = `<div class="grilla"><section class="c g4">
        <div class="mini" style="grid-template-columns:repeat(3,1fr)"><div><b>${L.usuarios.length}</b><small>Usuarios</small></div><div><b class="pos">${L.usuarios.filter(u => u.online).length}</b><small>En línea</small></div><div><b>${L.usuarios.filter(u => u.estado === 'pendiente').length}</b><small>Pendientes</small></div></div>
        <label class="chk" style="margin-top:14px"><input type="checkbox" data-reg-ab ${L.registroAbierto ? 'checked' : ''}> Registro de usuarios nuevos abierto</label>
        <button class="btn ancho" data-crear>Crear usuario</button></section>
        <section class="c g8">${us.map(u => `<div class="fila"><span style="display:flex;gap:10px;align-items:center;min-width:0">${SS.avatar(u.imagen, 40)}<span style="min-width:0"><b style="color:var(--tx)">${esc(u.nombre || u.usuario)}</b> ${u.online ? '<span class="tag v">En línea</span>' : ''}<br>
          <small class="sub">@${esc(u.usuario)} · ${esc(SS.CAT_LBL(u.categoria))}${u.rol === 'admin' ? ' · admin' : ''} · ${u.online ? 'ahora' : hace(u.visto || u.ultimo)}</small></span></span>
          <span style="display:flex;gap:6px;align-items:center">${u.estado === 'pendiente' ? `<button class="btn chico" data-aprobar="${esc(u.usuario)}">Aprobar</button><button class="btn peligro chico" data-rechazar="${esc(u.usuario)}">Rechazar</button>` : `<span class="tag ${u.activo ? 'v' : 'r'}">${u.activo ? 'Activo' : 'Desactivado'}</span><button class="btn-ic" data-u="${esc(u.usuario)}" aria-label="Opciones">${SS.ic.lapiz}</button>`}</span></div>`).join('')}</section></div>`;
    };
    pintar();
    const recargar = async () => { L = await SS.api('adminListar'); pintar(); };
    cont.addEventListener('change', async e => { if (e.target.matches('[data-reg-ab]')) { try { await SS.api('adminRegistro', e.target.checked); SS.toast(e.target.checked ? 'Registro abierto' : 'Registro cerrado'); } catch (x) { SS.toast(x.message, true); } } });
    cont.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.aprobar) await SS.conBoton(b, async () => { await SS.api('adminResolverRegistro', b.dataset.aprobar, true); SS.toast('Aprobado'); await recargar(); });
      if (b.dataset.rechazar && await SS.confirmar('Rechazar solicitud', 'Se borra la solicitud de @' + b.dataset.rechazar + '.', 'Rechazar', true)) await SS.conBoton(b, async () => { await SS.api('adminResolverRegistro', b.dataset.rechazar, false); await recargar(); });
      if ('crear' in b.dataset) {
        let img = 'av7';
        const { h, cerrar } = SS.hoja(`<h2>Crear usuario</h2><label class="campo"><span>Nombre y apellido</span><input class="in" name="nombre"></label><label class="campo"><span>Usuario</span><input class="in" name="usuario" autocapitalize="none"></label>
          <label class="campo"><span>Gmail</span><input class="in" type="email" name="email"></label><div class="segs"><label class="campo" style="flex:1"><span>Categoría</span><select class="in" name="categoria">${CATS.map(c => `<option>${c}</option>`).join('')}</select></label>
          <label class="campo" style="flex:1"><span>Rol</span><select class="in" name="rol"><option value="usuario">Usuario</option><option value="admin">Administrador</option></select></label></div>
          <label class="campo"><span>Contraseña inicial (mínimo 8)</span><input class="in" name="clave" type="text" autocomplete="off"></label>
          <div class="avs" style="margin-bottom:12px">${SS.AVATARES.map(a => `<button type="button" data-av="${a}" class="${a === img ? 'on' : ''}"><img src="img/${a}.jpg" alt=""></button>`).join('')}</div>
          <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Crear</button></div>`);
        h.addEventListener('click', ev => { const a = ev.target.closest('[data-av]'); if (a) { img = a.dataset.av; h.querySelectorAll('[data-av]').forEach(x => x.classList.toggle('on', x === a)); } });
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
          const q = n => h.querySelector(`[name=${n}]`).value;
          await SS.api('adminCrear', { nombre: q('nombre'), usuario: q('usuario'), email: q('email'), categoria: q('categoria'), rol: q('rol'), clave: q('clave'), imagen: img });
          cerrar(); SS.toast('Usuario creado'); await recargar();
        });
      }
      if (b.dataset.u) {
        const u = L.usuarios.find(x => x.usuario === b.dataset.u);
        const { h, cerrar } = SS.hoja(`<h2>${esc(u.nombre || u.usuario)}</h2><p class="sub" style="margin-top:-6px">@${esc(u.usuario)} · ${esc(u.email || 'sin Gmail')}</p>
          <label class="campo"><span>Categoría</span><select class="in" name="cat">${CATS.map(c => `<option ${c === u.categoria ? 'selected' : ''}>${c}</option>`).join('')}</select></label><button class="btn sec ancho" data-cat>Guardar categoría</button>
          <label class="campo" style="margin-top:14px"><span>Gmail</span><input class="in" type="email" name="mail" value="${esc(u.email || '')}"></label><button class="btn sec ancho" data-mail>Guardar Gmail y compartir su planilla</button>
          <label class="campo" style="margin-top:14px"><span>Nueva contraseña</span><input class="in" name="clave" autocomplete="off"></label><button class="btn sec ancho" data-clave>Restablecer contraseña</button>
          ${u.planilla ? `<a class="btn sec ancho" style="margin-top:14px" href="${esc(u.planilla)}" target="_blank" rel="noopener">Abrir su planilla</a>` : ''}
          <button class="btn ${u.activo ? 'peligro' : ''} ancho" style="margin-top:14px" data-act>${u.activo ? 'Desactivar cuenta' : 'Activar cuenta'}</button>`);
        h.addEventListener('click', ev => {
          const x = ev.target.closest('button'); if (!x) return;
          const q = n => h.querySelector(`[name=${n}]`).value;
          if ('cat' in x.dataset) SS.conBoton(x, async () => { await SS.api('adminCategoria', u.usuario, q('cat')); SS.toast('Categoría guardada'); cerrar(); await recargar(); });
          if ('mail' in x.dataset) SS.conBoton(x, async () => { await SS.api('adminEmail', u.usuario, q('mail')); SS.toast('Gmail guardado'); cerrar(); await recargar(); });
          if ('clave' in x.dataset) SS.conBoton(x, async () => { await SS.api('adminRestablecer', u.usuario, q('clave')); SS.toast('Contraseña restablecida'); cerrar(); });
          if ('act' in x.dataset) SS.conBoton(x, async () => { await SS.api('adminEstado', u.usuario, !u.activo); cerrar(); await recargar(); });
        });
      }
    });
  };

  // ================= SUELDOS Y PARITARIAS =================
  SS.pantallas['admin-config'] = (prm = {}) => {
    const cfg = SS.D().config || {};
    let mes = SS.estado.mesCfg || SS.mesISO();
    const v = SS.pintar('admin-config', 'Sueldos y paritarias', 'Valores por mes', SS.mesbarHTML(mes) + '<div id="ac"></div>');
    SS.conectarMesbar(v, () => mes, m => { SS.estado.mesCfg = m; SS.ir(); });
    const cont = v.querySelector('#ac');
    const vig = (filas, filtro) => filas.filter(x => x.desde <= mes && filtro(x)).sort((a, b) => b.desde.localeCompare(a.desde))[0];
    const esc1 = c => vig(cfg.escala || [], x => x.cat === c);
    const val = k => vig(cfg.valores || [], x => x.clave === k);
    const claves = cfg.claves || {};
    cont.innerHTML = `<div class="grilla">
      <section class="c g6"><div class="tit"><h3>Escala salarial y bono productividad</h3><span class="tag">Desde ${esc(nombreMes(mes))}</span></div>
        <p class="sub" style="margin-top:0">Si dejás un valor igual al que rige, no cambia nada. Las paritarias cargadas después de esta escala se suman solas.</p>
        <div class="esc-fila esc-cab"><span>Cat.</span><span>Básico</span><span>Bono prod. / unidad</span><span></span></div>
        ${CATS.map(c => { const e = esc1(c), bp = val('bonoProd_' + c); return `<div class="esc-fila"><b>${c}</b><input class="in num" inputmode="decimal" data-cat="${c}" value="${e ? e.basico : ''}" placeholder="Básico ${c}" aria-label="Básico ${c}"><input class="in num" inputmode="decimal" data-prod="${c}" value="${bp ? bp.valor : ''}" placeholder="—" aria-label="Bono productividad ${c} por unidad"><small class="sub">${e ? 'rige ' + MES_C[Number(e.desde.slice(5)) - 1].toLowerCase() + ' ' + e.desde.slice(2, 4) : ''}</small></div>`; }).join('')}
        <button class="btn ancho" data-escala>Guardar escala desde ${esc(nombreMes(mes))}</button></section>
      <section class="c g6"><div class="tit"><h3>Valores generales</h3><span class="tag">Desde ${esc(nombreMes(mes))}</span></div>
        ${Object.keys(claves).filter(k => !/^bonoProd_/.test(k)).map(k => { const x = val(k); return `<label class="campo" style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="flex:1;margin:0">${esc(claves[k])}</span><input class="in num" style="max-width:170px" inputmode="decimal" data-val="${k}" value="${x ? x.valor : ''}" placeholder="${k === 'presentismo' ? '0,06' : '0'}"></label>`; }).join('')}
        <p class="sub">Presentismo como fracción (0,06 = 6%). Antigüedad en % por año.</p><button class="btn ancho" data-valores>Guardar valores desde ${esc(nombreMes(mes))}</button></section>
      <section class="c g6"><div class="tit"><h3>Paritarias</h3><button class="btn chico" data-npar>Nueva</button></div>
        ${(cfg.paritarias || []).slice().sort((a, b) => b.mes.localeCompare(a.mes)).map(p => `<div class="fila"><span><b>${esc(p.nombre)}</b> · ${esc(nombreMes(p.mes))} · +${SS.fmtN(p.pct)}%<br><small class="sub">${p.remunerativo ? 'Remunerativo' : 'No remunerativo' + (p.pasaAlBasico ? ', pasa al básico en ' + esc(nombreMes(p.pasaAlBasico)) : '')}</small></span>
          <span style="display:flex;gap:6px"><button class="btn-ic" data-epar="${p.id}" aria-label="Editar">${SS.ic.lapiz}</button><button class="btn-ic" data-bpar="${p.id}" aria-label="Borrar">${SS.ic.basura}</button></span></div>`).join('') || '<p class="sub">Sin paritarias cargadas.</p>'}</section>
      <section class="c g6"><div class="tit"><h3>Lugares de trabajo</h3><button class="btn chico" data-nlug>Nuevo</button></div>
        ${(cfg.lugares || []).map(l => `<div class="fila"><span><b>${esc(l.nombre)}</b><br><small class="sub">${esc({ hotel: 'Hotel (10%)', trailer: 'Tráiler (20%)', casa: 'Sin desarraigo' }[l.alojamiento] || l.alojamiento)}${l.activo ? '' : ' · inactivo'}</small></span><button class="btn-ic" data-blug="${esc(l.nombre)}" aria-label="Borrar">${SS.ic.basura}</button></div>`).join('') || '<p class="sub">Sin lugares cargados.</p>'}</section></div>`;
    const num = SS.numAR, numDec = SS.numAR;
    const actualizar = c => { SS.D().config = c; SS.ir(); };
    if (prm.importar) setTimeout(() => importarValores(prm.importar), 0);
    /** Enlace privado con valores de referencia: #admin-config?importar=<base64url de {"AAAA-MM":{clave:valor}}>.
        Los valores viajan solo en el enlace (la parte después de # no llega a ningún servidor) y quedan editables. */
    function importarValores(cod) {
      let datos;
      try { datos = JSON.parse(decodeURIComponent(escape(atob(cod.replace(/-/g, '+').replace(/_/g, '/'))))); } catch (_) { SS.toast('El enlace de valores no es válido', true); return; }
      const meses = Object.keys(datos).filter(m => /^\d{4}-\d{2}$/.test(m)).sort();
      const ks = [...new Set(meses.flatMap(m => Object.keys(datos[m]).filter(k => claves[k])))];
      if (!meses.length || !ks.length) { SS.toast('El enlace no trae valores', true); return; }
      const { h, cerrar } = SS.hoja(`<h2>Cargar valores de referencia</h2><p class="sub" style="margin-top:-6px">Se guardan desde cada mes y los podés cambiar cuando quieras en esta pantalla.</p>
        <div class="scrollx"><table class="tabla"><thead><tr><th>Desde</th>${ks.map(k => `<th class="d">${esc(claves[k])}</th>`).join('')}</tr></thead>
        <tbody>${meses.map(m => `<tr><td>${esc(nombreMes(m))}</td>${ks.map(k => `<td class="d">${datos[m][k] == null ? '' : SS.fmtPesos(datos[m][k], true)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Cargar valores</button></div>`);
      h.querySelector('[data-cerrar]').addEventListener('click', () => { history.replaceState(null, '', '#admin-config'); });
      h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
        let c;
        for (const m of meses) { const o = {}; ks.forEach(k => { if (datos[m][k] != null) o[k] = Number(datos[m][k]); }); if (Object.keys(o).length) c = await SS.api('adminGuardarValores', m, o); }
        cerrar(); SS.toast('Valores cargados'); SS.D().config = c; history.replaceState(null, '', '#admin-config'); SS.ir();
      });
    }
    const editarPar = p => {
      p = p || { nombre: '', mes, pct: '', remunerativo: true, pasaAlBasico: '', nota: '' };
      const { h, cerrar } = SS.hoja(`<h2>${p.id ? 'Editar' : 'Nueva'} paritaria</h2><label class="campo"><span>Nombre</span><input class="in" name="n" value="${esc(p.nombre)}" placeholder="Ej.: Tramo octubre"></label>
        <div class="segs"><label class="campo" style="flex:1"><span>Desde</span><input class="in" type="month" name="m" value="${p.mes}"></label><label class="campo" style="flex:1"><span>Porcentaje</span><input class="in" inputmode="decimal" name="p" value="${p.pct}"></label></div>
        <label class="chk"><input type="checkbox" name="r" ${p.remunerativo ? 'checked' : ''}> Remunerativo (suma al básico)</label>
        <label class="campo"><span>Si es no remunerativo: mes en que pasa al básico</span><input class="in" type="month" name="b" value="${p.pasaAlBasico || ''}"></label>
        <label class="campo"><span>Nota</span><input class="in" name="t" value="${esc(p.nota || '')}"></label>
        ${p.id ? '' : '<label class="chk"><input type="checkbox" name="av" checked> Avisar a todos los usuarios</label>'}
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
      h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
        const q = n => h.querySelector(`[name=${n}]`);
        const c = await SS.api('adminGuardarParitaria', { id: p.id, nombre: q('n').value, mes: q('m').value, pct: numDec(q('p').value), remunerativo: q('r').checked, pasaAlBasico: q('b').value, nota: q('t').value, avisar: q('av') ? q('av').checked : false });
        cerrar(); SS.toast('Paritaria guardada'); actualizar(c);
      });
    };
    cont.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if ('escala' in b.dataset) await SS.conBoton(b, async () => {
        const filas = []; cont.querySelectorAll('[data-cat]').forEach(i => { const n = num(i.value); if (n) filas.push({ cat: i.dataset.cat, basico: n }); });
        if (!filas.length) throw new Error('Cargá al menos un básico');
        let c = await SS.api('adminGuardarEscala', mes, filas);
        const prod = {}; cont.querySelectorAll('[data-prod]').forEach(i => { const n = numDec(i.value); const vg = val('bonoProd_' + i.dataset.prod); if (n != null && (!vg || vg.valor !== n)) prod['bonoProd_' + i.dataset.prod] = n; });
        if (Object.keys(prod).length) c = await SS.api('adminGuardarValores', mes, prod);
        actualizar(c); SS.toast('Escala guardada');
      });
      if ('valores' in b.dataset) await SS.conBoton(b, async () => {
        const o = {}; cont.querySelectorAll('[data-val]').forEach(i => { const n = numDec(i.value); if (n != null) o[i.dataset.val] = n; });
        actualizar(await SS.api('adminGuardarValores', mes, o)); SS.toast('Valores guardados');
      });
      if ('npar' in b.dataset) editarPar();
      if (b.dataset.epar) editarPar((cfg.paritarias || []).find(p => String(p.id) === b.dataset.epar));
      if (b.dataset.bpar && await SS.confirmar('Borrar paritaria', 'Los cálculos de todos se recalculan sin esta paritaria.', 'Borrar', true)) await SS.conBoton(b, async () => actualizar(await SS.api('adminBorrarParitaria', b.dataset.bpar)));
      if ('nlug' in b.dataset) {
        const { h, cerrar } = SS.hoja(`<h2>Nuevo lugar</h2><label class="campo"><span>Nombre</span><input class="in" name="n" placeholder="Ej.: Añelo"></label>
          <label class="campo"><span>Alojamiento habitual</span><select class="in" name="a"><option value="hotel">Hotel (10%)</option><option value="trailer">Tráiler (20%)</option><option value="casa">Sin desarraigo</option></select></label>
          <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => { SS.D().config.lugares = await SS.api('adminGuardarLugar', { nombre: h.querySelector('[name=n]').value, alojamiento: h.querySelector('[name=a]').value }); cerrar(); SS.ir(); });
      }
      if (b.dataset.blug && await SS.confirmar('Borrar lugar', 'Los días ya cargados conservan el nombre.', 'Borrar', true)) await SS.conBoton(b, async () => { SS.D().config.lugares = await SS.api('adminBorrarLugar', b.dataset.blug); SS.ir(); });
    });
  };

  // ================= UBICACIONES Y USO =================
  SS.pantallas['admin-ubicaciones'] = async () => {
    const dias = SS.estado.diasUbi || 30;
    const v = SS.pintar('admin-ubicaciones', 'Ubicaciones y uso', 'Últimos ' + dias + ' días', `<div class="chips" style="margin-bottom:12px">${[7, 30, 90, 365].map(d => `<button class="chip${d === dias ? ' on' : ''}" data-d="${d}">${d === 365 ? '1 año' : d + ' días'}</button>`).join('')}</div><div id="ub"><div class="esqueleto"></div></div>`);
    v.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) { SS.estado.diasUbi = Number(b.dataset.d); SS.ir(); } });
    let U, uso;
    try { [U, uso] = await Promise.all([SS.api('adminUbicaciones', dias), SS.api('adminUso', [], dias)]); } catch (e) { SS.toast(e.message, true); return; }
    const cont = document.getElementById('ub'); if (!cont) return;
    const min = s => s.reduce((t, x) => t + Math.max(1, Math.round((x[1] - x[0]) / 60000) + 1), 0);
    cont.innerHTML = `<div class="grilla"><section class="c g6"><div class="tit"><h3>Ciudades</h3></div>
      ${U.ciudades.map(c => `<div class="fila"><span><b>${esc(c.ciudad)}</b>${c.provincia ? ', ' + esc(c.provincia) : ''}<br><small class="sub">${c.usuarios.map(esc).join(', ')}</small></span><span class="tag">${c.visitas} ${c.visitas === 1 ? 'ingreso' : 'ingresos'}</span></div>`).join('') || '<p class="vacio">Sin datos de ubicación.</p>'}</section>
      <section class="c g6"><div class="tit"><h3>Usuarios</h3></div>
      ${U.usuarios.map(u => `<div class="fila"><span><b>@${esc(u.usuario)}</b> ${u.online ? '<span class="tag v">En línea</span>' : ''}<br><small class="sub">${u.sinUbic ? 'Sin ubicación' : esc(u.ciudad) + ' · ' + esc(u.fecha)}${u.dispositivo ? ' · ' + esc(u.dispositivo) : ''}</small></span>
        <span class="sub num">${uso[u.usuario] ? min(uso[u.usuario]) + ' min · ' + uso[u.usuario].length + ' sesiones' : '—'}</span></div>`).join('')}</section></div>`;
  };

  // ================= COMPARAR COMPAÑEROS (solo administrador) =================
  SS.pantallas['admin-comparar'] = async () => {
    const mes = SS.estado.mesCmp || SS.masMeses(SS.mesISO(), -1);
    const v = SS.pintar('admin-comparar', 'Comparar compañeros', nombreMes(mes), SS.mesbarHTML(mes) + '<div id="cc"><div class="esqueleto"></div></div>');
    SS.conectarMesbar(v, () => mes, m => { SS.estado.mesCmp = m; SS.ir(); });
    let R; try { R = await SS.api('adminComparar', mes, mes); } catch (e) { SS.toast(e.message, true); return; }
    const cont = document.getElementById('cc'); if (!cont) return;
    const filas = R.filas.sort((a, b) => b.horas - a.horas);
    const prom = k => filas.length ? filas.reduce((s, f) => s + f[k], 0) / filas.length : 0;
    cont.innerHTML = `<section class="c"><p class="sub" style="margin-top:0">Se ve el resumen que cada uno guarda al comparar su recibo. Solo lo ve el administrador.</p>
      ${filas.length ? `<div class="scrollx"><table class="tabla"><thead><tr><th>Usuario</th><th>Cat.</th><th class="d">Horas</th><th class="d">50%</th><th class="d">100%</th><th class="d">Noct.</th><th class="d">Bruto app</th><th class="d">Bruto recibo</th><th class="d">Dif.</th></tr></thead><tbody>
        ${filas.map(f => { const u = R.usuarios[f.usuario] || {}; return `<tr><td>${esc(u.nombre || f.usuario)}</td><td>${esc(f.categoria)}</td><td class="d">${SS.fmtN(f.horas, 0)}</td><td class="d">${SS.fmtN(f.e50, 0)}</td><td class="d">${SS.fmtN(f.e100, 0)}</td><td class="d">${SS.fmtN(f.nocturnas, 0)}</td><td class="d">${fmtPesos(f.brutoApp)}</td><td class="d">${fmtPesos(f.brutoRecibo)}</td><td class="d ${f.diferencia < -1 ? 'neg' : 'pos'}">${fmtPesos(f.diferencia)}</td></tr>`; }).join('')}
        <tr><td><b>Promedio</b></td><td></td><td class="d"><b>${SS.fmtN(prom('horas'), 0)}</b></td><td class="d">${SS.fmtN(prom('e50'), 0)}</td><td class="d">${SS.fmtN(prom('e100'), 0)}</td><td class="d">${SS.fmtN(prom('nocturnas'), 0)}</td><td class="d">${fmtPesos(prom('brutoApp'))}</td><td class="d">${fmtPesos(prom('brutoRecibo'))}</td><td></td></tr></tbody></table></div>`
        : '<p class="vacio">Nadie guardó recibo de este mes todavía.</p>'}</section>`;
  };

  // ================= ENVIAR NOTIFICACIÓN =================
  SS.pantallas['admin-avisos'] = async () => {
    const v = SS.pintar('admin-avisos', 'Enviar notificación', 'A todos o a quien elijas', '<div id="an"><div class="esqueleto"></div></div>');
    let L, env; try { [L, env] = await Promise.all([SS.api('adminListar'), SS.api('avisosEnviados')]); } catch (e) { SS.toast(e.message, true); return; }
    const cont = document.getElementById('an'); if (!cont) return;
    cont.innerHTML = `<div class="grilla"><section class="c g6"><label class="campo"><span>Para</span><select class="in" name="para"><option value="@todos">Todos</option>${L.usuarios.filter(u => u.activo).map(u => `<option value="${esc(u.usuario)}">${esc(u.nombre || u.usuario)}</option>`).join('')}</select></label>
      <label class="campo"><span>Título</span><input class="in" name="t" maxlength="80"></label><label class="campo"><span>Mensaje</span><textarea class="in" name="m" maxlength="500"></textarea></label>
      <button class="btn ancho" data-env>Enviar</button></section>
      <section class="c g6"><div class="tit"><h3>Enviadas</h3></div>${env.map(a => `<div class="fila"><span><b>${esc(a.titulo)}</b><br><small class="sub">${esc(a.texto)}</small><br><small class="sub">${esc(a.fecha)} · para ${esc(a.para === '@todos' ? 'todos' : a.para)}</small></span></div>`).join('') || '<p class="vacio">Todavía no enviaste notificaciones.</p>'}</section></div>`;
    cont.querySelector('[data-env]').onclick = e => SS.conBoton(e.currentTarget, async () => {
      const q = n => cont.querySelector(`[name=${n}]`).value;
      const r = await SS.api('adminEnviarAviso', q('para'), q('t'), q('m'));
      SS.toast('Enviada' + (r.ok ? ' · llegó a ' + r.ok + (r.ok === 1 ? ' celular' : ' celulares') : r.detalle ? ' · ' + r.detalle : '')); SS.ir();
    });
  };
})();
