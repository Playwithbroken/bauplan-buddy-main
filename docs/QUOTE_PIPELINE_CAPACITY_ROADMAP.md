# Angebotspipeline und Kapazitätsplanung

> **Stufenplan mit historischem Verlauf.** Haken, Testzahlen und der Abschnitt
> "Empfohlener naechster Schritt" beziehen sich auf den jeweils damaligen Stand.
> Heutige Umsetzung und offene Grenzen ueber [Produktumfang](BETA_PRODUCT_SCOPE.md)
> und [Dokumentation](README.md) nachsehen; keine automatische Pilotaktivierung.

Stand: 30.07.2026

## Zielbild

Bauplan Buddy bildet den durchgängigen Ablauf von der Kalkulation bis zur
Nachkalkulation ab:

`Kalkulation → Angebot → Pipeline → Auftrag → Projektphasen → Kapazität → Nachkalkulation`

Angebote und Projekte werden nicht doppelt gepflegt. Offene Angebote blockieren
keine bestätigte Kapazität, werden aber als erwartete und maximale mögliche
Belastung sichtbar.

## Stufe 1 – Pipeline-MVP (umgesetzt)

- [x] Eigene Seite „Angebotspipeline“ in der Desktop-Navigation
- [x] Gemeinsame Datenquelle mit der bestehenden Angebotsverwaltung
- [x] Pipeline-Status mit fachlichen Vorschlagswahrscheinlichkeiten
- [x] Manuell änderbare Auftragswahrscheinlichkeit
- [x] Gewichteter Auftragswert und gewichtete Gesamtstunden
- [x] Ausführungszeitraum und Nachfasstermin
- [x] Stunden für Konstruktion, Werkstatt und Montage
- [x] Drei Szenarien: sicher, erwartet und maximal
- [x] Jahresansicht nach ISO-Kalenderwochen
- [x] Einstellbares Planungsjahr, Zielauslastung und Wochenkapazitäten
- [x] Ampelfarben für die erwartete Auslastung
- [x] Speicherung in Workspace und Datensicherung
- [x] Fachtests für Gewichtung und Wochenverteilung

Aktuelle bewusste Grenze: Die Stunden werden gleichmäßig auf die vom
Ausführungszeitraum berührten Kalenderwochen verteilt. Als „sicher“ gelten in
dieser Stufe Angebote mit Status „Auftrag erhalten“. In einer späteren Stufe
kommen die sicheren Stunden direkt aus den Projektarbeitspaketen.

## Stufe 2 – Vollständiger Angebotsprozess (umgesetzt)

- [x] Pipeline nach Status, Kalkulator, Zeitraum und Kunde filtern
- [x] Letzten Kundenkontakt und nächsten Nachfasstermin vollständig bearbeiten
- [x] Verantwortlichen Kalkulator hinterlegen
- [x] Konkurrenzsituation, Absagegrund und Bemerkungen ergänzen
- [x] Überfällige Nachfasstermine hervorheben
- [x] Bindefristen und erwartete Entscheidungsdaten überwachen
- [x] Änderungen von Wahrscheinlichkeit und Status nachvollziehbar protokollieren
- [x] Dashboard-Kachel für gewichteten Auftragseingang und fällige Nachfassaktionen

**Fertig, wenn:** Die wöchentliche Angebotsbesprechung vollständig aus der
Pipeline geführt werden kann.

## Stufe 3 – Dauerhaftes Backend-Datenmodell

- [x] Pipeline-Felder als normalisierte Backend-Daten modellieren
- [x] Kapazitätsbedarf je Angebot und Unternehmensbereich speichern
- [x] Pipeline-, Historien- und Einstellungsdaten strikt einem Mandanten zuordnen
- [x] Technische Rollenmatrix für Admin, Manager, Benutzer und Gast anwenden
- [ ] Spätere Fachrollen für Vertrieb, Kalkulation und Projektleitung im zentralen RBAC abbilden
- [x] API für Pipeline, Wahrscheinlichkeiten und Kapazitätsvorschau ergänzen
- [ ] Bestehende lokale Pipelinewerte sicher migrieren
  - [x] Versionierte, rein lesende und mandantengefilterte Vorschau
  - [x] Eindeutige Zuordnung und Schutz vor Mehrfachzuordnung
  - [x] Strikt anonymisierte Abnahmedatei und Wegwerfcluster-Probelauf
  - [ ] Gesicherten Abnahmelauf mit realer Kopie lokaler Daten durchfuehren
