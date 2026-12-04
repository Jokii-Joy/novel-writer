# novel-writer 全量 Bug 审计（v1.9.0 / R226）

> **R227 更新（2026-11-26）**：按用户要求只处理「写作与阅读自己的稿子」相关项，已修复 A11、A1、A6、B50、B9、目录交互组（B27/B30/B31/B32/B33）与 B28，并补了 `verify-typeset` 及相应回归断言。其余条目保留原状；投稿、邮件、导入导出、LAN、期刊、库镜像等本轮未动。修复说明见 `docs/CHANGELOG.md` 的 R227 条。
>
> **R228 更新（2026-11-27）**：主题半小时轮换的三个根因（「上次换主题时刻」只写 localStorage，换端口即丢；visibilitychange 与 focus 双触发、seed/补换后不 arm；`applySettings` 用整份旧快照覆盖，轮换被并发设置回滚）已修复；摸鱼模式的宿主从最小化改为后台运行（Electron `hide()`、PowerShell `SW_HIDE`），点 DSH 托盘召回。详见 `docs/CHANGELOG.md` 的 R228 条。

审计对象：`C:\Users\17737\Desktop\dsh\编码区\novel-writer`（package.json `1.9.0`，CHANGELOG 最新 R226）。
审计日期：2026-11-26。
范围：`client/src/*`（界面、编辑器、阅读器、书架、对话框、建议栏、数据层、IO、主题/响应式）与 `index.js`、`lib/*`（路由、库/期刊、SMTP/IMAP、LAN、导入导出、DOCX/EPUB/PDF/ZIP）。
方法：逐文件走查 + 定向局部读 + `grep` 调用点核对 + 可执行复现（`.repro-audit.mjs`、`node -e` 正则实测）。既有静态测试 `scripts/verify-*.mjs` 全部通过，因此本报告只列行为/逻辑缺陷，不重复静态字符串测试能覆盖的内容。

标记说明：
- **已验证**：代码路径逐行核对，或用脚本/正则实测过。
- **静态推断**：代码事实确定，但完整触发需要特定环境/交互，未实机复现。
- 行号基于 R226 工作区当前文件。

---

## 0. 结论摘要

共 58 条，去重后按严重度：

| 级别 | 数量 | 说明 |
| --- | --- | --- |
| P0 严重 | 11 | 数据损坏/丢失、错误内容输出、核心功能失效、无法停止的副作用 |
| P1 中等 | 30 | 明确可复现的界面/交互/一致性问题，或低概率但后果重的数据问题 |
| P2 轻微 | 17 | 无障碍、主题细节、窄触发、潜在缺陷 |

最高优先级修复顺序建议：
1. **A1** 全书搜索 jumpTo 残留（切章即触发，最容易被用户撞到）
2. **A2 / A3** 导出与投稿的“目标错位”（会产出错误文件、发错信）
3. **A10 / A11** 密码清除失败仍继续、保存失败切章丢字（数据不可逆）
4. **A6 / A7** 排版改写数字正文、GBK 导入乱码（静默污染正文）
5. **A5** 在线朗读无法停止
6. **A8 / A9** DOCX 封面损坏、EPUB 整章丢失（导出/导入文件不可用）
7. **A4** 建议“接受”失败仍锁卡（丢修订）

---

## 1. P0 严重

### A1. 全书搜索的 `jumpTo` 永不清理，之后每次切章都会重放旧跳转

- 位置：`client/src/90-app.js:1338`（state）、`client/src/90-app.js:3101-3106`（唯一写入）、`client/src/90-app.js:5494`（透传）、`client/src/60-editor.js:5102-5137`（消费）
- 触发：任意一次「全书搜索 → 点结果」之后，再打开任何章节（包括回到同一章重新挂载）。
- 现象：编辑器把上一轮的 `offset` 设为选区、滚动到该处，并把上一轮的 `query` 灌进查找条、弹出查找框、聚焦正文。用户只是切章，却“自动跳到某处 + 查找条自己弹出来”。
- 根因：
  - `setJumpTo({nonce, chapterId, offset, query})` 是唯一写入，全文件没有任何 `setJumpTo(null)`。
  - App 无条件把 `jumpTo` 传给编辑器（5494），不校验章 id。
  - 编辑器以 `key: String(chapter.id)` 挂载（5464），每次切章都是新实例；`60-editor.js:5102` 的 effect 只判断 `nonce != null`，**没有** `jumpTo.chapterId === chapterId` 校验。
- 修法：App 传 prop 前限定 `String(jumpTo.chapterId) === String(chapter.id) ? jumpTo : null`；跳转消费后清空；编辑器 effect 内再校验一次章 id。
- 置信度：**已验证**（grep 仅 4 处命中：1338、3101、5494 与注释）。

### A2. 从书架导出“非当前书”时，实际导出的是当前打开的另一本书

- 位置：`client/src/95-dialogs.js:998-1007`、`1037`、`1105-1110`；`client/src/90-app.js:4650-4695`；入口 `client/src/50-shelf.js:1324-1337`、`1710-1714`；`client/src/90-app.js:5083`、`5330`
- 触发：书架上对 B 书点「⋯ → 导出」，而当前活动书是 A。
- 现象：导出面板标题、正文、文件名都是 A；B 的导出结果与 B 无关。章节级导出会去 A 的章节表找 B 的章节 id，找不到时 toast「找不到要导出的章节」并停在面板。
- 根因：面板把 novel 范围的 target 重写成 `{kind:'novel', id: String(p.novel.id)}`，`p.novel` 是当前活动书；`exportNow` 又只按 `activeNovelId` 取书，并丢弃 novel target 的 id（只接受 chapter target）。
- 修法：novel 分支使用 `requested.id` 解析书；`exportNow` 支持 target.id；面板在 `p.novel.id !== target.id` 时先切书或禁用。
- 置信度：**已验证**。

### A3. 投稿生成失败后页脚仍出现可点的“确认投稿”，会把上一家期刊的信发出去

- 位置：`client/src/95-dialogs.js:3747-3758`（discardPrepared）、`3760-3787`（切刊/重生成）、`4705-4735`（页脚）、`3821-3851`（doSend）
- 触发：在第 3 步换一家期刊 → 重新生成失败（模型报错/网络失败）→ 页脚仍可点“确认投稿”。
- 现象：用上一家期刊的 subject/body/附件和收件人发出；记录却写成当前期刊，界面只显示生成错误、不显示发送错误。
- 根因：
  - `discardPrepared` 只清 prepared/sent/sendError/prepareError，不清 subject/body/toDraft/attachRows。
  - `prepareError` 为真时页脚走 else 分支，step===3 无条件渲染“确认投稿”，disabled 条件不含 `!prepared || prepareError`。
  - `doSend` 不校验 `prepared`，直接用残留字段。
