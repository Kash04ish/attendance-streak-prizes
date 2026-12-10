// Builds the guided demo from the canvas .dc.html sources in ./src into ./docs.
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const src = path.join(here, 'src');
const out = path.join(here, 'docs');

const FLOW = [
  { stem: 'Feed', page: 'index.html', name: 'Home feed' },
  { stem: 'Leaderboard', page: 'Leaderboard.html', name: 'Attendance leaderboard' },
  { stem: 'Main', page: 'Main.html', name: '100-day card' },
  { stem: 'Card200', page: 'Card200.html', name: '200-day card' },
  { stem: 'CardYear', page: 'CardYear.html', name: 'Full-year card' },
  { stem: 'FeedAnnouncements', page: 'FeedAnnouncements.html', name: 'School announcements' },
  { stem: 'PrizeList', page: 'prize-list.html', name: 'Prize list' }
];
const pageOf = { Prizes: 'prize-list.html' };
const CARDS = ['Main', 'Card200', 'CardYear'];
const V = '?v=' + Date.now().toString(36);
for (const s of FLOW) pageOf[s.stem] = s.page;

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
for (const f of fs.readdirSync(path.join(src, 'assets'))) fs.copyFileSync(path.join(src, 'assets', f), path.join(out, 'assets', f));
fs.copyFileSync(path.join(here, 'dc-lite.js'), path.join(out, 'dc-lite.js'));
fs.writeFileSync(path.join(out, '.nojekyll'), '');

const TOUR_CSS = `html,body{margin:0;height:100%}
body{background:#E7E4E0;display:flex;align-items:center;justify-content:center;min-height:100vh}
.phone{width:390px;height:min(844px,calc(100vh - 32px));border:12px solid #141414;border-radius:52px;overflow:hidden;display:flex;flex-direction:column;background:#FFFFFF;box-shadow:0 24px 60px rgba(0,0,0,.25)}
.screen{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;scrollbar-width:none}
.screen::-webkit-scrollbar{display:none}
#app{flex:1 0 auto;display:flex;justify-content:center;background:#EFEFF1}
#app>*{flex-shrink:0}
body.card #app{align-items:center;background:#1C1B1F}
@media (max-width:520px){body{display:block}.phone{width:100vw;height:100vh;height:100dvh;border:0;border-radius:0;box-shadow:none}}
.tour{flex-shrink:0;display:flex;justify-content:center;padding:0 0 env(safe-area-inset-bottom);background:#231F20;font-family:Inter,system-ui,sans-serif}
.tour-in{width:100%;max-width:430px;box-sizing:border-box;min-height:68px;padding:10px 12px;display:flex;align-items:center;gap:10px}
.tour a{text-decoration:none}
.tour-back{min-width:44px;min-height:44px;display:flex;align-items:center;justify-content:center;border-radius:22px;color:#FFFFFF;font-size:22px}
.tour-back[aria-disabled=true]{visibility:hidden}
.tour-mid{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.tour-step{font-size:11px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:#C9C5C6}
.tour-name{font-size:15px;font-weight:700;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tour-next{flex-shrink:0;min-height:44px;padding:0 18px;border-radius:22px;background:#BB2139;color:#FFFFFF;font-size:15px;font-weight:700;display:flex;align-items:center;gap:4px}`;

function tourBar(i) {
  const prev = FLOW[i - 1];
  const next = FLOW[i + 1];
  const back = prev ? `<a class="tour-back" href="${prev.page}${V}" aria-label="Back to ${prev.name}">‹</a>` : '<a class="tour-back" aria-disabled="true">‹</a>';
  const fwd = next ? `<a class="tour-next" href="${next.page}${V}" aria-label="Next: ${next.name}">Next ›</a>` : `<a class="tour-next" href="${FLOW[0].page}${V}">Start over</a>`;
  return `<nav class="tour" aria-label="Demo steps"><div class="tour-in">${back}<div class="tour-mid"><span class="tour-step">Step ${i + 1} of ${FLOW.length}</span><span class="tour-name">${FLOW[i].name}</span></div>${fwd}</div></nav>`;
}

function rewrite(html) {
  html = html.replace(/href="([A-Za-z0-9_-]+)\.dc\.html"/g, (_, s) => `href="${pageOf[s] || 'index.html'}${V}"`);
  return html.replace(/\/_blob\/([a-f0-9]+)/g, 'assets/$1.png');
}

