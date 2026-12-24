import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.argv[1] ? path.dirname(process.argv[1]) : '.', '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'command-data.json'), 'utf8'));

let errors = [];
function fail(msg) { errors.push(msg); }

// Java: every command and every node reachable
const java = data.editions.java;
if (!Array.isArray(java.commands) || java.commands.length !== 94) fail(`Java commands: ${java.commands?.length}`);
const javaSeen = new Set();
function walkJava(node, pathLabel) {
  if (!node) return;
  if (Array.isArray(node)) { node.forEach((n, i) => walkJava(n, `${pathLabel}[${i}]`)); return; }
  if (node.kind === 'argument') {
    if (!node.token) fail(`Java argument without token at ${pathLabel}`);
    if (!node.type) fail(`Java argument ${node.token} without type at ${pathLabel}`);
  }
  if (node.kind === 'literal' && !node.token && node.token !== '') fail(`Java literal missing token at ${pathLabel}`);
  if (Array.isArray(node.children)) node.children.forEach((c, i) => walkJava(c, `${pathLabel}.children[${i}]`));
  if (node.redirect && (typeof node.redirect !== 'string')) fail(`Java redirect invalid at ${pathLabel}`);
}
for (const cmd of java.commands) {
  if (javaSeen.has(cmd.name)) fail(`Duplicate Java command ${cmd.name}`);
  javaSeen.add(cmd.name);
  if (cmd.redirect) { /* alias redirect, handled by app */ }
  else if (cmd.executable && !cmd.start) { /* parameterless executable command */ }
  else if (!cmd.start) fail(`Java command ${cmd.name} has no start`);
  else walkJava(cmd.start, cmd.name);
}

// Bedrock: every command, overload, parameter
const bedrock = data.editions.bedrock;
if (!Array.isArray(bedrock.commands) || bedrock.commands.length !== 83) fail(`Bedrock commands: ${bedrock.commands?.length}`);
const bedrockSeen = new Set();
let overloadCount = 0;
for (const cmd of bedrock.commands) {
  if (bedrockSeen.has(cmd.name)) fail(`Duplicate Bedrock command ${cmd.name}`);
  bedrockSeen.add(cmd.name);
  if (!Array.isArray(cmd.start) || cmd.start.length === 0) fail(`Bedrock command ${cmd.name} has no overloads`);
  for (const ov of cmd.start) {
    overloadCount++;
    let n = ov;
    let guard = 0;
    while (n && n.kind === 'argument' && guard < 64) {
      guard++;
      if (!n.token) fail(`Bedrock param without token in ${cmd.name}`);
      if (!n.type) fail(`Bedrock param ${n.token} without type in ${cmd.name}`);
      if (n.enum) {
        const vals = bedrock.enums[n.enum];
        if (!Array.isArray(vals) || vals.length === 0) fail(`Bedrock enum ${n.enum} missing/empty in ${cmd.name}`);
      }
      n = n.children && n.children[0] ? n.children[0] : null;
    }
  }
}
if (overloadCount !== 280) fail(`Bedrock overloads: ${overloadCount} (expected 280)`);

// Registry sanity
if (Object.keys(java.registries || {}).length < 50) fail(`Java registries too few: ${Object.keys(java.registries || {}).length}`);
if (Object.keys(bedrock.enums || {}).length < 200) fail(`Bedrock enums too few: ${Object.keys(bedrock.enums || {}).length}`);

