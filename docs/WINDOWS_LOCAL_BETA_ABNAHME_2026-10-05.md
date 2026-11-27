# Lokale Windows-Beta: aktuelles Testpaket

> **Historischer Windows-Laborstand vom 05.10.2026.** "Aktuell" im Titel
> bezeichnet den damaligen Lauf. Spaetere Quellcodeaenderungen und der normale
> Installer sind damit nicht abgenommen. Heutiger Einstieg: [Dokumentation](README.md).

Stand: 05.10.2026. Der isolierte Windows-x64-Prüfblock für
`0.0.2-beta.17` ist bestanden. Keine Installer-, Update-, Praxis- oder
Produktionsfreigabe. Ergänzt den [ersten lokalen Prüfblock](LOCAL_BETA_ABNAHME_2026-10-05.md).

## Tatsächlich ausgeführt

| Prüfung | Ergebnis | Aussagegrenze |
| --- | --- | --- |
| Build-Schutz | 5 Node-Tests bestanden: ausschließlich lokale Einstellungen/öffentlicher Auth-Key, kein Env-Dateiimport, getrennte Ausgaben, Fehler-Exit und effektive Paketkonfiguration | Schutz des neuen Labor-Builds, keine vollständige Produktionskonfigurationsprüfung |
| Desktop-API-Proxy | 6 Tests bestanden: reale HTTP-Weiterleitung, unveränderte Uploadbytes, entfernte gefälschte Mitgliedschaft/Cookies, Herkunfts-/Methoden-/Größen-/Redirectsperren und Fehlerfälle | Lokale Testserver |
| Frontend-Typecheck | Exit 0 | Keine neue vollständige Backend-/Release-Suite |
| Frischer Windows-Build | Build und unabhängiger Paketprüfer Exit 0; Produkt-/Versionsangaben, Syntax aller 7 Desktop-Module, 4 OCR-Dateien und E-Rechnungs-Runtime geprüft | Ohne Installation oder Signierung gebaut; Java/KoSIT/Mustang-Starttests sind keine fachliche Normabnahme |
| Artefaktidentität | Alle 112 erzeugten Renderer-Dateien und alle 7 aktuellen Electron-Module bytegenau im ASAR nachgewiesen | Kein Nachweis für sämtliche Betriebsszenarien |
| Gemeinsamer Fachkern | Lieferanten-PDF/AB, Teilmengen, Quellen-/Versions-/Rollen-/Mandantensperren, Projekt-Einkaufs-Istkosten inklusive gemeinsamer Rüstkosten, Arbeitszeitkosten und persönliche Agenda bestanden; zusätzlich aktueller Chromium-Kernlauf bestanden | Fachfälle überwiegend über echte JWT-APIs; nicht alle Projekt-/Agenda-Dialoge im Windows-Fenster durchgeklickt |
| Rechnungsscan im Programm | Zwei Bild-PDFs mit echter lokaler deutscher OCR: Originalbytes/Hash erhalten, Mengenüberschreitung und kontrolliert abgesenkte Konfidenz blockiert, passende Rechnung nach UI-Bestätigung genau einmal übernommen | Synthetische Belege, kein echter Firmenkorpus oder Mailabruf |
| Lieferschein/Wareneingang im Programm | Scan, Prüfdialog und Checkbox-Bestätigung; Überlieferung, veraltete Versionen, falscher Mandant, Hashfehler und doppelte Lieferreferenzen blockiert | Synthetische Bildbelege; keine echte Lieferannahme |
| Sammellieferung im Programm | Ein Scan zwei Bestellungen zugeordnet; Rest 0/2, ungültige Auswahl verwirft die Freigabe, bestätigte Buchung erstellt eine Gruppe mit zwei Wareneingängen; Wiederholung gesperrt | Fehler der zweiten Teilbuchung absichtlich per Trigger ausschließlich in der Wegwerf-DB ausgelöst: vollständiger Rollback nachgewiesen; kein neuer paralleler Batch-Rennlauf in diesem UI-Lauf |
| Anmeldung und Neustart | In allen vier Windows-Läufen echte Anmeldung, Reload und vollständiges Schließen/Neustarten mit demselben temporären Profil bestanden; wiederhergestellter Sitzungs-Endpunkt HTTP 200 und richtige Firma | Lokaler Auth-Provider und temporäre Labordienste |

