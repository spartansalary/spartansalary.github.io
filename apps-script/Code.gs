/**
 * Spartan Salary · servidor (Google Apps Script)
 * ------------------------------------------------------------
 * La app web (PWA en GitHub Pages) llama a doPost con {fn, args}.
 * Planilla principal (la de este script): usuarios, avisos, configuración de sueldos (escala, valores,
 * paritarias, feriados, lugares), ubicaciones, uso y dispositivos para notificaciones.
 * Cada usuario tiene su propia planilla: días, diagrama, francos, recibos, deuda, vacaciones y perfil.
 * Firebase se usa SOLO para las notificaciones (propiedad del script FCM_SERVICE_ACCOUNT).
 *
 * Primer uso:
 *   1. Pegá este archivo y motor.gs en un proyecto de Apps Script vinculado a una planilla nueva.
 *   2. Desde la planilla: menú Spartan Salary > Crear o restablecer administrador.
 *   3. Implementar > Nueva implementación > Aplicación web (Ejecutar como: yo · Acceso: cualquier persona).
 *   4. Copiá la URL /exec en config.js (SS_API) de la web.
 *   5. (Opcional) Propiedad FCM_SERVICE_ACCOUNT con el JSON de la cuenta de servicio de Firebase.
 *   6. Ejecutá activarAvisosProgramados() una vez para los recordatorios diarios.
 */

const APP_NOMBRE = 'Spartan Salary';
const TZ_AR = 'America/Argentina/Buenos_Aires';

// ================= WEB APP =================
function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, app: APP_NOMBRE })).setMimeType(ContentService.MimeType.JSON);
}

/** API JSON: recibe {fn, args} (text/plain para evitar el preflight de CORS) y responde {ok, r} o {ok:false, error}. */
function doPost(e) {
  let out;
  try {
    let req = null;
    try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (_) { req = null; }
    if (!req || typeof req !== 'object' || Array.isArray(req) || !req.fn) throw new Error('Pedido inválido');
    const permitidas = { api: api, estadoInicial: estadoInicial, validarSesion: validarSesion, canjearDispositivo: canjearDispositivo, login: login, registrar: registrar, restaurarClave: restaurarClave, cambiarConProvisoria: cambiarConProvisoria };
    const f = Object.prototype.hasOwnProperty.call(permitidas, req.fn) ? permitidas[req.fn] : null;
    if (!f) throw new Error('Operación no permitida');
    const r = f.apply(null, Array.isArray(req.args) ? req.args : []);
    out = { ok: true, r: r === undefined ? null : r };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// ================= AUTENTICACIÓN =================
const AUTH = {
  HOJA: 'Usuarios',
  HEADERS: ['Usuario', 'Rol', 'Hash', 'Sal', 'Activo', 'Versión', 'Creado', 'Último acceso', 'Planilla', 'Email', 'Avisos leídos', 'Nombre y apellido', 'Imagen', 'Categoría', 'Ingreso', 'Categorías vistas', 'Empresa'],
  HOJA_AVISOS: 'Avisos',
  MAX_AVISOS: 500,
  DISPOSITIVO_D: 90,
  ITER: 500,
  MIN_CLAVE: 8,
  MAX_USUARIOS: 150,
  MAX_REGISTROS_HORA: 10,
  MAX_INTENTOS: 5,
  VENTANA_SEG: 600,
  SESION_CORTA_H: 12,
  SESION_LARGA_D: 30
};
const AVISOS_HEADERS = ['Id', 'Fecha', 'Para', 'De', 'Título', 'Texto', 'Tipo', 'Datos', 'Estado', 'Ocultos', 'Borrados'];
const CATEGORIAS = ['IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/** Funciones que la app puede pedir con sesión iniciada. admin:true = solo administrador; ctx:true = recibe el usuario primero. */
const API_ = {
  // inicio y datos propios
  inicio: { fn: inicio_, ctx: true },
  mes: { fn: mes_, ctx: true },
  guardarDia: { fn: guardarDia_, ctx: true },
  borrarDia: { fn: borrarDia_, ctx: true },
  guardarDiagrama: { fn: guardarDiagrama_, ctx: true },
  borrarDiagrama: { fn: borrarDiagrama_, ctx: true },
  guardarFranco: { fn: guardarFranco_, ctx: true },
  borrarFranco: { fn: borrarFranco_, ctx: true },
  guardarRecibo: { fn: guardarRecibo_, ctx: true },
  borrarRecibo: { fn: borrarRecibo_, ctx: true },
  recibos: { fn: recibos_, ctx: true },
  guardarDeuda: { fn: guardarDeuda_, ctx: true },
  borrarDeuda: { fn: borrarDeuda_, ctx: true },
  guardarVacaciones: { fn: guardarVacaciones_, ctx: true },
  borrarVacaciones: { fn: borrarVacaciones_, ctx: true },
  guardarPerfil: { fn: guardarPerfil_, ctx: true },
  guardarResumen: { fn: guardarResumen_, ctx: true, sinPlanilla: true },
  historial: { fn: historial_, ctx: true },
  // feriados: los carga cualquiera
  agregarFeriado: { fn: agregarFeriado_, ctx: true, sinPlanilla: true },
  borrarFeriado: { fn: borrarFeriado_, ctx: true, sinPlanilla: true },
  // cuenta
  miPerfil: { fn: miPerfilGuardar_, ctx: true, sinPlanilla: true },
  cambiarMiClave: { fn: cambiarMiClave_, ctx: true, sinPlanilla: true },
  cambiarMiUsuario: { fn: cambiarMiUsuario_, ctx: true, sinPlanilla: true },
  cambiarMiCategoria: { fn: cambiarMiCategoria_, ctx: true, sinPlanilla: true },
  miEmpresa: { fn: miEmpresa_, ctx: true, sinPlanilla: true },
  pedirHabilitacion: { fn: pedirHabilitacion_, ctx: true, sinPlanilla: true },
  miPedido: { fn: miPedido_, ctx: true, sinPlanilla: true },
  desbloquearCategoria: { fn: desbloquearCategoria_, ctx: true, sinPlanilla: true },
  // avisos
  avisos: { fn: avisosListar_, ctx: true, sinPlanilla: true },
  avisosResumen: { fn: avisosResumen_, ctx: true, sinPlanilla: true },
  avisosLeidos: { fn: avisosLeidos_, ctx: true, sinPlanilla: true },
  avisosEliminar: { fn: avisosEliminar_, ctx: true, sinPlanilla: true },
  avisosPapelera: { fn: avisosPapelera_, ctx: true, sinPlanilla: true },
  avisosRestaurar: { fn: avisosRestaurar_, ctx: true, sinPlanilla: true },
  avisosBorrarDef: { fn: avisosBorrarDef_, ctx: true, sinPlanilla: true },
  // dispositivo
  pushRegistrar: { fn: pushRegistrar_, ctx: true, sinPlanilla: true },
  pushBaja: { fn: pushBaja_, ctx: true, sinPlanilla: true },
  pushEstado: { fn: pushEstado_, ctx: true, sinPlanilla: true },
  pushProbar: { fn: pushProbar_, ctx: true, sinPlanilla: true },
  ubicacion: { fn: ubicacion_, ctx: true, sinPlanilla: true },
  ubicacionBorrar: { fn: ubicacionBorrar_, ctx: true, sinPlanilla: true },
  latido: { fn: latido_, ctx: true, sinPlanilla: true },
  latidoFin: { fn: latidoFin_, ctx: true, sinPlanilla: true },
  // administrador
  adminListar: { fn: adminListar_, admin: true, sinPlanilla: true },
  adminCrear: { fn: adminCrear_, admin: true, sinPlanilla: true },
  adminEstado: { fn: adminEstado_, admin: true, ctx: true, sinPlanilla: true },
  adminRestablecer: { fn: adminRestablecer_, admin: true, sinPlanilla: true },
  adminRegistro: { fn: adminRegistro_, admin: true, sinPlanilla: true },
  adminResolverRegistro: { fn: adminResolverRegistro_, admin: true, ctx: true, sinPlanilla: true },
  adminEnviarAviso: { fn: adminEnviarAviso_, admin: true, ctx: true, sinPlanilla: true },
  avisosEnviados: { fn: avisosEnviados_, admin: true, ctx: true, sinPlanilla: true },
  adminEmail: { fn: adminEmail_, admin: true, sinPlanilla: true },
  adminCategoria: { fn: adminCategoria_, admin: true, sinPlanilla: true },
  adminResolverPedido: { fn: adminResolverPedido_, admin: true, ctx: true, sinPlanilla: true },
  adminEmpresa: { fn: adminEmpresa_, admin: true, sinPlanilla: true },
  adminVistas: { fn: adminVistas_, admin: true, sinPlanilla: true },
  adminUso: { fn: adminUso_, admin: true, sinPlanilla: true },
  adminUbicaciones: { fn: adminUbicaciones_, admin: true, sinPlanilla: true },
  adminGuardarEscala: { fn: adminGuardarEscala_, admin: true, ctx: true, sinPlanilla: true },
  adminGuardarValores: { fn: adminGuardarValores_, admin: true, ctx: true, sinPlanilla: true },
  adminGuardarParitaria: { fn: adminGuardarParitaria_, admin: true, ctx: true, sinPlanilla: true },
  adminBorrarParitaria: { fn: adminBorrarParitaria_, admin: true, sinPlanilla: true },
  adminGuardarLugar: { fn: adminGuardarLugar_, admin: true, sinPlanilla: true },
  adminBorrarLugar: { fn: adminBorrarLugar_, admin: true, sinPlanilla: true },
  adminComparar: { fn: adminComparar_, admin: true, sinPlanilla: true },
  // cobro mensual (suscripción)
  estadoPago: { fn: estadoPago_, ctx: true, sinPlanilla: true },
  verificarPago: { fn: estadoPago_, ctx: true, sinPlanilla: true },
  pagarMP: { fn: pagarMP_, ctx: true, sinPlanilla: true },
  avisarTransferencia: { fn: avisarTransferencia_, ctx: true, sinPlanilla: true },
  adminCobrar: { fn: adminCobrar_, admin: true, ctx: true, sinPlanilla: true },
  adminConfirmarPago: { fn: adminConfirmarPago_, admin: true, ctx: true, sinPlanilla: true },
  adminPagos: { fn: adminPagos_, admin: true, sinPlanilla: true }
};

/** Único punto de entrada para los datos: exige sesión válida y abre la planilla del usuario. */
function api(token, nombre, args) {
  const u = requerirSesion_(token);
  const def = Object.prototype.hasOwnProperty.call(API_, nombre) ? API_[nombre] : null;
  if (!def) throw new Error('Operación no permitida');
  if (def.admin && u.rol !== 'admin') throw new Error('Solo el administrador puede hacer esto');
  const params = Array.isArray(args) ? args : [];
  if (!def.sinPlanilla) usarPlanillaDe_(u);
  return def.fn.apply(null, def.ctx ? [u].concat(params) : params);
}

function conLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);                    // el candado es uno para todos: se espera hasta 30 s antes de dar error
  try { return fn(); } finally { lock.releaseLock(); }
}

// ---------- Utilidades ----------
function soloEditor_() {
  const act = Session.getActiveUser().getEmail();
  const efe = Session.getEffectiveUser().getEmail();
  if (!act || act !== efe) throw new Error('Esta función solo se puede ejecutar desde el editor o la planilla');
}

function propSecreta_(nombre) {
  const p = PropertiesService.getScriptProperties();
  let v = p.getProperty(nombre);
  if (v) return v;
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    v = p.getProperty(nombre);
    if (!v) { v = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid(); p.setProperty(nombre, v); }
  } finally { lock.releaseLock(); }
  return v;
}

function iguales_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function hashClave_(clave, sal) {
  // Apps Script exige que valor y clave sean del mismo tipo: se usan bytes en ambos
  const pepper = Utilities.newBlob(propSecreta_('AUTH_PEPPER')).getBytes();
  let h = Utilities.computeHmacSha256Signature(Utilities.newBlob(sal + ':' + clave).getBytes(), pepper);
  for (let i = 0; i < AUTH.ITER; i++) h = Utilities.computeHmacSha256Signature(h, pepper);
  return Utilities.base64Encode(h);
}

function validarClave_(clave) {
  if (String(clave || '').length < AUTH.MIN_CLAVE) throw new Error('La contraseña debe tener al menos ' + AUTH.MIN_CLAVE + ' caracteres');
}

