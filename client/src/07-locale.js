;(() => {
  'use strict';

  /**
   * R43 ①: this plugin ships Chinese only.
   *
   * R41 shipped an EN dictionary of Chinese key → English value. The host
   * locale service falls back along `[activeLocale, en]`, so on a Chinese
   * browser every key that HAD an English row rendered in English while the
   * remaining keys stayed Chinese — the mixed UI the user reported.
   *
   * Registering two empty dictionaries pins the lookup to a miss, and
   * `NW.t` then returns the key itself, which is already the Chinese copy.
   * That is the whole mechanism: one language, no mixing, no dead strings.
   */
  const DICT = { zh: {}, en: {} };

  let translate = null;

  NW.t = function t(key, ...args) {
    let out = key;
    if (translate) {
      try {
        const hit = translate(key);
        // 翻译服务正常只回字符串；但它可能是宿主注入的实现，字典被写坏时
        // 会回对象/数组。非字符串直接不要，否则 React 渲染对象子节点会崩。
        if (typeof hit === 'string' && hit !== '') out = hit;
      } catch (err) {
        out = key;
      }
    }
    if (args.length > 0) {
      for (let i = 0; i < args.length; i += 1) {
        // 替换值不能直接当 replacement 字符串传。参数里一旦出现 `$&`
        // 或 `$'`（模型名、错误文本都可能带 `$`），String.replace 会把它当
        // 替换模式展开，把插值符又吐回来。用函数形式即可按字面量处理。
        out = String(out).replace(new RegExp('\\{' + i + '\\}', 'g'), () => String(args[i]));
      }
    }
    return out;
  };

  /** Registers our dictionary on the host locale service and binds the translator. */
  NW.bindLocale = function bindLocale(ctx) {
    const NS = 'novel-writer';
    const locale = ctx.get('locale');
    if (!locale) return () => {};
    // R43 ①: `register` throws when the same namespace+locale is registered
    // twice, which happens when the host re-activates the client without a full
    // page reload. A throw here used to take the whole panel down with it, and
    // the dictionary no longer matters (it is empty), so swallow it and keep the
    // binding — worst case the translator stays whatever it was.
    let off = () => {};
    try {
      off = locale.register(NS, DICT);
    } catch (err) {
      off = () => {};
    }
    try {
      translate = locale.bind(NS);
    } catch (err) {
      translate = null;
    }
    NW.locale = locale;
    NW.localeNs = NS;
    return typeof off === 'function' ? off : () => {};
  };

  const LOCALE_ZH = {
    '新章节': '新章节',
    '恢复本章历史版本': '恢复本章历史版本',
  };
  NW.LOCALE_ZH = LOCALE_ZH;

  /** Date formatting shared by shelf rows and status bar. */
  NW.fmtDate = function fmtDate(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    // 坏时间戳（字符串解析失败、负数溢出）会让下面所有 getter 返回 NaN，
    // 直接渲染成「NaN年NaN月NaN日」。宁可不显示日期，也不要坏数据。
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    const pad = (n) => String(n).padStart(2, '0');
    if (sameDay) return pad(d.getHours()) + ':' + pad(d.getMinutes());
    if (d.getFullYear() === now.getFullYear()) return pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  };

  NW.fmtWords = function fmtWords(n) {
    const value = Number(n) || 0;
    if (value < 1000) return String(value);
    if (value < 10000) return (value / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return (value / 10000).toFixed(1).replace(/\.0$/, '') + '万';
  };

  /** 常用汉字数字（章节序号）；十至十九以「十」起头，如 11 → 十一。 */
  NW.cnChapterNumber = function cnChapterNumber(value) {
    const digits = '零一二三四五六七八九';
    const units = ['', '十', '百', '千'];
    const groups = ['', '万', '亿', '万亿'];
    const powers = [1000, 100, 10, 1];
    const n = Math.floor(Number(value) || 0);
    if (!isFinite(n) || n <= 0) return '';
    if (n > 9999999999999999) return String(n);
    const sections = [];
    for (let rest = n; rest > 0; rest = Math.floor(rest / 10000)) sections.push(rest % 10000);
    if (sections.length > groups.length) return String(n);
    let out = '';
    let pendingZero = false;
    for (let g = sections.length - 1; g >= 0; g -= 1) {
      const section = sections[g];
      if (!section) {
        if (out) pendingZero = true;
        continue;
      }
      if (out && (pendingZero || section < 1000)) out += '零';
      let part = '';
      let pendingSectionZero = false;
      for (let i = 0; i < 4; i += 1) {
        const digit = Math.floor(section / powers[i]) % 10;
        if (!digit) {
          if (part) pendingSectionZero = true;
        } else {
          if (pendingSectionZero) {
            part += '零';
            pendingSectionZero = false;
          }
          part += digits.charAt(digit) + units[3 - i];
        }
      }
      out += part + groups[g];
      pendingZero = false;
    }
    if (out.indexOf('一十') === 0) out = out.slice(1);
    return out;
  };

  /**
   * 章节的统一叫法。很多章节标题本身已经写了「第一章 河灯」，再拼一次
   * 「第一章 · 第一章 河灯」就成了叠字；这里只在标题没有序号时才补。
   */
  NW.chapterLabel = function chapterLabel(row, index) {
    const title = String((row && row.title != null ? row.title : row) || '').trim();
    const no = Number(index) || 0;
    if (!title) return no > 0 ? '第' + NW.cnChapterNumber(no) + '章' : '未命名章节';
    if (/^第[0-9０-９零〇一二三四五六七八九十百千万亿兆两壹贰叁肆伍陆柒捌玖拾佰仟萬億]+[章回节卷]/.test(title)) return title;
    if (/^(序章|楔子|引子|序幕|尾声|终章|后记|番外)/.test(title)) return title;
    return no > 0 ? '第' + NW.cnChapterNumber(no) + '章 · ' + title : title;
  };

  /** 面向用户的错误文案：英文底层报错要翻成人话，不能直接糊到界面上。 */
  NW.errText = function errText(err, fallback) {
    const raw = err && err.message ? String(err.message) : String(err || '');
    const msg = raw.trim();
    const low = msg.toLowerCase();
    if (!msg) return fallback || '操作失败，请再试一次';
    if (/failed to fetch|networkerror|network error|load failed/.test(low)) {
      return '连不上模型服务：检查接口地址是否可访问、本机网络是否正常';
    }
    if (/timed? ?out|etimedout/.test(low)) return '模型响应超时：稍后再试，或换一个更快的模型';
    if (/401|unauthorized|invalid api key|incorrect api key/.test(low)) return 'API Key 无效或已过期，请到设置里重新填写';
    if (/403|forbidden/.test(low)) return '这个 Key 没有调用权限，请检查账号或模型权限';
    if (/404|not found/.test(low)) return '接口地址或模型名不对：检查 Base URL 与模型名是否匹配';
    if (/429|rate limit|too many requests/.test(low)) return '请求太频繁或额度用完了，稍后再试';
    if (/5\d\d|internal server error|bad gateway|service unavailable/.test(low)) {
      return '模型服务暂时不可用，稍后再试';
    }
    return msg || fallback || '操作失败，请再试一次';
  };
})();
