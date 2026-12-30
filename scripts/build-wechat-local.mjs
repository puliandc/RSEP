import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { link, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const temp = join(root, 'Temp');
const output = join(temp, 'WeChatLocal');
// 生成清单放在试玩工程以外，不随游戏打包。
const manifest = join(temp, 'WeChatLocal.manifest.json');
const reward = 'wechat-reward.js';
const oldSpirits = 'assets/tiles/case-spirits.png';
const spirits = 'assets/atlas/case-spirits.png';
const digest = data => createHash('sha256').update(data).digest('hex');

async function inspect(file) {
    try {
        const entry = await lstat(file);
        if (entry.isSymbolicLink()) throw new Error('拒绝跟随符号链接 ' + file);
        return entry;
    } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
    }
}

async function readRegular(file) {
    const entry = await inspect(file);
    if (!entry) return null;
    if (!entry.isFile()) throw new Error('需要普通文件 ' + file);
    return readFile(file, { flag: constants.O_RDONLY | constants.O_NOFOLLOW });
}

async function ensureDirectory(dir) {
    const entry = await inspect(dir);
    if (!entry) await mkdir(dir);
    else if (!entry.isDirectory()) throw new Error('需要目录 ' + dir);
}

// 试玩副本的设置由开发者独立维护。只统计大小，不读取内容或写入生成清单。
async function prepareLocalDefault(updates, relative, data) {
    const file = join(output, relative);
    const entry = await inspect(file);
    if (entry) {
        if (!entry.isFile()) throw new Error('需要普通文件 ' + file);
        return entry.size;
    }
    updates.set(relative, { data, old: null });
    return Buffer.byteLength(data);
}

// 先逐层检查两个运行目录。跨平台都用 / 作为清单键，访问文件系统时才转为本机路径。
async function scan(base, relative, files) {
    const dir = join(base, relative);
    const entry = await inspect(dir);
    if (!entry && base === output) return;
    if (!entry?.isDirectory()) throw new Error('需要运行目录 ' + dir);
    for (const name of await readdir(dir)) {
        const path = posix.join(relative, name);
        if (base === root && (name.startsWith('.') || path === 'js/libs' || path === 'js/web' || path === 'js/Home.js')) continue;
        const child = await inspect(join(dir, name));
        if (child?.isDirectory()) await scan(base, path, files);
        else if (child?.isFile()) files.set(path, child.size);
        else throw new Error('无法识别运行文件 ' + path);
    }
}

async function previousFiles() {
    const data = await readRegular(manifest);
    if (!data) return null;
    const saved = JSON.parse(data);
    if (saved?.version !== 1 || !saved.files || typeof saved.files !== 'object' || Array.isArray(saved.files)) {
        throw new Error('无法识别生成清单，保留原文件');
    }
    return saved.files;
}

function runtimeFile(file) {
    return file.startsWith('js/') ? file.endsWith('.js') : /\.(png|jpe?g|webp|mp3)$/i.test(file);
}

// 先核对全部文件，避免发现本地修改时已经更新了一半。
async function prepareRuntime(expected, remaining, previous) {
    const updates = new Map();
    const sizes = new Map();
    const files = {};
    for (const relative of expected) {
        const data = await readRegular(join(root, relative));
        if (!data) throw new Error('缺少运行文件 ' + relative);
        const old = await readRegular(join(output, relative));
        // 不区分大小写的卷上，旧文件名可能和新路径指向同一个文件。
        if (old && relative.includes('/') && !remaining.has(relative)) {
            throw new Error('本地路径与源文件大小写不一致，已保留 ' + relative);
        }
        if (!old?.equals(data)) {
            // 历史本机副本可能在入口里手工配置了广告位。首次接管也不替换不同的入口。
            if (old && !previous && relative === 'game.js') {
                throw new Error('试玩入口与源文件不同，保留本机 game.js，请先核对本地改动');
            }
            if (old && previous && previous[relative] !== digest(old)) {
                throw new Error('本地文件与新版本冲突，已保留 ' + relative);
            }
            updates.set(relative, { data, old });
        }
        sizes.set(relative, data.length);
        files[relative] = digest(data);
        remaining.delete(relative);
    }
    return { files, updates, sizes };
}

async function removeObsolete(previous, remaining, files) {
    let removed = 0;
    // 只从实际扫描结果挑选候选项。绝不把清单里的路径直接传给文件系统。
    for (const relative of remaining.keys()) {
        if (!runtimeFile(relative) && !relative.endsWith('/game.js')) continue;
        const target = join(output, relative);
        if (previous) {
            const hash = previous[relative];
            if (!hash || digest(await readRegular(target)) !== hash) continue;
        } else {
            // 首次接管旧副本时仅处理已知的图集搬迁，其他同名或同内容文件留给用户。
            if (relative !== oldSpirits || !files[spirits]) continue;
            if (!(await readRegular(target)).equals(await readRegular(join(output, spirits)))) continue;
        }
        await unlink(target);
        remaining.delete(relative);
        removed++;
    }
    return removed;
}

