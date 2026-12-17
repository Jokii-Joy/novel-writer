# CONTRACT-R241-DRAFT · 接口契约草案 v0.11

| 项 | 值 |
|---|---|
| 契约版本 | **v0.11（草案，裁定已全部并入，待联调冻结为 v1）** |
| 日期 | 2026-12-09 |
| 作者 | 程有度（后端逻辑与接口工程师） |
| 审批人 | 符准之（插件交付总监）— Q1 / Q4 / Q16..Q21 **已裁定** |
| 冻结基线 | `docs/BASELINE-R241.md`（R241，2026-12-09，Q-01..Q-08）+ **主理人补冻裁定 Q-09（大纲 = 思维导图画布）/ Q-10（零依赖自研布局）**；契约级裁定见 `docs/LEAD-RULINGS.md` |
| 适用范围 | F1-a 书籍大纲（**思维导图形态**）/ F1-b 人物日志 / F2 AI 打分 / F3 朗读播放控制 |
| 工作区 | `C:\Users\17737\Desktop\dsh\编码区\novel-writer`，git `main @ 77a8df9` |
| 状态 | **草案**。冻结为 `docs/CONTRACT-R241.md`（v1）前，前端不得据此写码；冻结后任何字段名/类型/枚举变更必须升版并由主理人同步两端与联调。 |

### 变更记录

| 版本 | 日期 | 变更 |
|---|---|---|
| v0.9 | 2026-12-09 | 初稿。F1-a 按「两级树（卷/章）+ 列表」设计 |
| v0.10 | 2026-12-09 | **F1-a 按 Q-09 / Q-10 重写为「任意深度 n 叉树 + 思维导图画布」**：① `parentId` 树取消两级限制；② 新增落盘字段 `collapsed`；③ 新增 `enrich` 派生字段组（`children`/`depth`/`hasChildren`/`descendantCount`/`visible`）；④ 写死三条数据不变量（无环 / 父存在且同书 / 非自父）与 `moveOutline` 完整重排算法；⑤ `moveOutline` 返回值由 `Promise<void>` 改为 `Promise<boolean>`（被拒时前端必须回弹）；⑥ 新增只读诊断 `checkOutlines`；⑦ 明确视口状态（缩放/平移/选中）**不落盘**；⑧ 明确**不做列表视图**；⑨ 修正 v0.9 的 `serialise('outline')` → `serialise('chapter')`（既有 `serialise` 只有 `settings` 与 `chapterCreateChain` 两条链） |
| **v0.11** | 2026-12-09 | **并入主理人对 Q1 / Q4 / Q16..Q21 的裁定**，无新增设计：① **Q4 解除阻断** —— `scoreChapter` 裁定为「直接 `streamText` + `withSystem`，**照 `revise` 的写法**（不是 `matchJournals`），且**必须**传 `sessionId: str(payload.sessionId) \|\| WEB_AI_SESSION`」，§2.7 实现要求 #1 由「二选一」改为硬要求；② Q16 采纳显式拒绝，v0.9 的静默降级作废；③ Q17 不补 `chapters` 旧组重排、Q18 不加第三条 serialise 链 → 均登记遗留；④ **Q19 补一条硬要求**：删除确认框必须写明「会连带删除所有子节点」；⑤ Q20 采纳中心主题不落盘；⑥ Q21 采纳 `checkOutlines` 只报告不修复；⑦ **Q1 残留缺口裁定**：保留联调并集写法，但两条断言（`STORES.includes('outlines')` / `dump()` 含 `outlines`）必须由前端在加 `STORES` 的**同一笔改动**里落地，Phase 3 复验为**阻断级检查项**；⑧ 登记既有缺陷：`matchJournals` 不传 `sessionId`，本轮不修 |

## 0. 本文档的写法与纪律

1. **只写契约，不写实现。** 本轮不改任何源码文件。
2. **所有引用的既有标识符都是我在源码里真实读到的**，并在 §11 附录给出文件 + 行号索引。读不到的一律写「**待确认**」。
3. **契约通道不是 Typert Remote**（裁定 Q-01）。本项目走 `POST <base>novel-writer/api/<method>`，恒 HTTP 200，信封 `{ok:true,data}` / `{ok:false,error:{code,message}}`。本文档不使用 envelope 五态模板。
4. **不新增任何 npm 依赖**（裁定 Q-08）。Host 仅 Node 内置模块；Client 仅宿主提供的 React。
5. 字段表列含义统一为：**字段名 | 类型 | 必填 | 校验规则 | 示例**。「必填」= 契约要求调用方必须给；「可空」= 允许 `null`。
6. 所有用户可见文案一律走 `NW.t('中文')`。

---

## 1. 全局约定（沿用既有，不新造）

### 1.1 传输与信封（既有，零改动）

```
POST <base>novel-writer/api/<method>
Content-Type: application/json
Body: JSON object

恒 HTTP 200。
成功：{ "ok": true,  "data": <任意> }
失败：{ "ok": false, "error": { "code": "<string>", "message": "<string>" } }
```

- `code` 必须匹配 `/^[a-z][a-z0-9-]*$/`（既有 `errorEnvelope()` 的白名单正则，`lib/routes.js:193`）。不匹配则被归为 `internal-error`。
- 客户端 `NW.api(method, payload, options)`（`client/src/30-io.js:65`）在 `ok:false` 时抛 `Error(message)` 并把 `error.code` 挂到 `err.code`（`parseReply`，`30-io.js:34-44`）。
- **框架级既有错误码**（不由本轮新增，前端必须已能处理）：`bad-json` / `payload-too-large` / `method-not-allowed` / `forbidden-origin` / `unsupported-media-type` / `bad-request` / `internal-error`。
- **取消**：客户端 `NW.api` 的 `options.signal` 与 `options.timeoutMs` 都会 abort；abort 一律以 `err.code === 'aborted'` 拒绝（`abortedError`，`30-io.js:47-51`）。宿主侧 `res.on('close')` 会 abort 模型调用（`lib/routes.js:3500-3505`）。

### 1.2 命名与 ID 约定（沿用既有）

- 路由方法名：小写，点号分层只用于「同一输出契约的变体」或「模块分组」（既有实证：`revise` / `revise.selection` / `revise.stream` / `revise.selection.stream` 是同一 `{suggestions, model}` 契约的四个变体；`import.parse` / `export.build` / `journals.*` / `smtp.*` / `imap.*` / `sync.*` 是模块分组）。**新增顶层能力用平铺名**（既有实证：`models` / `proofread` / `revise` / `tts` / `selftest`）。
- 记录 ID：`uid(prefix)` = `prefix + '_' + crypto.randomUUID()`，降级 `prefix + '_' + <base36 时间戳><base36 随机>`（`10-db.js:151-160`）。本轮新增前缀：`outline`、`jrn`。
- 时间戳：一律 **epoch 毫秒 number**（`now()` = `Date.now()`，`10-db.js:162-164`）。
- IDB：数据库 `novel-writer`；写入一律走 `writeBatch(ops)`（单事务，失败重试一次，`10-db.js:349-403`）；读用 `readOne` / `readAll` / `readIndex`（失败吞掉）或 `readOneStrict` / `readAllStrict`（失败抛出，用于备份与删除）。
- 每次 mutation 必须 `notify()`（触发 `NW.db.subscribe` 订阅者）。

### 1.3 本轮新增/变更的源码落点总表

| 落点 | 文件 | 本轮性质 | 归属 |
|---|---|---|---|
| `case 'score':` + `handleScore()` | `lib/routes.js` | **新增** | 后端 |
| `scoreChapter()` + `SCORE_*` 常量 + `parseScoreJson()` | `lib/ai.js` | **新增** | 后端 |
| `outlines` store + `cleanOutline()` + 8 个 `NW.db` 方法 | `client/src/10-db.js` | **新增** | 前端（client-core） |
| `DB_VERSION` 5 → 6 | `client/src/10-db.js:24` | **变更（+1）** | 前端 |
| `STORES` 追加 `'outlines'` | `client/src/10-db.js:25` | **变更（9 → 10 项）** | 前端 ⚠️ 见 §9.2 |
| `dump()` 追加 `outlines` | `client/src/10-db.js:2131-2164` | **变更（追加一个 key）** | 前端 |
| `deleteNovel()` 带上 `outlines` | `client/src/10-db.js:722-797` | **变更（追加）** | 前端 |
| `restoreTrash()` 还原 `outlines` | `client/src/10-db.js:1476-1543` | **变更（追加独立循环）** | 前端 ⚠️ 见 §9.4 |
| `cleanLore()` 保留 `journal` | `client/src/10-db.js:2030-2042` | **变更（增量）** | 前端 ⚠️ 见 §9.1 |
| `updateLore()` 清 `journal` 键 | `client/src/10-db.js:2071-2082` | **变更（+1 行）** | 前端 ⚠️ 见 §9.1 |
| `setVersionScore()` | `client/src/10-db.js` | **新增** | 前端 |
| `NW.ai.score` / `NW.ai.scoreSafe` | `client/src/30-io.js` | **新增** | 前端 |
| `NW.dialogs.Outline`（思维导图画布 + 节点详情面板） | `client/src/95-dialogs.js` | **新增** | 前端 |
| 书架菜单项「书籍大纲」+ `onOutline` | `client/src/50-shelf.js` / `client/src/90-app.js` | **新增** | 前端 |
| 人物日志区（`kind==='character'` 才渲染） | `client/src/95-dialogs.js`（`NW.dialogs.Lore`） | **新增** | 前端 |
| 完稿/版本抽屉「AI 打分」 | `client/src/89-folio.js` | **新增** | 前端 |
| 朗读控制组 + `paused` 状态 + `pausedAt` | `client/src/62-read.js` | **新增** | 前端 |
| `pause` / `play` 图标 | `client/src/42-icons.js` | **新增（追加 2 项）** | 前端 ⚠️ 见 §10-Q7 |
| `scripts/verify-restore.mjs` 断言 9 → 10 | `scripts/verify-restore.mjs:48,99-111` | **必须变更** | 联调 ⚠️ 见 §9.2 |

**Host 侧唯一真新增 = `score` 路由 + `scoreChapter()`。** `lib/tts.js`、`lib/library.js`、`lib/lansync-server.js`、`lib/client-state.js`、`index.js`、`cordis.patch.yml`、`package.json` **全部不动**。

**Q-10 硬约束**：大纲的布局算法、贝塞尔曲线连线、缩放平移、拖拽命中测试**全部自研**。**不得引入 d3 / cytoscape / js-mind / antv-xmind 或任何第三方库**。本契约**不出现任何外部库的字段、概念或 API 名称**；`outlines` 的数据形态完全由本契约 §3 定义。

---

## 2. F2 · AI 给选定版本的章节稿打分（Host 侧唯一真新增）

### 2.1 路由方法名裁定

**定名：`score`（平铺，不加前缀）。**

理由（逐条对照既有命名实证）：

| 候选 | 判定 | 理由 |
|---|---|---|
| **`score`** | ✅ **采用** | 新增**顶层 AI 能力**，输出契约（`{score:{total,dimensions,summary,suggestions}, model, …}`）与 `proofread` / `revise` 完全不同。既有平铺 AI 方法已有三例：`models`（`routes.js:3291`）、`proofread`（`:3293`）、`revise`（`:3295`）。`dispatch` 里无 `case 'score'`（已 grep 确认），无冲突。 |
| `revise.score` | ❌ | 点号在既有代码里只表示「同一输出契约的变体」（`revise` / `revise.selection` / `revise.stream` / `revise.selection.stream` 全部返回 `{suggestions, model}`）。`score` 不返回 `suggestions` 同构体，用 `revise.` 前缀会误导前端复用建议卡片与 `emptyReplies` 逻辑。 |
| `ai.score` | ❌ | 既有 AI 方法**全部平铺**，没有任何 `ai.` 前缀存在。为一个新方法引入前缀会破坏既有约定。 |
| `folio.score` | ❌ | `folio` 不是既有路由命名空间（`89-folio.js` 是客户端模块名，不出现在 `dispatch` 里）。 |

`methodFromPath()`（`routes.js:166`）从 URL 末段取方法名，`score` 无需转义。

### 2.2 `POST novel-writer/api/score` — 请求

| 字段名 | 类型 | 必填 | 校验规则 | 示例 |
|---|---|---|---|---|
| `text` | `string` | **必填** | ① `typeof === 'string'`；② `text.trim()` 非空，否则 `score-empty-text`；③ `text.length <= SCORE_HARD_MAX_CHARS (120000)`，超出 → `score-text-too-long`（**不静默截断**，见 §2.6）；④ `text.length > SCORE_MAX_CHARS (20000)` 时**按段落边界截断到 ≤20000**，并置响应 `truncated:true`（见 §2.6） | `"　　沈砚秋把灯芯挑亮了一点。\n　　窗外的雨已经下了三天。"` |
| `chapterTitle` | `string` | 否 | `str()` 归一；`slice(0, 120)`；空串表示「未提供」，prompt 中**省略该行**（不写「未命名章节」占位，避免模型据此编造） | `"第三章 雨夜"` |
| `novelTitle` | `string` | 否 | 同上 | `"灯下集"` |
| `provider` | `string` | 否 | `str()`；空串 → `undefined` → 走 `resolveTarget()` 的 harness 默认（`ai.js:158-168`） | `"deepseek"` |
| `model` | `string` | 否 | 同上 | `"deepseek-v4.1-flash"` |
| `focus` | `string` | 否 | **必须是逗号分隔的字符串，不能是数组**（既有 `handleRevise` 用 `str(payload.focus)`，`routes.js:425`，传数组会被 `str()` 压成 `''`）。取值：`'all'`（默认）或 6 个维度 key 的逗号组合。未知 key 忽略（与 `REVISE_FOCUS[id]` 查表行为一致，`ai.js:712-715`）。`slice(0, 200)` | `"rhythm,dialogue"` |
| `sessionId` | `string` | 否 | `str()`；空串 → 既有常量 `WEB_AI_SESSION = 'nw-web'`（`routes.js:47`，OpenCode 系 provider 无 session id 会 400 MissingSessionID） | `"nw-web"` |

**不进入请求体的字段（明确排除）**：
- `versionId` / `chapterId` / `novelId` — 宿主不落盘、不需要标识；客户端自己持有。若前端误传，宿主**忽略**（不报错）。
- `signal` — 不是 body 字段。取消走 `NW.api(method, payload, { signal })`（客户端）或 `res.on('close')`（宿主，既有）。
- 任何凭据 / API Key — **禁止**出现在请求体与日志中（交付规范 §五.5）。

### 2.3 `POST novel-writer/api/score` — 响应 `data`

```json
{
  "score": {
    "total": 74,
    "dimensions": [
      { "key": "structure",  "label": "结构", "score": 70, "max": 100, "weight": 20, "comment": "开头两段铺得偏慢，第三章的转折来得太晚。" },
      { "key": "character",  "label": "人物", "score": 82, "max": 100, "weight": 20, "comment": "沈砚秋的动机立得住，但配角老周只是递线索。" },
      { "key": "diction",    "label": "语言", "score": 76, "max": 100, "weight": 20, "comment": "前半章形容词偏密，「淡淡的」重复了四次。" },
      { "key": "rhythm",     "label": "节奏", "score": 65, "max": 100, "weight": 15, "comment": "雨夜对话拖了六段，可以压到三段。" },
      { "key": "dialogue",   "label": "对话", "score": 72, "max": 100, "weight": 15, "comment": "台词都在交换信息，缺一句言外之意。" },
      { "key": "logic",      "label": "逻辑", "score": 80, "max": 100, "weight": 10, "comment": "时间线自洽，只有灯油账目一处对不上。" }
    ],
    "summary": "这一章的骨架是好的，人物也立得住；主要问题在节奏与信息密度，读起来偏慢。",
    "suggestions": [
      { "dimension": "rhythm",   "text": "把雨夜对话从六段压到三段，把省下的篇幅给沈砚秋的独白。" },
      { "dimension": "diction",  "text": "「淡淡的」全章出现四次，删掉三处，换成具体的动作或物件。" },
      { "dimension": "character","text": "给老周一个自己的目的，别让他只做递线索的人。" }
    ]
  },
  "model": "deepseek/deepseek-v4.1-flash",
  "focus": ["rhythm", "dialogue"],
  "scoredChars": 3862,
  "truncated": false,
  "modelTotal": 78
}
```

| 字段名 | 类型 | 可空 | 校验 / 生成规则 | 示例 |
|---|---|---|---|---|
| `score` | `object` | **不可空** | 解析成功时必然存在；解析失败走 `score-parse-failed`，**绝不返回 `score: null` 或全 0 分** | 见上 |
| `score.total` | `number` | 不可空 | **整数，0..100**。**由宿主按 `dimensions` 与权重计算**，公式见 §2.4。不取模型自报值（`modelTotal` 才是） | `74` |
| `score.dimensions` | `Array<ScoreDimension>` | 不可空 | **长度恒为 6，顺序恒定**（见 §2.4 表）。缺维度 → `score-parse-failed`（**不补 0 分**） | 见上 |
| `score.dimensions[].key` | `string` | 不可空 | 6 个枚举值之一（§2.4） | `"rhythm"` |
| `score.dimensions[].label` | `string` | 不可空 | 宿主固定中文标签，**不取模型输出**（防止模型改标签导致 UI 错乱） | `"节奏"` |
| `score.dimensions[].score` | `number` | 不可空 | 整数，`Math.max(0, Math.min(100, Math.round(Number(raw) \|\| 0)))`（与既有 `parseMatchJson` 的 `fit` 归一完全一致，`ai.js:1509`） | `65` |
| `score.dimensions[].max` | `number` | 不可空 | **恒为 100**（6 个维度同满分，便于 UI 横向比较） | `100` |
| `score.dimensions[].weight` | `number` | 不可空 | 该维度在本次请求中的**实际生效权重（百分比整数）**，6 项之和恒为 100。`focus` 会改权重（§2.4） | `15` |
| `score.dimensions[].comment` | `string` | 不可空 | 每维**一句**评语。`str().trim().slice(0, 120)`。**空串 → `score-parse-failed`**（评语是用户要看的核心，缺失即视为模型没按契约答） | `"雨夜对话拖了六段，可以压到三段。"` |
| `score.summary` | `string` | 不可空 | 总评。`str().trim().slice(0, 400)`。空串 → `score-parse-failed` | 见上 |
| `score.suggestions` | `Array<ScoreSuggestion>` | 不可空 | **长度恒为 3**。模型给少于 3 条 → `score-parse-failed`；给多于 3 条 → 取前 3 条 | 见上 |
| `score.suggestions[].dimension` | `string` | 不可空 | 6 个维度 key 之一，或 `''`（模型没指明）。未知值 → `''`（与既有 `MATCH_QUALITY` 的「未知即空」一致，`ai.js:1516`） | `"rhythm"` |
| `score.suggestions[].text` | `string` | 不可空 | `str().trim().slice(0, 160)`。空串 → 该条丢弃；丢弃后不足 3 条 → `score-parse-failed` | 见上 |
| `model` | `string` | 不可空 | `` `${target.provider}/${target.model}` ``（与 `revise` / `matchJournals` 完全一致，`ai.js:790` / `:1570`） | `"deepseek/deepseek-v4.1-flash"` |
| `focus` | `string[]` | 不可空 | **实际生效**的侧重维度（已过滤未知 key、去重）。无侧重时为 `[]` | `["rhythm","dialogue"]` |
| `scoredChars` | `number` | 不可空 | 实际送进模型的字符数（截断后）。整数 ≥ 1 | `3862` |
| `truncated` | `boolean` | 不可空 | `text.length > SCORE_MAX_CHARS` 时为 `true` | `false` |
| `modelTotal` | `number \| null` | **可空** | 模型自报的总分（归一到 0..100 整数）。模型没给或非法 → `null`。**仅供联调对拍，UI 不展示** | `78` |

### 2.4 六个评分维度（枚举，冻结）

| # | `key` | `label`（宿主固定） | `max` | 基础权重 | 为什么是这 6 个 |
|---|---|---|---|---|---|
| 1 | `structure` | 结构 | 100 | 20% | 章节作为**独立单元**最先被读者感知的东西：开头抓不抓人、结尾落不落地、段落推进有没有递进、有没有可以整段挪走的部分。复用既有 `ADVICE_KINDS` 的 `structure`（`ai.js:556`），与 `revise` 的建议维度同词，前端可复用同一套标签。 |
| 2 | `character` | 人物 | 100 | 20% | 小说的核心。动机是否成立、行为是否前后一致、配角是不是只是工具人。复用既有 `character`（`ai.js:557`）。 |
| 3 | `diction` | 语言 | 100 | 20% | 中文小说的文字质感是审稿第一眼：用词是否平庸、句式是否重复、有无翻译腔与形容词堆叠。复用既有 `diction`（`ai.js:552`）。 |
| 4 | `rhythm` | 节奏 | 100 | 15% | 章节级最常见的毛病：该紧的地方拖沓、该慢的地方一笔带过。复用既有 `rhythm`（`ai.js:551`）。 |
| 5 | `dialogue` | 对话 | 100 | 15% | 中文小说对话占比高，单独评才有区分度：台词像不像这个人会说的话、是不是每条都只在交换信息。复用既有 `dialogue`（`ai.js:555`）。 |
| 6 | `logic` | 逻辑 | 100 | 10% | 时间、因果、常识、道具与地点是否自洽。权重最低（多数章节这一项接近满分，不该主导总分），但**必须单列**——它是唯一一类「读者会直接出戏」的硬伤，混进别的维度就看不见了。复用既有 `logic`（`ai.js:558`）。 |

**为什么不是既有 11 个 `ADVICE_KINDS` 里的另外 5 个**（`pov` / `detail` / `emotion` / `redundancy` / `words`）：

- `pov`（视角）、`detail`（画面）、`emotion`（情绪）、`redundancy`（冗余）是**句子级**毛病。一章里通常只出现几处，作为「这一章得多少分」的独立维度会长期贴着满分或满分，失去区分度；它们的分数被 `diction`（语言）与 `rhythm`（节奏）吸收。这 4 项**继续留在 `revise` 的建议里**，不进打分。
- `words`（错别字 / 同音字 / 标点）是**机械错误**，不是「写作水平」。把它算进总分会惩罚一个文笔好但标点乱的作者，而且模型对它的判定噪声最大（既有 `REVISE_SYSTEM` 第 11 条专门要求「只报确凿错误、宁可不报」）。**明确排除在打分之外。**

**权重与 `total` 的计算（宿主确定性计算，非模型自报）**

```
基础权重 W0 = { structure:20, character:20, diction:20, rhythm:15, dialogue:15, logic:10 }   // 和 = 100

若 focus 为空或 ['all']：
  W = W0
否则：
  W'[k] = W0[k] × (focus.includes(k) ? 2 : 1)
  W[k]  = round(W'[k] × 100 / ΣW')        // 归一化，6 项取整后用「最大余数法」修正，保证 ΣW === 100

total = clamp(0, 100, round( Σ_k ( dimensions[k].score × W[k] ) / 100 ))
```

