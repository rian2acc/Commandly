#!/usr/bin/env node
/**
 * Befehlsblock – Build-Skript
 *
 * Lädt die gepinnten Datenquellen für Java und Bedrock, wandelt sie in ein
 * gemeinsames, kompaktes Format um, verkleinert sie auf die benötigten Teile
 * und bettet das Ergebnis als JSON in eine einzige HTML-Datei ein.
 *
 * Aufruf:
 *   node scripts/build.mjs
 *   node scripts/build.mjs --java 26.4.1 --bedrock 1.26.70.3
 *   node scripts/build.mjs --refresh
 *
 * Standardmäßig werden die neuesten stabilen Versionen aus den Quellen
 * ermittelt:
 *   Java:    Mojang-Versionsmanifest + passender mcmeta-Tag "<version>-summary"
 *   Bedrock: Mojang/bedrock-samples, Branch "main" + passender Tag "v<version>"
 */

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = path.join(ROOT, '.cache', 'http');
const DATA_DIR = path.join(ROOT, 'data');
const SRC_DIR = path.join(ROOT, 'src');
const OUT_HTML = path.join(ROOT, 'index.html');
const OUT_DATA = path.join(DATA_DIR, 'command-data.json');
const OUT_MANIFEST = path.join(DATA_DIR, 'manifest.json');
const OUT_GAPS_DOC = path.join(ROOT, 'docs', 'gaps.md');
const DATA_SCHEMA = 'befehlsblock-data/1';
const MANIFEST_SCHEMA = 'befehlsblock-manifest/1';

const URLS = {
  javaManifest: 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json',
  mcmetaSummary: 'https://github.com/misode/mcmeta/tree/summary',
  mcmetaRaw: 'https://raw.githubusercontent.com/misode/mcmeta',
  bedrockRepo: 'https://github.com/Mojang/bedrock-samples',
  bedrockRaw: 'https://raw.githubusercontent.com/Mojang/bedrock-samples',
};

/**
 * Registries aus mcmeta, die für Befehle und die UI-Auswahl gebraucht werden.
 * Alle zusätzlich vorhandenen `tag/*`-Registries werden automatisch übernommen.
 * Nicht enthalten sind reine Asset-/Datenlisten (z. B. model, texture, sound,
 * lang, item_definition, block_definition).
 */
const JAVA_REGISTRY_KEYS = [
  'advancement',
  'attribute',
  'banner_pattern',
  'block',
  'block_entity_type',
  'damage_type',
  'data_component_type',
  'dialog',
  'dialog_type',
  'dimension',
  'enchantment',
  'entity_type',
  'fluid',
  'game_rule',
  'instrument',
  'item',
  'jukebox_song',
  'loot_table',
  'mob_effect',
  'particle_type',
  'painting_variant',
  'point_of_interest_type',
  'post_effect',
  'potion',
  'predicate',
  'recipe',
  'sound_event',
  'structure',
  'test_environment',
  'test_instance',
  'timeline',
  'trim_material',
  'trim_pattern',
  'villager_profession',
  'villager_type',
  'world_clock',
  'worldgen/biome',
  'worldgen/feature',
  'worldgen/structure',
  'worldgen/template_pool',
];

const BEDROCK_REGISTRY_FILES = [
  ['item', 'items', (entry) => entry.command_name ?? entry.name],
  ['block', 'blocks', (entry) => entry.name],
  ['entity_type', 'entities', (entry) => entry.name],
  ['mob_effect', 'effects', (entry) => entry.name],
  ['enchantment', 'enchantments', (entry) => entry.name],
  ['potion', 'potion-effects', (entry) => entry.name],
  ['potion_type', 'potion-types', (entry) => entry.name],
  ['dimension', 'dimensions', (entry) => entry.name],
  ['biome', 'biomes', (entry) => entry.name],
];

const BEDROCK_VANILLA_FILES = [
  'blocks',
  'items',
  'entities',
  'effects',
  'enchantments',
  'potion-effects',
  'potion-types',
  'dimensions',
  'biomes',
];

let args;
try {
  args = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(`Build fehlgeschlagen: ${error.message}`);
  process.exit(1);
}

if (args.help) {
  printHelp();
  process.exit(0);
}

