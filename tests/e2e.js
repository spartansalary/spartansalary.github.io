/* Prueba de punta a punta en Chrome (Playwright): ingreso, registro, aprobación, carga de días y todas las pantallas. */
const { chromium } = require('playwright');
const { iniciar } = require('./dev-server');
const SHOTS = process.env.SHOTS || '/tmp/shots';
(async () => {
  const { srv, G } = await iniciar(8099, G => {
    G.__.establecerUsuario_('admin', 'claveSegura1', 'admin');
  });
  const errores = [];
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const nuevo = async (vp) => {
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 844 }, deviceScaleFactor: vp ? 1 : Number(process.env.DPR || 1), permissions: ['geolocation', 'notifications'], geolocation: { latitude: -38.35, longitude: -68.79 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' });
    const p = await ctx.newPage();
    p.on('pageerror', e => errores.push('pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/fonts|favicon|net::ERR/.test(m.text())) errores.push('console: ' + m.text()); });
    p.on('dialog', d => { errores.push('dialog: ' + d.message()); d.dismiss(); });
    return p;
  };
  const paso = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { errores.push(n + ': ' + e.message.split('\n')[0]); console.log('FALLA', n, e.message.slice(0, 900)); } };
  const foto = (p, n) => p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
  const B = 'http://localhost:8099/';

  // ---------- administrador ----------
  const a = await nuevo();
  await paso('ingreso admin', async () => {
    await a.goto(B); await a.waitForSelector('#fIng'); await foto(a, '01-ingreso');
    await a.fill('[name=usuario]', 'admin'); await a.fill('[name=clave]', 'mala-clave'); await a.click('button[type=submit]');
    await a.waitForFunction(() => document.querySelector('#eIng').textContent.length > 0); 
    await a.fill('[name=clave]', 'claveSegura1'); await a.click('button[type=submit]');
    await a.waitForSelector('#pSi'); await foto(a, '02-permisos'); await a.click('#pSi');
    await a.waitForSelector('.mesbar'); await a.waitForSelector('#ini .grilla'); await foto(a, '03-inicio-admin');
  });
  await paso('admin carga escala y valores', async () => {
    await a.goto(B + '#admin-config'); await a.waitForSelector('[data-escala]');
    const cats = { IV: 3500000, V: 3700000, VI: 3900000, VII: 4100000, VIII: 4300000, IX: 4500000, X: 4700000, XI: 4900000, XII: 5100000 };
    await a.evaluate(() => { SS.estado.mesCfg = '2026-01'; }); await a.goto(B + '#inicio'); await a.goto(B + '#admin-config'); await a.waitForSelector('[data-escala]');
    for (const [c, v] of Object.entries(cats)) await a.fill(`[data-cat="${c}"]`, String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
    await a.click('[data-escala]'); await a.waitForSelector('.toast');
    await a.fill('[data-val=pazSocial]', '300.000'); await a.fill('[data-val=adicionalCampo]', '250.000'); await a.fill('[data-val=presentismo]', '0,06');
    await a.fill('[data-val=v8]', '9500'); await a.fill('[data-val=v10]', '9500'); await a.fill('[data-val=desayuno]', '4000'); await a.fill('[data-val=merienda]', '4000'); await a.fill('[data-val=v22]', '9500');
    await a.click('[data-valores]'); await a.waitForTimeout(400);
    const cfg = await a.evaluate(() => SS.D().config);
    if (cfg.escala.length !== 9 || cfg.escala[0].basico !== 3500000) throw new Error('escala mal guardada ' + JSON.stringify(cfg.escala[0]));
    if (!cfg.valores.some(v => v.clave === 'presentismo' && v.valor === 0.06)) throw new Error('presentismo mal guardado');
    await a.click('[data-npar]'); await a.fill('.hoja [name=n]', 'Tramo julio'); await a.fill('.hoja [name=m]', '2026-07'); await a.fill('.hoja [name=p]', '6'); await a.click('.hoja [data-ok]');
    await a.waitForTimeout(400); await foto(a, '04-admin-config');
    await a.click('[data-nlug]'); await a.fill('.hoja [name=n]', 'Añelo'); await a.selectOption('.hoja [name=a]', 'hotel'); await a.click('.hoja [data-ok]'); await a.waitForTimeout(300);
  });

  // ---------- registro de un usuario nuevo ----------
  const u = await nuevo();
  await paso('importar valores por enlace', async () => {
    const cod = Buffer.from(JSON.stringify({ '2026-03': { v8: 1111.5, v10: 2222 }, '2026-06': { v8: 3333, desayuno: 444 } })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await a.goto(B + '#inicio'); await a.goto(B + '#admin-config?importar=' + cod); await a.waitForSelector('.hoja [data-ok]'); await foto(a, '05b-importar');
    await a.click('.hoja [data-ok]'); await a.waitForFunction(() => location.hash === '#admin-config' && !document.querySelector('.hoja'));
    const s = await a.evaluate(() => SSMotor.sueldoDe('2026-07', 'VI', SS.D().config, {}).viandas);
    if (s.v8 !== 3333 || s.v10 !== 2222 || s.desayuno !== 444) throw new Error('valores importados: ' + JSON.stringify(s));
  });
  await paso('importar escala por enlace (sin borrar las otras categorías)', async () => {
    const antes = await a.evaluate(() => SS.D().config.escala.filter(x => x.desde === '2026-01').length);
    const cod = Buffer.from(JSON.stringify({ '2026-01': { escala_XII: 5150000 }, '2026-05': { escala_XII: 5500000 } })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await a.goto(B + '#inicio'); await a.goto(B + '#admin-config?importar=' + cod); await a.waitForSelector('.hoja [data-ok]'); await foto(a, '05c-importar-escala');
    await a.click('.hoja [data-ok]'); await a.waitForFunction(() => location.hash === '#admin-config' && !document.querySelector('.hoja'));
    const r = await a.evaluate(() => ({ ene: SS.D().config.escala.filter(x => x.desde === '2026-01'), xii: SSMotor.sueldoDe('2026-06', 'XII', SS.D().config, {}).basico, vi: SSMotor.sueldoDe('2026-01', 'VI', SS.D().config, {}).basico }));
    if (r.ene.length !== antes || r.ene.find(x => x.cat === 'XII').basico !== 5150000 || r.vi !== 3900000) throw new Error('escala importada: ' + JSON.stringify(r));
    if (!(r.xii >= 5500000)) throw new Error('escala mayo: ' + r.xii);
  });
  // recibo inventado: se cambia solo el lector de PDF, el resto es lo que hace la app
  const subirRecibo = async (p, sel, cat, dequien, ingreso) => {
    const basico = await a.evaluate(c => SSMotor.sueldoDe('2026-11', c, SS.D().config, {}).basico, dequien);
    await p.evaluate(([cat, basico, ing]) => { SS.reciboLineas = async () => ['CUIT: 30-00000000-0', 'Razon Social Domicilio', (window._emp || 'TENARIS EJEMPLO SA') + ' CALLE FALSA 123', 'CUIL Fecha de Ingreso Fecha de Antigüedad', '20-00000000-0 ' + ing, 'Periodo de Pago Categoria', 'NOVIEMBRE 2026 ' + cat + ' TS 26/11/2026', '0001 SUELDO BASICO 30,00 ' + basico.toLocaleString('es-AR', { minimumFractionDigits: 2 })]; }, [cat, basico, ingreso || '']);
    await p.setInputFiles(sel, { name: 'recibo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 inventado') });
  };
  await paso('registro', async () => {
    await u.goto(B); await u.waitForSelector('#aReg'); await u.click('#aReg');
    await u.fill('[name=nombre]', 'Juan'); await u.fill('[name=apellido]', 'Ejemplo'); await u.fill('[name=usuario]', 'juan'); await u.fill('[name=email]', 'juan@gmail.com');
    await u.fill('[name=clave]', 'claveJuan123'); await u.fill('[name=clave2]', 'claveJuan123');
    await u.click('button[type=submit]'); await u.waitForFunction(() => /empresa/.test(document.querySelector('#eReg').textContent));
    // el recibo completa empresa y categoría (la categoría queda fija)
    await u.setInputFiles('[name=recibo]', { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from('x') }); await u.waitForFunction(() => /no una foto/.test(document.querySelector('.lg-pdf').textContent));
    // solo se eligen las empresas de la lista: un recibo de otra se rechaza y no queda nada marcado
    if ((await u.$$eval('#fReg [data-emp]', x => x.map(b => b.dataset.emp).join())) !== 'Calfrac,Tenaris') throw new Error('empresas');
    await u.evaluate(() => { window._emp = 'EJEMPLO SERVICIOS SA'; }); await subirRecibo(u, '[name=recibo]', 'VI', 'VI'); await u.waitForFunction(() => /es de EJEMPLO SERVICIOS SA/.test(document.querySelector('.lg-pdf').textContent) && !document.querySelector('.lg-pdf.listo') && !document.querySelector('#fReg').empresa.value);
    await u.click('[data-emp=Calfrac]'); if (await u.$eval('#fReg', f => f.empresa.value) !== 'Calfrac') throw new Error('no eligió la empresa');
    await u.evaluate(() => { window._emp = ''; }); await subirRecibo(u, '[name=recibo]', 'VI', 'VI'); await u.waitForSelector('.lg-pdf.listo');
    const leido = await u.evaluate(() => { const f = document.querySelector('#fReg'); return [f.empresa.value, f.categoria.value, f.categoria.disabled].join('|'); });
    if (leido !== 'Tenaris|VI|true') throw new Error('recibo en el registro: ' + leido);
    await u.click('button[type=submit]'); await u.waitForFunction(() => /imagen/.test(document.querySelector('#eReg').textContent));
    await u.click('.lg-av-tg'); await u.click('[data-av=av3]'); await foto(u, '05-registro'); await u.click('button[type=submit]');
    await u.waitForSelector('#bVolver'); await u.click('#bVolver');
    // la barra del celular queda negra en el ingreso aunque el tema sea el de día
    const bar = await u.evaluate(() => { const t = SS.pref.tema, c = () => document.querySelector('meta[name=theme-color]').content; SS.pref.tema = 'dia'; SS.aplicarTema(); const x = c(); SS.pref.tema = t; SS.aplicarTema(); return x; }); if (bar !== '#000000') throw new Error('barra de arriba: ' + bar);
    await u.fill('[name=usuario]', 'juan'); await u.fill('[name=clave]', 'claveJuan123'); await u.click('button[type=submit]');
    await u.waitForFunction(() => /pendiente/.test(document.querySelector('#eIng').textContent));
  });
  await paso('admin aprueba', async () => {
    // con el servidor lento los botones responden igual y una respuesta que llega tarde no pisa lo que se está mirando
    await a.goto(B + '#inicio'); await a.waitForSelector('#ini .grilla');
    await a.evaluate(() => { const f = SS.api; window._api = f; SS.api = (n, ...x) => /^(avisos|adminListar|avisosEnviados)$/.test(n) ? new Promise(r => setTimeout(r, n === 'adminListar' ? 1500 : 900)).then(() => f(n, ...x)) : f(n, ...x); });
    await a.click('.cab a[href="#avisos"]'); await a.waitForSelector('#ntDer .cargando'); await a.click('[data-panel=enviar]', { timeout: 700 }); await a.click('[data-panel=recibidas]', { timeout: 700 });
    if (await a.$eval('[data-panel].on', x => x.dataset.panel) !== 'recibidas') throw new Error('Recibidas no respondió');
    await a.waitForSelector('#ntDer a[href="#admin-usuarios"]'); await a.waitForTimeout(1000); if (await a.$('[name=para]')) throw new Error('una respuesta tardía pisó Recibidas');
    if (await a.$eval('#ntDer', x => x.getBoundingClientRect().top) > 400) throw new Error('las recibidas quedan fuera de la vista en el celular'); await a.evaluate(() => { SS.api = window._api; });
    // la campanita trae las recibidas aunque estuvieras en otra pestaña de la misma pantalla
    await a.click('[data-panel=enviar]'); await a.waitForSelector('[name=para]'); await a.click('[data-env]'); await a.waitForFunction(() => /título/.test((document.querySelector('.toast') || {}).textContent)); await a.click('.cab a[href="#avisos"]'); await a.waitForSelector('#ntDer a[href="#admin-usuarios"]'); await foto(a, '06-avisos-admin');
    // con un recibo adjunto se aprueba revisándolo: ahí se ve si el básico coincide y se elige la categoría
    await a.click('#ntDer a[href="#admin-usuarios"]'); await a.click('[data-ua=revisar]'); await a.waitForSelector('.hb-res'); await a.waitForTimeout(300); await foto(a, '06b-revisar-recibo');
    const rev = await a.evaluate(() => ({ t: document.querySelector('.hoja').textContent, c: document.querySelector('[name=cat]').value })); if (rev.c !== 'VI' || !/Coincide con la categoría VI/.test(rev.t)) throw new Error('revisión: ' + JSON.stringify(rev));
    await a.click('.hoja [data-ok]'); await a.waitForFunction(() => !document.querySelector('.hoja') && !document.querySelector('[data-ua=revisar]'));
    await a.goto(B + '#avisos'); await a.click('[data-filtro=leidas]'); await a.waitForFunction(() => /aprobado/.test((document.querySelector('#ntDer') || {}).textContent) && !document.querySelector('[data-reg]'));
    // eliminar todas, ver Eliminadas y restaurar
    await a.click('[data-borrar-todas]'); await a.click('[data-r="1"]'); await a.waitForFunction(() => !document.querySelector('#ntDer .nt-av') && document.querySelector('[data-filtro=papelera]'));
    await a.click('[data-filtro=papelera]'); await a.click('[data-restaurar]'); await a.waitForFunction(() => /No hay notificaciones/.test(document.querySelector('#ntDer').textContent) || document.querySelector('.toast')); await a.click('[data-filtro=leidas]'); await a.waitForSelector('.nt-av');
    // si falla la conexión se puede reintentar
    await a.evaluate(() => { SS.api = (n, ...x) => n === 'avisos' ? Promise.reject(new Error('Sin conexión')) : window._api(n, ...x); SS.ir(); }); await a.waitForSelector('[data-reintentar]'); await a.evaluate(() => { SS.api = window._api; }); await a.click('[data-reintentar]'); await a.waitForSelector('.nt-av');
    // el toque en la notificación del celular lleva a Usuarios
    await a.goto(B + '#usuarios'); await a.waitForSelector('[data-crear]');
    await a.goto(B + '#admin-usuarios'); await a.waitForSelector('[data-crear]'); await foto(a, '07-admin-usuarios');
  });

  // ---------- el usuario usa la app ----------
  await paso('usuario entra', async () => {
    await u.fill('[name=clave]', 'claveJuan123'); await u.click('button[type=submit]');
    await u.waitForSelector('#pSi'); await u.click('#pSi'); await u.waitForSelector('#ini .grilla');
  });
  await paso('usuario nuevo sin recibo: elige cómo empezar y pide su tabla', async () => {
    const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['geolocation', 'notifications', 'camera'] }), w = await cx.newPage(); w.on('pageerror', e => errores.push('nuevo: ' + e.message));
    await w.goto(B); await w.waitForSelector('#aReg');
    await w.evaluate(() => SS.llamar('registrar', ['ana', 'claveAna1234', 'ana@gmail.com', true, 'Ana Ejemplo', 'av4', 'IX', 'Tenaris']));
    await a.evaluate(() => SS.api('adminResolverRegistro', 'ana', true)); await a.evaluate(() => SS.api('miEmpresa', 'Calfrac').then(r => { SS.sesion.empresa = r.empresa; }));
    await w.fill('[name=usuario]', 'ana'); await w.fill('[name=clave]', 'claveAna1234'); await w.click('button[type=submit]');
    await w.waitForSelector('#pSi, .hb-ops'); if (await w.$('#pSi')) await w.click('#pSi'); await w.waitForSelector('.hb-ops'); await w.waitForTimeout(400); await foto(w, '07b-como-empezar');
    await w.click('[data-ir=admin]'); await w.waitForSelector('.hb-pdf'); if (!await w.$eval('[data-ok]', x => x.disabled)) throw new Error('se puede enviar sin recibo');
    // la empresa ya está cargada: no se cambia acá y un recibo de la otra no se acepta
    if (await w.$eval('.hoja .emp-ops', x => x.querySelector('input').value + x.querySelectorAll('button:disabled').length) !== 'Tenaris1') throw new Error('empresa fija en el pedido');
    await w.evaluate(() => { window._emp = 'CALFRAC EJEMPLO SA'; }); await subirRecibo(w, '.hoja [data-pdf]', 'IX', 'VI'); await w.waitForFunction(() => /es de Calfrac y tu cuenta es de Tenaris/.test(document.querySelector('.hoja .err').textContent)); if (!await w.$eval('.hoja [data-ok]', x => x.disabled)) throw new Error('aceptó el recibo de otra empresa'); await w.evaluate(() => { window._emp = ''; });
    // el recibo dice IX pero el básico es de la VI
    await subirRecibo(w, '.hoja [data-pdf]', 'IX', 'VI', '17/02/2021 17/02/2021'); await w.waitForSelector('.hb-pdf.listo'); await w.waitForTimeout(300); await foto(w, '07c-pedir-tabla');
    if (!/17\/02\/2021/.test(await w.$eval('.hb-leido', x => x.textContent))) throw new Error('no leyó la fecha de ingreso');
    await w.click('.hoja [data-ok]'); await w.waitForFunction(() => !document.querySelector('.hoja'));
    await a.goto(B + '#perfil'); await a.waitForSelector('[data-empresa]');   // el administrador sí la cambia
    await w.goto(B + '#perfil'); await w.waitForSelector('b.pf-emp'); const md = await w.evaluate(() => [document.querySelector('.cab-t.solo-cel small').textContent, getComputedStyle(document.querySelector('.cab-t.solo-cel')).textAlign, document.querySelector('.pf-logo').getAttribute('src'), document.querySelector('.pf-emp').innerHTML].join('|')); if (!/^Categoría IX · Servicios especiales\|center\|img\/emp-tenaris\.webp\|Tenaris$/.test(md)) throw new Error('Mis datos: ' + md); if (await w.$('[data-empresa]')) throw new Error('el usuario puede cambiar la empresa');
    await w.waitForFunction(() => /revisando/.test((document.querySelector('.hb-est') || {}).textContent)); await (await w.$('.mb-card')).scrollIntoViewIfNeeded(); await w.waitForTimeout(1700); await foto(w, '07d-perfil-pedir');
    await w.goto(B + '#bonos'); await w.waitForSelector('.bn-ini [data-pedir]'); await w.waitForTimeout(1700); await foto(w, '07e-bonos-pedir');
    await w.setViewportSize({ width: 1400, height: 900 }); await w.waitForTimeout(200); const an = await w.$$eval('.bn-ini > .c', x => x.map(c => { const r = c.getBoundingClientRect(); return [r.width / c.parentNode.parentNode.getBoundingClientRect().width, r.top]; }));
    if (an.length !== 2 || an.some(x => x[0] < .45 || x[0] > .51) || an[1][1] <= an[0][1]) throw new Error('tarjetas de bonos: ' + JSON.stringify(an)); await foto(w, '07f-bonos-pedir-compu');
    await a.goto(B + '#inicio'); await a.goto(B + '#admin-usuarios'); await a.click('[data-ua=revisar]'); await a.waitForSelector('.hb-res.ro'); await a.waitForTimeout(300); await foto(a, '07g-revisar-otra');
    const r = await a.evaluate(() => [document.querySelector('.hoja [name=cat]').value, /Es el básico de la categoría VI, no de la IX/.test(document.querySelector('.hoja').textContent)].join()); if (r !== 'VI,true') throw new Error('categoría sugerida: ' + r); if (await a.$$eval('.us-emp img', x => x.map(i => i.naturalWidth > 0 && i.getAttribute('src')).sort().join()) !== 'img/emp-calfrac-s.webp,img/emp-tenaris-s.webp,img/emp-tenaris-s.webp') throw new Error('logos en Usuarios');
    await a.click('.hoja [data-no]'); await a.fill('[name=nota]', 'Mandá el último recibo'); await a.click('.hoja-velo:last-child [data-ok]'); await a.waitForFunction(() => !document.querySelector('.hoja'));
    await w.goto(B + '#perfil'); await w.waitForFunction(() => /Mandá el último recibo/.test((document.querySelector('.hb-est') || {}).textContent)); await w.reload(); await w.waitForSelector('.mb-card'); await w.waitForTimeout(500); if (await w.$('.hb-ops')) throw new Error('vuelve a preguntar cómo empezar');
    await cx.close(); await a.evaluate(() => SS.api('adminEstado', 'ana', false));
  });
  await paso('diagrama', async () => {
    await u.goto(B + '#diagrama'); await u.waitForSelector('[data-guardar]');
    await u.fill('[name=desde]', '2026-12-01'); await u.dispatchEvent('[name=desde]', 'change'); await u.click('[data-guardar]'); await u.waitForTimeout(500);
    await foto(u, '08-diagrama');
    const n = await u.evaluate(() => SS.D().diagrama.length); if (n !== 1) throw new Error('diagrama no guardado');
    const antes = await u.evaluate(() => JSON.stringify(SS.tipoDia('2026-12-20')));
    await u.fill('[name=atras]', '2026-01-01'); await u.dispatchEvent('[name=atras]', 'change'); await u.click('[data-atras]');
    await u.waitForSelector('.hoja [data-r="1"]'); await foto(u, '08b-diagrama-atras'); await u.click('.hoja [data-r="1"]');
    await u.waitForFunction(() => SS.D().diagrama.length === 2);
    const r = await u.evaluate(() => ({ prim: SS.D().diagrama[0].desde, ene: SS.tipoDia('2026-01-01'), dic: JSON.stringify(SS.tipoDia('2026-12-20')) }));
    if (!(r.prim <= '2026-01-01') || !r.ene || r.dic !== antes) throw new Error('repetir hacia atrás: ' + JSON.stringify(r));
  });
  await paso('cargar días', async () => {
    for (const f of ['2026-12-01', '2026-12-02', '2026-12-03']) {
      await u.goto(B + '#cargar?f=' + f); await u.waitForSelector('[data-guardar]');
      if (f === '2026-12-01') await foto(u, '09-cargar-subida');
      await u.click('[data-guardar]'); await u.waitForFunction(() => location.hash === '#calendario');
    }
    // un día de noche que cruza la medianoche
    await u.goto(B + '#cargar?f=2026-12-04'); await u.waitForSelector('[data-preset=noche]'); await u.click('[data-preset=noche]');
    await u.click('[data-aloj=trailer]'); await u.fill('[name=lugar]', 'Tango 001'); await foto(u, '10-cargar-noche'); await u.click('[data-guardar]'); await u.waitForFunction(() => location.hash === '#calendario');
    await u.evaluate(() => { SS.estado.mes = '2026-12'; }); await u.goto(B + '#inicio'); await u.goto(B + '#calendario'); await u.waitForSelector('.cal');
    await foto(u, '11-calendario');
    const c = SS_calc = await u.evaluate(() => { const r = SS.calcularMes('2026-12'); return { dias: r.dias.length, bruto: r.liquidacion.bruto, h: r.liquidacion.horas }; });
    console.log('   mes calculado', JSON.stringify(c));
    if (c.dias !== 5) throw new Error('esperaba 5 días con horas (la noche cruza al 5), hay ' + c.dias);
    await u.click('[data-f="2026-12-02"]'); await u.waitForSelector('.dia-cab'); await foto(u, '12-detalle-dia');
    const sub = await u.evaluate(() => SSMotor.claseEfectiva('2026-12-01', 'subida', SS.D().diagrama, []));
    if (sub !== 'normal') throw new Error('subida en día de trabajo debería ser normal: ' + sub);
    await u.click('[data-vista=mes]'); await u.waitForSelector('[data-nuevo-fer]');
  });
  await paso('feriado', async () => {
    await u.click('[data-nuevo-fer]'); await u.fill('.hoja [name=f]', '2026-12-08'); await u.fill('.hoja [name=n]', 'Inmaculada Concepción'); await u.click('.hoja [data-ok]'); await u.waitForTimeout(500);
    const n = await u.evaluate(() => SS.D().config.feriados.length); if (n !== 1) throw new Error('feriado no guardado');
  });
  await paso('inicio usuario', async () => { await u.goto(B + '#inicio'); await u.waitForSelector('#ini .grilla'); await u.waitForTimeout(1100); await foto(u, '13-inicio'); });
  await paso('menú lateral', async () => { await u.click('[data-cajon]'); await u.waitForTimeout(300); await foto(u, '14-menu'); const mp = await u.$eval('.cajon-pie', x => [x.querySelector('.salir').getBoundingClientRect().bottom <= x.querySelector('.lado-yo').getBoundingClientRect().top, !!x.querySelector('.lado-yo a[href="#ajustes"]')].join()); const nt = await u.$eval('.dl-n', x => getComputedStyle(x).display + getComputedStyle(x).color + getComputedStyle(document.querySelector('.dl-b')).color).catch(() => ''); if (nt) { const [, r, g] = nt.match(/rgb\((\d+), (\d+)/); if (!/^inline/.test(nt) || Number(g) <= Number(r)) throw new Error('el neto no está en verde y en su renglón: ' + nt); } else throw new Error('sin detalle de la liquidación');
    if (mp !== 'true,true') throw new Error('pie del menú: ' + mp); await u.mouse.click(375, 420); await u.waitForTimeout(300); });
  await paso('contador', async () => { await u.click('[data-ir=contador]'); await u.waitForSelector('.hoja'); await foto(u, '15-contador'); await u.click('.hoja button[data-cerrar]'); });
  await paso('selector de mes', async () => { await u.click('[data-mespick]'); await u.waitForSelector('.mespick'); await foto(u, '16-mespick'); await u.click('.mespick [data-m="2026-11"]'); await u.waitForTimeout(300); });
  await paso('francos', async () => {
    await u.goto(B + '#francos?nuevo=1&f=2026-12-16'); await u.waitForSelector('.hoja [data-arr]'); await u.click('.hoja [data-arr=franco_compensatorio]'); await u.click('.hoja [data-ok]'); await u.waitForFunction(() => !document.querySelector('.hoja')); await u.waitForSelector('.frx-f.pend');
    await foto(u, '17-francos');
  });
  await paso('franco: eliminar con alerta y revertir', async () => {
    await u.goto(B + '#francos'); await u.waitForSelector('[data-eliminar]');
    const antes = await u.$$eval('.frx-f:not(.borr)', x => x.length);
    await u.click('[data-eliminar]'); await u.waitForSelector('[data-r="1"]'); await u.click('[data-r="1"]');
    await u.waitForSelector('[data-revertir]', { timeout: 8000 }); await foto(u, '17b-francos-eliminados');
    if (await u.$$eval('.frx-f:not(.borr)', x => x.length) !== antes - 1) throw new Error('no se eliminó');
    await u.click('[data-revertir]'); await u.waitForTimeout(900);
    if (await u.$$eval('.frx-f:not(.borr)', x => x.length) !== antes) throw new Error('no se revirtió');
    if (await u.$('[data-revertir]')) throw new Error('quedó en eliminados');
  });
  await paso('recibo manual y deuda', async () => {
    await u.goto(B + '#recibo?m=2026-12'); await u.waitForSelector('[data-manual]'); await foto(u, '18-recibo');
    // en el celular se abre a pantalla completa y "atrás" la cierra sin salir del recibo
    await u.click('[data-manual]'); await u.waitForSelector('.plena .hoja [data-ok]'); await u.waitForTimeout(300); await foto(u, '18b-recibo-revisar');
    const pl = await u.$eval('.plena .hoja', x => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width === innerWidth, r.height === innerHeight].join(); }); if (pl !== '0,0,true,true') throw new Error('no es pantalla completa: ' + pl);
    await u.goBack(); await u.waitForFunction(() => !document.querySelector('.hoja') && /^#recibo/.test(location.hash)); await u.click('[data-manual]'); await u.waitForSelector('.hoja [data-ok]');
    await u.fill('.hoja [data-h=e50]', '5'); await u.fill('.hoja [data-m=bruto]', '5.000.000,00'); await u.fill('.hoja [data-m=neto]', '4.100.000');
    await u.click('.hoja [data-ok]'); await u.waitForSelector('[data-adeudar]'); await foto(u, '19-recibo-comparado');
    await u.click('[data-adeudar]'); await u.waitForFunction(() => location.hash === '#deuda'); await u.waitForSelector('.deu-lista'); await foto(u, '20-deuda');
  });
  for (const [n, h] of [['21-estadisticas', 'estadisticas'], ['22-comparativas', 'comparativas'], ['23-aumentos', 'aumentos'], ['24-vacaciones', 'vacaciones'], ['25-perfil', 'perfil'], ['26-ajustes', 'ajustes'], ['27-avisos', 'avisos']]) {
    await paso(h, async () => { await u.goto(B + '#' + h); await u.waitForTimeout(900); await foto(u, n); });
  }
  await paso('tema día', async () => { await u.goto(B + '#ajustes'); await u.click('[data-tema-op=dia]'); await u.goto(B + '#inicio'); await u.waitForSelector('#ini .grilla'); await foto(u, '28-inicio-dia'); await u.goto(B + '#ajustes'); await u.click('[data-tema-op=noche]'); });
  await paso('perfil guardar', async () => { await u.goto(B + '#perfil'); await u.click('[data-fp=ingreso]'); await u.click('.fpick [data-a="2019"]'); await u.click('.fpick [data-m="2019-03"]'); await u.waitForTimeout(150); await foto(u, '20b-elegir-fecha'); await u.click('.fpick [data-d="2019-03-01"]'); await u.click('[data-guardar]'); await u.waitForTimeout(600); const c = await u.evaluate(() => SS.sesion.ingreso); if (c !== '2019-03-01') throw new Error('ingreso no guardado: ' + c); });

  // ---------- admin: comparar y web ----------
  const w = await nuevo({ width: 1440, height: 1000 });
  await paso('web escritorio', async () => {
    await w.goto(B); await w.fill('[name=usuario]', 'juan'); await w.fill('[name=clave]', 'claveJuan123'); await w.click('button[type=submit]');
    await w.waitForSelector('#pSi'); await w.click('#pSi'); await w.waitForSelector('#ini .grilla'); await w.waitForTimeout(1100); await foto(w, '30-web-inicio'); await w.evaluate(() => document.querySelector('#ini details').open = true); await foto(w, '30b-web-inicio-detalle');
    await w.evaluate(() => { SS.estado.mes = '2026-12'; SS.estado.diaSel = '2026-12-04'; }); await w.goto(B + '#calendario'); await w.waitForSelector('.dia-cab'); await w.waitForTimeout(300); await foto(w, '37-web-calendario-dia');
    await w.click('[data-feriado="2026-12-04"]'); await w.waitForTimeout(300); if (await w.$('.hoja')) { await foto(w, '37b-web-feriado'); await w.click('.hoja [data-cerrar]'); }
    await w.click('[data-vista=mes]'); await w.waitForTimeout(200); await foto(w, '38-web-calendario-mes');
    await w.goto(B + '#cargar?f=2026-12-04'); await w.waitForSelector('[data-guardar]'); await foto(w, '39-web-cargar');
    await w.click('[data-clase=normal]'); await w.waitForTimeout(150);
    const b = await w.evaluate(() => ({ l: document.querySelector('[name=lugar]').value, n: document.querySelectorAll('.tramo2').length, on: document.querySelector('.seg2.on').dataset.aloj }));
    if (b.l !== 'Base' || b.n !== 2 || b.on !== 'casa') throw new Error('Base no cargó sus valores: ' + JSON.stringify(b));
    await foto(w, '39b-web-base');
    await w.click('[data-clase=pozo]'); await w.waitForTimeout(150);
    const pz = await w.$$eval('.tramo2 .hora-btn', x => x.map(y => y.textContent.trim()).join(' '));
    if (pz !== '06:00 08:00 08:00 20:00 20:00 22:00') throw new Error('Pozo: ' + pz);
    if (await w.$('[data-turno=base]')) throw new Error('base sigue como turno');
    const hs = () => w.$$eval('.tramo2', x => x.map(y => y.querySelector('.tipo-t').classList.contains('viaje') ? 'v' : 't').join('') + ' ' + [...document.querySelectorAll('.tramo2 .hora-btn')].map(b => b.textContent.trim().slice(0, 5)).join(' ') + ' ' + document.querySelector('.seg2.on').dataset.aloj);
    await w.click('[data-turno=noche]'); await w.waitForTimeout(150);
    let x = await hs(); if (x !== 'tvvt 00:00 08:00 08:00 10:00 18:00 20:00 20:00 00:00 hotel') throw new Error('Pozo noche: ' + x);
    await foto(w, '39c-web-pozo-noche');
    await w.click('[data-clase=subida]'); await w.waitForTimeout(150);
    x = await hs(); if (x !== 'vt 17:00 20:00 20:00 00:00 casa') throw new Error('Subida noche: ' + x);
    await w.click('[data-turno=dia]'); await w.waitForTimeout(150);
    x = await hs(); if (x !== 'vtv 05:00 08:00 08:00 20:00 20:00 22:00 casa') throw new Error('Subida día: ' + x);
    await w.click('[data-clase=bajada]'); await w.waitForTimeout(150);
    x = await hs(); if (x !== 'vtv 06:00 08:00 08:00 20:00 20:00 22:00 casa') throw new Error('Bajada día: ' + x);
    await w.click('[data-turno=noche]'); await w.waitForTimeout(150);
    x = await hs(); if (x !== 'tv 00:00 08:00 08:00 10:00 casa') throw new Error('Bajada noche: ' + x);
    await w.click('[data-clase=pozo]'); await w.waitForTimeout(150);
    // viaje + atajo: el viaje no se borra
    await w.click('[data-agregar=viaje]'); await w.waitForTimeout(150);
    const antes = await w.$$eval('.tramo2 .tipo-t.viaje', x => x.length);
    await w.click('[data-preset=dia]'); await w.waitForTimeout(150);
    const desp = await w.$$eval('.tramo2 .tipo-t.viaje', x => x.length);
    if (!antes || desp !== antes) throw new Error('el atajo borró viajes: ' + antes + ' → ' + desp);
    await w.click('.tramo2 .hora-btn'); await w.waitForSelector('.reloj-pop'); await w.waitForTimeout(300); await foto(w, '40-web-reloj');
    await w.click('.reloj-h [data-h="7"]'); await w.click('.reloj-m [data-m="30"]'); await w.waitForTimeout(150);
    const t0 = await w.$eval('.tramo2 .hora-btn', b => b.textContent.trim()); if (t0 !== '07:30') throw new Error('reloj no aplicó: ' + t0);
    await foto(w, '41-web-cargar-editado');
    await w.evaluate(() => document.documentElement.setAttribute('data-tema', 'dia')); await foto(w, '42-web-cargar-dia');
    await w.goto(B + '#calendario'); await w.waitForSelector('.cal'); await w.evaluate(() => document.documentElement.setAttribute('data-tema', 'dia')); await foto(w, '43-web-calendario-dia');
    await w.goto(B + '#recibo?m=2026-12'); await w.waitForTimeout(900); await foto(w, '31-web-recibo');
    await w.click('.rc-barra [data-manual]'); await w.waitForSelector('.hoja [data-ok]');
    for (const [sel, v] of [['[data-h=e50]', '20'], ['[data-h=e100]', '8'], ['[data-q=desarraigo]', '3'], ['[data-q=v8]', '2'], ['[data-m=presentismo]', '100.000'], ['[data-m=bruto]', '6.000.000'], ['[data-m=neto]', '4.900.000']]) await w.fill('.hoja ' + sel, v);
    await w.click('.hoja [data-ok]'); await w.waitForSelector('.cmp-t.tot'); await w.waitForTimeout(300); await foto(w, '31b-web-recibo-comparado');
    if (!(await w.$$('.kpi')).length) throw new Error('faltan las tarjetas del recibo');
    await w.goto(B + '#recibo?m=2026-10'); await w.waitForSelector('.rc-vacio'); await foto(w, '31c-web-recibo-vacio'); const rcE = await w.$eval('.rc-est', x => { const r = x.getBoundingClientRect(), b = x.parentNode.getBoundingClientRect(); return [x.className, x.textContent, Math.abs(r.left + r.right - b.left - b.right)]; }); if (!/ no$/.test(rcE[0]) || !/Todavía no cargaste/.test(rcE[1]) || rcE[2] > 3) throw new Error('cartel del recibo: ' + rcE);
    await w.goto(B + '#cargar?f=2026-12-10'); await w.waitForSelector('[data-copiar=fin]'); await w.waitForTimeout(200); await foto(w, '45-web-cargar-copiar');
    await w.click('[data-copiar=fin]'); await w.waitForSelector('.hoja [data-ok]'); await w.waitForTimeout(250); await foto(w, '45b-web-copiar-fin');
    await w.click('.hoja [data-ok]'); await w.waitForFunction(() => location.hash === '#calendario', null, { timeout: 20000 }); await w.waitForSelector('.cal');
    const cop = await w.evaluate(() => (SS.D().dias || []).filter(d => d.fecha > '2026-12-10' && d.fecha <= '2026-12-14').map(d => d.fecha + ':' + d.clase));
    if (cop.length !== 4 || !cop.includes('2026-12-14:bajada')) throw new Error('copiar hasta fin de diagrama: ' + cop.join(','));
    await w.waitForTimeout(300); await foto(w, '45c-web-calendario-copiado');
    await w.goto(B + '#deuda'); await w.waitForSelector('.deuda-hero'); await w.waitForTimeout(300); await foto(w, '44-web-deuda'); await w.evaluate(() => document.documentElement.setAttribute('data-tema', 'noche')); await foto(w, '44b-web-deuda-noche');
    for (const [n, h] of [['46-web-diagrama', 'diagrama'], ['47-web-francos', 'francos'], ['48-web-vacaciones', 'vacaciones']]) { await w.goto(B + '#' + h); await w.waitForTimeout(900); await w.evaluate(() => document.documentElement.setAttribute('data-tema', 'noche')); await foto(w, n); }
    await w.goto(B + '#vacaciones'); await w.waitForSelector('[data-sug]');
    for (const y of ['2019', '2020', '2021', '2022']) { await w.click(`[data-va-tom="${y}"]`); await w.waitForTimeout(250); }
    await w.click('[data-va-pend="2025"]'); await w.waitForTimeout(250);
    await w.click('[data-va-ed="2024"]'); await w.waitForSelector('.hoja [data-est="pendientes"]'); await w.click('.hoja [data-est="pendientes"]'); await w.fill('.hoja [name=vadias]', '10'); await w.click('.hoja [data-ok]'); await w.waitForTimeout(500);
    const vcfg = await w.evaluate(() => JSON.parse(localStorage.getItem('ss-vacanios') || '{}'));
    if (vcfg['2024'].dias !== 10 || vcfg['2019'].estado !== 'tomadas' || vcfg['2025'].estado !== 'pendientes') throw new Error('años de vacaciones mal guardados ' + JSON.stringify(vcfg));
    await w.click('[data-sug]');
    const vdes = await w.evaluate(() => document.querySelector('.va-sel').textContent);
    await w.evaluate(() => window.scrollTo(0, 0)); await w.waitForTimeout(200);
    if (!/2024: 10 días/.test(vdes) || !/2025: 4 días/.test(vdes)) throw new Error('no consume primero las más viejas: ' + vdes); await w.waitForTimeout(200); await foto(w, '48b-web-vacaciones-sugerencia');
    await w.click('[data-guardar-vac]'); await w.waitForTimeout(800);
    if (!(await w.evaluate(() => (SS.D().vacaciones || []).length))) throw new Error('no se guardaron las vacaciones');
    await w.evaluate(() => { SS.estado.vacMes = ''; }); await w.goto(B + '#inicio'); await w.goto(B + '#vacaciones'); await w.waitForSelector('.v-cal'); await w.waitForTimeout(300); await foto(w, '48c-web-vacaciones-guardadas');
    await w.goto(B + '#diagrama'); await w.waitForSelector('[data-hor="dia.sale"]');
    await w.fill('[data-hor="dia.sale"]', '4'); await w.press('[data-hor="dia.sale"]', 'Tab'); await w.waitForTimeout(150);
    await w.click('[data-guardar]'); await w.waitForTimeout(1200);
    const hsal = await w.evaluate(() => SS.horarios().dia.sale); if (hsal !== '04:00') throw new Error('horario no guardado: ' + hsal);
    await w.goto(B + '#cargar?f=2026-12-01'); await w.waitForSelector('[data-clase=subida]'); await w.click('[data-clase=pozo]'); await w.click('[data-clase=subida]'); await w.click('[data-turno=dia]'); await w.waitForTimeout(150);
    const tsub = await w.$eval('.tramo2 .hora-btn', b => b.textContent.trim()); if (tsub !== '04:00') throw new Error('la subida no usa el horario del diagrama: ' + tsub);
    await w.goto(B + '#estadisticas'); await w.waitForTimeout(900); await foto(w, '32-web-estadisticas');
    await w.goto(B + '#comparativas'); await w.waitForSelector('.cmp-kpis'); await w.waitForTimeout(300); await foto(w, '33-web-comparativas-anio');
    await w.click('[data-modo="mes"]'); await w.waitForSelector('[data-cambiar]'); await w.waitForSelector('.cmp-kpis'); await w.waitForTimeout(300); await foto(w, '33b-web-comparativas-mes');
    await w.click('[data-modo="anio"]'); await w.waitForSelector('.cmp-kpis');
    await w.goto(B + '#aumentos'); await w.waitForSelector('[data-guardar-aum]');
    const bAntes = await w.evaluate(() => SSMotor.sueldoDe(SS.mesISO(), SS.sesion.categoria, SS.D().config, SS.perfilCalc()).basico);
    await w.fill('#au [name=pct]', '5'); await w.click('#au [data-guardar-aum]'); await w.waitForSelector('[data-borrar-aum]');
    const bDesp = await w.evaluate(() => SSMotor.sueldoDe(SS.mesISO(), SS.sesion.categoria, SS.D().config, SS.perfilCalc()).basico);
    if (Math.abs(bDesp - bAntes * 1.05) > 1) throw new Error('el aumento propio no subió el básico: ' + bAntes + ' -> ' + bDesp);
    await w.click('[data-rem="0"]'); await w.waitForTimeout(150); await w.evaluate(() => window.scrollTo(0, 0)); await foto(w, '34-web-aumentos');
    await w.click('[data-borrar-aum]'); await w.click('.hoja [data-r="1"]'); await w.waitForTimeout(600);
    if (await w.evaluate(() => SS.aumentosPropios().length)) throw new Error('no se borró el aumento propio');
    await w.goto(B + '#perfil'); await w.waitForSelector('[data-pago="mismo"]');
    await w.click('[data-pago="mismo"]'); await w.click('[data-guardar]'); await w.waitForTimeout(700);
    if (await w.evaluate(() => SS.desfasePago()) !== 0) throw new Error('no guardó "mismo mes"');
    await w.goto(B + '#recibo'); await w.waitForTimeout(600);
    if (!(await w.evaluate(() => document.body.innerText.includes('Recibo de ' + SS.nombreMes(SS.mesISO()).toLowerCase())))) throw new Error('con "mismo mes" el recibo no es el del mes');
    await w.evaluate(() => { SS.estado.mesRecibo = ''; });
    await w.goto(B + '#perfil'); await w.waitForSelector('[data-pago="vencido"]'); await w.click('[data-pago="vencido"]'); await w.click('[data-guardar]'); await w.waitForTimeout(700);
    if (await w.evaluate(() => SS.desfasePago()) !== 1) throw new Error('no volvió a mes vencido');
    await w.evaluate(() => window.scrollTo(0, 0)); await foto(w, '35-web-perfil');
    // categoría sin habilitar: se ve con candado y el aviso
    if (!(await w.evaluate(() => SS.esAdmin()))) { await w.click('[data-cat="IX"]'); await w.waitForSelector('.pf-catnota.bloq'); await foto(w, '35b-web-perfil-categoria'); await w.click(`[data-cat="${await w.evaluate(() => SS.sesion.categoria)}"]`); }
    // imagen de seguridad desde el usuario del menú
    await w.click('[data-yo-img]'); await w.waitForSelector('.img-grid'); await w.click('.img-grid [data-av="av4"]'); await foto(w, '35c-web-imagen');
    await w.click('.hoja [data-ok]'); await w.waitForTimeout(700);
    if (await w.evaluate(() => SS.sesion.imagen) !== 'av4') throw new Error('no cambió la imagen');
    // bonos desde Cargar día
    await w.goto(B + '#cargar'); await w.waitForSelector('[data-bono]'); await w.click('[data-bono]'); await w.click('.hoja [data-bt="productividad"]'); await w.click('.hoja [data-bc="1"]'); await w.click('.hoja [data-ok]'); await w.waitForTimeout(700);
    const bon = await w.evaluate(() => (SS.D().perfil.bonos || []).filter(b => b.mes === SS.mesISO()));
    if (!bon.some(b => b.tipo === 'productividad' && b.cantidad === 2)) throw new Error('no se agregó el bono: ' + JSON.stringify(bon));
    await w.waitForSelector('.bonos-d [data-qbono]'); await w.evaluate(() => window.scrollTo(0, 0)); await w.waitForTimeout(200); await foto(w, '35d-web-bonos');
    await w.click('.bonos-d [data-qbono]'); await w.waitForTimeout(600);
    await w.goto(B + '#avisos'); await w.waitForSelector('.nt-seg'); await w.waitForTimeout(400); await foto(w, '36-web-avisos');
    await w.goto(B + '#ajustes'); await w.waitForSelector('.cf-temas'); await w.click('[data-sw=guardar]'); await w.click('[data-sw=subida]'); await w.waitForTimeout(700);
    if (!(await w.evaluate(() => SS.pref.sndOff.guardar))) throw new Error('no apagó el sonido');
    if (await w.evaluate(() => SS.D().perfil.avisoSubida) !== 'no') throw new Error('no guardó el aviso de subida: ' + await w.evaluate(() => JSON.stringify(SS.D().perfil.avisoSubida)));
    await w.click('[data-sw=subida]'); await w.waitForTimeout(700); await w.click('[data-sw=guardar]'); await w.click('[data-conf=m]'); await w.click('[data-fuente-op=poppins]'); await w.waitForSelector('html[data-fuente=poppins]');
    await w.click('[data-acento-op=violeta]'); await w.waitForSelector('html[data-acento=violeta]');
    await w.evaluate(() => window.scrollTo(0, 0)); await w.waitForTimeout(900); await foto(w, '37-web-ajustes-violeta');
    await w.click('[data-acento-op=""]'); await w.click('[data-fuente-op=""]'); await w.click('[data-conf=n]'); await w.waitForTimeout(2800); await w.evaluate(() => window.scrollTo(0, 0)); await foto(w, '37-web-ajustes');
    await w.click('[data-tema-op=dia]'); await w.waitForTimeout(300); await foto(w, '37-web-ajustes-dia'); await w.click('[data-tema-op=noche]');
    if (await w.evaluate(() => SS.pref.conf) !== 'n') throw new Error('no guardó el confeti');
  });
  await paso('admin web', async () => {
    // datos de ejemplo para el mapa: recorrido de juan y un lugar de trabajo con coordenadas
    const sh = G.__.hojaUbi_(), z = n => String(n).padStart(2, '0'), f = d => { const x = new Date(Date.now() - d * 864e5); return x.getFullYear() + '-' + z(x.getMonth() + 1) + '-' + z(x.getDate()) + ' 07:3' + (d % 10); };
    [[6, 'Neuquén', -38.95, -68.06], [4, 'Añelo', -38.35, -68.79], [2, 'Rincón de los Sauces', -37.39, -68.93], [1, 'Añelo', -38.36, -68.78]].forEach(([d, c, la, lo]) => sh.appendRow(['juan', f(d), c, 'Neuquén', 'Argentina', la, lo, 'Android']));
    G.PropertiesService.getScriptProperties().setProperty('MP_ACCESS_TOKEN', 'token-de-prueba');   // muestra el botón de Mercado Pago (el simulador no lo llama)
    G.__.hojaCfg_('Lugares').appendRow(['Loma Campana', 'hotel', -38.27, -68.75, 'Sí']); G.__.invalidarConfig_();
    const x = await nuevo({ width: 1440, height: 1000 });
    await x.goto(B); await x.fill('[name=usuario]', 'admin'); await x.fill('[name=clave]', 'claveSegura1'); await x.click('button[type=submit]');
    await x.waitForSelector('#pSi'); await x.click('#pSi'); await x.waitForSelector('#ini .grilla');
    await x.waitForSelector('canvas.lluvia'); await x.waitForTimeout(1600); await x.screenshot({ path: `${SHOTS}/44-lluvia-admin.png` });
    await x.waitForFunction(() => !document.querySelector('canvas.lluvia'), null, { timeout: 6000 }); await x.waitForTimeout(300); await x.screenshot({ path: `${SHOTS}/44b-admin-despues-lluvia.png` });
    await x.goto(B + '#ajustes'); await x.waitForSelector('.cf-temas'); await x.waitForTimeout(300); await foto(x, '37c-web-ajustes-admin');
    await x.goto(B + '#admin-comparar'); await x.waitForSelector('.cu-chip'); await x.waitForTimeout(400); await foto(x, '33-admin-comparar');
    await x.evaluate(() => { SS.estado.mesCmp = '2026-12'; }); await x.click('[data-m=sueldo]'); await x.waitForSelector('.cu-m'); await x.waitForTimeout(400); await foto(x, '33b-admin-comparar-sueldos');
    await x.goto(B + '#admin-ubicaciones'); await x.waitForSelector('#ubPanel .ub-perfil'); await x.waitForTimeout(1200); await foto(x, '34-admin-ubicaciones');
    await x.click('.ub-fila:has-text("juan")'); await x.waitForTimeout(1500);
    if (!/juan/.test(await x.textContent('#ubKSel'))) throw new Error('no cambió el usuario seleccionado');
    await x.evaluate(() => window.scrollTo(0, 0)); await x.waitForTimeout(300); await foto(x, '34b-admin-ubicaciones-juan');
    await x.goto(B + '#admin-usuarios'); await x.waitForSelector('.us-c'); await x.waitForTimeout(500); await foto(x, '35-admin-usuarios-web');
    // cobro mensual: el admin le cobra a juan, juan ve el bloqueo, avisa la transferencia y el admin confirma
    await x.click('.us-c:has-text("juan") [data-ua=cobrar]'); await x.fill('.hoja [name=monto]', '5000'); await x.fill('.hoja [name=destino]', 'alias.ejemplo'); await x.waitForTimeout(500);
    await foto(x, '35e-admin-cobrar'); await x.click('.hoja [data-ok]'); await x.waitForSelector('.us-c:has-text("Pendiente de pago")');
    await u.reload(); await u.waitForSelector('.pago-ov [data-pg=transf]'); await u.screenshot({ path: '/tmp/shots/35f-pago-mensual.png' });
    await u.click('.pago-ov [data-pg=transf]'); await u.waitForFunction(() => /verificando/i.test(document.querySelector('.pago-ov').textContent));
    await x.goto(B + '#avisos'); await x.goto(B + '#admin-usuarios'); await x.waitForSelector('.us-c [data-ua=confirmar]'); await x.evaluate(() => window.scrollTo(0, 0)); await foto(x, '35g-admin-pago-a-confirmar');
    await x.click('.us-c [data-ua=confirmar]'); await x.click('[data-r="1"]'); await x.waitForSelector('.us-c:has-text("Pagado este mes")');
    await u.click('.pago-ov [data-pg=ver]'); await u.waitForFunction(() => !document.querySelector('.pago-ov'));
    await x.click('[data-crear]'); await x.waitForSelector('.hoja .img-grid'); await x.waitForTimeout(500); await foto(x, '35h-nuevo-usuario'); await x.click('.hoja [data-cerrar]');
    await x.goto(B + '#admin-avisos'); await x.waitForSelector('[data-env]'); await x.fill('[name=t]', 'Hola'); await x.fill('[name=m]', 'Prueba'); await x.click('[data-env]'); await x.waitForTimeout(500); await foto(x, '36-admin-avisos');
  });
  await paso('sesión recordada', async () => { await u.reload(); await u.waitForSelector('.cab', { timeout: 8000 }); });
  await paso('cerrar sesión', async () => { await u.click('[data-cajon]'); await u.click('.cajon [data-salir]'); await u.waitForSelector('#fIng'); await u.waitForSelector('.lg-cta'); await foto(u, '38-login-cuentas');
    await u.click('.lg-cta-b'); await u.waitForSelector('.cab'); });
  await paso('login y carga web', async () => {
    const l = await nuevo({ width: 1440, height: 900 });
    await l.goto(B); await l.waitForSelector('#fIng'); await l.waitForTimeout(500); await l.screenshot({ path: `${SHOTS}/40-web-login.png` });
    await l.click('[data-ojo]'); await l.fill('[name=clave]', 'una-clave'); await l.click('#aReg'); await l.waitForSelector('#fReg'); await l.click('.lg-av-tg'); await l.waitForTimeout(400); await foto(l, '41-web-registro');
    await l.click('#aIng'); await l.fill('[name=usuario]', 'juan'); await l.fill('[name=clave]', 'claveJuan123'); await l.click('button[type=submit]');
    await l.waitForSelector('#pSi'); await l.click('#pSi'); await l.waitForSelector('.cab');
    await l.evaluate(() => SS.salir()); await l.waitForSelector('.lg-cta'); await l.waitForTimeout(500); await l.screenshot({ path: `${SHOTS}/43-web-login-cuentas.png` });
    await l.evaluate(() => { document.getElementById('splash').hidden = false; SS.splash(); }); await l.waitForTimeout(900); await l.screenshot({ path: `${SHOTS}/42-carga.png` });
    await l.evaluate(() => SS.splashFin()); await l.waitForTimeout(700);
    await l.evaluate(() => 0); await l.reload(); await l.waitForSelector('#fIng'); await l.waitForTimeout(500); await l.screenshot({ path: `${SHOTS}/45-web-login-rojo.png` });
    await l.evaluate(() => { document.getElementById('splash').hidden = false; SS.splash(); }); await l.waitForTimeout(1400); await l.screenshot({ path: `${SHOTS}/46-carga-rojo.png` });
  });

  await paso('repetir hacia atrás enganchado', async () => {
    // Caso real: 1/12 noche, 2-8 franco, 9-22 día, 23-29 franco, 30-31 noche. Hacia atrás: 18/11-1/12 noche, 11-17/11 franco, 28/10-10/11 día.
    await w.goto(B + '#diagrama'); await w.waitForSelector('[data-atras]');
    await w.fill('[name=desde]', '2026-12-09'); await w.dispatchEvent('[name=desde]', 'change'); await w.waitForTimeout(200);
    await w.fill('[name=atras]', '2026-01-01'); await w.dispatchEvent('[name=atras]', 'change');
    await foto(w, '47-web-atras'); await w.click('[data-atras]'); await w.waitForSelector('.hoja [data-r="1"]'); await foto(w, '47b-web-atras-confirmar');
    await w.click('.hoja [data-r="1"]'); await w.waitForFunction(() => !document.querySelector('.hoja')); await w.waitForTimeout(800);
    const r = await w.evaluate(() => { const L = f => { const t = SS.tipoDia(f); return !t ? '-' : t.tipo === 'franco' ? 'F' : t.turno === 'noche' ? 'N' : 'D'; };
      const fila = (a, b) => { let s = ''; for (let f = a; f <= b; f = SS.masDias(f, 1)) s += L(f); return s; };
      return { nov: fila('2026-10-28', '2026-11-30'), dic: fila('2026-12-01', '2026-12-31'), n: SS.D().diagrama.map(h => h.desde) }; });
    const esp = { nov: 'D'.repeat(14) + 'F'.repeat(7) + 'N'.repeat(13), dic: 'N' + 'F'.repeat(7) + 'D'.repeat(14) + 'F'.repeat(7) + 'NN' };
    if (r.nov !== esp.nov || r.dic !== esp.dic) throw new Error('no engancha: ' + JSON.stringify(r));
    if (r.n.includes('2026-12-01')) throw new Error('quedó el diagrama viejo: ' + r.n);
    await w.goto(B + '#diagrama'); await w.waitForSelector('[data-atras]'); await foto(w, '47c-web-atras-hecho');
  });

  await paso('cartel de paritaria y tramos de la escala', async () => {
    const ej = { '2026-04': { escala_VI: 4300000, v8: 10500, pazSocial: 330000 }, '2026-07': { escala_VI: 4558000, v8: 11130, pazSocial: 349800 }, '2026-10': { escala_VI: 4730000, v8: 11550, pazSocial: 349800 } };
    const cod = Buffer.from(JSON.stringify(ej)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await a.goto(B + '#inicio'); await a.goto(B + '#admin-config?importar=' + cod); await a.waitForSelector('.hoja [data-ok]');
    await a.click('.hoja [data-ok]'); await a.waitForFunction(() => location.hash === '#admin-config' && !document.querySelector('.hoja'));
    await w.evaluate(async () => { SS.D().config = await SS.api('config'); }).catch(() => {});
    await w.reload(); await w.waitForSelector('.cab'); await w.goto(B + '#aumentos'); await w.waitForSelector('.au-banner'); await w.waitForTimeout(300); await foto(w, '48-web-paritaria');
    const n = await w.evaluate(() => document.querySelectorAll('.aub-f').length); if (n !== 3) throw new Error('tramos en el cartel: ' + n);
    await u.reload(); await u.waitForSelector('.cab'); await u.goto(B + '#aumentos'); await u.waitForSelector('.au-banner'); await u.waitForTimeout(300); await foto(u, '48b-paritaria');
  });

  await paso('paritaria por tramos con no remunerativos (enlace)', async () => {
    const G = 'Paritaria de prueba';
    const ej = { paritarias: [{ grupo: G, mes: '2026-07', pct: 6, remunerativo: true }, { grupo: G, mes: '2026-08', pct: 4, remunerativo: false, pasaAlBasico: '2026-10' },
      { grupo: G, mes: '2026-10', pct: 4, remunerativo: true }, { grupo: G, mes: '2026-10', pct: 3, remunerativo: false, pasaAlBasico: '2027-01' },
      { grupo: G, mes: '2027-01', pct: 3, remunerativo: true }, { grupo: G, mes: '2027-01', pct: 3, remunerativo: false, pasaAlBasico: '2027-04' }, { grupo: G, mes: '2027-04', pct: 3, remunerativo: true }] };
    const cod = Buffer.from(JSON.stringify(ej)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await a.goto(B + '#inicio'); await a.goto(B + '#admin-config?importar=' + cod); await a.waitForSelector('.hoja [data-ok]'); await foto(a, '49-importar-paritaria');
    await a.click('.hoja [data-ok]'); await a.waitForFunction(() => location.hash === '#admin-config' && !document.querySelector('.hoja'), null, { timeout: 20000 });
    await w.reload(); await w.waitForSelector('.cab'); await w.goto(B + '#aumentos'); await w.waitForSelector('.aub-g'); await w.waitForTimeout(300); await foto(w, '49-web-paritaria-tramos');
    const t = await w.evaluate(() => document.querySelector('.aub-cab .h').textContent); if (!/16/.test(t)) throw new Error('total: ' + t);
    const n = await w.evaluate(() => document.querySelectorAll('.aub-g').length); if (n !== 5) throw new Error('filas del cartel: ' + n);
    await u.reload(); await u.waitForSelector('.cab'); await u.goto(B + '#aumentos'); await u.waitForSelector('.aub-g'); await u.waitForTimeout(300); await foto(u, '49b-paritaria-tramos');
  });
  await paso('licencia al cargar un día', async () => {
    await u.goto(B + '#cargar?f=2026-12-09'); await u.waitForSelector('[data-clase=licencia]'); await u.click('[data-clase=licencia]'); await u.waitForSelector('[data-lic]');
    await u.click('[data-lic="Accidente de trabajo"]'); await u.waitForSelector('.lic-res .fila'); await foto(u, '50-licencia');
    await u.click('[data-guardar]'); await u.waitForFunction(() => location.hash === '#calendario', null, { timeout: 8000 });
    await u.waitForSelector('.cal .k-lic'); await foto(u, '50b-calendario-licencia');
  });
  await paso('bono propio con tabla por tramos', async () => {
    await u.goto(B + '#perfil'); await u.waitForSelector('[data-mb-nuevo]'); await u.click('[data-mb-nuevo]'); await u.click('.hoja [data-op="forma|horas"]'); await u.click('.hoja [data-op="clase|tabla"]'); await u.fill('.hoja .mb-tf [name=tv]', '3000');
    await u.click('.hoja [data-tmas]'); const fs = await u.$$('.hoja .mb-tf'); await (await fs[1].$('[name=th]')).fill('13,99'); await (await fs[1].$('[name=tv]')).fill('3500');
    await u.click('.hoja [data-sigue]'); await u.click('.hoja [data-op="mitad|false"]'); await u.fill('.hoja [name=nombre]', 'Bono bombeo'); await u.click('.hoja [data-sigue]'); await u.waitForSelector('.hoja [data-guarda]');
    await foto(u, '51-bono-propio'); await u.click('.hoja [data-guarda]'); await u.waitForSelector('.mb-t'); await foto(u, '51b-mis-bonos');
    await u.goto(B + '#cargar?f=2026-12-11'); await u.waitForSelector('[data-bono]'); await u.click('[data-bono]'); await u.waitForSelector('.hoja [name=bcant]');
    await u.fill('.hoja [name=bcant]', '20'); await u.fill('.hoja [name=bprom]', '12,5'); await u.waitForTimeout(200);
    const t = await u.evaluate(() => document.querySelector('.hoja .bval').textContent); if (!/70\.000/.test(t)) throw new Error('valor: ' + t);
    await u.click('.hoja [data-ok]'); await u.waitForFunction(() => !document.querySelector('.hoja')); await u.waitForTimeout(300);
    const s = await u.evaluate(() => SSMotor.sueldoDe('2026-12', SS.sesion.categoria, SS.D().config, SS.perfilCalc()).bonos.reduce((a, b) => a + b, 0));
    if (s < 70000) throw new Error('bonos del mes: ' + s);
  });
  await paso('bono contado en una charla: etapas, corrección y otro explicado con palabras', async () => {
    const txt = s => u.evaluate(x => (document.querySelector(x) || {}).textContent || '', s), antes = await u.evaluate(() => { const p = SS.D().perfil; return { misBonos: p.misBonos || [], bonos: p.bonos || [] }; });
    await u.goto(B + '#perfil?ver=bonos&nuevo=etapas'); await u.waitForSelector('.hoja [name=valor]'); await u.fill('.hoja [name=valor]', '20000'); await u.press('.hoja [name=valor]', 'Enter');
    await u.click('.hoja [data-op="mitad|false"]'); await u.click('.hoja [data-sigue]'); await u.waitForSelector('.hoja .ch-da');
    if (!/200\.000/.test(await txt('.hoja .ch-da'))) throw new Error('ejemplo: ' + await txt('.hoja .ch-pr'));
    await u.click('.hoja [data-no]'); await u.fill('.hoja [name=suyo]', '100000'); await u.click('.hoja [data-suyo]'); if (!/justo la mitad/.test(await txt('.charla'))) throw new Error('no se dio cuenta de la mitad');
    await foto(u, '51c-charla-correccion'); await u.click('.hoja [data-idea]'); if (!/100\.000/.test(await txt('.hoja .ch-da'))) throw new Error('no corrigió');
    await u.click('.hoja [data-volver=valor]'); await u.fill('.hoja [name=valor]', '23000'); await u.click('.hoja [data-sigue]'); if (!/115\.000/.test(await txt('.hoja .ch-da'))) throw new Error('volver atrás: ' + await txt('.hoja .ch-pr'));
    await foto(u, '51d-charla-etapas'); await u.click('.hoja [data-guarda]'); await u.waitForFunction(() => !document.querySelector('.hoja') && /23\.000/.test(document.querySelector('.mb-lista').textContent));
    // otro bono, contado con palabras
    await u.click('[data-mb-nuevo]'); await u.click('.hoja [data-op="forma|otro"]'); await u.fill('.hoja [name=texto]', 'Pagan 40 mil por cada pozo terminado y se divide entre los dos turnos'); await u.click('.hoja [data-sigue]');
    const e = await txt('.charla'); if (!/Se cuenta por pozos/.test(e) || !/40\.000 por pozo/.test(e) || !/mitad para cada turno/.test(e)) throw new Error('entendió: ' + e);
    await foto(u, '51e-charla-otro'); await u.click('.hoja [data-sigue]'); await u.click('.hoja [data-guarda]'); await u.waitForFunction(() => !document.querySelector('.hoja'));
    const mb = await u.evaluate(() => SS.D().perfil.misBonos.slice(-2).map(b => [b.unidad, b.valor, SS.bonoMitad(b)].join())); if (mb.join(' / ') !== 'etapas de fractura,23000,true / pozos,40000,true') throw new Error('guardado: ' + mb);
    // las etapas se cargan día por día y se suman en el mes
    const id = await u.evaluate(() => SS.D().perfil.misBonos.slice(-2)[0].id);
    for (const [f, c] of [['10', '10'], ['11', '8']]) { await u.goto(B + '#cargar?f=2026-12-' + f); await u.waitForSelector('[data-bono]'); await u.click('[data-bono]'); await u.click(`.hoja [data-bt="u:${id}"]`); await u.fill('.hoja [name=bdias]', c); await u.click('.hoja [data-ok]'); await u.waitForFunction(() => !document.querySelector('.hoja')); await u.waitForTimeout(300); }
    const et = await u.evaluate(i => SS.D().perfil.bonos.filter(b => b.tipo === 'u:' + i).map(b => b.cantidad).join(), id); if (et !== '9') throw new Error('etapas del mes: ' + et);
    // el recibo se explica en etapas, y si ese mes valían otra cosa se pregunta
    await u.goto(B + '#perfil'); await u.evaluate(async i => {
      SS.D().perfil = await SS.api('guardarPerfil', { misBonos: SS.D().perfil.misBonos.filter(b => b.id === i), bonos: [] });
      const rec = (periodo, monto) => SS.api('guardarRecibo', { periodo, bruto: 5e6, neto: 4e6, horas: {}, montos: {}, cantidades: {}, conceptos: [{ k: 'bonos', g: 'rem', nombre: 'Bono productividad (pp)', monto, cantidad: null }] }, {});
      await rec('2026-06', 1035000); await rec('2026-05', 850000);
    }, id);
    await u.goto(B + '#bonos?m=2026-06'); await u.waitForSelector('[data-mes="2026-06"]'); const j = await txt('[data-mes="2026-06"]'); if (!/45 etapas/.test(j) || !/Total de etapas/.test(j)) throw new Error('junio: ' + j);
    await u.click('#bnc [data-volver]'); await u.click('#bnc .bn-tj[data-ver="2026-05"]'); await u.waitForSelector('#bnc .bn-mes[data-mes="2026-05"]'); await u.fill('[data-mes="2026-05"] [data-etv]', '20000'); await u.click('[data-mes="2026-05"] [data-etok]'); await foto(u, '51f-bonos-etapas'); if (!/42,5 etapas/.test(await txt('[data-mes="2026-05"]'))) throw new Error('mayo: ' + await txt('[data-mes="2026-05"]'));
    await u.click('#bnc [data-volver]'); await u.click('#bnc .bn-top [data-ok]'); await u.waitForFunction(() => /✓ (Todo g|G)uardado/.test(document.querySelector('#bnc').textContent));
    await u.evaluate(async a => { for (const m of ['2026-05', '2026-06']) await SS.api('borrarRecibo', m).catch(() => {}); SS.D().perfil = await SS.api('guardarPerfil', a); }, antes);
  });
  await paso('montaje por día según cuánto duró: charla, detalle y reemplazo del valor suelto', async () => {
    const txt = s => u.evaluate(x => (document.querySelector(x) || {}).textContent || '', s), antes = await u.evaluate(() => { const p = SS.D().perfil; return { misBonos: p.misBonos || [], bonos: p.bonos || [] }; });
    await u.goto(B + '#perfil'); await u.evaluate(async () => {
      SS.D().perfil = await SS.api('guardarPerfil', { misBonos: [{ id: 71, nombre: 'Montaje / desmontaje', unidad: 'medios', valor: 5000, tramos: [] }], bonos: [{ mes: '2026-05', tipo: 'u:71', cantidad: 4, promedio: '' }] });
      const rec = (periodo, monto, cantidad) => SS.api('guardarRecibo', { periodo, bruto: 5e6, neto: 4e6, horas: {}, montos: {}, cantidades: {}, conceptos: [{ k: 'bonos', g: 'rem', nombre: 'Bono montaje/desmontaje (pp)', monto, cantidad }] }, {});
      await rec('2026-05', 20000, 4); await rec('2026-04', 10000, null); SS.olvidarRecibo('2026-05'); SS.olvidarRecibo('2026-04');
    });
    await u.goto(B + '#inicio'); await u.goto(B + '#perfil?ver=bonos&nuevo=montaje'); await u.click('.hoja [data-op="clase|tabla"]'); const vs = await u.$$('.hoja .mb-tf [name=tv]'); for (const [i, x] of ['10000', '5000', '2000'].entries()) await vs[i].fill(x);
    await u.click('.hoja [data-sigue]'); await u.click('.hoja [data-sigue]'); await u.waitForSelector('.hoja .ch-da'); if (!/20\.000/.test(await txt('.hoja .ch-da'))) throw new Error('ejemplo: ' + await txt('.hoja .ch-pr'));
    await foto(u, '51g-charla-montaje'); await u.click('.hoja [data-guarda]'); await u.waitForFunction(() => !document.querySelector('.hoja'));
    await u.goto(B + '#bonos?m=2026-05'); await u.waitForSelector('[data-mes="2026-05"]'); if (!/duró 4 días, y a vos te pagaron 4 días/.test(await txt('[data-mes="2026-05"]'))) throw new Error('mayo: ' + await txt('[data-mes="2026-05"]'));
    await u.click('#bnc [data-volver]'); await u.click('#bnc .bn-tj[data-ver="2026-04"]'); await u.waitForSelector('#bnc .bn-mes[data-mes="2026-04"]'); if (!/duró 3 días o menos, y a vos te pagaron 1 día/.test(await txt('[data-mes="2026-04"]'))) throw new Error('abril: ' + await txt('[data-mes="2026-04"]'));
    await u.click('[data-mes="2026-04"] [data-mon$="|4"]'); if (!/duró 4 días, y a vos te pagaron 2 días/.test(await txt('[data-mes="2026-04"]'))) throw new Error('abril elegido: ' + await txt('[data-mes="2026-04"]'));
    await foto(u, '51h-montaje'); await u.click('#bnc [data-volver]'); await u.click('#bnc .bn-top [data-ok]'); await u.waitForFunction(() => /✓ (Todo g|G)uardado/.test(document.querySelector('#bnc').textContent));
    const g = await u.evaluate(() => [SS.D().perfil.misBonos.length, SS.bonosDeMes('2026-05', true)[0], SS.sueldoMes('2026-05').bonos.reduce((a, b) => a + b, 0), SS.sueldoMes('2026-04').bonos.reduce((a, b) => a + b, 0)].join(' | '));
    if (!/^1 \| 4 días × \$\s5\.000 · se tomó que duró 4 días \| 20000 \| 10000$/.test(g)) throw new Error('guardado: ' + g);
    await u.goto(B + '#inicio'); await u.goto(B + '#bonos?m=2026-04'); await u.waitForSelector('[data-mes="2026-04"]'); if (!/duró 4 días/.test(await txt('[data-mes="2026-04"]')) || await u.$('#bnc [data-ok]')) throw new Error('no quedó lo elegido');
    await u.evaluate(async a => { for (const m of ['2026-04', '2026-05']) await SS.api('borrarRecibo', m).catch(() => {}); SS.D().perfil = await SS.api('guardarPerfil', a); }, antes);
  });
  await paso('período de horas del 16 al 15', async () => {
    await u.goto(B + '#perfil'); await u.waitForSelector('[data-corte]');
    await u.click('[data-corte]:not([data-corte="1"])'); await u.click('[data-elegir-corte]'); await u.click('.fp-corte [data-c=ini][data-d="20"]'); await u.click('.fp-corte [data-c=fin][data-d="15"]'); await u.waitForTimeout(150); await foto(u, '52b-elegir-corte'); if (!/Día 16.*Día 15/.test(await u.$eval('.fp-pasos', x => x.textContent))) throw new Error('inicio y fin'); await u.click('.fp-corte [data-si]'); await foto(u, '52-perfil-periodo');
    await u.click('[data-guardar]'); await u.waitForTimeout(800);
    await u.goto(B + '#recibo'); await u.waitForSelector('.rc-guia'); const t = await u.evaluate(() => document.querySelector('.rc-guia').textContent);
    if (!/del 16\/\d\d al 15\/\d\d/.test(t)) throw new Error('guía: ' + t); await foto(u, '52b-recibo-guia');
    const r = await u.evaluate(() => SS.calcularMes('2026-12').liquidacion.rango); if (r.desde !== '2026-11-16' || r.hasta !== '2026-12-15') throw new Error(JSON.stringify(r));
    await u.click('[data-mespick]'); await u.waitForSelector('.mespick-fondo .mespick'); await u.waitForTimeout(300); await u.screenshot({ path: SHOTS + '/52c-selector-centrado.png' }); await u.keyboard.press('Escape');
    await u.goto(B + '#perfil'); await u.waitForSelector('[data-corte="1"]'); await u.click('[data-corte="1"]'); await u.click('[data-guardar]'); await u.waitForTimeout(800);
  });
  await paso('calendario del celular con colores', async () => {
    await u.goto(B + '#calendario'); await u.waitForSelector('.cal-m .cal'); await u.waitForTimeout(300); await foto(u, '53-calendario-movil');
    // tocar un día muestra cuánto suma, debajo del calendario y a la vista, sin entrar a editar
    const f = await u.evaluate(() => { const d = SS.D().dias.filter(d => (d.tramos || []).some(t => t.tipo !== 'casa') && document.querySelector('.cal [data-f="' + d.fecha + '"]')); return d.length ? d[d.length - 1].fecha : ''; });
    if (!f) throw new Error('no hay días con horas a la vista'); await u.click(`.cal [data-f="${f}"]`); await u.waitForSelector('.dia-total'); await u.waitForTimeout(900); await foto(u, '53a-calendario-dia');
    const cd = await u.$$eval('.dia-total', x => x.map(e => ({ t: e.textContent, y: e.getBoundingClientRect() }))); if (cd.length !== 1 || !/Este día suma\s*\$/.test(cd[0].t)) throw new Error('valor del día: ' + JSON.stringify(cd)); if (cd[0].y.top < 0 || cd[0].y.bottom > 844) throw new Error('no queda a la vista ' + JSON.stringify(cd[0].y));
    // con el recibo del 16 al 15, los días después del corte también muestran cuánto suman
    const pAnt = await u.evaluate(() => { const p = SS.D().perfil; SS.D().perfil = Object.assign({}, p, { corte: 16 }); return p || null; });
    await u.evaluate(async () => { const d = { fecha: '2026-10-20', turno: 'dia', clase: 'pozo', lugar: 'Pozo', alojamiento: 'hotel', tramos: [{ desde: '06:00', hasta: '22:00', tipo: 'trabajo' }] }; await SS.api('guardarDia', d); SS.D().dias = SS.D().dias.filter(x => x.fecha !== d.fecha).concat([d]); SS.estado.mes = '2026-10'; });
    await u.goto(B + '#inicio'); await u.goto(B + '#calendario'); await u.waitForSelector('.cal [data-f="2026-10-20"]'); await u.click('.cal [data-f="2026-10-20"]'); await u.waitForSelector('.dia-total', { timeout: 4000 });
    await u.evaluate(async p => { await SS.api('borrarDia', '2026-10-20'); SS.D().dias = SS.D().dias.filter(x => x.fecha !== '2026-10-20'); SS.estado.mes = ''; SS.D().perfil = p; SS.estado.diaSel = ''; }, pAnt);
    await u.goto(B + '#francos'); await u.waitForSelector('[data-eliminar]'); await foto(u, '53b-francos');
  });

  await paso('franco compensatorio en cargar día', async () => {
    await u.goto(B + '#cargar?f=2026-12-27'); await u.waitForSelector('[data-clase=compensatorio]'); await u.click('[data-clase=compensatorio]'); await u.waitForSelector('.comp-res'); await foto(u, '54-compensatorio');
    await u.click('[data-guardar]'); await u.waitForFunction(() => location.hash === '#calendario', null, { timeout: 8000 }); await u.waitForSelector('.cal .k-comp');
  });

  await paso('día de licencia: el valor sale solo de los recibos; sin recibo con licencia, el promedio; y Mi perfil ya no lo pide', async () => {
    const r = await u.evaluate(async () => {
      const antes = SS.D().recibos, o = {}, rec = (periodo, cs) => SS.api('guardarRecibo', { periodo, bruto: 1, neto: 1, horas: {}, montos: {}, cantidades: {}, conceptos: cs });
      SS.D().perfil = Object.assign({}, SS.D().perfil, { valorLicencia: 999999 });   // valor viejo cargado a mano: no se usa más
      o.sin = SS.valorDiaLicencia('2025-02').como;
      SS.D().recibos = await rec('2025-02', [{ k: 'x', g: 'lic', nombre: 'DIAS ENFERMEDAD', monto: 100000, cantidad: 4 }, { k: 'y', g: 'lic', nombre: 'DS NO TRAB', monto: -40000, cantidad: 4 }]);
      await SS.leerLicencias(); const x = SS.valorDiaLicencia('2025-02'); o.con = [x.como, x.ref, x.valor].join();
      SS.D().recibos = await SS.api('borrarRecibo', '2025-02'); await SS.leerLicencias(); o.borrado = SS.valorDiaLicencia('2025-02').como; o.igual = SS.D().recibos.length === (antes || []).length;
      return o;
    });
    if (r.sin === 'manual' || r.con !== 'recibo,2025-03,25000' || r.borrado === 'recibo' || !r.igual) throw new Error(JSON.stringify(r));
    await u.goto(B + '#perfil'); await u.waitForSelector('[data-corte]'); if (await u.$('[name=valorLicencia], [name=valorLicenciaMes]')) throw new Error('todavía pide el valor');
  });
  await paso('licencia: copiar a días siguientes sin horarios', async () => {
    await u.goto(B + '#cargar?f=2026-12-14'); await u.waitForSelector('[data-clase=licencia]'); await u.click('[data-clase=licencia]'); await u.waitForSelector('[data-lic]');
    await u.click('[data-copiar=n]'); await u.waitForSelector('.hoja [name=n]'); await u.fill('.hoja [name=n]', '2'); await u.click('.hoja [data-ok]');
    await u.waitForFunction(() => location.hash === '#calendario', null, { timeout: 15000 });
    const n = await u.evaluate(() => (SS.D().dias || []).filter(d => d.clase === 'licencia' && d.fecha >= '2026-12-14' && d.fecha <= '2026-12-16').length);
    if (n !== 3) throw new Error('licencias copiadas: ' + n);
  });

  await paso('inicio: licencia en el mini calendario', async () => {
    await u.goto(B + '#inicio'); await u.waitForSelector('.mc');
    const k = await u.$eval('[data-dsel="2026-12-14"]', a => a.className);
    if (!/k-lic/.test(k)) throw new Error('clase en inicio: ' + k);
  });

  await paso('copiar hasta fin de diagrama en base: sin bajada', async () => {
    await u.goto(B + '#cargar?f=2026-12-10'); await u.waitForSelector('[data-clase=normal]'); await u.click('[data-clase=normal]'); await u.waitForTimeout(200);
    await u.click('[data-copiar=fin]'); await u.waitForSelector('.hoja [data-ok]');
    if (/bajada/i.test(await u.$eval('.hoja', h => h.textContent))) throw new Error('la hoja habla de bajada');
    await u.check('.hoja [name=reemp]'); await u.click('.hoja [data-ok]');
    await u.waitForFunction(() => location.hash === '#calendario', null, { timeout: 30000 });
    const cl = await u.evaluate(() => (SS.D().dias || []).filter(d => d.fecha > '2026-12-10' && d.fecha <= '2026-12-31').map(d => d.clase));
    if (cl.includes('bajada')) throw new Error('quedó una bajada: ' + cl.join(','));
  });


  await paso('recibo: lo leído en secciones con títulos', async () => {
    await w.goto(B + '#inicio'); await w.waitForTimeout(500);
    await w.evaluate(async () => {
      const L = ['OCTUBRE 2026 IX', 'Cod. Concepto Cant. Sujeto Ret. Exentos Descuentos', '0202 SUELDO BASICO 4.000.000,00', '0216 LIC POR ACCIDENTE 2 280.000,00', '0220 DIAS NO TRABAJADOS P/LIC -130.000,00', '0227 ANTIGUEDAD 40.000,00', '0263 BONO PAZ SOCIAL 300.000,00',
        '0863 HE 50% ZNC 20 600.000,00', '1096 ADICIONAL TORRE SE CAMPO 250.000,00', '0342 VIANDA 8HS 10 95.000,00', '0344 VIANDA DESAYUNO 10 40.000,00', '1388 ASIG VDA COMP FIJA 400.000,00', '1405 ASIGNACION VACA MUERTA 300.000,00',
        '0401 JUBILACION 600.000,00', '0402 LEY 19032 160.000,00', '0408 OBRA SOCIAL (Sind) 160.000,00', '0424 CUOTA SINDICAL NQ 80.000,00', '1222 IMP INGRESO PERSONAL LEY 27743 -50.000,00', 'Total Neto $ 4.425.000,00'];
      L.cols = [null, null, 'rem', 'rem', 'rem', 'rem', 'rem', 'rem', 'rem', 'nr', 'nr', 'nr', 'nr', 'desc', 'desc', 'desc', 'desc', 'desc', null];
      const r = SS.reciboInterpretar(L);
      const d = { periodo: '2026-10', totales: r.totales, horas: r.horas, montos: r.montos, cantidades: r.cantidades, conceptos: r.conceptos, bruto: r.montos.bruto, neto: r.montos.neto, archivo: 'recibo-ejemplo.pdf' };
      SS.D().recibos = await SS.api('guardarRecibo', d, { difs: [], brutoApp: 0 }); SS.olvidarRecibo('2026-10');
    });
    await w.goto(B + '#recibo?m=2026-10'); await w.waitForSelector('.pl-desc'); await w.waitForTimeout(300); await foto(w, '60-web-recibo-leido');
    const t = await w.$eval('.pdf-lee', x => x.textContent);
    if (!/Sueldo y adicionales/.test(t) || !/Descuentos/.test(t) || !/Neto que cobraste/.test(t)) throw new Error('secciones: ' + t.slice(0, 200));
    await u.evaluate(() => SS.olvidarRecibo('2026-10'));   // lo guardó la otra pestaña
    await u.goto(B + '#recibo?m=2026-10'); await u.waitForSelector('.pl-desc'); await u.waitForTimeout(300); await u.$eval('.pdf-lee', x => x.scrollIntoView()); await foto(u, '60b-recibo-leido');
  });


  await paso('aguinaldo: selector, cálculo y recibo', async () => {
    await w.goto(B + '#recibo?m=2026-06'); await w.waitForSelector('.mesbar [data-mes="1"]'); await w.waitForTimeout(400);
    await w.click('.mesbar [data-mes="1"]'); await w.waitForFunction(() => location.hash === '#recibo?m=2026-06S');
    await w.waitForSelector('.rc-app .cmp-t.mejor'); await w.waitForTimeout(300); await foto(w, '61-web-aguinaldo');
    if (!/Aguinaldo junio 2026/.test(await w.$eval('.mesbar .mes', x => x.textContent))) throw new Error('etiqueta del selector');
    await w.evaluate(async () => {
      const L = ['Cod. Concepto Cant. Sujeto Ret. Exentos Descuentos', '0500 SAC 1ER SEMESTRE 2.000.000,00', '0401 JUBILACION 220.000,00', '0402 LEY 19032 60.000,00', '0408 OBRA SOCIAL (Sind) 60.000,00', 'Total Neto $ 1.660.000,00'];
      L.cols = [null, 'rem', 'desc', 'desc', 'desc', null];
      await SS.estado.guardarSACPrueba(SS.reciboInterpretar(L), 'aguinaldo-ejemplo.pdf');
    });
    await w.waitForSelector('.rc-leido'); await w.waitForTimeout(300); await foto(w, '61b-web-aguinaldo-recibo');
    const sac = await w.evaluate(async () => { const ls = await SS.difsNetas(), x = ls.find(y => y.periodo === '2026-06S'), d = SS.deudaAcumulada(ls); return { venc: SS.desfasePago(), m: SS.mesesSAC('2026-12S'), hay: !!x, suma: !x || Math.abs(x.dif) < 500 || d.auto.concat(d.aFavor).some(y => y.periodo === '2026-06S') }; });
    if (sac.m[0] !== (sac.venc ? '2026-06' : '2026-07') || sac.m.length !== 6 || !sac.hay || !sac.suma) throw new Error('aguinaldo en los totales: ' + JSON.stringify(sac));
    await w.click('.mesbar [data-mes="1"]'); await w.waitForFunction(() => location.hash === '#recibo?m=2026-07');
    await w.click('.mesbar [data-mes="-1"]'); await w.waitForFunction(() => location.hash === '#recibo?m=2026-06S');
    await u.goto(B + '#recibo?m=2026-06S'); await u.waitForSelector('.rc-leido'); await u.waitForTimeout(300); await foto(u, '61c-aguinaldo');
  });


  await paso('subida en franco: no pide arreglo de franco y descanso pago al 50%', async () => {
    const f = await u.evaluate(() => { for (let i = 1; i < 60; i++) { const d = SS.masDias('2026-12-01', i); const t = SS.tipoDia(d); if (t && t.tipo === 'franco' && !(SS.D().dias || []).some(x => x.fecha === d)) return d; } return null; });
    if (!f) throw new Error('sin franco libre');
    await u.goto(B + '#cargar?f=' + f); await u.waitForSelector('[data-clase=subida]'); await u.click('[data-clase=subida]'); await u.waitForTimeout(200);
    await u.click('[data-guardar]'); await u.waitForFunction(() => location.hash === '#calendario', null, { timeout: 15000 });
    if ((await u.evaluate(fe => (SS.D().francos || []).some(x => x.fecha === fe), f))) throw new Error('la subida quedó como franco a favor');
    const c = await u.evaluate(() => SSMotor.clasificarDia({ tramos: [{ a: 8, b: 12, tipo: 'trabajo' }, { a: 12, b: 19, tipo: 'descanso' }, { a: 19, b: 23, tipo: 'trabajo' }], turno: 'dia', clase: 'normal' }));
    if (c.normales !== 4 || c.e50 !== 2 || c.e50n !== 2 || c.total !== 8) throw new Error('descanso: ' + JSON.stringify(c));
    const dc = await u.evaluate(() => SSMotor.descansosCortos([{ fecha: '2026-03-01', tramos: [{ desde: '08:00', hasta: '20:00', tipo: 'trabajo' }, { desde: '20:00', hasta: '22:00', tipo: 'viaje' }] }, { fecha: '2026-03-02', tramos: [{ desde: '05:00', hasta: '08:00', tipo: 'viaje' }, { desde: '08:00', hasta: '20:00', tipo: 'trabajo' }] }], '2026-03-01', '2026-03-31'));
    if (dc.total !== 7 || dc.lista.map(x => x.fecha.slice(8) + ':' + x.horas).join() !== '01:2,02:5') throw new Error('descansos cortos: ' + JSON.stringify(dc));
  });


  await paso('bloque nuevo en el hueco libre (+ Descanso)', async () => {
    await w.goto(B + '#cargar?f=2027-01-20'); await w.waitForSelector('[data-clase=pozo]'); await w.click('[data-clase=pozo]'); await w.click('[data-turno=noche]'); await w.waitForTimeout(200);
    await w.click('[data-agregar=descanso]'); await w.waitForTimeout(200);
    const t = await w.$$eval('.tramo2', fs => fs.map(f => f.querySelector('.tipo-t').textContent.trim() + ' ' + [...f.querySelectorAll('.hora-btn')].map(b => b.textContent.trim()).join('-')));
    if (!t.some(x => /Descanso 10:00-18:00/.test(x))) throw new Error('bloques: ' + t.join(' | '));
    await foto(w, '62-web-descanso-hueco');
  });


  await paso('recibo: descansos de 7 h o menos', async () => {
    await w.goto(B + '#inicio'); await w.waitForTimeout(400);
    await w.evaluate(async () => {
      const D = SS.D();
      for (const f of ['2027-02-10', '2027-02-11', '2027-02-12']) {
        const d = { fecha: f, turno: 'dia', clase: 'pozo', lugar: 'Pozo', alojamiento: 'trailer', nota: '', tramos: [{ desde: '05:00', hasta: '08:00', tipo: 'viaje' }, { desde: '08:00', hasta: '20:00', tipo: 'trabajo' }, { desde: '20:00', hasta: '22:00', tipo: 'viaje' }] };
        await SS.api('guardarDia', d); D.dias = (D.dias || []).filter(x => x.fecha !== f).concat([d]);
      }
      D.dias.sort((a, b) => a.fecha.localeCompare(b.fecha));
      const L = SS.calcularMes('2027-02').liquidacion;
      SS.D().recibos = await SS.api('guardarRecibo', { periodo: '2027-02', horas: { e50: L.horas.e50 + 14, e50n: L.horas.e50n }, montos: {}, cantidades: {}, conceptos: [], bruto: 1, neto: 0 }, {}); SS.olvidarRecibo('2027-02');
    });
    await w.goto(B + '#recibo?m=2027-02'); await w.waitForSelector('.dc-box'); await w.waitForTimeout(300);
    const t = await w.$eval('.dc-box', x => x.textContent);
    if (!/Total\s*14 h/.test(t) || !/La app te suma estas horas al 50%/.test(t) || !/Día 11 \( 7 h \)/.test(t) || !/Total general\s*30 h$/.test(t.trim())) throw new Error('descansos: ' + t);
    await (await w.$('.rc-fav')).screenshot({ path: (process.env.SHOTS || '/tmp') + '/63-descansos.png' });
  });


  await paso('bloque nuevo hasta las 00 cuando no hay hueco en el medio', async () => {
    await w.goto(B + '#cargar?f=2027-01-21'); await w.waitForSelector('[data-clase=pozo]'); await w.click('[data-clase=pozo]'); await w.click('[data-turno=dia]'); await w.waitForTimeout(200);
    await w.click('[data-agregar=descanso]'); await w.waitForTimeout(200);
    const t = await w.$$eval('.tramo2', fs => fs.map(f => f.querySelector('.tipo-t').textContent.trim() + ' ' + [...f.querySelectorAll('.hora-btn')].map(b => b.textContent.trim()).join('-')));
    if (!t.some(x => /Descanso 22:00-00:00/.test(x))) throw new Error('bloques: ' + t.join(' | '));
  });


  await paso('día guardado: cambiar el turno no toca las horas', async () => {
    await u.goto(B + '#cargar?f=2026-12-02'); await u.waitForSelector('.tramo2');
    const antes = await u.$$eval('.tramo2 .hora-btn', x => x.map(y => y.textContent.trim()).join(' '));
    const otro = await u.$eval('[data-turno].on', b => b.dataset.turno === 'dia' ? 'noche' : 'dia');
    await u.click('[data-turno=' + otro + ']'); await u.waitForTimeout(200);
    const desp = await u.$$eval('.tramo2 .hora-btn', x => x.map(y => y.textContent.trim()).join(' '));
    if (antes !== desp) throw new Error(antes + ' -> ' + desp);
  });


  await paso('recargar con la sesión abierta: sin pantalla negra; pestaña nueva abre la sección', async () => {
    await u.goto(B + '#calendario'); await u.waitForSelector('.cal');
    await u.reload(); await u.waitForSelector('.cal', { timeout: 3000 });
    const sp = await u.evaluate(() => { const s = document.getElementById('splash'); return !s || s.hidden || getComputedStyle(s).display === 'none'; });
    if (!sp) throw new Error('se ve la pantalla de carga al recargar');
    if (await u.$('canvas.lluvia')) throw new Error('lluvia al recargar');
    const t = await u.context().newPage(); await t.goto(B + '#recibo'); await t.waitForSelector('#rc', { timeout: 8000 });
    const v = await t.evaluate(() => location.hash + ' ' + document.title); await t.close();
    if (!/recibo/i.test(v)) throw new Error('pestaña nueva: ' + v);
  });
  await paso('abrir un apartado del menú en otra pestaña sin "Recordar mi cuenta": entra directo; después de cerrar sesión no', async () => {
    const c = u.context(), g = await u.evaluate(() => { const r = ['ss_ses', 'ss_disp', 'ss_datos'].map(k => [k, localStorage.getItem(k)]); r.forEach(x => localStorage.removeItem(x[0])); return r; });
    try {
      const t = await c.newPage(); await t.goto(B + '#calendario'); await t.waitForSelector('.cal', { timeout: 5000 });
      if (await t.$('#fIng')) throw new Error('pidió la contraseña');
      if (await t.evaluate(() => localStorage.getItem('ss_ses'))) throw new Error('la sesión quedó guardada en el dispositivo');
      await t.waitForTimeout(1500); if (!await t.$('.cal') || await t.evaluate(() => location.hash) !== '#calendario') throw new Error('se fue del apartado');
      await t.evaluate(() => { SS.olvidarSesion(); location.reload(); }); await t.waitForSelector('#fIng', { timeout: 8000 }); await t.close();
    } finally { await u.evaluate(r => r.forEach(x => x[1] !== null && localStorage.setItem(x[0], x[1])), g); }
  });


  await paso('lo que leyó del recibo: sin huecos en el medio', async () => {
    const pag = await u.evaluate(() => (SS.D().recibos || []).map(r => r.periodo));
    let revisados = 0;
    for (const m of pag) {
      await u.goto(B + '#recibo?m=' + m); await u.waitForTimeout(600);
      const r = await u.evaluate(() => { const ps = [...document.querySelectorAll('.pdf-lee.pl2 > .pl-par')]; return ps.map((p, i) => [...p.children].filter(c => !c.innerHTML.trim()).length && i < ps.length - 1 ? i : -1).filter(i => i >= 0); });
      if (r.length) throw new Error(m + ': hueco en el renglón ' + r.join(','));
      revisados++;
    }
    if (!revisados) throw new Error('no había recibos para revisar');
  });


  await paso('recibo: siempre los 3 carteles y la suma da la diferencia en haberes', async () => {
    const pag = await u.evaluate(() => (SS.D().recibos || []).filter(r => !/S$/.test(r.periodo)).map(r => r.periodo));
    if (!pag.length) throw new Error('no hay recibos');
    for (const m of pag) {
      await u.goto(B + '#recibo?m=' + m); await u.waitForSelector('.rc-fav', { timeout: 8000 });
      const x = await u.evaluate(() => {
        const f = document.querySelector('.rc-fav');
        const num = t => Number(String(t).replace(/[^\d,-]/g, '').replace(',', '.')) || 0;
        const tot = sel => { const e = f.querySelector(sel + ' .fv-cab span b'); return e ? num(e.textContent) : 0; };
        const sb = f.querySelector('.fv-suma b'), kv = sb ? sb.textContent : '';
        const kpi = [...document.querySelectorAll('.kpi')].find(k => /Te faltan en este recibo|Te pagaron de más|no te falta nada/i.test(k.textContent));
        if (!kpi) return { n: -1 };
        return { n: f.querySelectorAll(':scope > .fav, :scope > .con, :scope > .dc-box').length, fav: tot('.fav'), con: tot('.con'), kpi: (/−|-/.test(kv) ? -1 : 1) * num(kv.replace(/[−-]/g, '')) };
      });
      if (x.n !== 3) throw new Error(m + ': carteles ' + x.n);
      if (Math.abs(x.fav - x.con - x.kpi) > 2) throw new Error(m + ': ' + JSON.stringify(x));
    }
    await foto(u, '62-recibo-carteles');
  });


  await paso('importar paritarias 644/12 por enlace: muestra todo antes de guardar', async () => {
    const cod = 'eyIyMDI1LTAxIjp7ImFzaWdWZGFDb21wRmlqYSI6MzAwMDAwfSwiMjAyNi0wNCI6eyJ2OCI6MzU4NDguOTUsImFzaWdWYWNhTXVlcnRhIjozODAwMDB9LCIyMDI2LTA3Ijp7InY4IjozODAwMCwiYXNpZ1ZhY2FNdWVydGEiOjQwMjgwMH0sInBhcml0YXJpYXMiOlt7ImdydXBvIjoiQ2llcnJlIDIwMjQvMjUiLCJub21icmUiOiJDaWVycmUgMjAyNC8yNSAtIGVuZXJvIiwibWVzIjoiMjAyNS0wMSIsInBjdCI6MS44LCJyZW11bmVyYXRpdm8iOnRydWUsInBhc2FBbEJhc2ljbyI6IiIsIm5vdGEiOiJQcmVuc2EgTmV1cXXDqW46IDEuOCUgZW5lIn0seyJncnVwbyI6IkNpZXJyZSAyMDI0LzI1Iiwibm9tYnJlIjoiQ2llcnJlIDIwMjQvMjUgLSBmZWJyZXJvIiwibWVzIjoiMjAyNS0wMiIsInBjdCI6MS41LCJyZW11bmVyYXRpdm8iOnRydWUsInBhc2FBbEJhc2ljbyI6IiIsIm5vdGEiOiIxLjUlIGZlYiJ9LHsiZ3J1cG8iOiJDaWVycmUgMjAyNC8yNSIsIm5vbWJyZSI6IkNpZXJyZSAyMDI0LzI1IC0gbWFyem8iLCJtZXMiOiIyMDI1LTAzIiwicGN0IjoxLjAsInJlbXVuZXJhdGl2byI6dHJ1ZSwicGFzYUFsQmFzaWNvIjoiIiwibm90YSI6IjElIG1hciAodG90YWwgNC4zJSkifSx7ImdydXBvIjoiUGFyaXRhcmlhIDIwMjUvMjYiLCJub21icmUiOiJQYXJpdGFyaWEgMjAyNS8yNiAtIFNOUiBtYXktanVuIiwibWVzIjoiMjAyNS0wNSIsInBjdCI6My4wLCJyZW11bmVyYXRpdm8iOmZhbHNlLCJwYXNhQWxCYXNpY28iOiIyMDI1LTA3Iiwibm90YSI6IkFjdGEgNjQ0LzEyIDAzLzA2LzIwMjUgYXJ0LiAxIn0seyJncnVwbyI6IlBhcml0YXJpYSAyMDI1LzI2Iiwibm9tYnJlIjoiUGFyaXRhcmlhIDIwMjUvMjYgLSBwYXNlIGp1bCIsIm1lcyI6IjIwMjUtMDciLCJwY3QiOjMuMCwicmVtdW5lcmF0aXZvIjp0cnVlLCJwYXNhQWxCYXNpY28iOiIiLCJub3RhIjoiYXJ0LiAxIn0seyJncnVwbyI6IlBhcml0YXJpYSAyMDI1LzI2Iiwibm9tYnJlIjoiUGFyaXRhcmlhIDIwMjUvMjYgLSBTTlIganVsLXNlcCIsIm1lcyI6IjIwMjUtMDciLCJwY3QiOjMuMCwicmVtdW5lcmF0aXZvIjpmYWxzZSwicGFzYUFsQmFzaWNvIjoiMjAyNS0xMCIsIm5vdGEiOiJhcnQuIDIifSx7ImdydXBvIjoiUGFyaXRhcmlhIDIwMjUvMjYiLCJub21icmUiOiJQYXJpdGFyaWEgMjAyNS8yNiAtIHBhc2Ugb2N0IiwibWVzIjoiMjAyNS0xMCIsInBjdCI6My4wLCJyZW11bmVyYXRpdm8iOnRydWUsInBhc2FBbEJhc2ljbyI6IiIsIm5vdGEiOiJhcnQuIDIifSx7ImdydXBvIjoiUGFyaXRhcmlhIDIwMjUvMjYiLCJub21icmUiOiJQYXJpdGFyaWEgMjAyNS8yNiAtIFNOUiBvY3QtZGljIiwibWVzIjoiMjAyNS0xMCIsInBjdCI6My4wLCJyZW11bmVyYXRpdm8iOmZhbHNlLCJwYXNhQWxCYXNpY28iOiIyMDI2LTAxIiwibm90YSI6ImFydC4gMyJ9LHsiZ3J1cG8iOiJQYXJpdGFyaWEgMjAyNS8yNiIsIm5vbWJyZSI6IlBhcml0YXJpYSAyMDI1LzI2IC0gcGFzZSBlbmUiLCJtZXMiOiIyMDI2LTAxIiwicGN0IjozLjAsInJlbXVuZXJhdGl2byI6dHJ1ZSwicGFzYUFsQmFzaWNvIjoiIiwibm90YSI6ImFydC4gMyJ9LHsiZ3J1cG8iOiJQYXJpdGFyaWEgMjAyNS8yNiIsIm5vbWJyZSI6IlBhcml0YXJpYSAyMDI1LzI2IC0gU05SIGVuZS1tYXIiLCJtZXMiOiIyMDI2LTAxIiwicGN0IjozLjAsInJlbXVuZXJhdGl2byI6ZmFsc2UsInBhc2FBbEJhc2ljbyI6IjIwMjYtMDQiLCJub3RhIjoiYXJ0LiA0In0seyJncnVwbyI6IlBhcml0YXJpYSAyMDI1LzI2Iiwibm9tYnJlIjoiUGFyaXRhcmlhIDIwMjUvMjYgLSBwYXNlIGFiciIsIm1lcyI6IjIwMjYtMDQiLCJwY3QiOjMuMCwicmVtdW5lcmF0aXZvIjp0cnVlLCJwYXNhQWxCYXNpY28iOiIiLCJub3RhIjoiYXJ0LiA0In0seyJncnVwbyI6IlBhcml0YXJpYSAyMDI1LzI2Iiwibm9tYnJlIjoiQ2llcnJlIHBhcml0YXJpYSAyMDI1LzI2IiwibWVzIjoiMjAyNi0wNCIsInBjdCI6OC42LCJyZW11bmVyYXRpdm8iOnRydWUsInBhc2FBbEJhc2ljbyI6IiIsIm5vdGEiOiJBY3RhIDE1LzA0LzIwMjY6IGEgYsOhc2ljb3MgeSBhZGljaW9uYWxlcyBzaW4gZXhjZXBjacOzbiAoY2llcnJhIGVuIDIwLjYlKSJ9LHsiZ3J1cG8iOiJQYXJpdGFyaWEgMjAyNi8yNyIsIm5vbWJyZSI6IlBhcml0YXJpYSAyMDI2LzI3IC0ganVsaW8iLCJtZXMiOiIyMDI2LTA3IiwicGN0Ijo2LjAsInJlbXVuZXJhdGl2byI6dHJ1ZSwicGFzYUFsQmFzaWNvIjoiIiwibm90YSI6IkJhc2UgYWJyaWwgMjAyNiJ9LHsiZ3J1cG8iOiJQYXJpdGFyaWEgMjAyNi8yNyIsIm5vbWJyZSI6IlBhcml0YXJpYSAyMDI2LzI3IC0gU05SIGFnby1zZXAiLCJtZXMiOiIyMDI2LTA4IiwicGN0Ijo0LjAsInJlbXVuZXJhdGl2byI6ZmFsc2UsInBhc2FBbEJhc2ljbyI6IjIwMjYtMTAiLCJub3RhIjoiQmFzZSBhYnJpbCAyMDI2In0seyJncnVwbyI6IlBhcml0YXJpYSAyMDI2LzI3Iiwibm9tYnJlIjoiUGFyaXRhcmlhIDIwMjYvMjcgLSBwYXNlIG9jdCIsIm1lcyI6IjIwMjYtMTAiLCJwY3QiOjQuMCwicmVtdW5lcmF0aXZvIjp0cnVlLCJwYXNhQWxCYXNpY28iOiIiLCJub3RhIjoiIn0seyJncnVwbyI6IlBhcml0YXJpYSAyMDI2LzI3Iiwibm9tYnJlIjoiUGFyaXRhcmlhIDIwMjYvMjcgLSBTTlIgb2N0LWRpYyIsIm1lcyI6IjIwMjYtMTAiLCJwY3QiOjMuMCwicmVtdW5lcmF0aXZvIjpmYWxzZSwicGFzYUFsQmFzaWNvIjoiMjAyNy0wMSIsIm5vdGEiOiJCYXNlIGFicmlsIDIwMjYifSx7ImdydXBvIjoiUGFyaXRhcmlhIDIwMjYvMjciLCJub21icmUiOiJQYXJpdGFyaWEgMjAyNi8yNyAtIHBhc2UgZW5lIiwibWVzIjoiMjAyNy0wMSIsInBjdCI6My4wLCJyZW11bmVyYXRpdm8iOnRydWUsInBhc2FBbEJhc2ljbyI6IiIsIm5vdGEiOiIifSx7ImdydXBvIjoiUGFyaXRhcmlhIDIwMjYvMjciLCJub21icmUiOiJQYXJpdGFyaWEgMjAyNi8yNyAtIFNOUiBlbmUtbWFyIiwibWVzIjoiMjAyNy0wMSIsInBjdCI6My4wLCJyZW11bmVyYXRpdm8iOmZhbHNlLCJwYXNhQWxCYXNpY28iOiIyMDI3LTA0Iiwibm90YSI6IkJhc2UgYWJyaWwgMjAyNiJ9LHsiZ3J1cG8iOiJQYXJpdGFyaWEgMjAyNi8yNyIsIm5vbWJyZSI6IlBhcml0YXJpYSAyMDI2LzI3IC0gcGFzZSBhYnIiLCJtZXMiOiIyMDI3LTA0IiwicGN0IjozLjAsInJlbXVuZXJhdGl2byI6dHJ1ZSwicGFzYUFsQmFzaWNvIjoiIiwibm90YSI6IiJ9XX0';
    await a.goto(B + '#inicio'); await a.goto(B + '#admin-config?importar=' + cod); await a.waitForSelector('.hoja [data-ok]'); await foto(a, '60-importar-644');
    const n = await a.evaluate(() => document.querySelectorAll('.hoja tbody tr').length); if (n !== 3 + 19) throw new Error('filas: ' + n);
    await a.click('.hoja [data-cerrar]'); await a.waitForFunction(() => !document.querySelector('.hoja'));
  });

  await paso('planilla de la empresa por enlace: compara y corrige días', async () => {
    const txt = '2027;0201-H0db4p4c0h0;0202FH0n.16p8;0203L-0-~Mudanza;0204--0d.8b4.1b4';
    const cod = Buffer.from(txt).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await u.goto(B + '#inicio'); await u.goto(B + '#planilla?d=' + cod); await u.waitForSelector('.pl-fila'); await foto(u, '61-planilla');
    const n = await u.evaluate(() => document.querySelectorAll('.pl-fila').length); if (n !== 4) throw new Error('filas: ' + n);
    const marcadas = await u.evaluate(() => document.querySelectorAll('.pl-fila [data-i]:checked').length); if (marcadas !== 4) throw new Error('marcadas: ' + marcadas);
    await u.click('#plc [data-ok]'); await u.waitForFunction(() => location.hash === '#calendario', null, { timeout: 30000 });
    const r = await u.evaluate(() => { const D = SS.D().dias; const g = f => D.find(d => d.fecha === f); return [g('2027-02-01'), g('2027-02-02'), g('2027-02-03'), g('2027-02-04')]; });
    if (!r[0] || r[0].clase !== 'pozo' || r[0].alojamiento !== 'hotel') throw new Error('día 1: ' + JSON.stringify(r[0]));
    if (!r[1] || r[1].clase !== 'franco_trabajado' || r[1].turno !== 'noche' || r[1].tramos[0].desde !== '16:00' || r[1].tramos[0].hasta !== '00:00') throw new Error('día 2: ' + JSON.stringify(r[1]));
    if (!r[2] || r[2].clase !== 'licencia' || r[2].nota !== 'Mudanza') throw new Error('día 3: ' + JSON.stringify(r[2]));
    if (!r[3] || r[3].clase !== 'normal' || r[3].tramos.length !== 2) throw new Error('día 4: ' + JSON.stringify(r[3]));
    await u.goto(B + '#inicio'); await u.goto(B + '#planilla?d=' + cod); await u.waitForSelector('#plc section'); 
    const ok = await u.evaluate(() => /Todo coincide/.test(document.querySelector('#plc').textContent)); if (!ok) throw new Error('no quedó igual');
  });

  await paso('bonos según los recibos: deduce, completa y los cuenta en el mes trabajado', async () => {
    await u.goto(B + '#inicio');
    await u.evaluate(async () => {
      SS.D().perfil = await SS.api('guardarPerfil', { misBonos: [], bonos: [] });
      const rec = (periodo, monto, extra) => SS.api('guardarRecibo', { periodo, bruto: 5e6, neto: 4e6, horas: {}, montos: {}, cantidades: {}, conceptos: [{ k: 'bonos', g: 'rem', nombre: 'Bono productividad (pp)', monto, cantidad: null }].concat(extra || []) }, {});
      await rec('2026-08', 98400, [{ k: 'bonos', g: 'rem', nombre: 'Bono montaje/desmontaje (pp)', monto: 5000, cantidad: 1 }, { k: 'nrAsigVianda', g: 'norem', nombre: 'Asignacion vianda', monto: 90000, cantidad: null }, { k: 'd_gan', g: 'desc', nombre: 'Imp ingreso personal ley 27743', monto: 180000, cantidad: null }]); await rec('2026-07', 98437);
      SS.olvidarRecibo('2026-08'); SS.olvidarRecibo('2026-07');
    });
    const defs = [{ id: 901, nombre: 'Productividad (cuadrilla 16)', unidad: 'horas de bombeo', como: 'Mi turno cobra la mitad', criterio: 'Promedio', valor: 0, tramos: [{ desde: 10, hasta: 11.99, valor: 1517 }, { desde: 12, hasta: 13.99, valor: 2000 }, { desde: 14, hasta: 21.99, valor: 2100 }] }, { id: 902, nombre: 'Montaje / desmontaje', unidad: 'medios', valor: 2500, tramos: [] }];
    const cod = Buffer.from(JSON.stringify(defs)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await u.goto(B + '#bonos?d=' + cod); await u.waitForSelector('#bnc .bn-tj'); await foto(u, '61-bonos-tarjetas'); await u.click('#bnc .bn-tj[data-ver="2026-07"]'); await u.waitForSelector('#bnc .bn-mes[data-mes="2026-07"]'); // julio no sale justo: con 12,3 h bombeadas por día se deduce el tramo de 12 (98.437 ÷ 2.000 = 49,22 h; por dos turnos, 12,3 h por día)
    await u.fill('#bnc [data-prom]', '12,3'); await u.press('#bnc [data-prom]', 'Tab');
    const dd = await u.evaluate(() => document.querySelector('#bnc [data-mes="2026-07"]').textContent); if (!/49,2 h/.test(dd) || !/98,4 h/.test(dd) || !/12,3 h/.test(dd) || !/tramo 12 a/.test(dd) || !/Recibo/.test(dd) || !/Deducido/.test(dd)) throw new Error('deducción: ' + dd);
    await foto(u, '62-bonos-recibos');
    await u.click('#bnc [data-volver]'); await u.click('#bnc [data-ok]'); await u.waitForFunction(() => location.hash === '#bonos' && /✓ (Todo g|G)uardado/.test(document.querySelector('#bnc').textContent), null, { timeout: 20000 });
    if (await u.$('#bnc [data-ok]')) throw new Error('quedó un botón sin nada para guardar');
    const mn = await u.evaluate(() => [...document.querySelectorAll('.lado a')].map(a => a.getAttribute('href') + (a.classList.contains('on') ? '*' : ''))); if (mn[mn.findIndex(x => /^#diagrama/.test(x)) + 1] !== '#bonos*') throw new Error('menú: ' + mn);
    if (!await u.evaluate(() => !!document.querySelector('#bnc').firstElementChild.querySelector('a[href^="#perfil"]'))) throw new Error('las tablas no están arriba');
    const s = await u.evaluate(() => { const t = m => SS.sueldoMes(m).bonos.reduce((a, b) => a + b, 0); return [t('2026-07'), t('2026-08'), t('2026-09')]; });
    if (s.join() !== '98437,103400,0') throw new Error('bonos por mes: ' + s);
    // el nombre de la operadora se saca de las tablas, y el lugar sale de los días cargados
    const lg = await u.evaluate(async () => {
      const mb = SS.D().perfil.misBonos.map(b => b.id === 901 ? Object.assign({}, b, { nombre: 'Productividad cuadrilla 16 OPERADORA' }) : b);
      await SS.api('guardarPerfil', { misBonos: mb }); await SS.cargarDatos(); await new Promise(r => setTimeout(r, 600)); await SS.cargarDatos();
      const D = SS.D(); D.dias = D.dias.filter(d => d.fecha.slice(0, 7) !== '2026-08').concat(['03', '04', '05', '09'].map(x => ({ fecha: '2026-08-' + x, clase: 'pozo', lugar: x === '09' ? 'Pozo B' : 'Pozo A', alojamiento: 'hotel', turno: 'dia', tramos: [] })));
      return D.perfil.misBonos.find(b => b.id === 901).nombre + ' / ' + SS.lugaresDelMes('2026-08');
    });
    if (lg !== 'Cuadrilla de 16 / Pozo A (3 al 5) · Pozo B (9)') throw new Error('lugar: ' + lg);
    // un mes ya guardado se puede corregir: se saca un lugar y cambian los días
    await u.evaluate(() => { location.hash = 'perfil'; }); await u.waitForTimeout(600);
    await u.evaluate(() => { SS.diasDeMeses = async () => SS.D().dias; const D = SS.D(), t = [{ desde: '06:00', hasta: '22:00', tipo: 'trabajo' }]; D.dias = D.dias.filter(d => d.fecha.slice(0, 7) !== '2026-07').concat(['01', '02', '03', '04', '05', '06', '07', '08', '20', '21'].map(x => ({ fecha: '2026-07-' + x, clase: 'pozo', lugar: x > '10' ? 'Pozo B' : 'Pozo A', alojamiento: 'hotel', turno: 'dia', tramos: t }))); });
    await u.goto(B + '#bonos?m=2026-07'); await u.waitForSelector('[data-cambiar]'); await u.click('[data-cambiar]'); await u.waitForSelector('[data-lug]');
    // dos lugares en el mismo mes: se carga el promedio de uno y el del otro se deduce con lo que falta (98.437 − 4 × 10,5 × 1.517 = 34.723; ÷ 2.100 = 16,5 h)
    if (await u.$eval('[data-lug$="|1"]', x => x.getAttribute('aria-pressed')) !== 'true') await u.click('[data-lug$="|1"]');
    await u.fill('[data-prom$="|0"]', '10,5'); await u.press('[data-prom$="|0"]', 'Tab');
    if (await u.inputValue('[data-prom$="|1"]') !== '16,5') throw new Error('el otro lugar: ' + await u.inputValue('[data-prom$="|1"]'));
    await u.$eval('[data-rg$="|0"]', x => { x.value = 11; x.dispatchEvent(new Event('input', { bubbles: true })); });
    if (await u.inputValue('[data-prom$="|1"]') !== '15,1') throw new Error('en vivo: ' + await u.inputValue('[data-prom$="|1"]'));
    await u.click('.bn-parte .bn-d.o-d'); if (!await u.$eval('.bn-info:not([hidden])', x => x.textContent.length > 10)) throw new Error('el cuadro no explica');
    await u.click('[data-foco="r"]'); if (!await u.$('.foco-r')) throw new Error('no resalta'); await u.click('[data-foco="r"]');
    await foto(u, '65-bonos-dos-lugares'); await u.click('[data-mes="2026-07"] [data-ok="2026-07"]'); await u.waitForFunction(() => /✓ (Todo g|G)uardado/.test((document.querySelector('#bnc') || {}).textContent), null, { timeout: 20000 });
    const dl = await u.evaluate(() => SS.D().perfil.bonos.filter(b => b.mes === '2026-07').map(b => b.nota).join(' / ')); if (dl !== 'Elegido en Pozo A (1 al 8): 11 h por día, 8 días / Deducido en Pozo B (20 al 21): 15,1 h por día, 2 días') throw new Error('notas: ' + dl);
    if (Math.abs(await u.evaluate(() => SS.sueldoMes('2026-07').bonos.reduce((a, b) => a + b, 0)) - 98437) > 1) throw new Error('los dos lugares no suman el recibo');
    await u.click('[data-cambiar]'); await u.click('[data-lug$="|1"]');
    if (await u.inputValue('[data-prom$="|0"]') !== '12,3') throw new Error('horas por día con un solo lugar: ' + await u.inputValue('[data-prom$="|0"]'));
    await u.click('[data-cancelar]'); if (await u.$('#bnc [data-ok]') || await u.$('[data-lug]')) throw new Error('cancelar no volvió atrás');
    await u.click('[data-cambiar]'); await u.click('[data-lug$="|1"]');
    await foto(u, '65-bonos-editar'); await u.click('[data-mes="2026-07"] [data-ok="2026-07"]'); await u.waitForFunction(() => /✓ (Todo g|G)uardado/.test((document.querySelector('#bnc') || {}).textContent), null, { timeout: 20000 });
    const nt = await u.evaluate(() => SS.D().perfil.bonos.find(b => b.mes === '2026-07').nota); if (nt !== 'Deducido en Pozo A (1 al 8): 12,3 h por día, 8 días') throw new Error('nota: ' + nt);
    // en el control del recibo, productividad y montaje van en renglones separados
    await u.goto(B + '#recibo?m=2026-08'); await u.waitForSelector('.cmp-t.tot');
    const bf = await u.evaluate(() => [...document.querySelectorAll('.cmp-t')].filter(x => /^Bono/.test(x.textContent)).map(x => [...x.children].map(c => c.textContent.replace(/\s/g, ' ')).join('|')));
    if (bf.length !== 2 || !/^Bono productividad.*Ver de qué sale cada bono\|\$ 98\.400\|\$ 98\.400\|✓/.test(bf[0]) || !/^Bono montaje\/desmontaje2 × \$ 2\.500\|\$ 5\.000\|\$ 5\.000\|✓/.test(bf[1])) throw new Error('bonos separados: ' + bf.join(' ; '));
    // la asignación vianda es la mitad del impuesto a las ganancias del recibo
    const av = await u.evaluate(() => { const x = [...document.querySelectorAll('.cmp-t')].find(e => /^Asignación vianda/.test(e.textContent)); return [...x.children].map(c => c.textContent.replace(/\s/g, ' ')).join('|') + (x.classList.contains('no') ? ' no' : ''); });
    if (!/La mitad del impuesto.*180\.000.*\|\$ 90\.000\|\$ 90\.000\|✓$/.test(av)) throw new Error('asignación vianda: ' + av);
    await foto(u, '64-recibo-bonos');
    await u.click('[data-ver-av]'); await u.waitForSelector('.hoja .av-f .num'); if (!/septiembre 2026\s*\$\s180\.000\s*\$\s90\.000\s*\$\s90\.000 ✓/i.test(await u.evaluate(() => document.querySelector('.hoja .av-l').textContent))) throw new Error('historial de asignación vianda');
    await foto(u, '66-asig-vianda'); await u.keyboard.press('Escape'); await u.waitForFunction(() => !document.querySelector('.hoja'));
    // horas de cada día: promedio 12,5 (tramo de 12) y la mitad del total
    await u.waitForFunction(() => { const s = document.getElementById('splash'); return !s || s.hidden || getComputedStyle(s).opacity === '0'; }, null, { timeout: 15000 });
    await u.goto(B + '#cargar?f=2026-12-11'); await u.waitForSelector('[data-bono]'); await u.click('[data-bono]'); await u.waitForSelector('.hoja [name=bdias]');
    await u.fill('.hoja [name=bdias]', '12,40 12.60 12,5'); await u.check('.hoja [name=bmitad]');
    const q = await u.evaluate(() => ['bcant', 'bprom'].map(n => document.querySelector('.hoja [name=' + n + ']').value).join(' ')); if (q !== '18,75 12,5') throw new Error('horas por día: ' + q);
    if (!/37\.500/.test(await u.evaluate(() => document.querySelector('.hoja .bval').textContent))) throw new Error('valor por día'); await foto(u, '63-bono-dias');
    await u.click('.hoja button[data-cerrar]');
  });

  await paso('cargando: en el centro de la pantalla y en el botón de ingresar', async () => {
    await u.keyboard.press('Escape'); await u.goto(B + '#inicio'); await u.waitForSelector('.tta');
    const c = await u.evaluate(() => { SS.pintar('prueba', 'Prueba', '', '<div id="pr"><div class="esqueleto"></div><div class="esqueleto"></div></div>'); const s = document.querySelector('.cargando svg').parentNode.getBoundingClientRect(), t = document.querySelector('.cargando').textContent.trim(), n = document.querySelectorAll('.esqueleto').length; document.querySelector('#pr').innerHTML = 'listo'; return [t, n, Math.abs(s.left + s.right - innerWidth), Math.abs(s.top + s.bottom - innerHeight), !!document.querySelector('.cargando')]; });
    if (c[0] !== 'Cargando' || c[1] || c[2] > 2 || c[3] > 2 || c[4]) throw new Error('cargando: ' + c); await u.evaluate(() => SS.ir());
    const x = await (await browser.newContext()).newPage(); await x.goto(B); await x.waitForSelector('#fIng');
    await x.evaluate(() => { SS.llamar = () => new Promise((_, no) => setTimeout(() => no(new Error('sin conexión')), 900)); }); await x.fill('[name=usuario]', 'ana'); await x.fill('[name=clave]', 'x'); await x.click('.lg-btn');
    if (await x.$eval('.lg-btn', b => b.textContent.trim() + (b.querySelector('.cg-btn svg') ? '+' : '') + b.disabled) !== 'Ingresando…+true') throw new Error('botón: ' + await x.textContent('.lg-btn'));
    await x.waitForFunction(() => document.querySelector('.lg-btn').textContent === 'Ingresar'); await x.context().close();
  });

  await paso('loader del centro: verde con tilde al guardar, rojo al borrar y sin tilde si falla', async () => {
    await u.goto(B + '#inicio'); await u.waitForSelector('.tta');
    const r = await u.evaluate(async () => {
      const es = ms => new Promise(r => setTimeout(r, ms)), out = [], C = () => document.querySelector('#centro'), b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Guardar'; document.querySelector('#app').appendChild(b);
      const una = async (fn, modo) => { const p = SS.conBoton(b, fn, modo); await es(150); const o = C(), q = o && [o.className, !!o.querySelector('i'), document.querySelectorAll('#centro').length]; await p; const des = b.disabled || b.style.visibility || b.textContent; await es(750); const ok = !!(C() && C().classList.contains('ok')), t = (document.querySelector('.toast') || {}).textContent || ''; await es(1300); out.push([q && q[0], ok, t, des, !!C()].join('|')); };
      await una(async () => { await es(300); SS.toast('Quedó'); }); await una(async () => { await es(300); }, 'rojo'); await una(async () => { await es(300); throw new Error('falló'); }); await una(async () => { throw new Error('falta un dato'); });
      b.remove(); return out;
    });
    const q = ['va|true|Quedó|Guardar|false', 'rojo va|true||Guardar|false', 'va|false|falló|Guardar|false', '|false|falta un dato|Guardar|false']; r.forEach((x, i) => { if (i === 1 ? !x.startsWith('rojo va|true|') : x !== q[i]) throw new Error('loader ' + i + ': ' + x); });
  });

  await paso('calendario: mantener presionado un día, elegir varios y borrarlos', async () => {
    await u.setViewportSize({ width: 390, height: 844 }); await u.goto(B + '#inicio');
    const antes = await u.evaluate(async () => { for (const d of ['04', '05', '06', '07']) await SS.api('guardarDia', { fecha: '2025-03-' + d, turno: 'dia', clase: 'normal', lugar: 'Base', alojamiento: 'casa', tramos: [{ desde: '08:00', hasta: '16:00', tipo: 'trabajo' }], nota: '' });
      const D = SS.D(), r = await SS.api('mes', '2025-03'); D.dias = D.dias.filter(d => !/^2025-03/.test(d.fecha)).concat(r.dias); SS.estado.mes = '2025-03'; SS.estado.diaSel = ''; return r.dias.length; });
    if (antes !== 4) throw new Error('no cargó los 4 días: ' + antes);
    await u.goto(B + '#calendario'); const c = d => `.cal [data-f="2025-03-${d}"]`; await u.waitForSelector(c('04'));
    const largo = async (d, ms, mv) => { const q = await (await u.$(c(d))).boundingBox(); await u.mouse.move(q.x + 15, q.y + 20); await u.mouse.down(); if (mv) await u.mouse.move(q.x + 15, q.y + 60); await u.waitForTimeout(ms); await u.mouse.up(); };
    await largo('04', 600, true); if (await u.$('.cal.eligiendo')) throw new Error('arrastrar no es mantener presionado');
    await largo('04', 600); if (!await u.$('.cal.eligiendo ' + c('04').slice(5) + '.eleg')) throw new Error('no entró a elegir'); if (await u.$('.cal .eleg.sel')) throw new Error('abrió el día');
    await u.click(c('05')); await u.click(c('06')); await u.click(c('06')); await u.click(c('10')); await u.click(c('06'));
    if (await u.textContent('.cal-sel b') !== '3 días elegidos') throw new Error('cuenta: ' + await u.textContent('.cal-sel b'));
    await foto(u, '73-calendario-elegir'); await u.click('[data-sel-borrar]'); await u.waitForSelector('.hoja'); if (!/los días 4, 5 y 6 de marzo/.test(await u.textContent('.hoja'))) throw new Error('pregunta: ' + await u.textContent('.hoja'));
    await foto(u, '74-calendario-confirmar'); await u.click('.hoja [data-r="1"]'); await u.waitForFunction(() => !SS.D().dias.some(d => /^2025-03-0[456]/.test(d.fecha)) && !document.querySelector('.cal.eligiendo'), null, { timeout: 15000 });
    const q = await u.evaluate(async () => (await SS.api('mes', '2025-03')).dias.map(d => d.fecha).join()); if (q !== '2025-03-07') throw new Error('quedó: ' + q);
    await u.waitForFunction(() => !document.querySelector('#centro')); await u.click('[data-elegir]'); await u.click('[data-sel-todos]'); if (await u.textContent('.cal-sel b') !== '1 día elegido') throw new Error('todos'); await u.keyboard.press('Escape'); if (await u.$('.cal.eligiendo')) throw new Error('Escape');
    await u.click(c('07')); if (!await u.$(c('07') + '.sel')) throw new Error('después no abre el día'); await u.evaluate(async () => { await SS.api('borrarDia', '2025-03-07'); SS.D().dias = SS.D().dias.filter(d => !/^2025-03/.test(d.fecha)); SS.estado.mes = ''; SS.estado.diaSel = ''; });
  });

  await paso('permisos obligatorios: sin el apartado de ubicación, y si falta uno la app no abre', async () => {
    G.__.establecerUsuario_('permisos', 'claveSegura1', 'usuario'); const x = await nuevo();
    await x.addInitScript(() => {
      const lee = () => JSON.parse(localStorage.getItem('t-perm') || '{"n":"prompt","g":"prompt","c":"prompt","si":["n","c"]}'), pon = (k, v) => { const o = lee(); o[k] = v; localStorage.setItem('t-perm', JSON.stringify(o)); return v; }; window.tPon = pon;
      const pide = k => lee()[k] === 'prompt' ? pon(k, lee().si.includes(k) ? 'granted' : 'denied') : lee()[k];
      Object.defineProperty(Notification, 'permission', { get: () => ({ prompt: 'default' })[lee().n] || lee().n }); Notification.requestPermission = async () => pide('n');
      navigator.permissions.query = async ({ name }) => ({ state: lee()[name === 'camera' ? 'c' : 'g'] });
      navigator.geolocation.getCurrentPosition = (ok, mal) => pide('g') === 'granted' ? ok({ coords: { latitude: -38.35, longitude: -68.79 } }) : mal({ code: 1 });
      navigator.mediaDevices.enumerateDevices = async () => [{ kind: 'videoinput' }]; navigator.mediaDevices.getUserMedia = async () => { if (pide('c') !== 'granted') throw new Error('no'); return { getTracks: () => [] }; };
    });
    const falta = () => x.$eval('#bloq .lema b', e => e.textContent), vuelve = () => x.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await x.goto(B); await x.fill('[name=usuario]', 'permisos'); await x.fill('[name=clave]', 'claveSegura1'); await x.click('.lg-btn'); await x.waitForSelector('#pSi');
    const ap = await x.$$eval('.permiso b', e => e.map(y => y.textContent).join()); if (ap !== 'Notificaciones,Cámara y archivos') throw new Error('apartados: ' + ap);
    if (!/ubicación/.test(await x.textContent('.caja'))) throw new Error('no avisa que pide la ubicación');
    await foto(x, '70-permisos'); await x.click('#pNo'); await x.waitForSelector('#bloq'); if (await falta() !== 'Notificaciones, Ubicación, Cámara') throw new Error('No: ' + await falta());
    await x.click('#bSeguir'); await x.waitForFunction(() => (document.querySelector('#bloq .lema b') || {}).textContent === 'Ubicación'); await foto(x, '71-permisos-falta');
    await x.evaluate(() => { location.hash = 'calendario'; }); await x.waitForTimeout(200); if (!await x.$('#bloq')) throw new Error('se pudo entrar cambiando la dirección');
    await x.reload(); await x.waitForSelector('#bloq'); await x.evaluate(() => tPon('g', 'granted')); await vuelve(); await x.waitForSelector('.cal', { timeout: 15000 });
    await x.waitForFunction(() => !document.querySelector('#splash') || document.querySelector('#splash').hidden); await x.evaluate(() => tPon('c', 'denied')); await vuelve(); await x.waitForSelector('#bloq'); if (await falta() !== 'Cámara') throw new Error('sacó la cámara: ' + await falta());
    await x.reload(); await x.waitForSelector('#bloq'); if (await x.$('.cal')) throw new Error('pintó la app sin permisos');
    await x.click('#bCerrar'); await x.waitForSelector('#fIng'); await x.context().close();
  });

  await paso('restaurar la contraseña: pide la provisoria, obliga a elegir una nueva y entra', async () => {
    G.__.establecerUsuario_('olvido', 'claveVieja1', 'usuario', 'olvido@gmail.com'); const x = await nuevo(); await x.goto(B); await x.waitForSelector('#fIng');
    await x.click('#aOlv'); if (!/Escribí tu usuario/.test(await x.textContent('#eIng'))) throw new Error('sin usuario');
    await x.fill('[name=usuario]', 'olvido'); for (let i = 0; i < 3; i++) { await x.fill('[name=clave]', 'mala' + i); await x.click('.lg-btn'); await x.waitForFunction(() => /incorrectos/.test(document.querySelector('#eIng').textContent) && !document.querySelector('.lg-btn').disabled); }
    await x.waitForSelector('.hoja'); await foto(x, '68-olvido-3-veces'); await x.click('[data-r="1"]'); await x.waitForSelector('#eIng.ok'); await foto(x, '69-olvido-enviada');
    const prov = /es: (\w{10})/.exec(G.correos[G.correos.length - 1].body)[1]; await x.fill('[name=clave]', prov); await x.click('.lg-btn'); await x.waitForSelector('#fNue'); await foto(x, '70-olvido-nueva');
    await x.fill('[name=clave]', 'claveNueva1'); await x.fill('[name=clave2]', 'claveNueva2'); await x.click('.lg-btn'); if (!/no coinciden/.test(await x.textContent('#eNue'))) throw new Error('no comparó'); await x.fill('[name=clave2]', 'claveNueva1'); await x.click('.lg-btn'); await x.waitForSelector('#pSi');
    await x.context().close();
  });

  await paso('sin conexión: tapa la app, no pierde la sesión y sigue sola al volver', async () => {
    await u.goto(B + '#inicio'); await u.waitForSelector('.tta'); const ses = () => u.evaluate(() => JSON.stringify([SS.sesion && SS.sesion.usuario, SS.tokenDispositivo()]));
    const antes = await ses(); await u.context().setOffline(true); await u.waitForSelector('#sinRed'); await u.click('.sr-b'); await u.waitForFunction(() => document.querySelector('.sr-b').textContent === 'Reintentar');
    await u.context().setOffline(false); await u.waitForSelector('#sinRed', { state: 'detached' }); if (!await u.$('.tta')) throw new Error('se perdió la pantalla');
    // la app se abre y el servidor no responde: queda el aviso y la sesión sigue guardada
    await u.evaluate(() => { const f = window.fetch; window.fetch = (x, o) => o && o.method === 'POST' ? Promise.reject(new TypeError('red')) : f(x, o); SS.iniciar(); }); await u.waitForSelector('#sinRed');
    if (await ses() !== antes) throw new Error('perdió la sesión'); await Promise.all([u.waitForNavigation(), u.click('.sr-b')]); await u.waitForSelector('.tta'); if (await u.$('#sinRed') || await ses() !== antes) throw new Error('no volvió');
  });

  await paso('bonos según las pantallas: torta, calendario angosto y avisos sin encimarse', async () => {
    await u.keyboard.press('Escape'); await u.waitForFunction(() => !document.querySelector('.hoja'));
    await u.goto(B + '#inicio'); await u.waitForSelector('.tta'); const vp = u.viewportSize();
    const li = await u.$$eval('.tta li', x => x.map(y => y.textContent)); if (li.length && (li.length !== 3 || !/Normales/.test(li[0]))) throw new Error('torta: ' + li);
    await u.setViewportSize({ width: 1912, height: 900 }); await u.goto(B + '#calendario'); await u.goto(B + '#inicio'); await u.waitForSelector('#graf-anio [data-tip]');
    const m = await u.evaluate(() => { const c = document.querySelector('.hero-mes'), x = c.getBoundingClientRect(), y = c.querySelector('.mesbar').getBoundingClientRect(); return Math.abs((x.left + x.right) - (y.left + y.right)); }); if (m > 2) throw new Error('selector sin centrar: ' + m);
    const col = await u.evaluate(() => { const h = document.documentElement, t = h.dataset.tema, d = document.createElement('i'); document.body.append(d); const r = ['noche', 'dia'].map(m => { h.dataset.tema = m; return ['dia', 'noche', 'franco', 'fer', 'ft', 'lic', 'comp', 'sub', 'baj', 'vac'].map(k => { d.className = 'k-' + k; return getComputedStyle(d).getPropertyValue('--kc').trim(); }).join(); }); h.dataset.tema = t; d.className = ''; d.hidden = true; return r; });
    if (col[0] !== col[1]) throw new Error('el calendario cambia de color con el modo: ' + col.join(' / '));
    const rev = await u.$eval('.hero-g a:last-child', x => { const c = x.getBoundingClientRect(), b = x.querySelector('b').getBoundingClientRect(); return Math.abs(c.left + c.right - b.left - b.right); }); if (rev > 2) throw new Error('recuadro del recibo descentrado ' + rev);
    const dl = async () => (await u.$eval('.detalle-liq .dl-v', x => x.innerText)).trim(); if (await dl() !== 'Ver detalles') throw new Error('detalle cerrado: ' + await dl()); await u.click('.detalle-liq summary'); if (await dl() !== 'Ocultar detalles') throw new Error('detalle abierto: ' + await dl()); await u.click('.detalle-liq summary');
    const ult = (await u.$$('#graf-anio [data-tip]')).pop(); await ult.scrollIntoViewIfNeeded(); await u.waitForTimeout(500); await ult.hover(); await u.waitForSelector('.tip'); const tp = await u.$eval('.tip', x => { const r = x.getBoundingClientRect(); return [r.right <= innerWidth, r.width >= 110, r.height < 130].join(); }); if (tp !== 'true,true,true') throw new Error('detalle de diciembre: ' + tp);
    await foto(u, '68-inicio-web'); await u.mouse.move(5, 5);
    for (const w of [320, 360, 390]) {
      await u.setViewportSize({ width: w, height: 780 }); await u.goto(B + '#perfil');
      for (const h of ['calendario', 'inicio', 'ajustes', 'bonos']) {
        await u.goto(B + '#' + h); await u.waitForTimeout(350);
        if (h === 'calendario') await u.evaluate(() => document.querySelectorAll('.cal button small').forEach(x => { x.textContent = 'Vacaciones largas'; }));
        const sw = await u.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (sw > 0) throw new Error(h + ' se sale ' + sw + ' px en ' + w + ': ' + await u.evaluate(() => [...document.querySelectorAll('body *')].filter(x => x.getBoundingClientRect().right > innerWidth + 0.5).slice(0, 6).map(x => x.outerHTML.slice(0, 90)).join(' | ')));
      }
    }
    for (const w of [390, 1500]) {
      await u.setViewportSize({ width: w, height: 900 }); await u.goto(B + '#perfil'); await u.goto(B + '#ajustes'); await u.waitForSelector('#cfNotif .tag');
      const enc = await u.evaluate(() => { const t = document.querySelector('#cfNotif .tag'); return t.getBoundingClientRect().top - t.closest('.cf-tx').querySelector('b').getBoundingClientRect().bottom; }); if (enc < 0) throw new Error('la etiqueta tapa el texto: ' + enc);
    }
    if (/ubicación/i.test(await u.$eval('#cfPriv', x => x.closest('section').textContent))) throw new Error('sigue la ubicación');
    await u.setViewportSize(vp);
  });

  await paso('bonos según la cuadrilla elegida: se corrige aunque cierre justo, y falta la de menos gente', async () => {
    await u.goto(B + '#inicio');
    await u.evaluate(async () => {
      const t = (a, b, c) => ({ desde: a, hasta: b, valor: c }), cu = (n, v) => ({ id: 9000 + n, nombre: 'Cuadrilla de ' + n, unidad: 'horas', como: 'Mi turno cobra la mitad', tramos: [t(12, 13.99, v), t(14, 15.99, v + 500)] });
      SS.D().perfil = await SS.api('guardarPerfil', { misBonos: [cu(15, 2300), cu(16, 2000)], bonos: [] });
      for (const r of await SS.api('recibos')) await SS.api('borrarRecibo', r.periodo);
      SS.D().recibos = await SS.api('guardarRecibo', { periodo: '2026-07', bruto: 5e6, neto: 4e6, horas: {}, montos: {}, cantidades: {}, conceptos: [{ k: 'bonos', g: 'rem', nombre: 'Bono productividad (pp)', monto: 100000, cantidad: 40 }] }, {});
    });
    await u.goto(B + '#bonos?m=2026-07'); await u.waitForSelector('#bnc [data-cuad]');
    for (const [w, n] of [[1500, 2], [390, 1]]) {
      await u.setViewportSize({ width: w, height: 900 }); const c = await u.$eval('#bnc .bn-2', x => getComputedStyle(x).gridTemplateColumns.split(' ').length); if (c !== n) throw new Error('partes del detalle en ' + w + ': ' + c);
      if (n === 2) { const cd = await u.$$eval('#bnc .bn-st .bn-est', x => x.map(e => { const a = e.getBoundingClientRect(), b = e.parentNode.getBoundingClientRect(); return Math.abs(a.left + a.right - b.left - b.right); })); if (!cd.length || cd.some(d => d > 2)) throw new Error('estado sin centrar: ' + cd); if (await u.$eval('#bnc .bn-frase', x => getComputedStyle(x).textAlign) !== 'center') throw new Error('frase sin centrar'); }
      const sw = await u.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (sw > 0) throw new Error('el detalle se sale ' + sw + ' px en ' + w);
    }
    const ch = await u.$$eval('#bnc [data-cuad]', x => x.map(y => y.textContent + (y.classList.contains('on') ? '*' : ''))); if (ch.join() !== '14,15,16*,17') throw new Error('cuadrillas: ' + ch);
    await u.click('#bnc [data-cuad$="|2601614"]'); const tx = await u.$eval('#bnc .bn-ojo', x => x.textContent); if (!/faltan/.test(tx) || !/estimados/.test(tx)) throw new Error(tx);
    // Cancelar (a la izquierda de Guardar) deja todo como estaba
    const bt = await u.$$eval('#bnc .bn-pie button', x => x.map(y => y.textContent)); if (bt.join() !== 'Cancelar,Guardar julio') throw new Error('botones: ' + bt);
    await u.click('#bnc [data-cancelar]'); if (await u.$('#bnc .bn-ojo') || await u.$eval('#bnc .bn-cu .chip.on', x => x.textContent) !== '16') throw new Error('cancelar no volvió atrás'); await u.click('#bnc [data-cuad$="|2601614"]');
    await u.click('#bnc [data-ok]'); await u.waitForFunction(() => /✓ (Todo g|G)uardado/.test(document.querySelector('#bnc').textContent), null, { timeout: 20000 });
    const b = await u.evaluate(() => SS.D().perfil.bonos.concat(SS.D().perfil.misBonos.filter(x => x.id === 2601614).map(x => x.tramos[1].valor))); if (b.length !== 2 || b[0].tipo !== 'u:2601614' || b[0].cantidad !== 40 || !(b[1] > 2800)) throw new Error(JSON.stringify(b));
    await u.goto(B + '#inicio'); await u.goto(B + '#bonos?m=2026-07'); await u.waitForSelector('#bnc .chip.on'); if (await u.$('#bnc [data-ok]') || await u.$eval('#bnc .bn-cu .chip.on', x => x.textContent) !== '14') throw new Error('no quedó elegida');
    await u.goto(B + '#cargar?f=2026-07-10'); await u.waitForSelector('[data-bono]'); await u.click('[data-bono]'); await u.waitForSelector('.hoja [data-bt]');
    const op = await u.$$eval('.hoja [data-bt] b', x => x.map(y => y.textContent).slice(0, 4)); if (op.join() !== 'Cuadrilla de 13,Cuadrilla de 14,Cuadrilla de 15,Cuadrilla de 16') throw new Error('cargar día: ' + op);
    await u.keyboard.press('Escape'); await u.waitForFunction(() => !document.querySelector('.hoja'));
    // julio: dos tandas en el mismo lugar con cuadrillas distintas (22 h × 2.800 + 19 h × 2.000 = 99.600 y 41 h). Agosto: un valor por hora que no es de ninguna tabla
    await u.evaluate(async () => {
      const D = SS.D(), t = [{ desde: '06:00', hasta: '22:00', tipo: 'trabajo' }], dia = f => ({ fecha: f, clase: 'pozo', lugar: 'Pozo A', alojamiento: 'hotel', turno: 'dia', tramos: t });
      SS.diasDeMeses = async () => D.dias; D.dias = D.dias.filter(d => !/^2026-0[78]/.test(d.fecha)).concat(['07-01', '07-02', '07-03', '07-10', '07-11', '07-12', '08-01', '08-02', '08-03', '08-04', '08-05'].map(x => dia('2026-' + x)));
      D.perfil = await SS.api('guardarPerfil', { misBonos: D.perfil.misBonos.filter(b => b.id !== 2601614), bonos: [{ mes: '2026-07', tipo: 'u:9015', cantidad: 35.57, promedio: 14, nota: 'Deducido en Pozo A (1 al 3, 10 al 12): 12,9 h por día, 5,5 días' }] });
      const rec = (periodo, monto, cantidad) => SS.api('guardarRecibo', { periodo, bruto: 5e6, neto: 4e6, horas: {}, montos: {}, cantidades: {}, conceptos: [{ k: 'bonos', g: 'rem', nombre: 'Bono productividad (pp)', monto, cantidad }] }, {});
      await rec('2026-07', 99600, 41); D.recibos = await rec('2026-08', 40722, 33);
    });
    await u.goto(B + '#bonos?m=2026-07'); await u.waitForSelector('#bnc [data-mes="2026-07"]'); const tj = s => u.$eval(s, x => x.textContent.replace(/\s+/g, ' '));
    const jl = await tj('#bnc [data-mes="2026-07"]'); if (!/Cierra justo/.test(jl) || !/1 al 3/.test(jl) || !/22 h × \$ 2\.800/.test(jl) || !/19 h × \$ 2\.000/.test(jl) || !/14,7 h/.test(jl) || !/12,7 h/.test(jl)) throw new Error('dos tandas: ' + jl);
    await u.click('#bnc .bn-nav2 .sig'); await u.waitForSelector('#bnc [data-mes="2026-08"]'); const ag = await tj('#bnc [data-mes="2026-08"]'); if (!/13,2 h/.test(ag) || !/¿Cuántos eran\?/.test(ag) || !/no se puede deducir/.test(ag)) throw new Error('valor suelto: ' + ag);
    await u.click('#bnc [data-mes="2026-08"] [data-cuad$="|9016"]'); const tt = await tj('#bnc [data-mes="2026-08"]'); if (!/16personas/.test(tt) || !/33 h × \$ 1\.234/.test(tt) || !/No es de ningún tramo, usaron otra referencia/.test(tt) || /estimada|Pagaron/.test(tt) || !await u.$('#bnc .bn-ref-m svg')) throw new Error('elegir con valor suelto: ' + tt);
    await foto(u, '67-bonos-tandas'); await u.click('#bnc [data-volver]'); await u.setViewportSize({ width: 1500, height: 900 }); { const cd = await u.$$eval('#bnc .bn-st .bn-est', x => x.map(e => { const a = e.getBoundingClientRect(), b = e.parentNode.getBoundingClientRect(); return Math.abs(a.left + a.right - b.left - b.right); })); if (!cd.length || cd.some(d => d > 2)) throw new Error('estado sin centrar: ' + cd); } await u.setViewportSize({ width: 390, height: 900 }); await u.click('#bnc .bn-top [data-ok]'); await u.waitForFunction(() => /✓ (Todo g|G)uardado/.test(document.querySelector('#bnc').textContent), null, { timeout: 20000 });
    await u.goto(B + '#inicio'); await u.goto(B + '#bonos?m=2026-08'); await u.waitForSelector('#bnc [data-mes="2026-08"] .chip.on'); if (await u.$('#bnc [data-ok]') || await u.$eval('#bnc [data-mes="2026-08"] .chip.on', x => x.textContent) !== '16') throw new Error('las tandas no quedaron guardadas');
    if (await u.evaluate(() => SS.sueldoMes('2026-07').bonos.reduce((a, b) => a + b, 0)) !== 99600) throw new Error('las tandas no suman el recibo');
    if (Math.abs(await u.evaluate(() => SS.sueldoMes('2026-08').bonos.reduce((a, b) => a + b, 0)) - 40722) > 0.01) throw new Error('la cuadrilla elegida cambió la cuenta del recibo');
    await u.click('#bnc [data-mes="2026-08"] [data-cuad$="|x|0"]'); if (!/no se puede deducir/.test(await tj('#bnc [data-mes="2026-08"]'))) throw new Error('volver a No sé');
    await u.click('#bnc [data-cancelar]'); if (await u.$('#bnc [data-ok]') || await u.$('#bnc [data-cancelar]') || await u.$eval('#bnc [data-mes="2026-08"] .chip.on', x => x.textContent) !== '16') throw new Error('cancelar no volvió a lo guardado');
  });
  await browser.close(); srv.close();
  console.log(errores.length ? '\nERRORES:\n' + errores.join('\n') : '\nSin errores');
  process.exit(errores.length ? 1 : 0);
})();
