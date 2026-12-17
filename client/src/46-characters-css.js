;(() => {
  'use strict';

  // C2 · 人物档案整屏页。所有颜色走主题变量，浅色/深色都跟着宿主走。
  NW.CSS_PARTS = NW.CSS_PARTS || [];
  NW.CSS_PARTS.push(`
.nw-chr{
  --nw-chr-rail:248px;--nw-chr-logs:388px;
  /* R249：整屏层必须自己铺满 root，不能靠 height:100% 排在流里。
     root 是 flex 列，.nw-body 已经把整列吃满；.nw-chr 作为它后面的下一个 flex 项
     会被压成内容高度——真机实测整页只剩 88px、落在编辑页底部，其余全在屏幕外
     （顶栏 y=779，窗口高 900）。大纲页没有这个问题，是因为它的外壳
     .nw-omp 本来就是 position:absolute;inset:0。这里照抄那一套：root 已经被
     .nw-root.nw-charactering 提到视口上，这一层绝对定位铺满它即可。 */
  position:absolute;inset:0;z-index:30;
  display:flex;flex-direction:column;min-height:0;
  background:
    radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, var(--nw-brand) 5%, transparent), transparent 58%),
    var(--nw-bg);
  color:var(--nw-fg);font-family:var(--nw-ui-font);overflow:hidden;
}
.nw-chr *{box-sizing:border-box;}
.nw-chr button{font-family:inherit;}

/* ---------------------------------------------------------------- top bar */
.nw-chr-top{
  flex:0 0 auto;display:flex;align-items:center;gap:var(--nw-sp-2);
  height:56px;padding:0 var(--nw-sp-3);border-bottom:1px solid var(--nw-line);
  background:color-mix(in srgb, var(--nw-bg) 88%, transparent);
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
}
.nw-chr-back{
  display:inline-flex;align-items:center;gap:4px;padding:5px 9px 5px 6px;
  border:1px solid transparent;border-radius:var(--nw-r-control);background:transparent;
  color:var(--nw-fg-soft);font-size:12px;cursor:pointer;
}
.nw-chr-back:hover{background:var(--nw-surface-2);color:var(--nw-fg);}
.nw-chr-back:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}
.nw-chr-brand{display:flex;align-items:baseline;gap:8px;min-width:0;white-space:nowrap;overflow:hidden;}
.nw-chr-book{
  font-family:var(--nw-serif-font,var(--nw-ui-font));font-size:15px;font-weight:600;
  color:var(--nw-fg);max-width:26vw;overflow:hidden;text-overflow:ellipsis;
}
.nw-chr-slash{color:var(--nw-line-strong);font-size:12px;}
.nw-chr-brand strong{font-size:13px;font-weight:600;letter-spacing:.02em;}
.nw-chr-brand em{
  font-style:normal;font-size:11.5px;color:var(--nw-fg-soft);padding-left:10px;
  border-left:1px solid var(--nw-line);max-width:22vw;overflow:hidden;text-overflow:ellipsis;
}
.nw-chr-topacts{margin-left:auto;display:flex;align-items:center;gap:8px;}
.nw-chr-topcount{font-size:11px;color:var(--nw-fg-soft);font-variant-numeric:tabular-nums;white-space:nowrap;}
.nw-chr-close{
  width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;
  border:1px solid var(--nw-line);border-radius:8px;background:transparent;color:var(--nw-fg-soft);cursor:pointer;
}
.nw-chr-close:hover{background:var(--nw-surface-2);color:var(--nw-fg);}
.nw-chr-close:focus-visible{outline:2px solid var(--nw-brand);outline-offset:1px;}

/* ------------------------------------------------------------ notice/error */
.nw-chr-notice,.nw-chr-error{
  flex:0 0 auto;display:flex;align-items:center;gap:8px;margin:8px var(--nw-sp-3) 0;
  padding:7px 10px;border-radius:9px;font-size:12px;line-height:1.5;animation:nw-chr-in 160ms ease both;
}
.nw-chr-notice{background:color-mix(in srgb, var(--nw-ok) 9%, transparent);border:1px solid color-mix(in srgb, var(--nw-ok) 26%, transparent);color:var(--nw-fg);}
.nw-chr-notice .nw-chr-iconbtn{margin-left:auto;}
.nw-chr-error{background:color-mix(in srgb, var(--nw-danger) 8%, transparent);border:1px solid color-mix(in srgb, var(--nw-danger) 26%, transparent);color:var(--nw-fg);}
.nw-chr-error .nw-chr-iconbtn{margin-left:auto;}

/* ------------------------------------------------------------------ columns */
.nw-chr-cols{
  flex:1 1 auto;min-height:0;display:grid;
  grid-template-columns:var(--nw-chr-rail) minmax(0,1fr) var(--nw-chr-logs);
}
.nw-chr-rail,.nw-chr-logs,.nw-chr-main{min-height:0;min-width:0;}

/* --------------------------------------------------------------------- rail */
.nw-chr-rail{
  display:flex;flex-direction:column;gap:10px;padding:14px 10px 10px;
  border-right:1px solid var(--nw-line);
  background:color-mix(in srgb, var(--nw-fg) 2.4%, var(--nw-bg));
}
.nw-chr-railhead{display:flex;align-items:center;gap:8px;padding:0 6px;}
.nw-chr-eyebrow{
  font-size:11px;font-weight:600;letter-spacing:.16em;color:var(--nw-fg-soft);
}
.nw-chr-count{
  margin-left:auto;font-size:10.5px;line-height:18px;padding:0 7px;border-radius:999px;
  background:var(--nw-surface-2);color:var(--nw-fg-soft);font-variant-numeric:tabular-nums;
}
.nw-chr-search{
  display:flex;align-items:center;gap:6px;padding:0 9px;height:32px;margin:0 2px;
  border:1px solid var(--nw-line);border-radius:9px;background:var(--nw-bg);color:var(--nw-fg-soft);
}
/* R250：搜索框聚焦时不再画任何外框（用户点名：一点进去就多出一个外边框）。
   原来这里会把边线换成品牌色、再往框外长一圈 3px 光环——两样都撤掉：
   聚焦后框子外观与平时完全一样，只剩输入光标。输入框本身一直是 outline:none，
   不会再叠一圈。 */
.nw-chr-search:focus-within{border-color:var(--nw-line);box-shadow:none;}
.nw-chr-input{
  width:100%;height:30px;padding:0 9px;border:1px solid var(--nw-line);border-radius:8px;
  background:var(--nw-bg);color:var(--nw-fg);font:inherit;font-size:12px;outline:none;
}
.nw-chr-searchinput{border:0;background:transparent;height:30px;padding:0;box-shadow:none;}
.nw-chr-searchinput:focus{border:0;box-shadow:none;}
.nw-chr-filters{display:flex;gap:2px;padding:0 2px;}
.nw-chr-filter{
  flex:1 1 0;height:26px;display:inline-flex;align-items:center;justify-content:center;gap:4px;
  border:0;border-radius:7px;background:transparent;cursor:pointer;
  font-size:11px;color:var(--nw-fg-soft);white-space:nowrap;
}
.nw-chr-filternum{font-size:9px;line-height:1;color:var(--nw-fg-soft);opacity:.65;font-variant-numeric:tabular-nums;}
.nw-chr-filter[data-on="1"] .nw-chr-filternum{opacity:.9;}
.nw-chr-filter:hover{background:var(--nw-surface-2);color:var(--nw-fg);}
.nw-chr-filter[data-on="1"]{background:var(--nw-bg);color:var(--nw-fg);font-weight:600;box-shadow:var(--nw-shadow-1);}
.nw-chr-filter:focus-visible{outline:2px solid var(--nw-brand);outline-offset:0;}
.nw-chr-list{
  flex:1 1 auto;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:2px;
  padding:2px 0 8px;scrollbar-width:thin;
}
.nw-chr-item{
  display:flex;align-items:center;gap:9px;width:100%;padding:8px 8px;
  border:1px solid transparent;border-radius:9px;background:transparent;text-align:left;cursor:pointer;
  color:var(--nw-fg);
}
.nw-chr-item:hover{background:var(--nw-surface-2);}
.nw-chr-item[data-on="1"]{
  background:var(--nw-bg);border-color:var(--nw-line);
  box-shadow:var(--nw-shadow-1), inset 3px 0 0 var(--nw-brand);
}
.nw-chr-item:focus-visible{outline:2px solid var(--nw-brand);outline-offset:-1px;}
.nw-chr-avatar{
  flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;
  width:34px;height:34px;border-radius:50%;
  background:color-mix(in srgb, var(--nw-brand) 13%, var(--nw-bg));
  color:color-mix(in srgb, var(--nw-brand) 82%, var(--nw-fg));
  font-family:var(--nw-serif-font,var(--nw-ui-font));font-size:15px;font-weight:600;
  border:1px solid color-mix(in srgb, var(--nw-brand) 22%, transparent);
}
.nw-chr-avatar[data-size="sm"]{width:32px;height:32px;font-size:14px;}
.nw-chr-avatar[data-size="lg"]{width:58px;height:58px;font-size:24px;border-radius:15px;}
.nw-chr-avatar[data-tone="0"]{background:color-mix(in srgb, var(--nw-brand) 13%, var(--nw-bg));color:color-mix(in srgb, var(--nw-brand) 82%, var(--nw-fg));border-color:color-mix(in srgb, var(--nw-brand) 22%, transparent);}
.nw-chr-avatar[data-tone="1"]{background:color-mix(in srgb, #3aa69a 14%, var(--nw-bg));color:color-mix(in srgb, #2c8379 84%, var(--nw-fg));border-color:color-mix(in srgb, #3aa69a 24%, transparent);}
.nw-chr-avatar[data-tone="2"]{background:color-mix(in srgb, #c79a3a 15%, var(--nw-bg));color:color-mix(in srgb, #9a7423 84%, var(--nw-fg));border-color:color-mix(in srgb, #c79a3a 26%, transparent);}
.nw-chr-avatar[data-tone="3"]{background:color-mix(in srgb, #8b7bd8 14%, var(--nw-bg));color:color-mix(in srgb, #6d5dbb 84%, var(--nw-fg));border-color:color-mix(in srgb, #8b7bd8 24%, transparent);}
.nw-chr-avatar[data-tone="4"]{background:color-mix(in srgb, #5b8fc7 14%, var(--nw-bg));color:color-mix(in srgb, #44719f 84%, var(--nw-fg));border-color:color-mix(in srgb, #5b8fc7 24%, transparent);}
.nw-chr-avatar[data-tone="5"]{background:color-mix(in srgb, #b47a5a 14%, var(--nw-bg));color:color-mix(in srgb, #8e5c40 84%, var(--nw-fg));border-color:color-mix(in srgb, #b47a5a 24%, transparent);}
.nw-chr-itemmain{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto;}
.nw-chr-itemname{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.nw-chr-itemmeta{font-size:10.5px;color:var(--nw-fg-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.nw-chr-itembadges{display:flex;flex-direction:column;align-items:flex-end;gap:3px;}
.nw-chr-pill{
  display:inline-flex;align-items:center;height:17px;
  font-size:9.5px;line-height:1;padding:0 6px;border-radius:999px;white-space:nowrap;
  background:var(--nw-surface-2);color:var(--nw-fg-soft);font-variant-numeric:tabular-nums;
}
.nw-chr-pill[data-tone="scene"]{background:color-mix(in srgb, var(--nw-brand) 12%, transparent);color:color-mix(in srgb, var(--nw-brand) 86%, var(--nw-fg));}
.nw-chr-dim{font-size:11.5px;color:var(--nw-fg-soft);padding:8px 6px;}

/* --------------------------------------------------------------------- main */
.nw-chr-main{
  overflow:auto;padding:22px 28px 40px;scrollbar-width:thin;
  container-type:inline-size;
}
.nw-chr-blank{
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--nw-fg-soft);
}
.nw-chr-blank h2{margin:6px 0 0;font-size:17px;color:var(--nw-fg);font-weight:600;}
.nw-chr-blank p{margin:0;font-size:12px;max-width:320px;text-align:center;line-height:1.7;}
.nw-chr-blankicon{
  width:64px;height:64px;border-radius:18px;display:flex;align-items:center;justify-content:center;
  background:var(--nw-surface-2);color:var(--nw-fg-soft);
}
.nw-chr-profile{display:flex;align-items:flex-start;gap:14px;padding-bottom:16px;}
.nw-chr-profilemain{min-width:0;flex:1 1 auto;padding-top:2px;}
.nw-chr-nameline{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.nw-chr-nameline h1{
  margin:0;font-family:var(--nw-serif-font,var(--nw-ui-font));font-size:27px;line-height:1.25;
  font-weight:600;letter-spacing:.01em;
}
.nw-chr-subline{margin-top:3px;font-size:12px;color:var(--nw-fg-soft);}
.nw-chr-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;}
.nw-chr-chip{
  font-size:10.5px;line-height:19px;padding:0 7px;border-radius:6px;
  background:var(--nw-surface-2);color:var(--nw-fg-soft);
}
.nw-chr-profileacts{display:flex;gap:6px;flex:0 0 auto;padding-top:4px;}
.nw-chr-facts{
  display:grid;grid-template-columns:repeat(4,minmax(0,1fr));
  border-top:1px solid var(--nw-line);border-bottom:1px solid var(--nw-line);
  margin:0 0 18px;
}
.nw-chr-fact{padding:11px 12px 11px 0;}
.nw-chr-fact + .nw-chr-fact{border-left:1px solid var(--nw-line);padding-left:14px;}
.nw-chr-fact span{display:block;font-size:10px;letter-spacing:.1em;color:var(--nw-fg-soft);margin-bottom:3px;}
.nw-chr-fact strong{display:block;font-size:12.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.nw-chr-tags{display:flex;flex-wrap:wrap;gap:5px;margin:-6px 0 16px;}
.nw-chr-tag{font-size:10.5px;color:color-mix(in srgb, var(--nw-brand) 78%, var(--nw-fg));}
.nw-chr-appears{display:flex;align-items:center;flex-wrap:wrap;gap:5px;margin:-4px 0 16px;}
.nw-chr-appearslabel{font-size:10px;letter-spacing:.1em;color:var(--nw-fg-soft);margin-right:2px;}
.nw-chr-appear{
  display:inline-flex;align-items:baseline;gap:4px;border:1px solid var(--nw-line);border-radius:999px;
  background:var(--nw-bg);color:var(--nw-fg-soft);font-size:10.5px;line-height:19px;padding:0 8px;cursor:pointer;
}
.nw-chr-appear:hover{border-color:color-mix(in srgb, var(--nw-brand) 45%, var(--nw-line));color:var(--nw-fg);}
.nw-chr-appear:focus-visible{outline:2px solid var(--nw-brand);outline-offset:1px;}
.nw-chr-appear em{font-style:normal;font-size:9px;opacity:.7;}
.nw-chr-incoming{display:flex;flex-direction:column;gap:3px;}
.nw-chr-incomingrow{
  display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;padding:6px 9px;border:1px solid var(--nw-line-soft);
  border-radius:8px;background:transparent;color:var(--nw-fg-soft);font-size:11.5px;text-align:left;cursor:pointer;
}
.nw-chr-incomingrow .nw-chr-rello{margin-left:-5px;color:var(--nw-fg);}
.nw-chr-incomingrow:hover{background:var(--nw-surface-2);color:var(--nw-fg);}
.nw-chr-incomingrow strong{font-size:12px;font-weight:600;color:var(--nw-fg);}
.nw-chr-incomingrow em{margin-left:auto;font-style:normal;font-size:9.5px;opacity:.65;}
.nw-chr-incomingrow:focus-visible{outline:2px solid var(--nw-brand);outline-offset:1px;}
.nw-chr-section{margin-top:20px;}
.nw-chr-sectionhead{display:flex;align-items:baseline;gap:8px;margin-bottom:9px;}
.nw-chr-sectionhead h3{margin:0;font-size:12px;font-weight:600;letter-spacing:.08em;color:var(--nw-fg);}
.nw-chr-secnum{font-size:10.5px;color:var(--nw-fg-soft);}
.nw-chr-body{font-family:var(--nw-serif-font,var(--nw-ui-font));font-size:14.5px;line-height:1.95;color:var(--nw-fg);}
.nw-chr-body p{margin:0 0 10px;}
.nw-chr-body p:last-child{margin-bottom:0;}
.nw-chr-emptyline{
  font-size:12px;line-height:1.75;color:var(--nw-fg-soft);
  padding:12px 14px;border:1px dashed var(--nw-line);border-radius:10px;
  background:color-mix(in srgb, var(--nw-fg) 1.4%, transparent);
}
.nw-chr-textbtn{
  margin-left:auto;border:0;background:transparent;color:var(--nw-fg-soft);
  font-size:11px;cursor:pointer;padding:2px 4px;border-radius:5px;
}
.nw-chr-textbtn:hover{color:var(--nw-fg);background:var(--nw-surface-2);}
.nw-chr-textbtn[data-tone="danger"]:hover{color:var(--nw-danger);}
.nw-chr-textbtn:focus-visible{outline:2px solid var(--nw-brand);outline-offset:1px;}
.nw-chr-relations{display:flex;flex-direction:column;gap:6px;}
.nw-chr-rel{
  display:flex;align-items:flex-start;gap:10px;padding:10px 11px;
  border:1px solid var(--nw-line);border-radius:10px;background:var(--nw-bg);
}
.nw-chr-relavatar{
  flex:0 0 auto;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:var(--nw-surface-2);color:var(--nw-fg-soft);
  font-family:var(--nw-serif-font,var(--nw-ui-font));font-size:12px;
}
.nw-chr-relmain{flex:1 1 auto;min-width:0;}
.nw-chr-relline{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;font-size:12.5px;}
.nw-chr-relline strong{font-weight:600;}
.nw-chr-relfrom{color:var(--nw-fg-soft);}
.nw-chr-relarrow{color:var(--nw-line-strong);font-size:11px;}
.nw-chr-rello{margin-left:-5px;color:var(--nw-fg);}
.nw-chr-since{margin-top:2px;font-size:9.5px;color:var(--nw-fg-soft);}
.nw-chr-linkbtn{
  border:0;background:transparent;padding:0;color:color-mix(in srgb, var(--nw-brand) 82%, var(--nw-fg));
  font-size:12.5px;cursor:pointer;text-decoration:underline;text-underline-offset:2px;
}
.nw-chr-linkbtn:disabled{color:var(--nw-fg-soft);text-decoration:none;cursor:default;}
.nw-chr-since{font-size:10px;color:var(--nw-fg-soft);}
.nw-chr-relmain p{margin:4px 0 0;font-size:11.5px;line-height:1.6;color:var(--nw-fg-soft);}
.nw-chr-iconbtn{
  flex:0 0 auto;width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;
  border:0;border-radius:6px;background:transparent;color:var(--nw-fg-soft);cursor:pointer;
}
.nw-chr-iconbtn:hover{background:var(--nw-surface-2);color:var(--nw-fg);}
.nw-chr-iconbtn:focus-visible{outline:2px solid var(--nw-brand);outline-offset:1px;}
.nw-chr-relform{
  display:flex;flex-direction:column;gap:8px;margin-top:8px;padding:10px;
  border:1px solid var(--nw-line);border-radius:10px;background:var(--nw-panel);
}
.nw-chr-relformgrid{display:grid;grid-template-columns:1fr 1fr;gap:7px;}
.nw-chr-relformgrid > *{min-width:0;}
.nw-chr-relpresets{display:flex;flex-wrap:wrap;gap:5px;}
.nw-chr-chipbtn{
  height:22px;padding:0 8px;border:1px solid var(--nw-line);border-radius:999px;
  background:transparent;color:var(--nw-fg-soft);font:inherit;font-size:10.5px;cursor:pointer;
}
.nw-chr-chipbtn:hover{border-color:color-mix(in srgb, var(--nw-brand) 45%, var(--nw-line));color:var(--nw-fg);}
.nw-chr-chipbtn[data-on="1"]{
  border-color:color-mix(in srgb, var(--nw-brand) 55%, var(--nw-line));
  background:color-mix(in srgb, var(--nw-brand) 9%, transparent);
  color:color-mix(in srgb, var(--nw-brand) 88%, var(--nw-fg));
}
.nw-chr-relform .nw-chr-formacts{grid-column:auto;display:flex;gap:6px;justify-content:flex-end;}
.nw-chr-edithead{display:flex;align-items:center;gap:12px;margin-bottom:16px;}
.nw-chr-editkicker{font-size:13px;font-weight:600;letter-spacing:.04em;}
.nw-chr-dirty{
  padding:1px 6px;border-radius:999px;font-size:9.5px;line-height:15px;
  color:color-mix(in srgb, var(--nw-warn) 86%, var(--nw-fg));
  background:color-mix(in srgb, var(--nw-warn) 12%, transparent);
}
.nw-chr-formgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;margin-bottom:12px;}
.nw-chr-formgroup{
  grid-column:1/-1;margin:2px 0 -2px;padding-bottom:5px;
  border-bottom:1px solid var(--nw-line-soft);
  font-size:10px;font-weight:600;letter-spacing:.14em;color:var(--nw-fg-soft);
}
.nw-chr-formgroup[data-outside="1"]{margin:2px 0 8px;}
.nw-chr-textarea{
  width:100%;padding:9px 11px;border:1px solid var(--nw-line);border-radius:9px;
  background:var(--nw-bg);color:var(--nw-fg);font:inherit;font-size:13px;line-height:1.75;
  resize:vertical;outline:none;
}
.nw-chr-textarea:focus{border-color:var(--nw-brand);box-shadow:0 0 0 3px color-mix(in srgb, var(--nw-brand) 12%, transparent);}
.nw-chr-formacts{display:flex;gap:8px;margin-top:12px;}
.nw-chr-main[data-editing="1"]{padding-bottom:0;}
.nw-chr-main[data-editing="1"] > .nw-chr-formacts{
  position:sticky;bottom:0;z-index:2;justify-content:flex-end;margin:18px -28px 0;padding:12px 28px;
  border-top:1px solid var(--nw-line);
  background:color-mix(in srgb, var(--nw-bg) 94%, transparent);
  backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
}

/* --------------------------------------------------------------------- logs */
.nw-chr-logs{
  display:flex;flex-direction:column;min-height:0;padding:14px 14px 0;
  border-left:1px solid var(--nw-line);
  background:color-mix(in srgb, var(--nw-fg) 2%, var(--nw-bg));
}
.nw-chr-logshead{display:flex;align-items:flex-start;gap:8px;padding:0 2px;}
.nw-chr-logstitle{flex:1 1 auto;min-width:0;}
.nw-chr-logstitle h2{margin:0;font-size:12px;font-weight:600;letter-spacing:.1em;}
.nw-chr-logstitle .nw-chr-count{margin:5px 0 0;display:inline-block;background:transparent;padding:0;font-size:10px;}
.nw-chr-addlog{
  flex:0 0 auto;height:27px;padding:0 9px;border-radius:8px;border:1px solid var(--nw-line);
  background:var(--nw-bg);color:var(--nw-fg);font-size:11px;cursor:pointer;white-space:nowrap;
}
.nw-chr-addlog:hover{border-color:color-mix(in srgb, var(--nw-brand) 45%, var(--nw-line));color:color-mix(in srgb, var(--nw-brand) 82%, var(--nw-fg));}
.nw-chr-addlog:disabled{opacity:.45;cursor:default;}
.nw-chr-addlog:focus-visible{outline:2px solid var(--nw-brand);outline-offset:1px;}
.nw-chr-logfilters{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 2px 0;}
.nw-chr-logcurrent{
  margin:8px 2px 0;padding:5px 8px;border-radius:7px;font-size:10.5px;line-height:1.5;
  color:var(--nw-fg-soft);background:color-mix(in srgb, var(--nw-brand) 6%, transparent);
  border:1px solid color-mix(in srgb, var(--nw-brand) 14%, transparent);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-chr-timeline{
  flex:1 1 auto;min-height:0;overflow:auto;position:relative;margin:12px 0 0;padding:0 2px 18px 18px;
  scrollbar-width:thin;
}
.nw-chr-timeline::before{
  content:"";position:absolute;left:5px;top:6px;bottom:8px;width:1px;
  background:linear-gradient(var(--nw-line), color-mix(in srgb, var(--nw-line) 25%, transparent));
}
.nw-chr-log{position:relative;padding:0 0 14px;}
.nw-chr-log + .nw-chr-log{padding-top:12px;border-top:1px solid var(--nw-line-soft);}
.nw-chr-logdot{
  position:absolute;left:-17px;top:5px;width:7px;height:7px;border-radius:50%;
  background:var(--nw-fg-soft);box-shadow:0 0 0 3px var(--nw-bg);
}
.nw-chr-log[data-kind="event"] .nw-chr-logdot{background:var(--nw-brand);}
.nw-chr-log[data-kind="psych"] .nw-chr-logdot{background:#8b7bd8;}
.nw-chr-log[data-kind="relation"] .nw-chr-logdot{background:#3aa69a;}
.nw-chr-log[data-kind="foreshadow"] .nw-chr-logdot{background:#c79a3a;}
.nw-chr-log[data-kind="item"] .nw-chr-logdot{background:#5b8fc7;}
.nw-chr-log[data-kind="injury"] .nw-chr-logdot{background:var(--nw-danger);}
.nw-chr-loghead{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.nw-chr-logkind{
  font-size:9.5px;line-height:16px;padding:0 5px;border-radius:4px;
  background:var(--nw-surface-2);color:var(--nw-fg-soft);
}
.nw-chr-log[data-kind="event"] .nw-chr-logkind{color:color-mix(in srgb, var(--nw-brand) 88%, var(--nw-fg));background:color-mix(in srgb, var(--nw-brand) 9%, transparent);}
.nw-chr-log[data-kind="injury"] .nw-chr-logkind{color:var(--nw-danger);background:color-mix(in srgb, var(--nw-danger) 8%, transparent);}
.nw-chr-logdate{font-size:10px;color:var(--nw-fg-soft);font-variant-numeric:tabular-nums;}
.nw-chr-logchap{
  margin-left:auto;max-width:52%;border:0;background:transparent;padding:0;font-size:10px;
  color:var(--nw-fg-soft);cursor:pointer;text-decoration:underline;text-underline-offset:2px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-chr-logchap[data-state="none"]{text-decoration:none;opacity:.7;cursor:default;margin-left:auto;}
.nw-chr-logoutline{
  display:inline-flex;align-items:center;gap:3px;max-width:60%;height:17px;padding:0 5px;
  border:1px solid color-mix(in srgb, var(--nw-brand) 18%, var(--nw-line));border-radius:4px;
  background:color-mix(in srgb, var(--nw-brand) 5%, transparent);color:color-mix(in srgb, var(--nw-brand) 74%, var(--nw-fg));
  font-size:9.5px;line-height:1;cursor:pointer;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;
}
.nw-chr-logoutline:hover{background:color-mix(in srgb, var(--nw-brand) 10%, transparent);}
.nw-chr-logtext{margin:5px 0 0;font-size:12.5px;line-height:1.78;color:var(--nw-fg);white-space:pre-wrap;}
.nw-chr-logtags{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;}
.nw-chr-logperson,.nw-chr-logtag{
  font-size:9.5px;line-height:17px;padding:0 6px;border-radius:999px;
  background:var(--nw-surface-2);color:var(--nw-fg-soft);
}
.nw-chr-logperson::before{content:"@";opacity:.6;}
.nw-chr-logtag{color:color-mix(in srgb, var(--nw-brand) 74%, var(--nw-fg));background:transparent;}
.nw-chr-logacts{display:flex;gap:8px;margin-top:3px;opacity:.32;transition:opacity 120ms ease;}
.nw-chr-log:hover .nw-chr-logacts,.nw-chr-log:focus-within .nw-chr-logacts{opacity:1;}
.nw-chr-logacts .nw-chr-textbtn{margin-left:0;font-size:10px;}
.nw-chr-logform{
  flex:0 0 auto;display:flex;flex-direction:column;gap:7px;margin:8px -14px 0;padding:12px 14px 14px;
  border-top:1px solid var(--nw-line);background:var(--nw-bg);box-shadow:0 -10px 24px color-mix(in srgb, var(--nw-fg) 5%, transparent);
  animation:nw-chr-up 180ms cubic-bezier(.2,.7,.2,1) both;
}
.nw-chr-logformhead{display:flex;align-items:center;gap:8px;font-size:12px;}
.nw-chr-logformhead .nw-chr-iconbtn{margin-left:auto;}
.nw-chr-logformrow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px;}
.nw-chr-logformrow[data-single="1"]{grid-template-columns:minmax(0,1fr);}
.nw-chr-minifield{min-width:0;display:flex;align-items:center;gap:7px;font-size:10px;color:var(--nw-fg-soft);}
.nw-chr-minifield > span{flex:0 0 auto;white-space:nowrap;letter-spacing:.04em;}
.nw-chr-minifield > .nw-input{flex:1 1 auto;min-width:0;height:28px;}
.nw-chr-logform .nw-chr-formacts{justify-content:flex-end;margin-top:2px;}
/* C7：打开表单时，右栏只留表单，时间轴让出整块高度，不再被压成一条缝。 */
.nw-chr-logs[data-form="1"]{padding-bottom:0;}
.nw-chr-logs[data-form="1"] .nw-chr-logshead,
.nw-chr-logs[data-form="1"] .nw-chr-logfilters,
.nw-chr-logs[data-form="1"] .nw-chr-logcurrent,
.nw-chr-logs[data-form="1"] .nw-chr-timeline{display:none;}
.nw-chr-logs[data-form="1"] .nw-chr-logform{flex:1 1 auto;margin:0;border-top:0;box-shadow:none;overflow:auto;}
.nw-chr-logformrow .nw-chr-minifield{flex-direction:column;align-items:stretch;gap:4px;}
.nw-chr-logformrow .nw-chr-minifield > .nw-input,
.nw-chr-logformrow .nw-chr-minifield > .nw-select{width:100%;min-width:0;}

@keyframes nw-chr-in{from{opacity:0;transform:translateY(-3px);}to{opacity:1;transform:none;}}
@keyframes nw-chr-up{from{opacity:0;transform:translateY(10px);}to{opacity:1;transform:none;}}

/* ------------------------------------------------------------------ narrow */
@media (max-width:1180px){
  .nw-chr{--nw-chr-rail:220px;--nw-chr-logs:340px;}
  .nw-chr-main{padding:20px 20px 34px;}
  .nw-chr-facts{grid-template-columns:1fr 1fr;}
  .nw-chr-fact:nth-child(3){border-left:0;padding-left:0;}
  .nw-chr-fact:nth-child(n+3){border-top:1px solid var(--nw-line);}
}
@media (max-width:960px){
  .nw-chr{overflow:auto;}
  .nw-chr-cols{
    flex:0 0 auto;height:auto;min-height:0;
    grid-template-columns:220px minmax(0,1fr);grid-template-rows:auto auto auto;
  }
  .nw-chr-main{grid-column:2;grid-row:1;overflow:visible;}
  .nw-chr-logs{
    grid-column:1/-1;grid-row:2;border-left:0;border-top:1px solid var(--nw-line);
    height:auto;min-height:360px;max-height:560px;
  }
  .nw-chr-timeline{max-height:none;}
}
@media (max-width:720px){
  .nw-chr{--nw-chr-rail:100%;}
  .nw-chr-cols{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto auto;}
  .nw-chr-rail{grid-column:1;grid-row:1;max-height:260px;border-right:0;border-bottom:1px solid var(--nw-line);}
  .nw-chr-main{grid-column:1;grid-row:2;padding:18px 16px 30px;}
  .nw-chr-logs{grid-column:1;grid-row:3;}
  .nw-chr-book,.nw-chr-brand em{display:none;}
  .nw-chr-topcount{display:none;}
  .nw-chr-formgrid{grid-template-columns:1fr;}
  .nw-chr-profile{flex-wrap:wrap;}
  .nw-chr-profileacts{width:auto;margin-left:auto;justify-content:flex-end;flex-wrap:wrap;}
  .nw-chr-main[data-editing="1"] > .nw-chr-formacts{margin-left:-16px;margin-right:-16px;padding-left:16px;padding-right:16px;}
}
`);
})();