async function main() {
  await mkdir(CACHE_DIR, { recursive: true });
  await mkdir(DATA_DIR, { recursive: true });

  const generatedAt = new Date().toISOString();
  const sources = { java: [], bedrock: [] };

  // ---------------------------------------------------------------------------
  // 1. Neueste stabile Versionen ermitteln und Quellen laden
  // ---------------------------------------------------------------------------
  const javaManifestBuf = await fetchBuffer(URLS.javaManifest, { live: true });
  const javaManifest = parseJson(javaManifestBuf, 'Mojang-Versionsmanifest');
  const javaLatest = javaManifest?.latest?.release;
  if (!javaLatest) throw new Error('Mojang-Versionsmanifest enthält keine latest.release.');
  const javaVersion = args.java ?? javaLatest;
  assertVersionToken(javaVersion, 'Java-Version');
  const javaTag = `${javaVersion}-summary`;
  const javaBase = `${URLS.mcmetaRaw}/${encodeURIComponent(javaTag)}`;

  const javaVersionBuf = await fetchBuffer(`${javaBase}/version.json`, {
    live: !args.java || args.refresh,
  });
  recordSource(sources.java, 'version.json', `${javaBase}/version.json`, javaVersionBuf);
  const javaVersionMeta = parseJson(javaVersionBuf, `${javaTag}/version.json`);
  if (javaVersionMeta.id !== javaVersion) {
    throw new Error(
      `mcmeta-Tag ${javaTag} gehört zu ${javaVersionMeta.id}, nicht zu ${javaVersion}.`,
    );
  }
  if (javaVersionMeta.type !== 'release' || javaVersionMeta.stable !== true) {
    throw new Error(`Java ${javaVersion} ist laut mcmeta keine stabile Version.`);
  }
  if (!args.java && javaVersion !== javaLatest) {
    throw new Error(
      `Mojang führt ${javaLatest} als neueste stabile Version, mcmeta-Tag ${javaTag} liefert aber ${javaVersionMeta.id}.`,
    );
  }

  const bedrockMainBuf = await fetchJsonBuffer(`${URLS.bedrockRaw}/main/version.json`, {
    live: true,
  });
  const bedrockMain = parseJson(bedrockMainBuf, 'bedrock-samples/main/version.json');
  const bedrockLatest = bedrockMain?.latest?.version;
  if (!bedrockLatest) {
    throw new Error('bedrock-samples/version.json enthält keine latest.version.');
  }
  const bedrockVersion = normalizeBedrockVersion(args.bedrock ?? bedrockLatest);
  assertVersionToken(bedrockVersion, 'Bedrock-Version');
  const bedrockTag = `v${bedrockVersion}`;
  const bedrockBase = `${URLS.bedrockRaw}/${encodeURIComponent(bedrockTag)}`;

  const bedrockVersionBuf = await fetchBuffer(`${bedrockBase}/version.json`, {
    live: !args.bedrock || args.refresh,
  });
  recordSource(sources.bedrock, 'version.json', bedrockVersionBuf.url, bedrockVersionBuf);
  const bedrockVersionMeta = parseJson(bedrockVersionBuf, `${bedrockTag}/version.json`);
  if (bedrockVersionMeta?.latest?.version !== bedrockVersion) {
    throw new Error(
      `bedrock-samples-Tag ${bedrockTag} meldet als neueste Version ${bedrockVersionMeta?.latest?.version ?? 'unbekannt'} statt ${bedrockVersion}.`,
    );
  }
  if (!bedrockMain[bedrockVersion]) {
    throw new Error(`bedrock-samples/main/version.json kennt die Version ${bedrockVersion} nicht.`);
  }

  const javaSpecs = [
    ['commands', 'commands/data.json'],
    ['registries', 'registries/data.json'],
    ['blocks', 'blocks/data.json'],
  ];
  const bedrockSpecs = [
    ['commands', 'metadata/command_modules/mojang-commands.json'],
    ...BEDROCK_VANILLA_FILES.map((name) => [
      `vanilla/${name}`,
      `metadata/vanilladata_modules/mojang-${name}.json`,
    ]),
  ];

  const [javaLoaded, bedrockLoaded] = await Promise.all([
    loadSources('java', javaSpecs, javaBase),
    loadSources('bedrock', bedrockSpecs, bedrockBase),
  ]);
  sources.java.push(...javaLoaded.sources);
  sources.bedrock.push(...bedrockLoaded.sources);

  // ---------------------------------------------------------------------------
  // 2. Normalisieren in ein gemeinsames Format
  // ---------------------------------------------------------------------------
  const java = normalizeJavaEdition({
    version: javaVersion,
    latest: javaLatest,
    versionMeta: javaVersionMeta,
    commands: javaLoaded.json.commands,
    registries: javaLoaded.json.registries,
    blocks: javaLoaded.json.blocks,
    sources: sources.java,
  });

  const bedrock = normalizeBedrockEdition({
    version: bedrockVersion,
    latest: bedrockLatest,
    mainVersionMeta: bedrockMain,
    versionMeta: bedrockVersionMeta,
    commands: bedrockLoaded.json.commands,
    blocks: bedrockLoaded.json['vanilla/blocks'],
    items: bedrockLoaded.json['vanilla/items'],
    entities: bedrockLoaded.json['vanilla/entities'],
    effects: bedrockLoaded.json['vanilla/effects'],
    enchantments: bedrockLoaded.json['vanilla/enchantments'],
    potionEffects: bedrockLoaded.json['vanilla/potion-effects'],
    potionTypes: bedrockLoaded.json['vanilla/potion-types'],
    dimensions: bedrockLoaded.json['vanilla/dimensions'],
    biomes: bedrockLoaded.json['vanilla/biomes'],
    sources: sources.bedrock,
  });

  const data = {
    schema: DATA_SCHEMA,
    generatedAt,
    editions: { java, bedrock },
  };

  const dataJson = JSON.stringify(data);
  const dataHash = sha256(dataJson);

  // ---------------------------------------------------------------------------
  // 3. HTML bauen und Offline-Regeln prüfen
  // ---------------------------------------------------------------------------
  const template = await readFile(path.join(SRC_DIR, 'index.template.html'), 'utf8');
  const css = await readFile(path.join(SRC_DIR, 'styles.css'), 'utf8');
  const catalogJs = await readFile(path.join(SRC_DIR, 'command-catalog.js'), 'utf8');
  const examplesJs = await readFile(path.join(SRC_DIR, 'examples.js'), 'utf8');
  const gapsJs = await readFile(path.join(SRC_DIR, 'gaps.js'), 'utf8');
  const readyFiles = (await readdir(SRC_DIR)).filter((f) => /^ready-commands-\d+\.js$/.test(f)).sort();
  if (readyFiles.length === 0) throw new Error('Keine ready-commands-*.js Dateien gefunden.');
  const readyJs = (await Promise.all(readyFiles.map((f) => readFile(path.join(SRC_DIR, f), 'utf8')))).join('\n');
  const appJs = await readFile(path.join(SRC_DIR, 'app.js'), 'utf8');

  const catalog = evaluateWindowScript(catalogJs, 'BB_CATALOG', 'src/command-catalog.js');
  const examples = evaluateWindowScript(examplesJs, 'BB_EXAMPLES', 'src/examples.js');
  const gaps = evaluateWindowScript(gapsJs, 'BB_GAPS', 'src/gaps.js');
  const catalogStats = validateCatalog(catalog, data);
  validateExamples(examples, data);
  const gapsDoc = await readFile(OUT_GAPS_DOC, 'utf8');
  const gapStats = validateGaps(gaps, gapsDoc);

  const html = renderHtml({ template, css, catalogJs, examplesJs, gapsJs, readyJs, appJs, data });
  verifyHtml({ html, catalogJs, examplesJs, gapsJs, appJs, data });
  auditOffline({
    template,
    css,
    scripts: [
      ['command-catalog.js', catalogJs],
      ['examples.js', examplesJs],
      ['gaps.js', gapsJs],
      ['ready-commands.js', readyJs],
      ['app.js', appJs],
    ],
  });

  await writeFile(OUT_DATA, `${dataJson}\n`, 'utf8');
  await writeFile(OUT_HTML, html, 'utf8');

  // ---------------------------------------------------------------------------
  // 4. Manifest mit Hashes, Versionen und Zählwerten schreiben
  // ---------------------------------------------------------------------------
  const manifest = {
    schema: MANIFEST_SCHEMA,
    generatedAt,
    resolution: {
      java: {
        latestStableFromManifest: javaLatest,
        selected: javaVersion,
        tag: javaTag,
        manifestUrl: URLS.javaManifest,
        manifestSha256: sha256(javaManifestBuf),
        minecraftJarSha1: javaVersionMeta.sha1 ?? null,
      },
      bedrock: {
        latestStableInSamples: bedrockLatest,
        selected: bedrockVersion,
        tag: bedrockTag,
        mainVersionUrl: `${URLS.bedrockRaw}/main/version.json`,
        mainVersionSha256: sha256(bedrockMainBuf),
      },
    },
    editions: {
      java: {
        version: java.version,
        versionInfo: java.versionInfo,
        sources: java.sources,
        stats: java.stats,
      },
      bedrock: {
        version: bedrock.version,
        versionInfo: bedrock.versionInfo,
        sources: bedrock.sources,
        stats: bedrock.stats,
      },
    },
    omitted: [
      {
        source: `${javaBase}/item_components/data.json`,
        reason:
          'Standard-Itemkomponenten (1,06 MB minifiziert) sind für die Syntaxerzeugung nicht nötig; die 123 Komponenten-IDs sind über die Registry data_component_type enthalten.',
      },
      {
        source: `${javaBase}/registries/data.json`,
        reason:
          'Nur befehls- und auswahlrelevante Registries sowie alle tag/*-Listen eingebettet; Asset-Listen (model, texture, sound, lang, item_definition, block_definition) entfernt.',
      },
    ],
    ui: {
      categories: Object.keys(catalog.categories).length,
      catalog: catalogStats,
      gaps: gapStats,
    },
    output: {
      dataFile: 'data/command-data.json',
      dataBytes: Buffer.byteLength(dataJson, 'utf8'),
      dataSha256: dataHash,
      htmlFile: 'index.html',
      htmlBytes: Buffer.byteLength(html, 'utf8'),
      embeddedDataSha256: dataHash,
    },
  };
  await writeFile(OUT_MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  printSummary({ java, bedrock, manifest });
}

// -----------------------------------------------------------------------------
// Quellen laden
// -----------------------------------------------------------------------------

async function fetchJsonBuffer(url, options = {}) {
  return fetchBuffer(url, options);
}

async function fetchBuffer(url, { live = false } = {}) {
  const hash = sha256(url);
  const cacheFile = path.join(CACHE_DIR, `${hash}.bin`);
  const forceLive = live || args.refresh;

  if (!forceLive && existsSync(cacheFile)) {
    const cached = await readFile(cacheFile);
    const buf = Buffer.from(cached);
    buf.url = url;
    return buf;
  }

  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          'user-agent': 'befehlsblock-build/1.0 (offline command generator)',
          accept: '*/*',
        },
        signal: AbortSignal.timeout(45_000),
      });
      if (!response.ok) {
        const error = new Error(`HTTP ${response.status} für ${url}`);
        error.fatal = response.status === 404 || response.status === 403;
        throw error;
      }
      const buf = Buffer.from(await response.arrayBuffer());
      buf.url = url;
      await writeFile(cacheFile, buf);
      return buf;
    } catch (error) {
      lastError = error;
      if (error.fatal) break;
      if (attempt < 3) await sleep(350 * attempt);
    }
  }
  throw new Error(`Quelle konnte nicht geladen werden: ${url} (${lastError?.message ?? 'unbekannter Fehler'})`);
}

