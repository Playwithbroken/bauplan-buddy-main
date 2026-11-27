# Desktop-Release-Pipeline

Fuer die lokale Windows/Electron-Beta (`0.0.2-beta.17`) zuerst
[Produktumfang](BETA_PRODUCT_SCOPE.md), [Quellcode-Pruefstand](BETA_TEST_GATE.md)
und die Einordnung in der [Dokumentation](README.md) nutzen. Dieses Dokument
beschreibt den Desktop-Release-Workflow fuer Tag- und manuelles Publishing;
die vorhandene Anleitung ist keine Veroeffentlichungsfreigabe.

[Paketnotizen](RELEASE_0.0.2-beta.17.md),
[Desktop-Status](DESKTOP_BETA_STATUS.md),
[manuelle QA](DESKTOP_BETA_MANUAL_QA.md) und die
[historische Checkliste](RELEASE_v0.0.1_CHECKLIST.md) enthalten datierte
Nachweise und markierte Beobachtungen des vorhandenen Installers.
Sie ersetzen keine Abnahme spaeterer Quellcodeaenderungen.

Dieses Projekt enthaelt einen eigenen GitHub-Actions-Workflow fuer
Electron-Desktop-Releases:

- Workflow-Datei: `.github/workflows/desktop-release.yml`
- Ausloeser:
  - Push von Tags wie `v1.2.3`
  - Manueller Start (`workflow_dispatch`) standardmaessig ohne Publishing
  - ein manueller Publish-Lauf verlangt zusaetzlich einen bereits vorhandenen
    Tag `vX.Y.Z`, der exakt zur Version in `package.json` passt

## Ablauf Im Workflow

1. Lokales Desktop-Beta-Quality-Gate ausfuehren:
   - `npm run quality:beta`
   - der Windows-CI-Runner bereitet davor die gemeinsame gepinnte Java-, KoSIT-
     und Mustang-Runtime mit `npm run prepare:einvoice-validator` aus vier
     größen- und SHA-256-geprüften offiziellen Artefakten vor
2. Web-App bauen (`npm run build`)
3. Desktop-Artefakte bauen fuer:
   - Windows (`nsis` -> `.exe`)
   - macOS (`dmg` -> `.dmg` und `.zip`)
   - manuelle Windows-Laeufe ohne Publish nutzen denselben lokalen unsigned
     Beta-Pfad wie `npm run build:desktop:win:unsigned`
4. Release-Smoke-Pruefungen ausfuehren:
   - `node scripts/verify-desktop-release.cjs --platform=win|mac --dir=release`
   - fuer manuelle Windows-Laeufe ohne Publish:
     `npm run verify:desktop-release:win:unsigned`
5. Release-Preflight-Pruefungen ausfuehren:
   - `node scripts/desktop-release-preflight.cjs --platform=win|mac --publish=true|false --tag=vX.Y.Z`
6. Artefakte in GitHub Releases veroeffentlichen, wenn:
   - der Workflow durch Tag-Push ausgeloest wurde, oder
   - der manuelle Lauf mit `publish=true` und einem expliziten,
     versionsgleichen `release_tag` gestartet wurde

Der Workflow checkt fuer Publish-Laeufe genau diesen Tag aus. Electron Builder
erzeugt die signierten Artefakte mit `--publish never`; die einzige
Veroeffentlichungsstufe ist danach der gepruefte GitHub-Release-Schritt. So
kann kein Branch-Stand unter einem automatisch erfundenen `manual-*`-Tag
veroeffentlicht werden.

## Erforderliche Secrets

Minimum:

- `GITHUB_TOKEN` (wird von GitHub Actions automatisch bereitgestellt)

Verpflichtend fuer jeden Publish-Lauf:

- `CSC_LINK`
- `CSC_KEY_PASSWORD`
- `WINDOWS_SIGNING_CERT_SHA256` fuer Windows; exakt 64 hexadezimale Zeichen
  des SHA-256-Zertifikatfingerabdrucks
- `APPLE_ID`
- `APPLE_APP_SPECIFIC_PASSWORD`
- `APPLE_TEAM_ID`

