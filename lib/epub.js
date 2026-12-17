/**
 * EPUB 3 writer / reader for the Novel Studio host.
 *
 * Writing produces a spec-shaped EPUB 3 package:
 *   - `mimetype` as the FIRST entry, STORED (uncompressed), content
 *     `application/epub+zip`
 *   - `META-INF/container.xml` pointing at `OEBPS/content.opf`
 *   - `OEBPS/content.opf` with dc:title / dc:creator / dc:language /
 *     dc:identifier (urn:uuid:...) / dcterms:modified, a manifest and a spine
 *   - `OEBPS/nav.xhtml` with `<nav epub:type="toc">`
 *   - `OEBPS/toc.ncx` for EPUB 2 readers
 *   - one `OEBPS/text/chapter-N.xhtml` per chapter (XHTML5)
 *   - `OEBPS/style.css`
 *   - optional cover: `OEBPS/images/cover.(png|jpg)` + `OEBPS/text/cover.xhtml`
 *     + `<meta name="cover" .../>` plus a `cover-image` manifest property
 *
 * Only Node builtins; ZIP packing lives in ./zip.js.
 */

import { randomUUID } from 'node:crypto';
import { zipSync, unzipSync } from './zip.js';

const MIMETYPE = 'application/epub+zip';

const XML_DECL = '<?xml version="1.0" encoding="UTF-8"?>';

function escapeXml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
}

function decodeXml(text) {
  return String(text ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return '';
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return '';
      }
    })
    .replace(/&amp;/g, '&');
}

/** Strip tags / decode entities from an XML or XHTML fragment. */
function stripTags(html) {
  return decodeXml(
    String(html ?? '')
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|li|blockquote)\s*>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  ).replace(/\u00a0/g, ' ');
}