async function loadSources(edition, specs, base) {
  const results = await Promise.all(
    specs.map(async ([key, relPath]) => {
      const url = `${base}/${relPath}`;
      const buf = await fetchBuffer(url);
      return { key, relPath, url, buf };
    }),
  );
  const sources = [];
  const json = {};
  for (const { key, relPath, url, buf } of results) {
    json[key] = parseJson(buf, `${edition}:${relPath}`);
    recordSource(sources, relPath, url, buf);
  }
  return { json, sources };
}

function recordSource(list, id, url, buf) {
  list.push({
    id,
    url,
    bytes: buf.length,
    sha256: sha256(buf),
  });
}

function parseJson(buf, label) {
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch (error) {
    throw new Error(`Ungültiges JSON in ${label}: ${error.message}`);
  }
}

// -----------------------------------------------------------------------------
// Java normalisieren
// -----------------------------------------------------------------------------

function normalizeJavaEdition({ version, latest, versionMeta, commands, registries, blocks, sources }) {
  if (!commands || typeof commands !== 'object' || !commands.children) {
    throw new Error('Java-Befehlsbaum hat kein children-Objekt.');
  }
  if (!registries || typeof registries !== 'object') {
    throw new Error('Java-Registries fehlen.');
  }
  if (!blocks || typeof blocks !== 'object') {
    throw new Error('Java-Blockdaten fehlen.');
  }

  const selectedRegistryKeys = new Set(JAVA_REGISTRY_KEYS);
  for (const key of Object.keys(registries)) {
    if (key.startsWith('tag/')) selectedRegistryKeys.add(key);
  }
  const normalizedRegistries = {};
  let registryEntries = 0;
  for (const key of [...selectedRegistryKeys].sort()) {
    const entries = registries[key];
    if (!Array.isArray(entries)) {
      throw new Error(`Java-Registry "${key}" fehlt oder ist keine Liste.`);
    }
    if (!entries.every((entry) => typeof entry === 'string')) {
      throw new Error(`Java-Registry "${key}" enthält einen Nicht-String.`);
    }
    normalizedRegistries[key] = entries;
    registryEntries += entries.length;
  }

  const normalizedBlocks = {};
  let blockProperties = 0;
  let blocksWithProperties = 0;
  for (const [name, value] of Object.entries(blocks)) {
    if (!Array.isArray(value) || value.length !== 2) {
      throw new Error(`Java-Block "${name}" hat nicht das Format [Eigenschaften, Standardwerte].`);
    }
    const [properties, defaults] = value;
    if (!properties || typeof properties !== 'object' || !defaults || typeof defaults !== 'object') {
      throw new Error(`Java-Block "${name}" enthält ungültige Zustandsdaten.`);
    }
    for (const [prop, values] of Object.entries(properties)) {
      if (!Array.isArray(values)) throw new Error(`Java-Block "${name}": Eigenschaft "${prop}" ist keine Liste.`);
      blockProperties += 1;
    }
    if (Object.keys(properties).length > 0) blocksWithProperties += 1;
    normalizedBlocks[name] = { props: properties, defaults };
  }

  const stats = {
    commands: 0,
    rootRedirects: 0,
    nodes: 1, // virtuelle Befehls-Wurzel des Brigadier-Baums
    literalNodes: 0,
    argumentNodes: 0,
    executableNodes: 0,
    redirects: 0,
    implicitRootRedirects: 0,
    leaves: 0,
    executableLeaves: 0,
    parserTypes: 0,
    blocks: Object.keys(normalizedBlocks).length,
    blocksWithProperties,
    blockProperties,
    registryLists: Object.keys(normalizedRegistries).length,
    registryEntries,
    permissionLevels: {},
    descriptionCount: 0,
  };
  const parsers = new Set();
  const registryRefs = new Set();

  const ctx = {
    stats,
    parsers,
    registryRefs,
    implicitLeaves: [],
  };

  const normalizedCommands = Object.entries(commands.children).map(([name, root]) => {
    if (!root || typeof root !== 'object') throw new Error(`Java-Befehl "${name}" ist kein Objekt.`);
    if (root.type !== 'literal') {
      throw new Error(`Java-Wurzelbefehl "${name}" hat Typ "${root.type}" statt "literal".`);
    }
    const command = { name };
    stats.commands += 1;
    countNode(stats, root);

    const level = getJavaLevel(root, `/${name}`);
    if (level) {
      command.level = level;
      stats.permissionLevels[level] = (stats.permissionLevels[level] ?? 0) + 1;
    }
    if (root.executable) {
      command.executable = true;
      stats.executableNodes += 1;
    }
    if (root.redirect) {
      if (root.children && Object.keys(root.children).length > 0) {
        throw new Error(`Java-Befehl "${name}" hat gleichzeitig Redirect und Kinder.`);
      }
      command.redirect = normalizeJavaRedirect(root.redirect, `/${name}`);
      stats.redirects += 1;
      stats.rootRedirects += 1;
    }
    const childNames = Object.keys(root.children ?? {});
    if (childNames.length > 0) {
      command.start = childNames.map((childName) =>
        convertJavaNode(childName, root.children[childName], [name, childName], ctx),
      );
    }
    if (!command.executable && !command.redirect && !command.start) {
      throw new Error(`Java-Befehl "${name}" hat weder Ausführung noch Kinder.`);
    }
    if (!command.start) {
      stats.leaves += 1;
      if (command.executable) stats.executableLeaves += 1;
    }
    return command;
  });

  for (const registry of registryRefs) {
    if (!normalizedRegistries[registry]) {
      throw new Error(`Befehl verweist auf Registry "${registry}", die nicht eingebettet wurde.`);
    }
  }

  stats.parserTypes = parsers.size;

  return {
    id: 'java',
    label: 'Java Edition',
    version,
    isLatestStable: version === latest,
    versionInfo: {
      dataVersion: versionMeta.data_version ?? null,
      protocolVersion: versionMeta.protocol_version ?? null,
      dataPackVersion: versionMeta.data_pack_version ?? null,
      dataPackVersionMinor: versionMeta.data_pack_version_minor ?? null,
      resourcePackVersion: versionMeta.resource_pack_version ?? null,
      releaseTime: versionMeta.release_time ?? null,
      buildTime: versionMeta.build_time ?? null,
      minecraftJarSha1: versionMeta.sha1 ?? null,
    },
    commands: normalizedCommands,
    registries: normalizedRegistries,
    blocks: normalizedBlocks,
    sources,
    stats,
    coverage: {
      parserTypes: [...parsers].sort(),
      registryRefs: [...registryRefs].sort(),
      notes: coverageNotesJava(stats),
    },
  };
}