Fehlende Signing-/Notarisierungs-Secrets blockieren jeden Publish-Lauf, auch
bei Beta- und manuellen Releases. Ausschliesslich lokale oder CI-Dry-Runs mit
`publish=false` duerfen bewusst unsigned Artefakte erzeugen.
Der Windows-Publish-Build setzt zusaetzlich Electron Builders
`forceCodeSigning=true`; damit kann auch eine fehlerhafte Secret-Zuordnung
keinen unsigned Installer erzeugen.

Die App verweist fuer spaetere automatische Updates weiterhin auf
`https://updates.bauplanbuddy.com/desktop`. Der Workflow laedt derzeit nur in
das versionsgebundene GitHub Release hoch. Eine separate, atomare Spiegelung
von Installer, Blockmap und Kanaldatei auf den generischen Update-Server ist
noch nicht eingerichtet; automatische Produktupdates bleiben bis zu diesem
Deployment-Schritt deaktiviert.

## Lokaler Smoke-Check

Fuer den aktuellen Windows-Beta-Release-Kandidaten das vollstaendige
Beta-Installer-Gate bevorzugen:

```bash
npm run quality:desktop-beta:installer
```

Dieses Gate fuehrt Runtime-Preflight, TypeScript, Lint, Desktop-Beta-Scope-Check,
Beta-Changeset-Check fuer gestagte Dateien, Beta-Changeset-Diff-Check,
Artefakt-Hygiene-Guard (`npm run artifact:hygiene`), Security-Audit mit
harter Blockade fuer High/Critical und nicht dokumentierte
Moderate-Findings, Test-Inventar-Guard (`npm run test:inventory`), Jest,
Playwright-Beta-Smoke, Vite-Build,
Bundle-Groessenpruefung, Desktop-Preflight, unpacked App-Smoke,
unsigned NSIS-Installer-Build, Release-Artefaktpruefung inklusive
Windows-VersionInfo und `NotSigned`-Status, einen Smoke-Test der installierten
App und die Aktualisierung mit anschliessendem Abgleich der
Release-Doku-Artefaktwerte aus.

Lokal und in CI wird fuer die Beta Node `>=22 <23` mit npm `>=11 <12`
erwartet; die GitHub-Workflows verwenden Node 22.
Der Haupt-CI-Workflow prueft zusaetzlich denselben Desktop-Beta-Scope,
Artefakt-Hygiene-, Changeset-, Security- und Test-Inventar-Guard wie das
lokale Beta-Gate, bevor Build, Bundle-Check und Playwright-Smoke laufen.

Nach einem lokalen Desktop-Build:

```bash
npm run verify:desktop-release -- --platform=win --dir=release
npm run verify:desktop-release -- --platform=mac --dir=release
npm run release:beta:docs
```

Bei Windows-Builds prueft der Verifier den Installer, `.blockmap`, die
Updater-Metadaten (`beta.yml` oder `latest.yml`), Installer-Referenz und
Dateigroesse in diesen Metadaten. Unter Windows prueft er zusaetzlich die
VersionInfo-Felder und beim unsigned Beta-Pfad den Authenticode-Status
`NotSigned`; danach gibt er die Installer-SHA256 fuer die Release-Notizen aus.
Der Publish-Pfad verwendet dagegen `--expectSigned=true`, verlangt
`Authenticode: Valid` und vergleicht den SHA-256-Fingerabdruck des
Signaturzertifikats mit `WINDOWS_SIGNING_CERT_SHA256`. Ein anderes oder
ungueltiges Zertifikat blockiert die Veroeffentlichung. Dabei werden sowohl
der Installer als auch die gepackte Haupt-EXE geprueft, damit kein signierter
Wrapper eine unsigned Anwendung ausliefert.

