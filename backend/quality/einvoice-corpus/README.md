# E-Rechnungs-Prüfkorpus

Dieses Verzeichnis beschreibt den reproduzierbaren Freigabe-Gate für XRechnung, ZUGFeRD und Factur-X. Echte Rechnungen oder personenbezogene Daten gehören nicht ins Repository. Zulässig sind synthetische Fälle und öffentlich lizenzierte Referenzdateien.

## Korpus

Die Quelldateien sind in `sources.json` auf unveränderliche Git-Commits, Bytezahl und SHA-256 festgelegt. Beide Quellprojekte stehen unter Apache-2.0. Das Vorbereitungsskript lädt ausschließlich diese Quellen, prüft sie kryptografisch und erzeugt zehn nachvollziehbare XML-Negativfälle mit fehlender Rechnungsnummer.

Die erzeugte `manifest.json` verwendet relative Pfade und pseudonyme IDs. Für einen bestandenen Regressionslauf werden mindestens 30 Fälle benötigt:

- 10 UBL-XML-Dateien
- 10 CII-XML-Dateien
- 10 vollständige ZUGFeRD-/Factur-X-PDF-Dateien
- davon mindestens 10 absichtlich ungültige Grenz- oder Negativfälle

Die Sollentscheidung muss in `expectedAccepted` dokumentiert sein. Der Bericht gibt weder Dateinamen noch Rechnungsinhalte aus.

Die XML-Referenzen stammen aus der KoSIT-Testsuite; die PDF-Referenzen aus dem öffentlichen ZUGFeRD/corpus-Projekt. Der PDF-Negativfall `zugferd-invalid-reference-01` enthält eine unzulässige Kennung der elektronischen Käuferadresse. Er muss nicht nur abgelehnt werden, sondern den Mustang-Fehler `FX-SCH-A-000571` liefern (`expectedErrorCode`). Eine Warnung, ein Hinweis oder eine Ablehnung ausschließlich aus anderem Grund genügt nicht. Die PDF/A-Teilprüfung dieses Falls besteht.

Dieser kleine Korpus ist ein Regressionsschutz, keine Zertifizierung und kein vollständiger Marktreifenachweis. Reale Lieferantenvarianten, OCR, fachlicher Bestell-/Lieferabgleich und weitere steuerliche Sonderfälle benötigen zusätzliche Abnahmen.

## Ausführung

```powershell
cd backend
pnpm quality:einvoice-corpus:official
```

Die Freigabe besteht nur bei 100 Prozent korrekten Entscheidungen, 100 Prozent gültigen Hash-Nachweisen, null technischen Fehlern und einer P95-Laufzeit von höchstens 30 Sekunden.

Die Validator-Laufzeiten müssen vor dem Test gemäß `.env.example` eingerichtet sein. ZUGFeRD-/Factur-X-PDFs werden als vollständiger PDF/A-3-Container durch Mustang geprüft; UBL und CII werden mit dem KoSIT-Prüfpfad geprüft.

Der Windows-Zweig des Desktop-Release-Workflows führt diesen Korpus verpflichtend aus. Fehler verhindern den nachgelagerten Veröffentlichungsjob für beide Plattformen. Vorhandene JSON-/Markdown-Berichte werden auch bei einem fehlgeschlagenen Lauf als separates CI-Artefakt aufbewahrt.
