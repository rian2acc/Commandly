# Commandly

Minecraft-Befehlsgenerator für Java und Bedrock Edition.

- Eine einzelne Offline-HTML-Datei (`index.html`).
- Keine externen Bibliotheken, keine Netzwerkzugriffe zur Laufzeit.
- Java: Brigadier-Baum-Builder für alle Befehle.
- Bedrock: Überladungen mit Wertelisten und Freitextfeldern.
- Suche, Kategorien, Vorschau, Kopieren, Expertenmodus, Favoriten, Verlauf, Vorlagen.
- Lückenliste in `docs/gaps.md`.

Build: `node scripts/build.mjs` (erzeugt `index.html` aus `src/` und `data/`).

Quellen: misode/mcmeta (Java), Mojang/bedrock-samples (Bedrock), minecraft.wiki, Microsoft Learn.
