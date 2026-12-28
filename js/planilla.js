/* Spartan Salary · planilla de la empresa: compara los días de la planilla (horas, turno, desarraigo) con el calendario y corrige los que elijas.
   La planilla llega en un enlace privado: #planilla?d=<base64url>. Lo que va después de # no llega a ningún servidor.
   Formato: año "AAAA" y después días separados por ";": MMDD + fondo + desarraigo + NO + turno + horas en tramos ("p10h8p6").
   fondo: - (normal), F (franco), H (feriado), L (licencia), C (compensatorio), V (vacaciones), A (ausencia)
   desarraigo: - , H (hotel), T (tráiler) · NO: 0/1 · turno: d (día), n (noche), - (sin dato)
   después de "~", opcional: nota del día (ej. el tipo de licencia)
   horas: b (base), p (pozo), c (curso) = trabajadas; h, t = descanso; . = nada */
(function () {
  const { esc, fechaCorta, fmtH } = SS;
  const CL = { normal: 'Base', pozo: 'Pozo', subida: 'Subida', bajada: 'Bajada', feriado: 'Feriado', franco_trabajado: 'Franco trabajado', licencia: 'Licencia', compensatorio: 'Compensatorio' };
  const ALO = { casa: 'casa', hotel: 'hotel', trailer: 'tráiler' };
  const aMin = t => { const [a, b] = String(t).split(':').map(Number); return a * 60 + (b || 0); };
  const hh = n => String(n % 24).padStart(2, '0') + ':00';

  /** Lee el enlace. Devuelve [{ fecha, fondo, des, no, turno, horas: 'ppph..' (24) }] */
  SS.leerPlanilla = cod => {
    const txt = decodeURIComponent(escape(atob(cod.replace(/-/g, '+').replace(/_/g, '/'))));
    const [anio, ...dias] = txt.split(';');
    if (!/^\d{4}$/.test(anio)) throw new Error('El enlace de la planilla no es válido');
    return dias.filter(Boolean).map(x => {
      const [x0, nota] = x.split('~'), m = /^(\d{2})(\d{2})([-FHLCVA])([-HT])([01])([-dn])(.*)$/.exec(x0);
      if (!m) throw new Error('El enlace de la planilla no es válido');
      let horas = '';
      (m[7].match(/[bpcht.]\d+/g) || []).forEach(s => { horas += s[0].repeat(Number(s.slice(1))); });
      horas = (horas + '.'.repeat(24)).slice(0, 24);
      return { fecha: anio + '-' + m[1] + '-' + m[2], fondo: m[3], des: m[4], no: m[5] === '1', turno: m[6] === 'n' ? 'noche' : m[6] === 'd' ? 'dia' : '', horas, nota: (nota || '').slice(0, 60) };
    }).sort((a, b) => a.fecha.localeCompare(b.fecha));
  };

  const trabajadas = h => [...h].filter(c => 'bpc'.includes(c)).length;
  /** Un día de la planilla, como lo guarda la app. null = el día no lleva registro (franco o feriado sin trabajar). */
  function comoDia(p, ant, previo) {
    const w = trabajadas(p.horas), aloj = p.des === 'H' ? 'hotel' : p.des === 'T' ? 'trailer' : 'casa';
    if (!w) {
      if (p.fondo === 'L') return { fecha: p.fecha, turno: 'dia', clase: 'licencia', lugar: (ant && ant.lugar) || '', alojamiento: 'casa', tramos: [], nota: (ant && ant.nota) || p.nota };
      if (p.fondo === 'C') return { fecha: p.fecha, turno: 'dia', clase: 'compensatorio', lugar: '', alojamiento: 'casa', tramos: [], nota: (ant && ant.nota) || '' };
      return null;
    }
    const tramos = []; let i = 0;
    while (i < 24) {
      const c = p.horas[i]; if (c === '.') { i++; continue; }
      const tipo = 'bpc'.includes(c) ? 'trabajo' : 'descanso'; let j = i;
      while (j < 24 && p.horas[j] !== '.' && ('bpc'.includes(p.horas[j]) ? 'trabajo' : 'descanso') === tipo) j++;
      tramos.push({ desde: hh(i), hasta: hh(j), tipo }); i = j;
    }
    const pozo = p.horas.includes('p');
    // en la planilla, un franco trabajado cargado como licencia ("FRANCOS TRABAJADOS") se pinta como licencia con horas
    let clase = p.fondo === 'F' || p.fondo === 'L' ? 'franco_trabajado' : p.fondo === 'H' ? 'feriado' : !pozo ? 'normal'
      : p.des !== '-' ? 'pozo' : (previo && previo.des !== '-' && previo.horas.includes('p')) ? 'bajada' : 'normal';
    if (p.des !== '-' && clase === 'normal') clase = 'pozo';
    const lugar = (ant && ant.lugar) || (clase === 'normal' ? 'Base' : '');
    return { fecha: p.fecha, turno: p.turno || (ant && ant.turno) || 'dia', clase, lugar, alojamiento: aloj, tramos, nota: (ant && ant.nota) || '' };
  }
  const horasDe = d => !d ? 0 : (d.tramos || []).filter(t => t.tipo !== 'descanso').reduce((s, t) => { const a = aMin(t.desde), b0 = aMin(t.hasta), b = b0 <= a ? b0 + 1440 : b0; return s + (b - a) / 60; }, 0);
  const firma = d => !d ? '' : [d.clase, d.clase === 'licencia' || d.clase === 'compensatorio' ? '' : d.turno, d.alojamiento,
    (d.tramos || []).map(t => t.tipo + aMin(t.desde) + '-' + (aMin(t.hasta) || 1440)).join(',')].join('|');
  const resumen = d => !d ? 'Sin cargar (franco o feriado)' : CL[d.clase] + (d.clase === 'licencia' || d.clase === 'compensatorio' ? ''
    : ' · ' + (d.turno === 'noche' ? 'noche' : 'día') + ' · ' + fmtH(horasDe(d)) + ' · ' + ALO[d.alojamiento] + '<br><span class="sub">' + (d.tramos || []).map(t => esc(t.desde) + '–' + esc(t.hasta) + (t.tipo === 'descanso' ? ' desc.' : '')).join(', ') + '</span>');

  SS.pantallas.planilla = async (p) => {
    let pl;
    try { pl = SS.leerPlanilla(p.d || ''); } catch (e) { SS.toast(e.message || 'El enlace de la planilla no es válido', true); location.hash = 'calendario'; return; }
    const v = SS.pintar('planilla', 'Planilla de la empresa', 'Comparar con tu calendario', '<div id="plc"><div class="esqueleto" style="height:340px"></div></div>');
    const meses = [...new Set(pl.map(x => x.fecha.slice(0, 7)))];
    try { await SS.diasDeMeses(meses.concat([SS.masMeses(meses[0], -1)])); } catch (e) { SS.toast(e.message, true); }
    const cont = v.querySelector('#plc'); if (!cont) return;
    const porFecha = {}; (SS.D().dias || []).forEach(d => { porFecha[d.fecha] = d; });
    const filas = [];
    pl.forEach((x, i) => {
      const ant = porFecha[x.fecha] || null;
      // un compensatorio que cargaste en un franco de la planilla se respeta
      if (ant && ant.clase === 'compensatorio' && x.fondo === 'F' && !trabajadas(x.horas)) return;
      const nuevo = comoDia(x, ant, pl[i - 1] && pl[i - 1].fecha === SS.masDias(x.fecha, -1) ? pl[i - 1] : null);
      if (firma(ant) === firma(nuevo)) return;
      // "NO" = no franco compensatorio: el franco trabajado se paga y no genera un día libre a cambio
      if (nuevo && x.no && !/compensatorio/i.test(nuevo.nota)) nuevo.nota = (nuevo.nota ? nuevo.nota + ' · ' : '') + 'Sin franco compensatorio (se paga)';
      const dudoso = false;
      const por = x.no ? 'Se paga, sin franco compensatorio' : x.fondo === 'L' && trabajadas(x.horas) > 0 ? 'Franco trabajado (en la empresa figura como licencia)' : '';
      filas.push({ x, ant, nuevo, dudoso, por });
    });
    const desde = pl[0].fecha, hasta = pl[pl.length - 1].fecha;
    if (!filas.length) {
      cont.innerHTML = `<section class="c"><h3>Todo coincide</h3><p class="sub">Del ${fechaCorta(desde)} al ${fechaCorta(hasta)} tu calendario es igual a la planilla de la empresa.</p><a class="btn" href="#calendario">Ir al calendario</a></section>`;
      return;
    }
    const ndud = filas.filter(f => f.dudoso).length;
    cont.innerHTML = `<section class="c">
      <p class="sub" style="margin-top:0">Del ${fechaCorta(desde)} al ${fechaCorta(hasta)}, <b>${filas.length} ${filas.length === 1 ? 'día no coincide' : 'días no coinciden'}</b> con la planilla.
        Marcá los que querés corregir: se guardan como dice la planilla (horas, turno y desarraigo). Lo demás de tu calendario no se toca.
        ${ndud ? `Los ${ndud} marcados en amarillo los dejé sin tildar porque la planilla tiene algo raro: revisalos antes.` : ''}</p>
      <div class="acciones" style="justify-content:flex-start;margin:0 0 10px"><button class="btn sec chico" data-todos>Marcar todos</button><button class="btn sec chico" data-ninguno>Ninguno</button></div>
      <div class="pl-lista">${filas.map((f, i) => `<label class="pl-fila${f.dudoso ? ' pl-dudoso' : ''}"><input type="checkbox" data-i="${i}"${f.dudoso ? '' : ' checked'} aria-label="Corregir ${fechaCorta(f.x.fecha)}">
        <div><b>${esc(SS.fechaLarga ? SS.fechaLarga(f.x.fecha) : fechaCorta(f.x.fecha))}</b>${f.por ? ` <span class="pl-aviso">${esc(f.por)}</span>` : ''}
        <div class="pl-cmp"><span class="k">Tu calendario</span><div>${resumen(f.ant)}</div></div>
        <div class="pl-cmp"><span class="k">Planilla</span><div>${f.nuevo ? resumen(f.nuevo) : 'Franco o feriado: se borra el día cargado'}</div></div></div></label>`).join('')}</div>
      <div class="acciones"><a class="btn sec" href="#calendario">Cancelar</a><button class="btn" data-ok>Corregir los días marcados</button></div></section>`;
    const marcar = on => cont.querySelectorAll('[data-i]').forEach(c => { c.checked = on; });
    cont.querySelector('[data-todos]').addEventListener('click', () => marcar(true));
    cont.querySelector('[data-ninguno]').addEventListener('click', () => marcar(false));
    cont.querySelector('[data-ok]').addEventListener('click', ev => {
      const btn = ev.currentTarget, sel = [...cont.querySelectorAll('[data-i]:checked')].map(c => filas[Number(c.dataset.i)]);
      if (!sel.length) return SS.toast('No marcaste ningún día', true);
      SS.conBoton(btn, async () => {
        const D2 = SS.D();
        for (let i = 0; i < sel.length; i++) {
          btn.textContent = 'Guardando ' + (i + 1) + ' de ' + sel.length + '…';
          const f = sel[i];
          if (f.nuevo) { await SS.api('guardarDia', f.nuevo); D2.dias = (D2.dias || []).filter(d => d.fecha !== f.x.fecha).concat([f.nuevo]); }
          else { await SS.api('borrarDia', f.x.fecha); D2.dias = (D2.dias || []).filter(d => d.fecha !== f.x.fecha); }
        }
        D2.dias.sort((a, b) => a.fecha.localeCompare(b.fecha)); SS.guardarDatos();
        SS.toast(sel.length + (sel.length === 1 ? ' día corregido' : ' días corregidos'));
        history.replaceState(null, '', '#calendario'); SS.ir();
      });
    });
  };
})();