In den beobachteten Chromium-/Electron-Abläufen keine unbehandelten
Renderer-Ausnahmen oder Abstürze und keine vom Kontextwächter erfassten
externen Anfragen. Netzwerkantworten wurden nicht gemockt. Einzelne fehlende
Nebenendpunkte in den schmalen Fixtures erzeugen weiterhin 404; außerdem
Proxy-Deprecation-Warnungen und ECONNRESET beim absichtlichen Serverabbau.
Keine Behauptung einer vollständig fehlerfreien Konsole oder Gesamtoberfläche.

## Getrenntes Artefakt und Bereinigung

Renderer-Ausgabe: `tmp/local-auth-desktop/dist`.
Windows-Paket: `release/local-auth-desktop/win-unpacked`.
ASAR-SHA256:
`7d6d4a5ab6c099c89b66706738586eabccfd0d667ca0db53fe62455dd8bdce34`.

Der Test-Build liest keine normalen Env-Dateien; geerbte `VITE_*`-Einstellungen
werden vor dem Kindprozess entfernt und nur die lokalen Laborwerte gesetzt.
Die effektive Paketkonfiguration enthält genau eine Validator-Runtime und
ausschließlich den frischen Renderer. Veröffentlichung ist deaktiviert.

Keine normale Installation, Registry-Installation, Firmenmigration oder
Cloud-Einrichtung durchgeführt. Hashes der vorhandenen `dist/index.html` und
`release/win-unpacked/resources/app.asar` sind vor/nach dem Block identisch.
Alle vier eigenen Windows-Profile sowie die erzeugten Testkonten und
Datenbanken wurden entfernt. Separat lesend bestätigt: 0 passende
`auth_gateway_test_*`-Datenbanken, 0 Konten der verwendeten Testpräfixe,
0 `bauplan-central-test-*`-Profile und keine Listener auf 4188/4191/43877.
Die sechs vorhandenen Docker-Dienste sind weiterhin gesund.

Das zurückbehaltene Paket ist nur für den automatisierten Laborlauf vorgesehen:
Es benötigt dessen temporäre API und ist keine normale Firmeninstallation.

## Fehlstarts und Korrekturen

Der neu erstellte Helfer scheiterte zunächst mit `EBUSY` beim Kopieren.
Die effektive Inline-Konfiguration enthielt die Runtime zweimal sowie die
normale und neue Renderer-Ausgabe; vollständige Inline-Konfigurationen werden
mit der Paketkonfiguration zusammengeführt. Eine eigene Konfigurationsdatei
beseitigt diese Doppelung. Die tatsächliche aufgelöste Konfiguration ist jetzt
als Regressionstest erfasst, und der anschließende vollständige Build bestand.

Der erste Fehler wurde fälschlich mit Exit 0 gemeldet. Der Helfer beendet Fehler
jetzt sicher mit Exit 1; zusätzlich hängt der Backend-Buildbefehl den unabhängigen
Paketprüfer an. Zwischenzeitliche Diagnoseansätze mit einem internen Packager
scheiterten an Modulzyklen bzw. verschiedenen npm/pnpm-Bibliothekskopien.
Diese Ansätze und die zunächst vermutete Dateisperren-Wiederholung wurden
entfernt; keine neue Änderung an installierten Builder-Bibliotheken erforderlich.

## Wiederholen

Windows, vorhandene Projektabhängigkeiten und lokales Supabase-Labor auf
46321/46322 vorausgesetzt. Port 43877 muss frei sein. Alle UI-Läufe nacheinander
ausführen, nicht mit `--manual`, Installer- oder Produktionsmodus kombinieren.

Im Hauptverzeichnis:

- `npm run test:local-desktop-build-guards`
- `npm run test:desktop-api-proxy`
- `npm run typecheck:beta`

Im Verzeichnis `backend`:

- `pnpm run build:local-beta-desktop` (einschließlich Paketprüfung)
- `pnpm run test:local-beta-desktop-core`
- `pnpm run test:local-beta-desktop-scan`
- `pnpm run test:local-beta-desktop-delivery`
- `pnpm run test:local-beta-desktop-multi-delivery`

## Weiterhin erforderlich

Aktuelle Installer-/Update-/Signatur- und visuelle Druck-/Handy-Abnahme,
anonymisierte echte Belege/LVs mit unabhängigen Referenzkalkulationen,
fachliche/steuerliche Musterfreigaben, mehrwöchiger Firmenpilot und vollständige
Anwendungs-/Auth-/Datei-Recovery. Die Anforderungen des
[Finanz-/Kalkulationsgates](PRE_RELEASE_FINANCE_CALCULATION_GATE.md) bleiben
unverändert. Online-Beta und zusätzliche Hostingkosten bleiben zurückgestellt.
