# R241 基线冻结 · novel-writer 三项新增功能

冻结日期：2026-12-09
批准人：符准之（插件交付总监）
工作区：`C:\Users\17737\Desktop\dsh\编码区\novel-writer`
Git 基线：`main @ 77a8df9`（R240），工作区干净

---

## 0. 用户需求原文

> 现在我想添加功能，
> 1. 可以构建书籍大纲，与书籍和章节关联；编辑人物日志；具体如何设计你把握。
> 2. 可以调用 AI 给选定版本的章节稿打分。
> 3. 阅读页面的朗读可以暂停，前进后退从头开始读。
> **不要动其他功能。**

**用户授权**：第 1 项「具体如何设计你把握」= 设计权明确授予本团队，不另行索取设计稿。
**硬约束**：「不要动其他功能」——现有功能的行为、样式、数据结构不得改变；只允许**向后兼容的增量**（新增 store / 新增可选字段 / 新增按钮 / 新增路由方法）。

---

## 1. 环境事实锚点（已实测核对）

| 项 | 实测值 |
|---|---|
| Node | v22.23.4 |
| 插件形态 | 双半插件（Host + Client），**非** Typert Remote |
| 契约通道 | `POST <base>novel-writer/api/<method>`，JSON；恒 HTTP 200；`{ok:true,data}` / `{ok:false,error:{code,message}}` |
| Client 形态 | `client/src/*.js` 按文件名字典序拼接成单文件 `client/client.js`（ModuleLoader 包装，无 import/export） |
| 构建 | `node scripts/build-client.mjs`（= `npm run build`），构建后自动跑 4 组门禁自检 |
| 目标 profile | **`desktop`**（Electron 独占，CLI 的 `--dump-config` 会被拒） |
| 安装方式 | 已在 `~/.dsh/profiles/desktop/package.json` 以 `link:C:/Users/17737/Desktop/dsh/编码区/novel-writer` 安装；`node_modules/@local/novel-writer` 是指向源码目录的符号链接；`pnpm-lock.yaml` 有对应条目 |
| 生效方式 | **link 模式：重建 `client/client.js` 后重启宿主即加载新产物，无需重装、禁止 `pnpm install`** |
| 宿主进程 | `DeepSeek Harness.exe` 当前正在运行（5 进程） |
| `engines.dsh` | 现有包**未声明**；已装且可用 → **不得擅自新增**（可能触发 `dsh plugin add` 拒绝），登记为遗留项 |
| 运行时依赖 | 0（Host 仅 Node 内置模块） |

### 改动前产物 SHA-256（回归对照基准）

| 文件 | SHA-256 |
|---|---|
| `client/client.js` | `12b616f9988675405a733f95b79463a13e7fcf387f8727ecd22825e973b81b13` |
| `index.js` | `39b242ef5515ac2729b2e296912fb4fbcd7f1997b0b54acf4fa8aaf9461b54e0` |
| `lib/routes.js` | `953796bd80c9653a3ac3396a02d54cc3d64e9465ab7042b4dd2bba21ad62ce75` |
| `lib/ai.js` | `206aeb801ffd2c7d684cb871c67cea3e488e08c0c6443ea9b56d0fb6246ca1f3` |
| `client/src/10-db.js` | `fad0ec8ee8f2dbdc76c20a00bbbcccf9015963665b6980204dd6f98267713e1f` |
| `client/src/62-read.js` | `f887905b425679586d0789ccd08007aab8a8eeeaa4642ec78c6e5c409073074d` |
| `client/src/89-folio.js` | `1ca57cc513943f2aa6a22224a694a681b2e2e8748f949861a44784eb13387257` |
| `client/src/90-app.js` | `361fbfc56d0f1673a3e4547ae231f974316b5921d666afa538ae4fd81b19e790` |
| `client/src/95-dialogs.js` | `a850bf72d6cfb24c2b8d3dcf73055800b0e323b1ebc5daf530923e50617b1d2b` |

---

## 2. 主理人裁定（Q-xx）

### Q-01 契约通道：沿用现有 HTTP 路由，不改 Typert Remote
交付规范通用模板要求 Typert Remote + envelope 五态。**本项目例外**：现有插件全部走
`NW.api(method, payload)` → `POST novel-writer/api/<method>`，4.3 万行客户端与 15 万行 host 路由
都建立在这条通道上。改通道等于重写整个插件，直接违反「不要动其他功能」。
**裁定**：新功能沿用同一通道与同一信封格式；契约文档按本项目实际形态编写，不套用 Remote 模板。