- `dimensions[].weight` 回传的是 **W[k]**（生效权重），不是 W0[k]。
- `total` **必须**由宿主按上式计算，**不得**直接采用 `modelTotal`。理由：模型自报总分与 6 个维度分经常互相矛盾（实测过 `revise` 的八条上限与 `matchJournals` 的 `fit` 都需要宿主夹取），一个「维度平均 60 却报总分 85」的卡片会直接摧毁用户对分数的信任。这是**对模型输出的聚合**，不是本地启发式兜底——6 个维度分仍然 100% 来自真实模型调用。
- **硬要求（基线 F2）**：分数必须来自真实模型调用。**禁止**任何本地启发式/字数统计/关键词规则伪造分数；**禁止**在模型失败时返回 0 分或默认分。解析失败一律走 `score-parse-failed` 错误态。

### 2.5 `score` 的错误码

| `code` | 触发条件 | 前端可读提示（`NW.t` 文案） | 可重试 |
|---|---|---|---|
| `score-empty-text` | `text` 不是字符串，或 `text.trim()` 为空 | 「这一稿没有正文可以打分」 | ❌ 需用户换一稿 |
| `score-text-too-long` | `text.length > 120000` | 「正文太长（超过 12 万字），请选定单个章节的版本再打分」 | ❌ 需用户换一稿 |
| `model-unavailable` | `ctx.get('llm')` 缺失 / 无 `stream` 方法 / `resolveTarget()` 返回 `null`（`ai.js:71-73`、`:158-168`、`:1377-1379`） | 「模型服务不可用，请先在 Harness 里登录一个模型提供方」 | ✅ 换模型 / 登录后重试 |
| `empty-model` | 模型回复经 `stripFences` 后 `trim()` 为空串（**复用既有 code**，`routes.js:438`） | 「模型这次没有返回内容（可能是推理占满了输出预算），请重试或换一个模型」 | ✅ `scoreSafe` 会自动换模型 |
| `score-parse-failed` | ① 剥围栏后找不到 `{`…`}`；② `JSON.parse` 失败（含一次尾逗号修复后仍失败）；③ 解析结果不是对象；④ 6 个维度缺任一；⑤ 任一维度 `comment` 为空；⑥ `summary` 为空；⑦ `suggestions` 有效条数 < 3 | 「模型返回的评分格式不对，请重试或换一个模型」 | ✅ |
| `score-upstream-failed` | 模型调用本身失败：`streamText` 抛出的非 `aborted` 错误（网络、上游 4xx/5xx、`chunk.type==='error'`、`finish.reason.kind==='error'`，`ai.js:394-402`） | 「模型调用失败：<上游原文>」 | ✅ |
| `aborted` | 用户取消 / 客户端超时 / 窗口关闭（既有 `streamText` 抛 `code:'aborted'`，`ai.js:404`；客户端 `abortedError`，`30-io.js:47`） | 「已取消打分」 | ✅ 用户主动重发 |

**归一化硬要求**：`handleScore` 必须把 `ai.scoreChapter()` 抛出的**普通 Error**（无 `code`）显式包成 `RouteError('score-upstream-failed', <上游原文>)`。否则 `errorEnvelope()` 会把它归为 `internal-error`（`routes.js:193-195`），前端无法据此渲染可读错误态。**上游原文必须保留在 `message` 里**（不替换成笼统文案），且**不得**包含任何凭据。

**不允许出现的错误态**：返回 `{ok:true, data:{score:null}}`；返回全 0 分；返回缺维度的 `dimensions`；用 `internal-error` 承载模型失败。

### 2.6 `score` 的行为约定

| 项 | 约定 |
|---|---|
| **超时（客户端）** | **必须**用 `NW.api('score', body, { timeoutMs: AI_TIMEOUT_MS, signal })`。`AI_TIMEOUT_MS = 10 * 60 * 1000`（`30-io.js:13`）。**禁止**用默认的 `API_TIMEOUT_MS = 60 * 1000`（`30-io.js:12`）——长章节 + 推理模型必然超时，会被误判为「已取消」。 |
| **超时（宿主）** | 宿主**不设**自有超时。沿用既有 `res.on('close') → controller.abort()`（`routes.js:3500-3505`）：客户端断开即停止模型调用。 |
| **幂等** | 路由本身**无副作用**（宿主不落盘、不写文件、不改状态）→ 天然幂等。重复调用只是多花一次模型调用，不会产生脏数据。 |
| **重试** | `NW.ai.score` **不重试**（裸调用，与既有 `NW.ai.revise` 一致，`30-io.js:1674`）。`NW.ai.scoreSafe` 走既有 `withModelFallback`（`30-io.js:719-745`）：依次尝试候选模型；`err.code === 'aborted'` **立即停止不重试**（既有约定，`30-io.js:740`）；全部失败后弹 `NW.askModel` 让用户挑一个再试一次（与 `reviseSafe` 一致，`30-io.js:611-624`）。 |
| **「重算是否覆盖旧分」** | 宿主不参与。**客户端语义**：`NW.db.setVersionScore(versionId, score)` **覆盖写**（同一 versionId 反复打分只保留最后一次）；`setVersionScore(versionId, null)` **清除**。UI 上「重新打分」= 直接覆盖，不保留历史分数（基线 F2 明确「已打分（可重算覆盖）」）。 |
| **正文超长** | **两级阈值**：① `> 20000` → 按**段落边界**截断（复用既有 `chunkByParagraphs` 的「绝不把段落切成两半」保证，`ai.js:174-213`），取前若干段使累计 ≤ 20000，响应 `truncated:true` + `scoredChars`；UI **必须**显式提示「正文较长，只评了前 N 字」。② `> 120000` → 直接 `score-text-too-long` 报错，**不静默截断**。理由：12 万字几乎一定是把整本书传进来了，静默截断会让用户以为评的是整章。 |
| **是否分块多轮打分** | **不分块**。理由：打分是**整体判断**，`structure`（开头/结尾）与 `rhythm` 在分块后每块都看不到全貌，逐块打分再平均会系统性压低这两维，产生一个看起来合理但实际错误的总分。截断 + 显式告知比伪造「整章分」诚实。 |
| **是否走 `reviseSafe` 式故障转移** | **是**，但由**客户端** `NW.ai.scoreSafe` 承担（宿主 `score` 路由不做转移，与既有 `revise` / `handleRevise` 的分工完全一致）。 |
| **流式** | **不做**。`score` 只有一元（unary）路由，不新增 `score.stream`。理由：评分卡片是「一次性结论」，没有「画到一半」的价值；流式无法做模型故障转移（既有 `handleReviseStream` 的注释已明确这一点，`routes.js:487-489`）。 |
| **取消** | 客户端 `AbortController` → `fetch` abort → 宿主 `res.on('close')` abort → `streamText` 抛 `code:'aborted'`。UI 必须在请求中显示可点的「取消」。 |
| **`maxTokens`** | `SCORE_MAX_TOKENS = 8000`（= 既有 `MAX_TOKENS * 4`，`ai.js:750`）。**不得**用 `MAX_TOKENS = 2000`（`ai.js:22`）。理由：既有实测记录——推理模型 `deepseek-v4.1-flash` 在 4000 token 预算下把额度全用于思考、返回空串（`ai.js:743-749`）。评分 JSON 约 1700 字中文，加思考预算必须放大。 |
| **会话 id** | 与 `handleRevise` 一致：`sessionId: str(payload.sessionId) \|\| WEB_AI_SESSION`（`routes.js:429`）。 |
| **日志** | 不得打印 `text` 全文、不得打印任何 provider 凭据。解析失败时最多打印前 200 字符（与既有 `parseAdviceJson` 一致，`ai.js:584`）。 |

### 2.7 `lib/ai.js` 新增导出契约

```js
/** 一次调用，返回已归一化的评分。失败一律 throw，错误对象带 code。 */
export async function scoreChapter(ctx, {
  provider,      // string | undefined
  model,         // string | undefined
  text,          // string（必填，调用方已校验非空）
  chapterTitle,  // string | undefined
  novelTitle,    // string | undefined
  focus,         // string | undefined（逗号分隔）
  signal,        // AbortSignal | undefined
  sessionId,     // string | undefined
} = {})
// → Promise<{
//     score: { total, dimensions:[{key,label,score,max,weight,comment}], summary, suggestions:[{dimension,text}] },
//     model: string,
//     focus: string[],
//     scoredChars: number,
//     truncated: boolean,
//     modelTotal: number | null,
//   }>
```

**实现要求（契约层约束，实现细节由后端定）**：

1. **✅ Q4 已裁定（2026-12-09，主理人）：`scoreChapter` 必须直接用 `streamText` + `withSystem`，照 `revise` 的写法（不是照 `matchJournals`），并且必须传 `sessionId`。这不是「二选一」，是硬要求。**
   - **禁止用 `chatOnce`**。已核实 `chatOnce` 的 request **不带 `sessionId`**（`ai.js:1383-1389`，它只拼 `provider / model / messages / maxTokens`，外加 `if (signal) request.signal = signal`），而 OpenCode 系 provider 无 session id 会 **400 MissingSessionID**。用 `chatOnce` 会让 `score` 在这类 provider 上必然失败，且失败表现为上游 400，前端只能看到一句「模型调用失败」。
   - **禁止照 `matchJournals` 的写法**。已核实 `matchJournals` 的 `streamText` 调用（`ai.js:1562-1568`）同样**不带 `sessionId`** —— 它是**既有缺陷，本轮不修**（登记见 §10-Q22），但**绝不能被当成范例抄**。
   - **必须照 `revise`（`ai.js:688-791`）的写法**，逐项对齐：
     | 步骤 | `revise` 的做法（`ai.js` 行号） | `scoreChapter` 必须照做 |
     |---|---|---|
     | 服务检查 | `const llm = llmService(ctx); if (!llm \|\| typeof llm.stream !== 'function') throw new Error('模型服务不可用')`（689-690） | 同（两种抛法都要保留） |
     | 目标解析 | `const target = await resolveTarget(ctx, provider, model); if (!target) throw new Error('模型服务不可用')`（695-696） | 同 |
     | 取消前置检查 | `if (signal && signal.aborted) throw Object.assign(new Error('已取消'), { code: 'aborted' })`（729） | 同（**必须带 `code:'aborted'`**，见下方注 2） |
     | 提示词组装 | `withSystem(SYSTEM, '…正文…')`（731-734） | `withSystem(SCORE_SYSTEM, …)` |
     | 调用 | `streamText(llm, { provider, model, messages:[{role:'user',content:[{type:'text',text:prompt}]}], maxTokens, signal, ...(sessionId ? { sessionId } : {}) })`（735-756） | 同形，**`...(sessionId ? { sessionId } : {})` 必须存在** |
     | sessionId 注释 | 752-754（说明为什么需要） | 建议照抄同样的注释，便于后续维护者理解 |
   - **路由侧必须传**：`scoreChapter(ctx, { …, sessionId: str(payload.sessionId) \|\| WEB_AI_SESSION })`，与 `handleRevise` 完全一致（`routes.js:429`，常量 `WEB_AI_SESSION = 'nw-web'` 在 `routes.js:47`）。**契约要求 `scoreChapter` 的 `sessionId` 形参存在（§2.7 签名已列）**；实现方不得因为「客户端没传」就省略它。
   - **注 1（为什么照 `revise` 而不是 `matchJournals`）**：`revise` 是本项目里唯一一条「Web 端 + 需要 session 路由元数据」的 AI 路径，它的 request 形状已经在真实 provider 上验证过；`matchJournals` 走的是另一条未带 session 的路径，照抄会把已知缺陷复制进新功能。
   - **注 2（`aborted` 的来源有两个）**：① `scoreChapter` 自己的前置检查（照 `revise:729`）；② `streamText` 内部在 `chunk.type === 'finish' && chunk.reason.kind === 'aborted'` 时抛 `Object.assign(new Error('校对已取消'), { code: 'aborted' })`（`ai.js:403-405`）。**两者的 `code` 都是 `'aborted'`**，但 `streamText` 抛的 message 是写死的「校对已取消」（不区分校对/评分）。**路由必须按 `code === 'aborted'` 判定取消，不得按 message 判定**；`withModelFallback` 也靠 `code` 决定不重试。**本轮不改 `streamText` 的这条 message**（它被 `proofread` / `revise` 共用，改了会动既有功能）。
2. **必须复用既有 `stripFences(raw)`**（`ai.js:230-236`）做围栏剥离。模型会加 ```json 围栏、会前后多说话，这一步不能省。
3. **新增 `parseScoreJson(raw)`**，容错策略照既有 `parseAdviceJson`（`ai.js:566-595`）：`stripFences` → `indexOf('{')` / `lastIndexOf('}')` → `JSON.parse` → 失败则做**一次**尾逗号修复（`slice.replace(/,\s*([\]}])/g, '$1')`）→ 再失败则 `console.warn` 前 200 字符并**抛出 `code:'score-parse-failed'`**（注意：既有 `parseAdviceJson` 在这里 `return []`，`parseScoreJson` **必须抛**，因为「解析失败」是明确错误态而不是「没有建议」）。
4. **维度查找必须按 key 白名单**：模型可能把 `rhythm` 写成 `节奏`、写成 `Rhythm`、或漏掉一维。归一：先 `trim().toLowerCase()`，再查 6-key 白名单；**6 个维度必须全部命中**，缺任一 → `score-parse-failed`（**不补 0 分**）。多余维度忽略。
5. **不写任何本地评分逻辑**。除 §2.4 的权重聚合（纯算术）外，不得出现任何「按字数/段落数/标点密度推算分数」的代码。
6. 导出常量（供 L1 自检与联调对拍）：`SCORE_DIMENSIONS`（6 项 `{key,label,baseWeight}`）、`SCORE_MAX_CHARS`（20000）、`SCORE_HARD_MAX_CHARS`（120000）、`SCORE_MAX_TOKENS`（8000）、`SCORE_SYSTEM`（评分 system prompt 字符串）。
   - **`SCORE_SYSTEM` 必须导出**，理由：`withSystem(SCORE_SYSTEM, …)` 是 §2.7-#1 硬要求的组装方式；L1 自检要断言「system prompt 非空且含 6 个维度的 key」，不导出就只能靠读源码字符串，无法断言。
   - `SCORE_SYSTEM` 的内容约束（措辞由实现方定，约束由契约钉死）：① 必须要求模型「只输出 JSON，不要任何解释文字、不要 markdown 围栏」；② 必须列出 6 个维度的 **key 与中文 label 一一对应**，且要求 key 用英文小写（因为 §2.7-#4 的归一只能容忍大小写/空白差异，不能做中英映射）；③ 必须声明每个维度的 `score` 取值范围 `0..max`（§2.4）；④ **不得**要求模型输出总分（`total` 由宿主算，见 §10-Q2）；⑤ **不得**把正文内容复述进输出（避免无谓 token 与泄漏）。

### 2.8 `versions.score` 落盘结构（客户端 IDB，裁定 Q-05）

在既有 `versions` 记录上**新增可选字段 `score`**。不新增 store。

```js
VersionScore = {
  total: number,                        // 0..100 整数
  dimensions: Array<{                   // 恒 6 项，顺序恒定
    key: string, label: string,
    score: number, max: number, weight: number,
    comment: string,                    // ≤120
  }>,
  summary: string,                      // ≤400
  suggestions: Array<{ dimension: string, text: string }>,   // 恒 3 项
  model: string,                        // 'provider/model'
  focus: string[],                      // 实际生效侧重
  scoredChars: number,
  truncated: boolean,
  scoredAt: number,                     // epoch ms，**客户端 stamp**（不是宿主给的）
}
```

| 字段 | 类型 | 必填 | 校验规则 | 空值表现 |
|---|---|---|---|---|
| `versions[].score` | `VersionScore \| undefined` | 否 | 存在时必须是上表完整结构；`undefined` = **未打分** | 读层视为「未打分」 |
| `versions[].score.scoredAt` | `number` | 是 | 客户端 `Date.now()`；**宿主不返回时间戳**，避免两端时钟不一致 | — |

**存储形态：明文，不加密**（裁定 Q-05 原文：「明文元数据，与加密的 `content` 并存」）。理由：版本时间线用 `listVersions(chapterId, {meta:true})` 读（**不解密**，`10-db.js:1344-1363`），若 `score` 加密则锁屏状态下无法显示分数。

**新增 `NW.db` 方法**

```js
NW.db.setVersionScore(versionId, score /* VersionScore | null */) : Promise<Version | undefined>
```

| 项 | 约定 |
|---|---|
| 读取方式 | **必须用 `readOne('versions', id)`（原始行），禁止用 `getVersion(id)`（已解密）**。否则会把明文写回 `content` 字段，破坏 `enc:v1:` 密文形态（既有 `saveChapterContentUnlocked` 的数据丢失守卫就是防这个，`10-db.js:1192-1218`）。 |
| 写入方式 | `writeBatch([{store:'versions', type:'put', value: Object.assign({}, raw, { score })}])`；`score === null` 时 `delete next.score`。 |
| 并发 | **必须包在 `serialise('chapter', …)` 里**（与既有 `setFinalVersion` / `deleteVersion` 一致，`10-db.js:1366-1388` / `:1391-1414`），避免与 `saveVersion` 的 50 条裁剪竞态。 |
| 失败 | `writeBatch` 返回 `false` → `throw new Error('保存评分失败')`（与既有 `setFinalVersion` 的 `throw new Error('设定定稿失败')` 一致）。**禁止**静默返回。 |
| 通知 | 成功后 `notify()`。 |
| 返回值 | `Object.assign({}, next, { content: '' })`（不解密，避免在锁屏态抛错） |

**读兼容（已核实，零改动）**：

| 读路径 | 源码 | 是否带出 `score` |
|---|---|---|
| `getVersion(id)` | `hydrateVersion` = `Object.assign({}, record, {content})`（`10-db.js:648-657`） | ✅ 自动带出，**无需改动** |
| `listVersions(chapterId, {meta:true})` | `Object.assign({}, rows[i], {content:''})`（`10-db.js:1353-1358`） | ✅ 自动带出，**无需改动** |
| `listVersions(chapterId)` | 走 `hydrateVersion` | ✅ 自动带出 |
| `dump()` / `replaceAll()` | 整行读写（`10-db.js:2131-2164` / `:2228-2252`） | ✅ 自动进 JSON 备份与恢复 |
| `deleteVersion(id)` | 删整行（`10-db.js:1391-1414`） | ✅ 分数随版本同删（**符合 Q-05**） |

**客户端前置守卫（不进宿主）**：若 `getVersion(id)` 返回的 `version.locked === true`（`hydrateVersion` 在 `openContent` 置 `flag.locked` 时打上，`10-db.js:655`），**禁止**调用 `NW.ai.score`，UI 提示「这一稿已加密且当前处于锁定状态，请先解锁」。

### 2.9 客户端 `NW.ai` 新增

```js
NW.ai.score(input)       // 裸调用，不重试。input: {provider?, model?, text, chapterTitle?, novelTitle?, focus?, signal?}
                         // → Promise<{score, model, focus, scoredChars, truncated, modelTotal}>
NW.ai.scoreSafe(input)   // 与 reviseSafe 同构：models() → withModelFallback → 失败弹 NW.askModel
                         // 成功时返回 Object.assign({}, data, { usedModel, failovers })
                         // input 额外接受 onRetry(candidate, error, index)
