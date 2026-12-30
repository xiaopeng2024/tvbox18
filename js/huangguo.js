// 黄果短剧 dwe1.ynnaguvm.cc TVBox JS 源 (tvbox18, 2026-12-30)
// 视频/封面解析参考仓库 huangguoai 模块: 公开 JSON 接口 + X-HG-Public-JSON 头;
// 播放 POST /api/videos/{id}/episodes/{ep}/playback 取 streams.main m3u8 直链;
// 封面 AES-128-CBC/Pkcs7 加密图, 走壳本地代理纯JS解密 (无 atob/btoa), 明文直通。
// 大类照网站导航: 首页/黄果原创/AI短剧/AI漫剧/专题/排行榜; 首页板块
// 热门标签/黄果原创/精选推荐/最近上新/热播短剧/专题推荐; 标签照首页热门标签20;
// 备用域名 dwe1/91e8b.ynnaguvm.cc + huangguoai.com + huangguo88.pages.dev 自动测速选最快。
import {dual, http, httpFull, isLegacy} from "../lib/dual.js";
const HOSTS=["https://dwe1.ynnaguvm.cc","https://91e8b.ynnaguvm.cc","https://huangguoai.com","https://huangguo88.pages.dev"];
const NAME="黄果短剧",DIAG="huangguo-diag",PAGE_SIZE=24;
const UA="Mozilla/5.0 (Linux; Android 14; REDMI K90) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
let goodHost=HOSTS[0],lastAttempts="",lastPlayErr="";
const HOT_TAGS=["都市","现代","乱伦","熟女","大男主","绿帽","母子","后宫","校园","系统","奇幻","古风","脑洞","ntr","甜宠","职场","大女主","年下","同学","穿越"];
function tagFilter(){return{key:"tag",name:"热门标签",value:[{n:"全部",v:""}].concat(HOT_TAGS.map(function(t){return{n:t,v:t};}))};}
function sortFilter(){return{key:"sort",name:"排序",value:[{n:"热门",v:"hot"},{n:"最新",v:"new"}]};}
const CLASSES=[
 {type_id:"home",type_name:"首页"},{type_id:"original",type_name:"黄果原创"},
 {type_id:"ai-duanju",type_name:"AI短剧"},{type_id:"ai-manju",type_name:"AI漫剧"},
 {type_id:"topics",type_name:"专题"},{type_id:"ranks",type_name:"排行榜"}];
