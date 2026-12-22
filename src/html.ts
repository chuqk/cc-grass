import type { Theme } from "./svg.js";

export interface ChartDataEntry {
  date: string;
  models: Record<string, number>;
  /** USD per model; null = no unit price known for that model on that day */
  costs?: Record<string, number | null>;
}

export interface HtmlOptions {
  title?: string;
  theme?: Theme;
  chartData?: ChartDataEntry[];
  chartSince?: string;
  chartUntil?: string;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return c;
    }
  });
}

export function renderHtml(svgContent: string, opts: HtmlOptions = {}): string {
  const title = opts.title ?? "cc-grass";
  const theme = opts.theme ?? "dark";
  const bg = theme === "dark" ? "#0d1117" : "#ffffff";
  const fg = theme === "dark" ? "#c9d1d9" : "#1f2328";
  const muted = theme === "dark" ? "#7d8590" : "#57606a";
  const border = theme === "dark" ? "#30363d" : "#d0d7de";
  const chartData = opts.chartData;

  const chartSince = opts.chartSince ?? "";
  const chartUntil = opts.chartUntil ?? "";

  const chartSection =
    chartData && chartData.length > 0
      ? `<div id="cc-chart" style="max-width:100%;margin-top:32px"></div>
<script>
window.__CC_CHART=${JSON.stringify(chartData)};
window.__CC_THEME="${theme}";
window.__CC_SINCE="${chartSince}";
window.__CC_UNTIL="${chartUntil}";
${chartJs()}
</script>`
      : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  html, body { margin: 0; padding: 0; }
  body {
    background: ${bg};
    color: ${fg};
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    padding: 24px;
    box-sizing: border-box;
  }
  .cc-section { max-width: 100%; }
  .cc-section-title { font-size: 14px; color: ${fg}; margin-bottom: 8px; }
  .cc-frame {
    border: 1px solid ${border};
    border-radius: 6px;
    background: ${bg};
  }
  @media (max-width: 800px) {
    .cc-frame { overflow: hidden; }
    .cc-scroll {
      overflow-x: auto;
      scrollbar-width: none;
      -webkit-overflow-scrolling: touch;
    }
    .cc-scroll::-webkit-scrollbar { display: none; }
  }
  .cc-scroll svg rect[data-date]:hover {
    stroke: ${theme === "dark" ? "#ffffff" : "#1f2328"};
    stroke-width: 1;
    cursor: default;
  }
  #cc-grass-scroll > svg > text:first-of-type { display: none; }
  #cc-grass-scroll > svg > rect:first-child,
  #cc-grass-scroll > svg > rect:nth-child(2) { display: none; }
  #cc-grass-scroll > svg { margin-top: -40px; }
  .cc-scroll svg rect[data-week] { cursor: default; }
  .cc-scroll svg rect[data-week]:hover { opacity: 0.85; }
  .cc-legend {
    display: grid;
    row-gap: 3px;
    padding: 12px 0;
    border-top: 1px solid ${theme === "dark" ? "#21262d" : "#d0d7de"};
    font-size: 12px;
    line-height: 17px;
    color: ${fg};
  }
  /* 46px + 6px = the charts' left gutter: row names line up with Mon/Wed/Fri */
  .cc-legend-row {
    display: grid;
    grid-template-columns: 46px 1fr;
    column-gap: 6px;
  }
  .cc-legend-row > div {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(86px, 1fr));
  }
  .cc-legend b, .cc-legend em { color: ${muted}; }
  .cc-legend b { font-weight: 400; text-align: right; }
  .cc-legend em { font-style: normal; margin-left: 4px; }
  .cc-legend span { white-space: nowrap; }
  .cc-legend i {
    width: 10px; height: 10px;
    border-radius: 2px;
    margin-right: 4px;
    display: inline-block;
  }
  .cc-legend button {
    all: unset;
    color: ${muted};
    cursor: pointer;
    justify-self: start;
  }
  .cc-legend button:hover { color: ${fg}; }
  .cc-legend button:focus-visible { outline: 2px solid #2f81f7; border-radius: 2px; }
  .cc-legend .cc-wide { grid-column: span 2; }
  .cc-legend .cc-folded { display: none; }
  .cc-legend .cc-open { display: flex; flex-wrap: wrap; gap: 0 14px; }
  .cc-legend .cc-open .cc-folded { display: inline; }
  @media (max-width: 800px) {
    .cc-legend { row-gap: 6px; padding-right: 12px; }
    .cc-legend-row > div { display: flex; flex-wrap: wrap; gap: 0 12px; }
  }
</style>
</head>
<body>
<div class="cc-section" id="cc-grass-section">
  <div class="cc-section-title" id="cc-grass-title"></div>
  <div class="cc-frame">
    <div class="cc-scroll" id="cc-grass-scroll">
${svgContent}
    </div>
  </div>
</div>
${chartSection}
<script>
(function(){
  var svg=document.querySelector('#cc-grass-scroll svg');
  if(!svg)return;
  var t=svg.querySelector('text');
  if(t)document.getElementById('cc-grass-title').textContent=t.textContent;
  var gf=document.querySelector('#cc-grass-section .cc-frame');
  if(gf&&window.innerWidth>800)gf.style.width=svg.getAttribute('width')+'px';
  document.querySelectorAll('.cc-scroll').forEach(function(el){
    el.scrollLeft=el.scrollWidth;
  });
})();
</script>
</body>
</html>
`;
}

function chartJs(): string {
  return `(function(){
var D=window.__CC_CHART;
if(!D||!D.length)return;
var isDark=window.__CC_THEME==='dark';
var C={
  text:isDark?'#7d8590':'#57606a',
  bold:isDark?'#c9d1d9':'#1f2328',
  border:isDark?'#30363d':'#d0d7de',
  bg:isDark?'#0d1117':'#ffffff',
  grid:isDark?'#21262d':'#d0d7de',
  tipBg:isDark?'#1c2128':'#ffffff',
  tipBorder:isDark?'#30363d':'#d0d7de',
  cellStroke:isDark?'rgba(255,255,255,0.05)':'rgba(27,31,36,0.06)'
};
var CELL=10,GAP=3,STRIDE=13;
var BPAD=16,OPAD=8,LPAD=28;
var gridLeft=OPAD+BPAD+LPAD;
// One hue per family, dark -> light in even lightness steps. A model's shade is
// its place in its legend row, so newer is always darker. The three GPT rows
// share one hue: Astra takes the dark end, Sol the middle, the rest the light
// end. Never pin a shade to a model name: new releases then get whatever shade
// is left over and land out of order.
var RAMP={
  'Fable':['#be185d','#dd2d7a','#eb599d','#f67fbd','#f9a8d4'],
  'Opus':['#9a3412','#c8470d','#ed6814','#ff9843','#ffcb8b'],
  'Sonnet':['#1d4ed8','#2b6cee','#478cf7','#6da9fb','#93c5fd'],
  'Haiku':['#15803d','#1b9e4b','#20bc5a','#55d780','#86efac'],
  'GPT':['#5b21b6','#7c3aed','#9772f8','#b5a0fc','#d6ccfe']
};
// Past this many versions, the oldest ones share the lightest shade.
var SHADES=8;
var PAL={'Synthetic':'#4b5563'};
var EX=['#6b7280','#9ca3af','#fbbf24','#e5e7eb'];
var ei=0;
function gc(n){return PAL[n]||(PAL[n]=EX[ei++%EX.length]);}
function shade(ramp,t){
  var p=t*(ramp.length-1),i=Math.min(Math.floor(p),ramp.length-2);
  return'#'+[1,3,5].map(function(o){
    var a=parseInt(ramp[i].slice(o,o+2),16),b=parseInt(ramp[i+1].slice(o,o+2),16);
    return('0'+Math.round(a+(b-a)*(p-i)).toString(16)).slice(-2);
  }).join('');
}
// list is in legend order (see byRow). Families with few versions stay in the
// vivid middle of the ramp.
function assignColors(list){
  var fams={};
  list.forEach(function(n){var f=mfam(n);if(RAMP[f])(fams[f]=fams[f]||[]).push(n);});
  Object.keys(fams).forEach(function(f){
    var k=Math.min(fams[f].length,SHADES)-1;
    var step=k?Math.min(0.4,1/k):0,start=(1-k*step)/2;
    fams[f].forEach(function(n,i){PAL[n]=shade(RAMP[f],Math.min(1,start+i*step));});
  });
}
function norm(r){
  var s=r.replace(/\\[.*\\]$/,'');
  if(s==='<synthetic>')return'Synthetic';
  var m=s.match(/^claude-(\\w+)-(.+)$/);
  if(m)return m[1][0].toUpperCase()+m[1].slice(1)+' '+m[2].replace(/-\\d{8}$/,'').replace(/-/g,'.');
  var g=s.match(/^gpt-(\\d+(?:\\.\\d+)?[a-z]?)(?:-(.+))?$/);
  if(g)return'GPT '+g[1]+(g[2]?' '+g[2]:'');
  return r;
}
function fmt(n){
  if(n<1000)return String(Math.round(n));
  if(n<1e6)return(n/1e3).toFixed(0)+'k';
  if(n<1e9)return(n/1e6).toFixed(1).replace(/\\.0$/,'')+'m';
  return(n/1e9).toFixed(1).replace(/\\.0$/,'')+'b';
}
var wm={},wcm={};
D.forEach(function(d){
  var dt=new Date(d.date+'T12:00:00');
  var sun=new Date(dt);sun.setDate(dt.getDate()-dt.getDay());
  var k=sun.toISOString().slice(0,10);
  if(!wm[k])wm[k]={};
  if(!wcm[k])wcm[k]={};
  Object.keys(d.models).forEach(function(raw){
    var n=norm(raw);wm[k][n]=(wm[k][n]||0)+d.models[raw];
  });
  if(d.costs){Object.keys(d.costs).forEach(function(raw){
    var n=norm(raw),c=d.costs[raw];
    if(c===null){wcm[k][n]=null;return;}
    if(wcm[k][n]===null)return;
    wcm[k][n]=(wcm[k][n]||0)+c;
  });}
});
var allWeekKeys=[];
if(window.__CC_SINCE&&window.__CC_UNTIL){
  var sd=new Date(window.__CC_SINCE+'T12:00:00');
  sd.setDate(sd.getDate()-sd.getDay());
  var ed=new Date(window.__CC_UNTIL+'T12:00:00');
  while(sd<=ed){allWeekKeys.push(sd.toISOString().slice(0,10));sd.setDate(sd.getDate()+7);}
}else{
  allWeekKeys=Object.keys(wm).sort();
}
var weeks=allWeekKeys.map(function(k){return{week:k,models:wm[k]||{},costs:wcm[k]||{}};});
if(!weeks.length)return;
var totals={};
weeks.forEach(function(w){
  Object.keys(w.models).forEach(function(m){totals[m]=(totals[m]||0)+w.models[m];});
});
// Legend rows, top to bottom; bars stack in the same order. GPT is split by
// line, and what is left of it shares one row with Codex's review model.
var ROWS=['Fable','Opus','Sonnet','Haiku','Astra','Sol','GPT','Other'];
function mfam(n){return n.split(' ')[0]||'?';}
function mver(n){return parseFloat(n.split(' ')[1])||0;}
function rowOf(n){
  var line=n.match(/^GPT \\S+ (astra|sol)\\b/);
  if(line)return line[1]==='sol'?'Sol':'Astra';
  if(n==='codex-auto-review')return'GPT';
  return ROWS.indexOf(mfam(n))<0?'Other':mfam(n);
}
function labelOf(n){
  var r=rowOf(n);
  if(r==='Astra'||r==='Sol')return n.slice(4).replace(/ (astra|sol)-?/,' ').trim();
  return mfam(n)===r?n.slice(r.length+1):n;
}
function byRow(a,b){
  return ROWS.indexOf(rowOf(a))-ROWS.indexOf(rowOf(b))||mver(b)-mver(a)||(a<b?-1:a>b?1:0);
}
// Models under 0.1% of all tokens barely show in the bars, so a row folds them
// behind "+N" (unless there is only one to hide).
function legendRows(list,totals){
  var sum=0,rows=[];
  list.forEach(function(n){sum+=totals[n];});
  ROWS.forEach(function(r){
    var ms=list.filter(function(n){return rowOf(n)===r;});
    var small=ms.filter(function(n){return totals[n]<sum*0.001;});
    if(ms.length)rows.push({name:r,models:ms,folded:small.length>1?small:[]});
  });
  return rows;
}
var models=Object.keys(totals).sort(byRow);
assignColors(models);
var gs=document.querySelector('#cc-grass-scroll svg');
var svgW=gs?+gs.getAttribute('width'):762;
var gridRight=gridLeft+weeks.length*STRIDE-GAP;
var CHART_H=200;
var barTop=BPAD;
var barBot=barTop+CHART_H;
var monthY=barBot+16;
var svgH=monthY+10;
var maxS=0;
weeks.forEach(function(w){var s=0;Object.keys(w.models).forEach(function(m){s+=w.models[m];});if(s>maxS)maxS=s;});
if(!maxS)return;
var ns='http://www.w3.org/2000/svg';
function el(tag,a){var e=document.createElementNS(ns,tag);Object.keys(a).forEach(function(k){e.setAttribute(k,String(a[k]));});return e;}
var FONT="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
var svg=el('svg',{width:svgW,height:svgH,viewBox:'0 0 '+svgW+' '+svgH,'font-family':FONT});
svg.appendChild(el('rect',{width:svgW,height:svgH,fill:C.bg}));
var ticks=4;
for(var i=0;i<=ticks;i++){
  var v=(maxS/ticks)*i;
  var y=barTop+CHART_H-(v/maxS)*CHART_H;
  svg.appendChild(el('line',{x1:gridLeft,x2:gridRight,y1:y,y2:y,stroke:C.grid,'stroke-dasharray':i===0?'none':'2,2'}));
  if(i>0){var t=el('text',{x:gridLeft-6,y:y+4,fill:C.text,'font-size':'11','text-anchor':'end'});t.textContent=fmt(v);svg.appendChild(t);}
}
var MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var lastMon=-1;
weeks.forEach(function(w,idx){
  var x=gridLeft+idx*STRIDE;
  var yPos=barBot;
  var dt=new Date(w.week+'T12:00:00');
  var mon=dt.getMonth();
  if(mon!==lastMon){lastMon=mon;var ml=el('text',{x:x,y:monthY,fill:C.text,'font-size':'12'});ml.textContent=MON[mon];svg.appendChild(ml);}
  models.forEach(function(model){
    var tokens=w.models[model]||0;
    if(!tokens)return;
    var h=Math.max(0.5,(tokens/maxS)*CHART_H);
    yPos-=h;
    var rect=el('rect',{x:x,y:yPos,width:CELL,height:h,fill:gc(model),rx:'1','data-week':String(idx),'data-model':model});
    svg.appendChild(rect);
  });
});
var tip=document.createElement('div');
tip.style.cssText='position:fixed;display:none;pointer-events:none;background:'+C.tipBg+';border:1px solid '+C.tipBorder+';border-radius:6px;padding:8px 12px;font-size:12px;color:'+C.bold+';z-index:9999;white-space:pre;line-height:1.6;box-shadow:0 2px 8px rgba(0,0,0,0.3);';
document.body.appendChild(tip);
svg.addEventListener('mousemove',function(e){
  var tgt=e.target;
  if(tgt.tagName==='rect'&&tgt.hasAttribute('data-week')){
    var wi=+tgt.getAttribute('data-week');
    var hm=tgt.getAttribute('data-model');
    var w=weeks[wi];if(!w)return;
    var total=0;Object.keys(w.models).forEach(function(m){total+=w.models[m];});
    var totalCost=0,unpriced=0;
    Object.keys(w.costs).forEach(function(m){if(w.costs[m]===null)unpriced++;else totalCost+=w.costs[m];});
    var costStr=totalCost>0?' \\u2248 $'+totalCost.toFixed(2)+(unpriced?'+':''):'';
    var lines=[w.week+' \\u2014 '+fmt(total)+' tokens'+costStr];
    models.forEach(function(m){
      if(!w.models[m])return;
      var pct=Math.round(w.models[m]/total*100);
      var mc=w.costs[m];
      var mcStr=mc===null?' (price n/a)':(mc>0?' $'+mc.toFixed(2):'');
      var pre=m===hm?'\\u25b8 ':'  ';
      lines.push(pre+m+': '+fmt(w.models[m])+' ('+pct+'%)'+mcStr);
    });
    tip.textContent=lines.join('\\n');
    tip.style.display='block';
    var tx=e.clientX+14;
    var ty=e.clientY-10;
    if(tx+tip.offsetWidth>window.innerWidth-8)tx=e.clientX-tip.offsetWidth-14;
    if(ty+tip.offsetHeight>window.innerHeight-8)ty=e.clientY-tip.offsetHeight-10;
    tip.style.left=tx+'px';tip.style.top=ty+'px';
  }
});
svg.addEventListener('mouseleave',function(){tip.style.display='none';});
var ctr=document.getElementById('cc-chart');
var section=document.createElement('div');
section.className='cc-section';
var titleDiv=document.createElement('div');
titleDiv.className='cc-section-title';
titleDiv.textContent='Token usage by model';
section.appendChild(titleDiv);
var frame=document.createElement('div');
frame.className='cc-frame';
var scroll=document.createElement('div');
scroll.className='cc-scroll';
scroll.appendChild(svg);
frame.appendChild(scroll);
var leg=document.createElement('div');
leg.className='cc-legend';
function add(parent,tag,text,cls){
  var e=document.createElement(tag);
  if(text)e.textContent=text;
  if(cls)e.className=cls;
  return parent.appendChild(e);
}
legendRows(models,totals).forEach(function(r){
  var row=add(leg,'div','','cc-legend-row');
  add(row,'b',r.name);
  var list=add(row,'div');
  r.models.forEach(function(m){
    var label=labelOf(m),n=totals[m];
    var item=add(list,'span','',r.folded.indexOf(m)>=0?'cc-folded':label.length>6?'cc-wide':'');
    add(item,'i').style.background=gc(m);
    item.appendChild(document.createTextNode(label));
    add(item,'em',n>=1e8&&n<9.995e8?Math.round(n/1e6)+'m':fmt(n));
  });
  if(!r.folded.length)return;
  var more=add(list,'button','+'+r.folded.length);
  more.type='button';
  more.title=r.folded.map(function(m){return m+' ('+fmt(totals[m])+')';}).join('\\n');
  more.setAttribute('aria-expanded','false');
  more.onclick=function(){
    var open=list.classList.toggle('cc-open');
    more.textContent=open?'less':'+'+r.folded.length;
    more.setAttribute('aria-expanded',String(open));
  };
});
frame.appendChild(leg);
section.appendChild(frame);
ctr.appendChild(section);
if(window.innerWidth>800)frame.style.width=svgW+'px';
scroll.scrollLeft=scroll.scrollWidth;
})();`;
}
