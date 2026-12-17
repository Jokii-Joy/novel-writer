# CONTRACT-R241 · 接口契约 **v1（冻结）**

| 项 | 值 |
|---|---|
| 契约版本 | **v1（已冻结）** |
| 冻结日期 | **2026-12-09** |
| 批准人 | **符准之**（插件交付总监） |
| 冻结人 | 陆贯通（前后端联调工程师） |
| 源草案 | `docs/CONTRACT-R241-DRAFT.md`（**v0.11 · 冻结候选**，1549 行 / 162,746 字节，程有度） |
| 裁定来源 | `docs/BASELINE-R241.md` §2（Q-01..Q-10）+ `docs/LEAD-RULINGS.md`（§一 Q1..Q15、§二 E-1/E-2、§三 Q16..Q21、§四 Q1 残留缺口、§五 Q4 重申、§六 v0.10 三件事确认、§七 冻结前动作、**§八 A-01..A-06、§九 A-07..A-08**）+ 主理人 v0.11 定版消息（Q22）+ **主理人 2026-12-09 补冻 A-09（`computeScoreTotal` 返回形状）** |
| 适用范围 | F1-a 书籍大纲（思维导图画布）/ F1-b 人物日志 / F2 AI 给选定版本打分 / F3 阅读页朗读播放控制 |
| 工作区 | `C:\Users\17737\Desktop\dsh\编码区\novel-writer`，git `main @ 77a8df9` |
| 文档自身 SHA-256 | 见交付消息（自指无法写进本文档正文） |

> **冻结效力**：本版本冻结后，前端、后端、联调三方方可并行写码（交付规范 §五.1）。
> 此后**任何字段名 / 类型 / 枚举 / 错误码变更必须升 v2**，并由主理人同步三方。
> 执行者**不得**自行增补或改判本文档中的任何条款；偏离必须回到主理人处重新裁定。

### 变更记录

| 版本 | 日期 | 变更 |
|---|---|---|
| v0.9 | 2026-12-09 | 草案初稿。F1-a 按「两级树（卷/章）+ 列表」设计 |
| v0.10 | 2026-12-09 | 草案按 Q-09 / Q-10 重写 F1-a 为「任意深度 n 叉树 + 思维导图画布」 |
| v0.11 | 2026-12-09 | **冻结候选（后端定版，不再变动）**。① §2.7 由「二选一」改为硬要求：**禁止用 `chatOnce`、禁止照 `matchJournals`、必须照 `revise`**（附 6 行逐项对照表）+ `SCORE_SYSTEM` 必须导出 + `aborted` 两来源注；② §3.14 新增 U-14（删除确认框 8 条细则）；③ 新增 Q22（`matchJournals` 不传 sessionId 登记为既有缺陷 + 本轮实现红线）；④ §11 附录补 `verify-restore.mjs` 已核实行号 |
| **v1（修订 2）** | 2026-12-09 | **补冻 A-09**：§2.7 #5 补齐 `computeScoreTotal` 的**返回形状**（`{total, weights, focus}`；`weights` 按 §2.4 维度序、恒 Σ=100；`focus` 是**生效后**列表；`focusList` 接受字符串或数组）+ L2-W4 的 `focus` 断言值钉死为 `['rhythm','dialogue']` + 附联调独立对拍结果（L2-W1..W6 全通过）。**不升契约版本**（不涉及字段名/类型/枚举/错误码变更）。同时补 A-01..A-08 编号交叉引用（§2.7 注 2 / §2.7 #7 / §3.14 U-14 细则）。 |
| **v1** | 2026-12-09 | **冻结**（基于 v0.11 增量修订，非推倒重来）。① 主理人 Q1..Q15、Q16..Q21、Q22 与 E-1 / E-2 裁定**逐条并入正文对应章节**（不再是文末清单）；② §2.7 并入 v0.11 硬要求全文（6 行对照表 + `SCORE_SYSTEM` 导出 + `aborted` 两来源注），**未带入 v0.10 那句已被后端自己纠正的错误措辞「照 `matchJournals`」**；③ §3.14 并入 U-14 八条细则，原 U-14/U-15 顺延为 U-15/U-16；④ 联调**独立核对**草案 §11 的源码事实，改正 20 处偏差（见 **§11 评审发现的偏差** D-01..D-22）；⑤ §2.4 加权公式改写为**可执行算术表达式**（含最大余数法并列裁决规则）并附 L2 断言样例；⑥ §3.6 `moveOutline` 算法补 `|| row.id === id`（草案版本会**静默丢失 `parentId` 变更**）；⑦ §2.3 响应样例改正为与 §2.4 公式自洽；⑧ 补齐字段映射表到「界面每个数据点都被覆盖」；⑨ 新增 §10「实现约束（硬约束汇总）」与 §9.9「改动落点总表」；⑩ §10 / §12 **不含任何「待裁定」字样** —— Q2/Q3/Q5..Q15 均标「已裁定 · 按建议执行」，Q16..Q21 均标「已裁定」。 |

---

## 0. 本文档的写法与纪律

1. **只写契约，不写实现。** 本轮联调不改任何源码。
2. **契约通道不是 Typert Remote**（基线裁定 **Q-01**）。本项目走 `POST <base>novel-writer/api/<method>`，恒 HTTP 200，信封 `{ok:true,data}` / `{ok:false,error:{code,message}}`。本文档**不使用** envelope 五态模板，也不使用 Remote namespace + 方法编号。
3. **不新增任何 npm 依赖**（基线裁定 **Q-08**）。Host 仅 Node 内置模块；Client 仅宿主提供的 React。`package.json` 的 `dependencies` / `devDependencies` **一个字都不动**。
4. **本文档所有引用的既有标识符与行号，均由联调独立核对过**（核对范围与结论见 §11、§13）。草案中与源码不符之处已在 §11 逐条改正。
5. 字段表列含义统一为：**字段名 | 类型 | 必填 | 校验规则 | 示例**。「必填」= 契约要求调用方必须给；「可空」= 允许 `null`。
6. 所有用户可见文案一律走 `NW.t('中文')`。
7. **标注约定**：**【硬约束】** = 实现时不得偏离，偏离即缺陷；**【裁定】** = 主理人已裁决，执行者不得改判；**【推导】** = 由既有裁定推导得出，若主理人不认可须回退裁定；**【遗留】** = 本轮不做，交用户决定。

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

- `code` 必须匹配 `/^[a-z][a-z0-9-]*$/`（既有 `errorEnvelope()` 的白名单正则，`lib/routes.js:191-198`）。不匹配则被归为 `internal-error`。
- 客户端 `NW.api(method, payload, options)`（`client/src/30-io.js:65`）在 `ok:false` 时抛 `Error(message)` 并把 `error.code` 挂到 `err.code`（`parseReply`，`30-io.js:34-44`）。
- **框架级既有错误码**（不由本轮新增，前端必须已能处理）：`bad-json` / `payload-too-large` / `method-not-allowed` / `forbidden-origin` / `unsupported-media-type` / `bad-request` / `internal-error`。
- **取消**：客户端 `NW.api` 的 `options.signal` 与 `options.timeoutMs` 都会 abort；abort 一律以 `err.code === 'aborted'` 拒绝（`abortedError`，`30-io.js:47-51`）。宿主侧 `res.on('close')` 会 abort 模型调用（`lib/routes.js:3500-3505`）。

### 1.2 命名与 ID 约定（沿用既有）

- 路由方法名：小写，点号分层只用于「同一输出契约的变体」或「模块分组」。**新增顶层能力用平铺名**（既有实证：`models` / `proofread` / `revise` / `tts` / `selftest`）。
- 记录 ID：`uid(prefix)` = `prefix + '_' + crypto.randomUUID()`，降级 `prefix + '_' + <base36 时间戳><base36 随机>`（`10-db.js:151-160`）。本轮新增前缀：`outline`、`jrn`。
- 时间戳：一律 **epoch 毫秒 number**（`now()` = `Date.now()`，`10-db.js:162-164`）。
- IDB：数据库 `novel-writer`；写入一律走 `writeBatch(ops)`（单事务，失败重试一次，`10-db.js:349-403`）；读用 `readOne` / `readAll` / `readIndex`（失败吞掉）或 `readOneStrict` / `readAllStrict`（失败抛出，用于备份与删除）。
- 每次 mutation 必须 `notify()`（触发 `NW.db.subscribe` 订阅者）。
- **【硬约束】串行链**：既有 `serialise(chainKey, task)`（`10-db.js:139-147`）**只有两条链** —— `chainKey === 'settings'` 走 `settingsChain`，**其余一律落到 `chapterCreateChain`**。本轮所有新增写操作**一律写 `serialise('chapter', …)`**。**禁止**写 `serialise('outline', …)`（会静默落到 `chapterCreateChain`，语义误导）；**禁止**改 `serialise` 本身加第三条链（本轮，见 §12-Q18）。

### 1.3 本轮新增/变更的源码落点总表

> 完整版（含「是否触碰既有行为」「对应门禁」两列）见 **§9.9**。

| 落点 | 文件 | 本轮性质 | 归属 |
|---|---|---|---|
| `case 'score':` + `handleScore()` | `lib/routes.js` | **新增** | 后端 |
| `scoreChapter()` + `SCORE_*` 常量 + `parseScoreJson()` + `computeScoreTotal()` | `lib/ai.js` | **新增** | 后端 |
| `outlines` store + `cleanOutline()` + 10 个 `NW.db` 方法 | `client/src/10-db.js` | **新增** | 前端 |
| `DB_VERSION` 5 → 6 | `client/src/10-db.js:24` | **变更（+1）** | 前端 |
| `STORES` 追加 `'outlines'` | `client/src/10-db.js:25` | **变更（追加一项）** | 前端 ⚠️ 见 §10.1 |
| `dump()` 追加 `outlines` | `client/src/10-db.js:2131-2164` | **变更（追加一个 key）** | 前端 |
| `deleteNovel()` 带上 `outlines` | `client/src/10-db.js:722-797` | **变更（追加）** | 前端 |
| `restoreTrash()` 还原 `outlines` | `client/src/10-db.js:1476-1543` | **变更（追加独立循环）** | 前端 ⚠️ **【硬约束】见 §10.2** |
| `cleanLore()` 保留 `journal` | `client/src/10-db.js:2030-2042` | **变更（增量）** | 前端 ⚠️ 见 §9.1 |
| `updateLore()` 清 `journal` 键 | `client/src/10-db.js:2071-2082` | **变更（+1 行）** | 前端 ⚠️ 见 §9.1 |
| `setVersionScore()` | `client/src/10-db.js` | **新增** | 前端 |
| `NW.ai.score` / `NW.ai.scoreSafe` | `client/src/30-io.js` | **新增** | 前端 |
| `NW.dialogs.Outline` | `client/src/95-dialogs.js` | **新增** | 前端 |
| 书架菜单项「书籍大纲」+ `onOutline` | `client/src/50-shelf.js` / `client/src/90-app.js` | **新增** | 前端 |
| 人物日志区（`kind==='character'` 才渲染） | `client/src/95-dialogs.js`（`NW.dialogs.Lore`） | **新增** | 前端 |
| 完稿/版本抽屉「AI 打分」 | `client/src/89-folio.js` | **新增** | 前端 |
| 朗读控制组 + `paused` 状态 + `pausedAt` 系列 | `client/src/62-read.js` | **新增** | 前端 |
| `pause` / `play` 图标 | `client/src/42-icons.js` | **新增（`PATHS` 末尾追加 2 项）** | 前端 ⚠️ **【裁定】见 §5.6** |
| `scripts/verify-restore.mjs` 断言改造 | `scripts/verify-restore.mjs` | **已完成（联调，2026-12-09）** | 联调 ⚠️ 见 §10.1 |

**Host 侧唯一真新增 = `score` 路由 + `scoreChapter()`。** `lib/tts.js`、`lib/library.js`、`lib/lansync-server.js`、`lib/client-state.js`、`index.js`、`cordis.patch.yml`、`package.json` **全部不动**。

---

## 2. F2 · AI 给选定版本的章节稿打分（Host 侧唯一真新增）

### 2.1 路由方法名

**【裁定】定名 `score`（平铺，不加前缀）。**

理由（逐条对照既有命名实证）：

| 候选 | 判定 | 理由 |
|---|---|---|
| **`score`** | ✅ **采用** | 新增**顶层 AI 能力**，输出契约与 `proofread` / `revise` 完全不同。既有平铺 AI 方法已有三例：`models`（`routes.js:3291`）、`proofread`（`:3293`）、`revise`（`:3295`）。`dispatch` 里无 `case 'score'`（联调已 grep 确认），无冲突。 |
| `revise.score` | ❌ | 点号在既有代码里只表示「同一输出契约的变体」（`revise` / `revise.selection` / `revise.stream` / `revise.selection.stream` 全部返回 `{suggestions, model}`）。 |
| `ai.score` | ❌ | 既有 AI 方法**全部平铺**，没有任何 `ai.` 前缀存在。 |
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
| `focus` | `string` | 否 | **必须是逗号分隔的字符串，不能是数组**（既有 `handleRevise` 用 `str(payload.focus)`，`routes.js:425`，传数组会被 `str()` 压成 `''`）。取值：`'all'`（默认）或 6 个维度 key 的逗号组合。未知 key 忽略（与 `REVISE_FOCUS[id]` 查表行为一致）。`slice(0, 200)` | `"rhythm,dialogue"` |
| `sessionId` | `string` | 否 | `str()`；空串 → 既有常量 `WEB_AI_SESSION = 'nw-web'`（`routes.js:47`） | `"nw-web"` |

**不进入请求体的字段（明确排除）**：
- `versionId` / `chapterId` / `novelId` — 宿主不落盘、不需要标识；客户端自己持有。若前端误传，宿主**忽略**（不报错）。
- `signal` — 不是 body 字段。取消走 `NW.api(method, payload, { signal })`（客户端）或 `res.on('close')`（宿主，既有）。
- 任何凭据 / API Key — **禁止**出现在请求体与日志中（交付规范 §五.5）。

### 2.3 `POST novel-writer/api/score` — 响应 `data`

> ⚠️ **本样例已由联调按 §2.4 公式重算并改正**。草案 v0.10 的样例在 `focus:["rhythm","dialogue"]` 的同时回传了**基础权重** `20/20/20/15/15/10`（`total:74`），与它自己的 §2.4 公式矛盾。改正后见下（生效权重 `16/15/15/23/23/8`，`total:73`，推导过程见 §2.4.1）。

```json
{
  "score": {
    "total": 73,
    "dimensions": [
      { "key": "structure",  "label": "结构", "score": 70, "max": 100, "weight": 16, "comment": "开头两段铺得偏慢，第三章的转折来得太晚。" },
      { "key": "character",  "label": "人物", "score": 82, "max": 100, "weight": 15, "comment": "沈砚秋的动机立得住，但配角老周只是递线索。" },
      { "key": "diction",    "label": "语言", "score": 76, "max": 100, "weight": 15, "comment": "前半章形容词偏密，「淡淡的」重复了四次。" },
      { "key": "rhythm",     "label": "节奏", "score": 65, "max": 100, "weight": 23, "comment": "雨夜对话拖了六段，可以压到三段。" },
      { "key": "dialogue",   "label": "对话", "score": 72, "max": 100, "weight": 23, "comment": "台词都在交换信息，缺一句言外之意。" },
      { "key": "logic",      "label": "逻辑", "score": 80, "max": 100, "weight": 8,  "comment": "时间线自洽，只有灯油账目一处对不上。" }
    ],
    "summary": "这一章的骨架是好的，人物也立得住；主要问题在节奏与信息密度，读起来偏慢。",
    "suggestions": [
      { "dimension": "rhythm",    "text": "把雨夜对话从六段压到三段，把省下的篇幅给沈砚秋的独白。" },
      { "dimension": "diction",   "text": "「淡淡的」全章出现四次，删掉三处，换成具体的动作或物件。" },
      { "dimension": "character", "text": "给老周一个自己的目的，别让他只做递线索的人。" }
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
| `score.total` | `number` | 不可空 | **整数，0..100**。**【裁定 Q2】由宿主按 `dimensions` 与生效权重计算**，公式见 §2.4。**不得**取模型自报值（`modelTotal` 才是） | `73` |
| `score.dimensions` | `Array<ScoreDimension>` | 不可空 | **长度恒为 6，顺序恒定**（见 §2.4 表）。缺维度 → `score-parse-failed`（**不补 0 分**） | 见上 |
| `score.dimensions[].key` | `string` | 不可空 | 6 个枚举值之一（§2.4） | `"rhythm"` |
| `score.dimensions[].label` | `string` | 不可空 | 宿主固定中文标签，**不取模型输出**（防止模型改标签导致 UI 错乱） | `"节奏"` |
| `score.dimensions[].score` | `number` | 不可空 | 整数，`Math.max(0, Math.min(100, Math.round(Number(raw) \|\| 0)))`（与既有 `parseMatchJson` 的 `fit` 归一完全一致，`ai.js:1509`） | `65` |
| `score.dimensions[].max` | `number` | 不可空 | **恒为 100**（6 个维度同满分，便于 UI 横向比较） | `100` |
| `score.dimensions[].weight` | `number` | 不可空 | 该维度在本次请求中的**实际生效权重（百分比整数）**，**6 项之和恒为 100**。`focus` 会改权重（§2.4） | `23` |
| `score.dimensions[].comment` | `string` | 不可空 | 每维**一句**评语。`str().trim().slice(0, 120)`。**空串 → `score-parse-failed`**（评语是用户要看的核心，缺失即视为模型没按契约答） | `"雨夜对话拖了六段，可以压到三段。"` |
| `score.summary` | `string` | 不可空 | 总评。`str().trim().slice(0, 400)`。空串 → `score-parse-failed` | 见上 |
| `score.suggestions` | `Array<ScoreSuggestion>` | 不可空 | **长度恒为 3**。模型给少于 3 条 → `score-parse-failed`；给多于 3 条 → 取前 3 条 | 见上 |
| `score.suggestions[].dimension` | `string` | 不可空 | 6 个维度 key 之一，或 `''`（模型没指明）。未知值 → `''`（与既有 `MATCH_QUALITY` 的「未知即空」一致，`ai.js:1516`） | `"rhythm"` |
| `score.suggestions[].text` | `string` | 不可空 | `str().trim().slice(0, 160)`。空串 → 该条丢弃；丢弃后不足 3 条 → `score-parse-failed` | 见上 |
| `model` | `string` | 不可空 | `` `${target.provider}/${target.model}` ``（与 `revise` / `matchJournals` 完全一致，`ai.js:790` / `:1570`） | `"deepseek/deepseek-v4.1-flash"` |
| `focus` | `string[]` | 不可空 | **实际生效**的侧重维度（已过滤未知 key、去重，顺序按 §6.1 维度序）。无侧重时为 `[]` | `["rhythm","dialogue"]` |
| `scoredChars` | `number` | 不可空 | 实际送进模型的字符数（截断后）。整数 ≥ 1 | `3862` |
| `truncated` | `boolean` | 不可空 | `text.length > SCORE_MAX_CHARS` 时为 `true` | `false` |
| `modelTotal` | `number \| null` | **可空** | 模型自报的总分（归一到 0..100 整数）。模型没给或非法 → `null`。**仅供联调对拍，UI 不展示** | `78` |

### 2.4 六个评分维度（枚举，冻结）

| # | `key` | `label`（宿主固定） | `max` | 基础权重 | 为什么是这 6 个 |
|---|---|---|---|---|---|
| 1 | `structure` | 结构 | 100 | 20% | 章节作为**独立单元**最先被读者感知的东西：开头抓不抓人、结尾落不落地、段落推进有没有递进、有没有可以整段挪走的部分。复用既有 `ADVICE_KINDS` 的 `structure`，与 `revise` 的建议维度同词，前端可复用同一套标签。 |
| 2 | `character` | 人物 | 100 | 20% | 小说的核心。动机是否成立、行为是否前后一致、配角是不是只是工具人。 |
| 3 | `diction` | 语言 | 100 | 20% | 中文小说的文字质感是审稿第一眼：用词是否平庸、句式是否重复、有无翻译腔与形容词堆叠。 |
| 4 | `rhythm` | 节奏 | 100 | 15% | 章节级最常见的毛病：该紧的地方拖沓、该慢的地方一笔带过。 |
| 5 | `dialogue` | 对话 | 100 | 15% | 中文小说对话占比高，单独评才有区分度：台词像不像这个人会说的话、是不是每条都只在交换信息。 |
| 6 | `logic` | 逻辑 | 100 | 10% | 时间、因果、常识、道具与地点是否自洽。权重最低（多数章节这一项接近满分，不该主导总分），但**必须单列**——它是唯一一类「读者会直接出戏」的硬伤，混进别的维度就看不见了。 |

**为什么不是既有 11 个 `ADVICE_KINDS` 里的另外 5 个**（`pov` / `detail` / `emotion` / `redundancy` / `words`）：

- `pov`（视角）、`detail`（画面）、`emotion`（情绪）、`redundancy`（冗余）是**句子级**毛病。一章里通常只出现几处，作为独立维度会长期贴着满分，失去区分度；它们的分数被 `diction` 与 `rhythm` 吸收。这 4 项**继续留在 `revise` 的建议里**，不进打分。
- `words`（错别字 / 同音字 / 标点）是**机械错误**，不是「写作水平」。把它算进总分会惩罚一个文笔好但标点乱的作者，而且模型对它的判定噪声最大。**明确排除在打分之外。**

#### 2.4.1 加权公式（**【裁定 Q2】写死为可执行算术表达式**）

> 草案 v0.10 只写了「`round(W'[k] × 100 / ΣW')`，6 项取整后用『最大余数法』修正」，**最大余数法的并列裁决规则与舍入方向未定义**，不可执行、不可断言。本节补齐。

**记号**：`K` = §2.4 的 6 个 key，按表中顺序（`structure, character, diction, rhythm, dialogue, logic`）编号 `0..5`。

**步骤 1 — 基础权重**

```
W0 = { structure: 20, character: 20, diction: 20, rhythm: 15, dialogue: 15, logic: 10 }   // Σ = 100
```

**步骤 2 — `focus` 归一**

```
focusList = []
for key in 请求 focus 按逗号切分后的每一段（trim 后）：
  若 key ∈ K 且 key ∉ focusList：focusList.push(key)
若 focusList 含 'all' 或 focusList 为空：focusList = []
focusList 顺序一律按 K 的维度序重排（**不保留请求里的书写顺序**，保证可复现）
```

**步骤 3 — 生效权重 W**

```
若 focusList 为空：
  W = W0
