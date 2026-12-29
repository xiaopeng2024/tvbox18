// 用命名空间导入：FongMi 5.9.3 内置 catvod 模块，必须继承其 Spider；
// “影视”等壳没有内置模块，会把 "catvod" 当相对路径解析成空模块，这里再回退到本地垫片。
import * as BUILTIN from "catvod";
import * as SHIM from "./catvod.js";

const Spider = (BUILTIN && typeof BUILTIN.Spider === "function") ? BUILTIN.Spider : SHIM.Spider;
const net = (BUILTIN && BUILTIN.net && typeof BUILTIN.net.req === "function") ? BUILTIN.net : SHIM.net;

// 3.3.2 的 js/lib/http.js 用顶层 let 定义 req（不是 globalThis.req），
// 所以用 typeof 判断；5.9.3 没有全局 req。
const LEGACY = typeof req === "function";

export function isLegacy() {
    return LEGACY;
}

export const DEFAULT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";

function headers(extra) {
    return Object.assign({"User-Agent": DEFAULT_UA}, extra || {});
}

// 返回完整响应对象 {code, headers, content}，便于调用方处理 Set-Cookie、重定向与 WAF 页面检测
export async function httpFull(url, options) {
    const opts = Object.assign({}, options || {});
    if (!opts.method) opts.method = "get";
    opts.headers = headers(opts.headers);
    if (opts.ua) {
        opts.headers["User-Agent"] = opts.ua;
        delete opts.ua;
    }
    let res = LEGACY ? req(url, opts) : await net.req(url, opts);
    if (res && typeof res.then === "function") res = await res;
    if (typeof res === "string") return {code: 200, headers: {}, content: res};
    if (res && res.error) throw new Error(String(res.error));
    const code = (res && res.code != null) ? Number(res.code) : 200;
    const hdrs = (res && (res.headers || res.header)) || {};
    const content = (res && res.content != null)
        ? String(res.content)
        : (res && res.body != null ? String(res.body) : "");
    return {code: code, headers: hdrs, content: content};
}

export async function http(url, options) {
    const r = await httpFull(url, options);
    if (r.code >= 400) throw new Error("HTTP " + r.code);
    return r.content;
}

export async function getJSON(url, options) {
    return JSON.parse(await http(url, options));
}

const PROXY_PLACEHOLDER_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
function proxyPlaceholder(legacyShape) {
    const headers = {"Cache-Control": "no-store"};
    if (legacyShape)
        return [200, "image/png", PROXY_PLACEHOLDER_B64, headers, 1];
    return [200, "image/png", [137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,8,4,0,0,0,181,28,12,2,0,0,0,11,73,68,65,84,120,218,99,252,95,15,0,3,3,2,0,239,162,167,91,0,0,0,0,73,69,78,68,174,66,96,130], headers];
}
function validProxyResult(r, legacyShape) {
    if (!Array.isArray(r) || r.length < 3) return null;
    const code = Number(r[0]);
    if (!isFinite(code) || Math.floor(code) !== code || code !== 200) return null;
    if (typeof r[1] !== "string" || !r[1]) return null;
    const body = r[2];
    const bodyOk = (typeof body === "string" && body.length > 0) ||
        (Array.isArray(body) && body.length > 0) ||
        (body && typeof body === "object" && body.length > 0);
    if (!bodyOk) return null;
    const headers = (r[3] && typeof r[3] === "object" && !Array.isArray(r[3]))
        ? r[3] : {"Cache-Control": "public, max-age=86400"};
    if (legacyShape) {
        if (typeof body === "string") return [200, r[1], body, headers, 1];
        try {
            let bin = "";
            for (let i = 0; i < body.length; i += 8192)
                bin += String.fromCharCode.apply(null,
                    Array.prototype.slice.call(body, i, i + 8192));
            return [200, r[1], btoa(bin), headers, 1];
        } catch (e) { return null; }
    }
    return [200, r[1], body, headers];
}
function safeProxy(logic, params, legacyShape) {
    let r;
    try {
        r = logic.proxy ? logic.proxy(params) : null;
    } catch (e) {
        return proxyPlaceholder(legacyShape);
    }
    if (r && typeof r.then === "function") {
        if (legacyShape) return proxyPlaceholder(true);
        return r.then(
            v => validProxyResult(v, false) || proxyPlaceholder(false),
            () => proxyPlaceholder(false));
    }
    return validProxyResult(r, legacyShape) || proxyPlaceholder(legacyShape);
}

export function dual(logic) {
    const legacy = {
        init(ext) {
            return logic.init ? logic.init(ext) : undefined;
        },
        async home(filter) {
            return JSON.stringify(await logic.homeContent(filter));
        },
        async homeVod() {
            const data = logic.homeVideoContent ? await logic.homeVideoContent() : {list: []};
            return JSON.stringify(data);
        },
        async category(tid, pg, filter, extend) {
            return JSON.stringify(await logic.categoryContent(tid, pg, filter, extend));
        },
        async detail(id) {
            return JSON.stringify(await logic.detailContent(Array.isArray(id) ? id : [id]));
        },
        async search(wd, quick, pg) {
            return JSON.stringify(await logic.searchContent(wd, quick, pg || "1"));
        },
        async play(flag, id, flags) {
            return JSON.stringify(await logic.playerContent(flag, id, flags));
        },
        proxy(params) {
            return safeProxy(logic, params, true);
        }
    };

    if (LEGACY) {
        globalThis["__JS" + "_SPIDER__"] = legacy;
    }

    class App extends Spider {
        constructor() {
            super();
            if (logic.setProxyUrl && typeof this.proxyUrl === "function") {
                try { logic.setProxyUrl(params => this.proxyUrl(params, true)); } catch (e) {}
            }
        }
        init(ext) {
            return logic.init ? logic.init(ext) : undefined;
        }
        homeContent(filter) {
            return logic.homeContent(filter);
        }
        homeVideoContent() {
            return logic.homeVideoContent ? logic.homeVideoContent() : {list: []};
        }
        categoryContent(tid, pg, filter, extend) {
            return logic.categoryContent(tid, pg, filter, extend);
        }
        detailContent(ids) {
            return logic.detailContent(ids);
        }
        searchContent(wd, quick, pg) {
            return logic.searchContent(wd, quick, pg);
        }
        playerContent(flag, id, vipFlags) {
            return logic.playerContent(flag, id, vipFlags);
        }
        proxy(params) {
            return safeProxy(logic, params, false);
        }
    }

    return App;
}
