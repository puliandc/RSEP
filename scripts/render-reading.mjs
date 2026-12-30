// 阅读曲《引线》的三枚单音。离线准备，不依赖网络或用户的小游戏配置。
// 原录音与 CC0 来源见《素材与声音》。输出单声道短音，不在手机上解码整曲。
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';

const strings = 'freesound-847157-hq.mp3';
const bamboo = 'flute-PanPiper5-659915-preview.mp3';
const notes = [
    // 文件、音名、开始秒、长度、起音、收音、高通、低通、电平。
    [strings, 'zheng-low', 7.412, 2.36, 0.005, 0.36, 72, 6800, -1.4],
    [strings, 'zheng-high', 0.038, 2.54, 0.005, 0.43, 98, 8000, -1.4],
    [bamboo, 'bamboo', 0, 2.86, 0.185, 1.24, 92, 5800, -1.8]
];

for (const [file, name, start, length, attack, release, floor, top, level] of notes) {
    const output = `assets/audio/${name}.mp3`;
    const filters = [
        `atrim=start=${start}:duration=${length}`, 'asetpts=PTS-STARTPTS',
        `highpass=f=${floor}`, `lowpass=f=${top}`,
        `volume=${level}dB`, `afade=t=in:d=${attack}:curve=qsin`,
        `afade=t=out:st=${length - release}:d=${release}:curve=hsin`
    ];
    execFileSync('ffmpeg', [
        '-y', '-v', 'error', '-i', 'Temp/audio-audition/' + file, '-af', filters.join(','),
        '-map_metadata', '-1', '-ac', '1', '-ar', '24000', '-b:a', '64k', '-c:a', 'libmp3lame', output
    ]);
    console.log(output, statSync(output).size);
}
