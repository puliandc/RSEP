// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import {
    copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// 在空目录里运行脚本副本。只放手工构造的素材与公共配置，不使用开发者工具目录。
let root;
const output = 'Temp/WeChatLocal/';
const manifest = 'Temp/WeChatLocal.manifest.json';
const reward = 'wechat-reward.js';
const old = 'assets/tiles/case-spirits.png';
const current = 'assets/atlas/case-spirits.png';

function put(name, value) {
    const file = join(root, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, value);
}

function read(name) {
    return readFileSync(join(root, name), 'utf8');
}

function build(options = []) {
    return execFileSync(process.execPath, [...options, 'scripts/build-wechat-local.mjs'], {
        cwd: root, encoding: 'utf8', stdio: 'pipe'
    });
}

// 仅在隔离工程的子进程观察实际文件操作，不靠系统时间戳或文件监听事件判断先后。
function observe(code) {
    put('observe.mjs', `
        import fs from 'node:fs/promises';
        import { syncBuiltinESMExports } from 'node:module';
        import { resolve, sep } from 'node:path';
        const output = resolve('Temp/WeChatLocal') + sep;
        ${code}
        syncBuiltinESMExports();
    `);
    return build(['--import', './observe.mjs']);
}

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'rsep-wechat-test-'));
    mkdirSync(join(root, 'scripts'));
    copyFileSync(new URL('../../scripts/build-wechat-local.mjs', import.meta.url),
        join(root, 'scripts/build-wechat-local.mjs'));
    put('project.config.example.json', '{"compileType":"game"}');
    const subpackages = ['tiles', 'atlas', 'letters'].map(name => ({ name, root: 'assets/' + name }));
    put('game.json', JSON.stringify({ subpackages }));
    put('game.js', 'entry');
    put('js/main.js', 'main');
    put('js/Home.js', 'not shipped');
    put('js/web/Shortcuts.js', 'web only');
    put('js/libs/adapter.js', 'not shipped');
    for (const pkg of subpackages) put(pkg.root + '/game.js', 'x');
    put(current, 'picture');
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

