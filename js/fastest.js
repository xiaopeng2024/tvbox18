
// 自动最快: 分批竞速全部数据源的分类加载, 首个返回真实列表的源胜出并接管
// 分类/搜索/详情/播放/封面代理; 胜出者记10分钟, 失败自动换下一批/下一源。
// 壳配置没有自动选源字段, 这是源内实现; 显示顺序与各源原文件不变。
import {dual, isLegacy} from "../lib/dual.js";
import C0 from "./huangguo.js";
import C1 from "./xiaobing.js";
import C2 from "./stripchat.js";
const SRC=[{key:"huangguo",name:"黄果短剧",Cls:C0},{key:"xiaobing",name:"大肥鱼短剧",Cls:C1},{key:"stripchat",name:"ST站在线直播-翻墙",Cls:C2}];
const BATCH=5, DEADLINE=3000, TTL=600000;
let winner=null, winnerAt=0, raceList=null, raceTid="", lastErr="";
const apps={};
function app(s){ if(!apps[s.key]){ try{apps[s.key]=new s.Cls();}catch(e){apps[s.key]=null;} } return apps[s.key]; }
function validList(r){
  if(!r||!Array.isArray(r.list)||!r.list.length) return false;
  const v=r.list[0]||{};
  if(/⚠|请求失败|加载失败/.test(String(v.vod_name||""))) return false;
  if(/diag/.test(String(v.vod_id||""))) return false;
  return true;
}
async function trySource(s){
  const a=app(s); if(!a) throw new Error("init fail");
  const home=await a.homeContent(true);
  const cls=(home&&home.class)||[];
  if(!cls.length) throw new Error("no class");
  const tid=String(cls[0].type_id);
  const r=await a.categoryContent(tid,"1",false,{});
  if(!validList(r)) throw new Error("empty/diag list");
  return {s:s,tid:tid,list:r};
}
function withDeadline(p,ms){
  return new Promise(function(res,rej){
    let done=false;
    const t=setTimeout(function(){ if(!done){done=true;rej(new Error("deadline"));} },ms);
    p.then(function(v){ if(!done){done=true;clearTimeout(t);res(v);} },
           function(e){ if(!done){done=true;clearTimeout(t);rej(e);} });
  });
}
async function race(exclude){
  const pool=SRC.filter(function(s){return !exclude||exclude.indexOf(s.key)<0;});
  const errs=[];
  for(let i=0;i<pool.length;i+=BATCH){
    const batch=pool.slice(i,i+BATCH);
    if(isLegacy()){
      for(const s of batch){
        const t0=Date.now();
        try{ const r=await trySource(s); r.ms=Date.now()-t0; return r; }
        catch(e){ errs.push(s.key+":"+(e&&e.message||e)); }
      }
    }else{
      const ps=batch.map(function(s){
        const t0=Date.now();
        return withDeadline(trySource(s),DEADLINE).then(function(r){r.ms=Date.now()-t0;return r;});
      });
      try{
        const r=await new Promise(function(res,rej){
          let left=ps.length; const errs2=[];
          ps.forEach(function(p,j){ p.then(res,function(e){errs2[j]=e; if(--left===0){const er=new Error("all fail");er.errors=errs2;rej(er);}}); });
        });
        return r;
      }catch(e){
        const rs=(e&&e.errors)||[];
        batch.forEach(function(s,j){errs.push(s.key+":"+((rs[j]&&rs[j].message)||"fail"));});
      }
    }
  }
  throw new Error("全部数据源加载失败 "+errs.join(" | ").slice(0,300));
}
async function ensureWinner(force){
  if(!force&&winner&&Date.now()-winnerAt<TTL) return winner;
  const r=await race(null);
  winner=r.s; winnerAt=Date.now(); raceList=r.list; raceTid=r.tid;
  return winner;
}
function byKey(k){ return SRC.filter(function(s){return s.key===k;})[0]||winner; }
function pfxId(k,id){ return k+"@@"+id; }
function splitId(id){
  const s=String(id==null?"":id), i=s.indexOf("@@");
  if(i<0) return {key:winner?winner.key:"",id:s};
  return {key:s.slice(0,i),id:s.slice(i+2)};
}
function mapList(k,r){
  if(!r||!Array.isArray(r.list)) return r;
  const out=Object.assign({},r);
  out.list=r.list.map(function(v){
    const o=Object.assign({},v);
    if(o.vod_id!=null) o.vod_id=pfxId(k,o.vod_id);
    return o;
  });
  return out;
}
function mapDetail(k,r){
  if(!r||!Array.isArray(r.list)) return r;
  const out=Object.assign({},r);
  out.list=r.list.map(function(v){
    const o=Object.assign({},v);
    if(o.vod_id!=null) o.vod_id=pfxId(k,o.vod_id);
    if(o.vod_play_url){
      o.vod_play_url=String(o.vod_play_url).split("$$$").map(function(line){
        return line.split("#").map(function(ep){
          const i=ep.indexOf("$");
          if(i<0) return ep;
          return ep.slice(0,i+1)+pfxId(k,ep.slice(i+1));
        }).join("#");
      }).join("$$$");
    }
    return o;
  });
  return out;
}
function b64(bytes){
  const T="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out="";
  for(let i=0;i<bytes.length;i+=3){
    const a=bytes[i],b=i+1<bytes.length?bytes[i+1]:0,c=i+2<bytes.length?bytes[i+2]:0;
    out+=T[a>>2]+T[((a&3)<<4)|(b>>4)]+(i+1<bytes.length?T[((b&15)<<2)|(c>>6)]:"=")+(i+2<bytes.length?T[c&63]:"=");
  }
  return out;
}
const logic={
  setProxyUrl(fn){ logic._proxyUrl=fn; },
  init(ext){ SRC.forEach(function(s){const a=app(s); if(a&&a.init){try{a.init(ext);}catch(e){}}}); },
  async homeContent(filter){
    try{
      const w=await ensureWinner(false);
      const home=await app(w).homeContent(filter);
      const cls=((home&&home.class)||[]).map(function(c){
        return Object.assign({},c,{type_id:w.key+"::"+c.type_id,
          type_name:c.type_name});
      });
      const filters={};
      const srcF=(home&&home.filters)||{};
      Object.keys(srcF).forEach(function(k){ filters[w.key+"::"+k]=srcF[k]; });
      return {class:cls,filters:filters};
    }catch(e){
      lastErr=String(e&&e.message||e);
      return {class:[{type_id:"__diag",type_name:"⚠ 自动最快失败"}],filters:{}};
    }
  },
  async homeVideoContent(){
    if(winner&&raceList) return mapList(winner.key,raceList);
    return {list:[]};
  },
  async categoryContent(tid,pg,filter,extend){
    const t=String(tid||"");
    if(t==="__diag") return {list:[{vod_id:"diag",vod_name:"⚠ "+lastErr.slice(0,120),vod_pic:"",vod_remarks:"截图发我"}],page:1,pagecount:1,limit:30,total:1};
    const i=t.indexOf("::");
    let key=i<0?(winner?winner.key:""):t.slice(0,i);
    let realTid=i<0?t:t.slice(i+2);
    let s=byKey(key);
    if(winner&&s.key===winner.key&&realTid===raceTid&&String(pg)==="1"&&raceList&&validList(raceList))
      return mapList(s.key,raceList);
    try{
      const r=await app(s).categoryContent(realTid,pg,filter,extend);
      if(validList(r)||String(pg)!=="1") return mapList(s.key,r);
      throw new Error("empty");
    }catch(e){
      // 当前源挂了: 重新竞速其它源, 用胜出者第一类
      const r2=await race([s.key]);
      winner=r2.s; winnerAt=Date.now(); raceList=r2.list; raceTid=r2.tid;
      return mapList(winner.key,r2.list);
    }
  },
  async detailContent(ids){
    const arr=(Array.isArray(ids)?ids:[ids]).map(splitId);
    const s=byKey(arr[0].key);
    const r=await app(s).detailContent(arr.map(function(x){return x.id;}));
    return mapDetail(s.key,r);
  },
  async searchContent(wd,quick,pg){
    const w=await ensureWinner(false);
    const r=await app(w).searchContent(wd,quick,pg||"1");
    return mapList(w.key,r);
  },
  async playerContent(flag,id,vipFlags){
    const p=splitId(id);
    const s=byKey(p.key);
    return await app(s).playerContent(flag,p.id,vipFlags);
  },
  proxy(params){
    const s=winner||SRC[0];
    const a=app(s);
    let r=a&&a.proxy?a.proxy(params):null;
    if(r&&typeof r.then==="function"){
      return r.then(function(v){
        if(Array.isArray(v)&&v[2]&&typeof v[2]!=="string"&&v[2].length)
          return [200,v[1],b64(v[2]),v[3]||{"Cache-Control":"public, max-age=86400"},1];
        return v;
      });
    }
    if(Array.isArray(r)&&r[2]&&typeof r[2]!=="string"&&r[2].length)
      return [200,r[1],b64(r[2]),r[3]||{"Cache-Control":"public, max-age=86400"},1];
    return r;
  }
};
export default dual(logic);
