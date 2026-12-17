# R241 主理人裁定（LEAD-RULINGS）

批准人：符准之（插件交付总监）
日期：2026-12-09
适用范围：`@local/novel-writer` R241 三项新增功能
基线：`docs/BASELINE-R241.md`（Q-01..Q-10）
契约草案：`docs/CONTRACT-R241-DRAFT.md`（v0.9，程有度）

> 本文件是 Q-01..Q-10（基线）与 Q1..Q15（契约草案 §10）的合并裁决集。
> **执行者不得自行增补或改判。** 任何偏离必须回到主理人这里重新裁定。

---

## 一、契约草案 §10 待裁决项（Q1..Q15）

### Q1（阻断）`verify-restore.mjs` 硬编码 9 个 store —— **改，但不改死数字**

**核实结论（主理人亲自验证）**：`scripts/verify-restore.mjs:47`
`if (!Array.isArray(NW.db.STORES) || NW.db.STORES.length !== 9) { ...; process.exit(1); }`
为真。`scripts/build-client.mjs:60` 把它当构建门禁跑，为真。`STORES` 加 `outlines` 后
`npm run build` 必然失败，为真。

**裁定**：由**联调**修改（回归门禁归属联调，不由契约方改，避免门禁失去独立性）。但
**不接受「把 9 改成 10」**——那只是把同一个错误往后推一年，下次加 store 还会再炸一次，
且违反实战手册「别写死验收总数」的纪律。

必须改成**集合包含断言**：

1. 原断言改为「`STORES` 必须包含既有 9 个 store（`novels / chapters / versions / trash /
   settings / notes / marks / revisions / lore`），且为数组、元素唯一」——**不再断言总数**。
2. 新增断言：`STORES` 含 `outlines`。
3. 断言 #3「完整备份九个 store 全部承载」的 `full` fixture 追加 `outlines: []`，并把该
   断言的措辞改为「完整备份全部 store 都被承载」（`STORES.every(...)` 逻辑本身不用改）。
4. **新增一条必须补的断言**：「旧快照缺 `outlines` → 保留，不清空」
   （`entry(oldFolder, 'outlines').carried === false`）。这条是防止「从文件夹恢复时把大纲
   悄悄清空」的数据丢失门禁，**不许省**。
5. 其余既有断言逐字不动。

### Q4（阻断）`scoreChapter` 用 `chatOnce` 还是 `streamText` —— **streamText + sessionId**

**核实结论（主理人亲自验证）**：`lib/ai.js:1375` `chatOnce` 构造的 request 确实**不带
`sessionId`**。`lib/ai.js:747-752` `revise` 里有明确注释与代码
`...(sessionId ? { sessionId } : {})`，注释原文：「a request without a session id is
rejected by providers that key on the conversation (OpenCode: 400 MissingSessionID)」。
`lib/routes.js:401/429/471/538/604` 五处都传 `sessionId: str(payload.sessionId) || WEB_AI_SESSION`。
→ 用 `chatOnce` 会让 `score` 在 OpenCode 系 provider 上必然 400。后端判断成立。

**裁定**：采纳后端建议。`scoreChapter` **直接用 `streamText` + `withSystem`**
（照 `revise` 的写法，**不照 `matchJournals`**），并且**必须**传
`sessionId: str(payload.sessionId) || WEB_AI_SESSION`，与 `handleRevise` 完全一致。

**附带登记（不在本轮范围）**：`lib/ai.js:1531` `matchJournals` 同样不传 `sessionId`，
在 OpenCode 系 provider 上有同样的潜在失败。这是**既有功能的既有缺陷**，本轮
「不要动其他功能」→ **不修**，列入遗留项交用户决定。

### Q2 `total` 宿主加权 —— **采纳，并补一条硬要求**

宿主按维度分加权算出 `total`，同时回传 `modelTotal` 供对拍。理由成立：模型自报总分与
维度分经常互相矛盾。

**补**：加权公式必须在契约里**写死成可执行的算术表达式**（权重表 + 舍入规则），且 L2
selftest 必须有一条断言：给定一组已知维度分，`total` 必须精确等于公式结果。
否则「宿主加权」无法被验证，等于没人验过。

### Q3 `score` 不暴露到 LAN 手机端 —— **采纳**
LAN 端没有「选定版本」这个概念，`lansync-server.js` 有独立路径白名单。本轮不暴露。