/** Usuario sin espacios de más (se permiten espacios sueltos) y sin distinguir mayúsculas. */
function normUsuario_(s) {
  return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function validarNombre_(usuario) {
  // Letras (con tildes), números, espacios y símbolos comunes como # $ @ . _ -
  if (!/^[\p{L}\p{N} ._\-#$@!%&*+=?~^()\/]{3,30}$/u.test(usuario)) {
    throw new Error('El usuario debe tener entre 3 y 30 caracteres: letras, números, espacios y símbolos como # $ @ . _ -');
  }
}

function validarEmail_(email) {
  email = String(email || '').trim().toLowerCase();
  if (!email) return '';
  if (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('El email no es válido');
  return email;
}

// ---------- Planilla de cada usuario ----------
let SS_ACTUAL_ = null;
function ssMaestra_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function ssActual_() { return SS_ACTUAL_ || SpreadsheetApp.getActiveSpreadsheet(); }

function urlPlanilla_(id) { return id ? 'https://docs.google.com/spreadsheets/d/' + id : ''; }

function usarPlanillaDe_(u) {
  const id = u.ssId || asegurarPlanilla_(u);
  const maestra = ssMaestra_();
  if (id === maestra.getId()) { SS_ACTUAL_ = maestra; return; }
  try { SS_ACTUAL_ = SpreadsheetApp.openById(id); }
  catch (e) { throw new Error('No se pudo abrir tu planilla. Avisale al administrador.'); }
}

/** Crea la planilla vacía de un usuario, con las pestañas y encabezados que usa la app. */
function crearPlanilla_(usuario) {
  const ss = SpreadsheetApp.create(APP_NOMBRE + ' - ' + usuario);
  try { ss.setSpreadsheetTimeZone(TZ_AR); } catch (e) { /* queda la zona por defecto */ }
  const primera = ss.getSheets()[0];
  Object.keys(HOJAS_U).forEach((n, i) => {
    const sh = i === 0 ? primera.setName(n) : ss.insertSheet(n);
    sh.getRange(1, 1, 1, HOJAS_U[n].length).setValues([HOJAS_U[n]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  return ss;
}

function compartir_(ss, email) {
  if (!email) return false;
  try { ss.addEditor(email); return true; } catch (e) { return false; }
}

/**
 * Le asigna planilla al usuario si todavía no tiene. El primer administrador conserva la planilla
 * principal (con todos los datos que ya tenía); el resto recibe una planilla nueva.
 */
function asegurarPlanilla_(u) {
  if (u.ssId) return u.ssId;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    invalidarUsuarios_();
    const lista = leerUsuarios_();
    const yo = lista.find(x => x.usuario === u.usuario);
    if (!yo) throw new Error('SESION');
    if (yo.ssId) return yo.ssId;

    const maestraId = ssMaestra_().getId();
    const maestraLibre = !lista.some(x => x.ssId === maestraId);
    const primerAdmin = lista.filter(x => x.rol === 'admin' && !x.ssId).sort((a, b) => a.fila - b.fila)[0];
    let id;
    if (maestraLibre && primerAdmin && primerAdmin.usuario === yo.usuario) {
      id = maestraId;                       // nunca se comparte: contiene la hoja "Usuarios"
    } else {
      const ss = crearPlanilla_(yo.usuario);
      id = ss.getId();
      compartir_(ss, yo.email);
    }
    hojaUsuarios_(true).getRange(yo.fila, 9).setValue(id);
    invalidarUsuarios_();
    return id;
  } finally { lock.releaseLock(); }
}

// ---------- Hoja de usuarios ----------
function hojaUsuarios_(crear) {
  const ss = ssMaestra_();
  let sh = ss.getSheetByName(AUTH.HOJA);
  if (!sh && crear) {
    sh = ss.insertSheet(AUTH.HOJA);
    sh.getRange(1, 1, 1, AUTH.HEADERS.length).setValues([AUTH.HEADERS]).setFontWeight('bold');
    sh.hideSheet();   // contiene los hash de las contraseñas: se deja oculta
  } else if (sh && crear && !sh.getRange(1, 11).getValue()) {
    sh.getRange(1, 9, 1, 3).setValues([['Planilla', 'Email', 'Avisos leídos']]).setFontWeight('bold');   // hoja de una versión anterior
  }
  if (sh && crear && !sh.getRange(1, AUTH.HEADERS.length).getValue()) sh.getRange(1, 1, 1, AUTH.HEADERS.length).setValues([AUTH.HEADERS]).setFontWeight('bold');
  return sh;
}

function leerUsuarios_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('AUTH_USR');
  if (c) return JSON.parse(c);
  const sh = hojaUsuarios_(true);
  const out = [];
  if (sh && sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, AUTH.HEADERS.length).getValues().forEach((r, i) => {
      const usuario = normUsuario_(r[0]);
      if (!usuario) return;
      out.push({
        fila: i + 2, usuario: usuario, rol: r[1] === 'admin' ? 'admin' : 'usuario',
        hash: String(r[2]), sal: String(r[3]),
        estado: ['pendiente', 'no'].includes(String(r[4]).trim().toLowerCase()) ? String(r[4]).trim().toLowerCase() : 'activo',
        activo: !['pendiente', 'no'].includes(String(r[4]).trim().toLowerCase()),
        ver: Number(r[5]) || 1,
        ultimo: r[7] instanceof Date ? r[7].getTime() : 0,
        ssId: String(r[8] || '').trim(),
        email: String(r[9] || '').trim(),
        leidos: Number(r[10]) || 0,
        nombre: String(r[11] || '').trim(),
        imagen: String(r[12] || '').trim(),
        categoria: CATEGORIAS.indexOf(String(r[13] || '').trim().toUpperCase()) >= 0 ? String(r[13]).trim().toUpperCase() : '',
        ingreso: r[14] instanceof Date ? Utilities.formatDate(r[14], TZ_AR, 'yyyy-MM-dd') : String(r[14] || ''),
        vistas: String(r[15] || '').split(',').map(x => x.trim().toUpperCase()).filter(x => CATEGORIAS.indexOf(x) >= 0),
        empresa: String(r[16] || '').trim()
      });
      // vacío = usuario de antes de esta columna: ve la suya. "-" = todavía no se le habilitó ninguna (cuenta nueva sin verificar)
      const ul = out[out.length - 1]; if (!ul.vistas.length && ul.categoria && !String(r[15] || '').trim()) ul.vistas = [ul.categoria];
    });
  }
  cache.put('AUTH_USR', JSON.stringify(out), 120);
  return out;
}

function invalidarUsuarios_() { CacheService.getScriptCache().remove('AUTH_USR'); }

function contarAdminsActivos_(excepto) {
  return leerUsuarios_().filter(u => u.rol === 'admin' && u.activo && u.usuario !== excepto).length;
}

/**
 * Crea el usuario o, si ya existe, le cambia la contraseña (y lo reactiva).
 * soloNuevo: falla si el usuario ya existe (registro y alta por el administrador).
 */
function establecerUsuario_(usuario, clave, rol, email, soloNuevo, estado) {
  usuario = normUsuario_(usuario);
  validarNombre_(usuario);
  validarClave_(clave);
  email = validarEmail_(email);
  const sal = Utilities.getUuid();
  const hash = hashClave_(clave, sal);
  CacheService.getScriptCache().remove(kProv_(usuario));   // al cambiar la contraseña, la provisoria deja de servir

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    invalidarUsuarios_();
    const sh = hojaUsuarios_(true);
    const lista = leerUsuarios_();
    const existente = lista.find(u => u.usuario === usuario);
    if (existente && soloNuevo) throw new Error('Ese usuario ya existe');
    if (!existente && lista.length >= AUTH.MAX_USUARIOS) throw new Error('Se alcanzó el máximo de usuarios');
    // usuario, hash y sal siempre como texto: un hash que empieza con "+" o "=" Sheets lo tomaría como fórmula
    if (existente) {
      sh.getRange(existente.fila, 3, 1, 2).setNumberFormat('@');
      sh.getRange(existente.fila, 2, 1, 5).setValues([[rol || existente.rol, hash, sal, 'Sí', existente.ver + 1]]);
    } else {
      const f = sh.getLastRow() + 1;
      sh.getRange(f, 1).setNumberFormat('@'); sh.getRange(f, 3, 1, 2).setNumberFormat('@');
      sh.getRange(f, 1, 1, 11).setValues([[usuario, rol === 'admin' ? 'admin' : 'usuario', hash, sal, estado || 'Sí', 1, new Date(), '', '', email, 0]]);
    }
    invalidarUsuarios_();
  } finally { lock.releaseLock(); }
}

// ---------- Sesión ----------
function firmar_(texto) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(texto, propSecreta_('AUTH_SECRET')));
}

/** tipo 'S' = sesión (la que usa la app); 'D' = dispositivo recordado (solo sirve para pedir una sesión nueva) */
function emitirToken_(tipo, u, durMs) {
  const exp = Date.now() + durMs;
  const carga = Utilities.base64EncodeWebSafe([tipo, u.usuario, exp, u.ver].join('|'));
  return { token: carga + '.' + firmar_(carga), exp: exp };
}

function crearToken_(u, recordar) {
  return emitirToken_('S', u, recordar ? AUTH.SESION_LARGA_D * 86400000 : AUTH.SESION_CORTA_H * 3600000);
}

function requerirSesion_(token, tipoEsperado) {
  const partes = String(token || '').split('.');
  if (partes.length !== 2 || !iguales_(firmar_(partes[0]), partes[1])) throw new Error('SESION');
  let datos;
  try { datos = Utilities.newBlob(Utilities.base64DecodeWebSafe(partes[0])).getDataAsString().split('|'); }
  catch (e) { throw new Error('SESION'); }
  if (datos[0] !== (tipoEsperado || 'S')) throw new Error('SESION');
  if (!(Number(datos[2]) > Date.now())) throw new Error('SESION');
  const u = leerUsuarios_().find(x => x.usuario === datos[1]);
  if (!u || !u.activo || String(u.ver) !== String(datos[3])) throw new Error('SESION');
  return u;
}

function infoUsuario_(u) {
  const maestra = u.ssId && u.ssId === ssMaestra_().getId();
  return { usuario: u.usuario, rol: u.rol, planilla: urlPlanilla_(u.ssId), esMaestra: !!maestra, email: u.email || '', nombre: u.nombre || '', imagen: u.imagen || '', categoria: u.categoria || '', ingreso: u.ingreso || '', categoriasVistas: u.vistas || [], empresa: u.empresa || '' };
}

/** ¿Ya hay un administrador creado? ¿Se puede registrar gente nueva? (para la pantalla de inicio) */
function estadoInicial() {
  const lista = leerUsuarios_();
  return { hayUsuarios: lista.some(u => u.activo), registroAbierto: registroAbierto_() };
}

function registroAbierto_() {
  return (PropertiesService.getScriptProperties().getProperty('REGISTRO_ABIERTO') || 'si') !== 'no';
}

function validarSesion(token) {
  return infoUsuario_(requerirSesion_(token));
}

function respuestaSesion_(u, recordar) {
  const t = crearToken_(u, recordar);
  const d = recordar ? emitirToken_('D', u, AUTH.DISPOSITIVO_D * 86400000) : null;
  return Object.assign({ token: t.token, exp: t.exp, dispositivo: d ? d.token : '' }, infoUsuario_(u));
}

/** Cuenta guardada en el dispositivo: cambia el "token de dispositivo" por una sesión nueva, sin escribir la contraseña. */
function canjearDispositivo(dt) {
  const u = requerirSesion_(dt, 'D');
  return respuestaSesion_(u, true);
}

function login(usuario, clave, recordar) {
  usuario = normUsuario_(usuario);
  clave = String(clave || '');
  if (!usuario || !clave) throw new Error('Completá usuario y contraseña');

  const cache = CacheService.getScriptCache();
  const kU = 'AUTH_INT_' + usuario, kG = 'AUTH_INT_GLOBAL';
  if (Number(cache.get(kU) || 0) >= AUTH.MAX_INTENTOS || Number(cache.get(kG) || 0) >= 40) {
    throw new Error('Demasiados intentos. Esperá unos minutos y probá de nuevo');
  }

  let u = leerUsuarios_().find(x => x.usuario === usuario);
  const hash = hashClave_(clave, u ? u.sal : 'sin-usuario');      // se calcula siempre, para no delatar si el usuario existe
  if (!u || !iguales_(hash, u.hash)) {
    // con la contraseña provisoria no se entra: solo sirve para elegir una nueva
    if (u && u.activo && provisoriaOk_(u, clave)) return { cambiarClave: true, usuario: u.usuario };
    cache.put(kU, String(Number(cache.get(kU) || 0) + 1), AUTH.VENTANA_SEG);
    cache.put(kG, String(Number(cache.get(kG) || 0) + 1), AUTH.VENTANA_SEG);
    Utilities.sleep(600);
    throw new Error('Usuario o contraseña incorrectos');
  }
  if (u.estado === 'pendiente') throw new Error('Tu solicitud todavía está pendiente: el administrador tiene que aprobarla. Volvé a intentar más tarde.');
  if (!u.activo) throw new Error('Esta cuenta está desactivada. Hablá con el administrador');

  cache.remove(kU);
  if (!u.ssId) { asegurarPlanilla_(u); u = leerUsuarios_().find(x => x.usuario === usuario); }   // cuentas anteriores a las planillas personales
  try { hojaUsuarios_(false).getRange(u.fila, 8).setValue(new Date()); invalidarUsuarios_(); } catch (e) { /* no es crítico */ }
  return respuestaSesion_(u, !!recordar);
}

// ---------- Restaurar la contraseña ----------
// Se manda una provisoria al Gmail de la cuenta. La contraseña de siempre sigue sirviendo hasta que se elige la nueva:
// así, si la pide otra persona, no deja a nadie afuera. La provisoria vence sola y se guarda cifrada, nunca en texto.
const PROV_MIN = 60;
const kProv_ = usuario => 'AUTH_PROV_' + usuario;

function provisoriaNueva_() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // sin 0/O ni 1/I, que se confunden
  const b = Utilities.computeHmacSha256Signature(Utilities.getUuid() + Utilities.getUuid(), propSecreta_('AUTH_SECRET'));
  let s = ''; for (let i = 0; i < 10; i++) s += letras.charAt((b[i] & 255) % 32);
  return s;
}
function provisoriaOk_(u, clave) {
  const c = CacheService.getScriptCache().get(kProv_(u.usuario));
  if (!c) return false;
  const p = JSON.parse(c);
  return p.vence > Date.now() && iguales_(hashClave_(String(clave || '').trim().toUpperCase(), p.sal), p.hash);
}

/** Pública. Contesta lo mismo exista o no el usuario, para no delatar quién tiene cuenta. */
function restaurarClave(usuario) {
  usuario = normUsuario_(usuario);
  if (!usuario) throw new Error('Escribí tu usuario');
  const cache = CacheService.getScriptCache(), kE = 'AUTH_REST_' + Utilities.base64EncodeWebSafe(usuario).slice(0, 120), kG = 'AUTH_REST_GLOBAL';
  if (cache.get(kE)) throw new Error('Ya la pediste recién. Esperá 5 minutos y probá de nuevo');
  const n = Number(cache.get(kG) || 0);
  if (n >= 20) throw new Error('Hay demasiados pedidos. Probá más tarde');
  cache.put(kE, '1', 300); cache.put(kG, String(n + 1), 3600);

  const u = leerUsuarios_().find(x => x.usuario === usuario);
  // el administrador sin Gmail cargado la recibe en la cuenta de Google dueña de la app
  const para = u && u.activo ? u.email || (u.rol === 'admin' ? Session.getEffectiveUser().getEmail() : '') : '';
  if (!para) return 'ok';
  const prov = provisoriaNueva_(), sal = Utilities.getUuid();
  cache.put(kProv_(usuario), JSON.stringify({ hash: hashClave_(prov, sal), sal: sal, vence: Date.now() + PROV_MIN * 60000 }), PROV_MIN * 60);
  try {
    MailApp.sendEmail({
      to: para, name: APP_NOMBRE, subject: 'Tu contraseña provisoria de ' + APP_NOMBRE,
      body: 'Hola' + (u.nombre ? ' ' + u.nombre.split(' ')[0] : '') + ':\n\nTu contraseña provisoria es: ' + prov + '\n\nIngresá con tu usuario y esta contraseña, y la app te va a pedir que elijas una nueva. Vence en ' + PROV_MIN + ' minutos.\n\nSi no la pediste vos, ignorá este correo: tu contraseña de siempre sigue funcionando.\n\n' + APP_NOMBRE
    });
  } catch (e) {
    cache.remove(kProv_(usuario)); cache.remove(kE);
    console.error('restaurarClave: ' + ((e && e.message) || e));
    throw new Error('No se pudo enviar el correo. Probá más tarde o pedile al administrador que te la cambie');
  }
  cache.remove('AUTH_INT_' + usuario);   // si venía de fallar varias veces, puede usar la provisoria sin esperar
  return 'ok';
}

/** Desde el editor: elegí probarCorreo y tocá Ejecutar. Google pide el permiso para enviar correos y te llega uno de prueba. */
function probarCorreo() {
  soloEditor_();
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), name: APP_NOMBRE, subject: 'Prueba de ' + APP_NOMBRE, body: 'Si te llegó este correo, ya se puede restaurar la contraseña desde la app.' });
}

/** Pública. Cambia la contraseña con la provisoria y abre la sesión. Los intentos fallidos se cuentan igual que en el ingreso. */
function cambiarConProvisoria(usuario, provisoria, nueva, recordar) {
  usuario = normUsuario_(usuario);
  const cache = CacheService.getScriptCache(), kU = 'AUTH_INT_' + usuario, kG = 'AUTH_INT_GLOBAL';
  if (Number(cache.get(kU) || 0) >= AUTH.MAX_INTENTOS || Number(cache.get(kG) || 0) >= 40) throw new Error('Demasiados intentos. Esperá unos minutos y probá de nuevo');
  const u = leerUsuarios_().find(x => x.usuario === usuario);
  if (!u || !u.activo || !provisoriaOk_(u, provisoria)) {
    cache.put(kU, String(Number(cache.get(kU) || 0) + 1), AUTH.VENTANA_SEG);
    cache.put(kG, String(Number(cache.get(kG) || 0) + 1), AUTH.VENTANA_SEG);
    throw new Error('La contraseña provisoria no es correcta o ya venció. Pedí otra');
  }
  validarClave_(nueva);
  if (String(nueva).trim().toUpperCase() === String(provisoria).trim().toUpperCase()) throw new Error('Elegí una contraseña distinta de la provisoria');
  establecerUsuario_(usuario, nueva, u.rol);                       // sube la versión (cierra las demás sesiones) y anula la provisoria
  cache.remove(kU);
  return respuestaSesion_(leerUsuarios_().find(x => x.usuario === usuario), !!recordar);
}

/** Registro abierto: cualquiera puede pedir una cuenta; queda pendiente hasta que la apruebe el administrador. */
/** pedido (opcional) = lo leído de un recibo en el celular, con el PDF: ver validarPedido_. */
function registrar(usuario, clave, email, recordar, nombre, imagen, categoria, empresa, pedido) {
  if (!registroAbierto_()) throw new Error('El registro de usuarios nuevos está cerrado');
  usuario = normUsuario_(usuario);
  validarNombre_(usuario);
  validarClave_(clave);
  email = validarEmail_(email);
  if (!email) throw new Error('El Gmail es obligatorio para crear tu cuenta');
  if (!/@(gmail|googlemail)\.com$/.test(email)) throw new Error('Ingresá un Gmail válido (tunombre@gmail.com)');
  nombre = validarNombreApellido_(nombre);
  imagen = validarImagen_(imagen);
  categoria = validarCategoria_(categoria);
  if (empresa !== undefined && !texto_(empresa, 60)) throw new Error('Escribí el nombre de tu empresa');   // una versión vieja de la app no la manda
  empresa = texto_(empresa, 60);
  const ped = pedido ? validarPedido_(pedido) : null;

  const lista = leerUsuarios_();
  if (!lista.some(u => u.rol === 'admin' && u.activo)) throw new Error('Todavía no hay administrador. Pedile que cree su cuenta primero.');
  if (lista.some(u => u.usuario === usuario)) throw new Error('Ese usuario ya existe');

  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('AUTH_REG') || 0);
  if (n >= AUTH.MAX_REGISTROS_HORA) throw new Error('Se crearon demasiadas cuentas en poco tiempo. Probá más tarde');
  cache.put('AUTH_REG', String(n + 1), 3600);

  establecerUsuario_(usuario, clave, 'usuario', email, true, 'Pendiente');
  perfilEscribir_(usuario, nombre, imagen);
  // la categoría que eligió no le muestra ningún valor hasta que se verifique con un recibo o la habilite el administrador
  conLock_(() => {
    invalidarUsuarios_();
    const n = leerUsuarios_().find(x => x.usuario === usuario);
    hojaUsuarios_(true).getRange(n.fila, 14).setValue(categoria);
    hojaUsuarios_(true).getRange(n.fila, 16, 1, 2).setValues([['-', seguro_(empresa)]]);
    invalidarUsuarios_();
  });
  let conRecibo = false;
  if (ped) try { pedidoGuardar_(usuario, ped); conRecibo = true; } catch (e) { console.error('Recibo del registro: ' + ((e && e.message) || e)); }   // la cuenta queda pedida igual
  agregarAviso_('@admins', usuario, 'Nueva solicitud de registro',
    '"' + usuario + '"' + ' (' + nombre + ', cat. ' + categoria + (empresa ? ', ' + empresa : '') + ')' + (email ? ' (' + email + ')' : '') + ' quiere crear una cuenta.' + (conRecibo ? ' Mandó un recibo para verificar.' : ''), 'registro', { usuario: usuario, email: email, recibo: conRecibo });
  return { pendiente: true };
}

