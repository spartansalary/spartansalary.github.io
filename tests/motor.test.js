const M = require('../motor.js'); const assert = require('assert');
const dia = (tramos, turno, clase = 'normal', alojamiento = 'hotel') => {
  const p = M.partirTramos('2026-12-03', tramos);
  return M.clasificarDia({ tramos: p['2026-12-03'] || [], turno, clase, alojamiento });
};
let n = 0; const t = (nombre, f) => { f(); n++; console.log('ok', nombre); };
t('turno día primer día 04-22', () => { const r = dia([{ desde: '04:00', hasta: '08:00', tipo: 'viaje' }, { desde: '08:00', hasta: '20:00', tipo: 'trabajo' }, { desde: '20:00', hasta: '22:00', tipo: 'viaje' }], 'dia');
  assert.equal(r.total, 18); assert.equal(r.normales, 8); assert.equal(r.e50 + r.e50n, 10); assert.equal(r.e50n, 3); });
t('turno día resto 06-22', () => { const r = dia([{ desde: '06:00', hasta: '08:00', tipo: 'viaje' }, { desde: '08:00', hasta: '20:00', tipo: 'trabajo' }, { desde: '20:00', hasta: '22:00', tipo: 'viaje' }], 'dia');
  assert.equal(r.normales, 8); assert.equal(r.e50 + r.e50n, 8); assert.equal(r.e50n, 1); assert.deepEqual(r.viandas, { v8: 1, v10: 1, desayuno: 1, merienda: 1, v22: 1 }); });
t('base 08-17 con almuerzo', () => { const r = dia([{ desde: '08:00', hasta: '12:00', tipo: 'trabajo' }, { desde: '13:00', hasta: '17:00', tipo: 'trabajo' }], 'base', 'normal', 'casa');
  assert.equal(r.normales, 8); assert.equal(r.e50, 0); assert.equal(r.viandas.v10, 0); assert.equal(r.viandas.desayuno, 0); });
t('noche corte a medianoche', () => {
  const p = M.partirTramos('2026-12-23', [{ desde: '18:00', hasta: '20:00', tipo: 'viaje' }, { desde: '20:00', hasta: '08:00', tipo: 'trabajo' }, { desde: '08:00', hasta: '10:00', tipo: 'viaje' }]);
  assert.deepEqual(Object.keys(p), ['2026-12-23', '2026-12-24']);
  const d24 = M.clasificarDia({ tramos: [...p['2026-12-24'], { a: 18, b: 20, tipo: 'viaje' }, { a: 20, b: 24, tipo: 'trabajo' }], turno: 'noche' });
  assert.equal(d24.total, 16); assert.equal(d24.normales, 8); assert.equal(d24.e50 + d24.e50n, 8); assert.equal(d24.e50n, 2); });
t('último día de noche 00-08 + viaje', () => { const r = M.clasificarDia({ tramos: [{ a: 0, b: 8, tipo: 'trabajo' }, { a: 8, b: 10, tipo: 'viaje' }], turno: 'noche' });
  // como la planilla de la empresa: normales solo 00–04 (horario del turno noche); 04–08 y el viaje son extra
  assert.equal(r.normales, 4); assert.equal(r.e50, 4); assert.equal(r.e50n, 2); });
