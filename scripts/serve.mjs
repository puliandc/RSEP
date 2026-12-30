import http from 'node:http';
import { isGamePath } from './web-paths.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = await fs.realpath(fileURLToPath(new URL('../', import.meta.url)));
const PORT = Number(process.env.PORT) || 8766;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.mp3': 'audio/mpeg'
};

const server = http.createServer(async (req, res) => {
    try {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.writeHead(405, { Allow: 'GET, HEAD' });
            res.end();
            return;
        }
        const rawPath = decodeURIComponent((req.url || '/').split('?')[0]);
        if (rawPath === '/favicon.ico') {
            res.writeHead(204);
            res.end();
            return;
        }
        const urlPath = rawPath === '/' ? '/index.html' : rawPath;
        const targetPath = path.join(ROOT, urlPath);
        // Reject links in any path segment, including a linked asset directory.
        if (!isGamePath(urlPath) || await fs.realpath(targetPath) !== targetPath) {
            res.writeHead(404);
            res.end('Not Found');
            return;
        }

        const data = await fs.readFile(targetPath);
        const ext = path.extname(targetPath).toLowerCase();
        res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext],
            'Cache-Control': 'no-cache'
        });
        res.end(data);
    } catch {
        res.writeHead(404);
        res.end('Not Found');
    }
});

server.listen(PORT, '127.0.0.1', () => {
    console.log(`《画中诡事录》网页版已启动 http://127.0.0.1:${PORT}/`);
});