### Q-02 不新增 `engines.dsh`
现有包无 `engines.dsh` 且已在 desktop profile 正常工作。新增声明存在让 `dsh plugin add` 拒绝、
或让 profile 启动时禁用插件的风险，而本次是 link 模式增量交付，不经过 `add`。
**裁定**：本轮不加，登记为遗留项交用户决定。

### Q-03 大纲存储：新增独立 store，不复用 `chapters`
大纲节点与章节是「一对多可选关联」关系（一个章节可对应一个大纲节点，大纲节点也可暂不绑章节），
塞进 `chapters` 会污染既有章节记录与导出/备份/回收站逻辑。
**裁定**：新增 IDB store `outlines`（keyPath `id`，index `byNovelId`），DB 版本号 +1 并做
`onupgradeneeded` 增量建表；备份/恢复/回收站按既有 store 清单同步纳入。

### Q-04 人物日志：扩展既有 `lore`（kind='character'），不新建 store
`lore` 已是「按书存的设定集（人物/地点/道具/随手设定）」，人物已存在。新建 store 会与它重复。
**裁定**：在 `lore` 记录上新增**可选**字段 `journal: JournalEntry[]`；`cleanLore` 增量保留该字段，
对既有记录（无 `journal`）读为 `[]`，不改任何既有字段语义。

### Q-05 打分结果落盘位置：挂在 version 记录上
用户要「给**选定版本**的章节稿打分」→ 分数必须跟着版本走，版本被删则分数同删。
**裁定**：在 `versions` 记录上新增可选字段 `score`（明文元数据，与加密的 `content` 并存）。
不新增 store。

### Q-06 朗读控制的暂停语义
system 引擎（`speechSynthesis`）的 `pause()/resume()` 在 Chromium 上有已知卡死缺陷。
**裁定**：双轨——优先 `pause()/resume()`（不丢进度）；`speakRef` 记录 `pausedAt` 段下标；
继续时若引擎不支持 resume 或暂停已超 10 分钟，则从 `pausedAt` 段重念。remote 引擎（复用 `Audio`）
直接 `pause()/play()`。**联调必须实测两条引擎路径。**

### Q-07 「从头开始读」的范围
现有 `startSpeakHere` 是「从当前页第一段念起」。新增「从头读」= 从**整本书**第一段
（`speechParagraphs()[0]`）念起。两者并存，语义不同，不改现有行为。

### Q-08 不引入任何新依赖、不改构建链
Host 继续只用 Node 内置模块；Client 继续只用宿主提供的 React；不新增 npm 依赖、不改
`scripts/build-client.mjs` 的拼接规则。

### Q-09 大纲形态 = 思维导图画布（用户 2026-12-09 追加要求，覆盖 §3 F1-a 的呈现描述）
用户原话：「大纲的设计要像思维导图似的那种」。**裁定**：
- 数据仍是 `parentId` 树，但**深度不限于两级**（任意深度 n 叉树）
- `outlines` 记录新增可选字段 `collapsed: boolean`（默认 false），**折叠状态落盘**，刷新后保持
- 呈现为**思维导图画布**：中心主题节点 = 书名，向右展开多级分支；节点为圆角卡片，宽度按文本自适应，
  同层按深度对齐；父子之间贝塞尔曲线连接；子树可折叠
- 画布交互：滚轮缩放（以指针为中心，0.4–2.0，初始自适应居中）、中键或按住空白处拖拽平移、
  双击节点进入标题编辑、拖拽节点改变父子关系与同级顺序
- **必须正确处理**：`setPointerCapture`（画布外松手不再跟随）；Esc 在标题输入框里**不能**关掉整个对话框
- 性能：200+ 节点不卡（不得逐节点 `useEffect`，单层 SVG/DOM 渲染）
- 右侧固定「节点详情」面板：摘要 / 绑定·解绑章节 / 一键生成章节 / 删除节点 —— 与既有 `.nw-lore`
  的左右两栏骨架一致
- **不做列表视图**：思维导图是唯一视图，避免双份界面与状态不一致
- 与章节关联的三种状态不变（未绑定 / 已绑定 / 绑定的章节已删除）；孤儿绑定在画布上显式标注且可解绑
- 数据不变量：拖拽改父节点时**禁止把节点拖进自己的子树**（防成环），由契约写死