- [x] Optimistische Konflikterkennung über den zuletzt gelesenen Änderungsstand
- [x] Gleichzeitige Bearbeitung mit einer isolierten Testdatenbank testen
- [x] Mandantensichere Vorschau für die Übernahme lokaler Pipelinewerte
- [x] JSON-Sicherung vor der ersten Übertragung erzeugen
- [x] Nur eindeutige Zuordnungen ohne vorhandene Serverwerte automatisch übertragen
- [x] Vorgeschlagene Zuordnungen manuell bestaetigen und dauerhaft speichern
- [x] Schreibgeschützten Server-Schattenabgleich für den kontrollierten Rollout ergänzen
- [x] Revisionsgeschützten Server-Schreibadapter hinter einem expliziten Rollout-Schalter ergänzen
- [x] Server-Schreibmodus auf explizit freigegebene Pilot-Benutzer-IDs begrenzen
- [x] Datensparsames lokales Pilot-Diagnoseprotokoll mit sicherem JSON-Export ergänzen
- [x] Transparente automatische Go/No-Go-Bewertung für den Pilotzeitraum ergänzen
- [x] Versionierten Pilotzeitraum und nachvollziehbare Freigabehistorie ergänzen
- [x] Pilotzeitraum und Freigabehistorie zentral und mandantensicher speichern
- [x] Lokales Pilot-Governance-Protokoll kontrolliert in einen leeren Mandantenstand übernehmen
- [x] Zentralen Importbeleg mit reproduzierbarem SHA-256-Hash ergänzen
- [x] Lokalen Altstand erst nach Belegprüfung archivieren und Integritätsabweichungen sperren
- [x] Explizite zentrale Rollout-Freigabe an aktuellen Go-Stand binden
- [x] Freigabe bei neuem Zeitraum- oder Entscheidungsstand automatisch entziehen
- [x] Bank-Domänenlogik für weitere Ausbauschritte in eigenen Bundle-Chunk trennen

