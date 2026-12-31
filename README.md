# tvbox18

TVBox/CatVod 配置（18 源专用仓库）。配置地址用 jsDelivr commit 锁定版，见最新提交。

## 源（4 个，2026-12-31 更新）

0. ⚡自动最快 — 分批竞速下面3源分类加载、首个返回真实列表者接管分类/搜索/详情/播放，记10分钟、失败自动换源。

1. 黄果短剧（dwe1.ynnaguvm.cc，备用 91e8b.ynnaguvm.cc/huangguoai.com/huangguo88.pages.dev 自动测速）— 首页/黄果原创/AI短剧/AI漫剧/专题/排行榜，热门标签筛选；视频/封面解析参考 huangguoai 模块（playback 接口直链、封面 AES-CBC 本地代理解密）。
2. ST站在线直播-翻墙（Stripchat，zh.stripchat.com，备用 stripchat.com/zh.stripol.com）— 直播源：女主播/情侣/strips 三大类（strips 为竖屏滑动直播流，游标聚合 24/页），标签（中国/亚洲/日本/韩国等）+排序筛选嵌套；游客可播。播放经本地 proxy 改写 Mouflon 播放列表（standard 非低延迟、分片 token 解码成真地址）后下发，多清晰度选集。
3. 大肥鱼短剧（xiaobingduanju.com，备用 dafeiyu18.com）— 首页十小类/搜索页/排行榜/聚合页/刷剧；封面 AES 解密；双线游客可播。

新源默认放第一位；源名取网站自身名字；播放 10 秒预算快速失败。

2026-12-30 全仓审计：备用域名自动测速选最快（新壳并行竞速记胜出、旧壳串行）；大肥鱼短剧改单线站名、preview 内部兜底。

## 成人直播18+（2026-12-30 新增，扩充）

`live18.txt` 54 频道 / 79 线路（成人直播18+ 46 频道 + 成人高清HEVC 8），来源 GitHub playem69/iptv + YueZhiFengMing/iptv_33333 + chicanoandres702/Adult-m3u（MyCamTV/RedTraffic）+ dondon1975/XXXM3U，逐条验活（playlist #EXTM3U + 分片 200/206）只留能播的；22 个频道加 RedTraffic 备用线、Gay 加 iptvxxx 备用线、新增 MyCamTV 9 频道。Playboy/Venus/FashionTV/Sex Privé/Filmon 及 playem69 token 线实测 403/404/超时未加；带账号的 Xtream 线未加。iptv-org NSFW 索引现已下线/清空未用。config `lives` 在 sites 后（饭太硬格式 type:0/playerType:2），主线 gh-proxy、备用 fastly。海外源，国内大概率需翻墙；HEVC 组需设备支持硬解。

2026-12-30 全网扩充：新增 Blue Hustler/O-la-la/Playboy TV（Rostelecom HLS）/Miami TV Jenny Live/Rouge TV + HEVC 组 Leo HD/Reality Kings，Asian/Gay 加 cdn.adultiptv.net 备用线；来源 happygithub007/new Adult.m3u、iptvjs/iptv adultiptv 清单、gist Iptv xxx、jihulab livex 全量清单（620 候选逐条验活，其余超时/404/token/带账号 Xtream/点播未加）。