function buildScreen(i) {
  const { stem, page } = FLOW[i];
  const html = rewrite(fs.readFileSync(path.join(src, stem + '.dc.html'), 'utf8'));
  const lang = (html.match(/<html lang="([^"]+)"/) || [0, 'en'])[1];
  const title = (html.match(/<title>([^<]*)<\/title>/) || [0, 'Attendance streak prizes'])[1];
  const xdc = html.slice(html.indexOf('<x-dc>') + 6, html.lastIndexOf('</x-dc>'));
  const helmet = (xdc.match(/<helmet>([\s\S]*?)<\/helmet>/) || [0, ''])[1];
  const body = xdc.replace(/<helmet>[\s\S]*?<\/helmet>/, '');
  const scriptTag = html.match(/<script type="text\/x-dc" data-dc-script( data-props='[^']*')?>([\s\S]*?)<\/script>/);
  const props = scriptTag && scriptTag[1] ? scriptTag[1] : '';
  const code = scriptTag ? scriptTag[2] : 'class Component extends DCLogic {}';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#231F20">
<title>${title}</title>
${helmet.trim()}
<style>html{-webkit-tap-highlight-color:transparent}
${TOUR_CSS}</style>
</head>
<body${CARDS.includes(stem) ? ' class="card"' : ''}>
<div class="phone">
<div class="screen"><div id="app"></div></div>
${tourBar(i)}
</div>
<template id="tpl">${body}</template>
<script type="text/x-dc" id="logic"${props}>${code}</script>
<script src="dc-lite.js${V}"></script>
</body>
</html>
`;
}

function prizeSvg(prizesHtml, label) {
  const m = prizesHtml.match(new RegExp(`<svg[^>]*aria-label="${label}"[\\s\\S]*?</svg>`));
  if (!m) throw new Error('missing prize image: ' + label);
  return m[0].replace(/^<svg width="\d+" height="\d+"/, '<svg width="72" height="72"');
}

function buildPrizeList(i) {
  const p = fs.readFileSync(path.join(src, 'Prizes.dc.html'), 'utf8');
  const groups = [
    { milestone: '100-day streak', note: 'Pick one', items: [['Gourmet Snack', 'Gourmet snack basket'], ['Chocolate Box', 'Chocolate box']] },
    { milestone: '200-day streak', note: '', items: [['Desk & Bedside Clock', 'Desk and bedside alarm clock']] },
    { milestone: 'Full academic year', note: 'Both', items: [['2-in-1 Clock & Study Lamp', '2-in-1 clock and study lamp'], ['Customized Trophy', 'Customized trophy']] }
  ];
  const esc = (s) => s.replace(/&/g, '&amp;');
  const sections = groups.map((g) => `<section class="grp">
<h2>${g.milestone}${g.note ? ` <span>${g.note}</span>` : ''}</h2>
<ul>
${g.items.map(([name, label]) => `<li><span class="img">${prizeSvg(p, label)}</span><span class="name">${esc(name)}</span></li>`).join('\n')}
</ul>
</section>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#231F20">
<title>Attendance streak prizes</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&amp;display=swap" rel="stylesheet">
<style>
html{background:#FFFFFF;-webkit-tap-highlight-color:transparent}
body{margin:0;font-family:Inter,system-ui,sans-serif;color:#231F20}
main{max-width:430px;margin:0 auto;padding:28px 20px 8px;box-sizing:border-box}
h1{margin:0 0 24px;font-size:26px;font-weight:800;letter-spacing:-.3px}
.grp{margin-bottom:24px}
h2{margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:#555A68;display:flex;align-items:center;gap:8px}
h2 span{padding:2px 8px;border-radius:10px;background:#F3F1F1;color:#555A68;font-size:11px;letter-spacing:.4px}
ul{list-style:none;margin:0;padding:0;border-top:1px solid #ECE9E9}
li{display:flex;align-items:center;gap:16px;padding:12px 0;border-bottom:1px solid #ECE9E9}
.img{width:72px;height:72px;flex-shrink:0;display:flex;align-items:center;justify-content:center}
.name{font-size:17px;font-weight:700}
${TOUR_CSS}
</style>
</head>
<body>
<div class="phone">
<div class="screen">
<main>
<h1>Prizes</h1>
${sections}
</main>
</div>
${tourBar(i)}
</div>
</body>
</html>
`;
}

FLOW.forEach((step, i) => {
  const html = step.stem === 'PrizeList' ? buildPrizeList(i) : buildScreen(i);
  fs.writeFileSync(path.join(out, step.page), html);
  console.log('built', step.page);
});
