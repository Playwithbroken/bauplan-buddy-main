# Projektangaben: Backend-Vertrag und sichere Einfuehrung

Stand: 12.10.2026. Quellcode-Korrektur, keine Veroeffentlichung oder
Migration einer vorhandenen Firma.

Fortgeschrieben am 14.10.2026 um [zentrale Projektteams](#zentrale-projektteams-vom-14102026).
Anschliessend um [zentrale Aufgaben und Puffer](#zentrale-aufgaben-und-puffer-vom-14102026).
Danach um [Aufgaben-Vorgaenger und Terminkonflikte](#aufgaben-vorgaenger-und-terminkonflikte-vom-14102026).
Danach um [ausdrueckliche Projekt-Arbeitskalender](#projekt-arbeitskalender-vom-14102026).
Danach um [Planstunden und firmenweite Kapazitaeten](#planstunden-und-firmenweite-kapazitaeten-vom-14102026).
Am 15.10.2026 um [Projekt-Stundenbudget und freigegebene Ist-Zeit](#projekt-stundenbudget-und-freigegebene-ist-zeit-vom-15102026).
Danach um [ausdrueckliche Aufgaben-Zeitzuordnung](#ausdrueckliche-aufgaben-zeitzuordnung-vom-15102026).
Am 16.10.2026 um [eigene Mitarbeiter-Zeiterfassung](#eigene-mitarbeiter-zeiterfassung-vom-16102026).
Die weiter unten datierten Pruefstaende vom 12.10.2026 bleiben historische
Zwischenstaende, keine erneute Freigabe.

## Behobener Fehler

Die zentrale Projektanlage verwarf das eingegebene Enddatum, den Standort
und die Beschreibung. Die Antwort setzte ausserdem die Kunden-Lieferadresse
als Projektstandort ein. Die Projektangaben haben jetzt einen eigenen Vertrag:

- `endDate` wird bei Anlage und Aenderung gespeichert; ein Teilupdate wird
  gegen das gespeicherte Start-/Enddatum geprueft. Unmoegliche Kalendertage
  und ein Ende vor dem Start werden abgewiesen.
- `description` und `address` sind eigene optionale Projektfelder.
  Name: maximal 200 Zeichen, Beschreibung: 10.000, Standort: 1.000.
  Steuerzeichen werden abgewiesen; Standort/Beschreibung duerfen mehrzeilig sein.
- `customerAddress`/`billingAddress` und `deliveryAddress` bleiben aus den
  Kundenstammdaten abgeleitete, getrennte Angaben. Ein gespeicherter Standort
  wird nicht durch eine Kundenadresse ersetzt. Historische Projekte mit
  `address = NULL` behalten den bisherigen Lieferadressen-Fallback, ohne
  dass die Migration einen Standort erfindet. Explizites Leeren speichert
  eine leere Zeichenfolge und aktiviert den Fallback nicht erneut.
- Weggelassene Patch-Felder bleiben unveraendert. `null` oder eine leere
  Zeichenfolge leert optionale Texte/Datumswerte bzw. das optionale Budget.
  Ein Budget von 0 ist ein echter Wert, kein fehlender Parameter. Negative,
  nicht endliche oder mehr als zweistellige Dezimalbetraege werden abgewiesen.
- Statuswerte aus der Oberflaeche werden in die vorhandenen Datenbankwerte
  uebersetzt, auch beim Filtern. `on-hold`/`paused` bedeutet `PAUSED`.
  `archived` ist kein kaufmaennischer Status und wird nicht als Stornierung
  interpretiert. Das separate Archiv ist unten beschrieben. Unbekannte Filter
  erweitern nicht still die Ergebnismenge.

Der Kundenname aus dem Formular wird nur kompatibel entgegengenommen,
nicht als Stammdatum gespeichert. Firma, Belegnummer, fremde Finanzsummen
und nicht unterstuetzte Fortschrittsfelder koennen nicht mitgeschrieben werden.
Eine Angebotsverknuepfung muss derselben Firma und demselben Kunden gehoeren;
ein spaeterer Kundenwechsel darf sie nicht widerspruechlich machen.

## Umsetzung und Tests

Die Produktionsroute `routes/projects.ts` bindet weiterhin Arbeitszeiten und
Agenda ein und verwendet danach den direkt pruefbaren `createProjectRouter`.
Lese- und Schreibzugriffe pruefen einen aktiven lokalen Benutzer-Spiegel mit
passender Firmen-ID, Auth-ID und Rolle. Schreiben ist ADMIN/MANAGER vorbehalten.
Projektzugriffe bleiben firmengebunden. Diese Dienstgrenze vertraut den vom
Gateway geprueften Kontext-Headern und ist selbst **keine JWT-Pruefung**.
Direkter oeffentlicher Zugriff auf interne Services darf nicht freigegeben werden.

Schreibtransaktionen verwenden Serializable-Isolation ohne automatische
Wiederholung. Eindeutigkeits-/Fremdschluessel-/Serialisierungskonflikte liefern
409, fehlende Projekte 404 und nicht verfuegbare Datenbank/Migration 503.
Keine lokale Ersatzspeicherung. Projektbelegnummern orientieren sich am
hoechsten vorhandenen Jahressuffix statt an der Zeilenzahl. Sie sind weiterhin
global eindeutig; eine firmeneigene Nummernkreis-/Idempotenzloesung und die
Konkurrenz mit der Angebotskonvertierung sind noch separat abzunehmen.

`pnpm --dir backend quality:project-service` generiert nur den Prisma-Client,
fuehrt alle Projektservice-Tests aus und prueft Dienst, Tests und den isolierten
DB-Pruefcode ohne Build-Ausgabe. Ein vorhandener Agenda-Test erhielt dafuer
nur eine genaue Status-Literaltypisierung, keine geaenderte Testauswahl.
35 Tests bestehen: 23 neue Domain-/HTTP-Vertragsfaelle plus die 12 bisherigen
Agenda-/Arbeitszeitfaelle. Die HTTP-Tests verwenden die Produktionshandler,
aber eine synthetische Datenbank. Neun neue Frontend-Faelle erweitern die
bestehende Anlage-Suite; die fuenf gezielt geprueften Projekt-Suiten bestehen
mit zusammen 90 Tests. Das neue Backend-Gate ist im bestehenden CI-Workflow
vorbereitet; kein externer CI-Lauf wurde ausgeloest.

## Datenbankmigration und noch erforderliche Abnahme

`20261012010000_project_details` fuegt nur zwei nullable TEXT-Spalten hinzu.
Vorhandene Daten, Kundenadressen und Datumswerte werden nicht umgeschrieben.
Die Clientgeneration/Schema-Validierung fuehrt keine Datenbankmigration aus.
Vor Einfuehrung in einen vorhandenen Betrieb sind Backup, Wiederherstellung,
Migration auf einer freigegebenen Kopie und koordinierte Backend-Auslieferung
erforderlich. Ein alter Backend-/Datenbankstand bekommt durch ein neues
Frontend keine funktionsfaehigen neuen Spalten.

`pnpm --dir backend test:project-details:isolated` erstellt ausschliesslich
einen eigenen temporaeren nativen PostgreSQL-Cluster auf Loopback mit
synthetischen Daten. Es akzeptiert keine Datenbank-Zielargumente und verwendet
keine vorhandene `DATABASE_URL` als Ziel. Fuer Unix kann
`PROJECT_DETAILS_POSTGRES_BIN` auf native PostgreSQL-Binaerdateien zeigen;
unter Windows wird die installierte Version ermittelt. Der Prueflauf wendet
zuerst die bisherigen Migrationen an, legt ein historisches Testprojekt an,
prueft die additive Migration und den unveraenderten Alt-Datensatz und testet
anschliessend die echten Prisma-/HTTP-Schreib-/Lesewege. Ein erneutes Deploy
muss Migrationshistorie und Daten unveraendert lassen. Nur der selbst angelegte
Cluster samt Testdateien wird nach bestaetigtem Stoppen entfernt.

Der isolierte Lauf ist am 12.10.2026 zweimal vollstaendig bestanden, auch
nach der abschliessenden Typpruefung. Es wurden tatsaechliche PostgreSQL-
Migrationen, Prisma-Zugriffe und HTTP-Routen geprueft, mit unveraendertem
historischem Testdatensatz und Migrationshistorie nach Wiederholung.
Ein vorheriger Windows-Pruefharness-Start scheiterte am geerbten Ausgabe-
Pipehandle des gestarteten Daemons, nicht an der Projektmigration; sein
Testcluster wurde entfernt. Der Start/Stop verwendet jetzt keine geerbten
Ausgabepipes. Docker bleibt nicht erreichbar, war fuer diesen nativen
Prueflauf aber nicht erforderlich. Keine vorhandene Firma wurde migriert.

Der anschliessende Frontend-Gesamtlauf hat alle 152 Suiten / 1.187 Tests
bestanden, ohne Auslassungen. Das vorhandene normale Installer-Paket enthaelt
die neuen Quellen dadurch nicht automatisch.

Abschliessend bestehen Frontend-Import-/Scope- und beide dokumentierten
Changeset-Diff-Pruefungen, 14 Produktzuordnungs-, zwoelf Testinventar- und
zehn Artefakt-Schutztests sowie Artefakt-Hygiene und nur lesender Release-
Dokumentabgleich. SHA256 von Installer, `beta.yml`, `dist/index.html` und
normaler `app.asar` sind unveraendert. Keine Dateien vorgemerkt oder committed.

Noch offen: bestehende echte Firmendaten und Upgrade-Kopie, JWT/Gateway- und
Browser-/Windows-/Telefon-End-to-End-Pruefung, Mehrfachklick-/Timeout-Idempotenz,
frei konfigurierbare Profilrechte und echte Projektaufgaben-
Statistik. Der Vertrag erfindet weder Aufgaben, Projektfortschritt noch
Istkosten; dafuer bleiben die gesonderten Fachquellen massgeblich.

## Nachfolgender Archiv- und Nachweisvertrag vom 12.10.2026

Archivieren ist jetzt eine eigene, reversible Operation, kein Projektabbruch:

- `POST /projects/:id/archive` setzt ausschliesslich `archivedAt`.
  `POST /projects/:id/restore` entfernt den Zeitpunkt. Beide benoetigen einen
  aktiven ADMIN/MANAGER derselben Firma. Wiederholte identische Aktionen sind
  ohne weitere Aenderung erfolgreich. Keine automatischen Schreib-Retries.
- Status, Belegnummer, Kunde, Angebot, Standort, Beschreibung, Termine,
  Arbeitszeiten und Belege bleiben erhalten. Archivierung sperrt keine noch
  notwendige kaufmaennische Nachbearbeitung; sie ist keine revisionssichere
  Belegarchivierung und kein Nachweis gesetzlicher Aufbewahrung.
- Listen ohne Archivparameter liefern nicht archivierte Projekte.
  `archive=include` schliesst das Archiv ein, `archive=only` nur das Archiv.
  Kaufmaennische Statusfilter gelten zusaetzlich. Unbekannte, mehrfache oder
  firmenfremde Filter werden abgewiesen. Einzelabruf und Nachweise bleiben
  auch im Archiv lesbar. Neue Agenda-Termine koennen nicht fuer archivierte
  Projekte angelegt werden; vorhandene Termine werden nicht entfernt.
- Die Projektoberflaeche laedt explizit einschliesslich Archiv, zeigt im
  normalen Filter aber nur nicht archivierte Projekte. Im Filter "Archiviert"
  koennen Berechtigte wiederherstellen. Stornierte Projekte bleiben als
  "Storniert" erkennbar und sind nicht automatisch archiviert.
- Doppelklickschutz, Kontowechsel-/Unmount-Schutz und getrennte Meldungen fuer
  unbekannten Schreibausgang bzw. bestaetigte Speicherung mit Refreshfehler
  gelten auch fuer Archivaktionen. Es gibt keinen lokalen zentralen Ersatz.

`GET /projects/:id/stats` liefert einen lesenden, konsistenten Nachweisstand:

- `schemaVersion=1`, `source=central_project_records`, Firma, Projekt und
  `scope=PROJECT` oder `SELF` sind ausdruecklich enthalten. Die API/Oberflaeche
  verwirft unvollstaendige oder unpassend zugeordnete Antworten.
- ADMIN/MANAGER sehen die Statusanzahlen aller gespeicherten Projekttermine
  und Arbeitszeiteintraege. USER sehen nur selbst erstellte oder zugewiesene
  Termine und eigene Arbeitszeiten; verwendet wird die lokale Benutzer-ID
  aus dem aktiven, firmengebundenen Auth-Spiegel. Ein selbst erstellter und
  zugleich zugewiesener Termin wird nicht doppelt gezaehlt.
- Die Antwort enthaelt keine Lohnsaetze, Kostensummen oder fremde Mitarbeiter-
  Daten. Arbeitszeiteintraege sind Anzahlen, keine Stunden-/Kostenbetraege.
  Leere vorhandene Quellen liefern echte Nullen; bei Fehlern gibt es keine
  Null-Ersatzantwort. Kosten-/Stundenauswertung bleibt im eigenen Fachvertrag.
- Aufgaben, Teamzuordnung und Baufortschritt besitzen noch keine zentrale
  Fachquelle. `totalTasks`, `completedTasks`, `overdueTasks`, `teamMembers`
  und `progress` sind deshalb ausdruecklich `null`. Zentral werden keine
  0%-Balken oder erfundene Null-Teamgroessen angezeigt. Die rein fluechtige
  alte Team-Bearbeitung ist im zentralen Modus nicht mehr bedienbar.

`20261012020000_project_archive` ergaenzt nur eine nullable TIMESTAMP-Spalte.
Auch diese Migration wurde **nicht** auf einer vorhandenen Firma ausgefuehrt.
Der isolierte PostgreSQL-Prueflauf testet jetzt beide Migrationen, unveraenderte
Altspalten, Archiv-/Restore-Rundlauf und PROJECT-/SELF-Zaehler einschliesslich
Zuordnungsueberschneidung, anderer Projektwerte und echter Nullbestaende.
Zwei vorherige Versuche scheiterten an der synthetischen Fixture-Anlage
(Prisma-Relationsform und fehlende Statusaenderungsdaten). Testdaten wurden
berichtigt, Datenbank-Schutzregeln nicht abgeschwaecht; beide Cluster entfernt.
Die beiden anschliessenden vollstaendigen isolierten Laeufe bestanden.

Die fuenf gezielten Projekt-Suiten bestehen mit 126 Tests, der Projektservice
mit 41 Tests einschliesslich sechs neuer Archiv-/Statistik-HTTP-Vertraege.
Der Wiederherstellungsfall bedient den beschrifteten nativen Statusfilter
und die echte Seitenaktion. Die echte Geraete-/Touchabnahme bleibt offen.
Ein vorheriger zusaetzlicher Dropdown-Test hing in der synthetischen
Bedienung und wurde beendet. Der Filter ist jetzt eine einfache native
Auswahl; der gezielte Nachlauf besteht ohne verlaengerten Test-Timeout.

Das ist keine JWT-/Browser-/Windows-/Telefon- oder bestehende Firmen-Upgrade-
Abnahme und keine Berechtigung zum oeffentlichen Freigeben interner Dienste.

Abschliessender Beta-Nachlauf: alle 152 Suiten / 1.223 Tests bestanden,
ohne Auslassungen. Typecheck, normaler und gezielter Lint, Scope-/Import-/
Inventar- und Artefakt-Pruefungen bestehen. Die Projektseite ist jetzt selbst
Teil des verbindlichen Projekt-Lints. Installer, Metadaten, normaler Renderer
und normale `app.asar` bleiben hash-identisch; kein Firmen-Upgrade und kein
Release oder Commit vorgenommen.

## Zentrale Projektteams vom 14.10.2026

Die bisher nur fluechtige Team-Bearbeitung besitzt jetzt einen zentralen
Vertrag fuer dieselbe Web-/Desktop-Projektseite:

- `GET /projects/:id/team` prueft aktive Firmenanmeldung und den lokalen
  Auth-Spiegel. ADMIN/MANAGER sehen Mitglieder und Historie dieses Projekts;
  USER nur die eigene Zuordnung. GUEST ist ausgeschlossen. Firma, Projekt,
  `viewerId`, `scope`, `schemaVersion=1` und `source=central_project_team`
  sind Teil der Antwort. Die Oberflaeche verwirft falsche Firmen-/Benutzer-/
  Projekt-/Scope-Zuordnung auch bei gecachten Antworten.
- `PUT /projects/:id/team/:userId` nimmt exakt `{version, active}` entgegen,
  nur fuer ADMIN/MANAGER. `version=null` gilt ausschliesslich fuer eine noch
  nicht existierende Zuordnung. Bestehende Eintraege brauchen ihren gelesenen
  Stand; veraltete Versionen oder konkurrierende Erstzuordnungen liefern 409.
  Ein bereits erreichter Zustand mit aktueller Version schreibt nichts neu.
  Es gibt keine automatische Schreibwiederholung oder lokale Sync-Queue.
- Nur aktive ADMIN-/MANAGER-/USER-Konten derselben Firma lassen sich neu
  zuordnen oder wiederaufnehmen. Inaktive/gesperrte Konten bleiben erkennbar
  und koennen aus einem bestehenden Team entfernt werden. Neue Zuordnungen
  auf archivierten oder stornierten Projekten sind gesperrt; Lesen bleibt
  moeglich. Bestehende Arbeitszeiten, Termine und Belege werden nicht beruehrt.
- Entfernen setzt einen Zeitpunkt und Verursacher, loescht aber nicht den
  Mitgliedschaftsdatensatz. Wiederaufnehmen verwendet dieselbe Zuordnung mit
  neuer Version. Jede echte Aenderung schreibt in derselben Serializable-
  Transaktion ein Journal mit Verursacher, Stand, Zustand und Zeitpunkt.
  Datenbanktrigger verbieten nachtraegliches Aendern/Loeschen des Journals.
  Die Oberflaeche zeigt hoechstens die zehn letzten Aenderungen je Person;
  die aelteren Eintraege bleiben gespeichert. Das ist kein gesetzlicher
  Belegarchivierungs- oder umfassender Audit-Zertifizierungsnachweis.
- Zugehoerigkeit vergibt keine Finanz-/Profil-/Administrationsrechte und
  erfasst keine Rollen im Projekt, externen Mitarbeiter, Lohnsaetze, Aufgaben,
  Wochenstunden oder Kapazitaeten. Neue Aufgabenplanung muss darauf mit
  eigenem Vertrag aufbauen. Benutzername stammt aus dem Firmenkonto,
  ersatzweise aus dessen E-Mail/ID; keine Auth- oder Kostenfelder im Bericht.

Die neue Statistikversion ist ausdruecklich `schemaVersion=2`. `teamMembers`
zaehlt aktive, nicht entfernte Zuordnungen zu aktuell aktiven zulaessigen
Firmenkonten, fuer USER nur die eigene (0 oder 1). Aufgaben und Baufortschritt
bleiben `null`. Zugeordnete Personen sind keine Kapazitaets-/Bauleistungs-
messung. Die Gesamtuebersicht summiert Teamzuordnungen verschiedener Projekte
nicht als eindeutige Mitarbeiterzahl. Alte Statistikversionen werden im
neuen Client abgewiesen; Backend/Frontend muessen koordiniert eingefuehrt werden.

Die Oberflaeche sperrt Doppelaktionen sofort. Nach bestaetigtem Schreiben
wird der Teamstand automatisch neu geladen. Ein Refreshfehler wird nicht
als Schreibfehler ausgegeben. Bei unbekanntem Schreibausgang bleiben Auswahl
und Pruefhinweis erhalten; weiteres Bearbeiten erst nach aktuellem Laden.
Spaete Rueckmeldungen und Invalidierungen nach Kontowechsel/Unmount greifen
nicht in das neue Konto ein. Keine Firmenwahl oder Profilberechtigung aus
untrusted Formularfeldern.

Die additive Migration `20261014010000_project_team` erstellt nur neue
Team-/Journal-Tabellen mit zusammengesetzten Firmen-Fremdschluesseln und
Versions-/Entfernungsregeln. Keine Zuordnung wird aus alten lokalen Teams,
Terminen oder Arbeitszeiten erraten. Keine vorhandene Firma wurde migriert.
Maximal 1000 Mitglieder/Kandidaten je Bericht; darueber Fehler statt stiller
Teilmenge. Paginierung fuer groessere Bestaende bleibt ein gesonderter Schritt.

Nachgewiesen: 51 Projektservice-Tests einschliesslich zehn neuer HTTP-Team-
Vertraege; sechs gezielte Frontend-Suiten mit 156 Tests; zwei komplette
eigene native PostgreSQL-Laeufe mit Altspaltenerhalt, Migration und erneutem
Deploy, Team-Rundlauf, persoenlicher Sicht, inaktiven Konten, unveraenderter
Historie sowie SQL-Abweisung von Journalmanipulation und fremden Firmenkonten.
Die temporaeren Cluster und synthetischen Testdaten wurden entfernt.
JWT-/Gateway-, Browser-/Windows-/Telefon- und bestehende Firmen-Upgrade-
Abnahme sind damit nicht erledigt; kein Build, Release oder externer CI-Lauf.

Abschliessender Nachlauf am 14.10.2026: alle 153 Beta-Suiten / 1.253 Tests
erfolgreich, ohne Auslassungen. Lint/Typecheck, Scope-/Import-/Inventar-
und Artefakt-Pruefungen bestehen. Normale Auslieferungsartefakte bleiben
SHA256-identisch; keine Dateien vorgemerkt/committed und kein Firmen-Rollout.

## Zentrale Aufgaben und Puffer vom 14.10.2026

Der neue zentrale Reiter Aufgaben ergaenzt die Projektteams. Die bisherigen
lokalen Standardphasen, Zeiten und Gewichte werden nicht ungeprueft als
gespeicherte Termine, Kapazitaeten oder Ist-Fortschritt uebernommen.

- `GET /projects/:id/tasks`: explizite Quelle `central_project_tasks`,
  Statistik-unabhaengige `schemaVersion=1`, Firma, Projekt, Viewer und Scope.
  ADMIN/MANAGER lesen alle Projektaufgaben; USER nur zugewiesene Aufgaben,
  auch als historischen Nachweis nach Entzug einer Teamzuordnung. Kandidaten
  fuer neue Zustaendigkeit sind ausschliesslich aktive, nicht entfernte
  Projektteam-Mitglieder derselben Firma. USER erhalten keine Kandidatenliste.
- `POST /projects/:id/tasks`: nur ADMIN/MANAGER, mit ausdruecklichem Titel,
  Beschreibung, Start-/Endtermin, Puffer und optionalem Zustaendigen. Ein
  UUIDv4-Anlageschluessel ist pro Firma und lokalem Ersteller eindeutig.
  Exakte Wiederholung liefert dieselbe Aufgabe, auch nach einem unklaren
  Schreibausgang. Ein anderer Inhalt oder anderes Projekt mit demselben
  Schluessel liefert 409. Parallele Konflikte werden nicht automatisch wiederholt.
- `PATCH /projects/:id/tasks/:taskId`: aktuelle Version und Aenderungsgrund
  erforderlich. ADMIN/MANAGER duerfen umplanen, neu zuordnen, erledigen,
  stornieren oder wieder oeffnen. USER duerfen nur eigene, noch offene/aktive
  Aufgaben auf In Arbeit/Erledigt setzen, sofern ihre Teamzuordnung weiterhin
  aktiv ist. Keine Umplanung, Stornierung, fremden Aufgaben oder Wiedereroeffnung.
  Archivierte/stornierte Projekte sind fuer alle nur lesbar.
- Versionen und Journal-Snapshots werden in derselben Serializable-Transaktion
  geschrieben. Jede echte Aenderung erhaelt Verursacher, Grund, Zeitpunkt und
  den vollstaendigen damaligen Plan/Status. Unveraenderter Zustand mit aktueller
  Version erzeugt keinen neuen Eintrag. Stornierung loescht nicht. SQL-Trigger
  verbieten UPDATE/DELETE auf dem Journal. Die Oberflaeche zeigt die letzten
  zehn Gruende/Staende, nicht fremde Benutzer-/Auth-/Finanzdaten oder interne
  Snapshots in der persoenlichen Sicht.

Planungsgrenzen sind ausdruecklich: Titel 1–200, Beschreibung maximal 2000,
Aenderungsgrund 1–500 Zeichen. Echte ISO-Kalendertage ab 1900, Ende nicht vor
Start, maximal 3660 Tage Abstand und 0–365 ganze Kalendertage Puffer. Puffer
folgt nach dem geplanten Endtag, ohne DST-Uhrzeitverschiebung. Wochenenden
und Feiertage zaehlen mit. Keine Arbeitstags-/Schichtkalender, Vorgänger-
beziehungen, automatische Terminverschiebung, kritischer Pfad, Ressourcen-
kapazitaet oder Stunden-/Kostenbewertung. Unverfuegbare alte Zustaendigkeiten
bleiben erkennbar; eine Planpflege kann sie unveraendert erhalten, eine neue
Zuordnung verlangt einen aktuell berechtigten Projektmitarbeiter.

Der Zeitstrahl zeichnet Plan und reservierten Puffer getrennt. Stornierte
Aufgaben erscheinen nicht als aktiver Terminbalken, bleiben aber in der Liste.
Warnungen zeigen Endterminueberschreitung innerhalb/ausserhalb des Puffers und
ein Planende inklusive Puffer nach Projektende. Das Projektende wird nicht
heimlich verschoben. Der alte Aufgaben-/Gantt-Einstieg oeffnet die echte
Projektansicht statt eines scheinbar laufenden Ladeplatzhalters. Das ist ein
einfacher zentraler Aufgabenzeitstrahl, kein fertiges Abhaengigkeits-Gantt.

Statistikversion 3 liefert echte `totalTasks` (ohne Storno), `completedTasks`,
`overdueTasks`, `cancelledTasks` und `taskCompletionPercent`. Ueber geplantem
Endtermin bedeutet: offene Aufgabe mit Enddatum vor dem Berliner Prueftag;
Puffer verdeckt diese Abweichung nicht. Prozent entspricht ausschliesslich
gleichgewichteter Anzahl erledigter Aufgaben, mit Basis
`COUNT_OF_NON_CANCELLED_TASKS`; bei keiner aktiven Aufgabenbasis `null`.
`progress` fuer gemessene Bauleistung bleibt `null`. USER-Zahlen beziehen
sich nur auf eigene Aufgaben. Alte Statistikversionen werden abgewiesen;
Frontend, Datenbank und Backend muessen koordiniert eingefuehrt werden.

Die Erfassung verwendet firmen-/benutzer-/rollen-/projektbezogene typisierte
Sitzungsentwuerfe. Wiederherstellen ist ausdruecklich, kein Geschaefts-Speichern,
Cloud-Sync oder Backup. Schliessen fragt bei Aenderungen nach; veraltete
Serverversionen ueberschreiben Eingaben nicht still. Ungeklaerte Schreibausgaenge
sperren weitere Aktionen bis zum erneuten Lesen. Ein bereits sichtbarer eigener
Anlageschluessel verhindert ein zweites Anlegen desselben Entwurfs. Bestaetigtes
Speichern mit fehlgeschlagenem Refresh ist ein eigener Hinweis. Kontowechsel/
Unmount verwirft spaete UI-Rueckmeldungen und scoped Cache-Invalidierungen.

`20261014020000_project_tasks` erstellt nur neue Aufgaben-/Journal-Tabellen
und Enum-Werte. Zusammengesetzte Fremdschluessel verhindern firmen- und
projektfremde Teamzuordnungen, auch bei Umgehung der HTTP-Schicht. Keine
Bestandsdaten werden als Aufgaben erraten; keine vorhandene Firma migriert.
Listen sind auf 1000 Aufgaben/Kandidaten begrenzt und liefern darueber Fehler
statt stiller Teilmenge. Paginierung bleibt gesondert erforderlich.

Nachgewiesen sind 61 Projektservice-Tests, acht gezielte Frontend-Suiten mit
198 Tests und zwei komplette eigene native PostgreSQL-Laeufe einschliesslich
Altdatenerhalt, Migration/Wiederholungs-Deploy, echter Aufgabenanlage/Replay,
Puffer, persoenlichem Statuswechsel, Storno-/Erledigungszaehlern, Firmen-/
Projekt-Fremdschluesseln und Journalmanipulations-Abweisung. Cluster und
synthetische Daten wurden entfernt. Ein vorheriger isolierter Prueflauf lud
eine alte gebaute Datenbankbibliothek ohne neuen Task-Enum. Der native Test
nutzt jetzt ausdruecklich die aktuellen Projektservice-Quellpfade per tsconfig;
keine Schutzregel wurde abgeschwaecht oder vorhandene Datenbank angepasst.

JWT-/Gateway-, echte Web-/Windows-/Telefon-, Firmen-Upgrade-/Restore- und
fachliche Planungsabnahme bleiben offen. Kein neues normales Build-/Installer-
Paket, keine externe CI-Ausloesung, Veroeffentlichung oder neue Hostingkosten.

Abschliessender Nachlauf: alle 155 verbindlichen Beta-Suiten / 1.295 Tests
bestanden ohne Auslassungen. Typecheck, normaler/gezielter Lint, Scope-Gate,
Produkt-/Import- und Inventarpruefungen bestehen. Keine normale Build- oder
Installer-Erneuerung und keine daraus abgeleitete Firmen-Rollout-Freigabe.

## Aufgaben-Vorgaenger und Terminkonflikte vom 14.10.2026

Aufgabenlisten verwenden jetzt `schemaVersion: 2` und ausdruecklich
`dependencyMode: FINISH_TO_START_AFTER_BUFFER`. Statistikversion 3 und ihre
gleichgewichtete Aufgabenkennzahl bleiben unveraendert. Frontend, Backend
und additive Migration sind koordiniert einzufuehren; alte/unvollstaendige
Antworten werden nicht als gueltiger Plan oder freie Aufgaben interpretiert.

- ADMIN/MANAGER waehlen hoechstens 50 eindeutige `predecessorIds` aus demselben
  Projekt derselben Firma. Bei Anlage bedeutet Weglassen keine Vorgaenger;
  beim Patch bleibt eine weggelassene Liste unveraendert, `[]` entfernt die
  Voraussetzungen ausdruecklich. `null`, fremde/fehlende IDs, Selbstverweis,
  direkte/indirekte Kreisverweise und neu ausgewaehlte stornierte Vorgaenger
  werden abgewiesen. USER duerfen Verknuepfungen nicht schreiben.
- Ein geplanter Nachfolger beginnt fruehestens am Kalendertag nach dem Ende
  aller Vorgaenger einschliesslich ihres jeweiligen reservierten Puffers.
  Der spaeteste dieser Folgetage gilt. Wochenenden/Feiertage zaehlen weiterhin
  mit. DST-/Jahreswechsel werden in UTC-Kalendertagen gerechnet. Ein Folgetag
  ausserhalb Jahr 9999 wird als nicht darstellbarer Plan markiert, nicht auf
  ein falsches Datum gekuerzt.
- Datumsueberlappungen werden als `scheduleConflict` angezeigt und duerfen als
  noch abzustimmender Plan gespeichert werden. Es gibt keine ungefragte
  Terminverschiebung, keine Manipulation am Projektende und kein Umschreiben
  von Nachfolger-Versionen/-Historie bei einer Vorgaengeraenderung.
- Statusfreigabe ist getrennt von der Datumswarnung: In Arbeit/Erledigt
  verlangt fuer beide Rollen erledigte Vorgaenger. Storno gilt nicht als
  Erledigung. Korrigiert die Fuehrung einen erledigten Vorgaenger zurueck,
  werden Voraussetzungen erneut ausgewertet; vorhandene Nachfolgerstaende
  bleiben als historische Tatsachen erhalten. Vorzeitig tatsaechlich
  erledigte Arbeit kann nach erledigten Vorgaengern dokumentiert werden,
  auch wenn der Plan noch einen spaeteren Start ausweist. Die Datumswarnung
  ist kein Zeitstempel fuer tatsaechliche Ausfuehrung.
- Neue nicht erfuellte Vorgaenger duerfen nicht an eine bereits aktive/
  erledigte Aufgabe angehaengt werden. Planpflege ohne geaenderte Abhaengigkeit
  bleibt moeglich. Aufheben einer Voraussetzung ist eine ausdrueckliche
  versionierte Planentscheidung mit Grund, kein versteckter Override.
- PROJECT enthaelt die Verknuepfungen und abgeleitete Voraussetzungen. SELF
  enthaelt nur eigene Aufgaben, `predecessorIds: null` und aggregierte Anzahl,
  offene/stornierte Voraussetzungen und den fruehesten Planstart. Keine IDs,
  Titel oder Zustaendigkeiten fremder Aufgaben. Blockierte USER-Aufgaben haben
  keine Status-Schreibaktion. Ein Teambeitritt erweitert keine Rechte.

Verknuepfungen werden in derselben Serializable-Transaktion wie Aufgabenstand
und unveraenderlicher Journal-Snapshot ersetzt. Journal-Snapshots neuer
Aenderungen enthalten die damaligen Vorgaenger-IDs. Historische Snapshots
werden nicht rueckwirkend erweitert. Anlageschluessel beruecksichtigen die
sortierte Vorgaengerliste; der alte Fingerprint bei leerer Liste bleibt
kompatibel, damit vorangegangene Anlagen nicht erneut erzeugt werden.

`20261014030000_project_task_dependencies` legt nur die neue Beziehungstabelle,
den passenden zusammengesetzten Task-Schluessel sowie SQL-Schutzfunktion und
Trigger an. Beide Enden sind per Fremdschluessel an Firma/Projekt gebunden.
SQL verbietet Selbst-/Kreisverweise, mehr als 50 Vorgaenger und UPDATE auf
Beziehungsschluesseln. Aenderungen werden pro Projekt serialisiert;
Repeatable-Read-Beziehungsaenderungen sind ausgeschlossen, weil ein alter
Snapshot trotz Sperre einen konkurrierenden Kreis uebersehen koennte.
HTTP-Transaktionen bleiben Serializable. Kein Bestandsplan wird erraten,
keine vorhandene Firma migriert. Die Projektgraph-Grenze liegt bei 1000
Aufgaben, auch bei persoenlicher Sicht: darueber Fehler statt Teilgraph.

Die Oberflaeche hat eine explizite Auswahl/Entfernen-Aktion, Vorschau des
fruehesten Planstarts und klar getrennte Status-/Terminwarnungen. Kreis-
Auswahlmoeglichkeiten sind gesperrt; auch wiederhergestellte Entwuerfe werden
gegen den aktuellen Graph geprueft. Vorgaenger bleiben im typisierten
Sitzungsentwurf. Fehlgeschlagene/unklare Schreibantworten werden nicht blind
wiederholt. Der Client prueft PROJECT-Graph und abgeleitete Werte selbst;
in SELF prueft er den vollstaendigen redigierten Vertrag.

Nachgewiesen: 68 Projektservice-Tests und drei gezielte Frontend-Suiten mit
78 Tests. Die isolierten nativen PostgreSQL-Pruefungen decken echte
Prisma-/HTTP-Verknuepfungen, Puffer-/Statuswarnung, persoenliche Projektion,
Fremdschluessel, SQL-Kreis-/UPDATE-Schutz, unveraenderte Journal-Snapshots
und gleichzeitige gegensaetzliche Verknuepfungen ab. Vorhandene Firmen-
und Auth-Datenbanken bleiben unberuehrt; eigene Testcluster werden entfernt.

Noch keine Arbeits-/Schichtkalender, automatische Terminplanung, kritischer
Pfad, projektuebergreifende Verknuepfungen, Kapazitaetspruefung oder gemessene
Bauleistung. Reale JWT-/Gateway-, Web-/Windows-/Telefon-, Firmen-Upgrade-/
Restore- und fachliche Planungsabnahme bleiben vor einem Rollout erforderlich.

Abschliessender Nachlauf: alle 155 verbindlichen Beta-Suiten / 1.315 Tests
bestanden ohne Auslassungen. Zwei abschliessende native PostgreSQL-Laeufe
bestehen einschliesslich Concurrent-Cycle- und Repeatable-Read-Abweisung;
eigene Cluster und synthetische Daten entfernt. Typecheck, Lint-/Scope-,
Produkt-/Import-/Inventar- und Artefaktpruefungen bestehen. Normales `dist`,
Installer, Update-Metadaten und `app.asar` bleiben SHA256-identisch; kein
Firmen-Rollout oder normales Build-/Installer-Gate daraus abgeleitet.

## Projekt-Arbeitskalender vom 14.10.2026

Aufgabenlisten-Version 3 enthaelt jetzt `calendar: null` oder einen gespeicherten,
versionierten Projekt-Arbeitskalender. `null` bedeutet nicht konfiguriert,
nicht heimlich Montag bis Freitag. Bestehende Aufgaben erhalten durch die
additive Migration `calendarMode: CALENDAR_DAYS` und behalten ihr bisheriges
Verhalten. Statistikversion 3 und gemessener Baufortschritt bleiben unveraendert.

Kalendervertrag:

- `PUT /api/projects/:id/work-calendar`: nur aktive ADMIN/MANAGER desselben
  Mandanten, nicht fuer archivierte/stornierte Projekte. Vollstaendiger Plan
  mit `version`, `reason`, `workingWeekdays`, `exceptions`. Anlage verlangt
  Version 0, Pflege den aktuellen gespeicherten Stand. Unveraenderter Plan
  mit passender Version ist ein No-op, veraltete Version ein Konflikt.
- `workingWeekdays`: mindestens ein, maximal sieben eindeutige ISO-Wochentage
  (1 Montag bis 7 Sonntag). Maximal 366 einzeln bezeichnete Datumsausnahmen
  insgesamt: echtes ISO-Datum ab 1900, `working` Boolean und Bezeichnung
  1–120 einzeilige Zeichen. Ein Datum darf nur einmal vorkommen. Eine Ausnahme
  setzt den Wochenplan ausser Kraft: arbeitsfrei oder zusaetzlicher Arbeitstag.
- Keine automatisch angenommenen gesetzlichen Feiertage, Bundeslaender,
  Betriebsferien, Mitarbeiterurlaube, Schichten oder Stundenkapazitaet.
  Die Fuehrung muss freie/zusaetzliche Tage ausdruecklich pflegen. Der Editor
  bietet bei Ersteinrichtung Mo–Fr nur als noch ungespeicherten Vorschlag an.
- Kalenderpflege ist eine Serializable-Transaktion mit aktuellem Versions-
  vergleich und unveraenderlichem Aenderungsjournal. Verursacher, Grund,
  Zeitpunkt und vollstaendiger Kalenderstand bleiben nachvollziehbar. Es gibt
  keinen Kalender-Loeschendpunkt. Beide Enden der Kalender-/Journal-FKs sind
  an Firma/Projekt bzw. einen Akteur derselben Firma gebunden.
- PROJECT zeigt die letzten zehn Aenderungen, SELF nur den gemeinsamen
  Kalender und Datumsausnahmen ohne Management-Aenderungsgruende oder Akteur.
  Es handelt sich um einen gemeinsamen Projektkalender, nicht um vertrauliche
  persoenliche Abwesenheiten; solche Informationen gehoeren nicht in die Labels.

Aufgaben waehlen `CALENDAR_DAYS` oder `WORKING_DAYS` ausdruecklich. Im
Arbeitstagsmodus muss bereits ein Kalender gespeichert sein; Plananlage/-pflege
verlangt dessen aktuelle `calendarVersion`. Status-only-Aktionen behalten die
vorherigen Rollen-/Vorgaengerregeln und lesen den aktuellen Kalender serverseitig.
Historische Anlageschluessel bleiben fuer Kalendertagsaufgaben kompatibel.
Arbeitstags-Anlageschluessel enthalten Modus und urspruengliche Kalender-Version;
ein bestaetigter alter Anlage-Replay bleibt auch nach Kalenderpflege derselbe
Datensatz, kein zweites Anlegen mit neu interpretiertem Plan.

Puffer zaehlt Tage nach dem Endtermin, niemals den Endtag selbst. Arbeitstags-
puffer ueberspringt freie Wochen-/Ausnahmetage; ein zusaetzlicher Arbeitssamstag
zaehlt. Puffer 0 endet weiterhin am eingetragenen Endtag. Nach dem jeweiligen
Vorgaengerpuffer folgt der naechste Kalender- oder Arbeitstag entsprechend dem
Modus der Folgeaufgabe. Berechnung in UTC-Kalendertagen verhindert DST-Drift.
Es wird keine Ausfuehrungsdauer oder Stundenzahl aus dem Zeitraum erraten.

Start/Ende auf einem freien Tag sind im Arbeitstagsmodus eigene Warnungen,
keine automatische Verschiebung und kein erfundener Ist-Termin. Kalenderpflege
berechnet aktuelle Pufferenden/Vorgaengerwarnungen neu, schreibt aber keine
Aufgaben-Termine, -Versionen oder -Historie um. Neue Aufgaben-Journal-Snapshots
halten den damaligen Modus, die Kalender-Version und das berechnete Pufferende
fest; alte Snapshots werden nicht nachtraeglich ergaenzt. Eine Kalenderpflege,
die einen gespeicherten Arbeitstagspuffer ueber Jahr 9999 verschieben wuerde,
wird abgewiesen; ein nicht mehr darstellbarer Folge-Start bleibt als Konflikt
gekennzeichnet. Fuer die Berechnung wird kein lokaler Ersatzkalender verwendet.

Die Zeitleiste skaliert auch Arbeitstagspuffer nach ihrem tatsaechlichen
Kalenderzeitraum, nicht nach der eingegebenen Anzahl: zwei Arbeitstage von
Freitag bis Dienstag belegen vier Kalendertage nach dem Endtag. Die Achse
bleibt ausdruecklich eine Kalenderachse. Schicht-/Stundenplanung und
Ressourcenkapazitaet sind dadurch nicht umgesetzt.

Die Erfassung verwendet firmen-/benutzer-/projektbezogene Sitzungsentwuerfe,
Schliessen-Rueckfrage und sperrt parallele Aufgaben-/Kalenderformulare. Eine
angefangene Datumsausnahme muss hinzugefuegt oder ausdruecklich geleert werden,
bevor der Kalender gespeichert wird. Doppelsubmit und blindes Wiederholen
unklarer Schreibausgaenge sind gesperrt. Neuer Kalenderstand ueberschreibt
Eingaben nicht still; veraltete Entwuerfe muessen geprueft werden. Bestaetigte
Speicherung mit Refreshfehler bleibt von unbestaetigter Speicherung getrennt.
Nach einem fehlgeschlagenen Neuladen bleiben Eingaben und Hinweise sichtbar;
der letzte gueltige Firmenstand ist als veraltet markiert und nicht schreibbar.
Kontowechsel/Unmount verwirft spaete UI-Antworten und Cache-Invalidierungen.

`20261014040000_project_work_calendar` fuegt Kalender-/Journaltabellen und den
expliziten Aufgabenmodus hinzu. SQL prueft Wochen-/Datumsausnahmen und
Firmen-/Projekt-FKs, schuetzt die Historie gegen UPDATE/DELETE und verbietet
Arbeitstagsaufgaben ohne gespeicherten Projektkalender. Keine bestehenden
Aufgaben werden auf Arbeitstage umgestellt, keine Firmendatenbank migriert.
Listen bleiben auf 1000 Aufgaben/Kandidaten begrenzt, Ausnahmen auf 366.
Backend, Migration und Aufgabenlisten-Vertrag Version 3 muessen koordiniert
eingefuehrt werden; dies ist keine bestehende Firmen-Rollout-Freigabe.

Gezielte Evidenz: 77 Projektservice-Tests, drei Frontend-Suiten / 102 Tests.
Die nativen isolierten PostgreSQL-Laeufe pruefen echte Kalenderanlage/-pflege,
Modus-/Pufferregeln, gleichzeitige Versionskonflikte, Kalender-Journal-Schutz,
SQL-Planguards, Altdatenerhalt und unveraendertes Wiederholungs-Deploy.
Eigene Cluster und synthetische Daten werden entfernt. Keine echte JWT-/
Gateway-, Web-/Windows-/Telefon-, Firmen-Upgrade-/Restore- oder fachliche
Schicht-/Kapazitaetsabnahme daraus ableiten.

Abschliessender Nachlauf: alle 155 verbindlichen Beta-Suiten / 1.339 Tests
bestanden ohne Auslassungen. Drei native eigene PostgreSQL-Laeufe bestehen;
der abschliessende enthaelt auch die ergaenzten SQL-Datums- und
Archiv-Schreibpruefungen. Cluster und synthetische Daten entfernt. Typecheck,
Lint-/Scope-, Produkt-/Import-/Inventar- und Artefaktpruefungen bestehen.
Normales `dist`, Installer, Update-Metadaten und `app.asar` bleiben
SHA256-identisch. Kein Firmen-Rollout oder gesamtes Build-/Installer-Gate.

## Planstunden und firmenweite Kapazitaeten vom 14.10.2026

Aufgabenlisten-Version 4 ergaenzt `plannedMinutes`: `null` bedeutet nicht
erfasst, 0 bedeutet ausdruecklich keinen Stundenbedarf. Ganze Minuten
0–600000, keine negativen/gebrochenen oder als String uebergebenen Minuten.
Weglassen bei Anlage bleibt unbekannt, beim Patch bleibt der gespeicherte
Wert erhalten; `null` leert den Schaetzwert. ADMIN/MANAGER pflegen den Plan
versioniert mit Grund und Journal, USER duerfen ihn nicht aendern. Er wird
niemals automatisch als Ist-Zeit, Kostenbuchung oder Abrechnung uebernommen.
UI akzeptiert z. B. 2:30 oder 2,5 Stunden; nur minutengenaue Dezimalwerte.
Vorherige Anlage-Fingerprints bleiben bei fehlender/null Planung kompatibel;
explizite 0 wird davon unterschieden. Historische Snapshots werden nicht
nachtraeglich mit geschaetzten Stunden versehen.

Der eigene Kapazitaetsvertrag Version 1 ist getrennt von Aufgabenlisten und
Statistikversion 3. `GET /api/projects/:id/capacity?start=YYYY-MM-DD&days=14`
liefert ein Fenster von 7, 14 oder 28 Tagen, standardmaessig 14 Tage ab dem
aktuellen Berliner Wochenmontag. Die Ansicht bezieht sich auf das Team dieses
Projekts; dessen bekannte Last wird aus allen offenen zentralen Aufgaben
aller nicht archivierten, nicht stornierten/abgeschlossenen Projekte derselben
Firma ermittelt. Pausierte Projekte reservieren weiter ihren gespeicherten
offenen Plan, bis dieser bewusst geaendert wird. Keine Vermischung von Firmen.

Die Lastverteilung ist ausdruecklich `EVEN_ELIGIBLE_DAYS_IN_TASK_SPAN`:

- Nur TODO/IN_PROGRESS, kein Storno oder Erledigt. Start/Ende zaehlen mit.
  CALENDAR_DAYS verteilt auf jeden Tag, WORKING_DAYS auf Arbeitstage des
  gespeicherten Projektkalenders einschliesslich Datumsausnahmen.
- Ganze Minuten werden gleichmaessig ueber den vollstaendigen Aufgabenzeitraum
  verteilt; Restminuten gehen an die fruehesten passenden Tage. Ein kleines
  Ansichtsfenster aendert die Verteilung nicht. Puffer fuegt keine Arbeit hinzu.
- Fehlende Planstunden bleiben `missingPlans`, positive Minuten ohne einen
  passenden Arbeitstag `unallocatedTasks`/`unallocatedMinutes`. Letztere
  bezeichnen den nicht terminierbaren Gesamtbedarf dieser Aufgabe, nicht
  erfundene Arbeit an den freien Tagen. Bekannte Teillast wird nicht als
  vollstaendige Last ausgegeben.
- Kalender-/Ist-Zeit-Eintraege werden nicht zusaetzlich abgezogen oder als
  Arbeit erfunden. Keine intrataeglichen Uhrzeiten, Schichten, Maschinen-
  Ressourcen, persoenlichen Abwesenheitsgruende, automatische Terminverschiebung
  oder kapazitaetsoptimierte Zuweisung.
- Die Rechnung zaehlt Wochenbloecke und Datumsausnahmen, statt mehrjaehrige
  Plaene fuer jedes kleine Fenster Tag fuer Tag zu expandieren. DST- und
  Fenster-Schnitttests sichern dieselbe minutengenaue Verteilung ab.

Kapazitaetsprofile sind firmenweit pro Benutzer, nicht pro Projekt addiert:
`PUT /api/projects/:id/capacity/:userId` speichert sieben ausdrueckliche Tages-
budgets Montag–Sonntag und maximal 366 eindeutige Datumsausnahmen. Jeweils
0–1440 ganze Minuten. 0:00 ist keine Verfuegbarkeit, fehlendes Profil bleibt
unbekannt und wird nicht zu einer angenommenen 40-Stunden-Woche. Der Editor
verlangt alle sieben Tageswerte; es gibt keinen vorab gespeicherten Standard.
Datumsausnahmen ersetzen das Tagesbudget. Sie enthalten keine privaten
Urlaubs-/Krankheitsgruende. Das aktuelle Profil gilt im ausgewaehlten Fenster;
dies ist keine historische Personal-/Schichtabrechnung mit Gueltigkeitsperioden.

Pflege verlangt aktive ADMIN/MANAGER, aktives Konto und aktive Teamzuordnung
der Zielperson in dem gewaehlten Projekt. Archivierte/stornierte/abgeschlossene
Projekte sind schreibgesperrt. Fremde oder nicht mehr verfuegbare Personen
koennen nicht mittels uebergebener IDs bearbeitet werden. Anlage erwartet
Version 0, Aenderungen den aktuellen Stand und einen einzeiligen Grund
1–500 Zeichen. No-op mit aktueller Version erzeugt keinen neuen Journalstand;
veraltete Versionen und konkurrierende Updates sind Konflikte. Profil und
Snapshot-Journal werden in derselben Serializable-Transaktion geschrieben.

PROJECT zeigt die Teammitglieder samt eigenen Profilen/letzten zehn Gruenden;
SELF nur das eigene Profil und die eigene aggregierte Last, keine fremden
Mitarbeiter oder Managementgruende. Die Last aus anderen Projekten wird nur
als Summe gezeigt, nicht als fremde Aufgaben-/Kunden-/Finanzdaten. PROFILE-
Zugehoerigkeit erhoeht keine allgemeinen Profil-/Finanzrechte. Entfernte
Teamzuordnungen und inaktive Konten bleiben erkennbar; inaktive Konten werden
nicht als nutzbare Kapazitaet gerechnet. Ein entfernter Projektbeitritt gilt
nicht als vollstaendige Projektplanung, auch wenn ein Firmenbudget besteht.

Pro Tageszeile stehen bekannte Firmenlast, Anteil dieses Projekts, verfuegbare
Minuten und `max(0, bekannte Last - Budget)`. Ueberlastung wird ueber einzelne
Tage summiert, nicht durch freie Zeit an anderen Tagen verdeckt. Fehlendes/
inaktives Profil liefert `availableMinutes`/`overloadMinutes: null`, nicht 0.
Bei Luecken steht ausdruecklich bekannte Mindestueberlastung. `complete`
bezieht sich nur auf Profil, aktive Zuordnung und bekannte zugewiesene Aufgaben
im Fenster; es ist keine Vollstaendigkeitszusage fuer die ganze Firma.
Offene unzugewiesene Aufgaben des aktuellen Projekts erscheinen separat;
unzugewiesene Aufgaben anderer Projekte werden keiner Person zugerechnet.

Clientvertraege pruefen Quelle, Firma/Benutzer/Projekt/Sicht, Zeitraum, eindeutige
Personen, sieben Tagesbudgets, vollstaendige Tageszeilen und exakte Summen/
Ueberlastungen. Veraltete oder widerspruechliche Antworten werden abgewiesen.
Schreibaufrufe haben keine automatischen Wiederholungen. Scoped Caches werden
nach Plan-/Status-, Projektkalender-, Team-, Profil- und bestaetigten Projekt-
Lebenszyklusaenderungen erneuert; spaete Antworten nach Kontowechsel nicht in
den neuen Kontext uebernommen. Die Kapazitaetserfassung hat typisierte scoped
Entwuerfe, Schliessen-Rueckfrage, Versionskonfliktschutz und klare Trennung
unbestaetigter Speicherung gegen bestaetigte Speicherung mit Refreshfehler.
Letzter geladener Stand und Eingaben bleiben bei einem Lesefehler sichtbar,
sind aber als veraltet markiert und nicht schreibbar. Aufgaben-, Kalender-
und Kapazitaetsformulare sind gegen paralleles Bearbeiten gesperrt.

`20261014050000_project_capacity` ergaenzt nur nullable Planminuten und neue
Kapazitaets-/Journaltabellen. Zusammengesetzte Fremdschluessel binden Personen
und Journalakteure an dieselbe Firma. SQL prueft Minuten-/Datumslimits und
schuetzt die Historie vor UPDATE/DELETE. Keine vorhandene Firma migriert,
keine alten lokalen Personalannahmen oder Ist-Zeiten automatisch uebernommen.
Kapazitaetsfenster sind auf 200 Projektteam-Zuordnungen, 5000 relevante
firmenweite Aufgaben und 500 benoetigte Projekt-Arbeitskalender begrenzt;
darueber Fehler statt stiller Teilrechnung. Kalender werden einmal gebuendelt
je betroffenem Projekt geladen, nicht mit jedem Aufgaben-Datensatz wiederholt.
Aufgaben-/Kalendergrenzen bleiben unveraendert. Migration, Backend und neuer
Clientvertrag muessen vor einem Firmen-Rollout koordiniert eingefuehrt werden.

Gezielte Evidenz: 91 Projektservice-Tests und sechs Frontend-Suiten mit
167 Tests. Native isolierte PostgreSQL-Laeufe pruefen echte Planminuten,
firmenweite Budgets, Last aus zwei Projekten, persoenliche Sicht, Archiv-/
Restore-Auswirkung, gleichzeitige Profilupdates, SQL-Fremdschluessel-/Minuten-/
Journal-Schutz, Altdatenerhalt und unveraendertes Wiederholungs-Deploy.
Ein vorheriger isolierter Lauf scheiterte an einem falschen Test-Anlagewert
fuer das bestehende Teamprotokoll (Version null statt 0); der Test wurde an
den bestehenden Vertrag angepasst, keine Schutzregel abgeschwaecht.
Echte JWT-/Gateway-/Web-/Windows-/Telefon-, Firmen-Upgrade-/Restore- und
fachliche Personal-/Schicht-/Plan-Ist-Abnahme bleiben gesondert erforderlich.

Abschliessender Nachlauf: alle 157 verbindlichen Beta-Suiten / 1.384 Tests
ohne Auslassung, Dienst-/Test-/Pruefcode- und Frontend-Typecheck bestanden.
Vier eigene native PostgreSQL-Laeufe bestehen; der letzte prueft die
optimierte Minutenverteilung mit gemischten Arbeits-/Kalendertagsaufgaben
und gebuendeltem Projektkalender-Laden. Testcluster und synthetische Daten
sind entfernt; vorhandene Anwendungsdatenbanken blieben unangetastet.

## Projekt-Stundenbudget und freigegebene Ist-Zeit vom 15.10.2026

`GET /api/projects/:id/hours-comparison` ist ein eigener, nur lesender
Vertrag Version 1, Quelle `central_project_hours`. Aufgabenlisten-Version 4,
Kapazitaetsvertrag Version 1 und Statistikversion 3 bleiben unveraendert.
Keine Query-Parameter, lokalen Ersatzwerte oder automatische Wiederholung.
Eine Repeatable-Read-Transaktion liest aktiven lokalen Akteur, Firmenprojekt,
Aufgaben und zentrale Zeitnachweise in einem konsistenten Snapshot.
`private, no-store` verhindert oeffentliches Zwischenspeichern.

Die fachliche Bedeutung ist ausdruecklich:

- Plan: alle aktuellen nicht stornierten Aufgaben dieser Sicht, einschliesslich
  erledigter und zukuenftiger Aufgaben. Ganze Planminuten 0–600000 je Aufgabe.
  Bekannte Teilminuten, erfasste/fehlende Schaetzungen und stornierte Aufgaben
  werden getrennt gezaehlt. Vollstaendiges `budgetMinutes` nur bei mindestens
  einer nicht stornierten Aufgabe und ohne fehlende Schaetzung; sonst null.
- Ist: nur freigegebene zentrale `ProjectLaborEntry`-Minuten bis zum Berliner
  Stichtag. Offene und stornierte Minuten/Anzahlen werden separat gezeigt.
  Keine additionale Uebernahme aus Arbeitszetteln, lokalem Planungsspeicher,
  Anwesenheit oder Ist-Kosten. Fehlende Erfassung ist keine bestaetigte Nullarbeit.
- `deltaMinutes` = freigegebene Minuten minus vollstaendiges Gesamtbudget.
  `remainingMinutes` = `max(0, budgetMinutes - freigegebene Minuten)`, nicht
  geschaetzter Restaufwand. Verbrauch in Basispunkten nur bei positivem vollstaendigem
  Budget; bei null oder ausdruecklichen 0 Minuten kein Prozentwert. Werte
  ueber 100 Prozent bleiben moeglich und werden nicht abgeschnitten.
- Kein Soll bis heute, keine Earned-Value-/Baufortschrittskennzahl und kein
  eingefrorener Angebots-/Freigabestand. Die aktuelle Aufgabenplanung kann
  sich aendern; damit auch der Vergleich, ohne Aenderung der Ist-Zeit.
- Zeitbuchungen haben noch keinen Aufgaben-Fremdschluessel. Daher
  `PROJECT_ONLY_NO_TASK_MATCH`: keine vermeintlich automatische Zuordnung
  nach Titel, Mitarbeiter oder Datum, keine Kosten-/Lohnwerte in diesem Bericht.
- Monatstabelle ordnet nach Leistungsmonat und aktuellem Freigabestatus,
  nicht Buchungs-/Freigabedatum. Stornos ausgeschlossen, genaue Abstimmung
  mit den freigegebenen/offenen Gesamtwerten. Kein historischer Monatsabschluss,
  keine Monats-Sollwerte oder BWA. Monate ohne aktive Buchung werden nicht
  als angeblich vollstaendig erfasste Nullmonate eingefuegt.

ADMIN/MANAGER sehen PROJECT, USER nur SELF: aktuell eigene Aufgaben und eigene
Projektzeitbuchungen. Ein Zuständigkeitswechsel veraendert diesen Plananteil;
das ist kein historischer persoenlicher Leistungsnachweis. Eigene alte Zeiten
bleiben auch ohne aktuelle Teammitgliedschaft lesbar. Es werden keine fremden
Aufgaben-/Personen-IDs, Titel, Journalgruende, Kostensaetze oder Finanzdaten
projiziert. Inaktive/fremde/unpassende Akteure sind gesperrt; Fremdprojekte
geben 404. Archivierte oder abgeschlossene Projekte bleiben lesbar, ohne
ihre Nachweise zu veraendern. Bestehende Projekt-/Finanzrechte werden nicht
durch eine Teamzuordnung erweitert.

Harte Grenzen: 1000 Aufgaben und 10000 Zeitbuchungen je sichtbarem Projekt.
Ueberschreitungen, doppelte Quell-IDs, ungueltige Minuten/Status-/Datums- oder
Freigabe-/Stornokombinationen liefern 503 statt stiller Teilsummen oder
erfolgreicher Nullberichte. Der Client prueft exakt die Version/Quellmerkmale,
Firma/Projekt/Benutzer/Sicht, Datums-/Mengenlimits, Planvollstaendigkeit,
Abweichung/Restbudget/Verbrauch und eindeutige absteigende Monatswerte samt
Summen. Auch unerwartete Datenfelder werden abgewiesen.

Der gemeinsame Web-/Desktop-Baustein sitzt in Aufgabenplanung und zentralem
Arbeitszeitbereich. Query-Cache und Oberflaeche sind nach Firma, Benutzer,
Rolle und Projekt getrennt. Task-Schreibbestaetigungen und bestaetigte
Zeiterfassung/Freigabe/Storno erneuern den betreffenden Stundenvergleich,
auch wenn die danach folgende Arbeitszeit-Listenabfrage scheitert.
Unbestaetigte Aktionen werden nicht als Speicherung ausgegeben. Alte
Kontokontexte/Unmount koennen keine neuen Kontocaches erneuern; spaete
Leseantworten erscheinen nicht im neuen Kontext. Ein Refreshfehler behaelt
den letzten eigenen Vergleich sichtbar, aber ausdruecklich als veraltet.

Gezielte Evidenz: sechs Frontend-Suiten / 142 Tests, davon 44 Faelle in den
zwei neuen API-/UI-Suiten und fuenf zusaetzliche Cache-/Bestaetigungsfaelle.
101 Projektservice-Tests, davon zehn neue Domain-/HTTP-Faelle, und erweiterter
Frontend-/Dienst-/Test-/Pruefcode-Typecheck bestehen. Ein eigener nativer
PostgreSQL-Lauf prueft echte Aufgaben-/Zeitquellen, bekannte/fehlende Budgets,
zwei getrennte Projekte, offene/freigegebene/stornierte Zeiten, Monatswerte,
SELF, Archiv/Restore und die unveraenderte additive Upgrade-/Repeat-Deploy-
Strecke. Eigener Cluster und synthetische Daten sind entfernt.

Diese Erweiterung liest vorhandene Modelle; keine weitere Migration.
Die vorausgesetzte Aufgaben-/Planstundenmigration ist damit nicht fuer
bestehende Firmen freigegeben. Kein normaler Build/Installer erneuert, keine
Firmendaten migriert. Echte JWT-/Gateway-/Web-/Windows-/Telefon-Abnahme,
fachliche Stunden-/Kostenabstimmung, Aufgaben-Ist-Verknuepfung, eingefrorene
Planbasis, Restaufwandsprognose und Firmen-Upgrade-/Restore bleiben offen.

Abschliessender Nachlauf am 15.10.2026: alle 159 verbindlichen Beta-Suiten /
1.433 Tests bestehen ohne Auslassung. Lint-/Typecheck-/Scope-, Produkt-/
Import-/Inventar-, Changeset-Diff-, Artefakt-Hygiene und nur lesender Release-
Dokumentabgleich bestehen. Keine Release- oder vorhandene Firmenfreigabe.

## Ausdrueckliche Aufgaben-Zeitzuordnung vom 15.10.2026

Neue Zeitnachweise koennen bei `POST /api/projects/:id/labor` optional ein
`taskId` erhalten. Weglassen oder null bleibt ausschliesslich Projektzeit;
keine Titel-/Personen-/Datumssuche und keine automatische Altdaten-Zuordnung.
Der Bezug ist Teil der unveraenderlichen Buchungsquelle, nicht nachtraeglich
umstellbar. Korrektur ueber Storno und bewusste Neuerfassung mit eigenem
Anlageschluessel. Freigabe/Storno akzeptieren kein Aufgabenfeld und erhalten
den urspruenglichen Bezug. Der Anlagenaudit enthaelt den bewussten Bezug.

ADMIN/MANAGER duerfen aktive Mitarbeiter ausdruecklich auf jede nicht
stornierte Aufgabe desselben Firmenprojekts buchen, auch als Nachtrag zu
erledigten Aufgaben. Das ist keine automatische Aenderung der Zustaendigkeit.
USER duerfen nur eigene Zeiten auf aktuell eigene Aufgaben mit aktiver
Projektteam-Zuordnung erfassen. Fremde/stornierte/unverfuegbare Aufgaben
geben 409, anderer Mitarbeiter fuer USER 403. Gebundene Parameter und
`FOR SHARE` auf der ausgewaehlten Aufgabe schuetzen die Pruefung gegen
gleichzeitige Aufgaben-Status-/Zustaendigkeitsaenderungen bis zum Commit.
Aufgabentermine begrenzen ein tatsaechliches Leistungsdatum nicht automatisch;
die vorhandene Zukunfts-/Minuten-/Tageslimitpruefung bleibt bestehen.

Aufgabenbezug gehoert zum Replay-Vergleich mit Projekt, Mitarbeiter, Datum,
Minuten und Taetigkeit. Gleicher Schluessel mit geaendertem Bezug ist 409,
kein Umhaengen oder zweiter Datensatz. Alte unzugeordnete Schluessel bleiben
bei weggelassenem/null Bezug kompatibel. Bestehende Bewertungs-/Kostenregeln,
belegter interner Kostensatz und Stornonachweis werden nicht veraendert.
Neue Erfassung ist in archivierten oder stornierten Projekten gesperrt;
historisches Replay und Lesen bleiben moeglich. Bereits gespeicherte Zeiten
koennen weiter mit den bestehenden Rollen verbindlich freigegeben/storniert
werden, ohne ihre Quelle zu aendern.

Additive Migration `20261015010000_project_labor_task`: nullable Bezug und
Index, zusammengesetzter Fremdschluessel Firma/Projekt/Aufgabe mit RESTRICT.
Historische Zeilen bleiben null und ansonsten bytegleich. Der vorhandene
JSON-Gesamtvergleich im SQL-Quellschutz schuetzt auch das neue Feld gegen
UPDATE, einschliesslich offener Zeiten; physisches Loeschen bleibt gesperrt.
Kein bestehender Firmenbestand wurde migriert. Migration, Dienst und Client
koordiniert einfuehren: finanzielle Arbeitszeitliste jetzt Version 2 mit
explizitem `taskId`; die bisherige SELF-Arbeitszeitprojektion bleibt Version 1
ohne Finanzwerte und ohne Aufgaben-ID, damit fruehere Zuordnungen keine heute
fremden Aufgabenkennungen offenlegen. Projekt-Stundenvergleich bleibt Version 1.

Eigener Lesevertrag `GET /api/projects/:id/task-hours`, Version 1, Quelle
`central_task_hours`, `EXPLICIT_IMMUTABLE_TASK_ID`. Eine Repeatable-Read-
Transaktion liest aktive Firmenidentitaet, Projekt, sichtbare Aufgaben und
Zeitnachweise. Alle Quellen sind auf 1000 Aufgaben/10000 Buchungen begrenzt,
ungueltige oder fehlende Quellen liefern Fehler statt stiller Teilsummen.
Jede Buchung zaehlt genau einmal in sichtbarer Aufgabe, `unassigned` oder
`outsideView`. MANAGEMENT erwartet alle Projektaufgaben, fehlender verknuepfter
Aufgabensatz ist ein Quellfehler. SELF zeigt nur aktuelle eigene Aufgaben und
eigene Zeiten; alte eigene Verknuepfungen ausserhalb dieser Sicht werden
ohne IDs/Titel/Personen/Finanzwerte als undurchsichtige Summe weitergefuehrt.

Je Aufgabe: aktueller Titel/Status/nullable Plan, getrennte freigegebene,
offene und stornierte Zeitnachweise sowie bekannte Budgetabweichung.
Fehlender Plan oder stornierte Aufgabe: Vergleich null. Explizite Nullstunden:
Abweichung moeglich, Prozentwert null. Plan der Aufgabe ist kein eingefrorener
Angebotsstand. SELF-Ist zeigt nur eigene Teilnachweise, nicht alle Mitarbeiter-
stunden dieser Aufgabe; keine Aufgaben-Fertigstellungs-/Restaufwandsaussage.
Bei Storno einer Aufgabe bleiben nicht stornierte Zeiten echte Projektzeit,
obwohl deren Planbudget ausgeschlossen ist. API-/UI-Pruefung stimmt alle
sichtbaren/unsichtbaren/unzugeordneten Teilmengen exakt mit Gesamtzahlen ab.

Gemeinsame Web-/Desktop-Ansicht mit maximal 20 zusaetzlichen Tabellenzeilen
je bewusster Erweiterung, eigenen Konto-/Rollen-/Projekt-Caches, manueller
Aktualisierung und sichtbarem Veraltet-Hinweis bei Refreshfehler. Bestaetigte
Aufgaben-/Zeit-Schreibvorgaenge erneuern Projekt- und Aufgabenstunden zusammen;
alte Kontokontexte koennen neue Caches nicht erneuern.

Die interne Erfassungsoberflaeche ist ADMIN/MANAGER vorbehalten. Auswahl der
Aufgabe ist optional, Minuteneingabe ohne erfundene 480-Minuten-Vorgabe.
Fehlgeschlagene Aufgabenabfrage erlaubt keine geratene Zuordnung; unzugeordnete
Projektzeit bleibt bewusst moeglich. Scoped typisierte Sitzungsentwuerfe
bewahren Eingaben, Aufgabenwahl und Anlageschluessel auch nach unbestaetigter
Anlage/Schliessen/Unmount. Nicht mehr verfuegbare Entwurfsaufgabe sperrt
Speichern, bis der Benutzer den Bezug bewusst aendert. Doppelklick-Sperre ist
synchron. Eigenstaendige Mitarbeiter-/Handy-Erfassung ist noch ein naechster
UI-Schritt; die eigene Backend-Berechtigung und readonly Sicht sind geprueft.

Nachgewiesen: alle 161 Beta-Suiten / 1.481 Tests ohne Auslassung, 48 neue Faelle.
Sieben gezielte Suiten / 161 Tests, 111 Dienst-Tests samt erweitertem Dienst-/
Test-/Pruefcode-Typecheck. Zwei eigene native PostgreSQL-Laeufe bestehen,
der letzte mit gleichzeitiger Anlagewiederholung (ein Datensatz, 201/200),
Altdatenerhalt/null Bezug, echten HTTP-/Prisma-Verknuepfungen, Freigabe/Storno,
SQL-Unveraenderlichkeit/Fremdschluesseln/Loeschschutz, SELF nach Neuzuordnung,
Archivschutz und unveraendertem Wiederholungs-Deploy. Cluster und synthetische
Daten entfernt; vorhandene Anwendungsdatenbanken unangetastet. Nach einer
rein strukturellen Hook-Abhaengigkeitskorrektur bestehen alle sieben gezielten
Suiten erneut. Keine normale Build-/Installer-Erneuerung oder reale Benutzer-
und Mehrgeraete-Abnahme aus diesen Pruefungen ableiten.

## Eigene Mitarbeiter-Zeiterfassung vom 16.10.2026

Im zentralen Modus: Projekte -> Projektdetail -> Aufgaben -> Meine Projektzeiten.
Aktive USER erhalten eine eigene, im gemeinsamen Web-/Desktop-Code angebundene
Erfassung. Datum, tatsaechliche Arbeitsdauer und Taetigkeit sind ausdruecklich
einzugeben; eine aktuell eigene Aufgabe ist optional. Keine vorbelegten
Pauschalstunden, Mitarbeiterwahl, Kostensaetze oder Freigabeschaltflaechen.
Minutengenaue Eingabe als Stunden:Minuten oder Dezimalstunden. Responsive
Formulare und Karten mit grossen Bedienelementen, anfangs 20 Nachweise, bewusst
erweiterbar. Das ist noch keine Sicht-/Bedienabnahme am echten Telefon.

Neuer Lesevertrag `GET /api/projects/:id/my-labor`: Version 1, Quelle
`central_personal_labor`, ausschliesslich SELF. Die Gateway-Identitaet wird
auf ein aktives USER-Konto derselben Firma abgebildet. Repeatable-Read liest
Projekt, Mitgliedschaft, eigene Buchungen und aktuell eigene nicht stornierte
Aufgaben. Keine Query-Filter oder frei waehlbare Personen. Fremdprojekt 404,
falsche/fehlende lokale Identitaet 403, unbekannte Filter 400; Ausfall,
Quellfehler oder Ueberschreitung von 1000 Aufgaben/10000 Nachweisen sind Fehler
statt erfolgreicher Teil- oder Nullberichte. Antworten `private, no-store`.

Die Datenbankabfrage der persoenlichen Liste selektiert keine Kostenfelder.
Antworten enthalten weder interne Saetze/Betraege/Waehrung, fremde Personen,
Erstellerkennungen noch gespeicherte Aufgaben-IDs alter Buchungen. Aktuelle
Aufgabenwahl umfasst nur eigene Aufgaben; ehemalige fremde Links bleiben
verborgen. `ownRequestKey` wird nur fuer selbst angelegte eigene Nachweise
ausgegeben, bei Fuehrungsnachtraegen null. `canCancel` gilt nur fuer PENDING.
Frontend validiert exakte Feldlisten, Firma/Projekt/Betrachter/Personal-ID,
Datums-/Statuskombinationen, eindeutige IDs/Schluessel und exakte Summen.

Anlage und Storno verwenden die bestehenden atomaren Arbeitszeit-Endpunkte,
keine zweite Zeittabelle oder parallele lokale Ist-Quelle. Verschaerfung:
JEDE neue USER-Buchung braucht jetzt eine aktive Projektteam-Mitgliedschaft,
auch ohne Aufgabenbezug. Bei Aufgabenbezug ist zusaetzlich die aktuelle eigene
Zustaendigkeit erforderlich. ADMIN/MANAGER-Regeln bleiben unveraendert. Neue
Anlage in archivierten/stornierten Projekten ist gesperrt. Entfernte Mitglieder
koennen ihre eigenen Nachweise weiterhin lesen, eigene offene Zeiten begruendet
stornieren und bereits gespeicherte identische Anlageschluessel wiederholen.
Freigegebene eigene Zeiten bleiben durch USER unveraenderbar/nicht stornierbar.
Tageslimit projektuebergreifend 1440 Minuten: technische Plausibilitaet, keine
arbeitsrechtliche Pruefung. Kein Timer, Beginn/Ende/Pausen oder Lohnabrechnung.

Typisierte Sitzungsentwuerfe sind nach Firma/Benutzer/Projekt und fuer Storno
zusaetzlich nach Buchung getrennt. Anlage bewahrt den urspruenglichen Schluessel
und nach unklarer Antwort den unveraenderlichen Sendekoerper, einschliesslich
Aufgabenwahl. Kein automatischer Schreibretry, kein frischer Schluessel nach
unklarem Ergebnis. Ein bewusstes Wiederholen sendet genau dieselbe Buchung.
Manuelles Nachladen kann einen selbst erstellten Nachweis ueber Schluessel und
uebereinstimmende Datums-/Minuten-/Taetigkeitsdaten bestaetigen. Fehlender
Nachweis allein entsperrt den Entwurf nicht; abweichender Inhalt verlangt
Klaerung statt stiller Uebernahme. Eine eindeutige erste 4xx-Ablehnung erlaubt
Korrektur, ist aber keine Speicherbestaetigung.

Storno bewahrt Grund, Version und ungeklaerten Zustand als eigenen Entwurf;
ein inzwischen freigegebener/geaenderter Stand sperrt den veralteten Vorgang.
Nachladen erkennt ein inzwischen bestaetigtes Storno, ohne den Nachweis zu
loeschen. Schliessen bei Eingaben fragt nach; auch ein geschlossener ungeklaerter
Anlageversuch bleibt als unsicherer Vorgang geschuetzt. Sitzungsentwuerfe sind
kein Backup und keine Offline-Synchronisation. Ausfall behaelt Eingaben/letzten
Stand, blockiert neue Schreibaktionen statt lokale Ersatzzeiten zu erfinden.

Synchroner Schreiblock verhindert Doppelklicks. Aufgaben-/Planungsformulare
sind waehrend eigener Erfassung gesperrt und umgekehrt. Bestaetigte Zeiten
erneuern eigene Liste, Projekt-/Aufgabenstunden und Statistik; geaenderte
Aufgaben/Teams erneuern die eigenen Auswahlmoeglichkeiten. Kontowechsel,
Rollenwechsel und Unmount verhindern spaete Rueckmeldungen/Invalidierung im
neuen Kontext. Keine neue Migration; der zuvor dokumentierte Aufgabenbezug
benoetigt weiterhin die koordinierte additive Einfuehrung. Keine vorhandene
Firma, normale Installation oder externe Beta wurde hier ausgerollt.

Nachweis am 16.10.2026: alle 163 verbindlichen Beta-Suiten / 1.540 Tests ohne
Auslassung (59 neue Faelle), vier gezielte Suiten / 127 Tests. 116 Projekt-
service-Tests samt erweitertem Typecheck bestehen. Der erfolgreiche eigene
native PostgreSQL-Lauf prueft persoenliche Projektion ohne Kosten, eigene
Schluessel vs. Fuehrungsnachtraege, echte Fremdfirma, Mitgliedschaftsentzug,
unzugeordnete Neuanlage-Verweigerung, identisches Replay, eigene offene
Stornierung, Archive und die bisherige Upgrade-/Quellschutz-/Planungsbasis.
Testcluster und synthetische Daten entfernt; Anwendungsdatenbanken unangetastet.
Zwei vorherige erweiterte Native-Laeufe stoppten an falschen Testfixture-
Annahmen (USER-Header fuer MANAGER-Identitaet; nicht erlaubtes Teamfeld);
diese Erwartungen/Payloads wurden korrigiert, nicht die Produktionsguards.
Frontend-/Dienst-/Pruefcode-Typecheck, normaler/gezielter Lint und Scope-Gates
bestehen. Das ersetzt weder echte JWT-/Geraeteabnahme noch Firmenfreigabe.

## Praxispruefung und Projekt-Finanzschutz vom 16.10.2026

Die eigene Zeitenliste allein war kostenfrei, die allgemeine Projektliste und
das Projektdetail lieferten USER aber weiterhin Budget und finanzielle
Belegrelationen. Behoben: USER erhalten eine ausdrueckliche Projekt-Feldliste
ohne Budget, Kosten-/Rechnungsbetraege, Angebotsbezug, Rechnungs-/Angebots-/
Lieferscheinrelationen oder kuenftige nicht freigegebene Felder. Finanzielle
Relationen werden fuer USER nicht mitgeladen. ADMIN/MANAGER behalten ihre
bisherige Projektion. Kunden-/Standort-/Terminangaben bleiben verfuegbar.
Keine neue Migration; Backend und Client koordiniert aktualisieren.

Projektoberflaeche blendet fuer nicht finanzberechtigte Konten Gesamtbudget,
Budgetkarten/-verteilung/-detail und Rechnungserzeugung aus. Fehlende Werte
werden nicht als 0,00 EUR angezeigt. Aufgaben/Eigenzeiten bleiben erreichbar.
Das ist eine begrenzte Projektkorrektur, keine pauschale Rechtefreigabe aller
anderen App-Module. Zusaetzliche Produktionshandler-/Oberflaechentests pruefen
auch die erhaltenen Finanzdaten fuer berechtigte Leitungskonten.

Die echte Browser-Sichtpruefung deckte zudem ein zu schmal bleibendes Fenster
nach Handy->Desktop-Wechsel auf. Automatische Dialoge erhalten beim Wechsel
ihre gewaehlte Startbreite zurueck; manuelle Groessen bleiben erhalten, soweit
sie ins Fenster passen. Projektreiter richten die Spalten an ihrer eigenen
verfuegbaren Breite aus, nicht nur an der Bildschirmbreite. Regressionstests
pruefen 390->320->1440 Pixel und anschliessende manuelle Skalierung.

Neue wiederholbare Pruefung `pnpm test:personal-project-labor-browser` sowie
`pnpm test:personal-project-labor-desktop` (Backend-Verzeichnis). Letztere
benoetigt das getrennte Paket aus `pnpm build:local-beta-desktop`. Echte lokale
Supabase-Anmeldungen, Produktions-Gateway/Projekt-Router und jeweils neu
migrierte Wegwerfdatenbank, keine gemockten Geschaeftsdaten. Nur Loopback;
unerwartete externe Browseranfragen werden gesperrt. Web-Labor liest keine
Umgebungsdateien und beobachtet keine generierten Build-/QA-Verzeichnisse.

Geprueft: USER A/B und Leitung, fremde Firma, manipulierte Header, fehlende
Mitgliedschaft, eigene Aufgabenwahl, leere Dauer statt Pauschalstunden,
320/390/1440-Pixel-Ansichten, Schliessrueckfrage, Sitzungsentwurf nach echter
Ab-/Anmeldung und kein Entwurf/fremde Zeit beim anderen Mitarbeiter. Ein
gezielter Antwortabbruch NACH echtem Datenbank-Commit erzeugt den ungeklaerten
Zustand; erneutes Lesen bestaetigt exakt einen 150-Minuten-Eintrag. Eigenes
Storno behaelt den Nachweis. Weitere 45 Minuten werden durch Leitung fuer
35,50 EUR/h freigegeben: genau 26,63 EUR interner Ist-Kostennachweis, nicht
26,625 EUR oder eine doppelte Buchung. USER kann diesen Nachweis nicht
stornieren und erhaelt keine Kostenfelder. Das Windows-Labor prueft auch
Neustart mit persistierter zentraler Sitzung. Schmale Fenster sind Browser-
Viewportpruefungen, keine Abnahme auf einem echten Telefon.

Alle 163 Beta-Suiten / 1.543 Tests ohne Auslassung, 117 Projektservice-Tests,
33 gezielte Fenster-/Projekt-UI-Tests, Frontend-/Dienst-/Pruefcode-Typecheck und
Lint/Scope bestehen. Native PostgreSQL-Probe erneut erfolgreich, einschliesslich
Finanzredaktion bei echten Projektabfragen. Bestehendes Einkaufs-/Arbeitszeit-
Gateway-Labor besteht nach expliziter Teamzuordnung im alten Testfixture weiter.
Das ist keine Migration einer vorhandenen Firma oder generelle Marktfreigabe.