### Q5 大纲节点删除不进回收站 —— **采纳**
只在删书时随书进回收站。进节点级回收站要改 `trash.payload` 结构 + `restoreTrash` 分支 +
`verify-no-notes` 字面量断言 + `verify-data-audit` delete 测试，回归面远大于收益。
**UI 必须显式告知「删除后无法恢复」**（用既有 `NW.ui.confirm({danger:true})`）。

### Q6 「生成章节」不把 `summary` 灌进正文 —— **采纳，并补一条硬要求**

理由成立且撞红线：灌进去会造成「看着有内容其实是占位」，正是实战手册
「UI 外壳 + 假数据」那条教训；而且会被 `saveVersion` 记成空版本。

**补**：生成的章节必须是**空正文 + 大纲标题**。UI 上该章必须显式标注「正文待写」，
不得让用户以为已经有内容。绑定关系 `chapterId` 照常写入。

### Q7 追加 `pause` / `play` 两个图标 —— **采纳**

既有 50 个图标里确实没有（后端已逐个核对 `42-icons.js` 的 `PATHS`）。在 `PATHS`
**末尾追加 2 项**，既有 50 项逐字不动。这是本轮唯一的 `42-icons.js` 改动。

**几何要求**：与其他图标同规格（20×20 viewBox、`stroke-linecap: round`、线宽与既有
一致）。**L3 探针必须截图验证两个图标实际渲染正常**（不空、不溢出、不变形）。

### Q8 大纲不进文件夹快照与 LAN 同步 —— **采纳，但代价必须交用户书面确认**

后端已核实当前行为是**安全的**：`planRestore` 判 `carried:false` → 从文件夹恢复时
保留本地大纲不清空；`applyBooks` 不碰 `outlines` → LAN 同步既不推也不删。

**代价（必须写进最终报告的遗留项，并现在告知用户）**：
**换机器 / 文件夹迁移时，大纲带不过去。** 本轮为守住「Host 无改动、不动其他功能」不做；
列入遗留项，由用户决定是否在下一轮补。

### Q9 `outlineSort` / `orderOutlines` 复制既有实现 —— **采纳**
技术债，本轮不还，登记遗留。理由：`orderChapters` 在 2000+ 章节热路径上且被多道门禁覆盖，
重构风险大于收益。

### Q10 补第 3 条暂停兜底判据（1500ms 看门狗）—— **采纳**

判据：`resume()` 后 1500ms 内若 `synth.speaking === false && synth.pending === false`
→ 判定 Chromium 卡死 → 从 `pausedAt` 段兜底重念。
理由成立：只靠「暂停超 10 分钟」，用户按了「继续」之后要白等 10 分钟才知道坏了。

### Q11 日志上限 200 条 / 单条 1000 字符，超出**抛错** —— **采纳**

静默丢最旧是红线。`addJournal` 超限必须抛错，UI 用既有 toast 呈现可读原因。

### Q12 `versions.score` 锁屏态不隐藏 —— **采纳**
分数不含正文，隐藏反而让用户困惑。

### Q13 不补 `engines.dsh` —— **维持基线 Q-02**

### Q14 `PLUGIN_VERSION` 不 bump —— **采纳**

理由成立：改动前产物 SHA-256 是回归对照基准；bump 会让 `ping` / `selftest` 输出变化，
可能打断断言版本号的既有门禁。

**补**：`index.js:21-23` 明确写了 `version` 与 `package.json` 是「by hand 保持一致」的。
本轮**两者都不动**，必须仍然一致。

### Q15 导出可测常量 `SPEAK_RESUME_WATCHDOG_MS` / `SPEAK_PAUSE_MAX_MS` —— **采纳**
必须导出且可被 L2/L3 读到，**不许把数值写死在闭包里**。

---

## 二、后端两个额外发现的裁定

### E-1 `verify-no-notes.mjs` 的字面量断言 —— **写死为实现约束**

**核实结论（主理人亲自验证）**：`scripts/verify-no-notes.mjs:60`
`ok(countOf(db, "for (const key of ['lore', 'revisions'])") === 1, ...)` 为真。

**裁定**：`restoreTrash` 还原 `outlines` **必须新增一个独立循环**，**绝对禁止**把既有数组
字面量改成 `['lore', 'revisions', 'outlines']`（那样会 FAIL 构建门禁）。这条作为实现
约束写进冻结契约，前端实现时必须遵守。