// ---------- Perfil: nombre y apellido, imagen de seguridad, nombre de usuario ----------
function validarNombreApellido_(n) {
  n = String(n || '').replace(/\s+/g, ' ').trim();
  if (!/^[\p{L}][\p{L}'’.\- ]{2,58}$/u.test(n) || n.split(' ').length < 2) throw new Error('Escribí tu nombre y apellido');
  return n;
}
function validarImagen_(i) {
  i = String(i || '').trim();
  if (!/^av([1-46-9]|1[0-2])$/.test(i)) throw new Error('Elegí una imagen de seguridad');
  return i;
}
function perfilEscribir_(usuario, nombre, imagen) {
  conLock_(() => {
    invalidarUsuarios_();
    const u = leerUsuarios_().find(x => x.usuario === usuario); if (!u) return;
    const sh = hojaUsuarios_(true);
    if (nombre !== null && nombre !== undefined) sh.getRange(u.fila, 12).setValue(nombre);
    if (imagen !== null && imagen !== undefined) sh.getRange(u.fila, 13).setValue(imagen);
    invalidarUsuarios_();
  });
}
function miPerfilGuardar_(u, nombre, imagen) {
  if (nombre && u.rol !== 'admin') throw new Error('El nombre lo cambia el administrador');
  const n = nombre ? validarNombreApellido_(nombre) : null, im = imagen ? validarImagen_(imagen) : null;
  if (n === null && im === null) throw new Error('No hay nada para guardar');
  perfilEscribir_(u.usuario, n, im);
  return { nombre: n !== null ? n : u.nombre, imagen: im !== null ? im : u.imagen };
}
function adminEmail_(usuario, email) {
  usuario = normUsuario_(usuario);
  const u = leerUsuarios_().find(x => x.usuario === usuario); if (!u) throw new Error('El usuario no existe');
  email = validarEmail_(email);
  if (!email) throw new Error('Escribí el Gmail');
  if (!/@(gmail|googlemail)\.com$/.test(email)) throw new Error('Ingresá un Gmail válido (tunombre@gmail.com)');
  const viejo = String(u.email || '').trim().toLowerCase();
  conLock_(() => { hojaUsuarios_(true).getRange(u.fila, 10).setValue(email); invalidarUsuarios_(); });
  // La planilla del usuario NO cambia (se conservan todos sus datos): solo se le da acceso al Gmail nuevo y se le quita el viejo.
  let compartida = false, quitado = false;
  if (u.ssId && u.ssId !== ssMaestra_().getId()) {                 // la planilla principal nunca se comparte
    try {
      const ss = SpreadsheetApp.openById(u.ssId);
      compartida = compartir_(ss, email);
      const otro = leerUsuarios_().some(x => x.usuario !== usuario && String(x.email || '').trim().toLowerCase() === viejo);
      if (viejo && viejo !== email && !otro) { try { ss.removeEditor(viejo); quitado = true; } catch (e) { /* el Gmail viejo ya no tenía acceso */ } }
    } catch (e) { console.error('adminEmail_ compartir: ' + ((e && e.message) || e)); }
  }
  return { ok: true, compartida: compartida, quitado: quitado, conPlanilla: !!u.ssId };
}
/** Vuelve a darle acceso a su planilla al Gmail que tiene cargado (por si el aviso de Google no le llegó). */
function adminCompartirPlanilla_(usuario) {
  usuario = normUsuario_(usuario);
  const u = leerUsuarios_().find(x => x.usuario === usuario); if (!u) throw new Error('El usuario no existe');
  if (!u.email) throw new Error('Ese usuario no tiene Gmail cargado');
  if (!u.ssId) throw new Error('Ese usuario todavía no tiene planilla: se crea cuando entra por primera vez');
  if (u.ssId === ssMaestra_().getId()) throw new Error('La planilla principal no se comparte');
  const ok = compartir_(SpreadsheetApp.openById(u.ssId), u.email);
  if (!ok) throw new Error('No se pudo compartir con ' + u.email + '. Revisá que sea un Gmail válido.');
  return 'ok';
}
function renombrarCol_(hoja, col, viejo, nuevo) {
  const sh = ssMaestra_().getSheetByName(hoja); if (!sh || sh.getLastRow() < 2) return;
  const rg = sh.getRange(2, col, sh.getLastRow() - 1, 1), v = rg.getValues(); let cambio = false;
  v.forEach(r => { if (String(r[0]) === viejo) { r[0] = nuevo; cambio = true; } });
  if (cambio) rg.setValues(v);
}
function renombrarJson_(hoja, col, viejo, nuevo) {
  const sh = ssMaestra_().getSheetByName(hoja); if (!sh || sh.getLastRow() < 2) return;
  const rg = sh.getRange(2, col, sh.getLastRow() - 1, 1), v = rg.getValues(); let cambio = false;
  v.forEach(r => { const t = String(r[0] || ''); if (t.indexOf('"' + viejo) >= 0) { r[0] = t.split('"' + viejo + '"').join('"' + nuevo + '"').split('"' + viejo + '|').join('"' + nuevo + '|'); cambio = true; } });
  if (cambio) rg.setValues(v);
}

function cambiarMiUsuario_(u, nuevo, clave, recordar) {
  if (!iguales_(hashClave_(String(clave || ''), u.sal), u.hash)) throw new Error('La contraseña no es correcta');
  nuevo = normUsuario_(nuevo);
  validarNombre_(nuevo);
  if (nuevo === u.usuario) throw new Error('Ese ya es tu nombre de usuario');
  conLock_(() => {
    invalidarUsuarios_();
    const lista = leerUsuarios_();
    if (lista.some(x => x.usuario === nuevo)) throw new Error('Ese nombre de usuario ya existe');
    const act = lista.find(x => x.usuario === u.usuario); if (!act) throw new Error('SESION');
    const sh = hojaUsuarios_(true);
    sh.getRange(act.fila, 1).setValue(nuevo);
    sh.getRange(act.fila, 6).setValue(act.ver + 1);                      // cierra las demás sesiones
    renombrarCol_(AUTH.HOJA_AVISOS, 3, u.usuario, nuevo); renombrarCol_(AUTH.HOJA_AVISOS, 4, u.usuario, nuevo);
    renombrarJson_(AUTH.HOJA_AVISOS, 10, u.usuario, nuevo); renombrarJson_(AUTH.HOJA_AVISOS, 11, u.usuario, nuevo);
    renombrarCol_(PUSH_HOJA, 1, u.usuario, nuevo); renombrarCol_(UBI_HOJA, 1, u.usuario, nuevo);
    renombrarCol_('Resumenes', 1, u.usuario, nuevo); renombrarCol_('Feriados', 3, u.usuario, nuevo);
    renombrarCol_(HOJA_USO, 1, u.usuario, nuevo); renombrarCol_('Pedidos', 3, u.usuario, nuevo);
    invalidarUsuarios_();
  });
  return respuestaSesion_(leerUsuarios_().find(x => x.usuario === nuevo), !!recordar);
}

// ---------- Cuenta propia y administración ----------
function cambiarMiClave_(u, actual, nueva, recordar) {
  if (!iguales_(hashClave_(String(actual || ''), u.sal), u.hash)) throw new Error('La contraseña actual no es correcta');
  validarClave_(nueva);
  establecerUsuario_(u.usuario, nueva, u.rol);                       // sube la versión: cierra las demás sesiones
  const nuevo = leerUsuarios_().find(x => x.usuario === u.usuario);
  return respuestaSesion_(nuevo, !!recordar);
}

/** Comparte la planilla del usuario con su cuenta de Google, para abrirla desde Google Sheets en el celular. */
function compartirMiPlanilla_(u, email) {
  email = validarEmail_(email);
  if (!email) throw new Error('Escribí tu email de Google');
  if (u.ssId === ssMaestra_().getId()) throw new Error('Esta es la planilla principal: abrila desde la cuenta de Google que es dueña de la app');
  ssActual_().addEditor(email);
  const sh = hojaUsuarios_(false);
  sh.getRange(u.fila, 10).setValue(email);
  invalidarUsuarios_();
  return 'ok';
}


// ================= USO DE LA APP (presencia y tiempo de uso) =================
const HOJA_USO = 'Uso_', USO_HEADERS = ['Usuario', 'Inicio (ms)', 'Fin (ms)', 'Fecha', 'Hora inicio', 'Hora fin', 'Minutos', 'Dispositivo'];
const LATIDO_MS = 150000;   // si pasan más de 2,5 min sin latido, el usuario figura sin conexión

function hojaUso_() {
  const ss = ssMaestra_();
  let sh = ss.getSheetByName(HOJA_USO);
  if (!sh) {
    sh = ss.insertSheet(HOJA_USO);
    sh.getRange(1, 1, 1, USO_HEADERS.length).setValues([USO_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else {
    if (sh.getLastColumn() < USO_HEADERS.length) sh.getRange(1, 1, 1, USO_HEADERS.length).setValues([USO_HEADERS]).setFontWeight('bold');
    if (sh.isSheetHidden()) sh.showSheet();
  }
  return sh;
}

/** La app abierta y a la vista manda un latido por minuto: extiende la sesión actual o abre una nueva. */
function latido_(u, disp) {
  disp = String(disp || '').replace(/[^\p{L}\p{N} ·.\-]/gu, '').slice(0, 40);
  const ahora = Date.now(), cache = CacheService.getScriptCache(), nombre = String(u.usuario);
  cache.put('lat_' + nombre, String(ahora), 21600);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) return 'ok';    // el registro de uso no es crítico: si el candado está ocupado se saltea
  try {
    const sh = hojaUso_();
    let est = null;
    try { est = JSON.parse(cache.get('seg_' + nombre) || 'null'); } catch (_) { est = null; }
    const tz = ssMaestra_().getSpreadsheetTimeZone();
    const legible = (ini, fin) => [Utilities.formatDate(new Date(ini), tz, 'dd/MM/yyyy'), Utilities.formatDate(new Date(ini), tz, 'HH:mm'),
      Utilities.formatDate(new Date(fin), tz, 'HH:mm'), Math.max(1, Math.round((fin - ini) / 60000) + 1)];
    if (est && est.ini && ahora - est.fin <= LATIDO_MS && String(sh.getRange(est.fila, 1).getValue()) === nombre) {
      sh.getRange(est.fila, 3, 1, 5).setValues([[ahora].concat(legible(est.ini, ahora))]);
      est.fin = ahora;
    } else {
      sh.appendRow([nombre, ahora, ahora].concat(legible(ahora, ahora), [disp]));
      est = { fila: sh.getLastRow(), fin: ahora, ini: ahora };
    }
    cache.put('seg_' + nombre, JSON.stringify(est), 21600);
  } finally { lock.releaseLock(); }
  return 'ok';
}

/** Al cerrar sesión figura sin conexión de inmediato. */
function latidoFin_(u) {
  const cache = CacheService.getScriptCache();
  cache.remove('lat_' + u.usuario);
  cache.remove('seg_' + u.usuario);
  return 'ok';
}

/** Sesiones de uso de los últimos N días: { usuario: [[inicioMs, finMs], ...] }. Sin lista de usuarios devuelve todos. */
function adminUso_(usuarios, dias) {
  dias = Math.min(400, Math.max(1, Number(dias) || 30));
  const desde = Date.now() - dias * 86400000;
  const filtro = Array.isArray(usuarios) && usuarios.length ? usuarios.map(String) : null;
  const sh = hojaUso_(), n = sh.getLastRow() - 1, out = {};
  if (n < 1) return out;
  sh.getRange(2, 1, n, 8).getValues().forEach(r => {
    const nom = String(r[0]), ini = Number(r[1]), fin = Number(r[2]);
    if (!nom || !(fin >= desde) || (filtro && filtro.indexOf(nom) < 0)) return;
    (out[nom] = out[nom] || []).push([ini, fin, String(r[7] || '')]);
  });
  return out;
}

function adminListar_() {
  return {
    registroAbierto: registroAbierto_(),
    usuarios: leerUsuarios_().map(u => {
      const visto = Number(CacheService.getScriptCache().get('lat_' + u.usuario)) || 0;
      return {
        usuario: u.usuario, rol: u.rol, activo: u.activo, estado: u.estado, ultimo: u.ultimo,
        planilla: urlPlanilla_(u.ssId), email: u.email, nombre: u.nombre, imagen: u.imagen,
        categoria: u.categoria, ingreso: u.ingreso, categoriasVistas: u.vistas || [], empresa: u.empresa || '',
        visto: visto, online: visto > 0 && Date.now() - visto <= LATIDO_MS,
        cobro: u.rol === 'admin' ? null : estadoCobro_(u.usuario)
      };
    }),
    destinoCobro: destinoCobro_(),
    pedidos: pedidosLeer_().filter(p => p.estado === 'pendiente')
  };
}

function adminCrear_(o) {
  const nombre = validarNombreApellido_(o && o.nombre), imagen = o && o.imagen ? validarImagen_(o.imagen) : '', cat = validarCategoria_(o && o.categoria);
  establecerUsuario_(o && o.usuario, o && o.clave, o && o.rol === 'admin' ? 'admin' : 'usuario', o && o.email, true);
  perfilEscribir_(normUsuario_(o.usuario), nombre, imagen || null);
  categoriaEscribir_(normUsuario_(o.usuario), cat, true);
  let u = leerUsuarios_().find(x => x.usuario === normUsuario_(o.usuario));
  if (o.ingreso) { const f = exigirFecha_(o.ingreso); conLock_(() => { hojaUsuarios_(true).getRange(u.fila, 15).setNumberFormat('@').setValue(f); invalidarUsuarios_(); }); }
  asegurarPlanilla_(u);
  return 'ok';
}

function adminEstado_(yo, usuario, activo) {
  usuario = normUsuario_(usuario);
  const u = leerUsuarios_().find(x => x.usuario === usuario);
  if (!u) throw new Error('El usuario no existe');
  if (!activo) {
    if (u.usuario === yo.usuario) throw new Error('No podés desactivar tu propia cuenta');
    if (u.rol === 'admin' && contarAdminsActivos_(u.usuario) === 0) throw new Error('Tiene que quedar al menos un administrador activo');
  }
  hojaUsuarios_(false).getRange(u.fila, 5).setValue(activo ? 'Sí' : 'No');
  invalidarUsuarios_();
  return 'ok';
}

function adminRestablecer_(usuario, clave) {
  usuario = normUsuario_(usuario);
  if (!leerUsuarios_().some(u => u.usuario === usuario)) throw new Error('El usuario no existe');
  establecerUsuario_(usuario, clave, null);
  return 'ok';
}

function adminRegistro_(abierto) {
  PropertiesService.getScriptProperties().setProperty('REGISTRO_ABIERTO', abierto ? 'si' : 'no');
  return abierto;
}

// ---------- Cobro mensual (suscripción) ----------
// El administrador le asigna a cada usuario un monto mensual. Se paga el día 1 de cada mes.
// Formas de pago: Mercado Pago (propiedad del script MP_ACCESS_TOKEN) o transferencia (el administrador la confirma en Usuarios).
// El CBU o alias donde cobrar NO va en el código (el repositorio es público): lo carga el administrador al cobrar
// y queda guardado en la hoja Cobros y en la propiedad del script COBRO_DESTINO.
const COBROS_HEADERS = ['Usuario', 'Monto', 'Activo', 'Desde', 'Actualizado', 'Destino'];
const PAGOS_HEADERS = ['Fecha', 'Usuario', 'Periodo', 'Monto', 'Medio', 'Estado', 'Referencia', 'Id', 'Avisos'];
const MAX_AVISOS_TRANSF = 2;   // veces que el usuario puede tocar "Ya transferí" en un mes

function destinoCobro_() { return PropertiesService.getScriptProperties().getProperty('COBRO_DESTINO') || ''; }
function hojaCobro_(nombre, headers, colTexto) {
  const ss = ssMaestra_();
  let sh = ss.getSheetByName(nombre);
  if (!sh) {
    sh = ss.insertSheet(nombre);
    colTexto.forEach(c => sh.getRange(1, c, sh.getMaxRows ? sh.getMaxRows() : 1000, 1).setNumberFormat('@'));   // el periodo y el CBU quedan como texto
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.hideSheet();
  }
  return sh;
}
function periodoActual_() { return Utilities.formatDate(new Date(), TZ_AR, 'yyyy-MM'); }
function pesosTxt_(n) { return '$' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function cobroDe_(usuario) {
  const sh = hojaCobro_('Cobros', COBROS_HEADERS, [4, 6]);
  if (sh.getLastRow() < 2) return null;
  const f = sh.getRange(2, 1, sh.getLastRow() - 1, COBROS_HEADERS.length).getValues();
  for (let i = 0; i < f.length; i++) if (String(f[i][0]) === usuario) return { fila: i + 2, monto: Number(f[i][1]) || 0, activo: String(f[i][2]) === 'Sí', desde: String(f[i][3]), destino: String(f[i][5] || '').trim() || destinoCobro_() };
  return null;
}
function pagoDe_(usuario, periodo) {
  const sh = hojaCobro_('Pagos', PAGOS_HEADERS, [3]);
  if (sh.getLastRow() < 2) return null;
  const f = sh.getRange(2, 1, sh.getLastRow() - 1, PAGOS_HEADERS.length).getValues();
  let res = null;
  for (let i = 0; i < f.length; i++) {
    if (String(f[i][1]) !== usuario || String(f[i][2]) !== periodo) continue;
    const est = String(f[i][5]);
    if (est === 'Aprobado') return { fila: i + 2, estado: est, avisos: Number(f[i][8]) || 0 };
    res = { fila: i + 2, estado: est, avisos: Number(f[i][8]) || 0 };
  }
  return res;
}
function registrarPago_(usuario, periodo, monto, medio, estado, ref, id, avisos) {
  return conLock_(() => {
    const sh = hojaCobro_('Pagos', PAGOS_HEADERS, [3]), prev = pagoDe_(usuario, periodo);
    if (prev && prev.estado === 'Aprobado') return false;
    const av = avisos === undefined ? (prev ? prev.avisos : 0) : avisos;
    const fila = [new Date(), usuario, periodo, monto, medio, estado, seguro_(ref || ''), id || '', av];
    if (prev) sh.getRange(prev.fila, 1, 1, PAGOS_HEADERS.length).setValues([fila]); else sh.appendRow(fila);
    return true;
  });
}
/** Para la tarjeta del administrador: monto, destino y si este mes ya pagó. */
function estadoCobro_(usuario) {
  const c = cobroDe_(usuario);
  if (!c || !c.activo || !(c.monto > 0)) return { monto: 0, estado: '', destino: c ? c.destino : destinoCobro_() };
  const p = pagoDe_(usuario, periodoActual_());
  return { monto: c.monto, destino: c.destino, estado: p ? (p.estado === 'Aprobado' ? 'pagado' : 'revision') : 'pendiente' };
}
/** Qué tiene que pagar este usuario ahora. Si hay Mercado Pago configurado, primero busca si ya pagó. */
function estadoPago_(u) {
  const base = { debe: false };
  if (!u || u.rol === 'admin') return base;
  const c = cobroDe_(u.usuario);
  if (!c || !c.activo || !(c.monto > 0)) return base;
  const per = periodoActual_(), p = pagoDe_(u.usuario, per);
  if (p && p.estado === 'Aprobado') return base;
  const mp = !!PropertiesService.getScriptProperties().getProperty('MP_ACCESS_TOKEN');
  if (mp) { try { if (mpBuscarPago_(u.usuario, per, c.monto)) return base; } catch (e) {} }
  return { debe: true, monto: c.monto, periodo: per, revision: !!p, alias: c.destino, mp: mp, avisos: p ? p.avisos : 0, avisosMax: MAX_AVISOS_TRANSF };
}
function mpToken_() {
  const t = PropertiesService.getScriptProperties().getProperty('MP_ACCESS_TOKEN');
  if (!t) throw new Error('Mercado Pago todavía no está configurado. Pagá por transferencia.');
  return t;
}
function mpBuscarPago_(usuario, periodo, monto) {
  const ref = 'SS|' + usuario + '|' + periodo;
  const r = UrlFetchApp.fetch('https://api.mercadopago.com/v1/payments/search?sort=date_created&criteria=desc&external_reference=' + encodeURIComponent(ref),
    { headers: { Authorization: 'Bearer ' + mpToken_() }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return false;
  const ok = (JSON.parse(r.getContentText()).results || []).find(x => x.status === 'approved' && Number(x.transaction_amount) >= Number(monto) - 0.01);
  if (!ok) return false;
  if (registrarPago_(usuario, periodo, Number(ok.transaction_amount), 'Mercado Pago', 'Aprobado', ref, String(ok.id)))
    agregarAviso_('@admins', usuario, 'Pago recibido', usuario + ' pagó ' + pesosTxt_(ok.transaction_amount) + ' por Mercado Pago (cuota ' + periodo + '). Ya se desbloqueó solo.', 'info');
  return true;
}
/** Crea el link de pago de Mercado Pago (tarjeta de crédito o débito, dinero en cuenta). */
function pagarMP_(u) {
  const e = estadoPago_(u);
  if (!e.debe) return { ok: true, pagado: true };
  const ref = 'SS|' + u.usuario + '|' + e.periodo, url = PropertiesService.getScriptProperties().getProperty('APP_URL') || 'https://spartansalary.github.io/';
  const r = UrlFetchApp.fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + mpToken_() },
    payload: JSON.stringify({
      items: [{ title: APP_NOMBRE + ' · cuota ' + e.periodo, quantity: 1, unit_price: e.monto, currency_id: 'ARS' }],
      external_reference: ref, back_urls: { success: url, failure: url, pending: url }, auto_return: 'approved', statement_descriptor: 'SPARTAN SAL'
    })
  });
  const d = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() >= 300 || !d.init_point) throw new Error('No se pudo abrir Mercado Pago (' + r.getResponseCode() + '). Probá con la transferencia.');
  return { ok: true, url: d.init_point };
}
/** El usuario avisa que transfirió: queda "en revisión" hasta que el administrador lo confirme. */
function avisarTransferencia_(u) {
  const e = estadoPago_(u);
  if (!e.debe) return e;
  if (e.avisos >= MAX_AVISOS_TRANSF) throw new Error('Ya avisaste ' + MAX_AVISOS_TRANSF + ' veces este mes. Esperá la confirmación del administrador.');
  registrarPago_(u.usuario, e.periodo, e.monto, 'Transferencia', 'En revisión', e.alias, '', e.avisos + 1);
  agregarAviso_('@admins', u.usuario, 'Transferencia para confirmar', u.usuario + (e.avisos ? ' avisó de nuevo' : ' avisa') + ' que transfirió ' + pesosTxt_(e.monto) + ' (cuota ' + e.periodo + '). Confirmalo en Usuarios.', 'info');
  return estadoPago_(u);
}
/** Pagos aprobados de un usuario: [{periodo:'2026-12', monto, medio}] */
function adminPagos_(usuario) {
  usuario = normUsuario_(usuario);
  const sh = hojaCobro_('Pagos', PAGOS_HEADERS, [3]), out = {};
  if (sh.getLastRow() >= 2) sh.getRange(2, 1, sh.getLastRow() - 1, PAGOS_HEADERS.length).getValues().forEach(r => {
    if (String(r[1]) !== usuario || String(r[5]) !== 'Aprobado') return;
    const per = String(r[2]); out[per] = { periodo: per, monto: Number(r[3]) || 0, medio: String(r[4]) };
  });
  const c = cobroDe_(usuario);
  return { pagos: Object.keys(out).sort().map(k => out[k]), cobro: c && c.activo ? c.monto : 0 };
}
/** Administrador: asigna el monto mensual (0 = dejar de cobrar), dónde recibirlo, y avisa al usuario. */
function adminCobrar_(yo, usuario, monto, destino) {
  usuario = normUsuario_(usuario);
  const us = leerUsuarios_().find(x => x.usuario === usuario);
  if (!us) throw new Error('El usuario no existe');
  if (us.rol === 'admin') throw new Error('A un administrador no se le cobra');
  monto = Math.round(Number(String(monto).replace(',', '.')) || 0);
  if (monto < 0 || monto > 100000000) throw new Error('Monto inválido');
  destino = String(destino || '').trim().replace(/\s+/g, '') || destinoCobro_();
  if (monto > 0 && !destino) throw new Error('Escribí el CBU o alias donde querés recibir la transferencia');
  if (destino && !/^\d{22}$/.test(destino) && !/^[A-Za-z0-9.\-]{6,20}$/.test(destino)) throw new Error('El CBU tiene 22 números; el alias, entre 6 y 20 letras, números, puntos o guiones');
  conLock_(() => {
    const sh = hojaCobro_('Cobros', COBROS_HEADERS, [4, 6]), c = cobroDe_(usuario);
    const fila = [usuario, monto, monto > 0 ? 'Sí' : 'No', c && c.activo && c.desde ? c.desde : periodoActual_(), new Date(), destino];
    if (c) sh.getRange(c.fila, 1, 1, COBROS_HEADERS.length).setValues([fila]); else sh.appendRow(fila);
    if (destino) PropertiesService.getScriptProperties().setProperty('COBRO_DESTINO', destino);
  });
  if (monto > 0) agregarAviso_(usuario, yo.usuario, 'Pago mensual', 'Tenés un pago de ' + pesosTxt_(monto) + ' para seguir usando la app. Se paga el día 1 de cada mes. Entrá a la app para pagarlo con tarjeta, Mercado Pago o transferencia.', 'info');
  else agregarAviso_(usuario, yo.usuario, 'Pago mensual', 'Ya no tenés un pago mensual pendiente.', 'info');
  return 'ok';
}
/** Administrador: da por pagada la cuota del mes (por ejemplo, al ver llegar la transferencia). */
function adminConfirmarPago_(yo, usuario) {
  usuario = normUsuario_(usuario);
  const c = cobroDe_(usuario);
  if (!c || !c.activo) throw new Error('Ese usuario no tiene un cobro asignado');
  registrarPago_(usuario, periodoActual_(), c.monto, 'Transferencia', 'Aprobado', c.destino, 'confirmado por ' + yo.usuario);
  agregarAviso_(usuario, yo.usuario, 'Pago confirmado', 'Recibimos tu pago de ' + pesosTxt_(c.monto) + '. ¡Gracias!', 'info');
  return 'ok';
}

// ---------- Avisos (campanita) ----------
function hojaAvisos_() {
  const ss = ssMaestra_();
  let sh = ss.getSheetByName(AUTH.HOJA_AVISOS);
  if (!sh) {
    sh = ss.insertSheet(AUTH.HOJA_AVISOS);
    sh.getRange(1, 1, 1, AVISOS_HEADERS.length).setValues([AVISOS_HEADERS]).setFontWeight('bold');
    sh.hideSheet();
  } else {
    if (!sh.getRange(1, 10).getValue()) sh.getRange(1, 10).setValue('Ocultos').setFontWeight('bold');
    if (!sh.getRange(1, 11).getValue()) sh.getRange(1, 11).setValue('Borrados').setFontWeight('bold');
  }
  return sh;
}

/** para: nombre de usuario, '@todos' o '@admins'. Devuelve el id del aviso. */
var PUSH_ACUM_ = { ok: 0, mal: 0, det: '' };
/** A qué pantalla lleva el toque en la notificación (claves de las pantallas de la app). */
function irDeAviso_(tipo, titulo, datos) {
  if (datos && datos.ir) return datos.ir;
  const m = { registro: 'usuarios', pedido: 'usuarios', habilitado: 'perfil', paritaria: 'aumentos', recordatorio: 'cargar', recibo: 'recibo', feriado: 'calendario', deuda: 'deuda', cobro: 'recibo' };
  if (m[tipo]) return m[tipo];
  return 'notificaciones';
}
function agregarAviso_(para, de, titulo, texto, tipo, datos) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = hojaAvisos_();
    let id = Date.now();
    if (sh.getLastRow() > 1) { const ult = Number(sh.getRange(sh.getLastRow(), 1).getValue()) || 0; if (ult >= id) id = ult + 1; }   // ids siempre únicos
    sh.appendRow([id, new Date(), para, de || '', String(titulo || '').slice(0, 80), String(texto || '').slice(0, 500),
                  tipo || 'info', datos ? JSON.stringify(datos) : '', tipo === 'registro' ? 'pendiente' : '', '']);
    const n = sh.getLastRow() - 1;
    if (n > AUTH.MAX_AVISOS) sh.deleteRows(2, n - AUTH.MAX_AVISOS);   // se borran los más viejos
    var nuevoId = id;
  } finally { lock.releaseLock(); }
  try {
    const pr = pushEnviar_(para, titulo, texto, irDeAviso_(tipo, titulo, datos), datos && datos.icono) || {};
    PUSH_ACUM_.ok += pr.ok || 0; PUSH_ACUM_.mal += pr.fallidos || 0;
    if (pr.sinConfig) PUSH_ACUM_.det = 'falta configurar FCM_SERVICE_ACCOUNT en el servidor';
    else if (pr.detalle) PUSH_ACUM_.det = pr.detalle;
    else if (!pr.ok && !pr.fallidos) PUSH_ACUM_.det = 'ese usuario no tiene el celular registrado (que abra la app y acepte las notificaciones)';
  } catch (e) { PUSH_ACUM_.det = String((e && e.message) || e).slice(0, 160); console.error('Push: ' + (e && e.message)); }   // además del aviso en la app, llega al celular (si tiene las notificaciones activas)
  return nuevoId;
}

/** Lista de "ocultos" (papelera): cada entrada es "usuario" (antigua, sin fecha) o "usuario|ms" (con la fecha en que se eliminó). */
const PAPELERA_DIAS = 7;
function ocLeer_(txt) {
  let a = []; try { a = txt ? JSON.parse(txt) : []; } catch (e) {}
  return a.map(x => { const p = String(x).split('|'); return { u: p[0], t: Number(p[1]) || 0 }; });
}
function ocEscribir_(arr) { return JSON.stringify(arr.map(x => x.t ? x.u + '|' + x.t : x.u)); }
function ocTiene_(arr, usuario) { return arr.some(x => x.u === usuario); }

function avisosPara_(u, papelera) {
  const sh = hojaAvisos_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const filas = sh.getRange(2, 1, n, AVISOS_HEADERS.length).getValues();
  const out = [];
  for (let i = filas.length - 1; i >= 0; i--) {
    const r = filas[i];
    const para = String(r[2]);
    const ocultos = ocLeer_(r[9]);
    let borrados = [];
    try { borrados = r[10] ? JSON.parse(r[10]) : []; } catch (e) {}
    if (borrados.indexOf(u.usuario) >= 0) continue;                                  // borrada para siempre
    const enPap = ocTiene_(ocultos, u.usuario);
    if (papelera ? !enPap : enPap) continue;                                         // papelera o lista normal
    if (u.rol === 'admin' && String(r[3]) === u.usuario && String(r[6]) === 'info') continue;   // lo que envió el administrador está en "Enviadas"
    if (para === u.usuario || para === '@todos' || (para === '@admins' && u.rol === 'admin')) {
      let datos = {};
      try { datos = r[7] ? JSON.parse(r[7]) : {}; } catch (e) {}
      out.push({
        id: Number(r[0]), fecha: Utilities.formatDate(new Date(r[1]), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm'),
        de: String(r[3]), titulo: String(r[4]), texto: String(r[5]), tipo: String(r[6] || 'info'),
        datos: datos, estado: String(r[8] || ''), leido: Number(r[0]) <= u.leidos,
        diasRestantes: papelera ? Math.max(0, Math.ceil(((ocultos.find(x => x.u === u.usuario) || {}).t + PAPELERA_DIAS * 864e5 - Date.now()) / 864e5)) : undefined
      });
      if (out.length >= 60) break;
    }
  }
  return out;
}

function avisosListar_(u) { return avisosPara_(u); }

/** Historial de lo que envió este administrador (se conserva hasta que lo elimine). */
function avisosEnviados_(u) {
  const sh = hojaAvisos_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const filas = sh.getRange(2, 1, n, AVISOS_HEADERS.length).getValues();
  const out = [];
  for (let i = filas.length - 1; i >= 0; i--) {
    const r = filas[i];
    if (String(r[3]) !== u.usuario || String(r[6]) !== 'info') continue;
    out.push({ id: Number(r[0]), fecha: Utilities.formatDate(new Date(r[1]), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm'),
               para: String(r[2]), titulo: String(r[4]), texto: String(r[5]) });
    if (out.length >= 100) break;
  }
  return out;
}

function avisosResumen_(u) {
  const lista = avisosPara_(u);
  return { noLeidos: lista.filter(a => !a.leido).length, pendientes: u.rol === 'admin' ? lista.filter(a => a.tipo === 'registro' && a.estado === 'pendiente').length : 0 };
}

function avisosLeidos_(u) {
  const lista = avisosPara_(u);
  const max = lista.reduce((m, a) => Math.max(m, a.id), u.leidos || 0);
  hojaUsuarios_(false).getRange(u.fila, 11).setValue(max);
  invalidarUsuarios_();
  return 'ok';
}

/** Elimina avisos: pasan a la papelera de quien los borra (se pueden ver ahí y borrar para siempre).
 *  Lo que envió el administrador (pestaña "Enviadas") se borra directamente. */
function avisosEliminar_(u, ids) {
  ids = (Array.isArray(ids) ? ids : [ids]).map(Number).filter(Boolean);
  if (!ids.length) return 0;
  return conLock_(() => {
    const sh = hojaAvisos_(), n = sh.getLastRow() - 1;
    if (n < 1) return 0;
    const filas = sh.getRange(2, 1, n, AVISOS_HEADERS.length).getValues(), borrar = [];
    filas.forEach((r, i) => {
      if (ids.indexOf(Number(r[0])) < 0) return;
      const para = String(r[2]), de = String(r[3]);
      const visible = para === u.usuario || para === '@todos' || (para === '@admins' && u.rol === 'admin');
      if (u.rol === 'admin' && de === u.usuario && String(r[6]) === 'info') borrar.push(i + 2);
      else if (visible) {
        const oc = ocLeer_(r[9]);
        if (!ocTiene_(oc, u.usuario)) { oc.push({ u: u.usuario, t: Date.now() }); sh.getRange(i + 2, 10).setValue(ocEscribir_(oc)); }
      }
    });
    borrar.sort((a, b) => b - a).forEach(f => sh.deleteRow(f));
    return ids.length;
  });
}
/** Papelera: antes de mostrarla se borra para siempre lo que lleva más de 7 días eliminado
 *  (lo que no tenía fecha, de antes de esta mejora, arranca a contar desde hoy). */
function avisosPapelera_(u) {
  try {
    conLock_(() => {
      const sh = hojaAvisos_(), n = sh.getLastRow() - 1;
      if (n < 1) return;
      const filas = sh.getRange(2, 1, n, AVISOS_HEADERS.length).getValues(), borrar = [], ahora = Date.now();
      filas.forEach((r, i) => {
        const oc = ocLeer_(r[9]);
        const mio = oc.find(x => x.u === u.usuario);
        if (!mio) return;
        if (!mio.t) { mio.t = ahora; sh.getRange(i + 2, 10).setValue(ocEscribir_(oc)); return; }   // sin fecha: empieza ahora
        if (ahora - mio.t <= PAPELERA_DIAS * 864e5) return;
        let bd = []; try { bd = r[10] ? JSON.parse(r[10]) : []; } catch (e) {}
        const para = String(r[2]), general = para === '@todos' || para === '@admins';
        if (!general) borrar.push(i + 2);
        else if (bd.indexOf(u.usuario) < 0) { bd.push(u.usuario); sh.getRange(i + 2, 11).setValue(JSON.stringify(bd)); }
      });
      borrar.sort((a, b) => b - a).forEach(f => sh.deleteRow(f));
    });
  } catch (e) {}
  return avisosPara_(u, true);
}
/** Devuelve a la lista normal avisos que estaban en la papelera. */
function avisosRestaurar_(u, ids) {
  ids = (Array.isArray(ids) ? ids : [ids]).map(Number).filter(Boolean);
  if (!ids.length) return 0;
  return conLock_(() => {
    const sh = hojaAvisos_(), n = sh.getLastRow() - 1;
    if (n < 1) return 0;
    const filas = sh.getRange(2, 1, n, AVISOS_HEADERS.length).getValues();
    filas.forEach((r, i) => {
      if (ids.indexOf(Number(r[0])) < 0) return;
      const oc = ocLeer_(r[9]), res = oc.filter(x => x.u !== u.usuario);
      if (res.length !== oc.length) sh.getRange(i + 2, 10).setValue(ocEscribir_(res));
    });
    return ids.length;
  });
}
/** Borra para siempre lo que está en la papelera de este usuario. */
function avisosBorrarDef_(u, ids) {
  ids = (Array.isArray(ids) ? ids : [ids]).map(Number).filter(Boolean);
  if (!ids.length) return 0;
  return conLock_(() => {
    const sh = hojaAvisos_(), n = sh.getLastRow() - 1;
    if (n < 1) return 0;
    const filas = sh.getRange(2, 1, n, AVISOS_HEADERS.length).getValues(), borrar = [];
    filas.forEach((r, i) => {
      if (ids.indexOf(Number(r[0])) < 0) return;
      let bd = [];
      const oc = ocLeer_(r[9]);
      try { bd = r[10] ? JSON.parse(r[10]) : []; } catch (e) {}
      if (!ocTiene_(oc, u.usuario)) return;                           // solo lo que ya está en su papelera
      const para = String(r[2]), general = para === '@todos' || para === '@admins';
      if (!general) borrar.push(i + 2);
      else if (bd.indexOf(u.usuario) < 0) { bd.push(u.usuario); sh.getRange(i + 2, 11).setValue(JSON.stringify(bd)); }
    });
    borrar.sort((a, b) => b - a).forEach(f => sh.deleteRow(f));
    return ids.length;
  });
}

function adminEnviarAviso_(yo, para, titulo, texto) {
  titulo = String(titulo || '').trim();
  texto = String(texto || '').trim();
  if (!titulo) throw new Error('Escribí un título');
  if (!texto) throw new Error('Escribí el mensaje');
  const raw = String(para || '@todos');
  let dest = ['@todos'];
  if (raw !== '@todos') {
    const activos = leerUsuarios_().filter(x => x.activo).map(x => x.usuario);
    dest = raw.split(',').map(x => normUsuario_(x)).filter((v, i, ar) => v && ar.indexOf(v) === i);
    if (!dest.length) throw new Error('Elegí al menos un usuario');
    dest.forEach(d => { if (activos.indexOf(d) < 0) throw new Error('El usuario "' + d + '" no existe o no está activo'); });
  }
  PUSH_ACUM_ = { ok: 0, mal: 0, det: '' };
  dest.forEach(d => agregarAviso_(d, yo.usuario, titulo, texto, 'info'));
  return { n: dest.length, todos: dest[0] === '@todos', ok: PUSH_ACUM_.ok, fallidos: PUSH_ACUM_.mal, detalle: PUSH_ACUM_.det };
}

function marcarRegistroResuelto_(usuario, estado) {
  const sh = hojaAvisos_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return;
  const filas = sh.getRange(2, 1, n, AVISOS_HEADERS.length).getValues();
  filas.forEach((r, i) => {
    if (String(r[6]) === 'registro' && String(r[8]) === 'pendiente') {
      let d = {};
      try { d = JSON.parse(r[7] || '{}'); } catch (e) {}
      if (d.usuario === usuario) sh.getRange(i + 2, 9).setValue(estado);
    }
  });
}

/** Aprobar crea la planilla personal y activa la cuenta; rechazar borra la solicitud. */
function adminResolverRegistro_(yo, usuario, aprobar) {
  usuario = normUsuario_(usuario);
  const u = leerUsuarios_().find(x => x.usuario === usuario);
  if (!u || u.estado !== 'pendiente') {
    marcarRegistroResuelto_(usuario, 'resuelto');
    throw new Error('Esa solicitud ya fue resuelta');
  }
  if (aprobar) {
    hojaUsuarios_(false).getRange(u.fila, 5).setValue('Sí');
    invalidarUsuarios_();
    asegurarPlanilla_(leerUsuarios_().find(x => x.usuario === usuario));
    marcarRegistroResuelto_(usuario, 'aprobado');
    agregarAviso_(usuario, yo.usuario, '¡Bienvenido a Spartan Salary!', 'Tu cuenta fue aprobada. Ya podés cargar tus días y controlar tu recibo.', 'bienvenida');
  } else {
    hojaUsuarios_(false).deleteRow(u.fila);
    invalidarUsuarios_();
    marcarRegistroResuelto_(usuario, 'rechazado');
    pedidosCerrar_(usuario, 'rechazado');
  }
  return aprobar ? 'aprobado' : 'rechazado';
}

// ---------- Crear el administrador (desde la planilla) ----------
function onOpen() {
  SpreadsheetApp.getUi().createMenu(APP_NOMBRE)
    .addItem('Crear o restablecer administrador', 'menuAdmin')
    .addToUi();
}

function menuAdmin() {
  soloEditor_();
  const ui = SpreadsheetApp.getUi();
  const r1 = ui.prompt('Administrador', 'Nombre de usuario (3 a 30 caracteres; se permiten espacios y símbolos como # $ @ . _ -):', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  const r2 = ui.prompt('Administrador', 'Contraseña (mínimo ' + AUTH.MIN_CLAVE + ' caracteres):', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  try {
    establecerUsuario_(r1.getResponseText(), r2.getResponseText(), 'admin');
    ui.alert('Listo', 'El administrador "' + normUsuario_(r1.getResponseText()) + '" quedó creado. Ya podés iniciar sesión en la app.', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('No se pudo crear', e.message, ui.ButtonSet.OK);
  }
}

/** Alternativa desde el editor: escribí usuario y clave, ejecutá, y BORRÁ la clave del código. */
function restablecerAdmin() {
  soloEditor_();
  const USUARIO = 'admin';
  const CLAVE = 'CAMBIAR_ESTA_CLAVE';
  if (CLAVE === 'CAMBIAR_ESTA_CLAVE') throw new Error('Escribí una contraseña en CLAVE antes de ejecutar');
  establecerUsuario_(USUARIO, CLAVE, 'admin');
  Logger.log('Administrador "' + USUARIO + '" listo. Borrá la contraseña del código.');
}



// ================= UBICACIÓN APROXIMADA (solo con permiso del usuario) =================
// Se guarda la ciudad (y las coordenadas redondeadas a ~1 km) para ver desde dónde se usa la app. Nada más.
const UBI_HOJA = 'Ubicaciones';
function hojaUbi_() {
  const ss = ssMaestra_();
  let sh = ss.getSheetByName(UBI_HOJA);
  if (!sh) {
    sh = ss.insertSheet(UBI_HOJA);
    sh.getRange(1, 1, 1, 8).setValues([['Usuario', 'Fecha', 'Ciudad', 'Provincia', 'País', 'Lat', 'Lon', 'Dispositivo']]).setFontWeight('bold');
    sh.setFrozenRows(1);   // queda visible para que el administrador la pueda abrir y filtrar como planilla
  }
  return sh;
}

function ubicacion_(u, lat, lon, disp) {
  lat = Number(lat); lon = Number(lon);
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error('Ubicación inválida');
  lat = Math.round(lat * 100) / 100; lon = Math.round(lon * 100) / 100;       // ~1 km de precisión
  const cache = CacheService.getScriptCache(), k = 'ubi_' + u.usuario;
  if (cache.get(k)) return 'ya';
  cache.put(k, '1', 90);                                                       // cada vez que entra; 90 s evita duplicados por abrir y cerrar rápido
  let ciudad = '', prov = '', pais = '';
  try {
    const r = Maps.newGeocoder().setLanguage('es').reverseGeocode(lat, lon);
    const comp = (r && r.results && r.results[0] && r.results[0].address_components) || [];
    const de = t => { const c = comp.find(x => (x.types || []).indexOf(t) >= 0); return c ? String(c.long_name) : ''; };
    ciudad = de('locality') || de('administrative_area_level_2') || de('sublocality') || '';
    prov = de('administrative_area_level_1'); pais = de('country');
  } catch (e) { /* se prueba con otro servicio */ }
  if (!ciudad) {
    try {
      const rs = UrlFetchApp.fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=es&lat=' + lat + '&lon=' + lon, { muteHttpExceptions: true, headers: { 'User-Agent': 'SpartanSalary/1.0' } });
      const j = JSON.parse(rs.getContentText()), a = (j && j.address) || {};
      ciudad = a.city || a.town || a.village || a.municipality || a.county || ''; prov = a.state || ''; pais = a.country || '';
    } catch (e) { /* queda solo la coordenada */ }
  }
  disp = String(disp || '').replace(/[^\p{L}\p{N} ·.\-]/gu, '').slice(0, 40);
  const lock = LockService.getScriptLock(); if (!lock.tryLock(3000)) { cache.remove(k); return 'ok'; }   // no es crítico: se registra la próxima vez
  try {
    const sh = hojaUbi_(), tz = ssMaestra_().getSpreadsheetTimeZone();
    const fila = sh.getLastRow() + 1;
    sh.getRange(fila, 2).setNumberFormat('@');     // la fecha queda como texto (si no, Sheets la convierte en fecha real)
    sh.getRange(fila, 1, 1, 8).setValues([[String(u.usuario), Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm'), ciudad, prov, pais, lat, lon, disp]]);
    if (sh.getLastRow() > 150000) sh.deleteRows(2, 5000);   // tope muy alto: la planilla admite millones de celdas
  } finally { lock.releaseLock(); }
  return 'ok';
}

/** El usuario retira su permiso de ubicación: solo se deja de registrar. Lo ya guardado NO se borra. */
function ubicacionBorrar_(u) {
  CacheService.getScriptCache().remove('ubi_' + u.usuario);
  return 'ok';
}

function adminUbicaciones_(dias) {
  dias = Math.min(400, Math.max(1, Number(dias) || 90));
  const sh = hojaUbi_(), n = sh.getLastRow() - 1;
  const desde = Date.now() - dias * 86400000, ciudades = {}, ult = {}, puntos = [], tz = ssMaestra_().getSpreadsheetTimeZone();
  // Google Sheets convierte el texto de fecha en una fecha real: se aceptan las dos formas
  const aMs = v => v instanceof Date ? v.getTime() : new Date(String(v).replace(' ', 'T')).getTime();
  const aTxt = v => v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm') : String(v);
  if (n >= 1) sh.getRange(2, 1, n, 8).getValues().forEach(r => {
    const t = aMs(r[1]), fe = aTxt(r[1]);
    if (!(t >= desde)) return;
    const nom = String(r[0]), ciu = String(r[2] || 'Sin identificar'), key = ciu + '|' + r[3] + '|' + r[4];
    const c = ciudades[key] = ciudades[key] || { ciudad: ciu, provincia: String(r[3] || ''), pais: String(r[4] || ''), usuarios: {}, visitas: 0, ultima: '' };
    c.visitas++; c.usuarios[nom] = 1; if (fe > c.ultima) c.ultima = fe;
    const la = Number(r[5]), lo = Number(r[6]);
    if (isFinite(la) && isFinite(lo) && (la || lo)) puntos.push({ u: nom, t: fe, ms: t, la: la, lo: lo, c: ciu, p: String(r[3] || ''), d: String(r[7] || '') });
    if (!ult[nom] || fe > ult[nom].fecha) ult[nom] = { usuario: nom, fecha: fe, ms: t, ciudad: ciu, provincia: String(r[3] || ''), dispositivo: String(r[7] || ''), lat: la, lon: lo };
  });
  const lista = Object.keys(ciudades).map(k => { const c = ciudades[k]; return { ciudad: c.ciudad, provincia: c.provincia, pais: c.pais, usuarios: Object.keys(c.usuarios), visitas: c.visitas, ultima: c.ultima }; })
    .sort((a, b) => b.visitas - a.visitas);
  const cch = CacheService.getScriptCache();
  leerUsuarios_().filter(x => x.activo).forEach(x => {
    const nom = String(x.usuario), vis = Number(cch.get('lat_' + nom) || 0);
    if (!ult[nom]) ult[nom] = { usuario: nom, fecha: '', ms: 0, ciudad: '', provincia: '', dispositivo: '', lat: 0, lon: 0, sinUbic: true };
    ult[nom].online = vis > 0 && Date.now() - vis <= LATIDO_MS;
    ult[nom].visto = vis;
  });
  return { dias: dias, ahora: Date.now(), puntos: puntos.slice(-600), ciudades: lista, usuarios: Object.keys(ult).map(k => ult[k]).sort((a, b) => b.fecha.localeCompare(a.fecha)) };
}


// ================= NOTIFICACIONES EN EL CELULAR (Firebase Cloud Messaging) =================
// Cada celular que activa las notificaciones guarda su código de dispositivo en la hoja oculta "Dispositivos".
// La clave privada de Firebase vive SOLO en las propiedades del script (FCM_SERVICE_ACCOUNT): nunca en el código ni en la web.
const PUSH_HOJA = 'Dispositivos', PUSH_HEADERS = ['Usuario', 'Token', 'Dispositivo', 'Registrado', 'Último envío'];
function hojaPush_() {
  const ss = ssMaestra_();
  let sh = ss.getSheetByName(PUSH_HOJA);
  if (!sh) {
    sh = ss.insertSheet(PUSH_HOJA);
    sh.getRange(1, 1, 1, PUSH_HEADERS.length).setValues([PUSH_HEADERS]).setFontWeight('bold');
    sh.hideSheet();
  }
  return sh;
}
function pushCred_() {
  const t = PropertiesService.getScriptProperties().getProperty('FCM_SERVICE_ACCOUNT');
  if (!t) return null;
  try { const c = JSON.parse(t); return c.private_key && c.client_email && c.project_id ? c : null; } catch (e) { return null; }
}
function pushRegistrar_(u, token, disp) {
  token = String(token || '');
  if (!/^[\w\-:.]{60,600}$/.test(token)) throw new Error('Código de dispositivo inválido');
  disp = String(disp || '').replace(/[^\p{L}\p{N} ·.\-]/gu, '').slice(0, 40);
  return conLock_(() => {
    const sh = hojaPush_(), n = sh.getLastRow() - 1, ahora = new Date();
    const datos = n >= 1 ? sh.getRange(2, 1, n, 2).getValues() : [];
    const i = datos.findIndex(r => String(r[1]) === token);
    if (i >= 0) { sh.getRange(i + 2, 1, 1, 4).setValues([[String(u.usuario), token, disp, ahora]]); return 'ok'; }
    sh.appendRow([String(u.usuario), token, disp, ahora, '']);
    // máximo 8 celulares por usuario: se descartan los más viejos
    const mios = [];
    sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach((r, k) => { if (String(r[0]) === String(u.usuario)) mios.push(k + 2); });
    mios.slice(0, Math.max(0, mios.length - 8)).reverse().forEach(f => sh.deleteRow(f));
    return 'ok';
  });
}
function pushBaja_(u, token) {
  token = String(token || '');
  return conLock_(() => {
    const sh = hojaPush_(), n = sh.getLastRow() - 1;
    if (n < 1) return 'ok';
    const datos = sh.getRange(2, 1, n, 2).getValues();
    for (let i = datos.length - 1; i >= 0; i--) if (String(datos[i][1]) === token && String(datos[i][0]) === String(u.usuario)) sh.deleteRow(i + 2);
    return 'ok';
  });
}
function pushEstado_(u) {
  const sh = hojaPush_(), n = sh.getLastRow() - 1;
  const mios = n >= 1 ? sh.getRange(2, 1, n, 1).getValues().filter(r => String(r[0]) === String(u.usuario)).length : 0;
  return { dispositivos: mios, configurado: !!pushCred_() };
}
function pushAcceso_(cred) {
  const cc = CacheService.getScriptCache(), c = cc.get('fcm_at');
  if (c) return c;
  const ahora = Math.floor(Date.now() / 1000);
  const b64 = o => Utilities.base64EncodeWebSafe(JSON.stringify(o)).replace(/=+$/, '');
  const cab = b64({ alg: 'RS256', typ: 'JWT' });
  const cu = b64({ iss: cred.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600 });
  const firma = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(cab + '.' + cu, cred.private_key)).replace(/=+$/, '');
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: cab + '.' + cu + '.' + firma } });
  let j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) { /* respuesta inesperada */ }
  if (!j.access_token) throw new Error('No se pudo autenticar con Firebase (' + String(j.error_description || j.error || ('HTTP ' + r.getResponseCode())).slice(0, 120) + '). Revisá la propiedad FCM_SERVICE_ACCOUNT.');
  cc.put('fcm_at', j.access_token, 3000);
  return j.access_token;
}
/** Envía una notificación a un código de dispositivo. Devuelve 'ok', 'baja' (el celular ya no existe) o 'error'. */
function pushUno_(cred, acceso, token, titulo, texto, ir, icono) {
  const r = UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(cred.project_id) + '/messages:send', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + acceso },
    payload: JSON.stringify({ message: { token: token, data: { titulo: String(titulo || APP_NOMBRE).slice(0, 80), texto: String(texto || '').slice(0, 240), tag: 'ss-' + Date.now() + '-' + Math.floor(Math.random() * 100000),   // etiqueta única: cada aviso queda como notificación propia y no reemplaza a la anterior
       ir: String(ir || '').replace(/[^a-z]/g, '').slice(0, 20), icono: String(icono || '').replace(/[^0-9a-f-]/g, '').slice(0, 40) }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } } })
  });
  const c = r.getResponseCode();
  if (c === 200) return 'ok';
  let det = ''; try { const e = JSON.parse(r.getContentText()).error || {}; det = (e.status || '') + ': ' + (e.message || ''); } catch (x) { det = String(r.getContentText()).slice(0, 120); }
  PUSH_ULT_ERR_ = 'HTTP ' + c + ' ' + det.slice(0, 200);
  if (c === 404 || /UNREGISTERED|registration-token-not-registered/.test(r.getContentText())) return 'baja';
  return 'error';
}
var PUSH_ULT_ERR_ = '';
function pushIconoPara_() { return ''; }

