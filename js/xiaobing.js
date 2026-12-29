// 大肥鱼短剧 xiaobingduanju.com TVBox JS 源 v4 (tvbox18) 源名=网站名
// 分类按网站排版: 成人短剧(子类+排序) / 排行榜(当日/本周/近15日/本月) / 搜索页(标签+排序)
// 封面走壳本地代理+异步预取缓存 (对齐 aptv)。v3 修真机不出图:
// v2 用 atob() 解 base64 验魔数, 壳 QuickJS 无 atob/btoa (aptv 一直纯JS解码),
// 每张封面都在 imgFromB64 抛错变占位图; 改纯JS解码(只解头部验魔数),
// vod_pic 加 cv=4 破图片加载器对 v2 占位图的缓存, 代理失败自动换 http/无Referer 重试,
// 封面成败计数写进详情简介尾部供截图诊断。
// Next.js 站, API: /api/v1/content/list|detail|episodes|body, 游客可播
// 大类 成人短剧, 子类(家庭禁忌..大肥鱼精选)+排序筛选嵌套 (level2=菜单id, sort=)
// 播放: content/body playback_sources 票据 m3u8 (约3h有效, 每次现取), 备用线走 episodes preview_url
// 规矩: 静态零请求home / pagecount=999 / 失败诊断项 / search≤5s quick回空 / player≤10s / proxy恒200同步
import {dual, http, httpFull, isLegacy} from "../lib/dual.js";

const HOSTS = ["https://xiaobingduanju.com", "https://www.xiaobingduanju.com"];
const UA = "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36";
let goodHost = HOSTS[0];
const PAGE_SIZE = 30;

const SUBS = [
    ["家庭禁忌", "6b213220e268923bced7e305"],
    ["熟女人妻", "6b213515e268923bced836a6"],
    ["都市情感", "6b213595e268923bced84417"],
    ["调教支配", "6b2136bbe268923bced863be"],
    ["古装仙侠", "6b21f0c9dec23bf207e2c0b4"],
    ["重生穿越", "6b21f173dec23bf207e2d627"],
    ["男男频道", "6b21f220dec23bf207e2eb04"],
    ["其他爽剧", "6b21f2ccdec23bf207e3003c"],
    ["全部短剧", "6b233729dec23bf20707fae0"],
    ["大肥鱼精选", "6b28f96130b12e61a7f8f63c"]
];
const TAGS = [
    ["全部", ""], ["大肥鱼精选", "t4661193327853295708"], ["AI短剧", "s2413"],
    ["红豆短剧", "s2738"], ["后入", "s2662"], ["无套内射", "s2669"],
    ["国产三级", "s2481"], ["肛交", "s2831"], ["国产男同", "s2236"],
    ["男同", "s2864"], ["AI短片", "s2422"], ["AI", "s2872"],
    ["AI漫剧", "s2211"], ["乱伦", "s2197"], ["女上", "s2658"],
    ["真人短剧", "s2212"], ["内射中出", "s2667"], ["熟女", "s2555"],
    ["古装", "s1897"], ["卧室", "s2517"], ["无码", "s1863"],
    ["口爆吞精", "s2670"], ["绿帽", "s2199"], ["后宫番", "s1909"],
    ["口交", "s2650"], ["穿越", "s1899"]
];
const SORTS = [
    {n: "最新上架", v: "latest"}, {n: "最多观看", v: "most_watched"},
    {n: "最多喜欢", v: "most_liked"}, {n: "最热", v: "hottest"},
    {n: "随机", v: "random"}, {n: "评分最高", v: "score"},
    {n: "收藏最多", v: "most_collected"}
];
const CLASSES = [
    {type_id: "duanju", type_name: "成人短剧"},
    {type_id: "rank", type_name: "排行榜"},
    {type_id: "search", type_name: "搜索页"}
];
const FILTERS = {
    "duanju": [
        {key: "sub", name: "类型", value: SUBS.map(function (s) { return {n: s[0], v: s[1]}; })},
        {key: "sort", name: "排序", value: SORTS}
    ],
    "rank": [
        {key: "period", name: "榜单", value: [
            {n: "当日", v: "5"}, {n: "本周", v: "1"},
            {n: "近15日", v: "6"}, {n: "本月", v: "2"}
        ]}
    ],
    "search": [
        {key: "tag", name: "标签", value: TAGS.map(function (t) { return {n: t[0], v: t[1]}; })},
        {key: "sort", name: "排序", value: SORTS}
    ]
};