function countNode(stats, node) {
  stats.nodes += 1;
  if (node.type === 'literal') stats.literalNodes += 1;
  if (node.type === 'argument') stats.argumentNodes += 1;
}

function getJavaLevel(node, where) {
  const permissions = node.permissions;
  if (!permissions) return undefined;
  if (permissions.type === 'minecraft:always_pass') return undefined;
  if (
    permissions.type === 'minecraft:require' &&
    permissions.permission?.type === 'minecraft:command_level' &&
    typeof permissions.permission.level === 'string'
  ) {
    return permissions.permission.level;
  }
  throw new Error(`Unbekannte Berechtigung bei ${where}: ${JSON.stringify(permissions)}`);
}

function normalizeJavaRedirect(raw, where) {
  if (!Array.isArray(raw) || raw.length > 1) {
    throw new Error(`Unerwartetes Redirect-Ziel bei ${where}: ${JSON.stringify(raw)}`);
  }
  if (raw.length === 0) return '@root';
  return String(raw[0]);
}

const JAVA_NODE_PROPS = new Set([
  'registry',
  'context',
  'min',
  'max',
  'players_only',
  'single_result',
  'multiple',
  'auto_center',
]);

function convertJavaNode(token, src, pathParts, ctx) {
  if (!token || typeof token !== 'string') {
    throw new Error(`Ungültiger Knotenname unter /${pathParts.join('/')}.`);
  }
  const where = `/${pathParts.join('/')}`;
  const kind = src.type === 'literal' ? 'literal' : src.type === 'argument' ? 'argument' : null;
  if (!kind) throw new Error(`Unbekannter Knotentyp bei ${where}: ${src.type}`);

  ctx.stats.nodes += 1;
  if (kind === 'literal') ctx.stats.literalNodes += 1;
  else ctx.stats.argumentNodes += 1;

  const out = { kind, token };

  if (kind === 'argument') {
    const argument = src.argument;
    if (!argument || typeof argument.type !== 'string') {
      throw new Error(`Argument ${where} hat keinen Parser.`);
    }
    out.type = stripNamespace(argument.type);
    ctx.parsers.add(out.type);

    const props = {};
    for (const [key, value] of Object.entries(argument)) {
      if (key === 'type') continue;
      if (!JAVA_NODE_PROPS.has(key)) {
        throw new Error(`Unbekannte Argument-Eigenschaft "${key}" bei ${where}.`);
      }
      if (key === 'registry') {
        props.registry = stripNamespace(value);
        ctx.registryRefs.add(props.registry);
      } else if (key === 'context') {
        props.context = stripNamespace(value);
      } else {
        props[key] = value;
      }
    }
    if (Object.keys(props).length > 0) out.props = props;

    if (src.custom_suggestion !== undefined) {
      out.suggestion = normalizeSuggestion(src.custom_suggestion, where);
    }
  }

  if (src.executable) {
    out.executable = true;
    ctx.stats.executableNodes += 1;
  }

  const level = getJavaLevel(src, where);
  if (level) out.level = level;

  const childNames = Object.keys(src.children ?? {});
  if (childNames.length > 0) {
    out.children = childNames.map((childName) =>
      convertJavaNode(childName, src.children[childName], [...pathParts, childName], ctx),
    );
  } else {
    ctx.stats.leaves += 1;
    if (src.executable) ctx.stats.executableLeaves += 1;
  }

  if (src.redirect !== undefined) {
    out.redirect = normalizeJavaRedirect(src.redirect, where);
    ctx.stats.redirects += 1;
  } else if (childNames.length === 0 && !src.executable) {
    // mcmeta lässt bei Wurzel-Redirects das leere redirect-Feld weg. Im
    // Brigadier-Baum sind genau diese beiden leeren "run"-Knoten Endpunkte,
    // die zur Befehls-Wurzel zurückleiten.
    const isRootRun =
      (pathParts.length === 2 && pathParts[0] === 'execute' && token === 'run') ||
      (pathParts.length === 2 && pathParts[0] === 'return' && token === 'run');
    if (!isRootRun) {
      throw new Error(`Nicht ausführbarer Endknoten ohne Redirect: ${where}`);
    }
    out.redirect = '@root';
    ctx.stats.redirects += 1;
    ctx.stats.implicitRootRedirects += 1;
    ctx.implicitLeaves.push(where);
  }

  return out;
}

