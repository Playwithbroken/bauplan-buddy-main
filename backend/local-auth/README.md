# Lokales Supabase-Anmeldelabor

> **Laboranleitung mit historischem Pruefverlauf.** Testzahlen und
> Datenbankgroessen weiter unten gehoeren zum jeweils datierten Lauf.
> Befehle stehen in [backend/package.json](../package.json); aktueller
> Quellcode-Pruefstand und Einordnung in der [Dokumentation](../../docs/README.md).

### Individueller geschützter Archivschlüssel (v2) im Labor – 01.10.2026

`test:central-backup-managed-encryption`: 11 Tests für versioniertes Format mit individuell erzeugtem Datenschlüssel, geschützter Schlüsselkopie, authentifizierten Metadaten und erlaubten Key-/Deployment-Kennungen. Drei zusätzliche Datei-/Integrationsfälle einschließlich vollem 32-MiB-Roundtrip. Insgesamt 43 Backup-/Infrastrukturtests und gezielter strikter Typecheck bestanden. `test:central-backup` erneut: erster echter Restore aus v1-Datei, zweiter aus v2-Datei mit frisch erzeugtem Leser nach Schließen des Schreibanbieters; alle 59 Tabellen/Originale/Schutzregeln erhalten. Eigene Testdatenbanken und Ablagen entfernt. Anbieter ist ausschließlich `central-backup-key-provider.fixture.ts` (synthetisch, In-Memory), kein AWS KMS oder externer Schlüsselspeicher. Alter und neuer Formatweg bleiben ausdrücklich getrennt; keine automatische Migration. Produktive Schlüsselverwaltung, unabhängige Kryptoprüfung/Standardentscheidung und Cloud-Anbindung offen. Details: `docs/CENTRAL_BACKUP_RECOVERY.md`.

### Gespeicherte Backups authentifiziert geprüft – 01.10.2026

`test:central-backup-verification` ergänzt fünf Tests für den internen Baustein `verifyBackupDirectory(directory, key)`. Archivkandidaten werden tatsächlich per AES-256-GCM geprüft; falscher Schlüssel/Manipulation/Formatfehler abgewiesen, andere Einträge nicht geöffnet. Kein Schlüssel/Inhalt im Bericht, keine SQL-Ausführung oder Dateilöschung, maximal 100 Kandidaten. Ein authentifiziertes Envelope ist kein Restore-Nachweis. Insgesamt 20 Backup-Bausteintests und gezielter strikter Typecheck bestanden. `test:central-backup` erneut mit echter Datei-Authentifizierung und danach zwei separaten SQL-Restores (59 Tabellen) bestanden; eigene Datenbanken/Testablagen entfernt. Produktive Schlüsselbeschaffung und UI-/Dienstanbindung weiterhin offen. Die Bestands-CLI bleibt schlüssellos. Details: `docs/CENTRAL_BACKUP_RECOVERY.md`.

### Lesende Backup-Bestandsprüfung – 01.10.2026

Neu: `pnpm --dir backend backup:inspect --directory "C:\Backups\BauplanBuddy"` (expliziten Pfad anpassen). Prüft ausschließlich Metadaten, löscht/entschlüsselt nichts und verfolgt keine Eintragsverknüpfungen/Unterordner. Archivkandidaten sind nicht authentifiziert; alte Zwischen-Dateien sind nicht automatisch löschbar. Exitcode 0 = unauffälliger Bestand mit Kandidat, 2 = Bedienerprüfung einschließlich leerem Verzeichnis, 1 = Aufruf-/E/A-/Grenzfehler. Grenze 1000 Einträge. Ausgabe mit Dateinamen nur berechtigten Bedienern zeigen. Fünf neue Tests, insgesamt 15 Tests und gezielter strikter Typecheck bestanden. Testablagen entfernt. Keine UI-/Produktionsanbindung und kein neuer SQL-Restore. Details: `docs/CENTRAL_BACKUP_RECOVERY.md`.

### Schreibabbruch vor Backup-Freigabe geprüft – 01.10.2026