### E-2 `verify-data-audit.mjs` 用自己的本地 `DB_STORES` 常量 —— **无需改动**

已核实：它不读 `NW.db.STORES`，且用 `keys.every(key => key in snap)`。
`STORES` 变 10 项、`dump()` 追加 `outlines` 都不会打断它。**本轮不改这个脚本。**

---

## 三、契约草案 v0.10 追加裁定（Q16..Q21）

> v0.10 把 F1-a 大纲重写为思维导图画布，新增 6 条待裁决项。全部裁定如下。

### Q16 不变量违反时「显式拒绝」而非「静默降级」 —— **采纳后端改动**
v0.9 的「违反时静默降级为 `parentId = null`」**作废**。v0.10 为准：`moveOutline` 返回 `false` +
前端回弹 + toast「不能把节点拖进它自己的分支里」。
理由：静默降级会把整棵子树无声提到顶层，几次误拖后结构彻底乱掉且用户无从追溯。

### Q17 给 `chapters` 补旧组重排 —— **不补**
违反「不要动其他功能」，且它的 `order` 空洞功能上无害。**登记遗留项。**

### Q18 加第三条 `serialise` 链 —— **本轮不加**
`serialise('chapter', …)` 语义误导但可用；200+ 节点下一次 `moveOutline` 只写十几行，串行代价可接受。
**登记遗留项。**

### Q19 支持「删节点保留子节点」 —— **本轮不做**
只做「连同全部子孙一起删」这一种语义。
**补一条硬要求**：删除确认框**必须写明会连带删除所有子节点**
（用既有 `NW.ui.confirm({danger:true})`），**不许只写「删除这个节点」**。
将来要加必须升契约版本，且提升时子节点 `collapsed` **必须保持原值**
（它描述的是「自己的子树是否隐藏」，与父是谁无关）。

### Q20 中心主题节点（书名）不落盘 —— **采纳**
`outlines` 里不存在代表书名的那一行；`parentId === null` 的行是一级分支；中心主题由渲染层
从 `novels.title` 取。避免「可能被删 / 与 novels.title 不同步 / 被拖成别人的子节点」三种不一致。

### Q21 `checkOutlines` 只报告不修复 —— **采纳**
自动修复是写操作，会掩盖 bug。7 个诊断码（`cycle` / `missing-parent` / `cross-novel-parent` /
`self-parent` / `order-gap` / `bad-collapsed` / `read-failed`）全部保留为只读。
**这条让 O-1..O-3 可被 L1/L2 机器断言。**

---

## 四、Q1 残留缺口（后端发现，主理人确认）

联调落地时把裁定 Q1 第 2 条（「新增断言：`STORES` 含 `outlines`」）实现成了并集
`PLANNED = STORES.includes('outlines') ? STORES : STORES.concat(['outlines'])`。

**缺口**：实现方若忘了把 `outlines` 加进 `STORES`，`planRestore` 拿不到那一行，`.carried` 是
`undefined`，读起来像通过 → **备份里的大纲永远恢复不回来，且静默无感**。

**裁定**：
1. **保留并集写法**（`STORES` 现在还是 9 个，严格断言会让构建立刻变红、前端无法自测）。
2. 联调在 `scripts/verify-restore.mjs` 留**醒目 TODO 注释**。
3. **前端在把 `outlines` 加进 `STORES` 的同一笔改动里，必须落地这两条真断言**：
   - `NW.db.STORES.includes('outlines')` 为真
   - `Object.keys(await NW.db.dump())` 含 `'outlines'`
4. **Phase 3 复验时联调必须确认这两条已变成真断言且为真 —— 本轮阻断级检查项。**

---

## 五、Q4 重申（后端报告「仍阻断」时未见裁定）

主理人已亲自核实：`lib/ai.js:1375` `chatOnce` 构造的 request **不带** `sessionId`；
`lib/ai.js:747-752` `revise` 有明确注释与代码 `...(sessionId ? { sessionId } : {})`，
注释原文「a request without a session id is rejected by providers that key on the
conversation (OpenCode: 400 MissingSessionID)」；`lib/routes.js` 五处都传
`sessionId: str(payload.sessionId) || WEB_AI_SESSION`。

