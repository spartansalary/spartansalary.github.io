/* Simulador mínimo de Google Apps Script para probar Code.gs en Node (planillas en memoria). */
const crypto = require('crypto'), vm = require('vm'), fs = require('fs'), path = require('path');

function crearEntorno() {
  const libros = {};
  let nId = 1;
  class Rango {
    constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr: nr || 1, nc: nc || 1 }); }
    getValues() { const o = []; for (let i = 0; i < this.nr; i++) { const f = []; for (let j = 0; j < this.nc; j++) { const v = (this.sh.d[this.r - 1 + i] || [])[this.c - 1 + j]; f.push(v === undefined ? '' : v); } o.push(f); } return o; }
    getValue() { return this.getValues()[0][0]; }
    setValues(v) { v.forEach((f, i) => f.forEach((x, j) => this.sh.put(this.r + i, this.c + j, x))); return this; }
    setValue(x) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.sh.put(this.r + i, this.c + j, x); return this; }
    setNumberFormat() { return this; } setFontWeight() { return this; }
  }
  class Hoja {
    constructor(nombre) { this.nombre = nombre; this.d = []; this.oculta = false; }
    put(r, c, x) { if (typeof x === 'string' && x.startsWith("'")) x = x.slice(1); while (this.d.length < r) this.d.push([]); this.d[r - 1][c - 1] = x; }
    getName() { return this.nombre; } setName(n) { this.nombre = n; return this; }
    getRange(r, c, nr, nc) { return new Rango(this, r, c, nr, nc); }
    getLastRow() { let n = this.d.length; while (n > 0 && !(this.d[n - 1] || []).some(x => x !== undefined && x !== '')) n--; return n; }
    getLastColumn() { return this.d.reduce((m, f) => Math.max(m, f.length), 0); }
    appendRow(f) { const r = this.getLastRow() + 1; f.forEach((x, j) => this.put(r, j + 1, x)); }
    deleteRow(r) { this.d.splice(r - 1, 1); } deleteRows(r, n) { this.d.splice(r - 1, n); }
    hideSheet() { this.oculta = true; } showSheet() { this.oculta = false; } isSheetHidden() { return this.oculta; } setFrozenRows() {}
  }
  class Libro {
    constructor(nombre) { this.id = 'ss' + (nId++); this.nombre = nombre; this.hojas = [new Hoja('Hoja 1')]; this.editores = []; libros[this.id] = this; }
    getId() { return this.id; } getSheets() { return this.hojas; }
    getSheetByName(n) { return this.hojas.find(h => h.nombre === n) || null; }
    insertSheet(n) { const h = new Hoja(n); this.hojas.push(h); return h; }
    setSpreadsheetTimeZone() {} getSpreadsheetTimeZone() { return 'America/Argentina/Buenos_Aires'; }
    addEditor(e) { this.editores.push(e); } removeEditor(e) { this.editores = this.editores.filter(x => x !== e); }
  }
  const maestra = new Libro('Maestra');
  const cache = {}, props = {};
  const b = x => Buffer.isBuffer(x) ? x : Array.isArray(x) ? Buffer.from(x.map(v => v & 255)) : Buffer.from(String(x));
  const pad = n => String(n).padStart(2, '0');
  const correos = [];
  const ctx = {
    DriveApp: (() => { const cs = {}, hacer = n => { const id = 'car' + Object.keys(cs).length, c = cs[id] = { nombre: n, archivos: [], getId: () => id, getUrl: () => 'https://drive.google.com/drive/folders/' + id, isTrashed: () => false, createFile: bl => { c.archivos.push(bl); return { getUrl: () => 'https://drive.google.com/file/d/f' + c.archivos.length + '/view' }; } }; return c; }; return { cs, createFolder: hacer, getFolderById: id => { if (!cs[id]) throw new Error('no'); return cs[id]; } }; })(),
    MailApp: { sendEmail: m => { if (ctx.sinCorreo) throw new Error('cuota'); correos.push(m); } }, correos,
    console, JSON, Math, Date, Number, String, Array, Object, Set, Map, RegExp, Error, isFinite, parseInt, parseFloat, Buffer,
    SpreadsheetApp: { getActiveSpreadsheet: () => maestra, create: n => new Libro(n), openById: id => { if (!libros[id]) throw new Error('no'); return libros[id]; }, getUi: () => ({}) },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = String(v); }, remove: k => { delete cache[k]; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock() { return true; }, releaseLock() {} }) },
    Session: { getActiveUser: () => ({ getEmail: () => '' }), getEffectiveUser: () => ({ getEmail: () => '' }), getScriptTimeZone: () => 'America/Argentina/Buenos_Aires' },
    Utilities: {
      getUuid: () => crypto.randomUUID(), sleep() {},
      newBlob: (x, tipo, nombre) => ({ tipo, nombre, getBytes: () => [...b(x)], getDataAsString: () => b(x).toString() }),
      computeHmacSha256Signature: (v, k) => [...crypto.createHmac('sha256', b(k)).update(b(v)).digest()],
      computeDigest: (alg, v) => [...crypto.createHash('md5').update(b(v)).digest()],
      DigestAlgorithm: { MD5: 'md5' },
      base64Decode: s => [...Buffer.from(String(s), 'base64')],
      base64Encode: x => b(x).toString('base64'),
      base64EncodeWebSafe: x => b(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64DecodeWebSafe: s => [...Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64')],
      formatDate: (d, tz, f) => { const x = new Date(d.getTime() - 3 * 3600e3); return f.replace('yyyy', x.getUTCFullYear()).replace('yy', String(x.getUTCFullYear()).slice(2)).replace('MM', pad(x.getUTCMonth() + 1)).replace('dd', pad(x.getUTCDate())).replace('HH', pad(x.getUTCHours())).replace('mm', pad(x.getUTCMinutes())); }
    },
    ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; }, getContent() { return this.t; } }), MimeType: { JSON: 'json' } },
    UrlFetchApp: { fetch: () => ({ getContentText: () => '{}', getResponseCode: () => 500 }) },
    Maps: { newGeocoder: () => ({ setLanguage() { return this; }, reverseGeocode: () => ({ results: [{ address_components: [{ long_name: 'Añelo', types: ['locality'] }, { long_name: 'Neuquén', types: ['administrative_area_level_1'] }] }] }) }) },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased() { return this; }, everyHours() { return this; }, create() {} }), deleteTrigger() {} }
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const raiz = path.join(__dirname, '..');
  vm.runInContext(fs.readFileSync(path.join(raiz, 'motor.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(raiz, 'apps-script/Code.gs'), 'utf8') + '\n;globalThis.__ = { establecerUsuario_, leerUsuarios_, hojaUbi_, hojaCfg_, invalidarConfig_ };', ctx);
  // llamada como la hace la app: POST {fn, args}
  ctx.llamar = (fn, ...args) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ fn, args }) } }).getContent());
  ctx.libros = libros; ctx.maestra = maestra; ctx.cache = cache;
  return ctx;
}
module.exports = { crearEntorno };