Dateiablage-Testbestand auf sechs grüne Tests erweitert: ungültige Dateitypen/Größen und gezielte Beendigung eines separaten Schreibprozesses nach Datei-fsync, vor Hardlink-Veröffentlichung. Kein unvollständiges endgültiges Backup, bestehende Sicherung unverändert/lesbar; verschlüsselte Zwischen-Datei bleibt zurück und ist nicht per Restore auswählbar. Test entfernt eigene Ablage. Vier Envelope-Tests erneut grün. Kein Stromausfallnachweis, keine automatische Altdateibereinigung oder Produktionsfreigabe. SQL-Restore in diesem Schritt nicht wiederholt. Details: `docs/CENTRAL_BACKUP_RECOVERY.md`.

### Verschlüsselte Dateiablage geprüft – 01.10.2026

Neuester Stand: `pnpm --dir backend test:central-backup-store` (vier Tests), `test:central-backup-encryption` (vier Tests) und `test:central-backup` bestanden. Beide echten Restores lesen die verschlüsselte Datei aus einer eigenen temporären Ablage. Konkurrierende Schreiber überschreiben nichts; falsche Schlüssel und manipulierte Dateien werden abgewiesen. Testdatenbanken und Backupablage entfernt. Kein Produktionsbackup: geschütztes Ziel/Windows-ACLs, Schlüsselverwaltung, Zeitplan, Aufbewahrung und Abbruch-/Stromausfallnachweis fehlen; Hardlinks erforderlich, 32-MiB-Grenze. Details: `docs/CENTRAL_BACKUP_RECOVERY.md`. Frühere In-Memory-Aussagen darunter beschreiben den Vorgängerstand.

### Verschlüsselter Backup-Roundtrip – 01.10.2026

`pnpm --dir backend test:central-backup-encryption` und `pnpm --dir backend test:central-backup` bestanden: vier Format-/Manipulations-/Schlüssel-/Größentests sowie zweifacher tatsächlicher Restore des per AES-256-GCM verschlüsselten und authentifiziert entschlüsselten pg_dump-Archivs. Zufälliger Laborschlüssel ausschließlich im Speicher, keine Ausgabe/Speicherung. Datenbank- und Originalprüfung bleiben grün; Testdatenbanken entfernt. Noch kein persistiertes Fernbackup, produktive Schlüsselverwaltung oder geplanter Backupdienst. Grenze des aktuellen In-Memory-Formats: 32 MiB. Die früher beschriebene Recovery-API-Erweiterung ist im derzeitigen Workspace nicht vorhanden und wurde hier nicht erneut abgenommen. Grenzen: `docs/CENTRAL_BACKUP_RECOVERY.md`.

### Aktuelles zentrales Backup mit Originalen – 01.10.2026

`pnpm --dir backend test:central-backup` bestanden. Das neue Skript erstellt ausschließlich drei eigene `central_backup_*`-Datenbanken, deployt das aktuelle Schema und sichert 59 Tabellen per pg_dump im Arbeitsspeicher. Zweifache unabhängige Rücksicherung erhält alle Zeilen einschließlich Migrationshistorie, Binäroriginalen, Roh-E-Mails, synthetischen Prüfberichten und beleggebundenen Wareneingangs-Batches zweier Firmen. Byte-/Hash-/Größenprüfung und Schutztrigger/Firmen-FK bleiben aktiv. Verändertes Archiv und nichtleeres Ziel werden abgewiesen; tatsächlicher pg_restore eines abgeschnittenen Archivs hinterlässt keine Teiltabellen. Anschließend gültige Recovery erfolgreich. Alle drei Testdatenbanken entfernt; normale App-Datenbank unverändert.

Dies ist weder ein produktiver Backupdienst noch ein Nachweis für Auth-Provider, externe Dateiablagen, Datenbankrollen/Berechtigungen, Verschlüsselung, geplante Sicherungen oder Anwendungs-Recovery. Umfang und Freigabeschritte: `docs/CENTRAL_BACKUP_RECOVERY.md`. Keine Normprüfung durch die ausdrücklich synthetischen abgelehnten Prüfberichte.

### Lokale Sicherung und Druck im Installer – 30.09.2026