- 修法：`discardPrepared` 一并清四组字段；按钮条件加 `!prepared || prepareError`；prepareError 分支同时渲染 sendError。
- 置信度：**已验证**。

### A4. “接受”修订失败被当成成功：卡片锁在“已接受”，DB 无记录

- 位置：`client/src/92-advice.js:1242`、`1259`、`392`；`client/src/90-app.js:3512-3546`
- 触发：点“接受”时：等待期间切章、`NW.db.createRevision` 缺失、IndexedDB 写失败、组件已卸载。
- 现象：卡片立刻显示“已接受”且无法再操作，但「已接收」区没有记录；前两条路径连 toast 都没有。
- 根因：`acceptItem` 先 `setDecided('accepted')`，之后只在 `row && row.id` 时才 `dropItem`；`acceptRevision` 至少 5 条 null 返回路径，调用方未回滚。
- 修法：`row` 无效时回滚 `decided`、恢复 `canDecide`，并 toast 明确失败。
- 置信度：**已验证**。

### A5. 在线朗读中关闭阅读页，声音继续念且无法停止

- 位置：`client/src/62-read.js:2352-2357`（卸载清理）、`2455-2545`（speakRemote）、`2408-2436`（dropAudio/stopSpeak）
- 触发：朗读引擎选 edge/baidu/api，开始朗读后按 Esc / 点关闭离开阅读页。
- 现象：声音继续，且 `onended → play(at+1)` 会一直念到书末；回到写作页没有任何 UI 能停，只能刷新或等它念完。同时持续消耗 TTS 接口。
- 根因：卸载 cleanup 只调 `speechSynthesis.cancel()`；在线引擎复用 `Audio` 元素，只有 `stopSpeak` 会 `dropAudio()` 并 `gen += 1`，卸载时没有调用。`gen` 不变，播放链继续。
- 修法：卸载时 `speakRef.current.gen += 1; speakRef.current.list = []; dropAudio();`，再取消系统语音。
- 置信度：**已验证**（play 链的 gen 守卫与卸载清理已逐行核对）。

### A6. 排版把“数字开头”的普通正文改写成章节标题，正文被静默篡改

- 位置：`client/src/20-format.js:242`（HEADING_BODY_RE）、`261-263`、`340-341`（typeset 调用）、`271-275`（isHeadingLine）
- 触发：章节正文有以「数字 + `.`/`、`」开头的段落，然后执行「排版 / 段落整理」。
- 现象（`node` 实测）：
  - `1.5倍的差距让他愣住了。` → `第一章 5倍的差距让他愣住了。`
  - `3.14 是圆周率。` → `第三章 14 是圆周率。`
  - `2023.11 我开始写作` → `第两千零二十三章 11 我开始写作`
  - `5. 他推门进来。` → `第五章 他推门进来。`
  小数点被吃掉、行首被插入“第X章”，且被当标题跳过缩进；编辑记录只显示“规则命中 N 处”，用户很难发现。
- 根因：`HEADING_BODY_RE` 的数字分支 `([0-9]{1,4})\s*[、.．]\s*(.*)` 没有排除小数/日期，`isHeadingLine` 又只用 `CHAPTER_RE` 判断（同样匹配 `1.5`）。
- 修法：数字分支加负向断言，排除 `数字.数字` 形态（并要求分隔符后非数字）；或只在“块首行且长度短”时才改写。
- 置信度：**已验证**（正则实测）。

### A7. GBK/GB18030 编码的 txt/md 导入后整篇乱码并直接入库

- 位置：`client/src/30-io.js:139-158`；调用 `client/src/90-app.js:4788`
- 触发：导入 Windows 记事本或国内写作软件保存的 GBK/GB18030 中文 txt/md。
- 现象：非法字节静默变成 U+FFFD，分章按乱码切，乱码正文立刻写入 IndexedDB；应用内无法恢复原稿，只能外部转码后重导。
- 根因：`file.text()` 与 `FileReader.readAsText(file, 'utf-8')` 两条路径都硬编码 UTF-8，全仓没有编码嗅探。
- 修法：读 ArrayBuffer，先 `new TextDecoder('utf-8',{fatal:true})` 试解，失败再 `gb18030`；并对替换字符占比做二次校验。
- 置信度：**已验证**（机制确定；“GBK txt 仍常见”为经验判断）。

### A8. DOCX 的 JPEG/GIF 封面被写成 `cover.png` 且未登记 content-type，Word 报文件损坏

- 位置：`lib/docx.js:319-329`（detectImageKind/imageExtFor）、`471`（content types）、`176`（rels 固定 `media/cover.png`）、`483`（部件名固定 `word/media/cover.png`）；触发 `client/src/95-dialogs.js:1136-1146`
- 触发：封面选 JPEG 或 GIF（手机照片默认就是 JPEG），导出 DOCX。
- 现象（`.repro-audit.mjs` 实测）：包内是 `word/media/cover.png`，但 `[Content_Types].xml` 只声明 `<Default Extension="jpg" .../>`，没有 png；rels 也指向 `cover.png`。Word/WPS 打开时提示“内容有问题/需要修复”，封面丢失；PDF 转换可能直接失败。PNG 封面正常。
- 根因：部件名与 rels 写死 `.png`，content-type 却按检测到的真实扩展名登记；两者在 JPEG/GIF 时不一致。
- 修法：部件名改用 `cover.${ext}`，并把同一 ext 传给 rels/content-types。
- 置信度：**已验证**（解包实测）。

### A9. EPUB 解析只认 `<p>`，用 `<div>`/`<br>` 排版的章节整章丢失，导入后成空书

- 位置：`lib/epub.js:467-493`（paraRe）、`524-532`（hasBody/标题判定）；`lib/import-parse.js:353-359`（空章回落）
- 触发：导入 XHTML 正文由 `<div>…</div>` 或纯 `<br>` 换行、没有 `<p>` 的 EPUB（不少转换工具/网文导出会这样）。
- 现象（`.repro-audit.mjs` 实测）：`<body><div>第一段</div><div>第二段<br/>第三行</div></body>` → `chapters: []`；导入端回落成一个空章，UI 提示成功但书是空的。
- 根因：段落正则只匹配 `<p>`；标题为空且段落为空时 `chapterTitle=''` 直接 `continue`，连 `<title>` 都不看。
- 修法：以块级元素（p/div/li/h1-h6）为段落单位，或在没有任何 `<p>` 时把 body 文本按 `<br>` 切分兜底。
- 置信度：**已验证**。