function normalizeSuggestion(value, where) {
  if (typeof value === 'string') return stripNamespace(value);
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const out = {};
    for (const [key, entry] of Object.entries(value)) {
      out[key] = key === 'type' && typeof entry === 'string' ? stripNamespace(entry) : entry;
    }
    return out;
  }
  throw new Error(`Unerwarteter Vorschlag bei ${where}: ${JSON.stringify(value)}`);
}

function coverageNotesJava(stats) {
  return [
    'Die Quelle enthält keine Befehlsbeschreibungen und keine Parameterhilfen.',
    'Parser-Werte (z. B. Spielmodi) stehen nicht als Enums im Baum; nur Literale, Vorschläge und Registries sind bekannt.',
    `${stats.implicitRootRedirects} leere "run"-Knoten (execute/run, return/run) wurden als Redirect zur Befehls-Wurzel ("@root") ergänzt.`,
  ];
}

// -----------------------------------------------------------------------------
// Bedrock normalisieren
// -----------------------------------------------------------------------------

function normalizeBedrockEdition({
  version,
  latest,
  mainVersionMeta,
  versionMeta,
  commands,
  blocks,
  items,
  entities,
  effects,
  enchantments,
  potionEffects,
  potionTypes,
  dimensions,
  biomes,
  sources,
}) {
  if (!commands || !Array.isArray(commands.commands) || !Array.isArray(commands.command_enums)) {
    throw new Error('Bedrock-Befehlsmodul hat ein unerwartetes Format.');
  }
  if (!blocks || !Array.isArray(blocks.data_items) || !Array.isArray(blocks.block_properties)) {
    throw new Error('Bedrock-Blockdaten haben ein unerwartetes Format.');
  }

  const stats = {
    commands: 0,
    aliases: 0,
    overloads: 0,
    zeroArgOverloads: 0,
    parameters: 0,
    optionalParameters: 0,
    enumTypes: 0,
    emptyEnumTypes: 0,
    enumValues: 0,
    duplicateEnumValuesRemoved: 0,
    enumBackedParameters: 0,
    freeTextParameters: 0,
    freeTextTypes: 0,
    blocks: 0,
    blocksWithProperties: 0,
    blockPropertyDefinitions: 0,
    blockPropertiesUsed: 0,
    ...Object.fromEntries(BEDROCK_REGISTRY_FILES.map(([key]) => [BEDROCK_REGISTRY_KEY_STAT(key), 0])),
    descriptionCount: 0,
    commandsWithAliases: 0,
    commandsRequiringCheats: 0,
  };

  // Enums: Werte vereinheitlichen und Dubletten innerhalb eines Enums entfernen.
  // Leere Enums liefern keine Auswahl und werden wie Freitext behandelt.
  const enums = {};
  const enumLookup = new Map();
  const emptyEnums = [];
  const seenEnumNames = new Set();
  for (const entry of commands.command_enums) {
    if (!entry || typeof entry.name !== 'string' || !Array.isArray(entry.values)) {
      throw new Error('Ungültiges Enum im Bedrock-Befehlsmodul.');
    }
    const lowerName = entry.name.toLowerCase();
    if (seenEnumNames.has(lowerName)) {
      throw new Error(`Bedrock-Enum "${entry.name}" ist doppelt (ohne Groß/Klein).`);
    }
    seenEnumNames.add(lowerName);
    const seen = new Set();
    const values = [];
    for (const valueEntry of entry.values) {
      if (valueEntry === null || typeof valueEntry !== 'object' || !('value' in valueEntry)) {
        throw new Error(`Enum "${entry.name}" enthält einen ungültigen Wert.`);
      }
      const raw = valueEntry.value;
      if (!['string', 'number', 'boolean'].includes(typeof raw)) {
        throw new Error(`Enum "${entry.name}" enthält einen Nicht-Skalarwert.`);
      }
      const text = String(raw);
      if (seen.has(text)) {
        stats.duplicateEnumValuesRemoved += 1;
        continue;
      }
      seen.add(text);
      values.push(text);
    }
    if (values.length === 0) {
      emptyEnums.push(entry.name);
      stats.emptyEnumTypes += 1;
      continue;
    }
    enumLookup.set(lowerName, entry.name);
    enums[entry.name] = values;
  }
  stats.enumTypes = Object.keys(enums).length;
  stats.enumValues = Object.values(enums).reduce((sum, values) => sum + values.length, 0);

  const freeTextTypes = new Set();
  const usedEnums = new Set();

  const normalizedCommands = commands.commands.map((command) => {
    if (!command || typeof command.name !== 'string' || !Array.isArray(command.overloads)) {
      throw new Error('Ungültiger Bedrock-Befehl.');
    }
    const out = { name: command.name };
    stats.commands += 1;

    const aliases = (command.aliases ?? []).map((alias) => alias?.name).filter(Boolean);
    if (aliases.length > 0) {
      out.aliases = aliases;
      stats.aliases += aliases.length;
      stats.commandsWithAliases += 1;
    }
    if (typeof command.description === 'string' && command.description.length > 0) {
      out.description = command.description;
      stats.descriptionCount += 1;
    }
    if (typeof command.permission_level === 'number') out.permissionLevel = command.permission_level;
    if (typeof command.requires_cheats === 'boolean') {
      out.requiresCheats = command.requires_cheats;
      if (command.requires_cheats) stats.commandsRequiringCheats += 1;
    }

    const overloadIds = new Set();
    out.start = command.overloads.map((overload) => {
      const overloadId = String(overload?.name ?? '');
      if (!overloadId) throw new Error(`Befehl /${command.name} hat eine Überladung ohne Namen.`);
      if (overloadIds.has(overloadId)) {
        throw new Error(`Befehl /${command.name} hat die Überladung "${overloadId}" doppelt.`);
      }
      overloadIds.add(overloadId);
      stats.overloads += 1;

      const params = Array.isArray(overload.params) ? overload.params : [];
      const nodes = params.map((param) => {
        const typeName = param?.type?.name;
        const token = param?.name;
        if (typeof typeName !== 'string' || typeof token !== 'string' || !token) {
          throw new Error(`Ungültiger Parameter in /${command.name} (${overloadId}).`);
        }
        const node = { kind: 'argument', token, type: typeName };
        const enumName = enumLookup.get(typeName.toLowerCase());
        if (enumName) {
          node.enum = enumName;
          usedEnums.add(enumName);
          stats.enumBackedParameters += 1;
        } else {
          freeTextTypes.add(typeName);
          stats.freeTextParameters += 1;
        }
        if (param.is_optional === true) {
          node.optional = true;
          stats.optionalParameters += 1;
        }
        stats.parameters += 1;
        return node;
      });

      for (let index = 0; index < nodes.length - 1; index += 1) {
        nodes[index].children = [nodes[index + 1]];
      }

      if (nodes.length === 0) {
        stats.zeroArgOverloads += 1;
        return { kind: 'literal', token: '', executable: true, overload: overloadId };
      }
      return { overload: overloadId, ...nodes[0] };
    });
    return out;
  });

  // Alle 229 Enums sind laut Quelle Parametertypen; ungenutzte Enums werden
  // trotzdem mit eingebettet, damit die Normalisierung verlustfrei bleibt.
  if (usedEnums.size === 0) throw new Error('Kein Bedrock-Enum konnte einem Parameter zugeordnet werden.');

  stats.freeTextTypes = freeTextTypes.size;

  // Vanilla-Registries
  const vanillaLists = {
    items,
    entities,
    effects,
    enchantments,
    'potion-effects': potionEffects,
    'potion-types': potionTypes,
    dimensions,
    biomes,
  };
  for (const [key, data] of Object.entries(vanillaLists)) {
    if (!data || !Array.isArray(data.data_items)) {
      throw new Error(`Bedrock-Vanilladaten "${key}" fehlen oder sind ungültig.`);
    }
  }
  const registries = {};
  for (const [registryKey, dataKey, pick] of BEDROCK_REGISTRY_FILES) {
    const sourceList = dataKey === 'blocks' ? blocks.data_items : vanillaLists[dataKey].data_items;
    const values = [];
    const seen = new Set();
    for (const entry of sourceList) {
      const value = pick(entry);
      if (typeof value !== 'string' || !value) {
        throw new Error(`Bedrock-Registry "${registryKey}" enthält einen ungültigen Eintrag.`);
      }
      if (seen.has(value)) continue;
      seen.add(value);
      values.push(value);
    }
    registries[registryKey] = values;
    stats[BEDROCK_REGISTRY_KEY_STAT(registryKey)] = values.length;
  }

  // Blockzustände: Eigenschaften je Block mit ihren erlaubten Werten.
  // Standardwerte liefert die Bedrock-Quelle nicht.
  const propertyDefs = new Map();
  for (const prop of blocks.block_properties) {
    if (!prop || typeof prop.name !== 'string' || !Array.isArray(prop.values)) {
      throw new Error('Ungültige Bedrock-Blockeigenschaft.');
    }
    const values = prop.values.map((entry) => String(entry?.value));
    if (values.some((value) => value === 'undefined')) {
      throw new Error(`Bedrock-Blockeigenschaft "${prop.name}" enthält einen ungültigen Wert.`);
    }
    propertyDefs.set(prop.name, values);
    stats.blockPropertyDefinitions += 1;
  }

  const usedProps = new Set();
  const normalizedBlocks = {};
  for (const block of blocks.data_items) {
    if (!block || typeof block.name !== 'string') throw new Error('Ungültiger Bedrock-Block.');
    const props = {};
    for (const propRef of block.properties ?? []) {
      const propName = propRef?.name;
      if (!propertyDefs.has(propName)) {
        throw new Error(`Bedrock-Block "${block.name}" nutzt unbekannte Eigenschaft "${propName}".`);
      }
      props[propName] = propertyDefs.get(propName);
      usedProps.add(propName);
    }
    if (Object.keys(props).length > 0) stats.blocksWithProperties += 1;
    normalizedBlocks[block.name] = { props, defaults: null };
  }
  stats.blocks = Object.keys(normalizedBlocks).length;
  stats.blockPropertiesUsed = usedProps.size;

  const dateLabel = versionMeta[version]?.date ?? versionMeta.latest?.date ?? null;
  const releaseDate = parseGermanDate(dateLabel);

  return {
    id: 'bedrock',
    label: 'Bedrock Edition',
    version,
    isLatestInSamples: version === latest,
    versionInfo: {
      releaseDate,
      dateLabel,
      latestInSamples: latest,
      mainVersionDate: mainVersionMeta?.latest?.date ?? null,
    },
    commands: normalizedCommands,
    registries,
    blocks: normalizedBlocks,
    enums,
    sources,
    stats,
    coverage: {
      freeTextTypes: [...freeTextTypes].sort(),
      emptyEnumTypes: emptyEnums.sort(),
      enumBackedParameters: stats.enumBackedParameters,
      freeTextParameters: stats.freeTextParameters,
      notes: coverageNotesBedrock(stats, emptyEnums),
    },
  };
}

