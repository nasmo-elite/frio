// Aperçu local sous le même sous-chemin que GitHub Pages.
// Usage : node tools/serve.mjs [port]  puis ouvrir http://localhost:4173/frio-menu/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png' };

export function serve(port) {
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + path.posix.normalize(url.replace(/^\/frio-menu/, '') || '/').replace(/\/$/, '/index.html'));
    if (!url.startsWith('/frio-menu/') || !file.startsWith(root + path.sep) || file.includes(`${path.sep}.git`)) {
      res.writeHead(404).end();
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2] ?? 4173);
  await serve(port);
  console.log(`http://localhost:${port}/frio-menu/`);
}