/** para: usuario, '@todos' o '@admins' (igual que los avisos de la campanita). Devuelve { ok, fallidos }. */
function pushEnviar_(para, titulo, texto, ir, icono) {
  const cred = pushCred_(); if (!cred) return { ok: 0, fallidos: 0, sinConfig: true };
  const sh = hojaPush_(), n = sh.getLastRow() - 1;
  if (n < 1) return { ok: 0, fallidos: 0 };
  let admins = null;
  if (para === '@admins') { admins = {}; leerUsuarios_().filter(x => x.rol === 'admin').forEach(x => { admins[String(x.usuario).toLowerCase()] = 1; }); }
  const filas = sh.getRange(2, 1, n, 2).getValues().map((r, i) => ({ u: String(r[0]), t: String(r[1]), f: i + 2 }))
    .filter(x => para === '@todos' || (admins ? admins[x.u.toLowerCase()] : x.u.toLowerCase() === String(para).toLowerCase()));
  if (!filas.length) return { ok: 0, fallidos: 0 };
  PUSH_ULT_ERR_ = '';
  const acceso = pushAcceso_(cred), muertos = [];
  let ok = 0, mal = 0;
  filas.forEach(x => { const r = pushUno_(cred, acceso, x.t, titulo, texto, ir, icono); if (r === 'ok') ok++; else { mal++; if (r === 'baja') muertos.push(x.f); } });
  const ahora = new Date();
  conLock_(() => {
    const sh2 = hojaPush_();
    muertos.sort((a, b) => b - a).forEach(f => { try { sh2.deleteRow(f); } catch (e) { /* ya no estaba */ } });
  });
  return { ok: ok, fallidos: mal, detalle: PUSH_ULT_ERR_ };
}
function pushProbar_(u) {
  if (!pushCred_()) return { ok: 0, fallidos: 0, sinConfig: true, detalle: 'La propiedad FCM_SERVICE_ACCOUNT no existe o no es un JSON de cuenta de servicio válido' };
  const sh = hojaPush_(), n = sh.getLastRow() - 1;
  const mios = n >= 1 ? sh.getRange(2, 1, n, 1).getValues().filter(r => String(r[0]).toLowerCase() === String(u.usuario).toLowerCase()).length : 0;
  if (!mios) return { ok: 0, fallidos: 0, dispositivos: 0, detalle: 'El servidor no tiene ningún dispositivo registrado para tu usuario' };
  try { return Object.assign({ dispositivos: mios }, pushEnviar_(String(u.usuario), APP_NOMBRE, 'Las notificaciones funcionan. Así te van a llegar tus avisos.')); }
  catch (e) { return { ok: 0, fallidos: mios, dispositivos: mios, detalle: String((e && e.message) || e).slice(0, 220) }; }
}

