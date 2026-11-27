# Dokumentation: hier beginnen

Diese Uebersicht trennt aktuelle Arbeitsgrundlagen, Fachreferenzen und Archiv.
Ein frueherer erfolgreicher Testlauf ist keine Freigabe des heutigen Programms.
Der gepruefte Quellcode und das vorhandene Installationspaket haben getrennte
Pruefstaende.

## Aktuelle Arbeitsgrundlagen

| Frage | Verbindlicher Einstieg |
| --- | --- |
| Wie starte und pruefe ich das Projekt? | [Projekt-README](../README.md) und die Befehle in [package.json](../package.json) |
| Welche Bereiche gehoeren zur Beta, welche Grenzen gelten? | [Geltender Produktumfang](BETA_PRODUCT_SCOPE.md#geltender-umfang) und die dort genannten Quellcode-Vertraege |
| Was wurde zuletzt wirklich geprueft? | [Aktueller Prüfstand vom 27.11.2026](BETA_TEST_GATE.md#abschlussprüfung-vom-27112026) mit seinen Prüfgrenzen; frühere Gesamtläufe bleiben darunter dokumentiert |
| Was wird jetzt Schritt für Schritt abgeschlossen? | [Verbindlicher Abschlussplan im Masterplan](MARKTREIFE_MASTERPLAN.md#verbindlicher-abschlussplan-ab-27112026); fachliche Kriterien unter [Abnahmereihenfolge](MARKTREIFE_MASTERPLAN.md#naechste-abnahmeschritte) |
| Was ist fuer den internen Firmeneinsatz fachlich zu pruefen? | [E-Rechnung, interne Nutzung und Datenschutz](FIRMENEINSATZ_E_RECHNUNG_UND_DATENSCHUTZ.md) |
| Wie werden Windows-Pakete gebaut und abgenommen? | [Desktop-Release-Ablauf](DESKTOP_RELEASE_PIPELINE.md) |
| Wie prüfe ich lokale Firmeneinrichtung und Projektplanung mit sauberem Testserver-Abschluss? | `npm run test:e2e:planning`: isolierter Entwicklungsbuild, eigener JSON-Bericht unter `playwright-report/planning/results.json`; kein Nachweis zentraler Firmenanmeldung. |
| Wie wird ein spaeterer produktiver Betrieb vorbereitet? | [Rollout-Plan](PRODUCTION_ROLLOUT_BAUPLANBUDDY.md) und [Cloudflare-Labor](../infra/cloudflare/README.md) |

Aktuelle Testzahlen werden im Pruefstand nachgesehen und nicht in jeder
Einstiegsdatei erneut gepflegt. Die Laufzeitvorgaben und ausfuehrbaren Befehle
stehen in `package.json`; alte Anleitungen setzen sie nicht ausser Kraft.
Produktumfang, Pruefstand und Masterplan beginnen mit einer kurzen aktuellen
Einordnung. Ihre vollstaendigen historischen Nachweise stehen jeweils im
aufklappbaren Verlauf; alte Erfolgsmeldungen sind dort keine neuen Freigaben.

## Fachliche Referenzen

Diese Dokumente erklaeren einzelne Vertraege. Ihr jeweiliger Betriebsmodus
und die genannten Pruefgrenzen bleiben massgeblich.

| Bereich | Referenz |
| --- | --- |
| Projekte, Rollen und Projektdetails | [Projektvertrag](PROJECT_DETAILS_CONTRACT.md) |
| Persoenliche Termine und Firmenagenda | [Firmenagenda](PERSONAL_COMPANY_AGENDA.md) |
| Material, Leistungen und Belegfolge | [Positionskatalog und Belegkette](POSITION_CATALOG_AND_DOCUMENT_CHAIN.md) |
| Kunden-Auftragsbestaetigung bis Rechnungsentwurf | [Zentrale Beleguebernahme](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md) |
| Angebotsbearbeitung und Konditionen | [Entwuerfe](QUOTE_DRAFT_EDITING.md), [Nachlaesse und Zuschlaege](GESAMTBELEG_KONDITIONEN.md) |
| Angebotsrevisionen | [Revisionen](ANGEBOTSREVISIONEN.md), [Vergleich](ANGEBOTSVERGLEICH.md), [PDF und Versandbezug](ANGEBOTSREVISION_PDF.md) |
| Bestellungen, Lieferanten-AB und Eingangsdokumente | [Lieferantendokumente](SUPPLIER_DOCUMENT_INTAKE.md) |
| Projektkosten aus Einkauf und Arbeitszeit | [Einkauf](PROJECT_PURCHASE_POSTCALCULATION.md), [Arbeitszeit](PROJECT_LABOR_POSTCALCULATION.md) |
| Geschaeftsfuehrung und Monats-/Jahresauswertung | [Management-Auswertung](MANAGEMENT_REPORTING.md) |
| Bankdateien und gepruefte Zuordnung | [Bankimport](BANK_STATEMENT_REVIEW_IMPORT.md) |
| Belegtexte, Logo und Briefpapier | [Dokumentvorlagen](DOCUMENT_TEMPLATES_AND_LETTERHEAD.md) |
| Arbeitszettel | [Arbeitszettel-Konzept](PROFESSIONELLER_ARBEITSZETTEL.md) |
| Kalkulation und Lernen aus bestaetigten Daten | [Kalkulationsplan](KALKULATION_ASSISTENT_PLAN.md), [Firmenarchiv](COMPANY_ARCHIVE_LEARNING.md) |
| Sicherung und Wiederherstellung | [Zentrale Recovery](CENTRAL_BACKUP_RECOVERY.md) |

## Technische Referenzen und Pruefvorbereitung

Die Anleitungen beschreiben Voraussetzungen und Bedienwege. Ein vorhandener
Befehl oder Infrastrukturentwurf belegt keinen laufenden oder abgenommenen Dienst.

| Bereich | Referenz |
| --- | --- |
| Backend und Datenbankbetrieb | [Backend-Einstieg](../backend/README.md), [Datenbank](backend-database.md), [Messaging und Outbox](backend-messaging.md) |
| Isolierte lokale Anmeldung und Laborjournal | [Supabase-Anmeldelabor](../backend/local-auth/README.md) |
| Fachliche Freigabevorbereitung | [Finanz- und Kalkulationsgate](PRE_RELEASE_FINANCE_CALCULATION_GATE.md), [E-Rechnungs-Korpus](../backend/quality/einvoice-corpus/README.md), [OCR-Korpus](../backend/quality/ocr-corpus/README.md) |
| Spaetere Online-Beta | [Entscheidung ohne eigene Domain](BETA_OHNE_EIGENE_DOMAIN.md), [Cloudflare-Labor](../infra/cloudflare/README.md) |
| Vorbereiteter Backup-Speicher | [AWS-Vorlage](../infra/aws/README.md) |

## Planungs- und Verlaufsjournale

Die folgenden Dateien enthalten wertvolle Entscheidungen und Nachweise,
aber auch aeltere Zwischenstaende. Alte Aufgaben oder Zahlen werden vor einer
weiteren Umsetzung mit Produktumfang, Pruefstand und Quellcode abgeglichen.
Sie sind keine zusaetzliche parallele Releasefreigabe.

- [Frueherer Masterplan und Fortschreibungen](MARKTREIFE_MASTERPLAN.md#historischer-plan-und-fortschreibungen); die aktuelle Abnahmereihenfolge steht am Anfang derselben Datei.
- [Umsetzungsjournal zu Fenstern, Dokumenten und Sitzungen](DIALOG_FENSTER_UND_ENTWUERFE.md)
- [Bestandsaudit mit Fortschreibungen](MARKTREIFE_BESTANDSAUDIT.md)
- [Kalkulation und LV: Entwicklungsplan](OFFER_LV_CALCULATION_ROADMAP.md)
- [Angebotspipeline und Kapazitaet: frueherer Stufenplan](QUOTE_PIPELINE_CAPACITY_ROADMAP.md)
- [GoBD und Bankabgleich: datierter Fachplan](COMPLIANCE_AND_BANKING_ROADMAP.md), keine fortlaufend aktualisierte Normauskunft.
- [Frueherer Import-/Scope-Graph](DESKTOP_BETA_IMPORT_GRAPH.md)
- [Commit-Zuordnung](COMMIT_GROUPING_v0.0.1.md): die exakte Dateiliste wird weiterhin automatisiert verwendet; aeltere Zahlen sind historisch.

## Historische Paket- und Abnahmeunterlagen

Diese Dateien bleiben an ihren bisherigen Pfaden, weil Werkzeuge und
Nachweise darauf verweisen. Die markierten Artefakt-Bloecke beschreiben
vorhandene Dateien; die anschliessenden alten Berichte sind keine neue Abnahme.

- [Desktop-Beta-Status](DESKTOP_BETA_STATUS.md)
- [Paketnotizen](RELEASE_0.0.2-beta.17.md)
- [Manuelle Windows-QA](DESKTOP_BETA_MANUAL_QA.md)
- [Historische Release-Checkliste](RELEASE_v0.0.1_CHECKLIST.md)
- [Renderer-Pruefungen aus September/Oktober](RELEASE_RENDERER_CHECK.md)
- [Erster lokaler Abnahmeblock vom 05.10.2026](LOCAL_BETA_ABNAHME_2026-10-05.md)
- [Windows-Laborblock vom 05.10.2026](WINDOWS_LOCAL_BETA_ABNAHME_2026-10-05.md)
- [Pilotdatenbank-Kopierprobe vom 04.10.2026](LOCAL_PILOT_COPY_REHEARSAL.md)
- [Cloudflare-Bestandsaufnahme vom 05.10.2026](CLOUDFLARE_STAGING_BESTAND.md)
- [Einkaufs-Abgleich: datierte Fachlogikpruefungen](PROCUREMENT_BATCH_REGRESSION.md)

## Historische Architektur- und Integrationsentwuerfe

Diese fruehen Entwuerfe bleiben als Entscheidungsverlauf auffindbar. Endpunkte,
SQL-Beispiele, Frameworks, Feature-Schalter und Sprintangaben koennen vom heutigen
Code abweichen. Sie geben keinen neuen Umbau oder eine Datenmigration vor.

- [Workflow-Architektur](workflow-architecture.md)
- [Workflow-API-Entwurf](workflow-api-spec.md)
- [Urspruengliches Schema und Ereignisse](backend-schema-and-events.md)
- [Frueherer Backend-Umsetzungsplan](backend-implementation-roadmap.md)
- [Frueherer Frontend-Migrationsplan](frontend-migration-plan.md)
- [Fruehere Integrationsphasen](frontend-integration-phasing.md)
- [Benachrichtigungen: frueherer Plan](roadmaps/notification-system-roadmap.md)
- [Benachrichtigungen: manuelle Pruefvorlage](smoke-tests/notification-settings-smoke.md), kein ausgefuehrtes Pruefprotokoll.

## Archiv

Zehn fruehere Leitfaeden aus dem Projektstamm liegen jetzt unter
`docs/archive/legacy-root/`. Ihre vollstaendigen Texte bleiben erhalten.
Die Kennzeichnung als Archiv ersetzt keine erneute fachliche Pruefung;
alte Befehle, empfohlene Anbieter, Ports und Testziele gelten nicht als
aktueller Auftrag oder als Freigabe.

- [Frueherer Deployment-Leitfaden](archive/legacy-root/DEPLOYMENT_GUIDE.md)
- [Fruehere Umgebungskonfiguration](archive/legacy-root/ENVIRONMENT_CONFIG.md)
- [Frueheres Testhandbuch](archive/legacy-root/TESTING_README.md)
- [Historischer Testbericht](archive/legacy-root/TESTING_SUMMARY.md)
- [Historischer Coverage-Bericht](archive/legacy-root/TEST_COVERAGE_SUMMARY.md)
- [Frueherer Filter-Testleitfaden](archive/legacy-root/FILTERING_TESTING_GUIDE.md)
- [Historische Wiederholungs-Checkliste](archive/legacy-root/VALIDATION_CHECKLIST.md)
- [Fruehere Reporting-Uebersicht](archive/legacy-root/ENHANCED_REPORTING.md)
- [Fruehere Lieferschein-Umsetzung](archive/legacy-root/DELIVERY_NOTE_FEATURE.md)
- [Fruehere Drag-and-drop-Umsetzung](archive/legacy-root/drag-and-drop-implementation-summary.md)

Der [Deployment-Hinweis im Projektstamm](../DEPLOYMENT_GUIDE.md) bleibt fuer
das alte Hilfsskript erhalten und fuehrt zu dieser Einordnung.

## Pflege ab jetzt

- Vor einer neuen Markdown-Datei eine vorhandene zustaendige Datei nutzen.
- Aktuelle Kurzfassungen am Anfang halten und Verlauf deutlich kennzeichnen.
- Teststaende im Pruefstand dokumentieren; andere Uebersichten verlinken dorthin.
- Die aktuelle Abnahmereihenfolge nur im Masterplan pflegen; Detailplaene praezisieren den Umfang, statt weitere konkurrierende Aufgabenlisten zu bilden.
- Historische Unterlagen aufbewahren, statt alte Erfolgsmeldungen als aktuelle Zusagen zu uebernehmen.
- Archivpfade und Werkzeug-Verweise bei Umordnungen erhalten oder gezielt anpassen.
