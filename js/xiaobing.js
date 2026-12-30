// 大肥鱼短剧 xiaobingduanju.com TVBox JS 源 v6 (tvbox18) 源名=网站名
// v5 封面解密: 真机封面是 AES-ECB/Pkcs7 加密字节 (diag magic=199,68 与
// 明文封面加密样本首字节完全一致), 助手出口拿到的是明文 JPEG 故一直没
// 发现。算法实证于站点前端 worker chunk: CryptoJS AES.decrypt ECB Pkcs7,
// key=Utf8.parse(img_key), img_key 由 /api/v1/merchant_dictionary/list
// ?key=img_key 公开下发 (用户抓包实证), 运行时现取缓存不写死。
// v6 分类按用户指定+网站排版: 首页(每日推荐/每日更新/家庭禁忌/熟女人妻/都市情感/
// 调教支配/古装仙侠/重生穿越/男男频道/其他爽剧 十小类) / 搜索页(不变) /
// 排行榜(今日热播/口碑精选/本站观看榜 + 当日/本周/近15日/本月) /
// 聚合页(本期专题 都市情感/古装风云/仙侠奇遇/绝境求生, page_config 热词模块) /
// 刷剧(/feed swipe-feed 游标流). 备用域名 xiaobing/www/dafeiyu18/www
// 新壳并行竞速取最快记住, 旧壳串行短超时.
// 封面走壳本地代理+异步预取缓存 (对齐 aptv)。v3 修真机不出图:
// v2 用 atob() 解 base64 验魔数, 壳 QuickJS 无 atob/btoa (aptv 一直纯JS解码),
// 每张封面都在 imgFromB64 抛错变占位图; 改纯JS解码(只解头部验魔数),
// vod_pic 加 cv=5 破图片加载器对 v2 占位图的缓存, 代理失败自动换 http/无Referer 重试,
// 封面成败计数写进详情简介尾部供截图诊断。
// Next.js 站, API: /api/v1/content/list|detail|episodes|body, 游客可播
// 大类 成人短剧, 子类(家庭禁忌..大肥鱼精选)+排序筛选嵌套 (level2=菜单id, sort=)
// 播放: 单线路(站名) content/body playback_sources 票据 m3u8 (约3h有效,
// 每次现取), 失败内部自动切 episodes preview_url 兜底, 不展示备用线
// 规矩: 静态零请求home / pagecount=999 / 失败诊断项 / search≤5s quick回空 / player≤10s / proxy恒200同步
import {dual, http, httpFull, isLegacy} from "../lib/dual.js";

const HOSTS = ["https://xiaobingduanju.com", "https://www.xiaobingduanju.com",
    "https://dafeiyu18.com", "https://www.dafeiyu18.com"];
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
// 首页十小类 (用户指定顺序): 每日推荐/每日更新走 page_config 首页模块 source_rids,
// 其余八类走成人短剧子类 level2 (与 custom_section more_menu_id 一致)
const HOME_SUBS = [
    ["每日推荐", "rec"], ["每日更新", "upd"]
].concat(SUBS.slice(0, 8));
const RANK_BOARDS = [
    ["今日热播", "hottest"], ["口碑精选", "most_liked"], ["本站观看榜", "most_watched"]
];
const AGG_TOPICS = ["全部专题", "都市情感", "古装风云", "仙侠奇遇", "绝境求生"];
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
    {type_id: "home", type_name: "首页"},
    {type_id: "search", type_name: "搜索页"},
    {type_id: "rank", type_name: "排行榜"},
    {type_id: "aggregate", type_name: "聚合页"},
    {type_id: "feed", type_name: "刷剧"}
];
const FILTERS = {
    "home": [
        {key: "sub", name: "标签", value: HOME_SUBS.map(function (s) { return {n: s[0], v: s[1]}; })},
        {key: "sort", name: "排序", value: SORTS}
    ],
    "rank": [
        {key: "board", name: "标签", value: RANK_BOARDS.map(function (b) { return {n: b[0], v: b[1]}; })},
        {key: "period", name: "排序", value: [
            {n: "当日", v: "5"}, {n: "本周", v: "1"},
            {n: "近15日", v: "6"}, {n: "本月", v: "2"}
        ]}
    ],
    "aggregate": [
        {key: "topic", name: "专题", value: AGG_TOPICS.map(function (t) { return {n: t, v: t}; })}
    ],
    "search": [
        {key: "tag", name: "标签", value: TAGS.map(function (t) { return {n: t[0], v: t[1]}; })},
        {key: "sort", name: "排序", value: SORTS}
    ]
};