**裁定**：`scoreChapter` **直接用 `streamText` + `withSystem`**，照 **`revise`** 的写法
（**不是**照 `matchJournals`），并且**必须**传
`sessionId: str(payload.sessionId) || WEB_AI_SESSION`，与 `handleRevise` 完全一致。
**Q4 已解除阻断。**

**附带登记（不在本轮范围）**：`lib/ai.js:1531` `matchJournals` 同样不传 `sessionId`，
在 OpenCode 系 provider 上有同样的潜在失败。既有功能的既有缺陷，
「不要动其他功能」→ **本轮不修**，登记遗留项交用户决定。

---

## 六、后端 v0.10 补的三件事 · 主理人确认

1. **§3.14 的 13 条呈现层硬约束 U-1..U-13** —— 全部采纳。其中三条是必现缺陷的预防，
   前端实现时必须逐条对照：
   - **U-2** Esc 在标题输入框里只退出编辑、**不关对话框**
   - **U-3** 拖拽必须 `setPointerCapture`，且 `pointerup` / `pointercancel` /
     `lostpointercapture` **三个事件都要收尾**
   - **U-6** 拖入折叠节点前**必须先展开**（否则节点落进去就看不见，用户会以为节点丢了）
2. **`serialise('outline', …)` → `serialise('chapter', …)` 的修正** —— 采纳。
   既有 `serialise` 只有两条链，写 `'outline'` 会静默落到 `chapterCreateChain`。
3. **`visible` 派生字段作为 200+ 节点的性能手段** —— 采纳。
   前端**只渲染 `visible === true` 的节点**，折叠不只是视觉手段。

---

## 七、冻结前必须完成的动作（按顺序）

---

## 八、契约 v1 冻结后的补充裁定（A-01..A-06）

> **背景**：联调基于草案 **v0.10** 冻结了 `docs/CONTRACT-R241.md` v1
> （SHA-256 `630f2ff53f0266fb14d8c09a1638ce62784884bc5369366ff9eba1e676918179`）。
> 主理人已亲自验证：Q4 硬约束（H-1）、Q16..Q21 推导、Q5/Q6/Q7/Q15 全部**已正确写入冻结版**。
>
> 但草案 **v0.11** 独有的「删除确认框 8 条细则」（原 U-14）在冻结版里只落地了 2 条
> （U-15「danger:true + 删除后无法恢复」、§3.8 的「N = descendantCount」），**另 5 条漏失**。
>
> **效力**：以下 A-01..A-05 是**实现约束**，**不涉及任何字段名 / 类型 / 枚举 / 错误码变更**
> → **不升契约版本**，作为 v1 的补充裁定生效，与冻结版正文**同等约束力**。
> 联调 Phase 3 必须按 A-05 实测。

### A-01 叶子节点不得出现「子节点」字样 —— **必须**
`descendantCount === 0` 的节点，删除确认框**禁止**出现「子节点」「连带」「一起删除」等字样，
但**仍必须** `danger: true` 并写明「删除后无法恢复」。
理由：对没有子节点的节点谎报「会连同 0 个子节点一起删除」，会让用户对后续**真**有子节点的
确认框失去警觉。

### A-02 子节点数量 N 必须取数据层真实值 —— **必须**
N **必须**取 `enrich` 派生字段 `descendantCount`，**禁止**用画布上肉眼可见的子节点数。
理由：折叠态下两者不等（子树被收起来了），肉眼数会少报，用户删完才发现多删了。

### A-03 取消删除不得有任何副作用 —— **必须**
`NW.ui.confirm` 返回 `ok === false` 时：**不得发起任何写盘**、**不得先乐观移除节点**、
**不得改本地 state**。必须等 `ok === true` 才调 `deleteOutline`。

### A-04 不得自写弹层、不得用 `window.confirm` 兜底 —— **必须**
必须用既有 `NW.ui.confirm(text, { title, danger: true, okText })`
（已核实 `client/src/40-ui.js:424-437`，`danger` 走 `!!o.danger`；
既有 `danger:true` 范例 `90-app.js:2214-2218`）。
**禁止**自写弹层、**禁止** `window.confirm` 兜底（它在宿主里样式不可控且会阻塞渲染进程）。

### A-05 Phase 3 阻断级验收 —— **必须实测并截图**
1. **有子节点**的节点：文案必须出现「子节点」+「连带/一起删除」+ **具体数量 N**，且 N 等于
   `descendantCount`（**折叠态下实测一次**，验证 A-02）。