/** Diagnóstico: se ejecuta a mano desde el editor de Apps Script (Ejecutar → pushDiagnostico) y se lee en "Registro de ejecución". No muestra claves. */

// =====================================================================
// ================= SPARTAN SALARY: DATOS DEL TRABAJADOR =================
// =====================================================================

/** Pestañas de la planilla de cada usuario. */
const HOJAS_U = {
  'Días': ['Fecha', 'Turno', 'Clase', 'Lugar', 'Alojamiento', 'Tramos', 'Nota', 'Actualizado'],
  'Diagrama': ['Vigente desde', 'Bloques', 'Nota', 'Creado'],
  'Francos': ['Id', 'Fecha trabajada', 'Arreglo', 'Fecha compensada', 'Estado', 'Nota', 'Creado'],
  'Recibos': ['Periodo', 'Cargado', 'Datos', 'Comparación', 'Nota'],
  'Deuda': ['Id', 'Periodo', 'Concepto', 'Horas', 'Monto', 'Estado', 'Cobrado en', 'Nota', 'Creado'],
  'Vacaciones': ['Id', 'Desde', 'Hasta', 'Días', 'Nota', 'Creado'],
  'Perfil': ['Clave', 'Valor']
};

/** Hojas de configuración en la planilla principal (las edita el administrador desde la app). */
const HOJAS_CFG = {
  'Escala': ['Desde (AAAA-MM)', 'Categoría', 'Básico'],
  'Valores': ['Desde (AAAA-MM)', 'Clave', 'Valor'],
  'Paritarias': ['Id', 'Nombre', 'Mes (AAAA-MM)', 'Porcentaje', 'Remunerativo', 'Pasa al básico (AAAA-MM)', 'Nota', 'Creado', 'Cargado por', 'Paritaria (grupo de tramos)'],
  'Feriados': ['Fecha', 'Nombre', 'Cargado por', 'Creado'],
  'Lugares': ['Nombre', 'Alojamiento', 'Lat', 'Lon', 'Activo'],
  'Resumenes': ['Usuario', 'Periodo', 'Categoría', 'Horas', 'Extras 50', 'Extras 100', 'Nocturnas', 'Bruto app', 'Bruto recibo', 'Neto recibo', 'Diferencia', 'Actualizado'],
  'Pedidos': ['Id', 'Fecha', 'Usuario', 'Empresa', 'Categoría', 'Mes del recibo', 'Básico', 'Ingreso', 'Recibo (PDF)', 'Estado', 'Resuelto', 'Nota']
};