### A10. 清除/更换密码时 `decryptAll()` 失败仍继续，残留密文永久打不开

- 位置：`client/src/10-db.js:483-513`；调用 `client/src/95-dialogs.js:2040-2052`（改密）、`2078-2087`（清除）
- 触发：某行密文损坏/旧 key，或解密后 `writeBatch` 失败（配额、连接失效）。
- 现象：`decryptAll` 把任何失败折叠成返回 0/部分条数；调用方完全不检查，照样 `clearPassword` / `changePassword`、`applySettings({encryption:false})`，并 toast「密码已清除」。失败行仍是旧 key 密文，但旧 key 已被丢弃 → 永久无法解密。
- 根因：失败与“没有数据”共用返回值 0，且调用方没有校验。
- 修法：返回 `{done, failed}`；`failed > 0` 时中止清/换密码并明确告知。
- 置信度：**已验证**。

### A11. 保存失败 + 立即切章 = 旧章未保存文字丢失（flush 不 await，错误被吞）

- 位置：`client/src/60-editor.js:4947-4954`（切章 effect）、`2972-3051`（commitSave 失败分支）、`90-app.js:2688-2703`（flushEditor 吞错）、`3049-3081`（selectChapter）
- 触发：IndexedDB 配额满/写失败时切章（或关闭/切换视图）。
- 现象：旧章未保存的文字被新章正文覆盖；`commitSave` 失败只把 `lastSavedRef=null; dirty=true`，但那时 `ta.value` 已换成新章。`writeDraftNow` 只在 beforeunload 触发，且加密开启时直接跳过 → 没有兜底草稿。
- 根因：
  - `if (prevId != null && dirtyRef.current) flushNow();` 返回的 Promise 没有被 await，紧接着就替换正文。
  - App 的 `flushEditor` 对 `api.flush()` 与 `pendingSaveRef` 都 `.catch(()=>{})`，失败不阻断切章。
- 修法：切章 effect 里 await flush；失败时中止切章并提示；`flushEditor` 不吞错。
- 置信度：**已验证**（需构造写失败，代码路径确定）。

---

## 2. P1 中等

### 数据层

#### B1. `dump()` 用吞错的 `readAll()`，备份里出现空数组；恢复时被当成“故意清空”

- 位置：`client/src/10-db.js:309-321`（readAll `.catch(()=>[])`）、`2008-2011`（dump）、`2053-2077`（planRestore）、`replaceAll`
- 触发：导出备份时某 store 读取失败（连接失效/事务失败），随后用该备份恢复。
- 后果：`Array.isArray([])` 为真 → 恢复执行 clear，本地该 store 被清空。
- 修法：dump 使用不吞错的读取；备份里标 partial，恢复时拒绝或提示。
- 置信度：**已验证**。

#### B2. 锁定态 `saveChapterContentUnlocked` 静默 return，UI 把丢弃当已保存

- 位置：`client/src/10-db.js:1095-1105`（warn 后 return）、`1136-1145`（同函数明确写“写失败必须 throw”）
- 触发：`lock()` 后编辑器卸载/flush（注释 1088-1093 自认存在）。
- 后果：未保存文字被静默丢弃，切章即丢。
- 修法：throw 或返回 `skipped`，让 saveChapter 置错误态。
- 置信度：**已验证**。

#### B3. 删除/恢复路径丢弃 `writeBatch` 的 false，UI 报删除成功但数据仍在

- 位置：`client/src/10-db.js:692-695`（deleteNovel）、`1067-1073`（deleteChapter）、`1421-1423`（restoreTrash）、`1426-1427`（emptyTrash）、`1364-1365`（撤销找不到行静默返回）
- 触发：事务回滚/写失败。
- 后果：接口照常返回 trash id，App 弹「已删除 · 撤销」；点撤销找不到 trash 行，内容其实还在盘上。
- 修法：`if (!ok) throw`，与 saveChapterContent 一致。
- 置信度：**已验证**。

#### B4. `setPassword` 忽略宿主冗余副本写入失败，却报“密码已设置”

- 位置：`client/src/15-crypto.js:265`、`39-51`（pushMeta 只返回 false）；调用 `client/src/95-dialogs.js:2047-2052`
- 触发：宿主 io 不可用/写失败。
- 后果：密码本身可用，但 R80 的宿主副本没有建立；localStorage 被清后密文不可解，而 UI 报成功。
- 修法：pushMeta false 时抛错或显式告警。
- 置信度：**已验证**。

#### B5. 加密开启但 key 冷时 `sealContent` 回退明文；`saveVersion` 没有 keyCold 守卫

- 位置：`client/src/10-db.js:413-423`、`saveVersion 1158-1169`；对照守卫 `1095/1112`
- 触发：写盘跨越 `lock()`，或其他标签页已锁定。
- 后果：版本快照以明文落库，设置仍标“加密”；`encryptAll` 遇锁定返回 0，无人察觉。
- 缓解：`doLock`（`90-app.js:4084-4106`）正常顺序是 flush→snapshot→encryptAll→lock，常规路径不触发。
- 修法：加密已启用但 key 不可用时抛错，不落明文。
- 置信度：**静态推断**（代码路径确定，触发需跨锁写盘）。

#### B6. 导入分章把小数/编号行误判为章节标题，正文从中间被切开

- 位置：`client/src/20-format.js:16`（CHAPTER_RE）、`666-667`（autoChapterSplit）
- 触发：导入含 `1.5倍的差距…`、`3.14 是圆周率`、`100.5元`、`2023.11 我开始写作` 的 txt。
- 现象（实测这 4 行全部 `test → true`）：该行成章标题，上一章在此截断，目录出现「1.5倍的差距…」假章节。
- 修法：与 A6 同源，数字分支排除小数/日期；两处同步改。
- 置信度：**已验证**。

#### B7. `export.all` 全内存 + base64，几十本书时峰值数倍，可能 OOM

- 位置：`lib/routes.js:747-789`（752 `files={}`、768 收集 bytes、781 `zipSync`、785 base64）；`lib/zip.js:128`（level 9）、`191`（再 concat 整包）
- 触发：一次导出整个书库。
- 后果：书库数十 MB → 峰值数倍内存；大库导出失败/卡顿。
- 修法：流式 zip 或临时文件，避免 base64 与整包 concat。
- 置信度：**已验证**（代码路径）。

#### B8. ZIP 解压没有“总量”预算，小压缩包可膨胀到数十 GB