```

两者都走 `api('score', body, { timeoutMs: AI_TIMEOUT_MS, signal: input.signal })`。

---

## 3. F1-a · 书籍大纲（**思维导图画布**，客户端 IDB 契约，Host 无改动）

> **本节按主理人补冻裁定 Q-09 / Q-10 重写。** 大纲是**任意深度 n 叉树**（不是两级列表），呈现为思维导图画布；布局 / 连线 / 缩放平移 / 拖拽**全部自研，零第三方库**（Q-10）。**不做列表视图**——思维导图是唯一视图，避免双份界面与状态不一致。

### 3.1 store 定义

| 项 | 值 |
|---|---|
| store 名 | `outlines` |
| `keyPath` | `id` |
| 索引 | `byNovelId` → `novelId`，`unique: false` |
| 建表位置 | `onupgradeneeded` 内，`lore` 块之后（`10-db.js:249-254` 之后） |
| DB 版本 | `DB_VERSION` **5 → 6** |
| 加密 | **不加密**（大纲不含正文，与 `lore` 同策略） |

**`byNovelId` 够不够用？——够用。** 理由：
- 一本书 = 一份大纲树（基线 F1-a：「一本书一份大纲树」），读取永远是「取整本书的大纲再在内存里建树排序」，与既有 `listChapters`（`readAll` + filter + `orderChapters`，`10-db.js:843-856`）同一模式。
- **不需要 `byParentId` 索引**：建树在内存里一次 O(n) 完成（`Map<id, node>`），一本书大纲是百级节点量级，不是 2000+ 章节量级。
- **不需要 `byChapterId` 索引**：反向查找（章节 → 大纲节点）在内存里扫一遍即可；孤儿判定走 `chapters` 主键读 `readOne('chapters', chapterId)`，与 `outlines` 的索引无关。
- 复合索引 `(parentId, order)` **也不需要**：IDB 的 `getAll(key)` 只能按单一索引键取，排序无论如何都要在内存里做；加复合索引只会增加写入成本。

### 3.2 `Outline` 记录字段表（**持久化形状**）

| 字段名 | 类型 | 必填 | 校验规则 | 示例 |
|---|---|---|---|---|
| `id` | `string` | 是 | `uid('outline')` = `outline_<uuid>`；**调用方不得自带**，`createOutline` 强制覆盖 | `"outline_3f2a…"` |
| `novelId` | `string` | **必填** | `String(input.novelId \|\| '')`，空 → `createOutline` 返回 `undefined`（不抛，与既有 `createLore` 一致，`10-db.js:2060-2069`） | `"novel_9c1b…"` |
| `parentId` | `string \| null` | 否 | 缺省 `null`（= 中心主题的直接子节点 / 一级分支）。**任意深度**，不限于两级。写入时必须满足 §3.4 的三条不变量 | `"outline_7d4e…"` |
| `chapterId` | `string \| null` | 否 | 缺省 `null`（= 未绑定）。非 `null` 时**不校验章节是否存在**（允许孤儿，见 §3.5）。类型非字符串 → `null` | `"chapter_2b8f…"` |
| `title` | `string` | **必填** | `String(x).trim().slice(0, 80)`；`trim()` 后为空 → 回落 `'未命名大纲'`（与既有 `createChapter` 的 `\|\| '未命名章节'` 一致，`10-db.js:896`）。UI 应在提交前拦空 | `"第一卷 灯下"` |
| `summary` | `string` | 否 | `String(x == null ? '' : x).slice(0, 2000)`。**不 trim**（保留用户换行） | `"沈砚秋在雨夜发现账本对不上。"` |
| `order` | `number` | 是 | 整数 ≥ 0。**作用域 = 同一 `novelId` 下同一 `parentId` 的兄弟组**。组内**连续 0..n-1**（由 `moveOutline` / `deleteOutline` 重排保证，见 §3.6） | `0` |
| `collapsed` | `boolean` | 是 | **恒写键**，`cleanOutline` 输出 `data.collapsed === true`（严格布尔比较，**不用 `!!` 兜底**，避免字符串 `'false'` 被当真）。默认 `false`。读层归一：缺失 / 非布尔 → `false` | `false` |
| `createdAt` | `number` | 是 | epoch ms，`createOutline` 时 `now()`；**`updateOutline` 不得改** | `1765286400000` |
| `updatedAt` | `number` | 是 | epoch ms，每次 mutation 置 `now()` | `1765286520000` |

**新增 `cleanOutline(input)`**（照 `cleanLore` 的形状，`10-db.js:2030-2042`）：`novelId` 空 → 返回 `null`（调用方据此返回 `undefined`）；其余按上表归一。**不裁剪 `id` / `createdAt` / `updatedAt`**（这三个由 `createOutline` / `updateOutline` 各自负责，与 `createLore` 用 `Object.assign({id, createdAt, updatedAt}, clean)` 的分工一致，`10-db.js:2064`）。

**与 v0.9 的差异（`collapsed` 为什么恒写键，而 `lore.journal` 是「非空才写键」）**：
- `journal` 是**数组**，省略即空，且 `lore` 是**既有 store**，省略键是为了让既有 4 类卡的落盘形态逐字节不变（§4.3）。
- `collapsed` 是**布尔**，省略与 `false` 语义相同但形态不统一；`outlines` 是**全新 store**，没有既有行需要保持形态，恒写键让「每行都有 `collapsed`」成为可断言的不变量（L1/L2 自检可直接 `assert('collapsed' in row)`）。

### 3.3 中心主题节点是**虚拟的，不落盘**

Q-09：「中心主题节点 = 书名」。

**契约规定**：`outlines` 里**不存在**代表书名的那一行。中心主题节点由前端用 `NW.db.getNovel(novelId).title` 渲染，**不写进 `outlines`**。

推论（都是可断言的不变量）：
- **O-0**：`outlines` 中**每一行**的 `novelId` 都是一个真实存在的书 ID；**没有任何一行**的语义是「这本书本身」。
- `parentId === null` 的行 = **一级分支**（中心主题的直接子节点），不是「根」。
- 一本书可以**没有**任何 `parentId === null` 的行（空大纲），此时画布上只有中心主题节点。

**为什么不让书名也落盘成一行**：那会引入「根节点可能被删 / 可能被改名 / 可能与 `novels.title` 不同步」三种不一致来源，而中心主题的唯一真相已经在 `novels.title`。虚拟根让 `outlines` 的语义保持单一：**它只存作者自己拆出来的分支。**

### 3.4 树的三条数据不变量（**写死，违反即拒绝写入**）

| 编号 | 不变量 | 写入时如何保证 | 读时如何防御 |
|---|---|---|---|
| **O-1 无环** | 对任意行，沿 `parentId` 向上走必须在 ≤ N 步内到达 `null`（N = 该书行数）。**不存在环** | `createOutline` / `updateOutline` / `moveOutline` 在写前检查；违反 → **拒绝**（见下） | `orderOutlines` 的 `seen` 集合防无限递归（既有 `orderChapters` 同一手法，`10-db.js:828`）；环残留节点按 `outlineSort` 追加在末尾 |
| **O-2 父存在且同书** | `parentId !== null` 时，必须存在 `id === parentId` 且 `novelId` 相同的 `outlines` 行 | 同上；违反 → 拒绝 | 父不存在的行被 `orderOutlines` 归入 `leftovers` 追加在末尾（既有同款处理，`10-db.js:835-839`） |
| **O-3 非自父** | `parentId !== id` | 同上；违反 → 拒绝 | — |

**「拖进自己的子树」为什么是 O-1 的具体化**：把节点 A 拖到 A 的后代 B 之下，会让 `B.parentId` 链最终回到 A，形成环。判定方法**必须复用既有 `collectDescendants(rows, rootId)`**（`10-db.js:1079-1104`）—— 它是 store 无关的（只吃 `rows` 数组）、**自带 `seen` 防环**、返回所有后代 id（不含 rootId）：

```js
const descendants = collectDescendants(all, id);          // 全部后代 id
if (newParentId !== null && descendants.indexOf(newParentId) >= 0) return false;   // 拖进自己的子树 → 拒绝
if (newParentId === id) return false;                     // 自父 → 拒绝
```

**拒绝时的行为（硬约定）**：
- `createOutline` / `updateOutline` 返回 `undefined`（**不抛**，与既有 `updateLore` 返回 `undefined` 一致）。
- `moveOutline` 返回 **`false`**（**不抛**），前端**必须**把被拖的节点回弹到原位，并 `NW.ui.toast('不能把节点拖进它自己的分支里', 'warn')`。
- **禁止**「静默降级为 `parentId = null`」——那会把整棵子树无声地提到顶层，是一个用户看不见的数据变更。（这与 v0.9 草案里我写的「静默降级」相反，**v0.10 改为显式拒绝**，理由：思维导图的拖拽是高频操作，静默改结构会让用户的大纲在几次误拖后彻底乱掉且无从追溯。）**✅ Q16 主理人已裁定采纳（2026-12-09）：显式拒绝，v0.9 的静默降级作废。**

**只读诊断（供 L1 / L2 自检断言 O-1..O-3）**：

```js
NW.db.checkOutlines(novelId) : Promise<{
  ok: boolean,
  problems: Array<{ code: 'cycle' | 'missing-parent' | 'cross-novel-parent' | 'self-parent' | 'order-gap' | 'bad-collapsed', id: string, detail: string }>
}>
// 纯读，绝不写盘。读失败 → { ok:false, problems:[{code:'read-failed', …}] }
```

`order-gap` 指同兄弟组内 `order` 不连续（有空洞或重复）。**`checkOutlines` 只报告不修复**——修复是写操作，必须由用户在 UI 上显式触发（拖拽一次即自动重排）。

### 3.5 排序规则（任意深度，照既有 `chapters` 的算法，**复制不重构**）

```
outlineSort(a, b):
  oa = Number(a.order) || 0;  ob = Number(b.order) || 0
  if (oa !== ob) return oa - ob
  return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0)

orderOutlines(rows):                     // 与既有 orderChapters 逐字同构（10-db.js:809-841）
  roots    = rows.filter(r => r.parentId == null)
  children = group by String(r.parentId)     // 任意深度
  roots.sort(outlineSort)
  children[每个 key].sort(outlineSort)
  out = []; seen = {}
  walk(row):  if (!row || seen[row.id]) return          // seen 防环（O-1 的读时防御）
              seen[row.id] = true; out.push(row)
              for (kid of children[String(row.id)] || []) walk(kid)
  for (r of roots) walk(r)
  leftovers = rows.filter(r => !seen[r.id]).sort(outlineSort)   // 父不存在 / 环残留
  for (r of leftovers) walk(r)
  return out
```

**已核实既有 `orderChapters` 的 `walk` 本来就是递归的**（`10-db.js:827-833`），所以它**天然支持任意深度**，不是两级专用。`orderOutlines` 逐字复制即可，**不需要**为 n 叉树改算法。

**决策：复制一份 `outlineSort` / `orderOutlines`，不把 `orderChapters` 重构成通用函数。** 理由：`orderChapters` 在 2000+ 章节的热路径上（`CONTRACT.md` §5 明确要求「Must stay usable at 2000+ chapters」），并被 `verify-read-*` / `verify-shelf-detail` 等多个门禁覆盖；抽通用函数对用户零收益，却把回归面扩大到既有章节树。**登记为技术债（§10-Q9）。**

**`order` 在任意深度下如何保证同级有序（回答问题 1）**：
- **沿用 `(parentId, order)`**：`order` 的作用域是「同一 `novelId` + 同一 `parentId` 的兄弟组」，与深度无关。任意深度下每一层各自是一个兄弟组，各自连续 0..n-1。
- **不引入全局序号 / 路径字符串**（如 `'/0/2/1'`）：路径字符串在拖拽改父时要重写整棵子树的路径，200+ 节点下是 O(n) 写放大；且会让「兄弟组内连续」这个不变量无法单独断言。
- **不引入 `prevId` / `nextId` 链表**：链表让「读整棵树」从一次 `getAll` 变成多次点查，且一次写坏就断链。`order` 数组式在 IDB 里是单行自包含的，坏一行只影响一个兄弟组。

### 3.6 `moveOutline` 的完整重排规则（**回答问题 1 后半 + 问题 3**）

```js
NW.db.moveOutline(id, newParentId, orderIndex) : Promise<boolean>
```

```
1. all = await readAllStrict('outlines')            // 严格读：拖拽落盘失败必须让 UI 回弹，不能静默
2. current = all.find(r => r.id === id)
   不存在 → return false
3. newParentId 归一：null / undefined / '' → null；否则 String(newParentId)
4. 不变量检查（§3.4）：
   a. newParentId === id                                    → return false   (O-3 自父)
   b. newParentId !== null 且 all 中无此 id                   → return false   (O-2 父不存在)
   c. newParentId !== null 且该行 novelId !== current.novelId  → return false   (O-2 跨书)
   d. newParentId ∈ collectDescendants(all, id)              → return false   (O-1 成环)
5. oldParentId = current.parentId == null ? null : String(current.parentId)
6. newSiblings = all.filter(r => r.id !== id && r.novelId === current.novelId && norm(r.parentId) === newParentId)
                 .sort(outlineSort)
7. insertAt = Number.isFinite(Number(orderIndex))
              ? max(0, min(newSiblings.length, floor(Number(orderIndex))))
              : newSiblings.length                      // 缺省 = 落到末尾
8. ordered = newSiblings.slice()
   ordered.splice(insertAt, 0, { ...current, parentId: newParentId, updatedAt: now() })
9. ops = []
   ordered.forEach((row, i) => { if (Number(row.order) !== i) ops.push(put({ ...row, order: i })) })
10. if (newParentId !== oldParentId):                  // ← 既有 moveChapterUnlocked 没做这一步
      oldSiblings = all.filter(r => r.id !== id && r.novelId === current.novelId && norm(r.parentId) === oldParentId)
                       .sort(outlineSort)
      oldSiblings.forEach((row, i) => { if (Number(row.order) !== i) ops.push(put({ ...row, order: i })) })
11. if (!ops.length) return true                       // 位置没变，不写盘
12. ok = await writeBatch(ops);  if (!ok) throw new Error('移动大纲失败：IndexedDB 写入未完成' + detail)
13. notify();  return true
```

**第 10 步是与既有 `moveChapterUnlocked` 的有意差异**（已核实 `10-db.js:1047-1072` 只重排目标组，旧父组会留下 `order` 空洞，例如 `[0,1,3]`）。大纲**两组都重排**，理由：
- 「同兄弟组内 `order` 连续 0..n-1」是 §3.4 之外的可断言不变量，`checkOutlines` 的 `order-gap` 能直接查出空洞。
- 思维导图拖拽后要按 `order` 重算插入指示器；空洞会让「插到第 2 位」和「插到第 3 位」在视觉上无法区分。
- 代价：跨父拖拽多写几行（一个兄弟组，通常 < 20 行），可忽略。

**是否也给 `chapters` 补旧组重排？——本轮不补**（`chapters` 是既有功能，动了就违反「不要动其他功能」；它的空洞在功能上无害：`chapterSort` 只做数值比较，`createChapter` 用 `maxOrder + 1`）。**登记为 §10-Q17。**

**`moveOutline` 必须包在 `serialise('chapter', …)` 里。** ⚠️ **修正 v0.9**：既有 `serialise(chainKey, task)`（`10-db.js:139-147`）**只有两条链** —— `chainKey === 'settings'` 走 `settingsChain`，**其余一律落到 `chapterCreateChain`**。所以写 `serialise('outline', …)` 会静默落到 `chapterCreateChain`（能用，但语义误导）。契约统一写 **`serialise('chapter', …)`**，与 `createChapter` / `moveChapter` / `deleteVersion` 同链。后果：大纲写操作与章节创建/移动/删除**串行**。200+ 节点下一次 `moveOutline` 只写十几行，串行代价可接受。**若 Phase 3 实测拖拽卡顿，再给 `serialise` 加第三条 `outlineChain`（登记 §10-Q18）。**

**拖拽 UX 的两条数据层硬约束**：
1. **拖拽过程中不写盘。** 只有 `pointerup` 落定后调**一次** `moveOutline`。拖拽中的视觉反馈全部是前端本地状态（`dragState`）。否则一次拖拽会产生几十次 IDB 事务。
2. **拖入一个 `collapsed: true` 的节点前，前端必须先 `setOutlineCollapsed(newParentId, false)`**，否则节点落进去就看不见（父节点是折叠的），用户会以为节点丢了。`moveOutline` **不改** `collapsed`（它只改 `parentId` / `order` / `updatedAt`）——**这是前端责任，但必须在契约里写死，否则这是一个必现的「节点消失」缺陷。**

### 3.7 `collapsed` 字段（**回答问题 2**）

| 项 | 约定 |
|---|---|
| **默认值** | `false`。`createOutline` 不接受 `collapsed` 入参（新建节点一律展开） |
| **类型校验** | `cleanOutline`：`data.collapsed === true`（**严格布尔**）。`'false'` / `1` / `null` / `undefined` 一律 → `false`。读层同样归一 |
| **落盘时机** | **每次 toggle 立即落盘**，走 `NW.db.setOutlineCollapsed(id, collapsed)`（单行 `put`，一个事务）。**不批量、不延迟、不 debounce** —— 折叠是用户显式动作，延迟落盘会在「折叠后立刻关掉对话框」时丢状态 |
| **写盘量** | 一次 toggle = **1 行 put**。`notify()` 照常触发（保持订阅一致性），但前端**必须乐观更新本地 state，不得因此重新布局**（见 §3.9 性能规则） |
| **删除子树时如何清理** | **无需清理。** `deleteOutline(id)` 的语义是「连同全部子孙一起删」（`id` + `collectDescendants(all, id)` 全部进同一批 `delete`），`collapsed` 随行一起消失。⚠️ **本轮只有这一种删除语义，不做「只删节点、子节点提升到祖父」**——若将来要加，提升时子节点的 `collapsed` **必须保持原值**（它描述的是「该节点自己的子树是否隐藏」，与父节点是谁无关）。**若主理人想要「删除但保留子节点」，必须升版。**<br>**✅ Q19 裁定（2026-12-09）**：提升语义本轮不做；**但删除确认框的文案是硬要求** —— 必须用 `NW.ui.confirm(text, { danger: true })` 并写明「会连带删除所有子节点」（含数量 N），**禁止**只写「删除这个节点」。细则见 **§3.14 · U-14** |
| **孤儿 `collapsed`** | `collapsed: true` 但 `hasChildren === false`（子节点全被删了）的行**合法且无害**。前端**必须**按 `hasChildren` 决定是否渲染折叠/展开按钮（`hasChildren === false` → 不渲染按钮，节点当叶子画），**不得**只看 `collapsed` |
| **对既有功能的影响** | `outlines` 是全新 store，`collapsed` 对既有 9 个 store **零影响**。备份/恢复整行读写，自动带上 |

### 3.8 `NW.db` 新增方法签名（`outlines`）

```js
NW.db.listOutlines(novelId, options?) : Promise<Outline[]>
// options.enrich === true → 每行追加 §3.9 的派生字段组（建树 + 章节绑定）
// 读失败 → []（用 readIndex，吞错），与 listLore 一致
// 返回顺序：orderOutlines（深度优先）—— 前端据此一次 O(n) 建树，不需要自己排序
// novelId 为空 → []

NW.db.getOutline(id, options?) : Promise<Outline | undefined>
// options.enrich === true → 追加 bindState / chapter（不建树，供右侧详情面板单点刷新）
// 读失败 / 不存在 → undefined

NW.db.createOutline(novelId, { title, parentId?, chapterId?, summary? }) : Promise<Outline | undefined>
// novelId 为空 → undefined（不抛）
// parentId 违反 O-1..O-3 → undefined（不抛）
// order = max(同兄弟组 order) + 1，空组 → 0
// collapsed 恒 false（不接受入参）
// 必须 serialise('chapter', …)（防并发撞 order，与 createChapter 同理）
// 成功后 notify()

NW.db.updateOutline(id, patch) : Promise<Outline | undefined>
// patch 只接受 { title?, summary?, parentId?, chapterId? }
//   —— order 只能经 moveOutline 改；collapsed 只能经 setOutlineCollapsed 改
//   （把这两个从通用 patch 里摘出来，是为了防止「改标题顺手把 order 写坏」）
// parentId 违反 O-1..O-3 → undefined
// 记录不存在 → undefined
// 写失败 → throw new Error('保存大纲失败')（禁止静默）

NW.db.setOutlineCollapsed(id, collapsed) : Promise<Outline | undefined>
// 专用轻量写：只改 collapsed + updatedAt，单行 put
// 记录不存在 → undefined；写失败 → throw new Error('保存折叠状态失败')

NW.db.deleteOutline(id) : Promise<boolean>
// 连同 collectDescendants(all, id) 全部子孙一起删，同一批 delete
// **不删章节**（章节是正文，大纲是备忘；与 lore 同策略）
// **不进回收站**（见 §3.10 与 §10-Q5）
// 删后重排父兄弟组的 order 为 0..n-1（避免留下空洞）
// 记录不存在 → false；写失败 → throw new Error('删除大纲失败')

NW.db.moveOutline(id, newParentId, orderIndex) : Promise<boolean>
// 见 §3.6 完整算法。被拒 → false（前端回弹）；写失败 → throw

NW.db.bindOutlineChapter(id, chapterId | null) : Promise<Outline | undefined>
// 只改 chapterId；不校验章节存在性（允许孤儿，见 §3.5 关联三态）