t('subida en día de trabajo: normal; en franco: 100%', () => {
  const tr = [{ desde: '16:00', hasta: '20:00', tipo: 'viaje' }, { desde: '20:00', hasta: '24:00', tipo: 'trabajo' }];
  const r = dia(tr, 'noche', 'subida'); assert.equal(r.e100 + r.e100n, 0); assert.equal(r.normales, 4); assert.equal(r.e50, 4);
  const H = [{ desde: '2026-12-01', bloques: [{ tipo: 'trabajo', dias: 14, turno: 'dia' }, { tipo: 'franco', dias: 7 }] }];
  assert.equal(M.claseEfectiva('2026-12-03', 'subida', H, []), 'normal'); assert.equal(M.claseEfectiva('2026-12-16', 'subida', H, []), 'franco_trabajado');
  assert.equal(M.claseEfectiva('2026-12-03', 'subida', H, ['2026-12-03']), 'feriado');
  assert.equal(M.claseEfectiva('2026-12-03', 'pozo', H, []), 'normal'); assert.equal(M.claseEfectiva('2026-12-03', 'pozo', H, ['2026-12-03']), 'feriado');
  assert.equal(M.claseEfectiva('2026-12-14', 'bajada', H, []), 'normal'); assert.equal(M.claseEfectiva('2026-12-17', 'bajada', H, []), 'franco_trabajado');
  assert.equal(M.claseSugerida('2026-12-05', H, []).clase, 'pozo'); assert.equal(M.claseSugerida('2026-12-14', H, []).clase, 'bajada'); assert.equal(M.claseSugerida('2026-12-01', H, []).clase, 'subida');
  const f = dia(tr, 'noche', 'franco_trabajado'); assert.equal(f.e100 + f.e100n, 8); });
t('feriado de noche 16 h al 100%', () => { const r = M.clasificarDia({ tramos: [{ a: 0, b: 8, tipo: 'trabajo' }, { a: 8, b: 10, tipo: 'viaje' }, { a: 18, b: 20, tipo: 'viaje' }, { a: 20, b: 24, tipo: 'trabajo' }], turno: 'noche', clase: 'feriado' });
  assert.equal(r.e100 + r.e100n, 16); assert.equal(r.e100n, 9); });
t('valor hora y coeficientes (ejemplo)', () => {
  const s = { basico: 1800000, antiguedad: 0, pazSocial: 0, adicionalCampo: 0 }; assert.equal(M.valorHora(s), 10000);
  const L = M.liquidar([{ normales: 8, e50: 2, e50n: 0, e100: 0, e100n: 0, viaje: 0, alojamiento: 'hotel', viandas: { v8: 1 } }], { ...s, viandas: { v8: 100 } });
  assert.equal(L.montos.e50, 30000); assert.equal(L.desarraigo.monto, 30000 * 0.1 + 6000); assert.equal(L.montos.presentismo, Math.round((1800000 + 30000 + 9000) * 0.06 * 100) / 100); assert.equal(L.noRemunerativo, 100); });
t('diagrama rotativo con historial', () => {
  const H = [{ desde: '2024-03-01', bloques: [{ tipo: 'dia', dias: 7 }, { tipo: 'franco', dias: 7 }] }, { desde: '2026-02-11', bloques: [{ tipo: 'dia', dias: 14 }, { tipo: 'franco', dias: 7 }, { tipo: 'noche', dias: 14 }, { tipo: 'franco', dias: 7 }] }];
  assert.equal(M.tipoDelDia('2026-12-02', H).turno, 'dia'); assert.equal(M.tipoDelDia('2026-12-16', H).tipo, 'franco'); assert.equal(M.tipoDelDia('2026-12-23', H).turno, 'noche'); assert.equal(M.tipoDelDia('2024-03-09', H).tipo, 'franco'); });
