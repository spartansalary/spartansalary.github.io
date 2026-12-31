/* Lectura de recibos: con líneas de texto como las que devuelve pdf.js (valores de ejemplo). */
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path');
const ctx = { window: {}, console }; ctx.window.SS = { pantallas: {}, esc: s => s, numAR: v => { let t = String(v).trim(); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); else if ((t.match(/\./g) || []).length > 1 || /^\d{1,3}\.\d{3}$/.test(t)) t = t.replace(/\./g, ''); const n = Number(t); return isFinite(n) ? n : null; } };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/recibo.js'), 'utf8'), ctx);
const I = ctx.window.SS.reciboInterpretar;
const r = I([
  'EMPRESA EJEMPLO S.A.   Período: 11/2026',
  '0001 SUELDO BASICO 30,00 4.000.000,00',
  '0010 HS EXTRAS 50% 61,50 1.200.500,50',
  '0011 HS EXTRAS 50% NOCTURNAS 9,00 190.000,00',
  '0020 HS EXTRAS 100% 22,00 700.000,00',
  '0021 HS EXTRAS 100% NOCT 4,00 150.000,00',
  '0030 PAZ SOCIAL 300.000,00',
  '0040 ADICIONAL TORRE/CAMPO 250.000,00',
  '0050 DESARRAIGO DFD 10% 180.000,00',
  '0060 PRESENTISMO 6% 400.000,00',
  '0100 VIANDA 8 HS 20,00 190.000,00',
  '0101 VIANDA 22 HS 18,00 171.000,00',
  '0102 DESAYUNO 14,00 56.000,00',
  'TOTAL HABERES 8.000.000,00',
  'NETO A COBRAR 6.500.000,00'
]);
assert.equal(r.periodo, '2026-11');
assert.deepEqual(JSON.parse(JSON.stringify(r.horas)), { e50: 61.5, e50n: 9, e100: 22, e100n: 4 });
assert.equal(r.montos.basico, 4000000); assert.equal(r.montos.e50, 1200500.5); assert.equal(r.montos.desarraigo, 180000); assert.equal(r.montos.presentismo, 400000);
assert.equal(r.montos.bruto, 8000000); assert.equal(r.montos.neto, 6500000);
assert.equal(r.cantidades.v8, 20); assert.equal(r.cantidades.v22, 18); assert.equal(r.cantidades.desayuno, 14);
assert.equal(r.categoria, '');
assert.equal(I(['Periodo de Pago Categoria Cargo Rem. Asig.', 'JULIO 2026 IX TS 100-Z-80%-TIII Operador 1.000.000,00', '0202 SUELDO BASICO 1.000.000,00']).categoria, 'IX');
assert.equal(I(['Categoría: VII', 'Período: 05/2026']).categoria, 'VII');
// la fecha de ingreso no se confunde con el período (antes un recibo de 2026 se iba a 2022)
assert.equal(I(['Fecha de ingreso 15/03/2022', 'Periodo de Pago Categoria', 'FEBRERO 2026 IX TS', 'Lugar y Fecha de Pago 27/02/2026']).periodo, '2026-02');
assert.equal(I(['Fecha de ingreso 15/03/2022', 'Lugar y Fecha de Pago 05/03/2026', 'Fecha deposito 02/03/2026']).periodo, '2026-03');
// descuentos aparte (valores de ejemplo)
{ const d = I(['0300 JUBILACION 11% 500.000,00', '0301 LEY 19032 3% 100.000,00', '0302 OBRA SOCIAL 3% 100.000,00', '0310 DIAS NO TRABAJADOS 2,00 200.000,00', '0001 SUELDO BASICO 30,00 4.000.000,00', 'TOTAL DESCUENTOS 900.000,00']);
  assert.equal(d.descuentos.d_jub, 500000); assert.equal(d.descuentos.d_pami, 100000); assert.equal(d.descuentos.d_os, 100000); assert.equal(d.descuentos.d_tot, 900000);
  assert.equal(d.montos.basico, 4000000); assert.equal(d.montos.e50, undefined);
  const dnt = d.conceptos.find(c => /no trabajados/i.test(c.nombre)); assert.equal(dnt.g, 'lic'); assert.equal(dnt.cantidad, 2); }
