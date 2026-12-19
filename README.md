# 赛事雷达 · Race Radar

> **每天自动盯比赛** —— 报名、入围名单、晋级到决赛，一条时间线看完。
> 一个本地运行的小工具，不联网服务、不放服务器、数据只在你自己的电脑上。

**English:** Race Radar is a local, privacy-first **AI hackathon & contest deadline tracker** for Windows —
it searches for competitions you can still enter, shows **registration deadlines on a timeline / Gantt**,
and tracks whether **your project made the shortlist / final / awards list**.
Keep an eye on hackathons, startup competitions, innovation contests and government grant programs.
One DeepSeek API key → web search + AI extraction. Multilingual UI (中文 / English), MIT license, single-file EXE.

**关键词 / Keywords**：赛事雷达 · 比赛报名截止 · 竞赛日历 · 黑客松 · 创业大赛 · 政策申报 · 入围名单 · 晋级名单 ·
hackathon tracker · contest deadline tracker · competition calendar · hackathon deadline reminder · AI contest aggregator

[English version → README.en.md](README.en.md)

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](#-license)
[![Windows EXE](https://img.shields.io/badge/Windows-EXE%20%E2%80%A2%20v0.1.0-blue)](https://github.com/Ron-dali/race-radar/releases)

**⬇️ 下载最新版（Windows）**：<https://github.com/Ron-dali/race-radar/releases>
（下载 `race-radar-0.1.0-win-x64.zip` → 解压 → 双击 `race-radar.exe`）

![主界面：时间线列表](docs/screenshot-main.png)

<details>
<summary>更多截图（首次向导 · 详情页）</summary>

![首次向导](docs/screenshot-wizard.png)
![详情页](docs/screenshot-detail.png)

</details>

---

## 它做什么

- 🔍 **自动搜** —— 每天用 AI 搜一遍「你在关注的方向」，有什么新比赛、报名从哪天到哪天，自动整理成结构化条目
- 📊 **时间线列表（一行三列 + 可拖动分隔）** —— 原来的「甘特图」+「全部赛事」两张表合成**一张**，每行只有一条：**左** 赛事名 + 摘要（主办方 · 地点 · 形式 · 奖金）→ **‖ 可拖动的竖杠** → **中** 甘特条（报名期金条 / 赛事期蓝条 / 今天绿线）+ 报名日期 → **右** 4 个按钮（★已报名 · 查看详情 · ↗官网 · 不再关注）。其它细节都在「查看详情」里。**拖竖杠可调左右宽度**（默认左 560px，180～约 800px；双击竖杠恢复默认；宽度记在心里、刷新还记得）。甘特列被拖窄时月份自动隔一个显示
- 🗂 **多赛道 TAB** —— 「AI 智能体」「创业大赛」「政策申报」…… 每个赛道有自己的关键词
- ✅ **已报名 + 我的项目名** → 自动去**官方入围/晋级/获奖名单**里搜你的项目，**告诉你现在到哪一步了**
- 📄 **详情页** —— 顶部三格：**主办方** · **含金量（S/A/B/C + 判断依据）** · **奖金/奖励**；下面：下一阶段时间、地点、线上还是线下、组委会联系人、官网；**金色「↗ 一键打开报名官网」大按钮**（列表行右侧也有 ↗ 小按钮）
- 🌐 中文 / English
- 💻 Windows 单文件 EXE，双击即用（也可 `node src/cli.mjs`）

**适合谁 / Who is this for?** 打 AI 黑客松、创业大赛、创新比赛、学生竞赛、政策申报的个人/团队/学生/创业者 ——
再也不用一个个官网翻「报名截止没」；也不用每天手动搜「我入围了没」。也适合想管很多比赛的信息收集党。
Hackathon-goers, student teams, founders applying for startup contests & grants — anyone tired of missing registration deadlines.

**不做什么 / Not for**：不是赛事官网、不代报名、不卖课；不联网上服务器（数据只在你电脑 `data/` 里）。

---

## 快速开始（Windows EXE）

1. **下载**：到 <https://github.com/Ron-dali/race-radar/releases> 下载 zip，解压，双击 **`race-radar.exe`**
   > 首次运行 Windows 可能提示「已保护你的电脑」→ 点 **更多信息 → 仍要运行**（无签名的原因）
2. 浏览器自动打开 `http://127.0.0.1:3344` → **首次向导**（4 步）
3. 之后每次双击 → **直接进主界面**（不用再填）

**向导 4 步：**

| 步 | 填什么 | 必填 |
|---|---|---|
| 1 | 语言（中文 / English）| 自动 |
| 2 | **你关注哪些比赛**（多选）| ✅ 至少 1 个 |
| 3 | 你的身份 + 地区 | ✅ |
| 4 | **一把 DeepSeek API Key** | ⬜ **可以跳过** |

**不填 Key 也能用**：有 6 条示例数据 + 时间线可看。要开「每日 AI 搜索」才需要 Key。

### 只要一把 **DeepSeek API Key**

| 用途 | 怎么用 | 费用 |
|---|---|---|
| **模型**（读网页、整理 JSON） | `deepseek-chat` · `https://api.deepseek.com/v1` | 按 token（很便宜）|
| **联网搜索** | **DeepSeek 原生 `deepseek_web_search` 服务端工具**（`deepseek-flash`）| **只算 token、不另收费**（2026-11-18 起）|

**一把 Key 全包** —— 没有别的搜索服务要配，没有第二个 Key。
Key 来自 https://platform.deepseek.com → API keys → 复制 `sk-…` → 填进 **⚙ 设置 → DeepSeek API Key**。

> 说明：DeepSeek 的 `deepseek_web_search` 是**服务端工具**——在请求里 `tools:[{type:"deepseek_web_search"}]` 声明，模型自己决定什么时候搜、搜完带引用。我们用它一次完成「联网搜 + 输出 JSON」，所以不需要单独的搜索 API。
> 官方文档：https://api-docs.deepseek.com/zh-cn/guides/web_tools/

> 不填 Key 也能用：有 6 条示例数据 + 时间线可看。要开「每日 AI 搜索」才需要 Key。

---

## 日常怎么用

| 动作 | 在哪 |
|---|---|
| **换赛道 / 改赛道名** | 顶部 **TAB**（点 ✎ 改名）；`＋ 新赛道` 新增 |
| **改这个赛道的搜索关键词** | TAB 下方「✎ 编辑关键词」|
| **拖动分隔竖杠（↔）** | 在「赛事信息」和「甘特图」之间那条竖杠（表头也有）→ 按住左右拖 = 调两栏宽度；双击 = 恢复默认；宽度存 localStorage（`rr_tl_left`，刷新还在） |
| **每行 4 个按钮** | 每行最右：**★ 已报名 / ☆ 未报名**（**亮金 = 已报名**，暗色 = 未报名；点一下切换）· **查看详情** · **↗ 官网** · **不再关注** |
| **★ 已报名** | 点 ★ 变亮金「★ 已报名」→ **自动置顶**：金色左边条 + 「★ 已报名 · 置顶」标签；再点一下取消（暗色「☆ 未报名」）|
| **不再关注** | 行内「不再关注」或详情里「⊘ 不合适 · 隐藏」→ 从列表/甘特图消失、**下次搜索不再报**（去重仍会拦截它）；**不是真删**，可在「已隐藏」筛选项里恢复 |
| **↺ 恢复关注** | 筛选按钮「已隐藏 · N」→ 每条有「↺ 恢复关注」→ 回到列表，继续跟进进度 |
| **填我的项目名** | 点开赛事 → 「我报的项目名称」→ 输入后自动触发追踪 |
| **看我的进度** | 「我的报名」卡片 / 详情页「我的进度」|
| **立即搜索** | 右上角 🔍 立即搜索 —— 搜索时页面上方会显示 **「正在检索 2/6：关键词 … 已耗时 12s · 本词 4s · 新发现 3」**（实时）|
| **＋ 手动添加赛事** | 列表工具栏右边 → 填表（名称必填；官网/主办方/奖金/含金量/报名截止/线上或线下/联系人/简介/已报名）→ 保存后直接进详情；标「手动」来源，不受 AI 去重影响 |
| **设置（含重置）** | 右上角 ⚙ 设置 → 弹窗（语言 / 频率 / Key / 赛道 / 重置）|
| **换语言** | 右上角「中 / EN」|
| **重置** | ⚙ 设置 → 左下「重置设置」→ 回到向导（赛事数据保留）|

---

## 数据放在哪

- **EXE 版**：`exe 同目录\data\`（config.json / races.json / scans.json）
- **源码版**：项目目录 `data\`
- 可用环境变量 `RR_DATA_DIR` 指定别的目录

> **Key 只存在你本机的 `data/config.json`** —— 不会上传到任何地方。发 issue / 截图请别把 Key 发出去。

---

## 命令行

```bash
race-radar                 # 打开界面（默认）
race-radar --no-open       # 只起服务，不自动开浏览器
race-radar --scan          # 立即搜一次（静默，适合定时任务）
race-radar --boot          # 开机模式：按设定频率决定要不要搜
race-radar --reset         # 重置配置
```

## 设置项

| 项 | 值 |
|---|---|
| **抓取频率** | 手动 / 每 6 小时 / 每天（默认）/ 每周 |
| **开机自启** | 勾选 → 写入 `HKCU\...\Run\RaceRadar` → 开机静默运行（`--boot`）|
| **DeepSeek API Key** | 唯一要填的 Key —— 模型 + 联网搜索共用（`deepseek-chat` + `deepseek_web_search` / `deepseek-flash`）|
| 模型 | `https://api.deepseek.com/v1` · `deepseek-chat`（默认）|

---

## 它怎么工作（30 秒版）

```
你的赛道关键词 ──▶ DeepSeek 联网搜索（deepseek_web_search）──▶ 模型直接回 JSON（赛事名/日期/地点/联系人/链接）
                                      │
                                      ├─► 写进 races.json（标「AI 发现 · 待确认」）
                                      │
「已报名 + 我的项目名」 ──▶ 搜「赛事名 + 项目名 + 入围名单」 ──▶ 判定状态（海选/入围/决赛/获奖）
```

**几条硬规则：**
- **第一次搜到真赛事 → 示例数据自动清掉** `seedsRemoved`（`source:'seed'`/`seed_*` 全删）；没搜到东西时示例保留
- **只搜「现在还能报名」的** —— 每次扫描都读**你电脑的系统时间**，告诉模型「今天是 X」；它只报 `报名截止日期 ≥ 今天` 的赛事。模型报错了也会被**本机再过滤一遍**（regEnd 已过 → 丢弃）
- **条数不限** —— 符合条件的全部列出来（之前写死「最多 5 条」，已去掉）
- **关键词：该赛道全部关键词都搜**（不再只前 3 个）；一次最多 8 个（防卡死），超出的下次**轮换**接着搜（游标存 `cfg.scanCursor`，在 `data/config.json`）
- **扫描时实时进度** —— 每 500ms 轮询 `/api/scan-state`：`正在检索 2/6：关键词 · 已耗时 12s · 本词 4s · 新发现 3`；完成后 toast 显示 `新发现 N 条 · 用时 36s · 剔除 N 条已过期`
- **手动添加** —— 工具栏「＋ 手动添加赛事」：名称为必填；URL 没写协议自动补 `https://`；保存后 `source:'manual'`、`confirmed:true`、直接打开详情
- **去重更准（2026-12-19 加）** —— 同一比赛抓成多条（「（2026）」「繁体字」「副标题」等变体）也能认出来：核心名先把**繁→简**、去掉**括号内容**、去掉**第X届 / 年份**、去标点；相同 URL / 核心名相同 / 核心名互含（≥8字，或≥6字且同域名）/ 相似度≥0.85 且同域名 → 判重
- **🧹 清理重复赛事** —— 设置里多了个按钮：把已有的历史重复一把清掉（每组留**信息最全**的 1 条；**已报名 / 手动添加的优先**；保留项缺的字段会从被删的那条**补进来**）
- **隐藏 / 恢复（2026-12-19 加）** —— 隐藏是软删除：`hidden:true`（还在 `races.json` 里）→ 列表/甘特图/TAB 计数都不算它；下次搜索「已有名单」仍含它 → **不会又被搜出来**；不参与进度追踪；「已隐藏」筛选里点「↺ 恢复」→ `hidden:false` 回到列表
- **已报名置顶（2026-12-19 加强）** —— 已报名的行：**金色左边框 + 金色「★ 已报名 · 置顶」标签 + 亮的 ★ 按钮**；列表按 `registered` 优先排，其次按报名开始日期
- **行内按钮（2026-12-19）** —— 每行 4 个：★ 已报名/☆ 未报名（亮金=已报名） · 查看详情 · ↗ 官网 · 不再关注；隐藏视图里是「↺ 恢复关注 · 查看详情 · ↗ 官网」
- **AI 结果必须带来源链接**（没链接的直接丢掉）
- **日期不确定就留空**，不编
- 找不到 → 写「**未查到名单**」，**不猜**
- 状态是「按官方名单关键词推断」—— 页面写明 **以组委会通知为准**

> DeepSeek 的原生联网搜索**自己会循环**：一次调用里它会自己改写关键词、多轮搜索、打开网页确认（实测 3 步 8 次工具调用）。不需要我们写循环。

---

## 开发

```bash
git clone https://github.com/Ron-dali/race-radar.git && cd race-radar
node src/cli.mjs                    # 开发运行（Node ≥ 20，无依赖）
node tests/smoke.mjs                # 冒烟测试（15 项）
node tests/e2e-mock.mjs             # 端到端（mock DeepSeek 原生联网，22 项）
node tests/features.mjs             # 新特性（关键词轮换 / 手动添加 / scan-state / 去重变体 / 隐藏恢复，33 项）
node tests/clean-dup.mjs            # 清理重复 cleanDuplicates（保留规则/合并字段/幂等，9 项）
```

### 目录

```
race-radar/
├── src/
│   ├── cli.mjs           入口（--scan / --boot / --reset）
│   ├── server.mjs        本地 HTTP 服务（127.0.0.1）
│   ├── store.mjs         数据层（data/config.json · races.json）
│   ├── engine.mjs        discover（扫赛）+ trackProgress（进度）
│   ├── i18n.mjs          中文 / English 文案
│   ├── seed.mjs          示例数据
│   ├── clock.mjs         本机时钟（今天 / 星期 / 时区）—— 每次扫描实时读
│   ├── manual.mjs        手动添加赛事（表单 → race 字段清洗）
│   ├── autostart.mjs     开机自启（注册表）
│   └── adapters/         deepseek-web.mjs（DeepSeek 原生联网 deepseek_web_search）· llm.mjs（chat + JSON 抽取）
├── web/                  index.html · app.js · style.css（无框架）
├── scripts/build-sea.mjs 打 SEA 单文件 exe（esbuild + postject）
├── tests/
└── data/                 你的数据（.gitignore 排除）
```

### 打 EXE

```bash
npm i --no-save esbuild postject
node scripts/build-sea.mjs
cd build
node --experimental-sea-config sea-config.json
copy <node.exe> race-radar.exe
node ..\node_modules\postject\dist\cli.js race-radar.exe NODE_SEA_BLOB sea-prep.blob --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2
```
（Node ≥ 22 自带 SEA。详见 `scripts/build-sea.mjs`。）

---

## 常见问题

**Q：为什么双击后弹出「Windows 已保护你的电脑」？**
A：EXE 没有代码签名。点「更多信息 → 仍要运行」即可。开源可自证。

**Q：不填 Key 能用吗？**
A：能看示例数据、时间线列表、改赛道。AI 搜索 + 进度追踪需要 Key。

**Q：数据会上传到哪？**
A：不。全部在你本机 `data/` 目录。Key 也只在本机。

**Q：搜到的日期不对？**
A：AI 抽取可能出错 —— 每一条带 **来源链接**，点开核对。不确定的日期是**空**的，不是编的。

**Q：为什么有的状态是「未查到名单」？**
A：没搜到官方名单原文。工具**不猜测**。

---

## 发布 / 分发

```bash
# 打 EXE（见上）后，把 build/race-radar.exe + README.md + LICENSE 打成一个 zip
ps> Compress-Archive -Path build/race-radar.exe,README.md,LICENSE -DestinationPath race-radar-0.1.0-win-x64.zip
```

> 开源仓库**不含** `build/`（exe 在 Releases 里发）、`data/`（用户数据）、`设计文档/`（内部需求）。

---

## License

[MIT](LICENSE) · 随便用、可商用、可改，保留版权声明即可。

