// Stripchat zh.stripchat.com TVBox JS 源 v1 (tvbox18) 源名=网站名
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
const CLASSES=[["女主播","girls"],["情侣","couples"],["男主播","men"],["跨性别","trans"]];
const TAGS=[["全部",""],["中国","tagLanguageChinese"],["亚洲","ethnicityAsian"],["日本","tagLanguageJapanese"],["韩国","tagLanguageKorean"],["越南","tagLanguageVietnamese"],["泰国","tagLanguageThai"],["白人","ethnicityWhite"],["拉丁","ethnicityLatino"],["黑人","ethnicityEbony"],["印度","ethnicityIndian"],["新主播","autoTagNew"],["青年","ageYoung"],["VR","autoTagVr"],["互动玩具","autoTagInteractiveToy"],["Cosplay","doCosplay"]];
const SORTS=[["人气","viewersRating"],["推荐","stripRanking"]];
function headers(){return {"User-Agent":UA,"Accept":"application/json","Accept-Language":"zh-CN,zh;q=0.9","Accept-Encoding":"identity","Referer":goodHost+"/"};}
async function api(path,timeout){
  let err=null; const hosts=[goodHost].concat(HOSTS.filter(h=>h!==goodHost));
  for(const h of hosts){
    try{ const t=await http(h+path,{headers:headers(),timeout:timeout||5000});
      const j=JSON.parse(t); goodHost=h; return j;
    }catch(e){ err=e; lastDiag=h+" "+String(e&&e.message||e).slice(0,80); }
  } throw err||new Error("api fail");
}
function pic(m){ return m.snapshotTimestamp&&m.id?("https://img.doppiocdn.net/thumbs/"+m.snapshotTimestamp+"/"+m.id):(m.previewUrlThumbSmall||m.avatarUrl||""); }
function toVod(m){
  const show=m.groupShowType?("收费表演"):"免费直播";
  return {vod_id:String(m.username)+"|"+String(m.id),vod_name:String(m.username),
    vod_pic:pic(m),vod_remarks:(m.viewersCount||0)+"人在看 | "+show+(m.isHd?" | HD":"")};
}
function diag(msg){return {list:[{vod_id:"diag|0",vod_name:"⚠ Stripchat "+msg,vod_pic:"",vod_remarks:lastDiag}],page:1,pagecount:1,limit:1,total:1};}
const logic={
  async homeContent(){
    const filters={};
    for(const c of CLASSES) filters[c[1]]=[
      {key:"tag",name:"标签",value:TAGS.map(t=>({n:t[0],v:t[1]}))},
      {key:"sort",name:"排序",value:SORTS.map(s=>({n:s[0],v:s[1]}))}];
    return {class:CLASSES.map(c=>({type_id:c[1],type_name:c[0]})),filters};
  },
  async homeVideoContent(){ return {list:[]}; },
  async categoryContent(tid,pg,filter,extend){
    pg=parseInt(pg)||1; extend=extend||{};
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
    return {list:[{vod_id:id,vod_name:username,vod_pic:"",vod_remarks:"直播中",
      vod_content:"Stripchat 直播: "+username+(lastDiag?" ["+lastDiag+"]":""),
      vod_play_from:"Stripchat",vod_play_url:"直播$"+mid}]};
  },
  async searchContent(wd,quick,pg){
    try{ const j=await api("/api/front/v4/models/search/group/username?query="+encodeURIComponent(wd)+"&limit=60&primaryTag=girls",4500);
      const list=(j.models||[]).map(toVod);
      return {list,page:1,pagecount:1,limit:60,total:list.length};
    }catch(e){ return quick?{list:[]}:diag("搜索失败"); }
  },
  async playerContent(flag,id){
    const mid=String(id||"").replace(/[^0-9]/g,"");
    if(!mid) return {parse:0,url:"",msg:"主播已下线或 id 无效"};
    const masters=["https://edge-hls.doppiocdn.media/hls/"+mid+"/master/"+mid+"_auto.m3u8?playlistType=lowLatency",
      "https://edge-hls.sacfedge.com/hls/"+mid+"/master/"+mid+"_auto.m3u8?playlistType=lowLatency"];
    for(const mu of masters){
      try{ const t=await http(mu,{headers:{"User-Agent":UA,"Accept-Encoding":"identity"},timeout:4000});
        let psch="",pkey=""; const urls=[]; const lines=String(t).split("\n");
        for(let i=0;i<lines.length;i++){
          const mm=lines[i].match(/#EXT-X-MOUFLON:PSCH:([^:]+):(\S+)/);
          if(mm&&!pkey){psch=mm[1];pkey=mm[2];}
          if(lines[i].indexOf("#EXT-X-STREAM-INF")===0){
            const nm=(lines[i].match(/NAME="([^"]+)"/)||[])[1]||"auto";
            const u=(lines[i+1]||"").trim();
            if(u.indexOf("http")===0) urls.push(nm,u+(u.indexOf("?")>=0?"&":"?")+"psch="+psch+"&pkey="+pkey);
          }
        }
        if(urls.length) return {parse:0,url:urls,header:{"User-Agent":UA}};
      }catch(e){ lastDiag=String(e&&e.message||e).slice(0,80); }
    }
    return {parse:0,url:"",msg:"直播地址获取失败,主播可能已下线"};
  },
  proxy(){ return [200,"image/png","iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",{"Cache-Control":"no-store"},1]; }
};
export default dual(logic);
