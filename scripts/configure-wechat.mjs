import { readFile, writeFile } from 'node:fs/promises';

const appid = process.argv[2]?.trim();
if (!/^wx[0-9a-f]{16}$/.test(appid)) {
    console.error('请使用 npm run configure:wechat -- <小游戏AppID>');
    process.exit(1);
}

const template = new URL('../project.config.example.json', import.meta.url);
const target = new URL('../project.config.json', import.meta.url);
const config = JSON.parse(await readFile(template, 'utf8'));
await writeFile(target, JSON.stringify({ ...config, appid }, null, 2) + '\n');
console.log('已生成本机 project.config.json，可以导入微信开发者工具。');
