# Lokale Beta-Abnahme: erster Prüfblock

Stand: 05.10.2026. Erste technische und synthetische Fachprüfung bestanden;
keine Gesamt-, Windows-Installer- oder Produktionsfreigabe.

## Vereinbarte Grenze

Zuerst lokal prüfen, ohne zusätzliche Hostingkosten. Online-Beta, Domain,
Access-Freigaberichtlinien und kostenpflichtige Dienste bleiben zurückgestellt,
bis die vereinbarte Abnahme bestanden ist. Das vorhandene Zero-Trust-Free-Konto
bleibt unverändert. Bestehende Firmenbestände und normale App-Konfigurationen
wurden in diesem Prüfblock nicht umgestellt oder migriert.

## In diesem Durchlauf tatsächlich bestanden

| Prüfung | Ergebnis | Aussagegrenze |
| --- | --- | --- |
| Frontend-Typecheck | `npm run typecheck:beta`, Exit 0 | Keine vollständige Backend-/Installer-Abnahme |
| Frontend-Tests | 131 Suiten, 903 Tests, alle bestanden | Konfigurierte Jest-Suite, kein vollständiger Praxiskorpus |
| Gemeinsamer lokaler Kernlauf | Neuer Befehl `test:local-beta-core`, Exit 0; zusätzlich vorher direkt wiederholt | Echte lokale JWT-Anmeldung, Gateway und migrierte Wegwerf-Datenbank; API-Fachprüfungen plus Chromium-Login/Sitzungswiederherstellung, nicht sämtliche Dialoge durchgeklickt |
| Lieferantenbelege | PDF-Bestellung und Lieferanten-AB, Abweichungen, Teilwareneingang/Restmenge, Hash-/Versions-/Rollen-/Firmen-/Konfliktsperren bestanden | Synthetische PDF-Fixtures, kein realer Mailabruf |
| Projekt-Nachkalkulation | Freigegebene Einkaufs-Istkosten einschließlich gemeinsamer Rüstkostenverteilung, ungeprüfte Kosten ausgeschlossen; Arbeitszeiten, eingefrorene interne Sätze, Storno und Tagesgrenzen bestanden | Keine vollständige Lohnabrechnung oder unabhängige Abnahme sämtlicher Angebotskalkulationen |
| Persönliche Agenda | Echte Rollen-/Firmen-/Zuordnungsprüfung und Berliner Tagesgrenze bestanden | API und Komponenten-Tests; nicht jede Agenda-Aktion im Browser bedient |
| Rechnungsscan im Browser | Echte lokale deutsche OCR, Originalbytes/Hash, Mengen- und Konfidenzsperre, ausdrücklich bestätigte passende Übernahme bestanden | Zwei synthetische Bild-PDFs, kein 200-Beleg-Firmenkorpus |
| Angebot → Kunden-AB → Rechnung | Reale Router/Datenbank, eingefrorene Referenzen/Adressen/Positionstexte, konkurrierende Nummerierung und PDF-Inhalte in Hoch-/Querformat bestanden | Vorbereitete freigegebene Angebote; Rechnungsentwurf, keine abgeschlossene Versand-/Norm-/Steuerabnahme; dieser Teil verwendet Service-Header statt JWT |
| Arbeitszettel und Lieferschein | Echte JWT-Kette Katalog → Arbeitszettel → Signatur → Leitungsbewertung → Rechnungsentwurf; bestellt 8 / geliefert 5 / Rest 3, Überlieferungs- und Preisrechtesperre bestanden | Signatur-Fixture und API-PDF-Abruf; keine reale Handyunterzeichnung, Druckerausgabe oder neue visuelle Layoutabnahme |
| Geschäftsführungszahlen und Bankbelege | Monats-/Jahres-/Vorjahreswerte, offene Posten, Belegnachweise, Korrekturen, Rollen-/Firmenabgrenzung und Quellenfehler bestanden; CSV-/Zuordnungs-/Zahlungseingangsprüfungen einschließlich Kapazitäts- und Konkurrenzfällen bestanden | Synthetische Daten, interne Zahlungseingangsbuchungen, keine Bankzahlung und kein abgeschlossener Monatsabschluss/BWA-Fachnachweis |
| Zentrales Backup/Restore | Alle 70 Tabellen samt Historie, Originalbytes und Schutzregeln zweimal unabhängig zurückgesichert; verschlüsselte v1-/v2-Dateiwege, falsche Schlüssel, Manipulation und defekte Archive geprüft | Eigene Laborschlüssel; kein produktiver Schlüsselanbieter, Zeitplan, Provider-Auth- oder externer Dateispeicher-Recovery-Nachweis |

