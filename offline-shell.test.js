'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const failures = [];

function existsInRepo(relativePath, source) {
  const clean = decodeURIComponent(String(relativePath).split(/[?#]/, 1)[0]).replace(/^\.\//, '');
  if (!clean || /^(?:https?:|data:|#)/i.test(clean)) return;
  if (!fs.existsSync(path.resolve(root, clean))) failures.push(source + ' aponta para arquivo inexistente: ' + clean);
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const refs = /<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["'][^>]*>/gi;
let match;
let htmlCount = 0;
while ((match = refs.exec(html))) {
  const ref = match[1];
  if (!/^(?:https?:|data:|#)/i.test(ref)) {
    existsInRepo(ref, 'index.html');
    htmlCount++;
  }
}

const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const shellMatch = sw.match(/const\s+FIXED_SHELL\s*=\s*\[([\s\S]*?)\];/);
if (!shellMatch) {
  failures.push('Não foi possível localizar FIXED_SHELL no sw.js.');
} else {
  const shellRefs = [...shellMatch[1].matchAll(/["']([^"']+)["']/g)].map(item => item[1]);
  for (const ref of shellRefs) existsInRepo(ref, 'FIXED_SHELL');
  for (const required of ['RDKit_minimal.js', 'RDKit_minimal.wasm']) {
    if (!shellRefs.some(ref => ref.replace(/^\.\//, '') === required)) {
      failures.push('O cache inicial não inclui ' + required + '.');
    }
  }
}

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
for (const icon of manifest.icons || []) existsInRepo(icon.src, 'manifest.json');

if (failures.length) {
  console.error('Falha na validação dos recursos offline:');
  failures.forEach(item => console.error('- ' + item));
  process.exitCode = 1;
} else {
  console.log('Cache offline validado: ' + htmlCount + ' referências locais do index, FIXED_SHELL e ícones do manifest existem; RDKit JS/WASM estão no cache inicial.');
}
