// 仅开放网页需要的游戏模块、图像和音频。调用时传入已解码、未归一化的路径。
export function isGamePath(urlPath) {
    return urlPath === '/index.html'
        || /^\/assets\/audio\/[\w-]+\.mp3$/.test(urlPath)
        || /^\/js\/(?:[\w-]+\/)*[\w-]+\.m?js$/.test(urlPath)
        || /^\/assets\/(?:sprites|tiles|ui|atlas|letters|tales)\/(?:[\w-]+\/)*[\w-]+\.(?:png|jpe?g|webp)$/.test(urlPath);
}
