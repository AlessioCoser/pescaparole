// Server statico minimo per le prove: serve la radice del progetto, come GitHub Pages.
const http = require('http');
const fs = require('fs');
const path = require('path');

const RADICE = path.join(__dirname, '..');
const TIPI = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png',
};
const porta = Number(process.argv[2]) || 8787;

http.createServer((req, res) => {
  let file = path.normalize(path.join(RADICE, decodeURIComponent(req.url.split('?')[0])));
  if (!file.startsWith(RADICE)) { res.writeHead(403); res.end(); return; }
  if (file.endsWith(path.sep)) file = path.join(file, 'index.html');
  fs.readFile(file, (err, dati) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TIPI[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(dati);
  });
}).listen(porta, '127.0.0.1');