t('sueldo del mes con escala, paritarias y bonos', () => {
  const cfg = { claves: { pazSocial: 1, adicionalCampo: 1, antiguedadPct: 1, presentismo: 1, v8: 1, v10: 1, desayuno: 1, merienda: 1, v22: 1, asigVdaCompFija: 1, asigVacaMuerta: 1, bonoDesmontaje: 1, bonoProductividad: 1 }, defecto: { presentismo: 0.06 },
    escala: [{ desde: '2026-01', cat: 'VI', basico: 1000000 }, { desde: '2026-01', cat: 'IX', basico: 1200000 }],
    valores: [{ desde: '2026-01', clave: 'pazSocial', valor: 50000 }, { desde: '2026-01', clave: 'v8', valor: 100 }, { desde: '2026-06', clave: 'v8', valor: 120 }, { desde: '2026-01', clave: 'antiguedadPct', valor: 1 }, { desde: '2026-01', clave: 'bonoDesmontaje', valor: 1000 }],
    paritarias: [{ mes: '2026-07', pct: 6, remunerativo: true }, { mes: '2026-08', pct: 4, remunerativo: false, pasaAlBasico: '2026-10' }] };
  const s7 = M.sueldoDe('2026-07', 'VI', cfg, { antiguedadAnios: 2, bonos: [{ mes: '2026-07', tipo: 'desmontaje', cantidad: 3 }] });
  assert.equal(s7.basico, 1060000); assert.equal(s7.antiguedad, 21200); assert.equal(s7.viandas.v8, 120); assert.deepEqual(s7.bonos, [3000]); assert.equal(s7.presentismo, 0.06);
  const s8 = M.sueldoDe('2026-08', 'VI', cfg, {}); assert.equal(s8.basico, 1060000); assert.equal(s8.paritariaNoRem, 40000);
  const s10 = M.sueldoDe('2026-10', 'VI', cfg, {}); assert.equal(s10.basico, 1100000); assert.equal(s10.paritariaNoRem, 0);
  assert.equal(M.sueldoDe('2025-12', 'VI', cfg, {}).sinEscala, true); });
t('clase sugerida por diagrama y feriados', () => {
  const H = [{ desde: '2026-12-01', bloques: [{ tipo: 'trabajo', dias: 14, turno: 'dia' }, { tipo: 'franco', dias: 7 }] }];
  assert.equal(M.claseSugerida('2026-12-01', H, []).clase, 'subida'); assert.equal(M.claseSugerida('2026-12-08', H, [{ fecha: '2026-12-08' }]).clase, 'feriado');
  assert.equal(M.claseSugerida('2026-12-16', H, []).clase, 'franco_trabajado'); assert.equal(M.claseSugerida('2026-12-14', H, []).ultimo, true); });
