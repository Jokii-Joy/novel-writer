// R213：阅读页要读成「一本摊在桌上的书」，不是一张白纸 + 一张卡片在转。
//
// 这个脚本守三件事，任何一件被改回去，翻页就重新变成「纸片在平面上擦过去」：
//   ① 书体是物件——硬壳板、板缘厚度、板与纸的接缝、夜里板子不比纸亮；
//   ② 纸在空中是立体的——透视让纸投影成梯形（不是等宽矩形），落定仍严丝合缝；
//   ③ 纸有厚度、有影——自由边一道切口 + 纸芯受光的线；落影分接触影与余影两层。
//
// 断言全部打在构建产物 client/client.js 上：源码改完没重建，这里也要红。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const target = process.argv[2] || path.join(root, 'client', 'client.js');
const code = fs.readFileSync(target, 'utf8');

let pass = 0;
let fail = 0;

function ok(name, cond, extra) {
  if (cond) { pass += 1; return; }
  fail += 1;
  console.log('FAIL ' + name + (extra ? ' — ' + extra : ''));
}

// 取一条选择器的规则体：以行首的选择器加左花括号起，到第一个右花括号止。
// 用「行首 + {」定位，避开 .nw-read-boards>i 这类前缀相同的选择器。
function ruleBody(selector) {
  const at = code.indexOf('\n' + selector + '{');
  if (at < 0) return '';
  const open = at + selector.length + 1;
  const close = code.indexOf('}', open);
  return close < 0 ? '' : code.slice(open, close);
}
function countOf(needle) {
  let n = 0;
  let at = code.indexOf(needle);
  while (at >= 0) { n += 1; at = code.indexOf(needle, at + needle.length); }
  return n;
}

// ① 书体 ------------------------------------------------------------------
const boards = ruleBody('.nw-read-boards');
ok('board shell exists', boards.length > 200, 'no .nw-read-boards rule');
ok('board shell is laid out', /position:absolute/.test(boards) && /display:flex/.test(boards));
ok('two boards with a hollow spine', /gap:15px/.test(boards));
ok('board sticks out past the paper',
  /--nw-read-sheet-pad\) \* 2 \+ 62px/.test(boards), boards.slice(0, 120));
ok('board has an edge (thickness lines)',
  /0 -1px 0 color-mix\(in srgb, #fff/.test(boards));
ok('night keeps the board darker than the paper',
  /\.nw-read\[data-theme="night"\] \.nw-read-boards\{/.test(code));
ok('boards are rendered behind the block',
  /className: 'nw-read-boards'/.test(code)
  && code.indexOf("className: 'nw-read-boards'") < code.indexOf("className: 'nw-read-block'"));
ok('both boards are marked left/right',
  countOf("'data-side': 'left'") >= 1 && countOf("'data-side': 'right'") >= 1);

// ② 透视：纸在空中投影成梯形，落定时 z=0 不受影响 -------------------------
const flip = ruleBody('.nw-read-flip');
ok('the turning leaf is seen in perspective',
  /perspective:2600px/.test(flip), 'still perspective:none — a page reads as a card');
ok('perspective is centred on the fold', /perspective-origin:50% 50%/.test(flip));
// R159/R160 的结论仍然有效：纸只绕书脊转，位移会让落页差半个像素。
ok('the leaf still turns on one hinge',
  /leaf\.style\.transform = 'rotateY\(' \+ angleDeg\.toFixed\(2\) \+ 'deg\)';/.test(code));
ok('nothing else moves the leaf in z', !/translateZ|rotateX/.test(code.slice(
  code.indexOf('const poseFlip'), code.indexOf('const turnCurve'))));

// ③ 纸的厚度与影 -----------------------------------------------------------
ok('cast shadow has a contact layer', /\.nw-read-cast::before\{/.test(code));
ok('cast shadow has a spill layer', /\.nw-read-cast::after\{/.test(code));
ok('cast is placed by the free edge every frame',
  /cast\.style\.transform = 'translateX\(-50%\) translateX\(' \+ edgeX\.toFixed\(2\)/.test(code));
ok('shadow appears before the page is upright',
  /const shade = Math\.pow\(Math\.max\(0, swing\), 0\.7\)/.test(code));
ok('free edge is a cut, not a smear',
  countOf('color-mix(in srgb, #fff 52%, transparent) 1px') === 2,
  'want both faces to carry the paper-core highlight');
ok('edge roll is wide enough to read',
  /\.nw-read-roll\{[\s\S]{0,600}?width:calc\(56px \+ var\(--nw-curl, 0\) \* 46px\)/.test(code));
// R214：纸面折起来的两个角度。系数乘 --nw-curl（=sin），落定与贴平都是 0，
// 所以落点接缝不受影响；没有这两个角度，纸就是一块平板在转。
ok('the face bends as it rises', /rotateX\(calc\(var\(--nw-curl, 0\) \* 5\.2deg\)\)/.test(code));
ok('the two faces bend the same way', /rotateZ\(calc\(var\(--nw-curl, 0\) \* var\(--nw-curl-side, 1\) \* 3\.6deg\)\)/.test(code));
ok('poseFlip feeds the bend', /setProperty\('--nw-curl', swing\.toFixed\(3\)\)/.test(code));
ok('the bend is mirrored for the other direction', /setProperty\('--nw-curl-side', side < 0 \? '-1' : '1'\)/.test(code));
ok('a turn is slow enough to read', /Math\.round\(780 \* \(span \/ 180\)\)/.test(code));
// R216：鼓起来的那条高光要跟着 --nw-curl 走。停着不动的高光是印上去的，
// 跟着角度走的才像纸面在转。
ok('the highlight travels with the bend', /radial-gradient\(70% 124% at calc\(100% - var\(--nw-curl, 0\) \* 72%\) 50%/.test(code));
// R217：中缝只留一条向外散开的暗。R215/R216 那两条亮带（纸往缝里弯、弧顶受光）
// 在真纸上被读成了「两条竖线」——白纸上再亮一点就是一道线。所以现在反过来守：
// 中缝里不许出现任何亮色，只许有一条从深到浅的暗。
const spineAt = code.indexOf('.nw-read-spine{');
const spineRule = spineAt < 0 ? '' : code.slice(spineAt, code.indexOf('}', spineAt));
ok('the gutter carries no bright band', spineRule.length > 0 && !/#fff/.test(spineRule));
ok('the gutter is one soft shadow', /radial-gradient\(64% 100% at 50% 50%,[\s\S]{0,260}?color-mix\(in srgb, #000 16%, transparent\) 0,[\s\S]{0,220}?transparent 100%\)/.test(spineRule));
ok('the shadow fades before it reaches the type', /color-mix\(in srgb, #000 3%, transparent\) 62%/.test(spineRule));
ok('the gutter no longer eats the text', /\.nw-read-spine\{[\s\S]{0,320}?width:118px/.test(code));
// 书脊的暗度跟着纸走：贴平时浅、立起来时深。少了这一条，纸像在空中和书没有关系。
ok('the fold deepens while the page is lifted',
  /spineRef\.current\.style\.opacity = \(0\.72 \+ 0\.28 \* swing\)\.toFixed\(3\)/.test(code));
ok('the spine element is the one that darkens', /className: 'nw-read-spine',[\s\S]{0,40}?ref: spineRef,/.test(code));
ok('paper is a solid sheet in the air',
  /background-color:var\(--nw-read-flip\)/.test(ruleBody('.nw-read-face')));

console.log('verify-read-book: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
