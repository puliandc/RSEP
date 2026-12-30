// 输入为 VCSL 的三枚 CC0 原件，文件链接及版本见「素材与声音.md」。仅在本地制作时需要 FFmpeg。
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';

function render(name, inputs, filter) {
    const path = `assets/audio/${name}.mp3`;
    execFileSync('ffmpeg', [
        '-v', 'error', '-y', ...inputs.flatMap(file => ['-i', 'Temp/orchestra/' + file]),
        '-filter_complex', filter, '-map_metadata', '-1',
        '-ac', '1', '-ar', '24000', '-b:a', '64k', '-c:a', 'libmp3lame', path
    ]);
    console.log(path, statSync(path).size);
}

// 先收掉大鼓的长尾，框鼓把起音带到小扬声器能放出的频段。只解码一枚鼓声。
render('skin', ['HDrumL_Hit_v3_rr1_Sum.wav', 'bassdrum_hit_ff.wav'], [
    '[0:a]atrim=duration=0.78,highpass=f=74,lowpass=f=7200,volume=1.85[frame]',
    '[1:a]atrim=duration=0.78,highpass=f=41,lowpass=f=1100,volume=0.78[bass]',
    '[frame][bass]amix=inputs=2:normalize=0,afade=t=out:st=0.38:d=0.4:curve=hsin'
].join(';'));

render('gong', ['gong_2_mp.wav'],
    'atrim=duration=2.9,highpass=f=77,lowpass=f=6300,volume=20dB,afade=t=out:st=1.05:d=1.85:curve=hsin');