Nach `pnpm --dir backend build:local-auth-installer`: `pnpm --dir backend test:local-maintenance-installer`. Erfolgreich auf dem neu gebauten Labor-Artefakt: echte lokale Backup-Datei über nativen Electron-Download, kaputte JSON-Datei ohne Speicheränderung abweisen, geändertes Drucklayout aus Sicherung wiederherstellen und lokalen Zustand per erneutem Export vergleichen. Zentrale Bestellungen/Positionen bleiben unverändert. Vorschau ohne Desktop-Privilegien und verbundener `window.print`-Button; keine echte Druckerausgabe. Zentral erzeugte Bestell-PDFs aus der installierten Oberfläche im Hoch-/Querformat heruntergeladen, je eine A4-Seite und visuell geprüft. Temporäre Installation, Konto, Laufprofil und Testdatenbank entfernt.

Dies bestätigt ausschließlich den lokalen Backup-/Restore-Ablauf mit synthetischem Zustand, kein vollständiges Backup zentraler Firmendaten, finalisierter Rechnungsarchive oder verlinkter Dateien. QA-Dateien unter `output/pdf/installed-maintenance`; nicht veröffentlichen. Historische Installer-Hashes in den folgenden Abschnitten sind durch den jüngsten Stand in `docs/RELEASE_RENDERER_CHECK.md` überholt.

### Installierte Windows-App – 30.09.2026

Vom Repository-Hauptverzeichnis: `pnpm --dir backend build:local-auth-installer`, dann `node scripts/verify-desktop-release.cjs --platform=win --dir=release/local-auth-installer --expectUnsigned=true` und zusätzlich `--allowUnpacked=true` statt `--expectUnsigned=true`. Anschließend `pnpm --dir backend test:local-delivery-installer` oder `pnpm --dir backend test:local-scan-installer`.

Beide fachlichen Abläufe gegen die tatsächlich installierte EXE bestanden: Lieferschein-OCR und bestätigte Wareneingangsbuchung einschließlich Sicherheitssperren; Rechnungsscan mit Liefermengen-/Konfidenzsperre und bestätigter passender Übernahme. Beide Läufe prüfen zentrale Sitzungswiederherstellung nach Programmneustart und erfolgreiche Deinstallation. Keine API-Antworten simuliert. Ausschließlich lokale Testkonten, separat migrierte Wegwerf-Datenbank und temporäre Installation/Testprofil. Alle laufbezogenen Testdaten wieder entfernt.

Das unsignierte Artefakt liegt ausschließlich unter `release/local-auth-installer` und ist nicht veröffentlichbar; der reguläre Installer bleibt unverändert. Eine vorhandene normale Installation verhindert den Test. Bei unterbrochener Installation oder nicht bestätigter Deinstallation bleibt der eigene Testordner erhalten und der Lauf schlägt fehl. Synthetische saubere Scanbilder, gezielter Worker-Aufruf, fehlende Nebenservices und ECONNRESET-Nachrichten beim absichtlichen Gateway-Abbau begrenzen die Aussage. Kein Produktions-/Mail-/Virenscanner-/Backup-/Druck-/Update-Nachweis.

Eigenes CLI-Projekt `bauplan-auth-test`, getrennt von den vorhandenen Backend-Containern und vom entfernten Supabase-Projekt. Keine Projektverknüpfung (`link`), kein Push/Pull und keine Übernahme der bestehenden `.env`-Dateien.

### Sammelbuchungs-Migrationsprobe – 28.09.2026

Erweiterung 29.09.2026: `pnpm --dir backend test:goods-receipt-upgrade` prüft denselben Backup-Ablauf mit echten Prisma-Deploys statt direkter SQL-Ausführung. Temporäre Kopien der Vorgängermigrationen erzeugen 36 echte Historieneinträge. Nach Restore: vorhandene Deploy-Vorprüfung, aktuelle 37 Migrationen samt Prüfsummen, unveränderter zweiter Deploy sowie Leseprüfung mit aktuellem generierten Prisma-Client. Erfolgreich ausgeführt; temporäre Dateien/Datenbanken entfernt. Der Client muss zuvor generiert sein (`pnpm --dir backend --filter @bauplan/database build`). Kein historisches Release-Artefakt, vollständiger App-Test oder produktiver Rollout.

