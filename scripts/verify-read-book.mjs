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
  /perspective:7200px/.test(flip), 'still perspective:none — a page reads as a card');
ok('the flip layer is cropped to the sheet, not the stage',
  /top:var\(--nw-read-air, ?18px\);bottom:var\(--nw-read-air, ?18px\)/.test(flip),
  'the leaf may fly out of its book');
ok('perspective is centred on the fold', /perspective-origin:50% 50%/.test(flip));
// R245：纸是一整张刚体，只绕书脊转一个角度；位移会让落页差半个像素。
ok('the leaf still turns on one hinge',
  /leaf\.style\.transform = 'rotateY\(' \+ angle\.toFixed\(2\) \+ 'deg\)';/.test(code));
ok('nothing else moves the leaf in z', !/translateZ|rotateX/.test(code.slice(
  code.indexOf('const poseFlip'), code.indexOf('const turnCurve'))));
// R245：试过把纸拆成 12 条竖带做几何弯曲，条带之间的竖缝在静止/翻页时都会把
// 字切开，已撤回。守两件事：DOM 里没有分条带；背面是 rotateY(180deg) 的真 3D 反面。
ok('the sheet is one rigid plane again, not a strip accordion',
  !/nw-read-strip/.test(code) && !/leafStrips/.test(code));
ok('each face fills the leaf',
  /width:100%/.test(ruleBody('.nw-read-face')) && /overflow:hidden/.test(ruleBody('.nw-read-face')));
ok('the back face is printed on the reverse side',
  /transform:rotateY\(180deg\)/.test(ruleBody('.nw-read-face[data-face="back"]')));
ok('the leaf keeps 3D so the back face shows through',
  /transform-style:preserve-3d/.test(ruleBody('.nw-read-leaf')));

// ③ 纸的厚度与影 -----------------------------------------------------------
ok('cast shadow has a contact layer', /\.nw-read-cast::before\{/.test(code));
ok('cast shadow has a spill layer', /\.nw-read-cast::after\{/.test(code));
// R243：影子的锚点改成绝对量（自由边**在屏幕上**的位置），不再是 660px 半宽 + 符号。
// 带透视之后 cos 是不够的：纸往读者这边转会把自由边放大（40° 时 0.77 变成 1.15），
// 只按 cos 算出来的影子整个缩在纸底下——实拍里就是「影子永远看不见」。
ok('cast is placed by the free edge every frame',
  /cast\.style\.setProperty\('--nw-cast-x', edgeX\.toFixed\(1\) \+ 'px'\)/.test(code)
  && /const edgeX = halfW \+ side \* leafW \* cosA \* mag/.test(code)
  && /const mag = persp \/ Math\.max\(400, persp - z\)/.test(code));
ok('the cast uses the same perspective as the flip layer',
  /const persp = 7200;/.test(code));
ok('the cast layers grow out of that anchor',
  /left:calc\(50% \+ var\(--nw-cast-x\)\)/.test(code)
  && !/translateX\(-50%\)/.test(ruleBody('.nw-read-cast')));
ok('shadow appears before the page is upright',
  /const shade = Math\.pow\(Math\.max\(0, swing\), 0\.75\)/.test(code));
ok('free edge is a cut, not a smear',
  countOf('color-mix(in srgb, #fff 52%, transparent) 1px') === 2,
  'want both faces to carry the paper-core highlight');
// R243：卷边收到空白页边那一档。56~102px 时它盖住自由边往里两三个字。
ok('the edge roll stays on the margin',
  /width:calc\(16px \+ var\(--nw-curl, 0\) \* 26px\)/.test(ruleBody('.nw-read-roll')),
  'the roll has grown back over the type');
// R243/R245：纸面的「弯」靠四处一起走：折痕明暗、会走的高光、卷边宽度/浓度。
// 全部由 poseFlip 每帧写到 leaf 的自定义属性上（一帧一次），子层用 CSS 读。
ok('the bend is fed once per frame',
  /leaf\.style\.setProperty\('--nw-swing', swing\.toFixed\(3\)\)/.test(code)
  && /leaf\.style\.setProperty\('--nw-curl', swing\.toFixed\(3\)\)/.test(code));
ok('the bend drives the fold shading',
  /transform:scaleX\(var\(--nw-swing, 0\)\)/.test(ruleBody('.nw-read-shade')));
ok('the bend drives the edge roll',
  /setProperty\('--nw-roll-o', \(0\.92 \* swing\)\.toFixed\(3\)\)/.test(code)
  && /setProperty\('--nw-roll-x', \(0\.34 \+ 0\.66 \* swing\)\.toFixed\(4\)\)/.test(code));
ok('the bend is mirrored for the other direction',
  /\[data-dir="back"\] \.nw-read-face\[data-face="front"\] \.nw-read-roll/.test(code)
  && /\[data-dir="fwd"\] \.nw-read-face\[data-face="back"\] \.nw-read-roll/.test(code));
ok('a turn is slow enough to read', /Math\.round\(780 \* \(span \/ 180\)\)/.test(code));
// R216 / R243：高光要跟着弯走。停着不动的光是印上去的，跟着角度走的才像纸面在转。
ok('the highlight travels with the bend',
  /setProperty\('--nw-sheen-o', \(0\.52 \* swing\)\.toFixed\(3\)\)/.test(code)
  && /setProperty\('--nw-sheen-x', \(-8 \+ 62 \* swing\)\.toFixed\(2\) \+ '%'\)/.test(code));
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
  /spine\.style\.opacity = \(0\.7 \+ 0\.3 \* swing\)\.toFixed\(3\)/.test(code));
ok('the spine element is the one that darkens', /className: 'nw-read-spine',[\s\S]{0,40}?ref: spineRef,/.test(code));
// R243：纸就是书页纸。面自带高光时，整张纸比它下面那张亮一档，读成「白卡片」。
ok('paper is the same paper as the page',
  /background-color:var\(--nw-read-paper\)/.test(ruleBody('.nw-read-face'))
  && !/background-color:var\(--nw-read-flip\)/.test(ruleBody('.nw-read-face')));
ok('the sheen layer exists in the DOM', /className: 'nw-read-sheen'/.test(code));
ok('the sheen is inside the face', /\.nw-read-sheen\{/.test(code)
  && /\.nw-read-face\[data-face="back"\][\s\S]{0,600}?\.nw-read-sheen/.test(code));
// 90° 换面：整张刚体纸由 backface-visibility 切换正反面，不再逐条带切 visibility。
ok('faces are switched by 3D backface visibility',
  /backface-visibility:hidden/.test(ruleBody('.nw-read-face'))
  && !/front\.__nwV/.test(code));
// 落地：纸拍在纸上不是「被气垫放下」，落定的余震必须有，而且要连着弯一起抖。
ok('the sheet lands with a flutter',
  /Math\.sin\(u \* Math\.PI \* 3\) \* 0\.55/.test(code) && /applyCurl\(Math\.abs\(amp\)\)/.test(code));
// 起手不能挤成一团、落地不能减速到 0：速度曲线积分出来的位移。
ok('the turn has a hand, then air, then gravity',
  /const ramp = 0\.085/.test(code) && /const gravity = 6/.test(code)
  && /f\[i\] \/= total/.test(code));

console.log('verify-read-book: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
