/* Spartan Salary · administración: usuarios y cobro, sueldos y paritarias, dónde se usa, comparar usuarios. */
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
    const pedidoDe = u => (L.pedidos || []).find(p => p.usuario === u.usuario);
    const pintar = () => {
      const T = L.usuarios;
      const us = T.slice().sort((a, b) => (a.usuario === yo ? -1 : b.usuario === yo ? 1 : 0) || (a.estado === 'pendiente' || pedidoDe(a) ? -1 : 0) - (b.estado === 'pendiente' || pedidoDe(b) ? -1 : 0) || (b.online - a.online) || a.usuario.localeCompare(b.usuario));
      const pend = T.filter(u => u.estado === 'pendiente'), act = T.filter(u => u.activo && u.estado !== 'pendiente');
      const rev = T.filter(u => u.cobro && u.cobro.estado === 'revision');
      const ingreso = T.reduce((t, u) => t + (u.cobro && u.cobro.estado === 'pagado' ? Number(u.cobro.monto) || 0 : 0), 0);
      const aCobrar = T.reduce((t, u) => t + (u.cobro && u.cobro.monto > 0 ? Number(u.cobro.monto) : 0), 0);
      const k = (ic, tono, t, v, sub) => `<section class="c g3 us-k ${tono}"><div class="us-kh"><i>${ic}</i><span>${t}</span></div><b class="num">${v}</b><small>${sub}</small></section>`;
      const card = (u, i) => {
        const pe = u.estado === 'pendiente', esYo = u.usuario === yo, re = u.cobro && u.cobro.estado === 'revision';
        const st = pe ? ['Pendiente', 'am'] : !u.activo ? ['Desactivado', 'ro'] : re ? ['Pago a confirmar', 'vi'] : ['Activo', 've'];
        const vistas = u.categoriasVistas || [u.categoria].filter(Boolean), ped = pedidoDe(u);
        const ant = u.ingreso && SS.antiguedadDe ? SS.antiguedadDe(u.ingreso) : null;
        const cob = u.cobro && u.cobro.monto > 0 ? `<span class="us-m">Cobro mensual <b>${fmtPesos(u.cobro.monto)}</b> · ${u.cobro.estado === 'pagado' ? '<u class="ve">Pagado este mes</u>' : re ? '<u class="vi">Transferencia en revisión</u>' : '<u class="am">Pendiente de pago</u>'}</span>` : '';
        const bt = (a, t, cl) => `<button type="button" class="us-b ${cl || ''}" data-ua="${a}" data-i="${i}">${t}</button>`;
        const acc = (ped ? bt('revisar', '📄 Revisar recibo', 've') : '') + (pe ? (ped ? '' : bt('aprobar', 'Aprobar', 've')) + bt('rechazar', 'Rechazar', 'ro')
          : (u.rol !== 'admin' && u.cobro && (u.cobro.estado === 'pendiente' || re) ? bt('confirmar', 'Confirmar pago', 've') : '') + bt('clave', 'Cambiar clave') + (u.rol !== 'admin' ? bt('cobrar', 'Cobrar', 've') : '') + (esYo ? '' : bt('estado', u.activo ? 'Desactivar' : 'Activar', u.activo ? 'ro' : 've')));
        return `<section class="c g6 us-c${u.activo || pe ? '' : ' off'}">
          <div class="us-h"><span class="us-av">${SS.avatar(u.imagen, 44)}<i class="${u.online ? 'on' : ''}" title="${u.online ? 'En línea' : 'Sin conexión'}"></i></span>
            <span class="us-n"><b>${esc(u.usuario)}${esYo ? ' <small>(vos)</small>' : ''}</b><small>${u.nombre ? esc(u.nombre) + ' · ' : ''}${u.rol === 'admin' ? 'Administrador' : 'Usuario'} · ${u.online ? 'en línea ahora' : 'último acceso ' + relDia(u.visto || u.ultimo)}</small></span>
            <em class="us-bdg ${st[1]}">${st[0]}</em></div>
          <div class="us-tags">${u.empresa ? `<span class="us-t">🏢 ${esc(u.empresa)}</span>` : ''}${ped ? `<span class="us-t hb-tag">Pide cat. ${esc(ped.categoria)}</span>` : ''}${u.rol === 'admin' ? '<span class="us-t">Ve todas las categorías</span>' : `<span class="us-t">Cat. ${esc(u.categoria || '—')}</span><span class="us-t">${SS.ic.candado} Ve: ${vistas.map(esc).join(', ') || 'ninguna'}</span>`}${ant ? `<span class="us-t">Ingreso ${fCorta(u.ingreso)} · ${ant.a} ${ant.a === 1 ? 'año' : 'años'}</span>` : ''}</div>
          <div class="us-meta">${u.email ? `<span class="us-m">✉️ ${esc(u.email)}</span>` : '<span class="us-m sub">Sin Gmail</span>'}${cob}${u.planilla ? `<a href="${esc(u.planilla)}" target="_blank" rel="noopener">Abrir su planilla ↗</a>` : ''}</div>
          <div class="us-a">${acc}</div>
          <button type="button" class="us-mas" data-ua="editar" data-i="${i}" title="Gmail, categoría y categorías que ve" aria-label="Editar">+</button></section>`;
      };
      cont._us = us;
      cont.innerHTML = `<div class="grilla"><div class="us-ks">
        ${k(icK.usuarios, 'az', 'Usuarios', T.length, act.length + (act.length === 1 ? ' activo' : ' activos') + ' · ' + T.filter(u => u.online).length + ' en línea')}
        ${k(icK.pend, 'am', 'Pendientes', pend.length, 'Esperan aprobación')}
        ${k(icK.conf, 've', 'Pagos a confirmar', rev.length, 'Transferencias')}
        ${k(icK.plata, 'vi', 'Ingresos por suscripción', fmtPesos(ingreso), 'Este mes' + (aCobrar ? ' · de ' + fmtPesos(aCobrar) : ''))}</div>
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
      if (a === 'revisar') return SS.revisarPedido(pedidoDe(u), u, L.usuarios.find(x => x.usuario === yo) || {}, recargar);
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
          <label class="campo"><span>Monto mensual a cobrar ($) · 0 para dejar de cobrar</span><input class="in num monto" name="monto" inputmode="decimal" value="${c.monto ? SS.fmtMonto(Math.round(c.monto)) : ''}"></label>
          <label class="campo"><span>Alias o CBU donde recibir la transferencia</span><input class="in" name="destino" autocapitalize="none" value="${esc(c.destino || L.destinoCobro || '')}" placeholder="tu.alias o 22 números"></label>
          <p class="sub" style="font-size:12px">Queda guardado solo en tu planilla, no en el código de la app.</p>
          <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
          const m = SS.numAR(h.querySelector('[name=monto]').value) || 0;
          await SS.api('adminCobrar', u.usuario, m, h.querySelector('[name=destino]').value); cerrar(); SS.toast(m > 0 ? 'Cobro guardado. Le avisamos a ' + u.usuario : 'Ya no se le cobra'); await recargar();
        });
        return;
      }
      if (a === 'editar') {
        const vistas = u.categoriasVistas || [u.categoria];
        const { h, cerrar } = SS.hoja(`<h2>${esc(u.nombre || u.usuario)}</h2><p class="sub" style="margin-top:-6px">@${esc(u.usuario)}</p>
          <label class="campo"><span>Gmail (se le comparte su planilla)</span><input class="in" type="email" name="mail" value="${esc(u.email || '')}"></label>
          <label class="campo"><span>Empresa</span><input class="in" name="emp" maxlength="60" value="${esc(u.empresa || '')}"></label>
          <label class="campo"><span>Categoría</span><select class="in" name="cat">${CATS.map(c => `<option ${c === u.categoria ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
          <div class="campo"><span>Categorías que puede ver (sus valores y escalas)</span>${catsHTML(vistas, 'vis')}</div>
          <p class="sub" style="font-size:12px;margin-top:-4px">Si cambia de categoría por su cuenta, no ve los valores nuevos hasta subir un recibo de esa categoría. Acá se las podés habilitar vos.</p>
          <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
          const q = n => h.querySelector(`[name=${n}]`).value, vis = [...h.querySelectorAll('[name=vis]:checked')].map(x => x.value);
          if (q('mail') !== (u.email || '')) await SS.api('adminEmail', u.usuario, q('mail'));
          if (q('emp').trim() !== (u.empresa || '')) await SS.api('adminEmpresa', u.usuario, q('emp'));
          if (q('cat') !== u.categoria) await SS.api('adminCategoria', u.usuario, q('cat'));
          const fin = q('cat') !== u.categoria && vis.indexOf(q('cat')) < 0 ? vis.concat([q('cat')]) : vis;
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
        <div class="campo" style="flex:1"><span>Fecha de ingreso (opcional)</span>${SS.campoFecha('ingreso', '', { max: SS.hoyISO(), titulo: '¿Cuándo entró a la empresa?' })}</div></div>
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
        ${CATS.map(c => { const e = esc1(c), bp = val('bonoProd_' + c); return `<div class="esc-fila"><b>${c}</b><input class="in num monto" inputmode="decimal" data-cat="${c}" value="${e ? SS.fmtMonto(e.basico) : ''}" placeholder="Básico ${c}" aria-label="Básico ${c}"><input class="in num monto" inputmode="decimal" data-prod="${c}" value="${bp ? SS.fmtMonto(bp.valor) : ''}" placeholder="—" aria-label="Bono productividad ${c} por unidad"><small class="sub">${e ? 'rige ' + MES_C[Number(e.desde.slice(5)) - 1].toLowerCase() + ' ' + e.desde.slice(2, 4) : ''}</small></div>`; }).join('')}
        <button class="btn ancho" data-escala>Guardar escala desde ${esc(nombreMes(mes))}</button></section>
      <section class="c g6"><div class="tit"><h3>Valores generales</h3><span class="tag">Desde ${esc(nombreMes(mes))}</span></div>
        ${Object.keys(claves).filter(k => !/^bonoProd_/.test(k)).map(k => { const x = val(k); return `<label class="campo" style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="flex:1;margin:0">${esc(claves[k])}</span><input class="in num${['antiguedadPct', 'presentismo', 'pctSindical', 'pctSolidario', 'pctMutual'].includes(k) ? '' : ' monto'}" style="max-width:170px" inputmode="decimal" data-val="${k}" value="${x ? (['antiguedadPct', 'presentismo', 'pctSindical', 'pctSolidario', 'pctMutual'].includes(k) ? String(x.valor).replace('.', ',') : SS.fmtMonto(x.valor)) : ''}" placeholder="${k === 'presentismo' ? '0,06' : '0'}"></label>`; }).join('')}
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
      // básicos de la escala: claves escala_<CAT>
      const es = [...new Set(meses.flatMap(m => Object.keys(datos[m]).filter(k => /^escala_/.test(k) && CATS.includes(k.slice(7)))))];
      const nom = k => /^escala_/.test(k) ? 'Básico ' + k.slice(7) : claves[k];
      // paritarias por tramos: [{ grupo, nombre, mes, pct, remunerativo, pasaAlBasico, nota }] (se saltean las que ya están cargadas)
      const yaPar = p => (cfg.paritarias || []).some(x => x.mes === p.mes && Number(x.pct) === Number(p.pct) && !!x.remunerativo === !!p.remunerativo && (x.grupo || '') === (p.grupo || ''));
      const pars = (Array.isArray(datos.paritarias) ? datos.paritarias : []).filter(p => p && /^\d{4}-\d{2}$/.test(p.mes || '') && isFinite(Number(p.pct)));
      const parsNuevas = pars.filter(p => !yaPar(p));
      if ((!meses.length || (!ks.length && !es.length)) && !pars.length) { SS.toast('El enlace no trae valores', true); return; }
      const { h, cerrar } = SS.hoja(`<h2>Cargar valores de referencia</h2><p class="sub" style="margin-top:-6px">Se guardan desde cada mes y los podés cambiar cuando quieras en esta pantalla.</p>
        ${meses.length && (ks.length || es.length) ? `<div class="scrollx"><table class="tabla"><thead><tr><th>Desde</th>${es.concat(ks).map(k => `<th class="d">${esc(nom(k))}</th>`).join('')}</tr></thead>
        <tbody>${meses.map(m => `<tr><td>${esc(nombreMes(m))}</td>${es.concat(ks).map(k => `<td class="d">${datos[m][k] == null ? '' : SS.fmtPesos(datos[m][k], true)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
        ${pars.length ? `<p class="k" style="margin:14px 0 6px">Paritarias por tramos</p><div class="scrollx"><table class="tabla"><thead><tr><th>Grupo</th><th>Desde</th><th class="d">%</th><th>Tipo</th><th></th></tr></thead>
        <tbody>${pars.map(p => `<tr><td>${esc(p.grupo || p.nombre || '')}</td><td>${esc(nombreMes(p.mes))}</td><td class="d">${SS.fmtN(Number(p.pct), 2)}%</td><td>${p.remunerativo ? 'Remunerativo' : 'No remunerativo' + (p.pasaAlBasico ? ' hasta ' + esc(nombreMes(SS.masMeses(p.pasaAlBasico, -1)).toLowerCase()) : '')}</td><td class="sub">${yaPar(p) ? 'Ya cargada' : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
        <p class="sub imp-aviso" hidden style="margin:10px 0 0">Se guarda mes por mes en el servidor. Puede tardar alrededor de un minuto: no cierres esta ventana.</p>
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Cargar valores</button></div>`);
      h.querySelector('[data-cerrar]').addEventListener('click', () => { history.replaceState(null, '', '#admin-config'); });
      h.querySelector('[data-ok]').onclick = ev => { const btn = ev.currentTarget; SS.conBoton(btn, async () => {
        // cada mes son uno o dos pedidos al servidor: se muestra el avance para que no parezca trabado
        const total = meses.filter(m => es.some(k => datos[m][k] != null)).length + meses.filter(m => ks.some(k => datos[m][k] != null)).length + parsNuevas.length;
        let hechos = 0; const avance = () => { SS.avance(`Guardando ${Math.min(hechos + 1, total)} de ${total}…`); hechos++; };
        const aviso = h.querySelector('.imp-aviso'); if (aviso) aviso.hidden = false;
        let c; avance();
        for (const m of meses) {
          // la escala de un mes se guarda entera: se suman las categorías que ya estaban cargadas ese mes
          const nuevas = es.filter(k => datos[m][k] != null).map(k => ({ cat: k.slice(7), basico: Number(datos[m][k]) }));
          if (nuevas.length) {
            const prev = (cfg.escala || []).filter(x => x.desde === m && !nuevas.some(n => n.cat === x.cat)).map(x => ({ cat: x.cat, basico: x.basico }));
            c = await SS.api('adminGuardarEscala', m, prev.concat(nuevas)); cfg.escala = c.escala; avance();
          }
        }
        for (const m of meses) { const o = {}; ks.forEach(k => { if (datos[m][k] != null) o[k] = Number(datos[m][k]); }); if (Object.keys(o).length) { c = await SS.api('adminGuardarValores', m, o); avance(); } }
        for (const p of parsNuevas) { c = await SS.api('adminGuardarParitaria', { grupo: p.grupo || '', nombre: p.nombre || '', mes: p.mes, pct: Number(p.pct), remunerativo: !!p.remunerativo, pasaAlBasico: p.pasaAlBasico || '', nota: p.nota || '', avisar: false }); avance(); }
        if (!c) c = cfg;
        cerrar(); SS.toast('Valores cargados'); SS.D().config = c; history.replaceState(null, '', '#admin-config'); SS.ir();
      }); };
    }
    const editarPar = p => {
      p = p || { nombre: '', mes, pct: '', remunerativo: true, pasaAlBasico: '', nota: '' };
      const grupos = [...new Set((cfg.paritarias || []).map(x => x.grupo).filter(Boolean))];
      const { h, cerrar } = SS.hoja(`<h2>${p.id ? 'Editar' : 'Nueva'} paritaria</h2><label class="campo"><span>Nombre</span><input class="in" name="n" value="${esc(p.nombre)}" placeholder="Ej.: Tramo octubre"></label>
        <label class="campo"><span>Paritaria por tramos (opcional)</span><input class="in" name="g" list="par-grupos" value="${esc(p.grupo || '')}" placeholder="Ej.: Paritaria 2026-2027"><datalist id="par-grupos">${grupos.map(g => `<option value="${esc(g)}">`).join('')}</datalist>
          <small class="sub">Los tramos con el mismo nombre se suman sobre el sueldo de antes de la paritaria (6 % + 4 % = 10 %). Si un no remunerativo después pasa al básico, cargá ese mes como un tramo remunerativo aparte.</small></label>
        <div class="segs"><label class="campo" style="flex:1"><span>Desde</span><input class="in" type="month" name="m" value="${p.mes}"></label><label class="campo" style="flex:1"><span>Porcentaje</span><input class="in" inputmode="decimal" name="p" value="${p.pct}"></label></div>
        <label class="chk"><input type="checkbox" name="r" ${p.remunerativo ? 'checked' : ''}> Remunerativo (suma al básico)</label>
        <label class="campo"><span>Si es no remunerativo: mes en que pasa al básico</span><input class="in" type="month" name="b" value="${p.pasaAlBasico || ''}"></label>
        <label class="campo"><span>Nota</span><input class="in" name="t" value="${esc(p.nota || '')}"></label>
        ${p.id ? '' : '<label class="chk"><input type="checkbox" name="av" checked> Avisar a todos los usuarios</label>'}
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
      h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
        const q = n => h.querySelector(`[name=${n}]`);
        const c = await SS.api('adminGuardarParitaria', { id: p.id, grupo: q('g').value.trim(), nombre: q('n').value, mes: q('m').value, pct: numDec(q('p').value), remunerativo: q('r').checked, pasaAlBasico: q('b').value, nota: q('t').value, avisar: q('av') ? q('av').checked : false });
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

  // ================= DÓNDE SE USA (como Finance: mapa con panel por usuario) =================
  const COL_U = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23'];   // orden fijo (paleta validada)
  const volverUsu = '<a class="us-b" href="#admin-usuarios">' + SS.ic.izq + ' Usuarios</a>';
  // encabezado como Finance: Volver a la izquierda, título y bajada centrados, acción a la derecha
  const cabSub = (tit, sub, der) => `<div class="sub-cab"><a class="sub-vol" href="#admin-usuarios">${SS.ic.izq}<span>Volver</span></a><div class="sub-cen"><b>${esc(tit)}</b><small>${esc(sub)}</small></div><div class="sub-der">${der || ''}</div></div>`;
  function cargarLeaflet() {
    if (window.L && window.L.map) return Promise.resolve(true);
    return new Promise(ok => {
      if (!document.getElementById('lfCss')) { const l = document.createElement('link'); l.id = 'lfCss'; l.rel = 'stylesheet'; l.href = 'vendor/leaflet/leaflet.css'; document.head.appendChild(l); }
      let sc = document.getElementById('lfJs');
      if (!sc) { sc = document.createElement('script'); sc.id = 'lfJs'; sc.src = 'vendor/leaflet/leaflet.js'; document.head.appendChild(sc); }
      sc.addEventListener('load', () => ok(!!(window.L && window.L.map))); sc.addEventListener('error', () => ok(false));
    });
  }
  const UI = {
    tgt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
    vivo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
    todos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
    cel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>',
    obra: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L4 22h16L12 2z"/><path d="M8 14h8"/></svg>'
  };
  SS.pantallas['admin-ubicaciones'] = async () => {
    const dias = SS.estado.diasUbi || 90;
    const chipsDias = `<div class="chips ub-dias">${[7, 30, 90, 365].map(d => `<button class="chip${d === dias ? ' on' : ''}" data-d="${d}">${d === 365 ? '1 año' : d + ' días'}</button>`).join('')}</div>`;
    const v = SS.pintar('admin-ubicaciones', 'Usuarios', 'Administración de cuentas',
      cabSub('Dónde se usa la app', 'Última ubicación de cada usuario · aproximada (≈1 km) · se registra cada vez que entran a la app', `<button class="us-b" data-ref>${SS.ic.diagrama} Actualizar</button>`)
      + `<div class="ub-top"><span class="sub">Período</span>${chipsDias}</div><div id="ub"><div class="esqueleto"></div></div>`);
    v.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) { SS.estado.diasUbi = Number(b.dataset.d); SS.ir(); } if (e.target.closest('[data-ref]')) SS.ir(); });
    let R, Lu;
    try { [R, Lu] = await Promise.all([SS.api('adminUbicaciones', dias), SS.api('adminListar')]); } catch (e) { SS.toast(e.message, true); return; }
    const cont = document.getElementById('ub'); if (!cont) return;
    const info = {}; (Lu.usuarios || []).forEach(u => { info[u.usuario] = u; });
    const U = (R.usuarios || []).slice(), P = R.puntos || [], C = R.ciudades || [], ahora = R.ahora || Date.now();
    if (!U.length) { cont.innerHTML = '<section class="c"><p class="vacio">Todavía no hay ubicaciones. Aparecen cuando los usuarios abren la app y aceptan el permiso de ubicación.</p></section>'; return; }
    const conC = x => isFinite(x.lat) && isFinite(x.lon) && (x.lat || x.lon);
    const fU = f => String(f || '').split(' ')[0].split('-').reverse().join('/'), hU = f => String(f || '').split(' ')[1] || '';
    const haceU = ms => { if (!(ms > 0)) return 'Sin registro'; const m = Math.max(0, Math.round((ahora - ms) / 60000)); if (m < 2) return 'Hace instantes'; if (m < 60) return 'Hace ' + m + ' min'; const h = Math.round(m / 60); if (h < 24) return 'Hace ' + h + ' h'; const d = Math.round(h / 24); return 'Hace ' + d + (d === 1 ? ' día' : ' días'); };
    const activo = x => !!x.online;
    const av = (n, px) => { const i = info[n]; return i ? SS.avatar(i.imagen, px) : `<span class="ub-ini" style="width:${px}px;height:${px}px">${esc(String(n).charAt(0).toUpperCase())}</span>`; };
    const lugares = ((SS.D().config || {}).lugares || []).filter(l => l.lat && l.lon && l.activo !== false);
    const nAct = U.filter(activo).length, nC = U.filter(conC).length;
    let sel = (U.find(conC) || U[0]).usuario, mapa = null, capa = null, base = null, sat = false;
    cont.innerHTML = `<div class="grilla">
      <section class="c g3 us-k az"><div class="us-kh"><i>${SS.ic.mapa}</i><span>Con ubicación</span></div><b class="num">${nC}</b><small>de ${U.length} ${U.length === 1 ? 'usuario' : 'usuarios'}</small></section>
      <section class="c g3 us-k vi"><div class="us-kh"><i>${SS.ic.perfil}</i><span>Seleccionado</span></div><b class="ub-txt" id="ubKSel">—</b><small id="ubKSel2"></small></section>
      <section class="c g3 us-k ve"><div class="us-kh"><i>${SS.ic.reloj}</i><span>Última señal</span></div><b class="ub-txt" id="ubKSen">—</b><small id="ubKSen2"></small></section>
      <section class="c g3 us-k ro"><div class="us-kh"><i>${UI.vivo}</i><span>En línea ahora</span></div><b class="num">${nAct}</b><small>${Math.round(nAct / U.length * 100)}% de los usuarios</small></section>
      <section class="c g8 ub-mapc"><div class="ub-barra"><div class="segs ub-seg"><button class="on" data-cap="m">Mapa</button><button data-cap="s">Satélite</button></div>
          <div class="ub-busca"><input class="in" id="ubBus" type="search" placeholder="Buscar usuario o ciudad" autocomplete="off"><div class="ub-res" id="ubRes" hidden></div></div>
          <button class="us-b" data-todos>${UI.todos} Ver todos</button></div>
        <div class="ub-map" id="ubMapa"></div>
        <div class="ub-ley"><span><i class="ub-pt act"></i> En línea</span><span><i class="ub-pt"></i> Sin conexión (última ubicación)</span><span><i class="ub-pt sel"></i> Seleccionado</span><span><i class="ub-ruta"></i> Recorrido</span>${lugares.length ? '<span><i class="ub-lug"></i> Lugar de trabajo</span>' : ''}</div></section>
      <section class="c g4 ub-panel" id="ubPanel"></section>
      <section class="c g4"><div class="tit"><h3>Usuarios</h3></div><div id="ubLista"></div></section>
      <section class="c g4"><div class="tit"><h3>Dónde más se usa</h3></div><div id="ubCiu"></div></section>
      <section class="c g4"><div class="tit"><h3>Actividad · últimos 14 días</h3></div><div id="ubAct"></div><div class="tit" style="margin-top:16px"><h3>Dispositivos</h3></div><div id="ubDis"></div></section></div>`;
    const q = x => cont.querySelector(x);
    function panel() {
      const x = U.find(u => u.usuario === sel) || U[0], mis = P.filter(z => z.u === x.usuario).sort((a, b) => a.ms - b.ms), i = U.indexOf(x), inf = info[x.usuario] || {};
      q('#ubKSel').textContent = x.usuario; q('#ubKSel2').textContent = (x.ciudad || 'Sin ubicación') + (x.provincia ? ' · ' + x.provincia : '');
      q('#ubKSen').textContent = x.online ? 'En línea' : haceU(x.ms); q('#ubKSen2').textContent = x.fecha ? fU(x.fecha) + ' ' + hU(x.fecha) : '';
      const ok = conC(x), coord = ok ? Number(x.lat).toFixed(2).replace('.', ',') + ', ' + Number(x.lon).toFixed(2).replace('.', ',') : '';
      const cerca = ok && lugares.length ? lugares.map(l => ({ l, d: distKm(x.lat, x.lon, l.lat, l.lon) })).sort((a, b) => a.d - b.d)[0] : null;
      q('#ubPanel').innerHTML = `<div class="ub-ph"><h3>Usuario seleccionado</h3><div class="ub-nav"><button data-n="-1" aria-label="Anterior">${SS.ic.izq}</button><span>${i + 1} / ${U.length}</span><button data-n="1" aria-label="Siguiente">${SS.ic.der}</button></div></div>
        <div class="ub-perfil">${av(x.usuario, 42)}<span class="us-n"><b>${esc(x.usuario)}</b><small>${esc(inf.nombre || '')}${inf.categoria ? ' · Cat. ' + esc(inf.categoria) : ''}</small></span>${activo(x) ? '<em class="us-bdg ve">● En línea</em>' : '<em class="us-bdg">Inactivo</em>'}</div>
        <div class="ub-filas">
          <div><span>${SS.ic.reloj}Última señal</span><b>${x.online ? 'En línea ahora' : haceU(x.ms)} <small>${esc(hU(x.fecha))}</small></b></div>
          <div><span>${UI.cel}Dispositivo</span><b>${esc(x.dispositivo || '—')}</b></div>
          <div><span>${SS.ic.mapa}Ubicación</span><b>${esc(x.ciudad || 'Sin identificar')}${x.provincia ? ' · ' + esc(x.provincia) : ''}</b></div>
          ${cerca ? `<div><span>${UI.obra}Lugar más cerca</span><b>${esc(cerca.l.nombre)} <small>a ${cerca.d < 1 ? 'menos de 1' : Math.round(cerca.d)} km</small></b></div>` : ''}
          <div><span>${UI.tgt}Coordenadas</span><b>${ok ? coord : 'Sin coordenadas'}</b></div>
          <div><span>${UI.vivo}Registros</span><b>${mis.length} <small>en ${R.dias} días</small></b></div></div>
        <h3 class="ub-h">Historial reciente</h3>
        <div class="ub-tl">${mis.length ? mis.slice(-6).reverse().map((z, k) => `<button data-ir="${z.la},${z.lo}"><i class="${k ? '' : 'on'}"></i><span><b>${esc(z.c || 'Sin identificar')}</b><em>${esc(fU(z.t))} · ${esc(hU(z.t))}</em></span></button>`).join('') : '<p class="sub">Sin registros todavía.</p>'}</div>
        <div class="ub-acc"><button class="btn" data-cen ${ok ? '' : 'disabled'}>${UI.tgt} Centrar</button>${ok ? `<a class="us-b" href="https://www.google.com/maps/search/?api=1&query=${x.lat}%2C${x.lon}" target="_blank" rel="noopener">${SS.ic.mapa} Google Maps</a>` : ''}</div>`;
      q('#ubLista').innerHTML = U.map(u => `<button class="ub-fila${u.usuario === sel ? ' on' : ''}" data-uu="${esc(u.usuario)}">${av(u.usuario, 34)}<span class="us-n"><b>${esc(u.usuario)}</b><small>${esc(u.ciudad || 'Sin ubicación')}${u.provincia ? ' · ' + esc(u.provincia) : ''}</small></span>${activo(u) ? '<em class="us-bdg ve">● En línea</em>' : `<small class="sub">${haceU(u.ms)}</small>`}</button>`).join('');
    }
    function marcas() {
      if (!mapa) return;
      if (capa) capa.clearLayers(); else capa = window.L.layerGroup().addTo(mapa);
      const Lf = window.L, mis = P.filter(z => z.u === sel).sort((a, b) => a.ms - b.ms);
      lugares.forEach(l => Lf.marker([l.lat, l.lon], { icon: Lf.divIcon({ className: 'ub-ic', html: '<span class="ub-lug"></span>', iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(capa).bindTooltip(esc(l.nombre)));
      if (mis.length > 1) Lf.polyline(mis.map(z => [z.la, z.lo]), { color: '#9CA3AF', weight: 2.5, opacity: .9, dashArray: '6 6' }).addTo(capa);
      mis.slice(0, -1).forEach(z => Lf.circleMarker([z.la, z.lo], { radius: 4, color: '#fff', weight: 1, fillColor: '#9CA3AF', fillOpacity: .9 }).addTo(capa).bindTooltip(esc(fU(z.t)) + ' ' + esc(hU(z.t))));
      U.filter(conC).forEach(x => {
        const es = x.usuario === sel;
        const m = Lf.marker([x.lat, x.lon], { icon: Lf.divIcon({ className: 'ub-ic', html: '<span class="ub-pt' + (es ? ' sel' : '') + (activo(x) ? ' act' : '') + '"></span>', iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: es ? 1000 : 0, title: x.usuario }).addTo(capa);
        m.on('click', () => elegir(x.usuario, true));
        if (es) m.bindTooltip('<b>' + esc(x.usuario) + '</b><br>' + esc(x.ciudad || '') + ' · ' + (x.online ? 'En línea' : haceU(x.ms)), { permanent: true, direction: 'top', offset: [0, -14], className: 'ub-etq' });
      });
    }
    const centrar = z => { const x = U.find(u => u.usuario === sel); if (mapa && x && conC(x)) mapa.flyTo([x.lat, x.lon], z || 12, { duration: .8 }); };
    const verTodos = () => { if (!mapa) return; const pts = U.filter(conC).map(x => [x.lat, x.lon]).concat(lugares.map(l => [l.lat, l.lon])); if (pts.length) try { mapa.fitBounds(pts, { padding: [50, 50], maxZoom: 11 }); } catch (_) { } };
    const elegir = (n, volar) => { sel = n; panel(); marcas(); if (volar) centrar(12); };
    const capaBase = () => {
      if (!mapa) return; if (base) mapa.removeLayer(base);
      base = sat ? window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: 'Imágenes © Esri' })
        : window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
      base.addTo(mapa); base.bringToBack();
    };
    // estadísticas
    const maxC = Math.max(1, ...C.map(x => x.visitas));
    q('#ubCiu').innerHTML = C.slice(0, 8).map(x => `<div class="ub-ci"><div><b>${esc(x.ciudad)}</b>${x.provincia ? ' <small>· ' + esc(x.provincia) + '</small>' : ''}<span>${x.visitas} ${x.visitas === 1 ? 'uso' : 'usos'}</span></div><div class="ub-bar"><i style="width:${Math.max(4, Math.round(x.visitas / maxC * 100))}%"></i></div><small>${x.usuarios.map(esc).join(', ')} · último: ${fU(x.ultima)}</small></div>`).join('') || '<p class="sub">Sin datos.</p>';
    const d14 = []; for (let i = 13; i >= 0; i--) { const d = new Date(ahora - i * 864e5); d14.push({ k: d.getFullYear() + '-' + SS.pad(d.getMonth() + 1) + '-' + SS.pad(d.getDate()), n: 0, d: d.getDate() }); }
    P.forEach(z => { const o = d14.find(d => d.k === String(z.t || '').split(' ')[0]); if (o) o.n++; });
    const mx = Math.max(1, ...d14.map(d => d.n));
    q('#ubAct').innerHTML = '<div class="ub-col">' + d14.map(d => `<div data-tip="${esc('<b>' + fU(d.k) + '</b><div>' + d.n + ' registros</div>')}"><i style="height:${d.n ? Math.max(8, Math.round(d.n / mx * 100)) : 3}%" class="${d.n ? '' : 'z'}"></i><span>${d.d}</span></div>`).join('') + '</div>';
    const dv = {}; U.forEach(u => { const k = String(u.dispositivo || 'Sin dato').split(' ')[0] || 'Sin dato'; dv[k] = (dv[k] || 0) + 1; });
    q('#ubDis').innerHTML = Object.keys(dv).sort((a, b) => dv[b] - dv[a]).map(k => `<div class="fila"><span>${esc(k)}</span><b class="num">${dv[k]}</b></div>`).join('');
    // eventos
    cont.addEventListener('click', e => {
      const t = e.target; let b;
      if ((b = t.closest('[data-uu]'))) return elegir(b.dataset.uu, true);
      if ((b = t.closest('[data-n]'))) { const i = U.findIndex(u => u.usuario === sel); return elegir(U[(i + Number(b.dataset.n) + U.length) % U.length].usuario, true); }
      if ((b = t.closest('[data-ir]'))) { const [la, lo] = b.dataset.ir.split(',').map(Number); if (mapa) mapa.flyTo([la, lo], 14, { duration: .8 }); return; }
      if (t.closest('[data-cen]')) return centrar(14);
      if (t.closest('[data-todos]')) return verTodos();
      if ((b = t.closest('[data-cap]'))) { sat = b.dataset.cap === 's'; cont.querySelectorAll('[data-cap]').forEach(z => z.classList.toggle('on', z === b)); return capaBase(); }
      if ((b = t.closest('[data-rs]'))) { q('#ubRes').hidden = true; q('#ubBus').value = ''; return elegir(b.dataset.rs, true); }
    });
    const bus = q('#ubBus'), res = q('#ubRes');
    bus.addEventListener('input', () => {
      const t = bus.value.trim().toLowerCase(); if (!t) { res.hidden = true; return; }
      const f = U.filter(u => (u.usuario + ' ' + (u.ciudad || '') + ' ' + (u.provincia || '') + ' ' + ((info[u.usuario] || {}).nombre || '')).toLowerCase().includes(t)).slice(0, 6);
      res.innerHTML = f.length ? f.map(u => `<button data-rs="${esc(u.usuario)}"><b>${esc(u.usuario)}</b><span>${esc(u.ciudad || '')}</span></button>`).join('') : '<p>Sin resultados</p>'; res.hidden = false;
    });
    bus.addEventListener('keydown', e => { if (e.key === 'Enter') { const x = res.querySelector('[data-rs]'); if (x) x.click(); } });
    panel();
    const el = q('#ubMapa');
    if (!await cargarLeaflet() || !el.isConnected) { if (el.isConnected) el.innerHTML = '<p class="vacio">No se pudo cargar el mapa. Revisá tu conexión.</p>'; return; }
    mapa = window.L.map(el, { zoomControl: true, worldCopyJump: true }).setView([-38.9, -68.6], 6);
    capaBase(); marcas(); verTodos();
    [60, 400, 900].forEach(t => setTimeout(() => { try { mapa.invalidateSize(); } catch (_) { } }, t));
  };
  function distKm(a, b, c, d) { const r = x => x * Math.PI / 180, R = 6371, dl = r(c - a), dn = r(d - b); const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }

  // ================= COMPARAR USUARIOS (como Finance: uso de la app; y además horas y sueldos) =================
  const fDur = m => { m = Math.round(m); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); };
  const fEje = n => SS.fmtN(n, n > 0 && n < 10 && n % 1 ? 1 : 0);
  const franja = h => h < 0 ? '—' : SS.pad(h) + '–' + SS.pad((h + 1) % 24) + ' h';
  function analizarUso(segs, dias, ahora) {
    const hoy0 = new Date(ahora); hoy0.setHours(0, 0, 0, 0);
    const desde = hoy0.getTime() - (dias - 1) * 864e5, anual = dias > 90;
    const nB = anual ? 12 : dias, serie = new Array(nB).fill(0), porHora = new Array(24).fill(0), activos = new Set();
    let total = 0, ses = 0, mayor = 0;
    const idx = t => { if (!anual) return Math.floor((t - desde) / 864e5); const d = new Date(t), h = new Date(ahora); return 11 - ((h.getFullYear() - d.getFullYear()) * 12 + h.getMonth() - d.getMonth()); };
    segs.forEach(s => {
      const a = Math.max(s[0], desde), b = s[1] + 60000; if (b <= a) return;
      const min = (b - a) / 60000; total += min; ses++; mayor = Math.max(mayor, min);
      for (let t = a; t < b; t += 60000) { const d = new Date(t); porHora[d.getHours()]++; const i = idx(t); if (i >= 0 && i < nB) serie[i]++; activos.add(d.toDateString()); }
    });
    const pico = porHora.some(x => x) ? porHora.indexOf(Math.max(...porHora)) : -1;
    return { total, ses, mayor, serie, porHora, activos: activos.size, prom: total / dias, pico };
  }
  SS.pantallas['admin-comparar'] = async () => {
    const modo = SS.estado.cmpUModo || 'uso', dias = SS.estado.cmpUDias || 30, mes = SS.estado.mesCmp || SS.masMeses(SS.mesISO(), -1);
    const v = SS.pintar('admin-comparar', 'Usuarios', 'Administración de cuentas',
      cabSub('Comparar usuarios', modo === 'uso' ? 'Tiempo de uso y horarios entre los usuarios que elijas' : 'Horas y sueldo de cada uno · ' + nombreMes(mes)) + `<div class="ub-top"><div class="segs ub-seg"><button data-m="uso" class="${modo === 'uso' ? 'on' : ''}">Uso de la app</button><button data-m="sueldo" class="${modo === 'sueldo' ? 'on' : ''}">Horas y sueldos</button></div><span class="esp"></span>
        ${modo === 'uso' ? `<div class="chips">${[7, 30, 90, 365].map(d => `<button class="chip${d === dias ? ' on' : ''}" data-d="${d}">${d === 365 ? '1 año' : d + ' días'}</button>`).join('')}</div>` : SS.mesbarHTML(mes)}</div><div id="cc"><div class="esqueleto"></div></div>`);
    if (modo === 'sueldo') SS.conectarMesbar(v, () => mes, m => { SS.estado.mesCmp = m; SS.ir(); });
    v.addEventListener('click', e => {
      const b = e.target.closest('[data-m],[data-d]'); if (!b || !v.querySelector('.ub-top').contains(b)) return;
      if (b.dataset.m) SS.estado.cmpUModo = b.dataset.m; else SS.estado.cmpUDias = Number(b.dataset.d); SS.ir();
    });
    let Lu, uso, R;
    try { [Lu, uso, R] = await Promise.all([SS.api('adminListar'), modo === 'uso' ? SS.api('adminUso', [], dias) : null, modo === 'sueldo' ? SS.api('adminComparar', mes, mes) : null]); } catch (e) { SS.toast(e.message, true); return; }
    const cont = document.getElementById('cc'); if (!cont) return;
    const lista = Lu.usuarios.filter(u => u.estado !== 'pendiente');
    const col = n => COL_U[Math.max(0, lista.findIndex(u => u.usuario === n)) % COL_U.length];
    if (!SS.estado.cmpSel) SS.estado.cmpSel = lista.slice(0, 3).map(u => u.usuario);
    const pintar = () => {
      const selN = SS.estado.cmpSel.filter(n => lista.some(u => u.usuario === n));
      const chips = lista.map(u => { const on = selN.indexOf(u.usuario) >= 0, c = col(u.usuario); return `<button class="cu-chip${on ? ' on' : ''}" data-cu="${esc(u.usuario)}" style="--c:${c}"><i>${on ? SS.ic.check : ''}</i>${SS.avatar(u.imagen, 22)}${esc(u.usuario)}<small>${esc(u.categoria || '')}</small></button>`; }).join('');
      const ley = selN.map(n => `<span class="cu-ley"><i style="background:${col(n)}"></i>${esc(n)}</span>`).join('');
      const elegir = `<section class="c g12"><div class="tit"><h3>Elegí los usuarios a comparar</h3><small class="sub">hasta 6</small></div><div class="cu-chips">${chips}</div></section>`;
      const metrica = (t, filas) => { const mx = Math.max(1, ...filas.map(f => f.n || 0)); return `<section class="c g4"><div class="tit"><h3>${t}</h3></div>${filas.map(f => `<div class="cu-m"><div><span style="color:${col(f.u)}">${esc(f.u)}</span><b class="num">${f.txt}</b></div>${f.n != null ? `<div class="ub-bar"><i style="width:${Math.max(2, Math.round((f.n || 0) / mx * 100))}%;background:${col(f.u)}"></i></div>` : ''}</div>`).join('')}</section>`; };
      if (!selN.length) { cont.innerHTML = `<div class="grilla">${elegir}</div>`; return; }
      if (modo === 'uso') {
        const ahora = Date.now(), D = selN.map(n => ({ u: n, R: analizarUso(uso[n] || [], dias, ahora) })), anual = dias > 90;
        const etq = [], nom = [];
        if (anual) for (let i = 11; i >= 0; i--) { const m = SS.masMeses(SS.mesISO(), -i); etq.push(MES_C[Number(m.slice(5)) - 1].charAt(0).toUpperCase()); nom.push(nombreMes(m)); }
        else for (let i = dias - 1; i >= 0; i--) { const d = new Date(ahora - i * 864e5); etq.push(dias <= 7 || d.getDate() % (dias <= 30 ? 5 : 15) === 1 || i === 0 ? String(d.getDate()) : ''); nom.push(SS.fechaCorta ? SS.fechaCorta(d.getFullYear() + '-' + SS.pad(d.getMonth() + 1) + '-' + SS.pad(d.getDate())) : d.toDateString()); }
        const g1 = SS.lineas(etq, D.map(d => ({ n: d.u, c: col(d.u), v: d.R.serie })), { ancho: 760, alto: 260, titulo: 'Minutos de uso', nombres: nom, fmt: fEje, fmtTip: fDur });
        const g2 = SS.lineas([...Array(24).keys()].map(h => h % 3 ? '' : SS.pad(h)), D.map(d => ({ n: d.u, c: col(d.u), v: d.R.porHora })), { ancho: 540, alto: 260, titulo: 'Horarios de uso', nombres: [...Array(24).keys()].map(franja), fmt: fEje, fmtTip: fDur });
        cont.innerHTML = `<div class="grilla">${elegir}
          <section class="c g7"><div class="tit"><h3>${anual ? 'Minutos por mes' : 'Minutos por día'}</h3></div><div class="cu-leys">${ley}</div>${g1}</section>
          <section class="c g5"><div class="tit"><h3>Horarios de uso</h3><small class="sub">a qué hora entra cada uno</small></div><div class="cu-leys">${ley}</div>${g2}</section>
          ${metrica('Tiempo total', D.map(d => ({ u: d.u, n: d.R.total, txt: fDur(d.R.total) })))}
          ${metrica('Promedio por día', D.map(d => ({ u: d.u, n: d.R.prom, txt: fDur(d.R.prom) })))}
          ${metrica('Días activos', D.map(d => ({ u: d.u, n: d.R.activos, txt: d.R.activos + ' de ' + dias })))}
          ${metrica('Sesiones', D.map(d => ({ u: d.u, n: d.R.ses, txt: String(d.R.ses) })))}
          ${metrica('Sesión más larga', D.map(d => ({ u: d.u, n: d.R.mayor, txt: fDur(d.R.mayor) })))}
          ${metrica('Franja más activa', D.map(d => ({ u: d.u, txt: franja(d.R.pico) })))}</div>`;
      } else {
        const F = {}; (R.filas || []).forEach(f => { F[f.usuario] = f; });
        const D = selN.map(n => ({ u: n, f: F[n] }));
        const m = (t, k, fmt) => metrica(t, D.map(d => ({ u: d.u, n: d.f ? d.f[k] : null, txt: d.f ? fmt(d.f[k]) : 'Sin recibo' })));
        const todas = (R.filas || []).slice().sort((a, b) => b.horas - a.horas);
        cont.innerHTML = `<div class="grilla">${elegir}
          ${m('Horas trabajadas', 'horas', x => SS.fmtN(x, 0) + ' h')}${m('Extras al 50%', 'e50', x => SS.fmtN(x, 0) + ' h')}${m('Extras al 100%', 'e100', x => SS.fmtN(x, 0) + ' h')}
          ${m('Horas nocturnas', 'nocturnas', x => SS.fmtN(x, 0) + ' h')}${m('Bruto del recibo', 'brutoRecibo', fmtPesos)}${metrica('Diferencia recibo vs app', D.map(d => ({ u: d.u, txt: d.f ? `<span class="${d.f.diferencia < -1 ? 'neg' : 'pos'}">${fmtPesos(d.f.diferencia)}</span>` : 'Sin recibo' })))}
          <section class="c g12"><div class="tit"><h3>Todos los que guardaron su recibo</h3><small class="sub">Solo lo ve el administrador</small></div>
          ${todas.length ? `<div class="scrollx"><table class="tabla"><thead><tr><th>Usuario</th><th>Cat.</th><th class="d">Horas</th><th class="d">50%</th><th class="d">100%</th><th class="d">Noct.</th><th class="d">Bruto app</th><th class="d">Bruto recibo</th><th class="d">Dif.</th></tr></thead><tbody>
            ${todas.map(f => `<tr><td>${esc(f.usuario)}</td><td>${esc(f.categoria)}</td><td class="d">${SS.fmtN(f.horas, 0)}</td><td class="d">${SS.fmtN(f.e50, 0)}</td><td class="d">${SS.fmtN(f.e100, 0)}</td><td class="d">${SS.fmtN(f.nocturnas, 0)}</td><td class="d">${fmtPesos(f.brutoApp)}</td><td class="d">${fmtPesos(f.brutoRecibo)}</td><td class="d ${f.diferencia < -1 ? 'neg' : 'pos'}">${fmtPesos(f.diferencia)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vacio">Nadie guardó recibo de este mes todavía.</p>'}</section></div>`;
      }
    };
    pintar();
    cont.addEventListener('click', e => {
      const b = e.target.closest('[data-cu]'); if (!b) return;
      const s = SS.estado.cmpSel, n = b.dataset.cu, i = s.indexOf(n);
      if (i >= 0) { if (s.length > 1) s.splice(i, 1); } else if (s.length < 6) s.push(n); else SS.toast('Podés comparar hasta 6 usuarios', true);
      pintar();
    });
  };

  // ================= ENVIAR NOTIFICACIÓN =================
  // Enviar notificación ahora está dentro de Notificaciones (como Finance)
  SS.pantallas['admin-avisos'] = () => { SS.estado.avPanel = 'enviar'; location.hash = 'avisos'; };
})();
