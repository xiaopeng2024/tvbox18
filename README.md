# tvbox18

TVBox/CatVod 配置（18 源专用仓库）。配置地址用 jsDelivr commit 锁定版，见最新提交。

## 源（3 个，2026-12-30 更新）

1. 黄果短剧（dwe1.ynnaguvm.cc，备用 91e8b.ynnaguvm.cc/huangguoai.com/huangguo88.pages.dev 自动测速）— 首页/黄果原创/AI短剧/AI漫剧/专题/排行榜，热门标签筛选；视频/封面解析参考 huangguoai 模块（playback 接口直链、封面 AES-CBC 本地代理解密）。
2. ST站在线直播-翻墙（Stripchat，zh.stripchat.com，备用 stripchat.com/zh.stripol.com）— 直播源：女主播/情侣/strips 三大类（strips 为竖屏滑动直播流，游标聚合 24/页），标签（中国/亚洲/日本/韩国等）+排序筛选嵌套；游客可播。播放经本地 proxy 改写 Mouflon 播放列表（standard 非低延迟、分片 token 解码成真地址）后下发，多清晰度选集。
3. 大肥鱼短剧（xiaobingduanju.com，备用 dafeiyu18.com）— 首页十小类/搜索页/排行榜/聚合页/刷剧；封面 AES 解密；双线游客可播。

新源默认放第一位；源名取网站自身名字；播放 10 秒预算快速失败。

2026-12-30 全仓审计：备用域名自动测速选最快（新壳并行竞速记胜出、旧壳串行）；大肥鱼短剧改单线站名、preview 内部兜底。