否则：
  W'[k] = W0[k] × (focusList 含 k ? 2 : 1)              // 6 项，Σ ∈ [100, 200]
  S     = Σ_k W'[k]
  q[k]  = Math.floor(W'[k] × 100 / S)                   // 向下取整
  r[k]  = (W'[k] × 100 / S) − q[k]                      // 余数，∈ [0, 1)
  R     = 100 − Σ_k q[k]                                // 待分配余量，R ∈ [0, 5]
  // 最大余数法：按 r[k] 降序取前 R 个；r[k] 完全相等时按 K 的维度序升序取
  for k in sortBy(r[k] 降序, 维度序升序).slice(0, R): q[k] += 1
  W = q                                                  // 恒有 Σ_k W[k] === 100
```

**步骤 4 — 总分**

```
total = clamp(0, 100, Math.round( Σ_k ( dimensions[k].score × W[k] ) / 100 ))
```

- 舍入规则：**JavaScript `Math.round`**（正数四舍五入，`.5` 进位）。**禁止**用 `toFixed` / `parseInt` / 自定义银行家舍入。
- 因为 `ΣW === 100` 且 `dimensions[k].score ∈ [0,100]`，`Σ(score×W)/100 ∈ [0,100]`，`clamp` 只是防御性兜底。
- `dimensions[].weight` 回传的是 **W[k]**（生效权重），**不是** W0[k]。
- **【硬约束】`total` 必须由宿主按上式计算，不得直接采用 `modelTotal`。** 理由：模型自报总分与 6 个维度分经常互相矛盾，一个「维度平均 60 却报总分 85」的卡片会直接摧毁用户对分数的信任。这是**对模型输出的聚合**，不是本地启发式兜底——6 个维度分仍然 100% 来自真实模型调用。
- **【硬约束 · 基线 F2】分数必须来自真实模型调用。禁止**任何本地启发式 / 字数统计 / 关键词规则伪造分数；**禁止**在模型失败时返回 0 分或默认分。解析失败一律走 `score-parse-failed`。

**L2 断言样例（`scripts/verify-r241-score.mjs` 必须包含）**

| 用例 | 输入 | 期望 `W`（按维度序） | 期望 `total` |
|---|---|---|---|
| L2-W1 | `focus` 空；维度分 `70,82,76,65,72,80` | `[20,20,20,15,15,10]` | `Math.round(7415/100) = 74` |
| **L2-W2** | `focus = "rhythm,dialogue"`；维度分 `70,82,76,65,72,80` | `[16,15,15,23,23,8]` | `Math.round(7281/100) = 73` |
| L2-W3 | `focus = "logic"`；维度分全 `100` | `[18,18,18,14,14,18]` | `100` |
| L2-W4 | `focus = "rhythm,dialogue,rhythm,unknownkey"`（去重 + 过滤未知） | `[16,15,15,23,23,8]` | `73` |
| L2-W5 | 任意 `focus`；维度分全 `0` | 任意（Σ=100） | `0` |
| L2-W6 | 任意 `focus`；`Σ_k W[k]` | — | **必须精确等于 100** |

L2-W2 的推导（联调手算，供实现方对拍）：

```
W0            = 20, 20, 20, 15, 15, 10
W'            = 20, 20, 20, 30, 30, 10            (rhythm / dialogue ×2)      S = 130
W'×100/S      = 15.3846, 15.3846, 15.3846, 23.0769, 23.0769, 7.6923
q = floor     = 15, 15, 15, 23, 23, 7             Σq = 98,  R = 2
r             = .3846, .3846, .3846, .0769, .0769, .6923
排序（r 降序，并列按维度序）= logic(.6923), structure(.3846), character(.3846), diction(.3846), rhythm(.0769), dialogue(.0769)
取前 R=2     → logic, structure 各 +1
W             = 16, 15, 15, 23, 23, 8             ΣW = 100 ✓
total = Math.round((70×16 + 82×15 + 76×15 + 65×23 + 72×23 + 80×8) / 100)
      = Math.round(7281 / 100) = Math.round(72.81) = 73
```

### 2.5 `score` 的错误码

| `code` | 触发条件 | 前端可读提示（`NW.t` 文案） | 可重试 |
|---|---|---|---|
| `score-empty-text` | `text` 不是字符串，或 `text.trim()` 为空 | 「这一稿没有正文可以打分」 | ❌ 需用户换一稿 |
| `score-text-too-long` | `text.length > 120000` | 「正文太长（超过 12 万字），请选定单个章节的版本再打分」 | ❌ 需用户换一稿 |
| `model-unavailable` | `ctx.get('llm')` 缺失 / 无 `stream` 方法 / `resolveTarget()` 返回 `null`（`ai.js:71-73`、`:158-168`） | 「模型服务不可用，请先在 Harness 里登录一个模型提供方」 | ✅ 换模型 / 登录后重试 |
| `empty-model` | 模型回复经 `stripFences` 后 `trim()` 为空串（**复用既有 code**，`routes.js:438`） | 「模型这次没有返回内容（可能是推理占满了输出预算），请重试或换一个模型」 | ✅ `scoreSafe` 会自动换模型 |
| `score-parse-failed` | ① 剥围栏后找不到 `{`…`}`；② `JSON.parse` 失败（含一次尾逗号修复后仍失败）；③ 解析结果不是对象；④ 6 个维度缺任一；⑤ 任一维度 `comment` 为空；⑥ `summary` 为空；⑦ `suggestions` 有效条数 < 3 | 「模型返回的评分格式不对，请重试或换一个模型」 | ✅ |
| `score-upstream-failed` | 模型调用本身失败：`streamText` 抛出的非 `aborted` 错误（网络、上游 4xx/5xx、`chunk.type==='error'`、`finish.reason.kind==='error'`，`ai.js:385-408`） | 「模型调用失败：<上游原文>」 | ✅ |
| `aborted` | 用户取消 / 客户端超时 / 窗口关闭（既有 `streamText` 抛 `code:'aborted'`，`ai.js:404`；客户端 `abortedError`，`30-io.js:47`） | 「已取消打分」 | ✅ 用户主动重发 |

**【硬约束】归一化**：`handleScore` 必须把 `scoreChapter()` 抛出的**普通 Error**（无 `code`）显式包成 `RouteError('score-upstream-failed', <上游原文>)`。否则 `errorEnvelope()` 会把它归为 `internal-error`（`routes.js:191-198`），前端无法据此渲染可读错误态。**上游原文必须保留在 `message` 里**（不替换成笼统文案），且**不得**包含任何凭据。

**不允许出现的错误态**：返回 `{ok:true, data:{score:null}}`；返回全 0 分；返回缺维度的 `dimensions`；用 `internal-error` 承载模型失败。

### 2.6 `score` 的行为约定

| 项 | 约定 |
|---|---|
| **超时（客户端）** | **【硬约束】必须**用 `NW.api('score', body, { timeoutMs: AI_TIMEOUT_MS, signal })`。`AI_TIMEOUT_MS = 10 * 60 * 1000`（`30-io.js:13`）。**禁止**用默认的 `API_TIMEOUT_MS = 60 * 1000`（`30-io.js:12`）——长章节 + 推理模型必然超时，会被误判为「已取消」。 |
| **超时（宿主）** | 宿主**不设**自有超时。沿用既有 `res.on('close') → controller.abort()`（`routes.js:3500-3505`）：客户端断开即停止模型调用。 |
| **幂等** | 路由本身**无副作用**（宿主不落盘、不写文件、不改状态）→ 天然幂等。 |
| **重试** | `NW.ai.score` **不重试**（裸调用，与既有 `NW.ai.revise` 一致）。`NW.ai.scoreSafe` 走既有 `withModelFallback`（`30-io.js:719-745`）：依次尝试候选模型；`err.code === 'aborted'` **立即停止不重试**（既有约定，`30-io.js:740`）；全部失败后弹 `NW.askModel` 让用户挑一个再试一次（与 `reviseSafe` 一致，`30-io.js:594-625`）。 |
| **「重算是否覆盖旧分」** | 宿主不参与。**客户端语义**：`NW.db.setVersionScore(versionId, score)` **覆盖写**（同一 versionId 反复打分只保留最后一次）；`setVersionScore(versionId, null)` **清除**。UI 上「重新打分」= 直接覆盖，不保留历史分数（基线 F2 明确「已打分（可重算覆盖）」）。 |
| **正文超长** | **两级阈值**：① `> 20000` → 按**段落边界**截断（复用既有 `chunkByParagraphs` 的「绝不把段落切成两半」保证，`ai.js:174-213`），取前若干段使累计 ≤ 20000，响应 `truncated:true` + `scoredChars`；UI **必须**显式提示「正文较长，只评了前 N 字」。② `> 120000` → 直接 `score-text-too-long` 报错，**不静默截断**。 |
| **是否分块多轮打分** | **不分块**。理由：打分是**整体判断**，`structure`（开头/结尾）与 `rhythm` 在分块后每块都看不到全貌，逐块打分再平均会系统性压低这两维。截断 + 显式告知比伪造「整章分」诚实。 |
| **故障转移** | 由**客户端** `NW.ai.scoreSafe` 承担（宿主 `score` 路由不做转移，与既有 `revise` / `handleRevise` 的分工完全一致）。 |
| **流式** | **不做**。`score` 只有一元（unary）路由，不新增 `score.stream`。流式无法做模型故障转移（既有 `handleReviseStream` 的注释已明确这一点）。 |
| **取消** | 客户端 `AbortController` → `fetch` abort → 宿主 `res.on('close')` abort → `streamText` 抛 `code:'aborted'`。**UI 必须在请求中显示可点的「取消」。** |
| **`maxTokens`** | `SCORE_MAX_TOKENS = 8000`（= 既有 `MAX_TOKENS * 4`，`ai.js:750`）。**不得**用 `MAX_TOKENS = 2000`（`ai.js:22`）。理由：既有实测记录——推理模型 `deepseek-v4.1-flash` 在 4000 token 预算下把额度全用于思考、返回空串（`ai.js:743-749`）。 |
| **会话 id** | **【裁定 Q4 · 硬约束】** `sessionId: str(payload.sessionId) \|\| WEB_AI_SESSION`（与 `handleRevise` 完全一致，`routes.js:429`）。**必须传，不得省略。** |
| **LAN 暴露** | **【裁定 Q3】本轮不暴露**。`lib/lansync-server.js` 有独立路径白名单（只有 `/nw/v1/ai/proofread` 与 `/nw/v1/ai/revise`，`lansync-server.js:310`）→ `score` 不会暴露到 LAN 手机端。**不改 `lansync-server.js`。** |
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
//     model: string, focus: string[], scoredChars: number, truncated: boolean, modelTotal: number | null,
//   }>
```

**实现要求（契约层约束）**：

1. **【裁定 Q4 · 硬约束 · 阻断】`scoreChapter` 必须直接用 `streamText` + `withSystem`，照 `revise` 的写法（不是照 `matchJournals`），并且必须传 `sessionId`。这不是「二选一」，是硬要求。**
   - **禁止用 `chatOnce`。** 联调已独立核实：`chatOnce`（`ai.js:1375-1391`）构造的 request **不带 `sessionId`**（`ai.js:1383-1389` 只拼 `provider / model / messages / maxTokens`，外加 `if (signal) request.signal = signal`），而 OpenCode 系 provider 无 session id 会 **400 MissingSessionID**。用 `chatOnce` 会让 `score` 在这类 provider 上必然失败，且失败表现为上游 400，前端只能看到一句「模型调用失败」。
   - **禁止照 `matchJournals` 的写法。** 联调已独立核实：`matchJournals` 的 `streamText` 调用（`ai.js:1562-1568`）同样**不带 `sessionId`**。它是**既有缺陷，本轮不修**（登记见 §12.1 Q22），但**绝不能被当成范例抄**。
   - **必须照 `revise`（`ai.js:688-791`）的写法**，逐项对齐：

     | 步骤 | `revise` 的做法（`ai.js` 行号，联调已核对） | `scoreChapter` 必须照做 |
     |---|---|---|
     | 服务检查 | `const llm = llmService(ctx); if (!llm \|\| typeof llm.stream !== 'function') throw new Error('模型服务不可用')`（689-690） | 同（两种抛法都要保留） |
     | 目标解析 | `const target = await resolveTarget(ctx, provider, model); if (!target) throw new Error('模型服务不可用')`（695-696） | 同 |
     | 取消前置检查 | `if (signal && signal.aborted) throw Object.assign(new Error('已取消'), { code: 'aborted' })`（729） | 同（**必须带 `code:'aborted'`**，见下方注 2） |
     | 提示词组装 | `withSystem(SYSTEM, '…正文…')`（731-734） | `withSystem(SCORE_SYSTEM, …)` |
     | 调用 | `streamText(llm, { provider, model, messages:[{role:'user',content:[{type:'text',text:prompt}]}], maxTokens, signal, ...(sessionId ? { sessionId } : {}) })`（735-756） | 同形，**`...(sessionId ? { sessionId } : {})` 必须存在** |
     | sessionId 注释 | 752-754（说明为什么需要） | 建议照抄同样的注释，便于后续维护者理解 |

   - **路由侧必须传**：`scoreChapter(ctx, { …, sessionId: str(payload.sessionId) || WEB_AI_SESSION })`，与 `handleRevise` 完全一致（`routes.js:429`，常量 `WEB_AI_SESSION = 'nw-web'` 在 `routes.js:47`；全仓共五处同样写法：`:402` / `:429` / `:471` / `:538` / `:605`）。**契约要求 `scoreChapter` 的 `sessionId` 形参存在（§2.7 签名已列）**；实现方不得因为「客户端没传」就省略它。
   - **注 1（为什么照 `revise` 而不是 `matchJournals`）**：`revise` 是本项目里唯一一条「Web 端 + 需要 session 路由元数据」的 AI 路径，它的 request 形状已经在真实 provider 上验证过；`matchJournals` 走的是另一条未带 session 的路径，照抄会把已知缺陷复制进新功能。
   - **注 2（`aborted` 的来源有两个）**：① `scoreChapter` 自己的前置检查（照 `revise:729`）；② `streamText` 内部在 `chunk.type === 'finish' && chunk.reason.kind === 'aborted'` 时抛 `Object.assign(new Error('校对已取消'), { code: 'aborted' })`（`ai.js:403-405`）。**两者的 `code` 都是 `'aborted'`**，但 `streamText` 抛的 message 是写死的「校对已取消」（不区分校对/评分）。**路由必须按 `code === 'aborted'` 判定取消，不得按 message 判定**；`withModelFallback` 也靠 `code` 决定不重试（`30-io.js:740`）。**本轮不改 `streamText` 的这条 message**（它被 `proofread` / `revise` 共用，改了会动既有功能）。
   - **【裁定 A-07 · 主理人 2026-12-09 补冻 · 硬约束】** `handleScore` 与 `scoreChapter` 判定「用户取消」**必须**用 `err.code === 'aborted'`，**绝对禁止**任何 `message.includes(...)` 形式的取消判定（例如 `message.includes('已取消')` / `message.includes('校对已取消')`）。理由：`streamText` 的 message 写死「校对已取消」且与 `proofread` / `revise` 共用，本轮不改；一旦将来有人改文案，按 message 判定会**静默把「用户取消」误判为「模型失败」**，用户点了取消却看到报错。**Phase 3 联调必须 `grep` 确认实现里没有任何 `message.includes` 形式的取消判定 —— 命中即阻断级 FAIL。**
2. **必须复用既有 `stripFences(raw)`**（`ai.js:230-236`）做围栏剥离。模型会加 ```json 围栏、会前后多说话，这一步不能省。
3. **新增 `parseScoreJson(raw)`**，容错策略照既有 `parseAdviceJson`（`ai.js:566-595`）：`stripFences` → `indexOf('{')` / `lastIndexOf('}')` → `JSON.parse` → 失败则做**一次**尾逗号修复（`slice.replace(/,\s*([\]}])/g, '$1')`）→ 再失败则 `console.warn` 前 200 字符并**抛出 `code:'score-parse-failed'`**（注意：既有 `parseAdviceJson` 在这里 `return []`，`parseScoreJson` **必须抛**，因为「解析失败」是明确错误态而不是「没有建议」）。
4. **维度查找必须按 key 白名单**：模型可能把 `rhythm` 写成 `节奏`、写成 `Rhythm`、或漏掉一维。归一：先 `trim().toLowerCase()`，再查 6-key 白名单；**6 个维度必须全部命中**，缺任一 → `score-parse-failed`（**不补 0 分**）。多余维度忽略。
5. **【裁定 A-09 · 主理人 2026-12-09 补冻】新增导出纯函数 `computeScoreTotal(dimensions, focusList)`**（§2.4.1 的实现），**不依赖 ctx**，供 L1/L2 直接断言。

   **返回形状（冻结，v1 原缺口已补）**：

   ```js
   computeScoreTotal(dimensions, focusList) → {
     total:    number,     // 加权总分，Math.round 舍入（§2.4.1 步骤 4），clamp 0..100
     weights:  number[],   // 按 §2.4 维度序（即 SCORE_DIMENSIONS 顺序），恒 Σ === 100
     focus:    string[],   // 实际生效的 focus 列表（去重 + 过滤未知 key 之后，不是入参原样）
   }
   ```

   | 约束 | 说明 |
   |---|---|
   | **参数 `focusList`** | 接受**字符串或数组**（内部按 §2.4.1 步骤 2 归一：`Array.isArray(focus) ? focus : String(focus).split(',')`） |
   | **`weights` 的顺序** | **必须是 §2.4 维度序**（`structure, character, diction, rhythm, dialogue, logic`），**不是 `focus` 的传入序**。同一组 focus 无论书写顺序如何，产出的 `weights` 必须逐位相同（可复现） |
   | **`focus` 的语义** | **生效后**的列表：去重 + 过滤未知 key + **按维度序重排**。**不是入参原样**。`'all'` 或空 → `[]` |
   | **`Σ weights === 100`** | 恒成立（最大余数法保证，§2.4.1 步骤 3） |
   | **失败行为** | 维度缺任一 / 分数非数字 → **抛 `code:'score-parse-failed'`**（与 `parseScoreJson` 一致，**不补 0 分**） |

   **L2 断言必须按此形状写**：**L2-W4**（入参 `focus = "rhythm,dialogue,rhythm,unknownkey"`）的 `focus` 断言值必须是 **`['rhythm','dialogue']`**（去重 + 过滤 `unknownkey` + 按维度序 —— `rhythm` 下标 3 在 `dialogue` 下标 4 之前），**不是入参原样**。

   **✅ 联调独立对拍（2026-12-09，不依赖后端自述结论）**：联调直接 `import` 后端 `lib/ai.js` 的 `computeScoreTotal`，对 §2.4.1 的 **L2-W1..W6 逐值对拍，全部通过**：

   | 用例 | 入参 | 实测 `weights` | 实测 `total` | 实测 `focus` | 结论 |
   |---|---|---|---|---|---|
   | L2-W1 | `focus` 空；分 `70,82,76,65,72,80` | `[20,20,20,15,15,10]` | `74` | `[]` | ✅ 与契约一致 |
   | L2-W2 | `"rhythm,dialogue"`；同分 | `[16,15,15,23,23,8]` | `73` | `['rhythm','dialogue']` | ✅ 与手算推导一致 |
   | L2-W3 | `"logic"`；分全 `100` | `[18,18,18,14,14,18]` | `100` | `['logic']` | ✅ |
   | L2-W4 | `"rhythm,dialogue,rhythm,unknownkey"` | `[16,15,15,23,23,8]` | `73` | **`['rhythm','dialogue']`** | ✅ 去重 + 过滤 + 维度序 |
   | L2-W5 | 任意 `focus`；分全 `0` | `[18,17,17,26,13,9]`（`focus=rhythm`） | `0` | `['rhythm']` | ✅ Σ=100 |
   | L2-W6 | 7 组 `focus`（含 `all` / 空串 / `unknown` / 全 6 维） | Σ 全部 = 100 | — | — | ✅ **恒成立** |
   | 附加 | `focus` 传**数组** `['dialogue','rhythm']` | `[16,15,15,23,23,8]` | `73` | `['rhythm','dialogue']` | ✅ **按维度序重排，不保留传入序** |

   同时核对常量：`SCORE_DIMENSIONS` 顺序与 §2.4 逐字一致 ✓；`baseWeight` `20,20,20,15,15,10` Σ=100 ✓；`SCORE_MAX_CHARS=20000` / `SCORE_HARD_MAX_CHARS=120000` / `SCORE_MAX_TOKENS=8000` ✓；**`SCORE_SYSTEM` 非空（979 字符）且含全部 6 个维度 key** ✓（**A-08 满足**）。
6. **不写任何本地评分逻辑**。除 §2.4.1 的权重聚合（纯算术）外，不得出现任何「按字数/段落数/标点密度推算分数」的代码。
7. **【硬约束】导出常量**（供 L1 自检与联调对拍）：`SCORE_DIMENSIONS`（6 项 `{key,label,baseWeight}`，顺序即 §2.4 顺序）、`SCORE_MAX_CHARS`（20000）、`SCORE_HARD_MAX_CHARS`（120000）、`SCORE_MAX_TOKENS`（8000）、`SCORE_SYSTEM`（评分 system prompt 字符串）。
   - **`SCORE_SYSTEM` 必须导出**（**【裁定 A-08 · 主理人 2026-12-09 补冻】** + 草案 v0.11 §2.7-#6，联调采纳）。**L1 必须断言它非空且含全部 6 个维度 key。**联调已实测：`SCORE_SYSTEM` 非空（979 字符）且 6 个 key 全部命中 ✓。理由：`withSystem(SCORE_SYSTEM, …)` 是本节 #1 硬要求的组装方式；L1 自检要断言「system prompt 非空且含 6 个维度的 key」，不导出就只能靠读源码字符串，无法断言。
   - `SCORE_SYSTEM` 的内容约束（措辞由实现方定，约束由契约钉死）：① 必须要求模型「只输出 JSON，不要任何解释文字、不要 markdown 围栏」；② 必须列出 6 个维度的 **key 与中文 label 一一对应**，且要求 key 用英文小写（因为本节 #4 的归一只能容忍大小写/空白差异，不能做中英映射）；③ 必须声明每个维度的 `score` 取值范围 `0..max`（§2.4）；④ **不得**要求模型输出总分（`total` 由宿主算，见 §10.3 H-2 / Q2）；⑤ **不得**把正文内容复述进输出（避免无谓 token 与泄漏）。

### 2.8 `versions.score` 落盘结构（**【裁定 Q-05】**）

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

**存储形态：明文，不加密**（**【裁定 Q-05】** 原文：「明文元数据，与加密的 `content` 并存」）。**【裁定 Q12】锁屏态不隐藏分数**——分数不含正文，隐藏反而让用户困惑「我明明打过分」。

**新增 `NW.db` 方法**

```js
NW.db.setVersionScore(versionId, score /* VersionScore | null */) : Promise<Version | undefined>
```

| 项 | 约定 |
|---|---|
| 读取方式 | **【硬约束】必须用 `readOne('versions', id)`（原始行），禁止用 `getVersion(id)`（已解密）**。否则会把明文写回 `content` 字段，破坏 `enc:v1:` 密文形态（既有 `saveChapterContentUnlocked` 的数据丢失守卫就是防这个，`10-db.js:1192-1218`）。 |
| 写入方式 | `writeBatch([{store:'versions', type:'put', value: Object.assign({}, raw, { score })}])`；`score === null` 时 `delete next.score`。 |
| 并发 | **必须包在 `serialise('chapter', …)` 里**（与既有 `setFinalVersion` / `deleteVersion` 一致，`10-db.js:1366-1388` / `:1391-1414`），避免与 `saveVersion` 的 50 条裁剪竞态。 |
| 失败 | `writeBatch` 返回 `false` → `throw new Error('保存评分失败')`（与既有 `setFinalVersion` 的抛错风格一致）。**禁止**静默返回。 |
| 通知 | 成功后 `notify()`。 |
| 返回值 | `Object.assign({}, next, { content: '' })`（不解密，避免在锁屏态抛错） |

**读兼容（联调已独立核实，零改动）**：

| 读路径 | 源码（联调核对） | 是否带出 `score` |
|---|---|---|
| `getVersion(id)` | `hydrateVersion`（`10-db.js:648-657`）：`Object.assign({}, record, { content })`，**并重算 `out.words`、在 `flag.locked` 时追加 `out.locked = true`** | ✅ 自动带出，**无需改动** |
| `listVersions(chapterId, {meta:true})` | `Object.assign({}, rows[i], { content: '' })` + 重算 `words`（`10-db.js:1353-1358`） | ✅ 自动带出，**无需改动** |
| `listVersions(chapterId)` | 走 `hydrateVersion` | ✅ 自动带出 |
| `dump()` / `replaceAll()` | 整行读写（`10-db.js:2131-2164` / `:2228-2252`） | ✅ 自动进 JSON 备份与恢复 |
| `deleteVersion(id)` | 删整行（`10-db.js:1391-1414`） | ✅ 分数随版本同删（**符合 Q-05**） |

**客户端前置守卫（不进宿主）**：若 `getVersion(id)` 返回的 `version.locked === true`（`hydrateVersion` 在 `openContent` 置 `flag.locked` 时打上，`10-db.js:655`），**禁止**调用 `NW.ai.score`，UI 提示「这一稿已加密且当前处于锁定状态，请先解锁」。

**`saveVersion` 的 50 条裁剪对分数的影响（联调核实）**：`saveVersion`（`10-db.js:1272-1337`）构造的 `version` 对象是**字面量**（只含 `id / chapterId / content / words / createdAt` + final 分支的 `kind / label / note`），**不带 `score`** → 新建的自动快照永远无分数。裁剪只删 `kind !== 'final'` 的自动快照（`10-db.js:1322-1334`）→ 给自动快照打的分会随版本一起被裁掉；**final 版本永不裁剪** → final 的分数永久保留。符合预期。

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

> **本节按主理人补冻裁定 Q-09 / Q-10 编写。** 大纲是**任意深度 n 叉树**（不是两级列表），呈现为思维导图画布；布局 / 连线 / 缩放平移 / 拖拽**全部自研，零第三方库**（Q-10）。**不做列表视图**——思维导图是唯一视图，避免双份界面与状态不一致。

### 3.1 store 定义

| 项 | 值 |
|---|---|
| store 名 | `outlines` |
| `keyPath` | `id` |
| 索引 | `byNovelId` → `novelId`，`unique: false` |
| 建表位置 | `onupgradeneeded` 内，**既有 `lore` 块之后**（`10-db.js:251-254` 之后，try 块内） |
| DB 版本 | `DB_VERSION` **5 → 6**（`10-db.js:24`） |
| 加密 | **不加密**（大纲不含正文，与 `lore` 同策略） |

**索引够不够用——够用。** 理由：
- 一本书 = 一份大纲树，读取永远是「取整本书的大纲再在内存里建树排序」，与既有 `listChapters`（`readAll` + filter + `orderChapters`，`10-db.js:843-856`）同一模式。
- **不需要 `byParentId`**：建树在内存里一次 O(n) 完成（`Map<id, node>`），一本书大纲是百级节点量级。
- **不需要 `byChapterId`**：反向查找在内存里扫一遍即可；孤儿判定走 `chapters` 主键读。
- **复合索引 `(parentId, order)` 也不需要**：IDB 的 `getAll(key)` 只能按单一索引键取，排序无论如何都要在内存里做。

### 3.2 `Outline` 记录字段表（**持久化形状 · 完整**）

| 字段名 | 类型 | 必填 | 校验规则 | 示例 |
|---|---|---|---|---|
| `id` | `string` | 是 | `uid('outline')` = `outline_<uuid>`；**调用方不得自带**，`createOutline` 强制覆盖 | `"outline_3f2a…"` |
| `novelId` | `string` | **必填** | `String(input.novelId \|\| '')`，空 → `createOutline` 返回 `undefined`（不抛，与既有 `createLore` 一致，`10-db.js:2060-2069`） | `"novel_9c1b…"` |
| `parentId` | `string \| null` | 否 | 缺省 `null`（= 中心主题的直接子节点 / 一级分支）。**任意深度**，不限于两级。写入时必须满足 §3.4 的三条不变量 | `"outline_7d4e…"` |
| `chapterId` | `string \| null` | 否 | 缺省 `null`（= 未绑定）。非 `null` 时**不校验章节是否存在**（允许孤儿，见 §3.10）。类型非字符串 → `null` | `"chapter_2b8f…"` |
| `title` | `string` | **必填** | `String(x).trim().slice(0, 80)`；`trim()` 后为空 → 回落 `'未命名大纲'`（与既有 `createChapter` 的 `\|\| '未命名章节'` 一致，`10-db.js:896`）。UI 应在提交前拦空 | `"第一卷 灯下"` |
| `summary` | `string` | 否 | `String(x == null ? '' : x).slice(0, 2000)`。**不 trim**（保留用户换行） | `"沈砚秋在雨夜发现账本对不上。"` |
| `order` | `number` | 是 | 整数 ≥ 0。**作用域 = 同一 `novelId` 下同一 `parentId` 的兄弟组**。组内**连续 0..n-1**（由 `moveOutline` / `deleteOutline` 重排保证，见 §3.6） | `0` |
| `collapsed` | `boolean` | 是 | **恒写键**，`cleanOutline` 输出 `data.collapsed === true`（严格布尔比较，**不用 `!!` 兜底**，避免字符串 `'false'` 被当真）。默认 `false`。读层归一：缺失 / 非布尔 → `false` | `false` |
| `createdAt` | `number` | 是 | epoch ms，`createOutline` 时 `now()`；**`updateOutline` 不得改** | `1765286400000` |
| `updatedAt` | `number` | 是 | epoch ms，每次 mutation 置 `now()` | `1765286520000` |

**【硬约束】上表是 `outlines` 的完整持久化形状。** 前端**不得**往行里写 §6.3c 负面清单里的任何字段。

**新增 `cleanOutline(input)`**（照 `cleanLore` 的形状，`10-db.js:2030-2042`）：`novelId` 空 → 返回 `null`（调用方据此返回 `undefined`）；其余按上表归一。**不裁剪 `id` / `createdAt` / `updatedAt`**（这三个由 `createOutline` / `updateOutline` 各自负责，与 `createLore` 用 `Object.assign({id, createdAt, updatedAt}, clean)` 的分工一致，`10-db.js:2064`）。

**`collapsed` 为什么恒写键，而 `lore.journal` 是「非空才写键」**：
- `journal` 是**数组**，省略即空，且 `lore` 是**既有 store**，省略键是为了让既有 4 类卡的落盘形态逐字节不变（§4.3）。
- `collapsed` 是**布尔**，省略与 `false` 语义相同但形态不统一；`outlines` 是**全新 store**，没有既有行需要保持形态，恒写键让「每行都有 `collapsed`」成为可断言的不变量（L1/L2 可直接 `assert('collapsed' in row)`）。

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
| **O-1 无环** | 对任意行，沿 `parentId` 向上走必须在 ≤ N 步内到达 `null`（N = 该书行数）。**不存在环** | `createOutline` / `updateOutline` / `moveOutline` 在写前检查；违反 → **拒绝** | `orderOutlines` 的 `seen` 集合防无限递归（既有 `orderChapters` 同一手法，`10-db.js:828`）；环残留节点按 `outlineSort` 追加在末尾 |
| **O-2 父存在且同书** | `parentId !== null` 时，必须存在 `id === parentId` 且 `novelId` 相同的 `outlines` 行 | 同上；违反 → 拒绝 | 父不存在的行被 `orderOutlines` 归入 leftovers 追加在末尾（既有同款处理，`10-db.js:835-839`） |
| **O-3 非自父** | `parentId !== id` | 同上；违反 → 拒绝 | — |

**「拖进自己的子树」为什么是 O-1 的具体化**：把节点 A 拖到 A 的后代 B 之下，会让 `B.parentId` 链最终回到 A，形成环。判定方法**必须复用既有 `collectDescendants(rows, rootId)`**（`10-db.js:1079-1104`，联调已核实：store 无关、自带 `seen` 防环、返回所有后代 id 且**不含 rootId**）：

```js
const descendants = collectDescendants(all, id);          // 全部后代 id
if (newParentId !== null && descendants.indexOf(newParentId) >= 0) return false;   // 拖进自己的子树 → 拒绝
if (newParentId === id) return false;                     // 自父 → 拒绝
```

**拒绝时的行为（硬约定）**：
- `createOutline` / `updateOutline` 返回 `undefined`（**不抛**，与既有 `updateLore` 返回 `undefined` 一致，`10-db.js:2071-2082`）。
- `moveOutline` 返回 **`false`**（**不抛**），前端**必须**把被拖的节点回弹到原位，并 `NW.ui.toast('不能把节点拖进它自己的分支里', 'warn')`。
- **【硬约束】禁止「静默降级为 `parentId = null`」**——那会把整棵子树无声地提到顶层，是一个用户看不见的数据变更。

**只读诊断（供 L1 / L2 自检断言 O-1..O-3）**：

```js
NW.db.checkOutlines(novelId) : Promise<{
  ok: boolean,
  problems: Array<{ code: 'cycle' | 'missing-parent' | 'cross-novel-parent' | 'self-parent' | 'order-gap' | 'bad-collapsed' | 'read-failed', id: string, detail: string }>
}>
// 纯读，绝不写盘。读失败 → { ok:false, problems:[{code:'read-failed', …}] }
```

`order-gap` 指同兄弟组内 `order` 不连续（有空洞或重复）。**`checkOutlines` 只报告不修复**——修复是写操作，必须由用户在 UI 上显式触发（拖拽一次即自动重排）。**L1/L2 自检用它断言 O-1..O-3，FAIL 即阻断交付。**

### 3.5 排序规则（任意深度，照既有 `chapters` 的算法，**复制不重构**）

```
outlineSort(a, b):
  oa = Number(a.order) || 0;  ob = Number(b.order) || 0
  if (oa !== ob) return oa - ob
  return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0)

