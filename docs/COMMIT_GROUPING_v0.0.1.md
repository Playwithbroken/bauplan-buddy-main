# Historischer Commit-Gruppierungsplan

Diese Datei behaelt ihren historischen Namen `COMMIT_GROUPING_v0.0.1.md`, ist
aber nur noch eine Orientierung fuer aeltere Verweise. Das aktive lokale
Windows/Electron-Beta-Ziel ist `0.0.2-beta.17`.

Primaere aktuelle Dokumente:

- `docs/DESKTOP_BETA_STATUS.md`
- `docs/RELEASE_0.0.2-beta.17.md`
- `docs/DESKTOP_BETA_MANUAL_QA.md`
- `docs/DESKTOP_RELEASE_PIPELINE.md`
- `docs/COMPLIANCE_AND_BANKING_ROADMAP.md`

`docs/RELEASE_v0.0.1_CHECKLIST.md` bleibt nur als historisch benannte lokale
Beta-Checkliste erhalten.

## Aktueller Beta-Changeset

Der aktuell vorbereitete Beta-Patch bleibt bewusst eng begrenzt. Er umfasst nur
Desktop-Beta-Copy, Drucklayout/Logo, lokale Export-/Backup-/Supportbericht-
Hygiene, Smoke-Tests, Security-/Audit-Haertung, Release-Doku,
Desktop-Smoke-Haertung, Preload-Quarantaene sowie das lokale
Bundle-Budget-Gate.

Stand 08.07.2026:

- `npm run changeset:beta:list` listet 78 dokumentierte Beta-Dateien.
- `npm run changeset:beta:worktree` meldet weiterhin fremde/unabhaengige Dirty-
  Dateien ausserhalb dieses Changesets; diese bleiben unberuehrt.
- `npm run quality:desktop-beta:installer` laeuft nach dem konservativen
  Security-Override, Desktop-/Build-Update, den Backup-/Restore-Haertungen und
  dem lokalen Installer-Smoke gruen.
- Der GitHub-Haupt-CI-Workflow prueft jetzt denselben Beta-Scope-,
  Artefakt-Hygiene-, Changeset-, Security- und Test-Inventar-Rahmen wie das
  lokale Beta-Gate, bevor Build, Bundle-Check und Playwright-Smoke laufen.
- Aktuelles lokales Installer-Artefakt:
  `120014740` Bytes,
  SHA256 `1F1FE43DDBAB787A260840FEFC9B4D96529A8EDB19D9B3E9E95496E72DEB80A0`,
  Release-Date `2026-07-08T13:29:44.664Z`.

Geplanter Umfang vor einem expliziten `committen`:

- `README.md`
- `.gitignore`
- `.gitattributes`
- `.github/workflows/ci-cd.yml`
- `.github/workflows/desktop-release.yml`
- `.github/workflows/security.yml`
- `electron/main.cjs`
- `electron/preload.cjs`
- `electron/security.cjs`
- `jest.config.cjs`
- `package.json`
- `package-lock.json`
- `docs/COMMIT_GROUPING_v0.0.1.md`
- `docs/COMPLIANCE_AND_BANKING_ROADMAP.md`
- `docs/DESKTOP_BETA_IMPORT_GRAPH.md`
- `docs/DESKTOP_BETA_MANUAL_QA.md`
- `docs/DESKTOP_BETA_STATUS.md`
- `docs/DESKTOP_RELEASE_PIPELINE.md`
- `docs/RELEASE_0.0.2-beta.17.md`
- `docs/RELEASE_v0.0.1_CHECKLIST.md`
- `e2e/beta-smoke.spec.ts`
- `index.html`
- `public/manifest.json`
- `scripts/check-artifact-hygiene.cjs`
- `scripts/check-beta-bundle-size.cjs`
- `scripts/check-beta-changeset.cjs`
- `scripts/check-desktop-beta-scope.cjs`
- `scripts/check-beta-release-docs.cjs`
- `scripts/check-security-audit.cjs`
- `scripts/check-runtime.cjs`
- `scripts/check-test-inventory.cjs`
- `scripts/smoke-desktop-installer.cjs`
- `scripts/verify-desktop-release.cjs`
- `src/app-capabilities.test.ts`
- `src/WebApp.tsx`
- `src/beta-smoke.test.ts`
- `src/components/AppointmentDialog.tsx`
- `src/components/AppSidebar.tsx`
- `src/components/GlobalCommandMenu.tsx`
- `src/components/GlobalShortcutListener.tsx`
- `src/components/ProtectedRoute.tsx`
- `src/components/layout/QuickActionsMenu.tsx`
- `src/components/mobile/MobileMenu.tsx`
- `src/components/mobile/MobileSearchDialog.tsx`
- `src/components/SearchBar.tsx`
- `src/components/search-form.tsx`
- `src/components/search/GlobalSearch.tsx`
- `src/components/search/GlobalSearchModal.tsx`
- `src/components/settings/SettingsDialog.tsx`
- `src/contexts/AuthContext.tsx`
- `src/contexts/LanguageContext.tsx`
- `src/desktop/DesktopBootstrapApp.tsx`
- `src/electron-security.test.ts`
- `src/hooks/useAppointments.ts`
- `src/components/settings/DesktopUpdaterPanel.tsx`
- `src/components/ui/CommandBar.tsx`
- `src/components/ui/command.tsx`
- `src/components/ui/dialog.tsx`
- `src/components/ui/dialog-frame.tsx`
- `src/components/ui/DraggableDialog.tsx`
- `src/components/ui/keyboard-shortcuts-panel.tsx`
- `src/components/ui/sidebar.tsx`
- `src/components/ui/switch.tsx`
- `src/components/ui/theme-import-dialog.tsx`
- `src/pages/LoginPage.tsx`
- `src/services/appointmentAPI.ts`
- `src/services/appointmentService.ts`
- `src/services/enhancedInvoiceService.ts`
- `src/services/keyboardShortcutService.ts`
- `src/services/performanceOptimizationService.ts`
- `src/services/searchService.ts`
- `src/types/appointment.ts`
- `src/utils/appCapabilities.ts`
- `src/utils/env.ts`
- `src/utils/errorHandling.ts`
- `src/utils/routePreloader.ts`
- `src/vite-env.d.ts`
- `vite.config.ts`