const FILTERS={
 home:[{key:"sec",name:"板块",value:[{n:"全部",v:""},{n:"黄果原创",v:"original"},{n:"精选推荐",v:"popular"},{n:"最近上新",v:"new"},{n:"热播短剧",v:"hot"},{n:"专题推荐",v:"topics"}]},tagFilter()],
 original:[tagFilter(),sortFilter()],
 "ai-duanju":[tagFilter(),sortFilter()],
 "ai-manju":[tagFilter(),sortFilter()],
 topics:[],
 ranks:[{key:"board",name:"榜单",value:[{n:"热播榜",v:"hot"},{n:"推荐榜",v:"recommend"},{n:"潜力榜",v:"potential"}]}]
};
function errText(e){const s=String(e&&e.message||e||"未知错误").replace(/</g,"‹").replace(/>/g,"›");return(s.length>150?s.slice(0,150):s)+(lastAttempts?" ["+lastAttempts+"]":"");}
function diagItem(stage,e){return{vod_id:DIAG,vod_name:"⚠ "+NAME+"请求失败（截图发我）",vod_pic:"",vod_remarks:stage+": "+errText(e)};}
function diagPage(pg,stage,e){return{list:[diagItem(stage,e)],page:pg||1,pagecount:pg||1,limit:PAGE_SIZE,total:1};}
function emptyPage(pg){const p=Math.max(1,parseInt(pg)||1);return{list:[],page:p,pagecount:p,limit:PAGE_SIZE,total:0};}
function parseExtend(x){if(!x)return{};if(typeof x==="string"){try{return JSON.parse(x)||{};}catch(e){return{};}}return x;}
async function api(path,method,body,budgetMs){
 const budget=budgetMs||8000,deadline=Date.now()+budget;
 const hosts=[goodHost].concat(HOSTS.filter(function(h){return h!==goodHost;}));
 async function attempt(host,ms){
  const t0=Date.now();
  const o={headers:{"User-Agent":UA,"Referer":host+"/","Accept":"application/json, text/plain, */*","X-HG-Public-JSON":"1","Accept-Encoding":"identity"},timeout:ms};
  if(method&&method!=="GET"){o.method=method.toLowerCase();o.headers["Content-Type"]="application/json";o.body=JSON.stringify(body||{});}
  const r=await httpFull(host+path,o);
  lastAttempts=host.replace("https://","")+":"+r.code+"/"+(Date.now()-t0)+"ms";
  if(r.code>=400)throw new Error("HTTP "+r.code+" "+host);
  let j;try{j=JSON.parse(r.content||"{}");}catch(e){throw new Error("接口返回格式无效 "+host);}
  if(!j||j.status!==1)throw new Error("接口失败 "+((j&&j.msg)||"")+" "+host);
  return{host:host,data:j.data||{}};
 }
 if(!isLegacy()){
  const attempts=hosts.slice(0,3).map(function(h){return attempt(h,budget);});
  const winner=await new Promise(function(resolve){
   let settled=0,lastErr=null,done=false;
   const timer=setTimeout(function(){if(!done){done=true;resolve({err:lastErr||new Error("竞速超时")});}},budget);
   attempts.forEach(function(p){p.then(function(r){if(!done){done=true;clearTimeout(timer);resolve(r);}},
    function(e){lastErr=e;settled++;if(settled>=attempts.length&&!done){done=true;clearTimeout(timer);resolve({err:lastErr});}});});
  });
  if(winner&&winner.data){goodHost=winner.host;return winner.data;}
  let lastErr=winner&&winner.err;
  for(let i=3;i<hosts.length;i++){const remain=deadline-Date.now();if(remain<700)break;
   try{const r=await attempt(hosts[i],Math.max(700,remain));goodHost=r.host;return r.data;}catch(e){lastErr=e;}}
  throw lastErr||new Error("请求失败");
 }
 let lastErr=null;
 for(let i=0;i<hosts.length;i++){const remain=deadline-Date.now();if(remain<700)break;
  try{const r=await attempt(hosts[i],Math.max(700,i===0?remain:Math.min(remain,3000)));goodHost=r.host;return r.data;}catch(e){lastErr=e;}}
 throw lastErr||new Error("请求失败");
}
/* ---- 封面代理 + AES-CBC 解密 (参考 huangguoai coverDecrypt) ---- */
const coverCache={},coverKeys=[],coverInflight={};
const coverStat={ok:0,fail:0,dec:0,last:""};
let proxyUrlFn=null;
const B64_REV={};(function(){const s="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";for(let i=0;i<64;i++)B64_REV[s.charAt(i)]=i;})();
function b64ToBytes(b64){const s=String(b64||"");const out=new Uint8Array(((s.length*3)>>2)+3);let o=0,acc=0,bits=0;
 for(let i=0;i<s.length;i++){const ch=s.charAt(i);if(ch==="=")break;const v=B64_REV[ch];if(v==null)continue;acc=(acc<<6)|v;bits+=6;if(bits>=8){bits-=8;out[o++]=(acc>>bits)&255;}}
 return out.subarray(0,o);}
const B64_CHARS="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64EncodeBytes(bytes){const parts=[];
 for(let i=0;i<bytes.length;i+=3){const a=bytes[i]&255,b=i+1<bytes.length?bytes[i+1]&255:0,c=i+2<bytes.length?bytes[i+2]&255:0;
  parts.push(B64_CHARS.charAt(a>>2)+B64_CHARS.charAt(((a&3)<<4)|(b>>4))+(i+1<bytes.length?B64_CHARS.charAt(((b&15)<<2)|(c>>6)):"=")+(i+2<bytes.length?B64_CHARS.charAt(c&63):"="));}
 return parts.join("");}
