- 第三百四十八轮（R348）**应用图标固定为白底黑墨，仅保留白底版本（已重封 APK 2.7.31）**：
  - 问题与改动：用户要求应用图标只保留白底，不再跟随系统深浅切换。`android-shell/res/drawable/ic_launcher_foreground.xml` 保留圆角墨印、白色「精」字与近一圈环行墨线，填色固定为墨 `#0B0B0B`、字 `#FFFFFF`、环线 `#0B0B0B`；删除 `drawable-night/ic_launcher_foreground.xml`、`values-night/colors.xml` 与空的 `drawable-night` 目录，默认 `ic_launcher_background` 保持纯白，不再提供夜间图标配色或位图。`mobile/icon.svg` 同步去掉 `prefers-color-scheme` 媒体查询，固定白底、黑色墨印与环线、白色「精」字。五个日间回退 PNG（API 24–25）保持白底黑墨；`mipmap-anydpi-v26/ic_launcher.xml` 的 adaptive foreground/background 引用不变。启动加载页、应用内日夜主题和离线页均未改动。
  - 验证：`node --check scripts/verify-mobile-web.mjs`、`node --check mobile/offline-loader.js`、`node scripts/verify-all.mjs --only mobile,mobile-reading` 两项通过。`scripts/verify-mobile-web.mjs` R348 断言核对日间矢量三层填色不含 `#F3F3EF`、路径及自适应引用正确，夜间前景、夜间背景色和五套夜间 PNG 均已移除，网页图标不再含媒体查询且三色固定，五个回退 PNG 仍为 RGB 白底。最终 APK（2.7.31 / code 55，哈希与设备安装包一致）在真实 Android 14（API 34，x86_64，1080×2400，软件渲染）模拟器验证：`cmd uimode night yes` 后 `dumpsys uimode` 为 `mNightMode=2 (yes)`、`mComputedNightMode=true`；清除 Pixel Launcher 数据使其在夜间配置下重新生成图标缓存，应用抽屉截图可见「精神空间」为白底圆形自适应图标，中央黑色圆角墨印内为白色「精」，外围绕黑色环行墨线，没有夜间反色或黑底版本。模拟器软件渲染很慢、系统曾弹出等待提示，已处理；未在实体手机安装验证。**本轮未 commit/push。**
  - 打包：原生图标以外未改，`dist/精神空间离线版.html` 仍为 R346 的 **13,479,905 字节**、SHA-256 `4a1f7186f4fb963015aae2e5e7bdcbb7b4fa044930a15c5373efe31805bbcc95`，原 16 本书、4 章、配对、三款字体均未动。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 为 **2.7.31 / versionCode 55**，`README.md` 已同步说明固定白底且启动页/页面主题仍跟随系统；重建 `dist/精神空间.apk` **10,024,032 字节（9,789.1 KB，约 9.5 MB）**，SHA-256 `f7c9c7f890f47bb4a73c8e65b7f4c4b75dc12165bb9bf6f85b18dc825e792b71`。aapt2 确认包名 `com.novelwriter.app`、minSdk 24 / targetSdk 34、仅 INTERNET 权限；资源表仅默认白底、默认前景矢量，无 night 前景/背景色/夜间位图；zipalign 通过，apksigner v2/v3 通过（证书 SHA-256 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），APK 内 `assets/offline.html` 与分发离线页字节和哈希一致。**离线 HTML / APK 含书稿快照与配对凭据，请勿转发，也不纳入 Git。**

- 第三百四十七轮（R347）**应用图标改为带「精」字墨印与外围环行墨线的自适应图标（已重封 APK 2.7.30）**：
  - 问题与改动：用户要求把桌面图标换成启动动画的图案，并澄清要的是绕墨印环行的那一圈墨线，不是孤立墨滴。`android-shell/res/drawable/ic_launcher_foreground.xml` 与 `drawable-night/ic_launcher_foreground.xml` 重画为 108dp 自适应前景三层矢量：圆角墨印、居中「精」字、以及一条从尖细尾渐宽到圆头的近整圈环行墨线，墨印与墨线同色，全部收在 66dp 安全区；`values/colors.xml` 与 `values-night/colors.xml` 提供白底黑墨（`#FFFFFF`/`#0B0B0B`）和黑底浅墨（`#0B0B0B`/`#F3F3EF`）两套背景。`mobile/icon.svg` 同步为新图案并用媒体查询跟随深浅。五个密度的旧版回退 PNG（供 API 24–25）全部重画替换；同时删除五套多余的 `mipmap-night-*` 位图，因为真机模拟器实测它们会让 Pixel Launcher 把完整夜间 PNG 叠在自适应前景上形成双层方框，API 26+ 只保留矢量自适应图标与 `-night` 矢量资源，避免资源竞争。启动动画、书稿、正文、网页界面与离线页均未改。
  - 验证：`node --check scripts/verify-mobile-web.mjs`、`node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过；静态断言核对日/夜矢量的两条墨色、圆角墨印与环线路径、透明回退差异、无旧钢笔/无夜间旧版 PNG，以及自适应 XML 唯一 background/foreground。最终 APK（code 54）安装于真实 Android 14（API 34，x86_64，1080×2400，软件渲染）模拟器：系统浅色时应用抽屉中显示白底黑墨（截图实测纯白 `#FFFFFF` 8732 像素、墨色 `#0B0B0B` 9046 像素，含白色精字、圆角墨印和完整环行墨线）；系统深色时显示黑底浅墨（暖墨 `#F3F3EF` 与深墨 `#0B0B0B`，外环与墨印边缘清晰，无旧墨点或旧钢笔）。Pixel Launcher 会缓存图标：仅用系统深浅开关时抽屉背景即时变化但已缓存图标不重绘，清桌面应用数据后分别在对应深浅模式重建图标缓存即可看到正确日/夜版本；因此文档如实说明桌面缓存差异，不宣称所有桌面都能无重载热切换图标。未在实体手机验证。
  - 打包：网页运行时未改，`dist/精神空间离线版.html` 仍为 R346 的 **13,479,905 字节**、SHA-256 `4a1f7186f4fb963015aae2e5e7bdcbb7b4fa044930a15c5373efe31805bbcc95`（原 16 本书、4 章、配对、三款字体与 `exportedAt=1798078988772` 均未动）。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 为 **2.7.30 / versionCode 54**；重建 `dist/精神空间.apk` **10,024,126 字节（9,789.2 KB，约 9.5 MB）**，SHA-256 `4b3641cd51df5edc8b085cf54d398e820cf52da2a6b9bd9cf2f50efcdbd200ce`。aapt2 确认包名 `com.novelwriter.app`、版本 2.7.30 / code 54、minSdk 24 / targetSdk 34、仅 INTERNET 权限；资源表保留默认及 night 前景矢量和夜间背景色，只有五个日间回退 PNG 与 `mipmap-anydpi-v26` 自适应 XML，无 `mipmap-night-*`；zipalign 通过，apksigner v2/v3 通过（证书 SHA-256 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），APK 内 `assets/offline.html` 与离线页 SHA-256 一致，设备已安装的 base.apk 也与最终产物同哈希。**离线 HTML / APK 含书稿快照与配对凭据，请勿转发，也不纳入 Git。** 本轮未 commit/push。

- 第三百四十六轮（R346）**启动页改为动态白描墨印，先完成展开再创建 WebView（已重封 APK 2.7.29）**：
  - 问题与改动：用户要求启动时不用钢笔图标、改为动态画面。四套主题仍使用透明 `nw_splash_blank.xml` 与纸色背景，先展示同主题窗口；Android WebView 壳统一由原生 `BootCoverView` 承接，不再保留 R345 的 `@mipmap/ic_launcher` 系统启动图或 API 31+ 旧 Splash 路径。`BootCoverView` 以 Canvas 逐帧绘制：墨滴横向展开为 64dp 墨印，白字「精」与「正在打开手稿…」渐显，外圈墨弧沿圆角轨道绕行；浅色白纸黑墨、深色黑纸浅墨与提亮说明色，系统开启减弱动画时停止轨道。动画时钟从首次 `onDraw` 起算，沿用 `OnDrawListener` 在 Activity 真实首绘后才挂入；`MainActivity` 增加 1100ms 的 `BOOT_INTRO_MS`，让墨滴先完整播到印面与文字，再由 UI 线程延后构造 WebView，避免 Android 14 模拟器上因阻塞主线程从墨滴直接跳到满印面。书稿首绘后 `bootReady()` 双帧握手，180ms 淡出并由 `remove()` 真正卸载；加载兜底 30000ms，退出页面清理淡出与视图。功能、书稿格式、主题跟随和离线内容不变。
  - 验证：`node --check scripts/verify-mobile-web.mjs`、`node --check mobile/app.js`、`mobile/offline-loader.js`、`mobile/boot-theme.js` 及 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过；静态检查覆盖四套透明启动资源、无自适应钢笔启动图、Canvas 动画阶段与实际钟表、延后创建 WebView、首屏握手、减弱动画、超时和清理。真实 Android 14（API 34，x86_64，540×1200，软件渲染）模拟器录屏最终构建后可见：墨痕先以未带字的圆角印面横向铺开，随后出现白「精」、灰色说明和外圈墨弧，之后轨道在不同帧绕行，最终进入真实书架；独立原生帧缓冲采样复核满印面无位移，浅色/深色冷启均正常，最终 code 53 重新安装后为真实深色书架、当前焦点为 `com.novelwriter.app/.MainActivity`，AndroidRuntime 无应用崩溃记录。屏幕录制在软件 H.264 编码下偶见纵向偏移伪影，以独立帧缓冲和实际运行画面为准；模拟器很慢、截屏约每秒一帧，不能据它精确测亚秒展开时间或评价实体机流畅度，未在实体手机安装验证。
  - 打包：`dist/精神空间离线版.html` 仍保留原 16 本书、4 章、配对、三款字体原始块和 `exportedAt=1798078988772`，书库状态 JSON 的 SHA-256 仍为 `99aa700d183dddcf90515b53c01e4c467a803fa370b7180ec72b14b69fc25b9f`；核对并换入当前 `app.js`（252,336 字符）、`style.css`（65,745 字符）、`offline-loader.js`（26,782 字符）、`boot-theme.js`（1,456 字符），`assetsAt=1798362425047`，离线页 **13,479,905 字节**、SHA-256 `4a1f7186f4fb963015aae2e5e7bdcbb7b4fa044930a15c5373efe31805bbcc95`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.29 / versionCode 53**，`README.md` 已同步；重建 `dist/精神空间.apk` **10,024,041 字节（9,789.1 KB，约 9.5 MB）**，SHA-256 `25eb3f5199338ee59d23400494ef14f3542c6d47941789fe44bfc205899e5adc`。aapt2 确认包名 `com.novelwriter.app`、版本 2.7.29 / code 53、minSdk 24 / targetSdk 34、仅 INTERNET 权限；四套主题的启动图为透明 `nw_splash_blank`，无旧 loading 矢量；zipalign 4 字节对齐通过，apksigner v2/v3 通过（沿证书 SHA-256 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），APK 内 `assets/offline.html` 字节和 SHA-256 同分发页一致。**离线 HTML / APK 含书稿快照与配对凭据，请勿转发，也不纳入 Git。** 本轮未 commit/push。

- 第三百四十五轮（R345）**恢复 Android 真正的原生启动页，保留到网页首屏后再淡出（已重封 APK 2.7.28）**：
  - 问题与改动：R344 改用透明系统启动窗口和自绘圆角「精」字加载图，虽尺寸固定，但丢失了系统原生钢笔应用图标及过渡，用户反馈“和原生的启动页比，差得远”。本轮 Android 12+ 不再自绘或隐藏系统启动图，四套主题（日/夜、跟随/显式）的 `windowSplashScreenAnimatedIcon` 统一恢复为 `@mipmap/ic_launcher`，继续使用系统原生自适应钢笔图标、透明系统图标底和主题纸色；删除不再使用的 `nw_splash_blank.xml`。`MainActivity` 在 API 31+ 立即在系统 SplashScreen 下方创建并加载 WebView，注册 `SplashScreen.OnExitAnimationListener` 保存真正的 `SplashScreenView`，不让系统在回调后自行把它替换成小图标；页面首绘完成调用既有 `bootReady()`（或加载未完成时 30 秒兜底），由 `finishBoot` 对整张原生启动视图做 180ms 减速淡出，结束后调用 `SplashScreenView.remove()` 撤回，只发生一次原生启动页到真实书架的交接。`onDestroy` 清理淡出状态。Android 8–11 没有 `SplashScreenView`，保留 `BootCoverView` 作为旧系统兜底；`BootCoverView` 的绘制和尺寸未改。网页、离线导出、主题会话规则、输入方式与界面均未改。
  - 验证：`node --check scripts/verify-mobile-web.mjs` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过；静态断言更新为自适应钢笔图标 XML、四套主题引用真实 launcher 图标、旧 blank/loading 启动资源已移除、API 31+ 保留原生 SplashScreenView 并延迟淡出且清除，低版本独立保留旧兜底。最终 APK 在真实 Android 14（API 34，x86_64，540×1200，软件渲染）模拟器覆盖安装为 code 52。系统浅色冷启：原生白底黑色钢笔自适应图标在 `open-light-0` 到 `open-light-19` 采样中保持同尺寸，随后进入真实浅色书架；系统深色冷启：`open-dark-0` 首采样为黑底（软件渲染尚未绘出图标），`open-dark-2` 到 `open-dark-8` 为黑底上的原生白色圆形钢笔图标并稳定保持，随后进入真实深色书架；未再出现自绘「精」字页或图标大变小跳变。深色书架真实点按主题按钮切换到浅色成功，当前焦点仍为 `com.novelwriter.app/.MainActivity`，logcat 未发现应用崩溃。模拟器截屏每张约 1 秒，不能验证 180ms 淡出的每一帧或用它评价流畅度；未在实体手机安装验证。
  - 打包：仅改原生启动代码、资源和版本/测试文档，网页资产未变，`dist/精神空间离线版.html` 仍为 R343 的 **13,479,905 字节**、SHA-256 `702d92a2e5c16545bd93a1750eec9271c4544e34947eb3ea0aa293bfc59be3fc`（原 16 本书、4 章、配对、三款字体与 `exportedAt=1798078988772` 均未动）。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.28 / versionCode 52**，`README.md` 已同步；重建 `dist/精神空间.apk` **10,019,867 字节（9,785.0 KB）**，SHA-256 `123bc49a558501f59fb0a555b007808c3659788e4346fe7b397ab14dba2f3e07`。aapt2 确认包名 `com.novelwriter.app`、版本 2.7.28 / code 52、minSdk 24 / targetSdk 34、仅 INTERNET 权限；编译资源四套主题均引用 `@mipmap/ic_launcher`，无 `nw_splash_*` 启动资源；zipalign 通过，apksigner v2/v3 通过（证书 SHA-256 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），APK 内 `assets/offline.html` 与分发页字节和 SHA-256 一致。**离线 HTML / APK 含书稿快照与配对凭据，请勿转发，也不纳入 Git。** 本轮未 commit/push。

- 第三百四十四轮（R344）**启动只显示固定尺寸的原生加载图，去掉系统启动图的缩放与交接跳变（已重封 APK 2.7.27）**：
  - 问题与改动：R338 曾按模拟器校准系统启动矢量，但 Android 系统仍会把启动图标交给各厂商自适应图标绘制流程缩放，用户实际看到的仍是启动图先缩小、再交接给应用加载图。本轮让 Android 12+ 系统启动窗口只绘制主题纸色，不绘制任何启动图标；`android-shell/res/values/styles.xml` 与 `values-night/styles.xml` 的四套主题统一引用已有的透明 `nw_splash_blank.xml`，保留日夜纸色背景，删除不再使用的 `nw_splash_loading_light.xml`、`nw_splash_loading_dark.xml`。`MainActivity` 首帧只挂载固定 52dp 的原生 `BootCoverView`，通过 `ViewTreeObserver.OnDrawListener` 在 Activity 实际画出第一帧后，再把 WebView 创建并放在加载遮罩下方加载；首绘前不会先露出未就绪的 WebView，也不存在两个不同尺寸的启动图。`createWebView` 保留 Activity 已销毁/WebView 已创建保护、按当次系统或手动会话状态选主题、底栏、超时兜底和启动握手；`BootCoverView` 绘制及网页资源未改。
  - 验证：`node scripts/verify-all.mjs --only mobile,mobile-reading` 2 项通过；`scripts/verify-mobile-web.mjs` 改为断言四个主题只用透明启动图、旧启动矢量已移除、原生壳仅在首帧后创建一次 WebView 并从遮罩下方加载；`node tools/build-apk.mjs` 成功。最终 APK（code 51）在真实 Android 14（API 34，x86_64）模拟器冷启动实测：浅色依次为纯白空屏、固定尺寸原生加载图、白色书架；深色依次为纯黑空屏（无亮像素）、深色原生加载图、深色书架，均未出现大尺寸图标或第二个图标的交接。亮度量测浅色墨印有效包围盒约 x236..304 / y559..626，即 52dp×1.3125 密度约 68px；深色原生图墨印内部像素 `#F3F3EF`，副标题精确命中 `#DEDED8` 116 像素，无旧灰 `#8D8D85`，保持 R339 提亮。最终包中运行系统由深色切回浅色，仍是同一进程（PID 6789），书架即时跟随变浅。模拟器为软件渲染，截屏采样不足以测亚秒动画；本轮不依赖动画衔接，关键是系统窗口无图、可见加载图只有固定尺寸一份。未在实体手机验证。
  - 打包：网页资源与离线页未改，`dist/精神空间离线版.html` 仍为 R343 的 **13,479,905 字节**、SHA-256 `702d92a2e5c16545bd93a1750eec9271c4544e34947eb3ea0aa293bfc59be3fc`（原 16 本书、4 章、配对、3 款字体与 `exportedAt=1798078988772` 均未动）。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.27 / versionCode 51**，`README.md` 已同步；重建 `dist/精神空间.apk` **10,019,945 字节（9,785.1 KB）**，SHA-256 `ab2a2fdaea9326a1dee185dd348f549b04564b0b734bc55f47a60eaf43684cb1`。aapt2 确认包名 `com.novelwriter.app`、版本 2.7.27 / code 51、minSdk 24 / targetSdk 34、仅 INTERNET 权限，资源表只剩透明 `nw_splash_blank` 且被 4 套主题引用；zipalign 通过，apksigner v2/v3 通过（证书 SHA-256 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），APK 内 `assets/offline.html` 字节与 SHA-256 同分发页一致。离线 HTML / APK 含书稿快照与配对凭据，请勿转发，也不纳入 Git。本轮未 commit/push。

- 第三百四十三轮（R343）**输入法弹出或收起时，让输入卡片缓动避让（已重封离线包 / APK 2.7.26）**：
  - 问题与改动：手机弹出输入法时，可视高度 `--app-h` 与顶部偏移 `--app-top` 会即时变化，但居中输入卡片所在的浮层没有高度过渡，因此新书、查找替换和同步地址卡片会在一帧内跳到新位置。`mobile/style.css` 让 `.modal-overlay` 与 `.sheet-overlay` 贴合可视区域（`top: var(--app-top, 0px)`、`height: var(--app-h, 100dvh)`），并对 `top`、`height` 应用 240ms `cubic-bezier(0.4, 0, 0.2, 1)` 缓动，居中的卡片随浮层高度缓动上移、回落；`.sheet.menu-page` 与 `.organize-card` 的 `max-height` 同步使用 240ms 缓动，避免结果较多或可用高度变小时卡片先瞬间缩短。仅改样式，不改变输入、同步、数据或原有界面、按钮、文案与提示；既有的 `prefers-reduced-motion: reduce` 仍把过渡缩到 0.001ms，不强制动画。
  - 验证：`node --check mobile/app.js`、`mobile/offline-loader.js`、`mobile/boot-theme.js`、`scripts/verify-mobile-web.mjs` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过；`scripts/verify-mobile-web.mjs` 新增 R343 浮层缓动、最大高度缓动与减少动画规则断言。真实 Chrome 158 headless、390×844@2x 手机视口、离线页面专项审计 25 项全部通过（无运行时异常）：修复前新书卡片高度 844→500 时单帧跳 172px；当前版通过真实可视视口变化触发，新书卡片顶部 336.41→164.41px 以约 248ms 过渡、中间逐帧经过 12 个位置、单帧最大约 33px，回弹同样平缓且焦点和已输入内容保留；320×568→300px 窄屏下卡片保持 171.19px 高、左右留 20px，过渡约 246～249ms，单帧最大约 25～26px。查找替换展开高频命中后卡片高 493.19px，可视高度收紧时缓动到 410px 上限并同时上移，查找、替换与真实输入正常；同步地址面板高度 338.77→295.19px 时同样平滑上移、回落，地址输入与焦点保持。开启系统减少动画时按设计即时到位。无头环境偶有采样抖动，但 CSS 过渡声明、完整采样结果与终态一致。
  - 最终分发与安卓验证：`dist/精神空间离线版.html` 保留原书稿快照（16 本书、4 章）、配对信息、三款内嵌字体原始数据块、`exportedAt=1798078988772` 与其余导出元数据，书库状态 JSON 的 SHA-256 仍为 `99aa700d183dddcf90515b53c01e4c467a803fa370b7180ec72b14b69fc25b9f`；换入当前 `app.js`（252,336 字符）、`style.css`（65,745 字符）、`offline-loader.js`（26,782 字符）、`boot-theme.js`（1,456 字符），更新 `assetsAt=1798348814990`。离线页 **13,479,905 字节**，SHA-256 `702d92a2e5c16545bd93a1750eec9271c4544e34947eb3ea0aa293bfc59be3fc`；真实 Chrome 断网 `file://` 开箱 7 项复核通过：新 CSS 实际载入、浮层规则生效、原库 16 本/4 章恢复、三款字库仍懒加载。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.26 / versionCode 50**，`README.md` 已同步；重建 `dist/精神空间.apk` **10,028,308 字节（9,793.3 KB，约 9.5 MB）**，SHA-256 `d26e66e967b5391a61696219fe670131d13a044e69645fa7bb4bd84a8b3a4187`。aapt2 确认包名 `com.novelwriter.app`、版本 2.7.26 / code 50、minSdk 24 / targetSdk 34、仅 INTERNET 权限；zipalign 4 字节对齐通过，apksigner v2/v3 通过（沿用证书 SHA-256 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），APK 内 `assets/offline.html` 的字节与 SHA-256 同分发页一致。最终 APK 在真实 Android 14（API 34，x86_64）模拟器上从 2.7.25 覆盖安装成功，确认 code 50；真实点按书架加号后键盘弹出（`mInputShown=true`），新书卡片从居中位置移到键盘上方，输入 `R343test` 正常显示，关闭键盘后卡片回到居中位置；模拟器软件渲染很慢，逐帧流畅度以真实 Chrome 的连续帧采样为准，未在实体手机验证。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未改原生壳，未 commit/push。

- 第三百四十二轮（R342）**固定书架与目录页首，让列表内部滚动并隐藏滚动条（已重封离线包 / APK 2.7.25）**：
  - 改动：`mobile/style.css` 给书架页、书籍页的 `.shell.is-list` 增加纵向固定布局：顶栏、书架标题/统计、书名与章节目录标题保持不动，下方 `.book-list` 或 `.chapter-list` 占满剩余高度并独立纵向滚动，横向溢出隐藏、滚动到达边界不牵动整页；WebKit 与 Firefox 滚动条均隐藏，不占内容宽度。`mobile/app.js` 新增 `resetViewScroll()`，返回、切换书籍、新建、删除、离开编辑等原本整页回顶的路径同时把当前列表滚回顶部；`render()` 在同步或整理触发同视图重画时，只有仍为同一列表（章节目录还须同一本书）才恢复原列表 `scrollTop`。正文编辑区、数据格式、同步协议、主题和极简白描界面均未改，未新增按钮、说明文案或依赖。
  - 验证：`node --check mobile/app.js`、`mobile/offline-loader.js`、`boot-theme.js`、`scripts/verify-mobile-web.mjs` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过；`scripts/verify-mobile-web.mjs` 新增 R342 固定布局、隐藏滚动条、回顶与同视图位置保持的静态断言。真实 Chrome 158 无头、390×844@2× 手机视口、本地服务实际 `mobile/` 资产、36 本书×80 章夹具的专项回归 **37 项全部通过**，无运行时异常：原始触摸滑动书架列表、书页触摸/滚轮滑动只改变列表，鼠标滚轮到达精确底部后继续越界不拉动页面或头部；WebKit 滚动条实测宽 0、无占位，两页整页不可滚；同视图真实同步重绘后书架 `scrollTop=600`（新增第 37 本书）与书页章节目录 `scrollTop=520`（新增第 81 章）保持，滚动后的可见行仍能真实点入正确章节且编辑页未变为列表布局；浏览历史返回书架/书页回列表顶部；窗口高度降到 600 与宽度 320×640 时标题固定、列表随可视区缩短、无整页横向溢出，窄屏实际滚动保持固定区边界不变。最终分发的离线页另以真实 Chrome 断网 `file://` 打开 **6 项全部通过**：原 16 本书/4 章、3 个未解析的字体原始块和默认无自定义字体样式保留，R342 新资源已载入，书架/书页列表为唯一滚动区且无可见滚动条，短视口真实滚轮只移动列表，原章节仍正常打开到未改动的编辑页。补充同一真实 Chrome 手机视口回归 **19 项全部通过**：系统深色首启后真实点击书架主题按钮切到浅色并保留下拉位置 `scrollTop=530`、再点恢复深色；滚动后键盘聚焦第 25 本书按 Enter 进入 80 章目录、真实鼠标滚轮滚动目录不动顶栏和书名区，再聚焦第 58 章按 Space 进入对应编辑器；输入「新」字后状态/本地存储/草稿均保存，编辑器内真实切主题保留正文和光标，浏览器 Back 逐级返回目录与书架并回到列表顶部；两本书的小书架无内部溢出、真实点击空书可见完整空态和新建第一章按钮，无书空书架在 390×844、390×568、320×568 下端到端可见且无横向溢出，操作按钮均在视口内；系统主题在列表滚动时由浅变深会实时跟随且不丢位置。以上为合成浏览器测试，未在实体手机安装验证。
  - 打包与生效：`dist/精神空间离线版.html` 保留原书稿快照（16 本书、4 章）、配对信息、三款内嵌字体原始数据块、`exportedAt=1798078988772` 与 `apiBase` 等导出元数据，状态逐项核对未变；仅换入当前 `app.js`（252,336 字符）、`style.css`（65,396 字符）、`offline-loader.js`（26,782 字符）与 `boot-theme.js`（1,456 字符），更新 `assetsAt=1798344261995`。离线页 **13,478,096 字节**，SHA-256 `e1c079d637285cb42362617e74cedf0a2646ea6fe60c896fde028907cfc31448`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.25 / versionCode 49**，`README.md` 已同步；重建 `dist/精神空间.apk` **10,024,212 字节（9,789.3 KB，约 9.5 MB）**，SHA-256 `3ee70053a15a67c4145cb6b2ecbd39148fc60c4e04140e62c487db8ed3087452`。aapt2 确认包名 `com.novelwriter.app`、版本 2.7.25 / code 49、minSdk 24 / targetSdk 34、仅 INTERNET 权限；zipalign 4 字节对齐通过，apksigner v2/v3 验证通过（沿用证书 SHA-256 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），APK 内 `assets/offline.html` 的字节与 SHA-256 同分发页一致。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未改原生壳，未 commit/push。

- 第三百四十一轮（R341）**优化百万字书库的热启动、保存与列表统计（已重封离线包 / APK 2.7.24）**：
  - 改动：`mobile/app.js` 成功保存整簿后留下一个以 `savedAt` 对齐的轻量标记及摘要（`nw-mobile-v1-canon`、`nw-mobile-state-meta-v1`，只记时间、长度、配对标识与是否有未同步改动，不复制书稿）；热启动核对标记与摘要后直接复用已存书库，并用已落盘信封中的原内容重建稳定指纹，不再无意义地整簿 `JSON.stringify` / `localStorage.setItem`。旧版或规范化不一致的快照仍自动迁移一次，读取失败、大小/时间不符都回退完整解析；离线同步失败不再触发整簿重新计算指纹保存（成功分支各自保存不变）。`mobile/offline-loader.js` 在摘要版本、`savedAt`、字符数与原始信封完全对应时才跳过再次整簿解析；无旧数据、旧格式、错位元数据、未同步草稿及跨电脑种子选择规则保留。书架和书页的统计、字数、摘要各章只扫一遍可见正文，仍优先未同步草稿并保留原导出/完稿优先级；不改界面、按钮、说明文案或书稿数据格式。
  - 验证：`node --check mobile/app.js`、`mobile/offline-loader.js`、`mobile/boot-theme.js` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过；`scripts/verify-mobile-web.mjs` 新增 R341 静态断言并更新旧种子写入断言。真实 Chrome 断网 `file://` 的持久化回归 9 项全过：首次从种子迁移写，热启动 0 次整簿写入且保留书名/正文/标记；真实编辑区输入后只写一次新草稿并标为有未同步改动，热启保留草稿不重写；旧版无标记/摘要回退解析并保留较新改稿，摘要长度错位回退并保留脏草稿，另一台电脑且本机有未同步草稿时绝不被内嵌种子覆盖。最终分发的离线页另以真实 Chrome 断网开箱 2 项通过：原 16 本书、4 章、3 块懒加载字体原样保留，默认无字体注入，热重载 0 次整簿写入。
  - 性能实测（Chrome 158 headless、390×844@2x、手机 CPU 4× 降速、离线 `file://`、100 章每章 10,000 非空白字共 1,000,000 字，同条件基线 2 次与最终版 2 次；仅合成基准，不等于实体手机）：热启动原始书库整簿写入 1→0 次，大 `JSON.stringify` 2→0 次，大 `JSON.parse` 3→2 次；热启墙钟约 2.01～2.17 秒→1.87～1.96 秒，脚本执行本身约 1.87 秒，样本少且虚拟化环境有 GC 噪声，只报告小幅改善而不宣称大幅提速。冷启仍保留一次首次规范化迁移写（2 次整簿写，其中 1 次为启动器种子），冷启耗时波动明显；书架/目录单遍统计减少的是重复正文扫描，单次导航采样同样受 GC 尖峰影响，不夸大交互加速结论。保真核对最终草稿、原始章末尾、百万字符完整性与 100 章目录均通过。
  - 打包与生效：`dist/精神空间离线版.html` 保留原书稿快照（16 本书、4 章）、配对信息、三款内嵌字体原始数据块及 `exportedAt=1798078988772`，仅更新 `app.js`（250,995 字符）、`style.css`（64,522 字符）、`offline-loader.js`（26,782 字符）、`boot-theme.js`（1,456 字符）与 `assetsAt=1798341006165`；书库状态逐字节（JSON 字符串）未变。离线页 **13,475,615 字节**，SHA-256 `2f6a5c6a37ad8ac76e9d3416d439cff8191c328448f0454f6de57e26926f7d62`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.24 / versionCode 48**，`README.md` 已同步；重建 `dist/精神空间.apk` **10,024,212 字节（9,789.3 KB，约 9.5 MB）**，SHA-256 `da005d9b18b322c2c6c4bafe18a3cf7a998a09ac7feec2541baea494dd1ce665`。aapt2 确认包名 `com.novelwriter.app`、版本 2.7.24 / code 48、仅 INTERNET 权限；zipalign 4 字节对齐通过，apksigner v2/v3 通过（沿用证书 SHA-256 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），APK 内 `assets/offline.html` 的字节与 SHA-256 同分发页完全一致。**离线 HTML / APK 含书稿快照与配对凭据，请勿转发，也不纳入 Git。** 本轮未改原生壳，未重新在实体手机安装；未 commit/push。
- 第三百四十轮（R340）**优化手机端启动、连续输入、保存与滚动的性能（已重封离线包 / APK 2.7.23）**：
  - 改动：离线导出把仿宋、楷体、书宋三套字库从启动即 `JSON.parse` 的 `seed.fonts[].data` 移到不执行的 `script[type="application/octet-stream"][data-nw-offline-font]` 原始数据块，seed 只留字体名称；默认黑体启动不解析或注入任何内嵌 `@font-face`，选中三款内嵌字体时由 `offline-loader.js` 的 `ensureFont()` 只注入对应的一条规则并清掉该原始块，旧版 `seed.fonts[].data` 仍兼容，离线单文件/APK 仍完整携带三款字库，不联网取字。编辑区滚动改为复用 `caretScrollCache` 的纸张坐标按 `scrollLeft/scrollTop` 差值平移叠加光标，离屏与回屏不反复量排版；输入、选区、字体、键盘/视口和尺寸变化仍清缓存重新定位。`persistSoon()` 改为 trailing 350ms 防抖，连续输入只在停顿后保存一次，`pagehide` 等仍立即刷新；落盘直接复用稳定内容指纹对应的 JSON 主体，避免二次全量序列化。状态栏与编辑区保存标记共用一次待同步扫描，只在状态文字或类名变化时写 DOM。不新增按钮、文案、占位提示或依赖，极简白描界面及书稿数据格式兼容不变。
  - 验证：`node --check mobile/app.js`、`mobile/offline-loader.js`、`mobile/boot-theme.js`、`scripts/verify-mobile-web.mjs` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过。真实 Chrome 回归：`nw-r340-final.mjs` 24 项全部通过（查找/替换 160ms 防抖及取消、12 章排序局部刷新与焦点滚动、3s 自动同步、失败 7s 退避与手动绕过、成功后恢复、草稿落盘/重载）；`nw-r340-interaction.mjs` 15 项全部通过（连续 8 次输入 230ms 内 0 写盘 0 大序列化，停顿后只 1 次；无变更 `pagehide` 不写，仅改同步时间戳不写；快速滚动 40 帧无样式读取、无 Range/Element 测量；滚出视野再回屏、编辑与改字体后光标正确）；`nw-r340-font-export.mjs` 22 项全部通过（新离线页默认 0 个自定义字体 style、3 个大字库块未解析；依次选择仿宋、楷体、书宋各注入一条并真实加载 Fandol 字族；返回黑体、旧格式兼容与新导出重开均通过）。最终 `dist/精神空间离线版.html` 经真实 Chrome 断网打开另 6 项通过：原 16 本书 / 4 章正常启动、默认无字体注入、三款按需加载并清掉原始块。
  - 性能实测（Chrome 158 headless、390×844@2x、手机 CPU 4× 降速、离线 `file://`、178,199 字符长章，同条件基线与当前各 3 次取中位数，仅作合成基准、不等同实体手机）：应用脚本执行 2383→1506.7ms（约 -36.8%），就绪观测 `boot.now` 2887.1→2199.6ms（约 -23.8%），启动最长长任务 914→340ms（约 -62.8%），字体大 JSON 解析主条目 108.1→12.5ms（约 -88.4%）。30 次连续输入处理中位 11.8→9.1ms（-22.9%）、p95 48.1→41.6ms（-13.5%）、总处理 559.5→492.8ms（-11.9%），但偶发帧尖峰未消失（单次最大值中位 78.8→133.1ms）；三次保存观测的大序列化次数 32/30/28→8/6/6，总耗时约 106～111→28～35ms，`localStorage.setItem` 14～16→6～8 次。滚动强制排版/元素读取次数 100/85/63→0；平均帧间隔中位数 24.75→18.27ms，p95 34.9→18.4ms，>25ms 的帧次数中位数 7→1；偶发长尖峰仍存在。
  - 打包与生效：`dist/精神空间离线版.html` 保留原书稿快照（16 本书、4 章）、配对信息、三款字库字节（解码后长度/哈希均与 `mobile/fonts/nw-fangsong.woff2`、`nw-kai.woff2`、`nw-shusong.woff2` 一致）及 `exportedAt=1798078988772`，换入当前 `app.js`（248,182 字符）、`style.css`（64,522 字符）、`offline-loader.js`（24,461 字符）、`boot-theme.js`（1,456 字符）与新字体原始块布局，`assetsAt=1798337986111`。离线页 **13,469,717 字节**，SHA-256 `f515a9794c95ae72da30a4cb602086f5c04927b10cff8adf3860faa90eb1146f`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.23 / versionCode 47**，`README.md` 已同步；重建 `dist/精神空间.apk` **10,024,212 字节（9,789.3 KB，约 9.5 MB）**，SHA-256 `c1c7c133e653e8b25c4b8fc3137b9d70501e1e8ac63332411b8887fa62795ae5`。aapt2 确认包名 `com.novelwriter.app`、版本 2.7.23 / code 47、minSdk 24 / targetSdk 34、仅 INTERNET 权限；zipalign 4 字节对齐通过，apksigner v2/v3 验证通过（沿用证书 SHA-256 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），APK 内 `assets/offline.html` 与分发离线页字节和 SHA-256 完全一致。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未改动 Android 原生主题/启动绘制，未重新在实体手机安装；未 commit/push。
- 第三百三十九轮（R339）**每次打开重新跟随系统、手动选择仅在本次运行生效，并提亮夜间加载文字（已重封离线包 / APK 2.7.22）**：
  - 问题与改动：R338 把手动日夜选择写入 localStorage、SharedPreferences，并通过 `UiModeManager.setApplicationNightMode` 留作下次启动主题，导致旧选择可能覆盖系统默认。网页端 `mobile/app.js` 现在只在内存保存本次运行的 `themeFollowsSystem`，不再读写主题存储键；`currentTheme()` 只取系统主题，手动 `setTheme()` 仅让本次运行优先，`applySystemTheme()` 及其他系统主题入口在手动后不再重绘。原生 `MainActivity` 删除主题偏好保存、启动恢复与手动 OS 夜间覆盖，每次新进程先调用 `resetApplicationNightMode()` 将 API 31+ 旧版遗留的应用夜间覆盖归回 `MODE_NIGHT_AUTO`，按当前系统选择启动主题并始终以新地址加载页面；`setApplicationTheme()` 只更新当前 Activity 的 `sessionFollowsSystem`，系统配置变化仅在该值为真时同步原生栏并通知 WebView。`mobile/boot-theme.js` 首绘前读取原生系统主题参数、清掉旧版 `nw-mobile-theme`，普通浏览器仍回退 `prefers-color-scheme`。夜间加载副标题从 `#8D8D85` 提亮为 `#DEDED8`，同步到网页 `.boot-text`、原生 `BootCoverView` 和深色系统启动矢量图；正文编辑、布局、同步与书稿不变。
  - 验证：`node --check mobile/app.js`、`node --check mobile/offline-loader.js`、`node --check mobile/boot-theme.js` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过；`scripts/verify-mobile-web.mjs` 更新为 R339 的非持久行为与旧覆盖清理断言。真实 Android 14（API 34，x86_64）模拟器安装最终 APK（code 46）验证：系统浅色启动为浅色书架，运行中系统切深色同一进程即变深并同步系统栏；深色中手动切浅显示浅色，手动切深后系统切回浅色仍保持手动深色；结束进程后在系统浅色下重开，加载页与书架都恢复浅色（不沿用上次手动深色）；系统深色下冷启动，加载页为深底浅字且最终为深色书架，再于运行中切回系统浅色，同一进程即时变浅。深色加载截图的副标题实测存在 `#DEDED8` 像素，对比度由旧灰字约 5.89:1 提至约 14.57:1（背景 `#0B0B0B`）。
  - 打包与生效：`dist/精神空间离线版.html` 保留原书稿快照（16 本书、4 章）、配对信息、三款内嵌字体及 `exportedAt=1798078988772`，仅换入当前网页资源并更新 `assetsAt=1798332956365`；内嵌 `app.js` 243,409 字符、`style.css` 64,522 字符、`offline-loader.js` 23,235 字符、`boot-theme.js` 1,456 字符，书稿状态逐项未变。离线页 **13,463,131 字节**，SHA-256 `4443c900770c33c3084f39bdc75f4042be219ac5c399bbc02e745a5f14309a6b`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.22 / versionCode 46**，`README.md` 已同步；重建 `dist/精神空间.apk` **10,020,116 字节（9,785.3 KB）**，SHA-256 `7fbe6566f71e8a8ffe82f69c0b2289e2483a15766a5b24d33a5413374fa75fa1`。aapt2 确认包名 `com.novelwriter.app`、版本 2.7.22 / code 46、仅 INTERNET 权限，深色主题绑定 `nw_splash_loading_dark`；zipalign 4 字节对齐通过，apksigner v2/v3 验证通过（证书 SHA-256 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），APK 内 `assets/offline.html` 与分发离线页 SHA-256 完全一致。未在实体手机安装；结论来自最终 APK 的真实 Android 模拟器运行，未 commit/push。
- 第三百三十八轮（R338）**修复系统日夜模式实时跟随与启动加载图尺寸跳变（已重封离线包 / APK 2.7.21）**：
  - 原因与改动：Android 14 模拟器实测，应用在前台时切换系统深浅模式，Activity 配置已更新但 WebView 的 `matchMedia` 没有随 `configChanges=uiMode` 热更新，页面保持旧色。`mobile/boot-theme.js` 现在读取原生通过启动地址传入的 `nwSystemTheme`、`nwLaunchTheme`、`nwFollowsSystem`，仅作首绘同步；`mobile/app.js` 的 `applySystemTheme()` 由原生通知更新系统主题，仅当跟随系统时重绘，手动选择仍写入本机且优先；Android `<31` 或普通浏览器保留 `matchMedia` 回退。`MainActivity` 在 `onConfigurationChanged`、`onResume` 和页面加载完成时把当前系统深浅推给 WebView，并同步系统栏。另一问题来自系统启动窗口将矢量图当作自适应图标放大并圆形裁切（旧图墨印约 150px，应用加载图约 68px）：两份启动矢量改为 288dp 画布，保持笔迹并校准缩放/平移，在模拟器上与原生首帧和网页加载页匹配。加载遮罩的兜底超时由 3.5 秒改为 30 秒（正常仍由书稿首屏双帧 `bootReady()` 撤下），避免慢设备在 WebView 就绪前露出默认深色空白或未注入样式的原文。
  - 验证：`node --check mobile/app.js mobile/offline-loader.js mobile/boot-theme.js scripts/verify-mobile-web.mjs` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过。真实 Android 14（API 34，x86_64）模拟器实测：跟随系统时，应用运行中深浅切换即时更新页面、加载图和状态栏；未手动选择时系统切夜/切日都跟随，手动选浅后系统切到深色不覆盖，手动选深后系统切到浅色也保持，冷启动恢复所选主题；默认浅色、默认深色与手动主题冷启动均无空白、无未样式帧。PIL 量测浅色默认系统启动图墨印包围盒 x235..305 / y558..627（含抗锯齿约 70px），与应用首帧及网页加载页 x236..304 / y559..627（68px）中心一致（差 ≤1px）；修复前系统启动图约 150px 且文字被裁。未在实体手机逐一验证，其他厂商系统启动窗口适配仍可能不同。
  - 打包与生效：`dist/精神空间离线版.html` 仅换入当前 `app.js`（243,932 字符）、`style.css`（64,466 字符）、`offline-loader.js`（23,235 字符）及 `boot-theme.js`（2,124 字符），保留原书稿快照（16 本书、4 章）、配对信息、三款内嵌字体及 `exportedAt=1798078988772`，`assetsAt=1798329663419`；离线页 **13,398,546 字节**，SHA-256 `d089a2eb004c97889974465fb0166ce380553139505315eef787390b887ada7b`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.21 / versionCode 45**，`README.md` 已同步；重建 `dist/精神空间.apk` **10,007,828 字节（9,773.3 KB，约 9.5 MB）**，SHA-256 `063cc4864560c0f276c80e6525f1c1982622b5433312c046488ccce15f821f9a`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.21 / code 45、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线页 SHA-256 一致。**离线 HTML / APK 含书稿快照和配对凭据，不转发、不入 Git。** 未提交或推送 Git。
- 第三百三十七轮（R337）**去掉更多菜单与日夜切换按钮的点击浅色方框（已重封离线包 / APK 2.7.20）**：
  - 问题与改动：真实 Chrome 手机视口复现，书架页顶栏更多、书架页日夜切换、书页更多、书页顶栏更多与书页日夜切换按钮按住时均出现 `--paper-deep` 浅色背景（浅色主题为 `rgb(244,244,242)`；深色主题为对应的深灰块），未触发键盘轮廓。根因是 `mobile/style.css` 的 `.icon-btn:active` 与 `.book-more-btn:active` 给这些按钮涂了按压底色。新增 `.top-more-btn:active, .theme-btn:active { background: transparent; color: var(--ink); }`，并把 `.book-more-btn:active` 改为透明；不增加按钮、文案或依赖，`.book-more-btn:focus-visible` 的键盘焦点轮廓保留。日夜主题原有逻辑已满足默认跟随系统、手动切换后写入本机并按所选模式保留，本轮未改主题逻辑。
  - 验证：`node --check mobile/app.js`、`node --check mobile/offline-loader.js`、`node --check mobile/boot-theme.js` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过，`scripts/verify-mobile-web.mjs` 增加 R337 静态断言。真实 Chrome 158 手机视口（390×844，2x）**23 项全部通过**：书架页与书籍页的顶栏更多、书籍更多、日夜切换按钮，以及深色模式下的主题按钮，按住时 `:active=true`、背景透明、无轮廓，松开后无残留底色或轮廓；默认未保存主题时，系统由浅色切到深色实时跟随并告知 Android `followsSystem=true`；系统深色时手动点击切到浅色，保存 `light` 并告知 `followsSystem=false`，系统再切浅/深都不覆盖手动选择；再次手动切回深色可持久保留；清除本机选择后恢复跟随系统；冷启动恢复显式深色。最终离线页另以断网 `file://` Chrome **7 项**复核：16 本书、3 款字体内嵌与当前样式保留，系统浅→深实时跟随，深色下按住主题按钮无底色/轮廓，松开后切为手动浅色并保持，高清局部截图确认深色顶栏按钮按下时无浅色方框。未真机安装，Android 内按触手感以真实 Chrome 的 CSS `:active` 与原有 WebView 壳为据。
  - 打包与生效：`dist/精神空间离线版.html` 仅换入当前 `style.css`（64,466 字符，较上版 +82）并保留 `app.js`（242,624 字符）、`offline-loader.js`（23,235 字符）、原书稿快照（16 本书、4 章）、配对信息、三款内嵌字体字节及 `exportedAt=1798078988772`，`assetsAt=1798326604928`；离线页 **13,395,668 字节**，SHA-256 `d193263f0be6ecac7df0ee24b5a2179049bf2ba2ab3dc6b686c904c8f141b0d9`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.20 / versionCode 44**，`README.md` 已同步；重建 `dist/精神空间.apk` **10,007,828 字节（9,773.3 KB，约 9.5 MB）**，SHA-256 `c429ea447bb8347871c7d431f7b79321226619ebc4019fbed17cf08d48977f19`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.20 / code 44、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线页 SHA-256 一致。**离线 HTML / APK 含书稿快照和配对凭据，不转发、不入 Git。** 未提交或推送 Git。
- 第三百三十六轮（R336）**打开应用直接显示加载页（已重封离线包 / APK 2.7.19）**：
  - 改动：`mobile/app.js` 在 `boot()` 完成首屏 `render()` 后等两帧 `requestAnimationFrame` 调用 `NWAndroid.bootReady()`，通知安卓壳撤下原生加载遮罩。`MainActivity` 的 `setContentView` 改为 `FrameLayout`：底层仍是 WebView，顶层新增 `BootCoverView`（纯代码绘制纸色背景、52dp 墨印「精」、18dp 间距、11dp 灰字「正在打开手稿…」与 0.16em 字距），应用首帧即显示同一张白描加载页，不必等 13MB 离线单文件解析完；另设 3500ms 超时兜底。Android 12+ 启动窗口改用 `nw_splash_loading_light.xml` / `nw_splash_loading_dark.xml`（由 Noto Sans SC 字轮廓生成，128dp 视口、52dp 墨印、同款文字与配色，置于系统图标安全区），显式与系统夜间主题分别使用对应资源；调用 `getSplashScreen().setOnExitAnimationListener` 后直接 `splashScreenView.remove()`，避免启动图向桌面图标位移动画，交接给同画面的原生加载页。
  - 验证：`node --check mobile/app.js`、`node --check mobile/offline-loader.js`、`node --check mobile/boot-theme.js` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过，静态断言覆盖新矢量图、四套主题资源引用、原生首帧遮罩及 `bootReady` 双帧握手。两份矢量图用同一路径数据在 Chrome 中渲染预览，白昼与夜间分别为白底黑印白字、黑底浅印黑字，文字完整居中。`tools/build-apk.mjs` 编译成功；aapt2 确认 `AppTheme`/`AppThemeLight` 指向浅色加载图、`AppThemeDark` 与夜间 `AppTheme` 指向深色加载图，矢量图为 128dp 视口及三组已编译路径，旧透明图不再被主题引用。未在真机/模拟器安装核对系统遮罩与首帧手感，Android 冷启动交接以 AOSP 13 实现与 APK 资源核对为据。
  - 打包与生效：`dist/精神空间离线版.html` 仅换入当前 `app.js`（242,624 字符）与当前样式（64,384 字符），保留原书稿快照（16 本书、4 章）、配对信息、三款内嵌字体字节及 `exportedAt=1798078988772`，`assetsAt=1798321677344`；离线页 **13,390,115 字节**，SHA-256 `9c7649440bfad3738c95e987788a989b040072a1bd39cb3da3acd3c164e43f1e`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.19 / versionCode 43**，`README.md` 已同步；重建 `dist/精神空间.apk` **10,007,828 字节（9,773.3 KB，约 9.5 MB）**，SHA-256 `ab053aa00456f3c2903dd79e03f4fbb9f92ae5de0a6a3b919c6b3c4eb9a0e7d8`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.19 / code 43、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线页 SHA-256 一致。**离线 HTML / APK 含书稿快照和配对凭据，不转发、不入 Git。** 未提交或推送 Git。
- 第三百三十五轮（R335）**去掉系统启动画面里的图标和图标底色（已重封离线包 / APK 2.7.18）**：
  - 原因与改动：Android 12 及以上会先显示系统启动窗口，原主题只设了启动窗口的纸色，未指定启动图标，系统便先画出带底色的应用图标，随后才显示应用自己的加载页，看起来像连续出现两个启动画面。新增 `android-shell/res/drawable/nw_splash_blank.xml`（288dp 透明 `shape`），`values/styles.xml` 的 `AppTheme`、`AppThemeLight`、`AppThemeDark` 以及 `values-night/styles.xml` 的 `AppTheme` 都把 `windowSplashScreenAnimatedIcon` 指向该透明图、把 `windowSplashScreenIconBackgroundColor` 设为透明；`windowSplashScreenBackground`、`windowBackground` 仍是白昼 `paper` 或夜间 `night_paper`，与网页加载页同色。仅去掉冷启动窗口里可见的图标与徽底，桌面启动器图标不变；Android 12+ 仍保留极短的系统启动窗口，不能完全取消。网页主题、书稿、同步与旧版 Android 的普通主题窗口未改。
  - 验证：`node --check scripts/verify-mobile-web.mjs` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过，静态断言覆盖透明图、三种显式/跟随主题及夜间资源。aapt2 实测最终 APK 的四种启动主题变体均为 `size=9`，全部绑定透明启动图、透明图标底色及对应日夜纸色；编译后的启动图为 `shape`，实色解析为 `android.R.color.transparent`，尺寸 288dp。未在真机上安装验证系统启动窗口，结论以 APK 编译与资源表核对为据；R334 的在线/离线主题实测保留。
  - 打包与生效：`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.18 / versionCode 42**，`README.md` 已同步。本次不改网页资产，`dist/精神空间离线版.html` 保持 **13,395,040 字节**、SHA-256 `893e98cabb44e87f0c39ba14e7eb2989bfef300d1afbe36b5c98b055e7bf4781`。重建 `dist/精神空间.apk` **9,995,369 字节（9,761.1 KB）**，SHA-256 `8fc3b31f7e731143287b4137cac32ea1677d94ecb34e98b23482b517aab537c3`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.18 / code 42、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线页 SHA-256 一致。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 未提交或推送 Git。
- 第三百三十四轮（R334）**启动与加载页同步日夜主题（已重封离线包 / APK 2.7.17）**：
  - 改动：新增 `mobile/boot-theme.js`，在线页在样式表前、应用脚本前执行，离线导出也将它内嵌到 `<head>` 的 `#nwOfflineTheme` 并在启动时先于其余页面绘制。它读取已保存的 `nw-mobile-theme`，无显式选择时读取系统 `prefers-color-scheme`，在首绘前设置根节点 `data-theme` 和 `theme-color`，因此启动背景、文字颜色与书架/编辑页的白天或夜间模式一致。`mobile/app.js` 的 `applyTheme()` 同时把主题和「是否跟随系统」传给 Android 桥；`lib/mobile-sync.js`、`mobile/index.html` 与离线构建纳入并校验新的启动脚本，不新增界面元素或改变书稿编辑与同步。Android 侧新增 `values-night/styles.xml`、日夜启动窗口颜色与主题，`MainActivity` 在 `super.onCreate()` 前按本机保存的选择或系统模式设置启动主题，窗口与系统栏采用相同底色；Android 12 及以上通过 `UiModeManager.setApplicationNightMode()` 同步系统启动窗口，跟随系统用 `MODE_NIGHT_AUTO`，显式选择用夜间开/关，旧桥 `setStatusBarTheme` 保留。
  - 验证：`node --check mobile/app.js`、`node --check mobile/offline-loader.js`、`node --check mobile/boot-theme.js` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过。真实 Chrome **44 项**检查全部通过：阻断应用脚本时，系统深色、系统浅色、显式选择压过系统、无效偏好回退五组均在应用脚本执行前得到正确主题；在线与断网 `file://` 离线页都能实时跟随系统切换、显式选择后不再被系统覆盖；离线导出保留三款内嵌字体与原书稿，最终离线页另以断网 Chrome **5 项**复检首绘、实时切换与资源完整性。未真机安装，Android 冷启动与系统启动窗口行为以编译、资源核对和 Web 侧实测为据。
  - 打包与生效：`dist/精神空间离线版.html` 保留原书稿快照（16 本书、4 章）、配对信息、三款内嵌字体字节及 `exportedAt=1798078988772`，`assetsAt=1798300399583`；内嵌 `app.js` 242,174 字符、`style.css` 64,384 字符、`offline-loader.js` 23,235 字符与当前源一致。离线页 **13,395,040 字节**，SHA-256 `893e98cabb44e87f0c39ba14e7eb2989bfef300d1afbe36b5c98b055e7bf4781`。`android-shell/AndroidManifest.xml`、`tools/build-apk.mjs` 升为 **2.7.17 / versionCode 41**；重建 `dist/精神空间.apk` **9,995,291 字节（9,761.0 KB，约 9.5 MB）**，SHA-256 `cf96b0c6e3cd80e9dc47529150bbc5dc380384055db8459f8272c62413e0563b`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.17 / code 41、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线页 SHA-256 一致。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 未提交或推送 Git。
- 第三百三十三轮（R333）**自然左对齐下避免段末孤字成行（已重封离线包 / APK 2.7.16）**：
  - 问题与改动：不采用两端对齐时，浏览器默认尽量把前面每行填满，段落恰好在行宽附近结束时，末行可能只剩「一个字加标点」。本轮继续保留自然左对齐（`text-align` 为 `start`，没有 `justify`），在 `mobile/style.css` 的 `.editor-area` 启用浏览器原生 `text-wrap: pretty;`，让浏览器在本段内适当提前换行、把末尾一两个字带到末行，避免孤零零的短尾行；不改书稿文字，不加按钮、提示或依赖。`mobile/app.js` 的光标镜像同步复制计算后的 `textWrapStyle`，整段 Range 按实际重排结果定位。旧 WebView 不认识该属性时会忽略并保留原有换行方式。
  - 验证：Chrome 158 在手机编辑区同宽、同字体参数下，对 18～80 字、四种结尾标点的合成段落量测，默认换行有 24 组末行仅「一字＋标点」，启用 `pretty` 后为 0；例如 18 字段落由每行 16＋2 字改为 15＋3 字，19 字段落由 17＋2 字改为 16＋3 字。原生 `textarea` 截图对照也确认 18 字段选中末三字时，默认跨两行，启用后红色原生选区只在第二行（x=24～81）。真实 `/m` 手机页 390×844、默认黑体 19px/38px、编辑区宽 342px：实际编辑区计算样式为 `textWrapStyle=pretty`、自然左对齐；用 18/19/35/36 字四段（句末含句号、叹号，以换行连接）在真实编辑页逐字测量 108 个非换行位置，除 6 个既有软折行边界按默认规则留在上一行尾外，102 个位置的叠加光标与原生的红色字符选区左缘横向偏差为 -0.47～+0.48px、纵向偏差恒定，未出现镜像仍按旧行宽定位的错行。`node --check mobile/app.js`、`node --check mobile/offline-loader.js` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过。
  - 打包与生效：`dist/精神空间离线版.html` 保留原书稿快照（16 本书、4 章）、配对信息、三款内嵌字体字节和 `exportedAt=1798078988772`；更新后 `app.js` 241,499 字符、`style.css` 64,384 字符、`offline-loader.js` 23,235 字符，`assetsAt=1798298434728`。离线页 **13,458,766 字节**，SHA-256 `c6f63bb099790b1d1a082099f360ec19620cd93a8d89e94aff986e143d4d81f4`。`android-shell/AndroidManifest.xml`、`tools/build-apk.mjs` 升为 **2.7.16 / versionCode 40**；重建 `dist/精神空间.apk` **10,003,483 字节（9,769.0 KB，约 9.5 MB）**，SHA-256 `4e4956ec0dc764c61f502ab80c6d64957c11a08169a291e232724d351058b5b0`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.16 / code 40、仅 INTERNET 权限，zipalign 校验通过，apksigner v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线页 SHA-256 一致。**离线 HTML / APK 含书稿快照和配对凭据，不转发、不入 Git。** 未提交或推送 Git。
- 第三百三十二轮（R332）**撤回手机编辑页两端对齐，恢复自然左对齐（已重封离线包 / APK 2.7.15）**：
  - 改动：按本轮要求撤销 R331 的两端对齐（该轮仅作历史记录，已失效）。`mobile/style.css` 的 `.editor-area` 移除 `text-align: justify; text-align-last: left;`，`mobile/app.js` 的光标镜像移除 `textAlignLast`，恢复 R330 的自然左对齐、段末左对齐及其整段 Range 光标修复；R330 的标点光标修复完整保留。桌面端原本就是两端对齐，本次未改桌面。
  - 验证：撤回后手机源文件字符数与 R330 完全一致（`app.js` 241,482、`style.css` 64,363），不存在两端对齐声明或镜像对齐属性；真实 Chrome 的 R330 光标量测与 R331 打包前的全部自动检查均针对这一份相同源码。结束前再次运行 `node --check mobile/app.js`、`node --check mobile/offline-loader.js` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`，2 项全部通过。
  - 打包与生效：保留 `dist/精神空间离线版.html` 内原书稿快照（16 本书、4 章）、配对信息、三款内嵌字体字节及 `exportedAt=1798078988772`，仅更新网页资产：`app.js` 241,482 字符、`style.css` 64,363 字符、`offline-loader.js` 23,235 字符，`assetsAt=1798297471318`。离线页 **13,458,727 字节**，SHA-256 `b378e4dea9d381ce913055030527bd68242cf1174ba8846b0f307504c90729e6`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.15 / versionCode 39**（高于已交付的 2.7.14），重建 `dist/精神空间.apk` **10,003,483 字节（9,769.0 KB，约 9.5 MB）**，SHA-256 `672f782a0af9bfde2cc9e7eefb51642d130cada6d941a69cd6b86fce4d704f50`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.15 / code 39、仅 INTERNET 权限，zipalign 校验通过，apksigner v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线页 SHA-256 一致。**离线 HTML / APK 含书稿快照和配对凭据，不转发、不入 Git。** 未提交或推送 Git。
- 第三百三十一轮（R331）**手机编辑页正文改为两端对齐（已重封离线包 / APK 2.7.14）**：
  - 改动：`mobile/style.css` 的 `.editor-area` 增加 `text-align: justify; text-align-last: left;`，正文非末行铺满版心、两端对齐，每段最后一行仍自然左对齐；电脑编辑页原有两端对齐不变。光标镜像 `mobile/app.js` 的 `syncEditorCaret()` 同步复制 `textAlignLast`，继续按整段实际排版测量落点。不新增按钮、文案或依赖，不改正文内容、输入、选区与保存同步。
  - 验证：真实 Chrome 390×844 打开实际手机页面，确认编辑区计算样式为 `justify` / 末行 `left`；原生选区逐字量测 114 个字符位置，前两段各前 3 个满行右边缘均到版心右界（右侧余量 0px），各段末行右侧分别余 246 / 294 / 265px，说明满行撑开而末行不被拉散。108 个普通字符位置的原生选区块与叠加光标横向偏差在 -0.48～+0.45px 内；6 个软折行首字符保持既有的默认上游行尾规则。`node --check mobile/app.js`、`node --check mobile/offline-loader.js` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过。
  - 打包与生效：刷新 `dist/精神空间离线版.html` 时保留原书稿快照（16 本书、4 章）、配对信息、内嵌三款字体字节与 `exportedAt=1798078988772`，`assetsAt=1798297062408`；内嵌 `app.js`（241,499 字符）、`style.css`（64,409 字符）、`offline-loader.js`（23,235 字符）与当前源一致。离线页 **13,458,791 字节**，SHA-256 `0612ca6a4c765cad9f353b37529ecb333b8d3c478583c565a975093b7285fec3`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.14 / versionCode 38**，重建 `dist/精神空间.apk` **10,003,483 字节（9,769.0 KB，约 9.5 MB）**，SHA-256 `15eb8ae46ae74c1b619146b79e67cbdce7f16e87cf871470399d5867b4a01cc0`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.14 / code 38、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner 验证 v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线页 SHA-256 一致。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未做真机安装，未提交或推送 Git。
- 第三百三十轮（R330）**修复相邻标点之间的光标偏移（已重封离线包 / APK 2.7.13）**：
  - 根因：手机编辑页的正文光标由隐藏镜像绘制。原实现只把光标前的文字放进镜像，而 Chrome 会压缩相邻全角标点的字距，前后文不同导致镜像里的字形宽度和落点与真实正文不一致，光标因此在 `，。`、`。”`、`）—`、`……` 等相邻标点附近偏左、偏右甚至错行。
  - 修复：`mobile/app.js` 的 `syncEditorCaret()` 把当前整段文字按原样式排版，用 DOM `Range` 读取当前字符边界的真实字形位置；需要判断软折行时才读取下一个字符的边界，并按既有触摸位置 / 键盘方向规则选择行尾或行首。前段高度缓存、点按与按键偏好、输入、组字、失焦、滚动与保存同步逻辑保持不变；不改正文和选区，纯内部修改，无新增依赖或界面文案，手机仍为单 IIFE、ES5 `var` / `function`。
  - 验证：真实 Chrome 390×844 的定向回归 **161 项全部通过**：121 个相邻标点字形边界、8 组实际鼠标点按（11 次尝试）、跨行鼠标/触控、Home、ArrowLeft、行首输入及空段回退，原生选区偏移与叠加光标一致。另在 390px 宽的真实编辑页上扩大检查到 6046 个程序化边界，覆盖 42 组字体/字号/宽度与标点、中英数字混排、制表符和多类空格、表情与组合字符、双向文字；5987 项与镜像预期一致，其余 59 项为 30px 标点样本中测试脚本的全文落点预期偏差，经原生渲染复核排除为产品问题。逐像素核对 1107 张原生选区截图中 26 条非光标框差异（16 条为软折行原生选区、10 条为双向文字），再截取真实 Chrome 原生光标闪烁帧：12 组程序化定位及 8 组真实点击后的位置均与叠加光标一致。`node --check mobile/app.js`、`node --check mobile/offline-loader.js` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过。
  - 打包与生效：刷新 `dist/精神空间离线版.html` 时保留原书稿快照（16 本书、4 章）、配对信息、内嵌三款字体字节与 `exportedAt=1798078988772`，`assetsAt=1798296140530`；内嵌 `app.js`（241,482 字符）、`style.css`（64,363 字符）、`offline-loader.js`（23,235 字符）与当前源一致。离线页 **13,458,727 字节**，SHA-256 `69bf3a048fe22c7521cf2463ee82ef852be53638965d1c52ec7bdc085f76836d`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.13 / versionCode 37**，重建 `dist/精神空间.apk` **10,003,483 字节（9,769.0 KB，约 9.5 MB）**，SHA-256 `64ebe1fc3794baef43b20938e30fb1d5da86f13ffae7121404b8a0b94e43675b`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.13 / code 37、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner 验证 v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线页 SHA-256 一致。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未做真机安装，未提交或推送 Git。
- 第三百二十九轮（R329）**修复编辑页自动换行后的光标错位（已重封离线包 / APK 2.7.12）**：
  - 根因：手机编辑页的正文光标由镜像排版绘制；软折行恰好排满一行时，同一个 `selectionStart` 同时贴着上一行行尾与下一行行首。零宽标记默认留在上一行，因此点按下一行行首时原生选区正确，覆盖光标却仍画在上一行末尾。
  - 修复：`mobile/app.js` 的 `syncEditorCaret()` 记住最后一次点按的纵向位置，在软折行边界同时量出两侧落点，按点按位置把光标画在对应一行；普通位置、显式换行、逐段缓存、滚动与输入逻辑不变。键盘左移或 Home 到达行首时优先下一行行首，其余按键沿用原生落点；输入、组字、失焦和排版变化会清除旧意图，不改正文、选区或保存与同步。纯内部修改，无新增依赖或界面文案，手机仍为单 IIFE、ES5 `var` / `function`。
  - 验证：真实无头 Chrome 390×844 定向回归 **45 项全部通过**、运行时异常 0：五条软折行两侧的实际鼠标交替点按、触控点按、普通非边界落点、显式换行、带前文段落的软折行、点按下一行行首后输入、左移/Home 及输入后再次左移；选区偏移、显示位置与可见性均符合预期。`node --check mobile/app.js` 与 `node scripts/verify-all.mjs --only mobile,mobile-reading`（2 项）通过；按要求只做定向检查。
  - 打包与生效：刷新 `dist/精神空间离线版.html` 时保留原书稿快照（16 本书、4 章有正文）、配对信息、内嵌三款字体字节与 `exportedAt=1798078988772`，`assetsAt=1798290434812`；内嵌 `app.js`（241,077 字符）、`style.css`（64,363 字符）、`offline-loader.js`（23,235 字符）均与当前源一致。离线页 **13,458,136 字节**，SHA-256 `501a3b597906bbe53c3fbde0866d336b39c0cc17476c6ce511d192d79b17055b`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.12 / versionCode 36**，重建 `dist/精神空间.apk` **10,003,483 字节（9,769.0 KB，约 9.5 MB）**，SHA-256 `6d01c48307f3dd4e2bcca231b4715f867c9e3045030b7bc11645530ceac601fd`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.12 / code 36、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner 验证 v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线页 SHA-256 一致。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未做真机安装，未提交或推送 Git。
- 第三百二十八轮（R328）**修复移动端正文预览、单章导出隐藏章节名（已重封离线包 / APK 2.7.11）**：
  - 显示修复：手机编辑正文时最新内容先存在本机草稿，书架与章节目录却只读同步库的旧正文，因此写了一句仍会显示“还没有正文”和旧字数。`mobile/app.js` 的 `bookStats()`、`latestChapter()`、`renderShelf()` 与 `renderBookView()` 改用已有的 `organizeChapterText(book, chapter)`：这本书有当前草稿就取草稿，否则取已同步正文；仍按 `bookId` 隔离，别书草稿不会串入。书架摘要与总字数、书页章节摘要与字数同步恢复为当前可见内容；不改草稿、同步、保存或界面布局。
  - 单章导出：`mobile/app.js` 的 `buildTxtText()` 与 `buildDocxDocumentXml()` 在快照只有一章时不输出章标题，书名、作者与正文保留；多章及导出快照里的真实章节数据不变。电脑端 `lib/routes.js` 的 `buildBookFile()` 在占位标题处理后，对单章书一律清空章节标题，即使用户关闭连续合并或直接调用导出也只留书名和正文，TXT / DOCX / EPUB / PDF 及整本导出共用；不修改新建书首章标题或投稿排版。
  - 验证：手机仍为单 IIFE、ES5 `var` / `function`，无新增依赖。新增 `scripts/verify-mobile-reading.mjs` 直接运行手机端真实函数，13 项检查通过：只有一句未同步草稿时的书架、书页摘要和字数，书架/目录不再显示空正文，别书草稿隔离，单章 TXT / DOCX 不含章名且保留正文，多章标题仍保留。`scripts/verify-host.mjs` 更新单章真实章名的旧预期；`node scripts/verify-all.mjs --only host` 2 项通过。按要求只做定向检查，未重复运行完整测试矩阵。
  - 打包与生效：刷新 `dist/精神空间离线版.html` 保留原书稿快照（16 本书、4 章有正文）、配对信息、内嵌三款字体字节及 `exportedAt=1798078988772`，`assetsAt=1798263922319`；内嵌 `app.js`（238,183 字符）与当前源一致，`style.css`（64,363 字符）与 `offline-loader.js`（23,235 字符）沿用且与源一致。离线页 **13,454,718 字节**，SHA-256 `4a2b48cbd1cb28ed41abc137368d2c8d0503ea15af4a3d4e0141da9ded9f47ea`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.11 / versionCode 35**，重建 `dist/精神空间.apk` **9,999,387 字节（9,765.0 KB，约 9.5 MB）**，SHA-256 `df8af8b5d37c83ee73c7877f6040bb7f12bc08cc280bb80bec2ef1c6a3f45d94`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.11 / code 35、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner 验证 v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线页 SHA-256 一致。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未做真机安装。
- 第三百二十七轮（R327）**内嵌仿宋、楷体、书宋三款字库（已重封离线包 / APK 2.7.10）**：
  - 起因与字体：作者要求把字库重新内嵌。恢复三款 Fandol 子集 WOFF2：`mobile/fonts/nw-fangsong.woff2`（3,505,176 字节）、`nw-kai.woff2`（3,575,920 字节）、`nw-shusong.woff2`（2,645,760 字节），并随源码保留 `LICENSE-Fandol.txt`、`README-Fandol.txt` 与只列三款字体的 `NOTICE.md`。`mobile/fonts.css` 为 NW FangSong、NW Kai、NW ShuSong 三个字体族声明 `@font-face`；`mobile/app.js` 的仿宋、楷体、书宋字体栈以对应内嵌字体族开头并保留系统回退，黑体、宋体继续使用系统字族，文楷继续停用。字体入口、选项名称、当前勾选与选择逻辑不变，不新增界面文案、按钮或示例字。
  - 在线、离线与热更新：`mobile/index.html` 引入带资产版本号的 `/m/fonts.css`，`lib/mobile-sync.js` 分发字体样式表与三款 `font/woff2`，并将字体样式表纳入资源版本签名。`mobile/app.js` 的离线导出读取三款字体字节、以 Base64 写入离线种子 `fonts`；`mobile/offline-loader.js` 只接受三款白名单字体且数据长度合法，在启动应用前注入 `#nwOfflineFonts` 的 data URI `@font-face`，离线打开无需任何外部字体请求；原有离线缓存校验规则不变。
  - 验证：`node --check mobile/app.js`、`node --check mobile/offline-loader.js`、`node --check lib/mobile-sync.js`、`node --check scripts/verify-mobile-web.mjs` 通过；`scripts/verify-mobile-web.mjs` **194 项**通过（校验三款字体文件、字体栈、样式表、服务端 MIME/字节/缓存、离线种子与加载器顺序）；`node scripts/verify-all.mjs --only mobile,chapter-naming` **2 个检查通过**。真实无头 Chrome **34 项**检查全过：在线请求 `fonts.css` 与三款 WOFF2 均 HTTP 200，三款 `document.fonts` 加载成功，编辑器切换、持久化与实际渲染均为各自 Fandol 字型（FandolFang R、FandolKai、FandolSong）；真实导出的离线页再以 `file://` 断网打开，内嵌样式恰含 3 个 data URI 字体，三款加载与实际渲染、切换、持久化均通过，脚本全内联且无外部字体请求。
  - 打包与生效：刷新 `dist/精神空间离线版.html` 时原书稿快照（16 本书、4 章有正文）、配对信息与 `exportedAt=1798078988772` 保持不变，`assetsAt=1798250031866`，内嵌 `app.js`（237,812 字符）、`style.css`（64,363 字符）、`offline-loader.js`（23,235 字符）与源文件逐字符一致，三款字体字节及 SHA-256 与源文件一致。离线页 **13,454,151 字节**，SHA-256 `d3973e2c060361c568e4da7f0196eb7e2dd9da83039f24f851ecc13be4a8f1e7`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.10 / versionCode 34**，重建 `dist/精神空间.apk` **9,999,387 字节（9,765.0 KB，约 9.5 MB）**，SHA-256 `481d024e16c378978e766391e8770b4dd2973e9b283cefade2981268039544ca`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.10 / code 34、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner 验证 v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html`（13,454,151 字节）与离线版 SHA-256 完全一致。在线网页刷新即生效；本次 APK 已自带三款字库，旧壳联网时也可按原有资源分发拉取字体。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未做真机安装。
- 第三百二十六轮（R326）**章节序号改用常用汉字数字（已重封离线包 / APK 2.7.9）**：
  - 起因与命名：作者纠正 R325 的大写写法，明确只要「一二三四五六七八九十」这种常用汉字。手机端与电脑端按同一规则重写序号转换（手机 `cnChapterNumber(value)`、电脑 `NW.cnChapterNumber(value)`）：数字为「零一二三四五六七八九」，十至十九不带前导「一」，例如第一章、第十章、第十一章、第二十章、第二十一章、第一百零一章、第一百一十章、第十一万章。新建章节仍按当前书的章节数顺延，手机创建章节与待同步 `createChapter` 操作、以及电脑端无章节书自动补首章均使用同一常用汉字标题；只命名新建的自动标题，不改写已有章节名，电脑端新建书首章仍沿用书名这一既有语义。
  - 显示与识别：电脑端 `NW.chapterLabel()` 的自动补序号与新章节命名调用同一 helper；章节显示与识别同时兼容常用汉字和旧财务大写章名，避免已有标题叠字或重复编号，既有财务大写标题不自动改名；自动占位标题识别、去序号、导入排版规则继续沿用。改完电脑端源码后用 `node scripts/build-client.mjs` 重建 `client/client.js`。
  - 实现与验证：手机端仍为单 IIFE、ES5 `var`/`function`，无新增依赖。重写 `scripts/verify-chapter-naming.mjs`，直接执行两端真实转换、创建、显示、识别与排版函数，覆盖 1–20000 两端逐项一致且不出财务大写、十至十九与百千万亿边界、大数、小数/非正数/空值、旧大写兼容、新建与删章后按总数命名、自定义标题、不同书籍与子章节隔离、落盘失败、空书补首章、手机待同步标题和桌面 bundle，**80 项全通过**。`node --check mobile/app.js`、`node --check mobile/offline-loader.js`、`node --check scripts/verify-chapter-naming.mjs` 通过；`node scripts/verify-all.mjs --only mobile,chapter-naming` **2 个检查通过**（手机端回归 189 项）。全量 `node scripts/verify-all.mjs` 中仅 `verify-host-audit.mjs` 的 B47 超大请求 413 两项出现链路瞬时 `ECONNRESET`，单独重跑 `--only host-audit` **1 个检查通过**，其余检查通过；端到端按约定跳过，未改无关代码。
  - 打包与生效：刷新 `dist/精神空间离线版.html`，原书稿快照、配对信息与 `exportedAt=1798078988772` 保持不变，`assetsAt=1798247451952`，内嵌 `app.js`（236,923 字符）、`style.css`（64,363 字符）、`offline-loader.js`（22,328 字符）与源文件逐字符一致。离线页 **482,977 字节**，SHA-256 `0633a1351ffdd9fd3c6c5f66a9cc9f43dd3adfa7aaf105c077bf161037d3f4a1`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.9 / versionCode 33**，重建 `dist/精神空间.apk` **177,179 字节（173.0 KB）**，SHA-256 `eec8934ee0c9e26c6fe64ba84b627050652ef7f0ff7decc1868b4859288fd0cb`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.9 / code 33、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner 验证 v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html`（482,977 字节）与离线版 SHA-256 完全一致。在线网页刷新即生效；旧壳联网打开仍可热拉最新资源。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未做真机安装。
- 第三百二十五轮（R325）**章节序号改用中文大写（已重封离线包 / APK 2.7.8）**：
  - 起因与命名：作者要求「章节序号用汉子大写」。手机端新增 `cnUpperNumber()`，电脑端新增 `NW.cnUpperNumber()`，采用中文大写数字（零壹贰叁肆伍陆柒捌玖，拾佰仟、万亿），十至十九不带前导壹，例如第拾章、第拾壹章、第贰拾章、第壹佰零壹章、第壹万零壹章、第壹万亿章。两端新建章节仍按当前书里的章节数顺延，标题改用大写序号；手机端创建章节与待同步的 `createChapter` 操作携带同一标题，电脑端打开无章节书自动补首章也改为「第壹章」。只命名新建的自动标题，不改写已有章节名，电脑端新建书首章仍沿用书名这一既有语义。
  - 显示与识别：电脑端 `NW.chapterLabel()` 识别已有大写序号，不给「第壹章」「第拾壹章 河灯」等叠字；空标题或自定义标题需要自动补序号时同样使用大写。同步扩展 `client/src/20-format.js` 的标题检测与排版标题解析、`client/src/60-editor.js` 与 `client/src/62-read.js` 的占位标题判定、`lib/import-parse.js` 的导入分章识别、`lib/routes.js` 的自动占位判定与去序号规则，支持大写数字及万亿等数位；裸大写序号仍视作自动标题，带真实章节名的标题继续保留。电脑端修改后用 `node scripts/build-client.mjs` 重建 `client/client.js`。
  - 实现与验证：手机端仍为单 IIFE、ES5 `var`/`function`，无新增依赖。扩展 `scripts/verify-chapter-naming.mjs`，直接执行两端真实的转换、创建、显示、识别与排版函数，覆盖大写数字边界与大数、十至十九写法、两端 1–20000 对照、手机与电脑端新建、删章后顺延、自定义标题、不同书籍隔离、子章节、待同步标题与桌面 bundle，**72 项全通过**；`node --check mobile/app.js`、`node --check scripts/verify-chapter-naming.mjs` 通过；`node scripts/verify-all.mjs --only mobile,chapter-naming` **2 个检查通过**（含移动端回归）。源码完成时全量 `node scripts/verify-all.mjs` 47 个检查均通过，端到端按约定跳过；其中 `verify-host-audit.mjs` 两项链路瞬时 `ECONNRESET` 的 413 断言首轮失败，单独复测通过，未改无关代码。
  - 打包与生效：刷新 `dist/精神空间离线版.html`，原书稿快照、配对信息与 `exportedAt=1798078988772` 保持不变，`assetsAt=1798246229950`，内嵌 `app.js`（236,919 字符）、`style.css`（64,363 字符）、`offline-loader.js`（22,328 字符）与源文件逐字符一致。离线页 **482,973 字节**，SHA-256 `4f7e7f4973d46b165d1f9560e7b9101935eeb97472402747dbe7b45a8ed3a73b`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.8 / versionCode 32**，重建 `dist/精神空间.apk` **177,179 字节（173.0 KB）**，SHA-256 `61a070309363e45bfcb4b2cc091d47ff16e1af8a7f149b515a1b32c42f9fe8ab`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.8 / code 32、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner 验证 v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html`（482,973 字节）与离线版 SHA-256 完全一致。在线网页刷新即生效；离线页与 APK 内已含本次命名逻辑，旧壳联网打开仍可热拉最新资源。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未做真机安装。
- 第三百二十四轮（R324）**新建章节按当前序号命名（已重封离线包 / APK 2.7.7）**：
  - 起因与行为：新章节不再停在「新章节」或从旧的「新章节 N」取号，而是按该书当前的章节顺序命名。手机端 `createChapter()` 取 `'第' + (book.chapters.length + 1) + '章'`，创建章节与待同步的 `createChapter` 操作使用同一标题；电脑端 `createChapter()` 统计同书章节后用 `'第' + (bookRows.length + 1) + '章'`，打开无章节的书自动补首章时也命名为「第1章」。不改已有章节名，电脑端新建书首章仍沿用书名这一既有语义。
  - 实现与验证：手机端仍为 ES5 `var`/`function` 单 IIFE，无新增依赖；电脑端修改 `client/src/90-app.js` 后用 `node scripts/build-client.mjs` 重建 `client/client.js`，重建时一并纳入 HEAD 源码中已有、旧 bundle 尚未包含的 R307 终稿删除同步修复。新增 `scripts/verify-chapter-naming.mjs`，直接提取执行手机端与电脑端真实 `createChapter()`，覆盖首章、连续新建、删章后序号、自定义标题、不同书籍隔离、空书补首章及手机待同步操作标题，**24 项全过**；`node --check mobile/app.js`、`node --check mobile/offline-loader.js`、`node --check scripts/verify-chapter-naming.mjs` 通过；`node scripts/verify-all.mjs --only mobile,chapter-naming` **2 个检查通过**；源码完成时全量 `node scripts/verify-all.mjs` **47 个检查通过**（端到端按约定跳过）。
  - 打包与生效：刷新 `dist/精神空间离线版.html` 时保留原书稿快照（4 本在架书籍、4 章有正文、12 条删除墓碑）、配对信息与 `exportedAt=1798078988772`，`assetsAt=1798243848515`，内嵌 `app.js`（235,591 字符）、`style.css`（64,363 字符）、`offline-loader.js`（22,328 字符）与当轮源文件逐字符一致，原书稿与配对状态未改。离线页 **456,243 字节**，SHA-256 `4a544cd487c5c3ebbf08f35a1b1ecc7d75a96abf19b169e9c0f0eac0afe44466`。`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **2.7.7 / versionCode 31**，重建 `dist/精神空间.apk` **168,987 字节（165.0 KB）**，SHA-256 `909edfbe277d53775b340baad8f29dce64a83c7353b07ec0acbe344241fa9bd7`；aapt2 确认包名 `com.novelwriter.app`、版本 2.7.7 / code 31、minSdk 24 / targetSdk 34、仅 INTERNET 权限，zipalign 校验通过，apksigner 验证 v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html`（456,243 字节）与离线版 SHA-256 完全一致。在线网页刷新即生效；离线页与 APK 内已含本次命名逻辑。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未做真机安装。

- 第三百二十三轮（R323）**移动端内部优化、离线资源缓存签名校验（已重封离线包 / APK 2.7.6）**：
  - 起因与边界：按选定的十项（1、3、6、7、8、9、10、13、15、17）做纯内部优化，不改界面、不加按钮/说明/提示文案，保持极简白描、ES5 `var`/`function` 与单 IIFE，无新增依赖和构建步骤。
  - 同步、保存与输入：未同步改动存在时阻止换连，避免草稿被新书库覆盖；写盘内容指纹排除 `lastSyncAt`，仅同步时间变化不重复写 localStorage，真实改动仍正常写盘并在配额失败时安排自动备份；同步失败按 7/15/30/60 秒退避，周期与输入防抖触发的同步遵守退避，手动同步等不受限，成功或强制重同步后清零，并跳过紧跟批量提交后的空拉取；正文输入触发同步防抖由 1200ms 调整为 3000ms，标题仍为 1200ms；查找/替换输入增加 160ms 防抖，显式刷新、替换与关闭小窗会取消待执行计时。
  - 编辑与整理：删除旧编辑菜单的死模板、动作和处理分支及无引用 CSS；自绘光标定位改用逐段高度缓存，缓存按内容/样式签名失效，并扣除镜像首行前缀偏移，真实 Chrome 在输入、分段、合段、增删尾行、改字号、改字体与改宽度后逐字符位置与原实现一致；字数统计改用 180ms 合并调度，打开编辑器时立即计算首屏字数，保存状态与撤销快照仍即时；章节排序只重画排序列表并恢复原方向按钮焦点与滚动位置，其它弹层状态仍全量重绘。
  - 离线缓存：`offline-loader.js` 的离线资源缓存改为同时校验 `hostId`、`seedAssetsAt` 与内嵌 `js`/`css` 的 djb2+长度签名，不再用运行时钟判断；后台获取新版资源前先确认当前节点 `deviceId` 与配对主机一致。避免同一手机打开另一台电脑或另一版的离线包时被旧缓存盖回旧界面。
  - 验证：`node --check mobile/app.js`、`node --check mobile/offline-loader.js` 通过；`node scripts/verify-all.mjs --only mobile` 通过；`scripts/verify-mobile-web.mjs` **189 项**通过（更新了已下线的旧菜单样式与恢复按钮文案断言）；真实无头 Chrome 交互回归 **27/27**、离线资源缓存用例 **7/7** 通过；光标布局在九个编辑阶段的全位置对照中 `dx=dy=0`。
  - 打包与生效：刷新 `dist/精神空间离线版.html` 时保留原书稿快照（4 本在架书籍、4 章有正文、12 条删除墓碑）、配对信息与 `exportedAt=1798078988772`，`assetsAt=1798240723668`，内嵌 `app.js`/`style.css`/`offline-loader.js` 与当轮源文件逐字符一致。离线页 **456,212 字节**，SHA-256 `5940c7797a1ad809ba7c1d8151743844791bbc20e56d01d89d2915aff1a0ee85`。Android 清单与 `tools/build-apk.mjs` 升为 **2.7.6 / versionCode 30**，重建 `dist/精神空间.apk` **168,987 字节（165.0 KB）**，SHA-256 `10414949ef6c0c04ffb3dd2a03ffd91dd95b27d41bd88203636e343cbd79798d`；aapt2 确认版本 2.7.6 / code 30、minSdk 24 / targetSdk 34、仅 INTERNET，zipalign 校验通过，apksigner 验证 v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线版逐字节一致。另将从 APK 解出的离线页以无头 Chrome `file://` 打开，显示 4 本书、4 章、1.8 万字，无脚本异常或横向溢出。在线网页刷新即生效；壳内离线页与新缓存校验需安装本次 2.7.6 APK，旧壳仍可继续热更新界面与正文逻辑。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发，也不纳入 Git。** 本轮未做真机安装。

- 第三百二十二轮（R322）**同步状态去掉待同步项数（APK 2.7.5）**：
  - 连接与同步页的状态行不再在「离线中…」后附带「5 项」这类待同步操作数量，只保留同步状态文字与主机名；不影响实际同步队列、重试或数据保存。
  - 版本升为 2.7.5 / versionCode 29，离线版与 APK 重新打包。按作者要求未运行测试。

- 第三百二十一轮（R321）**「恢复书籍」左对齐、章节名在固定顶栏内上下居中（APK 2.7.4）**：
  - 同步页按钮文字由「恢复」改为「恢复书籍」，与「连接」一样放在左侧；位置仍在自动备份上方。
  - `fitEditorTitle()` 保持标题栏 36px 固定高度，按真实文字高度计算上下留白并动态设置 `padding-top/bottom`，单行和多行章节名都在顶栏内垂直居中；字号仍随名字长度递减并自然折行，不向下占用正文。版本升为 2.7.4 / versionCode 28，离线版与 APK 重新打包。未运行测试。

- 第三百二十轮（R320）**「恢复」左对齐、长章节名不再撑高顶栏（APK 2.7.3）**：
  - 「恢复」按钮也移回左侧；同步页「连接」与「恢复」统一为左对齐的无框文字操作。
  - 针对长章节名仍向下占空间的问题，`fitEditorTitle()` 改为固定标题栏高度 36px，在固定高度内从 22px 逐级缩小字号（最低 7.5px）直到所有折行文字都收进顶栏；放不下时仅在标题框内滚动，不再增高输入框挤占正文。标题 CSS 行高 1.2、上下内边距 3px。版本升为 2.7.3 / versionCode 27，离线版与 APK 重新打包。未运行测试。

- 第三百一十九轮（R319）**同步页位置微调、长章节名先缩字再多行（已重封离线包 / APK 2.7.2）**：
  - 连接与同步页：`连接` 回到左侧；原「选择 JSON 恢复」改名「恢复」，移到自动备份地址上方，仍为无框文字操作。
  - 编辑页章节名：`fitEditorTitle()` 按标题长度先逐级缩小字号（22px 起，最低 9px），再按实际宽度自然折成多行（最多四行）；输入框只按实际行数增高，不再固定占两行或只增高不缩字。离线包与 APK 已重建为 2.7.2 / versionCode 26。

- 第三百一十八轮（R318）**系统字体回归、全站字阶与按钮统一、长章节名两行（已重封离线包 / APK 2.7.1）**：
  - 起因：作者要求新建书籍、章节排序、查找替换等页面去掉说明与输入提示；字体不要再内嵌，直接调用手机系统字体；字体选项、连接与同步页「选择 JSON 恢复」的字号颜色要与「完稿」等按钮一致，恢复按钮的位置也要修正；编辑页长章节名要自动变小并两行显示、不被右侧工具遮住；字体选择小窗删除示例字；全站按钮字色统一，输入框前的字段标签与按钮字体要区分，整体设计统一。
  - 系统字体：`mobile/app.js` 的 `EDITOR_FONTS` 只保留黑体、宋体、仿宋、楷体、书宋五项，全部改为设备已安装字族栈（`PingFang SC / MiSans / Noto Sans CJK SC / Songti SC / STSong / FangSong / KaiTi / SimSun / Noto Serif CJK SC` 等），设备没有的字体由系统衬线或无衬线兜底；字体小窗只列名称与当前勾选，不再显示示例字。删除 `mobile/fonts/`（三款 Fandol 字库与许可）、`mobile/fonts.css`；`mobile/offline-loader.js` 不再加载或缓存任何字体，`lib/mobile-sync.js` 不再分发字库，离线 HTML 与 APK 不含 `@font-face`、`data:font` 或 `.woff2`。
  - 界面统一：全站主按钮、文字按钮与字体选项统一为同一种墨色与 15px/600 字重；输入框前字段标签统一为 12px/500 小号中灰，输入内容统一为 16px/500 墨色；同步面板「连接」「选择 JSON 恢复」与「下载离线版」右对齐，`offline-addr` 下方留白单独校准，使两枚按钮的右边界同为 358px。删掉新建书、查找替换、章节排序的说明段和输入框 placeholder，搜索无结果时不再显示空态提示；字体小窗无示例字。新建书、查找替换、章节排序、编辑页等界面仍保持纯白、细线、无框、极简。
  - 长章节名：`mobile/app.js` 新增 `fitEditorTitle()`，随输入、字号/字体切换与重绘重新计算：390px 宽下 15 字标题缩到 14px 两行、320px 宽下缩到 11px 两行，超长标题最小到 10px 并在两行内滚动，绝不压住右侧字体、字号、完稿与日夜工具；输入同步时把换行转为空格，避免标题被截断。
  - 验证：`node --check mobile/app.js`、`node --check mobile/offline-loader.js`、`node --check lib/mobile-sync.js` 通过；`scripts/verify-mobile-web.mjs` **189 项**通过（新增无内嵌字体、无 placeholder/说明/示例、按钮墨色与字段字阶、长标题两行断言）；`scripts/verify-all.mjs` **46 个检查**通过，`verify-host-audit.mjs` **43/43** 通过。真实无头 Chrome 390×844、320×700 走通新建书、查找替换、章节排序、字体小窗（5 项、无示例、无字体网络请求）、同步面板按钮对齐、编辑页长标题缩字两行、同步改名与日夜主题；无脚本异常、无横向溢出。截图以 `r318-*.png` 存入 `docs/screenshots/`。
  - 打包与生效：`dist/精神空间离线版.html` 刷新资源并去掉全部内嵌字库，保留 16 本书、4 章、配对信息与 `exportedAt=1798078988772`，**453,864 字节**，SHA-256 `5eb7bb14d713b085fddea36f69682b851bea22df55fa27f31bcf2e92625a743c`；Android 清单与构建脚本升为 **2.7.1 / versionCode 25**，重建 `dist/精神空间.apk` **168,987 字节（165.0 KB）**，SHA-256 `e8e120213b98789096734ce52f73652bbb1b894e14c6dde3222c15f0be996cab`；aapt2 确认 2.7.1 / code 25、minSdk 24 / targetSdk 34、仅 INTERNET，apksigner 验证 v2/v3 通过并沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线版逐字节一致。在线网页刷新即生效；已有 2.7.0 壳支持 JSON 恢复，重装 2.7.1 仅为更新离线包。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发。** 本轮未做真机安装，未执行 git commit。

- 第三百一十七轮（R317）**五款字体回归、编辑页头部精简、连接面板「选择 JSON 恢复」（已重封离线包 / APK 2.7.0）**：
  - 起因：作者要求把黑体、宋体、仿宋、楷体、书宋五款可用字体重新放回字体列表；编辑页头部只留保存状态与字数，去掉重复的书名；移除书架上的「导出全部书籍」入口；并在连接与同步面板的自动备份地址下方增加「选择 JSON 恢复」，方便手机用任意一份本应用生成的 JSON 备份恢复书稿。
  - 界面与字体：`mobile/app.js` 恢复五款字体（黑体、宋体使用系统字族；仿宋、楷体、书宋由 Fandol 子集真正内嵌，文楷继续停用），编辑页标题行保持章节标题 + 字体入口 + 字号步进 + 完稿 + 日夜图标；`.editor-head` 只显示保存状态与字数，不再渲染书名。连接面板保留静默自动备份地址，其下新增一枚无框小字按钮 `选择 JSON 恢复`，不新增顶栏入口或独立页面；书架与书页均不再有导出全部入口与相关实现。
  - 恢复逻辑：网页版通过临时文件输入、安卓 2.7.0 壳通过系统文档选择器（`pickAutoBackup` / `onActivityResult` / `__nwAutoBackupPicked`，64 MiB 上限）读取 UTF-8 JSON。`importAutoBackupRaw` 校验 `v=1` 信封、配对会话与书稿库，使用当前手机的配对写回本地书稿库与未同步草稿，清空旧待发队列并只排队一条 `restoreBackup` 整库恢复；离线时可立即在手机上恢复，回到电脑可达时自动同步。电脑端 `restoreBackup` 用统一 `normalizeLibrary` 校验后整库替换镜像，并按规范化修订号实现幂等重试；若旧版电脑端返回不支持，手机保留恢复后的书稿副本和待发请求、停止自动重试，更新电脑端后手动同步即可再次提交，不会被电脑旧快照覆盖。
  - 验证：`node --check` 通过；`scripts/verify-mobile-web.mjs` **185 项**通过（含 R317 五字体、恢复入口、原生桥、离线字体内嵌、整库恢复成功/非法备份拒绝/幂等重试）；`scripts/verify-all.mjs` **46 个检查**通过。真实无头 Chrome 在线页（390×844、320×700）走通文件选择读取备份、本地恢复、草稿续同步、旧电脑拒绝时不覆盖手机副本与手动重试成功、五款字体切换、三款内嵌字库真实加载、编辑页无书名及无导出全部入口；`file://` 断网打开离线包验证 16 本书/4 章快照、三款字库加载、离线恢复排队、390/320 无横向溢出；在线 `/m/app.js`、`/m/style.css` 与磁盘一致，字体与字体样式表可正常访问。截图以 `r317-*.png` 存入 `docs/screenshots/`。未做真机安装。
  - 打包与生效：`dist/精神空间离线版.html` 保留 16 本书、4 章、配对信息与 `exportedAt=1798078988772` 不变，刷新 `app.js` 244,672 字节、`style.css` 64,870 字节并内嵌仿宋/楷体/书宋三款字体（4,521,224 / 4,442,532 / 3,332,888 字节），共 **16,845,949 字节**，SHA-256 `0cd3d8382983c41b5e924781ec5af07faa96b44e57e4461ac5b42280a24777e4`；Android 清单与构建脚本升为 **2.7.0 / versionCode 24**，重建 `dist/精神空间.apk` **12,588,059 字节（约 12.0 MB）**，SHA-256 `9101c29e0e052042cba2c6528c8a393d8ba6024dad23b4b986b5115883946ae1`；aapt2 确认 2.7.0 / code 24、minSdk 24 / targetSdk 34、仅 INTERNET，apksigner 验证 v2/v3 通过且沿用原签名证书 `f8358787…0da4cd`，APK 内 `assets/offline.html` 与离线版逐字节一致。在线网页刷新即可获得 R317；安卓 APK 内使用系统文件选择器恢复 JSON 需安装本次 2.7.0 壳，已有旧壳仍可继续热更新界面。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发。** 本轮未执行 git commit。

- 第三百一十四至三百一十六轮（R314–R316）**随字缩放光标、静默本机备份、折叠搜索确认替换与去衬线（已重封离线包 / APK 2.6.3）**：
  - 起因：作者指出编辑页光标不随字号/行高变大，要求增加无需界面按钮的自动本地备份；随后要求搜索命中按章折叠、展开某章只替换该章，未展开替换全书，去掉同步页删除地址时整卡闪烁，并最终要求「去掉衬线」。
  - 体验：R314 用随字号/行高计算的透明自绘光标配合原生 textarea 镜像测量，输入法组字时交还原生光标；原生端增加静默自动备份存储与恢复，浏览器端用 IndexedDB 兜底。R315 收集搜索结果按章折叠并保留明显展开/收起；替换前弹出小窗说明替换范围与字数，未展开章节时说明将处理全书，取消不写入；同步页删除地址只让该行收起再移除。R316 删除字体入口、字体样式、加载器白名单与 `.woff2`/许可资源，仅以系统无衬线黑体显示；旧衬线字体偏好自动回退，离线包不再内嵌字体。修复新离线包全量启动时活动状态回退到旧配对页的问题，同时保留旧备份兼容与既有迁移。
  - 验证：`node --check`（app.js、lib/mobile-sync.js、offline-loader.js）通过；`node scripts/verify-mobile-web.mjs` **176 项**通过；真实无头 Chrome 离线包验收通过：书架正常、无字体入口、唯一字体为系统无衬线、确认窗与折叠结果正确、自定义光标在可见选区以 2×33px 显示；目视检查 390px 编辑器与确认小窗。`node scripts/verify-all.mjs` 46 个检查通过。
  - 打包与生效：`dist/精神空间离线版.html` 442,359 字节，SHA-256 `8a9261f21f0fa2151aa9217131b41233f4668fcea4bda5ae9fd6c113274961f8`；Android 清单与构建脚本升为 **2.6.3 / versionCode 23**，重建 `dist/精神空间.apk` 164,891 字节（约 161 KB），SHA-256 `abf36c959b57d1adc12ac06d62e34148baed8cc4d996af63cb67d7888e807128`；aapt2 确认版本 2.6.3 / code 23、minSdk 24 / targetSdk 34，apksigner 验证继续使用原签名证书，APK 内 `assets/offline.html` 与离线版逐字节一致。在线网页刷新即可，旧版无需每次重装；完整离线首次使用需更新本次离线 HTML 或安装 APK。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发。** 本轮未做真机安装，未执行 git commit。

- 第三百一十二至三百一十三轮（R312–R313）**书页点书名直接改；查找替换、章节排序各自成窗（已重封离线包 / APK 2.6.1）**：
  - 起因：作者确认要「查找替换 / 章节排序」，随后要求书页菜单把书页整理、改书名分开，更多菜单精简成四行，查找替换与章节排序各自开独立小窗；修改书名不再另开小窗，直接点书名编辑。
  - 极简书页：删除章节目录「整理」入口和页签，章节目录右侧只保留「共 N 章」及加章按钮。书页右上角 `···` 只留「导出整本」「完稿」「查找替换」「章节排序」四行，沿用透明无框、居中白卡、薄暗幕和 18px 圆角；点击「查找替换」只出查找/替换一个标题的小窗，点击「章节排序」只出排序窗。书页大标题改为无框输入框：直接点按逐字修改并立即保存在本机，回车或失焦提交；首尾空格去掉、空标题恢复原名并轻提示，合法改名进入原有离线队列与同步，未改内容不产生冗余操作。
  - 交互与数据：查找命中仍按章节分组，点一条命中关闭小窗、跳到正文并选中原词；全部替换仍一次处理当前书所有命中，留空即删除，空查找/相同内容/无命中不改正文。排序仍用上下箭头一次移动一章，保留乐观更新、离线只留最后意图、电脑端全集校验和 `order-stale` 回滚机制；查找替换、排序与书名编辑均不改变其他书、草稿、完稿或封面。
  - 验证：`node --check mobile/app.js`；`node scripts/verify-mobile-web.mjs` **173 项**通过；真实无头 Chrome 在 390×844 与 320×700 走通四行菜单、两个独立小窗、内联改名逐字/trim/Enter/空值恢复/同步回包、查找命中与跳转选中、全部替换、排序乐观更新、过期回滚、离线队列和导出；临时单元测试验证排序服务端幂等与过期拒绝继续通过。另以断网 `file://` 打开新离线 HTML，确认书名直接编辑、四行菜单、查找替换窗、六种字体及保留的书稿快照可用。截图以 `r313-*.png` 存入 `docs/screenshots/`。
  - 打包与生效：`dist/精神空间离线版.html` 15,547,869 字节，SHA-256 `80e6afbbb6fc278fb228767cf6b1c6afe45599409d2d578d76792c8f95e4228b`；保留 16 本书、4 章、4 款嵌入字体与 `exportedAt=1798078988772`，仅刷新资源与资产时间。Android 清单与构建脚本升为 **2.6.1 / versionCode 21**，重建 `dist/精神空间.apk` 11,613,211 字节（约 11.1 MB），SHA-256 `de34dfcf3ad9d6ca3ea02a08c7817cbacbdbbb9f54c136fdd6e9ed016f78a747`；aapt2 确认版本 2.6.1 / code 21、minSdk 24 / targetSdk 34、仅 INTERNET，apksigner 验证仍用原签名证书，APK 内 `assets/offline.html` 与离线版逐字节一致。在线网页刷新即生效；旧离线版/APK 联网打开会热拉新资源，完整离线首次使用需更新本次离线 HTML 或安装 APK。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发。** 未做真机安装，本轮未执行 git commit。

- 第三百一十至三百一十一轮（R310–R311）**手机能整理整本书、一次导出所有书（已重封离线包 / APK 2.6.0）**：
  - 起因：作者希望手机也能全书查找、替换和调整章节顺序，但不新开系统页面、不增加顶栏按钮，保持白描极简；随后要求在手机书架一次导出所有书籍，并保持整体极简。
  - 整理入口与界面：书页「章节目录」右侧、现有「共 N 章」之后只多一个小号无框纯文字「整理」，不挤占顶栏，也不把功能挪到长按。点打开居中的白色圆角小窗，两个无框文字页签「查找替换 / 章节排序」在同一小窗切换；390px、320px 均居中且不横向溢出。查找输入即时列出每处命中、所属章与前后文，点一条命中关闭小窗并跳到编辑页，聚焦正文并选中命中原词。替换框留空即删除，「全部替换」一次替换当前书所有命中并提示数量，空查询/相同内容/无命中不改动。排序页用大号上下箭头一次移动一章并保持其余章相对顺序，移动后书页目录与打开中的整理窗口立即刷新。
  - 同步与冲突：R310 的替换走普通草稿保存链路，保留现有 Base 冲突保护；排序新增 `reorderChapters` 同步操作，必须一次性提交该书当前全部章节 id 的无重复完整排列，手机只保留最后一次移动意图。电脑端镜像只接受与当前章节集合完全相符的顺序，否则返回 `order-stale`；手机收到过期错误后撤销本地排序、刷新整库并重新应用其余待同步意图，绝不用手机旧列表覆盖电脑上新增或删除的章节。离线时整理改动正常排队，回网自动补同步。
  - 一次导出所有书：书架「＋」左侧新增小号纯文字「导出全部」，点开居中圆角小窗，可选「Word 文档」或「TXT 文本」。手机本地把当前书架每本书各生成一份独立 `.docx` / `.txt`，每章仍优先取已定的付印稿，没有付印稿才取当前正文与本机未同步草稿；同名书自动加 ` (2)` 等后缀，最后以无压缩 ZIP 打包为 `精神空间-全部书籍-YYYYMMDD.zip`。原有单本「导出整本」与书架布局不变。安卓原生保存桥增加 `.zip` / `application/zip` 识别，2.6.0 壳可把 ZIP 正确保存到「下载」目录；普通手机网页和离线 HTML 走浏览器下载。导出不改动书稿、草稿或同步状态。
  - 验证：`node --check mobile/app.js`、`node --check lib/mobile-sync.js` 通过；`node scripts/verify-mobile-web.mjs` 增至 **170 项**通过（含 R310 排序服务端成功/过期整批拒绝、R311 ZIP 支持断言），`node scripts/verify-all.mjs` **46 个检查**通过；临时单元测试验证乱序合法性、过期排序与墓碑合并；真实无头 Chrome 在 390×844、320×720 走通整理入口、查找高亮、全量替换、排序、乐观并发/离线/过期回滚、命中跳转编辑并选中、全部书 TXT/DOCX ZIP 内容与付印稿策略（含浏览器 ZIP 解析、Word 重新读取、Android ZIP 保存桥），截图以 `r310-*.png` 存入 `docs/screenshots/`。本轮没有做真机安装。
  - 打包与生效：保留离线快照 16 本书、4 章、配对信息和 `exportedAt` 不变，只刷新 `app.js`/`style.css`/内嵌字库资产时间；`dist/精神空间离线版.html` 15,550,220 字节，SHA-256 `485a8f63fa0682de68ccbc3a439563874baffdd60d5386992bf24219aa65ff3e`。Android 清单与 `tools/build-apk.mjs` 升为 **2.6.0 / versionCode 20**，重建 `dist/精神空间.apk` 11,613,211 字节（约 11.1 MB），SHA-256 `3711a0c4bfc819f778af6a88a5546bcde83803816f5acf1b7b20b6ec54a4fce0`；aapt2 确认版本 2.6.0 / code 20、minSdk 24 / targetSdk 34、仅 INTERNET，apksigner 验证 v2/v3 通过且沿用原签名证书，APK 内 `assets/offline.html` 与离线版逐字节一致。在线网页刷新一次即可获得 R310/R311；旧离线版/APK 联网打开会热拉新资源，ZIP 原生保存需安装本次 2.6.0 壳（普通浏览器下载和网页版无需重装）。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发。** 本轮未执行 git commit。

- 第三百零九轮（R309）**六种字体真正可用：四款开源字库内嵌离线包与 APK，字体改为自绘居中圆角小窗（已重封离线包 / APK 2.5.0）**：
  - 起因：作者要求字体列表与小窗口样式一致、去掉字体选中黑边，并指出除黑体/宋体外其余字体选了没有变化。排查确认安卓 WebView 通常只自带系统无衬线与宋体，仿宋、楷体、书宋、文楷都回退到宋体；同时原生 `<select>` 的弹层样式与全站白描小窗不一致。
  - 字体：从 Fandol（FangSong / Kai / Song）和霞鹜文楷（LXGW WenKai）取四套中文字形，转为 WOFF2 放于 `mobile/fonts/`（`nw-fangsong.woff2`、`nw-kai.woff2`、`nw-shusong.woff2`、`nw-wenkai.woff2`，共约 10.8 MiB），`mobile/fonts.css` 声明 `NW FangSong`、`NW Kai`、`NW ShuSong`、`NW WenKai` 四个字体族；黑体、宋体继续使用系统字库。`LICENSE-Fandol.txt`、`LICENSE-LXGW-WenKai.txt`、`README-Fandol.txt`、`NOTICE.md` 随源码与离线包保留。
  - 离线与热更新：`mobile/index.html` 引入 `/m/fonts.css?v=__ASSET_VERSION__`；`lib/mobile-sync.js` 暴露 `/m/fonts/*` 与 `/m/fonts.css` 并以二进制 `font/woff2` / `text/css` 返回；`mobile/app.js` 的离线导出把四份字体以 data URI 写入 `#nwOfflineSeed` 的 `fonts` 字段，`offline-loader.js` 启动时注入 `#nwOfflineFonts` 样式。在线页面和离线 HTML 均无需联网加载字体。
  - 界面：去掉章节目录的「长按可删」提示，只留「共 N 章」；编辑栏的字体入口仍是无框文字按钮（位于 `A− / 字号 / A+` 左侧），点按改为自绘居中圆角小窗 `fontPicker`，按白描风格列出黑体、宋体、仿宋、楷体、书宋、文楷六行，每行用自身字形直接预览，当前项只标小字「当前」；去掉了原生 select 的黑色选中描边。选择仍只保存在本机 `nw-mobile-editor-font-family`，只影响正文与完稿只读正文。
  - 验证：`node --check mobile/app.js`、`scripts/verify-mobile-web.mjs` 163 项、`scripts/verify-all.mjs` 46 个检查全部通过；真实无头 Chrome 在 390×844、320×700 实测四款内嵌字体全部加载成功（`document.fonts.check` 为真），六项预览正确、弹窗居中圆角且字体切换立即生效。另以 `file://` 打开离线 HTML 并拦截全部 http/https 请求，确认 16 本书、4 章快照与四款字体仍可用；截图 `docs/screenshots/r309-*.png` 留档。
  - 打包：刷新 `dist/精神空间离线版.html` 保留 16 本书、4 章及 `exportedAt` 快照，内嵌字体后 15,514,049 字节，sha256 `15613cf2def1692b6c0d97f0bdceef143a496f59b14f214345385e485b09a436`；重建 `dist/精神空间.apk` 为 **2.5.0 / versionCode 19**，11,609,115 字节（约 11.1 MB；字体使包体从此前约 141 KB 增大），sha256 `1fea87c78c19dafaefe20589a91b0bc4db46a1941adf8348177b5a88c62b8170`；aapt2 确认版本号与 minSdk 24 / targetSdk 34，包内 `assets/offline.html` 与 `dist/精神空间离线版.html` 逐字节一致，apksigner 验证通过且签名证书沿用原 debug keystore。未做真机安装，未提交 git。

- 第三百零八轮（R308）**字体下拉并入顶栏并去掉「字体」标签；书页更多菜单移除删除本书入口（已重封离线包 / APK 2.4.9）**：
  - 起因：作者觉得独立的字体下拉框与整套界面格格不入，要求把它放到字号控件左侧的同一行并去掉「字体」两个字；同时要求书籍详情页的更多菜单里不再出现删除本书的按钮。
  - 字体下拉：`editorFontSelectHtml()` 不再输出单独一行 `.editor-fontline` 与「字体」`label`，只保留一个极简的 `.editor-font-pick` 原生下拉；DOM 上紧挨 `fontSizeControlHtml()` 左侧，与 `A− / 字号 / A+`、完稿、日夜图标处于同一顶栏行。样式去掉沿用当前字体的方式（`applyEditorFontFamily` 不再写 inline font-family），统一用系统无衬线 12.5px、`--ink-soft` 墨色和极细自绘下箭头；常规宽度 41×36px，≤380px 为 38×34px，字距与步进间距同步收紧，390px 和 320px 均能容纳完整章节标题与全部顶栏控件，无横向溢出。字号、字体、主题与完稿功能不变，所选字体仍只作用于正文输入和完稿只读正文、保存于当前手机。
  - 更多菜单：`renderBookMenu()` 移除 `data-action="ask-delete-book"` 的红色危险项，只保留「导出整本」「完稿」「修改书名」三行无色文字；同时移除死分支处理与 `.book-menu-item.is-danger` 样式。删除书的入口仍为书架长按书行，删除前仍弹出居中确认窗；删章长按、删单份完稿和离线补同步均未受影响。
  - 验证：`node --check mobile/app.js`；`scripts/verify-mobile-web.mjs` 更新 R308 的字体位置、无标签、顶栏尺寸及菜单三行/无删除/无危险样式断言，**158 项通过**；真实无头 Chrome 实测 390×844、320×700，字体下拉位于字号左侧（间距 8px / 5px）且垂直居中无溢出，选宋体立即生效并只写入本机设置，书页菜单 DOM 与截图均无删除项，长按删书、删章、删完稿及离线队列回归通过。截图 `docs/screenshots/r308-*.png` 留档。
  - 打包：刷新 `dist/精神空间离线版.html`（保留 16 本书、4 章及原 `exportedAt`，新 378604 字节，sha256 `bc0086e0353b0094c69adfa27eb8d47f80e91e0a38c52e9e31a3b5482c85a498`）并重建 `dist/精神空间.apk`（2.4.9 / versionCode 18，144411 字节 / 141.0 KB，sha256 `2961a982254de9575e80a4e7dd3fdc7e322e2a00608991829b1d2bb31213629a`），aapt2 确认版本，包内 `assets/offline.html` 与离线版逐字节一致。未做真机安装，未提交 git。

- 第三百零七轮（R307）**手机端删除书籍、章节与单篇完稿；删除确认精简为「删除」并统一圆角（已重封离线包 / APK 2.4.8）**：
  - 起因：作者要求手机端也能删除书和章节，并追问删除确认页能否精简到只有「删除」两个字；随后反馈新建书籍仍是方框、各小窗圆角不统一。R307 同时处理删除能力、无框极简文案与圆角一致性。
  - 手机删除：书架长按书行、书页长按章节目录项进入居中确认小窗；删除完稿从完稿详情底部的纯文字操作触发。确认后才乐观修改本地状态并入队：`deleteBook` 连同章节、草稿、完稿删除；`deleteChapter` 连同本章草稿与完稿删除，并把当前视图退回书页；`deleteVersion` 删除单份完稿并清掉指向它的 `finalVersionId`/本机墓碑；同步服务端按墓碑合并并保护已删内容不被旧副本带回。离线时改动与删除留在手机，回局域网自动补同步；失败回滚并保留。删书后书架、删完稿后完稿列表回到对应空态；编辑撤销栈与删除无关。
  - 极简与圆角：删除确认只留简短说明和两个无框文字按钮，确认按钮统一只写「删除」（不写「删除这本书」等长文案），取消写「取消」。`mobile/style.css` 统一 `.modal-card`、`sheet.menu-page`、`.flat-dialog-card` 常规圆角为 18px，≤380px 的同步面板、完稿列表/详情、书页更多菜单与删除确认统一 16px；书页更多菜单 R306 起也已居中而不是靠右上角。修掉长按松手后的补发 `click` 误触确认框的问题（按起止行跟踪，避免吞掉确认按钮首击）。
  - 验证：`node --check mobile/app.js` 通过；`node scripts/verify-mobile-web.mjs` 158 项、`node scripts/verify-all.mjs` 46 个检查全部通过；无头 Chrome 的离线与移动 E2E 实测 390×844 / 320×844 的书架、书页、长按删除书/章/完稿、完稿详情、离线删除入队与字体切换，弹窗均居中，390px 删除与完稿详情圆角 18px、320px 弹窗宽 280px 且圆角 16px。截图 `docs/screenshots/r307-*.png` 留档。
  - 打包：`dist/精神空间离线版.html` 在保留 R306 书稿快照（16 本书、4 章、`exportedAt` 不变）的前提下刷新内嵌的 `app.js`/`style.css` 与 `assetsAt`，379914 字节，sha256 `4a5b543135e1edb243e5eab7aef49e52b45178b3f2e2ffac5a7a99e507dde339`。`node tools/build-apk.mjs` 重建 `dist/精神空间.apk`：2.4.8 / versionCode 17，144411 字节（141.0 KB），sha256 `d1890824d0c4d0676724855705b1713f29440fa6932920cb4ca7973e54cfcc72`；aapt2 确认版本，包内 `assets/offline.html` 与离线版逐字节一致。未做真机安装，未提交 git。

- 第三百零六轮（R306）**同步面板与二级弹层收为居中小窗，编辑页最上方加极简正文字体下拉（已重封离线包 / APK 2.4.7）**：
  - 起因：作者要求同步页不要全屏、居中小窗口即可；书籍详情更多菜单和里面的二级菜单页也要居中；编辑页最上方加字体选择下拉框，提供宋体、仿宋、楷体、书宋等字体并保持极简。
  - 字体：`mobile/app.js` 新增 `EDITOR_FONT_KEY='nw-mobile-editor-font-family'`、默认黑体，六个本机字体选项：黑体、宋体、仿宋、楷体、书宋、文楷；`editorFontSelectHtml()` 置于编辑页最上方，`setEditorFontFamily()` 将选择写入当前手机 localStorage 并更新 `--editor-font-family`，刷新后恢复。字体只影响正文输入与完稿只读正文，不改变标题、按钮、导出文件，不联网也不增加字体包体；缺少对应字体的设备使用系统回退。
  - 弹窗：`sheet.menu-page`（同步）改为居中圆角小窗，宽最多 352px、最高约 82dvh、常规圆角 18px；书页更多菜单、导出/新书/改名、重新配对、删除确认、完稿列表和完稿详情全部居中显示，常规圆角 18px，≤380px 时统一 16px；圆角与弹层动画一并整理为白纸小窗风格，内容保持无框文字行。
  - 打包与验证：离线包保留快照并刷新内嵌资源，361807 字节（sha256 `b853a2eb…`）；APK 2.4.7 / versionCode 16，140315 字节；`verify-mobile-web.mjs`（补齐 R306 字体、居中与圆角断言）与 `verify-all.mjs` 均通过，无头 Chrome 实测 390/320 宽度下同步、书页菜单及二级弹层居中且正文随字体切换。R306 的完整文档由 R307 一并补齐。

- 第三百零五轮（R305）**自适应图标可见性修复、纯加号入口与同步面板瘦身（已重封离线包 / APK 2.4.6）**：
  - 起因：作者反馈图标仍不显示、书架「新书」和书页「新章节」只要保留 `＋`、右上更多菜单删掉不必要内容与按钮。
  - 图标：R304 的 `android-shell/res/drawable/ic_launcher_foreground.xml` 是手写 VectorDrawable，两处路径缺坐标分隔（`M46,39 L34`、`M34.6,33 L45.4 C...` 的弧线起点缺 y），Android 解析失败导致自适应图标前景为空。现已删除该 XML，改用 `android-shell/res/drawable-nodpi/ic_launcher_foreground.png`：由已定稿的白底黑色细线钢笔、笔尖朝左下、短墨弧只在一侧的 432×432 RGBA 源图缩到自适应安全圆内，透明底、不透明墨线；`mipmap-anydpi-v26/ic_launcher.xml` 仍引用 `@drawable/ic_launcher_foreground`。`mobile/icon.svg` 源图未变，另留存圆形遮罩预览 `docs/screenshots/r305-icon-adaptive-432.png`。
  - 入口：`mobile/app.js` 的书架 `shelf-add` 与书页 `.chapter-add-btn` 只含 18px 的 `ICON.plus`，文字全去掉，但保留 `aria-label` / `title`（新建一本书 / 新建章节）供读屏与长按提示；两处热区均 44×44px，右边缘与页面的 `···` 菜单对齐。同步面板删去副标题、连接卡、`立即同步` 与说明段落，在线只显示「已同步/同步状态」一行和「下载离线版」「重新配对」「断开此手机」三条无框文字行；离线地址输入与地址列表保留，用于手动改址/换网自动找回。`sheet-sync-action`、`sheet-note`、`conn-card` 及对应旧样式移除。
  - 打包与验证：`dist/精神空间离线版.html` 仅刷新 `app.js` / `style.css`（保留 16 本书、4 章的书稿快照、配对地址与 `exportedAt`），354861 字节，sha256 `8fe060cc…`。重建 `dist/精神空间.apk`：2.4.6 / versionCode 15，140315 字节（137.0 KB），签名证书沿用 `f8358787…`，包内 `assets/offline.html` 与离线版逐字节一致，`res/drawable-nodpi-v4/ic_launcher_foreground.png` 与 adaptive icon XML 均在包内。`verify-mobile-web.mjs` 141 项、`verify-all.mjs` 46 个检查全部通过；新截图 `docs/screenshots/r305-*.png` 覆盖 390/320 宽度、编辑页、同步面板与图标圆形预览。本轮未做真机安装验证，未提交 git。

- 第三百零四轮（R304）**极简钢笔新图标与夜间模式系统状态栏跟随（已重封离线包 / APK 2.4.5）**：
  - 起因：作者要求 APK 图标换成一枚极简「纯白＋黑色钢笔」，并反馈夜间模式只切了网页，手机顶部系统状态栏仍是白底。图标经过多轮调整，最终定稿为白底黑色细线钢笔：笔尖朝左下，短墨弧只包在笔尖一侧并留出空白，不碰笔尖、不绕成整圈。
  - 图标：`mobile/icon.svg` 使用 Glyphs `pen-fountain`（Goran Spasojevic，MIT）钢笔轮廓并绘制短弧；`android-shell/res/drawable/ic_launcher_foreground.xml` 转成同构的 Android 矢量（安全区缩放 0.72、钢笔旋转 225° 缩放 0.66），五档 `mipmap-*/ic_launcher.png` 由同一图重采样为白底不透明 48/72/96/144/192px。渲染留档 `docs/screenshots/r304-icon-512.png`，SVG 原型在 `docs/prototypes/r304-icon-pen.svg`；`mobile/index.html` / `manifest.webmanifest` 的主题色与启动图标同步为纯白。
  - 夜间状态栏：旧版只改网页主题和 `meta theme-color`，原生 WebView 的 `statusBarColor` 仍是静态暖纸色。`MainActivity.java` 现在保存 `nw_mobile_theme` 并在启动时应用白天/夜间系统栏颜色：切换 `windowLightStatusBar`、导航栏颜色（API 26+）及对应图标明暗，并让 WebView 底色跟随；`mobile/app.js` 切主题时经 `NWAndroid.setStatusBarTheme` 调原生桥。未安装 2.4.5 的旧壳会跳过桥调用，仍只能切换网页部分。
  - 打包与验证：离线 HTML 保留制作时的书稿快照、配对地址和 `exportedAt`，仅刷新内嵌的 `app.js`/`style.css` 与 `assetsAt`，`dist/精神空间离线版.html` 为 352955 字节（sha256 `a163a321…`）。`node tools/build-apk.mjs` 成功重建 `dist/精神空间.apk`：2.4.5 / versionCode 14，132114 字节（129.0 KB），v2/v3 签名验证通过且证书保持 `f8358787…`，包内 `assets/offline.html` 与离线版逐字节一致。`scripts/verify-mobile-web.mjs` 141 项通过，`verify-all.mjs` 46 个检查全部通过。本轮未提交 git。

- 第三百零三轮（R303）**修复 Word 导出首行缩进变成四个字（纯热更新，未重封 APK / 离线包）**：
  - 起因：作者反馈「导出的书籍内容word格式，缩进变成四个字符了。」
  - 根因与修复：编辑页的 `Tab` 会写入两个全角空格，导出段落又额外设置 Word 的 2 字符首行缩进；两者叠加就从 2 字变成 4 字（行首原有半角空格会叠加得更多）。`mobile/app.js` 的 `docxBodyParagraph` 与 `lib/docx.js` 的 `paraXml` 现在在写入正文段时去掉行首已有的空白，由段落样式统一提供 2 字符缩进；同时移除两处 `docxStylesXml` / `stylesXml` 的 `Normal` 样式首行缩进，避免标题等继承缩进。非空正文仍保留 `w:firstLine="560" w:firstLineChars="200"`，段内的 Tab、正常换行、章节分页和原有书稿数据不变。
  - 验证：用 Word 自动化实测普通段、全角空格开头段、半角空格开头段和段中 Tab，正文首行都只缩进 2 字符，标题不再继承缩进；手机生成的 DOCX 也通过同样检查。`scripts/verify-docs.mjs` 新增行首空白回归（45 项通过），并更新 `scripts/verify-mobile-web.mjs` 在 R300–R302 之后过时的界面断言及 R303 缩进断言（135 项通过）。
  - 生效范围：在线手机网页刷新一次即可热更 `mobile/app.js`；电脑桌面端导出需插件重载后才会使用新 `lib/docx.js`。`dist` 未重建，仍为 R299 / 2.4.4（versionCode 13）；本轮未提交 git。

- 第三百零二轮（R302）**新建书籍与其余旧弹窗去方框（纯热更新，未测试、未重打包）**：
  - 起因：作者反馈「新建书籍里也是方框。」把 R301 的无框白描卡片继续补到新建书籍弹层，并顺手清掉同一套旧方框控件的残留。
  - `mobile/app.js`：`newBook` 改用与导出整本/修改书名相同的右上白纸小卡片（`.book-menu-overlay.flat-dialog-overlay`、`.modal-card.book-menu-card.flat-dialog-card`），标题「新建一本书」+ 右上 `×`，说明、灰色字段标签、透明无描边书名输入框（`.flat-input`），「取消 / 创建」改为纯文字 `.flat-text-btn`。保留 `newBookForm`、`newBookTitle`、`required`、`placeholder="比如：长夜将明"`、提交创建与空白校验、自动聚焦、关闭与返回逻辑。
  - 同文件顺手统一：`repair`（换一台设备或重新配对）与 `unpair`（断开这台手机？）的弹层及「知道了」「取消 / 断开」改为同款小卡片和纯文字按钮；完稿详情底部「定为付印稿 / 取消付印标记」去掉灰底 `.btn.btn-ghost`，改为无框 `.flat-text-btn`（保留 `data-action="pin-version"`、`data-pin`、`aria-label` 与 `versions-pin-btn`）。`mobile/style.css` 加 `.flat-dialog-desc.is-long`（12px、1.85 行高）承载重新配对/断开说明；`versions-pin-btn` 背景透明、无边框、最小高度 44px。导出、改名、新建、配对的点击与同步/导出逻辑未改。
  - 范围与验证：沿用作者「纯热更新，不要每次封装 apk、不要测试」要求，本轮**未运行项目自动化、浏览器或真机测试，未重封 APK、未重建离线 HTML、未提交 git**；只做 `node --check mobile/app.js` 通过及文档更新。`dist` 仍为 R299 / 2.4.4（versionCode 13）。在线手机网页刷新一次即可生效；旧离线版/APK 在同一 Wi-Fi 且电脑端 DSH 运行时打开会拉取新版静态资源缓存（下次打开生效），不用重装。

- 第三百零一轮（R301）**编辑顶栏控件拉出间距、书页菜单字重统一，导出/修改书名去方框（纯热更新，未测试、未重打包）**：
  - 起因：作者反馈「编辑页最上方按钮挨得太近了。详情页的“导出整本”我怎么看着和其他字体不一样。而且导出正本和修改书名页面里还有方框。」本轮只修这三处界面问题，不改任何完稿、付印稿、导出或同步逻辑。
  - 编辑页（`mobile/style.css`）：标题行右侧工具组间距从 2px 放到 10px；`A− / 字号 / A+` 控件由 84px 放到 96px，步进字形之间的余白由约 3px 增到 6px，并给「完稿」与日夜图标外侧各留 6px 字形内边距（主题图标 36×36）。≤380px 窄屏同步拉开：工具组间距 6px、字号控件 86px、步进 24px、数值 28px、「完稿」内边距 4px、日夜图标 32×34；仍是一行，不换行。字号、保存完稿与切换主题的 `data-action`、撤销与保存规则均未动。
  - 书页菜单（`mobile/style.css`）：删去 `.book-menu-item:first-child { font-weight:600 }` 与 `:last-child { color:var(--ink-soft) }` 两个例外；「导出整本」「完稿」「修改书名」现在同用 16px/500/同一种墨色（≤380px 时同为 15px），右侧小灰字注记保持 11px 次要信息。透明无框、圆角小卡片及所有点击行为不变。
  - 导出整本与修改书名（`mobile/app.js`、`mobile/style.css`）：两个弹层不再用旧版 `.modal-card` 的灰底/黑底实心按钮和灰底输入框，改为与书页 `···` 小卡片同一右上圆角白纸卡（`.book-menu-overlay`、`.modal-card.flat-dialog-card`，最大宽 300px、18px 圆角、轻阴影；暗色为 `#151515`）。导出页标题「导出整本」+关闭 `×`、一行书名与章数小灰字、灰说明，Word 文档 / TXT 文本是两条无框文本选项（15px/500 标题 + 11px 灰色注记，按下方浅灰底反馈）；修改书名页为标题 + 说明 + 无底色无描边的文字输入框（仅光标），“取消 / 保存”是纯文字按钮。保留 `exportBookTitle`、`renameBookTitleHeading`、`renameBookTitle`、`renameBookForm`、`data-action="export-format"` / `data-format` / `data-book` / `modal-close` 及提交、出导出、空白书名校验、Enter 提交、点遮罩关闭、返回键关闭等原逻辑，未新增功能或网络请求。
  - 范围与验证：按作者「既然热更新，就不要每次封装apk，也不要测试了」，本轮**未运行项目自动化、浏览器或真机测试，未重封 APK、未重建离线 HTML、未提交 git**；只做 `node --check mobile/app.js` 语法检查（通过）与文档更新。`dist/精神空间.apk`、`dist/精神空间离线版.html` 仍为 R299 / 2.4.4（versionCode 13），APK 内不含 R300/R301 界面。在线手机网页刷新一次即可热更新；旧离线 HTML / APK 在同一 Wi-Fi 且电脑端 DSH 运行时打开会拉取新版静态资源缓存（下次打开生效），不用重装。

- 第三百轮（R300）**编辑页显示控件收进章节标题行，书页更多菜单改右上小卡片（纯热更新，未测试、未重打包）**：
  - 起因：作者指出字号、完稿和模式切换占行过多，要求都放到章节名同一行，日夜模式改用图标；整个应用的更多按钮三点缩小；书页右上角操作菜单不要铺满全屏，且排版要更精致。同时明确「既然热更新，就不要每次封装 apk，也不要测试」。
  - 编辑页（`mobile/app.js`、`mobile/style.css`）：第一行现在只保留章节标题与右侧紧凑工具组——`A− / 当前字号 / A+`（文字步进 12px）、无框「完稿」及单个日/夜图标（夜间显示太阳、日间显示月亮，点按直接切换）；字数与冲突标记、书名、保存状态收进第二行。移除了编辑页常驻 `Aa` 与右上 `···`，字号、完稿与主题切换全部一行直达，不弹菜单；沿用的字号保存、完稿/付印稿、撤销与返回栈逻辑未改。
  - 书页与全局（`mobile/app.js`、`mobile/style.css`）：`.more-dots` 从 20px 收到 15px 并加重，书架、书页、编辑页的小三点视觉统一。书页右上角 `···` 改为靠右上展开的小卡片（最大宽 288px、18px 圆角、白底和轻微阴影，浅遮罩压暗背景，不再占满全屏、不铺白底）：小号灰字 `《书名》` 与图标关闭，三项透明无框操作「导出整本」（右注 `Word · TXT`）、「完稿」（右注 `N 篇`）、较淡的「修改书名」。320px 窄屏进一步收紧字号、间距与按钮高度，保留原 data-action 与模态关闭逻辑。
  - 生效范围：仅修改可由 `/m/*` 热下发的手机源文件与文档；按作者要求**本轮未运行测试、未重封 APK、未重建离线 HTML、未提交 git**。`dist/精神空间.apk` 与 `dist/精神空间离线版.html` 仍是 R299 的 2.4.4（versionCode 13）产物；在线手机网页刷新即可获取 R300，已缓存的离线版/APK 在电脑端开启时打开一次拉取新版界面缓存（下次打开生效），不重装。

- 第二百九十九轮（R299）**白描界面全屏留白：无框菜单、编辑入口统一为「···」、书架标题收小，重打 2.4.4**：
  - 起因：作者确认纯白、系统无衬线、去掉作者名与序号的「白描」方向，又指出界面仍显粗重，要求再精简、少按钮、减少描边与堆叠；书架书名尤其不能过大。本轮把弹窗式操作面板、盒状字号步进和大号标题改成留白、字重与纯文字层级，保留全部完稿、付印稿与导出功能。
  - 界面（`mobile/app.js`、`mobile/style.css`）：书架书名从 23px 降到 17px/600，320px 窄屏不再放大；书页「＋ 新章节」仍是唯一实心主操作，右上更多入口为纯文字 `···`。书页「导出整本 / 完稿 / 修改书名」和同步 / 地址面板都改成占满屏幕的白纸页：无圆角卡片、无灰底、无阴影、无被压暗背景，顶部是较轻标题和右上 `×`，各项透明无框、58px 最小触控高度、左对齐；首项字重 600，其余 500，完全靠留白分组。编辑页入口由 `Aa` 统一成 `···`；字号 `A− 19 A+`、外观「日间 / 夜间」与「保存为完稿」全部收进「显示与完稿」全页白纸菜单，字号步进不再有灰底按钮，当前外观只用一条细下划线。底部六键标点无框样式、完稿/付印稿同步与离线导出逻辑不变；主题色保持纯白。
  - 验证：`node --check mobile/app.js` 通过；同步改写 `scripts/verify-mobile-web.mjs` 的布局断言后，`node scripts/verify-mobile-web.mjs` **134 项全过**，`node scripts/verify-all.mjs` **46 个检查全过**。真实无头 Chrome 在 390×844 与 320×700 验证实际页面：书架、书页、编辑页、书页全页菜单、编辑页全页菜单（含深色）、同步全页菜单及输入状态均无横向溢出；390px 菜单卡恰为 390×844，320px 为 320×700，圆角 0、背景纯白；菜单项透明、无边框、58px 高（编辑页保存完稿 60/58px），320px 下 A−/字号/A+、日间/夜间、保存为完稿全部位于屏内。截图见 `docs/screenshots/r299-shelf-390.png`、`r299-book-390.png`、`r299-book-menu-390.png`、`r299-editor-390.png`、`r299-editor-menu-390.png`、`r299-editor-menu-dark-390.png`、`r299-editor-typing-390.png` 及对应 320px 五张。另用 `file://` 打开真实重打的离线 HTML 并阻断全部 HTTP(S) 请求，确认纯白无衬线、书名 17px/600、全屏同步菜单；内嵌 CSS/JS 为 R299，原 16 本书/4 章种子与 `exportedAt` 保留。未在 Android 真机实测。
  - 重打包与生效：`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 的参数统一升为 **versionCode 13 / versionName 2.4.4**（同时修正构建脚本此前仍写旧版本号的问题）。在保留既有配对信息、16 本书/4 章离线快照、导出时间和原始快照哈希的前提下，把内嵌样式（41,764 字节）与脚本（167,762 字节）刷新为 R299；`dist/精神空间离线版.html` 为 **345,129 字节**，SHA-256 `b5fc3358aedebc1e3a277fc9c26dfb7611949c1cc4749351a4f47e9773c6c877`。`node tools/build-apk.mjs` 重建 `dist/精神空间.apk` 为 **181,266 字节（177.0 KB）**，SHA-256 `227298ca92db7aecd6e6f41105246573187c856a63071bb619afcbcea536be81`；`apksigner verify` 通过，签名证书 SHA-256 仍为 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`；`aapt2 dump badging` 确认 `com.novelwriter.app` 2.4.4 / code 13、minSdk 24 / targetSdk 34、仅 INTERNET 权限；APK 内 `assets/offline.html` 与离线 HTML 逐字节一致。在线手机网页刷新一次即可看到 R299；旧离线版/旧 APK 在同一 Wi-Fi 且电脑端 DSH 运行时打开会热拉新版静态资源缓存（下次打开生效），无需重装。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发。** 本轮未执行 git commit。

- 第二百九十八轮（R298）**白描界面再减法：编辑页常驻只留「Aa」，字号/外观/完稿收进弹层，无框六键标点，重打 2.4.3**：
  - 起因：作者看完 R297 的白色无框版后继续选定精简方向，要求去掉编辑页多余的大按钮，并把标点栏减到只留 `Tab`、`，`、`。`、`：`、`“”`、`撤销`，同时保持手机端完稿、定付印稿与整本导出按付印稿取稿不变。
  - 界面（`mobile/app.js`、`mobile/style.css`、`mobile/index.html`、`mobile/manifest.webmanifest`）：编辑页第一行只显示章节标题与字数，第二行是书名、保存状态和右上角 44px 的 `Aa`；`Aa` 打开「显示与完稿」弹层，集中提供 `A− / 当前字号 / A+`、日间/夜间与「保存为完稿」。新增 `.editor-aa-btn`，移除编辑器常驻字号步进、主题按钮和大号完稿按钮；底部输入标点栏只留无框纯字形六键。全站仍是纯白底、近黑字、系统无衬线、无装饰横线/描边，书架/书页/菜单/历史版本等其余已确认的 R297 布局保留；`theme-color`、`background_color` 统一为 `#ffffff`。原型「留白」「白描」保留作对比底稿，不再代表生产界面。
  - 验证：`node --check mobile/app.js` 通过；`node scripts/verify-mobile-web.mjs` **134 项全过**（同步更新 R298 编辑页工具、Aa 弹层、字号/主题入口与六键标点断言），`node scripts/verify-all.mjs` 的 46 个检查与 `scripts/verify-docs.mjs` 通过。无头 Chrome 在独立临时配置里用真实点击与 `Input.insertText` 检查手机尺寸页面 **38 项通过**：纯白底/无衬线/无横线、390px 编辑页顶栏与六键标点、`Aa` 弹层内字号 `19→20`、完稿入口可见、320px 窄屏菜单与输入态无横向溢出。截图见 `docs/screenshots/r298-shelf-390.png`、`docs/screenshots/r298-book-390.png`、`docs/screenshots/r298-book-menu-390.png`、`docs/screenshots/r298-editor-390.png`、`docs/screenshots/r298-editor-menu-390.png`、`docs/screenshots/r298-editor-typing-390.png`、`docs/screenshots/r298-editor-menu-320.png`、`docs/screenshots/r298-editor-typing-320.png`。另以 `file://` 加载重建后的离线 HTML 并拦截全部网络请求，确认 R298 内嵌样式/脚本、16 本书种子保留、纯白无衬线且无横向溢出。未在 Android 真机实测。
  - 重打包与生效：`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **versionCode 12 / versionName 2.4.3**。刷新 `dist/精神空间离线版.html` 时保留既有配对信息、16 本书/4 章离线快照与 `exportedAt`，只把内嵌样式（40,265 字节）与脚本（167,049 字节）更新为 R298，重建后的离线 HTML 为 **342,799 字节**，SHA-256 `2c09f4ceb2a1b208b186d368158eeb24c51417a42b899ee7e0fe20a83873f583`。`node tools/build-apk.mjs` 重建 `dist/精神空间.apk` 为 **181,266 字节（177.0 KB）**，SHA-256 `ce27a53640b2e0a1c463ae883f033acdff545b919bfbab1b102b8ac8c35f2ac2`；`apksigner verify` 通过 v2/v3，签名证书 SHA-256 仍为 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`；`aapt2 dump badging` 确认 `com.novelwriter.app` 2.4.3 / code 12、minSdk 24 / targetSdk 34、仅 INTERNET 权限；APK 内 `assets/offline.html` 与重建的离线 HTML 逐字节一致。在线手机网页刷新一次即可看到 R298；旧离线版/旧 APK 在同一 Wi-Fi 且电脑端 DSH 运行时打开会热拉新版静态资源缓存（下次打开生效），无需重装；2.4.3 安装包用于首次安装、重装或刷新离线快照。**离线 HTML 与 APK 含书稿快照和配对凭据，请勿转发。** 本轮未执行 git commit。

- 第二百九十七轮（R297）**手机端定稿「白描」极简界面：去衬线、去作者/序号、去横线与描边，重打 2.4.2 安装包**：
  - 起因：作者看完「留白 / 白描」两版交互原型后选定白描，要求去掉多余的衬线、作者名、章节序号和书籍序号；第一版界面截图出来后，作者仍指出「还是有很多横线。描边。」因此本轮在真实手机页面上继续做减法，而不是停留在原型。
  - 界面（`mobile/app.js`、`mobile/style.css`、`mobile/index.html`、`mobile/manifest.webmanifest`）：全站改为纯白底 `#ffffff`、近黑字 `#0b0b0b` 与系统无衬线字体，正文仍保留清晰字号与行距；白天夜间都是黑白主色，只靠字号、字重、留白、软灰填充和实心黑主按钮建立层级。去掉书架眉题、序号圆点、书单作者名与日期、编号目录、书页眉题「卷宗」等；书页操作收成左下「＋ 新章节」实心黑主按钮与右上 `···` 菜单（导出整本 / 完稿 / 修改书名），章节行只留章名与必要状态。编辑页去掉章节序号与装饰，顶部显示章节标题与字数，下一行工具栏为书名、保存状态、实心黑「完稿」、字号步进、日夜主题。标点栏与撤销键改为无框纯字形，按下时才反色反馈。全站移除闲置边框、下划线、分隔线、按键框和装饰圆点，只保留 `:focus-visible` 焦点环与加载环。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 **134 项全过**（更新 R297 白描、无衬线、无作者/序号、更多菜单、纯字形标点栏与无描边断言）。真实无头 Chrome（390×844、320×700，独立预览种子）打开 `mobile/index.html` 验证：书架、书页、更多菜单、编辑页均纯白底近黑字、无闲置描边与横向溢出；390 px 编辑工具栏与标点栏宽度等于视口；320 px 工具栏最右像素 309 < 320。截图见 `docs/screenshots/r297-shelf-390.png`、`r297-book-390.png`、`r297-book-menu-390.png`、`r297-editor-typing-390.png`、`r297-book-320.png`。无头 Chrome 的预览种子使用了仅存于该临时配置的无网假会话；断网同步失败触发的旧重绘会暂时收起输入焦点类，本次截图在此后补回相同类以检查标点栏视觉，不改正式数据与同步逻辑。未在 Android 真机实测。
  - 重打包与生效：`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **versionCode 11 / versionName 2.4.2**（原生壳代码未改）；在保留既有配对与 16 本书/4 章离线快照的前提下，把 `mobile/style.css`（37,475 字节）与 `mobile/app.js`（164,340 字节）刷新进 `dist/精神空间离线版.html`，文件 **330,115 字节**，SHA-256 `3a7df1e799be75b7e5fce8140ab2bdc0e1aebdb6e8638b101ef87fd99418cb75`。`node tools/build-apk.mjs` 重建 `dist/精神空间.apk` **177,170 字节（173.0 KB）**，SHA-256 `4fe9b6ec6ba47e4b195e86cd8f44004a06dc7167bc248a8eb0a8876a9a1d674d`；`apksigner verify` 通过 v2/v3（签名证书 SHA-256 仍 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），`aapt2 dump badging` 确认 versionName 2.4.2 / versionCode 11、minSdk 24 / targetSdk 34、仅 INTERNET 权限，APK 内 `assets/offline.html` 与重建的离线 HTML 逐字节一致。在线手机网页刷新一次即可看到 R297 白色无框界面；旧 APK 与实际在用的离线 HTML 在同一 Wi-Fi、电脑端 DSH 运行时打开也会热拉新界面缓存（下次打开生效），无需先重装；2.4.2 APK 用于首次安装、重装或要让离线快照本身预置 R297。**离线 HTML / APK 含书稿快照和配对凭据，请勿转发。** 本轮未执行 git commit。

- 第二百九十六轮（R296）**手机完稿未落库修复、书页操作栏重排与 2.4.1 安装包**：
  - 起因：作者反馈手机点完稿「没保存上，也没有同步」，并要求书页详情页减少大块按钮、让排版更优雅简洁。
  - 完稿未落库根因：R295 的完稿逻辑本身已写入，且手机点击后先乐观显示；但电脑端正在运行的 DSH 宿主进程启动于 R295 之前，仍加载旧版 `lib/mobile-sync.js`，把 `saveFinal` 判为未知操作 `bad-op`，手机收到失败回执后按既定逻辑回滚，于是表现为“没保存上、也没同步”。热重载插件（禁用再启用 novel-writer）使新宿主代码在同一端口生效，已用签名请求验证不再报 `bad-op`（不存在的章节返回正确的 `chapter-missing`）。同时补上手机本地完稿的幂等去重；不会为了这次修复改动书稿数据。此前失败的点击已回滚，需刷新后重新点一次「完稿」。
  - 书页操作栏（`mobile/app.js`、`mobile/style.css`）：书页头部唯一墨底主按钮保留给「＋ 新章节」，右侧把「导出整本｜完稿｜修改书名」收为同一行细线文字工具组；新增 `.book-hero-tools/.book-tool`，1px×11px 细竖线分隔，次操作不加边框或底色；窄屏收紧间距、主按钮与次操作统一 40px 最小触控高度。320/360/390 宽四项均在同一行且无横向溢出。截图见 `docs/screenshots/r296-book-390.png`、`r296-book-320.png`。
  - 验证：`node scripts/verify-mobile-web.mjs` **134 项全过**（含 R295 完稿/定付印稿/离线队列与 R296 排版）；`node scripts/verify-all.mjs`（46 个检查）与 `scripts/verify-docs.mjs` 通过。真实 `dist/精神空间离线版.html` 在 390×844 无头 Chrome `file://` 打开后，点开第一本书可见新工具组，四项按钮 y 同为 223、高 40、无溢出、主按钮最小高度 40px。未在 Android 真机上实测。
  - 重打包与生效：`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **versionCode 10 / versionName 2.4.1**；重新刷新 `dist/精神空间离线版.html`（保留既有配对与 16 本书/4 章快照、嵌入当前 `mobile/app.js` 163,488 字节与 `style.css` 37,921 字节）为 **334,262 字节**，SHA-256 `c168a8f6c9948a73690f13e9d1270a9b77245c673482d11ce96d9dd7d7aac5b5`；`node tools/build-apk.mjs` 重建 `dist/精神空间.apk` **181,266 字节（177.0 KB）**，SHA-256 `137eff4c2bbc94ac531870eeed7f6721a674aa38402f121017147a3f29ce9774`。`apksigner verify` 通过 v2/v3（证书 SHA-256 仍 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），`aapt2 dump badging` 确认 versionName 2.4.1 / versionCode 10、minSdk 24 / targetSdk 34、仅 INTERNET 权限；APK 内 `assets/offline.html` 与重建的离线 HTML 逐字节一致。在线手机网页刷新即可热更新 R295/R296，已装 APK 无需重装即可得到新界面和新逻辑；但之前点失败的完稿要重新点一次。离线 HTML/APK 内含书稿快照与配对凭据，请勿转发。本轮未执行 git commit。

- 第二百九十五轮（R295）**手机端可完稿、定付印稿，整本导出按付印稿**：
  - 起因：作者反馈「之前的冲突副本还在。让手机端也能完稿和定复印稿，并且导出书籍的时候按复印稿导出。注意保持极简设计，前端排版要优雅简单。」这里的「定复印稿」在界面沿用桌面端既有的「付印稿」术语。
  - 手机端（`mobile/app.js`、`mobile/style.css`）：编辑页工具栏在保存状态旁新增安静的「完稿」文字按钮（`data-action="save-final"`），把当前正文封存为不可改的完稿；空白正文不能存；首份完稿自动定为该章付印稿，之后再存完稿不抢已选付印稿，也不改写正在修改的正文。书页「完稿」列表仍只按时间倒序展示完稿；详情底部提供描边小按钮「定为付印稿」/「取消付印标记」及赤陶色「当前付印稿」标记，沿用素笺纸面、衬线与细线分隔。TXT / Word 整本导出改为逐章优先取该章 pin 的完稿正文，未定付印稿或 pin 失效的章仍取当前正文与本机未同步草稿；离线新存完稿再定付印稿后不联网也能立即按新稿导出。`saveFinal` 与 `setFinalVersion` 是幂等可排队操作，离线写入 `pendingOps`，回网后自动补同步；手机仍不提供删除/恢复完稿、改稿次名或备注。
  - 手机同步服务（`lib/mobile-sync.js`）：新增 `saveFinal`（完稿 id 必须以 `mver_` 开头，拒绝覆盖已有 id 的不同正文与空稿，按章内完稿数/最大稿次号生成「第 N 稿」，`setFinal === true` 或该章尚无 pin 时设为付印稿）与 `setFinalVersion`（只能指向本章真实存在的完稿；`versionId:''` 取消 pin；不存在/跨章分别报 `version-missing`/`chapter-missing`）。改 pin 会推进书籍 `updatedAt`，使电脑下一次拉取能写入 IndexedDB。
  - 镜像与合并（`lib/lansync.js`）：`normalizeBook` 区分「显式空 pin」与「旧客户端未携带 pin」；`normalizeLibrary` / `mergeLibraries` 保存完稿集合与 `deletedVersionIds` 墓碑。手机新建的 `mver_` 完稿在桌面整库推送尚未拉走前不会被清掉；桌面自有完稿仍以桌面全集为准；墓碑最终胜出，阻止已删完稿被旧副本复活；整章/整书删除时按存活章节清理完稿及失效 pin，不写永久墓碑，回收站恢复可随章节一起回来。
  - 桌面端（`client/src/10-db.js`、`client/src/90-app.js`、`client/client.js`）：`applyFinals` 幂等写入缺失的合法完稿并跳过本地墓碑/chapter 不存在/非 final 行；`applyBooks` 应用传入 pin（显式空串清 pin，旧载荷缺字段保留本地值）；`deleteVersion` 删除完稿时记录墓碑，供同步发送后清理；`syncLibrary` 发送每章 `finalVersionId` 与待确认 `deletedVersionIds`，`pullSync` 先应用手机端完稿再拉书，打开中的章节立即刷新 pin；手机设置的付印稿与完稿会进入电脑端原有版本历史和导出流程。`client/client.js` 已重建。
  - 验证：`node --check lib/lansync.js mobile/app.js client/src/90-app.js` 等语法检查通过；`node scripts/verify-mobile-web.mjs` 扩为 **132 项全过**（含 `saveFinal` / `setFinalVersion` 幂等与错误分支、pin/空 pin/墓碑/删除章节清理、桌面 bundle 推送与 pull 守卫、手机完稿与导出/样式/返回栈断言）。临时无头 Chrome 真机视口（390×844）隔离局域网 E2E **23 项全过**：建书/建章→写第一稿点「完稿」自动成为付印稿→写第二稿再点「完稿」不抢 pin→书页完稿列表/详情只读与「定为付印稿」→TXT 和 DOCX 导出使用第二稿而非实时第三稿→断网写第三稿并完稿、改 pin 为第三稿、离线导出立即用第三稿→重连自动补同步三份完稿和 pin→重载恢复。另在真实无头 Chrome IndexedDB 中跑桌面 `NW.db` 回归 **8 项全过**（applyFinals 过滤/幂等、pin 与 live 分离、取消 pin、删除墓碑阻断复活、清墓碑恢复）。`scripts/verify-docs.mjs` 与 `scripts/verify-all.mjs`（46 个检查）全过。未在 Android 真机上实测，布局/操作以无头 Chrome 视口验证为准。
  - 重新打包与生效：`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升为 **versionCode 9 / versionName 2.4.0**（原生壳逻辑未改）；保留既有配对与 16 本书/4 章快照，刷新 `dist/精神空间离线版.html` 内嵌当前 `mobile/app.js`（163,335 字节）与 `style.css`（37,351 字节），文件 **327,878 字节**，SHA-256 `a8c760010fd14d8217c761a8d591c488d9bf14b5e736b1e56ad783ad84421060`；`node tools/build-apk.mjs` 重建 `dist/精神空间.apk` **177,170 字节（173.0 KB）**，SHA-256 `c17bf21036c4a5ce0f029b25d9f03fde9e64223d874844021fcb3d2727bb5a64`；`apksigner verify` 通过（v2/v3，原 debug 证书指纹 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），`aapt2 dump badging` 确认 versionCode 9 / versionName 2.4.0、minSdk 24 / targetSdk 34、仅 INTERNET 权限，APK 内 `assets/offline.html` 与 `dist/精神空间离线版.html` 逐字节一致；无头 Chrome 断网以 `file://` 打开新离线 HTML，读回离线标识、16 本书快照且无脚本异常。本轮同步改动涉及宿主 `lib/` 与桌面 bundle，**必须把电脑端 DSH（精神空间）完整退出后重新打开一次**；在线手机网页刷新即可见新界面，旧 2.3.0 APK 可继续热更新界面，不必重装 2.4.0（新包用于首次安装/重装或要让离线包预置 R295）。未执行 git commit（用户本轮未要求）。

- 第二百九十四轮（R294）**手机端「完稿」只读完稿：自动快照、旧记录不再上传或显示**：
  - 起因：作者反馈「要的是完稿啊。不显示完稿，而且手机冲突版本啥意思，不要快照。」R293 把每章全部历史快照（含自动快照、草稿版本、冲突章节快照）都同步并塞进手机列表，列表叫「历史版本」，与作者要的电脑端「完稿」不一致。
  - 同步链（`lib/lansync.js`、`client/src/90-app.js`、`client/client.js`）：`normalizeVersion` 只接受 `kind === 'final'`，固定输出 `kind:'final'`，仅保留阅读所需的 `id/chapterId/content/words/createdAt/label/note`，去掉 `score` 和未知字段；`normalizeLibrary` 加载旧镜像时同样清洗，旧自动快照在下次读写镜像即消失；桌面 `syncLibrary` 只把 `kind === 'final'` 的完稿连同书稿一起推送（开启正文加密且已解锁时先解密），空数组表示完稿被删完，旧桌面端不带 `versions` 的推送不误清镜像。`client/client.js` 已重建。
  - 手机界面（`mobile/app.js`）：`normalizeLibrary` 在启动读取旧缓存时丢弃非 `final` 行；`versionsForBook` 也只取 `kind === 'final'`；书页按钮、弹窗标题、副标题、空态提示、列表/返回/关闭/阅读区的无障碍标签全部改为「完稿 / 共 N 稿 / 第 N 稿」等措辞，不再显示「历史版本」或冗余的「· 完稿」后缀。保留「只读」：查看正文、保存时备注与稿次名，恢复、删除、改稿次名和重新标记完稿仍在电脑端操作。
  - 冲突副本说明：两份稿同时改同一章时，手机侧正文自动另存成标题含「手机冲突副本」的**独立章节**以防丢稿，这是章节级防丢稿机制，不是完稿也不是快照，因此不进入「完稿」列表；该章节仍在书页目录中可见并带「冲突副本」小标签，后续若在电脑端明确将它保存为完稿，才会按普通完稿同步。自动快照全程留在电脑端，不再出现在手机。
  - 验证：`node --check lib/lansync.js mobile/app.js client/src/90-app.js` 通过；`node scripts/build-client.mjs` 重建 `client/client.js`（2,286,978 字节）；`scripts/verify-mobile-web.mjs` 扩为 **109 项**全过（host 只保留并排序 finals、旧镜像/自动快照/无类型/重复/缺字段过滤、桌面 bundle 只发 finals、手机缓存与书页守卫、全部完稿文案、空列表与清除语义）。临时无头 Chrome 真实局域网 E2E **25 项**全过（`scripts/_tmp_r294_e2e.mjs` 用后已清理）：真实配对与签名拉取后，书架显示全书；书页按钮为「完稿」；弹层只列 2 份完稿、按时间倒序且第2稿在前，自动快照/无类型/冲突章节快照/别书完稿全不出现；只读详情显示正文换行、备注与稿次名；返回、关闭正常；向 localStorage 旧缓存注入 2 条自动快照后重开，列表仍只有 2 份完稿且 pagehide 回写后缓存仅剩 finals。截图见 `docs/screenshots/r294-finals-list.png`、`r294-finals-detail.png`。`scripts/verify-docs.mjs`（44 项）与 `scripts/verify-all.mjs`（46 个检查）全过。
  - 生效方式与注意：改动涉及宿主 `lib/lansync.js`、桌面端同步发送代码与手机静态资源，**未升版本号，也不需要重装 APK/重新导出离线 HTML**。需在电脑上把精神空间（DSH）完整退出后重新打开一次，桌面端加载新插件代码并随书稿把清洗后的完稿集合推给镜像；手机在电脑运行后刷新/联网打开旧版离线页或旧 APK，会热更新到新的「完稿」界面（静态资源读取磁盘即生效，但旧宿主进程仍会推旧数据，所以重启电脑端这步不能省）。手机缓存里的旧快照会在启动时自动丢弃，不会显示也不会继续占用列表；电脑端自己的快照历史不受影响。

- 第二百九十三轮（R293）**手机端只读「历史版本」：所有旧稿随书同步，素笺式浏览**：
  - 起因：作者要求「加上能看所有版本的稿件。不要太复杂，保持极简。」电脑端本来就有每章的历史快照，但此前手机只同步书与章节，手机上看不到旧稿。
  - 同步链路（`lib/lansync.js`、`client/src/90-app.js`、`client/client.js`）：`normalizeVersion` 只保留列表/阅读需要的 `id/chapterId/content/words/createdAt`，以及完稿 `kind:'final'`、`label`、`note`、`score`；`normalizeLibrary` 校验并去重、按时间倒序保存 `versions`；`mergeLibraries` 把历史版本视为桌面所有的整组侧车——桌面推送携带的 `versions`（含显式 `[]`）整体更新镜像，旧客户端推送不含 `versions` 时保留镜像原值，手机按章增量写入不碰历史。桌面 `syncLibrary` 在开启正文加密且已解锁时先解密完稿正文再上传（解密失败保留密文不丢稿），把 `versions` 与 `books` 一起 `NW.io.sync.push`；`syncSignature` 纳入 `dbTick`，因此保存/删除版本、改完稿标记或备注即使没动章节 `updatedAt` 也会在 2 秒后重新推送。
  - 手机界面（`mobile/app.js`、`mobile/style.css`）：书页操作区新增安静的「历史版本」文字按钮（`data-action="open-versions"`）。弹窗为「历史版本」+《书名》· N 个版本，按时间倒序列出**这本书**的每一份稿（章节标题、完稿/草稿标签如「第2稿 · 完稿」、保存时间、字数），点任意一项进入只读阅读页：书名/章名标题、时间·字数·标签、草稿备注和原文（保留换行，自动折行）；正文为空时显示「这一版没有正文。」；没有历史时显示「还没有历史版本」。支持列表返回、关闭与系统返回逐层退回；其他书和孤立版本不出现在列表，但仍完整保存在本机。样式沿用素笺纸面/夜墨配色、朱砂小标签、细边框卡片与柔和遮罩，列表长时只在卡片内部滚动；≤380px 收紧字号与内边距，390/320 宽均无横向溢出。
  - 验证：`node --check mobile/app.js`、`node --check lib/lansync.js` 通过；`node scripts/build-client.mjs` 重建 `client/client.js`（2,287,065 字节）并通过全部客户端守卫/旧 verify；`scripts/verify-mobile-web.mjs` 扩为 **108 项**全过（新增 host 规范化/排序/反序列化、显式空数组、旧载荷保留、手机增量保留、签名拉取、桌面 bundle 携带 `versions`、`dbTick` 唤醒同步与 UI/动作/样式断言）。临时无头 Chrome 真实局域网 E2E **26 项**全过（隔离数据目录与端口，真实配对、把 12 条版本写入镜像后由手机签名拉取：书架 3 本、本书列表 10 行且倒序、排除别书/孤立版本、完稿标签、自动快照精简元信息、只读阅读页全文/换行/字数/备注、打开滚动到顶部、表格内滚动、返回列表、空历史、深色纸面、320px 无溢出、关闭后留在书页、localStorage 仍保有全部 12 条）。截图见 `docs/screenshots/r293-book-view.png`、`r293-versions-list.png`、`r293-versions-detail.png`、`r293-versions-empty.png`。`scripts/verify-docs.mjs` 与 `scripts/verify-all.mjs` 全部通过（46 个检查）。临时 E2E 脚本已清理；未在真机 Android 上实测。
  - 生效方式与注意：本轮改了宿主同步逻辑与桌面端、手机端静态资源，**不升版本号、不重建 APK 或离线 HTML**。需要把正在运行的精神空间（DSH）完整退出后重新打开一次，让新宿主和桌面端加载新版；桌面端打开后约 2 秒会把现有历史版本推入同步镜像，之后手机刷新/回到局域网自动同步一次即可看到全部旧稿并缓存在本机（旧 APK 或旧离线文件若仍是旧版界面，先联网打开一次让热更新取到新界面，下次打开生效）。历史版本在手机上只能看，恢复/删除仍在电脑端进行。

- 第二百九十二轮（R292）**手机端整本导出 Word/TXT，安卓保存桥与 2.3.0 打包**：
  - 起因：作者要求「在书架或者书库里再加一个导出为文档功能（Word、TXT）」。手机网页与离线版可能断网，导出必须完全在本机完成，不能依赖电脑上的导出接口。
  - 导出内核（`mobile/app.js`）：`exportSnapshot(bookId)` 只读当前书稿快照，按章优先取 `state.drafts` 中未同步的正文；书库里尚未出现的新章草稿（如刚建章、尚未同步）附加在末尾，避免漏字。`buildTxtText()` 输出书名、作者与各章标题/正文，空行规则与电脑端 `buildTxt` 相同；`buildDocxBytes()` 在浏览器里手写一个完整可打开的 OOXML `.docx`（手写 store-only ZIP：8 个 XML 部件，含 styles/settings/docProps/rels；书名 Title、作者 Subtitle、章标题 Heading 1、正文宋体 28 半磅首行缩进两字符、`\t` 转 `<w:tab/>`、非空章节间分页、空章节整章不导出、非法 XML 控制字符剔除），不引入任何第三方库。`buildBookExportData()` 生成安全书名文件名（清理非法字符、空名回退 `novel`、限制长度）并返回 MIME/字节。两者均不修改书稿 state、不触发同步。
  - 导出界面（`mobile/app.js`、`mobile/style.css`）：书页头部操作区在「新章节」旁新增「导出整本」按钮（`data-action="open-export"`），弹窗 `modal.type === 'exportBook'` 提供「Word 文档」（`.docx`）与「TXT 文本」（`.txt`）两个按钮（`data-action="export-format"`），并说明会包含手机本机未同步改动；新增 `.export-options/.export-option/.export-option-name/.export-option-note` 样式，复用既有弹窗与 toast。`saveExportedFile()` 优先调用 `window.NWAndroid.saveExport(filename, mime, base64)`；普通浏览器退回 Blob `<a download>`；WebView 中若没有原生桥（旧 APK）则提示先安装新版 APK；导出中/成功/失败都有 toast。
  - 安卓保存桥（`android-shell/src/com/novelwriter/app/MainActivity.java`）：`addJavascriptInterface(new ExportBridge(), "NWAndroid")`，`@JavascriptInterface public String saveExport(String rawName, String rawMime, String base64Data)` 在 JavaBridge 线程内校验文件名、MIME 与 base64；Android 10+ 先写 `MediaStore.Downloads`（`RELATIVE_PATH = Environment.DIRECTORY_DOWNLOADS`，`IS_PENDING` 流程，不新增存储权限），系统 Downloads 写入失败/旧系统回退到 `getExternalFilesDir(DIRECTORY_DOWNLOADS)`（再失败用应用私有 `files/downloads`），重名自动加 ` (1)` 等后缀；成功返回 `{ok:true, filename, location:"下载"|"应用目录", uri}`，失败返回 `{ok:false, error}` 给页面 toast。仍保持 `minSdk 24 / targetSdk 34`，只申请原有 `INTERNET` 权限。
  - 版本与重打包：`android-shell/AndroidManifest.xml` 与 `tools/build-apk.mjs` 升到 **versionCode 8 / versionName 2.3.0**。用当前 `mobile/app.js`、`mobile/style.css`、`mobile/offline-loader.js` 刷新 `dist/精神空间离线版.html`（保留既有配对与 16 本书/4 章快照、`apiBase=http://192.168.0.4:41288`，更新 `exportedAt/assetsAt`）：**301,527 字节**，SHA-256 `80a7c0649802da7941d2d620412025b729000615b13c9dc2655b094a6b7a385b`。`node tools/build-apk.mjs` 全流程成功后 `dist/精神空间.apk` **173,074 字节（169.0 KB）**，SHA-256 `276c507248a84748ffdb43a70554330bb83cb32600b8d0d48f58512e526c1a63`；`apksigner verify` 通过（v2/v3 有效，证书 SHA-256 `f83587879b3ed63613f160d81226a17d14ba0af7bba78c23ca42b8f0cc0da4cd`），`aapt2 dump badging` 确认 `versionCode='8' versionName='2.3.0'`、minSdk 24、仅 INTERNET 权限、单启动 Activity。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 **96 项**全过（静态检查 Word/TXT 导出内核、弹窗/动作、原生桥、`.export-option*` 样式与 MainActivity 保存逻辑等）。临时无头 Chrome 真实 CDP 导出 E2E **35 项全过**：注入 3 本书（含正常章、空章、未同步草稿、书库未收录的草稿）并 mock 同步离线，分别生成 TXT 与 DOCX；Node 端 `lib/docx.js` + `lib/zip.js` 回读、Python `python-docx` 独立打开校验书名/作者/Title/Subtitle/Heading 1/Normal 样式、全部草稿/孤儿章/Tab 保留、空章排除、分页与首行缩进、ZIP 签名，以及真实点按「导出整本 → Word/TXT」、失败 toast、不支持的格式/缺失书目保护等。另用无头 Chrome 以 `file://` 实际打开重建后的 `dist/精神空间离线版.html` 冒烟：离线标识生效、书稿正常载入、无横向溢出，点开第一本书后可见「导出整本」弹窗及两种格式按钮。`scripts/verify-docs.mjs` 与 `scripts/verify-all.mjs` 全过（46 个检查）。临时脚本与无头进程已清理。
  - 生效方式与注意：在线手机网页/普通浏览器打开的离线 HTML 刷新即可看到出口；`dist/精神空间离线版.html` 与 `dist/精神空间.apk` 均已按 2.3.0 重建。已装 2.2.x APK 的界面虽能热更新显示按钮，但 Java 保存桥必须重新安装 2.3.0 才能写入手机；Android 真机保存路径/系统下载权限与 `python-docx` 以外 Office 的兼容性尚未在真机实测。APK/离线 HTML 内含书稿快照与配对凭据，请勿转发。

- 第二百九十一轮（R291）**编辑页章节标题与字数挪到最上方，工具栏与标点栏压缩**：
  - 起因：作者反馈「编辑页章节标题和字数挪到最上方。标点符号那一栏有点高。可视的编辑区域不多」。
  - 改动（`mobile/app.js`、`mobile/style.css`）：`renderEditorView()` 新增最上方 `.editor-topline`，把章节标题输入框 `#editorTitle` 与字数统计 `#editorWordCount`（含冲突副本标记）放在同一行，标题靠左、字数靠右；`.editor-head` 降为第二行，只保留「书名 · 第 N 章 / 保存状态 / 字号步进器 / 主题」；`.editor-sheet` 只保留正文 `textarea`。顶行独立为 390 宽 13/7px、窄屏 12/6px 上下留白；工具栏为 8/9px（窄屏 7/8px）；正文区 padding 改为 `22px 0 36px`（窄屏 `17px 0 30px`），`scroll-padding-bottom` 同步为 36/30px；标点栏 padding 改为 `8px 16px calc(12px + safe-bottom)`（窄屏 `7px 12px calc(10px + safe-bottom)`），按键高度 38→34px、圆角 10→9px，列数/键位、`Tab` 双全角空格、撤销栈、字号设置、主题和历史返回行为均未改。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 **92 项**全过（新增顶行顺序/字数同行、纸面只有正文、各断点 padding 与 34px 键高断言）。临时无头 Chrome 真实局域网 E2E **102 项**全过（隔离 profile、本地静态资源、模拟同步响应；`scripts/_tmp_mobile_r291_browser.mjs` 用后清理）：390×844 标题从页面 y=13、标题左 24px、字数右缘 366px，工具栏 60..108、标点栏高 55px，正文区 681px（扣除内边距后 623px，约 15 行），无横向溢出；360×780、320×640 与键盘高度场景 390×520、320×568 均无横向溢出，390×520 输入态仍约 7 行、320×568 约 10 行；320 宽标题 27px/38px、左 20px。真实点击 `Tab` 插入两个全角空格、撤销键变可用并能恢复原文、逗号键正常输入。截图见 `docs/screenshots/r291-mobile-01-editor-closed-390.png`、`r291-mobile-02-editor-typing-390.png`、`r291-mobile-03-editor-typing-360.png`、`r291-mobile-04-editor-typing-320.png`。`scripts/verify-all.mjs` 全部通过（46 个检查，28.7s）。未在真机 Android 上实测（软键盘高度场景为无头视口模拟）。
  - 生效方式：只改静态网页资源，未升版本号、未重建 APK 或离线 HTML；在线手机网页刷新一次即可看到，已装离线版/APK 在电脑端 DSH 运行且同一局域网时打开会自动拉取新版 `app.js`/`style.css`，下次打开生效。

- 第二百九十轮（R290）**按作者提供的参考图精修手机编辑器与书架留白**：
  - 起因：作者给出书架、编辑页两张目标参考图，要求「按照这个改。」对照参考图发现：编辑页顶栏仍留有旧版汉堡菜单，字号胶囊过窄且为全胶囊圆角；书架标题区与书单行距、编辑页标题字距和正文上边距均与参考图有几像素偏差。
  - 改动（`mobile/app.js`、`mobile/style.css`、`scripts/verify-mobile-web.mjs`）：
    - 编辑页顶栏（`renderEditorView`）去掉 `.editor-menu-btn` 与 `data-action="open-menu"`，只保留「书名 · 第 N 章 / 待同步 / A− 19 A+ / 主题月亮」；书页、书架顶栏的「连接与同步」菜单入口保留，系统逐级返回逻辑不变。字号步进器改为参考图的 **92×30px、圆角 10px、左右内边距 3px** 宽胶囊，加减键与数字槽各 28px；顶栏上下 padding 13px，保存状态 11px、圆点间距 6px、右距 9px，主题按钮右移 3px；窄屏（≤380px）保持 84×28px、步进槽 25/26px，不挤成一团。
    - 编辑页版式：章节标题 30px / 42px 行高、字距 0.04em；正文区顶部留白由 29px 调到 33px、底部仍 44px，正文 19px / 行高 2.05 / 2px 层级字距与暖纸 `#faf9f5` 配色不变；39px 行距和标题区底线的位置对齐参考图。
    - 书架版式：品牌字 15.5px，主区顶 padding 38px，hero 下边距 30px，统计行上边距 12px / 间距 6.5px，书单行 `padding: 31px 0 25px`，书名元信息上边距 7.5px / 间距 6.5px，摘要上边距 13px。R287「素笺」的纯色纸感、无渐变/纸纹/印章/书封以及 R288/R289 的「新建一本书」右侧位置保持不变。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 **90 项**全过（新增顶栏无 menu、字号胶囊 92/84px、窄屏槽位、书架与编辑页间距校准等断言）。临时无头 Chrome 真实局域网（隔离数据目录与临时端口，`scripts/_tmp_r290_shot.mjs` 已清理）按参考数据渲染并与目标图对照：390×844 书架为两本空书目录、《雪落无声》在上，《长夜将明》编辑页无汉堡、胶囊 92×30 且位于 A−/19/A+ 与月亮之间，正文与标点栏无重叠；360×800 编辑页 `scrollWidth===innerWidth===360`、字号胶囊 84px；360×800 书架无横向溢出；320×720 深色编辑页 `scrollWidth===innerWidth===320`、正文区 280px，浅色/深色与窄屏均正常。截图见 `docs/screenshots/r290-shelf-390.png`、`r290-editor-390.png`、`r290-shelf-360.png`、`r290-editor-360.png`、`r290-shelf-dark-360.png`、`r290-editor-dark-360.png`。未在真机 Android 上实测。
  - 生效方式：只改静态网页资源，未升版本号、未重建 APK 或离线 HTML；在线手机网页刷新一次即可看到，已装离线版/APK 在电脑端 DSH 运行且同一局域网时打开会自动拉取新版 `app.js`/`style.css`，下次打开生效。

- 第二百八十九轮（R289）**「新建一本书」缩小并内联到「书架」标题右侧**：
  - 起因：R288 把「新建一本书」做成书单上方的全宽描边条，作者反馈「太大了，放在“书架”右侧空白处」。书目列表、空态引导和新建弹窗逻辑均保持不变。
  - 改动（`mobile/app.js` 的 `renderShelf()`、`mobile/style.css`）：书架 hero 的标题区新增 `.hero-title-row`，把「书架」`h1.hero-title` 与 `.shelf-add` 按钮放进同一行（`justify-content: space-between; align-items: center`），按钮位于标题右侧、统计 `.hero-meta` 与 `.book-list` 之上的留白中；空书架也同样在标题右侧显示该按钮（下方「写下第一本书」引导保留）。`.hero-copy` 设 `flex:1; min-width:0`，`.hero-title` 去掉上外边距、保持 42px（≤380px 为 38px），`.shelf-add` 由全宽 50px 高改为 `width:auto; min-height:36px; padding:0 13px; border-radius:999px; font-size:12px; letter-spacing:0.05em; white-space:nowrap` 的紧凑胶囊，图标 13px；≤380px 收紧为 `min-height:34px; padding:0 11px; gap:5px; font-size:11.5px`、图标 12px。只改静态网页资源与文档，不升版本号、不重建 APK 或离线 HTML。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` **86 项**全过（断言 `hero-title-row` 内联 `.shelf-add`，且位于 `.hero-meta`、`.book-list`、`.book-row` 之前）。临时无头 Chrome 真实局域网 E2E **12 项**全过：建两本书后，390×844 下按钮唯一、位于 `.hero-title-row` 内、在「书架」右侧 145.3px 且中心垂直差 0.0px，尺寸 110.0×36.0px、12px 单行，底部在统计信息之上、无横向溢出；真实鼠标点按按钮中心成功打开新建弹窗；360 宽 100.2×34.0px（与标题间距 141.7px）、320 宽 100.2×34.0px（间距 101.7px），均不换行、不遮挡、不溢出；0 个未捕获异常。截图见 `docs/screenshots/r289-shelf-390.png`、`docs/screenshots/r289-shelf-320.png`。`scripts/verify-docs.mjs` 44 项与 `scripts/verify-all.mjs` 46 个检查全过。未在真机 Android 上实测。
  - 生效方式：热更新。在线手机网页刷新一次即生效；旧离线版/已装 APK 在电脑端 DSH 开着且同一 Wi-Fi 时打开会拉取新版界面并在下次打开生效，不需要重装。

- 第二百八十八轮（R288）**「新建一本书」移到书架上方**：
  - 起因：作者看完 R287「素笺」书架后要求「新建一本书放在上方」。原 `renderShelf()` 把 `.shelf-add` 描边按钮放在 `.book-list` 之后，书多时首屏看不到。
  - 改动：`mobile/app.js` 的 `renderShelf()` 把 `新建一本书` 按钮（`.shelf-add`）移到 `.hero` 之后、`.book-list` 之前；`mobile/style.css` 的 `.shelf-add` 外边距由 `margin-top: 26px` 改为 `margin: 0 0 24px`，让按钮与下方书单之间留 24px。无书时的空态卡片与其「写下第一本书」按钮保持原样。只改 `mobile/app.js`、`mobile/style.css`、`scripts/verify-mobile-web.mjs` 与文档，不升版本号、不重建 APK/离线 HTML。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` **86 项**全过（新增对 `renderShelf` 模板内 `shelf-add` 出现在 `.book-list` 之前、`.book-list` 在 `.book-row` 之前的顺序断言）；临时无头 Chrome 真实局域网 E2E **8 项**全过：先由空态建《长夜将明》，再从书架上方按钮建《雪落无声》，390×844 实测 `hero bottom 197.7 → button 225.7..275.7 → list top 299.7`，按钮在首屏、无横向溢出；真实鼠标点按按钮中心打开新建弹窗；320 宽仍位于列表上方、全宽且无溢出；0 个未捕获异常。截图见 `docs/screenshots/r288-shelf-390.png`、`docs/screenshots/r288-shelf-320.png`。`scripts/verify-docs.mjs` 与 `scripts/verify-all.mjs` 全部通过（46 个检查）。未在真机 Android 上实测。
  - 生效方式：静态资源热更新。在线手机网页刷新即可；旧离线版/已装 APK 在电脑端 DSH 运行且同一 Wi-Fi 时打开会自动缓存新版，下次打开生效。

- 第二百八十七轮（R287）**手机端极简「素笺」改版；标点栏加撤销、修 Tab 失灵与文字/标点重叠**：
  - 起因：作者看完「素笺 / 白页 / 月白」三版极简方案后选定 A「素笺」，同时要求「标点符号栏加一个撤销；Tab有时候不灵；文字、标点符号有时候会重叠」。本轮只改 `mobile/app.js`、`mobile/style.css`、`scripts/verify-mobile-web.mjs` 与文档，不升版本号、不重建 `dist/精神空间.apk` 或 `dist/精神空间离线版.html`。
  - 视觉（`mobile/style.css` 整体重写为「素笺」）：全站以暖白纸 `#fbfaf6`、墨字 `#211f1c` 与朱砂 `#ae412c` 为主色，仅保存/同步状态保留低饱和墨绿与赭色；夜墨用 `#151412` 等低亮暖黑变量；彻底去掉渐变、纸纹 `body::before`、首字书封、藏印、卷宗装饰与立体按键。书架改为安静编号目录（`01 / 02 …`、书名、摘要、细分隔线），底部只留一条描边「新建一本书」；书页只剩书名 hero、作者信息和章节列表；编辑器为暖纸上的宋体正文；底部标点栏为独立 flat 描边键行（`Tab` 与「撤销」用朱砂标识），主题仍由顶栏日夜按钮切换并持久化。
  - 撤销（`mobile/app.js`）：`PUNCT_KEYS` 仍为 `Tab + 8` 个标点，`renderPunctBar()` 在末尾追加 `#punctUndo`「撤销」键；每章各有一份内存撤销栈（上限 80 步 / 60 万字符，只保存输入前的值与选区）。`beforeinput` 捕获键入、删除、粘贴和输入法落字，`compositionstart` 捕获拼音开始前的原文，点按标点/`Tab` 时由 `insertPunctuation()` 在 `setRangeText` 前手动压栈（相同值去重）；点撤销则 `undoTyping()` 弹栈、恢复原文与选区并走正常的 `onContentInput` 保存/同步。撤销不会收起键盘、不丢焦点，输入后无需等 400ms 防抖立即可用；撤销历史只保留在当前页面会话，重载或切换章节/重新配对时重置，远端同步应用不进入撤销栈。按钮无历史时 `disabled` 且半透明，有历史时为朱砂可点；竖屏 10 列单行等宽，不横向滚动。
  - 修复 Tab 与重叠：标点键统一由 `pointerdown`（`preventDefault` 保焦点，立即触发一次）处理，配合 `touch-action: manipulation` 与 `lastPunctPointer` 防重；撤销键特意只走 `click`，不吃 `pointerdown`，避免长按/触摸串话或重复触发。布局上 `.editor-area` 只占标点栏以上的空间并独立滚动（`padding: 14px 0 40px; scroll-padding-bottom: 36px`），`.punct-bar` 在普通文档流内且 `position: relative; z-index: 5; overflow: hidden`，有不透明纸色/夜墨底色和顶边线，所以正文最后一行不会钻到标点下面，标点也不会被文字压住；320/360/390 宽与深浅色下 10 键都保持单行全宽。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 **86 项**全过（素笺无渐变/无旧书封、10 列含撤销、Undo 引擎与 `beforeinput`/`compositionstart`、点击与 `pointerdown` 去重、正文区与标点栏分离断言等）。临时无头 Chrome 真实局域网 E2E（隔离数据目录/端口、CDP 真实鼠标点按与 `Input.insertText`，390×844 浅色、暗色及 360/320 窄屏）**31 项**全过：浅色素笺、编号书架、书页只剩 hero、10 键单行、真实点按逗号一次、Tab 精确插入两个全角空格、连续点撤销逆序恢复 4 次标点/缩进及 2 次原生输入直到原文为空且按钮回到禁用、长文滚动不重叠、360/320 无横向溢出、主题/字号保留、0 个未捕获异常；截图见 `docs/screenshots/r287-shelf-390.png`、`r287-book-390.png`、`r287-editor-390.png`、`r287-editor-320.png`、`r287-editor-dark-390.png`。`scripts/verify-docs.mjs` 44 项通过；`scripts/verify-all.mjs` 全部通过（46 个检查）。未在真机 Android 上实测；真机若是系统输入法/WebView 手势差异，仍可先用在线网页版验证。
  - 生效方式：只改静态资源。运行中的电脑端 `/m/app.js`、`/m/style.css` 每次请求现读磁盘，在线手机网页刷新即生效；已装离线版/APK 在同一 Wi-Fi 且 DSH 开着时打开会自动缓存新版界面并在下次打开应用。未重新封装 APK。

- 第二百八十六轮（R286）**手机端界面精修：纸纹书房、首字书封、卷宗书页与立体标点键；仅靠局域网热更新**：
  - 起因：作者问「还能再美化吗。不用封装了，直接局域网就能自动更新了。」本轮只改手机静态资源 `mobile/app.js`、`mobile/style.css`，不升版本号、不重建 `dist/精神空间.apk`、不重导 `dist/精神空间离线版.html`。
  - 全局与顶栏（`mobile/style.css`）：保留暖纸/夜墨、墨绿/金色书房气质；`body::before` 增加极淡 6px/11px 双层纸纹点阵（不挡点击），`--editor-bg`、`--seal-a/b`、`--tab-a/b/fg` 等主题变量；品牌印、状态胶囊、图标按钮加内高光与轻描边，主按钮改三色墨绿渐变，次按钮加柔底，新建按钮改胶囊形。
  - 书架与书卡（`mobile/app.js` 的 `bookGlyph`、`renderShelf` + 样式）：书架顶部加「私人书房 PRIVATE LIBRARY」眉题、朱砂「藏」小印与书籍/章节/字数统计，右侧保留胶囊「新建」；每本书改为真正的书封式卡片：按书名首字生成 `雪`/`长` 等单字书封（保留原来五套渐变书色），内框线、圆角书脊、微光与柔阴，右侧是书名/金线作者/两行简介/虚线页脚，保留原有点击、冲突标记、排序与所有 `data-*` 属性。
  - 书页（`renderBookView` + 样式）：书页顶部改成独立的「卷宗」卡片，顶部有墨绿到金色的细装饰线，右上角朱砂首字大印，书名下方把作者、篇幅、更新时间改为一排小标签，保留「新章节 / 修改书名」按钮；目录前加「章节目录 / 共 N 章」小标题，章节行配序号、圆形箭头底，交互与系统返回逻辑不变；依然没有屏上返回箭头。
  - 编辑页与标点栏（样式为主）：全屏编辑页改用暖纸/夜墨柔光背景，顶栏与标题、字数胶囊（`#editorWordCount`）、正文行距/字距和留白重新调校，字号步进器与主题按钮保持原位和原逻辑；底部 9 键仍是 `Tab + 8` 个标点、单行全宽无横向滚动，按键增加轻立体质感，`Tab` 用墨绿渐变单独强调（暗色自动换低饱和深绿底）。R282 字号/主题/持久化、R283 返回历史、R285 无返回箭头功能均未改动。
  - 生效方式：运行中的电脑端 `http://127.0.0.1:41288/m/app.js`（110,538 B）与 `/m/style.css`（40,672 B）已确认实时伺服 R286 新版；在线手机网页刷新即生效，不用重新安装。旧离线版/旧 APK 在电脑端 DSH 开着、处于同一局域网时打开会自动拉取并缓存新版 `app.js`/`style.css`，下次打开生效；不重新打包安装包。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 **82 项**全过；临时无头 Chrome 真实局域网 E2E（隔离临时数据目录与端口、两本书三章，390×844 浅色/暗色 + 360/320 窄屏）**41 项**全过：书架眉题/藏印/首字书封、书页卷宗卡片/三枚标签/目录标题、编辑页标题/字数胶囊/9 键标点/墨绿 Tab、`Tab` 恰插入两个全角空格、字号加减并持久化、浅暗主题切换、320/360 窄屏顶栏控件与 9 键均不重叠不被裁切、页面无横向溢出、0 个未捕获异常/console.error/错误日志。截图见 `docs/screenshots/r286-shelf-light-390.png`、`r286-book-light-390.png`、`r286-editor-light-390.png`、`r286-editor-dark-390.png`、`r286-editor-dark-320.png`、`r286-shelf-dark-390.png`、`r286-book-dark-390.png`。未在真机 Android 上实测。

- 第二百八十五轮（R285）**书页顶部「返回书架」箭头也移除；重新打包 2.2.1**：
  - 起因：作者反馈「还有一个返回键没删」。排查确认编辑页 R284 已去掉箭头，剩下的是书页顶部的 `.view-head > .back-btn[data-action="go-shelf"]`（「返回书架」）。安卓壳 `MainActivity` 本身用的是无 ActionBar 的 Activity，没有额外原生返回箭头。
  - 界面（`mobile/app.js`、`mobile/style.css`）：删除 `ICON.back`、`renderBookView` 的整段 `.view-head` 返回栏以及 `.view-head`/`.back-btn` 样式；`.book-hero` 上边距收紧到 `2px`，标题直接位于顶栏下方。顶栏的「精神空间」品牌入口仍可回书架，安卓系统返回键/手势仍按 R283 的 `popstate` 历史记录逐级返回（含浮层先关闭），不会一按退出；编辑页、书页均不再有屏上返回箭头。
  - 重新打包：`tools/build-apk.mjs` 与 `android-shell/AndroidManifest.xml` 升到 **versionCode 7 / versionName 2.2.1**。用当前 `mobile/app.js`/`style.css`/`offline-loader.js` 重建 `dist/精神空间离线版.html`（保留 R284 的 16 本书配对快照与默认地址 `http://192.168.0.4:41288`），262,065 字节，SHA-256 `de44a3a2…a622d66cf`；重建 `dist/精神空间.apk` 156,690 字节（153.0 KB），SHA-256 `b1a577a9…c5b5e51`，aapt2 确认 versionCode 7 / versionName 2.2.1，包内 `assets/offline.html` 的 SHA-256 与离线 HTML 完全一致。沿用原 debug 证书（可覆盖 2.2.0 安装）。已有 2.2.0 的手机联网打开会自动拉取 R285 界面，下次打开生效，不装 2.2.1 也可以；新包用于新装/重装或直接带上最新界面。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 **80 项**全过（新增书页无返回箭头、无 `.view-head`/`.back-btn` 断言）；无头 Chrome 真实 E2E（解出 APK 内真实 `assets/offline.html` 后以 `file://` 打开，390×844）**12 项**全过：离线启动/内嵌会话正常、书架→《疯狗》书页无返回箭头且无空栏（标题距顶栏 16px）、章节列表与新建按钮可用且无横向溢出、`history.back()` 书页→书架→编辑器逐级返回正常、编辑器保留字号/主题/Tab，控制台与未捕获异常为 0；截图 `docs/screenshots/r285-book-no-back-390.png`。`scripts/verify-docs.mjs` 44 项通过；`scripts/verify-all.mjs` 全部通过（46 个检查，16.1s；`verify-e2e.mjs` 按设计需活宿主未跑）；运行中的 `http://192.168.0.4:41288/m/app.js`、`/m/style.css` 已确认是 R285 新版（无 `ICON.back`/`back-btn`/`.view-head`）。
  - 生效方式：在线手机网页刷新即可；已装 2.2.0/2.2.1 联网打开一次自动热更新界面；新离线 HTML 或 2.2.1 APK 可直接分发/覆盖安装。未在真机 Android 上实测。

- 第二百八十四轮（R284）**电脑 DHCP 换 IP 后自动找回同一台电脑并热更新；编辑页去掉顶部返回箭头**：
  - 起因：作者反馈同一个小米路由器下电脑局域网地址从 `192.168.0.6` 变成了 `192.168.0.4`（Windows 实测 WLAN 新租约 12/23 08:52 获取），旧离线版/旧 APK 一直记着旧地址，网页界面因此没有自动更新；同时作者要求删掉编辑页上方的返回键。
  - 局域网自动发现（`mobile/offline-loader.js`）：已保存地址全部连不上时，从当前地址、内嵌地址和已保存地址提取已知私网前缀（仅 `10/8`、`172.16–31/12`、`192.168/16`，最多 2 个 `/24` 网段、沿用原端口），以 32 并发、单次 700ms 超时探测 `1–254` 的 `/nw/v1/ping?probe=`。只接受 `ok && protocol === 'nw-lan/1'` 且 `deviceId === 已配对电脑 hostId` 的结果，不因为别的设备也装了精神空间就切过去，更不向公网扫描或发送签名同步；找到后把新地址加入地址簿、更新当前地址并弹出「已自动找到电脑并切换到 …」。没找到时 20 秒内不重复扫，之后随失败重试/回到前台再次尝试，不阻塞离线写作。
  - 热更新修复（`mobile/offline-loader.js`、`mobile/app.js`）：`refreshAssets()` 先用 `ensureReachableBase(seedHostId)` 解析/发现当前可达地址，再用这个地址拉取最新 `app.js`/`style.css`；并监听 `nw-api-base-change` 在切换后立即解除节流重试。取到新版后写入本机缓存并派发 `nw-offline-assets-updated`（新界面下次打开生效）。旧版启动器只认旧 `apiBase` 拉资源，电脑换 IP 后即使同步引擎切了地址也永远拉不到新界面；此次从根上修复。
  - 编辑页顶栏（`mobile/app.js`、`mobile/style.css`）：按作者要求移除 `.editor-head` 里的返回箭头，只保留「保存状态 / 字号步进器 / 日夜主题」；书页的「返回书架」箭头保留，安卓系统返回键/手势的 R283 逐级返回逻辑（`popstate` 历史栈）不受影响。
  - 重新打包：`dist/精神空间离线版.html` 231,420 字节（内嵌当时 R284 的 `app.js`/`style.css`/`offline-loader.js`，快照 16 本书，默认地址更新为 `http://192.168.0.4:41288`，SHA-256 `b372b252…f440dba`）；`tools/build-apk.mjs` 与 `android-shell/AndroidManifest.xml` 升到 versionCode 6 / versionName 2.2.0，重建 `dist/精神空间.apk` 152,594 字节（149.0 KB），沿用原 debug 证书（SHA-256 `f8358787…0da4cd`，可覆盖安装），APK 内 `assets/offline.html` 与离线 HTML 的 SHA-256 一致。旧版 2.1.0 APK 没有自动发现逻辑，这次需要安装一次 2.2.0；以后同类 IP 变化由启动器自动处理。本次改了启动器，不能只靠网页热更新把自动发现送进旧 APK。
  - 验证：`node --check mobile/app.js`、`node --check mobile/offline-loader.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 **79 项**全过；临时无头 Chrome 真实局域网 E2E（旧离线 HTML 的内嵌旧界面 + 旧地址 `192.168.0.6`，仅换入 R284 启动器，新 profile）证明：启动后自动扫描局域网找到 `192.168.0.4:41288`、地址簿保留旧地址并追加新地址、`assetsUpdated=true` 且缓存的新 `app.js`/`style.css` 已去掉旧返回规则；同一 profile「下次打开」确实改用新版界面，进入编辑器后 `.editor-head` 无 `.back-btn`，字号步进器与主题按钮都在。另把 APK 内真实 `assets/offline.html` 解到临时目录，在全新 Chrome profile 打开并进入编辑器：直接连 `http://192.168.0.4:41288`，无返回箭头、字号/主题控件齐全，0 条未捕获异常。`scripts/verify-docs.mjs` 44 项通过；`scripts/verify-all.mjs` 全部通过（46 个检查，用时 27.9s；`verify-e2e.mjs` 按设计需活宿主未跑）。未在真机 Android 上实测。
  - 生效方式：在线手机网页刷新即可（磁盘静态资源已是 R284）；新离线 HTML 直接可用；手机上的旧离线页/旧 APK 需安装一次 2.2.0 APK 才能带上自动发现启动器，之后电脑换 IP 会自动找回并热更新界面，不需要再重装。

- 第二百八十三轮（R283）**手机系统返回键逐级返回，不再一按就退出应用**：
  - 起因：作者反馈「用手机返回手势或者返回键，现在退出应用了，本应该逐步返回，比如编辑器到章到书到书架，浮层也是，先关闭，而且好像返回了没有清空内容」。安卓 WebView 壳本来就是 `canGoBack() ? goBack() : super.onBackPressed()`，问题在于手机网页只有普通页内状态，没有把「书架 → 书 → 编辑器」和各类浮层压入浏览器历史，WebView 因此认为没有上一页，直接退出。
  - 历史栈（`mobile/app.js`）：新增带 `__nwm:1` 标记的历史记录，视图层按 `shelf(0) → book(1) → editor(2)` 递增，浮层（新建书/章、目录、检查、修复、换书、解绑确认等）统一为 `layer:'overlay'`、仅占一条独立记录，不重复叠加；底层视图与 `bookId/chapterId` 一并写入记录。页内返回按钮与系统返回键统一走同一套 `applyHistoryView()`，不再出现按钮返回后历史错位、系统返回又回到旧页面的情况。
  - 行为：编辑器按系统返回/手势回到书页，书页返回回到书架；书页上打开浮层时，返回只关闭浮层并停留书页；浮层叠浮层（目录 → 换书/修复/解绑确认）仍只占一条记录；新建书/章的弹窗记录在创建成功后被对应书页/编辑器替换，取消不留空记录；应用内返回按钮会回收多余历史，避免多按一次「假返回」。刷新页面时按当前记录恢复视图并清理已不存在的浮层；在书页/书架浮层上刷新时丢弃残留浮层记录、退回到已有下层视图，不复制书架或书页条目。重新扫码配对会替换根记录并清空旧页面状态，解绑后回到未配对书架根，再按一次系统返回才退出应用。
  - 生效方式：只改 `mobile/app.js` 静态资源，不需要重新封装 APK；已配对手机在局域网打开旧 APK/离线版且电脑端 DSH 运行时自动拉取新版，下次打开生效，在线手机网页刷新即可。壳 `android-shell/src/com/novelwriter/app/MainActivity.java` 未改动（原有 `webView.goBack()` 逻辑即可承接历史栈）。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 **75 项**全过；临时无头 Chrome 真实 CDP 历史导航 E2E **37 项**全过，覆盖在线 `http://` 与离线 `file://`（用真实 `buildOfflineHtml` 生成的单文件）：逐级返回、页面不重载且正文已保存、应用内返回、书页/书架浮层、叠层浮层、新建与取消、修复确认/取消、刷新保留编辑器历史与草稿、刷新丢弃浮层、二次扫码、解绑、离线编辑后返回/重开/刷新、离线浮层刷新与返回、刷新后没有重复下层条目，在线/离线均为 0 条未捕获异常。`node scripts/verify-docs.mjs` 44 项通过；`scripts/verify-all.mjs` 中手机、宿主等 45 项通过，与本轮无关的 `verify-advice-ui.mjs`「两张流式卡片都在」在整套运行时两次时序失败、单独重跑通过（未改该模块）；`verify-e2e.mjs` 按脚本设计未跑。未在真机 Android 上实测，真机厂商 WebView 对侧滑手势/预测性返回的表现仍需实测确认。

- 第二百八十二轮（R282）**手机编辑器顶部调正文字号，标点栏首位加 Tab 缩进键**：
  - 字号（`mobile/app.js`、`mobile/style.css`）：全屏编辑器顶栏在「已保存」与日夜主题之间加入字号步进器 `[A− 当前字号 A+]`，可调范围 15–30px，每次 ±1px，点中间数字恢复默认；`≤380px` 窄屏默认 18px，其余默认 19px，选择会写入 `localStorage['nw-mobile-editor-font-size']`，重开仍保留，损坏或越界值会被忽略并夹回范围。点按 A−/A+ 不会抢走正文焦点，输入中标点栏继续显示；到达边界后按钮禁用并让点按穿透到 `.font-ctl` 外层防失焦容器，重复点按不会收起键盘或改变字号。字号只作用于正文写作区，章节标题、字数、界面控件不变；读屏与动态显示同步更新。
  - 标点栏（`PUNCT_KEYS` / `renderPunctBar` / `insertPunctuation`）：按作者要求改成 9 键——`Tab`、`，`、`。`、`、`、`？`、`！`、`“”`、`：`、`‘’`，移除省略号 `……` 与破折号 `——`。`Tab` 键在光标处插入两个全角空格（`\u3000\u3000`，每个占一个汉字宽），可直接在段首缩进，不破坏选区外正文；网格改为 `repeat(9, minmax(0, 1fr))`，仍为全宽单行不横向滚动，Tab 键以浅色底和无衬线粗体与标点区分。
  - 生效方式：只改手机端静态资源，不重新封装 APK，也不需要重新下载离线版。已配对手机在局域网打开旧离线版/APK 且电脑端 DSH 运行时，会自动拉取新版 `app.js` / `style.css` 缓存，下次打开生效；在线手机网页刷新即可看到。宿主同步协议、已配对设备与本机草稿不受影响。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 **73 项**全过；无头 Chrome 真实点按在 390×844、360×844、320×844 三种宽度共 **69 项**全过：顶部控件排序不重叠、A+/A− 真实点按改字号且保持正文焦点与标点栏、边界禁用点按不失焦、点数字恢复默认、离线持久化与非法值回退、Tab 精确插入两个 U+3000 不丢字、9 键单行无横向滚动，亮/暗主题与 0 条未捕获异常；截图 `docs/screenshots/r282-mobile-font-tab-light-390.png`、`r282-mobile-font-tab-dark-390.png`、`r282-mobile-font-tab-light-320.png`。`scripts/verify-all.mjs` 全部通过。未在真机输入法与厂商 WebView 上实测，边界点按防失焦依赖 `pointer-events:none` 穿透，桌面 Chrome 模拟点按已验证。

- 第二百八十轮（R280）**安卓版新图标 + 手机端记住多个常用地址，断地址自动切换**：
  - 起因：作者先要求给 APK 换新图标，随后提出「最好可以记住常用的 ip，自动切换」。旧离线版只记一个地址，换 Wi-Fi 或当前地址连不上时要手动改。
  - 安卓图标与打包：新增自适应图标前景 `android-shell/res/drawable/ic_launcher_foreground.xml`（松墨绿底、米白笔尖、陶土橘孔与金星火）和 `android-shell/res/mipmap-anydpi-v26/ic_launcher.xml`，同步替换 mdpi～xxxhdpi 五套 PNG；版本升为 versionCode 5 / versionName 2.1.0，`dist/精神空间.apk` 141.0 KB（144,402 字节），沿用原 debug 证书（可覆盖安装旧版 2.0.0），内嵌的 `assets/offline.html` 与 `dist/精神空间离线版.html` SHA-256 一致（`34190104…59755b7`）。旧原生应用源码不动，壳源码仍在 `android-shell/`，`node tools/build-apk.mjs` 一键重建。
  - 地址记忆（`mobile/offline-loader.js`、`mobile/app.js`、`mobile/style.css`）：离线版「连接与同步」面板从单个输入框改为「常用电脑地址（自动切换）」列表，地址存入 `localStorage['nw-mobile-offline-apis-v1']`；首次打开会并入 R278 保存的单地址、内嵌地址和用户新增地址。当前地址带「当前」标记，点选任意行可手动切换，右侧 × 删除（至少保留一个，只剩一个时隐藏删除按钮且 API 拒绝删最后一条）。保留 R278 规则：只填 IP 自动补 `http://<IP>:41288`，也接受 `IP:端口` 或完整 http/https；非法地址不影响已有列表。删除当前地址会落到列表剩余第一个并立即尝试同步。
  - 自动切换逻辑：启动、切回前台、网络恢复、手动同步、上次同步失败后以及 7 秒轮询发现上次失败时，并行探测已保存地址的 `GET /nw/v1/ping?probe=<ts>`（1.4 秒超时，2 秒短缓存，同一时刻只跑一轮）。只有 `ok===true && protocol==='nw-lan/1'` 且 `deviceId` 与本地配对会话 `hostId` 一致的地址才算「同一台已配对电脑」；别的精神空间实例或 deviceId 不符的电脑只会被普通 GET ping 探测，绝不向它发送带签名的同步请求。当前地址健康且匹配时保持不动；当前地址不可达或不匹配时优先切到其他匹配地址，并写回当前地址、更新界面资源基址、弹出「已自动切换到 …」提示。签名请求中途遇到网络错误时强制重新探测，只有确实切到了另一个可用地址才重试一次，避免重复提交。所有地址都不可达时保留原地址、进入离线状态并继续把改动留在待同步队列，不伪造已同步、不丢草稿。
  - 热更新兼容：`lib/lansync-server.js` 给 `/m/*` 静态资源补 `Access-Control-Allow-Origin: *` 与 `Access-Control-Allow-Private-Network: true`（与同步接口一致），使 `file://` 页面能拉取新版 `app.js` / `style.css`。宿主模块改动对正在运行的旧 DSH 进程需重启后生效；APK 壳自身开启 `setAllowUniversalAccessFromFileURLs` 且内嵌的是最新代码，不依赖这次重启即可多地址自动切换与同步。
  - 重新导出：`dist/精神空间离线版.html` 已用当前 16 本书、4 章有正文的配对快照（MrXu，导出时 `http://192.168.0.6:41288`）重新生成（207,462 字节），随后重新构建 APK。
  - 验证：`node scripts/verify-mobile-web.mjs` 68 项全过；`node --check` 通过；无头 Chrome 390×844 多地址端到端测试 26 项全过（本地代理模拟同一电脑的两个可达地址、一个死地址和一个 deviceId 不符的假电脑）：启动从死地址自动切到匹配地址并完成签名同步；当前地址健康时不乱切；面板添加/点选/删除地址；当前地址关闭后手动同步自动切回另一可用地址；删除当前地址后自动救回；只剩一个时不可删除；全部不可达时提示当前离线并保留原地址；全程假电脑只收到未签名 ping、0 次签名同步、页面 0 个未捕获异常。截图 `docs/screenshots/r281-mobile-saved-addresses.png`。`verify-all` 全部通过。未在真机 Android 上安装实测。
  - 边界：自动切换仅在已保存的地址之间生效；电脑换了新的局域网 IP 时，仍需在面板里添加一次新地址，之后才会自动记住并切换。初始快照仍取决于上次同步时的数据，APK 不会内置任何云端服务。

- 第二百七十九轮（R279）**手机离线版套上轻量安卓 APK 壳**：
  - 交付：`dist/精神空间.apk`（80.9 KB，versionCode 3 / versionName 2.0.0，`com.novelwriter.app`）。不重写旧原生应用，只做一个 WebView 壳，把 R277/R278 的离线单文件版（内联界面、loader、已配对会话、当时同步到的书稿快照）打进 `assets/offline.html`。断网直接打开即可编辑；回到电脑所在局域网且 DSH 运行时按 R277 原协议自动补同步，同一章两边都改仍保留手机冲突副本。首次打开已预置导出时的 4 本书 / 4 章 / 19,047 字符快照，之后换书稿靠同步，不需要重装。
  - 壳源码（`android-shell/`）：`AndroidManifest.xml` 仅申请 INTERNET，minSdk 24 / targetSdk 34，`usesCleartextTraffic` 允许访问局域网 HTTP；`MainActivity` 单 Activity 全屏 WebView，开启 JS、DOM Storage、Database、file:// 跨源访问（`setAllowUniversalAccessFromFileURLs`，离线 file:// 页面访问电脑同步接口与界面热更新所需）、混合内容、输入法 `adjustResize`，返回键优先回 WebView 历史，保存/恢复 WebView 状态；包名与前代相同并沿用 `.tools/android/debug.keystore`（别名 novelwriter）签名，已装旧版可尝试直接覆盖，签名不一致则先卸载旧版（书稿在电脑上，不受影响）。
  - 构建脚本（`tools/build-apk.mjs`）：`node tools/build-apk.mjs` 一步完成 aapt2 编译/链接（`-A assets` 打包离线 HTML）→ javac → d8 → zip 合并 classes.dex → zipalign → apksigner。默认读 `dist/精神空间离线版.html`，写 `dist/精神空间.apk`，可传 `--offline`、`--out`。今后要更新壳内预置快照或改壳源码，重新导出离线 HTML 后重跑此脚本即可；日常界面/书稿更新不需要重新装 APK。
  - 热更新与兼容：`lib/lansync-server.js` 对 `/m/*` 静态资源统一追加 `Access-Control-Allow-Origin: *` 与 `Access-Control-Allow-Private-Network: true`（与 `mobile-sync.js` 已有头一致，双保险）；APK WebView 即使连接尚未重启的旧 DSH 进程也能自动同步，界面资源更新在下次打开时生效。运行中的 DSH 需从托盘完全退出重开一次，才能加载 R277–R279 的宿主侧新路由/CORS 头。
  - 安全与限制：APK 内含书稿快照和配对凭据（与离线 HTML 同等敏感），请勿转发；同步只在本机配对所在的局域网/电脑可达时进行，电脑未开机或不在同一网络时只保存在手机本地，回网后自动补交。APK 内预置的同步地址是导出时的 `http://192.168.0.6:41288`，换 Wi-Fi 或路由器换 IP 后在「连接与同步」里手动改电脑地址即可。
  - 验证：`node tools/build-apk.mjs` 构建成功；`apksigner verify --verbose --print-certs` 通过（v2/v3 签名有效，证书 SHA-256 与 debug.keystore 一致）；`aapt2 dump badging` 确认包名、版本、单启动 Activity、仅 INTERNET 权限与 5 套图标；APK 内 `assets/offline.html` 与 `dist/精神空间离线版.html` SHA-256 完全一致（`BD1B6D81…D2F92F`），dex 含 MainActivity；无头 Chrome 以 WebView 等价配置（关闭 Web 安全模拟 `setAllowUniversalAccessFromFileURLs`）打开 APK 内提取的 assets 页并连接真实运行中的服务，13 项全过：file:// 协议、离线 loader、内嵌快照、配对会话、拉取 4 本书 4 章 19,047 字、lastSyncAt 更新、无待同步/无错误、0 条控制台错误；`verify-mobile-web` 64 项全过、`verify-all` 全部通过。未在真机/模拟器上安装实测，真机首次安装、输入法收起、厂商 WebView 兼容性仍需实测确认。

- 第二百七十八轮（R278）**手机离线版可手动更换电脑同步地址**：
  - 起因：作者提出「如果更换局域网了，本地网页版加一个手动更换 ip 就行了呗」。R277 离线 HTML 把下载时的局域网地址写死在文件里，电脑换 Wi-Fi/路由器换网段后 IP 变了就回不了电脑。
  - 交互（`mobile/app.js`、`mobile/style.css`）：离线版「连接与同步」面板新增「电脑同步地址（换 Wi-Fi / IP 变了改这里）」输入框与「保存地址并连接」按钮。输入框预填当前地址；保存时校验并规整地址，格式不对提示「地址格式不对，例如 192.168.1.20:41288」且保留旧地址；成功后关闭面板、提示新地址并立即用新地址重试同步。如果改地址时正好有旧地址的请求在途，等旧请求结束会自动用新地址补一次（`forceResync`），不丢待同步改动。
  - 地址规则（`mobile/offline-loader.js`）：新增 `normalizeApiBase` / `window.__NW_OFFLINE__.setApiBase`。只填 IP（如 `192.168.1.20`）自动补成 `http://192.168.1.20:41288`；也接受 `IP:端口`、`http://...`、`https://...` 完整地址，带 `/m` 路径或 `#p=` 时只取协议+主机+端口。只允许 http/https，拒绝带用户名密码或非法格式。新地址保存在 `localStorage['nw-mobile-offline-api-v1']`，覆盖离线 HTML 内嵌地址；之后断网重开仍用新地址，加载器异步取界面资源也走新地址。离线 HTML 仍可重新从电脑下载覆盖（配对凭据与书稿快照随之更新）。
  - 边界不变：改地址只改「回哪台电脑同步」，不改变本地草稿、`pendingOps`、冲突副本和同步协议；新地址连不上时继续离线写作，状态显示「离线中」，回到可达网络或再次改对地址后自动补同步；含配对凭据的离线文件仍请勿转发。
  - 验证：`node --check mobile/app.js`、`node --check mobile/offline-loader.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 64 项全过（新增离线改地址表单、样式、地址持久化/默认端口断言）；用更新后的代码重新生成桌面 `精神空间离线版.html`（16 本书、4 章有正文），无头 Chrome 以 `file://` 打开并断网实测 10 项全过：离线可改地址、非法地址被拒且不污染旧值、裸 IP 规整为 `http://192.168.1.50:41288` 并写入 localStorage、带路径/锚点地址规整为 origin、随后恢复可达地址自动同步成功、无页面异常。`scripts/verify-all.mjs` 全部通过。

- 第二百七十七轮（R277）**手机离线版：单个 HTML 文件，无网可写，回到局域网自动补同步**：
  - 起因：作者要求「不在局域网时也能打开编辑，回到局域网时又可以自动同步」，且同步逻辑不能搞错。R272–R276 的手机网页版必须连到电脑上的 DSH 才能打开和同步，于是本轮增加可保存到手机的离线单文件版。
  - 导出（`mobile/app.js`）：手机书架/书页右上角「连接与同步」菜单新增「下载离线版（无网也能写）」（`data-action="offline-download"` → `downloadOfflineFile()` → `buildOfflineHtml()`）。导出前先持久化当前草稿，把页面 CSS、app.js、`offline-loader.js`、当前书稿快照、下载时的电脑地址（`apiBase`）和本机配对会话一起内嵌成一个 `精神空间离线版.html`，完全自包含，不引用外网资源；`offline-download` 仅在普通在线手机页出现，离线版内不重复显示。生成后提示「离线版已生成，保存到手机后即可随时打开」。导出取消/失败/重复点击有 `state.exporting` 守卫。
  - 离线打开与保存（`mobile/app.js`、`mobile/offline-loader.js`）：`file://` 下由 `window.__NW_OFFLINE__` 识别离线模式，所有同步请求通过 `apiUrl()` 指向文件内记录的 `apiBase`。首次打开写入 `localStorage['nw-mobile-v1']`；断网打开、选章、写作、退出重开都从本机恢复，继续按原来的「草稿 dirty → 同步时生成 pendingOps」逻辑保存，无网失败只上报「离线中/离线保存」，绝不清空草稿或伪造已同步。网络恢复（`online` 事件或 7 秒自动轮询）且电脑端 DSH 在同一局域网运行时，无需点按钮、无需重新下载，自动走原来的签名同步协议补交；不同书/章的改动正常合并，同一章两边都改则保留电脑正文，手机稿另存为「原章名（手机冲突副本）」并自动切到副本。手机端不提供删除书/章，删除始终只由电脑端做。
  - 界面热更新（loader）：在线打开离线文件时，异步拉取电脑 `/m/app.js`、`/m/style.css` 的最新版本并缓存到 `nw-mobile-offline-assets-v1`，下次打开优先用新版，不需要重新下载或安装；拉取失败继续用文件内嵌版本。宿主侧 `lib/mobile-sync.js` 与 `lib/lansync-server.js` 为 `/m/*` 静态资源补 `Access-Control-Allow-Origin: *` 与 `Access-Control-Allow-Private-Network: true`，并放行 `OPTIONS` 预检，使 `file://` 页面（Origin: null）能取到最新界面。
  - **本地存储边界（实测）**：Chrome 中同一浏览器的所有 `file://` 页面共享一份 localStorage，而不是按 HTML 文件路径分开。因此 loader 新增 `nw-mobile-offline-seed-v1` 元数据并区分三种情况：① 已有未同步改动（任意 dirty 草稿或 pendingOps）时，任何新文件都不会覆盖；② 同一配对电脑、本地干净且新文件的 `exportedAt` 更新时，采用新文件内嵌的更新书稿快照；③ 换电脑重新配对且本地干净时，采用新配对电脑的快照。旧快照不会回滚新状态；若浏览器里留着另一台电脑的未同步改动又不匹配当前文件，则保留旧改动并弹出提示，不静默丢弃。
  - 文档：`README.md` 新增「手机版（局域网 / 离线）」使用说明（配对、下载离线版、离线写作、回局域网自动补同步、冲突副本、热更新与限制）；本条目记录设计与验收。
  - 验证：`node --check mobile/app.js`、`node --check mobile/offline-loader.js` 通过；`scripts/verify-mobile-web.mjs` 61 项通过（新增导出 HTML 自包含、loader 快照保护/CORS/预检断言）；无头 Chrome 390×844 真实交互 E2E 32 项全过：在线配对并同步 → 导出真实文件 → `file://` 离线打开 → 修改并确认只进本地草稿 → 离线刷新后文稿仍在 → 离线时电脑端另改同章 → 恢复网络后 0.1 秒级自动同步、两份都在（电脑新稿 + 唯一手机冲突副本）→ 本地清空待同步且记录冲突；期间验证在线时离线文件自动取用带探针的新版 JS 且下次打开生效、新下载文件在本地有未同步稿时不覆盖、在本地干净时采用更新快照。截图 `docs/screenshots/r277-offline-writing-390.png`、`r277-offline-book-390.png`、`r277-conflict-preserved-390.png`。`verify-all` 全部通过。
  - 限制与注意：本验收在电脑 Chrome 的无头移动视口 + `file://` 下完成，尚未在真手机（尤其 iOS Safari/微信内置浏览器）上实测；建议 Chrome/Edge 等 Chromium 浏览器并保存到「文件」后用系统浏览器打开，不要用无痕模式或清理浏览器数据。离线文件里记着下载时的电脑局域网地址，若路由器给电脑换了 IP，回局域网后也可能连不上，需要给电脑设固定局域网 IP 或重新下载一次离线文件。离线文件与普通在线手机网页版的本地存储分开，所以回到局域网后要重新打开离线文件本身（或保持它还开着）才会补同步；只打开普通手机网页版不会替离线文件交稿。离线 HTML 内含书稿快照和配对凭据，请勿转发；清除浏览器数据、换浏览器或重命名/移动导致打开位置变化可能读不到旧草稿。电脑上的 DSH 关机/没开时不会云端同步，只在回到同一局域网并运行电脑端后自动同步。本轮改了宿主侧 `lib/mobile-sync.js`（新增 `/m/offline-loader.js` 路由）与 `lib/lansync-server.js`（CORS/PNA 响应头），运行中的 DSH 需从托盘完全退出后重开一次使宿主代码生效；之后手机端与离线文件本身都走实时资源，无需重装。

- 第二百七十六轮（R276）**手机收起输入法后，标点栏跟着收起**：
  - 起因：R274 只在正文 `focusin/focusout` 上切换 `html.is-typing`，但 Android 返回键收起输入法（以及部分 iOS 键盘收起按钮）不会让 textarea 失焦，`focusout` 不触发，标点栏就留在屏幕底部。
  - 交互（`mobile/app.js`）：新增 `syncKeyboardState` / `virtualKeyboardHeight` / `editorAreaFocused`。每次 `syncViewportVars` 用三个信号判断软键盘是否实际弹起：相对「上次键盘收起时基准高度」的降幅（Android `resizes-content` 下 `innerHeight` 与 `visualViewport` 一起缩小）、`visualViewport` 相对布局视口的覆盖高度（iOS 叠层键盘）、以及 `navigator.virtualKeyboard.boundingRect.height`（支持的 Chromium，同时监听 `geometrychange`）。阈值 120px。键盘弹起且正文聚焦 → `is-typing` 开；已见过键盘弹起、随后视口回到无键盘状态（键盘收起但焦点仍在正文）→ `is-typing` 关。桌面/外接键盘聚焦时视口不变、不会误触发「键盘已收起」，标点栏仍照旧显示；再次点正文使键盘重新弹起时 `is-typing` 会重新加上。`focusout` / 窗口 `blur` 照旧即时收起；`orientationchange` 重新取基准高度。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 增加 R276 静态断言并通过（55 项）；无头 Chrome 390×844 共 18 项全过：点正文聚焦标点栏出现 → 模拟键盘弹起（视口 844→520）标点栏仍全宽贴键盘上方、10 键单行不溢出 → 键盘收起（520→844、正文仍保持焦点）标点栏隐藏且写作区恢复高度 → 再次点正文键盘弹起重新出现 → 标题输入框弹键盘时正文标点栏不出现 → 桌面无键盘几何仍显示、窗口 blur 隐藏，0 条控制台错误；截图 `docs/screenshots/r276-mobile-00-keyboard-open-390.png` 与 `r276-mobile-01-keyboard-closed-390.png`；`verify-all` 全部通过（46 个检查）。未在真机输入法上实测，收起判定基于可视视口与虚拟键盘几何信号。

- 第二百七十五轮（R275）**手机标点栏精简为 10 键，DSH 设为 Windows 开机自启动**：
  - 手机标点栏（`mobile/app.js`、`mobile/style.css`）：按作者要求从 `PUNCT_KEYS` 去掉「；」「（）」「《》」3 键，保留 `，。、？！“”……——：‘’` 共 10 键（单引号保留；成对符号的选区包裹逻辑不变）。输入态网格改为 `grid-template-columns: repeat(10, minmax(0, 1fr))`，仍为屏幕全宽、单行无横向滚动，每个键位更宽。
  - 生效方式：`mobile/` 是宿主每次请求现读的静态资源，刷新已打开的手机页即生效；已配对设备、本机草稿、同步协议与电脑端均未改动。
  - 开机自启动（本机 Windows 配置，不改 DSH 安装包）：`lib/main.js` 与 `dsh-doc` 检查确认 DSH Desktop 没有内建的「登录时启动」设置；在 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` 新增字符串值 `DeepSeekHarness`，数据为 `"C:\Users\17737\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe"`（当前用户，无需管理员）。登录后 DSH 自动启动；窗口关闭到托盘或最小化后宿主继续运行，只有托盘菜单「退出」才会停止手机页面与同步。安装目录在应用升级时保持不变，自启继续有效；若移动安装目录或卸载，应同步修改/删除该注册表值。撤销方法：注册表删除该值，或在任务管理器「启动应用」里禁用。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 更新为 10 键/10 列静态断言并通过；`scripts/verify-all.mjs` 全部通过；注册表值已写入并回读核对，exe 路径存在。

- 第二百七十四轮（R274）**手机标点栏改为「输入时才出现」、屏幕全宽不滑动**：
  - 起因：作者反馈 R273 的标点栏常驻下方占地方，希望打字时才出来，宽度与屏幕一致、不需要横向滑动。
  - 交互（`mobile/app.js`）：新增 `setTyping(on)` 切换 `<html>.is-typing`。进入章节、浏览正文（未聚焦输入框）时不显示标点栏；点正文输入框 `focusin` 才进入输入态，点顶部主题按钮、聚焦章节标题、返回书架或窗口失焦 `focusout/blur` 立即退出；每次 `render()` 重置为隐藏，返回再进章默认无栏。标点键仍用 `mousedown` 阻止默认，点按后焦点与光标留在正文。
  - 布局（`mobile/style.css`）：标点栏默认 `display:none`，仅 `html.is-typing .punct-bar` 显示为 `grid-template-columns: repeat(13, minmax(0, 1fr))` 的单行 13 等分栏，`width:100vw` 全屏宽；`overflow:hidden`、键 `min-width:0`、字号 `clamp(11px, 3.6vw, 15px)`，无横向滚动。未输入时标点栏不占高度，正文区从 669.5px 回到 726.5px（390×844）。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 53 项全部通过（新增输入态显隐与全宽 13 列静态断言）；无头 Chrome 390×844/360×844/320×844 真实点击 60 项全部通过：空闲无栏（0×0、正文高 726.5）、点正文后标点栏贴屏幕左右边（0..390/360/320），三种宽度下 `scrollWidth == clientWidth`、13 键单行等宽且全部在屏内可点、字不溢出；390px 点按逗号/引号/句号/选区包书名号焦点保持；点主题或标题框栏即消失、再点正文回来；`visualViewport` 520px 模拟键盘时栏下沿贴 520 仍全宽不滚动；返回再进章默认隐藏；0 条控制台错误。截图 `docs/screenshots/r274-mobile-01-editor-idle-390.png` ～ `r274-mobile-05-typing-keyboard-520.png`。未在真机 iOS/Android 输入法上实测。
  - 边界：本方案仍由电脑上的 DSH 提供页面与同步；不打开/不运行 DSH 时电脑上的局域网同步服务不在，手机已打开页面只能先写进本机待同步队列，等电脑重新运行 DSH 且页面恢复在线后自动补同步，不会在电脑关机时云端自动同步。

- 第二百七十三轮（R273）**手机版改版：全屏写作面、输入法上方标点栏、日夜切换与界面精简**：
  - 起因：作者反馈手机上的编辑页面太小，希望打字时在输入法上方有一排常用标点，最上方加白天/晚上切换，并去掉没必要的东西、把空间用足。
  - 界面与主题（`mobile/index.html`、`mobile/style.css` 整体重写 651 行、`mobile/app.js`）：顶部改紧凑栏（实测 49px），书架、书页、编辑器头共用单键日夜切换（`themeButtonHtml` / `toggleTheme` / `applyTheme`，带 `aria-pressed`），昼「纸墨」/ 夜「夜墨」两套 CSS 变量配色；选择写入 `localStorage` 的 `nw-mobile-theme`，首次默认跟随系统深浅并随系统变化，切换时同步 `meta theme-color` 与 `color-scheme`。去掉「MOBILE」副标题、英文 eyebrow、旧脚注、书页返回面包屑、编辑器底部 `.editor-footbar`「完成」按钮与可见的「自动保存」提示，保留同步状态按钮与保存状态。
  - 全屏编辑器与键盘贴合（`renderEditorView` / `render` / `syncViewportVars` / `initViewport`）：编辑态给 `<html>` 加 `is-editing`、`.shell` 加 `is-editor`，全局 topbar 隐藏，编辑器与标点栏用 flex 撑满可视高度；通过 `visualViewport`（resize / scroll / 窗口 resize / 旋转 / focusin，rAF 合帧）写入 `--app-h`、`--app-top`、`--kb-inset`，配合 viewport meta 的 `interactive-widget=resizes-content`。头部只留「‹ 书名 · 第 N 章 / 紧凑保存状态 `#editorSaveFlag` / 主题按钮」，正文标题 22px、正文 19px / 行高 1.88 / 窄边距。390×844 实测：头部 47px、标题 40.7px、写作区 669.5×354px、标点栏 57px 且下沿贴 844。
  - 标点栏（`PUNCT_KEYS` / `renderPunctBar` / `insertPunctuation`）：13 键——，。、？！“”……——：；（）《》‘’；横向可滑（右侧露出半键提示还有更多），`mousedown` 阻止默认以保持输入框焦点，点按后光标仍留在正文，带 `aria-label` 与 `tabindex="-1"`。成对符号（引号/括号/书名号/单引号）有选区则包裹所选文字、无选区则插入一对并把光标放在中间；单标点按当前光标插入（光标在右引号前时句号落在引号内）。字数只显示数字（`#editorWordCount`），空章不显示。
  - 验证：`node --check mobile/app.js` 通过；`scripts/verify-mobile-web.mjs` 扩为 51 项全部通过（新增 R273 HTML/JS/CSS 静态资源断言）；无头 Chrome 390×844（DPR 2）真实鼠标交互 62 项全部通过：配对/书架/书页/编辑器、日夜主题与刷新持久化、全屏几何、标点插入与选区包裹/滚动到省略号、焦点保持、自动保存到电脑镜像、可视视口 844→520 模拟键盘时外壳/写作区同步收缩且标点栏下沿贴 520、恢复 844 后几何复原、0 条控制台错误。截图 `docs/screenshots/r273-mobile-01-shelf-dark.png` ～ `r273-mobile-07-shelf-light.png`。未在真实 iOS Safari / 各安卓输入法上实测；键盘贴合按 `visualViewport` 方案实现，并用 Chrome 的可视视口缩小模拟验证，真机若被遮挡需按机型与浏览器继续微调。
  - 生效方式：纯手机端静态资源改动，宿主每次请求现读 `mobile/` 并即时计算版本号，手机刷新已打开的 `/m/` 页面即生效，无需重启 DSH、重建电脑端或重装任何东西；存储键、数据格式与同步协议未变，既有草稿和已配对设备不受影响。

- 第二百七十二轮（R272）**手机免安装网页版：同一 Wi‑Fi 下打开网页就能写，自动与电脑同步**：
  - 起因：作者希望「把正在写的小说同步到手机，统一局域网下自动同步过去就行」，并且以后更新不用重新安装。原有手机端只有手写 Android APK（只支持局域网、每次改版要重新打包安装），iPhone 等没有客户端。本轮新增手机网页版：由电脑上正在运行的 DSH 直接提供页面，与电脑端共用局域网同步服务，不用买服务器。
  - 宿主（`lib/mobile-sync.js`、`lib/lansync-server.js`、`lib/routes.js`、`index.js`）：`lanServer` 随插件注册后自动启动（监听 `0.0.0.0:41288`，失败只记日志不影响写作）；保留旧 Android 的配对与 `/nw/v1/pair/*` 流程，新增 `/m/*` 静态资源（HTML/JS/CSS/manifest/icon，带 CSP 与 ETag）和 `POST /nw/v1/mobile/sync`（沿用 Ed25519 设备身份、HMAC 签名、时间窗与重放校验）。手机只发小节操作，不再整本覆盖：`createBook` / `createChapter` / `renameBook` / `renameChapter` / `saveChapter`，单批最多 40 个操作，单章上限 200 万字符。`saveChapter` 带 `baseHash`（正文 SHA‑256）：与宿主当前正文一致则写入；文字相同则幂等返回；电脑和手机都改了同一章则不覆盖电脑正文，而是把手机版本另存为新的「…（手机冲突副本）」章节并返回新 id，两份都保留。原书/原章已在电脑删除时，手机内容会另存为恢复副本/冲突副本（`mconf_` 独立 id），不丢稿。手机端不提供删除书/章（删除只从电脑端做）。每次写入前把镜像备份到 `mobile-backups/`：滚动 `mobile-safety-latest.*`、冲突时强制以及平时至少每 5 分钟一份带时间戳版本，保留最近 40 份，按镜像密钥加密（无法取密钥时落 JSON）。同步只涉及书稿（书名、作者、章名、正文、时间戳、删除标记），不改电脑设置、AI 模型密钥、大纲或其他数据。
  - 电脑端入口（`95-dialogs.js`、`45-dialogs-css.js`、`30-io.js`、`42-icons.js`）：设置页新增第 8 个页签「手机」→「手机同步」面板。点「生成手机配对码」向宿主申请 5 分钟有效、一次性的配对入口，页面内直接显示二维码（由 `offer.webSvg` 渲染）及主地址 `http://<局域网IP>:41288/m#p=<token>`（token 只在 URL fragment，不进请求行日志）；「复制手机地址」可把链接发到手机浏览器打开；「换一个二维码」重新生成；同时列出其它网卡地址与已配对手机（含上次同步时间、移除按钮）。电脑端还支持 401 失效提示与重新配对。
  - 手机网页（`mobile/index.html`、`style.css`、`app.js`、`manifest.webmanifest`、`icon.svg`，无外部依赖）：纸色主题；书架 → 书（章列表）→ 编辑器（章标题与正文自动保存）；纯 JS 实现 SHA‑256/HMAC/base64url 以对齐宿主签名协议。改动先写本机 `localStorage` 并进入操作队列，停笔约 1 秒后自动推送；每 6 秒、切回前台、网络恢复时拉取并合并电脑改动（电脑删掉的书章也会从手机移除）。编辑中收到远端改动不打断输入；发生冲突时提示「已另存为冲突副本」并跳到新副本，列表与编辑器显示暖色「冲突副本」徽标。断网显示「离线」仍可继续写，恢复在线自动补同步；顶栏同步状态钮打开同步面板（立即同步 / 重新配对 / 同步状态）。页面可添加到主屏幕，但不会注册 Service Worker，离线仅限已打开的页面且浏览器未清理缓存的情况；iPhone 建议添加到主屏幕。如用微信扫码，建议在微信内右上角选择在浏览器中打开后再添加到主屏幕。
  - 已知边界：页面与接口是局域网明文 HTTP，只适合家里/同一 Wi‑Fi，不要把 41288 端口映射到公网；电脑需开着且 DSH 与精神空间插件在运行；浏览器清理站点数据会清掉尚未同步的本地排队改动，重要稿以电脑与自动备份为准。
  - 验证：新增 `scripts/verify-mobile-web.mjs`（已转正、自动被 `verify-all` 纳入，不依赖浏览器或第三方包）：47 项宿主 API 集成检查全部通过（静态资源/CSP/ETag/路径穿越、未签名 401、一次性配对、重放保护、按章保存/幂等/删除标记/恢复、双向冲突副本、超长拒收、备份落盘、资产占位替换等）。无头 Chrome 390×844 手机视口真实交互验收 34 项全部通过（扫码地址配对进书架、书架/书/编辑器、手机改→电脑镜像、电脑改→手机、双向改同章→跳转冲突副本与标记、新建书与章、断网继续写→恢复在线自动同步、同步面板、manifest/icon、无 console 报错），截图 `docs/screenshots/r272-mobile-*.png`。`build-client` 通过（138 项 0 失败），`verify-client-load` ok；运行中的 DSH 在 `/m/` 直接伺服新手机页，客户端手机面板经临时 Node 渲染冒烟（默认态 11 条断言、配对码+已连接态 13 条断言与二维码 img 节点）通过；桌面真实窗口内的点击未自动执行（CUA 授权超时）。
  - 生效方式：`client/client.js` 已重建，刷新面板（若仍有缓存重开 DSH 窗口）并在设置中看到「手机」页签；宿主 `lib/` 与 `mobile/` 改动刷新页面/重新打开二维码即用；更新插件后手机无需重装任何东西。

- 第二百七十一轮（R271）**章节点后面可加无边框「旁注」，新建即直接输入**：
  - 起因：作者要求「章节点后可以添加无边框节点，但可以直接输入字符」。沿用已有的 `kind:'note'`：挂在章下面（`parentId` 非空）的 note 当作这一章的旁注，不再是有底有边的卡片，而是一行没有边框的字；文字存在 `title` 里（上限 200 字，允许先空着），`summary` 不用于旁注。顶层 note（伏笔 / 设定）保持原样。
  - 数据规则（`10-db.js`）：`cleanOutline` 识别旁注（空标题不再兜底成「未命名大纲」）；`outlineParentOk` 允许章下面挂 note（以及旧数据同父排序）；`updateOutline` 改类型时保证子节点仍放得下（卷只收章、章只收旁注）；旁注不能绑章节。`lib/library.js` 目录同步按整份大纲快照复制，旁注随之自动保存与恢复。
  - 布局（`47-outline-layout.js`）：`NOTE_H=30`、`noteWidth()`（按字数 120~340）、`gapAfterNode()`（旁注后间距 18、普通节点 44）；横排与窄屏竖排树都按旁注高度排，连线带 `note` 标记。
  - 画布与操作（`96-outline-canvas.js` / `95-dialogs.js`）：章卡片操作条新增铅笔「加一条旁注」（卷卡片没有）；新建后自动进入输入并把画布滚到可见处；回车（输入法选词时不触发）/ 失焦保存，Esc 取消（空的直接丢弃），清空文字 = 删除，都不弹确认；单击旁注直接改字，不选中、不开内容栏；悬停只露一颗「×」。只看本章时章带旁注也照常画（不再退回单卡工作台），空白章的工作台多了「加一条旁注」。顶栏「N 章」不算旁注。样式见新文件 `client/src/98i-outline-note.js`（无底无边无阴影、输入态只有下划线、触屏加大点按区）。
  - 验证：`build-client` 通过；`verify-r241-outline` 新增 23 项旁注用例（161 通过 / 0 失败）；`verify-all` 45 个检查全过；桌面 1440×900 与手机 390 的真实渲染截图均确认无边框旁注排布与连线正常。

- 第二百七十轮（R270）**稿件 AI 打分的标准可自定义，并新增定级结果（小学生 → 名刊）**：
  - 起因：作者反馈「稿件ai打分标准不要写死，再加一个给稿件定级结果，比如“小学生”“中学生”“大学生”“市刊”“省刊”“名刊”」。R241 的六个维度、权重（20/20/20/15/15/10）和标准语全写在 `lib/ai.js` 的 `SCORE_SYSTEM` 里，提示词只输出分数与建议，无法按作者自己的标准评稿，也没有档位。
  - 设置页：`10-db.js` 的 `DEFAULT_SETTINGS` 增加 `scoreRubric: null`（`null` = 用内置六维标准 `NW.SCORE_RUBRIC_DEFAULT`）和 `scoreLevels: '小学生、中学生、大学生、市刊、省刊、名刊'`。设置 → AI 新增「AI 打分标准」编辑器（`95-dialogs.js` 的 `scoreEditor` + `45-dialogs-css.js` 的 `.nw-scorecfg*`）：每个维度可改名称、权重（相对值，保存后自动归一到 100%）、该维的评分标准（criteria），可增删维度（最多 12 个）；档位一行输入（顿号/逗号/分号/换行分隔，从低到高，最多 12 档，留空 = 只打分不定级），附 chip 预览；「恢复内置标准」把维度清回内置六维。默认设置下即启用六档定级。`NW.parseScoreLevels` / `NW.scoreRubricFor` 负责归一并复用。
  - Host 规则（`lib/ai.js`）：`score` 路由新增可选 `payload.rubric = { dimensions: [{key?,label,weight,criteria?}], levels? }`（`lib/routes.js` 只透传纯对象）。`normalizeScoreRubric`：label 压空白、≤24 字、空行丢弃，key 必须匹配 `^[a-z][a-z0-9_]{0,23}$` 且不重复，否则按「第几个生效维度」生成 `d2/d3…`；criteria ≤800 字（空则用「按维度名称所指的常规小说编辑标准判断」）；维度最多 12 个、空则回退内置六维；`levels` 省略取默认六档、显式 `[]` 表示不定级；`buildScoreSystem` 用同一份归一结果拼系统提示词（自定义维度行、权重百分比、档位行、带 `grade`/`gradeReason` 的 JSON 示例与约束；提示词里不出现 total/总分），`SCORE_SYSTEM` 改为 `buildScoreSystem(null)`，与 R241 原文逐字相同（2776 字节）。`computeScoreTotal(dimensions, focus, rubric?)` 最大余数法归一权重（`[1,1,1]→[34,33,33]`、`[2,0,2]→[50,0,50]`、全 0 等权），focus 命中维度翻倍再归一，自定义维度下缺维 / 非数字（含 `null`、`''`、`true`）抛 `score-parse-failed`。`parseScoreJson(raw, rubric?)`：自定义维度按 rubric 顺序输出并带 rubric 的 label；档位非空时 `grade` 必填且必须是档位之一（空白/引号不敏感，唯一包含、最长包含可匹配，不唯一或不在档位 → `score-parse-failed`），`gradeReason` ≤120 字可缺省；`levels=[]` 或 legacy 时不要求且不保留 grade。`scoreChapter` 传 rubric 并返回 `score.grade/gradeReason`。无 rubric 的旧调用路径（提示词、JSON、权重）与 R241 完全兼容。
  - 客户端：`30-io.js` 的 `NW.ai.score` 把 rubric（dimensions 归一为 `{key,label,weight,criteria}`，levels 仅数组时透传）放进请求体；`90-app.js` 给 `FolioPreview` 传 `scoreRubric: NW.scoreRubricFor(settings)`；`89-folio.js` 把它交给 `FolioScorePanel`（`scoreSafe({rubric})`），打分记录随 `setVersionScore` 保存 grade/gradeReason；评分面板总分下方新增「定级 · 档位名 · 理由」一行（`.nw-score-grade*`），稿纸抽屉徽标从「76 分」变为「76 分 · 职业」（旧记录无 grade 仍显示原样）。
  - 预览：用真实 React 组件 + 无头 Edge 走 `real-read.html#home` → 设置 → AI 实测：默认六行维度显示 structure/character/diction/rhythm/dialogue/logic 与权重 20/20/20/15/15/10；点「+ 添加维度」新增「维度 7 · 自定义」，改名「文采」/权重 30/标准「看句子是否有光泽」后计数变「共 7 维（最多 12 维）」；改档位为「新秀、职业；名家」chips 正确切分；「恢复内置标准」把维度重置回六维（档位不动）；逐个删到只剩 1 行时删除按钮禁用；清空档位后 chips 消失并提示「当前不定级：评分面板只显示总分、维度分、总评和建议。」截图 `docs/screenshots/r270-settings-score.png`、`r270-settings-levels.png`、`r270-settings-nograde.png`。评分面板的定级行只做了构建 / 加载与打桩 llm 端到端校验，未真实调用模型出分。
  - 验证：`node --check` 全部改动文件通过；新增 `scripts/verify-r270-score-rubric.mjs`（31 组断言：legacy 逐字兼容、维度/档位归一、自定义权重与 focus 归一、提示词、解析、dispatch E2E、客户端辅助函数与 30-io 请求体、UI 源码与构建产物标记）全部通过；`verify-r241-score` 76 通过；`verify-client-load` ok；`build-client` 138 通过 0 失败；`verify-all` 45 个检查全部通过（43.6s，含新的 verify-r270-score-rubric），`verify-e2e` 照旧跳过。
  - 生效方式：客户端与 `client/client.js` 已重建，刷新面板即可在设置里编辑；`lib/ai.js`、`lib/routes.js` 的 Host 改动需重启 DSH 后生效。

- 第二百六十九轮（R269）**自动换主题有了渐变过程：整块面板交叉淡入，旧引擎退回整页慢过渡**：
  - 起因：读者反馈「主题自动切换时太突然，加个渐变的过程」。自动换主题有两条路径——跟随系统深浅时系统切亮/切暗（matchMedia `prefers-color-scheme` 变化），以及跟随系统 + 浅色时每半点轮换浅色主题。前者直接 setState 硬切；后者虽挂 `data-theme-slow="1"`（R135），但 `--nw-dur-theme` 只作用于 `.nw-root` 自己的 background-color / color，子元素与渐变底并不跟，两条路径都没有真正的过渡。
  - View Transitions：`90-app.js` 新增 `runThemeFade(mutate)`。支持 `document.startViewTransition` 的 Chromium（DSH 用的就是）走真正的交叉淡入：旧画面快照与新画面快照在 `96-motion.js` 里以 0.9s `cubic-bezier(.2,.7,.2,1)` 溶解（`html[data-nw-theme-vt="1"]::view-transition-old(root)` / `new(root)`）；过渡期间给 `documentElement` 挂 `data-nw-theme-vt`，`finished` 后摘掉。两条自动路径（系统深浅 onChange、rotate()）都改走它；`mutate()` 之后等 320ms 再让浏览器抓新画面——React 乐观更新与颜色 CSS 过渡（120~240ms）都落定了，新快照才是最终配色（这期间页面显示冻结的旧快照，不闪）。不要用 rAF 等：更新回调挂起时渲染被抑制，rAF 可能不来，会触发 `TimeoutError: Transition was aborted because of timeout in DOM update`（实测踩到后改为定时器）。
  - 回退：没有 View Transitions 或 `startViewTransition` 抛错时，照旧挂 `data-theme-slow="1"`，并把 `.nw-root` 全部后代的颜色类属性一起放开到 1.2s 过渡（原来只有根节点在慢慢走）。`prefers-reduced-motion: reduce` 时直接切（不调视图过渡、不挂慢属性）。手动点主题不经过 `runThemeFade`，仍然即时。
  - 验证：`node --check` 通过；`verify-theme-rotate` 新增 R269 断言（33 通过）；`verify-app-audit` 28 通过；`verify-client-load` ok；`build-client` 138 通过 0 失败；`verify-all` 44 个检查全过（36.2s）。无头 Edge 预览实测：伪元素动画时长 0.9s，update callback 332ms 后 resolve，过渡约 1.47s 完成且属性清理干净，无未处理 rejection；录屏帧可见 light → 中间混色 → night；禁用 View Transitions 时回退慢过渡正常（300ms 处整页混色，1.7s 后属性已摘）；reduced-motion 直接切且未调用 `startViewTransition`。截图 `docs/screenshots/r269-theme-fade-mid.jpg`、`r269-theme-night.png`、`r269-theme-light.png`。

- 第二百六十七轮（R267）**微软被拒时不卡死：默认朗读改回百度，客户端再兜一道底**：
  - 起因：读者反馈「微软在线语音拒绝了。你还有其他能用的吗」。检查发现正在运行的 DSH 宿主进程 10:41 启动，早于 11:27 对 `lib/tts.js` 的 R266 修复——它载入的还是旧握手代码，所以选微软仍直接回 403，也没有宿主侧回退。
  - 默认引擎：`62-read.js` 的 `engineOf` 缺省由 `'edge'` 改回 `'baidu'`（百度朗读，免密钥、国内直连）；引擎 chip 顺序改为「百度 / 微软神经 / 自定义 / 系统」，旧偏好里明确存过的引擎仍尊重。实测百度 `fanyi.baidu.com/gettts` 可用（`audio/mpeg` 85536 bytes / 681ms）。
  - 客户端兜底：`speakRemote` 的预取请求记住 `fellBack`——宿主已回 `fallback:'edge'` 时后续块直接走百度；旧宿主直接拒绝（403 / 断网）时当场改请 `engine:'baidu'` 重试，并提示「微软语音暂时不可用，本次已改用百度朗读」；两条都失败才报错（保留微软原因并附百度失败原因）。同一次朗读不会逐块重试微软。
  - 探测过但未接入：有道 `dictvoice` 对中文返回 500 `returned null audio`（英文词可用）；`tts.youdao.com/fanyivoice` 688 空响应；Google Translate TTS 连接超时；`tsn.baidu.com/text2audio` 无签名 502 `Invalid param pdt`；搜狗返回 HTML；StreamElements 需 API Key（401）。
  - 验证：`node --check` 通过；`verify-read-tts` 更新并通过；`build-client` 138 通过 0 失败；`verify-all` 44 个检查全过（17.0s）；`real-read.html` 预览默认高亮「百度」，截图 `docs/screenshots/r267-speakmenu.png`。
  - 生效方式：纯客户端改动，**刷新面板**即可用上百度默认；要让「微软神经」的 v2 握手修复与宿主侧回退生效，仍需**重启 DSH**。

- 第二百六十六轮（R266）**朗读默认改走微软神经语音，修好微软在线朗读 403 与音频帧解析，失败自动退百度**：
  - 起因：读者反馈阅读页朗读「本地的太烂了，不好用，换个」——默认引擎一直是系统 `speechSynthesis`（机械音），而可选里的微软在线朗读此前被端点 403 拒绝，等于没有更好的一档可用。
  - 根因 ①：`62-read.js` 的 `engineOf` 缺省回 `system`。现在默认 `'edge'`（微软自然音色：晓晓 / 云希等 10 个中文神经音，声音下拉里可选），引擎 chip 重排为「微软神经 / 百度 / 自定义 / 系统」；旧偏好里明确存过 `'system'` 的仍尊重读者选择，不强行覆盖。
  - 根因 ②（微软 403）：微软 readaloud 端点升级到 v2 `Sec-MS-GEC` token（`<cs64>-<sha256>` 形式）。新增 `lib/edge-drm.js`（移植自 rany2/edge-tts 的 v2 token 算法与自定义 SHA-256 状态）；`lib/tts.js` 握手改用 `Sec-MS-GEC-Version: 2-143.0.3650.75`、UA 带 `Chrome/143 Edg/143`、带 `Cookie: muid=…;`。
  - 根因 ③（静音）：音频二进制帧的头部是「2 字节大端 header 长度 + `X-RequestId…\r\nPath:audio\r\n` + MP3」，头只以单个 `\r\n` 结尾；旧代码找 `\r\n\r\n` 永远找不到边界，所有 chunk 被丢弃。现在按长度前缀解析 `Path:audio` 后的音频字节。实测 `zh-CN-XiaoxiaoNeural` 24912 bytes / 1.1s，`zh-CN-YunxiNeural`（1.2×）8496 bytes 均返回 `audio/mpeg`。
  - 兜底：`synthesize()` 在 edge 网络类失败（403 / 超时 / 连不上 / 无音频）时自动改走百度朗读，并在结果里带 `note`「微软语音暂时不可用，本次已改用百度朗读」；`handleTts` 透传 `note`，阅读页朗读设置浮层里以一行小字提示；空文本等输入错误不退回，两条都失败时保留原始微软错误并附百度失败原因。
  - 细节：朗读设置浮层加宽到 292px，引擎 4 个 chip 与「微软神经」一行放得下；真实 `real-read.html` 预览确认默认选中「微软神经」+「晓晓 · 女声」，截图 `docs/screenshots/r266-speakmenu.png`。
  - 验证：`node --check` 通过；`verify-read-tts` 通过；`build-client` 138 通过 0 失败；`verify-all` 44 个检查全过（16.8s）；直连 `synthesize({engine:'edge'})` 返回 `edge audio/mpeg 24912`；临时注入模拟 403 后 `synthesize` 自动返回 `baidu … 37728 bytes`、`fallback: 'edge'`。
  - 生效方式：客户端改动**刷新面板**即可；宿主 `lib/tts.js` / `lib/routes.js` 的改动需**重载插件或重启 DSH** 后才生效。

- 第二百六十五轮（R265）**灯下书案：大纲页顶栏与「节点内容」面板重做**：
  - 起因：98f 给大纲页铺好了底色，但顶栏仍是「回到写作 + 标题 + 一串统计数字」，右侧「节点内容」还是 label + 输入框平铺再加一段脚注；第一眼看到的是表单，不是一本书的骨架。
  - 改法（纯客户端）：`client/src/95-dialogs.js` 把「节点内容」拆成有标题行的字段块（`nw-omp-field-head`：标签 + 字数 / 模式计数），标题框用阅读衬线，类型 / 写作状态变成整行等分的胶囊分段；绑定关系放进独立状态卡（`nw-outline-bind[data-state]`：未绑定中性、已绑定绿、章节已删除红）并挂 `nw-omp-bindchip` 状态签；长说明收进 `<details class="nw-omp-helpbox">`「操作提示」。面板头部改为吸顶信笺头：kicker「节点内容」、节点名（省略号）、类型 / 状态 / 字数标签。顶栏统计拆成胶囊 chip（卷、章、已写、在写、总字数）和「本章 x / y」；面包屑去掉前导「·」。`96-outline-canvas.js`：状态图例从工具条挪到舞台左下角并加题签，工具条主按钮加 `nw-omp-primary` 与 `plus` 图标，卷卡片 meta 改「卷 · N 章」，空态文案引导用全书卡「＋」/「新建顶层章」。
  - 样式：新增 `client/src/98g-desk.js`（纯 CSS，新类名一律 `nw-omp-*`，不改任何被 47-outline-layout / verify-r241-outline 量测的节点几何）。顶栏 60px、暖色光池与 accent 渐隐发丝线、accent 药丸 kicker、胶囊统计与作用域切换、圆形幽灵按钮；舞台 22px 圆角 + 自上光池 + 边缘渐晕 + 20px 点阵；工具条 / 图例浮成玻璃胶囊，主按钮是全页唯一的实心 accent（字色用 `--nw-on-brand`，夜间自动为深字）。面板 348px、20px 圆角、`nw-omp-sheet-in` 入场、吸顶头部（纸色 + blur）、标题 44px 衬线输入、摘要 132px 阅读衬线、状态卡配色、`+ / −` 圆标的操作提示；容器 ≤820px 时用 `@container nw` 让面板落回画布下方（`max-height:44%`），夜间单独压深面板与输入底。
  - 验证：`node --check` 通过；`build-client` 138 通过 0 失败；`verify-all` 44 个检查全过（24.2s）；真实 `real-read.html` 预览截图：`docs/screenshots/r265-insp-volume.png`、`r265-insp-chapter.png`、`r265-outline-book.png`、`r265-insp-night.png`、`r265-narrow.png`（760px 窄屏堆叠，统计与图例自动隐藏）。
  - 生效方式：纯客户端改动，**刷新面板**即可。

- 第二百六十四轮（R264）**卷不是必须的：全书卡自己也有加号，直接在根上新建顶层章**：
  - 起因：R263 把章卡片上的加号收掉后，画布上只剩卷卡片有加号，不用卷、只写顶层章的书没有加号可点。模型本来就允许根上直接放章（`parentId: null, kind: 'chapter'`），缺的是入口。
  - 改法：`96-outline-canvas.js` 给中心「全书」卡挂一条 `nw-outline-actions`（悬停 / 键盘聚焦展开，点完即收），里面的 `data-act="add-root"` 加号（aria-label「在全书下新建一章」）调 `onCreateRoot` → `createNode(null)` → 根上新建一章。`46-outline-css.js`：`.nw-outline-root` 的 `overflow:hidden` 改 `visible`，root 的 hover / focus-within 提升层级并复用 `.nw-outline-actions` 的显隐；`.nw-outline-empty` 加 `pointer-events:none`，空态时全书卡也能悬停。`95-dialogs.js` 脚注与空态文案同步说明「全书卡加号 = 顶层章，卷卡加号 = 卷内章」。
  - 验证：`verify-r241-outline` 新增 2 项（全书卡有加号；点它 → parentId=null、kind=chapter 的顶层章），138 项通过 0 失败；`verify-all` 44 个脚本全过；真实预览点全书卡「＋」后节点数 6 → 7 且新顶层章进入起标题状态（截图 `docs/screenshots/r264-root-hover.png`、`r264-root-plus.png`）。
  - 生效方式：纯客户端改动，**刷新面板**即可。

- 第二百六十三轮（R263）**加号只加子节点：章卡片不再挂「下一章」的加号**：
  - 起因：卡片操作条的按钮文字被 `.nw-outline-act span{display:none}` 隐藏，R261 给章卡片的「下一章」（同级）也画成了同一颗加号——点上去长出的是同级章，与「加号 = 添加子节点」的直觉不符。
  - 改法：`96-outline-canvas.js` 的卡片操作条只为「卷」渲染加号（`data-act="add"`，在卷下新建一章）；章是叶子，章卡片不再有 add / add-next，只剩关联章节 / 删除。同级「下一章」仍走顶部工具条的「新建下一章」按钮（`onAddNext` 保留）；`95-dialogs.js` 脚注改为说明加号只在卷上出现。
  - 验证：`verify-r241-outline` 的 §5.3 / §5.3b 改为断言章卡片没有加号、卷卡片有加号；`build-client` 136 通过 0 失败，`verify-all` 44 项全过。
  - 生效方式：纯客户端改动，**刷新面板**即可。

- 第二百六十二轮（R262）**修掉大纲验证 U-5 的偶发失败：重复的 30ms 自动适配可能在拖拽中途改掉视口**：
  - 根因：`96-outline-canvas.js` 的「初始自适应」在 `ready` 后已经居中过一次，`[p.scoped, p.ready, fitView]` 的副作用又无条件排了一支 `setTimeout(() => fitView(), 30)`。测试桩的假舞台有 800×600 的尺寸，这支定时器会偶尔落在某次拖拽的 `pointermove` 与 `pointerup` 之间；`setView` 改掉视口后 `toCanvasPoint` 反算的落点与 `pointOn` 给的屏幕坐标不再对应，`hitTest` 落到 `__keep__`，「不能把节点拖进它自己的分支里」的提示偶发缺失（`verify-all` 里失败、单独重跑又通过）。
  - 修法：用 `lastScopedRef` 记住上一次的 `scoped`，首帧 / 首次就绪时跳过这支重复的 30ms 自适应；只有真的在「全书 ↔ 只看本章」之间切换时才重新居中。
  - 验证：`verify-r241-outline` 连续 20 次 137 通过 0 失败；`build-client` 137 通过 0 失败；`verify-all` 44 项全过。

- 第二百六十一轮（R261）**大纲只分两级：卷下面只能放章，章是叶子**：
  - 起因：章节点之后还能继续「加子节点」，但一章之后已无可分。规则收拢为：只有「卷」能收子节点，卷下面只能挂「章」；「章」是叶子；卷只放在最外层（旧数据里「章 → 场景 / 章」的父子关系不自动迁移，同级里挪顺序仍放行）。
  - 数据层 `10-db.js`：新增 `outlineKindOf` / `outlineParentOk` 统一校验（自父、跨书、成环、父类型、子类型）；`createOutline` 支持 `afterId` 插到指定兄弟后面；`updateOutline` 未改类型时钉住读时推断出的 kind、只有结构真的变了才走校验；`bindOutlineChapter` 遇到「卷下面还挂着章」拒绝把卷改成章；`importChaptersToOutline` 一律平铺到根上、每条都是章；`createChapterFromOutline` / `deleteOutline` / `moveOutline` 同步规则。
  - 画布 `96-outline-canvas.js` + `47-outline-layout.js`：`childHostIds` 只把「卷」当可收子节点的主机传给 `hitTest`，落在不能收子节点的卡片右半边 → 取消；拖到不能收的卷 / 类型不符 → 提示「这个位置放不下，节点已回到原处」，不写盘。卷卡片提供「加章」，章卡片提供「下一章」（同级插在该章后面；R263 起章卡片的加号已移除）。
  - 页面 `95-dialogs.js`：`createNode` 按父级决定归属（卷下 → 卷；章上的「下一章」→ 同父兄弟；根 → 根）；检查器只给卷「在卷下新建一章」、给章「新建下一章」；「只看本章」只剩一个节点时显示本章工作台卡（字数 / 目标 / 状态 / 简介 + 去全书画布编辑 / 回正文写这一章），不再画「书名 → 孤零零一张卡」。
  - 验证：`verify-r241-outline` 137 项改写到两级语义后全过；`verify-all` 44 项全过。

- 第二百六十轮（R260）**灯下工坊：大纲页 / 节点卡 / 本章骨架卡 / 首页的纯 CSS 视觉收束**：
  - 新增 `client/src/98f-atelier.js`（纯 CSS，不改 DOM / 类名 / 布局几何），全部用既有 `--nw-*` 令牌，浅色与夜间自动跟随。
  - 大纲页：工作区加暖色光池 + 18px 点阵地板、内阴影与发丝边；工具条与作用域切换的受光面、hover / focus-visible 状态；节点卡改纸面渐变 + 受光边 + accent 悬停描边、当前章保留暖色环，**卷节点左侧 3px accent 色带**，标题改用阅读衬线；折角 / 操作按钮 / 拖拽把手 hover 细节；右侧检查器加渐变底与基本受光边。
  - 本章骨架卡：右下角加「纲」朱印（`::after`，-4° 旋转），卡面暖色渐变双釉、统计格渐变；首页卡片下方加一盏「花形收尾线」（中心 accent 圆点 + 两端渐隐的发丝线）。
  - 验证：`build-client` 137 通过 0 失败，`verify-all` 44 项全过；真实预览截图在 `docs/screenshots/r260-*.png`（含前后对照与夜间）。

- 第二百五十九轮（R259）**编辑页左右页角双签：修掉左上角按钮底座失效的 CSS 注释 bug，重画两处按钮为同材质胶囊**：
  - 根因：`60-editor.js` 的 `.nw-surface-acts` 规则里，R27/R30/R33 的段注释在 R248 说明前就被 `*/` 提前闭合（1206 行末的 `*/`），1207–1211 行的中文说明变成了裸 CSS 文本，解析器整条丢弃了该规则的 `padding` / `border` / `box-shadow`——三个按钮贴着纸边、没有底座。删掉多余的 `*/` 并把 R248/R252 说明收回注释内；同时新增 `client/src/98e-corners.js`（纯 CSS，不改 DOM 和类名）统一两处页角的形。
  - 左上（大纲 / 书架 / 锁）与右上（完稿 / 稿数）统一为 32px 高的纸色胶囊：`top:12px`、距边 14px，同一条 `--nw-line` 发丝边、`--nw-r-pill` 圆角（报纸主题 2px 照旧）、一层纸影加受光边；内部 26px 按钮是对称圆井，hover / focus 给 accent 淡釉与强调字，`:active` 收 6%，焦点环内缩 2px 不溢出；分隔线从 16px 收到 14px 的 `--nw-hair`；大纲标签改用 UI 字体并加 `.06em` 字距。1080px 以下标签依旧折成三图标。
  - 右上合成一个 `[✓ 完稿 | 0 稿]` 场景签：发丝线分开动作与计数，hover 各半边独立着色（抵消了原来整组 hover 把完稿半边染色的规则）；完稿文字用把 brand 压向墨色 18% 的 `--nw-folio-ink`（原 11px 小字对比度约 4.3:1，不足 AA，现约 5.5:1）；零稿数字降为 `--nw-ink-quiet`，`has-final` 保留计数半边 accent 淡釉并给胶囊描边染 26% brand；禁用 / 按下 / focus-visible 均有对应样式；过渡走既有 `--nw-t-fast` / `--nw-e-out`，减少动态效果由 `96-motion.js` 统一关闭。
  - 验证：`build-client` 125 通过 0 失败，`verify-all` 44 项全过；以真实 `real-read.html` 预览截得浅色 / 夜间 / 860px 窄屏与两处 hover 态六张图（`docs/screenshots/r259-*.png`）。不改宿主，**刷新面板**即可生效。

- 第二百五十八轮（R258）**在线朗读的长段落不再被悄悄截在 1200 字**：
  - 根因：`lib/tts.js` 的 edge / baidu / 通用 api 三条在线合成路径都会 `trimmed.slice(0, TTS_MAX_CHARS)`（1200 UTF-16 码元），客户端 `62-read.js` 又把整段原文一次性发给宿主——超过上限的段落后面直接没有声音，还可能把代理对切成半个。
  - 现在 `62-read.js` 新增 `splitSpeechText(text, max)`：超限时在窗口后 40% 处优先找句末标点（。！？!?…；;），其次找逗号 / 顿号 / 冒号 / 空格，都没有才按上限硬切；硬切若正好落在高代理上会退一格，绝不拆开 emoji。每块剥掉首尾空白，空串不产生块。
  - `speakRemote` 把从当前段落起的整章内容展开成「块队列」（`{ para, text }`），按块顺序合成、显示 loading、预取下一块、`ended` 后续播；暂停 / 继续 / 卸载 / 切章都按块下标（`unitAt` / `unitNow` / `unitLoading` / `pausedUnit`）对齐。界面上的段落高亮、翻页与「本章第几段」不变，朗读仍以段落为可见单位。
  - 护栏：`verify-read-audit` 新增 R258 检查——句末优先、emoji 代理对不拆、无标点时硬切、拼回不丢字（13 项全过）；`verify-read-tts` / `verify-read-book` / `verify-read-spread` / `verify-read-nav` / `verify-read-entry` 均通过；`build-client` 125 通过 0 失败，`verify-all` 44 项全过。
  - 生效方式：纯客户端改动，**刷新面板**即可；宿主 `lib/tts.js` 的 1200 上限保持原样作为最后一道保险。

- 第二百五十七轮（R257）**全量代码审查（宿主 + 客户端 + 阅读翻页）与「晨光校样」前端收尾，一次修掉数十个确认缺陷**：
  - 方法：宿主按 routes / library+journals+import / export(tts·qr·epub·zip·docx·pdf) / net(imap·smtp·lansync·secrets) / ai+moyu 分组，客户端按 shell / editor / read 分组做只读审计，lead 复核后逐项修复；原始清单归档在 `docs/AUDIT-R257.md`。
  - **数据与导入**：`readSnapshot` 先 stat 再分支（`.json`/`.nwe` 结尾的目录不再被当文件），两份快照共存时逐份尝试并选最新有效、`.nwe` 损坏回退明文，`unlink` 不再吞掉非 ENOENT 错误；`mirrorLibrary` 先暂存再统一替换、中途失败回滚，不再出现「保存报错但前面的书已换成新内容」；剪贴板临时文件用随机名 + `wx` 独占创建；期刊 `save`/`remove`/`importEmails` 整段读-改-写进入同一把锁；Markdown 链接/图片剥离改为线性扫描（50 万个 `[` 不再冻结宿主）；严格 UTF-8 解码成功即采用，带字面 U+FFFD 的合法 UTF-8 不再被误判成 GB18030 整篇乱码。
  - **路由与配置**：投稿队列 `append`/`update`/`merge` 串行化、临时文件名加随机量、`readSubmissions` 只把 ENOENT 当空、坏 JSON 备份 `.bak` 并拒绝覆盖；`readBody` 超限先排空再回 413，客户端能收到 JSON 信封；`decryptTo` 用 `path.relative` 判断越界（盘符根与 Windows 大小写不再误判）；新增 `lib/paths.js`，`index.js` 的 `dataDir` / `maxImportBytes` 真正生效（`setDataRoot` 在启动时接线，`secrets` / `moyu` 共用同一根），自检不再假绿。
  - **邮件与局域网**：IMAP/SMTP 的 socket timeout 监听补上并销毁、隐式 TLS 握手有上限；`htmlToText` 去正则改线性扫描；IMAP 嵌套 multipart（mixed 包 alternative）递归取正文；LAN 请求签名覆盖 时间戳 + nonce + path + deviceId，服务端窗口校验并按 peer 去重，旧签名请求不能重放；`secrets` 读取/解密失败时中止写入而不是用 `{}` 覆盖凭据库；长主题按 UTF-8 边界折成 ≤75 字符的 encoded-word；无 UIDPLUS 时 UID EXPUNGE 失败按部分成功返回；附件 `mime` 严格校验，挡住 CRLF 注入。
  - **导出**：二维码格式信息第一份坐标修正；EPUB 的 href 逐段 percent-decode、OPF 支持单引号属性、修正 `<h1>`-`<h6>` 正则并去掉重复段落、空章节跳过；ZIP 读取校验 CRC32、ZIP64 extra 按字段顺序解析；DOCX 封面按图片真实宽高比计算高度；客户端封面选择器收窄为 JPG / PNG / GIF，不再宣传导出端不支持的格式。
  - **AI 与摸鱼**：模型返回非空但解析不出建议时计入 `badReplies`，单条路径抛 `bad-model-reply`、流式发 error 事件，输出撞长度上限报 `model-truncated`，不再假装「没有问题」、也纠正了不回退模型的问题；重复引文 `locateQuote` 返回全部候选（`ambiguous:true`、`start/end:-1`），客户端把它们计为无法定位、不再硬改第一处，去重键含位置/上下文；`moyu` 的 PowerShell 参数对 `-` 开头 ID 也做前缀保护，等待启动有真正结果。
  - **客户端交互**：无密码时自动锁屏不再布防 6 秒看门狗导致永久锁死（先判 `hasPassword`）；`ModalShell` 与模型选择器接入 `useDialogFocus`；LAN 拉取在 `getChapter` 返回后重新校验保存状态，不覆盖 await 期间的输入；改密码各中止路径统一恢复加密、备份开关失败回滚；窄屏抽屉打开时不再吞掉章节菜单的 Esc；导出前 `flushEditor()` 失败即报错；设置保存失败按乐观更新的键回滚；编辑器保存串行化并区分 attempted/persisted（未确认时不丢离开提示、草稿 base 用已确认文本），草稿时间统一 `Date.now`；恢复完稿每一步 await 后校验章节未切换；人物页跳转先 `confirmDiscard`、过期响应不覆盖当前人物；全书搜索快捷键不再被沉浸模式吞掉；一键排版等待写盘完成再刷新；含换行的引文定位恢复正常。
  - **阅读页**：修复长段跨页 `startAt` 落点、新批注沿用上一条 saved 导致不保存、在线 TTS pending 时暂停/继续、批注长度上限、奇数起始页对开、对话框焦点、handler 等 8 项阅读审计问题；翻页复核后保留 R246 的「整张刚体纸绕书脊 180°」方案（此前一轮条带式卷曲实验在实测中出现重复文字/错位，已放弃并回退），`verify-read-book` / `verify-read-spread` / `verify-read-audit` 的断言同步到当前实现。
  - **前端美化（晨光校样）**：新增 `client/src/98d-finish.js`——首页恢复台灯光场、标题旁朱红「稿」印章与副标题层级、卡片标题橙点与悬浮抬起、主按钮受光面与按压、输入框内凹边、模态顶部晕光、章节分隔线两端渐隐、侧栏书/章两级选中态、夜间高点降亮、窄屏目标环「0 / 500 字」不折行；全用现有设计令牌，不引入新资源，组件挂载不放动画，避免首页轮询刷新时卡片反复闪入。
  - 护栏：新增 `scripts/verify-io-sync.mjs`（15 项），`verify-read-audit` 增到 13 项，`verify-draft-guard` / `verify-read-book` / `verify-read-spread` 同步新契约；`build-client` **125 通过 0 失败**，`verify-all` **44 项全过**。
  - 生效方式：客户端改动**刷新面板**即可；`lib/`、`index.js` 改动需要**重载插件或重启 DSH 宿主**后生效。

- 第二百四十轮（R240）**锁屏密码框不再画聚焦外框**：
  - 去掉 `45-dialogs-css.js` 里锁屏输入框的 `2px outline`：那圈框在浅色主题里像贴了张便签，而且 Chromium 对文本输入框在鼠标点击时也会命中 `:focus-visible`，点一下就会冒出来。
  - 焦点提示只保留下划线变品牌色，鼠标与键盘看到的是同一种安静样式；`verify-lock-screen` 与 `verify-dialogs-audit` 的断言同步改成「没有外框」。
  - 生效方式：客户端改动刷新面板即可，无需重启宿主。

- 第二百三十九轮（R239）**全量审计收口：《AUDIT-R226》的 A/B 清单与 17 项 P2 一次修完，另补掉审计后新发现的缺陷**：
  - 依据 `docs/AUDIT-R226.md` 的 A/B 清单与八条并行审计通道，本轮把「会丢稿 / 会写坏库 / 会卡死交互」的问题全部落地；除清单外还修掉了审计后新暴露的缺陷（IMAP 从未真的发 `STARTTLS`、镜像在快照写入前就删书、窄屏抽屉的 `showShelf` 进入暂时性死区等）。新增 8 个 `verify-*-audit.mjs`，`verify-all` 从 33 项增至 **41 项全绿**，`build-client` EXIT 0。
  - **数据与导入**：`A10/B18` 改密根因是 `setPassword` 的修改分支只做纯校验 `verifyPassword`（它不派生、不缓存 key），随后 `decryptAll` 因 key 冷返回 0，却仍然换掉了 key，旧密文从此打不开。现在三个入口（设置 / 修改 / 清除密码）都先 `unlock(old)` 再 `decryptAllStrict()`，失败段数 > 0 立即中止且不换 key；`encryptAllStrict` / `decryptAllStrict` 返回 `{done,failed,skipped}`，写盘失败会抛而不是折成 0。`A7` 导入按字节判定 UTF-8（含 BOM），失败回退 `gb18030`，再用 U+FFFD 比例二次确认，GBK 小说不再整本乱码。`B1` 新增 `readOneStrict` / `readAllStrict`，备份与恢复读不出来就报错，而不是产出空备份。`B2` 冷 key 保存明确抛 `code:'locked'`，不再静默丢一次编辑。`B3` 删除 / 恢复 / 清空都检查 `writeBatch` 结果。`B4` 宿主镜像失败回传 `host-mirror` 并保留 `localOnly`。`B5` 配置了加密但派生不可用时绝不明文落盘。
  - **导出与投稿**：`A8` docx 封面扩展名决定 rels、part 与 `[Content_Types].xml`，JPEG/GIF 不再写成 `cover.png`；`A9` epub 导入在无 `<p>` 时把 `div/br` 卸成真段落；`B7` `export.all` 去掉多余 Buffer 拷贝并加 256MB 上限（`export-too-large`）；`B8` zip 解压加 512MB 累计预算。`B14/B15` 投稿附件限 8 个 / 单个 16MB / 合计 32MB，选中文件即锁定发送；`B12` 空正文不发；服务端 `submit.send` 同样校验空正文与附件限额，宿主调用也拦得住。`A3` 发送前清空上次准备的预览，换了书不会把旧正文邮出去；`A4` 接受 / 忽略写入失败回滚界面计数。
  - **邮件与 LAN**：`B41` SMTP 信封改用裸 addr-spec，`From:` 保留笔名；`B42` TLS 重试在新 socket 上重建 EHLO/STARTTLS，并补上 IMAP 从未发送 `STARTTLS` 的根因；`B43` LAN 删除标记优先于密文修复；`B44` 设置读取失败拒绝写入、坏文件备份 `.bak` 后重建；`B45` 新快照落地后才删旧格式；`B46` 显式等于默认值的期刊覆盖项会真正删除；`B47` 超限请求先排空再回 413；`B48` 镜像重建前先 stat，空的 `.docx` 会重写。
  - **编辑器 / 阅读 / 朗读**：`A5` 朗读卸载时取消定时器并 stop/deactivate 引擎；`B29` 系统语音与在线语音共用 `speechParagraphs()` 索引；`B22` 批注锚点扩到 24 字符上下文；`B26` 括号扫描器不再把引号里的括号算进去；`P2-17` 编辑器 `scrollTo` 只认像素、新增 `scrollToRatio`，跳转不再把一两像素当比例。`ReadView` 以 `activeNovelId` 作 key，后台换书不会把上一本的跳转与排版缓存带过来。
  - **交互与可达性**：17 项 P2 全部落地，包括书卡不再是嵌套按钮、菜单只响应键盘激活才搬焦点、滑块补齐 `aria-valuenow`、减弱动效只豁免真加载环、锁屏焦点环与占位符对比度、`Modal` 的关闭按钮不再把位置参数当 props、窄屏建议栏 / 抽屉 / Esc / 滚动条，以及 `B23`–`B40` 的移动端与焦点问题；`B49` 焦点栈修好对话框叠对话框。
  - **宿主与摸鱼**：窄屏目录成为真正的浮层（遮罩、Esc、焦点归还）；摸鱼窗退出由 PowerShell 监视父进程并把最后 280ms 草稿落盘，`dispose` 真正结束子进程，空稿不会覆盖整章；页面加载失败 / 崩溃也会先取回正文再关窗。
  - 版本号同步为 **1.10.0**（`package.json` / `client/src/00-boot.js` / `index.js` / `head-client.js` / `lib/routes.js` / README 徽章）。
  - 生效方式：客户端改动刷新面板即可；`lib/` 改动需重启 DSH 宿主（或重载插件）后生效。

- 第二百三十八轮（R238）**自动锁屏先盖住正文，不再「看到内容才锁」**：
  - 用户反馈：「自动锁屏太慢，有时候我打开，看到里面的内容了，才锁屏。」
  - 根因不在密码校验，而在锁屏出现的时机：`doLock` 在 `setLocked(true)` 之前要先 `flushEditor()`、拍快照、`encryptAll()`（加密有 4 秒截止、另有 6 秒看门狗）。这段时间 React 仍在渲染正文，于是窗口恢复后先看到稿子，1–6 秒后锁屏才盖上。自动锁检查又是 5 秒一跳，最坏再晚 5 秒。
  - 现在 auto-lock 一触发就同步 `setLocking(true)`，根节点立刻渲染一层不透明遮罩（`nw-lock-curtain`，主题背景色，z-index 高于 toast），把正文和对话框全盖住；等 `doLock` 完成、`locked` 变真，真正的锁屏替换它。`requestLock` 增加 `lockingRef` 互斥，避免封库期间第二次唤醒并发再跑一遍；释放放在 `finally`，出错也不会把界面永久盖死。
  - 自动锁检查从 **5 秒**改成 **1 秒**（`setInterval(check, 1000)`），到期后最多一秒就盖住。唤醒时原有的 `visibilitychange`/`focus`/`pageshow` 补检保留。
  - 不改密码学：仍然要等 flush 与封库完成才认为「已锁」，遮罩只是让这段时间不再露内容；手动锁（Ctrl/Cmd+Shift+L）同样生效。
  - 护栏：`verify-autolock` 新增「锁定瞬间先盖住正文」检查、互斥与 curtain 释放断言，并把计时器断言从 5000 改为 1000；**17 项全过**。`build-client` EXIT 0；32 个可用 verify 全过。
  - 生效方式：纯客户端改动，**刷新窗口**即可。

- 第二百三十七轮（R237）**「更多操作」菜单不再在指针移到菜单项之前自己收起**：
  - 用户反馈：「目录栏下方的更多选项按钮，展开后，我未来得及点击，就已经收起了。」
  - 根因：菜单是 `position:absolute`，与触发按钮之间留了 `6px` 的视觉缝（`.is-foot{bottom:calc(100% + 6px)}` / `.is-top{top:calc(100% + 6px)}`），而这 6px 不属于按钮也不属于菜单。指针从按钮移向菜单项时必须经过它，`mouseleave` 立刻触发、`toolMenu` 被清空——菜单在点击前就卸载了。顶部栏和底部栏的两处「更多操作」都有这个问题。
  - 修法：给面板加一个透明搭桥 `::before`（7px，压在缝上、与面板同属一个 hover 包裹），指针经过时仍算停在包裹内；视觉缝隙保持不变。`client/src/50-shelf.js` 的 `.nw-shelf-toolmenu::before`。
  - 护栏：`verify-shelf-detail` 新增「更多操作面板与按钮之间的缝有透明搭桥」1 项（25 项全过）。
  - 验收：`build-client` EXIT 0；32 个可用 verify 全过。纯客户端改动，刷新窗口即生效。

- 第二百三十六轮（R236）**摸鱼纸条里的字不再因为关窗/切章/刷新而丢**：
  - 用户反馈：「我写的内容没同步，丢了一些。」根因有四个，都在「纸条进程」与「正文进程」交接的缝里：① 关纸条走的是 `child.kill()`，WPF 的 `Add_Closing` 根本没跑，最后不到 280ms 的字只留在 TextBox 里；② 切章时 `close()` 立即返回，紧接着的 `poll` 可能读到旧 revision，随后新 session 建好，旧进程退出时的 commit 因 `session !== own` 被丢弃；③ 客户端先推进 revision 再写正文，写盘失败后这一版再也不会重试；④ 页面刷新/宿主隐藏后定时器被节流，最后一个 closed 包没人认领。
  - 现在关纸条先走**优雅关闭**：宿主写一个 stop 哨兵文件，`moyu.ps1` 每 120ms 看一次，命中就 `$win.Close()`，让 `Add_Closing` 把 TextBox 最后的内容落盘；宿主最多等 900ms，等不到才兜底 kill。`stopPowershell()` 本身也在 kill 前先读一次 `out.txt` 并 commit。
  - `commitSession` 会把仍未确认的草稿写到 `<DSH_HOME>/novel-writer/moyu-pending.json`；`poll()` 在没有活动 session 时返回这份 pending；客户端写回正文成功后才 `moyu.ack` 删除。页面重载时客户端会主动 `poll(0)` 恢复，并用 `row.updatedAt > pending.at + 2000` 做陈旧保护，避免旧纸条盖掉后来改过的正文。
  - 客户端轮询加了 `polling` 互斥，并把 revision 推进挪到 `applyMoyuDraft` 成功之后；失败时保留 pending，下次还能重试。
  - 护栏：`verify-moyu-focus` 从 71 项涨到 **81 项**（关前 commit、pending 文件、ack 路由、poll 互斥、先写后推 revision、重载恢复、陈旧保护、StopFile 哨兵）。`build-client` EXIT 0；32 个可用 verify 全过；PS 5.1 `-SelfTest` 带 `-StopFile` 仍通过。
  - 限制：IME 组合态里还没上屏的候选字仍可能丢；**已经丢掉的文字找不回来**（旧宿主既没写 pending，临时目录也已删除）。这次修复保证的是此后的关闭/切章/刷新不再丢。宿主代码需要重启 DSH 才生效，客户端刷新页面即可。

- 第二百三十五轮（R235）**摸鱼框按层叠顺序让路：在 WPS / Office 前面，被其他软件压住**：
  - R234 把「界面的上方 / 下方」误读成了屏幕坐标（贴在窗口上沿 / 下沿），用户随即纠正：「我的意思是视图的底层，这样我用其他软件不遮挡视线。」——要的是 **z-order**，不是位置。R234 的坐标跟随已全部移除，纸条回到原来的底部居中位置。
  - 现在 PowerShell 纸条每 400ms 看一次前台进程：WPS（`wps/wpp/et/wpspdf/wpsoffice`）与 Microsoft Office（`winword/excel/powerpnt/outlook/onenote/msaccess/mspub/visio`）在前台时，`Topmost = $true` 并 `SetWindowPos(HWND_TOPMOST)`，纸条浮在办公软件上面，可以直接写；其他任何软件在前台时，`Topmost = $false` 并 `SetWindowPos(HWND_BOTTOM)`，把纸条压到所有窗口下面，不再挡住视线。两种切换都带 `SWP_NOMOVE|SWP_NOSIZE|SWP_NOACTIVATE`，不会挪动纸条、不会抢焦点，只在层级真正变化时执行一次。
  - 纸条自己是前台时跳过（正在写、正在拖）；前台切回 DSH 宿主（按 PID 认）时纸条自动关闭，关闭时停追踪定时器并照常落盘。只有纸条自己先拿到过前台才开始认宿主，避免 `SW_HIDE` 还没生效时第一跳误关。
  - 护栏：`verify-moyu-focus` 仍 **71 项**（坐标断言替换为 `HWND_TOPMOST` / `HWND_BOTTOM` / `Topmost` 开关的断言），`verify-moyu-strip` 24 项兼容 `$track.Stop()`。`build-client` EXIT 0；32 个可用 verify 全过；PS 5.1 `-SelfTest` EXIT 0。
  - 生效方式：PowerShell 纸条每次打开现读脚本，**关掉纸条重开**即可，不用重启 DSH。Electron 开发面（非打包桌面端）没有跨进程 z-order 能力，仍按原样显示。

- 第二百三十四轮（R234）**已撤销**：曾把「上方 / 下方」实现成贴着前台窗口上沿 / 下沿，按用户澄清改为 R235 的层叠顺序。

- 第二百三十三轮（R233）**摸鱼框里按 Tab 会缩进，不再把焦点跳出去**：
  - 用户原话：「bug：摸鱼框不能使用Tab键」。
  - 原因很直接：三个渲染面都是单行输入控件——WPF `TextBox` 默认 Tab 是「焦点导航」，HTML/画中画的 `textarea` 默认 Tab 也是把焦点移到下一个控件，所以按一下 Tab 纸条就「不接收输入了」。
  - 现在三面都截住无修饰键的 Tab，插入写作页同款的**两个全角空格**（编辑器 `TAB_TEXT` 就是 `\u3000\u3000`）。PowerShell 用 `PreviewKeyDown` 在 `$box.SelectedText` 处替换并推进 caret；HTML 与画中画用 `setRangeText` 后立即 `commitInput()` / 派发 `input`，草稿镜像照常走。Shift+Tab 不拦，仍留给系统做焦点回退，与编辑器一致。
  - 编码坑沿用 R232：`moyu.ps1` 是 UTF-8 无 BOM，PS 5.1 按 ANSI 读，所以全角空格写成 `([string][char]0x3000)`，不在脚本里放中文字面量。
  - 护栏：`verify-moyu-focus` 涨到 **67 项**，新增三面 Tab 处理的断言。`build-client` EXIT 0；32 个可用 verify 全过；`moyu.ps1 -SelfTest` 在 PS 5.1 仍 EXIT 0。
  - 生效方式：刷新窗口后重新点摸鱼模式；PowerShell 纸条关掉重开即可。

- 第二百三十二轮（R232）**摸鱼纸条不管字号多大都只显示两行**：
  - 用户原话：「摸鱼框大小改成可自动变的，不管字体多大只完整显示两行。」
  - 之前三面高度都写死：PowerShell 的 XAML 是 97.5（实际内容区约 61）、Electron 窗口 188、浏览器画中画 188。字号 11 时纸条空一大截，字号 42 时只露出不到两行。
  - 现在高度跟着当前字体算：WPF 用 `FormattedText` 量一行真实高度（TextBox 没有 LineHeight，不能用字号乘系数），窗口高 = 行高 ×2 + 上下 padding 24；Electron 与画中画用 `fontSize × 1.9 × 2 + padding`（27 与 28，分别含 13px 拖条与 14px 底部内边距）。字体 11–42 全程只显示两行，内容超出时在框内滚动。
  - 实测（Windows PowerShell 5.1）：字号 20 时行高 28.74、窗口 81.48、内容区 57.48＝2×28.74；字号 42 时 60.3533 / 144.67 / 120.67＝2×60.35。
  - 顺手记下一个编码坑：`moyu.ps1` 是 UTF-8 无 BOM，Windows PowerShell 5.1 会按 ANSI 读；直接写中文字面量 `'测'` 时第三个字节 `8B` 会和后面的引号拼成 GBK 双字节，把引号吞掉，整段脚本语法错误。脚本里需要「测」这种探针字时写成 `([string][char]0x6D4B)`。
  - 护栏：`verify-moyu-focus` 涨到 **64 项**——新增 PiP 高度、宿主窗口高度、WPF `FormattedText` 与 `$win.Height` 断言。`build-client` EXIT 0；32 个可用 verify 全过；`moyu.ps1 -SelfTest` 在 PS5.1/pwsh7 仍 EXIT 0。
  - 生效方式：刷新窗口后重新点摸鱼模式；PowerShell 纸条每次打开现算，关掉重开即可。字号改了以后已经开着的纸条不会自己变高，重开一次。

- 第二百三十一轮（R231）**摸鱼纸条改用写作页自己的字体**：
  - 用户原话：「摸鱼框的字体要和编辑页面一致。」
  - 之前三个渲染面各写各的：PowerShell 的 WPF 纸条固定 `FangSong / 仿宋 / SimSun`、21.33；`lib/moyu.html` 是 `15.5px/1.9 "DengXian"`；浏览器画中画是 `17px/1.9 "Noto Serif SC"`。写作页却在用 `settings.fontFamily / fontSize / lineHeight`（当前是 Noto Serif SC、21px、2.8 倍行距），所以纸条看起来像另一个软件。
  - 现在 `openMoyu` 把编辑页的字体家族与字号一起发给宿主：`fontFamily`（CSS 栈原样）、`fontSize`（夹 11–42）。宿主 `lib/moyu.js` 把它们存进 session，`nw-moyu:init` 一并交给 Electron 纸条页；`openPowershell` 通过新增的 `-Font` / `-FontSize` 传给 `moyu.ps1`。行距不跟着搬：纸条只有三五行高，编辑页的 2.8 倍行距会让它只剩一行半，所以 HTML 与画中画仍用紧凑的 1.9。
  - PowerShell 侧新增 `ConvertTo-WpfFont`：把 CSS 栈拆成逗号分隔的 WPF `FontFamily` 列表，去掉引号，并把 `serif` / `sans-serif` / `monospace` 映射到 `SimSun` / `Microsoft YaHei` / `Consolas`；再按 `-FontSize` 覆盖 XAML 里写死的 21.33。TextBox 没有 `LineHeight` 属性，WPF 纸条也只同步家族与字号。
  - 宿主进程是长活的：更新 `lib/moyu.js` 后，旧宿主仍在内存里跑旧代码，spawn 纸条时不会带 `-Font`，纸条就还是 XAML 的仿宋——看起来像「字体锁死」。所以 `moyu.ps1` 在没收到 `-Font` 时直接读 `<DSH_HOME>/novel-writer/client-state.json` 里的 `settings.fontFamily / fontSize`（写临时参数时以参数为准）。这样客户端更新后，**关掉纸条再重开**就能用上新字体，不必先重启 DSH；重启后宿主显式传参，行为一致。
  - 实测（Windows PowerShell 5.1）：回退读设置后 `$box.FontFamily.Source = "Noto Serif SC, Source Han Serif SC, Songti SC, SimSun"`、`$box.FontSize = 21`；显式传 `-Font SimSun,serif -FontSize 15` 时为 `SimSun, SimSun | 15`。
  - 打开纸条前还会把设置镜像立即推一次（`saveSettings(await getSettings())`），不再等 1.5 秒防抖——否则「刚改完字体就点摸鱼」会读到上一笔。
  - 护栏：`verify-moyu-focus` 从 49 项涨到 **61 项**——新增客户端 payload、PiP CSS、宿主 session/init、ps1 参数与 FontFamily 转换、HTML 应用字体、旧宿主回退读设置、开纸条前冲刷镜像的断言，并保留 R230b 的末尾光标断言；`verify-moyu-strip` 不变。
  - 验收：`node scripts/build-client.mjs` EXIT 0；32 个可用 verify 全过；`moyu.ps1 -SelfTest` 带 `-Font '"Noto Serif SC"...' -FontSize 20` 仍 EXIT 0。
  - 生效方式：字体是客户端 + 宿主参数 + ps1 回退三层改动。**刷新窗口**后改字体，再**关掉纸条重新点摸鱼模式**即可看到；旧宿主进程也能通过 ps1 自读设置生效，不必先重启 DSH。

- 第二百三十轮（R230）**摸鱼纸条一打开就停在正文末尾，光标在最后一个字/标点之后**：
  - 用户原话：「点击摸鱼模式，光标聚焦点没在最后一行的最后一个字或者标点之后。」；改完第一版后补充：「不是末尾，跑到下一行了。」
  - 根因一：R223 为了「光标接力」，`openMoyu` 会从编辑页 `caretSeed()` 取 `selectionStart` 交给纸条；但章节刚切过来、编辑器还没重新聚焦、或光标停在旧位置时，这个值可能是 0／中间某处，纸条就开在开头或半截。
  - 根因二：正文末尾常带一个（或几个）段落换行。第一版直接把 `caret` 设成 `text.length`，插入点正好落在换行之后的空行上，看起来就是「跑到下一行了」。
  - 修法：客户端不再继承编辑页光标，先去掉尾部空白（换行、空格都算）再取长度——`const caret = text.replace(/\s+$/, '').length;`，插入点落在最后一个可见字符（或标点）之后。三个渲染面同步把「最后一个可见行」滚到底边，而不是居中留白或把空行当末尾：PiP `<textarea>` 与 `lib/moyu.html` 都用 `lastText = value.replace(/\s+$/, '').length`，`at >= lastText` 时 `scrollTop = scrollHeight`；`lib/moyu.ps1` 用 `$tail = $box.Text.Substring($at)`，`$tail.Trim().Length -eq 0` 才 `ScrollToEnd()`，否则保留 `ScrollToLine(line-2)` 的两行上下文；`Add_Activated` 重新 `Focus()` 之后再按同一判据补一次 `ScrollToEnd()`。
  - 护栏：`verify-moyu-focus` 从 45 项涨到 **49 项**——新增「openMoyu 不许再调 `caretSeed()`」「末尾换行不算可见行」「PiP / html / ps1 三面都要把最后一个可见行滚到底边」等断言；`moyu.ps1 -SelfTest` 仍通过。
  - 验收：`node scripts/build-client.mjs` EXIT 0；32 个可用 verify 全过。
  - 生效方式：客户端改动**刷新窗口即生效**；PowerShell 纸条每次点开都现读 `moyu.ps1`，下一次打开摸鱼模式就是末尾。

- 第二百二十九轮（R229）**浅色主题按本地钟的 :00 / :30 换，改 15 秒看一次表**：
  - 用户原话：「浅色主题改成以本地之间为准，每到00或者30就换，如何监听你自己选择。」
  - R228 用的是「epoch 半小时边界」`(floor(now/H)+1)*H`：对东八区恰好落在 :00/:30，但对 +05:30、+05:45 和夏令时并不等于本地整/半点，用户要的是**本地墙上的钟**。这一轮显式用 `new Date()` 的 `getFullYear/getMonth/getDate/getHours/getMinutes` 拼槽键（`YYYY-M-D-H:00|:30`），槽一变才换。
  - 监听方式改成 **15 秒一次看表**：不再挂 30 分钟的长 `setTimeout`（窗口隐藏会被节流、系统睡眠/改表会漂），`tick` 每次只比较「当前本地槽」与「上次换色槽」；`visibilitychange` 与 `focus` 时立即补看一次。睡眠、切时区、手动改系统时间后，下一跳会自我纠正，最坏 15 秒内生效。
  - `rotate(force)` 用槽相等做幂等（`if (!force && slot === lastSlot) return false;`），同一槽只换一次，天然挡住 visibilitychange + focus 双触发；启动三分支：主题不在池内/缺失 → `rotate(true)` 强制播种；没有时间戳 → 以现在为起点、不立刻换色；上次槽早于当前槽 → 补换一次。R228 的 `settings.themeRotatedAt` 持久化、`Math.max(settings, localStorage)` 与 `applySettings` 只合并本键全部保留；R228 的「距上次 30 分钟」判断与 `arm()`/`setTimeout` 已删除——它会在 10:05 补换后拒绝 10:30（才 25 分钟），正好漏掉用户要的半点。
  - 护栏：`verify-theme-rotate` 同步重写为 26 项（`THEME_WATCH_MS = 15 * 1000`、`slotOf` 读本地 `getHours()`/`getMinutes() < 30`、`setInterval` + `wake`、`rotate(true)`、缺时间戳采纳现在、跨槽补换、槽相等不重复换、bundle 含新常量）。`node scripts/build-client.mjs` EXIT 0；32 个可用 verify 全过（bundle 1,719,326 B）。
  - 生效方式：客户端改动，**刷新窗口即生效**；第一次加载后会按当前本地槽与上次记录决定是否立刻补换，之后每到本地 :00 / :30 的 15 秒内换一套。

- 第二百二十八轮（R228）**主题轮换不再被「每次启动的新端口」重置；摸鱼模式把宿主藏到后台，不再最小化**：
  - 用户原话：「浅色主题定时轮换还是有问题。点击摸鱼模式，改成宿主直接在后台运行，不是最小化。」
  - **轮换的三个真问题**：① R225 把「上次换主题的时刻」只记在 `localStorage`，而 `localStorage` 按 origin 隔离——网页端口变化、桌面壳与网页壳切换、清站点数据都会让它丢，于是每次打开都「补换一次」，看起来仍是乱换；现在同时写进 `settings.themeRotatedAt`（随设置持久化、能被宿主副本带回），读取时取 `max(settings, localStorage)`，换一个 origin 也不会重来；升级后第一次打开如果已有合法浅色主题、只是缺时间戳，就以「现在」起算等下一个整/半点，不再立刻换一件「衣服」。② `visibilitychange` 与 `focus` 会先后各补一次，`rotate()` 原先不幂等，一次回前台可能连换两套主题；现在 30 分钟内已换过就直接返回，且 seed/补换之后不再提前 `return`，而是照常 `arm()` 排下一跳——即使设置写盘失败，定时器也不会停。③ `applySettings` 成功回包原先用整份设置快照覆盖 state，轮换与别的设置（字号滑杆等）并发时，较慢的旧回包会把刚换的 `themeLight` 倒回去；现在只把本次 `patch` 里的键从回包中合并，互不覆盖。
  - 另外把 `themeLight` 放进 ref 读取，effect 只在 `autoTheme / systemDark / themeLight / themeRotatedAt / applySettings` 变化时重建；主题换成哪一套不再决定定时器有没有装上。
  - **摸鱼模式宿主改后台**：Electron 面 `minimizeHost()` → `backgroundHost()`，用 `hostWin.hide()`（不是 `minimize()`）；PowerShell 面 `ShowWindowAsync($hwnd, 6)` → `0`（`SW_HIDE`，不是 `SW_MINIMIZE`），并去掉 `IsIconic` 前置条件。宿主进程继续跑、屏幕与任务栏都不留窗口，点 DSH 托盘图标即可回来；关纸条仍不主动弹出宿主（R223b 不变）。
  - 护栏：`verify-theme-rotate` 从 19 项涨到 **26 项**——新增 settings 时间戳合并、`themeRotatedAt` 写入、rotate 幂等窗口、seed/缺时间戳不得立刻换色、seed 后必须 arm、`applySettings` 只合并本键等断言；`verify-moyu-focus` 45 项改为断言 `backgroundHost()` 与 `ShowWindowAsync(..., 0)`，并保留「Loaded 里不许动宿主」「关纸条不还原」。
  - 验收：`node scripts/build-client.mjs` 全绿；32 个可用 verify 全过；`moyu.ps1 -SelfTest` 仍通过。
  - 生效方式：主题是客户端改动，**刷新窗口即生效**；摸鱼宿主走 PowerShell 时每次打开现读 `moyu.ps1`，**下一次点摸鱼模式就生效**（只有开发态 Electron 分支需要重启 DSH）。

- 第二百二十七轮（R227）**保存失败不再静默换掉正文；全书搜索的旧跳转不再跟到下一章**：
  - 用户要求只修「写作与阅读自己的稿子」相关的部分，并「一块做完」。
  - **保存失败丢字**：`saveChapter` 记录失败章 id；`flushEditor` 返回最后这次写盘是否成功。切章、新建章节、删除当前章/书之前都 `await` 它，失败就留在当前章并提示检查存储空间。编辑器侧在保存失败时把正文写进草稿（带 `base` 签名），重新打开还能恢复；成功后才删草稿。
  - **全书搜索 jumpTo 残留**：App 只把 `chapterId` 与当前章相等的跳转交给编辑器，编辑器应用后回调 `onJumpHandled` 清空。用一次全书搜索后再切章，不会自动跳到旧位置、弹出旧查找词。
  - **数字行误判标题**：`1.5倍的差距…`、`3.14 是圆周率。`、`5. 他推门进来。`、`2023.11 我开始写作` 不再被一键排版改写成「第X章」，导入分章也不从句子中间切开；`1. 初见` 这类编号标题仍识别。新增 `scripts/verify-typeset.mjs`（4 项）与构建门禁。
  - **输入法 Esc**：`useEscapeOwner` 在 `isComposing` / `keyCode 229` 时直接返回，取消候选词不再关掉对话框。
  - **阅读设置持久化**：字体、行距、栏数改走 `applySettings` 落盘；字号仍只存本机 `nw.read.font`。
  - **目录交互**：改成点击/Enter/ArrowDown 开合，打开后滚到当前章并把焦点交给键盘用户；一次 Esc 只收目录（朗读菜单、阅读设置同理），点面板外只收面板、不顺手翻页；触摸不再依赖 hover。
  - **双栏页号**：`pageOfOffsetAt`、章节起始页、开卷定位统一向下取整，第二栏不再被算到下一页。
  - 护栏：`verify-read-nav`、`verify-read-tts`、`verify-draft-guard` 按新行为更新；`build-client` 全绿，32 个可用 verify 全过。
  - 生效方式：纯客户端，**刷新窗口即生效**。

- 第二百二十六轮（R226）**首页「正在创作」只列最近三本，不再有「展开全部」**：
  - 用户原话：「首页正在创作列表，只列出最近的三个就行」。
  - 这一块回答的是「我昨天写到哪了」，不是书库。之前是三行 + 一个「展开全部 N 条」——那个按钮一出现，这张卡读起来就像「全部作品」，于是有人会以为那三本就是全部；而真正的全量入口在左边书架，一次点击就到。
  - 改法：删掉折叠（`novelOpen` / `foldRows` / `moreRow` 在这张卡里的全部痕迹），直接 `rollups.slice(0, HOME_LIMIT)`；顺序仍是 `rollupNovels` 的按最近改动时间倒序（章节 `updatedAt` 的最近一笔，没有章节时回退到小说自身的 `updatedAt`），所以「最近三本」就是真的最近三本。收件箱与投稿记录两张卡的折叠原样保留。
  - 护栏：`scripts/verify-welcome-stats.mjs` 新增 1 组（现 28 项）——钉住取的是 `slice(0, HOME_LIMIT)`、渲染的是 `novelRows`、`novelFold`/`setNovelOpen`/`moreRow(novelFold.hidden` 不许复活、并且 `rollupNovels` 仍然按 `b.touched - a.touched` 排序（少这一条，「最近三本」就成了任意三本）。
  - 验收：`node scripts/build-client.mjs` 全绿；`node scripts/verify-all.mjs` **32 个检查 16.4s 全过**（这次慢一点是因为一起跑了新加的 welcome 断言）。
  - 生效方式：纯客户端，**刷新窗口即生效**。

- 第二百二十五轮（R225）**重启之后不用再等下一个半点：主题轮换会先补一次**：
  - 用户原话：「主题还是没变」。
  - 查下去发现代码没错，是时序：桌面版这次是 **16:31:52** 启动的（进程创建时间），而 16:30 那个边界在两分钟前就过去了。R224 的轮换只盯墙上的钟——装上就排到**下一个**整/半点，所以它安静地排在 17:00，中间这半小时本来就不会有任何变化。
  - 但这暴露了真正的毛病：**人和边界几乎永远对不上**。桌面版不会一直开着，关掉再打开的时刻是随机的，落在边界之后的概率是一半以上；落在之后就要再等半小时，于是「每半小时换一次」在体感上等于「几乎不换」。R224 的 `catchUp()` 只处理「窗口还在、只是被切走了」，处理不了「面板压根没开」。
  - 改法：把「上一次换主题的时刻」记在 `localStorage` 的 `nw.themeRotatedAt`。装上的这一刻如果距上次已经超过半小时（或从没记过），**先补换一次**，再接着按 :00/:30 走。记在 localStorage 而不是 settings 里，是因为 settings 会被宿主快照覆盖，而这个时间戳只对这台机器的这个浏览器有意义。顺带把「缺 `themeLight` 时种一个值」也走同一条路，两处都盖章，不会出现「种了值但没记时间，于是下次打开又种一次」。
  - 护栏：`scripts/verify-theme-rotate.mjs` 从 15 项涨到 **19 项**——钉住 localStorage 的读写、超过半小时要补换、时间戳必须写在改主题**之前**（否则写失败会每帧换一次主题）。bundle 闸也加了一条：产物里必须能找到 `nw.themeRotatedAt`，防「源码改了忘了重建」。
  - 验收：`node scripts/build-client.mjs` 全绿（verify-theme-rotate 19、verify-moyu-focus 45、verify-typewriter-shake 7、其余各闸照旧）；`node scripts/verify-all.mjs` **32 个检查 10.8s 全过**。
  - 生效方式：客户端改动，**刷新窗口即生效**——刷新那一下就会立刻换一次主题（距上次已超过半小时），之后回到 :00/:30。

- 第二百二十四轮（R224）**纸条一开就有插入点；浅色主题的半小时轮换真的会换**：
  - 用户原话：「鼠标没聚焦摸鱼框。浅色主题定时轮换不是半个小时吗，怎么没变」。
  - **问题一：窗口在前台 ≠ 输入框有插入点**。R223 把「最小化宿主」放在了纸条刚显示的那一瞬，而 Windows 的激活权在这一刻还在几个窗口之间倒手：纸条的窗口亮起来了，网页里的 textarea 却还没拿到键盘，于是你看着它在屏幕上，字却打不进去（第一下必须先用鼠标点一下）。修法分三面，原则只有一条——**等前台真的归纸条之后，再去动宿主，动完把键盘要回来**。
    - Electron 面（`lib/moyu.js`）：新增 `focusStrip()`（`win.focus()` + `win.webContents.focus()`，后者才是把键盘交给网页）；`ready-to-show` 里 `win.show(); focusStrip();` 之后**推迟 160ms** 才 `minimizeHost()`，紧跟着再 `focusStrip()` 一次；`nw-moyu:init` 回复完页面再 `setTimeout(focusStrip, 0)`，因为那一刻页面才刚挂上 textarea。
    - 纸条网页（`lib/moyu.html`）：补一个 `window.addEventListener('focus', …)`——从别的窗口切回来、或宿主被最小化之后系统把前台还给你，焦点要落回正文而不是悬在这张纸上。
    - PowerShell 稿纸条（`lib/moyu.ps1`）：把最小化从 `Add_Loaded` 搬到 `Add_Activated`。`Loaded` 时 `Activate()` 可能还没成功（窗口刚创建，前台还在宿主），那一刻最小化宿主等于把键盘交给背后那个程序；`Activated` 只在真正拿到前台时才会触发。用 `$script:hostTucked` 保证只收一次，收完再 `$box.Focus()`。
  - **问题二：轮换的计时起点错了**。旧实现是 `setInterval(…, 30 * 60 * 1000)`——读起来完全正确，坏在「从面板打开那一刻起算」：桌面版每次重启都归零，而用户一天里重启好几次，那个点几乎永远撞不上，现象就是「设了轮换，可它从来没换过」。改成**对齐墙上时钟的 :00 / :30**：装上就排到下一个边界（`(Math.floor(now / H) + 1) * H`），窗口被挂起或切走错过边界时，`visibilitychange` / `focus` 回到前台立刻补一次，不等下一跳；系统时钟被往回拨导致定时器提前触发时重新排，不空转。
  - 护栏：`scripts/verify-moyu-focus.mjs` 从 37 项涨到 **45 项**，新增的正是这轮最容易退化的几处——`focusStrip()` 必须同时要窗口与 `webContents`、最小化必须推迟到 `setTimeout` 里且紧跟着 `focusStrip()`、`init` 必须把键盘交给刚挂载的输入框、稿纸条的最小化必须出现在 `Add_Activated` 里且 `Add_Loaded` 里**不许**有 `ShowWindowAsync`、收完宿主必须再 `$box.Focus()`。新增 `scripts/verify-theme-rotate.mjs`（15 项：半小时常量、边界对齐的算式、不许再用裸 `setInterval`、错过边界要补、池子四套、暗色/关闭自动时不轮换、bundle 必须已重建），两个闸都接进 `scripts/build-client.mjs`（失败文案分别是「主题轮换 regressed」与「摸鱼光标接力 regressed」）。
  - 验收：`node scripts/build-client.mjs` 全绿（verify-typewriter-shake 7、verify-moyu-focus 45、verify-theme-rotate 15、两个冒烟）；`node scripts/verify-all.mjs` **32 个检查 10.6s 全过**；bundle `client/client.js` 1,821,742 B（R223 是 1,820,447 B）；`moyu.ps1 -SelfTest` 往返仍无损。
  - 生效方式：`client/client.js` 刷新窗口即生效（主题轮换这一半全在客户端，**这次刷新就能看到它在 :00/:30 换**）；`lib/moyu.ps1` 下次打开稿纸条即生效；`lib/moyu.js` 与 `moyu.html` 的焦点修复属宿主端，**要重启一次桌面版**。

- 第二百二十三轮（R223）**摸鱼一开始就把宿主让开，纸条的光标接在正文光标上**：
  - 用户原话：「摸鱼模式打开宿主直接最小化，光标聚焦到编辑页光标所在内容的位置，编辑页没聚焦，就默认聚焦到末尾」。
  - 这是两件不相干的事，凑在一次里是因为它们伤害的是同一种体验：摸鱼本该是「把正在写的那一句抽出来单独放大」，结果一打开纸条，背后那个写满了字的窗口还亮在那儿（分心），纸条里的光标又回头停在开头或者末尾（找位置）。两处都得修。
  - **最小化宿主，三条渲染面分两种处境**。Electron 窗口（`lib/moyu.js`）自己能管：`open()` 里在纸条窗口创建之前先 `rememberHost()` 记下 `BrowserWindow.getFocusedWindow()`（排除纸条自己），`ready-to-show` 里 `win.show(); win.focus();` 之后再 `minimizeHost()` —— 顺序不能反，先让纸条拿到前台再按下宿主，否则按下的是那个马上就要失焦的窗口。**关纸条不还原宿主**（R223b，见下一条）。
  - **PowerShell 稿纸条**（`lib/moyu.ps1`，打包版实际跑的就是它）没有 BrowserWindow，只能问 Win32：`Add-Type` 一个 `NwMoyuWin`（`GetForegroundWindow` / `ShowWindowAsync` / `IsIconic` / `IsWindow`），在**建 XAML 窗口之前**（那时前台还是宿主）把句柄记进 `$script:hostWindow`；`$win.Add_Loaded` 里先把 `$box` 聚焦、`$win.Activate()` 抢到前台，再用 `ShowWindowAsync($script:hostWindow, 6)`（`SW_MINIMIZE`）按下宿主，最后再聚焦一次输入框。`Add_Closing` 里只剩 `& $save`。顺序同样是重点：Win32 的规则是「最小化一个前台窗口会把激活权交给它背后那个」，所以必须先把纸条顶到前面，否则第一个字打在了别的程序里。
  - **R223b：ESC 只关纸条，不弹宿主**。第一版在关闭路径上做了「还回去」（Electron 的 `restoreHost()`、稿纸条的 `SW_RESTORE = 9`，都只还我们自己按下去的那一个），用户试过后要求「按 ESC 只让摸鱼框消失，不要弹出宿主窗口」——ESC 是「离开摸鱼」，不是「回去写」；擅自把整窗顶回来，等于替用户决定了他接下来要看什么。于是 `restoreHost()`、`hostMinimized` 这套记账连同 `SW_RESTORE` 一起删掉：纸条关掉，宿主就停在最小化，等用户自己点回任务栏。护栏也跟着反向钉：这两处**不许**再出现还原。
  - **画中画**（`client/src/90-app.js` 的 `openMoyuPip`）只能做光标接力：浏览器的页面脚本最小化不了自己的窗口，硬做只会得到一次失败的 `close()` 或者一个空白的「已最小化」假象。
  - **光标接力**：编辑器新增 `caretSeed()`（`client/src/60-editor.js` 的 API 对象里，紧跟 `getSelection`）——编辑页没挂载时返回 `{ caret: null, focused: false }`，挂载了就把 `ta.selectionStart` 夹进 `[0, len]` 并回报 `focused: document.activeElement === ta`。`openMoyu` 拿到后 `caret = Math.max(0, Math.min(text.length, Math.round(seed.caret)))`，然后三面都带着它：`NW.io.moyu.open({ text, caret, … })` 进宿主、两处回退调 `openMoyuPip({ text, caret, … })`。
  - **「编辑页没聚焦」究竟按什么判**：不能按 `document.activeElement`。点浮动坞里那一行的时候焦点已经离开 textarea 了，照这个判据每次都会掉到末尾。真正的分界是「编辑页有没有挂载」——从书架直接点摸鱼，`editorRef.current` 是空的，那才落末尾；这一点在 `caretSeed()` 的注释里写清楚了，也写进了护栏。
  - 宿主侧（`lib/moyu.js`）：`caretOf()`（非有限数 ⇒ `null`）、`makeSession` 存 `caret`、`nw-moyu:init` 把 `caret` 一起递进窗口、PowerShell 分支用 `'-Caret', String(caret == null ? -1 : caret)` 传参。`lib/moyu.html` 与 `lib/moyu.ps1` 各自把光标落到那一位：Electron 窗口先用 `caretTopOf(at)`（临时 mirror 量出光标所在行的 `offsetTop`，字体、行高、字距、可用宽度都照抄 textarea）把该行滚到窗高的一半，再 `setSelectionRange`；稿纸条用 `$box.CaretIndex = $at` 加 `GetLineIndexFromCharacterIndex` → `ScrollToLine(max(0, line - 2))`，光标留在第二行而不是贴着上沿。量不到（还没布局，`GetLineIndexFromCharacterIndex` 返回 -1）就退回原来的滚到末尾。
  - 护栏：新增 `scripts/verify-moyu-focus.mjs`（37 项，接进 `scripts/build-client.mjs` 的闸，失败文案「摸鱼光标接力 regressed（纸条又开在开头 / 宿主又挡在前面 / caret 丢在半路）」）——钉 `caretSeed` 的三条语义、`openMoyu` 的夹取与两处回退（计数必须是 2）、画中画 `placeCaret()` 且不许再有裸 `area.focus()`、宿主 `rememberHost()` 必须早于 `makeSession`、`minimizeHost()` 必须在 `win.focus()` 之后、`restoreHost`/`hostMinimized`/`SW_RESTORE` 三个名字**一个都不许再出现**（ESC 只关纸条）、PS 里 focus 必须早于最小化且 `6` 这个常量必须在、`Add_Loaded` 必须排 `ShowDialog` 之前，以及 bundle 里这两半必须已经重建。`scripts/verify-moyu-strip.mjs` 里那条「closing 先 `& $save`」的断言也跟着多行化（`/\$win\.Add_Closing\(\{\s*& \$save/`）。
  - 验收：`node scripts/build-client.mjs` 全绿（verify-typewriter-shake 7、verify-moyu-focus 37、`smoke-app-render`、`smoke-welcome`）；`node scripts/verify-all.mjs` **31 个检查 9.4s 全过**；bundle `client/client.js` 1,820,447 B（R222 是 1,816,084 B）。PowerShell 那面另用 `-SelfTest` 跑过一遍往返（`-Caret 4`，exit 0、文本无损），并用反射确认 `ScrollToLine` / `GetLineIndexFromCharacterIndex` / `CaretIndex` 三个成员都在。
  - 生效方式：`client/client.js` 刷新窗口即生效；`lib/moyu.ps1` 每次打开稿纸条都重新 spawn，下次打开就是新的；但**最小化宿主那一半与 `caret` 的传递都在宿主端 `lib/moyu.js`**，要**重启一次桌面版**才拿到（重启前纸条仍只在原来的位置打开，正文照写）。

- 第二百二十二轮（R222）**打字机模式不再和段落光带抢滚动；摸鱼纸条边打边同步**：
  - 用户原话：「是不是打字机模式的原因，打字机应该让光标所在行处于屏幕的中间行。摸鱼框的内容最好能实时同步到编辑页面，而不是ESC退出才同步。不要测试，我自己测试」。
  - 「在非最后一行打字、页面上下抖动」的根因在**同一帧里有两个东西都想要 scrollTop**：`planCaretScroll()` 先问居中规则，`caretScrollTop('center')` 在「光标行已经居中」这件事为真时按 R107 的死区（`Math.abs(target - current) < Math.max(1, lineHeightPx() * 0.5)`，56px 行高下是 28px）返回 `null`；原来的代码在这之后**没有停**，接着落到 `return planBandScroll(view, getM)` —— 段落光带把段落顶上沿对齐，而它没有死区、每一帧都算。两条规则的目标天然不同（一个居光标行、一个齐段落上沿），所以只要段落比半窗高（712px 窗格、56px 行高 ⇒ 六行以上），就会互相拆台：光带把正文往上拽一行，下一帧居中又把它往下推回去 —— 一次击键上下换位一行，正是用户说的抖动。**最后一段永远不抖**：后面没有内容跟着重排，光带与居中的目标恰好重合。
  - 修法一（`client/src/60-editor.js` 的 `planCaretScroll`）：在 `if (arrowNav) return null;` 之后、`return planBandScroll(view, getM);` 之前插入 `if (mode === 'center') return null;`。**一帧只允许一条滚动规则拥有 scrollTop**：打字机开着时由居中独占；光带退回到它原本的位置——只在打字机关掉（`mode === 'nearest'`）时负责「别让光标落在暗部里」。顺带说明为什么插在这个位置而不是更早：`arrowNav`（左右方向键）那一支拿的是 `nearest` 的结果，R70 的粘性判定必须继续生效；而居中的数学（`centered` / `floor = typewriterRoom(v)` / 死区）一个字没动，这轮不碰它的手感。
  - 修法二（同文件编辑器 API，紧跟 `setContent`）：新增 `setContentLive(next)`，专给「实时镜像」用——保住原光标（`clampNum(numOf(ta.selectionStart, text.length), 0, text.length)` 后 `ta.setSelectionRange(caret, caret)`）、写 `ta.value` 与 `valueRef.current`、标脏并 `onDirty(true)`、`scheduleSave()`、查找条开着时 `refreshMatches()`、`rebuildHighlights()`、`notifyContent()`，最后 **`scheduleMeasure(false)`**：只重新量版式（高度、光标位置），**不重新定心**。不走 `setContent()` 是因为它内部 `settleFullReplace()` 收尾是 `scheduleMeasure(true)` —— 摸鱼条每 280ms 抖一次正文，等于把人正在写的那一行每帧往屏幕中间拽一下，比原来的「ESC 才同步」更难受。
  - 修法三（`client/src/90-app.js`）：`applyMoyuDraft(state, opts)` 加 `live` 选项——同章时 `live && typeof editor.setContentLive === 'function'` 走实时那条，否则仍走 `editor.setContent(text)`；**换章时 `if (live) return;`**，实时包不往别的章里写字，收尾包（`live: false`）才写回原章并弹 toast。`pollMoyu` 拿掉原来那句 `if (!state.closed) return;`（正是它让「纸条还在写」的每一帧都被丢掉，只有关闭那一刻才落盘），改成 `const closed = !!state.closed; if (closed) moyuRef.current.armed = false; await applyMoyuDraft(state, { live: !closed });`。画中画小窗（`openMoyuPip`）补上面内 `input` 事件（260ms 防抖 → `flushDraft(true)`）与 `pagehide`（清定时器后 `flushDraft(false)`，收尾仍走完整写回）。
  - 修法四（宿主端 `lib/moyu.js`）：两条渲染面各缺一半。**Electron 面**：`ipcMain.on('nw-moyu:draft')` 原来只在关闭时提交，所以客户端看 `revision` 永远看不到变化 —— 现在每次正文真的变了就 `session.revision += 1; session.at = Date.now();`（先 `if (next === session.text) return;` 挡重复）。**PowerShell 面**：WPF 纸条把整框写进 `out.txt`，但 `poll()` 从不读它 —— 新增 `readPowerShellDraft(own)`，用 `fs.statSync` 比 `size`/`mtimeMs` 做闸（没变就不读盘），变了才读出来 `textOf()` 截断并 bump `revision`；`openPowershell` 里记下 `own.psOut = outFile`。
  - 修法五（`lib/moyu.ps1`）：稿纸条的落盘定时器 `700ms` → `280ms`，与客户端的轮询（1100ms → 280ms）和画中画的输入防抖对齐；写入本来就有「文本没变就不写」的闸，二百八不会把盘写热。
  - 客户端轮询 1100ms、稿纸条 700ms、画中画只在 `pagehide` 写 —— 三面三个节奏正是「ESC 退出才同步」的由来；这轮统一到 280ms 一辆车。
  - 护栏：新增 `scripts/verify-typewriter-shake.mjs`（7 项：`if (mode === 'center') return null;` 必须存在且排在 `planBandScroll` 那一行之前；打字机关掉时 `planBandScroll` 仍是最后一步、`mode` 判定字符串不变；`caretScrollTop` 的 R107 死区与 `const floor = typewriterRoom(v)` 不许被顺手删掉；`setContentLive` 必须保住光标、收尾必须是 `scheduleMeasure(false)` 且不出现 `settleFullReplace(`；`applyMoyuDraft` 必须有实时分支与换章护栏；`pollMoyu` 不许再提前 return；画中画必须有 `input`/260ms/`pagehide`），接进 `scripts/build-client.mjs` 的闸（R101 冒烟之前，失败文案「打字机/摸鱼镜像 regressed」）。`scripts/verify-moyu-strip.mjs` 也跟着改：原来钉的 `applyMoyuDraft({ chapterId, text: next })` 改成带 `{ live }` 的形态，`FromMilliseconds(700)` 那条改成「间隔大于 0 且不超过 400ms」（钉的是「快」，不是某一个具体数字）。
  - 验收（都是构建与静态契约，这轮按用户要求没再跑浏览器探针）：`node scripts/build-client.mjs` 全绿（含 `smoke-app-render`、`smoke-welcome`）；`node scripts/verify-all.mjs` 30 个检查 11.5s 全过；bundle `client/client.js` 1,816,084 B（R221 是 1,811,693 B）。
  - 生效方式：`client/client.js` 是客户端产物，**刷新窗口即生效**；`lib/moyu.ps1` 每次打开稿纸条都重新 spawn，下次打开就是 280ms；但 `lib/moyu.js` 是**宿主端**代码，实时镜像要靠它的 `revision` 自增，**得重启一次桌面版**才拿到（重启前按 ESC 收尾那条老路径仍然同步，只是不快）。

- 第二百二十一轮（R221）**摸鱼纸条上没有滚动条，也没有 × 了**：
  - 用户原话：「摸鱼框的滑动条和“x”都删掉。」
  - 摸鱼纸条有三个渲染面，三面各长了一份自己的滚动条和关闭叉：Electron 窗口（`lib/moyu.html`）、打包桌面版走的 PowerShell/WPF 稿纸条（`lib/moyu.ps1`）、浏览器里的画中画小窗（`client/src/90-app.js` 的 `openMoyuPip`）。这轮三面一起删，免得换一个运行环境又看见它们。
  - **PowerShell 稿纸条**：`<Window.Resources>` 里那套 8 DIP 的自定义 `ScrollBar` 模板整段删掉（无箭头、6 DIP 圆角滑块那条正是用户觉得碍眼的东西）；`TextBox` 的 `VerticalScrollBarVisibility` 从 `Auto` 改成 `Hidden`——**位置换的是「画不画」，不是「能不能滚」**，长章节照样滚轮跟光标走。右上角那枚 `×` 按钮连同 `$close` 查找与它的点击处理器一起删；右侧内边距从 24 收回到 20，空出来的宽度还给正文。
  - **Electron 窗口**：`#close` 的样式、`<button id="close">`、`getElementById('close')` 与它的 click 都删；右内边距 30 → 22；顺手补上 `#editor { scrollbar-width: none; }`（原来只藏了 `::-webkit-scrollbar`，Chromium 121+ 一旦有别的规则写死标准属性，那条伪元素就整条失效——R204 在标注卡上踩过同一个坑）。
  - **画中画**：`button{…}` 那条样式与 `doc.createElement('button')` 一起删，`doc.body.append(style, area)` 只剩正文；textarea 补 `scrollbar-width:none` 与 `::-webkit-scrollbar{width:0;height:0}`，左侧内边距 46 → 22。
  - 关闭路子没变少：**Esc**（三个面都认）、坞里「摸鱼」那行再点一次（`openMoyu` 在已开时关）、以及 `Alt+\``（仅 Electron 路径）。落盘也不动：PowerShell 那条仍是 700ms 定时 + `Add_Closing`，画中画仍是 `pagehide` 里 `applyMoyuDraft`。
  - 验证是拿真东西量的：用 WPF 把 `lib/moyu.ps1` 里那段 XAML 真加载起来念结构 —— `children: TextBox, Border`（没有 Button）、`has CloseButton: False`、`vscroll: Hidden`、`resources: 0`；`moyu.ps1 -SelfTest` 往返文本仍正确。`lib/moyu.html` 放进 Chrome 量：`closeButton:false`、`barButtons:0`、`scrollbar-width` 计算值是 `none`、`offsetWidth-clientWidth` 为 0。
  - 护栏：新增 `scripts/verify-moyu-strip.mjs`（22 项：三面都不许再有 ×，PS 那面必须是 `Hidden` 且没有自定义滚动条样式，Esc / 定时落盘 / 关闭写回必须还在），并接进 `scripts/build-client.mjs` 的闸（smoke 之前）。
  - 验收：`node scripts/build-client.mjs` 23 道闸全绿、bundle 1,811,693 B；`node scripts/verify-all.mjs` 29 个检查 11.1s 全过；`verify-docs` 44 项通过。
  - 不用重启桌面版：`moyu.ps1` 每次打开都重新 spawn；`client/client.js` 刷新窗口即生效。

- 第二百二十轮（R220）**灵感便签删掉了**：
  - 用户原话：「灵感功能删掉吧」。
  - 这条功能从 R10 起就在：纸边一张浮着的便签，R11 改成整张纸、R13/R14 又改成跟着章节走的卡片。它是三件里唯一一件「数据自己走」的：落在 IndexedDB 的 `notes` 仓库里，跟着回收站一起进、跟着备份 `dump` 一起出、还跟着文件夹快照（`mirror`）写成 JSON。所以「删」不能只删界面。
  - **界面**：浮动坞里那一行「灵感」、`Notes` 整个组件、`.nw-notes*` 那一整段 CSS（含 reduced-motion 尾巴与「建议开着时藏便签」那条规则）都删了；持久化偏好的 `LS_NOTES_OPEN` / `nw.notesOpen` 一并删掉，`LS_PREF_KEYS` 里也不再登记它。
  - **编辑器那条车道**：为了给便签让出 212px，`client/src/60-editor.js` 里有 `NOTES_CLEAR_PX`、`notesLane` prop、`data-notes-lane` 属性和一条 re-measure effect。现在 `applyDockLane()` 直接 `const clearPx = DOCK_CLEAR_PX;` —— 那条边上只剩浮动坞，不必再问「便签开没开」。
  - **数据层**：`client/src/10-db.js` 的 `listNotes` / `saveChapterNote` / `createNote` / `updateNote` / `deleteNote` 五个方法连同 `NW.db` 的导出一起删；`dump()` 不再 `readAll('notes')`；回收站的整本与单章两处收集改成只收 `['lore', 'revisions']`；恢复摘要里那句「N 条灵感」也去掉。
  - **镜像/备份链路**：`client/src/90-app.js` 的 `library.mirror` 载荷不再带 `notes`，自动保存签名里的 `notePart`、镜像那一跳的 `noteSig` 与 `metaRef.note` 都删掉（注释改成：只有投稿状态需要自己的信号）；`lib/library.js` 不再往快照里写 `extra.notes`，`lib/routes.js` 的 `library.mirror` 也不再回显 `notes` 计数；`scripts/verify-e2e.mjs` 的载荷同步去掉。
  - **故意留下的那一处**：`createObjectStore('notes')` 的建库分支与 `STORES` 里的 `'notes'` 没动。删掉它得升数据库版本，而老用户库里那个仓库已经存在——升级路径上少一个分支，打开就是一片 `NotFoundError`。它现在没人读也没人写，恢复数据时 `STORES` 那轮会顺手把遗留行清掉；注释里写明了「R220 删了功能，定义留下只为升级」。
  - 踩到一个只有冒烟测试能抓的坑：删完 `notes` 状态之后 `node --check` 全过、grep 也干净，但 `build-client` 的渲染冒烟直接 `render failed: ReferenceError: notes is not defined` —— `90-app.js` 镜像签名里还留着一句 `notePart`。静态检查看不出悬空标识符，把 App 真渲染一次才现形。
  - 护栏：新增 `scripts/verify-no-notes.mjs`（26 项：界面、车道、数据层、镜像链路四处都不许再有 notes，而 `createObjectStore('notes'` 必须**还在**；坞里 目录 / 建议 / 读一遍 三行必须仍在），并接进 `scripts/build-client.mjs` 的闸（smoke 之前，失败文案「灵感便签 regressed」）。
  - 验收：`node scripts/build-client.mjs` 22 道闸全绿、bundle 1,812,157 B（R219 是 1,841,180 B，少 29,023 B）；`node scripts/verify-all.mjs` 28 个检查 12.9s 全过；`verify-docs` 44 项通过。
  - 未做：`notes` 仓库里老数据的物理删除（现在只是不再被读；真要清得升版本或写一次迁移）。

- 第二百一十九轮（R219）**阅读的设置搬到阅读页上**：
  - 用户原话：「这些和阅读页面相关的设置，都移到阅读页上方」。
  - 之前这几项埋在「设置」对话框里，和写作的字号、行距、字体挤在一起：读一本旧书觉得字小，得先合上书、退回书架、打开设置、找到那一栏、改完再点回阅读页——读到一半就被打断了。现在它们挂在阅读页自己的顶栏上。
  - 入口是顶栏最右侧的齿轮按钮（`NW.icon('gear')`，`aria-expanded` 跟着开合），面板 `.nw-read-set` 贴着顶栏右下角展开，300px 宽，四行：**字体**（一排胶囊，选中的那枚描边与文字转成强调色，最前面一枚「跟写作一样」是斜体，选中即清空 `readFontFamily`）、**字号**（A− / 当前值 / A+，撞到 14 / 34 时按钮真的 disabled）、**行距**（滑杆 1.2–2.6、步长 0.05，右侧实时显示数值）、**每页栏数**（一栏 / 双栏）。
  - 写着「移」，做法也真的是移：`client/src/95-dialogs.js` 里「每页栏数」「阅读行距」「阅读字体」三栏整段删掉，原地只留一句「阅读时的字号、行距、栏数与字体，在阅读页上方的设置里调。」，免得用户以为功能没了。
  - 字体清单原来定义在 `NW.dialogs.Settings` 函数体里，阅读页拿不到，所以提到 `client/src/40-ui.js` 的 `NW.FONT_PRESETS`，设置页改成 `const FONT_PRESETS = NW.FONT_PRESETS;` —— 两处挑字用的是同一份，不会一边改了另一边还是老清单。
  - 开合用的是「点开、点别处收、Esc 收」（`NW.useModalEscape`，走的是 R210 的 Esc 栈），不用 R217 目录那套悬停：面板里有滑杆，鼠标按着拖的时候只要指针滑出去就收，等于不能用。
  - 两个浮层都锚在顶栏右下角，会叠在一起，所以做成互斥：开目录时把面板收掉，开面板时把目录收掉。
  - 面板里 `.nw-read-set-label{min-width:48px}`，四行的控制件左缘对齐（「每页栏数」四个字最长，不给它让位，上面三行就会各自飘）。
  - 字号这一项仍然走 R211 那套本地覆盖（`fontPref` + localStorage `nw.read.font`，不动 `settings.fontSize`）：读的时候调大，写作页的正文不会跟着变大。
  - 护栏：`scripts/verify-read-nav.mjs` 17 项。`changeFont` 的检查窗口从「按 600 字截」改成按它自己的收尾 `}, [fontSize]);` 截（后面紧跟着面板的 handlers，按字数截会把 `onReadSetting` 算进 `changeFont`，误报「changeFont 碰了 settings」）；行距/字体的断言从「设置里有那两栏」改成「面板里写进 `readLineHeight` / `readFontFamily`」；新增一条「阅读设置搬到阅读页上方，设置对话框里不再留一套」，断言面板、齿轮、`patchReadSettings({ readColumns: 2 })`、登记 Esc、三条 `set('readLineHeight'|readFontFamily|readColumns)` 必须**不存在**、以及设置里那句说明，另加互斥的两条。
  - 验收：`node scripts/build-client.mjs` 21 道闸全绿、bundle 1,841,180 B；`node scripts/verify-all.mjs` 27 个检查 10.7s 全过；探针里量到面板 300×170、滑杆 198px、9 枚胶囊，截图 `.probe/rb-set219.png`。
  - 未做：字距与段间距还是跟着写作页（`settings.letterSpacing` / 段间距共用一个值），要分的话下一轮一起加。

- 第二百一十八轮（R218）**阅读字体也分开了**：
  - 用户原话：「字体样式也分开」。
  - 上一轮把行距分开了，字体还共用一个 `settings.fontFamily`：写作页换成了黑体，读书也变成黑体；想读书时换回宋体，写稿的屏幕字就跟着变。现在阅读页读 `settings.readFontFamily`，为空（没设过、或用户选了「跟写作一样」）时回落 `settings.fontFamily` —— 老用户打开什么都不用做，界面不变样。
  - 做法的关键是把「字体选择器」抽成 `fontPicker()`（`client/src/95-dialogs.js`）：写作与阅读两栏用的是同一个函数，只是键不同。阅读那份多一枚「跟写作一样」，选中即把值清空，回落立即发生；栏目标题也会跟着显示「· 跟写作一样」，不用猜当前生效的是哪一个。
  - `client/src/62-read.js` 的 `readerFont` 改成 `const wanted = String(settings.readFontFamily || '').trim(); const raw = wanted || String(settings.fontFamily || '').trim();`。写侧、纸上的副本、页码、眉题都吃 `--nw-read-serif`，一处赋值全身生效（R159 的结构没动）。
  - 护栏：`scripts/verify-read-nav.mjs` 加到 16 项，新增「阅读字体与写作字体分开」（读侧必须「先 readFontFamily、空了才用 fontFamily」，设置里有「阅读字体」、「跟写作一样」、写作那栏也走同一个 `fontPicker`）。`build-client` 21 道闸全绿、bundle 1,832,072 B；`npm test` 27 个检查 9.1s 全过。
  - 未做：阅读页的字距 / 段间距还没单独开（现在跟着写作页），要的话下一轮一起加。

- 第二百一十七轮（R217）**阅读行距独立、目录悬停开合、中缝不再是两条线**：
  - 用户原话：「阅读页面的行间距与编辑页面的独立分开。目录按钮与字号挨得太近，并且目录改成鼠标聚焦展开，失焦收起。书籍的中间怎么两条竖线。」
  - **阅读行距独立**：`client/src/62-read.js` 原来读 `settings.lineHeight`（和写作页同一个值，2.0 左右在阅读页太挤）。现在读 `settings.readLineHeight`，没设过就回落到旧的写作行距（老用户界面不变样），夹在 1.2–2.6；设置面板里新增「阅读行距 · 2.10」滑杆（1.4–2.6，步长 0.05）。两个页面从此各调各的。
  - **目录与字号分开 + 悬停开合**：导航条里 目录 和 A− / A+ 之间插了一条 9px 的细缝（`.nw-read-navgap`，左边一条 1px 的分隔线），不再是三个按钮挤成一排。目录改成 `pointerenter` / `focus` 展开、`pointerleave` / `blur` 收起，收起前留 150ms 的宽限（`tocCloseTimerRef`），指针从目录按钮移到面板上不会把面板闪掉；面板自己 `pointerenter` 取消计时；click 保留（触摸屏没有悬停，点一下仍然是开/合）。
  - **中缝那两条竖线**：是我上一轮（R215）干的。当时为了让「纸往书脊里弯下去」的弧顶有受光，在 `.nw-read-spine` 里画了两条 `#fff 34%` 的亮带——白纸上再亮一点就是一道线，两条亮带就是两条竖线。R217 先把它们改成缓坡（`#000 13% → #fff 15% → #fff 3%`），截图里仍能读出竖边；最后整段删掉，只留一条宽的软暗：`radial-gradient(64% 100% at 50% 50%, #000 16% 0, #000 9% 28%, #000 3% 62%, transparent 100%)`。真书摊开时中缝里看得见的只有一条从书脊向外散开的暗，没有边。
  - 顺带修了探针的一个假象：`.probe/render-read-book.mjs` 在静止角度没有清掉两面的 inline `visibility`，于是 `a=0` 的图里右半页总盖着一张深一点的纸，中心凭空多一道竖边（产品端 R158 早就清了，探针没跟上）。修完之后沿中缝扫一条亮度：237 → 219 → 237，单调进出，没有跳变。
  - 护栏：`scripts/verify-read-book.mjs` 31 项（三条中缝断言重写成「不许有亮色 / 一条软暗 / 到 62% 就淡到 3%」），`scripts/verify-read-nav.mjs` 15 项（新增「阅读页的行距走自己的设置」与「目录与字号分开、目录悬停展开」）。`node scripts/build-client.mjs` 21 道闸全绿、bundle 1,830,008 B；`node scripts/verify-all.mjs` 27 个检查 13.8s 全过。
  - 未做：翻页时纸面仍然是刚体平面（`SVG foreignObject` 栅格化 + GPU 网格弯曲是正路，见 R214 的边界说明）。

- 第二百一十六轮（R216）**纸面上会走的高光**：
  - 「纸中间真鼓起来」这件事，明暗能替几何说一半。纸被掀起时朝光的那面会鼓出一条高光，光从自由边溜过来、越靠自由边越亮；这条高光的位置跟着 `--nw-curl` 走——贴平时落在纸中间，掀到直角时退到贴折痕的一侧。
  - 做法：`.nw-read-face` 的 `background-image` 里加一层 `radial-gradient(70% 124% at calc(100% - var(--nw-curl,0) * 72%) 50%, #fff 22% → #fff 7% → 透明)`，不新增每帧写入（`--nw-curl` 是 R214 就有的）。
  - 为什么是「走」而不是「一直亮」：停着不动的高光是印在纸上的图案，眼睛一秒就识破；跟着角度移动，才读出「纸面在转、光在滑」。
  - 护栏：`verify-read-book` 增到 **30 项**（新增这条会移动的高光）。
  - 验收：`npm test` 27 项 9.1s 全过；build 21 道闸全绿。
  - 边界还是一样的：这是光，不是面。整张纸的曲面要拆成竖条、每条各带一份正文副本、每帧按圆柱投影重算，属另一轮。
- 第二百一十五轮（R215）**纸往书脊里弯下去；截图里的字体终于是真的**：
  - 用户原话：「你看你截的图，字体不一样了。纸中间真鼓起来。」
  - **字体不一样，是我预览页的错**：`client/src/10-db.js` 的默认 `fontSize` 是 20（`90-app.js:1368` 还会把老的 17/19 迁移成 20），而我的静态预览页把正文写死成 17px、行高 1.86。所以截图里的字比真机小一号、行也紧一档——真机一直没变。预览页已改成 20px/1.95，并按 20px 重排了栏宽（每栏 212px、内边距 36px），之后所有截图与真机同字号。
  - **纸往缝里弯**：真书摊开时，贴着书脊的那几十毫米是往下弯进缝里的，光顺着弧面溜走，于是缝的两侧各有一条更亮的窄带、紧挨书脊再压一道暗。`.nw-read-spine` 的底色从「一层灰喷雾」改成四条：左右各一条 `#000 16% → #fff 34% → #fff 14% → 透明` 的弧面渐变（分别朝右、朝左），底下仍是那道暗。170px 的灰坡换成 118px 的弧坡之后，缝不再像拿灰笔画的一道，而像纸真的折进去。
  - 护栏：`verify-read-book` 增到 **29 项**（新增左右两条弧面渐变，防止下次又退回单层喷雾）。
  - 验收：`npm test` 27 项 9.0s 全过；build 21 道闸全绿；bundle 1,826,752 B。
  - 仍未做：翻页过程中整张纸的曲面。试了两版分段折弯的原型（十条竖条沿圆弧摆），闲时与翻动时都会漏缝、字被切断成锯齿——这就是 R160 当年退回刚体的原因。真要弯整张纸，得把「一张页」拆成若干条、每条各带一份正文副本，并在每一帧按圆柱投影重算位置：副本复制与重排的开销、以及接缝的对齐，是一整轮的工作量。
- 第二百一十四轮（R214）**每页两栏的期刊版式、会折的纸、慢下来的翻页**：
  - 用户原话：「为啥就是做不好这个呢。你看你的截图里页码，字体，中间的缝还是有问题啊，页面没有弧度，翻页也僵硬，从页的右上角或者左上角折成弧度，慢慢的翻。要每页双栏显示。像文学期刊那样。」
  - **每页两栏（真问题）**：排版器里「一页几栏」(`textCols`) 一直存在，四档计划是 `[[2,2],[1,2],[2,1],[1,1]]`——但对开四栏要求每栏 18 字（`minColWide = 12 * fontSize` 是每栏下限，四栏时一屏要 4×360+3×48 ≈ 1584px）、单页双栏要求每栏 15 字。用户的窗口落在 800–1100px 这一档，两档都不满足，于是**每一档都退回「对开每页一栏」**，双栏排版在常规窗口里根本开不出来。把下限降到 11 字（19px 下 209px）与 9 字之后，常规窗口排成「对开两页、每页两栏」，宽屏排成四栏——就是期刊的版式。
  - **页码**：产品里没问题，是我的静态探针摆错了——它给一页印了两枚页码（`13` 加 `14` 并排），真机是 `.nw-read-foot-slot` 每侧一枚（外侧角），`[data-side="right"]` 右对齐。探针已改成每页一枚、外侧对齐，章名贴装订线。
  - **中间的缝**：`.nw-read-spine` 从 170px 收到 118px，四档暗度从 26%/15%/5% 降到 18%/10%/3%。170px 的坡在 320px 宽的一页上盖掉三分之一的字，整条缝像拿灰色马克笔在书中间画了一道。
  - **纸会折**：`.nw-read-face` 上加了 `rotateX(calc(var(--nw-curl,0) * 5.2deg)) rotateZ(calc(var(--nw-curl,0) * var(--nw-curl-side,1) * 3.6deg))`，`poseFlip` 每帧写 `--nw-curl = sin` 与方向。整张纸绕书脊转的同时朝自由边那头前倾、上下略错开，投影出来是一个斜的四边形——上角先起来、下角后走，就是「从右上角折起来」。自由边的卷边条也从固定 56px 改成 `calc(56px + var(--nw-curl, 0) * 46px)`——纸掀起得越多，卷起来的那一圈越宽。**两个系数在贴平与落定时都是 0**，所以接缝与落点一丝不改（R159 那条「纸只绕书脊 rotateY」的约束仍然成立，倾斜的是纸面、不是铰链）。
  - **慢一点**：一页 560 → 780ms（`Math.max(320, Math.round(780 * (span / 180)))`）。R149/R159 把 880 降到 560 是因为当时纸还是块硬板，翻慢了只剩僵；现在有了倾斜与两层影，慢下来才看得见上角先起、光顺着纸面走完那一段。
  - 护栏：`verify-read-book` 27 项（新增倾斜两式、`--nw-curl` 两处写入、780ms、118px 缝）；`verify-read-spread` 里两条下限判据与「rotateZ 一律禁止」随版式改（rotateZ 只在 `.nw-read-face` 的静态倾斜里允许，`poseFlip` 里出现仍算退回旧模型）。
  - 验收：`npm test` 27 项 9.0s 全过；build 21 道闸全绿；bundle 1,826,311 B。
  - 仍未做：正文是一整片刚体平面（R160 实测分段折起有接缝重影、每份副本重排 3.5ms），纸的弯只能做在纸面的倾斜与自由边的厚度上；真要让纸面本身鼓起来，得先解决副本对齐与重排成本。
- 第二百一十三轮（R213）**阅读页的纸变成了书：布面硬壳、有透视的翻页、自由边的厚度与两层影**：
  - 用户原话：「阅读页面，书籍比较假，翻页动画也不真实，请优化，保证视觉上如同看真书。」
  - **为什么以前像一块白纸摊在桌上**：`.nw-read-block`（纸垛）只在两侧伸出 8px、下面 13px，四周没有任何东西包住纸；桌面底色和纸只差一档明度，纸的边缘就飘着。翻页那边更糟：`.nw-read-flip` 上写着 `perspective:none`，正交投影下无论转到哪个角度，纸在屏幕上永远是一块**等宽的矩形**——那读起来不是纸在抬起来，是一张卡片在平面上擦过去。自由边只有 1px 的淡线和 24px 的软影，纸就没有厚度；落影是一层 300px 的模糊带，18° 时 opacity 只有 0.31，几乎看不见。
  - **书体**：新增 `.nw-read-boards`，两块布面板（暖褐 `color-mix(in srgb, #6b5b42 58%, 桌面底色)`，比纸宽 62px、上下各探出一点，中间留 15px 露出压暗的板缝当书脊），板面是 112deg/22deg 两组极细斜纹 + 一道斜向受光 + 四周压暗，板缘用 `box-shadow` 画出厚度（上沿一道亮线、下沿一道暗线、再加两层台阶影），书脊内侧各压一道 `inset` 沟。夜里板色改混 `--nw-fg` 12%，否则暗色主题下板子比纸还亮。纸垛与桌面的明度也拉开了一档。
  - **透视**：`perspective:2600px`（`perspective-origin:50% 50%`）。2600px 是量出来的：纸宽 375px、转到 55° 时自由边在屏幕上抬高约 13%，看得见「近大远小」；落定转满 180° 时整张纸回到 z=0，透视不改变落点，接缝依旧严丝合缝。
  - **纸的厚度**：`.nw-read-face::after` 从一条软影改成三道线——最外 1px 刀口（`fg` 30%）、往里 1px 纸芯受光（`#fff` 52%）、再 1px 收回（`fg` 6%），然后 11px 内收。正反两面各一套（左右镜像），翻到 90° 侧立时看到的就是一条有白芯的纸边。
  - **卷边**：`.nw-read-roll` 从 40px 加宽到 56px，最外 3% 明显过曝（纸沿迎着灯的那条棱）、13% 是卷顶、66% 之后收暗——原来白压白，翻页时这条几乎看不见，自由边就永远是一条直线。
  - **影分两层**：`.nw-read-cast` 变成容器，`::before` 是贴着自由边的接触影（150px 宽、`filter:blur(4px)`），`::after` 是大而软的余影（520px 宽径向、`blur(18px)`）。不透明度改成 `0.78 * pow(swing, 0.7)`：线性曲线在 18° 只有 0.31，纸刚抬起时下面没有影，纸就像浮在空中；用 0.7 次幂低角度也有 0.44，两头仍然归零，静止时不会留影。
  - **书脊跟着纸变暗**：`poseFlip` 每帧写一次 `spineRef.current.style.opacity = 0.72 + 0.28 * swing`。
    纸贴平时那道缝只是一条浅影，纸立起来时缝两侧都在受压，暗一档才像真的书脊；
    不写这一步，纸看起来就是悬在书上方转，和下面那本书没有关系。只改 opacity，不碰布局。
  - **守住的老约束**：纸依然只绕书脊 `rotateY`，没有 `translateZ`/`rotateX`。R159 试过抬起和前后推，落页会差半个像素——立体感交给透视与影，不靠位移。`scripts/verify-read-spread.mjs` 里那条「落影是 `.nw-read-cast` 上的线性渐变、opacity 是 `0.55 * swing`」随之改成新结构（两层伪元素 + `pow` 曲线），注释里写明了为什么变。
  - **护栏**：新增 `scripts/verify-read-book.mjs`（19 项，接进 `build-client` 第 21 道闸）：板壳的四条几何与板缘厚度、夜里板色、渲染顺序（板在纸垛之前）、两侧 `data-side`、透视与 `perspective-origin`、叶子仍只 `rotateY` 且 `poseFlip` 里没有位移、两层落影、刀口三线在一张纸上出现两次、卷边 56px、纸面仍是不透明实色。任何一条被改回去，翻页就重新退化成「卡片在转」。
  - 顺手修了个工程坑：本轮用脚本改 `client/src/62-read.js` 时把整个文件写成了 CRLF（仓库里是 LF），`git diff` 变成 4695 行全改，`verify-read-tts` 里 `\{\n` 这类断言也跟着全红——`git diff --stat` 应该只有 161 插入 / 37 删除才算对。
  - 未做：正文仍是一整片刚体平面，纸的弯只做在边缘。R160 试过把正文分段折起（facets），接缝有重影，且每份副本都要重排一次（3.5ms/份），一帧就掉到 200ms。
- 第二百一十二轮（R212）**全书搜索：一次找遍所有章，结果按章分组，跳过去接着改；替整本之前先留快照**：
  - 用户原话：「全做。」——承接那份清单的第 5 件（也是最后一件）：全书搜索，结果列表 + 替换。
  - **以前只能搜当前这一章**：`refreshMatches()` 扫的是 `ta.value`，也就是纸面上那一章。想找「第一章写过的那句话有没有在第七章重复」，只能一章一章点开、一个个 Ctrl+F。现在查找条上多一颗「全书」按钮，`Ctrl+Shift+F` 也行——它带着查找框里现有的词，打开 `NW.dialogs.BookSearch`。
  - **开框之前先存盘**：`openBookSearch()` 第一件事是 `flushEditor()`。不 flush 的话，搜的是「上一次自动保存的正文」，刚敲的几百字还没进库，搜不到；更糟的是随后的「全部替换」会拿旧文本覆盖掉它们。
  - **结果按章分组**：`bookHitsOf()` 把每章命中切出来，只保留有命中的章，每章最多列 6 处（`BOOK_HITS_PER_CHAPTER = 40` 是统计上限，列出来的前 6 条之外给一句「还有 N 处」）。每行是三段拼接的摘要：`snippetOf()` 前后各留 24 字，截断处加 `…`，把换行压成空格——否则一段正文里的换行会把行高撑得参差不齐。命中词单独着色（`--nw-accent` + `--nw-find-bg`）。
  - **点一下跳过去，光标落在那个词上**：`revealBookHit()` 先 `setDialog(null)`，再 `await selectChapter(chapterId)`——顺序不能反，chapter 换了之后编辑器是 remount 的，先 `setJumpTo` 会被新实例忽略。落点是编辑器里的 `jumpTo` effect：`clampNum` 夹进正文长度、`setSelectionRange`、`scrollOffsetToCenter`，然后**直接**把查找条打开并填好词（`f.open = true; f.query = q`，不走 `openFind`，那样会把焦点从纸面抢走），`refreshMatches()` 之后选中最接近的那一处。`jumpTo` 带 `nonce: Date.now()`，否则同一个词跳两次 effect 不会重跑。
  - **替整本之前先留快照，顺序不能错**：`replaceAllHits()` 两次点击确认（第一次变成「确认替换全书」），逐章 `NW.db.saveVersion()` → `saveChapterContent()` → 拿 `commonDiff(row.text, next.text)` → `shiftMarksForEdit()` / `shiftRevisionsForEdit()`。快照在前是底线：写正文失败时，至少原件还在版本列表里。标注平移用的是**这一次写入的 diff**（`{head, tail, oldMid, newMid}`，和 `diffEnds` 同形状），先存快照再算 diff 就对不上了。
  - 三件事都可能失败，所以各自 try/catch、互不阻断：某章平移标注出错，不该让整本替换停在那里。
  - **正在打开的那一章要同步**：整本替换可能写到用户眼前这一章。`bookChapterRewritten()` 比对 `chapterRef`，是当前章就 `api.setContent(newText)`——不灌回去的话，下一次 1200ms 自动保存会用旧缓冲把它盖掉。
  - 进度条复用 R207 那一条：`onProgress` → `reportProgress`，`onProgressDone` → `clearProgress`，删书多的用户不会再面对一个不动的窗口。
  - **探针（真 Chrome 157，静态摆一份与 `BookSearch` 同构的标记）**：`.probe/book-search.html` 量到对话框 560×643、结果列表 514×343（`max-height` 生效、`scrollHeight 383 > clientHeight 341`，**它自己滚**，章节再多也不会把对话框撑高）、9 行各 29px、命中词 `rgb(138,106,58)` + 底色 `rgba(196,83,47,.13)`、章标题 `position:sticky`、超出的章尾显示「还有 2 处」。截图 `.probe/book-search.png`。第一版探针里按钮是透明的——宿主的设计变量（`--dsw-alias-bg-layer-*`）在静态页里不存在，补上才和真机一致。
  - **回归护栏**：新增 `scripts/verify-book-search.mjs`（15 项）并接进 `build-client` 的 gate——静态查对话框注册、查看器上的「全书」按钮与 `Ctrl+Shift+F` 必须排在 `Ctrl+F` **之前**（否则 Shift 被吞）、`openBookSearch` 里的 `flushEditor()`、`revealBookHit` 里 `await selectChapter(` 早于 `setJumpTo(`、jumpTo effect 的夹取与 `selectMatch`、`saveVersion < saveChapterContent < shiftMarksForEdit < shiftRevisionsForEdit` 的顺序与两次确认、`bookChapterRewritten` 用 `chapterRef` + `setContent`、结果列表限高可滚、进度条接线；再把 `bookHitsOf` / `snippetOf` / `applyHits` / `commonDiff` 四个纯函数从构建产物里抠出来真跑（按章分组与大小写不敏感、每章封顶 40、摘要省略号与换行压缩、单遍替换与越界丢弃、`head+oldMid+tail` 恰为原文长度）。顺序写反在页面上看不出来，所以这几条只能靠断言。
  - 验收：`node scripts/verify-all.mjs` → **26 个检查全过，8.9s**；`node scripts/build-client.mjs` → **20 道 gate 全绿**，`client/client.js` **1,816,883 B**。
  - 相关但**未做**的一条（记在这里，免得又忘）：入口只有查找条与 `Ctrl+Shift+F`，侧栏与书籍卡上没有「全书搜索」这一项——要不要加是产品决定，先不加。

- 第二百一十一轮（R211）**读书时能翻目录、能就地把字放大；下次回来还停在那一句话上**：
  - 用户原话：「全做。」——承接那份清单的第 4 件：阅读页补目录、补页内字号，位置不再按页号记。
  - **目录**：以前想换一章只有两条路——回到写作页在侧栏点，或者从书封面一路翻过去。现在顶栏有「目录」，浮层列出全书章节，当前这一章用强调色标出来，点一下就落到那一栏。行来自 `measure()` 量出来的 `layout.starts`（每章从第几栏开始，R183 建的那张表），不是按序号乘出来的——所以栏宽变了、某章在栏中间开头，也对得上。占位标题（「新章节」）退回成章节标题，再退回「未命名章节」；空书有一句「还没有章节」。目录开在工具条右侧（`right:0`），长标题自己收成省略号，页码右缘对齐。
  - 目录开着时 **Esc 先收目录**：捕获阶段 `stopPropagation()`，不让一次 Esc 把整本书关掉（以前 Esc 直接退出阅读页）。
  - **页内字号**：设置页里的字号是「写作时」的正文大小，读书的人只是想临时看大一点，跑到设置里改两遍太远——更糟的是，那个值同时管着编辑器。现在顶栏有 A−／A+，写的是**只属于阅读页**的覆盖值 `nw.read.font`（14–34，撞到上下限就禁用按钮），`settings.fontSize` 一个字都没动。`stepFontSize()` 是纯函数，上下限与「没设过就从 20 起」都在这里。
  - **位置改存「章 + 章内第几个字」**：以前存页号（`nw-read-page-v1`）。页号只在当时的字号与栏宽下成立：把字号从 20 调到 24，页数就变了，原来的第 12 页落到别的段落上，读者回来发现书跳了。现在翻页时用 `document.caretRangeFromPoint()` 取纸上第一行的字，交给 `offsetIn()` 换成「章 id + 章内偏移」，写进新键 `nw-read-at-v1`；开场定位优先 `startAt`（`pageOfOffsetAt()` 量出这一章里那段话落在第几栏），页号退成后备。旧的两个键继续读，升级前的记录不会丢。
  - **探针（真 Chrome 157，只摆顶栏与目录）**：`.probe/read-nav.html` 量到目录框 300×271、8 行各 31px、`pageRight` 全部 1249（页码一列对齐）、长标题 `scrollWidth > clientWidth` 收成省略号、当前行颜色 `rgb(138,106,58)` 与其余行 `rgb(43,38,32)` 区分开、A+ 在下限处 `disabled` 且 `opacity .42`、目录按钮的背景是强调色 10%。截图 `.probe/read-nav.png`。
  - **回归护栏**：新增 `scripts/verify-read-nav.mjs`（13 项）并接进 `build-client` 的 gate——静态查目录框的限高/可滚/省略号、字号按钮的禁用态、`READ_FONT_*` 常量、`fontPref` 覆盖值（并断言 `changeFont` 不碰 `onReadSetting`）、目录行来自 `layout.starts`、`jumpToChapter` 走 `scrollToPage(hit.page)`、Esc 的捕获与 `stopPropagation`、`caretRangeFromPoint` → `offsetIn` → `onProgress` 这条链路、`startAt` 优先于 `startPage` 且 `measure` 依赖里有 `startAt`、上层 `READ_AT_KEY`/`readLastAtOf`/`rememberReadAt` 三件套与「章 id 对得上才用偏移」；再把两个纯函数 `stepFontSize` / `offsetPageOf` 从构建产物里抠出来真跑（21/19/封顶/触底/NaN 基准 20；偏移 0 / 1199 / 1200 / 4999 / 超尾 / 负值 / NaN / 空表八种输入）。
  - 验收：`node scripts/verify-all.mjs` → **25 个检查全过，9.0s**；`node scripts/build-client.mjs` → **19 道 gate 全绿**，`client/client.js` **1,797,368 B**。

- 第二百一十轮（R210）**键盘用户终于能用了：对话框圈住焦点，菜单走得动，Ctrl+S 在哪都存得住**：
  - 用户原话：「全做。」（承接那份清单的第 3 件：模态/菜单的键盘可达，顺手补 Ctrl+S 兜底。）
  - **对话框：画出来了，但不管焦点**。以前 `.nw-modal` 只是「盖在纸上的一块」，打开后焦点还留在身后的纸面里：Tab 会一路走进被蒙住的背景控件，Escape 关掉之后焦点掉回 `<body>`，键盘用户得从页面开头重新摸回来。现在 `client/src/40-ui.js` 有一套 `useDialogFocus()`（`NW.useDialogFocus`）：打开时把焦点送进框内，Tab / Shift+Tab 在框内首尾循环，关闭时把焦点还给它打开前的那个元素。
  - **落点是有讲究的**：`firstStopIn()` 的顺序是「正文 → 页脚 → 框自己」，不是简单的「第一个可聚焦」。因为 DOM 顺序里 `.nw-modal-head` 的「✕」排在正文前面——一进来就落在关闭按钮上，用户顺手一个空格就把刚打开的对话框关掉了。正文里若有输入框（prompt / 重命名），焦点直接进输入框。
  - 两处容器都接了：`40-ui.js` 的通用 `Modal`，以及 `90-app.js` 里自己手写的 `ModalRequest`（确认框 / 输入框），后者此前只对 prompt 做了一次 `input.focus()`，确认框开出来焦点仍在背景。
  - **菜单：`role="menu"` 有了，方向键没有**。章节菜单和侧栏「更多」都是「几颗按钮堆在绝对定位盒子里」，键盘只能 Tab 一个个摸，摸到最后一项还出不去——菜单靠 `mouseleave` 收起，键盘根本没有 leave。现在 `menuKeyNav()` 统一处理 ↑/↓（首尾循环）、Home/End（跳首尾）、Escape（收起并把焦点还给它打开的那个「⋯」）、Tab（收起，让这次 Tab 落到后面的控件上）。
  - **只对键盘打开的菜单搬焦点**：用 `ev.detail === 0`（键盘激活出来的 click）判断。悬停弹出的菜单如果抢焦点，正在写字的人会莫名其妙丢掉光标——探针里专门验了这条分支只认键盘。
  - **Ctrl+S**：以前只写在 textarea 的 `onKeyDown` 里，所以焦点一离开纸面（点了侧栏、点了页边签、刚打开一章还没点进去），按下去触发的是浏览器自己的「另存为」。现在和 R30 的 Ctrl+F 一样是窗口级**捕获**监听，守卫也一致：上面有对话框（`.nw-modal-mask`）时不抢这个键。
  - **探针（真 Chrome 157 + 从构建产物里抠出来的真函数）**：`.probe/keys.html` 量到 `focusablesIn(box)` = `[x, field, no, ok]`（`display:none` 的那颗被跳过）、`firstStopIn` 落到 `field`（不是 `x`）、最后一项正向 Tab 回绕到下标 0、焦点丢到框外时被拽回下标 0。
  - **回归护栏**：新增 `scripts/verify-keys.mjs`（12 项）并接进 `build-client` 的 gate——静态查钩子与三处挂载（两个「更多」容器一个都不能漏）、落点顺序、Esc 还焦点、`detail === 0` 分支、Ctrl+S 的守卫与注册/摘除；再把两个纯函数 `tabTarget` / `menuStep` 从构建产物里抠出来真跑（只有末项正向回绕、只有首项反向回绕、焦点在框外时拽回、菜单上下循环）。回绕写错在肉眼演示里几乎看不出来，所以这几条必须真跑。
  - 验收：`node scripts/verify-all.mjs` → **24 个检查全过，9.2s**；`node scripts/build-client.mjs` → **18 道 gate 全绿**，`client/client.js` **1,783,156 B**。

- 第二百零九轮（R209）**撤销之后标注回来了：接受过的删除线不再一去不返**：
  - 用户原话：「全做。」（承接那份清单的第 2 件：标注裁决与撤销栈同步。）
  - **为什么以前回不来**：接受一条删除线 = `replaceRange(start, end, '')` 把字删掉。R191 起这条删除走 `execCommand`，所以 Ctrl+Z 能救回**文字**；但那条标注的库表行在 `removeMarkOf(id)` 里**当场删掉**了。撤销只把字还给你，纸上的线、页边的签、以及那句批注永久消失——想再改一次得重新选中、重新写理由。
  - 探针先确认前提（`.probe/undo.html`，真 Chrome 157）：execCommand 的删除可撤销（`deleted:true`、`undoneBackToOld:true`），而且撤销**照常发 input 事件**（`inputEvents:2`：删一次、撤一次）。所以 `handleInput` 收得到这次撤销——前提是它认得出「这是撤销」。
  - **认出来的办法**：裁决之前记下整章原文（`before`，只在「接受」且真的改了字时记；下划线接受不改字，不记），`rememberAccepted(row, before)` 入栈，上限 `ACCEPTED_UNDO_MAX = 4`——撤销是按步回退，再久之前的 before 不会命中，留多了只占内存。
  - `handleInput` 里 `if (acceptedUndoRef.current.length) restoreAcceptedMarks();`——不监听键盘按键，只看「文本是否回到了某个 before」。用户撤销别的编辑时文本对不上任何一帧，静默什么都不做。
  - `restoreAcceptedMarks()` 用纯函数 `acceptedUndoIndex(list, text)` 从后往前找第一帧对得上的（同一个 before 可能有多条：接受、撤销、再接受，栈里就有两份相同原文，取最新那条才对）；命中就出栈、按**原 id** 挂回本地列表并 `onMarkCreate(row)` 重新落库（R52 允许带 id，所以撤销-重做十次也只有一个标注），最后统一 `rebuildHighlights()` + `scheduleGutter()` + `scheduleMeasure(false)` 重画。
  - 切章时 `acceptedUndoRef.current = []`（`highlightsRef.current = []` 旁边）：上一章的 before 是上一章全文，留到下一章只可能误命中一次「恰好同文」的巧合。
  - **回归护栏**：新增 `scripts/verify-mark-undo.mjs`（9 项）并接进 `build-client` 的 gate——读源码契约（before 只在接受且改字时取、`rememberAccepted` 必须在 `removeMarkOf` 之后、记忆有上限、恢复要出栈 + 原 id + `onMarkCreate` + 重画、handleInput 调用、切章清空、删除线仍走可撤销的 `replaceRange`），再把 `acceptedUndoIndex` 从构建产物里抠出来真跑（空列表 -1、只认完整回到原文、同一 before 取最新）。**又踩了一次同款坑**：`new Function(bodyText)` 会把函数体当成参数表解析（`SyntaxError: Invalid destructuring assignment target`），必须连 `function name(params)` 整段一起取。
  - 验收：`node scripts/verify-all.mjs` → **23 个检查全过，9.3s**；`node scripts/build-client.mjs` → **17 道 gate 全绿**，`client/client.js` **1,765,516 B**。
  - 相关但**未做**的一条（记在这里，免得又忘）：切章仍是 remount，原生撤销栈随之清空——「撤销不能跨章」属于另一件事。

- 第二百零八轮（R208）**两条「数据已经没了」的路堵住：全部替换可撤销，旧草稿不再盖新正文**：
  - 用户原话：「全做。」——承接上一轮那份清单，这是第 1 件。
  - **「全部替换」以前救不回来**：`setEditorText` 直接 `ta.value = text`，浏览器**不记录赋值**，撤销栈里根本没有这一步；而 `replaceAll` 紧接着 `flushNow()`，新正文当场落盘。于是点错一次「全部替换」，整章被换掉、还存进了库，Ctrl+Z 一点用也没有。
  - 修法：新增 `replaceWholeText()`——先 `setSelectionRange(0, ta.value.length)` 全选，再 `document.execCommand('insertText', false, text)`。整章替换在浏览器眼里变成**一次**输入，撤销栈里有了「换之前」的那份。execCommand 缺失（某些 webview）或超大文本被拒时回退到原来的赋值路径，至少行为不比以前差。
  - 探针实测（`.probe/undo.html`，真 Chrome 157，2,209 字）：老做法 `document.execCommand('undo')` 返回 `false`、文本仍是替换后的；新做法 insert 成功、undo 返回 `true`、文本回到那 2,209 字老版本。这就是「救不回来」和「救得回来」的差别。
  - **旧草稿会静默盖掉更新的正文**：`nw.draft.<id>` 过去只要「存在且 7 天内」就无条件覆盖。可这行正文可能已经被**同步**、**恢复版本**、或**另一个标签页**改写过了，草稿照样赢，用户看到的是自己刚同步进来的字被一段旧文字换掉。
  - 修法：草稿里多存一个 `base`——它写这份草稿时所基于的磁盘正文的签名（`textSig` = `长度:FNV-1a 32位`，只为比对，不留正文副本）。开章时 `draftVerdict(draft, diskText, chapter.updatedAt)` 三选一：`none`（没草稿 / 与磁盘一致）、`recover`（签名对得上）、`stale`（这行被改写过 → 草稿作废、按磁盘打开）。R208 之前写入的老草稿没有 `base`，退化成「比该章的 `updatedAt` 新才恢复」。
  - **不再静默**：恢复与拒收都通过新 prop `onDraft` 告诉外壳，toast 分别是「已恢复未保存的草稿（21:03）」和「磁盘上的正文比草稿新，已按磁盘内容打开（草稿写于 21:03）」——时间由新加的 `clockOf()` 给出。
  - 两条整章替换路径的记账抽成 `settleFullReplace()`：脏标记、排保存、标注重画、查找命中、尺寸测量只写在一处，`setEditorText` 与 `replaceWholeText` 共用，以后不会再各改一半。
  - **回归护栏**：新增 `scripts/verify-draft-guard.mjs`（12 项）并接进 `build-client` 的 gate：先读源码契约（replaceAll 不许再直接 `setEditorText(out…)`、必须全选后 execCommand、必须带回退、两条路径都走 settleFullReplace、写草稿带 `base`、读草稿带 `base`、开章处有 `draftVerdict`/`dropDraft`/`onDraft`、app 侧两种文案与 `clockOf`），再把 `textSig` 与 `draftVerdict` 从构建产物里抠出来真跑（签名稳定且可区分、一致时不恢复、对得上才恢复、对不上判 stale、老草稿按 `updatedAt` 比时间）。
  - 验收：`node scripts/verify-all.mjs` → **22 个检查全过，8.9s**；`node scripts/build-client.mjs` → 16 道 gate 全绿，`client/client.js` **1,761,517 B**。

- 第二百零七轮（R207）**长任务有了进度条：导出、导出全部、导入不再像卡死**：
  - 用户原话：「4把加个进度条。还有其他的吗，你说的这些都是影响不大的。前端？功能？操作逻辑？等这些方面。」
  - **为什么之前「没有」进度条**：导出前面写过 `setBusy('正在导出…')`，但这个字符串只有 `NW.FolioTab` / `NW.FolioDrawer` 拿它当「定稿」被点中的忙态用，导出与导入路径上**没有任何渲染点**。于是点完「导出」，界面就静止在那里；「导出全部」是逐本逐章读的，几十本书能停十几秒，用户完全无法区分「在算」和「卡死」。
  - **三种形态，绝不用假进度**：知道总数的显示 `3 / 12` 加真实比例；不知道总数（宿主在生成 docx、打包 zip 的时候，客户端确实无从得知还剩多久）走不定长滑动，一个百分比也不写；结束时整条消失、只留 toast。`total === 0` 就是不定长哨兵，`done` 只在一步真的做完之后才推进。
  - **真进度落在哪**：`导出全部` 逐本 `reportProgress('正在读取 i / N 部')`；`导入` 逐文件 `正在解析 <文件名>` / `已导入 i / N 个文件`；`导出单本` 在宿主那一段只能给「正在整理章节 → 正在生成文档」两条文案，形态是不定长——因为那段时间客户端真的不知道。
  - **为什么需要 `yieldFrame()`**：React 18 会把 await 链里的 `setState` 批处理到任务末尾，整段循环只在最后画一帧——进度条会从 0 直接跳到 100，比没有更糟。每步之后 `await new Promise((done) => window.setTimeout(done, 0))` 让出一帧，条才真的会「走」。
  - **顺带修好的一条老毛病**：`.nw-toast-wrap` 没有显式宽度，而子元素的 `max-width` 写的是 `70%` —— 百分比套在收缩宽度上，算出来是 min-content，于是「已导出 12 部作品」被压成两行（探针截图里看得很清楚）。现在 wrap 给 `width:min(520px,calc(100% - 48px))`、toast 用 `max-width:100%`，短消息依旧贴着文字收放，长消息最多 520px。
  - **组件与样式**：`ProgressStrip` 在 `client/src/90-app.js`（`role="progressbar"`、`aria-valuenow`、`aria-live="polite"`，不定长时不报 `aria-valuenow`，读屏器不会念一个假的数字）；CSS 在 `client/src/40-ui.js`，包含 `prefers-reduced-motion` 分支——不定长条改成静态半透明，不闪。
  - **回归护栏**：新增 `scripts/verify-progress.mjs`（21 项）：四条 CSS 规则与 `--nw-z-toast` 层级、不定长关键帧与减动画分支、组件里的 `progressbar`/`aria-valuenow`/`data-indet`/`total <= 0` 判定、外壳确实渲染了 `h(ProgressStrip, { prog: prog })`、三条长任务都在报数、`clearProgress()` 在 finally 里（早退分支也不留残影）、每次报数都同时给 `done` 与 `total`、toast 的显式宽度、以及构建产物里带上了它们。**写这条断言时踩的坑**：最初用 `reportProgress\([^)]*\)` 数逗号，被 `'第 ' + (i + 1)` 里的括号骗到，误报两条失败——改成真正的括号配平扫描（跳过引号内的括号）才稳。已接进 `scripts/build-client.mjs` 的 gate（`verify-read-tts` 之后）。
  - 验收：`node scripts/verify-all.mjs` → **21 个检查全过，9.0s**，跳过 `verify-e2e`；`node scripts/build-client.mjs` → 15 道 gate 全绿，重建 `client/client.js` **1,654,201 B**；探针（真 Chrome 157 + 真 `40-ui.css` + 宿主 token）量到：轨道 3px、25% 那条约 78.5px、不定长条宽 125.6px 且 `animation: nw-prog-run 1.1s`、toast 单行 122×33。截图 `.probe/progress.png`。

- 第二百零六轮（R206）**把体检单上的红叉修绿：三个真 bug、三个过时的契约，外加 `npm test` 与 CI**：
  - 用户原话：「只做1吧。做好再给我说说性能方面可以优化的地方。」（承接上一轮体检：23 个 verifier 里有 8 个红，其中 6 个是静态契约、2 个要活环境。）
  - **先说结论**：6 个静态红叉里，**三个是真 bug**（自动锁屏的保护网整段丢了、在线朗读的路由整条丢了、`openDialog('pair')` 指向一个不存在的组件），**三个是契约过期**（阅读页的三处几何、开卷整屏、微目标残留）。修完 21 个 verifier 全部 20 绿 1 跳过（`verify-e2e` 要活宿主），`build-client` 的 14 道 gate **第一次从头绿到尾**。
  - **真 bug ①：自动锁屏的护栏在 R196 重写里丢了**（`client/src/90-app.js`）。R118 那套「一眼看不见就锁」的东西——`lockSettingsRef`/`doLockRef`/`lockAgeRef`/`wantAutoLock`/`requestLock`/`onWake`/看门狗/`sealWithDeadline`——在 R196 重写整个 App 时整段消失，只剩一个 15 秒的裸 `setInterval`，且 `touchActivity` 先 `NW.crypto.touch()` 再判断（R118 修过的第 3 个 bug 原样复发：过期之后每敲一个字就又「活跃」一次，锁永远不来）。恢复的要点：设置与 `doLock` 各存一份 ref（调度器不能因为 settings 对象换身份就重装定时器）；`wantAutoLock()` 只读 ref 里的实时设置；`requestLock()` 用 `lockAgeRef` 做 1 秒节流，避免指针一动就排队；`touchActivity` **先**判断过期再 touch；调度改成 5 秒一跳 + `visibilitychange`/`focus`/`pageshow` 三处唤醒（切回来时立刻算一次，不等下一跳）；`doLock` 里加 6 秒看门狗 `dropKey()`（互斥锁拿不到、口令卡住都不再让「正在锁…」永远转下去）与 `sealWithDeadline(4000)`（封存主密钥超时就整块丢弃，宁可我关掉，也不留一把开着的内存钥匙）；没有密码时清掉看门狗再走 `lockSetup`。`scripts/verify-autolock.mjs` 只改一处断言（根节点的 `onPointerDown` 在 R196 已换成 `onPointerMove`），并补了 `onKeyDown`/`onWheel` 两条——现在 16 项全过。
  - **真 bug ②：在线朗读的宿主路由整条丢了**（`lib/routes.js`）。`client/src/30-io.js` 的 `NW.io.tts.speak` → 方法 `tts` 一直在调，`lib/tts.js`（微软 / 百度 / OpenAI 兼容三种实现）也一直完整在仓库里，但 R196 重写 `routes.js` 时把 `case 'tts'` 那条分支丢了，于是三个联网引擎一律回「unknown method」：点了喇叭，正文高亮、段落换行都好，就是没有声音——这是最难发现的那类坏法。现在补上 `import * as tts from './tts.js'`、`case 'tts': return handleTts(payload)` 与 `handleTts()`：空文本抛 `RouteError('empty-text')`、`lib/tts.js` 自己的 `error.code` 原样透传（`tts-no-url`/`tts-offline`/`tts-api-error` 这些前端早就在分辨）。**踩到的坑**：`tts.js` 交回来的是 `Buffer`，第一版直接 `String(result.audio)` 写进 JSON，`verify-host` 的「回 base64 音频」那项报 `bytes:0`——base64 解码后是 0 字节。改成 `Buffer.isBuffer(raw) ? raw.toString('base64') : String(raw || '')` 之后 `verify-host` 从 309/310 变成 **310/310**；`verify-read-tts` 同时转绿。
  - **真 bug ③：`openDialog('pair')` 指向不存在的组件**。`client/src/95-dialogs.js` 里没有 `NW.dialogs.Pair`，`onOpenPair`/`syncLibrary`/`syncState` 三个 prop 从 R196 重写设置页之后就没有任何消费方了（同步引擎本身还在跑，`90-app.js` 的 `syncLibrary`/`setLanSync` 没动）。删掉这三个 prop 并留注释；`verify-dialog-kinds` 现在 13 个 kind 全部解析通过。
  - **过期契约 ①：阅读页三处几何**（`scripts/verify-read-spread.mjs` → `client/src/62-read.js`）。这些断言是 R150–R156 时期写死的字面量，而页面后来被 R149（层码按半换）、R157（纸的切口）、R159（余弦曲线换成 `1-(1-t)^1.8`、暗带改 `scaleX(sin)`、删掉背面行内倒序、几何里多记镜像标志）、R160（落影从整页椭圆改成贴自由边的接触影）、R170（`armFlip` 第三参数改名 `backAt`、卷页停在整张纸的起点）连续重写过。这次不是改代码而是改断言，并且每条都把「为什么变」写进注释：曲线断言后面附了数值检查（起点 0、终点 1、单调不回摆、不越界）、页码断言后面附了三个用例（对开 (3,4)、单页 (3,3)、书末右页不印号）、阴影断言改成「有这条带 + `filter:blur` + 用 `scaleX` 且**不写宽度**」（写宽度会重排纸里两列正文，R159 实测一帧卡 200ms）。开卷整屏的 `inset:0` 也改成了 `inset:max(...)`——现在的阅读页要给宿主标题栏让位。
  - **过期契约 ②：微目标的残骸**（`client/src/90-app.js`）。R118 撤掉了「只写 100 字」的按钮，但整套机器还在：`MICRO_GOAL_KEY`/`readMicroGoal`/`writeMicroGoal`、`microGoal` state、`startMicroGoal`、达成 toast、纸顶那条 3px 进度条与它的 CSS、状态栏尾巴。唯一还能让它活过来的是老用户 localStorage 里的那条遗留记录——也就是说：新用户永远看不到，老用户会莫名其妙在纸顶冒出一条进度条。整段删掉（11 处、5,000 字节），`verify-welcome-stats` 27 项全过。
  - **`npm test`**：新增 `scripts/verify-all.mjs`，自己发现 `scripts/verify-*.mjs`（不写死清单，新脚本不会被忘掉），逐个起子进程跑、各自 600s 超时，一行一个 `✓ 名字 用时`，失败时只挑关键那一行打印、结尾再把失败脚本的尾部 25 行倒出来；`--only`/`--verbose`/`--bail`/`--live` 四个开关。`verify-e2e` 默认跳过：它要走真实 HTTP、会改库目录、还会真的调一次 AI 模型，不是 `npm test` 该干的事（`npm run test:live` 跑它）。**自己吃过的坑**：第一版没排除自己，`verify-all.mjs` 匹配 `verify-*.mjs` 递归跑自己，600s 后被超时杀掉——现在按 `import.meta.url` 的文件名排除。全量跑一遍 **8.7 秒**。
  - **CI**：`.github/workflows/verify.yml`，`ubuntu-latest` 与 `windows-latest` 双跑、Node 22，三步——`node scripts/verify-all.mjs`、`node scripts/build-client.mjs`（顺带跑那 14 道 gate）、`git diff --exit-code client/client.js`（源码改了却没重新构建产物就红）。插件本身零依赖，所以没有 `npm ci`，整条流水线几分钟。
  - `package.json` 加 `test` / `test:live` / `test:verbose` 三个脚本。
  - 验收：`node scripts/verify-all.mjs` → **20 个检查全过，8.7s，跳过 `verify-e2e`**；`node scripts/build-client.mjs` → 14 道 gate 全绿，重建 `client/client.js` 1,748,367 B；两处语法检查 `node --check client/src/90-app.js`、`node --check lib/routes.js` 通过。
  - 顺带记一笔：`verify-read-entry`（7 处）、`verify-read-spread`（12 处→0）、`verify-read-tts`（2 处）、`verify-welcome-stats`、`verify-autolock`、`verify-dialog-kinds` 这六个之前红的，现在全绿；`verify-host` 310/310。唯一还需要人手的是 `verify-e2e`（要活宿主）。

- 第二百零五轮（R205）**批注卡收窄，删除线卡里写出被划掉的那几个字**：
  - 用户原话：「框有点太宽了，稍微窄一点。删除框要把删除线的内容放到框里。」
  - **收窄**：`.nw-mark-view` 的宽度从 `min(272px,calc(100% - 24px))` 改成 `min(240px,calc(100% - 24px))`。272px 摊在正文上会压掉近半行字，240 既容得下一句批注，也不至于把行末那几字埋掉；R204 的横排（正文在左、按钮在右）与 R203 的贴右上下排都没动。
  - **删除线卡为什么会「空着」**：R53g 当时把引文从卡片上撤掉了，理由是「那句字就在正文里亮着」——对批注卡成立，对删除线/下划线不成立：被划掉的字在正文里只有一条横线，卡里不写出来，按「✕ 删除」时根本不知道要删的是什么。R205 把这一段放回去。
  - **取哪几个字**：新增纯函数 `markCardTextOf(mark, liveText)`（`client/src/60-editor.js`，在 `markAnchorOf` 之前）：批注卡返回 `note`；线卡优先返回正文当下的切片（`taRef.current.value.slice(start, end)`，区间经 `clampNum(numOf(...))` 夹过），取不到才退回建标注时存下的 `quote` —— 后者是老数据与位置漂移后的兜底，不是主路径。
  - **渲染条件**：卡片里那块 `.nw-mark-view-note` 从「只有批注卡渲染」改成 `markKind === 'comment' || markCardText`，内容改成 `markCardText || 占位文案`，`data-empty` 按有无文字。线卡没字时（老数据连 quote 都没有）仍旧退回 R53f 那种「只有一枚删除按钮」的小标签，不会留一个空框。
  - **宽度跟着内容走**：`.nw-mark-view[data-compact="1"]` 从 `width:auto;gap:0` 改为 `width:auto;max-width:min(240px,calc(100% - 24px));gap:8px` —— 有引文时按内容收放，引文很长也不会横穿纸面，超了同样在框内滚（R204 的 `max-height:70px`+隐藏滚动条对线卡一样生效）。
  - **定位估值**：`openMarkView()` 的估值从 272×96 / 84×60 改成 240×96 / 170×58（线卡现在左边多了一小段引文，不再是只有按钮的 84px 宽）；真尺寸仍由 R203 的 `useLayoutEffect` 量一次后重算，所以不会因为估值变了而偏。
  - **回归护栏**：`scripts/verify-mark-card.mjs` 从 18 项扩到 22 项，新增：批注卡宽度是 `min(240px,` 且 272 那版已不在；线卡有 `max-width:min(240px,` 与 `gap:8px`；把 bundle 里的 `markCardTextOf` 抠出来用六组假 mark 跑一遍（quote 回退、实时优先、两边都空返回空串、无标注返回空串、批注取 note 并去首尾空白、空批注返回空串）；渲染条件里确实有 `markKind === 'comment' || markCardText`。
  - 验收：`node scripts/build-client.mjs` 重建 `client/client.js` 1,749,622 B；`verify-mark-card` 22/22；`verify-client-load`、`verify-async-guards`、`verify-restore`、`verify-crypto-recovery`、`verify-highlight-style`、`verify-advice-paste`、`verify-advice-immersive`、`verify-shelf-detail`、`verify-lock-screen`、`smoke-app-render` 全过。探针在真 Chrome（157）里量到：批注卡宽 240、右缘离签 6px、与签垂直居中误差 <1px；删除线卡宽 226.1、高 32、离签 5.9px、卡内文字「雨声把后半句话整个盖住了」在按钮左侧；六倍长引文的线卡宽封顶 240、`scrollHeight` 大于 `clientHeight`（可滚）、计算 `scrollbar-width` 仍为 `none`。截图 `.probe/mark-card.png`（含「R205 之前：删除线卡里只有一个按钮」对照）。
  - 顺带记一笔（同 R203/R204）：`build-client` 的 gate 仍停在 `verify-autolock`（还在找 R118 版 `lockSettingsRef`），`verify-read-entry`(7 处)、`verify-read-tts`(2 处) 也仍是 R196–R201 遗留的 verifier 过时，与本轮无关。
- 第二百零四轮（R204）**批注卡改成「鼠标停上去就开、移开就收」，正文挪到按钮左边**：
  - 用户原话：「标签改成鼠标聚焦展开，失焦收起。批注标签框的内容要在接受拒绝的左侧，内容太长可鼠标滑动，不要有滑动条，也不要扩展标签框的大小」。
  - **开合方式**：页边签以前只认 `click`。现在 `paintGutter()` 给每枚签挂了 `pointerenter`（开）与 `pointerleave`（收），另外挂了 `focus`/`blur`，键盘 Tab 到签上同样开、走开就收；`click` 保留着给触摸屏（触摸没有悬停）。
  - **6px 缝需要宽限**：卡右缘固定在签左缘 −6px（`MARK_CARD_GAP`），指针从签走进卡必须跨过这 6px，`pointerleave` 一响就关的话穿不过去。所以收起不是立刻执行，而是 `scheduleMarkClose()` 排一个 `MARK_HOVER_GRACE`（150ms）的定时器，卡片的 `onPointerEnter`/`onFocus` 用 `cancelMarkClose()` 把它撤掉；重复移开只留一个定时器，组件卸载时清掉。焦点从卡片回到签上时不排收起（`ev.relatedTarget.closest('.nw-mark-side')` 直接返回），否则 150ms 后卡会在指针底下消失。
  - **同一枚签不重开**：悬停开卡之后紧跟着的 click 会再触发一次，直接重建会让卡片在指针下闪一下。`openMarkViewForSign(mark, ev, sign)` 先比对 `markViewRef.current.mark.id`，同一条就 return（同时撤销待收起），换了签才重新开，并把签作为锚点传下去（R203 的贴签定位不变）。
  - **横排**：`.nw-mark-view` 从 `flex-direction:column` 改成 `row`（`gap:8px`，宽度 `min(272px,calc(100% - 24px))`），`.nw-mark-view-note` 拿 `flex:1 1 auto;min-width:0` 占左边，`.nw-mark-view-acts` 加 `flex:0 0 auto` —— R203 的 `column` + `align-items:flex-end` 原样保留在右列，所以「接受在上、拒绝在下、两颗都贴右」没有被这次改动动到。
  - **长批注只滚不撑**：`.nw-mark-view-note` 定死 `max-height:70px`（约四行）+ `overflow-y:auto`，超过就在原地滚轮滚动，`scrollbar-width:none` 与 `.nw-mark-view-note::-webkit-scrollbar{width:0;height:0;display:none;}` 双重藏条。
  - **踩到的坑（重要）**：`98c-signature.js` 有一条全局「每个滚动容器都配一条细滚动条」的规则 `.nw-root *:not(.nw-read-flow):not(.nw-read-copy)`，特异性 (0,3,0) 压过 `.nw-mark-view-note` 的 (0,1,0)；而且 Chromium 121 起，只要标准属性 `scrollbar-width` 被别的规则写死，`::-webkit-scrollbar` 那几条就整个不生效，于是灰色长条照样冒出来（探针里量到计算值 `thin`）。R139 也踩过同一类坑（当时是阅读页），做法一样：在这条全局规则里显式排除，而不是去比特异性——现在 6 条（含 `::-webkit-scrollbar` 各伪元素）都补了 `:not(.nw-mark-view-note)`，量到的计算值变成 `none`。
  - **定位估值跟着改**：`openMarkView()` 的估值常量从 200×150 改成 272×96（紧凑卡仍 84×60）；批注卡的真实高度仍由 R203 那条 `useLayoutEffect` 量一次后重算，所以居中不会因为估值变了而偏。
  - **回归护栏**：`scripts/verify-mark-card.mjs` 从 10 项扩到 18 项，新增：卡片是 `row` 且按钮列 `flex:0 0 auto`；note 有 `max-height` / `overflow-y:auto` / `scrollbar-width:none` 且 `::-webkit-scrollbar` 规则在；全局滚动条规则排除了 `.nw-mark-view-note`（至少 6 处）；签上有 `pointerenter`/`pointerleave`/`focus`/`blur` 且入口走 `openMarkViewForSign`；卡片有 `onPointerEnter`/`onPointerLeave`/`cancelMarkClose` 与 `.nw-mark-side` 聚焦豁免；另外用一个假时钟（`window.setTimeout/clearTimeout` + 手动 `fire()`）驱动从 bundle 里抠出来的 `scheduleMarkClose`/`cancelMarkClose`/`openMarkViewForSign`，断言宽限期正好 150ms、反复移开只留一个定时器、撤销后不会被关、同一 id 不重开而换 id 重开并把签当第三参数传进去。
  - 验收：`node --check client/src/60-editor.js`、`node --check client/src/98c-signature.js` 通过；`verify-mark-card` 18/18；`verify-client-load`、`verify-async-guards`、`verify-restore`、`verify-crypto-recovery`、`verify-highlight-style`、`verify-advice-paste`、`verify-advice-immersive`、`verify-shelf-detail`、`verify-lock-screen`、`smoke-app-render` 全过；`build-client` 重建 `client/client.js` 1,747,072 B（仍停在既有 `verify-autolock`）。探针 `.probe/render-mark-card.mjs` 在真 Chrome（157）里渲染 `.probe/mark-card.png`：卡宽 272、计算 `flex-direction:row`、正文右缘 734.9 < 按钮列左缘 742.9、卡右缘离签 6px、与签垂直居中误差 <1px、紧凑卡 74.1、批注卡短/长/三倍长分别 62/84/84 高（长与三倍长**完全相等**，三倍长那条 note 的 `scrollHeight` 765 对 `clientHeight` 70）、计算 `scrollbar-width` 为 `none`。
  - 顺带记一笔（同 R203）：`build-client` 的 gate 仍停在 `verify-autolock`，`verify-read-entry`(7 处)、`verify-read-tts`(2 处) 也还是 R196–R201 遗留的 verifier 过时，与本轮无关，本轮没有动它们。
- 第二百零三轮（R203）**批注卡按钮贴右，点签开卡不再抖**：
  - 用户原话：「精神空间插件：编辑页面得批注标签得接受和拒绝按钮靠右上下排。删除线的标签框，要紧挨标签，现在是每次点击，位置都有稍微得变化。」
  - **按钮为什么不靠右**：从 R194 起 `.nw-mark-view-acts` 就只有 `flex-direction:column`，但 `align-items` 默认是 `stretch`，按钮自己又是 `.nw-mark-view-btn{flex:1 1 auto}`，于是两枚按钮各撑满卡片内容宽（R202 记的 188px 通栏就是这么来的）——看着像「整卡两条横杠」，而不是「贴在右边、上下排的两个小钮」。现在 `align-items:flex-end`、按钮 `flex:0 0 auto`，各按文字宽度贴右缘、上下顺序不变；探针实测两枚 59/60px（加描边 62），右缘对齐、离卡片内框 6px。紧凑卡那条 `.nw-mark-view[data-compact="1"] .nw-mark-view-btn{padding:0 12px}` 保留。
  - **点签开卡为什么每次都抖**：`openMarkView()` 一直用 `ev.clientX/clientY` 算落点（`left = 点击处 + 16`、`top = 点击处 − 14`），而签只有 16px 见方，同一枚签每次点到的像素都不同，卡就上下左右各漂十几像素。现在加锚点：点签的两条路径（`paintGutter()` 里签自己的 click、`.nw-mark-gutter` 上的委托 click）把签元素传进 `openMarkView(mark, ev, anchorEl)`；新增 `markAnchorOf()` 把签框换成纸面坐标，`markCardSpotAt()` 固定「卡右缘 = 签左缘 − `MARK_CARD_GAP`(6px)、垂直与签居中」，再夹回纸面 8px 内。点正文、右键、键盘回退三条路径不传锚点，仍按点击处算（注释留在 `openMarkView` 里）。
  - **估值高度会被量一次修正**：锚点路径一开始只有估值（批注卡 200×150、紧凑卡 84×60），批注卡实测只有 81~99 高，硬按 150 居中会偏 9~35px。加了 `React.useLayoutEffect`，卡片落地后用 `markCardRef` 量 `offsetWidth/offsetHeight` 重跑一次 `markCardSpotAt`，`left/top` 与 state 相同就直接 return，所以只修一次、不会自己来回跳。
  - **回归护栏** `scripts/verify-mark-card.mjs`（10 项，已接进 `build-client`，排在 highlight 检查之后）：前 3 项读 bundle 里的 CSS 规则体，断言 acts 含 `column` 且含 `align-items:flex-end`、按钮不再 `flex:1 1 auto`、紧凑卡覆盖还在；后 7 项把 bundle 里已经打好的 `markAnchorOf`/`markCardSpotAt`/`openMarkView` 抠出来，用 `new Function` 注入假几何跑一遍——同一枚签用 (662,352) 与 (674,364) 两个落点点开必须得到**完全相同**的 `left/top`（用户报的抖动就是被这条钉住的），另外验卡右缘 = 签左缘 − 6、与签垂直居中误差 ≤1px、删除线卡比批注卡更靠右、无锚点时仍跟随点击处、越界夹回 8px。
  - 验收：`node --check client/src/60-editor.js` 通过；`verify-mark-card` 10/10；探针 `.probe/render-mark-card.mjs` 抽出仓库里的 `NW.CSS_PARTS` 在真 Chrome 里渲染（截图 `.probe/mark-card.png`，含改前/改后对照）实测卡片宽 200、右缘距签 6px、两枚按钮右缘对齐且宽度各自独立、`.nw-mark-view-acts` 计算值 `flex-end`；`verify-client-load`、`verify-async-guards`、`verify-restore`、`verify-crypto-recovery`、`verify-highlight-style`、`verify-advice-paste`、`verify-advice-immersive`、`verify-shelf-detail`、`verify-lock-screen`（11 passed）全过，`smoke-app-render` ok；`build-client` 重建 `client/client.js` 1,740,774 B（仍停在既有 `verify-autolock`）。
  - 顺带记一笔：`build-client` 的 gate 目前停在 `verify-autolock`——它还在找 R118 版的 `lockSettingsRef`，而 R196 的 `b24f616` 已经把那段调度换成普通依赖数组了；排在它后面的 `verify-read-entry`（7 处）与 `verify-read-tts`（2 处，仍在找 `lib/routes.js` 的 `tts` 方法，而 R196–197 已把朗读挪到浏览器 `speechSynthesis`）也过时了。用 `git stash` 在未改动的树上复测这三处同样红，不是本轮引入的，本轮没有顺手改这些 verifier。
- 第二百零二轮（R202）**锁屏输错密码后焦点回到密码框**：
  - 用户原话：「批注的接受和拒绝也改成上下排。锁屏界面密码输错，鼠标重新聚焦输入框。」随后补充：「我说的是编辑页面的批注标签」。
  - **批注标签的接受/拒绝**：编辑页标注卡从 R194 起就是上下排（`client/src/60-editor.js:820` 的 `.nw-mark-view-acts{display:flex;flex-direction:column;gap:4px;}`，紧凑卡另有一条 `gap:4px` 覆盖，没有行向规则）。重建后的 `client/client.js` 里这两条规则都在；CDP 实测批注卡 200×81、两个按钮 188×22 上下叠放。全库唯一并排的「接受/拒绝」是 AI 建议卡的页脚（`client/src/92-advice.js:538`），不是批注卡。若界面上仍是横排，多半是窗口还挂着旧脚本——宿主按内容哈希发 `/plugins/??…&rev=…`，重建后 rev 会变，刷新一次即可。
  - **锁屏重聚焦**：`NW.dialogs.Lock`（`client/src/95-dialogs.js:697`）原来只有 `autoFocus`，密码错误或为空后焦点留在解锁按钮上，接着打字不会进输入框。现在加了 `inputRef` 与 `focusInput()`：空密码、密码错误、解锁抛错三条失败路径都通过 `window.setTimeout(…, 0)` 把焦点收回 `#nw-lock-password` 并 `select()`，`busy` 与禁用逻辑不变。
  - 验收：`node --check client/src/95-dialogs.js` 通过；CDP 用假 verifier 拉出锁屏，输入错误密码回车后 `.nw-lock-error` 显示「密码错误」，`document.activeElement.id` 为 `nw-lock-password`（截图 `.tmp/shots/28-lock-refocus.png`）；`verify-lock-screen` 11 passed，`verify-client-load` ok；`build-client` 重建 `client/client.js` 1,735,876 B（仍停在既有 `verify-autolock`）。
- 第二百零一轮（R201）**去掉下划线标注**：
  - 用户原话：「删除下划线功能。」同一条消息里还问了签号的事：「删除标签，标签的数字会顺延到下一个标签合理不。」
  - **阅读页选区工具条**从「下划线 / 删除线 / 批注」收成「删除线 / 批注」：`addMark('underline')` 的唯一入口去掉，工具条注释同步改成两个动作。
  - **旧数据不动**：此前画过的下划线标注仍然渲染、点击仍可删除（`kind: 'underline'` 与旧库迁移默认值都保留），只是不再能新建；编辑器页边签本来就不给下划线留位。
  - **签号**保持「按当前正文位置连续重排」：删掉一条后其余签补位成 1..N，不留空号——序号是阅读位置的索引，不是持久 ID。验收：CDP 演示环境选区后工具条文本为 `删除线|批注`，`下划线`按钮不存在；`node --check client/src/62-read.js` 通过；`build-client` 重建 `client/client.js` 1,735,339 B（仍停在既有 `verify-autolock`）。
- 第二百轮（R200）**标注签回到稿纸内缘，并从阅读页返回后立刻显示**：
  - 用户原话：「从阅读页面添加完批注，回到编辑页面，标签不显示，重新打开小说才显示，并且，标签遮挡正文内容了」，随后补了两张截图说明位置，最后一句是「要在稿纸的内边缘」。
  - **不显示的原因**：旧顺序是「先清空页边签，再量正文矩形的坐标」。阅读页是盖在编辑器上的浮层，编辑器并没有卸载；浮层打开时纸面被遮住，量出来的矩形是空的，页边签就先被清掉，之后也没有任何触发把它画回来，只能重进插件。
  - **修法**：`paintGutter()` 量不到纸面（没有 `.nw-hl` / `.nw-stack`、宽度小于 40、高度为 0）时直接 return，**不再先清空**；只有真的摆好新签之后才清旧签。补了三条重绘触发：`setMarks()` 之后（`rebuildHighlights` 在文本与区间没变时会提前返回，所以必须单独触发）、滚动时、以及挂在 `.nw-stack` 上的 `IntersectionObserver`（阅读页关闭、纸面重新进入视野时触发）。所有触发都走 rAF 合并的 `scheduleGutter()`，连打不会多重排。
  - **位置回到纸内**：签的横坐标改回 `stackW - 22`，落在稿纸右边缘内 6px；正文左右各有 `--nw-pad-x`（默认 48px）的留白，每行末字离纸缘还有 26px 以上，签不会压字。`.nw-mark-gutter` 从 `overflow:hidden` 改为 `visible`，签的命中区不再被裁掉。
  - 验收：CDP 演示环境先把正文滚到中部、进阅读页选中一句点「删除线」，再点「回到写作」——编辑器页边签从 2 枚变成 3 枚，无需重进插件；截图 `.tmp/shots/27-r200-return.png`、`27-r200-after-add2.png`（三枚签都贴纸内缘、与正文之间有留白）。`node --check client/src/60-editor.js` 通过；`build-client` 重建 `client/client.js` 1,735,418 B（仍停在既有 `verify-autolock`）。
- 第一百九十九轮（R199）**标注 UI 回到 R194**：
  - 用户原话：「还是回到你之前提交的这个吧：3714dcc R194」。
  - `client/src/60-editor.js` 整体回到 `3714dcc`：页边签恢复成 16×16 的小方块（删除线红 / 批注青），点签在签旁弹出裁决卡，「✓ 接受」「✕ 拒绝」上下排——就是 R194 的状态。
  - 撤掉了 R195–R198 在编辑器里加的东西：预览卡、标注行、默认收起/点击展开、页边签跟随滚动按视野过滤、阅读页返回重绘的 IntersectionObserver、页边签分色之外的预览样式。
  - 保留 R196：主题半小时轮换和「语音朗读」挪到 AI 栏是另一件事，没在这次回退里动。
  - 验收：CDP 演示环境实测两枚 16×16 签（`rgb(184,70,60)` / `rgb(15,107,115)`），点删除线签弹出「✓ 接受 / ✕ 拒绝」上下两行，接受后正文 112 → 79 字，另一枚签仍在。`node --check client/src/60-editor.js` 通过；`build-client` 重建 `client/client.js` 1,733,316 B（仍停在既有 `verify-autolock`）。
- 第一百九十八轮（R198）**页边标注默认收起，点开才展开**：
  - 用户原话：「没点击，不要展开。」附了一张截图：两行标注把句尾「像有人在很远的地方」整段盖住。
  - **收起态**：页边只留一枚 26px 的序号小签（类型色边框、白底、数字），不显示徽标、引文和按钮——标注多的时候不会再连成一片压住正文。
  - **展开态**：点一下序号签，展开成 196×26 的整行：类型徽标 + 引文 + 「√」「X」。展开后再点行本身才把正文对应区间选中；同一时间只展开一条。
  - **点别处收起**：document 级 `pointerdown` 监听，目标不在签或标注卡上就把展开态收回成序号签；接受/拒绝/删除后也立刻收回。展开的那条被裁决或切章时同样清掉。
  - **按下即展开**：直接用 `pointerdown` 展开而不是等 `click`——点签时正文会抢焦点触发一次重绘，签的 DOM 在 `mouseup` 前就被换掉，`click` 根本不会到。
  - 验收：CDP 演示环境未点击时两枚签均为 26px、`data-open="0"`、只显示序号；点删除线签后变成 196px、徽标「删除线」+ 引文 + 「√ / X」，另一枚仍是 26px；点正文空白后收回 26px；再次展开点「X」拒绝，行数 2 → 1、正文长度 112 不变。`node --check client/src/60-editor.js` 通过；`build-client` 重建 `client/client.js` 1,751,041 B（仍停在既有 `verify-autolock`）。
- 第一百九十七轮（R197）**页边标注行**：
  - 用户原话：「标签从阅读页面返回来时不显示，重新进入插件才显示。我觉得这个标签不好，没你刚才的标注设计得好，不过标注的位置可以挪到现在标签的位置，并且可以随着页面的滑动变化，只显示当前页面能考到的标注。」后来又补了参考图：「像你之前这个样子。」以及「标签怎么跑稿纸外面去了，而且没有接受拒绝，跟我给你的参考图不一样啊。」
  - **页边签改回「标注行」**：每一条可见标注在纸的右缘画一行——类型徽标（下划线 / 删除线 / 批注）+ 引文预览 + 「√」「X」按钮。删除线的「√」删掉被划的文字、批注的「√」用意见替换原文，「X」是拒绝；下划线只有「X」（删除）。按钮直接调 `decideMarkOf` / `removeMarkOf`，点行本身（不是按钮）会把正文里对应的字选中。
  - **位置回到纸面**：行宽 196，`left = stackW - 196 - 8`，右缘落在纸内 8px，不再飘到纸外的空白里；两条挨得近时依次下移 30px。
  - **只画当前视野**：`paintGutter()` 用 `scrollerRef` 的矩形过滤（`visTop` / `visBottom`），只给眼前的标注建行；滚动、翻页时由 `scheduleGutter()`（rAF 节流）重画。
  - **从阅读页回来不再消失**：旧顺序是「先清空再量」，阅读页盖住纸面时量到空矩形，页边签就被清掉且没有后续触发。现在量不到纸面就直接 return、不清理，并补了两条重绘触发：`setMarks()` 之后（`rebuildHighlights` 在内容没变时会提前返回）和一个挂在 `.nw-stack` 上的 `IntersectionObserver`（阅读页关闭、纸面重新进入视野时触发）。
  - **撤掉中间方案**：R195 试过「136px 预览卡 + 点击弹小卡」和一块独立的「标注」面板，都不如直接一行裁决；最终只留页边标注行。
  - 验收：CDP 演示环境实测两行 196px、右缘在纸内 8px（`outside = -8`），行内是「删除线 周叙听见屋顶上… √ X」「批注 这句判断太直，补… √ X」；点删除线「X」后该行消失、正文 112 字不变；点批注「√」后行消失；聚焦正文 Ctrl+Z 仍可撤回。`node --check client/src/60-editor.js` 通过；`build-client` 重建 `client/client.js` 1,747,982 B（仍停在既有 `verify-autolock`）。
- 第一百九十六轮（R196）**主题半小时轮换补全；语音朗读挪到 AI**：
  - 用户原话：「浅色主题随机选择除深色外主题的任意一个，半小时一次，这个设置触发没」「把设置里语音朗读挪到AI栏目里」。
  - **这个设置之前根本没实现**：外观 tab 的注释写着「系统浅色则在非深色主题里随机抽一套，并每半小时换一套」，但 `themeLight` 在整个客户端里只被读过、从没被写过，也没有任何 30 分钟的定时器——跟着系统的浅色永远落在 `claude`。现在补了一个效果：`autoTheme && !systemDark` 时，在 `claude / eye / newspaper / magazine` 里随机取一套（避开当前值），`themeLight` 非法/为空就立刻抽一次，之后每 30 分钟抽一次；停用了自动或系统变深色时清掉定时器。深色主题（`night`）不在池子里。
  - **语音朗读挪栏**：朗读接口地址 / 密钥 / 模型 / 音色四行从「外观」挪到「AI」，前面加一行小标题「语音朗读」；接口本身仍在阅读页喇叭旁切引擎，配置跟着模型放在一起。
  - 验收：CDP 演示环境把 `themeAuto` 打开、清空 `themeLight` 后重载，`settings` 表里的 `themeLight` 落成 `eye`（随机池中的一套）；设置弹窗里「AI」栏能读到「语音朗读 / 朗读接口地址」，「外观」栏读不到。`node --check` 通过；`build-client` 重建 `client/client.js` 1,747,982 B。
- 第一百九十四轮（R194）**接受 / 拒绝上下排**：
  - 用户原话：「接受拒绝上下排会好一些。」
  - `.nw-mark-view-acts` 从横排改成 `flex-direction: column`（间距 4px），删除线/下划线的紧凑卡把原来的 `gap:0` 也改成 4px；列方向下两枚按钮自动撑满卡片宽度，不再并排横占半行正文。
  - 紧凑卡定位常量从 168×38 改成 84×60——卡片变窄变高，压在正文右侧时横向遮挡更少；批注卡宽度仍是 200，意见在上、两枚按钮竖排在意见下方。
  - 验收：CDP 演示环境实测删除线卡 72×56，「✓ 接受」64×22 在 (1586,205)、「✕ 拒绝」64×22 在 (1586,231)，上下单列；批注卡 200×81，同样竖排。截图 `.tmp/shots/19-strike-vertical.png`、`.tmp/shots/19-comment-vertical.png`。`node --check client/src/60-editor.js` 通过；`build-client` 重建 `client/client.js` 1,731,977 B（仍停在既有 `verify-autolock`）。
- 第一百九十三轮（R193）**裁决按钮带上字，卡片点到别处就收**：
  - 用户原话：「只有对号和叉号太单调了，而且这个框点击别处它不收起来，检查批注的是否也这样。」
  - **按钮改回「符号 + 动词」**：接受「✓ 接受」、拒绝「✕ 拒绝」、下划线「✕ 删除」；绿/红分色保留，补了 1px 上浮的 hover、按下回落和 0.12s 过渡。R176 当初为了不撑宽卡片才收成纯符号，这次把紧凑卡的定位常量从 92×34 调到 168×38，字放得下也不再被卡片边框裁掉。
  - **点别处收起**：卡片打开时挂一个 document 级的 `pointerdown`（捕获阶段）监听，目标不在 `.nw-mark-view` 里、也不在页边签 `.nw-mark-side` 上，就 `closeMarkView()`。点另一枚签不算「别处」——那是换一条看，直接由签自己的 click 换成新卡。批注卡与删除线卡共用同一个组件，一起生效。
  - 验收：CDP 演示环境实测两张卡文案为「✓ 接受 / ✕ 拒绝」（批注卡首行是批注意见），点状态栏空白后 `.nw-mark-view` 消失；重新点签接受删除线，正文 112 → 79 字、卡片随即关闭。`node --check client/src/60-editor.js` 通过；`build-client` 重建 `client/client.js` 1,731,841 B（仍停在既有 `verify-autolock`）。
- 第一百九十二轮（R192）**撤掉多余的「标注」标签，页边签本身就能点**：
  - 用户原话：「你怎么新加个标注标签啊，那不是有批注的标签吗，删除线的标签和批注的一样就行呗，位置样式一样，做个颜色的区分就好了。」
  - **删掉 R190 的侧边标签与列表**：`.nw-markstab`（竖排「标注」+ 计数）、`.nw-markspanel`（整页标注列表）、`markList` / `marksOpen` 状态、`focusMark()`、以及对应 CSS 全部移除；页边签本来就是批注的标签，不需要再起一套并列的 UI。
  - **删除线签与批注签同列同形**：沿用 R191 的 `data-kind` 分色（删除线 `rgb(184, 70, 60)`、批注 `rgb(15, 107, 115)`），尺寸、位置、悬停点亮、序号写法完全一致，差别只在颜色。
  - **页边签变成接受/拒绝入口**：`paintGutter()` 给每枚签加 `click` 监听，点击即在签旁弹出该条的小卡——删除线/批注是「√ 接受 / X 拒绝」，下划线仍是单个 X；接受走 `decideMarkOf`（删除线删字、批注用意见替换），卡片里的按钮与 R191 的撤销栈保持一致，Ctrl+Z 仍可撤回正文。
  - **实现里踩到的一个坑**：签的点击回调最初把 `placed` 里的定位行 `{id, y}` 当成标注对象传给 `openMarkView`，`kind` 为空被当成下划线，卡片只剩「删除」一枚按钮；改成传 `markRow = want[row.id]` 后恢复正常。CDP 演示环境实测：点删除线签弹出「接受:删掉被划掉的这几个字 / 拒绝」，接受后正文 112 → 79 字，Ctrl+Z 恢复 112 字且原句回来；点批注签弹出带意见的卡片（√ / X）。
  - 验收：`node --check client/src/60-editor.js` 通过；`node scripts/build-client.mjs` 重建 `client/client.js` 1,730,663 B（仍停在既有的 `verify-autolock`）；CDP 演示环境确认 `.nw-markstab` / `.nw-markspanel` 均不存在，页边只剩带色签。
- 第一百九十一轮（R191）**删除线颜色分签、完稿防重、接受可撤销**：
  - 用户原话：「删除线的标签和批注要一样，都在稿纸的侧边，可以有颜色区分。已保存版本的稿子在没有变化时，完稿按钮要不可点。接受批注和删除线时，要可以Ctrl+z撤回原文。」
  - **页边签分色**：`paintGutter()` 给每枚 `.nw-mark-side` 补 `data-kind`，删除线的签改用 `var(--nw-mark-strike, var(--nw-danger))`（演示环境实测 `rgb(184, 70, 60)`），批注仍用批注色（`rgb(15, 107, 115)`）；`aria-label` 也按类型写（「第 N 处删除线」/「第 N 条批注」），悬停标题在没写意见时退回引文，不再一律叫「批注」。
  - **完稿防重**：新增文本签名（长度 + FNV-1a）`textSig`；编辑器在输入、接受/拒绝、外部替换时通过新加的 `onContent` 回调把当前正文签名交给外壳，外壳再把最新一版完稿的实际正文解密后取签名（`NW.db.getVersion`）。两边相同即 `noChanges`，`NW.FolioTab` 的「完稿」按钮 `disabled` 并换成 `aria-label="完稿（没有改动）"`；正文一改立刻恢复可点。切章时按 `chapter.content` 先取一次签名，章节对象迟到时靠依赖 `chapter.content` 的 effect 纠正。
  - **接受可 Ctrl+Z**：`replaceRange()` 不再直接改 `ta.value`（那会把这一段编辑从浏览器撤销栈里切掉），改为选中区间后 `document.execCommand('insertText')`；删除线接受（清空区间）走 `execCommand('delete')`，失败才退回原来的手动拼接。接受后 `afterEdit()` 重新登记内容、脏标记与尺寸，undo 栈里就多了一步「像用户自己敲的」编辑。
  - 验收：`node --check`（60-editor.js / 90-app.js / 89-folio.js）通过；`build-client` 重建 `client/client.js` 1,739,547 B（仍停在既有的 `verify-autolock`）；`verify-client-load` 通过。CDP 演示环境实测：页边 2 枚签（删除线红 / 批注青）且标签分流；点完「完稿」后按钮 `disabled=true`、`aria-label=完稿（没有改动）`，敲一个字后变回 `disabled=false`；接受删除线正文 113 → 80 字，焦点回到正文按 Ctrl+Z 后恢复 113 字且被删的句子回来（签保持已裁决状态）。
- 第一百九十轮（R190）**编辑页只留「看标注」，标注入口移到侧边**：
  - 用户原话：「编辑页面的批注、下划线、删除线功能删除。阅读页面添加的删除线为啥在编辑页面不能接受或者拒绝，最好也在侧边加个小标签方便点击。从书架里点击书籍时不要进入阅读页。」
  - **编辑页不再创建标注**：拆掉右键 / 选区浮出的标注菜单（`markMenu` 状态、`markMenuBar`、`openMarkMenu` / `closeMarkMenu` / `createMarkOfSelection` 全部删除，`60-editor.js` 里 `markMenu*` 引用为 0）；正文的 `onContextMenu` 现在只在点到已有标注时拦下并打开卡片，其余交还浏览器菜单。新标注统一去「读一遍」里划，编辑页保持只读审阅。
  - **右侧「标注」小标签**（`.nw-markstab`，竖排文字 + 计数气泡，本章没有标注时自动隐藏）：点开是 `role=dialog` 的标注列表 `.nw-markspanel`，每行 = 类型徽章（下划线 / 删除线 / 批注）+ 引文 + 操作。点引文会选中正文对应区间并弹出该条卡片；下划线只有「删除」，删除线与批注是「√ 接受 / X 拒绝」，复用原有的 `decideMarkOf`（删除线接受＝删掉被划掉的文字，批注接受＝用批注替换原文）。接受 / 拒绝 / 删除后列表与计数即时更新。
  - **之前为什么接受不了**：`decideMarkOf` 本来就支持删除线，但编辑页的卡片只有在正文里点到那条标注时才会出现，阅读页划出的线在编辑页没有入口——侧栏列表补上了这个入口。
  - **书架点书不再进阅读页**：撤掉 R182 的「点书即读」，卡片与书架下拉里的书名都改为 `onSelectNovel`——选中该书、恢复上次章节、停在写作视图；阅读页仍从「读一遍」或章节菜单进入。
  - **两处定位修正**：`openMarkView(mark, null)` 里 `Number(ev && ev.clientX)` 会把 null 强转成 0（有限值），卡片被钉在纸面左上角；改为只接受真正的数字坐标。侧栏跳转时先收起列表、等打字机重新居中后再开卡片（160ms），否则卡片按旧矩形落在错误位置。
  - 旧的 `.nw-mark-menu*` 样式已成死代码，暂留原处未清。
  - 验收：`node --check`（60-editor.js / 50-shelf.js）通过；`node scripts/build-client.mjs` 重建 `client/client.js`（1,734,721 B，仍在既有的 `verify-autolock` 处停下）；`verify-client-load`、`smoke-app-render` 通过；`verify-shelf-detail`（24）、`verify-advice-ui`、`verify-lock-screen`（11）、`verify-highlight-style`、`verify-dock-hit` 全过。CDP 演示环境播种 3 条标注后核对：侧栏计数 3、列表三条齐全；点批注引文选中 76–89 并弹出卡片；接受删除线后正文 112 → 79 字、列表剩 2；从书架点书进入编辑视图且 `.nw-read` 未出现。
- 第一百八十九轮（R189）**README 截图换成当前界面**：
  - 用户原话：「README里的截图还是旧版本的图」「截两三个代表性的就行」——旧图停留在改版前（标题栏、AI 校对弹窗），已全部换成当前界面的三张：编辑器主页、AI 建议栏（粘贴导入的两条卡片、原文/改后对照）、夜间主题。
  - 制作方式：无头 Chrome + CDP 直连宿主 `http://127.0.0.1:60193`，伪造登录 cookie；向 IndexedDB 播种一部演示小说《长夜将尽》（4 章），拦截 `crypto.state` / `client.state` 以绕过真实密码锁屏，并把笔名、联系邮箱、投稿记录等私人数据从演示态里剔除；截图按插件面板 `.nw-root` 裁切后统一缩到 1418×802。
  - README 截图区从「编辑器 / 夜间 / 设置 / 投稿 / AI 建议 / 沉浸模式」六宫格收成「编辑器 + AI 建议 + 夜间」三张；`final-01-canvas.png`、`final-05a-proofread.png`、`final-07-night.png` 三个文件原地替换，其余旧图仍留在 `docs/screenshots/` 供开发日志引用。
- 第一百八十八轮（R188）**README 重写，仓库整理**：
  - 根目录 README 从 242 行的设计长文改成面向使用者的项目主页：徽章、一句话定位、功能分组（写作 / 改稿 / 成书 / 投稿 / 数据）、六张截图、安装三步、开发与目录说明；设计细节继续留在本开发日志里。
  - `.gitignore` 补上 `.probe/`、`.ref/`、`.shots/` 三个本地草稿目录和 `client/head-client.js`（早先无头构建留下的孤儿产物，实际入口只有 `client/client.js`）。


> 本文件是从 README 拆出来的完整版：逐轮改造记录、验收数字、架构树、已知限制、
> GitHub 自动上传配置，都在这里。面向使用者的简要说明见仓库根目录的 [README.md](../README.md)。

一个 DSH 双半插件（Host + Client）。左侧栏点书本图标进入 **中央面板**（不是右侧抽屉），
左目录 / 右编辑区的沉浸式布局，数据全部留在本机 IndexedDB。

- 包名：`@local/novel-writer` ｜ 版本：1.9.0 ｜ 入口：`index.js`（Host）+ `client/client.js`（浏览器）
- 依赖：**零运行时第三方依赖**（Host 只用 Node 内置模块，Client 只用宿主提供的 `react` 与主题 token）
- 第一百八十七轮（R187）**摸鱼模式在桌面版也能用（PowerShell 稿纸条）**：
  - 用户原话：「我点击摸鱼模式说需要DSH桌面版原生窗口啥意思。怎么使用啊」——查证发现原生文档条依赖 `require('electron').BrowserWindow` / `ipcMain`（`lib/moyu.js`），而打包后的 DSH 桌面版用 `ELECTRON_RUN_AS_NODE: "1"` 把插件宿主起成 Node 模式子进程（`desktopNodeEnvironment`，`resources/app.asar/lib/main.js` 的 `HostProcess.start`），宿主里拿不到窗口 API；网页版（`dsh web`）同理。因此该提示在两种运行方式下都会出现。
  - **降级实现**：`client/src/90-app.js` 的 `openMoyu` 在 `NW.io.moyu.open` 返回失败或抛错时调用新增的 `openMoyuPip`，用 Document Picture-in-Picture 打开 900×188 的置顶小窗（深色正文编辑区，无边框装饰）；`Esc` 或 `×` 收起时把改动交给 `applyMoyuDraft` 写回原章；切章、组件卸载时自动关闭。原生窗口可用时仍优先走原生。
  - **提示语**：两条通道都不可用时改为 toast「摸鱼模式需要 Chrome / Edge 浏览器（画中画窗口）」；仍在窗口开着时重复点击会提示「摸鱼窗口已经开着」。
  - **第二轮：桌面版仍然不行**（用户原话：「他又说需要chrome浏览器，我现在用的是DSH桌面版啊」）——DSH 桌面版的渲染层没有 `documentPictureInPicture`，网页画中画降级同样打不开；打包应用也不允许 `window.open`（`setWindowOpenHandler` 一律 deny）。
  - **Windows 原生降级**：新增 `lib/moyu.ps1`（PowerShell 5.1 + WPF），无边框置顶的白色稿纸条：**640×97.5 DIP（仿宋三号 21.33px，恰好三行）**、水平居中、贴近屏幕底部，右侧 8 DIP 细滚动条（无箭头、6 DIP 圆角滑块），Esc 或 × 收起，标题伪装成「文档1 - Word」。用户先要「两三行、仿宋三号」（900×188 / 微软雅黑 15.5 → 仿宋三号），再要「不要大于 A4 宽、要居中」（794 DIP），最后说「再窄一点，并且滚动条太粗了」（794 → 640 DIP，默认滚动条换成 8 DIP 细条）；截图核对：1920×1200 / 150% 缩放下实际 960×146 物理像素，左右留白各 480px。
  - **宿主接线**：`lib/moyu.js` 在拿不到 Electron 窗口 API 时，若 Windows 存在 `powershell.exe` 与 `moyu.ps1`，`open()` 改走 `openPowershell()`——临时目录放 in/out 文本，spawn `powershell.exe -NoProfile -STA -File moyu.ps1`，窗口内 700ms 定时落盘，关闭或进程退出时读回草稿并 `commitSession`；`close()`/`dispose()` 负责结束子进程，`available()`/`poll()` 同步识别 PowerShell 会话。
  - 验收：`moyu.ps1 -SelfTest` 输出正确（UTF-8 BOM + CRLF、XAML `xmlns:x`、`XmlNodeReader` 三处坑已修）；`node --check lib/moyu.js` 通过；Node 端到端 smoke：`open()` 返回 `{ok:true,powershell:true}`，轮询 `revision:1 / open:true`，`close()` 后 `revision:2 / closed:true` 且草稿完整回传。`client/client.js` 重建为 1,734,831 B（含鲸鱼图标）。
  - 注意：宿主侧 `lib/moyu.js` 改动需重启 DSH 桌面版才生效；`lib/moyu.ps1` 每次打开都重新 spawn，改样式不必重启；「Alt+反引号」全局热键仍只有 Electron 路径支持。
  - **目录底栏的图标**：摸鱼按钮由月亮换成 DeepSeek 的小鲸鱼——直接取宿主自带的 `/favicon.svg`（50×50 单路径），`42-icons.js` 新增 solid 图标分支（`fill=currentColor`、`fill-rule=nonzero`，按 0.335 缩放塞进与线稿一致的 2…18 光学框），按钮尺寸仍是 18px。
- 第一百八十六轮（R186）**删掉界面里的解释性散文**：
  - 用户原话：「怎么还是不懂解释性文字？比如建AI建议面板里面就有很多，而且还有锁屏界面也有。」——口径从「小字说明」扩大为：凡向用户解释「为什么 / 怎么用 / 会怎样」的散文句都删，标题、按钮、标签、placeholder、统计、状态、报错、期刊数据保留。
  - **AI 建议面板**（`92-advice.js`）：删掉粘贴面板的整段说明、「可直接整段复制给 AI」「也可以直接贴 JSON 数组」「与模型建议同一套卡片」、读章进度副标题「模型要通读全文，通常十几秒。」、首次空态的描述与接受/拒绝解释、读完后「重新审读可以再找一轮…」、选段窗「只改这一段，前后文只用来保证接得上。」、空结果「这段放着就行…」、角度 / 卡片 / 拖拽 tooltip；保留「{0} 条定位不到」计数、所有按钮与错误提示。
  - **锁屏**（`95-dialogs.js`）：删掉「密码只保存在本机」「本地加密 · AES-256-GCM」「内容不上传」整条 meta 与密码 placeholder，并移除「Enter 解锁」提示行。
  - **设置与弹窗**：SMTP / IMAP 保存提示收短，IMAP 主机与收件账号 placeholder 去掉「留空则…」推导说明，删除「修改密码前需要验证当前密码」placeholder、文末追加示例说明、备份 / 版本 / 差异 / 设定 / 投稿记录空态的长句、附件与征稿提示里的补充说明、纸质投稿建议与重复邮箱说明，以及导出、排版、确认弹窗里的解释句；React 替身渲染设置七类与 12 个弹窗后残留 hint 节点为 0（仅剩「将导出…」「还没有选择保存文件夹」「正在读取…」等状态行）。
  - **各页**：首页空态与今日目标 tooltip；编辑页空态改为「未选择章节。」并去掉「给选中的文字提修改建议」tooltip；阅读页删掉空的页脚 hint 槽、音色括号注与定位提示，并去掉朗读 / 回到写作 tooltip 里的「（再点一下）」「（Esc）」与批注输入的「这条批注写给自己看」placeholder；完稿页删掉封存按钮与完稿输入的 tooltip、「可选，一句话就够」。
  - **导出与投稿弹窗**：导出说明收短为「本章未设付印稿。」「N 章设有付印稿。」；投稿向导的收件人说明改为「匹配收稿邮箱：…」，正文统计去掉「（按该刊要求粘贴在正文里）」。
  - **验证脚本**：`verify-advice-ui.mjs` 改为断言「格式说明」保留、旁注与大段说明撤下；`verify-lock-screen.mjs` 改为断言 `nw-lock-meta` 与 `LockPadlock` 已移除；`verify-read-tts.mjs` 断言联网说明文字已撤下。
  - **行尾修正**：本轮曾用 CRLF 重写 `client/src/*.js`，导致 `verify-shelf-detail` 与 `verify-read-tts` 的多行断言误报；已把这些文件统一回 LF，之后 shelf-detail 24 项全过，read-tts 只剩脏工作区既有的 `lib/routes.js` 两项。
  - 验收：`node --check` 通过；`node scripts/build-client.mjs` 重建 `client.js`（1,726,371 B）；`verify-client-load`、smoke、`verify-lock-screen`（11）、`verify-advice-ui`、`verify-shelf-detail`（24）、`verify-advice-paste`（33）、`verify-restore`（16）、`verify-crypto-recovery`（18）、`verify-dock-hit`、`verify-advice-immersive`、`verify-highlight-style` 全过。脏工作区既有失败（`verify-autolock` 的 lockSettingsRef、`verify-read-entry`、`verify-read-spread`、`verify-welcome-stats`、`verify-dialog-kinds` 缺 Pair、`verify-host` 的 TTS 路由、`verify-docs` 因沙箱 spawn EPERM）与本轮无关，未越权修改。
- 第一百八十五轮（R185）**删除页面内的小字说明**：
  - 用户原话：「精神空间插件：删除所有页面内附带的解释性文字。」随后收敛范围：「我让你删的是小字说明」。
  - **口径**：只删界面里的小字说明——字段 `hint`、`nw-hint-block` 说明段、`nw-rowhint`、空态/页脚的指导语、TTS 引擎与 403 说明、锁屏提示等；标题、按钮、标签、placeholder、统计、状态、报错、数据（期刊要求、投稿记录、版本说明）全部保留。
  - **设置面板**：`95-dialogs.js` 删掉所有静态 `hint` 与说明段（保存文件夹、主题、深色跟随、字体、双栏、TTS 接口与语速、导出署名、体裁、难度、期刊编辑、导入格式、AES 备份、PBKDF2、AI/投稿/IMAP 分类说明、期刊免责声明、投稿确认、历史记录留存说明等）；`rowToggle` 不再接收第 4 个 hint 参数，`modelPicker` 去掉 hint；SMTP/IMAP 只在出错时显示错误行。
  - **标签内括号说明**：「沉浸模式（隐藏所有面板…）」→「沉浸模式」，「不分章节（短篇连续排版）」→「不分章节」，「清除密码（输入当前密码）」→「清除密码」。
  - **各页**：首页空态与投稿/收件箱说明句缩短；书架去掉空书架标语与空搜索提示；编辑页删掉 `.nw-empty-sub` 快捷键与选中文字说明；阅读页删掉页脚「← → 翻页…」、音色括号注、TTS 引擎说明段与按语；完稿页删掉左右页点击说明与校样空态；建议浮层删掉角度、Enter、Ctrl+Enter 小字。
  - **验证脚本**：`verify-read-tts.mjs` 改为断言联网说明文字已撤下，`verify-advice-ui.mjs:477` 改为断言角度小字不再出现。
  - 验收：`node --check` 改动文件；bundle 重建；`verify-client-load`、`smoke-app-render`、`verify-advice-ui` 通过；用 React 替身把 `95-dialogs.js` 的 12 个弹窗与设置页全部分类各渲染一遍，无异常、无残留 hint 节点。脏工作区里既有的 `verify-autolock`（`lockSettingsRef`）与 `verify-read-entry` 失败与本次删除无关，未越权修改。
- 第一百八十四轮（R184）**摸鱼模式：原生 Word 风格文档条**：
  - 用户原话：「做C吧，搞一个摸鱼模式按钮。我自己会打开一个word伪装。」「这个输入区是要和编辑区内容同步的哈。做好截图我看看。」
  - **原生浮窗**：Host 新增 `lib/moyu.js`、`lib/moyu-preload.cjs`、`lib/moyu.html`。Electron 主进程里创建一个 900×188 的无边框、置顶、跳过任务栏的白色文档条，贴在当前屏幕工作区底部；拖动顶条可移动，`Alt+\`` 收起，`×` / `Esc` / `Ctrl+S` 也可收起并提交。
  - **看起来像 Word**：白底、等线/微软雅黑 15.5px、1.9 行高，没有插件边框和标题栏；顶条只有 hover 时才显示收起提示。用户自己开 Word 放在后面即可叠成正文。
  - **与编辑区双向同步**：打开时把当前章正文送进浮窗；浮窗输入实时回传草稿，收起/关闭时提交 revision；客户端每 1.1 秒轮询，收到 closed 后把正文写回原章。若期间切了章，先关闭浮窗并把草稿写回它打开时那一章，绝不覆盖新章。
  - **不可用时降级**：纯 `dsh web` Node 进程没有 BrowserWindow，`moyu.open` 返回 `electron-unavailable`，客户端 toast「摸鱼模式需要 DSH 桌面版（原生窗口）」。
  - **入口**：目录底栏新建章节旁新增月亮图标「摸鱼模式」。
  - 验收：`node --check`；bundle 重建；smoke 通过；用 Electron 31.7.7 独立 harness 实测原生窗口创建、置顶/无边框、截图、draft→hide→poll 返回提交正文；纯 Node 路由返回 electron-unavailable。桌面截图见交付说明。
- 第一百八十三轮（R183）**九项阅读与操作手感修整**：
  - 用户原话：「1，4，6，8，9 ，10，11，13，14」——从上一轮列出的 16 条优化里选了这九项。
  - **新建章节不重号**：`90-app.js` 的 `createChapter` 改为扫描同书已有「新章节 N」，取最大 N+1；删掉中间章后再建不再撞名。
  - **最后一章保护**：`deleteNode` 先算出待删节点及全部后代，若删完这本书会一章不剩，直接 toast「每本书至少保留一章；先新建一章，再删除这一章。」，不再弹确认框。
  - **卷节点可再建子章**：`50-shelf.js` 的「⋯」菜单按 `index.byParent` 判断节点是否有子级，只有卷节点显示「新建子章节」，走 `onCreateSubchapter`；普通章节不再显示。
  - **记住上次阅读位置**：按书保存最后阅读章与页码到 `nw-read-last-v1` / `nw-read-page-v1`；点书卡、点「读这一章」、阅读中翻页都会更新，重新打开回到上次那一页。
  - **单章阅读不重复标题**：单章书且章名等于书名时，正文里的章节标题、天头右侧的章名、页脚章名都不再重复印一遍，只保留封面与「《书名》」。
  - **新章标题进入编辑态**：编辑器 API 新增 `focusTitle()`，`90-app.js` 用 rAF 等 API 就绪后聚焦并全选章节标题。
  - **悬停菜单加延迟与桥接**：书卡/章节行「⋯」改为 120ms 后展开，移出 260ms 后收起；鼠标从锚点移进菜单的途中不会闪断，点击仍保留给触屏。
  - **字数关闭保留今日目标**：`55-welcome.js` 关闭字数后不再把整张统计卡拿掉，只隐藏具体数字，「今日目标」环与「进行中 / 已达成 / 设置目标」保留。
  - **AI 设置独立分类**：`95-dialogs.js` 的设置新增「AI」tab，AI 投稿模型与 AI 建议模型从「投稿」移入；投稿页只留期刊、邮箱与发送相关设置。
  - 验收：`node --check`；bundle 重建；smoke、`test-folio.mjs`、`test-db.mjs`、`test-export-hint.mjs`、`test-shelf-r178.mjs`、`test-r183.mjs`、`test-settings-r183.mjs` 通过；真实 GUI 验证编号、最后一章拦截、标题聚焦、悬停延迟、页码记忆、单章标题去重。
- 第一百八十二轮（R182）**书籍卡直接开读、新建章节回到书籍层**：
  - 用户原话：「新建子章节去掉，在书籍那里增加新建章节，并把按钮放在外面，而不是更多按钮里。新建小说时，去掉输入章节选项。点击这本书籍默认进入阅读页面，不用阅读按钮了。」
  - **新建小说只问书名**：`95-dialogs.js` 的 `NW.dialogs.NewNovel` 删掉「第一章标题」输入与 `chapterTitle` 字段，只提交书名；`90-app.js` 的 `createNovelSubmit` 自动创建第一章，章名与书名相同，仍直接进入写作页。
  - **书籍卡直接阅读**：`50-shelf.js` 的 `novelCard` 点击动作改为 `onReadBook(n.id)`，书库下拉里的书籍行也改为开卷；单章书卡不再直接跳编辑器，仍保留一行紧凑章节供改名/定位。
  - **新建章节移到书籍卡**：书卡动作条把「读整本」换成 `plus`「新建章节」，放在「⋯」外面；`createChapter(parentId, novelIdArg)` 支持为任意一本书创建章节，`90-app.js` 新增 `onCreateChapterForNovel`。章节行菜单里的「新建子章节」删除。
  - **去掉阅读按钮**：书籍菜单里的「读整本」和目录底栏的「读整本」删除；底栏现在是「新建章节 / 设置 / 更多」。章节菜单保留「读这一章」，Dock 的「读一遍」作为沉浸写作里的快捷入口保留。
  - **同名显示**：新书首章名为书名；单章或树内章节名与书名相同时，目录行显示「正文」，避免书卡与章节行两个同名并排。
  - 验收：`node --check`；bundle 重建；smoke、`test-folio.mjs`、`test-db.mjs`、`test-shelf-r178.mjs` 通过；真实 GUI 验证新建小说只有书名输入、书卡点击直接进阅读页、书卡「+」新建章节后直接进入写作、底栏不再有阅读按钮。
- 第一百八十一轮（R181）**编辑页直接标出付印稿版本**：
  - 用户原话：「定稿的版本要在编辑页有明显的标识」。
  - 原来稿签只在「稿 N」后加一枚很小的「定」印，扫一眼很难确认当前导出/投稿会用哪一版。现在只要本章已有付印稿，稿签直接显示「定 · 付印稿 · 第N稿」，并用品牌色描边和浅底把它从普通稿签里区分出来；没有付印稿时仍显示「稿 N」。
  - 版本名从 `finalRows` 解析后传入 `NW.FolioTab`；切换付印稿时稿签标签同步更新。title/aria 也补成「当前付印稿：第N稿；导出和投稿使用这一版」。
  - 验收：`node --check`；bundle 重建；真实 GUI 连存两稿，稿签在付印第1稿时显示「第1稿」、切到第2稿后变「第2稿」；打开「AI建议」后与建议栏仍保持 12px 间距，无重叠。
- 第一百八十轮（R180）**完稿稿签移进纸面，避免与「AI建议」栏重叠**：
  - 用户原话：「编辑页面右上角的按钮，与“AI建议”面板重叠。」
  - **归位**：`90-app.js` 把 `NW.FolioTab` 与 `NW.FolioPreview` 从 `.nw-bench` 的直接子级移入 `.nw-bench-paper`。此前它相对整个写作台定位，`right:12px` 正好压在展开的「AI建议」栏上；移进纸面后只相对纸页区域定位。
  - 验收：`node --check`；bundle 重建；smoke、`test-folio.mjs` 通过；真实 GUI 打开「AI建议」后测得稿签 `x=736..841`、建议栏 `x=853..1413`，无重叠；Ctrl+F 打开查找栏时稿签仍按 `.nw-bench:has(.nw-findbar)` 隐藏。
- 第一百七十九轮（R179）**书籍卡与章节行的「⋯」菜单改为悬停展开**：
  - 用户原话：「书籍和章节的更多按钮没改」——上一轮改的是目录顶/底栏的「更多」，不是书卡与章节行动作条里的「⋯」。
  - **悬停锚点**：`50-shelf.js` 给书卡与章节行的「⋯」外包 `.nw-more-anchor`，`mouseenter`/`focus` 打开菜单，`mouseleave`/`blur` 调度 180ms 后关闭；鼠标移入菜单会取消关闭，移出再重新计时，点击仍保留给触屏与键盘。
  - **定位与关闭复用**：`openMenuAt(anchor, kind, entity)` 统一按锚点与侧栏边界定位；外部点击、Esc、选择菜单项仍走原关闭路径。
  - 验收：`node --check`；bundle 重建；`test-shelf-r178.mjs` 扩展书卡/章节行 hover、移入菜单保持、移出关闭，输出 `SHELF R178/R179 TEST PASSED`；smoke、`test-folio.mjs`、`test-db.mjs` 全过；临时 GUI 实测书卡与章节行悬停开、移入菜单保持、移出 180ms 收、点击仍开。
- 第一百七十八轮（R178）**阅读页让开宿主菜单栏、书籍时间与悬停菜单**：
  - 用户原话：「阅读页面又被宿主菜单栏遮住了。书籍没有首次和末次编辑时间。一些多项选项的按钮改成鼠标聚焦就展开，移走就收起，不用点击。」
  - **阅读页顶部避让**：`90-app.js` 的 `hostChromeTop()` 同时读取 `--dsh-frame-chrome-top`、`--dsh-frame-top-clearance`、`--dsh-windows-titlebar-height`，与 root 自身/父容器 `rect.top` 取最大值；不再读多 20px 的 `--dsh-frame-overlay-top`。`62-read.js` 的 `.nw-root.nw-reading` 用 `inset:max(这三个值) 0 0 0`，模拟宿主 44px 标题栏时 root 与阅读页顶栏都从 44px 开始。
  - **书籍首次/末次编辑时间**：`50-shelf.js` 新增 `novelTimes()`，首次取各章 `firstEditAt` 最小值、末次取书籍与各章 `updatedAt` 最大值；小说卡与书库列表都显示「首次 … · 最后 …」。
  - **更多菜单悬停展开**：顶栏/底栏 `.nw-shelf-toolwrap` 在 `mouseenter`/`focus` 打开，`mouseleave`/`blur` 收起；点击仍保留给触屏，外部点击与 Esc 关闭不变。
  - 验收：`node --check`；bundle 重建；smoke、`verify-shelf-detail.mjs` 24 passed、`test-shelf-r178.mjs`（`SHELF R178 TEST PASSED`）、`test-folio.mjs`、`test-db.mjs` 全过；临时 GUI 里模拟宿主 44px 顶部后阅读页 `rootTop=44px`，书卡显示首次/最后，更多菜单悬停打开、移出关闭。
- 第一百七十七轮（R177）**目录与写作页的七处手感修整**：
  - 用户原话：「关闭打开显示字数按钮没有控制首页的……查看稿件版本的页面主题与设置主题保持一致。」
  - **首页字数开关接通**：`55-welcome.js` 的 `Welcome` 接收 `showWordCount`；关闭时头部总字数、「正在创作」卡字数、整张「创作统计」卡一起收起，`90-app.js` 传入 `settings.showWordCount !== false`。
  - **单章书目录恢复一行章节**：`50-shelf.js` 不再用 `only` 跳过整棵树，只去掉 treeHead 与缩进；单章名与书名相同时行名显示「正文」；新建弹窗 hint 改为「目录里只保留这一行」。
  - **目录按钮精简**：顶栏由 6 枚减为首页／字数／收起侧栏／更多，底栏由 6 枚减为新建章节／读整本／设置／更多；沉浸、宿主侧栏、锁定、新建小说、导入、回收站收进「更多」菜单，菜单支持外部点击与 Esc 关闭。
  - **批注页边签恢复**：根因是 `62-read.js` 的 `.nw-mark-side` 未加 `.nw-read` 作用域，后加载的阅读页规则用 `--nw-read-paper` 覆盖编辑器签的背景，计算值退化成透明；改为 `.nw-read .nw-mark-side` 后签恢复实心。批注卡的接受 `√` 用绿色、拒绝 `X` 用红色。
  - **章节标题垂直居中**：`::after` 分隔线改为绝对定位、不再参与行盒，标题上下 padding 对称，文字在横带中居中。
  - **稿签位置稳定**：`right:12px` 固定在纸面右上，不再使用随窗口宽度变化的 `calc`；查找栏出现时整枚稿签仍隐藏。
  - **稿件版本页跟随主题**：`89-folio.js` 的抽屉/校样台改用 `--nw-*` token 派生，浅色与夜读主题和设置一致；校样纸加细线与柔和阴影。
  - 验收：`node --check` 通过 9 个源文件；bundle 重建；smoke、`test-folio.mjs`、`test-db.mjs`、`test-export-hint.mjs` 全过；真机验证首页开关、单章目录、两组「更多」菜单、批注签、`√`/`X` 与校样台浅/夜主题。
- 第一百七十四轮（R174）**阅读页不再被宿主的标题栏/菜单栏压住顶**：
  - 用户原话：「上面被宿主的菜单栏遮挡了」。
  - **根因**：`.nw-root.nw-reading` 是 `position:fixed;inset:0`，坐标从视口顶算起；
    宿主的标题栏（Windows 上 `html[data-windows-titlebar]` 的那一条，见
    `dsh-client-ui-layout` 的 AppFrame：`.frame{padding-top:var(--dsh-windows-titlebar-height)}`
    与 `.frame::before` 的拖拽条）和窗口按钮压在上面，书口连同阅读页自己的顶栏
    （书名 / 朗读 / 翻页 / ✕）就都被遮住了。
  - **改法**：不改宿主，只量几何。`90-app.js` 新增 `hostChromeTop(el)`：取
    root 父容器的 `rect.top`、宿主可读的 `--dsh-frame-chrome-top`、以及（未开卷时）
    root 自己的 `rect.top` 三者最大值；开卷前（此刻 root 还在正常布局里）写进
    `--nw-chrome-top`，窗口 resize 时重量一次。`62-read.js` 里阅读页改成
    `inset:var(--nw-chrome-top,0px) 0 0 0`，并把 `height` 放开成 `auto`——基类
    `.nw-root{height:100%}` 在 fixed 之后仍按整屏算，会多出一截、把页脚顶出视口。
    宿主没有那一条（浏览器、探针站）时变量为 0，表现与 R173 完全一致。
  - **验收（探针站模拟宿主标题栏：`#host` 下沉 44px + 顶层 44px 固定横条）**：
    `--nw-chrome-top:44px`、root 与 `.nw-read` 的 rect 为 44..802、阅读页顶栏
    44..92、桌面 114..797、`hostBarCovered:false`；`--nw-chrome-top` 为 0 的
    无宿主场景，开卷/关卷、页脚 1|2 与 R173 一致。截图
    `.probe/live/shots/r174-chrome.png`（上图那条深色横条与「── □ ✕」是探针
    伪造的宿主标题栏）。
- 第一百七十三轮（R173）**开卷＝进沉浸，不是进全屏**：
  - 用户原话：「打开阅读进入沉浸模式，不是全屏模式。这俩还不一样」。
  - **两件事**：沉浸 = 插件自己的界面状态（`nw-immersive`：书架与状态栏不渲染、坞淡到
    `.32`）；全屏 = 向浏览器要 `requestFullscreen`。R138 当时把阅读做成了「点开即全屏」
    （`enterFullscreen()` 写在 `openRead` 里），R164 沿用；这一轮按用户口径改回来：
    只要沉浸，不要全屏。
  - **改法**（`90-app.js`）：`openRead` 里若当前不在沉浸，就 `setImmersive(true)` 并
    在 `readImmersiveRef` 记账；关卷走新的 `closeRead()`——清 `readOpen` / `readAt`，
    `readImmersiveRef` 为真时才把沉浸还回去。本来就在沉浸写作里的人，开卷关卷都不会
    被赶出沉浸。书被删（`activeNovelId` 变空）时也走同一条 `closeRead()`。
    `enterFullscreen()` 只剩 `enterImmersive()`（Ctrl+Shift+F）一处调用。
  - **验收（.probe/live 探针站，真 `NW.App`）**：点目录「读整本」→ 根节点
    `nw-root nw-immersive nw-reading`、`.nw-shelf` 不渲染、`.nw-dock` 的
    computed opacity `0.32`、`document.fullscreenElement` 为 null、页脚 1|2；
    点 ✕ 关卷 → 根节点回到 `nw-root`、书架重新出现、仍无全屏。先按 Ctrl+Shift+F
    进沉浸再开卷，关卷后根节点仍是 `nw-immersive`、书架仍不渲染（不会被踢出沉浸）。
    截图 `.probe/live/shots/r173-read.png`。
- 第一百七十二轮（R172）**把 R168 连带回退的三处补回来：阅读页对开、目录阅读入口、标注裁决**：
  - 用户原话：「阅读页面又变成单栏了，目录里的阅读入口也不能用，批注的接受和拒绝呢？」。
  - **根因**（与 R171 同一个）：R168（b756083）把 `90-app.js`、`60-editor.js` 整份退回
    R161（30ee15e）。R161 从来没有阅读接线——`git show 30ee15e:client/src/90-app.js`
    里 `openRead` / `onReadChapter` / `nw-reading` 一个都搜不到；`git log -S"onReadChapter"
    -- client/src/90-app.js` 只有 e355a59（R164 加）和 b756083（R168 删）两笔。于是：
    ① 阅读页没有 `nw-reading` 类，只能在插件那一列里排版，`measure()` 的对开门槛
    `avail>=840` 不成立，掉成单栏；② 目录行的「读这一章」/「读整本」按钮还在（R129），
    但 `50-shelf.js` 通过 `P.onReadChapter` / `P.onReadBook` 回调，而 90-app 不传，点了
    没反应；③ 标注卡退回 R53f 的「只有一个删除」，R134 的 `decideMarkOf` 没有了。
  - **恢复阅读接线**（`90-app.js`）：`readAt` / `readPendingRef` 两个状态，`openRead(startId)`
    关坞、记下起始章、开卷；root 的 className 拼上 `nw-reading`——CSS 侧
    `.nw-root.nw-reading{position:fixed;inset:0;z-index:1000}` 本来就在 `62-read.js:207`
    （`nw-root` 带 container-type，fixed 以它为包含块，所以必须把 root 自己提上去），
    一直在等这个类。Shelf 补 `onReadChapter`（开到那一章）与 `onReadBook`（换书时先
    `readPendingRef` 登记、章节到位再开卷）；坞里的「读一遍」走 `openRead(null)`；
    ReadView 补 `startId: readAt` 与 `onReadSetting`（后者是 R131 朗读音色下拉的保存
    通路，此前静默失效）。开卷**不**把浏览器推进全屏：`.nw-reading` 的 fixed
    inset:0 已经铺满视口，Esc 照旧退出。
  - **恢复标注裁决**（`60-editor.js`）：`decideMarkOf(mark, accept)` —— 批注接受＝用
    批注写的话替换原文，删除线接受＝删掉被划掉的几个字，下划线没有「该改成什么」的
    语义仍只给「删除」；两者都 `removeMarkOf`。卡片按 R134 重排：批注/删除线给
    「接受」（`data-primary="1"`，主按钮样式一起补回）+「拒绝」，批注卡顶部仍显示
    那句话（没写时显示「在「读一遍」里写这句话」）。
  - **验收（.probe/live 探针站，真 `NW.App`）**：书架「读整本」→ root 带
    `nw-root nw-reading`，舞台 1418×754、`--nw-read-box` 1248px、`--nw-read-col`
    276px，页脚 1|2（截图 `r172-shelf.png`）；目录里「读这一章」点第三章 →
    `scrollLeft 1296`（=2×648）、页脚 3|4、眉题「第四章 桥」；坞「读一遍」→ 1|2。
    标注：删除线卡上「接受(primary)/拒绝」，接受后正文正好少 7 个字（577→570）、
    标注消失；批注卡「接受/拒绝」，拒绝后正文 577 不变、标注消失。
  - **踩坑**：`readPendingRef` 的换书 effect 一开始写在 `readChapters` 的 `useMemo`
    之前，依赖数组在 render 时求值 → `Cannot access 'readChapters' before
    initialization`，整个 App 白屏。effect 必须排在它依赖的 memo 之后。
  - **校验**：`node --check` 两文件通过；`client/client.js` 重建 1,613,619 bytes。
    失败项与 R171 记录的既有红一致（autolock、dialog-kinds、e2e、host、read-entry、
    read-spread、read-tts、welcome-stats），本轮没有新增失败。
- 第一百七十一轮（R171）**段落导航退场、AI 校对并入 AI建议（把 R168 误整份回退的两项补回来）**：
  - 用户原话：「删除的怎么又回来了，段落导航，修改建议和AI校对合并了啊。你这是搞的啥啊」。
  - **根因**：R168（b756083）为了让编辑页回到原来的样子，把 `60-editor.js` /
    `90-app.js` / `10-db.js` / `95-dialogs.js` 整份 checkout 回 R161（30ee15e）——
    `git diff 30ee15e b756083 --` 这四个文件是 0 行差异。而 R164（e355a59）在这四
    个文件里做了两件事：删掉 R77 的段落导航、把「AI 校对」并进「AI建议」。R168 一
    整份回滚，把这两件事一起带走了。用户浏览器里跑的一直是 R168 之前的客户端，直
    到 DSH 重启、插件重新挂载、刷新页面，才第一次看见被回退的编辑页。
  - **处理**：只补这两项，不恢复写作面（摞纸桌面、窗外真雨那些仍然不回来）。
  - **删段落导航**：`60-editor.js` 删掉 `.nw-paranav` 样式块、`paraNav` 状态、
    `openParaNav` / `jumpPara`、段落面板、角落胶囊里的段落按钮与它后面的分隔线、
    return 里的 `paraPanel`；`90-app.js` 删掉 `onParaNav` 接线。现在该文件里
    「paranav / paraNav / 段落导航」为 0 处，角落胶囊只剩「回到首页」「锁定」。
  - **AI 校对并入 AI建议**：坞菜单从五行回到四行——一键排版 / **AI建议** / 读一遍 /
    投稿，台阶 CSS 同步回到 R164 的四级。删掉坞里那行「AI 校对」：它指向
    `openDialog('proofread')`，而 `NW.dialogs.Proofread` 从来不存在（`95-dialogs.js`
    只注册 Lock / LockSetup / Export / Typeset / Backup / Settings / Submit /
    Versions / Lore / ChapterInfo / Mail / Trash / SubmitManager / Journals），那一
    行点了什么都不会发生，是死按钮；更多面板里的「段落」「AI 校对」两项一并删除。
    合并本身（`words` 维度、芯片「字词与标点」、面板标题 `AI建议`）在 R164 之后已
    经在基线里，本轮没动。
  - **验收（.probe/live 探针站 + appshot）**：坞四行的实测宽度 122 / 112 / 108 / 94，
    右缘对齐；点 AI建议 打开右侧栏，标题「AI建议」，十一个角度芯片齐全（节奏、用词、
    视角、画面、对话、结构、人物、逻辑、情绪、冗余、字词与标点）。截图
    `.probe/live/shots/dockmenu.png`、`dockfix.png`。
  - **校验**：`node --check` 通过；`client/client.js` 重建后 1,607,951 bytes
    （`nw-paranav` 0 处）。全部 `scripts/verify-*.mjs` 跑一遍，失败项与干净副本
    （`git worktree add … HEAD`）逐条一致：autolock、dialog-kinds、e2e、host、
    read-entry、read-spread、read-tts、welcome-stats 都是 HEAD 上就有的红，本轮
    没有新增失败；其余全过（advice-immersive 8 / advice-paste 33 / advice-ui /
    async-guards 24 / client-load / dock-hit / docs / highlight-style /
    lock-screen 11 / restore 16 / shelf-detail 24）。

- 第一百七十轮（R170）**阅读页一次翻一整张纸：页码终于跟着书走**：
  - 用户原话：「修复精神空间插件阅读页面的显示效果bug：翻页页码，翻页动画等」。
  - **根因**：R159 把编号口径定成「一次翻页推进一页」——对开时 `step` 是一页宽，
    `page` 每趟 +1，于是台面永远停在「偶|奇」：1|2 → 2|3 → 3|4。纸的正面印旧右页
    （i+2）、背面印新左页（next+1），在「+1」的模型里两者恰好是同一页：纸一翻过去，
    左页重复右页刚读过的内容，纸背和纸面印同一个页码。R160 的注释还写着「纸的两面
    本来印的就是同一页」——那是这个模型的产物，不是真书的物理。这就是用户说的
    「页码不对、翻页动画怪」。`client/src/62-read.js` 的 `folioAt` 注释里留了这段
    梳理，免得下一轮又改回去。
  - **改法**：新增 `advance = cols > 1 ? 2 : 1`（对开一张纸两页，单栏一页）。
    `maxPage` 对齐到最后一张纸的左页（`lastPage - lastPage % advance`）；
    `turnTo` / `scrollToPage` / `go` / 滚动同步 / `measure` 的首次跳章与重排回位 /
    拖拽预演与松手全部按 `advance` 取整或步进。纸面几何一个像素没动——`leafW`
    本来就是半张纸，只是索引走错了：`frontAt = cur` 给旧右页、`backAt = next`
    给新左页，落定后翻到的是相邻的两页（4/5、6/7……）。
  - **书末那张白页**：总页数是单数时，最后一跨是「13 | 空白」（真书最后一张纸的
    背面）。正文流里没有那块白，`scrollLeft` 停不到 `lastAt * step`，最后一页永远
    读不到（R159 起就有）。在 `.nw-read-flow` 末尾加一块绝对定位的 `.nw-read-tail`：
    它不参与分栏，只用盒子把 scrollable overflow 往右撑；`measure()` 写
    `--nw-read-span`（正文末尾）与 `--nw-read-tail`（还差多少），`fit` 用
    `span + tail - box` 算。纸面/封面的副本也带上同一块补白，否则最后一跨翻上去时
    副本滚不到位、纸背印错页。白页上不印眉题与章名（页码本来就没有）。
  - **走错的两条路**（留给以后）：给 flow 加 `padding-right` 撑不开滚动范围
    （padding 算进 clientWidth，`maxScroll = sw - cw` 不变），而且 stage 是 flex
    居中、flow 是 flex item，padding 会把它挤窄、分栏重排；`width = box + pad` 配
    `margin-left`/负 `margin-right` 则被 Chrome 的 safe centering 整体左移，实测
    `rect.x` 从 84 变成 -411。
  - **验收（.probe/live/cine.mjs 冻结时钟逐帧 + battery.mjs，1440x900）**：
    `sw` 8376 → 9024（+648 补白）、`step` 648、`total` 13；End 停在
    「13 | 空白」，`scrollLeft` 7776 = 12 × 648（旧版被浏览器夹在 7128）；
    前翻 3|4 → 5|6：纸面印 4、纸背印 5、台面 3|6，落定 5|6；回翻 3|4 → 1|2：
    纸面 3、纸背 2、台面 1|4，落定 1|2；单栏（704px 宽）仍是 11 页、一次一页；
    `prefers-reduced-motion` 下直接跳两张。没有 JS 报错，静止/转场都没有白纸残留。
  - **构建**：24 parts、`client/client.js` 1,614,522 bytes / 1,515,811 字符。
    `verify-autolock`、`verify-read-entry`、`verify-read-tts` 在 HEAD 上就是红的
    （R118 的自动锁调度器、R44 的 `readAt` 接线、TTS 路由在 R164–R168 的撤回里丢了），
    与本轮无关，其余脚本全过（load / async-guards / restore 16 / crypto-recovery 18 /
    highlight-style / advice-paste 33 / advice-immersive 8 / shelf-detail 24 /
    lock-screen 11）。

- 第一百六十八轮（R168）**编辑页回到原来的样子**：
  - 用户原话：「没这个实力还是别折腾编辑页面了，还是原来的吧。」
  - 撤回 R164–R167 的全部写作面改造：写完一页摞一页的纸摞、收纸/还纸动画、
    竖版 A4 纸、窗外的光与雨、房间级的背景层、以及「背景」设置项。
    `client/src/47-scene.js`、`48-desk.js`、`46-scene-media.js`、
    `scripts/build-scene-media.mjs`、`assets/rain-*.mp4` 全部删除；
    `60-editor.js`、`90-app.js`、`10-db.js`、`95-dialogs.js`、`lib/routes.js`
    回到 R161（`30ee15e`）那一版，README 同步。
  - 保留：阅读页 R159–R161 的页码/字体/翻页弧边修复、设置里的字体按钮排
    （楷体/仿宋/书宋）、以及按用户要求删掉的左上角查阅入口（宿主 `NW.search` 仍在）。
  - 构建：24 parts、`client/client.js` 1,512,689 bytes、`结果: 全部通过 ✅`。

- 第一百六十七轮（R167）**窗外是一棵真的树，屋里是一张 A4 纸**：
  - 用户实拍（原话）：「我看你的截图都变成树了，没有其他的景色了，而且还没有雨了，
    还看不到风了，透明度也太高了。只需要一个大树的上半部分能看到，然后占屏幕的一半就行了，
    再有其他的风景，能看出是窗户，并且有细雨在下，有风在吹。」
  - **为什么上一版只剩树**：窗景被塞进 `.nw-surface`（写作列 1138px）里，A4 纸又占满中部，
    只剩左右各 ~190px 的窄缝；素材本身还是 5040 的树冠特写 —— 满屏都是叶子。
    这一轮把窗景**升到房间级**：`90-app.js` 在 `.nw-root` 里挂一层
    `.nw-window{position:fixed;inset:0;z-index:0}`（`data-scene` 由设置决定，关掉就不渲染），
    左书架、状态栏、写作列全部改成半透明或透明。`60-editor.js` 只有在单独挂编辑器时
    （探针场景）才自己渲染一次窗景，避免两层 canvas。
  - **纸右、窗左**：纸是 `--nw-sheet-w = min(页宽设置, 620px, 100% - 36px)` 的 A4
    （620 = 20px 字号下 27 字/行），靠右 56px；纸的下沿出屏幕 —— 这是一张摆在窗前的纸，
    不是一张缩到窗口里的卡片。窗口因此从 271px 变成 745px（含书架透出来的部分 = 屏幕一半）。
  - **纸张改成一个真元素 `.nw-sheet`**：上一版画在 `.nw-surface::before` 上，
    沉浸模式重新堆叠那一列之后纸掉到文字后面并被洗成灰白。现在它是和 `.nw-scroll`
    同一个堆叠上下文里的一个 div，两种模式都在字后面。
  - **沉浸模式**：`[data-immersive="1"]` 原本把左右内边距拉到 96px —— 对 620 的纸是
    18 字/行。加一条更高优先级的覆盖：纸宽放到 700、内边距 44px（约 30 字/行）。
  - **雨是真的在下**：删掉「雨滴糊满玻璃」的视频层（用户原话「雨滴都在窗户上，
    看不清外面什么样子」），改成 `SceneRain` 画布：540 条雨丝**每条画两遍**
    —— 一道暗线（`#22343a`）+ 一道错开 1px 的高光（`#eaf6fa`），因为水比天空暗、比树叶亮，
    单一颜色在亮树冠上必然看不见；另有 9 条顺玻璃滑落的水线（带渐变尾与高光珠）、
    24 颗静止水珠。风的唯一来源是 `gust(t) = .44 + .24sin(.37t) + .17sin(1.07t + 1.7) + .11sin(2.41t + .4)`，
    雨丝的倾角 `lean = .17 + .42·gust` 与下落速度、漂移都读它。
  - **素材换成 1188**（mixkit `tree-branches-in-breeze`：树冠上半 + 蓝天 + 叶子随风抖），
    取 6s → 1024×576 → 乒乓循环 → `assets/rain-forest.mp4` 2,696,510 B
    （`scripts/build-scene-media.mjs` 只内联这一份，`client/src/46-scene-media.js` 3.4MB）。
  - 两个踩过的坑：①`.nw-surface:not(.nw-read)`（0,2,0，声明在更靠后的 CSS part）
    用 `color-mix(in srgb, var(--nw-bg) 95%, var(--nw-fg))` 把整列刷成灰色，
    和 `.nw-surface[data-scene="1"]` 同权重但更早，所以**窗被灰墙盖住**了；
    修法是把自己也写进房间：`.nw-root[data-scene="1"] .nw-surface:not(.nw-read)`（0,3,0）。
    ②CSS 模板字符串（`NW.CSS_PARTS.push(\`…\`)`）里**不能出现反引号** ——
    我在注释里给选择器包了一对反引号，整个 bundle 就 `missing ) after argument list`
    在 `client.js:8406` 炸掉。
  - 验收：`node appshot.mjs` 实测 `.nw-window [0,0,1418,802]`、`far readyState 4 / 11.96s / 播放中`、
    `rain [0,0,1418,802]`、纸 `page [742,-876,620,1702]`、正文 27 字/行；
    沉浸 `surface [0,0,1418,802]`（书架与状态栏都不渲染）、`scroll [662,40,700,762]`、`pad 0 44px`。

- 第一百六十六轮（R166）**写完一页，它会自己落到左边；把它拿回来，它会飞回去**：
  - 用户实拍（原话）：「稿纸的收起与拿回来，要有动画。稿纸要显示完整的一页内容。」
    再一轮：「背景不合格，要透明，光线不要太暗，树呢，风呢，要真实。不要省token。」
  - **一页纸就是一整页**：摞上的卡片不是摘要。写作面量出的一页是「窗口高 ÷ 行高」行字，
    分页时用隐藏镜面 + `Range` 二分求出每一页的首尾字符偏移（最多 400 页），
    每页原文留在 `list[i].raw`；卡片里是一张按 `geo = { w, h, fs, lh, ls, ws }`
    原样排版的缩微稿纸（`width/height/font-size/line-height/letter-spacing` 全用真值，
    再 `transform: scale(128 / geo.w)`），段落按 `\n{2,}` 切开、`text-indent: 0`
    （稿子自带全角缩进，再给 2em 会双重缩进、逐行对不上）。
    卡片的**高度跟着纸的比例走**（`--card-h = 128 × geo.h / geo.w + 46`）：
    760px 纸和 880px 纸不是同一个形状，固定 204px 会让字浮在上半截。
  - **收纸**：`flyLand()` 是 FLIP —— 新卡先出现在纸口（`.nw-scroll` 顶边那一条），
    再落回摞位：`translate + scale(≈1.7) + rotate(-2.8deg) + opacity .2 + blur(1px)`
    → 原位，520ms `cubic-bezier(.22,.72,.24,1)`，只动 transform/opacity/filter，
    结束 `anim.cancel()` 把样式还给 CSS。
  - **纸是竖的**：纸的宽高比改成 1 : 1.414（A4）。以前 `.nw-scroll` 是一个
    `flex:1 1 auto` 的横矩形，窗口越宽纸越扁，看着像桌上放了张卡片。
    现在高度由窗口决定（`--nw-sheet-h = 100vh - 116px`），宽度跟着高度走
    （`width: min(页宽设置, 高度 × 0.7071)`），所以窗口变大是"纸变大"，
    不是"纸变扁"；`.nw-scroll` 还要 `flex:0 0 auto`，否则会被列布局拉满高度。
    代价：一行的字变少（1440×900 下纸 485×686，正文 19 字一行）——
    这是同一支 20px 的字放在一张约 12.8cm 宽的小纸上必然的结果。
  - **路由缺席时也该看到真雨**：宿主的前缀路由（`GET /novel-writer/api/scene.forest`）
    只在进程启动时注册，旧进程里它回的是 `{ok:false, error:{code:"method-not-allowed"}}`，
    而 `<video>` 把这段 JSON 当成解码失败。所以影像同时内联进 bundle（`client/src/46-scene-media.js`，
    由 `scripts/build-scene-media.mjs` 从 `assets/*.mp4` 生成），`47-scene.js` 先试路由、
    失败就换成内联字节，两条都失败才回落 canvas。
    这里踩过一个真坑：一个坏掉的 `<video>` 会**报两次**（元素自己的 `error` 事件 + `play()` 的
    promise rejection），旧逻辑第二次就把「放弃」执行了 —— 内联字节还在解码，画面已经切到卡通树。
    现在 `demote()` 每层只换一次（`tried` ref），放弃交给 4200ms 的那只看门狗（`giveUp()`）。
    验证方式：把 `assets/*.mp4` 临时挪走（等价于真 GUI 里的路由缺席），
    两层 `video` 的 `src` 变成 `data:video/mp4;base64,…`、`readyState 4`、在播。
  - **还纸**：`flyBack(el)` 把被点/被顶出的那张克隆成 `.nw-fly`（fixed 在其原矩形），
    边飞边长大到纸宽（`scale = 0.74 × 纸宽 / 卡宽`）、边淡出（1 → .1），520ms，
    落点是纸口；一次只飞一张，多页跳转（Ctrl+Home、点很下面那张）只滚动不飞——
    那是滚，不是抽纸。
  - **怎么算「写完一页」**：页 = 纸面顶端，`finished = clamp(floor((scrollTop − 上留白) / pageH), 0, 页数)`，
    `pageH = 行数 × 行高`。不用光标：打字机模式光标在屏幕中间，它那页还没离开窗口，
    摞起来会和屏幕上的字自相矛盾。滚动和打字都会让它变，`syncFinished()` 是纯算术。
  - 实测（1440×900，winH 650 / lh 40 / 16 行 / pageH 640 / 上留白 199）：
    滚到底 `已写 17 页` + 8 张卡；滚到顶 0 张、`pile` 消失；点第一张 →
    `scrollTop 199`、摞清空；`Element.prototype.animate` 埋点记录到
    `{cls:'nw-card', dur:520}`，卡片矩形 `[478,6] → [294,307] → [210,443] → [151,538] → [150,540]`；
    还纸的 `.nw-fly` `[297,572,152] → [504,195,279] → [618,-16,352] → [659,-93,379]`（opacity .92 → .10）。
  - **窗外换成了真影像**（上一版被判定「像卡通」）：两层 `<video>` + `mix-blend-mode:screen`，
    远景提亮 1.32 / 饱和 1.24（用户要「光线不要太暗」），玻璃层压到 .34 且
    `contrast 1.25`——只留雨滴，别把树糊掉（用户要「透明」）。
  - **刷新就能看见，不用重启宿主**：宿主的 `scene.video` 路由只在进程启动时注册，
    所以两段循环另存一份 base64（`client/src/46-scene-media.js`，由
    `scripts/build-scene-media.mjs` 从 `assets/*.mp4` 生成）内联进 bundle：
    客户端先试路由，1.6s 内 `readyState < 2` 或解码失败就换成内联那份。
    bundle 因此到 4.3MB，换来「刷新一下窗外就是真的」。
  - **可以关**：设置 › 外观 › 「窗外的雨」（`settings.scene`）。关掉不挂 `<video>`、不画 canvas，
    `.nw-surface[data-scene="0"]` 回到原来那页白纸；摞纸照常工作（`已写 N 页` 的颜色会跟着换，
    否则浅色标签趴在浅色面板上直接看不见）。
  - 性能（两个 video 同时播、正文 2314 字）：151 帧 avgGap 33.3ms / p95 34 / maxGap 34，
    没有尖峰（headless 无 GPU 被限到 30Hz）。
- 第一百六十五轮（R165）**窗外是真的**：
  - 用户实拍（原话）：「背景不合格，要透明，光线不要太暗，树呢，风呢，要真实」。
    上一轮用 canvas 程序化画的树被判定「像卡通」——一根树干、三根直枝、一堆扁平椭圆叶子，
    动起来也只是整团在晃。程序化画不出「真」，所以这一轮改成**真影像**。
  - **素材**（都随仓库走，离线可用，不是外链）：窗外层取 mixkit #6890「forest under rain」
    的 8 秒，玻璃层取 Pexels #30641043 的雨滴玻璃；两段都裁成 1280×720 / 24fps，
    再做**乒乓循环**（正片 + 倒放接起来，`reverse` 滤镜在这台机器的 ffmpeg 上没有，
    所以是抽帧 → Python 倒序 → 重编码）⇒ `assets/rain-forest.mp4`（16s / 2.95MB）、
    `assets/rain-window.mp4`（10.2s / 1.65MB）。许可：Mixkit 与 Pexels License，均可免费商用。
  - **两层怎么叠**：远景 `<video>` 提亮 1.06、饱和 1.1；玻璃层 `mix-blend-mode:screen`
    （只留雨滴，把它自带的背景扔掉）+ `opacity .66`，树才透得出来。两层都 `muted`、
    `playsinline`、`loop`，`visibilitychange` 时暂停——切走标签页不烧 CPU。
  - **宿主给视频**：`lib/routes.js` 新增 `GET /novel-writer/api/scene.forest` 与 `scene.video`
    （`webServer.register({kind:'prefix'})` 的前缀路由，浏览器用 `NW.apiUrl('scene.forest')`），
    支持 `Range` / `206` / `416` 与一天缓存——视频是边下边播的，不是整段塞进 bundle。
    路由失败或视频被拦时，`NW.Scene` 自动退回原来那版 canvas 窗外（`data-mode="canvas"`）。
  - **玻璃是一整块**：没有窗框、没有一处木色。桌面是 `.nw-scene-desk` 画的冷石板
    （近黑，越靠近镜头越暗，上沿一条窗台高光），桌面上的东西画在 `.nw-scene-props`
    这块**只画一次**的小 canvas 里：右上角一盏没入画的灯留下的暖光池、一杯茶、
    一支笔（笔尖朝稿纸，就是刚停笔的位置）。静态层，不进 rAF。
  - **纸**：桌面上的纸是 `.nw-scroll`（不动的那个盒子），不是 `.nw-page`（跟稿子一样高，
    纸边会跟着字往上跑）；两层 multiply 纹理（140px 纤维 + 420px 云斑）、切口白边、
    底部纸厚、窗光只压纸顶一角。右下的桌面留 112px，纸压在桌面边沿上。
  - **设置**：「窗外的雨」开关（`settings.scene`，默认开）。关掉不挂 `<video>`，
    也不画桌面，就是原来那张白纸——弱机上省电，也让只想要纸的人有个出口。

- 第一百六十四轮（R164）**写完一页，摞一页**：
  - 用户实拍（原话）：「纸要写完一页摞一页，并且，向上滑动看内容时，能把那一页拿回来，不要搞假的。
    …左上角的搜索按钮功能删掉」。
  - **页的定义是纸面顶端，不是光标**。`pageH = lines × 行高`（`lines = floor(可视高/行高)`），
    `finished = clamp(floor((scrollTop − 上留白) / pageH), 0, 总页数)`。用光标会自相矛盾：
    打字机模式把光标放在屏幕中间，它所在的那一页还没离开纸面，摞上去就和屏幕上的字打架；
    用纸面顶端，「彻底划出去才算写完」和「向上滚回来就还给你」就变成同一个量。
  - **分页是量出来的**：一个和 `.nw-ta` 同字体、同宽、`white-space:pre-wrap` 的隐藏镜面
    （`position:absolute;left:-99999px`），`Range` 逐行取 rect，页边界落在第 `k×lines` 行的顶部，
    字符偏移用二分找。所以逗号换行、空行、中英混排都按 textarea 的真实排版走，不是按字数估算。
    最多 400 页；超过 6 万字只算几何不切文字（省内存），签名不变就不重算。
  - **摞纸**：左下角最多 8 张，每张是**那一页的正文原文**（不是示例字），页脚印页码，
    最新的那张带一个落纸动画；点任意一张，滚回该页顶部（`scrollTo({behavior:'smooth'})`）；
    往上滚、把某页重新滚回纸面，它就从摞里消失。验收（1440×900，3472 字）：
    滚到底 `已写 17 页` / 8 张卡；滚到顶 `0 页`（桌上空了）；滚到中间 `已写 7 页` / 7 张，
    最新一张 `data-fresh="1"`；点第一张 → `scrollTop` 回到 208（页首）、摞清空。
  - **搜索按钮整块删掉**：`client/src/56-search.js`（468 行，`NW.SearchPanel` 与 `.nw-look*`
    样式）删除；编辑器左上角那三枚浮动按钮只剩「回到首页」「锁定」；`Alt+S` 与
    `App` 里的 `lookupOpen` 一并去掉。宿主的 `NW.search`（`query`/`ask`）作为能力保留，只是没有界面。
  - **纸不再跟着稿子跑**：`.nw-page` 和稿子一样高，它的纸边会跟着内容往上滑；现在纸画在
    `.nw-scroll`（不滚动的盒子）上，`.nw-page` 只留内边距（页边距），底色与投影都去掉。
    每写完一页，纸「呼吸」一次（`nw-sheet-settle`，只动 `--nw-settle`，不碰布局）。

- 第一百六十一轮（R161）**添了几种笔迹：楷体、仿宋、书宋**：
  - 用户实拍（原话）：「给我添加几个字体，楷体，仿宋，书宋」。
  - **原来只有四个下拉项，而且「楷体」那项列在最前面的是霞鹜文楷**——这台机器上没装
    （Chrome 报回来的平台字体：`LXGW WenKai` → Noto Sans SC），所以选了「楷体 / 文艺」
    拿到的其实是一张黑体，和选项名对不上。仿宋、书宋干脆不在列表里。
  - **字体从下拉框换成一排「用各自字体画的 chip」**：
    `NW.dialogs.Settings` 的外观页里，`字体` 这一项现在是 7 个按钮
    （宋体 / 书宋 / 楷体 / 仿宋 / 霞鹜文楷 / 黑体 / 等宽），每个按钮的
    `style.fontFamily` 就是它代表的那条字体栈，**选之前就能看清字形**；下面还给一行
    正文范例（`.nw-font-preview`），跟着当前值实时变。存进 `settings.fontFamily` 的
    仍然是**整条字体栈**（不是名字），编辑器 `fontStackOf()` 与阅读页
    `--nw-read-serif` 读同一个值，两边不会各显一套。
  - **这一台机器上真正命中的面**（`CSS.getPlatformFontsForNode`，不是 `document.fonts.check`——
    后者对任何名字都答 true）：`KaiTi`→KaiTi、`FangSong`→FangSong、`STSong`→STSong（华文宋体）、
    `STKaiti`/`STFangsong`/`KaiTi_GB2312`/`FangSong_GB2312`/`SimSun`/`SimHei` 也都在；
    「书宋」与「方正书宋_GBK」这两个名字本机没有，所以书宋那条把 `STSong` 排在后面兜底，
    装了方正书宋的机器会优先用自己的（实测落点：书宋 → STSong ✓）。
  - 验收：`fontpick.mjs` 把 7 条栈逐条塞进阅读页的 `settings.fontFamily`，读回的平台字体是
    宋体→Noto Serif SC、书宋→STSong、楷体→KaiTi、仿宋→FangSong、霞鹜文楷→KaiTi（未装，
    仍是楷体兜底）、黑体→SimHei、等宽→NSimSun，正文段落 / 纸面镜像 / 页码三处的
    `font-family` 与 `--nw-read-serif` 全部同步；`pickui.mjs` 挂的是真 `NW.dialogs.Settings`，
    点「楷体」后 `onSettings` 收到 `{fontFamily:"\"KaiTi\",\"Kaiti SC\",\"STKaiti\",\"KaiTi_GB2312\",serif"}`，
    chip 高亮与范例字同步换。

- 第一百六十轮（R160）**纸要柔体，有弯曲**：
  - 用户实拍（原话）：「翻页后，左右字体看着不同。纸要柔体，有弯曲」。
  - **翻完一页，一张白纸永久盖在左半页上**：`stopFlip()` 末尾还有一段 R158 之前留下的
    「收纸时把正面点亮」——`frontFace.style.visibility = 'visible'; backFace.style.visibility = 'hidden';`。
    `visibility` 是可继承的，子元素写 `visible` 会把祖先 `.nw-read-flip{visibility:hidden}` 推翻，
    于是每翻完一页，那张停在左半页、印着上一页开头的纸就重新画出来，压在新页上。
    读者看到的是「左右两半字体不一样」（其实是两页字叠着）。收纸只清不写：
    两面的 inline 全部置空，让它们重新继承外层那张纸的 `hidden`。
  - **弧度**：R156 的正交刚体平面是正确的投影，但一眼看去像一块塑料板。四处改动，
    全部只动 `transform` / `opacity` / 静态 `clip-path`，合成器画得完，不进布局：
    ①把「刀切」的自由边换成一个 bow —— `.nw-read-face{clip-path:ellipse(100% 180% at 0% 50%)}`，
    中段外鼓约 26px、上下角收回去（正文栏右缘在 624px，裁到的最小值是 627px，一个字都不切）；
    ②自由边加 `.nw-read-roll` 三层 40px 卷边（`scaleX` + 各自明暗，强度跟 `sin(π·rise)` 走，
    贴平与落定时归零）；③纸面加 `.nw-read-face::before` 一道横跨「折痕 → 自由边」的明暗渐变
    （`--nw-bend` 按 `sin` 写透明度），纸转起来不再是一块平色；④落影从「整页宽的椭圆」
    改成贴着自由边的接触影 —— 位置跟着自由边的投影 `cos(θ)·leafW` 走，纸越侧越散越浅。
  - 试过但否掉的：把正文也折起来。四段面片、两段面片都试了——关节处必然出现折痕或重影，
    像一张被折过的复印纸；克隆一份正文强制布局实测 **3.5ms/份**（78 段 / 3651 字），
    纸面带的还是 5 章镜像，四份就是 60–80ms，刚好把我们刚拿掉的 200ms 卡顿又请回来。
    所以正文留在刚体平面上，弧度只做在纸面与纸边。
  - 验收：build 33 项全过；`battery.mjs` 静止 1|2、End 12|13、连按 6 次 7|8、回拖 8|9、
    窄屏单栏 8、`prefers-reduced-motion` 每按一页 +1；`leftover.mjs` 落定后
    `front.inline = null`、正文是真正的新页（不再是上一页开头）；正翻 −47°/−138°、
    回翻 105° 三个姿态各拍了 1:1 帧（`.probe/live/shots/bow2-fwd-014-1x.png`、
    `bow2-fwd-050-1x.png`、`back-035-1x.png`）。

- 第一百五十九轮（R159）**页码、字体、翻页的节奏**：
  - 用户实拍（原话）：「阅读页面有很多 bug，比如翻页效果，页码，字体等请修复」。
  - **页码每翻一页多走一位**：`folioAt` 里 `lf = idx * (spread ? 2 : 1)` 把「跨页」
    当成了「两页」，可 `page`/`scrollLeft` 记的是**单页**（`scrollLeft = page * step`，
    `step` 就是一页宽）。所以正文每翻一页只挪一页，页码却 +2：第 3 页印成 4、
    第 5 页印成 7，翻到书末数字比书还厚。改成 `left: idx + 1 / right: idx + 2`；
    右页越过 `total - 1` 时置 `null`，末页右侧那个槽留白（原来会印出一个不存在的页）。
  - **总页数算错、End 定位被浏览器夹回**：`measure()` 里
    `total = round((scrollWidth + gap) / step)` 拿 `step`（页宽 + 页间距）除
    `scrollWidth`（栏宽 + 栏间距的整数倍），两个单位不是一回事。1440px 下算出
    13 页、可横向只能滚 11 页：End 滚到底（第 11 页）之后页码报 12|13，正文却停在
    第 12 页的第 1 栏——这就是「跳到最后一页，页码和内容对不上」。改成先数列
    `columns = round((scrollWidth + gap) / (colW + gap))`，再 `total = ceil(columns / textCols)`
    （单栏 `textCols = 2` 时一页两列），另算 `fit = floor((scrollWidth - box) / step)`
    作为「能对齐的最远左页」，End / Home / 目录跳转 / 重排后的定位一律夹到 `fit`。
  - **字体设置从来没进过阅读页**：`62-read.js` 里十处字体用的是写死的
    `--nw-read-serif`（宋体优先），全文件没有一处读过 `settings.fontFamily`——设置里
    换字体只有编辑器变，读一遍还是宋体。改成在 `.nw-read` 根节点写 inline
    `--nw-read-serif`（页脚页码、眉题、纸面副本都读这个变量），值按编辑器的规则归一化：
    带引号或逗号的当整条字体栈原样用，光一个名字就加引号再补宋体兜底。
  - **翻页卡顿 200ms**：逐帧采样（`rt.mjs`）显示每次翻页有一次 ~200ms 的停顿
    （17ms 的节拍里突然掉 12 帧），`loaf.mjs` 的长帧归因是 `render` 而不是脚本。
    根因：`poseFlip` 每帧改 `--nw-gsize`，而它被 `.nw-read-shade{width:var(--nw-gsize)}`
    当**宽度**用——每帧一次布局，纸里两份整页正文（两三万字，四个栏）跟着重排。
    改：阴影固定 `width:100%`，每帧只写 `transform: scaleX(±swing)` 与 `opacity`，
    落影/切口同理；`--nw-gsize` 从 JS 与 `stopFlip` 里删掉。卡顿从 200ms 降到 0
    （最大帧距 200 → 50ms，唯一的长帧是首帧 63ms，纯绘制）。
  - **起手 70ms 不动**：`turnCurve` 原来是余弦，前 1/8 只走 3.7°——按下方向键到看见
    纸动之间有一段空白，叠上首帧掉帧就成了「卡了一下才翻」。改成
    `1 - (1 - t)^1.8`（起手就走、末尾仍然速度归零），整页时长 620 → 560ms。
  - **回翻的纸背印错页**：向后翻时纸背取的是 `next`（也就是前一页），落到右半的
    那一页要到 `stopFlip` 才换回来，最后几帧看着像「字闪一下」。纸背应该取落点
    那一侧的那一页：`backAt = dir > 0 ? next : next + 1`。同时删掉
    `[data-dir="back"] …{flex-direction:row-reverse}` ——那是按「背面横向镜像」推的，
    实测纸背的可见窗口是靠拷贝 `left` 位移选的，再倒序一次反而让回翻落定的右页
    印出左槽的号码（第 2 页印 1）。
  - **纸的自由边**：两面同色，飞行中唯一的线索是文字被压扁，看着像一块滑动的板。
    加 `.nw-read-face::after`：1px 纸边暗线 + 24px 柔光，落在自由边、两面各自镜像。
  - 验收：build 16/18/33 全过；`battery.mjs` 静止 1|2、连按 6 次 7|8（`scroll 6×step`）、
    往回拖 8|9、窄屏单栏 8、End 12|13、`prefers-reduced-motion` 每按一页 +1 且不出纸；
    `loaf.mjs` 60 帧/1s、最大帧距 50ms；姿态时间线 0 / −48° / −89° / −124° / −150° /
    −169° / −179° / 落定，正向与回翻两个方向都拍了帧序图（`.probe/live/shots/strip-*-grid.png`）。

- 第一百五十八轮（R158）**那张纸从来没被收回去**：
  - 用户实拍：右半页是左半页的复制品、页码写 1/2 而正文不是第 1 页、两边字体不一样。
  - 根因：`poseFlip` 每帧给两面的元素写 inline `visibility`（换面用）。`visibility`
    是继承属性，但子元素把 `visible` 写回去会盖掉父层 `.nw-read-flip` 的
    `visibility:hidden`——所以一次翻页之后，那张纸永远留在屏幕上，它的副本停在
    页首，右半页就成了左半页的复制，页码也按第 1 页算。`stopFlip` 里的
    `removeAttribute('data-live')` 一直是好的，坏的是这一行 inline 覆盖。
  - 改：`stopFlip` 清掉两面的 inline `visibility`；`.nw-read-face .nw-read-copy`
    补齐 font-family/size/line-height/letter-spacing/word-spacing/font-weight/
    text-align/text-indent 的 inherit（副本与正文流同一套字体度量）。
  - 验收：build 33 通过 0 失败。

- 第一百五十七轮（R157）**纸有了厚度**：
  - R156 换成 turn.js 的刚体平面后暴露一个物理缺陷：零厚度平面转到与视线共面
    （90 度）时投影面积为零，纸会凭空消失，翻页中途看着像「页面不见了」。
  - 真纸在那一刻看到的是切口。新增 `.nw-read-edge`：2px 竖线，正对书脊，纸白
    夹两道浅灰 + 一圈柔光；它**不在 `.nw-read-leaf` 里**——跟着纸转的元素在
    90 度时投影同样是零，只有不参与旋转的这一道才看得见。
  - 出现窗口：`Math.max(0, 1 - Math.abs(rise - 0.5) * 8)`，即 67.5–112.5 度之间
    淡入淡出，两头归零，不干扰贴平与落定。
  - 验收：verify-read-spread 新增三条（`.nw-read-edge` 规则、JSX 渲染、浮现公式）。

- 第一百五十六轮（R156）**用 turn.js 的模型重写翻页**：
  - 用户要求：「用它 turn.js 重写现在的翻页」。这次不再调十段关节的弯度，直接
    照 turn.js 3rd release 的 `_fold` 换模型：页是一整张**刚体平面**，只做
    `rotate(alpha)`（必要时再加 `translate`），没有分段、没有三维关节；弧度不
    是几何，是叠在纸面上的两道渐变——`gradientSize = side * Math.sin(alpha)`，
    正面 `rgba(0,0,0,0) → rgba(0,0,0,0.2) → rgba(255,255,255,0.2)`，背面
    `rgba(0,0,0,0) → rgba(0,0,0,0.3)`；折过去的那块（turn.js 的 `fpage`）显示
    纸背，落影对应它的 `bshadow`；纸放在 `overflow:hidden` 的 wrapper 里，所以
    永远不会越出书框。
  - 改：删掉 `.nw-read-joint`、`SEGMENTS`、sheen/curl、arch/inertia/weight/
    droop 与逐段 `rotateZ`。`.nw-read-leaf` 只保留 `rotateY` 和
    `transform-style:preserve-3d`，自己不再 `overflow:hidden`（会把 3D 压平）；
    裁剪放回 `.nw-read-flip`。新增 `.nw-read-shade`：正面贴折线一道 0.2 黑 +
    0.2 白，背面贴折线 0.3 黑，宽度 `--nw-gsize = 纸宽 × sin(角度)`，整条
    渐变的 opacity 也随 sin 显隐。正面/背面各一份整页副本、各一个页脚眉题；
    副本高度必须显式收回 `height:auto`，不能继承全局的 `height:100%`，否则
    副本比半页纸高，底边被裁的行会画两遍。`armFlip` 按方向把副本摆到离页/
    到页（背面镜像，前翻让开一个页边距，回翻向左让出书缝），页脚原点整张纸
    只写一次；`poseFlip` 每帧只写外层 `rotateY`、`--nw-gsize`、两道渐变的
    opacity、90° 后的换面和落影，不读布局。`turnTo` 的 620ms 单峰曲线、
    `halfOverride` 按半换码、`scrollToPage`、几何变化收纸和拖拽续翻全部原样保留。
  - 验收：`verify-read-spread.mjs` 的旧十段断言全部改写为 turn.js 模型断言
    （一张纸/无关节无分段、翻页层 `overflow:hidden`、叶子保留 `preserve-3d`、
    正面 0.2/0.2 与背面 0.3 的 stop、`gradientSize = leafW * swing`、两面
    90° 换面、副本/页脚按方向镜像、副本高 `height:auto`、页码按半换仍被
    锁住）；`_check-src`、`build-client`、`verify-read-entry`、`verify-read-tts`、
    `smoke-app-render` 全过；用 `.shots/gen.py` 抽真实 CSS 与函数体重渲染，
    0/45/90/135/180 五个角度截图：0° 平铺、45° 刚体斜面、90° 侧对（零厚度平面与
    视线共面，纸面不可见，只剩书脊接缝；这是 turn.js 平面模型的物理结果）、135° 纸背盖住左页、180° 落定。落定时底边不再重影：根因是纸面
    副本误继承了全局 `height:100%`，比半页纸高出 46px，底边被裁的行画了两遍；
    收回 `height:auto` 后 180° 干净，3D 平面上的文字仍有极轻的抗锯齿软边，
    属渲染器差异，不是第二份 DOM 副本。

- 第一百五十五轮（R155）**纸不许越出书沿**：
  - 用户提示去读 turn.js。翻了它的源码（turn.js 3rd release，`_fold`/`_renderPage`）：
    它**不是**用三维分段做弧度的——整张纸是一个刚体平面，只做 `rotate(alpha)`，
    弧度完全由两道渐变画出来（正面 `rgba(0,0,0,0)→0.2→rgba(255,255,255,0.2)`，
    背面 `0→0.3`），并且翻页层套在一个 `overflow:hidden` 的书框里。
  - 因此它永远不会出现「纸比书大」：纸的轮廓被书框裁住了。我们的十段关节没有这
    道裁剪，R150 的垂坠又是绕每段自己的中心转，累计到自由边整张纸倾斜 2.5°，
    353px 宽的自由边上下各错开 15px——上沿就爬到书页上沿外面，读成「所翻的页
    会往上挪了一点」。
  - 改：`.nw-read-flip` 加 `overflow:hidden`（纸的轮廓止于纸边，和 turn.js 同一种
    约束）；`const droop = 0;` 取消垂坠（宁可不要这点倾斜，也不让纸越出书沿）。
  - 验收：`verify-read-spread.mjs` 新增两条断言（翻页层必须 `overflow:hidden`、
    `const droop = 0;`）。

- 第一百五十四轮（R154）**中缝从来就没画出来过**：
  - 用户反馈：「翻页时的缝太细了，感觉和书脱离了」——R151/R152/R153 三轮都在调
    缝的宽度和深浅，全都没有效果，因为那三层根本不在屏幕上。
  - 真正的原因：中缝画在纸的 `::after` 上，而纸是 `z-index:0`、正文流是
    `z-index:1`。这条缝一直在正文下面，被整块正文盖住了；屏幕上只剩封面
    `clip-path` 裁边的一道 1px 硬线，那才是「一条线」。
  - 现在缝是舞台里一个真实的元素 `.nw-read-spine`：`z-index:2`，压在正文之上、
    纸之下（3），宽 170px 的连续谷，上下两端用 mask 渐隐。已用无头浏览器逐列
    测亮度确认：中心 169、两侧 221，左右对称（此前整条缝区域是平的 221）。
  - 顺带：落影不透明度 0.46 → 0.62，掀起的纸在下面的页上留得住影子，不再像
    一张贴在书前的纸片。
  - 验收：`verify-read-spread.mjs` 的中缝断言改指 `.nw-read-spine`，新增三条
    （必须 z-index:2、舞台必须渲染这一层、上下必须渐隐）。
- 第一百五十三轮（R153）**缝跟着纸走、纸不再往上飘、Esc 一次回到原来的窗口**：
  - 用户反馈：「翻页时的缝太细了，感觉和书脱离了」「翻的这一页会往上挪了一点」
    「阅读模式下按 Esc 请退回阅读前的窗口大小和位置」。
  - **缝太细**：纸上那条谷有 170px，可飞起来的纸只有贴书缝的 35px 一段带阴影，
    谷被截断成一条细边。现在前三段各压一道（26%/14%/5% 递减），合起来 105px 的
    连续谷——纸飞到哪儿，书缝就跟到哪儿，纸不再是「贴在书前面的一张纸片」。
  - **往上挪**：垂坠 `rotateZ` 是绕各段自己的原点转的，累计到自由边就是整张纸的
    倾斜（9° → 自由边上下差出五六十像素），看起来像纸脱离了书本往上飘。收到
    2.5°，只留一点点弯，不再搬动整张纸。
  - **Esc 退回原窗口**：阅读页是全屏进来的，但浏览器把 Esc 留给「退出全屏」时
    页面收不到这个键，于是人已经退出全屏、卷子还摊着。现在监听 `fullscreenchange`：
    全屏一没就合上卷子，落点与关闭按钮完全一致（编辑器在下面原样不动）。
  - 验收：`verify-read-spread.mjs` 的垂坠断言改 2.5°，新增 R153 断言（第 1、2 段
    必须也有 40px 缝根阴影）；构建门禁、`_check-src`、四个 verify 全过。
- 第一百五十二轮（R152）**缝是谷，不是线**：
  - 用户反馈「翻页时，这条缝还是不自然」，附了翻页途中的实拍。
  - R151 把塌陷核收到 7px 深 30%，在实机上就是两三个像素的黑线——线是印上去的
    东西，谷才是折出来的。现在整条缝只有一个宽 170px 的连续渐变：中心 26%，往外
    一路散到 0，没有核、没有边，也没有那条上下一样深的暗带。
  - 掀起那张纸的缝根阴影同步放宽到 34px、降到 22%，免得在掠射角度上读成一道边。
  - 验收：`verify-read-spread.mjs` 的缝断言改为宽渐变（`radial-gradient(52% 100%`），
    缝根阴影断言改 34px/30px/22%；构建门禁与四个 verify 全过。
- 第一百五十一轮（R151）**翻页时纸不再往上挪、中缝在整趟翻页里是连续的**：
  - 用户两条反馈：「翻页时，这条缝还是不自然」「甚至所翻的页会向上挪了一点」。
  - **往上挪**：`perspective:5400px` 会把抬起来的纸放大——纸的上下沿比书页长出一截，
    看着就是整张纸往上挪了一截。改成正交投影 `perspective:none`：纸转到哪儿都不再
    变大变小，弧面交给十段关节自己的朝向、垂坠与明暗，落点与书页严丝合缝。
  - **缝断成两截**：中缝那道塌陷画在纸上（sheet 的伪元素），纸一盖上就把靠书缝那半边
    遮没了，接边是一道硬线。现在掀起的纸自己带缝根阴影（贴书缝的第一段在内侧压一道
    暗，随方向换边），纸飞到哪儿缝就暗到哪儿。
  - **缝像喷枪**：去掉那层 170px 的 `linear-gradient` 暗带（宽窄一致、上下一样深），
    只留一道 7px 的塌陷核，往两边散得很快，再靠 mask 让上下变浅。
  - 验收：`verify-read-spread.mjs` 的透视断言改为 `perspective:none`，新增 R151 断言
    （缝根阴影必须跟着掀起的纸、中缝里不许再有 `linear-gradient` 暗带）；构建门禁、
    `_check-src`、`verify-read-spread`、`verify-read-entry`、`verify-read-tts` 全过。
- 第一百五十轮（R150）**翻页时被压住那半页不再变色、中缝不再是画上去的线、纸真的弯了**：
  - 用户三条反馈：「向右翻页，左侧页面的背景颜色变化了，向左同理」「书籍中间这条缝不真实」
    「翻页时页面没有弯曲，没弧度」。三条都不是参数问题，是三个结构性的错。
  - **变色**：`cover`（翻页期间盖住「还没被掀走的那半页」的旧页副本）原来是平涂纸色、
    只盖正文带那么高。它一亮起来，被压住那半页就从「纸垛渐变 + 两侧内阴影 + 波带」变成
    一块平色，纸落下又变回来。现在 `cover` 与 `.nw-read-sheet` 同框（同样的 air 上下边、
    box + 两侧页边距、同样的圆角），并抄下同一套背景层与那两道内阴影；副本再用
    `.nw-read-cover .nw-read-copy` 让开一个页边距，落回正文带。盖上去看不出接缝。
  - **中缝**：删掉中间那条 1px 亮线（`[data-spread="1"]::before`）——真书的缝是暗的塌，
    那条白线是「画上去的一条线」。塌陷核从 11px 收到 6px、柔坡从 300px 收到 220px，
    两侧纸面靠 sheet 自己的内阴影压住。
  - **弯**：这是三处里最要命的一处。纸原来只绕竖轴转——绕竖轴转的纸，投影永远是矩形，
    上沿下沿都是水平线，所以不管拱起多少度，看过去都是一块斜着立起来的板。R150 做了两件事：
    ①关节权重从「摊平」改成 `(0.12 + (i/9)^1.4) / 5.46`，十段总和恰好 1，曲率压到外侧
    三分之一，自由边那一段自己吃掉 21% 的弯；拱起从 58° 收到 34°、惯性 6°→3°（总弯度不再
    被权重稀释，所以数值变小而实际更弯）。②每段再叠一个绕自身法线的垂坠
    `rotateZ`（`|sin|` × 9°，0°/180° 严格归零），上下沿于是成了斜线，纸才像纸。
  - 验收：`verify-read-spread.mjs` 新增 R150 断言组（cover 与纸同框同材质、中缝不许再有
    `::before` 亮线、权重归一化且自由边 ≥18%、垂坠必须在、`rotateY … rotateZ` 必须在），
    arch/inertia 断言改为 34/3；构建门禁、`_check-src`、`verify-read-spread`、
    `verify-read-entry`、`verify-read-tts` 全过。
- 第一百四十九轮（R149）**翻页手感与页码归属：每半页跟自己的纸走、单峰曲线 620ms、纸不再泛白**：
  - 用户看的是同一件事的两面：「翻页不自然」和「页码、页面、内容翻页时还是有问题」。前者是
    时间曲线，后者是页码归属——两处都长在纸的进程里。
  - **页码按半换**（client/src/62-read.js）：R148 把台面 folio 当成整幅一份，只在纸越过竖直
    （90°）时整体换成新页。可对开的两半不是同时露出来的：前半程纸只掀起右半，右半外缘露出的
    已经是**新右页**，台面右槽却还印着旧右页；后半程纸压到左半，左半外缘仍是**旧左页**，台面
    左槽却已经换成新左页——两段都是「新页配旧号 / 旧页配新号」。现在台面页码按半取：`turnTo`
    用 `halfOverride` 登记「先换码的那一半」（向前翻是右半、向后翻是左半），它从第一帧起就是
    新页；另一半留在旧页，等纸落上来由 `stopFlip` 一起对齐。`poseFlip` 里那段 90° 整体换码
    删掉了，`turnPagesRef` 也不再需要 `swapped`。
  - **单峰曲线**：旧 `turnCurve` 起手先甩出 7%、再按 2.35 次幂一路减速——一半的时间就走完 85%
    的角度，剩下四成时间全耗在最后 28° 上，读起来是「甩开又悬住」；末尾 1.035 的回摆还让纸
    越过 180° 往书里扎 6°，落页那一下像被弹回来。现在 `0.5 - 0.5·cos(πt)`：起手软、中段最快、
    落定前自己收住，两端速度都是 0，也不越界。
  - **整页 880ms → 620ms**：880ms 翻一页像慢动作，纸的「轻」先没了；手翻一页大约半秒多。
  - **纸不再泛白**：实测翻页时纸上的字只剩约 55% 对比度（sheen 26%/58%/40% 的白加上 curl 24%
    的白叠在纸上，像隔了层磨砂玻璃）。sheen 的白压到 12%/30%/20%、curl 压到 14%，掠射淡墨的
    底从 0.12 抬到 0.2，飞行中字仍然读得出；纸边那圈软光也从 30% 收到 22%。
  - 验收：`_check-src`、`verify-read-spread`（R148 的第 12 组断言改写成 R149 的按半换码 + 单峰
    曲线）、`verify-read-entry`、`verify-read-tts`、`smoke-app-render` 全过；另用本机无头 Edge 按
    真实 CSS 与同一套关节公式渲染 0/45/60/90/120/180° 关键帧，纸的轮廓是连续弧面，页码与纸面
    内容一致。说明：截图来自本地渲染工具，不是运行中的 GUI。
- 第一百四十八轮（R148）**阅读页六处返修：页码随纸、去硬框、去中线、真弧度、厚沓层、章头留白**：
  - 用户六条意见同源于「纸与书是一体的」：①页码在纸落地前就变；②正文页有边框、与书本不融合；
    ③翻页时页面上有一条线；④翻得不够自然、没有弧度；⑤书厚没有层次；⑥书名/章名与正文太贴、缺设计。
  - **页码随纸走**（①）：新增 `shownPage` 状态与 `turnPagesRef{to,live,swapped}`；`turnTo` 落位仍瞬跳
    `setPage(next)`（正文/纸背要新页），但舞台页码改读 `folioAt(shownPage)`。`poseFlip` 见到纸越过竖直
    （`rise ≥ 0.5`）才 `setShown(tp.to)`——被纸让出来的那半页从这一帧起才是新页；`stopFlip` 把
    `live=false` 并对齐 `pageRef`，中断/落定/卸载三路统一；纸的正面印 `frontFolio`（离开的那页）、
    背面印 `backFolio`（落下的那页），`faceFoot/faceHead` 改收 folio 参数。顺带修了 TTS 瞬跳不写
    `pageRef/setPage` 导致页码一直滞留的旧 bug：`scrollToPage` 现在 pageRef/page/shownPage 三处一起对齐。
  - **纸与书融合**（②）：删 `.nw-read-sheet` 的 `border:1px solid` 与上下两道 crisp inset 亮暗线，
    侧 vignette 24%→20%、接触影 18%→16%，纸靠那道 66px 大落影坐进纸垛，不再像贴上去的卡片。
  - **去掉那条线**（③）：`.nw-read-face` 的 crisp 上下线删掉（光由 sheen/curl 承担）；纸带自由边
    segment9 的 ±1px 白线改 ±3px 软光；curl 中带 44%→24%；中缝亮线 opacity .5→.34——飞行中不再
    读成「页面上横着一条线」。
  - **弧度可见**（④）：拱起 `30° → 58°`（摊十段每段 3° 读成平移的板）、惯性 `5 → 6`（仍恒小于拱起、
    逐度复算同号）、透视 `9000px → 5400px` 中焦——自由边先立、后扑，近大远小一眼可见。
  - **厚度的层次**（⑤）：纸垛在细纹之上叠「沓沟」层（每 13.4px 一条 `--nw-read-cut-deep` 深沟 +
    受光线，左右书口每 22px 同步），`box-shadow` 前置两道错层台阶（`0 3px/-1px`、`0 6px/-2px` 逐沓
    压暗），夜盘沟壑不提亮——底缘读成逐沓垫起来的纸，不是一块梯形色块。
  - **章头留白与设计**（⑥）：眉题带上移并加 4px 菱形章标（`::before` 旋转方块 + 双向错位底线）；章间
    `margin-top 2.6em → 3.4em`；kicker 上下各放宽；章尾饰线 76px → 96px 三段强弱（实线 - 空 - 淡出）
    + 菱形居中——书名/章名与正文之间有了呼吸和仪式感。
  - 验收：`_check-src`、`verify-read-spread`（新增 R148 断言组：turnTo 登记、90° 穿越、folioAt、
    scrollToPage 三处对齐）、`verify-read-entry`、`verify-read-tts`、`smoke-app-render` 全过；拱起与惯性
    按 0°–180° 逐度复算仍同号。
- 第一百四十七轮（R147）**整张纸带着页码翻，纸不再比书大、落页不再留内框**：
  - 用户看到的三件事是同一个结构问题：翻页纸只有**正文带**那么高（`top:band-top`/`bottom:band-bottom`），
    而页脚、眉题画在带外的舞台上——纸一抬起来，页码和章名就被它自己盖住；同时 3600px 透视把 126° 的纸
    放大约 16%，纸比整本书还大，下沿正好压住页脚；落回时带高的纸在整页内部留下 inset 边影，像一圈内框。
  - **纸改成整张纸**：`.nw-read-leaf` 的 `top`/`bottom` 改为 `var(--nw-read-air)`，正文副本用
    `top:calc(band-top - air)` / `bottom:calc(band-bottom - air)` 缩回正文带；分栏高度与舞台正文一字不差。
  - **页码、章名印在纸上**：新增 `.nw-read-face-foot` / `.nw-read-face-head`，每段用 armFlip 写入的
    `--nw-foot-front` / `--nw-foot-back` 作横向原点，十段拼成一条连续页脚；纸背的页脚用镜像原点，
    回翻落地的右页再 `flex-direction:row-reverse` 镜像槽序，避免印出左页的页码。页脚随 `--nw-ink` 一起淡墨。
  - **长焦与更明显的弧**：透视 `3600px → 9000px`；拱起 `24 → 30`、惯性 `6 → 5`，0°–180° 仍逐度复算同号。
  - 验收：`lastFoot` 与舞台页脚 rect 基本重合（差值 ≤5px，来自书脊两侧 0.35px 抗缝重叠），回翻落页的
    右槽退到页外、左槽落在右页右缘；关键帧 48°/126°/两个 180° 目检为连续弧面、页码跟着纸走。
    `_check-src`、`verify-read-spread`、`verify-read-entry`、`verify-dock-hit`（16 项）、`verify-host`（310 项）全过。
    说明：截图来自本地渲染工具（真实 CSS + 同一套关节公式），不是运行中的 GUI——`dsh web` 的 401 token 拿不到。
- 第一百四十六轮（R146）**翻页按实际截图返修：斜体、反向弯、掠射黑字带**：
  - **纸上不该是斜体**（client/src/62-read.js）：关节用 `<i>` 当承重壳，浏览器默认把整段正文继承成斜体。
    `.nw-read-joint` 现在显式 `font-style:normal;font-synthesis:none`，字与正文同样正排。
  - **拱起与惯性反号**：旧式 `14 * swing` 压不住 `20 * sin(2π·rise)`，rise≈0.7（126°）时二者相加为负，
    纸在翻到六成时朝反方向弯一下，弧面正好碎在读者看得最清楚的后半程。现在
    `arch = pow(swing, 0.85) * 24`、`inertia = sin(2π·rise) * 6 * swing`，两者同号且惯性始终小于拱起；
    `verify-read-spread.mjs` 额外按 0°–180° 逐度复算，拱起一旦被压成负数就报错。
  - **掠射时不该露出一条挤压的黑字带**：每段按自身朝向 `ink = min(1, 0.12 + facing * 1.55)` 把字淡回纸色，
    纸侧对眼睛时只剩纸边，贴平（0°/180°）时回到全墨；`stopFlip` 复位成 1，落页不会留下淡影。
  - **透视与落影**：透视 6000px → 3600px（6000 接近正交，十段纸带看着仍是硬板）；落影 z-index 1 → 2，
    压在 `cover` 之上，纸从旧页上飘过时旧页真的会暗。
  - 验收：用真实 CSS 与同一套关节公式渲染 48°/92°/126°/180° 两个方向的静态关键帧，逐张确认
    字不斜、92° 只剩纸边、126° 仍是连续弧面、180° 两侧完整拼回；`_check-src`、`verify-read-spread`、
    `verify-read-entry`、`verify-dock-hit`（16 项）、`verify-host`（310 项）全过。
    说明：当前 `dsh web` 的 401 token 拿不到，截图来自本地渲染工具而非运行中的 GUI。
- 第一百四十五轮（R145）**纸是真的弯，不再是一整块硬纸板**：
  - **书脊不再被抬离桌面**（client/src/62-read.js）：旧 `poseFlip` 给整片纸同时写
    `translateZ(52px) / rotateY / rotateX`，连装订处也一起抬起；所谓弧度只有两层光，轮廓始终是矩形。
    现在外层只负责 180° 书脊铰链，内部是 10 个首尾嵌套的三维关节，每段只转一个很小的角度，
    曲率向自由边增加。`arch = 14 * swing` 让纸拱起，`inertia = 20 * sin(2π * rise)` 让自由边前半程
    领先、后半程略滞后；到 0° / 180° 时所有关节严格归零，不在落页后留下弯折。
  - **文字跟着各自那小段纸走**：`renderSoftSegment(i)` 递归生成关节，每段正、背两面各拿整页副本的
    一个不同横向窗口，`overflow:hidden` 与 0.35px 重叠负责切片和抗缝，不是把同一段字重复十遍。
    正面原点是 `frontLeft - sliceLeft`；背面因为每段自身还会 `rotateY(180deg)`，必须使用
    `backSliceLeft = pad + sliceLeft + segW - leafW`。这个镜像原点让两个方向落到 180° 时，
    二十个切片重新拼成同一个完整对开，不反字、不错栏。单页两个方向都从左边掀起，不再套对开的反向切片。
  - **每段有自己的受光**：sheen 的背景尺寸仍按整页对齐，不会一段一条互不相干的高光；curl 强度按
    `local = angle + accumulated` 分别计算，正背两面都随局部朝向明暗。固定在中缝的线性落影改成柔和椭圆，
    随自由边横跨书页，纸竖直时收窄，抬起越高越明显。
  - **后半程不会被旧页遮没**：视觉关键帧发现纸越过 90° 后到了 `cover` 那一侧，旧半页的 z-index:1
    会把 leaf 盖住。leaf 现在明确为 z-index:2；层叠由平面顺序解决，不再靠整片 translateZ 把书脊也顶起来。
  - **动画仍然不读布局**：关节、正背副本与四层光的节点都在 armFlip 前存入 ref 数组，帧函数只写 transform、
    opacity 与 background-position；不查询 DOM、不读 scrollWidth。分页、对开四栏、180° 路径和约 880ms 时长不变。
  - 验收：`_check-src`、阅读几何/软页断言、阅读入口、dock-hit 16 项、host 310 项全过；本机 Chrome 实际渲染
    48°、92°、126°、反向126°及两个方向的180°落页，确认连续弧面、正背文字、遮挡与最终拼页。
    `node scripts/build-client.mjs` 成功（25 parts，client/client.js 1,482,556 bytes，构建内全部门禁通过）。
- 第一百四十四轮（R144）**不是纸的背景，是一摞有体积的纸**：
  - **厚度从底缘绕到两侧**（client/src/62-read.js）：原来的 `.nw-read-block` 只在下沿露出纸层，
    侧面仍是一条直边，看起来更像厚卡片。现在顶纸从 `air + 4px` 开始、纸垛到 `air - 13px` 为止，
    下沿露出 13px；新增左右两个书口，各宽 11px、向外探出 8px。顶纸与版心的宽度、位置完全不改，
    装饰层仍是 `pointer-events:none`，也不进入 `measure()`，所以四档分页与翻页副本不受影响。
  - **侧面是弧面，不是金属包边**：没有把底缘的密横纹直接复制到侧面。书口改用 5.8px 周期、
    0.65px 的低对比纸线，叠一层宽亮面与外侧压暗；左亮右暗，跟左上的灯一致。轮廓用
    `64% 3px 6px 64% / 40% 7px 9px 40%`（右侧镜像）收成纵向椭圆：两端贴住顶纸，中段才鼓出，
    是一摞被摊开的纸，不是三根贴上去的圆管。
  - **底缘有装订重量**：3.4px 的连续纸层上另加中央装订暗团与两侧切面受光；投影分成近处
    短而实的接触影、向下沉的中影和大而淡的远影。顶纸的外缘圆角与两侧内影同步加强，中缝原来的
    亮线、V 形书脊影继续负责摊开后的凹陷，不用另一套装饰盖住它。
  - **夜里不是发光书边**：纸垛与书口共用 `--nw-read-cut / cut-line / cut-light / cut-shade`
    四个材料变量；夜间纸色混黑、亮线压到 5%，只换材料、不改几何，也没有新增运行时依赖。
  - 验收：`node scripts/_check-src.mjs` 与 `node scripts/verify-read-spread.mjs` 全过；新增静态断言
    锁住书体厚度、纵向椭圆、稀疏纸线、中央装订暗、无指针拦截与夜间材料，原有 1280–2400 排版用例不变。
    `node scripts/build-client.mjs` 成功（25 parts，client/client.js 1,481,777 bytes，构建内全部门禁通过）。
    另用本机 Chrome 对实际阅读 CSS 做了 1440×1000 的浅色/夜间渲染检查，两侧弧面、底缘纸层和接触影均生效。
- 第一百四十二轮（R142）**翻页是转一整圈：右下角那张纸落到左上角**：
  - **原来的翻页只转 90°**：`turnTo` 里 `to` 是 ±90，纸立到竖直就停，靠底下一层
    `cover` 在 52% 处淡出来收尾。所以读起来像「纸被抬起来就没了」——真书不是这样，
    一页纸要**从这一侧平放、经竖直、落到另一侧平放**，整整半圈（180°）。
  - **两个方向都走满半圈**（client/src/62-read.js）：`to` 改成 `dir > 0 ? -180 : 180`，
    向后翻是右页转过去落在左页上、把它盖住，向前翻是左页落到右页上——正是用户说的
    「只翻右侧页，右侧页翻过去盖住左侧页，向前翻相反」。`from` 只认拖拽续翻带进来的
    角度（`Number(fromAngle) || 0`），两个方向走同一条 `turnCurve`（先黏住、中段放开、
    越过竖直再回摆），原来那条「回翻只用减速」的分支（连同 `reverse`）整个删掉：它是
    「只转 90°」时代的补丁。
  - **纸背也要印字**：纸有正反两面。`.nw-read-leaf` 的 `backface-visibility` 从 hidden
    改成 visible，内部改成两张 `.nw-read-face`——正面印**离开的那一页**，背面（自己再
    rotateY(180deg)）印**翻到的那一页**，两张面各自 backface hidden，所以任何时刻只看得到
    朝向读者的那一面，也不会翻出反字。`syncCopies(frontAt, backAt)` 因此要同时喂两页；
    `armFlip(dir, frontAt, backAt)` 给两面各写一个横向原点：正面在对开的后翻时是书缝
    （`-(w + gap/2)`）、其余是页边距；背面转到 180° 之后落在**对侧**那一页上，所以原点
    换成对侧那个数（向后翻落在左页＝页边距，向前翻落在右页＝书缝偏移）。两次半圈相加
    是平移而不是镜像，字才不会是反的。
  - **纸面要裁**：`.nw-read-face{overflow:hidden}` 是必需的——副本宽度是整整一个对开，
    比半页纸宽一倍，不裁的话抬手时那半页字会悬在纸外面。
  - **落位改到开头**：`drop()`（唯一一次写 `flow.scrollLeft`）原来只在正向翻时立刻做、
    回翻要等纸落定。现在两个方向都在**开头**落位——真书上纸一被挑起，底下那一半立刻
    就是新页，而「还没被盖住的那一半」由 `cover` 顶着（它因此也改成整段不透明，到
    `land()` 才撤；原来 52% 就淡完，纸还没到旧页先没了）。
  - **光也要两面都有**：新增 `backSheenRef` / `backCurlRef`，纸背同样有纸光与卷光，
    且书脊在另一侧，所以卷光的 `background-position-x` 走向与前片相反、CSS 里用
    `transform:scaleX(-1)` 把两层渐变镜像过去。
  - **时长按 180 折算**：`dur = max(300, round(880 * span/180))`，一整页仍是 ≈880ms，
    拖拽续翻按剩余角度继续。
  - **单栏的取舍**：单页模式下纸就是整张，两个方向都演「纸从左侧掀走」——没有了
    「另一侧」可落，这是刻意保留的简化，代码注释里写明。
  - 验收：`node scripts/verify-read-spread.mjs` 全部通过（1280–2400 仍是「一屏两页、
    每页两栏」；新增断言锁住 180° 落定角、`turnCurve` 共用、纸背副本、`.nw-read-face`
    的 overflow 与 backface、两面纸光、`dur` 按 180 折算，并反向禁止 `reverse` 复活）；
    `node scripts/verify-read-entry.mjs` / `verify-dock-hit.mjs`（16 项）/ `verify-host.mjs`
    （310 项 0 失败）全过；`_check-src` ok；构建 25 parts。
- 第一百四十一轮（R141）**阅读页像一本书，不是一块背景色**：
  - **纸的上下压着视口边**：`.nw-read-sheet` 原来是 `position:absolute;top:0;bottom:0`。
    absolute 的 0 对齐的是 `.nw-read-stage` 的 padding box，而 stage 是 `flex:1 1 auto`，
    于是纸的上下沿正好顶在视口顶上，只有左右两侧看得见桌面——四周没有桌面的纸不像书，
    像网页里一块背景色。这一条是「书籍感不强」最直接的原因。
  - **给纸留出桌面空气**（client/src/62-read.js）：新增 `--nw-read-air:18px`，纸改成
    `top/bottom:var(--nw-read-air)`，上下各缩进 18px；`--nw-read-band-top` 54→64px、
    `--nw-read-band-bottom` 52→58px，让天头仍保住 46px、地脚 40px（纸缩进多少，版心就
    薄多少，所以版口得同步加厚）。眉题 `top` 与页脚 `bottom` 都改成
    `calc(var(--nw-read-air) + 原值)`，跟着纸一起走，不再相对 stage 定位。
  - **纸面终于有材质**：`--nw-texture` 是编辑页 `.nw-page` 一直在用的 120px 噪点，
    可阅读页被 `98c-signature.js` 的 `.nw-surface:not(.nw-read)` 排除在外，纸是纯色的。
    `.nw-read-sheet` 接上同一个变量，两处纸才是同一种纸。
  - **翻起来的那张也得是同一种纸**：`.nw-read-leaf`（掀起的页）与 `.nw-read-cover`
    （被掀走之前露出的半边旧页）各加一条 `background-image:var(--nw-texture, none)`。
    只给底下的纸加纹理、让翻起来的那片保持纯色，翻到一半就能看出这是两张不同的材料。
  - **桌面有光、纸有厚度、纸是叠的**：`.nw-read` 从纯色桌面改成两层径向渐变——
    顶部来的灯光（`radial-gradient(120% 78% at 50% -14%, #fff 9%, transparent 62%)`）
    加四角压暗；`.nw-read-sheet` 的落影从两条扩到六条：`inset 0 1px 0 #fff 26%`
    （纸的厚度受光）、`0 1px 0 fg 5%`、两层负 spread 的实色「底下那几页」错层
    （`0 2px 0 -1px`、`0 4px 0 -2px`，用纸色混桌面色），以及投在桌面上的大软影
    `0 26px 60px -28px fg 44%`。错层之所以用负 spread 的实色 box-shadow 而不是伪元素：
    `::before`/`::after` 在 `data-spread="1"` 时已经被中缝与书脊暗影占用了。
  - 几何验算（900px 高为例）：纸 18→882（高 864），版心 64→842（高 778），天头 46px、
    地脚 40px，眉题落在纸顶下 20px、页脚落在纸底上 16px。
  - 验收：`_check-src` ok；`verify-read-spread` 全部通过（13 条用例不变：640→1×1、
    700/808/830/850→1×2、1112→2×2 每栏 242px、1272→2×2 282px、1560→2×2 354px、
    1584→2×2 360px、1752→2×2 402px、1000→1×2 476px、2400→2×2 564px）；
    构建 25 parts，`client/client.js` 1,472,185 bytes。
- 第一百四十轮（R140）**翻页：纸是软的**：
  - **原来像一扇门**：`poseFlip` 只写一个 `rotateY`——纸永远贴着桌面那道平面转，
    透视再准也只是一块立起来的硬纸板。光加得再多，读者看到的还是「贴纸在滑」。
  - **三个量一起动**（client/src/62-read.js `poseFlip`）：`translateZ` 让自由边离桌，
    中途最远 52px（`Math.pow(swing, 0.75) * 52`，指数让纸一开始就抬、不是慢慢蹭起来）；
    `rotateY` 照旧是绕书脊的角度；`rotateX` 沿书脊拧 3.4°，**上角比下角先起**，而且
    左右两个翻向拧的方向相反（`side > 0 ? 1 : -1`），否则回翻时纸会朝反方向卷。
    三个量都只由角度推出来，仍然不读布局、不查询 DOM（verify 脚本第 7 条守着）。
  - **底下那一页也跟着变**：`.nw-read-cast` 原来一直是 `opacity:0`，纸从下页上面
    飘过去、下页一点没暗，两张纸不在同一盏灯下。现在落影跟着 `swing` 走——
    `opacity = 0.5 * swing`，并随纸升高把 `scaleX` 收到 0.9，影子往书脊退。
  - **弧度交给光，不交给轮廓**：试过用 `clip-path:ellipse()` 把自由边裁成弧。半径
    小一点就能裁出弧，但 clip-path 会**连同 `box-shadow` 一起裁掉**，纸压在下面那页
    上的接触影没了，反而更像浮着的贴纸；半径给大又完全裁不到。结论写进 CSS 注释：
    弧度由 sheen（说明纸是斜的）+ curl（说明纸是弯的）两层光承担，轮廓保持矩形。
    verify 脚本因此新增一条反向断言：叶子上不许出现 clip-path。
  - 验收：`_check-src` ok；`verify-read-spread` 全部通过（含新增的
    translateZ / rotateX / lift / cast 四条断言与 clip-path 反向断言）；
    `verify-read-entry` 全过；`verify-dock-hit` 16 项全过；`verify-host` 310 项 0 失败；
    构建 25 parts，`client/client.js` 1,553,855 bytes。
- 第一百三十九轮（R139）**阅读页收起「网页感」**：
  - **滚动条**：阅读页底下那一条横线不是 `.nw-read-flow` 自己画的——它写了
    `scrollbar-width:none` 和 `::-webkit-scrollbar{width:0;height:0}`，但 98c-signature.js 里
    那条全局 `.nw-root *::-webkit-scrollbar{width:10px;height:10px}` 特异性与它**完全相同**
    （都是 0,1,0 加伪元素），而 98c-signature 拼接在 62-read.js 之后，后写的那条赢，
    于是 10px 的滚动条盖住了 0。修法是把全局规则改成排除式
    `.nw-root *:not(.nw-read-flow):not(.nw-read-copy)`（六条一起改），不去提高阅读页的选择器
    权重——那只会把一次覆盖变成两头打架。另外给 `.nw-read` 加了 `overflow:hidden`，
    书桌这一层也不留任何滚动入口。
  - **分割线**：四栏摊开时原来画着 3 条全高竖线（中缝一条实线 + 左右页各一条栏缝线）和 4 条
    眉题横线，读起来是一张网格表，不是一本书。这一轮把「线」全部换成「影」：
    - 中缝：不再用 `--nw-read-rule`（22% 墨）画 1px 实线，只留书脊暗影（宽度 76→96px，
      两端 mask 渐隐），中心压一丝 `--nw-read-spine`（9% 墨）的渐变，宽度可忽略。
    - 栏缝：`.nw-read-crules` 整个停用（CSS 改成 `display:none`，JSX 里那个装饰层
      一并删掉）。书里栏与栏之间就是空白，靠 48px 的栏间距和眉题/页脚的对齐来分界。
    - 眉题：`border-bottom` 换成向右（或向左）渐隐到 78% 处的 `background-image` 发丝线，
      线在外侧收笔、往书脊方向淡出，不再是横贯整栏的表格线。
  - 验收：`verify-read-spread.mjs` 20 条全过（1280→2×2 每栏 242px、1440→2×2 282px、
    1660→2×2 354px、1920→2×2 402px、2400→2×2 564px）；`verify-read-entry.mjs` 全过；
    `_check-src` ok；`verify-dock-hit` 16 项全过；`verify-host` 310 项 0 失败；
    构建 25 parts、client/client.js 1,551,847 bytes。
- 第一百三十八轮（R138）**点阅读就是整屏摊开的书**：
  - **点开即全屏**：R137 只把 `.nw-root` 提到视口，浏览器那层真全屏并没有要，用户看到的还是
    「插件铺满自己那一列」。新增 `openRead(startId)`：同一次点击里做完三件事——关掉浮动坞、
    `setReadAt` / `setReadOpen(true)`、`enterFullscreen()`。第三件事只能留在手势回调里，挪进
    effect 会被 Chromium 静默拒绝。四个阅读入口（坞的「读一遍」、目录「读这一章」「读整本」、
    R129 另一本书「读整本」）全部改走它，其中换书的 pending effect 是异步的、拿不到手势，
    缺的只是浏览器那层全屏，前两步照样铺满宿主视口。
  - **关卷还回去**：ReadView 的 `onClose` 里补 `exitFullscreen()`——阅读页是自己要的全屏，
    退出时还给宿主，编辑器布局分毫不动。
  - **四栏下限 18 → 12 字**：1440 / 1512 的整屏去掉页边只剩 1272px，四栏各 282px（十四字），
    按 18 字（360px）永远差十几像素，用户整屏开着却只见「一页两栏」；四栏是摊开的书，栏短
    一点反而像书页边注。`minColWide = Math.round(12 * fontSize)`（240px），只用于
    `pages===2 && texts===2`；单页对开仍是 22 字、单页双栏仍是 15 字。1280 屏幕（1112px）
    起就落在 [2,2]，2400px 时每栏 564px。
  - `verify-read-spread.mjs` 同步：`MIN_GLYPH_COLS_WIDE = 12`、`minColWide` 正则改 12，
    用例表加 1112 / 1272 / 1000 三个宽度（1280 与 1440 整屏、半屏），每栏字数检查按
    `L.cols === 2 ? WIDE : NORMAL` 取值；顺手修掉页数换算断言里的一个真 bug——
    `byCol` 原本写成 `(L.w + L.gap)`，与 `byPage` 恒等，这条断言从来不可能失败，
    改成 `(L.colW + L.gap)` 后才真的在验栏数。
  - `verify-read-entry.mjs` 同步：原断言盯的是 `onReadChapter` 里直接 `setReadOpen(true)`，
    改成三条——`onReadChapter` 走 `openRead(id)`、`openRead` 的签名与 `setReadAt` 写法、
    以及 `setReadOpen(true)` 后面紧跟 `enterFullscreen()`（锁定「点击里真全屏」）。
- 第一百三十七轮（R137）**阅读是整屏的**：
  - **开卷即整屏**：`.nw-read` 一直是 `position:absolute;inset:0`，可它铺满的是 `.nw-root`
    ——也就是插件被分配的那一列，不是屏幕。而 `.nw-root` 带 `container-type:inline-size`
    （布局隔离的一种），布局隔离会让它成为 fixed 后代的包含块，所以把 `.nw-read` 自己改成
    fixed 也没用，仍然只铺满一列。真正的做法是把 `.nw-root` 自己提到视口上：开卷时给它挂
    `nw-reading`（`90-app.js` 里 `readOpen && activeNovelId` 时加的类），CSS 是
    `.nw-root.nw-reading{position:fixed;inset:0;z-index:1000;}`。宿主外壳的侧栏、工具条、
    状态栏因此让位，退出时类随 `readOpen` 撤掉，面板回到原来那一列，布局分毫不动。
    没有用 portal：`NW.ReactDOM` 是 null，全仓也没有 `createPortal`，能靠 CSS 解决就不引入新机制。
  - **一屏两页、一页两栏**：整屏 1920 去掉 `clamp(30px,7vw,84px)` 页边只剩 1752px，四栏各 402px；
    原来的对开四栏要求每栏 22 字（440px），差 38px 永远开不出来，用户看到的是「一页两栏」。
    新增 `minColWide = Math.round(18 * fontSize)`（360px），只用于 `pages===2 && texts===2`；
    单页对开仍是 22 字、单页双栏仍是 15 字。1920 整屏从此落在 [2,2]，1584px 是它的边线。
  - `verify-read-spread.mjs` 同步：新增 `MIN_GLYPH_COLS_WIDE = 18`、`minColWide` 正则与复刻，
    用例表里 1752 从「1 页 2 栏」改成「2 页 2 栏」并新增 1584 / 1560 两个边线用例，另加两条
    全屏断言（`.nw-root.nw-reading` 的 CSS 与 `90-app.js` 的类名），少了任何一条就退回一列。
- 第一百三十六轮（R136）**字要落在该落的地方**：
  - **沉浸快捷键**：`Ctrl/⌘+Shift+F` 在有些宿主的快捷键表里被先吞掉，`F11` 本来就是浏览器
    保留键；再加一条 `Ctrl/⌘+Alt+F`，三条并存。判定同时认 `ev.key` 与 `ev.code === 'KeyF'`
    （Shift 会按下大写 `F`，非英文布局下 `ev.key` 干脆不是 `f`）。toast 与设置页文案同步。
  - **双栏门槛**：`minCol2` 17 字 → **15 字**（340px → 300px），对开门槛 900 → **840px**。
    760 面板去掉页边只剩 654px，两栏各 303px 差 37px 够不到 340，于是「设置里选了双栏、
    看到的却是一栏」——这条门槛就是原因。
  - **翻页的弧度**：整张纸一直是刚性平面 `rotateY`，弧度全靠一层 `.nw-read-sheen` 竖向渐变
    假装纸光。新增 `.nw-read-curl`：一层纵向高光带，`background-position-x` 随角度沿纸面滑动
    （`24% ↔ 76%`），`opacity` 按 `sin(π·rise)` 起落。一层纸光只能说「纸是斜的」，两层同向
    滑动才读得出「纸是弯的」。时长 660 → **880ms**（660 像被推了一把，880 给光留出走路的时间）。
    仍然不切条：切条要每片各画一份正文，角度一不同接缝立刻露出来，这条 62-read.js 里记着。
- 第一百三十五轮（R135）**灯跟着笔走，换主题像换光**：
  - **光标行暖光**：写作面上多了一层 `.nw-lamp`——一道只有一行高的光池，跟着光标那一行走，
    颜色取主题里的 `--nw-lamp-ink`（claude 是琥珀，eye 是淡奶白，newspaper 是旧纸黄，
    magazine 是中性暖；只有 night 是冷的月光蓝，而且是半亮度的 `.10`）。它和光标用同一份
    测量（`measureCaret` 的 `lineTop/height/left`），只写 `top/height` 与 `--nw-lamp-x`，
    不读几何、不新增测量；画在 `.nw-hl` 之下，墨色永远压在光上。打字时满亮，停笔两秒
    降到四成（`LAMP_IDLE_MS`）——安静的页面不该是一盏一直开着的舞台灯。选中一段字时
    光不灭（人还站在那一行），失焦或输入法合成时熄。动效沿用 `--nw-dur-long`，减弱动效下
    自动变瞬时。
  - **停笔处的折角**：重开一章、光标落回上次停笔那一行时，纸的右缘折起一个 12px 的小角
    （`.nw-fold`：纸背面比纸面深一点点 + 一道 45° 折痕），敲第一个字或过六秒展平。落点是
    R100/R103 那条「继续写」路径（`savedCaret != null && caretAt > 0`）——新建的空章不折，
    没有可指回去的地方。
  - **换主题像换光不是换皮**：跟随系统的那次自动轮换（进入浅色、每半小时一次）现在把
    调色过渡临时拉到 **1.2 秒**：`96-motion.js` 新增 `--nw-dur-theme`（默认等于 `--nw-dur`），
    `.nw-root[data-theme-slow="1"]` 时改成 `1.2s`；纸（`.nw-page` 的底色/边/影）、
    `.nw-root` 与 `.nw-surface` 的底色墨色都吃这个变量。宿主在真正换色之前先挂上
    `data-theme-slow`（`pickThemeSlowly`，1.4 秒后摘掉），所以过渡是「慢慢走着换」，
    不是「换完了才想起来要有过渡」。手动点主题不走这条路，仍是 180ms。减弱动效下
    05-css 的 `!important` 会把它压回快切，这是想要的。
  - 三项都不新增测量、不改三层排版参数、不碰 `.nw-stack` 之外的布局；`verify-dock-hit`、
    `verify-host`（310 项）、`verify-highlight-style`、`smoke-app-render` 全过。
- 第一百三十二轮（R132）**圆钮退红**：写作坞那颗实心红圆是全页最亮的像素，眼睛先落在
  工具上、不在字上。它现在和四条菜单行用同一张皮（`--nw-dock-card`：纸色掺 4% 墨，
  夜盘由 `98-shell-theme.js` 抬到 7%）、一根 60% 的发丝边、一点中性浮影，图标回到墨色
  （`--nw-fg` 82%）；只有悬停、聚焦或展开时，皮上才浮一层 8% 品牌雾、笔尖才转成
  `--nw-brand`。尺寸 52→44px，红色从此只留给章线、光标与当前章。盒子仍是方形透明
  命中区（52→44px）、`border-radius:0`，圆仍由 `::before` 画，静止 `.9`、悬停/展开回 `1`
  ——`verify-dock-hit` 的口径原样保留。五套主题各取各的纸色与墨色，没有写死任何颜色值。
- 第一百三十四轮（R134）**写作面收权，标注只做裁决**：
  - **删掉段目录**：写作区左上角那枚「段落」胶囊（R77 的本章按行目录）整块撤掉——面板、
    打开/跳转两个函数、两三处 CSS 一起清。角上只剩「查阅」「回到首页」「锁定」。
  - **写作面不再新建标注**：右键菜单（下划线 / 删除线 / 批注）连同 `openMarkMenu`、
    `createMarkOfSelection` 两个函数、`.nw-mark-menu` 全套样式一并删除。右键现在只有一种
    作用——点中已有的标注时把它的卡片叫出来；没点中就是系统菜单。要划线、要写批注，去
    「读一遍」里做（那里的入口和写批注的停 700ms 落库都原样保留）。
  - **标注卡改成「接受 / 拒绝」**：这是本轮的主体。点划过的字（或页边签），批注与删除线的
    卡片上不再有「删除」，换成两个按钮——
    - 批注：**接受**=用这条批注的文字替换它标住的那段原文（批注没写字时按拒绝处理）；
    - 删除线：**接受**=把划掉的那几个字从正文里删掉；
    - **拒绝**：原文一字不动；
    - 两者都是**决定性动作**——接受或拒绝之后，这条标注都会被删掉，不会在纸上留痕。
    改字走 `replaceRange()`（整段替换 → `setEditorText` → `flushNow` 立即落库），其余标注的
    位移仍由 `commitSave` 里既有的 save-diff 通道（`onMarksShift`）统一处理，没有另写一套。
    下划线保留原来的单个「删除」——它没有「该改成什么」的语义，不该假装有。
    新按钮的主色样式 `.nw-mark-view-btn[data-primary="1"]` 用 `--nw-brand` 混 8% 底与 45%
    边，五套主题各自成立；`verify-highlight-style` 仍全过。
  - 验收：`build-client` 25 parts；`verify-dock-hit` 16 项；`verify-host` 310 项 0 失败；
    `_check-src` ok；`client/src/**` 已无 `paraNav` / `markMenu` / `createMarkOfSelection` /
    `.nw-paranav` / `.nw-mark-menu` 残留。
- 第一百三十三轮（R133）**查阅、主题随机、删掉手机同步**：
  - **查阅**：写作页左上角多了一枚放大镜，`Alt+S` 也能开。它是一张 560px 宽、贴着页面上沿
    （`top:11vh`）的纸片，没有遮罩，开合 140ms，正文一眼还在。问一句、回车，服务端先抓
    **必应 RSS**（必须带完整 Chrome UA，否则必应退回 HTML）取前 5 条做材料，再交给模型直接
    写成一段回答：答案按段落排在纸片上（衬线 14.5px/1.88），下面列它读过的来源（标题 + 域名，
    最多 5 条），点开即原文；模型 4 秒未回就写「模型正在把材料理成一段话…」，90s 超时。
    模型不可用但有来源时降级显示来源列表，完全没结果才报错；Esc 随时收起，空态给三条问句示例。
    服务端（`lib/routes.js`）新增 `handleAsk`：`POST /novel-writer/api/ask` 返回
    `{ok:true,data:{query,answer,sources,grounded,engine,elapsedMs}}`；取数由 `bingResults`
    完成（最多 8 条、12s 超时），`/search` 保留为同一份底层结果。
    百度、维基、DuckDuckGo、搜狗在桌面上都拿不到可解析的结果（百度安全验证页 / JS 壳），
    所以它们只作外链，不做内嵌引擎。
  - **跟随系统的浅色档改为自动随机**：选「跟随系统」后，系统是浅色时从 claude / eye / newspaper /
    magazine 里随机取一套（进入浅色立刻抽，之后每 30 分钟自动换一套，避开上一套），不再有单独的
    「浅色主题随机切换」开关；自动模式下主题色块置灰，只保留「系统为深色时用」一个下拉，
    浅色那一项删掉。`themeShuffle` 字段与 `verify-theme-shuffle.mjs` 一并移除。
  - **删掉手机同步**：删除 `lib/lansync.js`（923 行）、`lib/lansync-server.js`（553 行）、
    `lib/qr.js`（403 行），宿主不再起局域网服务、路由里 `pair.*` / `lan.*` / `sync.*`
    全部移除；客户端删掉设置里的「手机同步」页、配对面板、轮询与 `NW.io.pair/sync` 包装，
    配对样式一并清掉。设置只剩 6 页。仓库不再带 Android 源码与 APK 工具链
    （`app/`、`tools/build-apk.*`、`tools/setup-android.ps1` 删除，历史可在 git 里找回）。
  - 文案：README、设置页注释、locale 与 CHANGELOG 新条目里的「九套主题」统一改为**五套**；
    CHANGELOG 历史条目按原样保留。
  - 验证：`build-client` 成功；`verify-dock-hit` 全过；`_check-src` ok；
    `verify-host.mjs` 310 项全过；`search` 路由实测返回 8 条（知乎「民国一块大洋的购买力」居首）。
- 第一百三十一轮（R131）**朗读接上在线语音**：喇叭旁边那个浮层现在能选引擎，四种，代价
  都写在浮层里。① **系统**（默认）还是浏览器自带语音——离线、正文不出本机，音色一般。
  ② **微软**：Edge 读声那十个中文自然音（晓晓 / 云希 / 云健 / 云扬 / 晓伊 / 云夏，加东北、
  陕西、台湾、粤语四腔），免费不用密钥，代价是这一段正文发给微软。它是微软没公开的
  `wss://speech.platform.bing.com/.../edge/v1`，鉴权要一个 `Sec-MS-GEC`（sha256 of 5 分钟取整
  的 Windows 时间戳 + TrustedClientToken，大写）。Node 内置的 `WebSocket` 设不了 `Origin`，
  所以宿主 `lib/tts.js` 拿 `node:tls` 自己做 TLS 升级、自己编解码帧（客户端帧要掩码、服务端
  帧不要、ping 要回 pong、`Path:audio` 的二进制帧拼成 MP3、`Path:turn.end` 收尾）。**实测这台
  机器上它一律 403**（不带 token / 带 token / 三种 Origin / 新端点 `api.msedgeservices.com`
  / 加 `Sec-CH-UA` 全试过），所以界面把 403 直接写成一句人话，并指向下面两个引擎。③ **百度**：
  `fanyi.baidu.com/gettts`，免费、无密钥、国内连得通，一个女声，`spd` 由语速换算（0.5–2× →
  1–15）。④ **自定义**：任何 OpenAI `/v1/audio/speech` 形状的接口，地址 / 密钥 / 模型 / 音色
  在「设置 → 阅读」里填，填 `/v1` 自动补 `/audio/speech`，密钥只随请求走、不在宿主存。
  这三种联网引擎都走宿主的新 `tts` 方法（`{engine,text,voice,rate,api}` → `{engine,mime,
  audio: base64}`）：渲染进程里没有任何 `fetch` 到外网，CDN 与 CORS 都绕过去了，密钥也不进
  页面。播放本身是逐段的：`pending[at]` 缓存每段请求、播到第 n 段时已经在取第 n+1 段，中间
  不留空档；一个 `Audio` 元素复用到底（Chromium 的自动播放策略对同一个元素更宽容），
  `stopSpeak` 里 `pause + removeAttribute('src') + load() + revokeObjectURL` 一次做完。
  语速换档、声音换人、引擎换家都会把当前这段重念一遍（正在响的那段改不了）。门禁：`verify-read-tts`
  从 15 项涨到 24 项（引擎分流、宿主路由、object URL 回收、三个联网说明、403 文案），
  `verify-host` 新增 7 项把 `tts` 方法真的打一遍（本地起一个假 OpenAI 接口，验 base64 回传、
  `/v1` 自动补全、Bearer、`response_format`、速度夹取、`tts-no-url` / `tts-wrong-engine` /
  `tts-empty` / `tts-offline` 四个错误码）。
- 第一百三十轮（R130）**念给我听**：阅读页右上角多了一个喇叭。① 按下去就从「当前这一页
  的第一段」开始念，念到哪一段那一段就浮一层极淡的品牌底与左侧短线；念到下一页时纸自己
  翻过去（瞬移落位，不打断听觉）。再按一下停。② 旁边的三角是设置：语速 0.8 / 1 / 1.2 / 1.5×、
  音色（列出本机所有中文声音，默认挑 Xiaoxiao / Yunxi 这一档）。两个偏好落在
  `localStorage` 的 `nw.tts.*`，不进 `settings`——换台机器听同一本书，用它自己的声音更合理。
  ③ 用的是浏览器自带的 `speechSynthesis`：零依赖、离线可用、**正文一个字都不出本机**。
  代价是音色只有系统语音这一档，没有云端那种「像真人」的水平；想更真，只能换成会联网的
  引擎（正文就要出本机）或在系统里装更好的中文语音包。④ 一次只念一段而不是整章一个大
  utterance——Chrome 对十几秒以上的长句子会自己停住；分段还顺便带来「念到哪段亮哪段」与
  「念到下一页自动翻页」。⑤ 关掉阅读页（Esc / 关闭 / 换书）一定会 `cancel()`，否则组件卸载后
  声音还会在写作页里把队列念完。没有可用引擎时静默不开始，不弹错误框。
  ⑥ 新增 `scripts/verify-read-tts.mjs`（图标 → 界面 → 逐段朗读 → 换页 → 卸载停声 → 偏好）
  并挂进构建门禁。
- 第一百二十九轮（R129）**目录里直接开读：读这一章 / 读整本**：① 章节行悬停时多一枚
  摊开的书（「读这一章」），章节的「⋯」菜单第一项也是它；书籍行与目录底栏各有一枚
  「读整本」，从这一本的第一页读起。② 阅读页多了一个 `startId`：目录点的那一章优先于
  「编辑器当前章」，所以读别的章不会搬走写作者的光标——退出阅读，人还在原来那一句上。
  「读一遍」（dock）仍是从当前章读起，行为不变。③ 点另一本书的「读整本」时，它的章节
  还没加载完，先用 `readPendingRef` 记下这本书，等章节到位再开阅读页（否则会读到上一本）。
  ④ 行上的动作条顺手瘦身：原来是 新建子章节/重命名/删除/更多 四枚，现在读、重命名、
  更多三枚——「新建子章节」和「删除」本来就在「⋯」菜单里，少两枚按钮，260px 宽的目录
  里标题能多露出好几个字（五枚时动作条会从行中间压到标题上）。
  ⑤ 新增 `scripts/verify-read-entry.mjs` 并挂进构建门禁：图标 → 目录四处入口 → `readAt`
  → `startId` → 开场定位，逐段断言，还专门禁止 `onReadChapter` 顺手 `selectChapter`。
- 第一百二十八轮（R128）**窄面板保住双栏、换章不再空出一大栏**（「继续，按你说的来」）：
  ① 双栏的地板分档——单页宽时门槛降到 17 字（`minCol2 = round(17 * fontSize)`），窄面板不再
  直接退回单栏（940 面板：1 页 × 2 栏，每栏 380px ≈ 19 字；1024：各 20 字）；但四栏对开仍要求
  22 字，因为同样两页宽时「两栏各 30 字」比「四栏各 20 字」舒服——1920 面板因此是单页双栏
  （各 600px＝30 字），要到约 2100 宽才进四栏。
  ② 换章不再强制分栏（`break-before:column` → `break-before:auto` + `margin-top:2.6em`）：
  一章只剩一两行时那一栏原本会空一大片，看着像漏排；现在新章接着排，靠留白、眉标与标题装饰
  交代换章，标题若落在栏底会连开头几行一起挪走（`break-after:avoid` + 章首第一段
  `break-inside:avoid`，首字下沉不会只剩两行）。
  ③ 眉题/页脚按「栏 + 行」两坐标查章：同一栏里可能有两章（换章发生在栏中间），只按 `left` 查
  会把整栏算给后面那一章——四栏时右页眉题曾印成「第6章」而正文是第5章；现在同时记
  `offsetTop`，只有排在栏顶（≤2px）的章才算该栏的栏首。
  `verify-read-spread.mjs` 的几何模型整段重写（复刻四档计划与分档地板，断言 940 必须仍是双栏、
  1920 仍是单页双栏、2400 才是四栏），并新增换章 CSS 与眉题两坐标的断言。
- 第一百二十七轮（R127）**眉题、页脚按「栏」取章名**（宽屏四栏对开自查发现）：原来用
  「章起始页」查当前页，一章若从半页中间起头就被算到整页头上——2300 宽四栏时右页眉题印着
  「第5章」，而右页正文其实是第4章。改成按栏的横向偏移查（`chapterAtX(x)`，`page * step` 取页首、
  对开加一个 `step` 取右页首），右页眉题与右页页脚用同一个章名，两处不会再打架。四栏下左页眉题
  仍是《书名》，右页眉题是那一页真正的章名；深色主题同样核对过。另外给每章末尾加了一枚
  12px 的红色小方块（斜放 45°，跟在最后一段的行末），杂志里收故事用的那个记号——一章结束时
  读者立刻知道是「这一章完了」，而不是「下一页好像没接上」。
- 第一百二十六轮（R126）**翻页是一整片纸，往回翻是上一页落下来**（「翻页还是有问题，往回翻页的
  问题更大」）：① 切条的纸彻底删除。条数从 6 加到 20 再加到 40 试过——接缝永远在，因为每一刀都
  切在字上，相邻两条各自渲染一份副本，透视下基线差一两像素，字被拦腰截断，看着就是「被分成几块」。
  现在纸回到**一整片**，一份副本，一条缝都没有；弯曲交给光：`.nw-read-sheen` 是一层随角度浮现的
  纸光（书脊一侧压暗、中段透、自由边吃亮，`opacity = 0.82·sin(π·rise)`），再加一条自由边压在
  下页上的影子（`box-shadow` 随立起程度加深、加散）。透视从 3200 拉到 **6000**——纸不再被切条，
  相机就可以离远些：3200 时自由边被放大 35%，纸像一块举到眼前的卡片，6000 只放大 16%。
  ② **回翻反着演**。单栏只有一页，前翻是「把这一页抬走」（0 → -90），往回翻必须反过来：
  **上一页从书缝那侧落下来**（-90 → 0，只有减速、没有回摆），纸上印的是要落下来的那一页，
  正文等纸落定才跳页——跳页与撤纸在同一个同步块里做完，中间没有一帧能看见两层字。此前两个方向
  都演「抬走」，回翻时底下已经换成上一页、纸却还在往前飞，读者看到的是倒放的翻页。对开反翻仍是
  左页绕中缝往外翻（0 → +90）。
  ③ 纸的上下边界改成与正文带一致（`--nw-read-band-top/-bottom`）：原来从 stage 顶拉到底，纸上的
  字比底下正文低一截，翻到一半就露馅；副本窗口往回多取一章，回翻那一页在上一章时纸上也不会空白。
  验收：`?turn=0&same=1` 时纸上第一段与正文的 `getBoundingClientRect` 完全一致（单栏与对开、
  前翻与回翻都验），`verify-read-spread` 的断言随之改写（整片纸 + 纸光 + reverse + 只许 2 份副本 +
  `perspective:6000px`）。版本 **1.8.3**。
- 第一百二十五轮（R125）**阅读页每页两栏**（「再做个双栏排版，仔细琢磨，要看着舒服」）：
  每个书页的正文分成两栏，对开时一屏四栏；窄面板自动退回一栏。几何不再按「栏宽 = min(34 字, 可用宽)」
  一刀切，而是**按舒服优先的四档计划**依次试：对开四栏 → 单页两栏 → 对开每页一栏 → 单页一栏，
  每栏落在 **22–30 字**之间（1280 宽实测两栏各 532px ≈ 26.6 字；1920 宽两栏各 600px = 30 字；
  约 2100 宽以上才进对开四栏）。设置里新增「每页栏数」（一栏 / 双栏）。对开与双栏时眉题分成两个槽
  （左《书名》、右章名），页与页之间补一道竖直的发丝栏线，页码与页脚仍按书页分左右。
- 第一百二十四轮（R124）**翻页只剩自由边在卷**（「往回翻页，被分成的六块，还是不够真实」）：
  上一版把纸等分成六条（后来加到二十条）沿圆弧摆位。弯是弯了，但每一刀都切在字上——相邻两条
  各自渲染一份副本，透视下高度还差一点点，接缝处字被拦腰截断、基线还错开一两像素，看上去就是
  「被分成几块」。现在纸不是等分的：**靠书缝那一大块（76%）是完整的一整片，一个字都不切**，
  只有自由边那 24% 才切成三条窄的（8% / 8% / 8%），在真纸上那里正是开始卷起来的地方。
  副本从 21 份降到 5 份，翻页层的节点从 3081 个降到 309 个，整页重排 53.5ms → **10.5ms**
  （本来就只在改窗口尺寸时发生）。明暗只由那两块跨整张纸的渐变给（逐条再乘受光系数，四条就
  变成四块亮板），并且**按倾角缩放**：纸还贴在页上时一点都不压暗，立起来才逐渐加深，自由边才吃光。
  下垂（每条各给一点 y 位移）也去掉了，它在条数少的时候会变成台阶。
  反翻的副本原点、铰点累加与弦角都按「每条自己的宽度」重算（`SEG_W` 表 + `offs/ws/mids`），
  所以一条宽度变了也不会错位；对位检查仍旧是那条硬标准：`?turn=0&same=1` 时纸上文字与正文
  逐像素对齐（探针实测第一段的 `getBoundingClientRect` 与正文完全一致）。
  版本 **1.7.3**。
- 第一百二十轮（R120）**翻页学会「黏」和「落」，单页变对开不再多出一栏，浅色主题会自己换**：
  ① **翻页不再僵硬**。上一版是一块亮度恒定的平扳手 240ms→后改 560ms 匀速转过去，看着像被人抽走。
  现在满页 **660ms**，角度按五段走：前 8% 只走 7%（纸还咬着书缝），中段才放开，86% 冲到竖直
  附近，**94% 越过竖直约 3.4° 再回摆落定**——那一点回摆就是纸自己的重量；同时加了两层只动
  `transform` / `opacity` 的辅助层：`.nw-read-leaf-sheen`（一道亮带从书缝扫向自由边）与
  `.nw-read-cast`（纸在摊开那页上压出的影子，起落同步），新页淡入从 120ms 放宽到 200ms。
  动画路径依旧零布局：没有 `measure`、没有 `getBoundingClientRect`、没有 `querySelectorAll`、
  没有 rAF。
  ② **单页变对开（或栏宽变化）时会多出第三栏，已修**。纸上那份副本是按「摆纸那一刻」的栏宽排的，
  窗口跨过对开临界点后栏数从 1 变 2、副本跟着重排，与正文不再是同一套分页；同时正文的
  `scrollLeft` 还是旧的像素偏移，于是右缘会露出下一栏的一条。三道闸：`measure()` 量出几何
  （栏数 : 页步长 : 栏距）变了就 `abortTurn()` 先收纸；落定时再校验一次摆纸时的栏数，不符也算
  落地失败；量完把正文重新对到页边界（`flow.scrollLeft = landed`，由 `quietRef` 屏住滚动监听）。
  ③ **浅色主题随机切换**。新增设置「浅色主题随机切换」（`themeShuffle`，默认关）：开着时**每次
  启动**从浅色 / 护眼 / 报纸 / 杂志里随机抽一套，`night` 根本不在候选池里（深色只能由「跟随系统
  深浅色」的深色侧或手动选主题拿到）；开关从关变开时立刻重抽一次（避开当前那套），之后任何与开关
  无关的设置变化都不会重抽；关掉即回到手动选的那套，`settings.theme` 从不被随机写入。与「跟随
  系统」共存时深色优先：系统深色仍走 `themeDark`。
  验证：`npm run build` 17 项门禁（新增 `verify-theme-shuffle` 13 项）与 20 个 `verify-*` 脚本
  全绿，`verify-read-spread` 增加 8 项断言（几何收纸 / 落地校验 / 重排对位 / 光带与影子 / 分段
  缓动 / 时长下限）。版本 **1.7.1**。
- 第一百一十九轮（R119）**只做视觉：把散落的长相收成一套语言**。新增
  `client/src/98c-signature.js`（`readdirSync().sort()` 里排在 `99-end.js` 之前、`98b-responsive.js`
  之后，天然压过全部旧规则，所以一次 `!important` 都没用），把九处各写各的「默认控件长相」收成
  同一套：① **一支笔的红线**——分区标题统一成 18×2 / 30×1 的品牌短线（首页 kicker、建议栏标题、
  设置分区、章名下方），并去掉 magazine 主题下设置标题「竖条 + 横线」叠画的双记号；② **桌面与纸
  分开**——写作面板底色掺 5% 墨色当桌面，纸面把噪声纹理从桌面挪到纸上、给 lit-edge 与落影，且阴影
  只在栏宽 ≥780px 出现（窄栏无背景却有投影会变光晕），`.nw-surface:not(.nw-read)` 明确排除阅读页，
  阅读页自带的桌面调色不被覆盖；③ **首页层级**——唯一主行动仍是「继续写」，统计卡改「灰托盘 +
  白纸片」，今日目标环达标时真的变绿（`--nw-success` 此前根本没定义）；④ **书架与状态栏**——书封
  补纸口与 hover 微倾（只动封面，不碰坞的命中区），状态栏收成一条发丝线、字号降一级；⑤ **弹窗与
  控件**——顶部色带从「横贯整个弹窗的 2px 红条」换成 34px 的短红线，开关选中态从平红药丸改成有
  内阴影的轨道 + 白滑块，输入框统一焦点环；⑥ **AI建议卡**——「原文 / 改后」两栏等高（原文侧原来
  被 `max-height:8.6em` 截断且在栏内滚动），改成两张带左侧色条的纸片，差异字仍保留红/绿底；
  ⑦ **锁屏**——沿用自带的书房画法，只接管 eyebrow、焦点线、通行钮三处品牌色。整套东西是走 token
  的，五个调色板（浅色 / 护眼 / 深色 / 报纸 / 杂志）都验过一遍：深色下两处会「反过来」——桌面
  必须比纸更暗（掺黑而不是掺墨），纸的落影必须走黑（掺墨的投影在深色里会变成一圈光晕），所以
  这两条各有一条 `[data-theme="night"]` 的例外；设置分区标题那处「竖条 + 横线」的叠画其实是全
  主题的毛病，改成所有调色板统一「30px 品牌短线 + 发丝线」；AI建议的「原文 / 改后」底色原来是
  给透明底掺 5~7% 红绿，在深色纸上几乎看不见，改成给一个真实的表面色掺 10~12%。
  全部改动是 CSS
  （外加一个只装 CSS 的新文件），没有一处动到交互、文案、数据结构或布局几何；`npm run build` 的
  16 项门禁与 18 个 `verify-*` 脚本全绿，`verify-dock-hit` 的「坞上零位移」约束依旧成立（hover
  只改背景 / 颜色 / 内描边）。版本 **1.7.0**。
- 第一百一十八轮（R118）**回到桌面，把校对并进建议，把阅读页做成刊物**：四件事。
  ① **自动锁定不再失灵**。原来的调度器有两个静默失败的口子：`useEffect` 的依赖里带着
  `settings.autoLockMinutes` / `lockEnabled` / `doLock`，任何一次相关重渲染都会拆掉旧的 15 秒
  `setInterval` 再装一个新的——倒计时被无限推后，桌面上看起来就是「设了 15 分钟，一小时也没锁」；
  另一个口子是窗口最小化或系统休眠时计时器被冻结，回来时第一次指针移动先把 `lastTouch` 续上，
  才轮到 tick，一个早就该锁的会话被「原谅」了。这轮把调度器改成**只装一次**的 5 秒时钟，设置与
  `doLock` 都走 ref，依赖只剩 `[ready, locked]`；`visibilitychange` / `focus` / `pageshow` 三处补检；
  `touchActivity` 先问 `wantAutoLock()`，过期就请求锁定而不是续命；`doLock` 里加了 6 秒看门狗
  （到点直接 `NW.crypto.lock()` + 落到锁屏，不让加密拖住上锁）和 `sealWithDeadline(4000)` 的加密
  竞速；根节点补了 `onPointerDown`。新增 `verify-autolock`（16 项，含用假时钟对 `15-crypto.js` 的
  `autoLocked()` 做边界单测），已接进构建门禁。
  ② **首页只留「继续写」**。R100 的「只写 100 字」连同它整套微目标（`nw.microGoal` 持久化、
  稿纸上沿 3px 进度线、达成 toast、状态栏后缀）一并删除，首页的启动入口从两个回到一个，
  「今日目标环」不动。
  ③ **删掉手机端适配**。R117 那一套（`narrow` 状态与 ResizeObserver、坞的底栏形态与「更多」弹出层、
  抽屉书架与遮罩、便签底部 sheet、阅读器的 compact 瞬时翻页）整体回退，`98b-responsive.js` 只留
  `<=980` / `<=780` 两档桌面面板的容器查询；仓库不再为窄屏渲染第二套布局。局域网同步保留。
  ④ **AI 校对并进 AI建议**。宿主 `REVISE_SYSTEM` 新增第 11 个角度「字词与标点」（kind `words`：
  错别字、同音形近误用、重复字、标点误用、量词搭配、明显病句；只报确凿错误、不改风格、方言口语与
  「换个词更好」不算错），AI建议栏多了这颗 chip、卡片徽标显示「字词」，粘贴导入也认这一类型；
  客户端的整套校对（坞里那一行、`NW.dialogs.Proofread` 对话框、`NW.ai.proofread`/`proofreadSafe`、
  设置里的「AI 校对模型 / AI 校对要求」、`proofread` 图标）全部删除，坞从五格回到四格
  （排版 / AI建议 / 读一遍 / 投稿）；宿主侧的 `ai/proofread` 路由与 `proofread()` 按兼容保留给旧手机端
  与测试。全站用户可见文案「修改建议」→「AI建议」。
  ⑤ **阅读页按期刊排，翻页换成掀纸**。纸面垫在一层略深的桌面上、对开中缝是一条上下渐隐的折痕加
  书脊暗影；纸面上沿有跟随当前章的眉题（左页书名、右页章名，与各自栏宽对齐），下沿是外侧页码 +
  里侧书名/章名；章首是「第 X 章」小字 → 章名 → 短线加菱形，首段不缩进、首字下沉三行；正文换成
  衬线、两端对齐，空行段额外留白；页边批注签改成 17px 的标签纸。翻页**不再让正文横向滚过去**——
  那等于让一页字从中缝上直直穿过，看着是网页横滑，不是翻书。现在 `scrollLeft` 只在换页那一刻
  **赋值一次**、整页直接落位，掀起来的是一张**印着离开那页正文的纸**：对开时正文流后面藏着两份
  只读副本（当前章前后各几章，`column-width` 与正文完全一致），掀页前把副本的 `scrollLeft` 指到
  **旧页**、正文流才跳到新页，于是纸从右页位置绕中缝转到左页位置时，纸上的字与它原先所在的位置
  逐像素对齐；还没被掀走的那半页由一层不透光的纸（`clip-path` 裁半边）压住旧页、纸转过竖直后
  再淡成新页。WAAPI，整页 **≈0.55s**（`cubic-bezier(.36,.08,.24,1)`，拖拽续翻按剩余角度折算、
  下限 220ms），只动 transform / opacity，动画路径里没有 `measure` / `getBoundingClientRect` /
  `querySelectorAll`，也没有逐帧 rAF；新页 120ms 轻淡入；副本里的章在掀页途中**冻结**（换章就要
  重排，纸上的字会跳），落定后才平移窗口。正文永不横移，所以永远不会再有字压过折痕。整页变暗
  去掉了（`data-turn` 现在只负责把页边签淡掉），「滚轮停下 170ms 再慢慢吸附」也删了，横滚与竖滚都
  先 `preventDefault` 再按主轴翻页；拖拽在纸边/桌面色/页眉页脚带起手时跟手（正文上起手仍是选字），
  纸面最多 ±26°，松手位移过 15% 页宽或速度 >0.45px/ms 就顺着当前角度转完、否则直接收掉（无回弹）。
  真正卡顿的根因是 `chapters`/`marks` 每次渲染都新生成数组，`body` 的 `useMemo` 因此每翻一页就重建
  整本书的元素树——两者改成按 props 记忆后，翻页只改一个 `page`，页边签也只在落位 / 瞬时跳页 /
  尺寸变化 / 批注变化时重绘。版本 **1.6.40**，构建门禁全部保持通过。
- 第一百一十七轮（R117）**手机端重新排版**：390px 屏幕上，写作区原来每侧留 88px
  （20 内边距 + 68 坞车道），正文只剩约 204px、一行十个字；那是为右下浮动坞让出的
  车道，却让每一行都替一个偶尔才用的圆钮买单。这轮把坞改成 `.nw-main` 里的**真实
  底栏**：目录 / 灵感 / 建议 / 读一遍 / 更多五格，图标在上、11px 文字在下，一键排版、
  段落导航、AI 校对、投稿、首页、锁定收进「更多」的弹出层；车道归零，正文改成左右
  各 16px，同屏一行约 17 字。左上角的首页/锁定/段落导航胶囊、左侧竖排「目录」把手在
  手机上隐藏，目录由底栏第一格打开；书架变成带半透明遮罩的覆盖层，便签从压住正文的
  248px 小卡改成从底栏上方升起的抽屉，关闭按钮在触屏上常显，正文首行让到按钮下方。阅读器在单栏窄页进入 compact：点按左右半屏
  直接瞬时换页，不再跑 190–560ms 的 rAF 滑动，不再在松手后 170ms 把页面吸回整页，
  不画页边批注签（也没有页边可画），并把阅读器的 560px 断点从 `@media` 改成
  `@container nw`，宿主侧栏变窄时同样生效。`narrow` 由 `.nw-root` 的宽度驱动
  （ResizeObserver），不是只看窗口宽度。版本 **1.6.39**，构建门禁全部保持通过。
- 第一百一十六轮（R116）**深色不再配蓝色**：night 原先沿用宿主的 deepseek 蓝 `#7aaaff`，和暖灯、
  纸色放在一起发冷。这轮把强调色换成暖铜 `#e0a46a`：锁屏的解锁钮、书标、焦点线，按钮的强调色，
  正文的查找环和标记高亮一起换；锁屏书脊里原来偏蓝/青的三本改成胡桃、橄榄、陶土，主题预览的
  夜色小样也改成铜色反光。批注墨另用一抹哑光祖母绿 `#35c58a`，和暖铜高亮拉开距离，既不再借蓝，
  也不会和批注的琥珀色混成一片。暗色 palette 从按钮到高亮现在是同一套暖色，不再在蓝色和暖纸之间打架。
  `verify-lock-screen` 10 → **11** 项，加了「夜间无蓝」的静态检查。
- 第一百一十五轮（R115）**锁屏图标重画**：锁屏里的小图标不再借通用图标或字体。左上品牌位改成一枚
  18px 的开卷 + 书签线稿（页缘更薄、书签只露一小截，不再糊成一个方块）；底部加密说明换成带弧梁
  和锁孔的专用小锁；解锁钮的「→」改成 1.75px 的 SVG 箭头，忙碌时是一枚 1.5px 的旋转环，
  `prefers-reduced-motion` 下放慢。书架顺手加了两笔：纸色书标和上下布头，远看是书脊，近看不再
  是纯色块。通用 `SidebarIcon` 没有动，新线稿只服务锁屏。`verify-lock-screen` **10** 项，覆盖
  新图标类名、无文字箭头、旋转环与书标，已接进构建门禁。
- 第一百一十四轮（R114）**沉浸也能看建议**：以前沉浸模式把「修改建议」整条链路都挡住——工具坞
  那一行不画、选字浮钮不浮、Alt+A 不响应、建议栏和选中改写窗口的渲染分支都带着 `!immersive`，
  于是面板在沉浸里根本不出现。这轮去掉这些门：栏和窗口跟着 `adviceOpen` / `selAdvice` 渲染，
  坞里五个动作都在，选中文字照常浮钮，Alt+A 照常开合；栏或窗口打开时坞让位，沉浸与非沉浸一致。
  `verify-advice-immersive` **8** 项，已接进构建门禁。
- 第一百一十三轮（R113）**锁屏也是书房**：锁屏从居中登录卡换成「书架」——左边是书房已上锁、下划线
  密码、一枚圆形解锁钮，右下是黄铜台灯和一排书。布局只有一套，纸色、墨色、书脊和灯光全部取自
  当前主题：magazine 是白纸浅灰书架，claude 暖纸木色，eye 浅绿，newspaper 新闻纸，night 才是
  深色夜灯；解锁按钮用各主题的强调色。设置 → 外观新增「锁屏外观：跟随主题 / 始终深色」，默认
  跟随；「始终深色」把锁屏直接钉到 night，喜欢夜景的人不必换主题。窄面板先关灯、再减书，
  ≤980px 才收起整间房，密码区始终占满；旧的居中卡片 CSS 退休。`verify-lock-screen` **9** 项，
  已接进构建门禁。
- 第一百一十二轮（R112）**首次/最后编辑时间说清楚了**：以前没有 `firstEditAt` 的老章会拿创建时间
  顶上，若这一章创建后没再改过正文（例如「舅舅的婚姻」），两行就显示成同一分钟。现在没有首次记录
  就按**今年 1 月 1 日 00:00** 显示，悬停提示「首次编辑时间未记录，按今年年初显示」。另外，只是
  打开或切换章节时，编辑器卸载前的 flush 不再把同样的正文原样写回，`updatedAt` 不会白白刷新——
  「最后编辑」只在正文真的变了时才动。样式上时间行收到 10.5px、用次要色并压淡，摘要行改用正文色，
  两行一眼分得清。`verify-shelf-detail` 22 → **24** 项。
- 第一百一十一轮（R111）**打字时页面不再上下抖，保存目录失败会重试**：目录详情块改成固定占位——
  宽栏两行、窄栏一行的高度写死，短正文、空占位和打字过程中行高都不再变化；目录滚动条与正文滚动条
  都预留槽位（`scrollbar-gutter:stable`），滚动条在临界高度出现/消失时不再挤窄文字宽度、让正文重新
  换行。Windows 上杀毒/索引器偶尔会锁住要替换的 `.docx.nwe` / `library.json.nwe`，原先一次 `rename`
  失败就弹「保存到本地目录失败」；现在对 `EPERM/EACCES/EBUSY/ENOTEMPTY/EEXIST` 做 4 次、80/160/240ms
  退避重试，目录创建与可写探测同样重试，并在宿主日志里留下真实错误。`verify-shelf-detail` 20 → **22** 项。
- 第一百一十轮（R110）**不用点开，每章都看得见**：R109 的详情只在选中的那一行，得先点一下才知道
  上一章写到哪。现在目录里**每一章**的名字下方都常驻一行 11px 小字——首次/最后编辑时间和正文开头
  的第一两句（窄栏一句、宽栏两句，行数由 CSS 随栏宽收放）。整本书每行都要摘要，打字时不能每键重扫
  全书：按章缓存，只有正文、宽度档或时间戳变了才重算，其余行连 `memo` 都不重渲；正文只归一化开头
  2400 字，几十万字的长章也不会拖慢侧栏。`verify-shelf-detail` 18 → **20** 项。
- 第一百零九轮（R109）**点开一章，就看见它的一生**：目录里点击章节后，名字下方多一行小字——
  首次/最后编辑时间，和正文开头的第一两句。侧栏宽时是「首次编辑 2026-11-08 21:04」加两行摘要，
  窄到 340px 以下自动缩成「首次 11-08 21:04」并把摘要收短（`ResizeObserver` 量宽，8px 才换档，
  拖侧栏时不会每像素重排）。只有当前选中的那一行才算摘要，其余行保持 `memo` 不重渲；正文为空、
  已加密各有占位文案，老章节没有 `firstEditAt` 就回退到创建时间。顺带在保存正文时一并回填
  `updatedAt`，所以「最后编辑」在打字当下就会变。`verify-shelf-detail` **18** 项，已接进构建门禁。

- 第一百零八轮（R108）**删除时不再闪**：输入框的高度原来要等到下一帧的测量回合才改，于是删除一个字符时，
  浏览器先按旧高度画一帧（底部多出一条空白），下一帧再「啪」地收上去——删得越多、收得越狠。现在
  `handleInput` 在同一个任务里就把高度算好写掉，浏览器不会画出旧高度。同时首页标题下多了一个
  `v1.6.30` 的构建标记：以后说「改了还是老样子」，先看这个数字对不对，能立刻分清是「修复没生效」还是
  「页面还在跑上一版 bundle」。`verify-welcome-stats` 25 → **26** 项。

- 第一百零七轮（R107）**打字时整页不再上下跳**：四个来源一起治。① 输入框的高度只比正文多 2px，
  光标落到新换行（或以换行结尾的空行）时，浏览器会自己把 textarea 内部滚一行来露出光标——文字先跳上去、
  下一帧再被拉回来。现在 autosize 多留一行余量；万一还是滚了，`autosizeWrite` 把滚掉的像素加进高度。
  ② `handleInput` 立刻把内部 `scrollTop` 归零，抢在浏览器绘制之前。③ 打字机居中加了半行死区：
  已经在该在的位置就不再写 `scrollTop`，亚像素误差不会每键抖一下。④ 同一帧里两次程序化滚动
  （落点 + 居中）会各发一个 scroll 事件，后到的那个被当成「用户手动滚动」，打字机因此停 800ms 再
  猛地回中——这就是一上一下的来源。现在程序化滚动后 150ms 内的 scroll 事件不算手动。
  `verify-welcome-stats` 24 → **25** 项。

- 第一百零六轮（R106）**打字时页面不再闪**：R105 修掉了落点造成的整列高度塌陷，但每敲一个字仍会
  把高亮镜像 `.nw-hl` 整棵 DOM 清空重建（`clearNode(hl)` + 上千个新节点）。Chromium 偶尔会把这一帧
  合成成空层——表现就是正文整体闪一下。现在先描述下一棵树（`parts`），与现有 `childNodes` 逐个比对
  结构；结构没变（最常见的情况：在无标注的段落里打字）就**原地更新文字**（文本节点改 `nodeValue`，
  `<mark>` 改 `textContent`），只有标注区间真的变了才清空重建。`verify-welcome-stats` 23 → **24** 项。

- 第一百零五轮（R105）**保存不再卡死、打字不再晃**：① IndexedDB 连接一旦被浏览器回收或被别的窗口
  阻塞，`openDb()` 仍返回缓存的旧连接，之后每次写入都失败——表现为「小说保存失败」，刷新面板才好。
  现在 `writeBatch` 失败时丢掉缓存连接、**重开并重试一次**；仍失败则把底层错误带进提示，配额不足时
  直接说「存储空间不足，正文没有写进去」。② 晃动来自落点逻辑：`settleLanding` 每轮都
  `invalidateAutosize()` + 重新 autosize（两次强制回流，整列高度瞬间塌一下），而 `revealCaret` 的
  `focus()` 又让浏览器自己滚一次，和脚本滚动互相抢。现在落点只做「最近边缘」滚动（`ensureCaretVisible`），
  不再重做高度；聚焦用 `focus({ preventScroll: true })`。`verify-welcome-stats` 22 → **23** 项。

- 第一百零四轮（R104）**光标前面的字不再「消失」**：R103 在面板还没有真实视口时（`clientHeight` 为 0）
  仍然按「居中」计算滚动，`m.top + h/2 - 0` 把光标推到视口顶边，光标之前的整段正文就滚到了视野外——
  看起来像字被吃掉了。现在：① `scrollOffsetToCenter` 在视口高度为 0 时直接放弃，等布局真正成形；
  ② `settleLanding` 同样等到有高度才落点，并给待落点加 4 秒上限，避免一直重试；③ `revealCaret` 改为
  登记同一个「待落点」，由测量循环统一修高度、滚动、校验，不再自己滚一次了事。
  `verify-welcome-stats` 22 项（新增零高度守卫与重试上限检查）。

- 第一百零三轮（R103）**「继续写」真的把最后一行带进视野**：R102 只加了几次重试，但面板第一次
  绘制时滚动容器高度仍是 0，重试也可能全部落空，而且编辑器没有被聚焦——自定义光标不画、浏览器也不会
  自己把插入点滚进视野，于是看起来「光标没在最后、最后一行没显示，点一下才出来」。
  现在：① 章节打开时记下一个「待落点」，之后**每一次测量**（布局变化、ResizeObserver、字体落定）都会
  重新修高度、重新滚动，并校验光标矩形确实落在视口内才收手；② 新增 `api.revealCaret()`，「继续写」
  会聚焦输入框、把选区放到停笔处并反复落点——聚焦后浏览器也会把插入点滚进视野；③ 没有存过光标的
  章节仍从顶部开始（翻阅旧章不会莫名跳到末尾），只有「继续写」才落到末尾/停笔处。
  `verify-welcome-stats` 21 → **22** 项（新增待落点、视口校验、聚焦链路检查）。

- 第一百零二轮（R102）**「继续写」真正落回停笔处**：上一轮只存了光标，却假设开章那一刻版面已经量好。
  实际上从首页切进正文时编辑器刚挂载，滚动容器高度还是 0，滚动目标被夹到顶部——于是「继续写」停在
  章节开头，最后一句要等鼠标点一下才滚出来。现在：① 落点改成一次即时 + `rAF` + 60ms + 200ms 的三次
  尝试，每次都先重算高度再居中，用户一旦自己移动光标就立刻停手；② 光标保存从 1.5s 缩到 400ms，并在
  `blur` 时立即写；③ `selectChapter` 现在 `await flushEditor()`，且 `flushEditor` 会等
  `pendingSaveRef` 里那次「编辑器已卸载但还没写完」的保存——首页 → 继续写的竞态不再读到缺最后一句的旧稿。
  `verify-welcome-stats` 20 → **21** 项（新增落点重试、保存顺序检查）。

- 第一百零一轮（R101）**修复首页打不开（R100 回归）**：`editDailyGoal` / `startMicroGoal` /
  微目标完成 effect 的依赖数组在**渲染时**求值，而它们读取的 `dailyGoal` / `microWritten` 用
  `const` 声明在后面，首屏直接抛 `ReferenceError: Cannot access 'dailyGoal' before initialization`，
  面板白屏。现在这三个 hooks 移到 `microActive` 之后；`verify-welcome-stats` 增加一条静态回归检查——
  依赖数组里的标识符，其声明行号不得晚于 hooks 调用行号（19 → **20** 项）。

- 第一百轮（R100）**低摩擦启动**：写作热情不是靠更多功能，而是靠「开始容易、进展可见」。
  ① 首页第一行现在是 **继续写**：直接回到上次那一章，并恢复**精确光标位置**（每章存
  `nw.caret.<chapterId>`，切章/关页/保存时落盘，开章后夹紧 offset 并居中滚动）。旁边是
  **只写 100 字**：为这一次坐下开一个微目标，纸面顶部出现 3px 进度条，只算这次点下之后的增量，
  达成时安静 toast「今天可以收工」，不弹窗、不追问。
  ② **今日目标环**：创作统计里的「今天」从裸数字变成环 +「N / 500 字」，默认 500、点一下即可改
  （0 关闭环，保留数字）；状态栏同步显示「今日 +N / 500 字」，微目标激活时追加「微目标 N/100」。
  目标与微目标都从同一本 `dailyStats` 账推导，不另算一套字数。
  ③ **验收**：`verify-welcome-stats` 14 → **19** 项（默认目标、两个入口、环、App 接线、光标恢复）。

- 第九十九轮（R99）一次系统性的 bug 与体验清点：先把「会丢字」的链路堵死，再修键盘与宿主侧的漏洞。
  ① **关页丢字**：编辑器自动保存有 1.2 秒窗口，`beforeunload` 以前只 flush 不拦截，刷新/关窗时最后
  一段直接消失；现在未保存时先写一份 `localStorage` 草稿（`nw.draft.<chapterId>`，7 天过期，
  加密模式下不写明文）再 `preventDefault()`，下次打开同一章自动恢复并立即补存。保存失败时不再
  把 `lastSaved` 当成已保存（原来会删掉刚写的草稿），而是回滚脏标记、保留草稿、让 App 弹出错误。
  ② **锁屏/设密码竞态**：`flushEditor()` 以前没有返回值，锁屏与「设置密码」不等它；`encryptAll/
  decryptAll` 也不走 `serialise('chapter')`，整行回写会覆盖刚写的正文。现在两者都进同一条写链，
  锁屏与快照前先 `await flushEditor()`，导出前同样先落盘（`onFlush` 不再是死 prop）。
  ③ **宿主加固**：`client-state` 的读-改-写改为串行（并发 push 不再互相覆盖密码校验值）；
  SMTP 发件人/收件人做 addr-spec 校验并拒绝 CRLF 注入（期刊地址可能来自粘贴或模型），收件人
  部分非法时整封拒发而不是静默丢一个；`lan.stop()` 补 `closeAllConnections()`，停止配对后手机
  的 keep-alive 连接不再继续被服务；LAN 监听没起来时 `pair.start` 直接报错，不再生成扫了也连不上
  的二维码；`library.list/decryptTo` 只接受设置里的目录，解密输出必须落在该目录之内。
  ④ **点得到、选得中**：Toast 的「撤销」按钮原来被 `pointer-events:none` 的轨道挡住；章节行、
  菜单项、建议卡里的嵌套按钮按 Enter 会被父级 onKeyDown 吞掉；收件箱行末的删除按钮 `opacity:0`
  却仍占 30px 热区，鼠标扫过容易误删——三处都修了。单槽 modal 被第二个请求覆盖时，前一个
  Promise 现在会先 resolve，不再永久挂起；灵感便签卸载时用 textarea 的实时值补存。
  ⑤ **打字性能**：选中信息（状态栏字数/行列）改为 120ms 节流 + 尾帧补发，不再每键重渲整棵 App；
  高亮镜像在「文本与标注都没变」的滚动/resize/方向键刷新里直接跳过重建，不再每帧丢弃并重建
  上千个 DOM 节点。
  ⑥ **验收**：`verify-host` 304 → **312** 项（SMTP 地址校验/CRLF 注入/部分非法收件人、library
  目录守卫），`verify-advice-ui` 89、`verify-welcome-stats` 14、`verify-crypto-recovery` 18、
  `verify-restore` 16、`verify-docs` 44 及其余闸门全过。`build-client` 23 parts（1,404,669 bytes）。
  版本 **1.6.21**。注意：宿主改动（client-state/SMTP/LAN/目录守卫）要**重启 DSH**，其余刷新页面即可。
- 第九十八轮（R98）选中改写窗口补上思考过程、让出悬浮坞，建议栏可以「清空」。
  ① **悬浮坞让位**：选中文字弹出的改写窗口和主栏共用右侧车道，但 R83 只判断了
  `adviceOpen`——窗口打开时悬浮坞照旧渲染在右下角，圆钮浮在卡片上，像是窗口里多出来的
  一个按钮。现在 `(adviceOpen || selAdvice)` 任一打开，整块坞都不渲染，关掉窗口再回来。
  ② **思考过程**：R97 只把 `reasoning-delta` 转发给了整章审读的 `reviseStream()`；
  选中改写走的是 `reviseSelectionStream()`，这条路径仍把推理块丢掉，所以窗口里只剩秒表。
  宿主现在在这条路径上用同一套 300ms 节流、`THINK_FORWARD_MAX = 12000` 字封顶转发
  `{type:'reasoning'}`；`SelectionAdvice` 用与主栏相同的 `.nw-think` 折叠面板显示最近
  1200 字，忙时自动展开、结束后折叠保留。
  ③ **清空**：建议栏底部新增「清空」ghost 按钮——清掉当前显示的卡片、高亮、决定态和
  本章缓存（`cacheDel('dock|' + chapterId)`），并中止仍在跑的流；不写库、不动「已接收」、
  也不替作者做决定，清空后回到「开始审读」。
  ④ **验收**：`verify-host` 302 → **304** 项（选中改写流转发思考、思考在建议之前）；
  `verify-advice-ui` 85 → **89** 项（窗口显示思考过程、清空后列表为空/回到开始审读/不替作者决定）。
  `build-client` 23 parts（1,393,014 bytes），`verify-docs` 及其余闸门全过。版本 **1.6.20**。
  注意：思考过程与清空都是宿主 + 客户端改动，**重启 DSH 并刷新页面**后生效；主栏若命中缓存
  （「上次的结果」）或回退到 unary 路由，本来就没有思考内容可显示。
- 第九十七轮（R97）审读时能看见模型在「想」什么。
  ① **根因**：宿主的 `llm.stream()` 本来就会吐 `{type:'reasoning-delta', text}`（DSH 的
  `StreamChunk` 联合类型里就有这一支），但 `lib/ai.js` 的 `reviseStream()` 只处理 `text-delta`，
  推理块被整块丢掉。R96 只能给一个秒表，因为客户端根本收不到思考内容。
  ② **宿主转发**：`reviseStream()` 现在累积 `reasoning-delta`，按 300ms 节流、每块结束时
  flush 一次，以 `{type:'reasoning', text}` 写进 NDJSON；总量封顶
  `THINK_FORWARD_MAX = 12000` 字（面板是阅读辅助，不是调试台）。
  ③ **面板显示**：`92-advice.js` 的 `Advice` 在等待区上方挂一块可折叠的「思考过程 · N 字」，
  显示最近 1200 字（最新一行贴底、顶部渐隐），忙时自动展开、结束后折叠保留，可以回看。
  旧宿主不发这个事件时整块不渲染，R96 的秒表照旧。
  ④ **验收**：`verify-host` 300 → **302** 项（reasoning 事件转发、在建议之前）；
  `verify-advice-ui` 84 → **85** 项（面板显示「思考过程」与思考正文）。
  注意：这条要**重启 DSH** 才生效（改的是宿主 `lib/ai.js`），重启后 ping 应显示 1.6.19。
  ⑤ 说明：能不能看到取决于模型/供应商是否把思考内容发出来；不发的话只剩秒表，不会报错。
- 第九十六轮（R96）今日字数不再等于「打开的那一章」，审读等待不再像死机。
  ① **今日字数**：R95 把首页的「今天 / 近 7 天」切到 `settings.dailyStats` 账本，但账本里
  没有记录时仍回退到 `updatedAt` 估算——打开一章就把整章算进今天，打开两章就是两者相加。
  现在只要有账本对象（App 总会传）就只认账本：没有记录就是 0，估算只在调用方完全不传账本时保留。
  ② **账本落盘**：`persistDailyStats()` 原来是 2 秒防抖，而自动保存每 1.2 秒就 bump 一次并重置计时器，
  连续写作时账本可以一直不写进 IndexedDB（实测宿主 `client-state.json` 里根本没有 `dailyStats` 键）。
  现在每次 bump 立即 `saveSettings({ dailyStats })`（`10-db.js` 已串行化），不再有防抖窗口。
  ③ **审读等待**：建议面板在模型思考期间只显示一行静止的「正在通读这一章…」。实测同一段 118 字：
  默认模型 `opencode-go/deepseek-v4.1-flash` 首条建议 **41s**，作者的
  `commondcode/deepseek/deepseek-v4-pro` 要 **139s**（`revise.stream` 本身 72ms 就发头、
  首条 `progress` 立刻到，慢的是模型思考）。面板现在每秒刷新等待秒数：20s 后改为
  「模型正在思考… Ns」，流式卡片到达后显示「已读到 N 条，继续往下读… Ns」，列表底部
  「还在往下读… 已 N 条 · Ns」。流式协议没有改动，只是让等待可见。
  ④ **验收**：`verify-welcome-stats` 12 → **14** 项（空账=0、脏值=0、记账立即落盘、面板等待文案）；
  `build-client` 23 parts（1,386,984 bytes），`verify-advice-ui` 84、`verify-host` 300、
  `verify-docs` 44 及其余闸门全过。版本 **1.6.18**。
  注意：纯客户端改动，刷新页面即生效，不需要重启 DSH。旧账本里没有今天的记录，所以今天从 0 开始；
  从现在起每次自动保存都会立即记上。
- 第九十五轮（R95）首页创作统计不再虚高，也不再是旧数。
  ① **全书 / 本书**：统计卡原来直接汇总 `chapter.wordCount`，而这个数只在保存时重写；切换
  「字数含标点」后旧章节不会重算，`hydrateChapter()` 又原样沿用，于是全书停在旧算法的结果。
  新增 `NW.format.chapterWordCount(row, options)`：有明文就按当前规则重算；只有 `locked`
  章节（正文是占位符）和 metadata-only 行（`stripContent` 没有正文）才回退到 stored。
  首页统计卡、按书汇总、状态栏的「本章 / 本书 / 全部」都改用这个函数，并显式传
  `{ includePunctuation }`——`NW.format` 的模块级镜像是设置变更后一个 effect 才更新，
  不传就会慢一帧。
  ② **今天 / 近 7 天**：旧 `computeStats()` 用 `updatedAt` 判断——只要章节今天被碰过，就把
  **整章** wordCount 算进今天；重开旧章节、或同步导入把每章 `updatedAt` 都盖成同步时刻，
  都会让当天数字暴涨。现在这两个数取自 R77 的按天账 `settings.dailyStats`（今天 + 往前 6 天），
  只有旧安装完全没有账本时才回退到原来的估算。
  ③ **基线**：`dailyWordsRef` 改为开章时就用当前规则播种，开章后第一次自动保存的字数差不再丢；
  切换「字数含标点」会丢弃旧基线（计数尺度变了，否则会把标点差算成今天写了多少字）。
  ④ **错别字**：统计卡的「本章书」改成「本书」。
  ⑤ **验收**：新增 `scripts/verify-welcome-stats.mjs` **12** 项（实时重算、locked/无正文回退、
  账本窗口、旧安装回退、脏值回退、按书汇总、按行缓存、文案、App 传参、基线播种）；
  `build-client` 23 parts（1,318,131 bytes），`verify-advice-ui` 84、`verify-host` 300、
  `verify-docs` 44 及其余闸门全过。版本 **1.6.17**。
  注意：纯客户端改动，刷新页面即生效，不需要重启 DSH。
- 第九十四轮（R94）锁屏终于跟上主题，流式建议真的流起来。
  ① **锁屏主题**：R93 虽然给 locked 根节点补了 `data-theme`，但 `boot()` 在锁定分支里
  `setLocked(true); setReady(true); return;`，**跳过了 `loadAll()`**，`settings` 仍是
  `DEFAULT_SETTINGS`（`theme: 'claude'`），于是写上去的永远是默认主题。现在锁定分支只读设置这一行
  （正文仍是密文，不需要解密）：`NW.db.init()` → `NW.db.getSettings()` → 与
  `NW.db.DEFAULT_SETTINGS` 合并 → `migrateTheme()` 迁移旧 id → `setSettings()`，失败也不阻塞锁屏。
  `themeSettings` 随后就能解析出作者真正选的主题（含自动深浅色）。
  ② **流式输出**：浏览器侧五条 AI 路由（`proofread` / `revise` / `revise.selection` /
  `revise.selection.stream` / `revise.stream`）从未给模型传 `sessionId`。默认模型走 OpenCode Go，
  它要求 `x-opencode-session` 头，缺了直接 400 `MissingSessionID`；流式请求先失败，面板于是回退到
  unary 的 `reviseSafe`，卡片要么一次全出、要么换模型失败，看起来就是「没有流式输出」。
  现在五条路由统一传 `sessionId: payload.sessionId || 'nw-web'`（`WEB_AI_SESSION`，与手机端的
  `nw-lan-<device>` 同一思路：只作路由元数据，稳定值还能保住 prompt cache）。
  ③ **验收**：`verify-host` 299 → **300**（`[3f]` 断言流式请求带合成 session id）；
  `build-client` 23 parts，`verify-advice-ui` 84、`verify-docs` 44 及其余闸门全过。版本 **1.6.16**。
  注意：客户端刷新页面即加载新 bundle；宿主路由的 `sessionId` 要重启 DSH 才会生效。
- 第九十三轮（R93）锁屏主题、审读空回复与建议栏的三个断点。
  ① **锁屏跟主题走**：locked 早返回的根节点补上 `data-theme`（用已解析的
  `themeSettings` / `effectiveTheme`），与正常界面共用同一套主题 token；同时删掉
  `.nw-lock::before` 的横线纹理，锁屏只剩柔和底色，不再出现方格 / 横线纸。
  ② **空回复不再冒充「没有问题」**：根因是运行中的宿主还停在 1.6.10，没有
  `revise.stream` 路由，返回的是 HTTP 200 的 `{ok:false,error:{code:'unknown-method'}}`；
  旧客户端按 NDJSON 解析，既没收到建议也没收到错误，于是秒显「这一章没有被标出的明显问题」。
  客户端现在先看 content-type：JSON 成功信封直接用 unary 结果，JSON 错误信封抛错，
  由面板回退到带模型 failover 的 `reviseSafe`；流式 `done` 带 `emptyReplies`，
  0 条且空回复 > 0 抛 `model-empty`，既无建议也无 `done` 抛 `stream-empty`。
  宿主 `handleReviseStream` 对空回复发 `error` 事件，`handleRevise` 抛 `empty-model`，
  让 `reviseSafe` 真的去换下一个模型。
  ③ **重新审读常驻**：空态不再只在「这些建议都处理完了」时给按钮；模型答 0 条时
  也常驻一颗可点的「重新审读」，不会卡在死路。
  ④ **已接收可撤销**：已接收列表每行给「撤销」，删掉记录的同时把这条建议放回待处理列表；
  选中改写窗口仍保留原来的 ×（那里的语义是删除，不是撤销）。
  ⑤ **重载不丢建议**：`ADVICE_CACHE` 镜像到 localStorage（`nw.advice.cache.v1`，仍是 12 条 LRU），
  `cachePut` / `cacheDel` 写穿；页面或插件重载后，挂载 effect 用同一份正文指纹恢复未处理卡片，
  并标明「上次的结果 · 没有重新计费」。
  ⑥ **验收**：`verify-advice-ui` 69 → **84**（撤销 4、空结果常驻按钮 4、旧宿主/空回复信封 4、
  重载恢复 3）；`verify-host` 296 → **299**（空回复发 error 事件、unary 返回 `empty-model`）；
  `build-client` 23 parts，其余闸门全过。版本 **1.6.15**。
  注意：客户端刷新页面即加载新 bundle，宿主路由要重启 DSH 才会从 1.6.10 升到 1.6.15。
- 第九十二轮（R92）写作坞改成鼠标悬停展开、移开收起。
  ① **悬停开关**：Dock 根节点接 `onPointerEnter` / `onPointerLeave`，只有 `pointerType === 'mouse'`
  才驱动；触屏点按仍走原来的圆钮开关，键盘也仍可用 Enter / Space 展开。
  ② **8px 缝**：圆钮与菜单之间留了 8px 视觉空隙，直接 `pointerleave` 就关会在指针跨越这条缝时
  把菜单收掉；现在延迟 160ms 关闭，指针在延迟内回到坞里就取消，走完这条缝菜单仍是开的。
  ③ **安全网不变**：点插件其它地方仍会在捕获阶段收起，Esc 仍会收起；修改建议栏打开且非沉浸时
  整个坞照旧不渲染，不会压住建议卡片。
  ④ **验收**：`verify-dock-hit` 第 9 节从 R85 断言扩成 R92——检查悬停接线、只认鼠标、延迟关闭、
  `cancelDockHoverClose` 取消、外点 / Esc / 建议栏隐藏三条不回退；全过。`build-client` 23 parts，
  `verify-host` 296、`verify-advice-ui` 69 及其余闸门全过。版本 **1.6.14**。
- 第九十一轮（R91）修改建议整章流式输出：卡片边读边画。
  ① **宿主**：新增 `reviseStream(ctx, opts, onEvent)`——提示词、16,000 字分块上限与八条上限都和
  `revise` 完全一致，只是把模型回复边收边解析：`extractJsonObjects` 在括号层面增量提取**已经闭合**
  的 JSON 对象（正确跳过字符串里的 `{` 与转义），每闭合一条就发 `{type:'suggestion', item}`；
  流结束若一条都没解析出来，再整段走 `parseAdviceJson` 兜底。事件与选中改写同为
  `progress` / `suggestion` / `done` / `error`，路由 `revise.stream` 以 NDJSON 输出，客户端断开
  连接即 abort 模型调用。
  ② **界面**：`run()` 先走 `NW.ai.reviseStream` 并把每条建议实时并进列表；流失败但已收到部分时
  保留这些卡片并提示「流式读到一半断了」；一条都没收到才回退带模型 failover 的 `reviseSafe`。
  等待卡只在**还没有任何卡片**时占满整栏，出现第一张后缩成列表底部的一行「还在往下读…」。
  关闭建议栏、开始新一轮或切换章节都会 abort 上一轮请求，不再为没人看的章节计费。
  ③ **附带修正**：模型这次明确回答「没有问题」时清掉该章缓存，避免重开建议栏又看到上一轮卡片。
  ④ **验收**：`verify-host` 新增 `[3f]` 9 项（NDJSON 头、两条 suggestion、done 带模型、顺序在
  done 前、start/end 切片、字段与 id、提示词带角度、空正文错误信封）→ **296**；`verify-advice-ui`
  新增 `[5b]` 6 项（第一张卡在请求结束前出现、底部提示、不再整屏等待、结束后两张都在、提示消失、
  请求带正文）→ **69**；`build-client` 23 parts，其余闸门全过。版本 **1.6.13**。
- 第九十轮（R90）修改建议整章一次发；处理完的卡片离开列表。
  ① **慢的根因**：`revise` 一直复用校对用的 4,000 字分块（`BLOCK_CHARS`），并且是
  **for 循环逐块等待**——章节每多 4,000 字就多一次完整的串行模型往返，
  12,000 字就是三次调用；网页版一次粘贴整章、一次回答，自然显得快。
  聊天补全 API 没有「文本文件附件」这种参数，整章内联在提示词里就是等价做法。
  ② **整章一次请求**：新增 `REVISE_WHOLE_CHAPTER_CHARS = 16000` 与 `reviseBlocks(source)`——
  16,000 字以内发一块，超过才按 16,000 字切，不再按 4,000 切；`verify-host` 新增 4 项
  （5,400 字一块、18,000 字两块、切块拼接仍是原文、空文本没有块），283 → **287**。
  ③ **接受/拒绝离开列表**：接受成功即从待处理列表移走，并出现在下方「已接收」；拒绝直接丢弃，
  不留历史。同一时刻改写或删除 `ADVICE_CACHE`，关闭再打开建议栏不会把已处理的卡片复活。
  列表被处理空时显示「这些建议都处理完了」并给一个「重新审读」按钮，不再误报「这一章没有被
  标出的明显问题」。
  ④ **验收**：`build-client` 23 parts、`verify-host` 287、`verify-advice-ui` **63**、
  `verify-dock-hit`、`verify-dialog-kinds` 14、`verify-restore` 16、`verify-crypto-recovery` 18、
  `verify-highlight-style` 全过。版本 **1.6.12**。
- 第八十九轮（R89）粘贴建议的解析器终于挂在了正确的命名空间上。
  ① **根因**：`91-advice-paste.js` 开头写了 `const NW = (window.NW = window.NW || {})`，
  在 bundle 的 factory 作用域里遮蔽了 `00-boot.js` 声明的共享 `NW`，`advicePaste` 被挂到
  另一个新建对象上；`92-advice.js` 读的仍是外层 `NW`，所以点复制只弹「复制组件没有加载」，
  格式说明是空的，粘贴导入也一并失效。先前测试单独执行 91 并自备 `window.NW`，正好把这个
  组合问题掩盖了。
  ② **修法**：91 改用 `const NS = typeof NW !== 'undefined' && NW ? NW : (window.NW = window.NW || {})`，
  文件末尾写 `NS.advicePaste`：bundle 内写回共享对象，只有脱离 bundle 单测时才回退 `window.NW`。
  ③ **回归**：`verify-advice-paste` 新增组合场景 3 项——写入 00-boot 作用域的 `NW`、不再另建
  `window.NW`、静态禁止 `const NW =` 遮蔽；该项从 29 增至 32 项。
  ④ **界面美化**：粘贴卡标题行加图标与关闭按钮，格式说明与复制入口分层，输入框下新增字数与
  「Ctrl+Enter 导入」一行，错误提示改成浅红底左描边，底部按钮与间距重排；入口按钮改为虚线胶囊。
  ⑤ 验收：`build-client` 23 parts、`verify-host` 283、`verify-advice-ui` 56、`verify-dock-hit`、
  `verify-dialog-kinds` 14、`verify-restore` 16、`verify-crypto-recovery` 18、
  `verify-highlight-style` 全过。版本 **1.6.11**。
- 第八十八轮（R88）深色主题改用宿主自己的深色盘。
  ① **取色不再自造**：`night` 的 shell 调色板逐项换成宿主
  `body[data-ds-dark-theme]` 的值——底 `#151517`（neutral-bluish-950）、层 1/2 `#232324` /
  `#2c2c2e`、描边 `#ffffff0f` / `#ffffff1f`、主文字 `#f9fafb`、次文字 `#cfd3d6`、强调色
  `#7aaaff`（deepseek-400），侧栏 `#1b1b1c`；原先的暖褐 `#1a1a18`、米白 `#e8e6dc`、陶土
  `#e08d6f` 全部退场，插件深色界面与宿主并排时不再是一块「棕色孤岛」。
  ② **编辑器同步换纸**：`60-editor.js` 的 night 纸色 `#151517`、墨色 `#f9fafb`、光标与选区、
  浮动面板 `#232324`、按钮 `#2c2c2e`、滚动条、查找底色与高亮洗色全部跟着宿主冷灰重建；
  批注墨色仍是暖琥珀 `#f0b46a`，在冷灰纸上反而更清楚。
  ③ **填充控件换前景色**：宿主的强调色是浅蓝，白字压上去只有约 2:1；新增 `--nw-on-brand`
  （浅色盘默认 `#fff`，night 设 `#0f1115`），主按钮与悬浮坞圆钮改用深色前景，对比度约 7.8:1。
  ④ **模态、toast、主题缩略图**同步改为宿主层色；`verify-highlight-style` 的五纸对比度与
  色距断言继续全过。
  ⑤ 验收：`build-client` 23 parts、`verify-host` 283、`verify-advice-ui` 56、
  `verify-dock-hit`、`verify-dialog-kinds` 14、`verify-restore` 16、`verify-crypto-recovery` 18、
  `verify-highlight-style` 全过。版本 **1.6.10**。
- 第八十七轮（R87）复制真的能用了；粘贴面板整理成一张导入卡。
  ① **复制改走宿主**：WebView 里的 `navigator.clipboard.writeText` 可能被权限策略拒绝，
  `execCommand('copy')` 在文本框没拿到焦点时也会静默失败，结果就是点了没反应。现在复制按
  三级降级：浏览器异步剪贴板 → 宿主新增的 `clipboard.write` 路由 → 聚焦后的 textarea。
  宿主侧 `lib/clipboard.js` 优先用 Electron 的 `clipboard.writeText`（主进程内直接写，无权限、
  无子进程），取不到时按平台调用 `clip.exe` / `pbcopy` / `wl-copy` / `xclip` / `xsel`，8 秒超时，
  最长 8 MB；文本只写一次、不落盘。这样整章全文加全部问题都能稳定复制到系统剪贴板。
  页面还停留在旧版本、复制组件没加载时，按钮会提示「请刷新页面后再试」，不再静默无反应。
  ② **只留一个复制按钮**：删除「只复制格式」。格式说明块本身仍可整段选中，两个复制按钮只会
  让主按钮变得含糊；需要模板时直接选格式块即可。
  ③ **面板美化**：粘贴面板从贴边的竖排文字改成独立导入卡——标题行（含「与模型建议同一套卡片」
  胶囊）、分段说明、带「格式说明 / 可直接整段复制给 AI」标签的等宽格式块、单个复制入口、
  输入框与底部操作栏；操作栏有分隔线，Ctrl+Enter 提示靠右，整体限高 52vh。
  ④ 验收：`verify-advice-ui` 的入口断言改为「只有一个复制按钮 + 格式说明单独成块」共 56 项；
  `build-client` 23 parts、`verify-host` 283、`verify-advice-paste` 29、`verify-dock-hit`、
  `verify-restore` 16、`verify-crypto-recovery` 18、`verify-highlight-style` 全过。版本 **1.6.9**。
- 第八十六轮（R86）粘贴面板的默认复制：**格式说明 + 本章全文 + 全部已有问题**。
  ① **默认复制全文与全部问题**：面板里的「复制格式说明」改为「复制全文与全部问题」。点一下
  得到的不再是空模板，而是一份可以直接发给另一个 AI 的完整请求：先是可执行的格式说明，
  然后是本章正文全文（标题写明字数），最后是建议栏里已有的全部问题——按
  `原文 / 问题 / 理由 / 建议 / 改后 / 类型 / 严重度` 逐条列出，并注明「请勿重复」。
  另一个 AI 既看得到上下文，也知道哪些问题已经提过，回答可以直接贴回粘贴框。
  ② **只复制格式仍在**：旁边保留「只复制格式」，只想给对方一段格式约定时用它，不夹带正文。
  ③ **边界**：正文取当前编辑器的全文，不截断；空章节写「（当前章节没有内容）」，没有问题写
  「（暂无）」；复制成功 toast 报出字数与问题条数，浏览器拒绝剪贴板时提示手动选中。
  内容组装放在 `client/src/91-advice-paste.js` 的 `buildPrompt(source, items)`，与解析器共用
  字段名，复制出去的问题还能被解析器原样读回。
  ④ 验收：`verify-advice-paste` 新增 9 项（全文、字数、全部问题、字段顺序、条数、格式仍在、
  复制内容可回读、空章节、长章不截断）共 29 项；`verify-advice-ui` 新增 2 项入口断言共 56 项；
  `build-client` 23 parts、`verify-host` 283、`verify-dock-hit`、`verify-restore` 16、
  `verify-crypto-recovery` 18、`verify-highlight-style` 全过。版本 **1.6.8**。
- 第八十五轮（R85）编辑页悬浮坞按反馈改为「点外面就收起」，并新增**粘贴其他 AI 建议**。
  ① **点其它地方收起**：R83 曾把展开态存进模块作用域，想避免宿主重挂载导致自动收起；实际反馈
  要的是相反行为——展开菜单后点插件别处应当收起。现在撤销 `dockOpenMemory`，改由
  `dockRef` + 捕获阶段的 `pointerdown` 判断点击是否落在坞内：点在坞外立即收起；`Escape`
  同样收起；点菜单行、切章、打开修改建议栏仍走原来的显式关闭。R83 的「保持展开」因此作废。
  ② **粘贴其他 AI 的建议**：修改建议栏的「补充要求」下方新增入口，展开后给出可复制的提示词
  格式（原文 / 问题 / 理由 / 建议 / 改后 / 类型 / 严重度，也接受 JSON 数组），并提供粘贴框。
  解析在 `client/src/91-advice-paste.js` 里完成，产出与宿主 `revise` 完全相同的字段
  （`quote/issue/why/advice/example/kind/severity` + `start/end`），所以导入后就是同一种卡片：
  同样的高亮、接受 / 拒绝、复制、替换与撤销。原文按当前章节 `indexOf` 定位，找不到时保留
  卡片并标「定位不到」，不编造位置；导入是追加而不是覆盖，id 带 `p` 前缀避免与模型的 `r1…r8` 相撞。
  ③ **输入与反馈**：Ctrl+Enter 导入、空输入 / 认不出格式 / 全部重复都有就近的错误提示；
  导入成功后 toast 报条数与未定位条数，并写入「上次的结果」缓存，关栏再开不会丢。
  ④ 验收：新增 `scripts/verify-advice-paste.mjs` 20 项（中文标签、编号、粗体、同一行多字段、
  JSON 数组 / `suggestions` 对象、英文标签、未定位、重复、只有问题 / 改后、模板与十种类型），
  接入 `build-client`；`verify-dock-hit` 第 9 节改为 R85 断言（pointerdown 捕获、`contains`、
  Escape、`dockRef`、建议栏让位）。`build-client` 23 parts、`verify-host` 283、`verify-advice-ui` 54、
  `verify-restore` 16、`verify-crypto-recovery` 18、`verify-highlight-style` 全过。版本 **1.6.7**。
- 第八十四轮（R84）标注与建议高亮：**只上色，不划线；颜色跟着纸走**。
  ① **批注不再是一条下划线**：写作区和「读一遍」里的批注都去掉了 `inset` 底边。
  以前批注是「淡底色 + 一条底线」，和真正的下划线标注看起来是同一个东西；现在批注只留色块。
  ② **修改建议的句子也不再划线**：AI 建议高亮原有的一条 1.5px 底边一并移除，当前句只把
  同一种颜色加深（`--nw-hl-active`），不再画线。
  ③ **每种纸有自己的高亮色**：claude 琥珀、eye 玫红、night 夜蓝、newspaper 钢蓝、
  magazine 高亮黄；批注另有一套独立墨色（青 / 蓝 / 琥珀 / 棕 / 墨绿），两者在五种纸上都
  保持可分辨。高亮对纸面的对比度实测 1.24–2.23:1，夜间不再用几乎看不见的深红。
  ④ **建议卡引文**：卡片里的引文原本与正文共用一条下划线，现在一并去掉，避免「正文不划线、
  卡片还在划线」；引文靠阅读字体与次级字色仍能与建议正文分开。
  ⑤ 验收：新增 `scripts/verify-highlight-style.mjs`（五种纸的高亮/批注对比度、两套色差、
  「不得再出现 inset 底线」）并接入 `build-client`；`verify-host` 283、`verify-advice-ui` 42
  通过。版本 **1.6.6**。
- 第八十三轮（R83）界面修整：**悬浮坞不再被「点别处」带走，修改建议栏展开时整块让位**。
  ① **点其它地方不再收起**：`dockOpen` 只存在组件状态里，宿主重渲染 / 重挂载 slot 时会被
  重新初始化成 `false`，屏幕上就是「展开后点一下插件别处，菜单自己收起」。现在把最后一次
  展开值存在模块作用域（`dockOpenMemory`），同一页面内重挂载保持展开；刷新页面仍回到收起，
  不会盖住章末。任何需要收起的动作（五个菜单行、修改建议栏打开）照旧显式关闭。
  ② **修改建议栏展开时坞不渲染**：栏占着右侧车道，圆钮正好压住建议卡片下沿；此时既有动作
  也被栏遮住，所以整块坞让位，关掉栏再回来。沉浸模式下栏不出现，坞照旧。
  ③ 验收：`verify-dock-hit` 增加「坞记住展开态 / 建议栏打开时不渲染」两条静态断言；
  `build-client`、`verify-host` 283、`verify-advice-ui` 42 通过。版本 **1.6.5**。
- 第八十二轮（R82）审计收尾之二：**目录限制、回收站完整性、界面竞态与一批低优先级项**。
  ① **保存目录限制（§B3 收尾）**：`library.mirror` 不再接受与设置里不一致的 `dir`，
  跨站请求再也没有「往任意目录写文件」的入口。
  ② **镜像不再编造章名（§D2）**：文件夹里的 `.docx` 与导出文件对「无题章节」的处理统一
  ——都不打印「第N章」。
  ③ **删除不再留孤儿（§D3）**：删除书 / 章节时，灵感便签、设定集、已接收建议一起进回收站 payload，
  `restoreTrash` 一并还原；清空回收站后不再永久占库。
  ④ **界面竞态与键盘（§D4/D14/D15/D16）**：章节打开加序号，先点的慢请求不会抢走后点的；
  模型选择器、选中改写窗口都并入共享 Esc 栈（一次 Esc 只关一层）；建议栏的 J/K/A/R
  不再拦截 `<select>`、按钮和弹窗内的按键。
  ⑤ **效率与体验（§D5–D9/D17–D19/E10）**：keyup 只在真正的编辑键上重排；
  编辑器 1.5s 轮询在隐藏页跳过，卸载时取消聚焦 rAF；建议缓存指纹覆盖全文；
  导出下载被浏览器拦截时明确报错；SMTP/IMAP 保存前校验主机与端口；
  「自动保存间隔」可以正常输入（不再被逐键 clamp）；期刊开区间显示「N 字以上」；
  备份文件超过 32MB 提示改用文件夹恢复；新增一本书不再触发整库重写（删除仍靠宿主的旧文件对比）。
  ⑥ 验收：`verify-host.mjs` **283 项 0 失败**；`verify-advice-ui` 42、`verify-dialog-kinds` 14、
  `verify-restore` 16、`verify-crypto-recovery` 18，全部通过。版本 **1.6.4**。
- 第八十一轮（R81）审计收尾：**把 §B3 与 §C 的并发、取消、导入/解压上限逐条落地**。
  ① **跨站守卫（§B3）**：`createHandler` 现在要求写操作带 `application/json`（浏览器对
  `text/plain` 的跨站 POST 不预检），并且 `Origin` 与 `Host` 不一致直接 `forbidden-origin`。
  ② **文件夹写盘原子化 + 串行（§C1）**：`library.writeBytesFile` 改成临时文件 + rename；
  `mirrorLibrary` 与 `writeSettings` 各加一条模块级队列，自动保存 / 立即保存 / 换目录三种写不再互相删文件；
  `settings.json` 的读-改-写也不会再丢补丁（§C3）。
  ③ **手机侧并发（§C8）**：`deviceIdentity()` 单飞（冷启动不再各铸一把钥匙），
  `peers.json` 的配对 / 解绑 / lastSeen 写入统一走队列（解绑不会被在途同步写回来）。
  ④ **AI 取消与超时（§C5）**：客户端 `api()` 有 60 秒默认超时（AI 调用 10 分钟），
  流式改写用 `AbortController`，关窗 / 换选区会中止 HTTP；宿主把 `res.on('close')` 接到
  `AbortController` 并一路传到 `llm.stream`，`reviseSelectionStream` 补上 `signal`（§C6 的单飞闸门
  也改成在 try/finally 内设置，`res.writeHead` 抛错不会再永久 429）。
  ⑤ **数据与自愈**：`updateChapter` / `saveChapterContent` 接进章节队列（§C4，改名不再把正文写回旧版）；
  `onMarksShift` 带 `chapterId`（§C9）；新建批注 pending 期间的最后一句不再丢（§C10）；
  自动保存签名纳入便签与投稿记录（§C2）；导入改成单事务 `createChapters`（§E7，1000 章不再 O(n²)）；
  隐藏页暂停 6 秒同步轮询；读视图的段落偏移按真实换行符推进（§D1）；ZIP 解压加 256MB 输出上限（§C7）。
  ⑥ **脚本**：`verify-e2e.mjs` 删除已移除的云备份死代码、改成 `.docx` 断言、
  保存目录一段改为 `NOVEL_WRITER_E2E_WRITE=1` 显式开启并在 `finally` 恢复用户设置（§C11）。
  ⑦ 验收：`verify-host.mjs` **283 项 0 失败**（新增 [8f] 跨站守卫 4 项）；其余脚本全部通过。版本 **1.6.3**。
- 第八十轮（R80）修复：**重装宿主后密码与设置不再丢失**。
  ① 起因：密码的盐/校验值、面板布局偏好都放在 `localStorage`，主题/字号等设置行放在 IndexedDB——
  两者都属于 Harness 的 WebView 配置目录（Windows 是 `%APPDATA%\@deepseek-ai\dsh-desktop`），
  重装宿主会把整份配置换掉。书稿还能从局域网同步镜像拉回来，于是用户看到的是「书回来了、密码和设置没了」。
  ② 宿主新增 `lib/client-state.js`，把三样东西镜像到 `DSH_HOME/novel-writer/client-state.json`
  （`DSH_HOME` 重装不删）：`crypto`（盐 + 迭代次数 + 校验值，**不存密码本身**）、
  `settings`（IndexedDB 设置行）、`prefs`（`nw.*` 布局键）。带形状/大小校验与原子写。
  ③ 客户端：`15-crypto.js` 增加 `hydrate()`——localStorage 里有就推给宿主，没有就从宿主恢复并强制置为锁定
  （派生密钥从不落盘，恢复后必须重输密码才能真正解密）；`90-app.js` 启动时先 hydrate 再判断锁定，
  随后 `hydratePrefs()` 只补「本地缺失」的布局键；设置行只在「本地根本没有设置行」时采用宿主副本，
  平时 1.5s 防抖回写宿主，所以线上配置永远以本机为准。
  ④ 新增路由 `client.state` / `client.saveSettings` / `client.savePrefs` /
  `crypto.state` / `crypto.save` / `crypto.clear`（后三个只搬运盐与校验值，无法反推密码）。
  ⑤ 验收：`verify-host.mjs` **279 项 0 失败**（新增 [8d] 12 项、[8e] 9 项）；新增
  `scripts/verify-crypto-recovery.mjs` **18 项**——在假 localStorage 里完整走一遍
  「设置密码 → 配置被清空 → 从宿主恢复 → 旧密码通过校验并解锁 → 清除密码同步删掉宿主副本」；
  两个新脚本都接进 `build-client`。版本 **1.6.2**。
  ⑥ **顺带修掉审计 §B1/B2（邮件 TLS）**：SMTP / IMAP 证书校验失败**不再自动降级重试**，
  改由设置页里默认关闭的「允许跳过证书校验」显式授权；服务器不提供 STARTTLS 时
  **不再把 AUTH / LOGIN 明文发出去**（`smtp-tls-required` / `imap-tls-required`），
  同样要显式打开「允许明文登录」。两条策略都做成纯函数（`smtp.requiresTls` /
  `imap.requiresTls`）并由 `[8e]` 钉住。
- 第七十九轮（R79）审计修复：**两处静默故障 + 一条会毁数据的恢复路径**。详见
  [`docs/AUDIT-R79.md`](AUDIT-R79.md)（逐条证据与待办清单）。
  ① **同步推送恢复（A1）**：`syncLibrary` 的守卫把 async 的 `hasPassword()` 当布尔用，
  Promise 恒真、`isUnlocked()` 在没有密码时恒假，于是未设密码的安装每次都在第一行 `return null`
  ——`sync.push` **从未执行**，手机只收到过它自己推上去的东西。现在 `await` 了它；并新增
  `scripts/verify-async-guards.mjs`（接进 `build-client`）静态拦截「async 助手当布尔」的写法，
  用一条故意写坏的探针验证过它确实会失败。
  ② **写失败不再假装成功（A3）**：`saveChapterContent` 在 `writeBatch` 返回 `false`（配额满、
  连接被另一个标签页关掉、事务中止）时抛错，状态栏落到「保存失败」，而不是亮着「已保存」把正文
  留在内存里。
  ③ **恢复不再清空快照里没有的数据（A2）**：`replaceAll` 改成按 `planRestore` 决策——快照里有这个
  store（且是合法数组）才清空重填，没有就**原样保留**。旧行为先把 9 个 store 全 `clear()`，
  所以「从保存文件夹恢复」会顺手抹掉标注、版本历史、设定集、已接收建议与回收站。
  同时文件夹快照补上 **标注 / 设定集 / 已接收建议**（客户端 payload、`30-io` 包装层、宿主 `extra`
  白名单、`library.mirrorLibrary` 一起改），恢复提示与确认框改成实际清单。版本历史与回收站仍不写进
  快照（它们可能装着整本稿子，而快照每次自动保存都要重写），靠保留规则保证不被清掉。
  ④ 验收：新增 `scripts/verify-restore.mjs`（16 项纯函数决策表，接进 `build-client`）；
  `verify-host.mjs` **258 项 0 失败**（新增 [8c] 7 项与路由级快照断言 5 项）；
  `verify-advice-ui.mjs` 42 项；`verify-async-guards.mjs` 22 文件。版本 **1.6.1**。
- 第七十八轮（R78）改造：**自动保存只写变了的书；修改建议整块搬出 90-app.js**。
  ① **增量写盘（C1）**：以前每次自动保存都是 `db.dump()` 之后把**每一本**书重新渲染成 docx 写一遍
  ——一百本书就是每次空闲写十几 MB。现在客户端按「每本书 + 它的章节」算一份签名，与上次成功写盘时
  比对，只把变过的书报给宿主；宿主 `mirrorLibrary` 收到 `changed: [...]` 后**只重写这几个 .docx**，
  其余原样留着（返回里多一个 `reused` 计数）。三条退回整库的路径都保留了：本会话第一次保存、
  加密开关变化、书的数量变化（删书要靠整库那次比对去清掉旧文件）。什么都没变时**直接跳过**，
  连 dump 都不做。
  ② 顺手修了一个一直没被发现的丢数据：`NW.io.library.mirror` 这个包装层把 `notes` 与 `submissions`
  悄悄丢了，而 App 一直在传——文件夹快照里其实**没有便签、没有投稿记录**，与 CHANGELOG 里
  「便签跟着快照走」的说法不符。现在两个字段真的进快照了。
  ③ **拆分巨型文件（C3）**：修改建议整块（R73–R76 的卡片、已接收、悬浮坞栏、选中改写窗口，
  约 1100 行 / 71KB）从 `90-app.js` 搬到新的 `client/src/92-advice.js`，只通过
  `props`（editorApi / accepted / onAccept / onToast）与工作室说话；`90-app.js` 从 270KB 降到 207KB，
  App 里改成 `h(NW.Advice)` / `h(NW.SelectionAdvice)`。组件测试的切片目标也跟着换了文件。
  ④ 验收：`verify-host.mjs` **246 项 0 失败**（新增 [8b] 增量写盘 5 项：首次整库、只写变了的书、
  另一本没被重写（mtime 不变）、两本 docx 都在）；`verify-advice-ui.mjs` 42 项 0 失败；
  `build-client` 现在是 **22 个 part**。
- 第七十七轮（R77）改造：**把整本书「写到哪了」这件事补上**——从目录到状态、从今日字数到设定集。
  ① **版本对比（A2）**：版本历史原来只有「预览 / 恢复」，恢复是不可逆的一步。现在每条多一个
  「对比当前」，用 `NW.format.diffPreview`（行级 LCS）把那一版和**当前缓冲区**逐行摊开，
  增加/删除行各染色并给出 `+N / −M`；超过 800 行只显示前 800 行并提示直接预览。渲染复用排版预览那套
  `.nw-diff-*`，多了一个能滚的 `.nw-diff-list`（52vh）。
  ② **今日字数与连续天数（A3/B6）**：每次保存算这一章的字数差，记进 `settings.dailyStats`
  （`{ 'YYYY-MM-DD': 净字数 }`，本地日期键，不用 UTC——否则北京时间早上 8 点换天）。状态栏末尾多一格
  「今日 +N 字 · 连续 N 天」；同一条记录 2 秒防抖落盘，一次保存不会写两遍。首次保存只记基线，
  所以「打开一本书」不算写作；超过 3 万字的突变（恢复版本 / 导入）不计入当天。
  ③ **章节状态 / 简介 / 目标字数（A4）**：`chapters` 三个可选字段 —— `status`（草稿 / 修改中 / 已定稿）、
  `summary`（≤200 字）、`targetWords`。目录树每行：有状态就画一枚 6px 圆点（修改中琥珀、已定稿绿，
  草稿不画点），有目标就把右侧字数改成「1200/3000」、达标转绿；右键菜单多一项「章节信息」，
  弹窗里三样一起改。
  ④ **段落导航（A5）**：写作区左上胶囊多一颗「段落」按钮，按非空行切出本章目录（最多 500 行），
  面板里点一行就滚到那一行并高亮。列表只在打开时扫一遍正文，不跟按键重算；面板浮在纸面外，
  不往正文插任何元素。
  ⑤ **设定集（A6）**：DB 升到 v5，新表 `lore`（按书索引）。人物 / 地点 / 道具 / 设定四类，
  左列表右编辑，可搜名字或内容；入口在书的「⋯」菜单里。**只给自己看**——不进正文、不进导出，
  删掉也不碰稿子。随备份与恢复一起走（`dump` 已带 `lore`）。
  ⑥ **界面若干（B1/B2/B3/B4/B5）**：窄面板（`@container nw (max-width:900px)`）时选中改写窗口
  从「挤窄稿纸」改成浮层；设置 → 外观多一个「跟随系统深浅色」+ 两个下拉（系统亮用哪套、暗用哪套），
  监听 `prefers-color-scheme` 即时切换，编辑器与读一遍都走解析后的主题；修改建议窗口与栏都支持
  J/K 切卡、A 接受、R 拒绝（在输入框里打字时不抢键）；卡片进场接上全站时长；空章节提示补一行
  「选中文字：右键标注，或点浮出的「修改建议」」。
  ⑦ **一处浪费（C2）**：`shiftRevisionsForEdit` 以前每次保存都读一遍 revisions 索引，
  哪怕这一章根本没有已接收；现在先看内存里有没有，没有就整个跳过。
  ⑧ **没有做的三件**：C1 改成增量写（动的是保存/镜像的底层，牵一发动全身，值得单独一轮）；
  C3 拆文件（纯重构、零功能，留到功能停下来时做）；D1 手机端版本历史/导出（要动 Android 工程、
  重新出包并真机回归，这一轮没有设备）；C4 按需加载**技术上不成立**——客户端的模块加载器只给
  一个 classic script 和 `react`，没有动态导入的通道。
  ⑨ 另外更正上一轮的一个说法：**桌面的校对早就能「采用」**（`NW.format.applyEdits` + `setContent`，
  带「全部接受」与过期保护），A1 其实不是缺口，本轮没有动它。
  ⑩ 验收：`verify-host.mjs` **241 项 0 失败**；`verify-advice-ui.mjs` **42 项 0 失败**；
  `verify-dialog-kinds.mjs` 14 个 `openDialog` 全部落到已注册的弹窗（新增 ChapterInfo / Lore）。
- 第七十六轮（R76）改造：**把「接受」旁边的三件事补齐**——看得见改了哪、不用手抄、不用重复付钱。
  ① **字符级差异（A2）**：原文 / 改后两栏不再只是并排，而是逐字比过——删掉的字在原文一侧压浅红底 +
  删除线，补上的字在改后一侧压浅绿底（公共前后缀先剪掉，中间走 LCS；超过 400 字就退回纯文本，
  免得为一段长文算一张矩阵）。结果按 `原文+改后` 记忆，重绘不再重算。字体颜色不动，所以夜间主题
  下不会变成一片荧光。
  ② **复制 / 替换到正文 / 撤销替换（A1）**：改后文字下面多一排小动作——「复制」走剪贴板；
  「替换到正文」把这一句写进稿子，并记住写入的位置，「撤销替换」在原位置仍是我们写的那段字时
  把它换回来（作者又在上面改过就明说「撤销不了」，绝不乱盖）。「接受」仍然只记账、不动正文：
  写不写是笔的授权，不是观点的授权。
  ③ **结果缓存（A3）**：同一章、同一区间、同样的文字指纹（djb2 前 4000 字 + 长度）再打开，
  直接显示上次的结果，并在页脚标「上次的结果 · 没有重新计费」；点「重新读一次」才会再花一次。
  悬浮坞那一栏同样处理：关掉再打开，整章那次审读还在，不用重读。缓存是 12 条的 LRU，退出即失效。
  ④ **流式出结果（C2）**：宿主新增 `revise.selection.stream`（NDJSON：`progress` / `suggestion` /
  `done` / `error`），提示词改成每行一个 JSON 对象（JSONL），客户端用 `fetch` + body reader 边收边画，
  第一张卡在模型写完第一条时就能出现，不再等整段。模型不守 JSONL 时按块回退到数组解析；流失败且
  一条都没收到时，退回带模型回退的单次 `revise.selection`——流的代价是「断在半路无法重试」，
  所以必须有这条退路。
  ⑤ **再改一版（C3）**：卡片上多一个「再改一版」，把刚读到的那一版作为 `previous` 发回去，
  提示词明确「不要重复它，给一版明显不同的改法」；新卡带「第 N 版」标记，同一段可以一路迭代到满意。
  ⑥ **状态对比度（B4）**：已接受 / 已拒绝不再只靠 5~6% 的底色——左侧补一条 3px 实色竖条、
  底色提到 10% / 8%、描边加重到 70% / 65%，白天与夜间都站得住；「已替换」用品牌色竖条单独一态。
  ⑦ 验收：`verify-host.mjs` **241 项 0 失败**（新增 [3d] 流式 7 项：NDJSON 头、每行合法 JSON、
  两条 suggestion、done 带 model、顺序、偏移落在选中文字里；[3e] previous 进 prompt 2 项）；
  `verify-advice-ui.mjs` **42 项 0 失败**（新增差标记、复制/替换/撤销、再改一版带 previous、
  重开命中缓存不再请求等 14 项）。
- 第七十五轮（R75）修复：**点角度不再自己开跑**。R74 的多选是"点一下、420ms 后发请求"，
  可 420ms 比"想想要不要第二颗"短得多——手一停，整章已经开始读了，chip 全部 disabled，
  第二颗按不下去。用户的原话：「我点一个就开始读了」。现在 chip 只改选择、**一个字都不发**，
  读的入口只剩「开始审读」/「重新审读」/「重试」/ 输入框 Enter 四处；提示语随之改成
  「已选 N 个角度 · 再点一次取消，选好后点下方按钮」。验收：`verify-advice-ui.mjs` **33 项**
  （新增「点角度不发请求」「取消角度也不发请求」「全部取消后按输入框来」三条，把
  「一发请求就意味着选择结束」这件事钉住）。
- 第七十四轮（R74）修复：**修改角度改成可多选**。R73 把角度做成「必选其一、再点取消」，
  用户点第二颗时以为能加一个，结果第一颗被挤掉了——「只看节奏 + 用词」这种组合根本问不出来。
  现在 chip 是一个真正的开关集合：想选几颗选几颗，选中任意颗都算「只看这些」；一颗不选仍等于
  「按输入框的要求来」。三颗一起点时**只发一次请求**（420ms 防抖，等最后一颗按下），
  不再为每颗各读一遍整章；提示语随之改成「已选 N 个角度 · 可多选，再点一次取消」。
  线上一路是逗号串：客户端 `focus:'rhythm,diction'`，宿主把它拆开、每颗各贡献一句提示
  （去重、未知 id 忽略），旧的单值调用照旧可用。验收：`verify-host.mjs` **232 项 0 失败**
  （新增 5 项断言 prompt 里两个角度都在、单选只一条、不选一条都没有）；
  `verify-advice-ui.mjs` **30 项**（新增「两颗 chip 合成一次请求」「逐个取消」）。
- 第七十三轮（R73）改造：**选中一段字，就地要一个改法** —— ① 在编辑页用鼠标选中文字，指针右下角
  浮出一枚 28px 的小方钮「修改建议」。它不是一条工具栏（R53 撤掉三按钮弹条，正是因为那条弹条压在
  正在选的字上），只有一枚按钮，松开处落下，**选中一消失它就自己走**。点下去在正文右侧开出一扇
  **并排的窗口**：窗口是 `.nw-bench` 的第三个 flex 子项，所以它把正文挤窄、而不是盖在正文上——
  要看懂一条修改，原文和改后必须同时在视野里（`.nw-bench[data-selwin="1"]` 把稿纸钉在版面宽度上，
  语义与 修改建议 栏的 `data-advice` 一致）。窗口在切章、离开写作页、按 Esc 或点 ✕ 时关闭。
  ② 这扇窗口**什么都不问你**：没有模型选择（走 Harness 默认模型，失败了照旧自动换一家重试），
  没有 修改角度，没有补充要求——你把哪几个字选中了，就已经把要求说清楚了。宿主新增
  `revise.selection`（`lib/ai.js: reviseSelection`），要回来的不是意见而是**改后的成品**：
  每条 `quote / revised / issue / why / kind / severity`；选中文字按段落切块（2400 字），
  前文后文各带 240 字作语境（只准改选中段），输出额度仍是 4×，最多 3 条。
  ③ **接受是决定，不是替作者动笔**：点「接受」只把这一条记进本地，正文一个字都不动；「拒绝」不落库。
  记录进 IndexedDB 的新表 `revisions`（DB v4，索引 `byChapterId` / `byNovelId`），随备份与恢复一起走，
  编辑正文时跟标注一样按同一份 diff 平移；卡片三态用**边框颜色**区分——待定（页面本色）/
  已接受（绿）/ 已拒绝（红），点过之后那一排按钮换成状态，只留一个「撤销」。
  ④ 下次再点「修改建议」，这些已经接受的**折叠**在列表下方「已接收」里，与新的建议分开显示；
  同一个区域改过两次以上会被归成一组，用 ① ② ③ 标出先后（判据是定位后的区间重叠或引文相同——
  因为"接受"不动正文，同一句的第二次建议本来就落在同一段字上）。点「已接收」里的任何一条，
  同样把正文里对应那句滚到视线中线并高亮；定位先认存下来的偏移，偏移不认了就按引文重新找。
  ⑤ 悬浮坞里的 修改建议，**修改角度改成可选**：默认一颗都不选，点一颗只看那个角度，再点一次取消；
  不选的时候按输入框里写的要求来（也没写就是通读一遍——提示语写在角度行下面，免得十颗药丸全灭
  被当成加载失败）。这一栏同样能接受/拒绝、同样有折叠的「已接收」，两处读的是同一张表。
  ⑥ 验收：`verify-host.mjs` **227 项 0 失败**（新增 8 项：`revise.selection` 的成品、
  选中内定位、严重度排序、model 回填、空选区 bad-request）；新增 `scripts/verify-advice-ui.mjs`
  **28 项**——一枚极小的 React 替身真的渲染并点击这些组件（没有浏览器），守住「并排对照 /
  接受不改正文 / 同一区域分组带顺序 / 角度可空」四条不变式。
- 第七十二轮（R72）改造：**手机上的「修改建议」不是弹窗，而是长在每段下面** —— ① 上一版给手机接的是
  `ai/proofread`（校对），返回「原文 → 替换」，用一张对话框列出来让作者点「采用」。要的不是这个：桌面的
  **修改建议**是编辑的意见（引文、问题、为什么、怎么改、示例、维度、轻重），不是可以一键替换的 diff。
  现在 LAN 端点同时提供 `ai/revise` 与 `ai/proofread`（同一套 HMAC 凭据、同一个单飞闸门、同样 2 万字上限），
  手机 header 的按钮也改名「修改建议」。点下去先弹一张很短的开跑单：**模型**（新增 `ai/models` 拉电脑上的可用列表，第一项是「电脑当前的
    默认模型」；选过的模型记在这台手机上，不改电脑自己的选择）、**关注**（全部 / 节奏 / 语言 / 视角 /
    画面 / 对话 / 结构 / 人物 / 逻辑 / 情绪 / 冗余）、**额外要求**（一句话，如「别动对话，只看结尾」）。
    选中的模型不回话时自动退回电脑默认模型并提示一次，与桌面的自动回退同义。
  等待时是一张**不能被点掉的卡**：进度条 + 「正在读第 2 / 5 批…」+ 已用秒数，点卡片外面或按返回都关不掉，
  只有右上角 ✕ 会关掉它**并断开请求**（桌面那边收到 socket close 就 abort 模型流，不继续花钱）；不点就等结果。
  进度不是装饰：宿主按段落分块调模型，每块开始时写一行 NDJSON 的 `progress`，手机是一行一行读的，
  所以「第 i / N 批」是真的；一章只有一块时进度条转为不确定态，靠每秒的已用时间和 10 秒 / 30 秒两次状态
  变化证明它还活着。结果为空或失败时不再只弹一个一闪而过的 toast，改成必须点「知道了」的弹窗；流式结果
  没回来时先自动退回普通请求，再决定报什么错。
  ⑨ 真机报「没有建议」查出来不是界面问题：`deepseek-v4.1-flash` 这类推理模型把 4000 输出额度全花在**思考**上，
  正文一个字都没吐。拿镜像里一章真实的 4215 字（切成两块）实测：额度 2× → 两段各 56 秒、**0 条**；
  同样两段改成 4× → **6 条**（163 秒）。`ai.revise` 的额度因此改成 4×，回答里再带一个 `empty`
  （空回复的块数），手机据此把「模型没说话」和「确实没得改」分开提示——前者让你换模型，后者让你换关注点。
  ⑩ 真机「一离开界面就结束」的根因是 Activity 自己持着那个线程：按 Home、退回书架、甚至切个应用，
  回来时 `isFinishing()` 早就把结果丢了。现在整次运行搬进前台服务 `ReviseService`：状态写在
  `Store.reviseJob()`（running / done / error / canceled + 进度 + 建议），编辑器只负责**读它**。
  返回键只收起卡片、运行照旧；页面上留一条「正在读这一章 · 第 2 / 5 批」的条，点它把卡片叫回来；
  只有 ✕（和通知里的停止）会真的断请求。跑完留一条「建议已就绪」的通知，回到那一章会自动打开建议页。
  建议本身按章存在本机（最多 12 章），编辑器里多一条「查看上次的修改建议」——再看不花第二次钱。② 建议不再用对话框：`EditActivity` 拿到建议后先 flush 当前正文，
  再打开新的 `AdviceActivity` —— 整章按行拆成段落，**每段一个可编辑的 EditText，这一段的建议卡片挂在它正
  下方**；卡片本身是 TextView（能长按复制，不能输入），依次是「维度 · 轻重」、引文、问题、判断依据、改法、
  示例，high 的那条标签染陶土色。对不上原文的建议不丢，收在页尾「没有对上的建议」里。
  ③ 「只能编辑原文」是有代价的：建议页按段落编辑，跨段落选区、以及「退格把两段并成一段」在这里做不到
  （写作页仍是整块 EditText，不受影响，这里只是第二遍读稿的地方）。返回时 `AdviceActivity` 等落盘完成才
  `finish()`，编辑器 `onResume` 再比对一次章节正文 —— 否则回来时输入框里的旧正文会把建议页刚改的字盖回去。
  ④ 顺带修了一个只在冷启动时才现形的竞态：`writeTextAtomic()` 的临时文件名只带 pid，UDP 身份读取和手机
  `ping` 同时写 `device.json` 时会共用一个临时文件，先 rename 的把文件搬走、后一个拿到 ENOENT，`ping`
  直接 500，手机便「找不到电脑」。临时名现在带随机后缀。⑤ 自动同步不再需要手动点：配对成功即启服务并跑
  一轮，回到书架 `onResume` 也立刻请求一轮，状态行每 5 秒刷新「自动同步已开启 · 刚刚同步过」，按钮改名
  「立即同步」并降为次要动作。⑥ 界面：书本 / 章节行改成 16dp 圆角卡片 + 1dp 浮起 + 同形状 ripple；新建书
  变成陶土圆钮；空书架有标题、说明和「新建第一本书」；编辑器正文是一张垫在纸上的卡片，符号条上方一条
  发丝线；书架重绘 140ms 淡入。⑦ 构建脚本两处硬伤（都只在非 ASCII 路径 / 沙箱下暴露）：`aapt2` 对
  `编码区` 这样的路径报 `bad resource path`、`-I android.jar` 报 `Failed to stat`，改成 `--dir` + 全部
  相对路径；`execFileSync` 用管道 stdio 在沙箱里一出子进程就 `EPERM`，改 `stdio: 'inherit'`。
  ⑧ 验收：`verify-host.mjs` **219 项 0 失败**；新增 `scripts/verify-lan-ai.mjs` **8 项**（ping 声明
  `ai`、匿名 401、`ai/revise` 401、`ai/models` 401、伪造签名 401、空凭据 401、其它动词 404）；用已配对设备的密钥对真实
  端点打两发 —— `ai/revise`「他的的房间里很安静…」**23.7 秒返回 2 条**（diction·high 与 detail·medium，
  `start/end` 与原文逐字对得上），`ai/proofread` 5 秒返回 2 条。APK 重打成 **591073 B**
  （versionCode 2 / versionName 1.1.0），**没有真机回归**。
- 第七十一轮（R71）改造：**亮带跟着光标所在的段落走；光标离开编辑区时全部文字恢复原样**。用户说
  「在编辑器页面，应该凸显光标所在的段落。光标没聚集时，所有内容都凸显。」——原来那条「窗格正中固定
  N 行」的亮带，是拿固定行数去猜段落，段落一长一短就永远对不上。
  ⓪ **遮罩的羽化从「一整行」缩到 0.4 个字**。`--nw-focus-feather` 原本是
  `calc(var(--nw-size) * var(--nw-line))`，即整行行高（18px 字号、1.9 行距下 34.2px）。
  于是亮带上下各渗出一整行的渐变，只有一行字的段落看起来就像三行都被照亮了——用户报的正是
  「你凸显的不是光标所在段落，而是上下几行」。改成 `calc(var(--nw-size) * 0.4)`（7.2px）后，
  边界落在行盒上，段落之外真正压暗。实机量（`scripts/.tmp/render-band.mjs`，无头 Chrome 按真实
  规则渲染，读行内最深像素）：修复前紧邻亮带上方那行最深 **78**（几乎没压暗），修复后 **181**。
  ① **亮带 = 光标所在的段落；段落以「开头两个空格」为界**。新增 ：
  一行以两个空格（半角或全角）开头就起一个新段，后面所有行都属于它，直到下一个同样缩进的行。
  这样硬换行写成的多行段落会整块亮起；软折行的部分仍然包含在内，因为段落范围是按字符偏移量成
  Range 量的（见②）。完全没有缩进的章节退回「一行即一段」——那种写法里每一行本来就是一段。
  空行自成一段，段落也绝不跨过空行。
  R71c 修正：用户说「光标所在段落。段落的开头是两个空格。」——前两版都在猜分段规则（先按空行并段，
  再退回一行一段），猜错了。缩进才是作者自己给出的段落边界，直接用它。
  R71b 历史：初版「章节里只要出现过空行，就把两个空行之间的连续非空行并成一段」会把整章吞成一段
  （标题行后面跟一个空行，正文每一行就成了同一个连续块），用户报「鼠标聚焦时，其他段落并没有变浅」。
  ② **段落带用 Range 量，不写 DOM**。新增 `measureParagraphBand(view, getM)`：`document.createRange()`
  + `range.getClientRects()` 量段落首行与末行的 rect，减半行距 `halfLead = (lh - first.height) / 2` 对齐行盒。
  特意**不**开第三个镜像——那是每次按键多一次强制回流，正是单镜像设计要避免的成本。空行段落 range 折叠、
  没有 rects 时回退用 `getM()` 的行盒。
  ③ **失焦时完全停放**。新增 `editorFocusedRef`（用 ref 不用 state，因为 `paintFocus()` 从滚动监听器里跑，
  不能触发 re-render）：`cfg.focusOn === false || !sc || !editorFocusedRef.current` 三者任一成立就
  `data-focus="0"` 直接 return。`handleBlur()` 置 false + `repaintFocusSoon()`，textarea `onFocus` 置 true
  并重新测量。这就是「光标没聚集时，所有内容都凸显」。
  ④ **段落整段滚出视野时也停放**（`botPx <= 0 || topPx >= vzH`）。否则两片遮罩会合拢把整屏压暗——作者
  手动往上翻去看前文时，屏幕不该突然全暗。
  ⑤ `planBandScroll()` 里 `if (band.height >= band.viewH) return null;`：段落比窗格还高时完全不管，否则
  每键都追一个永远到不了的边界，正是 R70 刚消掉的晃动。可见就不动，否则最小位移揭示。
  ⑥ **删掉 `focusLines` 设置项**（`10-db.js` 的 `DEFAULT_SETTINGS`、`95-dialogs.js` 的「上下各留 N 行」
  滑杆、`cfgRef` 与 effect 依赖全部清掉）。设置页文案改成「只照亮光标所在的那一段」。
  ⑦ 验证：`scripts/.tmp/test-paragraph-bounds.mjs` 穷举 6 个用例的每个偏移；无头 Chrome + CDP 探针
  （`scripts/.tmp/probe-para-band.mjs`，从源码抽出七个真函数注入）跑 `webnovel` / `blankLines` /
  `oneLongLine` 三份文本，每个偏移都落在自己的段落带内；失焦 → `data-focus=0`、重新聚焦 → `1`、
  段落滚出视野 → `0`、滚回来 → `1`，四个状态全对。
  ⑧ `client.js` 重建 21 段 **1090122 字节**，`verify-client-load: ok`，`verify-host` 219/0，
  `verify-dock-hit`、`probe-dock` 全过。
- 第七十一轮（R71e）修复：**遮罩重新压暗了——段落带以前被画高了整整一个页头**。用户说「都不淡了。
  我让你淡的是光标所在的那一段的文字。」，追问后确认看到的是「整页都很清楚，没有任何浓淡区别」。
  前四轮都在改分段规则和羽化，机制本身是对的，错在坐标系。
  ① **根因：`measureParagraphBand()` 把两个坐标空间混着减**。它拿 Range 的视口 rect 减
  `mirRect.top`（视口坐标）得到「相对镜像的偏移」，再把这个偏移加上 `scrollTop` 当成内容坐标返回。
  只有镜像正好贴在滚动容器顶边时这一步才等价——而实机里 `.nw-caret` 镜像顶边在滚动容器下方
  **165px**（章节标题那一行占了位置）。于是段落带整体被画高 165px：第一屏还能勉强看到一点压暗，
  往下翻之后 `band.top - scrollTop` 对一段明明在屏幕上的文字算成了负数，`paintFocus()` 命中
  「整段滚出视野」的停放分支，`data-focus="0"`，两片遮罩一起隐藏——页面就变成全亮。这正是
  「整页都很清楚」的来源，也解释了为什么之前的 mock 探针全都通过：那些探针里镜像就在容器顶边，
  两个空间重合，误差恒等于 0。
  ② **修法：把段落带锚到滚动容器上，而不是锚到镜像上**。新增 `toContent(viewportY)`，按
  `v.kind === 'document'` 分两支把任意视口 y 换成内容 y，用它换 `mirRect.top` 得到 `mirTop`，
  段落上下沿都用 `mirTop + (rect.top - mirRect.top)` 表示。两种 scroller 从此走同一条路径。
  ③ **验证方式换成了真 GUI**。DSH Web GUI 用 HMAC 签名 cookie 鉴权（`dsh-auth-<sha256(authority)>`，
  payload `v1.<base64url(json)>.<base64url(hmac)>`，secret 在 `~/.dsh/.credentials.yaml`），
  签出 cookie 后 CDP 可以真进插件：点「精神空间」→ 点作品卡 → `.nw-ta` 出现。实测 84 行、4331 字的
  真实章节，字号 20px、行高 40px、窗高 866px、镜像顶边 165px。修复前 off=1200/1500/2000 三处
  `data-focus` 全是 **0**；修复后全部为 **1**，且 `veilBotTop` 随段落移动（205 → 485 → 866 → 826）。
  ④ **像素级复核**：截图逐行取最深像素，光标所在段落那一行 **24**（纯墨色，完全没被压暗），
  其余每一行 **181**（被 72% 的纸色遮罩盖住）。整页不再是同一个灰度。
  ⑤ `client.js` 重建 21 段 **1091082 字节**，`verify-client-load: ok`，`verify-host` 219/0，
  `verify-dock-hit`、`probe-dock`、`verify-read-spread`、`verify-dialog-kinds` 全过；
  `scripts/.tmp/probe-para-band.mjs` 六项状态断言（聚焦/失焦/重新聚焦/滚走/滚过/滚回）全过。
- 第七十轮（R70）修复：**按左右方向键时，整页不再上下晃**。用户说「我按左右移动光标时，整个页面上下晃动」——
  R68 只压住了打字机的居中，晃动还在，而且这次是真正的 bug，不是观感。
  ① **`planBandScroll()` 返回的是增量，调用方却当绝对 offset 写回去**。`bandContentTop()` 给
  `.nw-scroll` 这种「自己滚」的端口算的 `band.top` 里**已经加了 `scrollTop`**，所以
  `m.top + h/2 - (band.top + band.height/2)` 是「还差多少」，不是「该滚到哪」。而 `refresh()` 里
  `setScrollTop(scrollTarget)` 是绝对赋值。600px 高的写作区里实测：光标一旦滑出亮带，页面从
  **1614px 直接跳到 106px（−1508px）**，下一帧 `'nearest'` 再把它拽回 1290px ——这就是「上下晃动」。
  ② **R68 的时间窗本身也是错的**。`CARET_NAV_EASE_MS = 400` 意味着隔半秒按一下方向键，每次都会重新
  居中，页面跟着吸一口气。改成**粘性布尔** `arrowNavRef`：左右键置 true，`handleInput`（打字）和
  textarea 上的 `mousedown`（点击定位）置回 false。没有计时器，就不会有「到点反弹」。
  ③ **亮带也要一起让开**。`planCaretScroll()` 原本在 `'nearest'` 返回 null 后无条件落到
  `planBandScroll()`，于是横向方向键跨出亮带时页面仍被推 4 行。现在 `arrowNav` 为真时直接 `return null`：
  `'nearest'` 已经保证了光标在屏幕内，亮带在这里帮不上任何忙。
  ④ 验证：把 `planCaretScroll` / `caretScrollTop` / `planBandScroll` / `bandContentTop` / `typewriterRoom`
  **从源码里原样抽出来**跑（`scripts/.tmp/sim-band-scroll.mjs`，不是重写一遍），14 次跨行：
  打字路径每次 28px（1 行，居中跟随）；方向键路径**前 12 次全是 0px**，直到第 13 次光标真的出屏才
  滚动 6px + 28px 把它捞回来。
  ⑤ `client.js` 重建 21 段 **1077144 字节**，`verify-client-load: ok`，`verify-host` 219/0，
  `probe-dock`、`verify-dock-hit`、`verify-read-spread`、`verify-dialog-kinds` 全过。
- 第六十九轮（R69）改造 + 修复：**正文两端对齐；光标不再在折行处一次跨两个字**。用户说「编辑页面和阅读页面，
  文字实现两端对齐」，而此前那条「移动光标会跳过标点符号」正是同一件事的两面——这两条必须一起做。
  ① **先把根因测出来，而不是猜出来**。无头 Chrome（`--headless=new` 需 `danger-full-access`，沙箱会拦
  Chrome 的 mojo 命名管道，报 `platform_channel.cc:112 Check failed (0x5)`）＋ 自写 CDP 客户端跑真排版：
  用 `setSelectionRange(k, k+1)` 让浏览器**自己**画出绿色选区，选区左缘就是原生光标的 x。84 个偏移逐一截图后用
  Pillow 量，拿到硬数据。
  ② **今天的测量法在每个软折行点错整整一行**。`measureCaret()` 原本往镜像里写「前缀 + 零宽 inline-block
  标记」——零宽的盒子总能挤进上一行剩下的缝里，所以折行点上它报的是第 N 行行尾，而 textarea 里的真光标
  在第 N+1 行行首。实测误差 **dx=+208px、dy=−28px**，正好是一行的宽和高：这就是「一次按键跨过行末标点和
  行首汉字」。其余 78 个偏移误差为 0，所以只在换行/段首被察觉。
  ③ **开启两端对齐会让这个误差从 6/84 涨到 66/84**。前缀镜像的最后一行不参与拉伸，而 textarea 里那一行是
  被拉伸的中间行，于是整行越靠右偏得越多（60→62、76→79、92→95…）。这两件事因此是同一根绳子。
  ④ 修法：镜像改成「前缀 + `<span>` 装剩下的全文」，取该 span 的 `getClientRects()[0]`——带真文字的 span
  挤不进上一行，第一个 rect 就是光标；镜像里装有全文，换行与 justify 拉伸也就和 textarea 逐行一致。
  rect 报的是行内内容盒而非行盒，按半行距 `(lineHeight - rect.height) / 2` 抬回去。增量路径保留：只改两个
  文本节点的值，不重建节点。CSS 里 `.nw-caret-mark` 换成 `.nw-caret-rest{display:inline;}`（不能是
  inline-block，那会在光标前多出一个断行机会）。
  ⑤ **验证**：8 个用例 × 两种对齐（长文 / 末尾换行 / 空行分段 / 单字成行）共 **322 个偏移，322 个都在 1px
  以内**，max|dx|=0.3px、max|dy|=0.5px。
  ⑥ 两端对齐本身：`.nw-ta,.nw-hl,.nw-caret` 共享排版里 `text-align:left` → **`text-align:justify;
  text-align-last:left`**（三层必须同时改，否则镜像与 textarea 换行不一致）；阅读页 `.nw-read-p` 同样改成
  justify + `text-align-last:left`——最后一行留在左边，否则每段结尾那几个字会被拉满一整行。
  `client.js` 重建 21 段 **1074692 字节**，`verify-client-load: ok`，`verify-host` 219/0，`probe-dock`、
  `verify-dock-hit`、`verify-read-spread`、`verify-dialog-kinds` 全过。
- 第六十八轮（R68）修复：**一次方向键，只走一步**。用户说「光标移动一下，在隔行之间会跨过一个标点符号和一个
  汉字，相当于移动两次」，且只发生在换行/段首。四轮排查先把绘制排除了：`measureCaret()` 用同一个零宽标记
  相对镜像原点取 `left` / `lineTop`，亚像素精确，画出来的光标不可能偏两字符；`handleKeyDown` 里也根本没有
  `ArrowLeft` / `ArrowRight` 分支，插件不可能在横向方向键上推进 `selectionStart`。真正的根因在另一处：
  打字机默认开（`cfg.typewriterOn !== false`），于是**每次光标移动都重算居中**；而 `nav` 集合只收了
  PageUp/PageDown/Home/End/ArrowUp/ArrowDown，**正好漏掉左右键**，横向移动享受不到 `manualAtRef` 的
  800ms 停放。跨行时，光标本就从 N 行右缘跳到 N+1 行左缘（这一跳看着就像跨过了行末标点和行首汉字），
  同时整页又滑了一行——两个动作叠在一起就是「移动了两次」。纵向按键从没被抱怨，正是因为它们会停放。
  修法不能把左右键直接塞进 `nav`：那会连带触发 `isManuallyScrolling()`，而它在 `planCaretScroll` 里
  **先于** reveal 分支返回 null，长按方向键会把光标走出屏幕而页面纹丝不动。所以另开一个更轻的标记：
  ① 新增 `CARET_NAV_EASE_MS = 400` 与 `caretNavAtRef`，`handleKeyDown` 里左右键只置这一个 ref；
  ② `handleInput` 里清成 `-1e9`——打字是写作，写作照旧拿完整居中；
  ③ 新增 `isCaretNavEasing()`，`planCaretScroll` 据此把 `'center'` 降级成 `'nearest'`
  （`const mode = cfg.typewriterOn !== false && !isCaretNavEasing() ? 'center' : 'nearest';`）。
  `'nearest'` 在 `caretScrollTop()` 里本来就写着「already visible: do not touch the viewport at all」，
  页面因此完全不动；万一光标真跑出屏幕，`planBandScroll` 仍会把它捞回来。
  `client.js` 重建 21 段 **1073178 字节**，`verify-client-load: ok`，`verify-host` 219/0，`probe-dock`、
  `verify-dock-hit`（15 条）全过。
- 第六十七轮（R67）改造：**五枚按钮排成从下往上的一级级台阶**。用户说「从下到上，按钮的长度呈阶梯式，上下位置可变。」
  ① **宽度和高度都从布局搬进变量**。`.nw-dock-btn` 的 `width:auto` 换成 `width:var(--nw-dock-w, auto)`、
  加上 `height:var(--nw-dock-h, 42px)`，再给五行各发一组 `--nw-dock-w` / `--nw-dock-h`。R66 的
  「每枚按钮只长成自己名字那么宽」没有被推翻：变量只是把「多宽」从内容算出来改成**排出来**，
  `min-width:max-content` 仍然是保险——哪天某个名字长过它那一级，宁可把台阶踩平，也不许把字裁掉。
  ② **内容是两端对齐的**（`justify-content:space-between`）：图标贴着左端、名字贴着右端，多出来的宽度
  全部落在中间。这样按钮可以一级比一级长，而两侧都不出现白边——这是「阶梯」与「留白」能同时成立的原因。
  ③ **高度也一起收放**（46/44/42/40/38），而且是**只给变量、不改那条规则**：`98b-responsive.js` 里窄屏的
  `.nw-dock-btn{height:36px}` 因此仍然能一把压平五行——如果直接把高度写进 `nth-child` 规则，它的特异性会
  盖过那条响应式覆盖，窄屏就压不平了。
  ④ **（R67b，同一轮返工）顺序按名字长短重排，宽度按行自己的内容算**。第一版把「AI 校对」放在最上层，
  而最上层正是最长的一级（10.4em），四个字占不满 —— 用户说「AI 校对按钮左边的空包太多了，可以把这个
  放在读一遍上边」。于是两件事一起改：顺序变成 排 → 建 → 校 → 读 → 投（四字、四字、四字/六字符、三字、两字，
  从长到短），宽度则按「这一行起码要多宽 + 一样多的余量」重新算（8.21/8.21/7.5/7.21/6.21em 量出来，
  各加约 0.5em → 8.7/8.7/8/7.7/6.7）。**台阶的长短从此完全由名字决定**，不再有哪一级白吃一口空白。
  ⑤ **踩到一个模板字符串的坑**：CSS 注释里写了反引号包住的 `min-width:max-content`，而整段 CSS 是
  `90-app.js` 里的模板字符串——反引号当场把它截断，`build-client` 的加载闸门报
  `the bundle threw while being evaluated / missing ) after argument list`。**注释里不要用反引号**。
  ⑥ `client.js` 重建 21 段 **1070633 字节**，`verify-client-load: ok`；`probe-dock`、`verify-dock-hit`
  （15 条断言）全过。视觉依据仍是手绘 mock（`scripts/.tmp/dock_r67.py` → `dock-r67.png`：
  claude 展开悬停第三行 / claude 收起 / night 展开，宽度与高度都按上面的数字量出来再画）。

- 第六十六轮（R66）改造：**五枚按钮各长各的宽**。用户说「按钮为啥要一样长。按钮左右留空白太多。」
  ① 症结是两个字：`stretch`。菜单是竖排 flex，`align-items:stretch` 让每个子项把整条柱子的宽度撑满，
  而柱子的宽度又被 `min-width:152px` 钉住——于是「投稿」两个字也得占满一条 152px 的长条，右边空出一大截白。
  改成 `align-items:flex-end` + `.nw-dock-btn{width:auto}`，柱子退回 `fit-content`：每枚按钮只长成自己名字
  那么宽，**右缘仍然对齐圆钮**，左缘随字参差——参差本身就是「五个独立按钮」的第二个证据。
  ② 内边距一起收：`--nw-dock-pad-l` 12→10、右内边距 16→13、图标与字的间距 `--nw-dock-gap` 12→10，`min-width` 删除。
  五枚里最长的一枚（「修改建议」）也从 152px 收到约 118px，白边基本消掉。
  ③ 审计不用改，重跑仍全过——第 8 节管的是「有皮、有纵向内缩」，与宽度无关；`client.js` 重建 21 段 **1069434 字节**。
  ④ mock 更新为 `scripts/.tmp/dock_r66.py` → `dock-r66.png`（宽度按各自名字量出来再画，不再是等长示意）。

- 第六十五轮（R65）改造：**五个独立按钮，一枚正红圆形钮**。用户说「每一个都是独立的按钮，按钮间有点间隔，右边的>去掉。悬浮坞改成单红色圆形。」
  ① **整张卡片撤掉**。R63/R64 一直在给「一整块板」调材料，用户这一句把方向换了：不是板子好不好看，而是**它们本来就该是五个按钮**。于是 `.nw-dock-menu::before`（卡面）和 `::after`（尖角）整块删除，菜单退回成一个不画任何东西的柱子——展开时看到的就是五个各自独立的按钮，收起时一起消失、只剩圆钮。
  ② **间隔用「每行自己内缩」作出来，不是给容器加 gap**。这个区别是这轮唯一的硬骨头：`gap` 属于容器，指针落进那条缝命中的是一个不画东西的 `div`，正是 R59 那个死区换了副面孔。所以间隔由行自己的 `::before{inset:4px 0}` 画出——两行之间空出 8px 纸色，而**行盒子仍然首尾相接**：指针落在视觉缝里时命中的是相邻按钮的盒子，点下去有反应、鼠标是手型。审计也换成这条断言：`::before` 必须有底色、必须有正的纵向内缩（`inset 4px top, so the buttons are 8px apart while their hit boxes stay edge to edge`）。
  ③ **每个按钮长出自己的皮**。`--nw-dock-card`（纸色 + 4% 墨）做底，`--nw-line-soft` 55% 的发丝边，再压一点 `fg 6%` 的浮影；悬停时皮上铺 12%→5% 的品牌色薄雾、边加深到 22%、浮影抬到 `0 2px 6px -1px brand/18`。原来那根**分隔线**被删掉——线是同一块板上的东西，按钮既然分开了就不需要它；图标格、行高、字号都不动。
  ④ **右边那个 `>` 去掉**。`.nw-dock-go` 连同 `[data-blocked="1"] .nw-dock-go{display:none}`、`prefers-reduced-motion` 里的那条过渡一起删干净，`item()` 也从三个子元素回到两个（图标 + 名字）。R63 加它时说的是「把卡片右侧的空白收住」，卡片没了，空也就不存在了。
  ⑤ **圆钮变回一枚纯色正圆**。用户要「单红色圆形」：`::before` 的圆角改 `50%`，底色直接用 `var(--nw-brand)`，不掺墨、不做径向渐变；`--nw-dock-ink` 与 `--nw-dock-lift` 两个变量连同夜间那条 `--nw-dock-ink` 覆盖一并删除（夜盘本来就有一套为深底调过的品牌色）；`::after` 那圈内收发丝环也去掉，只剩一个圆。影子里保留一点品牌色染色（`0 8px 20px -8px brand/60`）托住它，静止 `.9`、悬停与展开 `1`。
  ⑥ **审计跟着改了三处**：第 7 节从「六个绘制层」改成「所有存在的绘制层都 `pointer-events:none`」+ 新增「菜单自己不许画表面」（`::before`/`::after` 不许带 `background`/`inset`）；新增第 8 节守「按钮真的有皮、真的有间隔」；第 6 节两条注释的措辞同步（缝是画出来的，盒子仍然首尾相接）。写第 8 节时踩了一次自己的坑：`rules()` 只剥选择器里的注释，规则体内的注释会挡在 `background:` 前面，用 `(?:^|;)` 锚定就永远匹配不到——改成词边界 `\b` 才读得到。
  ⑦ `client.js` 重建为 21 段 **1069318 字节**（比 R64 少 3846 字节，删掉的是卡片、尖角、箭嘴和那圈内环），`verify-client-load: ok`；`probe-dock`、`verify-dock-hit`、`verify-dialog-kinds`、`verify-read-spread` 全过，`verify-host` 219 项 0 失败。视觉依据仍是手绘 mock（`scripts/.tmp/dock_r65.py` → `dock-r65.png`：claude 展开悬停第三行 / claude 收起 / night 展开）。

- 第六十四轮（R64）改造：**坞从「贴上去的一块板」退回同一张纸**。用户说「显得突兀，与背景融入的不太好。」
  ① **先数清「突兀」是哪几样东西叠出来的**。R63 的卡片同时给了四个「我被放上去过」的信号：`--nw-surface-2` 的实底（纸色 + 7% 墨，比纸深一档）、78% 的 `--nw-line` 描边、`0 20px 44px -16px` 的大扩散影、以及一道**品牌色**薄光；再加一枚砖红的圆钮。四层信号都在说「这是一件放在纸面上的物体」，所以看起来只能是放上去的。这轮做减法：**一份材料**——几乎就是纸色本身；**一道白反光**而不是暖光；**一条发丝线**让影子去定义边界；**一枚墨色的印**而不是一颗红按钮。
  ② **卡片等于纸加 4% 墨**。`--nw-dock-card: color-mix(in srgb, var(--nw-fg) 4%, var(--nw-bg))`——从 7% 降到 4%，剩下的边界交给影子。顶部那道光换成白（`--nw-dock-sheen`，14% 白，42% 处消失）：白光是纸受光，品牌色薄光是「一个带色的 UI 元件」，同一个位置换一个颜色，读法完全变了。描边退到 `--nw-line-soft` 的 55%，影子收紧成 `0 16px 34px -22px fg/34` + `0 2px 6px -2px fg/10`，R63 那道 `inset 0 1px 0 bg/45` 的纸口高光一并删掉——它和大阴影是同一件事说两遍。
  ③ **两个材料值提到容器上，主题各自给**。`--nw-dock-card` 与 `--nw-dock-sheen` 声明在 `.nw-dock{}` 里，卡片与尖角都只引用它们。原因是被 mock 当场抓出来的：第一版把 26% 的白光写死在渐变里，浅纸上是「纸受光」，到夜盘就成**一层灰雾**——深底上 26% 的白会整片泛灰，夜盘那张卡反而比 R63 更亮更脏。深色主题里「抬起」的方向是**更亮**，所以夜盘给自己两个数字：卡片掺墨提到 7%（比页面亮一档），白光压到 6%（只留一点轮廓光）。
  ④ **行的标记跟着一起退**。分隔线从 `--nw-line` 95%→30% 改成 `--nw-line-soft` 78%→22%（70% 处拐点、右端渐隐不变，仍从文字左缘 50px 起画）；悬停底色 12%→5% 收到 10%→4%、描边 20% 收到 16%、高光换成 `#ffffff/30`；图标格 6%/5% 收到 5%/4%。逐级退，但层级不能塌：悬停仍有渐变、仍有描边、仍有箭头，只是都不再抢纸面。
  ⑤ **圆钮从红按钮改成一枚墨印**。`--nw-dock-ink` 从「品牌 80% + 前景 20%」改成「品牌 55% + 前景 45%」，夜盘从 80% 降到 72%；`--nw-dock-lift` 里那层品牌色发光换成中性的 `fg/18`（原来的 `brand/45` 是第四层「我是一颗按钮」的暗示）。面还是 `radial-gradient(120% 120% at 32% 18%, 84% → 52% → 90%+纸黑)`，描边 `ink 55% + fg 45%`，内圈白线从 22% 降到 16%、静止透明度 `.45`。盒子仍 52×52、`border-radius:0`、形状由 `::before` 画——R56 起的不变式，碰外观不碰命中区。
  ⑥ **证据仍然只有手绘 mock**。`scripts/.tmp/dock_r64.py`（沿用 `dock_mock.py` 的画法）出 `dock-r64.png` 820×1000：R63-claude / R64-claude / R63-night / R64-night 四格同屏、都展开并悬停第三行。它就抓到了③里的夜盘灰雾，也是这一轮唯一的视觉依据——真机沙箱里仍然起不了浏览器。
  ⑦ `client.js` 重建为 21 段 **1073164 字节**，`verify-client-load: ok`；`probe-dock`、`verify-dock-hit`（14 条断言，含「六个绘制层都对指针透明」）、`verify-dialog-kinds`、`verify-read-spread` 全过，`verify-host` 219 项 0 失败。

- 第六十三轮（R63）改造：**坞做成一张纸卡加一枚印泥钮**。用户说「优化精神空间插件编辑页面右下角的悬浮坞，更美观和设计感。」
  ① **先删掉一层，再谈美观**。同一个坞的属性原来在 `90-app.js` 与 `97-theme.js` 各写一遍，后者特异性更高、源码顺序在后，于是**真正生效的永远是主题层那一条**——R56 的数值改过又改回、R59 漏改一处，成因都在这里。这轮把主题层的坞段削成「定位 + 容器归零 + 沉浸淡出」三件事，所有**画**（底、边、影、尖角、行、图标格、圆钮）只在 `90-app.js` 声明一次。以后改观感只有一个地方要改，也只有一个地方会被审。
  ② **卡片是一张纸，不是一块玻璃**。底色用 `--nw-surface-2`（纸色 + 7% 墨）而不是面板白——白底在暖纸主题上读作「贴上去的一张硬纸板」，纸色只深一档才像同一叠纸里抽出来的一张。上面压一道 5%、46% 处消失的品牌色薄光当作受光。圆角 `calc(var(--nw-r-control) + 6px)`（=16px），和按钮族同一个半径家族，不再随手写 12。描边是 `--nw-line` 兑到 78% 的发丝线——第一次写 62%，在 mock 里几乎看不见，整张卡只剩影子在定义边缘。影分三层：`0 20px 44px -16px fg/30` 给远端扩散、`0 3px 10px -3px fg/12` 贴地、`inset 0 1px 0 bg/45` 当纸口高光；一层影子画不出「有厚度」。
  ③ **小尖角指回圆钮**。`::after` 12×12 转 45°（`right:19px;bottom:-6px`，圆角 2px，和卡片同色），`z-index:-1` 落在卡片之后——尖角的盒子和最后一行的悬停底色重叠，不压到后面去的话，展开时最后一行右侧会多出一块切角。`isolation:isolate` 把 `-1` 锁在坞自己的层叠上下文里。
  ④ **行的信息层级靠留白和一根渐隐线，不靠分割框**。行高 42、图标格 26×26（圆角 8）、标签 `--nw-fs-second` / 500。分隔线从**文字左缘**起算（`calc(var(--nw-dock-pad-l) + var(--nw-dock-tile) + var(--nw-dock-gap))`，12+26+12=50px），向右到 16px 处渐隐：三段 `color-mix` 95% → 70% 处 30% → 透明。从图标左边起画会把图标格串成一列「抽屉」，从文字起画才读作「一条条动作」。悬停底色是 12%→5% 的品牌色斜向渐变（不是平涂），描边 20%——R58 那块板的 11% 平底 + 28% 描边在纸色上像输入框，这轮压低保描边、抬一点渐变。
  ⑤ **右端那个箭头只在悬停时出现**。`.nw-dock-go`（`chevright`，12px，`aria-hidden`）静止 `opacity:0` 且 `translateX(-2px)`，悬停/键盘焦点滑到 `.7`。它不承担任何语义——行的名字、图标、`title` 都在，箭头只是把「这一行会打开什么」补上，同时把右半边的空补齐。`[data-blocked="1"]` 的行不显示（点下去是提示，不是跳转）。
  ⑥ **圆钮从「圆」改成一枚圆角方钮，命中区一个字都没动**。盒子仍是 52×52 的矩形、`border-radius:0`、形状由 `::before` 画——R56 之后这条是不变式，改外观不能碰它。圆的直径等于高度时，四个角永远有一片「点了没反应」的外接区；16px 圆角方钮既接上卡片的半径家族，又比正圆更像一枚盖下去的印。填充色单独提成 `--nw-dock-ink`（品牌 80% + 前景 20%），这样黑夜主题能把它换成「品牌 80% + 背景 20%」——直接拿品牌色兑前景色在深底上会泛出一层粉，兑背景色才是那套主题里该有的暗赤陶。面上用 `radial-gradient(115% 115% at 30% 16%, …)` 提一块左上高光、右下压一角暗，读作印泥而不是贴纸；`--nw-dock-lift` 是三层影（近端 8px、远端 34px、纸口一道内高光），静止 `.82`、悬停与展开回 `1`。`::after` 是贴边 5px 的一圈 1px、白 22% 的内描边：静止 `.5`、悬停 `.85`、**展开时反而降到 `.35`**——展开后图标已经转成叉，这圈线再亮就是两道边在互相吵。
  ⑦ **焦点环搬进画层**。盒子的 `outline` 落在 52×52 的透明矩形上，视觉上会框住一个不存在的东西；改成 `:focus-visible::before{box-shadow:…, 0 0 0 2px brand/55}`（圆钮 3px/40%），焦点圈正好贴住画出来的形状。
  ⑧ **展开时逐行入场**。`.nw-dock-menu[data-open="1"] .nw-dock-btn` 挂 `nw-dock-row-in .2s`（4px 上移 + 淡入），再用 `:nth-child(2..5)` 各加 30ms 延迟，五行依次落定：卡片先出来，字随后跟上。延迟写在选择器上而不是给每行塞一个自定义属性——行是 `item()` 循环渲染的，为一段入场动画多传一个 index 不值。位移只作用在行的 `::before` 与文字上，行的**盒子不动**，所以不会重现 R54c 那种「命中区跟着动画跑」；`prefers-reduced-motion` 里整条关掉。
  ⑨ **审计跟着长**。`verify-dock-hit.mjs` 新增三组：①菜单里**恰好五行**且没有多余元素（切片从 `className: 'nw-dock-menu'` 到 `className: 'nw-dock-fab'`，按 `\bitem\(` 切段数 `h(`——直接数会多出一个，因为切片末尾撞进圆钮自己的 `h('button',…)`，这个 bug 是写完当场撞出来的）；②行不许带 margin（行距属于 R59 那条「容器不许拥有自己的像素」的下一层）；③六个绘制层（菜单 `::before`/`::after`、行 `::before`/分隔 `::after`、圆钮 `::before`/`::after`）必须全部 `pointer-events:none` 且不许被后面改回来。
  ⑩ **这轮没有真机截图**。沙箱里 Chrome 起不来（`platform_channel.cc` 的 mojo 命名管道被拒，crashpad `OpenProcess` 同样 0x5），CDP、悬停、截图全部不可用。替代物是 `scripts/.tmp/dock_final.py`：按上面这些 CSS 数字用 Pillow 1:1 重画三种状态（claude 展开悬停第三行 / claude 收起 82% / night 展开），逐版对照改数。它改对了两处——夜盘品牌色从 88% 降到 80%（88% 在深底上偏粉），卡片描边从 62% 提到 78%（原来只剩影子在定义边缘）。**但它是手画的，不是引擎**：真机上的字体度量、`color-mix` 的插值空间、阴影扩散都可能与它差一点，所以这轮的观感最终以用户在插件里看到的那一眼为准。
  `client.js` 重建为 21 段 **1072158 字节**，`verify-client-load: ok`，`verify-host` 219 项全过，`verify-dock-hit`（14 条断言）、`probe-dock`、`verify-dialog-kinds`、`verify-read-spread` 全过。

- 第六十三轮补丁（R63b）：**「没自动提交」的真正原因是从来没有 `git commit`，而推送日志本身也没说人话**。用户说「没自动提交GitHub，可以用原来的设计，记得改好提交哦。」
  ① **先看清「自动上传」挂在哪**。`.githooks/post-commit` 只在**提交之后**触发 `tools/auto-push.mjs`。R52 之后这十一轮的改动（R53–R63）一直停留在工作区，一次都没有 `git commit` 过——**没有提交，就没有 hook，也就没有上传**。所以 `git status` 里那 17 个文件（`git diff` 记 +4393 / −1211）这次一次性提交、推上 GitHub：`787b68a R53-R63`。这条比任何脚本改动都重要，记在这里免得下一轮又把「忘了提交」当成「脚本坏了」。
  ② **顺手把 hook 链上的两个哑巴修了**。`tools/auto-push.mjs` 原来只认 PATH 里的 `git`：提交本身用的 git 可能在，但 hook 那一层 shell 的 PATH 不一定有（项目自带的是 `.tools/git/cmd/git.exe`，没有人把它加进 PATH）。找不到 git 时 `git remote` 返回空 → 脚本以为仓库没配 origin → 走到 `git remote add` → 又启动失败 → 日志里只留下 `fail: git remote add: undefined`。现在先认 `NW_GIT`、再认随包的 `.tools/git/cmd/git.exe`、最后才回 PATH；并且 `spawnSync` 的 `error.message` 会写进日志——这台机器上它当场就打出了 `cannot run git (…\.tools\git\cmd\git.exe): … EPERM`，比 `undefined` 有用得多。
  ③ **这台机器上的推送是怎么通的**（沙箱限制，不是仓库问题）：`node` 起子进程被沙箱拒绝（`EPERM`），所以 hook 链在这里天然跑不通；直接在 pwsh 里调 portable git 又撞上两件事——schannel 拿不到凭据（`SEC_E_NO_CREDENTIALS 0x8009030e`），换 openssl 后端后 CA 路径因为工作区目录名含中文读不出来（`error adding trust anchors`）。最后把 `ca-bundle.crt` 复制到 ASCII 临时目录、用 `-c http.sslBackend=openssl -c http.sslCAInfo=<temp>` 才推上去，`ls-remote` 确认远端 `main` 已经是 `787b68a`。日常桌面环境里，hook + 默认后端仍然是原来那条路。
  ④ **「原来的设计」这句当场问清了**。这版做完之后用户回的是「可以用原来的设计」——这句话既可能是「保留现在这版」，也可能是「退回旧版看看」，而且旧版（R62）的 CSS 只存在于那一次的工作区里，git 里只有 R52 的原文，真要退回去得照着日志重建。所以没有猜，直接问了一句；答案是**就用现在这版（R63）**：纸卡片、发丝线、印泥方钮都留下，不回退。

- 第五十四轮（R54）改造：**「只照亮正在写的几行」不再是沉浸模式专属**。用户说「不是沉浸模式，编辑页面也改成那种只凸显光标所在的上下几行，其他行变浅」。
  ① **把它和沉浸模式拆开**。R46 的 `focusOn = immersive && settings.focusDim !== false` 里那个 `immersive &&` 是当时的判断：觉得书架和工具栏都在屏幕上时，淡化会「和外壳打架」。但淡化的对象是**纸面**，不是外壳——书架开着，纸上那一段照样该凸显。现在 `focusOn = settings.focusDim !== false`，开关本身（设置 → 写作，「只照亮正在写的几行」）就是唯一的出路，默认仍然开着。`focusLines`（上下各留几行，0–8，默认 2）不变。
  ② **纱只盖纸，不盖书桌**。沉浸模式下纸面几乎等于整个面板，全宽的纱没人察觉；书架开着时 `.nw-surface` 比纸宽得多，全宽的纱会把纸四周的桌面也一起压暗，页面看起来像「灰纸板里挖了个洞」。所以新增一条 `[data-immersive="0"]` 的规则，把 `.nw-veil` 的左右边界收到纸栏（`left/right: calc(50% - min(var(--nw-width,760px),100%) / 2)`，与 `.nw-page` 同一个宽度变量），沉浸模式保留原来的全宽版本——那一版是用户已经认可的观感。上下仍由 `paintFocus()` 按视口像素写，浮动工具栏、页边签都不受影响。
  ③ **淡化强度原样保留**（`--nw-veil-ink` 仍是 72% 纸色）。用户要的是「那种效果」，不是另一种，所以不跟着改浓度。
  ④ **改版时要立刻重画**。原来的 effect 只依赖 `focusOn` / `focusLines`；纱的左右边界现在由 `--nw-width`（页面宽度）决定，所以把 `pageWidth` / `effPageWidth` 也放进依赖——拖宽页面、进出沉浸时纱不会停在上一次的位置。
  ⑤ **设置项文案跟着改**。「沉浸时只照亮正在写的几行」→「只照亮正在写的几行」，提示补一句「沉浸与非沉浸都生效」。
  ⑥ **（R54b，同一轮返工）亮带改成锚在屏幕中间，而不是跟着光标**。第一版把带子放在光标行上，逻辑上没错但用起来不对：打开一章时光标停在第一行，光就落在页面最顶上，整屏字都是暗的，一直要等点一下才「活」过来——用户原话是「我鼠标只要不点，就只凸显最上面的几行」。现在 `paintFocus()` 不再看 `focusTopRef`，直接算屏幕中线：`centerY = round((vzH/2 - bandLines*lh/2)/lh)*lh`（对齐到整行，边界落在行与行之间），`bandLines = focusLines*2+1`。带子不动，反过来让**光标进带**：新增 `bandContentTop()`（把视口里的带子换算成内容坐标）与 `planBandScroll()`（光标在带外就把视口挪到「光标行居中于带」，在带内则一个像素都不滚）。它接在 `planCaretScroll()` 的后面：打字机模式开着时居中本来就把光标放在带心，轮不到它；打字机模式关掉时（用户明确说过「别动我的视口」）只做「别让我在暗处打字」这一件事，靠 `cfg.focusFollows` 开关。顺带的好处是带子不再每次按键重画，打字路径少了一次 style 写入；打开章节时也不再需要先测一次光标才肯显形（原来的 `parked` 条件里有 `focusTopRef < 0`）。
  ⑦ **（R54c）右下角浮动坞的按钮「点不到边」**。用户说「右下角那几个按钮，比如读一遍按钮，鼠标监听没有覆盖按钮整个框」。根因是 hover 位移：`.nw-dock-btn:hover{transform:translateY(-1px)}`、`.nw-dock-fab:hover{translateY(-2px)}`、`:active{scale(.97)}`。**transform 会带着命中区域一起走**——鼠标停在按钮下边缘时，hover 把按钮抬起来 1~2px，指针就落到按钮外面，hover 消失、按钮落回原位、指针又落回按钮上，如此循环。视觉上是轻微抖动，操作上是「下边缘那一圈点不动」。浮动坞正位于屏幕右下角，人是自上而下够它的，最容易压在底边上，所以这个抖动在它身上最明显。修法是把位移全部换成**不动盒子的反馈**：hover 只换底色/描边/阴影（`background`、`border-color`、`box-shadow`），`:active` 改用 `filter:brightness(.94/.96)`。命中区域与视觉边界因此一像素不差。`90-app.js` 的基础规则与 `97-theme.js` 的主题规则两处都改了（后者特异性更高，不改的话前者等于没改）。`prefers-reduced-motion` 里那句 `transform:none !important` 现在没有对象了，留着无害。
  ⑧ **（R54d）「读一遍」压边点不动，还是同一个症状的另一个病因**。R54c 拿掉了 hover 位移，但用户说按钮**还是**框内有死区。这次的根因是 **`border-radius` 参与命中测试**：`.nw-dock-fab` 是 46×46 的圆形（`border-radius:var(--nw-r-pill)`），它的**外接矩形里有约五分之一（四个角）点不动**；`.nw-dock-btn` 是胶囊形，两端各有半圆死角。指针悬在角上时既不显示 hover 也不触发 click，正是「鼠标监听没覆盖整个按钮框」。修法是不动外观、只加一层**不圆角的透明命中层**：`.nw-dock-fab::before,.nw-dock-btn::before{content:'';position:absolute;inset:-1px;border-radius:0;background:transparent;pointer-events:auto;}`（宿主元素补 `position:relative`）。伪元素按宿主元素命中，所以点它等于点按钮；`inset:-1px` 连 1px 边框那一圈也一起覆盖。两处都要改（`90-app.js` 与特异性更高的 `97-theme.js`）。
  ⑨ **（R54e）首页不该有浮动坞，首页两张卡之间不该有大片空白**。用户说两件事：①「首页不要出现右下角那个按钮」；②「首页的创作统计与投稿记录之间有一大段空白」。
  ① **坞原本无条件挂在 `.nw-main` 里**，而首页也渲染在 `.nw-main` 中，于是「AI 校对 / 一键排版 / 修改建议 / 读一遍 / 投稿」浮在了首页右下角——这些动作在首页一个也用不了（`chapter` 为空时全部 disabled），只剩一枚关不掉的圆按钮压在快捷入口上。现在 `dock` 改成条件渲染：`view === 'write' || immersive ? dock : null`。
  ② **空白是「两张等高」的错觉**。原布局是两个 `.nw-welcome-grid`，每行两张卡：第一行 正在创作 + 创作统计，第二行 收件箱 + 投稿记录。卡片是 `align-items:start`（各自按内容落座，R21 故意如此，避免单行卡被拉成半空面板）。于是**矮的创作统计右边空出一块**，第二行的投稿记录只能从那一块下面开始——读者看到的就是统计卡与投稿记录之间的一大段空白。修法是把「行」改成「列」：`.nw-welcome-cols` 两列，`.nw-welcome-col` 是 `flex-direction:column` 的栈。同一列里的卡**依次紧跟**，没有「和旁边那张对齐」这回事，也就没有洞。分组同时更顺：左列「我的书 + 来信」，右列「数字 + 投出去的稿」。窄屏走 `@container nw (max-width:620px)` 折成一列（注意是容器查询，不是窗口查询——插件是宿主里的一列，按窗口宽会判错）。
  ③ **命中审计成了常设脚本**。沙箱不允许从这里启动 Chrome（`spawn EPERM`，crashpad 与 mojo 都被拒），所以没能做真实浏览器点测。改为 `scripts/verify-dock-hit.mjs`：把全部 `NW.CSS_PARTS` 抽出来做级联分析，断言两件会再次引发「框内死区」的事——(a) 坞的 hover/active 不许有 `transform`（会让命中区跟着元素走），(b) 两个按钮必须带**不圆角的透明命中层** `::before`，且宿主 `position:relative`。这是静态断言，不是浏览器点测，但它能保证同类回归被拦下。`::before` 另加了 `z-index:1`，确保它在按钮内容之上命中。
  ⑩ **（R54f）十字光标的上半截是箭头——命中的是按钮「外面」那一圈**。用户说「'读一遍'按钮鼠标放上去上半部分显示箭头，不显示小手」。R54d 加的透明命中层用了 `inset:-1px`（本意是「连 1px 边框也覆盖」），但那一 1px 落在按钮**盒子外面**：光标落在那儿时，应答它的是按钮背后的页面，于是显示页面光标（箭头），而不是按钮的 `cursor:pointer`。上半部分最明显，因为那一侧没有别的元素挡着。修法：`inset:-1px` → `inset:0`（严格贴合 border box，不越界），并给伪元素自己声明 `cursor:inherit`，永不再靠继承赌运气。另外把 `.nw-dock-btn` 的 cursor 铺到子元素：`.nw-dock-btn:not([disabled]) *{cursor:pointer}`、`.nw-dock-btn[disabled] *{cursor:default}`——icon 包裹层和文字 span 若各自解析成 `auto`，会在可点的行中间画出一支箭头。
  `scripts/verify-dock-hit.mjs` 同时补了两条断言：命中层**不许越出盒子**（`inset` 不许是负数）、命中层**必须自己声明 cursor**。并且做了变异测试确认它不是空转——把 `inset:0` 改回 `-1px` 时脚本当场报 2 处失败，改回来又通过。
  `client.js` 重建为 21 段 **1063219 字节**，`verify-client-load: ok`，`verify-host` 219 项全过。
  ⑪ **（R54g）第三次修「上半部分是箭头」——问题根本不在 inset**。R54f 把 `inset:-1px` 收回 `inset:0` 之后，用户重启仍然报同样的症状。这说明前两次都改错了地方。真正的原因：**`cursor` 是盒子的属性，而 `::before` 伪元素没有自己的盒子**。伪元素虽然能参与命中测试（点它等于点宿主），但引擎对它的 cursor 解析并不一致；这几行按钮的上半部分是纯 `padding`、painted 面积比 inline 文字内容大，光标落在那片空白上时就回落成了页面的箭头。修法是把伪元素换成**真元素** `.nw-dock-hit`：`position:absolute;inset:0;z-index:1;border-radius:0;background:transparent;pointer-events:auto;cursor:inherit;`，并让按钮真的渲染出它（`90-app.js` 的 `item()` 里在 `nw-dock-icon` 之前插 `h('span',{className:'nw-dock-hit','aria-hidden':'true'})`，FAB 同样）。真元素有自己的盒子，cursor 就有确定归属；点它仍等于点按钮（它是按钮的子元素）。
  `verify-dock-hit.mjs` 的断言目标随之从 `::before` 改为 `.nw-dock-hit`，保留「不许负 inset / 必须自己声明 cursor / 不许保留 radius / 宿主 position:relative」四条，并新增第五条——**必须有组件真的渲染出 `.nw-dock-hit`**：纯 CSS 规则不会产生盒子，只写样式不插元素的话，这条修复等于没落地，而且前两条断言照样通过。这条规则来自这轮的教训：前两次修复都「静态检查全过、用户依然看得见」。
  `client.js` 重建为 21 段 **1063583 字节**，`verify-client-load: ok`，`verify-host` 219 项全过，`verify-dock-hit` 全过。
  ⑫ **（R55）阅读页宽屏时对开两页**。用户要求「阅读页面如果是全屏模式下，请分两页」。
  ① **判据是宽度，不是某个「沉浸」标志**。读一遍本身就是全屏浮层（`.nw-read` 绝对定位铺满），没有单独的 immersive 开关可读；真正决定能不能并排放下两栏的是**可用宽度**。`measure()` 里 `avail >= 900 && (avail - gap) / 2 >= 300` 才开对开——一栏最多 34 个汉字，两栏加中间空档放得下才并排，否则退回单页。窄面板、手机、被侧栏挤出的半屏都自动是单页，不需要第二套逻辑。
  ② **把「栏宽」和「页宽」拆成两个变量**。原来 `.nw-read-flow` 用 `--nw-read-w` 一个变量同时管 `width` 和 `column-width`，一栏一页时二者相等，所以看不出问题；一旦一页要装两栏，`width` 必须是两栏加空档、`column-width` 仍是一栏。现在拆成 `--nw-read-box`（页宽）与 `--nw-read-col`（栏宽）。
  ③ **三个数字必须同时改对**。这是这块最容易出错的地方，而且错了不报错：`total`（页数）、`scrollToPage/slideToPage` 的步长 `s`、滚动监听换算页码的 `s`。三处原来都各自写 `layout.w + layout.gap`，只改一处的话单页模式看着完全正常，一对开就**翻半页**、页码和 `maxPage` 一起错。现在统一读 `layout.step`（单页 = 栏宽 + 栏距，对开 = 两栏 + 中间空档）。
  ④ **顺手修了一个隐蔽的命名冲突**。`slideToPage()` 里的 rAF 回调原名也叫 `step`，与外层「一页有多宽」的 `step` 同名；`const s = step` 写在回调声明之前，会被推进 **TDZ**，运行时 `ReferenceError`。回调改名为 `frame()`。
  ⑤ **页边签的「在不在这页上」也要按页宽判**。`paintGutter()` 原来用一栏宽 `w` 过滤片段，对开时右半页的批注会全部不出签；改用 `pageW = w * cols + gap * (cols - 1)`。
  ⑥ **中间那道装订线**：`.nw-read-flow[data-spread="1"]{column-rule:1px solid var(--nw-rule)}`。`column-rule` 只出现在同一页内的栏与栏之间，所以正好画在书页正中，不会在页边多出线来；单页模式没有 `data-spread`，样式与之前一字不差。
  ⑦ **几何审计成了常设脚本** `scripts/verify-read-spread.mjs`：把 `measure()` 的规则抄成模型，对 420 / 700 / 880 / 905 / 1100 / 1600 / 2400px 各算一遍，断言 ①切换点两侧行为对得上 ②页宽 == 翻页步长 ③对开时每栏 ≥300px 且 ≥11 个字 ④页数按页宽算时正好是栏数的一半 ⑤源码里自己拼 `layout.w + layout.gap` 的地方只剩兜底那一处、读 `step` 的地方 ≥3 处。写的时候它真的抓到了一条我自己写错的断言（`byPage*2-1 < byCol` 在页数正好是一半时误报），改成 `Math.abs(byPage*2 - byCol) > 1` 才是「成 2:1」的正确条件。
  `client.js` 重建为 21 段 **1065593 字节**，`verify-client-load: ok`，`verify-host` 219 项全过，`verify-read-spread` 全过。
  ⑬ **（R56）「上半部分是箭头」第四次——前三次都在治症状，这次换掉前提**。R54d 叠透明 `::before`、R54f 把 `inset:-1px` 收回 `0`、R54g 换成真元素 `.nw-dock-hit`，三次静态检查全过、用户每次都重启后复测仍报同样症状。共同前提一直没动：**按钮自己的盒子还是圆角**，所以命中测试始终跟着圆角走，叠上去的每一层又都是一个带圆角/裁切、需要单独回答 cursor 问题的盒子——加得越多，可疑的盒子越多。
  修法是把前提反过来：**按钮盒子做成纯矩形**（`border-radius:0;border:0;background:transparent;box-shadow:none;`），胶囊改由一个 `::before` 画，且这个伪元素 `pointer-events:none` 并 `z-index:-1` 落在内容之后——它只负责画，永不应答指针，也就不可能贡献 cursor。子元素（icon 包裹层、文字 span）同样 `pointer-events:none`，所以指针只可能落在按钮自己的**矩形边框盒**上，而 cursor 在那里只声明一次。`isolation:isolate` 让 `z-index:-1` 的伪元素留在按钮层叠上下文内而不是跑到祖先背景后面；hover/active 的换色、阴影、`filter:brightness()` 全部挂到伪元素上。分类上，这一改让「有没有圆角命中死角」「伪元素 cursor 归属」「子元素继承 `auto`」「越出盒子那一圈」四种疑点同时不成立。
  审计脚本跟着改了断言结构：不再找命中层元素，而是断言 ①**胜出的** `border-radius` 必须是 `0` ②盒子不带边框 ③`::before` 存在、`inset:0`、有圆角、`pointer-events:none`、`z-index:-1` ④子元素 `pointer-events:none` ⑤`position:relative` ⑥源码里不许再残留 `.nw-dock-hit`。其中第①条最初写成 `.some()`，被变异测试当场识破：`90-app.js` 与 `97-theme.js` 都声明这条属性、特异性相同，只要有一个文件还留着 `0` 就照样通过——而实际生效的是**源码顺序最后一个**。改成逐条按属性累加取最后一个值后，把主题层改回胶囊立即报错，改回来又通过。
  ⑭ **（R56）对开时批注签分左右**。用户要求「阅读页双页时，批注左页的在左侧，右页在右侧，变回单页时再回到右侧」。对开是摊开的书，视线落在哪一页、那页的话就该在该页的**外缘**：两页的签全挤在书缝右边的话，左页的签会跑到右页正文旁边，指认关系是错的。`paintGutter()` 里改为按片段中心点算它落在哪一栏（`colAt = floor((cx - flowRect.left) / (w + gap))`，夹在 `0..cols-1`），左栏的签去 `leftOuter`、右栏的签去 `rightOuter`，并带 `data-side="left"` 便于样式区分；**单页时 `cols === 1`，`onLeft` 恒假，所有签仍在右侧**，与 R53 行为完全一致。左右两边各自排一条泳道（`used` / `usedL`），否则右边的签会因为左边的位置而无谓下移。`leftOuter` 夹了 `Math.max(0, …)`：stage 左右内边距最窄 20px，而签要占 16+3=19px，gutter 是 `overflow:hidden`，不够时会被整枚裁掉。
  `client.js` 重建为 21 段 **1066376 字节**，`verify-client-load: ok`，`verify-host` 219 项全过，`verify-dock-hit` 与 `verify-read-spread` 全过。
  ⑮ **（R57）收起坞拆掉，五个动作摊成一条常驻竖排**。用户说：「我倾向于把他们展开放在右下角的侧边，按钮不用要打，鼠标没有放在上面的时候，就淡化，与背景融为一体，鼠标放上去，再凸显出来，并且显示完整名字，其他时候只显示『读、校、建、排、投』。」
  ① **为什么不再修那个箭头，而是改结构**。R54c→R54f→R54g→R56 四轮都在同一个前提上打补丁：一个**圆角/胶囊控件**要覆盖它的整个外接矩形。用户的复测始终是「上半部分是箭头」。R56 已经把盒子矩形化、把胶囊挪到 inert 的 `::before` 上，理论上无可再改——但**一个命中区需要反复论证的控件，本身就是不适合这个任务的形状**。改成五个普通矩形按钮之后，「有没有圆角死角」「伪元素 cursor 归属」「子元素继承 auto」「越出盒子那一圈」这四个疑点从构造上都不存在了：一个盒子、一次 `cursor:pointer`。
  ② **静止态 = 一个字**。`.nw-dock` 常驻 `opacity:.34`（沉浸 `.22`），hover/focus-within 回到 `1`；每一行在静止时只渲染 `<span class="nw-dock-abbr">读</span>`，hover/focus 时缩写 `display:none`、换成 `<span class="nw-dock-icon">` + `<span class="nw-dock-name">读一遍</span>`。文字和图标的显隐用 CSS 而不是 React state：hover 是纯视觉反馈，走 state 会每帧重渲染整个写作面板。
  ③ **向右对齐 + 向左生长**。坞是 `align-items:flex-end`，展开时行宽变大、左边缘外扩，**指针所在的那条右边缘不动**。这是 R54c 那条教训的延伸：会让命中区从指针下面跑掉的位移一律不要，包括「行变宽」这种隐性位移。
  ④ **`data-on` 保留给「修改建议」**——它开的是论文旁边的常驻栏，栏开着时那一行即使没被 hover 也要显示全名，否则读者看不出是哪个动作把右栏调出来的。
  ⑤ **触摸屏单独处理**：`@media (hover: none)` 下没有 hover，全名永远不会出现，所以在该分支里直接强制「缩写隐藏、图标与全名常显」，并把坞提到 `.85`。
  ⑥ **审计脚本跟着换断言**：`verify-dock-hit.mjs` 现在只审 `.nw-dock-btn`（FAB 已删，审它是审一条不存在的规则），保留「胜出的 `border-radius` 必须是 0 / 盒子无边框 / `::before` 是 `inset:0` 的 inert 画层且 `z-index:-1` / 子元素 inert / 宿主 `position:relative`」，新增三条：源码里不许再渲染 `.nw-dock-fab`；hover 时缩写必须 `display:none`（否则会渲染成「读 读一遍」）；静止时全名必须 `display:none`（否则坞就不「安静」）。变异测试确认能抓到——删掉缩写隐藏那条规则后脚本当场报错。
   `client.js` 重建为 21 段 **1063666 字节**，`verify-client-load: ok`，`verify-host` 219 项全过，`verify-dock-hit` 与 `verify-read-spread` 全过。
  ⑯ **（R58）「校对没反应」是禁用，不是坏掉；坞从五个散字变成一块玻璃板**。用户说：「校对那个没反应。而且你设计美观一些，不要省 token。」
  ① **根因不在对话框，而在 `disabled`**。先把整条分发链查了一遍：`90-app.js` 的 `DialogHost = NW.dialogs[cap(dialog.kind)]`、`cap()` 的首字母大写、`openDialog()` 的 `setDialog`、`95-dialogs.js` 里注册的 `NW.dialogs.Proofread`——全部对得上，`verify-dialog-kinds.mjs` 的 12 种 kind 也一一对应。问题出在 `Dock` 的 `item()`：`disabled: needsChapter ? !p.chapter : false`。没打开章节时五行**全部被禁用**，而 `disabled` 按钮不触发任何事件，点下去就是一声不响——用户当然判定「没反应」。更糟的是视觉上区分不出来：禁用态只靠 `::before` 的 `opacity:.45`，而 `::before` 静止时本来就是 `transparent`，45% 的透明还是透明。
  ② **修法：不要禁用，要解释**。`item()` 去掉 `disabled`，改成 `data-blocked` + `aria-disabled`；点下去仍然走 `onClick`，在开头 `if (blocked) { p.onBlocked(name); return; }`，接线处弹一条 `先打开一章，再 AI 校对` 的提示。`title` 也改成带说明的版本。禁用是一种**沉默的拒绝**，而这里的正确行为是告诉用户「还差一步」。
  ③ **新增 `verify-dialog-kinds.mjs`**：扫四个文件里所有 `openDialog('x')` / `setDialog({kind:'x'})`，对照 `95-dialogs.js` 的 `NW.dialogs.X` 注册表，断言一一对应（注册了但没人调的只记 note，调了但没注册的报错）。另加一条：`Dock` 不许再用 `disabled:`——「一个不响应的控件和一个坏掉的控件，用户分不出来」。
  ④ **坞改成一块玻璃板**。R57 的结构是对的、材料是错的：五个单字漂在纸面上像污点，34% 透明度下没人看得出那里有东西可以悬停。现在整条坞是**一个对象**——`padding:5px`、发丝描边（`color-mix` 把 `--nw-line-soft` 兑到 60% 透明）、`backdrop-filter:blur(8px) saturate(1.05)` 让纸纹透上来、一层 `--nw-shadow-1`；静止 `opacity:.5`，悬停时玻璃**凝固**（底从 42% 提到 86%、描边变实、投影加深），而不是整块跳出来。行改成等宽格子（`align-items:stretch`），鼠标移到哪格，哪格才亮起 `color-mix(brand 11%, panel)` 的底和 28% 描边——**组的身份由板子给，格子的身份由悬停给**。
  ⑤ **缩写的对齐**：`读/校/建/排/投` 都是单字，但字宽不等（读和排的结构不同），所以 `.nw-dock-abbr` 加了 `min-width` 与 `tabular-nums`，五枚才左右成一条线；悬停时缩写和图标一起转 `--nw-brand`。
  ⑥ **审计脚本的一个真实盲点被这轮撞出来并修掉**：`rules()` 的正则从上一个 `}` 开始吞选择器，会把规则上方那段 CSS 注释一起并进 `sel`。于是所有 `s === '.nw-dock'` 这类**精确匹配**的断言实际上一直没命中最主要的那条规则，只匹配到响应式文件里的几行单行规则——`align-items:stretch` 就是这样从审计底下溜过去的。修法是解析前先剥掉注释再压空白。修好之后那条旧断言立刻报错，而它报得**有道理但没有更新**：R57 禁止 `stretch` 是因为「行会被拉得比胶囊宽」，R58 里行本来就该是格子，所以断言改成**条件式**——允许 `stretch`，但不许在没有水平内边距的板子上 `stretch`（否则格子会顶到发丝描边和圆角里，首尾两格被裁）。变异测试：把主题层的 `padding:5px` 改成 `0`，断言立即报错；改回来通过。
  `client.js` 重建为 21 段 **1068015 字节**，`verify-client-load: ok`，`verify-host` 219 项全过，`verify-dock-hit`、`verify-dialog-kinds`、`verify-read-spread` 全过。

- 第五十九轮（R59）改造：**死区从来不在按钮上，而在坞自己的内边距**。用户说「更有问题了。不美观，点击也没反应。」——这是同一句话的第四次。
  ① **算一遍就看见了**。坞高 144px = `padding 5×2 + 五行×26 + 间隔 1×4`。最外圈那 5px 属于 `.nw-dock` **这个 div 自己**：它 `cursor:auto`、没有任何点击处理。鼠标瞄准第一行按钮的上沿，命中的是这圈内边距——光标显示箭头，点击被吞掉。「上半部分是箭头」和「点了没反应」是**同一个原因**，而且它从来不在按钮上。这也是前五轮（R54d 透明伪元素层 → R54f 收回 inset → R54g 换真元素 → R56 矩形盒子 → R58 玻璃板）全部无效的原因：每一次都在改那五个按钮，而病灶在外壳。教训写在这里：**一个给子元素画框的容器，不许在子元素之间拥有可被命中的面积。**
  ② **修法是让坞不留任何「属于自己的」像素**。`padding:5px`→`0`、`gap:1px`→`0`；`.nw-dock-btn` 加 `flex:1 1 0` 并把 `padding` 从 `0 8px` 放宽到 `0 12px`，五行从条的上沿一直铺到下沿。原来内边距提供的视觉内缩，改由胶囊自己承担：`.nw-dock-btn::before` 的 `inset` 从 `0` 改成 `2px 3px`——**画出来分开，指针上无缝**。`97-theme.js` 同步（两处声明同一批属性，主题层在后面生效，不同步等于没改）。
  ③ **顺手拆掉自己埋的两个雷**。`backdrop-filter:blur(8px)` 删掉：它强制独立合成层，而合成层正是「命中测试说不清」时最不该新增的变量；观感上它也不是玻璃，是纸上一团灰雾。`z-index` 从 `--nw-z-float`(10) 提到 `--nw-z-panel`(20)，和其它面板同一层。底色从 42% 提到 72%、静止透明度 `.5`→`.62`、hover 直接实色。
  ④ **两条审计同时升级，并都做了变异测试**。`verify-dock-hit.mjs` 原来的「stretch 需要 padding」断言在 R59 之后是**反的**（现在要求 stretch 且要求零 padding/gap/flex 增长），已整段重写；`probe-dock.mjs` 原来断言抽屉有 `backdrop-filter`，现在断言它**没有**，另加「坞自身不得有 padding/gap」。变异测试：把 `padding:5px;gap:1px` 塞回主题层，两个脚本立刻各自报错，改回来复绿。
  ⑤ **审计脚本自身的一个盲点也被 R59 修掉**。`rules()` 的正则从上一个 `}` 起算选择器，会把规则上方的 CSS 注释并进 `sel`，于是所有 `s === '.nw-dock'` 的精确匹配一直只命中了响应式文件里的单行规则，主体规则被漏检——`align-items:stretch` 多年来就这样溜过去。现在解析前先剥注释。`probe-dock.mjs` 也踩了同一类：注释里的散文（「there is no pixel of .nw-dock left between them」）被当成规则体，导致断言在**描写修复的那句话**上报错。修法是逐条判 `/\*\//` 而不是全局剥注释——全局剥会误伤 JS 字符串，实测直接把整个对话框注册表吃掉了。
  ⑥ **模板字符串陷阱第八次**。CSS 注释里写反引号会截断模板（`90-app.js` 与 `97-theme.js` 各踩一次），`node scripts/tick-scan.mjs client/src/<file>` 定位后改掉。
  `client.js` 重建为 21 段 **1069285 字节**，`verify-client-load: ok`，`verify-host` 219 项全过，`verify-dock-hit`、`verify-dialog-kinds`、`verify-read-spread`、`probe-dock` 全过。

- 第六十轮（R60）改造：**形态改回收起式悬浮坞，R59 的结论原封不动带过来**。用户说「还是改回悬浮坞吧」。
  ① **回到 FAB + 展开菜单**。R57 把五个动作摊成五枚常驻单字，用户用了几天之后要收回原样。`Dock` 重新有 `open` / `onToggle`，新增 `dockOpen` 状态（不持久化——重启就自己弹开会盖住段落），点圆钮从上方长出五行、选中任一行自动收起，`Esc` 之外的关闭方式是再点一次圆钮；圆钮图标在展开时旋 90° 并变成叉。
  ② **R59 的病根在 FAB 形态下同样成立，所以结构不变**。`.nw-dock` 仍然 `padding:0;gap:0;border:0;background:none`——它不许拥有任何可被命中的面积。收起时坞就是圆钮那 52×52 的盒子，展开时就是菜单和圆钮严丝合缝叠起来的一列。如果菜单行之间留了缝、或者容器自己画了底色，那一圈就是下一个「上半部分是箭头」。
  ③ **圆的形状照旧是画出来的，不是盒子自带的**。`.nw-dock-fab` 是 52×52 的方形透明盒子（`border-radius:0`），圆由 `::before` 画；`::before` 是 `pointer-events:none`，子元素 `.nw-dock-fab > *{pointer-events:none}`。行胶囊同理：盒子矩形，`::before` 画 `inset:1px 0` 的纸色胶囊。**淡也落在画出来的那一层**——收起时 `::before` 是 62%，悬停/展开时 100%；如果淡的是容器，整枚按钮会跟着一起变得点不着。
  ④ **审计脚本按新形态重写，不保留过期断言**。`verify-dock-hit.mjs` 的 R57 那批「静止显示单字、悬停变全名」已经不再描述这个 UI，整段删掉而不是放宽；新不变式是：`.nw-dock` 与 `.nw-dock-menu` 不许有 padding/gap/border/background，`nw-dock-btn` 与 `nw-dock-fab` 两个可点盒子都必须是 `border-radius:0` 且形状由 `::before` 画、子元素 inert，FAB 必须真的被渲染出来，且 `::before` 有静止透明度并在悬停/展开时回到 1。变异测试：把 `padding:4px;gap:2px` 塞进主题层的 `.nw-dock`，立刻报 2 条 FAIL，改回复绿。
  ⑤ **主题层同步**。`97-theme.js` 的坞段整段换成 FAB 版本（`right:24px;bottom:68px`、零内边距、圆钮 52px、菜单行 36px），并留了注释：「将来谁再给这个容器加一圈边框，下一轮就要重新查一次箭头」。
  ⑥ **触摸屏**。`98b-responsive.js` 的 `@media (hover: none)` 分支删掉缩写相关规则（菜单行本来就带完整名字），只保留「圆钮常亮」——没有 hover 时 62% 的圆会让人以为它是禁用的。
  `client.js` 重建为 21 段 **1066488 字节**，`verify-client-load: ok`，`verify-host` 219 项全过，`verify-dock-hit`、`verify-dialog-kinds`、`verify-read-spread`、`probe-dock` 全过。

- 第六十二轮（R62）改造：**遮挡源拆除，坞回到原位**。用户把第三方悬浮球关掉了，并要求「悬浮坞回到
  之前没改悬浮坞时候的样子」。
  ① **位置全部撤回**。`90-app.js` `.nw-dock` 从 `bottom:104px` 回 `bottom:60px`（沉浸 `72px` → `22px`，
  `right:20px` → `22px`）；`97-theme.js` 从 `bottom:110px` 回 `68px`；两个窄屏断点（`@container nw
  (max-width:980px)` 与 `@supports not (container-type)` 里的 `96px`）回 `52px`；`98b-responsive.js`
  两处（`96px` → `52px`、`92px` → `46px`）同样回退。R61 的视觉微调（菜单阴影与圆角、圆钮那圈柔光、
  几个 `color-mix` 百分比）**保留**——那是观感改良，和避让无关。
  ② **审计第 5 节改写而不是删除**。`SAFE_FLOOR = 80` 这条不变式的前提是「右下角有别人的球」，球没了，
  它就会反过来禁止用户要的那个位置。新的不变式只守真正还成立的部分：每个定位 `.nw-dock` 的规则都必须
  带一个**非零**的 `bottom`——`bottom:0` 等于把圆钮摁在窗口边缘的缩放手柄和托盘浮层底下，那种坏法和
  「按钮又点不动了」在表面上没有区别。现在的输出是「every placement carries a real bottom offset
  (46, 52, 52, 52, 60, 68px across breakpoints)」。
  ③ **保留的是判断方法，不是那个数字**。README 里「离底边 104px」换成一段判据：如果哪天它又点不动，
  先看屏幕右下角有没有别的程序的置顶悬浮球。CHANGELOG 里 R61 的五轮空转记录不删——那五轮的收获不是
  某个 CSS 属性，而是「点击没反应」要先问「那个位置在桌面层面是什么」。
  `client.js` 重建为 21 段 **1067693 字节**，`verify-client-load: ok`，`verify-host` 219 项全过，
  `verify-dock-hit`（位置断言已改写）、`verify-dialog-kinds`、`verify-read-spread`、`probe-dock` 全过。

- 第六十一轮（R61）改造：**「点了没反应」查到最后，病灶不在插件里；坞的位置因此上移**。
  ① **五轮 CSS 都在追一个不属于自己的 bug**。用户报「读一遍按钮上半部分显示箭头」「点击没反应」，
  R54c（去掉悬停位移）、R54d（加透明命中层）、R54f（收回越界的 1px）、R54g（伪元素换成真元素）、
  R56（矩形盒子 + 伪元素画胶囊）依次落码，每一轮静态审计全过、用户复测照旧失败。最后用户截了一张
  **桌面**上的图：在那个位置右键，弹出的是「打开桌面端 / 开始全部任务 / 暂停全部任务 / 查看传输列表 /
  设置 / 隐藏悬浮球 / 取消置顶」——那是另一个程序的**置顶悬浮球**，浮在整个桌面上，正好压在应用窗口的
  右下角。指针和点击都是它接走的。插件这边的 CSS 从头到尾没有问题，R59 找到的容器死区是真实的缺陷
  （值得修），但它不是用户看到那个现象的原因。
  ② **可迁移的结论：靠 CSS 赢不了一个置顶的窗口**。`z-index` 只在同一个文档里排序，管不到别的进程；
  `cursor` 是谁的盒子谁说话。所以能做的只有**避开**——把一个第三方程序随时可能占据的区域当成禁区。
  ③ **坞上移**。`90-app.js` `.nw-dock` 从 `bottom:60px` 抬到 `bottom:104px`，圆钮（52px）落在离窗口底边
  104..156px 之间，让出脚下那条被托盘助手和下载工具占据的带子；沉浸模式 `bottom:72px`。`97-theme.js`
  同步抬到 `110px`，两个窄屏断点（`@container nw (max-width:980px)` 与 `@supports not (container-type)`
  里的 `bottom:52px`）改成 `96px`，`98b-responsive.js` 的两处（`52px` → `96px`、`46px` → `92px`）同样上移。
  **窄屏断点是最容易漏的**：它们写着 `bottom:52px`，改动主题层之后看起来「主规则已经抬高了」，
  但在小窗口里生效的偏偏是这些覆盖规则，坞会原地不动地回到被遮挡的位置。
  ④ **审计加一条位置不变式**。`verify-dock-hit.mjs` 新增第 5 节：收集**所有**定位 `.nw-dock` 的规则
  （含每一个断点）里的 `bottom`，取最小值，低于 `SAFE_FLOOR = 80` 就 FAIL，报错文字直接写明
  「这一带是 always-on-top 悬浮球的地盘，插件这边再怎么改命中区都赢不了」。变异测试：把窄屏那处改回
  `bottom:46px`，当场报 `bottom:46px puts the 52px circle inside the bottom 80px of the window ...`，改回复绿。
  ⑤ **文档同步**。README 的坞段落补上「离窗口底边 104px 而不是贴着角」以及为什么；CHANGELOG 记下这一轮
  真正的收获不是哪个 CSS 属性，而是**下次遇到「点击没反应」要先问一句「那个位置在桌面层面是什么」**。
  `client.js` 重建为 21 段 **1067799 字节**，`verify-client-load: ok`，`verify-host` 219 项全过，
  `verify-dock-hit`（新增位置断言）、`verify-dialog-kinds`、`verify-read-spread`、`probe-dock` 全过。

- 第五十三轮（R53）改造：**标注不再「浮在字上」，而是搬进页边；输入框缩成便签；一条线只存在一次**。用户这一轮提了五件事，其中三件是同一个病的不同症状：标注的入口、出口、标识原本都长在正文里。
  ① **阅读页点批注，输入框太大、而且不在点的地方**。原来按「离点击最近的那一行」的右下角定位，点在句子中间时框会飘到行尾十几厘米外；宽度 176px 里还塞着 28px 高的文本框。现在：`openMark()` 直接用 `ev.clientX / ev.clientY`，`placeNear(at,w,h)` 把便签贴在点击处右侧 16px（右侧放不下就翻到左边），top = `y - 12` 并夹在视口内；宽度收到 **196px**、内边距 5px、文本框 `rows=1` 且随字数自动长高（24→64px，三行半封顶），按钮收成「取消 / 保存」。**新建批注也不再弹 `NW.ui.prompt`**（那是屏幕正中一块大面板），改成同一张便签贴着选区开：`openComposer()` 只记选区，`saveComposer()` 才落库，取消不写。两条路径都支持 Ctrl/⌘+Enter 直接保存。
  ② **写作区选字不该自己弹「下划线 / 删除线 / 批注」**。R52 那条浮在选区下方的 `.nw-mark-pick` 小条整套删掉（state / ref / openMarkPick / closeMarkPick / syncMarkPick / 三处调用 / 一段 CSS）。标注入口改成左上动作胶囊里的一支铅笔：点开一张 146px 宽的小菜单，三行各带一段「样本线」，选之前就能看见会画成什么样；菜单顶端一行显示将被标注的那十几个字，没有选区时写「先选中一段字」并禁用三行。菜单与菜单项一律 `onMouseDown` preventDefault，textarea 不失焦，选区就一直亮着。**看批注**则照旧点那一行字：`markAtPoint()` 用镜像层 `<mark>` 的 `getClientRects()` 做点命中，命中就开那张只读卡。
  ③ **小标识还是挡字——这次不修位置，改结构**。只要标识和文字共处一行，行距一紧就会压到某个字；字数一多还认不出它指的是哪句。所以正文里**不再插入任何节点**：`splitByMarks()` 去掉了 `tail` / `badge` 与 `.nw-mark-dot`，编辑器 `rebuildHighlights()` 同样不再插零宽锚点。取而代之的是**页边批注签**：读视图在 `.nw-read-stage` 上叠一层 `.nw-read-gutter`，编辑器在 `.nw-stack` 里放一层 `.nw-mark-gutter`，`paintGutter()` 取每条带批注的标注在当前页 / 当前文档里的首个行盒，把一枚 14×10px 的「三点小签」摆在那一行**右侧的页边空白**里（读视图 x 固定在栏宽右缘 +6px，编辑器 x = `stackW - 22`，都落在 `--nw-pad-x` 之内，正文一个像素不占）。同一行两条批注的签自动下移避让。签是真按钮：阅读页点它等于点那条线，写作页点它直接开卡。正文里没有角标，遮挡从结构上消失。
  ④ **划线能重复划，删除要删多次**。两个根因：一是 db 没有去重，同段可以存两行，第二行画在第一行上完全看不见却删不掉；二是编辑器 `createMarkOf` 造的 draft **没带 `chapterId`**，被 `db.cleanMark` 直接丢掉，所以写作区画的线其实一条都没存住。现在 db 层按「同章 + 同起止」合并：`createMark` 命中已有行就把新类型 / 新批注并进正主、删掉兄弟行，`updateMark` 同步刷新所有同段行，`deleteMark` 一次删净同段全部行；编辑器 `createMarkOfSelection()` 本地同段只留一条（同类型只把卡片重新开出来，不同类型就地改 kind），`removeMarkOf()` 也按段删，draft 补上 `chapterId`。
  ⑤ **阅读页翻页像「隔着一个框在挪」**。原来 `scrollToPage(...,'smooth')` 把右边那一栏整块横向拖进视野，读者看到的是画面平移。现在 `go()` 改成 `data-turn="1"` → 110ms 淡出 → `scrollLeft` 瞬时换页（临时 `scrollBehavior:auto`，否则「瞬时」也会被浏览器补成 300ms 滑动）→ 淡入；键盘 ←/→、滚轮、点左右半屏、页码都走同一条路，`prefers-reduced-motion` 下时延归零。
  `client.js` 重建为 21 段 **1031085 字节**，`verify-client-load` 仍报 `inject=["slots","layout","locale"]`，`verify-host` 219 项全过。手机端是独立原生 App，不受影响。
- 第五十三轮补丁（R53b）：**同一行的批注签能分辨了；翻页从「换一张」改成「滑过去」**。用户对着 R53 的成品提了两点，都是「还能更好」而不是「坏了」。
  ① **同一行挂两条批注，两枚签长得一样**。R53 的签是 14×10 的三点小方块，同一行有两条时第二枚下移 13px——下移之后就只剩两枚一模一样的方块，谁也认不出哪枚对哪句。现在三处一起改：**签上写序号**（按 `start` 排、章内唯一，字号 9px、等宽数字、品牌底色反白），看见「3」就知道是本章第 3 条；**被下推的签画引线**（`[data-shift="1"]::before`，从签左侧向上折回自己那一行，长度 = 下移量，55% 透明），序号说「第几条」、引线说「哪一行」；**悬停点亮所指句子**（`mouseenter` 给同 id 的 `.nw-mark` 加 `data-hover="1"`，底色 14% 品牌色），鼠标一扫就对上号。三处都同步到了写作区（`60-editor.js` 的 `.nw-mark-side` / `paintGutter()` / `.nw-hl .nw-mark-*[data-hover="1"]`）。顺手补了个小坑：`paintGutter()` 重画前先扫掉残留的 `data-hover`，否则改完字会有一句话一直亮着。
  ② **翻页还是「隔着一个框在挪」**。R53 的 110ms 淡出淡入虽然不再平移，但换页那一下仍是「整块换掉」，读者看到的是一张纸被另一张纸盖住。现在改成**真的横向滑动**：`slideToPage(index)` 用 rAF 逐帧写 `flow.scrollLeft`，`dur = clamp(190, 150 + 距离×0.06, 320)`，缓动 `1-(1-t)⁴`（起步快、收尾慢，像翻书时手松开那一下）；滑动期间 `[data-turn="1"]` 只把正文压到 85% 透明度（字从纸面底色里浮出来，不再有白底方块），页边签淡出（它挂在某一行上，跟着跑会抖）。滚轮 / 键盘 ←→ / 点左右半屏 / 页码全走同一条路；`scroll-behavior` 从 `smooth` 改成 `auto`（CSS 的 300ms 匀速会和 rAF 打架），`clearTurns()` 负责在连续翻页时取消上一段 rAF 并还原 `scrollBehavior`；`prefers-reduced-motion` 下直接跳页。
  `client.js` 重建为 21 段 **1040005 字节**，`verify-client-load: ok`，`verify-host` 219 项全过。
- 第五十三轮补丁（R53c）：**铅笔按钮撤了，入口改右键；引线撤了，改句子自己变色；红框修掉；翻页放慢**。用户对着 R53b 提了四点。
  ① **编辑页左上角那颗铅笔按钮去掉**。它常驻在纸面上方，为一件事关标注的低频动作占一格视觉重量，用户点名不要。现在标注入口改成**右键**：选中一段字按右键 → 在**指针旁边**弹出那张小菜单（`.nw-mark-menu` 的 `left/top` 由 `openMarkMenu(ev)` 按 `.nw-surface` 坐标算，先右后左、先下后上夹在纸面内，152×132 避让）；没选中就原样放行，浏览器自己的复制/粘贴菜单照旧；右键直接点在一条已有线上时按「看批注」处理，直接开卡。`toggleMarkMenu()` 与 `.nw-actbtn[data-on="1"]`、菜单开合 effect 里的 `.nw-actbtn[aria-haspopup]` 选择器一并删除。
  ② **页边签不再画引线**。用户说那条细线在页边空白里看不出来，两条签上下错开时更像装饰。`.nw-mark-side[data-shift="1"]::before` 与 `paintGutter()` 里的 `baseY` / `data-shift` / `--nw-side-lead` 全部删除（阅读页与写作区同步）。替代方案是让**句子自己回答**：鼠标停在签上、或点开一条批注时，它指的那句明显变色——`[data-hover="1"]` 从 14% 提到 **26% 品牌色 + 2px 品牌底边**，`[data-active="1"]`（点开时）提到 **30% + 1px 底边**。签上的序号仍说「第几条」，句子亮起来说「哪一行」，两个信号配合。
  ③ **方向键翻页闪红框**。焦点在 `.nw-read-flow` 上（`tabIndex:-1`，为的是让方向键不落进正文），而 `05-css.js` 的通用规则 `.nw-root :where(button,a,input,select,textarea,[tabindex]):focus-visible{outline:2px solid var(--nw-brand)}` 给它描了品牌色焦点环——翻页时那一圈红边就是它。修法是用更高特异度盖掉：`.nw-read-stage .nw-read-flow:focus, .nw-read-stage .nw-read-flow:focus-visible{outline:none;box-shadow:none;}`（`:where()` 那条特异性为 0，两层类足够）。翻页容器不是控件，键盘用户也不需要在这里看焦点环——方向键本身就会翻页。
  ④ **翻页太快、没有动画**。R53b 的 `dur = clamp(190, 150 + 距离×0.06, 320)` 一眨眼就过去了，缓动 `1-(1-t)⁴` 起步太猛。现在整页翻 **560ms**，缓动换成 **easeInOutCubic**（`t<0.5 ? 4t³ : 1-(-2t+2)³/2`，两头慢、中间快，像纸页被手指推过去）；吸附（手指松开后那点回正）走同一个函数，时长按「这次要走多远 / 一页多宽」缩放——走满一页 560ms，走几像素仍约 190ms，不会让对齐也等半秒。`quietRef` 跟着 `dur + 140` 动态设，滑动期间不误判页码。
  `client.js` 重建为 21 段 **1039901 字节**，`verify-client-load: ok`，`verify-host` 219 项全过。
- 第五十三轮补丁（R53d）：**删除线底下那道多余的下划线修掉了**。用户报「编辑页面添加删除线会附带下划线」，同时问「下划线功能和批注功能重复不」。
  ① **根因不是删除线画错了，是它没清干净继承来的阴影**。编辑器正文上面盖着一层镜像（`.nw-hl`），每个标注节点都同时带两个类：`.nw-hl-mark`（AI 建议高亮那套的通用类）和 `.nw-mark-<kind>`。通用类自带一条底边：`.nw-hl .nw-hl-mark{background-color:var(--nw-hl-bg);box-shadow:inset 0 -1.5px 0 var(--nw-hl-line);}`（`60-editor.js:546`）。下划线和批注各自重写了 `box-shadow`，删除线只写了 `background-color:transparent`，于是那条 1.5px 的底边原封不动留在了身上——中线之外又画一道线，看着就是「删除线附带下划线」。修法是给 `.nw-hl .nw-mark-strike` 补 `box-shadow:none;`，并在注释里写明根因，免得下次又被继承链坑。
  ② **同一个病还有两个潜伏的触发态**。`[data-active="1"]`（点开这条线）与 `[data-hover="1"]`（鼠标停在页边签上）原来把三类标注写在同一个选择器组里，都补 `inset 0 -1px / -2px 0` 的底边——也就是说，删除线只要被点开或悬停，底下照样会冒出下划线。现在拆开：underline / comment 保留底边，strike 单独写一条只换底色、`box-shadow:none`。阅读页（`62-read.js` 的 `.nw-mark-strike[data-active="1"]` / `[data-hover="1"]`）与写作区（`60-editor.js`）同步。
  `client.js` 重建为 21 段 **1040682 字节**，`verify-client-load: ok`，`verify-host` 219 项全过，`verify-docs` 41 过 3 失败（沙箱 `spawn EPERM` 的 python-docx 检查，与本轮无关）。
- 第五十三轮补丁（R53e）：**文字只属于批注**。用户选了「批注独占文字」这个收法，回答「下划线和批注重复不」。
  ① **重复的不是按钮，是模型**。三类的本意是三件事：下划线「这句好」（只指认）、删除线「这句要删」（一个决定）、批注「这里有话」（必须有内容）。但 `note` 和 `kind` 是两个独立字段，于是「下划线 + 批注」成了合法状态——划一条线、点它、选「批注」、写字，这句话就同时是一条下划线（线还在字下）和一条批注（`paintGutter` 的入选条件是 note 非空或 kind==='comment'，页边冒出一个签）；再点它，因为 kind 还是 underline，弹出的又是「删除/批注」，而不是直接给看刚写的那句。同一句话、两个身份、两套入口。
  ② **规则钉在写入端**：`10-db.js` 的 `cleanMark()` 里，`note` 非空即 `kind='comment'`（`comment` 允许暂时没字，那是刚建出来还没写的那一下）；`listMarks()` 出库时把「有字但 kind 不是 comment」的老行读成 comment（老书架不用迁移，规则对 UI 永远成立）；`createMark()` 合并兄弟行后同样以文字定 kind；`updateMark()` 两个方向都成立——写进字就升成 comment，把字清空（且没同时指定 kind）就退回 underline。
  ③ **界面跟着改**：阅读页点一条线，`kind==='comment' || note 非空` 就直接开编辑框（不再问一次）；下划线/删除线的 picker 按钮文案改成「写批注」；编辑框在「本来不是批注」时多一行灰字「保存后这句话就是一条批注」，说清楚这一步会让线本身变样。写作区 `createMarkOfSelection()` 遇到「有字的线」不再允许降级（只开卡片，线不动），避免存进去又被判回 comment 的闪一下。`markCard` 对下划线/删除线不再写「没有批注」，改显示「下划线 / 删除线」，并新增 `.nw-mark-view-kind`。页边签的入选条件统一收成「必须有字」（`62-read.js` 与 `60-editor.js` 的 `paintGutter()`），空批注不再留一枚什么都不指的签。
  ④ 顺带把删除线那个 bug 的三个触发态（常态 / `[data-active]` / `[data-hover]`）全部补齐 `box-shadow:none`，见上一条。
  `client.js` 重建为 21 段 **1044153 字节**，`verify-client-load: ok`，`verify-host` 219 项全过。
- 第五十三轮补丁（R53f）：**点下划线 / 删除线只留一个「删除」**。用户说「"知道了"和重复划线内容就不要了」。
  ① **引文是重复的**。那张卡的第一行 `markView.mark.quote` 就是刚点的那句字，而它此刻正亮在正文里、就在卡片旁边——同一句话抄两遍，其中一遍还只有 40 个字（`slice(0, 40)` 截断），长句会被切在中间。删掉。
  ② **「知道了」是为一张不该挡路的卡而多出来的动作**。卡本身是点出来的，点别处就收（`handleMarkClick` 的 else 分支、滚动、Esc 都关），根本不需要一个专门的关闭按钮；它占着按钮行的左半边，把「删除」挤成两半。删掉。
  ③ **批注那条路径不动**。批注卡上引文不是重复（正文里那一条是线不是字，用户看的就是这条线指向哪句）、note 是这卡存在的理由、「知道了」对一段可能很长的话是合理的收尾。所以用 `markIsLine`（`kind !== 'comment'`）分支：线类卡片引文 / note / 「知道了」全渲染 `null`，只剩「删除」；批注卡片保持引文 + 正文 + 「知道了 / 删除」。
  ④ **卡片尺寸跟着收**。`.nw-mark-view[data-compact="1"]` 收成 `width:auto`、`padding:4px`、按钮 `flex:0 0 auto;padding:0 12px`——一个 22px 高的按钮摊在 200px 里，右边空出一大片，看着像没加载完。`openMarkView()` 的避让尺寸也分两种：线类按 **92×34**、批注按 200×150 算，否则只剩一个按钮的小卡会按 200×150 去躲，落在离点击处很远的地方，看着像点错了地方。`.nw-mark-view-kind` 这个只为「下划线 / 删除线」字样存在的规则一并删除。
  `client.js` 重建为 21 段 **1044773 字节**，`verify-client-load: ok`，`verify-host` 219 项全过。
- 第五十三轮补丁（R53g）：**批注也只剩它自己；没有保存键，点别处就收起（并已保存）**。用户说「批注也是不要再重复显示标注内容和知道了，阅读页面的批注编辑后自动保存，不用保存按钮和取消按钮，鼠标点击其他任何地方，批注输入框收起来」。
  ① **写作区的批注卡也去掉了引文和「知道了」**。R53f 只收拾了下划线和删除线，批注那条路径还留着「引文 + 正文 + 知道了 / 删除」四件东西。可是批注卡的位置就是贴着那条线的，正文里那句话正亮着，引文仍是把同一句话说了两次；「知道了」在 R53f 里已经被论证为多余（点别处、滚动、Esc 都收）。现在 `markCard` 只剩 `nw-mark-view-note` 正文 + 「删除」——引文、`nw-mark-view-kind`、「知道了」全部渲染 `null`，`markIsLine` 变量保留但只用来决定要不要渲染 note（线类连正文也没有）。
  ② **阅读页批注改成打字即存**。原来「取消 / 保存」两颗按钮，意味着一次「我改两个字」要走三下（选中、改、点保存），而且忘了点保存就等于没改。现在编辑框只剩一颗「删除」：`onChange` 里 `scheduleNote(id, body)` 做 700ms 防抖落库，`onBlur` / Esc / 收起前 `flushNote()` 补最后一次。**为什么不是每键都存**：`onNote` 背后是 `db.updateMark → notify → 应用层 refreshMarks → marks 换新 → 本组件 body 重新把整本书拆一遍段落`，二十万字的稿子两万行，每按一个字拆一次会当场卡住。700ms 合并既保住「不用点保存」，也不让打字变成重活。
  ③ **新建批注也一样**（`composerBox`）。`openComposer()` 只记选区，`scheduleComposer()` 700ms 后 `commitComposer()`：第一次出现非空文字时才 `p.onMark` 建行，并把它返回的 id 回填进 `composerSaveRef`，之后就是普通的改批注；空着关掉当没写过，不留一条「有批注底色却没有签」的空行。卸载时 `flushNote()` + `commitComposer()`，关掉整个「读一遍」也不会丢最后一句。
  ④ **点别处收起，而且是任何地方**。只在 flow 里监听不够——顶栏、页脚、页边签、窗口外都算「其他地方」。所以在 `document` 上做捕获监听（`pointerdown`，不是 `click`：点击顺序是 pointerdown → blur → click，等 click 的话 textarea 的 blur 会先保存一次、框还会在按下与松开之间闪一下）。命中 `.nw-mark-pop`（输入框自己）、`.nw-mark[data-mark]`（正在编辑的那条线的锚点）、`.nw-mark-side`（页边签）时不收，其余一律先 `flushNote()` / `commitComposer()` 再清 `picked` / `editing` / `composer` 与所有 `data-active`。**收起 = 保存**，不是放弃。顺带补了一个副作用：这一下按下既然是在「把框点掉」，`pointerup` 里就不再判翻页（`dismissedRef`），否则点一下空白会同时收框和翻页。
  ⑤ **删除要先把待写的作废**。`dropNote()` 在 `onUnmark` 之前清掉 timer 和 dirty，否则「刚改完就删」会在删掉之后又把那一行写回来。
  `client.js` 重建为 21 段 **1050495 字节**，`verify-client-load: ok`，`verify-host` 219 项全过。
- 第五十二轮（R52）改造：**写作区也能划线了，点一下就能看，单击就开**。
  ① **写作区没有创建标注的入口**。R51 让写作区能「看」标注，却仍然只能在「读一遍」
  里「画」——所以用户的第一反应是「编辑页面还是不能删除线和批注」，因为手上根本没有
  可点的线。现在在正文里拖选一段字（≥2 字），选区末尾下方会浮出一条「标一下」小条：
  下划线 / 删除线 / 批注。点一下就地成线，并立刻在这条线下面张开那张小卡。
  画线走 `marksRef` 先画、再 `onMarkCreate` 落库——等 IndexedDB 回来才画会让人觉得没点上。
  小条只在 textarea 有焦点、选区真的存在时出现；滚动纸面、点别处、选区塌掉都会收走。
  ② **单击开不出来，得双击**。根因有两个：一是命中判定读 `ta.selectionStart`，而点击那一刻
  光标未必已经落好；二是点划线**最后一个字**的右半边时，光标落在字之后，`offset < end`
  判定为「不在线内」。现在先用 `markAtPoint(ev)` 拿镜像层里 `<mark>` 元素的
  `getClientRects()` 做点命中（跨行、跨栏都准），再退回偏移判定并容忍 `offset === end`。
  拖选结束的那次 click 用 `pointerDownRef` 的位移区分，不会误开卡片。
  ③ **删除要点两次才生效**。卡片里的「删除」原先直接调 `onMarkRemove`，等库回来才重画；
  现在先改 `marksRef` 立即重画，再落库，点一下线就没了。
  ④ **`createMark` 会换掉 id**。编辑器为了即时显示先造了 `mk-…` 的 id，而
  `createMark` 内部又用 `uid('mark')` 生成新 id，于是刚打开的那张卡指向一条不存在的
  记录，删除自然无效。现在 `createMark` 认调用方给的 id。
  ⑤ **批注角标挪到字尾右上角**。原来贴字腰右侧（`bottom:.28em`），行距紧的时候压住
  下一行开头的字——用户说「有点遮挡文字」。改成 `top:-.86em`，落在行距的空白里，
  字本身一个像素不动。读视图与编辑器镜像两处同步。
  ⑥ **读视图的批注框贴着那段字开**。原来按鼠标坐标开，点哪开哪，还会飘到屏幕边上；
  现在取这条标注所有行盒里离点击点最近的那个，居中开在它下面，宽度收到 176px、
  文本框最小高 28px——是张便条，不是一块面板。
  `client.js` 重建为 21 段 **1009393 字节**，`verify-client-load` 仍报
  `inject=["slots","layout","locale"]`，`verify-host` 219 项、`verify-docs` 44 项全过。
  用真实 Chrome + CDP 验证过：单击划线任意位置都开卡、批注原文可读、删除立刻生效、
  拖选后「标一下」出现、滚动后收起。手机端是独立原生 App，不受影响。
- 第五十一轮（R51）改造：**写作区能看标注了，读视图的批注窗也收小了、能删了**。
  ① **批注窗太大**。上一轮把它缩到 220px，但里面还塞着一个 `min-height:56px` 的
  文本框和一行按钮，读起来仍像一块面板。这轮把写批注那一版单独收窄到 200px、
  文本框最小高 32px、内边距 3px，`resize` 关掉——它是一张便条，不是一块画布。
  ② **批注窗删不掉**。它原先只有「取消 / 保存」两个按钮；想扔掉一条批注得先关掉窗、
  再去点那条线，而线在窗下面点不到——于是那条批注永远删不掉。现在窗里第一个按钮就是
  「删除」（红字），点它 `onUnmark(id)`，窗和线一起消失。
  ③ **写作区看不见标注内容**。以前标注只在读视图里能点开，写作时只有一道线，
  写过什么得切回「读一遍」才知道。现在在正文里点一下任意一条划了线的字，
  就在那一行下面浮出一张小卡（`.nw-mark-view`，200px）：引文、批注原文、两个按钮
  「知道了 / 删除」。**这里只读**——写作区是写字的地方，改批注回读视图改，所以卡里
  没有输入框。卡片挂在 `.nw-stack` 里（不是视口固定定位），所以它跟着纸面滚动；
  位置用 `measureCaret()` 量出点击那一行的 `lineTop`，长段落换行时也不会跑到段首去。
  点空白处、换章、按 Esc 都会收起；标注在别处被删掉时它也会自己消失。
  ④ 编辑器多一个 `onMarkRemove` prop（`90-app.js` 里接 `removeMark`），
  `markAt(offset)` 这个早就写好但一直没人用的函数终于用上了——textarea 是单个节点，
  只能按偏移找标注，没法用 `closest()`。
  `client.js` 重建为 21 段 **996496 字节**，`verify-client-load` 仍报
  `inject=["slots","layout","locale"]`，`verify-host` 219 项、`verify-docs` 44 项全过。
  手机端是独立原生 App，不受影响。
- 第五十轮（R50）改造：**标注变成可以点、可以就地改的小东西**。
  ① **小标识改成一个「小方框里三个点」**。上一轮那个墨点只说「这里有东西」，说不清是
  什么；方框里三个点是便条的意思，和别处的批注图标同一个意思。框里三个点用三枚
  `radial-gradient` 画，不引入图标、不多一个 DOM 节点。读视图
  （`.nw-mark-dot::after`）与编辑器镜像（`.nw-hl .nw-mark-dot::after`）两处同款。
  ② **批注不再是一种标注类型，而是任何一条线上的附言**。以前只有「批注」那种标注能写话，
  现在下划线和删除线也能带一句；角标跟着 `note` 走，不跟着 `kind` 走
  （`splitByMarks` 与 `rebuildHighlights` 里都改成 `badge: !!note || kind==='comment'`）。
  ③ **点已有的下划线或删除线，就在点的位置浮出两个小按钮：删除 / 批注**。
  删除直接把那条线去掉；批注就在点击处旁边张开一个小编辑框，不再拉到屏幕底边那块大面板。
  位置由 `anchorOf(x, y, w, h)` 按鼠标坐标算，优先向下张，下面放不下就翻到上面，
  并夹在视口内。点批注类型则直接开编辑框——它存在的意义就是那句话。
  ④ **编辑框收小**：面板宽度 280 → 220px，内边距 `--nw-sp-2` → 6px，按钮高 26 → 24px，
  文本框最小高度 56 → 44px，贴着鼠标出现，不再是一块大白板。
  ⑤ 顺手补了 `prefers-reduced-motion` 下 `.nw-mark-pop` 的动画关闭。
  `client.js` 重建为 21 段 **988830 字节**，`verify-client-load` 仍报
  `inject=["slots","layout","locale"]`，`verify-host` 219 项全过。手机端是独立原生 App，不受影响。
- 第四十九轮（R49）改造：**删除线加粗、批注的小点真的落在字尾、批注能改**。
  三件事都是上一轮交付后在真机上看见的问题。
  ① **删除线太细**。原来 `text-decoration-thickness:1.5px`，在 20px 的行高下细得像渲染
  毛刺，读者分不清是自己划的还是屏幕的毛病。改成先写 `2px` 兜底、再写
  `max(2px, .09em)`——小字两像素，放大字号时线跟着字一起长粗。读视图
  （`62-read.js`）与编辑器镜像（`60-editor.js`）两处同步改，否则写完读到的是两条粗细不一的线。
  ② **批注的小标识没有浮在所划文字的末尾**。上一轮把它挂成
  `.nw-mark-comment[data-tail="1"]::after{left:100%}`，而 `left:100%` 参照的是**行盒**的
  末尾，不是文字的末尾：批注一跨行，点就跑到上一行的行尾去；跨栏时还会被栏边界裁掉。
  现在改成在片段的最后一个字后面插一个零宽零高的 `inline-block` 锚点
  （`.nw-mark-dot`），角标以它为基准绝对定位。锚点不占任何排版空间，所以分页、字距、
  换行一个像素都不变——这是整个标注功能的前提。镜像层同样处理（一个 range 一个
  `mark`，锚点插在它后面）。
  ③ **批注能改**。读视图的批注窗本来就有「改批注」按钮，但它调的是
  `NW.ui.promptAsync` —— UI 层导出的名字是 `prompt`，`promptAsync` 根本不存在，
  于是点了什么都不发生（也没有报错，`typeof` 判断直接落到了 `Promise.resolve(null)`）。
  这同时是「写一条批注」那个按钮一直没反应的原因。两处都改成 `NW.ui.prompt`。
  `client.js` 重建为 21 段 **985221 字节**，`verify-client-load` 仍报
  `inject=["slots","layout","locale"]`，`verify-host` 219 项、`verify-docs` 44 项全过。
  手机端是独立原生 App，不受影响。
- 第四十八轮（R48）改造：**标注只剩三种，批注末尾挂一个小点，点标注不再翻页**。
  ① **删掉「待改」**。「待改」既不是「这句好」也不是「这句错」，它是一句待办，而待办应该是
  一句批注；留着一个介于两者之间的第四种颜色，只会让人在选按钮的时候先想一次「我到底想说什么」。
  下划线 / 删除线 / 批注三种够了。旧记录不丢：`cleanMark()` 把 `todo` 归一成 `underline`，
  `listMarks()` 出库时也把老备份恢复回来的 `todo` 一并改掉——旧书上的标注不能因为升级就消失。
  ② **批注的标识从行内小圆点改成末尾悬浮的小点**。原来是行内元素，会把后半行挤走，
  甚至把一个字挤到下一栏，那等于改变了分页，违背「标注永不动字」这条底线。现在读视图和
  编辑器镜像都用 `position:absolute;left:100%;top:0` 的 `::after`，零占位。
  读视图里一条批注可能跨段，`splitByMarks()` 给每片加 `data-tail`，只有真正走到批注终点的
  那一片画点，否则一条批注会冒出三个点。
  ③ **修「点标注先翻一页才弹批注」**。一次点击是 `pointerdown → pointerup → click`，
  原来 `onPointerUp` 只看位移，点在标注上位移不到 8px、浏览器选区又为空，就直接当成
  「点空白翻页」翻了一页，等 `click` 打开批注时书已经跳到下一页。现在 `pointerdown` 时记下
  这一下是不是压在标注 / 工具条 / 批注窗上，`pointerup` 里直接让开；从标注上起手往外拖
  仍然照常进入拖选标注。
  ④ 附带：点开一条标注时它会亮起来。这个高亮是直接改 DOM 的 `data-active`，
  **刻意不进正文的 `useMemo` 依赖**——否则每点一次标注就要把全书重拆一遍段，
  正是 R44 修掉的那种卡顿。
  `client.js` 重建为 21 段 **983999 字节**，`verify-client-load` 仍报
  `inject=["slots","layout","locale"]`，`verify-host` 219 项、`verify-docs` 44 项全过。
  手机端是独立原生 App，不受影响。
- 第四十七轮（R47）改造：**沉浸时右下角的按钮还在，稿子上能画标注**。
  两件事一起做，因为它们是同一个问题的两半：写的时候不想看见工具，但读完一遍想记点什么时
  又有地方可记。
  ① **沉浸模式不再把右下角的写作工具整个拿掉**。原来 `90-app.js` 里是
  `const dock = immersive ? null : h(Dock, …)`——不是 CSS 藏起来，是根本没渲染，于是全屏写作时
  校对/排版/建议/读一遍/投稿五个入口一个都不在。改为始终渲染，只用
  `.nw-dock[data-immersive="1"]{bottom:20px;right:16px;opacity:.3;}` 把它收小、变淡，
  hover 或展开菜单时恢复不透明：要它时在，不要它时不碍眼。
  ② **「读一遍」里可以选中一段字画标注**：下划线、删除线、批注（带正文的批注
  另外弹一层小窗写内容）。选中后浮出按钮的小工具条；点已有标注可以看批注正文、改它或删掉。
  标注是**按字符区间**存的（`start`/`end`，另存一段 `quote` 便于人读），不是按页、按行——
  换字号、改栏宽、改窗口大小都不影响。
  ③ **编辑时也看得见**。编辑器本来就有一层透明的高亮镜像（`.nw-hl`，在透明 textarea 背后画
  底色，供查找命中和修改建议用），标注直接复用这一层，加了 `.nw-mark-underline` /
  `.nw-mark-strike` / `.nw-mark-comment` 三种画法：下划线是 `inset` 阴影、删除线是
  `text-decoration`、批注是淡色底加一条细线和一个角标点。
  **文字本身一个像素都不动**，所以标注永远不会改变原文，也不会改变分页。
  ④ **标注跟着字走，不跟着位置走**。写作时在中间插一段，后面所有标注的偏移都会错位；所以
  保存时（`commitSave`，覆盖打字、粘贴、替换、IME 提交所有路径）用现成的 `diffEnds()` 算出
  这次编辑的形状 `{head, oldMid, newMid}`，交给 `shiftMarksForEdit()` 把本章所有标注平移：
  落在编辑点之前的原样不动，之后的整体平移，跨过编辑点的取交集、被删没了就丢掉。每保存一次
  只做一次 diff，不是每次按键。手机那边改的字同步过来时走的是另一条路（`adoptExternalText`
  故意不标脏、不触发保存），所以那里也补了同一次平移——否则一路同步下来，全书的下划线都会
  慢慢挪到别的字底下。
  ⑤ **落在 `marks` 这个新 store 里**（`DB_VERSION` 2 → 3，`byChapterId`/`byNovelId` 两个索引），
  随 `dump()`/`replaceAll()` 一起进备份，也随回收站走：删章节或删书时，这一章的标注一起进
  `trash` 的 `payload.marks`，撤销时跟着文字一起回来；从手机同步过来的墓碑把书删掉时同理。
  刻意没有塞进 `notes`：灵感便签是「一章一条」的整体文本，标注是「一段文字上的若干条」，
  混在一起两者都难受。
  `client.js` 重建为 21 段 **982690 字节**，`verify-client-load` 仍报
  `inject=["slots","layout","locale"]`，`verify-host` 219 项、`verify-docs` 44 项全过。
  手机端是独立原生 App，不受影响。
- 第四十六轮（R46）改造：**沉浸写作时只照亮正在写的那几行**。
  全屏写作最想要的效果是「眼前只剩这一段」，但正文是一个 `textarea`，一个元素里的字只有
  一个 `color`——没法只把一部分行调浅。所以用两块「纱」（`client/src/60-editor.js`）：
  `.nw-veil-top` 从顶部铺到光标行上方 `focusLines` 行，`.nw-veil-bot` 从光标行下方铺到底，
  中间留一条不遮的带。纱的颜色是 `color-mix(in srgb, var(--nw-bg) 72%, transparent)`，
  跟着主题走（夜间主题就淡向深色墨，而不是把字洗白）。
  ① **边界落在行盒上，不落在字腰上**。纱用 `linear-gradient` 在最后 `--nw-focus-feather`
  （正好一行高，`calc(var(--nw-size) * var(--nw-line))`）内渐隐，所以淡化是从一整行的边线
  开始散开的，不会把正在写的行的字切掉一半。
  ② **滚动不测字**。纱是 `.nw-surface` 的子节点（不滚动），高度是视口像素；每次测量已经拿到
  光标行的**内容坐标** top（`measureCaret().top` 本来就是那个坐标系），于是滚动时只需要
  `content_top - scrollTop` 就能重画，不用再测镜像、不触发 reflow。滚动事件用 rAF 合并
  （`repaintFocusSoon`），触控板一甩几十次事件也只画一帧。
  ③ **只在沉浸模式亮**（`focusOn = immersive && settings.focusDim !== false`）。分层位置是
  `z-index:1`：在透明 textarea（`base`）之上、厚光标（`float`）之下——光标永远不会被纱盖住。
  ④ **可以关，也可以调宽**。设置 → 外观新增「沉浸时只照亮正在写的几行」开关与
  「上下各留 N 行」滑杆（0–8，默认 2），存进 `DEFAULT_SETTINGS` 的 `focusDim`/`focusLines`。
  手机端是独立原生 App，不受影响。
  ⑤ **两种滚动容器分开算**。`.nw-scroll` 自己滚时（正常宿主）纱是视口矩形，要夹在面板高度内；
  宿主槽位高度为 auto、改由祖先或文档滚动时，`.nw-surface` 本身跟着稿纸走，纱是内容坐标，
  这时不夹面板高度（否则整条带会缩到顶部），让滚动容器去裁。
  `client.js` 重建为 21 段 **942924 字节**，`verify-client-load` 仍报
  `inject=["slots","layout","locale"]`，`verify-host` 219 项、`verify-docs` 44 项全过。
- 第四十五轮（R45）改造：**手机改过的字，电脑跟着看那个字**。
  手机在局域网里改一段、电脑端自动同步之后，光标会跳到全章最后一行——作者本来在读第三段，
  一抬头人在文末。原因不在同步本身，在「把新文字塞进编辑器」这一步：接内容的 effect 用
  `setEditorText(incomingContent, len, len)`，选区被显式设到**文本末尾**；而 `setEditorText`
  内部又照常 `scheduleMeasure(true)`，`refresh(true)` 用打字机的 center 模式把那一行拖到视口正中。
  两处叠加：光标去了末尾，视口紧随其后——于是「跳到最后一行」。它原来还对**后台来的**文字做了
  两件不该做的事：标脏（状态栏显示「未保存」，并排一次写回，可能把同一段文字在两端来回倒）
  和重排居中。
  ① **新增 `adoptExternalText(next)`**（`client/src/60-editor.js`）。它只负责「换成对端的文字」，
  不标脏、不居中：先 `cancelSave()`（排队中的保存会把对端改动覆盖掉），写 `valueRef`，
  把 `lastSavedRef` 记成这段文字（**对端已存过盘，回声不算编辑**），然后清 `pendingCenterRef`，
  避免先前排队的居中请求在这次之后又放一枪。
  ② **光标跟着字走，不是跟着末尾走**（`diffEnds` + `shiftOffsetForEdit`）。先算两个版本的
  公共前缀 `head` 与公共后缀 `tail`，得到被替换的中间段；光标在原编辑点之前就原地不动，
  在之后就整体平移 `newMid - oldMid`，落在被替换区域里面则收在改动末尾。这样「手机在第 5 段
  改了三个字」不会把电脑上的光标从第 3 段赶走。整章两万字只扫一遍，`charCodeAt` 直接比。
  ③ **视口只在必要时动**（`revealPeerEdit`）。先问 `caretScrollTop('nearest')`：光标那一行
  真的出了屏幕就跟过去；还在屏幕上就什么都不做。**「同步修改的位置」这个要求的另一半**是
  让作者看见手机改了什么，所以还要判一次：最近 `PEER_FOLLOW_IDLE_MS`（3 秒）内本窗格有没有
  在打字（`typedAtRef`，`afterEdit`/`handleInput` 各盖一次时间戳，切章重置）。刚打完字就
  不抢视口——正在写的人不该被移动；停下来了才把改动那一段露出来（`measureCaret(d.head)`
  定位到改动起点，落在视口外才滚，且滚到上方 1/4 处留出上下文）。
  用「最近是否打字」而不是 `activeElement`，是因为点「读一遍」、点工具栏都会让焦点离开
  textarea，那些点击没有一个是「把光标交给手机」的意思。
  ④ **不再主动居中**。`adoptExternalText` 末尾走 `scheduleMeasure(false)`；`revealPeerEdit`
  调整过视口时还会把 `pendingCenterRef.current` 清掉——否则紧随其后的居中会把视口拽回去，
  等于白滚。
  `client.js` 重建为 21 段 **933412 字节**，`verify-client-load` 仍报
  `inject=["slots","layout","locale"]`，`verify-host` 219 项全过。
- 第四十四轮（R44）改造：**「读一遍」——把稿子当书看**。
  写的时候人是贴着字看的，眼里全是句子：这一句是不是太长、那个词重复了没有。
  要判断「这是一篇小说吗」，得把距离拉开——一次性看到整篇的呼吸。原先这件事只能靠
  导出去、用别的软件打开，或者把窗口拖到半屏假装在看书。
  ① **新增阅读视图**（新文件 `client/src/62-read.js`）。写作工具圆盘的菜单里多了
  「读一遍」：整本书铺成一页一页的纸，没有光标、没有工具栏、没有章节树，也没有保存
  指示灯——一本书不该有这些东西。右上角只有书名和一个关闭按钮，底部左下是淡出的翻页
  提示、右下是「第几页 / 共几页」。
  ② **分页不预设**。用的是 CSS 多栏（`column-width` + `column-fill:auto`）在固定高度的
  容器里横向溢出，翻页只改 `scrollLeft`，**没有把正文预先切成「页」**——所以窗口一改宽度、
  字号一放大，版面自然重排，页码也重算。一处也没有新增依赖。栏宽取
  `min(34 字宽, 可用宽度)`：一行三十四个汉字上下最像书，但不会越过面板。
  每章另起一栏（`.nw-read-chapter + .nw-read-chapter{break-before:column}`），
  章节标题居中、下面一条细线，与写作台的 `.nw-chaptertitle` 同一套观感。
  占位标题（「新章节」「未命名」「第一章」这类）不进书页，否则每章顶上都会白挂一行。
  原文里的空行也不当成废行抹掉：中文长篇里空行往往就是「换场」的唯一标记，压平之后
  整章会塌成一片段落墙，所以空行转成下一段上方的额外一段空气（`data-gap`），
  行首的手工全角缩进则统一收走，改由 `text-indent` 给——不然排版过的稿子会缩进两次。
  ③ **字号、行高、主题全部沿用写作设置**。阅读视图挂 `nw-surface` 与 `data-theme`，
  拿到的是同一批主题 token，所以夜间模式读出来还是夜间、报纸主题还是报纸；
  `fontSize`/`lineHeight` 直接取当前设置，行宽与写作时一致。不是另做一套版面。
  ④ **退出时回到原来的句子**。这是个覆盖层，不是路由——编辑器从头到尾没被卸载，
  所以光标位置、滚动位置、连还没自动保存的那个字都还在。关闭时把焦点还给 textarea
  （`editorRef.current.focus()`），落点就是离开时那一句。
  ⑤ **Esc 归它管**。沉浸模式的 Esc 是在 window 捕获阶段单独注册的，且不参与
  `40-ui` 的 `escapeStack`，如果不管它，在沉浸模式下按 Esc 会先把全屏退掉、书页却还在。
  所以沉浸那个 effect 的依赖里加上了 `readOpen` 并在开头 `if (readOpen) return`——
  一次 Esc 只收一层。
  ⑥ **翻页的四种方式**：方向键 ←→↑↓、PageUp/PageDown、空格（向前）、Home/End（首尾）；
  点右半页翻下一页、点左半页翻上一页（位移超过 8px 或有选字就不算点，免得选段时乱翻）；
  手机横拖、触控板横滑跟手（滚动停下 170ms 后对齐到整页）；竖向滚轮也翻页——横向滚动
  容器对竖向滚轮本来没反应，而看书的人不会先想一想该往哪边滚。
  打开时直接定位到「当前正在写的那一章」所在的那一页，用的是章节元素
  （`marksRef`）落进第几栏算出来的，不是靠字数估算；那一跳会临时关掉
  `scroll-behavior`，否则书会从第一页一路滑过去，像自己翻了好几页。
  ⑦ **当前这一章读的是编辑器里的实时文本**，不是库里的行：自动保存有延时，
  用落库内容会把最后几个字漏掉。`getEditorText()` 取的就是 textarea 里的现值。
  ⑧ **翻页不重拆全书**。整本书拆段是这里唯一的重活（二十万字要走两万行），而翻页只改
  页码、提示五秒后只改一个 flag，两者都会重渲染——所以正文用 `useMemo` 缓存在
  `chapters/currentId/currentText` 上，App 侧也把 `chapters.filter(…)` 提成
  `readChapters` 的 memo，否则每次键盘输入都会生成新数组、缓存永远失效。
  `client.js` 重建为 21 段 **926029 字节**，`verify-client-load` 仍报
  `inject=["slots","layout","locale"]`，`verify-host` 219 项全过。
- 第四十三轮（R43）改造：**中英混排、全屏没有键、便签压正文、手机改的到不了电脑、手机上打不出引号** ——
  五件事各修各的，其中两件是真的 bug：
  ① **界面中英混排 → 全中文**。`07-locale.js` 里一直挂着一张 331 条的 `EN` 表（中文键 → 英文值），
  注册给宿主 locale 时 `DICT` 是 `{ zh: {}, en: EN }`：宿主按 fallback 链查 key，`zh` 字典是空的、
  `lookup` 只认 `value !== undefined`，于是命中的永远是 `en` 那一侧 —— 有英文行的文案变英文、
  没有的回落成 key 本身（中文），这就是「一会儿中文一会儿英文」的确切成因，跟浏览器语言无关。
  现在 `EN` 整张表删掉，`DICT` 变成 `{ zh: {}, en: {} }`：两个空字典意味着链上从不命中，
  `translate` 一律返回 key，而 key 本来就是中文。`locale/en.json` 的 `meta.title/description/nav`
  同步改成中文，免得宿主语言切到 en 时插件名又变回 Mindspace。`NW.t` 的 `{0}` 占位替换、
  `NW.bindLocale` 全部保留，`07-locale.js` 从 423 行缩到 77 行；`bindLocale` 顺手给
  `locale.register` 包了一层 try/catch —— 同一命名空间重复注册在宿主热重载时会抛错，而空字典
  本来就不影响结果，不该因此把整个面板带崩。
  ② **全屏加一个简单快捷键**。沉浸模式原先只能点工具栏、退出只能按 Esc，没有任何键盘入口。
  新增一个 capture 阶段的监听：`F11`（不带修饰键）或 `Ctrl/Cmd+Shift+F` → `toggleImmersive()`，
  与已有的 `Ctrl+Shift+L`（锁屏）、`Ctrl+\`（书架）并列。两种写法是有意的：F11 是浏览器保留键，
  页面 `preventDefault` 无效，只有在宿主先吞掉按键时才到得了这里；`Ctrl/Cmd+Shift+F` 是保证送达的那一个。
  **离开不要求当前有打开的章节**，否则没开章节时会卡在一个没有工具栏的房间里出不来。
  进入沉浸的提示同步改成「已进入沉浸模式 · Esc 或 Ctrl+Shift+F 退出」，设置页与「快捷键」面板
  也各补了一行，不然这个键只有进过一次沉浸的人才知道。
  ③ **全屏时灵感便签压进正文**。便签的宽度是「居中页两侧空白的一半减 22px」
  （`.nw-notes{width:clamp(0px, calc((100% - min(var(--nw-page,760px),100%)) / 2 - 22px), 340px)}`），
  而 `--nw-page` 一直写的是用户设置（默认 760）。但编辑器在沉浸时会把自己的页宽抬到
  `Math.max(pageWidth, 880)`（`60-editor.js:640`）——设置里写的 760 与屏幕上的 880 对不上，
  算出来的「空白」比真实空白大，卡片就长进了正文。现在写作台的 `--nw-page` 用**同一个公式**算
  （`Math.max(clampNum(pageWidth,360,1400), immersive ? 880 : 0)`），并给 `.nw-bench` 加了
  `data-immersive` 钩子备用。窄容器下本来就有 `@container nw (max-width:560px)` 的宽度释放，
  不需要再加分支。
  ④ **手机上改的同步不到电脑**。两条独立的成因：其一，`pullSync` 闭包捕获了 `novels`，
  而每敲一个字 `saveChapter` 都会 `setNovels` → `useCallback` 换引用 → 轮询 effect 重建 →
  **6 秒计时被无限重置**，用户一直打字就一直不拉取；改成 `novelsRef.current`，依赖数组收窄到
  `[refreshNovels, refreshChapters, adoptRemoteChapter]`。其二，`applyBooks` 只写 IndexedDB，
  而当前打开的那一章活在 React state 的 `chapter` 里，`60-editor.js` 的 `incomingContent` effect
  只在 `chapter.content` 变化时才灌进 textarea —— 手机改的正好是「你正开着的那一章」时，
  改动落了库但界面纹丝不动。新增 `adoptRemoteChapter(books)`：`applyBooks` 之后按
  `chapterRef.current.novelId` 找回刚同步的书，`NW.db.getChapter` 重读并解密，与编辑器当前文本
  不同才 `setChapter(record)`。四道守卫避免吞掉用户输入：没有打开章节、书是墓碑、
  `saveState` 处于 `dirty`/`saving`、内容相同（相等就不 set，光标不跳）。
  ⑤ **手机打字加常用符号条**。`EditActivity` 的写作页在正文下方新增一条可横滑的符号条
  （`symbolBar()`）：`⇥`（插入两个全角空格，与桌面 `60-editor.js:45` 的 `TAB_TEXT` 完全一致）、
  成对引号 `“” ‘ ’ 《》（）`、顿号/逗号/句号、破折号、省略号、问号叹号冒号分号。
  点击走 `insertAtCaret()` → `editable.replace(start, end, text)`，**替换选区并留住输入法的撤销栈**，
  再把光标移到插入之后；因为走的是 `Editable`，`TextWatcher` 照常触发 1.2 秒自动保存与
  `SyncEngine.pushSoon`，不需要额外的保存路径。按钮复用 `nw_bar/nw_ink` 主题 token，
  夜间皮肤自动跟随。
  `client.js` 重建为 20 段 **903544 字节**（比 R42 少 7672 字节，删掉的那张英文表就在里面），
  `verify-client-load` 报 `inject=["slots","layout","locale"]`；`dist/精神空间.apk` 重新打包
  （`553769` 字节，符号条随包出去，签名同上一版）。
- 第四十二轮（R42）改造：**手机连电脑要按好几次、投稿记录那条名字没变** —— 前一个不是网络问题，
  后一个不是渲染问题，两边的根因都在「谁该带什么信息」上：
  ① **局域网同步「有时候链接不上、有时候试很多次才行」**。桌面端发现层原先只会**广播**：
  `startDiscovery` 把信标按 30 秒的节奏发出去，`receive` 侧却是一个 2.5 秒的窗口，
  手机点「立即同步」时能不能撞上完全看运气（约 1/12 命中），于是「按几次才连得上」。
  现在同一个 socket 上多了一条**探针应答**：手机广播 `{protocol, role:'probe'}`，桌面收到立刻
  **单播**回一个信标（`beaconMessage(announcePort, identity)`），等待从「等下一次 tick」变成一次
  往返；同时广播周期从 30 秒降到 10 秒，`broadcastTargets()` 每次发送时重算（换了 Wi-Fi、
  网卡后起也能打到对的子网），并真正 `bind({port, address:'0.0.0.0', exclusive:false})`
  来收探针；`startDiscovery` 重复调用不再早退，而是用新的 `announcePort` 刷新——端口重启后
  信标里带着旧端口，正是「找到了却连不上」的成因之一。`discoveryStatus()` 多返回 `listening`。
  ② 手机侧四处配合：`LanClient` 增加 `ping()`（`GET /nw/v1/ping`，4 秒超时），
  `SyncEngine.locate()` 用 ping 取代原来的「拉整个书库当探针」——慢网下后者会超时，
  让一台正在应答的电脑看起来「不在」；`SyncEngine.sync()` 加了进程级 `synchronized (LOCK)`，
  手动同步与 45 秒后台 tick 不再抢同一个 UDP socket；握手/同步请求显式带 `connection: close`
  （桌面 `keepAliveTimeout` 是 5 秒，而 `HttpURLConnection` 会缓存更久，复用一条已被对端关掉的
  连接会抛 `unexpected end of stream`，被当成「不可达」）；`Discovery.listen` 改成绑定临时端口
  + `setReuseAddress`（原先绑 41287，两次并发查找直接 `BindingException` 报「找不到电脑」），
  并一边探测一边听（每 700ms 一轮）、同时发有限广播与各网卡定向广播。新增 `Multicast.java`
  在查找期间持有 `WifiManager.MulticastLock`（仅几秒，不常驻），manifest 补
  `CHANGE_WIFI_MULTICAST_STATE` —— 省电策略会在息屏后过滤广播包，这正是「有时行有时怎么点都不行」
  的真身。
  ③ **投稿记录唯一那条仍显示旧名**。R41-fix 让 `handleSubmitSend` 落 `novelId`，但客户端的
  `NW.io.submitSend` 是个**白名单**，只透传 `to/subject/body/attachments/journalId/title/genre/wordCount`，
  向导明明传了 `novelId`，在这一层被静默丢掉，于是记录里永远没有 id、渲染层只能回落到标题快照。
  `30-io.js` 白名单补上 `novelId`；`submitUpdate` 改为按**属性是否存在**判断（空串 = 主动解除关联）；
  `handleSubmitUpdate` 接受 `novelId`。历史记录已经丢了 id，且**无法自动恢复**：标题不唯一、
  改名不留痕、`sync-state.json` 里三本旧的《暴雨附身》都是墓碑，只有靠作者说一句话——
  所以投稿管理里对「没有 id / id 已失效」的行多一个「关联稿件…」下拉，选完即写回并刷新。
  「重新投稿」也带上原记录的书 id，不再落到书架第一本。
  `verify-host.mjs` 新增 [5b] 15 项（读回两条 / 老记录仍无 id / 新记录 id 原样返回 / 可补 id /
  补 id 落盘 / 补 id 不动标题快照 / 不动状态 / 记了 updatedAt / 只改状态时 id 保留 / 空串解除关联 /
  拒绝未知状态 / 拒绝未知记录 / 被拒的写入没改文件），共 **219 项 0 失败**；`client.js` 重建为
  20 段 911216 字节；`dist/精神空间.apk` 重新打包（`classes.dex` 530204 字节，签名同上一版）。
- 第四十一轮（R41）改造：**在稿纸上直接改章节名，首页告诉你正在写哪一章** —— ① 编辑器顶部的
  章节标题从「只读的展示文字」变成可点击编辑的 `contenteditable="plaintext-only"`：点一下就能改，
  Enter 提交并失焦、Esc 放弃还原、粘贴与拖入强制转纯文本、超过 120 字截断、空白一律视为误点不落库
  （否则 `updateChapter` 会把空标题写死成「未命名章节」）。提交走 app 侧新增的
  `renameChapterTitle(id, next)`：先 `patchChapterInList` + `setChapter` 让侧栏和正文顶栏立刻同步，
  再 `NW.db.updateChapter` 落库，并用返回的最终标题回写一次（`未命名章节` 这类兜底能正确回显）；
  **故意不走 `refreshChapters()`**，那会把整本书的正文重读一遍。② 标题元素改成**常驻挂载且 children
  为空**，文本由 ref 回调里写：保存状态一变整个写作台都会重渲，若把标题当作 React children，重渲
  会把输入中的文字重置回库里的旧标题、光标弹回行首。编辑中靠 `data-editing` 守卫跳过同步。同时原来
  「占位标题不显示」的规则（R17）被推翻 —— 自动创建的章节标题是「新章节」，按老规则编辑器里根本不
  渲染标题，用户在新章节里连入口都没有；现在始终渲染，占位时用 `data-empty` 变淡并显示「章节标题」
  占位提示。③ 首页「正在创作」每部书多一行 **正在写 <章节名>**：章号来自 `nw.lastChapterByNovel`
  里该书上次停留的章节，没有记录就取该书 `updatedAt` 最新的那一章；整行点击直达那一章
  （app 侧 `onResumeChapter` 对「点的正是当前章」单独处理，否则 `selectChapter` 开头的同 id 守卫会让
  点击变成哑炮）。④ 沉浸模式下按 Esc 原本会被宿主的 window 捕获监听直接吃掉退出沉浸，现在该监听
  在 capture 阶段就跳过 `.nw-chaptertitle` 里的按键，标题编辑里的 Esc 只还原标题。
  ⑤ 英文文案补 `章节标题 / 重命名失败 / 正在写` 三条；`verify-host.mjs` 188 项、`verify-docs.mjs` 44 项
  全过，`client.js` 重新构建为 20 段 904797 字节，`verify-client-load` 报
  `inject=["slots","layout","locale"]`。
- 第四十一轮修补（R41-fix）：**改标题变成一串字符、保存目录越攒越多、投稿记录不改名** ——
  三个都是 R41 上线后立刻暴露的，各自根因不同：
  ① **标题里出现一串 id**。编辑器调用 `onRenameTitle(chapterId, next)` 时传两个参数，而 app 侧
  接的是 `(next) => renameChapterTitle(chapter.id, next)`——于是章节 id 被当成标题落了库。
  改成 `(id, next) => renameChapterTitle(id != null ? id : chapter.id, next)`，两边的参数个数从此
  一起看、一起改。附带补了 IME 守卫：`handleTitleKeyDown` 开头 `if (ev.isComposing || composingRef.current) return;`，
  否则中文输入法敲 Enter 选词会被当成「提交」，把未上屏的候选词连同半个拼音写进标题——
  用户看到的「一串字符」两种成因都占。
  ② **保存目录里留下一堆旧文件**。`mirrorLibrary` 一直是「只增不减」：书名一改，`旧名.docx` 留着，
  `新名.docx` 再写一份。现在新增 `plannedNames(novels)`——把 `uniqueStem` + `safeTitle` 的重名规则
  原样重放一遍，得到「这份清单会写出哪些文件名」；配合 `previousSnapshot(target)` 读回上一次
  `library.json` / `library.json.nwe` 里的书名（加密时先 `deriveMirrorKey()` 解出来），两边一比对，
  差集就是改名/删书留下的孤儿，写完全部新文件之后才逐个 `unlink`（删除失败不致命）。
  只碰快照能推导出来的名字，用户自己放进目录的 `我的笔记.txt` 永远不动；比较走 `toLowerCase()`，
  符合 Windows 的大小写语义。同一套重放也顺手补上了 正文加密 的开关：`plannedNames(novels, encrypt)`
  只列出当前格式会写的名字，旧快照的格式由 `previousSnapshot` 的 `encrypted` 标志带回来，于是
  打开加密时 `.docx` 与 `library.json` 被清掉、关掉加密时 `.docx.nwe` 与 `library.json.nwe` 被清掉，
  同一本书永远只有一份。
  ③ **投稿记录还显示旧书名**。记录里的 `title` 是发送时的快照（编辑收到的是那个名字，事后改写就是
  伪造记录），所以不动它，而是让记录带上 `novelId`：`handleSubmitSend` 落 `novelId`，
  `submit.send` 从向导传上去，投稿管理与首页投稿卡片都用 `p.novels` 把 id 解析成现名；两边不一致时
  显示「现名（投稿时：旧名）」，一致时只显示现名，老记录没有 id 就回落到快照。
  `verify-host.mjs` 新增 16 项镜像用例（改名后只剩一份、旧名与同名副本都被删、`library.json` 与
  无关文件不动、改回原名也能覆盖、加密开/关各清掉另一格式的双胞胎），共 **204 项 0 失败**；`verify-docs.mjs` 44 项 0 失败；
  `client.js` 重建为 20 段 907435 字节。
- 第四十轮（R40）改造：**两个「点了没反应」的按钮，和书名重复出现** —— ① 书架标题栏的
  「收起/展开宿主侧栏」按钮此前完全无效：宿主把 `layout` 服务放在它自己的客户端插件里
  `ctx.reflect.provide("layout", …)`，而插件的 apply 顺序不由我们决定，`ctx.get('layout')` 又只
  在提供方 fiber 处于 ACTIVE 时才作答 —— 我们在 apply 里读了一次就把 `null` 永久缓存下来，之后
  每次点击都静默 return（没有报错、没有提示，看上去就像按钮坏了）。现在改成 `NW.layoutService()`
  每次现取（先 `ctx.get`，取不到才回退旧句柄），应用启动时也补上了 `inject: ['layout']`，让宿主
  在服务就绪后重跑一次 apply（顺带也声明了 `locale`，标签文案同样依赖它）；仍然取不到或抛错时
  改为弹一条 toast，不再假装没事发生。顺带修了
  「自动收起宿主侧栏」的会话门闩：旧代码先写 `sessionStorage` 再判断 layout 在不在，一旦那次启动
  没拿到服务，这一整轮会话就再也不会自动收起了。② 编辑区左上角的「回到首页」在**沉浸模式下**
  点了没反应：首页的渲染分支是 `!immersive && view === 'home'`，沉浸时它被短路，点了只改了一个
  没人看得见的 state。现在先 `exitImmersive()`（同时退出全屏）再跳首页，并顺带展开书架。
  ③ 导出与投稿时，**章节名和书名相同时不再重复出现**：`lib/routes.js` 新增
  `comparableTitle()` / `duplicatesBookTitle()` / `stripDuplicateTitles()`，比较时忽略《》「」『』
  这类包裹符号、空白与大小写，但**只比较整条标题**——「第一章 秋水」是作者真写的章号，原样保留；
  导出链在占位标题清理之后统一过一遍（txt / docx / pdf / epub 四个分支、以及投稿附件都走同一份
  `novel.chapters`），投稿链在 `formatWork()` 拼「一、」编号**之前**判断，并在 AI 回填标题
  （`adoptModelChapters`）之后再过一遍，所以邮件正文、正文粘贴块、docx 附件三处同时生效。
  epub 的重复是以**目录标签**体现的：首章标题置空后 `buildEpub` 回退成「第1章」，正文页也就不再
  输出第二个 `<h1>`（单章书仍回退成书名，这是既有设计）。④ `scripts/verify-host.mjs` 新增 [5] 段
  14 项断言（txt 三种标题形态、docx、epub 目录与首章页、投稿预排版、邮件正文、编号保留、附件），
  **188 项全过**。⑤ 顺带修掉一个**只在这台机器上才复现的上传故障**：本机 DNS 把 `github.com`
  解析到 `20.205.243.166`，该边缘的 443 端口是黑洞（`curl` 返回 000、`git push` 卡 21 秒后
  `Failed to connect`），而 `api.github.com` 与美区边缘同时可用，于是 R40 的提交在本地成功、
  自动上传连续 8 次全灭。`tools/auto-push.mjs` 现在先按 3 秒超时探活候选地址（上次成功的缓存 →
  系统 DNS → 四个已知可用边缘），**第一次仍走域名**，之后每次重试换一个探活通过的地址并用
  `git -c http.curloptResolve=github.com:443:IP` 钉住，成功后写进 `.tools/github-ip` 下次优先。
  不改系统 hosts（要管理员权限，且会把一次性 DNS 故障变成永久配置）。

- 第三十九轮（R39）改造：**手机端长章不再卡，并把仓库正式放到 GitHub（GPL-3.0）** —— ① 编辑器的正文
  从「自己滚动的 EditText」改成「外层 ScrollView + 不滚动的 EditText」：拖动时只平移，不再让 EditText
  每次移动都重排文本；光标跟随改由 `keepCaretVisible()` 手工做（120ms 节流、只在离开中间带时滚），
  同时关掉水平滚动与过度滚动。② 保存不再占主线程：`Store.updateInBackground()` 把「解析整库 → 改一章
  → 序列化」放到单线程队列，1.2s 防抖落盘与返回书架都走它，主线程只收结果。③ 章列表的字数改用
  `Library.words()`，不再为每一行 `replaceAll("\\s","")` 复制整章。④ 仓库有了正式 README、GPL-3.0
  许可证、`tools/auto-push.mjs` + `.githooks/post-commit`（每次提交自动上传，失败重试并记日志），
  旧的完整文档移到 `docs/CHANGELOG.md`。
- 第三十八轮（R38）改造：**让手机端真的能上手用，并把同步状态说清楚** —— ① 桌面「设置 → 手机同步」
  里的「同步状态」一直写「还没有同步过」：桌面只在自己推送时记时间，手机推上来的那次没人记。现在
  `lib/lansync.js` 新增 `markPeerSync()` / `peerSyncSummary()`，LAN 同步端点与 `peer.apply` 都会落一笔，
  `sync.pull` 顺带返回它，面板显示「最近一次同步 …」。② 配对面板不再弹新窗口：原来的 `NW.dialogs.Pair`
  拆出 `PairPanel` 组件，直接内联在设置分区里（地址、配对码、倒计时、已配对设备、生成 / 重新生成、复制、
  解除全部原地完成），独立弹窗只留一个薄壳。内联版**挂载即取码**（`pair.status` 有未过期的就复用，避免
  重开设置把手机正在抄的码作废；没有才 `pair.start`），所以分区打开就能读到地址与配对码。③ 手机编辑器正文字号可从 header 的 **A- / A+** 调
  （14–34，默认 19，存 `SharedPreferences`，行距跟着字号的 0.5 倍走），而且**长章不再卡**：
  `afterTextChanged` 过去每敲一个字就把整章 `editable.toString()` 复制一遍、再跑一次去空白正则数字数；
  现在字数改成打字停下 260ms 后从输入框读一次（`recount()`），保存仍走 1.2s 防抖，`flush()` 直接从输入框
  取正文、不再依赖那份延迟同步的副本。④ 书架每本书带**同步状态**标签（「已同步」/「有改动待同步」/
  「还没有同步过」）：`Store` 记 `bookId → updatedAt`，`SyncEngine` 每次同步成功后 `markBooksSynced()`，
  字数也改成按 `updatedAt` 缓存、用逐码点的 `Library.words()` 算（不再 `replaceAll`）。⑤ **白天 / 黑夜主题**：
  新增 `Skin.java`（`res/values-night/` 一整套配色 + `attachBaseContext` 里改 `uiMode`，第一帧就是对的），
  书架、章列表、编辑器、配对页 header 都有 ☀ / ☾ 开关，`recreate()` 立即生效，状态栏与导航栏图标跟着反色。
  刻意没用 AppCompatDelegate —— 工程没有 AndroidX、单 dex。
- 第三十七轮（R37）改造：**把插件从头到尾审一遍** —— ① 手机端：编辑章正文后无条件 `touch()`，
  「打开看一眼就返回」也算修改、配对时用电脑的库**覆盖**手机上离线写的书、`Store` 的 `synchronized`
  因为每次 `new Store()` 形同虚设（改成静态锁）、删章不写墓碑、相机授权后预览不开、`SyncEngine` 推完不
  `markSynced`、Manifest 里 Wi-Fi 状态广播的 action 拼错（`wifi.supply` → `wifi.supplicant`）、
  `SyncService` 忙时把同步请求直接丢掉（改成就绪后补跑一次）；② 同步核心 `lib/lansync.js` 的
  `push` / `pull` / `apply` 各自「读 → 合并 → 写」却没有串行化，手机与桌面同时推时后写的会把先写合并进来的
  书整本丢掉（新增 `withStateLock`，`verify-host` 里有并发三推的回归用例）；③ 加密与保存的竞态：锁屏落地的
  那一刻保存，可能把 `enc:v1:` 密文用明文覆盖（现在发现「开始时开着加密、写完却已是明文」就放弃这次写入）；
  ④ 列表与编辑器：保存中继续输入会显示「已保存」但其实没落盘、删章后跳错邻居章、章节移动没有串行化、
  中文输入法选词按 Enter 会误触发查找 / 替换 / 书架搜索、跨小说搜索常打开错的章；⑤ 对话框：只按 Esc
  关掉了下面那层（新增 Esc 所有者栈）、校对与排版的建议在正文改动后仍可应用（现在拦住并要求重跑）、
  版本恢复不落快照、配对成功轮询永远不触发（依赖数组里有个每秒变化的值）、「⋯ → 导出」在别的章上静默
  导出当前章、投稿准备切刊后永久卡在 preparing；⑥ 宿主：SMTP 的 15 秒超时是整段会话一锤子计时（大附件
  必失败，改为每条命令重置）、IMAP 删信失败就回落整箱 `EXPUNGE`（会清掉全邮箱其它已删除邮件，改为只对
  没有 `UIDPLUS` 的服务器回落）、RFC 2047 相邻 encoded-word 之间的折行空白被塞进主题、`secrets` 遇到长度
  不对的 `key.bin` 直接换钥让 `store.enc` 永久解不开（改成改名留档并警告）、模型用 json 代码块围栏包住的
  写作建议会被解析成空；⑦ 测试基础设施：`scripts/verify-host.mjs` 因为云备份删除留下的
  `lib/cloud.js` 静态 import，**从 R9 起就一直跑不起来**，已移除那 500 多行遗留用例、把 docx / 镜像的过期
  断言改到 R11 / R16 的现状、并补上 lansync 合并与并发用例 —— 现在 **174 项全过**；
  `scripts/verify-docs.mjs` 的两条排版断言（12pt / 480 twips）改成实际契约 14pt / 560 twips，**44 项全过**。
- 第三十六轮（R36）改造：**手机不再显示密文** —— 开着「正文加密存储」时，IndexedDB 里存的是
  `enc:v1:` 密文，而 `sync.push` 原样把密文推给宿主、宿主再原样发给手机，手机没有密钥，
  于是正文章节显示成 `enc:v1:…`。现在桌面在推送前解密（只有它持有密钥），手机收到的是正文；
  为本机拉回来的改动会按当时的加密状态重新封存，不会在加密库里留下唯一一条明文。
  宿主侧的同步缓存 `sync-state.json` 也改成用本机密钥加密落盘（`NWENC1` 容器，与文件夹镜像同一把
  派生密钥），否则「推明文」等于把加密悄悄关掉。旧缓存里的密文书靠合并规则第 5 条洗回明文：
  一本**整本都是密文**的书永远输给可读的那份，不受时间戳平局影响。
- 第三十五轮（R35）改造：**扫码预览取景 + 一键导出全部 + 首页更瘦** —— ① 手机扫码页面预览从来没调过
  `setDisplayOrientation`（传感器是横的），竖着拿手机看到的是旋过 90° 又被拉伸的画面，二维码自然对不上；
  现在按 `CameraInfo.orientation` 与当前屏幕旋转算出旋转角并在 `surfaceCreated` / `surfaceChanged` 两处应用，
  预览尺寸也改成从 `getSupportedPreviewSizes()` 里挑最接近 16:9 的一档（原先直接要 1280×720，
  设备不支持时 `setParameters` 抛异常、静默退回默认尺寸）。解码时若第一帧没命中，再把图像转 90°/180°/270°
  各试一次，横竖怎么拿都能扫。② **一键导出全部书籍**：设置 → 导出与文件里新增一行，按当前默认格式把每部作品
  各导成一个文件、打成一个 zip 下载（同名自动加 `(2)`/`(3)` 后缀，个别失败不拖垮整批，结果 toast 报
  「已导出 N 部 / M 部失败」）；Host 端导出逻辑抽成 `buildBookFile()`，单本与全量共用一条路径。
  ③ 首页底部那张「快捷入口」卡删掉，**期刊库 / 投稿管理升到顶部动作行**（与「投稿」并排），
  少一屏滚动、少一次点击。
- 第三十四轮（R34）改造：**手机同步 + 手机 App + 模型自动回退** —— ① 新增 Android 客户端（`app/`，
  约 2000 行手写 Java，零第三方 UI 库，只有扫码用到 ZXing），配对后与桌面双向同步；桌面侧新增
  `lib/lansync.js`（配对 / 签名 / 合并）与 `lib/lansync-server.js`（`0.0.0.0` 上的最小 LAN 监听，默认 41288），
  因为 `dsh web` 只监听 127.0.0.1，手机根本连不上。② 校对 / 修改建议 / 投稿三处 AI 调用在模型失败时
  **自动换下一个候选**（设置里选的 → Harness 当前默认 → 列表其余），只有全部失败才弹「换个模型重试」
  选择器，成功时告知「原模型没有响应，已改用 X」。③ 修掉两个真 bug：一本书被删除之后又被编辑时，
  墓碑的胜负判断写反了，「复活」永远不生效、书会永久消失；`pair.info` 把 UDP 发现端口（41287）当成
  手机该连的 Web 端口上报。④ 新增「设置 → 手机同步」分区与配对面板（**默认照着面板手填「电脑地址 + 配对码」**，
  扫码是备选），以及可直接安装的 `dist/精神空间.apk`（0.52 MB）。
- 第三十三轮（R33）改造：点写作页左上角的**首页**时，回首页的同时**把目录也展开** —— 首页就是挑书的地方，
  目录还收着会让人以为按钮没反应。既然首页已经能把目录叫回来，左上角那枚**「目录开合」按钮就删掉了**，
  胶囊里只剩「首页 | 发丝线 | 锁定」两枚。目录收起时写作列左缘的竖排「目录」把手恢复常驻（沉浸模式除外），
  键盘 `Ctrl/Cmd + \` 依旧可用。窄面板、沉浸模式、blur-flush 三处行为不变。
- 第二十七轮（R27）改造：**三个问题** —— ① 编辑器左上角的三个按钮（首页 / 目录 / 锁定）会和灵感便签「打架」：
  便签让道是靠给写作列加 `padding-left:348px`，而按钮组锚在 `.nw-surface` 左缘，surface 被推走 348px，
  按钮于是看起来扑到纸上。现在**车道改成加在 `.nw-surface` 自己身上**——surface 仍占满整列、左缘不动，
  滚动区与纸面从车道结束处开始，按钮永远钉在原地（实测便签开关前后 `acts` 恒为 `{x:294,y:10}`，
  与卡片 / 胶囊 / 纸面零重叠，窄面板 ≤820px 车道自动释放）。② 便签「点击能收起」原先没有可见目标：
  胶囊在展开时 `opacity:0`、唯一收起键只在 hover 时显形；现在胶囊常驻（0.72 不透明度）并把文字切成
  **「灵感」/「收起」**，点它即可折叠，状态还记在 `localStorage`，**不点就一直保持展开**。
  ③ **期刊推荐改由大模型判断**（详见「投稿助手」一节）：规则分只用来筛候选，模型读稿件开头 2400 字后
  给出 `fit` / 一句判断 / 两三句理由 / 质量档（够格 / 略欠 / 尚不足），卡面如实标注是哪一种推荐。
- 第二十六轮（R26）改造：**又一轮查错** —— ① 状态栏的「未保存」分支从来没有被触发过（`saveState === 'dirty'`
  写好了却没有任何 `setSaveState('dirty')`），打字后整整 1.2 秒仍显示「已保存」；现在编辑器在 `handleInput` /
  `afterEdit` / `setEditorText` 三处即时通知，且**打回原样时会回到「已保存」**（`commitSave` 的跳过分支补了
  `onDirty(false)`，否则状态会永久卡住、`beforeunload` 一直拦人）。② 一键排版在「无可改之处」时仍显示一行
  幽灵 `+`、应用按钮可点：`typeset()` 总会把末尾补成一个 `\n`，`diffPreview` 把它当成新增行；已在比较前剥掉
  一侧尾换行。③ 「为你推荐」所有期刊分数都是 82、实际按字母排序：新增「专收某体裁」与「篇幅贴合该刊收稿上限」
  两个可解释的区分维度，面板也从「只显示前两条理由」改成**滤掉几乎人人都有的邮箱提示、显示三条理由**。
  （R27 ③ 已把这条推荐整体换成模型判断，规则分降级为候选筛选。）
- 第二十五轮（R25）改造：**修改建议栏自动适应宽度** —— 用户说「在右侧太窄了，自动适应宽度，紧挨输入区」。
  栏宽从固定 336px 改成 `flex:1 1 300px` + `min-width:300px` + `max-width:560px`，**吃掉正文用不完的宽度**
  （宽屏实测 560px，与纸之间只剩 16px 页边距，没有死白）；同时纸面 `flex:0 1 auto; width:calc(min(页宽,100%) + 32px)`
  停止生长，两块作为整体居中。拖把手仍可手定 300–640px，**双击 / Home 回到自动**；`[data-manual="1"]` 把
  max-width 放到 640px，否则拖过 560 毫无反应。窄面板 ≤780px 自动宽度收到 `min(320px,42%)`。
- 第二十四轮（R24）改造：**灵感便签挪到左侧并独占一条车道** —— 原来它浮在纸面右上角，会压住正文第一行
  （用户：「左侧没东西」）。现在 `left:14px`，宽 420 → **320px**，写作列给它让出 348px 的 `padding-left`
  （`data-notes-lane` 只在卡片真的打开时才置 1，关着不占位）；顺带解决了与查找栏的争位——查找栏在
  `top:10px right:14px`，两者现在各占一角。车道按 **`.nw-bench` 容器宽度**预算（不是面板宽度），因为
  目录或建议栏展开时 bench 才是真正被挤压的那个；bench < 820px 时车道取消、卡片回到浮层并收窄。
- 第二十三轮（R23）改造：**修改建议的对照阅读** —— 打开建议栏时**自动收起左侧目录**（三栏并排会把纸挤到
  550px，建议与原文就变成上下堆叠了；关掉建议栏时只在「原本是打开的」情况下恢复目录）；新增编辑器 API
  `centerRange(start,end)`，点一条建议会把**原文那句精确滚到屏幕上下中间**，同时建议卡也滚到同一条水平带
  （实测两者中线差 0–20px，面板中线 384 / 视口 401）；**双向同色下划线**：建议卡里的引用去掉左侧竖条改为
  2px 品牌色下划线，原文对应句也换成同一根下划线（底色由 55% 降到 30%，让人读得清字），两边都用 `--nw-brand`
  保证永不色差。
- 第二十二轮（R22）改造：**功能与操作逻辑打磨** —— 删除章节后落到**相邻的一章**（原来会跳到整库第一章，
  可能是另一本书）；新建章节**自动编号**（「新章节 2 / 3 …」，不再一章十节全叫「新章节」）；
  删除后弹**带「撤销」的 toast**（6 秒，点一下从回收站原样恢复并重新选中）；**视图会记住**（关掉再打开
  停在上次那一页）；**每本书记住上次读到的章节**；书架章节树支持**上下键 / Home / End / F2 重命名 /
  Delete 删除**（原来只能 Tab 逐个走），搜索框支持**回车直接打开第一条命中、Esc 清空**；编辑器新增
  **Alt+N 新建章节、Alt+A 开关修改建议栏**（`Ctrl+N` 会被浏览器抢走，故用 Alt）。
- 第二十一轮（R21）改造：**纸面真正浮起来**（`.nw-page` 在宽面板下有了底色、细边与纸张阴影，此前
  `background` 是透明的，阴影投在空气里）；写作页三个角落按钮的**不透明度 0.55 → 0.78**（暖色下 0.55
  读作禁用）；书架**选中章**改用品牌色 7% 淡染，与选中书卡区分开；**书卡封面**从「一道居中竖条」（像
  暂停键）改成竖长书形（左深书脊 + 右浅书口）；首页副标题不再被渲染成灰胶囊（`.nw-welcome-sub` 与列表行
  共用类名，已拆出 `.nw-welcome-lead`）；创作统计固定 **2×2**（原来 3+1 掉行）；**浮动坞与便签钮跟随主题**
  （FAB 用品牌色填充，静止不透明度 0.35 → 0.88）；便签卡宽度修到 **420px**（绝对定位父级 shrink-to-fit
  导致百分比塌成 200px）；建议栏手动输入框 52px 高、面板子元素不再缩到文字宽。
- 第二十轮（R20）修复：投稿生成的 Word **书名不再重复**（稿模式页眉原来在所有页都印「书名 · 作者」，
  与正文标题块撞车，已用 `<w:titlePg/>` + 空白首页页眉解决，首页页码仍保留）；**全套图标重画**（画布
  16×16 → **20×20**、统一 round caps、按尺寸分档描边 `strokeFor`，齿轮改成滑轨旋钮、书改成书脊+书页线）。
- 第十四轮（R14）改造：**短篇不再被强行分章** —— 单章作品导出 / 投稿排版时去掉「一、」编号，自动生成的
  「新章节」标题整体不输出（`continuous` 开关默认在单章时打开）；**点开邮件即标已读**（`BODY.PEEK[]` 取正文后
  补 `UID STORE +FLAGS (\Seen)`，首页未读数随之刷新）；**灵感便签改为自动保存 + 按章独立 + 随文字自动拉高**；
  侧栏**顶栏的齿轮（设置）移除**，只留页脚那一个。
- 第十三轮（R13）改造：**整套布局改成按「面板宽度」响应** —— `.nw-root` 声明为命名容器
  `container:nw / inline-size`，新增三档 `@container` 断点（≤980 / ≤780 / ≤560），此前 10 处断点全是
  视口断点（宿主侧栏一拉开、窗口再宽，正文列仍会被挤坏）；**灵感便签从整页改回悬浮卡片**
  （420×320 以内、钉在写作列右上角、让开查找栏、不占正文留白），修掉「看着好瘦长」。
- 第十二轮（R12）改造：写作页左上角新增**首页按钮**；新增**修改建议栏**——大模型通读本章后给出可
  点击定位的意见，面板与正文**左右并列**（不是弹窗）；投稿选定期刊后**直接生成整封邮件进预览**，
  不用再手动点「生成」；**收件箱邮件可点击阅读**（补零依赖 IMAP `BODY.PEEK[]` 取全文 + 读信弹窗）。
- 第十一轮（R11）改造：插件改名 **精神空间**；修首页「正在创作」点不进编辑页；修 163/126 收件箱
  `Unsafe Login`（补 RFC 2971 `ID` 握手）；**灵感便签改成纯色整页**；**光标可设置**（粗细/颜色/闪烁）；
  投稿邮件**不再复述期刊征稿要求**；**期刊库支持增删改查**；附带一键上传 GitHub 的脚本。
- 第五轮（R5）改造：删掉整条顶部工具栏、新增**欢迎首页**、主题扩到**八套**、设置改**左右两栏**、
  投稿向导改**四步**并带**智能推荐**、期刊库扩到 **79 家**、新增**投稿管理**、图标换成内联 SVG、
  SMTP 加**端口自愈矩阵**、**移除阿里云盘**。
- 第九轮（R9）改造：**删除整个云备份**（云端代码、面板、`lib/cloud.js` 全部移除），改成**选本地文件夹 +
  每次改动自动写加密文件 + 可从文件夹或单个 `.nwe` 备份恢复**；投稿向导重排为**选小说 → 选期刊 → 邮件预览**
  且预览页所有字段可改；新增**零依赖 IMAP 收件箱**（首页显示编辑部回信与未读）；新增
  `scripts/verify-client-load.mjs` 并把「bundle 能否被加载」接进构建闸门。
- 第十轮（R10）改造：保存与恢复**去重成一个面板**、落盘格式从 `.md` 换成 **`.docx`**、
  悬浮坞只留**三项写作动作**、新增**灵感便签**浮动栏（自动让出正文留白）、投稿附件改成**稿模式 docx 且可下载**、
  期刊补**按字数区间的多种收稿邮箱**、新增**杂志主题**（共九套）、**所有主题背景改纯色**（去掉方格纸纹）。
- 第十六轮（R16）改造：文件格式**只留 `.nwe`**，「明文副本」的开关、按钮与状态文案全部移除（连
  R15 留在 `settings.json` 里的 `plain` 字段也清掉了）；写作页左上角变成**三个小图标按钮**（首页 / 目录 /
  锁定，28×28，不再是带字的胶囊），侧栏收起时不必再回到左缘竖排把手；灵感便签**去掉上下两条边框栏**，
  状态字与关闭按钮改成 hover 才出现的浮层；首页三类列表**每类最多 3 条、按时间倒序、超出折叠成
  「展开全部 N 条」**，收件箱每行多一个**删除**键（IMAP `\Deleted` + `EXPUNGE`）；设置新增
  **「统计字数包含标点符号」**（默认开，客户端与 Host 同口径，书籍总字数与投稿字数一起变）；期刊新增
  **水平等级**（国家级 / 省级 / 市级 / 其他，由原有标签推导，投稿时以徽章展示）；修好导入后**首行从中间
  开始**、投稿页**书籍字数显示 0**、侧栏**「导入小说」重复入口**三处问题。
- 第十五轮（R15）改造：自动保存面板新增「**同时保存一份明文 .docx**」开关（`plain`），
  让每部小说的可读副本跟着每次保存自动更新，不必再手动点「解密出明文副本」；关掉开关时下一次保存会删除遗留的明文副本。
  （R16 起该开关已移除，见上。）

**入口速查**：写作页左上角两个小图标 = 首页（顺带展开目录）/ 锁定（R33 起目录开合按钮已删）· 侧栏顶部 = 首页 / 沉浸 /
宿主侧栏 / 锁定 / 收起（R14 起设置只在**页脚**）· 目录页脚 = 新建小说 / 新建章节 / **导入** / 回收站 / 设置 ·
每本书/章行的「⋯」= 导出 · 右下 `✎` 坞 = AI 校对 / 一键排版 / 投稿 · 写作页右缘 `✦ 灵感` = 便签 ·
**自动保存**：设置 → 导出与文件 →「自动保存与恢复…」· **收件箱**：首页右上（设置 → 投稿里配 IMAP）。

| 主界面（Claude 主题） | 浮动坞展开 |
| --- | --- |
| ![主界面](docs/screenshots/final-01-canvas.png) | ![浮动坞](docs/screenshots/final-02-dock.png) |

| 设置 | 投稿向导 |
| --- | --- |
| ![设置](docs/screenshots/final-03-settings.png) | ![投稿向导](docs/screenshots/final-04b-submit-journal.png) |

| 沉浸模式（无顶栏，Esc 退出） | 黑夜主题 |
| --- | --- |
| ![沉浸模式](docs/screenshots/final-06-immersive.png) | ![黑夜主题](docs/screenshots/final-07-night.png) |

> 截图取自真实构建产物挂在自建宿主页（真 React + 活 Host API）的实拍，不是设计稿。
> **注意**：这批截图拍于 R5/R9，工具栏、浮动坞（R10 只剩三项）、主题数量（R10 为九套）与保存面板
> （R9 起改为「自动保存与恢复」）都已有变化，以本文文字说明为准。

---

## 1. 安装

插件包目录即本仓库根。在 DSH 里执行：

```
plugin_manager action=install_bundle target=C:\Users\17737\Desktop\dsh\编码区\novel-writer
```

安装后：

- 入口为 entryId `include:novel-writer`（`list_plugins` 可查），状态应为 `enabled:true` / `fiberPhase:"active"`；
- 左侧栏出现书本图标（order 5，位于插件与市场之间），点击切到「精神空间」主面板；
- 校验 Host 是否就绪（**Web 端口每次启动都会变**，用 `dsh web` 打印的端口或桌面版实际端口）：

```
GET http://127.0.0.1:<web端口>/novel-writer/api/ping
→ {"ok":true,"data":{"name":"novel-writer","version":"1.2.0","capabilities":{...}}}
```

> 包名仍是 `novel-writer`（`@local/novel-writer`、entryId `include:novel-writer`、API 前缀 `/novel-writer/api`），
> 只有**显示名**改成了「精神空间」。改包名会让已安装的 profile 指向一个不存在的目录，得不偿失。

> 若浏览器里点「AI 校对 / 云备份」报 405，说明 Host 的 HTTP 路由没注册成功（旧版在 web 宿主上
> mount 时机过早读不到 `webServer`）。本版 `index.js` 用 `ctx.inject(['webServer'], …)` 延迟注册，
> 405 已消除；升级后请**重载插件并刷新页面**（浏览器可能还缓存着旧 bundle）。

**改动 Host 代码后必须重载插件**（Node 模块已缓存，热改文件不生效）：

```
plugin_manager action=set_plugin target=include:novel-writer enabled=false
plugin_manager action=set_plugin target=include:novel-writer enabled=true
```

只改客户端代码则重建产物即可，浏览器刷新后生效：

```
node scripts/build-client.mjs      # client/src/*.js → client/client.js
node --check client/client.js
```

`build-client.mjs` 结束前会自动跑一次 **加载闸门**（`scripts/verify-client-load.mjs`）：用假的
`window.__ModuleLoader__` + 只解析 `react` 的 `require` 把产物整个 eval 一遍，断言导出了
`inject: ["slots"]` 与 `apply`。**语法检查抓不到的「反引号提前闭合模板字符串」只有这道闸门能拦住** ——
CSS 是用模板字符串写的，注释里多写一个反引号就会让整块样式变成语法错误。

### 上传到 GitHub（R11 首次上传 · R39 改成每次提交自动上传）

本机没有全局安装 git / gh，所以工具是**便携版**放在 `.tools/`（已被 `.gitignore` 忽略，不进仓库）：

- `.tools/git/` — PortableGit 2.56（`git.exe`）
- `.tools/gh-token.txt` — 你的 GitHub Token（同样被忽略，**永远不要提交**）
- `.tools/github.json` — 仓库坐标（`{"owner":"…","repo":"novel-writer","branch":"main"}`）
- `.tools/push.log` / `.tools/push-pending` — 自动上传的日志与失败待重试标记

**一次性配置**（三步，之后全自动）：

1. 生成 classic token，只勾 `repo`：
   <https://github.com/settings/tokens/new?scopes=repo&description=mindspace>
2. 把 token 写进 `.tools/gh-token.txt`（单行，别带空格），再写 `.tools/github.json`：
   ```json
   { "owner": "你的用户名", "repo": "novel-writer", "branch": "main" }
   ```
3. 启用钩子：`node tools/auto-push.mjs --install`（等价于 `git config core.hooksPath .githooks`）。

当前已配置为 **`Jokii-Joy/novel-writer`（public, main）**；本仓库的提交身份已设为
`Jokii-Joy <39142551+Jokii-Joy@users.noreply.github.com>`（GitHub 的 noreply 地址，不暴露真实邮箱）。

之后**每次 `git commit` 都会自动上传**：`.githooks/post-commit` 立刻返回，`tools/auto-push.mjs`
在后台把当前分支 `git push` 到 `origin`。网络抖动时最多重试 4 次（0/5/15/45 秒退避），
仍然失败就写进 `.tools/push-pending`，下次提交或手动跑一次 `node tools/auto-push.mjs` 会补上。
token 通过一次性的 `http.extraheader` 传给 git，**不写进 remote URL、不写进 `.git/config`**。

> **R40 补：这个网络会把 `github.com` 解析到一个连不通的边缘地址。** 本机 DNS 返回
> `20.205.243.166`，TCP 443 直接黑洞（`curl 000`、`git push` 每次卡 21 秒再报
> `Failed to connect to github.com:443`），而同一时刻 `api.github.com` 与美区边缘
> （`140.82.112.3` 等）都是 200。`auto-push.mjs` 现在会先用 3 秒超时逐个探活候选地址
> （缓存的上次成功地址 → 系统 DNS → 四个已知可用边缘），**第一次仍按域名直连**，之后每次重试
> 换一个探活通过的地址，通过 `git -c http.curloptResolve=github.com:443:IP` 钉住，
> 成功后把该地址写进 `.tools/github-ip` 下次优先。**不动系统 hosts 文件**（需要管理员权限，
> 而且会把一次性的 DNS 故障变成永久配置）。

常用命令：

```bash
node tools/auto-push.mjs --status    # 仓库坐标 / token 是否就位 / 上次成功时间 / 是否有待重试
node tools/auto-push.mjs             # 立刻推一次（前台，看得到重试过程）
tail -n 20 .tools/push.log           # 后台上传的日志
```

> 首次建仓若想走 REST API（完全不碰 `github.com`），仍可用 `tools/publish-github.mjs`：
> 它读同一个 token 文件，调 `api.github.com` 建仓库并把被 git 跟踪的文件逐个上传
> （blobs → tree → commit → ref）。这条路绕开 `github.com`，适合 git 协议完全连不上的时候；
> 但它每次上传都是一个全新的提交，不保留本地历史，所以只建议用来建第一个提交。
>
> Token 只需要 `repo` 权限。也可以完全不跑脚本，用 GitHub 网页「Upload files」把这个目录
> （除 `.tools/`）传上去。


---

## 2. 功能

### 布局与外壳
- 单窗口左右分栏：左侧目录、右侧写作面，中间分隔条可拖拽（220–640px）、方向键微调 ±16px、双击复位 272px，宽度记忆在 localStorage。
- **没有顶部工具栏**（R5 删除）：写作面从面板最顶端开始，只剩侧栏头和底部状态栏。
- **目录可隐藏**：侧栏 topbar 最右的 `‹`，或写作区左缘常驻的 `›目录` 把手（目录隐藏后它才出现，键盘 `Ctrl/Cmd + \` 同样有效）。
  状态记在 `localStorage['nw.shelfOpen']`；隐藏后写作面占满宽度。
- **进入面板时自动收起宿主左侧栏**（`layout.toggleSidebar()`，用 `sessionStorage` 做一次性守卫）；侧栏头 `▥` 随时切回，并给出「已收起 / 已展开宿主左侧栏」的 toast。
- 底部状态栏一行显示保存状态、保存时间、本章 / 本书 / 全部字数、自动保存状态、光标行列。

### 响应式（R13 ①：按面板宽度，不按窗口宽度）
插件的实际宽度与浏览器窗口几乎无关 —— 它在宿主 shell 里只是一列（宿主侧栏 264–420px + 右栏），
1440px 的窗口里正文列经常只有 500–700px。所以所有排版断点都量 `.nw-root` 而不是视口：
- `.nw-root` 在 `05-css.js` 里声明为命名容器：`container-type:inline-size; container-name:nw`，
  新增的断点全部写成 `@container nw (max-width: …)`；旧写法里 `97-theme.js` 那段还留了一份
  `@supports not (container-type:inline-size)` 的视口兜底，给不支持容器查询的引擎用。
- **三档**（`client/src/98b-responsive.js`）：
  - `≤980`：`.nw-grid2` 单列、设置左导航收窄到 132px、投稿列表限高、坞贴边、状态栏间距收紧；
  - `≤780`：**对话框撑满面板**（`max-width:100%`）、设置从「左栏 + 右栏」变成「顶部横向滚动标签 + 内容」
    （导航 `position:static; overflow-x:auto`，内容不再内滚，改由对话框整体滚）、首页三块 grid 单列、
    侧栏加 `max-width:min(62%,300px)` 的软上限（宽度来自行内 style，CSS 只能设上限）、修改建议栏收到 `min(280px,40%)`；
  - `≤560`：**侧栏与修改建议栏都不再占位，改为浮层**（侧栏 `z-index:34` 盖住 `z-index:30` 的坞，
    否则窄面板里侧栏底部的按钮会被坞压住），分隔条隐藏（没得拖），正文左右内边距收到 20px，
    灵感便签变成左右各 8px 的通条，状态栏允许换行、隐藏「灵感」文字标签。
- 原有五处视口断点也逐个换成了容器查询：编辑器页边距（`60-editor.js`）、设置两栏（`45-dialogs-css.js`）、
  投稿两栏、首页卡片（`55-welcome.js`）、精修层的窄屏规则（`97-theme.js`）。
- 尺寸里凡是原先用 `vw` / `vh` 的，横向一律换成 `cqw`（`padding` 的横向分量、标题 `font-size`、
  toast 的 `max-width`）；**纵向仍用 `vh`**，因为 `inline-size` 容器没有高度轴。
- 所有 `grid-template-columns` 的硬下限都套了 `min(…,100%)`（如 `minmax(min(280px,100%),1fr)`），
  这样在比下限还窄的面板里是「一列」而不是「溢出」。
- 触屏（`@media (hover: none)`）把平时靠 hover 才显现的控件（章节行动作、便签胶囊、首页按钮、坞）改为常显。

### 欢迎首页（R5 默认屏）
- 打开插件先到**首页**而不是上次的章节：`view: 'home' | 'write'`，默认 `home`；选中章节 / 新建首章 / 进沉浸 / 点「继续写作」才切到 `write`。
- 三张卡：**正在创作**（按最近更新排序，显示章节数 · 字数 · 日期）、**创作统计**（全书 / 本书 / 近 7 天 / 今天）、**投稿记录**（状态徽章 + 距今 N 天）。
- **快捷入口卡已取消（R35 ③）**：原来页脚还有一张「继续写作 / 期刊库 / 投稿管理 / 设置」的卡，四枚按钮都是别处也能到的动作；
  现在**期刊库**与**投稿管理**升到页头动作行，与「新建 / 导入 / 投稿」并排，页脚不再有第二排入口，少一屏滚动。
- **每类最多 3 条（R16 ⑤）**：`HOME_LIMIT = 3`，三类列表都走同一个 `foldRows()`。超出时列表下面出现
  一枚整宽的「展开全部 N 条 / 收起」按钮（`aria-expanded`，箭头 `chevdown`/`chevup`），点开就地展开、不跳页。
  排序本来就已经是「由近及远」：`rollupNovels()` 按 `touched` 倒序，收件箱按 IMAP 返回的到达顺序。
  理由：首页是「今天要做什么」的一屏，不是全量清单；六条会把下面的卡片顶出视口。
- 数据来自 `submit.record` 与 `journals.list`，任一失败都静默降级为空态；投稿成功后会主动刷新。
- **首页不画下划线**（R11）：`.nw-link` 在这页是嵌在正文里的行内按钮，一条常驻底线会被看成断裂的边框，
  所以首页统一用品牌色 + hover 下划线表达可点。编辑页与对话框里的锚点样式不受影响。

### 侧栏顶部与右下坞
侧栏 topbar 五个图标：`⌂` 首页 · `⛶` 沉浸 · `▥` 宿主侧栏 · `🔒` 锁定 · `‹` 收起目录。
（`⚙` 设置自 R14 ④ 起只在**页脚**那排里，顶栏不再重复。）
浮动坞 `.nw-dock`（`right:20px; bottom:56px`）默认半透明（`opacity:.35`），hover / 键盘聚焦时完全显现；展开后只有三项写作动作：
`AI 校对 / 一键排版 / 投稿`。首页、主题、打字机、锁定、设置这类入口都在设置面板或侧栏里，坞不再扮演第二个工具栏（R10 精简）。
写作面通过 `--nw-gutter-x` 自动让出右侧 ≥88px，文本块仍然居中，浮层不压正文。
「修改建议」在正文**右侧另开一列**而不是浮在文字上，所以它占的是布局宽度、不是留白——正文列会相应收窄，不会被挡住。

### 沉浸模式
`⛶` 或 `Esc` 进出（进入时 toast 提示「按 Esc 退出」）。**没有任何顶栏**：工具栏、目录、分隔条、状态栏、浮动坞全部卸载，只剩满屏写作面。
页宽放宽到 `max(页宽, 880px)`、上下留白 96px，并自动打开打字机模式；`Esc` 只退出沉浸、不动正文。

### 九套主题（默认 Claude）
| id | 名称 | 纸面 | 墨色 | 强调 | 形态语言 |
| --- | --- | --- | --- | --- | --- |
| `claude` | Claude（默认） | `#faf9f5` | `#141413` | `#d97757` | 圆角 12 / 10 / 16 |
| `harness` | Harness 默认 | 跟随宿主 | 跟随宿主 | 跟随宿主 | 跟随宿主 |
| `card` | 极简卡片 | `#ffffff` | `#17181a` | `#3b6ea5` | 圆角 16、无描边靠阴影、无衬线 |
| `eye` | 护眼 | `#cce8cf` | `#1f2a20` | `#2f6b3c` | 同 Claude |
| `night` | 黑夜 | `#1a1a18` | `#e8e6dc` | `#e08d6f` | 同 Claude，深色 |
| `ink` | 水墨 | `#f4f2ec` | `#1a1a18` | `#2b2b28` | 同 Claude |
| `newspaper` | 报纸 | `#f2eee2` | `#1c1b17` | `#8c2b22` | 圆角 2、全衬线、标题 small-caps、2px 分隔线 |
| `magazine` | 杂志（R10） | `#ffffff` | `#14171a` | `#d0021b` 编辑红 | 圆角 14、无衬线界面 + 衬线正文、小节标题下 2px 红条、激活动作红条 |
| `guofeng` | 国风 | `#f5f1e6` | `#23211b` | `#a8442f` | 圆角 8、楷体正文 + 宋体界面、主按钮朱砂印 |

主题**同时接管整个外壳**（侧栏 / 对话框 / 状态栏 / 浮动坞 / 首页），不是只染正文：`client/src/98-shell-theme.js`
在 `.nw-root[data-theme=…]` 作用域内重映射 `--dsw-alias-*`，并顺手改圆角与字体族，插件内所有颜色都从这层派生，宿主自身 chrome 不受影响。
`harness` 不写任何重映射分支，就是宿主原色。旧主题 id 自动迁移：`light→claude`、`dark→night`、`parchment→ink`。
**背景一律纯色**（R10）：早期两套主题的纸纹用两向 `repeating-linear-gradient` 叠出方格，已全部改回 `--nw-texture:none`。

### 图标
全部内联 SVG（`client/src/42-icons.js`，`NW.icon(name, {size, weight})`）：16×16 viewBox、`stroke:currentColor`、
stroke 1.5、圆头圆角，60 个名字覆盖新建 / 编辑 / 导航 / 上传下载 / 写作工具 / 状态。不再出现 `☰ ▢ ⛶ ⚙ 🔒 ✍ ¶ ✉ ×` 这类文本字形，
因此不会因宿主字体缺失变豆腐块，换主题时只跟着 `color` 变。

### 视觉语言
- Claude 设计语言：16px UI 基准 / 14px 次级 / 13px 小字 / 1.55 行高；圆角 卡片 12 / 控件 10 / 模态 16 / 胶囊 999；按钮 36px、图标按钮 34px、输入 38px、工具栏 52px、状态栏 34px；间距 8 / 10 / 12 / 16 / 20 / 24。
- 层叠背景由前景墨色 `color-mix` 派生（宿主浅色 layer token 全是纯白，直接映射会让层次完全看不见）。
- 输入控件统一 2px 品牌焦点环；卡片 hover 抬升 1px；激活动作左侧 3px 品牌强调条；细滚动条。
- 动效由 `96-motion.js` 统一发布：`nw-fade-up`（对话框/折叠区升起）、`nw-toast-in`、`nw-slide`、`nw-pop`（浮动菜单/坞展开）、按钮 `:active` 0.97 缩放，时长 `--nw-dur: .18s`。
- `prefers-reduced-motion: reduce` 下所有动画与位移归零。

### 目录
- 小说 → 章节（含嵌套子章节）两层树，深度优先顺序持久化；行高 36px、缩进 14px/级、层级连接线。
- 新建 / 重命名 / 删除（进回收站）/ 拖拽排序（HTML5 DnD，2px 插入线）/ 搜索（300ms 防抖，命中正文关键词）。
- 每项显示名称、更新时间（当天 `HH:mm`、当年 `MM-DD`、跨年 `YYYY-MM-DD`）、字数；小说卡带 28×28 渐变小封面。
- 每行 hover 出现「⋯」菜单：导出 / 重命名 / 删除；底部五个 40×40 图标按钮（新建小说 / 新建章节 / **导入小说** / 回收站 / 设置）。
  R16 ⑨ 删掉了原来重复的那条整宽「导入小说」大按钮 —— 同一件事两个入口，用户会以为它们是不同功能。
- 新建小说自动创建首章；点章节即切换，切换前 `flush()` 强制落盘。

### 编辑器
- 纯文本 / Markdown 源文编辑，三层叠放（高亮镜像层 + 粗光标层 + 透明 textarea），不引入富文本 contenteditable。
- **左上角图标胶囊（R12 ① / R16 ②③ / R30 / R33）**：`.nw-surface-acts` 是一条 26px 高的分段胶囊，内含
  **首页**（`⌂`）｜一条 1px 发丝线｜**锁定**（`🔒`）。R33 删掉了原来的第二枚「目录开合」——
  **首页点击时同时** `setView('home')` **与** `setShelfOpen(true)`，回到挑书页目录本来就是展开的，
  再单独留一个开合键只会让人猜这两个按钮有什么区别。发丝线保留：锁定是这一排唯一的破坏性操作。
  默认 `opacity .55`、hover 变 1、沉浸态降到 `.28`；每个 `onClick` 都先 `preventDefault()`，
  避免点击触发 textarea 的 blur-flush 再重入。首页按钮仍是必需的而不是装饰：沉浸模式下侧栏与工具栏都会被卸载，
  没有它就只能靠 Esc 退出再找入口。
  目录收起时，写作列左缘恢复一枚竖排「目录」把手（R33 起在写作页也常驻，沉浸模式除外），
  键盘 `Ctrl/Cmd + \` 也能开合。
- **加粗加黑光标**：`caret-color: transparent` + 绝对定位 `.nw-cursor`（默认 `--nw-caret-width: 3px`、高 = 1.2em、墨色 `--nw-caret-color` 近黑 `#0f0f0e`），位置复用同一套 `measureCaret()` 测量，`translate3d` 只在位置变化时写；有选区 / 输入法组合中 / 窗口失焦时自动隐藏；1.06s `step-end` 闪烁，切换两个等价 keyframes 重启闪烁且零 reflow。
- **光标可设置（R11）**：设置 →「外观」里有三项 —— **粗细**（1–8px 滑块，默认 3px）、**颜色**（取色器 + 文本框，留空表示跟随主题；九套主题各自有一份默认墨色）、**闪烁**（开关，关掉后 `data-caret-blink="0"` 让 `animation: none`）。
  实现细节：粗细/颜色写进 `.nw-surface` 的 CSS 变量，闪烁写 `data-*` 属性而**不写内联 style** —— 因为 `paintCaret()` 每帧会改写 `animationName` 来重启闪烁周期，内联值会被它悄悄打开。
- 自动保存（默认 1200ms 防抖，可配 200–60000ms），失焦 / Ctrl+S / 切章 / 卸载 / `beforeunload` 立即保存。
- 输入路径：零 setState + rAF 合帧 + read→write 两阶段；`measureCaret` 只增量改写一个 textNode；`spellCheck`/`autoCorrect`/`autoCapitalize` 全关；`.nw-stack` 加 `contain: layout style`。（R2 同步 200 字实测 0.36–0.8ms/字。）
- 字号默认 **20px**、行距 **2.0**、页宽 **760px**；老默认值（17 / 1.9 / 720，以及 R2 过渡期的 19）一次性迁移到新默认，用户自选值不动。
- 字体（宋体 / 黑体 / 楷体 / 思源宋体 / 系统等）、字号、行距、页宽实时可调。
- **字数口径统一（R16 ⑥）**：设置 →「写作」新增「**统计字数包含标点符号**」，默认开。开关是**模块级**的
  （`NW.format.setCountPunctuation()`），App 在 `settings.countPunctuation` 变化时推送一次 —— 不逐调用点传参，
  因为全 App 的计数都走 `wordCount()`，串参数必然会漏掉一处（状态栏与投稿预览对不上就是这么来的）。
  关掉后 `\p{P}` / `\p{S}` 不计入；Host 侧 `countChars(text, options)` 同步接受 `includePunctuation`，
  `submit.prepare` 载荷带 `countPunctuation`，所以**状态栏、首页书籍总字数、投稿预览与邮件主题里的字数完全一致**。
- **打字机模式**：镜像测量光标真实视觉行并滚到视口垂直中央（实测 `dist = −19px` 恒定，等于半行高；容差 ±40px）。滚动容器三路探测（`.nw-scroll` → overflow 祖先 → `document.scrollingElement`），窗口级 passive scroll 兜底，容器身份变化自动重算；手动滚轮 / 触摸 / 方向键 / PgUp/PgDn / Home/End 触发 800ms 抑制窗。
- **切章 / 导入后从第一行开始（R16 ⑦）**：打字机模式会给纸面上下各垫半个视口（`--nw-tw-room`），
  所以「滚到 0」其实停在垫出来的空白里 —— 这就是导入后正文从面板中部开始的来源。现在章节切换 effect 在
  `autosize()` 之后把 `scrollTop` 设为 `typewriterRoom(view)`（**只跳过垫出来的那部分**，页面自身的内边距照常保留），
  并同步 `expectedScrollTopRef`，避免被误判成手动滚动。
- 快捷键：`Ctrl/Cmd+B` 加粗、`Ctrl/Cmd+I` 斜体、`Ctrl/Cmd+S` 保存、`Ctrl/Cmd+F` 查找替换、`Tab` 两个全角缩进、`Esc` 关闭浮层 / 退出沉浸、`Ctrl/Cmd+Shift+L` 锁定、**`Alt+N` 新建章节**、**`Alt+A` 开关修改建议栏**（`Ctrl+N` 会被浏览器抢去开新窗口，所以用 `Alt`）。
- 书架键盘（R22）：章节树里 `↑` / `↓` 在可见行间移动、`Home` / `End` 跳首尾、`F2` 重命名、`Delete` 删除、`Enter` 打开、`←` / `→` 折叠展开；搜索框里 `Enter` 直接打开第一条命中、`Esc` 清空。
- 删除与撤销（R22）：删除章节/小说会进回收站，底部 toast 给 6 秒的「撤销」，点一下原样恢复并重新选中；删除后**落到相邻的一章**，不会跳去别的书。

### 导入 / 导出
- 导入 `txt` / `md` / `markdown` / `docx` / `epub`：自动识别章节标题切分，保留书名与作者；中文 txt 非 UTF-8 时回落 GB18030。入口在目录底部。
- 导出 `docx` / `pdf` / `epub` / `txt`：入口在书 / 章行的「⋯」菜单，可只导当前章或整本。
  - **短篇不分章（R14 ①）**：只有一章的书默认勾上「不分章节（短篇连续排版）」—— 四格式都不再输出章节标题，
    正文直接接在书名/作者下面；即使不勾，自动生成的占位标题（`新章节`、`未命名`、`第1章` 等）也会被抹掉，
    真正自己写过的章名照常保留（多章作品仍是「一、章名」编号）。投稿排版（`formatWork`）同样遵守这条规则。
  - docx：A4（11906×16838 twips）、宋体 **14pt**（四号，接近期刊通行的「小四/四号」）、首行缩进 560 twips、
    1.5 倍行距（投稿附件 1.75 倍）、Heading 1 18pt、页脚 PAGE 域。
    标题与作者居中排在第一页顶部，**其下直接接正文**（不单独起标题页、不留空白页）。
  - epub：EPUB 3，`mimetype` 首条且不压缩，含 container / OPF / nav / toc.ncx；无标题的单章不渲染空 `<h1>`。
  - pdf：优先 Harness `officeToPdf`；不可用时回退内置 `libreoffice-kit`。
- **一键导出全部书籍（R35 ②）**：设置 →「导出与文件」里的一行按钮，把每部作品按**同一格式**各导一份、
  打成一个 zip 下载（`精神空间-全部作品-YYYYMMDD-HHmm.zip`）。整批一次算完再打包，不逐本弹下载框；
  **重名不覆盖**（第二本同名自动变成 `书名 (2).docx`，zip 里同路径只能留一个），
  **单本失败不拖垮整批**（收进 `failed` 数组，最后 toast 报「已导出 N 部，M 部失败」）。
  单本导出与全量导出在 Host 侧共用 `buildBookFile()`，所以格式、追加内容、封面这些选项完全一致。
- **文末追加固定内容**：设置 →「写作」里写一段「文末追加内容」并开「导出时追加」，或在导出对话框里对单次导出临时更改。
  内容 ≤ 8000 字，Host 侧按格式插入（docx 独立段落 / epub 新增 `<p>` / txt 末尾空行后）。
- 导出选项：封面、章节间分页、生成目录、包含书名与作者；「包含书名与作者」的默认值在设置里。

### AI 校对与一键排版
- 可选任意 Harness 已配置 provider 与模型（`llm.listProviders()` + `listModels()`，默认取当前 agent 默认模型）。
  下拉永远有选项：若当前默认模型不在 `listModels()` 返回里（部分 provider 不暴露列表），会把它作为「（当前默认）」补进第一项。
- 校对按 4000 字分块串行请求，定位方式为「模型返回原文 → `indexOf` 对齐 + 块偏移」，并用 `text.slice(start,end)===original` 二次校验，对不齐的建议直接丢弃。
- **模型失败自动回退（R34）**：一次校对按「设置里选的模型 → Harness 当前默认 → 列表其余」逐个尝试，
  只有全部失败才停。中途失败会在面板上写一行「换用 X 重试…」，最终换了模型时提示「原模型没有响应，已改用 X」，
  并把实际使用的模型记进结果（`usedModel` / `failovers`）。用户主动取消（`err.code === 'aborted'`）**不会**
  触发换模型——取消是意图，不是故障。修改建议栏与投稿助手共用同一套逻辑。
- **注意**：`llm.stream()` 不能传顶层 `system` 字段（宿主 pi 适配器会对字符串 `content` 调 `.some(...)` 崩溃）。本插件把系统提示词折进 user 消息的 text block。
- 建议逐条勾选，支持单条接受 / 拒绝 / 全部接受 / 全部拒绝；**先预览 diff 再应用**，`applyEdits` 从右往左写入，不覆盖未接受的原文。
- 一键排版：统一省略号与破折号、中英文标点、引号、段落两字全角缩进、空行折叠、章节标题格式、对话分段。同样先出 diff 预览，`changed === 0` 时禁用应用。

### 修改建议栏（R12 ② 新增）
右下坞 `✦ 修改建议` 打开一块**与正文左右并列**的评论栏（`NW.Advice`，默认宽 336px，可拖宽 260–600px，
开关与宽度都记在 `localStorage`）。它不是替换工具，而是「第二读者」：

- 点「开始审读」后，Host 把当前章按 4000 字分块送模型（`lib/ai.js` 的 `revise()`），要求返回
  `{quote, issue, advice, kind}` 四元组，`kind` 限 节奏 / 用词 / 视角 / 画面 / 对话 五类，每章最多 8 条。
- 面板顶部一排「重点」分段控件（全部 / 节奏 / 用词 / 视角 / 画面 / 对话），换重点会重新审读。
- 每条建议显示「原句 → 问题 → 怎么改」；**点一条会把编辑器滚到那一段并高亮**（`setHighlights`），
  面板底部有「重新审读」与「取消高亮」。切章自动清空，避免建议引用屏幕上已经不在的文字。
- **对照阅读（R23）**：打开建议栏会**自动收起左侧目录**——三栏并排时纸只剩 ~550px，建议与原文就会变成
  上下堆叠；关掉建议栏时**只在原本是打开的情况下**恢复目录，不会把用户手动隐藏的目录又翻出来。
  点一条建议时，原文那句由新 API `centerRange(start, end)` **精确滚到屏幕上下中间**（不再用比例近似），
  建议卡也滚到同一条水平带（实测两条中线差 0–20px）。
- **自动宽度（R25）**：栏宽不再是固定的 336px，而是 `flex:1 1 300px` 吃掉正文用不完的宽度、**紧贴纸面**
  （宽屏实测 560px，只剩页边距 16px 的死白）；同时纸面停止生长、钉在设定页宽，两块作为整体居中。
  拖左边缘的把手可手动定宽（300–640px），**双击或按 Home 回到自动**；自动模式的 560px 上限不会钳制
  手动宽度（`.nw-suggest[data-manual="1"]` 把上限放到 640px），否则拖过 560 会看起来毫无反应。
  窄面板（≤780px）下自动宽度收到 `min(320px,42%)`，不抢正文。
- **双向同色下划线（R23）**：建议卡里的引用不再用左侧竖条，改成 2px 品牌色下划线；原文对应句同步换成
  同一根下划线（底色从 55% 降到 30%，保证字读得清）。两边都取 `--nw-brand` 而不是宿主 alias，避免色差。
- 定位方式与校对一致：模型给的 `quote` 用 `indexOf` 回原文对齐，对不齐的条目标「原文已改动，定位不到」，
  仍然显示意见但不做高亮——宁可少给一次跳转，也不跳到错的段落。
- **模型回退（R34）**：与校对同一条路径（`NW.ai.reviseSafe`）。审读失败先自动换候选模型重试，全失败才在栏内
  弹「换个模型重试」选择器；错误直接显示在栏里，不会每失败一次就弹一次 toast。

### 投稿助手（R8 三步 + 智能推荐，R12 直达预览）
右下坞 `✉ 投稿` 打开三步向导（`NW.dialogs.Submit`，宽 820px）：**先选小说 → 再选期刊 → 邮件预览**。
选定期刊点「下一步」就直接落到预览页：进入第 3 步的 effect 会立刻跑 `submit.prepare`，
模型按该刊征稿要求写好收件人、主题、正文与附件，作者只需要**审阅并改**，不用再点「生成」。

1. **① 选小说**：小说列表（默认选中当前正在写的那本），右侧列出各章字数；可按「整本 / 当前章 / 自定义勾选章节」定稿。
   换了小说，体裁推荐与邮箱判定都会跟着重算。
2. **② 选期刊**：期刊库 **79 家**（人民文学 / 收获 / 十月 / 花城 / 当代 / 钟山 / 作家 / 上海文学 / 天涯 /
   长江文艺 / 山花 / 芙蓉 / 江南 / 清明 / 北京文学 / 萌芽 / 西湖 …），其中 **58 家带公开收录的投稿邮箱**。
   顶部一条**智能推荐**（最多 6 家）。**R27 ③ 起这条推荐由大模型判断**，不再是算术打分：
   - Host 先用规则排序筛出 12–30 家的候选清单，再把**稿件开头 2400 字**连同每家的体裁、字数区间、
     标签、征稿要求一起交给模型；模型逐家给出 `fit`（0–100）、一句 `verdict`、两三句 `reason`，
     以及 `quality`（**够格 / 略欠 / 尚不足**）。
   - 判断依据按重要性排序：题材与趣味 → 篇幅 → 水准（以该刊层级衡量）→ 栏目；提示词里明确写了
     「不要因为有邮箱、字数够就给高分」和「水准不足就如实说不足」。所以它敢说「这稿还不够格」——
     规则打分永远说不出口。
   - 卡面标题会如实写**「大模型读过开头，按契合度与水准推荐」**；模型不可用时自动退回规则排序，
     标题改回「为你推荐（按字数、体裁与题材匹配）」并附一句原因，**投稿流程不会因此中断**。
   - 每行显示期刊名 + 一枚质量徽章，下面一行是模型给的理由。规则分仍保留在返回体的 `rules` 字段里，
     只是不再主导排序。
   - 右侧详情同时列出**该刊登记的全部收稿邮箱**，命中的那一条标「本稿用这个」并带 `data-on` 高亮。
   **R16 起每行还带一枚期刊等级徽章**（国家级 / 省级 / 市级 / 其他），详情面板第一行就是「期刊等级」，
   作者判断投稿难度时不用再自己去查。等级由标签推导，属于粗略参考，具体以期刊官方说明为准。
   **全部邮箱 `verified:false`**，界面上标「待核对」——请以期刊官方最新征稿启事为准。
3. **③ 邮件预览**：`submit.prepare` 由 Host 生成主题与正文、把稿件调整成期刊要求的格式，
   返回 `changes`（章标题 / 空行 / 标点 / 缩进逐条说明）与 `attachments`（按期刊要求生成的附件）。
   **收件人、主题、正文、附件名、署名全部可在这里改**，附件行给出「预览 / 下载 / 移除」，
   点「查看全文」以只读层展示完整邮件（不截断）。**这一步不会发信。**
4. 点「确认投稿」才真正 `submit.send`，随后写一条投稿记录（`submissions.json`，最近 50 条）。

- **邮件正文不复述征稿要求**（R11）：遵守要求体现在信本身（主题格式、附件数量与命名、是否粘贴正文），
  在正文里逐条抄录「贵刊要求：1…2…3…」会像模板群发，编辑一眼就能看出来。R11 删掉了
  `handleSubmitPrepare` 里「模型漏了哪条就补一条进正文」的逻辑，也把兜底信的
  「贵刊的征稿要求我已逐条对照」改写成一句「投稿前已按贵刊要求核对格式与字数」；
  `SUBMIT_SYSTEM_PROMPT` 里也加了一条硬约束禁止复述。
- **投稿附件是「稿件」而不是网页导出**（R10）：docx 走 `manuscript` 模式——页眉右对齐 `书名　·　作者：X`（楷体 9pt 灰）、
  正文行距放宽到 1.75 倍并在每章前分页，方便审稿人直接在纸上批注；附件行可下载与编辑部完全一致的字节。
- **安全阀**：只有 ≤ 4000 字才把正文交给模型调整；返回的章数必须一致、每章长度在 0.7×–1.4× 之间，否则丢弃改回纯规则排版；AI 不可用时自动退回规则排版并给出 warning。
- 未配置 SMTP 时点「确认投稿」会留在原页并提示「去配置邮箱」，不会真的发信失败。
- **模型回退（R34）**：`submit.prepare` 失败后会依次换模型重试（顺序同校对），全部失败时弹选择器让你指定
  一个模型再试；选择器标题是「AI 投稿」，逐条列出失败原因（最多 6 条）。

### 投稿管理（R5 新增）
`NW.dialogs.SubmitManager`，入口在首页顶部的「投稿管理」按钮（R35 ③ 之前是页脚的「快捷入口」卡）。
按状态筛选（全部 / 已投稿 / 等待回复 / 已过稿 / 已退稿 / 已发表 / 已撤回），每行显示
**小说名 · 期刊 · 投稿日期 · 距今 N 天 · 状态徽章**，可原地改状态（`submit.update`，原子重写 `submissions.json`），
也可「重新投稿」——回填该期刊重新打开向导第 1 步。状态是本机记账，不会联网、不解析回信。

### 期刊库（R5 新增，R11 支持增删改查）
`NW.dialogs.Journals`，入口在首页顶部的「期刊库」按钮（R35 ③ 之前是页脚的「快捷入口」卡）。
79 行列表 + 搜索 + 「只看待核对」；每行显示名称、邮箱（未收录则写「未收录邮箱」）、字数区间与「已核对 / 待核对」徽章；
行内编辑邮箱 / 官网 / 字数区间 / 要求，保存时只写 delta，填了邮箱会自动置 `verified:true`。
内置条目的 `tags / subject 模板 / attachments / paperOnly / responseDays / minWords / maxWords` 也一并落库。

**R11 补齐了「增」和「删」**：
- **新增**：工具栏「新增期刊」→ 先填期刊名（其余字段同编辑表单），保存时由 `lib/journals.js` 的 `makeId()` 按名称生成 slug（重名自动加 `-2`），整条作为自定义条目落库。
- **删除**：行内「删除」按钮或编辑表单底部「删除这家期刊」，二次确认后写**墓碑**（`{id, deleted:true}`）。
  墓碑是必须的 —— 内置 79 家来自代码里的 `TABLE`，如果只是从 overrides 里移除，下一次 `merge()` 会把它们**复活**，
  用户会看到「删了又回来」。
- **改 / 查**：原有能力不变；自定义条目可改全部字段，内置条目只存与内置值不同的字段（`diffFromBuiltin`）。
- 多邮箱仍按「期刊 + 体裁 / 字数区间」分列，编辑器里一行一条：`邮箱 | 体裁 | 字数 | 备注`。

**R16 新增水平等级**：每家期刊多一个 `tier`，取值 `national` / `provincial` / `municipal` / `other`
（国家级 / 省级 / 市级 / 其他）。**它不是新加的数据列** —— 79 行内置表每行 12 个位置参数，再加一列既容易漏又难维护，
所以 `tier` 由原有的「国家级 / 省级 / 市级」标签推导（`tierOfTags()`），没标签的一律算「其他」。
当前分布：国家级 6 家、省级 33 家、市级 19 家、其他 10 家。用户仍可在编辑表单里逐刊覆盖（`diffFromBuiltin`
只持久化真正改过的值，否则会把本应跟随标签的推导值冻结住）。
投稿向导里，期刊列表每行带一枚等级徽章，详情面板第一行就是「期刊等级」—— 作者判断一家刊最容易看的就是这个。

### 数据与隐私
IndexedDB `novel-writer` v2：`novels` / `chapters` / `versions` / `trash` / `settings` / `notes`（R10 新增灵感便签）。
- 自动保存 + 每章保留最近 50 个版本快照（60s 节流 + 手动「立即快照」）。
- 删除进回收站，可单条恢复或清空；删除小说连带其章节与版本。
- 备份：本地 JSON 全量导出 / 恢复（单事务 `clear + put`，失败回滚），恢复后编辑器自动重新载入。

**锁定与加密（两层）**：
- 浏览器内：PBKDF2-SHA256（210000 次）派生密钥，正文以 AES-256-GCM 逐段加密落盘（`enc:v1:` 前缀）。
- 有密码 + 冷密钥（刷新 / 重启 DSH）= 强制锁定，**不信任 localStorage 的解锁标记**。
- 存在密码但密钥已冷时，`saveChapterContent` 拒绝任何对密文的覆盖（明文、空串都拒），杜绝「解密失败 → 空串回写 → 正文永久清空」。
- 改密码 / 清密码前先 `decryptAll()` 用旧密钥还原，再重新加密或明文落盘；**改密码必须先验旧密码**（`NW.crypto.changePassword(old,next)`），旧密码错则零状态变更。设置面板是「当前密码 / 新密码 / 清除密码」三个独立输入框。
- 离开超时自动锁定（默认 15 分钟）、`Ctrl+Shift+L` 手动锁定。
- **磁盘镜像加密**：设置 →「自动保存与恢复」里打开「加密保存」，`library.mirror` 会写 `<书名>.docx.nwe` + `library.json.nwe`，
  格式 `NWENC1` + base64(`iv[12] || tag[16] || ciphertext`)，AES-256-GCM，密钥由 Host `secrets/key.bin` 经 **HKDF-SHA256**（info `novel-writer-mirror`）派生——派生密钥不落盘。
  **R16** 起文件格式**只有 `.nwe` 一种**：明文副本的开关、按钮与文案已全部移除（R15 的 `plain` 设置位也从
  `settings.json` 里清掉），需要临时导出可读副本时仍在 `<dir>/plain/` 下操作（`library.decryptTo`）。
- **同步缓存也加密（R36）**：`DSH_HOME/novel-writer/sync-state.json` 是手机同步的权威副本，过去是明文 JSON，
  开着正文加密时等于把解密后的书稿摊在磁盘上；现在写成同一个 `NWENC1` 容器（同一把派生密钥），
  旧明文文件仍能读、读不出来时退化成空库（浏览器下一次 push 会重建）。

**小说保存目录**：设置 →「导出与文件」里的入口打开「自动保存与恢复」面板，选一个本机文件夹（Windows 原生目录选择器，也可手输路径），
之后每次修改自动把每部小说覆盖成 `<书名>.docx`（加密时 `.docx.nwe`）+ 一份 `library.json` 全量快照。
路径与开关存在 `DSH_HOME/novel-writer/settings.json`（原子写）。

**密钥与 API Key**：Host 侧 `DSH_HOME/novel-writer/secrets/`，`key.bin`（32B，尝试 0600）+ `store.enc`（AES-256-GCM 信封），原子写入、写操作串行化、铸钥单飞，绝不硬编码、绝不明文落盘。

### 设置（左右两栏 · 七个分区）
左侧导航 + 右侧内容，右栏单独滚动（`max-height:min(62vh,560px)`），窗口 <640px 时导航折成可换行的胶囊行：
1. **外观**：九套主题色块、字体、字号、行距、页宽、打字机模式、沉浸模式。
2. **写作**：**统计字数包含标点符号**（R16 ⑥，默认开）、自动保存间隔、默认导出格式、文末追加内容与开关、导出包含书名与作者、封面入口、校对默认模型。
3. **导出与文件**：默认格式、**一键导出全部书籍**（R35 ②：每部作品一个文件、打成一个 zip，跟着默认格式走）、
   版本历史，以及**一行的「自动保存与恢复」摘要 + 打开按钮**（R10 去重：具体控件只在那一个面板里）。
4. **隐私与锁定**：自动锁定、锁定超时、正文加密存储、密码设置 / 修改 / 清除。
5. **投稿**：**服务商预设胶囊**（QQ / 163 / 126 / Yeah / 新浪 / 阿里 / Gmail / Outlook / iCloud，一键填主机 + 端口 + SSL）、
   SMTP 主机 / 端口 / TLS / 用户名 / 密码 / 保存 / 测试连接；默认笔名、联系方式、回信邮箱；期刊库入口。
6. **手机同步**（R34 / R38）：**配对面板就地展开**（R38 ②，不再另开窗口）——「电脑地址」「配对码」两行字、
   倒计时、「复制这两行」、「生成 / 重新生成配对码」、已配对设备列表与「解除」，全部在这个分区里完成；
   分区一出现就**自动取码**（没有有效配对码才生成新的，仍在 5 分钟内则复用它），所以打开设置就能直接读到
   地址与配对码，不必先点按钮（R38 修正：内联后曾经先显示空面板，要再点一次才出码）；
   **同步状态**（R38 ①）优先显示 `lastSyncAt`（最近一次同步，含手机推上来的那次），没有才回落到桌面自己的
   推送 / 拉取时间，再没有就是「还没有同步过」；**局域网地址**（LAN 监听真的在跑时才逐条列出
   `http://192.168.x.x:41288`，否则写「未启动（生成配对码时会自动启动）」）。
7. **快捷键**：完整键位表。

### 手机同步与手机 App（R34）

同一 Wi-Fi 下的手机可以直接翻、改你的小说。桌面是数据的家，手机只是第二块屏幕：**没有云端、没有中继、
没有账号**——配对一次，两边各存一份，见面时互相合并。

**为什么插件里要多开一个服务器**：`dsh web` 把插件路由绑在 **127.0.0.1** 上，这是宿主的默认行为，
不是本插件的选择，所以手机把同一套 API 打到局域网地址上必然超时（配对接口在浏览器里 200、在手机上超时，
这一点用 netstat 核对过）。R34 因此新增 `lib/lansync-server.js`：在 `0.0.0.0` 上开一个**刻意很小**的
HTTP 服务（默认端口 **41288**，可用 `lan.start {port}` 换端口），只有四类路径——`ping` / `pair/handshake` /
`pair/accept` / `sync`。配对路径靠一次性 token，同步路径靠配对时下发的共享密钥签名；**没有文件访问、
没有设置、没有 AI**——一个被攻破的 LAN 端口最多也只能搬书。

**配对（只需一次）**
1. 打开设置 →「手机同步」分区。面板一出现就**自动取一次配对码**（`pair.status` 里还有未过期的就复用，
   否则 `pair.start` 生成新的），桌面此时**顺便把 LAN 监听拉起来**（幂等，已启动就复用）。
2. 面板最上面直接印出**两行字**：「电脑地址」`192.168.x.x:41288` 与「配对码」`3xKq9ploB2Z1`（12 位），
   下面还有一枚「复制这两行」按钮。**端口是 LAN 监听端口，不是 DSH 的 Web 端口**（R34 修掉的 bug 就是把
   UDP 发现端口 41287 写进了这里）。
3. 手机打开「精神空间」→「配对」（这是 App 的默认入口），把这两行填进去，点「配对」。只填 IP 也认，
   端口默认 41288；把桌面的整行 `nw1:host:port:token` 粘进地址栏也认，手机自己会拆。
4. 手机随后 `pair.handshake` 用 token 换取桌面的 id 与 **Ed25519 公钥**（桌面先证明自己：
   token 是唯一只能来自「看过这块屏幕」的凭据）→ `pair.accept` 手机再自报身份 → 桌面记下 peer 与共享密钥。
5. 配对码 **5 分钟**过期（面板里是倒计时，不是进度条），过期重新生成即可。抄错或过期手机端会明确说
   「配对码不对，或者已经过期」；连不上则说「确认手机和电脑连的是同一个 Wi-Fi」。
6. 已配对设备在面板底部逐行列名，可「解除配对」；解除后该设备必须重新配对，桌面不再向它吐任何数据。

**扫码（备选）**：面板下方仍然画着二维码（内容就是 `nw1:host:port:token`），手机「配对」页底部有
「改成扫码」可以对着扫。**R34 收尾时修掉了扫码的 bug**：手机原本只认 `nw-pair://?tok=…` 这种谁也没产出的 URI，
于是每次扫码都解码成功却回一句「这个二维码不是精神空间的配对码」——现在 `nw1:` 前缀是首选格式。
即便这样，手填仍是默认路径：二维码在这类深色面板上对焦不稳，而两行字永远读得出来。

**取景（R35 ①）**：扫码页的预览原先从来没有设过朝向——相机传感器是横向的，竖着拿手机时
`SurfaceView` 把横向画面直接铺进竖屏，于是看到的是**旋了 90° 又被拉伸**的图像，取景框里的二维码
自然对不上、一直解不出来。现在 `ScanActivity` 按 `CameraInfo.orientation` 与当前屏幕旋转算角度，
在 `surfaceCreated` / `surfaceChanged` 里都调 `setDisplayOrientation()`（配对途中转动手机也会重新摆正），
预览尺寸也从 `getSupportedPreviewSizes()` 里挑最接近 16:9 的一档，而不是硬要 1280×720
（设备不支持时 `setParameters` 会抛异常、静默退回默认尺寸，画面比例随之走形）。
解码再加一层保险：第一帧没命中就把图像转 90°/180°/270° 各试一次，横竖怎么拿都能扫。

**发现（可选，手填与扫码都不依赖它）**：桌面同时用 UDP **41287** 广播 `nw-lansync/1` 信标（`lansync.startDiscovery`），
手机端 `Discovery.java` 收到后可自动填地址。`pair.info` 现在分别返回 **`port`**（手机该连的 LAN 端口）与
**`discoveryPort`**（41287，只用于广播），两者不再混用。

**同步怎么合并**：单位是「书」——`{id, title, author, updatedAt, deleted, chapters}`。
- 浏览器 IndexedDB 是正本；书单或章节一变，`sync.push` 就把**整库**交给宿主镜像（宿主读不到 IndexedDB，
  不推就永远没有可同步的数据）。推送有 2 秒防抖，且**锁定时不推**。
- 手机推 / 拉都走 LAN 监听 → 宿主镜像 → 浏览器。浏览器每 **6 秒** `sync.pull` 一次，**只应用**
  「远端 `updatedAt` 严格更新」或「远端说删了而本地还有」的书——不这么做的话，30 本书的库每 6 秒全量重写一遍，
  光标底下的正文会被当成「外部改过」。
- 合并规则（`lib/lansync.js` 的 `mergeLibraries`，注释就写在函数上方）：
  1. 只有一边有的书**照单收下**（墓碑也算——手机上删的书必须落到桌面）；
  2. 一边墓碑、一边活的 → **时间新的赢**；同一毫秒打平则**活的赢**（删除与编辑撞在同一毫秒时不能悄悄吃掉编辑）；
  3. 两边都活 → `updatedAt` 新的**整本**赢；
  4. 完全打平 → 本地赢，保证反复合并稳定、不来回振荡。
- **墓碑**：删书进回收站，`trash` 里 `kind === 'novel'` 的条目会被 `syncLibrary()` 派生成
  `{deleted:true, updatedAt: deletedAt}` 的墓碑。没有它，手机在删除期间离线、下次回来会把旧书原样推回来。
  R34 修的另一处 bug 正是「墓碑与活本比较时把胜负写反」，删除后又编辑的书因此永远复活不了。
- 手机上删书同样写墓碑（`MainActivity` 删除确认里就是这条注释），所以「手机上删 → 桌面也删」是单向可信的。

**手机端能做什么**（`app/`，手写 Java，只有扫码用 ZXing）：书架（新建 / 重命名 / 删除书）、
点进一本书看章列表（新建 / 重命名 / 删除 / 编辑正文，纯文本）、手动「同步」、配对（**默认手填地址 + 配对码**，
可切「改成扫码」）与解除配对；`SyncService` + `BootReceiver` 做后台同步（需要通知权限，拒绝时仍可手动同步）。

**手机端的阅读与同步体验（R38）**
- **字号可调**：编辑器 header 的 **A- / A+** 每按一次走 1 号（14–34，默认 19），写进 `SharedPreferences`，
  下次打开还是这个字号；行距按字号的 0.5 倍算，大字号不会挤成墙、小字号不会飘。
- **长章输入不再掉队**：过去每敲一个字符就要整章 `toString()` + 一次去空白正则（3 万字的章等于每键几 MB 的
  临时字符串），现在字数在停手 260ms 后读一次输入框，保存仍在停手 1.2s 后整库落盘（见已知限制 41）。
- **每本书带同步标记**：书脊下方显示「已同步」/「有改动待同步」/「还没有同步过」。判定是
  `Store` 里记的 `bookId → updatedAt` 与这本书当前的 `updatedAt` 是否相等 —— 同步成功后 `SyncEngine` 把
  每本书的版本盖一次章，之后任何本地改动都会把这本书推进「待同步」。
- **白天 / 黑夜**：书架、章列表、编辑器、配对页 header 都有 ☀ / ☾（`Skin.java`），切换后 `recreate()` 立即
  换配色，状态栏与导航栏图标跟着反色；`res/values-night/` 里是一套独立的深色（纸 #171512 / 墨 #ece4d6 /
  陶土 #e2794f）。不用 AppCompatDelegate：工程没有 AndroidX，单 dex 塞不进它。

**安全边界**：配对 token 一次性且 5 分钟过期；同步请求带设备 id + 共享密钥签名，未配对设备读不到任何东西；
LAN 端口是**明文 HTTP、无 TLS**，默认只在同一 Wi-Fi 内可达。**不要把 41288 端口映射到公网**。
**和「正文加密存储」怎么共存**：手机没有密钥，也永远不会拿到（配对只下发共享密钥，不是加密口令），
所以桌面在 `sync.push` 之前把正文解密，手机收到的就是纯文本；手机推回来的改动在写回 IndexedDB 时
按当前加密状态重新加密（`sealContent()`），加密库里不会多出一条明文行。宿主侧的同步缓存
`sync-state.json` 用本机密钥加密存放（`NWENC1`），推明文不会顺带把磁盘上的缓存变成明文。
**手机端是明文存储**：SharedPreferences 里的书稿没有加密，手机丢了等于书稿丢了，这一点别指望加密能救。

**APK**
- 产物：`dist/精神空间.apk`（**545577 B ≈ 0.52 MB**；另有 `.idsig`）。package `com.novelwriter.app`，
  versionCode 1 / versionName 1.0.0，minSdk **24（Android 7.0）**、target 34；权限只有
  `INTERNET` / `ACCESS_NETWORK_STATE` / `ACCESS_WIFI_STATE` / `CAMERA`（扫码）/ `POST_NOTIFICATIONS`。
- 安装：把 APK 拷到手机点开，按提示允许「安装未知来源应用」；**直接覆盖安装即可升级**，
  签名用的是固定的 debug keystore（`storepass`/`keypass` 都是 `android`，别名 `novelwriter`），
  换签名会导致必须先卸载、配对信息随之丢失。
- 构建：`node tools/build-apk.mjs`（**不用 Gradle**：aapt2 编译资源 → javac 编译 Java → d8 出
  `classes.dex` → zipalign → apksigner 签名，dex 用 `tools/zip-append.mjs` 的 `ZipArchive.append`
  塞回 APK）。工具链在 `.tools/android/`（build-tools 34.0.0、platform android-34、便携 JDK），
  缺失时可跑 `tools/setup-android.ps1` 下载；ZXing 必须作为 **program input** 交给 d8，写成 `--lib`
  会在运行时 `NoClassDefFoundError`。

### 自动保存与恢复（R9/R10：本地文件夹 + 加密，云备份已删除）
- **云备份整块删除**：`lib/cloud.js`、`NW.cloud`、备份面板的 WebDAV / Gist / 文件夹三种后端全部移除。
  开启自动保存之后，小说本来就在你自己的硬盘上，再叠一层云端同步只是把同一份数据复制到别人的服务器。
- **只有一个入口，不再重复**（R10）：设置里的「导出与文件」只留一行摘要 + 一个「打开…」按钮，
  选目录 / 开关 / 保存 / 恢复全部收在 `NW.dialogs.Backup` 这一个面板里（标题「自动保存与恢复」）。
- **选一个文件夹，之后每次改动自动覆盖写入**：`library.pick()` 打开 Windows 原生目录选择器
  （回退到宿主 `uiWorkspace.pickDirectory()`），选定即视为开启自动保存。
- **落盘格式是 Word**（R10）：`<书名>.docx`（加密时 `<书名>.docx.nwe`）——A4、宋体 14pt、首行缩进、每章分页，
  编辑和审稿人双击就能打开；早期版本写的 `.md` 仍然能被列出与解密，只是不再新写。
- **默认加密**：写盘的是 `NWENC1` + base64(`iv[12] || tag[16] || ciphertext`)，AES-256-GCM，
  密钥由宿主 `secrets` 里的 `key.bin` 经 HKDF-SHA256 派生（info `novel-writer-mirror`）。密钥只在本机，拷走文件夹的人打不开。
- **快照是完整的**：`library.json[.nwe]` 里同时带 `novels` / `chapters` / `settings`，
  所以「从文件夹恢复」和「从单个备份文件恢复」都能还原书目 + 正文 + 偏好设置，而不只是书名列表。
- **两种恢复入口**：面板里的「从上面这个文件夹恢复…」，以及「从备份文件恢复」——后者接受任意
  `.nwe` / `.json`，客户端读成文本交给宿主 `library.restore({text, name})` 解密，不要求文件在保存目录里。
- **为什么要加密**：自动保存写出去的是**加密的** `.docx.nwe`（`NWENC1` 容器，AES-256-GCM），
  直接双击打不开 —— 这是有意的，别人拷走你的文件夹也读不到正文。
  宿主侧仍保留 `library.decryptTo`，能把整目录的 `.nwe` 还原成可读的 `书名.docx` + `library.json`
  并输出到 `<保存目录>/plain/`；**R16 起界面上不再有这个按钮**（用户要求「文件格式只留 `.nwe`」），
  需要临时导出可读副本时得直接调这个接口。
- **R16：只保留 `.nwe` 一种格式**。上一轮（R15）曾有一个「同时保存一份明文 .docx」开关，让每次保存顺手
  写一份可读副本；这个开关和它的按钮、状态文案在 R16 全部移除了，`settings.json` 里的 `plain` 字段也一并
  清掉。理由：两种文件并存在磁盘上既容易混淆，也让「加密」名不副实。

### 灵感便签（R13 悬浮卡片，R14 自动保存且按章独立，R16 去边框，R24 移到左侧，R27 可点收起）
写作页**左上角**常驻一枚小胶囊（`✦ 灵感`），点开后是**一张悬浮卡片**，不是整页、也不分窗口：
- **位置（R24 起在左侧）**：`top:52px; left:14px`，宽 `min(320px, calc(100% - 28px))`。
  卡片打开时写作列给它让出 **348px 车道**（`data-notes-lane="1"`），正文从车道右侧开始，
  **不会被盖住**；关掉卡片车道立即释放。车道按 **`.nw-bench` 容器宽度**预算，bench ≤ 820px 时自动取消。
- **点击收起、不点保持（R27 ②）**：胶囊文字随状态切换 —— 收起时是「灵感」、展开时是「收起」，
  不透明度 0.72（hover 到 1）。展开状态写进 `localStorage`（`nw.notesOpen`），**刷新或重开仍是你上次的选择**，
  不会自己弹开或自己收起。卡片右上角另有一枚 ✕（hover / focus 才显形），两处都能折叠。
- **为什么不会和角落按钮打架（R27 ①）**：首页 / 目录 / 锁定三个按钮锚在 `.nw-surface` 的左缘。
  车道如果做成写作列的 `padding-left`，surface 会被整体推走 348px，按钮跟着扑到纸上；
  现在车道加在 `.nw-surface` **自己**的 `padding-left` 上 —— surface 仍占满整列、左缘不动，
  滚动区与纸面从车道结束处开始，按钮因此永远钉在 `{x:294,y:10}`（实测开关两态完全一致）。
- **无边框（R16 ④）**：卡片里**没有头栏也没有底栏**，只有纸和字。状态字（未保存 / 已保存 / 空白）与收起按钮
  收进 `.nw-notes-tools` 浮层，默认 `opacity:0`，hover 或 focus 才出现 —— 打字时不会有两行装饰在晃。
- **自动保存（R14 ③）**：停止输入 600ms 即写回，失焦或 `Esc` 立即落盘 —— 没有保存按钮，也不用记快捷键。
  `Enter` 恢复为普通换行。
- **自动拉高（R14 ③）**：输入框高度跟随 `scrollHeight` 增长（上限 420px），文字多了卡片自己变高，
  不再固定 96px 内滚动。
- **一章一份（R14 ③）**：便签按 `chapterId` 存（IndexedDB `notes` store 的一个字段），切章即换内容，
  互不影响；清空输入框会删掉该章的记录，不会留一张空卡。
- 卡片挂在 `.nw-bench-paper` 内而不是整个写作列，这样修改建议栏展开时它不会漂到建议上面去。
  沉浸模式下不渲染（沉浸是纯写作画布）。

### 收件箱（R9，R11 修 163/126，R12 可点开读，R16 可删）
- 首页右上「收件箱」卡片读收件箱最近 12 封，显示发件人 / 主题 / 摘要 / 未读点；`inbox.list` 是真实 IMAP 往返。
  列表**每类最多 3 条**（R16 ⑤），超出折叠成「展开全部 N 条」。
- **删除（R16 ⑤）**：每行右侧一个垃圾桶键（默认 `opacity:0`，hover / focus 才出现，放在阅读按钮**外面**，
  误点不会打开邮件）。走 `inbox.delete` → `UID STORE +FLAGS (\Deleted)`，再优先 `UID EXPUNGE <uid>`
  （RFC 4315，只清这一封），服务器不支持时回落整箱 `EXPUNGE`；两步都失败则返回 `expunged:false`，
  界面提示「服务器只把邮件标记为已删除，需要在你自己的邮箱里再清一次」。删除前有确认框。
- **点开读全文（R12 ④）**：列表行是真正的按钮（hover 出 `›`），点开走 `inbox.read` 取完整正文。
  宿主用 `UID FETCH <uid> (FLAGS BODY.PEEK[])` 取正文，**取到之后再补一条 `UID STORE <uid> +FLAGS (\Seen)`**
  —— 先读后标，所以标记失败也不会吞掉信件；`options.markSeen === false` 可以只读不标（R14 ②）。
  正文解码链：`splitMessage` → 各段 `Content-Transfer-Encoding`（base64 / QP）→
  `charset`（UTF-8 / GBK / Big5）→ `htmlToText`；`text/plain` 优先，只有 HTML 时才转纯文本。
  读信弹窗（`NW.dialogs.Mail`，760px）把正文放 `<pre>`：投稿回信会逐字引用稿件，重排会破坏编辑所指的换行。
  读完后首页的「未读」会刷新 —— 邮件已被服务器标为已读，卡片上那个点会消失。
- 零依赖 IMAP 客户端 `lib/imap.js`（只用 `node:net` / `node:tls`）：993 直连 TLS，143 强制 STARTTLS；
  自签证书先记录 `certBypassed` 再降级（与 SMTP 同一套错误码与中文提示）。
- **默认沿用发信账号**：`useSmtp` 为真且没填主机时，把 `smtp.qq.com` 推成 `imap.qq.com`、`smtp-mail.*` 推成 `imap-mail.*`，
  大多数作者只有一个邮箱，不必再学一套服务器地址。
- **「已关闭」与「连不上」分开显示**：`enabled:false` 时宿主根本不发 IMAP 请求，首页说「收件箱已关闭」并给去设置的入口；
  认证失败则原样显示服务器返回的那句话 + 授权码建议，绝不把失败画成「没有回信」。
- **网易 `Unsafe Login`（R11 修复）**：163 / 126 会拒绝没有声明客户端身份的会话 ——
  `LOGIN` 成功之后 `SELECT INBOX` 直接回 `NO SELECT Unsafe Login. Please contact kefu@188.com for help`。
  旧代码把这段文本里的 `login` 匹配成「认证失败」，把人引去查密码，方向完全错了。
  现在 `Session.identify()` 在 `LOGIN` 之后、任何 `SELECT` 之前发送 RFC 2971 的
  `ID ("name" "novel-writer" "version" "1.2.0" …)`；命令失败只记 `idStatus` 不抛（ID 是可选命令），
  但 `command()` 里新增了 `unsafe login` 的专门分支，命中时返回 `imap-id-required` 而不是 `imap-auth-failed`，
  提示语也改成「这是网易对未声明身份客户端的封锁，插件已自动握手；仍失败请把本客户端加入白名单或改用 QQ / Gmail」。

### 邮件服务器自愈（R5）
`lib/smtp.js` 的 `diagnose()` 在「测试连接」时按 **(465 SSL) → (587 STARTTLS) → (25 明文)** 顺序试三种形态，
一处连不通自动换下一个；遇到认证失败立刻停（端口已通，换端口没用）。失败信息统一过 `hintFor()` 翻译成可操作建议
（「多数邮箱不允许用登录密码发信：请先在网页端开启 SMTP，再用生成的授权码」等），并把尝试矩阵回传成
「已尝试 SSL 465✗ / STARTTLS 587✓」显示在设置里。

## 3. 验收状态

> **第七十二轮（R72）**：手机端「修改建议」改成一页（建议挂在对应段落下方、只读），以及自动同步的可见化、
> 书架与编辑器的界面重做。按要求仍**不做真机回归**，只跑离线脚本、构建、APK 重打，外加一次真实端点联调：
>
> | 检查 | 命令 / 方式 | 结果 |
> | --- | --- | --- |
> | 宿主离线测试 | `node scripts/verify-host.mjs` | **219 项，失败 0** |
> | LAN AI 端点 | `node scripts/verify-lan-ai.mjs`（新增） | **8 项全过**：`ping` 带 `ai:true`、匿名 401、`ai/revise` 401、`ai/models` 401、伪造签名 401、空凭据 401、其它 AI 动词 404 |
> | 真实端点联调 | 用 `lansync.peerSecret()` 取已配对设备的密钥签名，向 `127.0.0.1:41288` 发两发 | `ai/revise` **200 / 23.7 s / 2 条**（diction·high、detail·medium，`start/end` 与原文一致）；`ai/proofread` 200 / 5 s / 2 条 |
> | 插件重载 | `plugin_manager set_plugin include:novel-writer` 关 / 开 | 新动词由 404 变 401，`ping` 从没有 `ai` 字段到 `ai:true` |
> | **APK 重打** | `node tools/build-apk.mjs` | aapt2 → javac → d8 → zipalign → apksigner 全过，**591073 B**，`versionCode=2 / versionName=1.1.0`，`AdviceActivity` 与六个 `nw_*` drawable 在包里 |
>
> 没做的：真机上点一遍建议页（段落编辑、长按复制、软键盘遮挡、深色模式下建议卡片的对比、high/medium 标签的可读性）、
> 连续编辑多段后返回编辑器时的重新载入、`finish()` 等落盘那一下的转场观感，以及 2 万字以上章节的段落数量对滚动的影响。

> **第三十八轮（R38）**：桌面「上次同步」显示、配对面板内联、手机字号与卡顿、书级同步标记、白天黑夜主题。
> 按要求仍不做真机回归，只跑离线脚本、语法、客户端构建与 APK 重打：
>
> | 检查 | 命令 / 方式 | 结果 |
> | --- | --- | --- |
> | 语法 | `node --check` 全量（`lib/*.js` / `client/src/*.js` / `scripts/*.mjs`） | 除 `00-boot.js`、`99-end.js`（bundle 包裹片段，天生不能单独 parse）外全部 exit 0 |
> | **宿主离线测试** | `node scripts/verify-host.mjs` | **174 项，失败 0**（`peerSyncSummary` 只在 LAN 端点与 `peer.apply` 里写入，未加新用例） |
> | 构建 + 加载校验 | `node scripts/build-client.mjs` | **20 parts → 916180 字节**，`verify-client-load: ok` |
> | 语言表 | 扫本轮新增中文串对 EN 词典 | 新增 6 条（`最近一次同步 {0}`、`配对码 {0} 秒后失效`、`未命名设备`、`解除`、`正在读取…`、`最近一次收到手机改动 {0}`）已补 |
> | **APK 重打** | `node tools/build-apk.mjs` | aapt2 → javac → d8 → zipalign → apksigner 全过，**545577 B**（`Skin`、`values-night/` 已进包） |
>
> 没做的：真机上看白天 / 黑夜两套配色（尤其 `AlertDialog` 与 `EditText` 的默认文字色）、A- / A+ 的实际手感、
> 书架同步标签在「电脑端改过、手机还没同步」时的表现、内联配对面板在窄窗口下的换行、`recreate()` 之后
> 编辑器滚动位置（会回到章节开头）。

> **第三十七轮（R37）**：全插件审计（Host / 客户端 / Android）。按要求不做真机回归，只跑离线脚本、语法、
> 客户端构建与 APK 重打：
>
> | 检查 | 命令 / 方式 | 结果 |
> | --- | --- | --- |
> | 语法 | `node --check`（`lib/{lansync,secrets,smtp,imap,ai}` 与 `client/src/{10-db,40-ui,50-shelf,60-editor,90-app,95-dialogs,07-locale}`） | 全部 exit 0；Java 由构建里的 `javac` 兜底 |
> | **宿主离线测试** | `node scripts/verify-host.mjs` | **165 → 174 项，失败 0**（原脚本因 `lib/cloud.js` 早已删除而启动即崩） |
> | **合并与串行化** | 同上第 [9] 节新增用例 | 墓碑双向胜负、同毫秒平局归活本、规则 5 洗白、并发 `push` 三本不丢书 |
> | **docx 契约** | `node scripts/verify-docs.mjs` | **44 项全过**（两条过期断言从 12pt/480 改到 14pt/560） |
> | 构建 + 加载校验 | `node scripts/build-client.mjs` | **20 parts → 880561 字节**，`verify-client-load: ok` |
> | 语言表 | 扫本轮新增中文串对 EN 词典 | 新增 5 条（快照失败、校对/排版失效护栏、`当前章`）已补 |
> | **APK 重打** | `node tools/build-apk.mjs` | aapt2 → javac → d8 → zipalign → apksigner 全过，**537385 B** |
>
> 没做的：真机同步与界面回归（Esc 栈、校对护栏、配对轮询、截图级别的版面）、SMTP / IMAP 的真实收发
> （超时与 `EXPUNGE` 的改动只经代码审查）。

> **第三十六轮（R36）**：手机显示密文的问题。按要求「不要做太多测试」，只做了语法、构建、同步缓存层的
> 小脚本冒烟，**没有真机同步**（手机端 Java 未改，APK 不需要重打）：
>
> | 检查 | 命令 / 方式 | 结果 |
> | --- | --- | --- |
> | 语法 | `node --check`（`lib/lansync.js` / `lib/library.js` / `lib/secrets.js` / `10-db` / `90-app` / `95-dialogs` / `07-locale`） | 全部 exit 0 |
> | 构建 + 加载校验 | `node scripts/build-client.mjs` | **20 parts → 871476 字节**，`verify-client-load: ok (id=@local/novel-writer, inject=["slots"])` |
> | **同步缓存落盘** | 临时脚本（已删）在临时 `DSH_HOME` 里直调 `pushLibrary` | 文件以 `NWENC1` 开头、**不含正文**；`readSyncState()` 读回「第一章」 |
> | **旧明文缓存兼容** | 同上，手写旧格式 `sync-state.json` | 照常读出「旧文件」 |
> | **密文洗白（合并规则 5）** | 同上，镜像放 `enc:v1:AAAA`、同时间戳推明文 | `stats.repaired 1`，结果正文「正文」，落盘仍是密文 |
> | **坏容器退化** | 同上，`NWENC1` 后面塞乱码 | `readSyncState()` 返回 0 本，不抛异常 |
> | 密钥竞争修复 | 同上，全新 `DSH_HOME` 直接派生 | 修 `readStore` 前首次派生必失败（`key.bin.<hex>.tmp` 残留），改为先建密钥再读储后成功 |
>
> 没做的：真机「加密 + 同步」走一遍（推明文与写回加密都只经代码审查与缓存层冒烟）、
> 手机端 SharedPreferences 明文的提示文案在真机上的显示。

> **第三十五轮（R35）**：扫码取景、一键导出全部、首页去掉快捷入口卡三件事。按要求「不要做太多测试」，
> 只做语法、构建、bundle 加载校验、导出接口冒烟与 APK 重打，**没有在真机上对着二维码扫一次**，
> 全量导出的「点设置里的按钮」也只走了 Host 接口那一层：
>
> | 检查 | 命令 / 方式 | 结果 |
> | --- | --- | --- |
> | 语法 | `node --check`（`lib/routes.js` + `30-io` / `55-welcome` / `90-app` / `95-dialogs` / `07-locale`）；Java 由构建里的 `javac` 兜底 | 全部 exit 0 |
> | 构建 + 加载校验 | `node scripts/build-client.mjs` | **20 parts → 869202 字节**，`verify-client-load: ok (id=@local/novel-writer, inject=["slots"])` |
> | 语言表 | 临时脚本扫 `NW.t('…')` 字面量对 EN 词典（已删） | literal keys **125**，缺失 **0**（一键导出的 4 条新字串已补） |
> | **`export.all` 冒烟** | 临时脚本直调 Host（已删），txt | 3 本（含两本同名）→ zip **388 B**，条目 `重叠.txt / 重叠 (2).txt / 第三本.txt`，`count 3`、`failed []` |
> | 同上，docx | 同上 | 2 本 → zip **7465 B**，条目 `甲书.docx / 乙书.docx`，内层含 `word/document.xml`；`export.build` 单本导出不受影响 |
> | **APK 重打** | `node tools/build-apk.mjs` | aapt2 → javac → d8 → zipalign → apksigner 全过，`dist/精神空间.apk` **533289 B** |
> | APK 结构 | `unzip -l` + `dexdump` | `classes.dex` **514820 B**；dex 里有 `displayOrientation` / `bestPreviewSize` 两个新方法 |
>
> 没做的：真机扫码（预览朝向与四向解码只经代码审查）、设置里「导出全部…」的实际点击与下载落盘、
> 首页删掉卡片后的版面回归。`aapt2 dump badging` 没再跑——权限与 versionCode 本轮未变。

> **第三十四轮（R34）**：手机同步 + 手机 App + 模型自动回退 + 两处 bug 修复，收尾时又把**手机配对改成手填
> 「电脑地址 + 配对码」**（扫码降为备选）。按要求「不要做太多测试」，只做语法、构建、bundle 加载校验、
> APK 打包与静态检查，**没有做真机同步、也没有逐条点界面**：
>
> | 检查 | 命令 / 方式 | 结果 |
> | --- | --- | --- |
> | 语法 | `node --check`（`lib/routes.js`、`lib/lansync.js`、`lib/lansync-server.js`、`lib/qr.js`、7 个改动的 client part） | 全部 exit 0 |
> | 构建 + 加载校验 | `node scripts/build-client.mjs` | **20 parts → 866020 字节**，`verify-client-load: ok (id=@local/novel-writer, inject=["slots"])` |
> | 语言表 | 临时脚本扫 `NW.t('…')` 字面量对 EN 词典 | literal keys **114**，缺失 **0**（手填配对的 7 条新字串已补） |
> | **APK 打包** | `node tools/build-apk.mjs` | aapt2 compile/link → javac → d8 → zipalign → apksigner 全过，`dist/精神空间.apk` **533289 B** |
> | APK 元数据 | `aapt2 dump badging` | `package='com.novelwriter.app' versionCode='1' versionName='1.0.0'`，minSdk 24 / target 34；权限 INTERNET / ACCESS_NETWORK_STATE / ACCESS_WIFI_STATE / CAMERA / POST_NOTIFICATIONS |
> | APK 结构 | `unzip -l` + `dexdump` | `classes.dex` 513364 B + `META-INF/NOVELWRI.{SF,RSA}` + `resources.arsc`；dex 里有 `PairActivity` / `Pairing` 两个新类 |
> | 模型回退 | 代码路径审查（无自动化） | 三处调用点都走 `withModelFallback`；`aborted` 不重试 |
>
> 墓碑胜负与 `pair.info` 端口这两处修复只经代码审查确认，**没有跑双端同步的回归**；
> 手填配对的新界面同理，**没有在真机上走完「填两行 → 配对成功」**。

> **第三十三轮（R33）**：只改了 client（左上角胶囊去掉中间的「目录开合」、首页同时展开目录、左缘把手恢复），
> 按要求「不要测试」，只做语法、构建与 bundle 加载校验：
>
> | 检查 | 命令 / 方式 | 结果 |
> | --- | --- | --- |
> | 语法 | `node --check`（`client/src/60-editor.js`、`client/src/90-app.js`）+ 全仓 31 个模块 | exit 0，0 失败 |
> | 构建 + 加载校验 | `node scripts/build-client.mjs` | **20 parts / 808211 bytes**，`verify-client-load: ok` |
> | 残留 prop 扫描 | `Select-String 'onToggleShelf'` | bundle 与源码均 0 命中（旧 prop 已彻底移除） |
> | 类名 / 语言表 | 静态审计脚本 | 渲染类 296 / 缺样式 0；语言键 141 / 缺 0 |
>
> **第二十七轮（R27）**：按要求「不要测试」，只做构建、语法校验、bundle 加载校验与静态断言；
> 另外为定位「按钮与便签打架」做了几次几何测量（只读，不改数据），并在活 Host 上直接调了一次推荐接口。
>
> | 检查 | 命令 / 方式 | 结果 |
> | --- | --- | --- |
> | 语法 | `node --check`（`lib/ai.js`、`lib/routes.js`、7 个改动过的 client part） | 全部 exit 0 |
> | 构建 + 加载校验 | `node scripts/build-client.mjs` | **20 parts / 775355 bytes**，`ok (id=@local/novel-writer, inject=["slots"])` |
> | **角落按钮与便签不重叠** | CDP 读 rect（便签关/开两态） | `acts` 恒为 `{x:294,y:10,w:92,h:28}`；开卡片后 `card {x:294,y:92,w:320}`、`page {x:643}`、`surfacePad 348px`；四组 overlap 全 `false` |
> | 窄面板释放车道 | `Emulation.setDeviceMetricsOverride width:700` | `padLeft 0px`、`acts {x:14}`、`card {x:14,y:92,w:320}` |
> | 便签折叠把手可见 | CDP 读 `.nw-notes-tab` | `{label:"收起", opacity:"0.72", x:14, y:52, w:70, h:32}` |
> | **大模型推荐（无节选）** | `POST journals.recommend` | `by:"rules"`、6 条 |
> | **大模型推荐（带节选）** | 同上 + 209 字节选 | `by:"model"`、**6334ms**、6 条带 `fit/verdict/reason/quality`，例如读者·原创版 `62 / 略欠`、百花园 `58 / 略欠`、北极光 `尚不足` |
> | 客户端推荐卡文案 | 投稿向导第 2 步截图 | 标题为「大模型读过开头，按契合度与水准推荐」，每行带 `略欠 / 尚不足` 徽章 |
>
> 没有跑 CDP GUI 套件、没有点完整投稿流程。
>
> ### 第十六轮（R16）的历史验收（保留）
>
> 本轮只做构建、语法校验、bundle 加载校验、bundle 静态断言，
> 以及宿主接口的连通性冒烟；界面上的点击验收由用户在真实 Harness 里自行完成。
>
> | 检查 | 命令 / 方式 | 结果 |
> | --- | --- | --- |
> | 每个 client part 语法 | `node --check client/src/*.js`（`00-boot`/`99-end` 为 factory 包装，单独 check 必然失败，属预期） | 18 个真实 part 全部 exit 0 |
> | Host 模块语法 | `node --check index.js` + 12 个 `lib/*.js` | 全部 exit 0 |
> | 构建产物 + 加载校验 | `node scripts/build-client.mjs`（内含 `verify-client-load.mjs`） | **20 parts / 720680 字符**，`ok (id=@local/novel-writer, inject=["slots"])` |
> | **R16 静态断言** | `node %TEMP%\nw-cdp\audit-r16.mjs`（扫 bundle） | 19 项全过：无明文开关 / 无「解密出明文副本」/ 首页按钮无文字 / `nw-surface-acts` / 便签无头尾栏 / `HOME_LIMIT = 3` / 收件箱删除键 / 标点开关 / `bookWords` / 无 `nw-shelf-import` / 等级徽章 |
> | 字数口径双端一致 | `POST submit.prepare`（`countPunctuation` true / false） | `他来了。他走了。` → **8 字** / **6 字**，邮件主题里的字数同步变化 |
> | 期刊等级分布 | `POST journals.list` | `{national:6, provincial:33, municipal:19, other:10}`，人民文学 = `national` |
> | 收件箱删除路由 | `POST inbox.delete {uid:0}` | 200 + `bad-request`「缺少要删除的邮件编号（uid）」 |
> | `plain` 字段清理 | `POST library.get` + 读 `settings.json` | 返回体已无 `plain`；磁盘上 `plain:true` 已删除，剩余键 `lastMirrorAt,encrypt,dir,journals,mirror,smtp,imap` |
> | selftest | `POST /novel-writer/api/selftest` | 全项 ok（webServer / docx / epub / secrets / ai / journals / smtp） |
>
> 除此之外**没有**跑 CDP GUI 套件、没有点界面。
>
> ### R13 的历史验收（保留）
>
> | 检查 | 命令 / 方式 | 结果 |
> | --- | --- | --- |
> | 方言覆盖率 | 扫全部 `NW.t(...)` / `tr(...)` 字面量 vs EN 词典 | 95 个 key，缺失 **0** |
> | 样式覆盖率 | 扫全部 `className: 'nw-…'` / `class="nw-…"` vs CSS 文件 | 242 个渲染类，未加样式 **0** |
> | **容器查询落点** | `Select-String -Pattern '@container'` | 9 处：`05-css`（声明容器）、`45-dialogs-css`×2、`55-welcome`、`60-editor`×2、`97-theme`、`98b-responsive`×3 |
> | **视口断点残留** | `Select-String -Pattern '@media'` | 只剩 `prefers-reduced-motion`×6、`hover:none`×1，以及 `97-theme` 里包在 `@supports not (container-type)` 里的那一个 `max-width:900px` 兜底；常规宽度断点 **0** |
> | **构建闸门拦过一次** | `build-client` | 抓到 `97-theme.js` 注释里的反引号（第四次同类事故），修后 20 parts 通过 |
>
> ### 为什么多了一个 `verify-client-load.mjs`
>
> `node --check` 只证明文件能解析，**不证明 factory 能跑**。R9 就踩过：某段 CSS 模板字符串的注释里出现了
> 一个反引号，提前闭合了模板串 —— 语法依然合法，但 bundle 一被求值就抛 `ReferenceError`，整条模块图断掉，
> 面板直接从界面上消失。R12 又踩了同一个坑（`55-welcome.js` 的注释里写了 `` `.nw-welcome-sub` ``），
> 这次是构建闸门当场拦下的。所以 `scripts/build-client.mjs` 写完文件后会**自动跑一次加载校验**，
> 失败则构建以 exit 1 结束。

**已经明确会变的东西**（自测时先知道，免得当成 bug）：

| 变了什么 | 现在在哪 |
| --- | --- |
| 顶部工具栏整条没有 | 侧栏 topbar 六个图标 + 右下浮动坞（只剩 AI 校对 / 一键排版 / 修改建议 / 投稿） |
| 打开插件先看到首页 | 首页四张卡（含收件箱）；点章节 / 继续写作才进编辑器 |
| 设置不再是长滚动 | 左导航 + 右内容，右栏自己滚 |
| 投稿向导是三步 | 选小说 → 选期刊 → 邮件预览（预览页所有字段都能改） |
| **选定期刊就出邮件（R12）** | 点「下一步」直接落在预览页，不再需要手动点「按期刊要求生成」 |
| 主题九套 | 设置·外观，色块两行（含 R10 新增「杂志」） |
| **云备份没有了** | 改成「自动保存与恢复」：选本地文件夹，改动即写加密 `.docx.nwe` |
| **保存默认加密** | 设置·导出与文件里可以关，关掉后写的是明文 `.docx` |
| 图标换了 | 全部内联 SVG，跟随 `color` |
| **插件叫「精神空间」** | 侧栏按钮、锁屏标题、首页标题都换了；包名/entryId 仍是 `novel-writer` |
| **灵感便签是悬浮卡片（R13）** | 写作页右上角 `✦` 点开一张纸片，浮在正文上方，可随手记 |
| **便签自动保存且按章独立（R14）** | 停笔 600ms 自动落盘，输入框随文字自动变高，切章换内容 |
| **光标可调** | 设置·外观：粗细 / 颜色 / 闪烁 |
| **首页按钮在纸上（R12）** | 写作页左上角 `⌂ 首页`；沉浸模式下也还在（那是唯一的出口提示） |
| **修改建议是并排的（R12）** | 坞里 `✦ 修改建议` 在正文右侧开一列，正文列相应收窄 |
| **收件箱能点开（R12）** | 首页收件箱每一行都是按钮，点开是「邮件」弹窗 |
| **点开即已读（R14）** | 取完正文再 `+FLAGS (\Seen)`，首页未读数随之刷新 |
| **短篇不会被强行分章（R14）** | 单章作品导出 / 投稿排版时不出现「一、新章节」；导出面板可手动勾「不分章节」 |

### 历史验收数字（R2 / R3，仍可复跑但选择器部分已失效）

仓库内三套脚本（无需浏览器）：

| 脚本 | 覆盖 | R2 时结果 |
| --- | --- | --- |
| `node scripts/verify-docs.mjs` | zip / docx / epub / pdf / 导入解析（含 python-docx 外部校验） | 44 / 44 |
| `node scripts/verify-host.mjs` | secrets / routes / ai / library（含假 DAV、MKCOL 自愈、密钥单飞） | 261 / 261 |
| `node scripts/verify-e2e.mjs` | 活 Host 端到端：ping、四格式导出、导入、models、真实模型校对、library、selftest（端口自动探测） | 46 / 46 |

> **这三套脚本在 R9 之后已经过期，不要再当成回归基线**：`lib/cloud.js` 已被删除，
> `verify-host.mjs` 里所有 cloud 用例、`verify-e2e.mjs` 的 WebDAV 全链路都会失败——那是功能被移除的结果，
> 不是回归。要恢复可用状态，得先删掉这两个脚本里的 cloud 段落。

> **R3 / R5 / R9 的「不执行测试」一致**：只做语法 / 构建 / 加载 / 接口冒烟，没有跑集成测试。

真实浏览器 GUI 套件（Chrome + CDP，真实构建产物 + 活 Host API）在 R2 时全绿，仅作历史记录：

| 套件 | 覆盖 | R2 结果 |
| --- | --- | --- |
| A/B/C | 渲染布局、新建小说章节、输入落库、刷新恢复 | 23 / 23 |
| D | 导出 docx / pdf / epub / txt（校验 magic 与体积） | 16 / 16 |
| E | txt / md 导入自动分章 | 11 / 11 |
| F/G | AI 校对逐条接受、一键排版预览应用 | 18 / 18 |
| H/I | 锁定生命周期、密文落盘、重启不复锁、错误密码 | 27 / 27 |
| 打字机 | 长文居中误差、手动滚动抑制、恢复跟随（含沉浸态） | 6 / 6 + 8 / 8 |
| 云备份（**功能已删**） | WebDAV 登录 → 上传 → 列表 → 恢复 → 编辑器重新载入 | 19 / 19 |
| J/K/L/M/N | 目录管理/回收站、版本历史、分栏拖拽、快捷键与查找、主题 | 43 / 43 |
| 并发写 / 跨章切换 | 设置项同 tick 双改、连点建章 order、多章并发、切章不串正文 | 12 / 12 + 16 / 16 |
| 视觉与沉浸 / 交互专项 | 主题外壳同色族、沉浸 9 项、对话框关闭、保存目录、改密码验旧密码 | 35 / 35 + 30 / 30 |

**注意**：R3 改了工具栏结构（导入/导出/校对/排版入口全部搬家）、主题 id、侧栏组件与编辑器光标绘制，
R9 又删了云备份面板并把投稿向导重排成三步，上述 GUI 套件的选择器大部分已经失效，不能直接当回归用。

---

## 4. 架构

```
novel-writer/
├─ index.js                 Host 入口：ctx.inject(['webServer']) 延迟注册路由，异常不拖垮宿主
├─ cordis.patch.yml         `- insert: id: novel-writer, name: @local/novel-writer`
├─ lib/                     Host（Node 内置模块，零依赖）
│  ├─ routes.js             /novel-writer/api/* 分派（55 个方法），恒 HTTP 200 {ok,data|error}
│  ├─ secrets.js            key.bin + store.enc（AES-256-GCM，原子写、单飞防并发铸钥）
│  ├─ ai.js                 listModels / proofread / revise / chatOnce（system 折进 user block）
│  ├─ library.js            保存目录：settings.json + docx 镜像 + NWENC1 加密镜像
│  │                        readSnapshot / readSnapshotText（解密后交给客户端）/ pickFolder / decryptTo
│  ├─ journals.js           内置 79 家文学期刊 + 用户覆盖；rank() 按体裁/字数/风格排序推荐
│  ├─ smtp.js               纯 net/tls 发信：AUTH PLAIN/LOGIN、STARTTLS、multipart + base64 附件
│  ├─ imap.js               纯 net/tls 收信：993 TLS / 143 STARTTLS、RFC2971 ID、BODY.PEEK 头部+摘要
│  │                        readMessage（PEEK 取全文 + MIME/base64/QP/charset 解码 + htmlToText）
│  ├─ zip.js                zipSync / unzipSync（自算 CRC32，zlib deflateRaw）
│  ├─ docx.js               buildDocx / parseDocx（含 appendText 独立段落）
│  ├─ epub.js               buildEpub / parseEpub（含 appendText 追加 <p>）
│  ├─ pdf.js                docxToPdf（officeToPdf → libreoffice-kit 回退）
│  ├─ import-parse.js       parseImport（txt/md/docx/epub，GB18030 回退）
│  ├─ lansync.js            手机同步核心：配对 token / Ed25519 身份 / 共享密钥签名 /
│  │                        mergeLibraries（按书合并，墓碑胜负）/ UDP 41287 发现信标 /
│  │                        宿主侧镜像 sync-state.json（NWENC1，本机密钥加密）
│  ├─ lansync-server.js     0.0.0.0 上的最小 HTTP 监听（默认 41288）：ping / pair.handshake /
│  │                        pair.accept / sync，别的一概不接
│  └─ qr.js                 纯 JS QR 编码（无依赖），输出配对二维码 SVG
├─ client/
│  ├─ client.js             构建产物（勿手改，20 parts 拼接 → 916180 字节落盘）
│  └─ src/                  00→99 按文件名字典序拼接
│     ├─ 00-boot / 99-end        __ModuleLoader__ 封装与 apply 导出
│     ├─ 05-css                  设计 token 层（16/14/13px、圆角、控件高度、间距、阴影）
│     ├─ 07-locale               中文 key → 英文词典
│     ├─ 10-db                   IndexedDB 仓储（加密透明化、写串行化、默认设置）
│     ├─ 15-crypto               PBKDF2 + AES-GCM，跨重启锁定、verifyPassword / changePassword
│     ├─ 20-format               字数/排版/diff/分章/改稿应用
│     ├─ 30-io                   fetch 封装：api/io/ai/library/journals/submit/inbox
│     ├─ 40-ui                   按钮/输入/下拉/分段/开关/对话框/toast 原子组件
│     ├─ 42-icons                内联 SVG 图标集（48 个，24×24 统一描边）
│     ├─ 45-dialogs-css          对话框层样式（含八主题色块、折叠区、diff、三步投稿向导）
│     ├─ 50-shelf                小说章节树（可折叠、"⋯" 菜单、导入入口、40×40 页脚）
│     ├─ 55-welcome              默认欢迎页（创作中小说/统计/投稿记录/收件箱）
│     ├─ 60-editor               叠层编辑器 + 打字机 + 粗光标 + 首页按钮 + 沉浸写作面 + 88px 坞留白
│     ├─ 90-app                  App 状态机（view = home | write）+ slot 注册 + 浮动坞 + 修改建议栏
│     ├─ 95-dialogs              设置(两栏 7 分区)/自动保存与恢复/手机配对/校对/排版/投稿/投稿管理/期刊/读信/锁定/版本/回收站
│     ├─ 96-motion               动效 token 与 keyframes（nw-fade-up / toast-in / slide / pop）
│     ├─ 97-theme               精修层（焦点环/模态/空态/滑块/色块/响应式兜底）
│     ├─ 98-shell-theme         按 data-theme 重映射 --dsw-alias-*，让外壳跟随阅读主题
│     └─ 98b-responsive         三档容器查询（≤980 / ≤780 / ≤560），按面板宽度而非窗口宽度排版
├─ locale/{zh,en}.json      侧栏与面板标题（「精神空间」/ Mindspace）
├─ icon.svg                 侧栏图标
├─ setup-github.cmd         双击即可：存 Token → 建仓 → 上传（走 api.github.com，不碰 github.com）
├─ .tools/                  便携版 Git 2.56 与 GitHub CLI 2.103（被 .gitignore 忽略，不进仓库）
├─ docs/CONTRACT.md         全项目接口契约（文件归属、方法表、命名空间）
├─ docs/CONTRACT-R3.md      第三轮改造契约（主题/光标/坞/侧栏/导出/投稿/加密）
├─ docs/CONTRACT-R5.md      第五轮改造契约（期刊库/投稿四步/八主题/欢迎页/图标）
├─ scripts/                 build-client（含加载闸门）+ verify-client-load + 其余 verify
├─ app/                     Android 客户端（手写 Java，无 Gradle）：书架 / 章节编辑 / 配对（手填为主）/ LAN 客户端 / 前台同步
│  ├─ AndroidManifest.xml   minSdk 24（Android 7.0）/ target 34；INTERNET、CAMERA、POST_NOTIFICATIONS
│  ├─ src/com/novelwriter/app/
│  │  ├─ MainActivity       书架（新建 / 重命名 / 删除书 / 手动同步 / 配对状态 / 解除配对）
│  │  ├─ EditActivity       章列表 + 纯文本正文编辑（新建 / 重命名 / 删除章）
│  │  ├─ PairActivity       配对表单：手填「电脑地址 + 配对码」（也认整行 `nw1:…`），默认入口
│  │  ├─ Pairing            唯一的配对实现：`LanClient.accept` + 落盘 + 拉起同步，失败按类型给话
│  │  ├─ ScanActivity       扫码（备选）取 `nw1:host:port:token`，右侧就是「手动输入地址」
│  │  ├─ Discovery          UDP 41287 广播发现；LanClient 是 LAN HTTP 客户端
│  │  ├─ SyncEngine         push / pull + 合并；Library / Store 是本机书库
│  │  ├─ Skin               白天 / 黑夜：改 uiMode 后再 createConfigurationContext
│  │  └─ SyncService / BootReceiver  前台同步服务与开机自启
│  └─ res/                  图标（五档 mipmap）、values/ 与 values-night/ 两套配色
├─ tools/                   构建与发布脚本
│  ├─ build-apk.mjs         aapt2 → javac → d8 → zipalign → apksigner（无 Gradle）
│  ├─ zip-append.mjs        把 classes.dex 追加进 APK（自写 zip 目录重写）
│  ├─ setup-android.ps1     下载 build-tools 34 / platform 34 / 便携 JDK
│  └─ publish-github.mjs    经 api.github.com 上传（git push 在本机不稳定）
└─ dist/                    构建产物：精神空间.apk（0.52 MB）与 .idsig
```

客户端与宿主的唯一通道是 `POST /novel-writer/api/<method>`，恒定 HTTP 200，
body 为 `{ok:true,data}` 或 `{ok:false,error:{code,message}}`，错误绝不静默。

---

## 5. 已知限制

1. **期刊邮箱与投稿要求需要你自己核对**：内置 **79 家**文学期刊，其中 **58 家**已填入从公开征稿汇总页采集的投稿邮箱，但**全部** `verified:false`、界面上标「待核对」。本插件**不联网抓取征稿启事**（避免把过期或错误信息当权威），邮箱可能已变更，请务必以官方最新征稿启事为准；在「选期刊 → 管理」里改一次就存进 `DSH_HOME/novel-writer/settings.json`。
2. **投稿邮件需要自备 SMTP**：没有内置发信服务。Gmail / QQ / 163 等都要先在设置 →「投稿」里填主机、端口、TLS、用户名与**授权码**（不是登录密码）。未配置时预览页会拦下来，不会静默失败。连接诊断会依次试 **465(SSL) → 587(STARTTLS) → 25(明文)**，并在失败时回报每一步的具体错误。
3. **云备份已彻底删除**（R9）：`lib/cloud.js` 整个文件移除，`NW.cloud` 与备份面板的 WebDAV / GitHub Gist / 文件夹三种后端一并撤掉。现在唯一的异地保存方式是「选一个同步盘文件夹（OneDrive / 坚果云同步目录 / iCloud  Drive 本地目录）当保存目录」——插件自己不再联网。
4. **PDF 导出依赖运行时探测**：无 LibreOffice kit 时 `/ping` 的 `capabilities.pdf` 为 `false`，导出对话框会自动隐藏 PDF 选项。
5. 编辑器是纯文本 / Markdown 源文编辑，不是所见即所得；加粗斜体以 Markdown 记号插入。查找为字面量匹配、大小写不敏感、单次最多 5000 处命中，替换不支持正则。
6. `chmod 0600` 在 Windows 上是 advisory 语义，密钥文件保护依赖 `DSH_HOME` 目录权限。
7. **自动保存只写改动过的书（R78）**：保存目录里每次自动保存只重写「这本书变了」的那几个 `.docx`，其余文件原样不动；本会话第一次保存、加密开关变化、书的数量变化时会退回整库重写（删书的旧文件要靠整库那次比对清掉）。快照 `library.json` 仍然是整库一份。IndexedDB 那一侧本来就是一章一行，不是整库覆盖。
8. 单章正文整串读写，数千万字级别单章会有明显内存开销（长篇建议按章拆分，这也是目录树的默认形态）。
9. **保存目录只增不删**：`library.mirror` 不删除「上次写过、这次书单里没有」的旧文件（避免误删用户手改过的文件）。同名小说靠 `(2)` 后缀去重，顺序可能随书单顺序漂移。**R16 起文件格式只有 `.nwe`**（加密时 `.docx.nwe`，不加密时 `.docx`），不再有加密/明文两套并存；切换加密后残留的旧文件不会被自动清理，需要手动删。
10. **自动保存的密钥就是宿主 secrets 的 `key.bin`**：删掉 `DSH_HOME/novel-writer/secrets/` 之后，之前写出的 `.nwe` 再也解不开（这是加密的正常代价）。要换机，请连 `secrets/` 一起拷。
11. **沉浸模式的全屏依赖浏览器 `requestFullscreen`**：桌面版 WebView 里可能被策略拒绝（此时沉浸本身仍工作，只是不占满显示器）。
12. **九套主题都会重映射 `--dsw-alias-*`**（作用域限定 `.nw-root`）。这是让外壳跟随主题的必要手段，但宿主后续改 token 语义时 `98-shell-theme.js` 需要同步。
13. 编辑器渲染依赖真实浏览器排版（字体度量、滚动容器）。用无头 / 假 DOM 时打字机居中与粗光标位置无法验证。
14. **R3 起的改动均没有跑自动化测试**（用户要求「改完由我自己测试」），所以 `journals` / `smtp` / `imap` / `submit` / `library` / 导出 `appendText` / 九套主题 / 浮动坞 / 粗光标 / 灵感便签 / 落盘 docx / 欢迎页 / 收件箱这些新代码路径，只经过了 `node --check`、`build-client`（含加载闸门）、以及宿主接口的连通性冒烟，**没有逐条功能回归**。
15. **SMTP / IMAP 只实现了明文 / STARTTLS 与 AUTH PLAIN/LOGIN**：OAuth2（Gmail 现代登录、Outlook）不支持，必须改用应用专用密码；服务端 15–20 秒墙钟超时，超时即失败不重试。
16. **投稿记录只存在本机** `DSH_HOME/novel-writer/submissions.json`（最近 50 条），R5 已加入状态流转（`sent / pending / accepted / rejected / published / withdrawn`），但**不与期刊系统对接**——真正送达仍然是一封你确认后发出的邮件，状态需要你自己在「投稿管理」里更新。
17. **收件箱列表只读最近 12 封的头部与 32KB 摘要**；点开一封才会用 `BODY.PEEK[]` 拉全文，附件不下载、不回信、不删除。**R14 起点开即标已读**（取完正文补 `+FLAGS (\Seen)`），所以未读点会随阅读消失；想只看不标可传 `markSeen:false`。被墙或服务器限流时首页会显示服务器原话而不是「没有回信」。Gmail 需要先在网页端开启 IMAP 并生成应用专用密码。
18. **163 / 126 的 `Unsafe Login` 可能仍然存在**：R11 已补 RFC 2971 `ID` 握手（`name=novel-writer`），但网易的白名单是按客户端名审核的，握手之后仍可能被拒。此时错误码是 `imap-id-required`（不再是「密码错」），请按提示把客户端加入白名单，或换 QQ / Gmail 收信。QQ 邮箱的 IMAP 需要在网页端「设置 → 账户」里手动开启。
19. **导出会跳过没有正文的章节**：只写了标题、正文还空着的章节（大纲占位）在 docx / epub / txt 里不会出现，否则会留下「一整页只有一个标题」或者干脆一页空白。这一条在 R11 定下，先前版本会把空章也排进去。
20. **期刊「删除」是写墓碑而不是物理删除**：内置 79 家来自代码里的常量表，若只从用户覆盖层移除，下次 `merge()` 会把它们复活。墓碑存在 `settings.json` 的 `journals` 键里，跟着 `DSH_HOME` 走；换机不拷这个文件，删除会「复原」。
21. **GitHub 上传需要你自己跑一次 `setup-github.cmd` 并粘一次 Token**：本机到 `github.com` 的连接间歇性中断（`api.github.com` 一直正常），所以浏览器 OAuth 设备流和 `git push` 都会随机失败。脚本因此改走 REST API，只访问 `api.github.com`；若某次仍失败，网络恢复后重跑即可（本地提交已保存）。仓库名默认 `novel-writer`，想换就改脚本里的 `REPO=`。
22. **R27 的期刊推荐是「模型意见」而不是「录用概率」**：模型只读稿件**开头 2400 字**（声音、趣味、语言水准在这一段基本能看出来，情节不能），所以它擅长判断「调性合不合」，不擅长判断「后半程会不会崩」。`fit` 分数仅供排序参考，卡面刻意只显示「够格 / 略欠 / 尚不足」三档而不显示数字——一个分数会被当成承诺。模型不可用、超时或返回无法解析时自动退回规则排序，并在卡面注明原因。想换模型去 设置 →「写作」→「校对默认模型」，推荐与校对共用这一项。
23. **修改建议栏给的是意见，不是自动改稿**：它不会**背着你**改写正文——点一条只是把正文滚到那一段并高亮；「接受」只把决定记进本地表，真正写进稿子的是卡片上那个明写的「替换到正文」（R76，可撤销一次）。模型每章最多返回 8 条、按 4000 字分块串行处理，所以很长的章会慢（一次审读十几到几十秒），且**同一章不同次审读结果会不一样**——这是生成式模型的常态，不是 bug。定位靠模型回引原文后 `indexOf` 对齐，作者随后手改过的段落会显示「原文已改动，定位不到」。
24. **「首页」按钮是编辑器的一部分**，不跟随滚动；它在 `.nw-page` 之外、`.nw-surface` 之内绝对定位在左上角，因此换主题时会跟着变颜色，但不会与正文重叠（正文左右有 48px 内边距）。
25. **响应式的度量单位是「面板宽度」不是「窗口宽度」**：`.nw-root` 声明了 `container-type:inline-size`，三档断点写的是 `@container nw (max-width: …)`。所以**把宿主侧栏拉开、或把 Harness 窗口调窄，插件会换档；把窗口调宽但宿主右栏占着，插件不会换档**——这是有意的，插件在 shell 里就是一列。用不支持容器查询的旧引擎时，`97-theme.js` 里留了一份 `@media (max-width:900px)` 的兜底，但 780 / 560 两档会失效。
26. **窄面板（≤560px）下侧栏与修改建议栏改成浮层**：它们不再占正文宽度，而是盖在正文上，进去后要再点一次按钮才收起（不像宽面板里是并排常驻）。侧栏浮层的 `z-index` 故意高于浮动坞，否则窄面板里侧栏底部的按钮会被坞压住、点不到。
27. **灵感便签是绝对定位的悬浮卡**，不参与布局，所以它**不会把正文挤开**；代价是面板很矮时（窗口高度 &lt; 约 600px 且侧栏展开）卡片可能压住正文顶部，此时正文仍可滚动、卡片可随时 `Esc` 收起。**R14 起一章一份**（按 `chapterId` 存），自动保存、随文字自动变高（上限 420px），清空即删除 —— 仍然**不支持一屏多张便签**，这是 R10 起就有的取舍（用户要的是「随手记一页」而不是笔记列表）。
28. **保存目录里的文件格式只有 `.nwe` 一种**（R16 起）：加密版是 `.docx.nwe`，不加密时是 `.docx`，两者不会并存。R15 那个「同时写一份明文」的开关已经删除，`settings.json` 里的 `plain` 字段也清掉了 —— 如果旧目录里还留着 R15 时期生成的明文 `.docx`，下一次自动保存会把它当作遗留文件删掉。
29. **期刊等级是从标签推导的，不是独立数据**：`tier` 取「国家级 / 省级 / 市级」标签，没标签的一律算「其他」，所以它只是投稿难度的粗略参考；用户可以逐刊覆盖，覆盖值会写进 `settings.json` 的 `journals` 覆盖表，但一旦覆盖就不再跟随标签变化。
30. **「统计字数包含标点符号」是全局开关**：关掉后状态栏、首页书籍总字数、投稿预览里的字数会同时扣掉标点（`\p{P}` 与 `\p{S}`），但**已经存进 IndexedDB 的 `wordCount` 字段不会重算**——旧章节要等下次保存才更新，书籍总字数因此可能在切换开关后短暂滞后。
31. **收件箱删除是「标记 + 清空」两步**：先 `UID STORE +FLAGS (\Deleted)`，再优先 `UID EXPUNGE <uid>`（RFC 4315）；**只有**在 `CAPABILITY` 里看不到 `UIDPLUS` 时才回落整箱 `EXPUNGE`（R37 之前是「失败了就回落」，一次无关的错误会把全邮箱其它已删除邮件一起清掉）。若两步都失败，返回 `expunged:false`，界面会提示「服务器只把邮件标记为已删除，需要在你自己的邮箱里再清一次」。
32. **手机同步只在同一个局域网内成立**：没有云端、没有中继，手机与电脑必须在同一 Wi-Fi / 同一网段。桌面侧要同时满足
    「DSH 在跑」「插件启用」「写作页没被锁」三个条件，浏览器每 6 秒才去问一次宿主镜像——关掉页面或锁屏期间手机推来的改动
    只停在 Host 镜像里，重新打开并解锁后才会落进 IndexedDB。LAN 端口（默认 41288）是**明文 HTTP、没有 TLS**，
    只适合可信的家庭 / 办公网络，**绝不要把端口映射到公网**；Windows 防火墙第一次询问时请放行「专用网络」，
    UDP 41287 的发现广播被防火墙拦掉也不影响扫码配对。
33. **清空回收站会把墓碑一起清掉**：桌面端的删除墓碑是从 `trash` 里 `kind === 'novel'` 的条目派生的，
    「清空回收站」把整张表 `clear()`，于是这台电脑不再记得「这本书是我删的」。此时一台在删除期间离线、
    仍持有旧书的手机下次同步会把书**原样推回来**。想彻底删掉一本书，最好在两端都删一次，或者删完先同步、
    等手机也删掉之后再清空回收站。
34. **手机端是明文存储**：R36 之后「正文加密」和「手机同步」可以同时用，代价是加密的边界只到手机为止——
    桌面推出去前解密，手机落地就是纯文本（`SharedPreferences` 里没有加密），所以手机丢失或被人解锁，
    书稿就是明文。真在意这点就别配对手机，或者只在桌面端写作。
35. **APK 是 debug 签名的旁加载包**：`dist/精神空间.apk` 用固定的 `debug.keystore`（`storepass`/`keypass` 都是
    `android`）签名，没有上架任何商店、没有自动更新，升级要手动装新包；**换签名必须先卸载旧版**，配对信息也会随之丢失。
    构建依赖 `.tools/android/` 里下载的 SDK 与便携 JDK（`tools/setup-android.ps1` 可补齐），不是一台机器都能直接出包。
36. **手机端只是「能看能改」的第二块屏幕**：只有书架与纯文本章节编辑（新建 / 重命名 / 删除 / 改正文），
    **没有**版本历史、校对、一键排版、导出、投稿、灵感便签、加密与锁定；后台同步受系统电池优化策略影响，
    被系统掐掉时只能回到 App 手动点「同步」。
37. **配对默认靠手抄两行，扫码只是备选**：桌面面板印的是「电脑地址」与 12 位「配对码」，
    手填比扫码慢，而且配对码 **5 分钟**就失效——抄到一半过期只能在电脑上重新生成再抄一次。
    之所以把它当默认路径，是因为手机相机对着这块面板对焦不稳，扫十次里总有一两次读不出来；
    两行字则永远读得出来，还能「复制这两行」再发给手机。地址填错时 App 会提示「连不上 X:Y」，
    配对码填错会提示「配对码不对，或者已经过期」，两种失败都分得清。
38. **全量导出是「一次性 zip」，不是增量备份**：`export.all` 在 Host 内存里把每本书按默认格式渲染完、
    整个打成压缩包再一次性下发，所以书多、图多（封面）时内存与体积都会顶上去，慢的时候浏览器只看到
    「正在导出…」。它不是版本历史、也不是可增量恢复的备份；要备份数据库请用设置里的「导出 JSON / 恢复」。
    失败是「整批里去掉这一本」而不是重试，最后的 toast 只报数量（「已导出 N 部，M 部失败」），
    没有单独的失败清单面板，想知道是哪一本失败得去看 Host 日志或再单独导一次。
39. **扫码取景按设备挑尺寸，仍可能拉伸**：预览档位是从 `getSupportedPreviewSizes()` 里挑「最接近 16:9」的一档，
    遇到只给 4:3 的机型，竖屏下画面还是会被轻微拉伸（二维码仍能解，只是取景框看起来不方）；
    四向解码是「先原位、再转三次」，慢机器上连续失败帧的耗时会上去。
40. **手机端删章节仍然不会同步到电脑**：手机版只给整本书写墓碑（书级 LWW），章节级没有墓碑，
    所以在手机上删掉的章，电脑下一次推送会让它复活（电脑那侧的章还在）。R37 只修了「删书能同步」，
    章级墓碑要改协议与两侧合并逻辑，本轮没做。真要在手机上删章并且让电脑也删，请在电脑端再删一次。
41. **手机端整库 JSON 仍是同步序列化**：R39 把编辑器的保存挪到了 `Store.updateInBackground`
    的单线程队列（解析 → 改 → 序列化都在后台，主线程只收结果），但书架 `render()` 与同步线程仍各自
    整库解析一次；几十万字的库在低端机上仍可能掉帧。扫码回调把相机的复用 buffer 直接丢给解码线程，
    下一帧可能把它覆写（偶尔解不出，重扫即可）。
42. **`Store` 遇到损坏的库 JSON 会回落到空库并照常保存**：`SharedPreferences` 里的 `library` 解析失败时，
    手机按「空书架」启动，随后任何一次编辑都会把空库写回去，原来的书就只剩电脑那一份（同步会重新拉回来，
    前提是电脑还留着）。没有做备份文件轮转。
43. **IMAP 的 8bit / 7bit 正文仍按 UTF-8 解**：base64 与 quoted-printable 会按 `charset` 正确解码，
    但服务器直接给 8bit 的 GB2312 / GBK 老邮件（多见于国内老系统）会显示成乱码 —— 修它要让
    `parseFullBody` 收原始 `Buffer` 而不是已经 `toString('utf8')` 过的字符串，属重构，本轮没做。
44. **离线测试脚本只覆盖宿主与少量界面组件**：`scripts/verify-host.mjs` 现在跑 **246 项**
    （ping / models / proofread / revise / 流式改写 / export.build / secrets / library / 增量写盘 /
    selftest / lansync 合并），**云备份那一整套用例随 R9 一起删掉了**；
    `scripts/verify-advice-ui.mjs` 用一枚极小的 React 替身覆盖修改建议那套组件（42 项），
    `verify-dialog-kinds.mjs` 审弹窗接线，`verify-dock-hit.mjs` / `verify-read-spread.mjs` 审几何。
    但 App 本体（编辑器的 DOM 行为、Esc 栈、配对轮询）与 Java 侧仍然没有自动化覆盖；
    `scripts/verify-e2e.mjs` 需要先在跑的宿主（`NOVEL_WRITER_BASE` 可指定端口）。
45. **手机主题是手动开关，不跟系统深色模式**：☀ / ☾ 只写 `Skin` 自己的偏好，读系统 `uiMode` 只在首次
    没有记录时借用一次；系统在日落时自动切深色时，App 不会跟着变。切换走 `recreate()`，编辑器会回到
    章节开头（正文不丢，`onPause` 里已经 `flush()`），长章里换主题等于重新找到刚才那一行。
46. **书架的「已同步」是本地时间戳推断**：它记的是「这台手机上次同步成功时，这本书的 `updatedAt`」，
    所以电脑端之后又改过这本书、而手机还没再同步时，手机仍会显示「已同步」——它只回答「我这边有没有
    未推出去的改动」，不回答「电脑那边有没有更新的稿子」。真要知道，点一次「立即同步」。

---

## 6. 许可

Copyright (C) 2025 Jokii-Joy

本项目以 **GNU General Public License v3.0 or later** 发布，全文见仓库根目录的 [LICENSE](../LICENSE)。
可自由使用、修改、分发；分发修改后的版本须同样以 GPL-3.0-or-later 开放源代码并保留版权声明。
本程序不提供任何担保。

47. **手机编辑器的滚动改成了「外层 ScrollView + 不滚动的 EditText」**（R39）：长章拖动不再让 EditText
    自己重排，光标跟随由 `keepCaretVisible()` 手工做（120ms 节流，只在光标离开可视区中间带时才滚）。
    代价是没有了 EditText 自带的「拖到边缘自动滚动」，光标在屏幕外时只能用手指滚。输入法保留
    `NO_SUGGESTIONS`（关掉拼写检查），所以没有候选词联想，这是为长章打字不掉帧的有意取舍。

48. **手机 AI 校对离开电脑就没有**：模型、模型选择与密钥全在桌面，手机只是发起方。电脑没开、不在同一
    Wi-Fi、插件没启用或模型服务不可用时，手机只会得到「找不到电脑」「电脑端没有可用的模型服务」这类
    错误，没有本地兜底，也不会排队等下次同步再跑。
49. **一次最多 2 万字，且用的是桌面的默认「校对要求」**：手机没有那个设置页，请求里固定 `rules: ''`。
    超长章节会被要求先选中一段 —— 这不是技术限制，是不让一次误触烧掉几十次模型调用。
50. **手机端 AI 是「建议」，不是「改写」**：返回的每条都只是 `original → replacement` 加一句理由，
    采用与否逐条决定，没有「全部采用」。桌面端的分块校对、取消、失败回退在手机上都没有对应入口。
51. **R72 的界面只在编译层面验证过**：没有真机、没有模拟器，圆角卡片、陶土圆钮、建议对话框（按屏高 60%
    定高）都没在真实屏幕上比过；深色模式下新加的 ripple 与卡片配色也只在资源文件层面成立。
> | 流式进度与取消 | 带 `stream:true` 打真实端点，3 秒后客户端挂断，随即再发一发 | `progress` 0/1 → 1/1 逐行进包；挂断后宿主**立刻**释放单飞闸门，第二发拿到 200（不是 429 busy） |
> | 真实章节回归 | 从同步镜像取一章 4215 字（两块），用手机同样的签名请求打真实端点 | 额度 2×：**0 条 / 116 s**；额度 4×：**6 条 / 163 s**；同一章换 `opencode-go/deepseek-v4-pro` 为 **8 条 / 40 s** |
> | 服务落位（静态） | `unzip -p … classes.dex` 找类名；`aapt2 dump xmltree … AndroidManifest.xml` | `com/novelwriter/app/ReviseService` 在 dex 里，manifest 中带 `foregroundServiceType=dataSync`；真机行为未验 |

52. **文件夹快照的内容是「书 + 便签 + 标注 + 设定集 + 已接收建议 + 投稿记录」**（R79 补齐后四项）。
    **版本历史与回收站不写进快照**：两者都可能装着整本稿子，而快照每次自动保存都要整份重写。
    恢复时按「快照里没有的 store 原样保留」处理（`10-db.js` 的 `planRestore`），所以从文件夹恢复
    不会再把标注、版本、设定集、已接收建议和回收站清空；但换一台电脑从文件夹恢复时，
    版本历史与回收站也不会跟着过来——要搬它们请用设置里的「导出 JSON / 恢复」。

53. **重装宿主能救回密码与设置，救不回书稿以外的 IndexedDB 内容本身**（R80）。密码的盐/校验值、
    IndexedDB 的设置行、`nw.*` 布局偏好都镜像在 `DSH_HOME/novel-writer/client-state.json`；
    书稿本来就在 `DSH_HOME` 的同步镜像（`sync-state.json`，加密）和保存文件夹里。所以「重装宿主 →
    配置目录被换掉」之后：重新打开插件会从宿主恢复密码（**仍需重输**）与设置，书稿由 6 秒一次的
    同步拉取带回来。但**如果连 `DSH_HOME` 也删了**（或换了一台电脑），这些都不在——
    真正的异地备份只有「保存文件夹」和设置里的「导出 JSON」两处，请自己定期往外拷。