NW.db.checkOutlines(novelId) : Promise<{ ok, problems }>
// 只读诊断，见 §3.4
```

**「生成章节」的契约**：`bindOutlineChapter` 之外，UI 调既有 `NW.db.createChapter(novelId, { title: outline.title, parentId: null })`（**既有方法，不改**），成功后 `bindOutlineChapter(outline.id, chapter.id)`。**不把 `summary` 写进章节正文**（正文是作者写的，大纲摘要不是正文）——`summary` 只留在大纲节点上。**登记为 §10-Q6 待确认。**

### 3.9 200+ 节点的返回形态与性能规则（**回答问题 4**）

**结论：一次性全量返回 + 前端一次 O(n) 建树。不分页。**

理由（逐条）：

| 理由 | 依据 |
|---|---|
| **IDB 索引不支持「按 `(parentId, order)` 分页」** | `byNovelId` 只能 `getAll(novelId)` 取回整本书的行；要在 IDB 侧排序/分页需要复合索引，而复合索引只能按最左前缀查，且**排序仍要内存做**。分页只是把一次 `getAll` 拆成 N 次事务 + 一次内存排序，净亏损 |
| **思维导图必须拿到整棵树才能布局** | 贝塞尔连线、深度对齐、折叠后的子树隐藏、拖拽命中测试都依赖完整父子关系。**局部树画不出正确的连线**（子节点会指向一个不存在的父节点坐标） |
| **数据量可忽略** | 200 节点 × 约 500 字节 ≈ 100 KB JSON；`readIndex` 是一次游标扫描，已是 O(n) |
| **既有先例** | `listChapters(novelId)` 一次返回整本书（2000+ 章节，`10-db.js:843-856`）；`listLore` 一次返回整本书的设定集 |
| **分页会引入新的不一致来源** | 分页加载中间态会出现「父节点已渲染、子节点还没到」的悬空连线，与 Q-09「避免状态不一致」的克制原则相悖 |

**`options.enrich === true` 的派生字段组**（全部在同一次 O(n) 建树里算出，**不落盘、不进备份**）：

| 字段 | 类型 | 计算规则 | 前端用途 |
|---|---|---|---|
| `children` | `Outline[]` | 直接子节点，已按 `outlineSort` 排好序 | 画布递归渲染、贝塞尔连线起点 |
| `depth` | `number` | 0 = `parentId === null`（一级分支）；否则 `父.depth + 1` | 同层按深度对齐（Q-09） |
| `hasChildren` | `boolean` | `children.length > 0` | **决定是否渲染折叠/展开按钮**（不是看 `collapsed`） |
| `descendantCount` | `number` | 子树节点数（不含自身） | 折叠时显示「+N」 |
| `visible` | `boolean` | 自身**没有任何祖先** `collapsed === true` 时为 `true`；`parentId === null` 恒为 `true` | **前端只渲染 `visible === true` 的节点**（折叠后整棵子树不渲染 → 渲染量随之下降，这是 200+ 不卡的关键） |
| `bindState` | `'unbound' \| 'bound' \| 'orphan'` | §3.5 关联三态 | 画布节点徽标 + 详情面板 |
| `chapter` | `{id,title,wordCount} \| null` | `bindState === 'bound'` 时有值 | 节点上显示章节标题与字数 |

**前端性能硬约束（契约层，写死）**：

1. **建树必须一次 O(n)**：用 `Map<id, node>` 索引父节点，**禁止** `rows.findIndex(r => r.id === node.parentId)` 这类 O(n²) 扫描。（`orderOutlines` 已返回深度优先序，前端按序 push 即可。）
2. **禁止逐节点 `useEffect`**（Q-09 明确）。节点内容用 memo 化组件或单层渲染。
3. **只在结构变化时重新布局**：`parentId` / `order` 变化 → 重排；只有 `collapsed` / `title` / `summary` / `chapterId` / `bindState` 变化 → **本地 patch 节点内容，不重算布局**。`notify()` 触发的重读要按这个规则分流。
4. **只渲染 `visible === true` 的节点**；折叠是性能手段，不只是视觉手段。
5. **拖拽中不写盘**（§3.6）、**缩放平移不写盘**（§3.11）。
6. 布局算法、曲线、缩放平移、命中测试**全部自研**（Q-10）。

### 3.10 与章节关联的三种状态（**计算态，不落盘**；Q-09 要求不变）

| 状态 | 判定 | 字段表现 | 画布上的可读文案（`NW.t`） | 可用操作（右侧详情面板） |
|---|---|---|---|---|
| **未绑定** `unbound` | `chapterId === null` | `chapterId: null`、`chapter: null`、`bindState: 'unbound'` | 「未绑定章节」 | 「生成章节」（用 `title` + `summary` 建章）、「绑定已有章节」 |
| **已绑定** `bound` | `chapterId !== null` 且 `readOne('chapters', chapterId)` 有行 | `chapterId: '<id>'`、`chapter: {id, title, wordCount}`、`bindState: 'bound'` | 显示章节标题 + 「N 字」 | 「跳到该章」、「解绑」 |
| **孤儿** `orphan` | `chapterId !== null` 且章节读不到（已删 / 在回收站） | `chapterId: '<id>'`（**保留原值**）、`chapter: null`、`bindState: 'orphan'` | **「章节已删除」+ 警示色徽标** | 「解绑」、「重新绑定」 |

**Q-09 硬要求**：「孤儿绑定」在画布上**必须显式标注**（可读文案 + 可解绑）。**禁止**把孤儿节点画成与「未绑定」一样的外观 —— 用户会误以为这条大纲从来没关联过章节。

**孤儿态的硬约定**：
- **不自动清空 `chapterId`。** 理由：自动清空会永久丢失「这条大纲原本属于哪一章」的信息，且用户无法撤销。章节从回收站恢复后，绑定**自动复活**（因为 `chapterId` 还在）。
- 「解绑」= `bindOutlineChapter(id, null)`，把 `chapterId` 置 `null`（**不删大纲节点**、**不删章节**）。

### 3.11 画布视口状态：**不落盘**（**回答问题 5**）

| 状态 | 是否落盘 | 理由 |
|---|---|---|
| 缩放倍率（0.4–2.0） | ❌ **不落盘** | 缩放是**窗口尺寸相关**的瞬时状态：同一份大纲在 1440px 与 800px 窗口下的「最佳倍率」完全不同。落盘一个绝对倍率，换窗口尺寸后会落在不合适的位置，用户会以为渲染坏了 |
| 平移偏移（pan x/y） | ❌ **不落盘** | 同上，且「初始自适应居中」是**幂等且可重算**的；刷新后回到它**不是缺陷而是正确行为** |
| 当前选中节点 | ❌ **不落盘** | 选中是「我正在看哪里」。刷新后回到「无选中」比回到一个可能已被删除的节点更安全 |
| **`collapsed`（节点折叠）** | ✅ **落盘**（Q-09 明确要求） | 折叠是**作者对大纲结构的阅读方式**，不是视口状态——「我把这条线收起来了」是内容语义的一部分。刷新后丢掉等于每次都要重新整理一遍 |

**契约推论（可断言）**：
- **`outlines` 记录上不新增任何视口字段。** §3.2 的字段表是 `outlines` 的**完整**持久化形状；前端**不得**往行里写 `zoom` / `panX` / `panY` / `selected` / `x` / `y` 之类字段（`cleanOutline` 会丢弃它们，且这类字段进备份后无法解释）。
- 节点坐标**不落盘**：布局每次由自研算法从树结构重算。理由与 `order` 不用路径字符串同源——落盘坐标会在窗口尺寸 / 字号 / 节点文本变化后全部失效，且需要一套「坐标与结构冲突时以谁为准」的额外规则。
- 缩放 / 平移 / 选中放 React state，**不进 IDB、不进 localStorage**。
- `NW.db.subscribe` 触发的大纲重读**不得重置视口**（否则折叠一次节点画面就跳回原点）。

### 3.12 DB 版本升级（`onupgradeneeded` 增量，零影响既有 9 个 store）

`DB_VERSION` 从 `5` 改为 `6`。在 `request.onupgradeneeded`（`10-db.js:212-262`）的 `lore` 块之后**追加**：

```js
// R241: 书籍大纲（思维导图）。任意深度 n 叉树，按书存；与章节是「一对多可选关联」，
// 所以 chapterId 可空，且章节被删时保留为孤儿（不自动清空）。中心主题节点（书名）
// 是虚拟的，不落盘——见契约 §3.3。
if (!db.objectStoreNames.contains('outlines')) {
  const store = db.createObjectStore('outlines', { keyPath: 'id' });
  store.createIndex('byNovelId', 'novelId', { unique: false });
}
```

**既有 9 个 `contains()` 守卫逐字不动**（`novels` / `chapters` / `versions` / `trash` / `settings` / `notes` / `marks` / `revisions` / `lore`，`10-db.js:215-254`）。

**为什么必须 +1**：IDB 规范要求 `createObjectStore` 只能在 `versionchange` 事务里调；不改版本号就无法建表。

**升级路径风险与既有兜底**：
- 既有 `onupgradeneeded` 的 `catch` 会 `request.transaction.abort()`（`10-db.js:255-261`）→ `openDb` 失败 → 整个 DB 不可用。**新增块必须放在 try 内、且只用 `contains()` + `createObjectStore` + `createIndex` 三个已在别处用过的 API**，不引入新 API。
- 既有 `request.onblocked`（`10-db.js:282-284`）注释「another tab holds an older version — keep waiting」→ 多标签页下升级会等待，**这是既有行为，不改**。**联调必须实测：开两个标签页，第二个升级后第一个是否正常 `onversionchange → db.close()`（既有 `10-db.js:266-273`）。**
- 旧库（v1..v5）升级到 v6 时，`outlines` 是空表，**不回填任何数据**。

### 3.13 备份 / 恢复 / 回收站纳入清单（逐项，已对照源码）

| 机制 | 源码位置 | 本轮是否需改 | 具体改法 |
|---|---|---|---|
| `STORES` 常量 | `10-db.js:25` | ✅ **必须改** | 追加 `'outlines'`（9 → 10 项）。⚠️ **会打断 `scripts/verify-restore.mjs` 的硬断言，见 §9.2** |
| `dump()`（JSON 全量备份） | `10-db.js:2131-2164` | ✅ **必须改** | 追加 `const outlines = await readAllStrict('outlines');` 并在返回对象里加 `outlines: outlines \|\| []`。**用 `readAllStrict`（不吞错）**，与既有 8 个桶一致——B1 约定：读失败必须让整个导出失败，不允许用不完整备份覆盖书架（`10-db.js:2132-2134`）。⚠️ `scripts/verify-data-audit.mjs:274` 用 `keys.every(key => key in snap)`，**追加 key 不打断它**（已核实）。**派生字段（`children`/`depth`/`visible`/…）是 `enrich` 的返回值，不在 `dump()` 里**——`dump()` 走 `readAllStrict`，拿到的是纯持久化行 |
| `planRestore()` | `10-db.js:2185-2217` | ❌ **不改** | 它遍历传入的 `stores` 数组，**自动**把 `outlines` 纳入决策。旧备份没有 `outlines` key → `carried:false` → **保留本地现有大纲不清空**（这正是既有 R79 语义）。⚠️ 但 `verify-restore.mjs` 的 `full` fixture 需要加 `outlines: []`，否则断言 #3 失败 |
| `replaceAll()` | `10-db.js:2228-2252` | ❌ **不改** | 同上，遍历 `plan` 自动覆盖 |
| `exportBackupJson()` / `importBackupJson()` | `30-io.js:518-552` | ❌ **不改** | 它们只包 `NW.db.dump()` / `NW.db.replaceAll()`，透传 |
| `saveBackup()` | `30-io.js:554-566` | ❌ **不改** | 同上 |
| `deleteNovel()` | `10-db.js:722-797` | ✅ **必须改** | 追加：`const allOutlines = await readAllStrict('outlines'); const outlines = allOutlines.filter(row => row && row.novelId === id);` → `trashItem.payload.outlines = outlines` + 每个 `ops.push({store:'outlines', type:'delete', key: row.id})`。**放在既有 `lore` 块之后、`revisions` 块之前**（保持既有顺序可读）。⚠️ 必须在 `writeBatch` 之前 push（与既有 `marks`/`lore`/`revisions` 同批） |
| `deleteChapter()` | `10-db.js:1106-1183` | ❌ **不改（硬约定）** | 大纲**不进**章节回收站 payload。章节被删后大纲节点变孤儿（§3.10），章节从回收站恢复后绑定自动复活。 |
| `restoreTrash()` | `10-db.js:1476-1543` | ✅ **必须改** | 追加一个**独立循环**还原 `payload.outlines`（**不要**把既有 `for (const key of ['lore', 'revisions'])` 改成 `['lore','revisions','outlines']`——`scripts/verify-no-notes.mjs` 断言该字面量在 `10-db.js` 中**恰好出现 1 次**，改数组会打断这个构建门禁，见 §9.4） |
| `emptyTrash()` | `10-db.js:1545-1552` | ❌ **不改** | 只 `clear('trash')`；大纲在 `deleteNovel` 时已随书删除 |
| `applyBooks()`（LAN 同步） | `10-db.js:2271-2420` | ❌ **不改** | 大纲**不参与 LAN 同步**：既不推送也不被对端删除。已核实 `applyBooks` 只 `put` `novels` / `chapters` / `trash`，只 `delete` `chapters` / `versions` / `marks`，**完全不碰 `lore` / `outlines`**。登记为 §10-Q8 |
| `library.mirror`（文件夹快照） | `30-io.js:771-790` / `90-app.js:2426-2449` / `lib/routes.js:920` / `lib/library.js` | ❌ **不改** | 基线 F1-a 明确「Host 无改动」。后果：**大纲不进「保存到本地目录」的快照**；从文件夹恢复时 `planRestore` 判 `carried:false` → **保留本地大纲不清空**（安全，不会丢）。登记为 §10-Q8 |
| `encryptAll` / `decryptAll` | `10-db.js` | ❌ **不改** | 大纲不含正文，**不加密**（与 `lore` 同策略） |

### 3.14 思维导图 UI 的数据层硬约束（呈现细节由前端定，但这些必须在契约里钉死）

| # | 约束 | 为什么是数据层问题 |
|---|---|---|
| U-1 | **中心主题节点 = `novels.title`，不落盘** | 见 §3.3。书名只有一个真相来源 |
| U-2 | **Esc 在标题输入框里只退出编辑，不能关掉整个对话框** | 既有 `FolioDrawer` 用 `window.addEventListener('keydown', onKey, true)` 在**捕获阶段**监听 Esc（`89-folio.js:183-192`），`NW.dialogs.Lore` 走 `modal()` 的默认关闭。大纲对话框若照抄会让「双击节点 → 改标题 → 按 Esc 退出编辑」变成**关掉整个对话框**，丢失未保存的编辑。契约要求：对话框的 Esc 处理必须先判断 `ev.target` 是否落在 `.nw-input` / `.nw-textarea` 内，落在里面则只 `blur()` 不关闭 |
| U-3 | **拖拽必须 `canvas.setPointerCapture(pointerId)`**，并在 `pointerup` / `pointercancel` / `lostpointercapture` **三个事件**上都收尾 | 画布外松手不再跟随（Q-09 明确）。只监听 `pointerup` 会在「拖出画布后松手」时残留拖拽态，此时用户下一次点击会意外移动节点 —— 而 `moveOutline` 是一次**不可撤销的写盘** |
| U-4 | **拖拽中不写盘**，`pointerup` 后调一次 `moveOutline` | 见 §3.6 |
| U-5 | **`moveOutline` 返回 `false` 时必须回弹 + toast** | 见 §3.4。静默不写盘会让节点「跳回去」而用户不知道为什么 |
| U-6 | **拖入折叠节点前先展开** | 见 §3.6 |
| U-7 | **折叠按钮按 `hasChildren` 渲染，不按 `collapsed`** | 见 §3.7 孤儿 `collapsed` |
| U-8 | **只渲染 `visible === true` 的节点** | 见 §3.9 |
| U-9 | **视口状态不落盘，`notify()` 重读不得重置视口** | 见 §3.11 |
| U-10 | **右侧「节点详情」面板与既有 `.nw-lore` 同骨架**（`280px 1fr`，`45-dialogs-css.js:649`）；窄屏堆成一列（既有 `.nw-lore` 的媒体查询 `45-dialogs-css.js:672-674`） | 基线 §4 布局要求。复用既有类名体系，不新增栅格 |
| U-11 | **不做列表视图** | Q-09 明确。双视图 = 双份状态 = 不一致来源 |
| U-12 | **孤儿绑定在画布上必须显式标注**（可读文案 + 警示色徽标 + 可解绑） | Q-09 硬要求 + §3.10 |
| U-13 | 节点宽度按文本自适应、同层按 `depth` 对齐、父子贝塞尔连线 —— **算法自研，零第三方库** | Q-09 + Q-10 |
| **U-14** | **删除节点必须弹确认框，且文案必须写明「会连带删除所有子节点」（✅ Q19 主理人补冻的硬要求，2026-12-09）** | 见下方「U-14 细则」 |

#### U-14 细则（删除确认框，Q19 硬要求）

`deleteOutline(id)` 是**不可撤销**的写盘（本轮建议**不进回收站**，见 §10-Q5，**该条尚待主理人裁定**），且语义是「连同全部子孙一起删」。因此：

1. **必须**用既有 `NW.ui.confirm(text, { title, danger: true, okText })`（`client/src/40-ui.js:424-437`，`danger` 走 `!!o.danger`，既有范例 `90-app.js:2214-2218`）。**不得**自己写确认弹层、**不得**用 `window.confirm`（`confirmAsync` 在无 `modalHost.request` 时会退回 `window.confirm`，那是既有兜底，不是可依赖路径）。
2. **文案必须写明连带删除**。`descendantCount > 0` 时，text 必须同时满足：
   - 出现「子节点」字样，且明确是「**连带/一起**删除」而不是「删除这个节点」；
   - 带上具体数量 N（`N = descendantCount`，来自 §3.9 的 `enrich` 派生字段）。
   - 推荐文案（措辞由前端定，语义由契约钉死）：`删除「{title}」？它下面的 {N} 个子节点会一起删掉，无法撤销。`
   - **禁止**只写「删除这个节点」「确定删除吗」这类不带连带语义的文案 —— 用户会以为子节点会被保留或提升。
3. **叶子节点（`descendantCount === 0`）不得出现「子节点」字样**（那是谎报，会让用户对后续真正有子节点的确认框失去警觉）。此时文案退化为「删除「{title}」？无法撤销。」，但**仍必须** `danger: true`。
4. **`danger: true` 在两种情况下都必须给**（删除一律是危险操作）。
5. **用户取消（`ok === false`）→ 不得发起任何写盘**，也不得先乐观地从画布上移除节点。
6. **`descendantCount` 的来源**：必须来自 `listOutlines(novelId, {enrich:true})` 的派生字段，**不得**用「当前画布上肉眼可见的子节点数」代替（折叠态下可见子节点数 ≠ 真实子孙数，见 §3.7 / U-7 / U-8）。
7. **验收方式（Phase 3 阻断级）**：联调必须在「有子节点」与「叶子节点」两种节点上各实测一次，截图留证；文案不满足第 2 条即判 FAIL。
8. **本条与 §10-Q19 的关系**：Q19 裁定「本轮不做『删除但保留子节点』的提升语义」，同时**补了本条硬要求**。若将来升版加入提升语义，本条必须同步改写（那时「连带删除」不再是唯一语义）。


## 4. F1-b · 人物日志（扩展既有 `lore`，裁定 Q-04）

### 4.1 `JournalEntry` 结构

**沿用基线草案，字段不做增删。** `{ id, at, chapterId, text, createdAt, updatedAt }`

| 字段名 | 类型 | 必填 | 校验规则 | 示例 |
|---|---|---|---|---|
| `id` | `string` | 是 | `uid('jrn')` = `jrn_<uuid>`；`addJournal` 强制生成，调用方不得自带 | `"jrn_5a1c…"` |
| `at` | `number` | 是 | epoch ms，**事件发生时间**（用户可改，支持「补记过去的日志」）。校验：`Number.isFinite(v) && v > 0`，否则回落 `createdAt`。**这是排序键** | `1765286400000` |
| `chapterId` | `string \| null` | 否 | 缺省 `null`。类型非字符串 → `null`。**不校验章节存在性**（允许孤儿，见 §4.4） | `"chapter_2b8f…"` |
| `text` | `string` | **必填** | `String(x).trim()`；`trim()` 后为空 → **该条丢弃**（`cleanJournal` 过滤）。长度：`slice(0, 1000)` 兜底截断；**UI 必须用 `maxLength={1000}` + 字数计数提前拦**（与 `cleanLore` 的 `body.slice(0,4000)` 同一兜底约定，`10-db.js:2040`） | `"沈砚秋在第三章末尾烧掉了账本。"` |
| `createdAt` | `number` | 是 | epoch ms，`addJournal` 时 `now()`；`updateJournal` **不得改** | `1765286400000` |
| `updatedAt` | `number` | 是 | epoch ms，每次 mutation 置 `now()` | `1765286520000` |

**为什么不改基线草案**：`at` 与 `createdAt` 分离已经覆盖了「补记」这个真实场景（写作时经常是「这一章写完了，才回头记一条上周发生的事」）；再加 `pinned` / `tags` 之类字段属于范围外扩张，且每一项都要在前端 UI 落地。**不增字段。**

### 4.2 `lore.journal` 字段

| 字段名 | 类型 | 必填 | 校验规则 | 空值表现 |
|---|---|---|---|---|
| `lore[].journal` | `JournalEntry[] \| undefined` | **否** | 仅当 `kind === 'character'` 且清洗后**非空**时才写入该键（见 §4.3）。`undefined` / 键不存在 = **无日志** | 读层 `listJournals` 归一为 `[]` |

**条数上限 `JOURNAL_LIMIT = 200`（单个人物）**：超出时 `addJournal` **抛错** `new Error('日志已满 200 条，请先删掉一些')`，**不静默丢最旧的一条**。理由：静默丢数据是错的，且用户无法察觉。UI 必须显示「N / 200」。

### 4.3 `cleanLore()` 的增量改造规则（**最关键，逐字规定**）

**现状**（`10-db.js:2030-2042`，已核实）：只返回 `{ novelId, kind, name, body }` 四个键。

**改造后**：

```js
function cleanLore(input) {
  const data = input || {};
  const novelId = String(data.novelId || '');
  const name = String(data.name == null ? '' : data.name).trim().slice(0, 80);
  if (!novelId || !name) return null;
  const kind = LORE_KINDS[String(data.kind || '')] ? String(data.kind) : 'character';
  const out = {
    novelId: novelId,
    kind: kind,
    name: name,
    body: String(data.body == null ? '' : data.body).slice(0, 4000),
  };
  // R241: 人物日志。只在 kind === 'character' 且清洗后非空时才写这个键 ——
  // 既有 place / item / note 三类卡的落盘形态逐字节不变。
  if (kind === 'character') {
    const journal = cleanJournal(data.journal);
    if (journal.length) out.journal = journal;
  }
  return out;
}
```

**`cleanJournal(input)` 规则**：

```
input 不是数组            → []
逐条 entry：
  entry 非对象            → 丢弃
  text.trim() 为空        → 丢弃
  id 缺失                 → 丢弃（不代生成，避免掩盖上游 bug）
  id 重复                 → 保留第一条，丢弃后续
归一：
  id        = String(entry.id)
  at        = Number.isFinite(Number(entry.at)) && Number(entry.at) > 0 ? Number(entry.at) : Number(entry.createdAt) || 0
  chapterId = typeof entry.chapterId === 'string' && entry.chapterId ? entry.chapterId : null
  text      = String(entry.text).trim().slice(0, 1000)
  createdAt = Number(entry.createdAt) || 0
  updatedAt = Number(entry.updatedAt) || Number(entry.createdAt) || 0
排序：at 降序 → createdAt 降序 → id 字典序（保证稳定）
截断：超过 JOURNAL_LIMIT (200) → 保留前 200 条（**只在读取/迁移路径出现；addJournal 走抛错路径**）
```

**`updateLore()` 的必需配套改动（`10-db.js:2071-2082`，已核实现状）**

现状：
```js
const current = await readOne('lore', id);
const merged = cleanLore(Object.assign({}, current, patch || {}));
const next = Object.assign({}, current, merged, { updatedAt: now() });
```

**问题**：`next` 以 `current` 为底。若 `cleanLore` 因 `kind !== 'character'` 而**不返回** `journal` 键，`Object.assign` 不会删除 `current.journal` → **把人物改成「地点」后日志仍留在盘上**（UI 不显示，但数据在，且改回人物时日志复活，与「切换 kind 会删日志」的 UI 确认语义矛盾）。

**必须追加一行**（在 `const next = …` 之后、`writeBatch` 之前）：
```js
if (!Object.prototype.hasOwnProperty.call(merged, 'journal')) delete next.journal;
```

**为什么这一行零回归**：既有 `lore` 行**根本没有 `journal` 键**，`delete next.journal` 对它们是 no-op。只有 R241 之后写入的 `kind==='character'` 且有日志的行会受影响——而那正是需要修的场景。

**读兼容（既有无 `journal` 的记录读为 `[]`）**：
- **`listLore(novelId)` 不改动**（`10-db.js:2044-2058`）。它返回原始行，`journal` 键可能不存在。既有 `NW.dialogs.Lore`（`95-dialogs.js:5545-5737`）与 `dump()` / `library.mirror` 都依赖它的返回形状 → **零改动 = 零回归**。
- 归一化放在**新增的 `NW.db.listJournals(loreId)`** 里：`Array.isArray(row.journal) ? cleanJournal(row.journal) : []`。

**切换 `kind` 的 UI 硬要求**：当 `draft.kind` 从 `'character'` 改为其它值、且 `listJournals(draft.id).length > 0` 时，**必须**先 `NW.ui.confirm('改成「地点」后，这个人的 N 条日志会一并删除。确定吗？', { danger: true })`，用户确认后才允许保存。**禁止**静默丢日志。

### 4.4 排序 / 关联章节 / 章节被删

| 项 | 约定 |
|---|---|
| **排序** | **时间倒序**（基线已定）：`at` 降序 → `createdAt` 降序 → `id` 字典序。UI 不得再排序。 |
| **单条长度** | `text` ≤ 1000 字符（写入层 `slice` 兜底 + UI `maxLength` 提前拦） |
| **条数上限** | 200 条 / 人物，超出 `addJournal` 抛错 |
| **关联章节（已绑定）** | `chapterId` 非空且 `readOne('chapters', chapterId)` 有行 → 显示章节标题 + 「跳到该章」 |
| **关联章节（未关联）** | `chapterId === null` → 显示「未关联章节」 |
| **关联章节被删** | `chapterId` 非空但章节读不到 → **保留 `chapterId` 原值**，显示「章节已删除」。**不自动清空**（同 §3.4 理由：章节从回收站恢复后关联自动复活）。用户可手动把 `chapterId` 置 `null`。 |
| **仅 `kind === 'character'` 显示日志区** | 基线 F1-b 硬要求。其它三类（`place` / `item` / `note`）**不渲染日志区、不改任何既有形态**（`NW.dialogs.Lore` 的 `nw-lore` 两栏栅格、`KIND_LABELS`、`NW.ui.seg` 类型切换器全部不动）。日志区作为**新增的一段**插在既有「记下要知道的事」`NW.ui.field` 之后、错误行之前。 |

### 4.5 `NW.db` 新增方法（`journal`）

```js
NW.db.listJournals(loreId) : Promise<JournalEntry[]>
// loreId 为空 / 记录不存在 / 读失败 → []
// 归一：cleanJournal(row.journal)，无 journal 键 → []
// 排序：时间倒序