Zusätzlicher vollständiger SQL-Schema-/Backup-Test: `pnpm --dir backend test:goods-receipt-backup`. Erzeugt ausschließlich drei neue `batch_backup_*`-Datenbanken im Labor, spielt 36 Vorgängermigrationen ein, fügt synthetische Zwei-Firmen-Daten hinzu und prüft pg_dump/pg_restore, Originalschutz, additive Migration und unabhängige Rücksicherung. Archiv ausschließlich im Arbeitsspeicher. Erfolgreich ausgeführt, alle Testdatenbanken entfernt. Dieser Test verwendet SQL direkt: Prisma-Migrationshistorie und Anwendungs-Rollback bleiben separat zu prüfen. Kein Backup echter Firmendaten.

Bei laufendem lokalen Labor: `pnpm --dir backend test:goods-receipt-batch-migration`. Verwendet ausschließlich die lokale Datenbank auf 127.0.0.1:46322, ein zufälliges Schema und eine vollständig zurückgerollte Transaktion. Keine App-Umgebungsdateien werden geladen. Die echte Migration wird auf eine fokussierte Altschema-Fixture angewendet; Feld-/Originalerhalt, Teilstruktur-Sperren und sechs Fremdschlüssel-/Eindeutigkeitsfälle sind geprüft. Erfolgreich ausgeführt; Testschema anschließend nachweislich entfernt. Kein vollständiger Altversions- oder Backup-Restore-Test und keine Migration bestehender Installationen.

Vom Repository-Hauptverzeichnis:

```text
npm run local-auth:start
npm run test:local-auth
npm run local-auth:stop
```

Die CLI ist auf 2.117.0 festgelegt. Docker Desktop muss laufen. Beim ersten Start werden Containerimages heruntergeladen. Stoppen erhält die lokalen Daten; kein `--no-backup` oder `db reset` verwenden. Die CLI kann lokale Schlüssel anzeigen: nicht in Tickets, Chat oder Git kopieren.

- API/Auth: `http://127.0.0.1:46321`
- Eigene Supabase-Datenbank: Port 46322 (bestehende App-Datenbank bleibt auf 55432)
- Lokales Testpostfach: `http://127.0.0.1:46324`
- Vorgesehener Browser-Testorigin: `http://127.0.0.1:4188`

Nur künstliche Testdaten benutzen. Das ist keine Produktionsinstallation und darf nicht öffentlich veröffentlicht werden. E-Mail-Bestätigung ist aktiviert; es ist kein externer SMTP-Provider eingerichtet. Die App wird hierdurch noch nicht auf diese Dienste umgestellt.

Der Smoke-Test liest nur den lokalen CLI-Status, prüft die feste Loopback-Adresse und den Testport, erzeugt zwei eindeutig benannte Testbenutzer und entfernt ausschließlich diese wieder. Er prüft Passwortanmeldung, bestätigte serverseitige Claims, Tokenprüfung/-erneuerung sowie die Ablehnung falscher Passwörter, ungültiger Tokens und unbestätigter E-Mail-Adressen. Er gibt weder Tokens noch Passwörter aus.

Grenzen: Kein Browser, kein Gateway-Berechtigungsabgleich mit der App-Datenbank, keine Rechnungserstellung und noch kein Durchklicken des E-Mail-Bestätigungslinks. Diese Integrationsschritte bleiben separat erforderlich.

## Lokaler Nachweis vom 25.09.2026

### Ergänzung vom 28.09.2026: Mehrbestellungs-Prüfansicht

UI-Sammelbuchung inzwischen ergänzt und mit `--delivery-multi` erfolgreich getestet: nach erneuter Zuordnungsprüfung ausdrücklich per Checkbox bestätigen und im Browser gemeinsam buchen. Erfolgsmeldung, gesperrte Auswahl nach Buchung, gemeinsame Originalverknüpfung und genau zwei Teil-Wareneingänge geprüft. Die API-Rollback-Fälle laufen weiterhin davor. Konkurrenzmodus separat: `pnpm --dir backend exec tsx scripts/test-local-auth-gateway.ts --delivery-multi --batch-race`. Die folgende Beschreibung der früher noch gesperrten UI ist historisch; ohne angewendete GoodsReceiptBatch-Migration bleibt der Button auch jetzt deaktiviert.