2. **叶子节点**：文案**不得**出现「子节点」字样（A-01），但仍是 `danger: true`。
3. **取消路径**：点取消后，节点仍在画布上、IDB 里该行仍在（A-03）。
三项各截图归档 `docs/evidence/r241/`。**任一项不通过 = 阻断级缺陷，不得交付。**

### A-06 Q16..Q21 推导确认 —— **全部确认**
联调在冻结版 §12.2 逐条标注了「由哪条既有裁定推导」并请主理人确认，**未自行裁定**（纪律正确）。
主理人确认：**Q16 / Q17 / Q18 / Q19 / Q20 / Q21 的推导全部成立，与主理人裁定一致**。

| # | 确认结论 |
|---|---|
| Q16 | **确认**。「禁止把节点拖进自己的子树」= 显式拒绝 + 回弹 + toast，不是静默降级 |
| Q17 | **确认**。本轮不补 `chapters` 旧组重排（既有功能） |
| Q18 | **确认**。不加第三条 `serialise` 链。**附加**：若 Phase 3 实测拖拽卡顿，回主理人而非自行改 |
| Q19 | **确认**。本轮只做「连同全部子孙一起删」，不支持提升语义 |
| Q20 | **确认**。中心主题不落盘，书名改动后大纲中心节点自动跟着变（这是**期望行为**） |
| Q21 | **确认**。`checkOutlines` 只报告不修复 |

**冻结版 §12.2 的「需主理人裁定」状态就此解除**，该节可视为已裁定。

---

## 九、契约 v1 冻结后的第二批补充裁定（A-07..A-08）

> **背景**：后端核实发现冻结版 v1 的源草案是 **v0.10**，其 v0.11 的内容一条未进
> （反向版本错位）。主理人已逐条核实后端提出的缺口：**A-01 / A-02 后端独立发现，与主理人
> §八 的裁定完全一致（已在 §八 落地）**；另有 2 条为真缺口，在此补裁。
>
> **v0.11 处置**：`docs/CONTRACT-R241-DRAFT.md`（v0.11，SHA-256
> `850b585a9338c28b78f342a32440f57ad504caab4bd999fb010784fb67192bff`）**保留原样、
> 不再修改**。它是**孤儿版本**（既非冻结版、也未被采纳），保留仅供追溯。
> **实现依据只有 `docs/CONTRACT-R241.md` v1 + 本文件 §八 / §九。**
>
> **效力**：A-07 / A-08 是**实现约束**，不涉及字段名 / 类型 / 枚举 / 错误码变更
> → **不升契约版本**，与冻结版正文同等约束力。

### A-07 取消判定必须按 `code`，禁止按 `message` —— **必须**

**核实**：v1 §2.6 与错误码表（`:286` / `:287` / `:306`）确实以 `code === 'aborted'` 为准，
**但没有写「禁止按 message 判定」这条禁止项**。

**裁定**：`handleScore` 与 `scoreChapter` 判定「用户取消」**必须**用
`err.code === 'aborted'`，**绝对禁止**用 `err.message` 匹配（例如
`message.includes('已取消')` / `message.includes('校对已取消')`）。

理由：既有 `streamText`（`lib/ai.js:404`）抛 `aborted` 时 **message 写死为「校对已取消」**
——它与 `proofread` / `revise` 共用。**本轮不改那条 message**（改了会动到既有功能）。
一旦将来有人改文案，按 message 判定的实现会**静默把「用户取消」误判为「模型失败」**，
用户点了取消却看到报错。

### A-08 `SCORE_SYSTEM` 必须导出 —— **必须**

**核实**：v1 `:346` 的「【硬约束】导出常量」清单只列了
`SCORE_DIMENSIONS` / `SCORE_MAX_CHARS` / `SCORE_HARD_MAX_CHARS` / `SCORE_MAX_TOKENS`，
**`SCORE_SYSTEM` 不在其中**（v1 全文 `grep SCORE_SYSTEM` = 0 命中）。

**裁定**：`lib/ai.js` **必须** `export const SCORE_SYSTEM`（打分系统提示全文）。

理由：H-1 硬约束要求用 `withSystem(SCORE_SYSTEM, …)` 组装（照 `revise` 的写法）。
若不导出，**L1 自检无法断言「system prompt 非空且含全部 6 个维度 key」**——
只能去读源码字符串，断言失去可执行性。这是**可断言性缺口**，不是功能差异。

