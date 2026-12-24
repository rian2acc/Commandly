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

if (errors.length) {
  console.error('Phase 5 structural check FAILED:');
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
} else {
  console.log(`Phase 5 structural check OK: ${java.commands.length} Java commands, ${bedrock.commands.length} Bedrock commands, ${overloadCount} overloads.`);
}