NW.db.addJournal(loreId, { at?, chapterId?, text }) : Promise<JournalEntry | undefined>
// loreId 为空 / 记录不存在 → undefined
// text.trim() 为空 → 抛 new Error('日志内容不能为空')
// 已有条数 >= JOURNAL_LIMIT → 抛 new Error('日志已满 200 条，请先删掉一些')
// 内部：读原始行 → next = cleanJournal([...existing, entry]) → NW.db.updateLore(loreId, { journal: next })
// 成功后 notify()；返回新增的那一条

NW.db.updateJournal(loreId, entryId, patch) : Promise<JournalEntry | undefined>
// patch 只接受 { at?, chapterId?, text? }
// 记录 / 条目不存在 → undefined
// 内部同上；updatedAt = now()，createdAt 不变

NW.db.deleteJournal(loreId, entryId) : Promise<boolean>
// 条目不存在 → false
// 内部同上
```

**全部经 `updateLore(loreId, { journal })` 落盘**（不新写写入路径）。已核实：`updateLore` 的 `cleanLore(Object.assign({}, current, patch))` 会把 `patch.journal` 带进 `cleanLore`；配合 §4.3 的 `cleanLore` 改造 + `updateLore` 的 `delete next.journal` 一行，日志可正确落盘与清除。

**既有路径零回归验证**（已核实）：`95-dialogs.js:5607` 的 `NW.db.updateLore(draft.id, { name, kind, body })` **不带 `journal`** → `Object.assign({}, current, patch)` 里 `current.journal` 仍在 → `cleanLore` 保留 → 日志不丢。✓

### 4.6 `lore.journal` 的备份 / 恢复 / 回收站（**全部自动，零改动**）

| 机制 | 是否自动带上 `journal` | 依据 |
|---|---|---|
| `dump()` / `replaceAll()` | ✅ 自动 | 整行读写（`10-db.js:2149` / `:2245`） |
| `deleteNovel()` → `payload.lore` | ✅ 自动 | 整行收集（`10-db.js:767-776`） |
| `restoreTrash()` → `payload.lore` | ✅ 自动 | 整行还原（`10-db.js:1527-1534`） |
| `library.mirror` 文件夹快照 | ✅ 自动 | `30-io.js:786` 传 `lore` 数组，`handleLibraryMirror` 原样写盘 |
| `applyBooks()` LAN 同步 | ✅ 不受影响（既不推也不删） | 已核实 `applyBooks` 不碰 `lore` |

**这一点比 `outlines` 好**（`outlines` 需要改 `dump` / `deleteNovel` / `restoreTrash` 三处；`journal` 一处都不用改）。

---

## 5. F3 · 阅读页朗读播放控制（Host 无改动）

### 5.1 硬约束

- **`lib/tts.js` 不动。`handleTts`（`lib/routes.js:1171-1190`）不动。**
- 客户端对宿主的调用**完全不变**：仍然是一段一段 `NW.io.tts.speak({ engine, text, rate, voice, edgeVoice, api })` → `POST novel-writer/api/tts` → `{ audio, mime, engine }`（`CONTRACT.md` R131）。
- **暂停 / 继续 / 上一段 / 下一段 / 从头读，全部不新增任何宿主请求。**

### 5.2 状态集合

| 状态 | 判定 | 控制组 | 说明 |
|---|---|---|---|
| `idle` | `speaking === false && paused === false` | **不渲染** | 基线 F3：「未朗读（控制组不出现）」 |
| `playing` | `speaking === true && paused === false` | 渲染 | |
| `paused` | `paused === true` | 渲染 | `speaking` **仍为 `true`**（暂停不是停止，见 §5.4） |

**`error` 不是独立状态。** 朗读出错走**既有 `speakError` 通道**（`62-read.js:2327`、`:4897-4898`）：出错时 `fail()` / `u.onerror` 调 `stopSpeak()`（`62-read.js:2526-2530` / `:2639-2641`）→ `speaking=false` → 回到 `idle` + `speakError` 非空。**不新增错误状态，不改 `speakError` 的展示位置**（基线 F3 明确「朗读出错（既有 `speakError` 通道）」）。

**新增 state / ref**（`62-read.js`，`speakRef` 附近 `2346`）：

```js
const [paused, setPaused] = React.useState(false);
// speakRef.current 扩展（既有字段 gen / list / audio / url 逐字不动）：
//   pausedAt:   number   当前暂停的段下标；未暂停时 -1
//   pausedAtMs: number   暂停发生的 epoch ms；未暂停时 0
//   pausedEngine: 'system' | 'remote' | ''   暂停时生效的引擎
```

### 5.3 「当前段下标」的统一取法（**钉死，禁止另发明**）

```js
const cur = flowRef.current && flowRef.current.querySelector('.nw-read-p.is-speaking');
const at  = cur ? speechParagraphs().indexOf(cur) : -1;
```

与既有 `restartAt`（`62-read.js:2681-2694`）**逐字同算法**。`at < 0`（异常态 / 段落被过滤掉）时，暂停 / 上一段 / 下一段**一律降级为 `stopSpeak()`**，不抛错、不弹提示。

### 5.4 状态转移表

| # | from | 事件 | to | 动作（契约层） |
|---|---|---|---|---|
| T1 | `idle` | 点喇叭（`startSpeakHere`） | `playing` | **既有行为不变**（`62-read.js:2658-2678`）：从当前页第一段念起 |
| T2 | `idle` | 点「从头读」 | `playing` | `speakFrom(0)`（Q-07：从**整本书**第一段 `speechParagraphs()[0]` 念起，与 `startSpeakHere` 语义不同、并存） |
| T3 | `playing` | 点喇叭 / `stopSpeak()` | `idle` | **既有行为不变**。⚠️ `stopSpeak` **必须同时**清 `paused=false` / `pausedAt=-1` / `pausedAtMs=0` / `pausedEngine=''`（否则暂停态会残留成幽灵状态） |
| T4 | `playing` | 点「暂停」 | `paused` | 双轨暂停（§5.5） |
| T5 | `paused` | 点「继续」 | `playing` | 双轨继续（§5.5） |
| T6 | `paused` | 点喇叭 | `idle` | `stopSpeak()`（含 T3 的清理） |
| T7 | `playing` | 点「上一段」 | `playing` | `stopSpeak()` → `speakFrom(max(0, at - 1))`（**必须先 stop 再 speak**，否则 `gen` 冲突） |
| T8 | `playing` | 点「下一段」 | `playing` | `stopSpeak()` → `at + 1 >= list.length ? stopSpeak() : speakFrom(at + 1)` |
| T9 | `paused` | 点「上一段」 | `playing` | `stopSpeak()` → `speakFrom(max(0, pausedAt - 1))` |
| T10 | `paused` | 点「下一段」 | `playing` | `stopSpeak()` → `pausedAt + 1 >= list.length ? stopSpeak() : speakFrom(pausedAt + 1)` |
| T11 | `paused` | 点「从头读」 | `playing` | `stopSpeak()` → `speakFrom(0)` |
| T12 | `playing` / `paused` | 读到书末（`at >= list.length`） | `idle` | **既有 `stopSpeak()`**（`62-read.js:2534-2537` / `:2612-2615`），含 T3 清理 |
| T13 | `playing` | 换语速（`changeRate`） | `playing` | **既有 `restartAt()` 不变**（`62-read.js:2696-2702`）：重念当前段 |
| T14 | `paused` | 换语速 | `playing` | **视为「继续」**：`stopSpeak()` → `speakFrom(pausedAt)`（从暂停段重念，用新语速）。基线 F3：「切换语速/音色时既有『重念当前段』行为不变」——暂停态下「当前段」= `pausedAt` |
| T15 | `playing` / `paused` | 换引擎（`changeEngine`） | `idle` | **既有 `changeEngine` 不变**（`62-read.js:2704-2711`）：`stopSpeak()` + `setSpeakError('')`。控制组随之消失 |
| T16 | 任意 | 组件卸载 / 离开阅读页 | `idle` | **既有 unmount 清理不变**（`62-read.js:2352-2362`）：`synth.cancel()` + `gen += 1` + `list = []`。⚠️ **必须补清 `paused` 系列字段** |
| T17 | `playing` / `paused` | `speakError` 被置（`fail` / `onerror`） | `idle` | **既有 `stopSpeak()` 不变**，含 T3 清理 |

**边界硬约定**：
- **「上一段」永不 disabled**：`at - 1 < 0` 时**重念第 0 段**（不越界、不报错、不静默无反应）。`title` 说明「已经是第一段」。
- **「下一段」永不 disabled**：`at + 1 >= list.length` 时 `stopSpeak()`（回到 `idle`），与读到书末一致。
- **因此控制组不需要任何 `disabled` / `data-blocked` 状态，也不需要新增 CSS。**（基线 §4 要求「禁止静默 disabled」；这里通过「永不 disabled + 越界行为已定义」满足，且不触碰既有 `.nw-read-bar-btn:disabled` 规则，`62-read.js:267-268`。）
- **跨页**：前进 / 后退 / 从头读**必须**走既有 `speakFrom` / `speakRemote`，它们内部已有 `scrollToPage` 逻辑（`62-read.js:2540` / `:2618`）。**不新增翻页代码。**

### 5.5 Q-06 双轨暂停语义（契约层表述）

#### system 引擎（`window.speechSynthesis`）

**暂停**（`playing → paused`）：
1. `speakRef.current.pausedAt = at`（§5.3 算法；`at < 0` → 降级 `stopSpeak()`）
2. `speakRef.current.pausedAtMs = Date.now()`
3. `speakRef.current.pausedEngine = 'system'`
4. `synth.pause()`（try/catch 包裹，失败不抛）
5. `setPaused(true)`
6. **禁止** `gen += 1`、**禁止** `synth.cancel()`、**禁止** `dropAudio()`、**禁止** `setSpeaking(false)` —— 保持 `speaking === true`，`u.onend` 链不被打断

**继续**（`paused → playing`）：
```
引擎支持 resume？  typeof synth.resume === 'function' && synth.paused === true
  ├─ 否 → 兜底：stopSpeak() → speakFrom(pausedAt)      // 从 pausedAt 段重念，不丢段下标
  └─ 是 → 暂停未超 10 分钟？  (Date.now() - pausedAtMs) < 10 * 60 * 1000
            ├─ 否 → 兜底：stopSpeak() → speakFrom(pausedAt)
            └─ 是 → synth.resume()
                     setPaused(false)
                     启动 1500ms 看门狗：
                       若 1500ms 后 synth.speaking === false && synth.pending === false
                       → 判定 resume 卡死（Chromium 已知缺陷）
                       → 兜底：stopSpeak() → speakFrom(pausedAt)
