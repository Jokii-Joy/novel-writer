# 精神空间 · 第二百五十七轮（R257）代码审查原始清单

> 2026-12-15。本文件是 R257 只读审计的原始记录（列出问题定位与修复方向）。所有条目均已在 R257 / R258 中处理完毕，并纳入 erify-all；实现细节以当前代码与 docs/CHANGELOG.md 的 R257 / R258 条目为准。

## 已完成的两份 host 审计（2026-12-15 10:17）

### A. audit-host-routes
1. **P1** `lib/routes.js:2688-2705` `writeSubmissions`：临时文件名 `${target}.${Date.now().toString(36)}.tmp` 同毫秒冲突；`appendSubmission`(2707-2711)、`handleSubmitUpdate`(2857-2875)、`mergeSubmissions`(1111-1136) 读-改-写无锁并发丢记录/写坏 JSON；`readSubmissions`(2661-2669) 把读错吞成 []。修：模块级 promise 链串行化三处读改写；临时名加随机；读失败只 ENOENT 当 []；坏 JSON 备份 .bak 并拒绝覆盖。
2. **P2** `lib/routes.js:132-140` `readBody` 超限先 reject 再 `req.destroy()`，客户端收不到 JSON 信封。修：超限后 drain（`req.resume()` + 排空上限/超时），让上层 catch 正常 sendJson。
3. **P2** 客户端 `NW.io`（client/src/30-io.js:1743-1819）没有 sync/pair；`client/src/90-app.js:2450,2707,4075,2666-2672,4147-4156` 仍调用并每 6 秒轮询 → TypeError 被吞；服务端 routes.js:3470-3508 有 20+ 路由。二选一：补客户端包装 或 删调用与路由。
4. **P3** `index.js:28-29,37` config.dataDir / maxImportBytes 无消费；`lib/library.js:68-71` dataRoot 固定；selftest `lib/routes.js:3348-3350` 假绿。修：接线或删；selftest 不假报。
5. **P3** `lib/routes.js:1163-1167` decryptTo 的 base 包含判断对盘符根（base+sep 双反斜杠）及 Windows 大小写误拒。修：path.relative + 小写比较，拒绝 rel=='' 或 '..' 开头或 isAbsolute。

### B. audit-host-library
1. **P1** `lib/library.js:828-832,889-940` readSnapshot 总是优先 .nwe，不回退、不比较新旧；切换加密模式删除失败(忽略 unlink 错误)会留两份。修：尝试所有候选，选最新有效；unlink 非 ENOENT 报错/重试。
2. **P2** `lib/journals.js:895-944,954-975,1123-1181` save/remove/importEmails 读-改-写无锁（settingsChain 只锁写）。修：mutateSettings 全流程锁；importEmails 用内部不加锁保存。
3. **P2** `lib/import-parse.js:77-90,131,159` markdownToPlain 链接/图片正则对超长 '[' 行二次方退化（50 万 '[' >120s）。修：线性扫描剥离。
4. **P2** `lib/import-parse.js:47-67`（判定在 55-61）严格 UTF-8 解码成功后仍统计 U+FFFD 比例≥0.002 试 GB18030 → 合法 UTF-8 含字面 U+FFFD 被乱码。修：严格解码成功即用 UTF-8。
5. **P3** `lib/library.js:740-781,812-815` mirrorLibrary 中途失败留下混合状态（前面的 .docx 已换新）。修：暂存后统一替换或备份回滚；改注释。
6. **P3** `lib/clipboard.js:93-108,128-145` 同毫秒临时文件名冲突、finally 删别人的文件。修：随机名 + wx 独占创建。
7. **P3** `lib/library.js:893-894` readSnapshot 按后缀先判文件，`.json`/`.nwe` 结尾的目录被当文件。修：先 stat 判 isDirectory/isFile。

不判 bug 的：library.restore 传 path；client-state 失败路径；客户端断连写响应；Markdown 标题被当章节（verify-docs 契约）；clip.exe 非 ASCII 降级（有意）；保留设备名。