orderOutlines(rows):                     // 与既有 orderChapters 同构（10-db.js:809-841）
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

**联调已独立核实**：既有 `orderChapters` 的 `walk` **本来就是递归的**（`10-db.js:827-833`），天然支持任意深度，不是两级专用。`orderOutlines` 逐字复制即可，**不需要**为 n 叉树改算法，**更不需要改 `orderChapters`**。

**【裁定 Q9】决策：复制一份 `outlineSort` / `orderOutlines`，不把 `orderChapters` 重构成通用函数。** 理由：`orderChapters` 在 2000+ 章节的热路径上（`CONTRACT.md` §5 明确要求「Must stay usable at 2000+ chapters」），并被 `verify-read-*` / `verify-shelf-detail` 等多个门禁覆盖；抽通用函数对用户零收益，却把回归面扩大到既有章节树。**登记为技术债（§12-Q9）。**

**`order` 在任意深度下如何保证同级有序**：
- **沿用 `(parentId, order)`**：`order` 的作用域是「同一 `novelId` + 同一 `parentId` 的兄弟组」，与深度无关。任意深度下每一层各自是一个兄弟组，各自连续 0..n-1。
- **不引入全局序号 / 路径字符串**（如 `'/0/2/1'`）：路径字符串在拖拽改父时要重写整棵子树的路径，200+ 节点下是 O(n) 写放大。
- **不引入 `prevId` / `nextId` 链表**：链表让「读整棵树」从一次 `getAll` 变成多次点查，且一次写坏就断链。

### 3.6 `moveOutline` 的完整重排规则

```js
NW.db.moveOutline(id, newParentId, orderIndex) : Promise<boolean>
```

```
 1. all = await readAllStrict('outlines')            // 严格读：拖拽落盘失败必须让 UI 回弹，不能静默
 2. current = all.find(r => r.id === id)
    不存在 → return false
 3. newParentId 归一：null / undefined / '' → null；否则 String(newParentId)
 4. 不变量检查（§3.4）：
    a. newParentId === id                                     → return false   (O-3 自父)
    b. newParentId !== null 且 all 中无此 id                    → return false   (O-2 父不存在)
    c. newParentId !== null 且该行 novelId !== current.novelId   → return false   (O-2 跨书)
    d. newParentId ∈ collectDescendants(all, id)               → return false   (O-1 成环)
 5. oldParentId = current.parentId == null ? null : String(current.parentId)
 6. newSiblings = all.filter(r => r.id !== id && r.novelId === current.novelId && norm(r.parentId) === newParentId)
                   .sort(outlineSort)
 7. insertAt = Number.isFinite(Number(orderIndex))
                ? max(0, min(newSiblings.length, floor(Number(orderIndex))))
                : newSiblings.length                      // 缺省 = 落到末尾
 8. ordered = newSiblings.slice()
    ordered.splice(insertAt, 0, { ...current, parentId: newParentId, updatedAt: now() })
 9. ops = []
    ordered.forEach((row, i) => {
      // 【联调补正 · 硬约束】必须带 `|| row.id === id`。
      // 既有 moveChapterUnlocked（10-db.js:1067-1072）的判据是
      //   `if (Number(row.order) !== i || row.id === id)`。
      // 草案 v0.10 只写了 `Number(row.order) !== i`，会导致：
      // 被拖节点若旧 order 恰好等于新下标，该行不进 ops → parentId 变更
      // 被静默丢弃（节点「跳回去」且用户看不出来）。这是数据丢失，必须带。
      if (Number(row.order) !== i || row.id === id) ops.push(put({ ...row, order: i }))
    })
10. if (newParentId !== oldParentId):
      oldSiblings = all.filter(r => r.id !== id && r.novelId === current.novelId && norm(r.parentId) === oldParentId)
                       .sort(outlineSort)
      oldSiblings.forEach((row, i) => { if (Number(row.order) !== i) ops.push(put({ ...row, order: i })) })
11. if (!ops.length) return true                       // 位置没变，不写盘
12. ok = await writeBatch(ops)
    if (!ok) throw new Error('移动大纲失败：IndexedDB 写入未完成')
    // 【联调补正】草案 v0.10 写成 `'移动大纲失败：IndexedDB 写入未完成' + detail`，
    // 但算法里从未定义 `detail`，会拼出字符串 "undefined"。已删除该变量。
13. notify();  return true
```

**第 10 步是与既有 `moveChapterUnlocked` 的有意差异**（联调已核实 `10-db.js:1035-1076` 只重排目标组，旧父组会留下 `order` 空洞，例如 `[0,1,3]`）。大纲**两组都重排**，理由：
- 「同兄弟组内 `order` 连续 0..n-1」是 §3.4 之外的可断言不变量，`checkOutlines` 的 `order-gap` 能直接查出空洞。
- 思维导图拖拽后要按 `order` 重算插入指示器；空洞会让「插到第 2 位」和「插到第 3 位」在视觉上无法区分。
- 代价：跨父拖拽多写几行（一个兄弟组，通常 < 20 行），可忽略。

**【裁定 · 本轮不补】是否也给 `chapters` 补旧组重排？——不补。** `chapters` 是既有功能，动了就违反「不要动其他功能」；它的空洞在功能上无害（`chapterSort` 只做数值比较，`createChapter` 用 `maxOrder + 1`）。登记为 §12-Q17。

**【硬约束】`moveOutline` 必须包在 `serialise('chapter', …)` 里**（见 §1.2）。**不改 `serialise` 本身**（零改动）。后果：大纲写操作与章节创建/移动/删除**串行**。200+ 节点下一次 `moveOutline` 只写十几行，串行代价可接受。

**拖拽 UX 的两条数据层硬约束**：
1. **拖拽过程中不写盘。** 只有 `pointerup` 落定后调**一次** `moveOutline`。拖拽中的视觉反馈全部是前端本地状态（`dragState`）。否则一次拖拽会产生几十次 IDB 事务。
2. **拖入一个 `collapsed: true` 的节点前，前端必须先 `setOutlineCollapsed(newParentId, false)`**，否则节点落进去就看不见（父节点是折叠的），用户会以为节点丢了。`moveOutline` **不改** `collapsed`（它只改 `parentId` / `order` / `updatedAt`）——**这是前端责任，但必须在契约里写死，否则这是一个必现的「节点消失」缺陷。**

### 3.7 `collapsed` 字段

| 项 | 约定 |
|---|---|
| **默认值** | `false`。`createOutline` 不接受 `collapsed` 入参（新建节点一律展开） |
| **类型校验** | `cleanOutline`：`data.collapsed === true`（**严格布尔**）。`'false'` / `1` / `null` / `undefined` 一律 → `false`。读层同样归一 |
| **落盘时机** | **每次 toggle 立即落盘**，走 `NW.db.setOutlineCollapsed(id, collapsed)`（单行 `put`，一个事务）。**不批量、不延迟、不 debounce** —— 折叠是用户显式动作，延迟落盘会在「折叠后立刻关掉对话框」时丢状态 |
| **写盘量** | 一次 toggle = **1 行 put**。`notify()` 照常触发（保持订阅一致性），但前端**必须乐观更新本地 state，不得因此重新布局**（见 §3.9 性能规则） |
| **删除子树时如何清理** | **无需清理。** `deleteOutline(id)` 的语义是「连同全部子孙一起删」（`id` + `collectDescendants(all, id)` 全部进同一批 `delete`），`collapsed` 随行一起消失。**【硬约束】本轮只有这一种删除语义，不做「只删节点、子节点提升到祖父」**——若将来要加，必须升版。 |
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
// 【联调补正 · 硬约束】writeBatch 返回 false → throw new Error('创建大纲失败')
//   （草案 v0.10 未规定写失败行为；既有 createLore 抛 '保存设定失败'、createChapter 抛
//    '创建章节失败'，禁止静默返回 undefined —— 那会让 UI 以为创建成功）
// 成功后 notify()

NW.db.updateOutline(id, patch) : Promise<Outline | undefined>
// patch 只接受 { title?, summary?, parentId?, chapterId? }
//   —— order 只能经 moveOutline 改；collapsed 只能经 setOutlineCollapsed 改
//   （把这两个从通用 patch 里摘出来，是为了防止「改标题顺手把 order 写坏」）
//   收到 order / collapsed 键时静默忽略（不抛）
// parentId 违反 O-1..O-3 → undefined
// 记录不存在 → undefined
// 写失败 → throw new Error('保存大纲失败')（禁止静默）

NW.db.setOutlineCollapsed(id, collapsed) : Promise<Outline | undefined>
// 专用轻量写：只改 collapsed + updatedAt，单行 put
// 记录不存在 → undefined；写失败 → throw new Error('保存折叠状态失败')

NW.db.deleteOutline(id) : Promise<boolean>
// 连同 collectDescendants(all, id) 全部子孙一起删，同一批 delete
// **不删章节**（章节是正文，大纲是备忘；与 lore 同策略）
// **【裁定 Q5】不进回收站**（见 §3.13 与 §12-Q5）
// 删后重排父兄弟组的 order 为 0..n-1（避免留下空洞）
// 记录不存在 → false；写失败 → throw new Error('删除大纲失败')

NW.db.moveOutline(id, newParentId, orderIndex) : Promise<boolean>
// 见 §3.6 完整算法。被拒 → false（前端回弹）；写失败 → throw

NW.db.bindOutlineChapter(id, chapterId | null) : Promise<Outline | undefined>
// 只改 chapterId；不校验章节存在性（允许孤儿，见 §3.10）

NW.db.checkOutlines(novelId) : Promise<{ ok, problems }>
// 只读诊断，见 §3.4
```

**【裁定 Q5 · 硬约束】删除节点不进回收站，UI 必须显式告知「删除后无法恢复」**：
- 大纲节点**只在 `deleteNovel` 时随书进回收站**（§3.13）。
- 节点级删除**必须**用既有 `NW.ui.confirm({ danger: true })`（`40-ui.js:424-437`），文案必须同时包含 ①「会连同 N 个子节点一起删除」（N = `descendantCount`，**必须取 `enrich` 派生值**）②「**删除后无法恢复**」。
- **【裁定 Q19 补冻】** 完整 8 条细则见 **§3.14 U-14**。要点：叶子节点（`descendantCount === 0`）**不得**出现「子节点」字样但**仍必须** `danger: true`；用户取消 → 不得发起任何写盘、不得先乐观移除节点。**Phase 3 必须两种节点各实测一次并截图，阻断级。**
- 理由：进节点级回收站要改 `trash.payload` 结构 + `restoreTrash` 分支 + `verify-no-notes` 字面量断言 + `verify-data-audit` delete 测试，回归面远大于收益。

**【裁定 Q6 · 硬约束】「生成章节」= 空正文 + 大纲标题，UI 必须显式标注「正文待写」**：

```
1. chapter = await NW.db.createChapter(novelId, { title: outline.title, parentId: null })
   // 既有方法，不改。createChapter 默认 content: ''（10-db.js:897，联调已核实）