t('antigüedad por fecha de ingreso y bono productividad por categoría', () => {
  assert.equal(M.aniosCumplidos('2022-02-17', '2025-12'), 3); assert.equal(M.aniosCumplidos('2022-02-17', '2026-01'), 3);
  assert.equal(M.aniosCumplidos('2022-02-17', '2026-02'), 4); assert.equal(M.aniosCumplidos('2022-02-17', '2026-10'), 4);
  const cfg = { escala: [{ desde: '2026-01', cat: 'IX', basico: 1000000 }, { desde: '2026-01', cat: 'V', basico: 800000 }],
    valores: [{ desde: '2026-01', clave: 'antiguedadPct', valor: 0.5 }, { desde: '2026-01', clave: 'bonoProductividad', valor: 100 }, { desde: '2026-01', clave: 'bonoProd_IX', valor: 200 }],
    claves: { antiguedadPct: 1, bonoProductividad: 1, bonoProd_IX: 1, bonoProd_V: 1 }, paritarias: [] };
  const bonos = [{ mes: '2026-10', tipo: 'productividad', cantidad: 10 }];
  const ix = M.sueldoDe('2026-10', 'IX', cfg, { ingreso: '2022-02-17', antiguedadAnios: 9, bonos });
  assert.equal(ix.antiguedad, 20000); assert.equal(ix.bonos[0], 2000);
  const v = M.sueldoDe('2026-10', 'V', cfg, { antiguedadAnios: 2, bonos }); assert.equal(v.antiguedad, 8000); assert.equal(v.bonos[0], 1000);
});
t('de corrido de noche: el día de 24 h va entero al 50%; después de un franco trabajado no se paga el descanso', () => {
  const T = (d, h) => ({ desde: d, hasta: h, tipo: 'trabajo' }), D = { desde: '10:00', hasta: '18:00', tipo: 'descanso' }, n = (f, tr) => ({ fecha: f, clase: 'pozo', turno: 'noche', alojamiento: 'hotel', tramos: tr });
  const r = M.calcularMes('2026-03', [n('2026-03-15', [T('16:00', '00:00')]), n('2026-03-16', [T('00:00', '00:00')]), n('2026-03-17', [T('00:00', '10:00'), D, T('18:00', '00:00')])], { basico: 1, viandas: {} }, []);
  assert.deepEqual(r.dias.map(d => [d.normales, d.e50, d.e50n]), [[4, 4, 0], [0, 15, 9], [8, 6, 2]]);
  const b = c => M.calcularMes('2026-03', [{ fecha: '2026-03-10', clase: c, turno: 'dia', alojamiento: 'casa', tramos: [T('00:00', '00:00')] }, { fecha: '2026-03-11', clase: 'normal', turno: 'dia', alojamiento: 'casa', tramos: [T('07:00', '12:00'), T('13:00', '17:00')] }], { basico: 1, viandas: {} }, c === 'feriado' ? ['2026-03-10'] : []).liquidacion;
  assert.equal(b('franco_trabajado').descansoCorto.total, 0); assert.equal(b('franco_trabajado').horas.e50, 1);
  assert.equal(b('feriado').descansoCorto.total, 7);
});
t('mutual: 3 % de remunerativo + Vaca Muerta + viandas + sumas del acta', () => {
  const m = M.descuentos({ remunerativo: 1000000, baseMutualNR: 200000 }, { asigVacaMuerta: 100000 }).items.find(x => x.k === 'mutual');
  assert.equal(m.base, 1300000); assert.equal(m.monto, 39000);
});
t('licencia que no pierde el presentismo, complemento trimestral y acta sin Vaca Muerta antes de abril de 2026', () => {
  const s = { basico: 300000, presentismo: 0.06, valorDiaLicencia: 20000, viandas: {}, asigVacaMuerta: 100000, noRemFijos: 100000, paritariaNoRemPct: 2, complPresTrim: 25000 };
  const lic = l => [{ fecha: '2026-02-03', clase: 'licencia', lugar: l, tramos: [] }];
  const a = M.calcularMes('2026-02', lic('Mudanza'), Object.assign({ periodo: '2026-03' }, s), []).liquidacion;
  assert.equal(a.montos.presentismo, 18600); assert.equal(a.remunerativo, 300000 + 10000 + 18600 + 25000); assert.equal(a.snr.rem, 7072);
  const b = M.calcularMes('2026-02', lic('Mudanza'), Object.assign({ periodo: '2026-04' }, s), []).liquidacion; assert.equal(b.snr.rem, 9072);
  assert.equal(M.calcularMes('2026-02', lic('Enfermedad'), Object.assign({ periodo: '2026-03' }, s), []).liquidacion.montos.presentismo, 0);
});
t('viandas: la de 10 h desde 10 h justas y la merienda solo si se pasa de las 18', () => {
  const v = tr => M.clasificarDia({ tramos: tr.map(([a, b]) => ({ a, b, tipo: 'trabajo' })), turno: 'dia', clase: 'normal', alojamiento: 'casa' }).viandas;
  assert.deepEqual(v([[7, 17]]), { v8: 1, v10: 1, desayuno: 1, merienda: 0, v22: 0 });
  assert.equal(v([[7, 12], [13, 17]]).v10, 0); assert.equal(v([[7, 12], [13, 18]]).merienda, 0); assert.equal(v([[7, 19]]).merienda, 1); assert.equal(v([[0, 10], [18, 24]]).merienda, 1);
});
t('descuentos y neto (tope, sindical con Vaca Muerta)', () => {
  const d = M.descuentos({ remunerativo: 6000000, bruto: 8000000 }, { topePrevisional: 4000000, asigVacaMuerta: 400000, pctSindical: 2, pctSolidario: 2, pctMutual: 3.8 });
  const m = k => d.items.find(x => x.k === k).monto;
  assert.equal(m('jubilacion'), 440000); assert.equal(m('ley19032'), 120000); assert.equal(m('obraSocial'), 102000); assert.equal(m('anssal'), 18000);
  assert.equal(m('sindical'), 128000); assert.equal(m('solidario'), 128000); assert.equal(m('mutual'), 192000); assert.ok(d.conTope);
  const sinTope = M.descuentos({ remunerativo: 3000000 }, { topePrevisional: 4000000 }); assert.equal(sinTope.items[0].monto, 330000); assert.ok(!sinTope.conTope);
  // la obra social suma Vaca Muerta hasta el tope, y el tope oficial sale solo por mes aunque nadie lo cargue
  const os = v => M.descuentos({ remunerativo: v }, { topePrevisional: 4000000, asigVacaMuerta: 400000 }).items.find(x => x.k === 'obraSocial').base;
  assert.deepEqual([os(3000000), os(3800000), os(5000000)], [3400000, 4000000, 4000000]);
  assert.equal(M.sueldoDe('2026-04', 'IX', {}, {}).topePrevisional, 4162913); assert.equal(M.topeDe('2026-01', 9, '2026-01'), 3731212);
  assert.equal(M.topeDe('2027-02', 6000000, '2027-01'), 6000000); assert.equal(M.topeDe('2027-02', 1, '2026-05'), 4967184); assert.equal(M.topeDe('2025-10', 0, ''), 0);
});
t('mes completo: la noche del 31 pasa al mes siguiente', () => {
  const regs = [{ fecha: '2026-12-30', turno: 'noche', clase: 'normal', alojamiento: 'hotel', tramos: [{ desde: '20:00', hasta: '08:00', tipo: 'trabajo' }] },
                { fecha: '2026-12-31', turno: 'noche', clase: 'normal', alojamiento: 'hotel', tramos: [{ desde: '20:00', hasta: '08:00', tipo: 'trabajo' }] }];
  const s = { basico: 1800000, pazSocial: 0, adicionalCampo: 0, antiguedad: 0, viandas: {}, noRemFijos: 500 };
  const r = M.calcularMes('2026-12', regs, s, []);
  assert.deepEqual(r.dias.map(d => d.fecha), ['2026-12-30', '2026-12-31']); assert.equal(r.dias[0].total, 4); assert.equal(r.dias[1].total, 12);
  const e = M.calcularMes('2027-01', regs, s, [{ fecha: '2027-01-01' }]); assert.equal(e.dias[0].clase, 'feriado'); assert.equal(e.dias[0].e100n, 6); assert.equal(e.liquidacion.noRemunerativo, 500); });