function isoModified(when) {
  const d = when instanceof Date && !Number.isNaN(when.getTime()) ? when : new Date();
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function detectImageKind(base64) {
  const head = String(base64 || '').slice(0, 16);
  if (head.startsWith('/9j/')) return 'jpeg';
  if (head.startsWith('iVBORw0KGgo')) return 'png';
  if (head.startsWith('R0lGOD')) return 'gif';
  if (head.startsWith('UklGR')) return 'webp';
  return null;
}

function imageExt(kind) {
  return kind === 'jpeg' ? 'jpg' : kind;
}

function mediaType(kind) {
  return kind === 'jpg' ? 'image/jpeg' : `image/${kind}`;
}

/** Split content into paragraphs; blank lines become empty paragraphs. */
function toParagraphs(content) {
  const lines = String(content ?? '').split(/\r\n|\r|\n/);
  return lines.length ? lines : [''];
}

/** 与 docx 导出同一规则：至少有一行非空白文本才算正文（大纲占位章不导出）。 */
function hasChapterBody(content) {
  return String(content ?? '')
    .split(/\r\n|\r|\n/)
    .some((line) => line.trim().length > 0);
}

function chapterXhtml({ title, content, language, cssHref = '../style.css', withCover = false }) {
  const paragraphs = toParagraphs(content)
    .map((line) => `<p>${line.length ? escapeXml(line) : '<br/>'}</p>`)
    .join('\n');
  // R14 ①: a chapter with no title is continuous prose (a short story the
  // author never split). Rendering `<h1></h1>` there draws an empty heading
  // line above the first paragraph, so the heading is omitted entirely.
  const heading = String(title ?? '').trim();
  return `${XML_DECL}
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}" lang="${escapeXml(language)}">
<head>
<meta charset="utf-8"/>
<title>${escapeXml(heading || '正文')}</title>
<link rel="stylesheet" type="text/css" href="${escapeXml(cssHref)}"/>
</head>
<body${withCover ? ' epub:type="cover"' : ''}>
<section epub:type="chapter">
${heading ? `<h1>${escapeXml(heading)}</h1>` : ''}
${paragraphs}
</section>
</body>
</html>`;
}

function coverXhtml({ title, language, imageHref, media }) {
  return `${XML_DECL}
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}" lang="${escapeXml(language)}">
<head>
<meta charset="utf-8"/>
<title>${escapeXml(title)}</title>
<style type="text/css">html,body{margin:0;padding:0;height:100%;text-align:center;}img{max-width:100%;max-height:100%;}</style>
</head>
<body epub:type="cover">
<section epub:type="cover">
<img src="${escapeXml(imageHref)}" alt="${escapeXml(title)}"${media ? '' : ''}/>
</section>
</body>
</html>`;
}

function navXhtml({ title, language, entries }) {
  const items = entries
    .map((entry) => `      <li><a href="${escapeXml(entry.href)}">${escapeXml(entry.label || entry.title || '')}</a></li>`)
    .join('\n');
  return `${XML_DECL}
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}" lang="${escapeXml(language)}">
<head>
<meta charset="utf-8"/>
<title>${escapeXml(title)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
<nav epub:type="toc" id="toc">
  <h1>目录</h1>
  <ol>
${items}
  </ol>
</nav>
<nav epub:type="landmarks" id="landmarks" hidden="hidden">
  <ol>
    <li><a epub:type="bodymatter" href="${escapeXml(entries[0]?.href ?? 'text/chapter-1.xhtml')}">正文</a></li>
  </ol>
</nav>
</body>
</html>`;
}

function ncxXml({ identifier, title, entries }) {
  const points = entries
    .map(
      (entry, index) =>
        `    <navPoint id="navPoint-${index + 1}" playOrder="${index + 1}">\n` +
        `      <navLabel><text>${escapeXml(entry.title || entry.label || '')}</text></navLabel>\n` +
        `      <content src="${escapeXml(entry.href)}"/>\n` +
        `    </navPoint>`,
    )
    .join('\n');
  return `${XML_DECL}
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="zh-CN">
  <head>
    <meta name="dtb:uid" content="${escapeXml(identifier)}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(title)}</text></docTitle>
  <navMap>
${points}
  </navMap>
</ncx>`;
}

function containerXml() {
  return `${XML_DECL}
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;
}

function styleCss() {
  return `@charset "utf-8";

/* Reader defaults: 1em renders at whatever the device is set to, and most
   Chinese readers sit near 16-18px. Every dimension below is relative, so a
   user who bumps the font slider still gets the same rhythm. */
body {
  margin: 1em 1.1em;
  line-height: 1.85;
  font-family: "Songti SC", "SimSun", "Noto Serif CJK SC", serif;
  font-size: 1em;
}

h1 {
  font-size: 1.5em;
  text-align: center;
  margin: 1.2em 0 1em;
  line-height: 1.4;
  page-break-before: auto;
}

p {
  text-indent: 2em;
  margin: 0.5em 0;
  text-align: justify;
}

nav#toc ol {
  list-style: none;
  padding-left: 0;
}

nav#toc li {
  margin: 0.35em 0;
}
`;
}

function opfXml({ title, author, language, identifier, modified, cover, entries }) {
  const manifest = [
    '    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
    '    <item id="css" href="style.css" media-type="text/css"/>',
  ];
  const spine = [];

  if (cover) {
    manifest.push(
      `    <item id="cover-image" href="images/cover.${cover.ext}" media-type="${cover.mediaType}" properties="cover-image"/>`,
    );
    manifest.push('    <item id="cover" href="text/cover.xhtml" media-type="application/xhtml+xml"/>');
    spine.push('    <itemref idref="cover"/>');
  }

  entries.forEach((entry, index) => {
    manifest.push(`    <item id="chapter-${index + 1}" href="${escapeXml(entry.href)}" media-type="application/xhtml+xml"/>`);
    spine.push(`    <itemref idref="chapter-${index + 1}"/>`);
  });

  const coverMeta = cover ? '\n    <meta name="cover" content="cover-image"/>' : '';

  return `${XML_DECL}
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${escapeXml(language)}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:identifier id="bookid">${escapeXml(identifier)}</dc:identifier>
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:creator id="creator">${escapeXml(author)}</dc:creator>
    <dc:language>${escapeXml(language)}</dc:language>
    <dc:description></dc:description>
    <meta property="dcterms:modified">${escapeXml(modified)}</meta>${coverMeta}
  </metadata>
  <manifest>
${manifest.join('\n')}
  </manifest>
  <spine toc="ncx">
${spine.join('\n')}
  </spine>