2. await NW.db.bindOutlineChapter(outline.id, chapter.id)
3. 【硬约束】不得把 outline.summary 写进章节正文
4. 【硬约束】UI 上该章必须显式标注「正文待写」
```

理由（主理人 Q6 原文）：把摘要灌进正文会造成「看着有内容其实是占位」，正是实战手册「UI 外壳 + 假数据」那条教训；而且会被 `saveVersion` 记成空版本。`createChapter` 既有默认 `content: ''`，**绑定关系 `chapterId` 照常写入**。

**联调补充核实**：`saveVersion`（`10-db.js:1277`）对 `kind === 'final'` 且 `text.trim()` 为空时直接 `return undefined` → 「生成章节」不会产生任何 final 版本。**「生成章节」不得调用 `saveVersion`。**

### 3.9 200+ 节点的返回形态与性能规则

**结论：一次性全量返回 + 前端一次 O(n) 建树。不分页。**

| 理由 | 依据 |
|---|---|
| **IDB 索引不支持「按 `(parentId, order)` 分页」** | `byNovelId` 只能 `getAll(novelId)` 取回整本书的行；复合索引只能按最左前缀查，且**排序仍要内存做**。分页只是把一次 `getAll` 拆成 N 次事务 + 一次内存排序，净亏损 |
| **思维导图必须拿到整棵树才能布局** | 贝塞尔连线、深度对齐、折叠后的子树隐藏、拖拽命中测试都依赖完整父子关系。**局部树画不出正确的连线** |
| **数据量可忽略** | 200 节点 × 约 500 字节 ≈ 100 KB JSON；`readIndex` 是一次游标扫描，已是 O(n) |
| **既有先例** | `listChapters(novelId)` 一次返回整本书（2000+ 章节，`10-db.js:843-856`）；`listLore` 一次返回整本书的设定集 |
| **分页会引入新的不一致来源** | 分页加载中间态会出现「父节点已渲染、子节点还没到」的悬空连线 |

**`options.enrich === true` 的派生字段组**（全部在同一次 O(n) 建树里算出，**不落盘、不进备份**）：

| 字段 | 类型 | 计算规则 | 前端用途 |
|---|---|---|---|
| `children` | `Outline[]` | 直接子节点，已按 `outlineSort` 排好序 | 画布递归渲染、贝塞尔连线起点 |
| `depth` | `number` | 0 = `parentId === null`（一级分支）；否则 `父.depth + 1` | 同层按深度对齐（Q-09） |
| `hasChildren` | `boolean` | `children.length > 0` | **决定是否渲染折叠/展开按钮**（不是看 `collapsed`） |
| `descendantCount` | `number` | 子树节点数（不含自身） | 折叠时显示「+N」；删除确认文案里的 N |
| `visible` | `boolean` | 自身**没有任何祖先** `collapsed === true` 时为 `true`；`parentId === null` 恒为 `true` | **前端只渲染 `visible === true` 的节点**（折叠后整棵子树不渲染 → 渲染量随之下降，这是 200+ 不卡的关键） |
| `bindState` | `'unbound' \| 'bound' \| 'orphan'` | §3.10 关联三态 | 画布节点徽标 + 详情面板 |
| `chapter` | `{id,title,wordCount} \| null` | `bindState === 'bound'` 时有值 | 节点上显示章节标题与字数 |

**前端性能硬约束（契约层，写死）**：

1. **建树必须一次 O(n)**：用 `Map<id, node>` 索引父节点，**禁止** `rows.findIndex(r => r.id === node.parentId)` 这类 O(n²) 扫描。
2. **禁止逐节点 `useEffect`**（Q-09 明确）。节点内容用 memo 化组件或单层渲染。
3. **只在结构变化时重新布局**：`parentId` / `order` 变化 → 重排；只有 `collapsed` / `title` / `summary` / `chapterId` / `bindState` 变化 → **本地 patch 节点内容，不重算布局**。`notify()` 触发的重读要按这个规则分流。
4. **只渲染 `visible === true` 的节点**；折叠是性能手段，不只是视觉手段。
5. **拖拽中不写盘**（§3.6）、**缩放平移不写盘**（§3.11）。
6. 布局算法、曲线、缩放平移、命中测试**全部自研**（Q-10）。

### 3.10 与章节关联的三种状态（**计算态，不落盘**；Q-09 要求不变）

| 状态 | 判定 | 字段表现 | 画布上的可读文案（`NW.t`） | 可用操作（右侧详情面板） |
|---|---|---|---|---|
| **未绑定** `unbound` | `chapterId === null` | `chapterId: null`、`chapter: null`、`bindState: 'unbound'` | 「未绑定章节」 | 「生成章节」、「绑定已有章节」 |
| **已绑定** `bound` | `chapterId !== null` 且 `readOne('chapters', chapterId)` 有行 | `chapterId: '<id>'`、`chapter: {id, title, wordCount}`、`bindState: 'bound'` | 显示章节标题 + 「N 字」 | 「跳到该章」、「解绑」 |
| **孤儿** `orphan` | `chapterId !== null` 且章节读不到（已删 / 在回收站） | `chapterId: '<id>'`（**保留原值**）、`chapter: null`、`bindState: 'orphan'` | **「章节已删除」+ 警示色徽标** | 「解绑」、「重新绑定」 |

**【硬约束 · Q-09】**：「孤儿绑定」在画布上**必须显式标注**（可读文案 + 警示色徽标 + 可解绑）。**禁止**把孤儿节点画成与「未绑定」一样的外观——用户会误以为这条大纲从来没关联过章节。

**孤儿态的硬约定**：
- **不自动清空 `chapterId`。** 理由：自动清空会永久丢失「这条大纲原本属于哪一章」的信息，且用户无法撤销。章节从回收站恢复后，绑定**自动复活**（因为 `chapterId` 还在）。
- 「解绑」= `bindOutlineChapter(id, null)`，把 `chapterId` 置 `null`（**不删大纲节点**、**不删章节**）。

### 3.11 画布视口状态：**不落盘**

| 状态 | 是否落盘 | 理由 |
|---|---|---|
| 缩放倍率（0.4–2.0） | ❌ **不落盘** | 缩放是**窗口尺寸相关**的瞬时状态：同一份大纲在 1440px 与 800px 窗口下的「最佳倍率」完全不同。落盘一个绝对倍率，换窗口尺寸后会落在不合适的位置 |
| 平移偏移（pan x/y） | ❌ **不落盘** | 同上，且「初始自适应居中」是**幂等且可重算**的；刷新后回到它**不是缺陷而是正确行为** |
| 当前选中节点 | ❌ **不落盘** | 选中是「我正在看哪里」。刷新后回到「无选中」比回到一个可能已被删除的节点更安全 |
| **`collapsed`（节点折叠）** | ✅ **落盘**（Q-09 明确要求） | 折叠是**作者对大纲结构的阅读方式**，不是视口状态——「我把这条线收起来了」是内容语义的一部分 |

**契约推论（可断言）**：
- **`outlines` 记录上不新增任何视口字段。** §3.2 的字段表是 `outlines` 的**完整**持久化形状；前端**不得**往行里写 `zoom` / `panX` / `panY` / `selected` / `x` / `y` 之类字段（`cleanOutline` 会丢弃它们，且这类字段进备份后无法解释）。
- 节点坐标**不落盘**：布局每次由自研算法从树结构重算。
- 缩放 / 平移 / 选中放 React state，**不进 IDB、不进 localStorage**。
- `NW.db.subscribe` 触发的大纲重读**不得重置视口**（否则折叠一次节点画面就跳回原点）。

### 3.12 DB 版本升级（`onupgradeneeded` 增量，零影响既有 9 个 store）

`DB_VERSION` 从 `5` 改为 `6`。在 `request.onupgradeneeded`（`10-db.js:212-262`）的**既有 `lore` 块之后**（联调核实：`lore` 块在 `10-db.js:251-254`，其后的 `catch` 在 `:255`）**追加**：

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
- 既有 `onupgradeneeded` 的 `catch` 会 `request.transaction.abort()`（`10-db.js:255-261`）→ `openDb` 失败 → 整个 DB 不可用。**【硬约束】新增块必须放在 try 内、且只用 `contains()` + `createObjectStore` + `createIndex` 三个已在别处用过的 API**，不引入新 API。
- 既有 `request.onblocked`（`10-db.js:282-284`）注释「another tab holds an older version — keep waiting」→ 多标签页下升级会等待，**这是既有行为，不改**。**联调必须实测：开两个标签页，第二个升级后第一个是否正常 `onversionchange → db.close()`（既有 `10-db.js:266-273`）。**
- 旧库（v1..v5）升级到 v6 时，`outlines` 是空表，**不回填任何数据**。

### 3.13 备份 / 恢复 / 回收站纳入清单（逐项，联调已对照源码）

| 机制 | 源码位置 | 本轮是否需改 | 具体改法 |
|---|---|---|---|
| `STORES` 常量 | `10-db.js:25` | ✅ **必须改** | 追加 `'outlines'`。⚠️ **门禁协同见 §10.1** |
| `dump()`（JSON 全量备份） | `10-db.js:2131-2164` | ✅ **必须改** | 追加 `const outlines = await readAllStrict('outlines');` 并在返回对象里加 `outlines: outlines \|\| []`。**用 `readAllStrict`（不吞错）**，与既有 8 个桶一致——B1 约定：读失败必须让整个导出失败。**派生字段不在 `dump()` 里**（`dump()` 走 `readAllStrict`，拿到的是纯持久化行）。**【裁定 E-2 · 已核实】** `verify-data-audit.mjs:63` 用自己的本地 `DB_STORES`（9 项）常量、不读 `NW.db.STORES`；`:274` 用 `keys.every(key => key in snap)`（8 个 key）→ **追加 key 不打断它**，本轮不改该脚本 |
| `planRestore()` | `10-db.js:2185-2217` | ❌ **不改** | 它遍历传入的 `stores` 数组，**自动**把 `outlines` 纳入决策。旧备份没有 `outlines` key → `carried:false` → **保留本地现有大纲不清空**（既有 R79 语义） |
| `replaceAll()` | `10-db.js:2228-2252` | ❌ **不改** | 同上，遍历 `plan` 自动覆盖 |
| `exportBackupJson()` / `importBackupJson()` / `saveBackup()` | `30-io.js:518-566` | ❌ **不改** | 只包 `NW.db.dump()` / `NW.db.replaceAll()`，透传 |
| `deleteNovel()` | `10-db.js:722-797` | ✅ **必须改** | 追加：`const allOutlines = await readAllStrict('outlines'); const outlines = allOutlines.filter(row => row && row.novelId === id);` → `trashItem.payload.outlines = outlines` + 每个 `ops.push({store:'outlines', type:'delete', key: row.id})`。**放在既有 `lore` 块（`:767`）之后、`revisions` 块（`:777`）之前**。⚠️ 必须在 `writeBatch` 之前 push（与既有 `marks`/`lore`/`revisions` 同批） |
| `deleteChapter()` | `10-db.js:1106-1183` | ❌ **不改（硬约定）** | 大纲**不进**章节回收站 payload。章节被删后大纲节点变孤儿（§3.10），章节从回收站恢复后绑定自动复活 |
| `restoreTrash()` | `10-db.js:1476-1543` | ✅ **必须改** | ⚠️ **【裁定 E-1 · 硬约束】见 §10.2** |
| `emptyTrash()` | `10-db.js:1545-1552` | ❌ **不改** | 只 `clear('trash')`；大纲在 `deleteNovel` 时已随书删除 |
| `applyBooks()`（LAN 同步） | `10-db.js:2271-2420` | ❌ **不改** | **【裁定 Q8】** 大纲**不参与 LAN 同步**：既不推送也不被对端删除。联调已核实 `applyBooks` 只 `put` `novels` / `trash`，只 `delete` `novels` / `chapters` / `marks` / `versions`，**完全不碰 `lore` / `outlines`** |
| `library.mirror`（文件夹快照） | `30-io.js:771-790` / `90-app.js:2426-2449` / `lib/routes.js` / `lib/library.js` | ❌ **不改** | **【裁定 Q8】** 基线 F1-a 明确「Host 无改动」。后果：**大纲不进「保存到本地目录」的快照**；从文件夹恢复时 `planRestore` 判 `carried:false` → **保留本地大纲不清空**（安全，不会丢） |
| `encryptAll` / `decryptAll` | `10-db.js` | ❌ **不改** | 大纲不含正文，**不加密**（与 `lore` 同策略） |

**【裁定 Q8 · 代价必须交用户书面确认】** 换机器 / 文件夹迁移时，**大纲带不过去**。本轮为守住「Host 无改动、不动其他功能」不做；**必须写进最终报告的遗留项并告知用户**，由用户决定是否在下一轮补。

### 3.14 思维导图 UI 的数据层硬约束（呈现细节由前端定，但这些必须在契约里钉死）

| # | 约束 | 为什么是数据层问题 |
|---|---|---|
| U-1 | **中心主题节点 = `novels.title`，不落盘** | 见 §3.3。书名只有一个真相来源 |
| U-2 | **Esc 在标题输入框里只退出编辑，不能关掉整个对话框** | 既有 `FolioDrawer` 用 `window.addEventListener('keydown', onKey, true)` 在**捕获阶段**监听 Esc（`89-folio.js:183` 起，联调已核实），`NW.dialogs.Lore` 走 `modal()` 的默认关闭。大纲对话框若照抄会让「双击节点 → 改标题 → 按 Esc 退出编辑」变成**关掉整个对话框**，丢失未保存的编辑。契约要求：对话框的 Esc 处理必须先判断 `ev.target` 是否落在 `.nw-input` / `.nw-textarea` 内，落在里面则只 `blur()` 不关闭 |
| U-3 | **拖拽必须 `canvas.setPointerCapture(pointerId)`**，并在 `pointerup` / `pointercancel` / `lostpointercapture` **三个事件**上都收尾 | 画布外松手不再跟随（Q-09 明确）。只监听 `pointerup` 会在「拖出画布后松手」时残留拖拽态，此时用户下一次点击会意外移动节点——而 `moveOutline` 是一次**不可撤销的写盘** |
| U-4 | **拖拽中不写盘**，`pointerup` 后调一次 `moveOutline` | 见 §3.6 |
| U-5 | **`moveOutline` 返回 `false` 时必须回弹 + toast** | 见 §3.4。静默不写盘会让节点「跳回去」而用户不知道为什么 |
| U-6 | **拖入折叠节点前先展开** | 见 §3.6 |
| U-7 | **折叠按钮按 `hasChildren` 渲染，不按 `collapsed`** | 见 §3.7 孤儿 `collapsed` |
| U-8 | **只渲染 `visible === true` 的节点** | 见 §3.9 |
| U-9 | **视口状态不落盘，`notify()` 重读不得重置视口** | 见 §3.11 |
| U-10 | **右侧「节点详情」面板与既有 `.nw-lore` 同骨架**（`280px 1fr`，`45-dialogs-css.js:649`）；窄屏堆成一列（既有 `.nw-lore` 的容器查询 `45-dialogs-css.js:672-674`） | 基线 §4 布局要求。复用既有类名体系，不新增栅格 |
| U-11 | **不做列表视图** | Q-09 明确。双视图 = 双份状态 = 不一致来源 |
| U-12 | **孤儿绑定在画布上必须显式标注**（可读文案 + 警示色徽标 + 可解绑） | Q-09 硬要求 + §3.10 |
| U-13 | 节点宽度按文本自适应、同层按 `depth` 对齐、父子贝塞尔连线 —— **算法自研，零第三方库** | Q-09 + Q-10 |
| U-14 | **删除节点必须弹确认框，且文案必须写明「会连带删除所有子节点」**（**【裁定 Q19 主理人补冻的硬要求】**，2026-12-09） | 见下方「U-14 细则」。`deleteOutline` 是不可撤销的写盘，语义是「连同全部子孙一起删」，用户必须被明确告知 |
| U-15 | **「生成章节」产生的章节必须显式标注「正文待写」** | **【裁定 Q6】** 见 §3.8 |
| U-16 | **删除确认框一律 `danger: true`；叶子节点不得出现「子节点」字样** | 见下方「U-14 细则」第 3、4 条 |

#### U-14 细则（删除确认框，**【裁定 Q19】** 硬要求 = **【裁定 A-01..A-05 · 主理人 §八 补冻】**）

> **编号对照（Phase 3 验收按此逐条勾）**：**A-01** 叶子节点不得出现「子节点」字样 = 细则第 3 条；**A-02** N 必须取 `enrich` 的 `descendantCount` = 细则第 6 条；**A-03** 取消不得有任何副作用 = 细则第 5 条；**A-04** 不得自写弹层 / 不得用 `window.confirm` 兜底 = 细则第 1 条；**A-05** Phase 3 阻断级实测并截图 = 细则第 7 条。
> **A-06**（Q16..Q21 推导全部确认）已并入 §12.2。

`deleteOutline(id)` 是**不可撤销**的写盘（**【裁定 Q5】** 大纲删除**不进回收站**），且语义是「连同全部子孙一起删」。因此：

1. **必须**用既有 `NW.ui.confirm(text, { title, danger: true, okText })`（`client/src/40-ui.js:424-437`，联调已独立核实：`danger` 走 `!!o.danger`（:433）、`okText: o.okText || NW.t('确定')`（:434）、无 `modalHost.request` 时退回 `window.confirm`（:428）；既有 `danger: true` 范例在 `90-app.js:2214-2218`）。**不得**自己写确认弹层、**不得**依赖 `window.confirm`（那是既有兜底，不是可依赖路径）。
2. **文案必须写明连带删除**。`descendantCount > 0` 时，text 必须同时满足：
   - 出现「**子节点**」字样，且明确是「**连带 / 一起**删除」而不是「删除这个节点」；
   - 带上**具体数量 N**（`N = descendantCount`，来自 §3.9 的 `enrich` 派生字段）。
   - 推荐文案（措辞由前端定，语义由契约钉死）：`删除「{title}」？它下面的 {N} 个子节点会一起删掉，无法撤销。`
   - **禁止**只写「删除这个节点」「确定删除吗」这类不带连带语义的文案 —— 用户会以为子节点会被保留或提升。
3. **叶子节点（`descendantCount === 0`）不得出现「子节点」字样**（那是谎报，会让用户对后续真正有子节点的确认框失去警觉）。此时文案退化为「删除「{title}」？无法撤销。」，但**仍必须** `danger: true`。
4. **`danger: true` 在两种情况下都必须给**（删除一律是危险操作）。
5. **用户取消（`ok === false`）→ 不得发起任何写盘**，也不得先乐观地从画布上移除节点。
6. **`descendantCount` 的来源**：必须来自 `listOutlines(novelId, {enrich:true})` 的派生字段，**不得**用「当前画布上肉眼可见的子节点数」代替（折叠态下可见子节点数 ≠ 真实子孙数，见 §3.7 / U-7 / U-8）。
7. **验收方式（Phase 3 · 阻断级 · 主理人特别要求实测并截图）**：联调必须在「有子节点」与「叶子节点」两种节点上**各实测一次，截图留证**：
   - 有子节点：文案必须同时出现「子节点」+「连带/一起删除」+ **具体数量 N**，且 **N 必须等于 `enrich` 的 `descendantCount`**（不是画布上肉眼数出来的个数 —— 折叠态下两者不等，这一条是主理人点名要防的错）。任一不满足 → **FAIL**。
   - 叶子节点：文案**不得**出现「子节点」字样；仍必须 `danger: true`。不满足 → **FAIL**。
8. **本条与 Q19 的关系**：Q19 裁定「本轮不做『删除但保留子节点』的提升语义」，同时**补了本条硬要求**。若将来升版加入提升语义，本条必须同步改写（那时「连带删除」不再是唯一语义），且提升时子节点 `collapsed` 必须保持原值（Q19 原话）。

---

## 4. F1-b · 人物日志（扩展既有 `lore`，**【裁定 Q-04】**）

### 4.1 `JournalEntry` 结构

| 字段名 | 类型 | 必填 | 校验规则 | 示例 |
|---|---|---|---|---|
| `id` | `string` | 是 | `uid('jrn')` = `jrn_<uuid>`；`addJournal` 强制生成，调用方不得自带 | `"jrn_5a1c…"` |
| `at` | `number` | 是 | epoch ms，**事件发生时间**（用户可改，支持「补记过去的日志」）。校验：`Number.isFinite(v) && v > 0`，否则回落 `createdAt`。**这是排序键** | `1765286400000` |
| `chapterId` | `string \| null` | 否 | 缺省 `null`。类型非字符串 → `null`。**不校验章节存在性**（允许孤儿，见 §4.4） | `"chapter_2b8f…"` |
| `text` | `string` | **必填** | `String(x).trim()`；`trim()` 后为空 → **该条丢弃**（`cleanJournal` 过滤）。长度：`slice(0, 1000)` 兜底截断；**UI 必须用 `maxLength={1000}` + 字数计数提前拦**（与 `cleanLore` 的 `body.slice(0,4000)` 同一兜底约定，`10-db.js:2040`） | `"沈砚秋在第三章末尾烧掉了账本。"` |
| `createdAt` | `number` | 是 | epoch ms，`addJournal` 时 `now()`；`updateJournal` **不得改** | `1765286400000` |
| `updatedAt` | `number` | 是 | epoch ms，每次 mutation 置 `now()` | `1765286520000` |

**为什么是这 6 个字段**：`at` 与 `createdAt` 分离已经覆盖了「补记」这个真实场景（写作时经常是「这一章写完了，才回头记一条上周发生的事」）；再加 `pinned` / `tags` 之类字段属于范围外扩张。**不增字段。**

### 4.2 `lore.journal` 字段

| 字段名 | 类型 | 必填 | 校验规则 | 空值表现 |
|---|---|---|---|---|
| `lore[].journal` | `JournalEntry[] \| undefined` | **否** | 仅当 `kind === 'character'` 且清洗后**非空**时才写入该键（见 §4.3）。`undefined` / 键不存在 = **无日志** | 读层 `listJournals` 归一为 `[]` |

**【裁定 Q11】条数上限 `JOURNAL_LIMIT = 200`（单个人物）、单条 1000 字符**：
- 超出时 `addJournal` **必须抛错** `new Error('日志已满 200 条，请先删掉一些')`，**不得静默丢最旧的一条**。理由：静默丢数据是错的，且用户无法察觉。
- UI 必须显示「N / 200」，并在 `N >= 200` 时把新增按钮置为 `data-blocked` + `aria-disabled` + `title` 说明原因（基线 §4「禁止静默 disabled」）。
- 单条 1000 字符：写入层 `slice` 兜底 + UI `maxLength` 提前拦。

### 4.3 `cleanLore()` 的增量改造规则（**最关键，逐字规定**）

**现状**（`10-db.js:2030-2042`，联调已核实）：只返回 `{ novelId, kind, name, body }` 四个键。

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

**`updateLore()` 的必需配套改动**（`10-db.js:2071-2082`，联调已核实现状）

现状（第 2075-2077 行）：
```js
const merged = cleanLore(Object.assign({}, current, patch || {}));
if (!merged) return undefined;
const next = Object.assign({}, current, merged, { updatedAt: now() });
```

**问题**：`next` 以 `current` 为底。若 `cleanLore` 因 `kind !== 'character'` 而**不返回** `journal` 键，`Object.assign` 不会删除 `current.journal` → **把人物改成「地点」后日志仍留在盘上**（UI 不显示，但数据在，且改回人物时日志复活，与「切换 kind 会删日志」的 UI 确认语义矛盾）。

**必须追加一行**（在 `const next = …` 之后、`writeBatch` 之前）：
```js
if (!Object.prototype.hasOwnProperty.call(merged, 'journal')) delete next.journal;
```

**为什么这一行零回归**：既有 `lore` 行**根本没有 `journal` 键**，`delete next.journal` 对它们是 no-op。只有 R241 之后写入的 `kind==='character'` 且有日志的行会受影响——而那正是需要修的场景。

**读兼容（既有无 `journal` 的记录读为 `[]`）**：
- **`listLore(novelId)` 不改动**（`10-db.js:2044-2058`）。它返回原始行，`journal` 键可能不存在。既有 `NW.dialogs.Lore`、`dump()`、`library.mirror` 都依赖它的返回形状 → **零改动 = 零回归**。
- 归一化放在**新增的 `NW.db.listJournals(loreId)`** 里：`Array.isArray(row.journal) ? cleanJournal(row.journal) : []`。

**切换 `kind` 的 UI 硬要求**：当 `draft.kind` 从 `'character'` 改为其它值、且 `listJournals(draft.id).length > 0` 时，**必须**先 `NW.ui.confirm('改成「地点」后，这个人的 N 条日志会一并删除。确定吗？', { danger: true })`，用户确认后才允许保存。**禁止**静默丢日志。

### 4.4 排序 / 关联章节 / 章节被删

| 项 | 约定 |
|---|---|
| **排序** | **时间倒序**（基线已定）：`at` 降序 → `createdAt` 降序 → `id` 字典序。UI 不得再排序。 |
| **单条长度** | `text` ≤ 1000 字符（写入层 `slice` 兜底 + UI `maxLength` 提前拦） |
| **条数上限** | **【裁定 Q11】** 200 条 / 人物，超出 `addJournal` **抛错** |
| **关联章节（已绑定）** | `chapterId` 非空且 `readOne('chapters', chapterId)` 有行 → 显示章节标题 + 「跳到该章」 |
| **关联章节（未关联）** | `chapterId === null` → 显示「未关联章节」 |
| **关联章节被删** | `chapterId` 非空但章节读不到 → **保留 `chapterId` 原值**，显示「章节已删除」。**不自动清空**（同 §3.10 理由：章节从回收站恢复后关联自动复活）。用户可手动把 `chapterId` 置 `null`。 |
| **仅 `kind === 'character'` 显示日志区** | 基线 F1-b 硬要求。其它三类（`place` / `item` / `note`）**不渲染日志区、不改任何既有形态**（`NW.dialogs.Lore` 的 `nw-lore` 两栏栅格、`KIND_LABELS`（`95-dialogs.js:5639`）、`NW.ui.seg` 类型切换器（`:5694`）全部不动）。日志区作为**新增的一段**插在既有「记下要知道的事」`NW.ui.field`（`:5692`）之后、错误行之前。 |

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

**既有路径零回归验证（联调已核实）**：`95-dialogs.js:5607` 的 `NW.db.updateLore(draft.id, { name, kind, body })` **不带 `journal`** → `Object.assign({}, current, patch)` 里 `current.journal` 仍在 → `cleanLore` 保留 → 日志不丢。✓

### 4.6 `lore.journal` 的备份 / 恢复 / 回收站（**全部自动，零改动**）

| 机制 | 是否自动带上 `journal` | 依据 |
|---|---|---|
| `dump()` / `replaceAll()` | ✅ 自动 | 整行读写（`10-db.js:2131-2164` / `:2228-2252`） |
| `deleteNovel()` → `payload.lore` | ✅ 自动 | 整行收集（`10-db.js:767-776`） |
| `restoreTrash()` → `payload.lore` | ✅ 自动 | 整行还原（`10-db.js:1527` 既有循环） |
| `library.mirror` 文件夹快照 | ✅ 自动 | `30-io.js:786` 传 `lore` 数组，`handleLibraryMirror` 原样写盘 |
| `applyBooks()` LAN 同步 | ✅ 不受影响（既不推也不删） | 联调已核实 `applyBooks` 不碰 `lore` |

**这一点比 `outlines` 好**（`outlines` 需要改 `dump` / `deleteNovel` / `restoreTrash` 三处；`journal` 一处都不用改）。

---

## 5. F3 · 阅读页朗读播放控制（Host 无改动）

### 5.1 硬约束

- **`lib/tts.js` 不动。`handleTts`（`lib/routes.js:1171-1190`）不动。**
- 客户端对宿主的调用**完全不变**：仍然是一段一段 `NW.io.tts.speak({ engine, text, rate, voice, edgeVoice, api })` → `POST novel-writer/api/tts` → `{ audio, mime, engine }`（`CONTRACT.md` R131）。
- **【硬约束】暂停 / 继续 / 上一段 / 下一段 / 从头读，全部不新增任何宿主请求。**

### 5.2 状态集合

| 状态 | 判定 | 控制组 | 说明 |
|---|---|---|---|
| `idle` | `speaking === false && paused === false` | **不渲染** | 基线 F3：「未朗读（控制组不出现）」 |
| `playing` | `speaking === true && paused === false` | 渲染 | |
| `paused` | `paused === true` | 渲染 | `speaking` **仍为 `true`**（暂停不是停止，见 §5.4） |

**`error` 不是独立状态。** 朗读出错走**既有 `speakError` 通道**（`62-read.js:2327`、`:4897`）：出错时 `fail()` / `u.onerror` 调 `stopSpeak()`（`62-read.js:2526` / `:2639`）→ `speaking=false` → 回到 `idle` + `speakError` 非空。**不新增错误状态，不改 `speakError` 的展示位置。**

**新增 state / ref**（`62-read.js`，`speakRef` 附近 `:2346`）：

```js
const [paused, setPaused] = React.useState(false);
// speakRef.current 扩展（既有字段 gen / list / audio / url 逐字不动）：
//   pausedAt:      number   当前暂停的段下标；未暂停时 -1
//   pausedAtMs:    number   暂停发生的 epoch ms；未暂停时 0
//   pausedEngine:  'system' | 'remote' | ''   暂停时生效的引擎
```

### 5.3 「当前段下标」的统一取法（**钉死，禁止另发明**）

```js
const flow = flowRef.current;
const cur  = flow ? flow.querySelector('.nw-read-p.is-speaking') : null;
const list = speechParagraphs();
const at   = cur ? list.indexOf(cur) : -1;
```

> ⚠️ **联调补正**：草案 v0.10 写的是 `flowRef.current && flowRef.current.querySelector(...)`，并称与既有 `restartAt`「逐字同算法」。**联调核实 `restartAt`（`62-read.js:2681-2694`）实际写法是上面这三行**，语义等价但**不是逐字相同**。本节按源码实际写法钉死。

`at < 0`（异常态 / 段落被过滤掉）时，暂停 / 上一段 / 下一段**一律降级为 `stopSpeak()`**，不抛错、不弹提示。

### 5.4 状态转移表

| # | from | 事件 | to | 动作（契约层） |
|---|---|---|---|---|
| T1 | `idle` | 点喇叭（`startSpeakHere`） | `playing` | **既有行为不变**（`62-read.js:2658`）：从当前页第一段念起 |
| T2 | `idle` | 点「从头读」 | `playing` | `speakFrom(0)`（**【裁定 Q-07】** 从**整本书**第一段 `speechParagraphs()[0]` 念起，与 `startSpeakHere` 语义不同、并存） |
| T3 | `playing` | 点喇叭 / `stopSpeak()` | `idle` | **既有行为不变**。⚠️ `stopSpeak` **必须同时**清 `paused=false` / `pausedAt=-1` / `pausedAtMs=0` / `pausedEngine=''`（否则暂停态会残留成幽灵状态） |
| T4 | `playing` | 点「暂停」 | `paused` | 双轨暂停（§5.5） |
| T5 | `paused` | 点「继续」 | `playing` | 双轨继续（§5.5） |
| T6 | `paused` | 点喇叭 | `idle` | `stopSpeak()`（含 T3 的清理） |
| T7 | `playing` | 点「上一段」 | `playing` | `stopSpeak()` → `speakFrom(max(0, at - 1))`（**必须先 stop 再 speak**，否则 `gen` 冲突） |
| T8 | `playing` | 点「下一段」 | `playing` | `stopSpeak()` → `at + 1 >= list.length ? stopSpeak() : speakFrom(at + 1)` |
| T9 | `paused` | 点「上一段」 | `playing` | `stopSpeak()` → `speakFrom(max(0, pausedAt - 1))` |
| T10 | `paused` | 点「下一段」 | `playing` | `stopSpeak()` → `pausedAt + 1 >= list.length ? stopSpeak() : speakFrom(pausedAt + 1)` |
| T11 | `paused` | 点「从头读」 | `playing` | `stopSpeak()` → `speakFrom(0)` |
| T12 | `playing` / `paused` | 读到书末（`at >= list.length`） | `idle` | **既有 `stopSpeak()`**（`62-read.js:2534` / `:2612`），含 T3 清理 |
| T13 | `playing` | 换语速（`changeRate`） | `playing` | **既有 `restartAt()` 不变**（`62-read.js:2696`）：重念当前段 |
| T14 | `paused` | 换语速 | `playing` | **视为「继续」**：`stopSpeak()` → `speakFrom(pausedAt)`（从暂停段重念，用新语速）。基线 F3：「切换语速/音色时既有『重念当前段』行为不变」——暂停态下「当前段」= `pausedAt` |
| T15 | `playing` / `paused` | 换引擎（`changeEngine`） | `idle` | **既有 `changeEngine` 不变**（`62-read.js:2704`）：`stopSpeak()` + `setSpeakError('')`。控制组随之消失 |
| T16 | 任意 | 组件卸载 / 离开阅读页 | `idle` | **既有 unmount 清理不变**（`62-read.js:2352-2362`）：`synth.cancel()` + `gen += 1` + `list = []`。⚠️ **必须补清 `paused` 系列字段** |
| T17 | `playing` / `paused` | `speakError` 被置（`fail` / `onerror`） | `idle` | **既有 `stopSpeak()` 不变**，含 T3 清理 |

**【联调补正 · 硬约束】T7 / T8 / T9 / T10 / T11 的 `speakFrom` 调用必须照既有 `restartAt` 的时序**：

既有 `restartAt`（`62-read.js:2681-2694`）不是「`stopSpeak()` 后立刻调 `speakFrom`」，而是：

```js
stopSpeak();
if (at >= 0) {
  restartTimerRef.current = window.setTimeout(() => {
    restartTimerRef.current = 0;
    // R239：取最新一帧的 speakFrom，重念和后续每一段才用上新语速/新音色。
    speakFromRef.current(at);
  }, 30);
}
```

**必须照抄这个模式**（`setTimeout(…, 30)` + `speakFromRef.current(...)`），理由：
1. 闭包里的 `speakFrom` 可能是上一帧的旧引用，换语速/音色后重念会用旧参数；
2. 30ms 延迟是既有实测出的时序，直接连调会与 `stopSpeak` 的 `gen += 1` / `synth.cancel()` 抢帧。

联调已核实：既有 `stopSpeak`（`62-read.js:2431-2434`）与 unmount 清理（`:2360-2362`）**已经会 `clearTimeout(restartTimerRef.current)`** → 新增的 T7..T11 走同一 `restartTimerRef` 不会残留幽灵定时器。**【硬约束】T7..T11 必须复用 `restartTimerRef`，不得另起新的定时器 ref。**

**边界硬约定**：
- **「上一段」永不 disabled**：`at - 1 < 0` 时**重念第 0 段**（不越界、不报错、不静默无反应）。`title` 说明「已经是第一段」。
- **「下一段」永不 disabled**：`at + 1 >= list.length` 时 `stopSpeak()`（回到 `idle`），与读到书末一致。
- **因此控制组不需要任何 `disabled` / `data-blocked` 状态，也不需要新增 CSS。**（基线 §4 要求「禁止静默 disabled」；这里通过「永不 disabled + 越界行为已定义」满足，且不触碰既有 `.nw-read-bar-btn:disabled` 规则，`62-read.js:267-268`。）
- **跨页**：前进 / 后退 / 从头读**必须**走既有 `speakFrom` / `speakRemote`，它们内部已有 `scrollToPage` 逻辑（`62-read.js:2540` / `:2618`）。**不新增翻页代码。**

### 5.5 **【裁定 Q-06 + Q10】** 双轨暂停语义

#### system 引擎（`window.speechSynthesis`）

**暂停**（`playing → paused`）：
1. `speakRef.current.pausedAt = at`（§5.3 算法；`at < 0` → 降级 `stopSpeak()`）
2. `speakRef.current.pausedAtMs = Date.now()`
3. `speakRef.current.pausedEngine = 'system'`
4. `synth.pause()`（try/catch 包裹，失败不抛）
5. `setPaused(true)`
6. **【硬约束】禁止** `gen += 1`、**禁止** `synth.cancel()`、**禁止** `dropAudio()`、**禁止** `setSpeaking(false)` —— 保持 `speaking === true`，`u.onend` 链不被打断

**继续**（`paused → playing`）：

```
引擎支持 resume？  typeof synth.resume === 'function' && synth.paused === true
  ├─ 否 → 兜底：stopSpeak() → speakFrom(pausedAt)      // 从 pausedAt 段重念，不丢段下标
  └─ 是 → 暂停未超 SPEAK_PAUSE_MAX_MS？  (Date.now() - pausedAtMs) < SPEAK_PAUSE_MAX_MS
            ├─ 否 → 兜底：stopSpeak() → speakFrom(pausedAt)
            └─ 是 → synth.resume()
                     setPaused(false)
                     启动 SPEAK_RESUME_WATCHDOG_MS 看门狗：
                       若超时后 synth.speaking === false && synth.pending === false
                       → 判定 resume 卡死（Chromium 已知缺陷）
                       → 兜底：stopSpeak() → speakFrom(pausedAt)