### C. audit-host-net（lib/imap.js lib/smtp.js lib/lansync*.js lib/secrets.js）
1. **P2** `lib/imap.js:190-204,254,276-280,704-728`、`lib/smtp.js:169-183,206,695-741`：openSocket 没注册 timeout 监听（Node socket timeout 只发事件不 destroy）；隐式 TLS 握手可永久挂起；SMTP 外层计时器 access 的 session.socket 未赋值。修：openSocket/upgradeToTls 内 once('timeout') 销毁并 reject；外层持有握手前 socket。
2. **P2** `lib/imap.js:765-776`（775-776 正则）、调用 892,1062,1072：htmlToText 的 `[\s\S]*?(?:<\/style>|$)` 等对未闭合 `<style`/`<script` 二次方（96KB→6.6s）。修：线性 indexOf 扫描 + 输入长度上限。
3. **P2** `lib/imap.js:845-856` parseFullBody 只拆顶层 boundary，嵌套 multipart（mixed 包 alternative）正文为空。修：递归 multipart 收集叶子 text/plain、text/html。
4. **P2** `lib/lansync.js:478-499`、`lib/lansync-server.js:160-180,310-389,430-447`：HMAC 只覆盖 body，无时间戳/nonce/path → 已签名 LAN 请求可重放。修：签名加 ts+nonce+path+deviceId，服务端窗口校验+按 peer nonce 去重。
5. **P2** `lib/secrets.js:242-255,264-271`：readStore 任何失败都返回 {}，patchSecrets 把 {} 当空库写回→覆盖凭据库；入口 routes.js:1497-1499,1642-1644。修：区分不存在 vs 读/解密失败，失败时中止写入并备份。
6. **P3** `lib/smtp.js:452-456,590`：encodeHeaderValue 整个长主题编成一个 encoded-word（无 75 字符分块/折行）。修：按 UTF-8 边界分块≤75 并折叠行。
7. **P3** `lib/imap.js:939-966`（954-956）：UID EXPUNGE 失败抛错，而无 UIDPLUS 分支返回 {ok:true,expunged:false}。修：同样 try/catch 返回部分成功。
8. **P3** `lib/smtp.js:546-558`：attachment.mime 可注入 CRLF 追加 MIME 分部头。修：严格校验 type/subtype，非法回退 application/octet-stream。
不判 bug：SMTP 多收件人部分失败（DATA 前失败=全有或全无）；LAN 并发同步；secrets 注释记录的 Windows 覆盖/无key明文镜像取舍。

### D. audit-host-export（tts qr epub zip docx pdf）
1. **P2** `lib/tts.js:95-98,263-266,318-321`：在线朗读 slice 1200 UTF-16 码元静默截断且可能拆代理对；客户端 62-read.js:2797-2802,2837-2852 整段不切。修：≤1200 分段（优先句末标点、不拆代理对）顺序合成/播放。
2. **P2** `lib/qr.js:149-154` placeFormat 第一份（左上）坐标转置。修：标准 ISO 坐标 m[i][8]=bit(i), i0..5; m[7][8]=bit6; m[8][8]=bit7; m[8][7]=bit8; m[8][14-i]=bit(i), i9..14。
3. **P2** `lib/epub.js:399-410,444-448,537-539`：href 不 percent-decode → 0 章。修：decodeURIComponent 每段（try/catch），兜底原串。
4. **P3** `lib/epub.js:493-501,551-554`：fallback 正则 `<\/h\1>` 无捕获组；未清空 paragraphs 致标题重复。修 `/<h([1-6])\b[^>]*>[\s\S]*?<\/h\1>/gi`、先清空再 push、去重前过滤空段。
5. **P3** `lib/zip.js:309-333,344-388`：读 ZIP 不校验 CRC32（crc32() 已有）。修：读中央目录 CRC(+16)，解出后比对抛错。
6. **P3** `lib/zip.js:322-333,397-415`：Zip64 extra 不按 0xFFFFFFFF 字段顺序读（want 弃用），offset-only ZIP64 被拒。修：按 usize/csize/localOffset == UINT32_MAX 顺序读。
7. **P3** `lib/docx.js:406-411,342,350-351,345,349`：封面固定 A4 比例拉伸。修：读 PNG/JPEG/GIF 尺寸按比例算 emuHeight。
8. **P3** `lib/epub.js:326-335,370-375`：不跳过空正文章节（docx.js:430-435 会跳；CHANGELOG:4083 声明三者都跳）。修：同 docx hasBody 规则过滤。
补充 P3：`lib/epub.js:439-442,453` OPF 只认双引号属性（单引号→0 章）；客户端 95-dialogs.js:1178 `pickFiles('image/*')` 与 docx.js:322-328/epub.js:76-83 封面格式白名单不一致（webp docx 无封面；bmp/svg 都静默无封面）。

