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

// GET 缓存(提速轮2): 浏览器靠HTTP缓存/连接复用, 壳req每次全量联网且串行;
// 同URL 90秒内复用, 并发同URL合并一请求。POST/播放/令牌/Set-Cookie不缓存,
// 调用方可传 cache:false 或 cacheTtl:毫秒 覆盖。语义不变, 只少发重复请求。
const _hc=new Map(), _hi=new Map();
function _hkey(url,opts){let h="";try{h=JSON.stringify(opts.headers||{});}catch(e){}return url+"|"+h;}
function _cacheable(url,opts){
  if(opts.cache===false||opts.buffer) return false;
  if(String(opts.method||"get").toLowerCase()!=="get") return false;
  return !/(play|token|m3u8|\.mp4|vodplay|playback)/i.test(url);
}
export async function httpFull(url, options) {
    const opts = Object.assign({}, options || {});
    const _ttl=opts.cacheTtl!=null?Number(opts.cacheTtl):90000;
    delete opts.cache; delete opts.cacheTtl;
    const _can=_cacheable(url,opts)&&_ttl>0;
    const _k=_can?_hkey(url,opts):"";
    if(_can){
      const hit=_hc.get(_k);
      if(hit&&Date.now()-hit.at<_ttl) return {code:hit.code,headers:hit.headers,content:hit.content};
      if(_hi.has(_k)) return _hi.get(_k);
    }
    const _run=(async()=>{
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
    const _out={code: code, headers: hdrs, content: content};
    if(_can&&code===200&&content&&!(hdrs&&(hdrs["set-cookie"]||hdrs["Set-Cookie"]))){
      if(_hc.size>120)_hc.delete(_hc.keys().next().value);
      _hc.set(_k,{at:Date.now(),code:code,headers:hdrs,content:content});
    }
    return _out;
    })();
    if(_can){_hi.set(_k,_run);_run.then(()=>_hi.delete(_k),()=>_hi.delete(_k));}
    return _run;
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

// 结果缓存: 返回/切回/首页与分类重复调用直接命中, 不再重拉源站
const _rc=new Map();
async function _cached(key,ttl,fn){
  const hit=_rc.get(key);
  if(hit&&Date.now()-hit.at<ttl) return JSON.parse(hit.json);
  const r=await fn();
  try{
    const list=r&&r.list;
    const diag=list&&list.length&&/⚠|diag/.test(String(list[0].vod_name||"")+String(list[0].vod_id||""));
    if(r&&!diag){ if(_rc.size>80)_rc.delete(_rc.keys().next().value);
      _rc.set(key,{at:Date.now(),json:JSON.stringify(r)}); }
  }catch(e){}
  return r;
}
export function dual(logic) {
    const _tag=logic.__cacheTag||Math.random().toString(36).slice(2);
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
            return JSON.stringify(await _cached(_tag+"c"+tid+"|"+pg+"|"+JSON.stringify(extend||{}),90000,()=>logic.categoryContent(tid, pg, filter, extend)));
        },
        async detail(id) {
            return JSON.stringify(await _cached(_tag+"d"+JSON.stringify(id),180000,()=>logic.detailContent(Array.isArray(id) ? id : [id])));
        },
        async search(wd, quick, pg) {
            return JSON.stringify(await _cached(_tag+"s"+wd+"|"+quick+"|"+(pg||"1"),60000,()=>logic.searchContent(wd, quick, pg || "1")));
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
            return _cached(_tag+"c"+tid+"|"+pg+"|"+JSON.stringify(extend||{}),90000,()=>logic.categoryContent(tid, pg, filter, extend));
        }
        detailContent(ids) {
            return _cached(_tag+"d"+JSON.stringify(ids),180000,()=>logic.detailContent(ids));
        }
        searchContent(wd, quick, pg) {
            return _cached(_tag+"s"+wd+"|"+quick+"|"+pg,60000,()=>logic.searchContent(wd, quick, pg));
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
