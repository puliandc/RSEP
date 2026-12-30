import { isFailedAsset } from './render/drawAsset.js';
import { CaseMonsters } from './monsters/CaseMonsters.js';

// 同局异解只借用妖物图集。最后一击的消散动画仍要绘制刚刚退场的妖物。
export function needsSchoolSpirits({ school, monsters }) {
    return Boolean(school?.pairId && monsters?.some(m => Object.prototype.hasOwnProperty.call(CaseMonsters, m.type)));
}

function usable(image) {
    return image && image.width !== 0 && image.height !== 0 && !isFailedAsset(image);
}

// 地图和妖物图集按需下载。同一时刻只保留一幅地域图，旧请求后返回也不能顶掉新图。
export class BookImages {
    constructor(loader, onGround) {
        this.onGround = onGround;
        this.loader = loader;
        this.atlasRequest = null;
        this.regionRequest = null;
        this.covers = {
            letter: { pack: 'letters', field: 'caseId', label: '守灯余话' },
            study: { pack: 'tales', field: 'illustration', label: '题册' }
        };
        this.ready = false;
    }

    // 地图和图鉴共用分包。离页时取消搁置的旧请求，已下载的分包仍可复用。
    cancelInactive(state) {
        const { archive, ui, caseId } = state;
        if (!archive || archive.region !== this.regionRequest?.region) this.regionRequest = null;
        const { letter, study } = this.covers;
        if (!archive?.letter?.solved || caseId !== letter.request?.id) letter.request = null;
        if (state.phase !== 'archive' || archive?.study?.illustration !== study.request?.id) study.request = null;
        if (!archive && !(ui?.showHelpModal && ui.helpTab === 'spirits') && !needsSchoolSpirits(state)) {
            this.atlasRequest = null;
        }
    }

    releaseInactive(state) {
        this.cancelInactive(state);
        if (!this.atlasRequest) this.loader.singleImages.delete('spirits');
        if (state.phase !== 'archive' || !state.archive?.study) this.loader.singleImages.delete('study');
    }

    async open(region = null, illustration = null) {
        // 即使告警后重开同一页，也只接受新请求的结果。
        if (illustration) return this.cover('study', illustration, illustration + '.jpg');
        if (region !== null) this.covers.study.request = null;
        const request = { region };
        this.atlasRequest = request;
        if (region !== null) this.regionRequest = request;
        try {
            if (!this.ready) {
                await this.loader.loadSubpackage('atlas', { needed: () => !!this.atlasRequest });
                this.ready = true;
            }
            const requests = [];
            if (this.atlasRequest === request && !usable(this.loader.getSingleImage('spirits'))) {
                requests.push(this.read('spirits', 'case-spirits.png', request));
            }
            if (this.regionRequest === request) {
                for (const name of ['view', 'ground']) {
                    const saved = this.loader.getSingleImage(name);
                    if (saved?.region !== region || !usable(saved.image)) {
                        requests.push(this.read(name, name + '-' + (region + 1) + '.jpg', request));
                    }
                }
            }
            await Promise.all(requests);
        } catch {
            if (this.atlasRequest === request) console.warn('[RSEP] 异闻分包未就绪，继续使用文字和卷首画面');
        }
    }

    letter(caseId) {
        return this.cover('letter', caseId, 'art-' + caseId + '.jpg');
    }

    // 分包首次展开才下载。各保留一张插画，旧页的回调不能覆盖新页。
    async cover(key, id, file) {
        const slot = this.covers[key];
        const request = { id };
        slot.request = request;
        if (!this.loader || !id) return;
        const saved = this.loader.getSingleImage(key);
        if (saved?.[slot.field] === id && usable(saved.image)) return;
        const needed = () => slot.request === request;
        try {
            if (!slot.ready) {
                await this.loader.loadSubpackage(slot.pack, { needed });
                slot.ready = true;
            }
            if (!needed()) return;
            const image = await this.loader.loadImage('assets/' + slot.pack + '/' + file, 1, needed);
            if (needed()) this.loader.setSingleImage(key, { [slot.field]: id, image });
        } catch {
            if (needed()) console.warn('[RSEP] ' + slot.label + '插画未就绪，保留文字');
        }
    }

    async read(key, file, request) {
        const needed = () => (key === 'spirits' ? this.atlasRequest : this.regionRequest) === request;
        try {
            const image = await this.loader.loadImage('assets/atlas/' + file, 1, needed);
            if (!needed()) return;
            if (key !== 'spirits') {
                this.loader.setSingleImage(key, { region: request.region, image });
                if (key === 'ground') this.onGround?.();
            } else this.loader.setSingleImage(key, image);
        } catch {
            if (needed()) console.warn('[RSEP] 异闻图片未就绪', key);
        }
    }
}