### E. audit-host-ai（lib/ai.js routes.js 432-440,673-686,92-advice.js）
1. **P2** `lib/ai.js:566-595,757-758,790,909-921,951-955,1047-1072,1205,1240-1254,1332-1339`：非空但解析失败的建议回复 `parseAdviceJson` 返回 [] → 宿主只在 `emptyReplies>0` 抛错 → 客户端显示「没有问题」且不回退模型；`finish.reason.kind==='length'` 截断未按错误处理。修：解析失败且回复非空时计数 badReplies 并在 routes.js:432-440,673-686 映射为 error 事件/empty-model；选中改写同样返回失败标记；length 截断显式报错。
2. **P1** `lib/ai.js:760-765,844-849,1145-1150,775,851,1247`：重复引文一律 `block.text.indexOf(quote)` 首现 → 替换改错句子、去重键 `${start}|${issue}` 合并不同位置。修：返回全部候选偏移或标 ambiguous，客户端多点命中时禁止一键替换；去重键含位置/上下文。
3. **P3** `lib/moyu.js:182-200,231-250`：PowerShell `-File` 的 chapterId/novelId 以 `-` 开头撞参数绑定（titleOf/fontOf 有保护，ID 漏了）；`openPowershell` 208-218 恒返回 ok:true。修：StartsWith('-') 前缀空格或改 JSON 文件传参；早退返回失败。

### F. audit-client-shell（90-app.js / 95-dialogs.js / 50-shelf.js 等）
1. **P1** `client/src/90-app.js:4499-4548`（渲染 5791-5796；`15-crypto.js:370-391`）：无密码时 `doLock` 的 6 秒看门狗 `bail=setTimeout(dropKey,6000)` 在 hasPassword 判定前布防 → 进入只认密码的 Lock（unlock 无 verifier 恒 false，onClose:null）→ 永久锁死只能刷新。修：先查 hasPassword 再布防；dropKey 无密码时打开 lockSetup；Lock 接 hasPassword。
2. **P1** `client/src/95-dialogs.js:50-67`、`90-app.js:7162-7168`（对照 `40-ui.js:325-381`）：`modal()`/`ModalShell` 与 `ModelPicker` 没挂焦点管理（无 useDialogFocus/ref）→ 焦点留在遮罩后、Tab 跑进背景。修：ModalShell 内 `const boxRef = NW.useDialogFocus()` 挂 `.nw-modal`；ModelPicker 同。
3. **P1** `client/src/90-app.js:4023-4053`（配 `60-editor.js:5431-5438,3485-3500`）：LAN 拉取在 `await NW.db.getChapter(current.id)` 期间用户敲字被丢弃（守卫只在 await 前读 saveStateRef；adoptExternalText 直接覆盖）。修：getChapter 返回后、setChapter 前重新校验 saveStateRef/dirtyRef/live 文本，不一致放弃 adopt。
4. **P2** `client/src/95-dialogs.js:2091-2114`（同类 2154-2165）：改密码 `decryptAllStrict()` 后 failed>0 提前 return / changePassword false / 非 host-mirror 异常 → 明文留在 IndexedDB 且 settings 仍显示加密开启；仅 host-mirror 路径补了加密。修：所有中止路径统一 encryptAllStrict 恢复。
5. **P2** `client/src/95-dialogs.js:1662-1672,1681-1689`：备份对话框自动保存/加密开关失败后不回滚（空目录 auto 仍开；加密开关静默 return）。修：仅成功后更新，或失败回滚。
6. **P2** `90-app.js:1739-1751` 与 `50-shelf.js:588-611,929-931`：窄屏抽屉打开时鼠标开章节「⋯」菜单按 Esc → window 捕获的抽屉监听吃掉并关抽屉而非菜单。修：抽屉处理器检测存在打开菜单就 return，或改冒泡。
7. **P2** `90-app.js:5261,5337`：exportNow/exportAllNow `await flushEditor()` 丢弃布尔返回值，保存失败仍导出旧内容并提示完成。修：false 时抛错提示。
8. **P2** `90-app.js:4454-4478`：settings 保存失败只 toast 不回滚乐观更新。修：失败按 asked 键回滚后提示。