### Q-10 零依赖自研布局算法
**不得引入 d3 / cytoscape / js-mind / antv-xmind 等任何第三方库**（沿用 Q-08）。
布局算法、曲线连线、缩放平移、拖拽全部自研。

---

## 3. 功能范围（三项，逐条可验）

### F1 大纲 + 人物日志

**F1-a 书籍大纲（思维导图画布，见 Q-09 / Q-10）**
- 新增 IDB store `outlines`：`{ id, novelId, parentId: string|null, chapterId: string|null, title, summary, order, collapsed, createdAt, updatedAt }`
- **任意深度** n 叉树；思维导图画布为唯一视图
- **与书籍关联**：`novelId` 必填；一本书一份大纲树；中心主题节点显示书名
- **与章节关联**：`chapterId` 可空。绑定后：① 节点显示对应章节标题与字数；② 可一键跳到该章；③ 未绑定节点可一键「生成章节」（用大纲标题+摘要建章）
- 入口：书架（shelf）书籍行菜单，与既有「设定集」同级
- 状态覆盖：空态（未建大纲）、加载态、保存失败错误态、章节已删除时的孤儿绑定态（显式标注「章节已删除」并可解绑）

**F1-b 人物日志**
- `lore` 记录新增 `journal: [{ id, at: epochMs, chapterId: string|null, text, createdAt, updatedAt }]`
- 仅 `kind === 'character'` 的人物显示日志区；其他 kind 不显示（不改动既有形态）
- 日志按时间**倒序**排列；可新增 / 编辑 / 删除；每条可关联章节（可空）
- 与章节关联：关联后显示章节标题，可跳转；章节被删则显示「章节已删除」
- 状态覆盖：空态、加载态、保存失败错误态

### F2 AI 给选定版本的章节稿打分

- 入口：完稿/版本抽屉（`89-folio.js` 的 `FolioDrawer` 行操作 + `FolioPreview` 操作区）新增「AI 打分」
- 流程：选定版本 → 客户端 `NW.db.getVersion(id)` 解密正文 → `NW.ai.score({...})` → Host `score` 路由 → `lib/ai.js` 新增 `scoreChapter(ctx, {...})`（复用既有 `chatOnce`，要求严格 JSON）→ 返回结构化评分 → 落盘到该 version 的 `score` 字段 → UI 展示
- 评分结构（契约 v1 冻结）：总分 + 6 维度分 + 每维一句评语 + 总评 + 3 条改进建议
- 状态覆盖：未打分态、请求中（进度/可取消）、模型返回空（`empty-model`）、模型不可用、JSON 解析失败、已打分（可重算覆盖）
- **必须真实调用模型**：不得用本地启发式伪造分数

### F3 阅读页朗读播放控制

- 在 `.nw-read-speakbar` 内，朗读进行中或已暂停时展开控制组：
  `从头读` / `上一段` / `暂停·继续` / `下一段` /（既有喇叭按钮 = 开始·停止）
- 现有喇叭按钮语义**不变**（开始 / 停止）
- 前进/后退 = 跳到下一段 / 上一段并立即重念（跨页自动翻页）
- 从头读 = 从整本书第一段念起
- 暂停 = 见 Q-06
- 状态覆盖：未朗读（控制组不出现）、朗读中、已暂停、朗读出错（既有 `speakError` 通道）、读到书末自动停止
- 切换语速/音色时既有「重念当前段」行为不变

---

## 4. 视觉基线

**视觉真源**：本项目**无外部设计稿**（用户明确授权自行设计）。视觉真源 = 现有插件自身已渲染的界面，
即「与既有界面同源」为唯一判据：

