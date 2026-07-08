# Desktop-Release-Pipeline

Fuer die aktuelle lokale Windows/Electron-Beta (`0.0.2-beta.17`) zuerst diese
Dokumente nutzen:

- `docs/RELEASE_0.0.2-beta.17.md`
- `docs/DESKTOP_BETA_STATUS.md`
- `docs/DESKTOP_BETA_MANUAL_QA.md`

Die historische Datei `docs/RELEASE_v0.0.1_CHECKLIST.md` bleibt nur als
Kompatibilitaets-Checkliste fuer aeltere Verweise erhalten. Dieses Dokument
beschreibt den breiteren Desktop-Release-Workflow fuer Tag- und manuelles
Publishing.

Dieses Projekt enthaelt einen eigenen GitHub-Actions-Workflow fuer
Electron-Desktop-Releases:

- Workflow-Datei: `.github/workflows/desktop-release.yml`
- Ausloeser:
  - Push von Tags wie `v1.2.3`
  - Manueller Start (`workflow_dispatch`) mit optionalem Publish-Schalter

## Ablauf Im Workflow

1. Lokales Desktop-Beta-Quality-Gate ausfuehren:
   - `npm run quality:beta`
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
   - der manuelle Lauf mit `publish=true` gestartet wurde

## Erforderliche Secrets

Minimum:

- `GITHUB_TOKEN` (wird von GitHub Actions automatisch bereitgestellt)

Optional fuer Signing/Notarization:

- `CSC_LINK`
- `CSC_KEY_PASSWORD`
- `APPLE_ID`
- `APPLE_APP_SPECIFIC_PASSWORD`
- `APPLE_TEAM_ID`

Wenn Signing-Secrets fehlen, koennen je nach Plattform weiterhin unsigned
Artefakte erzeugt werden.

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
Der GitHub-Actions-No-Publish-Pfad fuer Windows spiegelt diese lokale unsigned
Beta-Abnahme, damit CI-Dry-Runs nicht mit einer abweichenden Electron-Builder-
Konfiguration laufen.
`npm run release:beta:docs` gleicht Groesse, SHA256 und `beta.yml`
Release-Date gegen die lokalen Beta-Dokumente ab; im vollstaendigen
Installer-Gate laeuft `npm run release:beta:docs:update` automatisch am Ende
mit, damit frisch gebaute Artefaktwerte zuerst dokumentiert und danach
validiert werden. Dass der Desktop-Release-Workflow `quality:beta`, den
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

1. Version in `package.json` erhoehen.
2. Commit erstellen und pushen.
3. Tag erstellen und pushen:
   - `git tag vX.Y.Z`
   - `git push origin vX.Y.Z`
4. Workflow `Desktop Release` beobachten.
5. Release-Dateien und Updater-Metadaten pruefen. Der aktuelle Beta-Kanal
   schreibt fuer Windows `beta.yml`; stabile Windows-Releases koennen
   `latest.yml` nutzen, macOS-Releases nutzen `latest-mac.yml`.
