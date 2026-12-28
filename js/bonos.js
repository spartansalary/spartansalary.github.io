/* Spartan Salary · bonos según tus recibos: con la tabla de cada bono (Mi perfil → Mis bonos) deduce de qué tramo y cuántas unidades
   salió lo que pagó cada recibo, y completa los bonos de esos meses.
   Las tablas pueden llegar en un enlace privado: #bonos?d=<base64url de [misBonos]>. Lo que va después de # no llega a ningún servidor. */
(function () {
  const { esc, nombreMes, fmtPesos } = SS;
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const esMontaje = t => /MONTAJE/.test(norm(t));
  const r2 = n => Math.round(n * 100) / 100;

  /** Renglones de bonos de un recibo guardado (sin la paz social, que es fija). */
  SS.bonosDelRecibo = d => ((d && d.conceptos) || []).filter(c => c.g !== 'desc' && c.g !== 'tot' && c.monto > 0 && /\bBONO\b/.test(norm(c.nombre)) && !/PAZ\s*SOCIAL/.test(norm(c.nombre)));

  /** Tramos y valores que explican un importe. Con la cantidad del recibo, tiene que dar cantidad × valor. Sin la cantidad,
      importe ÷ valor tiene que dar un número con un solo decimal (o entero, si el bono es de valor fijo). */
  SS.deducirBono = (c, defs) => {
    const out = [];
    defs.filter(b => esMontaje(b.nombre) === esMontaje(c.nombre)).forEach(b => {
      const tabla = b.tramos && b.tramos.length;
      (tabla ? b.tramos : [{ valor: b.valor }]).forEach(t => {
        if (!(t.valor > 0)) return;
        const paso = tabla ? 10 : 1, n = Math.round(c.monto / t.valor * paso) / paso;
        // en un bono fijo la cantidad del recibo puede venir en 1 aunque se pague medio o doble: manda el importe
        const cant = tabla && c.cantidad > 0 ? c.cantidad : n, dif = Math.abs(c.monto - cant * t.valor);
        // el promedio por día no puede ser mayor que el total del mes: 6 h no entran en el tramo de 20
        if (cant > 0 && !(tabla && cant < t.desde) && dif <= (tabla && c.cantidad > 0 ? 2 : 0.6)) out.push({ def: b, tramo: tabla ? t : null, cantidad: cant, dif });
      });
    });
    return out.sort((a, b) => a.dif - b.dif);
  };

  /** Las tablas que vienen en el enlace. */
  function leerEnlace(cod) {
    if (!cod) return [];
    const ls = JSON.parse(decodeURIComponent(escape(atob(cod.replace(/-/g, '+').replace(/_/g, '/')))));
    if (!Array.isArray(ls) || !ls.every(b => b && b.id && b.nombre)) throw new Error('formato');
    return ls;
  }
  const rango = t => t ? SS.fmtN(t.desde) + (t.hasta === '' || t.hasta == null ? ' o más' : ' a ' + SS.fmtN(t.hasta)) : '';
  const texto = o => `<b>${esc(o.def.nombre)}</b> · ${SS.fmtN(o.cantidad)} ${esc(o.def.unidad || 'unidades')} × ${fmtPesos(o.tramo ? o.tramo.valor : o.def.valor)}${o.tramo ? ` <small>(tramo de ${rango(o.tramo)})</small>` : ''}`;

  SS.pantallas.bonos = async p => {
    let nuevas;
    try { nuevas = leerEnlace(p.d); } catch (_) { SS.toast('El enlace de los bonos no es válido', true); location.hash = 'perfil'; return; }
    const v = SS.pintar('bonos', 'Bonos según tus recibos', 'De qué salió cada bono que cobraste', '<div id="bnc"><div class="esqueleto" style="height:340px"></div></div>');
    let recs = [];
    try { recs = await SS.api('recibos'); } catch (e) { SS.toast(e.message, true); }
    const cont = v.querySelector('#bnc'); if (!cont) return;
    const perfil = SS.D().perfil || {}, mios = perfil.misBonos || [];
    const agregar = nuevas.filter(n => !mios.some(b => b.id === n.id));
    const defs = mios.concat(agregar);
    const nombreDe = b => (defs.find(x => 'u:' + x.id === b.tipo) || { nombre: b.tipo }).nombre;
    const valorDe = b => { const def = defs.find(x => 'u:' + x.id === b.tipo); return def ? r2(b.cantidad * SSMotor.valorBono(def, b.promedio !== '' && b.promedio != null ? Number(b.promedio) : b.cantidad)) : 0; };
    const filas = [];
    recs.filter(r => !SS.esSAC(r.periodo)).sort((a, b) => a.periodo.localeCompare(b.periodo)).forEach(r => {
      SS.bonosDelRecibo(r.datos).forEach(c => {
        const ops = SS.deducirBono(c, defs);
        const tipo = esMontaje(c.nombre), deEse = (perfil.bonos || []).filter(b => b.mes === r.periodo && esMontaje(nombreDe(b)) === tipo);
        const ya = deEse.length > 0 && Math.abs(deEse.reduce((t, b) => t + valorDe(b), 0) - c.monto) <= Math.max(2, c.monto * 0.001);
        filas.push({ mes: r.periodo, c, tipo, ops, ya });
      });
    });
    const f$ = filas.filter(f => f.ops.length && !f.ya), sin = filas.filter(f => !f.ops.length && !f.ya);
    const volver = '<a class="btn sec" href="#perfil">Volver a mi perfil</a>';
    if (!filas.length || !defs.length) {
      cont.innerHTML = `<section class="c"><h3>${defs.length ? 'No hay bonos en tus recibos' : 'Primero cargá la tabla de tu bono'}</h3><p class="sub">${defs.length ? 'Ningún recibo cargado trae un renglón de bono.' : 'En Mi perfil → Mis bonos cargá cuánto pagan por cada tramo. Con eso la app deduce lo que te pagaron cada mes.'}</p>${volver}</section>`;
      return;
    }
    cont.innerHTML = `<section class="c">
      <p class="sub" style="margin-top:0">Con ${defs.length === 1 ? 'tu tabla' : 'tus ' + defs.length + ' tablas'} se deduce de qué salió cada bono: <b>${f$.length}</b> para completar${sin.length ? `, <b>${sin.length}</b> sin explicar` : ''}. Al guardar, el bono se suma a las horas de ese mes.</p>
      <div class="pl-lista">${filas.map((f, i) => `<label class="pl-fila${!f.ops.length && !f.ya ? ' pl-dudoso' : ''}"><input type="checkbox" data-i="${i}"${f.ya || !f.ops.length ? ' disabled' : ''}${f.ya || f.ops.length === 1 ? ' checked' : ''} aria-label="Completar el bono de ${esc(nombreMes(f.mes))}">
        <div style="min-width:0;flex:1"><b>Horas de ${esc(nombreMes(f.mes).toLowerCase())}</b>${f.ya ? ' <span class="pl-aviso" style="color:var(--acc)">Ya está cargado</span>' : f.ops.length > 1 ? ' <span class="pl-aviso">Hay más de una opción: elegí cuál</span>' : ''}
        <div class="pl-cmp"><span class="k">Recibo</span><div>${esc(f.c.nombre)}${f.c.cantidad ? ' · ' + SS.fmtN(f.c.cantidad) : ''} · <b class="num">${fmtPesos(f.c.monto, true)}</b></div></div>
        <div class="pl-cmp"><span class="k">Sale de</span><div>${!f.ops.length ? 'Ningún valor de tus tablas da ese importe' + (f.c.cantidad ? ` (pagaron ${fmtPesos(f.c.monto / f.c.cantidad, true)} por unidad)` : '') + '. No se completa.'
          : f.ops.length === 1 ? texto(f.ops[0]) : `<select class="in" data-op="${i}">${f.ops.map((o, j) => `<option value="${j}">${esc(o.def.nombre)} · ${SS.fmtN(o.cantidad)} × ${fmtPesos(o.tramo ? o.tramo.valor : o.def.valor)}</option>`).join('')}</select>`}</div></div></div></label>`).join('')}</div>
      <div class="acciones">${volver}${f$.length || agregar.length ? `<button class="btn" data-ok>${f$.length ? 'Completar los marcados' : 'Guardar las tablas'}</button>` : ''}</div></section>`;
    if (!f$.length && !agregar.length) { cont.querySelector('.sub').innerHTML = `<b>Listo, no queda nada para guardar.</b> ${sin.length ? 'Los que están en amarillo no salen de ninguna de tus tablas.' : 'Todos tus bonos están completos.'}`; return; }
    cont.querySelector('[data-ok]').addEventListener('click', ev => {
      const sel = [...cont.querySelectorAll('[data-i]:checked:not(:disabled)')].map(x => { const i = Number(x.dataset.i), s = cont.querySelector(`[data-op="${i}"]`); return Object.assign({ op: filas[i].ops[s ? Number(s.value) : 0] }, filas[i]); });
      if (!sel.length && !agregar.length) return SS.toast('No marcaste ningún bono', true);
      SS.conBoton(ev.currentTarget, async () => {
        // lo que había de ese tipo de bono en ese mes se reemplaza, así no se suma dos veces
        const quedan = (perfil.bonos || []).filter(b => !sel.some(f => f.mes === b.mes && f.tipo === esMontaje(nombreDe(b))));
        const bonos = quedan.concat(sel.map(f => ({ mes: f.mes, tipo: 'u:' + f.op.def.id, cantidad: f.op.cantidad, promedio: f.op.tramo ? f.op.tramo.desde : '', nota: 'Según el recibo' })));
        const cambios = { misBonos: defs, bonos };
        const pf = await SS.api('guardarPerfil', cambios);
        SS.D().perfil = Object.assign({}, SS.D().perfil, pf && pf.misBonos ? pf : cambios); SS.guardarDatos();
        SS.toast(sel.length ? sel.length + (sel.length === 1 ? ' bono completado' : ' bonos completados') : 'Tablas guardadas');
        history.replaceState(null, '', '#bonos'); SS.ir();
      });
    });
  };
})();