function BEDROCK_REGISTRY_KEY_STAT(key) {
  return `registry:${key}`;
}

function coverageNotesBedrock(stats, emptyEnums) {
  return [
    'Befehlsbeschreibungen sind nur auf Englisch vorhanden; Parameterbeschreibungen fehlen ganz.',
    `${stats.freeTextParameters} von ${stats.parameters} Parametern (${stats.freeTextTypes} Typen) haben keinen Enum-Vorrat und bleiben Freitext, darunter Zielselektoren, Koordinaten und JSON.`,
    emptyEnums.length > 0
      ? `Leere Enums ohne Auswahlwerte: ${emptyEnums.join(', ')}.`
      : 'Alle Enums enthalten Auswahlwerte.',
    'Verschachtelte /execute-Ketten sind im Parameter EXECUTECHAINEDOPTION_0 nicht ausmodelliert.',
    'Blockzustände haben erlaubte Werte, aber keine Standardwerte.',
  ];
}

function parseGermanDate(label) {
  if (typeof label !== 'string') return null;
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(label);
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

// -----------------------------------------------------------------------------
// HTML rendern und prüfen
// -----------------------------------------------------------------------------

const HTML_MARKERS = [
  '/*__STYLES__*/',
  '/*__CATALOG_JS__*/',
  '/*__EXAMPLES_JS__*/',
  '/*__GAPS_JS__*/',
  '/*__READY_JS__*/',
  '__DATA_JSON__',
  '/*__APP_JS__*/',
];

function renderHtml({ template, css, catalogJs, examplesJs, gapsJs, readyJs, appJs, data }) {
  for (const marker of HTML_MARKERS) {
    const occurrences = template.split(marker).length - 1;
    if (occurrences !== 1) {
      throw new Error(`Platzhalter ${marker} muss genau einmal in index.template.html vorkommen (gefunden: ${occurrences}).`);
    }
  }

  const embeddedJson = JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  return template
    .replace('/*__STYLES__*/', () => css)
    .replace('/*__CATALOG_JS__*/', () => catalogJs)
    .replace('/*__EXAMPLES_JS__*/', () => examplesJs)
    .replace('/*__GAPS_JS__*/', () => gapsJs)
    .replace('/*__READY_JS__*/', () => readyJs)
    .replace('__DATA_JSON__', () => embeddedJson)
    .replace('/*__APP_JS__*/', () => appJs);
}

function verifyHtml({ html, catalogJs, examplesJs, gapsJs, appJs, data }) {
  const match = /<script id="cf-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
  if (!match) throw new Error('Eingebetteter JSON-Block fehlt in index.html.');
  let parsed;
  try {
    parsed = JSON.parse(match[1]);
  } catch (error) {
    throw new Error(`Eingebettetes JSON ist nicht lesbar: ${error.message}`);
  }
  if (JSON.stringify(parsed) !== JSON.stringify(data)) {
    throw new Error('Eingebettetes JSON weicht von den Build-Daten ab.');
  }
  for (const marker of HTML_MARKERS) {
    if (html.includes(marker)) throw new Error(`Platzhalter ${marker} wurde nicht ersetzt.`);
  }
  for (const [label, code] of [
    ['command-catalog.js', catalogJs],
    ['examples.js', examplesJs],
    ['gaps.js', gapsJs],
    ['app.js', appJs],
  ]) {
    if (!html.includes(code)) throw new Error(`Inline-Skript ${label} fehlt in index.html.`);
  }
  if (!html.includes('window.BB_CATALOG =') || !html.includes('window.BB_EXAMPLES =') || !html.includes('window.BB_GAPS =')) {
    throw new Error('Katalog, Beispiele oder Lückenliste wurden nicht eingebettet.');
  }
  if ((html.match(/<script\b/g) ?? []).length < 4 || (html.match(/<\/script>/g) ?? []).length < 4) {
    throw new Error('HTML-Skriptblöcke sind unvollständig.');
  }
}

function auditOffline({ template, css, scripts }) {
  const problems = [];
  const templateWithoutData = template.replace('__DATA_JSON__', '');
  if (/<script\b[^>]*\bsrc\s*=/i.test(templateWithoutData)) problems.push('externes <script src=…> im Template');
  const linkTags = templateWithoutData.match(/<link\b[^>]*>/gi) ?? [];
  if (linkTags.some((tag) => /\bhref\s*=\s*["'](?!data:)/i.test(tag))) {
    problems.push('externes <link href=…> im Template');
  }
  if (/@import\b/i.test(css)) problems.push('@import in styles.css');
  if (/url\(\s*['"]?(?:https?:)?\/\//i.test(css)) problems.push('externe URL in styles.css');
  if (/<\/style>/i.test(css)) problems.push('</style> in styles.css');
  const networkPattern = /\bfetch\s*\(|\bnew\s+XMLHttpRequest\b|\bnew\s+WebSocket\b|\bnew\s+EventSource\b|\bsendBeacon\s*\(|\bimport\s*\(/;
  for (const [label, js] of scripts) {
    if (/<\/script>/i.test(js)) problems.push(`</script> in ${label}`);
    if (networkPattern.test(js)) problems.push(`Netzwerkaufruf in ${label}`);
  }
  if (problems.length > 0) {
    throw new Error(`Offline-Prüfung fehlgeschlagen: ${problems.join('; ')}`);
  }
}

function evaluateWindowScript(source, key, label) {
  const context = { window: {} };
  try {
    runInNewContext(source, context, { filename: label, timeout: 2000 });
  } catch (error) {
    throw new Error(`${label} konnte nicht ausgewertet werden: ${error.message}`);
  }
  if (!(key in context.window)) {
    throw new Error(`${label} setzt window.${key} nicht.`);
  }
  return JSON.parse(JSON.stringify(context.window[key]));
}

function validateCatalog(catalog, data) {
  if (!catalog || typeof catalog !== 'object') throw new Error('Befehlskatalog fehlt.');
  const categories = catalog.categories;
  if (!categories || typeof categories !== 'object' || Object.keys(categories).length === 0) {
    throw new Error('Befehlskatalog hat keine Kategorien.');
  }
  const categoryKeys = new Set(Object.keys(categories));
  for (const [key, value] of Object.entries(categories)) {
    if (!value || typeof value.label !== 'string' || !value.label.trim() || typeof value.hint !== 'string') {
      throw new Error(`Kategorie "${key}" braucht label und hint.`);
    }
  }
  const stats = {};
  for (const editionId of ['java', 'bedrock']) {
    const edition = data.editions?.[editionId];
    if (!edition) throw new Error(`Edition "${editionId}" fehlt in den Daten.`);
    const entries = catalog[editionId];
    if (!entries || typeof entries !== 'object') {
      throw new Error(`Befehlskatalog für ${editionId} fehlt.`);
    }
    const problems = [];
    const names = new Set();
    for (const command of edition.commands) {
      names.add(command.name);
      const entry = entries[command.name];
      if (!entry) {
        problems.push(`/${command.name}: Eintrag fehlt`);
        continue;
      }
      if (!categoryKeys.has(entry.c)) problems.push(`/${command.name}: unbekannte Kategorie "${entry.c}"`);
      if (typeof entry.d !== 'string' || !entry.d.trim()) problems.push(`/${command.name}: Beschreibung fehlt`);
    }
    for (const key of Object.keys(entries)) {
      if (!names.has(key)) problems.push(`/${key}: kein Befehl in den Daten`);
    }
    if (problems.length > 0) {
      throw new Error(`Befehlskatalog (${editionId}): ${problems.slice(0, 8).join('; ')}${problems.length > 8 ? ` … (+${problems.length - 8})` : ''}`);
    }
    stats[editionId] = { commands: names.size, categorized: names.size };
  }
  for (const key of Object.keys(catalog)) {
    if (key !== 'categories' && key !== 'java' && key !== 'bedrock') {
      throw new Error(`Befehlskatalog enthält den unbekannten Bereich "${key}".`);
    }
  }
  return stats;
}

function validateExamples(examples, data) {
  if (!examples || typeof examples !== 'object') throw new Error('Beispieldatei fehlt.');
  for (const editionId of ['java', 'bedrock']) {
    const entries = examples[editionId];
    if (!entries || typeof entries !== 'object') throw new Error(`Beispiele für ${editionId} fehlen.`);
    const names = new Set(data.editions[editionId].commands.map((command) => command.name));
    for (const name of names) {
      const text = entries[name];
      if (typeof text !== 'string' || !text.startsWith('/')) {
        throw new Error(`Beispiel für ${editionId}/${name} fehlt oder beginnt nicht mit /.`);
      }
    }
    for (const key of Object.keys(entries)) {
      if (!names.has(key)) throw new Error(`Beispiel für unbekannten Befehl ${editionId}/${key}.`);
    }
  }
}

function validateGaps(gaps, docText) {
  if (!Array.isArray(gaps) || gaps.length === 0) throw new Error('Lückenliste ist leer oder kein Array.');
  const seen = new Set();
  const allowedKeys = new Set(['id', 'area', 'edition', 'title', 'detail', 'phase', 'status']);
  let open = 0;
  for (const gap of gaps) {
    if (!gap || typeof gap !== 'object') throw new Error('Ungültiger Eintrag in der Lückenliste.');
    const keys = Object.keys(gap);
    if (keys.length !== allowedKeys.size || keys.some((key) => !allowedKeys.has(key))) {
      throw new Error(`Lücke "${gap.id ?? '?'}" hat unerwartete Felder.`);
    }
    if (typeof gap.id !== 'string' || !/^[a-z0-9-]+$/.test(gap.id)) {
      throw new Error(`Ungültige Lücken-ID "${gap.id}".`);
    }
    if (seen.has(gap.id)) throw new Error(`Lücken-ID "${gap.id}" ist doppelt.`);
    seen.add(gap.id);
    for (const field of ['area', 'title', 'detail']) {
      if (typeof gap[field] !== 'string' || !gap[field].trim()) {
        throw new Error(`Lücke "${gap.id}": Feld "${field}" fehlt.`);
      }
    }
    if (!['java', 'bedrock', 'both'].includes(gap.edition)) {
      throw new Error(`Lücke "${gap.id}": unbekannte Edition "${gap.edition}".`);
    }
    if (gap.phase !== '3') throw new Error(`Lücke "${gap.id}": Phase muss "3" sein.`);
    if (!['offen', 'erledigt'].includes(gap.status)) {
      throw new Error(`Lücke "${gap.id}": unbekannter Status "${gap.status}".`);
    }
    if (gap.status === 'offen') open += 1;
    if (docText !== null && !docText.includes(gap.id)) {
      throw new Error(`docs/gaps.md erwähnt die Lücke "${gap.id}" nicht.`);
    }
  }
  if (docText !== null) {
    for (const id of seen) {
      const hits = docText.split(id).length - 1;
      if (hits < 1) throw new Error(`docs/gaps.md erwähnt die Lücke "${id}" nicht.`);
    }
  }
  return { total: gaps.length, open, closed: gaps.length - open };
}

// -----------------------------------------------------------------------------
// Hilfsfunktionen
// -----------------------------------------------------------------------------

function stripNamespace(value) {
  return typeof value === 'string' ? value.replace(/^minecraft:/, '') : value;
}

function normalizeBedrockVersion(value) {
  return String(value).trim().replace(/^v/i, '');
}

function assertVersionToken(value, label) {
  if (!/^[0-9A-Za-z][0-9A-Za-z._-]*$/.test(value)) {
    throw new Error(`${label} "${value}" enthält unerlaubte Zeichen.`);
  }
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') result.help = true;
    else if (arg === '--refresh') result.refresh = true;
    else if (arg === '--java' || arg === '--bedrock') {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new Error(`${arg} braucht eine Version.`);
      }
      index += 1;
      if (arg === '--java') result.java = value;
      else result.bedrock = value;
    } else if (arg.startsWith('--java=')) result.java = arg.slice('--java='.length);
    else if (arg.startsWith('--bedrock=')) result.bedrock = arg.slice('--bedrock='.length);
    else throw new Error(`Unbekannte Option "${arg}". Nutze --help für Hilfe.`);
  }
  if (result.java === '') throw new Error('--java braucht eine Version.');
  if (result.bedrock === '') throw new Error('--bedrock braucht eine Version.');
  return result;
}

function printHelp() {
  console.log(`Befehlsblock Build-Skript

Aufruf:
  node scripts/build.mjs [Optionen]

Optionen:
  --java <version>      Java-Version erzwingen (Standard: neueste stabile laut Mojang + mcmeta)
  --bedrock <version>   Bedrock-Version erzwingen, z. B. 1.26.70.3 (Standard: neueste in bedrock-samples/main)
  --refresh             Alle Quellen neu laden (Cache umgehen)
  --help                Diese Hilfe anzeigen

Ergebnis:
  data/command-data.json  Normalisierte, eingebettete Daten
  data/manifest.json      Versionen, Quellen-Hashes und Zählwerte
  index.html              Einzelne, offline lauffähige HTML-Datei
`);
}

function printSummary({ java, bedrock, manifest }) {
  const nf = new Intl.NumberFormat('de-DE');
  const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
  console.log('Befehlsblock – Build abgeschlossen');
  console.log(
    `  Java ${java.version}: ${nf.format(java.stats.commands)} Befehle, ${nf.format(java.stats.nodes)} Knoten, ` +
      `${java.stats.parserTypes} Parser, ${nf.format(java.stats.blocks)} Blöcke, ` +
      `${java.stats.registryLists} Registry-Listen (${nf.format(java.stats.registryEntries)} Einträge)`,
  );
  console.log(
    `  Bedrock ${bedrock.version}: ${nf.format(bedrock.stats.commands)} Befehle, ${nf.format(bedrock.stats.overloads)} Überladungen, ` +
      `${nf.format(bedrock.stats.parameters)} Parameter (${nf.format(bedrock.stats.enumBackedParameters)} mit Enum, ` +
      `${nf.format(bedrock.stats.freeTextParameters)} Freitext), ${nf.format(bedrock.stats.blocks)} Blöcke`,
  );
  console.log(`  Java-Hinweis: ${java.stats.implicitRootRedirects} implizite Wurzel-Redirects ergänzt (execute/run, return/run)`);
  console.log(
    `  UI: ${manifest.ui.categories} Kategorien · Katalog Java ${manifest.ui.catalog.java.commands}/${java.stats.commands}, ` +
      `Bedrock ${manifest.ui.catalog.bedrock.commands}/${bedrock.stats.commands} · ` +
      `${manifest.ui.gaps.open} offene Lücken (Phase 3), docs/gaps.md synchron`,
  );
  console.log(
    `  data/command-data.json: ${kb(manifest.output.dataBytes)} | index.html: ${kb(manifest.output.htmlBytes)}`,
  );
  console.log('  Offline-Prüfung: OK (keine externen Skripte, keine Netzwerkaufrufe in den Skripten)');
  console.log(`  Daten-Hash: ${manifest.output.dataSha256.slice(0, 16)}…`);
}

await main().catch((error) => {
  console.error(`\nBuild fehlgeschlagen: ${error.message}`);
  if (process.env.DEBUG) console.error(error.stack);
  process.exitCode = 1;
});