### G. audit-client-editor（60-editor.js / 90-app.js / 96-characters-page.js / 95-dialogs.js）
1. **P1** `60-editor.js:3224-3225,5554-5572`：commitSave 发起即置 dirtyRef=false / lastSavedRef=发起文本；落盘前关页/后台不再写草稿不提示离开；期间再输入则草稿 base 为未确认文本，卸载中止写入后重开判 stale 删除 → 丢最后输入。修：区分 attempted/persisted，Promise 成功前保持未保存；未确认时一律写草稿且 base 用已确认文本，保留离开提示。
2. **P1** `60-editor.js:318-324,3243-3248,3266-3288,5559-5560`：保存失败后 lastSavedRef=null → 关页草稿无 base；draftVerdict 拿 performance.now 的 draft.at 与 Date.now 的 chapter.updatedAt 比较恒判 stale 删草稿；readDraft 7 天判断也用 performance.now（恢复时间 1970）。修：持久化时间统一 Date.now；失败后仍保留已确认落盘文本签名作 base。
3. **P1** `90-app.js:3747-3764`：恢复完稿确认后每个 await 后未校验 chapterRef.current.id，切章后旧章存档 setContent 灌入新章并自动保存覆盖新章。修：每次 await 后校验并只写捕获的 chapterId。
4. **P1** `96-characters-page.js:151-161,572-591`：jumpChapter/jumpOutline 不调用 confirmDiscard 就 onSelectChapter+onClose → 丢未保存档案。修：跳转前 await confirmDiscard()，取消则不动；onSelectChapter 也 await 后再关闭。
5. **P1** `60-editor.js:3224-3260,5431-5438`，`90-app.js:2813-2855`：commitSave 未串行；保存 B 在飞时输入 C，B 晚完成导致页面回滚 B，App 每次保存完成无条件 setChapter；Editor incomingContent 仅能忽略等于最近发起文本的回声误采纳过期 B，C 完成时 adoptExternalText 取消 D 定时保存并覆盖 → 丢 D。修：Editor 单一保存队列，App 递增 seq 丢弃过期完成；采纳外部文本不得取消更新脏输入。
6. **P2** `95-dialogs.js:1393-1406`、`60-editor.js:4947-4952`、`90-app.js:6529-6571`：一键排版 setContent 只 flushNow 丢弃 Promise，apply await onRefreshData 读库抢在写盘前 → 旧文回灌。修：await 写盘完成再刷新，用写入结果回灌。
7. **P2** `90-app.js:5111-5126` vs `60-editor.js:4640-4645`：Ctrl/Cmd+Shift+F 被 window capture 的沉浸模式 stopPropagation 吞掉，全书搜索永远打不开。修：拆分快捷键。
8. **P2** `96-characters-page.js:314-322,469-519`：日志保存/删除 await 后不校验仍选同一人物 → 旧人物 A 数据覆盖 B 的列表/editing 状态。修：按 selectedIdRef 丢弃过期响应，busy 期间禁切人。
9. **P2** `91-advice-paste.js:249-266`：normalise 先把 quote 换行折成空格，locate 里 folded===quote 重试分支永不执行 → 含换行引文定位不到。修：保留原始 quote 分别尝试原样与折叠匹配并映射偏移。

## 当时仍在运行的三路客户端审计（后均已回报并在 R257 处理）
- audit-host-net、audit-host-export、audit-host-ai（启动于 ~09:58）
- audit-client-read、audit-client-editor、audit-client-shell（启动于 10:14）
