// @vitest-environment node
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { it, expect } from 'vitest';
import { isGamePath } from '../../scripts/web-paths.mjs';

function publicFiles(path) {
    const directory = fileURLToPath(new URL('../../' + path, import.meta.url));
    return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const name = path + '/' + entry.name;
        if (entry.isDirectory()) return publicFiles(name);
        if (!entry.isFile()) return [];
        const extension = path.startsWith('js') ? /\.m?js$/ : /\.(png|jpe?g|webp|mp3)$/;
        return extension.test(entry.name) ? ['/' + name] : [];
    });
}

it('网页试玩应能访问所有当前游戏模块和媒体，包括按需加载的分包', () => {
    const urls = ['/index.html', ...publicFiles('js'), ...publicFiles('assets')];
    expect(urls).toContain('/assets/tales/mule.jpg');
    expect(urls.filter(url => !isGamePath(url))).toEqual([]);
});

it('新增画册不扩大到配置、分包入口、临时文件或跨目录路径', () => {
    const blocked = ['/project.config.json', '/project.private.config.json', '/wechat-reward.js',
        '/assets/tales/game.js', '/assets/tales/../old.jpg', '/assets/other/scan.png',
        '/assets/tales/.draft.jpg', '/js/../game.js', '/Temp/WeChatLocal/game.js'];
    expect(blocked.filter(isGamePath)).toEqual([]);
});
