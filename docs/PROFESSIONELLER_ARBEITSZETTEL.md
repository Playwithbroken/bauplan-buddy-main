# Einheitlicher Belegabschluss und professioneller Arbeitszettel

Stand: 08.10.2026. Lokale Quellcode- und PDF-Umsetzung; keine Veröffentlichung,
Firmenmigration oder neue Windows-Installation.

## Gestaltung und vorhandener Ablauf

Die letzte Seite der vorhandenen Muster-Auftragsbestätigung ist die gestalterische
Referenz: klare Überschriften, Weißraum, rechtsbündige Summen mit hervorgehobenem
Gesamtbetrag, dezente Fußlinie und eindeutige Seitenzählung. Diese gemeinsame
Darstellung ist in `backend/common/src/documentPdfLayout.ts` umgesetzt und wird von
den zentralen PDF-Renderern für Angebot, Auftragsbestätigung, Rechnung, Lieferschein
und Arbeitszettel verwendet. Lange Fußtexte und mehrzeilige Summen werden vorab
vermessen. Beträge, Steuerlogik, Belegstände und Freigaben werden nicht verändert.
Die Rechnung wiederholt das gespeicherte Fälligkeitsdatum unter den Summen als
Zahlungsziel; individuelle Zahlungsbedingungen werden nicht aus einem Datum erfunden.

Der Arbeitszettel verwendet einen ruhigen Firmenkopf statt großer Informationskästen:

- Kunde mit Firmenname, Straße/Hausnummer und PLZ/Ort untereinander;
- Belegnummer, Revision und tatsächlicher Status;
- Leistungsdatum, Mitarbeiter, Projekt, abweichender Einsatzort und Ansprechpartner;
- ausgeführte Arbeiten und Positionen mit optionaler fett gesetzter Überschrift,
  vollständigem Langtext, Art, Menge und Einheit;
- Leistungsbestätigung mit sichtbarem Vermerk/Vorbehalt, Name, Datum und Unterschrift;
- leere Schreibfelder im Entwurf, gespeicherte Angaben im bestätigten Beleg.

Arbeitszeit, Reparaturen, Material und Fahrt werden weiterhin im bestehenden Formular
erfasst. Der Kundenbeleg bleibt ohne Verkaufspreise oder interne Selbstkosten.
Interne Notizen sind kein öffentlicher Bestätigungsvermerk und werden nicht gedruckt.
Die bestehenden Schritte Kundenunterschrift → interne Preisprüfung durch berechtigte
Leitung → Rechnungsentwurf bleiben bestehen. PDF-Download erzeugt keine Bestätigung,
Freigabe, Rechnung oder E-Mail. Eine handschriftliche Unterschrift auf einem Ausdruck
wird nicht automatisch als digitale Bestätigung in die Datenbank übernommen.

## Ausrichtung, Briefpapier und CI

Im Arbeitszettelbereich sind Hoch-/Querformat und Papierart unabhängig auswählbar.
`GET /api/invoices/work-sheets/:id/pdf` akzeptiert `orientation=portrait|landscape`
und optional `paper=digital|letterhead`; ohne Papierparameter bleibt es ein
vollständiges digitales PDF. Ungültige oder mehrfache Papierparameter werden
abgewiesen. Firmen-/Rollenprüfung bleibt unverändert.

Digitales Papier enthält Firmenkopf und Fuß. Eigenes vorgedrucktes Briefpapier
unterdrückt diese Elemente und reserviert standardmäßig 42 mm auf der ersten Seite,
20 mm auf Folgeseiten sowie den üblichen Fußbereich. Ein kurzer Hochformat-Beleg mit
drei Beispielpositionen passt auf eine Seite. Querformat und große Briefpapierflächen
können zusätzliche Seiten benötigen; Inhalte werden nicht verkleinert oder gekürzt.
Individuelle Arbeitszettel-Randwerte/Textvorlagen sind noch kein eigener Eintrag in
der zentralen Belegvorlagenverwaltung.

Bei neuen Kundenbestätigungen werden Firmenlogo, Farbe, Website und Fußtext mit dem
Ausstellerstand gespeichert. Bereits vorhandene bestätigte Aussteller-Snapshots
werden nicht mit heutigen Firmeneinstellungen angereichert. Es wird kein externes
Logo geladen; nur eingebettete PNG/JPEG-Daten werden verwendet. Beschädigte optionale
Unterschriftsbilder erhalten einen sichtbaren Hinweis statt einer erfundenen Darstellung.
Bestätigungszeiten werden explizit in Europe/Berlin dargestellt.

## Nachweis vom 08.10.2026

- Frontend: 138 Suiten / 991 Tests bestanden; Typecheck bestanden.
- Backend: Rechnung/Arbeitszettel 75, Angebot 47, Lieferschein 12 Tests bestanden.
- TypeScript-Prüfung der drei betroffenen Dienste und Common-Build bestanden.
- Arbeitszettel: 23 PDFs / 45 Seiten geprüft, mit beiden A4-Ausrichtungen,
  digitalem/Briefpapier-Druck, Entwurf, synthetischer Unterschrift, gültigem Logo,
  beschädigtem Bild sowie langen Leistungstexten, Namen, Mengen und Vorbehalten.
- Weitere native PDF-Regressionsprüfungen: 21 kaufmännische PDFs / 46 Seiten und
  16 Feldbeleg-PDFs / 38 Seiten bestanden. Überschrift/Langtext, Mengen, gespeicherte
  Summen, Zweistellenpreise, Druckgrenzen und Seitenzähler bleiben erhalten.
- Aktuelle Muster und repräsentative Fortsetzungsseiten mit Poppler gerendert und
  visuell geprüft; unter anderem einseitiger Druckentwurf und digitale Unterschrift.

Die Wiederholung des echten JWT-/Gateway-Tests wurde versucht, ist aber bereits vor
der Testdatenbank-Anlage gescheitert: Docker Desktop / die lokale Linux-Engine läuft
derzeit nicht. Deshalb keine neue Aussage über einen bestandenen API-/Datenbank-
Integrationslauf oder ein neu gepacktes Windows-Programm. Der vorhandene Laborlauf
ist um Papierparameter, Aussteller-CI-Snapshot und unveränderte Freigaben erweitert
und kann nach dem Start der lokalen Dienste wiederholt werden:

```powershell
pnpm --dir backend run test:field-documents-gateway
```

Die eigene Mustererzeugung benötigt keine Datenbank:

```powershell
pnpm --dir backend --filter @bauplan/common build
pnpm --dir backend --filter invoice-service exec tsx scripts/generate-work-sheet-pdf-qa.ts
python scripts/verify-work-sheet-layout-pdfs.py
```

Offen bleiben die echte Server-Abnahme, ein neues isoliertes Windows-Paket und dessen
Druck-/Handy-Abnahme, reale anonymisierte Firmenbelege, individuelle Arbeitszettel-
Vorlagen sowie die vollständige Angleichung der älteren lokalen JS-PDF-Druckwege und
Bestellbelege. Angebotsbearbeitung und prozentuale Zuschläge/Nachlässe aus der Notiz
sind ein separates [Folgepaket mit eigenem Abnahmestand](QUOTE_DRAFT_EDITING.md);
die PDF-Gestaltung hat sie nicht nebenbei eingeführt.