Sammelbuchungs-API zusätzlich getestet: Der `--delivery-multi`-Lauf migriert die neue GoodsReceiptBatch-Struktur ausschließlich in seine frische Wegwerf-Datenbank. Nach der Browservorschau folgen explizite API-Bestätigung, Versionskonflikt, erzwungener Fehler beim zweiten Teil-Wareneingang mit vollständigem Rollback sowie zwei konkurrierende Versuche mit genau einer erfolgreichen Gruppe. Zwei Teil-Wareneingänge sind mit demselben unveränderten Original verbunden. Der Testtrigger existiert nur kurz in der Wegwerf-Datenbank und wird wieder entfernt. Migration nicht auf bestehende Firmendaten angewendet; UI-Sammelbuchung weiterhin nicht freigeschaltet.

Neuer Modus `--delivery-multi`, Paketbefehl `pnpm --dir backend test:local-delivery-multi`. Direkter tsx-Lauf bestanden: Browserupload eines synthetischen gemeinsamen Lieferscheins, reale OCR, ausdrückliche Zuordnung zweier Positionen zu zwei Bestellungen, geprüfte Restmengen null/zwei. Falsche Auswahl verwirft den Erfolg, ein veralteter Hash wird abgewiesen. Keine Buchung oder Mengenänderung; Original bleibt unverändert. Testdaten entfernt. Gemeinsame Buchung weiterhin gesperrt, nur Vorschau und Zuordnungsprüfung verfügbar.

### Ergänzung vom 28.09.2026: bestätigte Wareneingangsbuchung

Zusätzlicher `--delivery`-Nachweis bestanden: Ein bereits im Browser übernommener Lieferschein lässt sich auch auf einer anderen Bestellung nicht nochmals manuell buchen (normalisierte Nummer, gleicher Lieferant/Firma). Zwei gleichzeitige manuelle Buchungen derselben Nummer auf unterschiedlichen Bestellungen ergeben nur einen Erfolg. Mengen- und Beleganzahl werden in der Wegwerf-Datenbank geprüft. 177 Service-Tests und Build erfolgreich; Testdaten entfernt. Referenzlose manuelle Lieferungen und gemeinsame Lieferscheine über mehrere Bestellungen bleiben gesonderte Einschränkungen.

UI-Erweiterung ebenfalls bestanden: `--delivery` verwendet jetzt die Bestätigungscheckbox und den Button „Wareneingang verbindlich buchen“ im echten Browser. Erfolgsmeldung, Originalverknüpfung, genau eine Buchung und Versionserhöhung sind geprüft. Die API-Konkurrenzprüfung bleibt mit `pnpm --dir backend exec tsx scripts/test-local-auth-gateway.ts --delivery --delivery-race` verfügbar und wurde erneut erfolgreich ausgeführt. Sieben neue Dialogtests, Frontend-Typecheck und Backend-Build bestanden. Die frühere Aussage „UI-Buchung nicht freigeschaltet“ im folgenden historischen API-Nachweis ist damit überholt.

Der `--delivery`-Lauf prüft nach der lesenden Browseransicht nun die neue Buchungs-API mit ausdrücklicher Bestätigung. Fehlende Bestätigung, veraltete Version, abweichender Auslesehash und Überlieferung werden abgewiesen. Zwei parallele identische Buchungsversuche erzeugen genau einen Wareneingang, eine Bestellversionserhöhung und eine Verknüpfung zum unveränderten Original. Wiederholung wird gesperrt; keine Rechnung angelegt. Erfolgreich ausgeführt mit `pnpm --dir backend exec tsx scripts/test-local-auth-gateway.ts --delivery`. UI-Buchung weiterhin nicht freigeschaltet; die nachfolgenden Beschreibungen rein lesender Läufe sind historische Nachweise.

### Ergänzung vom 27.09.2026: Lieferschein-Upload und lesende API-Prüfung

Erweiterung bestanden: Der `--delivery`-Lauf öffnet jetzt nach dem Upload „Als Lieferschein prüfen“ direkt im Browser und prüft den Dialog für passende Menge und Überlieferung. Die Lieferscheinnummer und der jeweilige Prüfstatus werden angezeigt; der Dialog bietet keine Buchung an. Typecheck erfolgreich. Firmen-/Hash-Negativfälle werden weiterhin per authentifiziertem HTTP-Aufruf geprüft. Die nachfolgende Beschreibung des reinen API-Laufs bleibt als früherer Nachweis erhalten.

