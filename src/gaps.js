/*
 * Befehlsblock – Lückenliste.
 * In Phase 2 bleiben diese Bereiche Freitext oder generische Auswahl.
 * Die Liste wird in Phase 3 abgearbeitet und danach aktualisiert.
 */
window.BB_GAPS = [
  {
    id: 'java-parser-values',
    area: 'Java',
    edition: 'java',
    title: 'Wertelisten für Java-Parser',
    detail:
      'Wertelisten aus minecraft.wiki (Slots, Scoreboard, Gamerule) für gamemode, entity_anchor, heightmap, template_rotation, template_mirror, operation, scoreboard_slot, bool, swizzle, swing_animation und team_color. Kontext-Geber und Ranges bleiben Freitext. Quelle: minecraft.wiki.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'selectors',
    area: 'Java + Bedrock',
    edition: 'both',
    title: 'Zielselektoren',
    detail:
      'Selektor-Editor für Java und Bedrock mit Basis-Selektor, type, name, tag und editionsspezifischen Filtern; rohe Zusatzfilter möglich. Quellen: minecraft.wiki, Microsoft Learn.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'coordinates',
    area: 'Java + Bedrock',
    edition: 'both',
    title: 'Koordinaten und Blickrichtungen',
    detail:
      'Koordinaten-Editor (absolut, relativ ~, lokal ^, 2D/3D) für Java und Bedrock. Quellen: minecraft.wiki, Microsoft Learn.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'bedrock-execute',
    area: 'Bedrock',
    edition: 'bedrock',
    title: 'Verschachtelte /execute-Ketten',
    detail:
      'Ketten-Editor für EXECUTECHAINEDOPTION_0 mit Bausteinen und roher Kette; die run-Klausel bleibt im Formular. Quelle: Microsoft Learn execute.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'java-execute-editor',
    area: 'Java',
    edition: 'java',
    title: 'Komfort-Editor für verschachteltes /execute',
    detail:
      'Generischer Baum-Builder deckt alle execute-Zweige inklusive run und @root ab; Spezial-Editoren stehen bereit. Quelle: misode/mcmeta.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'items-blocks',
    area: 'Java + Bedrock',
    edition: 'both',
    title: 'Item-, Verzauberungs- und Block-Editoren',
    detail:
      'Blockzustands-Editor für Java (Eigenschaften aus Blockdaten) und Bedrock (rohe Zustände). Item-IDs, Verzauberungen, Komponenten und NBT bleiben Freitext. Quellen: eingebettete Blockdaten, Microsoft Learn.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'rich-text',
    area: 'Java + Bedrock',
    edition: 'both',
    title: 'Formatierter Text',
    detail:
      'Textkomponenten-Editor erzeugt JSON mit Text, Farbe und Stilen; komplexe Komponenten bleiben Freitext. Quelle: minecraft.wiki.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'bedrock-free-text',
    area: 'Bedrock',
    edition: 'bedrock',
    title: 'Freitext-Parameter ohne Enum',
    detail:
      'Alle 591 Freitext-Parameter haben Felder; INT wird geprüft; Typ-Hinweise im Formular. Quelle: bedrock-samples.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'bedrock-registries',
    area: 'Bedrock',
    edition: 'bedrock',
    title: 'Fehlende Bedrock-Listen',
    detail:
      'Keine neuen Listen aus den geprüften Quellen; Sounds, Partikel, Loot-Tabellen, Strukturen, Item-Komponenten und Block-Entities bleiben Freitext. Quellen: Microsoft-Doku, bedrock-samples.',
    phase: '3',
    status: 'offen',
  },
  {
    id: 'runtime-values',
    area: 'Java',
    edition: 'java',
    title: 'Welt- und Datapack-Werte',
    detail:
      'Scoreboard-Ziele, Teams, Bossleisten-IDs, Storage-IDs, Funktionen, Sounds und Partikel bleiben Freitext mit Hinweis; keine Weltwerte in Vanilla-Daten. Quelle: misode/mcmeta.',
    phase: '3',
    status: 'offen',
  },
];