### 不采纳的项（记录在案）

- **§2.7 的 6 行「照 `revise` 逐项对齐」对照表** —— **不补**。v1 `:339` 已有结论
  （照 `revise` `ai.js:735-756`，不照 `matchJournals` `ai.js:1531-1571`），
  H-1 已是硬约束，主理人已在 Phase 2 任务书里给出 `ai.js:688-791` 的完整参考区间。
  逐行对照表是文档冗余，不构成实现风险。
- **§12.2 的 Phase 3 阻断级检查项清单** —— **不补**。v1 已有 §10「实现约束（硬约束汇总）」
  H-1..H-20，且本文件 §八 A-05 已单列删除确认框的 Phase 3 阻断级验收项。

---

## 十、契约 v1 重冻后的第三批补充裁定（A-09）

> **背景**：联调基于草案 **v0.11** 重冻了 `docs/CONTRACT-R241.md` v1，
> **SHA-256 `301bff2abdb864cc82bc0c454a68fcd3e2a5e7f537d0b6e7a03c3862a5511e22`**
> （1908 行 / 192,375 字节）。主理人已核实：新版是旧版（`630f2ff5…918179`，1782 行）的
> **严格超集**，全部主理人裁定（A-01..A-08）已并入，**与前后端正在实现的代码无冲突**。
> **本文件 §八 / §九 的裁定在新版中已全部落地为正文条款。**
>
> ### ⚠️ U 编号重排（实现方必须注意）
> 新版把「删除确认框」提为 **U-14 主条目**，原 U-14 / U-15 顺延：
>
> | 编号 | 内容 | 旧版对应 |
> |---|---|---|
> | **U-14** | 删除节点必须弹确认框 + 文案写明连带删除子节点（**8 条细则在 U-14 下方**） | 新增为主条目 |
> | **U-15** | 「生成章节」产生的章节必须显式标注「正文待写」（裁定 Q6） | 旧 **U-14** |
> | **U-16** | 删除确认框一律 `danger: true`；叶子节点不得出现「子节点」字样 | 旧 **U-15** |
>
> **主理人在 Phase 2 任务书里引用的是旧编号（把「正文待写」写作 U-14、把删除确认框写作 U-15），
> 以本表为准。**

### A-09 `computeScoreTotal` 返回形状 —— **冻结为契约补充**

新版 §2.7 #5（`:355`）仍只给了签名 `computeScoreTotal(dimensions, focusList)`，
**未定义返回形状**，而 §2.4.1 的 L2 表要断言「期望 W」与「期望 total」。主理人裁定冻结为：

```js
computeScoreTotal(dimensions, focusList) → {
  total:   number,    // 加权总分，Math.round 舍入
  weights: number[],  // 按 §2.4 维度序（即 SCORE_DIMENSIONS 顺序），恒 Σ === 100
  focus:   string[],  // 实际生效的 focus 列表（去重 + 过滤未知 key 之后，不是入参原样）
}
```

- **参数** `focusList` 接受**字符串或数组**，内部按 §2.4.1 步骤 2 归一。
- **`weights` 的顺序是 §2.4 维度序**，不是 focus 传入序。
- **`focus` 是生效后列表**：L2-W4（入参 `rhythm,dialogue,rhythm,unknownkey`）的断言值应为
  `['rhythm','dialogue']`。
- 效力：不涉及字段/类型/枚举/错误码变更 → **不升契约版本**。

### A-10 `SCORE_SYSTEM` 的 5 条内容约束 —— **后端必须逐条自检**

新版 §2.7 #7（`:359`）与 **H-23** 钉死了 `SCORE_SYSTEM` 的 5 条内容约束。
后端已实现 `SCORE_SYSTEM`，**必须逐条核对是否满足**，不满足即改：

1. 必须要求模型「**只输出 JSON，不要任何解释文字、不要 markdown 围栏**」
2. 必须列出 6 个维度的 **key 与中文 label 一一对应**，且要求 **key 用英文小写**
   （因为 §2.7 #4 的归一只容忍大小写/空白差异，**不能做中英映射**）
3. 必须声明每个维度的 `score` 取值范围 **`0..max`**（§2.4）
4. **不得**要求模型输出总分（`total` 由宿主算，见 H-2 / 裁定 Q2）
5. **不得**把正文内容复述进输出（避免无谓 token 与泄漏）

