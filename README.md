# Commandly

Minecraft-Befehlsgenerator für Java und Bedrock Edition.

- Eine einzelne Offline-HTML-Datei (`index.html`).
- Keine externen Bibliotheken, keine Netzwerkzugriffe zur Laufzeit.
- Java: Brigadier-Baum-Builder für alle Befehle.
- Bedrock: Überladungen mit Wertelisten und Freitextfeldern.
- Suche, Kategorien, Vorschau, Kopieren, Expertenmodus, Favoriten, Verlauf, Vorlagen.
- Schnelllisten oben in der Liste: Alle, Favoriten, Zuletzt, Beliebt.
- Verständliche deutsche Feldnamen; Schritte, Beispiel und Zusatzinfos klappen bei Bedarf auf.
- Kompakte Vorschau auf dem Handy (Befehl und Kopieren), bei Bedarf aufklappbar.
- Befehl in der Adresse (`#/java/give`, `#/bedrock/gamemode`): Die Zurück-Geste führt auf dem Handy zur Liste.
- Alte Speicherschlüssel (`bb:favorites:*`, `bb:history:*`) bleiben gültig – Favoriten und Verlauf gehen nicht verloren.
- Lückenliste in `docs/gaps.md`.

Build: `node scripts/build.mjs` (erzeugt `index.html` aus `src/` und `data/`).  
Test: `node tests/phase5-check.mjs`.

Quellen: misode/mcmeta (Java), Mojang/bedrock-samples (Bedrock), minecraft.wiki, Microsoft Learn.