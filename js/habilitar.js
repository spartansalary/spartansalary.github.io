/* Habilitar la categoría y las tablas de la empresa: el usuario manda un recibo y el administrador lo verifica. */
(function () {
  'use strict';
  const SS = window.SS, { esc } = SS, nMes = p => SS.nombreMes(p), fCorta = f => f.split('-').reverse().join('/');
  const CATS = ['IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const PESO_MAX = 6e6;

  /** Lee el PDF en el equipo y arma el pedido: lo que dice el recibo más el archivo. Tira un error claro si no es un recibo mensual. */
  SS.leerReciboPedido = async archivo => {
    if (!archivo || !(/pdf/i.test(archivo.type) || /\.pdf$/i.test(archivo.name || ''))) throw new Error('Elegí el recibo en PDF, no una foto');
    if (archivo.size > PESO_MAX) throw new Error('El PDF es muy grande (máximo 6 MB)');
    let r;
    try { r = SS.reciboInterpretar(await SS.reciboLineas(archivo)); } catch (e) { throw new Error(/conexi/i.test(e.message) ? e.message : 'No pude leer ese PDF. Probá con el que te manda la empresa, sin escanear.'); }
    if (!r.periodo || !r.categoria || !r.montos.basico) throw new Error('No encontré la categoría, el mes o el básico en ese PDF. Probá con un recibo mensual, sin escanear.');
    if (r.empresa && !SS.empresaDe(r.empresa)) throw new Error('Ese recibo es de ' + r.empresa + '. Por ahora la app es para ' + SS.empresasTxt().replace(' o ', ' y ') + '. Avisale al administrador para sumarla.');
    const pdf = await new Promise((ok, ko) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1] || ''); f.onerror = () => ko(new Error('No se pudo abrir el archivo')); f.readAsDataURL(archivo); });
    return { empresa: r.empresa ? SS.empresaNom(r.empresa) : '', categoria: r.categoria, periodo: r.periodo, basico: r.montos.basico, ingreso: r.ingreso || '', pdf };
  };
  /** ¿Es la misma empresa? Sin acentos, puntos ni S.A.; vale si una empieza como la otra ("Ejemplo" y "Ejemplo Servicios S.A."). */
  SS.mismaEmpresa = (a, b) => {
    const x = SS.empresaDe(a), y = SS.empresaDe(b); if (x || y) return x === y;
    const n = s => String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f.]/g, '').replace(/[^A-Z0-9]+/g, ' ').replace(/\b(SA|SAU|SRL|SAS)\b/g, '').replace(/\s+/g, ' ').trim();
    a = n(a); b = n(b); if (a.length < 3 || b.length < 3) return false;
    return a === b || (a + ' ').startsWith(b + ' ') || (b + ' ').startsWith(a + ' ');
  };
  const sinCategorias = () => { const s = SS.sesion || {}; return !SS.esAdmin() && Array.isArray(s.categoriasVistas) && !s.categoriasVistas.length; };
  SS.categoriaBloqueada = () => { const s = SS.sesion || {}; return !SS.esAdmin() && Array.isArray(s.categoriasVistas) && !s.categoriasVistas.includes(s.categoria); };
  const viejo = e => /no permitida|no existe la|desconocida/i.test(e.message) ? new Error('Todavía no está disponible. Avisale al administrador.') : e;

  // ---------- mandar el recibo ----------
  SS.pedirTablas = async alEnviar => {
    const s = SS.sesion || {}; let ped = null;
    const { h, cerrar } = SS.hoja(`<h2>Pedir mi tabla al administrador</h2>
      <p class="sub" style="margin-top:-6px">Mandá un recibo mensual en PDF. Con eso se verifica tu categoría y tu empresa, y te habilitan los básicos y las tablas de bonos ya cargadas.</p>
      <label class="hb-pdf"><i>${SS.ic.subir}</i><span><b>Elegir recibo en PDF</b><small>El más nuevo que tengas</small></span><input type="file" accept="application/pdf" class="sr" data-pdf></label>
      <div class="hb-leido"></div>
      <div class="campo"><span>Empresa</span>${SS.campoEmpresa('empresa', s.empresa)}</div>
      <p class="sub hb-priv">El PDF queda guardado en el Drive privado del administrador. Solo lo ve esa persona.</p>
      <p class="err" role="alert"></p>
      <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok disabled>Enviar pedido</button></div>`);
    const q = x => h.querySelector(x), err = q('.err'), ok = q('[data-ok]'), fija = SS.empresaFija();
    if (fija) SS.ponerEmpresa(q('.emp-ops'), SS.empresaNom(s.empresa), true);
    q('[data-pdf]').onchange = async e => {
      const f = e.target.files[0]; if (!f) return; e.target.value = '';
      const caja = q('.hb-pdf'), t = caja.querySelector('b'), sub = caja.querySelector('small'); err.textContent = ''; ped = null; ok.disabled = true; q('.hb-leido').innerHTML = '';
      caja.classList.remove('listo'); t.textContent = 'Leyendo…'; sub.textContent = f.name;
      try {
        const l = await SS.leerReciboPedido(f); if (!h.isConnected) return;
        if (fija && l.empresa && !SS.mismaEmpresa(l.empresa, s.empresa)) throw new Error('Ese recibo es de ' + l.empresa + ' y tu cuenta es de ' + SS.empresaNom(s.empresa) + '. Si cambiaste de empresa, avisale al administrador.');
        ped = l; ok.disabled = false; caja.classList.add('listo'); t.textContent = 'Recibo listo · tocá para cambiarlo';
        if (l.empresa) SS.ponerEmpresa(q('.emp-ops'), l.empresa, true);
        q('.hb-leido').innerHTML = SS.pedidoDatos([['Categoría', l.categoria], ['Mes', nMes(l.periodo)], ['Básico', SS.fmtPesos(l.basico)], l.ingreso ? ['Ingreso', fCorta(l.ingreso)] : null]);
      } catch (x) { t.textContent = 'Elegir recibo en PDF'; sub.textContent = 'El más nuevo que tengas'; err.textContent = x.message; SS.snd('error'); }
    };
    ok.onclick = ev => {
      const empresa = q('[name=empresa]').value.trim(); err.textContent = '';
      if (!ped) return; if (!empresa) { err.textContent = 'Elegí tu empresa: ' + SS.empresasTxt(); return; }
      return SS.conBoton(ev.currentTarget, async () => {
        try { SS.estado.pedido = await SS.api('pedirHabilitacion', Object.assign({}, ped, { empresa })); } catch (x) { err.textContent = viejo(x).message; SS.snd('error'); return; }
        SS.sesion.empresa = empresa; cerrar(); SS.snd('guardar'); SS.toast('Pedido enviado. Te avisamos cuando lo revisen.'); if (alEnviar) alEnviar(); else SS.ir();
      });
    };
  };
  SS.pedidoDatos = filas => `<div class="hb-datos">${filas.filter(Boolean).map(([k, v, c]) => `<div><span>${esc(k)}</span><b${c ? ` class="${c}"` : ''}>${esc(v)}</b></div>`).join('')}</div>`;

  /** Estado del último pedido (se pide una vez por entrada). null = nunca pidió o el servidor todavía no lo tiene. */
  SS.miPedido = async otra => {
    if (SS.esAdmin()) return null;
    if (SS.estado.pedido === undefined || otra) try { SS.estado.pedido = await SS.api('miPedido'); } catch (_) { return null; }
    return SS.estado.pedido;
  };
  /** Texto corto para el botón y la tarjeta. */
  SS.pedidoTxt = p => !p ? '' : p.estado === 'pendiente' ? `⏳ Pedido enviado por la categoría ${esc(p.categoria)}. El administrador lo está revisando.` : p.estado === 'rechazado' ? `El último pedido no se aprobó${p.nota ? ': ' + esc(p.nota) : ''}. Podés mandar otro recibo.` : '';

  // ---------- al entrar por primera vez ----------
  const clave = () => 'ss-empezar-' + ((SS.sesion || {}).usuario || '');
  SS.preguntarComoEmpezar = async () => {
    if (!sinCategorias() || document.querySelector('.hoja')) return;
    try { if (localStorage.getItem(clave())) return; } catch (_) { }
    const p = await SS.miPedido(true);
    if ((p && p.estado === 'pendiente') || !sinCategorias() || document.querySelector('.hoja')) return;
    const listo = () => { try { localStorage.setItem(clave(), '1'); } catch (_) { } };
    const { h, cerrar } = SS.hoja(`<h2>¿Cómo querés empezar?</h2><p class="sub" style="margin-top:-6px">Falta habilitar los básicos y valores de tu categoría.</p>
      <div class="hb-ops">
        <button type="button" data-ir="admin"><i>⚡</i><span><b>Que me habilite el administrador</b><small>Mandás un recibo en PDF y te deja la categoría y las tablas de bonos de tu empresa listas.</small></span><em>Lo más rápido</em></button>
        <button type="button" data-ir="solo"><i>📄</i><span><b>Completar con mis recibos</b><small>Subís tus recibos y la app habilita tu categoría si el básico coincide con la escala. Los bonos los cargás vos.</small></span></button></div>
      <div class="acciones"><button class="btn sec ancho" data-luego>Más tarde</button></div>
      <p class="sub" style="text-align:center;font-size:12px;margin:10px 0 0">Lo podés pedir cuando quieras desde Mi perfil.</p>`);
    h.addEventListener('click', e => {
      const b = e.target.closest('[data-ir],[data-luego]'); if (!b) return;
      listo(); cerrar();
      if (b.dataset.ir === 'admin') SS.pedirTablas(); else if (b.dataset.ir === 'solo') location.hash = 'recibo';
    });
  };

  // ---------- empresa ----------
  SS.editarEmpresa = () => {
    if (SS.empresaFija()) return;
    const { h, cerrar } = SS.hoja(`<h2>Tu empresa</h2><p class="sub" style="margin-top:-6px">Elegí en cuál trabajás.</p>${SS.campoEmpresa('empresa', (SS.sesion || {}).empresa)}
      <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
    h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
      const em = h.querySelector('[name=empresa]').value; if (!em) throw new Error('Elegí tu empresa: ' + SS.empresasTxt());
      let r; try { r = await SS.api('miEmpresa', em); } catch (x) { throw viejo(x); }
      SS.sesion.empresa = r.empresa; cerrar(); SS.toast('Guardado'); SS.ir();
    });
  };
  /** Al subir un recibo, si todavía no hay empresa cargada se completa sola. */
  SS.completarEmpresa = r => {
    const s = SS.sesion; if (!s || !r || s.empresa !== '' || !SS.empresaDe(r.empresa)) return;
    SS.api('miEmpresa', SS.empresaNom(r.empresa)).then(x => { s.empresa = x.empresa; }).catch(() => { });
  };

  // ---------- el administrador revisa ----------
  /** p = pedido, u = usuario, yo = mi usuario (con mi empresa y categoría). */
  SS.revisarPedido = (p, u, yo, recargar) => {
    const c = p.control || {}, sug = c.estado === 'otra' ? c.categoria : p.categoria, emp = SS.mismaEmpresa(p.empresa, yo.empresa), pe = u.estado === 'pendiente';
    const bas = { coincide: ['Coincide con la categoría ' + p.categoria, 've'], otra: ['Es el básico de la categoría ' + c.categoria + ', no de la ' + p.categoria, 'ro'], no: ['No coincide con ninguna categoría de ese mes', 'ro'], sin: ['No hay escala cargada para comparar', 'am'], nada: ['No se pudo leer', 'am'] }[c.estado] || ['—', ''];
    const tabla = cat => emp && cat === yo.categoria;
    const { h, cerrar } = SS.hoja(`<h2>Pedido de ${esc(u.nombre || u.usuario)}</h2>
      <div class="hb-res ${bas[1]}"><i>${bas[1] === 've' ? '✓' : '!'}</i><span><b>${esc(bas[0])}</b><small>Básico del recibo ${SS.fmtPesos(p.basico)}${c.esperado ? ' · escala ' + esc(p.categoria) + ' ' + SS.fmtPesos(c.esperado) : ''}</small></span></div>
      ${SS.pedidoDatos([['Empresa', SS.empresaNom(p.empresa) || '—'], ['¿Es tu empresa?', !yo.empresa ? 'Cargá la tuya en Mi perfil' : emp ? 'Sí' : 'No coincide', emp ? 've' : 'am'], ['Categoría del recibo', p.categoria], ['Mes', p.periodo ? nMes(p.periodo) : '—'], p.ingreso ? ['Ingreso', fCorta(p.ingreso)] : null])}
      <a class="btn sec ancho" href="${esc(/^https:\/\//.test(p.pdf) ? p.pdf : '#')}" target="_blank" rel="noopener">Ver el recibo en Drive ↗</a>
      <label class="campo" style="margin-top:14px"><span>Categoría que le habilitás</span><select class="in" name="cat">${CATS.map(x => `<option${x === sug ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
      <label class="hb-chk"><input type="checkbox" name="tablas"${tabla(sug) ? ' checked' : ''}><span><b>Darle también mis tablas de bonos</b><small>Copia tus tablas, horarios y forma de pago. No copia tus horas, tus recibos ni lo que cobraste.</small></span></label>
      <p class="sub hb-av" style="font-size:12.5px"></p>
      <div class="acciones"><button class="btn peligro" data-no>Rechazar</button><button class="btn" data-ok>${pe ? 'Aprobar cuenta y habilitar' : 'Aprobar y habilitar'}</button></div>`);
    const q = x => h.querySelector(x), nota = () => { q('.hb-av').textContent = !yo.empresa ? 'Cargá tu empresa en Mi perfil y la próxima vez la app compara sola.' : !emp ? 'La empresa no es la misma que la tuya: tus tablas pueden no servirle.' : yo.categoria && q('[name=cat]').value !== yo.categoria ? 'Tus tablas son de la categoría ' + yo.categoria + ': fijate si a la ' + q('[name=cat]').value + ' le pagan lo mismo.' : ''; };
    nota(); q('[name=cat]').onchange = () => { q('[name=tablas]').checked = tabla(q('[name=cat]').value); nota(); };
    q('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
      const r = await SS.api('adminResolverPedido', p.id, true, { categoria: q('[name=cat]').value, tablas: q('[name=tablas]').checked });
      cerrar(); SS.toast('Listo: categoría ' + r.categoria + ' habilitada' + (r.bonos ? ' y ' + r.bonos + (r.bonos === 1 ? ' tabla copiada' : ' tablas copiadas') : '')); await recargar();
    });
    q('[data-no]').onclick = async () => {
      if (pe) {
        if (!await SS.confirmar('Rechazar solicitud', 'Se borra la solicitud de @' + u.usuario + '. El PDF queda en tu Drive.', 'Rechazar', true)) return;
        try { await SS.api('adminResolverRegistro', u.usuario, false); cerrar(); await recargar(); } catch (x) { SS.toast(x.message, true); } return;
      }
      const m = SS.hoja(`<h2>Rechazar pedido</h2><label class="campo"><span>Motivo (le llega en el aviso)</span><textarea class="in" name="nota" maxlength="200" rows="3" placeholder="Ej.: el recibo es muy viejo, mandá el último"></textarea></label>
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn peligro" data-ok>Rechazar</button></div>`);
      m.h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => { await SS.api('adminResolverPedido', p.id, false, { nota: m.h.querySelector('[name=nota]').value }); m.cerrar(); cerrar(); SS.toast('Pedido rechazado'); await recargar(); });
    };
  };
})();