`pnpm --dir backend test:local-delivery-review` startet den neuen `--delivery`-Modus. Direkter tsx-Lauf bestanden: Browserupload synthetischer Lieferscheinbilder, echte lokale OCR am authentifizierten Prüfendpunkt, passende Menge und Überlieferung, Mandantentrennung und SHA-256-Sperre. Keine Wareneingänge/Rechnungen werden gebucht; Belegdaten und bereits erhaltene Mengen bleiben unverändert. Negative Originalhash-/Firmenfälle verwenden separate künstliche Datensätze, ohne Unveränderbarkeitssperren abzuschalten. Testbenutzer und Testdatenbank werden entfernt. Die Prüfansicht ist noch nicht angebunden, der GET-Endpunkt wird nach Browserupload per authentifiziertem HTTP-Aufruf getestet.

### Ergänzung vom 27.09.2026: Bildscan im echten Browserablauf

Zusätzlicher Sicherheitsfall im `--scan`-Lauf bestanden: Die extrahierte Konfidenz wird nur in der Wegwerf-Datenbank vorübergehend auf 0,4 gesetzt. Trotz passender Rechnungsdaten zeigen Browser und API die neue OCR-Sperre; direkte Übernahme liefert 409, ohne Rechnung anzulegen. Nach Wiederherstellung der realen Extraktion funktioniert die Übernahme. Die vorläufige Grenze 0,85 benötigt noch Kalibrierung am Lieferantenkorpus; sie ist keine Garantie für korrekte Erkennung.

Neuer Aufruf: `pnpm --dir backend test:local-scan-browser`. Direkter Lauf mit `pnpm --dir backend exec tsx scripts/test-local-auth-gateway.ts --scan` bestanden. Zwei synthetische Bild-PDFs ohne Textebene werden im Browser hochgeladen und vom produktiven Worker mit dem lokalen deutschen OCR-Modell ausgelesen. Geprüft werden OCR-Quelltyp, Lieferant, Rechnungsnummer, Rechnungs- und Fälligkeitsdatum, Bestellreferenz, Netto-/Steuer-/Bruttobetrag sowie Menge. Originalbytes und SHA-256 bleiben erhalten. Bei drei berechneten und zwei gelieferten Stück sperren Oberfläche und API die Übernahme; der passende Beleg über zwei Stück wird nach Browserbestätigung als Rechnung gespeichert.

Grenzen: sauberes, computergeneriertes Scanbild mit einer Seite, kein echter Lieferantenbeleg oder Handyfoto. Keine Aussage zur Genauigkeit bei Unschärfe, Schräglage, Handschrift oder anderen Layouts. Bestell- und Lieferdaten sind vorbereitet; kein hochgeladener Lieferschein und kein E-Mail-Eingang. Worker-Aufruf gezielt mit `runOnce()`, kein Dauerbetriebsnachweis. Die Grenzen des begrenzten Testgateways bleiben bestehen.

### Ergänzung vom 27.09.2026: PDF-Browserablauf und Liefermengensperre

Neuer wiederholbarer Lauf: `pnpm --dir backend test:local-pdf-browser`. Ausgeführt und bestanden mit `pnpm --dir backend exec tsx scripts/test-local-auth-gateway.ts --pdf`: echte Browseranmeldung, zwei synthetische Text-PDF-Uploads, unveränderte Originalbytes/SHA-256, produktiver Extraktionsworker per `runOnce()`, Prüfansicht und Bestellabgleich. Drei berechnete Stück bei zwei gelieferten werden in der Oberfläche und beim direkten authentifizierten Übernahmeversuch gesperrt (409, `document_inbox_line_match_not_safe`); dabei entsteht keine Rechnung. Der zweite Beleg über zwei Stück zu 50 Euro wird nach Browserbestätigung als genau eine Rechnung über 100 Euro netto gespeichert und mit dem Original verknüpft.

