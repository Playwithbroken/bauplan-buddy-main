# Geschützte Angebotsrevisionen

Stand 09.10.2026. Im Quellcode umgesetzt; noch nicht in der normalen Installation
aktiviert oder gegen echte PostgreSQL-Sperren abgenommen. Keine Veröffentlichung.

Ergänzung desselben Tages: [Original-/Revisionsvergleich](ANGEBOTSVERGLEICH.md)
mit festen serverseitigen Positionszuordnungen, Änderungsübersicht und genauer
Nettodifferenz ergänzt. Ältere Revisionen ohne Zuordnung werden nicht geraten.
Die folgenden Testzahlen dokumentieren den ursprünglichen Revisionsschritt;
die Vergleichserweiterung hat einen eigenen Abnahmenachweis.

Weitere Ergänzung: [Kunden-PDFs und Versandbezug](ANGEBOTSREVISION_PDF.md)
mit Originalnummer, klaren Entwurfs-/Ersetzt-Hinweisen und unveränderten
historischen Versand-Snapshots im Quellcode umgesetzt und nativ geprüft.

## Bedienung und Grenzen

„Neue Revision“ lädt das Original frisch, verlangt einen Änderungsgrund und eine
ausdrückliche Bestätigung durch ADMIN/MANAGER. Öffnen allein schreibt nichts.
Der neue Entwurf erhält eine eigene Nummer und neue Positions-IDs. Übernommen werden
Kunde, Projektbezeichnung, Gültigkeitsdatum, Überschriften, Langtexte, Mengen,
Einzelpreise, Positions-/Gesamtbeleg-Konditionen und die gespeicherte Briefvorlage.
Das Gültigkeitsdatum wird nicht automatisch verlängert. Versandstatus, frühere
Kalkulationsbezüge, unbekannte Metadaten und Pipeline-Termine/Kapazitätszusagen
werden nicht als neue Freigabe oder Kalkulation übernommen.

Der neue Entwurf öffnet sich im bestehenden Editor. Versand, Kundenannahme, AB und
Rechnung bleiben gesonderte Schritte. Die Liste zeigt Original und Nachfolger mit
Nummern und Änderungsgrund. Mitarbeiter mit Entwurfsrechten dürfen bestehende
Revisionen öffnen, aber nicht selbst anlegen. Angebotsvolumen und zentrale Pipeline-
Übersicht zählen ersetzte Originale nicht zusätzlich.

Mit bestätigter Erstellung wird das Original sofort als ersetzt behandelt. Es bleibt
erhalten, kann aber nicht erneut angenommen, bearbeitet, versendet oder weiter-
verarbeitet werden. Der Dialog erklärt das vorab. Verknüpfungen und Revisionen sind
nicht löschbar; eine kontrollierte Rücknahme ist noch nicht umgesetzt.

Zulässig sind versendete/abgelehnte Angebote ohne Projekt oder Kunden-AB sowie
geschützte Entwürfe mit Versandhistorie, sofern kein Versand mehr läuft. Freie
Entwürfe werden direkt bearbeitet. Angenommene/konvertierte/verwendete Angebote
brauchen einen separaten Nachtragsablauf, der noch offen ist. Pro Original gibt es
höchstens einen Nachfolger; eine später selbst versendete Revision kann wiederum
einen Nachfolger erhalten.

## Technischer Schutz

`POST /quotes/:id/revisions` akzeptiert nur Originalversion, stabilen Anfrageschlüssel,
Änderungsgrund und `confirmation: CREATE_QUOTE_REVISION`. Kunde, Preise, Status und
Verknüpfungen kommen nicht vom Client. Firmen-/Benutzerkontext muss vertrauenswürdig
vom Gateway stammen; direkte Service-Header-Tests sind kein JWT-Nachweis.

Die Transaktion sperrt die mandantengebundene Originalzeile, prüft aktive Kunden,
Version und Verwendung, berechnet gespeicherte Preise erneut und erstellt Entwurf
plus Verknüpfung gemeinsam. Dezimalwerte werden exakt kopiert; verlustbehaftete
Konvertierungen und widersprüchliche Preise werden zur Prüfung zurückgewiesen.
Nummernkollisionen wiederholen die komplette Transaktion.

`QuoteRevision` hält Original-/Nachfolger-ID und -Nummer, Originalversion, Grund,
Zeitpunkt, Akteur und Anfrageschlüssel. Composite-Fremdschlüssel binden beide Belege
an dieselbe Firma und denselben Kunden. Eindeutige Indizes erzwingen lineare Ketten
und Anfrageschlüssel. Die vorbereitete additive Migration schützt Verknüpfungen vor
Änderung/Löschung und ersetzte Originale/Positionen vor Überschreiben. Auch direkte
Positionsschreibzugriffe teilen die Elternsperre.

Unklare Netzwerkantworten behalten Grund und Schlüssel im kontogetrennten Sitzungs-
entwurf. Wiederherstellen und Wiederholen erfolgen ausdrücklich; Wiederholung nutzt
dieselbe Anfrage. Doppelklick und Schließen während des Speicherns sind gesperrt.
„Zentralen Stand prüfen“ liest nur und kann einen vorhandenen Nachfolger öffnen,
ohne die Begründung zu überschreiben.

## Nachweise und Auslieferung

- TypeScript-Prüfung Frontend, Quote- und Invoice-Service erfolgreich;
  Prisma-Client aus dem erweiterten Schema erfolgreich generiert.
- 143 Frontend-Suiten / **1.041 Tests bestanden**.
- **180 Backend-Tests bestanden**: 86 Angebot, 82 Rechnung, 12 Lieferschein.
  Express-Revisionstests mit simulierten Transaktionen prüfen Originalerhalt, neue
  IDs/Nummer, Konditionen, Rollen/Mandanten, Versionskonflikte, Wiederholungen,
  gesperrte Quellen, Rückrollen und Nummernkollisionen. SQL-Tests sind statisch.
- Tatsächlicher Revisiondialog und Editorübergang in isoliertem Chromium geprüft:
  1440 × 1080 und 390 × 844, kein horizontaler Überlauf, eine explizite Schreib-
  anfrage, keine Seitenfehler, Nachlässe unverändert. Screenshots visuell geprüft.
  Nur synthetische HTTP-Antworten, keine echte Anmeldung/Firmendatenbank.
- Echte DB-Generalprobe um parallele Revisionen, Foreign Keys, Trigger und
  Revision → AB erweitert. Aufruf scheiterte bei `local-status`, vor DB-Erstellung
  oder Migration: lokale Docker-Linux-Engine nicht erreichbar.
- `dist/index.html` und `release/win-unpacked/resources/app.asar` unverändert.
  Eigener UI-Testserver Port 4197 anschließend beendet. Keine SMTP-E-Mail,
  Firmenmigration, Installation, Veröffentlichung oder Hostingkosten ausgelöst.

Die neue Migration zuerst isoliert erfolgreich abnehmen und mit den neuen Services
koordiniert ausliefern. Neue Relationsabfragen sind mit dem alten Datenbankschema
nicht kompatibel: nicht nur Frontend oder Prisma-Client in die Installation kopieren.

Offen: PostgreSQL-Konkurrenz-/Trigger-Abnahme, echte Gateway/JWT-/Windows-Tests,
Nachträge für angenommene Aufträge und kontrollierte Revisionsrücknahme. Bestehende Versand-
Snapshots werden nicht verändert. Marktreife oder Fehlerfreiheit ist nicht bewiesen.