/* ---- 封面代理: kubokjcdn 真机直连不出图, 壳本地代理拉取+缓存 ---- */
const coverCache = {}, coverKeys = [], coverInflight = {};
const coverStat = {ok: 0, fail: 0, last: ""};
let proxyUrlFn = null;
// 纯 JS base64 解码: 壳 QuickJS 没有 atob/btoa, 绝不能用 (v2 真机不出图根因)
const B64_REV = {};
(function () {
    const s = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    for (let i = 0; i < 64; i++) B64_REV[s.charAt(i)] = i;
})();
function b64ToBytes(b64, maxBytes) {
    const s = String(b64 || "");
    const cap = maxBytes || ((s.length * 3) >> 2) + 3;
    const out = new Uint8Array(cap);
    let o = 0, acc = 0, bits = 0;
    for (let i = 0; i < s.length && o < cap; i++) {
        const ch = s.charAt(i);
        if (ch === "=") break;
        const v = B64_REV[ch];
        if (v == null) continue;
        acc = (acc << 6) | v; bits += 6;
        if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
    }
    return o === out.length ? out : out.subarray(0, o);
}
const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64EncodeBytes(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i] & 255, b = i + 1 < bytes.length ? bytes[i + 1] & 255 : 0,
            c = i + 2 < bytes.length ? bytes[i + 2] & 255 : 0;
        out += B64_CHARS.charAt(a >> 2) + B64_CHARS.charAt(((a & 3) << 4) | (b >> 4));
        out += i + 1 < bytes.length ? B64_CHARS.charAt(((b & 15) << 2) | (c >> 6)) : "=";
        out += i + 2 < bytes.length ? B64_CHARS.charAt(c & 63) : "=";
    }
    return out;
}
function hexOf(bytes, n) {
    let h = "";
    for (let i = 0; i < Math.min(n || 16, bytes.length); i++)
        h += ("0" + (bytes[i] & 255).toString(16)).slice(-2);
    return h;
}
function mimeOfBytes(b) {
    if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
    if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
    if (b[0] === 0x47 && b[1] === 0x49) return "image/gif";
    if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57) return "image/webp";
    if (b[0] === 0x42 && b[1] === 0x4d) return "image/bmp";
    // AVIF/HEIC: ....ftyp<brand>
    if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
        const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
        if (brand.indexOf("avif") === 0 || brand.indexOf("avis") === 0) return "image/avif";
        if (brand.indexOf("heic") === 0 || brand.indexOf("heix") === 0 ||
            brand.indexOf("mif1") === 0) return "image/heic";
    }
    if (b[0] === 0xff && b[1] === 0x0a) return "image/jxl";
    return "";
}
// v4: 真机 diag magic=199,68 len=122624 (非JPEG头)。buffer:2 在 aptv 上
// 实证返回 base64 且同款解码器正常, 故内容本身形态不同: 容错处理
// dataURI/引号/前缀垃圾/base64url/原始字节串/hex/字节数组, 未知格式
// 不再丢弃变占位图, 直通给图片加载器试 (Glide 能解的格式比魔数表多),
// 诊断带 head/hex/content-type 供截图定位。
function imgFromB64(content, headers) {
    const ct = headers && (headers["content-type"] || headers["Content-Type"]) || "";
    // 字节数组形态
    if (content && typeof content === "object" && typeof content.length === "number") {
        const bytes = [];
        for (let i = 0; i < content.length; i++) bytes.push(content[i] & 255);
        if (bytes.length < 200) throw new Error("cover short bytes=" + bytes.length);
        const mime = mimeOfBytes(bytes) || "image/jpeg";
        coverStat.last = "bytes hex=" + hexOf(bytes) + " ct=" + ct;
        return {mime: mime, b64: b64EncodeBytes(bytes)};
    }
    let s = String(content || "").trim();
    if (s.length < 200) throw new Error("cover short len=" + s.length + " head=" + s.slice(0, 24));
    // 原始字节串 (latin1): 首字节即图片魔数
    const c0 = s.charCodeAt(0) & 255, c1 = s.charCodeAt(1) & 255;
    if ((c0 === 0xff && c1 === 0xd8) || (c0 === 0x89 && c1 === 0x50) ||
        s.slice(0, 3) === "GIF" || s.slice(0, 4) === "RIFF") {
        const bytes = [];
        for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i) & 255);
        coverStat.last = "rawstr hex=" + hexOf(bytes) + " ct=" + ct;
        return {mime: mimeOfBytes(bytes) || "image/jpeg", b64: b64EncodeBytes(bytes)};
    }
    const dm = s.match(/^data:[^;,]*;base64,/i);
    if (dm) s = s.slice(dm[0].length);
    if (s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.slice(1, -1);
    s = s.replace(/\s+/g, "");
    // hex 形态
    if (/^[0-9a-fA-F]+$/.test(s) && s.length % 2 === 0 &&
        /^(ffd8|89504e47|474946|52494646)/i.test(s)) {
        const bytes = [];
        for (let i = 0; i < s.length; i += 2) bytes.push(parseInt(s.slice(i, i + 2), 16));
        coverStat.last = "hex ct=" + ct;
        return {mime: mimeOfBytes(bytes) || "image/jpeg", b64: b64EncodeBytes(bytes)};
    }
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    // 前缀垃圾后藏着真 base64 签名时切到签名处
    const sigs = ["/9j/", "iVBORw", "R0lGOD", "UklGR", "Qk0"];
    let sigAt = -1;
    for (let i = 0; i < sigs.length; i++) {
        const at = s.indexOf(sigs[i]);
        if (at > 0 && at < 512 && (sigAt < 0 || at < sigAt)) sigAt = at;
    }
    if (sigAt > 0) s = s.slice(sigAt);
    const b = b64ToBytes(s, 16);
    const mime = mimeOfBytes(b);
    coverStat.last = "head=" + s.slice(0, 24) + " hex=" + hexOf(b) +
        " len=" + s.length + " ct=" + ct + (mime ? "" : " pass");
    if (mime) return {mime: mime, b64: s};
    // 未知魔数但像 base64 大图: 直通试解, 不变占位图
    if (s.length > 2000 && /^[A-Za-z0-9+/=]+$/.test(s.slice(0, 2000)))
        return {mime: /^image\//.test(ct) ? ct.split(";")[0] : "image/jpeg", b64: s};
    throw new Error("cover magic " + b[0] + "," + b[1] + " head=" + s.slice(0, 24) +
        " hex=" + hexOf(b) + " len=" + s.length + " ct=" + ct);
}
function cachePut(url, img) {
    if (!coverCache[url]) coverKeys.push(url);
    coverCache[url] = img;
    while (coverKeys.length > 300) delete coverCache[coverKeys.shift()];
}
const COVER_HEADERS = {"User-Agent": UA, "Referer": "https://xiaobingduanju.com/",
    "Accept": "image/jpeg,image/png,image/*,*/*;q=0.8", "Accept-Encoding": "identity",
    "Connection": "keep-alive"};
function picOf(u) {
    u = String(u || "");
    if (!/^https?:\/\//.test(u)) return u;
    // cv=4 破图片加载器对 v2 占位图的缓存 (Glide 按 URL 缓存解码结果)
    if (proxyUrlFn) {
        try { const r = proxyUrlFn({type: "img", url: u, cv: "4"});
            if (typeof r === "string" && r) return r; } catch (e) {}
    }
    let base = "";
    try { if (typeof getProxy === "function") base = getProxy(true); } catch (e) {}
    if (typeof base !== "string" || !base) base = "http://127.0.0.1:9978/proxy?do=js";
    return base + "&type=img&cv=4&url=" + encodeURIComponent(u);
}
function prefetchCovers(items) {
    try {
        let fired = 0;
        for (let i = 0; i < items.length && fired < 60; i++) {
            const m = String(items[i].vod_pic || "").match(/[?&]url=([^&]+)/);
            if (!m) continue;
            let url; try { url = decodeURIComponent(m[1]); } catch (e) { continue; }
            if (coverCache[url] || coverInflight[url]) continue;
            coverInflight[url] = 1; fired++;
            const done = function (content) {
                delete coverInflight[url];
                try {
                    if (content) { cachePut(url, imgFromB64(content)); coverStat.ok++; }
                } catch (e) { coverStat.fail++; coverStat.last = "预取 " + errText(e); }
            };
            try {
                if (isLegacy()) {
                    const g = globalThis.http;
                    if (typeof g !== "function") { delete coverInflight[url]; continue; }
                    const p = g(url, {headers: COVER_HEADERS, buffer: 2, timeout: 8000});
                    if (!p || typeof p.then !== "function") { delete coverInflight[url]; continue; }
                    p.then(function (res) {
                        done(typeof res === "string" ? res
                            : (res && res.content != null ? res.content
                                : (res && res.body != null ? res.body : "")));
                    }, function () { delete coverInflight[url]; });
                } else {
                    http(url, {headers: COVER_HEADERS, buffer: 2, timeout: 8000})
                        .then(done, function () { delete coverInflight[url]; });
                }
            } catch (e) { delete coverInflight[url]; }
        }
    } catch (e) {}
}
const PLACEHOLDER_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
function proxyResult(img) {
    if (!img || !img.mime || !img.b64)
        img = {mime: "image/png", b64: PLACEHOLDER_B64, placeholder: 1};
    const headers = img.placeholder ? {"Cache-Control": "no-store"}
        : {"Cache-Control": "public, max-age=604800, immutable"};
    if (isLegacy() || !proxyUrlFn) return [200, img.mime, img.b64, headers, 1];
    return [200, img.mime, Array.prototype.slice.call(b64ToBytes(img.b64)), headers];
}
function coverProxy(params) {
    try {
        let p = params;
        if (typeof p === "string") {
            const t = p.trim();
            if (t.charAt(0) === "{") { try { p = JSON.parse(t); } catch (e) { p = null; } }
            if (!p || typeof p !== "object") {
                p = {}; t.split("&").forEach(function (pair) {
                    const i = pair.indexOf("=");
                    if (i > 0) p[pair.slice(0, i)] = pair.slice(i + 1);
                });
            }
        }
        let url = p && p.url != null ? p.url : "";
        if (Array.isArray(url)) url = url.length ? url[0] : "";
        url = String(url || "");
        for (let i = 0; i < 3 && url && !/^https?:\/\//.test(url) && url.indexOf("%") >= 0; i++) {
            try { url = decodeURIComponent(url); } catch (e) { break; }
        }
        if (!/^https?:\/\//.test(url)) return proxyResult(null);
        const hit = coverCache[url];
        if (hit) return proxyResult(hit);
        if (isLegacy()) {
            // 同步拉取, 失败换路重试: 原样 -> http -> 无Referer桌面UA
            // (封面 CDN 是 Cloudflare, 真机网络可能拦 https 或 Referer)
            const tries = [
                [url, COVER_HEADERS],
                [url.replace(/^https:/, "http:"), COVER_HEADERS],
                [url, {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0 Safari/537.36",
                    "Connection": "keep-alive"}]
            ];
            let lastErr = null;
            for (let i = 0; i < tries.length; i++) {
                try {
                    const res = req(tries[i][0],
                        {headers: tries[i][1], buffer: 2, timeout: 5000});
                    if (res && typeof res === "object" && res.code != null && Number(res.code) >= 400)
                        throw new Error("HTTP " + res.code);
                    const content = typeof res === "string" ? res
                        : (res && res.content != null ? String(res.content)
                            : (res && res.body != null ? String(res.body) : ""));
                    const img = imgFromB64(content, res && (res.headers || res.header));
                    cachePut(url, img);
                    coverStat.ok++;
                    return proxyResult(img);
                } catch (e) { lastErr = e; }
            }
            coverStat.fail++;
            coverStat.last = "代理 " + errText(lastErr);
            return proxyResult(null);
        }
        let pending;
        try { pending = http(url, {headers: COVER_HEADERS, buffer: 2, timeout: 8000}); }
        catch (e) { return Promise.resolve(proxyResult(null)); }
        return Promise.resolve(pending).then(function (content) {
            try {
                const img = imgFromB64(content);
                cachePut(url, img);
                coverStat.ok++;
                return proxyResult(img);
            } catch (e) {
                coverStat.fail++; coverStat.last = "代理 " + errText(e);
                return proxyResult(null);
            }
        }).catch(function (e) {
            coverStat.fail++; coverStat.last = "代理 " + errText(e);
            return proxyResult(null);
        });
    } catch (e) { return proxyResult(null); }
}

function errText(e) {
    const s = String(e && e.message || e || "未知错误");
    return s.length > 160 ? s.slice(0, 160) : s;
}
function diagItem(stage, e) {
    return {vod_id: "dafeiyu-diag", vod_name: "⚠ 大肥鱼短剧请求失败（截图发我）",
        vod_pic: "", vod_remarks: stage + ": " + errText(e)};
}
function diagPage(pg, stage, e) {
    return {list: [diagItem(stage, e)], page: 1, pagecount: 1, limit: PAGE_SIZE, total: 1};
}
function emptyPage(pg) {
    const page = Math.max(1, parseInt(pg) || 1);
    return {list: [], page: page, pagecount: page, limit: PAGE_SIZE, total: 0};
}
function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") {
        try { return JSON.parse(extend) || {}; } catch (e) { return {}; }
    }
    return extend;
}
function qs(params) {
    const parts = [];
    for (const k in params) {
        const v = params[k];
        if (v === "" || v == null) continue;
        parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
    }
    return parts.join("&");
}
async function api(path, params, budgetMs) {
    const deadline = Date.now() + (budgetMs || 8000);
    const hosts = [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }));
    let lastErr = null;
    for (let i = 0; i < hosts.length; i++) {
        const remain = deadline - Date.now();
        if (remain < 700) break;
        try {
            const r = await httpFull(hosts[i] + path + "?" + qs(params), {
                headers: {"User-Agent": UA, "Referer": hosts[i] + "/", "Accept": "application/json"},
                timeout: Math.max(700, Math.min(remain, i === 0 ? remain : 3000))});
            if (r.code >= 400) throw new Error("HTTP " + r.code + " " + hosts[i]);
            const j = JSON.parse(r.content || "{}");
            if (j.code !== 0) throw new Error("接口code=" + j.code + " " + (j.msg || ""));
            goodHost = hosts[i];
            return j.data || {};
        } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("请求失败");
}
function toItem(it) {
    const cnt = it.video && it.video.details_count ? String(it.video.details_count) : "";
    const paid = it.pricing && Number(it.pricing.access) !== 1;
    return {
        vod_id: String(it.id || ""),
        vod_name: String(it.name || "").replace(/[$#]/g, " ").trim(),
        vod_pic: picOf(it.cover_image || it.cover_imagey || ""),
        vod_remarks: (cnt ? cnt + "集" : "") + (paid ? " 付费" : "")
    };
}
function pageResult(list, pg, total) {
    const page = Math.max(1, parseInt(pg) || 1);
    const hasMore = list.length >= PAGE_SIZE;
    return {list: list, page: page, pagecount: hasMore ? 999 : page,
        limit: PAGE_SIZE, total: total || (hasMore ? 999 * PAGE_SIZE : list.length)};
}
async function fetchList(params, pg, budgetMs) {
    const data = await api("/api/v1/content/list",
        Object.assign({content_type: 1, page: pg, page_size: PAGE_SIZE}, params), budgetMs);
    const list = (data.list || []).map(toItem).filter(function (x) { return x.vod_id && x.vod_name; });
    prefetchCovers(list);
    return {list: list, total: Number(data.total || 0)};
}
async function fetchEpisodes(resourceId, budgetMs) {
    const eps = [];
    const deadline = Date.now() + (budgetMs || 8000);
    for (let pg = 1; pg <= 10; pg++) {
        const remain = deadline - Date.now();
        if (remain < 700) break;
        const data = await api("/api/v1/content/episodes",
            {resource_id: resourceId, content_type: 1, page: pg, page_size: 100}, remain);
        const list = data.list || [];
        for (let i = 0; i < list.length; i++) eps.push(list[i]);
        if (list.length < 100) break;
    }
    eps.sort(function (a, b) { return (a.index || 0) - (b.index || 0); });
    return eps;
}

const logic = {
    async homeContent() {
        return {class: CLASSES, filters: FILTERS};
    },
    async homeVideoContent() {
        try {
            const r = await fetchList({level2: SUBS[8][1], sort: "latest"}, 1, 7000);
            return {list: r.list};
        } catch (e) { return {list: [diagItem("主页", e)]}; }
    },
    async categoryContent(tid, pg, filter, extend) {
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        try {
            let r;
            if (tid === "rank") {
                const period = ["5", "1", "6", "2"].indexOf(String(ext.period)) >= 0
                    ? String(ext.period) : "5";
                const data = await api("/api/v1/content/ranking",
                    {content_type: 1, page: page, page_size: PAGE_SIZE, period: period}, 8000);
                const list = (data.list || []).map(toItem)
                    .filter(function (x) { return x.vod_id && x.vod_name; });
                prefetchCovers(list);
                // 排行榜为固定 TOP30, 接口忽略 page, 第2页起回空防重复
                if (page > 1) return {list: [], page: page, pagecount: 1,
                    limit: PAGE_SIZE, total: list.length};
                return {list: list, page: 1, pagecount: 1,
                    limit: PAGE_SIZE, total: list.length};
            } else if (tid === "search") {
                const params = {sort: ext.sort || "latest"};
                const tag = TAGS.some(function (t) { return t[1] === ext.tag; }) ? ext.tag : "";
                if (tag) params[tag.charAt(0) === "t" ? "tag_ids" : "source_tag_ids"] = tag.slice(1);
                r = await fetchList(params, page, 8000);
            } else {
                const sub = SUBS.some(function (s) { return s[1] === ext.sub; }) ? ext.sub : SUBS[0][1];
                r = await fetchList({level2: sub, sort: ext.sort || "latest"}, page, 8000);
            }
            if (!r.list.length && page === 1) throw new Error("分类空列表");
            return pageResult(r.list, page, r.total);
        } catch (e) { return diagPage(page, "分类", e); }
    },
    async detailContent(ids) {
        const id = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        try {
            if (!/^[0-9a-f]{24}$/i.test(id)) throw new Error("详情id非法: " + id);
            const deadline = Date.now() + 9000;
            const data = await api("/api/v1/content/detail", {id: id, content_type: 1}, 5000);
            const c = data.content || {};
            if (!c.resource_id) throw new Error("详情无resource_id");
            const eps = await fetchEpisodes(c.resource_id, Math.max(1500, deadline - Date.now()));
            if (!eps.length) throw new Error("详情无选集");
            const mk = function (mode) {
                return eps.map(function (e, i) {
                    const name = ("第" + (e.index || i + 1) + "集").replace(/[$#]/g, " ");
                    return name + "$" + mode + "|" + c.resource_id + "|" + e.detail_id;
                }).join("#");
            };
            const tags = (c.tags || []).map(function (t) { return t.name; }).join(" ");
            return {list: [{
                vod_id: id,
                vod_name: String(c.name || "大肥鱼短剧"),
                vod_pic: picOf(c.cover_image || c.cover_imagey || ""),
                vod_remarks: eps.length + "集",
                vod_year: String(c.published_at || "").slice(0, 4),
                vod_area: "", vod_director: "", vod_actor: "",
                vod_type: tags,
                vod_content: String(c.description || "") + "\n[封面诊断v4 ok=" + coverStat.ok + " fail=" + coverStat.fail + (coverStat.last ? " last=" + coverStat.last : "") + "]",
                vod_play_from: "在线播放$$$备用",
                vod_play_url: mk("P") + "$$$" + mk("B")
            }]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$dafeiyu-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        const page = Math.max(1, parseInt(pg) || 1);
        if (!keyword) return emptyPage(page);
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        try {
            const r = await fetchList({keyword: keyword}, page, 4500);
            if (!r.list.length && !isQuick) return emptyPage(page);
            return pageResult(r.list, page, r.total);
        } catch (e) {
            return isQuick ? emptyPage(page) : diagPage(page, "搜索", e);
        }
    },
    async playerContent(flag, id) {
        try {
            const parts = String(id || "").split("|");
            if (parts.length !== 3 || !/^[0-9a-f]+$/i.test(parts[1]) || !/^[0-9a-f]+$/i.test(parts[2]))
                throw new Error("选集id非法: " + id);
            const deadline = Date.now() + 9500;
            let lastErr = null;
            for (let attempt = 0; attempt < 2; attempt++) {
                const remain = deadline - Date.now();
                if (remain < 1200) break;
                try {
                    let url = "";
                    if (parts[0] === "B" && attempt === 0) {
                        const eps = await fetchEpisodes(parts[1], Math.min(remain, 6000));
                        const ep = eps.filter(function (e) { return e.detail_id === parts[2]; })[0];
                        if (ep && ep.preview_url) url = ep.preview_url;
                        if (!url) throw new Error("备用线无preview_url");
                    } else {
                        const data = await api("/api/v1/content/body",
                            {resource_id: parts[1], detail_id: parts[2], content_type: 1},
                            Math.min(remain, 7000));
                        const sources = data.playback_sources || [];
                        if (Number(data.access) !== 1 || !sources.length || !sources[0].url)
                            throw new Error("该集需会员/付费 access=" + data.access);
                        url = sources[0].url;
                    }
                    if (url.charAt(0) === "/") url = goodHost + url;
                    if (!/^https?:\/\//i.test(url)) throw new Error("播放地址非法");
                    return {parse: 0, jx: 0, url: url,
                        header: {"User-Agent": UA, "Referer": goodHost + "/"}};
                } catch (e) { lastErr = e; }
            }
            throw lastErr || new Error("播放解析超时");
        } catch (e) {
            return {parse: 0, jx: 0, url: "",
                msg: "大肥鱼短剧播放失败(10s内): " + errText(e) + "，请切备用线路/换源"};
        }
    },
    setProxyUrl(fn) { proxyUrlFn = fn; },
    proxy(params) { return coverProxy(params); }
};

export default dual(logic);