Grenzen: digitales Text-PDF, noch kein Bildscan im Browser; Bestellung und Liefermenge werden in der isolierten Datenbank vorbereitet, nicht über einen Lieferschein-Upload ermittelt. Der echte Worker wird gezielt gestartet, nicht als dauerhaft laufender Dienst geprüft. Keine API-Antworten simuliert, keine echte Lieferantenrechnung, keine Produktions-Virenscannerprüfung. Die bereits genannten Grenzen des begrenzten Testgateways gelten weiter.

### Ergänzung vom 27.09.2026: Rechnung im echten Browserablauf

Erweiterter Lauf ebenfalls bestanden (`pnpm --dir backend exec tsx scripts/test-local-auth-gateway.ts --invoice`): Freigabe per Browser speichert Status, Freigabeperson und Zeitpunkt. Für MANAGER fehlt die Zahlungsmarkierung; ein direkter authentifizierter Zahlungsstatus-Aufruf wird mit 403 abgewiesen. Nur der frisch erzeugte lokale Testbenutzer wird anschließend in Auth und Testdatenbank auf ADMIN gesetzt. Eine absichtlich ausschließlich in der Wegwerf-Datenbank erzeugte Betragsabweichung blockiert die Browser-Zahlungsmarkierung mit 409 (`invoice_match_unreliable`); Status, Version und Zahlungszeitpunkt bleiben unverändert. Nach Korrektur und Neuladen gelingt die Markierung, einschließlich Zahlungsstatus, Person, Zeitpunkt und genau einer Versionserhöhung. Das ist eine interne Statusänderung, keine Bankzahlung. Nach dem Lauf separat bestätigt: keine Auth-Testbenutzer und keine `auth_gateway_test_*`-Datenbanken mehr vorhanden.

`pnpm --dir backend test:local-invoice-browser` bestanden. Der Lauf enthält Anmeldung, Sitzungswiederherstellung, XML-Dateiauswahl, echten Upload durch das Gateway, KoSIT-Normprüfung, Öffnen der Prüfansicht und bestätigte Übernahme. Direkt in der isolierten Datenbank geprüft: unveränderte Originalbytes und SHA-256, akzeptierter hashgebundener Prüfnachweis, 99 Euro netto, separate Positionskorrekturen (2 Euro Rabatt / 1 Euro Zuschlag), 99 Euro Bestellzuordnung und verknüpfter Eingangsbeleg. Ein zusätzlicher authentifizierter HTTP-Übernahmeversuch über den Gateway liefert 409; es bleibt genau eine Rechnung, keine in der anderen Testfirma. Testbenutzer und Testdatenbank anschließend entfernt.

Grenzen dieses Laufs: synthetische gültige XML-Datei und vorab angelegte Bestellung mit Liefermenge. Keine echten Lieferantenbelege, kein OCR-/Mailablauf, kein Virenscanner-Produktionsnachweis und keine Bankanbindung. Der Test überspringt das Firmen-Onboarding, dessen Nebenservices im Harness fehlen. Die zuvor beschriebenen Grenzen für fehlende Nebenservices und deaktivierte Service Worker bleiben bestehen.

Windows hatte inzwischen 55291–55390 reserviert (`netsh interface ipv4 show excludedportrange protocol=tcp`). Deshalb wurde der lokale Teststack mit Datenerhalt gestoppt und auf 46320–46324 neu gestartet. Smoke-Test, Integrationstest und Konfiguration prüfen jetzt diese neuen Ports. Die bestehende App-Datenbank auf 55432 wurde nicht verändert.

Browser-Erweiterung: `pnpm --dir backend test:local-auth-browser` startet Chromium und die echte Weboberfläche auf Port 4188. Anmeldung über Formular und produktiven `/auth/session`-Endpunkt, zentrale Einkaufsansicht sowie Wiederherstellung nach Neuladen erfolgreich geprüft. Die andere Testfirma bleibt unsichtbar. Kein API-Mocking; externe Browseranfragen sind gesperrt. Ein ausschließlich für diesen Test eingerichteter Vite-Proxy `/local-auth` verbindet die Oberfläche mit lokalem Supabase, ohne die Content-Security-Policy der App zu lockern. Service Worker sind im Test deaktiviert.