Nicht Teil dieses Changesets:

- generierte lokale Ausgaben in `dist/`
- generierte Release-Artefakte in `release/`
- Playwright-Ausgaben in `playwright-report/`, `playwright-beta-report/`,
  `.playwright-mcp/`, `test-results/` und `test-results-beta/`
- historische Coverage-Ausgaben
- geloeschte Alt-/Backup-Dateien wie `src/App.tsx.backup`,
  `IntegrationSettingsDialog-DESKTOP-GCVHI5O.tsx`,
  `TemplateUploadDialog-DESKTOP-GCVHI5O.tsx` und `src/pages/Projects.clean.tsx`;
  diese bleiben ein eigener Cleanup-Commit
- fremde oder unabhaengige Dirty-Worktree-Dateien ausserhalb der Liste oben

## Empfohlenes Vorgehen Vor Commit

Vor einem spaeteren Commit nur nach ausdruecklichem Befehl `committen`:

```bash
npm run quality:beta
npm run changeset:beta
npm run changeset:beta:worktree
npm run changeset:beta:foreign
npm run changeset:beta:list
npm run changeset:beta:diff
```

`npm run changeset:beta:worktree` prueft den gesamten Dirty-Worktree und darf
rot sein, solange bewusst fremde oder unabhaengige Dateien ausserhalb dieses
Beta-Changesets offen bleiben. Das Commit-Gate bleibt `npm run
changeset:beta`, weil es nur die tatsaechlich gestagten Dateien blockiert.
`npm run changeset:beta:list` gibt die dirty Beta-Dateien aus, die laut Guard
zum dokumentierten Changeset gehoeren, staged aber nichts.
`npm run changeset:beta:foreign` gibt die fremden Dirty-Dateien gruppiert aus,
ohne rot zu laufen und ohne Dateien zu veraendern. Das ist die Sortierhilfe
fuer den separaten Cleanup-Block. Der Report zeigt Git-Statuskennzeichen; am
07.07.2026 sind es 105 geaenderte, 54 ungetrackte und 4 bereits geloeschte
Fremddateien. Seit 17.06.2026 trennt der Report zusaetzlich
Navigation/Suche, Modul-State-Hooks, alte Kernseiten (`old-core-page`),
eindeutig ausgeblendete Komponenten (`component-alt`) und gemeinsame
UI-Komponenten. Seit 17.06.2026 werden ausserdem Bootstrap-Fallback,
gemeinsame Context-Dateien und gemeinsame Type-Reexports separat ausgewiesen,
damit der Page-/Component-Cleanup nicht mit Legacy-, Service- oder
Release-Arbeit vermischt wird. Die vier geloeschten Alt-/Backup-Dateien
laufen gemeinsam unter `temp-backup`; ein generischer `page`-Rest bleibt nicht
mehr uebrig. Die produktnaehe `component`-Restgruppe ist leer.
`FilterPresetManager` und `RecurrenceEditDialog` laufen
nun unter `component-alt`, weil sie nur an alten Kalender-/Projekt-Altpfaden
haengen. `ProtectedRoute` ist wegen des sichtbaren Desktop-Beta-Einstiegs Teil
des dokumentierten Beta-Changesets; `AppointmentDialog` und die Termin-Services
sind wegen der entkoppelten `AppointmentFormData`-Typen ebenfalls Teil dieses
Changesets.
`npm run changeset:beta:diff` fuehrt `git diff --check` nur fuer die
dokumentierten Beta-Dateien aus. Der volle `git diff --check` bleibt erst nach
Bereinigung der fremden Dirty-Worktree-Dateien sinnvoll.

Falls der Installer-Kandidat final abgenommen werden soll:

```bash
npm run quality:desktop-beta:installer
npm run release:beta:docs
```

Das Installer-Gate fuehrt `npm run release:beta:docs:update` bereits aus und
aktualisiert die Artefaktwerte in `docs/RELEASE_0.0.2-beta.17.md`,
`docs/DESKTOP_BETA_STATUS.md`, `docs/DESKTOP_BETA_MANUAL_QA.md` und
`docs/RELEASE_v0.0.1_CHECKLIST.md`. `npm run release:beta:docs` bleibt die
schnelle reine Nachpruefung gegen `release/beta.yml` und `Get-FileHash`.

## Commit-Vorschlag

Wenn der Benutzer ausdruecklich `committen` sagt, waere fuer diesen
zusammenhaengenden Beta-Patch ein passender Commit:

```bash
git commit -m "stabilize(beta): harden desktop release gates"
```

Kein automatisches Staging, kein Commit und kein Push ohne diesen expliziten
Befehl.
