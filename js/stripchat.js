// Stripchat zh.stripchat.com TVBox JS 源 v3 (tvbox18) 源名=网站名
// v3: 删男主播/跨性别/直链备用, 加 strips 类 (POST /api/front/models/get-strips
//   竖屏滑动直播流, 每批3个游标payload+watchedModels, 聚合8批=24/页, 链缓存)
// API: /api/front/models?primaryTag=girls|couples|men|trans&limit=60&offset=
//   filterGroupTags=[["tag"]] 筛选; /api/front/v4/models/search/group/username 搜索
// 播放: edge-hls master _auto.m3u8 解析 #EXT-X-MOUFLON psch/pkey,
//   variant 必须带 &psch=&pkey= 才是真直播 (不带是广告 VOD), 游客可播实测
// 规矩: 静态零请求home/homeVod / pagecount=999 / 诊断项 / identity AE /
//   旧壳串行 / search≤4.5s quick回空 / player≤9.5s / proxy恒200同步 / 无atob
import {dual, http, httpFull, isLegacy} from "../lib/dual.js";
const HOSTS=["https://zh.stripchat.com","https://stripchat.com","https://zh.stripol.com"];
const UA="Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";
let goodHost=HOSTS[0], lastDiag="";
const CLASSES=[["女主播","girls"],["情侣","couples"],["strips","strips"]];
const TAGS=[["全部",""],["中国","tagLanguageChinese"],["亚洲","ethnicityAsian"],["日本","tagLanguageJapanese"],["韩国","tagLanguageKorean"],["越南","tagLanguageVietnamese"],["泰国","tagLanguageThai"],["白人","ethnicityWhite"],["拉丁","ethnicityLatino"],["黑人","ethnicityEbony"],["印度","ethnicityIndian"],["新主播","autoTagNew"],["青年","ageYoung"],["VR","autoTagVr"],["互动玩具","autoTagInteractiveToy"],["Cosplay","doCosplay"]];
const SORTS=[["人气","viewersRating"],["推荐","stripRanking"]];
function headers(){return {"User-Agent":UA,"Accept":"application/json","Accept-Language":"zh-CN,zh;q=0.9","Accept-Encoding":"identity","Referer":goodHost+"/"};}
// 备用域名自动测速: zh/stripchat/stripol 新壳并行竞速硬截止取最快胜出并
// 记住 goodHost; 旧壳串行短超时。make(host,ms) 返回解析后的 JSON。
async function raceHosts(make,timeout){
  const budget=timeout||5000, deadline=Date.now()+budget;
  const hosts=[goodHost].concat(HOSTS.filter(h=>h!==goodHost));
  const attempt=async(h,ms)=>{
    try{ return {host:h,json:await make(h,ms)}; }
    catch(e){ lastDiag=h+" "+String(e&&e.message||e).slice(0,80); throw e; }
  };
  if(!isLegacy()){
    const attempts=hosts.slice(0,3).map(h=>attempt(h,budget));
    const winner=await new Promise(resolve=>{
      let settled=0,lastErr=null,done=false;
      const timer=setTimeout(()=>{if(!done){done=true;resolve({err:lastErr||new Error("竞速超时")});}},budget);
      attempts.forEach(p=>{p.then(r=>{if(!done){done=true;clearTimeout(timer);resolve(r);}},
        e=>{lastErr=e;settled++;if(settled>=attempts.length&&!done){done=true;clearTimeout(timer);resolve({err:lastErr});}});});
    });
    if(winner&&winner.json){goodHost=winner.host;return winner.json;}
    throw (winner&&winner.err)||new Error("api fail");
  }
  let err=null;
  for(let i=0;i<hosts.length;i++){
    const remain=deadline-Date.now(); if(remain<700)break;
    try{ const r=await attempt(hosts[i],Math.max(700,i===0?remain:Math.min(remain,3500)));
      goodHost=r.host; return r.json;
    }catch(e){ err=e; }
  } throw err||new Error("api fail");
}
async function api(path,timeout){
  return raceHosts(async(h,ms)=>{
    const t=await http(h+path,{headers:Object.assign(headers(),{"Referer":h+"/"}),timeout:ms});
    return JSON.parse(t);
  },timeout);
}
async function apiPost(path,body,timeout){
  // strips payload 为无状态游标, 同体竞速取胜出批的 payload 继续
  return raceHosts(async(h,ms)=>{
    const t=await http(h+path,{method:"post",body:JSON.stringify(body),
      headers:Object.assign(headers(),{"Content-Type":"application/json","Origin":h,"Referer":h+"/strips"}),timeout:ms});
    return JSON.parse(t);
  },timeout);
}
// strips 游标链缓存: {page, payload, watched[], pages:{pg:list}}
let stripsChain=null;
async function stripsPage(pg){
  if(pg===1||!stripsChain||pg<stripsChain.page) stripsChain={page:0,payload:null,watched:[],pages:{}};
  if(stripsChain.pages[pg])return stripsChain.pages[pg];
  while(stripsChain.page<pg){
    const list=[],seen={};
    for(let b=0;b<8;b++){
      const j=await apiPost("/api/front/models/get-strips",
        {filterGroupTags:[],primaryTag:"girls",payload:stripsChain.payload,
         watchedModels:stripsChain.watched,removeShows:true},5000);
      stripsChain.payload=j.payload||stripsChain.payload;
      for(const m of (j.models||[])){
        stripsChain.watched.push({id:m.id,viewTime:0,favorited:false});
        if(!seen[m.id]){seen[m.id]=1;list.push(toVod(m));}
      }
      if(!(j.models||[]).length)break;
    }
    stripsChain.page++;
    stripsChain.pages[stripsChain.page]=list;
    if(!list.length)break;
  }
  return stripsChain.pages[pg]||[];
}
function pic(m){ return m.snapshotTimestamp&&m.id?("https://img.doppiocdn.net/thumbs/"+m.snapshotTimestamp+"/"+m.id):(m.previewUrlThumbSmall||m.avatarUrl||""); }
function toVod(m){
  const show=m.groupShowType?("收费表演"):"免费直播";
  return {vod_id:String(m.username)+"|"+String(m.id),vod_name:String(m.username),
    vod_pic:pic(m),vod_remarks:(m.viewersCount||0)+"人在看 | "+show+(m.isHd?" | HD":"")};
}
function diag(msg){return {list:[{vod_id:"diag|0",vod_name:"⚠ Stripchat "+msg,vod_pic:"",vod_remarks:lastDiag}],page:1,pagecount:1,limit:1,total:1};}

