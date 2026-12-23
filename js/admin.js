/* Spartan Salary · administración: usuarios, sueldos y paritarias, ubicaciones y uso, comparativa entre compañeros, notificaciones. */
(function () {
  'use strict';
  const SS = window.SS, { esc, fmtPesos, nombreMes, MES_C } = SS;
  const CATS = ['IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const hace = ms => { if (!ms) return 'nunca'; const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'recién' : m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : 'hace ' + Math.round(m / 1440) + ' días'; };

  // ================= USUARIOS (como Finance) =================
  const relDia = ms => { if (!ms) return 'nunca'; const a = new Date(ms), h = new Date(); const n = Math.round((new Date(h.getFullYear(), h.getMonth(), h.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5); return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : 'hace ' + n + ' días'; };
  const fCorta = f => f ? f.split('-').reverse().join('/') : '';
  const catsHTML = (sel, nombre) => `<div class="us-cats">${CATS.map(c => `<label class="us-cat"><input type="checkbox" name="${nombre}" value="${c}" ${sel.indexOf(c) >= 0 ? 'checked' : ''}><span>${c}</span></label>`).join('')}</div>`;
  const icK = { usuarios: SS.ic.usuarios, pend: SS.ic.reloj, conf: SS.ic.check, plata: SS.ic.deuda };

  SS.pantallas['admin-usuarios'] = async () => {
    SS.pintar('admin-usuarios', 'Usuarios', 'Administración', '<div id="au"><div class="esqueleto"></div><div class="esqueleto"></div></div>');
    let L;
    try { L = await SS.api('adminListar'); } catch (e) { SS.toast(e.message, true); return; }
    const cont = document.getElementById('au'); if (!cont) return;
    const yo = (SS.sesion || {}).usuario;
    const pintar = () => {
      const T = L.usuarios;
      const us = T.slice().sort((a, b) => (a.usuario === yo ? -1 : b.usuario === yo ? 1 : 0) || (a.estado === 'pendiente' ? -1 : 0) - (b.estado === 'pendiente' ? -1 : 0) || (b.online - a.online) || a.usuario.localeCompare(b.usuario));
      const pend = T.filter(u => u.estado === 'pendiente'), act = T.filter(u => u.activo && u.estado !== 'pendiente');
      const rev = T.filter(u => u.cobro && u.cobro.estado === 'revision');
      const ingreso = T.reduce((t, u) => t + (u.cobro && u.cobro.estado === 'pagado' ? Number(u.cobro.monto) || 0 : 0), 0);
      const aCobrar = T.reduce((t, u) => t + (u.cobro && u.cobro.monto > 0 ? Number(u.cobro.monto) : 0), 0);
      const k = (ic, tono, t, v, sub) => `<section class="c g3 us-k ${tono}"><div class="us-kh"><i>${ic}</i><span>${t}</span></div><b class="num">${v}</b><small>${sub}</small></section>`;
      const card = (u, i) => {
        const pe = u.estado === 'pendiente', esYo = u.usuario === yo, re = u.cobro && u.cobro.estado === 'revision';
        const st = pe ? ['Pendiente', 'am'] : !u.activo ? ['Desactivado', 'ro'] : re ? ['Pago a confirmar', 'vi'] : ['Activo', 've'];
        const vistas = u.categoriasVistas && u.categoriasVistas.length ? u.categoriasVistas : [u.categoria].filter(Boolean);
        const ant = u.ingreso && SS.antiguedadDe ? SS.antiguedadDe(u.ingreso) : null;
        const cob = u.cobro && u.cobro.monto > 0 ? `<span class="us-m">Cobro mensual <b>${fmtPesos(u.cobro.monto)}</b> · ${u.cobro.estado === 'pagado' ? '<u class="ve">Pagado este mes</u>' : re ? '<u class="vi">Transferencia en revisión</u>' : '<u class="am">Pendiente de pago</u>'}</span>` : '';
        const bt = (a, t, cl) => `<button type="button" class="us-b ${cl || ''}" data-ua="${a}" data-i="${i}">${t}</button>`;
        const acc = pe ? bt('aprobar', 'Aprobar', 've') + bt('rechazar', 'Rechazar', 'ro')
          : (u.rol !== 'admin' && u.cobro && (u.cobro.estado === 'pendiente' || re) ? bt('confirmar', 'Confirmar pago', 've') : '') + bt('clave', 'Cambiar clave') + (u.rol !== 'admin' ? bt('cobrar', 'Cobrar', 've') : '') + (esYo ? '' : bt('estado', u.activo ? 'Desactivar' : 'Activar', u.activo ? 'ro' : 've'));
        return `<section class="c g6 us-c${u.activo || pe ? '' : ' off'}">
          <div class="us-h"><span class="us-av">${SS.avatar(u.imagen, 44)}<i class="${u.online ? 'on' : ''}" title="${u.online ? 'En línea' : 'Sin conexión'}"></i></span>
            <span class="us-n"><b>${esc(u.usuario)}${esYo ? ' <small>(vos)</small>' : ''}</b><small>${u.nombre ? esc(u.nombre) + ' · ' : ''}${u.rol === 'admin' ? 'Administrador' : 'Usuario'} · ${u.online ? 'en línea ahora' : 'último acceso ' + relDia(u.visto || u.ultimo)}</small></span>
            <em class="us-bdg ${st[1]}">${st[0]}</em></div>
          <div class="us-tags">${u.rol === 'admin' ? '<span class="us-t">Ve todas las categorías</span>' : `<span class="us-t">Cat. ${esc(u.categoria || '—')}</span><span class="us-t">${SS.ic.candado} Ve: ${vistas.map(esc).join(', ') || '—'}</span>`}${ant ? `<span class="us-t">Ingreso ${fCorta(u.ingreso)} · ${ant.a} ${ant.a === 1 ? 'año' : 'años'}</span>` : ''}</div>
          <div class="us-meta">${u.email ? `<span class="us-m">✉️ ${esc(u.email)}</span>` : '<span class="us-m sub">Sin Gmail</span>'}${cob}${u.planilla ? `<a href="${esc(u.planilla)}" target="_blank" rel="noopener">Abrir su planilla ↗</a>` : ''}</div>
          <div class="us-a">${acc}</div>
          <button type="button" class="us-mas" data-ua="editar" data-i="${i}" title="Gmail, categoría y categorías que ve" aria-label="Editar">+</button></section>`;
      };
      cont._us = us;
      cont.innerHTML = `<div class="grilla">
        ${k(icK.usuarios, 'az', 'Usuarios', T.length, act.length + (act.length === 1 ? ' activo' : ' activos') + ' · ' + T.filter(u => u.online).length + ' en línea')}
        ${k(icK.pend, 'am', 'Pendientes', pend.length, 'Esperan aprobación')}
        ${k(icK.conf, 've', 'Pagos a confirmar', rev.length, 'Transferencias')}
        ${k(icK.plata, 'vi', 'Ingresos por suscripción', fmtPesos(ingreso), 'Este mes' + (aCobrar ? ' · de ' + fmtPesos(aCobrar) : ''))}
        <section class="c g12 us-reg"><div class="us-rt"><b>${L.registroAbierto ? 'Registro abierto' : 'Registro cerrado'}</b><small>${L.registroAbierto ? 'Cualquiera puede pedir una cuenta y vos la aprobás' : 'Solo vos podés crear cuentas'}</small></div>
          <div class="us-rb"><button type="button" class="us-b" data-crear>${SS.ic.mas} Nuevo usuario</button><a class="us-b" href="#admin-comparar">${SS.ic.est} Comparar usuarios</a><a class="us-b" href="#admin-ubicaciones">${SS.ic.mapa} Dónde se usa</a></div>
          <input type="checkbox" class="sw" data-reg-ab ${L.registroAbierto ? 'checked' : ''} aria-label="Registro abierto"></section>
        ${us.map(card).join('')}</div>`;
    };
    pintar();
    const recargar = async () => { L = await SS.api('adminListar'); pintar(); };
    cont.addEventListener('change', async e => {
      if (!e.target.matches('[data-reg-ab]')) return;
      try { L.registroAbierto = await SS.api('adminRegistro', e.target.checked); SS.toast(e.target.checked ? 'Registro abierto' : 'Registro cerrado'); pintar(); } catch (x) { SS.toast(x.message, true); }
    });
    cont.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if ('crear' in b.dataset) return nuevoUsuario(recargar);
      const u = (cont._us || [])[+b.dataset.i], a = b.dataset.ua; if (!u || !a) return;
      if (a === 'aprobar') return SS.conBoton(b, async () => { await SS.api('adminResolverRegistro', u.usuario, true); SS.toast('Cuenta aprobada'); await recargar(); });
      if (a === 'rechazar') { if (await SS.confirmar('Rechazar solicitud', 'Se borra la solicitud de @' + u.usuario + '.', 'Rechazar', true)) await SS.conBoton(b, async () => { await SS.api('adminResolverRegistro', u.usuario, false); await recargar(); }); return; }
      if (a === 'estado') {
        if (u.activo && !await SS.confirmar('Desactivar a @' + u.usuario, 'No va a poder entrar hasta que la vuelvas a activar. Sus datos no se borran.', 'Desactivar', true)) return;
        return SS.conBoton(b, async () => { await SS.api('adminEstado', u.usuario, !u.activo); await recargar(); });
      }
      if (a === 'confirmar') {
        if (await SS.confirmar('¿Confirmar el pago de ' + u.usuario + '?', 'Se marca la cuota de este mes como pagada y se desbloquea su app.', 'Sí, confirmar')) await SS.conBoton(b, async () => { await SS.api('adminConfirmarPago', u.usuario); SS.toast('Pago confirmado'); await recargar(); });
        return;
      }
      if (a === 'clave') {
        const { h, cerrar } = SS.hoja(`<h2>Nueva contraseña · ${esc(u.usuario)}</h2><label class="campo"><span>Contraseña nueva (mínimo 8 caracteres)</span><input class="in" name="c" type="text" autocomplete="off"></label>
          <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => { await SS.api('adminRestablecer', u.usuario, h.querySelector('[name=c]').value); cerrar(); SS.toast('Contraseña cambiada. Se cerraron sus otras sesiones.'); });
        return;
      }
      if (a === 'cobrar') {
        const c = u.cobro || {};
        const { h, cerrar } = SS.hoja(`<h2>Cobrar · ${esc(u.usuario)}</h2><p class="sub" style="margin-top:-6px">Se paga el día 1 de cada mes. Mientras no pague, la app le pide el pago y no lo deja seguir.</p>
          <label class="campo"><span>Monto mensual a cobrar ($) · 0 para dejar de cobrar</span><input class="in num" name="monto" inputmode="numeric" value="${c.monto ? Math.round(c.monto) : ''}"></label>
          <label class="campo"><span>Alias o CBU donde recibir la transferencia</span><input class="in" name="destino" autocapitalize="none" value="${esc(c.destino || L.destinoCobro || '')}" placeholder="tu.alias o 22 números"></label>
          <p class="sub" style="font-size:12px">Queda guardado solo en tu planilla, no en el código de la app.</p>
          <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
          const m = Number(String(h.querySelector('[name=monto]').value).replace(/\./g, '').replace(',', '.')) || 0;
          await SS.api('adminCobrar', u.usuario, m, h.querySelector('[name=destino]').value); cerrar(); SS.toast(m > 0 ? 'Cobro guardado. Le avisamos a ' + u.usuario : 'Ya no se le cobra'); await recargar();
        });
        return;
      }
      if (a === 'editar') {
        const vistas = u.categoriasVistas && u.categoriasVistas.length ? u.categoriasVistas : [u.categoria];
        const { h, cerrar } = SS.hoja(`<h2>${esc(u.nombre || u.usuario)}</h2><p class="sub" style="margin-top:-6px">@${esc(u.usuario)}</p>
          <label class="campo"><span>Gmail (se le comparte su planilla)</span><input class="in" type="email" name="mail" value="${esc(u.email || '')}"></label>
          <label class="campo"><span>Categoría</span><select class="in" name="cat">${CATS.map(c => `<option ${c === u.categoria ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
          <div class="campo"><span>Categorías que puede ver (sus valores y escalas)</span>${catsHTML(vistas, 'vis')}</div>
          <p class="sub" style="font-size:12px;margin-top:-4px">Si cambia de categoría por su cuenta, no ve los valores nuevos hasta subir un recibo de esa categoría. Acá se las podés habilitar vos.</p>
          <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
          const q = n => h.querySelector(`[name=${n}]`).value, vis = [...h.querySelectorAll('[name=vis]:checked')].map(x => x.value);
          if (q('mail') !== (u.email || '')) await SS.api('adminEmail', u.usuario, q('mail'));
          if (q('cat') !== u.categoria) await SS.api('adminCategoria', u.usuario, q('cat'));
          const fin = vis.indexOf(q('cat')) < 0 ? vis.concat([q('cat')]) : vis;
          if (fin.slice().sort().join() !== vistas.slice().sort().join()) await SS.api('adminVistas', u.usuario, fin);
          cerrar(); SS.toast('Guardado'); await recargar();
        });
      }
    });
  };

  function nuevoUsuario(recargar) {
    let img = 'av7';
    const { h, cerrar } = SS.hoja(`<h2>Nuevo usuario</h2>
      <div class="segs"><label class="campo" style="flex:1"><span>Nombre</span><input class="in" name="nombre" placeholder="Ej: Franco"></label><label class="campo" style="flex:1"><span>Apellido</span><input class="in" name="apellido" placeholder="Ej: Pérez"></label></div>
      <label class="campo"><span>Usuario</span><input class="in" name="usuario" autocapitalize="none"></label>
      <label class="campo"><span>Contraseña (mínimo 8 caracteres)</span><input class="in" name="clave" type="text" autocomplete="off"></label>
      <label class="campo"><span>Gmail para compartirle su planilla (opcional)</span><input class="in" type="email" name="email"></label>
      <div class="segs"><label class="campo" style="flex:1"><span>Categoría</span><select class="in" name="categoria">${CATS.map(c => `<option ${c === 'VI' ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="campo" style="flex:1"><span>Fecha de ingreso (opcional)</span><input class="in" type="date" name="ingreso"></label></div>
      <label class="campo"><span>Rol</span><select class="in" name="rol"><option value="usuario">Usuario</option><option value="admin">Administrador</option></select></label>
      <div class="campo"><span>Imagen de seguridad</span><div class="img-grid">${SS.AVATARES.map(a => `<button type="button" data-av="${a}" class="${a === img ? 'on' : ''}"><img src="img/${a}.jpg" alt=""></button>`).join('')}</div></div>
      <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Crear usuario</button></div>`);
    h.addEventListener('click', ev => { const a = ev.target.closest('[data-av]'); if (a) { img = a.dataset.av; h.querySelectorAll('[data-av]').forEach(x => x.classList.toggle('on', x === a)); } });
    h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
      const q = n => h.querySelector(`[name=${n}]`).value.trim();
      await SS.api('adminCrear', { nombre: (q('nombre') + ' ' + q('apellido')).trim(), usuario: q('usuario'), email: q('email'), categoria: q('categoria'), ingreso: q('ingreso'), rol: q('rol'), clave: q('clave'), imagen: img });
      cerrar(); SS.toast('Usuario creado'); await recargar();
    });
  }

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
  // Enviar notificación ahora está dentro de Notificaciones (como Finance)
  SS.pantallas['admin-avisos'] = () => { SS.estado.avPanel = 'enviar'; location.hash = 'avisos'; };
})();