/* ---- 封面代理: kubokjcdn 真机直连不出图, 壳本地代理拉取+缓存 ---- */
const coverCache = {}, coverKeys = [], coverInflight = {};
const coverStat = {ok: 0, fail: 0, dec: 0, last: ""};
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
    const parts = [];
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i] & 255, b = i + 1 < bytes.length ? bytes[i + 1] & 255 : 0,
            c = i + 2 < bytes.length ? bytes[i + 2] & 255 : 0;
        parts.push(B64_CHARS.charAt(a >> 2) + B64_CHARS.charAt(((a & 3) << 4) | (b >> 4)) +
            (i + 1 < bytes.length ? B64_CHARS.charAt(((b & 15) << 2) | (c >> 6)) : "=") +
            (i + 2 < bytes.length ? B64_CHARS.charAt(c & 63) : "="));
    }
    return parts.join("");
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
// v5: 真机封面为 AES-ECB 加密字节 (magic=199,68), 明文直通、加密解密。
// 容错还原各种 buffer 形态为字节后统一处理。
function bytesFromContent(content) {
    if (content && typeof content === "object" && typeof content.length === "number") {
        const bytes = new Uint8Array(content.length);
        for (let i = 0; i < content.length; i++) bytes[i] = content[i] & 255;
        return bytes;
    }
    let s = String(content || "").trim();
    if (s.length < 200) throw new Error("cover short len=" + s.length + " head=" + s.slice(0, 24));
    const c0 = s.charCodeAt(0) & 255, c1 = s.charCodeAt(1) & 255;
    if ((c0 === 0xff && c1 === 0xd8) || (c0 === 0x89 && c1 === 0x50) ||
        s.slice(0, 3) === "GIF" || s.slice(0, 4) === "RIFF") {
        const bytes = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 255;
        return bytes;
    }
    const dm = s.match(/^data:[^;,]*;base64,/i);
    if (dm) s = s.slice(dm[0].length);
    if (s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.slice(1, -1);
    s = s.replace(/\s+/g, "");
    if (/^[0-9a-fA-F]+$/.test(s) && s.length % 2 === 0 &&
        /^(ffd8|89504e47|474946|52494646)/i.test(s)) {
        const bytes = new Uint8Array(s.length / 2);
        for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
        return bytes;
    }
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    const sigs = ["/9j/", "iVBORw", "R0lGOD", "UklGR", "Qk0"];
    let sigAt = -1;
    for (let i = 0; i < sigs.length; i++) {
        const at = s.indexOf(sigs[i]);
        if (at > 0 && at < 512 && (sigAt < 0 || at < sigAt)) sigAt = at;
    }
    if (sigAt > 0) s = s.slice(sigAt);
    return b64ToBytes(s);
}
/* ---- AES-ECB 解密 (T 表逆轮, 纯 JS, 无 atob/crypto.subtle) ---- */
const SBOX = [], INV_SBOX = [];
const TD0 = new Uint32Array(256), TD1 = new Uint32Array(256),
      TD2 = new Uint32Array(256), TD3 = new Uint32Array(256);
function xtime(a) { return ((a << 1) & 255) ^ (a & 0x80 ? 0x1b : 0); }
function gmul(a, b) { let r = 0; while (b) { if (b & 1) r ^= a; a = xtime(a); b >>= 1; } return r; }
(function buildAesTables() {
    const p = new Array(256), q = new Array(256);
    let x = 1, y = 1;
    do {
        x = x ^ ((x << 1) & 255) ^ (x & 0x80 ? 0x1b : 0);
        y ^= (y << 1) & 255; y ^= (y << 2) & 255; y ^= (y << 4) & 255;
        y &= 255; if (y & 0x80) y ^= 0x09; y &= 255;
        p[x] = y; q[y] = x;
    } while (x !== 1);
    p[0] = 0; q[0] = 0;
    for (let i = 0; i < 256; i++) {
        let v = q[i];
        v ^= ((q[i] << 1) | (q[i] >> 7)) & 255;
        v ^= ((q[i] << 2) | (q[i] >> 6)) & 255;
        v ^= ((q[i] << 3) | (q[i] >> 5)) & 255;
        v ^= ((q[i] << 4) | (q[i] >> 4)) & 255;
        v = (v ^ 0x63) & 255;
        SBOX[i] = v; INV_SBOX[v] = i;
    }
    for (let i = 0; i < 256; i++) {
        const v = INV_SBOX[i], a = gmul(v, 14), b = gmul(v, 11),
              c = gmul(v, 13), d = gmul(v, 9);
        TD0[i] = (a << 24) | (d << 16) | (c << 8) | b;
        TD1[i] = (b << 24) | (a << 16) | (d << 8) | c;
        TD2[i] = (c << 24) | (b << 16) | (a << 8) | d;
        TD3[i] = (d << 24) | (c << 16) | (b << 8) | a;
    }
})();
function aesEcbDecrypt(key, bytes) {
    const Nk = key.length / 4, Nr = Nk + 6;
    const w = Array.prototype.slice.call(key);
    const rcon = [1, 2, 4, 8, 16, 32, 64, 128, 27, 54, 108, 216, 171, 77];
    for (let i = Nk; i < 4 * (Nr + 1); i++) {
        let t = w.slice((i - 1) * 4, i * 4);
        if (i % Nk === 0) t = [SBOX[t[1]] ^ rcon[i / Nk - 1], SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]];
        else if (Nk > 6 && i % Nk === 4) t = t.map(function (v) { return SBOX[v]; });
        for (let j = 0; j < 4; j++) w.push(w[(i - Nk) * 4 + j] ^ t[j]);
    }
    const rkw = new Uint32Array(4 * (Nr + 1)), drkw = new Uint32Array(4 * (Nr + 1));
    for (let i = 0; i < rkw.length; i++) {
        const a = w[i * 4], b = w[i * 4 + 1], c = w[i * 4 + 2], d = w[i * 4 + 3];
        rkw[i] = (a << 24) | (b << 16) | (c << 8) | d;
        drkw[i] = ((gmul(a, 14) ^ gmul(b, 11) ^ gmul(c, 13) ^ gmul(d, 9)) << 24) |
            ((gmul(a, 9) ^ gmul(b, 14) ^ gmul(c, 11) ^ gmul(d, 13)) << 16) |
            ((gmul(a, 13) ^ gmul(b, 9) ^ gmul(c, 14) ^ gmul(d, 11)) << 8) |
            (gmul(a, 11) ^ gmul(b, 13) ^ gmul(c, 9) ^ gmul(d, 14));
    }
    const out = new Uint8Array(bytes.length);
    for (let i = 0; i + 16 <= bytes.length; i += 16) {
        let t0 = ((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]) ^ rkw[Nr * 4];
        let t1 = ((bytes[i + 4] << 24) | (bytes[i + 5] << 16) | (bytes[i + 6] << 8) | bytes[i + 7]) ^ rkw[Nr * 4 + 1];
        let t2 = ((bytes[i + 8] << 24) | (bytes[i + 9] << 16) | (bytes[i + 10] << 8) | bytes[i + 11]) ^ rkw[Nr * 4 + 2];
        let t3 = ((bytes[i + 12] << 24) | (bytes[i + 13] << 16) | (bytes[i + 14] << 8) | bytes[i + 15]) ^ rkw[Nr * 4 + 3];
        for (let r = Nr - 1; r >= 1; r--) {
            const k = r * 4;
            const u0 = TD0[t0 >>> 24] ^ TD1[(t3 >>> 16) & 255] ^ TD2[(t2 >>> 8) & 255] ^ TD3[t1 & 255] ^ drkw[k];
            const u1 = TD0[t1 >>> 24] ^ TD1[(t0 >>> 16) & 255] ^ TD2[(t3 >>> 8) & 255] ^ TD3[t2 & 255] ^ drkw[k + 1];
            const u2 = TD0[t2 >>> 24] ^ TD1[(t1 >>> 16) & 255] ^ TD2[(t0 >>> 8) & 255] ^ TD3[t3 & 255] ^ drkw[k + 2];
            const u3 = TD0[t3 >>> 24] ^ TD1[(t2 >>> 16) & 255] ^ TD2[(t1 >>> 8) & 255] ^ TD3[t0 & 255] ^ drkw[k + 3];
            t0 = u0; t1 = u1; t2 = u2; t3 = u3;
        }
        const ss = [
            ((INV_SBOX[t0 >>> 24] << 24) | (INV_SBOX[(t3 >>> 16) & 255] << 16) |
                (INV_SBOX[(t2 >>> 8) & 255] << 8) | INV_SBOX[t1 & 255]) ^ rkw[0],
            ((INV_SBOX[t1 >>> 24] << 24) | (INV_SBOX[(t0 >>> 16) & 255] << 16) |
                (INV_SBOX[(t3 >>> 8) & 255] << 8) | INV_SBOX[t2 & 255]) ^ rkw[1],
            ((INV_SBOX[t2 >>> 24] << 24) | (INV_SBOX[(t1 >>> 16) & 255] << 16) |
                (INV_SBOX[(t0 >>> 8) & 255] << 8) | INV_SBOX[t3 & 255]) ^ rkw[2],
            ((INV_SBOX[t3 >>> 24] << 24) | (INV_SBOX[(t2 >>> 16) & 255] << 16) |
                (INV_SBOX[(t1 >>> 8) & 255] << 8) | INV_SBOX[t0 & 255]) ^ rkw[3]
        ];
        for (let j = 0; j < 16; j++) out[i + j] = (ss[j >> 2] >>> (24 - (j & 3) * 8)) & 255;
    }
    const pad = out[out.length - 1];
    if (pad < 1 || pad > 16) return null;
    for (let i = out.length - pad; i < out.length; i++) if (out[i] !== pad) return null;
    return out.subarray(0, out.length - pad);
}
/* ---- img_key 运行时取钥缓存 (公开下发, 不写死) ---- */
let imgKey = null, imgKeyPromise = null, imgKeyFailAt = 0;
function utf8Bytes(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) {
        let c = str.charCodeAt(i);
        if (c < 0x80) out.push(c);
        else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
        else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
            const c2 = str.charCodeAt(++i);
            c = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
            out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63),
                0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
}
function setImgKey(value) {
    const bytes = utf8Bytes(String(value || "").trim());
    if ([16, 24, 32].indexOf(bytes.length) < 0)
        throw new Error("img_key 长度无效 " + bytes.length);
    imgKey = bytes;
    return bytes;
}
function ensureImgKey() {
    if (imgKey) return Promise.resolve(imgKey);
    if (imgKeyPromise) return imgKeyPromise;
    if (Date.now() - imgKeyFailAt < 30000) return Promise.resolve(null);
    imgKeyPromise = api("/api/v1/merchant_dictionary/list",
        {key: "img_key", page: 1, page_size: 1}, 6000)
        .then(function (data) {
            const list = data.list || [];
            const item = list.filter(function (x) { return x.key === "img_key"; })[0] || list[0];
            if (!item) throw new Error("img_key 缺失");
            return setImgKey(item.value);
        })
        .catch(function (e) {
            imgKeyFailAt = Date.now();
            coverStat.last = "取钥失败 " + errText(e);
            return null;
        })
        .then(function (k) { imgKeyPromise = null; return k; });
    return imgKeyPromise;
}
function ensureImgKeySync() {
    if (imgKey) return true;
    if (Date.now() - imgKeyFailAt < 30000) return false;
    const hosts = [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }));
    for (let i = 0; i < hosts.length; i++) {
        try {
            const res = req(hosts[i] +
                "/api/v1/merchant_dictionary/list?key=img_key&page=1&page_size=1",
                {headers: {"User-Agent": UA, "Referer": hosts[i] + "/",
                    "Accept": "application/json"}, timeout: 4000});
            const content = typeof res === "string" ? res
                : (res && res.content != null ? String(res.content) : "");
            const j = JSON.parse(content || "{}");
            const list = (j.data && j.data.list) || [];
            const item = list.filter(function (x) { return x.key === "img_key"; })[0] || list[0];
            if (item) { setImgKey(item.value); goodHost = hosts[i]; return true; }
        } catch (e) { coverStat.last = "同步取钥失败 " + errText(e); }
    }
    imgKeyFailAt = Date.now();
    return false;
}
function imgFromBytes(bytes, headers) {
    const ct = headers && (headers["content-type"] || headers["Content-Type"]) || "";
    if (!bytes || bytes.length < 200)
        throw new Error("cover short bytes=" + (bytes ? bytes.length : 0));
    const mime = mimeOfBytes(bytes);
    if (mime) {
        coverStat.last = "plain hex=" + hexOf(bytes) + " len=" + bytes.length + " ct=" + ct;
        return {mime: mime, b64: b64EncodeBytes(bytes)};
    }
    if (bytes.length % 16 === 0) {
        if (!imgKey) {
            const e = new Error("cover encrypted need img_key hex=" + hexOf(bytes) +
                " len=" + bytes.length);
            e.needImgKey = 1;
            throw e;
        }
        const dec = aesEcbDecrypt(imgKey, bytes);
        const dmime = dec && mimeOfBytes(dec);
        if (dmime) {
            coverStat.dec++;
            coverStat.last = "dec hex=" + hexOf(dec) + " len=" + dec.length + " ct=" + ct;
            return {mime: dmime, b64: b64EncodeBytes(dec)};
        }
        throw new Error("cover decrypt fail hex=" + hexOf(bytes) + " len=" + bytes.length +
            " decHex=" + (dec ? hexOf(dec) : "pad") + " ct=" + ct);
    }
    coverStat.last = "pass hex=" + hexOf(bytes) + " len=" + bytes.length + " ct=" + ct;
    return {mime: /^image\//.test(ct) ? ct.split(";")[0] : "image/jpeg",
        b64: b64EncodeBytes(bytes)};
}
function imgFromB64(content, headers) {
    return imgFromBytes(bytesFromContent(content), headers);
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
    // cv=5 破图片加载器对 v2 占位图的缓存 (Glide 按 URL 缓存解码结果)
    if (proxyUrlFn) {
        try { const r = proxyUrlFn({type: "img", url: u, cv: "5"});
            if (typeof r === "string" && r) return r; } catch (e) {}
    }
    let base = "";
    try { if (typeof getProxy === "function") base = getProxy(true); } catch (e) {}
    if (typeof base !== "string" || !base) base = "http://127.0.0.1:9978/proxy?do=js";
    return base + "&type=img&cv=5&url=" + encodeURIComponent(u);
}
function prefetchCovers(items) {
    try {
        ensureImgKey();
        let fired = 0;
        for (let i = 0; i < items.length && fired < 60; i++) {
            const m = String(items[i].vod_pic || "").match(/[?&]url=([^&]+)/);
            if (!m) continue;
            let url; try { url = decodeURIComponent(m[1]); } catch (e) { continue; }
            if (coverCache[url] || coverInflight[url]) continue;
            coverInflight[url] = 1; fired++;
            const done = function (content) {
                delete coverInflight[url];
                if (!content) return;
                try { cachePut(url, imgFromB64(content)); coverStat.ok++; }
                catch (e) {
                    if (e && e.needImgKey) {
                        ensureImgKey().then(function (k) {
                            try {
                                if (!k) throw new Error("img_key 不可用");
                                cachePut(url, imgFromB64(content)); coverStat.ok++;
                            } catch (e2) {
                                coverStat.fail++;
                                coverStat.last = "预取 " + errText(e2);
                            }
                        });
                    } else { coverStat.fail++; coverStat.last = "预取 " + errText(e); }
                }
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
                    let img;
                    try { img = imgFromB64(content, res && (res.headers || res.header)); }
                    catch (e1) {
                        if (e1 && e1.needImgKey && ensureImgKeySync())
                            img = imgFromB64(content, res && (res.headers || res.header));
                        else throw e1;
                    }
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
            const finish = function () {
                const img = imgFromB64(content);
                cachePut(url, img);
                coverStat.ok++;
                return proxyResult(img);
            };
            try { return finish(); }
            catch (e) {
                if (e && e.needImgKey)
                    return ensureImgKey().then(function (k) {
                        if (!k) throw new Error("img_key 不可用");
                        return finish();
                    });
                throw e;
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
    const budget = budgetMs || 8000, deadline = Date.now() + budget;
    const hosts = [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }));
    async function attempt(host, ms) {
        const r = await httpFull(host + path + "?" + qs(params), {
            headers: {"User-Agent": UA, "Referer": host + "/", "Accept": "application/json",
                "Accept-Encoding": "identity"},
            timeout: ms});
        if (r.code >= 400) throw new Error("HTTP " + r.code + " " + host);
        const j = JSON.parse(r.content || "{}");
        if (j.code !== 0) throw new Error("接口code=" + j.code + " " + (j.msg || "") + " " + host);
        return {host: host, data: j.data || {}};
    }
    // 备用域名自动测速: 新壳前三域并行竞速硬截止取最快记住, 第四域串行
    // 兜底; 旧壳串行短超时逐个试
    if (!isLegacy()) {
        const attempts = hosts.slice(0, 3).map(function (h) { return attempt(h, budget); });
        const winner = await new Promise(function (resolve) {
            let settled = 0, lastErr = null, done = false;
            const timer = setTimeout(function () { if (!done) { done = true; resolve({err: lastErr || new Error("竞速超时")}); } }, budget);
            attempts.forEach(function (p) {
                p.then(function (r) { if (!done) { done = true; clearTimeout(timer); resolve(r); } },
                    function (e) { lastErr = e; settled++; if (settled >= attempts.length && !done) { done = true; clearTimeout(timer); resolve({err: lastErr}); } });
            });
        });
        if (winner && winner.data) { goodHost = winner.host; return winner.data; }
        let lastErr = winner && winner.err;
        for (let i = 3; i < hosts.length; i++) {
            const remain = deadline - Date.now();
            if (remain < 700) break;
            try {
                const r = await attempt(hosts[i], Math.max(700, remain));
                goodHost = r.host;
                return r.data;
            } catch (e) { lastErr = e; }
        }
        throw lastErr || new Error("请求失败");
    }
    let lastErr = null;
    for (let i = 0; i < hosts.length; i++) {
        const remain = deadline - Date.now();
        if (remain < 700) break;
        try {
            const r = await attempt(hosts[i], Math.max(700, i === 0 ? remain : Math.min(remain, 3000)));
            goodHost = r.host;
            return r.data;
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


// 按 source_rids 取指定片单并按配置顺序排 (首页每日推荐/更新、聚合专题)
async function fetchByRids(rids, budgetMs) {
    const data = await api("/api/v1/content/list",
        {content_type: 1, page: 1, page_size: Math.max(30, rids.length),
         resource_ids: rids.join(",")}, budgetMs || 8000);
    const byRid = {};
    (data.list || []).forEach(function (it) { byRid[it.resource_id] = it; });
    const ordered = rids.map(function (r) { return byRid[r]; })
        .filter(function (x) { return !!x; });
    const list = ordered.map(toItem).filter(function (x) { return x.vod_id && x.vod_name; });
    prefetchCovers(list);
    return list;
}
async function fetchHomeModule(title, budgetMs) {
    const data = await api("/api/v1/page_config/get", {page_key: "home"}, budgetMs || 6000);
    const mods = (((data.config || {}).recommend_fixed || {}).modules || [])
        .filter(function (m) { return m.enabled && m.title === title; });
    let rids = [];
    mods.forEach(function (m) {
        (m.type_groups || []).forEach(function (g) {
            if (Number(g.content_type) === 1) rids = rids.concat(g.source_rids || []);
        });
        if (!rids.length) rids = rids.concat(m.source_rids || []);
    });
    if (!rids.length) throw new Error("首页模块无片单: " + title);
    return fetchByRids(rids, 8000);
}
async function fetchAggregate(topic, budgetMs) {
    const deadline = Date.now() + (budgetMs || 9000);
    let period = "";
    try {
        const pd = await api("/api/v1/page_config/periods",
            {page_key: "aggregate"}, Math.min(4000, deadline - Date.now()));
        period = (pd.periods || [])[0] || "";
    } catch (e) {}
    const params = {page_key: "aggregate"};
    if (period) params.period = period;
    const data = await api("/api/v1/page_config/get", params,
        Math.max(2000, deadline - Date.now()));
    const mods = (((data.config || {}).hot_word_module || {}).modules || [])
        .filter(function (m) { return m.enabled !== false; });
    if (!mods.length) throw new Error("聚合页无专题模块");
    let rids = [];
    if (topic && topic !== "全部专题") {
        const hit = mods.filter(function (m) { return m.name === topic; })[0];
        rids = hit ? (hit.source_rids || []) : [];
        if (!rids.length) mods.forEach(function (m) { rids = rids.concat(m.source_rids || []); });
    } else {
        mods.forEach(function (m) { rids = rids.concat(m.source_rids || []); });
    }
    if (!rids.length) throw new Error("聚合专题无片单");
    return fetchByRids(rids, Math.max(2000, deadline - Date.now()));
}
// 刷剧 swipe-feed 游标流: 模块内缓存游标链, 壳重建时从头迭代到目标页
const feedCursors = [""];
async function fetchFeed(page, budgetMs) {
    const deadline = Date.now() + (budgetMs || 9000);
    let cursor = feedCursors[Math.min(page - 1, feedCursors.length - 1)] || "";
    let curPage = feedCursors.length - 1 >= page - 1 ? page : feedCursors.length;
    if (curPage < 1) { curPage = 1; cursor = ""; }
    while (true) {
        const remain = deadline - Date.now();
        if (remain < 900) throw new Error("刷剧加载超时");
        const params = {page_size: PAGE_SIZE};
        if (cursor) params.cursor = cursor;
        const data = await api("/api/v1/content/swipe-feed", params, remain);
        const list = (data.list || []).map(toItem)
            .filter(function (x) { return x.vod_id && x.vod_name; });
        const next = data.next_cursor || "";
        if (next) feedCursors[curPage] = next;
        if (curPage >= page) {
            prefetchCovers(list);
            return {list: list, hasMore: !!next};
        }
        if (!next) return {list: [], hasMore: false};
        cursor = next;
        curPage++;
    }
}

const logic = {
    async homeContent() {
        return {class: CLASSES, filters: FILTERS};
    },
    async homeVideoContent() {
        try {
            const list = await fetchHomeModule("每日推荐", 7000);
            return {list: list};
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
                const board = RANK_BOARDS.some(function (b) { return b[1] === ext.board; })
                    ? ext.board : "hottest";
                const data = await api("/api/v1/content/ranking",
                    {content_type: 1, page: 1, page_size: PAGE_SIZE,
                     period: period, sort: board}, 8000);
                const list = (data.list || []).map(toItem)
                    .filter(function (x) { return x.vod_id && x.vod_name; });
                prefetchCovers(list);
                // 排行榜为固定 TOP30, 接口忽略 page, 第2页起回空防重复
                if (page > 1) return {list: [], page: page, pagecount: 1,
                    limit: PAGE_SIZE, total: list.length};
                return {list: list, page: 1, pagecount: 1,
                    limit: PAGE_SIZE, total: list.length};
            } else if (tid === "aggregate") {
                const topic = AGG_TOPICS.indexOf(ext.topic) >= 0 ? ext.topic : "全部专题";
                const list = await fetchAggregate(topic, 9000);
                if (page > 1) return {list: [], page: page, pagecount: 1,
                    limit: PAGE_SIZE, total: list.length};
                return {list: list, page: 1, pagecount: 1,
                    limit: PAGE_SIZE, total: list.length};
            } else if (tid === "feed") {
                const fr = await fetchFeed(page, 9000);
                if (!fr.list.length && page === 1) throw new Error("刷剧空列表");
                return {list: fr.list, page: page,
                    pagecount: fr.hasMore ? 999 : page, limit: PAGE_SIZE,
                    total: fr.hasMore ? 999 * PAGE_SIZE : fr.list.length};
            } else if (tid === "search") {
                const params = {sort: ext.sort || "latest"};
                const tag = TAGS.some(function (t) { return t[1] === ext.tag; }) ? ext.tag : "";
                if (tag) params[tag.charAt(0) === "t" ? "tag_ids" : "source_tag_ids"] = tag.slice(1);
                r = await fetchList(params, page, 8000);
            } else {
                // 首页十小类; 旧 duanju tid 兼容落到家庭禁忌
                const sub = HOME_SUBS.some(function (x) { return x[1] === ext.sub; })
                    ? ext.sub : "rec";
                if (sub === "rec" || sub === "upd") {
                    const list = await fetchHomeModule(
                        sub === "rec" ? "每日推荐" : "每日更新", 8000);
                    if (page > 1) return {list: [], page: page, pagecount: 1,
                        limit: PAGE_SIZE, total: list.length};
                    return {list: list, page: 1, pagecount: 1,
                        limit: PAGE_SIZE, total: list.length};
                }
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
                vod_content: String(c.description || "") + "\n[封面诊断v5 ok=" + coverStat.ok + " fail=" + coverStat.fail + " dec=" + coverStat.dec + " key=" + (imgKey ? imgKey.length : 0) + (coverStat.last ? " last=" + coverStat.last : "") + "]",
                // 网站无多线路: 单线路用站名, preview_url 仅内部兜底
                vod_play_from: "大肥鱼短剧",
                vod_play_url: mk("P")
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
                    // P: 先票据直链, 失败内部切 preview_url; B 为旧历史
                    // 选集 id 兼容(先 preview 后票据)
                    const usePreview = (parts[0] === "B" && attempt === 0) ||
                        (parts[0] !== "B" && attempt === 1);
                    if (usePreview) {
                        const eps = await fetchEpisodes(parts[1], Math.min(remain, 6000));
                        const ep = eps.filter(function (e) { return e.detail_id === parts[2]; })[0];
                        if (ep && ep.preview_url) url = ep.preview_url;
                        if (!url) throw new Error("preview_url不可用");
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
                msg: "大肥鱼短剧播放失败(10s内): " + errText(e) + "，请重试/换源"};
        }
    },
    setProxyUrl(fn) { proxyUrlFn = fn; },
    proxy(params) { return coverProxy(params); }
};

export default dual(logic);