**L1（`verify-r241-host.mjs`）必须断言这 5 条**，这是 H-23 的验收方式。

---

## 十一、契约冻结截止 + 第四批补充裁定（A-11）

### 🔒 契约冻结截止声明（2026-12-09）

契约已历经 **三次重冻**（1782 → 1908 → 2080 行），主理人曾三次向实现方下发不同 SHA。
**即日起冻结截止**：

- **最终冻结版**：`docs/CONTRACT-R241.md`
  **SHA-256 `e5a110e8078db3e9b4e32f0b3846eca8526f47d8b0cd811ff72790e2652913b2`**
  （2080 行 / 211,534 字节）
- 主理人已核实：该版**包含 A-01..A-10 全部裁定**（H-21..H-27 已落地），
  是此前两版的**严格超集**，与前后端已落码无冲突。
- **此后任何契约改动必须主理人书面批准，联调不得自行重冻。**
  新裁定一律写进本文件作为 **A-xx 补充裁定**，**不再重冻契约**。
- 已作废的 SHA（实现方若见到，以最终冻结版为准）：
  `630f2ff5…918179`（1782 行）→ `301bff2a…511e22`（1908 行）→ **`e5a110e8…913b2`（2080 行，最终）**

### A-11 `modelTotal` 的实际语义 —— **补裁（契约 §2.3 未覆盖）**

**背景**：A-10 第 4 条 / H-23 ④ 禁止 prompt 要求模型输出总分（`total` 由宿主算）。
合规后 **`modelTotal` 实践中几乎恒为 `null`**，契约 §2.3 写的「仅供联调对拍」因此基本失效，
且 §2.3 的示例值 `78` **不是可复现的期望值**。后端发现此张力并报备。

**裁定：不改 H-23 ④。** 理由：
1. ④ 的存在理由就是「模型自报总分与维度分常互相矛盾」——这正是裁定 Q2「宿主加权、不取模型自报值」的根据。
   让模型输出一个我们绝不采用、按定义还会与宿主结果矛盾的数字，是把矛盾搬进数据里。
2. 会让用户看到两个总分。**主理人同时裁定：UI 不得显示 `modelTotal`。**
3. 对拍价值本就只是联调内部参考，不是用户可见能力。为内部参考改一条已冻结硬约束，收益远小于风险
   （模型锚定效应 + 两个总分并存）。

**落地要求**：
- `parseScoreJson` 保留**机会性捕获**：模型自愿给就收，没给 → `null`。
- **L1 / L2 / L3 一律不得断言 `modelTotal` 有值。** §2.3 的 `78` 只是「若模型给了」的形状示例。
- `total` 的断言基准**只能是宿主按回传权重算出的值**，不是 `modelTotal`。
- 在 `modelTotal` 的 JSDoc 写清：「prompt 不要求模型提供，故实践中几乎恒为 `null`；仅作机会性捕获，
  UI 不得显示，联调不得把它当断言基准」。

### A-12 L3 探针的运行环境 —— **批准目录外方案 + 授权安装**

**背景**：本项目 `node_modules` 无 Playwright（`require.resolve('playwright')` → `MODULE_NOT_FOUND`），
全局也没有；既有 UI 探针（`verify-advice-ui.mjs` / `smoke-app-render.mjs`）都是**无浏览器的 React 替身**，
拿不到真实 `event.button` / `pointerId`。而交付规范要求 L3 用**真实鼠标键盘事件**，
H-20 又禁止动 `package.json`（Q-08 / Q-10 零依赖）。

**裁定：批准联调方案**
- L3 探针与驱动放在**项目目录之外**：`C:/Users/17737/Desktop/dsh/tools/r241-l3/`
- 在该目录 `npm i playwright-core`，用 `chromium.launch({ channel: 'chrome' })` 驱动本机已装 Chrome
- **项目 `package.json` 与 `pnpm-lock.yaml` 保持零改动**（H-20 成立）
- **主理人授权**该目录安装 `playwright-core`（属用户机器内操作，不涉及对外发布）
- 同时满足「L3 必须真实事件」与 H-20

**L3 铁律不变**：真实鼠标/键盘事件（`mouse.down({button:'middle'})`，**不用合成 `dispatchEvent`**）、
全程零 `pageerror`、断言带实测值、禁假数据、主干数据真实落盘并读回、截图归档。