Technischer Zwischenstand: Die Migration, die mandantensicheren Endpunkte,
Eingabevalidierung, Rollenmatrix und atomare Konflikterkennung sind
implementiert und automatisiert getestet. Veraltete Änderungen werden mit
HTTP 409 abgewiesen. Die
bestehende lokale Desktop-Pipeline bleibt bewusst aktiv, bis die Zuordnung der
lokalen Angebotsnummern zu den Backend-Angeboten eindeutig definiert und die
Datenübernahme mit einer Sicherung getestet ist. Eine erste Übernahmevorschau
ist in der Pipeline verfügbar. Sie verändert beim Prüfen nichts, blockiert
mehrdeutige Treffer und bestehende Serverwerte und bleibt bei nicht erreichbarem
Backend vollständig lokal.
Manuell bestätigte Zuordnungen werden im bestehenden lokalen Workspace
gespeichert und anschließend erneut mandantensicher vom Server geprüft. Schlägt
die lokale Speicherung fehl, wird der Vorgang geschlossen abgebrochen.
Fingerprint-Treffer mit vorhandenen Serverwerten bleiben auch nach manueller
Prüfung schreibgeschützt. Ein eigener Playwright-Flow prüft Bestätigung,
Persistenz, Sicherungsdownload, revisionsgeschützte Übertragung und Reload mit
einem kopierten lokalen Angebotsdatensatz.
Ein lokaler Wegwerfcluster-Test fuehrt alle Migrationen aus, startet den
gebauten Quote-Service und prueft parallele Erstanlage, parallele Folgeaenderung,
Outbox-Persistenz sowie DB-seitige Mandantengrenzen. Bei einer anonymisierten
Abnahmedatei werden zusätzlich alle Angebotswerte und
Pipeline-Kapazitätseinstellungen geschrieben, direkt aus PostgreSQL
zurückgelesen und im synthetischen Abgleichbericht ausgewiesen. Derselbe Ablauf
ist im Backend-Security-Workflow gegen die isolierte CI-Datenbank verpflichtend.
Mit `VITE_QUOTE_PIPELINE_ROLLOUT_MODE=shadow` kann die Desktop-Pipeline
zusätzlich rein lesend gegen gemeinsame Serverdaten verglichen werden. Der
Abgleich meldet fehlende Zuordnungen, abweichende Pipelinefelder,
serverexklusive Angebote und unterschiedliche Kapazitätseinstellungen, ohne die
lokale Datenquelle oder Schreibwege umzuschalten. Unbekannte Rollout-Werte
fallen geschlossen auf den bisherigen lokalen Betrieb zurück.
Mit `VITE_QUOTE_PIPELINE_ROLLOUT_MODE=server` und einer exakten Übereinstimmung
der angemeldeten Benutzer-ID in der kommagetrennten Liste
`VITE_QUOTE_PIPELINE_SERVER_PILOT_IDS` wird stattdessen der gemeinsame
Serverstand zur sichtbaren Pipeline-Datenquelle. Ohne passende Pilot-ID bleibt
der Benutzer im lokalen Standardmodus; dabei werden keine Pipeline-Endpunkte
aufgerufen. Angebots- und
Kapazitätsänderungen verwenden immer den zuletzt gelesenen `updatedAt`-Stand.
Schnelle Folgeeingaben werden je Angebot beziehungsweise für die Einstellungen
serialisiert. Lade-, Offline-, Zuordnungs- und HTTP-409-Konfliktzustände sperren
die Bearbeitung, bis der Serverstand neu geladen wurde. Der Modus wird nicht
standardmäßig aktiviert.
Freigegebene Piloten sehen zusätzlich eine lokale technische Diagnose mit
Ladeergebnissen, Ladezeiten, Schreibzählern, Zuordnungsblockaden und
Konflikten. Das versionierte Protokoll hält höchstens 20 Ereignisse und kann
zurückgesetzt oder als JSON exportiert werden. Sein geschlossenes Schema
enthält weder Benutzer- und Angebots-IDs noch Kunden- oder Freitextdaten.
Manipulierte Ereignistypen und Zeitstempel werden beim Lesen und Exportieren
verworfen. Eine zentrale Telemetrieübertragung findet nicht statt.
Die Diagnose bewertet den aktuellen lokalen Pilotzeitraum automatisch. Ein
`Go` erfordert mindestens 5 Lade- und 10 Schreibvorgänge. Ab mehr als 5 Prozent
Ladefehlern, 2 Prozent Schreibfehlern, 2 Prozent Konflikten, einer maximalen
Ladezeit über 4 Sekunden oder einer beobachteten Zuordnungsblockade lautet die
Bewertung `Beobachten`. Mehr als 20 Prozent Ladefehler, 10 Prozent
Schreibfehler, 5 Prozent Konflikte oder mehr als 8 Sekunden maximale Ladezeit
führen zu `No-Go`. Quotengrenzen gelten erst ab der jeweiligen Mindestprobe;
kritische Ladezeiten gelten sofort. Die Bewertung ist eine sichtbare
Entscheidungshilfe und schaltet den Rollout nicht unbemerkt um.
Start und Ende des Piloten werden nun in einem getrennten lokalen
Governance-Protokoll mit einer fortlaufenden Zeitraumrevision gepflegt. Jede
manuelle Entscheidung hält Entscheidung, verantwortliche Person, Zeitpunkt,
Zeitraumrevision sowie den damaligen Bewertungsstatus und die Datenbasis als
neue Version fest. Frühere Entscheidungen bleiben in der Oberfläche sichtbar.
Der getrennte JSON-Export weist ausdrücklich aus, dass er den eingetragenen
Namen enthält; Angebots-, Kunden- und Freitextdaten bleiben ausgeschlossen.
Auch eine festgehaltene Entscheidung verändert den technischen Rollout-Schalter
nicht automatisch. Im Serverpilot werden Zeitraum und Freigaben nun zentral
pro Mandant gespeichert. Nur Administratoren und Manager dürfen schreiben;
alle Änderungen verwenden eine atomar geprüfte ganzzahlige Revision und
veraltete Stände werden mit HTTP 409 abgewiesen. Entscheidungsversionen werden
angehängt und durch zusammengesetzte Fremdschlüssel gegen mandantenfremde
Protokolle abgesichert. Ein lokaler Cache erlaubt bei Ausfall nur die Anzeige,
nicht das Schreiben. Erkennt die App einen lokalen Altstand bei leerem
Serverprotokoll, bleibt dieser erhalten und wird bis zu einer kontrollierten
Übernahme gesperrt statt still überschrieben. Administratoren und Manager
können diesen Altstand zuerst mit einer rein lesenden, strikt validierten
Vorschau prüfen und erst nach einer eigenen Bestätigung importieren. Der
atomare Import erhält Protokoll-, Zeitraum- und Entscheidungsversionen samt
Zeitpunkten, protokolliert den Akteur und weist Wiederholungen oder parallele
Übernahmen mit HTTP 409 ab.
Vorschau und Übernahme bilden zusätzlich denselben SHA-256-Hash über ein
kanonisches, versioniertes JSON der Importquelle. Der atomar angelegte zentrale
Importbeleg hält Hashverfahren, Kanonisierungsstand, Quellrevisionen,
Entscheidungsanzahl, Importzeit und den authentifizierten Akteur fest. Die
Oberfläche zeigt und exportiert eine datensparsame Belegfassung ohne dessen
Benutzer-ID.
Vor dem bestätigten Commit legt der Desktop den lokalen Altstand zusätzlich als
getrennte ausstehende Sicherheitskopie ab. Nach dem Commit liest er das
Pilotprotokoll bewusst erneut vom Server und vergleicht den zentralen Beleg-Hash
mit dem zuvor geprüften Quellen-Hash. Nur bei Gleichheit wird die Quelle als
verifiziertes lokales Archiv abgeschlossen und aus dem ausstehenden Zustand
entfernt. Antwortverlust nach erfolgreichem Commit kann über denselben Ablauf
kontrolliert versöhnt werden. Fehlender Speicher, ein abweichender Hash oder ein
zentraler Datensatz ohne passenden Beleg verwirft die lokale Quelle nicht und
sperrt weitere Governance-Schreibvorgänge.
Die zentrale Rollout-Freigabe ist bewusst ein eigener, nur Administratoren
erlaubter Schritt. Sie verlangt einen aktiven Zeitraum sowie eine aktuelle
fachliche Go-Entscheidung mit technischer Go-Bewertung und einer wortgenauen
Bestätigung. Aktivierung, expliziter Entzug und automatische Entzüge werden als
append-only Ereignisse revisioniert. Jede spätere Zeitraumänderung oder neue
Entscheidung macht die Freigabe in derselben Transaktion unwirksam. Die Freigabe
bleibt eine auditierbare Voraussetzung und verändert den Deployment-Schalter
nicht selbstständig.

