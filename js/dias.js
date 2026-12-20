/* Spartan Salary · calendario, carga de días, francos trabajados, diagrama y vacaciones. */
(function () {
  'use strict';
  const SS = window.SS, { esc, fmtH, nombreMes, hoyISO, masDias, fechaLarga, fechaCorta, pad, diasDelMes } = SS;

  // ================= CALENDARIO =================
  SS.pantallas.calendario = async () => {
    const mes = SS.estado.mes || SS.mesISO();
    const v = SS.pintar('calendario', 'Calendario', nombreMes(mes), SS.mesbarHTML(mes) + '<div id="calc"><div class="esqueleto" style="height:340px"></div></div>');
    SS.conectarMesbar(v, () => SS.estado.mes || SS.mesISO(), m => { SS.estado.mes = m; SS.ir(); });
    try { await SS.diasDeMeses([mes, SS.masMeses(mes, -1)]); } catch (e) { SS.toast(e.message, true); }
    const cont = document.getElementById('calc'); if (!cont) return;
    pintarCal(cont, mes);
  };
  function pintarCal(cont, mes) {
    const D = SS.D(), hoy = hoyISO();
    const { dias: clas, liquidacion: L } = SS.calcularMes(mes);
    const porFecha = {}; clas.forEach(d => porFecha[d.fecha] = d);
    const reg = {}; (D.dias || []).forEach(d => reg[d.fecha] = d);
    const primero = new Date(mes + '-01T12:00:00').getDay(), n = diasDelMes(mes);
    let celdas = ['D', 'L', 'M', 'M', 'J', 'V', 'S'].map(d => `<div class="dn" aria-hidden="true">${d}</div>`).join('');
    for (let i = 0; i < primero; i++) celdas += '<button class="vacio-d" tabindex="-1" aria-hidden="true"></button>';
    for (let d = 1; d <= n; d++) {
      const f = mes + '-' + pad(d), t = SS.tipoDia(f), c = porFecha[f], fer = SS.feriadoDe(f), vac = SS.vacacionesEn(f);
      const cls = [];
      if (vac) cls.push('t-vac'); else if (c && c.total > 0) cls.push('t-trab'); else if (t && t.tipo === 'franco') cls.push('t-franco'); else if (t && t.tipo === 'trabajo' && f > hoy) cls.push('t-plan');
      if (f === hoy) cls.push('hoy'); if (fer) cls.push('fer'); if (t && t.primero && t.tipo === 'trabajo') cls.push('sub-mk');
      const et = vac ? 'Vac' : c && c.total ? fmtH(c.total).replace(' h', 'h') : t ? (t.tipo === 'franco' ? 'Franco' : t.turno === 'noche' ? 'Noche' : t.turno === 'base' ? 'Base' : 'Día') : '';
      const desc = fechaLarga(f) + (fer ? ', feriado ' + fer.nombre : '') + (c && c.total ? ', ' + fmtH(c.total) + ' cargadas' : t ? ', ' + (t.tipo === 'franco' ? 'franco' : 'turno ' + t.turno) : '');
      celdas += `<button class="${cls.join(' ')}" data-f="${f}" aria-label="${esc(desc)}">${d}<small>${esc(et)}</small></button>`;
    }
    cont.innerHTML = `<div class="grilla"><section class="c g7"><div class="cal" role="grid">${celdas}</div>
      <div class="leyenda"><span><i class="pt" style="background:var(--ok)"></i>Trabajado</span><span><i class="pt" style="border:1px dashed var(--ok)"></i>Por trabajar</span><span><i class="pt" style="background:var(--franco)"></i>Franco</span>
      <span><i class="pt" style="background:var(--vac)"></i>Vacaciones</span><span><i class="pt" style="background:var(--fer);border-radius:5px"></i>Feriado</span><span style="color:var(--acc)">▲ Subida</span></div></section>
      <section class="c g5"><div class="tit"><h3>Resumen del mes</h3></div>
        <div class="fila"><span>Días trabajados</span><b>${L.diasTrabajados}</b></div>
        <div class="fila"><span>Horas totales</span><b class="num">${fmtH(clas.reduce((s, d) => s + d.total, 0))}</b></div>
        <div class="fila"><span>Normales</span><b class="num">${fmtH(L.horas.normales)}</b></div>
        <div class="fila"><span>Extras 50%</span><b class="num">${fmtH(L.horas.e50 + L.horas.e50n)}</b></div>
        <div class="fila"><span>Extras 100%</span><b class="num">${fmtH(L.horas.e100 + L.horas.e100n)}</b></div>
        <div class="fila"><span>Nocturnas</span><b class="num">${fmtH(L.nocturnas)}</b></div>
        <div class="fila"><span>Viaje</span><b class="num">${fmtH(L.horas.viaje)}</b></div>
        <div class="fila"><span>Días con desarraigo</span><b>${L.desarraigo.dias10 + L.desarraigo.dias20}</b></div>
        <h3 class="h" style="font-size:15px;margin:16px 0 6px">Feriados</h3>
        ${((D.config || {}).feriados || []).filter(x => x.fecha.slice(0, 7) === mes).map(x => `<div class="fila"><span>${fechaCorta(x.fecha)} · ${esc(x.nombre)}</span>${x.por === SS.sesion.usuario || SS.esAdmin() ? `<button class="btn-ic" data-borrar-fer="${x.fecha}" aria-label="Borrar feriado">${SS.ic.basura}</button>` : ''}</div>`).join('') || '<p class="sub">No hay feriados cargados este mes.</p>'}
        <button class="btn sec chico" style="margin-top:10px" data-nuevo-fer>Agregar feriado</button>
      </section></div>`;
    cont.onclick = async e => {
      const b = e.target.closest('[data-f]'); if (b) return detalleDia(b.dataset.f, reg[b.dataset.f], porFecha[b.dataset.f]);
      if (e.target.closest('[data-nuevo-fer]')) return nuevoFeriado(mes);
      const bf = e.target.closest('[data-borrar-fer]');
      if (bf && await SS.confirmar('Borrar feriado', 'Se borra para todos los usuarios.', 'Borrar', true)) {
        await SS.conBoton(bf, async () => { SS.D().config.feriados = await SS.api('borrarFeriado', bf.dataset.borrarFer); SS.toast('Feriado borrado'); pintarCal(cont, mes); });
      }
    };
  }
  function detalleDia(f, r, c) {
    const t = SS.tipoDia(f), fer = SS.feriadoDe(f);
    const CL = { normal: 'Normal', feriado: 'Feriado', franco_trabajado: 'Franco trabajado', subida: 'Día de subida' };
    const { h, cerrar } = SS.hoja(`<h2>${esc(fechaLarga(f))}</h2>
      <p class="sub" style="margin-top:-6px">${t ? (t.tipo === 'franco' ? 'Franco según tu diagrama' : 'Turno ' + t.turno + ' · día ' + t.diaDelBloque + ' de ' + t.largo) : 'Sin diagrama'}${fer ? ' · Feriado: ' + esc(fer.nombre) : ''}</p>
      ${r ? `<div class="chips" style="margin-bottom:10px"><span class="chip">${esc(CL[r.clase] || r.clase)}</span><span class="chip">${esc(r.turno)}</span>${r.lugar ? `<span class="chip">${esc(r.lugar)}</span>` : ''}<span class="chip">${esc(r.alojamiento)}</span></div>
        ${r.tramos.map(x => `<div class="fila"><span>${x.tipo === 'viaje' ? '🚐 Viaje' : '🛠️ Trabajo'}</span><b class="num">${esc(x.desde)} – ${esc(x.hasta)}</b></div>`).join('')}` : '<p class="sub">No cargaste este día.</p>'}
      ${c && c.total ? `<div class="mini" style="margin-top:12px"><div><b>${SS.fmtN(c.normales)}</b><small>Normales</small></div><div><b>${SS.fmtN(c.e50 + c.e50n)}</b><small>50%</small></div><div><b>${SS.fmtN(c.e100 + c.e100n)}</b><small>100%</small></div><div><b>${SS.fmtN(c.e50n + c.e100n)}</b><small>Nocturnas</small></div></div>
        <p class="sub">Viandas: ${Object.entries(c.viandas).filter(([, v]) => v).map(([k]) => ({ v8: '8 h', v10: '10 h', desayuno: 'desayuno', merienda: 'merienda', v22: '22 h' }[k])).join(', ') || 'ninguna'}${r && r.fecha !== f ? '' : ''}</p>` : ''}
      <div class="acciones"><button class="btn sec" data-cerrar>Cerrar</button><a class="btn" href="#cargar?f=${f}">${r ? 'Editar' : 'Cargar'}</a></div>`);
    h.querySelector('a.btn').addEventListener('click', cerrar);
  }
  function nuevoFeriado(mes) {
    const { h, cerrar } = SS.hoja(`<h2>Agregar feriado</h2><p class="sub">Lo ven todos los usuarios. Si trabajás ese día, las horas van al 100%.</p>
      <label class="campo"><span>Fecha</span><input class="in" type="date" name="f" value="${mes}-01"></label>
      <label class="campo"><span>Nombre</span><input class="in" name="n" maxlength="60" placeholder="Ej.: Día de la Soberanía"></label>
      <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Agregar</button></div>`);
    h.querySelector('[data-ok]').onclick = e => SS.conBoton(e.currentTarget, async () => {
      SS.D().config.feriados = await SS.api('agregarFeriado', h.querySelector('[name=f]').value, h.querySelector('[name=n]').value);
      cerrar(); SS.toast('Feriado agregado'); SS.ir();
    });
  }

  // ================= CARGAR DÍA =================
  const PRESETS = {
    dia: [{ desde: '08:00', hasta: '20:00', tipo: 'trabajo' }],
    noche: [{ desde: '20:00', hasta: '08:00', tipo: 'trabajo' }],
    base: [{ desde: '08:00', hasta: '12:00', tipo: 'trabajo' }, { desde: '13:00', hasta: '17:00', tipo: 'trabajo' }]
  };
  SS.pantallas.cargar = async (p) => {
    const f = /^\d{4}-\d{2}-\d{2}$/.test(p.f || '') ? p.f : hoyISO();
    try { await SS.diasDeMeses([f.slice(0, 7)]); } catch (_) { }
    const D = SS.D(), r = (D.dias || []).find(d => d.fecha === f);
    const sug = SSMotor.claseSugerida(f, D.diagrama || [], (D.config || {}).feriados || []);
    const perfil = D.perfil || {};
    const lugares = ((D.config || {}).lugares || []).filter(l => l.activo);
    const st = r ? JSON.parse(JSON.stringify(r)) : {
      fecha: f, turno: sug.turno || 'dia', clase: sug.clase === 'franco_trabajado' ? 'franco_trabajado' : sug.clase,
      lugar: perfil.lugar || (lugares[0] || {}).nombre || '', alojamiento: perfil.alojamiento || 'hotel',
      tramos: JSON.parse(JSON.stringify(PRESETS[sug.turno || 'dia'])), nota: ''
    };
    if (!r && sug.primero) st.tramos.unshift({ desde: sug.turno === 'noche' ? '16:00' : '04:00', hasta: sug.turno === 'noche' ? '20:00' : '08:00', tipo: 'viaje' });
    if (!r && sug.ultimo) st.tramos.push({ desde: sug.turno === 'noche' ? '08:00' : '20:00', hasta: sug.turno === 'noche' ? '12:00' : '00:00', tipo: 'viaje' });
    const v = SS.pintar('cargar', r ? 'Editar día' : 'Cargar día', fechaLarga(f), '<div id="form"></div>');
    const cont = v.querySelector('#form');
    const CL = [['normal', 'Normal'], ['subida', 'Subida'], ['feriado', 'Feriado'], ['franco_trabajado', 'Franco trab.']];
    function pintar() {
      const prev = vista();
      cont.innerHTML = `<div class="grilla"><section class="c g7">
        <label class="campo"><span>Fecha</span><input class="in" type="date" name="fecha" value="${st.fecha}"></label>
        ${sug.franco && st.clase !== 'franco_trabajado' ? '<p class="sub">Según tu diagrama este día es franco.</p>' : ''}${sug.feriado ? `<p class="sub">📅 Es feriado: ${esc((SS.feriadoDe(st.fecha) || {}).nombre || '')}</p>` : ''}
        <div class="campo"><span class="k" style="display:block;margin-bottom:6px">Tipo de día</span><div class="chips">${CL.map(([k, n]) => `<button type="button" class="chip${st.clase === k ? ' on' : ''}" data-clase="${k}">${n}</button>`).join('')}</div></div>
        <div class="campo"><span class="k" style="display:block;margin-bottom:6px">Turno</span><div class="segs">${[['dia', 'Día'], ['noche', 'Noche'], ['base', 'Base']].map(([k, n]) => `<button type="button" class="seg${st.turno === k ? ' on' : ''}" data-turno="${k}">${n}</button>`).join('')}</div></div>
        <div class="segs"><label class="campo" style="flex:1.3"><span>Lugar</span>${lugares.length ? `<select class="in" name="lugar"><option value="">Sin lugar</option>${lugares.map(l => `<option ${l.nombre === st.lugar ? 'selected' : ''}>${esc(l.nombre)}</option>`).join('')}${st.lugar && !lugares.some(l => l.nombre === st.lugar) ? `<option selected>${esc(st.lugar)}</option>` : ''}</select>` : `<input class="in" name="lugar" maxlength="60" value="${esc(st.lugar)}" placeholder="Ej.: Añelo">`}</label></div>
        <div class="campo"><span class="k" style="display:block;margin-bottom:6px">Dormiste en</span><div class="segs">${[['casa', 'Casa'], ['hotel', 'Hotel (10%)'], ['trailer', 'Tráiler (20%)']].map(([k, n]) => `<button type="button" class="seg${st.alojamiento === k ? ' on' : ''}" data-aloj="${k}">${n}</button>`).join('')}</div></div>
        <div class="campo"><span class="k" style="display:block;margin-bottom:8px">Horarios</span>
          ${st.tramos.map((t, i) => `<div class="tramo"><input class="in" type="time" data-i="${i}" data-c="desde" value="${t.desde}" aria-label="Desde"><input class="in" type="time" data-i="${i}" data-c="hasta" value="${t.hasta === '24:00' ? '00:00' : t.hasta}" aria-label="Hasta">
            <button type="button" class="tipo ${t.tipo}" data-tipo="${i}">${t.tipo === 'viaje' ? 'Viaje' : 'Trabajo'}</button><button type="button" class="btn-ic" data-quitar="${i}" aria-label="Quitar horario">${SS.ic.x}</button></div>`).join('')}
          <div class="chips"><button type="button" class="chip" data-agregar="trabajo">+ Trabajo</button><button type="button" class="chip" data-agregar="viaje">+ Viaje</button>
          <button type="button" class="chip" data-preset="dia">Día 08–20</button><button type="button" class="chip" data-preset="noche">Noche 20–08</button><button type="button" class="chip" data-preset="base">Base 08–17</button></div>
          <p class="sub" style="margin-top:8px">Cargá los horarios en orden. Si uno termina después de medianoche, la app lo reparte en el día siguiente.</p></div>
        <label class="campo"><span>Nota (opcional)</span><input class="in" name="nota" maxlength="300" value="${esc(st.nota || '')}"></label>
      </section>
      <section class="c g5" aria-live="polite"><div class="tit"><h3>Así se liquida</h3></div>${prev}
        <div class="acciones"><a class="btn sec" href="#calendario">Cancelar</a><button class="btn" data-guardar>Guardar</button></div>
        ${r ? '<button class="btn peligro ancho" style="margin-top:10px" data-borrar>Borrar este día</button>' : ''}</section></div>`;
    }
    function vista() {
      try {
        if (!st.tramos.length) return '<p class="sub">Agregá al menos un horario.</p>';
        const partes = SSMotor.partirTramos(st.fecha, st.tramos);
        return Object.keys(partes).sort().map(fd => {
          let clase = st.clase; if (fd !== st.fecha) { if (clase === 'subida') clase = 'normal'; if (clase === 'normal' && SS.feriadoDe(fd)) clase = 'feriado'; }
          const c = SSMotor.clasificarDia({ tramos: partes[fd], turno: st.turno, clase, alojamiento: st.alojamiento });
          return `<p class="k" style="margin:8px 0 6px">${esc(fechaLarga(fd))} · ${fmtH(c.total)}</p>
            <div class="mini"><div><b>${SS.fmtN(c.normales)}</b><small>Normales</small></div><div><b>${SS.fmtN(c.e50)}</b><small>50%</small></div><div><b>${SS.fmtN(c.e100)}</b><small>100%</small></div><div><b>${SS.fmtN(c.e50n + c.e100n)}</b><small>Noct.</small></div></div>
            <p class="sub" style="margin:8px 0 0">Viandas: ${Object.entries(c.viandas).filter(([, x]) => x).map(([k]) => ({ v8: '8 h', v10: '10 h', desayuno: 'desayuno', merienda: 'merienda', v22: '22 h' }[k])).join(' · ') || 'ninguna'}${st.alojamiento !== 'casa' ? ' · Desarraigo ' + (st.alojamiento === 'trailer' ? '20%' : '10%') : ''}${c.viaje ? ' · ' + fmtH(c.viaje) + ' de viaje' : ''}</p>`;
        }).join('');
      } catch (e) { return `<p class="err">${esc(e.message)}</p>`; }
    }
    const actualizarVista = () => { const s = cont.querySelector('[aria-live]'); if (s) { const t = s.querySelector('.tit'); s.innerHTML = ''; s.appendChild(t); s.insertAdjacentHTML('beforeend', vista() + `<div class="acciones"><a class="btn sec" href="#calendario">Cancelar</a><button class="btn" data-guardar>Guardar</button></div>${r ? '<button class="btn peligro ancho" style="margin-top:10px" data-borrar>Borrar este día</button>' : ''}`); } };
    pintar();
    cont.addEventListener('input', e => {
      const x = e.target;
      if (x.dataset.c) { st.tramos[+x.dataset.i][x.dataset.c] = x.value || '00:00'; actualizarVista(); }
      else if (x.name === 'nota') st.nota = x.value;
      else if (x.name === 'lugar') {
        st.lugar = x.value; const l = lugares.find(z => z.nombre === x.value);
        if (l && l.alojamiento) { st.alojamiento = l.alojamiento; pintar(); }
      } else if (x.name === 'fecha' && /^\d{4}-\d{2}-\d{2}$/.test(x.value)) { location.hash = 'cargar?f=' + x.value; }
    });
    cont.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.clase) { st.clase = b.dataset.clase; pintar(); }
      else if (b.dataset.turno) { st.turno = b.dataset.turno; pintar(); }
      else if (b.dataset.aloj) { st.alojamiento = b.dataset.aloj; pintar(); }
      else if (b.dataset.tipo) { const t = st.tramos[+b.dataset.tipo]; t.tipo = t.tipo === 'viaje' ? 'trabajo' : 'viaje'; pintar(); }
      else if (b.dataset.quitar) { st.tramos.splice(+b.dataset.quitar, 1); pintar(); }
      else if (b.dataset.agregar) { const u = st.tramos[st.tramos.length - 1]; const ini = u ? u.hasta : '08:00'; const [hh, mm] = ini.split(':').map(Number); st.tramos.push({ desde: ini, hasta: pad((hh + 2) % 24) + ':' + pad(mm), tipo: b.dataset.agregar }); pintar(); }
      else if (b.dataset.preset) { st.turno = b.dataset.preset; st.tramos = JSON.parse(JSON.stringify(PRESETS[b.dataset.preset])); pintar(); }
      else if ('guardar' in b.dataset) {
        if (!st.tramos.length) return SS.toast('Agregá al menos un horario', true);
        await SS.conBoton(b, async () => {
          const datos = { fecha: st.fecha, turno: st.turno, clase: st.clase, lugar: st.lugar, alojamiento: st.alojamiento, tramos: st.tramos.map(t => ({ desde: t.desde, hasta: t.hasta === '00:00' && t !== st.tramos[0] ? '24:00' : t.hasta, tipo: t.tipo })), nota: st.nota };
          // "24:00" solo si cierra justo a medianoche; para el servidor 00:00 y 24:00 valen lo mismo al final del tramo
          datos.tramos = datos.tramos.map(t => (t.hasta === '24:00' ? Object.assign(t, { hasta: '00:00' }) : t));
          await SS.api('guardarDia', datos);
          const D2 = SS.D(); D2.dias = (D2.dias || []).filter(d => d.fecha !== st.fecha).concat([datos]).sort((a, b) => a.fecha.localeCompare(b.fecha));
          if (st.clase === 'franco_trabajado' && !(D2.francos || []).some(x => x.fecha === st.fecha)) {
            SS.toast('Día guardado. Ahora contanos cómo te lo compensan.');
            location.hash = 'francos?nuevo=1&f=' + st.fecha; return;
          }
          SS.toast('Día guardado'); SS.estado.mes = st.fecha.slice(0, 7); location.hash = 'calendario';
        });
      } else if ('borrar' in b.dataset) {
        if (!await SS.confirmar('Borrar día', 'Se borran los horarios cargados del ' + fechaCorta(f) + '.', 'Borrar', true)) return;
        await SS.conBoton(b, async () => { await SS.api('borrarDia', f); const D2 = SS.D(); D2.dias = (D2.dias || []).filter(d => d.fecha !== f); SS.toast('Día borrado'); location.hash = 'calendario'; });
      }
    });
  };

  // ================= FRANCOS TRABAJADOS =================
  const ARREGLOS = { pago_100: 'Se paga al 100%', franco_compensatorio: 'Franco compensatorio', pago_y_franco: 'Pago al 100% y franco' };
  SS.pantallas.francos = (p) => {
    const D = SS.D(), fr = D.francos || [];
    const pend = fr.filter(f => f.estado === 'pendiente');
    const v = SS.pintar('francos', 'Francos trabajados', pend.length + ' compensatorios pendientes', `<div class="grilla">
      <section class="c g5"><div class="tit"><h3>Compensatorios</h3></div>
        <div class="big num">${pend.length}</div><p class="sub" style="margin:4px 0 12px">pendientes de tomar</p>
        <div class="fila"><span>Tomados</span><b>${fr.filter(f => f.estado === 'compensado').length}</b></div>
        <div class="fila"><span>Pagados al 100%</span><b>${fr.filter(f => f.estado === 'pagado').length}</b></div>
        <button class="btn ancho" style="margin-top:14px" data-nuevo>Registrar franco trabajado</button></section>
      <section class="c g7"><div class="tit"><h3>Historial</h3></div>
        ${fr.length ? fr.map(f => `<div class="fila"><span><b>${fechaCorta(f.fecha)}</b> · ${esc(ARREGLOS[f.arreglo] || f.arreglo)}${f.compensada ? '<br><small class="sub">Tomado el ' + fechaCorta(f.compensada) + '</small>' : ''}</span>
          <span style="display:flex;gap:6px;align-items:center"><span class="tag ${f.estado === 'pendiente' ? 'n' : 'v'}">${f.estado}</span><button class="btn-ic" data-editar="${f.id}" aria-label="Editar">${SS.ic.lapiz}</button></span></div>`).join('') : '<p class="vacio">Todavía no registraste francos trabajados.</p>'}
      </section></div>`);
    const editar = (f) => {
      f = f || { fecha: p.f || hoyISO(), arreglo: 'franco_compensatorio', compensada: '', nota: '' };
      const { h, cerrar } = SS.hoja(`<h2>${f.id ? 'Editar' : 'Registrar'} franco trabajado</h2>
        <label class="campo"><span>Día trabajado (era franco)</span><input class="in" type="date" name="fecha" value="${f.fecha}"></label>
        <label class="campo"><span>¿Cómo te lo compensan?</span><select class="in" name="arreglo">${Object.entries(ARREGLOS).map(([k, n]) => `<option value="${k}" ${f.arreglo === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="campo"><span>Día que tomaste el franco (si ya lo tomaste)</span><input class="in" type="date" name="compensada" value="${f.compensada || ''}"></label>
        <label class="campo"><span>Nota</span><input class="in" name="nota" maxlength="200" value="${esc(f.nota || '')}"></label>
        <p class="sub">Las horas de ese día se liquidan al 100%. Acordate de cargarlas en el calendario como "Franco trab.".</p>
        <div class="acciones">${f.id ? '<button class="btn peligro" data-borrar>Borrar</button>' : '<button class="btn sec" data-cerrar>Cancelar</button>'}<button class="btn" data-ok>Guardar</button></div>`);
      h.querySelector('[data-ok]').onclick = e => SS.conBoton(e.currentTarget, async () => {
        const q = n => h.querySelector(`[name=${n}]`).value;
        SS.D().francos = await SS.api('guardarFranco', { id: f.id, fecha: q('fecha'), arreglo: q('arreglo'), compensada: q('compensada'), nota: q('nota') });
        cerrar(); SS.toast('Guardado'); location.hash = 'francos'; SS.ir();
      });
      const bb = h.querySelector('[data-borrar]');
      if (bb) bb.onclick = e => SS.conBoton(e.currentTarget, async () => { SS.D().francos = await SS.api('borrarFranco', f.id); cerrar(); SS.toast('Borrado'); SS.ir(); });
    };
    v.addEventListener('click', e => {
      if (e.target.closest('[data-nuevo]')) editar();
      const b = e.target.closest('[data-editar]'); if (b) editar(fr.find(x => String(x.id) === b.dataset.editar));
    });
    if (p.nuevo) editar();
  };

  // ================= DIAGRAMA =================
  SS.pantallas.diagrama = () => {
    const D = SS.D(), hist = D.diagrama || [], hoy = hoyISO();
    const vig = hist.filter(h => h.desde <= hoy).slice(-1)[0] || hist[0];
    let bloques = vig ? JSON.parse(JSON.stringify(vig.bloques)).map(b => b.tipo === 'franco' ? b : { tipo: 'trabajo', dias: b.dias, turno: b.turno || (['dia', 'noche', 'base'].includes(b.tipo) ? b.tipo : 'dia') })
      : [{ tipo: 'trabajo', dias: 14, turno: 'dia' }, { tipo: 'franco', dias: 7 }, { tipo: 'trabajo', dias: 14, turno: 'noche' }, { tipo: 'franco', dias: 7 }];
    let desde = hoy;
    const v = SS.pintar('diagrama', 'Mi diagrama', 'Se repite sin fin', '<div id="dg"></div>');
    const cont = v.querySelector('#dg');
    const pintar = () => {
      const ciclo = bloques.reduce((s, b) => s + (Number(b.dias) || 0), 0);
      const prueba = [{ desde, bloques }];
      const tira = Array.from({ length: 42 }, (_, i) => { const f = masDias(desde, i), t = SSMotor.tipoDelDia(f, prueba) || {}; const d = new Date(f + 'T12:00:00');
        return `<span class="${t.tipo === 'franco' ? 'tf' : t.turno === 'noche' ? 'tn' : 'tr'}" title="${esc(fechaLarga(f))}">${d.getDate()}</span>`; });
      cont.innerHTML = `<div class="grilla"><section class="c g7"><div class="tit"><h3>Bloques del ciclo</h3><span class="tag">${ciclo} días</span></div>
        ${bloques.map((b, i) => `<div class="tramo" style="grid-template-columns:1.2fr .8fr 1fr auto">
          <select class="in" data-b="${i}" data-c="tipo" aria-label="Tipo de bloque"><option value="trabajo" ${b.tipo !== 'franco' ? 'selected' : ''}>Trabajo</option><option value="franco" ${b.tipo === 'franco' ? 'selected' : ''}>Franco</option></select>
          <input class="in" type="number" min="1" max="60" data-b="${i}" data-c="dias" value="${b.dias}" aria-label="Días">
          ${b.tipo === 'franco' ? '<span class="sub">días de franco</span>' : `<select class="in" data-b="${i}" data-c="turno" aria-label="Turno"><option value="dia" ${b.turno === 'dia' ? 'selected' : ''}>Día</option><option value="noche" ${b.turno === 'noche' ? 'selected' : ''}>Noche</option><option value="base" ${b.turno === 'base' ? 'selected' : ''}>Base</option></select>`}
          <button class="btn-ic" data-quitar="${i}" aria-label="Quitar bloque">${SS.ic.x}</button></div>`).join('')}
        <div class="chips"><button class="chip" data-mas="trabajo">+ Trabajo</button><button class="chip" data-mas="franco">+ Franco</button>
          <button class="chip" data-tpl="14x7">14×7 día/noche</button><button class="chip" data-tpl="7x7">7×7</button><button class="chip" data-tpl="base">Base L a V</button></div>
        <label class="campo" style="margin-top:14px"><span>Rige desde (primer día del primer bloque)</span><input class="in" type="date" name="desde" value="${desde}"></label>
        <p class="sub">Los días anteriores a esta fecha siguen con el diagrama que tenían: el pasado no cambia.</p>
        <button class="btn ancho" data-guardar>Guardar diagrama</button></section>
        <section class="c g5"><div class="tit"><h3>Así quedan las próximas 6 semanas</h3></div><div class="tira" style="flex-wrap:wrap">${tira.map(s => s.replace('<span ', '<span style="flex:0 0 calc(14.28% - 4px)" ')).join('')}</div>
          <div class="leyenda"><span><i class="pt" style="background:var(--ok)"></i>Día/base</span><span><i class="pt" style="background:var(--norm)"></i>Noche</span><span><i class="pt" style="background:var(--franco)"></i>Franco</span></div>
          <h3 class="h" style="font-size:15px;margin:18px 0 6px">Historial</h3>
          ${hist.length ? hist.slice().reverse().map(h => `<div class="fila"><span>Desde ${fechaCorta(h.desde)}<br><small class="sub">${h.bloques.map(b => b.dias + (b.tipo === 'franco' ? ' franco' : ' ' + (b.turno || b.tipo))).join(' · ')}</small></span>${hist.length > 1 ? `<button class="btn-ic" data-borrar="${h.desde}" aria-label="Borrar">${SS.ic.basura}</button>` : ''}</div>`).join('') : '<p class="sub">Todavía no guardaste ningún diagrama.</p>'}
        </section></div>`;
    };
    pintar();
    cont.addEventListener('change', e => {
      const x = e.target;
      if (x.dataset.b) { const b = bloques[+x.dataset.b]; if (x.dataset.c === 'dias') b.dias = Math.max(1, Math.min(60, Number(x.value) || 1)); else if (x.dataset.c === 'tipo') { b.tipo = x.value; if (x.value === 'franco') delete b.turno; else b.turno = b.turno || 'dia'; } else b.turno = x.value; pintar(); }
      if (x.name === 'desde' && x.value) { desde = x.value; pintar(); }
    });
    cont.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.quitar) { bloques.splice(+b.dataset.quitar, 1); pintar(); }
      else if (b.dataset.mas) { bloques.push(b.dataset.mas === 'franco' ? { tipo: 'franco', dias: 7 } : { tipo: 'trabajo', dias: 14, turno: 'dia' }); pintar(); }
      else if (b.dataset.tpl) {
        bloques = { '14x7': [{ tipo: 'trabajo', dias: 14, turno: 'dia' }, { tipo: 'franco', dias: 7 }, { tipo: 'trabajo', dias: 14, turno: 'noche' }, { tipo: 'franco', dias: 7 }],
          '7x7': [{ tipo: 'trabajo', dias: 7, turno: 'dia' }, { tipo: 'franco', dias: 7 }], base: [{ tipo: 'trabajo', dias: 5, turno: 'base' }, { tipo: 'franco', dias: 2 }] }[b.dataset.tpl]; pintar();
      } else if ('guardar' in b.dataset) {
        await SS.conBoton(b, async () => { SS.D().diagrama = await SS.api('guardarDiagrama', desde, bloques); SS.toast('Diagrama guardado'); pintar(); SS.ir(); });
      } else if (b.dataset.borrar) {
        if (!await SS.confirmar('Borrar diagrama', 'Se borra el diagrama que regía desde el ' + fechaCorta(b.dataset.borrar) + '.', 'Borrar', true)) return;
        await SS.conBoton(b, async () => { SS.D().diagrama = await SS.api('borrarDiagrama', b.dataset.borrar); SS.ir(); });
      }
    });
  };
})();