function mimeOfBytes(b){if(b[0]===0xff&&b[1]===0xd8)return"image/jpeg";if(b[0]===0x89&&b[1]===0x50)return"image/png";
 if(b[0]===0x47&&b[1]===0x49)return"image/gif";if(b[0]===0x52&&b[1]===0x49&&b[8]===0x57)return"image/webp";return"";}
function bytesFromContent(content){
 if(content&&typeof content==="object"&&typeof content.length==="number"){const b=new Uint8Array(content.length);for(let i=0;i<content.length;i++)b[i]=content[i]&255;return b;}
 let s=String(content||"").trim();
 if(s.length<200)throw new Error("cover short len="+s.length);
 const c0=s.charCodeAt(0)&255,c1=s.charCodeAt(1)&255;
 if((c0===0xff&&c1===0xd8)||(c0===0x89&&c1===0x50)||s.slice(0,3)==="GIF"||s.slice(0,4)==="RIFF"){
  const b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i)&255;return b;}
 s=s.replace(/\s+/g,"").replace(/-/g,"+").replace(/_/g,"/");
 return b64ToBytes(s);
}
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
function aesEcbDecryptRaw(key, bytes) {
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
    return out;
}

function hexBytes(h){const b=new Uint8Array(h.length/2);for(let i=0;i<b.length;i++)b[i]=parseInt(h.slice(i*2,i*2+2),16);return b;}
const COVER_KEY=hexBytes("66356439363564663735333336323730");
const COVER_IV=hexBytes("39376236303339346162633266626531");
function aesCbcDecrypt(key,iv,bytes){
 const dec=aesEcbDecryptRaw(key,bytes);if(!dec)return null;
 const out=new Uint8Array(dec.length);
 for(let i=0;i<dec.length;i++){const prev=i<16?iv[i]:bytes[i-16];out[i]=dec[i]^prev;}
 const pad=out[out.length-1];
 if(pad<1||pad>16)return null;
 for(let i=out.length-pad;i<out.length;i++)if(out[i]!==pad)return null;
 return out.subarray(0,out.length-pad);
}
function imgFromBytes(bytes){
 if(!bytes||bytes.length<200)throw new Error("cover short bytes="+(bytes?bytes.length:0));
 const mime=mimeOfBytes(bytes);
 if(mime)return{mime:mime,b64:b64EncodeBytes(bytes)};
 if(bytes.length%16===0){
  const dec=aesCbcDecrypt(COVER_KEY,COVER_IV,bytes);
  const dm=dec&&mimeOfBytes(dec);
  if(dm){coverStat.dec++;return{mime:dm,b64:b64EncodeBytes(dec)};}
  throw new Error("cover decrypt fail len="+bytes.length);
 }
 return{mime:"image/jpeg",b64:b64EncodeBytes(bytes)};
}
function cachePut(url,img){if(!coverCache[url])coverKeys.push(url);coverCache[url]=img;
 while(coverKeys.length>300)delete coverCache[coverKeys.shift()];}