Als technische Vorbereitung wurde die statisch eingebundene Bank-Domänenlogik
in `workspace-finance` getrennt. Der größte JavaScript-Chunk sinkt dadurch von
509.854 auf rund 497.250 Bytes und schafft wieder Reserve unter dem
512.000-Byte-Budget.

**Fertig, wenn:** Desktop- und Web-Nutzer dieselben Pipelinewerte sehen und
Änderungen nicht nur lokal auf einem Gerät liegen.

## Stufe 4 – Angebot wird Auftrag

- [x] Aktion „Als Projekt übernehmen“ an den Status „Auftrag erhalten“ anbinden
- [x] Projektnummer kontrolliert und idempotent erzeugen
- [x] Angebotswert, Kunde, Beschreibung, Termine und Bereichsstunden übernehmen
- [x] Angebotspositionen als unveränderter Projekt-Snapshot übernehmen
- [x] Doppelte Projektanlage technisch verhindern
- [x] Übernahmevorschau mit bewusster Bestätigung anzeigen
- [x] Angebot nach der Übernahme in der Pipeline sichtbar lassen

**Fertig, wenn:** Aus einem gewonnenen Angebot mit einem kontrollierten Schritt
ein vollständig vorbereitetes Projekt entsteht.

**Stand 31.07.2026:** Der sichtbare local-first Desktop-Pfad erfüllt diese
Stufe. Angebot und Projekt werden in einem Speichervorgang beidseitig
verknüpft. Eine vorhandene `quoteId`-Verknüpfung verhindert Doppelanlagen
auch nach einem Reload. Der getrennte Backend-Conversion-Endpunkt bleibt bis
zum kontrollierten Web-/Cloud-Cutover außerhalb dieses Desktop-Flows.