</package>`;
}

/* ------------------------------------------------------------------ */
/* building                                                            */
/* ------------------------------------------------------------------ */

/**
 * Build an EPUB 3 archive.
 *
 * @param {object} input
 * @param {string} [input.title]
 * @param {string} [input.author]
 * @param {string} [input.language='zh-CN']
 * @param {Array<{title?: string, content?: string}>} [input.chapters]
 * @param {object} [input.options]
 * @param {string} [input.options.coverBase64]
 * @param {string} [input.options.identifier] override the generated urn:uuid
 * @param {Date|string} [input.options.modified]
 * @param {string} [input.options.appendText] extra copy appended after the last chapter
 * @returns {Buffer}
 */
export function buildEpub({
  title = '',
  author = '',
  language = 'zh-CN',
  chapters = [],
  options = {},
} = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const bookTitle = String(title || '未命名').trim() || '未命名';
  const bookAuthor = String(author || '').trim();
  const lang = String(language || 'zh-CN');
  const identifier =
    typeof opts.identifier === 'string' && opts.identifier.trim()
      ? opts.identifier.trim()
      : `urn:uuid:${randomUUID()}`;
  const modified = isoModified(opts.modified);

  const coverBase64 =
    typeof opts.coverBase64 === 'string' ? opts.coverBase64.replace(/^data:[^;]+;base64,/, '') : '';
  const coverKind = coverBase64 ? detectImageKind(coverBase64) : null;
  const cover = coverKind
    ? { ext: imageExt(coverKind), mediaType: mediaType(imageExt(coverKind)), base64: coverBase64 }
    : null;

  // 正文为空 / 全空白的大纲占位章不导出，与 DOCX 的行为保持一致。先过滤再
  // 编号：导航、清单与 spine 的 href 仍然连续，appendText 也会落在最后一个
  // 有正文的章节，而不会追加到不会导出的空章上。
  const list = (Array.isArray(chapters) ? chapters : []).filter((chapter) => hasChapterBody(chapter?.content));
  // R14 ①: a blank title means continuous prose. The table of contents still
  // needs a label for it, so the book title is used rather than an invented
  // 「第1章」 — the reader sees the story name, not a chapter that never existed.
  const entries = list.map((chapter, index) => ({
    index,
    href: `text/chapter-${index + 1}.xhtml`,
    title: String(chapter?.title ?? '').trim() || (list.length === 1 ? bookTitle : `第${index + 1}章`),
    content: String(chapter?.content ?? ''),
  }));
  // 空书（或所有章节都无正文）时保留一个占位页，EPUB 的 spine 至少要有一项。
  if (entries.length === 0) {
    entries.push({ index: 0, href: 'text/chapter-1.xhtml', title: bookTitle, content: '' });
  }

  // Trailing copy (contract §10): appended to the last chapter page as extra
  // `<p>` blocks, separated by a blank line so it reads as its own section.
  const appendText = typeof opts.appendText === 'string' ? opts.appendText : '';
  if (appendText.trim()) {
    const last = entries[entries.length - 1];
    const tail = appendText.replace(/\r\n|\r/g, '\n').replace(/\s+$/, '');
    last.content = last.content ? `${last.content.replace(/\s+$/, '')}\n\n${tail}` : tail;
  }

  const files = new Map();
  // The mimetype entry MUST be first and STORED.
  files.set('mimetype', MIMETYPE);
  files.set('META-INF/container.xml', containerXml());
  files.set('OEBPS/style.css', styleCss());
  files.set('OEBPS/nav.xhtml', navXhtml({ title: bookTitle, language: lang, entries }));
  files.set('OEBPS/toc.ncx', ncxXml({ identifier, title: bookTitle, entries }));

  if (cover) {
    files.set('OEBPS/images/cover.' + cover.ext, Buffer.from(cover.base64, 'base64'));
    files.set(
      'OEBPS/text/cover.xhtml',
      coverXhtml({
        title: bookTitle,
        language: lang,
        imageHref: `../images/cover.${cover.ext}`,
        media: cover.mediaType,
      }),
    );
  }

  for (const entry of entries) {
    files.set(
      `OEBPS/${entry.href}`,
      chapterXhtml({ title: entry.title, content: entry.content, language: lang }),
    );
  }

  files.set(
    'OEBPS/content.opf',
    opfXml({
      title: bookTitle,
      author: bookAuthor,
      language: lang,
      identifier,
      modified,
      cover,
      entries,
    }),
  );

  // `mimetype` must stay uncompressed; everything else deflates normally but
  // small text files that grow under deflate fall back to store inside zipSync.
  return zipSync(Object.fromEntries(files), { store: ['mimetype'], date: opts.modified ? new Date(opts.modified) : new Date() });
}

/* ------------------------------------------------------------------ */
/* parsing                                                             */
/* ------------------------------------------------------------------ */

function resolvePath(baseDir, href) {
  const clean = String(href || '').split('#')[0].split('?')[0];
  if (!clean) return '';
  const rootRelative = clean.startsWith('/');
  const parts = (rootRelative ? clean.slice(1) : `${baseDir}${clean}`).split('/');
  // baseDir 来自 rootfile 路径，保持原样；manifest href 里的中文等字符常被
  // percent-encode，逐段 decode 后再与条目路径解析（%2F 不会被当成分隔符）。
  const hrefStart = rootRelative ? 0 : baseDir.split('/').length - 1;
  const out = [];
  for (let i = 0; i < parts.length; i += 1) {
    let part = parts[i];
    if (i >= hrefStart) {
      try {
        part = decodeURIComponent(part);
      } catch {
        // 坏掉的百分号转义保留原串，按字面路径查找。
      }
    }
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function dirnameOf(p) {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : `${p.slice(0, i + 1)}`;
}

/** 取开始标签里的属性值：支持单/双引号；属性缺失返回 null。 */
function attrValue(attrs, name) {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const m = re.exec(attrs);
  if (!m) return null;
  return m[1] !== undefined ? m[1] : m[2];
}

/**
 * 依次取出某个元素开始标签的属性原文。只把引号外的 `>` 当作标签结束，
 * 属性值里的另一种引号或 `>` 不会截断标签（单引号、双引号都支持）。
 */
function startTags(xml, tagName) {
  const tags = [];
  const re = new RegExp(`<${tagName}(?=[\\s/>])`, 'gi');
  let m;
  while ((m = re.exec(xml)) !== null) {
    let quote = '';
    let end = -1;
    for (let i = re.lastIndex; i < xml.length; i += 1) {
      const ch = xml[i];
      if (quote) {
        if (ch === quote) quote = '';
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '>') {
        end = i;
        break;
      }
    }
    if (end < 0) break;
    tags.push(xml.slice(re.lastIndex, end));
    re.lastIndex = end + 1;
  }
  return tags;
}

function findRootfile(files) {
  const container = files.get('META-INF/container.xml');
  if (container) {
    const xml = container.toString('utf8');
    for (const attrs of startTags(xml, 'rootfile')) {
      const fullPath = attrValue(attrs, 'full-path');
      if (fullPath) return fullPath;
    }
  }
  // Fall back to the first .opf in the archive.
  for (const name of files.keys()) {
    if (/\.opf$/i.test(name)) return name;
  }
  return null;
}

function parseOpf(xml) {
  const titleMatch = /<dc:title\b[^>]*>([\s\S]*?)<\/dc:title>/i.exec(xml);
  const creatorMatch = /<dc:creator\b[^>]*>([\s\S]*?)<\/dc:creator>/i.exec(xml);
  const manifest = new Map();
  for (const attrs of startTags(xml, 'item')) {
    const id = attrValue(attrs, 'id');
    const href = attrValue(attrs, 'href');
    const media = attrValue(attrs, 'media-type');
    const props = attrValue(attrs, 'properties');
    if (!id || href === null) continue;
    manifest.set(id, {
      href: decodeXml(href),
      mediaType: media ?? '',
      properties: props ? props.split(/\s+/).filter(Boolean) : [],
    });
  }
  const spine = [];
  for (const attrs of startTags(xml, 'itemref')) {
    const idref = attrValue(attrs, 'idref');
    if (idref) spine.push(idref);
  }
  // cover meta 的 name/content 顺序不固定，单双引号都要识别。
  let coverId = null;
  for (const attrs of startTags(xml, 'meta')) {
    if ((attrValue(attrs, 'name') || '').toLowerCase() !== 'cover') continue;
    const content = attrValue(attrs, 'content');
    if (content !== null) {
      coverId = content;
      break;
    }
  }
  return {
    title: titleMatch ? decodeXml(titleMatch[1]).trim() : '',
    author: creatorMatch ? decodeXml(creatorMatch[1] || '').trim() : '',
    manifest,
    spine,
    coverId,
  };
}

/** Pull headings and paragraphs out of one XHTML body. */
function parseXhtml(xml) {
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(xml);
  const body = bodyMatch ? bodyMatch[1] : xml;

  const headings = [];
  const headingRe = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m;
  while ((m = headingRe.exec(body)) !== null) {
    const text = stripTags(m[2]).trim();
    if (text) headings.push({ level: Number(m[1]), text, index: m.index });
  }

  const paragraphs = [];
  const paraRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  while ((m = paraRe.exec(body)) !== null) {
    const text = stripTags(m[1]).replace(/\s*\n\s*/g, '\n').trim();
    paragraphs.push(text);
  }

  // R239 A9: not every EPUB uses `<p>` for body text — some generators lay a
  // chapter out with `<div>` blocks and `<br>` line breaks only. Matching `<p>`
  // alone returned a chapter with no body, and `parseEpub` then skipped the
  // whole spine so the import fell back to one empty chapter. When no `<p>`
  // carried text, fall back to the block structure itself: drop the headings
  // (already captured above), keep `stripTags`, and split on the newlines it
  // emits for `</div>`, `</p>` and `<br>`.
  if (!paragraphs.some((text) => text.trim().length > 0)) {
    // 先去掉标题（文本已收到 headings 里），再清空可能全是空串的 paragraphs，
    // 最后写入重建的段落；否则标题文本会留在段首，和标题重复。
    const withoutHeadings = body.replace(/<h([1-6])\b[^>]*>[\s\S]*?<\/h\1>/gi, '');
    const fallbackParagraphs = stripTags(withoutHeadings)
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => line.length > 0);
    paragraphs.length = 0;
    paragraphs.push(...fallbackParagraphs);
  }

  // A title may also live in <title> for nav / cover documents.
  const docTitleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(xml);
  return {
    headings,
    paragraphs,
    docTitle: docTitleMatch ? stripTags(docTitleMatch[1]).trim() : '',
  };
}

/**
 * Parse an EPUB archive back into chapters.
 *
 * @param {Buffer|Uint8Array} input
 * @returns {{title: string, author: string, chapters: Array<{title: string, content: string}>}}
 */
export function parseEpub(input) {
  const files = unzipSync(input);
  const rootfile = findRootfile(files);
  if (!rootfile) throw new Error('不是有效的 EPUB 文件（找不到 .opf）');
  const opfRaw = files.get(rootfile);
  if (!opfRaw) throw new Error(`EPUB 的 rootfile 缺失: ${rootfile}`);

  const baseDir = dirnameOf(rootfile);
  const opf = parseOpf(opfRaw.toString('utf8'));

  const chapters = [];
  const order = opf.spine.length ? opf.spine : [...opf.manifest.keys()];
  for (const idref of order) {
    const item = opf.manifest.get(idref);
    if (!item) continue;
    if (item.properties.includes('nav')) continue;
    if (opf.coverId && idref === opf.coverId) continue;
    if (!/xhtml|html/i.test(item.mediaType) && !/\.x?html$/i.test(item.href)) continue;

    const path = resolvePath(baseDir, item.href);
    const raw = files.get(path);
    if (!raw) continue;

    const parsed = parseXhtml(raw.toString('utf8'));
    const heading = parsed.headings[0];
    const bodyParagraphs = parsed.paragraphs;
    const hasBody = bodyParagraphs.some((p) => p.trim().length > 0);
    // 标题优先取第一个标题元素；没有标题时只在有正文的情况下用 <title>
    const chapterTitle = heading ? heading.text : hasBody ? parsed.docTitle : '';
    const chapterLevel = heading ? heading.level : 1;
    // 纯封面 / 纯图片页既无标题也无正文，跳过
    if (!chapterTitle && !hasBody) continue;
    // 正文段落：跳过与标题重复的首段。比较前忽略空段，这样开头有
    // <p><br/></p> 之类的空段时也不会把重复标题留下；其余段落按原顺序保留。
    let contentParagraphs = bodyParagraphs;
    const firstTextIndex = contentParagraphs.findIndex((p) => p.trim().length > 0);
    if (firstTextIndex >= 0 && contentParagraphs[firstTextIndex].trim() === chapterTitle) {
      contentParagraphs = contentParagraphs.slice(firstTextIndex + 1);
    }
    const content = contentParagraphs.join('\n');
    chapters.push({ title: chapterTitle, content, level: chapterLevel });
  }

  return { title: opf.title, author: opf.author, chapters };
}