- 位置：`lib/zip.js:30`（MAX_ENTRIES）、`32`（单条目 256MB）、`338-339`（只按单条目 cap）、`349`（全部累积）；`lib/routes.js:630-641`、`32`（请求体 64MB）
- 触发：构造多条目高压缩比 zip（约 48MB 输入）。
- 后果：内存/磁盘 DoS，进程可能被 OOM。
- 修法：累计解压字节上限，超过即中止；限制条目数与总比。
- 置信度：**已验证**。

#### B9. 阅读器面板的字体/行距/栏数设置只改 React state，重启后丢失

- 位置：`client/src/62-read.js:3968-3972`（注释称 App 合并持久化）、`4583/4597`（readFontFamily）、`4646`（readLineHeight）、`4662/4673`（readColumns）；`client/src/90-app.js:5696`（`onReadSetting` 只 `setSettings`）
- 触发：在阅读设置里改字体/行距/栏数，退出应用重开。
- 后果：全部回默认；同时注释与实现不一致。
- 根因：`onReadSetting` 没有调用 `NW.db.saveSettings`，全文件也没有监听 settings 变化的统一持久化 effect（`saveSettings` 仅 6 处，均为特定场景）。
- 修法：`onReadSetting` 里 `applySettings(patch)` 或 debounce 保存。
- 置信度：**已验证**（grep 确认）。

#### B10. `applySettings` 用整份快照覆盖，存在旧响应盖新补丁

- 位置：`client/src/90-app.js:4067-4081`
- 触发：两个 `applySettings` 并发（设置面板保存 + 半小时主题轮换）。
- 后果：先发出、后返回的旧快照把新补丁回滚（如主题回跳）。
- 修法：成功后只合并本次 patch，或用请求序号丢弃过期响应。
- 置信度：**静态推断**（窄触发）。

### 对话框 / 投稿 / 导出

#### B11. 切换小说后 `workRows` 不清空，可拿上一本书的稿件准备投稿

- 位置：`client/src/95-dialogs.js:3470-3490`、`3644`、`3927-3945`、`3969-3973`
- 触发：第 1 步换书后，在新书稿件收集完成前点“下一步”。
- 后果：旧书章节配新书标题生成投稿信/附件。
- 修法：novelId 变化先 `setWorkRows(null)`；next 加 `!workBusy`；准备前强制重收集。
- 置信度：**已验证**。

#### B12. 邮件正文被清空后仍可发送

- 位置：`client/src/95-dialogs.js:3821-3828`、`3839-3843`；`lib/routes.js:2823`
- 触发：第 3 步清空正文后点确认投稿。
- 后果：发出空正文邮件；服务端只给 subject 兜底，body 无校验。
- 修法：doSend 校验 `body.trim()`，按钮 disabled 同步。
- 置信度：**已验证**。

#### B13. 选“（未选择）”会被推荐结果立刻改回去，并触发重新生成

- 位置：`client/src/95-dialogs.js:3770-3779`、`4415`
- 触发：第 3 步把期刊清空为“（未选择）”。
- 后果：立刻回选第一项，且选中变化触发 discardPrepared + 再次生成（耗模型调用）。
- 修法：用 ref 记录“已自动选过”，只在首次进入第 3 步自动选。
- 置信度：**已验证**。

#### B14. 投稿附件无类型/大小/数量限制，整文件读 base64

- 位置：`client/src/95-dialogs.js:3341-3365`；`lib/routes.js:2813-2821`
- 触发：添加任意大文件/任意类型。
- 后果：内存 ×1.33，超 SMTP 限制时到最后发送阶段才报错；宿主不校验类型/大小。
- 修法：accept 限定类型，读前检查 `file.size`（如 20MB）与数量。
- 置信度：**已验证**。

#### B15. 附件仍在读取时可点“确认投稿”，失败文件被静默丢弃

- 位置：`client/src/95-dialogs.js:3351`（`if (!base64) continue`）、`3359-3364`、`4544`（只禁用添加按钮）、`4730`（发送按钮不含 attachBusy）
- 触发：添加大附件后立刻点发送。
- 后果：漏发且无提示。
- 修法：发送 disabled 加 `!!attachBusy`；累计失败文件名统一 toast。
- 置信度：**已验证**。

#### B16. 期刊推荐忽略用户在第 1 步选的体裁

- 位置：`client/src/95-dialogs.js:3510-3515`、`3533`、`3544`
- 触发：第 1 步选“科幻”等体裁后看推荐。
- 后果：推荐按字数推导的体裁，与实际不符；依赖只有 `[workRows]`，改体裁不重算；第 3 步解析邮箱又用 `genre || suggestGenreOf(...)`，口径不一致。
- 修法：请求体用 `genre || suggestGenreOf(count)`，依赖加 genre。
- 置信度：**已验证**。

#### B17. 设置/清除密码后，隐私页的“自动锁定/加密”开关显示旧状态

- 位置：`client/src/95-dialogs.js:1813-1817`、`2049`、`2084`、`2694`、`2707`
- 触发：设密码或清密码后回到隐私页（不重开面板）。
- 后果：设完仍显示关，清完仍显示开。
- 根因：宿主分支的 `applySettings` 直接 `return p.onSettings(patch)`，不 `setDraft`。
- 修法：两个分支都合并 patch 到 draft。
- 置信度：**已验证**。

#### B18. 改/清密码时先 `decryptAll()`，后续失败不回滚 → 明文落盘但界面仍标加密

- 位置：`client/src/95-dialogs.js:2040-2052`、`2078-2087`
- 触发：`changePassword`/`clearPassword` 抛错或返回 false（含 setPassword 写入新 verifier 后 pushMeta 失败）。
- 后果：库保持明文，`lockEnabled/encryption` 仍 true，徽标称“加密”。
- 修法：失败分支用旧 key `encryptAll()` 回封，或 try/finally 统一 re-seal。
- 置信度：**静态推断**（失败分支确定，需构造密码层失败）。

#### B19. 投稿页设置项每次改动都落盘，滑杆每个 input 事件写一次

- 位置：`client/src/95-dialogs.js:1752-1756`
- 触发：拖动设置滑杆。
- 后果：高频写设置；失败时 draft 显示新值、磁盘未存，重开“变回去”。注意 `applySettings` 内部有 try/catch，不是未捕获 rejection。
- 修法：debounce 或只在 change/关闭时提交。
- 置信度：**已验证**。

### 建议 / 修订

#### B20. 先“替换”再“接受/拒绝”，撤销入口随卡片消失，正文停在改后文本

- 位置：`client/src/92-advice.js:1427-1431`、`1436-1456`、`1259-1262`、`1278-1285`、`1782`；`client/src/90-app.js:3549`
- 触发：点“替换”后再接受或拒绝该条。
- 后果：toast 说“可以撤销”，但撤销按钮只在卡片内；卡片消失后无法撤；`removeRevision` 只删 DB 行，不还原正文。
- 修法：dropItem 前保留“撤销替换”入口，或把撤销迁到已接收行。
- 置信度：**已验证**。