// 新旧模块可以相互引用。先补齐缺少的路径，再替换旧调用者，最后切换分包声明和入口。
function publishOrder({ relative, old }) {
    if (relative === 'game.js') return 3;
    if (relative === 'game.json') return 2;
    return old ? 1 : 0;
}

// 暂存期间本机文件可能变动，再核对父目录和待替换文件。仅检查新路径是否已被占用。
async function checkTargets(jobs) {
    const dirs = new Set([temp, output]);
    for (const { relative } of jobs) {
        let dir = output;
        for (const part of relative.split('/').slice(0, -1)) {
            dir = join(dir, part);
            dirs.add(dir);
        }
    }
    for (const dir of dirs) await ensureDirectory(dir);
    for (const { old, target, relative } of jobs) {
        const changed = old ? !(await readRegular(target))?.equals(old) : await inspect(target);
        if (changed) throw new Error('暂存期间本地文件有变，已保留 ' + relative);
    }
}

async function publish(updates, files, previous, remaining) {
    const jobs = [...updates].map(([relative, item]) => ({ relative, target: join(output, relative), ...item }));
    jobs.sort((a, b) => publishOrder(a) - publishOrder(b));
    // 同卷暂存，避开开发者工具监听的目录。单文件原子切换，不替换整个试玩工程。
    const stage = await mkdtemp(join(temp, '.WeChatLocal-'));
    try {
        for (const [index, job] of jobs.entries()) {
            job.source = join(stage, String(index));
            await writeFile(job.source, job.data, { flag: 'wx' });
        }
        const nextManifest = join(stage, 'manifest');
        await writeFile(nextManifest, JSON.stringify({ version: 1, files }, null, 2) + '\n', { flag: 'wx' });
        await checkTargets(jobs);
        for (const { old, source, target } of jobs) {
            if (old) await rename(source, target);
            // 独占创建，暂存期间有人新建同名文件时绝不覆盖，包括本机设置。
            else await link(source, target);
        }
        const removed = await removeObsolete(previous, remaining, files);
        await rename(nextManifest, manifest);
        return removed;
    } finally {
        await rm(stage, { recursive: true, force: true });
    }
}

const game = JSON.parse(await readRegular(join(root, 'game.json')));
const packages = game.subpackages.map(pkg => {
    const path = pkg.root.replaceAll('\\', '/').replace(/\/$/, '');
    if (!path.startsWith('assets/') || path.split('/').some(part => !part || part.startsWith('.'))) {
        throw new Error('分包必须位于 assets 目录内');
    }
    return { name: pkg.name, root: path };
});
for (const dir of [temp, output]) await ensureDirectory(dir);
const previous = await previousFiles();
const source = new Map();
const remaining = new Map();
for (const dir of ['assets', 'js']) {
    await scan(root, dir, source);
    await scan(output, dir, remaining);
}
const expected = [...source.keys()].filter(runtimeFile);
for (const pkg of packages) {
    const entry = pkg.root + '/game.js';
    if (!source.has(entry)) throw new Error('缺少分包入口 ' + entry);
    expected.push(entry);
}
expected.push('game.json', 'game.js');
const { files, updates, sizes: runtimeSizes } = await prepareRuntime(expected, remaining, previous);

// 本地试玩只用公共模板。首次导入用工具内置「测试号」，此后保留工具生成的配置。
const template = JSON.parse(await readRegular(join(root, 'project.config.example.json')));
const project = {
    ...template, projectname: '画中诡事录-本机试玩', appid: ''
};
const updated = updates.size;
runtimeSizes.set(reward, await prepareLocalDefault(updates, reward, "export const rewardedVideoAdUnitId = '';\n"));
await prepareLocalDefault(updates, 'project.config.json', JSON.stringify(project, null, 2) + '\n');
const removed = await publish(updates, files, previous, remaining);

const sizes = new Map([['main', 0], ...packages.map(pkg => [pkg.name, 0])]);
for (const [relative, size] of [...runtimeSizes, ...remaining]) {
    const name = packages.find(pkg => relative.startsWith(pkg.root + '/'))?.name || 'main';
    sizes.set(name, sizes.get(name) + size);
}
const labels = { main: '主包源文件', tiles: '地砖', atlas: '异闻景物', letters: '守灯余话' };
const summary = [...sizes].map(([name, bytes]) => (labels[name] || name) + ' ' + bytes + ' 字节');
console.log(`微信本地试玩工程 ${output}\n更新 ${updated} 个运行文件，清理 ${removed} 个旧文件，${summary.join('，')}。`);
for (const [path, size] of remaining) console.log(`保留未管理文件（已计入统计） ${path} ${size} 字节`);