/** Claves que acepta la hoja Valores (todas por periodo: rige el último "Desde" que no pase el mes pedido). */
const CLAVES_VALORES = {
  pazSocial: 'Paz social', adicionalCampo: 'Adicional torre/campo', antiguedadPct: '% antigüedad por año',
  presentismo: 'Presentismo (fracción)', v8: 'Vianda 8 h', v10: 'Vianda 10 h', desayuno: 'Desayuno', merienda: 'Merienda',
  v22: 'Vianda 22 h', asigVdaCompFija: 'Asig. vda. comp. fija', asigVacaMuerta: 'Asignación Vaca Muerta',
  topePrevisional: 'Tope base jubilación/obra social', pctSindical: 'Cuota sindical (%)', pctSolidario: 'Aporte solidario (%)', pctMutual: 'Cuota mutual (%)',
  bonoDesmontaje: 'Bono desmontaje (por evento)', bonoProductividad: 'Bono productividad general (por unidad)'
};
// bono productividad por unidad, distinto en cada categoría (si falta, se usa el general)
['IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'].forEach(c => { CLAVES_VALORES['bonoProd_' + c] = 'Bono productividad ' + c + ' (por unidad)'; });
const VALORES_DEFECTO = { presentismo: 0.06, pctSindical: 2, pctSolidario: 2, pctMutual: 3.8 };

// ---------- utilidades ----------
function hojaDe_(ss, nombre, headers) {
  let sh = ss.getSheetByName(nombre);
  if (!sh) {
    sh = ss.insertSheet(nombre);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < headers.length) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  }
  return sh;
}
const hojaU_ = nombre => hojaDe_(ssActual_(), nombre, HOJAS_U[nombre]);
const hojaCfg_ = nombre => hojaDe_(ssMaestra_(), nombre, HOJAS_CFG[nombre]);

function filas_(sh, ancho) {
  const n = sh.getLastRow() - 1;
  return n >= 1 ? sh.getRange(2, 1, n, ancho || sh.getLastColumn()).getValues() : [];
}
function ymd_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ_AR, 'yyyy-MM-dd');
  const s = String(v || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}
function ym_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ_AR, 'yyyy-MM');
  const s = String(v || '').trim();
  return /^\d{4}-\d{2}$/.test(s) ? s : '';
}
function exigirFecha_(f) { f = ymd_(f); if (!f) throw new Error('Fecha inválida'); return f; }
function exigirMes_(m) { m = ym_(m); if (!m) throw new Error('Mes inválido (AAAA-MM)'); return m; }
/** Período de un recibo: un mes (AAAA-MM) o un aguinaldo (AAAA-06S / AAAA-12S). */
function perRec_(v) { const s = String(v || '').trim(); return /^\d{4}-(06|12)S$/.test(s) ? s : ym_(v); }
function exigirPerRec_(v) { const p = perRec_(v); if (!p) throw new Error('Período inválido'); return p; }
function texto_(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 200); }
function num_(v, min, max) {
  const n = Number(v);
  if (!isFinite(n)) throw new Error('Número inválido');
  if ((min != null && n < min) || (max != null && n > max)) throw new Error('Número fuera de rango');
  return n;
}
function json_(v) { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } }
function nuevoId_() { return Date.now() * 1000 + Math.floor(Math.random() * 1000); }
/** Toda celda de texto que pueda empezar con = + - @ se guarda como texto para que Sheets no la tome como fórmula. */
function seguro_(s) { s = String(s == null ? '' : s); return /^[=+\-@]/.test(s) ? "'" + s : s; }

function validarCategoria_(c) {
  c = String(c || '').trim().toUpperCase();
  if (CATEGORIAS.indexOf(c) < 0) throw new Error('Elegí tu categoría (IV a XII)');
  return c;
}
/** Cambia la categoría. habilitar: también la suma a las categorías cuyos valores puede ver (alta, admin o recibo que la confirma). */
function categoriaEscribir_(usuario, cat, habilitar) {
  conLock_(() => {
    invalidarUsuarios_();
    const u = leerUsuarios_().find(x => x.usuario === usuario); if (!u) return;
    const sh = hojaUsuarios_(true);
    sh.getRange(u.fila, 14).setValue(cat);
    if (habilitar && (u.vistas || []).indexOf(cat) < 0) sh.getRange(u.fila, 16).setValue((u.vistas || []).concat([cat]).join(','));
    else if (!String(sh.getRange(u.fila, 16).getValue() || '') && u.vistas && u.vistas.length) sh.getRange(u.fila, 16).setValue(u.vistas.join(','));   // fija la categoría original antes de cambiarla
    invalidarUsuarios_();
  });
}
function vistasEscribir_(usuario, lista) {
  conLock_(() => {
    invalidarUsuarios_();
    const u = leerUsuarios_().find(x => x.usuario === usuario); if (!u) return;
    hojaUsuarios_(true).getRange(u.fila, 16).setValue(lista.filter(x => CATEGORIAS.indexOf(x) >= 0).join(',') || '-');
    invalidarUsuarios_();
  });
}
/** Configuración que ve cada usuario: la escala y los bonos solo de las categorías habilitadas para él. El administrador ve todo. */
function configPara_(u) {
  const c = config_();
  if (u && u.rol === 'admin') return c;
  const vistas = (u && u.vistas) || [];
  const out = JSON.parse(JSON.stringify(c));
  out.escala = c.escala.filter(x => vistas.indexOf(x.cat) >= 0);
  out.valores = c.valores.filter(x => !/^bonoProd_/.test(x.clave) || vistas.indexOf(x.clave.slice(9)) >= 0);
  out.categoriasVistas = vistas;
  return out;
}
/**
 * ¿De qué categoría es este básico? Se compara con la escala de todas las categorías en el mes del recibo y gana la más cercana (hasta 2 % de diferencia).
 * No alcanza con el número romano que diga el recibo: el básico tiene que ser el de esa categoría.
 * estado: 'coincide' | 'otra' (el básico es de otra categoría) | 'no' (no es de ninguna) | 'sin' (no hay escala de esa categoría para ese mes)
 */
function compararBasico_(cat, periodo, basico) {
  const c = config_(), esc = {};
  CATEGORIAS.forEach(k => { const b = SSMotor.sueldoDe(periodo, k, c, {}).basico; if (b > 0) esc[k] = b; });
  const dif = k => Math.abs(basico - esc[k]) / esc[k];
  const cerca = Object.keys(esc).sort((a, b) => dif(a) - dif(b))[0];
  if (cerca && dif(cerca) <= 0.02) return { estado: cerca === cat ? 'coincide' : 'otra', categoria: cerca, esperado: esc[cat] || 0 };
  return { estado: esc[cat] ? 'no' : 'sin', categoria: '', esperado: esc[cat] || 0 };
}
/** El recibo de otra categoría (leído en el celular) habilita sus valores si el básico es el de esa categoría en la escala de ese mes. */
function desbloquearCategoria_(u, cat, periodo, basico) {
  cat = validarCategoria_(cat);
  if ((u.vistas || []).indexOf(cat) >= 0) return { ok: true, categoria: cat, ya: true };
  if (!/^\d{4}-\d{2}$/.test(String(periodo))) throw new Error('Falta el período del recibo');
  const r = compararBasico_(cat, periodo, num_(basico, 1, 1e10));
  if (r.estado === 'sin') return { ok: false, motivo: 'Todavía no hay valores cargados para la categoría ' + cat + '. Avisale al administrador.' };
  if (r.estado !== 'coincide') return { ok: false, motivo: 'El básico del recibo no coincide con la escala de la categoría ' + cat + ' para ese mes. Si es correcto, pedile al administrador que te la habilite.' };
  vistasEscribir_(u.usuario, (u.vistas || []).concat([cat]));
  return { ok: true, categoria: cat };
}