#### B21. Unary 修订请求没有 AbortSignal，关面板/切章后仍计费，失败还会弹“换个模型”

- 位置：`client/src/92-advice.js:922-931`、`2142-2150`、`776-790`；`client/src/30-io.js:484-499`、`516-532`、`1025-1170`
- 触发：非流式回退路径发起请求后关闭面板/切章。
- 后果：请求继续消耗 token；失败后 `askModelForRetry` 仍弹窗。
- 修法：透传 signal；aborted 时跳过重试弹窗。
- 置信度：**已验证**（函数签名与调用均无 signal）。

#### B22. 建议定位永远取第一处匹配：同句出现 ≥2 次且偏移漂移时，高亮/替换/入库指错

- 位置：`client/src/92-advice.js:1419`、`2244`；`client/src/90-app.js:3523`
- 触发：建议针对的句子在正文出现两次，且保存的 s/e 与当前文本不再严格对齐。
- 后果：替换/高亮/入库落到第一处；撤销又因 `slice!==after` 拒绝。
- 修法：记录并校验上下文（前后各 N 字），用最近匹配。
- 置信度：**已验证**（兜底分支）。

#### B23. 手机宽度下建议栏 300px 最小宽反超 42%，正文只剩约 90px

- 位置：`client/src/98b-responsive.js:65`、`client/src/90-app.js:215`
- 触发：viewer 宽度 <714px 时打开建议栏。
- 后果：`min-width:300px` 恒定胜出；paper 从 422px 被压到约 90px，正文几乎不可读。
- 修法：断点里补 `min-width:min(300px,42%)`，或改为浮层。
- 置信度：**已验证**（CSS 声明已核对）。

#### B24. 建议栏拖拽调宽不生效：flex-basis 覆盖内联 width

- 位置：`client/src/92-advice.js:1903`、`client/src/90-app.js:215`、`228`
- 触发：拖动建议栏左侧抓手。
- 后果：`flex:1 1 300px` 的 basis 非 auto，width 不参与主轴；宽窗口第一次拖会从 560 突跳到 640，窄窗口无变化；`p.width` 仍写 localStorage。
- 修法：改 `flex-basis:auto` 或用 `flex:0 1 <width>`。
- 置信度：**已验证**。

#### B25. 旧校对卡 `.nw-suggest` 样式泄漏到建议栏：多出 padding/圆角/三边框，hover 四边变色

- 位置：`client/src/45-dialogs-css.js:593-600`、`client/src/90-app.js:197-225`、`client/src/98c-signature.js:719`
- 触发：打开建议栏。
- 后果：建议栏有 12px 内边距、圆角、四边框；hover 时四边一起变色。
- 修法：在 90-app 的 `.nw-suggest` 里显式重置 padding/border-radius/border。
- 置信度：**已验证**（三处声明已核对）。

#### B26. 粘贴 JSON 用贪心括号切片，尾随说明含 `]` 就整段失败

- 位置：`client/src/91-advice-paste.js:167-186`
- 触发：粘贴 `[ {...} ] 以上 3 条[1]` 这类带脚注的文本。
- 后果：`lastIndexOf(']')` 切到脚注，JSON.parse 失败；对象分支也失败，只有 label 兜底可能救回部分格式。
- 修法：字符串感知的括号配对，或逐块 parse。
- 置信度：**已验证**（代码路径）。

### 阅读器

#### B27. 目录或朗读设置菜单展开时按 Esc，整本书被关掉

- 位置：`client/src/62-read.js:1688-1698`（阅读页常驻 Esc）、`3990-3999`（目录）、`2361-2379`（朗读菜单）、`client/src/40-ui.js:242-265`（escapeStack）
- 触发：悬停/聚焦目录按钮，或点开朗读设置后按 Esc。
- 现象：
  - 目录：阅读页与目录两个 window capture 监听都会执行（`stopPropagation` 不阻止同节点其它监听器）→ 书关闭。
  - 朗读菜单：window capture 先执行并 `stopPropagation`，document 上的菜单 handler 根本不会跑 → 只有“关书”生效，与注释意图相反。
- 修法：目录/朗读菜单也注册进 `escapeStack`，删掉各自的私有监听；或在阅读页回调最前面先判 `tocOpen`/`speakMenu`。
- 置信度：**已验证**。

#### B28. “每页两栏”时章首栏用四舍五入算页号，目录/跳章/开卷定位偏一页

- 位置：`client/src/62-read.js:3390`、`1548`、`3420/3428`；页宽 `3338-3339`
- 触发：阅读设置选“每页两栏”，且某章从某页第二栏开始（R128 后换章不再强开新栏，很常见）。
- 根因：两栏时 `step = 2*(colW+gap)`，第二栏 `offsetLeft = page*step + step/2`，`Math.round` 进位到 `page+1`。
- 后果：目录页码多 1；`jumpToChapter` 跳过含章标题的那一页；开卷落点偏一页；`chapterAtPage` 把该页算给上一章；字符位置还原晚一页。
- 修法：三处统一 `Math.floor(offsetLeft/step)`。
- 置信度：**已验证**（几何公式核对）。

#### B29. TTS“过滤后列表”与“未过滤索引”混用：单字段落永不朗读，起点/换语速后整体错段

- 位置：`client/src/62-read.js:2560`、`2593`、`2637-2642`、`2646-2655`
- 触发：当前位置之前有单字段落（“好”“嗯”“？”），点“从这里朗读”或朗读中换语速。
- 后果：单字段落永远不念；`start`/`at` 是未过滤数组下标，`speakFrom` 在过滤后的 `list` 上取段 → 整体后移，接近书末直接停。
- 修法：过滤条件放宽为 `length > 0`，或让索引统一在同一个数组里求。
- 置信度：**已验证**。

#### B30. 触摸屏点“目录”一按即关；鼠标悬停后点击也是“开了又关”

- 位置：`client/src/62-read.js:4491-4502`
- 触发：触屏轻点目录按钮；或鼠标先悬停（已展开）再点击。
- 根因：`pointerenter` 先 `openToc`，随后 click 的 `setTocOpen(v=>!v)` 又翻回 false；触摸每次 tap 都会先派发 pointerenter。
- 后果：触摸设备目录完全打不开；鼠标用户觉得按钮坏了。
- 修法：click 不做 toggle，或按 pointerType 区分；关闭交给外部点击/再次点击。
- 置信度：**已验证**。

#### B31. 键盘用户进不了目录：焦点一离开按钮 150ms 就收起，面板还在 DOM 后面

