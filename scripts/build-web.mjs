import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

async function copyRecursive(srcDir, dstDir, filterFn) {
    await fs.mkdir(dstDir, { recursive: true });
    const entries = await fs.readdir(srcDir, { withFileTypes: true });
    let count = 0;

    for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const srcPath = path.join(srcDir, entry.name);
        const dstPath = path.join(dstDir, entry.name);

        if (entry.isDirectory()) {
            count += await copyRecursive(srcPath, dstPath, filterFn);
        } else if (entry.isFile()) {
            if (filterFn && !filterFn(entry.name, srcPath)) continue;
            await fs.copyFile(srcPath, dstPath);
            count += 1;
        }
    }
    return count;
}

async function main() {
    await fs.mkdir(DIST, { recursive: true });

    // 1. Copy index.html
    await fs.copyFile(path.join(ROOT, 'index.html'), path.join(DIST, 'index.html'));

    // 2. Copy js/ modules (exclude markdown docs)
    const jsCount = await copyRecursive(
        path.join(ROOT, 'js'),
        path.join(DIST, 'js'),
        (name) => name.endsWith('.js') || name.endsWith('.mjs')
    );

    // 3. Copy assets/ (images & manifests, exclude markdown docs)
    const assetCount = await copyRecursive(
        path.join(ROOT, 'assets'),
        path.join(DIST, 'assets'),
        (name) => !name.endsWith('.md')
    );

    console.log(`Built dist/ successfully: 1 HTML + ${jsCount} JS modules + ${assetCount} assets.`);
}

main().catch((err) => {
    console.error('Failed to build dist/:', err);
    process.exit(1);
});
