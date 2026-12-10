// Builds standalone pages from the canvas .dc.html sources in ./src into ./docs.
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const src = path.join(here, 'src');
const out = path.join(here, 'docs');
const entry = 'FeedCards';

fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
for (const f of fs.readdirSync(path.join(src, 'assets'))) fs.copyFileSync(path.join(src, 'assets', f), path.join(out, 'assets', f));
fs.copyFileSync(path.join(here, 'dc-lite.js'), path.join(out, 'dc-lite.js'));

const pageName = (stem) => (stem === entry ? 'index.html' : stem + '.html');

for (const file of fs.readdirSync(src).filter((f) => f.endsWith('.dc.html'))) {
  const stem = file.replace(/\.dc\.html$/, '');
  let html = fs.readFileSync(path.join(src, file), 'utf8');
  html = html.replace(/href="([A-Za-z0-9_-]+)\.dc\.html"/g, (_, s) => `href="${pageName(s)}"`);
  html = html.replace(/\/_blob\/([a-f0-9]+)/g, 'assets/$1.png');
  const lang = (html.match(/<html lang="([^"]+)"/) || [0, 'en'])[1];
  const title = (html.match(/<title>([^<]*)<\/title>/) || [0, 'Attendance streak prizes'])[1];
  const xdc = html.slice(html.indexOf('<x-dc>') + 6, html.lastIndexOf('</x-dc>'));
  const helmet = (xdc.match(/<helmet>([\s\S]*?)<\/helmet>/) || [0, ''])[1];
  const body = xdc.replace(/<helmet>[\s\S]*?<\/helmet>/, '');
  const scriptTag = html.match(/<script type="text\/x-dc" data-dc-script( data-props='[^']*')?>([\s\S]*?)<\/script>/);
  const props = scriptTag && scriptTag[1] ? scriptTag[1] : '';
  const code = scriptTag ? scriptTag[2] : 'class Component extends DCLogic {}';
  const page = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#BB2139">
<title>${title}</title>
${helmet.trim()}
<style>html{background:#EFEFF1;-webkit-tap-highlight-color:transparent}#app{display:flex;justify-content:center}#app>*{flex-shrink:0}</style>
</head>
<body>
<div id="app"></div>
<template id="tpl">${body}</template>
<script type="text/x-dc" id="logic"${props}>${code}</script>
<script src="dc-lite.js"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(out, pageName(stem)), page);
  console.log('built', pageName(stem));
}