- 位置：`client/src/62-read.js:4499-4500`、`2317-2337`、`4680-4708`
- 触发：Tab 到目录按钮后继续 Tab。
- 后果：blur 立刻排 150ms 关闭；面板排在一堆控件之后，Tab 到时早已关闭；面板无焦点陷阱/方向键。
- 修法：面板紧跟按钮渲染，焦点进入当前章行，支持 ↑/↓/Enter/Esc。
- 置信度：**静态推断**（DOM 顺序与计时已核对）。

#### B32. 目录不把当前章滚入视野，长书打开永远停在第一章

- 位置：`client/src/62-read.js:4680-4708`
- 触发：在几十章的书里读到中间，打开目录。
- 后果：`current` 只用于高亮，没有 ref/scrollIntoView/初始 scrollTop；用户要手动滚很久。
- 修法：打开时 `row.current.scrollIntoView({block:'center'})`。
- 置信度：**已验证**。

#### B33. 目录开着时点纸面，同一击既收目录又翻页

- 位置：`client/src/62-read.js:3783-3792`
- 触发：目录展开后快速移到纸面点击（想关目录）。
- 后果：`onPointerUp` 翻页分支不判 `tocOpen`，阅读位置意外改变。
- 修法：翻页前 `if (tocOpen) { setTocOpen(false); return; }`。
- 置信度：**静态推断**（触发窗口较窄）。

### 书架 / 首页 / 导航

#### B34. 窄栏“抽屉”未实现，scrim 是没有样式的空按钮

- 位置：`client/src/90-app.js:5258-5270`；`client/src/45-dialogs-css.js:39`、`client/src/98b-responsive.js:58`；全仓无 `.nw-side-scrim` 样式
- 触发：`.nw-root` 宽 ≤560（`90-app.js:1570/1574`）且打开目录。
- 后果：目录不悬浮，正文被压到约 38%；scrim 无宽/无背景/无定位，点正文不关闭，也没有 Esc 关闭。
- 修法：补 scrim 与 fixed 抽屉样式 + Esc + 焦点循环，或删除 scrim 并明确内联分栏。
- 置信度：**已验证**（grep 仅 4 处命中，无 CSS）。

#### B35. 菜单高度常量 136px，真实 236px，底部菜单项被侧栏裁掉

- 位置：`client/src/50-shelf.js:871-886`；CSS `2386-2396`、`1945-1947`
- 触发：章节菜单 6 项时，在书架底部打开「⋯」。
- 根因：6×36 + 5×2 + padding 8 + border 2 = 236px；翻转判断仍按 136px，不触发上翻，菜单被 `overflow:hidden` 裁掉底部“章节信息/删除”。
- 修法：渲染后实测 `offsetHeight` 再定位，或按项数计算。
- 置信度：**已验证**。

#### B36. 键盘打开「⋯」菜单后方向键完全无效

- 位置：`client/src/50-shelf.js:846-865`、`925`、`401/409/1329/1337`、`1668`
- 根因：只有 `menu.fromKey` 才 `first.focus()`；`openMenu` 是唯一传 `ev.detail===0` 的入口，但全文件无调用者；真实入口全是 `openMenuAt`，不传第 4 参。焦点留在按钮，方向键落到滚动容器。
- 修法：openMenuAt 内检测键盘 click 并聚焦首项；或去掉 onFocus 自动打开。
- 置信度：**已验证**（grep 调用点）。

#### B37. 搜索框回车使用 300ms 防抖前的旧结果

- 位置：`client/src/50-shelf.js:506-511`、`1219-1223`
- 触发：输入新词后立即回车。
- 后果：打开上一轮第一条；清空后立即回车无反应。
- 修法：Enter 时用 rawQuery 现算或 flush 最新 term。
- 置信度：**已验证**。

#### B38. 首页目录点“当前已打开章”无反应

- 位置：`client/src/50-shelf.js:325`；`client/src/90-app.js:3052`
- 触发：从写作页回到首页，点当前章。
- 后果：`activeChapterId === id` 直接 return，不 `setView('write')`，页面停在首页。
- 修法：同章命中且 `view !== 'write'` 时切回写作视图。
- 置信度：**已验证**。

#### B39. 触屏上悬停才出现的操作不可达

- 位置：`client/src/50-shelf.js:297`、CSS `2368-2376`、`client/src/55-welcome.js:998-1007`
- 触发：触摸屏上书卡/收件箱行。
- 后果：`.nw-row-actions{opacity:0;pointer-events:none}`，只有 hover/focus-within 显示；全仓无 `@media (hover:none)`，新建/重命名/删除点不到，首次点击穿透打开小说。
- 修法：触摸设备常显操作，或点击行内“更多”展开。
- 置信度：**静态推断**（CSS 与状态逻辑已核对）。

#### B40. 窄栏拖书架宽度无反馈却写入 localStorage，变宽后突然变宽

- 位置：`client/src/05-css.js:283-296`、`98b-responsive.js:58`、`90-app.js:1331-1334`、`5274/5343-5345`
- 触发：窄栏（≤780）拖动书架分隔条超过 300px。
- 后果：视觉不变但 `shelfWidth` 增长并持久化。
- 修法：窄栏禁用分隔条，或把可见上限传给 Splitter。
- 置信度：**静态推断**。

### 宿主：SMTP / IMAP / LAN / 库 / 期刊

#### B41. SMTP 信封里带显示名，`MAIL FROM:<"笔名" <a@qq.com>>` 非法

- 位置：`lib/smtp.js:466-481`、`927`、`930-931`、`958`、`961`
- 触发：配置里 From 写成 `笔名 <a@qq.com>`。
- 后果：RFC 5321 不允许 display-name，服务器返回 501/553，投稿发送失败。
- 修法：信封只用地址；显示名只进 From 头。
- 置信度：**已验证**。

#### B42. STARTTLS 跳过证书的重试复用已死 socket，开关实际不生效

- 位置：`lib/smtp.js:311-344`（`open(rejectUnauthorized)` 闭包同一 `plain`，340 行重试）、`lib/imap.js:294-304`
- 触发：严格证书校验失败后自动重试。
- 后果：TLS 失败时底层 socket 已销毁，重试仍用旧 socket；与“跳过校验”开关预期不符。
- 修法：重试前重建连接。
- 置信度：**静态推断**（置信 0.7）。

#### B43. LAN 合并：墓碑先被“密文修复”分支吃掉，远端更旧墓碑覆盖本地在版书

