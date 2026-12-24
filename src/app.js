(() => {
  'use strict';

  const dataElement = document.getElementById('cf-data');
  const catalog = window.CL_CATALOG || {};
  const gaps = Array.isArray(window.CL_GAPS) ? window.CL_GAPS : [];
  const readyCommands = Array.isArray(window.CL_READY) ? window.CL_READY : [];
  if (!dataElement) return;

  let data;
  try {
    data = JSON.parse(dataElement.textContent || '{}');
  } catch (error) {
    console.error('Eingebettete Daten konnten nicht gelesen werden.', error);
    return;
  }

  const editions = data.editions || {};
  const java = editions.java;
  const bedrock = editions.bedrock;
  if (!java || !bedrock || !Array.isArray(java.commands) || !Array.isArray(bedrock.commands)) {
    console.error('Befehlsdaten fehlen oder sind unvollständig.');
    return;
  }

  const catalogCategories = catalog.categories || {};
  const javaCatalog = catalog.java || {};
  const bedrockCatalog = catalog.bedrock || {};
  const javaCommands = new Map(java.commands.map((cmd) => [cmd.name, cmd]));
  const bedrockCommands = new Map(bedrock.commands.map((cmd) => [cmd.name, cmd]));
  const javaRegistries = java.registries || {};
  const javaBlocks = java.blocks || {};
  const bedrockEnums = bedrock.enums || {};

  const JAVA_PARSER_VALUES = {
    gamemode: ['survival', 'creative', 'adventure', 'spectator'],
    entity_anchor: ['feet', 'eyes'],
    heightmap: ['world_surface', 'world_surface_wg', 'motion_blocking', 'motion_blocking_no_leaves', 'ocean_floor', 'ocean_floor_wg'],
    template_rotation: ['none', 'clockwise_90', '180', 'counterclockwise_90'],
    template_mirror: ['none', 'left_right', 'front_back'],
    operation: ['=', '+=', '-=', '*=', '/=', '%=', '<', '>', '><'],
    scoreboard_slot: ['list', 'sidebar', 'below_name'].concat(['black', 'dark_blue', 'dark_green', 'dark_aqua', 'dark_red', 'dark_purple', 'gold', 'gray', 'dark_gray', 'blue', 'green', 'aqua', 'red', 'light_purple', 'yellow', 'white'].map((color) => `sidebar.team.${color}`)),
    bool: ['true', 'false'],
    swizzle: ['x', 'y', 'z', 'xy', 'xz', 'yz', 'xyz'],
    swing_animation: ['mainhand', 'offhand'],
    team_color: ['black', 'dark_blue', 'dark_green', 'dark_aqua', 'dark_red', 'dark_purple', 'gold', 'gray', 'dark_gray', 'blue', 'green', 'aqua', 'red', 'light_purple', 'yellow', 'white'],
  };

  const byId = (id) => document.getElementById(id);
  const els = {
    editionSwitch: byId('edition-switch'),
    readyButton: byId('ready-button'),
    readyCount: byId('ready-count'),
    readyMenu: byId('ready-menu'),
    readyClose: byId('ready-close'),
    fillMenu: byId('fill-menu'),
    fillClose: byId('fill-close'),
    fillPanel: byId('fill-panel'),
    infoButton: byId('info-button'),
    importButton: byId('import-button'),
    importMenu: byId('import-menu'),
    importClose: byId('import-close'),
    importInput: byId('import-input'),
    importMessage: byId('import-message'),
    importApply: byId('import-apply'),
    importExpert: byId('import-expert'),
    importCancel: byId('import-cancel'),
    backButton: byId('back-button'),
    previewCard: byId('preview-card'),
    previewToggle: byId('preview-toggle'),
    previewCompactCode: byId('preview-compact-code'),
    copyCompact: byId('copy-compact'),
    quickTabs: byId('quick-tabs'),
    infoMenu: byId('info-menu'),
    infoClose: byId('info-close'),
    gapsCount: byId('gaps-count'),
    commandSearch: byId('command-search'),
    categoryList: byId('category-list'),
    commandCount: byId('command-count'),
    commandList: byId('command-list'),
    commandHead: byId('command-head'),
    editorCard: byId('editor-card'),
    statusBadge: byId('status-badge'),
    previewCode: byId('preview-code'),
    copyButton: byId('copy-button'),
    resetButton: byId('reset-button'),
    copyFeedback: byId('copy-feedback'),
    issues: byId('issues'),
    expertInput: byId('expert-input'),
    expertFromForm: byId('expert-from-form'),
    expertClear: byId('expert-clear'),
    gapsSection: byId('gaps-section'),
    gapsPanel: byId('gaps-panel'),
    gapsMeta: byId('gaps-meta'),
    gapsGrid: byId('gaps-grid'),
    readySection: byId('ready-section'),
    readyPanel: byId('ready-panel'),
    readyMeta: byId('ready-meta'),
    readyList: byId('ready-list'),
    footer: byId('footer'),
  };

  const numberFormat = new Intl.NumberFormat('de-DE');
  const dateFormat = new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const fmt = (value) => numberFormat.format(Number(value) || 0);
  const formatDate = (iso) => {
    if (!iso) return 'unbekannt';
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? 'unbekannt' : dateFormat.format(date);
  };
  const esc = (value) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const norm = (value) =>
    String(value ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  const byName = (a, b) => a.name.localeCompare(b.name, 'en');

  const EDITION_LABEL = { java: 'Java Edition', bedrock: 'Bedrock Edition' };
  const EDITION_SHORT = { java: 'Java', bedrock: 'Bedrock' };
  const GAP_EDITION_LABEL = { java: 'Java', bedrock: 'Bedrock', both: 'Java + Bedrock' };

  const INT_PATTERN = /^[+-]?\d+$/;
  const FLOAT_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
  const NUMERIC = {
    byte: { integer: true, min: -128n, max: 127n },
    short: { integer: true, min: -32768n, max: 32767n },
    integer: { integer: true, min: -2147483648n, max: 2147483647n },
    long: { integer: true, min: -9223372036854775808n, max: 9223372036854775807n },
    float: { integer: false, min: -3.4028234663852886e38, max: 3.4028234663852886e38 },
    double: { integer: false, min: -1.7976931348623157e308, max: 1.7976931348623157e308 },
  };
  const JAVA_REGISTRY_TYPES = {
    loot_table: 'loot_table',
    feature: 'worldgen/feature',
    dialog: 'dialog',
    dimension: 'dimension',
    item_stack: 'item',
    item_predicate: 'item',
    block_state: 'block',
    block_predicate: 'block',
    particle: 'particle_type',
  };

  // Vorschlagstypen des Servers, die einer eingebetteten Registry entsprechen.
  const JAVA_SUGGESTION_REGISTRIES = {
    available_sounds: 'sound_event',
    post_effects: 'post_effect',
  };

  const JAVA_SELECTOR_BASE = [
    { value: '@s', hint: 'eigener Spieler' },
    { value: '@p', hint: 'nächster Spieler' },
    { value: '@a', hint: 'alle Spieler' },
    { value: '@r', hint: 'zufälliger Spieler' },
  ];

  const BEDROCK_SELECTOR_OPTIONS = [
    { value: '@s', hint: 'eigener Spieler' },
    { value: '@p', hint: 'nächster Spieler' },
    { value: '@a', hint: 'alle Spieler' },
    { value: '@r', hint: 'zufälliger Spieler' },
    { value: '@e', hint: 'alle Entitäten' },
    { value: '@n', hint: 'nächste Entität' },
    { value: '@initiator', hint: 'Auslöser' },
  ];

  // Kurze Erklärung je Parameter-Feld. Schlüssel sind die Token-Namen in Kleinbuchstaben.
  const PARAM_HELP = {
    action: 'Unteraktion des Befehls, zum Beispiel add, remove oder set.',
    advancement: 'Fortschritt, auf den sich die Aktion bezieht.',
    allowed: 'Erlaubt oder verbietet die Einstellung (true oder false).',
    allowcommands: 'Legt fest, ob Operator-Befehle auf dem LAN-Server erlaubt sind.',
    amplifier: 'Stufe des Effekts. 0 ist Stufe I, 1 ist Stufe II.',
    amount: 'Menge oder Zahl, die verwendet wird.',
    anchor: 'Bezugspunkt: die Füße oder die Augen der Entität.',
    animation: 'Name der Animation.',
    animationseconds: 'Dauer der Animation in Sekunden.',
    arguments: 'Werte, die an die Funktion übergeben werden.',
    attribute: 'Attribut, zum Beispiel max_health oder movement_speed.',
    axes: 'Achsen, die auf ganze Blöcke gerundet werden (x, y, z oder eine Kombination).',
    begin: 'Erste Ecke des Bereichs oder erster Wert.',
    biome: 'Biom-ID, zum Beispiel plains.',
    blend_out_time: 'Übergangszeit beim Beenden der Animation.',
    block: 'Block-ID mit optionalen Blockzuständen, zum Beispiel stone oder oak_log[axis=y].',
    blockstates: 'Blockzustände in eckigen Klammern, zum Beispiel ["age"=1].',
    blue: 'Blauanteil der Farbe von 0 bis 1.',
    cause: 'Ursache des Schadens oder Verursacher.',
    center: 'Mittelpunkt des Bereichs.',
    chainedcommand: 'Restlicher Befehl nach dem execute-Baustein, zum Beispiel run say Hallo.',
    clock: 'Name der Weltuhr, zum Beispiel day.',
    color: 'Farbe, zum Beispiel red oder ein Hex-Wert.',
    command: 'Befehl oder Seite, die angezeigt werden soll.',
    components: 'Item-Komponenten als JSON, zum Beispiel {"minecraft:enchantments":{}}.',
    computepos: 'Blockposition, aus der der Kontext für die Berechnung kommt.',
    computetarget: 'Entität, aus der der Kontext für die Berechnung kommt.',
    contents: 'Anzeigetext für diese Zahl.',
    controller: 'Name des Animations-Controllers.',
    count: 'Anzahl der Wiederholungen oder der Items.',
    criteria: 'Bedingung, unter der das Ziel ausgelöst wird, zum Beispiel dummy.',
    criterion: 'Name des Kriteriums für diesen Fortschritt.',
    damageperblock: 'Schaden pro Block Entfernung außerhalb der Weltgrenze.',
    damager: 'Entität, die den Schaden verursacht.',
    damagetype: 'Schadensart, zum Beispiel generic oder fall.',
    data: 'Datenwert des Items, zum Beispiel 0.',
    delta: 'Streubereich der Partikel um die Position, zum Beispiel 0.1 0.1 0.1.',
    depth: 'Tiefe in Blöcken.',
    description: 'Beschreibung des Datenpakets.',
    destination: 'Zielposition oder Zielbereich.',
    dialog: 'Dialog-ID aus dem Datenpaket.',
    difficulty: 'Schwierigkeitsgrad, zum Beispiel normal.',
    dimension: 'Dimension, zum Beispiel overworld, nether oder the_end.',
    displayname: 'Anzeigename, der Spielern gezeigt wird.',
    distance: 'Entfernung in Blöcken.',
    duration: 'Dauer des Vorgangs.',
    easetime: 'Dauer des Kameraübergangs in Sekunden.',
    effect: 'Effekt-ID, zum Beispiel speed oder night_vision.',
    enchantment: 'Verzauberung, zum Beispiel sharpness.',
    enchantmentid: 'Nummer der Verzauberung (nur bei älteren Bedrock-Versionen nötig).',
    enchantmentname: 'Verzauberung, zum Beispiel sharpness.',
    end: 'Letzte Ecke des Bereichs.',
    entities: 'Entitäten oder Zielauswahl, zum Beispiel @e[type=zombie].',
    entity: 'Entität oder Zielauswahl, zum Beispiel @s oder @e[type=zombie].',
    event: 'Name des Ereignisses.',
    eventname: 'Name des Entitäts-Ereignisses.',
    existing: 'Name eines anderen Pakets, vor oder nach dem geladen wird.',
    facinganchor: 'Bezugspunkt des Ziels (Füße oder Augen), zu dem geblickt wird.',
    facingentity: 'Entität, zu der geblickt wird.',
    facinglocation: 'Position, zu der geblickt wird.',
    fadein: 'Einblendzeit in Ticks (20 Ticks sind eine Sekunde).',
    fadeinseconds: 'Einblendzeit in Sekunden.',
    fadeout: 'Ausblendzeit in Ticks (20 Ticks sind eine Sekunde).',
    fadeoutseconds: 'Ausblendzeit in Sekunden.',
    fadeseconds: 'Überblendzeit in Sekunden.',
    feature: 'Name eines Welt-Features.',
    filter: 'Blockprüfung: Nur passende Blöcke werden ersetzt.',
    fogid: 'ID der Nebeleinstellung.',
    fov_value: 'Blickfeld der Kamera in Grad.',
    foveasetime: 'Übergangszeit für das Blickfeld in Sekunden.',
    from: 'Startpunkt oder Quelle.',
    function: 'Funktion aus einem Daten- oder Verhaltenspaket.',
    gamemode: 'Spielmodus, zum Beispiel survival, creative oder adventure.',
    green: 'Grünanteil der Farbe von 0 bis 1.',
    height: 'Höhe in Blöcken.',
    heightmap: 'Höhenkarte, deren oberste Position verwendet wird.',
    hideparticles: 'Blendet die Partikel des Effekts aus (true) oder zeigt sie (false).',
    holdseconds: 'Dauer des Haltens in Sekunden.',
    host: 'Adresse des Zielservers oder Debuggers.',
    hostname: 'Adresse des Zielservers.',
    id: 'ID, zum Beispiel ein Name für Bossleiste, Paket oder Modifikator.',
    includeentities: 'Legt fest, ob Entitäten mit gespeichert oder geladen werden.',
    includeblocks: 'Legt fest, ob Blöcke mit gespeichert oder geladen werden.',
    includesequenceid: 'Legt fest, ob die Sequenz-ID in den Zufall einfließt.',
    includeworldseed: 'Legt fest, ob der Weltsamen in den Zufall einfließt.',
    index: 'Position in der Liste, an der etwas eingefügt wird.',
    integrity: 'Anteil der Blöcke, die platziert werden. 1 bedeutet alle.',
    intensity: 'Stärke des Kamerawackelns.',
    item: 'Item-ID, zum Beispiel diamond_sword.',
    item_predicate: 'Item-Prüfung, zum Beispiel diamond oder #planks.',
    itemname: 'Item-ID, zum Beispiel diamond_sword.',
    jigsawtarget: 'Zielname für den Jigsaw-Verbindungspunkt.',
    keepjigsaws: 'Legt fest, ob Jigsaw-Blöcke erhalten bleiben.',
    level: 'Stufe, zum Beispiel die Verzauberungsstufe.',
    liquidsettings: 'Legt fest, wie Wasser in der Struktur behandelt wird.',
    location: 'Position oder Blickziel.',
    lookatentity: 'Entität, zu der die Kamera oder Entität blickt.',
    lookatposition: 'Position, zu der die Kamera oder Entität blickt.',
    loot_table: 'Name der Loot-Tabelle, zum Beispiel chests/simple_dungeon.',
    'max distance': 'Größte Entfernung für die Zielhilfe.',
    max: 'Höchstwert.',
    maxcount: 'Höchstzahl der Items.',
    maxdepth: 'Maximale Tiefe der Jigsaw-Verbindungen.',
    maxheight: 'Höchste Höhe, unter der Spieler landen dürfen.',
    maxplayers: 'Maximale Spielerzahl für diese Sitzung.',
    maxrange: 'Größter Abstand zum Mittelpunkt.',
    members: 'Spieler, die dem Team zugeordnet werden.',
    message: 'Nachrichtentext.',
    messageid: 'ID des Skript-Ereignisses.',
    min: 'Kleinster Wert.',
    minimumvolume: 'Mindestlautstärke, damit der Sound noch hörbar ist.',
    minutes: 'Minuten bis zur Trennung bei Inaktivität.',
    mirror: 'Spiegelung der Struktur oder Vorlage.',
    mode: 'Betriebsart oder Unteraktion des Befehls.',
    modifier: 'Loot-Modifikator, der auf die Items angewendet wird.',
    name: 'Name, zum Beispiel für Team, Paket oder Entität.',
    nametag: 'Anzeigename der Entität, der über ihr schwebt.',
    nbt: 'NBT-Daten in geschweiften Klammern, zum Beispiel {NoGravity:1b}.',
    next_state: 'Name des nächsten Animationszustands.',
    npc: 'NPC, auf den sich der Dialog bezieht.',
    numberoftimes: 'Anzahl der Durchläufe.',
    objective: 'Name des Scoreboard-Ziels.',
    offerid: 'ID des Store-Angebots.',
    oldblockhandling: 'Was mit dem bisherigen Block passiert: replace, destroy oder keep.',
    onlyrequiredtests: 'Legt fest, ob nur Pflicht-Tests ausgeführt werden.',
    operation: 'Rechenoperation, zum Beispiel += oder >.',
    origin: 'Zielauswahl, auf die sich der execute-Baustein bezieht.',
    page: 'Seitennummer der Hilfe.',
    path: 'NBT-Pfad innerhalb der Daten, zum Beispiel Pos[1].',
    permission: 'Berechtigung, zum Beispiel member oder operator.',
    pfidormsa: 'Spieler-ID oder Microsoft-Konto-Kennung für die Weiterleitung.',
    pitch: 'Tonhöhe des Sounds oder Blickneigung, je nach Befehl.',
    player: 'Spieler oder Zielauswahl, zum Beispiel @s.',
    playername: 'Name des Spielers.',
    players: 'Spieler oder Zielauswahl, zum Beispiel @a.',
    poi: 'Typ des Punkts von Interesse, zum Beispiel village.',
    poi_type: 'Typ des Punkts von Interesse, zum Beispiel village.',
    pool: 'Vorlagenpool für die Jigsaw-Struktur.',
    port: 'Port des Zielservers oder Debuggers.',
    pos: 'Position, zum Beispiel ~ ~1 ~ oder 0 64 0.',
    position: 'Position, zum Beispiel ~ ~1 ~ oder 0 64 0.',
    posteffect: 'Name des Nachbearbeitungseffekts, zum Beispiel creeper.',
    predicate: 'Prädikat aus einem Datenpaket (Bedingung).',
    preset: 'Kameravoreinstellung, zum Beispiel minecraft:free.',
    'preset id': 'ID der Kameravoreinstellung.',
    prefix: 'Text vor dem Spielernamen und der Nachricht.',
    provider: 'Zahlenanbieter oder fester Wert, der berechnet wird.',
    query: 'Fragt den aktuellen Wert ab, statt ihn zu ändern.',
    radius: 'Radius in Blöcken.',
    rate: 'Tickrate (Ticks pro Sekunde) oder Abspielgeschwindigkeit.',
    'raw json message': 'JSON-Textkomponente, zum Beispiel {"rawtext":[{"text":"Hallo"}]}.',
    'raw json titletext': 'Titel als JSON-Textkomponente.',
    category: 'Bereich des Scoreboards, zum Beispiel objectives oder players.',
    checkforblocks: 'Legt fest, ob das Ziel frei sein muss.',
    clonemode: 'Legt fest, wie mit dem Zielbereich umgegangen wird: normal, force oder move.',
    condition: 'Bedingung für diesen schedule-Baustein.',
    delaymode: 'Legt fest, ob ein geplanter Befehl ersetzt oder ergänzt wird.',
    entitytype: 'Typ der Entität, die erzeugt oder geritten wird.',
    'exclude-vanilla': 'Blendet Vanilla-Packs aus.',
    forceprovidedpositionondimensionchange: 'Legt fest, ob die Position beim Dimensionswechsel erzwungen wird.',
    hud_element: 'HUD-Element, das ein- oder ausgeblendet wird.',
    lock: 'Legt fest, ob die Tageszeit gesperrt ist.',
    maskmode: 'Legt fest, welche Blöcke kopiert werden: replace oder masked.',
    option: 'Einstellung, die gesetzt werden soll.',
    preload: 'Legt fest, ob der Bereich sofort geladen wird.',
    range: 'Wertebereich, zum Beispiel 1..5.',
    reason: 'Grund, der angezeigt wird.',
    redirecttype: 'Art des Store-Angebots: marketplace oder character.',
    seconds: 'Dauer in Sekunden.',
    setting: 'Einstellung, die geändert wird.',
    slottype: 'Art des Inventarplatzes, zum Beispiel slot.weapon.mainhand.',
    stacktype: 'Gibt den Pack-Stack des Servers oder Clients aus.',
    state: 'Zustand: enabled oder disabled.',
    structure: 'Struktur-ID oder Name der Struktur.',
    subcommand: 'execute-Baustein, der ausgeführt wird, zum Beispiel as oder positioned.',
    timemarkeroccurrence: 'Welche Zeitmarke verwendet wird: next, previous oder stay.',
    titlelocation: 'Art des Titels: title, subtitle oder actionbar.',
    to: 'Zielpunkt oder Ende.',
    verbose: 'Zeigt zusätzliche Angaben an.',
    recipe: 'Rezept-ID oder * für alle Rezepte.',
    red: 'Rotanteil der Farbe von 0 bis 1.',
    repeatmode: 'Wiederholung: einmal abspielen oder in Schleife.',
    respectteams: 'Legt fest, ob Spieler eines Teams zusammen bleiben.',
    ride: 'Entität, auf die aufgestiegen wird.',
    riders: 'Entitäten, die reiten sollen.',
    rides: 'Entitäten, die als Reittiere dienen.',
    rotation: 'Blickrichtung als zwei Werte: Gieren und Neigen.',
    rotationsteps: 'Drehschritte, um die gedreht werden darf.',
    rule: 'Name der Spielregel, zum Beispiel keepinventory.',
    savemode: 'Ablageort: disk oder memory.',
    scale: 'Faktor, mit dem das Ergebnis multipliziert wird.',
    scenename: 'Name der Dialogszene.',
    score: 'Punktzahl.',
    seed: 'Zufallssamen als ganze Zahl.',
    selector: 'Zielauswahl, zum Beispiel @s.',
    sequence: 'Name der Zufallssequenz.',
    server: 'Serveradresse oder Spielerkennung für die Weiterleitung.',
    serveruri: 'Adresse des WebSocket-Servers, zum Beispiel wss://example.com.',
    shaketype: 'Art des Wackelns: positional oder rotational.',
    slot: 'Inventarplatz, zum Beispiel weapon.mainhand.',
    slotid: 'Nummer des Inventarplatzes.',
    slots: 'Inventarplätze, zum Beispiel weapon.mainhand oder container.0.',
    sound: 'Sound-ID, zum Beispiel entity.player.levelup oder random.levelup.',
    source: 'Quelle der Daten oder Werte.',
    sourcedimension: 'Dimension der Quelle.',
    sourceobjective: 'Scoreboard-Ziel der Quelle.',
    sourcepath: 'NBT-Pfad in der Quelle.',
    sourceslots: 'Inventarplätze der Quelle.',
    spawnpoint: 'Spawnposition.',
    spawnpos: 'Position, an der die Entität erscheint.',
    spawnevent: 'Ereignis beim Erscheinen oder Aufsteigen.',
    speed: 'Geschwindigkeit der Partikel.',
    spreaddistance: 'Mindestabstand zwischen den Spielern.',
    start: 'Startposition oder Startindex.',
    stay: 'Standzeit in Ticks (20 Ticks sind eine Sekunde).',
    stop_expression: 'Bedingung, die die Animation beendet.',
    style: 'Stil für die Zahlendarstellung, zum Beispiel {"color":"gold"}.',
    suffix: 'Text hinter dem Spielernamen und der Nachricht.',
    tags: 'Tags, nach denen gesucht wird.',
    target: 'Ziel des Befehls, zum Beispiel @s oder @e[type=zombie].',
    targetblockposition: 'Blockposition, aus der das Item stammt.',
    targetdimension: 'Zieldimension.',
    targetname: 'Name des Ziels.',
    targetobjective: 'Scoreboard-Ziel des Ziels.',
    targetpath: 'NBT-Pfad, der geändert werden soll.',
    targetpos: 'Zielposition.',
    targets: 'Ziele des Befehls, zum Beispiel @s, @a oder @e[type=zombie].',
    team: 'Name des Teams.',
    template: 'Vorlagen-ID aus einem Datenpaket.',
    testname: 'Name des Tests.',
    tests: 'Test-Auswahl.',
    testsperrow: 'Anzahl der Tests pro Reihe.',
    tilename: 'Block-ID, zum Beispiel stone.',
    time: 'Zeitangabe, zum Beispiel 20, 10s oder 3d.',
    timemarker: 'Zeitmarke, die gesetzt oder abgefragt wird.',
    timemarkername: 'Name der Zeitmarke in der Weltuhr.',
    timeline: 'Name der Zeitachse.',
    title: 'Art des Titels: title, subtitle oder actionbar.',
    titletext: 'Text des Titels.',
    tool: 'Item, das als Werkzeug benutzt wird.',
    trackname: 'Name des Musikstücks, zum Beispiel record.cat.',
    type: 'Art oder Untertyp, der gewählt wird.',
    untilfailed: 'Legt fest, ob beim ersten Fehlschlag abgebrochen wird.',
    userprovidedid: 'Eigene ID, unter der der Nebel gespeichert wird.',
    value: 'Wert, der gesetzt oder verglichen wird.',
    var: 'Name der Variable für die Position.',
    vehicle: 'Fahrzeug, auf das die Entität aufsteigt.',
    victim: 'Zielentität oder Spieler.',
    viewers: 'Spieler, die die Partikel sehen.',
    visible: 'Sichtbarkeit: anzeigen oder ausblenden.',
    volume: 'Lautstärke des Sounds oder der Musik.',
    waterlogged: 'Legt fest, ob Wasser in die Struktur gefüllt wird.',
    waypoint: 'Wegpunkt, der geändert wird.',
    width: 'Breite in Blöcken.',
    x: 'X-Koordinate.',
    'x angle': 'Zielhilfe-Winkel in X-Richtung in Grad.',
    xentityoffset: 'Versatz der Kamera zur Entität in X-Richtung.',
    xrot: 'Neigung um die X-Achse (nach oben oder unten).',
    xtargetcenteroffset: 'Versatz des Kamerazentrums in X-Richtung.',
    xviewoffset: 'Versatz der Kameraansicht in X-Richtung.',
    'y angle': 'Zielhilfe-Winkel in Y-Richtung in Grad.',
    yaw: 'Blickrichtung nach links oder rechts in Grad.',
    yentityoffset: 'Versatz der Kamera zur Entität in Y-Richtung.',
    yrot: 'Drehung um die Y-Achse (nach links oder rechts).',
    ytargetcenteroffset: 'Versatz des Kamerazentrums in Y-Richtung.',
    yviewoffset: 'Versatz der Kameraansicht in Y-Richtung.',
    z: 'Z-Koordinate.',
    zentityoffset: 'Versatz der Kamera zur Entität in Z-Richtung.',
    ztargetcenteroffset: 'Versatz des Kamerazentrums in Z-Richtung.',
    '<tool>|mainhand|offhand': 'Hand, die das Werkzeug hält: Haupthand oder Nebenhand.',
    'all-dimensions': 'Wendet die Änderung auf alle Dimensionen an.',
    anchored: 'Legt fest, von wo die Ausführung gemessen wird: Füße oder Augen.',
    animationmode: 'Legt fest, wie die Animation abgespielt wird.',
    attach_to_entity: 'Legt fest, ob die Kamera an die Entität gebunden ist.',
    change: 'Legt fest, was geändert wird.',
    circle: 'Legt fest, ob der Bereich kreisförmig ist.',
    clear: 'Leert die Einstellung.',
    cleartype: 'Legt fest, was geleert wird.',
    clockname: 'Name der Weltuhr, zum Beispiel day.',
    clockquery: 'Fragt den Wert der Weltuhr ab, statt ihn zu ändern.',
    'control scheme': 'Name des Steuerungsschemas.',
    default: 'Setzt die Einstellung auf den Standardwert zurück.',
    detach_from_entity: 'Legt fest, ob die Kamera von der Entität gelöst wird.',
    displayslot: 'Platz, an dem etwas angezeigt wird, zum Beispiel list oder sidebar.',
    ease: 'Legt die Übergangsart fest.',
    easetype: 'Art des Übergangs, zum Beispiel linear.',
    entity_offset: 'Versatz zwischen Kamera und Entität.',
    facing: 'Blickrichtung für die Ausführung.',
    fade: 'Überblendung für die Kamerafahrt.',
    featurerule: 'Name einer Feature-Regel.',
    fov_clear: 'Setzt das Blickfeld auf den Standard zurück.',
    fov_set: 'Setzt das Blickfeld der Kamera.',
    foveasetype: 'Art des Blickfeld-Übergangs.',
    give: 'Legt fest, ob das Item gegeben wird.',
    howtofill: 'Legt fest, wie der Bereich gefüllt wird.',
    ignorestartheight: 'Ignoriert die Starthöhe bei der Spielerverteilung.',
    matches: 'Anzahl der Treffer.',
    max_depth: 'Maximale Tiefe der Jigsaw-Verbindungen.',
    minvolume: 'Mindestlautstärke, damit der Sound noch hörbar ist.',
    olditemhandling: 'Was mit dem bisherigen Item passiert.',
    open: 'Öffnet das Dialogfenster.',
    play_spline: 'Name der Spline, die abgespielt wird.',
    removetarget: 'Entfernt das Ziel, statt es zu setzen.',
    repeatcount: 'Anzahl der Wiederholungen.',
    replaceblockstates: 'Ersetzt vorhandene Blockzustände.',
    replacetilename: 'Ersetzt den bisherigen Block.',
    reset: 'Setzt die Einstellung zurück.',
    riderules: 'Regeln für das Reiten, zum Beispiel ob Teleport erlaubt ist.',
    rot: 'Blickrichtung als zwei Werte: Gieren und Neigen.',
    'scan mode': 'Legt fest, wie der Bereich durchsucht wird.',
    'secondary subcommand': 'Weiterer Unterbefehl.',
    set: 'Setzt die Einstellung.',
    sortorder: 'Sortierung der Liste: aufsteigend oder absteigend.',
    stoponfailure: 'Bricht beim ersten Fehlschlag ab.',
    tag: 'Tag, der gesetzt oder geprüft wird.',
    "tag list (optional flags 'withouttags' and 'rotationsteps')":
      'Liste von Tags mit optionalen Angaben wie withoutTags oder rotationSteps.',
    take: 'Entnimmt den Wert.',
    'target mode': 'Legt fest, wie das Ziel behandelt wird.',
    targetcenteroffset: 'Versatz des Kamerazentrums zum Ziel.',
    targetentity: 'Entität, die als Ziel dient.',
    teleportrules: 'Regeln für das Teleportieren beim Reiten.',
    times: 'Anzahl der Wiederholungen.',
    usenewchunksonly: 'Verwendet nur neu erzeugte Chunks.',
    view_offset: 'Versatz der Kameraansicht.',
  };

  // Verständliche deutsche Feldnamen. Schlüssel sind die Token-Namen in Kleinbuchstaben.
  const PARAM_LABELS = {
    '<tool>|mainhand|offhand': 'Hand',
    action: 'Aktion',
    advancement: 'Fortschritt',
    'all-dimensions': 'Alle Dimensionen',
    allowcommands: 'Befehle erlauben',
    allowed: 'Erlaubt',
    amount: 'Menge',
    amplifier: 'Stufe',
    anchor: 'Bezugspunkt',
    anchored: 'Ankerpunkt',
    animation: 'Animation',
    animationmode: 'Animationsmodus',
    animationseconds: 'Animationsdauer',
    arguments: 'Argumente',
    attach_to_entity: 'An Entität hängen',
    attribute: 'Attribut',
    axes: 'Achsen',
    begin: 'Anfang',
    biome: 'Biom',
    blend_out_time: 'Übergangszeit',
    block: 'Block',
    blockstates: 'Blockzustände',
    blue: 'Blauanteil',
    category: 'Kategorie',
    cause: 'Ursache',
    center: 'Mittelpunkt',
    chainedcommand: 'Folgebefehl',
    change: 'Änderung',
    checkforblocks: 'Ziel prüfen',
    circle: 'Kreis',
    clear: 'Leeren',
    cleartype: 'Leerungsart',
    clock: 'Weltuhr',
    clockname: 'Name der Weltuhr',
    clockquery: 'Weltuhr abfragen',
    clonemode: 'Kopiermodus',
    color: 'Farbe',
    command: 'Befehl',
    components: 'Komponenten',
    computepos: 'Rechenposition',
    computetarget: 'Rechenziel',
    condition: 'Bedingung',
    contents: 'Anzeigetext',
    'control scheme': 'Steuerungsschema',
    controller: 'Steuerung',
    count: 'Anzahl',
    criteria: 'Kriterium',
    criterion: 'Kriterium',
    damageperblock: 'Schaden pro Block',
    damager: 'Verursacher',
    damagetype: 'Schadensart',
    data: 'Datenwert',
    default: 'Standard',
    delaymode: 'Verzögerungsmodus',
    delta: 'Streubereich',
    depth: 'Tiefe',
    description: 'Beschreibung',
    destination: 'Ziel',
    detach_from_entity: 'Von Entität lösen',
    dialog: 'Dialog',
    difficulty: 'Schwierigkeit',
    dimension: 'Dimension',
    displayname: 'Anzeigename',
    displayslot: 'Anzeigeplatz',
    distance: 'Entfernung',
    duration: 'Dauer',
    ease: 'Übergang',
    easetime: 'Übergangsdauer',
    easetype: 'Übergangsart',
    effect: 'Effekt',
    enchantment: 'Verzauberung',
    enchantmentid: 'Verzauberungsnummer',
    enchantmentname: 'Verzauberung',
    end: 'Ende',
    entities: 'Entitäten',
    entity: 'Entität',
    entity_offset: 'Entitätsversatz',
    entitytype: 'Entitätstyp',
    event: 'Ereignis',
    eventname: 'Ereignisname',
    'exclude-vanilla': 'Vanilla ausblenden',
    existing: 'Vorhandenes Paket',
    facing: 'Blickrichtung',
    facinganchor: 'Blickpunkt',
    facingentity: 'Blickziel (Entität)',
    facinglocation: 'Blickziel (Position)',
    fade: 'Überblendung',
    fadein: 'Einblenden',
    fadeinseconds: 'Einblendzeit',
    fadeout: 'Ausblenden',
    fadeoutseconds: 'Ausblendzeit',
    fadeseconds: 'Überblendzeit',
    feature: 'Feature',
    featurerule: 'Feature-Regel',
    filter: 'Filter',
    fogid: 'Nebel-ID',
    forceprovidedpositionondimensionchange: 'Position beim Dimensionswechsel erzwingen',
    fov_clear: 'Blickfeld zurücksetzen',
    fov_set: 'Blickfeld setzen',
    fov_value: 'Blickfeld',
    foveasetime: 'Blickfeld-Übergangsdauer',
    foveasetype: 'Blickfeld-Übergangsart',
    from: 'Von',
    function: 'Funktion',
    gamemode: 'Spielmodus',
    give: 'Geben',
    green: 'Grünanteil',
    height: 'Höhe',
    heightmap: 'Höhenkarte',
    hideparticles: 'Partikel ausblenden',
    holdseconds: 'Haltedauer',
    host: 'Host',
    hostname: 'Hostname',
    howtofill: 'Füllart',
    hud_element: 'HUD-Element',
    id: 'ID',
    ignorestartheight: 'Starthöhe ignorieren',
    includeblocks: 'Blöcke einschließen',
    includeentities: 'Entitäten einschließen',
    includesequenceid: 'Sequenz-ID einbeziehen',
    includeworldseed: 'Weltseed einbeziehen',
    index: 'Position',
    integrity: 'Vollständigkeit',
    intensity: 'Stärke',
    item: 'Item',
    item_predicate: 'Item-Prüfung',
    itemname: 'Item',
    jigsawtarget: 'Jigsaw-Ziel',
    keepjigsaws: 'Jigsaws behalten',
    level: 'Stufe',
    liquidsettings: 'Wasserverhalten',
    location: 'Position',
    lock: 'Tagessperre',
    lookatentity: 'Blickziel (Entität)',
    lookatposition: 'Blickziel (Position)',
    loot_table: 'Loot-Tabelle',
    maskmode: 'Maskenmodus',
    matches: 'Treffer',
    max: 'Maximum',
    'max distance': 'Max. Entfernung',
    max_depth: 'Max. Tiefe',
    maxcount: 'Max. Anzahl',
    maxdepth: 'Max. Tiefe',
    maxheight: 'Max. Höhe',
    maxplayers: 'Max. Spieler',
    maxrange: 'Max. Abstand',
    members: 'Mitglieder',
    message: 'Nachricht',
    messageid: 'Nachrichten-ID',
    min: 'Minimum',
    minimumvolume: 'Mindestlautstärke',
    minutes: 'Minuten',
    minvolume: 'Mindestlautstärke',
    mirror: 'Spiegelung',
    mode: 'Modus',
    modifier: 'Modifikator',
    name: 'Name',
    nametag: 'Anzeigename',
    nbt: 'NBT-Daten',
    next_state: 'Nächster Zustand',
    npc: 'NPC',
    numberoftimes: 'Anzahl der Durchläufe',
    objective: 'Scoreboard-Ziel',
    offerid: 'Angebots-ID',
    oldblockhandling: 'Blockbehandlung',
    olditemhandling: 'Itembhandlung',
    onlyrequiredtests: 'Nur Pflicht-Tests',
    open: 'Öffnen',
    operation: 'Rechenoperation',
    option: 'Option',
    origin: 'Ausgangspunkt',
    page: 'Seite',
    path: 'Pfad',
    permission: 'Berechtigung',
    pfidormsa: 'Spieler-ID',
    pitch: 'Tonhöhe',
    play_spline: 'Spline abspielen',
    player: 'Spieler',
    playername: 'Spielername',
    players: 'Spieler',
    poi: 'POI-Typ',
    poi_type: 'POI-Typ',
    pool: 'Vorlagenpool',
    port: 'Port',
    pos: 'Position',
    position: 'Position',
    posteffect: 'Nachbearbeitung',
    predicate: 'Prädikat',
    prefix: 'Präfix',
    preload: 'Vorladen',
    preset: 'Voreinstellung',
    'preset id': 'Voreinstellungs-ID',
    provider: 'Anbieter',
    query: 'Abfragen',
    radius: 'Radius',
    range: 'Bereich',
    rate: 'Rate',
    'raw json message': 'JSON-Nachricht',
    'raw json titletext': 'JSON-Titeltext',
    reason: 'Grund',
    recipe: 'Rezept',
    red: 'Rotanteil',
    redirecttype: 'Angebotsart',
    removetarget: 'Ziel entfernen',
    repeatcount: 'Wiederholungen',
    repeatmode: 'Wiederholungsmodus',
    replaceblockstates: 'Blockzustände ersetzen',
    replacetilename: 'Block ersetzen',
    reset: 'Zurücksetzen',
    respectteams: 'Teams beachten',
    ride: 'Reittier',
    riders: 'Reiter',
    riderules: 'Reitregeln',
    rides: 'Reittiere',
    rot: 'Blickrichtung',
    rotation: 'Drehung',
    rotationsteps: 'Drehschritte',
    rule: 'Spielregel',
    savemode: 'Speicherart',
    scale: 'Faktor',
    'scan mode': 'Scanmodus',
    scenename: 'Szenenname',
    score: 'Punktzahl',
    'secondary subcommand': 'Unterbefehl',
    seconds: 'Sekunden',
    seed: 'Zufallssamen',
    selector: 'Zielauswahl',
    sequence: 'Zufallssequenz',
    server: 'Server',
    serveruri: 'Server-Adresse',
    set: 'Setzen',
    setting: 'Einstellung',
    shaketype: 'Wackelart',
    slot: 'Inventarplatz',
    slotid: 'Platznummer',
    slots: 'Inventarplätze',
    slottype: 'Platzart',
    sortorder: 'Sortierung',
    sound: 'Sound',
    source: 'Quelle',
    sourcedimension: 'Quelldimension',
    sourceobjective: 'Quell-Ziel',
    sourcepath: 'Quellpfad',
    sourceslots: 'Quellplätze',
    spawnevent: 'Spawn-Ereignis',
    spawnpoint: 'Spawnpunkt',
    spawnpos: 'Spawnposition',
    speed: 'Geschwindigkeit',
    spreaddistance: 'Mindestabstand',
    stacktype: 'Stapelart',
    start: 'Start',
    state: 'Zustand',
    stay: 'Standzeit',
    stop_expression: 'Stopp-Bedingung',
    stoponfailure: 'Bei Fehler stoppen',
    structure: 'Struktur',
    style: 'Stil',
    subcommand: 'Unterbefehl',
    suffix: 'Suffix',
    tag: 'Tag',
    "tag list (optional flags 'withouttags' and 'rotationsteps')": 'Tag-Liste',
    tags: 'Tags',
    take: 'Entnehmen',
    target: 'Ziel',
    'target mode': 'Zielmodus',
    targetblockposition: 'Blockposition',
    targetcenteroffset: 'Zielversatz',
    targetdimension: 'Zieldimension',
    targetentity: 'Zielentität',
    targetname: 'Zielname',
    targetobjective: 'Ziel-Scoreboard',
    targetpath: 'Zielpfad',
    targetpos: 'Zielposition',
    targets: 'Ziel',
    team: 'Team',
    teleportrules: 'Teleportregeln',
    template: 'Vorlage',
    testname: 'Testname',
    tests: 'Tests',
    testsperrow: 'Tests pro Reihe',
    tilename: 'Block',
    time: 'Zeit',
    timeline: 'Zeitachse',
    timemarker: 'Zeitmarke',
    timemarkername: 'Name der Zeitmarke',
    timemarkeroccurrence: 'Zeitmarken-Auswahl',
    times: 'Anzahl',
    title: 'Titelart',
    titlelocation: 'Titelart',
    titletext: 'Titeltext',
    to: 'Nach',
    tool: 'Werkzeug',
    trackname: 'Musiktitel',
    type: 'Typ',
    untilfailed: 'Bis zum Fehlschlag',
    usenewchunksonly: 'Nur neue Chunks',
    userprovidedid: 'Eigene ID',
    value: 'Wert',
    var: 'Variable',
    vehicle: 'Fahrzeug',
    verbose: 'Ausführlich',
    victim: 'Opfer',
    view_offset: 'Ansichtsversatz',
    viewers: 'Zuschauer',
    visible: 'Sichtbar',
    volume: 'Lautstärke',
    waterlogged: 'Mit Wasser füllen',
    waypoint: 'Wegpunkt',
    width: 'Breite',
    x: 'X',
    'x angle': 'Winkel X',
    xentityoffset: 'X-Versatz Entität',
    xrot: 'Neigung X',
    xtargetcenteroffset: 'X-Versatz Zielmitte',
    xviewoffset: 'X-Versatz Ansicht',
    'y angle': 'Winkel Y',
    yaw: 'Blickrichtung',
    yentityoffset: 'Y-Versatz Entität',
    yrot: 'Neigung Y',
    ytargetcenteroffset: 'Y-Versatz Zielmitte',
    yviewoffset: 'Y-Versatz Ansicht',
    z: 'Z',
    zentityoffset: 'Z-Versatz Entität',
    ztargetcenteroffset: 'Z-Versatz Zielmitte',
  };

  function paramKey(token) {
    return String(token || '').trim().toLowerCase();
  }

  function paramHelp(token) {
    const key = paramKey(token);
    return Object.prototype.hasOwnProperty.call(PARAM_HELP, key) ? PARAM_HELP[key] : '';
  }

  function paramLabel(token) {
    const key = paramKey(token);
    if (Object.prototype.hasOwnProperty.call(PARAM_LABELS, key)) return PARAM_LABELS[key];
    const fallback = String(token || '')
      .replace(/[_-]+/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .trim();
    return fallback ? fallback.charAt(0).toUpperCase() + fallback.slice(1) : 'Wert';
  }

  const JAVA_ARG_SPAN = { block_pos: 3, vec3: 3, vec2: 2, column_pos: 2, rotation: 2 };
  // Argumente, die den Rest der Zeile übernehmen, zum Beispiel Nachrichtentexte mit Leerzeichen.
  const JAVA_GREEDY_TYPES = new Set(['message', 'greedy_string']);
  const BEDROCK_ARG_SPAN = { POSITION_FLOAT: 3, POSITION: 3 };
  const BEDROCK_GREEDY_TYPES = new Set(['EXECUTECHAINEDOPTION_0', 'MESSAGE_ROOT', 'RAWTEXT']);

  // Schnelllisten oben in der Liste. Die Schrift ist mindestens 12px (0.75rem).
  const QUICK_TABS = [
    { id: 'all', label: 'Alle' },
    { id: 'favorites', label: 'Favoriten' },
    { id: 'recent', label: 'Zuletzt' },
    { id: 'popular', label: 'Beliebt' },
  ];
  // Kuratierte Liste häufiger Befehle je Edition; lokale Nutzung zählt mit.
  const POPULAR_COMMANDS = {
    java: ['give', 'execute', 'teleport', 'gamemode', 'time', 'weather', 'effect', 'summon', 'setblock', 'fill', 'clear', 'gamerule', 'tp', 'say', 'tellraw'],
    bedrock: ['give', 'execute', 'teleport', 'gamemode', 'time', 'weather', 'effect', 'summon', 'setblock', 'fill', 'clear', 'gamerule', 'say', 'tellraw'],
  };
  // Auf-/Zu-Stand der einklappbaren Abschnitte bleibt beim Neuzeichnen erhalten.
  const foldOpen = { example: false, steps: false, extra: false };

  const state = {
    edition: 'java',
    category: 'all',
    quick: 'all',
    search: '',
    selected: { java: null, bedrock: null },
    java: { steps: [], expert: '' },
    bedrock: { command: null, overloadIndex: 0, data: {}, expert: '' },
  };

  let comboDefs = new Map();
  let lastFieldEl = null;
  let comboRuntime = { key: null, values: [], active: -1 };
  let suppressComboFocus = false;
  let currentChoices = [];
  let rootPickerQuery = '';
  let lastModel = null;
  let fillContext = null;
  const readyVersionIndex = new Map();
  const readyExpanded = new Set();

  function editionData(id) {
    return id === 'java' ? java : bedrock;
  }

  function commandsFor(id) {
    return id === 'java' ? java.commands : bedrock.commands;
  }

  function catalogEntry(editionId, name) {
    const map = editionId === 'java' ? javaCatalog : bedrockCatalog;
    return map[name] || null;
  }

  function searchHaystack(editionId, cmd) {
    const entry = catalogEntry(editionId, cmd.name);
    const categoryMeta = entry ? catalogCategories[entry.c] : null;
    return norm(
      [
        cmd.name,
        (cmd.aliases || []).join(' '),
        cmd.description || '',
        entry ? entry.d : '',
        categoryMeta ? categoryMeta.label : '',
      ].join(' '),
    );
  }

  /* ------------------------------------------------------------------ */
  /* Kopfzeile, Sidebar, Lücken, Footer                                  */
  /* ------------------------------------------------------------------ */

  function renderEditionSwitch() {
    els.editionSwitch.innerHTML = ['java', 'bedrock']
      .map((id) => {
        const ed = editionData(id);
        return `<button type="button" class="edition-tab edition-tab--${id}" data-edition="${id}" aria-pressed="${state.edition === id}" title="${esc(EDITION_LABEL[id])} ${esc(ed.version)}">
          <span class="edition-tab__dot" aria-hidden="true"></span>
          <span>${esc(EDITION_SHORT[id])}</span>
          <span class="edition-tab__ver">${esc(ed.version)}</span>
        </button>`;
      })
      .join('');
  }

  function renderQuickTabs() {
    if (!els.quickTabs) return;
    els.quickTabs.innerHTML = QUICK_TABS.map(
      (tab) => `<button type="button" class="quick-tab" data-quick="${tab.id}" aria-pressed="${state.quick === tab.id}">${esc(tab.label)}</button>`,
    ).join('');
  }

  function renderCategories() {
    if (!els.categoryList) return;
    els.categoryList.hidden = state.quick !== 'all';
    const cmds = commandsFor(state.edition);
    const q = norm(state.search.trim());
    const searched = q ? cmds.filter((cmd) => searchHaystack(state.edition, cmd).includes(q)) : cmds;
    const counts = new Map();
    for (const cmd of searched) {
      const entry = catalogEntry(state.edition, cmd.name);
      const cat = entry ? entry.c : null;
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    const chips = [
      `<button type="button" class="cat-chip" data-category="all" aria-pressed="${state.category === 'all'}" title="Alle Befehle">Alle <span class="cat-chip__count">${fmt(searched.length)}</span></button>`,
    ];
    for (const [key, meta] of Object.entries(catalogCategories)) {
      chips.push(
        `<button type="button" class="cat-chip" data-category="${esc(key)}" aria-pressed="${state.category === key}" title="${esc(meta.hint || '')}">${esc(meta.label)} <span class="cat-chip__count">${fmt(counts.get(key) || 0)}</span></button>`,
      );
    }
    els.categoryList.innerHTML = chips.join('');
  }

  function filteredCommands() {
    const cmds = commandsFor(state.edition).slice().sort(byName);
    const q = norm(state.search.trim());
    return cmds.filter((cmd) => {
      const entry = catalogEntry(state.edition, cmd.name);
      if (state.category !== 'all' && (!entry || entry.c !== state.category)) return false;
      if (q && !searchHaystack(state.edition, cmd).includes(q)) return false;
      return true;
    });
  }

  function commandItemHtml(cmd) {
    const entry = catalogEntry(state.edition, cmd.name);
    const aliases = cmd.aliases && cmd.aliases.length ? cmd.aliases.map((alias) => '/' + esc(alias)).join(' ') : '';
    return `<button type="button" class="cmd-item" data-command="${esc(cmd.name)}" aria-current="${cmd.name === state.selected[state.edition]}">
      <span class="cmd-item__top">
        <span class="cmd-item__name">/${esc(cmd.name)}</span>
        ${aliases ? `<span class="cmd-item__alias">${aliases}</span>` : ''}
      </span>
      <span class="cmd-item__desc">${esc(entry ? entry.d : '')}</span>
    </button>`;
  }

  function savedItemHtml(text, note) {
    const value = String(text || '');
    return `<button type="button" class="cmd-item cmd-item--saved" data-saved-command="${esc(value)}" title="${esc(value)}">
      <span class="cmd-item__top"><span class="cmd-item__name">${esc(value)}</span></span>
      <span class="cmd-item__desc">${esc(note)}</span>
    </button>`;
  }

  function renderQuickList() {
    const editionId = state.edition;
    const ed = editionData(editionId);
    const q = norm(state.search.trim());
    const cmdMap = new Map(commandsFor(editionId).map((cmd) => [cmd.name, cmd]));
    let html = '';
    let count = 0;
    let emptyText = '';
    let summary = '';
    if (state.quick === 'favorites') {
      const entries = readStorageList(`bb:favorites:${editionId}`).filter((text) => !q || norm(text).includes(q));
      count = entries.length;
      summary = `${fmt(count)} Favoriten`;
      emptyText = q
        ? 'Kein Favorit passt zur Suche.'
        : 'Noch keine Favoriten. Öffnen Sie einen Befehl und speichern Sie ihn in den Zusatzinfos als Favorit.';
      html = entries.map((text) => savedItemHtml(text, 'Favorit · ins Formular übernehmen')).join('');
    } else if (state.quick === 'recent') {
      const recentNames = readStorageList(`bb:recent:${editionId}`).filter((name) => cmdMap.has(name));
      const shownNames = recentNames.filter((name) => !q || searchHaystack(editionId, cmdMap.get(name)).includes(q));
      const history = readStorageList(`bb:history:${editionId}`).filter((text) => !q || norm(text).includes(q));
      count = shownNames.length + history.length;
      summary = `${fmt(count)} zuletzt verwendet`;
      emptyText = q
        ? 'Kein Eintrag passt zur Suche.'
        : 'Noch nichts zuletzt verwendet. Geöffnete und kopierte Befehle erscheinen hier.';
      html =
        shownNames.map((name) => commandItemHtml(cmdMap.get(name))).join('') +
        history.map((text) => savedItemHtml(text, 'Zuletzt kopiert · ins Formular übernehmen')).join('');
    } else if (state.quick === 'popular') {
      const names = popularCommandNames().filter((name) => !q || searchHaystack(editionId, cmdMap.get(name)).includes(q));
      count = names.length;
      summary = `${fmt(count)} beliebte Befehle`;
      emptyText = q ? 'Kein Befehl passt zur Suche.' : 'Keine beliebten Befehle gefunden.';
      html = names.map((name) => commandItemHtml(cmdMap.get(name))).join('');
    }
    if (html) {
      els.commandList.innerHTML = html;
    } else {
      els.commandList.innerHTML = `<div class="command-empty"><p>${esc(emptyText)}</p>${q ? '<button type="button" class="btn btn--small btn--ghost" data-action="clear-filters">Suche zurücksetzen</button>' : ''}</div>`;
    }
    els.commandCount.textContent = `${summary} · ${EDITION_LABEL[editionId]} ${ed.version}`;
  }

  function renderCommandList() {
    if (state.quick !== 'all') {
      renderQuickList();
      return;
    }
    const allCount = commandsFor(state.edition).length;
    const list = filteredCommands();

    if (list.length === 0) {
      els.commandList.innerHTML = `<div class="command-empty"><p>Kein Befehl passt zu Suche und Kategorie.</p><button type="button" class="btn btn--small btn--ghost" data-action="clear-filters">Filter zurücksetzen</button></div>`;
    } else {
      els.commandList.innerHTML = list.map((cmd) => commandItemHtml(cmd)).join('');
    }

    const filtered = state.search.trim() !== '' || state.category !== 'all';
    const ed = editionData(state.edition);
    els.commandCount.textContent = filtered
      ? `${fmt(list.length)} von ${fmt(allCount)} Befehlen · ${EDITION_LABEL[state.edition]} ${ed.version}`
      : `${fmt(allCount)} Befehle · ${EDITION_LABEL[state.edition]} ${ed.version}`;
  }

  function syncCommandListSelection() {
    els.commandList.querySelectorAll('.cmd-item[data-command]').forEach((btn) => {
      btn.setAttribute('aria-current', String(btn.dataset.command === state.selected[state.edition]));
    });
  }

  function commandMetaTags(editionId, name) {
    const entry = catalogEntry(editionId, name);
    const ed = editionData(editionId);
    const cmd = editionId === 'java' ? javaCommands.get(name) : bedrockCommands.get(name);
    const categoryMeta = entry ? catalogCategories[entry.c] : null;
    const tags = [];

    if (categoryMeta) tags.push(`<span class="meta-tag meta-tag--accent">${esc(categoryMeta.label)}</span>`);
    if (editionId === 'java') {
      tags.push(`<span class="meta-tag">${esc(EDITION_LABEL.java)} ${esc(ed.version)}</span>`);
      if (cmd && cmd.redirect) tags.push(`<span class="meta-tag">Kurzform für /${esc(cmd.redirect)}</span>`);
      if (cmd && cmd.level) {
        tags.push(`<span class="meta-tag" title="Mindestberechtigung laut Quelle">Berechtigung: ${esc(cmd.level)}</span>`);
      } else {
        tags.push('<span class="meta-tag">Ohne Mindestberechtigung</span>');
      }
    } else {
      tags.push(`<span class="meta-tag">${esc(EDITION_LABEL.bedrock)} ${esc(ed.version)}</span>`);
      if (cmd && Array.isArray(cmd.aliases) && cmd.aliases.length) {
        tags.push(`<span class="meta-tag">Aliasse: ${cmd.aliases.map((alias) => '/' + esc(alias)).join(', ')}</span>`);
      }
      if (cmd && typeof cmd.permissionLevel === 'number') {
        tags.push(`<span class="meta-tag" title="Berechtigungsstufe laut Quelle">Berechtigungsstufe: ${esc(String(cmd.permissionLevel))}</span>`);
      }
      if (cmd && typeof cmd.requiresCheats === 'boolean') {
        tags.push(`<span class="meta-tag">${cmd.requiresCheats ? 'Cheats erforderlich' : 'Ohne Cheats'}</span>`);
      }
    }
    return tags;
  }

  function renderCommandHead() {
    const editionId = state.edition;
    const name = state.selected[editionId];
    const entry = catalogEntry(editionId, name);
    els.commandHead.innerHTML = `
      <div class="command-head__title"><h1 class="command-head__name">/${esc(name)}</h1></div>
      <p class="command-head__desc">${esc(entry ? entry.d : '')}</p>`;
  }

  function renderGaps() {
    const open = gaps.filter((gap) => gap.status === 'offen').length;
    if (els.gapsCount) els.gapsCount.textContent = String(open);
    if (els.gapsMeta) els.gapsMeta.textContent = `${gaps.length} Einträge · ${open} offen · ${gaps.length - open} erledigt`;
    if (!els.gapsGrid) return;
    els.gapsGrid.innerHTML = gaps
      .map((gap) => {
        const isOpen = gap.status === 'offen';
        return `<article class="gap-card" id="gap-${esc(gap.id)}">
          <h3 class="gap-card__title">${esc(gap.title)}</h3>
          <div class="gap-card__meta">
            <span class="meta-tag">${esc(gap.area)}</span>
            <span class="meta-tag">Edition: ${esc(GAP_EDITION_LABEL[gap.edition] || gap.edition)}</span>
            <span class="meta-tag${isOpen ? ' meta-tag--open' : ''}">${isOpen ? 'offen' : 'erledigt'}</span>
          </div>
          <p class="gap-card__detail">${esc(gap.detail)}</p>
        </article>`;
      })
      .join('');
  }

  function readyCardHtml(entry) {
    const versions = entry.versions || [];
    const idx = readyVersionIndex.has(entry.id) ? readyVersionIndex.get(entry.id) : 0;
    const safeIdx = Math.min(Math.max(idx, 0), Math.max(versions.length - 1, 0));
    const options = versions
      .map((v, i) => `<option value="${i}"${i === safeIdx ? ' selected' : ''}>${esc(v.label)}</option>`)
      .join('');
    const expanded = readyExpanded.has(entry.id);
    const selectedVersion = versions[safeIdx];
    const code = expanded && selectedVersion ? `<pre class="ready-code" data-ready-code="${esc(entry.id)}">${esc(selectedVersion.command)}</pre>` : '';
    const stop = entry.stop ? `<p class="ready-stop"><strong>Stoppen:</strong> <code>${esc(entry.stop)}</code></p>` : '';
    const versionControl =
      versions.length > 1
        ? `<label class="ready-card__label">Version <select class="input input--small" data-ready-version="${esc(entry.id)}">${options}</select></label>`
        : selectedVersion
          ? `<span class="ready-card__ver">${esc(selectedVersion.label)}</span>`
          : '';
    return `<article class="ready-card" id="ready-${esc(entry.id)}">
      <h3 class="ready-card__title">${esc(entry.title)}</h3>
      <p class="ready-card__desc">${esc(entry.description)}</p>
      <div class="ready-card__controls">
        ${versionControl}
        <button type="button" class="btn btn--small" data-ready-copy="${esc(entry.id)}">Kopieren</button>
        <button type="button" class="btn btn--small btn--ghost" data-ready-toggle="${esc(entry.id)}">${expanded ? 'Verbergen' : 'Befehl anzeigen'}</button>
      </div>
      ${code}
      ${stop}
    </article>`;
  }

  function renderReadyList() {
    const list = readyCommands;
    const groups = { java: [], bedrock: [] };
    for (const entry of list) {
      const editionId = entry.edition === 'bedrock' ? 'bedrock' : 'java';
      groups[editionId].push(entry);
    }
    if (els.readyCount) els.readyCount.textContent = String(list.length);
    if (els.readyMeta) els.readyMeta.textContent = `${list.length} Befehle · Java ${groups.java.length} · Bedrock ${groups.bedrock.length}`;
    if (!els.readyList) return;
    if (list.length === 0) {
      els.readyList.innerHTML = '<p class="ready-empty">Keine fertigen Befehle eingebettet.</p>';
      return;
    }
    const order = state.edition === 'bedrock' ? ['bedrock', 'java'] : ['java', 'bedrock'];
    const labels = { java: 'Java Edition', bedrock: 'Bedrock Edition' };
    const hints = {
      java: 'Lange Ein-Befehl-Bauwerke. Kopieren und im Spiel als Befehl einfügen.',
      bedrock: 'Einzelne Befehle für typische Aufgaben. Kopieren und im Spiel einfügen.',
    };
    els.readyList.innerHTML = order
      .filter((editionId) => groups[editionId].length > 0)
      .map(
        (editionId) => `<section class="ready-group" aria-label="${labels[editionId]}">
          <h3 class="ready-group__title">${labels[editionId]} <span class="ready-group__count">${groups[editionId].length} ${groups[editionId].length === 1 ? 'Befehl' : 'Befehle'}</span></h3>
          <p class="ready-group__hint">${hints[editionId]}</p>
          <div class="ready-list">${groups[editionId].map(readyCardHtml).join('')}</div>
        </section>`,
      )
      .join('');
  }

  function renderInfoVersions() {
    const el = byId('info-versions');
    if (!el) return;
    const total = (java.commands ? java.commands.length : 0) + (bedrock.commands ? bedrock.commands.length : 0);
    el.textContent = `Java Edition ${java.version} (Quelle: misode/mcmeta) · Bedrock Edition ${bedrock.version} (Quelle: Mojang/bedrock-samples) · Build vom ${formatDate(data.generatedAt)} · ${fmt(total)} Befehle (${fmt(java.commands.length)} Java, ${fmt(bedrock.commands.length)} Bedrock).`;
  }

  function renderFooter() {
    const sourceCount = (java.sources ? java.sources.length : 0) + (bedrock.sources ? bedrock.sources.length : 0);
    const open = gaps.filter((gap) => gap.status === 'offen').length;
    els.footer.innerHTML = `
      <p><strong>Commandly</strong> · Daten: Java ${esc(java.version)} (misode/mcmeta) und Bedrock ${esc(bedrock.version)} (Mojang/bedrock-samples) · Build vom ${esc(formatDate(data.generatedAt))} · ${fmt(sourceCount)} Quellen</p>
      <p>Offline-Datei ohne Netzwerkzugriffe · ${fmt(java.stats.commands)} Java-Befehle · ${fmt(bedrock.stats.commands)} Bedrock-Befehle · ${fmt(open)} offene Punkte in der Liste</p>`;
  }

  /* ------------------------------------------------------------------ */
  /* Java: Baum, Schritte, Auto-Fortsetzung                              */
  /* ------------------------------------------------------------------ */

  function javaResolveRedirects(executable, redirect, candidates) {
    let cur = { executable, redirect, candidates };
    let guard = 0;
    while (cur.redirect && cur.redirect !== '@root') {
      if (guard > 12) {
        cur = { executable: cur.executable, redirect: null, candidates: [] };
        break;
      }
      guard += 1;
      const target = javaCommands.get(cur.redirect);
      if (!target) {
        cur = { executable: cur.executable, redirect: null, candidates: [] };
        break;
      }
      cur = {
        executable: cur.executable || !!target.executable,
        redirect: target.redirect || null,
        candidates: (target.start || []).slice(),
      };
    }
    return cur;
  }

  function javaRootState(name) {
    const cmd = javaCommands.get(name);
    if (!cmd) return { executable: false, redirect: null, candidates: [] };
    return javaResolveRedirects(!!cmd.executable, cmd.redirect || null, (cmd.start || []).slice());
  }

  function javaAdvance(stateValue, node) {
    return javaResolveRedirects(!!node.executable, node.redirect || null, (node.children || []).slice());
  }

  function javaFramesFromSteps(steps) {
    const frames = [];
    let current = null;
    for (let index = 0; index < steps.length; index += 1) {
      const step = steps[index];
      if (step.root) {
        current = { rootName: step.name, rootIndex: index, entries: [] };
        frames.push(current);
      } else if (current) {
        current.entries.push({ step, index });
      }
    }
    return frames;
  }

  function javaFrameState(frame) {
    let st = javaRootState(frame.rootName);
    for (const entry of frame.entries) st = javaAdvance(st, entry.step.node);
    return st;
  }

  function javaAnalyze() {
    const steps = state.java.steps;
    const frames = javaFramesFromSteps(steps).map((frame) => ({ ...frame, state: javaFrameState(frame) }));
    return { frames, active: frames.length ? frames[frames.length - 1] : null };
  }

  function javaAutoDescendForActiveFrame(steps) {
    let rootIndex = -1;
    for (let index = steps.length - 1; index >= 0; index -= 1) {
      if (steps[index].root) {
        rootIndex = index;
        break;
      }
    }
    if (rootIndex < 0) return;
    let st = javaRootState(steps[rootIndex].name);
    for (let index = rootIndex + 1; index < steps.length; index += 1) {
      st = javaAdvance(st, steps[index].node);
    }
    let guard = 0;
    while (!st.executable && st.redirect !== '@root' && st.candidates.length === 1 && guard < 64) {
      guard += 1;
      const next = st.candidates[0];
      steps.push({ root: false, node: next, value: '', auto: true, optional: false });
      st = javaAdvance(st, next);
    }
  }

  function findJavaUndoIndex(steps) {
    for (let index = steps.length - 1; index >= 0; index -= 1) {
      const step = steps[index];
      if (step.root ? index > 0 : !step.auto) return index;
    }
    return -1;
  }

  function javaUndo() {
    const index = findJavaUndoIndex(state.java.steps);
    if (index < 0) return;
    state.java.steps = state.java.steps.slice(0, index);
    javaAutoDescendForActiveFrame(state.java.steps);
    renderEditor();
    renderPreview();
  }

  function javaTruncate(index) {
    if (index <= 0 || index >= state.java.steps.length) return;
    state.java.steps = state.java.steps.slice(0, index);
    javaAutoDescendForActiveFrame(state.java.steps);
    renderEditor();
    renderPreview();
  }

  function chooseJavaCandidate(index) {
    const node = currentChoices[index];
    if (!node) return;
    const analysis = javaAnalyze();
    const st = analysis.active ? analysis.active.state : null;
    if (!st || !st.candidates.includes(node)) return;
    const optional = !!st.executable;
    const startIndex = state.java.steps.length;
    state.java.steps.push({ root: false, node, value: '', auto: false, optional });
    javaAutoDescendForActiveFrame(state.java.steps);
    renderEditor();
    renderPreview();
    focusFirstNewJavaArg(startIndex);
  }

  function chooseJavaRoot(name) {
    if (!javaCommands.has(name)) return;
    const startIndex = state.java.steps.length + 1;
    state.java.steps.push({ root: true, name });
    rootPickerQuery = '';
    javaAutoDescendForActiveFrame(state.java.steps);
    renderEditor();
    renderPreview();
    focusFirstNewJavaArg(startIndex);
  }

  function focusFirstNewJavaArg(fromIndex) {
    for (let index = fromIndex; index < state.java.steps.length; index += 1) {
      const step = state.java.steps[index];
      if (!step.root && step.node.kind === 'argument') {
        focusJavaField(index);
        return;
      }
    }
  }

  function focusJavaField(index) {
    const input = els.editorCard.querySelector(`#field-j-${index}`);
    if (input && typeof input.focus === 'function') input.focus();
  }

  /* ------------------------------------------------------------------ */
  /* Java: Wertelisten, Hinweise, Prüfung                                */
  /* ------------------------------------------------------------------ */

  function javaRegistryFor(node) {
    const props = node.props || {};
    if (props.registry && ['resource', 'resource_or_tag', 'resource_selector'].includes(node.type)) {
      if (javaRegistries[props.registry]) return { registry: props.registry, tags: node.type === 'resource_or_tag' };
    }
    const suggestion = node.suggestion;
    if (node.type === 'resource_location' && suggestion && typeof suggestion === 'object') {
      const suggested = JAVA_SUGGESTION_REGISTRIES[suggestion.type];
      if (suggested && javaRegistries[suggested]) return { registry: suggested, tags: false };
    }
    const mapped = JAVA_REGISTRY_TYPES[node.type];
    if (mapped && javaRegistries[mapped]) {
      const tags = node.type === 'item_predicate' || node.type === 'block_predicate' || node.type === 'resource_or_tag';
      return { registry: mapped, tags };
    }
    return null;
  }

  function javaSelectorValues(node, withWildcard) {
    const playersOnly = !!(node.props && node.props.players_only);
    const options = JAVA_SELECTOR_BASE.map((entry) => ({ ...entry }));
    if (playersOnly) {
      options.push({ value: '@e[type=player]', hint: 'nur Spieler' });
    } else {
      options.push({ value: '@e', hint: 'alle Entitäten' });
      options.push({ value: '@n', hint: 'nächste Entität' });
      const entityTypes = Array.isArray(javaRegistries.entity_type) ? javaRegistries.entity_type : [];
      for (const type of entityTypes) options.push({ value: `@e[type=${type}]`, hint: `nur ${type}` });
    }
    if (withWildcard) options.push({ value: '*', hint: 'alle Einträge' });
    return options;
  }

  function javaExtraValueOptions(node) {
    if (node.type === 'entity') {
      return { registry: 'Selektoren', tags: false, options: javaSelectorValues(node, false) };
    }
    if (node.type === 'score_holder') {
      return { registry: 'Selektoren', tags: false, options: javaSelectorValues(node, true) };
    }
    return null;
  }

  function javaValueOptions(node) {
    const reg = javaRegistryFor(node);
    if (reg) {
      const base = javaRegistries[reg.registry] || [];
      const options = base.map((value) => ({ value }));
      const tagList = reg.tags ? javaRegistries['tag/' + reg.registry] || [] : [];
      for (const tag of tagList) options.push({ value: '#' + tag, hint: 'Tag' });
      if (options.length === 0) return null;
      return { registry: reg.registry, tags: tagList.length > 0, options };
    }
    const extra = javaExtraValueOptions(node);
    if (extra && extra.options.length) return extra;
    const list = JAVA_PARSER_VALUES[node.type];
    if (Array.isArray(list) && list.length) {
      return { registry: node.type, tags: false, options: list.map((value) => ({ value })) };
    }
    return null;
  }

  function literalSuggestions(node) {
    const suggestion = node.suggestion;
    if (suggestion && typeof suggestion === 'object' && suggestion.type === 'literal' && Array.isArray(suggestion.values)) {
      return suggestion.values.map(String);
    }
    return [];
  }

  function javaFieldMeta(node) {
    const props = node.props || {};
    const bits = [];
    const num = NUMERIC[node.type];
    if (num) {
      const kind = num.integer ? 'Ganze Zahl' : 'Zahl';
      if (props.min !== undefined && props.max !== undefined) bits.push(`${kind} von ${props.min} bis ${props.max}`);
      else if (props.min !== undefined) bits.push(`${kind}, mindestens ${props.min}`);
      else if (props.max !== undefined) bits.push(`${kind}, höchstens ${props.max}`);
      else bits.push(kind);
    }
    if (props.players_only === true) bits.push('nur Spieler');
    if (props.single_result === true) bits.push('nur ein Ziel');
    if (props.multiple === true) bits.push('mehrere Ziele erlaubt');
    return bits;
  }

  function toBigIntBound(value, fallback) {
    if (typeof value === 'number' && Number.isInteger(value)) return BigInt(value);
    if (typeof value === 'string' && INT_PATTERN.test(value.trim())) return BigInt(value.trim());
    return fallback;
  }

  function rangeMessage(label, minText, maxText, hasMinProp, hasMaxProp) {
    if (hasMinProp && hasMaxProp) return `${label} muss zwischen ${minText} und ${maxText} liegen.`;
    if (hasMinProp) return `${label} muss mindestens ${minText} sein.`;
    if (hasMaxProp) return `${label} darf höchstens ${maxText} sein.`;
    return `${label} liegt außerhalb des gültigen Bereichs (${minText} bis ${maxText}).`;
  }

  function validateJavaArgument(node, rawValue) {
    const value = String(rawValue ?? '').trim();
    const label = `„${paramLabel(node.token)}“`;
    if (!value) return { status: 'missing', message: `${label} fehlt.` };
    const spec = NUMERIC[node.type];
    if (!spec) return { status: 'ok' };
    const props = node.props || {};
    const hasMinProp = props.min !== undefined && props.min !== null;
    const hasMaxProp = props.max !== undefined && props.max !== null;
    if (spec.integer) {
      if (!INT_PATTERN.test(value)) return { status: 'invalid', message: `${label} muss eine ganze Zahl sein.` };
      const min = hasMinProp ? toBigIntBound(props.min, spec.min) : spec.min;
      const max = hasMaxProp ? toBigIntBound(props.max, spec.max) : spec.max;
      const number = BigInt(value);
      if (number < min || number > max) {
        return { status: 'invalid', message: rangeMessage(label, min.toString(), max.toString(), hasMinProp, hasMaxProp) };
      }
      return { status: 'ok' };
    }
    if (!FLOAT_PATTERN.test(value)) return { status: 'invalid', message: `${label} muss eine Zahl sein.` };
    const number = Number(value);
    if (!Number.isFinite(number)) return { status: 'invalid', message: `${label} muss eine Zahl sein.` };
    const min = hasMinProp ? Number(props.min) : spec.min;
    const max = hasMaxProp ? Number(props.max) : spec.max;
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { status: 'ok' };
    if (number < min || number > max) {
      return { status: 'invalid', message: rangeMessage(label, String(min), String(max), hasMinProp, hasMaxProp) };
    }
    return { status: 'ok' };
  }

  /* ------------------------------------------------------------------ */
  /* Bedrock: Überladungen, Parameter, Prüfung                           */
  /* ------------------------------------------------------------------ */

  function bedrockParams(overload) {
    if (!overload || overload.kind !== 'argument') return [];
    const params = [];
    let node = overload;
    let guard = 0;
    while (node && node.kind === 'argument' && guard < 64) {
      guard += 1;
      params.push(node);
      node = node.children && node.children[0] ? node.children[0] : null;
    }
    return params;
  }

  function bedrockExtraValueOptions(param) {
    if (param.type === 'SELECTION') {
      return { label: 'Selektoren', options: BEDROCK_SELECTOR_OPTIONS.map((entry) => ({ ...entry })) };
    }
    if (param.type === 'WILDCARDSELECTION') {
      return {
        label: 'Selektoren',
        options: [{ value: '*', hint: 'alle Einträge' }].concat(BEDROCK_SELECTOR_OPTIONS.map((entry) => ({ ...entry }))),
      };
    }
    return null;
  }

  function bedrockPattern(overload) {
    const params = bedrockParams(overload);
    if (params.length === 0) return 'keine Werte';
    return params
      .map((param) => {
        const values = param.enum ? bedrockEnums[param.enum] : null;
        const label = paramLabel(param.token);
        let part = label;
        if (Array.isArray(values) && values.length > 0) {
          if (values.length === 1) part = `${label}: ${values[0]}`;
          else {
            const shown = values.slice(0, 3);
            part = `${label}: ${shown.join(', ')}${values.length > shown.length ? ', …' : ''}`;
          }
        } else if (param.type === 'INT') {
          part = `${label} (Zahl)`;
        }
        return param.optional ? `[${part}]` : part;
      })
      .join(' · ');
  }

  function bedrockGetOverloadState(cmdName, overloadId) {
    const perCommand = state.bedrock.data[cmdName] || (state.bedrock.data[cmdName] = {});
    const key = String(overloadId);
    const perOverload = perCommand[key] || (perCommand[key] = { v: {}, s: {} });
    if (!perOverload.v) perOverload.v = {};
    if (!perOverload.s) perOverload.s = {};
    return perOverload;
  }

  function currentBedrockContext() {
    const cmd = bedrockCommands.get(state.bedrock.command);
    if (!cmd) return null;
    const overloads = cmd.start || [];
    if (overloads.length === 0) return null;
    const index = Math.min(Math.max(state.bedrock.overloadIndex, 0), overloads.length - 1);
    const overload = overloads[index];
    return {
      cmd,
      overload,
      params: bedrockParams(overload),
      ovState: bedrockGetOverloadState(cmd.name, overload.overload),
    };
  }

  function validateBedrockParam(param, index, ovState) {
    const label = `„${paramLabel(param.token)}“`;
    const value = String(ovState.v[index] ?? '').trim();
    if (param.enum) {
      const values = bedrockEnums[param.enum];
      if (Array.isArray(values) && values.length === 1) {
        if (param.optional && !ovState.s[index]) return { status: 'omitted', included: false };
        return { status: 'ok', included: true, value: values[0], fixed: true };
      }
      if (Array.isArray(values) && values.length > 1) {
        if (!value) {
          if (param.optional) return { status: 'omitted', included: false };
          return { status: 'missing', included: true, message: `${label} fehlt.`, tokenText: `<${paramLabel(param.token)}>` };
        }
        if (!values.includes(value)) {
          return {
            status: 'invalid',
            included: true,
            message: `${label}: Bitte einen Wert aus der Liste wählen.`,
            tokenText: value,
          };
        }
        return { status: 'ok', included: true, value };
      }
    }
    if (!value) {
      if (param.optional) return { status: 'omitted', included: false };
      return { status: 'missing', included: true, message: `${label} fehlt.`, tokenText: `<${paramLabel(param.token)}>` };
    }
    if (param.type === 'INT' && !INT_PATTERN.test(value)) {
      return { status: 'invalid', included: true, message: `${label} muss eine ganze Zahl sein.`, tokenText: value };
    }
    return { status: 'ok', included: true, value };
  }

  function bedrockEvaluate(cmdName, overload) {
    const params = bedrockParams(overload);
    const ovState = bedrockGetOverloadState(cmdName, overload.overload);
    return params.map((param, index) => ({ index, param, ...validateBedrockParam(param, index, ovState) }));
  }

  /* ------------------------------------------------------------------ */
  /* Editor zeichnen: Java                                               */
  /* ------------------------------------------------------------------ */

  function renderStepChip(step, index) {
    const cutButton = (label) =>
      `<button type="button" class="step-chip__x" data-step-cut="${index}" title="${label}" aria-label="${label}">×</button>`;

    if (step.root) {
      if (index === 0) return `<span class="step-chip step-chip--root step-chip--fixed">/${esc(step.name)}</span>`;
      return `<span class="step-chip step-chip--root">/${esc(step.name)}${cutButton('Diesen Befehl und alles danach entfernen')}</span>`;
    }
    const node = step.node;
    if (node.kind === 'literal') {
      const cls = `step-chip${step.auto ? ' step-chip--auto' : ''}`;
      const title = step.auto ? 'Pflichtschritt (automatisch ergänzt)' : 'Schlüsselwort';
      return `<span class="${cls}" title="${title}">${esc(node.token)}${step.auto ? '' : cutButton('Ab hier abschneiden')}</span>`;
    }
    const value = String(step.value ?? '').trim();
    const cls = `step-chip${step.auto ? ' step-chip--auto' : ''}`;
    const action = step.auto
      ? `<button type="button" class="step-chip__jump" data-action="chip-focus" data-step-index="${index}" title="Zum Feld springen" aria-label="Zum Feld ${esc(node.token)} springen">→</button>`
      : cutButton('Ab hier abschneiden');
    return `<span class="${cls}">${esc(node.token)}<span class="step-chip__eq">=</span><span class="step-chip__val${value ? '' : ' step-chip__val--empty'}" data-chip-val="j-${index}">${value ? esc(value) : 'leer'}</span>${action}</span>`;
  }

  function renderComboControl({ key, id, value, placeholder, required }) {
    return `<div class="combo">
      <input class="input combo__input" id="${id}" type="text" role="combobox" aria-expanded="false" aria-controls="combo-list-${key}" aria-autocomplete="list" autocomplete="off" spellcheck="false" data-combo-input="${key}" value="${esc(value)}" placeholder="${esc(placeholder)}"${required ? ' aria-required="true"' : ''}>
      <button type="button" class="combo__toggle" tabindex="-1" aria-hidden="true" data-combo-toggle="${key}" title="Werteliste öffnen">▾</button>
      <div class="combo__list" id="combo-list-${key}" role="listbox" data-combo-list="${key}" data-open="false" aria-label="Werteliste"></div>
    </div>`;
  }

  function renderJavaField(step, index) {
    const node = step.node;
    const key = `j-${index}`;
    const id = `field-${key}`;
    const value = step.value ?? '';
    const required = !step.optional;
    const optionalBadge = step.optional ? '<span class="field__badge field__badge--opt">optional</span>' : '';
    let control = '';
    let metaHtml = '';
    const help = paramHelp(node.token);
    const helpHtml = help ? `<p class="field__help">${esc(help)}</p>` : '';
    const combo = javaValueOptions(node);

    if (combo) {
      comboDefs.set(key, {
        options: combo.options,
        mode: 'allow-custom',
        onChange: (nextValue) => {
          step.value = nextValue;
          updateJavaChip(index);
          renderPreview();
        },
      });
      control = renderComboControl({
        key,
        id,
        value,
        placeholder: 'Wert eingeben oder wählen',
        required,
      });
      const bits = [`Auswahl aus ${fmt(combo.options.length)} Werten`, 'eigener Wert erlaubt'];
      if (combo.tags) bits.push('Tags mit # möglich');
      metaHtml = `<p class="field__meta" id="meta-${key}">${esc(bits.join(' · '))}</p>`;
    } else {
      const suggestions = literalSuggestions(node);
      const listId = suggestions.length ? `dl-${key}` : '';
      const placeholder = suggestions.length ? 'Wert eingeben oder Vorschlag wählen' : 'Wert eingeben';
      const listAttr = listId ? ` list="${listId}"` : '';
      const datalist = listId
        ? `<datalist id="${listId}">${suggestions.map((entry) => `<option value="${esc(entry)}"></option>`).join('')}</datalist>`
        : '';
      control = `<input class="input" id="${id}" type="text" data-java-input="${index}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false"${required ? ' aria-required="true"' : ''}${listAttr}>${datalist}`;
      const bits = javaFieldMeta(node);
      if (bits.length) metaHtml = `<p class="field__meta" id="meta-${key}">${esc(bits.join(' · '))}</p>`;
    }

    return `<div class="field" data-field="${key}">
      <div class="field__label">
        <label class="field__token" for="${id}">${esc(paramLabel(node.token))}</label>
        ${optionalBadge}
      </div>
      <div class="field__control">${control}</div>
      ${helpHtml}
      ${metaHtml}
      <p class="field__error" data-error-for="${key}" hidden></p>
    </div>`;
  }

  function updateJavaChip(index) {
    const step = state.java.steps[index];
    if (!step) return;
    const chip = els.editorCard.querySelector(`[data-chip-val="j-${index}"]`);
    if (!chip) return;
    const value = String(step.value ?? '').trim();
    chip.textContent = value || 'leer';
    chip.classList.toggle('step-chip__val--empty', !value);
  }

  function renderChoices(title, candidates) {
    currentChoices = candidates.slice();
    const items = candidates
      .map((node, index) => {
        const isLiteral = node.kind === 'literal';
        const label = isLiteral ? node.token : paramLabel(node.token);
        const haystack = norm([node.token, label, node.type || '', node.props && node.props.registry ? node.props.registry : ''].join(' '));
        if (isLiteral) {
          return `<button type="button" class="choice choice--literal" data-choice-index="${index}" data-search="${esc(haystack)}" title="Schlüsselwort">${esc(node.token)}</button>`;
        }
        return `<button type="button" class="choice choice--arg" data-choice-index="${index}" data-search="${esc(haystack)}" title="Wert für: ${esc(label)}">${esc(label)}</button>`;
      })
      .join('');
    const filter =
      candidates.length > 12
        ? '<input class="input input--small choices__filter" type="search" data-choice-filter placeholder="Auswahl filtern…" aria-label="Auswahl filtern" autocomplete="off" spellcheck="false">'
        : '';
    return `<div class="editor-block choices">
      <div class="choices__head">
        <h2 class="editor-block__title">${esc(title)}</h2>
        <span class="choices__count">${candidates.length} ${candidates.length === 1 ? 'Möglichkeit' : 'Möglichkeiten'}</span>
        ${filter}
      </div>
      <div class="choice-list" data-choice-list>${items}<p class="choice-empty" data-choice-empty hidden>Keine Treffer.</p></div>
    </div>`;
  }

  function renderRootPicker() {
    const options = java.commands
      .slice()
      .sort(byName)
      .map((cmd) => {
        const entry = catalogEntry('java', cmd.name);
        return `<button type="button" class="root-option" data-root-choice="${esc(cmd.name)}" data-search="${esc(searchHaystack('java', cmd))}">
          <span class="root-option__name">/${esc(cmd.name)}</span>
          <span class="root-option__desc">${esc(entry ? entry.d : '')}</span>
        </button>`;
      })
      .join('');
    return `<div class="editor-block root-picker">
      <div class="choices__head">
        <h2 class="editor-block__title">Befehl wählen</h2>
        <span class="choices__count">${java.commands.length} Befehle</span>
        <input class="input input--small choices__filter" type="search" data-root-filter placeholder="Befehl filtern…" aria-label="Befehl filtern" autocomplete="off" spellcheck="false" value="${esc(rootPickerQuery)}">
      </div>
      <div class="root-list" id="root-list">${options}<p class="choice-empty" data-root-empty hidden>Keine Treffer.</p></div>
    </div>`;
  }

  /* ------------------------------------------------------------------ */
  /* Spezial-Editoren                                                    */
  /* ------------------------------------------------------------------ */

  function insertIntoActiveField(value) {
    let target = lastFieldEl;
    if (!target || !document.contains(target)) target = document.activeElement;
    if (!target || !document.contains(target) || !('value' in target)) {
      target = els.editorCard ? els.editorCard.querySelector('input,textarea,select') : null;
    }
    if (!target || !('value' in target)) return false;
    target.value = value;
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function specialEditorShell(title, body) {
    return `<details class="editor-block special-editor">
      <summary class="special-editor__summary">${esc(title)}</summary>
      <div class="special-editor__body">${body}</div>
    </details>`;
  }

  function renderSelectorEditor(edition) {
    const baseOptions = edition === 'java'
      ? ['@s', '@p', '@a', '@r', '@e', '@n']
      : ['@s', '@p', '@a', '@r', '@e', '@n', '@initiator'];
    const base = baseOptions.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    const extraPlaceholder = edition === 'java'
      ? 'z. B. type=minecraft:zombie,distance=..5,tag=!boss'
      : 'z. B. type=minecraft:zombie,r=5,tag=!boss';
    return specialEditorShell('Selektor-Editor', `
      <div class="special-grid">
        <label class="special-label">Basis<select class="input" data-sel-base>${base}</select></label>
        <label class="special-label">Typ<input class="input" data-sel-type placeholder="z. B. minecraft:zombie"></label>
        <label class="special-label">Name<input class="input" data-sel-name placeholder="Spielername"></label>
        <label class="special-label">Tag<input class="input" data-sel-tag placeholder="z. B. boss"></label>
        ${edition === 'java' ? `
        <label class="special-label">Distanz<input class="input" data-sel-dist placeholder="z. B. ..5 oder 2..5"></label>
        <label class="special-label">Limit<input class="input" data-sel-limit placeholder="z. B. 3"></label>
        ` : `
        <label class="special-label">Radius<input class="input" data-sel-radius placeholder="z. B. 5"></label>
        <label class="special-label">Anzahl<input class="input" data-sel-count placeholder="z. B. 3"></label>
        `}
        <label class="special-label special-label--wide">Zusatzfilter (roh)<input class="input" data-sel-extra placeholder="${esc(extraPlaceholder)}"></label>
      </div>
      <div class="special-preview" data-sel-preview></div>
      <button type="button" class="btn btn--small" data-action="insert-selector">In aktives Feld einfügen</button>
    `);
  }

  function renderCoordinateEditor() {
    return specialEditorShell('Koordinaten-Editor', `
      <div class="special-grid">
        <label class="special-label">Modus<select class="input" data-coord-mode>
          <option value="abs">absolut</option>
          <option value="rel">relativ (~)</option>
          <option value="loc">lokal (^)</option>
        </select></label>
        <label class="special-label">Dimension<select class="input" data-coord-dim>
          <option value="3">3D (x y z)</option>
          <option value="2">2D (x z)</option>
        </select></label>
        <label class="special-label">X<input class="input" data-coord-x placeholder="0"></label>
        <label class="special-label" data-coord-y-wrap>Y<input class="input" data-coord-y placeholder="0"></label>
        <label class="special-label">Z<input class="input" data-coord-z placeholder="0"></label>
      </div>
      <div class="special-preview" data-coord-preview></div>
      <button type="button" class="btn btn--small" data-action="insert-coordinate">In aktives Feld einfügen</button>
    `);
  }

  function renderBlockStateEditor(edition) {
    const blockList = edition === 'java' ? Object.keys(javaBlocks).sort() : [];
    const datalist = blockList.length
      ? `<datalist id="block-list-helper">${blockList.map((b) => `<option value="${esc(b)}"></option>`).join('')}</datalist>`
      : '';
    const input = edition === 'java'
      ? `<input class="input" data-block-id list="block-list-helper" placeholder="z. B. minecraft:stone">${datalist}`
      : `<input class="input" data-block-id placeholder="z. B. minecraft:stone">`;
    return specialEditorShell('Blockzustand-Editor', `
      <div class="special-grid">
        <label class="special-label special-label--wide">Block${input}</label>
        <div class="special-block-props" data-block-props></div>
      </div>
      <div class="special-preview" data-block-preview></div>
      <button type="button" class="btn btn--small" data-action="insert-blockstate">In aktives Feld einfügen</button>
      <p class="field__meta">${edition === 'java' ? 'Eigenschaften werden aus den eingebetteten Blockdaten geladen.' : 'Bedrock: Zustände als [\"zustand\"=\"wert\"] (roh eingeben).'}</p>
      ${edition === 'bedrock' ? '<label class="special-label special-label--wide">Zustände (roh)<input class="input" data-block-states placeholder=\'["minecraft:cardinal_direction"="east"]\'></label>' : ''}
    `);
  }

  function renderTextComponentEditor() {
    const colors = ['black', 'dark_blue', 'dark_green', 'dark_aqua', 'dark_red', 'dark_purple', 'gold', 'gray', 'dark_gray', 'blue', 'green', 'aqua', 'red', 'light_purple', 'yellow', 'white'];
    const colorOpts = colors.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    return specialEditorShell('Textkomponenten-Editor', `
      <div class="special-grid">
        <label class="special-label special-label--wide">Text<input class="input" data-tc-text placeholder="Text"></label>
        <label class="special-label">Farbe<select class="input" data-tc-color><option value="">(Standard)</option>${colorOpts}</select></label>
        <label class="special-label"><input type="checkbox" data-tc-bold> Fett</label>
        <label class="special-label"><input type="checkbox" data-tc-italic> Kursiv</label>
        <label class="special-label"><input type="checkbox" data-tc-underlined> Unterstrichen</label>
        <label class="special-label"><input type="checkbox" data-tc-strikethrough> Durchgestrichen</label>
        <label class="special-label"><input type="checkbox" data-tc-obfuscated> Verschleiert</label>
      </div>
      <div class="special-preview" data-tc-preview></div>
      <button type="button" class="btn btn--small" data-action="insert-textcomponent">In aktives Feld einfügen</button>
    `);
  }

  function renderExecuteChainEditor() {
    const snippets = [
      'as @s', 'at @s', 'positioned ~ ~ ~', 'rotated 0 0', 'facing ~ ~ ~', 'align xyz', 'anchored eyes', 'in overworld', 'if entity @s', 'unless entity @s', 'if block ~ ~-1 ~ minecraft:stone',
    ];
    const opts = snippets.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    return specialEditorShell('Bedrock /execute-Ketten-Editor', `
      <div class="special-grid">
        <label class="special-label special-label--wide">Baustein<select class="input" data-exec-snippet>${opts}</select></label>
        <button type="button" class="btn btn--small" data-action="exec-add-snippet">Baustein übernehmen</button>
        <label class="special-label special-label--wide">Kette (roh)<input class="input" data-exec-chain placeholder="z. B. as @s positioned ~ ~ ~"></label>
      </div>
      <div class="special-preview" data-exec-preview></div>
      <button type="button" class="btn btn--small" data-action="insert-execchain">In aktives Feld einfügen</button>
      <p class="field__meta">Die eigentliche run-Klausel wird vom Formular gesetzt; dieser Editor füllt EXECUTECHAINEDOPTION_0.</p>
    `);
  }

  function renderSpecialEditors(edition) {
    const parts = [renderSelectorEditor(edition), renderCoordinateEditor(), renderBlockStateEditor(edition), renderTextComponentEditor()];
    if (edition === 'bedrock') parts.push(renderExecuteChainEditor());
    return `<div class="editor-block"><h2 class="editor-block__title">Spezial-Editoren</h2><p class="editor-note">Wählen Sie zuerst ein Feld. Dann bauen Sie hier einen Wert und fügen ihn in das Feld ein.</p>${parts.join('')}</div>`;
  }

  const JAVA_TEMPLATES = [
    { label: 'Item geben', command: '/give @s minecraft:diamond_sword 1' },
    { label: 'Gamemode', command: '/gamemode creative @s' },
    { label: 'Teleport', command: '/teleport @s 0 64 0' },
    { label: 'Zeit setzen', command: '/time set day' },
    { label: 'Wetter', command: '/weather clear' },
    { label: 'Execute-Say', command: '/execute as @a run say Hallo' },
    { label: 'Effekt', command: '/effect give @s minecraft:speed 30 1' },
    { label: 'Bossbar', command: '/bossbar add example "Boss"' },
    { label: 'Gamerule', command: '/gamerule keep_inventory true' },
    { label: 'Summon', command: '/summon minecraft:zombie ~ ~ ~' },
  ];
  const BEDROCK_TEMPLATES = [
    { label: 'Item geben', command: '/give @s diamond_sword 1' },
    { label: 'Gamemode', command: '/gamemode creative @s' },
    { label: 'Teleport', command: '/tp @s 0 64 0' },
    { label: 'Zeit setzen', command: '/time set day' },
    { label: 'Wetter', command: '/weather clear' },
    { label: 'Execute-Say', command: '/execute as @a run say Hallo' },
    { label: 'Effekt', command: '/effect @s speed 30 1' },
    { label: 'Summon', command: '/summon zombie ~ ~ ~' },
    { label: 'Gamerule', command: '/gamerule keepinventory true' },
    { label: 'Clone', command: '/clone 0 0 0 1 1 1 2 2 2' },
  ];

  // Die Speicher-Schlüssel beginnen bewusst weiterhin mit "bb:". So bleiben
  // gespeicherte Favoriten und der Verlauf aus früheren Versionen erhalten.
  function readStorageList(key) {
    try {
      const raw = window.localStorage ? window.localStorage.getItem(key) : null;
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function writeStorageList(key, value) {
    try {
      if (window.localStorage) window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      // localStorage kann blockiert sein; dann nur im Speicher.
    }
  }

  function readStorageMap(key) {
    try {
      const raw = window.localStorage ? window.localStorage.getItem(key) : null;
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      return {};
    }
  }

  function writeStorageMap(key, value) {
    try {
      if (window.localStorage) window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      // localStorage kann blockiert sein; dann nur im Speicher.
    }
  }

  function readUsageCounts() {
    return readStorageMap(`bb:usage:${state.edition}`);
  }

  function recordUsage(text) {
    const match = /^\/([a-z0-9-]+)/i.exec(String(text || '').trim());
    if (!match) return;
    const name = match[1].toLowerCase();
    const counts = readUsageCounts();
    counts[name] = (Number(counts[name]) || 0) + 1;
    writeStorageMap(`bb:usage:${state.edition}`, counts);
  }

  function recordRecentCommand(name) {
    if (!name) return;
    const key = `bb:recent:${state.edition}`;
    const list = readStorageList(key).filter((entry) => entry !== name);
    list.unshift(name);
    writeStorageList(key, list.slice(0, 8));
  }

  function popularCommandNames() {
    const names = new Set(commandsFor(state.edition).map((cmd) => cmd.name));
    const usage = readUsageCounts();
    const base = (POPULAR_COMMANDS[state.edition] || []).filter((name) => names.has(name));
    return base.slice().sort((a, b) => (Number(usage[b]) || 0) - (Number(usage[a]) || 0) || base.indexOf(a) - base.indexOf(b));
  }

  function addToHistory(text) {
    const value = String(text || '').trim();
    if (!value) return;
    const key = `bb:history:${state.edition}`;
    const list = readStorageList(key).filter((entry) => entry !== value);
    list.unshift(value);
    writeStorageList(key, list.slice(0, 20));
    recordUsage(value);
  }

  // Befehl in der Adresse und im Browserverlauf speichern.
  function parseCommandHash(hash) {
    const match = /^#\/(java|bedrock)\/([a-z0-9-]+)$/i.exec(String(hash || ''));
    if (!match) return null;
    return { edition: match[1].toLowerCase(), name: match[2].toLowerCase() };
  }

  function buildCommandHash(editionId, name) {
    return `#/${editionId}/${encodeURIComponent(name)}`;
  }

  function writeLocation(mode, editionId, name) {
    try {
      if (!window.history || typeof window.history.pushState !== 'function') return;
      const base = window.location.href.split('#')[0];
      const url = name ? `${base}${buildCommandHash(editionId, name)}` : base;
      const data = { cl: 1, edition: editionId || null, command: name || null };
      if (mode === 'push') window.history.pushState(data, '', url);
      else window.history.replaceState(data, '', url);
    } catch (error) {
      // Manche Browser erlauben kein Ändern der Adresse (z. B. file://). Die App läuft ohne weiter.
    }
  }

  function selectedNameForEdition(editionId) {
    return editionId === 'java' ? state.selected.java : state.selected.bedrock;
  }

  function syncLocation(mode) {
    const name = selectedNameForEdition(state.edition);
    if (!name) return;
    const cur = parseCommandHash(window.location.hash);
    const same = cur && cur.edition === state.edition && cur.name === name;
    writeLocation(same ? 'replace' : mode, state.edition, name);
  }

  function loadFavorites() {
    return readStorageList(`bb:favorites:${state.edition}`);
  }

  function saveFavorite(text) {
    const value = String(text || '').trim();
    if (!value) return false;
    const key = `bb:favorites:${state.edition}`;
    const list = readStorageList(key);
    if (list.includes(value)) return false;
    list.unshift(value);
    writeStorageList(key, list.slice(0, 50));
    return true;
  }

  function removeFavorite(text) {
    const key = `bb:favorites:${state.edition}`;
    writeStorageList(key, readStorageList(key).filter((entry) => entry !== text));
    renderEditor();
    renderPreview();
  }

  function applyCommandText(text, feedback, isError) {
    const value = String(text || '').trim();
    if (!value) return;
    const details = els.expertInput ? els.expertInput.closest('details') : null;
    if (details) details.open = true;
    els.expertInput.value = value;
    els.expertInput.dispatchEvent(new Event('input', { bubbles: true }));
    setCopyFeedback(feedback || 'Befehl in den Expertenmodus übernommen.', !!isError);
  }

  function setImportMessage(message) {
    if (!els.importMessage) return;
    els.importMessage.textContent = message || '';
    els.importMessage.className = message ? 'import-message import-message--error' : 'import-message';
  }

  function openImportMenu() {
    if (!els.importMenu) return;
    if (els.infoMenu) els.infoMenu.hidden = true;
    if (els.readyMenu) els.readyMenu.hidden = true;
    if (els.fillMenu && !els.fillMenu.hidden) closeFillDialog();
    setImportMessage('');
    if (els.importInput) els.importInput.value = '';
    els.importMenu.hidden = false;
    if (els.importInput) {
      els.importInput.focus();
      if (typeof els.importInput.setSelectionRange === 'function') {
        try {
          els.importInput.setSelectionRange(0, 0);
        } catch (error) {
          // Manche Browser erlauben keine Auswahl im Textfeld; nicht kritisch.
        }
      }
    }
  }

  function closeImportMenu() {
    if (els.importMenu) els.importMenu.hidden = true;
    setImportMessage('');
  }

  function applyImportDialog() {
    const text = els.importInput ? els.importInput.value : '';
    if (!String(text || '').trim()) {
      setImportMessage('Bitte einen Befehl einfügen.');
      return;
    }
    const result = importCommandToForm(text);
    if (!result.ok) {
      setImportMessage(result.message);
      return;
    }
    closeImportMenu();
    setCopyFeedback(
      result.switchedEdition
        ? `Befehl gehört zu ${EDITION_LABEL[result.edition]} – Edition gewechselt und ins Formular übernommen.`
        : 'Befehl ins Formular übernommen. Sie können die Werte jetzt ändern.'
    );
  }

  function importExpertDialog() {
    const text = els.importInput ? els.importInput.value.trim() : '';
    if (!text) {
      setImportMessage('Bitte einen Befehl einfügen.');
      return;
    }
    closeImportMenu();
    applyCommandText(text);
  }

  function renderComfortPanel() {
    const templates = state.edition === 'java' ? JAVA_TEMPLATES : BEDROCK_TEMPLATES;
    const favorites = loadFavorites();
    const history = readStorageList(`bb:history:${state.edition}`);
    const favHtml = favorites.length
      ? favorites.map((entry) => `<li class="comfort__item"><button type="button" class="comfort__use" data-comfort-use="${esc(entry)}">${esc(entry)}</button><button type="button" class="comfort__remove" data-comfort-remove="${esc(entry)}" title="Entfernen">×</button></li>`).join('')
      : '<li class="comfort__empty">Noch keine Favoriten.</li>';
    const histHtml = history.length
      ? history.map((entry) => `<li class="comfort__item"><button type="button" class="comfort__use" data-comfort-use="${esc(entry)}">${esc(entry)}</button></li>`).join('')
      : '<li class="comfort__empty">Noch kein Verlauf.</li>';
    const tmplHtml = templates.map((entry) => `<li class="comfort__item"><span class="comfort__label">${esc(entry.label)}</span><button type="button" class="comfort__use" data-comfort-use="${esc(entry.command)}">${esc(entry.command)}</button></li>`).join('');
    return `<div class="editor-block comfort">
      <h2 class="editor-block__title">Favoriten, Verlauf und Vorlagen</h2>
      <div class="comfort__actions">
        <button type="button" class="btn btn--small" data-action="save-favorite">Als Favorit speichern</button>
        <button type="button" class="btn btn--small btn--ghost" data-action="clear-history">Verlauf löschen</button>
      </div>
      <details class="comfort__group" open>
        <summary>Favoriten (${favorites.length})</summary>
        <ul class="comfort__list">${favHtml}</ul>
      </details>
      <details class="comfort__group">
        <summary>Verlauf (${history.length})</summary>
        <ul class="comfort__list">${histHtml}</ul>
      </details>
      <details class="comfort__group">
        <summary>Vorlagen (${templates.length})</summary>
        <ul class="comfort__list">${tmplHtml}</ul>
      </details>
    </div>`;
  }

  function renderJavaEditor() {
    const analysis = javaAnalyze();
    const st = analysis.active ? analysis.active.state : { executable: false, redirect: null, candidates: [] };
    const steps = state.java.steps;
    const undoIndex = findJavaUndoIndex(steps);

    // Eingabefelder stehen direkt unter dem Befehlsnamen.
    const fieldBlocks = [];
    steps.forEach((step, index) => {
      if (step.root || step.node.kind !== 'argument') return;
      fieldBlocks.push(renderJavaField(step, index));
    });
    const fieldsBlock = fieldBlocks.length ? `<div class="fields">${fieldBlocks.join('')}</div>` : '';

    let continuation = '';
    if (st.redirect === '@root') {
      continuation = renderRootPicker();
    } else if (!st.executable) {
      continuation =
        st.candidates.length > 0
          ? renderChoices('Nächster Schritt', st.candidates)
          : '<div class="editor-block"><p class="editor-note">Für diesen Pfad ist keine Fortsetzung in den Daten hinterlegt.</p></div>';
    } else if (st.candidates.length > 0) {
      continuation = renderChoices('Optional fortsetzen', st.candidates);
    } else {
      continuation = `<div class="editor-block"><p class="editor-note">${steps.length <= 1 ? 'Dieser Befehl hat keine Parameter.' : 'Keine weiteren Schritte möglich.'}</p></div>`;
    }

    const chips = steps.map((step, index) => renderStepChip(step, index)).join('');
    const stepsFold = `<details class="fold" data-fold="steps"${foldOpen.steps ? ' open' : ''}>
      <summary class="fold__summary"><span class="fold__title">Schritte</span><span class="fold__meta">${steps.length} ${steps.length === 1 ? 'Schritt' : 'Schritte'}</span></summary>
      <div class="fold__body">
        <div class="editor-block__head">
          <button type="button" class="btn btn--small btn--ghost" data-action="back" title="Letzte Auswahl zurücknehmen"${undoIndex < 0 ? ' disabled' : ''}>Schritt zurück</button>
        </div>
        <div class="steps" aria-label="Aktueller Befehlspfad">${chips}</div>
      </div>
    </details>`;

    return fieldsBlock + continuation + stepsFold + renderExampleBox() + renderExtraFold('java');
  }

  /* ------------------------------------------------------------------ */
  /* Editor zeichnen: Bedrock                                            */
  /* ------------------------------------------------------------------ */

  function renderBedrockField(cmd, overload, param, index, ovState) {
    const key = `b-${index}`;
    const id = `field-${key}`;
    const tokenLabel = esc(paramLabel(param.token));
    const optionalBadge = param.optional ? '<span class="field__badge field__badge--opt">optional</span>' : '';
    const values = param.enum ? bedrockEnums[param.enum] : null;
    const enumValues = Array.isArray(values) ? values : [];
    const help = paramHelp(param.token);
    const helpHtml = help ? `<p class="field__help">${esc(help)}</p>` : '';

    if (param.enum && enumValues.length === 1) {
      const fixedValue = enumValues[0];
      if (param.optional) {
        const checked = !!ovState.s[index];
        return `<div class="field" data-field="${key}">
          <div class="field__label">
            <label class="field__token" for="${id}">${tokenLabel}</label>
            ${optionalBadge}
          </div>
          <div class="field__control">
            <div class="fixed-token fixed-token--toggle">
              <label class="check"><input type="checkbox" id="${id}" data-bedrock-single="${index}"${checked ? ' checked' : ''}><span>verwenden</span></label>
              <code>${esc(fixedValue)}</code>
              <span class="fixed-token__note">fester Wert</span>
            </div>
          </div>
          ${helpHtml}
          <p class="field__error" data-error-for="${key}" hidden></p>
        </div>`;
      }
      return `<div class="field" data-field="${key}">
        <div class="field__label">
          <span class="field__token">${tokenLabel}</span>
        </div>
        <div class="field__control">
          <div class="fixed-token">
            <code>${esc(fixedValue)}</code>
            <span class="fixed-token__note">fester Wert</span>
          </div>
        </div>
        ${helpHtml}
        <p class="field__error" data-error-for="${key}" hidden></p>
      </div>`;
    }

    if (param.enum && enumValues.length > 1) {
      comboDefs.set(key, {
        options: enumValues.map((entry) => ({ value: entry })),
        mode: 'strict',
        onChange: (nextValue) => {
          ovState.v[index] = nextValue;
          renderPreview();
        },
      });
      const placeholder = param.optional ? 'optional – leer lassen oder wählen' : 'Wert wählen oder suchen';
      return `<div class="field" data-field="${key}">
        <div class="field__label">
          <label class="field__token" for="${id}">${tokenLabel}</label>
          ${optionalBadge}
        </div>
        <div class="field__control">
          ${renderComboControl({ key, id, value: ovState.v[index] ?? '', placeholder, required: !param.optional })}
        </div>
        ${helpHtml}<p class="field__meta">Auswahl aus ${fmt(enumValues.length)} Werten</p>
        <p class="field__error" data-error-for="${key}" hidden></p>
      </div>`;
    }

    const extra = !param.enum ? bedrockExtraValueOptions(param) : null;
    if (extra) {
      comboDefs.set(key, {
        options: extra.options,
        mode: 'allow-custom',
        onChange: (nextValue) => {
          ovState.v[index] = nextValue;
          renderPreview();
        },
      });
      const placeholder = param.optional ? 'optional – leer lassen oder wählen' : 'Wert eingeben oder wählen';
      return `<div class="field" data-field="${key}">
        <div class="field__label">
          <label class="field__token" for="${id}">${tokenLabel}</label>
          ${optionalBadge}
        </div>
        <div class="field__control">
          ${renderComboControl({ key, id, value: ovState.v[index] ?? '', placeholder, required: !param.optional })}
        </div>
        ${helpHtml}<p class="field__meta">Auswahl aus ${fmt(extra.options.length)} Einträgen · eigener Wert erlaubt</p>
        <p class="field__error" data-error-for="${key}" hidden></p>
      </div>`;
    }

    const placeholder = param.optional ? 'optional – leer lassen' : param.type === 'INT' ? 'Ganzzahl eingeben' : 'Wert eingeben';
    const meta = param.type === 'INT' ? 'Ganze Zahl' : '';
    return `<div class="field" data-field="${key}">
      <div class="field__label">
        <label class="field__token" for="${id}">${tokenLabel}</label>
        ${optionalBadge}
      </div>
      <div class="field__control">
        <input class="input" id="${id}" type="text" data-bedrock-input="${index}" value="${esc(ovState.v[index] ?? '')}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false"${param.optional ? '' : ' aria-required="true"'}>
      </div>
      ${helpHtml}
      ${meta ? `<p class="field__meta">${esc(meta)}</p>` : ''}
      <p class="field__error" data-error-for="${key}" hidden></p>
    </div>`;
  }

  function renderBedrockEditor() {
    const cmd = bedrockCommands.get(state.bedrock.command);
    if (!cmd) return '';
    const overloads = cmd.start || [];
    if (overloads.length === 0) return '<div class="editor-block"><p class="editor-note">Für diesen Befehl sind keine Überladungen hinterlegt.</p></div>';
    const index = Math.min(Math.max(state.bedrock.overloadIndex, 0), overloads.length - 1);
    const overload = overloads[index];
    const params = bedrockParams(overload);
    const ovState = bedrockGetOverloadState(cmd.name, overload.overload);

    let overloadBlock;
    if (overloads.length === 1) {
      overloadBlock = `<p class="overload-single">
        <span class="overload__num">Aufbau</span>
        <span class="overload__pattern">${esc(bedrockPattern(overload))}</span>
      </p>`;
    } else {
      const buttons = overloads
        .map((entry, entryIndex) => {
          const pattern = bedrockPattern(entry);
          return `<button type="button" class="overload" data-overload="${entryIndex}" aria-pressed="${entryIndex === index}" title="${esc(pattern)}">
            <span class="overload__num">Variante ${esc(entry.overload)}</span>
            <span class="overload__pattern">${esc(pattern)}</span>
          </button>`;
        })
        .join('');
      overloadBlock = `<div class="editor-block">
        <div class="choices__head">
          <h2 class="editor-block__title">Aufbau wählen</h2>
          <span class="choices__count">${overloads.length} Varianten</span>
        </div>
        <div class="overload-list" role="group" aria-label="Aufbau wählen">${buttons}</div>
      </div>`;
    }

    let paramsBlock;
    if (params.length === 0) {
      paramsBlock = '<div class="editor-block"><p class="editor-note">Diese Variante hat keine Werte.</p></div>';
    } else {
      const hasOptional = params.some((param) => param.optional);
      const fields = params.map((param, paramIndex) => renderBedrockField(cmd, overload, param, paramIndex, ovState)).join('');
      paramsBlock = `<div class="editor-block">
        ${hasOptional ? '<p class="editor-hint">Optionale Felder leer lassen, wenn der Parameter nicht im Befehl vorkommen soll.</p>' : ''}
        <div class="fields">${fields}</div>
      </div>`;
    }

    return overloadBlock + paramsBlock + renderExampleBox() + renderExtraFold('bedrock');
  }

  function renderEditor() {
    comboDefs = new Map();
    comboRuntime = { key: null, values: [], active: -1 };
    currentChoices = [];
    suppressComboFocus = false;
    els.editorCard.innerHTML = state.edition === 'java' ? renderJavaEditor() : renderBedrockEditor();
    els.editorCard.querySelectorAll('details.fold').forEach((detailsEl) => {
      detailsEl.addEventListener('toggle', () => {
        if (detailsEl.dataset.fold) foldOpen[detailsEl.dataset.fold] = detailsEl.open;
      });
    });
    for (const panel of els.editorCard.querySelectorAll('.special-editor')) {
      updateSelectorPreview(panel);
      updateCoordinatePreview(panel);
      updateBlockProps(panel);
      updateTextComponentPreview(panel);
      updateExecPreview(panel);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Beispiele: typischer Befehl je Befehl                               */
  /* ------------------------------------------------------------------ */

  function tokenizeCommandText(text) {
    const source = String(text || '').trim().replace(/^\//, '');
    const tokens = [];
    let current = '';
    let inQuote = false;
    let depth = 0;
    const push = () => {
      if (current) tokens.push(current);
      current = '';
    };
    for (let i = 0; i < source.length; i += 1) {
      const ch = source[i];
      if (inQuote) {
        current += ch;
        if (ch === '\\' && i + 1 < source.length) {
          current += source[i + 1];
          i += 1;
        } else if (ch === '"') {
          inQuote = false;
        }
        continue;
      }
      if (ch === '"') {
        inQuote = true;
        current += ch;
        continue;
      }
      if (ch === '{' || ch === '[') {
        depth += 1;
        current += ch;
        continue;
      }
      if (ch === '}' || ch === ']') {
        depth = Math.max(0, depth - 1);
        current += ch;
        continue;
      }
      if (/\s/.test(ch) && depth === 0) {
        push();
        continue;
      }
      current += ch;
    }
    push();
    return tokens;
  }

  function exampleForCurrent() {
    const editionId = state.edition;
    const name = editionId === 'java' ? state.selected.java : state.bedrock.command;
    const sets = window.CL_EXAMPLES || {};
    const set = sets[editionId] || {};
    const text = name && typeof set[name] === 'string' ? set[name] : '';
    return { name, text };
  }

  function renderExampleBox() {
    const { text } = exampleForCurrent();
    if (!text) return '';
    return `<details class="fold" data-fold="example"${foldOpen.example ? ' open' : ''}>
      <summary class="fold__summary"><span class="fold__title">Beispiel</span><span class="fold__meta">Typischer Befehl</span></summary>
      <div class="fold__body">
        <p class="example-box__code"><code>${esc(text)}</code></p>
        <p class="example-box__note">Ein typischer Befehl für diese Aufgabe. „Beispiel laden“ trägt die Werte ins Formular ein. Sie können sie danach ändern.</p>
        <div class="example-actions">
          <button type="button" class="btn btn--small btn--ghost" data-action="load-example" title="Beispielwerte ins Formular übernehmen">Beispiel laden</button>
        </div>
      </div>
    </details>`;
  }

  function renderExtraFold(editionId) {
    const name = editionId === 'java' ? state.selected.java : state.selected.bedrock;
    const tags = commandMetaTags(editionId, name);
    return `<details class="fold" data-fold="extra"${foldOpen.extra ? ' open' : ''}>
      <summary class="fold__summary"><span class="fold__title">Zusatzinfos</span><span class="fold__meta">Info, Vorlagen, Favoriten</span></summary>
      <div class="fold__body">
        ${tags.length ? `<div class="command-head__meta">${tags.join('')}</div>` : ''}
        ${renderSpecialEditors(editionId)}
        ${renderComfortPanel()}
      </div>
    </details>`;
  }

  function javaMatchCommand(name, tokens) {
    const steps = [{ root: true, name }];
    function search(stateValue, pos) {
      if (pos >= tokens.length) return !!stateValue.executable;
      if (stateValue.redirect === '@root') {
        const rootName = tokens[pos];
        if (!javaCommands.has(rootName)) return false;
        steps.push({ root: true, name: rootName });
        if (search(javaRootState(rootName), pos + 1)) return true;
        steps.pop();
        return false;
      }
      const token = tokens[pos];
      for (const candidate of stateValue.candidates) {
        if (candidate.kind === 'literal') {
          if (candidate.token !== token) continue;
          steps.push({ root: false, node: candidate, value: '', optional: !!stateValue.executable, auto: false });
          if (search(javaAdvance(stateValue, candidate), pos + 1)) return true;
          steps.pop();
        } else if (candidate.kind === 'argument') {
          const greedy = JAVA_GREEDY_TYPES.has(candidate.type);
          const span = greedy ? tokens.length - pos : JAVA_ARG_SPAN[candidate.type] || 1;
          if (span < 1 || pos + span > tokens.length) continue;
          steps.push({
            root: false,
            node: candidate,
            value: tokens.slice(pos, pos + span).join(' '),
            optional: !!stateValue.executable,
            auto: false,
          });
          if (search(javaAdvance(stateValue, candidate), pos + span)) return true;
          steps.pop();
        }
      }
      return false;
    }
    return search(javaRootState(name), 0) ? steps : null;
  }

  function bedrockMatchOverload(overload, tokens) {
    const params = bedrockParams(overload);
    const found = { v: {}, s: {} };
    function search(index, pos) {
      if (index >= params.length) {
        return pos === tokens.length ? { v: { ...found.v }, s: { ...found.s } } : null;
      }
      const param = params[index];
      const values = param.enum ? bedrockEnums[param.enum] : null;
      const enumValues = Array.isArray(values) ? values : [];

      if (enumValues.length === 1) {
        const fixed = enumValues[0];
        if (pos < tokens.length && tokens[pos] === fixed) {
          if (param.optional) found.s[index] = true;
          const consumed = search(index + 1, pos + 1);
          if (param.optional) delete found.s[index];
          if (consumed) return consumed;
        }
        if (param.optional) {
          found.s[index] = false;
          const skipped = search(index + 1, pos);
          delete found.s[index];
          if (skipped) return skipped;
        }
        return null;
      }

      if (!param.enum && BEDROCK_GREEDY_TYPES.has(param.type)) {
        if (pos >= tokens.length) return param.optional ? search(index + 1, pos) : null;
        found.v[index] = tokens.slice(pos).join(' ');
        if (param.optional) found.s[index] = true;
        const rest = search(index + 1, tokens.length);
        delete found.v[index];
        if (param.optional) delete found.s[index];
        return rest;
      }

      if (pos < tokens.length) {
        const span = BEDROCK_ARG_SPAN[param.type] || 1;
        if (pos + span <= tokens.length) {
          const value = tokens.slice(pos, pos + span).join(' ');
          let allowed = true;
          if (enumValues.length > 0) allowed = enumValues.includes(value);
          else if (param.type === 'INT') allowed = INT_PATTERN.test(value);
          if (allowed) {
            found.v[index] = value;
            if (param.optional) found.s[index] = true;
            const consumed = search(index + 1, pos + span);
            delete found.v[index];
            if (param.optional) delete found.s[index];
            if (consumed) return consumed;
          }
        }
      }
      if (param.optional) {
        found.s[index] = false;
        const skipped = search(index + 1, pos);
        delete found.s[index];
        if (skipped) return skipped;
      }
      return null;
    }
    return search(0, 0);
  }

  function bedrockMatchCommand(cmd, tokens) {
    const overloads = cmd.start || [];
    for (let index = 0; index < overloads.length; index += 1) {
      const match = bedrockMatchOverload(overloads[index], tokens);
      if (match) return { index, overload: overloads[index], ...match };
    }
    return null;
  }

  function resolveImportedCommand(editionId, name) {
    const map = editionId === 'java' ? javaCommands : bedrockCommands;
    if (map.has(name)) return name;
    for (const cmd of map.values()) {
      if (Array.isArray(cmd.aliases) && cmd.aliases.includes(name)) return cmd.name;
    }
    return null;
  }

  // Liest einen Befehlstext und füllt das Formular der passenden Edition.
  function importCommandToForm(text) {
    const raw = String(text || '').trim();
    if (!raw) return { ok: false, reason: 'empty', message: 'Bitte einen Befehl einfügen.' };
    const tokens = tokenizeCommandText(raw);
    if (tokens.length === 0) return { ok: false, reason: 'empty', message: 'Bitte einen Befehl einfügen.' };
    const commandToken = tokens[0];
    const currentEdition = state.edition;
    const otherEdition = currentEdition === 'java' ? 'bedrock' : 'java';
    let targetEdition = currentEdition;
    let resolved = resolveImportedCommand(currentEdition, commandToken);
    if (!resolved) {
      const otherResolved = resolveImportedCommand(otherEdition, commandToken);
      if (otherResolved) {
        targetEdition = otherEdition;
        resolved = otherResolved;
      } else {
        return { ok: false, reason: 'unknown', message: `Der Befehl /${commandToken} ist unbekannt. Bitte die Schreibweise prüfen.` };
      }
    }
    const args = tokens.slice(1);
    if (targetEdition === 'java') {
      const steps = javaMatchCommand(resolved, args);
      if (!steps) {
        return { ok: false, reason: 'syntax', message: `Der Befehl /${commandToken} konnte in ${EDITION_LABEL.java} nicht gelesen werden. Bitte Schreibweise und Werte prüfen.` };
      }
      state.selected.java = resolved;
      state.java.steps = steps;
      state.java.expert = '';
      rootPickerQuery = '';
      applyEdition('java');
    } else {
      const cmd = bedrockCommands.get(resolved);
      const match = cmd ? bedrockMatchCommand(cmd, args) : null;
      if (!match) {
        return { ok: false, reason: 'syntax', message: `Der Befehl /${commandToken} konnte in ${EDITION_LABEL.bedrock} nicht gelesen werden. Bitte Schreibweise und Werte prüfen.` };
      }
      state.selected.bedrock = resolved;
      state.bedrock.command = resolved;
      state.bedrock.overloadIndex = match.index;
      state.bedrock.data[resolved] = {};
      const ovState = bedrockGetOverloadState(resolved, match.overload.overload);
      ovState.v = { ...match.v };
      ovState.s = { ...match.s };
      state.bedrock.expert = '';
      applyEdition('bedrock');
    }
    revealEditorAfterSelection();
    recordRecentCommand(resolved);
    syncLocation('push');
    return { ok: true, edition: targetEdition, command: resolved, switchedEdition: targetEdition !== currentEdition };
  }

  function useSavedCommand(text) {
    const result = importCommandToForm(text);
    if (result.ok) {
      setCopyFeedback(
        result.switchedEdition
          ? `Befehl gehört zu ${EDITION_LABEL[result.edition]} – Edition gewechselt und ins Formular übernommen.`
          : 'Befehl ins Formular übernommen. Sie können die Werte jetzt ändern.'
      );
      return;
    }
    applyCommandText(text, 'Der Befehl konnte nicht ins Formular gelesen werden und steht im Expertenmodus.');
  }

  function loadExample() {
    const { name, text } = exampleForCurrent();
    if (!name || !text) return;
    const result = importCommandToForm(text);
    if (result.ok) {
      setCopyFeedback('Beispiel geladen. Sie können die Werte jetzt ändern.');
      return;
    }
    applyCommandText(text, 'Beispiel konnte nicht ins Formular übernommen werden und wurde in den Expertenmodus eingefügt.', true);
  }

  /* ------------------------------------------------------------------ */
  /* Vorschau, Prüfung, Kopieren                                         */
  /* ------------------------------------------------------------------ */

  function computeJavaModel() {
    const analysis = javaAnalyze();
    const tokens = [];
    const issues = [];

    analysis.frames.forEach((frame, frameIndex) => {
      tokens.push({ text: `${frameIndex === 0 ? '/' : ''}${frame.rootName}`, cls: 'tok tok--cmd' });
      for (const entry of frame.entries) {
        const step = entry.step;
        const node = step.node;
        const index = entry.index;
        if (node.kind === 'literal') {
          tokens.push({ text: node.token, cls: 'tok tok--lit' });
          continue;
        }
        const value = String(step.value ?? '').trim();
        const fieldKey = `j-${index}`;
        if (value) tokens.push({ text: value, cls: 'tok', fieldKey });
        else tokens.push({ text: `<${paramLabel(node.token)}>`, cls: 'tok tok--missing', fieldKey });
        const result = validateJavaArgument(node, step.value);
        if (result.status === 'missing') issues.push({ kind: 'missing', message: result.message, fieldKey: `j-${index}` });
        else if (result.status === 'invalid') issues.push({ kind: 'error', message: result.message, fieldKey: `j-${index}` });
      }
    });

    const activeState = analysis.active ? analysis.active.state : { executable: false, redirect: null, candidates: [] };
    if (!activeState.executable) {
      issues.push({
        kind: 'hint',
        message:
          activeState.redirect === '@root'
            ? 'Nächster Schritt fehlt: Wähle unten einen Befehl für die Ausführung.'
            : 'Nächster Schritt fehlt: Wähle unten eine Fortsetzung.',
      });
    }

    const hasError = issues.some((issue) => issue.kind === 'error');
    const hasMissing = issues.some((issue) => issue.kind === 'missing');
    const complete = !!activeState.executable && !hasError && !hasMissing;
    const status = hasError ? 'invalid' : complete ? 'complete' : 'incomplete';
    return {
      mode: 'form',
      tokens,
      issues,
      status,
      statusLabel: status === 'invalid' ? 'Werte prüfen' : status === 'complete' ? 'Vollständig' : 'Unvollständig',
      canCopy: complete,
      copyText: tokens.map((token) => token.text).join(' '),
    };
  }

  function computeBedrockModel() {
    const cmd = bedrockCommands.get(state.bedrock.command);
    const tokens = [{ text: `/${cmd ? cmd.name : ''}`, cls: 'tok tok--cmd' }];
    const issues = [];
    if (!cmd) {
      return {
        mode: 'form',
        tokens,
        issues: [{ kind: 'hint', message: 'Kein Befehl ausgewählt.' }],
        status: 'incomplete',
        statusLabel: 'Unvollständig',
        canCopy: false,
        copyText: tokens[0].text,
      };
    }
    const overloads = cmd.start || [];
    const index = Math.min(Math.max(state.bedrock.overloadIndex, 0), Math.max(overloads.length - 1, 0));
    const overload = overloads[index];
    if (overload) {
      const results = bedrockEvaluate(cmd.name, overload);
      for (const result of results) {
        if (!result.included) continue;
        const fieldKey = `b-${result.index}`;
        if (result.status === 'missing') {
          tokens.push({ text: result.tokenText, cls: 'tok tok--missing', fieldKey });
          issues.push({ kind: 'missing', message: result.message, fieldKey });
        } else if (result.status === 'invalid') {
          tokens.push({ text: result.tokenText, cls: 'tok', fieldKey });
          issues.push({ kind: 'error', message: result.message, fieldKey });
        } else if (result.fixed) {
          tokens.push({ text: result.value, cls: 'tok tok--lit' });
        } else {
          tokens.push({ text: result.value, cls: 'tok', fieldKey });
        }
      }
    } else {
      issues.push({ kind: 'hint', message: 'Für diesen Befehl ist keine Überladung hinterlegt.' });
    }
    const hasError = issues.some((issue) => issue.kind === 'error');
    const hasMissing = issues.some((issue) => issue.kind === 'missing');
    const complete = !!overload && !hasError && !hasMissing;
    const status = hasError ? 'invalid' : complete ? 'complete' : 'incomplete';
    return {
      mode: 'form',
      tokens,
      issues,
      status,
      statusLabel: status === 'invalid' ? 'Werte prüfen' : status === 'complete' ? 'Vollständig' : 'Unvollständig',
      canCopy: complete,
      copyText: tokens.map((token) => token.text).join(' '),
    };
  }

  function computeModel(ignoreExpert) {
    const editionId = state.edition;
    const expertText = ignoreExpert ? '' : String(state[editionId].expert || '').trim();
    if (expertText) {
      return {
        mode: 'expert',
        tokens: [{ text: expertText, cls: 'tok' }],
        issues: [{ kind: 'hint', message: 'Expertenmodus aktiv: Der eigene Text überschreibt das Formular und wird nicht geprüft.' }],
        status: 'expert',
        statusLabel: 'Expertenmodus',
        canCopy: true,
        copyText: expertText,
      };
    }
    return editionId === 'java' ? computeJavaModel() : computeBedrockModel();
  }

  function syncFieldErrors(issues) {
    const errorMap = new Map();
    for (const issue of issues) {
      if (issue.kind === 'error' && issue.fieldKey) errorMap.set(issue.fieldKey, issue.message);
    }
    els.editorCard.querySelectorAll('.field').forEach((fieldEl) => {
      const key = fieldEl.dataset.field;
      const message = errorMap.get(key) || '';
      const errorEl = fieldEl.querySelector('[data-error-for]');
      if (errorEl) {
        errorEl.hidden = !message;
        errorEl.textContent = message;
      }
      const inputEl = fieldEl.querySelector('.input');
      if (inputEl) {
        if (message) inputEl.setAttribute('aria-invalid', 'true');
        else inputEl.removeAttribute('aria-invalid');
      }
    });
  }

  function setCopyFeedback(message, isError) {
    if (!els.copyFeedback) return;
    els.copyFeedback.textContent = message || '';
    els.copyFeedback.className = message ? (isError ? 'copy-feedback copy-feedback--error' : 'copy-feedback') : 'copy-feedback';
  }

  function renderPreview() {
    const model = computeModel(false);
    lastModel = model;
    const badgeClass =
      model.status === 'complete' ? 'ok' : model.status === 'invalid' ? 'error' : model.status === 'expert' ? 'expert' : 'warn';
    els.statusBadge.textContent = model.statusLabel;
    els.statusBadge.className = `status-badge status-badge--${badgeClass}`;
    if (els.previewCompactCode) {
      els.previewCompactCode.textContent = model.copyText || '';
      els.previewCompactCode.classList.toggle('preview-bar__code--incomplete', !model.canCopy);
      els.previewCompactCode.title = model.copyText || '';
    }
    if (model.mode === 'expert') {
      els.previewCode.innerHTML = `<span class="tok">${esc(model.copyText)}</span>`;
    } else {
      els.previewCode.innerHTML = model.tokens
        .map((token) => {
          const cls = token.fieldKey ? `${token.cls} tok--fill` : token.cls;
          const attrs = token.fieldKey
            ? ` data-fill="${esc(token.fieldKey)}" role="button" tabindex="0" title="Wert bearbeiten"`
            : '';
          return `<span class="${cls}"${attrs}>${esc(token.text)}</span>`;
        })
        .join(' ');
    }
    els.issues.innerHTML = model.issues
      .map((issue) => {
        const cls = `issue issue--${issue.kind}${issue.fieldKey ? ' issue--clickable' : ''}`;
        const attrs = issue.fieldKey ? ` data-fill="${esc(issue.fieldKey)}" role="button" tabindex="0" title="Wert bearbeiten"` : '';
        return `<li class="${cls}"${attrs}>${esc(issue.message)}</li>`;
      })
      .join('');
    els.copyButton.disabled = !model.canCopy;
    if (els.copyCompact) els.copyCompact.disabled = !model.canCopy;
    els.copyButton.title = model.canCopy
      ? 'Befehl in die Zwischenablage kopieren'
      : 'Befehl ist noch nicht vollständig oder enthält ungültige Werte';
    syncFieldErrors(model.mode === 'form' ? model.issues : []);
    if (els.copyFeedback.textContent) {
      els.copyFeedback.textContent = '';
      els.copyFeedback.className = 'copy-feedback';
    }
  }

  /* ------------------------------------------------------------------ */
  /* Parameter-Menü: Wert für ein <token> direkt aus der Vorschau        */
  /* ------------------------------------------------------------------ */

  function fillContextFor(fieldKey) {
    const match = /^([jb])-(\d+)$/.exec(String(fieldKey || ''));
    if (!match) return null;
    const prefix = match[1];
    const index = Number(match[2]);

    if (prefix === 'j') {
      if (state.edition !== 'java') return null;
      const step = state.java.steps[index];
      if (!step || step.root || !step.node || step.node.kind !== 'argument') return null;
      const node = step.node;
      const combo = javaValueOptions(node);
      let options = [];
      let mode = 'free';
      let meta = javaFieldMeta(node).join(' · ');
      if (combo) {
        options = combo.options.map((entry) => ({ value: entry.value, hint: entry.hint || '' }));
        mode = 'suggest';
        const bits = [`Auswahl aus ${fmt(combo.options.length)} Werten`, 'eigener Wert erlaubt'];
        meta = bits.join(' · ');
      } else {
        options = literalSuggestions(node).map((value) => ({ value, hint: '' }));
        mode = options.length ? 'suggest' : 'free';
      }
      const apply = (next) => {
        step.value = next;
        renderEditor();
        renderPreview();
      };
      return {
        label: paramLabel(node.token),
        type: node.type,
        optional: !!step.optional,
        value: String(step.value ?? ''),
        options,
        mode,
        meta,
        help: paramHelp(node.token),
        apply,
      };
    }

    if (prefix === 'b') {
      if (state.edition !== 'bedrock') return null;
      const ctx = currentBedrockContext();
      if (!ctx) return null;
      const param = ctx.params[index];
      if (!param) return null;
      const values = param.enum ? bedrockEnums[param.enum] : null;
      const enumValues = Array.isArray(values) ? values : [];
      const extra = !param.enum ? bedrockExtraValueOptions(param) : null;
      const options = enumValues.length
        ? enumValues.map((value) => ({ value, hint: '' }))
        : extra
          ? extra.options.map((entry) => ({ ...entry }))
          : [];
      let meta;
      if (param.enum) meta = `Auswahl aus ${fmt(enumValues.length)} Werten`;
      else if (options.length) meta = `Auswahl aus ${fmt(options.length)} Einträgen · eigener Wert erlaubt`;
      else meta = param.type === 'INT' ? 'Ganze Zahl' : '';
      const apply = (next) => {
        ctx.ovState.v[index] = next;
        renderEditor();
        renderPreview();
      };
      return {
        label: paramLabel(param.token),
        type: param.type,
        optional: !!param.optional,
        value: String(ctx.ovState.v[index] ?? ''),
        options,
        mode: param.enum ? (options.length ? 'pick' : 'free') : options.length ? 'suggest' : 'free',
        meta,
        help: paramHelp(param.token),
        apply,
      };
    }
    return null;
  }

  function closeFillDialog() {
    if (els.fillMenu) els.fillMenu.hidden = true;
    if (els.fillPanel) els.fillPanel.innerHTML = '';
    fillContext = null;
  }

  function applyFill() {
    if (!fillContext) return;
    const input = byId('fill-input');
    const value = input ? input.value.trim() : '';
    const ctx = fillContext;
    if (els.fillMenu) els.fillMenu.hidden = true;
    if (els.fillPanel) els.fillPanel.innerHTML = '';
    fillContext = null;
    ctx.apply(value);
  }

  function openFillDialog(fieldKey) {
    const ctx = fillContextFor(fieldKey);
    if (!ctx || !els.fillMenu || !els.fillPanel) return;
    fillContext = ctx;
    const badges = ctx.optional ? '<span class="field__badge field__badge--opt">optional</span>' : '';
    const placeholder = ctx.mode === 'pick' ? 'Wert wählen oder suchen' : ctx.options.length ? 'Wert eingeben oder wählen' : 'Wert eingeben';
    els.fillPanel.innerHTML = `
      <div class="fill-head">
        <h3 class="fill-title" id="fill-title">Wert für <code>&lt;${esc(ctx.label)}&gt;</code></h3>
        ${badges}
      </div>
      ${ctx.help ? `<p class="fill-help">${esc(ctx.help)}</p>` : ''}
      ${ctx.meta ? `<p class="fill-meta">${esc(ctx.meta)}</p>` : ''}
      <input class="input" id="fill-input" type="text" autocomplete="off" spellcheck="false" aria-label="Wert für ${esc(ctx.label)}" value="${esc(ctx.value)}" placeholder="${esc(placeholder)}">
      <div class="fill-suggestions" id="fill-suggestions" aria-label="Vorschläge"></div>
      <div class="fill-actions">
        <button type="button" class="btn btn--primary" id="fill-apply">Übernehmen</button>
        <button type="button" class="btn btn--ghost" id="fill-clear">Leeren</button>
        <button type="button" class="btn btn--ghost" id="fill-cancel">Abbrechen</button>
      </div>`;
    els.fillMenu.hidden = false;

    const input = byId('fill-input');
    const list = byId('fill-suggestions');
    const renderOptions = () => {
      if (!list) return;
      if (ctx.options.length === 0) {
        list.innerHTML = '<p class="fill-no-list">Keine Auswahl vorhanden – eigenen Wert eingeben.</p>';
        return;
      }
      const query = (input ? input.value.trim() : '').toLowerCase();
      const filtered = ctx.options.filter((entry) => !query || entry.value.toLowerCase().includes(query));
      const shown = filtered.slice(0, 60);
      const parts = shown.map(
        (entry) =>
          `<button type="button" class="fill-suggestion" data-fill-value="${esc(entry.value)}">${esc(entry.value)}${entry.hint ? `<small>${esc(entry.hint)}</small>` : ''}</button>`
      );
      if (filtered.length > shown.length) parts.push(`<p class="fill-more">… ${fmt(filtered.length - shown.length)} weitere – Suche eingrenzen.</p>`);
      if (shown.length === 0) parts.push('<p class="fill-more">Keine Treffer.</p>');
      list.innerHTML = parts.join('');
    };
    renderOptions();
    if (input) {
      input.focus();
      try {
        input.setSelectionRange(input.value.length, input.value.length);
      } catch (error) {
        /* ignore */
      }
      input.addEventListener('input', renderOptions);
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        applyFill();
      });
    }
    if (list) {
      list.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-fill-value]');
        if (!btn) return;
        if (input) input.value = btn.dataset.fillValue;
        applyFill();
      });
    }
    const applyBtn = byId('fill-apply');
    if (applyBtn) applyBtn.addEventListener('click', applyFill);
    const clearBtn = byId('fill-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (input) input.value = '';
        applyFill();
      });
    }
    const cancelBtn = byId('fill-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', closeFillDialog);
  }

  function setPreviewExpanded(expanded) {
    document.body.classList.toggle('preview-expanded', !!expanded);
    document.body.classList.remove('preview-closed');
    if (els.previewToggle) {
      const label = expanded ? 'Vorschau zuklappen' : 'Vorschau aufklappen';
      els.previewToggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      els.previewToggle.setAttribute('aria-label', label);
      els.previewToggle.title = label;
    }
  }

  function legacyCopy(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }
    area.remove();
    return copied;
  }

  async function copyCommand() {
    const model = lastModel;
    if (!model || !model.canCopy) return;
    const text = model.copyText;
    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch (error) {
        copied = false;
      }
    }
    if (!copied) copied = legacyCopy(text);
    if (copied) addToHistory(text);
    els.copyFeedback.textContent = copied
      ? 'In die Zwischenablage kopiert.'
      : 'Kopieren nicht möglich – bitte den Text in der Vorschau markieren und kopieren.';
    els.copyFeedback.className = copied ? 'copy-feedback' : 'copy-feedback copy-feedback--error';
  }

  async function copyReadyText(text) {
    const value = String(text || '').trim();
    if (!value) return;
    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(value);
        copied = true;
      } catch (error) {
        copied = false;
      }
    }
    if (!copied) copied = legacyCopy(value);
    if (copied) addToHistory(value);
    if (els.copyFeedback) {
      els.copyFeedback.textContent = copied
        ? 'In die Zwischenablage kopiert.'
        : 'Kopieren nicht möglich – bitte den Text markieren und kopieren.';
      els.copyFeedback.className = copied ? 'copy-feedback' : 'copy-feedback copy-feedback--error';
    }
  }

  function resetCurrent() {
    const editionId = state.edition;
    state[editionId].expert = '';
    els.expertInput.value = '';
    if (editionId === 'java') {
      state.java.steps = [{ root: true, name: state.selected.java }];
      javaAutoDescendForActiveFrame(state.java.steps);
      rootPickerQuery = '';
    } else {
      const name = state.bedrock.command;
      if (name) delete state.bedrock.data[name];
      state.bedrock.overloadIndex = 0;
    }
    renderEditor();
    renderPreview();
  }

  /* ------------------------------------------------------------------ */
  /* Combobox                                                            */
  /* ------------------------------------------------------------------ */

  function comboInputEl(key) {
    return els.editorCard.querySelector(`[data-combo-input="${key}"]`);
  }

  function comboListEl(key) {
    return els.editorCard.querySelector(`[data-combo-list="${key}"]`);
  }

  function setComboActive(index) {
    if (!comboRuntime.key) return;
    const listEl = comboListEl(comboRuntime.key);
    const inputEl = comboInputEl(comboRuntime.key);
    if (!listEl) return;
    comboRuntime.active = index;
    listEl.querySelectorAll('.combo__option').forEach((optionEl) => {
      if (Number(optionEl.dataset.optionIndex) === index) optionEl.setAttribute('data-active', 'true');
      else optionEl.removeAttribute('data-active');
    });
    if (inputEl) {
      if (index >= 0) inputEl.setAttribute('aria-activedescendant', `combo-${comboRuntime.key}-opt-${index}`);
      else inputEl.removeAttribute('aria-activedescendant');
    }
    const activeEl = index >= 0 ? listEl.querySelector(`[data-option-index="${index}"]`) : null;
    if (activeEl && typeof activeEl.scrollIntoView === 'function') activeEl.scrollIntoView({ block: 'nearest' });
  }

  function closeCombo(key) {
    const listEl = comboListEl(key);
    const inputEl = comboInputEl(key);
    if (listEl) {
      listEl.dataset.open = 'false';
      listEl.innerHTML = '';
    }
    if (inputEl) {
      inputEl.setAttribute('aria-expanded', 'false');
      inputEl.removeAttribute('aria-activedescendant');
    }
    if (comboRuntime.key === key) comboRuntime = { key: null, values: [], active: -1 };
  }

  function openCombo(key, query) {
    const def = comboDefs.get(key);
    if (!def) return;
    if (comboRuntime.key && comboRuntime.key !== key) closeCombo(comboRuntime.key);
    const listEl = comboListEl(key);
    const inputEl = comboInputEl(key);
    if (!listEl || !inputEl) return;
    const q = norm(String(query ?? '').trim());
    const options = def.options;
    let matches;
    if (!q) {
      matches = options;
    } else {
      const starts = [];
      const contains = [];
      let exact = null;
      for (const option of options) {
        const value = norm(option.value);
        if (value === q && !exact) exact = option;
        else if (value.startsWith(q)) starts.push(option);
        else if (value.includes(q)) contains.push(option);
      }
      matches = (exact ? [exact] : []).concat(starts, contains);
    }
    const limit = 80;
    let shown = matches.slice(0, limit);
    let active = q && shown.length > 0 ? 0 : -1;
    if (!q) {
      const currentValue = norm(String(inputEl.value ?? '').trim());
      if (currentValue) {
        let currentIndex = shown.findIndex((option) => norm(option.value) === currentValue);
        if (currentIndex < 0) {
          const found = options.findIndex((option) => norm(option.value) === currentValue);
          if (found >= 0) {
            shown = [options[found]].concat(shown.slice(0, limit - 1));
            currentIndex = 0;
          }
        }
        if (currentIndex >= 0) active = currentIndex;
      }
    }
    comboRuntime = { key, values: shown.map((option) => option.value), active };

    let html = '';
    if (shown.length === 0) {
      html = `<p class="combo__empty">Keine Treffer${def.mode === 'allow-custom' ? ' – der eingegebene Wert wird trotzdem übernommen.' : '.'}</p>`;
    } else {
      html = shown
        .map(
          (option, index) =>
            `<button type="button" class="combo__option" id="combo-${key}-opt-${index}" role="option" tabindex="-1" data-combo-option="1" data-option-index="${index}"${index === active ? ' data-active="true"' : ''}>${esc(option.value)}${option.hint ? `<small>${esc(option.hint)}</small>` : ''}</button>`,
        )
        .join('');
    }
    if (matches.length > limit) html += `<p class="combo__more">… ${fmt(matches.length - limit)} weitere – Suche eingrenzen.</p>`;

    listEl.innerHTML = html;
    listEl.dataset.open = 'true';
    inputEl.setAttribute('aria-expanded', 'true');
    if (active >= 0) setComboActive(active);
    else inputEl.removeAttribute('aria-activedescendant');
  }

  function selectComboOption(key, value) {
    const def = comboDefs.get(key);
    if (!def) return;
    const inputEl = comboInputEl(key);
    closeCombo(key);
    if (inputEl) {
      inputEl.value = value;
      suppressComboFocus = true;
      inputEl.focus();
      suppressComboFocus = false;
    }
    def.onChange(value);
  }

  /* ------------------------------------------------------------------ */
  /* Ereignisse im Editor                                                */
  /* ------------------------------------------------------------------ */

  function applyListFilter(inputEl) {
    const scope = inputEl.closest('.editor-block') || els.editorCard;
    const isRoot = inputEl.hasAttribute('data-root-filter');
    const q = norm(inputEl.value.trim());
    const items = scope.querySelectorAll(isRoot ? '.root-option' : '.choice');
    let visible = 0;
    items.forEach((item) => {
      const hit = !q || (item.dataset.search || '').includes(q);
      item.hidden = !hit;
      if (hit) visible += 1;
    });
    const emptyEl = scope.querySelector(isRoot ? '[data-root-empty]' : '[data-choice-empty]');
    if (emptyEl) emptyEl.hidden = visible > 0;
    if (isRoot) rootPickerQuery = inputEl.value;
  }

  function currentSpecialPanel(target) {
    return target && typeof target.closest === 'function' ? target.closest('.special-editor') : null;
  }

  function readSpecial(panel, selector) {
    const el = panel ? panel.querySelector(selector) : null;
    return el ? String(el.value || '').trim() : '';
  }

  function setSpecialPreview(panel, selector, value) {
    const el = panel ? panel.querySelector(selector) : null;
    if (el) el.textContent = value;
  }

  function buildSelector(panel) {
    const edition = state.edition;
    const base = readSpecial(panel, '[data-sel-base]') || (edition === 'java' ? '@e' : '@e');
    const parts = [];
    const type = readSpecial(panel, '[data-sel-type]');
    const name = readSpecial(panel, '[data-sel-name]');
    const tag = readSpecial(panel, '[data-sel-tag]');
    const extra = readSpecial(panel, '[data-sel-extra]');
    if (type) parts.push(`type=${type}`);
    if (name) parts.push(`name=${name.includes(' ') ? `"${name}"` : name}`);
    if (tag) parts.push(`tag=${tag}`);
    if (edition === 'java') {
      const dist = readSpecial(panel, '[data-sel-dist]');
      const limit = readSpecial(panel, '[data-sel-limit]');
      if (dist) parts.push(`distance=${dist}`);
      if (limit) parts.push(`limit=${limit}`);
    } else {
      const radius = readSpecial(panel, '[data-sel-radius]');
      const count = readSpecial(panel, '[data-sel-count]');
      if (radius) parts.push(`r=${radius}`);
      if (count) parts.push(`c=${count}`);
    }
    if (extra) {
      for (const piece of extra.split(',').map((s) => s.trim()).filter(Boolean)) parts.push(piece);
    }
    return parts.length ? `${base}[${parts.join(',')}]` : base;
  }

  function updateSelectorPreview(panel) {
    setSpecialPreview(panel, '[data-sel-preview]', buildSelector(panel));
  }

  function buildCoordinate(panel) {
    const mode = readSpecial(panel, '[data-coord-mode]') || 'abs';
    const dim = readSpecial(panel, '[data-coord-dim]') || '3';
    const x = readSpecial(panel, '[data-coord-x]');
    const y = readSpecial(panel, '[data-coord-y]');
    const z = readSpecial(panel, '[data-coord-z]');
    const prefix = mode === 'rel' ? '~' : mode === 'loc' ? '^' : '';
    const fmt = (value) => {
      if (mode === 'rel') return value ? `${prefix}${value}` : prefix;
      if (mode === 'loc') return value ? `${prefix}${value}` : prefix;
      return value || '0';
    };
    const parts = [fmt(x)];
    if (dim === '3') parts.push(fmt(y));
    parts.push(fmt(z));
    return parts.join(' ');
  }

  function updateCoordinatePreview(panel) {
    const yWrap = panel.querySelector('[data-coord-y-wrap]');
    if (yWrap) yWrap.hidden = (readSpecial(panel, '[data-coord-dim]') || '3') === '2';
    setSpecialPreview(panel, '[data-coord-preview]', buildCoordinate(panel));
  }

  function updateBlockProps(panel) {
    const container = panel ? panel.querySelector('[data-block-props]') : null;
    if (!container) return;
    const blockId = readSpecial(panel, '[data-block-id]');
    const baseId = blockId.includes(':') ? blockId : `minecraft:${blockId}`;
    const info = javaBlocks[baseId] || javaBlocks[blockId];
    if (!info || !info.props) {
      container.innerHTML = '<p class="field__meta">Keine Eigenschaften hinterlegt (oder Block unbekannt).</p>';
      updateBlockStatePreview(panel);
      return;
    }
    const html = Object.entries(info.props).map(([key, values]) => {
      const opts = (Array.isArray(values) ? values : []).map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
      const def = info.defaults && info.defaults[key] ? info.defaults[key] : '';
      return `<label class="special-label">${esc(key)}<select class="input" data-block-prop="${esc(key)}">${opts}</select></label>`;
    }).join('');
    container.innerHTML = `<div class="special-grid">${html}</div>`;
    for (const select of container.querySelectorAll('select[data-block-prop]')) {
      const key = select.dataset.blockProp;
      const def = info.defaults && info.defaults[key];
      if (def !== undefined) select.value = def;
    }
    updateBlockStatePreview(panel);
  }

  function buildBlockState(panel) {
    const edition = state.edition;
    const blockId = readSpecial(panel, '[data-block-id]');
    if (edition === 'bedrock') {
      const states = readSpecial(panel, '[data-block-states]');
      return states ? `${blockId} ${states}`.trim() : blockId;
    }
    const props = [];
    const container = panel.querySelector('[data-block-props]');
    if (container) {
      for (const select of container.querySelectorAll('select[data-block-prop]')) {
        props.push(`${select.dataset.blockProp}=${select.value}`);
      }
    }
    if (!props.length) return blockId;
    return `${blockId}[${props.join(',')}]`;
  }

  function updateBlockStatePreview(panel) {
    setSpecialPreview(panel, '[data-block-preview]', buildBlockState(panel));
  }

  function buildTextComponent(panel) {
    const text = readSpecial(panel, '[data-tc-text]');
    const color = readSpecial(panel, '[data-tc-color]');
    const obj = { text: text || '' };
    if (color) obj.color = color;
    if (panel.querySelector('[data-tc-bold]')?.checked) obj.bold = true;
    if (panel.querySelector('[data-tc-italic]')?.checked) obj.italic = true;
    if (panel.querySelector('[data-tc-underlined]')?.checked) obj.underlined = true;
    if (panel.querySelector('[data-tc-strikethrough]')?.checked) obj.strikethrough = true;
    if (panel.querySelector('[data-tc-obfuscated]')?.checked) obj.obfuscated = true;
    return JSON.stringify(obj);
  }

  function updateTextComponentPreview(panel) {
    setSpecialPreview(panel, '[data-tc-preview]', buildTextComponent(panel));
  }

  function buildExecChain(panel) {
    return readSpecial(panel, '[data-exec-chain]');
  }

  function updateExecPreview(panel) {
    setSpecialPreview(panel, '[data-exec-preview]', buildExecChain(panel));
  }

  function onEditorClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    if (target.closest('[data-action="load-example"]')) {
      loadExample();
      return;
    }
    const backBtn = target.closest('[data-action="back"]');
    if (backBtn) {
      if (state.edition === 'java') javaUndo();
      return;
    }
    const cutBtn = target.closest('[data-step-cut]');
    if (cutBtn) {
      if (state.edition === 'java') javaTruncate(Number(cutBtn.dataset.stepCut));
      return;
    }
    const focusBtn = target.closest('[data-action="chip-focus"]');
    if (focusBtn) {
      focusJavaField(Number(focusBtn.dataset.stepIndex));
      return;
    }
    const choiceBtn = target.closest('[data-choice-index]');
    if (choiceBtn) {
      chooseJavaCandidate(Number(choiceBtn.dataset.choiceIndex));
      return;
    }
    const rootBtn = target.closest('[data-root-choice]');
    if (rootBtn) {
      chooseJavaRoot(rootBtn.dataset.rootChoice);
      return;
    }
    const overloadBtn = target.closest('[data-overload]');
    if (overloadBtn) {
      const nextIndex = Number(overloadBtn.dataset.overload);
      if (Number.isInteger(nextIndex) && nextIndex !== state.bedrock.overloadIndex) {
        state.bedrock.overloadIndex = nextIndex;
        renderEditor();
        renderPreview();
      }
      return;
    }
    const toggleBtn = target.closest('[data-combo-toggle]');
    if (toggleBtn) {
      const key = toggleBtn.dataset.comboToggle;
      const inputEl = comboInputEl(key);
      suppressComboFocus = true;
      if (inputEl) inputEl.focus();
      suppressComboFocus = false;
      openCombo(key, '');
      return;
    }
    const optionBtn = target.closest('[data-combo-option]');
    if (optionBtn && comboRuntime.key) {
      const value = comboRuntime.values[Number(optionBtn.dataset.optionIndex)];
      if (value !== undefined) selectComboOption(comboRuntime.key, value);
    }

    const panel = currentSpecialPanel(target);
    if (target.closest('[data-action="insert-selector"]')) {
      insertIntoActiveField(buildSelector(panel));
      return;
    }
    if (target.closest('[data-action="insert-coordinate"]')) {
      insertIntoActiveField(buildCoordinate(panel));
      return;
    }
    if (target.closest('[data-action="insert-blockstate"]')) {
      insertIntoActiveField(buildBlockState(panel));
      return;
    }
    if (target.closest('[data-action="insert-textcomponent"]')) {
      insertIntoActiveField(buildTextComponent(panel));
      return;
    }
    if (target.closest('[data-action="insert-execchain"]')) {
      insertIntoActiveField(buildExecChain(panel));
      return;
    }
    if (target.closest('[data-action="exec-add-snippet"]')) {
      const snippet = readSpecial(panel, '[data-exec-snippet]');
      const current = readSpecial(panel, '[data-exec-chain]');
      const next = current ? `${current} ${snippet}` : snippet;
      const input = panel.querySelector('[data-exec-chain]');
      if (input) { input.value = next; input.dispatchEvent(new Event('input', { bubbles: true })); }
      updateExecPreview(panel);
      return;
    }

    const useBtn = target.closest('[data-comfort-use]');
    if (useBtn) {
      useSavedCommand(useBtn.dataset.comfortUse);
      return;
    }
    const removeBtn = target.closest('[data-comfort-remove]');
    if (removeBtn) {
      removeFavorite(removeBtn.dataset.comfortRemove);
      return;
    }
    if (target.closest('[data-action="save-favorite"]')) {
      const model = computeModel(false);
      const text = String(model.copyText || '').trim();
      if (!model.canCopy || !text) {
        setCopyFeedback('Der Befehl ist noch nicht vollständig. Bitte zuerst alle Pflichtwerte ausfüllen.', true);
        return;
      }
      const saved = saveFavorite(text);
      renderEditor();
      renderPreview();
      setCopyFeedback(saved ? 'Als Favorit gespeichert.' : 'Der Befehl steht schon in den Favoriten.');
      return;
    }
    if (target.closest('[data-action="clear-history"]')) {
      writeStorageList(`bb:history:${state.edition}`, []);
      renderEditor();
      renderPreview();
      return;
    }
  }

  function onEditorMouseDown(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const optionBtn = target.closest('[data-combo-option]');
    if (!optionBtn || !comboRuntime.key) return;
    event.preventDefault();
    const value = comboRuntime.values[Number(optionBtn.dataset.optionIndex)];
    if (value !== undefined) selectComboOption(comboRuntime.key, value);
  }

  function onEditorInput(event) {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;

    if (target.matches('[data-combo-input]')) {
      const key = target.dataset.comboInput;
      const def = comboDefs.get(key);
      if (!def) return;
      def.onChange(target.value);
      openCombo(key, target.value);
      return;
    }
    if (target.matches('[data-java-input]')) {
      const index = Number(target.dataset.javaInput);
      const step = state.java.steps[index];
      if (!step) return;
      step.value = target.value;
      updateJavaChip(index);
      renderPreview();
      return;
    }
    if (target.matches('[data-bedrock-input]')) {
      const ctx = currentBedrockContext();
      if (!ctx) return;
      ctx.ovState.v[Number(target.dataset.bedrockInput)] = target.value;
      renderPreview();
      return;
    }
    if (target.matches('[data-sel-base],[data-sel-type],[data-sel-name],[data-sel-tag],[data-sel-dist],[data-sel-limit],[data-sel-radius],[data-sel-count],[data-sel-extra]')) {
      updateSelectorPreview(currentSpecialPanel(target));
      return;
    }
    if (target.matches('[data-coord-mode],[data-coord-dim],[data-coord-x],[data-coord-y],[data-coord-z]')) {
      updateCoordinatePreview(currentSpecialPanel(target));
      return;
    }
    if (target.matches('[data-block-id]')) {
      updateBlockProps(currentSpecialPanel(target));
      return;
    }
    if (target.matches('[data-block-states]')) {
      updateBlockStatePreview(currentSpecialPanel(target));
      return;
    }
    if (target.matches('[data-tc-text],[data-tc-color]')) {
      updateTextComponentPreview(currentSpecialPanel(target));
      return;
    }
    if (target.matches('[data-tc-bold],[data-tc-italic],[data-tc-underlined],[data-tc-strikethrough],[data-tc-obfuscated]')) {
      updateTextComponentPreview(currentSpecialPanel(target));
      return;
    }
    if (target.matches('[data-exec-chain]')) {
      updateExecPreview(currentSpecialPanel(target));
      return;
    }
    if (target.matches('[data-choice-filter], [data-root-filter]')) {
      applyListFilter(target);
    }
  }

  function onEditorChange(event) {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;
    if (target.matches('[data-block-prop]')) {
      updateBlockStatePreview(currentSpecialPanel(target));
      return;
    }
    if (target.matches('[data-bedrock-single]')) {
      const ctx = currentBedrockContext();
      if (!ctx) return;
      ctx.ovState.s[Number(target.dataset.bedrockSingle)] = !!target.checked;
      renderPreview();
    }
  }

  function onEditorFocusIn(event) {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;
    if (target.matches('input,textarea,select')) lastFieldEl = target;
    if (target.matches('[data-combo-input]')) {
      if (suppressComboFocus) return;
      openCombo(target.dataset.comboInput, '');
    }
  }

  function onEditorFocusOut(event) {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;
    if (target.matches('[data-combo-input]')) closeCombo(target.dataset.comboInput);
  }

  function onEditorKeyDown(event) {
    const target = event.target;
    if (!target || typeof target.matches !== 'function' || !target.matches('[data-combo-input]')) return;
    const key = target.dataset.comboInput;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (comboRuntime.key !== key) openCombo(key, '');
      if (comboRuntime.key === key && comboRuntime.values.length > 0) {
        let next;
        if (comboRuntime.active < 0) next = event.key === 'ArrowDown' ? 0 : comboRuntime.values.length - 1;
        else {
          next = comboRuntime.active + (event.key === 'ArrowDown' ? 1 : -1);
          if (next < 0) next = comboRuntime.values.length - 1;
          if (next >= comboRuntime.values.length) next = 0;
        }
        setComboActive(next);
      }
      return;
    }
    if (event.key === 'Enter') {
      if (comboRuntime.key === key && comboRuntime.active >= 0) {
        const value = comboRuntime.values[comboRuntime.active];
        if (value !== undefined) {
          event.preventDefault();
          selectComboOption(key, value);
        }
      }
      return;
    }
    if (event.key === 'Escape') {
      if (comboRuntime.key === key) {
        event.preventDefault();
        closeCombo(key);
      }
      return;
    }
    if (event.key === 'Tab' && comboRuntime.key === key) closeCombo(key);
  }

  /* ------------------------------------------------------------------ */
  /* Edition, Befehl, Verdrahtung                                        */
  /* ------------------------------------------------------------------ */

  function defaultCommandName(editionId) {
    const map = editionId === 'java' ? javaCommands : bedrockCommands;
    if (editionId === 'java') return map.has('give') ? 'give' : java.commands.slice().sort(byName)[0].name;
    return map.has('gamemode') ? 'gamemode' : bedrock.commands.slice().sort(byName)[0].name;
  }

  // Setzt die Auswahl intern, ohne Adresse oder Verlauf zu ändern.
  function setSelectedCommand(editionId, name) {
    const map = editionId === 'java' ? javaCommands : bedrockCommands;
    if (!map.has(name)) return false;
    state.selected[editionId] = name;
    state[editionId].expert = '';
    if (els.expertInput) els.expertInput.value = '';
    if (editionId === 'java') {
      state.java.steps = [{ root: true, name }];
      javaAutoDescendForActiveFrame(state.java.steps);
      rootPickerQuery = '';
    } else {
      state.bedrock.command = name;
      state.bedrock.overloadIndex = 0;
      delete state.bedrock.data[name];
    }
    return true;
  }

  function selectCommand(name, options = {}) {
    const editionId = state.edition;
    const map = editionId === 'java' ? javaCommands : bedrockCommands;
    if (!map.has(name)) return false;
    const changed = state.selected[editionId] !== name || (editionId === 'bedrock' && state.bedrock.command !== name);
    if (changed && !setSelectedCommand(editionId, name)) return false;

    if (changed) {
      syncCommandListSelection();
      renderCommandHead();
      renderEditor();
      renderPreview();
    }

    if (options.history !== 'none') {
      recordRecentCommand(name);
      syncLocation(options.history === 'replace' ? 'replace' : 'push');
      if (state.quick === 'recent') renderCommandList();
    }
    revealEditorAfterSelection();
    return true;
  }

  function scrollPageTop() {
    const root = document.scrollingElement || document.documentElement;
    if (root) root.scrollTop = 0;
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  }

  function revealEditorAfterSelection() {
    if (typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches) {
      document.body.classList.add('view-generator');
      setPreviewExpanded(false);
      scrollPageTop();
    } else if (typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 1000px)').matches) {
      if (els.editorCard && typeof els.editorCard.scrollIntoView === 'function') els.editorCard.scrollIntoView({ block: 'start' });
    }
  }

  function applyEdition(editionId) {
    state.edition = editionId;
    document.body.dataset.edition = editionId;
    els.editionSwitch.querySelectorAll('[data-edition]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.edition === editionId));
    });
    els.expertInput.value = state[editionId].expert || '';
    renderQuickTabs();
    renderCategories();
    renderCommandList();
    renderCommandHead();
    renderEditor();
    renderPreview();
    renderReadyList();
  }

  // Adresse und Browserverlauf: #/java/give, #/bedrock/gamemode usw.
  function applyLocationTarget(editionId, name) {
    const map = editionId === 'java' ? javaCommands : bedrockCommands;
    if (!map.has(name)) return false;
    const changedEdition = state.edition !== editionId;
    const changedName = state.selected[editionId] !== name || (editionId === 'bedrock' && state.bedrock.command !== name);
    if (changedName) setSelectedCommand(editionId, name);
    if (changedEdition || changedName) applyEdition(editionId);
    return true;
  }

  function onLocationChange() {
    const target = parseCommandHash(window.location.hash);
    const mobile = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches;
    if (!target) {
      // Ohne Befehl in der Adresse: auf dem Handy die Liste zeigen, am Rechner den Standardbefehl.
      if (mobile) {
        document.body.classList.remove('view-generator');
        setPreviewExpanded(false);
        scrollPageTop();
      } else {
        applyLocationTarget(state.edition, defaultCommandName(state.edition));
      }
      return;
    }
    if (applyLocationTarget(target.edition, target.name)) {
      if (mobile) {
        document.body.classList.add('view-generator');
        setPreviewExpanded(false);
        scrollPageTop();
      }
    }
  }

  function bindEvents() {
    els.editionSwitch.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-edition]');
      if (!btn) return;
      const nextEdition = btn.dataset.edition;
      if (nextEdition !== state.edition) {
        applyEdition(nextEdition);
        const mobile = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches;
        if (mobile && !document.body.classList.contains('view-generator')) writeLocation('replace', null, null);
        else syncLocation('replace');
      }
    });

    els.commandSearch.addEventListener('input', () => {
      state.search = els.commandSearch.value;
      renderCategories();
      renderCommandList();
    });

    els.categoryList.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-category]');
      if (!btn) return;
      state.category = btn.dataset.category;
      renderCategories();
      renderCommandList();
    });

    if (els.quickTabs) {
      els.quickTabs.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-quick]');
        if (!btn) return;
        const quick = btn.dataset.quick;
        if (!QUICK_TABS.some((tab) => tab.id === quick) || state.quick === quick) return;
        state.quick = quick;
        renderQuickTabs();
        renderCategories();
        renderCommandList();
        if (els.commandList) els.commandList.scrollTop = 0;
      });
    }

    els.commandList.addEventListener('click', (event) => {
      const cmdBtn = event.target.closest('[data-command]');
      if (cmdBtn) {
        selectCommand(cmdBtn.dataset.command);
        return;
      }
      const savedBtn = event.target.closest('[data-saved-command]');
      if (savedBtn) {
        useSavedCommand(savedBtn.dataset.savedCommand);
        return;
      }
      if (event.target.closest('[data-action="clear-filters"]')) {
        state.search = '';
        state.category = 'all';
        state.quick = 'all';
        els.commandSearch.value = '';
        renderQuickTabs();
        renderCategories();
        renderCommandList();
        els.commandSearch.focus();
      }
    });

    els.editorCard.addEventListener('click', onEditorClick);
    els.editorCard.addEventListener('mousedown', onEditorMouseDown);
    els.editorCard.addEventListener('input', onEditorInput);
    els.editorCard.addEventListener('change', onEditorChange);
    els.editorCard.addEventListener('focusin', onEditorFocusIn);
    els.editorCard.addEventListener('focusout', onEditorFocusOut);
    els.editorCard.addEventListener('keydown', onEditorKeyDown);

    for (const host of [els.previewCode, els.issues]) {
      if (!host) continue;
      host.addEventListener('click', (event) => {
        const target = event.target.closest('[data-fill]');
        if (target) openFillDialog(target.dataset.fill);
      });
      host.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const target = event.target.closest('[data-fill]');
        if (!target) return;
        event.preventDefault();
        openFillDialog(target.dataset.fill);
      });
    }

    els.copyButton.addEventListener('click', copyCommand);
    if (els.copyCompact) els.copyCompact.addEventListener('click', copyCommand);
    els.resetButton.addEventListener('click', resetCurrent);

    els.expertInput.addEventListener('input', () => {
      state[state.edition].expert = els.expertInput.value;
      renderPreview();
    });
    els.expertFromForm.addEventListener('click', () => {
      const formModel = computeModel(true);
      els.expertInput.value = formModel.copyText || '';
      state[state.edition].expert = els.expertInput.value;
      renderPreview();
      els.expertInput.focus();
    });
    els.expertClear.addEventListener('click', () => {
      els.expertInput.value = '';
      state[state.edition].expert = '';
      renderPreview();
    });

    if (els.readyButton) {
      els.readyButton.addEventListener('click', () => {
        if (els.readyMenu) els.readyMenu.hidden = false;
        if (els.infoMenu) els.infoMenu.hidden = true;
        if (els.importMenu) els.importMenu.hidden = true;
        if (els.readyPanel) els.readyPanel.open = true;
      });
    }
    if (els.readyClose) {
      els.readyClose.addEventListener('click', () => {
        if (els.readyMenu) els.readyMenu.hidden = true;
      });
    }
    if (els.readyList) {
      els.readyList.addEventListener('change', (event) => {
        const select = event.target.closest('[data-ready-version]');
        if (!select) return;
        readyVersionIndex.set(select.dataset.readyVersion, Number(select.value) || 0);
        renderReadyList();
      });
      els.readyList.addEventListener('click', (event) => {
        const copyBtn = event.target.closest('[data-ready-copy]');
        if (copyBtn) {
          const id = copyBtn.dataset.readyCopy;
          const entry = readyCommands.find((e) => e.id === id);
          if (!entry || !entry.versions || entry.versions.length === 0) return;
          const idx = readyVersionIndex.has(id) ? readyVersionIndex.get(id) : 0;
          const safeIdx = Math.min(Math.max(idx, 0), entry.versions.length - 1);
          const text = entry.versions[safeIdx].command;
          copyReadyText(text);
          return;
        }
        const toggleBtn = event.target.closest('[data-ready-toggle]');
        if (toggleBtn) {
          const id = toggleBtn.dataset.readyToggle;
          if (readyExpanded.has(id)) readyExpanded.delete(id);
          else readyExpanded.add(id);
          renderReadyList();
        }
      });
    }

    if (els.infoButton) {
      els.infoButton.addEventListener('click', () => {
        if (els.infoMenu) els.infoMenu.hidden = false;
        if (els.readyMenu) els.readyMenu.hidden = true;
        if (els.importMenu) els.importMenu.hidden = true;
      });
    }
    if (els.infoClose) {
      els.infoClose.addEventListener('click', () => {
        if (els.infoMenu) els.infoMenu.hidden = true;
      });
    }
    if (els.importButton) els.importButton.addEventListener('click', openImportMenu);
    if (els.importClose) els.importClose.addEventListener('click', closeImportMenu);
    if (els.importCancel) els.importCancel.addEventListener('click', closeImportMenu);
    if (els.importApply) els.importApply.addEventListener('click', applyImportDialog);
    if (els.importExpert) els.importExpert.addEventListener('click', importExpertDialog);
    if (els.importInput) {
      els.importInput.addEventListener('input', () => setImportMessage(''));
      els.importInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          applyImportDialog();
        }
      });
    }
    if (els.importMenu) {
      els.importMenu.addEventListener('click', (event) => {
        if (event.target === els.importMenu) closeImportMenu();
      });
    }
    for (const overlay of [els.infoMenu, els.readyMenu]) {
      if (!overlay) continue;
      overlay.addEventListener('click', (event) => {
        if (event.target === overlay) overlay.hidden = true;
      });
    }
    if (els.fillMenu) {
      els.fillMenu.addEventListener('click', (event) => {
        if (event.target === els.fillMenu) closeFillDialog();
      });
    }
    if (els.fillClose) els.fillClose.addEventListener('click', closeFillDialog);
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (els.infoMenu) els.infoMenu.hidden = true;
      if (els.readyMenu) els.readyMenu.hidden = true;
      if (els.importMenu && !els.importMenu.hidden) closeImportMenu();
      if (els.fillMenu && !els.fillMenu.hidden) closeFillDialog();
    });
    if (els.previewToggle) {
      els.previewToggle.addEventListener('click', () => {
        setPreviewExpanded(!document.body.classList.contains('preview-expanded'));
      });
    }
    if (els.backButton) {
      els.backButton.addEventListener('click', () => {
        if (window.location.hash) writeLocation('push', null, null);
        document.body.classList.remove('view-generator');
        setPreviewExpanded(false);
      });
    }
  }

  function init() {
    renderEditionSwitch();
    renderGaps();
    renderReadyList();
    renderFooter();
    renderInfoVersions();

    state.selected.java = defaultCommandName('java');
    state.selected.bedrock = defaultCommandName('bedrock');
    state.java.steps = [{ root: true, name: state.selected.java }];
    javaAutoDescendForActiveFrame(state.java.steps);
    state.bedrock.command = state.selected.bedrock;
    state.bedrock.overloadIndex = 0;

    bindEvents();

    const initial = parseCommandHash(window.location.hash);
    let startEdition = 'java';
    let openedFromUrl = false;
    if (initial) {
      const map = initial.edition === 'java' ? javaCommands : bedrockCommands;
      if (map.has(initial.name)) {
        startEdition = initial.edition;
        setSelectedCommand(initial.edition, initial.name);
        openedFromUrl = true;
      }
    }
    applyEdition(startEdition);
    if (openedFromUrl) {
      recordRecentCommand(selectedNameForEdition(startEdition));
      if (typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches) {
        document.body.classList.add('view-generator');
        setPreviewExpanded(false);
      }
    }
    window.addEventListener('popstate', onLocationChange);
    window.addEventListener('hashchange', onLocationChange);
  }

  init();
})();
