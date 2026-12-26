# 手机端内置字体

「仿宋 / 楷体 / 书宋」使用随手机端一起分发的 Fandol 开源字体，离线也可切换。
手机端只内嵌常用字（GB2312 + 标点）；生僻字自动回退到系统字体。

| 字体 | 文件 | 来源 | 许可 |
| --- | --- | --- | --- |
| 仿宋 | `nw-fangsong.woff2` | FandolFang-Regular.otf（Fandol 0.4） | GPL + font exception，见 `LICENSE-Fandol.txt` |
| 楷体 | `nw-kai.woff2` | FandolKai-Regular.otf（Fandol 0.4） | GPL + font exception，见 `LICENSE-Fandol.txt` |
| 书宋 | `nw-shusong.woff2` | FandolSong-Regular.otf（Fandol 0.4） | GPL + font exception，见 `LICENSE-Fandol.txt` |

以上文件已用 fontTools 做子集化并转成 WOFF2；网页里以 `NW *` 别名引用，不改动原字体名。
Fandol 来源：`https://mirrors.tuna.tsinghua.edu.cn/CTAN/obsolete/fonts/fandol.zip`。