- 位置：`lib/lansync.js:586-592`（修复分支在 594-612 墓碑规则之前）、`655-660`（bookSealed 对 deleted 返回 false）
- 触发：一端删除书（墓碑），另一端仍有密文版；合并时 updatedAt 更旧的墓碑仍获胜。
- 后果：本地在版书被删除，且计入 repaired/remoteWins。
- 修法：先处理墓碑再处理密文修复；`bookSealed` 不把 deleted 当“未封装”。
- 置信度：**静态推断**（代码顺序确定）。

#### B44. 设置文件读失败回落默认值，随后任何写回都会清空真实设置

- 位置：`lib/library.js:169-194`（182/186/192 返回 DEFAULT_SETTINGS）、`246-259`（读当前 → merge patch → 原子写）
- 触发：settings 文件损坏/IO 失败后，自动保存 lastMirrorAt、设置面板、journals.save 任一写路径。
- 后果：dir/mirror/encrypt 等被重置为默认，用户以为设置丢了。
- 修法：读失败返回错误并中止写，或先备份损坏文件。
- 置信度：**已验证**。

#### B45. 库快照先删旧格式再写新格式，写失败即两份全无

- 位置：`lib/library.js:720-724`、`752-755`
- 触发：写新快照失败（磁盘满/权限/崩溃）。
- 后果：元数据与章节备份同时丢失（docx 仍在）。
- 修法：先写临时文件，成功后再 rename/删旧。
- 置信度：**已验证**。

#### B46. 内置期刊覆盖项只累加，改回默认值后旧覆盖值残留

- 位置：`lib/journals.js:927`、`929-933`、`684-729`、`956-977`
- 触发：编辑期刊某字段后改回内置默认值并保存。
- 后果：`diffFromBuiltin` 只输出与默认不同的字段 → delta 不含该字段 → `{...previous,...delta}` 保留旧值，UI 永远回不到默认。
- 修法：保存整行可编辑字段，或对等于默认的字段显式 delete。
- 置信度：**已验证**。

#### B47. LAN 服务 16MB 超限时销毁连接，413 响应写不出去

- 位置：`lib/lansync-server.js:83-98`（91 `req.destroy()`）、外层 catch `send(res,500)`
- 触发：手机端上传超过 16MB。
- 后果：客户端只看到连接重置，不是 413，也不知道是大小限制。
- 修法：先写 413 再结束请求。
- 置信度：**静态推断**。

#### B48. 增量镜像跳过“未变化”书但不验文件存在；外部删掉 .docx 后不会补写

- 位置：`lib/library.js:667-687`、`696-702`、`707-714`
- 触发：用户在资源管理器里删掉某本书的 .docx 后做增量同步。
- 后果：该书被 `continue` 跳过，旧文件不重建，接口仍报 count=总数、reused>0。
- 缓解：重启、加密开关、换目录、上次失败都会全量重写，因此实际触发面窄。
- 修法：跳过前 `stat` 目标文件，不存在则强制重写。
- 置信度：**静态推断**（触发面已收窄）。

### 40-ui 键盘/焦点

#### B49. `useDialogFocus` 没有 owner 栈：上层对话框里按 Tab，焦点被抢回被遮住的底层对话框

- 位置：`client/src/40-ui.js:332-349`、`90-app.js:6293`、`95-dialogs.js:53`
- 触发：一层带 focus trap 的对话框上再叠一层不带 trap 的 95-dialogs 模态，按 Tab。
- 后果：底层 trap 在 window 捕获阶段运行，`indexOf(activeElement)=-1` → 焦点被塞进被遮住的输入框，用户接着打字打进看不见的地方。
- 修法：复制 escapeStack 做 focusStack，只有栈顶处理 Tab。
- 置信度：**静态推断**（机制确定，叠加场景需具体对话框组合）。

#### B50. Escape 处理器没有 IME 组合守卫，中文输入法按 Esc 取消候选词会关掉对话框并丢输入

- 位置：`client/src/40-ui.js:250-256`；使用方 `95-dialogs.js:53`、`62-read.js:3987`、`90-app.js:6318/6400`、`92-advice.js:2199`
- 触发：拼音/五笔组合中按 Esc。
- 后果：捕获阶段 `preventDefault + stopPropagation` 后直接关闭；受控临时输入没有草稿，刚打的标题/章节名丢失。
- 修法：入口加 `if (ev.isComposing || ev.keyCode === 229) return;`。
- 置信度：**静态推断**（缺守卫确定；浏览器组合期是否派发 Esc keydown 有差异）。

---

## 3. P2 轻微 / 无障碍 / 潜在

1. **建议栏“接受/拒绝”行是 `role="button"` 且内嵌真按钮**：`92-advice.js:634-641`、`668-682`；ARIA 规定 button 后代 presentational，读屏丢掉“撤销”，键盘只剩一个停靠点。
2. **建议卡可聚焦可点击却是 `role="group"`**：`92-advice.js:401-422`；读屏不提示按 Enter 定位。
3. **书卡 `role="button"` 内嵌 4 个按钮**：`50-shelf.js:1281-1295`、`1301-1340`；读屏扁平化，`aria-pressed` 误报为切换按钮。
4. **减弱动效把加载指示器冻成静止圆弧**：`96-motion.js:79-85` 的 `.001ms !important` 压过 `45-dialogs-css.js:270-279` 的 2.4s。
5. **锁定页输入框抹掉焦点环**：`45-dialogs-css.js:249-256` 的 `outline:none` 压过 `05-css.js:129-131` 的 `:where` 焦点环，只剩 1px 下划线变色。
6. **目录分隔条是可聚焦 `separator`，但没有 aria-valuenow/min/max**：`05-css.js:308-346`；auto 模式 `props.width=null`，第一次按 ← 直接跳到 256。
7. **98c 全局滚动条规则盖掉编辑器与 05-css 的 8px 主题配色**：`98c-signature.js:104-118`（0,4,0）压过 `60-editor.js:561/567-572` 与 `05-css.js:232-251`；排除链补 `.nw-scroll`。
8. **底栏“目录”只能开不能关**：`90-app.js:5183`、`6100`；窄屏遮罩又不可用（B34）。改为 toggle。
9. **F11/Ctrl+Shift+F 在无章或锁屏时被吞**：`90-app.js:4536-4550` 先 `preventDefault/stopPropagation`，再判断 locked/无章返回；浏览器原生全屏也不触发。确认要 toggle 后再 preventDefault。
10. **删除当前章后的“下一章”按全书顺序选，可能跨卷**：`90-app.js:3989-4016` 的 `siblings` 只按 `novelId` 过滤，不按 `parentId`；注释写 next sibling，实际未实现。按被删节点 parentId 取同父兄弟。
11. **收起侧栏/沉浸会卸载 Shelf，折叠集合、搜索词、滚动位置全丢**：`50-shelf.js:459` 仅 `useState`；`90-app.js:5271` 条件渲染。shelfOpen 反而持久化。
12. **菜单“重命名”预填占位文案**：`50-shelf.js:1649-1650`、`1723` 用 `title || '无标题'`；行内重命名（756-758）预填空串。空标题点确定会把“无标题”写成真标题。
13. **顶部/底部“更多操作”菜单不 toggle**：`50-shelf.js:1828-1831`、`1913-1916` 只 `setToolMenu`，仅 wrapper 的鼠标离开/失焦关闭；触屏只能点外面。
14. **流式请求进入读循环后 abort，错误不带 `code:'aborted'`，且无超时**：`30-io.js:1130-1146`、`1048-1053`；`reader.read()` 直接抛原生 AbortError，调用方按 code 判断“用户取消”的分支不成立，流也没 `reader.cancel()` 收尾。包 try/catch 归一并加超时。
15. **`Modal` 的关闭按钮把位置参数函数当组件渲染（潜伏缺陷）**：`40-ui.js:141-151`、`392`；`h(IconBtn, {...})` 让 `IconBtn` 只收到 props 对象，`onClick` 为空，`label` 是对象会抛 “Objects are not valid as a React child”。`NW.ui.modal` 当前全仓无调用点，但它是导出的公开组件，一用就炸。
16. **主题半小时轮换可能一次回前台连转两次**：`90-app.js:5017-5018` 的 `catchUp` 同时挂 visibilitychange 与 window focus，`dueAt` 未在 rotate 后清零。`rotate()` 不 await，失败无回退提示。
17. **`scrollTo` 用 `|value|<=1` 当比例、否则当像素**：`60-editor.js:4903-4911`；传 1px 会被当成整页。边界语义歧义。
18. **目录开着时点纸面翻页（B33）** 已列 P1；此处不重复。