Alle neu erzeugten Labor-Datenbanken, Testkonten und Backupablagen wurden vom
jeweiligen Harness entfernt. Anschließend separat nur lesend bestätigt:
0 passende `auth_gateway_test_*`, `customer_order_chain_*` und
`central_backup_*`-Datenbanken sowie 0 Konten der verwendeten Gateway-,
Lieferanten- und Field-Testpräfixe. Die vorhandenen Docker-Dienste laufen weiter;
die temporären Browser-/API-Server wurden geschlossen.

## Wiederholen

Voraussetzung: bestehendes lokales Supabase-Labor auf API-Port 46321 und
DB-Port 46322, installierte Projektabhängigkeiten, freier Browser-Testport 4188.
Die Skripte verwenden frische eigene Datenbanken und laden keine gehosteten
App-Env-Dateien. Nicht `--manual` oder einen Produktionsmodus ergänzen.

Im Repository-Hauptverzeichnis: `npm run typecheck:beta`, `npm test`.

Im Verzeichnis `backend`:

- `pnpm run test:local-beta-core`
- `pnpm run test:local-scan-browser`
- `pnpm run test:field-documents-gateway`
- `pnpm run test:central-backup`
- `pnpm run test:customer-order-chain` mit vorhandenem PDF-Textleser; in diesem
  erfolgreichen Lauf wurde `CUSTOMER_REFERENCE_QA_PYTHON` auf den gebündelten
  Python-Runtime mit `pdfplumber` gesetzt. Kein privater Schlüssel in dieser Variable.

Browserläufe nacheinander ausführen, da sie denselben Port verwenden.

## Fehlstarts und Grenzen des Nachweises

Ein erster kombinierter Lauf scheiterte vor Datenanlage am lokalen
Supabase-Statusaufruf. Der Fehler ließ sich anschließend nicht reproduzieren:
Kontrollabfrage, erfolgreiche Fachläufe und sechs Statusabfragen in drei
parallelen Paaren bestanden. Keine gesicherte Ursache und keine Produktkorrektur
aus diesem einmaligen Fehlstart abgeleitet.

Ein zusätzlicher Aufruf mit `node --import tsx` meldete einen Modul-Ladefehler;
der vorgesehene Projektbefehl mit dem `tsx`-CLI bestand. Der PDF-Kettenlauf mit
dem alten Git-`pdftotext` 4.00 scheiterte, mit dem gebündelten `pdfplumber`
bestand derselbe unveränderte Inhaltstest. Keine Assertions abgeschwächt.
Textauslesen ersetzt keine visuelle Layoutprüfung.

In den eng begrenzten Browser-Fixtures fehlen einzelne Nebenendpunkte bzw.
das Beispielprojekt `PRJ-001`; entsprechende 404-Antworten traten auf.
Beim absichtlichen Serverabbau kamen ECONNRESET-Meldungen vor; außerdem eine
Proxy-Deprecation-Warnung. Dieser Bericht behauptet deshalb keine vollständig
fehlerfreie Browser-Konsole oder getestete gesamte Serverlandschaft.

## Nächste Abnahmeblöcke

Fortsetzung am selben Tag: [Frisches isoliertes Windows-Testpaket](WINDOWS_LOCAL_BETA_ABNAHME_2026-10-05.md)
mit vier Electron-Läufen einschließlich echter OCR, Einzel-/Sammellieferung und
Sitzungs-Neustart bestanden. Gemeinsame Nachkalkulations-/Rollenfälle ebenfalls
bestanden; keine vollständige Windows-Gesamtabnahme.

1. Aktuelle Installer-/Update-/Signatur- und visuelle Layout-/Druck-/Handy-Abnahme
   ergänzen. Das frische nicht installierte Windows-Artefakt ist separat geprüft.
2. Reale anonymisierte Rechnungen/LVs und unabhängige Referenzkalkulationen
   nach dem [Finanz-/Kalkulationsgate](PRE_RELEASE_FINANCE_CALCULATION_GATE.md)
   prüfen; fachliche und steuerliche Musterfreigabe einholen.
3. Mehrwöchigen Firmenpilot, Last-/Fehlerfälle und vollständige
   Anwendungs-/Auth-/Datei-Wiederherstellung abnehmen. Erst dann die
   Online-Beta separat mit Zielkonfiguration, Testern und Budget freigeben.