// con las columnas del PDF (remunerativo / exento / descuentos), valores de ejemplo
{ const L = ['Cod. Concepto Cant. Sujeto Ret. Exentos Descuentos', '0202 SUELDO BASICO 1.000.000,00', '0216 LIC POR ACCIDENTE 2 200.000,00', '0220 DIAS NO TRABAJADOS P/LIC -100.000,00', '0863 HE 50% ZNC 4 50.000,00',
    '0342 VIANDA 8HS 4 40.000,00', '1405 ASIGNACION VACA MUERTA 300.000,00', '0401 JUBILACION 120.000,00', '0408 OBRA SOCIAL (Sind) 30.000,00', '1222 IMP INGRESO PERSONAL LEY 27743 -10.000,00', '1.150.000,00 340.000,00 140.000,00', 'Total Neto $ 1.350.000,00'];
  L.cols = [null, 'rem', 'rem', 'rem', 'rem', 'nr', 'nr', 'desc', 'desc', 'desc', 'desc', null];
  const d = I(L);
  assert.deepEqual(JSON.parse(JSON.stringify(d.totales)), { rem: 1150000, nr: 340000, desc: 140000 });
  assert.equal(d.montos.bruto, 1490000); assert.equal(d.montos.neto, 1350000); assert.equal(d.horas.e50, 4); assert.equal(d.cantidades.v8, 4);
  assert.equal(d.descuentos.d_gan, -10000); assert.equal(d.conceptos.filter(c => c.g === 'lic').length, 2); assert.equal(d.conceptos.find(c => c.cod === '1405').g, 'nr'); }

// otro formato: "5000 - Concepto  unidad  base  monto", lo del empleador arriba y dos hojas (todo inventado)
const HOJA = ['EJEMPLO PETROLEO S.A.', 'CALLE FALSA 123 CABA', 'C.U.I.T. 30-00000000-0', 'Q MES AÑO APELLIDO Y NOMBRE N°LEGAJO', '- Noviembre 2026 EJEMPLO JUAN 1', 'FECHA INGRESO CATEGORIA LABORAL C.U.I.L', '16/06/2021 CATEGORÍA VII 20-00000000-0 12/11/2026', 'COSTO TOTAL EMPLEADOR $ 9.000.000,00', 'COD / CONCEPTO UNIDAD BASE MONTO', 'ART 1,39% 100.000,00 1.390,00', '6061 -Contrib. Solid. Prog. Soc 80.000,00', 'SUELDO BRUTO $ 1.890.000,00', 'COD / CONCEPTO UNIDAD BASE MONTO'];
{
  const e = I(HOJA.concat(['Remunerativo', '5000 - Sdo Básico Mensual 500.000,00', '5440 - Horas Extras 50% 40,00 1.000,00 69.000,00', '5444 - Horas Extras 100% 8,00 3.000,00 24.000,00', '5497 - Adic. por Turno 33,00 165.000,00', '5498 - Adic. Zona Desfavorable 85,00 565.250,00', '5499 - Adic. Torre 1,00 100.000,00', 'No Remunerativo', '510M - SNR Acta Jul26 Fijo 10.000,00', '5129 - Vianda Compl. Jerarq/Priv 30,00 120,00 3.600,00', '5132 - Vianda 11,00 4.400,00', '5210 - Vianda Complement. Fija 30,00 100,00 3.000,00',
    'Descuentos', '/321 - Aporte SIJP sobre sueldo 11,00 1.000,00 110,00', '/361 - Aporte O.SOC. sobre suel. 3,00 1.000,00 30,00', '6004 - Cuota mutual Priv. 3% 3,00 30,00', 'COMPOSICION SALARIAL: Remunerativo: $ 1', 'SUELDO NETO $ 1.444.080,00', 'Empleador $ 5,00 Empleador $ 6,00']));
  assert.equal(e.empresa, 'EJEMPLO PETROLEO S.A.'); assert.equal(e.ingreso, '2021-06-16'); assert.equal(e.categoria, 'VII'); assert.equal(e.periodo, '2026-11');
  assert.equal(e.montos.basico, 1230250); assert.deepEqual([e.horas.e50, e.horas.e100], [40, 8]); assert.deepEqual([e.cantidades.v8, e.cantidades.vcomp], [11, 30]);
  assert.deepEqual(JSON.parse(JSON.stringify(e.totales)), { rem: 1423250, nr: 21000, desc: 170 }); assert.equal(e.montos.neto, 1444080); assert.equal(e.montos.nrAsigVda, 3000);
  assert.ok(!e.conceptos.some(c => /contrib|^art/i.test(c.nombre)));
  const a = I(HOJA.concat(['Remunerativo', '/S02 - S.A.C. 700.000,00', 'Descuentos', '/325 - Aporte SIJP sobre Sac 11,00 77.000,00', 'SUELDO NETO $ 623.000,00']));
  assert.equal(a.montos.sac, 700000); assert.equal(a.montos.basico, undefined); assert.equal(a.montos.neto, 623000); assert.equal(a.descuentos.d_jub, 77000);
}

