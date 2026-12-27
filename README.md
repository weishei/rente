# Altersvorsorge Rechner

Reicht mein Geld im Ruhestand? Wie sicher ist das? Woher kommt das Monatsgeld? Ab wann muss ich nicht mehr sparen?

App öffnen: https://weishei.github.io/rente/

- Allein oder zu zweit, mit gesetzlicher Rente oder Versorgungswerk
- Freiwillig: Erbe, Elternzeit oder Teilzeit, Kinder, anderer Bedarf im Alter
- Krankenversicherung bis zum Rentenbeginn und Steuern sind eingerechnet
- Alle Eingaben bleiben im Browser des Geräts. Es wird nichts übertragen.

## Aufbau

- `index.html`: die fertige App, alles in einer Datei
- `quellcode/`: Quellcode. Bauen mit `npm install && npm run build`, prüfen mit `npm test`
- `quellcode/src/lib/official.ts`: amtliche Werte für 2026 und 2027 mit Quellen. Sie schalten zum Jahreswechsel von selbst um. Der Rentenwert muss zum 1. Juli 2027 angepasst werden.
- `quellcode/src/lib/market.ts`: Annahmen zu Börse, Preisen und Renten
- `quellcode/tests/rechnung.test.ts`: unabhängige Gegenrechnung, Monat für Monat

Schätzung, keine Anlage-, Steuer- oder Rentenberatung. Schriften: Red Hat Display und Red Hat Text (SIL Open Font License).
