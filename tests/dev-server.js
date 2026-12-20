/* Servidor de desarrollo: sirve docs/ y responde la API con Code.gs corriendo en el simulador de Apps Script. */
const http = require('http'), fs = require('fs'), path = require('path');
const { crearEntorno } = require('./gas-mock');
function iniciar(puerto, preparar) {
  const G = crearEntorno();
  if (preparar) preparar(G);
  const raiz = path.join(__dirname, '..', 'docs');
  const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const srv = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/api') {
      let b = ''; req.on('data', c => b += c); req.on('end', () => {
        const out = G.doPost({ postData: { contents: b } }).getContent();
        res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(out);
      }); return;
    }
    let u = decodeURIComponent(req.url.split('?')[0]); if (u === '/') u = '/index.html';
    if (u === '/config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end("window.SS_CFG={API:'/api',FCM:null,FCM_VAPID:'',VERSION:'dev'};"); return; }
    const f = path.join(raiz, path.normalize(u));
    if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no'); return; }
    res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  return new Promise(ok => srv.listen(puerto, () => ok({ srv, G })));
}
module.exports = { iniciar };
if (require.main === module) iniciar(Number(process.argv[2]) || 8080, G => G.__.establecerUsuario_('admin', 'claveSegura1', 'admin')).then(() => console.log('http://localhost:' + (process.argv[2] || 8080)));