// Branding: Commandly (Titel, Meta, Logo, Favicon, Hilfe, Footer, Doku, Build). Der alte Name darf nirgends mehr stehen.
const OLD_BRAND = ['Befehls', 'block'].join('');
const OLD_BRAND_PATTERN = new RegExp(OLD_BRAND, 'i');
if (data.schema !== 'commandly-data/1') fail(`Daten-Schema im Build: ${data.schema} (erwartet commandly-data/1)`);
const manifestPath = path.join(ROOT, 'data', 'manifest.json');
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.schema !== 'commandly-manifest/1') fail(`Manifest-Schema: ${manifest.schema} (erwartet commandly-manifest/1)`);
}
for (const rel of ['README.md', 'docs/gaps.md', 'docs/beispiele.md', 'scripts/build.mjs', 'src/app.js', 'src/gaps.js', 'src/examples.js', 'src/command-catalog.js', 'src/index.template.html', 'tests/phase5-check.mjs']) {
  const file = path.join(ROOT, rel);
  if (fs.existsSync(file) && OLD_BRAND_PATTERN.test(fs.readFileSync(file, 'utf8'))) fail(`${rel} enthält noch den alten Namen.`);
}
const htmlPath = path.join(ROOT, 'index.html');
if (fs.existsSync(htmlPath)) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  if (OLD_BRAND_PATTERN.test(html)) fail('index.html enthält noch den alten Namen.');
  if (!html.includes('<title>Commandly – Minecraft-Befehlsgenerator</title>')) fail('index.html: Titel fehlt oder ist falsch.');
  if (!html.includes('<meta name="description" content="Commandly – ')) fail('index.html: Meta-Beschreibung fehlt oder ist falsch.');
  if (!html.includes('class="brand__name">Commandly<')) fail('index.html: Logo-Text Commandly fehlt.');
  if (!/rel="icon" href="data:image\/svg\+xml/.test(html)) fail('index.html: Favicon fehlt.');
  if (!html.includes('So funktioniert Commandly')) fail('index.html: Hilfe nennt Commandly nicht.');
  if (!html.includes('<strong>Commandly</strong>')) fail('index.html: Footer nennt Commandly nicht.');
  if (!html.includes('window.CL_CATALOG =') || !html.includes('window.CL_EXAMPLES =') || !html.includes('window.CL_GAPS =') || !html.includes('window.CL_READY =')) {
    fail('index.html: eingebettete Daten nutzen nicht das CL_-Präfix.');
  }
}

// Design & Bedienung: Schnelllisten, einklappbare Abschnitte, kompakte Vorschau, deutsche Feldnamen, Mindestschriftgröße
const templatePath = path.join(ROOT, 'src', 'index.template.html');
const template = fs.existsSync(templatePath) ? fs.readFileSync(templatePath, 'utf8') : '';
const appSource = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const stylesSource = fs.readFileSync(path.join(ROOT, 'src', 'styles.css'), 'utf8');
for (const id of ['quick-tabs', 'command-search', 'command-list', 'preview-compact-code', 'copy-compact', 'preview-toggle', 'preview-details']) {
  if (!template.includes(`id="${id}"`)) fail(`index.template.html: #${id} fehlt.`);
}
if (template.includes('id="preview-reopen"')) fail('index.template.html: alte Vorschau-Markierung #preview-reopen ist noch vorhanden.');
for (const marker of ['bb:favorites:', 'bb:history:', 'bb:recent:', 'bb:usage:', 'PARAM_LABELS', 'QUICK_TABS', 'POPULAR_COMMANDS', 'setPreviewExpanded', 'view-generator', 'preview-expanded', 'pushState', 'popstate', 'data-fold="example"', 'data-fold="steps"', 'data-fold="extra"']) {
  if (!appSource.includes(marker)) fail(`src/app.js: Merkmal ${marker} fehlt.`);
}
const cssUi = stylesSource.split('\n').slice(7).join('\n');
const fontRe = /font-size:\s*([0-9.]+)(rem|px)/g;
let fontMatch;
while ((fontMatch = fontRe.exec(cssUi))) {
  const size = parseFloat(fontMatch[1]);
  if ((fontMatch[2] === 'rem' && size < 0.75) || (fontMatch[2] === 'px' && size < 12)) {
    fail(`src/styles.css: Schriftgröße ${fontMatch[0]} ist kleiner als 12px.`);
  }
}

if (errors.length) {
  console.error('Phase 5 structural check FAILED:');
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
} else {
  console.log(`Phase 5 structural check OK: ${java.commands.length} Java commands, ${bedrock.commands.length} Bedrock commands, ${overloadCount} overloads.`);
}