// ---------- empresa y pedidos para habilitar categoría y tablas (el usuario manda un recibo, el administrador lo verifica) ----------
const PDF_MAX = 6e6;
function empresaEscribir_(usuario, empresa) {
  conLock_(() => {
    invalidarUsuarios_();
    const u = leerUsuarios_().find(x => x.usuario === usuario); if (!u) return;
    hojaUsuarios_(true).getRange(u.fila, 17).setValue(seguro_(empresa));
    invalidarUsuarios_();
  });
}
function miEmpresa_(u, empresa) {
  empresa = texto_(empresa, 60);
  if (empresa.length < 2) throw new Error('Escribí el nombre de tu empresa');
  empresaEscribir_(u.usuario, empresa);
  return { empresa: empresa };
}
function adminEmpresa_(usuario, empresa) {
  usuario = normUsuario_(usuario);
  if (!leerUsuarios_().some(x => x.usuario === usuario)) throw new Error('El usuario no existe');
  empresaEscribir_(usuario, texto_(empresa, 60));
  return 'ok';
}
/** p = { empresa, categoria, periodo, basico, ingreso, pdf (base64) }: lo que la app leyó del recibo, más el PDF para que el administrador lo compruebe. */
function validarPedido_(p) {
  if (!p || typeof p !== 'object') throw new Error('Falta el recibo');
  const empresa = texto_(p.empresa, 60), pdf = String(p.pdf || '');
  if (empresa.length < 2) throw new Error('Escribí el nombre de tu empresa');
  if (!pdf) throw new Error('Falta el PDF del recibo');
  if (pdf.length > PDF_MAX * 4 / 3 + 8) throw new Error('El PDF es muy grande (máximo 6 MB)');
  if (pdf.slice(0, 5) !== 'JVBER') throw new Error('El archivo no es un PDF');   // "%PDF" en base64
  return { empresa: empresa, categoria: validarCategoria_(p.categoria), periodo: ym_(p.periodo), basico: num_(p.basico || 0, 0, 1e10), ingreso: ymd_(p.ingreso), pdf: pdf };
}
/** Carpeta privada en el Drive del dueño: los recibos quedan guardados y no se comparten con nadie. */
function carpetaRecibos_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('CARPETA_RECIBOS');
  if (id) try { const c = DriveApp.getFolderById(id); if (!c.isTrashed()) return c; } catch (e) { /* se borró: se crea de nuevo */ }
  const c = DriveApp.createFolder(APP_NOMBRE + ' - Recibos para verificar');
  props.setProperty('CARPETA_RECIBOS', c.getId());
  return c;
}
/** Ejecutala una vez desde el editor: crea la carpeta y hace que Google pida el permiso de Drive si falta. */
function probarCarpetaRecibos() {
  soloEditor_();
  Logger.log('Los recibos se guardan en: ' + carpetaRecibos_().getUrl());
}
function pedidoGuardar_(usuario, p) {
  const id = nuevoId_(), nombre = (usuario + ' - cat ' + p.categoria + ' - ' + (p.periodo || 'sin mes') + '.pdf').replace(/[\\\/:*?"<>|]/g, '_');
  const archivo = carpetaRecibos_().createFile(Utilities.newBlob(Utilities.base64Decode(p.pdf), 'application/pdf', nombre));
  pedidosCerrar_(usuario, 'reemplazado');        // uno pendiente por usuario: vale el último
  conLock_(() => {
    const sh = hojaCfg_('Pedidos'), n = sh.getLastRow() + 1;
    sh.getRange(n, 6).setNumberFormat('@'); sh.getRange(n, 8).setNumberFormat('@');
    sh.getRange(n, 1, 1, 12).setValues([[id, new Date(), usuario, seguro_(p.empresa), p.categoria, p.periodo, p.basico, p.ingreso, archivo.getUrl(), 'pendiente', '', '']]);
  });
  return id;
}
function pedidosLeer_() {
  return filas_(hojaCfg_('Pedidos'), 12).map((r, i) => {
    const p = { fila: i + 2, id: Number(r[0]) || 0, fecha: r[1] instanceof Date ? r[1].getTime() : 0, usuario: String(r[2]), empresa: String(r[3] || ''), categoria: String(r[4] || ''),
      periodo: ym_(r[5]), basico: Number(r[6]) || 0, ingreso: ymd_(r[7]), pdf: String(r[8] || ''), estado: String(r[9] || ''), nota: String(r[11] || '') };
    if (p.estado === 'pendiente') p.control = p.periodo && p.basico ? compararBasico_(p.categoria, p.periodo, p.basico) : { estado: 'nada', categoria: '', esperado: 0 };
    return p;
  }).filter(p => p.id);
}
function pedidosCerrar_(usuario, estado, nota) {
  conLock_(() => {
    const sh = hojaCfg_('Pedidos');
    filas_(sh, 10).forEach((r, i) => { if (String(r[2]) === usuario && String(r[9]) === 'pendiente') sh.getRange(i + 2, 10, 1, 3).setValues([[estado, new Date(), seguro_(nota || '')]]); });
  });
}
function pedirHabilitacion_(u, p) {
  if (u.rol === 'admin') throw new Error('El administrador ya ve todas las categorías');
  p = validarPedido_(p);
  const cache = CacheService.getScriptCache(), k = 'pedido_' + u.usuario, n = Number(cache.get(k)) || 0;
  if (n >= 5) throw new Error('Mandaste varios recibos seguidos. Esperá un rato y probá de nuevo.');
  cache.put(k, String(n + 1), 21600);
  pedidoGuardar_(u.usuario, p);
  empresaEscribir_(u.usuario, p.empresa);
  agregarAviso_('@admins', u.usuario, 'Pedido para habilitar', (u.nombre || u.usuario) + ' pide la categoría ' + p.categoria + ' y las tablas de bonos (' + p.empresa + '). Mandó su recibo.', 'pedido', { usuario: u.usuario });
  return miPedido_(u);
}
/** El último pedido propio (sin el enlace al PDF ni los valores de la escala). */
function miPedido_(u) {
  const p = pedidosLeer_().filter(x => x.usuario === u.usuario && x.estado !== 'reemplazado').pop();
  return p ? { fecha: p.fecha, categoria: p.categoria, empresa: p.empresa, estado: p.estado, nota: p.nota } : null;
}
/**
 * o = { categoria, tablas, nota }. Aprobar habilita la categoría (básicos y valores) y, si tablas es true, le copia las tablas de bonos,
 * los horarios y la forma de pago del administrador que aprueba. Si la cuenta estaba pendiente, también la aprueba.
 */
function adminResolverPedido_(yo, id, aprobar, o) {
  o = o || {};
  const p = pedidosLeer_().find(x => x.id === Number(id));
  if (!p || p.estado !== 'pendiente') throw new Error('Ese pedido ya fue resuelto');
  let u = leerUsuarios_().find(x => x.usuario === p.usuario);
  if (!u) { pedidosCerrar_(p.usuario, 'rechazado'); throw new Error('Ese usuario ya no existe'); }
  if (!aprobar) {
    const nota = texto_(o.nota, 200);
    pedidosCerrar_(p.usuario, 'rechazado', nota);
    if (u.estado !== 'pendiente') agregarAviso_(p.usuario, yo.usuario, 'No pudimos habilitar tu categoría', (nota || 'El recibo no alcanzó para verificar tus datos.') + ' Podés mandar otro desde Mi perfil.', 'habilitado', { ir: 'perfil' });
    return 'rechazado';
  }
  const cat = validarCategoria_(o.categoria || p.categoria);
  if (u.estado === 'pendiente') { adminResolverRegistro_(yo, p.usuario, true); u = leerUsuarios_().find(x => x.usuario === p.usuario); }
  categoriaEscribir_(p.usuario, cat, true);
  if (p.ingreso && !u.ingreso) conLock_(() => { hojaUsuarios_(true).getRange(u.fila, 15).setNumberFormat('@').setValue(p.ingreso); invalidarUsuarios_(); });
  let bonos = 0;
  if (o.tablas) {
    usarPlanillaDe_(leerUsuarios_().find(x => x.usuario === yo.usuario));
    const mio = perfilLeer_(), auto = b => /^Deducido de tus recibos/.test(b.como || '');   // los valores que salieron de los recibos del administrador son suyos: no se copian
    const tablas = (Array.isArray(mio.misBonos) ? mio.misBonos : []).filter(b => !auto(b));
    usarPlanillaDe_(leerUsuarios_().find(x => x.usuario === p.usuario));
    const suyo = perfilLeer_(), propios = Array.isArray(suyo.misBonos) ? suyo.misBonos : [], clave = b => String(b.nombre || '').trim().toLowerCase();
    const nuevas = tablas.filter(b => !propios.some(x => clave(x) === clave(b) || x.id === b.id)).slice(0, Math.max(0, 10 - propios.length)), cambios = {};
    if (nuevas.length) cambios.misBonos = propios.concat(nuevas);
    ['horarios', 'pago', 'corte'].forEach(k => { if (mio[k] !== undefined && mio[k] !== '' && (suyo[k] === undefined || suyo[k] === '')) cambios[k] = mio[k]; });
    guardarPerfil_(u, cambios); bonos = nuevas.length;
  }
  pedidosCerrar_(p.usuario, 'aprobado');
  agregarAviso_(p.usuario, yo.usuario, 'Ya tenés tu categoría habilitada', 'Ves los básicos y valores de la categoría ' + cat + (bonos ? ' y ' + (bonos === 1 ? 'una tabla' : bonos + ' tablas') + ' de bonos de tu empresa' : '') + '.', 'habilitado', { ir: 'perfil' });
  return { categoria: cat, bonos: bonos };
}
function adminVistas_(usuario, lista) {
  usuario = normUsuario_(usuario);
  if (!leerUsuarios_().some(x => x.usuario === usuario)) throw new Error('El usuario no existe');
  vistasEscribir_(usuario, (Array.isArray(lista) ? lista : []).map(x => String(x).toUpperCase()));
  return 'ok';
}
function cambiarMiCategoria_(u, cat, ingreso) {
  cat = validarCategoria_(cat);
  categoriaEscribir_(u.usuario, cat);
  if (ingreso !== undefined) {
    const f = ingreso ? exigirFecha_(ingreso) : '';
    conLock_(() => { hojaUsuarios_(true).getRange(u.fila, 15).setNumberFormat('@').setValue(f); invalidarUsuarios_(); });
  }
  return { categoria: cat };
}
function adminCategoria_(usuario, cat) {
  usuario = normUsuario_(usuario);
  if (!leerUsuarios_().some(x => x.usuario === usuario)) throw new Error('El usuario no existe');
  categoriaEscribir_(usuario, validarCategoria_(cat), true);
  return 'ok';
}

// ---------- configuración común (la lee todo el mundo) ----------
function config_() {
  const cc = CacheService.getScriptCache(), c = cc.get('SS_CFG');
  if (c) return JSON.parse(c);
  const escala = filas_(hojaCfg_('Escala'), 3).map(r => ({ desde: ym_(r[0]), cat: String(r[1]).trim().toUpperCase(), basico: Number(r[2]) || 0 }))
    .filter(x => x.desde && x.cat && x.basico > 0);
  const valores = filas_(hojaCfg_('Valores'), 3).map(r => ({ desde: ym_(r[0]), clave: String(r[1]).trim(), valor: Number(r[2]) }))
    .filter(x => x.desde && CLAVES_VALORES[x.clave] && isFinite(x.valor));
  const paritarias = filas_(hojaCfg_('Paritarias'), 10).map(r => ({ id: Number(r[0]), nombre: String(r[1]), mes: ym_(r[2]), pct: Number(r[3]) || 0,
    remunerativo: String(r[4]).toLowerCase() !== 'no', pasaAlBasico: ym_(r[5]), nota: String(r[6] || ''), grupo: String(r[9] || '') })).filter(x => x.id && x.mes);
  const feriados = filas_(hojaCfg_('Feriados'), 3).map(r => ({ fecha: ymd_(r[0]), nombre: String(r[1]), por: String(r[2] || '') })).filter(x => x.fecha)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const lugares = filas_(hojaCfg_('Lugares'), 5).map(r => ({ nombre: String(r[0]).trim(), alojamiento: String(r[1] || 'casa'), lat: Number(r[2]) || null, lon: Number(r[3]) || null,
    activo: String(r[4]).toLowerCase() !== 'no' })).filter(x => x.nombre);
  const out = { escala: escala, valores: valores, paritarias: paritarias, feriados: feriados, lugares: lugares, claves: CLAVES_VALORES, defecto: VALORES_DEFECTO, categorias: CATEGORIAS };
  try { cc.put('SS_CFG', JSON.stringify(out), 300); } catch (e) { /* muy grande: no se guarda */ }
  return out;
}
function invalidarConfig_() { CacheService.getScriptCache().remove('SS_CFG'); }

// ---------- inicio: todo lo que la app necesita al abrir ----------
function perfilLeer_() {
  const o = {};
  filas_(hojaU_('Perfil'), 2).forEach(r => { const k = String(r[0]).trim(); if (k) o[k] = json_(r[1]) !== null ? json_(r[1]) : r[1]; });
  return o;
}
function diagramaLeer_() {
  return filas_(hojaU_('Diagrama'), 3).map((r, i) => ({ fila: i + 2, desde: ymd_(r[0]), bloques: json_(r[1]) || [], nota: String(r[2] || '') }))
    .filter(x => x.desde && x.bloques.length).sort((a, b) => a.desde.localeCompare(b.desde));
}
function diasLeer_(desde, hasta) {
  return filas_(hojaU_('Días'), 8).map(r => ({ fecha: ymd_(r[0]), turno: String(r[1] || 'dia'), clase: String(r[2] || 'normal'), lugar: String(r[3] || ''),
    alojamiento: String(r[4] || 'casa'), tramos: json_(r[5]) || [], nota: String(r[6] || '') }))
    .filter(d => d.fecha && (!desde || d.fecha >= desde) && (!hasta || d.fecha <= hasta))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}
function francosLeer_() {
  return filas_(hojaU_('Francos'), 7).map(r => ({ id: Number(r[0]), fecha: ymd_(r[1]), arreglo: String(r[2] || ''), compensada: ymd_(r[3]),
    estado: String(r[4] || 'pendiente'), nota: String(r[5] || '') })).filter(x => x.id && x.fecha).sort((a, b) => b.fecha.localeCompare(a.fecha));
}
function deudaLeer_() {
  return filas_(hojaU_('Deuda'), 9).map(r => ({ id: Number(r[0]), periodo: ym_(r[1]), concepto: String(r[2] || ''), horas: Number(r[3]) || 0,
    monto: Number(r[4]) || 0, estado: String(r[5] || 'pendiente'), cobradoEn: ym_(r[6]), nota: String(r[7] || '') }))
    .filter(x => x.id).sort((a, b) => b.periodo.localeCompare(a.periodo));
}
function vacacionesLeer_() {
  return filas_(hojaU_('Vacaciones'), 5).map(r => ({ id: Number(r[0]), desde: ymd_(r[1]), hasta: ymd_(r[2]), dias: Number(r[3]) || 0, nota: String(r[4] || '') }))
    .filter(x => x.id && x.desde).sort((a, b) => b.desde.localeCompare(a.desde));
}
function recibosLeer_(conDatos) {
  return filas_(hojaU_('Recibos'), 5).map(r => {
    const o = { periodo: perRec_(r[0]), cargado: r[1] instanceof Date ? r[1].getTime() : 0, nota: String(r[4] || '') };
    const d = json_(r[2]) || {};
    o.resumen = { bruto: d.bruto || 0, neto: d.neto || 0, horas: d.horas || null, brutoApp: d.brutoApp || 0 };
    if (conDatos) { o.datos = d; o.comparacion = json_(r[3]); }
    return o;
  }).filter(x => x.periodo).sort((a, b) => b.periodo.localeCompare(a.periodo));
}

/** Al abrir la app: perfil, configuración, diagrama, días de los últimos 3 meses y los próximos 2, francos, deuda y recibos (sin detalle). */
function inicio_(u) {
  const hoy = new Date();
  const d0 = new Date(hoy.getFullYear(), hoy.getMonth() - 3, 1), d1 = new Date(hoy.getFullYear(), hoy.getMonth() + 3, 0);
  return {
    usuario: infoUsuario_(u),
    perfil: perfilLeer_(),
    config: configPara_(u),
    diagrama: diagramaLeer_(),
    dias: diasLeer_(ymd_(d0), ymd_(d1)),
    francos: francosLeer_(),
    deuda: deudaLeer_(),
    vacaciones: vacacionesLeer_(),
    recibos: recibosLeer_(false),
    pago: estadoPago_(u)
  };
}
/** Días de un mes cualquiera (para el calendario y las estadísticas de meses viejos). */
function mes_(u, mes) {
  mes = exigirMes_(mes);
  const [y, m] = mes.split('-').map(Number);
  return { dias: diasLeer_(mes + '-01', ymd_(new Date(y, m, 0))) };
}
/** Todos los días de un rango de meses (estadísticas y comparativas anuales). Máximo 24 meses. */
function historial_(u, desdeMes, hastaMes) {
  desdeMes = exigirMes_(desdeMes); hastaMes = exigirMes_(hastaMes);
  if (hastaMes < desdeMes) throw new Error('Rango inválido');
  const [y, m] = hastaMes.split('-').map(Number);
  const [y0, m0] = desdeMes.split('-').map(Number);
  if ((y - y0) * 12 + (m - m0) > 24) throw new Error('Elegí como máximo 24 meses');
  return { dias: diasLeer_(desdeMes + '-01', ymd_(new Date(y, m, 0))), recibos: recibosLeer_(false) };
}

// ---------- días ----------
const TURNOS = ['dia', 'noche', 'base'], CLASES = ['normal', 'pozo', 'subida', 'bajada', 'feriado', 'franco_trabajado', 'licencia', 'compensatorio'], ALOJ = ['casa', 'hotel', 'trailer'];
function validarTramos_(tramos) {
  if (!Array.isArray(tramos) || !tramos.length || tramos.length > 12) throw new Error('Cargá al menos un horario');
  return tramos.map(t => {
    const ok = x => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(x)) || String(x) === '24:00';
    if (!ok(t.desde) || !ok(t.hasta)) throw new Error('Horario inválido (HH:MM)');
    const tipo = t.tipo === 'viaje' || t.tipo === 'descanso' ? t.tipo : 'trabajo';
    return { desde: String(t.desde), hasta: String(t.hasta), tipo: tipo };
  });
}
/** d = { fecha, turno, clase, lugar, alojamiento, tramos:[{desde,hasta,tipo}], nota }. Reemplaza el día si ya existía. */
function guardarDia_(u, d) {
  d = d || {};
  const fecha = exigirFecha_(d.fecha);
  const fila = [fecha, TURNOS.indexOf(d.turno) >= 0 ? d.turno : 'dia', CLASES.indexOf(d.clase) >= 0 ? d.clase : 'normal',
    seguro_(texto_(d.lugar, 60)), ALOJ.indexOf(d.alojamiento) >= 0 ? d.alojamiento : 'casa',
    JSON.stringify(d.clase === 'licencia' || d.clase === 'compensatorio' ? [] : validarTramos_(d.tramos)), seguro_(texto_(d.nota, 300)), new Date()];   // la licencia no lleva horarios
  return conLock_(() => {
    const sh = hojaU_('Días');
    const fechas = filas_(sh, 1).map(r => ymd_(r[0]));
    const i = fechas.indexOf(fecha);
    if (i >= 0) sh.getRange(i + 2, 1, 1, 8).setValues([fila]);
    else { const f = sh.getLastRow() + 1; sh.getRange(f, 1).setNumberFormat('@'); sh.getRange(f, 1, 1, 8).setValues([fila]); }
    return 'ok';
  });
}
function borrarDia_(u, fecha) {
  fecha = exigirFecha_(fecha);
  return conLock_(() => {
    const sh = hojaU_('Días');
    const fechas = filas_(sh, 1).map(r => ymd_(r[0]));
    for (let i = fechas.length - 1; i >= 0; i--) if (fechas[i] === fecha) sh.deleteRow(i + 2);
    return 'ok';
  });
}

// ---------- diagrama (rota sin fin; cada cambio rige desde su fecha y no toca el pasado) ----------
/** bloques = [{ tipo:'trabajo'|'franco', dias:14, turno:'dia'|'noche'|'base' }, ...]. desde = primer día del primer bloque. */
function guardarDiagrama_(u, desde, bloques, nota) {
  desde = exigirFecha_(desde);
  if (!Array.isArray(bloques) || !bloques.length || bloques.length > 12) throw new Error('El diagrama necesita al menos un bloque');
  const bl = bloques.map(b => {
    const dias = Math.round(num_(b.dias, 1, 60));
    const tipo = b.tipo === 'franco' ? 'franco' : 'trabajo';
    return tipo === 'franco' ? { tipo: tipo, dias: dias } : { tipo: tipo, dias: dias, turno: TURNOS.indexOf(b.turno) >= 0 ? b.turno : 'dia' };
  });
  if (!bl.some(b => b.tipo === 'franco')) throw new Error('El diagrama tiene que tener al menos un bloque de franco');
  return conLock_(() => {
    const sh = hojaU_('Diagrama');
    const fechas = filas_(sh, 1).map(r => ymd_(r[0]));
    const fila = [desde, JSON.stringify(bl), seguro_(texto_(nota, 200)), new Date()];
    const i = fechas.indexOf(desde);
    if (i >= 0) sh.getRange(i + 2, 1, 1, 4).setValues([fila]);
    else { const f = sh.getLastRow() + 1; sh.getRange(f, 1).setNumberFormat('@'); sh.getRange(f, 1, 1, 4).setValues([fila]); }
    return diagramaLeer_();
  });
}
function borrarDiagrama_(u, desde) {
  desde = exigirFecha_(desde);
  return conLock_(() => {
    const sh = hojaU_('Diagrama');
    const fechas = filas_(sh, 1).map(r => ymd_(r[0]));
    if (fechas.filter(Boolean).length <= 1) throw new Error('Tiene que quedar al menos un diagrama');
    for (let i = fechas.length - 1; i >= 0; i--) if (fechas[i] === desde) sh.deleteRow(i + 2);
    return diagramaLeer_();
  });
}

// ---------- francos trabajados ----------
/** f = { id?, fecha, arreglo:'pago_100'|'franco_compensatorio'|'pago_y_franco', compensada?, nota } */
function guardarFranco_(u, f) {
  f = f || {};
  const fecha = exigirFecha_(f.fecha);
  const arreglos = ['pago_100', 'franco_compensatorio', 'pago_y_franco'];
  const arreglo = arreglos.indexOf(f.arreglo) >= 0 ? f.arreglo : 'pago_100';
  const comp = f.compensada ? exigirFecha_(f.compensada) : '';
  const estado = arreglo === 'pago_100' ? 'pagado' : (comp ? 'compensado' : 'pendiente');
  return conLock_(() => {
    const sh = hojaU_('Francos');
    const ids = filas_(sh, 1).map(r => Number(r[0]));
    const id = Number(f.id) || nuevoId_();
    const fila = [id, fecha, arreglo, comp, estado, seguro_(texto_(f.nota, 200)), new Date()];
    const i = ids.indexOf(id);
    if (i >= 0) sh.getRange(i + 2, 1, 1, 7).setValues([fila]);
    else { const n = sh.getLastRow() + 1; sh.getRange(n, 2, 1, 3).setNumberFormat('@'); sh.getRange(n, 1, 1, 7).setValues([fila]); }
    return francosLeer_();
  });
}
function borrarFranco_(u, id) { return borrarPorId_('Francos', id, francosLeer_); }

function borrarPorId_(hoja, id, leer) {
  id = Number(id);
  return conLock_(() => {
    const sh = hojaU_(hoja);
    const ids = filas_(sh, 1).map(r => Number(r[0]));
    for (let i = ids.length - 1; i >= 0; i--) if (ids[i] === id) sh.deleteRow(i + 2);
    return leer();
  });
}

// ---------- recibos ----------
/**
 * Guarda lo que la app leyó del PDF (en el celular, con pdf.js: el PDF NO se sube) y la comparación con lo calculado.
 * datos = { periodo, conceptos:[{codigo, nombre, cantidad, monto, tipo:'rem'|'norem'|'desc'}], bruto, neto, horas:{normales,e50,e50n,e100,e100n} }
 */
function guardarRecibo_(u, datos, comparacion, nota) {
  datos = datos || {};
  const periodo = exigirPerRec_(datos.periodo);
  const txt = JSON.stringify(datos);
  if (txt.length > 45000) throw new Error('El recibo tiene demasiados datos');
  const cmp = comparacion ? JSON.stringify(comparacion).slice(0, 45000) : '';
  conLock_(() => {
    const sh = hojaU_('Recibos');
    const per = filas_(sh, 1).map(r => perRec_(r[0]));
    const fila = [periodo, new Date(), txt, cmp, seguro_(texto_(nota, 200))];
    const i = per.indexOf(periodo);
    if (i >= 0) sh.getRange(i + 2, 1, 1, 5).setValues([fila]);
    else { const n = sh.getLastRow() + 1; sh.getRange(n, 1).setNumberFormat('@'); sh.getRange(n, 1, 1, 5).setValues([fila]); }
  });
  return recibosLeer_(false);
}
function borrarRecibo_(u, periodo) {
  periodo = exigirPerRec_(periodo);
  return conLock_(() => {
    const sh = hojaU_('Recibos');
    const per = filas_(sh, 1).map(r => perRec_(r[0]));
    for (let i = per.length - 1; i >= 0; i--) if (per[i] === periodo) sh.deleteRow(i + 2);
    return recibosLeer_(false);
  });
}
/** Detalle de un recibo (o de todos si no se pide periodo). */
function recibos_(u, periodo) {
  const l = recibosLeer_(true);
  return periodo ? l.filter(x => x.periodo === perRec_(periodo)) : l;
}

// ---------- deuda (horas que faltaron en el recibo) ----------
/** d = { id?, periodo, concepto, horas, monto, estado:'pendiente'|'cobrado'|'perdido', cobradoEn?, nota } */
function guardarDeuda_(u, d) {
  d = d || {};
  const periodo = exigirMes_(d.periodo);
  const estado = ['pendiente', 'cobrado', 'perdido'].indexOf(d.estado) >= 0 ? d.estado : 'pendiente';
  const cobradoEn = estado === 'cobrado' && d.cobradoEn ? exigirMes_(d.cobradoEn) : '';
  return conLock_(() => {
    const sh = hojaU_('Deuda');
    const ids = filas_(sh, 1).map(r => Number(r[0]));
    const id = Number(d.id) || nuevoId_();
    const fila = [id, periodo, seguro_(texto_(d.concepto, 80) || 'Horas'), num_(d.horas || 0, -1000, 1000), num_(d.monto || 0, -1e10, 1e10), estado, cobradoEn, seguro_(texto_(d.nota, 200)), new Date()];
    const i = ids.indexOf(id);
    if (i >= 0) sh.getRange(i + 2, 1, 1, 9).setValues([fila]);
    else { const n = sh.getLastRow() + 1; sh.getRange(n, 2).setNumberFormat('@'); sh.getRange(n, 7).setNumberFormat('@'); sh.getRange(n, 1, 1, 9).setValues([fila]); }
    return deudaLeer_();
  });
}
function borrarDeuda_(u, id) { return borrarPorId_('Deuda', id, deudaLeer_); }

// ---------- vacaciones ----------
function guardarVacaciones_(u, v) {
  v = v || {};
  const desde = exigirFecha_(v.desde), hasta = exigirFecha_(v.hasta);
  if (hasta < desde) throw new Error('La fecha de fin es anterior al inicio');
  const dias = Math.round((new Date(hasta + 'T12:00:00') - new Date(desde + 'T12:00:00')) / 864e5) + 1;
  if (dias > 60) throw new Error('Máximo 60 días por período');
  return conLock_(() => {
    const sh = hojaU_('Vacaciones');
    const ids = filas_(sh, 1).map(r => Number(r[0]));
    const id = Number(v.id) || nuevoId_();
    const fila = [id, desde, hasta, dias, seguro_(texto_(v.nota, 200)), new Date()];
    const i = ids.indexOf(id);
    if (i >= 0) sh.getRange(i + 2, 1, 1, 6).setValues([fila]);
    else { const n = sh.getLastRow() + 1; sh.getRange(n, 2, 1, 2).setNumberFormat('@'); sh.getRange(n, 1, 1, 6).setValues([fila]); }
    return vacacionesLeer_();
  });
}
function borrarVacaciones_(u, id) { return borrarPorId_('Vacaciones', id, vacacionesLeer_); }

// ---------- perfil (preferencias del trabajador) ----------
const PERFIL_CLAVES = {
  antiguedadAnios: v => num_(v, 0, 60), lugar: v => texto_(v, 60), alojamiento: v => ALOJ.indexOf(v) >= 0 ? v : 'casa',
  recordatorio: v => /^([01]\d|2[0-3]):00$/.test(String(v)) || v === '' ? String(v) : '21:00',
  pago: v => v === 'mismo' ? 'mismo' : 'vencido',
  valorLicencia: v => num_(v || 0, 0, 1e9),
  valorLicenciaMes: v => /^\d{4}-\d{2}$/.test(String(v)) ? String(v) : '',   // mes del recibo de donde salió ese valor (se ajusta con los aumentos)   // $ por día de licencia que figura en el recibo (0 = lo calcula la app)
  corte: v => Math.min(28, Math.max(1, Math.round(Number(v) || 1))),   // día en que empieza el período de horas (1 = mes calendario; 16 = del 16 al 15)
  avisoSubida: v => v === false || v === 'false' || v === 'no' ? 'no' : 'si',
  avisoCobro: v => v === false || v === 'false' || v === 'no' ? 'no' : 'si',
  cobro: v => { v = v || {}; const d = x => Math.min(31, Math.max(1, Math.round(Number(x) || 1))); return { modo: ['dia', 'dos', 'habil'].indexOf(v.modo) >= 0 ? v.modo : 'dia', dia: d(v.dia || 5), dia2: d(v.dia2 || 20), hora: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v.hora)) ? String(v.hora) : '09:00' }; },
  aumentos: v => (Array.isArray(v) ? v : []).slice(0, 30).map(a => ({ id: Number(a.id) || 0, pct: num_(a.pct, 0, 200), desde: /^\d{4}-\d{2}$/.test(a.desde) ? a.desde : '', hasta: /^\d{4}-\d{2}$/.test(a.hasta) ? a.hasta : '',
    rem: !!a.rem, pasaAlBasico: !!a.pasaAlBasico, items: (Array.isArray(a.items) ? a.items : []).filter(x => ['basico', 'adicionales', 'viandas'].indexOf(x) >= 0), nota: texto_(a.nota, 80) })).filter(a => a.desde && a.pct > 0),
  vacAnios: v => { const o = {}; Object.keys(v || {}).forEach(y => { if (!/^(19[89]\d|20\d\d)$/.test(y)) return; const x = v[y] || {}; if (x.estado === 'tomadas') o[y] = { estado: 'tomadas' }; else if (x.estado === 'pendientes') o[y] = { estado: 'pendientes', dias: num_(x.dias, 0, 60) }; }); return o; },
  horarios: v => { const h = /^([01]\d|2[0-3]):[0-5]\d$/, o = {}; ['dia', 'noche'].forEach(t => { const x = (v || {})[t] || {}; o[t] = {}; ['sale', 'ini', 'fin', 'llega'].forEach(k => { if (h.test(String(x[k]))) o[t][k] = String(x[k]); }); }); return o; },
  francosBorrados: v => (Array.isArray(v) ? v : []).slice(0, 30).map(f => ({ fecha: /^\d{4}-\d{2}-\d{2}$/.test(f.fecha) ? f.fecha : '', arreglo: texto_(f.arreglo, 30), compensada: /^\d{4}-\d{2}-\d{2}$/.test(f.compensada) ? f.compensada : '', nota: texto_(f.nota, 200), borrado: /^\d{4}-\d{2}-\d{2}$/.test(f.borrado) ? f.borrado : '' })).filter(f => f.fecha),
  bonos: v => (Array.isArray(v) ? v : []).slice(0, 60).map(b => ({ mes: ym_(b.mes), tipo: /^u:\d{1,15}$/.test(String(b.tipo)) ? String(b.tipo) : b.tipo === 'productividad' ? 'productividad' : 'desmontaje', cantidad: num_(b.cantidad, 0, 10000),
    promedio: b.promedio === '' || b.promedio == null ? '' : num_(b.promedio, 0, 10000), nota: texto_(b.nota, 80) })).filter(b => b.mes),
  // bonos que define cada usuario: cómo se pagan en su empresa (valor fijo por unidad o tabla por tramos)
  misBonos: v => (Array.isArray(v) ? v : []).slice(0, 10).map(b => ({ id: Math.round(Number(b.id) || 0), nombre: texto_(b.nombre, 40) || 'Bono', unidad: texto_(b.unidad, 30), como: texto_(b.como, 400),
    criterio: texto_(b.criterio, 40), valor: num_(b.valor || 0, 0, 1e9),
    tramos: (Array.isArray(b.tramos) ? b.tramos : []).slice(0, 12).map(t => ({ desde: num_(t.desde || 0, 0, 1e6), hasta: t.hasta === '' || t.hasta == null ? '' : num_(t.hasta, 0, 1e6), valor: num_(t.valor || 0, 0, 1e9) })).filter(t => t.valor > 0) })).filter(b => b.id)
};
function guardarPerfil_(u, cambios) {
  cambios = cambios || {};
  return conLock_(() => {
    const sh = hojaU_('Perfil');
    const claves = filas_(sh, 1).map(r => String(r[0]).trim());
    Object.keys(cambios).forEach(k => {
      if (!PERFIL_CLAVES[k]) return;
      const v = PERFIL_CLAVES[k](cambios[k]);
      const val = typeof v === 'object' ? JSON.stringify(v) : v;
      const i = claves.indexOf(k);
      if (i >= 0) sh.getRange(i + 2, 2).setValue(val);
      else { sh.appendRow([k, val]); claves.push(k); }
    });
    return perfilLeer_();
  });
}