| 维度 | 基线要求 |
|---|---|
| 布局 | 新对话框沿用既有对话框骨架（`95-dialogs.js` 的 modal + 左右两栏，参照 `.nw-lore` 的 `280px 1fr` 栅格）；朗读控制组并入既有 `.nw-read-speakbar`（`inline-flex`，`gap:2px`），不新增顶栏/底栏 |
| 配色 | **只使用既有 CSS 变量**（`--nw-brand` / `--nw-fg` / `--nw-fg-soft` / `--nw-line` / `--nw-surface-2` / `--nw-sunken` / `--nw-ok` / `--nw-warn` / `--nw-danger` 及 `--dsw-alias-*`）；**禁止新增颜色字面量**；明暗主题与 4 套阅读主题下均须正常 |
| 组件样式 | 沿用既有 `NW.ui.*` 原语与既有类名体系（`.nw-btn` / `.nw-input` / `.nw-textarea` / `.nw-chip` / `.nw-dock-btn` / `.nw-read-bar-btn` / `.nw-folio-act`）；字号字重、圆角、描边、阴影一律取既有值；图标只用 `NW.icon(name)` 既有图标集 |
| 交互细节 | 沿用既有手势约定：浮层「点别处 / Esc 收起」；确认弹窗用 `NW.ui.confirm`；提示用 `NW.ui.toast`；按钮禁用一律走既有「可点但说明原因」约定（`data-blocked` + `aria-disabled` + title 说明），**禁止静默 disabled**；动效沿用既有 `--nw-ease` / `--nw-ease-pop`，并尊重「减少动态效果」 |

**禁止项**：新增依赖、引入组件库/Tailwind、写死颜色、改动既有类名的既有规则、触碰 `document.body`、创建 iframe。

---

## 5. 必须产出的工具清单（Phase 4 前置卡，逐项核对）

| 工具 | 负责 | 路径 |
|---|---|---|
| 基线与治理文档 | 主理人 | `docs/BASELINE-R241.md`（本文件）、`docs/LEAD-RULINGS.md`（Q-01..Q-08 已含于本文件 §2）、`docs/DIFFERENCES-R241.md` |
| 契约冻结版 | 后端产出 / 联调冻结 | `docs/CONTRACT-R241.md` |
| token 映射表 | 前端 | `docs/nw-tokens-R241.md`（新 UI 用到的既有变量清单 + 引用处） |
| L1 离线自检 | 后端交付 / 联调执行 | `scripts/verify-r241-host.mjs`（对新增 `score` 路由做 envelope 与 schema 核对，PASS/FAIL/BLOCKED 三态） |
| L2 主干 selftest | 联调 | `scripts/verify-r241-score.mjs`（打桩 llm，跑「取版本→打分→落盘→读回」全链，数值断言） |
| L3 真实宿主探针 | 联调 | `scripts/verify-r241-ui.mjs`（真实宿主 + 真实鼠标键盘，覆盖三项功能主流程与错误态，零 pageerror） |
| 回归门禁 | 联调 | `node scripts/verify-all.mjs` 全绿（既有 40+ 验收脚本不得出现新增 FAIL） |
| 包清单审计 | 联调 | 调用包内 `skills/dsh-delivery-spec/scripts/audit-bundle.mjs <plugin-dir>`，FAIL=0 |
| 安装/回滚记录 | 联调 | link 模式：记录符号链接 + lockfile + bundles 三项核对结果；回滚 = `git checkout` 源码 + 重建 |
| 视觉证据 | 前端提供 / 联调归档 | `docs/evidence/r241/`（三项功能各状态截图） |
| 证据链校验 | 联调 | 调用包内 `scripts/check-evidence.mjs <报告>` |

---

## 6. 交付门禁（本轮）

- [ ] 三项功能逐条有实现，主干数据**真实落盘并读回一致**
- [ ] 契约 `CONTRACT-R241.md` 有版本号与字段映射表，前后端一致
- [ ] 视觉四维度逐项 PASS + 证据；新 UI 只用既有 token
- [ ] 成功 / 加载 / 错误 / 空态 / 边界均有覆盖；每个可见控件有真实行为，禁用显式标注
- [ ] 工具清单全部产出，四个自检脚本输出已归档且 FAIL=0
- [ ] `npm run build` 退出码 0，`client/client.js` 重新生成且产物哈希已记录
- [ ] desktop 通道：符号链接 / bundles / lockfile 三项静态核对 PASS；`--dump-config` 被 Electron 独占拒绝 → 登记 **N/A 并保留原始拒绝信息**
- [ ] 宿主重启后插件正常加载、无报错；L1/L2/L3 齐全，L3 零 pageerror
- [ ] **既有功能零回归**：`verify-all.mjs` 无新增 FAIL
- [ ] 每条 PASS 附证据链四问（dsh 版本 / 产物 sha256 / 时间 / 原始日志路径）
- [ ] 回滚方式已验证；遗留项已列明并取得用户确认