// --- Mouflon v2: 分片 URI token 是加密的, ExoPlayer 只看到占位 media.mp4
// 必须经本地 proxy 拉 standard 播放列表, token 反转+b64+SHA256(pdkey) XOR
// 解码后改写成真分片地址再下发 (真机 v1 直给 variant 播不了根因) ---
const KEY_MAP={"Zokee2OhPh9kugh4":"Quean4cai9boJa5a","Zeechoej4aleeshi":"ubahjae7goPoodi6","Ook7quaiNgiyuhai":"EQueeGh2kaewa3ch","Fq6m2TO2ZeBkRPm9":"xb6di1NF9EFXHUwb","GrRncsoByZmsiT6L":"NigHYyOD9l4rvAEb","1Dzcc6OjP73LKbtI":"Y64UVwX5RrIWnOLp","N2oLovTIXb0o28Uj":"ABE7Sj8jh3oPM2ae","NTK9aqcLmNFMWrpQ":"tOcYOap4Ty1l9Jzb","7uUnbD0jMCB9GH32":"lzCQ6QBTnLpB0zMF","Ohi7eTRBpkAuML0l":"kExe29N2sLFrHGqu","OLzu7QlySkG2fVRn":"CsovScFH9VirSJ4Z"};
const PKEY="Fq6m2TO2ZeBkRPm9";
let proxyUrlFn=null; const variantCache={};
function sha256(ascii){
  const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  let H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const bytes=[]; for(let i=0;i<ascii.length;i++)bytes.push(ascii.charCodeAt(i)&255);
  const bitLen=bytes.length*8; bytes.push(0x80);
  while(bytes.length%64!==56)bytes.push(0);
  for(let i=7;i>=0;i--)bytes.push(Math.floor(bitLen/Math.pow(2,i*8))&255);
  const rr=(x,n)=>(x>>>n)|(x<<(32-n));
  for(let b=0;b<bytes.length;b+=64){
    const w=new Array(64);
    for(let i=0;i<16;i++)w[i]=(bytes[b+i*4]<<24)|(bytes[b+i*4+1]<<16)|(bytes[b+i*4+2]<<8)|bytes[b+i*4+3];
    for(let i=16;i<64;i++){const s0=rr(w[i-15],7)^rr(w[i-15],18)^(w[i-15]>>>3),s1=rr(w[i-2],17)^rr(w[i-2],19)^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)|0;}
    let[a,bb,c,d,e,f,g,h]=H;
    for(let i=0;i<64;i++){
      const S1=rr(e,6)^rr(e,11)^rr(e,25),ch=(e&f)^(~e&g),t1=(h+S1+ch+K[i]+w[i])|0;
      const S0=rr(a,2)^rr(a,13)^rr(a,22),mj=(a&bb)^(a&c)^(bb&c),t2=(S0+mj)|0;
      h=g;g=f;f=e;e=(d+t1)|0;d=c;c=bb;bb=a;a=(t1+t2)|0;
    }
    H=[(H[0]+a)|0,(H[1]+bb)|0,(H[2]+c)|0,(H[3]+d)|0,(H[4]+e)|0,(H[5]+f)|0,(H[6]+g)|0,(H[7]+h)|0];
  }
  const out=[]; for(const x of H)for(let i=3;i>=0;i--)out.push((x>>>(i*8))&255);
  return out;
}
const B64C="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64Decode(str){
  const out=[]; let buf=0,bits=0;
  for(const ch of str){ if(ch==="=")break; const v=B64C.indexOf(ch); if(v<0)continue;
    buf=(buf<<6)|v; bits+=6; if(bits>=8){bits-=8;out.push((buf>>bits)&255);} }
  return out;
}
function b64EncodeText(str){
  let out=""; for(let i=0;i<str.length;i+=3){
    const a=str.charCodeAt(i),b=i+1<str.length?str.charCodeAt(i+1):0,c=i+2<str.length?str.charCodeAt(i+2):0;
    out+=B64C[a>>2]+B64C[((a&3)<<4)|(b>>4)]+(i+1<str.length?B64C[((b&15)<<2)|(c>>6)]:"=")+(i+2<str.length?B64C[c&63]:"=");
  } return out;
}
const keyHashCache={};
function mouflonDecode(token,key){
  if(!keyHashCache[key])keyHashCache[key]=sha256(key);
  const kh=keyHashCache[key];
  const rev=token.split("").reverse().join("");
  const data=b64Decode(rev); let out="";
  for(let i=0;i<data.length;i++)out+=String.fromCharCode(data[i]^kh[i%32]);
  return out;
}
function rewritePlaylist(txt){
  const m=String(txt).match(/#EXT-X-MOUFLON:PSCH:v2:(\S+)/);
  const key=(m&&KEY_MAP[m[1]])||KEY_MAP[PKEY];
  const lines=String(txt).split("\n"),out=[];
  for(let i=0;i<lines.length;i++){
    const line=lines[i].trim();
    if(line.indexOf("#EXT-X-MOUFLON:URI:")===0){
      const uri=line.slice(19);
      const mm=uri.match(/_([A-Za-z0-9+\/=]{10,})/);
      out.push(mm?uri.replace(mm[1],mouflonDecode(mm[1],key)):uri);
      if(i+1<lines.length&&lines[i+1].trim().indexOf("#")!==0)i++; // 跳占位 media.mp4
      continue;
    }
    if(line.indexOf("#EXT-X-MOUFLON")===0)continue;
    if(line)out.push(line);
  }
  return out.join("\n")+"\n";
}
function masterUrls(mid){return ["https://edge-hls.doppiocdn.media/hls/"+mid+"/master/"+mid+"_auto.m3u8?playlistType=lowLatency",
  "https://edge-hls.sacfedge.com/hls/"+mid+"/master/"+mid+"_auto.m3u8?playlistType=lowLatency"];}
function parseVariants(t){
  const lines=String(t).split("\n"),vars=[];
  for(let i=0;i<lines.length;i++)if(lines[i].indexOf("#EXT-X-STREAM-INF")===0){
    const nm=(lines[i].match(/NAME="([^"]+)"/)||[])[1]||"auto";
    const u=(lines[i+1]||"").trim();
    if(u.indexOf("http")===0)vars.push({name:nm,url:u.replace("playlistType=lowLatency","playlistType=standard")+"&psch=v2&pkey="+PKEY});
  } return vars;
}
async function fetchVariants(mid){
  const hit=variantCache[mid];
  if(hit&&Date.now()-hit.t<60000)return hit.vars;
  for(const mu of masterUrls(mid)){
    try{ const vars=parseVariants(await http(mu,{headers:{"User-Agent":UA,"Accept-Encoding":"identity"},timeout:4000}));
      if(vars.length){variantCache[mid]={t:Date.now(),vars};return vars;}
    }catch(e){lastDiag=String(e&&e.message||e).slice(0,80);}
  } return [];
}
function proxyBase(params){
  if(proxyUrlFn){try{const r=proxyUrlFn(params);if(typeof r==="string"&&r)return r;}catch(e){}}
  let base=""; try{if(typeof getProxy==="function")base=getProxy(true);}catch(e){}
  if(typeof base!=="string"||!base)base="http://127.0.0.1:9978/proxy?do=js";
  return base+"&type="+params.type+"&mid="+params.mid+"&q="+encodeURIComponent(params.q||"");
}
function proxyParams(params){
  try{
    let p=params;
    if(typeof p==="string"){const s=p.trim();
      if(s.charAt(0)==="{"){try{p=JSON.parse(s);}catch(e){p=null;}}
      if(!p||typeof p!=="object"){p={};s.split("&").forEach(pair=>{const i=pair.indexOf("=");if(i>0)p[pair.slice(0,i)]=pair.slice(i+1);});}
    }
    const get=k=>{let v=p&&p[k]!=null?p[k]:"";if(Array.isArray(v))v=v[0]||"";v=String(v);
      try{return decodeURIComponent(v);}catch(e){return v;}};
    return {type:get("type"),mid:get("mid").replace(/[^0-9]/g,""),q:get("q")};
  }catch(e){return {type:"",mid:"",q:""};}
}
function playlistResult(txt){
  const headers={"Cache-Control":"no-store"};
  if(isLegacy()||!proxyUrlFn)return [200,"application/vnd.apple.mpegurl",b64EncodeText(txt),headers,1];
  const bytes=[];for(let i=0;i<txt.length;i++)bytes.push(txt.charCodeAt(i)&255);
  return [200,"application/vnd.apple.mpegurl",bytes,headers];
}
const PLACEHOLDER=[200,"image/png","iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",{"Cache-Control":"no-store"},1];

const logic={
  setProxyUrl(fn){proxyUrlFn=fn;},
  async homeContent(){
    const filters={};
    for(const c of CLASSES){ if(c[1]==="strips")continue; filters[c[1]]=[
      {key:"tag",name:"标签",value:TAGS.map(t=>({n:t[0],v:t[1]}))},
      {key:"sort",name:"排序",value:SORTS.map(s=>({n:s[0],v:s[1]}))}]; }
    return {class:CLASSES.map(c=>({type_id:c[1],type_name:c[0]})),filters};
  },
  async homeVideoContent(){ return {list:[]}; },
  async categoryContent(tid,pg,filter,extend){
    pg=parseInt(pg)||1; extend=extend||{};
    if(tid==="strips"){
      try{ const list=await stripsPage(pg);
        if(!list.length)return diag("strips 无数据");
        return {list,page:pg,pagecount:999,limit:24,total:99999};
      }catch(e){ return diag("strips 请求失败"); }
    }
    const limit=60, offset=limit*(pg-1);
    let path="/api/front/models?improveTs=false&removeShows=false&limit="+limit+"&offset="+offset+
      "&primaryTag="+encodeURIComponent(tid)+"&sortBy="+encodeURIComponent(extend.sort||"viewersRating")+
      "&rcmGrp=A&rbCnGr=true&prxCnGr=false&nic=false";
    if(extend.tag) path+="&filterGroupTags="+encodeURIComponent(JSON.stringify([[extend.tag]]));
    try{ const j=await api(path,6000); const list=(j.models||[]).map(toVod);
      if(!list.length) return diag("分类无数据");
      return {list,page:pg,pagecount:999,limit,total:99999};
    }catch(e){ return diag("分类请求失败"); }
  },
  async detailContent(ids){
    const id=String((ids&&ids[0])||""); const parts=id.split("|");
    const username=parts[0], mid=parts[1]||"";
    let eps="直播$"+mid+"|";
    try{ const vars=await fetchVariants(mid);
      if(vars.length)eps=vars.map(v=>v.name+"$"+mid+"|"+v.name).join("#");
    }catch(e){}
    return {list:[{vod_id:id,vod_name:username,vod_pic:"",vod_remarks:"直播中",
      vod_content:"Stripchat 直播: "+username+(lastDiag?" ["+lastDiag+"]":""),
      vod_play_from:"Stripchat",
      vod_play_url:eps}]};
  },
  async searchContent(wd,quick,pg){
    try{ const j=await api("/api/front/v4/models/search/group/username?query="+encodeURIComponent(wd)+"&limit=60&primaryTag=girls",4500);
      const list=(j.models||[]).map(toVod);
      return {list,page:1,pagecount:1,limit:60,total:list.length};
    }catch(e){ return quick?{list:[]}:diag("搜索失败"); }
  },
  async playerContent(flag,id){
    const parts=String(id||"").split("|");
    const mid=(parts[0]||"").replace(/[^0-9]/g,""), q=parts[1]||"";
    if(!mid)return {parse:0,url:"",msg:"主播已下线或 id 无效"};
    // 预热 variant 缓存, proxy 每次刷新只拉 variant 一条
    const vars=await fetchVariants(mid);
    if(!vars.length)return {parse:0,url:"",msg:"直播地址获取失败,主播可能已下线"};
    const v=vars.filter(x=>x.name===q)[0]||vars[0];
    return {parse:0,url:proxyBase({type:"m3u8",mid:mid,q:v.name}),header:{"User-Agent":UA}};
  },
  proxy(params){
    try{
      const p=proxyParams(params);
      if(p.type!=="m3u8"||!p.mid)return PLACEHOLDER;
      const pick=vars=>{const v=vars.filter(x=>x.name===p.q)[0]||vars[0];return v?v.url:"";};
      if(isLegacy()){
        // 旧壳 req 同步拉 variant 并改写, proxy 必须同步返回
        let url=""; const hit=variantCache[p.mid];
        if(hit&&Date.now()-hit.t<120000)url=pick(hit.vars);
        const syncGet=u=>{const res=req(u,{headers:{"User-Agent":UA,"Accept-Encoding":"identity"},timeout:5000});
          if(res&&typeof res==="object"&&res.code!=null&&Number(res.code)>=400)throw new Error("HTTP "+res.code);
          return typeof res==="string"?res:String((res&&(res.content!=null?res.content:res.body))||"");};
        if(!url){ for(const mu of masterUrls(p.mid)){ try{
            const vars=parseVariants(syncGet(mu));
            if(vars.length){variantCache[p.mid]={t:Date.now(),vars};url=pick(vars);break;}
          }catch(e){} } }
        if(!url)return PLACEHOLDER;
        return playlistResult(rewritePlaylist(syncGet(url)));
      }
      return fetchVariants(p.mid).then(vars=>{
        const url=pick(vars); if(!url)return PLACEHOLDER;
        return http(url,{headers:{"User-Agent":UA,"Accept-Encoding":"identity"},timeout:5000})
          .then(txt=>playlistResult(rewritePlaylist(txt)));
      }).catch(()=>PLACEHOLDER);
    }catch(e){ return PLACEHOLDER; }
  }
};
export default dual(logic);