describe('微信本地试玩副本', () => {
    it('先放齐新依赖再换旧调用者，入口最后替换，旧依赖留到最后才删', () => {
        put('js/Journeys.js', "import './old.js';");
        put('js/old.js', 'old');
        build();
        rmSync(join(root, 'js/old.js'));
        put('js/Journeys.js', "import './RiddleGuide.js';");
        put('js/RiddleGuide.js', "import './Journeys.js';");
        put('js/main.js', "import './Journeys.js';");
        put('assets/extra/game.js', 'new package');
        const game = JSON.parse(read('game.json'));
        game.subpackages.push({ name: 'extra', root: 'assets/extra' });
        put('game.json', JSON.stringify(game));
        put('game.js', "import './js/main.js';");
        const report = observe(`
            for (const method of ['writeFile', 'rename', 'link', 'unlink']) {
                const original = fs[method];
                fs[method] = async (...args) => {
                    const value = await original(...args);
                    const file = method === 'rename' || method === 'link' ? args[1] : args[0];
                    if (file.startsWith(output)) console.log('event', method, file.slice(output.length).split(sep).join('/'));
                    return value;
                };
            }
        `);
        const events = report.split('\n').filter(s => s.startsWith('event '));
        const paths = events.map(s => s.split(' ')[2]);
        expect(paths.slice(0, 2).sort()).toEqual(['assets/extra/game.js', 'js/RiddleGuide.js']);
        expect(paths.slice(2, 4).sort()).toEqual(['js/Journeys.js', 'js/main.js']);
        expect(paths.slice(4)).toEqual(['game.json', 'game.js', 'js/old.js']);
        expect(events.join(' ')).not.toContain('writeFile');
        expect(build()).toContain('更新 0 个运行文件');
    });

    it('暂存写入失败时清理临时内容，工程、旧清单和本机设置均不变', () => {
        build();
        put(output + reward, 'local setting');
        const previous = read(manifest);
        const original = readdirSync(join(root, 'Temp')).sort();
        put('js/extra.js', 'new module');
        put(current, 'updated picture');
        put('game.js', 'failed entry');
        expect(() => observe(`
            const write = fs.writeFile;
            fs.writeFile = async (file, data, ...args) => {
                await write(file, data, ...args);
                if (String(data) === 'failed entry') throw Error('test disk full');
            };
        `)).toThrow('test disk full');
        expect(read(manifest)).toBe(previous);
        expect(read(output + current)).toBe('picture');
        expect(read(output + reward)).toBe('local setting');
        expect(existsSync(join(root, output, 'js/extra.js'))).toBe(false);
        expect(readdirSync(join(root, 'Temp')).sort()).toEqual(original);
        expect(build()).toContain('更新 3 个运行文件');
    });

    it.each(['js/main.js', reward])('暂存期间本机修改或新建 %s，保留新内容，发布前中止', name => {
        build();
        const previous = read(manifest);
        if (name === reward) rmSync(join(root, output, name));
        put(current, 'new picture');
        put('js/main.js', 'new main');
        expect(() => observe(`
            const write = fs.writeFile;
            fs.writeFile = async (file, data, ...args) => {
                await write(file, data, ...args);
                if (String(data) === 'new main') await write(output + '${name}', 'local change');
            };
        `)).toThrow('暂存期间本地文件有变');
        expect(read(output + name)).toBe('local change');
        expect(read(output + current)).toBe('picture');
        expect(read(manifest)).toBe(previous);
    });

    it('首次仅迁移同字节旧四妖图，其他同名图、工具设置与未知文件保持原样', () => {
        put(output + old, 'picture');
        put(output + 'assets/other/case-spirits.png', 'picture');
        put(output + 'project.config.json', 'editor preferences');
        put(output + 'js/manual.js', 'custom');
        const report = build();
        expect(existsSync(join(root, output + old))).toBe(false);
        expect(read(output + current)).toBe('picture');
        expect(read(output + 'assets/other/case-spirits.png')).toBe('picture');
        expect(read(output + 'project.config.json')).toBe('editor preferences');
        expect(read(output + 'js/manual.js')).toBe('custom');
        expect(report).toContain('js/manual.js');
        expect(report).toContain('assets/other/case-spirits.png');
        expect(JSON.parse(read(manifest)).files).not.toHaveProperty('js/manual.js');
        expect(existsSync(join(root, output, 'js/libs'))).toBe(false);
        expect(existsSync(join(root, output, 'js/Home.js'))).toBe(false);
        expect(existsSync(join(root, output, 'js/web/Shortcuts.js'))).toBe(false);
    });

    it('首次构建保护不同的本机入口，不写清单或覆盖任一资源', () => {
        put(output + 'game.js', 'private-entry-for-test');
        put(output + current, 'local');
        expect(() => build()).toThrow('保留本机 game.js');
        expect(read(output + current)).toBe('local');
        expect(read(output + 'game.js')).toBe('private-entry-for-test');
        expect(existsSync(join(root, manifest))).toBe(false);
    });

    it('本机广告配置缺省为空，独立于入口增量更新，设置内容不进入清单或日志', () => {
        const blank = "export const rewardedVideoAdUnitId = '';\n";
        const local = "export const rewardedVideoAdUnitId = 'only-a-fixture';\n";
        put(reward, "throw new Error('不得从根目录导入设置');");
        build();
        expect(read(output + reward)).toBe(blank);
        put(output + reward, local);
        put('game.js', 'updated');
        const report = build();
        expect(read(output + 'game.js')).toBe('updated');
        expect(read(output + reward)).toBe(local);
        expect(report).not.toContain('only-a-fixture');
        expect(read(manifest)).not.toContain(reward);
        expect(read(manifest)).not.toContain('only-a-fixture');
        expect(report).toContain('主包源文件 ' + Buffer.byteLength(read('game.json') + 'updatedmain' + local) + ' 字节');
        rmSync(join(root, output + reward));
        build();
        expect(read(output + reward)).toBe(blank);
    });

    it('接管时保留独立本机设置，之后手改入口仍阻止覆盖', () => {
        put(output + reward, 'never execute this fixture');
        build();
        expect(read(output + reward)).toBe('never execute this fixture');
        put(output + 'game.js', 'local edit');
        put('game.js', 'new version');
        expect(build).toThrow(/本地文件与新版本冲突/);
        expect(read(output + reward)).toBe('never execute this fixture');
        expect(read(output + 'game.js')).toBe('local edit');
    });

    it('首次遇到不同字节的旧图会保留，已有清单后不再按名称迁移', () => {
        put(output + old, 'Picture');
        expect(build()).toContain(old);
        expect(read(output + old)).toBe('Picture');
        put(output + old, 'picture');
        expect(build()).toContain(old);
        expect(read(output + old)).toBe('picture');
    });

    it('只清理源端已删除且与生成清单字节一致的文件，保留同长度的本地修改', () => {
        put('js/obsolete.js', 'before');
        put('assets/tiles/obsolete.png', 'before');
        put('assets/tiles/edited.png', 'before');
        build();
        for (const name of ['js/obsolete.js', 'assets/tiles/obsolete.png', 'assets/tiles/edited.png']) {
            rmSync(join(root, name));
        }
        put(output + 'assets/tiles/edited.png', 'BEFORE');
        put('js/main.js', 'changed');
        const report = build();
        expect(existsSync(join(root, output, 'js/obsolete.js'))).toBe(false);
        expect(existsSync(join(root, output, 'assets/tiles/obsolete.png'))).toBe(false);
        expect(read(output + 'assets/tiles/edited.png')).toBe('BEFORE');
        expect(report).toContain('assets/tiles/edited.png');
        expect(report).toContain('地砖 7 字节');
        expect(read(output + 'js/main.js')).toBe('changed');
        expect(build()).toContain('更新 0 个运行文件');
    });

    it('按目录边界统计实际文件，含未知后缀残留，不统计工具配置和生成清单', () => {
        put(output + 'assets/atlas/orphan.dat', 'xyz');
        put(output + 'assets/atlas-extra/keep.jpg', '1234');
        put(output + 'js/more/unknown.js', '中文');
        const report = build();
        const mainBytes = Buffer.byteLength(read('game.json') + 'entrymain1234中文' + read(output + reward));
        expect(report).toContain('主包源文件 ' + mainBytes + ' 字节');
        expect(report).toContain('地砖 1 字节');
        expect(report).toContain('异闻景物 11 字节');
        expect(report).toContain('守灯余话 1 字节');
        expect(report).toContain('assets/atlas/orphan.dat');
    });

    it('仍在使用的文件被手动更改时，先报告冲突，不覆盖本地内容或部分更新其他文件', () => {
        build();
        const previous = read(manifest);
        put(output + 'js/main.js', 'custom');
        put(current, 'new picture');
        expect(build).toThrow(/本地文件与新版本冲突/);
        expect(read(output + current)).toBe('picture');
        expect(read(output + 'js/main.js')).toBe('custom');
        expect(read(manifest)).toBe(previous);
    });

    it('分包路径可带尾斜线，清单路径统一使用正斜线，越界的历史路径不作为清理目标', () => {
        const game = JSON.parse(read('game.json'));
        game.subpackages[1].root = 'assets/atlas/';
        put('game.json', JSON.stringify(game));
        expect(build()).toContain('异闻景物 8 字节');
        const data = JSON.parse(read(manifest));
        expect(data.files[current]).toMatch(/^[0-9a-f]{64}$/);
        expect(data.files['assets/atlas/game.js']).toBeTruthy();
        put('outside.png', 'picture');
        data.files['assets/../../../outside.png'] = data.files[current];
        put(manifest, JSON.stringify(data));
        build();
        expect(read('outside.png')).toBe('picture');
    });

    it('不把损坏的清单当作首次构建，也不迁移同字节旧图', () => {
        put(manifest, '{}');
        put(output + old, 'picture');
        expect(build).toThrow(/无法识别生成清单/);
        expect(read(output + old)).toBe('picture');
        expect(read(manifest)).toBe('{}');
    });

    it.each([
        ['assets/atlas', true], [output + 'assets/atlas', true], [output + 'js', true],
        ['Temp', true], [output.slice(0, -1), true], [output + 'game.js', false],
        [output + 'project.config.json', false],
        [output + current, false], [output + reward, false], ['game.json', false], [manifest, false]
    ])('拒绝跟随链接 %s，不写链接目标', (name, directory) => {
        const file = join(root, name);
        const dest = join(root, 'outside');
        rmSync(file, { recursive: true, force: true });
        mkdirSync(dirname(file), { recursive: true });
        put(directory ? 'outside/untouched' : 'outside', 'sentinel');
        symlinkSync(dest, file, directory ? 'dir' : 'file');
        expect(build).toThrow(/符号链接/);
        expect(read(directory ? 'outside/untouched' : 'outside')).toBe('sentinel');
        if (directory) expect(existsSync(join(dest, 'game.js'))).toBe(false);
    });
});
