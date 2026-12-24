import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
createServer(async (req, res) => {
  const path = req.url === '/' ? 'preview.html' : req.url.slice(1);
  if (path !== 'preview.html' && !/^profile\/cards\/[\w-]+\.svg$/.test(path)) return res.writeHead(404).end();
  try {
    const body = await readFile(path);
    res.writeHead(200, { 'content-type': path.endsWith('svg') ? 'image/svg+xml' : 'text/html; charset=utf-8' }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(3000, '127.0.0.1', () => console.log('http://localhost:3000'));
