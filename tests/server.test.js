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
  // la categoría que eligió no se habilita sola: falta el recibo o el administrador
  assert.deepEqual(mati.categoriasVistas, []); assert.deepEqual(ok(G.llamar('api', mati.token, 'inicio', [])).config.escala, []);
  ok(G.llamar('api', adm.token, 'adminVistas', ['mati', ['VI']]));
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
t('restaurar la contraseña con una provisoria por correo', () => {
  G.__.establecerUsuario_('olvido', 'claveVieja1', 'usuario', 'olvido@gmail.com'); G.correos.length = 0;
  assert.equal(ok(G.llamar('restaurarClave', 'no-existe')), 'ok'); assert.equal(G.correos.length, 0);          // no delata quién tiene cuenta
  assert.equal(ok(G.llamar('restaurarClave', 'Olvido')), 'ok'); assert.equal(G.correos.length, 1); assert.equal(G.correos[0].to, 'olvido@gmail.com');
  falla(G.llamar('restaurarClave', 'olvido'), /Esperá/); falla(G.llamar('restaurarClave', ''), /usuario/);
  const prov = /es: ([A-Z2-9]{10})\n/.exec(G.correos[0].body)[1];
  assert.ok(!JSON.stringify(G.cache).includes(prov));                                                          // nunca queda en texto
  assert.ok(ok(G.llamar('login', 'olvido', 'claveVieja1')).token);                                             // la de siempre sigue sirviendo
  const r = ok(G.llamar('login', 'olvido', prov.toLowerCase())); assert.equal(r.cambiarClave, true); assert.ok(!r.token);
  falla(G.llamar('cambiarConProvisoria', 'olvido', 'MALA', 'claveNueva1'), /provisoria/); falla(G.llamar('cambiarConProvisoria', 'olvido', prov, 'corta'), /8 caracteres/); falla(G.llamar('cambiarConProvisoria', 'olvido', prov, prov), /distinta/);
  assert.ok(ok(G.llamar('cambiarConProvisoria', 'olvido', prov, 'claveNueva1', true)).dispositivo);
  falla(G.llamar('login', 'olvido', 'claveVieja1'), /incorrectos/); falla(G.llamar('cambiarConProvisoria', 'olvido', prov, 'claveNueva2'), /provisoria/); assert.ok(ok(G.llamar('login', 'olvido', 'claveNueva1')).token);
  // vencida, con la cuenta desactivada o si el correo no sale
  const K = 'AUTH_PROV_olvido', pide = () => { Object.keys(G.cache).filter(k => /AUTH_(REST|INT)_/.test(k)).forEach(k => delete G.cache[k]); return G.llamar('restaurarClave', 'olvido'); };
  ok(pide()); const p2 = /es: (\w{10})/.exec(G.correos[1].body)[1]; G.cache[K] = JSON.stringify(Object.assign(JSON.parse(G.cache[K]), { vence: Date.now() - 1 })); falla(G.llamar('login', 'olvido', p2), /incorrectos/);
  G.sinCorreo = true; falla(pide(), /No se pudo enviar/); G.sinCorreo = false; assert.ok(!G.cache[K]);
  ok(G.llamar('api', adm.token, 'adminEstado', ['olvido', false])); ok(pide()); assert.equal(G.correos.length, 2);
  Object.keys(G.cache).filter(k => /AUTH_(REST|INT)_/.test(k)).forEach(k => delete G.cache[k]);
});
const PDF = Buffer.from('%PDF-1.4 recibo inventado').toString('base64');
const recibo = o => Object.assign({ empresa: 'Ejemplo Servicios S.A.', categoria: 'IX', periodo: '2026-11', basico: 1272000, ingreso: '2020-03-01', pdf: PDF }, o);
t('registro con empresa y recibo: el administrador verifica, elige la categoría y le pasa sus tablas', () => {
  Object.keys(G.cache).filter(k => /AUTH_REG|AUTH_INT/.test(k)).forEach(k => delete G.cache[k]);
  falla(G.llamar('registrar', 'nuevo', 'claveNuevo12', 'nuevo@gmail.com', true, 'Nuevo Ejemplo', 'av2', 'IX', ' '), /empresa/);
  falla(G.llamar('registrar', 'nuevo', 'claveNuevo12', 'nuevo@gmail.com', true, 'Nuevo Ejemplo', 'av2', 'IX', 'Ejemplo', recibo({ pdf: 'aG9sYQ==' })), /no es un PDF/);
  ok(G.llamar('registrar', 'nuevo', 'claveNuevo12', 'nuevo@gmail.com', true, 'Nuevo Ejemplo', 'av2', 'IX', 'Ejemplo Servicios S.A.', recibo()));
  const L = ok(G.llamar('api', adm.token, 'adminListar', [])), p = L.pedidos.find(x => x.usuario === 'nuevo');
  assert.equal(L.usuarios.find(x => x.usuario === 'nuevo').empresa, 'Ejemplo Servicios S.A.');
  assert.equal(p.control.estado, 'coincide'); assert.equal(p.periodo, '2026-11'); assert.equal(p.ingreso, '2020-03-01'); assert.match(p.pdf, /^https:\/\/drive/);
  assert.match(ok(G.llamar('api', adm.token, 'avisos', []))[0].texto, /recibo para verificar/);
  // las tablas del administrador: se copian las de la empresa, no las deducidas de sus propios recibos
  const tabla = (id, nombre, como) => ({ id, nombre, unidad: 'horas de bombeo', como, criterio: '', valor: 1000, tramos: [] });
  ok(G.llamar('api', adm.token, 'guardarPerfil', [{ misBonos: [tabla(1, 'Tabla ejemplo', 'Por hora'), tabla(2, 'Suelta', 'Deducido de tus recibos')], pago: 'vencido', corte: 16 }]));
  falla(G.llamar('api', mati.token, 'adminResolverPedido', [p.id, true, { categoria: 'IX' }]), /administrador/);
  assert.deepEqual(ok(G.llamar('api', adm.token, 'adminResolverPedido', [p.id, true, { categoria: 'IX', tablas: true }])), { categoria: 'IX', bonos: 1 });
  falla(G.llamar('api', adm.token, 'adminResolverPedido', [p.id, true, {}]), /ya fue resuelto/);
  const s = ok(G.llamar('login', 'nuevo', 'claveNuevo12')), r = ok(G.llamar('api', s.token, 'inicio', []));
  assert.deepEqual(s.categoriasVistas, ['IX']); assert.equal(s.ingreso, '2020-03-01'); assert.deepEqual(r.config.escala.map(x => x.cat), ['IX']);
  assert.deepEqual(r.perfil.misBonos.map(b => b.nombre), ['Tabla ejemplo']); assert.equal(Number(r.perfil.corte), 16);
  const mio = ok(G.llamar('api', adm.token, 'inicio', [])).perfil; assert.equal(mio.misBonos.length, 2);   // las del administrador quedan igual
});
t('pedido desde la app: el básico manda sobre el número de categoría, se rechaza con motivo y el PDF no se borra', () => {
  Object.keys(G.cache).filter(k => /AUTH_REG|AUTH_INT/.test(k)).forEach(k => delete G.cache[k]);
  ok(G.llamar('registrar', 'vivo', 'claveVivo123', 'vivo@gmail.com', true, 'Vivo Ejemplo', 'av2', 'IX', 'Ejemplo'));
  ok(G.llamar('api', adm.token, 'adminResolverRegistro', ['vivo', true]));
  const s = ok(G.llamar('login', 'vivo', 'claveVivo123')), pend = () => ok(G.llamar('api', adm.token, 'adminListar', [])).pedidos.filter(x => x.usuario === 'vivo');
  assert.deepEqual(s.categoriasVistas, []); assert.equal(ok(G.llamar('api', s.token, 'miPedido', [])), null);
  // recibo que dice IX con el básico de la VI
  ok(G.llamar('api', s.token, 'pedirHabilitacion', [recibo({ basico: 1060000 })]));
  assert.equal(pend()[0].control.estado, 'otra'); assert.equal(pend()[0].control.categoria, 'VI');
  assert.equal(ok(G.llamar('api', s.token, 'desbloquearCategoria', ['IX', '2026-11', 1060000])).ok, false);
  const m = ok(G.llamar('api', s.token, 'pedirHabilitacion', [recibo({ basico: 5 })]));
  assert.equal(m.estado, 'pendiente'); assert.ok(!('pdf' in m) && !('control' in m));
  assert.equal(pend().length, 1); assert.equal(pend()[0].control.estado, 'no');   // vale el último
  ok(G.llamar('api', adm.token, 'adminResolverPedido', [pend()[0].id, false, { nota: 'Mandá el último' }]));
  assert.equal(pend().length, 0); assert.equal(ok(G.llamar('api', s.token, 'miPedido', [])).nota, 'Mandá el último');
  assert.match(ok(G.llamar('api', s.token, 'avisos', []))[0].texto, /Mandá el último/);
  assert.deepEqual(ok(G.llamar('api', s.token, 'inicio', [])).config.escala, []);
  for (let i = 0; i < 3; i++) ok(G.llamar('api', s.token, 'pedirHabilitacion', [recibo()]));
  falla(G.llamar('api', s.token, 'pedirHabilitacion', [recibo()]), /varios recibos/);
  assert.equal(Object.values(G.DriveApp.cs)[0].archivos.length, 6);   // todos los PDF siguen en la carpeta
  assert.equal(ok(G.llamar('api', s.token, 'miEmpresa', ['Otra SRL'])).empresa, 'Otra SRL');
});
console.log(n + ' pruebas del servidor OK');