// lo del empleador (contribuciones 050, costo total empleador) no se suma: ni como concepto ni como descuento
{
  const e = I(['Período: 11/2026', '0202 SUELDO BASICO 1.000.000,00', '0401 JUBILACION 110.000,00', 'NETO A COBRAR 890.000,00',
    'COSTO TOTAL EMPLEADOR', '050 CONTRIBUCION JUBILACION 160.000,00', '050 CONTRIB ASIGN FAMILIARES 70.000,00', 'JUBILACION 160.000,00', 'Empleador 90.000,00 Empleador 20.000,00', 'Total Seg. Social: 300.000,00']);
  assert.ok(!e.conceptos.some(c => /CONTRIB|EMPLEADOR|SEG/i.test(c.nombre)), 'quedó algo del empleador');
  assert.equal(e.conceptos.filter(c => c.g === 'desc').length, 1);
  const e2 = I(['Período: 11/2026', '0202 SUELDO BASICO 1.000.000,00', '050 CONTRIBUCION O. SOCIAL 50.000,00', '0401 JUBILACION 110.000,00']);
  assert.equal(e2.conceptos.length, 2);
}

// recibos guardados con el lector anterior: se completan desde los renglones guardados
{
  const C = ctx.window.SS.reciboCompletar;
  const viejo = { montos: { basico: 1000000, desarraigo: 20000 }, cantidades: { desarraigo: 2 }, conceptos: [
    { k: 'desarraigo', g: 'rem', nombre: 'Desarraigo', monto: 20000, cantidad: 2 },
    { k: 'x', g: 'rem', nombre: 'He 50% desarr/dfd 10%', monto: 5000, cantidad: 10 },
    { k: 'x', g: 'rem', nombre: 'Dias desarr/dfd 20%', monto: 30000, cantidad: 3 },
    { k: 'x', g: 'rem', nombre: 'Bono productividad (pp)', monto: 40000 },
    { k: 'x', g: 'nr', nombre: 'Asig vda comp fija', monto: 300000 },
    { k: 'x', g: 'nr', nombre: 'Asignacion vaca muerta', monto: 200000 },
    { k: 'x', g: 'nr', nombre: 'Snr acta mteyss vianda', monto: 10000 },
    { k: 'x', g: 'nr', nombre: 'Snr acta mteyss', monto: 50000 },
    { k: 'd_jub', g: 'desc', nombre: 'Jubilación', monto: 110000 }] };
  const n = C(viejo);
  assert.equal(n.montos.desarraigo, 55000); assert.equal(n.cantidades.desarraigo, 5); assert.equal(n.montos.bonos, 40000);
  assert.equal(n.montos.nrAsigVda, 300000); assert.equal(n.montos.nrVacaMuerta, 200000); assert.equal(n.montos.nrSnrVianda, 10000); assert.equal(n.montos.nrSnr, 50000);
}