## Stufe 5 – Projektphasen und belastbare Wochenplanung

- [x] Editierbare Metallbauvorlage mit den zwölf Standardphasen
- [x] Soll-/Ist-Beginn und Soll-/Ist-Ende
- [x] Arbeitstage, Stunden, Bereich und Verantwortlicher
- [x] Vorgänger und Abhängigkeiten
- [x] Meilensteine für Freigabe, Material, Fertigung, Montage und Abnahme
- [x] Gantt-Ansicht
- [x] Stunden statt Gleichverteilung über konkrete Arbeitspakete planen
- [x] Terminverschiebungen auf Folgephasen und Kapazität auswirken lassen

**Fertig, wenn:** Die Projektleitung für jede Kalenderwoche erklären kann,
welches Arbeitspaket welche Bereichskapazität benötigt.

**Stand 31.07.2026:** Projekte erhalten einen streng normalisierten,
local-first Phasenplan direkt im vorhandenen Workspace. Die Standardvorlage
verteilt vorhandene Angebotsstunden fachlich gewichtet auf zwölf konkrete
Arbeitspakete. Verzögerte Vorgänger verschieben abhängige Folgephasen bei
gleichbleibender Dauer; Gantt und Wochenlast werden sofort aus dem neuen Plan
berechnet. Eine unternehmensweit verwaltete Vorlagenbibliothek bleibt ein
späterer Ausbau und ist nicht Teil dieses lokalen Projektplans.

## Stufe 6 – Reale Mitarbeiterkapazität

- [x] Mitarbeiter, Qualifikationen und Unternehmensbereiche als Stammdaten
- [x] Wochenarbeitszeit und Teilzeitmodelle
- [x] Urlaub, Krankheit, Feiertage und Betriebsurlaub
- [x] Überstunden und zeitlich begrenzte Zusatzkapazität
- [x] Netto-Verfügbarkeit pro Bereich und Kalenderwoche
- [x] Nur 80 bis 85 Prozent als regulär planbare Kapazität ausweisen
- [x] Engpassprüfung auf Bereichsebene
- [x] Arbeitspakete einzelnen Mitarbeitern zuordnen und persönliche
  Engpässe unter Berücksichtigung der Qualifikationen prüfen

**Fertig, wenn:** Die verfügbare Wochenkapazität automatisch aus den
Mitarbeiter- und Abwesenheitsdaten entsteht.

**Stand 31.07.2026:** Die vorhandene Projektseite verwaltet Mitarbeiter,
Bereiche, Qualifikationen, Wochenstunden und einen regulär planbaren Anteil
von 80 bis 85 Prozent im gemeinsamen local-first Workspace. Manuell gepflegte
Urlaubs-, Krankheits-, Feiertags- und Betriebsurlaubszeiträume reduzieren die
Netto-Verfügbarkeit; zeitlich begrenzte Zusatzstunden werden separat addiert.
Die Wochenansicht vergleicht diese Kapazität unmittelbar mit den
Projektarbeitspaketen und kennzeichnet auch Bedarf in Bereichen ohne Personal
als Engpass. Eine automatische gesetzliche Feiertagsquelle wird in der Beta
bewusst nicht behauptet.

**Erweiterung 03.08.2026:** Der vorhandene Phasenplan verwaltet benötigte
Qualifikationen und persönliche Planstunden direkt am Arbeitspaket. Nur
aktive Mitarbeiter des passenden Bereichs und Zeitraums mit allen geforderten
Qualifikationen können neu zugewiesen werden. Überplanung oder fachlich
ungültige Altzuweisungen blockieren das Speichern; offene Reststunden bleiben
sichtbar. Der Personal-Tab vergleicht die projektübergreifenden Zuweisungen je
Mitarbeiter und Kalenderwoche mit dessen um Abwesenheiten bereinigter
planbarer Kapazität.

