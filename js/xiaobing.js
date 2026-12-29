// 小冰短剧 xiaobingduanju.com TVBox JS 源 v1 (tvbox18)
// Next.js 站, API: /api/v1/content/list|detail|episodes|body, 游客可播
// 大类 成人短剧, 子类(家庭禁忌..大肥鱼精选)+排序筛选嵌套 (level2=菜单id, sort=)
// 播放: content/body playback_sources 票据 m3u8 (约3h有效, 每次现取), 备用线走 episodes preview_url
// 规矩: 静态零请求home / pagecount=999 / 失败诊断项 / search≤5s quick回空 / player≤10s / proxy恒200同步
import {dual, httpFull} from "../lib/dual.js";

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
const CLASSES = [{type_id: "duanju", type_name: "成人短剧"}];
const FILTERS = {
    "duanju": [
        {key: "sub", name: "类型", value: SUBS.map(function (s) { return {n: s[0], v: s[1]}; })},
        {key: "sort", name: "排序", value: [
            {n: "最新", v: "latest"}, {n: "最热", v: "hottest"},
            {n: "最多观看", v: "most_watched"}, {n: "最多点赞", v: "most_liked"},
            {n: "最多收藏", v: "most_collected"}, {n: "随机", v: "random"}
        ]}
    ]
};

function errText(e) {
    const s = String(e && e.message || e || "未知错误");
    return s.length > 160 ? s.slice(0, 160) : s;
}
function diagItem(stage, e) {
    return {vod_id: "xiaobing-diag", vod_name: "⚠ 小冰短剧请求失败（截图发我）",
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
        vod_pic: String(it.cover_image || it.cover_imagey || ""),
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
        const sub = SUBS.some(function (s) { return s[1] === ext.sub; }) ? ext.sub : SUBS[0][1];
        try {
            const r = await fetchList({level2: sub, sort: ext.sort || "latest"}, page, 8000);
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
                vod_name: String(c.name || "小冰短剧"),
                vod_pic: String(c.cover_image || c.cover_imagey || ""),
                vod_remarks: eps.length + "集",
                vod_year: String(c.published_at || "").slice(0, 4),
                vod_area: "", vod_director: "", vod_actor: "",
                vod_type: tags,
                vod_content: String(c.description || ""),
                vod_play_from: "在线播放$$$备用",
                vod_play_url: mk("P") + "$$$" + mk("B")
            }]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$xiaobing-diag";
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
                msg: "小冰短剧播放失败(10s内): " + errText(e) + "，请切备用线路/换源"};
        }
    },
    proxy() {
        return [200, "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"}, 1];
    }
};

export default dual(logic);
