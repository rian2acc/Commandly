/*
 * Befehlsblock – Liste bekannter Lücken.
 * Jeder Eintrag beschreibt einen Bereich, der einfach gelöst ist oder noch offen ist.
 * Die IDs müssen zu docs/gaps.md passen (Prüfung im Build).
 */
window.BB_GAPS = [
  {
    id: 'java-parser-values',
    area: 'Java',
    edition: 'java',
    title: 'Wertelisten für Java-Parser',
    detail:
      'Feste Auswahllisten für Spielmodi, Slots, Spielregeln und weitere Werte. Kontext-Geber und Wertebereiche bleiben Freitext.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'selectors',
    area: 'Java + Bedrock',
    edition: 'both',
    title: 'Zielselektoren',
    detail:
      'Eigener Editor für Zielauswahlen mit Typ, Name, Tag und Filtern. Zusätzliche Filter können frei ergänzt werden.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'coordinates',
    area: 'Java + Bedrock',
    edition: 'both',
    title: 'Koordinaten und Blickrichtungen',
    detail:
      'Eigener Editor für Koordinaten: absolut, relativ mit ~ und lokal mit ^.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'bedrock-execute',
    area: 'Bedrock',
    edition: 'bedrock',
    title: 'Verschachtelte /execute-Ketten',
    detail:
      'Eigener Editor für verschachtelte execute-Ketten in Bedrock. Der auszuführende Befehl bleibt im Formular.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'java-execute-editor',
    area: 'Java',
    edition: 'java',
    title: 'Komfort-Editor für verschachteltes /execute',
    detail:
      'Verschachtelte execute-Befehle lassen sich Schritt für Schritt aufbauen, bis zum eigentlichen Befehl nach run.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'items-blocks',
    area: 'Java + Bedrock',
    edition: 'both',
    title: 'Item-, Verzauberungs- und Block-Editoren',
    detail:
      'Editor für Blockzustände in Java und Bedrock. Item-IDs, Verzauberungen, Komponenten und NBT werden als Text eingegeben.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'rich-text',
    area: 'Java + Bedrock',
    edition: 'both',
    title: 'Formatierter Text',
    detail:
      'Editor für formatierte Texte mit Farbe und Stilen. Komplexe Textkomponenten werden als JSON eingegeben.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'bedrock-free-text',
    area: 'Bedrock',
    edition: 'bedrock',
    title: 'Freitext-Parameter ohne Enum',
    detail:
      'Alle Freitextfelder in Bedrock haben ein eigenes Eingabefeld. Ganze Zahlen werden geprüft.',
    phase: '3',
    status: 'erledigt',
  },
  {
    id: 'bedrock-registries',
    area: 'Bedrock',
    edition: 'bedrock',
    title: 'Fehlende Bedrock-Listen',
    detail:
      'Einige Bedrock-Listen fehlen noch. Deshalb bleiben Sounds, Partikel, Loot-Tabellen, Strukturen, Item-Komponenten und Block-Entitäten Freitext.',
    phase: '3',
    status: 'offen',
  },
  {
    id: 'runtime-values',
    area: 'Java',
    edition: 'java',
    title: 'Welt- und Datapack-Werte',
    detail:
      'Scoreboard-Ziele, Teams, Bossleisten, Speicher und Funktionen hängen von Ihrer Welt ab und bleiben deshalb Freitext mit Hinweis.',
    phase: '3',
    status: 'offen',
  },
];