---

## 4. 已排除 / 未确证（避免重复报告）

以下项查过但不作为缺陷或证据不足：

- **R79 已修项**：`hasPassword` await、`planRestore` 恢复不清空缺失 store、`saveChapterContent` 抛错等，不再重复。
- **`isLocked()` 在 `LS_LOCKED='0'` 且 key 空时返回 false**：全仓仅一处使用且用 `isUnlocked()`，无可观测后果。
- **`restoreTrash` 对已删小说写回悬空 novelId 的孤儿章节**：影响面小。
- **备份导入 `importBackupJson` 不校验 schema 就 `replaceAll`**：全仓无调用点；`saveBackup`/`exportBackupJson` 同。
- **`download()` 失败只返回 false，调用方忽略**：无用户可见后果（另有 toast 路径）。
- **`typeset` 的 `edit.index` 多次替换后漂移**：唯一消费者只取 `.length` 显示“规则命中 N 处”。
- **`diffOps`/`inlineDiff`/`diffAligned`**：LCS 与首尾裁剪未发现错位/丢行。
- **“近 7 天”统计分支不可达**：`55-welcome.js:98-110`，调用方永远传对象，但无错误后果。
- **跨书搜索并发**：`onSelectNovel` + `selectChapter` 有 seq 防并发，未发现开错书。
- **删除后延迟 flush 复活章节**：`10-db.js:1076-1134` 有 `if (!current) return`。
- **阅读器翻页纸面副本纵向错位（mirror offset）**：`62-read.js:1764-1776`、`3887-3901`、`4058-4066` 存在“副本从章首起排、正文可从栏中开始”的几何差，但只在翻页动画落定瞬间可见，未实机像素验证，暂列观察项，不计入正式缺陷。
- **`ops_inspect_local_file` 显示会翻倍反斜杠**：曾误判 regex 为 `\\s`，实际源码是 `\s`，已用 grep 核实。

---

## 5. 复现与验证附录

### 5.1 DOCX 封面 OPC 复现

脚本：`novel-writer/.repro-audit.mjs`（已运行）。

```js
const { buildDocx } = require('./lib/docx');
const built = buildDocx({
  title: 'T',
  chapters: [{ title: 'C', content: 'hello' }],
  options: { coverBase64: jpeg1x1 }, // 注意：封面在 options 里，顶层传无效
});
// unzipSync(built.bytes) 结果：
//   word/media/cover.png            ← 部件名
//   [Content_Types].xml             ← 只有 Default Extension="jpg"，无 png
//   word/_rels/document.xml.rels    ← Target="media/cover.png"
```

结论：JPEG/GIF 封面时 OPC 包非法；PNG 正常。

### 5.2 正则实测

```text
"1.5倍的差距让他愣住了。" -> ["1","5倍的差距让他愣住了。"]
"3.14 是圆周率。"         -> ["3","14 是圆周率。"]
"5. 他推门进来。"          -> ["5","他推门进来。"]
"2023.11 我开始写作"       -> ["2023","11 我开始写作"]
"第12章 雨夜"              -> ["12","雨夜"]
```

`HEADING_BODY_RE` 与 `CHAPTER_RE` 均匹配前四行，导致 A6/B6。

### 5.3 EPUB 复现

输入 XHTML：`<body><div>第一段</div><div>第二段<br/>第三行</div></body>`。
`parseEpub()` 返回 `chapters: []`；导入端回落为一个空章。

### 5.4 测试基线

- `scripts/verify-*.mjs` 逐个直接运行全部通过（`verify-host` 310 项、`verify-advice-ui` 42、`verify-moyu-focus` 45 等）。
- `scripts/verify-all.mjs` 在沙箱内 `spawnSync` 子进程全部返回 exit null/空输出（环境限制，非插件缺陷）；`verify-docs` 有 3 项因 `spawn EPERM` 失败。
- 环境：Node v24.19.0，无 Playwright；Chrome/Edge 可用但沙箱内 headless 启动被 mojo 限制，因此本报告以代码路径 + Node 复现为主，未做浏览器端交互录制。

---

## 6. 建议的修复批次

1. **第一批（数据安全，约 1-2 天）**：A1、A2、A3、A10、A11、B1-B5、B17/B18。
2. **第二批（内容正确性，约 1-2 天）**：A6/A7/A8/A9、B6、B28、B29、B12、B14。
3. **第三批（核心交互，约 2-3 天）**：A4、A5、B19-B25、B27、B30-B32、B34-B40。
4. **第四批（宿主网络/库，约 2 天）**：B41-B48。
5. **第五批（无障碍与细节）**：P2 全部，建议与对应模块的下一轮 UI 改动一起做。

每批修完建议补一条 `scripts/verify-*.mjs` 行为测试（不是字符串钉死），尤其是 A1、A2、A3、A6、A11、B28、B29。
