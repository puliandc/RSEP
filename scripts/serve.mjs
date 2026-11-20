import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8766;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

const server = http.createServer(async (req, res) => {
    try {
        const rawPath = decodeURIComponent((req.url || '/').split('?')[0]);
        if (rawPath === '/favicon.ico') {
            res.writeHead(204);
            res.end();
            return;
        }
        const safeRel = path.normalize(rawPath === '/' ? '/index.html' : rawPath).replace(/^(\.\.(\/|\\|$))+/, '');
        const targetPath = path.join(ROOT, safeRel);

        if (!targetPath.startsWith(ROOT)) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
        }

        const data = await fs.readFile(targetPath);
        const ext = path.extname(targetPath).toLowerCase();
        res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Cache-Control': 'no-cache'
        });
        res.end(data);
    } catch {
        res.writeHead(404);
        res.end('Not Found');
    }
});

server.listen(PORT, () => {
    console.log(`《画中诡事录》网页版已启动: http://127.0.0.1:${PORT}/index.html (同时支持 http://localhost:${PORT}/index.html)`);
});