const COVER_HEADERS={"User-Agent":UA,"Referer":HOSTS[0]+"/","Accept":"image/jpeg,image/png,image/*,*/*;q=0.8","Accept-Encoding":"identity","Connection":"keep-alive"};
function picOf(u){u=String(u||"");if(!/^https?:\/\//.test(u))return u;
 if(proxyUrlFn){try{const r=proxyUrlFn({type:"img",url:u,cv:"1"});if(typeof r==="string"&&r)return r;}catch(e){}}
 let base="";try{if(typeof getProxy==="function")base=getProxy(true);}catch(e){}
 if(typeof base!=="string"||!base)base="http://127.0.0.1:9978/proxy?do=js";
 return base+"&type=img&cv=1&url="+encodeURIComponent(u);}
function prefetchCovers(items){try{let fired=0;
 for(let i=0;i<items.length&&fired<48;i++){
  const m=String(items[i].vod_pic||"").match(/[?&]url=([^&]+)/);if(!m)continue;
  let url;try{url=decodeURIComponent(m[1]);}catch(e){continue;}
  if(coverCache[url]||coverInflight[url])continue;
  coverInflight[url]=1;fired++;
  const done=function(content){delete coverInflight[url];if(!content)return;
   try{cachePut(url,imgFromBytes(bytesFromContent(content)));coverStat.ok++;}
   catch(e){coverStat.fail++;coverStat.last="预取 "+errText(e);}};
  try{
   if(isLegacy()){const g=globalThis.http;if(typeof g!=="function"){delete coverInflight[url];continue;}
    const p=g(url,{headers:COVER_HEADERS,buffer:2,timeout:8000});
    if(!p||typeof p.then!=="function"){delete coverInflight[url];continue;}
    p.then(function(res){done(typeof res==="string"?res:(res&&res.content!=null?res.content:(res&&res.body!=null?res.body:"")));},
     function(){delete coverInflight[url];});
   }else{http(url,{headers:COVER_HEADERS,buffer:2,timeout:8000}).then(done,function(){delete coverInflight[url];});}
  }catch(e){delete coverInflight[url];}
 }}catch(e){}}
const PLACEHOLDER_B64="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
function proxyResult(img){
 if(!img||!img.mime||!img.b64)img={mime:"image/png",b64:PLACEHOLDER_B64,placeholder:1};
 const headers=img.placeholder?{"Cache-Control":"no-store"}:{"Cache-Control":"public, max-age=604800, immutable"};
 if(isLegacy()||!proxyUrlFn)return[200,img.mime,img.b64,headers,1];
 return[200,img.mime,Array.prototype.slice.call(b64ToBytes(img.b64)),headers];
}
function coverProxy(params){try{
 let p=params;
 if(typeof p==="string"){const t=p.trim();
  if(t.charAt(0)==="{"){try{p=JSON.parse(t);}catch(e){p=null;}}
  if(!p||typeof p!=="object"){p={};t.split("&").forEach(function(pair){const i=pair.indexOf("=");if(i>0)p[pair.slice(0,i)]=pair.slice(i+1);});}}
 let url=p&&p.url!=null?p.url:"";if(Array.isArray(url))url=url.length?url[0]:"";url=String(url||"");
 for(let i=0;i<3&&url&&!/^https?:\/\//.test(url)&&url.indexOf("%")>=0;i++){try{url=decodeURIComponent(url);}catch(e){break;}}
 if(!/^https?:\/\//.test(url))return proxyResult(null);
 const hit=coverCache[url];if(hit)return proxyResult(hit);
 if(isLegacy()){
  let lastErr=null;
  const tries=[[url,COVER_HEADERS],[url.replace(/^https:/,"http:"),COVER_HEADERS]];
  for(let i=0;i<tries.length;i++){try{
   const res=req(tries[i][0],{headers:tries[i][1],buffer:2,timeout:5000});
   if(res&&typeof res==="object"&&res.code!=null&&Number(res.code)>=400)throw new Error("HTTP "+res.code);
   const content=typeof res==="string"?res:(res&&res.content!=null?String(res.content):(res&&res.body!=null?String(res.body):""));
   const img=imgFromBytes(bytesFromContent(content));
   cachePut(url,img);coverStat.ok++;return proxyResult(img);
  }catch(e){lastErr=e;}}
  coverStat.fail++;coverStat.last="代理 "+errText(lastErr);return proxyResult(null);
 }
 let pending;try{pending=http(url,{headers:COVER_HEADERS,buffer:2,timeout:8000});}
 catch(e){return Promise.resolve(proxyResult(null));}
 return Promise.resolve(pending).then(function(content){
  const img=imgFromBytes(bytesFromContent(content));cachePut(url,img);coverStat.ok++;return proxyResult(img);
 }).catch(function(e){coverStat.fail++;coverStat.last="代理 "+errText(e);return proxyResult(null);});
}catch(e){return proxyResult(null);}}
/* ---- 列表/详情/播放 ---- */
function toItem(row){
 if(!row)return null;
 const id=row.id||row.video_id;if(!id||!row.title)return null;
 const total=Number(row.episode_count||row.total_episodes||0);
 return{vod_id:String(id),vod_name:String(row.title).replace(/[$#]/g," ").trim(),
  vod_pic:picOf(row.cover||""),vod_remarks:total?(row.is_finished?"全"+total+"集":"更新至"+total+"集"):"",
  vod_year:"",vod_area:"",vod_actor:"",vod_director:"",vod_content:String(row.description||row.intro||"")};
}
function pageResult(rows,pg,pagination){
 const list=(rows||[]).map(toItem).filter(Boolean);
 prefetchCovers(list);
 const page=Math.max(1,parseInt(pg)||1);
 const pages=pagination&&Number(pagination.pages)||0;
 return{list:list,page:page,pagecount:pages?(page<pages?999:page):(list.length>=PAGE_SIZE?999:page),
  limit:PAGE_SIZE,total:(pagination&&Number(pagination.total))||list.length};
}
async function listByPath(path,pg,budgetMs){
 const data=await api(path,"GET",null,budgetMs||7000);
 return pageResult(data.items||[],pg,data.pagination);
}
const logic={
 async homeContent(filter){
  return{class:CLASSES,filters:FILTERS};
 },
 async homeVideoContent(){return{list:[]};}
 ,
 async categoryContent(tid,pg,filter,extend){
  const page=Math.max(1,parseInt(pg)||1),ex=parseExtend(extend);
  try{
   if(ex.tag)return await listByPath("/api/videos/tag/"+encodeURIComponent(ex.tag)+"?page="+page+"&size="+PAGE_SIZE,page);
   if(tid==="home"){
    if(ex.sec==="topics")return await this.categoryContent("topics",page,filter,{});
    if(ex.sec==="original")return await listByPath("/api/videos/sort/xiaolan?page="+page+"&size="+PAGE_SIZE,page);
    if(ex.sec)return await listByPath("/api/videos/sort/"+ex.sec+"?page="+page+"&size="+PAGE_SIZE,page);
    return await listByPath("/api/videos?sort=hot&page="+page+"&size="+PAGE_SIZE,page);
   }
   if(tid==="original")return await listByPath("/api/videos/sort/xiaolan?page="+page+"&size="+PAGE_SIZE,page);
   if(tid==="ai-duanju"||tid==="ai-manju")
    return await listByPath("/api/videos/category/"+tid+"?sort="+(ex.sort||"hot")+"&page="+page+"&size="+PAGE_SIZE,page);
   if(tid==="topics"){
    const data=await api("/api/topics?page="+page+"&size="+PAGE_SIZE,"GET",null,7000);
    const list=(data.items||[]).map(function(t){return{vod_id:"topic:"+t.slug,
     vod_name:String(t.title||"").replace(/[$#]/g," ").trim(),vod_pic:picOf(t.cover||""),
     vod_remarks:(t.video_count?t.video_count+"部":""),vod_content:String(t.intro||"")};}).filter(function(x){return x.vod_name;});
    prefetchCovers(list);
    const pages=data.pagination&&Number(data.pagination.pages)||0;
    return{list:list,page:page,pagecount:pages?(page<pages?999:page):page,limit:PAGE_SIZE,total:(data.pagination&&data.pagination.total)||list.length};
   }
   if(tid==="ranks"){
    if(page>1)return emptyPage(page);
    const data=await api("/api/ranks/"+(ex.board||"hot"),"GET",null,7000);
    const list=(data.items||[]).map(function(r){const it=toItem(r);if(it&&r.rank)it.vod_remarks="第"+r.rank+"名 "+it.vod_remarks;return it;}).filter(Boolean);
    prefetchCovers(list);
    return{list:list,page:1,pagecount:1,limit:PAGE_SIZE,total:list.length};
   }
   return diagPage(page,"分类",new Error("未知分类 "+tid));
  }catch(e){return diagPage(page,"分类",e);}
 },
 async searchContent(key,quick,pg){
  const page=Math.max(1,parseInt(pg)||1);
  try{
   const data=await api("/api/search?q="+encodeURIComponent(key)+"&page="+page+"&size="+PAGE_SIZE,"GET",null,quick?3500:5000);
   return pageResult(data.items||[],page,data.pagination);
  }catch(e){return quick?emptyPage(page):diagPage(page,"搜索",e);}
 },
 async detailContent(ids){
  const id=String((Array.isArray(ids)?ids[0]:ids)||"");
  if(id===DIAG)return{list:[{vod_id:DIAG,vod_name:"⚠ "+NAME+"诊断",vod_pic:"",
   vod_content:"[封面诊断 ok="+coverStat.ok+" fail="+coverStat.fail+" dec="+coverStat.dec+" last="+coverStat.last+"] "+(lastPlayErr||""),
   vod_play_from:NAME,vod_play_url:"诊断$diag"}]};
  try{
   if(id.indexOf("topic:")===0){
    const slug=id.slice(6);
    const data=await api("/api/topics/"+encodeURIComponent(slug)+"?page=1&size=100","GET",null,8000);
    const topic=data.topic||{};
    const vids=(data.videos&&data.videos.items)||data.videos||[];
    const eps=vids.map(function(v){return String(v.title||v.id).replace(/[$#]/g," ")+"$"+v.id+"|1";});
    return{list:[{vod_id:id,vod_name:String(topic.title||slug),vod_pic:picOf(topic.cover||""),
     vod_remarks:topic.video_count?topic.video_count+"部":"",vod_content:String(topic.intro||""),
     vod_play_from:NAME,vod_play_url:eps.join("#")}]};
   }
   const data=await api("/api/videos/"+encodeURIComponent(id),"GET",null,8000);
   const rows=Array.isArray(data.episodes)?data.episodes:[];
   let eps=rows.filter(function(r){return Number(r.ep_num)>=1;})
    .sort(function(a,b){return Number(a.ep_num)-Number(b.ep_num);})
    .map(function(r){return(String(r.title||("第"+r.ep_num+"集"))).replace(/[$#]/g," ")+"$"+id+"|"+r.ep_num;});
   if(!eps.length){const total=Number(data.episode_count||data.total_episodes||1);
    for(let i=1;i<=total;i++)eps.push("第"+i+"集$"+id+"|"+i);}
   const content=String(data.description||"")+(lastPlayErr?" [上次播放失败 "+lastPlayErr+"]":"")+
    " [封面诊断 ok="+coverStat.ok+" fail="+coverStat.fail+" dec="+coverStat.dec+"]";
   return{list:[{vod_id:id,vod_name:String(data.title||id),vod_pic:picOf(data.cover||""),
    vod_remarks:data.episode_count?(data.is_finished?"全"+data.episode_count+"集":"更新至"+data.episode_count+"集"):"",
    vod_actor:(data.actors||[]).map(function(a){return a.name||a;}).join("/"),
    vod_content:content,vod_play_from:NAME,vod_play_url:eps.join("#")}]};
  }catch(e){
   return{list:[{vod_id:id,vod_name:"⚠ "+NAME+"详情失败（截图发我）",vod_pic:"",
    vod_content:errText(e),vod_play_from:NAME,vod_play_url:"诊断$diag"}]};
  }
 },
 async playerContent(flag,id,vipFlags){
  const parts=String(id||"").split("|"),vid=parts[0],ep=Math.max(1,parseInt(parts[1])||1);
  try{
   const data=await api("/api/videos/"+encodeURIComponent(vid)+"/episodes/"+ep+"/playback","POST",{},9000);
   const streams=data.streams||{};
   const url=streams.main||streams.hevc||data.video_url||data.url||"";
   if(!url)throw new Error("未返回播放地址");
   lastPlayErr="";
   return{parse:0,url:url,header:{"User-Agent":UA,"Referer":goodHost+"/"}};
  }catch(e){
   lastPlayErr=errText(e);
   return{parse:0,url:"",msg:"播放失败: "+lastPlayErr};
  }
 },
 setProxyUrl(fn){proxyUrlFn=fn;},
 proxy(params){return coverProxy(params);}
};
export default dual(logic);
