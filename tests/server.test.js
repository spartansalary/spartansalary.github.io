/* Pruebas de punta a punta del servidor (Code.gs) con el simulador de Apps Script. */
const assert = require('assert');
const { crearEntorno } = require('./gas-mock');
const G = crearEntorno();
let n = 0; const t = (nombre, f) => { f(); n++; console.log('ok', nombre); };
const ok = r => { if (!r.ok) throw new Error(r.error); return r.r; };
const falla = (r, re) => { assert.equal(r.ok, false, 'debía fallar'); assert.match(r.error, re); };

let adm, mati;
t('crear administrador y entrar', () => {
  G.__.establecerUsuario_('admin', 'claveSegura1', 'admin');
  falla(G.llamar('login', 'admin', 'mala'), /incorrectos/);
  adm = ok(G.llamar('login', 'Admin', 'claveSegura1', true));
  assert.equal(adm.rol, 'admin'); assert.ok(adm.token && adm.dispositivo);
  assert.equal(ok(G.llamar('validarSesion', adm.token)).usuario, 'admin');
});
t('registro queda pendiente hasta que el admin aprueba', () => {
  falla(G.llamar('registrar', 'mati', 'claveSegura2', 'mati@gmail.com', true, 'Mati Ejemplo', 'av7', 'XX'), /categoría/);
  ok(G.llamar('registrar', 'mati', 'claveSegura2', 'mati@gmail.com', true, 'Mati Ejemplo', 'av7', 'vi'));
  falla(G.llamar('login', 'mati', 'claveSegura2'), /pendiente/);
  const av = ok(G.llamar('api', adm.token, 'avisos', []));
  assert.equal(av[0].tipo, 'registro'); assert.match(av[0].texto, /cat\. VI/);
  falla(G.llamar('api', 'token-falso', 'inicio', []), /SESION/);
  assert.equal(ok(G.llamar('api', adm.token, 'adminResolverRegistro', ['mati', true])), 'aprobado');
  mati = ok(G.llamar('login', 'mati', 'claveSegura2', true));
  assert.equal(mati.categoria, 'VI'); assert.equal(mati.imagen, 'av7');
  falla(G.llamar('api', mati.token, 'adminListar', []), /administrador/);
});
t('el administrador carga escala, valores, paritaria y lugar', () => {
  ok(G.llamar('api', adm.token, 'adminGuardarEscala', ['2026-01', [{ cat: 'VI', basico: 1000000 }, { cat: 'IX', basico: 1200000 }]]));
  ok(G.llamar('api', adm.token, 'adminGuardarValores', ['2026-01', { pazSocial: 50000, v8: 100, presentismo: 0.06, nada: 5 }]));
  const cfg = ok(G.llamar('api', adm.token, 'adminGuardarParitaria', [{ nombre: 'Tramo julio', mes: '2026-07', pct: 6, remunerativo: true }]));
  assert.equal(cfg.escala.length, 2); assert.equal(cfg.valores.length, 3); assert.equal(cfg.paritarias[0].pct, 6);
  assert.equal(ok(G.llamar('api', adm.token, 'adminGuardarLugar', [{ nombre: 'Añelo', alojamiento: 'hotel' }]))[0].alojamiento, 'hotel');
  const av = ok(G.llamar('api', mati.token, 'avisos', []));
  assert.ok(av.some(a => a.tipo === 'paritaria'));
});
t('inicio del usuario con su planilla propia', () => {
  const r = ok(G.llamar('api', mati.token, 'inicio', []));
  assert.equal(r.usuario.categoria, 'VI'); assert.deepEqual(r.dias, []);
  // solo ve los valores de su categoría; el administrador ve todas
  assert.deepEqual(r.config.escala.map(x => x.cat), ['VI']); assert.deepEqual(r.usuario.categoriasVistas, ['VI']);
  assert.equal(ok(G.llamar('api', adm.token, 'inicio', [])).config.escala.length, 2);
  const u = G.__.leerUsuarios_().find(x => x.usuario === 'mati');
  assert.ok(u.ssId && u.ssId !== G.maestra.getId()); assert.deepEqual(G.libros[u.ssId].editores, ['mati@gmail.com']);
});
t('diagrama, días, francos, deuda y recibo', () => {
  falla(G.llamar('api', mati.token, 'guardarDiagrama', ['2026-12-01', [{ tipo: 'trabajo', dias: 14 }]]), /franco/);
  const d = ok(G.llamar('api', mati.token, 'guardarDiagrama', ['2026-12-01', [{ tipo: 'trabajo', dias: 14, turno: 'dia' }, { tipo: 'franco', dias: 7 }, { tipo: 'trabajo', dias: 14, turno: 'noche' }, { tipo: 'franco', dias: 7 }]]));
  assert.equal(d.length, 1);
  falla(G.llamar('api', mati.token, 'guardarDia', [{ fecha: '2026-12-02', tramos: [{ desde: '25:00', hasta: '08:00' }] }]), /Horario/);
  ok(G.llamar('api', mati.token, 'guardarDia', [{ fecha: '2026-12-02', turno: 'dia', clase: 'normal', lugar: '=HACK()', alojamiento: 'hotel', tramos: [{ desde: '06:00', hasta: '08:00', tipo: 'viaje' }, { desde: '08:00', hasta: '20:00', tipo: 'trabajo' }] }]));
  ok(G.llamar('api', mati.token, 'guardarDia', [{ fecha: '2026-12-02', turno: 'dia', clase: 'normal', lugar: 'Añelo', alojamiento: 'hotel', tramos: [{ desde: '08:00', hasta: '20:00', tipo: 'trabajo' }] }]));
  let m = ok(G.llamar('api', mati.token, 'mes', ['2026-12'])).dias;
  assert.equal(m.length, 1); assert.equal(m[0].tramos.length, 1); assert.equal(m[0].lugar, 'Añelo');
  const fr = ok(G.llamar('api', mati.token, 'guardarFranco', [{ fecha: '2026-12-16', arreglo: 'franco_compensatorio' }]));
  assert.equal(fr[0].estado, 'pendiente');
  const de = ok(G.llamar('api', mati.token, 'guardarDeuda', [{ periodo: '2026-11', concepto: 'Extras 50%', horas: 6, monto: 1000 }]));
  assert.equal(de[0].estado, 'pendiente');
  ok(G.llamar('api', mati.token, 'guardarRecibo', [{ periodo: '2026-11', bruto: 100, neto: 80, conceptos: [] }, { dif: 1 }]));
  assert.equal(ok(G.llamar('api', mati.token, 'recibos', ['2026-11']))[0].comparacion.dif, 1);
  ok(G.llamar('api', mati.token, 'borrarDia', ['2026-12-02']));
  assert.equal(ok(G.llamar('api', mati.token, 'mes', ['2026-12'])).dias.length, 0);
});
t('fórmulas en texto se guardan como texto', () => {
  ok(G.llamar('api', mati.token, 'guardarDia', [{ fecha: '2026-12-03', lugar: '=IMPORTXML("x")', tramos: [{ desde: '08:00', hasta: '17:00' }] }]));
  const u = G.__.leerUsuarios_().find(x => x.usuario === 'mati');
  const fila = G.libros[u.ssId].getSheetByName('Días').getRange(2, 1, 1, 8).getValues()[0];
  assert.equal(fila[3], '=IMPORTXML("x")'); // el simulador saca el apóstrofo como Sheets: queda texto, no fórmula
});
t('feriados: cualquiera carga, solo el autor o el admin borra', () => {
  const f = ok(G.llamar('api', mati.token, 'agregarFeriado', ['2026-12-08', 'Inmaculada Concepción']));
  assert.equal(f[0].por, 'mati');
  falla(G.llamar('api', mati.token, 'agregarFeriado', ['2026-12-08', 'Otra vez']), /ya está/);
  ok(G.llamar('api', adm.token, 'borrarFeriado', ['2026-12-08']));
});
t('resumen y comparativa solo para el admin', () => {
  ok(G.llamar('api', mati.token, 'guardarResumen', [{ periodo: '2026-11', horas: 200, e50: 60, e100: 10, brutoApp: 100, brutoRecibo: 90, diferencia: 10 }]));
  falla(G.llamar('api', mati.token, 'adminComparar', ['2026-01', '2026-12']), /administrador/);
  const c = ok(G.llamar('api', adm.token, 'adminComparar', ['2026-01', '2026-12']));
  assert.equal(c.filas.length, 1); assert.equal(c.filas[0].categoria, 'VI');
});
t('ubicación, latido y lista de usuarios del admin', () => {
  ok(G.llamar('api', mati.token, 'ubicacion', [-38.35, -68.79, 'Android']));
  ok(G.llamar('api', mati.token, 'latido', ['Android']));
  const l = ok(G.llamar('api', adm.token, 'adminListar', []));
  const m = l.usuarios.find(x => x.usuario === 'mati'); assert.equal(m.online, true); assert.equal(m.categoria, 'VI');
  const ub = ok(G.llamar('api', adm.token, 'adminUbicaciones', [30]));
  assert.equal(ub.ciudades[0].ciudad, 'Añelo');
});
t('cambiar clave cierra las otras sesiones', () => {
  const viejo = mati.token;
  mati = ok(G.llamar('api', mati.token, 'cambiarMiClave', ['claveSegura2', 'claveNueva33', true]));
  falla(G.llamar('api', viejo, 'inicio', []), /SESION/);
  assert.ok(ok(G.llamar('api', mati.token, 'inicio', [])));
});
t('recordatorio diario si no cargó el día', () => {
  G.Date = Date;
  ok(G.llamar('api', mati.token, 'guardarPerfil', [{ recordatorio: '' }]));
  G.recordatoriosDiarios(); // sin recordatorio: no debe fallar ni avisar
  assert.ok(!ok(G.llamar('api', mati.token, 'avisos', [])).some(a => a.tipo === 'recordatorio'));
});
t('aviso del día de cobro según el contador', () => {
  assert.equal(G.esDiaDeCobro_('2026-12-05', { modo: 'dia', dia: 5 }), true);
  assert.equal(G.esDiaDeCobro_('2026-02-28', { modo: 'dia', dia: 31 }), true);
  assert.equal(G.esDiaDeCobro_('2026-12-20', { modo: 'dos', dia: 5, dia2: 20 }), true);
  assert.equal(G.esDiaDeCobro_('2026-12-06', { modo: 'dos', dia: 5, dia2: 20 }), false);
  assert.equal(G.esDiaDeCobro_('2026-10-30', { modo: 'habil' }), true);   // el 31/10/2026 es sábado
  assert.equal(G.esDiaDeCobro_('2026-10-31', { modo: 'habil' }), false);
  const pf = ok(G.llamar('api', mati.token, 'guardarPerfil', [{ cobro: { modo: 'raro', dia: 99, hora: 'x' }, avisoCobro: false }]));
  assert.deepEqual(pf.cobro, { modo: 'dia', dia: 31, dia2: 20, hora: '09:00' }); assert.equal(pf.avisoCobro, 'no');
});
t('cambiar de categoría no muestra sus valores hasta subir un recibo que coincida', () => {
  ok(G.llamar('api', mati.token, 'cambiarMiCategoria', ['IX']));
  let r = ok(G.llamar('api', mati.token, 'inicio', []));
  assert.equal(r.usuario.categoria, 'IX'); assert.deepEqual(r.config.escala.map(x => x.cat), ['VI']);
  assert.equal(ok(G.llamar('api', mati.token, 'desbloquearCategoria', ['IX', '2026-11', 999999])).ok, false);
  assert.equal(ok(G.llamar('api', mati.token, 'desbloquearCategoria', ['IX', '2026-11', 1272000])).ok, true);
  r = ok(G.llamar('api', mati.token, 'inicio', []));
  assert.deepEqual(r.config.escala.map(x => x.cat).sort(), ['IX', 'VI']);
  falla(G.llamar('api', mati.token, 'miPerfil', ['Otro Nombre', null]), /administrador/);
  ok(G.llamar('api', mati.token, 'cambiarMiCategoria', ['VI']));
});
t('cobro mensual: el admin cobra, el usuario avisa la transferencia y el admin confirma', () => {
  assert.equal(ok(G.llamar('api', mati.token, 'inicio', [])).pago.debe, false);
  falla(G.llamar('api', adm.token, 'adminCobrar', ['mati', 5000, '']), /CBU o alias/);
  falla(G.llamar('api', adm.token, 'adminCobrar', ['mati', 5000, 'x']), /alias/);
  falla(G.llamar('api', adm.token, 'adminCobrar', ['admin', 5000, 'alias.ejemplo']), /administrador/);
  falla(G.llamar('api', mati.token, 'adminCobrar', ['mati', 5000, 'alias.ejemplo']), /administrador/);
  ok(G.llamar('api', adm.token, 'adminCobrar', ['mati', 5000, 'alias.ejemplo']));
  let p = ok(G.llamar('api', mati.token, 'inicio', [])).pago;
  assert.equal(p.debe, true); assert.equal(p.monto, 5000); assert.equal(p.alias, 'alias.ejemplo'); assert.equal(p.revision, false);
  let l = ok(G.llamar('api', adm.token, 'adminListar', []));
  assert.equal(l.usuarios.find(x => x.usuario === 'mati').cobro.estado, 'pendiente'); assert.equal(l.destinoCobro, 'alias.ejemplo');
  p = ok(G.llamar('api', mati.token, 'avisarTransferencia', []));
  assert.equal(p.revision, true); assert.equal(p.avisos, 1);
  ok(G.llamar('api', mati.token, 'avisarTransferencia', []));
  falla(G.llamar('api', mati.token, 'avisarTransferencia', []), /2 veces/);
  assert.ok(ok(G.llamar('api', adm.token, 'avisos', [])).some(a => /Transferencia para confirmar/.test(a.titulo)));
  assert.equal(ok(G.llamar('api', adm.token, 'adminListar', [])).usuarios.find(x => x.usuario === 'mati').cobro.estado, 'revision');
  ok(G.llamar('api', adm.token, 'adminConfirmarPago', ['mati']));
  assert.equal(ok(G.llamar('api', mati.token, 'verificarPago', [])).debe, false);
  assert.equal(ok(G.llamar('api', adm.token, 'adminPagos', ['mati'])).pagos.length, 1);
  ok(G.llamar('api', adm.token, 'adminCobrar', ['mati', 0, '']));
  assert.equal(ok(G.llamar('api', adm.token, 'adminListar', [])).usuarios.find(x => x.usuario === 'mati').cobro.monto, 0);
});
t('restaurar contraseña: provisoria por mail, cambio obligatorio y la de siempre sigue valiendo', () => {
  // usuario inexistente o sin Gmail: misma respuesta y ningún mail
  assert.equal(ok(G.llamar('restaurarClave', 'nadie')), 'ok');
  assert.equal(G.correos.length, 0);
  falla(G.llamar('restaurarClave', ''), /usuario/);
  // pedir la provisoria no deja afuera al dueño
  assert.equal(ok(G.llamar('restaurarClave', 'MATI')), 'ok');
  assert.equal(G.correos.length, 1); assert.equal(G.correos[0].to, 'mati@gmail.com');
  const prov = (G.correos[0].body.match(/es: (\S+)/) || [])[1];
  assert.equal(prov.length, 10);
  assert.equal(ok(G.llamar('restaurarClave', 'mati')), 'ok'); assert.equal(G.correos.length, 1);   // enfriamiento: no manda otro enseguida
  const normal = ok(G.llamar('login', 'mati', 'claveNueva33', true));                              // la de siempre funciona y no pide cambio
  assert.ok(!normal.cambiarClave);
  assert.equal(ok(G.llamar('restaurarClave', 'mati')), 'ok');
  G.cache['AUTH_RST_mati'] && delete G.cache['AUTH_RST_mati'];
  ok(G.llamar('restaurarClave', 'mati'));
  const prov2 = (G.correos[G.correos.length - 1].body.match(/es: (\S+)/) || [])[1];
  // la provisoria: entra pero obliga a cambiar, y no deja usar nada más hasta hacerlo
  const p = ok(G.llamar('login', 'mati', prov2, true));
  assert.equal(p.cambiarClave, true); assert.equal(p.dispositivo, '');
  assert.equal(ok(G.llamar('validarSesion', p.token)).cambiarClave, true);
  falla(G.llamar('api', p.token, 'inicio', []), /cambiar la contraseña provisoria/);
  falla(G.llamar('api', p.token, 'cambiarMiClave', [prov2, 'corta']), /8 caracteres/);
  falla(G.llamar('api', p.token, 'cambiarMiClave', [prov2, prov2 + 'xx'.slice(0, 0)]), /distinta de la provisoria/);
  falla(G.llamar('api', p.token, 'cambiarMiClave', ['otra-cosa', 'claveNueva99']), /provisoria no es correcta/);
  const nueva = ok(G.llamar('api', p.token, 'cambiarMiClave', [prov2, 'claveNueva99', true]));
  assert.ok(!nueva.cambiarClave);
  assert.equal(ok(G.llamar('api', nueva.token, 'avisosResumen', [])).noLeidos >= 0, true);
  falla(G.llamar('login', 'mati', prov2), /incorrectos/);                                          // la provisoria ya no sirve
  falla(G.llamar('login', 'mati', 'claveNueva33'), /incorrectos/);
  assert.ok(ok(G.llamar('login', 'mati', 'claveNueva99')).token);
  mati = ok(G.llamar('login', 'mati', 'claveNueva99', true));
});
console.log(n + ' pruebas del servidor OK');
