/* Spartan Salary · calendario, carga de días, francos trabajados, diagrama y vacaciones. */
(function () {
  'use strict';
  const SS = window.SS, { esc, fmtH, nombreMes, hoyISO, masDias, fechaLarga, fechaCorta, pad, diasDelMes, MES_C } = SS;

  // ================= CALENDARIO =================
  // tipos de horario: tocando el botón se pasa de uno a otro. El descanso pago se liquida al 50% (al 100% en feriado o franco)
  const TIPO_TR = { trabajo: '🛠️ Trabajo', viaje: '🚐 Viaje', descanso: '😴 Descanso' }, SIG_TR = { trabajo: 'viaje', viaje: 'descanso', descanso: 'trabajo' }, NOM_TR = { trabajo: 'Trabajo', viaje: 'Viaje', descanso: 'Descanso pago' };
  const CL_NOM = { normal: 'Base', pozo: 'Pozo', subida: 'Subida', bajada: 'Bajada', feriado: 'Feriado', franco_trabajado: 'Franco trabajado', licencia: 'Licencia', compensatorio: 'Compensatorio' };
  const VI_NOM = { v8: 'Vianda 8 h', v10: 'Vianda 10 h', desayuno: 'Desayuno', merienda: 'Merienda', v22: 'Vianda 22 h' };
  SS.pantallas.calendario = async (p) => {
    const mes = SS.estado.mes || SS.mesISO();
    const v = SS.pintar('calendario', 'Calendario', nombreMes(mes), '<div class="solo-cel">' + SS.mesbarHTML(mes) + '</div><div id="calc"><div class="esqueleto" style="height:340px"></div></div>');
    SS.conectarMesbar(v, () => SS.estado.mes || SS.mesISO(), m => { SS.estado.mes = m; SS.estado.diaSel = ''; SS.ir(); });
    try { await SS.diasDeMeses([mes, SS.masMeses(mes, -1)]); } catch (e) { SS.toast(e.message, true); }
    const cont = document.getElementById('calc'); if (!cont) return;
    pintarCal(cont, mes);
  };
  function pintarCal(cont, mes) {
    const D = SS.D(), hoy = hoyISO();
    const calc = SS.calcularMes(mes), clas = calc.dias, L = calc.liquidacion;
    const porFecha = {}; clas.forEach(d => porFecha[d.fecha] = d);
    const reg = {}; (D.dias || []).forEach(d => reg[d.fecha] = d);
    let sel = SS.estado.diaSel && SS.estado.diaSel.slice(0, 7) === mes ? SS.estado.diaSel : '';
    let vista = sel ? 'dia' : 'mes';
    const web = matchMedia('(min-width: 1024px)').matches;
    // en la web la semana arranca el lunes (como el render); en el celular, como estaba
    const dow = new Date(mes + '-01T12:00:00').getDay(), primero = web ? (dow + 6) % 7 : dow, n = diasDelMes(mes);
    /** Categoría de color de cada día: la clase cargada manda; si no hay carga, el diagrama. */
    const catDe = f => {
      const t = SS.tipoDia(f), c = porFecha[f], r = reg[f];
      if (SS.vacacionesEn(f)) return 'vac';
      if (r && r.clase === 'licencia') return 'lic';
      if (r && r.clase === 'compensatorio') return 'comp';
      if (c && c.total > 0) {
        const cl = (r && r.clase) || c.clase;
        // la subida (aunque caiga en franco, como la de noche el día antes del diagrama) se ve como subida, no como franco trabajado
        if (cl === 'subida') return 'sub'; if (cl === 'bajada') return 'baj';
        if (c.clase === 'franco_trabajado' || cl === 'franco_trabajado') return 'ft';
        if (c.clase === 'feriado') return 'fer';
        return (r ? r.turno : c.turno) === 'noche' ? 'noche' : 'dia';
      }
      if (SS.feriadoDe(f)) return 'fer';
      if (t && t.tipo === 'franco') return 'franco';
      if (t && t.tipo === 'trabajo') return t.turno === 'noche' ? 'noche' : 'dia';
      return '';
    };
    const CORTO = { 'Franco trab.': 'F. trab.', Vacaciones: 'Vac.', Feriado: 'Fer.', Subida: 'Sub.', Bajada: 'Baj.', Licencia: 'Lic.', 'Compens.': 'Comp.' };   // en el celular la celda es chica
    const CAT_NOM = { dia: 'Día', noche: 'Noche', franco: 'Franco', fer: 'Feriado', ft: 'Franco trab.', sub: 'Subida', baj: 'Bajada', vac: 'Vacaciones' };
    const conteo = { dia: 0, noche: 0, franco: 0, ft: 0 };
    for (let d = 1; d <= n; d++) { const k = catDe(mes + '-' + pad(d)); if (k in conteo) conteo[k]++; else if (k === 'sub' || k === 'baj' || k === 'fer') { const r = reg[mes + '-' + pad(d)], t = SS.tipoDia(mes + '-' + pad(d)); const tu = r ? r.turno : t && t.turno; if (tu) conteo[tu === 'noche' ? 'noche' : 'dia']++; } }
    const celdas = () => {
      let h = (web ? ['L', 'M', 'M', 'J', 'V', 'S', 'D'] : ['D', 'L', 'M', 'M', 'J', 'V', 'S']).map(d => `<div class="dn" aria-hidden="true">${d}</div>`).join('');
      for (let i = 0; i < primero; i++) h += '<button class="vacio-d" tabindex="-1" aria-hidden="true"></button>';
      for (let d = 1; d <= n; d++) {
        const f = mes + '-' + pad(d), t = SS.tipoDia(f), c = porFecha[f], fer = SS.feriadoDe(f), vac = SS.vacacionesEn(f), r = reg[f];
        const cat = catDe(f), cls = ['k-' + (cat || 'nada')];
        if (vac) cls.push('t-vac'); else if (c && c.total > 0) cls.push('t-trab'); else if (t && t.tipo === 'franco') cls.push('t-franco'); else if (t && t.tipo === 'trabajo' && f > hoy) cls.push('t-plan');
        if (f > hoy && !(c && c.total)) cls.push('fut');
        if (f === hoy) cls.push('hoy'); if (f === sel) cls.push('sel'); if (fer) cls.push('fer'); if (r && r.clase === 'subida') cls.push('sub-mk'); if (r && r.clase === 'bajada') cls.push('baj-mk');
        const et = vac ? 'Vac' : c && c.total ? fmtH(c.total).replace(' h', 'h') : t ? (t.tipo === 'franco' ? 'Franco' : t.turno === 'noche' ? 'Noche' : t.turno === 'base' ? 'Base' : 'Día') : '';
        // etiqueta de la web: horas si está cargado (con el tipo si es especial), si no el tipo del día
        const esp = { fer: 'Feriado', ft: 'Franco trab.', sub: 'Subida', baj: 'Bajada', lic: 'Licencia', comp: 'Compens.' }[cat];
        const etW = vac ? 'Vacaciones' : c && c.total ? (esp || fmtH(c.total).replace(' h', 'h')) : esp || (t ? (t.tipo === 'franco' ? 'Franco' : t.turno === 'noche' ? 'Noche' : t.turno === 'base' ? 'Base' : 'Día') : '');
        const tu = r ? r.turno : c && c.total ? c.turno : t && t.tipo === 'trabajo' ? t.turno : null;
        const ic = cat === 'lic' || cat === 'comp' ? '' : tu === 'noche' ? `<i class="ci noche">${SS.ic.luna}</i>` : tu ? `<i class="ci sol">${SS.ic.sol}</i>` : '';
        const desc = fechaLarga(f) + (fer ? ', feriado ' + fer.nombre : '') + (c && c.total ? ', ' + fmtH(c.total) + ' cargadas' : t ? ', ' + (t.tipo === 'franco' ? 'franco' : 'turno ' + t.turno) : '');
        h += web
          ? `<button class="${cls.join(' ')}" data-f="${f}" aria-label="${esc(desc)}" aria-pressed="${f === sel}"><span class="cn">${d}</span>${ic}<small>${esc(etW)}</small></button>`
          : `<button class="${cls.join(' ')}" data-f="${f}" aria-label="${esc(desc)}" aria-pressed="${f === sel}"><span class="cn">${d}</span>${ic}<small>${esc(CORTO[etW] || etW)}</small></button>`;
      }
      return h;
    };
    const leyendaW = `<div class="ley-w">${[['dia', 'Turno día'], ['noche', 'Turno noche'], ['franco', 'Franco'], ['fer', 'Feriado'], ['ft', 'Franco trabajado'], ['sub', 'Subida'], ['baj', 'Bajada'], ['vac', 'Vacaciones'], ['lic', 'Licencia'], ['comp', 'Compensatorio']].map(([k, n]) => `<span><i class="lc k-${k}"></i>${n}</span>`).join('')}</div>`;
    const conteoW = `<div class="cal-cnt">${[['dia', 'turno día'], ['noche', 'turno noche'], ['franco', 'de franco'], ['ft', 'franco trab.']].map(([k, n]) => `<div class="k-${k}"><b class="h">${conteo[k]}</b><span>${n}</span></div>`).join('')}</div>`;
    const panelMes = () => `
        <div class="fila"><span>Días trabajados</span><b>${L.diasTrabajados}</b></div>
        <div class="fila"><span>Horas totales</span><b class="num">${fmtH(clas.reduce((s, d) => s + d.total, 0))}</b></div>
        <div class="fila"><span><i class="pt" style="background:var(--norm)"></i> Normales</span><b class="num">${fmtH(L.horas.normales)}</b></div>
        <div class="fila"><span><i class="pt" style="background:var(--ok)"></i> Extras 50%</span><b class="num">${fmtH(L.horas.e50 + L.horas.e50n)}</b></div>
        <div class="fila"><span><i class="pt" style="background:var(--c100)"></i> Extras 100%</span><b class="num">${fmtH(L.horas.e100 + L.horas.e100n)}</b></div>
        <div class="fila"><span>Nocturnas</span><b class="num">${fmtH(L.nocturnas)}</b></div>
        <div class="fila"><span>Viaje</span><b class="num">${fmtH(L.horas.viaje)}</b></div>
        <div class="fila"><span>Días con desarraigo</span><b>${L.desarraigo.dias10 + L.desarraigo.dias20}</b></div>
        <div class="fila"><span><b>Bruto estimado</b></span><b class="num">${SS.fmtPesos(L.bruto)}</b></div>
        <div class="fila"><span>Descuentos <span class="sub">(sin ganancias)</span></span><b class="num neg">− ${SS.fmtPesos(L.descuentos.total)}</b></div>
        <div class="fila"><span><b>Neto estimado</b></span><b class="num pos">${SS.fmtPesos(L.neto)}</b></div>
        <h3 class="h" style="font-size:15px;margin:16px 0 6px">Feriados del mes</h3>
        ${((D.config || {}).feriados || []).filter(x => x.fecha.slice(0, 7) === mes).map(x => `<div class="fila"><span>${fechaCorta(x.fecha)} · ${esc(x.nombre)}</span>${x.por === SS.sesion.usuario || SS.esAdmin() ? `<button class="btn-ic" data-borrar-fer="${x.fecha}" aria-label="Quitar feriado">${SS.ic.basura}</button>` : ''}</div>`).join('') || '<p class="sub">No hay feriados cargados este mes.</p>'}
        <button class="btn sec chico" style="margin-top:10px" data-nuevo-fer>Agregar feriado</button>`;
    const panelDia = () => {
      const f = sel, r = reg[f], c = porFecha[f], t = SS.tipoDia(f), fer = SS.feriadoDe(f), vac = SS.vacacionesEn(f);
      const estado = vac ? 'De vacaciones' : t ? (t.tipo === 'franco' ? 'Franco según tu diagrama' : 'Turno ' + ({ dia: 'día', noche: 'noche', base: 'base' }[t.turno]) + ' · día ' + t.diaDelBloque + ' de ' + t.largo) : 'Sin diagrama';
      const det = c && c.total ? detalleLiquidacion(c, calc.sueldo) : null;
      return `<div class="dia-cab"><div><b class="h" style="font-size:20px">${esc(fechaLarga(f))}</b><br><span class="sub">${esc(estado)}</span></div>
          <div class="dia-lugar">${r && r.lugar ? `<small class="k">${r.clase === 'licencia' ? 'Licencia' : 'Lugar'}</small><b class="h">${esc(r.lugar)}</b>` : ''}${fer ? `<span class="tag n">Feriado</span>` : ''}</div></div>
        ${fer ? `<p class="sub" style="margin:6px 0 0">📅 ${esc(fer.nombre)}</p>` : ''}
        ${r ? `<div class="chips" style="margin:12px 0 4px"><span class="chip">${esc(CL_NOM[r.clase] || r.clase)}</span><span class="chip">Turno ${r.turno === 'noche' ? 'noche' : 'día'}</span><span class="chip">${esc({ casa: 'Casa', hotel: 'Hotel', trailer: 'Tráiler' }[r.alojamiento] || r.alojamiento)}</span></div>
          <div style="margin:10px 0">${lineaTiempo(r.tramos)}</div>
          ${r.tramos.map(x => `<div class="fila"><span>${TIPO_TR[x.tipo] || TIPO_TR.trabajo}</span><b class="num">${esc(x.desde)} – ${esc(x.hasta)}</b></div>`).join('')}`
          : `<p class="vacio" style="padding:18px 6px">No cargaste horas este día.</p>`}
        ${det ? `<div style="margin-top:12px">${det}</div>` : ''}
        ${r && r.nota ? `<p class="sub">📝 ${esc(r.nota)}</p>` : ''}
        <div class="acciones"><button class="btn sec" data-feriado="${f}">${fer ? 'Quitar feriado' : 'Marcar<span class="solo-web"> como</span> feriado'}</button><a class="btn" href="#cargar?f=${f}">${r ? 'Editar día' : 'Cargar día'}</a></div>`;
    };
    /** En el celular, debajo del calendario: cuánto suma el día tocado, sin bajar ni entrar a editar. */
    const fichaDia = () => {
      if (web || !sel) return '';
      const c = porFecha[sel], r = reg[sel], fer = SS.feriadoDe(sel);
      return `<div class="cal-dia" aria-live="polite"><div class="cd-t"><b class="h">${esc(fechaLarga(sel))}</b>${fer ? '<span class="tag n">Feriado</span>' : ''}</div>
        ${c && c.total ? `<div class="dia-total"><span class="k">Este día suma</span><b class="h num">${SS.fmtPesos(detalleLiquidacion(c, calc.sueldo, true))}</b><small class="sub">además del básico · valor hora ${SS.fmtPesos(SSMotor.valorHora(calc.sueldo), true)}</small></div>
          <div class="mini mini-r">${[['', c.normales, 'normales'], ['m50', c.e50 + c.e50n, 'al 50%'], ['m100', c.e100 + c.e100n, 'al 100%'], ['mnoc', c.e50n + c.e100n, 'nocturnas']].map(([k, x, n]) => `<div class="${k}"><b class="num">${SS.fmtN(x)}</b><small>${n}</small></div>`).join('')}</div>`
          : '<p class="sub" style="text-align:center;margin:10px 0">No cargaste horas este día.</p>'}
        <div class="acciones">${c && c.total ? '<button type="button" class="btn sec" data-ver-det>Ver detalle</button>' : ''}<a class="btn" href="#cargar?f=${sel}">${r ? 'Editar día' : 'Cargar día'}</a></div></div>`;
    };
    const pintarTodo = () => {
      cont.innerHTML = `${web ? `<div class="rc-barra cal-barra">${SS.mesbarHTML(mes)}${leyendaW}</div>` : ''}<div class="grilla par">
        <section class="c g6 cal-w${web ? '' : ' cal-m'}" aria-label="Calendario"><div class="cal" role="grid">${celdas()}</div>${fichaDia()}
          ${haySel ? `<div class="cal-ay"><span>Mantené presionado un día para elegir varios y borrarlos</span><button type="button" class="btn sec chico" data-elegir>Elegir días</button></div>
          <div class="cal-sel" role="toolbar" aria-label="Días elegidos" hidden><b aria-live="polite"></b><button type="button" class="btn sec chico" data-sel-todos>Todos</button><button type="button" class="btn sec chico" data-sel-no>Cancelar</button><button type="button" class="btn chico peligro" data-sel-borrar>${SS.ic.basura} Borrar</button></div>` : ''}
          ${conteoW}
          ${web ? '' : leyendaW.replace('class="ley-w"', 'class="ley-w ley-m"')}</section>
        <section class="c g6" aria-live="polite"><div class="segs pestanas" role="tablist">
            <button class="seg${vista === 'dia' ? ' on' : ''}" data-vista="dia" role="tab" aria-selected="${vista === 'dia'}" ${sel ? '' : 'disabled title="Elegí un día del calendario"'}>Resumen del día</button>
            <button class="seg${vista === 'mes' ? ' on' : ''}" data-vista="mes" role="tab" aria-selected="${vista === 'mes'}">Resumen del mes</button></div>
          <div style="margin-top:14px">${vista === 'dia' && sel ? panelDia() : panelMes()}</div></section></div>`;
    };
    // ----- elegir varios días (mantener presionado, o el botón) para borrar lo que tienen cargado -----
    const cargados = Object.keys(reg).filter(f => f.slice(0, 7) === mes).sort(), haySel = cargados.length > 0, eleg = new Set();
    let eligiendo = false, tLargo = 0, origen = null, comerClick = false;
    const pintarSel = () => {
      const c = cont.querySelector('.cal'), bar = cont.querySelector('.cal-sel'); if (!c || !bar) return;
      c.classList.toggle('eligiendo', eligiendo); bar.hidden = !eligiendo; cont.querySelector('.cal-ay').hidden = eligiendo;
      c.querySelectorAll('[data-f]').forEach(b => { const si = eleg.has(b.dataset.f); b.classList.toggle('eleg', si); b.classList.toggle('sin-carga', !reg[b.dataset.f]); b.setAttribute('aria-pressed', eligiendo ? si : b.dataset.f === sel); });
      bar.querySelector('b').textContent = !eleg.size ? 'Tocá los días a borrar' : eleg.size === 1 ? '1 día elegido' : eleg.size + ' días elegidos';
      bar.querySelector('[data-sel-borrar]').disabled = !eleg.size;
      bar.querySelector('[data-sel-todos]').textContent = eleg.size === cargados.length ? 'Ninguno' : 'Todos';
    };
    const elegir = f => { if (!reg[f]) return SS.toast('El ' + fechaCorta(f).slice(0, 5) + ' no tiene nada cargado'); if (!eleg.delete(f)) eleg.add(f); pintarSel(); };
    const dejar = () => { eligiendo = false; eleg.clear(); pintarSel(); };
    const cortar = () => { clearTimeout(tLargo); origen = null; };
    cont.onpointerdown = e => {
      comerClick = false; cortar();
      const b = e.target.closest('.cal [data-f]'); if (!b || !haySel || eligiendo || e.button) return;
      origen = { x: e.clientX, y: e.clientY };
      tLargo = setTimeout(() => { origen = null; comerClick = true; eligiendo = true; try { if (SS.pref.vibrar) navigator.vibrate(30); } catch (_) { } pintarSel(); elegir(b.dataset.f); }, 450);
    };
    cont.onpointermove = e => { if (origen && Math.hypot(e.clientX - origen.x, e.clientY - origen.y) > 10) cortar(); };
    cont.onpointerup = cont.onpointercancel = cont.onpointerleave = cortar;
    cont.oncontextmenu = e => { if (e.pointerType !== 'mouse' && e.target.closest('.cal [data-f]')) e.preventDefault(); };   // el menú del celular al mantener presionado
    const tecla = e => { if (!cont.isConnected) return document.removeEventListener('keydown', tecla); if (e.key === 'Escape' && eligiendo && !document.querySelector('.hoja')) dejar(); };
    if (SS.estado.teclaCal) document.removeEventListener('keydown', SS.estado.teclaCal);
    SS.estado.teclaCal = tecla; document.addEventListener('keydown', tecla);
    const borrarElegidos = async boton => {
      const ls = [...eleg].sort(), num = ls.map(f => Number(f.slice(8))), uno = ls.length === 1;
      const cuales = uno ? num[0] : num.slice(0, -1).join(', ') + ' y ' + num[num.length - 1];
      if (!await SS.confirmar(uno ? 'Borrar 1 día' : 'Borrar ' + ls.length + ' días', `Se borra lo que cargaste ${uno ? 'el día' : 'los días'} ${cuales} de ${nombreMes(mes).toLowerCase()}. Tu diagrama no cambia.`, 'Borrar', true)) return;
      const D2 = SS.D(); let n = 0;
      await SS.conBoton(boton, async () => {
        for (const f of ls) {
          if (!uno) SS.avance('Borrando ' + (n + 1) + ' de ' + ls.length + '…');
          try { await SS.api('borrarDia', f); } catch (x) { if (n) x.message = 'Se borraron ' + n + ' de ' + ls.length + ' días. ' + x.message; throw x; }
          n++; D2.dias = (D2.dias || []).filter(d => d.fecha !== f); eleg.delete(f);
        }
        SS.toast(uno ? 'Día borrado' : ls.length + ' días borrados');
      }, 'rojo');
      if (cont.isConnected && n) pintarCal(cont, mes);
    };
    pintarTodo();
    cont.onclick = async e => {
      const b = e.target.closest('[data-f]');
      if (comerClick) { comerClick = false; if (b) return; }   // el toque con el que se mantuvo presionado
      if (e.target.closest('[data-elegir]')) { eligiendo = true; return pintarSel(); }
      if (e.target.closest('[data-sel-no]')) return dejar();
      if (e.target.closest('[data-sel-todos]')) { if (eleg.size === cargados.length) eleg.clear(); else cargados.forEach(f => eleg.add(f)); return pintarSel(); }
      const sb = e.target.closest('[data-sel-borrar]'); if (sb) return borrarElegidos(sb);
      if (b && eligiendo) return elegir(b.dataset.f);
      if (b) {
        sel = b.dataset.f; SS.estado.diaSel = sel; vista = 'dia'; pintarTodo();
        if (!matchMedia('(min-width: 1024px)').matches) { const s = cont.querySelector('.cal-dia'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
        return;
      }
      if (e.target.closest('[data-ver-det]')) { const s = cont.querySelector('section[aria-live]'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      const vb = e.target.closest('[data-vista]'); if (vb) { vista = vb.dataset.vista; pintarTodo(); if (eligiendo) pintarSel(); return; }
      if (e.target.closest('[data-nuevo-fer]')) return nuevoFeriado(mes);
      const mf = e.target.closest('[data-feriado]');
      if (mf) {
        const f = mf.dataset.feriado, fer = SS.feriadoDe(f);
        if (fer) {
          if (!(fer.por === SS.sesion.usuario || SS.esAdmin())) return SS.toast('Solo quien lo cargó o el administrador puede quitarlo', true);
          if (!await SS.confirmar('Quitar feriado', 'Se quita para todos los usuarios.', 'Quitar', true)) return;
          return SS.conBoton(mf, async () => { SS.D().config.feriados = await SS.api('borrarFeriado', f); SS.toast('Feriado quitado'); pintarCal(cont, mes); });
        }
        return nuevoFeriado(mes, f);
      }
      const bf = e.target.closest('[data-borrar-fer]');
      if (bf && await SS.confirmar('Quitar feriado', 'Se quita para todos los usuarios.', 'Quitar', true)) {
        await SS.conBoton(bf, async () => { SS.D().config.feriados = await SS.api('borrarFeriado', bf.dataset.borrarFer); SS.toast('Feriado quitado'); pintarCal(cont, mes); });
      }
    };
  }
  function nuevoFeriado(mes, fecha) {
    const { h, cerrar } = SS.hoja(`<h2>${fecha ? 'Marcar como feriado' : 'Agregar feriado'}</h2><p class="sub">Lo ven todos los usuarios. Si trabajás ese día, las horas van al 100%.</p>
      <label class="campo"><span>Fecha</span><input class="in" type="date" name="f" value="${fecha || mes + '-01'}"></label>
      <label class="campo"><span>Nombre</span><input class="in" name="n" maxlength="60" placeholder="Ej.: Día de la Soberanía"></label>
      <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
    if (fecha) setTimeout(() => h.querySelector('[name=n]').focus(), 50);
    h.querySelector('[data-ok]').onclick = e => SS.conBoton(e.currentTarget, async () => {
      SS.D().config.feriados = await SS.api('agregarFeriado', h.querySelector('[name=f]').value, h.querySelector('[name=n]').value);
      cerrar(); SS.toast('Feriado guardado'); SS.ir();
    });
  }

  // ---------- piezas compartidas: línea de tiempo y detalle de liquidación ----------
  const aMin = t => { const [a, b] = String(t).split(':').map(Number); return a * 60 + (b || 0); };
  const deMin = m => pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60);
  /** Posición de cada tramo en minutos desde las 00 del día cargado (los que pasan la medianoche siguen de largo). */
  function absolutos(tramos) {
    let off = 0, fin = -1;
    return tramos.map((t, i) => {
      let a = aMin(t.desde) + off; if (a < fin) { off += 1440; a += 1440; }
      let b = aMin(t.hasta === '24:00' ? '00:00' : t.hasta) + off; if (b <= a) b += 1440;
      fin = b; return { a, b, tipo: t.tipo, i };
    });
  }
  function lineaTiempo(tramos, activo) {
    const ab = absolutos(tramos);
    const fin = Math.max(1440, ...ab.map(x => x.b)), ini = 0, total = Math.ceil(fin / 120) * 120;
    const pos = m => ((m - ini) / total * 100).toFixed(3) + '%';
    let marcas = '';
    for (let m = 0; m <= total; m += total > 1440 ? 240 : 180) marcas += `<span class="lt-m" style="left:${pos(m)}">${pad((m / 60) % 24)}</span>`;
    const noche = [[0, 360], [1260, 1800], [2700, 3240]].filter(([a]) => a < total).map(([a, b]) => `<i class="lt-n" style="left:${pos(a)};width:calc(${pos(Math.min(b, total))} - ${pos(a)})"></i>`).join('');
    const bloques = ab.map(x => `<button type="button" class="lt-b ${x.tipo}${activo === x.i ? ' on' : ''}" data-tramo="${x.i}" style="left:${pos(x.a)};width:calc(${pos(x.b)} - ${pos(x.a)})" title="${NOM_TR[x.tipo] || 'Trabajo'} ${deMin(x.a)}–${deMin(x.b)}"><span>${((x.b - x.a) / 60).toLocaleString('es-AR', { maximumFractionDigits: 2 })} h</span></button>`).join('');
    return `<div class="lt" aria-hidden="true">${noche}${fin > 1440 ? `<i class="lt-24" style="left:${pos(1440)}"><em>00 h</em></i>` : ''}${bloques}</div><div class="lt-esc">${marcas}</div>`;
  }
  /** Tabla de lo que se cobra por un día clasificado, al valor hora del mes. */
  function detalleLiquidacion(c, sueldo, solo) {
    const vh = SSMotor.valorHora(sueldo), C = SSMotor.COEF;
    const filas = [];
    const f = (n, h, coef, m, cls) => filas.push(`<tr${cls ? ` class="${cls}"` : ''}><td>${n}</td><td class="d">${h == null ? '' : SS.fmtN(h)}</td><td class="d">${coef || ''}</td><td class="d">${m == null ? '<span class="sub">en el básico</span>' : SS.fmtPesos(m)}</td></tr>`);
    if (c.normales) f('Normales' + (c.normN ? `<small class="dl-n">${SS.fmtN(c.normN)} h de noche, dentro del básico</small>` : ''), c.normales, '', null);
    let ext = 0;
    [['e50', 'Extras 50%'], ['e50n', '50% nocturnas'], ['e100', 'Extras 100%'], ['e100n', '100% nocturnas']].forEach(([k, n]) => { if (c[k]) { const m = c[k] * vh * C[k]; ext += m; f(n, c[k], '×' + String(C[k]).replace('.', ','), m); } });
    let des = 0;
    if (c.alojamiento === 'hotel' || c.alojamiento === 'trailer') { const p = c.alojamiento === 'trailer' ? 0.2 : 0.1; des = ext * p + vh * (p === 0.2 ? 1.2 : 0.6); f('Desarraigo ' + (p * 100) + '%', null, '', des); filas[filas.length - 1] = filas[filas.length - 1].replace('<span class="sub">en el básico</span>', ''); }
    let vi = 0; const viSinValor = [];
    Object.keys(VI_NOM).forEach(k => { if (c.viandas[k]) { const m = (sueldo.viandas || {})[k] || 0; vi += m; if (!m) viSinValor.push(VI_NOM[k]); f(VI_NOM[k], null, '', m || null); if (!m) filas[filas.length - 1] = filas[filas.length - 1].replace('<span class="sub">en el básico</span>', '<span class="tag r">sin valor</span>'); } });
    const tot = ext + des + vi;
    if (solo) return tot;
    return `<div class="dia-total"><span class="k">Este día suma</span><b class="h num">${SS.fmtPesos(tot)}</b><small class="sub">además del básico · valor hora ${SS.fmtPesos(vh, true)}</small></div>
      <div class="scrollx"><table class="tabla"><thead><tr><th>Concepto</th><th class="d">Horas</th><th class="d">Coef.</th><th class="d">Importe</th></tr></thead><tbody>${filas.join('')}
      <tr class="tot"><td><b>Total del día</b></td><td class="d"><b>${SS.fmtN(c.total + (c.descanso50 || 0))}</b></td><td></td><td class="d"><b>${SS.fmtPesos(tot)}</b></td></tr></tbody></table></div>
      ${c.descanso50 ? `<p class="sub dl-d">😴 Suma ${fmtH(c.descanso50)} por el descanso de 7 h o menos.${c.sinDesc ? ` Y como no descansaste lo suficiente, ${fmtH(c.sinDesc)} normales pasan al 50%.` : ''}</p>` : c.sinDesc ? `<p class="sub dl-d">😴 Sin descanso suficiente: ${fmtH(c.sinDesc)} normales pasan al 50%.</p>` : ''}
      ${viSinValor.length ? `<p class="aviso-val">⚠️ Falta el valor de ${esc(viSinValor.join(', '))} para ${esc(nombreMes(sueldo.periodo || ''))}. ${SS.esAdmin() ? '<a href="#admin-config">Cargalo en Sueldos y paritarias</a>.' : 'Pedile al administrador que lo cargue.'}</p>` : ''}`;
  }
  SS.lineaTiempo = lineaTiempo; SS.detalleLiquidacion = detalleLiquidacion;
  /** Una oración que explica cómo se liquida el día que se está cargando. */
  function explicacion(st, c) {
    const rango = t => t.desde + ' a ' + t.hasta;
    const lista = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : a[0] || '';
    const tr = st.tramos.filter(t => t.tipo === 'trabajo').map(rango), vi = st.tramos.filter(t => t.tipo === 'viaje').map(rango); const de = st.tramos.filter(t => t.tipo === 'descanso').map(rango);
    const p = [];
    if (tr.length) p.push('Trabajo de ' + lista(tr) + '.');
    if (vi.length) p.push('Viaje de ' + lista(vi) + ', que cuenta como extra.');
    if (de.length) p.push('Descanso pago de ' + lista(de) + ': no entra en el básico y se paga como extra.');
    if (c.e100 + c.e100n > 0 && !(c.e50 + c.e50n)) p.push('Todas las horas van al 100%.');
    else if (c.normales) p.push(c.e50 + c.e50n ? 'Las primeras ' + SS.fmtN(c.normales) + ' h van en el básico y el resto al 50%.' : 'Las ' + SS.fmtN(c.normales) + ' h van en el básico, sin extras.');
    if (c.e50n + c.e100n) p.push(SS.fmtN(c.e50n + c.e100n) + ' h caen de noche (21 a 6) y se pagan como nocturnas.');
    if (st.alojamiento === 'hotel' || st.alojamiento === 'trailer') p.push((st.alojamiento === 'hotel' ? 'Hotel: +10%' : 'Tráiler: +20%') + ' sobre las extras y un adicional por día.');
    return esc(p.join(' '));
  }

  // ================= CARGAR DÍA =================
  /** Horarios de cada turno (Mi diagrama). De acá salen los horarios por defecto de Cargar día. */
  const HOR_DEF = { dia: { sale: '05:00', ini: '08:00', fin: '20:00', llega: '22:00' }, noche: { sale: '17:00', ini: '20:00', fin: '08:00', llega: '10:00' } };
  SS.horarios = () => {
    let loc = {}; try { loc = JSON.parse(localStorage.getItem('ss-horarios') || '{}'); } catch (_) { }
    const p = (SS.D().perfil || {}).horarios || loc || {};
    return { dia: Object.assign({}, HOR_DEF.dia, p.dia), noche: Object.assign({}, HOR_DEF.noche, p.noche) };
  };
  const mas2 = (t, h) => deMin(((aMin(t) + h * 60) % 1440 + 1440) % 1440);
  const tr = (desde, hasta, tipo) => ({ desde, hasta, tipo });
  function presets() {
    const H = SS.horarios(), d = H.dia, n = H.noche;
    return {
      dia: [tr(d.ini, d.fin, 'trabajo')],
      noche: [tr(n.ini, n.fin, 'trabajo')],
      base: [tr('08:00', '12:00', 'trabajo'), tr('13:00', '17:00', 'trabajo')],
      pozo_dia: [tr(mas2(d.ini, -2), d.ini, 'viaje'), tr(d.ini, d.fin, 'trabajo'), tr(d.fin, mas2(d.fin, 2), 'viaje')],
      subida_dia: [tr(d.sale, d.ini, 'viaje'), tr(d.ini, d.fin, 'trabajo'), tr(d.fin, mas2(d.fin, 2), 'viaje')],
      bajada_dia: [tr(mas2(d.ini, -2), d.ini, 'viaje'), tr(d.ini, d.fin, 'trabajo'), tr(d.fin, d.llega, 'viaje')],
      pozo_noche: [tr('00:00', n.fin, 'trabajo'), tr(n.fin, mas2(n.fin, 2), 'viaje'), tr(mas2(n.ini, -2), n.ini, 'viaje'), tr(n.ini, '00:00', 'trabajo')],
      subida_noche: [tr(n.sale, n.ini, 'viaje'), tr(n.ini, '00:00', 'trabajo')],
      bajada_noche: [tr('00:00', n.fin, 'trabajo'), tr(n.fin, n.llega, 'viaje')]
    };
  }

  /** Lo que se carga solo al elegir el tipo de día. */
  //  turno: el que se marca al elegir el tipo (null = deja el que estaba). porTurno: los horarios cambian con Día/Noche.
  const DEF_TIPO = {
    normal: { turno: 'dia', lugar: 'Base', alojamiento: 'casa', tramos: 'base' },
    pozo: { turno: 'dia', alojamiento: 'hotel', porTurno: true },
    subida: { turno: null, alojamiento: 'casa', porTurno: true },
    bajada: { turno: null, alojamiento: 'casa', porTurno: true },
    // el franco trabajado suele ser en la base: base, casa y horario de base (el usuario lo cambia si fue en el pozo)
    franco_trabajado: { turno: 'dia', lugar: 'Base', alojamiento: 'casa', tramos: 'base' }
  };
  const TIPOS_DIA = [
    ['normal', 'Base', 'Día en la base, 08–12 y 13–17', '🏢'],
    ['pozo', 'Pozo', 'Día normal en el pozo', '🛢️'],
    ['subida', 'Subida', 'Día que subís al campo', '🔼'],
    ['bajada', 'Bajada', 'Día que bajás del campo', '🔽'],
    ['feriado', 'Feriado', 'Todas las horas al 100%', '📅'],
    ['franco_trabajado', 'Franco trabajado', 'Todas las horas al 100%', '☀️'],
    ['licencia', 'Licencia', 'Enfermedad, accidente u otra', '🩺'],
    ['compensatorio', 'Compensatorio', 'Te tomás un franco a favor', '🏖️']
  ];
  const SIN_HORAS = ['licencia', 'compensatorio'];
  const LICENCIAS = ['Enfermedad', 'Accidente de trabajo', 'Examen', 'Fallecimiento de familiar', 'Nacimiento', 'Matrimonio', 'Mudanza', 'Donación de sangre', 'Gremial', 'Otra'];
  const TIPO_K = { normal: 'k-dia', pozo: 'k-dia', subida: 'k-sub', bajada: 'k-baj', feriado: 'k-fer', franco_trabajado: 'k-ft', licencia: 'k-lic', compensatorio: 'k-comp' };
  SS.pantallas.cargar = async (p) => {
    const f = /^\d{4}-\d{2}-\d{2}$/.test(p.f || '') ? p.f : hoyISO();
    try { await SS.diasDeMeses([f.slice(0, 7)]); } catch (_) { }
    const D = SS.D(), r = (D.dias || []).find(d => d.fecha === f);
    const sug = SSMotor.claseSugerida(f, D.diagrama || [], (D.config || {}).feriados || []);
    const perfil = D.perfil || {};
    const lugares = ((D.config || {}).lugares || []).filter(l => l.activo);
    const turnoSug = sug.turno === 'noche' ? 'noche' : 'dia';
    const st = r ? JSON.parse(JSON.stringify(r)) : {
      fecha: f, turno: turnoSug, clase: sug.clase,
      lugar: perfil.lugar || '', alojamiento: perfil.alojamiento || 'hotel',
      tramos: JSON.parse(JSON.stringify(presets()[sug.turno === 'base' ? 'base' : turnoSug])), nota: ''
    };
    // en un día ya guardado, cambiar el turno no toca las horas (salvo que en esta edición hayas elegido otro tipo de día)
    let horasDeTipo = false;
    if (!r && DEF_TIPO[st.clase]) aplicarTipo(st.clase, turnoSug);
    if (st.turno !== 'noche') st.turno = 'dia';   // "base" ya no es un turno
    st.tramos.forEach(t => { if (t.hasta === '24:00') t.hasta = '00:00'; });
    let activo = -1;
    const v = SS.pintar('cargar', r ? 'Editar día' : 'Cargar día', fechaLarga(f), '<div id="form"></div>');
    const cont = v.querySelector('#form');
    const esFranco = () => (SS.tipoDia(st.fecha) || {}).tipo === 'franco';
    const avisoClase = () => {
      const ef = SSMotor.claseEfectiva(st.fecha, st.clase, D.diagrama || [], (D.config || {}).feriados || []);
      if (st.clase === 'subida') return ef === 'franco_trabajado' ? '<span class="tag n">Subís en tu franco: se paga al 100% (no cuenta como franco trabajado)</span>' : ef === 'feriado' ? '<span class="tag n">Es feriado: al 100%</span>' : '<span class="tag">Subida en día de trabajo: se liquida normal</span>';
      if (st.clase === 'bajada') return ef === 'franco_trabajado' ? '<span class="tag n">Bajás en tu franco: se paga al 100%</span>' : ef === 'feriado' ? '<span class="tag n">Es feriado: al 100%</span>' : '<span class="tag">Bajada en día de trabajo: se liquida normal</span>';
      if ((st.clase === 'normal' || st.clase === 'pozo') && ef === 'feriado') return '<span class="tag n">Es feriado: al 100%</span>';
      if ((st.clase === 'normal' || st.clase === 'pozo') && esFranco()) return '<span class="tag">Según tu diagrama es franco. Si trabajaste, elegí "Franco trabajado".</span>';
      return '';
    };
    /** Último día del bloque de trabajo del diagrama en el que cae la fecha (o null). */
    const finBloque = () => { const t = SS.tipoDia(st.fecha); return t && t.tipo === 'trabajo' && !t.ultimo ? masDias(st.fecha, t.largo - t.diaDelBloque) : null; };
    /** El día cargado, copiado a otra fecha. Si se copia una subida o bajada, los días del medio quedan como pozo. */
    const copiaPara = (fecha, bajada) => {
      const tu = st.turno === 'noche' ? 'noche' : 'dia', fer = !!SS.feriadoDe(fecha);
      const base = { fecha, turno: tu, lugar: (st.lugar || '').trim(), nota: '' };
      // licencia y compensatorio se copian tal cual, sin horarios (el último día no pasa a bajada)
      if (SIN_HORAS.includes(st.clase)) return Object.assign(base, { clase: st.clase, alojamiento: 'casa', tramos: [] });
      if (bajada) return Object.assign(base, { clase: 'bajada', alojamiento: 'casa', tramos: JSON.parse(JSON.stringify(presets()['bajada_' + tu])) });
      if (st.clase === 'subida' || st.clase === 'bajada') return Object.assign(base, { clase: fer ? 'feriado' : 'pozo', alojamiento: DEF_TIPO.pozo.alojamiento, tramos: JSON.parse(JSON.stringify(presets()['pozo_' + tu])) });
      const clase = fer ? 'feriado' : st.clase === 'feriado' ? 'pozo' : st.clase;
      return Object.assign(base, { clase, alojamiento: st.alojamiento, tramos: st.tramos.map(t => ({ desde: t.desde, hasta: t.hasta, tipo: t.tipo })) });
    };
    const datosActual = () => ({ fecha: st.fecha, turno: st.turno, clase: st.clase, lugar: (st.lugar || '').trim(), alojamiento: st.alojamiento, tramos: st.tramos.map(t => ({ desde: t.desde, hasta: t.hasta, tipo: t.tipo })), nota: st.nota });
    async function guardarVarios(lista) {
      const D2 = SS.D();
      for (let i = 0; i < lista.length; i++) {
        SS.avance('Guardando ' + (i + 1) + ' de ' + lista.length + '…');
        await SS.api('guardarDia', lista[i]);
        D2.dias = (D2.dias || []).filter(d => d.fecha !== lista[i].fecha).concat([lista[i]]);
      }
      D2.dias.sort((a, b) => a.fecha.localeCompare(b.fecha));
    }
    function copiar(modo) {
      if (!st.tramos.length && !SIN_HORAS.includes(st.clase)) return SS.toast('Agregá al menos un horario', true);
      const fin = finBloque();
      if (modo === 'fin' && !fin) return SS.toast('Este día no está en un bloque de trabajo de tu diagrama', true);
      const cargados = new Set((SS.D().dias || []).map(d => d.fecha));
      const tu = st.turno === 'noche' ? 'noche' : 'dia';
      // la bajada del último día solo corresponde si estás en pozo (o subiste)
      const conBajada = modo === 'fin' && (st.clase === 'pozo' || st.clase === 'subida');
      const { h, cerrar } = SS.hoja(`<h2>${modo === 'fin' ? 'Copiar hasta fin de diagrama' : 'Copiar a días siguientes'}</h2>
        ${modo === 'fin' ? `<p class="sub">Se guarda este día y se copia del ${esc(fechaCorta(masDias(st.fecha, 1)))} al ${esc(fechaCorta(fin))}.${conBajada ? ` El ${esc(fechaLarga(fin).toLowerCase())} queda como <b>bajada</b> (${tu === 'noche' ? 'trabajo de 00 a 08 y viaje de 08 a 10' : 'viaje de 06 a 08, trabajo de 08 a 20 y viaje de 20 a 22'}).` : ' Todos los días quedan igual que este.'}</p>`
          : `<label class="campo"><span>¿Cuántos días siguientes?</span><input class="in num" type="number" min="1" max="31" name="n" value="${fin ? Math.round((new Date(fin + 'T12:00:00') - new Date(st.fecha + 'T12:00:00')) / 864e5) : 1}"></label>`}
        ${st.clase === 'subida' || st.clase === 'bajada' ? '<p class="sub">Como este día es de ' + (st.clase === 'subida' ? 'subida' : 'bajada') + ', los días copiados quedan como <b>pozo</b> con los horarios por defecto del turno ' + (tu === 'noche' ? 'noche' : 'día') + '.</p>' : ''}
        <label class="chk"><input type="checkbox" name="reemp"> Reemplazar los días que ya tienen horas cargadas</label>
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar y copiar</button></div>`);
      h.querySelector('[data-ok]').onclick = e => SS.conBoton(e.currentTarget, async () => {
        const n = modo === 'fin' ? Math.round((new Date(fin + 'T12:00:00') - new Date(st.fecha + 'T12:00:00')) / 864e5) : Math.max(1, Math.min(31, Number(h.querySelector('[name=n]').value) || 1));
        const reemp = h.querySelector('[name=reemp]').checked;
        const lista = [datosActual()];
        let salteados = 0;
        for (let i = 1; i <= n; i++) {
          const f2 = masDias(st.fecha, i);
          if (cargados.has(f2) && !reemp) { salteados++; continue; }
          lista.push(copiaPara(f2, conBajada && f2 === fin));
        }
        await guardarVarios(lista);
        cerrar();
        SS.toast((lista.length - 1) + ' días copiados' + (salteados ? ' · ' + salteados + ' ya estaban cargados y no se tocaron' : ''));
        SS.estado.mes = st.fecha.slice(0, 7); SS.estado.diaSel = st.fecha; location.hash = 'calendario';
      });
    }
    const estadoFecha = () => {
      const t = SS.tipoDia(st.fecha), fer = SS.feriadoDe(st.fecha);
      const base = t ? (t.tipo === 'franco' ? 'Franco según tu diagrama' : 'Turno ' + (t.turno === 'noche' ? 'noche' : 'día') + ' · día ' + t.diaDelBloque + ' de ' + t.largo) : nombreMes(st.fecha.slice(0, 7));
      return fer ? base + ' · feriado' : base;
    };
    function izquierda() {
      const ab = absolutos(st.tramos);
      return `<section class="c g6 col cargar-izq">
        <div class="fecha-nav"><button class="btn-ic" data-dia="-1" aria-label="Día anterior">${SS.ic.izq}</button>
          <label class="fecha-btn"><span class="h">${esc(fechaLarga(st.fecha))}</span><small class="sub">${esc(estadoFecha())}</small><input type="date" name="fecha" value="${st.fecha}" aria-label="Elegir fecha"></label>
          <button class="btn-ic" data-dia="1" aria-label="Día siguiente">${SS.ic.der}</button></div>
        <p class="k" style="margin:16px 0 8px">Tipo de día</p>
        <div class="tipos">${TIPOS_DIA.map(([k, n, d, ic]) => `<button type="button" class="tipo-c ${TIPO_K[k]}${st.clase === k ? ' on' : ''}" data-clase="${k}" aria-pressed="${st.clase === k}"><i>${ic}</i><b>${n}</b><small>${d}</small></button>`).join('')}</div>
        ${avisoClase() ? `<div style="margin-top:10px">${avisoClase()}</div>` : ""}
        ${st.clase === 'compensatorio' ? `<p class="sub" style="margin-top:14px">Es el día que te tomás por un franco que trabajaste. No cargás horarios: es un día pago, como uno normal.${(SS.D().francos || []).some(x => x.estado === 'pendiente') ? ' Al guardarlo se descuenta uno de tus francos a favor.' : ' No tenés francos a favor registrados.'}</p>` : st.clase === 'licencia' ? `<p class="k" style="margin:14px 0 8px">Tipo de licencia</p>
        <div class="chips lic-chips">${LICENCIAS.map(l => `<button type="button" class="chip${st.lugar === l ? ' on' : ''}" data-lic="${esc(l)}" aria-pressed="${st.lugar === l}">${esc(l)}</button>`).join('')}</div>
        <p class="sub" style="margin-top:10px">Ese día no cargás horarios: no suma extras ni viandas y queda marcado en el calendario. Si tenés el certificado, anotá el número en la nota.</p>` : `
        <p class="k" style="margin:14px 0 8px">Turno</p>
        <div class="segs">${[['dia', '☀️ Día'], ['noche', '🌙 Noche']].map(([k, n]) => `<button type="button" class="seg${st.turno === k ? ' on' : ''}" data-turno="${k}">${n}</button>`).join('')}</div>
        <label class="campo" style="margin-top:14px"><span>Lugar | Pozo | Locación</span><input class="in centro" name="lugar" maxlength="60" list="lugares" value="${esc(st.lugar)}" placeholder="Ej.: Tango 001" autocomplete="off">
          <datalist id="lugares">${lugares.map(l => `<option value="${esc(l.nombre)}">`).join('')}</datalist></label>
        <p class="k" style="margin:4px 0 8px">Dormiste en</p>
        <div class="segs">${[['casa', '🏠 Casa', 'Sin desarraigo'], ['hotel', '🏨 Hotel', 'Desarraigo 10%'], ['trailer', '<svg class="ic-cont" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="1.5" fill="#C8572B"/><g stroke="#7A2E12" stroke-width="1.3"><path d="M6 8.5v7M9.5 8.5v7M13 8.5v7M16.5 8.5v7"/></g><rect x="18.6" y="9.5" width="1.6" height="5" rx=".5" fill="#F3D2C2"/></svg> Tráiler', 'Desarraigo 20%']].map(([k, n, d]) => `<button type="button" class="seg seg2${st.alojamiento === k ? ' on' : ''}" data-aloj="${k}"><span>${n}</span><small>${d}</small></button>`).join('')}</div>
        <div class="tit" style="margin:18px 0 8px"><p class="k" style="margin:0">Horarios</p><span class="sub">${SS.fmtN(ab.reduce((s, x) => s + (x.b - x.a), 0) / 60)} h en total</span></div>
        ${st.tramos.length ? lineaTiempo(st.tramos, activo) : ''}
        <div class="tramos">${st.tramos.map((t, i) => { const x = ab[i]; return `<div class="tramo2${activo === i ? ' on' : ''}" data-fila="${i}">
          <button type="button" class="tipo-t ${t.tipo}" data-tipo="${i}" aria-label="Cambiar a ${(NOM_TR[SIG_TR[t.tipo] || 'viaje']).toLowerCase()}">${TIPO_TR[t.tipo] || TIPO_TR.trabajo}</button>
          <button type="button" class="hora-btn" data-hora="${i}" data-c="desde" aria-label="Desde ${t.desde}">${esc(t.desde)}</button>
          <span class="flecha" aria-hidden="true">→</span>
          <button type="button" class="hora-btn" data-hora="${i}" data-c="hasta" aria-label="Hasta ${t.hasta}">${esc(t.hasta)}${x && x.b > 1440 && aMin(t.hasta) !== 0 ? '<sup>+1</sup>' : ''}</button>
          <span class="dur num">${x ? SS.fmtN((x.b - x.a) / 60) + ' h' : ''}</span>
          <button type="button" class="btn-ic" data-quitar="${i}" aria-label="Quitar horario">${SS.ic.x}</button></div>`; }).join('') || '<p class="vacio" style="padding:14px">Sin horarios. Usá un atajo o agregá uno.</p>'}</div>
        <div class="chips" style="margin-top:10px"><button type="button" class="chip" data-agregar="trabajo">+ Trabajo</button><button type="button" class="chip" data-agregar="viaje">+ Viaje</button><button type="button" class="chip" data-agregar="descanso">+ Descanso</button>
          <span style="flex:1"></span><span class="atajos"><span class="sub">Atajos:</span><button type="button" class="chip" data-preset="dia">Día 08–20</button><button type="button" class="chip" data-preset="noche">Noche 20–08</button></span></div>
        <p class="sub" style="margin-top:8px">Los atajos cambian solo las horas de trabajo: los viajes quedan como están.</p>`}
        <label class="campo" style="margin-top:10px"><span>Nota (opcional)</span><input class="in" name="nota" maxlength="300" value="${esc(st.nota || '')}"></label>
      </section>`;
    }
    function derecha() {
      let cuerpo = '';
      try {
        if (st.clase === 'compensatorio') {
          const su = SS.sueldoMes(st.fecha.slice(0, 7));
          const dia = (su.basico + su.antiguedad + su.pazSocial + su.adicionalCampo) / 30;
          cuerpo = `<div class="lic-res comp-res"><b class="h">🏖️ Franco compensatorio</b>
            <div class="fila" style="margin-top:10px"><span>Valor de un día normal (sueldo fijo ÷ 30)</span><b class="num pos">${SS.fmtPesos(dia, true)}</b></div>
            <p class="sub">Ese valor ya está dentro de tu sueldo mensual: el día se cobra igual que si trabajaras, sin extras ni viandas, y no se suma aparte al total del mes.</p></div>`;
        } else if (st.clase === 'licencia') {
          const m = st.fecha.slice(0, 7), su = SS.sueldoMes(m), vl = SS.valorDiaLicencia(m);
          const fijoDia = (su.basico + su.antiguedad + su.pazSocial + su.adicionalCampo) / 30, pago = vl.valor > 0 ? vl.valor : fijoDia;
          cuerpo = `<div class="lic-res"><b class="h">🩺 Licencia · ${esc(st.lugar || 'Enfermedad')}</b>
            <div class="fila" style="margin-top:10px"><span>Se paga por día${vl.como === 'recibo' ? ' (tu recibo de ' + nombreMes(vl.ref).toLowerCase() + ', con aumentos)' : vl.como === 'promedio' ? ' (promedio de ' + vl.meses + (vl.meses === 1 ? ' mes' : ' meses') + ' ÷ 30)' : ''}</span><b class="num pos">${SS.fmtPesos(pago, true)}</b></div>
            <div class="fila"><span>Día no trabajado (sueldo fijo ÷ 30)</span><b class="num neg">− ${SS.fmtPesos(fijoDia, true)}</b></div>
            <div class="fila"><span><b>Este día suma</b></span><b class="num">${SS.fmtPesos(pago - fijoDia, true)}</b></div>
            ${/enfermedad|accidente/i.test(st.lugar || '') ? '<p class="sub" style="color:var(--bad)">Con licencia por enfermedad o accidente se pierde el presentismo del mes.</p>' : ''}
            <p class="sub">Como en el recibo: "Días enfermedad" o "Lic. por…" y "Días no trabajados p/lic.". No suma extras ni viandas. El valor sale solo de tus recibos: cuando subís uno con días de licencia, la app lo toma de ahí.</p></div>`;
        }
        else if (!st.tramos.length) cuerpo = '<p class="vacio">Agregá al menos un horario para ver cómo se liquida.</p>';
        else {
          const partes = SSMotor.partirTramos(st.fecha, st.tramos);
          const clase = SSMotor.claseEfectiva(st.fecha, st.clase, D.diagrama || [], (D.config || {}).feriados || []);
          const c = SSMotor.clasificarDia({ tramos: partes[st.fecha] || [], turno: st.turno, clase, alojamiento: st.alojamiento });
          c.alojamiento = st.alojamiento;
          // con los días de al lado se sabe si hubo descanso corto: así da lo mismo que en el calendario
          try {
            const cm = SS.calcularMes(SS.cortePago() > Number(st.fecha.slice(8)) || SS.cortePago() === 1 ? st.fecha.slice(0, 7) : SS.masMeses(st.fecha.slice(0, 7), 1), (D.dias || []).filter(d => d.fecha !== st.fecha).concat([Object.assign({}, r || {}, { fecha: st.fecha, tramos: st.tramos, turno: st.turno, clase: st.clase, alojamiento: st.alojamiento })]), true).dias.find(d => d.fecha === st.fecha);
            if (cm && Math.abs(cm.total - c.total) < 0.01) ['normales', 'normN', 'e50', 'e50n', 'e100', 'e100n', 'descanso50', 'sinDesc'].forEach(k => { c[k] = cm[k]; });
          } catch (_) { }
          const sueldo = SS.sueldoMes(st.fecha.slice(0, 7));
          const otros = Object.keys(partes).filter(x => x !== st.fecha);
          const horasOtros = otros.reduce((s, x) => s + partes[x].reduce((a, t) => a + (t.b - t.a), 0), 0);
          cuerpo = `<div class="mini mini-r">
              <div><b class="num">${SS.fmtN(c.normales)}</b><small>normales</small></div>
              <div class="m50"><b class="num">${SS.fmtN(c.e50 + c.e50n)}</b><small>al 50%</small></div>
              <div class="m100"><b class="num">${SS.fmtN(c.e100 + c.e100n)}</b><small>al 100%</small></div>
              <div class="mnoc"><b class="num">${SS.fmtN(c.e50n + c.e100n)}</b><small>nocturnas</small></div></div>
            <p class="explica">${explicacion(st, c)}</p>
            <div class="chips chips-ok" style="margin:0 0 12px">${Object.keys(VI_NOM).filter(k => c.viandas[k]).map(k => `<span class="chip">${SS.ic.check}${VI_NOM[k]}</span>`).join('') || '<span class="sub">Sin viandas</span>'}${c.viaje ? `<span class="chip">🚐 ${fmtH(c.viaje)} de viaje</span>` : ''}</div>
            ${sueldo.sinEscala ? '<p class="sub">⚠️ Falta el básico de tu categoría para este mes: los importes salen en $0.</p>' : ''}
            ${detalleLiquidacion(c, sueldo)}
            ${otros.length ? `<p class="sub" style="margin-top:10px">ℹ️ ${SS.fmtN(horasOtros)} h pasan la medianoche y se liquidan el ${esc(fechaLarga(otros[0]).toLowerCase())}.</p>` : ''}`;
        }
      } catch (e) { cuerpo = `<p class="err">${esc(e.message)}</p>`; }
      return `<section class="c g6 col cargar-der" aria-live="polite"><div class="tit"><span class="k k-acc">Así se liquida · ${esc(fechaLarga(st.fecha))}</span></div>${cuerpo}
        ${bonosHTML()}
        <div class="copiar al-pie"><button class="btn sec" data-copiar="n">Copiar a días siguientes</button><button class="btn sec" data-copiar="fin" ${finBloque() ? '' : 'disabled title="Este día no está en un bloque de trabajo de tu diagrama"'}>Copiar hasta fin de diagrama</button></div>
        <div class="acciones"><a class="btn sec" href="#calendario">Cancelar</a><button class="btn" data-guardar>${r ? 'Guardar cambios' : 'Guardar día'}</button></div>
        ${r ? '<button class="btn peligro ancho" style="margin-top:10px" data-borrar>Borrar este día</button>' : ''}</section>`;
    }
    // bonos del mes (desmontaje y productividad): se cargan desde el día y se pagan en el mes
    const BONO_N = { desmontaje: 'Montaje / desmontaje', productividad: 'Productividad' };
    function bonosHTML() {
      const m = st.fecha.slice(0, 7), bs = ((SS.D().perfil || {}).bonos || []).map((b, i) => Object.assign({ i }, b)).filter(b => b.mes === m);
      return `<div class="bonos-d"><div><span class="k">Bonos de ${esc(nombreMes(m).toLowerCase())}</span>
        <div class="chips">${bs.map(b => `<span class="chip">${esc(nomBono(b.tipo))} × ${SS.fmtN(b.cantidad)}<button type="button" class="chip-x" data-qbono="${b.i}" aria-label="Quitar bono">${SS.ic.x}</button></span>`).join('') || '<span class="sub">Sin bonos este mes</span>'}</div></div>
        <button type="button" class="btn sec chico" data-bono>+ Agregar bono</button></div>`;
    }
    function nomBono(t) { const u = /^u:/.test(t) && ((SS.D().perfil || {}).misBonos || []).find(x => 'u:' + x.id === t); return u ? u.nombre : BONO_N[t] || t; }
    async function guardarBonos(bonos) { SS.D().perfil = Object.assign({}, SS.D().perfil, await SS.api('guardarPerfil', { bonos })); }
    function agregarBono() {
      const cargados = (SS.D().perfil || {}).misBonos || [], mios = SS.bonosParaElegir(cargados);
      let tipo = mios.length ? 'u:' + (cargados[0] || mios[0]).id : 'desmontaje', cant = 1;
      const def = () => mios.find(x => 'u:' + x.id === tipo);
      const opciones = mios.map(b => ['u:' + b.id, b.nombre, b.como || (b.tramos && b.tramos.length ? 'Valor por ' + (b.unidad || 'unidad') + ' según tu tabla' : 'Valor fijo por ' + (b.unidad || 'unidad'))])
        .concat(Object.entries(BONO_N).map(([k, n]) => [k, n, k === 'productividad' ? 'Valor que carga el administrador' : 'Por cada montaje o desmontaje']));
      const campos = () => { const d = def(), et = SS.bonoPorEtapa(d); return d ? `${et || (d.tramos && d.tramos.length && !SS.montajePorDias(d)) ? `<label class="campo" style="margin-top:12px"><span>${et ? '¿Cuántas etapas se hicieron cada día? (entre los dos turnos)' : `¿Tenés las ${esc(d.unidad || 'unidades')} de cada día? (opcional)`}</span><input class="in" inputmode="text" name="bdias" maxlength="400" autocomplete="off" placeholder="${et ? 'Ej.: 10  8  9' : 'Ej.: 19,07  21,80  21,13'}"></label>
          <label class="bmitad"><input type="checkbox" name="bmitad"${/mitad/i.test(d.como || '') ? ' checked' : ''}> Mi turno cobra la mitad</label>` : ''}<label class="campo" style="margin-top:12px"><span>${SS.montajePorDias(d) ? 'Días que te pagan' : et ? 'Etapas que cobrás vos' : `Cantidad${d.unidad ? ' (' + esc(d.unidad) + ')' : ''}`}</span><input class="in num" inputmode="decimal" name="bcant" placeholder="${SS.montajePorDias(d) ? 'Ej.: 3' : et ? 'Ej.: 5' : 'Ej.: 81,1'}"></label>
          ${d.tramos && d.tramos.length ? `<label class="campo"><span>${esc(d.criterio || 'Promedio del mes')} (elige el valor de la tabla)</span><input class="in num" inputmode="decimal" name="bprom" placeholder="Si lo dejás vacío se usa la cantidad"></label>` : ''}
          <p class="sub bval" style="margin:0"></p>`
        : `<span class="k" style="display:block;margin:14px 0 8px">Cantidad</span><div class="stepper"><button type="button" class="fl" data-bc="-1" aria-label="Menos">−</button><b class="h" data-bcant>${cant}</b><button type="button" class="fl" data-bc="1" aria-label="Más">+</button></div>`; };
      const { h, cerrar } = SS.hoja(`<h2>Agregar bono</h2><p class="sub" style="margin-top:-6px">Se suma al sueldo de ${esc(nombreMes(st.fecha.slice(0, 7)).toLowerCase())}.</p>
        <span class="k" style="display:block;margin:12px 0 8px">Tipo de bono</span>
        <div class="arreglos">${opciones.map(([k, n, d]) => `<button type="button" class="arr${k === tipo ? ' on' : ''}" data-bt="${k}"><i></i><span><b>${esc(n)}</b><small>${esc(d)}</small></span></button>`).join('')}</div>
        <a class="lk" href="#perfil?nuevo=1" data-cerrar style="display:inline-block;margin-top:10px">${mios.length ? '¿Te pagan otro bono? Explicámelo' : 'Contame cómo te pagan los bonos'}</a>
        <div class="bcampos">${campos()}</div>
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Agregar</button></div>`);
      const calcular = () => { const d = def(), o = h.querySelector('.bval'); if (!d || !o) return; const c = SS.numAR(h.querySelector('[name=bcant]').value), pr = h.querySelector('[name=bprom]') ? SS.numAR(h.querySelector('[name=bprom]').value) : null;
        const vu = SSMotor.valorBono(d, pr != null ? pr : (c || 0)); o.textContent = c ? `${SS.fmtPesos(vu, true)} por ${SS.bonoPorEtapa(d) ? 'etapa' : d.unidad || 'unidad'} → ${SS.fmtPesos(c * vu)}` : ''; };
      // con las horas de cada día: el promedio elige el tramo y se paga el total (o la mitad, si se reparte entre dos turnos)
      const deDias = () => {
        const i = h.querySelector('[name=bdias]'); if (!i) return;
        const ns = (i.value.match(/\d+(?:[.,]\d+)?/g) || []).map(x => Number(x.replace(',', '.'))).filter(n => n > 0); if (!ns.length) return;
        const tot = ns.reduce((a, b) => a + b, 0), t = n => String(Math.round(n * 100) / 100).replace('.', ',');
        h.querySelector('[name=bcant]').value = t(h.querySelector('[name=bmitad]').checked ? tot / 2 : tot);
        const p = h.querySelector('[name=bprom]'); if (p) p.value = t(tot / ns.length);
      };
      h.addEventListener('input', e => { if (/^(bdias|bmitad)$/.test(e.target.name)) deDias(); calcular(); });
      h.addEventListener('click', e => {
        const t = e.target.closest('[data-bt]'); if (t) { tipo = t.dataset.bt; h.querySelectorAll('[data-bt]').forEach(x => x.classList.toggle('on', x === t)); h.querySelector('.bcampos').innerHTML = campos(); }
        const c = e.target.closest('[data-bc]'); if (c) { cant = Math.max(1, Math.min(99, cant + Number(c.dataset.bc))); h.querySelector('[data-bcant]').textContent = cant; }
      });
      h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
        let nuevo = { mes: st.fecha.slice(0, 7), tipo, cantidad: cant };
        if (def()) {
          const c = SS.numAR(h.querySelector('[name=bcant]').value); if (!c) throw new Error('Escribí la cantidad');
          const pr = h.querySelector('[name=bprom]') ? SS.numAR(h.querySelector('[name=bprom]').value) : null;
          nuevo = { mes: nuevo.mes, tipo, cantidad: c, promedio: pr == null ? '' : pr };
        }
        // una cuadrilla que no estaba en sus tablas se guarda con los valores estimados
        if (def() && !cargados.includes(def())) { const misBonos = cargados.concat([def()]); if (misBonos.length > 10) throw new Error('Tenés más de 10 bonos en Mi perfil. Borrá alguno que no uses y probá de nuevo.'); SS.D().perfil = Object.assign({}, SS.D().perfil, { misBonos }, await SS.api('guardarPerfil', { misBonos })); }
        // las etapas se pueden ir cargando día por día: se suman en un solo renglón del mes
        const hay = ((SS.D().perfil || {}).bonos || []).slice(), j = SS.bonoPorEtapa(def()) ? hay.findIndex(b => b.mes === nuevo.mes && b.tipo === tipo && !b.nota) : -1;
        if (j >= 0) hay[j] = Object.assign({}, hay[j], { cantidad: Math.round((hay[j].cantidad + nuevo.cantidad) * 100) / 100 }); else hay.push(nuevo);
        await guardarBonos(hay);
        cerrar(); SS.toast('Bono agregado'); repintar();
      });
    }
    const pintar = () => { cont.innerHTML = `<div class="grilla par">${izquierda()}${derecha()}</div>`; };
    const repintar = () => { const y = window.scrollY; pintar(); window.scrollTo(0, y); };
    pintar();

    // selector de hora propio: horas y cuartos de hora
    function abrirReloj(btn) {
      cerrarReloj();
      const i = +btn.dataset.hora, c = btn.dataset.c, [hh, mm] = st.tramos[i][c].split(':').map(Number);
      const pop = document.createElement('div'); pop.className = 'reloj-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Elegir hora');
      let h = hh, m = mm;
      const pintarPop = () => {
        pop.innerHTML = `<div class="reloj-cab"><b class="h">${pad(h)}:${pad(m)}</b><span class="sub">${c === 'desde' ? 'Desde' : 'Hasta'}</span></div>
          <p class="k">Hora</p><div class="reloj-h">${Array.from({ length: 24 }, (_, k) => `<button type="button" data-h="${k}" class="${k === h ? 'on' : ''}${k < 6 || k >= 21 ? ' noct' : ''}">${pad(k)}</button>`).join('')}</div>
          <p class="k">Minutos</p><div class="reloj-m">${[0, 15, 30, 45].map(k => `<button type="button" data-m="${k}" class="${k === m ? 'on' : ''}">:${pad(k)}</button>`).join('')}</div>
          <div class="acciones" style="margin-top:12px"><button type="button" class="btn sec chico" data-rc="0">Cancelar</button><button type="button" class="btn chico" data-rc="1">Listo</button></div>`;
      };
      pintarPop();
      const aplicar = () => { st.tramos[i][c] = pad(h) + ':' + pad(m); activo = i; cerrarReloj(); repintar(); };
      pop.addEventListener('click', e => {
        e.stopPropagation();
        const bh = e.target.closest('[data-h]'); if (bh) { h = +bh.dataset.h; pintarPop(); return; }
        const bm = e.target.closest('[data-m]'); if (bm) { m = +bm.dataset.m; aplicar(); return; }
        const rc = e.target.closest('[data-rc]'); if (rc) { if (rc.dataset.rc === '1') aplicar(); else cerrarReloj(); }
      });
      document.body.appendChild(pop);
      const rb = btn.getBoundingClientRect(), w = pop.offsetWidth, hgt = pop.offsetHeight;
      let top = rb.bottom + 6; if (top + hgt > innerHeight - 8) top = Math.max(8, rb.top - hgt - 6);
      pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, rb.left)) + 'px'; pop.style.top = top + 'px';
      setTimeout(() => document.addEventListener('click', cerrarFuera), 0);
      document.addEventListener('keydown', escReloj);
      const on = pop.querySelector('.reloj-h .on'); if (on) on.focus();
    }
    function cerrarFuera(e) { const p = document.querySelector('.reloj-pop'); if (p && !p.contains(e.target)) cerrarReloj(); }
    function escReloj(e) { if (e.key === 'Escape') cerrarReloj(); }
    function cerrarReloj() { const p = document.querySelector('.reloj-pop'); if (p) p.remove(); document.removeEventListener('click', cerrarFuera); document.removeEventListener('keydown', escReloj); }
    window.addEventListener('hashchange', cerrarReloj, { once: true });

    /** Atajo de turno: cambia solo las horas de trabajo y deja los viajes donde estaban (antes o después). */
    /** Al elegir Base o Pozo se cargan sus valores de referencia (se pueden cambiar después). */
    function aplicarTipo(clase, turno) {
      if (clase === 'licencia') { st.tramos = []; if (!LICENCIAS.includes(st.lugar)) st.lugar = 'Enfermedad'; st.alojamiento = 'casa'; return; }
      if (clase === 'compensatorio') { st.tramos = []; st.lugar = 'Franco compensatorio'; st.alojamiento = 'casa'; return; }
      if (st.lugar === 'Franco compensatorio') st.lugar = '';
      if (LICENCIAS.includes(st.lugar)) st.lugar = '';
      const d = DEF_TIPO[clase]; if (!d) return;
      st.turno = turno || d.turno || (st.turno === 'noche' ? 'noche' : 'dia'); st.alojamiento = d.alojamiento;
      if (d.lugar) st.lugar = d.lugar; else if ((st.lugar || '').trim().toLowerCase() === 'base') st.lugar = perfil.lugar && perfil.lugar.toLowerCase() !== 'base' ? perfil.lugar : '';
      st.tramos = JSON.parse(JSON.stringify(presets()[d.porTurno ? clase + '_' + st.turno : d.tramos]));
    }
    function aplicarPreset(turno) {
      const nuevos = JSON.parse(JSON.stringify(presets()[turno]));
      const idxT = st.tramos.map((t, i) => t.tipo === 'trabajo' ? i : -1).filter(i => i >= 0);
      let antes, despues;
      if (idxT.length) { antes = st.tramos.slice(0, idxT[0]).filter(t => t.tipo === 'viaje'); despues = st.tramos.slice(idxT[idxT.length - 1] + 1).filter(t => t.tipo === 'viaje'); }
      else { const ini = aMin(nuevos[0].desde); antes = st.tramos.filter(t => aMin(t.desde) < ini); despues = st.tramos.filter(t => aMin(t.desde) >= ini); }
      // los viajes se corren para quedar pegados al nuevo horario de trabajo (mismo largo)
      const dur = t => { const d = aMin(t.hasta) - aMin(t.desde); return d > 0 ? d : d + 1440; };
      let fin = aMin(nuevos[0].desde);
      antes = antes.reverse().map(t => { const d = dur(t), x = { desde: deMin(fin - d), hasta: deMin(fin), tipo: t.tipo }; fin -= d; return x; }).reverse();
      let ini = aMin(nuevos[nuevos.length - 1].hasta);
      despues = despues.map(t => { const d = dur(t), x = { desde: deMin(ini), hasta: deMin(ini + d), tipo: t.tipo }; ini += d; return x; });
      st.turno = turno; st.tramos = antes.concat(nuevos, despues);
    }

    cont.addEventListener('input', e => {
      const x = e.target;
      if (x.name === 'nota') st.nota = x.value;
      else if (x.name === 'lugar') st.lugar = x.value;
    });
    cont.addEventListener('change', e => {
      const x = e.target;
      if (x.name === 'lugar') { const l = lugares.find(z => z.nombre.toLowerCase() === x.value.trim().toLowerCase()); if (l && l.alojamiento && l.alojamiento !== st.alojamiento) { st.alojamiento = l.alojamiento; repintar(); } }
      if (x.name === 'fecha' && /^\d{4}-\d{2}-\d{2}$/.test(x.value)) location.hash = 'cargar?f=' + x.value;
    });
    cont.addEventListener('click', async e => {
      const b = e.target.closest('button, [data-tramo]'); if (!b) return;
      const ds = b.dataset;
      if (ds.hora) return abrirReloj(b);
      if (ds.dia) { location.hash = 'cargar?f=' + masDias(st.fecha, +ds.dia); return; }
      if (ds.tramo) { activo = +ds.tramo; repintar(); return; }
      if (ds.lic) { st.lugar = ds.lic; repintar(); return; }
      if (ds.clase) { if (st.clase !== ds.clase) { st.clase = ds.clase; aplicarTipo(ds.clase); activo = -1; horasDeTipo = true; } repintar(); }
      else if (ds.turno) { if (st.turno !== ds.turno) { st.turno = ds.turno; // en un día ya guardado solo cambia el turno: las horas cargadas quedan como están
        if ((!r || horasDeTipo) && (DEF_TIPO[st.clase] || {}).porTurno) { aplicarTipo(st.clase, ds.turno); activo = -1; } } repintar(); }
      else if (ds.aloj) { st.alojamiento = ds.aloj; repintar(); }
      else if (ds.tipo) { const t = st.tramos[+ds.tipo]; t.tipo = SIG_TR[t.tipo] || 'viaje'; repintar(); }
      else if (ds.quitar) { st.tramos.splice(+ds.quitar, 1); activo = -1; repintar(); }
      else if (ds.agregar) {
        // el bloque nuevo va en el primer hueco libre entre los horarios cargados, con ese horario; si no hay hueco, va al final (2 h)
        const ab = absolutos(st.tramos), hueco = ab.findIndex((x, i) => ab[i + 1] && ab[i + 1].a > x.b);
        if (hueco >= 0) { st.tramos.splice(hueco + 1, 0, { desde: deMin(ab[hueco].b), hasta: deMin(ab[hueco + 1].a), tipo: ds.agregar }); activo = hueco + 1; }
        else if (ab.length && ab[ab.length - 1].b % 1440 !== 0) {
          // sin hueco en el medio: va desde el último horario hasta las 00:00 (fin del día)
          const fin = ab[ab.length - 1].b; st.tramos.push({ desde: deMin(fin), hasta: deMin(Math.ceil(fin / 1440) * 1440), tipo: ds.agregar }); activo = st.tramos.length - 1;
        }
        else if (ab.length && ab[0].a % 1440 !== 0) {
          // el día termina a las 00:00: va desde las 00:00 hasta el primer horario
          st.tramos.unshift({ desde: '00:00', hasta: deMin(ab[0].a), tipo: ds.agregar }); activo = 0;
        }
        else { const u = st.tramos[st.tramos.length - 1], ini = u ? u.hasta : '08:00'; st.tramos.push({ desde: ini, hasta: deMin(aMin(ini) + 120), tipo: ds.agregar }); activo = st.tramos.length - 1; }
        repintar();
      }
      else if (ds.preset) { aplicarPreset(ds.preset); activo = -1; repintar(); }
      else if (ds.copiar) { copiar(ds.copiar); }
      else if ('bono' in ds) agregarBono();
      else if (ds.qbono) { await SS.conBoton(b, async () => { await guardarBonos(((SS.D().perfil || {}).bonos || []).filter((_, i) => i !== Number(ds.qbono))); repintar(); }, 'rojo'); }
      else if ('guardar' in ds) {
        if (!st.tramos.length && !SIN_HORAS.includes(st.clase)) return SS.toast('Agregá al menos un horario', true);
        await SS.conBoton(b, async () => {
          const datos = { fecha: st.fecha, turno: st.turno, clase: st.clase, lugar: (st.lugar || '').trim(), alojamiento: st.alojamiento, tramos: st.tramos.map(t => ({ desde: t.desde, hasta: t.hasta, tipo: t.tipo })), nota: st.nota };
          await SS.api('guardarDia', datos);
          const D2 = SS.D(); D2.dias = (D2.dias || []).filter(d => d.fecha !== st.fecha).concat([datos]).sort((a, b) => a.fecha.localeCompare(b.fecha));
          if (st.clase === 'compensatorio' && !(D2.francos || []).some(x => x.compensada === st.fecha)) {
            const fp = (D2.francos || []).filter(x => x.estado === 'pendiente').sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
            if (fp) { D2.francos = await SS.api('guardarFranco', { id: fp.id, fecha: fp.fecha, arreglo: fp.arreglo, compensada: st.fecha, nota: fp.nota || '' }); SS.toast('Compensatorio guardado: se usó el franco del ' + fechaCorta(fp.fecha)); SS.estado.mes = st.fecha.slice(0, 7); SS.estado.diaSel = st.fecha; location.hash = 'calendario'; return; }
          }
          // subir en tu franco (ej.: la subida de noche el día antes del diagrama) se paga al 100%, pero no deja un franco a favor
          if (st.clase !== 'subida' && SSMotor.claseEfectiva(st.fecha, st.clase, D.diagrama || [], []) === 'franco_trabajado' && !(D2.francos || []).some(x => x.fecha === st.fecha)) {
            SS.toast('Día guardado. Ahora contanos cómo te lo compensan.');
            location.hash = 'francos?nuevo=1&f=' + st.fecha; return;
          }
          SS.toast('Día guardado'); SS.estado.mes = st.fecha.slice(0, 7); SS.estado.diaSel = st.fecha; location.hash = 'calendario';
        });
      } else if ('borrar' in ds) {
        if (!await SS.confirmar('Borrar día', 'Se borran los horarios cargados del ' + fechaCorta(f) + '.', 'Borrar', true)) return;
        await SS.conBoton(b, async () => { await SS.api('borrarDia', f); const D2 = SS.D(); D2.dias = (D2.dias || []).filter(d => d.fecha !== f); SS.toast('Día borrado'); location.hash = 'calendario'; });
      }
    });
  };

  // ================= FRANCOS TRABAJADOS =================
  const ARREGLOS = { pago_100: 'Se paga al 100%', franco_compensatorio: 'Franco compensatorio', pago_y_franco: 'Pago al 100% y franco' };
  const ARR_DESC = { pago_y_franco: 'Cobrás las horas al 100% y además generás un día', franco_compensatorio: 'Te devuelven el día más adelante', pago_100: 'Te pagan al 100% y no generás día' };
  SS.pantallas.francos = (p) => {
    const D = SS.D(), fr = (D.francos || []).slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
    const pend = fr.filter(f => f.estado === 'pendiente'), tomados = fr.filter(f => f.estado === 'compensado'), pagados = fr.filter(f => f.estado !== 'pendiente' && f.estado !== 'compensado');
    const borrados = ((D.perfil || {}).francosBorrados || []).slice().sort((a, b) => (b.borrado || '').localeCompare(a.borrado || ''));
    const DSEM = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const dsem = f => DSEM[new Date(f + 'T12:00:00').getDay()];
    const detalle = f => { const d = (D.dias || []).find(x => x.fecha === f.fecha); if (!d) return '';
      const hs = absolutos(d.tramos || []).reduce((s, x) => s + (x.b - x.a), 0) / 60;
      return [d.lugar, 'turno ' + (d.turno === 'noche' ? 'noche' : 'día'), SS.fmtN(hs) + ' h al 100%'].filter(Boolean).join(' · '); };
    const fila = (f, tipo) => {
      const est = tipo === 'pend' ? '<span class="frx-est gen">A favor</span>' : tipo === 'tom' ? '<span class="frx-est tom">Día tomado</span>' : '<span class="frx-est pag">Pagado</span>';
      const sub = tipo === 'tom' && f.compensada ? `Te lo tomaste el <b>${dsem(f.compensada).toLowerCase()} ${fechaCorta(f.compensada)}</b>` : esc(ARREGLOS[f.arreglo] || f.arreglo);
      return `<div class="frx-f ${tipo}"><div class="frx-fecha"><b class="h">${f.fecha.slice(8)}</b><small>${MES_C[Number(f.fecha.slice(5, 7)) - 1]} ${f.fecha.slice(2, 4)}</small></div>
        <div class="frx-txt"><b>${dsem(f.fecha)} ${fechaCorta(f.fecha)}</b><small>${sub}</small>${detalle(f) ? `<small class="frx-det">${esc(detalle(f))}</small>` : ''}</div>
        ${est}<div class="frx-acc"><button class="btn-ic" data-editar="${f.id}" aria-label="Editar">${SS.ic.lapiz}</button><button class="btn-ic borrar-r" data-eliminar="${f.id}" aria-label="Eliminar">${SS.ic.basura}</button></div></div>`;
    };
    const grupo = (tit, sub, lista, tipo, vacio, extra) => `<section class="c g12 frx-g ${tipo}"><div class="tit"><span class="k">${tit} <span class="frx-n">${lista.length}</span></span><span class="sub">${sub}</span></div>
        ${lista.length ? `<div class="frx-lista">${lista.map(f => fila(f, tipo)).join('')}</div>` : `<p class="vacio">${vacio}</p>`}${extra || ''}</section>`;
    const v = SS.pintar('francos', 'Francos trabajados', pend.length + (pend.length === 1 ? ' franco a favor' : ' francos a favor'), `<div id="frc"></div>`);
    const cont = v.querySelector('#frc');
    const pintar = () => { cont.innerHTML = `<div class="grilla">
      <section class="c g12 frx-res">
        <div class="frx-kpis">
          <div class="frx-k gen"><b class="h">${pend.length}</b><span>A favor</span><small>Días que te deben</small></div>
          <div class="frx-k tom"><b class="h">${tomados.length}</b><span>Tomados</span><small>Ya los usaste</small></div>
          <div class="frx-k pag"><b class="h">${pagados.length}</b><span>Pagados</span><small>Cobrados al 100%, sin día</small></div>
          <div class="frx-k"><b class="h">${fr.length}</b><span>Trabajados</span><small>Francos que trabajaste</small></div>
        </div>
        <div class="frx-como"><b>¿Cómo funciona?</b>
          <ol><li><span>1</span><div>Cuando trabajás en tu franco, cargalo en <a href="#cargar">Cargar día</a> como <b>Franco trabajado</b>: las horas van al 100%.</div></li>
          <li><span>2</span><div>Elegís el arreglo: <b>Pago al 100% y franco</b> o <b>Franco compensatorio</b> te dejan un día <b class="c-gen">a favor</b>; <b>Se paga al 100%</b> queda como <b class="c-pag">pagado</b>.</div></li>
          <li><span>3</span><div>El día que te lo tomás, cargalo como <b>Compensatorio</b> en Cargar día. Se descuenta el más viejo y pasa a <b class="c-tom">día tomado</b>.</div></li></ol></div>
      </section>
      <div class="g12 frx-cols">
      ${grupo('A favor', 'Te los tienen que dar', pend, 'pend', 'No tenés francos a favor.', pend.length ? '<button class="btn sec ancho tomar" data-tomar style="margin-top:12px">Marcar un franco como tomado</button>' : '')}
      ${grupo('Tomados', 'Días que ya te tomaste', tomados, 'tom', 'Todavía no te tomaste ninguno.')}
      ${grupo('Pagados', 'Te los pagaron al 100%, sin día a favor', pagados, 'pag', 'No hay francos pagados sin día.')}
      </div>
      <section class="c g12 frx-g borr"><div class="tit"><span class="k">Eliminados <span class="frx-n">${borrados.length}</span></span><span class="sub">Si eliminaste uno por error, revertilo</span></div>
        ${borrados.length ? `<div class="frx-lista">${borrados.map((f, i) => `<div class="frx-f borr"><div class="frx-fecha"><b class="h">${f.fecha.slice(8)}</b><small>${MES_C[Number(f.fecha.slice(5, 7)) - 1]} ${f.fecha.slice(2, 4)}</small></div><div class="frx-txt"><b>${dsem(f.fecha)} ${fechaCorta(f.fecha)}</b><small>${esc(ARREGLOS[f.arreglo] || f.arreglo)}${f.borrado ? ' · eliminado el ' + fechaCorta(f.borrado) : ''}</small></div><span></span><button class="btn sec chico" data-revertir="${i}">Revertir</button></div>`).join('')}</div>` : '<p class="vacio">No eliminaste ningún franco.</p>'}</section>
    </div>`; };
    pintar();
    const editar = (f) => {
      const nuevoF = !f.id;
      const { h, cerrar } = SS.hoja(`<h2>${nuevoF ? '¿Cómo te compensan este franco?' : 'Editar franco trabajado'}</h2>
        ${nuevoF ? `<p class="sub" style="margin-top:-6px">Trabajaste el ${esc(fechaLarga(f.fecha).toLowerCase())}, que era tu franco.</p>` : `<label class="campo"><span>Día trabajado (era franco)</span><input class="in" type="date" name="fecha" value="${f.fecha}"></label>`}
        <div class="arreglos">${['pago_y_franco', 'franco_compensatorio', 'pago_100'].map(k => `<button type="button" class="arr${f.arreglo === k ? ' on' : ''}" data-arr="${k}" aria-pressed="${f.arreglo === k}"><i></i><span><b>${esc(ARREGLOS[k])}</b><small>${esc(ARR_DESC[k])}</small></span></button>`).join('')}</div>
        ${nuevoF ? '' : `<label class="campo" style="margin-top:12px"><span>Día que tomaste el franco (si ya lo tomaste)</span><input class="in" type="date" name="compensada" value="${f.compensada || ''}"></label>`}
        <label class="campo"${nuevoF ? ' style="margin-top:12px"' : ''}><span>Nota</span><input class="in" name="nota" maxlength="200" value="${esc(f.nota || '')}"></label>
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
      let arreglo = f.arreglo;
      h.addEventListener('click', e => { const a = e.target.closest('[data-arr]'); if (a) { arreglo = a.dataset.arr; h.querySelectorAll('[data-arr]').forEach(x => { x.classList.toggle('on', x === a); x.setAttribute('aria-pressed', x === a); }); } });
      h.querySelector('[data-ok]').onclick = e => SS.conBoton(e.currentTarget, async () => {
        const q = n => { const x = h.querySelector(`[name=${n}]`); return x ? x.value : ''; };
        SS.D().francos = await SS.api('guardarFranco', { id: f.id, fecha: nuevoF ? f.fecha : q('fecha'), arreglo, compensada: nuevoF ? '' : q('compensada'), nota: q('nota') });
        cerrar(); SS.toast('Guardado'); location.hash = 'francos'; SS.ir();
      });
    };
    const guardarBorrados = async lista => { const pf = await SS.api('guardarPerfil', { francosBorrados: lista.slice(0, 30) }); SS.D().perfil = Object.assign({}, SS.D().perfil, pf && pf.francosBorrados ? pf : { francosBorrados: lista.slice(0, 30) }); };
    cont.addEventListener('click', async e => {
      const b = e.target.closest('[data-editar]'); if (b) return editar(fr.find(x => String(x.id) === b.dataset.editar));
      if (e.target.closest('[data-tomar]')) {
        const { h, cerrar } = SS.hoja(`<h2>Marcar un franco como tomado</h2>
          <label class="campo"><span>¿Cuál franco usaste?</span><select class="in" name="cual">${pend.slice().reverse().map(f => `<option value="${f.id}">Trabajado el ${fechaCorta(f.fecha)}</option>`).join('')}</select></label>
          <label class="campo"><span>Día que lo tomaste</span><input class="in" type="date" name="cuando" value="${hoyISO()}"></label>
          <p class="sub">También podés cargarlo en Cargar día como <b>Compensatorio</b>: se marca solo.</p>
          <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
          const f = pend.find(x => String(x.id) === h.querySelector('[name=cual]').value);
          SS.D().francos = await SS.api('guardarFranco', { id: f.id, fecha: f.fecha, arreglo: f.arreglo, compensada: h.querySelector('[name=cuando]').value, nota: f.nota || '' });
          cerrar(); SS.toast('Franco marcado como tomado'); SS.ir();
        });
        return;
      }
      const el = e.target.closest('[data-eliminar]');
      if (el) {
        const f = fr.find(x => String(x.id) === el.dataset.eliminar); if (!f) return;
        if (!await SS.confirmar('Eliminar franco trabajado', 'Se elimina el del ' + fechaCorta(f.fecha) + '. Queda en "Eliminados" por si querés revertirlo.', 'Eliminar', true)) return;
        return SS.conBoton(el, async () => {
          SS.D().francos = await SS.api('borrarFranco', f.id);
          await guardarBorrados([{ fecha: f.fecha, arreglo: f.arreglo, compensada: f.compensada || '', nota: f.nota || '', borrado: hoyISO() }].concat(borrados));
          SS.toast('Franco eliminado'); SS.ir();
        });
      }
      const rv = e.target.closest('[data-revertir]');
      if (rv) {
        const f = borrados[Number(rv.dataset.revertir)]; if (!f) return;
        return SS.conBoton(rv, async () => {
          SS.D().francos = await SS.api('guardarFranco', { fecha: f.fecha, arreglo: f.arreglo, compensada: f.compensada || '', nota: f.nota || '' });
          await guardarBorrados(borrados.filter(x => x !== f));
          SS.toast('Franco recuperado'); SS.ir();
        });
      }
    });
    // viene de Cargar día con un franco trabajado nuevo: se pregunta el arreglo
    if (p.nuevo && /^\d{4}-\d{2}-\d{2}$/.test(p.f || '') && !fr.some(x => x.fecha === p.f)) setTimeout(() => editar({ fecha: p.f, arreglo: 'pago_y_franco', compensada: '', nota: '' }), 60);
  };

  // ================= DIAGRAMA =================
  SS.pantallas.diagrama = () => {
    const D = SS.D(), hist = D.diagrama || [], hoy = hoyISO();
    const vig = hist.filter(h => h.desde <= hoy).slice(-1)[0] || hist[0];
    let bloques = vig ? JSON.parse(JSON.stringify(vig.bloques)).map(b => b.tipo === 'franco' ? b : { tipo: 'trabajo', dias: b.dias, turno: b.turno || (['dia', 'noche', 'base'].includes(b.tipo) ? b.tipo : 'dia') })
      : [{ tipo: 'trabajo', dias: 14, turno: 'dia' }, { tipo: 'franco', dias: 7 }, { tipo: 'trabajo', dias: 14, turno: 'noche' }, { tipo: 'franco', dias: 7 }];
    let desde = vig ? vig.desde : hoy;
    const eneroAntes = d => d.slice(0, 4) + '-01-01' < d ? d.slice(0, 4) + '-01-01' : (Number(d.slice(0, 4)) - 1) + '-01-01';
    let atrasF = eneroAntes(desde);
    const hor = SS.horarios();
    const v = SS.pintar('diagrama', 'Mi diagrama', 'Se repite sin fin', '<div id="dg"></div>');
    const cont = v.querySelector('#dg');
    /** Los n tramos que quedan justo antes de `d` si el diagrama del formulario se repite hacia atrás. */
    const antes = (d, n) => {
      const h = [{ desde: masDias(d, -420), bloques }], out = []; let f = masDias(d, -1), cur = null, fin = f, ini = f;
      for (let i = 0; i < 400 && out.length < n; i++, f = masDias(f, -1)) {
        const t = SSMotor.tipoDelDia(f, h), k = !t ? '' : t.tipo === 'franco' ? 'franco' : t.turno === 'noche' ? 'noche' : t.turno === 'base' ? 'base' : 'día';
        if (cur === null) cur = k;
        if (k !== cur) { out.push(fechaCorta(ini).slice(0, 5) + ' al ' + fechaCorta(fin).slice(0, 5) + ' ' + cur); cur = k; fin = f; }
        ini = f;
      }
      return out;
    };
    const pintar = () => {
      const ciclo = bloques.reduce((s, b) => s + (Number(b.dias) || 0), 0);
      const prueba = [{ desde, bloques }];
      const kind = b => b.tipo === 'franco' ? 'franco' : b.turno || 'dia';
      const KN = { dia: 'Turno día', noche: 'Turno noche', base: 'Base', franco: 'Franco' }, KC = { dia: 'k-dia', noche: 'k-noche', base: 'k-dia', franco: 'k-franco' };
      // 6 semanas desde el lunes de esta semana, con los colores del calendario
      const lun = masDias(hoy, -((new Date(hoy + 'T12:00:00').getDay() + 6) % 7));
      const sem = Array.from({ length: 42 }, (_, i) => { const f = masDias(lun, i), t = SSMotor.tipoDelDia(f, prueba);
        const k = !t || f < desde ? 'k-nada' : t.tipo === 'franco' ? 'k-franco' : t.turno === 'noche' ? 'k-noche' : 'k-dia';
        const hh = t && t.tipo === 'trabajo' && f >= desde && t.turno !== 'base' ? hor[t.turno === 'noche' ? 'noche' : 'dia'] : null;
        const nota = hh && t.primero ? (t.turno === 'noche' ? 'entra ' : 'sale ') + hh.sale : hh && t.ultimo ? 'llega ' + hh.llega : '';
        return `<span class="${k}${f === hoy ? ' hoy' : ''}${nota ? ' marca' : ''}" title="${esc(fechaLarga(f) + (nota ? ' · ' + nota : ''))}">${Number(f.slice(8))}${nota ? `<small><em class="solo-web">${esc(nota.split(' ')[0])} </em>${esc(nota.split(' ')[1])}</small>` : ''}</span>`; }).join('');
      // próximo ingreso: el primer día de bloque de trabajo desde hoy
      let prox = null;
      for (let i = 0; i < 120 && !prox; i++) { const f = masDias(hoy, i), t = SSMotor.tipoDelDia(f, prueba); if (t && t.tipo === 'trabajo' && t.primero && f >= desde) prox = { f, t }; }
      const proxTxt = prox ? `<div class="prox-ing"><span class="k">Próximo ingreso</span><b class="h">${esc(fechaLarga(prox.f))}</b><span>${prox.t.turno === 'noche' ? 'Turno noche · entrás ' + esc(hor.noche.sale) + ' (jornada ' + esc(hor.noche.ini) + ' a ' + esc(hor.noche.fin) + ')' : prox.t.turno === 'base' ? 'Base' : 'Turno día · salís ' + esc(hor.dia.sale) + ' (jornada ' + esc(hor.dia.ini) + ' a ' + esc(hor.dia.fin) + ')'}</span></div>` : '';
      const campoH = (t, k, n) => `<label class="hfila"><span>${n}</span><input class="in num" inputmode="numeric" maxlength="5" placeholder="hh:mm" data-hor="${t}.${k}" value="${esc(hor[t][k])}" aria-label="${n}"></label>`;
      const t0 = bloques[0];
      cont.innerHTML = `<div class="grilla">
        <section class="c g7 col"><div class="tit"><span class="k">Ciclo de ${ciclo} días</span><span class="sub">Rotativo · se repite solo todos los meses y años</span></div>
        <div class="bloques">${bloques.map((b, i) => `<div class="bloque ${KC[kind(b)]}">
          <span class="num-b">${i + 1}</span>
          <select class="in" data-b="${i}" data-c="kind" aria-label="Tipo de bloque">${Object.keys(KN).map(k => `<option value="${k}" ${kind(b) === k ? 'selected' : ''}>${KN[k]}</option>`).join('')}</select>
          <span class="paso"><button type="button" data-paso="${i}:-1" aria-label="Restar un día">−</button><input class="num" type="number" min="1" max="60" data-b="${i}" data-c="dias" value="${b.dias}" aria-label="Días"><button type="button" data-paso="${i}:1" aria-label="Sumar un día">+</button></span>
          <span class="sub">días</span>
          <button class="btn-ic" data-quitar="${i}" aria-label="Quitar bloque">${SS.ic.x}</button></div>`).join('')}</div>
        <div class="ciclo-barra" aria-hidden="true">${bloques.map(b => `<i class="${KC[kind(b)]}" style="flex:${Number(b.dias) || 1}"></i>`).join('')}</div>
        <div class="chips" style="margin-top:14px"><button class="chip" data-mas="trabajo">+ Agregar trabajo</button><button class="chip" data-mas="franco">+ Agregar franco</button>
          <span style="flex:1"></span><span class="sub" style="align-self:center">Modelos:</span><button class="chip" data-tpl="14x7">14×7 día/noche</button><button class="chip" data-tpl="7x7">7×7</button><button class="chip" data-tpl="base">Base L a V</button></div>
        <div class="vig-desde"><span>Vigente desde</span><input class="in" type="date" name="desde" value="${desde}" aria-label="Rige desde"><span class="sub" style="flex-basis:100%">Empieza con <b>${t0 ? esc(KN[kind(t0)].toLowerCase()) : '—'}</b>. Los días anteriores siguen con el diagrama que tenían.</span></div>
        <div class="dg-atras"><b>Repetir hacia atrás</b><span class="sub">Armá arriba el diagrama y el "Vigente desde" para que coincidan con los días que ya cargaste. Después elegí hasta qué fecha repetirlo hacia atrás: el ciclo sigue para atrás desde ese día, sin cortes.</span>
          <div class="dg-atras-f"><label class="campo"><span>Hasta</span><input class="in" type="date" name="atras" value="${esc(atrasF < desde ? atrasF : eneroAntes(desde))}" max="${esc(masDias(desde, -1))}"></label><button type="button" class="btn sec" data-atras>Repetir hacia atrás</button></div>
          <div class="dg-atras-p sub">${(() => { const ant = antes(desde, 3); return ant.length ? 'Antes del ' + fechaCorta(desde) + ' queda: ' + ant.map(x => esc(x)).join(' · ') + '…' : ''; })()}</div></div>
        <button class="btn ancho al-pie" style="margin-top:16px" data-guardar>Guardar diagrama</button></section>
        <section class="c g5 col"><div class="tit"><span class="k">Así quedan las próximas 6 semanas</span></div>
          ${proxTxt}
          <div class="sem6"><b>L</b><b>M</b><b>M</b><b>J</b><b>V</b><b>S</b><b>D</b>${sem}</div>
          <div class="ley-w" style="margin-top:12px"><span><i class="lc k-dia"></i>Turno día</span><span><i class="lc k-noche"></i>Turno noche</span><span><i class="lc k-franco"></i>Franco</span></div>
          <p class="k" style="margin:20px 0 4px">Historial</p>
          ${hist.length ? hist.slice().reverse().map(h => `<div class="fila"><span><b>${esc(h.bloques.map(b => b.dias + ' ' + (b.tipo === 'franco' ? 'franco' : b.turno === 'noche' ? 'noche' : b.turno === 'base' ? 'base' : 'día')).join(' / '))}</b><br><small class="sub">desde ${fechaCorta(h.desde)}</small></span>
            <span style="display:flex;align-items:center;gap:8px">${vig && h.desde === vig.desde ? '<span class="pill p-vig">Vigente</span>' : (() => { const sig = hist[hist.indexOf(h) + 1]; return sig && JSON.stringify(sig.bloques) === JSON.stringify(h.bloques); })() ? '<span class="pill p-vig">Repetido</span>' : h.desde > hoy ? '<span class="pill p-pend">Futuro</span>' : '<span class="pill p-cob">Cerrado</span>'}${hist.length > 1 ? `<button class="btn-ic" data-borrar="${h.desde}" aria-label="Borrar">${SS.ic.basura}</button>` : ''}</span></div>`).join('') : '<p class="sub">Todavía no guardaste ningún diagrama.</p>'}
        </section>
        <section class="c g6 hor-c k-dia"><div class="tit"><span class="k">Horario día</span><span class="sub">Lo usa Cargar día para los horarios por defecto</span></div>
          ${campoH('dia', 'sale', '1.º día sale')}${campoH('dia', 'ini', 'Jornada desde')}${campoH('dia', 'fin', 'Jornada hasta')}${campoH('dia', 'llega', 'Último día llega')}</section>
        <section class="c g6 hor-c k-noche"><div class="tit"><span class="k">Horario noche</span><span class="sub">Lo usa Cargar día para los horarios por defecto</span></div>
          ${campoH('noche', 'sale', 'Entra (día de subida)')}${campoH('noche', 'ini', 'Jornada desde')}${campoH('noche', 'fin', 'Jornada hasta')}${campoH('noche', 'llega', 'Último día llega')}</section></div>`;
    };
    pintar();
    cont.addEventListener('change', e => {
      const x = e.target;
      if (x.dataset.hor) { const [t, k] = x.dataset.hor.split('.'); const m = String(x.value).trim().match(/^(\d{1,2})(?::?(\d{2}))?$/); if (m && +m[1] < 24 && +(m[2] || 0) < 60) hor[t][k] = pad(+m[1]) + ':' + pad(+(m[2] || 0)); else SS.toast('Escribí la hora como 05:00', true); pintar(); return; }
      if (x.dataset.b && x.dataset.c === 'kind') { const b = bloques[+x.dataset.b]; if (x.value === 'franco') { b.tipo = 'franco'; delete b.turno; } else { b.tipo = 'trabajo'; b.turno = x.value; } pintar(); return; }
      if (x.dataset.b) { const b = bloques[+x.dataset.b]; if (x.dataset.c === 'dias') b.dias = Math.max(1, Math.min(60, Number(x.value) || 1)); else if (x.dataset.c === 'tipo') { b.tipo = x.value; if (x.value === 'franco') delete b.turno; else b.turno = b.turno || 'dia'; } else b.turno = x.value; pintar(); }
      if (x.name === 'desde' && x.value) { desde = x.value; pintar(); }
      if (x.name === 'atras' && x.value) atrasF = x.value;
    });
    cont.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.paso) { const [i, d] = b.dataset.paso.split(':').map(Number); bloques[i].dias = Math.max(1, Math.min(60, (Number(bloques[i].dias) || 1) + d)); pintar(); return; }
      if (b.dataset.quitar) { bloques.splice(+b.dataset.quitar, 1); pintar(); }
      else if (b.dataset.mas) { bloques.push(b.dataset.mas === 'franco' ? { tipo: 'franco', dias: 7 } : { tipo: 'trabajo', dias: 14, turno: 'dia' }); pintar(); }
      else if (b.dataset.tpl) {
        bloques = { '14x7': [{ tipo: 'trabajo', dias: 14, turno: 'dia' }, { tipo: 'franco', dias: 7 }, { tipo: 'trabajo', dias: 14, turno: 'noche' }, { tipo: 'franco', dias: 7 }],
          '7x7': [{ tipo: 'trabajo', dias: 7, turno: 'dia' }, { tipo: 'franco', dias: 7 }], base: [{ tipo: 'trabajo', dias: 5, turno: 'base' }, { tipo: 'franco', dias: 2 }] }[b.dataset.tpl]; pintar();
      } else if ('guardar' in b.dataset) {
        await SS.conBoton(b, async () => { localStorage.setItem('ss-horarios', JSON.stringify(hor)); try { const pf = await SS.api('guardarPerfil', { horarios: hor }); SS.D().perfil = Object.assign({}, pf, pf && pf.horarios ? {} : { horarios: hor }); } catch (_) { SS.D().perfil = Object.assign({}, SS.D().perfil, { horarios: hor }); } SS.D().diagrama = await SS.api('guardarDiagrama', desde, bloques); SS.toast('Diagrama guardado'); pintar(); SS.ir(); });
      } else if ('atras' in b.dataset) {
        const ini = (cont.querySelector('[name=atras]') || {}).value || atrasF;
        if (!ini || ini >= desde) { SS.toast('Elegí una fecha anterior al ' + fechaCorta(desde), true); return; }
        const cic = bloques.reduce((t, x) => t + (Number(x.dias) || 0), 0);
        if (!cic || !bloques.some(x => x.tipo === 'franco')) { SS.toast('El diagrama necesita al menos un bloque de franco', true); return; }
        const dias = Math.round((new Date(desde + 'T12:00:00') - new Date(ini + 'T12:00:00')) / 864e5);
        const nuevo = masDias(desde, -Math.ceil(dias / cic) * cic);
        const pisa = hist.filter(h => h.desde >= nuevo && h.desde < desde);
        const ant = antes(desde, 3);
        if (!await SS.confirmar('Repetir hacia atrás', 'El diagrama de arriba, vigente desde el ' + fechaCorta(desde) + ', se repite hacia atrás hasta el ' + fechaCorta(ini) + '. Antes del ' + fechaCorta(desde) + ' queda: ' + ant.join(' · ') + '… Los días que ya cargaste no cambian.' + (pisa.length ? ' Se reemplaza' + (pisa.length === 1 ? ' el diagrama anterior que regía' : 'n los ' + pisa.length + ' diagramas anteriores que regían') + ' en esas fechas.' : ''), 'Repetir')) return;
        await SS.conBoton(b, async () => {
          await SS.api('guardarDiagrama', desde, bloques);
          let h = await SS.api('guardarDiagrama', nuevo, bloques);
          for (const x of pisa) if (x.desde !== nuevo) h = await SS.api('borrarDiagrama', x.desde);
          SS.D().diagrama = h; SS.toast('Diagrama repetido hacia atrás'); SS.ir();
        });
      } else if (b.dataset.borrar) {
        if (!await SS.confirmar('Borrar diagrama', 'Se borra el diagrama que regía desde el ' + fechaCorta(b.dataset.borrar) + '.', 'Borrar', true)) return;
        await SS.conBoton(b, async () => { SS.D().diagrama = await SS.api('borrarDiagrama', b.dataset.borrar); SS.ir(); });
      }
    });
  };
})();