/** Resumen del mes que manda la app (para la comparativa del administrador; no incluye el detalle de los días). */
function guardarResumen_(u, r) {
  r = r || {};
  const periodo = exigirMes_(r.periodo);
  const fila = [u.usuario, periodo, u.categoria || '', num_(r.horas || 0, 0, 1000), num_(r.e50 || 0, 0, 1000), num_(r.e100 || 0, 0, 1000),
    num_(r.nocturnas || 0, 0, 1000), num_(r.brutoApp || 0, 0, 1e11), num_(r.brutoRecibo || 0, 0, 1e11), num_(r.netoRecibo || 0, 0, 1e11),
    num_(r.diferencia || 0, -1e11, 1e11), new Date()];
  return conLock_(() => {
    const sh = hojaCfg_('Resumenes');
    const datos = filas_(sh, 2);
    const i = datos.findIndex(x => String(x[0]) === u.usuario && ym_(x[1]) === periodo);
    if (i >= 0) sh.getRange(i + 2, 1, 1, 12).setValues([fila]);
    else { const n = sh.getLastRow() + 1; sh.getRange(n, 2).setNumberFormat('@'); sh.getRange(n, 1, 1, 12).setValues([fila]); }
    return 'ok';
  });
}

// ---------- feriados (los carga cualquiera; borra quien lo cargó o el administrador) ----------
function agregarFeriado_(u, fecha, nombre) {
  fecha = exigirFecha_(fecha);
  nombre = texto_(nombre, 60);
  if (!nombre) throw new Error('Escribí el nombre del feriado');
  conLock_(() => {
    const sh = hojaCfg_('Feriados');
    if (filas_(sh, 1).some(r => ymd_(r[0]) === fecha)) throw new Error('Ese día ya está cargado como feriado');
    const n = sh.getLastRow() + 1;
    sh.getRange(n, 1).setNumberFormat('@');
    sh.getRange(n, 1, 1, 4).setValues([[fecha, seguro_(nombre), u.usuario, new Date()]]);
  });
  invalidarConfig_();                      // sin aviso ni notificación: el feriado aparece solo en el calendario de todos
  return config_().feriados;
}
function borrarFeriado_(u, fecha) {
  fecha = exigirFecha_(fecha);
  conLock_(() => {
    const sh = hojaCfg_('Feriados');
    const datos = filas_(sh, 3);
    for (let i = datos.length - 1; i >= 0; i--) {
      if (ymd_(datos[i][0]) !== fecha) continue;
      if (u.rol !== 'admin' && String(datos[i][2]) !== u.usuario) throw new Error('Solo quien lo cargó o el administrador puede borrarlo');
      sh.deleteRow(i + 2);
    }
  });
  invalidarConfig_();
  return config_().feriados;
}

// ---------- administración de la configuración ----------
/** filas = [{ cat, basico }] para el mes "desde". Reemplaza la escala de ese mes. */
function adminGuardarEscala_(yo, desde, filas) {
  desde = exigirMes_(desde);
  if (!Array.isArray(filas) || !filas.length) throw new Error('Cargá al menos una categoría');
  const nuevas = filas.map(f => [desde, validarCategoria_(f.cat), num_(f.basico, 1, 1e10)]);
  conLock_(() => {
    const sh = hojaCfg_('Escala');
    const datos = filas_(sh, 1);
    for (let i = datos.length - 1; i >= 0; i--) if (ym_(datos[i][0]) === desde) sh.deleteRow(i + 2);
    const n = sh.getLastRow() + 1;
    sh.getRange(n, 1, nuevas.length, 1).setNumberFormat('@');
    sh.getRange(n, 1, nuevas.length, 3).setValues(nuevas);
  });
  invalidarConfig_();
  return config_();
}
/** valores = { pazSocial: 123, v8: 456, ... } para el mes "desde". */
function adminGuardarValores_(yo, desde, valores) {
  desde = exigirMes_(desde);
  const claves = Object.keys(valores || {}).filter(k => CLAVES_VALORES[k]);
  if (!claves.length) throw new Error('No hay valores para guardar');
  const nuevas = claves.map(k => [desde, k, num_(valores[k], 0, 1e10)]);
  conLock_(() => {
    const sh = hojaCfg_('Valores');
    const datos = filas_(sh, 2);
    for (let i = datos.length - 1; i >= 0; i--) if (ym_(datos[i][0]) === desde && claves.indexOf(String(datos[i][1])) >= 0) sh.deleteRow(i + 2);
    const n = sh.getLastRow() + 1;
    sh.getRange(n, 1, nuevas.length, 1).setNumberFormat('@');
    sh.getRange(n, 1, nuevas.length, 3).setValues(nuevas);
  });
  invalidarConfig_();
  return config_();
}
/** p = { id?, nombre, mes, pct, remunerativo, pasaAlBasico?, nota, avisar } */
function adminGuardarParitaria_(yo, p) {
  p = p || {};
  const mes = exigirMes_(p.mes), nombre = texto_(p.nombre, 60) || 'Paritaria';
  const pct = num_(p.pct, -100, 300), pasa = p.pasaAlBasico ? exigirMes_(p.pasaAlBasico) : '';
  const nueva = !p.id;
  conLock_(() => {
    const sh = hojaCfg_('Paritarias');
    const ids = filas_(sh, 1).map(r => Number(r[0]));
    const id = Number(p.id) || nuevoId_();
    const fila = [id, seguro_(nombre), mes, pct, p.remunerativo === false ? 'No' : 'Sí', pasa, seguro_(texto_(p.nota, 200)), new Date(), yo.usuario, seguro_(texto_(p.grupo, 60))];
    const i = ids.indexOf(id);
    if (i >= 0) sh.getRange(i + 2, 1, 1, 10).setValues([fila]);
    else { const n = sh.getLastRow() + 1; sh.getRange(n, 3).setNumberFormat('@'); sh.getRange(n, 6).setNumberFormat('@'); sh.getRange(n, 1, 1, 10).setValues([fila]); }
  });
  invalidarConfig_();
  if (nueva && p.avisar !== false) {
    try { agregarAviso_('@todos', yo.usuario, 'Nuevo aumento: ' + nombre, '+' + pct + '% desde ' + mes.split('-').reverse().join('/') + (p.remunerativo === false ? ' (no remunerativo)' : ''), 'paritaria'); } catch (e) { /* no crítico */ }
  }
  return config_();
}
function adminBorrarParitaria_(id) {
  id = Number(id);
  conLock_(() => {
    const sh = hojaCfg_('Paritarias');
    const ids = filas_(sh, 1).map(r => Number(r[0]));
    for (let i = ids.length - 1; i >= 0; i--) if (ids[i] === id) sh.deleteRow(i + 2);
  });
  invalidarConfig_();
  return config_();
}
/** l = { nombre, alojamiento, lat?, lon?, activo } (el nombre es la clave). */
function adminGuardarLugar_(l) {
  l = l || {};
  const nombre = texto_(l.nombre, 60);
  if (!nombre) throw new Error('Escribí el nombre del lugar');
  const fila = [seguro_(nombre), ALOJ.indexOf(l.alojamiento) >= 0 ? l.alojamiento : 'casa', l.lat ? num_(l.lat, -90, 90) : '', l.lon ? num_(l.lon, -180, 180) : '', l.activo === false ? 'No' : 'Sí'];
  conLock_(() => {
    const sh = hojaCfg_('Lugares');
    const nom = filas_(sh, 1).map(r => String(r[0]).trim().toLowerCase());
    const i = nom.indexOf(nombre.toLowerCase());
    if (i >= 0) sh.getRange(i + 2, 1, 1, 5).setValues([fila]); else sh.appendRow(fila);
  });
  invalidarConfig_();
  return config_().lugares;
}
function adminBorrarLugar_(nombre) {
  nombre = texto_(nombre, 60).toLowerCase();
  conLock_(() => {
    const sh = hojaCfg_('Lugares');
    const nom = filas_(sh, 1).map(r => String(r[0]).trim().toLowerCase());
    for (let i = nom.length - 1; i >= 0; i--) if (nom[i] === nombre) sh.deleteRow(i + 2);
  });
  invalidarConfig_();
  return config_().lugares;
}
/** Comparativa entre compañeros (solo administrador): resúmenes mensuales de todos en un rango. */
function adminComparar_(desdeMes, hastaMes) {
  desdeMes = exigirMes_(desdeMes); hastaMes = exigirMes_(hastaMes);
  const nombres = {};
  leerUsuarios_().forEach(x => { nombres[x.usuario] = { nombre: x.nombre, imagen: x.imagen, categoria: x.categoria, activo: x.activo }; });
  const filas = filas_(hojaCfg_('Resumenes'), 12).map(r => ({ usuario: String(r[0]), periodo: ym_(r[1]), categoria: String(r[2] || ''), horas: Number(r[3]) || 0,
    e50: Number(r[4]) || 0, e100: Number(r[5]) || 0, nocturnas: Number(r[6]) || 0, brutoApp: Number(r[7]) || 0, brutoRecibo: Number(r[8]) || 0,
    netoRecibo: Number(r[9]) || 0, diferencia: Number(r[10]) || 0 })).filter(x => x.periodo >= desdeMes && x.periodo <= hastaMes && nombres[x.usuario]);
  return { usuarios: nombres, filas: filas };
}

// ---------- recordatorios diarios (activarAvisosProgramados) ----------
function activarAvisosProgramados() {
  desactivarAvisosProgramados();
  ScriptApp.newTrigger('recordatoriosDiarios').timeBased().everyHours(1).create();
  return 'ok';
}
function desactivarAvisosProgramados() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'recordatoriosDiarios').forEach(t => ScriptApp.deleteTrigger(t));
  return 'ok';
}
/**
 * Cada hora: a quien tenga el recordatorio a esta hora y le toque trabajar hoy según su diagrama, si no cargó el día, le llega
 * "Cargá tus horas de hoy". Además, el día anterior a la subida: "Mañana subís".
 */
/** ¿Hoy (AAAA-MM-DD) es día de cobro según el contador del usuario? Último día hábil, un día o dos días del mes. */
function esDiaDeCobro_(hoy, c) {
  const [y, m, d] = hoy.split('-').map(Number), ult = new Date(y, m, 0).getDate();
  if (c.modo === 'habil') { const f = new Date(y, m - 1, ult); while (f.getDay() === 0 || f.getDay() === 6) f.setDate(f.getDate() - 1); return f.getDate() === d; }
  return Math.min(c.dia, ult) === d || (c.modo === 'dos' && Math.min(c.dia2, ult) === d);
}
function recordatoriosDiarios() {
  const ahora = new Date(), hora = Utilities.formatDate(ahora, TZ_AR, 'HH') + ':00', hoy = ymd_(ahora);
  const manana = ymd_(new Date(ahora.getTime() + 864e5));
  leerUsuarios_().filter(u => u.activo && u.ssId).forEach(u => {
    try {
      SS_ACTUAL_ = SpreadsheetApp.openById(u.ssId);
      const p = perfilLeer_();
      // día de cobro: a la hora del contador de cobro (se puede apagar)
      if (p.avisoCobro !== 'no' && p.cobro && typeof p.cobro === 'object' && String(p.cobro.hora || '09:00').slice(0, 2) + ':00' === hora && esDiaDeCobro_(hoy, p.cobro)) {
        agregarAviso_(u.usuario, '', 'Hoy cobrás', 'Es tu día de cobro. Cuando te llegue el recibo, subilo a la app para controlar que te hayan pagado bien.', 'cobro');
      }
      const rec = p.recordatorio === undefined ? '21:00' : String(p.recordatorio), subida = p.avisoSubida !== 'no';
      if ((rec || '21:00') !== hora || (!rec && !subida)) return;   // el aviso de subida usa la misma hora (21:00 si el recordatorio está apagado)
      const hist = diagramaLeer_();
      if (!hist.length) return;
      const tipoHoy = SSMotor.tipoDelDia(hoy, hist), tipoMan = SSMotor.tipoDelDia(manana, hist);
      if (rec && tipoHoy && tipoHoy.tipo === 'trabajo' && !diasLeer_(hoy, hoy).length) {
        agregarAviso_(u.usuario, '', 'Cargá tus horas de hoy', 'Todavía no registraste el ' + hoy.split('-').reverse().join('/') + '.', 'recordatorio');
      }
      if (subida && tipoHoy && tipoHoy.tipo === 'franco' && tipoMan && tipoMan.tipo === 'trabajo') {
        agregarAviso_(u.usuario, '', 'Mañana subís', 'Empieza tu bloque de ' + (tipoMan.turno === 'noche' ? 'noche' : tipoMan.turno === 'base' ? 'base' : 'día') + '. ¡Buen viaje!', 'recordatorio');
      }
    } catch (e) { console.error('recordatorio ' + u.usuario + ': ' + ((e && e.message) || e)); }
  });
  SS_ACTUAL_ = null;
}