// no remunerativos que la app no tiene: se estiman con el recibo del mes anterior
{
  const E = ctx.window.SS.reciboEstimarNR;
  const calc = { sueldo: { viandas: { v8: 1000 }, asigVdaCompFija: 0, asigVacaMuerta: 0 }, liquidacion: { viandas: { v8: 10 }, remunerativo: 2000000, noRemunerativo: 10000, bruto: 2010000, neto: 1800000, snr: null } };
  const ant = { montos: { v8: 8000, nrAsigVda: 2000, nrSnrVianda: 500, nrSnr: 40000, nrVacaMuerta: 300000 }, totales: { rem: 1000000 }, conceptos: [] };
  E(calc, ant);
  const L = calc.liquidacion;
  assert.equal(L.estimadoNR.nrAsigVda, 2000); assert.equal(L.estimadoNR.nrVacaMuerta, 300000);
  assert.equal(L.estimadoNR.nrSnrVianda, 600);   // 500 / (8000 + 2000) × (10.000 + 2.000)
  assert.equal(L.estimadoNR.nrSnr, 80000);       // 4% de 2.000.000
  assert.equal(L.bruto, 2010000 + 2000 + 300000 + 600 + 80000);
}
// asignación vianda: la mitad del impuesto a las ganancias del recibo (valores de ejemplo), sin sumarla dos veces
{
  const A = ctx.window.SS.reciboAsigVianda, c = { liquidacion: { noRemunerativo: 1000, bruto: 5000, neto: 4000 } };
  const rec = (gan, av) => ({ montos: av ? { nrAsigVianda: av } : {}, conceptos: gan == null ? [] : [{ k: 'd_gan', g: 'desc', nombre: 'Imp ingreso personal ley 27743', monto: gan }, { k: 'd_otro', g: 'desc', nombre: 'Rect/dev gcias period anterior', monto: -900 }] });
  A(c, rec(600, 300)); A(c, rec(600, 300));
  assert.equal(c.liquidacion.asigVianda.monto, 300); assert.equal(c.liquidacion.bruto, 5300); assert.equal(c.liquidacion.neto, 4300 - 600 + 900); assert.equal(c.liquidacion.soloRecibo.gan, -300);   // las ganancias del recibo se descuentan una sola vez
  A(c, rec(-500)); assert.equal(c.liquidacion.bruto, 5000);           // devolución: no se paga
  A(c, rec(null, 250)); assert.equal(c.liquidacion.bruto, 5250); assert.equal(c.liquidacion.asigVianda.calculada, false);
  A(c, null); assert.equal(c.liquidacion.neto, 4000); assert.equal(c.liquidacion.bruto, 5000);
  const e = { liquidacion: { noRemunerativo: 1000, bruto: 5000, neto: 4000, estimadoNR: { nrSnr: 100, nrVacaMuerta: 50 } } };
  A(e, { montos: { nrVacaMuerta: 50 }, conceptos: [{ k: 'nrVacaMuerta', g: 'nr', nombre: 'Asignacion vaca muerta', monto: 50 }] }); assert.equal(e.liquidacion.bruto, 4900); assert.deepEqual(e.liquidacion.estimadoNR, { nrVacaMuerta: 50 });
  // los días de desarraigo no suman las horas extras de desarraigo, ni en lo que ya estaba guardado
  const D = q => ctx.window.SS.reciboCompletar({ montos: {}, cantidades: { desarraigo: q }, conceptos: [['Dias desarr/dfd 10%', 4], ['He 50% desarr/dfd 10%', 30], ['Dias desarr/dfd 20%', 2], ['He 50%n desarr/dfd 10%', 8]].map(x => ({ k: 'desarraigo', g: 'rem', nombre: x[0], cantidad: x[1], monto: 100 })) }).cantidades.desarraigo;
  assert.deepEqual([D(6), D(44), D(undefined), D(7)], [6, 6, 6, 7]);
  assert.equal(c.liquidacion.noRemunerativo, 1000);
}
// bonos: horas con decimales y deducción con la tabla del usuario (valores de ejemplo)
{
  const b = I(['Período: 11/2026', '0202 SUELDO BASICO 1.000.000,00', '0255 BONO PRODUCTIVIDAD (PP) 49,2 98.400,00', '0256 BONO MONTAJE/DESMONTAJE (PP) 1 5.000,00', '0263 BONO PAZ SOCIAL 200.000,00']);
  assert.equal(b.conceptos.find(c => c.cod === '0255').cantidad, 49.2); assert.equal(b.montos.bonos, 103400);
  const S = ctx.window.SS; Object.assign(ctx, { SS: S, SSMotor: require('../motor.js') });
  ['mibono', 'bonos'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/' + f + '.js'), 'utf8'), ctx));
  // montaje por día según cuánto duró (valores de ejemplo): con la cantidad del recibo hay una sola respuesta
  const mon = { id: 7, nombre: 'Montaje / desmontaje', tramos: [{ desde: 1, hasta: 3, valor: 10000 }, { desde: 4, hasta: 4, valor: 5000 }, { desde: 5, hasta: '', valor: 2000 }] }, dm = (monto, cantidad) => S.deducirBono({ nombre: 'Bono montaje/desmontaje', monto, cantidad }, [{ id: 8, nombre: 'Montaje viejo', valor: 5000 }, mon]);
  assert.deepEqual([[10000, 1], [20000, 4], [4000, 2]].map(x => { const o = dm(...x)[0]; return o.def.id + ':' + o.cantidad + ':' + o.tramo.desde; }), ['7:1:1', '7:4:4', '7:2:5']);
  assert.equal(dm(10000, null).filter(o => o.def.id === 7).length, 3); assert.equal(dm(10000, null)[0].cantidad, 1);
  const filas = S.bonosDelRecibo(b); assert.equal(filas.length, 2);
  const defs = [{ id: 1, nombre: 'Productividad 16', tramos: [{ desde: 10, hasta: 11.99, valor: 1517 }, { desde: 12, hasta: 13.99, valor: 2000 }] }, { id: 2, nombre: 'Montaje', valor: 2500, tramos: [] }];
  let o = S.deducirBono(filas[0], defs); assert.equal(o.length, 1); assert.equal(o[0].cantidad, 49.2); assert.equal(o[0].tramo.desde, 12);
  o = S.deducirBono({ nombre: 'Bono productividad (pp)', monto: 98400, cantidad: null }, defs); assert.equal(o.length, 1); assert.equal(o[0].cantidad, 49.2);
  assert.equal(S.deducirBono({ nombre: 'Bono productividad (pp)', monto: 98437, cantidad: null }, defs).length, 0);
  assert.equal(S.deducirBono({ nombre: 'Bono productividad (pp)', monto: 12000, cantidad: null }, defs).length, 0);   // 6 h no pueden promediar 12
  o = S.deducirBono(filas[1], defs); assert.equal(o[0].cantidad, 2);
}
console.log('lectura de recibo OK');