**Erweiterung 03.08.2026 - Ist-Stunden:** Die bestehende Projektplanung
verwaltet manuell erfasste Ist-Stunden nun im selben local-first Workspace.
Jeder Eintrag verweist auf genau ein Projekt, eine Phase und einen aktiven
Mitarbeiter. Ungültige oder manipulierte Beziehungen, doppelte IDs, mehr als
24 Stunden pro Mitarbeiter und Kalendertag sowie Einzelwerte außerhalb der
Grenzen werden verworfen oder beim Speichern blockiert. Erstellen,
Bearbeiten, Löschen und Reload-Persistenz sind im Tab `Ist/Kosten` abgedeckt;
`Plan/Ist` stellt den Stundenverbrauch und die Differenz Ist minus Plan je
Arbeitspaket transparent dar. Das ist eine operative Nachkalkulationsbasis,
aber ausdrücklich keine Lohnzeiterfassung, kein gesetzlicher
Arbeitszeitnachweis und noch keine Kostenbewertung ohne freigegebene
Stundensätze.

**Erweiterung 03.08.2026 - Personalkosten:** Mitarbeiter koennen optional
einen internen Vollkostensatz erhalten. Neue Mitarbeiterzuweisungen und neue
Ist-Buchungen speichern diesen Satz als historischen Snapshot. Eine spaetere
Satz-Aenderung veraendert bestehende Projektwerte nicht rueckwirkend. Die
gemeinsame `Plan/Ist`-Ansicht zeigt bewertete Plan- und Ist-Personalkosten
sowie die jeweilige Stundenabdeckung. Eine Kostenabweichung erscheint nur,
wenn alle Plan- und Ist-Stunden einer Phase bewertet sind. Material,
Maschinen, Fremdleistungen, Erloese und Gewinn sind in dieser ersten
Personalkostenstufe noch nicht Bestandteil der Auswertung.

**Erweiterung 10.08.2026 - Direktkosten und Deckungsrechnung:** Material,
Maschinen/Geräte und Fremdleistungen besitzen optionale Nettobudgets je Phase
und zentral normalisierte Ist-Einträge. Die gemeinsame `Plan/Ist`-Ansicht
führt Auftragswert, Personal- und Direktkosten zu einer Deckungsrechnung
zusammen. Plan-Deckungsbeitrag und Planmarge erscheinen nur bei vollständig
bewerteten Planstunden und vollständig gepflegten Phasenbudgets. Ist-Kosten
werden bei laufenden Projekten ausdrücklich als bisheriger Stand bezeichnet;
ein endgültiger Ist-Deckungsbeitrag erscheint erst nach abgeschlossenem
Projekt, abgeschlossenen Phasen und vollständig bewerteten Ist-Stunden.
Fehlende Werte werden nie als 0 Euro interpretiert.

**Erweiterung 10.08.2026 - Projekt-Abrechnungsstand:** Finalisierte,
projektbezogene Rechnungen werden ohne zweiten Finanzspeicher mit dem lokalen
Netto-Auftragswert verbunden. Die Auswertung zeigt fakturiert, bezahlt, offen
und noch nicht fakturiert; Gutschriften reduzieren den Rechnungsstand,
Entwürfe bleiben ausgeschlossen und stornierte Zahlungsbestätigungen werden
wieder als offen gewertet. Überfakturierung und Überzahlung werden getrennt
ausgewiesen. Finalisierte Rechnungen ohne belastbaren Nettobetrag lösen eine
sichtbare Warnung aus. Die Auswertung ist Projektcontrolling, keine
Buchhaltung; Teilzahlungen und ausgezahlte Gutschriften benötigen eine
spätere Erweiterung des Zahlungsmodells.

## Stufe 7 – Risiken und Puffersteuerung

- [x] Risikokatalog und Risikostufen zentral verwalten
- [x] Phasen-, Liefer-, Projekt- und Kapazitätspuffer trennen
- [x] Managementreserve separat ausweisen
- [x] Pufferverbrauch anhand Soll-/Ist-Abweichungen berechnen
- [x] Verzögerungsgrund, Gegenmaßnahme und Verantwortlichen verlangen
- [x] Wetter- und Fremdleistungsrisiken an betroffene Phasen binden
- [x] Warnungen für gefährdete Endtermine und verbrauchte Puffer

