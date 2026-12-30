export const CLASS_SPRITE_MAP = {
    swordMaster: 'sword-master',
    xingtianWarrior: 'xingtian-warrior',
    maoshanDaoist: 'maoshan-daoist',
    geomancer: 'geomancer'
};
export const MONSTER_SPRITE_MAP = {
    giantScorpion: 'giant-scorpion',
    flyingHead: 'flying-head',
    mandrill: 'mandrill',
    dragon: 'dragon'
};

// 八套精灵共用帧文件名。随代码打包，避免在小游戏运行时读取工程 JSON 文件。
const ANIMATIONS = {
    idle: ['idle_0.png', 'idle_1.png', 'idle_2.png', 'idle_3.png'],
    move: ['move_0.png', 'move_1.png', 'move_2.png', 'move_3.png'],
    attack: ['attack_0.png', 'attack_1.png', 'attack_2.png', 'attack_3.png'],
    hit: ['hit_0.png', 'hit_1.png', 'hit_2.png', 'hit_3.png']
};

export function spriteManifest(type, name) {
    return { name, animations: ANIMATIONS, basePath: `assets/sprites/${type}/${name}` };
}

export function tileManifest(directory) {
    const tiles = Array.from({ length: 16 }, (_, id) => ({
        id,
        file: `tile_${id < 10 ? '0' : ''}${id}.jpg`
    }));
    return { basePath: `assets/tiles/${directory}`, tiles };
}
