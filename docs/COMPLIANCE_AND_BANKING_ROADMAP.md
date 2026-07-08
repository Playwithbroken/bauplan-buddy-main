# GoBD, Rechnungspflichten und Bankabgleich

Stand: `0.0.2-beta.17`, fachliche Vorpruefung vom 24.06.2026.

Diese Datei beschreibt den Produktpfad fuer GoBD-nahe Datenfuehrung,
Rechnungspflichtangaben und automatischen Bankabgleich. Sie ist keine
Rechts- oder Steuerberatung. Vor einer produktiven Freigabe muss der Stand mit
Steuerberatung und gegebenenfalls einem Rechtsberater geprueft werden.

## Quellenstand

- BMF, GoBD-Aenderung vom 14.07.2025:
  https://www.bundesfinanzministerium.de/Content/DE/Downloads/BMF_Schreiben/Weitere_Steuerthemen/Abgabenordnung/2025-07-14-GoBD-2-aenderung.pdf
- IHK Berlin, Pflichtangaben in Rechnungen:
  https://www.ihk.de/berlin/service-und-beratung/recht-und-steuern/steuern-und-finanzen/pflichtangaben-in-rechnungen-4400732
- Deutsche Bundesbank, PSD2:
  https://www.bundesbank.de/de/aufgaben/unbarer-zahlungsverkehr/psd2/psd2-775434
- Berlin Group, NextGenPSD2/XS2A-Implementierungsrahmen:
  https://www.berlin-group.org/psd2-access-to-bank-accounts

## Aktueller Produktstand

Die Desktop-Beta ist local-first und nutzbar fuer lokale Projekte, Kunden,
Angebote, Rechnungen, Kalender, Dokumente und Einstellungen. Sie ist aber noch
nicht als GoBD-konforme Buchfuehrungs- oder Rechnungsloesung freigegeben.

Vorhandene Altansaetze wie `src/lib/gobdCompliance.ts`, DATEV-Services,
Invoice-Services und Banking-/Finanzkomponenten sind nicht automatisch Teil der
sichtbaren Desktop-Beta. Sie gelten bis zur gezielten Modulmigration als
Legacy-/Quarantaene-Code.

## GoBD-Zielbild

Fuer eine belastbare GoBD-nahe Produktbasis brauchen wir mindestens:

- unveraenderbare Belegversionen fuer steuerrelevante Dokumente,
- nachvollziehbare Aenderungs- und Zugriffshistorie,
- revisionssichere Nummernkreise fuer Rechnungen und Gutschriften,
- maschinell auswertbare Exporte fuer Pruefungen,
- klare Aufbewahrungslogik und Loeschsperren,
- dokumentierten Backup-/Restore-Prozess,
- Verfahrensdokumentation fuer lokale Desktop-Daten,
- Integritaetspruefung ueber Hashes fuer gespeicherte Belege,
- getrennte Rollen fuer normale Bearbeitung und administrative Korrekturen.

Wichtig: `localStorage` allein reicht fuer diese Anforderungen nicht als
belastbare Produktbasis. Fuer die naechste Stufe muss die Desktop-App eine
lokale, versionierte Datenbank mit Append-only-Journal fuer steuerrelevante
Vorgaenge nutzen.

## Rechnungspflichtangaben

Fuer Rechnungen ueber der Kleinbetragsgrenze muss die App die Pflichtfelder vor
finaler Ausgabe pruefen. Dazu gehoeren im Produktmodell mindestens:

- vollstaendiger Name und Anschrift des leistenden Unternehmens,
- vollstaendiger Name und Anschrift des Leistungsempfaengers,
- Steuernummer oder Umsatzsteuer-Identifikationsnummer,
- Ausstellungsdatum,
- fortlaufende eindeutige Rechnungsnummer,
- Menge und handelsuebliche Bezeichnung der Lieferung oder Art und Umfang der
  Leistung,
- Zeitpunkt der Lieferung oder sonstigen Leistung,
- Nettoentgelte nach Steuersaetzen oder Steuerbefreiungen getrennt,
- vereinbarte Minderungen wie Skonto oder Rabatt, sofern relevant,
- Steuersatz und Steuerbetrag oder Hinweis auf Steuerbefreiung,
- Hinweis `Gutschrift`, wenn es sich um eine Gutschrift handelt,
- Reverse-Charge-Hinweis, wenn der Fall zutrifft.

Fuer B2B muss ausserdem die E-Rechnungspflicht beruecksichtigt werden. Der
Produktpfad sollte deshalb nicht nur PDF erzeugen, sondern strukturierte
E-Rechnungsdaten nach EN16931 planen, z. B. XRechnung oder ZUGFeRD.

## Automatischer Bankabgleich

Automatischer Bankabgleich darf nicht als einfacher Scraper gebaut werden. Fuer
Deutschland/EU sind die regulaeren Wege:

- PSD2/XS2A ueber einen zugelassenen Kontoinformationsdienst oder eine eigene
  regulierte Anbindung,
- FinTS/HBCI dort, wo Banken es fuer den Zielumfang weiter stabil anbieten,
- EBICS eher fuer Firmenkunden-/Steuerberater-/Buchhaltungsprozesse,
- CSV-/MT940-/CAMT-Import als sicherer lokaler Beta-Zwischenschritt.

Fuer die Desktop-Beta ist der sichere erste Schritt ein manueller Import von
Bankumsatzdateien mit lokalem Abgleich. Ein echter automatischer Bankabruf
kommt erst nach Anbieterentscheidung, Consent-Flow, Token-Speicherung,
Datenschutzkonzept und Security-Review.

## Umsetzungsreihenfolge

1. Rechnungspflichtfelder und Validierung in der lokalen Rechnungserfassung
   ergaenzen.
2. Finale Rechnung von Entwurf trennen: Entwurf bearbeitbar, finalisierte
   Rechnung gesperrt, Korrektur nur ueber Storno/Gutschrift.
3. Nummernkreis-Service fuer Rechnungen und Gutschriften einfuehren.
4. Append-only-Audit-Journal fuer steuerrelevante Aktionen einfuehren.
5. PDF-Ausgabe und strukturierte Rechnungsdaten aus derselben finalisierten
   Quelle erzeugen.
6. GoBD-/Pruefexport fuer Belege, Journal, Stammdaten und Strukturinformationen
   bereitstellen.
7. Bankumsatz-Import lokal starten: CSV, MT940 oder CAMT mit Mapping-Vorschau.
8. Matching-Regeln einfuehren: Rechnungsnummer, Betrag, Kunde, Datum,
   Verwendungszweck.
9. Manuellen Abgleich mit Bestaetigung, Undo-Protokoll und Audit-Eintrag bauen.
10. Danach PSD2/FinTS/EBICS-Anbieter auswaehlen und automatischen Abruf als
    separaten Sicherheitsblock implementieren.

## Akzeptanzkriterien vor produktiver Freigabe

- Die App behauptet nirgends ungeprueft `GoBD-konform`.
- Rechnungsausgabe blockiert, wenn Pflichtangaben fehlen.
- Finalisierte Rechnungen sind unveraenderbar.
- Jede steuerrelevante Aenderung landet im Audit-Journal.
- Exportierte Pruefdaten sind maschinell lesbar und dokumentiert.
- Backup/Restore erhaelt Belege, Journal, Nummernkreise und Dokumentdateien.
- Bankzugangsdaten werden nicht direkt in der App gespeichert, solange kein
  gepruefter PSD2-/Banking-Anbieter integriert ist.
- Jeder automatische Bankabruf braucht explizite Nutzerzustimmung,
  nachvollziehbare Rechte und widerrufbare Verbindung.