**Fertig, wenn:** Eine Warnung immer auf nachvollziehbaren Termin-, Kapazitäts-
oder Risikodaten basiert und eine konkrete Maßnahme auslösen kann.

**Stand 31.07.2026:** Der gemeinsame local-first Projektbestand enthält einen
zentral gepflegten Risikokatalog, konkrete Projektrisiken und getrennte
Budgets fuer Phasen-, Liefer-, Projekt- und Kapazitaetspuffer. Die
Managementreserve bleibt separat sichtbar. Soll-/Ist-Terminabweichungen und
offene Risikoauswirkungen erzeugen erklaerbare Restwerte; ueberzogene Puffer
und eine nicht mehr ausreichende Managementreserve warnen vor dem
gefaehrdeten Endtermin. Jedes Risiko benoetigt Grund, Gegenmassnahme und
Verantwortlichen. Wetter und Fremdleistung koennen ohne betroffene Phase nicht
gespeichert werden.

## Stufe 8 – Steuerungsdashboard und Freigabeprozess

- [x] Sichere, erwartete und maximale Auslastung gemeinsam visualisieren
- [x] Szenario „mehrere große Angebote gleichzeitig gewonnen“
- [x] Soll-/Ist-Termine, gefährdete Projekte und freie Kapazität
- [x] Auftragsvolumen und Kapazitätsbedarf pro Monat
- [x] Wöchentlicher Planungsstand mit Verantwortlichem
- [x] Rollen und Freigaben für Vertrieb, Kalkulation und Projektleitung
- [x] Export für Geschäftsführung und Wochenbesprechung
- [x] Performance-, Backup-, Migrations- und Bedienungstests

**Fertig, wenn:** Neue Aufträge erst nach sichtbarer Auswirkung auf
Konstruktion, Werkstatt und Montage terminiert werden können.

**Stand 03.08.2026:** Das bestehende Desktop-Dashboard besitzt eine
integrierte Unternehmenssteuerung aus dem gemeinsamen local-first Workspace.
Projektphasen bilden die sichere Last; offene Angebote werden anhand ihrer
Gewinnwahrscheinlichkeit erwartet und vollständig als maximale Last gezeigt.
Ein bewusst ausgewähltes Mehrfachgewinn-Szenario stellt mehrere große
Angebote gleichzeitig gegen die aus Mitarbeitern und Abwesenheiten berechnete
planbare Kapazität. Monatsansicht, Soll-/Ist-Projekttermine und Risikostatus
verwenden dieselben Datenquellen. Vertrieb, Kalkulation und Projektleitung
geben einen konkreten Wochen- und Datenstand mit Verantwortlichem frei. Jede
relevante Änderung macht alte Freigaben sichtbar ungültig. Ein gewonnener
Auftrag kann erst nach drei aktuellen Freigaben seiner Ausführungswoche als
Projekt angelegt werden. Der Wochenstand ist als lokale CSV exportierbar.
Domänen-, Performance-, Persistenz-, Download-, Rollen-, Mobile- und
Screenshot-Tests auf 1366, 1920, 768 und 390 Pixeln decken den Ablauf ab. Die
lokale Rollenprüfung ist kein Ersatz für das noch ausstehende zentrale RBAC.

## Empfohlener nächster Schritt

Als Nächstes wird Stufe 3 abgeschlossen: Die vorhandene lokale
Datenuebernahme-Vorschau wird in einer isolierten Testumgebung mit einer
anonymisierten Kopie realer Firmendaten, Sicherung, Abbruch und
Abgleichprotokoll abgenommen. Mehrdeutige oder nicht gefundene Datensätze
werden dabei nicht automatisch übertragen. Erst nach dieser fachlichen
Abnahme kann der bereits vorbereitete Serveradapter zuerst für einen kleinen,
begleiteten Benutzerkreis mit `VITE_QUOTE_PIPELINE_ROLLOUT_MODE=server` und
`VITE_QUOTE_PIPELINE_SERVER_PILOT_IDS=<interne-benutzer-id>` aktiviert werden.
Bei Auffälligkeiten stellt das Entfernen eines der Werte
geschlossen auf den unveränderten lokalen Betrieb zurück. Die Fachrollen
werden anschließend auf das zentrale RBAC-Modell erweitert.
