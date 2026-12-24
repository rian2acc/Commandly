# Befehlsblock – Lückenliste

Stand: Phase 3. Die Einträge sind mit `window.BB_GAPS` in `src/gaps.js` abgeglichen. 8 von 10 Lücken sind geschlossen; 2 bleiben bewusst offen (fehlende Bedrock-Listen, Welt-/Datapack-Werte). In Phase 2 und 3 bleibt kein Befehl blockiert: Felder ohne Werteliste oder Editor sind Freitextfelder.

| ID | Bereich | Edition | Titel | Status |
| --- | --- | --- | --- | --- |
| `java-parser-values` | Java | Java | Wertelisten für Java-Parser | Phase 3 · erledigt |
| `selectors` | Java + Bedrock | beide | Zielselektoren | Phase 3 · erledigt |
| `coordinates` | Java + Bedrock | beide | Koordinaten und Blickrichtungen | Phase 3 · erledigt |
| `bedrock-execute` | Bedrock | Bedrock | Verschachtelte /execute-Ketten | Phase 3 · erledigt |
| `java-execute-editor` | Java | Java | Komfort-Editor für verschachteltes /execute | Phase 3 · erledigt |
| `items-blocks` | Java + Bedrock | beide | Item-, Verzauberungs- und Block-Editoren | Phase 3 · erledigt |
| `rich-text` | Java + Bedrock | beide | Formatierter Text | Phase 3 · erledigt |
| `bedrock-free-text` | Bedrock | Bedrock | Freitext-Parameter ohne Enum | Phase 3 · erledigt |
| `bedrock-registries` | Bedrock | Bedrock | Fehlende Bedrock-Listen | Phase 3 · offen |
| `runtime-values` | Java | Java | Welt- und Datapack-Werte | Phase 3 · offen |

## Details

### `java-parser-values` – Wertelisten für Java-Parser

Wertelisten aus minecraft.wiki (Slots, Scoreboard, Gamerule) für gamemode, entity_anchor, heightmap, template_rotation, template_mirror, operation, scoreboard_slot, bool, swizzle, swing_animation und team_color. Kontext-Geber und Ranges bleiben Freitext. Quelle: minecraft.wiki.

### `selectors` – Zielselektoren

Selektor-Editor für Java und Bedrock mit Basis-Selektor, type, name, tag und editionsspezifischen Filtern; rohe Zusatzfilter möglich. Quellen: minecraft.wiki, Microsoft Learn.

### `coordinates` – Koordinaten und Blickrichtungen

Koordinaten-Editor (absolut, relativ ~, lokal ^, 2D/3D) für Java und Bedrock. Quellen: minecraft.wiki, Microsoft Learn.

### `bedrock-execute` – Verschachtelte /execute-Ketten

Ketten-Editor für EXECUTECHAINEDOPTION_0 mit Bausteinen und roher Kette; die run-Klausel bleibt im Formular. Quelle: Microsoft Learn execute.

### `java-execute-editor` – Komfort-Editor für verschachteltes /execute

Generischer Baum-Builder deckt alle execute-Zweige inklusive run und @root ab; Spezial-Editoren stehen bereit. Quelle: misode/mcmeta.

### `items-blocks` – Item-, Verzauberungs- und Block-Editoren

Blockzustands-Editor für Java (Eigenschaften aus Blockdaten) und Bedrock (rohe Zustände). Item-IDs, Verzauberungen, Komponenten und NBT bleiben Freitext. Quellen: eingebettete Blockdaten, Microsoft Learn.

### `rich-text` – Formatierter Text

Textkomponenten-Editor erzeugt JSON mit Text, Farbe und Stilen; komplexe Komponenten bleiben Freitext. Quelle: minecraft.wiki.

### `bedrock-free-text` – Freitext-Parameter ohne Enum

Alle 591 Freitext-Parameter haben Felder; INT wird geprüft; Typ-Hinweise im Formular. Quelle: bedrock-samples.

### `bedrock-registries` – Fehlende Bedrock-Listen

Keine neuen Listen aus den geprüften Quellen; Sounds, Partikel, Loot-Tabellen, Strukturen, Item-Komponenten und Block-Entities bleiben Freitext. Quellen: Microsoft-Doku, bedrock-samples.

### `runtime-values` – Welt- und Datapack-Werte

Scoreboard-Ziele, Teams, Bossleisten-IDs, Storage-IDs, Funktionen, Sounds und Partikel bleiben Freitext mit Hinweis; keine Weltwerte in Vanilla-Daten. Quelle: misode/mcmeta.