Der Test deckte eine falsche Weiterleitung zur Loginseite beim Neuladen auf: Der AuthProvider startete zunächst im Offline-Modus. Die Auswahl erfolgt nun synchron vor dem ersten Sitzungscheck; der Regressionstest bleibt nach Neuladen auf der Einkaufsseite. Nicht abgenommen: Offline-Cache, andere Browser, Rechnungsübernahme, langsame/unterbrochene Auth-Verbindungen. Rechnungs- und Lieferscheindienste sind in diesem begrenzten Testgateway nicht eingebunden; deren nebenläufige UI-Anfragen können 404 liefern und werden nicht als erfolgreiche Integrationsprüfung gewertet.

Zusätzlicher Integrationstest: `pnpm --dir backend test:local-auth-gateway`. Er verwendet die echten lokalen Supabase-Tokens, die produktive Auth-Middleware, den Einkaufsproxy und den Einkaufsrouter. Eine neue zufällig benannte Datenbank im lokalen Supabase-Postgres erhält alle App-Migrationen und zwei synthetische Firmen mit unterscheidbaren Bestellungen. Die bestehende App-Datenbank wird nicht benutzt.

Bestanden: Zugriff auf ausschließlich die richtige Firma trotz gefälschter Identitätsheader; Ablehnung fehlender/ungültiger Tokens, fehlender lokaler Firmenmitgliedschaft, gesperrtem Konto, Rollenabweichung und falscher Firmenzuordnung. Nach Wiederherstellung der Mitgliedschaft ist der Zugriff wieder möglich. Der neu erzeugte Auth-Benutzer und die Testdatenbank wurden entfernt. Kein Browser- oder Rechnungsbuchungstest: Dieser Lauf schließt die Auth-/Gateway-/Datenbankverbindung, noch nicht den gesamten Browserablauf.

Stack erfolgreich gestartet. `npm run test:local-auth` bestanden: echte Anmeldung, vertrauenswürdige Rollen-/Firmenclaims, Tokenprüfung und -erneuerung sowie Ablehnung falscher Passwörter, ungültiger Tokens und unbestätigter E-Mail-Adressen. Beide im erfolgreichen Lauf erzeugten Benutzer wurden wieder entfernt. Keine entfernten Supabase-Schlüssel oder Firmenkonten verwendet. Die Dienste bleiben für die nächsten Integrationstests gestartet.

Docker veröffentlicht die Testports in dieser CLI-Konfiguration auf allen Hostinterfaces. Nur auf dem geschützten Entwicklungsrechner betreiben, nicht ins Internet weiterleiten; bei Nichtgebrauch mit dem obigen Stop-Befehl beenden.

Grundlage: [Supabase Local Development](https://supabase.com/docs/guides/local-development/cli/getting-started) und [CLI-Konfiguration](https://supabase.com/docs/guides/local-development/cli/config).

### Desktop-Laborprüfung vom 30.09.2026

`pnpm --dir backend build:local-auth-desktop` baut ein ausdrücklich nicht veröffentlichbares Windows-Testpaket mit dem lokalen öffentlichen Supabase-Schlüssel (wird nicht ausgegeben), gleicher Renderer-Origin und festen Auth-/API-Proxy-Pfaden. Anschließend `npm run verify:desktop-release:win:unpacked` und `pnpm --dir backend test:local-delivery-desktop`. Das Harness startet die echte EXE mit eigenem temporärem Profil, konfiguriert nur die lokalen Backend-Ursprünge und verwendet eine neu migrierte Wegwerf-Datenbank. Kein Produktionskonto und keine normale App-Datenbank.

Bestanden: zentrale Anmeldung, Sitzungswiederherstellung nach Reload und Programmneustart, Mandantentrennung sowie synthetischer Lieferschein-Upload, echte OCR, Bestellabgleich und bestätigte Wareneingangsbuchung. Überlieferung, veraltete Prüfstände und Doppelbuchung bleiben gesperrt. Derselbe Weblauf ebenfalls bestanden. Die üblichen Grenzen des begrenzten Testgateways und synthetischer OCR-Belege gelten weiterhin. Der alte NSIS-Installer ist dadurch nicht aktualisiert oder fachlich abgenommen; `dist` und `release/win-unpacked` sind nach diesem Build Laborkonfigurationen.