```

- **「引擎不支持 resume」判据**（Q-06 原文）：`typeof synth.resume !== 'function'` 或 `!synth.paused`。
- **「暂停已超 10 分钟」**（Q-06 原文）：`Date.now() - pausedAtMs >= 600000`。
- **「resume 后无响应」看门狗**：**【裁定 Q10 · 采纳】** `resume()` 后 `SPEAK_RESUME_WATCHDOG_MS`（1500ms）内若 `synth.speaking === false && synth.pending === false` → 判定 Chromium 卡死 → 从 `pausedAt` 段兜底重念。理由（主理人裁定原文）：只靠「暂停超 10 分钟」，用户按了「继续」之后要白等 10 分钟才知道坏了。
- **兜底一律是「从 `pausedAt` 段重念」**（Q-06 原文），**不是**「从下一段继续」——重念会丢掉暂停那段的已读部分，这是可接受的代价，换来不丢段下标。
- **兜底路径同样必须照 §5.4 的 `setTimeout(30) + speakFromRef.current` 时序**。
- **【裁定 Q-06 硬要求】联调必须实测 system 与 remote 两条引擎路径。**

#### remote 引擎（复用 `Audio`，`speakRef.current.audio`）

**暂停**：
1. `speakRef.current.pausedAt = at`
2. `speakRef.current.pausedAtMs = Date.now()`
3. `speakRef.current.pausedEngine = 'remote'`
4. `speakRef.current.audio.pause()`（try/catch）
5. `setPaused(true)`
6. **【硬约束】禁止 `gen += 1`** —— `gen` 不变才能让 `el.onended` 在 `play()` 恢复后继续 `play(at + 1)`（`62-read.js:2554`）

**继续**：
1. `const p = audio.play()`；`setPaused(false)`
2. `if (p && typeof p.catch === 'function') p.catch(err => { setSpeakError(err.message || '音频播放失败'); stopSpeak(); })`
3. **不做 10 分钟兜底**（`Audio.pause()/play()` 可靠），**不做看门狗**。

**remote 引擎的关键前提（必须写进实现约束）**：`speakRemote` 的 `pending[]` 预取缓存是**闭包局部变量**（`62-read.js:2502`，联调已核实 `const pending = []`），只在 `gen` 不变时存活。因此暂停/继续**绝不能** `gen += 1`，否则恢复后会把已取到的音频重新向宿主请求一遍（违反「不新增任何宿主请求」）。

**【裁定 Q15 · 硬约束】导出可测常量**：

```js
// client/src/62-read.js 模块级（不放闭包内）
export const SPEAK_RESUME_WATCHDOG_MS = 1500;   // 【裁定 Q10】resume 后无响应看门狗
export const SPEAK_PAUSE_MAX_MS = 600000;       // 【裁定 Q-06】暂停超 10 分钟则从 pausedAt 重念
```

**必须导出且可被 L2 / L3 读到，不许把数值写死在闭包里。** §5.5 的伪代码里所有 `1500` / `600000` / `10 * 60 * 1000` 一律替换为这两个常量名。

### 5.6 控制组 UI 契约

| 项 | 约定 |
|---|---|
| 容器 | 并入既有 `.nw-read-speakbar`（`62-read.js:254`：`position:relative; flex:0 0 auto; display:inline-flex; align-items:center; gap:2px`，联调已核实）。**不新增顶栏 / 底栏 / 新容器类**（基线 §4） |
| 渲染条件 | `speaking \|\| paused`（`idle` 时整组不渲染） |
| 顺序 | `从头读` / `上一段` / `暂停·继续` / `下一段` /（既有喇叭 = 开始·停止）/（既有小三角 = 朗读设置） |
| 按钮类名 | 一律既有 `.nw-read-bar-btn`（`62-read.js:255-268`），配 `data-narrow="1"`（22px 宽，`62-read.js:266`） |
| **图标** | **【裁定 Q7 · 硬约束】在 `42-icons.js` 的 `PATHS` 末尾追加 `pause` / `play` 两项；既有 50 项逐字不动。这是本轮唯一的 `42-icons.js` 改动。** 联调已独立核实：既有 `PATHS` 恰好 50 项（`plus minus pencil trash child book openbook volume volumeoff doc save search filter caret chevleft chevright chevdown chevup home external gear more x check minusbox panel immersive lock unlock keyboard upload download refresh cloud folder typeset typewriter send mail journal eye clock star sparkle info warn success moon sun list`），**确实没有 pause / play**。<br>**几何规格（写死）**：20×20 viewBox、所有坐标落在 2…18 之间、**round caps / round joins**。⚠️ 联调补正：round caps/joins 是 `NW.icon()` 在 SVG 根上统一设置的（`strokeLinecap: 'round'` / `strokeLinejoin: 'round'`，`42-icons.js:283-284`），**不是每个 path 自带** → 新增项只需提供 `d` 字符串数组，线宽由 `strokeFor(size)` 自动给出，**不得**自带 `stroke-linecap` 属性或写死线宽。<br>**【硬约束】L3 探针必须截图验证两个图标实际渲染正常**（不空、不溢出、不变形）。<br>**【裁定 Q7】已裁定 · 按建议执行**：追加图标，**文字按钮临时方案作废**，不得回退。 |
| 喇叭按钮 | **语义不变**（开始 / 停止）。`aria-pressed` / `aria-label` / `title` / `data-on` 全部沿用既有（`62-read.js:4794-4806`）。**不因暂停态改变喇叭的 `data-on`**（暂停时 `speaking` 仍为 `true`，喇叭仍显示「停止朗读」） |
| 暂停·继续按钮 | `aria-pressed={paused}`；`aria-label` / `title` 在「暂停朗读」/「继续朗读」间切换 |
| `NW.t` | 全部文案走 `NW.t()` |
| 动效 | 沿用既有 `--nw-ease` / `--nw-ease-pop`；尊重「减少动态效果」（基线 §4） |
| 配色 | **只用既有 CSS 变量**；**禁止新增颜色字面量** |

---

## 6. 枚举总表（**冻结**）

### 6.1 `score` 维度 key（6 个，顺序即 `dimensions` 数组顺序）

| 序 | key | label | max | baseWeight |
|---|---|---|---|---|
| 1 | `structure` | 结构 | 100 | 20 |
| 2 | `character` | 人物 | 100 | 20 |
| 3 | `diction` | 语言 | 100 | 20 |
| 4 | `rhythm` | 节奏 | 100 | 15 |
| 5 | `dialogue` | 对话 | 100 | 15 |
| 6 | `logic` | 逻辑 | 100 | 10 |

`focus` 允许值：`'all'`（默认，等价于空）+ 上述 6 个 key 的任意逗号组合。**未知 key 忽略；去重；回传顺序按本表维度序。**

### 6.2 `score` 错误码

`score-empty-text` / `score-text-too-long` / `model-unavailable` / `empty-model` / `score-parse-failed` / `score-upstream-failed` / `aborted`

### 6.3 大纲绑定状态 `bindState`

`unbound` / `bound` / `orphan`（**计算态，不落盘**；Q-09 要求孤儿在画布上必须显式标注）

### 6.3b 大纲树不变量诊断码（`checkOutlines().problems[].code`）

`cycle` / `missing-parent` / `cross-novel-parent` / `self-parent` / `order-gap` / `bad-collapsed` / `read-failed`

对应 §3.4 的不变量 **O-1 无环 / O-2 父存在且同书 / O-3 非自父**，以及「同兄弟组 `order` 连续 0..n-1」「`collapsed` 必须是严格布尔」。

### 6.3c 大纲不落盘的东西（负面清单，可断言）

以下**一律不得**出现在 `outlines` 记录上（`cleanOutline` 会丢弃）：

- 视口：`zoom` / `panX` / `panY` / `scale`（§3.11）
- 选中：`selected` / `activeId`（§3.11）
- 坐标：`x` / `y` / `width` / `height`（布局每次从树结构重算，§3.11）
- 派生：`children` / `depth` / `hasChildren` / `descendantCount` / `visible` / `bindState` / `chapter`（§3.9，仅 `enrich` 返回值）
- 第三方库概念：任何 `d3` / `cytoscape` / `js-mind` / `antv-xmind` 的字段名（Q-10）

### 6.4 朗读状态

`idle` / `playing` / `paused`（`error` 不是状态，是 `idle` + `speakError !== ''`）

### 6.5 朗读引擎

`system` / `edge` / `baidu` / `api`（**既有**，`62-read.js:4827`）。暂停双轨只区分 `system` 与「非 system（remote）」。

### 6.6 `lore.kind`（既有，不改）

`character` / `place` / `item` / `note`（`LORE_KINDS`，`10-db.js:2028`）。**只有 `character` 显示日志区。**

---

## 7. 错误码全表

| `code` | 触发条件 | 前端可读提示（`NW.t`） | 可重试 | 来源 |
|---|---|---|---|---|
| `score-empty-text` | `score.text` 非字符串或 `trim()` 为空 | 「这一稿没有正文可以打分」 | ❌ | 新增 |
| `score-text-too-long` | `score.text.length > 120000` | 「正文太长（超过 12 万字），请选定单个章节的版本再打分」 | ❌ | 新增 |
| `model-unavailable` | `llm` 服务缺失 / `resolveTarget()` 返回 null | 「模型服务不可用，请先在 Harness 里登录一个模型提供方」 | ✅ | 新增（`streamText` 前的检查抛的是无 code 的 `Error('模型服务不可用')`，**必须由 `handleScore` 显式归一**） |
| `empty-model` | 模型回复剥围栏后为空串 | 「模型这次没有返回内容（可能是推理占满了输出预算），请重试或换一个模型」 | ✅ | **复用既有**（`routes.js:438`） |
| `score-parse-failed` | JSON 提取 / 解析失败；6 维度缺任一；任一 `comment` 空；`summary` 空；有效 `suggestions` < 3 | 「模型返回的评分格式不对，请重试或换一个模型」 | ✅ | 新增 |
| `score-upstream-failed` | 模型调用失败（网络 / 上游 4xx5xx / `chunk.type==='error'` / `finish.reason.kind==='error'`） | 「模型调用失败：<上游原文>」 | ✅ | 新增（**必须显式归一，禁止落到 `internal-error`**） |
| `aborted` | 用户取消 / 客户端超时 / 窗口关闭 | 「已取消打分」 | ✅ | **复用既有** |
| `bad-json` | 请求体不是合法 JSON | 「请求格式错误」 | ❌ | 既有 |
| `bad-request` | 通用参数错误 | 「请求参数有误」 | ❌ | 既有 |
| `payload-too-large` | 请求体 > 64MB | 「请求体过大」 | ❌ | 既有 |
| `method-not-allowed` | 用 GET 调 POST 接口 | 「接口只接受 POST」 | ❌ | 既有 |
| `forbidden-origin` | 跨站 Origin | 「跨站请求已拒绝」 | ❌ | 既有 |
| `unsupported-media-type` | `Content-Type` 不是 `application/json` | 「请求必须使用 application/json」 | ❌ | 既有 |
| `internal-error` | 未归一化的未知异常 | 「内部错误」 | ✅ | 既有（`routes.js:191-198`）——**本轮新增路径不得落到这里** |
| `empty-text` | `tts.text` 为空 | 「没有可朗读的内容」 | ❌ | 既有，F3 不改 |
| `tts-failed` / `tts-empty-audio` / `tts-wrong-engine` | TTS 引擎失败 / 无音频 / 引擎不匹配 | 既有文案 | ✅ | 既有，F3 不改 |

**客户端侧（不进宿主）错误态**：

| 场景 | 触发条件 | 前端可读提示 | 可重试 |
|---|---|---|---|
| 版本锁定 | `getVersion(id).locked === true` | 「这一稿已加密且当前处于锁定状态，请先解锁」 | ❌ 需先解锁 |
| 版本不存在 | `getVersion(id)` 返回 `undefined` | 「这一稿已经不在了」 | ❌ |
| 保存评分失败 | `setVersionScore` 抛错 | 「评分已算出，但没能存下来：<原文>」 | ✅ |
| **创建大纲失败** | `createOutline` 抛错（**联调补正**：草案未规定） | 「大纲保存失败：<原文>」 | ✅ |
| 大纲保存失败 | `updateOutline` / `moveOutline` / `setOutlineCollapsed` / `deleteOutline` 抛错 | 「大纲保存失败：<原文>」 | ✅ |
| **移动被拒（不变量）** | `moveOutline` 返回 `false` | toast「不能把节点拖进它自己的分支里」+ **节点回弹** | — 用户重拖 |
| 日志已满 | `addJournal` 抛 `日志已满 200 条` | 「日志已满 200 条，请先删掉一些」 | ❌ 需先删 |
| 日志内容为空 | `addJournal` 抛 `日志内容不能为空` | 「先写点内容」 | ❌ |
| 切 kind 丢日志 | `kind` 从 `character` 改为其它且有日志 | 「改成「地点」后，这个人的 N 条日志会一并删除。确定吗？」（`NW.ui.confirm`，`danger:true`） | — |
| **删除大纲节点确认** | `deleteOutline` 前 | 「会连同 N 个子节点一起删除，**删除后无法恢复**。确定吗？」（`NW.ui.confirm`，`danger:true`，**【裁定 Q5】**） | — |

---

## 8. 字段映射表（覆盖界面全部数据点）

### 8.1 F2 · AI 打分

| 界面元素 | 契约字段 | 类型 | 空值表现 | 加载态 | 错误态 | 消费方 |
|---|---|---|---|---|---|---|
| 版本行「AI 打分」按钮 | — | — | 版本不存在 → 按钮不渲染 | — | `locked === true` → `data-blocked` + `aria-disabled` + title「这一稿已加密且当前处于锁定状态，请先解锁」 | `89-folio.js` `FolioDrawer.item()`（`89-folio.js:222` 起） |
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
| 打分时间（**联调补**） | `versions[].score.scoredAt` | `number`（epoch ms） | 不可空（存在 `score` 时） | — | — | 打分面板页脚「打分于 …」 |
| 生效权重提示（**联调补**） | `score.dimensions[].weight` | `number` | 不可空，Σ=100 | — | — | 维度条右侧「权重 N%」；`focus` 非空时提示「本次侧重：…」 |

### 8.2 F1-a · 书籍大纲（思维导图画布）

| 界面元素 | 契约字段 | 类型 | 空值表现 | 加载态 | 错误态 | 消费方 |
|---|---|---|---|---|---|---|
| 书架书籍行菜单「书籍大纲」 | — | — | — | — | — | `50-shelf.js` 菜单（与既有「设定集」同级，`50-shelf.js:1819-1830`）→ `P.onOutline(id, title)` |
| 大纲对话框 | — | — | — | `rows == null` → `NW.ui.spinner('读取…')` | 读失败 → `rows = []` + 错误行（照 `NW.dialogs.Lore` 的 `reload()`，`95-dialogs.js:5555`） | 新增 `NW.dialogs.Outline` |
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
| **「生成章节」** | `title` → `NW.db.createChapter`；**`summary` 不进正文**（**【裁定 Q6】**） | — | `unbound` / `orphan` 时可点 | `busy` | 抛错 → 错误行 | 详情面板 |
| **生成章节后的「正文待写」标注** | — | — | **【裁定 Q6 · 硬约束】该章必须显式标注「正文待写」**（不是「已有内容」） | — | — | 章节列表 / 章节标题旁 |
| 「绑定已有章节」 | `bindOutlineChapter(id, chapterId)` | — | `unbound` / `orphan` 时可点 | `busy` | — | 详情面板 |
| 「解绑」 | `bindOutlineChapter(id, null)` | — | `bound` / `orphan` 时可点 | `busy` | — | 详情面板 |
| **「删除节点」** | `deleteOutline(id)`（连子树一起删） | — | — | `busy` | 抛错 → 错误行；**【裁定 Q5 / Q19】必须 `NW.ui.confirm({danger:true})` 且文案含「会连同 N 个子节点一起删除」+「删除后无法恢复」**（N = `descendantCount`） | 详情面板 |
| **删除确认框 · 有子节点**（**【裁定 Q19 · Phase 3 必测截图】**） | `descendantCount`（**必须取 `enrich` 派生值，不得数画布上可见子节点**） | `number` > 0 | — | — | 文案必须同时出现「**子节点**」+「**连带 / 一起**删除」+ **具体数量 N**；缺任一 → **FAIL** | `NW.ui.confirm` |
| **删除确认框 · 叶子节点**（**【裁定 Q19 · Phase 3 必测截图】**） | `descendantCount` | `number` === 0 | — | — | **文案不得出现「子节点」字样**（谎报会让用户对后续真确认框失去警觉），但**仍必须 `danger: true`**；违反 → **FAIL** | `NW.ui.confirm` |
| **用户取消删除** | `NW.ui.confirm` 返回 `ok === false` | `boolean` | — | — | **不得发起任何写盘，也不得先乐观地从画布上移除节点**（U-14 细则第 5 条） | `NW.ui.confirm` |
| **拖拽改父子 / 同级顺序** | `moveOutline(id, newParentId, orderIndex)` | `Promise<boolean>` | — | 拖拽中**不写盘**（U-4） | **返回 `false` → 节点回弹 + toast「不能把节点拖进它自己的分支里」**；抛错 → toast「移动大纲失败」+ 回弹 | 画布 |
| 拖入折叠节点 | 先 `setOutlineCollapsed(newParentId, false)` | — | — | — | **漏做这一步 = 节点落进去就看不见**（U-6） | 画布 |
| 滚轮缩放 0.4–2.0 / 拖拽平移 | **无契约字段**（不落盘，§3.11） | — | 初始自适应居中 | — | — | 画布 React state |
| 当前选中节点 | **无契约字段**（不落盘，§3.11） | — | 刷新后回到「无选中」 | — | — | 画布 React state |
| 数据自检（联调用，不在 UI） | `checkOutlines(novelId)` | `{ok, problems[]}` | — | — | `ok === false` → L1/L2 自检 FAIL | `scripts/verify-r241-*.mjs` |

### 8.3 F1-b · 人物日志

| 界面元素 | 契约字段 | 类型 | 空值表现 | 加载态 | 错误态 | 消费方 |
|---|---|---|---|---|---|---|
| 日志区（**仅 `kind==='character'`**） | `lore[].kind` | `string` | 其它 kind → **整区不渲染** | — | — | `NW.dialogs.Lore` 编辑区（`95-dialogs.js:5679` 起） |
| 日志空态 | `listJournals(loreId)` 返回 `[]` | `JournalEntry[]` | 「还没有日志。记下这个人在第几章做了什么。」 | `NW.ui.spinner('读取…')` | 读失败 → `[]` + 错误行 | 日志区 |
| 日志条数 | `listJournals().length` / `JOURNAL_LIMIT` | `number` / `200` | 0 → 空态 | — | `>= 200` → 新增按钮 `data-blocked` + `aria-disabled` + `title` 说明原因（基线 §4「禁止静默 disabled」） | 日志区头部「N / 200」 |
| 日志时间 | `at` | `number`（epoch ms） | 不可空（非法回落 `createdAt`） | — | — | 日志条 |
| 日志正文 | `text` | `string` ≤1000 | 空 → 该条被 `cleanJournal` 丢弃 | — | — | 日志条 / 编辑框（`maxLength={1000}` + 计数） |
| 日志创建时间（**联调补**） | `createdAt` / `updatedAt` | `number` | 不可空（缺失回落 `0`） | — | — | 日志条 tooltip（「记于 … / 改于 …」） |
| 关联章节标题 | `chapterId` → `readOne('chapters', chapterId).title` | `string` | `chapterId === null` → 「未关联章节」；章节读不到 → 「章节已删除」 | — | — | 日志条 |
| 「跳到该章」 | `chapterId` | `string\|null` | `null` / 孤儿 → 按钮不渲染 | — | — | 日志条 |
| 新增 / 编辑 / 删除 | `addJournal` / `updateJournal` / `deleteJournal` | — | — | `busy` | 抛错 → 错误行（照既有 `save()` 的 `setError(errText(err,'保存失败'))`，`95-dialogs.js:5614`） | 日志区 |
| 切换 `kind` 确认 | `listJournals().length` | `number` | 0 → 不弹确认 | — | — | `NW.ui.seg` 的 `onChange`（`95-dialogs.js:5694`） |

### 8.4 F3 · 朗读控制

| 界面元素 | 契约字段 | 类型 | 空值表现 | 加载态 | 错误态 | 消费方 |
|---|---|---|---|---|---|---|
| 控制组容器 | `speaking \|\| paused` | `boolean` | `idle` → **整组不渲染** | — | — | `.nw-read-speakbar`（`62-read.js:4791` 起） |
| 「从头读」 | `speakFrom(0)` | — | `speechParagraphs()` 为 `[]` → 既有 `startSpeakHere` 同样静默返回；「从头读」同样静默不开始 | — | — | 控制组 |
| 「上一段」 | `at`（§5.3） | `number` | `at < 0` → 降级 `stopSpeak()`；`at === 0` → 重念第 0 段，`title`「已经是第一段」 | — | — | 控制组 |
| 「暂停 / 继续」 | `paused` / `pausedAt` / `pausedAtMs` / `pausedEngine` | `boolean` / `number` / `number` / `string` | 未暂停 → `pausedAt = -1` | — | system resume 卡死 → 兜底重念（**不弹错误**）；remote `play()` reject → `setSpeakError` + `stopSpeak()`（既有通道） | 控制组 |
| 「下一段」 | `at` | `number` | `at + 1 >= list.length` → `stopSpeak()` | — | — | 控制组 |
| **看门狗 / 暂停上限常量**（**联调补**） | `SPEAK_RESUME_WATCHDOG_MS` / `SPEAK_PAUSE_MAX_MS` | `number`（1500 / 600000） | **【裁定 Q15】必须导出且可被 L2/L3 读到** | — | — | `scripts/verify-r241-ui.mjs` 断言 |
| 喇叭（既有） | `speaking` | `boolean` | — | — | `speakError`（既有，`62-read.js:4897`） | **语义不变** |
| 朗读设置小三角（既有） | `speakMenu` | `boolean` | — | — | — | **不变** |

---

## 9. 向后兼容与「不要动其他功能」的逐条影响面

### 9.0 F1-a 思维导图化（Q-09 / Q-10）专项影响面

| 改动 | 对既有功能的影响 | 风险等级 | 缓解 / 联调必测 |
|---|---|---|---|
| `parentId` 树从「两级」放宽为「任意深度」 | **对既有功能零影响**（`outlines` 是全新 store）。联调已核实既有 `orderChapters` 的 `walk` **本来就是递归的**（`10-db.js:827-833`）→ `orderOutlines` 逐字复制即可，**不需要**改 `orderChapters` | **无** | 联调实测：建 4 层树，`orderOutlines` 输出深度优先序正确；`checkOutlines().ok === true` |
| 新增落盘字段 `collapsed` | 全新 store 的新字段，对既有 9 个 store **零影响**。备份整行读写自动带上 | **无** | 联调实测：折叠 → 刷新 → 仍折叠；折叠状态进 JSON 备份并能恢复 |
| **不变量 O-1/O-2/O-3 + `moveOutline` 拒绝写盘** | 全新 store 内的写时校验，不触碰任何既有写入路径 | **低** | **联调必测 4 条**：① 把节点拖进自己的子树 → 返回 `false` + 节点回弹 + toast；② 把节点拖成自己的父 → `false`；③ 拖到不存在的父 id → `false`；④ 拖到另一本书的节点下 → `false`。四条之后 `checkOutlines().ok` 必须仍为 `true` |
| **`moveOutline` 返回 `Promise<boolean>`** | 全新方法，无既有调用方 | **无** | 前端必须处理 `false`（回弹），**不得**只 catch 异常 |
| `moveOutline` **两组都重排** `order`（与既有 `moveChapterUnlocked` 有意差异） | 只影响 `outlines`（新 store）。**不改 `chapters`** → 既有章节树行为逐字不变 | **无** | `checkOutlines()` 不得报 `order-gap`；既有 `verify-shelf-detail` / `verify-read-*` 全绿 |
| `moveOutline` 步骤 9 **补 `\|\| row.id === id`**（**联调补正**） | 全新方法；补上后与既有 `moveChapterUnlocked`（`10-db.js:1069`）判据一致 | **无** | 联调必测：把节点拖到**新父节点下且旧 order 恰等于新下标**的位置 → `parentId` 必须真的改变（草案版本会静默丢失） |
| `updateOutline` 的 `patch` **不接受 `order` / `collapsed`** | 全新方法 | **无** | 前端必须改用 `moveOutline` / `setOutlineCollapsed`；`updateOutline` 收到这两个键时**静默忽略**（不抛） |
| 新增只读 `checkOutlines` | 纯读，不写盘，对既有功能零影响 | **无** | L1/L2 自检用它断言 O-1..O-3 |
| `serialise('chapter', …)`（**不用 `serialise('outline')`**） | 既有 `serialise`（`10-db.js:139-147`）只有 `settings` 与 `chapterCreateChain` 两条链 → 写 `'chapter'` 落到 `chapterCreateChain` | **低** | **不改 `serialise` 本身**（零改动）。后果：大纲写操作与章节创建/移动/删除串行。200+ 节点下一次 `moveOutline` 只写十几行，代价可接受 |
| **不引入任何第三方布局库**（Q-10） | 零依赖约束与基线 Q-08 一致；`package.json` 的 `dependencies` / `devDependencies` **一个字都不动** | **无** | 联调核对：`git diff package.json` 为空；`node_modules` 无新增 |
| **视口状态不落盘**（§3.11） | 不新增任何字段；对既有功能零影响 | **无** | 联调实测：缩放 + 平移 + 选中后刷新 → 回到自适应居中 + 无选中（**这是契约规定的行为，不是缺陷**） |
| `listOutlines` 全量返回（不分页） | 与既有 `listChapters`（一次返回 2000+ 章节）同模式 | **低** | 联调实测：200+ 节点下 `listOutlines(novelId, {enrich:true})` 耗时与内存；画布交互不卡 |
| **画布自研交互的既有门禁** | 新增 `NW.dialogs.Outline` 会被 `scripts/verify-dialog-kinds.mjs` 检查（`openDialog('outline')` 必须有 `NW.dialogs.Outline`） | **低** | 联调跑 `verify-dialog-kinds.mjs` + `verify-all.mjs` |
| **Esc 语义（U-2）** | 与既有 `FolioDrawer`（捕获阶段监听 Esc，`89-folio.js:183` 起）和 `NW.dialogs.Lore`（`modal()` 默认关闭）**行为不同**——这是**新对话框的有意设计**，不改既有对话框 | **低** | 联调必测：双击节点 → 改标题 → 按 Esc → **只退出编辑，对话框不关**；焦点不在输入框时按 Esc → 关闭对话框 |

### 9.1 `cleanLore` / `updateLore`（**F1-b 最高风险点**）

| 改动 | 对既有功能的影响 | 风险等级 | 缓解 |
|---|---|---|---|
| `cleanLore` 追加 `if (kind === 'character') { … out.journal = … }` | ① 既有 4 类卡的返回对象**只在 `kind==='character'` 且日志非空时**多一个 `journal` 键。② `place` / `item` / `note` 三类的落盘形态**逐字节不变**（键集合仍是 `{novelId,kind,name,body}`）。③ `createLore` 的 `Object.assign({id,createdAt,updatedAt}, clean)` 形态不变（`10-db.js:2064`，联调已核实）。 | **低** | L1 加一条断言：`kind !== 'character'` 时 `cleanLore` 的返回**不含** `journal` 键 |
| `updateLore` 追加 `if (!hasOwnProperty(merged,'journal')) delete next.journal;` | ① 既有 `lore` 行**没有** `journal` 键 → `delete` 是 no-op → **零影响**。② 只影响 R241 之后写入的 `character` 行。 | **低** | 联调必须实测：老库（v5，无 `journal`）上打开设定集 → 改名字 → 保存 → 读回，字段集与改动前完全一致 |
| 既有 `95-dialogs.js:5607` 的 `updateLore(id, {name, kind, body})`（不带 `journal`） | `Object.assign({}, current, patch)` 里 `current.journal` 仍在 → `cleanLore` 保留 → **日志不丢** ✓（联调已核实源码） | **无** | 已核对确认 |
| 切换 `kind`（character → place）会丢日志 | **新引入的数据丢失路径** | **中** | **UI 必须弹 `NW.ui.confirm`**（§4.3）。这是前端责任，写进契约 |
| `listLore` 不改 | 既有 Lore 对话框、`dump()`、`library.mirror`、`deleteNovel`、`restoreTrash` 全部零影响 | **无** | 归一化放在新增的 `listJournals` 里 |

### 9.2 `DB_VERSION` 5 → 6 与 `STORES` 追加 `outlines`（**门禁协同**）

| 改动 | 影响 | 风险等级 | 必须同步的动作 |
|---|---|---|---|
| `DB_VERSION = 6` | ① 触发 `onupgradeneeded`；既有 9 个 `contains()` 守卫逐字不动 → 旧库原地升级、既有行不动。② 多标签页下 `onblocked` 等待（既有行为）。③ `onupgradeneeded` 的 `catch` 会 abort 整个升级 → **新增块只能用 `contains` / `createObjectStore` / `createIndex`** | **中** | 联调必须实测：v5 库 → v6 升级 → 9 个既有 store 数据完好；两标签页并发升级 |
| `STORES` 追加 `'outlines'` | ✅ **门禁已由联调改造完成（2026-12-09）**。见 **§10.1** | **已解除** | ⚠️ **交接缺口见 §10.1.3** |
| `dump()` 追加 `outlines` | ① `verify-data-audit.mjs:274` 用 `keys.every(key => key in snap)`（8 个 key）→ **追加 key 不打断** ✓（联调已核实）。② `dump()` 用 `readAllStrict` → 若 `outlines` store 读失败，**整个导出失败**（B1 语义，正确）。③ 备份 JSON 体积增加（大纲是小数据，可忽略） | **低** | 已核实无门禁冲突。**建议 L2 加一条自检断言**：`Object.keys(await NW.db.dump())` 必须包含 `'outlines'`（与 §10.1.3 的缺口互补） |
| `planRestore` / `replaceAll` 不改 | 旧备份无 `outlines` key → `carried:false` → **保留本地大纲不清空**（R79 语义）✓ | **无** | 已由 `verify-restore.mjs` 的「旧快照缺大纲 → 保留」断言覆盖 |
| `scripts/verify-data-audit.mjs` 的 `DB_STORES`（`:63`，本地 9 项常量） | **【裁定 E-2】** 它**不读** `NW.db.STORES`，用自己的常量调 `planRestore` → **不被打断** ✓（联调已核实）。**本轮不改这个脚本。** | **无** | — |

### 9.3 备份 / 恢复

| 路径 | 影响 | 风险 |
|---|---|---|
| JSON 全量备份（`exportBackupJson` → `dump()`） | `outlines` 与 `lore.journal` 都进备份 ✓ | 低 |
| 恢复（`importBackupJson` → `replaceAll`） | 新备份含 `outlines` → 整库替换语义不变；旧备份缺 `outlines` → 保留本地 ✓ | 低 |
| 文件夹快照（`library.mirror`） | `lore.journal` **自动**随行 ✓；`outlines` **不进**（**【裁定 Q8】** Host 无改动）→ 从文件夹恢复时大纲**保留本地不清空**（安全，不丢数据，但换机器时带不过去） | **中（功能缺口，非回归）** |
| `saveBackup`（`30-io.js:554`） | 透传 `dump()` ✓ | 无 |

### 9.4 回收站

| 改动 | 影响 | 风险 | 缓解 |
|---|---|---|---|
| `deleteNovel` 追加 `outlines` 收集 + 删除 | ① 既有 `payload` 结构**只多一个 `outlines` 键**，`novel` / `chapters` / `versions` / `marks` / `lore` / `revisions` 逐字不动。② `verify-data-audit.mjs` 的 `testDeletes`（`deleteNovel` 写失败抛错）仍成立（多几个 op 不影响 `writeBatch` 失败路径）。③ 删书后大纲不再残留成孤儿行（**这是修复，不是回归**） | **中** | 联调必须实测：删书 → 回收站 → 撤销 → 大纲完整回来；清空回收站 → 大纲已随书删除 |
| `restoreTrash` 追加**独立循环**还原 `payload.outlines` | ⚠️ **【裁定 E-1 · 硬约束】见 §10.2** | **高（若改错）** | 必须新增独立循环 |
| `deleteChapter` **不**带 `outlines` | 章节删除后大纲节点变孤儿（**设计如此**，§3.10）；章节从回收站恢复后绑定自动复活 | **无（设计）** | 前端必须显式渲染孤儿态，不得静默显示成「未绑定」 |
| `emptyTrash` 不改 | 只 `clear('trash')`；大纲已在 `deleteNovel` 时删除 | **无** | — |
| `verify-no-notes.mjs` 的其它断言 | `!/store: 'notes'/.test(db)`、`!/notes: notes \|\| \[\]/.test(db)`、`!/listNotes\|createNote\|…/.test(db)` —— 本轮**不得**出现 `store: 'notes'` / `notes: notes || []` / `listNotes` 等字样。`outlines` / `journal` 不命中这些正则 ✓ | **无** | 联调跑 `verify-no-notes.mjs` 复核（当前 26 passed, 0 failed） |

### 9.5 `versions.score`

| 路径 | 影响 | 风险 |
|---|---|---|
| `hydrateVersion` / `listVersions` / `getVersion` | 都是 `Object.assign({}, record, …)` → `score` 自动带出，**零改动** ✓（联调已核实 `10-db.js:648-657` / `:1344-1363` / `:1456-1461`） | 无 |
| `saveVersion` 的 50 条自动快照裁剪 | `saveVersion`（`10-db.js:1272-1337`）构造的 `version` 是**字面量、不带 `score`** → 新快照永远无分数。裁剪只删 `kind !== 'final'` 的自动快照（`:1322-1334`）→ 给自动快照打的分会随版本一起被裁掉；**final 版本永不裁剪** → final 的分数永久保留 ✓ | 低（符合预期） |
| `deleteVersion` | 删整行 → 分数同删 ✓（**符合 Q-05**） | 无 |
| `setFinalVersion` / `listChaptersForOutput` / 导出 | 不读 `score` → **零影响** ✓ | 无 |
| `applyBooks`（LAN 同步） | 联调已核实 `applyBooks`（`10-db.js:2271-2420`）**只 `delete` versions，从不 `put` versions** → **`score` 不会被对端覆盖** ✓。但对端删章节时本地版本连同分数一起删 | 低 |
| 加密 | `score` **明文**（**【裁定 Q-05 / Q12】**）。`setVersionScore` **必须用 `readOne`（原始行）而非 `getVersion`（已解密）**，否则会把明文写回 `content` → 破坏 `enc:v1:` 密文形态 | **高（若实现错）** | 契约 §2.8 已写死；**L2 selftest 必须断言：加密开启时打分落盘后 `versions.content` 仍是 `enc:v1:` 前缀** |

### 9.6 F2 `score` 路由

| 路径 | 影响 | 风险 |
|---|---|---|
| `lib/routes.js` 新增 `case 'score':` + `handleScore()` | `dispatch` 的 switch 新增一个 case，**不改动任何既有 case**（联调已核实 `dispatch` 在 `:3287`，现有 `case 'models'` / `'proofread'` / `'revise'` 在 `:3291` / `:3293` / `:3295`）。`createHandler` / `registerRoutes` / `errorEnvelope` / `sendJson` 全部不动 | 低 |
| `lib/ai.js` 新增 `scoreChapter` + `parseScoreJson` + `computeScoreTotal` + 常量 | **不改动任何既有函数**（`chatOnce` / `streamText` / `stripFences` / `resolveTarget` / `withSystem` / `parseAdviceJson` / `parseMatchJson` / `matchJournals` 全部只读不改）。新增导出不影响既有 import | 低 |
| `lib/lansync-server.js` | **不动**。**【裁定 Q3】** 它有自己独立的路径白名单（只有 `/nw/v1/ai/proofread` 与 `/nw/v1/ai/revise`，`lansync-server.js:310`，联调已核实）→ `score` **不会**暴露到 LAN 手机端 | 低 |
| `scripts/verify-host.mjs` | 它 import `lib/routes.js` 并用假 LLM 跑全 HTTP 路径。新增 case 不破坏既有断言；**联调在 `verify-r241-host.mjs` 里单独覆盖 `score`** | 低 |
| 模型花费 | 新增一条 AI 调用路径。用户点一次打一次分（可取消）。LAN 花费上限不适用于这条路由（LAN 未暴露） | 低 |

### 9.7 F3 朗读控制

| 路径 | 影响 | 风险 |
|---|---|---|
| `62-read.js` 新增 `paused` state + `pausedAt` / `pausedAtMs` / `pausedEngine` + 4 个回调 + 控制组 JSX | ① 既有 `speakRef.current` 的 `gen` / `list` / `audio` / `url` **逐字不动**（`62-read.js:2346`）。② `stopSpeak` **必须**补清 `paused` 系列字段——这是**对既有函数的追加清理**，不改其既有行为。③ 既有喇叭按钮、设置小三角、`speakMenu`、`startSpeakHere`、`restartAt`、`changeRate`、`changeEngine`、`speakFrom`、`speakRemote`、`speechParagraphs` **行为全部不变** | **中** |
| **新增两个导出常量**（`SPEAK_RESUME_WATCHDOG_MS` / `SPEAK_PAUSE_MAX_MS`） | 模块级 `export const`，对既有行为零影响 | **无** | **【裁定 Q15】** L2/L3 必须能读到 |
| 既有门禁 | `verify-read-tts.mjs` / `verify-read-audit.mjs` / `verify-read-nav.mjs` / `verify-read-spread.mjs` / `verify-read-entry.mjs` / `verify-read-book.mjs` 全部覆盖 `62-read.js` → **联调必须全绿** | 中 |
| `lib/tts.js` / `handleTts` | **不动** ✓ | 无 |
| 宿主请求量 | 暂停 / 继续 / 前进 / 后退 / 从头读 **不新增任何 `tts` 请求**。⚠️ 前提：remote 引擎暂停时**不得** `gen += 1`（否则 `pending[]` 闭包缓存失效，会重新向宿主要一遍音频） | **高（若实现错）** | 契约 §5.5 已写死；**L3 探针必须断言「暂停→继续」期间宿主 `tts` 请求数不变** |
| `42-icons.js` 追加 `pause` / `play` | 既有 50 个 `PATHS` 条目逐字不动，`NW.icon` 对未知名「画 nothing 而不抛」（`42-icons.js:24-25`、`:247`）→ 零回归 | 低 | **【裁定 Q7】** L3 必须截图验证两个图标渲染正常 |

### 9.8 全局「不动其他功能」自检项（联调执行）

1. `npm run build` 退出码 0
2. `node scripts/verify-all.mjs` 无新增 FAIL（既有 40+ 脚本）
3. 既有 9 个 store 的记录在 v5 → v6 升级后逐字段不变
4. 既有 4 类 `lore` 卡在老库上「打开 → 改名 → 保存 → 读回」字段集不变
5. 既有 `NW.dialogs.Lore` 的两栏栅格、`KIND_LABELS`、类型切换器渲染不变
6. 既有喇叭按钮语义、`speakError` 展示位置、朗读设置菜单不变
7. 既有版本抽屉的「定为付印 / 对比当前 / 恢复 / 删除」四个按钮行为不变
8. 改动前产物 SHA-256（基线 §1）与改动后对比：`lib/routes.js` / `lib/ai.js` / `client/src/10-db.js` / `62-read.js` / `89-folio.js` / `90-app.js` / `95-dialogs.js` / `client/client.js` 必然变化（这是本轮改动本身），但 `index.js` / `lib/tts.js` / `lib/library.js` / `lib/lansync-server.js` / `cordis.patch.yml` / `package.json` 的 SHA-256 **必须与基线完全一致**
9. **【裁定 Q14】`PLUGIN_VERSION` 与 `package.json` 的 `version` 本轮都不 bump，且两者必须仍然一致**（`index.js:21-23` 明确写了「by hand 保持一致」）

### 9.9 改动落点总表（文件 | 改动性质 | 是否触碰既有行为 | 对应门禁）

| 文件 | 改动性质 | 是否触碰既有行为 | 对应门禁 / 验证 |
|---|---|---|---|
| `lib/routes.js` | **新增** `case 'score':` + `handleScore()` | **否**（不改任何既有 case；`errorEnvelope` / `sendJson` / `createHandler` / `registerRoutes` 全部不动） | `verify-r241-host.mjs`（L1）；`verify-host.mjs` 无新增 FAIL |
| `lib/ai.js` | **新增** `scoreChapter` / `parseScoreJson` / `computeScoreTotal` / `SCORE_*` 常量 | **否**（既有函数只读不改） | `verify-r241-host.mjs`（L1）+ `verify-r241-score.mjs`（L2，含 §2.4.1 的 L2-W1..W6） |
| `lib/lansync-server.js` | **不动** | 否 | 静态核对：`git diff` 为空 |
| `lib/tts.js` / `lib/library.js` / `lib/client-state.js` / `index.js` / `cordis.patch.yml` / `package.json` | **不动** | 否 | SHA-256 必须与基线 §1 完全一致 |
| `client/src/10-db.js` · `DB_VERSION` | **变更** 5 → 6 | **否**（既有 9 个 `contains()` 守卫逐字不动） | 联调实测 v5 → v6 升级；两标签页并发升级 |
| `client/src/10-db.js` · `STORES` | **变更**（追加 `'outlines'`） | **否**（只追加一项） | `verify-restore.mjs`（已改造，见 §10.1） |
| `client/src/10-db.js` · `dump()` | **变更**（追加一个 key） | **否**（既有 8 个 key 逐字不动） | `verify-data-audit.mjs` 无新增 FAIL（**【裁定 E-2】** 本轮不改该脚本）；L2 断言 `dump()` 含 `outlines` |
| `client/src/10-db.js` · `deleteNovel()` | **变更**（追加 `payload.outlines` + delete ops） | **否**（既有 `payload` 键逐字不动） | `verify-data-audit.mjs` 的 `testDeletes` 无新增 FAIL；联调实测删书 → 回收站 → 撤销 |
| `client/src/10-db.js` · `restoreTrash()` | **变更**（**追加独立循环**） | **否**（**【裁定 E-1】** 既有 `for (const key of ['lore','revisions'])` 逐字不动） | `verify-no-notes.mjs:60` 字面量断言必须仍为 1 |
| `client/src/10-db.js` · `cleanLore()` | **变更**（增量保留 `journal`） | **否**（`place`/`item`/`note` 落盘形态逐字节不变） | L1 断言：`kind !== 'character'` 时返回不含 `journal` 键 |
| `client/src/10-db.js` · `updateLore()` | **变更**（+1 行 `delete next.journal`） | **否**（既有行无 `journal` 键 → no-op） | 联调实测老库「打开 → 改名 → 保存 → 读回」字段集不变 |
| `client/src/10-db.js` · `outlines` 全套 | **新增** store + `cleanOutline` + 10 个方法 | **否** | `verify-r241-*`（L1/L2）；`checkOutlines().ok === true` |
| `client/src/10-db.js` · `setVersionScore` | **新增** | **否** | L2 断言加密开启时 `versions.content` 仍是 `enc:v1:` 前缀 |
| `client/src/30-io.js` | **新增** `NW.ai.score` / `NW.ai.scoreSafe` | **否** | L1/L2 |
| `client/src/42-icons.js` | **新增**（`PATHS` 末尾追加 `pause` / `play`） | **否**（**【裁定 Q7】** 既有 50 项逐字不动） | **L3 必须截图验证两个图标渲染正常** |
| `client/src/50-shelf.js` / `90-app.js` | **新增** 菜单项 + `onOutline` | **否**（既有「设定集」项不动） | `verify-shelf-detail.mjs` 无新增 FAIL |
| `client/src/62-read.js` | **新增** 控制组 + `paused` 系列 + 2 个导出常量 | **是（追加清理）**：`stopSpeak` 必须补清 `paused` 系列字段；**不改其既有行为** | `verify-read-tts/audit/nav/spread/entry/book.mjs` 全绿；**L3 断言暂停→继续期间宿主 `tts` 请求数不变** |
| `client/src/89-folio.js` | **新增** 「AI 打分」入口 | **否**（既有四个按钮行为不变） | `verify-folio*.mjs` 无新增 FAIL |
| `client/src/95-dialogs.js` | **新增** `NW.dialogs.Outline` + 日志区 | **否**（既有 `NW.dialogs.Lore` 骨架不动） | `verify-dialog-kinds.mjs`；联调实测既有 Lore 渲染不变 |
| `scripts/verify-restore.mjs` | **已完成**（联调，2026-12-09） | **否**（断言收紧 + 扩充 + TODO 注释块，不改源码） | 见 §10.1；**Phase 3 必须复验两条 TODO 断言已变真（H-24，阻断级）** |
| `scripts/verify-no-notes.mjs` | **不动** | 否 | 字面量断言 `:60` 必须仍成立 |
| `scripts/verify-data-audit.mjs` | **不动**（**【裁定 E-2】**） | 否 | — |
| **v0.11 新增落点（联调补录）** | | | |
| `lib/ai.js` · `SCORE_SYSTEM` | **新增导出**（评分 system prompt 字符串） | **否** | L1 断言：非空 + 含 6 个维度 key + 满足 §2.7 #7 的 5 条内容约束（**H-23**） |
| `client/src/40-ui.js` | **不动** | 否 | 复用既有 `confirmAsync`（`:424-437`）；`danger: !!o.danger`（`:433`）行为不变 |
| `client/src/90-app.js` · 删除确认框 | **新增**调用点（照既有 `:2214-2218` 的 `danger:true` 范例） | **否** | **Phase 3 两种节点各实测截图（U-14 细则第 7 条 / H-21，阻断级）** |

---

## 10. 实现约束（硬约束汇总）

### 10.1 **【裁定 Q1】** `scripts/verify-restore.mjs` 门禁改造（已完成 + 交接）

#### 10.1.1 已落地的改动（联调，2026-12-09）

| # | 裁定要求 | 落地情况 |
|---|---|---|
| 1 | 原 `STORES.length !== 9` 改为**集合包含断言**：`STORES` 必须是数组、元素唯一、且包含既有 9 个（`novels / chapters / versions / trash / settings / notes / marks / revisions / lore`），**不再断言总数** | ✅ 已落地。用 `LEGACY_STORES` 常量 + `new Set(NW.db.STORES).size !== NW.db.STORES.length` 查重 + `LEGACY_STORES.every(s => NW.db.STORES.includes(s))` |
| 2 | 新增断言：`STORES` 含 `outlines` | ✅ **已闭环**。联调 Phase 1 按主理人 §四 裁定留 TODO 注释；**前端已在 Phase 2 落地两条真断言**（`verify-restore.mjs:151-174`），**联调已提前复验通过并做变异测试证明非空洞**，见 §10.1.4 |
| 3 | 断言 #3「完整备份九个 store 全部承载」的 `full` fixture 追加 `outlines: []`，措辞改为「完整备份全部 store 都被承载」 | ✅ 已落地。`full` fixture 已加 `outlines: []`，措辞已改；`STORES.every(...)` 逻辑逐字未动 |
| 4 | **新增**：「旧快照缺 `outlines` → 保留，不清空」（`entry(oldFolder, 'outlines').carried === false`） | ✅ 已落地（防数据丢失门禁） |
| 5 | 其余既有断言**逐字不动** | ✅ 已落地 |

**构建证明（联调实测，2026-12-09）**：
- `node scripts/verify-restore.mjs` → **17 通过 / 0 失败，退出码 0**
- `npm run build` → **退出码 0**，`verify-restore.mjs` 在构建链中被正常执行（`scripts/build-client.mjs:60`）
- `node scripts/verify-no-notes.mjs` → **26 passed / 0 failed，退出码 0**
- `node scripts/verify-data-audit.mjs` → **退出码 0**

**⚠️ 关于「产物 SHA-256 与基线一致」这一条 —— 状态已变化，联调据实记录**：
- **Phase 1 时刻**（联调只改门禁脚本时）：9/9 基线产物 SHA-256 与 `BASELINE-R241.md` §1 **逐字节一致**，`git status` 只有 `scripts/verify-restore.mjs` 一个 M —— 证明联调未触碰任何源码。
- **Phase 2 已开工后**（联调本次复验时刻）：`git status` 显示 `client/src/10-db.js` / `lib/ai.js` / `lib/routes.js` / `client/client.js` 均已 **M**（`git diff --stat`：共 2142 insertions）。这是**前端/后端按本契约 v1 并行落码的结果，不是联调改动**。联调本轮**未改任何源码**，只改了 `scripts/verify-restore.mjs`。
- 因此「产物 SHA-256 与基线逐字节一致」这条**在 Phase 2 之后不再成立，也不应再作为联调的验收项**；基线 SHA-256 的对照基准改为**联调在 Phase 4 部署前重新取一次**。

**非空洞性证明（联调实测）**：`planRestore` 对 `outlines` 的三种输入分别返回 `carried = false / true / false`（缺 key / 显式 `[]` / `null`），`Set` 查重在 10 项下为真 → 断言不是恒真。

#### 10.1.2 **【硬约束】** 落地实现用 `PLANNED` 并集取代裁定第 2 条的原因（**历史记录**）

```js
const PLANNED = STORES.includes('outlines') ? STORES : STORES.concat(['outlines']);
function plan(snapshot) { return NW.db.planRestore(snapshot, PLANNED, SETTINGS_KEY); }
```

`planRestore` 只为传入的 `stores` 逐个产出决策行。**在 `STORES` 还没有 `outlines` 的 Phase 1 时刻**，若直接写 `entry(oldFolder, 'outlines').carried === false`，`plan()` 里根本没有 `outlines` 那一行，`entry()` 返回 `{}`，`.carried` 是 `undefined`，`undefined === false` 为 **false** → 断言 **FAIL**。也就是说：裁定第 4 条（防数据丢失门禁）在 `STORES` 追加 `outlines` **之前无法以字面形式通过**。

并集方案让第 4 条在「加 store 之前」和「之后」都是真门禁。**Phase 2 之后 `outlines` 已进入 `STORES`，该并集已退化为 no-op**（前端在 `verify-restore.mjs:180-182` 的注释里也写明了这一点，并说明保留它是为了「将来若有重构把 store 从列表里漏掉，断言仍然有意义」）。**联调认可保留**。

#### 10.1.3 ⚠️ **交接说明（必须执行，否则是静默缺口）**

> **【裁定 · 主理人 `LEAD-RULINGS.md` §四 第 2 条】** 保留并集写法，但必须在 `scripts/verify-restore.mjs` 里加一段**醒目的 TODO 注释**，写明「前端把 `outlines` 加进 `STORES` 的同一笔改动里，必须把下面两条断言从 TODO 变成真断言」。这两条**由前端在 Phase 2 落地**，联调不需要现在加 —— 但注释必须留，否则这个缺口会被忘掉。

#### 10.1.3 ✅ **交接说明（已闭环 · 联调已提前复验）**

> **【裁定 · 主理人 `LEAD-RULINGS.md` §四 第 2 条】** 保留并集写法，但必须在 `scripts/verify-restore.mjs` 里加一段**醒目的 TODO 注释**，写明「前端把 `outlines` 加进 `STORES` 的同一笔改动里，必须把下面两条断言从 TODO 变成真断言」。这两条**由前端在 Phase 2 落地**。

**联调 Phase 1 已落地 TODO 注释**（当时位于第 77-93 行），标题 `TODO(R241 · 前端 Phase 2 · 联调 Phase 3 复验 · 阻断级)`，写明两条待转真的断言：① `NW.db.STORES.includes('outlines') === true` ② `Object.keys(await NW.db.dump()).includes('outlines') === true`，并写明「在两条断言都变成真断言并通过之前，不得把并集当『冗余』删掉」。加注释后重跑 → **17 通过 / 0 失败，退出码 0**。

#### 10.1.4 ✅ **前端 Phase 2 落地情况 · 联调复验结论（阻断级检查项 · 已通过）**

**联调于 2026-12-09 打开 `scripts/verify-restore.mjs` 与 `client/src/10-db.js` 逐行复验，结论：两条断言均已从 TODO 变成真断言且实际生效。**

| 检查项 | 落地位置 | 联调复验结论 |
|---|---|---|
| ① `NW.db.STORES.includes('outlines')` 为真 | `verify-restore.mjs:151-154`（`if (!STORES.includes('outlines')) { … process.exit(1) }`） | ✅ **真断言**，非注释、非 `if (false)` |
| ② `Object.keys(await NW.db.dump())` 含 `'outlines'` | `verify-restore.mjs:155-174`（先断言 `NW.db.dump` 是函数 → 真跑 `await NW.db.dump()` → `dumpedKeys.includes('outlines')` 不成立则 `exit(1)`） | ✅ **真断言**。前端**额外**造了一个只支持读的 fake IndexedDB（`:44-105`，`getAll` / `get` only，注释明确「支持写入的 fake 会让真实写路径的 bug 看起来是绿的」），让 `dump()` **真的执行**而不是匹配源码字符串 —— **比联调要求的更强，联调认可** |
| 注释块已改为「TODO 已转成真断言」 | `verify-restore.mjs:142-150` | ✅ 语义正确，仍保留两条断言的原文供追溯 |
| `PLANNED` 并集保留 | `verify-restore.mjs:183`，注释 `:176-182` 说明「`outlines` 现已在 `STORES` 里，并集今天是 no-op；保留它是为了将来若有重构把 store 从列表里漏掉时断言仍有意义」 | ✅ 联调认可保留 |
| `10-db.js` 侧 `outlines` 已入 `STORES` | `10-db.js:25-26`：`DB_VERSION = 6`、`STORES` 10 项（含 `'outlines'`） | ✅ |
| `10-db.js` 侧 `dump()` 导出 `outlines` | `10-db.js:2904` 起，`const outlines = await readAllStrict('outlines')` + 返回对象含 `outlines` | ✅ 用 `readAllStrict`（不吞错），符合 B1 约定 |

**变异测试（联调实测，证明两条断言不是恒真）**：

| 变异 | 断言① | 断言② | 结论 |
|---|---|---|---|
| BASE（未变异） | `true` | `true` | 门禁绿 ✓ |
| **MUT-A**：`STORES` 里删掉 `'outlines'` | **`false` → 门禁红** | `true` | 断言①**能抓住**「STORES 漏 outlines」 |
| **MUT-B2**：`dump()` 返回对象漏掉 `outlines` 键 | `true` | **`false` → 门禁红** | 断言②**能抓住**「备份漏 outlines 桶」 |
| MUT-B1：`dump()` 读成 `[]` 但仍导出 `outlines` 键 | `true` | `true` | **符合设计**：断言②检查的是「备份必须携带 outlines 桶」，不是「必须非空」；显式空数组 = 清空，是 `planRestore` 的既有正确语义 |

**门禁复跑（联调实测，2026-12-09，Phase 2 落码后）**：
- `node scripts/verify-restore.mjs` → **17 通过 / 0 失败，退出码 0**
- `node scripts/verify-no-notes.mjs` → **26 passed / 0 failed，退出码 0**
- `node scripts/verify-data-audit.mjs` → **退出码 0**
- `npm run build` → **退出码 0**

**【E-1 同步复验 · 通过】** `10-db.js:1574` 既有 `for (const key of ['lore', 'revisions'])` **逐字未动**，全仓出现次数实测 **= 1**；前端按裁定**新增了独立循环** `for (const key of ['outlines'])`（`10-db.js:1585`）。`verify-no-notes.mjs:60` 的字面量断言仍然成立（26 passed / 0 failed）。

**结论：H-24（Q1 残留缺口）已闭环，Phase 3 无需再挂这一条阻断项。**

### 10.2 **【裁定 E-1 · 硬约束 · 阻断】** `restoreTrash` 还原 `outlines`

> ### ⚠️ **绝对禁止把既有数组字面量 `['lore', 'revisions']` 改掉。**
>
> `client/src/10-db.js` 的 `restoreTrash` 内现有（**Phase 1 时为 `:1527`；Phase 2 落码后实测为 `:1574`，内容逐字未变**）：
> ```js
> for (const key of ['lore', 'revisions']) {
> ```
> `scripts/verify-no-notes.mjs:60` 有字面量断言（联调已独立核实，行号与内容逐字如下）：
> ```js
> ok(countOf(db, "for (const key of ['lore', 'revisions'])") === 1, 'the trash payload no longer lists lore/revisions');
> ```
> 该脚本被 `scripts/build-client.mjs:264` 当**构建门禁**跑。
>
> **把 `['lore', 'revisions']` 改成 `['lore', 'revisions', 'outlines']` 会让 `npm run build` 必然 FAIL。**
>
> ### ✅ **必须新增一个独立循环**，例如：
> ```js
> for (const key of ['outlines']) {
>   // 与既有 lore / revisions 分支同构：还原 payload[key] 的每一行
> }
> ```
> **✅ 联调 Phase 2 复验（2026-12-09）**：既有循环在 `10-db.js:1574` **逐字未动**，全仓出现次数实测 **= 1**；前端已按裁定**新增独立循环** `for (const key of ['outlines'])`（`10-db.js:1585`）。`verify-no-notes.mjs` → **26 passed / 0 failed，退出码 0**。**E-1 已闭环。**

### 10.3 其余硬约束速查

> **裁定状态（联调 `grep` 复验，2026-12-09）**：本节与 §12 中 **Q2 / Q3 / Q5..Q15 全部为「已裁定 · 按建议执行」**（主理人 2026-12-09 裁定，均采纳后端建议，无一处例外）；**Q16..Q22 全部为「已裁定」**（`LEAD-RULINGS.md` §三 + v0.11 定版消息）。**本文档不含任何「待裁定」项**，执行者不得改判、不得自行增补。草案 v0.11 §10 状态总览把这些项标为「待裁定」属状态失真，已由联调改正（§11 D-21）。

| # | 约束 | 出处 |
|---|---|---|
| H-1 | `scoreChapter` **必须**用 `streamText` + `withSystem`，**不得**用 `chatOnce`；**必须**传 `sessionId: str(payload.sessionId) \|\| WEB_AI_SESSION` | **【裁定 Q4】** §2.7 |
| H-2 | `total` **必须**由宿主按 §2.4.1 公式计算，**不得**采用 `modelTotal`；L2 必须有 §2.4.1 的 L2-W1..W6 断言 | **【裁定 Q2】** §2.4.1 |
| H-3 | 「生成章节」= **空正文 + 大纲标题**；**不得**把 `summary` 灌进正文；**不得**调 `saveVersion`；UI 必须显式标注「正文待写」 | **【裁定 Q6】** §3.8 |
| H-4 | 大纲节点删除**不进回收站**；必须 `NW.ui.confirm({danger:true})` 且文案含「删除后无法恢复」 | **【裁定 Q5】** §3.8 |
| **H-21** | **删除确认框 8 条细则**（**【裁定 Q19】**）：有子节点 → 文案须含「子节点」+「连带/一起删除」+ **具体数量 N**，**N 必须取 `enrich` 的 `descendantCount`**（不得数画布上可见子节点）；叶子节点 → **不得**出现「子节点」字样但**仍须** `danger:true`；取消 → 不得写盘、不得乐观移除。**Phase 3 两种节点各实测一次并截图，阻断级** | **【裁定 Q19】** §3.14 U-14 |
| **H-22** | `scoreChapter` **绝不能照 `matchJournals` 抄**（它不传 `sessionId`）；**Phase 3 抽查源码确认 `...(sessionId ? { sessionId } : {})` 存在**，缺失即阻断级 FAIL | **【裁定 Q22】** §2.7 / §12.1 |
| **H-23** | `SCORE_SYSTEM` **必须导出**，且内容满足 §2.7 #7 的 5 条约束（只输出 JSON / 6 维 key 与中文 label 对应 / 声明 `0..max` / 不要求模型输出 total / 不复述正文） | v0.11 §2.7-#6（联调采纳） |
| **H-25** | `computeScoreTotal` 返回 `{total, weights, focus}`；**`weights` 必须按 §2.4 维度序**（不是 `focus` 传入序）且恒 Σ===100；**`focus` 必须是生效后列表**（去重 + 过滤未知 + 按维度序重排），L2-W4 的断言值为 `['rhythm','dialogue']`；`focusList` 接受字符串或数组；维度缺失/分数非数字 → 抛 `score-parse-failed` | **【裁定 A-09】** §2.7 #5 |
| **H-26** | `handleScore` / `scoreChapter` 判定取消**必须**用 `err.code === 'aborted'`，**绝对禁止**任何 `message.includes(...)` 形式；**Phase 3 必须 `grep` 确认零命中，命中即阻断级 FAIL** | **【裁定 A-07】** §2.7 注 2 |
| **H-27** | `SCORE_SYSTEM` 必须 `export`；**L1 必须断言它非空且含全部 6 个维度 key** | **【裁定 A-08】** §2.7 #7 |
| **H-24** | ✅ **已闭环**：前端 Phase 2 已把两条断言转真（`verify-restore.mjs:151-174`），联调已复验 + 变异测试证明非空洞（MUT-A / MUT-B2 均触发门禁红）。见 §10.1.4 | **【裁定 Q1 残留 · 主理人 §四】** §10.1.4 |
| H-5 | `PATHS` **末尾追加** `pause` / `play`，既有 50 项逐字不动；20×20 viewBox、坐标 2…18；**不得**自带 `stroke-linecap`（由 `NW.icon()` 统一设置）；L3 必须截图验证 | **【裁定 Q7】** §5.6 |
| H-6 | `SPEAK_RESUME_WATCHDOG_MS = 1500` / `SPEAK_PAUSE_MAX_MS = 600000` **必须模块级导出**，不得写死在闭包 | **【裁定 Q15】** §5.5 |
| H-7 | 1500ms 看门狗判据：`resume()` 后 `synth.speaking === false && synth.pending === false` → 从 `pausedAt` 段兜底重念 | **【裁定 Q10】** §5.5 |
| H-8 | `moveOutline` 步骤 9 **必须**带 `\|\| row.id === id` | 联调补正 §3.6 |
| H-9 | `createOutline` 写失败**必须抛错**，不得静默返回 `undefined` | 联调补正 §3.8 |
| H-10 | T7..T11 **必须**复用 `restartTimerRef` + `setTimeout(30)` + `speakFromRef.current` 时序 | 联调补正 §5.4 |
| H-11 | remote 引擎暂停/继续**绝不能** `gen += 1` | §5.5 |
| H-12 | 所有新增写操作一律 `serialise('chapter', …)`；**不得**改 `serialise` 本身 | §1.2 |
| H-13 | `setVersionScore` **必须**用 `readOne` 原始行，**禁止**用 `getVersion` | §2.8 |
| H-14 | `addJournal` 超 200 条**必须抛错**，不得静默丢最旧 | **【裁定 Q11】** §4.2 |
| H-15 | `PLUGIN_VERSION` 与 `package.json` 的 `version` **本轮都不动且必须仍一致** | **【裁定 Q14】** §9.8 |
| H-16 | `engines.dsh` **本轮不加** | **【裁定 Q13 / Q-02】** §12 |
| H-17 | `score` **不暴露到 LAN** | **【裁定 Q3】** §2.6 |
| H-18 | `score` 客户端**必须**用 `AI_TIMEOUT_MS`，**禁止**用默认 `API_TIMEOUT_MS` | §2.6 |
| H-19 | 新增 IDB 建表块**必须**在 `onupgradeneeded` 的 try 内，只用 `contains` / `createObjectStore` / `createIndex` | §3.12 |
| H-20 | **零新增 npm 依赖**；`package.json` 一个字都不动 | **【裁定 Q-08 / Q-10】** |

---

## 11. 评审发现的偏差（联调独立核对）

> 联调**没有照抄草案**。下表每一行都是联调打开源码逐行核对后的结论。草案 v0.10 中与源码或与主理人裁定不符之处，已在本 v1 正文对应章节改正。
> 抽查范围：草案 §11 索引声称的 `lib/routes.js` 18 处、`lib/ai.js` 25 处、`client/src/10-db.js` 51 处、`client/src/30-io.js` 21 处、`client/src/62-read.js` 32 处、`89-folio.js` 9 处、`95-dialogs.js` 9 处、`50-shelf.js` / `90-app.js` / `45-dialogs-css.js` / `lib/lansync-server.js` / `scripts/*` 若干，**合计 170+ 处行号与内容核对**。

| # | 严重度 | 草案位置 | 草案说法 | 联调核实结论 | v1 处理 |
|---|---|---|---|---|---|
| **D-01** | **阻断** | §2.7 实现要求 1 | 「**必须复用既有 `chatOnce`**」；§10-Q4「实现方必须二选一」 | **与主理人 Q4 裁定直接冲突**。裁定为「必须 `streamText` + `withSystem` + 传 sessionId，不得用 `chatOnce`」。联调另核实 `chatOnce`（`ai.js:1375-1391`）确实不带 `sessionId` | §2.7 改为写死；§2.6 会话 id 行标为硬约束 |
| **D-02** | **阻断** | §1.3 落点总表 | 「`scripts/verify-restore.mjs` 断言 **9 → 10**」 | **与主理人 Q1 裁定冲突**。裁定明确「不接受把 9 改成 10」 | §1.3 / §9.9 改为「集合包含断言」；§10.1 记录实际落地 |
| **D-03** | **严重（数据丢失）** | §3.6 步骤 9 | `ordered.forEach((row, i) => { if (Number(row.order) !== i) ops.push(put(...)) })` | **缺 `\|\| row.id === id`**。既有 `moveChapterUnlocked`（`10-db.js:1069`）的判据是 `if (Number(row.order) !== i \|\| row.id === id)`。缺失后果：被拖节点若旧 `order` 恰等于新下标，该行不进 `ops` → **`parentId` 变更被静默丢弃**（节点「跳回去」且用户看不出来） | §3.6 步骤 9 补上并加注释说明后果；H-8 |
| **D-04** | 一般 | §3.6 步骤 12 | `throw new Error('移动大纲失败：IndexedDB 写入未完成' + detail)` | 算法 1..13 步**从未定义 `detail`**，会拼出字符串 `"undefined"` | §3.6 步骤 12 删除该变量 |
| **D-05** | 一般 | §9.4 / §11 | `verify-no-notes.mjs` 的字面量断言在「该脚本**第 68 行**」 | 实际在**第 60 行**（主理人 E-1 核实的也是第 60 行）。内容逐字为 `ok(countOf(db, "for (const key of ['lore', 'revisions'])") === 1, ...)` | §10.2 改为第 60 行 |
| **D-06** | **严重（不可验证）** | §2.4 | 「`W[k] = round(W'[k] × 100 / ΣW')`，6 项取整后用『最大余数法』修正」 | **不是可执行表达式**：最大余数法的并列裁决规则、舍入方向、`R` 的取值范围全部未定义。主理人 Q2 要求「写死成可执行的算术表达式（权重表 + 舍入规则）」 | §2.4.1 补齐完整算法 + 6 条 L2 断言 + 手算推导 |
| **D-07** | **严重（样例自相矛盾）** | §2.3 响应样例 | `focus:["rhythm","dialogue"]` 却回传**基础权重** `20/20/20/15/15/10`，`total:74` | **与草案自己的 §2.4 公式矛盾**。按公式 `focus` 非空时 rhythm/dialogue 权重应 ×2 → 生效权重 `16/15/15/23/23/8`，`total` 应为 `73` | §2.3 样例改正为 `weight 16/15/15/23/23/8`、`total 73` |
| **D-08** | **严重** | §5.5 / §3.8 / §5.6 | 「登记为 §10-Q10 **待主理人裁定**」/「登记为 §10-Q6 **待确认**」/「登记为 §10-Q7」+「临时替代方案：文字按钮」 | 三项均已裁定：Q10 采纳看门狗、Q6 空正文+「正文待写」、Q7 追加图标（文字按钮方案作废） | 全部并入正文并标为【裁定】 |
| **D-09** | **严重** | §3.8「生成章节」 | 只写「不把 `summary` 写进章节正文」 | **缺主理人 Q6 补的硬要求**：UI 上该章必须显式标注「正文待写」，不得让用户以为已经有内容 | §3.8 + §8.2 + H-3 补上；另补「不得调 `saveVersion`」 |
| **D-10** | 一般 | §3.8 `deleteOutline` | 确认文案只写「会连同 N 个子节点一起删除」 | **缺主理人 Q5 补的**：「删除后无法恢复」+ `NW.ui.confirm({danger:true})` | §3.8 + §8.2 + H-4 补上 |
| **D-11** | **严重** | §5.5 | `1500ms` / `600000` / `10 * 60 * 1000` 均为字面量 | **缺主理人 Q15 的要求**：`SPEAK_RESUME_WATCHDOG_MS` / `SPEAK_PAUSE_MAX_MS` 必须导出且可测 | §5.5 改为常量名 + 导出声明；H-6；§8.4 补映射行 |
| **D-12** | 一般 | §10-Q14 | 只写「不 bump」 | **缺主理人 Q14 补的**：`index.js:21-23` 明确写了 `version` 与 `package.json` 是「by hand 保持一致」，本轮两者都不动、必须仍然一致 | §9.8 第 9 条 + H-15 补上 |
| **D-13** | 一般 | §2.8 读兼容表 | `hydrateVersion` = 「`Object.assign({}, record, {content})`」 | 描述不精确。实际（`10-db.js:648-657`）**还重算 `out.words`**，并在 `flag.locked` 时**追加 `out.locked = true`**。`listVersions({meta:true})`（`:1353-1358`）同样会重算 `words`。`score` 自动带出的结论不变 | §2.8 表格改为精确描述 |
| **D-14** | **严重（未定义行为）** | §3.8 `createOutline` | 只规定 `novelId` 空 / 不变量违反 → `undefined`；**未规定 `writeBatch` 失败时的行为** | 既有 `createLore`（`:2066`）抛 `'保存设定失败'`、`createChapter`（`:904`）抛 `'创建章节失败'`。若 `createOutline` 静默返回 `undefined`，UI 会以为创建成功 | §3.8 补「必须抛 `new Error('创建大纲失败')`」；§7 补错误态行；H-9 |
| **D-15** | 一般 | §5.3 | 称取段算法「与既有 `restartAt` **逐字同算法**」，代码写 `flowRef.current && flowRef.current.querySelector(...)` | 语义等价但**不是逐字相同**。`restartAt`（`62-read.js:2681-2694`）实际是 `const flow = flowRef.current; const cur = flow ? flow.querySelector(...) : null;` | §5.3 按源码实际写法钉死 |
| **D-16** | **严重（时序）** | §5.4 T7..T11 | `stopSpeak()` → `speakFrom(...)` 直接连调 | 既有 `restartAt`（`:2687-2692`）是 `stopSpeak()` 后 **`setTimeout(30)` + `speakFromRef.current(...)`**（注释 R239：取最新一帧的 `speakFrom`）。直接连调会用到上一帧的旧 `speakFrom` 闭包，且与 `stopSpeak` 的 `gen += 1` / `synth.cancel()` 抢帧 | §5.4 补「必须照 `restartAt` 时序 + 复用 `restartTimerRef`」；H-10 |
| **D-17** | 一般 | §5.6 图标 | 「20×20 viewBox、2…18 边界、round caps，遵循既有几何契约」 | round caps / joins **不是每个 path 自带**，而是 `NW.icon()` 在 SVG 根上统一设置的（`strokeLinecap: 'round'` / `strokeLinejoin: 'round'`，`42-icons.js:283-284`）；线宽由 `strokeFor(size)`（`:237-242`）给出 | §5.6 补「新增项只提供 `d` 字符串数组，不得自带 `stroke-linecap` / 写死线宽」；H-5 |
| **D-18** | 已闭环 | §10 Q16..Q21 | v0.10 时为六个主理人**未裁定**的新问题 | **主理人已于 2026-12-09 全部裁定**（`LEAD-RULINGS.md` §三），六条**全部采纳**联调在 v0.10 评审中给出的推导结论：Q16 显式拒绝（返回 `false` + 回弹 + toast「不能把节点拖进它自己的分支里」）、Q17 不补 `chapters` 旧组重排（登记遗留）、Q18 不加第三条 `serialise` 链（登记遗留）、Q19 只做「连同全部子孙一起删」+ UI 必须写明连带删除（升版时子节点 `collapsed` 必须保持原值）、Q20 中心主题节点不落盘、Q21 `checkOutlines` 只报告不修复（7 个诊断码全部只读） | §12.2 由「需主理人裁定」改为「**已裁定 · 按建议执行**」；Q19 的 UI 硬要求并入 §3.14 U-14 八条细则 |
| **D-19** | 建议 | §3.2 `createOutline` | 「`novelId` 空 → `undefined`（不抛，与既有 `createLore` 一致）」 | `createLore` 确实返回 `undefined` ✓（联调已核实 `10-db.js:2061-2062`）。但与 §3.6 的 `createChapter`（抛 `'缺少小说 ID'`）风格不一致——**保留草案写法**（与 `createLore` 同族），仅记录 | 记录，不改 |
| **D-20** | 建议 | §3.1 建表位置 | 「`lore` 块之后（`10-db.js:249-254` 之后）」 | `lore` 的 `contains()` 在 `:251`，块体 `:251-254`，其后 `catch` 在 `:255` → 「之后」表述正确，但行号应写 `:251-254` | §3.1 / §3.12 改为精确行号 |
| **D-21** | **严重（状态失真）** | v0.11 §10 状态总览 | 把 **Q2 / Q3 / Q5..Q15 全部标为「待裁定」** | **与主理人 v0.11 定版消息直接冲突**。主理人明确：「Q2/Q3/Q5..Q15 已全部裁定，均为采纳后端建议，无一处例外」。草案此表会让前端/后端以为这些项还能改判，从而在实现时自行发挥 | §10 全部改为「**已裁定 · 按建议执行**」，**全文不留「待裁定」字样**（联调已 `grep` 复验） |
| **D-22** | **严重（引用已废止前提）** | v0.11 §3.14 U-14 细则开头 | 「本轮建议**不进回收站**，见 §10-Q5，**该条尚待主理人裁定**」 | **Q5 早已裁定**（大纲删除不进回收站，采纳后端建议）。草案把已裁定项写成「尚待裁定」，与同文 §10 的状态总览自相矛盾 | §3.14 U-14 细则改为引用 **【裁定 Q5】**（不进回收站），删去「尚待主理人裁定」 |
| **D-23** | 一般（行号差 1） | v0.11 §11 附录 · `verify-restore.mjs` | 「`LEGACY_STORES` 54-64」 | 联调实测（加 TODO 注释**之前**的版本）：`LEGACY_STORES` **声明**在 **54-57**，集合包含**断言块**在 **58-65**。草案把声明与断言块并成一个区间且上界少 1 行 | §13 附录按实测拆成两段写；**加 TODO 注释后行号已整体后移**，最终行号见 §13 |
| **D-24** | 一般 | v0.11 §11 附录 · `verify-restore.mjs` | 「`PLANNED` 67-75」「旧快照断言 119-122」「`outlines: []` fixture 135」 | 联调实测（加注释前）：`const STORES` 在 **67**、`PLANNED` **声明**在 **75**（草案区间基本准确）；「旧快照缺大纲」注释 119-121、`check(...)` 在 **122** ✓；`outlines: []` 在 **135** ✓ | 确认无误，仅需按加注释后的实际行号更新 |

**已核实无误的草案说法（抽查通过，v1 逐字沿用）**：
- `chatOnce` 不带 `sessionId`（`ai.js:1375-1391`，request 在 `:1383-1389`）✓
- `revise` 传 `sessionId`（`ai.js:752-755`）+ `maxTokens: MAX_TOKENS * 4`（`:750`）+ 注释原文 ✓
- `routes.js` 五处 `sessionId: str(payload.sessionId) \|\| WEB_AI_SESSION`（`:402/429/471/538/605`）+ `WEB_AI_SESSION = 'nw-web'`（`:47`）✓
- `errorEnvelope` code 正则 `/^[a-z][a-z0-9-]*$/`（`:191-198`）、`sendJson` 恒 `writeHead(200)`（`:185-189`）✓
- `dispatch` 无 `case 'score'`；`case 'models'/'proofread'/'revise'` 在 `:3291/:3293/:3295` ✓
- `cleanLore` 只返回 4 个键（`10-db.js:2030-2042`）✓
- `updateLore` 的 `Object.assign({}, current, merged, { updatedAt: now() })`（`:2077`）✓
- `saveVersion`（`:1272-1337`）/ `listVersions`（`:1344-1363`）/ `getVersion`（`:1456-1461`）/ `hydrateVersion`（`:648-657`）/ `deleteVersion`（`:1391-1414`）✓
- `serialise` 只有两条链（`:139-147`）✓
- `collectDescendants`（`:1079-1104`）store 无关 + 自带 `seen` + 不含 rootId ✓
- `orderChapters` 的 `walk` 本来就是递归的（`:827-833`）+ `seen` 防环（`:828`）+ leftovers（`:835-839`）✓
- `applyBooks` 只 `put` `novels`/`trash`，只 `delete` `novels`/`chapters`/`marks`/`versions`，**从不 `put` versions**，不碰 `lore`/`outlines` ✓
- `dump()` 8 个 key、`readAllStrict`、B1 语义（`:2131-2164`）✓
- `verify-data-audit.mjs:63` 本地 `DB_STORES`（9 项，不读 `NW.db.STORES`）+ `:274` `keys.every(key => key in snap)`（8 key）✓（**裁定 E-2**）
- `verify-no-notes.mjs:60` 字面量断言 ✓（行号见 D-05）
- `42-icons.js` `PATHS` 恰好 50 项、**无 pause / play** ✓
- `lansync-server.js:310` 白名单只有 `ai/proofread` 与 `ai/revise` ✓
- `62-read.js`：`speakRef`（`:2346`）、`stopSpeak`（`:2425`）、`pending = []`（`:2502`）、`el.onended`（`:2554`）、`restartAt`（`:2681-2694`）、`restartTimerRef`（`:2349`）、`speakbar` CSS（`:254`）、`bar-btn` CSS（`:255-268`，`data-narrow` 在 `:266`）✓
- `30-io.js`：`API_TIMEOUT_MS = 60*1000`（`:12`）、`AI_TIMEOUT_MS = 10*60*1000`（`:13`）、`parseReply`（`:34`）、`abortedError`（`:47`）、`api`（`:65`）、`withModelFallback`（`:719`，`aborted` 不重试 `:740`）、`libraryMirror`（`:771`，`lore` 在 `:786`）✓
- `89-folio.js` / `95-dialogs.js` / `50-shelf.js` / `90-app.js` / `45-dialogs-css.js` 全部行号 ✓

---

## 12. 遗留项与已裁定项（**本节不含任何「待裁定」项**）

### 12.1 主理人已裁定的遗留项（本轮不做，交用户决定）

| # | 项 | 裁定 | 归属 |
|---|---|---|---|
| Q1-残留 | `verify-restore.mjs` 缺「`STORES` 含 `outlines`」独立断言 | ✅ **已闭环**。Phase 1 联调按主理人 §四 裁定留 TODO 注释；**前端 Phase 2 已把两条断言转真**（`verify-restore.mjs:151-174`）；**联调已提前复验 + 变异测试证明非空洞**（MUT-A / MUT-B2 均能触发门禁红）。见 **§10.1.4** | 已闭环 |
| Q3 | `score` 不暴露到 LAN | **已裁定 · 按建议执行**：本轮不暴露 | — |
| **Q22** | `lib/ai.js:1531-1571` `matchJournals` 的 `streamText` 调用（`:1562-1568`）不传 `sessionId`，OpenCode 系 provider 上同样会 400 MissingSessionID | **已裁定（主理人 v0.11 定版消息）**：登记为**既有功能的既有缺陷**，本轮**不修**（「不要动其他功能」）。**本轮实现红线：`scoreChapter` 绝不能照它抄**（§2.7 #1 已写死「必须照 `revise`」）。联调 Phase 3 抽查 `scoreChapter` 源码，确认 `...(sessionId ? { sessionId } : {})` 存在 —— 缺失即阻断级 FAIL | 遗留 → 用户决定 |
| Q8 | 大纲不进文件夹快照与 LAN 同步 | **已裁定 · 按建议执行**：本轮不进。**代价：换机器 / 文件夹迁移时大纲带不过去。必须写进最终报告并现在告知用户** | 遗留 → 用户书面确认 |
| Q9 | `outlineSort` / `orderOutlines` 复制既有实现 | **已裁定 · 按建议执行**：技术债，本轮不还 | 遗留 |
| Q13 | `engines.dsh` 缺失 | **已裁定 · 按建议执行**：本轮不补（维持基线 Q-02） | 遗留 → 用户决定 |
| Q14 | `PLUGIN_VERSION` 不 bump | **已裁定 · 按建议执行**：不 bump；`index.js` 与 `package.json` 必须仍一致 | — |
| Q17 | `chapters` 跨父移动时旧父组不重排 `order` | **已裁定（主理人 §三）**：本轮不补（既有功能），登记遗留 | 遗留 |
| Q18 | 不给 `serialise` 加第三条 `outlineChain` | **已裁定（主理人 §三）**：本轮不加，一律用 `serialise('chapter', …)`，登记遗留 | 遗留 |
| Q21 | `checkOutlines` 只报告不修复 | **已裁定（主理人 §三）**：只报告；**7 个诊断码全部保留为只读** | — |

### 12.2 **已裁定 · 按建议执行**（草案 v0.10 §10 的 Q16..Q21，主理人 2026-12-09 全部裁定，**无一处例外**）

> 主理人已于 2026-12-09（`LEAD-RULINGS.md` §三）裁定 Q16..Q21，**六条全部采纳**联调在 v0.10 评审中给出的推导结论。
> 本表**不含任何「待裁定」项**；执行者不得改判。

| # | 问题 | 裁定（**已裁定 · 按建议执行**） | v1 落点 |
|---|---|---|---|
| **Q16** | 不变量违反时「显式拒绝」还是「静默降级为 `parentId = null`」？ | **显式拒绝**。`moveOutline` 返回 `false` + 前端**回弹** + toast「**不能把节点拖进它自己的分支里**」。**禁止静默降级** —— 静默降级会让用户以为拖成功了 | §3.4、§3.14 U-5、§10.3 H-8 |
| **Q17** | 是否也给 `chapters` 补「跨父移动时旧父组也重排 `order`」？ | **不补**，登记遗留（「不要动其他功能」） | §12.1 |
| **Q18** | 是否给 `serialise` 加第三条 `outlineChain`？ | **本轮不加**（加链要改既有 `serialise`，`10-db.js:139-147`），一律用 `serialise('chapter', …)`；登记遗留。若 Phase 3 实测拖拽卡顿，回主理人 | §1.2、§10.3 H-12 |
| **Q19** | 「删除节点但保留子节点（提升到祖父）」是否要支持？ | **不支持**。本轮只有「**连同全部子孙一起删**」一种语义。**UI 必须在确认框里写明会连带删除所有子节点**（`NW.ui.confirm({danger:true})`）。**将来要加必须升版，且提升时子节点 `collapsed` 必须保持原值** | **§3.14 U-14 八条细则**（含两条 Phase 3 必测截图项） |
| **Q20** | 中心主题节点（书名）不落盘 | **采纳**：不落盘。`novels.title` 是唯一真相来源，书名被改时中心节点自动跟着变 | §3.3、§3.14 U-1 |
| **Q21** | `checkOutlines` 只报告不修复 | **采纳**：只报告不修复，**7 个诊断码全部保留为只读**。自动修复是写操作，会在用户不知情时改数据 | §3.8、§6.3b |

### 12.2b **已裁定 · 按建议执行**（Q2 / Q3 / Q5..Q15，主理人 2026-12-09 全部裁定）

> 主理人 v0.11 定版消息明确：**「Q2/Q3/Q5..Q15 已全部裁定，均为采纳后端建议，无一处例外。」**
> 草案 v0.11 §10 状态总览仍把这些项标为「待裁定」——**与裁定冲突，已由联调在 v1 改正**（见 §11 D-21）。

| # | 项 | 裁定 |
|---|---|---|
| Q2 | `total` 由宿主算，不采用 `modelTotal` | **已裁定 · 按建议执行**（§2.4.1 / H-2） |
| Q3 | `score` 不暴露到 LAN | **已裁定 · 按建议执行**（H-17） |
| Q5 | 大纲节点删除不进回收站 | **已裁定 · 按建议执行**（H-4 / §3.14 U-14 细则开头） |
| Q6 | 「生成章节」= 空正文 + 标题，UI 显式标注「正文待写」 | **已裁定 · 按建议执行**（H-3） |
| Q7 | `PATHS` 追加 `pause` / `play`，既有 50 项逐字不动 | **已裁定 · 按建议执行**（H-5；**文字按钮临时方案作废**） |
| Q8 | 大纲不进文件夹快照与 LAN 同步 | **已裁定 · 按建议执行**（§12.1） |
| Q9 | `outlineSort` / `orderOutlines` 复制既有实现 | **已裁定 · 按建议执行**（§12.1） |
| Q10 | 1500ms 看门狗判据 | **已裁定 · 按建议执行**（H-7） |
| Q11 | `addJournal` 超 200 条抛错，不静默丢最旧 | **已裁定 · 按建议执行**（H-14） |
| Q12 | `versions.score` 锁屏态不隐藏 | **已裁定 · 按建议执行**（`LEAD-RULINGS.md:112`） |
| Q13 | `engines.dsh` 本轮不加 | **已裁定 · 按建议执行**（H-16） |
| Q14 | `PLUGIN_VERSION` 不 bump | **已裁定 · 按建议执行**（H-15） |
| Q15 | 两个朗读常量必须导出且可测 | **已裁定 · 按建议执行**（H-6） |

### 12.3 本轮不做、需用户决定的功能缺口（必须写进最终报告）

1. **换机器 / 文件夹迁移时大纲带不过去**（Q8）。当前行为安全（不丢本地大纲），但是功能缺口。
2. **`matchJournals` 在 OpenCode 系 provider 上缺 `sessionId`**（**Q22**）。既有缺陷，本轮不修；**但它是本轮实现红线 —— `scoreChapter` 绝不能照它抄**。
3. **`engines.dsh` 未声明**（Q13 / Q-02）。当前 link 模式可用，但未来走 `dsh plugin add` 可能被拒。

---

## 13. 附录：源码事实索引（**联调已独立核对**）

> 本附录与草案 §11 的差别：草案的行号是作者自查，本表的行号是**联调逐条 `sed`/`grep` 打开源码核对过的**。核对方法与结论见 §11。

### 13.0 **Phase 2 落码后的行号漂移说明（联调实测，2026-12-09）**

> 本附录 §13 其余各表的行号是**联调在 Phase 1 冻结时刻核对的**（那时 `10-db.js` / `lib/ai.js` / `lib/routes.js` 还是改动前的版本）。
> **Phase 2 开工后这三个文件已被前端/后端修改**，行号必然漂移。下表是联调在 Phase 2 落码后**重新实测**的关键落点，供 Phase 3 直接引用。

| 落点 | Phase 1 冻结时刻行号 | **Phase 2 落码后实测行号** | 核对结论 |
|---|---|---|---|
| `10-db.js` · `DB_VERSION` | 24（`= 5`） | **25（`= 6`）** | ✅ 已按 §3.12 升版 |
| `10-db.js` · `STORES` | 25（9 项） | **26（10 项，含 `'outlines'`）** | ✅ 只追加一项，既有 9 项顺序逐字未动 |
| `10-db.js` · `restoreTrash` 既有 `['lore','revisions']` | 1527 | **1574**（内容逐字未变，全仓出现 **1** 次） | ✅ **E-1 遵守** |
| `10-db.js` · `restoreTrash` **新增**独立循环 `['outlines']` | — | **1585** | ✅ 按裁定新增独立循环，未改既有数组字面量 |
| `10-db.js` · `dump()` | 2131-2164（8 key） | **2904 起**（9 key，含 `outlines`，用 `readAllStrict`） | ✅ 符合 B1 |
| `lib/ai.js` · `SCORE_DIMENSIONS` | — | **1593** | ✅ 导出 |
| `lib/ai.js` · `SCORE_MAX_CHARS` / `SCORE_HARD_MAX_CHARS` / `SCORE_MAX_TOKENS` | — | **1603 / 1605 / 1612** | ✅ 导出，值 `20000 / 120000 / 8000` 与 §2.7 #7 一致 |
| `lib/ai.js` · `SCORE_SYSTEM` | — | **1619** | ✅ 导出（**H-23**） |
| `lib/ai.js` · `computeScoreTotal` | — | **1660** | ✅ 纯函数导出，供 L1/L2 断言 |
| `lib/ai.js` · `parseScoreJson` | — | **1738** | ✅ |
| `lib/ai.js` · `scoreChapter` | — | **1823** | ✅ |
| `lib/routes.js` · `handleScore` | — | **488**（`sessionId` 在 **504**） | ✅ |
| `lib/routes.js` · `case 'score'` | 无（Phase 1 时刻） | **3363** | ✅ 新增，既有 case 未动 |
| `lib/routes.js` · `sessionId: str(payload.sessionId) \|\| WEB_AI_SESSION` | 5 处（402/429/471/538/605） | **6 处（402/429/504/535/602/669）** | ✅ `handleScore` 已传（504）；**注意其余行号因 Phase 2 插入而漂移，Phase 3 须重新核对** |

**【H-22 提前抽查 · informational，Phase 3 正式复验】** 联调已抽查 `lib/ai.js:1823` 起的 `scoreChapter`：`withSystem(SCORE_SYSTEM, …)` ✓、`streamText(llm, {…})` ✓、`maxTokens: SCORE_MAX_TOKENS` ✓、**`...(sessionId ? { sessionId } : {})` 存在** ✓、取消前置检查带 `code:'aborted'` ✓。**未照 `matchJournals` 抄，Q22 红线遵守。**

> ⚠️ **给 Phase 3 的提醒**：`62-read.js` / `89-folio.js` / `90-app.js` / `95-dialogs.js` / `42-icons.js` 的行号同样会因 Phase 2 落码而漂移。**Phase 3 引用本附录行号前必须重新 `grep` 核对，不得直接照抄本表。**

### `lib/routes.js`（152965 bytes）

| 标识符 | 行号 | 核对 |
|---|---|---|
| `ROUTE_PREFIX = '/novel-writer/api'` | 30 | ✓ |
| `MAX_BODY_BYTES = 64 * 1024 * 1024` | 32 | ✓ |
| `PLUGIN_VERSION = '1.10.0'` | 40 | ✓ |
| `WEB_AI_SESSION = 'nw-web'` | 47 | ✓ |
| `sendJson()`（恒 `writeHead(200, …)`） | 185-189 | ✓ |
| `errorEnvelope()`（code 正则 `/^[a-z][a-z0-9-]*$/`） | 191-198 | ✓ |
| `methodFromPath()` | 166 | ✓ |
| `handleProofread()`（传 sessionId） | 388（sessionId 402） | ✓ |
| `handleRevise()`（`code:'empty-model'` 在 438；传 sessionId 429） | 418-445 | ✓ |
| `handleReviseSelection()`（sessionId 471） | 456-477 | ✓ |
| `handleReviseSelectionStream()`（sessionId 538） | 491（注释 487-489） | ✓ |
| `handleReviseStream()`（sessionId 605） | 563（618） | ✓ |
| `handleTts()` | 1171-1190 | ✓ |
| `dispatch()`（`case 'models'` 3291 / `'proofread'` 3293 / `'revise'` 3295；**无 `case 'score'`**） | 3287-3446 | ✓ |
| `createHandler()`（`res.on('close')` abort 3500-3505） | 3448-3515 | ✓ |
| `registerRoutes()` | 3521-3579 | ✓ |

### `lib/ai.js`（67504 bytes，1571 行）

| 标识符 | 行号 | 核对 |
|---|---|---|
| `BLOCK_CHARS = 4000` / `REVISE_WHOLE_CHAPTER_CHARS = 16000` / `MAX_TOKENS = 2000` | 12 / 20 / 22 | ✓ |
| `llmService(ctx)` | 71-73 | ✓ |
| `resolveTarget(ctx, provider, model)` | 158-168 | ✓ |
| `chunkByParagraphs(text, limit)` | 174-213 | ✓ |
| `stripFences(raw)` | 230-236 | ✓ |
| `withSystem(system, prompt)` | 350-354 | ✓ |
| `streamText(llm, request)`（`aborted` 抛出处 404） | 385-408 | ✓ |
| `REVISE_SYSTEM` / `REVISE_FOCUS` / `ADVICE_KINDS` | 490-523 / 534-547 / 550-562 | ✓ |
| `parseAdviceJson(raw)`（`console.warn` 前 200 字符在 584） | 566-595 | ✓ |
| `revise()`（`maxTokens: MAX_TOKENS * 4` 在 750；`sessionId` 展开在 755；`emptyReplies` 758；返回 790） | 688-791 | ✓ |
| `toWireMessage(message)` | 1359-1369 | ✓ |
| **`chatOnce(...)`（request 在 1383-1389，**无 `sessionId`**）** | **1375-1391** | ✓ |
| `foldSystemIntoMessages(wire, system)` | 1397-1411 | ✓ |
| `parseMatchJson(raw, allowed)`（`fit` 夹取 0..100 在 1509；未知 `quality` → `''` 在 1516） | 1488-1521 | ✓ |
| **`matchJournals(...)`（`streamText` + `withSystem` + `maxTokens:1200`；**不传 `sessionId`**）** | **1531-1571** | ✓ |

### `client/src/10-db.js`（101352 bytes，2485 行）

| 标识符 | 行号 | 核对 |
|---|---|---|
| `DB_NAME` / **`DB_VERSION = 5`（24）** / **`STORES`（25，9 项）** / `VERSION_LIMIT` / `SETTINGS_KEY` / `ENC_PREFIX` | 19-28 | ✓ |
| **`serialise(chainKey, task)`（只有 `settings` 与 `chapterCreateChain` 两条链）** | **139-147** | ✓ |
| `uid(prefix)` / `now()` | 151 / 162 | ✓ |
| `openDb()` + `onupgradeneeded`（9 个 `contains()` 守卫 215-254；`lore` 块 251-254；`catch` abort 255-261；`onversionchange` 266；`onblocked` 282） | 197-290 | ✓ |
| `readOneStrict` / `readOne` / `readAllStrict` / `readAll` / `readIndex` | 293-343 | ✓ |
| `writeBatch(ops, retried)` | 349-403 | ✓ |
| **`hydrateVersion(record)`（`Object.assign({}, record, {content})` + 重算 `words` + `locked` 655）** | **648-657** | ✓ |
| `stripContent(record)` | 660-666 | ✓ |
| `deleteNovel(id)`（`payload.lore` 767-776；`payload.revisions` 777-786） | 722-797 | ✓ |
| `chapterSort` / **`orderChapters`（`walk` 递归 827-833；`seen` 防环 828；leftovers 835-839）** | 801-841 | ✓ |
| `listChapters(novelId)` | 843-856 | ✓ |
| `createChapter(novelId, input)`（`maxOrder + 1`；`'未命名章节'` 896；`content: ''` 897；写失败抛错 904） | 876-909 | ✓ |
| `moveChapter` / `moveChapterUnlocked`（拒绝自父 1039；`collectDescendants` 1044；**重排判据 `Number(row.order) !== i \|\| row.id === id` 1069**） | 1025-1076 | ✓ |
| **`collectDescendants(rows, rootId)`（store 无关、`seen` 防环、不含 rootId）** | **1079-1104** | ✓ |
| `deleteChapter(id)`（**不带 outlines / lore**） | 1106-1183 | ✓ |
| `saveChapterContentUnlocked`（密文守卫 1192-1218） | 1192 | ✓ |
| `saveVersion(...)`（`version` 是字面量**不带 `score`**；`final` 且空正文直接 `return undefined` 1277；50 条裁剪 1322-1334） | 1272-1337 | ✓ |
| `listVersions(chapterId, options)`（`meta` 分支 1353-1358，重算 `words`） | 1344-1363 | ✓ |
| `setFinalVersion` / `deleteVersion` / `listChaptersForOutput` / `getVersion` | 1366-1388 / 1391-1414 / 1422-1454 / 1456-1461 | ✓ |
| `listTrash` / **`restoreTrash`（`for (const key of ['lore', 'revisions'])` 在 1527）** / `emptyTrash` | 1465-1552 | ✓ |
| `LORE_KINDS` | 2028 | ✓ |
| **`cleanLore(input)`（只返回 4 个键）** | **2030-2042** | ✓ |
| `listLore` / `createLore`（写失败抛错 2066） | 2044-2058 / 2060-2069 | ✓ |
| **`updateLore(id, patch)`（`Object.assign({}, current, merged, {updatedAt})` 在 2077）** | **2071-2082** | ✓ |
| `dump()`（8 个 key；`readAllStrict`；B1 语义） | 2131-2164 | ✓ |
| `planRestore(snapshot, stores, settingsKey)` | 2185-2217 | ✓ |
| `replaceAll(snapshot)` | 2228-2252 | ✓ |
| `applyBooks(books)`（只 `put` novels/trash，只 `delete` novels/chapters/marks/versions，**从不 `put` versions**，不碰 `lore`/`outlines`） | 2271-2420 | ✓ |

### `client/src/30-io.js`（64635 bytes，1686 行）

| 标识符 | 行号 | 核对 |
|---|---|---|
| `API_PREFIX` / `API_TIMEOUT_MS = 60*1000` / **`AI_TIMEOUT_MS = 10*60*1000`** | 10 / 12 / 13 | ✓ |
| `apiUrl` / `parseReply`（`err.code`）/ `abortedError` / `api` / `ping` | 18 / 34-44 / 47-51 / 65 / 148 | ✓ |
| `exportBackupJson` / `importBackupJson` / `saveBackup` | 518-566 | ✓ |
| `askModelForRetry` / `reviseSafe` / `reviseSelectionSafe` | 586 / 594 / 628 | ✓ |
| `withModelFallback(...)`（`aborted` 不重试 740） | 719-745 | ✓ |
| `libraryMirror(payload)`（`lore` 在 786；无 `outlines`） | 771-790 | ✓ |
| `NW.ai = { … }` | 1672-1685 | ✓ |

### `client/src/62-read.js`（252524 bytes，5056 行）

| 标识符 | 行号 | 核对 |
|---|---|---|
| `.nw-read-speakbar` CSS | 254 | ✓ |
| `.nw-read-bar-btn` CSS（`[data-on]` / `[data-narrow]` 266 / `:disabled` 267-268） | 255-268 | ✓ |
| `speakEngine` / `speakError` state | 2309 / 2327 | ✓ |
| `speakRef = React.useRef({ gen: 0, list: [] })` | 2346 | ✓ |
| **`restartTimerRef`** | **2349** | ✓ |
| unmount 清理（`synth.cancel()` + `gen += 1` + `clearTimeout(restartTimerRef)` 2360-2362） | 2352-2362 | ✓ |
| `markSpeaking` / `dropAudio` / **`stopSpeak`（`gen += 1` + `clearTimeout(restartTimerRef)` 2431-2434）** | 2403 / 2412 / 2425-2445 | ✓ |
| `audioBlob` / `speechParagraphs` | 2448 / 2463 | ✓ |
| `speakRemote(startIndex)`（**`const pending = []` 2502**；`fail` 2526；书末 2534；`scrollToPage` 2540；`el.onended` 2554） | 2477-2569 | ✓ |
| `speakFrom(startIndex)`（system `say` 2610；书末 2612；`scrollToPage` 2618；`u.onerror` 2639） | 2573-2650 | ✓ |
| `speakFromRef` / `startSpeakHere` | 2655 / 2658 | ✓ |
| **`restartAt()`（`setTimeout(30)` + `speakFromRef.current` 2687-2692）** | **2681-2694** | ✓ |
| `changeRate` / `changeEngine` | 2696 / 2704 | ✓ |
| `.nw-read-speakbar` JSX（喇叭 4794-4806；小三角 4807） | 4791-4819 | ✓ |
| `speakError` 展示 | 4897 | ✓ |

### 其它

| 标识符 | 文件 | 行号 | 核对 |
|---|---|---|---|
| `NW.FolioTab` / `FolioDrawer` / `FolioPreview` / `ProofDesk` | `89-folio.js` | 99 / 150 / 436 / 533 | ✓ |
| `FolioDrawer` Esc 捕获阶段监听 | `89-folio.js` | 183 起 | ✓ |
| `FolioDrawer.item()` | `89-folio.js` | 222 | ✓ |
| `.nw-folio-acts` CSS | `89-folio.js` | 1137 | ✓ |
| `NW.dialogs.Lore`（`reload` 5555；`save()` 的 `updateLore` 5607；`catch` 5614；`KIND_LABELS` 5639；`NW.ui.field` 5692；`NW.ui.seg` 5694；`NW.ui.textarea` 5708） | `95-dialogs.js` | 5545-5737 | ✓ |
| `.nw-lore` 栅格 `280px 1fr` / 容器查询窄屏 | `45-dialogs-css.js` | 649 / 672-674 | ✓ |
| 书架菜单「设定集」+ `P.onLore` | `50-shelf.js` | 1819-1830 | ✓ |
| `openDialog` / `onLore` | `90-app.js` | 5487 / 5760 | ✓ |
| 文件夹快照 payload（`marks` / `lore` / `revisions`，无 `outlines`） | `90-app.js` | 2426 起 | ✓ |
| **`PATHS` 恰好 50 个图标（无 pause / play）；`strokeLinecap`/`strokeLinejoin` 在 `NW.icon()` 里统一设置（283-284）；`strokeFor(size)` 237-242；未知名画 nothing（247）** | `42-icons.js` | 28- / 283-284 | ✓ |
| **`scripts/verify-restore.mjs` Phase 2 落码后实测**：`LEGACY_STORES` 声明 126-129；集合包含断言块 130-137；`const STORES` 139；**注释块 142-150**（已改为「TODO 已转成真断言」）；**断言① 151-154**；**断言② 155-174**（含 fake IndexedDB 44-105）；`PLANNED` 并集 183；「旧快照缺大纲 → 保留」`check(...)` 实测行号见文件 | `scripts/verify-restore.mjs` | 见左 | ✓ 联调复验，**17/0 退出码 0 + 变异测试 MUT-A / MUT-B2 均触发门禁红** |
| **`scripts/verify-no-notes.mjs` 字面量断言** | `scripts/verify-no-notes.mjs` | **60**（草案误写 68） | ✓ **26 passed / 0 failed，退出码 0** |
| `scripts/verify-data-audit.mjs` 本地 `DB_STORES`（9 项）/ `keys.every(key => key in snap)`（8 key） | `scripts/verify-data-audit.mjs` | 63 / 272-274 | ✓ **Phase 2 后仍退出码 0**（E-2：本轮不改该脚本） |
| `scripts/build-client.mjs` 把 `verify-restore.mjs` 当构建门禁 / `verify-no-notes.mjs` 当构建门禁 | `scripts/build-client.mjs` | 60 / 264 | ✓ |
| LAN 路径白名单（只有 `ai/proofread` 与 `ai/revise`） | `lib/lansync-server.js` | 310 | ✓ |
| `package.json`（`dsh.bundle.patch` + `dsh.client.platform:web`；**无 `engines.dsh`**） | `package.json` | — | ✓ |

---

## 14. 冻结后的执行顺序

1. **v1 冻结，同时下发前端、后端、联调三方。**
2. **前端**按 §10.1.3 的交接说明，在把 `outlines` 加进 `STORES` 的**同一笔提交**里补上「`STORES` 含 `outlines`」断言。
3. **前端 / 后端**按 §10.3 硬约束速查表实现。
4. **联调**按 §9.8 自检项 + §12 遗留项执行验证，并在最终报告中写明 Q8 的代价（换机器时大纲带不过去）交用户书面确认。
5. **此后任何字段名 / 类型 / 枚举 / 错误码变更必须升 v2**，并由主理人同步三方。

**签署**

| 角色 | 姓名 | 状态 |
|---|---|---|
| 批准人 | 符准之（插件交付总监） | ✅ 已批准（`docs/LEAD-RULINGS.md`） |
| 冻结人 | 陆贯通（前后端联调工程师） | ✅ 已冻结 2026-12-09 |
| 草案作者 | 程有度（后端逻辑与接口工程师） | ✅ v0.10 已提交 |

---

## 15. L3 真实宿主探针 · 用例矩阵（**联调编写并执行**）

> **归属**（主理人 2026-12-09 调整）：`scripts/verify-r241-host.mjs`（L1）与 `scripts/verify-r241-score.mjs`（L2）**由后端编写、联调执行判读 + 独立核对覆盖 + 补断言**；**L3 `scripts/verify-r241-ui.mjs` 由联调编写并执行**。
> 本节是 L3 的用例规划（Phase 3 开工前完成），Phase 3 执行时逐条勾选并归档证据到 `docs/evidence/r241/`。

### 15.1 **L3 前置条件（联调已探明，2026-12-09）—— 有缺口，需主理人裁决**

| 项 | 现状 | 影响 |
|---|---|---|
| 本项目 `node_modules` 内的 Playwright | ❌ **不存在**（`require.resolve('playwright')` → `MODULE_NOT_FOUND`）；全局 `npm ls -g` 亦无 | L3 无法按交付规范用 Playwright 驱动 |
| 本机浏览器 | ✅ Chrome `C:/Program Files\Google\Chrome\Application\chrome.exe`、Edge `C:/Program Files (x86)\Microsoft\Edge\Application\msedge.exe` | 可用 `channel: 'chrome'` 驱动本机已装浏览器 |
| 既有 UI 探针的驱动方式 | `scripts/verify-advice-ui.mjs` / `smoke-app-render.mjs` 都是**无浏览器的 React 替身**（`createElement` 返回对象、hooks 按实例存状态、onClick 就是真 prop） | **拿不到真实 `event.button` / `pointerId`** —— 交付规范明确要求 L3 用真实鼠标键盘事件，合成 `dispatchEvent` 不算数 |
| **H-20 零新增依赖约束** | `package.json` **一个字都不动**（Q-08 / Q-10） | **不能把 playwright 装进项目 `devDependencies`** |

**联调建议方案（待主理人裁决）**：把 L3 探针与它的驱动**放在项目目录之外**的独立工具目录（例如 `C:/Users/17737/Desktop/dsh/tools/r241-l3/`），在那里 `npm i playwright-core`，用 `chromium.launch({ channel: 'chrome' })` 驱动本机 Chrome，**项目 `package.json` 与 `pnpm-lock.yaml` 保持零改动**，从而同时满足 H-20 与「L3 必须真实鼠标键盘事件」。
**联调不自行安装**，等主理人确认路径与授权后再执行。

### 15.2 L3 铁律（交付规范 + 本项目补充）

1. **必须真实鼠标键盘事件**：`page.mouse.down({ button: 'middle' })` / `page.mouse.move` / `page.mouse.up` / `page.mouse.wheel` / `page.keyboard.press` / `page.mouse.dblclick`。**禁止**用 `dispatchEvent` 合成 —— 合成事件拿不到正确的 `event.button` / `pointerId`，会让 `setPointerCapture`（U-3）整条链路假绿。
2. **全程零 `pageerror`**：任一 `pageerror` → 该用例 FAIL，并在缺陷单里附原始堆栈。
3. **断言带实测值**：不许写 `assert(x > 0)`，要写 `assert(x === 7)` 并把实测值打进证据。
4. **禁止假数据兜底**：模型失败就记 FAIL，**绝不退回假数据**（L2 同此纪律）。
5. **主干数据必须真实落盘再读回**：UI 外壳 + 本地 CRUD 不算通过。
6. **截图归档**：`docs/evidence/r241/<用例编号>-<描述>.png`，A-05 三项**必须**截图。

### 15.3 用例矩阵

> 覆盖维度：功能主流程 × 数据状态（正常 / 空 / 错误 / 边界）× 交互状态（加载 / 重试 / 流式中断）。
> 「事件」列标注该用例**必须**用真实鼠标键盘事件的哪一种。

#### 15.3.1 L3-A · 大纲画布（**最高风险，真实拖拽**）

| 编号 | 场景 | 数据状态 | 预期 | 真实事件 | 阻断级 |
|---|---|---|---|---|---|
| L3-A1 | 打开大纲对话框 | 有 3 个节点 | 对话框渲染；中心主题节点文字 === `novels.title`（U-1，**不落盘**） | `mouse.click` | — |
| L3-A2 | 空态 | `listOutlines` 返回 `[]` | 显示空态文案；**不渲染**任何节点卡片；不报错 | `mouse.click` | — |
| L3-A3 | **拖拽节点改父** | 3 节点，拖 A 到 B 下 | `pointerup` 后**只调一次** `moveOutline`（U-4）；IDB 读回 `parentId === B.id`；画布连线更新 | `mouse.move`→`mouse.down`→`mouse.move`(多步)→`mouse.up` | ✅ |
| L3-A4 | **拖出画布外松手** | 同上 | 拖拽态正确收尾（**U-3**：`pointerup` / `pointercancel` / `lostpointercapture` 三事件都收尾）；下一次点击**不**意外移动节点 | `mouse.down`→`mouse.move` 到画布外→`mouse.up` | ✅ |
| L3-A5 | **拖进自己的子树** | A 是 B 的祖先 | `moveOutline` 返回 `false` → **节点回弹 + toast「不能把节点拖进它自己的分支里」**（**Q16**）；IDB **未变** | 真实拖拽 | ✅ |
| L3-A6 | **拖入折叠节点** | 目标 `collapsed === true` | 先自动展开（**U-6**）再落入；落入后节点**可见**（不是落进去就看不见） | 真实拖拽 | ✅ |
| L3-A7 | **中键平移** | 画布有 10 节点 | 视口平移；节点相对位置不变；`event.button === 1` | **`page.mouse.down({ button: 'middle' })`** | ✅ |
| L3-A8 | **滚轮缩放** | 同上 | 缩放落在 `0.4–2.0`（§3.11）；边界处**钳制**不越界 | `page.mouse.wheel` | — |
| L3-A9 | 视口不落盘 | 缩放 + 平移后 `notify()` 重读 | **视口不被重置**（**U-9**）；刷新后回到默认 | — | — |
| L3-A10 | 双击进入标题编辑 | 节点 `title = '第一卷'` | 出现输入框；改名为 `第一卷（改）` → 失焦保存 → IDB 读回一致 | `mouse.dblclick` + `keyboard.type` | — |
| L3-A11 | **Esc 在标题输入框里** | 编辑态 | **只 `blur()` 退出编辑，对话框不关**（**U-2**）；未保存内容不丢 | `keyboard.press('Escape')` | ✅ |
| L3-A12 | 折叠 / 展开 | 节点有 2 个子节点 | 折叠后子节点**与连线都不渲染**（**U-8**）；父节点显示「+N」，**N === `descendantCount`** | `mouse.click` | — |
| L3-A13 | **折叠按钮渲染判据** | 叶子节点 `collapsed === true`（孤儿态） | **按钮不渲染**（**U-7**：按 `hasChildren` 渲染，不按 `collapsed`） | — | ✅ |
| L3-A14 | 200+ 节点性能 | 250 个节点 | 首次渲染 < 2s（§3.9）；`visible === false` 的子树不渲染 | — | — |
| L3-A15 | 孤儿绑定标注 | `bindState === 'orphan'` | 显式「章节已删除」+ 警示色徽标 + **可解绑**（**U-12**） | `mouse.click` | — |

#### 15.3.2 L3-B · 删除确认框（**【裁定 A-05】阻断级 · 必须实测并截图**）

| 编号 | 场景 | 数据状态 | 预期 | 截图 | 阻断级 |
|---|---|---|---|---|---|
| **L3-B1** | **有子节点** | 节点有 **3 个子孙**，且**处于折叠态** | 文案同时出现「**子节点**」+「**连带 / 一起**删除」+ **具体数量 N**；**N === `enrich` 的 `descendantCount`（= 3），不是画布上肉眼可见的子节点数（折叠态下 = 0）**（**A-02**） | ✅ `L3-B1-有子节点-折叠态.png` | ✅✅ |
| **L3-B2** | **叶子节点** | `descendantCount === 0` | 文案**不得**出现「子节点」「连带」「一起删除」任何字样（**A-01**）；**仍必须** `danger: true` + 「删除后无法恢复」 | ✅ `L3-B2-叶子节点.png` | ✅✅ |
| **L3-B3** | **取消路径** | 有子节点 | 点取消 → 节点**仍在画布上**；IDB 里该行**仍存在**；**无任何写盘**、**未乐观移除**、**未改本地 state**（**A-03**） | ✅ `L3-B3-取消后.png` | ✅✅ |
| L3-B4 | 确认删除 | 有子节点 | `deleteOutline` 一次写盘；子树**全部**删除；IDB 读回该子树 0 行 | — | ✅ |
| L3-B5 | 确认框实现方式 | — | **必须**走既有 `NW.ui.confirm`（**A-04**）；**禁止**自写弹层、**禁止** `window.confirm` 兜底 | — | ✅ |

> **A-05 原文**：三项各截图归档 `docs/evidence/r241/`。**任一项不通过 = 阻断级缺陷，不得交付。**

#### 15.3.3 L3-C · AI 打分（**真实宿主，真调模型**）

| 编号 | 场景 | 数据状态 | 预期 | 阻断级 |
|---|---|---|---|---|
| L3-C1 | 版本行「AI 打分」按钮 | 版本有正文 | 点击 → 遮罩出现；按钮 `busy`；**请求中显示可点的「取消」**（§2.6） | — |
| L3-C2 | **真实打分一次** | 正常正文 | 返回 6 维 + `total`；`total` **等于按 §2.4.1 用回传权重算出的值**（不是 `modelTotal`）；**真实落盘** `versions.score` | ✅ |
| L3-C3 | **落盘读回** | 同上 | 重开版本抽屉，分数徽标仍显示同一 `total`；6 维顺序与 §2.4 一致 | ✅ |
| L3-C4 | **重新打分覆盖** | 已打分 | 直接**覆盖**，不保留历史分数（§2.6） | — |
| L3-C5 | **取消** | 请求中 | 点取消 → `AbortController` abort → 宿主 `res.on('close')` → `streamText` 抛 `code:'aborted'` → **UI 显示「已取消」而不是「模型失败」**（**A-07**） | ✅ |
| L3-C6 | **A-07 静态核查** | — | `grep` 实现：**零** `message.includes(...)` 形式的取消判定（**H-26**） | ✅ |
| L3-C7 | 错误态 | 宿主返回 `{ok:false,error:{code:'score-parse-failed'}}` | 显示错误行；**不显示 0 分**；**不落盘** | ✅ |
| L3-C8 | 截断提示 | 正文 > 20000 字 | `truncated:true` → UI **显式提示**「正文较长，只评了前 N 字」 | — |
| L3-C9 | 超长报错 | 正文 > 120000 字 | `score-text-too-long`；**不静默截断** | — |
| L3-C10 | 锁屏态 | `NW.crypto` 锁定 | `versions.score` **不隐藏**（**Q12**） | — |
| L3-C11 | **`focus` API 层生效** | 直接 `POST api/score` 带 `focus:"rhythm,dialogue"` | 返回 `focus:['rhythm','dialogue']`、`weights:[16,15,15,23,23,8]`（**A-09**）。**UI 上无 focus 选择器**（本轮不暴露） | ✅ |

#### 15.3.4 L3-D · 人物日志

| 编号 | 场景 | 数据状态 | 预期 | 阻断级 |
|---|---|---|---|---|
| L3-D1 | 日志区渲染 | `kind === 'character'` | 日志区渲染；其它 `kind` → **整区不渲染** | — |
| L3-D2 | 空态 | `listJournals` 返回 `[]` | 空态文案 | — |
| L3-D3 | 新增 / 编辑 / 删除 | 正常 | 落盘读回一致；`at` 可改（补记过去） | — |
| L3-D4 | **200 条上限** | 已有 200 条 | 新增按钮 `data-blocked` + `aria-disabled` + `title` 说明原因（**禁止静默 disabled**，基线 §4）；`addJournal` **抛错**，不静默丢最旧（**Q11**） | ✅ |
| L3-D5 | 单条 1000 字符 | 输入 1001 字 | `maxLength={1000}` + 计数；超出被拦 | — |
| L3-D6 | 切换 `kind` 确认 | 有 3 条日志 | 弹确认；取消 → 不切换 | — |
| L3-D7 | **`cleanLore` 不回归** | `kind !== 'character'` 的老记录 | 「打开 → 改名 → 保存 → 读回」**字段集不变**（§9.1 最高风险点） | ✅ |

#### 15.3.5 L3-E · 朗读播放控制（**Q-06 双轨暂停**）

| 编号 | 场景 | 数据状态 | 预期 | 阻断级 |
|---|---|---|---|---|
| L3-E1 | 控制组渲染 | 阅读页 | 「从头读 / 上一段 / 暂停 / 下一段」四按钮齐备；图标为新增的 `pause` / `play`（**Q7**） | — |
| L3-E2 | **图标渲染** | — | 两个图标**不空、不溢出、不变形**（**H-5**，必须截图） | ✅ |
| L3-E3 | 暂停 → 继续 | system 引擎 | 继续后从 `pausedAt` 段恢复；**`gen` 不变**（**H-11**：remote 引擎绝不能 `gen += 1`） | ✅ |
| L3-E4 | **1500ms 看门狗** | `resume()` 后 `synth.speaking === false && synth.pending === false` | 从 `pausedAt` 段**兜底重念**（**Q10 / H-7**） | ✅ |
| L3-E5 | **暂停上限** | 暂停超过 `SPEAK_PAUSE_MAX_MS` | 触发上限处理；两个常量**必须模块级导出且可测**（**Q15 / H-6**） | ✅ |
| L3-E6 | **暂停期间宿主 tts 请求数不变** | 暂停 3 秒 | 宿主 `tts` 请求计数**不变**（§9.9） | ✅ |
| L3-E7 | 上一段 / 下一段 | 多段 | 走 `restartAt` 时序（`stopSpeak()` → `setTimeout(30)` → `speakFromRef.current`），**不与 `gen += 1` / `synth.cancel()` 抢帧**（**H-10**） | ✅ |

### 15.4 L3 证据链四问（每条 PASS 必须附）

1. **dsh 版本**
2. **插件 commit 或产物哈希**
3. **执行时间**
4. **原始日志或截图路径**

**缺任一只能写「未验证」，不得写 PASS。**

### 15.5 L3 与 L1 / L2 的分工边界

| 层 | 脚本 | 谁写 | 谁执行判读 | 关键纪律 |
|---|---|---|---|---|
| L1 | `scripts/verify-r241-host.mjs` | **后端** | **联调** | 必须输出 **PASS / FAIL / BLOCKED 三态**；BLOCKED 要写清「需宿主渲染或截图」及归属，**不许假装通过**；**不得调真实模型** |
| L2 | `scripts/verify-r241-score.mjs` | **后端** | **联调** | 断言到**具体数值**；失败时**显示模型返回原文**；**绝不退回假数据**；**打桩 llm**，不得调真实模型 |
| L3 | `scripts/verify-r241-ui.mjs` | **联调** | **联调** | 真实鼠标键盘事件；全程零 `pageerror`；证据链四问 |

**联调的独立判读职责（主理人强调）**：不是照抄后端结论。必须独立核对后端断言是否真的覆盖了：
- v1 §2.4.1 的 **L2-W1..W6**（联调已独立对拍通过，见 §2.7 #5）
- §2.7 的 **H-1**（`scoreChapter` 必须传 `sessionId`）
- **A-07**（取消按 `code` 判定，禁止按 `message`）
- **A-08**（`SCORE_SYSTEM` 非空且含 6 个维度 key）

**发现覆盖不足就自己补断言，不要只转述后端的结果。**
