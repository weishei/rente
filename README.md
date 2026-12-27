# Altersvorsorge Rechner

Beantwortet vier Fragen: Reicht mein Geld im Alter? Wie sicher ist das? Was hilft am meisten? Ab wann muss ich nicht mehr sparen?

Freiwillig einrechenbar: Partnerin oder Partner, Rente vom Versorgungswerk, Erbe, Zeit mit weniger Einkommen, Punkte für Kindererziehung.

- `index.html`: die fertige Seite, alles in einer Datei
- `quellcode/`: Quellcode. Bauen mit `npm install && npm run build`, prüfen mit `npm test`
- Alle Eingaben bleiben im Browser des Geräts. Es wird nichts übertragen.
- Amtliche Werte für 2026 und 2027 stehen in `quellcode/src/lib/pension.ts` und werden zum Jahreswechsel automatisch umgestellt. Der Rentenwert muss zum 1. Juli 2027 angepasst werden.

Schätzung, keine Anlage- oder Rentenberatung. Schriften: Manrope und Bricolage Grotesque (SIL Open Font License).