t('aumentos propios: remunerativo al básico, no remunerativo como suma y después pasa al básico', () => {
  const cfg = { escala: [{ desde: '2026-01', cat: 'C', basico: 1000000 }], valores: [], claves: { pazSocial: 1, v8: 1 }, defecto: { pazSocial: 100000, v8: 1000 } };
  const aum = [{ pct: 10, desde: '2026-06', rem: true, items: ['basico'] }, { pct: 5, desde: '2026-08', hasta: '2026-09', rem: false, pasaAlBasico: true, items: ['basico', 'adicionales', 'viandas'] }];
  const s = p => M.sueldoDe(p, 'C', cfg, { aumentos: aum });
  assert.equal(s('2026-05').basico, 1000000);
  assert.equal(s('2026-06').basico, 1100000);
  const ago = s('2026-08'); assert.equal(ago.basico, 1100000); assert.equal(ago.paritariaNoRem, 60000); assert.equal(ago.viandas.v8, 1050);
  const oct = s('2026-10'); assert.equal(oct.basico, 1155000); assert.equal(oct.pazSocial, 105000); assert.equal(oct.paritariaNoRem, 0);
});
t('paritaria por tramos: % sobre la base de antes, sin contar dos veces lo que ya trae la escala', () => {
  const G = 'Paritaria de ejemplo';
  const par = [{ grupo: G, mes: '2026-07', pct: 6, remunerativo: true }, { grupo: G, mes: '2026-08', pct: 4, remunerativo: false, pasaAlBasico: '2026-10' },
    { grupo: G, mes: '2026-10', pct: 4, remunerativo: true }, { grupo: G, mes: '2026-10', pct: 3, remunerativo: false, pasaAlBasico: '2027-01' },
    { grupo: G, mes: '2027-01', pct: 3, remunerativo: true }];
  const cfg = { escala: [{ desde: '2026-06', cat: 'C', basico: 1000000 }, { desde: '2026-07', cat: 'C', basico: 1060000 }, { desde: '2026-10', cat: 'C', basico: 1100000 }],
    valores: [{ desde: '2026-06', clave: 'pazSocial', valor: 100000 }, { desde: '2026-10', clave: 'pazSocial', valor: 110000 }], claves: { pazSocial: 1 }, defecto: {}, paritarias: par };
  const s = p => M.sueldoDe(p, 'C', cfg, {});
  assert.equal(s('2026-07').basico, 1060000); assert.equal(s('2026-07').paritariaNoRemPct, 0);
  assert.equal(s('2026-08').basico, 1060000); assert.equal(s('2026-08').paritariaNoRemPct, 4);
  assert.equal(s('2026-10').basico, 1100000); assert.equal(s('2026-10').paritariaNoRemPct, 3); assert.equal(s('2026-10').pazSocial, 110000);
  assert.equal(s('2027-01').basico, 1130000); assert.equal(s('2027-01').pazSocial, 113000); assert.equal(s('2027-01').paritariaNoRemPct, 0);
  // la suma no remunerativa sale del remunerativo del mes
  const r = M.calcularMes('2026-08', [], Object.assign(s('2026-08'), { presentismo: 0 }), []);
  // sobre la escala de antes de la paritaria: 4 % ÷ 1,06 del remunerativo del mes
  assert.equal(s('2026-08').paritariaNoRemEf, 3.77); assert.equal(s('2026-10').paritariaNoRemEf, 2.73);
  assert.equal(r.liquidacion.snr.rem, Math.round(r.liquidacion.remunerativo * 3.77 / 100 * 100) / 100);
});
t('un valor cargado en un mes de paritaria ya trae el aumento: no se sube dos veces', () => {
  const G = 'Paritaria de ejemplo';
  const cfg = { escala: [{ desde: '2026-04', cat: 'C', basico: 1000000 }], claves: { asigVacaMuerta: 1, v8: 1 }, defecto: {},
    valores: [{ desde: '2026-04', clave: 'asigVacaMuerta', valor: 100000 }, { desde: '2026-04', clave: 'v8', valor: 1000 }, { desde: '2026-07', clave: 'v8', valor: 1060 }],
    paritarias: [{ grupo: G, mes: '2026-07', pct: 6, remunerativo: true }, { grupo: G, mes: '2026-10', pct: 4, remunerativo: true }] };
  const s = p => M.sueldoDe(p, 'C', cfg, {});
  assert.equal(s('2026-07').basico, 1060000); assert.equal(s('2026-07').viandas.v8, 1060); assert.equal(s('2026-07').asigVacaMuerta, 106000);
  assert.equal(s('2026-10').basico, 1100000); assert.equal(s('2026-10').viandas.v8, 1100); assert.equal(s('2026-10').asigVacaMuerta, 110000);
});
t('licencia: se descuenta el día (fijo ÷ 30) y se paga el valor por día', () => {
  const s = { basico: 1500000, antiguedad: 0, pazSocial: 0, adicionalCampo: 0, viandas: {}, presentismo: 0, valorDiaLicencia: 100000 };
  const regs = [{ fecha: '2026-02-03', clase: 'licencia', lugar: 'Enfermedad', tramos: [] }, { fecha: '2026-02-04', clase: 'licencia', lugar: 'Enfermedad', tramos: [] }];
  const L = M.calcularMes('2026-02', regs, s, []).liquidacion;
  assert.equal(L.licencia.dias, 2); assert.equal(L.licencia.pago, 200000); assert.equal(L.licencia.descuento, -100000);
  assert.equal(L.remunerativo, 1600000);
  const conPres = Object.assign({}, s, { presentismo: 0.06 });
  assert.equal(M.calcularMes('2026-02', regs, conPres, []).liquidacion.montos.presentismo, 0);
  assert.ok(M.calcularMes('2026-02', [{ fecha: '2026-02-03', clase: 'licencia', lugar: 'Mudanza', tramos: [] }], conPres, []).liquidacion.montos.presentismo > 0);
});
t('descansos cortos: cuentan para el día en que empiezan y por día suman hasta 7 h', () => {
  const T = (d, h, tipo) => ({ desde: d, hasta: h, tipo: tipo || 'trabajo' });
  const r = M.descansosCortos([
    { fecha: '2027-08-12', tramos: [T('00:00', '09:00'), T('09:00', '16:00', 'descanso'), T('16:00', '21:00'), T('21:00', '00:00', 'descanso')] },
    { fecha: '2027-08-13', tramos: [T('00:00', '09:00'), T('09:00', '16:00', 'descanso'), T('16:00', '00:00')] }], '2027-08-01', '2027-08-31');
  assert.deepEqual(r.lista, [{ fecha: '2027-08-13', horas: 7 }]); assert.equal(r.total, 7);
  // el hueco que empieza a las 00:00 es del día siguiente, no del que terminó a medianoche
  const r2 = M.descansosCortos([
    { fecha: '2027-08-14', tramos: [T('00:00', '09:00'), T('09:00', '16:00', 'descanso'), T('16:00', '00:00')] },
    { fecha: '2027-08-15', tramos: [T('05:00', '09:00'), T('16:00', '22:00')] }], '2027-08-01', '2027-08-31');
  assert.deepEqual(r2.lista, [{ fecha: '2027-08-14', horas: 7 }]);
});
t('pozo 00-09 y 16-00 en turno día: normales solo 08–09 y 16–17, el resto es extra (como la planilla de la empresa)', () => {
  const r = M.clasificarDia({ tramos: [{ a: 0, b: 9, tipo: 'trabajo' }, { a: 9, b: 16, tipo: 'descanso' }, { a: 16, b: 24, tipo: 'trabajo' }], turno: 'dia', clase: 'normal' });
  assert.equal(r.normales, 2); assert.equal(r.e50, 6); assert.equal(r.e50n, 9);
});
t('descansos de 7 h o menos se pagan al 50% (nocturnas si caen de 21 a 6)', () => {
  const T = (d, h, tipo) => ({ desde: d, hasta: h, tipo: tipo || 'trabajo' });
  const s = { basico: 1800000, antiguedad: 0, pazSocial: 0, adicionalCampo: 0, viandas: {}, bonos: [] };
  const regs = [{ fecha: '2027-08-10', turno: 'dia', clase: 'pozo', tramos: [T('00:00', '09:00'), T('09:00', '16:00', 'descanso'), T('16:00', '00:00')] },
    { fecha: '2027-08-12', turno: 'dia', clase: 'pozo', tramos: [T('08:00', '12:00'), T('13:00', '17:00'), T('20:00', '00:00')] },
    { fecha: '2027-08-13', turno: 'dia', clase: 'pozo', tramos: [T('03:00', '09:00')] }];
  const L = M.calcularMes('2027-08', regs, s, []).liquidacion;
  assert.equal(L.descansoCorto.total, 13);
  // y lo que sigue a un descanso corto no tiene horas normales: 16–17 del 10 y 08–09 del 13 también van al 50%
  assert.equal(L.sinDescanso.total, 2); assert.equal(L.horas.e50, 21); assert.equal(L.horas.e50n, 18);
});
t('sin descanso suficiente, las horas normales también se pagan al 50%', () => {
  const T = (d, h, tipo) => ({ desde: d, hasta: h, tipo: tipo || 'trabajo' }), base = [T('08:00', '12:00'), T('13:00', '17:00')];
  const s = { basico: 1800000, antiguedad: 0, pazSocial: 0, adicionalCampo: 0, viandas: {}, bonos: [] };
  const D = (f, tramos, turno, clase) => ({ fecha: '2027-08-' + f, turno: turno || 'dia', clase: clase || 'pozo', tramos }), H = (rs, fer) => { const h = M.calcularMes('2027-08', rs, s, fer || []).liquidacion.horas; return [h.normales, h.e50, h.e50n, h.e100, h.e100n]; };
  // de corrido al otro día: el segundo día no tiene horas normales
  assert.deepEqual(H([D('10', [T('07:00', '00:00')]), D('11', [T('00:00', '12:00'), T('13:00', '17:00')])]), [8, 16, 9, 0, 0]);
  // turno noche: descanso de 7 h de día y la noche siguiente va toda al 50%
  const n1 = f => D(f, [T('00:00', '10:00'), T('10:00', '17:00', 'descanso'), T('17:00', '00:00')], 'noche');
  assert.deepEqual(H([D('13', [T('16:00', '00:00')], 'noche'), n1('14'), D('15', [T('00:00', '10:00')], 'noche')]), [8, 23, 11, 0, 0]);
  // con 8 h de descanso todo sigue igual; y si lo que sigue es un feriado, el descanso no se paga aparte
  const n8 = f => D(f, [T('00:00', '10:00'), T('10:00', '18:00', 'descanso'), T('18:00', '00:00')], 'noche'), a = M.calcularMes('2027-08', [n8('20'), n8('21')], s, []).liquidacion;
  assert.equal(a.sinDescanso.total, 0); assert.equal(a.descansoCorto.total, 0);
  const b = M.calcularMes('2027-08', [D('24', base), D('25', [T('00:00', '00:00')], 'dia', 'feriado'), D('26', [T('07:00', '17:00')])], s, [{ fecha: '2027-08-25' }]).liquidacion;
  assert.equal(b.descansoCorto.total, 7); assert.equal(b.sinDescanso.total, 8); assert.deepEqual([b.horas.e50, b.horas.e50n], [11, 6]);
});
t('descansos de 7 h: cada hora va al día en que cae, al 100% si es feriado, y vale el que viene del mes anterior', () => {
  const T = (d, h, tipo) => ({ desde: d, hasta: h, tipo: tipo || 'trabajo' }), s = { basico: 1800000, antiguedad: 0, pazSocial: 0, adicionalCampo: 0, viandas: {}, bonos: [] };
  const D = (fecha, d, h) => ({ fecha, turno: 'dia', clase: 'pozo', tramos: [T(d, h)] });
  const r = M.calcularMes('2027-08', [D('2027-07-31', '06:00', '22:00'), D('2027-08-01', '05:00', '22:00'), D('2027-08-08', '05:00', '22:00'), D('2027-08-09', '05:00', '22:00'), D('2027-08-10', '05:00', '22:00')], s, [{ fecha: '2027-08-09' }]), L = r.liquidacion;
  assert.deepEqual(L.descansoCorto.lista.map(x => Number(x.fecha.slice(8)) + ':' + x.horas), ['1:5', '8:2', '9:7', '10:5']);
  assert.equal(L.descansoCorto.e50n, 12); assert.equal(L.descansoCorto.e100n, 7); assert.deepEqual(L.sinDescanso.lista.map(x => x.fecha.slice(8)), ['01', '10']);
  // un descanso que termina antes de que empiece el feriado sigue sin pagarse aparte
  assert.equal(M.calcularMes('2027-08', [D('2027-08-08', '08:00', '17:00'), D('2027-08-09', '00:00', '00:00')], s, [{ fecha: '2027-08-09' }]).liquidacion.descansoCorto.total, 0);
  // turno noche de 15 a 24: las 3 h de noche están adentro de las normales y se informan
  const c = M.clasificarDia({ tramos: [{ a: 15, b: 24, tipo: 'trabajo' }], turno: 'noche', clase: 'normal' }); assert.deepEqual([c.normales, c.normN, c.e50, c.e50n], [4, 3, 5, 0]);
});
console.log(n + ' pruebas OK');