```

- **「引擎不支持 resume」判据**（Q-06 原文）：`typeof synth.resume !== 'function'` 或 `!synth.paused`。
- **「暂停已超 10 分钟」**（Q-06 原文）：`Date.now() - pausedAtMs >= 600000`。
- **「resume 后无响应」看门狗**：**这是我在 Q-06 之外补的第 3 条判据**。理由：Chromium 的 `pause()/resume()` 卡死缺陷表现为「`resume()` 调用成功但此后既不 `onend` 也不发声」，只靠 10 分钟超时会让用户按了「继续」之后**白等 10 分钟**。1500ms 看门狗把它压到 1.5 秒。**登记为 §10-Q10 待主理人裁定。**
- **兜底一律是「从 `pausedAt` 段重念」**（Q-06 原文：「则从 `pausedAt` 段重念」），**不是**「从下一段继续」——重念会丢掉暂停那段的已读部分，这是可接受的代价，换来不丢段下标。

#### remote 引擎（复用 `Audio`，`speakRef.current.audio`）

**暂停**：
1. `speakRef.current.pausedAt = at`
2. `speakRef.current.pausedAtMs = Date.now()`
3. `speakRef.current.pausedEngine = 'remote'`
4. `speakRef.current.audio.pause()`（try/catch）
5. `setPaused(true)`
6. **禁止** `gen += 1` —— `gen` 不变才能让 `el.onended` 在 `play()` 恢复后继续 `play(at + 1)`（`62-read.js:2554-2556`）

**继续**：
1. `const p = audio.play()`；`setPaused(false)`
2. `if (p && typeof p.catch === 'function') p.catch(err => { setSpeakError(err.message || '音频播放失败'); stopSpeak(); })`
3. **不做 10 分钟兜底**（`Audio.pause()/play()` 可靠），**不做看门狗**。

**remote 引擎的关键前提（必须写进实现约束）**：`speakRemote` 的 `pending[]` 预取缓存是**闭包局部变量**（`62-read.js:2502`），只在 `gen` 不变时存活。因此暂停/继续**绝不能** `gen += 1`，否则恢复后会把已取到的音频重新向宿主请求一遍（违反「不新增任何宿主请求」）。

### 5.6 控制组 UI 契约

| 项 | 约定 |
|---|---|
| 容器 | 并入既有 `.nw-read-speakbar`（`62-read.js:254`：`position:relative; flex:0 0 auto; display:inline-flex; align-items:center; gap:2px`）。**不新增顶栏 / 底栏 / 新容器类**（基线 §4） |
| 渲染条件 | `speaking \|\| paused`（`idle` 时整组不渲染） |
| 顺序 | `从头读` / `上一段` / `暂停·继续` / `下一段` /（既有喇叭 = 开始·停止）/（既有小三角 = 朗读设置） |
| 按钮类名 | 一律既有 `.nw-read-bar-btn`（`62-read.js:255-268`），配 `data-narrow="1"`（22px 宽，`62-read.js:266`） |
| 图标 | ⚠️ **既有 50 个图标里没有 pause / play**（已逐个核对 `42-icons.js` 的 `PATHS`：`plus minus pencil trash child book openbook volume volumeoff doc save search filter caret chevleft chevright chevdown chevup home external gear more x check minusbox panel immersive lock unlock keyboard upload download refresh cloud folder typeset typewriter send mail journal eye clock star sparkle info warn success moon sun list`）。**建议在 `PATHS` 末尾追加 `pause` / `play` 两项**（20×20 viewBox、2…18 边界、round caps，遵循既有几何契约），既有 50 项逐字不动。**登记为 §10-Q7。** 临时替代方案：文字按钮「暂停」/「继续」。 |
| 喇叭按钮 | **语义不变**（开始 / 停止）。`aria-pressed` / `aria-label` / `title` / `data-on` 全部沿用既有（`62-read.js:4798-4805`）。**不因暂停态改变喇叭的 `data-on`**（暂停时 `speaking` 仍为 `true`，喇叭仍显示「停止朗读」） |
| 暂停·继续按钮 | `aria-pressed={paused}`；`aria-label` / `title` 在「暂停朗读」/「继续朗读」间切换 |
| `NW.t` | 全部文案走 `NW.t()` |
| 动效 | 沿用既有 `--nw-ease` / `--nw-ease-pop`；尊重「减少动态效果」（基线 §4） |
| 配色 | **只用既有 CSS 变量**；**禁止新增颜色字面量** |

---

## 6. 枚举总表（冻结候选）

### 6.1 `score` 维度 key（6 个，顺序即 `dimensions` 数组顺序）

| 序 | key | label | max | baseWeight |
|---|---|---|---|---|
| 1 | `structure` | 结构 | 100 | 20 |
| 2 | `character` | 人物 | 100 | 20 |
| 3 | `diction` | 语言 | 100 | 20 |
| 4 | `rhythm` | 节奏 | 100 | 15 |
| 5 | `dialogue` | 对话 | 100 | 15 |
| 6 | `logic` | 逻辑 | 100 | 10 |

`focus` 允许值：`'all'`（默认，等价于空）+ 上述 6 个 key 的任意逗号组合。

### 6.2 `score` 错误码

`score-empty-text` / `score-text-too-long` / `model-unavailable` / `empty-model` / `score-parse-failed` / `score-upstream-failed` / `aborted`

### 6.3 大纲绑定状态 `bindState`

`unbound` / `bound` / `orphan`（**计算态，不落盘**；Q-09 要求不变，孤儿在画布上必须显式标注）

### 6.3b 大纲树不变量诊断码（`checkOutlines().problems[].code`）

`cycle` / `missing-parent` / `cross-novel-parent` / `self-parent` / `order-gap` / `bad-collapsed` / `read-failed`

对应 §3.4 的不变量 **O-1 无环 / O-2 父存在且同书 / O-3 非自父**，以及「同兄弟组 `order` 连续 0..n-1」「`collapsed` 必须是严格布尔」。

### 6.3c 大纲不落盘的东西（负面清单，可断言）

以下**一律不得**出现在 `outlines` 记录上（`cleanOutline` 会丢弃；`checkOutlines` 的 `bad-collapsed` 同类检查可扩展）：

- 视口：`zoom` / `panX` / `panY` / `scale`（§3.11）
- 选中：`selected` / `activeId`（§3.11）
- 坐标：`x` / `y` / `width` / `height`（布局每次从树结构重算，§3.11）
- 派生：`children` / `depth` / `hasChildren` / `descendantCount` / `visible` / `bindState` / `chapter`（§3.9，仅 `enrich` 返回值）
- 第三方库概念：任何 `d3` / `cytoscape` / `js-mind` / `antv-xmind` 的字段名（Q-10）

### 6.4 朗读状态

`idle` / `playing` / `paused`（`error` 不是状态，是 `idle` + `speakError !== ''`）

### 6.5 朗读引擎

`system` / `edge` / `baidu` / `api`（**既有**，`62-read.js:4827-4832`）。暂停双轨只区分 `system` 与「非 system（remote）」。

### 6.6 `lore.kind`（既有，不改）

`character` / `place` / `item` / `note`（`LORE_KINDS`，`10-db.js:2028`）。**只有 `character` 显示日志区。**

---

## 7. 错误码全表

| `code` | 触发条件 | 前端可读提示（`NW.t`） | 可重试 | 来源 |
|---|---|---|---|---|
| `score-empty-text` | `score.text` 非字符串或 `trim()` 为空 | 「这一稿没有正文可以打分」 | ❌ | 新增 |
| `score-text-too-long` | `score.text.length > 120000` | 「正文太长（超过 12 万字），请选定单个章节的版本再打分」 | ❌ | 新增 |
| `model-unavailable` | `llm` 服务缺失 / `resolveTarget()` 返回 null | 「模型服务不可用，请先在 Harness 里登录一个模型提供方」 | ✅ | 新增（`chatOnce` / `matchJournals` 抛的是无 code 的 `Error('模型服务不可用')`，**必须由 `handleScore` 显式归一**） |
| `empty-model` | 模型回复剥围栏后为空串 | 「模型这次没有返回内容（可能是推理占满了输出预算），请重试或换一个模型」 | ✅ | **复用既有**（`routes.js:438`） |
| `score-parse-failed` | JSON 提取 / 解析失败；6 维度缺任一；任一 `comment` 空；`summary` 空；有效 `suggestions` < 3 | 「模型返回的评分格式不对，请重试或换一个模型」 | ✅ | 新增 |
| `score-upstream-failed` | 模型调用失败（网络 / 上游 4xx5xx / `chunk.type==='error'` / `finish.reason.kind==='error'`） | 「模型调用失败：<上游原文>」 | ✅ | 新增（**必须显式归一，禁止落到 `internal-error`**） |
| `aborted` | 用户取消 / 客户端超时 / 窗口关闭 | 「已取消打分」 | ✅ | **复用既有** |
| `bad-json` | 请求体不是合法 JSON | 「请求格式错误」 | ❌ | 既有（`routes.js:158`） |
| `bad-request` | 通用参数错误 | 「请求参数有误」 | ❌ | 既有（`routes.js:70`） |
| `payload-too-large` | 请求体 > 64MB | 「请求体过大」 | ❌ | 既有（`routes.js:137`） |
| `method-not-allowed` | 用 GET 调 POST 接口 | 「接口只接受 POST」 | ❌ | 既有（`routes.js:3462`） |
| `forbidden-origin` | 跨站 Origin | 「跨站请求已拒绝」 | ❌ | 既有（`routes.js:3478`） |
| `unsupported-media-type` | `Content-Type` 不是 `application/json` | 「请求必须使用 application/json」 | ❌ | 既有（`routes.js:3483`） |
| `internal-error` | 未归一化的未知异常 | 「内部错误」 | ✅ | 既有（`routes.js:194`）——**本轮新增路径不得落到这里** |
| `empty-text` | `tts.text` 为空 | 「没有可朗读的内容」 | ❌ | 既有（`routes.js:1173`），F3 不改 |
| `tts-failed` / `tts-empty-audio` / `tts-wrong-engine` | TTS 引擎失败 / 无音频 / 引擎不匹配 | 既有文案 | ✅ | 既有，F3 不改 |

**客户端侧（不进宿主）错误态**：

| 场景 | 触发条件 | 前端可读提示 | 可重试 |
|---|---|---|---|
| 版本锁定 | `getVersion(id).locked === true` | 「这一稿已加密且当前处于锁定状态，请先解锁」 | ❌ 需先解锁 |
| 版本不存在 | `getVersion(id)` 返回 `undefined` | 「这一稿已经不在了」 | ❌ |
| 保存评分失败 | `setVersionScore` 抛错 | 「评分已算出，但没能存下来：<原文>」 | ✅ |
| 大纲保存失败 | `createOutline` / `updateOutline` / `moveOutline` 抛错 | 「大纲保存失败：<原文>」 | ✅ |
| 日志已满 | `addJournal` 抛 `日志已满 200 条` | 「日志已满 200 条，请先删掉一些」 | ❌ 需先删 |
| 日志内容为空 | `addJournal` 抛 `日志内容不能为空` | 「先写点内容」 | ❌ |
| 切 kind 丢日志 | `kind` 从 `character` 改为其它且有日志 | 「改成「地点」后，这个人的 N 条日志会一并删除。确定吗？」（`NW.ui.confirm`，`danger:true`） | — |

---

## 8. 字段映射表

### 8.1 F2 · AI 打分

| 界面元素 | 契约字段 | 类型 | 空值表现 | 加载态 | 错误态 | 消费方 |
|---|---|---|---|---|---|---|
| 版本行「AI 打分」按钮 | — | — | 版本不存在 → 按钮不渲染 | — | — | `89-folio.js` `FolioDrawer.item()`（`89-folio.js:222-306`） |
| 版本行分数徽标 | `versions[].score.total` | `number` | `score` 缺失 → **不渲染徽标**（不是「0 分」） | — | — | `FolioDrawer` 列表项 |
| 打分请求中遮罩 | — | — | — | `NW.ui.spinner('正在打分…')` + 「取消」按钮（abort → `code:'aborted'`） | — | 新增打分面板 |
| 总分大数字 | `score.total` | `number` 0..100 | 不可空 | 同上 | 错误面板显示 §7 提示 | 打分面板 |
| 6 条维度条 | `score.dimensions[].score` / `.max` / `.weight` | `number` | 不可空（缺维度 = `score-parse-failed`） | 同上 | 同上 | 打分面板 |
| 维度中文名 | `score.dimensions[].label` | `string` | 不可空（宿主固定，不取模型） | — | — | 打分面板 |
| 每维一句评语 | `score.dimensions[].comment` | `string` ≤120 | 空 → `score-parse-failed` | — | — | 打分面板 |
| 总评段落 | `score.summary` | `string` ≤400 | 空 → `score-parse-failed` | — | — | 打分面板 |
| 3 条改进建议 | `score.suggestions[].text` + `.dimension` | `string` ≤160 / `string` | 条数 < 3 → `score-parse-failed`；`dimension` 为 `''` → 不显示归属标签 | — | — | 打分面板 |
| 模型署名 | `model` | `string` | 不可空 | — | — | 打分面板页脚（「由 deepseek/… 打分」） |
| 截断提示条 | `truncated` + `scoredChars` | `boolean` / `number` | `truncated === false` → **不渲染** | — | — | 打分面板顶部：「正文较长，只评了前 N 字」 |
| 「重新打分」按钮 | — | — | `score` 缺失 → 文案为「AI 打分」；存在 → 「重新打分」 | — | — | 打分面板 / 版本行 |
| 落盘 | `versions[].score`（`VersionScore`） | `object \| undefined` | `undefined` = 未打分 | `setVersionScore` 中 | 抛错 → toast「评分已算出，但没能存下来」 | `NW.db.setVersionScore` |

### 8.2 F1-a · 书籍大纲（思维导图画布）

| 界面元素 | 契约字段 | 类型 | 空值表现 | 加载态 | 错误态 | 消费方 |
|---|---|---|---|---|---|---|
| 书架书籍行菜单「书籍大纲」 | — | — | — | — | — | `50-shelf.js` 菜单（与既有「设定集」同级，`50-shelf.js:1819-1830`）→ `P.onOutline(id, title)` |
| 大纲对话框 | — | — | — | `rows == null` → `NW.ui.spinner('读取…')` | 读失败 → `rows = []` + 错误行（照 `NW.dialogs.Lore` 的 `reload()`，`95-dialogs.js:5555-5567`） | 新增 `NW.dialogs.Outline` |
| 空态 | `listOutlines()` 返回 `[]` | `Outline[]` | 画布上只有中心主题节点 + 提示「还没有分支。双击空白处或点『新建分支』开始。」 | — | — | 画布 |
| **中心主题节点（书名）** | `NW.db.getNovel(novelId).title` | `string` | **不落盘**（§3.3）；书不存在 → 不打开对话框 | — | — | 画布（虚拟根，Q-09） |
| 节点卡片（圆角，宽度自适应） | `title` + `depth` | `string` ≤80 / `number` | `title` 空 → `'未命名大纲'`（DB 层兜底） | — | 保存失败 → 错误行 | 画布节点 |
| 父子贝塞尔连线 | `children` + `parentId` | `Outline[]` / `string\|null` | `parentId === null` → 连到中心主题节点 | — | — | 画布 SVG（自研，Q-10） |
| 同层按深度对齐 | `depth` | `number` | 恒有（0 = 一级分支） | — | — | 自研布局算法 |
| **折叠 / 展开按钮** | `hasChildren` + `collapsed` | `boolean` / `boolean` | **`hasChildren === false` → 按钮不渲染**（不是看 `collapsed`，§3.7） | — | — | 画布节点 |
| 折叠后的「+N」 | `descendantCount` | `number` | `collapsed === false` → 不显示 | — | — | 画布节点 |
| **隐藏整棵子树** | `visible` | `boolean` | `visible === false` → **节点与连线都不渲染**（性能手段，§3.9） | — | — | 画布渲染循环 |
| 节点标题编辑（双击进入） | `updateOutline(id, {title})` | — | — | `busy` | 抛错 → 错误行 | 画布节点 / 详情面板 |
| **Esc 在标题输入框里** | — | — | **只 `blur()` 退出编辑，不关对话框**（U-2） | — | — | 对话框 Esc 处理 |
| 节点摘要（右侧详情面板） | `summary` | `string` ≤2000 | `''` → 不显示空行 | — | — | 详情面板 |
| 绑定状态徽标 | `bindState` + `chapter` | `string` / `object\|null` | `unbound` → 「未绑定章节」；**`orphan` → 「章节已删除」+ 警示色**（Q-09 硬要求，U-12） | — | — | 画布节点 + 详情面板 |
| 已绑定章节标题 + 字数 | `chapter.title` / `chapter.wordCount` | `string` / `number` | `chapter === null` → 不显示 | — | — | 画布节点 + 详情面板 |
| 「跳到该章」 | `chapter.id` | `string` | `chapter === null` → 按钮不渲染 | — | — | 详情面板 |
| 「生成章节」 | `title` + `summary` → `NW.db.createChapter`（**`summary` 不进正文**，§10-Q6） | — | `unbound` / `orphan` 时可点 | `busy` | 抛错 → 错误行 | 详情面板 |
| 「绑定已有章节」 | `bindOutlineChapter(id, chapterId)` | — | `unbound` / `orphan` 时可点 | `busy` | — | 详情面板 |
| 「解绑」 | `bindOutlineChapter(id, null)` | — | `bound` / `orphan` 时可点 | `busy` | — | 详情面板 |
| 「删除节点」 | `deleteOutline(id)`（连子树一起删） | — | — | `busy` | 抛错 → 错误行；**必须 `NW.ui.confirm(text, { danger: true })`，且 `descendantCount > 0` 时文案必须写明「会连带删除所有子节点」并带数量 N；`descendantCount === 0` 时不得出现「子节点」字样**（**§3.14 · U-14 硬要求**，Phase 3 阻断级验收） | 详情面板 |
| **拖拽改父子 / 同级顺序** | `moveOutline(id, newParentId, orderIndex)` | `Promise<boolean>` | — | 拖拽中**不写盘**（U-4） | **返回 `false` → 节点回弹 + toast「不能把节点拖进它自己的分支里」**；抛错 → toast「移动大纲失败」+ 回弹 | 画布 |
| 拖入折叠节点 | 先 `setOutlineCollapsed(newParentId, false)` | — | — | — | **漏做这一步 = 节点落进去就看不见**（U-6） | 画布 |
| 滚轮缩放 0.4–2.0 / 拖拽平移 | **无契约字段**（不落盘，§3.11） | — | 初始自适应居中 | — | — | 画布 React state |
| 当前选中节点 | **无契约字段**（不落盘，§3.11） | — | 刷新后回到「无选中」 | — | — | 画布 React state |
| 数据自检（联调用，不在 UI） | `checkOutlines(novelId)` | `{ok, problems[]}` | — | — | `ok === false` → L1/L2 自检 FAIL | `scripts/verify-r241-*.mjs` |

### 8.3 F1-b · 人物日志

| 界面元素 | 契约字段 | 类型 | 空值表现 | 加载态 | 错误态 | 消费方 |
|---|---|---|---|---|---|---|
| 日志区（**仅 `kind==='character'`**） | `lore[].kind` | `string` | 其它 kind → **整区不渲染** | — | — | `NW.dialogs.Lore` 编辑区（`95-dialogs.js:5679-5723`） |
| 日志空态 | `listJournals(loreId)` 返回 `[]` | `JournalEntry[]` | 「还没有日志。记下这个人在第几章做了什么。」 | `NW.ui.spinner('读取…')` | 读失败 → `[]` + 错误行 | 日志区 |
| 日志条数 | `listJournals().length` / `JOURNAL_LIMIT` | `number` / `200` | 0 → 空态 | — | `>= 200` → 新增按钮 `data-blocked` + `title` 说明原因（基线 §4「禁止静默 disabled」） | 日志区头部「N / 200」 |
| 日志时间 | `at` | `number`（epoch ms） | 不可空（非法回落 `createdAt`） | — | — | 日志条 |
| 日志正文 | `text` | `string` ≤1000 | 空 → 该条被 `cleanJournal` 丢弃 | — | — | 日志条 / 编辑框（`maxLength={1000}` + 计数） |
| 关联章节标题 | `chapterId` → `readOne('chapters', chapterId).title` | `string` | `chapterId === null` → 「未关联章节」；章节读不到 → 「章节已删除」 | — | — | 日志条 |
| 「跳到该章」 | `chapterId` | `string\|null` | `null` / 孤儿 → 按钮不渲染 | — | — | 日志条 |
| 新增 / 编辑 / 删除 | `addJournal` / `updateJournal` / `deleteJournal` | — | — | `busy` | 抛错 → 错误行（照既有 `save()` 的 `setError(errText(err,'保存失败'))`，`95-dialogs.js:5614-5618`） | 日志区 |
| 切换 `kind` 确认 | `listJournals().length` | `number` | 0 → 不弹确认 | — | — | `NW.ui.seg` 的 `onChange`（`95-dialogs.js:5692-5705`） |

### 8.4 F3 · 朗读控制

| 界面元素 | 契约字段 | 类型 | 空值表现 | 加载态 | 错误态 | 消费方 |
|---|---|---|---|---|---|---|
| 控制组容器 | `speaking \|\| paused` | `boolean` | `idle` → **整组不渲染** | — | — | `.nw-read-speakbar`（`62-read.js:4791-4819`） |
| 「从头读」 | `speakFrom(0)` | — | `speechParagraphs()` 为 `[]` → 既有 `startSpeakHere` 同样静默返回；「从头读」同样静默不开始 | — | — | 控制组 |
| 「上一段」 | `at`（§5.3） | `number` | `at < 0` → 降级 `stopSpeak()`；`at === 0` → 重念第 0 段，`title`「已经是第一段」 | — | — | 控制组 |
| 「暂停 / 继续」 | `paused` / `pausedAt` / `pausedAtMs` / `pausedEngine` | `boolean` / `number` / `number` / `string` | 未暂停 → `pausedAt = -1` | — | system resume 卡死 → 兜底重念（**不弹错误**）；remote `play()` reject → `setSpeakError` + `stopSpeak()`（既有通道） | 控制组 |
| 「下一段」 | `at` | `number` | `at + 1 >= list.length` → `stopSpeak()` | — | — | 控制组 |
| 喇叭（既有） | `speaking` | `boolean` | — | — | `speakError`（既有，`62-read.js:4897-4898`） | **语义不变** |
| 朗读设置小三角（既有） | `speakMenu` | `boolean` | — | — | — | **不变** |

---

## 9. 向后兼容与「不动其他功能」逐条影响面分析

### 9.0 F1-a 思维导图化（v0.10 新增，Q-09 / Q-10）专项影响面

| 改动 | 对既有功能的影响 | 风险等级 | 缓解 / 联调必测 |
|---|---|---|---|
| `parentId` 树从「两级」放宽为「任意深度」 | **对既有功能零影响**（`outlines` 是全新 store）。已核实既有 `orderChapters` 的 `walk` **本来就是递归的**（`10-db.js:827-833`），天然支持任意深度，不是两级专用 → `orderOutlines` 逐字复制即可，**不需要**改 `orderChapters` | **无** | 联调实测：建 4 层树，`orderOutlines` 输出深度优先序正确；`checkOutlines().ok === true` |
| 新增落盘字段 `collapsed` | 全新 store 的新字段，对既有 9 个 store **零影响**。备份整行读写自动带上 | **无** | 联调实测：折叠 → 刷新 → 仍折叠；折叠状态进 JSON 备份并能恢复 |
| **不变量 O-1/O-2/O-3 + `moveOutline` 拒绝写盘** | 全新 store 内的写时校验，不触碰任何既有写入路径 | **低** | **联调必测 4 条**：① 把节点拖进自己的子树 → 返回 `false` + 节点回弹 + toast；② 把节点拖成自己的父 → `false`；③ 拖到不存在的父 id → `false`；④ 拖到另一本书的节点下 → `false`。四条之后 `checkOutlines().ok` 必须仍为 `true` |
| **`moveOutline` 返回值由 `Promise<void>` 改为 `Promise<boolean>`** | 全新方法，无既有调用方 | **无** | 前端必须处理 `false`（回弹），**不得**只 catch 异常 |
| `moveOutline` **两组都重排** `order`（与既有 `moveChapterUnlocked` 有意差异） | 只影响 `outlines`（新 store）。**不改 `chapters`** → 既有章节树行为逐字不变 | **无** | `checkOutlines()` 不得报 `order-gap`；既有 `verify-shelf-detail` / `verify-read-*` 全绿 |
| `updateOutline` 的 `patch` **不再接受 `order` / `collapsed`** | 全新方法 | **无** | 前端必须改用 `moveOutline` / `setOutlineCollapsed`；`updateOutline` 收到这两个键时**静默忽略**（不抛） |
| 新增只读 `checkOutlines` | 纯读，不写盘，对既有功能零影响 | **无** | L1/L2 自检用它断言 O-1..O-3 |
| `serialise('chapter', …)`（**修正 v0.9 的 `serialise('outline')`**） | 既有 `serialise(chainKey, task)`（`10-db.js:139-147`）**只有 `settings` 与 `chapterCreateChain` 两条链**，非 `settings` 一律落到 `chapterCreateChain`。写 `'outline'` 会静默落到同一条链（能用但误导）→ 契约统一写 `'chapter'` | **低** | **不改 `serialise` 本身**（零改动）。后果：大纲写操作与章节创建/移动/删除串行。200+ 节点下一次 `moveOutline` 只写十几行，代价可接受。若 Phase 3 实测拖拽卡顿再加第三条链（§10-Q18） |
| **不引入任何第三方布局库**（Q-10） | 零依赖约束与基线 Q-08 一致；`package.json` 的 `dependencies` / `devDependencies` **一个字都不动** | **无** | 联调核对：`git diff package.json` 为空；`node_modules` 无新增 |
| **视口状态不落盘**（§3.11） | 不新增任何字段；对既有功能零影响 | **无** | 联调实测：缩放 + 平移 + 选中后刷新 → 回到自适应居中 + 无选中（**这是契约规定的行为，不是缺陷**） |
| `listOutlines` 全量返回（不分页） | 与既有 `listChapters`（一次返回 2000+ 章节）同模式 | **低** | 联调实测：200+ 节点下 `listOutlines(novelId, {enrich:true})` 耗时与内存；画布交互不卡 |
| **画布自研交互的既有门禁** | 新增 `NW.dialogs.Outline` 会被 `scripts/verify-dialog-kinds.mjs` 检查（`openDialog('outline')` 必须有 `NW.dialogs.Outline`）；`62-read.js` 不涉及 | **低** | 联调跑 `verify-dialog-kinds.mjs` + `verify-all.mjs` |
| **Esc 语义（U-2）** | 与既有 `FolioDrawer`（捕获阶段监听 Esc，`89-folio.js:183-192`）和 `NW.dialogs.Lore`（`modal()` 默认关闭）**行为不同** —— 这是**新对话框的有意设计**，不改既有对话框 | **低** | 联调必测：双击节点 → 改标题 → 按 Esc → **只退出编辑，对话框不关**；焦点不在输入框时按 Esc → 关闭对话框 |

### 9.1 `cleanLore` / `updateLore`（**F1-b 最高风险点**）

| 改动 | 对既有功能的影响 | 风险等级 | 缓解 |
|---|---|---|---|
| `cleanLore` 追加 `if (kind === 'character') { … out.journal = … }` | ① 既有 4 类卡的返回对象**只在 `kind==='character'` 且日志非空时**多一个 `journal` 键。② `place` / `item` / `note` 三类的落盘形态**逐字节不变**（键集合仍是 `{novelId,kind,name,body}`）。③ `createLore` 的 `Object.assign({id,createdAt,updatedAt}, clean)` 形态不变。 | **低** | 建议加一条断言：`kind !== 'character'` 时 `cleanLore` 的返回**不含** `journal` 键（自检项） |
| `updateLore` 追加 `if (!hasOwnProperty(merged,'journal')) delete next.journal;` | ① 既有 `lore` 行**没有** `journal` 键 → `delete` 是 no-op → **零影响**。② 只影响 R241 之后写入的 `character` 行。 | **低** | 联调必须实测：老库（v5，无 `journal`）上打开设定集 → 改名字 → 保存 → 读回，字段集与改动前完全一致 |
| 既有 `95-dialogs.js:5607` 的 `updateLore(id, {name, kind, body})`（不带 `journal`） | `Object.assign({}, current, patch)` 里 `current.journal` 仍在 → `cleanLore` 保留 → **日志不丢** ✓ | **无** | 已推演确认 |
| 切换 `kind`（character → place）会丢日志 | **新引入的数据丢失路径** | **中** | **UI 必须弹 `NW.ui.confirm`**（§4.3）。这是前端责任，写进契约 |
| `listLore` 不改 | 既有 Lore 对话框、`dump()`、`library.mirror`、`deleteNovel`、`restoreTrash` 全部零影响 | **无** | 归一化放在新增的 `listJournals` 里 |

### 9.2 `DB_VERSION` 5 → 6 与 `STORES` 9 → 10（**会打断构建门禁，必须协同**）

| 改动 | 影响 | 风险等级 | 必须同步的动作 |
|---|---|---|---|
| `DB_VERSION = 6` | ① 触发 `onupgradeneeded`；既有 9 个 `contains()` 守卫逐字不动 → 旧库原地升级、既有行不动。② 多标签页下 `onblocked` 等待（既有行为）。③ `onupgradeneeded` 的 `catch` 会 abort 整个升级 → **新增块只能用 `contains` / `createObjectStore` / `createIndex`** | **中** | 联调必须实测：v5 库 → v6 升级 → 9 个既有 store 数据完好；两标签页并发升级 |
| `STORES` 追加 `'outlines'` | ✅ **已解决（2026-12-09，主理人裁定 + 联调已落地）**。`scripts/verify-restore.mjs` 的 `STORES.length !== 9` 硬断言已改为「`STORES` 必须是无重复数组且包含既有 9 个 legacy store」（`LEGACY_STORES` + `Set` 查重），`full` fixture 已追加 `outlines: []`，并新增了「旧快照缺大纲 → 保留」断言。**`npm run build` 不再因本轮改动失败** | **已解除** | ✅ **Q1 残留缺口已裁定（2026-12-09）**：**保留联调的 `PLANNED` 并集写法**（不改 `verify-restore.mjs` 现有实现），但**两条断言必须由前端在把 `outlines` 加进 `STORES` 的同一笔改动里落地**：① `NW.db.STORES.includes('outlines') === true`；② `Object.keys(await NW.db.dump())` 含 `'outlines'`。**Phase 3 复验为阻断级检查项**（§12.2 第 5 条）。<br>⚠️ **不允许分两笔做** —— 分两笔就存在一个「门禁全绿但备份恢复缺大纲」的中间态：并集写法下，忘了加 `STORES` 时门禁不会 FAIL（`planRestore` 只是拿不到那一行，`.carried` 为 `undefined`，读起来像通过），`replaceAll` 因此既不清也不写 `outlines` → 不丢数据，但**备份里的大纲永远恢复不回来** |
| `dump()` 追加 `outlines` | ① `verify-data-audit.mjs:274` 用 `keys.every(key => key in snap)`（8 个 key）→ **追加 key 不打断** ✓（已核实）。② `dump()` 用 `readAllStrict` → 若 `outlines` store 读失败，**整个导出失败**（B1 语义，正确）。③ 备份 JSON 体积增加（大纲是小数据，可忽略） | **低** | 已核实无门禁冲突。✅ **Q1 裁定要求**：`Object.keys(await NW.db.dump())` 必须包含 `'outlines'` 这条断言**与上一行的 `STORES` 断言在同一笔改动里落地** |
| `planRestore` / `replaceAll` 不改 | 旧备份无 `outlines` key → `carried:false` → **保留本地大纲不清空**（R79 语义）✓ | **无** | 已有「旧快照缺大纲 → 保留」断言（`verify-restore.mjs:119-122`） |
| `scripts/verify-data-audit.mjs` 的 `DB_STORES`（`:63`，本地 9 项常量） | 它**不读** `NW.db.STORES`，用自己的常量调 `planRestore` → **不被打断** ✓（已核实） | **无** | — |

### 9.3 备份 / 恢复

| 路径 | 影响 | 风险 |
|---|---|---|
| JSON 全量备份（`exportBackupJson` → `dump()`） | `outlines` 与 `lore.journal` 都进备份 ✓ | 低 |
| 恢复（`importBackupJson` → `replaceAll`） | 新备份含 `outlines` → 整库替换语义不变；旧备份缺 `outlines` → 保留本地 ✓ | 低 |
| 文件夹快照（`library.mirror`） | `lore.journal` **自动**随行 ✓；`outlines` **不进**（Host 无改动，基线 F1-a）→ 从文件夹恢复时大纲**保留本地不清空**（安全，不丢数据，但换机器时带不过去） | **中（功能缺口，非回归）**；登记 §10-Q8 |
| `saveBackup`（`30-io.js:554`） | 透传 `dump()` ✓ | 无 |

### 9.4 回收站

| 改动 | 影响 | 风险 | 缓解 |
|---|---|---|---|
| `deleteNovel` 追加 `outlines` 收集 + 删除 | ① 既有 `payload` 结构**只多一个 `outlines` 键**，`novel` / `chapters` / `versions` / `marks` / `lore` / `revisions` 逐字不动。② `verify-data-audit.mjs` 的 `testDeletes`（`deleteNovel` 写失败抛错）仍成立（多几个 op 不影响 `writeBatch` 失败路径）。③ 删书后大纲不再残留成孤儿行（**这是修复，不是回归**——不加这段会留下 `novelId` 指向已删书的孤儿大纲） | **中** | 联调必须实测：删书 → 回收站 → 撤销 → 大纲完整回来；清空回收站 → 大纲已随书删除 |
| `restoreTrash` 追加**独立循环**还原 `payload.outlines` | ⚠️ **不能**改既有 `for (const key of ['lore', 'revisions'])` 的数组字面量——`scripts/verify-no-notes.mjs` 断言 `countOf(db, "for (const key of ['lore', 'revisions'])") === 1`（该脚本第 68 行），改数组会 FAIL → 构建门禁失败 | **高（若改错）** | **必须新增独立循环**，例如 `for (const key of ['outlines']) { … }`。既有循环逐字不动 |
| `deleteChapter` **不**带 `outlines` | 章节删除后大纲节点变孤儿（**设计如此**，§3.4）；章节从回收站恢复后绑定自动复活 | **无（设计）** | 前端必须显式渲染孤儿态，不得静默显示成「未绑定」 |
| `emptyTrash` 不改 | 只 `clear('trash')`；大纲已在 `deleteNovel` 时删除 | **无** | — |
| `verify-no-notes.mjs` 的其它断言 | `!/store: 'notes'/.test(db)`、`!/notes: notes \|\| \[\]/.test(db)`、`!/listNotes\|createNote\|…/.test(db)` —— 本轮**不得**出现 `store: 'notes'` / `notes: notes \|\| []` / `listNotes` 等字样。`outlines` / `journal` 不命中这些正则 ✓ | **无** | 联调跑 `verify-no-notes.mjs` 复核 |

### 9.5 `versions.score`

| 路径 | 影响 | 风险 |
|---|---|---|
| `hydrateVersion` / `listVersions` / `getVersion` | 都是 `Object.assign({}, record, …)` → `score` 自动带出，**零改动** ✓ | 无 |
| `saveVersion` 的 50 条自动快照裁剪 | 只裁 `kind !== 'final'` 的自动快照（`10-db.js:1322-1334`）。给自动快照打的分会随版本一起被裁掉（版本都没了，分数也不该留）。**final 版本永不裁剪** → final 的分数永久保留 ✓ | 低（符合预期） |
| `deleteVersion` | 删整行 → 分数同删 ✓（**符合 Q-05**） | 无 |
| `setFinalVersion` / `listChaptersForOutput` / 导出 | 不读 `score` → **零影响** ✓ | 无 |
| `applyBooks`（LAN 同步） | 已核实：`applyBooks` **只 `delete` versions，从不 `put` versions**（`10-db.js:2383-2388`）→ **`score` 不会被对端覆盖** ✓。但对端删章节时本地版本连同分数一起删 | 低 |
| 加密 | `score` **明文**（Q-05）。`setVersionScore` **必须用 `readOne`（原始行）而非 `getVersion`（已解密）**，否则会把明文写回 `content` → 破坏 `enc:v1:` 密文形态 | **高（若实现错）**；契约 §2.8 已写死；L2 selftest 必须断言：加密开启时打分落盘后 `versions.content` 仍是 `enc:v1:` 前缀 |

### 9.6 F2 `score` 路由

| 路径 | 影响 | 风险 |
|---|---|---|
| `lib/routes.js` 新增 `case 'score':` + `handleScore()` | `dispatch` 的 switch 新增一个 case，**不改动任何既有 case**。`createHandler` / `registerRoutes` / `errorEnvelope` / `sendJson` 全部不动 | 低 |
| `lib/ai.js` 新增 `scoreChapter` + `parseScoreJson` + 常量 | **不改动任何既有函数**（`chatOnce` / `streamText` / `stripFences` / `resolveTarget` / `withSystem` / `parseAdviceJson` / `parseMatchJson` / `matchJournals` 全部只读不改）。新增导出不影响既有 import | 低 |
| `lib/lansync-server.js` | **不动**。它有自己独立的路径白名单（只有 `/nw/v1/ai/proofread` 与 `/nw/v1/ai/revise`，`lansync-server.js:310`）→ `score` **不会**暴露到 LAN 手机端 | 低（登记 §10-Q3） |
| `scripts/verify-host.mjs` | 它 import `lib/routes.js` 的 `registerRoutes` / `createHandler` 等并用假 LLM 跑全 HTTP 路径。新增 case 不破坏既有断言；**建议联调在 `verify-r241-host.mjs` 里单独覆盖 `score`** | 低 |
| 模型花费 | 新增一条 AI 调用路径。用户点一次打一次分（可取消）。`AI_MAX_CHARS` 之类的 LAN 花费上限**不适用于**这条路由（LAN 未暴露） | 低 |

### 9.7 F3 朗读控制

| 路径 | 影响 | 风险 |
|---|---|---|
| `62-read.js` 新增 `paused` state + `pausedAt` / `pausedAtMs` / `pausedEngine` + 4 个回调 + 控制组 JSX | ① 既有 `speakRef.current` 的 `gen` / `list` / `audio` / `url` **逐字不动**。② `stopSpeak` **必须**补清 `paused` 系列字段（否则 T3/T16 会留幽灵态）——这是**对既有函数的追加清理**，不改其既有行为。③ 既有喇叭按钮、设置小三角、`speakMenu`、`startSpeakHere`、`restartAt`、`changeRate`、`changeEngine`、`speakFrom`、`speakRemote`、`speechParagraphs` **行为全部不变** | **中** |
| 既有门禁 | `verify-read-tts.mjs` / `verify-read-audit.mjs` / `verify-read-nav.mjs` / `verify-read-spread.mjs` / `verify-read-entry.mjs` / `verify-read-book.mjs` 全部覆盖 `62-read.js` → **联调必须全绿** | 中 |
| `lib/tts.js` / `handleTts` | **不动** ✓ | 无 |
| 宿主请求量 | 暂停 / 继续 / 前进 / 后退 / 从头读 **不新增任何 `tts` 请求**。⚠️ 前提：remote 引擎暂停时**不得** `gen += 1`（否则 `pending[]` 闭包缓存失效，会重新向宿主要一遍音频） | **高（若实现错）**；契约 §5.5 已写死；L3 探针必须断言「暂停→继续」期间宿主 `tts` 请求数不变 |
| `42-icons.js` 追加 `pause` / `play` | 既有 50 个 `PATHS` 条目逐字不动，`NW.icon` 对未知名「画 nothing 而不抛」（`42-icons.js:24-25`）→ 零回归 | 低；登记 §10-Q7 |

### 9.8 全局「不动其他功能」自检项（联调执行）

1. `npm run build` 退出码 0（**前提：`verify-restore.mjs` 已按 §9.2 更新**）
2. `node scripts/verify-all.mjs` 无新增 FAIL（既有 40+ 脚本）
3. 既有 9 个 store 的记录在 v5 → v6 升级后逐字段不变
4. 既有 4 类 `lore` 卡在老库上「打开 → 改名 → 保存 → 读回」字段集不变
5. 既有 `NW.dialogs.Lore` 的两栏栅格、`KIND_LABELS`、类型切换器渲染不变
6. 既有喇叭按钮语义、`speakError` 展示位置、朗读设置菜单不变
7. 既有版本抽屉的「定为付印 / 对比当前 / 恢复 / 删除」四个按钮行为不变
8. 改动前产物 SHA-256（基线 §1）与改动后对比：`lib/routes.js` / `lib/ai.js` / `client/src/10-db.js` / `62-read.js` / `89-folio.js` / `90-app.js` / `95-dialogs.js` / `client/client.js` 必然变化（这是本轮改动本身），但 `index.js` / `lib/tts.js` / `lib/library.js` / `lib/lansync-server.js` / `cordis.patch.yml` / `package.json` 的 SHA-256 **必须与基线完全一致**

---

## 10. 遗留 / 待裁决问题清单（交主理人）

> **状态总览（v0.11）**：**已裁定** —— Q1（含残留缺口）、Q4、Q16、Q17、Q18、Q19、Q20、Q21、Q22（登记既有缺陷，本轮不修）。**待裁定（非阻断，均已给建议）** —— Q2、Q3、Q5、Q6、Q7、Q8、Q9、Q10、Q11、Q12、Q13、Q14、Q15。
> **无阻断项。** Q1 与 Q4 的阻断均已在 2026-12-09 解除。

| # | 问题 | 我的建议 | 理由 | 影响面 |
|---|---|---|---|---|
| **Q1** | ✅ **已裁定（2026-12-09）· 残留缺口已裁**。`verify-restore.mjs` 的 `STORES.length !== 9` 硬断言已改为 `LEGACY_STORES` 包含性 + `Set` 查重，`full` fixture 已加 `outlines: []`，已补「旧快照缺大纲 → 保留」断言。**`npm run build` 不再因本轮改动失败。**<br>**残留缺口**：裁定第 2 条是「新增断言：`STORES` 含 `outlines`」，但落地实现改用了 `PLANNED = STORES.includes('outlines') ? STORES : STORES.concat(['outlines'])` 的并集方案。**后果：实现方若忘了把 `outlines` 加进 `STORES`，门禁不会 FAIL** —— `planRestore` 拿不到那一行，`.carried` 是 `undefined`，读起来像通过；`replaceAll` 因此既不清也不写 `outlines`，**不丢数据，但备份里的大纲永远恢复不回来** | **补一条独立断言**：`NW.db.STORES.includes('outlines')` 必须为真，且 `Object.keys(await NW.db.dump())` 必须包含 `'outlines'` | 并集方案让门禁在「加 store 之前」和「之后」都能跑，是合理的取舍；但它把「`STORES` 漏了 `outlines`」这个真实故障从门禁里漏掉了。这条故障的后果是**静默的备份/恢复功能缺失**，正是 `verify-restore.mjs` 存在的理由 | ✅ **主理人裁定（2026-12-09）**：**保留联调的并集写法**（不改 `verify-restore.mjs` 的现有实现），但**两条断言必须由前端在把 `outlines` 加进 `STORES` 的同一笔改动里落地**：<br>① `NW.db.STORES.includes('outlines') === true`；<br>② `Object.keys(await NW.db.dump())` 包含 `'outlines'`。<br>**Phase 3 复验列为阻断级检查项**（§12.2 第 5 条）。**不允许「先加 store、后补断言」分两笔做** —— 分两笔就存在一个「门禁全绿但备份恢复缺大纲」的中间态 |
| **Q2** | `score.total` 是宿主按 6 维度加权算出的，还是必须逐字采用模型自报值？ | **宿主加权计算**（`modelTotal` 同时回传供对拍） | 模型自报总分与维度分经常互相矛盾；一个「维度均分 60 却报总分 85」的卡片会摧毁用户对分数的信任。**这仍然 100% 来自真实模型调用**（6 个维度分全是模型给的），不是本地启发式兜底 | 若裁定改为「逐字采用模型值」，`total` 与 `dimensions` 可能不一致，UI 需要额外处理矛盾态 |
| **Q3** | `score` 是否要暴露到 LAN 手机端（`/nw/v1/ai/score`）？ | **本轮不暴露** | 基线 F2 只要求 Web 端入口；`lib/lansync-server.js` 有独立的路径白名单与 `AI_MAX_CHARS` 花费上限，加一条要同时设计花费控制。LAN 端无「选定版本」的概念（版本抽屉是 Web 端 UI） | 不影响本轮交付 |
| **Q4** | ✅ **已裁定（2026-12-09）· 阻断解除**。`scoreChapter` 用 `chatOnce` 还是直接 `streamText` + `withSystem`？ | **直接 `streamText` + `withSystem`，照 `revise` 的写法（不是照 `matchJournals`），且必须传 `sessionId`** | 已核实 `chatOnce` 的 request **不带 `sessionId`**（`ai.js:1383-1389`），而 `handleRevise` / `handleProofread` 都传 `sessionId`（OpenCode 系 provider 无它会 400 MissingSessionID）。用 `chatOnce` 会让 `score` 在这类 provider 上必然失败 | ✅ **主理人裁定**：`scoreChapter` **直接用 `streamText` + `withSystem`**，照 **`revise`** 的写法（**不是**照 `matchJournals`），并且**必须**传 `sessionId: str(payload.sessionId) \|\| WEB_AI_SESSION`，与 `handleRevise` 完全一致。**Q4 已解除阻断。**<br>⚠️ **同时纠正我 v0.10 的措辞**：v0.10 写的是「照 `matchJournals` 的写法」，这是错的 —— `matchJournals` 的 `streamText` 调用（`ai.js:1562-1568`）**同样不带 `sessionId`**，照抄会把缺陷复制进新功能。已改为「照 `revise`（`ai.js:688-791`，request 735-756，sessionId 注释 752-754、spread 755）」。硬要求已写进 **§2.7 实现要求 #1**。<br>📌 **登记既有缺陷**：`matchJournals` 不传 `sessionId`，**本轮不修**（见 Q22） |
| **Q5** | 大纲节点删除是否进回收站？ | **不进**（只在 `deleteNovel` 时随书进回收站） | 进回收站要改 `trash.payload` 结构、`restoreTrash` 分支、`verify-no-notes` 的字面量断言、`verify-data-audit` 的 delete 测试——回归面远大于收益。大纲是「写作备忘」，与 `lore` 同性质（`lore` 也没有单卡回收站） | 若裁定要进，需追加 `NW.db.restoreTrash` 分支 + 独立 `trash.kind: 'outline'` |
| **Q6** | 「生成章节」是否把大纲 `summary` 写进新章节的初始正文？ | **不写**（`summary` 只留在大纲节点上，新章节 `content` 为 `''`） | 正文是作者写的；把摘要灌进正文会造成「看起来有内容但其实是占位」的状态，且会被 `saveVersion` 记成一个空版本。`createChapter` 既有默认 `content: ''` | 若裁定要写，需明确「是否同时 `saveVersion`」 |
| **Q7** | 朗读控制组需要 `pause` / `play` 图标，既有 50 个图标里没有。 | **在 `42-icons.js` 的 `PATHS` 末尾追加 `pause` / `play` 两项**（20×20 viewBox、2…18 边界、round caps、round joins，遵循既有几何契约）；既有 50 项逐字不动 | 基线 §4 要求「图标只用 `NW.icon(name)` 既有图标集」，但既有集里确实没有这两个；追加是唯一既满足「不新增依赖 / 不写颜色字面量」又满足「不静默用错图标」的路。替代方案：文字按钮「暂停」/「继续」（`.nw-read-bar-btn` 是固定 22px 宽，文字会被压，需要新增 CSS，代价更大） | 需前端确认几何；**这是本轮唯一的 `42-icons.js` 改动** |
| **Q8** | 大纲是否要进「保存到本地目录」的文件夹快照（`library.mirror`）与 LAN 同步（`sync.push`）？ | **本轮都不进**，登记为已知功能缺口 | 基线 F1-a 明确「Host 无改动」。进 `library.mirror` 要改 `lib/library.js` + `lib/routes.js:handleLibraryMirror` + `30-io.js:libraryMirror` + `90-app.js` mirror payload 四处；进 LAN 同步要改 Host `normalizeBook`。**当前行为是安全的**：`planRestore` 判 `carried:false` → 从文件夹恢复时保留本地大纲不清空；`applyBooks` 不碰 `outlines` → LAN 同步既不推也不删 | 换机器 / 用文件夹迁移时大纲带不过去。**需用户确认可接受** |
| **Q9** | `outlineSort` / `orderOutlines` 复制 `chapterSort` / `orderChapters`，还是抽成通用函数？ | **复制** | `orderChapters` 在 2000+ 章节热路径上且被多个门禁覆盖；抽通用函数对用户零收益却扩大回归面 | 技术债，本轮不还 |
| **Q10** | Q-06 只给了两条兜底判据（不支持 resume / 暂停超 10 分钟）。我补了第 3 条：**`resume()` 后 1500ms 内 `synth.speaking === false && synth.pending === false` → 判定卡死 → 兜底重念**。 | **采纳** | Chromium 的卡死缺陷表现为「`resume()` 返回成功但此后既不 `onend` 也不发声」。只靠 10 分钟超时会用户按了「继续」之后**白等 10 分钟**。1500ms 看门狗把它压到 1.5 秒 | 若裁定不采纳，暂停态下「继续」可能静默卡住 10 分钟。**联调必须实测 system 引擎的 pause/resume 两条路径（Q-06 硬要求）** |
| **Q11** | 人物日志条数上限 200、单条 1000 字符——数值是否合适？ | **200 / 1000** | 一部长篇主角可能有几十条日志；200 足够且 `lore.body` 已有 4000 字符先例。1000 字符约 3 段中文，够写「谁在哪一章做了什么」。**超出时抛错而非静默丢最旧**（静默丢数据是错的） | 若用户嫌少，调 `JOURNAL_LIMIT` 常量即可（契约只需同步数值） |
| **Q12** | `versions.score` 明文存储（Q-05 已定）。是否需要在锁屏态隐藏分数？ | **不隐藏** | Q-05 明确「明文元数据」；分数不含正文内容，隐藏它反而让用户困惑「我明明打过分」。版本时间线在锁屏态本来就能显示标签/时间/字数（`listVersions({meta:true})` 不解密） | 无 |
| **Q13** | `engines.dsh` 缺失（基线 Q-02 已登记为遗留）。本轮是否仍不补？ | **仍不补**（遵 Q-02） | Q-02 已裁定：现有包无 `engines.dsh` 且已在 desktop profile 正常工作，新增声明存在让 `dsh plugin add` 拒绝的风险，而本轮是 link 模式增量交付、不经过 `add` | 无 |
| **Q14** | `PLUGIN_VERSION`（`lib/routes.js:40` = `'1.10.0'`）与 `package.json` 的 `version` 是否要随本轮 bump？ | **不 bump** | 改动前产物 SHA-256 是回归对照基准；bump 版本号会让 `ping` / `selftest` 的输出变化，可能打断 `verify-host.mjs` / `verify-client-load.mjs` 里对版本号的断言。R238b 的注释说明这个常量已与 `package.json` 同步，**本轮不动它** | 若主理人要求 bump，需同步核查所有断言版本号的门禁 |
| **Q15** | 本契约冻结为 `docs/CONTRACT-R241.md` v1 时，是否要把 F3 的「1500ms 看门狗」与 Q-06 的「10 分钟」写成可测常量？ | **写成导出常量**（`SPEAK_RESUME_WATCHDOG_MS = 1500`、`SPEAK_PAUSE_MAX_MS = 600000`） | 联调要实测两条引擎路径，写死字面量无法断言 | 需前端在 `62-read.js` 顶部声明 |

#### v0.10 新增（Q-09 / Q-10 思维导图化）

| # | 问题 | 我的建议 | 理由 | 影响面 |
|---|---|---|---|---|
| **Q16** | ✅ **已裁定（2026-12-09）· 采纳**。**不变量违反时「显式拒绝」还是「静默降级为 `parentId = null`」？** v0.9 我写的是静默降级，v0.10 改成了显式拒绝（`moveOutline` 返回 `false` + 前端回弹 + toast） | **显式拒绝** | 思维导图的拖拽是高频操作。静默降级会把整棵子树无声地提到顶层，用户看不见、也无从追溯；几次误拖后大纲结构就彻底乱掉且无法还原。显式拒绝 + 回弹让「我拖错了」变成一个可见、可纠正的事件 | ✅ **主理人裁定：采纳你的改动 —— 显式拒绝。v0.9 的「静默降级为 `parentId = null`」作废。**<br>契约侧已落地：§3.4 / §3.6 / §3.8（`moveOutline` → `Promise<boolean>`，被拒返回 `false`）+ **U-5**（返回 `false` 必须回弹 + toast）。<br>**Phase 3 必测**：四条拒绝路径（拖进自己的子树 / 拖成自己的父 / 拖到不存在的父 / 拖到另一本书的节点下）逐条留证，且事后 `checkOutlines().ok === true` |
| **Q17** | ✅ **已裁定（2026-12-09）· 本轮不补**。是否也给 `chapters` 补「跨父移动时旧父组也重排 `order`」？ | **本轮不补** | `chapters` 是既有功能，动了就违反「不要动其他功能」。它的 `order` 空洞在功能上无害（`chapterSort` 只做数值比较，`createChapter` 用 `maxOrder + 1`）。大纲两组都重排是为了让「同兄弟组连续」成为可断言不变量（`checkOutlines` 的 `order-gap`） | ✅ **主理人裁定：本轮不补。**<br>📌 **登记为遗留技术债**：`chapters` 跨父移动后旧父组会留 `order` 空洞；功能无害，但与 `outlines` 的行为不一致。将来若要修，**必须单独升版并全量回归** `verify-shelf-detail` / `verify-read-*`。<br>**本轮对 `10-db.js:1025-1076`（`moveChapterUnlocked`）零改动。** |
| **Q18** | ✅ **已裁定（2026-12-09）· 本轮不加**。大纲写操作与章节创建/移动/删除**共用 `chapterCreateChain`**（既有 `serialise` 只有 `settings` + `chapterCreateChain` 两条链，`10-db.js:139-147`）。是否加第三条 `outlineChain`？ | **本轮不加**，用 `serialise('chapter', …)` | 加链要改既有 `serialise`（虽然只是追加一个分支）。200+ 节点下一次 `moveOutline` 只写十几行、且拖拽中不写盘（U-4），串行代价可接受 | ✅ **主理人裁定：本轮不加第三条链。**<br>契约侧已落地：§3.6 / §3.8 写死 `serialise('chapter', …)`，并在 §9.0 说明理由（既有 `serialise` 只有两条链，写 `'outline'` 会静默落到 `chapterCreateChain`，语义误导）。<br>**Phase 3 观察项**：若实测拖拽卡顿，再评估加链 —— 这是**性能优化，不是功能缺口**，加链需升版。 |
| **Q19** | ✅ **已裁定（2026-12-09）· 不做提升语义 + 补删除确认框硬要求**。「删除节点但保留子节点（提升到祖父）」是否要支持？ | **本轮不支持**。`deleteOutline` 只有「连同全部子孙一起删」一种语义 | 提升语义会引出三个新问题：① 子节点的 `collapsed` 是否保留（我的答案是保留，因为 `collapsed` 描述的是「自己的子树是否隐藏」）；② 提升后 `order` 如何插入（追加末尾还是保持相对位置）；③ `descendantCount` 变化需要重算。每个都要单独设计，且都会增加误操作面。**必须 `NW.ui.confirm` 提示「会连同 N 个子节点一起删除」** | ✅ **主理人裁定：本轮不做提升语义。但补一条硬要求 —— 删除确认框必须用 `NW.ui.confirm({ danger: true })` 并写明「会连带删除所有子节点」，不许只写「删除这个节点」。**<br>契约侧已落地为 **§3.14 · U-14（含 8 条细则）**，并在 §3.7 与 §8 字段映射表同步。<br>**Phase 3 阻断级验收**：在「有子节点」与「叶子节点」两种节点上各实测一次并截图；文案不满足 U-14 第 2 条即判 FAIL。<br>若将来要加提升语义，**必须升版**，且 U-14 必须同步改写。 |
| **Q20** | ✅ **已裁定（2026-12-09）· 采纳**。中心主题节点（书名）**不落盘**，由前端用 `novels.title` 渲染。若书名被改，大纲中心节点自动跟着变——这是否是期望行为？ | **是期望行为**（不落盘） | 书名只有一个真相来源。落盘一个「根节点」会引入三种不一致：根节点可能被删、根节点可能与 `novels.title` 不同步、根节点可能被拖成别人的子节点（还要为它单独写一套不变量例外） | ✅ **主理人裁定：采纳 —— 中心主题节点不落盘。**<br>契约侧已落地：§3.3 + **U-1**。`outlines` 里**不存在** `isRoot` 字段，**不存在** O-4「根唯一」不变量，`deleteOutline` / `moveOutline` **不需要**任何根节点例外分支。<br>**Phase 3 必测**：改书名后中心节点跟着变；`checkOutlines()` 不因「没有根行」报任何诊断。 |
| **Q21** | ✅ **已裁定（2026-12-09）· 采纳**。`checkOutlines` 是**只报告不修复**。发现 `order-gap` / `cycle` 等问题时是否要自动修复？ | **只报告不修复** | 自动修复是写操作，会在用户不知情时改数据。`order-gap` 用户拖拽一次就自动重排了；`cycle` / `missing-parent` 属于「数据损坏」，应该让用户看到并决定（而且它们的成因几乎一定是某个 bug，自动「修」会掩盖 bug）。L1/L2 自检用它断言 O-1..O-3，**FAIL 即阻断交付** | ✅ **主理人裁定：采纳 —— 只报告不修复。**<br>契约侧已落地：§3.4（7 个诊断码，只读，`Promise<{ok, problems}>`）。<br>**实现约束**：`checkOutlines` **不得**打开 `readwrite` 事务、**不得**调用任何 `put` / `delete`；只允许 `readonly` 事务 + `readIndex` / `readAll`。<br>L1 / L2 自检用它断言 O-1..O-3，**FAIL 即阻断交付** |

#### v0.11 新增（裁定过程中发现的既有缺陷）

| # | 问题 | 我的建议 | 理由 | 影响面 |
|---|---|---|---|---|
| **Q22** | **既有缺陷（不是本轮引入）**：`matchJournals` 的 `streamText` 调用**不传 `sessionId`**（`ai.js:1562-1568`），与 `chatOnce`（`ai.js:1383-1389`）同病。已核实 `revise` 传（`ai.js:752-755`）、`handleRevise` 传（`routes.js:429`） | **本轮不修，仅登记** | 修它要动既有 `matchJournals` 及其调用方（`handleMatchJournals` 一侧），属于「动其他功能」；且它的失败表现是上游 400，用户侧是「人物日志匹配失败」，不影响本轮 F1/F2/F3 交付 | ✅ **主理人已登记：本轮不修。**<br>**但它是本轮的一条实现红线**：`scoreChapter` **绝不能**照 `matchJournals` 的写法（Q4 裁定已明确「照 `revise`，不是照 `matchJournals`」）。<br>📌 建议后续单独立项：给 `matchJournals` 补 `...(sessionId ? { sessionId } : {})` 并由路由传 `WEB_AI_SESSION`，需同步回归人物日志匹配功能 |

---

## 11. 附录：源码事实索引（本契约所有引用的核实位置）

### `lib/routes.js`（152965 bytes）
| 标识符 | 行号 |
|---|---|
| `ROUTE_PREFIX = '/novel-writer/api'` | 30 |
| `MAX_BODY_BYTES = 64 * 1024 * 1024` | 32 |
| `PLUGIN_VERSION = '1.10.0'` | 40 |
| `WEB_AI_SESSION = 'nw-web'` | 47 |
| `class RouteError` | 62-68 |
| `badRequest(message, code='bad-request')` | 70-72 |
| `str()` / `isObject()` | 74-80 |
| `readBody()` | 120-147 |
| `parseJsonBody()` | 150-163 |
| `methodFromPath()` | 166 |
| `sendJson()`（恒 `writeHead(200, …)`） | 185-189 |
| `errorEnvelope()`（code 正则 `/^[a-z][a-z0-9-]*$/`） | 191-198 |
| `handleProofread()` | 388-405 |
| `handleRevise()`（`empty-model` 抛出处） | 418-445（`code:'empty-model'` 在 438） |
| `handleReviseSelection()` | 456-477 |
| `handleReviseSelectionStream()`（无故障转移的注释） | 491（注释 487-489） |
| `handleReviseStream()`（`empty-model` 流式版） | 563（618） |
| `handleTts()` | 1171-1190 |
| `handleJournalsRecommend()`（`matchJournals` 调用范例） | 1278-1343 |
| `dispatch()`（`case 'revise':` 在 3295；**无 `case 'score'`**） | 3287-3446 |
| `createHandler()`（`res.on('close')` abort 在 3500-3505） | 3448-3515 |
| `registerRoutes()` | 3521-3579 |

### `lib/ai.js`（67504 bytes，1571 行）
| 标识符 | 行号 |
|---|---|
| `BLOCK_CHARS = 4000` | 12 |
| `REVISE_WHOLE_CHAPTER_CHARS = 16000` | 20 |
| `MAX_TOKENS = 2000` | 22 |
| `llmService(ctx)` | 71-73 |
| `listModels(ctx)` | 79-155 |
| `resolveTarget(ctx, provider, model)` | 158-168 |
| `chunkByParagraphs(text, limit)` | 174-213 |
| `reviseBlocks(source)` | 221-227 |
| `stripFences(raw)` | 230-236 |
| `parseSuggestionJson(raw)` | 257 |
| `withSystem(system, prompt)` | 350-354 |
| `streamText(llm, request)`（`aborted` 抛出处 404） | 385-408 |
| `proofread()` | 414-478 |
| `REVISE_SYSTEM`（11 个维度） | 490-523 |
| `REVISE_FOCUS`（11 个 key） | 534-547 |
| `ADVICE_KINDS`（11 个） | 550-562 |
| `parseAdviceJson(raw)`（尾逗号修复 + `console.warn` 前 200 字符） | 566-595 |
| `adviceEntry(entry)` | 602-622 |
| `extractJsonObjects(text, from)` | 634-671 |
| `revise()`（`maxTokens: MAX_TOKENS * 4` 在 750；`emptyReplies` 在 758） | 688-791 |
| **`revise()` 的 request 对象**（`scoreChapter` 必须照抄的形状） | **735-756** |
| **`revise()` 的 sessionId 注释 + spread**（`...(sessionId ? { sessionId } : {})`） | **752-754（注释）/ 755（spread）** |
| **`revise()` 的取消前置检查**（`if (signal && signal.aborted) throw … { code: 'aborted' }`） | **729** |
| **`streamText()` 抛 `aborted` 处**（message 写死「校对已取消」，`proofread` / `revise` 共用） | **403-405** |
| `reviseStream()` | 805 |
| `toWireMessage(message)` | 1359-1369 |
| **`chatOnce(ctx, {provider, model, messages, system, maxTokens, signal})`（request 1383-1389 无 `sessionId`）** | **1375-1391** |
| `foldSystemIntoMessages(wire, system)` | 1397-1411 |
| `probeModels(ctx)` | 1414-1428 |
| `MATCH_SYSTEM` / `MATCH_QUALITY` / `MATCH_EXCERPT_CHARS` | 1443-1470 |
| `journalBrief(entry)` | 1473-1486 |
| `parseMatchJson(raw, allowed)`（`fit` 夹取 0..100；未知 `quality` → `''`） | 1488-1521 |
| **`matchJournals(ctx, {provider, model, excerpt, journals, wordCount, genre, signal})`（`streamText` + `withSystem` + `maxTokens:1200` 范例；⚠️ 它的 `streamText` 调用 1562-1568 **不带 `sessionId`**，是既有缺陷 Q22，**不得当范例抄**）** | **1531-1571** |

### `client/src/10-db.js`（101352 bytes，2485 行）
| 标识符 | 行号 |
|---|---|
| `DB_NAME` / `DB_VERSION = 5` / `STORES`（9 项）/ `VERSION_LIMIT = 50` / `SETTINGS_KEY = 'app'` / `ENC_PREFIX` | 19-28 |
| `uid(prefix)` / `now()` / `nextVersionStamp()` / `notify()` | 151-178 |
| **`serialise(chainKey, task)`（只有 `settings` 与 `chapterCreateChain` 两条链；非 `settings` 一律落到 `chapterCreateChain`）** | **139-147** |
| `openDb()` + `onupgradeneeded`（9 个 `contains()` 守卫 215-254；`catch` abort 255-261；`onversionchange` 266-273；`onblocked` 282-284） | 197-290 |
| `readOneStrict` / `readOne` / `readAllStrict` / `readAll` / `readIndex` | 293-343 |
| `writeBatch(ops, retried)` | 349-403 |
| `hydrateVersion(record)`（`Object.assign({}, record, {content})`；`locked` 655） | 648-657 |
| `stripContent(record)` | 660-666 |
| `deleteNovel(id)`（`payload.lore` 767-776；`payload.revisions` 777-786） | 722-797 |
| `chapterSort` / `orderChapters`（**`walk` 本来就是递归的 → 天然支持任意深度**；`seen` 防环 828；`leftovers` 835-839） | 801-841 |
| **`collectDescendants(rows, rootId)`（store 无关、自带 `seen` 防环、返回后代 id 不含 rootId）** | **1079-1104** |
| `listChapters(novelId)` | 843-856 |
| `createChapter(novelId, input)`（`maxOrder + 1`；`'未命名章节'` 896） | 876-909 |
| `moveChapter` / `moveChapterUnlocked`（拒绝自父 1039；重排 1066-1072） | 1025-1076 |
| `deleteChapter(id)`（**不带 outlines / lore**） | 1106-1183 |
| `saveChapterContentUnlocked`（密文守卫 1192-1218） | 1192 |
| `saveVersion(chapterId, content, options)`（`kind:'final'`；50 条裁剪 1322-1334） | 1272-1337 |
| `listVersions(chapterId, options)`（`meta` 分支 1353-1358） | 1344-1363 |
| `setFinalVersion` | 1366-1388 |
| `deleteVersion(id)` | 1391-1414 |
| `listChaptersForOutput(novelId)` | 1422-1454 |
| `getVersion(id)` | 1456-1461 |
| `listTrash` / `restoreTrash`（`for (const key of ['lore','revisions'])` 在 **1527**）/ `emptyTrash` | 1465-1552 |
| `mergeSettings` / `getSettings` | 1556-1578 |
| `LORE_KINDS` | 2028 |
| **`cleanLore(input)`（只返回 4 个键）** | **2030-2042** |
| `listLore(novelId)` | 2044-2058 |
| `createLore(input)` | 2060-2069 |
| **`updateLore(id, patch)`（`Object.assign({}, current, merged, {updatedAt})` 在 2077）** | **2071-2082** |
| `deleteLore(id)` | 2084-2090 |
| `dump()`（8 个 key；`readAllStrict`；B1 语义） | 2131-2164 |
| `planRestore(snapshot, stores, settingsKey)` | 2185-2217 |
| `replaceAll(snapshot)` | 2228-2252 |
| `applyBooks(books)`（只 `delete` versions，**从不 `put` versions**；不碰 `lore`） | 2271-2420 |
| `NW.db = { … }`（导出清单） | 2428-2484 |

### `client/src/30-io.js`（64635 bytes，1686 行）
| 标识符 | 行号 |
|---|---|
| `API_PREFIX` / `API_TIMEOUT_MS = 60*1000` / **`AI_TIMEOUT_MS = 10*60*1000`** | 10-13 |
| `apiUrl(path)` | 18-32 |
| `parseReply(body)`（`err.code = error.code`） | 34-44 |
| `abortedError(message)` | 47-51 |
| `api(method, payload, options)` | 65-145 |
| `ping()` | 148-160 |
| `exportBackupJson()` / `importBackupJson()` / `saveBackup()` | 518-566 |
| `askModelForRetry(input)` | 586-591 |
| `reviseSafe(input)` | 594-625 |
| `reviseSelectionSafe(input)` | 628 |
| `withModelFallback(list, preferred, call, options)`（`aborted` 不重试 740） | 719-745 |
| `libraryMirror(payload)`（`lore` 786；无 `outlines`） | 771-790 |
| `revise(input)` / `reviseSelection(input)` | 1094 / 1120 |
| `NW.api = api` | 1568 |
| `NW.io = { … exportBackupJson / importBackupJson … }` | 1576-1577 |
| `NW.ai = { models, revise, reviseSelection, reviseSelectionStream, reviseStream, selftest, reviseSafe, reviseSelectionSafe, candidates }` | 1672-1685 |

### `client/src/62-read.js`（252524 bytes，5056 行）
| 标识符 | 行号 |
|---|---|
| `.nw-read-speakbar` CSS | 254 |
| `.nw-read-bar-btn` CSS（含 `[data-on]`、`[data-narrow]`、`:disabled`） | 255-268 |
| `speaking` / `speakError` / `speakMenu` / `speakVoices` / `speakRate` / `speakVoice` state | 2309-2345 |
| `speakRef = React.useRef({ gen: 0, list: [] })` | 2346 |
| unmount 清理（`synth.cancel()` + `gen += 1`） | 2352-2362 |
| `markSpeaking(el)` | 2403-2409 |
| `dropAudio()` | 2412-2423 |
| `stopSpeak()` | 2425-2445 |
| `audioBlob(payload)` | 2448-2455 |
| `speechParagraphs()` | 2463-2468 |
| `speakRemote(startIndex)`（`pending[]` 闭包 2502；`el.onended` 2554；`fail` 2526） | 2477-2569 |
| `speakFrom(startIndex)`（system 路径 `say(at)` 2610-2647） | 2573-2650 |
| `speakFromRef` | 2655-2656 |
| `startSpeakHere()`（从当前页第一段） | 2658-2678 |
| `restartAt()`（`indexOf(cur)` 算法 2683-2685） | 2681-2694 |
| `changeRate(next)` | 2696-2702 |
| `changeEngine(next)` | 2704-2711 |
| `.nw-read-speakbar` JSX（喇叭 4794-4806；小三角 4807-4818；`speakMenu` 4820+） | 4791-4819 |
| `speakError` 展示 | 4897-4898 |

### 其它
| 标识符 | 文件 | 行号 |
|---|---|---|
| `NW.FolioTab` / `NW.FolioDrawer` / `NW.FolioPreview` / `NW.ProofDesk` | `client/src/89-folio.js` | 99 / 150 / 436 / 533 |
| `FolioDrawer` 行操作区（`.nw-folio-acts`：定为付印 / 对比当前 / 恢复 / 删除） | `client/src/89-folio.js` | 262-303 |
| `FolioDrawer` 的 **Esc 捕获阶段监听**（`window.addEventListener('keydown', onKey, true)`）—— 大纲对话框 U-2 的反例参照 | `client/src/89-folio.js` | 183-192 |
| `FolioPreview` 操作区（`.nw-folio-readacts`） | `client/src/89-folio.js` | 480-500 |
| `.nw-folio-act` / `.nw-folio-acts` CSS | `client/src/89-folio.js` | 1137-1144 |
| `NW.dialogs.Lore`（`save()` 5607；`KIND_LABELS` 5639；`NW.ui.seg` 5694；`NW.ui.textarea` 5708） | `client/src/95-dialogs.js` | 5545-5737 |
| `.nw-lore` 栅格 `280px 1fr`（大纲右侧详情面板复用同骨架，U-10）；窄屏堆成一列的媒体查询 | `client/src/45-dialogs-css.js` | 648-674（媒体查询 672-674） |
| 书架菜单「设定集」+ `P.onLore` | `client/src/50-shelf.js` | 1819-1830 |
| `openDialog(kind, extra)` / `onLore: (id) => openDialog('lore', { novelId: id })` | `client/src/90-app.js` | 5487-5492 / 5760 |
| `NW.dialogs[cap(dialog.kind)]` 分发 | `client/src/90-app.js` | —（`verify-dialog-kinds.mjs` 断言） |
| 文件夹快照 payload（`marks` / `lore` / `revisions`，无 `outlines`） | `client/src/90-app.js` | 2426-2449 |
| `PATHS` 50 个图标（**无 pause / play**） | `client/src/42-icons.js` | 28-（`NW.icon` 未知名画 nothing，24-25） |
| `scripts/verify-restore.mjs` 原 `STORES.length !== 9` 硬断言（**已被联调改掉，见下几行**） | `scripts/verify-restore.mjs` | 48-51（现为注释） |
| `scripts/verify-restore.mjs` 现 `LEGACY_STORES` 包含性 + `Set` 查重断言 | `scripts/verify-restore.mjs` | 54-64 |
| `scripts/verify-restore.mjs` **`PLANNED` 并集写法**（`STORES.includes('outlines') ? STORES : STORES.concat(['outlines'])`）—— **Q1 残留缺口的成因** | `scripts/verify-restore.mjs` | 67-75 |
| `scripts/verify-restore.mjs` 「旧快照缺大纲 → 保留」断言 | `scripts/verify-restore.mjs` | 119-122 |
| `scripts/verify-restore.mjs` `full` fixture（已加 `outlines: []`） | `scripts/verify-restore.mjs` | 135 |
| **`NW.ui.confirm(text, { title, danger, okText })`**（`danger: !!o.danger`；无 `modalHost.request` 时退回 `window.confirm`）—— **U-14 删除确认框的既有 API** | `client/src/40-ui.js` | 424-437（导出 525） |
| `NW.ui.confirm` 既有 `danger: true` 范例 | `client/src/90-app.js` | 2214-2218 |
| `scripts/verify-no-notes.mjs` `countOf(db, "for (const key of ['lore', 'revisions'])") === 1` | `scripts/verify-no-notes.mjs` | 数据路径段 |
| `scripts/verify-data-audit.mjs` 本地 `DB_STORES`（9 项，不读 `NW.db.STORES`） | `scripts/verify-data-audit.mjs` | 63 |
| `scripts/verify-data-audit.mjs` `keys.every(key => key in snap)`（8 个 key） | `scripts/verify-data-audit.mjs` | 272-274 |
| `scripts/build-client.mjs` 把 `verify-restore.mjs` 当构建门禁 | `scripts/build-client.mjs` | 60 |
| LAN 路径白名单（只有 `ai/proofread` 与 `ai/revise`） | `lib/lansync-server.js` | 310 |
| `package.json`（`dsh.bundle.patch` + `dsh.client.platform:web`；**无 `engines.dsh`**） | `package.json` | — |
| `cordis.patch.yml`（`id: novel-writer` / `name: '@local/novel-writer'` / `config: {}`） | `cordis.patch.yml` | — |

---

## 12. 冻结前必须完成的动作

### 12.1 已完成（v0.11）

1. ✅ 主理人已逐条裁定 §10 的 **Q1 / Q4 / Q16..Q21**（2026-12-09）。**Q1 与 Q4 的阻断均已解除。**
2. ✅ 联调已更新 `scripts/verify-restore.mjs`（`LEGACY_STORES` + `PLANNED` 并集 + `outlines: []` fixture + 「旧快照缺大纲 → 保留」断言），`npm run build` 不再因本轮改动失败。
3. ✅ 本文档已把全部裁定并入正文（v0.11）：§2.7 实现要求 #1（Q4 硬要求）、§3.7 + §3.14·U-14（Q19 硬要求）、§10 的 Q1 / Q4 / Q16..Q21 / Q22 行、§11 行号索引。

### 12.2 冻结前仍需完成

1. **联调评审冻结**：本文档升为 `docs/CONTRACT-R241.md`（v1，冻结日期 + 批准人），并在 `docs/LEAD-RULINGS.md` 追加 §10 的 Q1..Q22 全部裁定。
2. **§10 剩余未裁定项确认**（Q2 / Q3 / Q5..Q15，均为**非阻断**，我已给出建议）：若主理人默认采纳我的建议，请在 v1 里标「按建议执行」，避免实现时二次返工。
3. **冻结后前端 / 后端才可并行写码**（交付规范 §五.1）。**主理人已明确指示：在 v1 冻结前，后端不得写任何实现代码。**
4. **后端 Phase 2 的实现范围（冻结后）**：
   - `lib/ai.js` 新增 `scoreChapter` + `parseScoreJson` + 导出常量 `SCORE_DIMENSIONS` / `SCORE_MAX_CHARS` / `SCORE_HARD_MAX_CHARS` / `SCORE_MAX_TOKENS` / `SCORE_SYSTEM`
   - `lib/routes.js` 新增 `case 'score'`（`dispatch` 3287-3446 内）+ `handleScore`（照 `handleRevise` 418-445，**含 `sessionId: str(payload.sessionId) || WEB_AI_SESSION` 的 Q4 硬要求**）
   - **不改** `matchJournals`（Q22）、**不改** `chapters` 重排（Q17）、**不改** `serialise`（Q18）、**不改** `streamText` 的「校对已取消」message
5. **Phase 3 阻断级检查项**（任一 FAIL 即不得交付）：
   - [ ] **Q1 两条断言**：`NW.db.STORES.includes('outlines') === true` **且** `Object.keys(await NW.db.dump())` 含 `'outlines'` —— 必须与「加 `STORES`」在**同一笔改动**里落地（不允许分两笔）
   - [ ] **Q4 硬要求**：`scoreChapter` 的 `streamText` request 里存在 `...(sessionId ? { sessionId } : {})`，且 `handleScore` 传了 `str(payload.sessionId) || WEB_AI_SESSION`（联调可 grep 断言）
   - [ ] **Q16 四条拒绝路径**：拖进自己的子树 / 拖成自己的父 / 拖到不存在的父 / 拖到另一本书的节点下 → 均返回 `false` + 回弹 + toast，事后 `checkOutlines().ok === true`（**v0.9 的静默降级不得复活**）
   - [ ] **Q19 / U-14 删除确认框**：在「有子节点」与「叶子节点」两种节点上各实测一次并截图；前者文案必须写明「会连带删除所有子节点」并带数量 N，后者不得出现「子节点」字样；两者都必须 `danger: true`
   - [ ] **Q20 中心主题不落盘**：`outlines` 里不存在 `isRoot` 字段；改书名后中心节点跟着变；`checkOutlines()` 不因「没有根行」报诊断
   - [ ] **Q21 只报告不修复**：`checkOutlines` 全程只用 `readonly` 事务（可在源码层 grep 断言无 `put` / `delete`）
6. **F1-a 专项必测清单**（联调执行，逐条留证据）：
   - [ ] v5 → v6 升级后 9 个既有 store 数据逐字段不变；两标签页并发升级
   - [ ] 4 层树 `orderOutlines` 深度优先序正确；`checkOutlines().ok === true`
   - [ ] `moveOutline` 跨父移动后**新旧两个兄弟组**的 `order` 都连续 0..n-1（`checkOutlines` 无 `order-gap`）
   - [ ] `collapsed` 折叠 → 刷新 → 仍折叠；进 JSON 备份并能恢复
   - [ ] `hasChildren === false` 的节点不渲染折叠按钮（即使 `collapsed === true`）
   - [ ] 拖入折叠节点前先展开（漏做则节点消失）
   - [ ] 200+ 节点下 `listOutlines(novelId, {enrich:true})` 与画布交互不卡；`visible === false` 的节点不渲染
   - [ ] 缩放 + 平移 + 选中后刷新 → 回到自适应居中 + 无选中（**契约规定行为**）
   - [ ] 双击节点 → 改标题 → 按 Esc → **只退出编辑，对话框不关**
   - [ ] 孤儿绑定在画布上显式标注「章节已删除」+ 可解绑
   - [ ] `git diff package.json` 为空（Q-10 零第三方库）
   - [ ] `NW.dialogs.Outline` 存在（`verify-dialog-kinds.mjs` 绿）

**签署**

- 契约作者：程有度（后端逻辑与接口工程师），2026-12-09（v0.9 初稿 / v0.10 按 Q-09·Q-10 重写 F1-a / **v0.11 并入 Q1·Q4·Q16..Q21 裁定**）
- 待批准：符准之（插件交付总监）—— Q1 / Q4 / Q16..Q21 已裁定，**待联调冻结为 v1**