Ein macOS-Publish stellt die Signing- und Notarisierungs-Secrets auch dem
eigentlichen Build bereit und erzwingt `forceCodeSigning=true`. Der Verifier
prueft das DMG mit `codesign --verify --deep --strict`, Gatekeeper ueber
`spctl`, den Notarisierungs-Staple ueber `xcrun stapler validate` und die
eingetragene `TeamIdentifier` gegen `APPLE_TEAM_ID`. Diese Pruefungen laufen
zwingend auf dem macOS-Runner und blockieren unvollstaendig signierte oder
nicht notarisierte Artefakte.
Der GitHub-Actions-No-Publish-Pfad fuer Windows spiegelt diese lokale unsigned
Beta-Abnahme, damit CI-Dry-Runs nicht mit einer abweichenden Electron-Builder-
Konfiguration laufen.
`npm run release:beta:docs` fuehrt zehn Schutztests aus und gleicht danach
Version, Dateiname, Groesse, SHA256, beide `beta.yml`-SHA512-Felder und den
Metadaten-Zeitstempel mit der tatsaechlichen Installer-Datei ab. Die vier
Release-/QA-Dokumente enthalten dafuer je einen begrenzten Block zwischen
`<!-- bauplan:artifact-observation:v1:start -->` und
`<!-- bauplan:artifact-observation:v1:end -->`.

Im vollstaendigen Installer-Gate laeuft `npm run release:beta:docs:update`
automatisch am Ende. Nur diese Beobachtungsbloecke duerfen aktualisiert
werden: Freigabestatus bleibt `NICHT FREIGEGEBEN`, historische QA-Daten,
Pruefsummen und Checklisten ausserhalb bleiben unveraendert. Alle vier
Bloecke werden vor der ersten Dateiaenderung validiert; fehlende, doppelte
oder beschaedigte Marker sowie Metadaten-/Workflow-Fehler sperren das Update.
Bei einer kuenftigen Aenderung des Metadatenschemas ist eine explizite
Anpassung erforderlich; unbekannte Felder werden nicht still akzeptiert.
Die Schreibvorgaenge sind kein transaktionaler Dateisystem-Commit.

Ein gruener Dokumentcheck ist keine neue Installation, Signaturpruefung,
Quellcode-/Paketgleichheits- oder Produktabnahme. Der Metadaten-Zeitstempel
ist kein QA-Datum. Fuer neue Funktionen bleibt ein frisches isoliertes
Paket mit eigener Abnahme erforderlich. Die Schutztests nutzen ausschliesslich
synthetische, niemals ausgefuehrte Installer-Bytes in temporaeren Testordnern.
Direkter Testbefehl: `npm.cmd run test:release-artifact-docs`.

Dass der Desktop-Release-Workflow `quality:beta`, den
unsigned Windows-Build und die unsigned Windows-Verifikation nutzt, wird in
diesem Doku-Gate ebenfalls geprueft. Dass der Haupt-CI-Workflow die
Scope-, Artefakt-, Changeset-, Security- und Test-Inventar-Gates enthaelt,
wird dort ebenfalls abgesichert.

Preflight-Pruefungen vor Tag/Release:

```bash
# Dry-Run ohne Publishing
npm run preflight:desktop-release -- --platform=win --publish=false

# Publish-faehige Pruefung, lokale Env-Variablen vorausgesetzt
npm run preflight:desktop-release -- --platform=mac --publish=true --tag=vX.Y.Z
```

## Release-Ablauf

Vor dem Windows-Artefaktbau läuft zusätzlich der gepinnte E-Rechnungs-Regressionskorpus (`pnpm --dir backend quality:einvoice-corpus:official`). Der nachgelagerte Veröffentlichungsjob benötigt erfolgreiche Builds beider Plattformen und wird damit auch bei Fehlern dieses Gates blockiert. JSON-/Markdown-Ergebnisse werden separat als `einvoice-regression-report` hochgeladen, auch bei einem fehlgeschlagenen Testlauf, sofern Berichte erzeugt wurden. Das Gate ersetzt keine vollständige fachliche Marktreifeabnahme.

1. Version in `package.json` erhoehen.
2. Commit erstellen und pushen.
3. Tag erstellen und pushen:
   - `git tag vX.Y.Z`
   - `git push origin vX.Y.Z`
4. Workflow `Desktop Release` beobachten.
5. Release-Dateien und Updater-Metadaten pruefen. Der aktuelle Beta-Kanal
   schreibt fuer Windows `beta.yml`; stabile Windows-Releases koennen
   `latest.yml` nutzen, macOS-Releases nutzen `latest-mac.yml`.
