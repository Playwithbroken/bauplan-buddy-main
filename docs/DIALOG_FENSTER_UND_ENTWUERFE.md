# Fenster und Zwischenentwürfe · 06.10.2026

> **Umsetzungsjournal, keine aktuelle Arbeitsliste.** Das Titeldatum beschreibt
> den Beginn; spaetere Nachweise sind einzeln datiert. Aktuellen Umfang und
> letzten Pruefstand ueber die [Dokumentationsuebersicht](README.md) nachsehen.

## Umgesetzter gemeinsamer Standard

`DialogFrame` öffnet mittig, mit einer zum jeweiligen Formular gewählten Startbreite
und einer an den Inhalt angepassten Höhe. Lange Inhalte scrollen innerhalb des
Fensters; Kopf und Fuß bleiben erreichbar. Auf großen Bildschirmen lässt sich das
Fenster an der Titelzeile verschieben, an Rändern/Ecken skalieren, maximieren,
minimieren und wieder auf Inhaltsgröße zurücksetzen. Beim Minimieren bleiben die
Formular-Komponenten montiert. Größen und Positionen werden beim Bildschirmwechsel
begrenzt, auch bei Mindestbreiten, die größer als ein Handy sind.

Die gemeinsamen zentralen Dokumentdialoge verwenden jetzt diesen Rahmen. Ein
einzelner Rechnungs-Positionseditor startet nicht mehr grundsätzlich im Vollbild.
Eingabefenster lassen sich innerhalb der Anwendung bewegen. Eigene Betriebssystem-
Fenster sind nur für ausdrücklich zugeordnete Ansichten vorgesehen; ein generischer
Formulardialog wird nicht ohne Datenübergabe abgelöst oder dabei geschlossen.

Die bisherigen Öffnungs-Keyframes konnten die berechnete Transform-Position kurz
überschreiben. Für manuell positionierte Fenster sind diese Animationen deaktiviert.

## Schließen und Sicherung

- Der gemeinsame `Dialog` fragt bei geänderten Eingaben vor X, Escape und dem
  regulären Schließpfad. Eine abgelehnte Rückfrage lässt die Eingaben unverändert.
- Escape/Ctrl-W richten sich an das aktive Fenster, nicht an alle offenen Fenster.
  Dokumentdialoge blockieren das Schließen während einer laufenden Speicherung.
- Beim Schließen/Neuladen der Seite mit einem offenen geänderten Formular greift zusätzlich
  die Browser-Warnung. Wortlaut und Anzeige dieser Warnung bestimmt der Browser.
  Das ist kein allgemeiner Blocker für interne Routen- oder Tabwechsel.
- `DialogCancelButton` ist der gemeinsame geschützte Abbrechen-Baustein. Die
  Dokument-Fußleisten sowie die Angebots-/Rechnungs-Positionseditoren verwenden
  den geschützten Abbruchpfad.
- Zwischenentwürfe sind nach Firma, Benutzer und explizitem Formular-/Belegschlüssel
  getrennt. Der Auth-Baum wird bei Firmen-/Benutzerwechsel neu montiert, damit
  vorherige offene Formularzustände nicht im nächsten Konto sichtbar bleiben.
- Die Sicherung liegt in `sessionStorage`: dieselbe Browser-/Renderer-Sitzung,
  inklusive Renderer-Neuladen. Keine Zusage über Beenden der App/des Browsers,
  Rechnerausfall, andere Geräte oder Backups. Entwürfe werden spätestens nach
  sieben Tagen nicht mehr angeboten; maximal 200.000 Zeichen pro Entwurf.
  Das ist eine clientseitige Scope-Trennung, keine verschlüsselte Ablage oder
  serverseitige Zugriffskontrolle. Gemeinsame Geräte und dauerhafte sensible
  Firmenentwürfe benötigen eine gesonderte Sicherheits-/Speicherlösung.
- Wiederherstellen ist eine ausdrückliche Aktion. Es ersetzt passende Eingaben
  und verlangt danach weiterhin die reguläre fachliche Prüfung/Speicherung.
- Fehler oder gesperrter/voller Sitzungsspeicher dürfen keinen erfolgreichen
  Sicherungsstatus vortäuschen. Die Schließwarnung bleibt davon unabhängig.

Die generische Feldsicherung erfasst nur eindeutig benannte Eingaben mit
`data-autosave-key`, `name` oder stabiler ID und explizitem `autosaveKey`
(im Rahmen alternativ aus einem ausdrücklich gesetzten `storageKey` abgeleitet).
Positionsindex-Fallbacks werden nicht zur Wiederherstellung genutzt. Passwörter,
Dateiauswahlen, versteckte Felder, Zahlungs-/OTP-Felder und markierte sensible
Bereiche werden nicht gesichert. Dateiinhalte, Canvas-Unterschriften, dynamische
Listen und benutzerdefinierte Auswahlkomponenten brauchen fachlich definierte
Formularzustände statt einer blinden DOM-Wiederherstellung.

Der **neue Arbeitszettel** verwendet deshalb bereits eine eigene strukturierte
Sicherung: Projektbezug, Datum, Mitarbeiter, Ansprechpartner, Einsatzadresse,
Beschreibung, Hinweis und alle Leistungspositionen. Wiederhergestellte Daten
werden in Form und Größenbeschränkung geprüft. Es werden dabei weder Preise,
Unterschriften noch ein API-Schreibvorgang übernommen. Nach erfolgreicher zentraler
Speicherung wird dieser Zwischenentwurf gelöscht; ein Speicherfehler behält ihn.
Ein Entwurf ist kein verbindlich gespeicherter Beleg und keine Freigabe.

## Fortsetzung: Kalkulationsentwurf und fünf Fachformulare

Der **Kalkulationsassistent** sichert jetzt Bauvorhaben, alle Positionen samt
Langtext, Mengen/Einheiten, Kostenansätzen und den vier Kalkulationssätzen als
strukturierten Sitzungsentwurf. Nach Renderer-Neuladen oder erneutem Öffnen des
Bereichs werden diese Daten nur über „Zwischenentwurf wiederherstellen“ eingesetzt.
Die Form und Größe werden geprüft; neue eindeutige Positionskennungen werden
vergeben. Unfertige Zahlen bleiben als Eingaben erhalten und werden anschließend
durch die normale Kalkulationsprüfung geprüft, nicht stillschweigend korrigiert.

Kunde, Prüfhäkchen, Quellennachweise und errechnete Summen werden ausdrücklich nicht
wiederhergestellt. Der Kunde muss aus dem aktuellen Firmenbestand neu gewählt,
der Entwurf erneut geprüft und eine historische Quelle bei Bedarf neu übernommen
werden. Die Wiederherstellung erzeugt keinen API-Schreibvorgang. Nach bestätigter
Angebotsanlage wird der Zwischenentwurf gelöscht; das Zurücksetzen der Positionen
legt nicht sofort wieder einen leeren Zwischenentwurf an. Bei unbestätigter Anlage
bleiben die Eingaben erhalten; vor erneutem Speichern ist der Serverbestand zu
prüfen. Verwerfen einer gespeicherten Kopie gilt nicht als Speichern aktueller
Eingaben. Neuladen/Seitenschließen warnt bei Änderungen; interne Navigation kann
stattdessen über den Sitzungsentwurf wiederhergestellt werden.

Diese fünf weiteren Formulare verwenden einen ausdrücklichen Dirty-Zustand aus
ihren eigenen Eingaben und den gemeinsamen geschützten Footer-Abbruch:

- zentrale Bestellung;
- Wareneingang (einschließlich per Knopf übernommener Restmengen);
- Lieferantenrechnung (einschließlich ausgewähltem Originalbeleg);
- Bestell-E-Mail;
- Rechnungs-E-Mail.

X, Escape und Footer dürfen während der jeweiligen laufenden Speicherung nicht
schließen. Bestätigter Erfolg markiert die Form sauber; ein Fehler nicht, auch
wenn danach Felder zur Vermeidung von Doppelanlage gesperrt sind. Der Wareneingang
verhindert nun auch wiederholtes Buchen nach bestätigtem Erfolg, falls sein Besitzer
das Fenster noch offen hält. Bei der Lieferantenrechnung sind Bearbeiten, Speichern
und Schließen zusätzlich während der OCR-Auswertung gesperrt; das Original bleibt
bei Erkennungsfehlern für die manuelle Prüfung ausgewählt.

**Für diese fünf Formulare wurde noch keine strukturierte Wiederherstellung
eingebaut.** Eine akzeptierte Schließwarnung kann ihre Eingaben verlieren. Dateien
werden nicht im Sitzungsspeicher abgelegt. Vollständige Rahmen-/Touch-Abnahme und
die übrigen Fachformulare bleiben im folgenden Migrationsblock offen.

Für das tatsächliche Desktop-Seitenschließen/Neuladen ist zusätzlich ein nativer
Electron-Guard ergänzt. Beim `will-prevent-unload`-Ereignis zeigt die App eine
Rückfrage, deren Standard- und Escape-Auswahl „Weiter bearbeiten“ ist. Nur
„Ungespeichert verlassen“ erlaubt das Entladen. Ein Dialogfehler lässt die Eingaben
stehen. Der Guard gilt für Haupt- und zugeordnete Zusatzfenster und übergibt keine
Formularinhalte an die Rückfrage. Hintergrund: Anders als im Browser muss diese
Frage in Electron ausdrücklich behandelt werden; siehe die
[offizielle Ereignisdokumentation](https://www.electronjs.org/docs/latest/api/web-contents#event-will-prevent-unload).

Sieben aktuelle Electron-Versuche brachen an der CDP-Browserdialogbehandlung der
Teststeuerung ab („No dialog is showing“). Diese Läufe sind keine Nachweise.
Die exakt geprüften synthetischen Kalkulationsbestände und jeweils vier zugehörige
Testkonten wurden mit Herkunftsprüfung entfernt. Temporäre Cache-Profile dieser
abgebrochenen Testläufe bleiben erhalten; ihre rekursive Bereinigung wurde vom
Ausführungswerkzeug verweigert. Es wurden keine Löschrechte umgangen.

Der native Guard ist durch fünf Unit-Tests mit simulierten Fenster-/Ereignisobjekten
geprüft, nicht durch eine erfolgreiche native Windows-Dialog-Abnahme. Der
Desktop-Wiederholungstest löst keinen nativen Schließversuch aus. Die Browser-Warnung
ist im echten Chromium geprüft; die Desktop-Sitzungsentwurf-Probe wechselt intern
die Route, bevor sie den Renderer tatsächlich neu lädt. JWT und fachliche Routen
bleiben echt, es werden keine Teststeuerungsfehler unterdrückt. Vollständiges natives
Schließen/Neuladen und die Maus-/Tastatur-Bedienung des Betriebssystemdialogs
bleiben eine erforderliche manuelle Windows-Abnahme.

Prüfstand dieser Fortsetzung: 990 Tests in 138 Frontend-Suiten bestanden,
einschließlich Wiederherstellung mehrerer Kalkulationspositionen, getrennten
Firmen/Benutzern, verweigerter Speicherung, ungültigen Entwürfen, gesperrtem
Sitzungsspeicher, der fünf Fachformulare und des nativen Electron-Guards.
Typecheck und Testinventar bestanden.
Der echte kombinierte Browserlauf bestand mit der neuen Kalkulations-Warnung vor
Renderer-Reload, ausdrücklicher Wiederherstellung zweier Positionen/Sätze ohne
Kunde, Freigabe oder zusätzlichen API-Schreibvorgang; danach ein geprüfter
Angebotsentwurf über 336,34 EUR. Die bisherigen Fenster-/Arbeitszettelprüfungen
bestanden ebenfalls erneut. Der ältere Paketnachweis unten bezieht sich auf den
vorherigen Fensterstand.

Der abschließende aktuelle Windows-Wiederholungslauf bestand mit Exit 0:
Anmeldung, Firmen-/Benutzerrechte, Kalkulations-Sitzungsentwurf nach echtem
Renderer-Neuladen (zuvor interne Navigation), genau ein nicht versendeter
Angebotsentwurf, bestehende Arbeitszettel-Fensterprüfungen und zentrale
Sitzungswiederherstellung nach App-Neustart. **Er prüft den nativen Windows-
Schließdialog nicht.** Seine manuelle Abnahme bleibt offen. Das frisch gebaute
Testpaket enthält bytegenau 112 aktuelle Renderer-Dateien und 7 Electron-Module.
ASAR: 253.525.174 Bytes; SHA-256
`48b4785105cb0c231a5e4956d5c1c3b9716a8aa0e8e2c152234d826aaa13c8c7`.
Normale Renderer-/Release-Artefakte blieben nach Hashvergleich unverändert.
Die Testdatenbank und ihre Benutzer wurden erfolgreich entfernt; eine zusätzliche
lesende Loopback-Kontrolle ergab 0 verbliebene Testdatenbanken und 0 Kalkulations-/
Gateway-Testkonten. Vorhandene Fixture-404, Proxy-Deprecation und ein abgebrochener
Proxy-Request beim Schließen bleiben im Log. Keine unaufgefangenen Rendererfehler,
Abstürze oder externen Requests im abschließenden geprüften Ablauf. Screenshots:
`tmp/calculation-assistant-2026-10-06/` und `tmp/dialog-windows-2026-10-06/`.

## Noch zu migrieren und einzeln abzunehmen

Die Erweiterung ist **keine vollständige Abnahme jedes vorhandenen Dialogs**.
Für weitere Fachformulare sind stabile Belegschlüssel, strukturierte Listen-
Sicherung, Validierung der Wiederherstellung und Entwurfslöschung nach erfolgreichem
API-Speichern einzubauen. Alte fachliche `DraftService`-Nutzer außerhalb des neuen
gemeinsamen Rahmens sind separat auf Scope und asynchrones Laden zu prüfen; alte
ungescopte Dialogentwürfe wurden nicht übernommen oder gelöscht.

Direkte Eltern-Callbacks wie `setOpen(false)` außerhalb des geschützten Pfads
kann der Rahmen nicht verhindern. Erfolgreiche fachliche Speicherung darf so
schließen; Abbrechen-/Navigationsaktionen müssen ausdrücklich den Guard benutzen.
Komplexe Eingaben sollten `dirty` aus ihrem fachlichen Zustand liefern. Eine Suche
oder reine Ansicht kann `confirmClose={false}` verwenden. Generische Formularbesitzer
müssen nach einem bestätigten API-Erfolg `markSaved()` aufrufen; eine bloße Klickaktion
oder fehlgeschlagene Anfrage gilt niemals als erfolgreiche Speicherung.

Echte Handy-/Touch-Bedienung, alle Bildschirm-/Zoom-Kombinationen sowie kontrollierte
dauerhafte/serverseitige Entwürfe bleiben weitere Abnahmepunkte. Keine neue Cloud,
Hostingkosten oder produktive Migration für diese Erweiterung.

## Wiederholungsnachweise

- `npm run typecheck:beta`
- `node node_modules/jest/bin/jest.js --runInBand`
- `node scripts/check-test-inventory.cjs`
- `pnpm --dir backend run test:dialog-windows-gateway`
- `pnpm --dir backend run build:local-beta-desktop`
- `pnpm --dir backend run test:dialog-windows-desktop`

Der abschließende vollständige Frontend-Lauf bestand mit 966 Tests in 138 Suiten. Die gezielten
Fenster-/Entwurfsprüfungen bestanden erneut nach den letzten Schutzkorrekturen.
Typecheck und Testinventar bestanden. Der echte Browserlauf mit lokalem Supabase-JWT,
Produktionsrouten und einer neu erzeugten synthetischen Datenbank bestand:
Verschieben/Skalieren, Schließen ablehnen/akzeptieren, vollständigen Arbeitszettel
mit zwei Positionen nach Renderer-Reload ausdrücklich wiederherstellen, 390-px-
Ansicht ohne horizontalen Überlauf und ohne Arbeitszettel-API-Schreibvorgang.
Erste Laborläufe mussten wegen falscher Feld-/Griffauswahl im Test und der
Öffnungsanimation korrigiert werden; sie zählen nicht als bestandene Nachweise.
Die synthetischen Benutzer und die jeweils neue Testdatenbank wurden aufgeräumt.
Eine zusätzliche lesende Kontrolle des fest geprüften Loopback-Labors ergab
0 verbliebene `auth_gateway_test_`-Datenbanken und 0 synthetische
`calculation-`-/`gateway-`-Benutzer mit `@example.test`.

Der frische isolierte Windows-Paket-/Electron-Wiederholungsnachweis für diesen
Fensterstand bestand ebenfalls: gleiche Kalkulations-/Fensterfolge, echte Anmeldung
und Firmendaten, Wiederherstellung nach Renderer-Reload und zentraler Sitzung nach
App-Neustart. Das ist keine Wiederherstellung des Zwischenentwurfs nach Beenden der
App. Der Laborlauf meldete keine unaufgefangenen Rendererfehler oder Abstürze und
keine externen Requests. Vorhandene Fixture-404 für `PRJ-001`, eine Proxy-Deprecation
und beim Schließen abgebrochene Proxy-Requests (`ECONNRESET`) bleiben im Laborlog;
der Prozess und die Bereinigung endeten mit Exit 0.

112 Renderer-Dateien und 7 Electron-Module wurden unabhängig bytegenau mit dem
Paketinhalt verglichen. Test-ASAR: 253.520.622 Bytes; SHA-256
`eed8302d02426d6886240e2ff0d7f56225428a81cebe4d32ee361ae8cb0ae0c6`.
Normale `dist/index.html` und normale Release-ASAR blieben nach Hashvergleich
unverändert. Keine bestehende Firmen-Datenbank, normale Installation oder
Installer-/Update-/Produktionsfreigabe wurde verändert.
Screenshots mit ausschließlich synthetischen Daten: `tmp/dialog-windows-2026-10-06/`.

Der vorherige Kalkulationsnachweis und dessen weitere Ausbauschritte stehen im
[Kalkulationsplan](KALKULATION_ASSISTENT_PLAN.md). Die bisherigen Finanz-, Installer-,
Update-, Recovery- und fachlichen Freigabegates bleiben bestehen.

## Bildschirmwechsel: Nachlauf vom 16.10.2026

Die Mitarbeitereinstiegs-Pruefung mit echtem Backend zeigte: Nach Verkleinern
auf Handybreite blieb ein automatisch bemessenes Projektfenster auch auf dem
grossen Bildschirm schmal; die nach Bildschirmbreite bemessenen Reiter
ueberlagerten sich. Automatische Fenster erhalten jetzt ihre bevorzugte Breite
zurueck. Eine manuelle Breite bleibt erhalten, wenn sie weiter in den Bildschirm
passt. Projektreiter verwenden die eigene verfuegbare Fensterbreite.
Gezielte Fenster-/Projekt-Suiten: 33 Tests; voller Beta-Lauf 163 Suiten /
1.543 Tests ohne Auslassung. Echte Browser- und separate Windows-Electron-
Laborpruefung mit synthetischen Konten, einschliesslich Schliessen/Entwurf/
Kontowechsel. Keine pauschale Touch-/Mehrmonitor- oder echte Telefonabnahme.

## Konventioneller Fensterkopf: Nachlauf vom 16.10.2026

Der gemeinsame `DialogFrame` trennt jetzt den linksbuendigen Titel von der
festen Fenstersteuerung rechts: Minimieren, Maximieren/Wiederherstellen und
Schliessen. Die Klickflaechen sind 44 x 44 CSS-Pixel gross; lange Titel werden
gekuerzt, bleiben aber als vollstaendiger zugaenglicher Name und bei Texttiteln
als Tooltip erhalten. Schliessen ist im Hover klar rot gekennzeichnet.
Fachliche Aktionen/Reiter sowie die optionale Inhaltsgroessen-Ruecksetzung
stehen in einer eigenen Werkzeugzeile, nicht zwischen Titel und Fensterknöpfen.

Das Projektfenster nutzt dieselbe Steuerung ueber `onFullscreenChange`; der
eigene Vergroessern-Knopf direkt am Projektnamen entfaellt. Doppelklick auf die
Titelzeile maximiert/stellt wieder her, nicht auf Aktionen oder Eingaben.
Deaktivierte Maximierung gilt auch fuer Doppelklick und Ctrl-M. Beim Minimieren
bleiben Formulare montiert und verborgen; Wiederherstellen behaelt auch den
zuvor maximierten Zustand. Nach Wechsel auf Handybreite bleibt die Wiederherstellung
eines bereits minimierten Fensters erreichbar. Auf dem Handy entfallen sonst
die Desktop-Groessenknöpfe, nicht das Schliessen. Ziehen erfolgt nur in der
Titelzeile; Kanten/Ecken bleiben fuer die Groessenaenderung zustaendig.

Nachweise: 38 gezielte Fenster-/Projekt-Tests und 163 Beta-Suiten / 1.548 Tests
ohne Auslassung; Typecheck, gezielter und regulaerer Lint, Scope-, Inventar-,
Import-, Changeset- und Artefaktchecks bestanden. Echter lokaler JWT-/Gateway-
Browserlauf prueft die Reihenfolge, rechte Ausrichtung, Abstand zum Titel,
44-Pixel-Schliessflaeche, 320/390/1440-Pixel-Viewports, Maximieren/Minimieren
und erhaltene Eingaben. Bestehender Arbeitszettel-/Kalkulations-Browserlauf
prueft Verschieben, Skalieren, geschuetztes Schliessen und strukturierten
Zwischenentwurf nach Renderer-Neuladen weiterhin erfolgreich.

Ein frisch gebautes separates Windows-Testpaket besteht dieselben Projekt-
Fensterpruefungen und den Neustart mit zentraler Sitzung. Native Sichtpruefung
am eindeutig zugeordneten Testfenster; vor ihr Emulation aufgehoben und echte
1280-x-800-Inhaltsgroesse mit dem Renderer verglichen. Ein Zwischenversuch
scheiterte am zu fruehen nativen Groessenvergleich; sein Abbruch traf den
Schliessguard. Nur der exakt identifizierte Testprozess wurde beendet, seine
vier synthetischen Konten und die zugehoerige Wegwerfdatenbank nach Herkunfts-
pruefung entfernt. Das temporaere Profil `bauplan-central-test-EhcIOI` dieses
Abbruchs bleibt erhalten: seine rekursive Entfernung wurde vom Werkzeug
verweigert; keine Loeschrechte umgangen. Der abschliessende korrigierte Lauf und seine Bereinigung
bestanden; vorhandene Fixture-404/Proxy-Deprecation/ECONNRESET beim Beenden
bleiben im Laborlog. Keine pauschale Abnahme aller Legacy-Dialoge oder nativer
Schliesswarnungen, echter Telefone, Touch- oder Mehrmonitor-Konfigurationen.
Screenshots: `tmp/personal-project-labor/`, `tmp/dialog-windows-2026-10-06/`.
Normaler Installer, beta.yml, dist/index.html und normale app.asar sind weiterhin
SHA256-identisch; keine Veroeffentlichung oder bestehende Firmenmigration.

## Inhalt nach Fensterbreite: Nachlauf vom 16.10.2026

Die Spalten vieler Formulare reagierten noch auf die App-/Bildschirmbreite,
nicht auf den separat verkleinerten Dialog. Der gemeinsame Dialograhmen und
sein nutzbarer Inhaltsbereich bilden jetzt benannte Inline-Size-Container.
`dialog-sm/md/lg/xl/2xl` in Tailwind verwendet deren Breite mit Schwellen von
640/768/1024/1280/1536 CSS-Pixeln, keine Bildschirm-Media-Query. Wiederverwendete
Projekt-/Kalkulationsbereiche besitzen auch auf normalen Seiten einen eigenen
Container. Es gibt keine neue Paketabhaengigkeit und keine Schriftverkleinerung.

Umgestellt sind Projektinformationen, Aufgaben-/Zeit-/Kalender-/Kapazitaets-/
Kostennachweise, Arbeitszettel und dessen Abrechnung, Beleg-/Angebotseditoren,
Rechnungs-/Auftragsbestaetigungs-/Lieferscheinformulare, Terminformular sowie
die ausgewaehlten Bestell-/Wareneingangs-/Lieferantenrechnungs-/Stammdaten- und
Belegpruefdialoge. Seitenraster ausserhalb der jeweiligen Dialoge wurden nicht
pauschal ersetzt. Spalten und zugehoerige Spannen verwenden dieselbe Grenze,
damit im schmalen Layout keine ungewollte zweite Spalte entsteht. Mindestbreiten
von Rasterkindern/Eingaben duerfen die Oberflaeche nicht vergroessern. Bestehende
Tabellen behalten ihre eigene horizontale Scrollflaeche. Die gemeinsame Fussleiste
wechselt nach Dialogbreite zwischen gestapelten und umbrochenen Aktionen; lange
Knopftexte duerfen umbrechen. Kopf/Fuss bleiben beim vertikalen Scrollen erreichbar.

Neue reale Pruefung bei unveraenderter **1440-Pixel-Appbreite**: Arbeitszettel
per Eckgriff auf 520 und 820 Pixel, Hoehe 650 Pixel verkleinert; ein/zwei
Formularspalten, gestapelte/waagerechte Fussleiste, keine abgeschnittene Aktion
oder horizontal ueberlaufender Inhalt. Danach maximieren/wiederherstellen mit
gleicher Breite und erhaltenen Positionen, bestaetigtes/abgelehntes Schliessen
und typisierter Entwurf nach Reload. Projekt per Seitengriff auf 540 und 900 Pixel:
tatsaechliche Feldpositionen ein/zwei Spalten, kein Inhaltsueberlauf, Eingaben
erhalten, Inhaltsgroesse zuruecksetzen und weiterhin Handy/Desktop-Wechsel.
Beide Ablaufe bestanden im echten lokalen JWT-/Gateway-/Browserlabor und im
frisch gebauten getrennten Windows-Electron-Testpaket; Sitzung nach App-Neustart
ebenfalls. Synthetische Testkonten/-datenbanken und regulaere Laufprofile entfernt.

Zwei Browser-Zwischenlaeufe scheiterten an der Testannahme, dass Chromium bei
`fieldset` aufgeloeste Grid-Tracks statt einer `repeat(...)`-Angabe liefert;
jetzt geometrische Feldpruefung. Ein parallel gestarteter Datenbank-Build traf
die von einem laufenden Labor gesperrte Windows-DLL; abschliessende Desktop-
Pruefung seriell ausgefuehrt und bestanden. Fehlgeschlagene Laeufe zaehlen nicht
als Nachweis. Ein UI-Testfehler haengt nicht mehr am nativen Schliessguard:
Nur das lauf-eigene synthetische Formular wird vor der regulaeren Bereinigung
intern verlassen, der Testfehler bleibt erhalten. Keine produktiven Guards abgeschwaecht.

163 Beta-Suiten / 1.550 Tests ohne Auslassung; zwei neue gemeinsame Tests fuer
Containergrenzen/Fussleiste und wirklich erzeugte Container-Query-CSS-Regeln.
Typecheck, gezielter/regulaerer Lint, Scope-, Inventar-, Import-, Changeset-,
Artefakt- und lesender Release-Dokumentcheck bestanden. Zwei bestehende Hook-
Warnungen im erweiterten Lint bleiben offen, keine Lintfehler. Kein Nachweis
fuer jeden Legacy-Dialog, jede Zoom-/Mehrmonitor-/Touch-/Telefon-Konfiguration.
Screenshots: `tmp/dialog-windows-2026-10-06/window-520.png`, `window-820.png` und
`tmp/personal-project-labor/{browser,windows}-window-{540,900}.png`.
Normale Installation/Installer/Update-Metadaten/Renderer unveraendert; keine
Veroeffentlichung oder Firmenmigration. Das temporaere Profil des vorherigen
Fensterkopf-Abbruchs bleibt wie oben dokumentiert erhalten.

## Einheitliche Arbeitsbereiche: Nachlauf vom 16.10.2026

Die zentralen Hauptseiten verwenden jetzt dieselbe Seitenleiste und genau eine
Bereichssuche. Die bisher zusaetzliche lokale Kopf-Suche entfaellt; die neue
Beschriftung verspricht bewusst keine Volltextsuche in Kunden oder Rechnungen.
Einkauf und Lieferungen bleibt bereichsuebergreifend erreichbar. Team & Benutzer
ist fuer ADMIN/MANAGER sichtbar; zentrale Rollen werden dort verwaltet, nicht
im lokalen Profilraster. Im API-Modus leitet die alte URL /access-control auf
/team um. Die lokale/offline Rollenansicht und serverseitige Autorisierung
bleiben getrennt. Auf Mobilgeraeten schliesst sich die Navigation nach Auswahl.
Das bereits synchronisierte Firmenlogo und der Name werden auch auf den vorher
abweichenden Fachseiten aus demselben vorhandenen Brandingbestand angezeigt.

Projekte und Angebote haben jeweils einen Erstellen-Knopf im Kopf, keinen
zweiten Erstellen-Reiter. Zur Uebersicht und erneutes Oeffnen erhalten Eingaben
auf derselben Seite; das ausdrueckliche Verwerfen der Projektanlage fragt bei
Aenderungen nach. Ein erfolgreich angelegtes Angebot setzt seine Anlage zurueck,
ein fehlgeschlagenes nicht. Das ist kein dauerhafter/cross-route Vollentwurf.
Gemeinsame Koepfe sind kleiner, Aktionen umbrechbar, Standard-/Icon-Knoepfe
44 Pixel hoch; Iconabstaende sind normalisiert. Der Blur-Seitenwechsel entfaellt.

Angebote: kompakte, belegte Angebotsstaende statt grossem Zusatzdashboard,
ein Satz Such-/Status-/Sortier-/Filteroptionen. Die aus 80/85-Prozent-Annahmen
abgeleiteten Vorperioden-Trends sind entfernt, ebenso die wertende Erfolgsampel.
Angebotswerte sind keine Umsatz-/Gewinnzahlen; Geldbetraege sind als EUR mit
zwei Nachkommastellen formatiert. Seltene Kartenaktionen (Dokument, Versandstatus,
Revision/Vergleich) stehen im Mehr-Menue, Bearbeiten/PDF/Versenden bleiben direkt.
Ein Loeschknopf ohne Handler ist entfernt, nicht durch eine neue Loeschfunktion
ersetzt. Bestehende Rollen-/Status-/Busy-Guards bleiben erhalten. Kontextuelle
Aktionen am einzelnen Projekt/Beleg sind nicht pauschal als Doppelung entfernt.
Rechnungs-PDF bleibt direkt erreichbar; Format/Briefpapier sind standardmaessig
eingeklappte Druckoptionen. Einkaufs-Kopfaktionen sind mit Abstand gruppiert.

Die Sichtpruefung fand ausserdem einen echten Start-/Kontowechsel-Fehler:
Authentifizierte Kindkomponenten konnten vor dem Provider-Effekt mit dem alten
API-Token starten. Supabase-Anmeldung und Sitzungswiederherstellung veroeffentlichen
Token/Firmenkontext jetzt vor dem Rendern der angemeldeten Seiten. Neuer Regressionstest
beobachtet die Identitaet unmittelbar im Kind-Effekt. Der erneute reale Browserlauf
zeigt Agenda und Geschaeftszahlen nach dem Kontowechsel ohne diese 401-Fehler.

Nachweis: 164 verbindliche Beta-Suiten / 1.560 Tests ohne Auslassung; 80 Legacy-
Suiten bleiben gesondert. Neue gemeinsame UI-Suite prueft Rollen-Navigation,
Bereichssuche, mobile Menues und Aktionsmuster. Weitere neue Tests pruefen
Projekt-Eingabeerhalt/Verwerfen, Druckoptionen und Token-Reihenfolge. Typecheck,
gezielter/regulaerer Lint, Scope-, Inventar-, Import- (390 Quellen), Changeset-,
Artefakt- und lesender Release-Dokumentcheck bestanden. Der Importcheck verlangte
die ausdrueckliche Aufnahme des jetzt geaenderten gemeinsamen Button-Moduls;
keine pauschale Erweiterung der Allowlist. Produktinventar weiterhin 126 Quellen /
81 referenzierte Nachweissuiten, zusaetzliche UI-Suite im Basisumfang.

Reales lokales JWT-/Gateway-/PostgreSQL-Browserlabor: Dashboard, Projekte,
Angebote, Buchhaltung, Kalender, Einkauf, Kunden, Dokumente, Einstellungen, Team
und alte Rechte-URL. Desktopansichten und 390-Pixel-Viewport, ein Erstellen-
Einstieg, konsistente Navigation, Formularerhalt und kein Seitenueberlauf.
Die Tour erstellt, versendet, bestaetigt oder loescht nichts; API-Schreibaufrufe
und Projekt-/Angebotsanzahlen werden gesondert geprueft. Vorangehende synthetische
Kalkulations-/Eigenzeiterfassungsproben schreiben nur in ihre Wegwerfdatenbank.
Erster Tourversuch scheiterte an einem Testhelper im page.evaluate; eine weitere
fruehe Aufnahme hatte noch nicht alle Fachservices eingebunden und ist kein
Funktionsnachweis. Der abschliessende Browserlauf verwendet echte Fachrouter
und keine gemockten Antworten. Screenshots/DOM-Audit: tmp/workspace-ui/browser/.

Ein frisch gebautes, separates Windows-Electron-Testpaket besteht dieselbe Tour
inklusive unveraenderter Firmenkennung in allen Bereichen und erhaltener Eingaben.
Vorher bestehen Kalkulation, Eigenzeiterfassung, Kontowechsel und Sitzungsneustart.
Ein Zwischenlauf scheiterte nur im neuen Tourcode: Nach dem erfolgreich geprueften
App-Neustart zeigte die Testvariable noch auf das geschlossene alte Fenster.
Jetzt wird das neue Fenster weitergereicht; der gesamte korrigierte Lauf besteht.
Kein produktiver Fenster-/Schliessguard wurde hierfuer geaendert. Synthetische
Konten, Wegwerfdatenbank und temporaeres Laufprofil regulaer entfernt; Testpaket
bleibt als ignoriertes lokales Artefakt. Screenshots: tmp/workspace-ui/desktop/.
Das alte, oben dokumentierte EhcIOI-Profil wird nicht erneut angefasst.

Offene Grenzen: Kunden und Dokumente in /customers und /documents sind weiterhin
lokale Bereiche; ein sichtbarer Hinweis verlinkt zentrale Firmenstammdaten und
Belege im Einkauf. Kein Nachweis einer vollstaendigen zentralen Migration dieser
Ansichten, aller Rollen/Geraete/Legacy-Dialoge oder echter Telefone. Noch umfangreiche
Fachseiten und einige Einkaufs-/Projekt-Aktionsgruppen brauchen weitere Verdichtung.
Der Laborbestand kann weiterhin auf die nicht vorhandene lokale PRJ-001-Auswahl
bei Lieferoptionen treffen (404), kein erfolgreicher Liefernachweis. Vorhandene
Deprecation-/Shutdown-Proxy-Meldungen bleiben im Log. Keine produktive Freigabe,
neue Abhaengigkeit oder bestehende Firmenmigration. Normaler Installer, beta.yml,
dist/index.html und normale app.asar bleiben SHA256-identisch.

## Zentrale Lieferscheinanlage und kompakter Einkauf: Nachlauf vom 16.10.2026

Die zentrale Lieferscheinansicht bekommt keine lokalen Projekt-/Kundenlisten
mehr als Props. Auch ihre Anzeige haengt nicht mehr von lokalen Listen ab.
Beim Oeffnen der Anlage werden Projekte und CUSTOMER-Stammdaten aus den echten
Firmen-APIs geladen; die Auswahl beginnt leer. Projektwahl uebernimmt den
zugehoerigen zentralen Kunden und eine vorhandene Lieferadresse. Archivierte
Projekte sind fuer neue Belege gesperrt; bei gespeicherten Entwuerfen bleiben
Projekt/Kunde unveraenderlich. Fehlende Auswahl-/Positionsdaten sperren das
Speichern, zeigen einen Fehler und bieten erneutes Laden. Es gibt keinen lokalen
Fallback. Veraltete Positionsantworten nach Projektwechsel werden verworfen;
die Antwort muss zum ausgewaehlten Projekt gehoeren.

Die Anlage ist standardmaessig ausgeblendet. Ausblenden/Wiederoeffnen behaelt
ihre Eingaben auf derselben Seite, erfolgreiches Speichern setzt sie zurueck.
Ausdrueckliches Verwerfen sowie ein Projektwechsel mit vorhandenen Positionen
fragen vorher nach. Das ist noch kein dauerhafter Entwurf ueber Seitenwechsel,
Neustart oder Kontowechsel hinweg. Belegversionen, Status- und Serverrechte
bleiben massgeblich; weder automatische Freigabe noch Rechnungsbuchung neu.

Druckoptionen stehen eingeklappt ueber dem Lieferscheinbestand. Bestellkarten
zeigen PDF, Freigabe sowie passende Wareneingangs-/Rechnungseinstiege direkt;
Verlauf, Versand, Liefertermin, Nachtrag, Nachbestellung und Storno sind unter
Bestellung verwalten zusammengefasst. Die ganze Verwaltungsgruppe ist fuer
Teamprofile nicht vorhanden; Schreibmodus-, Status-, Busy- und Nachbeleg-Sperren
bleiben erhalten. Die bisherigen Interaktionstests oeffnen jetzt zuerst diese
Gruppe und pruefen weiterhin Revision, Bestaetigung und gesperrte Aktionen.
Isolierte Einkaufstests mocken nur das separat getestete Lieferschein-Kind;
eine bestehende Teampruefung belegt dessen Einbindung ohne lokale Listen.

Bei Projektanlage/anderen Projektansichten verschwinden die Uebersichts-KPIs.
Die Lieferscheinanlage nutzt benannte Groessencontainer, explizite einspaltige
Grundraster und umbrechbare Aktionen. Der Seitenrahmen allein hatte einen inneren
Mobilueberlauf verborgen: jetzt prueft das reale Labor auch scrollWidth/clientWidth
des Formulars und die horizontalen Grenzen jedes sichtbaren Eingabe-/Auswahlfelds
und Knopfs. Native Auswahlfelder sind eindeutig mit Projekt und Kunde beschriftet.

Realer Browsernachweis: elf Hauptansichten, zentrale Projekt-/Kundenwahl und
erhaltene Lieferposition bei Ausblenden/Wiederoeffnen. Formular bei 1440/390 Pixeln
ohne inneren Ueberlauf oder abgeschnittene Felder/Aktionen, keine PRJ-001-Anfrage
und keine API-Geschaeftsschreibaufrufe der Tour. Vorherige synthetische Kalkulations-
und Eigenzeitproben laufen in derselben Wegwerfdatenbank. Fehlerhafte Zwischenlaeufe
(native Select-Beschriftung, Restbedingung am lokalen Bestand, innerer Mobilumbruch)
zaehlen nicht als Abnahme. Screenshots: tmp/workspace-ui/browser/delivery-form-*.png.

Die eigenstaendigen lokalen Kunden-/Dokumentenseiten sind damit nicht migriert.
Eine echte Telefon-/Touch-Abnahme und die Verdichtung weiterer Fachseiten bleiben
offen. Keine neue Abhaengigkeit, bestehende Firmenmigration oder Veroeffentlichung.

Abschliessender Quellstand: 164 Beta-Suiten / 1.566 Tests ohne Auslassung;
149 gezielte Einkauf-/Lieferscheintests, Typecheck, regulaerer/gezielter Lint,
Scope-, Inventar-, Import- (390 Quellen), Artefakt- und lesender Release-Check
bestanden. Sechs neue Lieferscheinfaelle pruefen bedarfsgeladene zentrale Auswahl,
Eingabeerhalt, Ladefehler/Wiederholung, veraltete Antwort sowie Bestaetigung vor
Projektwechsel/Verwerfen. Fehlerhafte Zwischenstaende wurden korrigiert und
der gesamte Lauf erneut ausgefuehrt; keine Testauswahl verkleinert.

Frisch gebautes separates Windows-Testpaket: derselbe komplette Ablauf inklusive
App-Neustart, zentraler Lieferscheinwahl, erhaltener Eingaben und echter horizontaler
Feld-/Formulargrenzen bei 1440/390 Pixeln bestanden. Screenshots unter
tmp/workspace-ui/desktop/delivery-form-*.png. Synthetische Konten, Wegwerfdatenbanken
und Laufprofile regulaer entfernt. Beide Changeset-Diffchecks bestanden; normaler
Installer, beta.yml, dist/index.html und normale app.asar SHA256-unveraendert.
Nur das ignorierte lokale Testpaket wurde neu gebaut, nichts veroeffentlicht.

## Zentrale Kunden und Dokumente: Nachlauf vom 16.10.2026

Im API-Modus fuehren /customers und /documents nicht mehr zu den unabhaengigen
lokalen Entity-Listen. Beide verwenden echte AuthContext-Rolle, aktiven Kontostatus
und Firmenzuordnung; der ganze Inhalt ist nach Firma/Konto/Rolle neu gemountet.
Spaete Listen-/Verwaltungsantworten eines vorherigen Kontos werden verworfen.
Kein API-Abruf fuer Gast, gesperrtes Konto oder fehlende Firmenzuordnung.
Der alte Offline-Pfad und gespeicherte lokale Altdaten bleiben unveraendert;
keine automatische Uebernahme in eine Firmendatenbank.

Kunden: Die vorhandene CUSTOMER-Auswahl-API liefert bewusst nur aktive Kunden,
nicht alle Statusstaende. Suche nach Name/Nummer/Ansprechpartner/E-Mail/Adresse,
ehrliche Trefferzahl, ruhige Karten, postalische Zeilen und getrennte Lieferadressen.
Keine erfundenen Umsatz-/Projekt-KPIs. Admins oeffnen ausdruecklich die vorhandene
Stammdatenverwaltung in einer fokussierten Kundenansicht. Andere Partnernummern
bleiben fuer Dublettenpruefung beruecksichtigt; kombinierte Kunden-/Lieferantenrollen
werden nicht entfernt. Schreiben nur bei beiden vorhandenen zentralen Freigaben;
keine neue Freigabe/Migration. Revision und genaue Serverbestaetigung bleiben
erhalten. Unbestaetigtes Speichern sperrt Wiederholung bis zum ausdruecklichen
Neuladen und Pruefen der Nummer in der Verwaltung. Leitung/Team lesen nur und
rufen keine Admin-Stammdaten ab. Der Kundeneditor zeigt auch inaktive Kunden;
die aktive Uebersicht behauptet nicht, diese anzuzeigen.

Dokumente: Derselbe ServerProcurementView mit Ansicht documents; kein kopierter
Upload-/OCR-/Pruefablauf. Bestellkarten, Einkaufskennzahlen, Wareneingaenge,
Lieferscheinanlage und Einkaufs-Verwaltungsknoepfe werden dort nicht gerendert.
Ein Seiten-Aktualisieren fuer Serverdaten/Freigabestatus/Eingang; waehrend einer
Pruefung oder Mutation gesperrt, damit kein offener Entwurf verworfen wird.
Rollout- oder Bestandsladefehler sperrt die Ansicht, kein lokaler Fallback.
Eingangsfehler wird separat dargestellt, nicht als bestaetigter leerer Eingang;
alte Daten werden verworfen, veraltete Antworten ignoriert. Originaldownloads
werden nach Unmount/Kontowechsel nicht mehr im vorherigen Arbeitsbereich gestartet.
Quarantaene, Normpruefung und ausdrueckliche Uebernahme bleiben bestehende
Server-/Dialogregeln. Kein vollstaendiges Projektdateiarchiv, STEP-Viewer oder
neuer Mailanbieteranschluss; reale Mail-/OCR-Qualitaet bleibt separat abzunehmen.

165 Beta-Suiten / 1.587 Tests ohne Auslassung bestanden, 80 Legacy-Suiten weiter
separat. 21 neue Faelle fuer die Routen, Rollen/Adressen/Suche, Kontowechsel,
Schreibfreigaben, Unsicherheits-/Ladefehler sowie fokussierte Kundenverwaltung
und reine Eingangsansicht. 13 bestehende Backend-Stammdaten-Domaenentests
erneut bestanden; kein echter neuer Kunden-Schreibvorgang damit behauptet.
Produktinventar 127 Quellen / 82 unterschiedliche Evidenz-Suiten, Importclosure
391 Quellen. Der neue Header-Verbraucher hat nur eine ausdrueckliche genaue
page-patterns-Importkante im Scope-Check; keine allgemeine Quarantaeneaufhebung.

Reale lokale JWT-/Gateway-/Fachrouter-/PostgreSQL-Browserprobe bestanden:
elf Routen bei 1440/390 Pixeln, Datenbankabgleich der aktiven zentralen Kunden,
Suchbedienung, gemeinsamer Dokumenteneingang ohne doppelte Einkaufsaktionen
und ohne Tour-Geschaeftsschreibaufrufe. Kalkulation/Eigenzeiten/Kontowechsel/
Fenstergeometrie laufen zuvor im selben isolierten Labor. Screenshots unter
tmp/workspace-ui/browser/customers-*.png und documents-*.png; visuell geprueft.
Echte Firmenmigration/Restore, physisches Telefon/Touch und umfassende
kaufmaennische Abnahme sind damit weiterhin nicht erledigt.

Frisch gebautes separates Windows-Testpaket besteht denselben Ablauf inklusive
zentraler Kunden-/Dokumentenansichten, Kontowechsel und App-Neustart. Screenshots
unter tmp/workspace-ui/desktop/customers-*.png und documents-*.png. Keine
API-Geschaeftsmutation in der elfseitigen Tour; vorherige Labor-Schreibvorgaenge
betreffen ausschliesslich synthetische Kalkulations-/Zeitdaten. Testkonten,
Wegwerfdatenbanken und regulaere Laufprofile entfernt. Bestehende Proxy-Shutdown-
ECONNRESET-/Deprecation-Meldungen bleiben im Log, keine verdeckte Rendererabnahme.
Typecheck, regulaerer/gezielter Lint, Scope-, Inventar-, Import-, beide Changeset-
Diffchecks, Artefakt-Hygiene und lesender Release-Dokumentabgleich bestanden.
Normaler Installer, beta.yml, dist/index.html und normale app.asar bleiben
SHA256-identisch. Keine neue Abhaengigkeit, Veroeffentlichung oder produktive
Firmenmigration; nur das ignorierte separate Windows-Testpaket erneuert.

## Belegeingang mit Suche und klaren Aktionen: Nachlauf vom 16.10.2026

Die bisherige umfangreiche JSX-Liste in OperationsBoard ist als gemeinsames
DocumentInboxPanel ausgezogen. Das Panel ist reine Darstellung/Filterung;
API-Aufrufe, Schreibfreigaben, Revisionen, Dublettenpruefung, Normpruefung und
Buchung bleiben im vorhandenen Controller bzw. den vorhandenen Pruefdialogen.
Keine neue automatische Klassifizierung, Freigabe oder Rechnungsuebernahme.

Suche nach Dateiname/Absender/Betreff und uebersetzten Typ-/Statusbezeichnungen;
Status und Dokumentart kombinierbar, Trefferzahl, expliziter Filterreset.
Unbekannte/nicht lesbare Dokumentarten bleiben unter Sonstige/noch offen auffindbar.
Kein Treffer ist nicht dasselbe wie kein Eingang. Bei Ladefehler verschwinden
alte Dokumente, Trefferzahlen und Originalmails. Beide APIs liefern maximal
200 juengste Datensaetze: Grenze ist sichtbar, keine Archiv-Vollsuche behauptet.
Dokumentenfilter gelten nicht fuer Originalmails. Die Dokumentenseite haelt
Filter im firmen-/konto-/rollengebundenen Workspace ueber Aktualisieren hinweg;
keine neue Speicherung im globalen Browser- oder Offline-Speicher.

Bekannte Rechnung/Bestellung/Lieferanten-AB/Lieferschein zeigt eine passende
direkte Pruefaktion. Weitere/manuelle Typwahl, Originaldownload, Auslesewert,
Pruefsumme und erneutes Auslesen stehen unter Details. Unklare Dokumente
werden nicht eigenmaechtig als Rechnung oder Lieferschein behandelt.
Team-/Lesemodus-/Status-/Verknuepfungs-/Mime-Sperren bleiben bestehen;
alle Aktionen sind bei laufender Mutation gesperrt. Quarantaene ist auch im
eingeklappten Mailbereich sichtbar, quarantaenisierte Originalmails werden
weiterhin nicht als Download angeboten. Ein Auslesewert ist keine fachliche
Freigabe und wird entsprechend bezeichnet, nicht mehr Pruefsicherheit.

Die alleinige Dokumentenseite nutzt einen kompakten Betriebsmodus-Hinweis
statt der grossen Einkaufs-Infobox. Erklaertexte sind aufklappbar. In der
Sichtpruefung fiel die globale H3-Groesse auf: Dateinamen haben jetzt explizit
kleine Schrift und maximal zwei Titelzeilen; voller Name steht in Details.
Dokumentarten nutzen neutrale Outline-Badges statt schlecht lesbarer dunkler
Flaechen. Rahmen/Buttons/Hashes und lange Namen
muessen auch bei 390 Pixeln horizontal passen, nicht nur der Seitenrahmen.

166 Beta-Suiten / 1.617 Tests ohne Auslassung bestanden; 30 neue Panel-Faelle,
80 Legacy-Suiten separat unveraendert. 58 gezielte Panel-/Eingangs-/Firmenrouten-
Tests nach dem letzten Layoutnachlauf bestanden. Produktinventar 128 Quellen /
83 unterschiedliche Evidenz-Suiten, Importclosure 392 Quellen. Keine neue
Abhaengigkeit oder Quarantaeneaufhebung. Ein Zwischenlauf hatte falsche DOM-
Annahmen zu geschlossenen nativen Details; diese werden korrekt auf Unsichtbarkeit
statt auf Nichtvorhandensein geprueft. Der nachfolgende vollstaendige Lauf besteht.

Das reale lokale Browserlabor nutzt eigene Metadatenfixtures: fuenf Dokumente
mit verschiedenen Typen/Status und langem Namen, eine fremde Firma, zwei Mails
einschliesslich Quarantaene. Vor Anlage wird der genaue auth_gateway_test_-
Datenbankname geprueft; keine bestehenden Testdokumente werden ersetzt. Listen
kommen ueber echte JWT-/Fachrouter-/PostgreSQL-Aufrufe. Dies sind ausdruecklich
Metadatenfixtures, kein Nachweis von OCR, Dateiinhaltspruefung, Versand oder
echter Belegbuchung. Die Tour darf keine Geschaefts-API-Mutation ausfuehren;
auch Dokument-/Mail-/Projekt-/Angebotsanzahlen bleiben nach dem Aufbau gleich.
Offene Grenzen: serverseitiges Paging/Archiv-Vollsuche, reale Firmenkopie und
Altdatenmigration, echte Dokumente/Telefone/Touch sowie kaufmaennische Abnahme.

Abschliessender Browser- und frisch gebauter separater Windows-Nachlauf bestanden:
elf Hauptansichten, kombinierte Suche/Filter, Filtererhalt nach vollstaendigem
Server-Neuladen, korrekte Leertreffer, bekannte/unklare Belegaktionen, sichtbare
Quarantaene ohne ihren Download und kein Fremdfirmen-Dokument. Bei 1440/390 Pixeln
keine horizontalen Seiten-/Panel-/Bedienelement-Ueberlaeufe; Dateinamen <= 18 Pixel
statt globaler H3-Groesse. Screenshots visuell geprueft unter
tmp/workspace-ui/{browser,desktop}/documents-desktop.png, documents-phone.png
und document-actions-390.png. Konto-/Sitzungswechsel, Fenster und Kalkulations-/
Zeitlabore laufen vorher im selben isolierten Szenario. Metadatenfixtures sind
kein OCR-/Originalbeleg-/Buchungsnachweis. Testkonten, Laufprofile und jeweils
neue Wegwerfdatenbanken regulaer entfernt; Supabase mit erhaltenen Backup-Volumes
wieder gestoppt. Bestehende Deprecation-/Proxy-Shutdown-ECONNRESET-Meldungen im Log.

Typecheck, regulaerer/gezielter Lint, Scope-, Inventar-, Import-, beide Changeset-
Diffchecks, Artefakt-Hygiene und lesender Release-Dokumentcheck bestanden. Normaler
Installer, beta.yml, dist/index.html und normale app.asar bleiben SHA256-identisch.
Keine neue Abhaengigkeit, bestehende Firmenmigration oder Veroeffentlichung;
nur das ignorierte separate Windows-Testpaket neu gebaut.

## Serverweite Belegsuche und Nachladen: Nachlauf vom 16.10.2026

Neue GET-Abfrage /procurement/document-inbox/search fuer den bereits zentralen
Dokumenteneingang in Einkauf und Dokumente. Alte Array-Abfrage bleibt kompatibel
und auf 200 beschraenkt, wird dort aber nicht mehr als Suchbasis verwendet.
Suche nach Dateiname/Absender/Betreff sowie bekannten uebersetzten Typ-/Status-
und Quellenbezeichnungen; Status/Dokumentart kombinierbar. Unbekannte Typen
einschliesslich null werden unter Sonstige/offen eingeschlossen. %, _ und
Backslash sind Suchzeichen, keine frei nutzbaren SQL-Wildcards. Keine Suche
in Dateiinhalt/OCR-Volltext und kein neuer Zugriff auf fremde Firmenbelege.

Die Firma stammt ausschliesslich aus dem bestehenden authentifizierten Kontext;
PROCUREMENT_READ bleibt erforderlich. Unbekannte Parameter, Mehrfachwerte,
zu lange/ungueltige Suche, Filter und Seitenmarkierung werden abgewiesen.
Standardseite 50, serverseitig hoechstens 100 Datensaetze pro Anfrage. Reihenfolge
receivedAt DESC, id DESC; Fortsetzung ohne Offset und ohne notwendige Existenz
des vorherigen Datensatzes. Cursor ist kanonisch validiert und an Firma, Suche,
Status, Art und Seitengroesse gebunden; er ist keine Berechtigung und kein
signiertes Sicherheits-Token. Jede Abfrage erzwingt erneut den eigenen Mandanten.
Metadatenprojektion ohne Originalbytes/Extraktion; Trefferzahl und jeweilige
Seite kommen aus einer RepeatableRead-Lesetransaktion. Zwischen Seiten koennen
Belege/Status wechseln, daher ist die Zahl als Stand des letzten Abrufs benannt,
nicht als historisch eingefrorener Archivbestand. Keine Schema-/Indexmigration.

Die UI sucht nach kurzer Eingabepause serverseitig und laedt nur auf ausdruecklichen
Knopfdruck weitere 50 Treffer. Kein lokaler 200er-Fallback. Erste Ladefehler
entfernen alte Treffer/Originalmails; Fehler beim Nachladen behalten sichtbare
Treffer und bieten bewusste Wiederholung. Filter bleiben beim Aktualisieren
erhalten, neue Filter verwerfen alle alten Seiten. Laufende Abfragen werden
abgebrochen; veraltete Antworten und gehaltene alte Refresh-/Nachlade-Callbacks
koennen eine neue Suche nicht ueberschreiben oder abbrechen. Dies schuetzt auch
einen bereits laufenden Upload mit zwischenzeitlich geaendertem Filter. Der
API-Client prueft Seitenmetadaten, begrenzte Seitengroesse, eindeutige IDs,
Status/Quelle/Datum/Hash und sperrt versehentlich enthaltene Originalbytes.
Keine automatischen Wiederholungen oder neuen Buchungs-/Norm-/Freigaberegeln.
Original-E-Mails bleiben separat auf 200 begrenzt; ihre Quarantaene unveraendert.

168 Beta-Suiten / 1.640 Tests ohne Auslassung bestanden (23 neue Faelle),
80 Legacy-Suiten unveraendert separat. 65 gezielte Suchhook-/API-/Panel-/Eingangs-
Tests und vier neue Backend-Domaenentests bestanden; Procurement-Service baut.
Produktinventar 129 Quellen / 85 unterschiedliche Evidenz-Suiten, Importclosure
393 Quellen. Neue Backend-Domaene/-Suite separat im Backend-Changeset exakt
zugeordnet. Bestehende Einkaufstests mocken die neue Seitenantwort statt des
alten Arrays; Testauswahl nicht reduziert. Keine neue Paketabhaengigkeit.

Reales lokales JWT-/Gateway-/PostgreSQL-Browserlabor bestanden: 220 aeltere
Metadatenfixtures zusaetzlich zu den bestehenden fuenf Belegen. Ein Sonderbeleg
liegt ausserhalb der alten 200er-Liste und wird jetzt direkt gefunden; %, _
werden woertlich gesucht. Seiten mit 17 Eintraegen pruefen gleiche Zeitstempel,
Fortsetzung und einen waehrenddessen neu eingefuegten Beleg ohne Duplikate.
Die UI laedt anschliessend 50/100/150/200/226 eigene Treffer, findet den alten
Sonderbeleg direkt, behaelt kombinierte Filter beim Aktualisieren und bleibt
bei 390 Pixeln innerhalb der Panel-/Bedienelementgrenzen. Ungueltige Anfragen,
fehlendes/falsches Token, Gast-/geaenderte Rolle und gefaelschte Firmenheader
sind abgeprueft. Die Metadatenfixtures sind kein OCR-/Originalbeleg-/Buchungs-
nachweis. Nach Aufbau unveraenderte Beleg-/Mail-/Projekt-/Angebotsanzahlen und
keine Geschaefts-API-Mutation der Tour.

Ein Zwischenlauf verwendete nach den vorherigen realen Abmeldungen das bereits
widerrufene urspruengliche Labortoken (401 statt erwarteter Rollenpruefung 403).
Der Nachlauf meldet das eigene Laborkonto vor diesen Endpunktpruefungen neu an;
die Produktberechtigung wurde nicht veraendert. Frisches Token, erneute echte
Rollenpruefung und kompletter Browserablauf bestehen. Fehlgeschlagene Laeufe
zaehlen nicht als Abnahme. Offen bleiben Dateiinhalt-Volltext, komplettes
Projekt-/Mailarchiv, grosse Last-/Indexpruefung sowie reale Firmen-/Telefonabnahme.

Abschliessender Nachlauf im frisch gebauten separaten Windows-Testpaket ebenfalls
bestanden: echte Suche jenseits 200, woertliche Sonderzeichen, Rolle/Firma/Cursor,
gleiche Zeitstempel/Neuzugang ohne Duplikate und 50/100/150/200/226 UI-Treffer.
Elf Hauptansichten bei 1440/390 Pixeln, Filtererhalt, Konto-/Sitzungswechsel und
App-Neustart; kein horizontaler Panel-/Feldueberlauf und keine Tour-Geschaefts-
API-Mutation. Screenshots unter tmp/workspace-ui/{browser,desktop}/documents-*.png
und document-actions-390.png visuell geprueft. 65 gezielte Tests nach letzter
Callback-Haertung bestanden; ganzer Quellstand 168 Suiten / 1.640 Tests gruen.

Typecheck, regulaerer/gezielter Lint, Scope-, Inventar-, Import-, beide Changeset-
Diffchecks, Artefakt-Hygiene und lesender Release-Dokumentcheck bestanden. Normale
Installer-/beta.yml-/dist/index.html-/app.asar-Artefakte bleiben SHA256-identisch.
Testkonten, regulaere Laufprofile und neue Wegwerfdatenbanken entfernt; lokale
Supabase-Umgebung mit erhaltenen Backup-Volumes wieder gestoppt. Bestehende
Deprecation-/Proxy-Shutdown-ECONNRESET-Meldungen im Log bleiben erkennbar.
Keine neue Abhaengigkeit, bestehende Firmenmigration, produktive Freigabe oder
Veroeffentlichung; nur das ignorierte separate Windows-Testpaket wurde erneuert.

## Beleg und Projektbezug: Nachlauf vom 17.10.2026

Bereits verknuepfte Dokumente erhalten eine direkte Aktion "Beleg & Projektbezug"
statt einer erneuten Uebernahmepruefung. Der gemeinsame, nur bei Bedarf geladene
Dokumentdialog zeigt den gespeicherten Zielbeleg mit lesbarer Nummer und Status,
bei Rechnungen die Lieferanten-Rechnungsnummer, bei Wareneingaengen deren Nummern
und Lieferscheinreferenzen. Fruehere Lieferanten-AB-Revisionen sind gekennzeichnet.
Alle tatsaechlich referenzierten Bestellungen einer Sammelrechnung/-lieferung
werden aufgeloest; nicht nur die Hauptbestellung. Firmenbestellungen ohne Projekt
und nicht verfuegbare Projektverweise sind keine erfundenen Bauvorhaben.

Neuer GET /procurement/document-inbox/:id/links: bestehendes PROCUREMENT_READ,
serverseitiger Firmenkontext, keine Queryparameter, private/no-store und eine
RepeatableRead-Transaktion. Ausdrueckliche Metadatenprojektion ohne Preise,
Budgets, Extraktion, Dateiinhalte oder Kostenbetraege. Harte Grenzen: 200
Bestellungen/Wareneingaenge/Nebenkostenpositionen, 2.000 Rechnungspositionen und
Nebenkostenzuordnungen; bei Ueberschreitung kein abgeschnittenes Erfolgsergebnis.
Fehlende/fremde Zielbelege, unvollstaendige Bestellketten und widerspruechliche
Projekt-Snapshots liefern keine teilweise scheinbar vollstaendige Zuordnung.
Unbekannte Altverknuepfungen, unuebernommene Dokumente und Lesefehler bleiben
unterscheidbar. Originale und OCR werden nicht erneut ausgelesen.

Der Client prueft Firma/Dokument, genaue Felder, Status, Duplikate und die
Projektstruktur. Laden/Abbruch/Kontowechsel und ausdrueckliches Wiederholen sind
abgesichert. Der Workspace-Aktualisierenknopf bleibt waehrend des Dialogs gesperrt.
USER duerfen den kostenfreien Belegbezug lesen; erst Admin/Projektleitung sehen
den Einstieg in die vorhandene servergesicherte Einkaufs-Nachkalkulation eines
Bauvorhabens. Diese zeigt bewusst den ganzen Projektbestand, nicht nur den
ausgewaehlten Beleg. Das reine Oeffnen aendert, genehmigt oder bucht nichts.

Wichtig: Bestell-/AB-/Wareneingangswerte werden nicht nochmals zu Istkosten
addiert. Rechnungen in Pruefung bzw. abgelehnte Rechnungen bleiben entsprechend
erklaert. Auch ein freigegebener Beleg ist kein Beweis fuer vollstaendige
Projektkosten: weitere Qualitaetspruefungen und der tatsaechliche Stichtag gelten
in der bestehenden Kostenansicht. Kein neuer Gewinn-/BWA-/Restprognose-Ausbau,
keine automatische Neuzuordnung, kein vollstaendiges Projektdokumentenarchiv,
keine neue bestehende Firmenmigration oder Veroeffentlichung.

Verifiziert: 170 Beta-Suiten / 1.672 Tests ohne Auslassung, 32 neue Faelle;
65 gezielte Dialog-/API-/Paneltests und fuenf neue Backend-Domaenentests.
Typecheck, regulaerer/gezielter Lint, Procurement-Build, Scope, Inventar,
Importclosure (395 Quellen), beide Diffchecks, Artefakt-Hygiene und lesender
Release-Dokumentcheck bestanden. Exakte Zuordnung jetzt 131 Produktquellen /
87 Evidenz-Suiten; keine Erweiterung der Zwei-Seiten-Kompatibilitaetsgrenze.

Echter lokaler Supabase-/JWT-/PostgreSQL-/Browserlauf und frisch gebautes
separates Windows-Testpaket bestanden dieselbe Probe. Alle fuenf Zielarten,
fruehere AB-Revision, Mehrbestellungs-Lieferung, Fremdfirmen-404, fehlendes Ziel,
unbekannter Alttyp und strikte Metadatenprojektion geprueft. Echter USER-Zugang
liest Belegbezug, bekommt aber beim Kostenendpunkt 403, auch mit gefaelschten
Rollen-/Firmenheadern. Eine geaenderte Spiegelrolle ist keine gueltige USER-
Sitzung: fuer diesen Nachweis werden eigene frische USER-/Fremdfirmensitzungen
benutzt, keine Auth-Pruefung abgeschwaecht.

Der explizite synthetische Sammelbeleg verteilt 660 EUR auf drei Bestellungen:
zwei echte Laborprojekte und eine Firmenbestellung. Im ersten Bauvorhaben zeigt
die vorhandene Nachkalkulation 220 EUR, darin 20 EUR Ruestkosten. Die Daten wurden
nur in der frisch benannten Wegwerfdatenbank angelegt; sie sind kein Nachweis
von OCR, Originaldatei, fachlicher Rechnungsfreigabe oder echtem Lieferantenversand.
Die Testfixtures beachten Original-/Belegketten-Trigger; zwischenzeitlich falsche
Fixture-MIME-/Extraktionsfelder und ein ungueltiger Rollenwechsel wurden korrigiert,
nicht durch Abschalten der Datenbank- oder Zugriffsschutzregeln umgangen.

Elf Hauptansichten sowie neuer Dialog/Kostenrueckweg bei 1440/390 Pixeln,
Konto-/Sitzungswechsel und Windows-Neustart bestanden. Der lesende Tourteil
veraendert weder Bestand noch Bestell-/Rechnungsrevisionen, Status, updatedAt,
Zuordnungs-/Wareneingangs-/Auditzaehler. Keine Geschaefts-API-Mutation waehrend
der Tour. Screenshots unter tmp/workspace-ui/{browser,desktop}/document-project-
{links,costs}-{1440,390}.png; Browser gross/schmal und Windows gross visuell
geprueft. Lange Inhalte scrollen im gemeinsamen Fenster, der Schliessenknopf
bleibt erreichbar. Reales Telefon/Touch/Druck und Firmenabnahme bleiben offen.

Normale Installer-/beta.yml-/dist/index.html-/app.asar-Dateien SHA256-identisch;
nur das separate ignorierte Windows-Laborpaket erneuert. Testkonten, neue
Testdatenbanken und regulaere Laufprofile bereinigt. Lokale Supabase-Umgebung
anschliessend mit erhaltenen Backup-Volumes gestoppt. Bestehende Deprecation-
und Proxy-Shutdown-ECONNRESET-Meldungen nach erfolgreicher Probe nicht als
fehlerfreies Log ausgegeben. Kein neuer Paketdienst, keine Veroeffentlichung.

## Lieferscheintyp und passende Belegaktionen: Nachlauf vom 17.10.2026

Konkreter Befund: Die vorhandene Wareneingangsbuchung speichert einen zuvor
offenen DELIVERY_NOTE als SUPPLIER_DELIVERY_NOTE. Anzeige und Filter kannten
bislang nur den ersten Typ. Bereits uebernommene Lieferscheine konnten deshalb
unter "Sonstige" landen und aus dem Filter "Lieferschein" bzw. der Suche nach
dieser deutschen Dokumentart verschwinden.

Die darstellende Ansicht normalisiert beide Typen, die Server-Suche beruecksichtigt
beide beim bestehenden oeffentlichen Filter DELIVERY_NOTE und beim Suchbegriff
Lieferschein. "Sonstige" schliesst beide aus. Status, Textsuche und Cursor bleiben
kombinierbar und unter der autorisierten Firma. Es gibt keinen zusaetzlichen
internen Filterwert und keine Umschreibung der gespeicherten Originale, Belegart
oder Verknuepfung; der bestehende Serverbestand wird korrekt gelesen.

Die UI bietet eine Uebernahmepruefung nur fuer eingegangene/pruefbeduerftige
Dokumente ohne gespeicherten Verknuepfungstyp und ohne Verknuepfungs-ID an.
Abgelehnte, bereits uebernommene und gerade verarbeitete Rechnungen zeigen keine
scheinbar neue Pruef-/Uebernahmeaktion. Auch unvollstaendige Verknuepfungen sind
kein neuer Beleg. Reprozessieren bleibt zusaetzlich an Schreibrecht, Dokumentart
und Status gebunden. Originaldownload und gespeicherter Projektbezug bleiben
erhalten; Server-Berechtigungen, Revisionen und Buchungsregeln sind unveraendert.
Offene XML-Rechnungen bleiben ausdruecklich auch schreibgeschuetzt pruefbar.
STEP oder unpassende MIME-Typen erhalten keine Rechnungs-/Bestell-/Lieferschein-
Pruefaktion nur aufgrund eines Auslesewerts.

170 verbindliche Beta-Suiten / 1.688 Tests ohne Auslassung bestanden (16 neue
Oberflaechenfaelle). 73 gezielte Panel-/Belegbezug-/Such-API-Tests sowie fuenf
Such-Domaenentests einschliesslich eines neuen Aliasfalls und Procurement-Build
bestanden. Keine Inventarerweiterung: 131 Produktquellen / 87 Evidenz-Suiten,
170 Beta-/80 separate Legacy-Suiten, Importclosure 395 Quellen. Typecheck,
regulaerer/gezielter Lint, Scope/Inventar/Import, beide Diffchecks, Artefakt-Hygiene
und lesender Release-Dokumentcheck bestanden.

Realer lokaler Browser-/JWT-/PostgreSQL-Lauf bestanden: ein offener Lieferschein
und zwei uebernommene Einzel-/Sammellieferscheine im gemeinsamen Filter, genau
zwei Treffer bei LINKED + Suchwort Lieferschein, kein Treffer unter Sonstige,
drei Aliasgruppentreffer auch in Einzelseiten ohne Duplikat. Die abgesicherte
Firmen-/Rollenprobe sowie die bisherige 226-Belege-/Projektkosten-Tour bleiben
enthalten. Abgelehnte/verarbeitete Rechnungen mit vorhandenem Auslesewert zeigen
keine Uebernahme-/Neuausleseaktion, der Originalzugang bleibt sichtbar. Neue
Metadatenfixtures nur in der strikt benannten frischen Wegwerfdatenbank, kein
OCR-/Datei-/Fachfreigabenachweis. Die rein lesende UI-Tour veraendert weder
Belegstaende, Revisionen, Status oder Zuordnungs-/Auditzaehler.

Schmale 390-Pixel-Filter-/Belegansicht geometrisch und unter
tmp/workspace-ui/browser/document-delivery-filter-390.png visuell geprueft;
kein horizontaler Panel- oder Aktionsueberlauf. Echte Telefon-/Touch- und
Firmenabnahme sowie allgemeiner OCR-/Mail-/Projektarchivausbau bleiben offen.

Abschliessende Probe im frisch gebauten separaten Windows-Paket ebenfalls
bestanden, einschliesslich App-Neustart, echter Rollen-/Firmentrennung, gemeinsamem
Lieferscheinfilter und passenden Aktionen bei Ablehnung/Verarbeitung. Elf
Hauptansichten sowie die 226-Belege-/Kosten-Tour weiterhin gruen; unveraenderte
Geschaeftsdaten nach der lesenden Tour. Windows-Screenshot
tmp/workspace-ui/desktop/document-delivery-filter-390.png ebenfalls visuell
geprueft. Normale Installer-/beta.yml-/dist/index.html-/app.asar-Artefakte bleiben
SHA256-identisch; nur das ignorierte Windows-Testpaket erneuert. Keine neue
Abhaengigkeit, bestehende Firmenmigration oder Veroeffentlichung. Synthetische
Konten, neue Testdatenbanken und regulaere Laufprofile bereinigt; lokale Supabase-
Umgebung mit erhaltenen Backup-Volumes gestoppt. Bekannte Deprecation-/Proxy-
Shutdown-ECONNRESET-Meldungen nach den bestandenen Checks bleiben dokumentiert.

## Wareneingangsfenster und Restmengen: Nachlauf vom 17.10.2026

Die Lieferscheinpruefung nutzt jetzt denselben DocumentDialog/DialogFrame wie
die zentralen Dokumente: konventionelle rechte Fenstersteuerung, verschiebbar
und skalierbar, fester Kopf/Fuss und nur innen scrollender Inhalt. Erkannte
Belegdaten, Pruefstand, Mengen und bewusste Empfangsbestaetigung sind getrennte
Abschnitte. Eine lokal seitlich scrollbar benannte Tabelle zeigt keine Preise;
Mengen werden deutsch formatiert, der Hinweis aufs seitliche Verschieben ist
sichtbar. Unpassende Textumbrueche in "Pos." sind vermieden.

Restmengen werden anhand der deliveryLineNumber zugeordnet, nicht mehr anhand
der zufaelligen Reihenfolge der Vorschlagszeilen. Fehlende/doppelte Zuordnung,
doppelte Originalpositionsnummer, fehlender Bestellpositionsbezug, Mengenwechsel,
Positionsprobleme, negative/nicht endliche Restwerte oder ein klaerungsbeduerftiger
Gesamtvorschlag bleiben "Ungeklaert". Bei einer ungeklaerten/strukturell
widerspruechlichen Einzelposition bleiben auch Empfangsbestaetigung und
Buchungsaktion gesperrt, selbst wenn ein inkonsistenter Gesamtvorschlag noch
READY meldet. Die Restmenge ist der offene Bestellbestand nach dieser Lieferung,
nicht die urspruenglich bestellte Gesamtmenge. Fuer mehrere
Bestellungen wird kein Einzelbestellungs-Rest vorgetaeuscht; die geprueften
Zuordnungsresultate stehen darunter. Doppelte identische Bestellreferenzen
oeffnen nicht gleichzeitig Einzel- und Sammelpruefung. Ohne erkannte Positionen
gibt es keine Einzelbuchungsaktion.

Alle Schliesswege laufen ueber denselben Schutz: Footer, X und Escape fragen
bei Empfangsbestaetigung bzw. ausgewaehlter Mehrbestellungszuordnung nach; bei
laufender Buchung sind sie gesperrt. Auswahl gilt nur fuer dieses offene Fenster,
kein dauerhafter Geschaeftsentwurf. Bestaetigung und Buchungsfreigabe werden
weder als Entwurf gespeichert noch spaeter automatisch wiederhergestellt.
Reiner Lesefehler kann ausdruecklich erneut geprueft werden; eine ungewisse
Buchungsantwort bietet weiterhin keinen blinden Wiederholungsversuch. Erfolg
bleibt bei fehlgeschlagenem Uebersichtsrefresh erhalten.

Gepruefte Sammelzuordnung muss zu Dokument-ID, Originalhash und Extraktionshash
des angezeigten Belegs passen. Antworten nach Dialogwechsel/-unmount bleiben
wirkungslos; eine spaete Einzel-/Sammelbuchung setzt nicht den Busy-Stand eines
neuen Fensters zurueck und startet dort keinen Uebersichtsrefresh. Serverrechte,
Hashes, aktuelle Bestellrevisionen, Duplikatschutz und atomare Sammelbuchung
bleiben unveraendert. Keine Backend-/Datenbankmigration, keine Preisergaenzung,
keine neue automatische Empfangs-, Rechnungs- oder Kostenbuchung.

170 Beta-Suiten / 1.712 Tests ohne Auslassung bestanden, 24 neue Faelle;
37 gezielte Dialog-/Zuordnungstests gruen. Exakte Inventare unveraendert:
131 Produktquellen / 87 Evidenz-Suiten, 170 Beta-/80 separate Legacy-Suiten,
Importclosure 395 Quellen. Typecheck, regulaerer/gezielter Lint, Scope, Inventar,
Import, beide Diffchecks, Artefakt-Hygiene und lesender Release-Check bestanden.

Reale lokale Browser-/Supabase-/JWT-/PostgreSQL-/deutsche OCR-Proben fuer Einzel-
und Sammellieferschein bestanden: 3 statt 2 offene Stueck bleiben gesperrt;
2 Stueck werden erst per Checkbox gebucht. Sammelbeleg fuer zwei Bestellungen
zeigt Reste 0/2; unpassende Auswahl entfernt den alten Prueferfolg. Falscher Hash,
alte Versionen, fremde Firma, erneute Uebernahme und normalisierte Duplikate bleiben
gesperrt. Erzwungener Fehler am zweiten Sammel-Wareneingang rollt beide zurueck;
die danach bestaetigte Buchung erzeugt genau einen Batch mit zwei Kindern.
Nur frische, benannte Wegwerfdatenbanken und selbst erzeugte Laborbilder verwendet.

Die reale Buchungsanfrage wird fuer den Busy-Test nur kurz zurueckgehalten und
dann unveraendert an den lokalen Server durchgelassen, keine Antwort simuliert.
Waehrenddessen Footer/X gesperrt, Escape bleibt ohne Schliess-/Verwerfungsdialog,
genau ein POST und anschliessend echte 201-Antwort. Verwerfen einer offenen
Bestaetigung/Zuordnung wird im echten Dialog abgelehnt; Eingaben bleiben erhalten.
In der Pruefphase keine Beleg-/Mengenaenderung, erst ausdrueckliche Buchung mutiert
die eigene Testdatenbank. Das ist ein synthetischer OCR-/Buchungsnachweis, keine
allgemeine Lieferanten-/E-Mail-/Handy-/Firmen- oder Normabnahme.

Fenster werden bei fester 1440-Pixel-App auf 540/900 Pixel gezogen: Metadaten
wechseln nach Fensterbreite zwischen einer/zwei Spalten. Ansichten bei
320/390/1440 Pixeln passen ohne horizontalen Body-/Feldueberlauf; nur die
Positionstabelle scrollt bei Bedarf seitlich, Schliessen bleibt erreichbar.
Screenshots unter tmp/delivery-review/browser/{single-2,single-3,multi}-*.png.
Einzelansicht gross/schmal visuell geprueft; reale Touch-/Druckabnahme offen.
Die alten CSS-Kartenselektoren im Labor wurden auf die vorhandenen benannten
article-Karten angepasst, keine Pruefung entfernt. Die Teil-Labore mounten
nur Auth/Einkauf; bekannte Hintergrund-404 fuer Issuer-/Ausgangslieferscheinrouten
sind kein Nachweis dieser fremden Routen und werden nicht als fehlerfreies Log
behauptet. Vollstaendige Workspace-Proben bleiben getrennte Evidenz.

Abschliessender Stand nach letzter Positions-/Buchungssperre: alle 170 Suiten /
1.712 Tests ohne Auslassung bestanden, 37 direkte Dialog-/Zuordnungsfaelle.
Browser-Einzel-/Sammelbeleg erneut bestanden. Frisch aus dem finalen Quellstand
gebautes separates Windows-Paket besteht beide realen OCR-/Buchungsszenarien,
inklusive Neustart, Sitzung/Firma, 540/900-Pixel-Fenstern, 320/390/1440-Pixel-
Ansichten, Verwerfungsabfrage und allen gesperrten Schliesswegen waehrend
zurueckgehaltener echter Buchungsanfrage. Auch bei inkonsistentem READY-Gesamtflag
bleiben ungeklaerte Einzelpositionen ohne Bestaetigungs-/Buchungsschaltflaeche.
Falsche Zeilenreihenfolge erhaelt dagegen ihren richtigen geprueften Rest.

Aktuelle Screenshots unter tmp/delivery-review/{browser,desktop}/; Einzel-
und Sammelansicht gross/schmal visuell geprueft. Kein Preisfeld hinzugefuegt,
keine Empfangsfreigabe wiederhergestellt und keine bestehende Firmendatei
umgeschrieben. Allgemeine Handy-/Touch-/Papier-/Lieferanten- und Firmenabnahme
bleiben offen; hochlesbare synthetische Laborbilder sind kein OCR-Qualitaets-
versprechen fuer beliebige Originale.

Normale Installer-/beta.yml-/dist/index.html-/app.asar-Artefakte bleiben
SHA256-identisch. Nur das separate ignorierte Windows-Testpaket erneuert, kein
neuer Installer, keine Signierung/Veroeffentlichung. Synthetische Konten,
frische Testdatenbanken und regulaere Laufprofile wurden bereinigt; lokale
Supabase-Umgebung mit erhaltenen Backup-Volumes wieder gestoppt. Bekannte
Deprecation- und Proxy-Shutdown-ECONNRESET-Meldungen bleiben im Log sichtbar.

## Eingangsrechnungsfenster: Nachlauf vom 17.10.2026

DocumentInboxExtractionDialog verwendet jetzt den gemeinsamen DocumentDialog-
Fensterrahmen: rechte Steuerung, Ziehen/Skalieren, fester Kopf/Fuss, separat
scrollender Inhalt. Oben stehen Pruefstand, Rechnungsnummer/Lieferant und
naechster Schritt. Benannte Abschnitte trennen Originaldaten, Betraege,
Normpruefung, Positionen, Belegabgleich, Nebenkosten und Steuerbestaetigung.
Seltene Berichts-/Bestelldetails sind aufklappbar. Metadaten/Positionskarten
reagieren auf Fensterbreite. Fehlende Waehrung ist nicht automatisch EUR,
fehlende oder nicht endliche Betraege sind nicht null.

Uebernahme bedeutet PENDING_REVIEW, weder Freigabe noch Zahlung. OCR-Auslesewert,
Abgleichpunkte und technischer Pruefbericht sind keine fachliche Freigabe.
Vorhandener Nullsteuer-/13b-Pruefschritt bleibt ausdruecklich; geaenderter
Nachweis entzieht seine Bestaetigung. Kein neuer Steuerfall/Normnachweis.
Fehlende/doppelte/fremde/umsortierte Positionsvergleiche, fehlende OrderLine-Ids,
ungueltige Kandidatenrevisionen und harte Sperren bieten keine Uebernahme,
auch bei inkonsistentem LIKELY-Gesamtflag. Die Serverroute koppelt Original-
und Vergleichszeilen weiterhin nach Reihenfolge, deshalb muss diese passen.
Nebenkosten nie vorgewaehlt; Auswahlwechsel entzieht Bestaetigung. Alle
ausgewaehlten Bestellrevisionen werden mitgegeben, auch bei Beteiligung nur
ueber den gewaehlten Nebenkostenschluessel. Server prueft/rechnet unveraendert.

Offene Nachweise/Zuordnungen schuetzen Footer/X/Escape mit Verwerfungsfrage.
Waehrend Uebernahme keine Schliesswege, Aenderungen oder doppelte Ausloesung.
Nach unsicherer Antwort kein blindes Wiederholen und keine falsche Aussage,
es sei sicher nichts angelegt worden: erst schliessen, Bestand aktualisieren,
neu pruefen. Belegwechsel/unmount ignoriert spaete Antworten/alte Callbacks.
Nachweise und fachliche Bestaetigungen werden nicht als Entwurf persistiert.
Expliziter Lesewiederholversuch nur bei Ladefehler; falsche Beleg-Id abgewiesen.
Downloadfehler generisch, kein Fehlertext/Anbieterbody nach aussen.

38 direkte Dialogtests, 30 davon neu, bestanden; erster kompletter Lauf
170 Suiten / 1.742 Tests ohne Auslassung. Inventar unveraendert: 131 Quellen /
87 Evidenz-Suiten, 80 Legacy-Suiten separat, Importclosure 395. Browserlabor
mit echter deutscher OCR sowie separater XML-/KoSIT-Probe bestanden:
3 berechnete gegen 2 erhaltene Stueck und unsichere OCR gesperrt; passende
2 Stueck erzeugen genau eine Rechnung in PENDING_REVIEW. XML behaelt 99 EUR
netto/separate Rabatte und Zuschlaege. Originalbytes/Hash, Rechte/Mandant,
Duplikats-/Versionsschutz und spaetere getrennte Freigabe bleiben geprueft.
Der Busy-Test haelt nur einen echten lokalen POST auf und laesst ihn durch;
keine Antwort simuliert. Fenster 540/900 bei fester Appbreite sowie Ansichten
320/390/1440 ohne abgeschnittene Bedienelemente geprueft.

Gut lesbare, selbst erzeugte Laborbelege sind kein Versprechen fuer beliebige
Lieferantenoriginale/IMAP/Handy/Touch/Papier. Teil-Labore mounten nur Auth/Einkauf;
bekannte Hintergrund-404 fuer Issuer/Ausgangslieferschein sind kein Nachweis
dieser fremden Routen. Buildwarnungen/DEP0060/Proxy-Shutdown-ECONNRESET bleiben
sichtbar, kein Null-Fehler-Log.

Finaler Nachlauf nach kompakterem Kopf und korrigierter Zwischenueberschrift:
erneut alle 170 Suiten / 1.742 Tests ohne Auslassung bestanden. Die Schrift-
pruefung beruecksichtigt die vorhandene fluide App-Typografie (text-sm 14 bis
16 Pixel); eine feste 14-Pixel-Annahme im Labor wurde berichtigt, nicht die
globale Schriftgroesse veraendert. Hierarchie im echten Browser/Windows geprueft.
Typecheck, gezielter/regulaerer Lint, Scope, Inventar, Importclosure, beide
Diffchecks, Artefakt-Hygiene und lesender Releasecheck bestanden.

Browser-OCR und XML erneut bestanden; frisch aus finalen Quellen gebautes
separates Windows-Paket besteht beide Szenarien ebenfalls, inklusive Neustart,
persistierter Sitzung/Firma und gesperrter Schliesswege waehrend echtem POST.
Kommandos: backend test:local-scan-browser, test:local-invoice-browser,
build:local-beta-desktop, test:local-beta-desktop-scan sowie pnpm exec tsx
scripts/test-local-auth-gateway.ts --invoice --desktop --isolated-desktop.
Keine Mutationsergebnisse simuliert. XML-Folgeprobe prueft getrennte Freigabe,
verweigerten Manager-Zahlungsstatus und Adminstatus erst nach konsistenter
Summe; das ist ausschliesslich interner Teststatus, keine Bankzahlung.

Screenshots unter tmp/invoice-review/{browser,desktop}/ fuer scan-{2,3} und xml:
540/900-Pixel-Fenster bei grosser App; 320/390/1440-Pixel-Ansichten, ausserdem
gescrollte Originalpositionen/Abgleich bei 390/1440 Pixeln. Browser und Windows
gross/schmal visuell geprueft. Fachliche Nullsteuer-/Nebenkostenauthorisierungen
sind hier durch Dialogtests belegt, nicht durch die 19-Prozent-Scanprobe.

Normale Installer-, beta.yml-, dist/index.html- und app.asar-Dateien bleiben
SHA256-identisch. Nur ignoriertes separates Testpaket erneuert; keine neue
Signierung, Veroeffentlichung oder QA-Firmenfreigabe. Eigene Laborkonten,
frische Testdatenbanken und regulaere Laufprofile bereinigt; lokale Supabase-
Umgebung wieder mit erhaltenen Backup-Volumes gestoppt. Das frueher bereits
geschuetzte Altprofil wurde nicht erneut angefasst.

## Rechnungsabgleich nach Uebernahme: Nachlauf vom 17.10.2026

ServerInvoiceReviewDialog nutzt jetzt den gemeinsamen DocumentDialog-Rahmen
mit rechter Fenstersteuerung, Ziehen/Skalieren, festem Kopf/Fuss und eigenem
Scrollbereich. Mengen sind benannte Definitionen statt einer breiten Tabelle;
Belegbezug, Summen und Mengen-/Preisvergleich reagieren auf die Fensterbreite.
Alle Ueberschriften haben explizite Schriftgroessen. Rechnungsstatus erscheint
auf Deutsch; C62 als Stueck mit erhaltenem Originalcode, ohne Mengenumrechnung.
Geldanzeige mit zwei Nachkommastellen; feinere Einheitspreise bleiben aufklappbar.
Fehlende Betraege/Pruefergebnisse werden nicht als null oder bestanden
ausgegeben. Keine neue Buchungs-/Freigabe-/Zahlungsaktion hinzugefuegt.

Wichtiger Befund: Die bestehende GET-Route liefert financialConsistency bereits,
die bisherige Ansicht zeigte diese Summenpruefung aber nicht. Der bestehende
optionale Clienttyp beschreibt diese Daten nun. Positionen, Nebenkosten,
Bestellaufteilung und Rechnungsnetto werden aus genau diesem Serverergebnis
angezeigt, nicht im Browser neu berechnet. Auch bei Mengen-/Preisstatus MATCHED
erscheint ein Summenwiderspruch deutlich und die Uebersicht fordert Klaerung.
Eine fehlende/unvollstaendige Summenpruefung bleibt offen. Bereits bestehende
serverseitige Freigabe-/Zahlungssperren wurden nicht ersetzt oder gelockert.

Gespeicherter Pruefstatus und aktueller Vergleich bleiben getrennt. Spaeter
erfasste Rechnungen/Lieferungen werden erlaeutert, historische Pruefstaende
nicht erfunden. Revision/Waehrung des Servers betreffen nur die Hauptbestellung;
bei gemeldeten gemischten Waehrungen wird diese Waehrung nicht faelschlich
auf jede Bestellposition uebertragen. Stattdessen ausdrueckliche Klaerung,
keine Umrechnung oder erfundene Preisbewertung. Einzelne Bestellwaehrungen
sind im vorhandenen Review-DTO nicht ausgewiesen; diese Grenze bleibt sichtbar.

Kontrollierter Belegwechsel entfernt alte Daten sofort. Falsche Antwort-Id,
Lade-/Neuladefehler und spaete Antworten nach Wechsel/unmount werden abgefangen.
Neuladen ist nur GET; Schliessen eines laufenden Lesevorgangs bleibt erlaubt,
ohne Verwerfungsfrage oder Entwurfsdaten. Kein erneutes Oeffnen bei spaeter Antwort.

170 verbindliche Suiten / 1.763 Tests ohne Auslassung bestanden. Bestehende
Suite jetzt 33 Faelle, davon 21 neu. Inventar weiter 131 Quellen / 87 Evidenz-
Suiten, 80 Legacy-Suiten separat, Importclosure 395. Typecheck, gezielter/
regulaerer Lint, Scope, Inventar/Import, beide Diffchecks, Hygiene und lesender
Releasecheck bestanden. Keine neuen Serverrechte, Migration oder Rechenregeln.

Browser-XML-Labor mit echter KoSIT-Validierung und 99-EUR-Testrechnung bestanden.
Neuer lesender Pruefteil vergleicht vor/nach Oeffnen/Neuladen Rechnungs-/
Bestellrevisionen, Status, Betraege, Allokations-/Wareneingangs-/Auditzaehler
und faengt jede mutierende Beschaffungsanfrage ab: keine Aenderung. Echter
Loopback-GET zum Neuladen wird kurz aufgehalten, Fenster waehrenddessen geschlossen,
danach echte 200-Antwort durchgelassen und keine Wiedereroeffnung beobachtet.
540/900-Pixel-Fenster bei fester Appbreite und 320/390/1440-Pixel-Ansichten
geprueft, keine abgeschnittenen Bedienelemente; Kopf/Fuss bleiben erreichbar.
Bereits vorhandene kontrollierte Testdatenkorrektur von Positionsnetto 99 auf
100 EUR zeigt nun auch im echten Dialog den Summenwiderspruch, waehrend der
Mengen-/Preisabgleich passend bleibt. Lesen aendert den fehlerhaften Teststand
nicht. Spaetere Zahlungssperre und Korrektur bleiben separate Laboraktionen,
nur interner Status, keine Bankzahlung.

Screenshots unter tmp/stored-invoice-review/browser/ gross/schmal visuell
geprueft. Das ist keine Firmen-/Steuer-/Norm-/allgemeine OCR-Abnahme und
kein Nachweis fuer echte Handybedienung, Papier oder beliebige Lieferanten.
Teil-Labor mit Auth/Einkauf: bekannte Hintergrund-404 fremder Issuer-/
Ausgangslieferscheinrouten, DEP0060 und Proxy-Shutdown-ECONNRESET bleiben
sichtbar.

Abschluss: Browser-Scan- und XML-Labor sowie frisch aus dem finalen Quellstand
gebautes separates Windows-Paket bestehen beide Szenarien. Neuer lesender
Abgleichteil in allen vier Laeufen mit identischem DB-/Request-Nachweis gruen;
Windows zusaetzlich mit Neustart und persistierter Sitzung/Firma. XML zeigt
auch den kontrollierten Summenwiderspruch im echten Dialog, bestehende
Zahlungssperre bleibt wirksam. Keine Mutationsergebnisse/GET-Antworten simuliert.
Die Mengen-/Preis-/Summenansicht ist keine neue Buchungs- oder Steuerpruefregel.

Kommandos im backend: test:local-scan-browser, test:local-invoice-browser,
build:local-beta-desktop, test:local-beta-desktop-scan sowie pnpm exec tsx
scripts/test-local-auth-gateway.ts --invoice --desktop --isolated-desktop.
Fenster bei fester 1440-Pixel-App auf 540/900 Pixel gezogen; Ansichten bei
320/390/1440 Pixeln geprueft. Screenshots unter tmp/stored-invoice-review/
{browser,desktop}/{overview-*,position-*,window-*,inconsistent}.png; Browser/
Windows gross/schmal visuell geprueft. Reale Touch-/Papier-/Firmenabnahme offen.

Normaler Installer, beta.yml, dist/index.html und
release/win-unpacked/resources/app.asar bleiben SHA256-identisch. Nur separates
ignoriertes Testpaket erneuert, keine Signierung/Veroeffentlichung oder QA-Firmenfreigabe.
Regulaere eigene Testkonten/-datenbanken/-profile bereinigt, Supabase wieder
mit erhaltenen Backup-Volumes gestoppt. Geschuetztes Altprofil nicht angefasst.

## Bestellbelege und Lieferanten-AB: Nachlauf vom 17.10.2026

OrderDocumentReviewDialog nutzt jetzt DocumentDialog/DialogFrame statt des
eigenen fest zentrierten Fensters: uebliche rechte Steuerung, Ziehen/Skalieren,
fester Kopf/Fuss, separat scrollender Inhalt. Benannte Original-/Positions-/
Abweichungs-/Zuordnungsabschnitte reagieren auf die eigene Fensterbreite.
Positionskarten statt einer breiten Tabelle. Mengen, Originalpreise und
Liefertermine stehen getrennt; keine erkannten Termine als Warenempfang behandelt.
Geldanzeige mit zwei Nachkommastellen, feinere Einheitspreise aufklappbar.
Bei Waehrungsabweichung wird der Bestellpreis nicht faelschlich mit der
Waehrung der AB beschriftet; Originalwaehrung im Versandnachweis klaeren.

Wichtiger Befund: Bisher korrelierte die Ansicht Vergleichszeilen nach Array-
index. Jetzt eindeutige lineNumber-Zuordnung mit geprueften Originalwerten;
umsortierte Antworten erhalten den richtigen Vergleich. Fehlende/doppelte/
veraenderte Zuordnungen, fehlende Versand-Ids/Revisionen oder Schemabereitschaft
bieten keine Uebernahme. Eine alte Versandrevision darf trotzdem gueltig sein,
wenn der Server sie kommerziell als aktuell einordnet: operative Bestellversion
und Versandversion muessen nicht gleich sein. Server prueft weiterhin selbst.

Bestelldateien brauchen eindeutige Lieferanten-/Artikelstammdaten; Originalpreise
statt Katalogpreise. Firmenbestellung ohne Projekt bleibt moeglich, gewaehltes
Projekt muss vorhanden sein. Auswahlwechsel entzieht Bestaetigung. Lesefehler
und Stammdatenfehler werden getrennt gezeigt, expliziter Neuversuch nur dafuer.
Readonly-Bestellungen behaupten keinen laufenden Stammdatenabruf. Unbekannte
interne Pruefcodes werden nicht als Benutzeranweisung ausgegeben.

Footer/X/Escape schuetzen offene Projektwahl/Bestaetigung mit derselben
Verwerfungsfrage. Waehrend echter Uebernahme keine Schliesswege/Doppelausloesung.
Nach unbestaetigter Antwort kein blindes Wiederholen; nach Erfolg bleibt Erfolg
auch bei fehlgeschlagenem Uebersichtsrefresh. Belegwechsel/unmount ignoriert
spaete Antworten und alte Callbacks. Fachliche Bestaetigungen/Zuordnungen werden
nicht als Entwurf persistiert oder ungefragt wiederhergestellt. Originalhash,
Extraktionshash, Bestellversion und Versand-Id bleiben Teil der Serverpruefung.

170 verbindliche Suiten / 1.789 Tests ohne Auslassung bestanden; bestehende
Dialogsuite jetzt 37 Faelle, davon 26 neu. Weiterhin 131 Quellen / 87 Evidenz-
Suiten, 80 Legacy-Suiten separat, Importclosure 395. Typecheck, gezielter/
regulaerer Lint, Scope/Inventar/Import, beide Diffchecks, Hygiene und lesender
Releasecheck gruen. Keine Serverrechte, Migration oder Rechenregeln geaendert.

Neuer expliziter Labor-Schalter --supplier-orders --order-document-ui erweitert
die bestehenden Testskripte, nicht alle bisherigen Browser-/Kernlaeufe. Erst
bestehende API-Proben mit Originalschutz, Rollen/Mandanten, Hash/Version,
Konkurrenz, fehlender Schemabereitschaft und Rollback; dann echte UI-PDF-Probe.
Nur frisch erzeugte auth_gateway_test_*-Datenbank und eigene Laborkonten.
Firmenstammdaten/Projekt aus dem Labor, hochlesbare digitale PDF-Testbelege;
keine simulierten API-Antworten. Lesende Pruefphase bleibt ohne Geschaeftsmutation
und mit identischem Bestell-/AB-/Wareneingangs-/Rechnungs-/Audit-Snapshot.

Browser bestanden: 100 x 20 EUR aus Datei wird einmalig PENDING_APPROVAL,
nicht zum Katalogpreis 999 EUR, dem ausgewaehlten Projekt zugeordnet. Kein
Bestellversand oder Warenempfang durch die Uebernahme. Anschliessende ausdrueckliche
API-Freigabe/PORTAL-Versanddokumentation dient nur der synthetischen Vorbereitung
der AB, keine echte Mail. Die AB bestaetigt 80 x 21 EUR zum 20.10.2026 als
DEVIATION; Bestellung bleibt bei 100 x 20 EUR zum 15.10.2026, erhaltene Menge null.
Unklare Kalenderwoche sperrt die Uebernahme. Originalbytes/Pruefsummen bleiben
gleich. Echte lokale POSTs fuer Busy-Test nur aufgehalten/durchgelassen, genau
ein Request; Footer/X/Escape gesperrt. Abgelehntes Verwerfen behaelt Eingaben.

540/900-Pixel-Fenster bei 1440-Pixel-App, 320/390/1440-Pixel-Ansichten ohne
abgeschnittene Felder/Schaltflaechen. Screenshots unter tmp/order-document-review/
browser/ gross/schmal und Positionen visuell geprueft. Das ist keine allgemeine
OCR-, Handy/Touch-, Papier-, Steuer-/Norm- oder Firmenabnahme. Teil-Labor nur
Auth/Einkauf: bekannte fremde Issuer-/Ausgangslieferschein-404 sind kein Nachweis
dieser Routen. Build-/Deprecation-/Shutdown-Warnungen bleiben sichtbar.
Abschluss: frisch aus finalem Quellstand gebautes separates Windows-Paket
besteht denselben API-/UI-PDF-Ablauf, inklusive Neustart und persistierter
Sitzung/Firma. Browser- und Windows-Screenshots gross/schmal und Positionen
visuell geprueft; Szenarien mit Projektwahl/Verwerfungsabfrage, echten Busy-
POSTs, bewusster Uebernahme, abweichender AB und unklarer Kalenderwoche gruen.
Regulaerer Installer, beta.yml, dist/index.html und
release/win-unpacked/resources/app.asar bleiben SHA256-identisch. Nur separates
ignoriertes Testpaket gebaut, keine Signierung/Veroeffentlichung/Firmenfreigabe.

Reproduktion im backend nach lokalem Laborstart: pnpm exec tsx
scripts/test-local-auth-gateway.ts --supplier-orders --order-document-ui;
Windows nach build:local-beta-desktop zusaetzlich --desktop --isolated-desktop.
Die zuvor ausgeschaltete Docker-Umgebung wurde fuer das Labor gestartet;
andere vorhandene Container nicht gestoppt. Eigene Testkonten, frische Datenbanken
und regulaere Laufprofile wurden bereinigt. Supabase mit erhaltenen Backup-
Volumes wieder gestoppt; geschuetztes Altprofil nicht erneut angefasst.

## Aufgeraeumte Kalkulation und UI-UX-Vorbild: Nachlauf vom 17.10.2026

### Methode und Quellen

REA kann Seitenstruktur und beobachtetes Verhalten mit Belegen untersuchen;
es entscheidet nicht von selbst, welche Oberflaeche fuer unsere Anwender besser
ist. [REA-Browserdokumentation](https://github.com/morluto/rea/blob/742b6f587f3c4ef1b8212e7376d6f3a305b194dc/docs/browser-observation.md)
gelesen, keine REA-Installation oder Ausfuehrung. Fuer diesen gezielten Schritt
genuegen Quelltextpruefung, oeffentliche Gestaltungsrichtlinien und unsere echten
Browser-/Windows-Gegenproben. Keine fremden App-Konten, Skript-/Assetkopien,
neuen Anbieter oder Uebertragung interner Kundendaten.

Primaerquellen, erneut am 17.10.2026 abgerufen:

- [IBM Carbon: Datentabellen](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines): Zusatzinformationen bei Bedarf entfalten und Aktionen nachvollziehbar gruppieren. Als Gestaltungsprinzip uebertragen, keine Carbon-Komponenten oder Stile kopiert/installiert.
- [W3C APG: Disclosure](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/): Ein-/Ausklappen soll ueber die Tastatur bedienbar sein; Enter und Leertaste umschalten. Hier native `details`/`summary`, keine nachgebaute ARIA-Schaltflaeche mit abweichender Tastatursteuerung.

Die Quellen geben Muster vor, nicht den Nachweis, dass eine konkrete Ansicht
gut genug ist. Der Nachweis erfolgt an unserem echten Bildschirm und Workflow.
Dieser Nachlauf ist keine vollstaendige Barrierefreiheitszertifizierung.

### Sichtbar umgesetzt: Angebote → Kalkulation

Der zentrale Assistent war nach dem Preisvergleich sachlich ausfuehrlich,
zeigte aber viele wiederholte Erklaerungen und Details gleichzeitig. Jetzt:

- Drei benannte Abschnitte: Kunde/Bauvorhaben, Positionen kalkulieren,
  Pruefen/Speichern. Bestehende Felder/Rechenregeln unveraendert, ein eindeutiger
  abschliessender Speichern-Knopf und dieselbe bewusste Pruefbestaetigung.
- Quellenkarten im kompakten Ausgangszustand: Angebotsnummer, Preis, Art des
  Leistungsabgleichs, vorhandener Median und bewusste Preisaktion sichtbar.
- Originaltexte, genaues Datum, Textscore, Mengenvergleich und Medianregeln
  gemeinsam unter dem bekannten Einstieg „Originalposition vergleichen“.
- Mengen-/Alters-/Technik-/Ausreisserwarnungen bleiben ausserhalb des
  aufklappbaren Details. Die komplette Referenzliste ist kein zuklappbarer
  Warnungscontainer mehr. Historischer Preis ist sichtbar kein Ist-/Marktpreis.
- Selten benoetigte Erklaerung zur Preisgrundlage/Zwischensicherung aufklappbar;
  Ladefehler, fehlende weitere Historienseiten und echte Entwurfs-/Speicher-
  Rueckmeldungen bleiben direkt sichtbar. Fehlende Angaben korrekt im Singular
  oder Plural bezeichnet.
- Vorhandene Design- und Firmenfarb-Tokens beibehalten; keine zusaetzliche
  Komponentenbibliothek, globalen Dialog-/Button-Aenderungen oder neue
  abweichende Berechnung. Schmale Ansichten bleiben untereinander lesbar.

### Belegter Umfang

28 direkte Komponententests, sieben neue UX-Faelle: benannte Bereiche und genau
ein Abschluss, kompakte Defaults, reine Detailinteraktion ohne Aenderung von
Eingaben/Pruefstatus/Herkunft/Zwischenentwurf, sichtbare Warnungen trotz
geschlossener Details, Ausreisser, Kontowechsel und kein Dirty-Zustand durch
reines Lesen. Bestehende 21 Preis-/Mandanten-/Entwurfsfaelle bleiben erhalten.

170 deklarierte Beta-Suiten / 1.806 Tests bestanden. Echte lokale Browserprobe
ohne Antwort-Mocks mit JWT, Router und frischer Testdatenbank bestanden:
Abschnitte auffindbar, Details initial geschlossen, Enter oeffnet und Leertaste
schliesst bei 1440/390/320 px. Zusatzinhalt erscheint, kompakte Karte ist
niedriger als die geoeffnete; kein horizontaler Ueberlauf in beiden Zustaenden,
keine abgeschnittene Vergleichsaktion. Windows-Scrollleistenabstand wird wie
zuvor gesondert gemessen. Angebots-/Positionssnapshot bleibt beim Lesen und
Umschalten gleich. Preis-/Median-/Ausreisserpruefung und bewusst gespeicherter,
unversandter Angebotsentwurf ueber 336,34 EUR sowie Wiederherstellung bleiben
Teil derselben Probe.

Screenshots `tmp/calculation-reference-comparison/browser/`: `workspace-compact-*`,
`reference-compact-*` und geoeffnete `reference-*`; gross und schmal visuell
geprueft. Kein Beleg fuer die vollstaendige App oder native Beendenabfragen.

### Vorlage fuer weitere Bereiche, noch nicht pauschal umgesetzt

1. Jeder Arbeitsbereich bekommt eine erkennbare Aufgabe, sichtbare relevante
   Statusinformation und eindeutig zugeordnete Aktionen.
2. Zusatzdetails getrennt von der normalen Eingabe; Warnungen und
   Berechtigungs-/Speichersperren direkt an der zugehoerigen Aktion sichtbar.
3. Gleichartige Listen-/Fensteraktionen mit denselben bestehenden
   Komponenten, Begriffen, Abstaenden und Fokus-/Tastaturregeln umsetzen.
4. Nach jedem Teilbereich eigene reale Breit-/Schmal-/Kontowechselprobe,
   bevor eine allgemeine Verbesserung oder Gleichheit von Web/Programm gilt.

Naechste einzeln zu pruefende Bereiche: Angebotsuebersicht mit ihren
Zeilenaktionen, danach Dokument-/Projektlisten. Das ist Folgearbeit, keine
Behauptung, diese Ansichten seien durch diese Aenderung bereits neu gestaltet.

Abschliessender Nachweis: nach dem letzten Frontendstand erneut alle
170 Suiten / 1.806 Tests gruen; Browserprobe wiederholt und dasselbe neue
separate Windows-Paket gebaut/verifiziert. Auch dort kompakter/geoeffneter
Zustand und Enter/Leertaste bei 1440/390/320 px, reine Leseinteraktion,
Entwurf, Wiederherstellung sowie echter Neustart mit zentraler Sitzung
bestanden. Windows-Screenshots in `tmp/calculation-reference-comparison/desktop/`
visuell geprueft. Native Beendenabfrage bei ungespeicherten Eingaben weiterhin
manuell abzunehmen, nicht als neuer nativer Testnachweis ausgegeben.

Typecheck, regulaerer Lint, Produktgrenze, Import-/Testinventar, Frontend-/
Backend-Diff, Artefakthygiene und lesender Release-Dokumentcheck bestanden.
Gezielter Lint behaelt den bereits vorhandenen `epoch.current`-Cleanup-Hinweis;
bekannte NPM-/Build-/Proxywarnungen bleiben dokumentierte Grenzen, keine
pauschale Fehlerfreiheitsbehauptung. Nur eigene neue Testdaten/-konten/-profile
bereinigt, die beiden geschuetzten Altprofile nicht angefasst. Lokales
Supabase-Labor mit erhaltenen Backup-Volumes wieder gestoppt; andere Container
unveraendert. Regulaerer Installer, beta.yml, dist/index.html und normale
app.asar bleiben SHA256-identisch. Keine Signierung oder Veroeffentlichung.

## Angebotsuebersicht und Zeilenaktionen: Nachlauf vom 17.10.2026

Die Uebersicht unter Angebote verwendet jetzt eine separat pruefbare
`QuoteOverviewCard`. Kunde, Bauvorhaben, Angebotswert, Status, Datum und
Positionszahl sind geordnet; fehlende Angaben bleiben als fehlend erkennbar.
Revisionsursprung und Ersatzbeleg bleiben direkt sichtbar. Status wird
einheitlich dargestellt, einschliesslich „Abgelaufen“ statt „Unbekannt“ fuer
den ausdruecklich so gelieferten Serverstatus. Kein Status wird aus einem
vermuteten Datum errechnet.

Direkt an der Karte stehen Bearbeiten, PDF und – falls Aktionen zulaessig
sind – Mehr. Versand, Versandstatus, Weiterverarbeitung und Revisionen sind
darin gruppiert. Keine konkurrierenden gruenen/blauen Weiterverarbeitungs-
Hauptknoepfe pro Angebot. Kontakt/Telefon/Adresse sind ueber native Details
abrufbar. Vorhandene Seiten-/Sortier-/Filterlogik bleibt erhalten; Suche,
Sammelauswahl und schmale Innenabstaende umbrechen. Eine leere Trefferliste
erklaert die Filterlage, eine wirklich leere Angebotsmenge ihren Zustand;
kein zweiter konkurrierender Neuerstellen-Knopf.

Die Gestaltung nutzt das oeffentlich dokumentierte Prinzip kontextbezogener
Aktionen aus [IBM Carbon](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines),
abgerufen 17.10.2026. Kein fremder UI-Code, keine neue Bibliothek und keine
REA-Installation. Aktionshandler/PDF-/Versand-/Revisions-/Projekt-/AB-Workflows
bleiben in der vorhandenen Seite; das neue Modul stellt nur Daten und
zulaessige Einstiege dar. Die Bearbeitungsberechtigung sperrt nun auch den
Upload-/Weiterverarbeitungseinstieg fuer schreibgeschuetzte Profile; keine
neuen Serverrechte. Ersetzte Belege bleiben fuer Versand gesperrt.

Auswahlkaestchen visuell 20 px, umgebende anklickbare Flaeche mindestens
44 px. Die lokalen Mindestgroessen/Paddings vermeiden ein auf 44 px
aufgeblaehtes Kontrollkaestchen, ohne die grosse Klickflaeche zu entfernen.
Menues passen sich der verfuegbaren Bildschirmhoehe an. Keine globalen
Checkbox-, Button- oder Dialogaenderungen.

### Tests und Grenze

Neue verbindliche Beta-Suite mit 28 Tests fuer Status, drei direkte Aktionen,
readonly/geschuetzte/ersetzte Belege, Upload-/Versand-/Revisionsflags,
Weiterverarbeitung nur angenommener aktueller Angebote, Callbacktrennung,
Kontaktdetails, fehlende Daten, Auswahl und woertliche Fremdtexte. Ihre
Popup-Huelle ist fuer die Bedingungs-/Callbacktests vereinfacht: echtes
Floating-Layout in JSDOM benoetigte in den diagnostischen Einzelproben rund
38 Sekunden je Menuefall. Diese Unit-Tests gelten nicht als Nachweis der
Radix-Portal-/Fokus-/Geometriebedienung.

Diesen Nachweis erbringt die neue echte lokale Probe mit
`--calculation --browser --quote-overview-ui`: reale Authentifizierung,
produktive Router und frische migrierte Wegwerfdatenbank, keine Antwort- oder
UI-Mocks. Vier eigene Angebote sichtbar, fremder Mandant nicht; Suche,
Nulltrefferhinweis und Auswahl geprueft. Bei 1440/900/540/390/320 px sind
Karte, Kontakt-Details und echtes Menue lesbar und innerhalb der Grenzen.
Enter/Leertaste bedienen die Details; Enter oeffnet das Menue, Escape aus
dem fokussierten Menue schliesst es und gibt den Fokus zurueck. Der erste
Test fokussierte vor Escape faelschlich den verdeckten Trigger; Testablauf
korrigiert, keine Abschaltung der modalen Fokusfuehrung.

Bearbeiten oeffnet den tatsaechlichen zentralen Entwurf; Versand oeffnet nur
die bestehende verbindliche Vorbereitung und wird abgebrochen. Keine
schreibende Angebotsanfrage in dieser Lese-/Vorbereitungsphase; kompletter
Angebots-/Positionsbestand, Versandzahl und Projektzahl unveraendert.
Die anschliessende bestehende Kalkulations-/Wiederherstellungsprobe erstellt
bewusst ihren separaten unversandten Testentwurf ueber 336,34 EUR.
Screenshots unter `tmp/quote-overview-ui/browser/` gross/schmal sowie Menues
visuell geprueft. Keine neue allgemeine PDF-, Mail-, AB- oder Projektabnahme.

Inventar bewusst um genau eine Produktquelle und eine direkte Suite
erweitert: 132 Produktquellen / 88 unterschiedliche Evidenz-Suiten,
171 deklarierte Beta-Suiten / 1.834 Tests bestanden; 80 Legacy-Suiten bleiben
separat. Importclosure 396. Der erste reine Typimport aus dem isolierten
Seiten-Hook wurde vom Scope-Gate abgelehnt und durch einen neutralen
Darstellungsvertrag ersetzt; keine zusaetzliche Kompatibilitaetsfreigabe.
Naechste Oberflaechenarbeit bleibt die getrennte Dokument-/Projektlistenpruefung.

Abschliessend besteht auch das frisch gebaute separate Windows-Paket die
neue Probe bei allen fuenf Breiten: Kontaktdetails, Menue/Fokus/Escape,
kompakte Auswahl mit grosser Klickflaeche, Suche/Nulltreffer/Auswahl sowie
reale Bearbeitungs-/Versandvorbereitung ohne Schreibanfrage. Bestehende
Kalkulations-/Restore-/Entwurfsprobe und echter Neustart mit erhaltener
zentraler Sitzung weiterhin gruen. Screenshots unter
`tmp/quote-overview-ui/desktop/` visuell geprueft. Native Beendenabfragen bei
ungespeicherten Eingaben bleiben wie zuvor manuell abzunehmen.

Reproduktion nach lokalem Laborstart im backend: `pnpm exec tsx
scripts/test-local-auth-gateway.ts --calculation --browser --quote-overview-ui`;
Windows nach `pnpm run build:local-beta-desktop` statt `--browser` die Flags
`--desktop --isolated-desktop`. Keine normalen Installer gebaut oder
veroeffentlicht. Bekannte Build-/Proxyhinweise sind keine Aussage eines
warnungsfreien Gesamtprodukts.

Finaler Nachlauf fuer die Angebotsuebersicht: auch mit frischem Jest-Cache
alle 171 Suiten / 1.834 Tests ohne Auslassung bestanden. Typecheck, gezielter
und regulaerer Lint, Scope-/Import-/Testinventar, Frontend-/Backend-Diff,
Artefakthygiene und lesender Release-Dokumentcheck gruen. Eigene synthetische
Konten, frische Datenbanken und neue Laufprofile bereinigt; geschuetzte
Altprofile nicht angefasst. Supabase mit Backup-Volumes wieder gestoppt,
andere Container unberuehrt. Die vier normalen Releaseartefakte bleiben
SHA256-identisch; nur separates ignoriertes Windows-Testpaket erneuert.

## Projektuebersicht und klare Aktionen: Nachlauf vom 17.10.2026

Naechster abgegrenzter UI-Schritt nach den Angeboten: Projektliste statt
einer weiteren vollstaendigen Fachmodul-Aenderung. Der Dokumenteneingang
hat bereits Suche/Filter, Belegaktionen und lesenden Projektbezug; diese
Funktionen wurden nicht nochmals parallel aufgebaut.

- Projektkarte mit Name/Kunde/Status, Standort und getrennten Planterminen.
  Projektbudget nur einmal in der Karte und weiterhin nur fuer berechtigte
  Profile. Nicht erfasster Fortschritt bleibt ausdruecklich unbekannt.
- Drei direkte Aktionen: Details & Dokumente, Termin planen, Mehr. Finanzen,
  Chat und Projektverwaltung im nativen bestehenden Radix-Menue, ohne neue
  Bibliothek. Favorit separat mit 44-px-Klickflaeche und gedruecktem Zustand.
- Vollstaendige Beschreibung und Zusatzhinweise aufklappbar, lange Namen
  und Texte umbrechend. Zentrale Team-/Termin-/Dokumentenzahlen werden
  nicht aus leeren lokalen Arrays abgeleitet; Verweis auf den echten Bereich.
- Sichtbar beschriftete, umbrechende Suche und Statusauswahl; Trefferstand
  bezieht sich ausdruecklich auf geladene Projekte. Archiv standardmaessig
  ausgeblendet; Nulltreffer und tatsaechlich leerer Bestand unterschieden.
  Zuruecksetzen setzt Suche und Status gemeinsam zurueck.
- Projektseite behaelt Navigation, Finanzberechtigungen, Archivbestaetigung,
  laufenden Schreibschutz und API-Handler. Keine Preis-/Kostenregel, keine
  Migration und keine neue Rollenfreigabe. Statusdarstellung auch in
  Favoriten und Detailansicht vereinheitlicht.
- Bisherigen automatischen Hinweis einer abgelaufenen Aufbewahrungsfrist
  entfernt: ein alter Projektbeginn ist kein Nachweis einer solchen Frist.
  Keine Loeschung oder rechtliche Aufbewahrungsautomatik implementiert.

Der erste Scope-Lauf erkannte den Typimport aus `projectOverview.ts` als
neue Quarantaene-Kante. Abhaengigkeit entfernt, nicht freigeschaltet; auch
die direkte Kartensuite nutzt einen neutralen Vertrag. Genau ein neues
Quell-/Testpaar explizit inventarisiert: 133 Produktquellen, 89 Evidenz-Suiten,
397 erreichbare Quellen und weiterhin genau zwei Kompatibilitaetsseiten.

Direkte Karten- und Seitenpruefung: 58 Tests bestanden, einschliesslich
Status, Callback-Zuordnung, Finanz-/Archivgrenzen, laufender Archivierung,
Wiederherstellungseintrag, Favorit, Suchfelder, Nulltreffer/Reset und
fehlender Datumswerte. Das vereinfachte Unit-Menue prueft Bedingungen und
Callbacks, nicht echte Fokus-/Portal-/Bildschirmgeometrie. Zusaetzliche
reale Browser-/Windows-Nachweise werden separat festgehalten.

Vollstaendiges verbindliches Beta-Gate: 172 Suiten / 1.866 Tests bestanden,
keine ausgelassen. Typecheck, gezielter Lint, regulaerer Lint, Scope und
explizites Testinventar gruen. Keine Wildcards oder zusaetzlichen
Kompatibilitaetsfreigaben zur Aufnahme der neuen Komponente.

Echte Browserprobe gruen, ohne UI-/HTTP-Mocks: eigenes Projekt mit langem
Namen und mehrzeiliger Beschreibung, Suche nach Name/Standort/echter ID,
Nulltreffer/Reset, Favorit, Archivfilter, passender Restore-Menueeintrag und
Oeffnen des tatsaechlichen Projektdetails. Bei 1440/900/540/390/320 px keine
Seiten-/Kartenueberlaeufe oder abgeschnittenen Kartenaktionen, mindestens
44-px-Hitflaechen. Native Details mit Enter/Leertaste und echtes Menue mit
Enter/Escape/Fokusrueckkehr geprueft. Alle Projektfelder einschliesslich
Archiv-/Aenderungszeitstempel vor/nach dieser Pruefung identisch.

Anschliessende bestehende Tour durch elf Arbeitsbereichsrouten, zentrale
Kunden und Dokumenteneingang sowie Formularderhalt/Lieferscheinauswahl gruen.
Die vorgelagerte Kalkulations-/Mitarbeiterprobe erstellt ausschliesslich
synthetische Entwuerfe/Zeiten im eigenen frischen Labor; die nachfolgende
UI-Inspektion erzeugt keine Fachschreibanfragen. Erster Labordurchlauf hatte
einen falsch geschriebenen Prisma-Fixturestatus, zweiter einen zu knapp
erwarteten Fenstertitel; beides im Test korrigiert und vollstaendig erneut
gruen durchlaufen, keine Produktfreigabe aus Teilresultaten.
Screenshots `tmp/workspace-ui/browser/project-card-*.png` und
`project-menu-*.png`, grosse/kleine Karte visuell geprueft.

Reproduktion im backend nach Start des getrennten lokalen Auth-Labors:
`pnpm run test:workspace-ui-browser`; fuer das isolierte Windows-Testpaket
nach `pnpm run build:local-beta-desktop` dann
`pnpm run test:workspace-ui-desktop`. Kein normaler Installer und kein
oeffentliches Deployment. Physisches Handy/Touch, echte Firmenbelege,
Rechts-/Buchhaltungsfreigabe sowie alle Menue-Zielworkflows bleiben eigene
Abnahmen; das Vorhandensein eines Menueeintrags belegt keine Rechnung,
Chatnachricht oder erfolgreiche Archivbuchung.

Das frisch gebaute separate Windows-Paket besteht dieselbe echte
Projekt-/Elf-Routen-Pruefung sowie Kalkulations-/Mitarbeiterprobe und
Neustart mit erhaltener zentraler Sitzung. Normale Installer-, Metadaten-,
Renderer- und ASAR-Artefakte bleiben SHA256-identisch. Build-/Proxyhinweise
(bestehende Mixed-Imports/Abhaengigkeitsdiagnostik, DEP0060 und ECONNRESET
beim Test-Shutdown) sind kein Nachweis eines warnungsfreien Gesamtprodukts.

Visueller Nachlauf: erste Menuebilder zeigten einen Zwischenstand der
150-ms-Einblendung. Die reale Probe wartet jetzt messbar auf Deckkraft 1,
prueft den deckenden hellen Hintergrund und unterschiedliche Textfarbe und
nimmt Bilder ohne laufende Animation auf. Browser damit erneut vollstaendig
gruen; keine Produktionsanimation oder Benutzer-Einstellung veraendert.
Das ist keine vollstaendige Kontrast-/WCAG-Zertifizierung.

Auch Windows besteht den verschaerften Menue-Endzustand und danach die
vollstaendige Tour erneut. Finale Karten-/Menuebilder visuell geprueft.
Eigene synthetische Konten, frische Datenbanken und neue Laufprofile
bereinigt; geschuetzte Altprofile nicht angefasst. Eigenes Supabase-Labor
mit Backup-Volumes wieder gestoppt, andere Docker-Dienste unberuehrt.
Import-/Gruppen-/Testinventar, beide Diff-Gates, Artefakthygiene und
lesender Release-Dokumentcheck gruen; keine Veroeffentlichung oder
pauschale Freigabe der gesamten App. Naechster separat zu pruefender
UI-Bereich: Projekt-Detailfenster und Finanzlisten.

## Projekt-Detailfenster und Kostenansicht: Nachlauf vom 17.10.2026

Der Projektueberblick nutzt denselben neutralen Anzeigevertrag wie die
Projektkarte, ohne weitere Datei, Quarantaene-Kante oder Fach-API. Kleine
Ueberschriften, getrennte geplante Termine, mehrzeilige Adresse, explizit
unbekannter Baufortschritt und aufklappbare Beschreibung/Referenzen.
Budget bleibt ein berechtigter Planwert, kein Ersatz fuer Istkosten oder
Gewinn. Nachweise und Nachkalkulation haben eindeutige eigene Einstiege.

- Projektfenster oeffnet mit begrenzter Standardbreite statt nahezu
  bildschirmfuellend. Rechte Fenstersteuerung bleibt erhalten, Reiter sind
  beschriftet und umbrechend mit mindestens 44-px-Hitflaechen.
- Titel zeigt den Projektnamen, interne ID steht bei den Referenzen.
  Layoutschluessel ist firmen-/nutzergebunden und an die Projekt-ID statt
  an den aenderbaren Titel gebunden. Keine Uebernahme alter ungebundener Daten.
- Nach dem Schliessen startet regulaeres Oeffnen wieder im Ueberblick;
  ausdrueckliche Aufgaben-/Gantt-Einstiege oeffnen weiter den Aufgabenreiter.
  Es gibt weiterhin ein aktives Projektfenster: Hintergrundklicks ersetzen
  keine bereits gemounteten Aufgaben-/Zeitformulare. Erst schliessen, dann
  anderes Projekt oeffnen; Hinweis statt stillem Zustandsverlust.
- Nachkalkulation nutzt den vorhandenen DocumentDialog/DialogFrame mit
  Ziehen, Groessenaenderung, Maximieren/Wiederherstellen und festem Fuss.
  Sie ist modal, ohne Minimieren, und kann ueber einem Projektfenster
  geschlossen werden, ohne dessen Kontext zu verlieren.
- Shared DialogFrame kennzeichnet tatsaechlich modale Fenster jetzt mit
  `aria-modal=true`; nichtmodale Fenster erhalten diese Kennzeichnung nicht.
  Das ist eine Semantikkorrektur, keine neue Berechtigung oder Modalitaet.
- Belegliste mit sichtbaren Such-/Statusbeschriftungen, Trefferstand fuer
  geladene Beleganteile der gewaehlten Waehrung und gemeinsamem Reset.
  Zahlen, Waehrungstrennung, Status-/Freigabeabgrenzung und Beleg-Drilldown
  bleiben unveraendert. Nur der beschriftete Tabellenbereich scrollt seitlich;
  normale Wortgrenzen bleiben in Tabellen erhalten.

Die reale Browserprobe deckte einen falschen Dirty-Zustand auf: asynchron
eingeblendete Such-/Statusfelder wurden als ungesicherte Fachformulare
erfasst. Nur die rein lesende Kostenkomponente ist nun mit dem vorhandenen
`data-autosave-ignore` aus dieser automatischen Feld-Erkennung ausgenommen.
Der Fensterschutz ist nicht abgeschaltet: echte Zeit-/Formulareingaben im
Arbeitszeitenreiter bleiben unabhaengig geschuetzt. Integrationstest mit
echtem DocumentDialog bestaetigt Schliessen nach Suche ohne falsche Nachfrage;
separate Seitenfaelle bestaetigen Ablehnen/Bestaetigen fuer echte Dirty-Daten
ueber Kopf- und Fussaktion. Kein Fachspeichern, keine Freigabe oder Zahlung.

162 direkte Karten-/Detail-/Seiten-/Kosten-/Zeit-/Aufgaben-/Fensterfaelle und vollstaendiges
Beta-Gate mit 172 Suiten / 1.887 Tests bestanden, nichts ausgelassen.
Keine neue Suite/pauschale Ausnahme: Inventar weiterhin 133 Produktquellen,
89 Evidenz-Suiten, 397 erreichbare Quellen, genau zwei Kompatibilitaetsseiten.
Typecheck, gezielter und regulaerer Lint sowie Scope-/Import-/Testinventar
gruen. Zwischenstaende 1.879/1.881/1.883 enthielten die schrittweise
ergaenzten Sicherheitsregressionen noch nicht vollstaendig; finale Zaehler
siehe oben. Keine Teilprobe wird als abschliessende Freigabe gewertet.

Reale Browserprobe mit lokalem JWT und frischer eigener Datenbank besteht
Projekt-/Kostenfenster, Formularderhalt und den bestehenden Elf-Routen-Test.
Projektfenster tatsaechlich bei festem 1440-px-Monitor auf 540/900 px gezogen:
Projektangaben wechseln zwischen einer/zwei Spalten. Zusaetzlich 390/320 px,
native Beschreibung per Enter/Leertaste, Tab-Tastatur und Rueckkehr in den
Ueberblick. Reales verknuepftes Projekt zeigt 220 EUR freigegebene Einkaufs-
anteile aus dem synthetischen Sammelbeleg, getrennt von seinem Budget.
Kostenfilter/Reset, Tabellen-Scrollbereich, Maximieren/Wiederherstellen und
Schliessen zurueck ins richtige Projekt geprueft; Projektfelder und die
bestehenden kaufmaennischen Snapshots der Inspektionsphase unveraendert.

Bildnachweise unter `tmp/workspace-ui/{browser,desktop}/`:
`project-detail-window-540.png`, `project-detail-window-900.png`,
`project-detail-phone-320.png` und `project-cost-window-*.png`.
Reproduktion unveraendert mit `pnpm run test:workspace-ui-browser` bzw.
nach isoliertem Paketbau `pnpm run test:workspace-ui-desktop` im backend.
Physisches Handy/Touch, native Beendenabfrage und echte Firmen-
Upgrade-/Buchhaltungsabnahmen bleiben offen; keine ganze-App-/WCAG-Freigabe.

Erweiterte Dirty-Abnahme: Auch der lesende Buchungsstatus im Arbeitszeiten-
reiter ist einzeln von der automatischen Feld-Erfassung ausgenommen.
Integration mit dem echten Arbeitszeitenformular bestaetigt weiterhin
Ablehnen/Bestaetigen beim Beenden einer veraenderten Erfassung ohne
Fachspeichern. Die reale Wiederaufrufprobe erkannte ausserdem die doppelte
Erfassung des Aufgabenbereichs: dieser besitzt bereits eigene validierte
Aufgaben-/Kalender-/Kapazitaets-/Eigenzeit-Entwuerfe und aggregiert deren
Dirty-Zustand ausdruecklich. Nur im Projektfenster ist sein Container deshalb
von der generischen Felderkennung ausgenommen. Eigene Guard-Meldungen
werden weiterhin ausgewertet; keine globale Abschaltung des Schliessschutzes.

Das Projektfenster sichert selbst keine generischen Formularfelder mehr;
sein expliziter Schluessel speichert nur Geometrie. Fachentwuerfe bleiben in
den vorhandenen kontrollierten, firmen-/nutzer-/projektgebundenen Editoren.
Zusaetzliche Tests belegen Lesen ohne Rueckfrage sowie Schutz bei echten
Aufgaben-, Kapazitaets- und Eigenzeit-Aenderungen. Der reale Browserlauf
schliesst den zuvor benutzten Aufgabenreiter und oeffnet wirklich neu im
Ueberblick; er wechselt im Kostenfenster zum Arbeitszeitenfilter und kehrt
ohne falsche Dirty-Meldung ins richtige Projekt zurueck. Danach komplette
Elf-Routen-/Formular-/Lieferscheinauswahlprobe erneut gruen. Ueberschriften
innerhalb des Projektfensters werden einheitlich kompakt dargestellt,
ohne globale Typografie oder andere Routen umzubauen.

Finale Abnahme dieses abgegrenzten Schritts: alle 172 Suiten / 1.887 Tests
ohne Auslassung bestanden, separat die sechs direkten Suiten / 162 Faelle
gruen. Frisch mit dem letzten Quellstand gebautes, isoliertes Windows-Paket
besteht dieselbe komplette reale Probe: feste Monitorbreite mit 540/900-px-
Projektfenstern, 390/320-px-Ansichten, Kostenfilter/Tabellenscrollen,
Arbeitszeitenfilter, Schliessen/Wiederoeffnen, Rueckkehr ins richtige Projekt
und die anschliessenden elf Routen. Vorhandene Kalkulations-/Eigenzeit-/
Kontowechsel-/Unsicherheitsprobe sowie echter Neustart mit erhaltener
zentraler Sitzung ebenfalls gruen. Finale Windows-Bilder visuell geprueft.

Typecheck, gezielter/regulaerer Lint, Scope-/Import-/Testinventar, beide
Diff-Gates, Artefakthygiene und lesender Release-Dokumentcheck erfolgreich.
Normale Installer-, Metadaten-, Renderer- und ASAR-Artefakte bleiben
SHA256-identisch; nur das ignorierte separate Testpaket wurde erneuert.
Synthetische Konten, frische Laufdatenbanken und neue Laufprofile bereinigt,
geschuetzte Altprofile nicht angefasst. Eigenes Supabase-Labor mit
Backup-Volumes wieder gestoppt, andere Docker-Dienste nicht veraendert.
Bekannte Build-/Mixed-Import-/DEP0060-Hinweise und Proxy-ECONNRESET beim
Test-Shutdown sind kein Nachweis eines warnungsfreien Gesamtprodukts.
Keine neue Rechenregel, Backend-Migration, normale Installerfreigabe,
Veroeffentlichung oder pauschale Marktreife. Naechster separat zu pruefender
UI-Bereich: zentrale Rechnungsliste und zugehoerige Belegaktionen.

## Rechnungsliste und gemeinsame Belegaktionen: Nachlauf vom 17.10.2026

Entscheidung nach dem shadcn/ui-Vergleich: vorhandene Radix-/Tailwind-/
shadcn-Grundlage vereinheitlichen, keine Neuimplementierung der Fachsoftware.
Keine CLI-Ueberschreibung der angepassten Komponenten, Abhaengigkeitsupdates
oder Migration zu einer anderen Primitive-Bibliothek. Fenstersteuerung,
Firmen-CI, Berechtigungen, gepruefte Fachdialoge und Entwuerfe bleiben erhalten.

Abgegrenzter erster Umsetzungsschritt in `CentralInvoices.tsx` und dem
bereits gemeinsam genutzten `InvoicePdfControls.tsx`:

- Kompaktere Rechnungskarten mit gleicher Hierarchie fuer Nummer, Kunde,
  gemeldeten Status, Projekt, Faelligkeit und Rechnungsbetrag. Nicht mit dem
  offenen Restbetrag verwechseln; diesen liefert weiter die Zahlungsansicht.
  Neutrale Statusabzeichen vermeiden die bei einer synthetischen Firmen-
  Sekundaerfarbe sichtbar gewordene schlecht lesbare Farbfuellung. Kein
  globaler Theme-Umbau oder behaupteter Kontrastnachweis aller Firmenfarben.
- Sichtbare Suche und Statusfilter, kombinierbar mit gemeinsamem Reset und
  Trefferstand fuer die geladenen Rechnungen. Suche ausschliesslich in
  vorhandenen Nummern, Kunden-/Projektangaben, IDs und Kundenreferenzen;
  keine behauptete serverseitige Volltextsuche oder neue Datenuebermittlung.
  Leerer Bestand und keine passenden Treffer sind unterschiedliche Zustaende.
- Genau zwei direkte Kartenbuttons: gespeichertes PDF laden und Mehr.
  Belegaktionen, Hoch-/Querformat und Blanko/eigenes Briefpapier stehen
  gruppiert im bestehenden Radix-Menue. Gewaehlte PDF-Einstellungen bleiben
  als Text sichtbar. Sie sind lokale Darstellungswerte, keine Aenderung des
  gespeicherten Belegs oder seiner E-Mail-Formateinstellungen.
- Zahlungen bleiben ADMIN/MANAGER vorbehalten; die Seite entfernt ein
  offenes Zahlungsfenster bei Rechteverlust weiterhin sofort. Stornierte
  Rechnungen behalten ihren PDF-Zugriff, aber keinen aktiven E-Mail-Einstieg.
  Vorbereitung oeffnet die vorhandenen Dialoge, versendet/bucht nicht direkt.
- Kundenreferenzen sind vollstaendig in einer nativen Aufklappsektion
  verfuegbar. Keine Kuerzung der gespeicherten Inhalte. Fehlende/ungueltige
  Faelligkeiten werden als nicht angegeben dargestellt, nicht als heutiges
  Datum oder technisch fehlerhafter Datumstext. Vergangenes Datum allein
  erfindet keinen anderen Buchhaltungsstatus.
- Einfuehrungstext bei den vorhandenen Ansichtseinstellungen, nicht mehr
  als dauerhaft grosser Block vor der Liste. Dichte, letzter Reiter und
  Hilfepraeferenz bleiben firmen-/nutzergebunden; Suche und Belegdaten werden
  nicht als persoenliche Einstellungen gespeichert.
- Fehlgeschlagenes Nachladen entfernt veraltete Rechnungskarten und sperrt
  einen neuen Rechnungseinstieg. Ein bereits offenes Rechnungsformular
  verliert dabei nicht seinen Projektkontext. Verspaetete Listenantworten
  koennen keine neueren oder anderen Kontostaende ersetzen.
- PDF-Bedienung ist an Firma, Nutzer, Rolle und Beleg gebunden: Wechsel
  verwirft lokale Einstellungen/Busy-Zustand und ignoriert spaete alte
  Antworten. Ein synchroner In-flight-Schutz verhindert Doppelaktivierung.
  Das behebt auch eine moegliche haengende Busy-Anzeige nach Rollenwechsel.
  Normales Schliessen, Fremdfirmenschutz und Serverautorisierung bleiben
  unabhaengig davon erhalten.

Pruefgrenzen: Seiten-/PDF-Tests verwenden einen vereinfachten Menue-Doppel
fuer Sichtbarkeit, Callback-/Rechtegrenzen und Auswahlparameter. Das ist
kein Portal-/Fokusnachweis. Das bestehende echte lokale UI-Labor prueft
deshalb zusaetzlich Radix-Menues und native Referenzsektionen mit Tastatur,
Fokusrueckgabe und Geometrie bei 1440/900/540/390/320 px. Vier ausdruecklich
synthetische Rechnungen entstehen nur nach Pruefung der zufaelligen eigenen
Wegwerf-Datenbank. Lesen, PDF-Download und Dialogvorbereitung duerfen weder
Rechnungen/Positionen noch Zahlungs-/Versandzaehler veraendern.

Weitere UI-Vereinheitlichung bleibt schrittweise: Arbeitszettel und
Auftragsbestaetigungen nach demselben Karten-/Aktionsmuster, danach
Firmenkatalog und weitere Listen. Eine globale Farb-/Kontrastabnahme aller
Firmen-CI-Kombinationen ist ein eigener Schritt. Keine neue Rechenregel,
Steuernorm, Backend-Migration, normale Installerfreigabe oder Veroeffentlichung.

Finales automatisches Gate: 172 Suiten / 1.908 Tests in 95,471 Sekunden,
nichts ausgelassen. Direkte Seiten-/PDF-Pruefung: zwei Suiten / 47 Faelle.
Fruehere Zwischenstaende 1.904/1.907 enthielten die spaeteren Antwort-/
Formularerhalt-Faelle noch nicht vollstaendig. Kein neues Inventar: 133
Produktquellen, 89 Evidenz-Suiten, Closure 397 und zwei Kompatibilitaetsseiten.
Typecheck, gezielter/regulaerer Lint, Scope-/Import-/Testinventar und Hygiene
gruen. Die vollstaendige reale Browserprobe auf dem finalen Quellstand ist
gruen, einschliesslich der bestehenden Kalkulations-/Eigenzeit-/Elf-Routen-
und Entwurfs-/zentralen Lieferscheinauswahlproben. Ein Zwischenlauf wurde
nach HMR-bedingt entferntem Menueelement nicht als Abnahme gewertet;
abschliessend wurde ohne weitere Quelldateiaenderungen komplett geprueft.

Bildnachweise: `tmp/workspace-ui/browser/invoice-card-*.png`,
`invoice-menu-*.png` sowie `invoices-desktop.png`/`invoices-phone.png`.
Reproduktion im backend weiterhin `pnpm run test:workspace-ui-browser`.
Auch die komplette finale Probe im frisch gebauten separaten Windows-Paket
ist gruen, einschliesslich Neustart/Sitzung. Electron liefert Downloads ueber
seine native Sitzung statt des Chromium-Page-Ereignisses: der vorhandene
Installed-Maintenance-Test dient als Muster fuer diese Messung. Nur der
synthetische PDF-Download wird in das ignorierte QA-Verzeichnis gelenkt;
Produktionscode und nativer Benutzerablauf sind dadurch nicht geaendert.
Dateiname, abgeschlossener Download und echte `%PDF-`-Bytes sind geprueft;
Rechnungs-/Positions-/Zahlungs-/Versandsnapshots bleiben unveraendert.
Native Bilder unter `tmp/workspace-ui/desktop/invoice-card-*.png` und
`invoice-menu-*.png`, PDF `RE-UI-UEBERSICHT-landscape-letterhead.pdf`.

Reproduktion: Browserlauf und Windowslauf im backend nacheinander ausfuehren,
nicht parallel mit deren Datenbank-Codegenerierung. Ein parallel versuchter
Build traf eine vom eigenen laufenden Test belegte Windows-DLL und wurde
nicht als Abnahme gewertet; regulaerer Build nach dessen Ende stellt die
generierten Dateien wieder her. Zwischenlaeufe mit falschem Download-
Ereigniskanal bzw. einer gleichnamigen lokalen Snapshot-Variablen waren
ebenfalls nicht gruen; die abgeschlossene Probe verwendet den nativen Kanal
und einen eindeutigen Snapshot-Namen. Keine Sicherheitsabfrage abgeschaltet.

Physisches Handy, native Beendenabfrage und gesamte Produkt-/Norm-/WCAG-
Freigabe sind damit nicht bestaetigt. Normale Releaseartefakte sind
SHA256-identisch; kein normaler Installer oder gespeicherter Firmenbestand
wurde ersetzt.

Abschluss: finales Windows-Labor und danach finales Browser-Labor mit dem
bereinigten Testadapter komplett gruen. Der regulaere Datenbankbuild ist
wieder vollstaendig hergestellt; eigene synthetische Konten, frische
Datenbanken und neue Laufprofile laut Harness entfernt. Die neuen
Screenshots/PDFs und das isolierte Testpaket bleiben bewusst als ignorierte
QA-Artefakte erhalten. Geschuetzte Altprofile unangetastet, vier normale
Releaseartefakte SHA256-identisch. Keine Produktquelle fuer den nativen
Download-Test angepasst. Bekannte Build-/Mixed-Import-/DEP0060-Hinweise und
Proxy-ECONNRESET beim Windows-Test-Shutdown bleiben als Diagnosehinweise
sichtbar, keine behauptete warnungsfreie oder gesamte Produktfreigabe.
Eigenes Supabase-Labor anschliessend mit Backup-Volumes gestoppt; die beiden
vorher laufenden anderen Docker-Dienste bleiben gesund und unveraendert.

## Arbeitszettel und Auftragsbestaetigungen: Nachlauf vom 18.10.2026

Fortsetzung der schrittweisen shadcn-/Radix-Vereinheitlichung, kein neuer
UI-Baukasten, keine Paketaktualisierung und kein Ersatz der Fachdialoge.
Beide vorhandenen Uebersichten verwenden kompakte Karten, neutrale
Statusabzeichen, klar beschriftete Such-/Statusfelder, Trefferstand und
gemeinsamen Reset. Lange Texte und Buttonbeschriftungen duerfen umbrechen;
betroffene Buttons wachsen statt bei fester Hoehe Text abzuschneiden.

Die Suche prueft nur geladene Beleg-/Einsatz-/Kundenreferenzen, keine
Positionstext-Volltextsuche und keine internen Notizen. Bei der AB bleiben
die 100 neuesten Serverbelege die ausdrueckliche Grenze. Leerer Bestand,
keine passenden Treffer und Ladefehler sind getrennte Zustaende. Unbekannte
oder ungueltige Daten erscheinen als nicht angegeben, nicht als heutiges
Datum. Gespeicherte Statuswerte und Summen werden nicht neu interpretiert.

Arbeitszettel zeigen je nach gespeichertem Stand und Serverkennzeichen:

| Stand | Direkter naechster Schritt | Weitere Aktion |
| --- | --- | --- |
| Entwurf | Bestaetigen | Preispruefung nur berechtigt unter Mehr |
| Bestaetigt, unbepreist, berechtigt | Preise pruefen | Kein doppelter Preispruefbutton |
| Bestaetigt, bepreist, berechtigt | Abrechnen | Preispruefung unter Mehr |
| Bestaetigt ohne Preisberechtigung, abgerechnet oder storniert | PDF ohne Preise | Kein Preis-/Abrechnungseinstieg |

PDF bleibt erreichbar; hoechstens drei direkte Kartenbuttons. Leistungen
und Mengen lassen sich vollstaendig und weiterhin ohne Preise aufklappen.
Die vorhandene Arbeits-/Reparaturstundenberechnung ist unveraendert.
Druckausrichtung, Firmenkopf/eigenes Briefpapier und Vorlagenanlage sind
in einer gemeinsamen nativen Sektion statt dauerhaft im Hauptaktionsband.
Serverseitige Preisberechtigung bleibt Voraussetzung; kein Client-Schalter
erteilt neue Rechte. Kein neuer Preis auf dem Kunden-Arbeitszettel.

Auftragsbestaetigungen haben genau einen direkten Einstieg zum vorhandenen
Pruefen/Weiterfuehren. Projekt, Belegdatum, Angebotsnummer und verknuepfte
Rechnung sind getrennt; Kundenreferenzen aufklappbar. Eine verknuepfte
Rechnung wird nicht pauschal als noch offener Entwurf bezeichnet. Hinweise
zu fehlenden Teil-/Abschlags- und AB-E-Mail-Ablaufen bleiben erreichbar.

Geoeffnete Arbeitszettel-Editoren werden nicht durch Hintergrundaktionen
auf anderen Karten ersetzt. Bei der AB sind weitere Kartenoeffnungen und
Listen-Refresh solange gesperrt. Bestehende Formularfelder, Unterschriften,
Preispruefung und Abrechnungshandler bleiben erhalten. AB-Schliessen im
Fuss nutzt jetzt denselben DialogCancelButton-Schutz wie X/Escape; Busy
sperrt auch den gemeinsamen Schliessweg. Nur reine PDF-Darstellungsoptionen
sind aus der Dirty-Erkennung ausgenommen, nicht Rechnungsdatum, Nachweise,
Belegtexte oder Freigaben. Ein Preis-/Versand-/Rechnungsauftrag entsteht
nicht allein beim Oeffnen oder Lesen.

Arbeitszettel-Ladefehler zeigt einen erneuten Ladeversuch statt falschem
Leerstand. Bereits offene Formularfelder bleiben gemountet. Veraltete
Listenantworten und PDF-Antworten nach Unmount werden verworfen; parallele
Arbeitszettel-PDF-Aktivierungen werden abgefangen. AB verwirft beim
Firmenwechsel auch Filter/alte Auswahl; ihr bestehendes Rollengate bleibt.

Bestehende zwei direkte Suiten erweitert: 59 Faelle gruen, davon 42 neu.
Vollstaendiges Beta-Gate: 172 Suiten / 1.950 Tests, keine Auslassung.
Keine neue Suite/Produktquelle: weiterhin 133 Produktquellen, 89 Evidenz-
Suiten, Closure 397 und genau zwei Kompatibilitaetsseiten. Typecheck,
gezielter/regulaerer Lint, Scope-/Import-/Testinventar und Hygiene gruen.
Der Unit-Menue-Doppel prueft Callbacks/Berechtigungen, keine Portalgeometrie.

Reales Browserlabor mit eigenem lokalem JWT und frischer Datenbank gruen:
1440/900/540/390/320 px, vollstaendige lange Texte/Referenzen, native
Enter/Leertaste, Radix-Mehr-Menue und Fokusrueckgabe, statusabhaengige
Aktionen, wirkliche PDF-Downloads mit Querformat/Briefpapier und abgelehnte/
angenommene JS-Schliessrueckfragen. Arbeitszettel-, Signatur-, Preis-, AB-
und Rechnungs-/Zahlungs-/Versandsnapshots der Inspektionsphase unveraendert.
USER-Endpunkt liefert keine Preis-/Steuer-/Nettowerte zum Arbeitszettel;
kaufmaennische AB-Liste liefert fuer USER weiterhin 403. Der bestehende
Elf-Routen-/Kalkulations-/Eigenzeit-/Entwurfs-/Lieferscheinauswahltest bleibt
gruen. Keine Antwort- oder UI-Mocks in dieser Oberflaechenprobe.

Layout-Fixtures sind ausdruecklich keine Fachfreigabe: alle DB-Zustands-
und Herkunftsbedingungen bleiben aktiv. Ein erster unvollstaendiger
synthetischer Abrechnungsstand wurde von der vorhandenen Check-Constraint
abgelehnt und nicht als Abnahme gezaehlt. Danach vollstaendige Pflichtfelder,
korrekte Snapshot-Hashes und nur eine synthetische kleine PNG-Layoutmarke
fuer bereits bestaetigte Laborstaende, keine echte Kundenunterschrift.
Modale Hintergruende bleiben aus dem Accessibility-Baum genommen; Tests
pruefen deaktivierte Hintergrundbuttons am vorhandenen DOM statt Modalitaet
abzuschalten. Keine produktive Regel oder Schutzschranke aufgeweicht.

Bildnachweise unter `tmp/workspace-ui/{browser,desktop}/`:
`worksheet-card-*.png`, `worksheet-menu-*.png`, `confirmation-card-*.png`.
Im backend `pnpm run test:workspace-ui-browser`, danach separat frisch
bauen und `pnpm run test:workspace-ui-desktop`. Nicht parallel mit der
Datenbank-Codegenerierung ausfuehren. Finale Windows-Probe im frisch
gebauten separaten Paket komplett gruen, einschliesslich nativer Downloads
mit echten PDF-Bytes, statusabhaengiger Aktionen, JS-Schliessrueckfragen,
aller elf Arbeitsbereiche sowie Neustart mit erhaltener zentraler Sitzung.
Sichtkontrolle der schmalen Browser-/Windows-Karten ergaenzt. Eigene
synthetische Konten, Datenbanken und neue Laufprofile bereinigt; geschuetzte
Altprofile bleiben unangetastet. Die vier normalen Releaseartefakte sind
SHA256-identisch. Bekannte Mixed-Import-/DEP0060-Hinweise und
Proxy-ECONNRESET beim Test-Shutdown sind keine warnungsfreie Freigabe.
Eigenes Supabase-Labor danach mit Backup-Volumes gestoppt; die beiden
zuvor laufenden fremden Docker-Dienste bleiben gesund. Beide Diff-Gates,
Artefakthygiene und lesender Release-Dokumentcheck abschliessend gruen.
Echte Handy-/Unterschrifts-/Druckerabnahme, native Beendenabfrage sowie
pauschale Produkt-/Norm-/WCAG-Freigabe bleiben gesondert. Keine neue
Rechenregel, Backend-Migration, normale Installerfreigabe oder Veroeffentlichung.
Naechste getrennte UI-Schritte: Firmenkatalog und die weitere Gliederung
der Beleg-Detailfenster.

## Firmenkatalog und Bearbeitungsfenster: Nachlauf vom 18.10.2026

Vorhandenen Material-/Leistungskatalog auf derselben lokalen shadcn-/Radix-
Grundlage vereinheitlicht, kein Paketwechsel oder neues Fachmodell. Statt
einer breiten Preistabelle: kompakte Karten mit Art/Einheit, Kategorie,
neutralem Aktivstatus, getrennten Selbstkosten/Verkaufspreisen und nativ
aufklappbarem vollstaendigem Belegtext. Je berechtigter Karte zwei direkte
Aktionen: Bearbeiten und Mehr; Aktivieren/Deaktivieren liegt im Mehr-Menue.
Keine Loeschfunktion und keine automatische Rueckwirkung auf alte Belege.

Beschriftete Such-/Artfilter, Inaktive-Anzeige, Trefferstand und gemeinsamer
Reset. Suche nur im geladenen Bestand nach Nummer, internem Namen, optionaler
Positionsueberschrift, Langtext und Kategorie; keine internen Kostennotizen.
Laden, Ladefehler, leerer Firmenbestand und keine Filtertreffer sind getrennt.
Nach Ladefehler werden alte Aktionskarten nicht weiter als aktueller Stand
gezeigt. Ein erneuter Ladeversuch bleibt erreichbar, keine Ersatzpreise.
Die vorhandene Vier-Nachkommastellen-Praezision bei internen Einheitenpreisen
bleibt erhalten; unbekannte Selbstkosten bleiben unbekannt, 0 bleibt 0.
Kein Eingriff in die Rundung von Kundenbelegen.

Vorhandene Formfelder in ein gemeinsames bewegliches DocumentDialog-Fenster
verschoben: interne Zuordnung, Kunden-Belegtexte, Einheit/Preise/Kostengrundlage.
Containerbreiten statt Monitorbreiten steuern die ein-/zweispaltigen Felder.
Gemeinsame rechte Fenstersteuerung, echter Rand-Resize, Maximieren und
Wiederherstellen. Hintergrundkarten, neue Anlage und Listen-Refresh ersetzen
keinen offenen Editor. Unveraendertes Formular schliesst ohne Rueckfrage;
veraenderte Werte nur nach bestaetigtem Schliessen. Laufende Speicherung
sperrt den Schliessweg. Kein neuer lokaler Speicher fuer interne Preise:
bestaetigtes Verwerfen entfernt diesen nicht gespeicherten Entwurf.

Versionskonflikt blockiert Wiederholung, bis bewusst neu geladen wird.
Neuere Versionen werden nicht still in einen alten Entwurf uebernommen;
der Entwurf bleibt sichtbar, muss nach geschuetztem Schliessen mit dem
aktuellen Stand erneut geprueft werden. Auch Hintergrund-Ladefehler laesst
Eingaben stehen, sperrt aber Speichern bis zum erfolgreichen Laden.
Firmen-/Konto-/Rollen-/Berechtigungswechsel entfernt Editor und Filter.
Spaete alte Listen-/Schreibantworten nach Wechsel oder Unmount erzeugen
keine fremde Anzeige oder onChanged-Rueckmeldung. Bestehende API-Payloads,
Validierung, expectedVersion und Serverrechte bleiben unveraendert.
Preisanzeige und Karten-Schreibeinstiege verlangen weiterhin die Rolle
und explizit canManagePricing; USER sieht nur Texte/Zuordnungsdaten.

Direktpruefung: drei bestehende Katalog-/Picker-/Form-Suiten, 45 Faelle gruen;
18 neue Faelle in der vorhandenen Panel-Suite. Keine neue Produktquelle,
Suite, Kompatibilitaetskante oder Backend-Migration. Weiterhin 133 Quellen /
89 Evidenz-Suiten, Closure 397, 172 verpflichtende Suiten und zwei
Kompatibilitaetsseiten. Typecheck, gezielter/regulaerer Lint, Scope-/Import-
und Testinventar gruen. Vollstaendiger sequenzieller Beta-Lauf:
172 Suiten / 1.968 Tests gruen in 160,518 s, keine Auslassung. Ein erster
paralleler Lauf waehrend des Paketbaus meldete zwei Arbeitszettel-Fehler;
deren direkte 30-Fall-Suite ist danach unveraendert gruen. Die genaue
Ursache ist damit nicht bewiesen. Kein Test ausgelassen, Timeout erhoeht
oder Produktschutz fuer diese Diagnose abgeschaltet. Abschliessender normaler
Gesamtlauf ohne gleichzeitigen Paketbau ebenfalls vollstaendig gruen:
172 Suiten / 1.968 Tests, 27,614 s, keine Auslassung.

Reales Browserlabor ohne UI-/Antwort-Mocks vollstaendig gruen: geladene
Suchfelder inklusive Langtext, kombinierter Art-/Inaktivfilter/Reset,
4.000-Zeichen-Belegtext, unbekannte Kosten und exakte Einheitspreise,
1440/900/540/390/320 px, native Enter/Leertaste, echtes Radix-Menue mit
Fokusrueckgabe. Editor bei festem 1440-px-Monitor auf 540/900 px gezogen:
eine/zwei Feldspalten, Maximieren/Wiederherstellen sowie 390/320-px-Ansicht
mit erhaltenen Eingaben. Unveraendertes Schliessen ohne Warnung und
abgelehnte/angenommene Dirty-Rueckfrage geprueft. Katalog-, Preis-, Status-,
Versions-, Arbeitszettel-, Angebots- und Rechnungssnapshots der Katalog-
Inspektionsphase unveraendert; keine Katalogmutation durch die UI-Probe.
Echter frischer USER-JWT-Aufruf liefert keine Preise/Kosten/Kostennotizen.
Vorhandene Elf-Routen-/PDF-/Entwurfs-/Kalkulations-/Eigenzeitprobe weiter gruen.
Auch die separate finale Windows-Probe im frisch gebauten isolierten
Paket vollstaendig gruen, inklusive Katalog-/Fenster-/Schliessprobe,
nativer Beleg-PDF-Downloads und Neustart mit erhaltener zentraler Sitzung.
Sichtkontrolle der Browser-/Windows-Karten und des schmalen Editors ergaenzt.
Screenshots:
`tmp/workspace-ui/{browser,desktop}/catalog-{card,menu,window}-*.png`.
Reproduktion im backend: zuerst `pnpm run test:workspace-ui-browser`,
danach mit frisch gebautem isoliertem Paket `pnpm run test:workspace-ui-desktop`.
Backend-Codegenerierungen nicht parallel ausfuehren.

Eigene synthetische Konten, neue Datenbanken und Laufprofile bereinigt;
geschuetzte Altprofile unangetastet. Eigenes Supabase-Labor danach mit
Backup-Volumes gestoppt, die beiden fremden Docker-Dienste weiter gesund.
Vier normale Releaseartefakte SHA256-identisch. Beide Diff-Gates, Hygiene
und lesender Release-Dokumentcheck gruen. Bekannte Mixed-Import-/DEP0060-
Hinweise und Proxy-ECONNRESET beim Windows-Test-Shutdown bleiben sichtbar;
keine warnungsfreie Freigabe behauptet.

Keine neue Fachrechnung, echte Kundenfreigabe, pauschale Produkt-/WCAG-
Abnahme oder Veroeffentlichung. Naechster UI-Schritt: Beleg-Detailfenster
weiter gliedern, beginnend mit der Kunden-Auftragsbestaetigung.

## Auftragsbestaetigungs-Detailfenster: Nachlauf vom 18.10.2026

Bestehende AB-Detailansicht auf das gemeinsame bewegliche DocumentDialog-
Fenster umgestellt. Vier klar beschriftete Bereiche: gespeicherter Beleg/
Kunde, Positionen/Betraege, PDF/Druck sowie statusgerechte Freigabe oder
Rechnungsuebernahme. Kopf-/Fussbereich bleiben ausserhalb des scrollenden
Beleginhalts. Genau eine kaufmaennische Hauptaktion je geeignetem Stand;
PDF und geschuetztes Schliessen bleiben unten erreichbar. Bereits
uebernommene AB bietet keine zweite Rechnungsanlage. Verknuepfte Rechnung
wird nicht pauschal als noch offener Entwurf bezeichnet.

Anschriften, gespeicherte Konditionen/Belegtexte und Druckoptionen sind
nativ aufklappbar. Firmen-, Rechnungs- und abweichende Lieferadresse bleiben
getrennt und zeilenweise. Die optionalen gespeicherten Texte vor/nach den
Positionen sind lesbar, nicht nachtraeglich als AB-Text editierbar. Datum
und Liefertermin verwenden nur gespeicherte gueltige Angaben.

Breite Positionstabelle durch ein einziges flexibles Positionslayout
ersetzt: vollstaendige fette Ueberschrift, Langtext, beschriftete Mengen/
Einheiten/Einzelpreise/Positionsnetto. Containerbreite steuert die Spalten,
keine doppelt gerenderten Mobil-/Desktopdaten. Dezimalstrings werden weiter
mit documentAmount angezeigt: achtstellige Mengen und vierstellige
Einheitenpreise nicht durch Number gerundet. Summen und einmalige
Belegkondition bleiben gespeicherte Werte, keine neue Kalkulation.

Expliziter Dirty-Zustand trennt Lesen, Auf-/Zuklappen, Fenstergroesse und
Druckwahl von nicht gespeicherter Freigabe-/Rechnungsvorbereitung.
Rechnungsdatum, Faelligkeit, Projekt, Nachweis, beide Pruefhaekchen und
bewusste Rechnungsvorlage bleiben geschuetzt. Nach einer bestaetigten
Server-Freigabe/Invoice-Antwort keine falsche Dirty-Warnung fuer bereits
verbrauchte Vorbereitung. Busy sperrt Kopf, Fuss, PDF und Fachaktionen.
Bestehende Versions-, Projekt-, Rollen- und §-13b-Pruefungen bleiben erhalten;
Schreibhandler prueft dieselben Voraussetzungen wie die Hauptaktion.

Vorlagenanpassung betrifft nur den zukuenftigen Rechnungsentwurf, niemals
die eingefrorene AB. Ungueltige Text-/Millimeterwerte blockieren jetzt auch
den Rechnungsbutton ueber den vorhandenen parseDocumentTemplate-Parser;
Servervalidierung unveraendert. Neue Werte erfordern erneute Pruefung.
Gemeinsame DocumentTemplateFields/OverrideEditor rein fuer Layout angepasst:
eigener benannter Container, ein/zwei/drei Spalten je verfuegbarem Platz,
umbrechende Beschriftungen/Buttons und 44-px-Details-Einstieg. Damit gilt
das auch in anderen vorhandenen Vorlagenoberflaechen, ohne Payloadaenderung.

Zwei vorhandene direkte Suiten mit 50 Faellen gruen, 17 neue Faelle in der
AB-Suite. Bisheriger Dialog-Doppel entfernt: diese Suite benutzt jetzt
echte Dialog-/Safety-Komponenten und denselben Provider wie die App.
API/Auth-Eingaben bleiben Unit-Doppel; Geometrie wird dort nicht behauptet.
Originale Freigabe-/Invoice-/§-13b-/Mandanten-/Antwortpruefungen weiter gruen.
Vollstaendiger normaler Beta-Lauf: 172 Suiten / 1.985 Tests, 29,417 s,
keine Auslassung. Nach Korrektur des Kindbezeichners in einem Test nochmals
alle 172 Suiten / 1.985 Tests gruen, 23,009 s. Typecheck, gezielter/regulaerer Lint, Scope-/Import-/
Testinventare gruen; 133 Quellen / 89 Evidenz-Suiten, Closure 397 und
zwei Kompatibilitaetsseiten unveraendert. Keine neue Suite/Quelle/Ausnahme.

Reales Browserlabor vollstaendig gruen. Der erweiterte lokale
Pruefablauf prueft lange eingefrorene AB-Positionen, echte Dialogbewegung,
540/900-px-Resize bei festem Monitor, Maximieren/Wiederherstellen,
1440/900/540/390/320-px-Ansichten mit erreichbarem Fuss, wirklichen
Vorlagenabruf, ungueltige Abstaende und Schliessrueckfragen. Keine
Freigabe/Rechnungsanlage durch diese Inspektion; unveraenderte DB-Snapshots
und bestehende Schutzschranken unveraendert. Die vorhandene Elf-Routen-/
Katalog-/Arbeitszettel-/Kalkulations-/Eigenzeit-/Entwurfsprobe ebenfalls gruen.
Erster Teilversuch nicht als Abnahme gezaehlt: Nach erfolgreichem Vorlagen-
GET fand der Test die implizit beschriftete gefuellte Textarea nicht exakt.
Fehlerbild zeigte sie sichtbar; Auswahl auf den eindeutigen Textbox-Namen
korrigiert und den ganzen Browserlauf wiederholt. Keine Produktquelle fuer
diese Testauswahl geaendert. Auch die separate finale Windows-Probe im
frisch gebauten isolierten Paket ist vollstaendig gruen, einschliesslich
aller neuen AB-/Vorlagen-/Schliesspruefungen, nativer PDF-Downloads,
aller elf Arbeitsbereiche und Neustart mit erhaltener zentraler Sitzung.
Sichtkontrolle der schmalen Browser-/Windows-Ansichten ergaenzt.
Bildpfade:
`tmp/workspace-ui/{browser,desktop}/confirmation-detail-*.png` und
`confirmation-invoice-template-*.png`. Backend-Prueflaeufe nacheinander,
keine parallele Datenbank-Codegenerierung.

Eigene synthetische Konten, neue Testdatenbanken und Laufprofile bereinigt;
geschuetzte Altprofile unveraendert. Eigenes Supabase anschliessend mit
Backup-Volumes gestoppt; fremde Postgres-/RabbitMQ-Dienste bleiben gesund.
Vier normale Releaseartefakte SHA256-identisch, keine normalen Installer
ersetzt. Beide Diff-Gates, Hygiene und lesender Release-Dokumentcheck gruen.
Bekannte Build-/Mixed-Import-/DEP0060-Hinweise und Proxy-ECONNRESET beim
Test-Shutdown bleiben sichtbar; keine warnungsfreie Freigabe behauptet.

Keine Backend-Migration, neue Steuerregel, normale Installerfreigabe oder
Veroeffentlichung. Reale Handy-/Unterschrifts-/Druckerabnahme und native
Beendenentscheidung bleiben getrennt, keine pauschale Produkt-/WCAG-Freigabe.
Naechster UI-Schritt: Angebots- und Rechnungsbearbeitung weiter vereinheitlichen.

## Angebotsentwurf bearbeiten: Nachlauf vom 18.10.2026

Bestehenden QuoteDraftEditDialog gezielt gegliedert: Auftrag/Kunde,
Positionen/Einzelpreise, Gesamtbeleg-Konditionen und Pruefen/Speichern.
Kunde und Angebotsnummer bleiben lesend, Bauvorhaben und Gueltigkeit
bearbeitbar. Eine einzige Nettosummen-Ausgabe im festen Fuss, klar als
Vorschau bezeichnet; Speichern und Abbrechen bleiben erreichbar.
Kein zweiter Speicherbutton und keine automatische Freigabe/Versendung.

Je Position nur ein Mehr-Menue statt dauerhaft drei kleiner Zeilenbuttons.
Verschieben/Entfernen bleiben explizit; erste/letzte/einzige Position
behaelt ihre bisherigen Aktionsgrenzen. Hinzufuegen steht beim Bereichstitel,
maximal 500 Positionen wie bisher. Kleine explizite Positionsueberschrift,
volle 150-/4.000-Zeichen-Felder, Menge/Einheit/Basispreis und getrennte
berechnete EP-/Positionswerte. Benannte Container bestimmen eine/drei
Eingabespalten unabhaengig von der Monitorbreite.

Optionale Positions- und Gesamtbeleg-Anpassungen nativ aufklappbar; gespeicherte
aktive Anpassungen sichtbar. Lesen/Auf-/Zuklappen ist kein geaenderter Entwurf.
Rundungserlaeuterung aufklappbar. Bestehende quoteDraftCommercialTotals/
quoteDraftRowAmounts, Dezimal-/Prozentgrenzen, Basiseinzelpreis und einmalige
Gesamtbeleg-Kondition unveraendert. Kein neues Kalkulationsmodell.

Pruefung des Zentralstands teilt jetzt die Busy-Sperre mit Speichern;
keine parallele Wiederholungspruefung oder Speicherausloesung. Initialer und
spaeter gepruefter Beleg benoetigen passende ID/gueltigen Revisionszeitpunkt.
Ein bekannter anderer oder inzwischen gebundener Stand sperrt weiteres
Speichern, ersetzt aber keine Formulareingabe. Geschuetztes Schliessen und
bewusstes Neuoeffnen bleiben erforderlich; kein stilles Rebase. Serverrechte,
expectedUpdatedAt, Antwortbestaetigung, Positions-IDs, Metadaten-/Kundenschutz
und strukturierte konto-/beleg-/versionsgebundene Entwurfswiederherstellung
bleiben erhalten. Spaete Antworten nach Unmount/Rechteverlust ohne Callback.

Die reale Probe deckte einen gemeinsamen Ebenenfehler auf: Das in ein Portal
gerenderte Radix-Menue hatte z-50 und lag hinter dem vom Fenstermanager angehobenen
Dialog. ARIA-Sichtbarkeit und passende Bounds allein erkennen das nicht.
DialogContent gibt nun seine eigene Ebene per React-Kontext an seine
Menue-Portale weiter; Haupt-/Untermenue verwenden die Besitzerebene plus
eins statt eines beliebig hohen globalen Wertes. Normale Menues ohne Dialog
und explizite Stilvorgaben bleiben erhalten. Die beiden bereits erreichbaren
Bestandsdateien dropdown-menu.tsx und DialogManagerContext.tsx sind dazu
einzeln im Basis-Changeset und Commit-Plan dokumentiert, keine breite Ausnahme.
Keine neue Produktquelle oder Importkante ausserhalb der bestehenden Closure.
Reale Probe prueft jetzt auch elementFromPoint auf dem aktiven Menueeintrag:
Der Eintrag muss tatsaechlich vor dem Fenster anklickbar sein.

Ein weiterer realer Durchlauf fand eine falsche Schliesswarnung bei erst
nachgeladenen Zahlungsfeldern. InvoicePaymentsDialog unterscheidet nun alle
eigenen Eingaben und unbestaetigte Vorgaenge explizit von zentral geladenen
Daten. Lesen/Neuladen ohne Eingabe laesst sich schliessen; Betrag, Datum,
Zahlungsart, Referenz, Notiz, Bestaetigung und Korrektur bleiben geschuetzt.
Ungewisser Schreibstand bleibt gesperrt/wiederholbar; Schliessen bucht oder
wiederholt nichts. Keine Aenderung an Zahlungs-API, Schluesseln oder Belegen.

Vier bestehende UI-/Rechensuiten: 79 direkte Faelle gruen, 24 neue Faelle
(18 Editor, drei native Portal-/Besitzerkontext-Tests, drei Zahlungs-
Schliessschutz-Tests). Das Editor-Menue-Doppel prueft nur Aktionen/Grenzen;
die separate native Radix-Evidenz prueft Portal-/Kontextstil, keine Pixel-
oder Untermenue-Fokusabnahme. jsdom benoetigt einen eigenen eindeutigen
UUID-Testgeber, kein Produktions-Polyfill. Zwischenlauf vor den letzten
Ebenen-/Zahlungskorrekturen: 172 Suiten / 2.003 Tests, 23,936 s. Finaler
normaler Gesamtlauf nach den Korrekturen vollstaendig gruen: alle 172 Suiten /
2.009 Tests ausgefuehrt, keine Auslassung, 179,933 s. Typecheck, gezielter
Lint, Scope-/Import-/Testinventar gruen; 133 Quellen / 89 Evidenz-Suiten,
Closure 397 und zwei Kompatibilitaetsseiten unveraendert. Keine neue Suite.
Bekannte Hook-Warnung im vorhandenen Dialog-Viewport-Effekt bleibt sichtbar.

Reale komplette Browserprobe und finale separate Windows-Probe gruen.
Synthetische Layout-Fixture nur
in der abgesicherten Wegwerf-Datenbank; keine echte Kundenkalkulation.
Pruefung umfasst 4.000-Zeichen-Text, native Menues/Details/Tastatur/Fokus,
1440/900/540/390/320 px mit sichtbarem Fuss, 540/900-px-Fensterziehen,
Maximieren/Wiederherstellen, 220/190-EUR-Vorschau, Verschieben/Hinzufuegen/
Entfernen, Schliessrueckfragen und explizite Sitzungserholung ohne Speichern.
Erster Browser-Teilversuch scheiterte an einer Messung direkt nach dem
Viewport-Rueckwechsel; Fenster/Container hatten sich zwischen Randmessungen
noch angepasst. Vor dem Ziehen jetzt auf die tatsaechliche 1024-px-
Wiederherstellung warten, unveraenderte Zielbreiten/Spaltenpruefung.
Dieser Teilversuch ist keine komplette Abnahme. Der naechste Teilversuch
fand den echten verdeckten Menueeintrag; ein weiterer die falsche Zahlungs-
Schliesswarnung. Erst nach beiden Produktkorrekturen bestand die gesamte
Browserprobe, einschliesslich aller elf Bereiche, vorhandener Kalkulations-/
Eigenzeit-/Entwurfspruefungen und echter PDF-Downloads. Keine Fachmutation
durch die neue Angebotsinspektion (DB-Snapshot und Schreibbeobachtung).
Auch der danach neu gebaute isolierte Windows-Testbuild besteht denselben
vollstaendigen Ablauf inklusive Menue-Hitpruefung, Positionsaktionen,
Schliessschutz, Wiederherstellung und echter PDF-Downloads; Neustart mit
erhaltener zentraler Sitzung ebenfalls bestanden. Vorherige Pakete wurden
nicht als finale Abnahme gezaehlt. Sichtkontrolle der 320-px-Menue- und
900-px-Fensterbilder in Browser/Windows ergaenzt. Backend-Prueflaeufe
nacheinander, keine parallele Prisma-Codegenerierung.
Bildpfade: `tmp/workspace-ui/{browser,desktop}/quote-edit*.png`.

Eigene synthetische Konten, neue Lauf-Datenbanken und Laufprofile bereinigt;
geschuetzte Altprofile nicht angeruehrt. Eigenes Supabase mit Backup-Volumes
gestoppt, fremde Postgres-/RabbitMQ-Dienste weiter gesund. Vier normale
Releaseartefakte nach finalem Testpaket SHA256-identisch. Beide Diff-Gates,
Hygiene und lesender Release-Dokumentcheck gruen. Bekannte Build-/Mixed-
Import-/DEP0060-/CLI-Hinweise und Proxy-ECONNRESET beim Test-Shutdown bleiben
sichtbar; keine warnungsfreie Freigabe behauptet.

Keine API-Payloadaenderung, Backend-Migration, neue Rechen-/Steuerregel,
normale Installerfreigabe oder Veroeffentlichung. Physische Handy-/Drucker-
Abnahme und native Beendenentscheidung bleiben gesondert. Naechster
getrennter UI-Schritt: Rechnungsanlage und weitere Angebotsfenster.

## Rechnungsanlage: Nachlauf vom 18.10.2026

Vorhandenen InvoiceGenerationDialog weitergefuehrt, keine zweite Anlage-UI.
Drei Schritte Beleg/Kunde, Positionen und Pruefen/PDF. Gemeinsamer modaler,
beweglicher und skalierbarer Dialog mit eindeutigen Fensteraktionen und
festem Fuss: Abbrechen als Nebenaktion, eine Betragvorschau und genau eine
primaere Aktion. Nummer bei zentraler Anlage nicht lokal erfunden/bearbeitbar;
Server vergibt sie beim Speichern. Kunde/Adresse bleiben zentral gebunden.
Mengen-/Preisfelder verwenden die Fenster-Containerbreite, nicht nur die
Monitorbreite. Lange Positionstexte werden nicht still gekuerzt; der
bestehende zentrale 500-Zeichen-Vertrag wird im Editor offen benannt.

Zentraler Button heisst bewusst Entwurf speichern & PDF oeffnen, nicht mehr
irrefuehrend nur PDF erstellen. Eine gesonderte Pruefbestaetigung ist noetig
und wird bei geaenderten Eingaben verworfen. Begonnene unuebernommene
Position sperrt die Anlage, ebenso ungueltige Daten/Steuerangaben/Vorlagen.
Belegtexte/Abstaende ueber die tatsaechlich uebernommene Belegvorlage;
lokale Zahlungsbedingungen/Notizen werden im API-Modus nicht als angeblich
gespeicherte Freitextfelder angeboten. Abschnittsbildung ist als Eingabe-
gliederung kenntlich, keine Zusage ihrer Persistenz im bisherigen Endpunkt.
Zentrale E-Mail-Vorbereitung bleibt im bestehenden Uebersichtsablauf, kein
lokaler Scheinversand. USER bekommt weder Anlage-CTA noch direkten Editor;
die bestehenden ADMIN-/MANAGER-Serverrechte werden nicht erweitert.

Formular wird erst beim Oeffnen initialisiert und nicht durch neue Objekte
eines Hintergrund-Refreshs ersetzt. Eigener konto-/benutzer-/projekt-/quell-
gebundener strukturierter Sitzungsentwurf fuer uebernommene Positionen und
angefangene Eingaben. Wiederherstellung nur bewusst, ohne Kunden-/Projekt-
Autoritaet, Server-ID, Preis-Metadaten, PDF oder Pruefbestaetigung. Abbrechen,
X und Escape teilen Dirty-/Busy-Schutz. Keine Eingabeuebernahme aus spaeten
Antworten nach Unmount/Konto-/Rechteverlust; Blob-URLs werden freigegeben.

Synthetische echte Rechnungskette prueft eine bewusste zentrale DRAFT-Anlage,
keinen Versand. Doppelklickschutz ueber synchrone Busy-Ref; der API-Client
verwendet fuer diesen POST keine automatische Wiederholung. Vor dem Versuch
ein eigener Sitzungsmarker. Bei ungeklärter Antwort oder falscher ACK-
Identitaet keine Erfolgsanzeige/kein PDF und erneute Anlage in derselben
Sitzung gesperrt, auch nach Neuoeffnen. Eingaben koennen dann lesend zum
Abgleich wiederhergestellt werden. Eindeutige HTTP-Ablehnung bleibt
bearbeitbar. Fehlt die Sitzungssicherung, wird vor dem POST abgebrochen.
Bestaetigter Entwurf bleibt bei PDF-Fehler erhalten; nur PDF-GET wiederholen.
Gespeicherte Finanz-/Belegdaten im Editor gesperrt, Format und Papier weiter
waehlbar. Eigene Servernummer/-betraege werden auch beim Download verwendet.

Bei der realen Probe entdeckt: alte Vorschau rundete 2 x 185,5678 EUR zuerst
auf eine Positionssumme und zeigte 441,66 EUR brutto; der unveraenderte Server
rechnet mit 371,1356 netto und 70,515764 Steuer, insgesamt 441,651364.
Neue kleine dezimale Vorschau addiert Rohwerte und rundet erst die Anzeigen
(positiver HALF_UP), ignoriert gespeicherte Zeilen-total-Felder und verwendet
keine binären Zwischenprodukte. Vorschau und bestaetigter Bruttobetrag jetzt
441,65 EUR. Keine neue Backend-Rundungs-/Steuerpolitik, kein geaendertes
Bestandsdokument und keine Ablösung des lokalen Legacy-Kalkulators.

Wichtige Grenze vor Marktfreigabe: unabhaengig gerundete Netto-/Steuer-/
Bruttoanzeigen bleiben bei diesem Raw-Serververfahren additiv nicht immer
centgleich (371,14 + 70,52 gegenueber 441,65). Gemeinsame kaufmaennische
Rundungspolitik fuer API/PDF/E-Rechnung muss gesondert entschieden und
serverseitig umgesetzt werden. Die Vorschau-Paritaet ist keine Norm-/BWA-
Zertifizierung. Der bestehende Number-basierte API-Vertrag und extreme
Werte sind damit ebenfalls nicht auf unbegrenzte Centpraezision angehoben.
Die Sitzungsmarker sind kein serverseitiger Idempotenzschluessel, keine
mehrgeraetefaehige Wiederaufnahme und kein dauerhaftes Backup. Ungeklaerte
Anlage bewusst konservativ gesperrt; kein geratenes Matching/Doppelpost.

82 direkte Faelle in vier Suiten gruen: 31 Editor, drei API-Vertrag,
22 Dezimalvorschau und 26 Uebersicht (ein neuer Rollenfall). Drei neue Suiten
und genau eine neue Produktquelle explizit aufgenommen: 175 Beta-Suiten,
80 Legacy-Suiten separat, 134 Produktquellen / 92 Evidenz-Suiten,
Importclosure 398 und zwei bestehende Kompatibilitaetsseiten. Typecheck,
gezielter Lint und Inventar-/Import-/Scope-Gates gruen. Neuer BigInt-Code
benoetigt keine Bibliothek; die Exponentiation wird nicht in inkompatibles
Math.pow heruntertransformiert. Gesamtlauf nach finalem Nebenaktionsstil:
alle 175 verpflichtenden Suiten / 2.066 Tests bestanden, 665,607 s.
Keine Auslassung oder Test-Zeitlimit-Erhoehung zur Freigabe. Der zuvor fuer
die letzte Nebenaktionskorrektur abgebrochene Lauf ist keine Abnahme.

Realer Browserteil einschliesslich absichtlich eines gespeicherten
synthetischen Rechnungsentwurfs bestanden; bisherige Elf-Routen-/Kalkulations-/
Eigenzeit-/Beleg-/PDF-Proben ebenfalls gruen. Nach finalem Aktionsstil und
ergaenzten 200 deterministischen Prisma-Decimal-Paritaetsfaellen auch der
ganze finale Browserlauf bestanden; ebenso die finale Probe im danach neu
gebauten isolierten Windows-Paket. Kein vorheriges Paket als finale Abnahme
verwendet. Auch Neustart mit erhaltener zentraler Sitzung und native PDF-
Dateiablage bestanden. Die gezielte Anlage
liegt vor den bisherigen Read-only-Snapshots/Schreibbeobachtern; ihr eigener
Beobachter erlaubt exakt einen POST /api/invoices und vergleicht alle zuvor
vorhandenen Rechnungen unveraendert, keine Dispatchanlage. Keine Abschwaechung
der bisherigen mutations-leer-Pruefung. Layout 1440/900/540/390/320 px,
echtes 540/900-px-Fensterziehen, Maximieren/Wiederherstellen, 500-Zeichen-
Text, Sitzungserholung, gesperrte gespeicherte Felder, zwei PDF-GETs mit
echtem Hoch-/Quer-/Briefpapierpfad und nativer Blob-Download werden geprueft.
Bildpfade: tmp/workspace-ui/{browser,desktop}/invoice-create-*.png.

Sichtkontrolle der 320-px-Pruef-/Aktionsansicht und 900-px-Positionsansicht
in Browser/Windows ergaenzt. Eigene synthetische Konten, frische Testdatenbanken
und Laufprofile bereinigt; geschuetzte Altprofile unveraendert. Vier normale
Releaseartefakte nach finalem Laborbuild SHA256-identisch. Bekannte Mixed-
Import-/npm-/DEP0060-Hinweise und Proxy-ECONNRESET beim Test-Shutdown bleiben
sichtbar; keine warnungsfreie Freigabe behauptet.

Eigene Auth-Laborservices mit Backup-Volumes gestoppt, fremde Postgres-/
RabbitMQ-Dienste weiter gesund. Beide Diff-Gates, Hygiene und lesender
Release-Dokumentcheck gruen.

Keine Backend-Migration, geaenderte Bestandsrechnung, neue Hostingkosten,
normale Installerfreigabe oder Veroeffentlichung. Naechster Pflichtschritt:
serverseitige Anlage-Idempotenz und abgestimmte kaufmaennische Rundung.

## Rechnungsanlage-Idempotenz: Nachlauf vom 18.10.2026

Dieser Schritt schliesst den serverseitigen Doppelanlage-Schutz des vorherigen
Nachlaufs, nicht die noch offene Rundungspolitik oder die ganze Marktreife.
Es wurde keine gespeicherte Rechnung neu berechnet und kein Dienst deployed.

### Verbindlicher Anlagevertrag

- POST /invoices verlangt eine idempotencyKey mit 8 bis 128 ASCII-Zeichen.
  Der Frontend-Aufrufer besitzt diese Kennung; der Transport erfindet bei
  Wiederholung keine neue. Das Rechnungsfenster sichert seine UUID vor dem
  ersten POST im bereits konto-/projektgebundenen Sitzungsspeicher.
- Erste Anlage: HTTP 201/replayed=false. Exakt gleicher Vorgang: HTTP
  200/replayed=true mit derselben ID/Nummer, ohne Anlage/Nummernverbrauch.
  Derselbe Mandant und dieselbe Kennung mit anderen Daten oder anderem
  handelnden Konto: HTTP 409/invoice_creation_idempotency_conflict.
- SHA-256 bindet Version 1, actorId und den gesamten eingereichten JSON-Body
  ohne idempotencyKey. Objekt-Schluesselreihenfolge ist egal, Positionsfolge
  bleibt relevant. Auch optionale, derzeit nicht gespeicherte Felder gehen
  ein; ein geaenderter Text oder Nachweis wird nicht allein wegen gleicher
  Centbetraege als Wiederholung behandelt. Weggelassene und explizit
  uebermittelte Defaultfelder sind unterschiedliche Anfragen.
- Vorab-Lesen und erneute Pruefung unter der bestehenden Nummern-
  Transaktionssperre verhindern Parallel-Dubletten. Ein tenantbezogener
  Unique-Index sichert dies zusaetzlich in PostgreSQL ab. Berechtigungen
  werden vor jeder Wiederholung geprueft; der Mandant stammt aus dem
  authentifizierten Kontext, nicht aus dem Body.
- Replay findet vor veraenderlichen Stammdatenpruefungen statt: Ein spaeter
  archivierter Kunde darf die Bestaetigung einer bereits committed Rechnung
  nicht verhindern. Zurueck kommt der aktuelle Beleg, keine neue Kopie.
- Kennung und Requesthash werden in keiner normalen Rechnungsantwort
  ausgegeben. DB-Regeln verhindern Umschreiben, Entfernen oder Umhaengen
  der Kennung sowie Loeschen eines damit angelegten Belegs, auch ueber
  Projekt-Cascade. Stornieren bleibt moeglich. Validierungsfehler ohne
  Commit verbrauchen keine Kennung.

### Migration und begrenzter UI-Umfang

20261018010000_invoice_creation_idempotency ist additiv: zwei nullable
Spalten, Paar-/Formatpruefung, Mandanten-Unique-Index und Schutztrigger.
Bestandsbelege behalten NULL; keine erfundene Zuordnung, Rueckrechnung oder
nachtraegliche Kennungsvergabe. Arbeitszettel-/AB-Konvertierungen haben
weiter ihre eigenen bestehenden Server-Vertraege und erhalten keine
erfundenen generischen Anlagekennungen.

Der API-Typ verlangt nun eine Aufruferkennung. Automatische POST-Retries
bleiben ausgeschaltet. Bei ungeklaerter Antwort oder Idempotenzkonflikt
sperrt das Fenster weiter konservativ. Ein komfortabler, expliziter
Wiederaufnahme-/Abgleichdialog ist damit noch nicht fertig: Insbesondere
ist ein 404/fehlender Eintrag waehrend eines noch laufenden POST keine
Freigabe fuer eine neue Anlage. Alte 'unconfirmed'-Sitzungsmarker bleiben
gesperrt und werden nicht in erfundene Serverkennungen umgeschrieben.

Breaking API-Aenderung fuer alte generische POST-Aufrufer: Ohne Kennung
kommt jetzt 400. Frontend/Windows und Backend muessen bei einer spaeteren
Freigabe koordiniert versioniert und ausgerollt werden; bestehende normale
Installer sind nicht gegen einen aktualisierten Server freigegeben.
Migration/Tests liefen nur auf neu erzeugten, eindeutig eigenen lokalen
Labordatenbanken. Keine Migration der normalen Anwendungsdatenbank.

### Gepruefte Evidenz

- 88 Invoice-Service-Testfaelle bestanden, darin sechs neue Fingerprint-/
  Eingabe-/Replayfaelle. Objekt-/Arrayreihenfolge, Konto, hohe Praezision,
  unbekannte JSON-Felder und kontrollierte Verschachtelung sind abgedeckt.
- pnpm run test:invoice-creation startet echte Serviceprozesse. Acht
  parallele gleiche Anfragen erzeugen eine ID/Nummer; andere Daten/Konten,
  fehlende/ungueltige Kennungen und unberechtigte Rollen sind gesperrt.
  Gleiche Kennung in anderer Firma ist unabhaengig, fremde Projektdaten
  bleiben unzugreifbar. Auch ein knapp anderer Preis mit gleichem Centwert
  ist kein Replay. Ein reparierter vorheriger Validierungsfehler kann
  denselben noch unbenutzten Vorgang anlegen.
- Der Probelauf migriert erst das Vorgaengerschema, legt einen Altbeleg mit
  Position und Rohdezimalen an und fuehrt dann die neue Migration aus.
  Alle alten Felder/Positionen/Zeitstempel bleiben exakt gleich.
- Ein eigener Loopback-Proxy verwirft absichtlich die Antwort nach dem
  Commit. Nach Kill und Neustart des echten Invoice-Service liefert derselbe
  Vorgang denselben Beleg. DB-Manipulation/Loeschen/Unique-Konflikt werden
  separat geprueft; kein Dispatch angelegt. Ein erster Probelauf verwendete
  faelschlich den nicht existierenden Fixture-Status INACTIVE; auf das
  tatsaechliche ARCHIVED korrigiert und vollstaendig erfolgreich wiederholt.
- Das bestehende verschluesselte Backup-Labor enthaelt jetzt synthetische
  Anlagekennungen/-hashes. Zwei unabhaengige echte SQL-Wiederherstellungen
  erhalten sie exakt und weisen Hashaenderungen weiter ab; auch alle
  bisherigen Original-/AB-/Katalog-/Agenda-/Lohnpruefungen bestanden.

- Normaler Gesamtlauf: 175/175 Suiten, 2.069/2.069 Tests, 304,545 s;
  nichts uebersprungen. Zwei direkt geaenderte Frontend-Suiten: 33 Dialog-
  plus vier API-Faelle. Typpruefung, gezielter/normaler Lint, Scope-/Inventar-
  und Importclosure-Pruefungen bestanden; keine neue Frontendquelle/Suite
  oder Quarantaene-Ausnahme. Inventar weiter 134/92, Closure 398.
- Finale Browser-Gesamtprobe bestanden: echte JWTs/Services, einmalige
  bewusste Rechnungsanlage, 200 unveraenderte Decimal-Paritaetsfaelle und
  elf Arbeitsbereiche; kein zweiter Rechnungs-POST oder Dispatch.
- Angebots-/AB-/Rechnungs-/PDF-Kettenprobe vollstaendig bestanden. Eine
  negative generische Anlagefixture musste ebenfalls eine Kennung erhalten,
  damit weiterhin die bestehende AB-Bypass-Sperre geprueft wird. Der erste
  PDF-Nachlauf hatte kein pdftotext im PATH; mit der bereits vorhandenen
  CUSTOMER_REFERENCE_QA_PYTHON/pdfplumber-Alternative komplett wiederholt.
- Zusaetzliche alte Probe pnpm test:procurement-db:isolated NICHT gruen:
  Ihre fest kodierte erwartete Migrationsliste endet 20260910010000, die
  tatsaechlich erfolgreich angewendete Liste enthaelt bereits viele spaetere
  Migrationen und die neue Idempotenzmigration. Sie bricht vor ihren
  Fach-/Invoice-Anfragen ab; diese zaehlen deshalb nicht als ausgefuehrt.
  Liste/weitere alte Fixtureannahmen nicht pauschal freigeschaltet oder
  Assertions entfernt. Der eigene temporaere PostgreSQL-Cluster wurde
  entfernt. Dieser veraltete Backend-Probelauf muss vor einer pauschalen
  Backend-Gesamtfreigabe gezielt nachgezogen werden; er ist nicht Teil des
  oben vollstaendig gruenen 175-Suiten-Frontend-Gates.

Finaler Windows-/Cleanup-Schlussstand: Vollstaendige Probe im danach frisch
gebauten isolierten Windows-Paket bestanden, einschliesslich echter
generischer Rechnungsanlage, nativer PDF-Dateiablage, 200 Decimal-
Paritaetsfaellen, elf Bereichen und Neustart mit erhaltener zentraler
Sitzung. Builder: 3.919 Module, 28,29 s Vite; nur
release/local-auth-desktop und tmp/local-auth-desktop. Kein neuer normaler
Installer. Bekannte Mixed-Import-/npm-/DEP0060-Hinweise bleiben sichtbar;
keine warnungsfreie oder physische Geraeteabnahme behauptet.

Der dedizierte Server-Probelauf wurde abschliessend um direkte DB-Pruefungen
ungueltiger/unvollstaendiger Key-/Hashpaare und einen echten Storno-PATCH
ergaenzt und komplett erneut bestanden. Historischen Belegen koennen keine
erfundenen Kennungen angehaengt werden. Wiederholung nach Storno liefert
denselben stornierten Beleg, keine neue Rechnung. Keine Produktquellen nach
den finalen Web-/Windows-Laeufen geaendert.

Eigene neue Datenbanken, synthetische Benutzer, Laufprofile und temporaere
Migrations-/Backupkopien bereinigt. Eigene Supabase-Dienste mit erhaltenen
Backup-Volumes gestoppt; fremde Postgres-/RabbitMQ-Dienste weiter gesund.
Die zwei geschuetzten alten Desktop-Profile mit Zeitstempeln 16.10.2026
12:06:12 und 17.10.2026 18:26:41 unveraendert. Normale Installerdatei,
release/beta.yml, dist/index.html und release/win-unpacked/resources/app.asar
gegen die vorherigen SHA256-Werte exakt unveraendert. Beide Diff-Gates,
Hygiene und lesender Release-Dokumentcheck bestanden. Kein Staging/Commit,
Push, Deployment oder neue Hostingkosten.

Rundung von Netto/Steuer/Brutto ist ausdruecklich unveraendert. Naechste
Pflichtpunkte: sichere explizite UI-Wiederaufnahme sowie eine abgestimmte,
versionierte Backend-/PDF-/E-Rechnungs-Rundung fuer neue Belege.

## Rechnungsanlage wiederaufnehmen: Nachlauf vom 18.10.2026

Nach unklarer Anlage gibt es jetzt eine explizite lesende Wiederaufnahme.
Der feste Aktionsfuss bietet mit vorhandener Vorgangskennung statt einer
erneuten Speicherung genau Gespeicherten Beleg suchen an. Ohne lokale
Positionen steht dort Serverstand ungeklaert, nicht eine vermeintlich
bestaetigte Nullsumme. Lokale Vergleichseingaben bleiben unbestaetigte
Vorschau und berechtigen weiterhin zu keiner neuen Anlage.

### Ablauf und Rechte

- GET /invoices/creation-attempts/:key verlangt projectId und customerId.
  Firma und Rechte stammen aus dem authentifizierten Kontext; nur ADMIN
  und MANAGER duerfen suchen, entsprechend dem bestehenden PDF-Leserecht.
  Unbekannte/mehrfach uebermittelte Scopefelder sind ungueltig. Die Kennung
  ist keine Autorisierung. Der GET darf wie das bestehende kommerzielle
  Leserecht auch einem anderen berechtigten Manager derselben Firma den
  Beleg liefern; der POST-Replay bleibt unveraendert akteurgebunden.
- Der Unique-Key-Lesezugriff filtert gleichzeitig Firma, Projekt und Kunde.
  Antwort und Nichtgefunden werden mit private, no-store ausgeliefert.
  Kein Statuswechsel, Schreiben, Nummernverbrauch, Dispatch, Reservieren
  oder Freigeben einer Kennung. Keine neue Migration erforderlich.
- 404 ist vorlaeufig: Der urspruengliche POST kann noch in einer Transaktion
  warten. Das Fenster behielt Kennung und Sperre bei jedem Fehler; eine
  weitere ausdrueckliche Suche ist erlaubt, ein weiterer POST nicht.
- Ein gefundener Beleg wird auf IDs, Status, Waehrung, Datum/Faelligkeit,
  Positionsgrenzen, eindeutige Positions-IDs, Zahlen, Template und gespeicherte
  Kundenanschrift geprueft. Erst dann werden lokale Eingaben durch die
  gespeicherten Positionen/Adresse/Daten ersetzt und die Kennung entfernt.
  Eine waehrend des GET geaenderte Sitzungskennung wird nicht geloescht.
  Kein lokaler Entwurf und keine nur aehnliche Summe gelten als Beweis.
- Die Summen kommen aus dem gespeicherten Serverbeleg. Positionsanzeige
  nutzt die schon vorhandene exakte Dezimalvorschau statt binaerer
  Math.round-Halbcentfehler. Die Raw-Serverpolitik und der bekannte offene
  additive Netto-/Steuer-/Brutto-Rundungspunkt bleiben unveraendert.
- PDF wird erst durch die anschliessende bewusste Aktion fuer dieselbe
  gespeicherte ID gelesen. Kein neuer Steuerfreigabeakt, keine Uebernahme
  neuer Firmenstammdaten fuer einen gespeicherten Beleg, kein lokales PDF-
  Fallback und kein Mailversand. Gespeicherte §13b-Belege benoetigen zum
  blossen Lesen keine erfundene neue Bestaetigung. Aktueller Status wird
  angezeigt; storniert bedeutet in diesem Fenster keine PDF-Ausgabe oder
  neue Anlage, Rueckkehr zur Rechnungsuebersicht bleibt moeglich.
- Busy-/Schliessschutz, Rollen-/Kontowechsel und spaete Antworten gelten
  auch beim Suchen. Ein spaeter GET darf weder im neuen Konto erscheinen
  noch die alte Sitzungskennung entfernen. Alte unconfirmed-/beschaedigte
  Marker werden nicht in vermeintlich passende Serverkennungen umgedeutet.

Grenze: Wiederaufnahme benoetigt die vorhandene Kennung in der erhaltenen
konto-/projektbezogenen Sitzung. Kein konto-/geraeteuebergreifender
Wiederaufnahmepostkorb und keine Garantie fuer SessionStorage nach jedem
App-Neustart. Wenn die Kennung fehlt, bleibt die Rechnungsuebersicht der
manuelle Abgleich; es wird keine Dublette anhand aehnlicher Daten geraten.

### Evidenz und offener Freigabestand

Die zwei geaenderten Frontend-Suiten umfassen 69 bestandene Faelle: 63
Dialog- und sechs API-Faelle. Dazu gehoeren explizites statt automatisches
Suchen, 404/403/503/Netzfehler, manipulierte/fremde Antwortdaten, Busy-
Sperre, spaete Antwort nach Konto-/Rollenwechsel/Unmount, geaenderte
Sitzungskennung, alte Marker, gespeicherte Anschriften/Betraege, §13b-Lesen,
Storno-/Fortschrittsstatus und der Halbcentfall 1.005 -> 1.01. API-Tests
belegen GET-only, URL-Encoding, beide Scopefelder und retries=0.

Invoice-Service: 89 Tests bestanden. Der dedizierte echte PostgreSQL-/
Service-Probelauf prueft den neuen GET samt Rollen/Firmen/Projekt/Kunde,
fehlender Anmeldung, ungueltigen Parametern, Cache-Control und unveraenderten
Belegen. Eine echte offene Nummern-Transaktionssperre erzwingt einen laufenden
POST: GET liefert erst 404, nach genau diesem Commit 200, ohne Ersatz-POST.
Auch Antwortverlust/Prozess-Neustart, Altbeleg-Upgrade, Storno und bisherige
Idempotenz-/DB-Schutzregeln wurden vollstaendig erneut bestanden.

Der Browser-/Windows-Probelauf ist erweitert: Ein echter POST wird an den
echten JWT/Gateway/Invoice-Service weitergeleitet; erst seine 201-Antwort
nach Commit wird absichtlich verworfen, keine fake Geschaeftsantwort.
Schliessen/Wiederoeffnen, Suche ohne lokale Eingabewiederherstellung,
ein echter GET, alte gespeicherte Anschrift trotz inzwischen geaenderter
synthetischer Live-Stammdaten und PDF derselben ID werden geprueft.
Der eigene Mutationsbeobachter erlaubt weiterhin exakt einen POST; alle
alten Rechnungen bleiben unveraendert, kein Dispatch. Die bisherige
lesende Elf-Bereiche-Tour ist nicht abgeschwaecht.

Erster Browsernachlauf stoppte an einer falsch adressierten synthetischen
BusinessPartner-Updatefixture (die Tabelle verlangt organizationId_id).
Auf den vorhandenen Mandanten-/ID-Schluessel korrigiert und ganze Probe
erfolgreich wiederholt. Die Sichtkontrolle der schmalen Screenshots fuehrte
zusaetzlich zu eindeutigen Hinweisen fuer unbestaetigte Nullvorschau und
bereits gespeicherte PDFs; danach erneute direkte Tests und finale Laeufe.
Screenshotpfade: tmp/workspace-ui/{browser,desktop}/invoice-recovery-*.png.

Finaler normaler Gesamtlauf: 175/175 Suiten, 2.101/2.101 Tests bestanden,
nichts uebersprungen. Nach den letzten reinen Hinweistext-/Vorschau-
Klarstellungen erneut alle 69 direkten Faelle bestanden. Typpruefung,
gezielter und normaler Lint, Inventar-/Produkt-/Desktop-Scope, Importclosure,
beide Diff-Gates, Hygiene und lesender Release-Dokumentcheck gruen.
Inventar unveraendert bei 175/80 Suiten, 134/92 Quellen/Evidenz und Closure
398; keine zusaetzliche Quarantaene oder breite Pfadfreigabe.

Finale Browser-Gesamtprobe nach allen Hinweis-/Vorschauklarstellungen
vollstaendig bestanden: echte JWTs und Services, genau ein bewusster
synthetischer POST mit absichtlich verworfener echter Commit-Antwort,
Schliessen/Wiederoeffnen und genau ein expliziter Lookup-GET. Gespeicherte
Position und Anschrift, zwei PDF-GETs fuer dieselbe ID mit Druckoptionen
und nativer Dateidownload, keine zweite Rechnung/Dispatchanlage. Alle
bestehenden Rechnungen unveraendert; 200 bisherige Decimal-Paritaetsfaelle
und die unabgeaenderte lesende Elf-Bereiche-Tour ebenfalls bestanden.
Sichtpruefung der finalen 320-px-Such-/Belegansicht ergaenzt; Suchaktion,
Hinweise und Aktionsfuss bleiben erreichbar und ohne horizontalen Ueberlauf.
Bekannte npm-/Mixed-Import-/DEP0060-Hinweise sowie gelegentliches Proxy-
ECONNRESET beim Test-Shutdown sind keine warnungsfreie Freigabe.

Finaler Windows-/Cleanup-Schlussstand: Vollstaendige Probe im danach frisch
gebauten separaten Windows-Paket bestanden, einschliesslich absichtlich
verlorener Commit-Antwort, Schliessen/Wiederoeffnen, GET-only-Abgleich,
gespeicherter Positionen/Anschrift/Betrag und nativer PDF-Dateiablage.
Alle elf Bereiche, 200 Decimal-Paritaetsfaelle und Neustart mit erhaltener
zentraler Sitzung ebenfalls gruen. Keine vorherige Paketversion als finale
Abnahme ausgegeben. Builder: 3.919 Module, 26,95 s Vite; nur die ignorierten
Pfade release/local-auth-desktop und tmp/local-auth-desktop verwendet.
Sichtpruefung der finalen schmalen nativen Such-/Belegansichten ergaenzt;
scrollender Inhalt bleibt vom erreichbaren festen Aktionsfuss getrennt.

Eigene synthetische Benutzer, frische Testdatenbanken, Laufprofile und
temporaere Migrationskopien entfernt. Eigene Supabase-Labordienste mit
erhaltenen Backup-Volumes gestoppt; fremde Postgres-/RabbitMQ-Dienste weiter
gesund. Die zwei geschuetzten alten Profile haben unveraenderte Zeitstempel
16.10.2026 12:06:12 und 17.10.2026 18:26:41. Normale Installerdatei,
release/beta.yml, dist/index.html und release/win-unpacked/resources/app.asar
SHA256-identisch zum vorherigen Stand. Keine Produktquellen nach den
finalen Web-/Windows-Proben geaendert. Kein Staging, Commit, Push,
neuer normaler Installer, Deployment oder neue Hostingkosten.
Keine normale Datenbankmigration oder Veroeffentlichung. Rundungspolitik
und die im vorherigen Schritt dokumentierte veraltete zusaetzliche isolierte
Beschaffungsprobe sind dadurch nicht geloest; diese Probe ist in diesem
Schritt nicht erneut als gruene Evidenz ausgegeben worden.

## Versionierte Rechnungsrundung: Nachlauf vom 19.10.2026

Geltungsbereich: **neue direkte zentrale EUR-Rechnungen**. Nicht nachtraeglich
auf bestehende Rechnungen, angenommene Auftragsbestaetigungen oder deren
Arbeitszettel-/Abrechnungsketten anwenden. Lokale Legacy-Vorschauen und die
bisherige XML-Ausgabe sind nicht stillschweigend auf eine andere Politik
umgestellt worden. Keine pauschale Buchhaltungs-/Steuer-/Normfreigabe.

### Fest gespeicherte Rechenversion

`LINE_NET_VAT_GROUP_HALF_UP_V1` rechnet ohne binaere Gleitkomma-Arithmetik:

1. Menge mal unveraendertem Einzelpreis, Positionsnetto HALF_UP auf Cent.
2. Gerundete Positionsnettos je Steuersatz summieren.
3. Steuer je Gruppe HALF_UP auf Cent, danach Steuergruppen summieren.
4. Brutto ist exakt die Summe aus gespeichertem Netto und gespeicherter Steuer.

Beispiel: 2 x 185,5678 EUR bei 19 % ergibt 371,14 EUR netto,
70,52 EUR Steuer und **441,66 EUR** brutto. Der alte Rohsummenweg ergab
441,65 EUR, waehrend gerundetes Netto plus Steuer 441,66 EUR ergaben.
Zwei getrennte 0,005-EUR-Nettozeilen ergeben jetzt je 0,01 EUR; zwei
0,03-EUR-Nettozeilen bei 19 % haben gemeinsam 0,01 EUR Steuer, nicht
zweimal gerundete 0,01 EUR. Positionsteilung kann den Centbetrag deshalb
veraendern und wird nicht als mathematisch gleichwertig behauptet.

Der gemeinsame pure Common-Rechenkern liefert dezimale Zeichenketten.
Mengen bis 8, Einzelpreise bis 4 und Steuersaetze bis 2 Nachkommastellen;
keine stille Eingaberundung, keine negativen Gutschriften oder Fremdwaehrung.
Bruttobetrag maximal 1.000.000.000.000 EUR, maximal 500 Positionen.
Vorschau zeigt dieselbe Regel; ungueltige Werte sperren den Pruefschritt
mit erklaerendem Hinweis und ohne `NaN`-Betragsanzeige.

Auch nach einem erfolgreichen POST stammen Zeilen-ID, Text und Betrag aus
der gespeicherten Antwort, nicht mehr aus einem lokal gecachten `total`.
Der neue 1,005-EUR-Regressionsfall wurde zuerst gezielt rot reproduziert,
dann durch Uebernahme der eingefrorenen Zeilen korrigiert; neuer Nettowert
1,01 EUR statt binaer vorgerundeter 1,00 EUR. Wiederfinden und erfolgreiche
Anlage zeigen damit dieselben gespeicherten Positionen. Der vor dieser
Schlusskorrektur erstellte Windows-Build gilt nicht als finale Abnahme.

Die additive Migration `20261019010000_invoice_calculation_v1` fuegt nur
ein nullable JSON-Feld hinzu. Alte Belege behalten NULL und Originalwerte.
Neue Snapshots binden jede Zeile an ihre echte Positions-ID und Reihenfolge,
Netto, Steuersatz, Steuerbasis/-betrag und Gesamtsummen. Lesende Ausgabe
validiert diese Bindung; unbekannte/kaputte Versionen werden nicht geraten.
API gibt Rechenversion, Zeilennetto und Steuergruppen ohne internen Snapshot
aus. PDF und neue Versand-Snapshots verwenden die gespeicherten Werte.
Bestehende Versand-Snapshots/Hashes werden nicht umgeschrieben.

SQL-Schutz sperrt Rueckdatierung einer Politik auf Altbelege, nachtraegliche
Header-/Positionsaenderungen, Zusatzpositionen und Loeschen versionierter
Belege. Ein aufgeschobener Constraint prueft nach dem initialen Positions-
Insert Vollstaendigkeit und unabhaengig in PostgreSQL die Positions-/Gruppen-
Summen. Statuswechsel/Stornierung bleiben moeglich. Idempotenz-Replay wird
weiter vor Stammdaten-/neuen Rechenpruefungen geloest: ein alter bereits
gespeicherter Vorgang liefert seine alten Rohbetraege und keine neue Rechnung.

### Abnahme und Abgrenzung

Alle 175 Pflichtsuiten / 2.118 Tests bestanden, keine ausgelassen; 108
direkte Frontend-Faelle enthalten die 22 erhaltenen Legacy-Gegenbeispiele,
10 neue Rechenfaelle, 70 Dialog- und 6 API-Faelle. 95 Invoice-Service-Tests
einschliesslich 1.000 deterministischer unabhaengiger Prisma-Decimal-
Vergleiche und pruefbarem Steuerblock-Seitenumbruch bestanden.

Finaler kompletter Pflichtlauf nach der erfolgreichen-POST-Anzeigekorrektur:
175 / 2.118, keine ausgelassen. Ein parallel dazu gestarteter Web-Probelauf
brach bei der Projektfenster-Breitenpruefung 540 px ab, vor den Rechnungs-
Pruefungen. Er zaehlt nicht als gruene Evidenz. Anschliessend dieselbe ganze
Web-Probe ohne parallelen Jest-Lauf, ohne geaenderte Zeitgrenzen/Assertions:
vollstaendig gruen, inklusive 540/900-px-Fenster, 200 unabhaengiger Decimal-
Stichproben, einer real gespeicherten Rechnung mit verlorener Commit-Antwort,
GET-only-Wiederfinden, zwei PDF-Varianten, nativer Dateiablage und allen elf
Bereichen bei fuenf Fensterbreiten. Der einzelne Abbruch ist kein Beweis
fuer einen behobenen Produktfehler oder generell flakefreie UI-Automation.

Realer Service-/SQL-Probelauf: Upgrade von der vorherigen Idempotenz-
Migration erhaelt sowohl keylose als auch mit Vorgangskennung gespeicherte
Altbelege exakt; alter POST replayt alte Betraege. Acht parallele Anfragen,
absichtlich verlorene Commit-Antwort, Prozessneustart, lesender Abgleich
waehrend offener Transaktion, Mandanten-/Rollenpruefungen, neue Mischsteuern,
Eingabegrenzen und SQL-Schutz bestanden. Keine E-Mail in die Queue gelegt.
Zwei getrennte echte SQL-Ruecksicherungen erhalten V1-Snapshots/Positions-
bindungen/Gruppensteuer und Schutztrigger exakt; Legacy-AB-Rechnungen
bleiben unveraendert. Bestehende Quote -> AB -> Rechnung-Probe weiter gruen.

PDF-Pruefleitfaden verwendet: aktuelle echte Service-PDFs in beiden A4-
Orientierungen und auf Blanko-/Briefpapier mit Poppler gerendert und alle
Seiten visuell geprueft. Mischsteuern 0/7/19 %, Betrag 127,07 EUR; Querformat
mit zweiter Summenseite. Belastungsbeleg mit 40 synthetischen Steuersaetzen
hat sechs saubere Seiten, jede Gruppe und Gesamtsumme genau einmal. Zusaetzlich
Text-/Seitenrahmen geprueft; PDFium bestaetigt Kopf/Fuss der Steuer-Folgeseite
bei Popplers lokalen Symbol/ArialUnicode-Fontwarnungen. Synthetische QA-Dateien
wurden nur unter ignoriertem tmp/pdfs angelegt und nach Sichtpruefung wieder
entfernt; mit dem Probelauf reproduzierbar. Keine finalen Kundenbelege oder
Druckerabnahme. Native Download-QA verbleibt separat im ignorierten Testordner.

Normativer Rechenabgleich (Peppol Billing, May 2026):
[Positionsnetto-Summe BR-CO-10](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-10/),
[Steuergruppen-Summe BR-CO-14](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-14/),
[Netto plus Steuer BR-CO-15](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-15/),
[Gruppensteuer-Rundung BR-CO-17](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-17/).
Das sind Recheninvarianten, keine vollstaendige XRechnung-/ZUGFeRD-Abnahme.

Offen: zentrale ausgehende E-Rechnung aus genau diesen gespeicherten Belegen
mit externem Validator. `eInvoiceUbl.ts` haengt noch am Legacy-WebApp-Weg,
nicht an CentralInvoices; daraus wird keine fertige zentrale XML-Funktion
abgeleitet. Neue AB-/Arbeitszettel-Ketten brauchen eine ausdruecklich versionierte
Umstellung, ohne angenommene ABs umzuberechnen. Die frueher dokumentierte
veraltete optionale Beschaffungsprobe bleibt rot/offen, nicht uebersprungen
oder als gruene neue Backend-Gesamtabnahme verkauft. Koordinierter Rollout
von Migration, Server und Clients sowie echte Firmen-/Druckerabnahme bleiben
Release-Voraussetzungen. Keine Produktivmigration oder Veroeffentlichung.

Finale Windows-Abnahme nach der letzten Quellkorrektur: separat neu gebaut,
3.920 Module / 11,62 s Vite, danach gesamte isolierte Paket-Probe bestanden.
Kein vor der Positionskorrektur gebautes Paket als Endstand verwendet.
Echte Anmeldung, Neustart mit gespeicherter zentraler Sitzung, elf Bereiche,
Fensterumbau 540/900 px und fuenf Viewports, 200 Decimal-Vergleiche, realer
Rechnungs-Commit mit verlorenem Reply, lesendes Wiederfinden derselben ID,
eingefrorener Kunde und zwei PDF-Varianten inklusive nativer Ablage gruen.
Finale schmale Web-/native Ansichten visuell geprueft; fester Aktionsfuss
bleibt erreichbar, Inhalt scrollt unabhaengig. Die echte Windows-PDF-Datei
enthaelt 371,14 + 70,52 = 441,66 EUR, nicht den alten Betrag 441,65 EUR.

TypeScript, betroffene ESLint-Dateien, Root-Lint, Inventar-/Produktumfangs-
Pruefungen, Frontend-/Backend-Diff-Checks, Release-Dokumentenpruefung und
Artefakthygiene bestanden. 134 / 92, Closure 398 und 175 / 80 unveraendert;
keine breite Ausnahme ergaenzt. Eigene Testbenutzer, Datenbanken, Profile und
Migrationskopien bereinigt. Supabase-Labor mit Backup-Volumes gestoppt,
fremde Postgres-/RabbitMQ-Container weiter gesund; beide geschuetzten alten
Profile haben unveraenderte Zeitstempel. Normaler Installer, release/beta.yml,
dist/index.html und release/win-unpacked/resources/app.asar SHA256-identisch.
Nur ignoriertes Testpaket erneuert. Kein Staging, Commit, Push, Deployment,
normaler Installerwechsel oder neue Hostingkosten. Seit den finalen Web-/
Windows-Proben nur Nachweisdokumente und temporaere QA-Dateien bearbeitet.

## Zentrale E-Rechnungs-Vorpruefung: Nachlauf vom 19.10.2026

Erster zentraler, rein lesender Integrationsschritt: Buchhaltung ->
Rechnungen -> Mehr -> **E-Rechnung: Daten pruefen**. Die bestehende Karte
behaelt genau zwei direkte Aktionen. Ein gemeinsames verschieb-/anpassbares
Dokumentfenster gliedert Beleg/Zahlung, Firma/Kunde, Positionen/Steuern und
Ausgabe/Validierung; fester Schliessen-Fuss, scrollender Inhalt.

Dies ist **kein fertiger XML-Export und keine Normfreigabe**. Der neue
`GET /invoices/:id/e-invoice-preflight` ist fuer ADMIN/MANAGER im eigenen
Mandanten freigegeben, Cache-Control private/no-store; alle Query-Overrides
werden abgewiesen. Kein Schreiben, Rechnungsnummernverbrauch, Statuswechsel,
Neuberechnen, Versand oder externer Validatoraufruf. Keine neue Migration.

Gelesen werden ausschliesslich gespeicherte Rechnung, Positionen und
eingefrorene Adress-/Steuerdaten. V1-Bindung und Summen werden mit dem
vorhandenen strikten Pruefer kontrolliert und nur dann als exakte dezimale
EUR-Zeichenketten zurueckgegeben. Legacy-/kaputte Snapshots bleiben gesperrt,
ohne eine neue Rundungspolitik zu raten. Der Bericht enthaelt keine internen
Vorgangskennungen, Hashes, Stammdatenobjekte oder private Kostenmetadaten.

Vorhandene Daten sind keine Validatorbescheinigung: Kalenderdaten und EUR,
strukturierte gespeicherte Anschriften, Steuerkennungen, rechnerisch plausible
IBAN, begrenzte bekannte UNECE-Zuordnungen und belegte Steuerbehandlung.
0 % Standard wird weder automatisch steuerfrei noch § 13b; Reverse Charge
benoetigt weiterhin gespeicherten Nachweis/Bestaetigung und fuer die geplante
Ausgabe eine Kaeufer-USt-ID. Kennungen werden hier nicht amtlich verifiziert.

Leistungsdatum/-zeitraum, ausdrueckliche Kaeuferreferenz/Leitweg-ID,
elektronische Endpunkte samt Schema, verantwortliche Kontaktstelle und
codierte Zahlungsart haben aktuell keinen zentralen Erfassungsweg und bleiben
deshalb sichtbar fehlend. Rechnungsdatum ist kein Leistungsdatum; Bestellnr.
oder Ansprechpartner sind nicht automatisch BT-10; Kontakt-E-Mail ist kein
ausdruecklich festgelegter Rechnungsendpunkt. Undokumentierte Zusatzkeys im
Snapshot werden nicht als fertig implementierte Erfassung ausgegeben.

Jede Antwort meldet `exportAvailable: false` und `validation: NOT_RUN`.
Auch bezahlte Belege und eine lokal installierte KoSIT-/Mustang-Runtime
erhalten keinen erfundenen belegspezifischen Pruefbericht. Frontend validiert
ID, Version, Quelle, begrenzte eindeutige Checks und exakte Cent-Summengleichheit;
falsche Validierungs-/Exportbehauptungen werden zurueckgewiesen. Keine lokalen
Ersatzbetraege bei Fehler; Wiederholung nur ausdruecklich. Spaete Antworten nach
Schliessen, Konto-/Rollenwechsel werden verworfen und Abrufe abgebrochen.

101 Invoice-Service-Tests bestanden, darunter sechs neue Datenpruefungsfaelle.
Realer Service-/SQL-Probelauf prueft V1-Werte 371,14 / 70,52 / 441,66,
Legacy-Sperre, 401/403/404, ADMIN/MANAGER, Query-Manipulation und unveraenderte
Rechnungen. Bestehende parallele Anlage-/Wiederaufnahme-/Migrationsfaelle
bleiben gruen. Zwei neue Backend-Dateien einzeln in Changeset und Commit-
Gruppierung erfasst; kein neuer Frontend-Dateipfad oder Inventarausschluss.

Gepruefte primaere Referenzen:
[KoSIT-Versionen und Bundles](https://xeinkauf.de/xrechnung/versionen-und-bundles/)
(XRechnung 3.0 aktiv; 4.0 ist eine Vorversion, kein automatischer Policywechsel),
[Peppol BR-CO-17](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-17/)
(Rundung der Steuer je Gruppe). Bestehende gepinnte Validatorpakete nicht
ungefragt ersetzt. Das ist kein Nachweis, dass ein XML diese Regeln erfuellt.

Naechste Implementierung: fehlende Exportangaben ausdruecklich erfassen und
als eigenen nachvollziehbaren Exportstand an den unveraenderten Beleg binden;
dann deterministisches XML mit urspruenglichen Mengen/Einzelpreis-Praezision,
Steuerkategorien und gespeicherten Gruppenbeträgen; danach echter externer
Validator mit Hashbindung an genau die erzeugten Bytes und ausdruecklicher
Freigabe. Weder eine E-Mail vorab als Freigabeersatz noch stilles Umschreiben
historischer/angenommener Belege. Zentrale XML-Ausgabe, AB-/Arbeitszettel-
Politik und die veraltete zusaetzliche Beschaffungsprobe bleiben offen.

Vollstaendiger Pflichtlauf der Funktionsaenderung: 175 Suiten / 2.131 Tests,
keine ausgelassen. 45 direkte Faelle in bestehender Rechnungsseiten-/API-
Suite (32 / 13), darunter nur lesender Aufruf, explizite Wiederholung,
falsche Export-/Validierungsbehauptungen, Fremd-ID, Summendifferenz und
spaete Antworten nach Schliessen/Konto-/Rollenwechsel. TypeScript und die
betroffenen ESLint-Dateien, Root-Lint, Produkt-/Testinventar-/Scope-Pruefungen
und beide Diff-Checks gruen. 134 Quellen / 92 Evidenzsuiten und Closure 398
unveraendert. Keine breit gefasste Ausnahme, keine Testabschwaechung.

Danach reine Darstellungsanpassung der neuen Abschnittsueberschriften auf
text-base statt globaler grosser H3-Schrift. Alle 45 direkt betroffenen
Frontend-Faelle anschliessend erneut gruen; keine unterdrueckte React-act-
Warnung. Kalenderpruefung beruecksichtigt gespeicherte DateTime-Werte auch
mit Uhrzeit als UTC-Belegdatum; alle 101 Backend-Faelle und der reale
Server-/SQL-Probelauf nach dieser Korrektur erneut bestanden.

Der erste frische Windows-Lauf brach bei der neuen Header-Assertion ab:
Server/Browser liefern `private, no-store`, der bestehende Desktop-Proxy
in electron/api-proxy.cjs ersetzt Upstream-Header bewusst durch `no-store`.
Keine fehlende Cache-Sperre und kein Produktcode-Workaround: die neue Probe
prueft jetzt fuer jede Oberflaeche exakt ihre tatsaechliche Sicherheitsregel.
Direkte Service-Tests verlangen weiter private/no-store. Zusaetzlich bleibt
der feste Schliessen-Fuss nach Scrollen bis zur Validierungssektion im
Viewport; nicht bloss ein offscreen noch als sichtbar gemeldeter Button.
Der fehlgeschlagene erste Lauf zaehlt nicht als bestandene Windows-Abnahme.

Finale Abnahme: ganzer frischer isolierter Windows-Paketlauf mit korrigierter
oberflaechenspezifischer Header-Pruefung bestanden, anschliessend ganzer Web-
Lauf mit identischen letzten Produktquellen und Footer-Pruefung nach dem
Scrollen ebenfalls bestanden. Beide: echte zentrale Anmeldung, elf Bereiche,
Rechnungsanlage/Wiederaufnahme, neue lesende E-Rechnungspruefung bei
1440/900/540/390/320 px und unveraenderte Belege/Versandqueues. Windows auch
Neustart mit erhaltener zentraler Sitzung und native Dateiablage. Builder:
3.920 Module / 26,51 s Vite, ausschliesslich ignoriertes separates Testpaket.
Schmale native Ansicht visuell geprueft: kleine Abschnittstitel, scrollender
Inhalt und erreichbarer fester Schliessen-Fuss. Kein PDF-/XML-Normnachweis
aus diesen Oberflaechenproben abgeleitet.

Eigene synthetische Testbenutzer/Datenbanken/Laufprofile/Migrationskopien
bereinigt, nur reproduzierbare invoice-v1-Temporaerdateien entfernt; GUI-QA
bleibt im ignorierten Testordner. Supabase-Labor mit Backup-Volumes gestoppt,
fremde Postgres-/RabbitMQ-Dienste weiter gesund. Beide geschuetzten alten
Profile mit unveraenderten Zeitstempeln. Die vier normalen Releaseartefakte
(Installer, release/beta.yml, dist/index.html, normales app.asar) SHA256-
identisch. Seit den finalen Proben keine Produktquelle geaendert. Keine
Produktivmigration, keine neue Datenhaltung, kein Staging/Commit/Push,
normaler Installerwechsel, Deployment oder neue Hostingkosten.

## Hauptinhalt-Link nur bei Tastaturfokus: Nachlauf vom 19.10.2026

Auf ausdruecklichen UI-Wunsch zeigt der globale Hauptinhalt-Link jetzt
`Zum Hauptinhalt springen`. Er bleibt ausserhalb des sichtbaren Bereichs
und fuer Zeigerklicks gesperrt, bis er `:focus-visible` erhaelt, insbesondere
mit Tab bzw. Umschalt+Tab. Die Verschiebung haengt von seiner eigenen
Text-/Elementhoehe statt von festen -40 px ab. Keine Ein-/Ausblendanimation,
Inset zum Fensterrand, begrenzte Breite, CI-Aktionsfarben und klarer Fokus.

Ein explizites Sprungziel mit tabindex=-1 steht auf der Anmeldung und in
beiden aktiven Shells zur Verfuegung. Aktivieren verschiebt den Fokus und
scrollt zum Inhalt; das Fragment darf nicht den HashRouter auf eine andere
Route schicken. Bestehende tabindex-Werte bleiben erhalten, nur temporaer
gesetzte Werte werden bei Blur zurueckgenommen. Alt+1 nutzt denselben Weg;
offene modale Dialoge duerfen dabei nicht verlassen werden. Semantisches
main/role=main und der App-Root dienen nur als Fallback auf weiteren Seiten.

Acht neue direkte Service-Faelle: deutscher Link, explizites Ziel vor dem
umgebenden main, semantische Fallbacks, tabindex-Erhalt/-Ruecknahme, fehlendes
Ziel, Alt+1 und Modalitaet. Vor der Korrektur sieben davon rot reproduziert,
danach alle acht gruen; zusammen mit den drei vorhandenen Login-Faellen
elf direkte Tests bestanden. Login-Suite prueft jetzt auch das Sprungziel.

Browserprobe im isolierten lokalen Testprofil: frische Anmeldung bei
1280/320 px, initial unsichtbar, Tab/Shift+Tab sichtbar, Mausklick wieder
unsichtbar, Enter zum Inhalt und naechstes Tab zum Formularfeld. Hell sowie
Dunkel mit grosser Schrift und lesbarer begrenzter Beschriftung. Rechnungen
und Einkauf pruefen das unveraenderte aktuelle Routenfragment nach dem
Sprung. Erste Arbeitsbereichslaeufe scheiterten an unpassenden Testannahmen:
Hashwechsel setzt Fokus nicht zurueck, und ein frisches Firmenprofil oeffnet
die Einrichtung als Modal. Die Probe verwendet jetzt einen explizit fertig
eingerichteten synthetischen Firmenkontext und einen frischen Seitenaufruf;
keine Produkt-Schutzfunktion oder Fokus-Assertion dafuer entfernt.

Exakt eine weitere bestehende Produktquelle und eine neue Pflichtsuite sind
in Firmenkonto/Oberflaechenrahmen zugeordnet: 135 Quellen, 93 Evidenzsuiten,
176 deklarierte Pflichtsuiten, weiterhin 80 getrennte Legacy-Suiten und
398 Quellen im Importgraph. Keine neue Backend-Route oder Migration, keine
Beleg-/Kontodaten geaendert. Kein normaler Installer ersetzt, keine
Veroeffentlichung. Ein neuer gepackter Windows-Lauf ist fuer diese kleine
gemeinsame Renderer-Aenderung nicht Teil dieses Nachlaufs.

Finaler Pruefstand: 176/176 Pflichtsuiten und 2.139/2.139 Tests im normalen
Gesamtlauf bestanden, keine ausgelassen (661,658 s). Alle drei gezielten
Chromium-Faelle auch mit finalen Aktionsfarben, ohne Unterstreichung und
ohne Transition gruen. Vier finale Screenshots visuell geprueft, Hell/Dunkel
und 1280/320 px; Dunkeltest mit grosser Schrift prueft den tatsaechlichen
Textkontrast des Links numerisch auf mindestens 4,5:1. Kein pauschaler
Barrierefreiheits-/WCAG-Nachweis. Typecheck, normaler und gezielter Lint,
26 Inventar-/Scope-Gate-Selbsttests, Desktop-Routengrenze, Closure und
beide Diff-Pruefungen sowie Release-Dokumentation/Artefakthygiene gruen.
Die vier geschuetzten normalen Release-Dateien SHA256-identisch.
Alle Browserprofile synthetisch und isoliert; kein laufender Nutzerdaten-
bestand oder echtes Firmen-Onboarding veraendert. Seit finaler Sichtprobe
keine Produktquelle geaendert.

## Tastaturfokus und Dialoggrenzen: Nachlauf vom 19.10.2026

Die globale Fokussteuerung markiert nicht mehr jeden Maus-/Programm-
Fokus mit einer focus-visible-Klasse. Sichtbare Tastaturmarkierungen folgen
jetzt dem nativen :focus-visible und der vorhandenen CI-Ringfarbe. Auch
die zusaetzliche pauschale blaue a:focus-Regel entfaellt. Die bestehende
Tastaturanzeige bleibt erhalten, Textfelder duerfen weiterhin die nativen
Fokusheuristiken nutzen; kein Versprechen, jede Maus-Feldmarkierung zu
unterdruecken.

Der zweite globale Tab-Trap ist entfernt. Die verwendeten Radix-Dialoge
und -Menues haben bereits eigene FocusScopes, einschliesslich Stack und
Rueckgabe des Menuefokus. Die alte globale Abfrage ignorierte bereits
behandelte Events sowie gesperrte/versteckte Bedienelemente. Nichtmodale
Mehrfenster werden dadurch nicht zu erzwungenen Modalfenstern umgebaut.

Alt+1/Hauptinhalt und Alt+2/Navigation verwenden dieselbe geschuetzte
Landmark-Fokusfunktion. Sichtbare dialog- und alertdialog-Modalitaet
blockiert beide Spruenge und den Hauptinhalt-Link. Unsichtbare, inaktive
oder bereits schliessende Ziele werden nicht fokussiert; geschlossene
Modale blockieren ihrerseits keinen gueltigen Sprung. Alt+2 priorisiert
die sichtbare Seitenleiste vor Breadcrumb-nav, ohne ein verstecktes
Handymenue zu oeffnen. Temporaerer tabindex bleibt wie zuvor ruecknehmbar.
Ctrl/Meta/Shift-modifizierte sowie IME-/bereits behandelte Tastendruecke
werden nicht uebernommen, insbesondere keine AltGr-Ersatzkombination.

Direkte Service-Suite: 19 Faelle, vor der Aenderung 12 rot reproduziert,
danach alle gruen. Zusammen mit Login zunaechst 22 direkte Faelle bestanden.
Fenster-Suite erweitert um echtes modales Tab/Shift+Tab mit deaktivierten/
verborgenen Aktionen sowie portaliertes Menue mit Pfeiltasten, deaktivierter
Zwischenaktion, Escape und Fokus-Rueckgabe zum Trigger. Hier wird auch der
echte Accessibility-Service geladen, keine alternative Fokussteuerung.

Transparenter Test-Nachlauf: Beim ersten Fensterlauf trat eine act-Warnung
an direkten Fokusaufrufen auf; diese sind nun in act eingebunden. Der neue
asynchrone Menuefall ueberschritt in JSDOM das normale 5-s-Limit. Er prueft
jetzt die von Radix bewusst mit Nullzeit-Timern verschobenen Schritte mit
kontrollierten Jest-Timern und explizitem act. Kein Timeout erhoeht, keine
Fokus-/Disabled-/Escape-Assertion entfernt. Ein enger Diagnoseaufruf mit
einem ausgewaehlten Menuefall ist ausdruecklich kein voller Pflichtlauf.

Finale sechs gezielte Chromium-Faelle bestanden: bisherige drei Hauptinhalt-
Proben, Maus-/Tastaturwechsel mit nativer sichtbarer Fokusmarkierung,
Alt+1/Alt+2 bei unveraenderter Route sowie 20 Tab-Schritte im echten
Ersteinrichtungsfenster, ohne gesperrte Aktionen zu treffen. Tab/Shift+Tab
am Fensterrand und Escape ebenfalls geprueft. Finale Fokus-Screenshots
visuell kontrolliert. Alle Profile/Daten sind synthetische isolierte
Browserkontexte, keine echte Firmentest-Einrichtung geaendert.

Keine neue Frontend-Datei oder Ausnahme: 135 Produktquellen, 93 Evidenzsuiten,
398 Quellen im Importgraph, 176 deklarierte Pflicht- und 80 separate Legacy-
Suiten bleiben unveraendert. Kein Schema-/Server-/Beleg-/Preis-/Kontenwechsel,
kein neuer gepackter Windows-Lauf und keine Veroeffentlichung. Bestehende
normal installierbare Artefakte werden nicht ersetzt.

Finale Abnahme dieses Nachlaufs: alle 176 Pflichtsuiten / 2.152 Tests im
normalen Runner mit zwei Workern bestanden, keine ausgelassen. Darin 19
Service-, 22 Fenster- und drei Login-Faelle. Die sechs gezielten Chromium-
Faelle mit letzter Testfassung ebenfalls bestanden; native Fokus-/Fenster-
Screenshots visuell kontrolliert. Der vorherige Menue-Diagnoselauf und die
ersten abgebrochenen Menueproben zaehlen nicht als voller Pflichtlauf.
Typecheck, normaler/gezielter Lint, 26 Gate-Selbsttests, Desktop-Routengrenze,
Closure, beide Diffs, Release-Dokumentation und Artefakthygiene gruen.
Alle vier normalen Release-Dateien weiterhin SHA256-identisch. Kein neuer
Windows-Paketlauf, Commit/Push, Deployment oder bezahlter Dienst. Seit der
finalen Browserprobe keine Produktquelle geaendert.

## Navigation, Link-Stile und mobile Lesbarkeit: Nachlauf vom 19.10.2026

Die globale Unterstreichungsregel unterscheidet jetzt echte Textlinks von
Sidebar-/Menue-/Tab-/Button-Steuerlinks. Textlinks behalten ihre erkennbare
Unterstreichung. Sidebar- und Untermenue-Schaltflaechen haben explizit
no-underline; Links bleiben echte Links mit href, keine vorgetaeuschten
Button-Rollen. Die aktive Abteilung wird staerker gewichtet und in beiden
Shells anhand des tatsaechlichen Routerpfads mit aria-current=page markiert.
Die Hauptnavigation ist als benannter Navigationsbereich erkennbar. Rollen-
filter, Routen und Benutzer-/Firmenzugriffe wurden nicht erweitert.

Strg/Cmd+B gehoert beim Standardbefehl genau der gemounteten Seitenleiste.
Ein alter globaler Shortcut-Katalog konsumierte diesen Befehl bereits vor
dem zustaendigen Listener, ohne die Sidebar zu schalten. Die schmale
Uebergabe ueber data-sidebar-provider betrifft nur ctrl+b fuer diesen
Katalogeintrag. Andere Katalogbefehle und der Legacy-Fall ohne Provider
bleiben erhalten; kein pauschaler Umbau konfigurierbarer Tastenkombinationen.
Beide Zustaendigkeiten sind mit dem echten alten Service integriert getestet.

Der Sidebar-Befehl respektiert bereits behandelte Events, Modifikatoren,
Wiederholung/IME sowie Eingaben, Auswahlfelder und Rich-Text. Fremde Dialoge,
Bestätigungen und Menues lassen die Hintergrundnavigation unveraendert.
Das eigene mobile Navigationsfenster darf sich weiterhin per Strg/Cmd+B
schliessen. Alt+2 fokussiert bei verborgenem Offcanvas-/Handymenue den
sichtbaren Menueknopf, ohne ungefragt zu oeffnen oder ein unsichtbares Ziel
zu fokussieren. Sichtbare eingeklappte Symbolleisten bleiben erreichbar;
nativer tabindex des Menueknopfs wird nicht ueberschrieben.

Die mobile Menueflaeche ist jetzt deckend, nicht mehr als durchscheinendes
Glaspanel ueber Projekttexten. Beim Oeffnen wird die aktuelle Abteilung,
ersatzweise der erste Navigationslink fokussiert, nicht Abmelden. Der
gewaehlte Eintrag wird bei Bedarf in den sichtbaren Scrollbereich gebracht.
Auf dem Handy ohnehin ausgeblendete Hover-Tooltips werden nicht mehr
aufgebaut; vorhandene sichtbare Menuebeschriftungen bleiben unveraendert.

51 direkte Faelle in den vorhandenen Suiten (28 Arbeitsbereich-UI und 23
Accessibility-Service). Vor der ersten Korrektur 25 von 46 Faellen rot
reproduziert; spaeter eigener roter Integrationsfall fuer den alten
Shortcut-Katalog und zwei fuer eingeklappte/geschlossene Navigation.
Der mobile Flaechen-/Startfokusfall wurde vor der Sichtkorrektur ebenfalls
rot gesehen. Keine neue Pflichtsuite, kein neuer Produktpfad oder breitere
Ausnahme: weiter 135 Quellen / 93 Evidenzsuiten, Closure 398 und 176 Pflicht-
gegenueber 80 separat gehaltenen Legacy-Suiten.

Zehn gezielte Chromium-Faelle pruefen den letzten Produktstand. Vier neue
Breiten 1280/900/390/320 px in Hell/Dunkel, eindeutigen aktuellen Bereich,
fehlende Unterstreichung, Schriftgewicht, vollstaendig sichtbares Menue,
mobile Flaechendeckung und korrekten Startfokus, echten Seitenwechsel sowie
Strg+B beim Schreiben und Alt+2 bei geschlossener Navigation. Die vorherigen
sechs Fokus-/Hauptinhalt-Proben bleiben darin enthalten. Acht finale
Navigations-Screenshots visuell kontrolliert. Dies ist keine physische
Handy-/Touch- oder neue gepackte Windows-Abnahme und kein WCAG-Zertifikat.

Transparenter Nachlauf: Die erste neue Browserauswahl verwendete einen nur
von Testing Library unterstuetzten current-Filter. Die Browserprobe prueft
jetzt strikt a[aria-current=page]; keine Statusassertion entfaellt. Danach
wurde der echte alte Strg+B-Konflikt sichtbar und als Produktfehler behoben.
Fuer mobile Enter-Animationen wartet die Probe auf die vollstaendige Lage
im Viewport statt bloss auf sichtbar; keine feste Wartezeit und keine
groessere Clipping-Toleranz. Ein alter eigener Jest-Lauf mit unnoetigen
mobilen Hover-Tooltips wurde gezielt beendet, nicht als gruen gewertet.
Danach alle 51 direkten Faelle mit sichtbarer Beschriftung ohne versteckte
Tooltip-Zusatzbeschreibung bestanden. Keine Testfrist erhoeht.

Nur synthetische lokale Testprofile, keine echten Firmendaten veraendert.
Keine Backend-/Schema-/Preis-/PDF-/Steueraenderung, kein neuer normaler
Installer, Commit/Push, Deployment oder bezahlter Dienst.

Finaler Pruefstand nach der mobilen Sichtkorrektur: alle 176 Pflichtsuiten /
2.177 Tests im normalen Runner mit zwei Workern bestanden (151,412 s), keine
ausgelassen. Der fruehere ebenfalls gruene Lauf vor dem mobilen Nachlauf
ersetzt diese letzte Abnahme nicht. Alle zehn gezielten Chromium-Faelle
mit identischen letzten Produktquellen gruen (24,2 s); 51 direkte Faelle
nach Tooltip-/Startfokuskorrektur separat gruen. Finale acht Navigations-
Screenshots in Hell/Dunkel visuell geprueft. Typecheck, normaler/gezielter
Lint, 26 Gate-Selbsttests, Inventar, Desktop-Routengrenze, Closure, beide
Diffs, Release-Dokumentation und Artefakthygiene gruen. Die vier normalen
Release-Dateien SHA256-identisch. Keine Produktquelle seit der letzten
Browserprobe geaendert; kein gepackter Windows-/Release-Nachweis daraus.

## Gemeinsame Listenleiste: Nachlauf vom 19.10.2026

Die vorhandene EntityWorkspaceToolbar der lokalen Module Projekte, Angebote,
Rechnungen, Kalender, Kunden und Dokumente trennt jetzt den Bereich Neuer
Eintrag von Suchen & filtern mit nativen fieldset/legend-Gruppen. Sichtbare,
mit eindeutigen useId-Feldern verbundene Beschriftungen bleiben auch nach
der Eingabe erhalten. Die bisherigen kontextbezogenen Namen und Aktionen
bleiben erhalten. Es gibt keine neue Kunden-/Rechnungs-/Projektlogik und
keine Erweiterung des zentralen API-Funktionsumfangs.

Anordnung mit intrinsischem Flex-/Grid-Umbruch statt fester Bildschirm-
Spalten: Suchfeld volle Gruppenbreite, Status und Sortieren nebeneinander,
wenn der tatsaechlich verfuegbare Platz reicht. Auswahlfelder und Aktionen
mindestens 44 px hoch, Aktionsbeschriftungen duerfen mehrzeilig wachsen.
Datei importieren/verlinken bleiben getrennte sekundaere Aktionen. Die
vorhandene Kundenauswahl bleibt sichtbar und wird nicht umgangen.

Leere/whitespace-Titel oder canSubmit=false deaktivieren die Anlage auch
per Enter. Normales Enter wird einmal behandelt; IME/Keycode 229, Repeat,
Modifikatoren und bereits behandelte Events loesen keine Anlage aus.
Alle Toolbar-Buttons sind explizit type=button. Filter und Sortierung
veraendern den Entwurf nicht; Filter loeschen setzt weiterhin nur Suche
und Status zurueck, nicht die gewaehlte Sortierung. Kein neuer dauerhafter
Entwurfsspeicher aus dieser UI-Aenderung.

15 neue Faelle in der vorhandenen workspace-ui-Suite (insgesamt 43), davon
14 vor der Umsetzung rot reproduziert. Die erste Gesamtprobe war wegen
des vorhandenen Verbots der generischen Beschriftung Neu anlegen rot
(175 Suiten / 2.191 Tests bestanden, ein Fall fehlgeschlagen). Die neue
Gruppenueberschrift wurde zu Neuer Eintrag korrigiert; Copy-Gate unveraendert.
Diese Zwischenprobe ist keine bestandene Gesamtabnahme.

Vier neue Browserfaelle pruefen echte Anlage, IME, Suche, Zuruecksetzen,
Sortieren und Neuladen bei 1280/900/390/320 px; auf dem breiten Monitor
zusaetzlich dieselbe Leiste bei 280/520/960 px Kartenbreite. Ein weiterer
Fall prueft alle sechs Module einschliesslich der unveraenderten Pflicht-
Kundenauswahl fuer Projekte/Angebote/Rechnungen. Die ersten zwei Browser-
Fehler entstanden durch Seitenwechsel vor dem Login-Abschluss; die Probe
wartet nun auf die tatsaechliche Dashboard-Route, ohne feste Wartezeit oder
erhoehte Testfrist. Dunkle Screenshots warten auf die finalen Theme-Farben,
nicht auf einen beliebigen Zwischenframe einer Farbtransition.
Die erste Sechs-Modul-Probe nahm leere Felder nach jedem Routenwechsel an;
die vorhandene EntityPage behaelt lokale In-Memory-Felder teilweise bei.
Die Probe setzt Titel und Pflicht-Kundenauswahl deshalb explizit leer,
bevor sie die vorhandenen Sperren prueft. Keine neue Speicher-/Loesch-
regel fuer Entwuerfe beim Seitenwechsel aus dieser Aenderung.

Weiter 135 Produktquellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht-
und 80 separate Legacy-Suiten. Keine neue Datei oder Gate-Ausnahme.
Nur isolierte synthetische lokale Browserprofile; keine echten Firmen-
daten oder externen Dienste veraendert. Kein Schema-/Server-/Preis-/PDF-
Umbau, kein normaler Installer-Build, Commit/Push oder Deployment. Dies
ist keine physische Handy-/Touch- oder gepackte Windows-Abnahme.

Finale Browserfassung: 15 von 15 Chromium-Faellen gruen (36,8 s), darunter
die zehn bisherigen Navigations-/Tastaturproben. Alle neun neuen finalen
Listenleisten-Screenshots visuell kontrolliert (vier Breiten Hell/Dunkel
plus 280-px-Karte auf breitem Monitor). Bei der Sichtkorrektur wurde die
Suche aus dem Auswahl-Grid genommen: Status und Sortieren fuellen bei
gemeinsamer Zeile die gesamte Breite, keine vom Vollbreiten-Suchfeld
kuenstlich belegte dritte Rasterspalte. Diese rechte Ausrichtung wird in
der Browserprobe ebenfalls gemessen. Typecheck und gezielter Lint gruen.
Ein zuvor gruener Gesamt-/Browserlauf ersetzt die letzte Gesamtprobe
nach dieser kleinen Sichtkorrektur nicht.

Finale Gesamtabnahme nach der Sichtkorrektur: alle 176 Pflichtsuiten /
2.192 Tests bestanden (162,025 s, zwei Worker), keine ausgelassen. Darin
43 Arbeitsbereich-UI-Faelle einschliesslich der 15 neuen Toolbar-Proben.
Die 15 gezielten Browserfaelle mit denselben letzten Produktquellen
bestanden (36,8 s); neun neue finale Screenshots visuell geprueft.
Typecheck, normaler/gezielter Lint, 26 Gate-Selbsttests, Inventar,
Desktop-Routengrenze, Import-Closure, Diffs, Release-Dokumentation und
Artefakthygiene gruen. Die vier normalen Release-Dateien weiterhin
SHA256-identisch. Kein neuer Installer, gepackter Windows-Lauf oder Release.

## Seitenkoepfe und lange Aktionen: Nachlauf vom 19.10.2026

PageHeaderCard hat jetzt eine mit der sichtbaren Ueberschrift benannte
Region und eine eigene benannte Aktionsgruppe. useId verhindert doppelte
Heading-IDs bei mehreren Instanzen; ReactNode-/Rich-Text-Titel bleiben
moeglich. Ohne Aktionen entsteht keine leere Gruppe. Bestehende Varianten,
Reihenfolge, Caller-Klassen, hrefs, Handler sowie Lade-/Sperrzustaende
bleiben erhalten. Keine neue Auswahl von Haupt-/Nebenaktionen durch die
Komponente und kein Umbau fachlicher Funktionen.

Der CSS-Bereich page-header-actions erfasst native Buttons und vorhandene
Button-Steuerlinks auch in Wrappern: automatische Hoehe, mindestens 44 px,
begrenzte Breite und Umbruch auch langer einzelner Woerter. Symbolbuttons
behalten ihre quadratische Flaeche. Portallierte Menues und normale Buttons
ausserhalb des Kopfes werden nicht von dieser Groessenregel erfasst.
Ueberschrift/Beschreibung koennen ebenfalls lange Firmen-/Projektnamen
oder Adressen umbrechen. Der separate lokale Page-Kopf bekommt passende
min-width-/Umbruchgrenzen, ohne Layouts oder Aktionen neu zusammenzulegen.

Die bestehende Quarantaene von page-patterns in den zentralen Kompatibilitaets-
ansichten bleibt unveraendert. Insbesondere wurde PageHeaderCard nicht
zusaetzlich in die lokale Shell importiert oder eine Route freigeschaltet.
API-/Firmen-/Berechtigungsgrenzen sind unveraendert.

Sechs neue direkte Faelle in workspace-ui (jetzt 49), alle vor Umsetzung
rot reproduziert. Zusammen mit 16 bestehenden zentralen Firmendaten-
Faellen 65 direkte Tests gruen. Ein erster synthetischer Pointer-Open-
Versuch erreichte das Menue in JSDOM nicht; der Portalscope-Fall rendert
jetzt ein echtes geoeffnetes, nicht modales Radix-Menue mit explizit
unterdruecktem Auto-Fokus. Er prueft die CSS-/DOM-Grenze, nicht eine neue
Tastatur- oder Fensterfreigabe. Bestehende Tastatur-/Dialogtests bleiben.

Vier neue Chromium-Faelle pruefen bei 1280/900/390/320 px den echten lokalen
Seitenkopf mit langen Texten. Fuer gemeinsame Header-Aktionen wird die
echte Komponente mit derselben App-CSS separat im isolierten Testprofil
gemountet: normale/verschachtelte Buttons, Steuerlink, Ladestatus,
deaktivierte Aktion und Symbolbutton. Bei breitem Viewport zusaetzlich
280/520/960 px Container; Dunkelmodus mit 24-px-Rootschrift als Belastung.
Das ist eine Komponenten-Darstellungsprobe, kein zentraler API-/Login-
End-to-End-Nachweis und kein physischer Zoom-/Handy-/Windows-Pakettest.

Die Testmontage verwendet die tatsaechlich von Vite gelieferten Modul-
Importpfade, keine neue Produkt-Testseite oder ratenbasierte Paket-URL.
Erste Proben scheiterten an den CommonJS-Default-Exports von React/DOM und
einem nach Textaenderung nicht mehr passenden Namens-Locator. Die Probe
verwendet nun die beobachtete Default-Interop sowie eine stabile lokale
DOM-Markierung mit ausdruecklicher Zwei-Text-Assertion; keine Assertions
entfernt und keine Frist vergroessert. Keine dieser roten Zwischenproben
ist eine bestandene Browserabnahme.

Weiter 135 Produktquellen / 93 Evidenzsuiten, Closure 398 und 176 Pflicht-
gegenueber 80 separaten Legacy-Suiten; keine neue Datei oder Gate-Ausnahme.
Nur synthetische lokale Testprofile, keine echten Firmendaten veraendert.
Keine Server-/Schema-/Preis-/Steuer-/PDF-Aenderung und keine Veroeffentlichung.

Finale Abnahme: alle 176 Pflichtsuiten / 2.198 Tests im normalen Runner
mit zwei Workern bestanden (174,088 s), keine ausgelassen. 19 gezielte
Chromium-Faelle mit identischen letzten Produktquellen gruen (45,4 s);
darunter die 15 bisherigen Navigations-/Listen-/Tastaturproben. Alle zehn
neuen finalen Seitenkopf-Screenshots visuell geprueft. Typecheck, normaler
und gezielter Lint, 26 Gate-Selbsttests, Inventar, Desktop-Routengrenze,
Closure, Diffs, Release-Dokumentation und Artefakthygiene gruen. Die vier
normalen Release-Dateien SHA256-identisch; kein neuer Windows-Paketlauf,
Commit/Push, Deployment, bezahlter Dienst oder Freigabenachweis.

## Auswahlfelder und Fensterebenen: Nachlauf vom 19.10.2026

Der gemeinsame Radix-Select folgt wie das vorhandene Dropdown-Menue der
naechsten DialogLayerContext-Ebene mit owner+1. Der bisher feste z-[120]
bleibt nur der Standalone-Fallback; explizite Caller-Styles haben weiterhin
Vorrang. Keine globale Maximalebene und kein Wechsel zum gerade aktiven
fremden Fenster. Portal, Ref, position, Root-Callbacks und Disabled-Semantik
bleiben erhalten. Diese Aenderung betrifft keine nativen select-Felder.

SelectTrigger darf mit langen ausgewaehlten Texten wachsen, ohne line-clamp;
Mindesthoehen sm/default/lg bleiben 36/44/48 px. Auswahlpfeil schrumpft nicht,
Platzhalter ist klarer und der Fokusrahmen folgt focus-visible. Optionen
haben mindestens 44 px Hoehe und koennen lange Woerter umbrechen, ebenso
Gruppenlabels. Das Popup begrenzt Breite/hoehe am Viewport bzw. verfuegbaren
Popper-Platz; der Viewport erzwingt nicht mehr die Trigger-Hoehe/-Mindestbreite.
Scroll-, Auswahl- und Fokuslogik bleiben bei Radix; die unten dokumentierte
Escape-Ergaenzung aendert keine Tab-Falle oder Pfeiltastensteuerung.

Zunaechst sieben neue direkte Faelle in workspace-ui (49 auf 56); der erste Lauf vor
Korrektur hatte fuenf rote und 51 gruene Faelle. Eine separate 7-Fall-
Diagnose mit Namensfilter ist keine vollstaendige Pflichtabnahme (49 dort
nicht ausgefuehrt). Der Select-Testblock steuert Radix-Timer gezielt und
raeumt Portale vor Timer-Rueckgabe ab. Ref-/Layer-/CSS-Proben verwenden
die tatsaechlichen DOM-Knoten mit expliziten Existenz-/Anzahlpruefungen;
die Browserproben pruefen echte Rollen und Tastaturbedienung. Kein Mock-
Select und keine erhoehte Testfrist.

Fuenf Browserproben rendern die echten Komponenten mit App-CSS in einem
echten modalen Dialog unter dem Dialogmanager: 1280/900/390/320 px im
Popper-Modus sowie 390 px item-aligned. Geprueft werden Ebenenzuordnung,
ausgelassenes Disabled-Element, Auswahl/Enter, Escape ohne Fensterschluss,
Fokus-Rueckgabe, langer ausgewaehlter Text, letzte Listenposition per Maus,
Home-Navigation, Viewport-Grenzen und Dunkelmodus mit 24-px-Rootschrift.
Dies ist eine isolierte UI-Integration ohne Server-/Firmen-/Login-Nachweis.

Die ersten fuenf Browserfaelle waren wegen eines Test-Locators rot: Radix
blendet den Hintergrunddialog waehrend einer portallierten Auswahl aus
dem Accessibility-Baum aus. Die Probe prueft zuerst den korrekt benannten
Dialog und behaelt fuer Ebenenvergleiche dann dessen stabile DOM-Identitaet.
Keine Ebenen-/Fokus-/Rollenassertion entfernt, kein Timeout vergroessert.

Die mobile Browserprobe fand anschliessend einen echten Escape-Fehler:
kurz nach dem Oeffnen konnte noch der Capture-Listener des Dialogs greifen,
bevor Radix seine Ebenen-Listener in passiven Effekten umgestellt hatte.
Eine wiederholte Probe bestaetigte den Fensterschluss bei noch vorhandener
Liste. Ein weiterer direkter Regressionstest war vor Korrektur ebenfalls
rot: ein nachrangiger Dokument-Listener erhielt dasselbe Escape.

Der Select-Root bewahrt nun kontrollierte/unkontrollierte Open-Semantik in
einem lokalen Context. Nur solange eine Auswahl offen ist, installiert
SelectContent in einem Layout-Effekt einen Capture-Handler. Er behandelt
ausschliesslich Escape aus seiner eigenen verbundenen Popup-DOM-Flaeche,
ruft den Caller-Hook auf, respektiert dessen preventDefault und stoppt
die Weitergabe zum Hintergrunddialog. Bei erlaubtem Abbruch wird nur diese
Auswahl geschlossen. Cleanup beim Schliessen/Unmount; keine neue Tab-Falle,
keine pauschale Escape-Steuerung fremder Fenster. Andere Tasten bleiben bei
Radix. Damit jetzt acht neue direkte Faelle / 57 Arbeitsbereich-UI-Faelle.

Die erste zehnfache Browserwiederholung nach Escape-Korrektur hatte keinen
weiteren Fensterschluss, aber zwei rote Hoehenmessungen mit Float-Werten
43,99998 statt 44. Die Probe prueft jetzt offsetHeight und berechnete
Mindesthoehe jeweils mindestens 44 CSS-Pixel, nicht eine groessere Toleranz.
Die Popup-/Viewport-Grenzpruefungen bleiben unveraendert.

Nach Korrektur alle fuenf Browserfaelle jeweils zweimal bestanden (10/10,
42,4 s), einschliesslich Escape in beiden Positionierungsarten. Der direkte
Escape-Regressionstest mit Caller-Veto ebenfalls gruen. Diese Einzel-/
Wiederholungsdiagnosen ersetzen den abschliessenden ungefilterten Pflichtlauf
und die gemeinsame Browserprobe mit den bisherigen UI-Faellen nicht.

Einzelne bewusst gepruefte bestehende Quelle select.tsx zur Basisliste des
Changeset-Checkers und zur zugehoerigen Commit-Gruppierung hinzugefuegt;
keine UI-Glob-Ausnahme. Weiter 135 gruppierte Produktquellen / 93 Evidenz-
suiten, Closure 398, 176 Pflicht- und 80 separate Legacy-Suiten. Keine neue
Datei, Route, Abhaengigkeit oder zentrale Kompatibilitaetsfreigabe. Nur
synthetische lokale Profile; keine echten Firmen- oder Backenddaten
veraendert. Keine Preis-/Steuer-/PDF-/Schemaaenderung und kein Release.

Finale gemeinsame Browserprobe: alle 24 Faelle mit letzter Produktquelle
bestanden (55,7 s), darunter die 19 bisherigen UI-Faelle. Alle zehn neuen
finalen Auswahl-Screenshots visuell kontrolliert: vier Popper-Breiten und
item-aligned, jeweils Hell/Dunkel mit vergroesserter Schrift. Bei wenig
Hoehe wird erwartungsgemaess gescrollt, nicht ueber den Viewport gewachsen.
Typecheck, normaler/gezielter Lint, 26 Gate-Selbsttests, Inventar, Desktop-
Routengrenze, Closure, Diffs, Release-Dokumentation und Artefakthygiene gruen.
Die vier normalen Release-Dateien SHA256-identisch. Kein neuer Windows-
Paketlauf, Commit/Push, Deployment oder bezahlter Dienst.

Finale Gesamtabnahme der Auswahlfelder: alle 176 Pflichtsuiten / 2.206
Tests bestanden (243,695 s, zwei Worker), keine ausgelassen. Darin alle
57 Arbeitsbereich-UI-Faelle mit acht neuen Select-Regressionsfaellen.
24 gemeinsame Browserfaelle gruen (55,7 s), zusaetzlich 10/10 Wiederholungen
der fuenf Auswahlfaelle (42,4 s). Zehn finale neue Screenshots visuell
kontrolliert. Seit der finalen Browserprobe keine Produktquelle geaendert.
Dies ist weiterhin keine Freigabe fuer physische Geraete, einen neuen
Windows-Installer oder die gesamte Marktreife.

## Kompakte Popups: Nachlauf vom 20.10.2026

Die gemeinsame Popover-Quelle folgt jetzt ueber DialogLayerContext ihrem
eigenen Fenster (Ebene + 1), mit explizit ueberschreibbarem Caller-Style
und eigenstaendigem Fallback. Keine globale Zuordnung zum zufaellig
aktiven Fenster. Breite und Hoehe werden durch Viewport und die von Radix
ermittelte verfuegbare Flaeche begrenzt; langer Inhalt bleibt scrollbar,
auch horizontal fuer einen vergroesserten Kalender. Lange normale Texte
duerfen umbrechen. Standard-Kollisionsabstand acht Pixel; bestehende
Ausrichtung, Caller-Abstaende, Klassen, Refs und Modalitaet bleiben nutzbar.

Die Browserprobe reproduzierte beim schnellen Wiedereroeffnen einen
echten Escape-Fehler: das Hintergrundfenster konnte mitgeschlossen werden.
Der Root bewahrt nun kontrollierten/unkontrollierten Open-Zustand in einem
lokalen Context. Ein Layout-Effekt behandelt nur Escape aus der verbundenen
DOM-Flaeche dieses offenen Popups vor einem noch vorhandenen nachrangigen
Dokument-Listener. Caller-Hook und dessen preventDefault bleiben wirksam.
Keine eigene Tab-Falle oder pauschale Behandlung fremder Fenster; Radix
behaelt Fokus-Rueckgabe, Ausseninteraktion und sonstige Tasten. Cleanup bei
Schliessen/Unmount. Sechs neue direkte Faelle pruefen Ebene, Caller-Optionen,
begrenzte Portalstruktur, native Modal-/Nichtmodal-Bedienung sowie den
nachrangigen Escape-Listener einschliesslich Caller-Veto und anderer Taste.

Die erste gefilterte Einzeldiagnose war erwartungsgemaess mit drei roten
Layout-/Ebenenfaellen und zwei gruenen nativen Bedienfaellen abgeschlossen
(226,951 s); 57 andere Faelle ausgeschlossen, kein Gesamtnachweis daraus.
Die erste Browserinitialisierung wurde durch eine kalte Vite-Abhaengigkeits-
optimierung neu geladen. Nur dieser konkrete Bootstrap-/Navigationsfehler
darf die Probe einmal neu aufbauen, keine fachliche Assertion oder normale
Runtime-Stoerung. Die naechste Probe wies Ebene 50 statt 201 tatsaechlich nach.

Nach Ebenenkorrektur zeigten vier von fuenf Browserfaellen den echten
Escape-Fensterschluss; der andere fand einen falschen Test-Locator: der
echte Calendar stellt Tage als gridcell bereit, nicht als button. Nach
Escape-Korrektur bestand der modale Fall; vier Nichtmodal-Proben klickten
auf ein durch das korrekt nach oben geklappte Popup verdecktes Eingabefeld.
Die Aussenklickprobe verwendet jetzt das sichtbare Ergebnis unterhalb des
Ausloesers, ohne force-Klick oder erhoehte Frist. Keine Ebenen-/Fokus-/
Viewport-Assertion entfernt. Danach alle fuenf Faelle bestanden (29,1 s).

Die isolierte Browserintegration verwendet echte Popover-, DialogFrame-,
Input-, Textarea- und Calendar-Quellen mit App-CSS. Vier Breiten von 320 bis
1280 Pixeln sowie ein zusaetzlicher modaler 390-Pixel-Fall. Wiederholtes
Escape, Fokus-Rueckgabe, nativer Tab-Umlauf im modalen Popup, Aussenklick im
nichtmodalen Popup, Datumswahl, grosse Schrift im Dunkelmodus und Verkleinern
auf 320 x 480 bei offenem Popup; letzte Aktion und vergroesserter Kalender
bleiben durch Scrollen erreichbar. Der Notiztext bleibt im Zustand der
Probe erhalten, kein daraus abgeleiteter neuer produktiver Autosave- oder
Neustartnachweis. Keine echte Firma, Anmeldung oder API durch diese Probe.

popover.tsx ist als bewusst gepruefte exakte Basisdatei im Changeset und
in der Commit-Gruppierung ergaenzt, keine UI-Glob-Ausnahme. Weiter 135
gruppierte Produktquellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- und
80 separate Legacy-Suiten. Keine neue Route, Abhaengigkeit, Datenmigration,
Steuer-/Preis-/PDF-Aenderung oder Lockerung zentraler Routengrenzen. Die
Kalender-Komponente und ihre bisherige Standard-Lokalisierung bleiben
unveraendert und sind kein hiermit erteilter umfassender UI-Freigabenachweis.

Direkter ungefilterter Arbeitsbereich-UI-Lauf: alle 63 Faelle bestanden
(411,429 s), darunter die sechs neuen Popup-Faelle. Finale gemeinsame
Chromium-Probe: alle 29 Faelle bestanden (69,703 s), keine Wiederholung
oder Auslassung im Lauf; einschliesslich der 24 bisherigen UI-Faelle.
Alle zehn neuen finalen Popup-Screenshots visuell geprueft; acht verschiedene
Bildinhalte, weil Modal-/Nichtmodal-Paare bei gleicher Breite gleich aussehen.
Normale Release-Dateien SHA256-identisch. Keine neue Windows-Paketpruefung,
kein Commit/Push, Deployment, bezahlter Dienst oder Veroeffentlichung.

Typecheck, normaler und gezielter Lint, 26 Gate-Selbsttests, Inventar,
Desktop-Routengrenze, Closure, Changeset-Diff, Git-Diff, zehn Release-
Dokumentations-Selbsttests und Artefakthygiene ebenfalls gruen. Die
Release-Dokumentationspruefung bestaetigt nur die vorhandenen unveraenderten
Dateien, weiterhin keine neue QA-Freigabe des Windows-Pakets.

Finale Gesamtabnahme dieses Nachlaufs: alle 176 Pflichtsuiten / 2.212 Tests
im normalen Runner mit zwei Workern bestanden (388,833 s), keine ausgelassen.
Darin alle 63 Arbeitsbereich-UI-Faelle mit sechs neuen Popup-Regressionsfaellen.
29 gemeinsame Browserfaelle gruen (69,703 s); seit deren Abschluss keine
Produktquelle mehr geaendert. Die zehn neuen finalen Screenshots sind visuell
geprueft. Weiter kein Nachweis fuer reale Mobilgeraete, einen frisch gebauten
Windows-Installer, produktive API-Ablaufe oder die gesamte Marktreife.

## Native Belegeingaben: Nachlauf vom 20.10.2026

Die aktive Beta verwendet native Datumsfelder, unter anderem fuer Angebots-
konditionen, Rechnungsdaten und Projekttermine. Der separate Calendar wird
im Produktcode nur von gesperrten Altansichten importiert. Deshalb hier
keine Kalender-Migration oder Freigabe einer Altansicht, sondern Verbesserung
der tatsaechlich genutzten Input-/Textarea-Basis und Angebotskonditionen.
Die Sprache des nativen Kalenderfensters bleibt browser-/betriebssystem-
abhaengig; HTML bleibt deutsch. Kein eigener Kalender-Popup-Normnachweis.

Die erste Schriftprobe im Browser war vor Korrektur rot: 16 Pixel trotz
24-Pixel-Rootschrift. Ursache war die globale !important-Regel in index.html
fuer praktisch alle WebKit-basierten Browser. Der Mindestschutz gilt nun nur
bei kleinen Touch-Ansichten mit grobem Primaerzeiger und verwendet
max(1rem, 16px). Damit werden groessere Benutzerschriften nicht eingefroren;
Desktop-Groessen kommen wieder aus den Varianten/Klassen. Kein Eingriff in
den Desktop-Startbildschirm oder dessen gesonderte Hintergrundregeln.

Input hat flexible Hoehe mit bisherigen Groessen als Mindesthoehen und
sichere Breiten. Input-/Textarea-Standardtext ist 1rem, Platzhalter verwenden
den vollen bestehenden Text-Token statt zusaetzlicher 70-Prozent-Abschwaechung.
Textarea bleibt vertikal vergroesserbar und laesst lange Tokens umbrechen.
Native Bedienelemente erhalten explizit zum Hell-/Dunkelmodus passendes
color-scheme. Die Sichtpruefung hatte zuvor ein schwarzes, schwer erkennbares
Kalendersymbol auf dunkler Flaeche gefunden; danach helles Symbol. Caller-
Klassen, Refs, Werte, Input-Modi, Required-/Min-/Max-/Readonly-/Disabled-
Semantik bleiben erhalten. Keine neue Datums-/Preis-/Steuerberechnung.

Angebotskonditionen haben sichtbare, zugeordnete Labels mit stabilen useId-
Kennungen, Fieldset/Legend und zugehoerigem Hinweis-/Caller-Fehlerbezug.
Die sichtbare kurze Ueberschrift lautet Konditionen; der zugaengliche
Gruppenname bleibt Angebotskonditionen. Das intrinsische auto-fit-Raster
richtet sich nach dem verfuegbaren Platz statt einem md-Viewport-Breakpoint.
Auch ein schmales Arbeitsfenster auf grossem Bildschirm stapelt die Felder.
String-Werte, Feldnamen und onChange-Vertraege bleiben unveraendert,
einschliesslich Komma-Rabattwerten. Keine Aenderung fachlicher Freigaben.

Zwoelf neue direkte Faelle: drei Input- und drei Textarea-Groessen, native
Attribute/Ref/Callback, sichtbare Konditionslabels und Raster, drei exakte
Feld-Callbacks sowie getrennte IDs/Hinweise und Fehleransage. Die erste
gefilterte Diagnose war mit acht roten und vier gruenen Faellen abgeschlossen
(7,660 s), 63 andere Faelle ausgeschlossen. Nach Korrektur alle zwoelf gruen;
die letzte gezielte Nachpruefung nach Ueberschriftenkuerzung dauerte 7,514 s.
Das sind Diagnosen, kein Ersatz fuer den normalen Pflicht-Gesamtlauf.

Fuenf neue Browserfaelle rendern echte QuoteConditionsEditFields, Input und
Textarea in einem echten schmalen DialogFrame, mit App-CSS und synthetischem
Profil. Vier Viewport-Breiten 320 bis 1280 sowie eine Touch-Emulation.
Native ISO-Werte und Komma-Strings, Required-/Datumsgrenzen, Readonly/Disabled,
24-Pixel-Schrift, native Farbschemata und Verkleinern auf 320 x 480 geprueft.
Touch prueft zusaetzlich die 16-Pixel-Untergrenze bei 12-Pixel-Rootschrift.
Die erste Browserdiagnose zeigte das noch fehlende Fieldset, die naechste
den wirklichen 16-statt-24-Pixel-Fehler. Nach Korrektur 5/5, dann 34 gemeinsame
Faelle und 5/5 erweiterte Wiederholungsproben (18,861 s) gruen. Sichtpruefung
fand anschliessend einen unschoenen Ein-Buchstaben-Umbruch der langen
Ueberschrift bei 320 Pixeln; die sichtbare Kurzform beseitigt ihn.

Der dabei bereits angefangene Pflichtlauf wurde ausschliesslich an seinem
eindeutig geprueften eigenen Prozessbaum beendet (PID 7760, Start 21:48:15),
nicht als bestanden gewertet und fuer die letzte Produktquelle neu gestartet.
Keine fremden Prozesse beendet. Browserpruefungen ebenfalls fuer den letzten
Stand neu gestartet; keine Testfrist oder Geometrie-Toleranz aufgeweicht.

Input und Textarea als zwei bewusst gepruefte exakte Basisdateien in
Changeset und Commit-Gruppierung aufgenommen. Weiter 135 gruppierte
Produktquellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- und 80 separate
Legacy-Suiten. Keine neue Datei, Route, Abhaengigkeit oder breitere Ausnahme.
Keine echten Firmen-/Serverdaten geaendert, kein neuer Windows-Paketlauf,
Commit/Push, Deployment, bezahlter Dienst oder Veroeffentlichung.

Finale gemeinsame Chromium-Probe fuer die letzte Produktquelle: alle 34
Faelle bestanden (81,598 s), keine Wiederholung/Auslassung im Lauf. Darin
die 29 bisherigen UI-Faelle sowie alle fuenf neuen Eingabeproben einschliesslich
der zusaetzlichen Touch-Mindestschriftpruefung. Alle zehn neuen finalen
Eingabe-Screenshots visuell kontrolliert: Hell/Dunkel, vier Breiten und Touch.
Die Kurzueberschrift und das helle Kalendersymbol sind darin bestaetigt.
Typecheck, normaler/gezielter Lint, 26 Gate-Selbsttests, Inventar, Desktop-
Routengrenze, Closure, Diffs, zehn Release-Dokumentations-Selbsttests und
Artefakthygiene gruen. Vier normale Release-Dateien SHA256-identisch;
weiter keine neue Windows-Paket-QA oder Freigabe zur Veroeffentlichung.

Abschliessender normaler Pflichtlauf fuer die letzte Produktquelle: alle
176 Suiten / 2.224 Tests bestanden (390,626 s, zwei Worker), keine ausgelassen.
Darin alle 75 Arbeitsbereich-UI-Faelle mit den zwoelf neuen Formularfaellen.
34 gemeinsame Chromium-Faelle gruen (81,598 s), zehn neue finale Screenshots
visuell kontrolliert. Seit diesen abschliessenden Pruefungen keine weitere
Produktquelle geaendert. Weiter keine physische Mobil-/Windows-Paket-QA,
keine produktive API-Abnahme, Steuer-/Normzertifizierung oder Marktreife-
Freigabe. Der zuvor beendete unvollstaendige Lauf wird nicht mitgezaehlt.

## Rechnungsangaben und Feldgruppen: Nachlauf vom 20.10.2026

InvoiceRequiredEditFields verwendet fuer seine bestehenden 29 Felder nun
vier benannte Gruppen: Aussteller, Empfaenger, Rechnungsdaten sowie Leistung
und Steuern. Feldbeschriftungen bleiben auch bei ausgefuellten Werten
sichtbar. Kurze sichtbare Beschriftungen sind Bestandteil des unveraenderten
vollstaendigen zugaenglichen Feldnamens. Das intrinsische auto-fit-Raster
folgt der verfuegbaren Formularbreite statt nur einem Viewport-Breakpoint;
Beschreibung und Reverse-Charge-Hinweis bleiben ueber die volle Breite.

Alle 29 Feldschluessel, String-Werte, onChange-Vertraege, Platzhalter,
Datums-/Telefon-Typen, Laenderlaengen, Eingabemodi und Textarea-Zeilen bleiben
erhalten. Implizite Labels ordnen genau ein Eingabefeld zu, ohne neue
Control-IDs, Namen oder Autosave-Schluessel einzufuehren. Der bisherige
stabile Draft-Capture-Vertrag dieser Komponente wird nicht erweitert.
useId betrifft ausschliesslich Hinweis-/Fehlertexte; die Fehlerkennung des
Aufrufers bleibt erhalten, ohne sie wird eine lokale Kennung verwendet.
Keine neue Entwurfssicherung oder fachliche Freigabe wird daraus abgeleitet.

33 neue direkte Faelle sichern die vier Gruppen, jeden einzelnen Feldwert
und Callback, sichtbare Label-Zuordnung, native Attribute, volle Langtext-
Breite, zwei unabhaengige Instanzen und getrennte Hinweis-/Fehlerbeziehungen.
Die Ausgangsdiagnose war mit allen 33 Faellen rot (8,354 s, 75 andere
ausgeschlossen). Eine erste Korrektur hatte 32 gruene und einen roten Fall:
der neue Gruppenname Rechnungsempfaenger kollidierte mit dem bisherigen
Feldnamen. Die Gruppen heissen nun eindeutig Ausstellerdaten/Empfaengerdaten;
die Feldnamen und Selektoren bleiben unveraendert. Abschliessend alle 33
gezielten Faelle gruen (7,990 s); das ist noch kein Pflicht-Gesamtnachweis.

Sechs neue Browserfaelle rendern die echte Komponente in echten DialogFrames
mit App-CSS, synthetischem Konto und vorausgefuellten Daten: breite und
schmale Fenster auf grossem Bildschirm, 900/390/320 Pixel und Touch-Emulation.
Sie pruefen alle 29 Labels, exakte Feldwerte und Callbacks nach Aenderungen,
Fokuserhalt, Fehleranzeige/-entfernung, 24-Pixel-Rootschrift im Dunkelmodus
und Verkleinern auf 320 x 480 ohne Datenverlust. Diese isolierten Proben
speichern und finalisieren keine echten Rechnungen und sind keine zentrale
API-/Konten-/Normabnahme. Der letzte gezielte Lauf bestand 6/6 (19,408 s).

Die Sichtkontrolle vor dem Pflichtlauf fand einen unguenstigen einzelnen
Endbuchstaben bei Leistungsbeschreibung; die sichtbare Kurzform Beschreibung
behebt ihn, ohne den zugaenglichen Feldnamen zu aendern. 16 statt 14 rem
Mindestspalten verbessern die Lesbarkeit breiter Formulare. Danach alle 14
neuen finalen Screenshots visuell kontrolliert: Hell/Dunkel, breit/schmal,
grosse Schrift, Datumsfelder, Langtext und Touch. Die gekuerzte gemeinsame
Fensterueberschrift bei extrem wenig Platz ist unveraendertes Dialogverhalten.

Nur eine bestehende Produktkomponente und die zwei bestehenden Testsuiten
angepasst. Die Komponente war bereits exakt im Basiskandidaten und in der
Commit-Gruppierung aufgefuehrt. Weiter 135 gruppierte Produktquellen / 93
Evidenzsuiten, Closure 398, 176 Pflicht- und 80 separate Legacy-Suiten.
Keine neue Datei, Route, Abhaengigkeit, Kandidatenausnahme, Backend-/Schema-
Aenderung oder Preis-/Steuerberechnung. Keine echten Firmen-/Serverdaten
veraendert, kein neuer Windows-Paketlauf, Commit/Push, Deployment oder Release.

Der zusaetzlich gestartete aeltere lokale Exportfall war zunaechst rot:
nach Login fing die Ersteinrichtung die Navigation zu den Einstellungen ab.
Die Probe startet nun ausdruecklich mit abgeschlossener Einrichtung und
wartet auf das Dashboard. Weitere rote Diagnosen belegten die fehlende
vorherige Pflicht-Kundenauswahl fuer Angebot/Rechnung sowie einen veralteten
Optionsnamen ohne Kundennummer. Nur die Testvorbereitung wurde an diese
bestehenden Regeln angepasst, keine Produktregel oder Assertion entfernt,
keine Testfrist erhoeht. Danach der volle lokale Exportfall gruen (17,7 s),
einschliesslich Bearbeiten/Speichern/Neuladen der echten Rechnungsangaben.
Die roten Diagnoseversuche werden nicht als erfolgreiche Laeufe gezaehlt.

Abschliessender normaler Pflichtlauf mit zwei Workern fuer die letzte
Produktquelle: alle 176 Suiten / 2.257 Tests bestanden (389,844 s), keine
ausgelassen. Darin alle 108 Arbeitsbereich-UI-Faelle einschliesslich der
33 neuen Rechnungsfaelle. Seit dem Lauf keine Produktquelle geaendert.
Weiter keine physische Mobil-/Windows-Paket-QA, zentrale API-Abnahme,
Steuer-/Normzertifizierung oder Freigabe zur Veroeffentlichung.

Auch der abschliessende gemeinsame Chromium-Lauf fuer die letzte Produkt-
und Testquelle ist gruen: alle 41 Faelle bestanden (86,366 s), keine
ausgelassenen, unerwarteten oder wiederholt erst erfolgreichen Faelle.
Darin die 34 bisherigen UI-Proben, alle sechs neuen Rechnungsproben sowie
der lokale Angebots-/Rechnungsexport. Der vorherige gemeinsame Lauf mit
40 gruenen und einem roten Alt-Exportfall ist kein voller Erfolgsnachweis.
Typecheck, normaler/gezielter Lint, 26 Gate-Selbsttests, Inventar, Desktop-
Routengrenze, Closure, Kandidatengrenze und Diffs sowie zehn Release-
Dokumentations-Selbsttests und Artefakthygiene gruen. Vier normale Release-
Dateien SHA256-identisch zum vorherigen Stand. Kein neuer Paket-/Release-
oder Marktreife-Nachweis aus diesen begrenzten UI-Pruefungen.

## Kalkulationseingaben und Positionskosten: Nachlauf vom 21.10.2026

Die Importpruefung zeigt: PositionEditDialog wird im Produktcode nur von
der alten InvoiceCreationForm importiert; QuoteItemsEditor ist im aktuellen
Produktgraphen lediglich eine Typabhaengigkeit des Vorlagenhelfers.
Keine Altansicht dafuer freigeschaltet. Angepasst wurde stattdessen der
bestehende CentralCalculationAssistant der kontrolliert zugaenglichen
zentralen Angebotsseite; keine neue lokale oder zentrale Route.

Firmenwerte und Kosten/Verkaufspreis je Position haben nun benannte
Fieldsets mit dauerhaft sichtbaren, zugeordneten Labels. Intrinsische
auto-fit-Raster ersetzen feste Spalten und 7-/6-rem-Teilfelder. Beschriftungen
verwenden text-sm statt text-xs, sichere Mindestbreiten und Platz fuer
Umbrueche. Die Positionsueberschrift erhaelt die volle Breite, Menge und
Einheit stehen neben einer klar als Ergebnis gekennzeichneten Nettosumme,
sofern der verfuegbare Platz reicht. Die Loeschaktion heisst sichtbar
Entfernen statt nur einem Kreuz; die letzte Position bleibt unloeschbar.
Anlage-/Speicherbuttons duerfen bei langen Texten wachsen. Die Summentafel
am Ende folgt ebenfalls dem verfuegbaren Platz.

Alle 13 bisherigen Feldnamen der vier Firmenwerte, vier Positionsangaben
und fuenf Kosten-/Direktpreiswerte bleiben zugaenglich erhalten. Sichtbare
Kurzformen vermeiden unnoetige Wortumbrueche und wiederholte Positionsnummern
bei den Kostenfeldern; diese bleiben im eindeutigen zugaenglichen Namen.
wbr vor dem Schraegstrich ermoeglicht sinnvolle Umbrueche, ohne Feldtext oder
gespeicherte Strings zu veraendern. Keine neuen Control-IDs, Namen oder
Autosave-Schluessel. Stringwerte, Kommaeingaben, Hoechstlaengen und bestehende
Session-Wiederherstellung unveraendert. Die Sichtkontrolle fand ausserdem
zu dunkle Warntexte im Dunkelmodus; nur deren dunkle Farbvariante aufgehellt.

Kosten-/Gewinnformeln, Rundung und Preisreferenzen, Rollen-/Kontogrenzen,
Entwurfsschluessel, API-Vertraege und Speicherschutz nicht geaendert.
Vorhandene fachliche Warnungen und das Zuruecksetzen der Pruefmarkierung
nach Eingabeaenderungen bleiben bestehen. Diese Arbeit ist keine neue
automatische Kalkulationsleistung oder Norm-/Steuerfreigabe.

16 neue direkte Faelle: intrinsische Gruppen und Label-Zuordnung, jede der
13 Eingaben mit exaktem bisherigen Feldnamen und rohem String, native
Attribute/Nettosumme/letzte-Loeschsperre sowie korrekte Zuordnung nach dem
Entfernen einer anderen Position. Die Ausgangsdiagnose war mit allen 16
Faellen rot (20,708 s, 28 bestehende Faelle ausgeschlossen). Danach alle
44 direkten Faelle gruen; auch nach der Warnfarbenkorrektur bestanden die
44 Faelle (30,220 s). Das sind gezielte Diagnosen, keine Pflicht-Gesamtabnahme.

Sechs neue Chromium-Proben verwenden den echten Assistenten, AuthProvider,
Kundenauswahl, DialogFrame, App-CSS und Entwurfshooks mit synthetischem Konto.
Breite/schmale Fenster auf grossem Bildschirm, 900/390/320 Pixel und Touch-
Emulation. Service-Leseantworten sind ausdruecklich Test-Stubs; Schreiben
wird abgefangen und HTTP-API-Zugriff gesperrt. Kein realer Mandant, Server,
Kunde oder Datensatz wird damit gelesen oder geaendert. Vorherige rote
Aufbauproben: ein zu breiter API-Pfadfilter blockierte Quellmodule; danach
verhinderte die unveraenderte CSP die lokale Port-4000-API. Keine CSP,
Umgebungsdatei oder Produkt-Netzwerkfreigabe erweitert. Die finale Probe
verwendet deshalb die vorhandenen Service-Schnittstellen mit Testdaten,
nicht einen abgeschwaechten Browser-Sicherheitsschutz.

Die Proben pruefen 13 Werte/Label-Zuordnungen und Fokuserhalt, Kundenauswahl,
bewusste Pruefung, letzte-Loeschsperre, 24-Pixel-Schrift und Verkleinern auf
320 x 480. Werte, gespeicherter Session-Entwurf und Pruefstatus bleiben bei
reinem Resize unveraendert; eine Kostenkorrektur setzt die Pruefung zurueck.
Keine zentralen Speicheraufrufe oder unerwarteten API-Anfragen. Letzter gezielter Lauf
mit finalen Kurzlabels/Umbruechen: 6/6 gruen (18,594 s). Alle 14 neuen finalen
Screenshots visuell geprueft, einschliesslich Firmenwerten, Positionskosten,
hell/dunkel, grosser Schrift und schmaler Summentafel. Keine reale Mobil-QA.

Nur die bestehende Produktkomponente und zwei bestehende Testsuiten
angepasst. Weiter 135 gruppierte Quellen / 93 Evidenzsuiten, Closure 398,
176 Pflicht- und 80 separate Legacy-Suiten. Keine neue Datei, Route,
Abhaengigkeit oder Kandidatenausnahme. Keine Backend-/Schema-Aenderung,
kein Windows-Paketlauf, Commit/Push, Deployment oder Release.

Finaler normaler Pflicht-Gesamtlauf fuer die letzte Produktquelle: alle
176 Suiten / 2.273 Tests bestanden (267,530 s, zwei Worker), keine
ausgelassen. Darin alle 44 Assistentenfaelle mit den 16 neuen Layoutfaellen
sowie alle 108 bestehenden Arbeitsbereich-UI-Faelle. Der finale gemeinsame
Chromium-Lauf bestand ebenfalls vollstaendig: 47/47 (100,110 s), keine
ausgelassenen, unerwarteten oder erst nach Wiederholung gruenen Faelle.
Seit diesen Pruefungen keine weitere Produktquelle geaendert.

Typecheck, normaler Lint, Inventar, 26 Scope-/Runner-Selbsttests, Closure,
Routengrenze, dokumentierte Kandidatengrenze/Diffs, zehn Release-Dokumentations-
Selbsttests und Artefakthygiene bestanden. Gezielter Lint ohne Fehler, aber
mit dem bereits vorhandenen react-hooks/exhaustive-deps-Hinweis zur
epoch.current-Cleanup-Funktion (Zeile 84). Dieser Effekt wurde weder
geaendert noch die Regel unterdrueckt. Vier normale Release-Dateien bleiben
SHA256-identisch. Weiter keine zentrale API-/Realgeraete-/Windows-Paket-
Abnahme oder rechtliche, Markt-/Norm- oder Veroeffentlichungsfreigabe.

## Kundendaten und Anschrift: Nachlauf vom 21.10.2026

CustomerEditFields im lokalen Editor besitzt weiterhin genau sechs
Felder: E-Mail, Telefon, Strasse/Hausnummer, Postleitzahl, Ort und Land.
Die vorhandenen Daten sind nun in die benannten Gruppen Kontakt und
Anschrift gegliedert. Zugeordnete sichtbare Labels bleiben bei ausgefuellten
Werten erhalten. Das intrinsische auto-fit-Raster folgt dem verfuegbaren
Formularplatz statt md-Viewport-Spalten; die Strasse erhaelt die volle Breite.
Keine zusaetzlichen Ansprechpartnerfelder oder neuen Firmendatensaetze.

Alle sechs Feldschluessel, String-Callbacks, bisherigen zugaenglichen Namen,
Platzhalter und die Laenderlaenge zwei bleiben erhalten. Implizite Labels
erzeugen keine neuen Control-IDs, Namen oder stabilen Autosave-Schluessel.
useId betrifft ausschliesslich den zugeordneten Hinweistext. E-Mail/Telefon
haben passende inputMode-Hinweise fuer die Bildschirmtastatur, bleiben
aber wie bisher Textfelder. Keine neue HTML-Formatvalidierung, Pflichtfelder
oder numerische Umwandlung; fuehrende Nullen und internationale Textwerte
bleiben erhalten. Die Laender-Normalisierung beim lokalen Speichern bleibt
Aufgabe des unveraenderten Aufrufers, nicht dieser Darstellungskomponente.

Zehn neue direkte Faelle pruefen Gruppen, jedes der sechs exakten Callbacks,
sichtbare Label-Zuordnung bei vorausgefuellten Werten, native Eingabeattribute,
zwei unabhaengige Instanzen/Hinweise und die Sperre eines uebergeordneten
Fieldsets. Die Ausgangsdiagnose hatte neun rote und einen bereits gruenen
Sperrfall (7,082 s, 108 andere Faelle ausgeschlossen). Nach Korrektur alle
zehn gruen; letzte gezielte Probe 7,333 s. Diese gefilterten Diagnosen sind
kein Ersatz fuer den normalen Pflicht-Gesamtlauf.

Sechs neue Chromium-Faelle rendern echte CustomerEditFields, DialogFrame,
Kontokontext und App-CSS mit synthetischen Daten. Breite und schmale Fenster
auf grossem Bildschirm, 900/390/320 Pixel und Touch-Emulation. Sie pruefen
alle sechs Werte/Labels und Fokuserhalt, exakte Callback-Anzahl, intrinsische
Spalten, 24-Pixel-Schrift sowie Resize auf 320 x 480. Reines Verkleinern
veraendert keine Werte oder Callbacks; anschliessendes Aendern einer PLZ
auf 00123 betrifft nur dieses Feld. Alle 14 finalen Ansichten in hell/dunkel
und klein/gross visuell kontrolliert. Einzeilige lange Werte bleiben wie
ueblich innerhalb des nativen Eingabefelds horizontal scrollbar.

Ein zusaetzlicher echter lokaler App-Ablauf prueft Anlegen/Bearbeiten aller
sechs Kundendaten, Speichern und Neuladen sowie Abbrechen einer spaeteren
E-Mail-Aenderung. Die gespeicherte Kundenstruktur bleibt dabei identisch,
einschliesslich PLZ 01067, Telefonformat und bestehender Laendernormalisierung
von de zu DE. Der letzte gezielte Browserlauf bestand alle sieben Faelle
(16,969 s), ohne Wiederholung oder Auslassung. Testdaten ausschliesslich im
isolierten Browserkontext; keine produktive API oder reale Firmendaten.

Nur die bereits exakt zugeordnete Basiskomponente und zwei bestehende
Testsuiten angepasst. Weiter 135 gruppierte Produktquellen / 93 Evidenzsuiten,
Closure 398, 176 Pflicht- und 80 separate Legacy-Suiten. Keine neue Datei,
Route, Abhaengigkeit oder Kandidatenausnahme. Keine Backend-/Schema- oder
Kalkulationsaenderung, kein Windows-Paketlauf, Commit/Push oder Deployment.

Finaler normaler Pflicht-Gesamtlauf fuer die letzte Produktquelle: alle
176 Suiten / 2.283 Tests bestanden (396,518 s, zwei Worker), keine
ausgelassen. Darin alle 118 Arbeitsbereich-UI-Faelle mit den zehn neuen
Kundendatenfaellen. Finaler gemeinsamer Chromium-Lauf: alle 54 Faelle
bestanden (110,916 s), keine ausgelassenen, unerwarteten oder erst nach
Wiederholung gruenen Faelle. Darin die 47 bisherigen UI-/Exportfaelle und
alle sieben neuen Kundendatenproben. Seit diesen Pruefungen keine weitere
Produktquelle geaendert.

Typecheck, normaler/gezielter Lint, 26 Scope-/Runner-Selbsttests, Inventar,
Closure, Routen- und dokumentierte Kandidatengrenze/Diffs sowie zehn Release-
Dokumentations-Selbsttests und Artefakthygiene bestanden. Vier normale
Release-Dateien SHA256-identisch zum vorherigen Stand. Weiter keine echte
Mobil-/Windows-Paket- oder zentrale API-Abnahme, keine Markt-/Normfreigabe
und keine Veroeffentlichung.

## Eintragseditor und Centbetraege: Nachlauf vom 22.10.2026

Der gemeinsame lokale Editor fuer Projekte, Kunden, Angebote und Rechnungen
hat dauerhaft sichtbare, direkt zugeordnete Labels fuer Titel, Beschreibung,
Betrag und Positionen, soweit diese Felder fuer den Eintrag freigegeben sind.
Ein benanntes Fieldset mit intrinsischem Raster ersetzt die rein an der
Viewport-Breite ausgerichteten Mindestspalten. Auch der WebApp-Wrapper darf
schrumpfen. Speichern und Abbrechen folgen den Positionen als umbrechende,
mindestens 44 Pixel hohe Aktionsgruppe. Fehlertexte haben lokale oder vom
Aufrufer vorgegebene IDs und lesbare Hell-/Dunkelfarben. Keine neuen Control-
IDs, Autosave-Schluessel oder Eingabeformate.

Bei der Quellpruefung wurde ein Datenfehler im bestehenden startEditing
gefunden: String(Math.round(item.amount)) entfernte Centbetraege schon beim
Oeffnen. Jetzt wird der gespeicherte Betrag ohne diese Rundung geladen.
Die Speicher-/Positions-/Steuerberechnung selbst bleibt unveraendert.
Der echte lokale Projekt-Browserfall prueft 1.250,50 EUR, einen ungueltigen
Betrag, Enter-Speichern, Neuladen, erneutes Speichern ohne Aenderung und
Escape-Abbrechen. Keine nachtraegliche Reparatur aelterer Datensaetze.

13 neue direkte UI-Faelle: sichtbare Labels, exakte String-Callbacks,
vier Kombinationen der Feldfreigaben, bestehende Enter-/Escape-Vertraege,
getrennte mehrzeilige Eingabe, Klickaktionen, Fehlerbeziehungen, native
Attribute, lokale Hinweise ohne stabile Draft-Keys und geerbte Sperren.
Vor der Produktanpassung sieben davon rot, sechs gruen; die 118 anderen
UI-Faelle nur in dieser gezielten Diagnose ausgewaehlt ausgeschlossen.
Gezielter gruener Lauf: alle 13 bestanden (7,190 s).

Sechs isolierte reale Komponentenproben mit synthetischen Werten pruefen
320/390/900/1280 Pixel, schmale und breite Besitzer, 24-Pixel-Basisschrift,
Hell-/Dunkelmodus, Touch-Emulation, Umbruch und unveraenderte rohe Werte beim
Resize. Zusaetzlich prueft der echte lokale Projektfall den Centbetrag.
Im ersten Browserlauf fehlte in dessen Testvorbereitung die bestehende
Pflicht-Kundenauswahl; keine Produktregel oder Assertion dafuer entfernt.
Danach alle sieben bestanden (20,748 s). Die anschliessende Sichtpruefung
fuehrte zur lokalen Kontrastkorrektur der Fehlermeldung; der finale Browser-
lauf prueft mindestens 4,5:1 in beiden Farbschemata.

Finale gemeinsame Chromium-Regression: alle 61 Faelle bestanden
(125,963 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin die bisherigen 54 Faelle einschliesslich lokalem
Angebots-/Rechnungsexport und alle sieben neuen Eintragsproben. Alle 16
neuen finalen Ansichten visuell geprueft. In schmalen Fenstern bleiben
einzeilige Eingaben intern horizontal scrollbar; mehrzeilige Positionen
umbrechen. Bei grosser Schrift und kurzer Fensterhoehe scrollt der Inhalt,
waehrend der Fensterkopf stehen bleibt; die Aktionen sind erreichbar.

Bekannte getrennte Folgeaufgabe: Die globale Kurzsummenformatierung in
WebApp.formatAmount zeigt derzeit volle Euro (maximumFractionDigits: 0).
Diese reine Anzeige ist von der hier behobenen Datenrundung beim Oeffnen
zu unterscheiden und wurde in diesem begrenzten Nachlauf nicht umgebaut.
Die Cent-Speicherpruefung kontrolliert deshalb den tatsaechlichen Datensatz
und das erneut geoeffnete Eingabefeld, nicht nur die gerundete Kartenanzeige.
Diese damalige Folgeaufgabe wird im nachfolgenden Nachlauf Geldanzeige und
Monatswerte bearbeitet; die obige Beschreibung bleibt als Historie erhalten.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.296 Tests bestanden (405,241 s), keine ausgelassen. Darin alle 131
Arbeitsbereich-UI-Faelle mit den 13 neuen Editorfaellen; diese Suite
dauerte 378,998 s. Keine Produktquelle seit Beginn der finalen Pruefungen
veraendert.

Typecheck, normaler/gezielter Lint, 26 Scope-/Runner-Selbsttests, Inventar,
Closure, Routen- und dokumentierte Kandidatengrenze/Diffs sowie zehn Release-
Dokumentations-Selbsttests und Artefakthygiene bestanden. Vier normale
Release-Dateien SHA256-identisch zum vorherigen Stand. Kein neuer Windows-
Installer, physischer Mobiltest, zentraler API-Nachweis, Markt-/Normnachweis
oder Release.

## Geldanzeige und Monatswerte: Nachlauf vom 22.10.2026

Die gemeinsame lokale Euroanzeige verwendet jetzt eine endliche Zahl und
exakt zwei Nachkommastellen. Ein echter Nullbetrag ist 0,00 EUR; fehlende,
nicht numerische oder nicht endliche Werte werden nicht als Geld ausgegeben.
Die bisherige Ganzzahlformatierung in WebApp wurde durch den vorhandenen
Domain-Helferbereich lineItems mit formatEuroAmount ersetzt. Kein neues
Dateimodul, keine Abhaengigkeit oder oeffentliche Route.

Abgedeckte Aufrufer: lokale Listen und Konditionsvorschauen, Dashboard-
Kennzahlen, HTML-Druckansichten mit Rabatt/Skonto/Steuerwerten, Jahres- und
Monatszahlen der Geschaeftsfuehrung, Monats-Auftragsvolumen der Steuerung
und Summen der LV-Positionswerkbank. Mengen, Anzahlen, Stunden und native
Eingabestrings bleiben davon getrennt; detaillierte Einheitspreisansichten
mit eigener hoeherer Praezision wurden nicht vereinheitlicht. Dies ist
keine globale Migration der gesperrten Legacy-Analyseoberflaechen.

Die neue echte Dashboard-Browserprobe deckte eine weitere, bisher durch
die grobe Anzeige verdeckte Abweichung auf: buildSteeringMonthlyRows rundete
auch Geld mit dem Stundenhelfer auf eine Nachkommastelle. Nur sicheres,
erwartetes und maximales Monats-Auftragsvolumen runden jetzt auf Cent.
Stunden und Kapazitaeten bleiben bei einer Nachkommastelle, Daten und
gespeicherte Preise werden nicht umgeschrieben. Preis-/Rabatt-/Steuer-
formeln oder Belegfinalisierung wurden nicht veraendert.

Jahreskarten nutzen ein intrinsisches Raster statt sieben erzwungener
Spalten. Lange Kennzahlen, Titel und Schnellaktionen umbrechen, Icons
bleiben getrennt. Der Test prueft echte Dashboard-Seiten auch mit einer
24-Pixel-Basisschrift, statt nur isolierte Komponenten zu verkleinern.
Tabellen und Monatsgrafiken behalten ihren eigenen horizontalen Scrollraum;
die Seite selbst darf dabei nicht horizontal ueberlaufen.

28 neue direkte Faelle: zwoelf Eurodarstellungen, sechs ungueltige/fehlende
Werte, ein Schutz vor Rueckschreiben der Anzeigerundung, fuenf Cent-/Stunden-
Regressionsfaelle, drei DOM-Lesbarkeitsfaelle und ein Aufrufervertrag.
Die fuenf Monats-Regressionsfaelle waren vor der Fachkorrektur alle rot
(nur in dieser gezielten Diagnose sieben andere Faelle ausgeschlossen).
Danach alle 51 Faelle aus lineItems, steeringDashboard und Beta-Smoke gruen
(3,283 s), zusaetzlich drei gezielte Dashboard-UI-Faelle gruen (9,447 s;
nur dort 131 andere UI-Faelle ausgewaehlt ausgeschlossen).

Neue Browserproben: vier echte lokale Seitenablaeufe bei 320/390/900/1280
Pixeln mit synthetischen, isolierten lokalen Datensaetzen und ein Ablauf
fuer beide HTML-Druckansichten. Im Testaufbau zunaechst fehlende bzw.
ungueltig benannte Projektphasen an den bestehenden Phasenvertrag angepasst,
ohne Produktfilter zu lockern. Anschliessende Diagnosen bewiesen den
Centfehler der Monatssteuerung und den Textueberlauf bei grosser Schrift;
beides wurde gezielt korrigiert. Die staerkste 320-Pixel-Probe danach gruen
(14,8 s). Alte Browsererwartungen fuer Geld enthalten jetzt Centstellen;
LV-Summen sind 8.796,48 bzw. 6.597,36 EUR statt der vorher verdeckten
Ganzzahlwerte, Mengen- und Vorlagenkostentexte unveraendert.

Im ersten gemeinsamen 66er-Lauf bestanden alle 65 anderen Faelle, darunter
alle fuenf neuen Geldproben. Der bestehende Exportfall erwartete noch den
auf 36 EUR gerundeten Skonto. Die Erwartung wurde auf die tatsaechlichen
35,70 EUR Skonto und 1.154,30 EUR Zahlbetrag verschaerft; keine Assertion
entfernt oder Produktformel angepasst. Der finale gemeinsame Lauf wird
erneut vollstaendig ausgefuehrt, nicht nur dieser einzelne Exportfall.

Typecheck und normaler Lint bestanden. Der zusaetzliche gezielte Lint hat
keinen Fehler und meldet die schon vorhandene Fast-Refresh-Warnung am
gemischten Statushelfer-/Komponentenexport in EntityItemHeader.tsx:3.
Dieser bestehende Exportvertrag wurde nicht fuer die Layoutkorrektur
aufgetrennt oder die Warnung unterdrueckt.

Zwischenstand vor der letzten Kopfkorrektur: alle 176 Pflichtsuiten /
2.324 Tests gruen (392,697 s), darin 134 Arbeitsbereich-UI-Faelle; ebenso
alle 66 gemeinsamen Chromium-Faelle (127,785 s). Alle zehn neuen Ansichten
dieses Zwischenstands angesehen. Dabei war das Jahreslabel bei grosser
Schrift noch unnoetig schmal. Der Kopf verwendet jetzt ein intrinsisches
Flexraster mit geschuetzter Jahresauswahl; ein zusaetzlicher Check im
bestehenden Browserfall prueft die ungebrochene Feldbeschriftung bei allen
vier Breiten. Deshalb werden Gesamtlauf, gemeinsame Browserregression und
Sichtpruefung nochmals fuer diese letzte Produktquelle ausgefuehrt.
Der erste erweiterte Browserlauf traf mit getByLabel nicht die native
Jahresauswahl; die beobachtete Combobox mit dem exakten zugaenglichen Namen
Geschaeftsjahr wird nun direkt ueber ihre Rolle angesprochen. Kein Produkt-
Label entfernt, kein Timeout erhoeht und keine Sichtbarkeitspruefung geloescht.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.324 Tests bestanden (406,045 s), keine ausgelassen. Darin alle 134
Arbeitsbereich-UI-Faelle (404,666 s) einschliesslich der drei neuen Faelle.
Seit Beginn dieser finalen Pruefungen keine weitere Produktquelle geaendert.

Finale gemeinsame Chromium-Regression: alle 66 Faelle bestanden
(129,634 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 61 bisherigen Faelle und die fuenf neuen lokalen
Geldproben. Alle zehn finalen Geldansichten visuell geprueft: sechs
SHA1-identische, zuvor vollstaendig angesehene Listen-/Druckansichten und
vier nach der Kopfkorrektur erneut angesehene Managementansichten.

Typecheck, normaler/gezielter Lint ohne Fehler (bestehende Warnung oben),
26 Scope-/Runner-Selbsttests, Inventar, Closure 398, Routen- und dokumentierte
Kandidatengrenze/Diffs sowie zehn Release-Dokumentations-Selbsttests und
Artefakthygiene bestanden. Vier normale Release-Dateien SHA256-identisch
zum vorherigen Stand. Kein neuer Installer, physischer Mobiltest, zentraler
API-/Mandanten-Nachweis, Normnachweis oder Release.

## Auftragsbestaetigung erstellen und Schliessschutz: Nachlauf vom 22.10.2026

Im zentralen Erstellfenster fuer Kunden-Auftragsbestaetigungen umging die
Schliessen-Schaltflaeche bisher den gemeinsamen Dialogschutz: eingegebene
Kundenreferenzen, Termine oder Konditionen konnten ohne Rueckfrage verloren
gehen. Das Fenster verwendet jetzt DocumentDialog mit dem gemeinsamen
Fensterkopf, einer festen Aktionszeile und denselben Schutzwegen fuer
Fusszeile, Kopf und Escape. Die Erstellaktion steht in der Aktionszeile;
Felder nutzen intrinsische Spalten und umbrechende Beschriftungen.

Ein expliziter Vergleich mit dem unveraenderten Anfangsstand erfasst nur
geschaeftliche Formulardaten einschliesslich einer ausdruecklich geladenen
Belegvorlage. Asynchron geladene Angebotsdaten und der Pruefhaken allein
loesen keine falsche Verwerfenwarnung aus. Exaktes Zuruecksetzen der Eingaben
hebt die Warnung wieder auf. Nach einer bestaetigten Speicherung darf ohne
Verwerfenwarnung geschlossen werden; waehrend einer offenen Schreibantwort
bleiben Fusszeile, Kopf und Escape gesperrt. Nach einer nicht bestaetigten
Schreibantwort bleiben die vorhandenen Eingaben geschuetzt und der bestehende
Wiederholungsblock erhalten.

Es wurde keine neue Entwurfsablage oder Wiederherstellung nach bewusstem
Verwerfen, erzwungenem Schliessen oder Kontowechsel eingefuehrt. Der Schutz
haelt Eingaben beim abgelehnten Schliessversuch im offenen Dialog. Firmen-
und Angebotswechsel behalten ihre vorhandene sichere Ruecksetzung.
Rollenpruefung, zentraler Angebotsstand, Idempotenzschluessel, Nutzdaten,
Steuerbehandlung und manuelle Pruefung bleiben unveraendert. Keine automatische
Freigabe, Rechnungserstellung oder E-Mail-Zustellung.

20 neue direkte Faelle pruefen acht Eingabefelder, die drei Schliesswege,
unveraenderten bzw. zurueckgesetzten Anfangsstand, Steuerauswahl,
Vorlagenanpassung, offene/erfolgreiche/fehlgeschlagene Schreibantworten sowie
Firmenwechsel und erneutes Oeffnen. Vor der Produktkorrektur waren alle acht
neuen gezielten Fusszeilenfaelle rot; zwei bereits vorhandene Rechnungsfaelle
bestanden (nur in dieser Diagnose 56 andere Faelle ausgewaehlt ausgeschlossen).
Danach alle 66 Faelle der Auftragsbestaetigungssuite gruen (13,034 s), keine
ausgelassen. Der anschliessend nur gekuerzte Kopfhinweis ist im finalen
Gesamtlauf erneut eingeschlossen.

Sechs neue Chromium-Faelle verwenden die echten Dialog-, Schutz- und
Auth-Komponenten mit expliziten synthetischen Service-Antworten, nicht eine
echte zentrale Datenbank. Fuenf Fensterproben bei 1280/900/390/320 Pixeln,
darunter Touch-Emulation, pruefen verworfene Schliessversuche, Datenbestand,
24-Pixel-Basisschrift, Hell/Dunkel und anschliessendes Resize auf 320 x 480.
Ein eigener Ablauf prueft eine kontrolliert offene Schreibantwort, exakt
einen Erstellaufruf und Schliessen ohne Warnung nach der synthetischen
Bestaetigung. Ungeplante HTTP- und Rechnungsaufrufe sind gesperrt.

Im ersten Browserlauf verwendete die Testprobe fuer ausgefuellte Textareas
eine unzuverlaessige erneute getByLabel-Aufloesung. Sie spricht die beobachtete
Textbox jetzt ueber ihre echte Rolle und ihren exakten zugaenglichen Namen
an; keine Produktbeschriftung, Assertion oder Testfrist entfernt/geaendert.
Die staerkste 320-Pixel-Probe danach gruen (11,901 s). Ein laengerer
Kopfhinweis wurde fuer mehr nutzbare Hoehe gekuerzt. Danach alle sechs neuen
Browserfaelle gruen (20,665 s), keine ausgelassenen oder instabilen Faelle.
Alle elf finalen Ansichten einschliesslich Speichersperre und Touch-Emulation
visuell geprueft. Keine weitere Produktquelle seit Beginn der abschliessenden
Gesamt- und gemeinsamen Browserpruefung geaendert.

Finale gemeinsame Chromium-Regression: alle 72 Faelle bestanden (136,535 s),
keine ausgelassenen, unerwarteten oder erst nach Wiederholung gruenen Faelle.
Darin alle 66 bisherigen Faelle und die sechs neuen Schutz-/Fensterproben.
Alle elf neuen finalen Ansichten kontrolliert: neun SHA1-identische, zuvor
vollstaendig angesehene Ansichten und zwei im Gesamtlauf neu angesehene
320-/390-Pixel-Lichtansichten. Touch bleibt Emulation, die zentrale
Schreibantwort ein ausdruecklich kontrolliertes Testdouble; kein Nachweis
einer realen zentralen Belegerstellung oder einer physischen Geraeteabnahme.

Abschlusspruefung am 23.10.2026: Der am Vortag gestartete normale
Gesamtlauf hatte vor der Unterbrechung mehrere bestandene Suiten gemeldet,
sein Endergebnis war danach aber nicht mehr abrufbar. Daraus wird kein
vollstaendiger Erfolg abgeleitet. Der unveraenderte Produktstand wird deshalb
erneut mit dem normalen Pflichtinventar und zwei Workern geprueft; diesmal
mit zusaetzlichem ignoriertem Protokoll unter
output/confirmation-beta-tests-2026-10-23.log. Die gespeicherte vollstaendige
72er-Browserregression vom 22.10.2026 bleibt als eigener Nachweis erhalten.

Finaler normaler Gesamtlauf am 23.10.2026 mit zwei Workern: alle 176
Pflichtsuiten / 2.344 Tests bestanden (402,873 s), keine ausgelassen.
Darin alle 134 Arbeitsbereich-UI-Faelle (391,725 s) und alle 66
Auftragsbestaetigungsfaelle einschliesslich der 20 neuen Schutzfaelle.
Seit der gekuerzten Kopfbeschreibung am 22.10.2026 keine weitere
Produktquelle geaendert. Nur Nachweisdokumentation ergaenzt.

Typecheck, gezielter und normaler Lint ohne Fehler, 26 Scope-/Runner-
Selbsttests, Inventar, Closure 398, Routen- und dokumentierte Kandidaten-
grenze/Diffs sowie zehn Release-Dokumentations-Selbsttests und Artefakt-
hygiene bestanden. Die vier normalen Release-Dateien sind SHA256-identisch
zum vorherigen Stand. Kein neuer Installer, physischer Mobiltest, zentrale
API-/Mandantenabnahme, Norm-/Marktnachweis oder Release.

## Angebots-Zwischenentwurf: Nachlauf vom 23.10.2026

Im zentralen Angebotseditor wurde ein vorhandener Sitzungs-Zwischenentwurf
zwar zur Wiederherstellung angeboten, die geladenen zentralen Eingaben
blieben aber sofort bearbeitbar. Eine neue Eingabe konnte deshalb die
angebotene Sicherung ueber die laufende Zwischensicherung ersetzen, bevor
der Mitarbeiter bewusst Wiederherstellen oder Verwerfen ausgewaehlt hatte.

Der Editor sperrt jetzt seine Eingabefelder und Positionsaktionen, solange
eine Wiederherstellung noch zur Auswahl steht. Ein eigener Hinweis erklaert
die Entscheidung. In dieser Phase zeigt die Fusszeile nur Schliessen;
Speicheraktion und Summenvorschau erscheinen erst nach der Auswahl. Auch
der Speicherhandler prueft eine ausstehende Entscheidung ausdruecklich.
Schliessen ohne Auswahl verbraucht oder loescht die vorhandene Sicherung
nicht. Erst das ausdrueckliche Verwerfen entfernt sie; das ist keine zentrale
Belegloeschung. Wiederherstellen uebernimmt die vorhandenen geprueften
Rohwerte und gibt das Formular wieder zum Bearbeiten frei.

Die vorhandenen Konten-, Angebots- und Versionspruefungen bleiben erhalten.
Ein veralteter oder ungueltiger Zwischenentwurf wird nicht in den aktuellen
Angebotsstand uebernommen und bleibt bis zum ausdruecklichen Verwerfen
geschuetzt. Die gemeinsame FormDraftNotice erklaert diesen Fehler jetzt ohne
die irrefuehrende Aufforderung, die blockierte Eingabe regulaer zu speichern.
Ihre Auswahlknoepfe sind mehrzeilig, auf die verfuegbare Breite begrenzt und
mindestens 44 CSS-Pixel hoch. Der wiederholte Kopfhinweis im Angebotseditor
ist gekuerzt. Keine neue Datenablage, keine geaenderte Ablaufzeit oder
Wiederherstellungs-Whitelist im gemeinsamen Hook.

Zehn neue direkte Faelle pruefen die Eingangssperre samt Positionsaktionen,
Wiederherstellen mit vier Nachkommastellen im Basispreis, Dezimalprozenten
und Original-IDs,
bewusstes Verwerfen und anschliessendes Bearbeiten, veraltete und ungueltige
Sicherungen, die drei sauberen Schliesswege sowie Benutzer- und Firmen-
trennung. Vor der Korrektur alle drei gezielten Sperr-/Fehlerfaelle rot
(nur in dieser Diagnose 39 andere Faelle ausgewaehlt ausgeschlossen).
Danach alle 42 Faelle der Editorsuite gruen, zuletzt fuer die finale
Produktoberflaeche in 12,047 s; keine ausgelassen.

Sieben neue Chromium-Faelle: fuenf Fensterproben bei 1280/900/390/320 Pixeln
einschliesslich Touch-Emulation, ein veralteter Versionsstand und ein
ausdruecklicher Speichervorgang mit kontrolliert offener Bestaetigung.
Die Sicherung entsteht durch Eingaben und geschuetztes Schliessen im echten
Editor mit der vorhandenen Sitzungs-Speicherhuelle. Nach erneutem
Oeffnen bleiben die gespeicherten Bytes bis zur bewussten Auswahl identisch.
Tastaturfokus, Hell/Dunkel, 24-Pixel-Basisschrift und Resize auf 320 x 480
werden mitgeprueft. Der Speicherfall prueft exakt einen Aufruf, dieselbe
Angebotsversion, Originalpositions-ID und unveraenderte Preisberechnung;
die Sicherung verschwindet erst nach der kontrollierten Erfolgsantwort.

Der erste Browserlauf deckte einen echten Textueberlauf der gemeinsamen
Wiederherstellen-Schaltflaeche bei 320 Pixeln mit grosser Schrift auf:
sechs Faelle gruen, ein Fall rot. Die Schaltflaechen wurden korrigiert;
keine Assertion oder Testfrist gelockert. Die anschliessende Sichtkontrolle
zeigte bei 320 x 480 unnoetig viel Platzverbrauch durch die noch unbenutzbare
Speicheraktion und alte Summenvorschau. Der oben beschriebene Entscheidungs-
zustand der Fusszeile und der kuerzere Kopf beseitigen das. Danach alle
sieben neuen Faelle gruen (18,674 s), keine ausgelassenen oder instabilen
Faelle. Alle 13 finalen Ansichten visuell geprueft, einschliesslich der
kompakten 320-x-480-Ansicht, Fehlerzustand und offener Speicherantwort.

Die Browserproben verwenden echte Editor-/Konto-/Schutzkomponenten, aber
synthetische Service-Antworten und gesperrte ungeplante HTTP-Aufrufe. Kein
zentraler API-/Mandantenabnahmenachweis, keine physische Mobilabnahme.
Serverseitige Belegregeln, Steuerbehandlung, Rollen, Preisrundung,
Angebotsuebernahme, Freigabe und Versand wurden nicht geaendert.

Finale gemeinsame Chromium-Regression: alle 79 Faelle bestanden (144,434 s),
keine ausgelassenen, unerwarteten oder erst nach Wiederholung gruenen Faelle.
Darin alle 72 bisherigen Faelle und die sieben neuen Wiederherstellungs-
proben. Alle 13 finalen Ansichten sind SHA1-identisch mit den vorher
vollstaendig angesehenen Ansichten. Seit Beginn dieser abschliessenden
Browser- und Gesamtpruefung keine Produktquelle mehr geaendert.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.354 Tests bestanden (392,826 s), keine ausgelassen. Darin alle 134
Arbeitsbereich-UI-Faelle (391,473 s) und alle 42 Editorfaelle einschliesslich
der zehn neuen Wiederherstellungsfaelle. Das zusaetzliche ignorierte
Protokoll liegt unter output/quote-recovery-beta-tests-2026-10-23.log.

Typecheck, gezielter und normaler Lint ohne Fehler, 26 Scope-/Runner-
Selbsttests, Inventar, Closure 398, Routen- und dokumentierte Kandidaten-
grenze/Diffs sowie zehn Release-Dokumentations-Selbsttests und Artefakt-
hygiene bestanden. Die vier normalen Release-Dateien sind SHA256-identisch
zum vorherigen Stand. Kein neuer Installer, physischer Mobiltest, zentrale
API-/Mandantenabnahme, Norm-/Marktnachweis oder Release.

## Revisionswiederaufnahme: Nachlauf vom 23.10.2026

Auch bei Angebotsrevisionen konnte eine neue Begründung vor der bewussten
Wiederherstellungsentscheidung die angebotene Sitzungssicherung ersetzen.
Die neuen roten Tests belegten dabei nicht nur einen Textverlust: Bei einer
zuvor unbestaetigten Erstellung wurden auch der urspruengliche Anfrage-
schluessel und submitted=true durch den neuen Formularstand ersetzt.

Die Begründung bleibt jetzt bis Wiederherstellen oder Verwerfen gesperrt;
ein verspätetes Eingabeereignis wird auch im Handler abgewehrt. In dieser
Auswahlphase gibt es nur die Schliessen-Aktion, keine Erstellaktion.
Eine wiederhergestellte unbestaetigte Anfrage behaelt ihre gesperrte
Begründung und ihren Originalschluessel fuer eine ausdrueckliche Wiederholung.
Schliessen ohne Auswahl verbraucht die Sicherung nicht. Benutzer-, Firmen-,
Angebots- und Versionsgrenzen sowie die bestehende Wiederherstellungs-
Whitelist bleiben unveraendert; es gibt keine neue Ablage oder automatische
Erstellung. Bewusstes Verwerfen entfernt nur die lokale Sicherung.

Zentralen Stand pruefen ist nun auch direkt nach dem Wiederherstellen einer
unbestaetigten Anfrage verfuegbar. Die bestehende Lesepruefung kann eine
bereits vorhandene Revision zeigen und ohne weiteren Erstellaufruf oeffnen.
Sie wird nicht automatisch ausgefuehrt und ist keine neue serverseitige
Vorbedingung. Pruef- und Oeffnen-Schaltflaechen umbrechen im kleinen Fenster;
der Kopfhinweis ist gekuerzt. Beleginhalt, Preisberechnung, Rollen,
Freigaberegeln und Versand bleiben unveraendert.

Ein zusaetzlicher direkter Test zeigte nach bestaetigter Erstellung eine
erneut erzeugte Sicherung, wenn das Elternfenster noch gemountet blieb.
Der Besitzer setzt jetzt sowohl Sicherungs- als auch Aenderungsbaseline auf
den bestaetigten Zustand mit submitted=true. Dadurch entstehen weder eine
neue Geistersicherung noch eine falsche Verwerfenwarnung. Die gemeinsamen
Hooks wurden dafuer nicht veraendert.

24 neue direkte Faelle: 13 Wiederaufnahme-/Abschlussfaelle und elf Faelle
fuer die unveraenderten Begründungsregeln. Die Wiederaufnahme prueft echte
unterschiedliche Schluessel je Oeffnung, unveraenderte Sicherungsbytes,
identische Wiederholung, Lesekontrolle und vorhandene Revision, veraltete
Versionen/ungueltige Schluessel, bewusstes Verwerfen, drei Schliesswege und
Benutzer-/Firmentrennung. Die erste Diagnose war mit fuenf roten Faellen
reproduzierbar (nur dort 16 andere Faelle ausgewaehlt ausgeschlossen).
Nach dem ersten Schutzschritt deckte der 22er-Lauf den beschriebenen
Abschlussfehler auf; die Sicherungs-/Aenderungsbaseline wurde gezielt
korrigiert. Danach alle 22 Faelle gruen (6,685 s).

Gezielter Lint meldete ausserdem den bereits vorhandenen Steuerzeichen-
RegExp als no-control-regex-Fehler. Eine gleichwertige Zeichencodepruefung
behaelt die bisherigen ausgeschlossenen Zeichen bei; keine Unterdrueckung
der Lintregel. Elf zusaetzliche Grenzfaelle pruefen leere/zu lange Eingaben,
die ausgeschlossenen Steuer-/Trennzeichen, 500 Zeichen und Unicode.
Danach alle 33 direkten Revisionsfaelle gruen (7,196 s), keine ausgelassen.

Acht neue Chromium-Faelle verwenden die echten Revisions-, Konto-, Schutz-
und Sicherungskomponenten mit expliziten synthetischen Service-Antworten.
Fuenf Fensterproben bei 1280/900/390/320 Pixeln mit Touch-Emulation pruefen
Auswahl, Sicherungsbytes, Tastaturfokus, Hell/Dunkel, 24-Pixel-Basisschrift
und Resize auf 320 x 480. Weitere Faelle pruefen identische Wiederholung
nach Lesekontrolle mit offen gehaltener Bestaetigung, Oeffnen einer bereits
vorhandenen Revision ohne zweiten Erstellaufruf und Ablehnung einer alten
Sicherung nach Versionswechsel. Die Sicherungen entstehen jeweils durch
Eingabe, geschuetztes Schliessen und erneutes Oeffnen im echten Dialog.
Alle acht neuen Faelle gruen (25,026 s), keine ausgelassenen oder instabilen
Faelle; alle 14 finalen Ansichten visuell geprueft.

Die Browserproben sperren ungeplante HTTP-Aufrufe und pruefen kontrollierte
Anfrage-/Antwortablaeufe, nicht die serverseitige Deduplizierung in einer
echten Datenbank. Kein zentraler API-/Mandanten- oder physischer Mobil-
abnahmenachweis, keine neue Freigabe, Rechnung, E-Mail oder Veroeffentlichung.

Finale gemeinsame Chromium-Regression: alle 87 Faelle bestanden (155,101 s),
keine ausgelassenen, unerwarteten oder erst nach Wiederholung gruenen Faelle.
Darin alle 79 bisherigen Faelle und die acht neuen Wiederaufnahmeproben.
Alle 14 finalen Ansichten kontrolliert: 13 SHA1-identische, vorher vollstaendig
angesehene Ansichten und eine im Gesamtlauf erneut angesehene Touch-Lichtansicht.
Seit Beginn dieser abschliessenden Browser- und Gesamtpruefung keine weitere
Produktquelle geaendert.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.378 Tests bestanden (384,075 s), keine ausgelassen. Darin alle 134
Arbeitsbereich-UI-Faelle (382,768 s) und alle 33 Revisionsfaelle mit den
24 neuen Schutz-/Regressionsfaellen. Das zusaetzliche ignorierte Protokoll
liegt unter output/revision-recovery-beta-tests-2026-10-23.log.

Typecheck, gezielter und normaler Lint ohne Fehler, 26 Scope-/Runner-
Selbsttests, Inventar, Closure 398, Routen- und dokumentierte Kandidaten-
grenze/Diffs sowie zehn Release-Dokumentations-Selbsttests und Artefakt-
hygiene bestanden. Die vier normalen Release-Dateien sind SHA256-identisch
zum vorherigen Stand. Kein neuer Installer, physischer Mobiltest, zentrale
API-/Mandanten-/Deduplizierungsabnahme, Norm-/Marktnachweis oder Release.

## Pruefangaben nach Uebernahmefehler: Nachlauf vom 23.10.2026

Im Fenster fuer erkannte Eingangsrechnungen schaltete ein Uebernahmefehler
den Aenderungsschutz ab, obwohl eingegebene Pruefnachweise und ausgewaehlte
Nebenkostenverteilungen weiterhin vorhanden waren. Fusszeile, X und Escape
konnten diese lokalen Eingaben dadurch ohne Rueckfrage verwerfen.

Der Besitzer erfasst seine lokalen Eingaben jetzt auch nach einer nicht
bestaetigten Uebernahme. Wird Schliessen abgelehnt, bleiben Nachweis,
Verteilung und Pruefhaken im offenen Fenster erhalten. Nach bewusster
Zustimmung darf geschlossen werden. Eine Fehlermeldung ohne zuvor eingegebene
Pruefangaben erzeugt dagegen weiterhin keine falsche Verwerfenwarnung.
Beim Wechsel des Dokuments werden die bisherigen Daten und Freigabehaken
wie zuvor sofort entfernt; keine Uebernahme auf einen anderen Beleg.

Der Nachweistext ist nach dem Fehler schreibgeschuetzt statt deaktiviert,
damit er fokussiert und markiert werden kann. Spaete Eingabeereignisse werden
zusaetzlich im Handler abgewehrt. Waehrend der Uebernahme und ohne Schreibrecht
bleibt das Feld deaktiviert. Verteilungsschluessel und bestaetigende Haken
bleiben nach dem Fehler gesperrt. Ein Hinweis erklaert, dass die lokalen
Pruefangaben sichtbar bleiben, aber nicht automatisch zwischengespeichert
werden. data-autosave-ignore und die bestehende Nichtpersistenz von
Autorisierungen bleiben erhalten; es gibt keine neue Entwurfsablage.

Die bereits bestehende Sperre gegen blindes Wiederholen bleibt unveraendert.
Nach unklarer Antwort, Bestellversionskonflikt oder bereits uebernommenem
Dokument erscheint kein zweiter Uebernahme-Knopf. Nur bestaetigter Erfolg
schliesst die Ansicht direkt und aktualisiert die Uebersicht. Keine neue
Belegzuordnung, OCR-Regel, Steuerklassifikation, Preis-/Verteilungsrechnung,
Freigabe oder Zahlung. Der kuerzere Kopf behaelt den Hinweis auf fehlende
Freigabe/Zahlung; die Erklaerung der Beleganlage steht im Pruefbereich.

14 neue direkte Faelle: neun Kombinationen aus drei Fehlerarten und drei
Schliesswegen, schreibgeschuetzter Nachweis mit spaetem Eingabeereignis,
zwei Verteilungsfehler, sauberes Schliessen ohne lokale Eingabe und
Dokumentwechsel nach Fehler. Die gezielte Diagnose war mit zwoelf roten
Faellen reproduzierbar (nur dort 40 andere Faelle ausgewaehlt ausgeschlossen).
Danach alle 52 Faelle dieser Suite gruen (10,414 s), keine ausgelassen.
Unveraenderte Nutzdaten mit Bestellrevisionen, manuellem Nachweis und
ausdruecklicher Verteilungsbestaetigung werden mitgeprueft.

Acht neue Chromium-Faelle: fuenf Fensterproben bei 1280/900/390/320 Pixeln
mit Touch-Emulation und den drei Fehlerarten, eine gesperrte Nebenkosten-
verteilung, eine offen gehaltene Erfolgsantwort und eine rein lesende Ansicht.
Die Fensterproben pruefen alle drei verworfenen Schliessversuche, exakten
Textbestand, Markieren per Tastatur und wirkungslose Loeschtaste im
schreibgeschuetzten Feld, 24-Pixel-Basisschrift, Hell/Dunkel und Resize auf
320 x 480. Es wird keine Zwischenablage automatisch beschrieben. Erfolgs-
und Nur-Lesen-Faelle schliessen ohne falsche Verwerfenwarnung.

Im ersten Browserlauf bestanden alle Interaktionspruefungen; die fuenf
Fensterfaelle scheiterten an der erwarteten Anzahl der Leseaufrufe. Die
Testansicht wurde bereits vor dem fertigen Firmenkonto gerendert und beim
Kontowechsel erneut gemountet. Der Testaufbau oeffnet die echte Komponente
jetzt erst nach der bestehenden Kontoanmeldung. Keine Produktregel,
Assertion oder Testfrist gelockert. Danach alle acht neuen Faelle gruen
(20,647 s), keine ausgelassenen oder instabilen Faelle. Alle 14 finalen
Ansichten visuell geprueft, einschliesslich 320 x 480, Erfolgswartezeit und
Nur-Lesen-Ansicht.

Die Proben verwenden echte Formular-/Schutzkomponenten und kontrollierte
Service-Antworten; ungeplante HTTP-Aufrufe sind gesperrt. Keine echte
Belegdatei hochgeladen, keine reale OCR, Normpruefung, Steuerfallbewertung
oder zentrale Uebernahme abgenommen. Touch ist Emulation, keine physische
Geraeteabnahme. Seit Beginn der abschliessenden Gesamt- und Browserpruefung
keine weitere Produktquelle geaendert.

Finale gemeinsame Chromium-Regression: alle 95 Faelle bestanden (162,839 s),
keine ausgelassenen, unerwarteten oder erst nach Wiederholung gruenen Faelle.
Darin die 87 bisherigen Faelle und alle acht neuen Eingangspruefungen.
Alle 14 finalen Ansichten kontrolliert: zwoelf SHA1-identische, zuvor
vollstaendig angesehene Ansichten sowie zwei im Gesamtlauf erneut angesehene
Lichtansichten (1280 Pixel und 390 Pixel mit Touch-Emulation).

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.392 Tests bestanden (390,608 s), keine ausgelassen. Darin alle 134
Arbeitsbereich-UI-Faelle (388,952 s) und alle 52 Eingangsprueffaelle mit den
14 neuen Schutz-/Regressionsfaellen. Das zusaetzliche ignorierte Protokoll
liegt unter output/inbox-review-beta-tests-2026-10-23.log.

Typecheck, gezielter und normaler Lint ohne Fehler; 26 Scope-/Runner-
Selbsttests, Inventar, Closure 398, Routen- und dokumentierte Kandidaten-
grenze/Diffs sowie zehn Release-Dokumentations-Selbsttests bestanden.
Abschliessend Dokumentations-/Artefaktbeobachtung und Artefakthygiene gruen.
Kein Staging; die vier normalen Release-Dateien sind SHA256-identisch zum
vorherigen Stand. Kein neuer Installer, physischer Mobiltest, zentrale
API-/Mandantenabnahme, Norm-/Marktnachweis oder Release.

## Bestellbelege nach Uebernahmefehler: Nachlauf vom 23.10.2026

Im gemeinsamen Prueffenster fuer importierte Bestellungen und Lieferanten-
Auftragsbestaetigungen deaktivierte ein Uebernahmefehler den Schliessschutz.
Die Projektauswahl war noch vorhanden, der gesetzte Pruefhaken wurde dagegen
nicht mehr angezeigt. Das konnte die lokalen Pruefangaben ohne Rueckfrage
verwerfen. Ein synthetisches spaetes Aenderungsereignis konnte zudem die
bereits gesperrte Projektauswahl und den Haken noch zuruecksetzen.

Kopf, Fusszeile und Escape schuetzen die lokalen Eingaben jetzt auch nach
einer nicht bestaetigten Uebernahme. Die urspruengliche Projektzuordnung
bleibt gesperrt erhalten; der gesetzte Pruefhaken bleibt sichtbar und
deaktiviert. Beide Eingabehandler wehren spaete Ereignisse waehrend oder
nach der Uebernahme ab. Der Fehlerhinweis erklaert, dass diese Angaben
nicht automatisch zwischengespeichert werden. data-autosave-ignore und die
bisherige Nichtpersistenz von Pruefbestaetigungen bleiben erhalten.

Die vorhandene Sperre gegen blindes Wiederholen bleibt bestehen: kein
zweiter Uebernahme- oder Neupruefknopf nach unklarer Schreibantwort.
Nur-Lesen und unberuehrte Formulare schliessen ohne Verwerfenwarnung.
Ein anderer Beleg erhaelt keine alten Projekt- oder Pruefentscheidungen.
Nach bestaetigtem Erfolg wird der Schliessschutz geloest, selbst wenn nur
die Aktualisierung der Uebersicht scheitert. Kein erneuter Schreibaufruf.

Zwoelf neue direkte Faelle: sechs Kombinationen aus zwei Belegarten und
drei Schliesswegen, ein spaetes Projektereignis, Belegwechsel nach Fehler,
je zwei bestaetigte Uebernahmen mit Aktualisierungsfehler und unberuehrte
Formulare. Die gezielte Diagnose scheiterte vor der Produktkorrektur mit
sieben roten Faellen (nur dort 42 andere Faelle ausgewaehlt ausgeschlossen).
Danach alle 49 Faelle der Suite gruen (5,920 s), keine ausgelassen.
Unveraenderte Dokument-Hashes, Versand-/Bestellversionen, Projektadresse
und Dokumentpreise statt Katalogpreise werden mitgeprueft.

Acht neue Chromium-Faelle: fuenf Fensterproben bei 1280/900/390/320 Pixeln,
darunter Touch-Emulation und beide Belegarten; zwei offen gehaltene
Erfolgsantworten mit anschliessendem Aktualisierungsfehler sowie eine
Nur-Lesen-Bestellung. Drei verworfene Schliesswege, bestaendig gesetzter
Pruefhaken, gesperrte Projektauswahl, Hell/Dunkel, 24-Pixel-Basisschrift und
Resize auf 320 x 480 geprueft. Alle acht Faelle bestanden (23,367 s),
keine ausgelassenen oder instabilen Faelle. Alle 14 finalen Ansichten
vollstaendig angesehen, einschliesslich Erfolgswartezeit und Nur-Lesen.

Die Browserproben verwenden echte Fenster-/Formularkomponenten mit
synthetischen Lese-/Schreibantworten nach abgeschlossener Testanmeldung.
Ungeplante HTTP-Aufrufe sind gesperrt. Keine echte Datei importiert oder
OCR ausgefuehrt, keine Bestellung freigegeben oder versendet und kein
Warenempfang gebucht. Keine neue Zuordnung, Termin-/Preis-/Steuerregel,
Serverregel oder Ablage. Touch bleibt Emulation; zentrale API-/Mandanten-
und physische Geraeteabnahme bleiben offen. Seit Beginn der abschliessenden
Gesamtpruefung keine Produktquelle mehr geaendert; neue Browserfaelle im
anschliessenden gemeinsamen Chromium-Lauf enthalten. Kein Release.

Finale gemeinsame Chromium-Regression: alle 103 Faelle bestanden
(153,287 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 95 bisherigen und acht neue Bestellbelegproben.
Alle 14 finalen Ansichten kontrolliert: elf SHA1-identische, zuvor
vollstaendig angesehene Ansichten und drei im Gesamtlauf erneut angesehene
Lichtansichten (390 Pixel mit/ohne Touch sowie 320 Pixel).

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.404 Tests bestanden (325,056 s), keine ausgelassen. Darin alle 134
Arbeitsbereich-UI-Faelle (322,989 s) und alle 49 Bestellbelegfaelle mit
den zwoelf neuen Schutz-/Regressionsfaellen. Das zusaetzliche ignorierte
Protokoll liegt unter output/order-review-beta-tests-2026-10-23.log.

Typecheck, gezielter und normaler Lint ohne Fehler; alle 26 Scope-/Runner-
Selbsttests, Inventar, Closure 398 und Routen-/Arbeitsbereichsgrenze gruen.
Alle zehn Release-Dokumentations-Selbsttests sowie die rein lesende
Artefaktbeobachtung und Artefakthygiene bestanden. Dokumentierte Kandidaten-
Diffs geprueft, kein Staging. Die vier normalen Release-Dateien sind
SHA256-identisch zum vorherigen Stand. Kein neuer Installer, realer
Belegimport, physischer Mobiltest, zentrale API-/Mandantenabnahme oder Release.

## Wareneingang nach Buchungsfehler: Nachlauf vom 23.10.2026

Einzel- und Sammel-Wareneingang setzten nach einer unbestaetigten Buchung
den Pruefhaken zurueck und meldeten vorhandene Zuordnungen nicht mehr als
ungesicherte Eingabe. Dadurch fehlte die Verwerfenwarnung. Gleichzeitig
behauptete die Ansicht weiter, es sei noch nicht gebucht, obwohl die
Schreibantwort unbekannt war. Gesperrte Zuordnungsfelder konnten durch
spaete synthetische Ereignisse veraendert werden, auch waehrend der
laufenden Zuordnungspruefung.

Die urspruenglichen Zuordnungen und der gesetzte Pruefhaken bleiben nach
einem Fehler gesperrt sichtbar. Kopf, Fusszeile und Escape verlangen weiter
eine ausdrueckliche Entscheidung vor dem Verwerfen. Ein Hinweis erklaert
die fehlende automatische Zwischenspeicherung. Die bisherige Nichtpersistenz
von Empfangsbestaetigungen und data-autosave-ignore bleiben unveraendert.
Spaete Feldereignisse waehrend Pruefung/Buchung oder nach gesperrtem
Ergebnis werden abgewehrt. Nach einem Fehler gibt es keinen zweiten
Buchungs- oder Zuordnungspruefknopf; der alte Schreib-Snapshot wird beim
Sammelfall weiterhin verworfen und nicht wiederverwendet.

Der Pruefstand nennt den Buchungsausgang jetzt ausdruecklich unbestaetigt.
Die angezeigten Restmengen werden als Stand der Pruefung vor dem
Buchungsversuch erklaert, nicht als bestaetigter aktueller Bestand.
Unveraenderte Mengen-/Restmengenberechnung und keine clientseitige
Buchungsentscheidung. Bestaetigter Erfolg bleibt auch bei fehlgeschlagenem
Nachladen der Uebersicht erhalten und schliesst ohne Verwerfenwarnung.
Belegwechsel uebernimmt keine alten Zuordnungen oder Empfangsbestaetigungen.

15 neue direkte Faelle: zwoelf Fensterfaelle fuer Einzel-/Sammellieferung
(je drei Schliesswege nach Fehler, Belegwechsel, Erfolgsantwort mit
Aktualisierungsfehler und unberuehrte Ansicht) sowie drei gezielte
Zuordnungsfaelle fuer Aenderungsschutz/Pruefhaken nach Fehler und spaete
Feldereignisse waehrend/nach der Pruefung. Die gezielte Diagnose war vor
der Produktkorrektur mit neun roten Faellen reproduzierbar (nur dort
43 andere Faelle ausgewaehlt ausgeschlossen). Anschliessend alle 52
Faelle beider Suiten gruen (6,728 s), keine ausgelassen: 37 Fenster-
und 15 Zuordnungsfaelle. Dokument-Hashes, Bestellversionen und explizite
Empfangsbestaetigung bleiben Teil des unveraenderten Schreibvertrags.

Acht neue Chromium-Faelle: fuenf Fensterproben bei 1280/900/390/320 Pixeln
mit Einzel-/Sammellieferung und Touch-Emulation, zwei offen gehaltene
Erfolgsantworten mit nachfolgendem Aktualisierungsfehler und eine rein
lesende Einzelansicht. Drei verworfene Schliesswege, gesperrte Auswahl,
unveraenderter Pruefhaken, korrekt unbestaetigter Buchungsstand, alter
Restmengenstand, Hell/Dunkel, 24-Pixel-Basisschrift und Resize auf
320 x 480 geprueft. Positionstabellen rollen nur im benannten lokalen
Bereich seitlich; keine Preise auf der Lieferscheinpruefung. Alle acht
Faelle bestanden (16,354 s), keine ausgelassenen oder instabilen Faelle.
Alle 14 finalen Ansichten vollstaendig angesehen. Bei 320 x 480 und
grosser Schrift laesst der bestehende ausfuehrliche Fensterkopf nur einen
kleinen scrollbaren Inhaltsbereich; kompaktere Kopftexte bleiben ein
separater UX-Nachlauf, keine Behauptung einer abgeschlossenen UI-Abnahme.

Die Proben verwenden echte Fenster-/Formularkomponenten mit synthetischen
Service-Antworten nach abgeschlossener Testanmeldung. Ungeplante HTTP-
Aufrufe sind gesperrt. Keine echte Datei importiert/OCR ausgefuehrt und
kein realer Wareneingang gebucht. Keine neue Preis-, Steuer-, Mengen-,
Zuordnungs- oder Serverregel, keine neue Ablage. Touch ist Emulation;
zentrale API-/Mandanten- und physische Geraeteabnahme bleiben offen.
Seit Beginn des abschliessenden Gesamtlaufs keine Produktquelle mehr
geaendert; neue Browserfaelle im gemeinsamen Chromium-Lauf enthalten.
Kein Installer oder Release.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.419 Tests bestanden (250,855 s), keine ausgelassen. Darin alle 134
Arbeitsbereich-UI-Faelle (249,507 s) und alle 52 Wareneingangsfaelle mit
den 15 neuen Schutz-/Regressionsfaellen. Das zusaetzliche ignorierte
Protokoll liegt unter output/delivery-receipt-beta-tests-2026-10-23.log.

Finale gemeinsame Chromium-Regression: alle 111 Faelle bestanden
(162,482 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 103 bisherigen und acht neue Wareneingangsproben.
Alle 14 finalen Ansichten kontrolliert: 13 SHA1-identische, zuvor
vollstaendig angesehene Ansichten und eine im Gesamtlauf erneut angesehene
320-Pixel-Lichtansicht.

Typecheck, gezielter und normaler Lint ohne Fehler; alle 26 Scope-/Runner-
Selbsttests, Inventar, Closure 398 und Routen-/Arbeitsbereichsgrenze gruen.
Alle zehn Release-Dokumentations-Selbsttests, rein lesende Artefaktbeobachtung
und Artefakthygiene bestanden. Dokumentierte Kandidaten-Diffs geprueft,
kein Staging. Die vier normalen Release-Dateien sind SHA256-identisch zum
vorherigen Stand. Kein neuer Installer, echter Belegimport, physischer
Mobiltest, zentrale API-/Mandantenabnahme oder Release.

## Kompakte Prueffensterkoepfe: Nachlauf vom 23.10.2026

Der vorherige Wareneingangsnachlauf zeigte bei 320 x 480 und grosser
Schrift einen zu kleinen Inhaltsbereich: ausfuehrliche feste Kopftexte
belegten den verfuegbaren Platz. Der gemeinsame DocumentDialog unterstuetzt
jetzt eine optionale kurze Kopfzusammenfassung. Wird sie gesetzt, bleibt
die vollstaendige bisherige Beschreibung als sichtbarer erster Hinweis
im scrollbaren Inhaltsbereich. Keine Auslassung, Zeilenklemme, versteckte
Erklaerung oder zusaetzliche Aufklappaktion.

Die eine Radix-DialogDescription steht dann im Inhaltsbereich und bleibt
ueber aria-describedby mit dem Fenster verbunden. Die kurze Kopfzeile
ersetzt nicht die vollstaendige zugaengliche Beschreibung. Ohne sinnvolle
Zusammenfassung (auch leer/nur Leerzeichen) bleibt das bisherige Verhalten
unveraendert. Keine automatische Layout-/Viewport-Entscheidung und kein
Remount des Formulars; keine Aenderung am gemeinsamen DialogFrame.

Vier bestehende Pruefbesitzer verwenden den kompakten Kopf: Lieferschein-
pruefung einschliesslich Sammellieferung, Bestell-/Lieferanten-AB-Pruefung,
Rechnungseingang und rein lesender Rechnungsabgleich. Die vollstaendigen
Hinweise zu ausdruecklicher Empfangsbestaetigung, fehlendem Versand,
fehlender Freigabe/Zahlung und unveraendertem gespeichertem Pruefstatus
bleiben wortgleich erhalten. Titel, Knopfbeschriftungen, Schliessschutz,
laufende Aktionen, Daten-/Preis-/Steuer-/Zuordnungsregeln und Schreib-
vertraege bleiben unveraendert. Keine neue Ablage oder Benutzeraktion.

Elf neue direkte Faelle: sieben gemeinsame Faelle fuer Hinweisposition,
vollstaendige zugaengliche Beschreibung, drei Formen fehlender Kurzfassung,
Eigenschaftswechsel ohne Eingabeverlust/Schliessschutzverlust, gesperrte
laufende Aktion und unberuehrtes Schliessen. Dazu je ein Fall fuer die vier
Pruefbesitzer. Die erste gezielte Diagnose scheiterte vor der Korrektur am
ausserhalb des Inhaltsbereichs stehenden Hinweis; sechs weitere neue
Faelle bestanden, vier bisherige Faelle waren nur dort herausgefiltert.
Final alle 186 Faelle in fuenf gezielten Suiten gruen (24,672 s), keine
ausgelassen. Dazu Typecheck und gezielter/normaler Lint ohne Fehler.

Neun neue Chromium-Faelle: je vier Pruefbesitzer mit Einstieg bei 1280 oder
320 Pixeln sowie eine Touch-Sammellieferung bei 390 Pixeln. Alle wechseln
auf 320 x 480 mit 24-Pixel-Basisschrift und Dunkelmodus. Mindestens
100 Pixel verbleibender Inhaltsbereich, vollstaendige Hinweise im
scrollbaren Bereich, eindeutiger aria-describedby-Bezug, Kopf-/Fusszeilen-
grenzen, sichtbare Schliessaktion, fehlender Seitenueberlauf und exakt
erhaltene Zuordnungen/Pruefhaken/Nachweistexte werden geprueft. Schreibende
Aktionen werden nicht ausgeloest; die reine Zuordnungspruefung bleibt ein
Lesevorgang. Alle neun Faelle gruen (20,241 s), keine ausgelassenen oder
instabilen Faelle. 18 finale Bildanhaenge kontrolliert, darunter drei
SHA1-identische Wiederholungen, somit 15 unterschiedliche Bilder vollstaendig
angesehen. Keine echte Screenreader- oder physische Touch-Geraeteabnahme.

Die Browserproben verwenden echte Formular-/Fensterkomponenten und
synthetische Service-Antworten; ungeplante HTTP-Aufrufe sind gesperrt.
Kein realer Belegimport, keine OCR/Normbewertung, Buchung, Freigabe, Zahlung
oder Versand. Die Verbesserung betrifft diese vier Pruefabläufe und ist
keine Behauptung einer abgeschlossenen UI-Abnahme der gesamten App.
Seit Beginn der abschliessenden Gesamt- und gemeinsamen Browserpruefung
keine weitere Produktquelle geaendert. Kein neuer Installer oder Release.

Finale gemeinsame Chromium-Regression: alle 120 Faelle bestanden
(186,220 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 111 bisherigen Faelle und neun neue Kopfproben.
Die 18 finalen neuen Bildanhaenge sind SHA1-identisch zu den zuvor
vollstaendig geprueften 15 unterschiedlichen Ansichten. Zusaetzlich sechs
bisherige Fehleransichten mit den neuen Koepfen erneut vollstaendig
angesehen: Einzel-/Sammel-Wareneingang, Bestell-/Lieferanten-AB-Pruefung
und Rechnungseingang, einschliesslich 320 x 480 mit grosser Schrift.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.430 Tests bestanden (392,732 s), keine ausgelassen. Darin alle 134
Arbeitsbereich-UI-Faelle (391,385 s), die elf neuen Kopf-/Zugaenglichkeits-
faelle und alle bisherigen Schutz-/Buchungsfaelle. Das zusaetzliche
ignorierte Protokoll liegt unter output/compact-header-beta-tests-2026-10-23.log.

Alle 26 Scope-/Runner-Selbsttests, Inventar, Closure 398 und Routen-/
Arbeitsbereichsgrenze gruen. Alle zehn Release-Dokumentations-Selbsttests,
rein lesende Artefaktbeobachtung und Artefakthygiene bestanden.
Dokumentierte Kandidaten-Diffs geprueft, kein Staging. Die vier normalen
Release-Dateien sind SHA256-identisch zum vorherigen Stand. Kein neuer
Installer, realer Belegimport, physischer Mobil-/Screenreadertest,
zentrale API-/Mandantenabnahme oder Release.


## Vollstaendige Zuordnungsauswahl: Nachlauf vom 23.10.2026

Native Auswahlfelder schnitten lange Projekt-/Bestellpositionsnamen ab.
Insbesondere nach Uebernahmefehlern waren die gesperrten Felder nicht mehr
aufklappbar, sodass die vollstaendige getroffene Auswahl kaum pruefbar war.
Die Auswahlbedienung bleibt nativ, erhaelt aber eine abgeleitete lesende
Anzeige direkt darunter. Keine neue Eingabe, kein zusaetzlicher Zustand
und kein neuer Serveraufruf.

Die Bestelldatei-Pruefung zeigt Projektnummer/-name und die tatsaechlich
verwendete Projekt-Lieferadresse vollstaendig, einschliesslich vorhandener
Zeilenumbrueche. Ohne eindeutige Projektauswahl wird nichts erfunden.
Wechseln oder Leeren der Auswahl aktualisiert/entfernt den Block sofort;
nach Erfolg oder Belegwechsel bleiben keine alten Projektdaten sichtbar.
Die bestehende erneute Pruefbestaetigung und der unveraenderte Schreibvertrag
mit Projekt-ID/Adresse und Dokumentpreisen bleiben erhalten.

Bei Sammellieferungen wird jede gewaehlte Bestellposition mit Bestellnummer,
vollstaendiger Bezeichnung und offener Menge aus dem Auswahlstand gezeigt.
Leere Auswahl bedeutet weiterhin keine Auswahl, nicht versehentlich die
erste Bestellposition durch Number(''). Beim Aendern wird nur der betroffene
Block aktualisiert. Fehlgeschlagene oder laufende Buchungen behalten die
gesperrte Auswahl lesbar; die bereits bestehenden Schutz-/Erfolgspfade und
die Aufhebung des alten Schreib-Snapshots nach Fehler bleiben unveraendert.

Die Auswahlbloecke sind als Notizen benannt. Die Felder verweisen ueber
aria-describedby auf den vollstaendigen inneren Inhalt, nicht nur auf den
Kurznamen der Notiz. Feldnamen werden nicht durch den neuen Beschreibungstext
verlaengert; mehrere Lieferpositionen haben getrennte Beschreibungs-IDs.
Zeilenumbrueche bleiben erhalten und lange ungetrennte Woerter brechen im
Inhaltsbereich um. Keine Zwischenablage wird automatisch beschrieben und
keine Zuordnung/Empfangsbestaetigung neu zwischengespeichert.

Mengen in der Sammelzuordnung (Positionslabel, Auswahloption, Auswahlstand
und Rest laut Pruefung) werden deutsch formatiert, ohne Geld-Rundung.
Der Formatter laesst bis zu 20 Nachkommastellen zu; 0,00001 wird nicht zu
0,00. Nicht verfuegbare/nicht endliche Werte erscheinen als ungeklaert,
nicht als null. Keine Aenderung der Mengen-/Restmengenberechnung,
Zuordnungsentscheidung oder API-Nutzdaten. Die Lieferscheinpruefung zeigt
weiterhin keine Preise. Auswahlstand ist keine neue aktuelle Bestandsabfrage.

15 neue direkte Faelle: sieben fuer Projektname/-adresse, leere Auswahl,
Wechsel, Fehler, laufende Uebernahme, Erfolg, Belegwechsel und Nur-Lesen;
acht fuer vollstaendige Bestellpositionen, leere/geaenderte Auswahl,
getrennte Beschreibungs-IDs, Fehler-/Wartezustand, Nur-Lesen und kleine/
ungueltige Mengen. Die gezielte Diagnose scheiterte vor der Korrektur mit
vier roten Faellen (nur dort 76 andere Faelle herausgefiltert). Danach alle
80 Faelle beider Suiten gruen (10,415 s), keine ausgelassen: 57 Bestellbeleg-
und 23 Sammelzuordnungsfaelle. Dazu Typecheck und gezielter/normaler Lint
ohne Fehler.

Acht neue Chromium-Faelle: sechs Fensterproben fuer Projekt-/Sammelzuordnung
bei 1280/320 Pixeln und 390-Pixel-Touch-Emulation, jeweils mit sehr langen
Namen/ungetrennten Woertern und mehrzeiliger Adresse bzw. Dezimalmengen.
Auswahl vor/nach unbestaetigtem Schreiben, vollstaendige zugaengliche
Beschreibung ohne Namensverschmutzung, Hell/Dunkel, 24-Pixel-Basisschrift,
Resize auf 320 x 480, lokale Textgrenzen ohne seitlichen Ueberlauf,
exakter Schreibvertrag und drei verworfene Schliesswege geprueft. Zwei
offen gehaltene Erfolgsantworten pruefen die gesperrte lesbare Auswahl bis
zur Bestaetigung und deren Entfernung nach Erfolg, auch mit anschliessendem
Aktualisierungsfehler. Alle acht Faelle gruen (22,530 s), keine ausgelassenen
oder instabilen Faelle. Alle 14 finalen Bildanhaenge kontrolliert, darunter
zwei SHA1-identische Wiederholungen; zwoelf unterschiedliche Bilder ganz
angesehen. Kein realer Screenreader-/physischer Touch-Abnahmenachweis.

Echte Fenster-/Formularkomponenten mit synthetischen Service-Antworten;
ungeplante HTTP-Aufrufe sind gesperrt. Keine reale Bestellung oder Lieferung
geschrieben, keine neue Preis-/Steuer-/Mengen-/Zuordnungs-/Serverregel und
keine neue Ablage. Seit Beginn der abschliessenden Gesamtpruefung keine
Produktquelle mehr geaendert; die neuen Browserfaelle sind im gemeinsamen
Chromium-Lauf enthalten. Kein Installer oder Release.

Finale gemeinsame Chromium-Regression: alle 128 Faelle bestanden
(213,759 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 120 bisherigen und acht neue Auswahlproben.
Alle 14 finalen neuen Bildanhaenge sind SHA1-identisch zu den zuvor
vollstaendig geprueften zwoelf unterschiedlichen Ansichten.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.445 Tests bestanden (394,535 s), keine ausgelassen. Darin alle 134
Arbeitsbereich-UI-Faelle (393,233 s) und alle 80 Bestell-/Sammelzuordnungs-
faelle mit den 15 neuen Schutz-/Lesbarkeitsfaellen. Das zusaetzliche
ignorierte Protokoll liegt unter output/selection-readout-beta-tests-2026-10-23.log.

Alle 26 Scope-/Runner-Selbsttests, Inventar, Closure 398 und Routen-/
Arbeitsbereichsgrenze gruen. Alle zehn Release-Dokumentations-Selbsttests,
rein lesende Artefaktbeobachtung und Artefakthygiene bestanden.
Dokumentierte Kandidaten-Diffs geprueft, kein Staging. Die vier normalen
Release-Dateien sind SHA256-identisch zum vorherigen Stand. Kein neuer
Installer, realer Belegimport, physischer Mobil-/Screenreadertest,
zentrale API-/Mandantenabnahme oder Release.

## Manueller Wareneingang: Nachlauf vom 25.10.2026

Das manuelle Wareneingangsfenster verwendete noch den alten, insgesamt
scrollenden Dialogaufbau. Buchungs-/Schliessaktion verschwanden mit dem
Formular; die Aktion zum Uebernehmen offener Mengen blieb ohne Umbruch.
Es verwendet jetzt den gemeinsamen DocumentDialog mit kurzem Kopf und
vollstaendiger bisheriger Beschreibung im scrollbaren Inhaltsbereich.
Titel, Mengen-/Datumspruefung, Restmengenberechnung und Schreibvertrag
bleiben unveraendert. Die feste Fusszeile steht ausserhalb des Formulars;
ihre Buchungsaktion ist ueber eine eindeutige form-ID nativ damit verbunden.
Der Buchungsbegriff und die Sperre nach unbekanntem Ergebnis bleiben erhalten.

Die explizite Mengenuebernahme bricht bei schmalen Fenstern um und erklaert,
dass sie nur Felder befuellt, nicht bucht. Ohne offene Positionen sind
Uebernahme und Buchung deaktiviert. Liefernotizen verwenden ein mehrzeiliges
Textfeld mit unveraendertem 2000-Zeichen-Limit und demselben getrimmten
Schreibwert. Ein Zeilenumbruch in der Notiz bucht nichts; Enter im
Referenzfeld loest die nativ verbundene Formularaktion aus.

Die vorhandenen Validierungsregeln werden mit noValidate durch die eigene
Pruefung sichtbar ausgegeben, statt am nativen Pflichtdatum unbemerkt zu
stoppen. Fehler erscheinen als fokussierter Alarm vor dem Formular.
Auch eine wiederholte gleiche Meldung kann neu fokussiert werden. Bestaetigte
Speicherung hat einen eigenen Erfolgshinweis; ein unbekannter Ausgang wird
nicht als Erfolg behandelt. Gesperrte Feldereignisse werden zusaetzlich im
Handler abgewehrt. Nach Unmount werden keine lokalen Erfolgs-/Fehlerzustände
oder Fokussierungen mehr gesetzt; ein bereits gestarteter Serveraufruf wird
dadurch nicht abgebrochen. Kein neuer Entwurfsspeicher.

15 neue direkte Faelle fuer festen Footer/Formularbezug, sichtbare Mengen-/
Datumsvalidierung, mehrzeilige Notizen, Korrektur vor Speicherung, drei
abgelehnte Schliesswege nach Fehler, unberuehrtes Schliessen, explizite
Mengenuebernahme, fehlende offene Positionen, spaete Antworten nach Unmount
und spaete Feldereignisse bei gesperrten Kontrollen. Die gezielte Diagnose
scheiterte vor der Korrektur mit sieben roten Faellen (nur dort 38 andere
Faelle herausgefiltert). Final alle 45 Faelle der bestehenden Suite gruen
(22,163 s), keine ausgelassen; darunter unveraenderte Beschaffungsintegration.
Zwei bestehende Strukturassertionen wurden an den gemeinsamen Schliessnamen
und den nativen form-Bezug angepasst, nicht fachlich gelockert.

Acht neue Chromium-Faelle: fuenf Fensterproben bei 1280/900/390/320 Pixeln
einschliesslich Touch-Emulation und Wechsel auf 320 x 480 mit grosser Schrift;
Keyboard-/Warte-/Erfolgsfall, leeres Datum mit Korrektur und keine offenen
Positionen. Die erste Browserpruefung fand in allen fuenf Layoutproben nur
86,469 Pixel Inhaltsbereich (drei weitere Faelle gruen). Der Kopftext wurde
daraufhin weiter verkuerzt; die vollstaendigen Hinweise und die Anforderung
von mindestens 100 Pixeln Inhaltsbereich blieben unveraendert. Danach alle
acht Faelle gruen (40,936 s), keine ausgelassenen oder instabilen Faelle.
Alle 14 finalen Bildanhaenge kontrolliert: elf unterschiedliche Bilder
vollstaendig angesehen und drei SHA1-identische Wiederholungen.

Die Pruefung umfasst feste Footerposition bei langem Scrollinhalt, Umbruch
der Mengenaktion, exakte rohe Eingaben nach Fehler/Resize, drei verworfene
Schliesswege, native Enter-Bedienung und den unveraenderten Teilmengen-
Schreibvertrag mit Bestellversion. Preise werden nicht neu angezeigt.
Der erste Gesamtprueflauf wurde wegen der letzten Kopftextkorrektur
kontrolliert beendet, nicht als bestanden gewertet; der abschliessende Lauf
ist auf dem finalen Produktstand neu gestartet. Seit dessen Beginn keine
Produktquelle mehr geaendert. Typecheck und gezielter/normaler Lint gruen.

Echte Komponenten mit isoliertem Testkonto und synthetischem Speicher-
Callback; ungeplante HTTP-Aufrufe sind gesperrt. Keine reale Lieferung,
Bestandsaenderung, OCR, Freigabe oder Zahlung abgenommen. Keine neue
Mengen-/Preis-/Steuer-/Serverregel, keine neue Ablage oder Route. Reale
API-/Mandanten-, physische Geraete- und Screenreaderabnahme bleiben offen.
Kein Installer oder Release.

Finale gemeinsame Chromium-Regression: alle 136 Faelle bestanden
(226,727 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 128 bisherigen und acht neue manuelle
Wareneingangsproben. Alle 14 finalen Bildanhaenge kontrolliert: elf
SHA1-identische, vorher vollstaendig gepruefte Anhaenge sowie drei erneut
angesehene Ansichten (Wartezustand, 390- und 320-Pixel-Lichtansicht).

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.460 Tests bestanden (431,781 s), keine ausgelassen. Darin alle 134
Arbeitsbereich-UI-Faelle (413,899 s) und alle 45 Faelle der bestehenden
manuellen Wareneingangs-/Beschaffungsintegration mit den 15 neuen Faellen.
Finales ignoriertes Protokoll: output/manual-receipt-final-beta-tests-2026-10-25.log.
Der zuvor beendete Lauf unter output/manual-receipt-beta-tests-2026-10-25.log
ist kein gruener Gesamtnachweis.

Alle 26 Scope-/Runner-Selbsttests, Inventar, Closure 398 und Routen-/
Arbeitsbereichsgrenze gruen. Alle zehn Release-Dokumentations-Selbsttests,
rein lesende Artefaktbeobachtung und Artefakthygiene bestanden.
Dokumentierte Kandidaten-Diffs geprueft, kein Staging. Die vier normalen
Release-Dateien sind SHA256-identisch zum vorherigen Stand. Kein neuer
Installer, realer Belegimport, physischer Mobil-/Screenreadertest,
zentrale API-/Mandantenabnahme oder Release.

## Lieferantenrechnung bewusst auslesen: Nachlauf vom 25.10.2026

Das bestehende ServerSupplierInvoiceDialog verwendet den gemeinsamen
DocumentDialog mit kompakter Kopfzeile, scrollbarem Inhalt und festem
Footer. Die Erfassungsaktion ist nativ ueber form mit dem Formular verbunden;
Enter kann die manuelle Erfassung ausloesen. Vollstaendige Hinweise bleiben
sichtbar im Inhalt und zugaenglich mit dem Fenster verknuepft.

Die Auswahl einer Originalrechnung startet keine Auswertung mehr und
veraendert keine Rechnungsangaben. Der vollstaendige Dateiname bleibt als
lesender, umbrechender Block sichtbar. Eine andere Datei entfernt nur den
alten Auswertungshinweis; bearbeitete Rechnungswerte bleiben erhalten.
Die getrennte Aktion "Rechnung lokal auslesen" startet den vorhandenen
Auswertungsdienst. Bei bereits geaenderten Rechnungsfeldern ist vorher eine
explizite Bestaetigung erforderlich. Ablehnen erhaelt Datei und rohe Werte.
Das Original bleibt fuer die Erfassung erforderlich; manuelle Angaben
koennen ohne vorherige Auswertung uebermittelt werden.

Die vorhandene Vorschlagslogik bleibt unveraendert: bei gleicher Zahl von
Positionen werden Werte nach Reihenfolge vorgeschlagen. Das ist keine neue
semantische Zuordnung oder automatische Rechnungspruefung. Der Hinweis
benennt die Reihenfolge und fordert den Originalvergleich. Nicht verfuegbare
Erkennungssicherheit wird als unbekannt statt als NaN-Prozent ausgegeben.
Ein Lesefehler fokussiert seine Meldung und laesst Datei/manuelle Werte
fuer weitere Bearbeitung verfuegbar.

Eine synchrone Sperre schuetzt gegen doppelte Auswertungsstarts sowie
spaete Feld-/Dateiereignisse. Waehrend Auslesen oder Speichern sind Eingaben
und Schliesswege gesperrt. Nach unbekanntem Schreibausgang bleiben Werte
und Original gesperrt sichtbar, drei Schliesswege schuetzen die lokale
Erfassung weiter; kein blinder zweiter Schreibaufruf. Bestaetigte Erfassung
erhaelt einen eigenen Erfolgshinweis ohne falsche Verwerfenwarnung.
Nach Unmount werden keine lokalen Antwort-/Fokuszustaende mehr gesetzt;
ein bereits gestarteter Aufruf wird dadurch nicht abgebrochen.

21 neue direkte Faelle fuer bewusste Auswertung, Ersetzen/Ablehnen,
Originalwechsel und exakten File-Vertrag, synchrone Sperre, Lesefehler,
spaete Ereignisse/Antworten, nativen Formularbezug, Fehlerfokus, unbekannte
Erkennungssicherheit und Fehlerschliessschutz. Die gezielte Diagnose fand
vor der Korrektur sechs rote Faelle (nur dort 40 andere herausgefiltert).
Nach der Korrektur alle 46 damaligen Faelle gruen; nach Ergaenzung des
Konfidenzfalls final alle 47 Faelle der bestehenden Suite bestanden
(6,620 s), keine ausgelassen; darin die vorhandene Beschaffungsintegration.
Bestehende Strukturassertionen verwenden den gemeinsamen Schliessnamen
und den nativen form-Bezug, ohne den Schreibvertrag zu lockern.

Acht neue Chromium-Faelle: fuenf Layoutproben bei 1280/900/390/320 Pixeln
einschliesslich Touch-Emulation und Wechsel auf 320 x 480 mit grosser Schrift;
explizite laufende Auswertung, manuelle Enter-Erfassung mit kontrollierter
Bestaetigung und Lesefehler. Der erste gezielte Lauf bestand vollstaendig
(21,415 s), keine ausgelassenen, unerwarteten oder instabilen Faelle.

Echte Komponenten und CSS mit isoliertem Testkonto; Auswertungsantwort und
Speicher-Callback sind synthetisch. Ungeplante HTTP-Aufrufe werden gesperrt.
Keine echte OCR-/Parser-, Norm-, Steuer-, Beleg-/zentrale API-/Mandanten-
oder physische Geraete-/Screenreaderabnahme. Mengen-/Preis-/Datumsregeln,
Originalpflicht, Rechnungsduplikatpruefung und Schreibdaten unveraendert.
Keine neue Route, Ablage, Abhaengigkeit oder Kandidatenausnahme.

Alle 14 Bildanhaenge des gezielten Laufs kontrolliert: zwoelf unterschiedliche
Ansichten vollstaendig angesehen, zwei SHA1-identische Wiederholungen.
Eine auffaellige 390-Pixel-Mausaufnahme wurde separat mit demselben Ablauf
nachgestellt: berechneter Stil sichtbar, Deckkraft 1, korrekter Treffpunkt
der Schaltflaeche und zwei SHA1-identische Nachaufnahmen mit lesbarem Knopf
vor/nach Wegbewegen des Mauszeigers. Keine weitere Produktkorrektur aus
dieser Probe abgeleitet; sie ersetzt keinen physischen Geraetetest.

Finale gemeinsame Chromium-Regression: alle 144 Faelle bestanden
(241,618 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 136 bisherigen und acht neue Rechnungsproben.
Alle 14 finalen neuen Bildanhaenge kontrolliert: 13 SHA1-identische, zuvor
vollstaendig gepruefte Anhaenge und die erneut angesehene Speicher-Warteansicht.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.481 Tests bestanden (404,449 s), keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle (402,962 s) und alle 47 Faelle der bestehenden
Lieferantenrechnungs-/Beschaffungsintegration. Seit Beginn des Gesamtlaufs
keine Produktquelle mehr geaendert. Ignoriertes finales Protokoll:
output/supplier-invoice-entry-beta-tests-2026-10-25.log.

Typecheck und gezielter/normaler Lint gruen. Alle 26 Scope-/Runner-Selbsttests,
Inventar, Closure 398 und Routen-/Arbeitsbereichsgrenze bestanden. Alle zehn
Release-Dokumentations-Selbsttests, rein lesende Artefaktbeobachtung und
Artefakthygiene gruen. Die vier normalen Release-Dateien sind SHA256-identisch
zum vorherigen Stand; kein neuer Installer oder Release.

## Rechnungshistorie: Nachlauf vom 25.10.2026

ServerInvoiceHistoryDialog verwendet jetzt den gemeinsamen DocumentDialog:
kurze Kopfzeile, vollstaendige zugaenglich verknuepfte Beschreibung im
scrollbaren Inhalt, feste Aktionen fuer Schliessen und Nachladen.
Die Historie bleibt ausdruecklich lesend und ohne Entwurfsspeicher.
Auch ein laufender Leseaufruf kann ueber Kopf, Footer oder Escape geschlossen
werden; keine Verwerfenwarnung fuer reine Einsicht.

Ein eigenstaendiger Inhaltsbesitzer je Rechnungs-ID verhindert, dass beim
Wechsel alte Eintraege kurz unter der neuen Rechnungsnummer erscheinen.
Anfragekennungen schuetzen spaete Antworten und Fehler; vor dem API-Aufruf
wird nach dem asynchronen Import erneut auf Gueltigkeit geprueft.
Die synchrone Ladesperre verhindert doppelte Seitenanforderungen und bleibt
auch nach StrictMode-Effektwiederholung bedienbar. Bereits gestartete
Leseaufrufe werden dadurch nicht abgebrochen.

Ein Nachladefehler steht vor dem erhaltenen Verlauf und erhaelt den Fokus.
Erneutes Laden verwendet denselben Cursor; bereits bekannte Ereignis-IDs
werden wie bisher nicht nochmals angehaengt. Ein Erstladefehler wird nicht
als leere Historie ausgegeben. Begruendungen erhalten ihre Zeilenumbrueche,
Dateinamen und IDs brechen vollstaendig um. Ungueltige Zeitangaben erscheinen
als nicht verfuegbar. Reihenfolge, Status-/Revisionswerte und freigegebene
Auditfelder werden unveraendert vom vorhandenen API-Vertrag uebernommen.

Zwoelf neue direkte Faelle, alle 17 Faelle der bestehenden Suite bestanden
(4,277 s), keine ausgelassen. Die gezielte Diagnose vor der Korrektur fand
vier rote Faelle bei damals 16 Faellen (zwoelf nur dort herausgefiltert).
Die DOM-Beobachtung beim Rechnungswechsel erfolgt vor passiven Effekten;
die anschliessende Assertion zur neuen Beschriftung wurde an die spaetere
Portal-Montage angepasst, das Verbot alter Eintraege blieb erhalten.

Acht neue Chromium-Faelle: fuenf Layoutproben bei 1280/900/390/320 Pixeln
einschliesslich Touch und Wechsel auf 320 x 480 mit grosser Schrift;
Schliessen eines laufenden Leseaufrufs, Erstfehler mit anschliessend leerem
Verlauf sowie Rechnungswechsel vor alter Antwort. Ein erster Lauf meldete
fuenf Fehler wegen eines im Test angenommenen, nicht vorhandenen Footer-
Datenattributs; der Selektor wurde auf die vorhandene Klasse dialog-footer
korrigiert. Kein Produktwechsel und keine gelockerte Anforderung an den
festen Footer. Danach alle acht Faelle gruen (26,203 s), keine ausgelassenen,
unerwarteten oder instabilen Faelle. Alle 14 Bildanhaenge kontrolliert:
elf unterschiedliche Ansichten vollstaendig angesehen, drei SHA1-identische.

Echte Komponenten und CSS mit isoliertem Testkonto und synthetischen
Historienseiten; ungeplante HTTP-Aufrufe gesperrt. Keine echten Auditdaten,
Belege, OCR, Freigabe, Zahlung oder zentrale API-/Mandantenabnahme.
Keine neue Route, API-Abfrageart, Ablage, Abhaengigkeit, Preis-/Mengen-/
Steuerregel oder Kandidatenausnahme. Physische Geraete- und Screenreader-
abnahme bleiben offen; kein Installer oder Release.

Finale gemeinsame Chromium-Regression: alle 152 Faelle bestanden
(239,839 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 144 bisherigen und acht neue Historienproben.
Alle 14 finalen neuen Bildanhaenge sind SHA1-identisch mit den bereits
vollstaendig kontrollierten gezielten Aufnahmen.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.493 Tests bestanden (412,914 s), keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle (411,344 s) und alle 17 Rechnungshistorienfaelle.
Seit Beginn dieses Gesamtlaufs keine Produktquelle mehr geaendert.
Ignoriertes finales Protokoll: output/invoice-history-beta-tests-2026-10-25.log.
Typecheck und gezielter/normaler Lint gruen. Alle 26 Scope-/Runner-Selbsttests,
Inventar, Closure 398 und Routen-/Arbeitsbereichsgrenze bestanden. Alle zehn
Release-Dokumentations-Selbsttests, rein lesende Artefaktbeobachtung und
Artefakthygiene gruen. Die vier normalen Release-Dateien sind SHA256-identisch
zum vorherigen Stand; kein neuer Installer oder Release.

## Bestellhistorie: Nachlauf vom 25.10.2026

ServerOrderHistoryDialog verwendet jetzt den gemeinsamen DocumentDialog
mit kompakter Kopfzeile, vollstaendigen zugaenglich verknuepften Hinweisen
im Inhalt und festem Footer. Schliessen und Nachladen bleiben beim Scrollen
erreichbar. Die Historie bleibt rein lesend, ohne Entwurfsspeicher und ohne
Verwerfenwarnung; laufende Leseaufrufe verhindern das Schliessen nicht.

Ein eigener Inhaltsbesitzer je Bestell-ID verhindert alte Eintraege unter
der Nummer einer anderen Bestellung, auch vor passiven Effekten.
Anfragekennungen pruefen vor und nach dem API-Leseaufruf die Gueltigkeit;
spaete Ergebnisse/Fehler veraendern kein geschlossenes oder anderes Fenster.
Eine synchrone Sperre verhindert doppelte Seitenanforderungen und bleibt
nach StrictMode-Effektwiederholung bedienbar. Laufende Aufrufe werden dadurch
nicht abgebrochen.

Nachladefehler erscheinen vor den erhaltenen Eintraegen mit Fokus.
Wiederholen verwendet denselben Cursor, vorhandene Ereignis-IDs werden
weiterhin nicht doppelt angehaengt. Ein Erstfehler ist keine leere Historie.
Begruendungen und Versandfehler erhalten Zeilenumbrueche; IDs, Empfaenger,
Nachbestellbezug und Lieferantenbestaetigungen brechen vollstaendig um.
Ungueltige Zeitangaben erscheinen als nicht verfuegbar. Historische Status-,
Revisions-, Mengen-, Preis- und Terminwerte sowie freigegebene Auditfelder
bleiben unveraendert. Keine neue Rundung, Waehrungsannahme oder Berechnung.

Zwoelf neue direkte Faelle; alle 19 Faelle der bestehenden Suite bestanden
(3,706 s), keine ausgelassen. Die gezielte Diagnose vor der Korrektur fand
vier rote Faelle (15 nur dort herausgefiltert). Getestet sind feste Aktionen,
Fehlerfokus mit erhaltenem Verlauf/Cursor, sofortiger Bestellwechsel,
drei Schliesswege, Mehrzeilentexte/Versand-/Bestaetigungsnachweise, ungueltige
Zeitangaben, doppelte Leseaktionen, spaete Antworten und StrictMode.
Die sieben bisherigen fachlichen Nachweisfaelle bleiben erhalten.

Acht neue Chromium-Faelle: fuenf Layoutproben bei 1280/900/390/320 Pixeln
einschliesslich Touch und Wechsel auf 320 x 480 mit grosser Schrift;
Schliessen beim Lesen, Erstfehler mit anschliessend leerem Verlauf und
Bestellwechsel vor alter Antwort. Alle acht im ersten gezielten Lauf gruen
(24,191 s), keine ausgelassenen, unerwarteten oder instabilen Faelle.
Nachladen/Enter-Wiederholung, unveraenderte historische Rechenwerte,
Versandnachweise und aeltere Bestaetigungsrevisionen werden geprueft.

Echte Komponenten und CSS mit isoliertem Testkonto und synthetischen
Historienseiten. Ungeplante HTTP-Aufrufe gesperrt; keine echten Auditdaten,
keine Bestellung, E-Mail, Lieferantenbestaetigung, Freigabe oder Zahlung
erzeugt. Keine neue Route, API-Abfrageart, Ablage, Abhaengigkeit oder
Kandidatenausnahme. Reale zentrale API-/Mandanten-/Auditdaten-, physische
Geraete- und Screenreaderabnahme bleiben offen; kein Installer oder Release.

Alle 14 Bildanhaenge kontrolliert: elf unterschiedliche Ansichten
vollstaendig angesehen und drei SHA1-identische Wiederholungen.
Finale gemeinsame Chromium-Regression: alle 160 Faelle bestanden
(244,860 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 152 bisherigen und acht neue Bestellhistorienproben.
Alle 14 finalen neuen Bildanhaenge sind SHA1-identisch mit den bereits
vollstaendig kontrollierten gezielten Aufnahmen.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.505 Tests bestanden (388,045 s), keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle (386,647 s) und alle 19 Bestellhistorienfaelle.
Seit Beginn dieses Gesamtlaufs keine Produktquelle mehr geaendert.
Ignoriertes finales Protokoll: output/order-history-beta-tests-2026-10-25.log.
Typecheck und gezielter/normaler Lint gruen. Alle 26 Scope-/Runner-Selbsttests,
Inventar, Closure 398 und Routen-/Arbeitsbereichsgrenze bestanden. Alle zehn
Release-Dokumentations-Selbsttests, rein lesende Artefaktbeobachtung und
Artefakthygiene gruen. Die vier normalen Release-Dateien sind SHA256-identisch
zum vorherigen Stand; kein neuer Installer oder Release.

## Zentrale Einkaufsanzeige: Nachlauf vom 25.10.2026

Die zentrale ServerProcurementView zeigt Bestell- und Rechnungsstatus auf
Deutsch. Unbekannte Zustaende bleiben als unbekannt sichtbar. Der Badge
benennt ausdruecklich den gespeicherten Abgleich; der aktuelle Vergleich
bleibt ueber die bestehende lesende Ansicht erreichbar. Als bezahlt markiert
ist keine neue Zahlungsbestaetigung oder Bankabstimmung.

Bestell- und Rechnungsbetraege verwenden ihre eigene API-Belegwaehrung,
mit explizitem Waehrungscode und zwei Nachkommastellen. Fehlende Waehrungen
werden nicht mehr als EUR ersetzt; unbrauchbare oder fuer diese Anzeige
zu grosse Zahlen werden nicht als null ausgegeben. Echte Nullwerte und
negative Betraege bleiben sichtbar. Dreistellige Grossbuchstabencodes
werden unveraendert angezeigt; das ist keine Waehrungsregisterpruefung.

Das bisherige Summieren der vollstaendigen Bestellwerte offener
Bestellzustaende wird nur noch bei vollstaendigen Angaben in derselben
Waehrung als gemeinsamer Betrag angezeigt. Gemischte Waehrungen erhalten
einen Hinweis ohne Scheinsumme; fehlende Angaben kennzeichnen den
Kennzahlenstand als unvollstaendig. Keine offenen Bestellungen erfinden
keine Waehrung. Das ist kein neuer Restmengen-/Restobligo-Algorithmus und
keine Waehrungsumrechnung. API-Werte und serverseitige Berechnung bleiben
unveraendert; keine neuen Schreib-, Preis-, Mengen- oder Steuerregeln.

Benannte Belegartikel, umbrechende Statusbadges und Aktionsbeschriftungen
passen in kleine Ansichten. Die zentrale Aktionsleiste nutzt die bereits
vorhandenen gemeinsamen Umbruchregeln. Originalbeleg-/Versandhinweise und
gesperrte Rechnungszahlen erhalten lesbare Dunkelmodusfarben. Bestehende
Rollenbedingungen, Aktionstitel, Schreibvertraege und Antwortsperren
wurden nicht veraendert.

15 neue direkte Faelle; alle 107 Faelle der Lieferantenrechnungs- und
Wareneingangssuiten im gezielten Lauf bestanden (18,751 s). Darin alle
62 Lieferantenrechnungs-/Anzeigefaelle und alle 45 Wareneingangsfaelle.
Die Diagnose vor der Korrektur fand vier rote Faelle (58 nur dort
herausgefiltert). Getestet sind alle bekannten Statuswerte, unbekannte
Zustaende, Belegwaehrungen, zwei Nachkommastellen, Null-/Negativwerte,
sieben unbrauchbare Zahlenformate, fehlende Waehrungen, gleichartige,
gemischte und leere offene Bestellmengen sowie unveraenderte Eingabedaten.

Acht neue Chromium-Faelle: fuenf Layoutproben bei 1280/900/390/320 Pixeln
einschliesslich Touch und Wechsel auf 320 x 480 mit grosser Schrift;
vier bewusst nachgeladene Waehrungs-/Leerstaende sowie Admin-/Team-Aktionen.
Der erste Lauf fand fuenf horizontale Ueberlaeufe (drei andere Faelle gruen).
Eine einzelne Diagnose bestaetigte den Befund; die zentrale Aktionsleiste
wurde an die vorhandenen Umbruchregeln angeschlossen. Keine Abschwaechung
der Anforderung an die Seitenbreite. Danach acht Faelle gruen (21,248 s).
Eine anschliessende Bildkontrolle fand zu dunkle Erfolgsfarbe; nach deren
Korrektur erneut alle acht gruen (23,643 s), keine ausgelassenen,
unerwarteten oder instabilen Faelle. Alle 14 finalen Bildanhaenge kontrolliert:
neun unterschiedliche Ansichten vollstaendig angesehen, fuenf SHA1-identische.

Der erste Gesamt- und gemeinsame Browserlauf wurde wegen der letzten
Kontrastkorrektur kontrolliert beendet und gilt nicht als Abschlussnachweis.
Das alte Protokoll output/procurement-readout-beta-tests-2026-10-25.log
belegt keinen bestandenen Gesamtlauf. Die Abschlusslaeufe starten nach der
letzten Produktkorrektur neu.

Echte Komponenten/CSS mit isoliertem Testkonto und synthetischen zentralen
Lesestaenden. Nur der erwartete Lieferschein-GET wird lokal beantwortet,
andere ungeplante HTTP-Aufrufe gesperrt. Keine echte Bestellung, Rechnung,
Freigabe, Zahlung, Bankabstimmung oder Belegauswertung abgenommen.
Keine neue Route, Datei, Ablage, Abhaengigkeit oder Kandidatenausnahme.
Reale zentrale API-/Mandanten-/Beleg-, physische Geraete- und Screenreader-
abnahme bleiben offen; kein Installer oder Release.

Finale gemeinsame Chromium-Regression: alle 168 Faelle bestanden
(297,440 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 160 bisherigen und acht neue Einkaufsanzeigeproben.
Alle 14 finalen neuen Bildanhaenge sind SHA1-identisch mit den bereits
vollstaendig kontrollierten finalen gezielten Aufnahmen.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.520 Tests bestanden (432,612 s), keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle (430,911 s) und alle 107 gezielten Beschaffungsfaelle.
Seit Beginn dieses Gesamtlaufs keine Produktquelle mehr geaendert.
Ignoriertes finales Protokoll: output/procurement-readout-final-beta-tests-2026-10-25.log.
Typecheck und gezielter/normaler Lint gruen. Alle 26 Scope-/Runner-Selbsttests,
Inventar, Closure 398 und Routen-/Arbeitsbereichsgrenze bestanden. Alle zehn
Release-Dokumentations-Selbsttests, rein lesende Artefaktbeobachtung und
Artefakthygiene gruen. Die vier normalen Release-Dateien sind SHA256-identisch
zum vorherigen Stand; kein neuer Installer oder Release.

## Responsive Lieferuebersicht: Nachlauf vom 26.10.2026

Die bestehende SupplierDeliveryOverview richtet ihre Darstellung jetzt nach
der Breite ihres eigenen Bereichs aus. Unter 1024 Pixeln erscheinen lesbare
Positionskarten, darueber die bisherige Tabelle. Damit passen die Karten
auch in schmale Bereiche eines grossen Fensters. Die breite Tabelle besitzt
einen benannten, per Tastatur erreichbaren horizontalen Scrollbereich;
die ganze Seite soll dabei nicht seitlich ueberlaufen.

Beide Ansichten nutzen dieselben unveraendert aufgebauten Lieferzeilen.
Bestellt, bestaetigt, angekommen und offen sind in den Karten einzeln
beschriftet. Mengen mit Nachkommastellen bleiben lesbar; die Mengenraster
passen ihre Spalten an den verfuegbaren Platz an. Lange Positions-, Projekt-
und Lieferantentexte brechen um. Die Ansicht enthaelt keine Preise.

Wunschtermine und vom Lieferanten bestaetigte Termine sind klar benannt,
einschliesslich unterschiedlich formulierter Ueberschreitungshinweise.
Die zugrunde liegende Datums-/Mengenberechnung und AB-Zuordnung bleiben
unveraendert. Eine AB erhoeht weiterhin keinen Warenempfang; fehlende oder
ungueltige Mengen werden nicht als null erfunden.

Such- und Statusfelder haben sichtbare Labels. Suche ignoriert Leerzeichen
an den Raendern; die Trefferzahl benennt den aktiven Statusfilter.
Filter zuruecksetzen leert Suche und Status gemeinsam. Filter bleiben bei
Breitenwechseln und neuen Lesestaenden erhalten. Leere Quelldaten und keine
passenden Treffer erhalten unterschiedliche Hinweise.

Neun neue direkte Faelle; alle 126 Faelle der vier gezielten Suiten
bestanden (26,596 s): elf UI-, acht vorhandene Lieferzeilen-, 62
Lieferantenrechnungs- und 45 Wareneingangsfaelle. Getestet sind Karten- und
Tabellenwerte, AB ohne Positionsmengen, aktuelle Ablehnung ohne Rueckgriff
auf aeltere Bestaetigung, ungueltige/Ueberlieferungsmengen, Such-/Reset- und
Leerzustaende, benannte Regionen, Tabellenkoepfe und aktualisierte Eingaben.
Die Diagnose vor der Korrektur fand vier rote Faelle; sieben weitere waren
nur dort herausgefiltert. Die endgueltigen Laeufe lassen keinen Fall aus.

Acht neue Chromium-Faelle pruefen 1280/900/390/320 Pixel und Touch,
Dunkelmodus sowie 320 x 480 mit 24-Pixel-Grundschrift. Dazu schmaler
Inhaltsbereich auf grossem Bildschirm, Tastatur-Scroll der breiten Tabelle,
Wunsch-/Bestaetigungs-/Mengenfilter, Reset per Enter, neue Empfangsstaende,
leere Daten, unveraenderte Quelle und ausbleibende HTTP-Schreibzugriffe.
Die inaktive Darstellung ist aus dem Browser-Zugaenglichkeitsbaum entfernt.

Im ersten Lauf bestanden sieben Faelle; ein ungenauer Text-Selektor traf
zusaetzlich die versteckte Tabelle. Er wurde auf die sichtbare Kartenliste
begrenzt. Die anschliessende Bildkontrolle fand unguenstige Mengen- und
Tabellenkopf-Umbrueche und eine zu grosse Positionsueberschrift. Adaptive
Mengenspalten, zusammengehaltene Zahlen/Tabellenkoepfe und eine einheitliche
Ueberschriftgroesse korrigieren dies. Ein zusaetzlicher DOM-Range-Nachweis
prueft, dass die Zahl 10,125 in schmalen Karten nicht auf mehrere Zeilen
verteilt wird; die Anforderung an ueberlauffreie Seiten wurde beibehalten.

Nach der letzten Produktkorrektur alle acht gezielten Chromium-Faelle
bestanden (23,184 s), keine ausgelassenen, unerwarteten oder instabilen
Faelle. Alle 14 finalen Bildanhaenge kontrolliert: zehn unterschiedliche
Ansichten angesehen, vier SHA1-identische Dunkelmodus-Wiederholungen.

Zwei vorzeitig gestartete Gesamtlaeufe und ein gemeinsamer Browserlauf
wurden fuer die anschliessenden Layoutkorrekturen gezielt beendet. Die
Protokolle output/delivery-overview-beta-tests-2026-10-26.log und
output/delivery-overview-final-beta-tests-2026-10-26.log sind keine
Abschlussbelege. Endgueltige Gesamtnachweise starten nach vollstaendiger
Bildkontrolle auf unveraenderter Produktquelle.

Die Browserprobe verwendet echte Komponente und CSS mit synthetischen
Lesedaten; ungeplante API-Anfragen sind gesperrt. Keine neue Datei, Route,
Ablage, Abhaengigkeit, Preis-/Mengen-/Steuerregel oder Schreiboperation.
Reale zentrale API-/Mandanten-/Beleg-, physische Geraete- und Screenreader-
abnahme bleiben offen; kein neuer Installer oder Release.

Finale gemeinsame Chromium-Regression: alle 176 Faelle bestanden
(307,647 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 168 bisherigen und acht neue Lieferuebersichts-
proben. Alle 14 finalen neuen Bildanhaenge sind SHA1-identisch mit den
bereits vollstaendig kontrollierten finalen gezielten Aufnahmen.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.529 Tests bestanden (434,090 s), keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle (432,547 s) und alle 126 gezielten Liefer-/Einkaufs-
faelle. Seit Beginn dieses Gesamtlaufs keine Produktquelle mehr geaendert.
Ignoriertes finales Protokoll: output/delivery-overview-reviewed-beta-tests-2026-10-26.log.
Typecheck und gezielter/normaler Lint gruen. Alle 26 Scope-/Runner-Selbsttests,
Inventar, Closure 398 und Routen-/Arbeitsbereichsgrenze bestanden. Alle zehn
Release-Dokumentations-Selbsttests, rein lesende Artefaktbeobachtung und
Artefakthygiene gruen. Die vier normalen Release-Dateien sind SHA256-identisch
zum vorherigen Stand; kein neuer Installer oder Release.

## Lieferantenbestaetigung erfassen: Nachlauf vom 26.10.2026

Das vorhandene Formular nutzt jetzt den gemeinsamen DocumentDialog mit
kompaktem Kopf, verschieb-/skalierbarem Fenster und festem Formular-Footer.
Schliessen und verbindliche Erfassung bleiben ausserhalb des scrollenden
Inhalts erreichbar. Die Felder ordnen sich nach ihrer Inhaltsbreite an;
feste schmale Betragsspalten entfallen. Bezeichnung, Bestellbezug und
Lieferantenangaben bleiben auf kleinen Flaechen lesbar.

Das ausgewaehlte Versandprotokoll hat eine separate, umbrechende Anzeige
von Bestellrevision, Zeitpunkt und Empfaenger. Die vorhandene Auswahlregel
fuer SENT/RECORDED und Altstaende ohne Status bleibt unveraendert; wartende
Versandauftraege werden nicht als bereits versendet ausgegeben. Ohne
geeignete Auswahl erscheint ein Hinweis, die Erfassung ist gesperrt.
Fehlende/ungueltige Protokollzeiten werden als nicht verfuegbar bezeichnet.

Hinweise/Abweichungsgruende sind mehrzeilig. Der Inhalt erklaert die Grenze
dieses manuellen Kopfformulars: keine bestaetigten Positionsmengen und
kein Wareneingang. Die bisherigen Betrags-, Waehrungs-, Datums-, Annahme-/
Ablehnungs- und Bestellversionsdaten des Schreibvertrags bleiben erhalten.
Ein ungueltiges Quelldatum erzeugt eine Validierungsmeldung statt einer
Ausnahme beim Formatieren. Die fachliche Datumsbedingung bleibt dieselbe.

Formularaenderungen einschliesslich der ausdruecklichen Bestaetigung
werden vom gemeinsamen Schliessschutz erfasst. Footer, X und Escape nutzen
denselben Ablauf. Abgelehntes Schliessen behaelt alle Eingaben; unveraenderte
Formulare und bestaetigte Erfolge benoetigen keine falsche Verwerfungsfrage.
Jede bearbeitete Lieferantenangabe erfordert erneut die vorhandene
ausdrueckliche Bestaetigung. Keine neue Entwurfsablage oder Wiederaufnahme.

Fehler stehen vor den Feldern und erhalten auch bei wiederholter
Validierung den Fokus. Waehrend des Schreibens sind Felder/Schliessen
gesperrt; synchrone Sperren weisen doppelte Abgabe und spaete Feldereignisse
zurueck. Nach einem Schreibversuch bleibt eine erneute Erfassung gesperrt.
Unbestaetigte Ergebnisse behalten die Eingaben und verlangen die Pruefung
des Serverbestands. Bestaetigter Erfolg benennt das Ergebnis und den
Schutz vor erneuter Erfassung. Nach dem Aushaengen keine spaeten
Zustandsaenderungen des Formulars.

13 neue direkte Faelle, bestehende Suite jetzt 15 Faelle. Alle 70 Faelle
von Bestaetigungs-, Wareneingangs- und Lieferuebersichtssuite im ersten
gezielten Lauf bestanden (15,221 s). Nach dem zusaetzlichen Fall zum
ungueltigen Quelldatum alle 15 Bestaetigungsfaelle bestanden (5,908 s).
Die Diagnose vor der Umstellung fand neun rote Faelle, einen gruenen;
vier weitere waren nur dort herausgefiltert. Abschlusslaeufe lassen
keinen Test aus.

Geprueft sind gemeinsamer Rahmen/feste Aktionen/nativer Formularbezug,
mehrzeilige Notizen, wiederholter Fehlerfokus, drei abgelehnte
Schliesswege, unveraendertes Schliessen, erneute Bestaetigung fuer alle
sieben Lieferantenfelder, gleichzeitige Schreib-/Feld-/Schliesssperren,
Fehler ohne Wiederholung, erfolgreicher Abschluss, Ablehnung mit leerem
Termin und unveraenderter Nutzlast sowie fehlendes Versandprotokoll.

Acht neue Chromium-Faelle: 1280/900/390/320 Pixel und Touch,
Dunkelmodus und Wechsel auf 320 x 480 mit 24-Pixel-Grundschrift,
lange Empfaenger, erhaltene Eingaben und feste Aktionen ohne Seiten-/
Inhaltsueberlauf. Native Enter-Abgabe prueft die ausgewaehlte alte
Versandrevision, Komma-Betrag, normalisierte Waehrung, mehrzeilige Notiz,
leeren Termin und unveraenderte aktuelle Bestellversion. Weitere Proben
pruefen laufenden Schreibschutz, bestaetigten Erfolg ohne Schliesswarnung,
unbestaetigten Ausgang mit drei abgelehnten Schliesswegen und einen
leeren Versandbestand ohne Schreibmoeglichkeit.

Im ersten gezielten Browserlauf alle acht Faelle gruen (23,765 s).
Die Bildkontrolle fand einen vorzeitigen roten Rahmen am noch leeren
Pflichtfeld. Die bestehende globale Gestaltung fuer input:invalid wurde
durch ein neues required-Attribut ausgeloest, obwohl das Formular bewusst
selbst validiert. Die Bestaetigungsnummer ist jetzt ueber aria-required
als erforderlich gekennzeichnet; aria-invalid wird erst nach einem
entsprechenden Validierungsfehler gesetzt. Der bestehende Schreibschutz
fuer fehlende Nummern bleibt erhalten. Ein direkter Test prueft den
zunaechst neutralen und anschliessend ungueltigen Zugaenglichkeitszustand.

Danach alle 15 direkten Faelle gruen (6,771 s) und erneut alle acht
gezielten Chromium-Faelle bestanden (23,127 s), keine ausgelassenen,
unerwarteten oder instabilen Faelle. Alle zwoelf finalen Bildanhaenge
kontrolliert: acht unterschiedliche Ansichten, vier SHA1-identische
Wiederholungen. Zehn Aufnahmen blieben zum ersten gezielten Lauf identisch,
eine weitere entspricht einer bereits angesehenen Dunkelmodusaufnahme;
die korrigierte Ansicht ohne Versandprotokoll wurde neu angesehen.

Der erste Gesamtlauf bestand bereits mit 176 Suiten / 2.542 Tests
(423,317 s; Arbeitsbereich-UI 421,289 s), belegt aber den Stand vor der
letzten Pflichtfeldkorrektur. Das Protokoll
output/supplier-confirmation-final-beta-tests-2026-10-26.log ist kein
Abschlussnachweis des aktuellen Quellstands. Auch die erste gemeinsame
184-Faelle-Browserpruefung gehoert zum vorherigen Stand. Endgueltige
Gesamtlaeufe starten nach vollstaendiger Kontrolle der korrigierten Bilder;
seitdem keine Produktquelle geaendert.

Echte Komponente/CSS mit isoliertem Testkonto und synthetischen Angaben,
kontrollierte Rueckgabeverzoegerung/-fehler, keine echte Lieferanten-
bestaetigung gespeichert oder versendet. Ungeplante API-Anfragen gesperrt.
Keine neue Datei, Route, Abhaengigkeit, Ablage, Mengen-/Preis-/Steuerregel,
Rollenbedingung oder API-Schreibart. Reale zentrale API-/Mandanten-/Beleg-,
physische Geraete- und Screenreaderabnahme bleiben offen; kein neuer
Installer oder Release.

Finale gemeinsame Chromium-Regression nach der Pflichtfeldkorrektur:
alle 184 Faelle bestanden (293,227 s), keine ausgelassenen, unerwarteten
oder erst nach Wiederholung gruenen Faelle. Darin alle 176 bisherigen und
acht neue Bestaetigungsproben. Alle zwoelf finalen Bildanhaenge kontrolliert:
elf SHA1-identisch mit den finalen gezielten Aufnahmen, eine abweichende
mobile Ansicht erneut angesehen und unveraendert lesbar/ueberlauffrei.

Finaler normaler Gesamtlauf nach der Pflichtfeldkorrektur mit zwei Workern:
alle 176 Pflichtsuiten / 2.542 Tests bestanden (414,437 s), keine
ausgelassen; darin alle 134 Arbeitsbereich-UI-Faelle (412,685 s) und
alle 71 Faelle der drei direkt betroffenen Bestaetigungs-/Wareneingangs-/
Lieferuebersichtssuiten. Seit Beginn dieses Gesamtlaufs keine Produktquelle
mehr geaendert. Ignoriertes finales Protokoll:
output/supplier-confirmation-reviewed-beta-tests-2026-10-26.log.
Typecheck und gezielter/normaler Lint gruen. Alle 31 Scope-/Runner-/
Arbeitsbereichs-Selbsttests, Inventar, Closure 398 und Routen-/Arbeitsbereichs-
grenze bestanden. Alle zehn Release-Dokumentations-Selbsttests, rein lesende
Artefaktbeobachtung und Artefakthygiene gruen. Die vier normalen Release-
Dateien sind SHA256-identisch zum vorherigen Stand; kein neuer Installer
oder Release.

## Liefertermin aendern: Nachlauf vom 26.10.2026

Das bestehende Terminformular nutzt jetzt den gemeinsamen DocumentDialog
mit kompaktem Kopf, verschieb-/skalierbarem Fenster und festem Formular-
Footer. Schliessen und verbindliches Aendern liegen ausserhalb des
scrollenden Inhalts. Datum, mehrzeilige Begruendung und Bestaetigung
passen auch in schmale Fenster; keine feste Feldbreite.

Ein beschrifteter Terminvergleich zeigt bisheriges Datum und geplantes
Datum getrennt. Ein fehlender bisheriger Termin ist als nicht hinterlegt
erkennbar, ein noch leerer neuer Termin als noch nicht gewaehlt. Bewusstes
Entfernen eines vorhandenen Datums wird ausdruecklich benannt. Ungueltige
Quelldaten erfinden keinen gueltigen Termin, sondern verlangen Pruefung.
Gueltige Datumsangaben besitzen maschinenlesbare time-Elemente.

Begruendungen sind mehrzeilig und behalten interne Zeilenumbrueche.
Das Pflichtfeld ist ueber aria-required gekennzeichnet, ohne vorzeitigen
nativen Fehlerrahmen. Die bisherige Pflicht zu tatsaechlicher Aenderung,
gueltigem Datum oder bewusster Entfernung, maximal 500 Zeichen Begruendung
und ausdruecklicher Bestaetigung bleibt erhalten. Datum und Begruendung
setzen die vorhandene Bestaetigung nach jeder Aenderung zurueck.

Bearbeitete Angaben einschliesslich der Bestaetigung nutzen den gemeinsamen
Schliessschutz fuer Footer, X und Escape. Abgebrochenes Schliessen behaelt
die Eingaben. Unveraendertes Schliessen und bestaetigter Erfolg verursachen
keine falsche Verwerfungsfrage. Fehler erscheinen vor den Feldern und
erhalten auch bei wiederholter Validierung den Fokus.

Synchrone Sperren ergaenzen die vorhandene Einmalabgabe. Waehrend eines
Schreibversuchs werden Felder und Schliessen gesperrt; doppelte Abgabe und
spaete Feldereignisse werden zurueckgewiesen. Auch nach einem unbestaetigten
Ergebnis kein zweiter Versuch aus diesem Formular: Eingaben bleiben
erhalten, der Serverbestand muss geprueft werden. Ein bestaetigter Erfolg
ist erkennbar und wird fuer den Schliessschutz als gespeichert markiert.
Nach dem Aushaengen keine spaeten Zustandsaenderungen.

Zwoelf neue direkte Faelle, bestehende Terminsuite jetzt 16 Faelle.
Alle 61 Faelle der Termin- und Wareneingangssuite im gezielten Lauf
bestanden (14,937 s). Darin der bestehende integrierte Terminwechsel ueber
die ServerProcurementView mit anschliessender Bestandsaktualisierung.
Die Diagnose vor der Umstellung fand acht rote Faelle und einen gruenen;
sieben weitere waren nur dort herausgefiltert. Der bestehende Test fuer
Doppelabgabe findet das Formular jetzt ueber sein Datumsfeld, weil die
Abgabeaktion korrekt ausserhalb des Formularinhalts steht.

Geprueft sind fester Footer mit nativem Formularbezug, alter/neuer Termin,
mehrzeilige Begruendung ohne vorzeitigen Fehlerzustand, wiederholter
Fehlerfokus, drei abgelehnte Schliesswege, unveraendertes Schliessen,
Sperren bei laufender und unbestaetigter Abgabe, Erfolg, Entfernung,
erneute Bestaetigung nach Datumswechsel sowie fehlende/ungueltige Quelle.
Datums-/Begruendungsregeln, Bestellrevision und API-Nutzlast unveraendert.

Acht neue Chromium-Faelle bestanden (26,529 s), keine ausgelassenen,
unerwarteten oder instabilen Faelle. Fuenf Layoutproben bei
1280/900/390/320 Pixeln und Touch, Dunkelmodus sowie Wechsel auf
320 x 480 mit 24-Pixel-Grundschrift. Vergleich und Eingaben bleiben
erhalten, Aktionen erreichbar und Seite/Inhalt ohne horizontalen
Ueberlauf. Weitere Proben pruefen native Enter-Abgabe einer bewussten
Entfernung mit mehrzeiliger Begruendung und exakter Bestellversion,
gesperrte Doppelabgabe/Schliesswege, bestaetigten Erfolg ohne Warnung,
unbestaetigten Ausgang mit drei abgebrochenen Schliesswegen sowie
fehlendes Ursprungsdatum und erstmalige Terminplanung.

Alle zwoelf gezielten Bildanhaenge kontrolliert: zehn unterschiedliche
Ansichten angesehen, zwei SHA1-identische Wiederholungen. Erst danach
starten die endgueltigen Gesamtlaeufe; seitdem keine Produktquelle
geaendert.

Echte Komponente und CSS mit isoliertem Testkonto, synthetischen Daten
und kontrolliertem Schreib-Callback. Keine echte Bestellung veraendert
und keine Lieferantennachricht versendet; ungeplante API-Anfragen gesperrt.
Keine neue Datei, Route, Abhaengigkeit, Entwurfsablage, Rollenbedingung,
API-Schreibart, Preis-/Mengen-/Steuerregel oder Terminberechnung.
Reale zentrale API-/Mandanten-/Beleg-, physische Geraete- und Screenreader-
abnahme bleiben offen; kein neuer Installer oder Release.

Finale gemeinsame Chromium-Regression: alle 192 Faelle bestanden
(351,067 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 184 bisherigen und acht neue Terminproben.
Alle zwoelf finalen Bildanhaenge kontrolliert: acht SHA1-identisch mit
den gezielten Aufnahmen, eine weitere identisch mit einer bereits
angesehenen Dunkelmodusaufnahme, drei abweichende Desktop-/Mobilansichten
erneut angesehen und unveraendert lesbar/ueberlauffrei.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.554 Tests bestanden (436,019 s), keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle (433,971 s) und alle 61 gezielten Termin-/
Wareneingangsfaelle. Seit Beginn dieses Gesamtlaufs keine Produktquelle
mehr geaendert. Ignoriertes finales Protokoll:
output/order-date-reviewed-beta-tests-2026-10-26.log.
Typecheck und gezielter/normaler Lint gruen. Alle 31 Scope-/Runner-/
Arbeitsbereichs-Selbsttests, Inventar, Closure 398 und Routen-/Arbeitsbereichs-
grenze bestanden. Alle zehn Release-Dokumentations-Selbsttests, rein lesende
Artefaktbeobachtung und Artefakthygiene gruen. Die vier normalen Release-
Dateien sind SHA256-identisch zum vorherigen Stand; kein neuer Installer
oder Release.

## Bestellversand protokollieren: Nachlauf vom 26.10.2026

Das bestehende manuelle Versandprotokoll nutzt jetzt den gemeinsamen
DocumentDialog mit kompaktem Kopf, verschieb-/skalierbarem Fenster und
festem Formular-Footer. Schliessen und verbindliche Protokollierung bleiben
ausserhalb des scrollenden Inhalts erreichbar. Versandweg und PDF-Format
ordnen sich nach Inhaltsbreite an; Notizen sind mehrzeilig.

Der sichtbare Hinweis erklaert, dass diese Aktion keine E-Mail verschickt,
sondern bereits ausserhalb der App erfolgten Versand oder Uebergabe
dokumentiert. Bestellung und Revision bleiben erkennbar. Der volle
Empfaenger wird zusaetzlich umbrechend angezeigt, damit auch lange Angaben
vollstaendig geprueft werden koennen. Ein leerer Empfaenger wird benannt,
ohne vor der ersten Validierung einen Fehlerzustand zu erfinden.

Rein lesender Abgleich mit dem bestehenden API-Client und Servercode:
der dispatches-Endpunkt speichert RECORDED mit Snapshot und Auditdaten;
der gesonderte email-dispatches-Endpunkt legt QUEUED mit Versandauftrag an.
Kein Backendcode geaendert oder echter Auftrag ausgefuehrt. Dies ist eine
Quellcodepruefung, keine Abnahme von Datenbank oder Mailzustellung.

Empfaenger bleiben wie bisher freie Textangaben fuer E-Mail, Portal,
persoenliche Uebergabe oder andere Wege. Keine neue E-Mail-Pflichtregel
fuer dieses manuelle Protokoll. Die bisherigen Grenzen von 320 Zeichen
fuer den Empfaenger und 500 Zeichen fuer Notizen, Trimmen an den Raendern,
Bestellversion, vier Versandwege, zwei PDF-Ausrichtungen und ausdrueckliche
Bestaetigung bleiben erhalten. Die bestehende Druckvoreinstellung wird
weiter gelesen; die Auswahl fuer ein Protokoll aendert diese Einstellung
nicht.

Alle vier bearbeitbaren Versandangaben setzen die Bestaetigung erneut
zurueck. Der gemeinsame Schliessschutz beruecksichtigt auch das
Bestaetigungsfeld. Footer, X und Escape behalten Eingaben bei abgelehntem
Schliessen; unveraendertes Schliessen und bestaetigter Erfolg verursachen
keine falsche Verwerfungsfrage. Fehler stehen vor den Feldern und erhalten
auch bei wiederholter Validierung den Fokus.

Synchrone Eingabe-/Abgabe-/Schliesssperren ergaenzen die bisherige
Einmalprotokollierung. Waehrend des Schreibens sind Felder und Schliessen
gesperrt, doppelte Abgabe und spaete Feldereignisse werden zurueckgewiesen.
Nach einem unbestaetigten Ausgang bleibt ein zweiter Versuch gesperrt;
die erhaltenen Eingaben und der Serverbestand muessen geprueft werden.
Bestaetigter Erfolg benennt das gespeicherte Protokoll und markiert die
Angaben fuer den Schliessschutz als gespeichert. Keine spaeten
Zustandsaenderungen nach dem Aushaengen.

Zwoelf neue direkte Faelle, bestehende Versandsuite jetzt 14 Faelle.
Alle 74 Faelle von Versand-, Wareneingangs- und Lieferantenbestaetigungssuite
im gezielten Lauf bestanden (16,749 s), darunter die bestehende integrierte
Protokollierung mit anschliessender Bestandsaktualisierung. Die Diagnose
vor der Umstellung fand acht rote Faelle; sechs weitere waren nur dort
herausgefiltert. Abschlusslaeufe lassen keinen Fall aus.

Geprueft sind gemeinsamer Rahmen/feste Aktionen/nativer Formularbezug,
mehrzeilige Notizen, neutraler Pflichtfeldzustand, wiederholter Fehlerfokus,
drei abgelehnte Schliesswege, unveraendertes Schliessen, erneute
Bestaetigung fuer alle vier Felder, laufende und unbestaetigte Abgabe ohne
Wiederholung, bestaetigter Erfolg, volle Empfaengeranzeige, persoenliche
Uebergabe mit Querformat und die bestehende Druckvoreinstellung.

Acht neue Chromium-Faelle bestanden (28,278 s), keine ausgelassenen,
unerwarteten oder instabilen Faelle. Fuenf Layoutproben bei
1280/900/390/320 Pixeln und Touch, Dunkelmodus sowie Wechsel auf
320 x 480 mit 24-Pixel-Grundschrift. Lange Empfaenger bleiben vollstaendig
lesbar, Eingaben/Formatauswahl erhalten, Aktionen erreichbar und
Seite/Inhalt ohne horizontalen Ueberlauf. Native Enter-Abgabe prueft
persoenliche Uebergabe mit freier Kontaktangabe, mehrzeiliger Notiz,
Querformat und exakter Bestellversion. Weitere Proben pruefen laufende
Sperren, Erfolg ohne Schliesswarnung, unbestaetigten Ausgang mit drei
abgelehnten Schliesswegen sowie fehlenden Empfaenger mit anschliessender
Validierung und unveraendertem Schliessen.

Alle zwoelf gezielten Bildanhaenge kontrolliert: acht unterschiedliche
Ansichten angesehen, vier SHA1-identische Wiederholungen. Erst danach
starten die endgueltigen Gesamtlaeufe; seitdem keine Produktquelle geaendert.

Echte Komponente und CSS mit isoliertem Testkonto, synthetischen Angaben
und kontrolliertem Callback; keine echte Bestellung/Protokollierung
gespeichert und keine E-Mail versendet. Ungeplante API-Anfragen gesperrt.
Keine neue Datei, Route, Abhaengigkeit, Entwurfsablage, Rollenbedingung,
API-Schreibart, Preis-/Mengen-/Steuerregel oder Druckvoreinstellungsregel.
Reale zentrale API-/Mandanten-/Beleg-, physische Geraete- und Screenreader-
abnahme bleiben offen; kein neuer Installer oder Release.

Finale gemeinsame Chromium-Regression: alle 200 Faelle bestanden
(327,772 s), keine ausgelassenen, unerwarteten oder erst nach Wiederholung
gruenen Faelle. Darin alle 192 bisherigen und acht neue Versandproben.
Alle zwoelf finalen Bildanhaenge kontrolliert: elf SHA1-identisch mit den
gezielten Aufnahmen, eine abweichende schmale Ansicht erneut angesehen
und unveraendert lesbar/ueberlauffrei.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.566 Tests bestanden (424,258 s), keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle (422,221 s) und alle 74 gezielten Versand-/
Wareneingangs-/Lieferantenbestaetigungsfaelle. Seit Beginn dieses
Gesamtlaufs keine Produktquelle mehr geaendert. Ignoriertes finales
Protokoll: output/order-dispatch-reviewed-beta-tests-2026-10-26.log.
Typecheck und gezielter/normaler Lint gruen. Alle 31 Scope-/Runner-/
Arbeitsbereichs-Selbsttests, Inventar, Closure 398 und Routen-/Arbeitsbereichs-
grenze bestanden. Alle zehn Release-Dokumentations-Selbsttests, rein lesende
Artefaktbeobachtung und Artefakthygiene gruen. Die vier normalen Release-
Dateien sind SHA256-identisch zum vorherigen Stand; kein neuer Installer
oder Release.

## Bestellung per E-Mail beauftragen: Nachlauf vom 26.10.2026

Der vorhandene E-Mail-Dialog nutzt jetzt den gemeinsamen DocumentDialog
mit kompaktem Kopf, verschieb-/skalierbarem Fenster und festem Formular-
Footer. Schliessen und verbindliches Beauftragen bleiben ausserhalb des
scrollenden Inhalts erreichbar. Die Begleitnotiz ist mehrzeilig.

Eine beschriftete Pruefanzeige zeigt den vollstaendigen Empfaenger in
der bereits bestehenden normalisierten Schreibweise sowie den getrimmten
Betreff. Bei leerem Betreff wird die vorhandene serverseitige Ergaenzung
aus der Bestellung benannt; kein fertiger Betreff wird erfunden. Fehlender
Empfaenger bleibt vor der ersten Validierung neutral erkennbar. Die
bestehende E-Mail-Eingabevalidierung und die Grenzen von 254/200/500 Zeichen
fuer Empfaenger/Betreff/Notiz bleiben erhalten.

Die Rueckmeldung bestaetigt die gespeicherte Auftragserfassung und
verweist auf den tatsaechlichen Versandstatus der Bestellung. Sie behauptet
weder bereits erfolgten Mailversand noch Zustellung. Der allgemeine Hinweis
zur Wiederholung wird durch eine klare Unterscheidung von Auftrag und
Zustellung ersetzt. Rein lesende Kontrolle der bestehenden Serverroute:
die Anlage erzeugt QUEUED; ein separater Worker verarbeitet den Versand
mit begrenzten Versuchen. Keine Route, Wiederholungsregel oder
Mailserverkonfiguration veraendert oder live ausgefuehrt.

Der vorhandene Schliessschutz fuer bearbeitete Angaben wird ueber den
gemeinsamen Rahmen weiter genutzt, einschliesslich des bereits getesteten
Footer-Abbruchs mit anschliessender bewusster Bestaetigung. X und Escape
nutzen denselben Ablauf. Fehler stehen vor den Feldern und erhalten auch
bei wiederholter Validierung den Fokus. Bestaetigter Erfolg markiert die
Angaben als gespeichert und verursacht keine falsche Verwerfungsfrage.

Synchrone Eingabe-/Abgabe-/Schliesssperren ergaenzen die vorhandene
Einmalbeauftragung. Waehrend des Schreibens keine Feld-/Schliessaenderung,
auch bei spaeten Ereignissen. Nach einem unbestaetigten Ausgang kein
zweiter Auftrag aus diesem Formular; Angaben bleiben erhalten, der
Serverbestand muss geprueft werden. Nach dem Aushaengen keine spaeten
Zustandsaenderungen.

Der Auftragsschluessel wird nun einmalig im Zustandsinitialisierer
erzeugt. Der bisherige Ref hatte den verwendeten Schluessel bereits
stabil gehalten, rief den Generator jedoch bei jedem Render erneut auf
und verwarf die neuen Werte. Ein direkter Test belegt diese unnoetigen
Neuerzeugungen vor der Korrektur (sechs statt einem Aufruf im Szenario)
und prueft jetzt den unveraenderten Schluessel nach Bearbeitung,
Validierung und Abgabe. Generator, Format, Fallback und API-Nutzlast
bleiben gleich. Keine neue Idempotenz- oder SMTP-Zustellgarantie.

Zwoelf neue direkte Faelle, bestehende E-Mail-Suite jetzt 15 Faelle.
Alle 74 Faelle der E-Mail-, Wareneingangs- und manuellen Versandsuite
im gezielten Lauf bestanden (15,759 s). Die Diagnose vor der Umstellung
fand acht rote Faelle; sieben weitere waren nur dort herausgefiltert.

Geprueft sind gemeinsamer Rahmen/feste Aktionen/nativer Formularbezug,
mehrzeilige Begleitnotiz, volle Pruefanzeige, Fehlerfokus, X-/Escape-Abbruch,
unveraendertes Schliessen, erneute Bestaetigung fuer alle vier Felder,
laufende und unbestaetigte Abgabe ohne Wiederholung, Erfolg ohne falsche
Zustellbehauptung, normalisierte Empfaengerangabe, leerer optionaler Betreff,
Druckvoreinstellung und einmalige Schluesselerzeugung.

Acht neue Chromium-Faelle bestanden (26,461 s), keine ausgelassenen,
unerwarteten oder instabilen Faelle. Fuenf Layoutproben bei
1280/900/390/320 Pixeln und Touch, Dunkelmodus sowie Wechsel auf
320 x 480 mit 24-Pixel-Grundschrift. Lange Pruefangaben bleiben lesbar,
Eingaben und Ausrichtung erhalten, Aktionen erreichbar und Seite/Inhalt
ohne horizontalen Ueberlauf. Native Enter-Abgabe prueft normalisierte
E-Mail-Adresse, automatischen Betreff, mehrzeilige Notiz, Querformat,
Auftragsschluessel und exakte Bestellversion. Weitere Proben pruefen
Sperren, Auftragsbestaetigung ohne Zustellbehauptung, unbestaetigten Ausgang
mit drei abgelehnten Schliesswegen sowie einen fehlenden Empfaenger.

Alle zwoelf gezielten Bildanhaenge kontrolliert: neun unterschiedliche
Ansichten angesehen, drei SHA1-identische Wiederholungen. Erst danach
starten die endgueltigen Gesamtlaeufe; seitdem keine Produktquelle geaendert.

Echte Komponente/CSS mit isoliertem Testkonto, synthetischen Angaben und
kontrolliertem Callback. Kein echter Versandauftrag, keine PDF-Anlage
und keine SMTP-Zustellung ausgefuehrt; ungeplante API-Anfragen gesperrt.
Keine neue Datei, Route, Abhaengigkeit, Entwurfsablage, Rollenbedingung,
API-Schreibart, Preis-/Mengen-/Steuerregel oder Druckvoreinstellungsregel.
Reale zentrale API-/Mandanten-/Beleg-/Mail-, physische Geraete- und
Screenreaderabnahme bleiben offen; kein neuer Installer oder Release.

Im ersten gemeinsamen Chromium-Lauf bestanden 207 Faelle; der letzte
Exportfall scheiterte bereits im beforeEach beim Laden der Loginseite
mit net::ERR_NO_BUFFER_SPACE (Gesamtdauer 335,598 s). Kein Schritt des
eigentlichen Exports war ausgefuehrt. Dieser Lauf ist kein vollstaendig
gruener Abschlussnachweis. Die acht neuen E-Mail-Proben waren darin gruen.
Alle zwoelf neuen Bildanhaenge kontrolliert: zehn SHA1-identisch mit den
gezielten Aufnahmen, eine weitere identisch mit einer bereits angesehenen
Dunkelmodusaufnahme, eine abweichende schmale Ansicht erneut angesehen.

Der Exportfall bestand anschliessend in einem frisch gestarteten Browser
isoliert (23,069 s), ohne Quellcode-, Konfigurations- oder Testaenderung.
Die Ursache des einmal beobachteten Ladefehlers ist damit nicht bewiesen.
Es wurden keine System-/Netzwerkeinstellungen geaendert, keine fremden
Browser beendet und keine Anforderungen abgeschwaecht. Danach erneuter
gemeinsamer Lauf mit allen 208 Faellen auf unveraendertem Quellstand:
alle 208 Faelle bestanden (320,064 s), keine ausgelassenen, unerwarteten
oder erst nach automatischer Wiederholung gruenen Faelle in diesem finalen
Lauf. Darin alle 200 bisherigen und acht neue E-Mail-Proben. Die Historie
des vorherigen Ladefehlers bleibt ausdruecklich Teil dieser Evidenz.
Alle zwoelf finalen Bildanhaenge kontrolliert: zehn SHA1-identisch mit den
gezielten Aufnahmen; eine weitere Dunkelmodusaufnahme und die schmale
Ansicht entsprechen bereits kontrollierten Aufnahmen des ersten
gemeinsamen Laufs. Keine unkontrollierte neue Ansicht.

Finaler normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten /
2.578 Tests bestanden (436,676 s), keine ausgelassen; darin alle 134
Arbeitsbereich-UI-Faelle (434,362 s) und alle 74 gezielten E-Mail-/
Wareneingangs-/manuellen Versandfaelle. Seit Beginn dieses Gesamtlaufs
keine Produktquelle mehr geaendert. Ignoriertes finales Protokoll:
output/order-email-reviewed-beta-tests-2026-10-26.log.
Typecheck und gezielter/normaler Lint gruen. Alle 31 Scope-/Runner-/
Arbeitsbereichs-Selbsttests, Inventar, Closure 398 und Routen-/Arbeitsbereichs-
grenze bestanden. Alle zehn Release-Dokumentations-Selbsttests, rein lesende
Artefaktbeobachtung und Artefakthygiene gruen. Die vier normalen Release-
Dateien sind SHA256-identisch zum vorherigen Stand; kein neuer Installer
oder Release.

## Bestellnachtrag erfassen: Nachlauf vom 27.10.2026

Das bestehende Mengen-/Preisformular wurde am 26.10. ueberarbeitet und
am 27.10. auf unveraendertem Produktquellstand abschliessend geprueft.
Es nutzt jetzt den gemeinsamen DocumentDialog mit getrennt scrollendem
Inhalt und festen, mit dem nativen Formular verbundenen Aktionen.
Benannte Positionsgruppen trennen die bisherigen Originalangaben von
neuer Menge und neuem Nettopreis je Einheit. Lange Namen und Hinweise
brechen um; die Feldanordnung folgt der Fensterbreite. Die Begruendung
ist mehrzeilig und bleibt vor einem Abgabeversuch ohne Fehlermarkierung.

Die Nettovorschau zeigt zwei Nachkommastellen. Die bestehenden Grenzen
bleiben erhalten: Mengen bis drei, Eingabepreise bis vier Stellen,
positive Mengen, nichtnegative Nettopreise und dieselbe Summenrechnung.
Eine fehlende oder ungueltige Waehrungsangabe loest keinen Intl-Absturz
mehr aus und wird nicht stillschweigend durch EUR ersetzt. Ungueltige
oder zu grosse Vorschauwerte erscheinen als Pruefhinweis. Eine Bestellung
ohne Positionen zeigt keine erfundene Nullsumme; Felder und Abgabe sind
gesperrt. Die volle Eingabepraezision bleibt in allen Positionsdaten:
Die Browserprobe ergibt aus allen sechs Positionen 117,44 EUR Vorschau,
waehrend etwa 25.1234 und eingegebene 10,1256 unverkuerzt erhalten bleiben.

Bearbeitete Werte sind ueber den vorhandenen gemeinsamen Schliessschutz
gegen versehentliches Verwerfen gesichert. Jede Mengen-, Preis- oder
Begruendungsbearbeitung setzt die ausdrueckliche Bestaetigung zurueck.
Validierungs- und unklare Schreibfehler erhalten Fokus. Synchrone Sperren
blockieren doppelte Abgabe, spaete Feldereignisse und Schliessen waehrend
des Schreibens. Bei unklarem Ausgang bleiben Angaben erhalten und eine
weitere Abgabe gesperrt; der Hinweis fordert zur Server-/Belegpruefung
auf. Bestaetigter Erfolg verursacht keine falsche Verwerfungsfrage;
Antworten nach dem Unmount aendern keinen Dialogzustand mehr.

Die bestehende Dezimalpruefung, Aenderungspruefung, Summenrechnung,
Bestellrevision und vollstaendige Nutzlast aller vorhandenen Positionen
bleiben unveraendert. Die Vorschau ist ausdruecklich netto; der bestaetigte
Bestellwert ist nach dem Speichern in der Bestellung zu pruefen.
Der nur gelesene Servercode prueft unter anderem Berechtigung, Mandant,
Revision, Status, unveraenderte Positionsmenge und Folgebelege; vorhandene
Wareneingaenge oder Rechnungen blockieren Nachtraege. Serverseitig werden
kanonische Dezimalwerte mit Prisma.Decimal verarbeitet. Dieser Quell-
abgleich ist keine echte zentrale API-/Mandanten-/Belegabnahme.
Keine neue Datei, API-Schreibart, Route, Abhaengigkeit, Rollenfreigabe,
Entwurfsablage oder Preis-/Mengen-/Steuerregel. Weiter 135 gruppierte
Quellen / 93 Evidenzsuiten, Import-Closure 398, 176 Pflicht- / 80 separat
gehaltene Legacy-Suiten. Echte zentrale API-/Mandanten-/Beleg-/Geraete-/
Screenreaderabnahme bleibt offen.

Vierzehn neue direkte Faelle ergaenzen die vier vorhandenen. Ein erster
Diagnoselauf zeigte zwoelf fehlgeschlagene Faelle und sechs nur durch
den diagnostischen Namensfilter nicht ausgefuehrte Faelle; darunter der
reproduzierte Waehrungsabsturz. Das war kein vollstaendiger Pflichtlauf.
Nach der Umsetzung zunaechst 62 von 63 gezielten Faellen gruen: Nur der
doppelte Leerhinweis wurde noch beanstandet und als eigener Vorschautext
praezisiert. Danach alle 63 Faelle beider Suiten bestanden (14,404 s),
einschliesslich der bestehenden integrierten Wareneingangs-/Nachtrags-
ablaeufe. Nach der visuellen Kontrolle wurden die unbenutzbaren Felder
der leeren Bestellung ebenfalls gesperrt: zuletzt alle 18 direkten
Nachtragsfaelle bestanden (7,227 s), Typecheck und gezielter Lint gruen.
Normaler Lint ebenfalls bestanden.

Acht neue Chromium-Faelle pruefen 1280/900/390/320 Pixel und schmale
Touch-Ansicht, Dunkelmodus, 24-Pixel-Schrift, Resize auf 320 x 480,
mehrzeilige Begruendung, alle sechs Positionen, volle Eingabepraezision,
Nettovorschau, feste Aktionen und ausbleibenden horizontalen Ueberlauf.
Dazu native Enter-Abgabe mit ausstehender Antwort, exakte Nutzlast und
Revision, keine doppelte Abgabe, unklarer Ausgang mit den drei
Schliesswegen sowie eine leere, nicht schreibbare Bestellung.
Die Proben verwenden kontrollierte lokale Daten und Schreibantworten;
unerwartete API-Anfragen werden blockiert. Keine echte Bestellung,
Lieferantennachricht oder Dateiablage.

Erster gezielter Browserlauf: alle acht Faelle bestanden (29,241 s),
zwoelf Anhaenge / neun unterschiedliche Bilder kontrolliert. Nach der
finalen Leersperre erneut alle acht bestanden (23,321 s), zwoelf Anhaenge /
acht unterschiedliche Bilder. Alle finalen Bilder kontrolliert, neue
Hashes nachgesehen. Ignoriertes gesichertes Ergebnis:
output/order-amendment-focused-browser-2026-10-26.json.
Finaler gemeinsamer Chromium-Lauf am 27.10.: alle 216 Faelle bestanden
(322,319 s), keine ausgelassenen, unerwarteten oder erst nach automatischer
Wiederholung gruenen Faelle. Darin die 208 bisherigen und acht neuen
Nachtragsproben. Alle zwoelf finalen neuen Bildanhaenge SHA1-identisch
mit den bereits kontrollierten gezielten Aufnahmen.

Der normale Gesamtlauf vom 26.10. hatte kein Abschlussergebnis und gilt
nicht als bestanden; sein Protokoll bleibt erhalten. Frischer normaler
Gesamtlauf mit zwei Workern am 27.10.: alle 176 Pflichtsuiten / 2.592 Tests
bestanden (420,485 s), keine ausgelassen; darin alle 134 Arbeitsbereich-
UI-Faelle (406,462 s) und alle 63 gezielten Nachtrags-/Wareneingangsfaelle.
Seit Beginn dieses Gesamtlaufs keine Produktquelle mehr geaendert.
Ignoriertes finales Protokoll:
output/order-amendment-reviewed-beta-tests-2026-10-27.log.
Alle 31 Scope-/Runner-/Arbeitsbereichs-Selbsttests, Inventar, Closure 398
und Routen-/Arbeitsbereichsgrenze bestanden. Alle zehn Release-
Dokumentations-Selbsttests, rein lesende Artefaktbeobachtung und
Artefakthygiene gruen. Die vier normalen Release-Dateien sind
SHA256-identisch zum vorherigen Stand; kein neuer Installer oder Release.

## Verknuepfte Nachbestellung: Nachlauf vom 27.10.2026

Das bestehende Nachbestellformular nutzt jetzt DocumentDialog mit
getrennt scrollendem Inhalt und festen, mit dem nativen Formular
verbundenen Aktionen. Gewuenschter Liefertermin und Prioritaet passen
sich der Fensterbreite an. Der Termin bleibt ein Wunsch, keine
Lieferantenbestaetigung. Benannte Positionsgruppen zeigen Artikelwahl,
Zusatzmenge und Nettopreis; die vollstaendige Auswahl wird zusaetzlich
mit Name, Artikelnummer und Einheit umbrechend angezeigt. Lange Werte
bleiben dadurch auch ausserhalb des begrenzten nativen Auswahlfelds
pruefbar. Artikelwechsel uebernimmt weiterhin den vorhandenen Preis.
Begruendung und optionale Notiz sind mehrzeilig; Laengen- und
Normalisierungsregeln bleiben erhalten.

Die Nettovorschau zeigt zwei Nachkommastellen, unvollstaendige Angaben
einen klaren Hinweis. Fehlende/ungueltige Waehrung verursacht keinen
Absturz und wird nicht stillschweigend durch EUR ersetzt. Zu grosse
Summen erscheinen als Pruefhinweis; ohne Serverartikel bleiben alle
Felder und die Anlage gesperrt. Die Eingabepraezision bleibt erhalten:
Mengen bis drei und Preise bis vier Nachkommastellen. Die Browserprobe
prueft beide Positionen gemeinsam: 2,125 x 12.5678 plus 3 x 5.1256 ergibt
42,08 EUR Vorschau; die gespeicherte Nutzlast enthaelt die ungerundeten
Eingabewerte.

Gemeinsamer Schliessschutz bewahrt bearbeitete Angaben vor versehentlichem
Verwerfen. Aenderungen an Feldern sowie Hinzufuegen/Entfernen von Positionen
setzen die ausdrueckliche Bestaetigung zurueck. Synchrone Sperren schuetzen
Felder, strukturelle Aktionen, erneute Abgabe und Schliesswege waehrend
des Schreibens. Fehler erhalten Fokus; bei unklarem Ausgang bleiben die
Angaben erhalten und eine weitere Anlage gesperrt. Bestaetigter Erfolg
verursacht keine falsche Verwerfungsfrage. Spaete Antworten nach dem
Unmount aendern keinen Dialogzustand.

Der bestehende Schreibvertrag bleibt erhalten: Quellrevision, explizite
Bestaetigung, getrimmte Begruendung/Notiz, optionale Wunschlieferung,
Prioritaet und alle neuen Positionen. Weiterhin ein bis 100 vollstaendige,
eindeutige Artikel, positive Mengen, nichtnegative Nettopreise und
dieselben Dezimal-/Datums-/Summengrenzen. Keine neue Datei, Route,
Abhaengigkeit, Ablage, Rolle, Preis-/Mengen-/Steuerregel oder API-Schreibart.
Weiter 135 gruppierte Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht-
und 80 separat gehaltene Legacy-Suiten.

Nur lesender Serverabgleich: Die bestehende Nachbestellroute prueft
Berechtigung, Rollout, Mandant, Quellrevision, zulaessigen Bestellstatus
und aktiven Lieferanten. Sie uebernimmt Lieferant, Projekt, Waehrung,
Kostenstelle und Lieferadresse in einen eigenen PENDING_APPROVAL-Beleg.
Die Quellrevision wird aktualisiert und die Verknuepfung auditiert;
Mengen und Preise des Ausgangsbelegs bleiben erhalten. Ein bisher
pauschaler Hinweis auf die unveraenderte Ausgangsbestellung wurde
entsprechend praezisiert. Dieser Quellabgleich ist keine echte API-/
Mandanten-/Belegabnahme. Echte zentrale API-/Mandanten-/Beleg-/Geraete-/
Screenreaderabnahme bleibt offen.

Vierzehn neue direkte Faelle ergaenzen vier bestehende. Diagnose vor der
Umsetzung: sieben fehlgeschlagene Faelle und elf nur durch den
diagnostischen Namensfilter nicht ausgefuehrte Faelle; kein Pflichtlauf.
Nach der Umsetzung alle 63 Faelle beider gezielten Suiten bestanden
(15,726 s), einschliesslich des vorhandenen integrierten Nachbestell-
ablaufs. Nach der Textpraezisierung zuletzt alle 18 Nachbestellfaelle
bestanden (5,899 s). Typecheck, gezielter und normaler Lint gruen.

Acht neue Chromium-Faelle decken 1280/900/390/320 Pixel sowie schmale
Touch-Ansicht, Dunkelmodus, 24-Pixel-Schrift, Resize auf 320 x 480,
vollstaendige Artikelauswahl und unveraenderte Quell-/Katalogdaten ab.
Dazu mehrere Positionen mit voller Dezimalpraezision und Gesamtsumme,
mehrzeilige Begruendung/Notiz, Wunschlieferung/Prioritaet, feste Aktionen
und ausbleibender horizontaler Ueberlauf. Native Enter-Abgabe prueft die
exakte Nutzlast, ausstehende Antwort, gesperrte Struktur-/Feld-/Schliess-
aktionen, keine doppelte Anlage, bestaetigten Erfolg und unklaren Ausgang.
Ohne Katalog bleibt die Anlage unerreichbar und unveraendertes Schliessen
unbehelligt. Kontrollierte lokale Daten und Schreibantworten; unerwartete
API-Anfragen blockiert, keine echte Bestellung oder Lieferantennachricht.

Erster gezielter Browserlauf: alle acht Faelle bestanden (20,956 s),
zwoelf Anhaenge / acht unterschiedliche Bilder kontrolliert. Nach der
Textpraezisierung erneut alle acht bestanden (20,299 s), zwoelf Anhaenge;
elf identisch zum ersten Lauf, eine abweichende Ansicht erneut angesehen.
Gesichertes ignoriertes Ergebnis:
output/follow-up-order-focused-browser-2026-10-27.json.

Erster gemeinsamer Lauf: 223 von 224 Faellen bestanden (299,962 s).
Die Bestellhistorienprobe bei 900 Pixel erwartete den zweiten Leseaufruf
sofort nach dem Ladestatus, bevor der dynamische API-Import abgeschlossen
war. Alle acht Nachbestellproben bestanden. Alle zwoelf neuen Bildanhaenge
kontrolliert: neun identisch zum finalen gezielten Lauf, eine weitere
Ansicht schon im ersten gezielten Lauf kontrolliert, zwei neue Hashes
nachgesehen. Die Historienpruefung wartet nun mit expect.poll auf
dieselben exakten beiden Aufrufe samt Bestellung und Cursor, bevor die
kontrollierte Antwort freigegeben wird. Keine abgeschwaechte Erwartung,
kein zusaetzlicher Retry und keine Produkt-/API-Aenderung.
Danach alle fuenf Bestellhistorienvarianten bestanden (17,200 s).

Zweiter gemeinsamer Lauf: 223 von 224 Faellen bestanden (286,386 s).
In der gleich aufgebauten Rechnungshistorienprobe bei 320 Pixel trat
derselbe vorzeitige Lesevergleich auf; die Bestellhistorie und alle acht
Nachbestellproben bestanden. Alle zwoelf Nachbestellbilder entsprechen
bereits kontrollierten Hashes. Die identische genaue Wartesynchronisierung
ist auch fuer die Rechnungshistorie ergaenzt. Anschliessend alle zehn
Rechnungs-/Bestellhistorienvarianten gemeinsam bestanden (21,691 s).
Die beiden nicht vollstaendig gruenen Laeufe bleiben als eigene
ignorierte JSON-Protokolle erhalten:
output/follow-up-order-first-common-browser-2026-10-27.json und
output/follow-up-order-second-common-browser-2026-10-27.json.
Die gezielten Synchronisierungsnachweise liegen in
output/follow-up-order-history-sync-browser-2026-10-27.json und
output/follow-up-order-both-history-sync-browser-2026-10-27.json.

Abschliessender gemeinsamer Chromium-Lauf: alle 224 Faelle bestanden
(302,305 s), keine ausgelassenen, unerwarteten oder erst nach automatischer
Wiederholung gruenen Faelle. Darin die 216 bisherigen und acht neuen
Nachbestellproben. Alle zwoelf finalen neuen Bildanhaenge kontrolliert:
sieben SHA1-identisch mit dem finalen gezielten Lauf, drei weitere bereits
in vorherigen Laeufen angesehen, zwei neue Hashes erneut kontrolliert.
Finales ignoriertes Browserprotokoll:
output/follow-up-order-final-common-browser-2026-10-27.log.

Normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten / 2.606 Tests
bestanden (392,664 s), keine ausgelassen; darin alle 134 Arbeitsbereich-
UI-Faelle (390,853 s) und alle 63 gezielten Nachbestell-/Wareneingangsfaelle.
Seit Beginn dieses Gesamtlaufs keine Produktquelle mehr geaendert.
Danach nur die beiden Browser-Wartesynchronisierungen angepasst; sie
aendern weder Produkt- noch Jest-Pflichtquellen. Ignoriertes finales
Gesamtprotokoll:
output/follow-up-order-reviewed-beta-tests-2026-10-27.log.
Alle 31 Scope-/Runner-/Arbeitsbereichs-Selbsttests, Inventar, Closure 398
und Routen-/Arbeitsbereichsgrenze bestanden. Alle zehn Release-
Dokumentations-Selbsttests, rein lesende Artefaktbeobachtung und
Artefakthygiene gruen. Die vier normalen Release-Dateien sind
SHA256-identisch zum vorherigen Stand; kein neuer Installer oder Release.

## Bestellungen ablehnen und stornieren: Nachlauf vom 27.10.2026

Die beiden bestehenden Formulare nutzen jetzt DocumentDialog mit festen,
mit dem nativen Formular verbundenen Aktionen und getrennt scrollendem
Inhalt. Die Startbreite ist fuer diese kurzen Formulare auf 576 Pixel
gesetzt und passt sich kleineren Fenstern an. Dazu nimmt DocumentDialog
optional die bereits vorhandenen Breitenvarianten von DialogFrame an.
Ohne ausdrueckliche Breite bleiben die bisherigen Standard-/Klassen-
voreinstellungen erhalten; es gibt keine globale Verkleinerung.

Kurze Kopfhinweise lassen Platz fuer den Inhalt. Die vollstaendigen
Beleg-/Revisionsangaben und beim Ablehnen der Lieferant stehen weiterhin
im zugaenglich beschriebenen, scrollbaren Bereich. Eine eigene Gruppe
erklaert die Folgen der jeweiligen Aktion. Die Begruendung ist mehrzeilig,
vor einer Abgabe neutral und weiter auf 500 Zeichen begrenzt. Die
ausdrueckliche Bestaetigung und die erkennbar destruktive Aktion bleiben
erhalten. Gruende werden unveraendert getrimmt uebergeben; jede
Begruendungsbearbeitung setzt die Bestaetigung zurueck.

Gemeinsamer Schliessschutz erfasst Begruendung und Bestaetigung, auch
wenn nur die Bestaetigung geaendert wurde. Ablehnen des Verwerfens
bewahrt die Eingaben ueber Schliessen, X und Escape. Unveraendertes oder
bestaetigt gespeichertes Schliessen loest keine falsche Rueckfrage aus;
bewusstes Verwerfen fuehrt keine Bestellaktion aus. Wiederholte
Validierungsfehler erhalten Fokus. Synchrone Sperren schuetzen Felder,
Bestaetigung, weitere Abgabe und Schliesswege waehrend der Anfrage.
Bei unklarem Ausgang bleiben Werte erhalten und eine erneute Abgabe
gesperrt; der Hinweis verlangt eine Pruefung des Serverbestands.
Bestaetigter Erfolg wird eindeutig benannt. Spaete Antworten nach
Unmount aendern keinen Formularzustand.

Schreibvertrag und fachliche Regeln bleiben erhalten: Quellrevision,
getrimmter Grund, maximal 500 Zeichen und die jeweilige ausdrueckliche
Bestaetigung CANCEL_PURCHASE_ORDER beziehungsweise REJECT_PURCHASE_ORDER.
Keine neue Datei, Route, Abhaengigkeit, Rolle, Entwurfsablage,
API-Schreibart oder Preis-/Mengen-/Steuerregel. Weiter 135 gruppierte
Quellen / 93 Evidenzsuiten, Closure 398, 176 Pflicht- und 80 separat
gehaltene Legacy-Suiten.

Nur lesender Serverabgleich: Beide Routen pruefen Berechtigung, aktiven
Rollout, Mandant, Quellrevision und zulaessigen Zustand. Ablehnung wechselt
eine PENDING_APPROVAL-Anforderung zu REJECTED. Storno wechselt APPROVED
oder ORDERED zu CANCELLED und sperrt bei Wareneingang, Lieferantenrechnung,
Rechnungszuordnung oder bereits erfasster Empfangsmenge. Bestehende
Transaktionen erhoehen die Revision und protokollieren die jeweilige
Aktion. Belege und Positionen werden dadurch nicht geloescht und keine
Lieferantennachricht angelegt. Rollen-/Team- und Folgebeleggrenzen bleiben
unveraendert. Dieser Quellabgleich ist keine echte API-/Mandanten-/
Belegabnahme; diese sowie Geraete-/Screenreaderabnahme bleiben offen.

Je zwoelf neue direkte Faelle ergaenzen die vier vorhandenen pro
Bestellaktion: gemeinsamer Rahmen und feste destruktive Formularaktion,
neutrale mehrzeilige Begruendung, wiederholter Fehlerfokus, drei
abgelehnte Schliesswege, unveraendertes Schliessen, ausstehende Anfrage
samt spaeten Feldereignissen und doppelter Abgabe, unklarer Ausgang,
bestaetigter Erfolg, 500-Zeichen-Grenze, Bestaetigung allein und bewusstes
Verwerfen ohne Schreiben. Vor der Umsetzung zehn fehlgeschlagene und
22 nur durch einen diagnostischen Namensfilter nicht ausgefuehrte
Faelle; kein vollstaendiger Pflichtlauf. Nach der Umsetzung alle
88 Faelle der vier gezielten Suiten bestanden (18,201 s), einschliesslich
der bisherigen integrierten Ablehnungs-/Stornoablaeufe und aller elf
DocumentDialog-Faelle. Typecheck, gezielter und normaler Lint gruen.

Sechzehn neue Chromium-Faelle decken beide Aktionen bei 1280/900/390/320
Pixel und schmaler Touch-Ansicht ab, ausserdem Dunkelmodus, 24-Pixel-Schrift
und Resize auf 320 x 480. Die Startbreite wird gegen 576 Pixel sowie die
verfuegbare Fensterbreite geprueft. Geprueft werden vollstaendige Folgen,
mehrzeilige Eingaben, feste Aktionen, mindestens 100 Pixel nutzbarer
Inhaltsbereich und kein horizontaler Ueberlauf. Native Enter-Aktivierung
des Aktionsknopfs prueft die exakte Revision/Begruendung/Bestaetigung,
ausstehende Antwort und einmalige Abgabe. Dazu unklarer Ausgang ueber
alle Schliesswege und unveraendertes Schliessen ohne Rueckfrage.
Kontrollierte lokale Daten/Antworten, unerwartete API-Anfragen blockiert:
Keine echte Bestellung wurde abgelehnt, storniert, geloescht oder versendet.

Der erste gezielte Browserlauf zeigte sechs bestandene und zehn
fehlgeschlagene Faelle (86,196 s): Alle Layoutvarianten fielen nach
Resize auf 320 x 480 mit grosser Schrift auf nur 86,46875 Pixel
Inhaltshoehe. Eine Fehleraufnahme visuell kontrolliert. Die zu langen
Kopfhinweise wurden gekuerzt; vollstaendige Angaben bleiben im Inhalt.
Kein Grenzwert, Test oder Schriftmass abgeschwaecht. Danach alle
16 Faelle bestanden (20,921 s), keine ausgelassenen oder unerwarteten
Faelle. Alle 24 neuen Anhaenge / 18 unterschiedliche Bilder kontrolliert.
Gesicherte ignorierte Ergebnisse:
output/order-decisions-first-focused-browser-2026-10-27.json und
output/order-decisions-focused-browser-2026-10-27.json.

Finaler gemeinsamer Chromium-Lauf: alle 240 Faelle bestanden (344,238 s),
keine ausgelassenen, unerwarteten oder erst nach automatischer Wiederholung
gruenen Faelle. Darin die 224 bisherigen und 16 neuen Bestellaktionsproben.
Alle 24 finalen neuen Bildanhaenge kontrolliert: 23 SHA1-identisch zum
gezielten Lauf, eine abweichende schmale Ansicht erneut angesehen.
Ignoriertes finales Browserprotokoll:
output/order-decisions-common-browser-2026-10-27.log.

Normaler Gesamtlauf mit zwei Workern: alle 176 Pflichtsuiten / 2.630 Tests
bestanden (248,446 s), keine ausgelassen; darin alle 134 Arbeitsbereich-
UI-Faelle (242,738 s) und alle 88 gezielten Faelle. Seit Beginn des
Gesamtlaufs keine Produktquelle dieses Fensternachlaufs mehr geaendert.
Ignoriertes Protokoll:
output/order-decisions-reviewed-beta-tests-2026-10-27.log.
Alle 31 Scope-/Runner-/Arbeitsbereichs-Selbsttests, Inventar, Closure 398
und Routen-/Arbeitsbereichsgrenze vor den parallelen Briefpapierarbeiten
bestanden. Die abschliessende Importpruefung ist nun blockiert, siehe
Abschlussgrenze unten. Alle zehn Release-
Dokumentations-Selbsttests, rein lesende Artefaktbeobachtung und
Artefakthygiene gruen. Die vier normalen Release-Dateien sind
SHA256-identisch zum vorherigen Stand; kein neuer Installer oder Release.

### Abschlussgrenze durch parallele Briefpapierarbeiten

Waehrend des gemeinsamen Browserlaufs wurde der gleiche Arbeitsordner
im aktiven Chat „Briefpapier-Layout ansehen“ fuer neue Briefpapier-
Funktionen erweitert. Die zu diesem Fensternachlauf gehoerenden drei
Produktquellen bleiben unveraendert. Die gesamte Arbeitskopie war damit
jedoch kein eingefrorener gemeinsamer Quellstand; die Pruefungen belegen
die jeweils geladenen Dateistaende und keine Gesamtfreigabe aller
gleichzeitig entstehenden Briefpapierfunktionen.

Die abschliessende Importpruefung meldete am 27.10.2026 gegen 15:09 UTC
zwei erreichbare, noch nicht der Beta zugeordnete Dateien:
src/components/settings/LetterheadPicker.tsx und
src/domain/letterheadImport.ts. Die vorherige Pruefung war mit Closure
398 gruen. Die neuen Dateien und laufenden Arbeiten wurden nicht
ueberschrieben, zurueckgesetzt oder pauschal freigegeben. Nach ihrem
Abschluss sind Produktumfang, Importzuordnung und der dann stabile
gemeinsame Stand gesondert zu pruefen. Das bleibt ein offener Punkt
fuer die Gesamtfreigabe; die hier dokumentierten 88 / 2.630 / 240
Pruefungen des Fensternachlaufs sind tatsaechlich bestanden.

## Firmen-Onboarding und eigenes Logo vom 27.10.2026

Der ausgewaehlte kostenfreie Einstieg ist umgesetzt: Das erste Formular
verlinkt das [offizielle Registerportal](https://www.handelsregister.de/rp_web/welcome.xhtml)
in einem separaten Tab. Firmenname und Anschrift werden anschliessend
bewusst eingetragen. Auch Firmen ohne Registereintrag koennen sich
einrichten. Es gibt keinen automatischen Registerabruf, keine automatische
Datenuebernahme und keinen kostenpflichtigen Anbieter. Registergericht,
Registernummer und Geschaeftsfuehrung koennen im bestehenden Dokumentenfuss
ergänzt werden; strukturierte Registerfelder und XML-Import sind nicht
Teil dieses Nachlaufs. Die
[offiziellen Portalhinweise](https://www.handelsregister.de/rp_web/information/welcome.xhtml)
bleiben fuer die Nutzung des externen Portals massgeblich.

Vier Schritte fuehren durch Firma, Steuer/Bank, Logo/Belege und
Abschlusspruefung. Eigene Anschrift, Kontakt, Website, Farben, optionales
PNG/JPG-Logo bis 1 MB, Dokumentenfuss, Zahlungsziel und Seitenformat sind
editierbar. Vor dem Abschluss erscheinen Firma, Anschrift und Logo in einer
Pruefansicht. Ohne bewusste Bestaetigung ist kein Abschluss moeglich; jede
Aenderung setzt diese Bestaetigung zurueck. Beschädigte oder unzulaessige
Bilder ersetzen ein bereits lesbares Logo nicht.

Die Einrichtung nutzt den gemeinsamen DocumentDialog-Rahmen mit kurzen
Fenstertiteln, sichtbarer Schrittangabe, festen Aktionen und Schliessschutz.
Später/Zurueck stehen auf schmalen Fenstern nebeneinander, die Hauptaktion
darunter. Im Fenster geschlossene Eingaben bleiben bis zum Wiederaufnehmen
im gemounteten Formular erhalten. Ein neuer dauerhafter Entwurf fuer einen
Browser-Neustart wurde nicht eingefuehrt. Waehrend Bildpruefung und
Speichern sind Bearbeitung und Schliessen gesperrt; doppelte Abschluesse
werden synchron verhindert. Fehlgeschlagene Profilabfragen oeffnen keine
leere Ersatzfassung, sondern einen erneuten Ladeversuch.

FirstLoginSetup ist jetzt einmal im gemeinsamen Web-/Desktop-Einstieg
eingebunden, einschliesslich der zentralen Routen. Nur eine authentifizierte
Administration mit bekannter Firmenidentitaet kann zentral einrichten.
Im zentralen Betrieb entscheidet der bestaetigte Serverstatus; ein
alter geraeteweiter Onboarding-Schalter unterdrueckt andere Firmen nicht.
Der Abschluss folgt erst auf die Profilbestaetigung der vorhandenen API.
Im lokalen Betrieb liegen Profil und Abschluss unter der jeweiligen
Firmen-/Benutzerkennung auf diesem Geraet. Das ist keine Synchronisierung
zwischen Geraeten.

Druck- und Abrechnungsangaben werden bei der Profiluebernahme aktualisiert.
Ohne eigenen bereits zugeordneten Briefkopf wird der Kopf aus dem echten
Firmennamen und der untereinander gesetzten Anschrift samt Kontakt gebildet;
die Normalisierung faellt dann nicht auf eine Musteranschrift zurueck.
Ein pro Firma gespeicherter Vergleich mit dem zuletzt automatisch erzeugten
Kopf erlaubt dessen Fortschreibung vom anfangs unvollstaendigen Profil zur
vollstaendigen Anschrift. Manuell abweichende oder bewusst leere Koepfe
bleiben erhalten.
Firmenfremdes Briefpapier, Zahlungsnotizen und Bankdaten werden bei einem
Identitaetswechsel nicht in ein neues Profil gemischt. Eigene Praesentationen
werden getrennt erhalten und beim Rueckwechsel wiederhergestellt; bisher
nicht zugeordnete Altangaben bleiben separat gesichert, ohne sie ungeprueft
einer Firma zuzuweisen. API-Antworten nach Konto-/Tokenwechsel, auch A-B-A,
werden verworfen. Eine alte Start-Synchronisierung kann eine neuere
Profilbearbeitung ebenfalls nicht ueberschreiben.

Im vorhandenen serverseitigen Profilparser wurde ein echter Fehler behoben:
Ein bereits als zulaessiges eingebettetes Logo erkanntes Bild lief danach
noch in die allgemeine 254-Zeichen-Textgrenze. Logos nutzen jetzt ihre
bestehende Grenze von 1.400.000 Zeichen. Andere Felder, Remote-/SVG-Ablehnung,
Overposting-Schutz und bestehende 2-MB-HTTP-Grenzen bleiben erhalten.
Keine neue Route, Migration oder Datenbankfreigabe wurde eingefuehrt.

Pruefbelege:

- Zwei neue Pflichtsuiten mit 30 direkten Faellen fuer Profilvertrag,
  Identitaetswechsel, Firmenzuordnung, Fehler, Bildpruefung,
  Abschlussbestaetigung, Doppelspeicher-/Schliessschutz und Spaetantworten.
  Alle 30 bestanden. Der bestehende Kontrastschutz der CI bleibt erhalten.
- Vier serverseitige Parserfaelle bestanden. Vor der Parserkorrektur
  reproduzierte der neue realistische Logo-Fall den Fehler.
- Acht neue Browserfaelle plus der bestehende echte Erstlogin-
  Tastaturtest bestanden gezielt: 9/9, 21,697 s. 1280, 900, 390 und
  320 Pixel, Touch, Dunkelmodus, 24-Pixel-Grundschrift, Resize,
  A-B-A, echtes Canvas-PNG und nativ abgewiesene defekte PNG-Datei.
  Ein falscher Testselektor fuer das native Seitenformat wurde korrigiert.
  Danach zeigte die unveraenderte 100-Pixel-Mindestpruefung echten
  Inhaltsplatzmangel (64,734 Pixel; erste Anordnung 88,234 Pixel).
  Kurze Aktionsbeschriftungen und die endgueltige Zweispaltenanordnung
  beheben dies. Keine Groessen- oder Ueberlaufpruefung wurde abgeschwaecht.
- Der gezielte Lauf erzeugte 14 Bilder einschliesslich Tastaturtest,
  davon 12 unterschiedliche Aufnahmen; alle wurden angesehen.
  Bei der Bildkontrolle wurde zusaetzlich die Rollenueberschrift an
  die normale Abschnittsgroesse angepasst.
- Der erste normale Gesamtlauf wurde waehrend der letzten Briefkopf-
  korrektur ueberholt: 177/178 Suiten, 2.660 bestandene und zwei
  fehlgeschlagene Faelle, 540,995 s. Die beiden neuen Erwartungen an den
  eigenen Druckkopf trafen dabei noch auf den vorher geladenen Profilcode.
  Ein frischer gezielter Lauf aller 30 Faelle bestand danach in 6,865 s.
- Der frische normale Gesamtlauf nach der ersten Briefkopfkorrektur
  bestand vollstaendig: 178 Pflichtsuiten / 2.662 Tests,
  390,056 s, keine ausgelassen. Darin alle 134 Arbeitsbereich-UI-Faelle
  (388,662 s). Protokoll: output/company-onboarding-reviewed-beta-tests-2026-10-27.log.
  Der danach ergaenzte Fall eines anfangs unvollstaendigen automatisch
  erzeugten Briefkopfs ist im abschliessenden gezielten 30-Faelle-Lauf
  (6,681 s) und Browsernachlauf abgedeckt. Nach diesem kleinen Nachlauf
  wurde kein weiterer vollstaendiger Jest-Lauf behauptet.
- Der erste gemeinsame Browserlauf bestand 247/248 Faelle (317,956 s).
  Einmal war das isolierte Projekt-Popup-Testfenster bei 1280 Pixeln nicht
  sichtbar. Es gab dafuer keine Aenderung am Produkt oder an Assertions.
  Im gezielten Nachlauf waren alle fuenf vorhandenen Popupfaelle plus die
  neun Einstiegs-/Tastaturfaelle gruen: 14/14, 40,768 s. Die Popupauffaelligkeit
  liess sich dabei nicht reproduzieren; sie wird nicht als erklaert ausgegeben.
  Alle 14 Einstiegsaufnahmen kontrolliert, elf abweichende Ansichten
  erneut angesehen; die uebrigen Bilder entsprechen bereits angesehenen
  gleichen Inhalten.
- Der abschliessende gemeinsame Chromium-Lauf bestand alle 248 Faelle
  (311,815 s), genau 248 Ergebnisse, keine ausgelassenen Faelle,
  Wiederholungen oder unerwarteten Ergebnisse. Alle 14 finalen
  Einstiegsaufnahmen kontrolliert: zehn bytegleich zu bereits angesehenen
  Bildern, vier weitere Aufnahmen nochmals angesehen.
  Protokoll: output/company-onboarding-common-browser-2026-10-27.log.
- Normales und gezieltes Lint, Typecheck sowie Inventar-, Scope- und
  Release-Artefakt-Regressionen bestanden. Die zwei Suiten sind exakt
  im normalen 178-Dateien-Gate, Inventar und Gruppierungsplan erfasst:
  weiterhin 135 gruppierte Quellen, jetzt 95 unterschiedliche Testbelege.
  80 separate Legacy-Dateien bleiben ausserhalb dieses Gates.
- Die abschliessende Importzuordnung bleibt wegen drei separat
  entstandener Briefpapierdateien offen: src/components/settings/LetterheadPicker.tsx,
  src/components/settings/PdfLetterheadToggle.tsx und src/domain/letterheadImport.ts.
  Sie wurden nicht pauschal freigegeben oder ueberschrieben. Der gruene
  Testlauf ist keine Gesamtfreigabe dieser noch nicht zugeordneten Arbeiten.

Die Browserproben arbeiten mit eigenen Testidentitaeten und synthetischen
Daten; unerwartete API-Aufrufe werden blockiert. Es wurden keine echten
Firmen registriert, Belege versandt oder Registerdaten automatisiert
abgerufen. Reale zentrale API-/JWT-/Mandanten-/Mehrgeraete-/Screenreader-
Abnahme und abschliessende Belegkontrolle fuer Kundenfirmen bleiben offen.
Kein neuer Installer, kein Deployment und keine Veroeffentlichung.

Artefaktgrenze: Setup-EXE, release/beta.yml und der vorhandene
win-unpacked-Programmstand behalten die Hashes des vorigen Nachlaufs.
Bei dist/index.html wurde dagegen bereits vor diesem Einrichtungsnachlauf
ein anderer Stand beobachtet (mtime 27.10.2026 15:19:16 UTC,
SHA256 24F89616F54A4602A296B79F16E47B1D736AB9A70C3AF3384077F551FD2F463F).
Dieser Nachlauf hat keinen Build gestartet; der vorhandene Renderer wird
hierdurch nicht als geprueftes Release-Artefakt freigegeben.

## Briefpapierintegration und sichere Dateiuebernahme vom 27.10.2026

Die zuvor noch nicht zugeordneten Dateien LetterheadPicker,
PdfLetterheadToggle und letterheadImport wurden einzeln geprueft,
mit direkten Testbelegen versehen und exakt der Produktgruppe
document-templates-pdf zugeordnet. Die Importpruefung ist nun mit
401 Quelldateien gruen. Kein breiter Pfad wurde freigegeben; das
Inventar umfasst 138 gruppierte Quellen, 98 unterschiedliche Testbelege,
181 Pflichtsuiten und weiterhin 80 separate Legacy-Suiten.

Der gepruefte Import verarbeitet eigene einseitige PDFs sowie A4-PNG/JPG
im Hoch- und Querformat. Leere, unlesbare, uebergrosse oder mehrseitige
Dateien ersetzen eine vorhandene Vorlage nicht. Der PDF-Worker wird
ueber eine explizite lokale Bundle-URL eingebunden. PDF-Aufgaben und
Bild-Bitmaps werden nach Verwendung oder Fehler freigegeben.
Bei Bedarf werden drei begrenzte JPEG-Qualitaeten versucht, um die
bestehende 1.400.000-Zeichen-Grenze einzuhalten; der Eingang bleibt auf
5 MiB begrenzt. Das Briefpapier wird als Bild uebernommen. Die
vorhandene benannte Firmenvorlage bleibt eine ausdrueckliche optionale
Auswahl und wird weder automatisch geladen noch vorausgewaehlt.

Zwei echte Fehler wurden vor der Korrektur reproduziert: Ein nach
Firmenwechsel fertig geladener Import konnte die neue Firma veraendern,
und ein inzwischen gesperrtes Auswahlfeld konnte trotzdem noch einen
alten Import uebernehmen. Der Picker wird jetzt pro Firma, Benutzer,
Beleg-/Kundenkontext und Bearbeitungsstatus getrennt zurueckgesetzt.
A-B-A, deaktivieren/reaktivieren und Unmount verwerfen alte Resultate.
Die Vorlagenverwaltung wartet mit Speichern, Neuladen und Bereichswechsel
auf das Ende des Bildimports. Waehrenddessen ergaenzte Texte bleiben
erhalten. Fehler sind fokussiert; die bisherige Vorschau bleibt bestehen.

Die zentrale Folgeuebernahme auf vier Belegarten startet nach dem
Verlassen der Seite oder einem Kontextwechsel keine weiteren
Schreibaufrufe. Eine schon ausgefuehrte Anfrage wird dadurch nicht
zurueckgerollt. Die bestehende Folge ist weiterhin keine atomare
Transaktion; ihre Versions- und Teilfehleranzeige bleiben erhalten.
Alte Speicher-/Ladeantworten duerfen auch nach A-B-A keine neue
Vorlagenfassung ersetzen. Dasselbe gilt fuer den Beleg-Vorlageneditor.
Die bestehende Auswahl Mit Briefpapier bleibt: angekreuzt digital
mit Firmenkopf/-fuss, abgewählt fuer vorgedrucktes Papier. Die Auswahl
veraendert weder Belegpositionen noch gespeicherte Vorlagen.

Pruefbelege:

- Vorher gezielt 1/3 Pickerfaelle gruen, zwei echte Spaetuebernahmen rot.
  Anschliessend alle 45 direkten Faelle in vier Suiten gruen; mit den
  vorhandenen lokalen PDF-/Belegregressionen alle 71 Faelle in neun
  Suiten bestanden (6,657 s).
- 15 vorhandene Invoice-Service-Faelle zu Vorlagen, Briefpapier,
  Arbeitszettel und unveraenderlichen Versanddaten gruen (527,984 ms).
  Der erste Aufruf aus dem Backend-Wurzelordner scheiterte bei einem
  cwd-abhaengigen Migrationspfad. Im vorgesehenen Service-Arbeitsordner
  bestanden alle 15. Kein SMTP-Versand oder Datenbanklauf wurde ausgeloest.
- Acht neue Chromium-Faelle gruen (15,933 s): 1280/900/390/320 Pixel,
  Touch, 24-Pixel-Schrift, Dunkelmodus, eigener PNG-Import und
  echte ein-/mehrseitige PDFs mit lokalem Worker, defekte Datei,
  Papierwahl und Bitmap-Abschluss nach Firmenwechsel. Keine echte
  Firmenvorlage wurde zentral gespeichert; unerwartete API-Zugriffe
  sind in diesen Proben blockiert.
- Alle zwoelf neuen Browseraufnahmen kontrolliert; neun unterschiedliche
  Bildinhalte. Zwei synthetische PDF-Eingabedateien mit zusammen drei
  Seiten wurden mit Poppler gerendert; die drei bytegleichen Seiten
  wurden anhand ihres gemeinsamen Bildinhalts geprueft. Die vorhandenen
  40 Belegmuster / 129 A4-Seiten wurden rein lesend mit dem bestehenden
  Pruefskript nachkontrolliert, nicht neu generiert.
- Der normale Gesamtlauf bestand alle 181 Pflichtsuiten / 2.702 Tests
  (333,942 s), keine ausgelassen. Darin alle 134 Arbeitsbereich-UI-Faelle
  (243,510 s). Danach wurde ein kleiner Sammelspeicher-Nachlauf ergaenzt:
  noch ungespeicherte eigene Belegtexte bleiben im Editor stehen, waehrend
  nur Briefpapier und Abstaende auf andere Vorlagen uebernommen werden.
  Die zugehoerige 12-Faelle-Suite bestand erneut (4,807 s). Nach dieser
  einzelnen Antwortbehandlungs-Korrektur wurde kein weiterer kompletter
  Jest-Lauf behauptet.
- Ein isolierter Produktionsbuild unter tmp/letterhead-import-build-2026-10-27
  bestand (13,880 s). Dessen echte PDF-Verarbeitung wurde anschliessend
  in Chromium geprueft: gebuendelter Worker mit HTTP 200, A4 quer mit
  297,000 x 210,002 mm erkannt, 66.939 Zeichen Bilddaten, keine externen
  Netzwerkzugriffe. Das resultierende Bild wurde angesehen. Kein
  Produktions-Login wurde dafuer umgangen oder vorgetaeuscht.
- Final alle 256 gemeinsamen Chromium-Faelle gruen (301,412 s):
  genau 256 Ergebnisse, keine ausgelassenen Faelle, Wiederholungen oder
  unerwarteten Ergebnisse. Alle zwoelf finalen neuen Bildanhaenge
  kontrolliert: elf bytegleich zu bereits angesehenen Bildern,
  eine andere kleine Vorschau nochmals angesehen. Die beiden PDF-Tests
  erzeugen ihre Dateien nun selbst als Bytepuffer und benoetigen keine
  vorbereiteten tmp-Dateien; diese portable Variante bestand nochmals
  beide Faelle (11,098 s), ihre Bilder sind bytegleich zum Gesamtlauf.
- Normales und gezieltes Lint, Typecheck, Inventar- und 41 Guardfaelle
  gruen. Importclosure mit 401 Quellen und der normale
  Desktop-Scope sind gruen; die bisherigen drei Zuordnungsluecken
  sind damit geschlossen.

Keine neue Backendroute, Migration, SMTP-/Register-/Hostingfreigabe oder
Installation. Die gruenen Quellcodepruefungen ersetzen die echte zentrale
JWT-/Firmen-/Mehrgeraeteabnahme, physische Druck-/Unterschriftenabnahme und
den spaeteren geprueften Installer nicht.

Artefaktgrenze: Alle vier beobachteten vorhandenen Artefakte haben dieselben
SHA256-Werte wie beim Firmen-Onboarding-Nachlauf: Setup-EXE C8E36367...267A0,
release/beta.yml 7F03CB5D...FF03, dist/index.html 24F89616...463F und
win-unpacked/resources/app.asar DDB7C462...BBC9. Der Produktionsbuild dieses
Nachlaufs liegt ausschliesslich unter tmp/letterhead-import-build-2026-10-27.
Kein neuer Installer, keine Aktualisierung einer Firmeninstallation.

## Atomare Firmenbriefpapier-Uebernahme vom 28.10.2026

Die Firmenvorlagen fuer Angebot, Auftragsbestaetigung, Rechnung und Lieferschein
uebernehmen Briefpapier und Abstaende jetzt gemeinsam. Ein neuer begrenzter
PUT im Invoice-Service prueft alle vier erwarteten Versionen vor dem ersten
Schreiben. Vier feste Advisory Locks stimmen mit dem bestehenden Einzel-PUT
ueberein. Die Rueckgabe enthaelt nur Versionen, keine vier Bildkopien.
Gespeicherte Belegtexte, Kundenprofile und andere Firmen bleiben erhalten.
Fehler beim dritten Schreiben rollen die echte PostgreSQL-Transaktion zurueck;
Bulk/Bulk und Bulk/Einzel mit gleichen Ausgangsversionen haben genau einen
Gewinner. Kein neues Datenbankschema.

Die Oberflaeche schuetzt offene Texte, sperrt Doppelaufrufe und fordert nach
unbekanntem Ergebnis bewusstes Neuladen. Ein verlorener HTTP-Erfolg kann einen
bereits gespeicherten Stand bedeuten; deshalb keine falsche Ruecknahmezusage
und kein automatischer Wiederholungsversuch. A-B-A/Sitzungswechsel und
Schliessen verwerfen alte Antworten. Vor Neuladen oder Bereichswechsel wird
das Verwerfen offener Eingaben bestaetigt. Die Ausgangsvorlage muss noch genau
die geladene Version haben; frisch gelesene Fremdaenderungen werden nicht
unbemerkt als neue Ausgangsbasis akzeptiert.

Die drei Speicher-/Ladeaktionen haben jetzt sichtbare Abstaende und auf
schmalen Ansichten eigene Zeilen. Laengere Beschriftungen umbrechen.
Eine unlesbare Kundenauswahl laesst den Firmeneditor nutzbar, zeigt einen
Hinweis und kann ueber Neuladen erneut angefordert werden. Der Kundenschluessel
wird dabei nicht ungefragt auf den Firmenstandard umgestellt.

Pruefgrenzen: Die echte Datenbankprobe verwendet Express/Prisma/PostgreSQL mit
Service-Kontextheadern, zwei synthetischen Firmen und eigenen Kundenprofilen.
Sie startet ausschliesslich einen eigenen, markierten PostgreSQL-15-Container
mit Loopback-Port und prueft Name, ID und Besitzmarke vor dessen Entfernung.
Keine bestehenden Datenbanken migriert oder geloescht. Der reproduzierbare
Befehl ist `pnpm --dir backend exec tsx scripts/rehearse-company-stationery.ts`.
Die Browserprobe verwendet echte Settings und API-Client mit synthetischen
HTTP-Antworten; Service Worker sind ausdruecklich blockiert. Anfangs lieferten
Offline-Antworten statt der HTTP-Fixtures eine andere Datenform; diese
Testaufbau-Fehlschlaege zaehlen nicht als erfolgreiche Abnahme. Offline-Cache,
JWT/Gateway, installierter Desktop und echte Mehrgeraete-/Druckabnahme bleiben
offen. Frontend und Invoice-Service muessen zusammen aktualisiert werden.

Quellzuordnung: 138 gruppierte Quellen, 99 verschiedene Testdateien als
Gruppennachweis, 182 Pflicht- und 80 separate Legacy-Suiten. Neue API-Suite,
Browserprobe und die fuenf beruehrten Backendpfade sind exakt dokumentiert.
Keine automatische Freigabe der uebrigen bereits vorhandenen Arbeitskopie.

Abschliessender Nachweis auf dem finalen Quellstand:

- Normaler Gesamtlauf: **182 Suiten / 2.725 Tests**, alle bestanden,
  nichts ausgelassen; 261,635 s. Der vorherige Zwischenlauf mit 2.724 Tests
  war ebenfalls gruen; die neue Kundenauswahl-Erholungspruefung ist im
  finalen Lauf enthalten. Log: `output/company-stationery-unit-final-2026-10-28.log`.
- Browser: **6/6** (32,582 s), keine ausgelassenen, unerwarteten oder
  wiederholten Faelle. Erfolgreicher gemeinsamer PUT, 900/320 px mit
  Abstand-/Umbruchpruefung, Konflikt samt bestaetigtem Verwerfen, verlorene
  Bestaetigung nach Commit ohne Wiederholung, Firmenwechsel waehrend Pending
  und Kundenauswahl-Erholung. Beide finalen PNG-Ansichten visuell kontrolliert:
  `output/company-stationery-view-0-2026-10-28.png` und
  `output/company-stationery-view-1-2026-10-28.png`.
- Invoice-Service: **18/18** Routen-/Vorlagenfaelle gruen. Echte PostgreSQL-
  Laborprobe mit sieben Pruefgruppen gruen, eigener Container nach verifizierter
  Besitzpruefung entfernt. Andere Container bleiben bestehen.
- Typecheck, gezieltes ESLint fuer alle beruehrten Frontend-/Browserdateien,
  regulaeres Lint, Desktop-Scope und Importclosure **401** gruen. Exakte
  Produktzuordnung 14/14 Pruefungen; Frontend-/Backend-Diffpruefungen sauber.
- Common und Invoice-Service bauen. Finaler Web-Produktionsbuild nach den
  letzten UI-Korrekturen: **19,54 s**, ausschliesslich unter
  `tmp/company-stationery-final-build-2026-10-28`. Der erste isolierte Build
  ohne die letzten UI-Korrekturen bleibt als Zwischenstand unter
  `tmp/company-stationery-build-2026-10-28` und ist kein finaler Nachweis.
- Vier bestehende Artefakte behalten die oben dokumentierten SHA256-Werte:
  Setup C8E36367...267A0, beta.yml 7F03CB5D...FF03,
  dist/index.html 24F89616...463F, app.asar DDB7C462...BBC9.
  Kein Deployment, echter Mailversand, Commit oder neuer Installer.

## Firmenauftritt nach der Einrichtung vom 28.10.2026

Die bisherige CI-Karte schrieb ihre Farbauswahl bereits lokal, bevor das
zentrale Speichern bestaetigt war. Sie sendete ausserdem Firmenname und Logo
aus den lokalen Formular-Props mit. Dadurch konnten alte Formularwerte einen
neueren Firmenstand ueberschreiben. Die zentrale Karte laedt jetzt zuerst
das Firmenprofil der authentifizierten aktiven Firma und zeigt ausschliesslich
dessen Namen, Adresse, Logo und Farben. Lokale Props und Farb-Caches dienen
nicht als Ersatzdaten bei einem zentralen Lesefehler.

**Firmenfarben speichern** sendet ausschliesslich Primaer-, Sekundaer- und
Akzentfarbe an den vorhandenen Profil-PATCH. Firmenname, Logo und Anschrift
werden dabei nicht mitgeschrieben. Erst eine bestaetigte Antwort mit den
gewaehlten Farben uebernimmt das Serverprofil in die lokale Darstellung.
Hexfarben werden dabei ohne Unterscheidung der Gross-/Kleinschreibung
verglichen. Die Firmenzugehoerigkeit wird vor dem Aufruf und die
Sitzungsidentitaet nach der Antwort geprueft. Ein synchrones Schreib-Ref
verhindert Doppelaufrufe; Felder und Neuladen sind waehrenddessen gesperrt.

Ein unbekanntes Speicherergebnis behaelt die Eingaben und sperrt weitere
Schreibversuche bis zum bewussten Neuladen. Vor dem Ersetzen eigener Farben
wird nachgefragt. Das Neuladen liest den gespeicherten Stand und stellt dessen
Darstellung wieder her, ohne den Schreibaufruf zu wiederholen. Eine alte
Antwort nach Firmen-/Benutzer-/Rollenwechsel oder Schliessen wird verworfen,
auch nach A-B-A. Teamkonten lesen den Firmenauftritt ohne Schreibaktionen;
fehlende, inaktive oder nicht berechtigte Konten loesen keinen Profilabruf aus.

Die Karte passt sich an ihre eigene Breite an. Farbfelder, lange Firmennamen
und Speicher-/Ladeaktionen bleiben bei 900/320 px lesbar. Die Farbvorschau
waehlt eine lesbare Schriftfarbe. Sehr helle Firmenfarben werden wie bisher
fuer die Bedienoberflaeche kontrastgerecht angepasst; die originalen
Firmenfarben bleiben getrennt gespeichert. Ein neuer Hinweis erklaert diesen
Unterschied. Die lokale Beta behaelt ihren ausdruecklich lokalen Speicherweg.

Gezielte Nachweise: 48/48 Profil-/Einrichtungs-/CI-Faelle bestanden,
einschliesslich 18 neuer Kartenfaelle. Gemeinsamer Chromium-Lauf mit echter
Karte, echtem Profilclient und synthetischem HTTP: **12/12** (69,544 s), davon
sechs neue CI-Faelle und sechs bestehende Briefpapierfaelle; keine
unerwarteten, wiederholten oder ausgelassenen Faelle. Erfolgsantwort erst
nach Freigabe, drei PATCH-Felder, unbekanntes Ergebnis nach Commit,
Firmenwechsel waehrend Pending, Lesefehler/Neuladen und Teamrolle geprueft.
Beide neuen Ansichten visuell kontrolliert:
`output/company-branding-view-0-2026-10-28.png` und
`output/company-branding-view-1-2026-10-28.png`.

Grenzen: Kein neuer Profil-Endpunkt, keine Migration. Der vorhandene
Profil-PATCH verwendet weiterhin die zuletzt geschriebene Farbauswahl bei
gleichzeitiger Bearbeitung; kein serverseitiger Versionskonfliktschutz fuer
CI behauptet. Eine eigene Bearbeitung von Firmenstammdaten/Logo ist von
diesem gezielten Farb-PATCH getrennt zu behandeln. Die HTTP-Probe blockiert
Service Worker und ersetzt keine JWT-/Gateway-, Offline-Cache-, echte
Mehrgeraete- oder installierte Desktop-Abnahme. Keine Veroeffentlichung oder
Aktualisierung einer Firmeninstallation.

Inventar: 138 gruppierte Quellen, 100 unterschiedliche Testdateien als
Gruppennachweis, 183 Pflicht- und 80 separate Legacy-Suiten. Die neue
Karten-Suite und Browserprobe sind exakt erfasst. Reproduzierbare
Browserprobe: `npm run test:e2e:company-branding`.

Finaler Nachweis:

- **183 Suiten / 2.743 Tests bestanden**, keine ausgelassen; 344,694 s.
  Alle 18 neuen Kartenfaelle sind im regulaeren Inventar enthalten.
  Log: `output/company-branding-unit-final-2026-10-28.log`.
- Gemeinsamer Browserlauf **12/12**, 69,544 s, null unerwartete,
  wiederholte oder ausgelassene Faelle. Die beiden Briefpapieransichten
  dieses Laufs stimmen per Hash mit den vorherigen finalen Bildern ueberein.
  Der erste CI-Browserlauf mit 3/6 ist kein Nachweis: Er erwartete dieselbe
  rohe und kontrastangepasste Farbe. Der finale Lauf prueft stattdessen
  die unveraenderte gespeicherte Firmenfarbe und den Kontrast der angewendeten
  Oberflaechenfarbe getrennt.
- Typecheck und gezieltes ESLint fuer Karte, neue Suite und Browserprobe
  sowie regulaeres Lint, Desktop-Scope, Inventar und Produktzuordnung gruen.
  Importclosure **401**, dokumentierter Frontend-Diff sauber.
- Isolierter Produktionsbuild **19,36 s**, ausschliesslich unter
  `tmp/company-branding-build-2026-10-28`. Kein Austausch von `dist` oder
  einem Installer und kein neues Backend-Build-/Datenbankabnahmeversprechen.
- Die vier beobachteten Artefakte sind unveraendert: Setup-EXE
  C8E36367...267A0, beta.yml 7F03CB5D...FF03,
  dist/index.html 24F89616...463F und app.asar DDB7C462...BBC9.
  Kein Commit, Mailversand oder Deployment.

## Firmenstammdaten und Logo nach der Einrichtung vom 28.10.2026

Die Firmenkarte bietet jetzt **Firmenprofil bearbeiten** fuer Administration
und Projektleitung. Ein eigener Dialog laedt den aktuellen zentralen Stand;
Anzeigename, Firmenname auf Belegen, Anschrift, Kontaktangaben, Dokumentenfuss
und Logo lassen sich gezielt aendern. Der Dialog verwendet den gemeinsamen
verschiebbaren/groessenanpassbaren Fensterrahmen mit festen Footeraktionen.
Vor dem Schliessen mit offenen Eingaben wird nachgefragt. Bank-, Steuer-,
Farb- und Onboardingwerte werden nicht pauschal mitgeschrieben.

Der neue `PATCH /invoices/issuer-profile/details` akzeptiert nur kontrollierte
`changes` und die zugehoerigen `expectedValues`. Beim SQL-Update werden alle
beruehrten Felder mit ihren gelesenen Originalwerten verglichen. Null und
Leerstring bleiben unterschiedliche Ausgangswerte. Bei einem Konflikt eines
Feldes wird kein anderes geaendertes Feld uebernommen; die Antwort ist 409.
Der Vergleich und die Rueckgabe laufen in derselben Transaktion. Parallele
Details-Editoren fuer dieselben Ausgangswerte haben genau einen Gewinner.
Eine Schemaaenderung ist nicht erforderlich.

Logos werden als PNG/JPG/WebP bis 1 MB gelesen und tatsaechlich dekodiert.
Unlesbare oder uebergrosse Bilder ersetzen keine vorhandene Vorschau.
Das gespeicherte Datenbild bleibt auf 1.400.000 Zeichen begrenzt. Beim
Austauschen sendet der Client das neue Bild und nur den SHA256-Fingerabdruck
des alten Bildes. Der Dienst vergleicht den Fingerabdruck unter einer
Organisation-Zeilensperre. Dadurch passen auch groessere Bildwechsel in die
bestehende 2-MiB-Requestgrenze. Ein Sitzungswechsel waehrend des Hashens
verhindert bereits den Schreibaufruf.

Speichern, Importieren und Schliessen sind gegen Doppelaufrufe geschuetzt.
Konflikte und unbekannte Bestaetigungen behalten die Eingaben und sperren
einen weiteren Schreibversuch bis zum bewussten Neuladen. Das Neuladen
fragt vor dem Ersetzen eigener Angaben nach, liest den gespeicherten Stand
und gleicht die Firmenkarte ab, ohne den PATCH zu wiederholen. Spaete Antworten
nach Firmen-/Benutzerwechsel oder A-B-A werden verworfen. Offene Farben
muessen beim Wechsel in den Stammdatendialog bewusst verworfen werden.

Profil-GETs verwenden `cache: no-store`; der Dienst sendet
`Cache-Control: private, no-store`. Der Service Worker behandelt den
Issuer-Profilpfad ausdruecklich nicht, sodass kein altes Cache-Profil als
Ersatz einer anderen Sitzung angezeigt wird. Ein isolierter Worker-Test
prueft diese Ausnahme einschliesslich Queryvarianten und die unveraenderte
Behandlung anderer API-Pfade. Keine allgemeine Offline-Cache-Freigabe.

Gezielte Nachweise: 50/50 Faelle fuer Details, Kartenintegration,
Profilclient und Logogrenzen bestanden; zwei weitere Worker-Faelle sind im
regulaeren Inventar. Invoice-Service 14/14 bestehende Profil-/Vorlagenfaelle
gruen. Die eigene PostgreSQL-Containerprobe besteht zwoelf Pruefgruppen mit
echten HTTP-Routern/Prisma: darunter parallele Details-/Logo-CAS-Aufrufe,
Feldkonflikte ohne Teiluebernahme, Rollen, andere Firmen und Erhalt separat
geaenderter Farben. Der eigene Container wurde nach Besitzpruefung entfernt.

Browserprobe: 11/11 einschliesslich fuenf neuer Detailsfaelle, 18,969 s,
keine unerwarteten, ausgelassenen oder wiederholten Faelle. Nachlauf nur zur
vollstaendigen Sichtpruefung des Logo-Bereichs: 2/2 bei 900/320 px, 9,359 s.
Vier finale Dialogbilder unter `output/company-profile-view-0-2026-10-28.png`
bis `output/company-profile-view-3-2026-10-28.png` kontrolliert. Die erste
Logo-Bildprobe hatte unter gleichzeitiger hoher Testlast einen
Navigations-Timeout; sie wird nicht als erfolgreicher Nachweis gezaehlt.

Grenzen: Service-Kontextheader in der Datenbankprobe und synthetische
Browser-HTTP-Antworten ersetzen keine Gateway-/JWT- oder echte Firmenabnahme.
Die Browserprobe blockiert Service Worker; der konkrete Cacheausschluss ist
separat getestet. Alte unbedingte Profil-PATCHs und die Farbspeicherung bleiben
kompatibel und verwenden weiterhin den zuletzt geschriebenen Stand. Der
CAS-Schutz betrifft diesen neuen Detailsweg. Installer-, Druck- und
Mehrgeraeteabnahme bleiben offen. Frontend, Invoice-Service und Service Worker
muessen gemeinsam aktualisiert werden. Kein Deployment und keine Migration
einer bestehenden Firmendatenbank.

Aktuelles Inventar: 140 gruppierte Quellen, 103 verschiedene Testdateien als
Gruppennachweis, 186 Pflicht- und 80 separate Legacy-Suiten. Importclosure
403 gruen. Neue Quelldateien, Tests und der Worker sind exakt zugeordnet.

Finaler Nachweis dieses Nachlaufs:

- **186 Suiten / 2.768 Tests vollstaendig bestanden**, 230,650 s,
  unveraenderte Zeitlimits; Befehl `npm test -- --maxWorkers=2`.
  Log: `output/company-profile-unit-controlled-2026-10-28.log`.
  Der erste stark parallele Lauf hatte Arbeitszettel-Timeouts unter
  gleichzeitiger Build-/Browserlast und wurde abgebrochen. Sein Log
  `output/company-profile-unit-final-2026-10-28.log` ist kein Freigabenachweis.
- Profilbrowser **11/11** (18,969 s), vier final gepruefte Dialogbilder.
  Zwei reine Sichtpruefungen nach explizitem Scrollen zum Logo **2/2**
  (9,359 s). Der vollstaendige 11er-JSON-Bericht ist unter
  `output/company-profile-browser-results-2026-10-28.json` erhalten.
- Invoice-Service **14/14** und die erweiterte PostgreSQL-Probe mit
  **zwoelf Pruefgruppen** gruen, einschliesslich parallelem Logo-Hash-Vergleich.
  Keine vorhandenen Firmen-/Projekt-Datenbanken veraendert.
- Typecheck, gezieltes ESLint, Desktop-Scope und Importclosure **403**
  bestanden. Frontend- und Backend-Diffpruefungen sauber. Common und
  Invoice-Service bauen. Isolierter Web-Produktionsbuild unter
  `tmp/company-profile-build-2026-10-28` erfolgreich (rund 1 min 55 s).
- Setup-EXE C8E36367...267A0, beta.yml 7F03CB5D...FF03,
  dist/index.html 24F89616...463F und app.asar DDB7C462...BBC9 haben die
  unveraenderten SHA256-Werte. Kein Installer, Commit, Versand oder Deployment.

## Servercache und Sitzungsgrenzen vom 28.10.2026

Der Service Worker speicherte bisher unter anderem Projekte, Rechnungen,
Dokumente und Teamdaten nach URL ohne Kontozuordnung. Bei einer unterbrochenen
Verbindung konnte dadurch der Cache einer anderen Firma zurueckkommen.
Die neue Worker-Version v3 speichert nur oeffentliche Programmdateien und
die oeffentliche App-Huelle. API-Pfade, Authentifizierungswege, Anfragen mit
Kontokennungen/Authorization oder `cache: no-store` werden ausschliesslich
ueber das Netzwerk mit `no-store` geladen. Es gibt dafuer weder einen
CacheStorage-Schreibpfad noch einen Offline-Ersatz aus alten Serverantworten.

Beim Aktivieren entfernt der Worker alte eigene Daten-/Zugangsdaten-Caches
und sensible Eintraege aus eigenen Programm-Caches. Fremde Cache-Namen und
der vorhandene Backup-Cache bleiben erhalten. Der bisherige breite
Cache-Loeschbefehl wird auf die eigenen oeffentlichen Caches begrenzt.
Die aeltere unkontrollierte Hintergrundsynchronisierung ueber gespeicherte
Tokens wurde entfernt. IndexedDB-Entwuerfe und Warteschlangen werden weder
geloescht noch automatisch versendet; `FORCE_SYNC`/Background-Sync meldet
stattdessen den Bedarf einer kontrollierten Uebernahme. Eine solche
kontobezogene Uebernahmeoberflaeche ist weiterhin ein eigener Arbeitsschritt.

Der API-Client verwendet fuer Serverdaten generell `no-store`. Er prueft
die Sitzungsidentitaet vor dem Senden, nach dem Empfang und nach dem
asynchronen Lesen von JSON, PDF/Blob, Text oder Binaerdaten. Nach einem
Kontowechsel oder A-B-A werden alte Antworten verworfen; geplante Wiederholungen
werden nicht an eine andere Firma gebunden. `clearSession` sperrt zudem neue
API-Aufrufe bis zur Veroeffentlichung einer neuen Identitaet. Eine lokale
`ApiSessionChangedError` ist bewusst kein HTTP-409-Versionskonflikt: Ein
bereits gesendeter Schreibvorgang kann serverseitig schon gespeichert sein.

Die einmalige autorisierte 401-Erneuerung bleibt erhalten und verwendet
danach die neuen Zugangsdaten. Nur eine erwartete Tokenrotation innerhalb
desselben Firmenkontos darf diesen Aufruf erneuern; Konto-/Abmeldewechsel
duerfen das nicht. Netzwerk-/Serverwiederholungen folgen weiterhin der
jeweiligen bestehenden API-Konfiguration. Keine allgemeine neue Idempotenz
oder Ruecknahme bereits gesendeter Schreibvorgaenge behauptet.

Die Abmeldung entfernt die lokale aktive Identitaet sofort und sperrt
Anmeldung/Registrierung bis zum Abschluss der Provider-Abmeldung. Eine
verspaetete Sitzungserkennung oder Tokenantwort darf den Benutzer nicht
wieder einsetzen oder eine neue Sitzung ueberschreiben. Eigene Druck-/
Rechnungseinstellungen werden vor dem Leeren der aktiven Darstellung unter
ihrem bisherigen Besitzer abgelegt; Entwuerfe bleiben erhalten. Die zentrale
Navigation zeigt eine gespeicherte Firmenmarke nur fuer das passende Konto.
Cookie-basierte API-Sitzungen laden ihr Firmenprofil ebenfalls neu.

Gezielte Pruefung: 62/62 Faelle fuer API-Client, AuthContext, Cache-Regeln,
Profil-Darstellung sowie Anmelde-/Kontoseiten bestanden. Die aeltere
Login-Testattrappe wurde um die nun benoetigten Identitaetsmethoden ergaenzt;
der erste gezielte Lauf mit einer unvollstaendigen Attrappe zaehlt nicht.

Echte Chromium-Service-Worker-Probe: **6/6**, ohne deaktivierte Worker oder
Browser-Routenattrappen. Ein ausschliesslich lokaler, eigener HTTP-Server mit
synthetischen Konten reproduziert zuerst das Fehlverhalten einer alten
Test-Worker-Version (Firma B erhaelt offline Firma A). Nach dem echten
Worker-Update kommt Firma B aus dem Netzwerk; bei Verbindungsfehlern scheitert
die API-Anfrage. Cookie- und Headerkonten, mehrere API-Familien, eigene/fremde
Caches, oeffentliche Dateien offline und eine unveraenderte IndexedDB-
Warteschlange ohne Server-Schreibaufruf werden geprueft. Keine echten Firmen-
oder Providerkonten, keine menschlichen Zugangsdaten und kein fremder Server.

Reproduzierbar mit `npm run test:e2e:session-cache`; die Probe ist auch im
Release-Pruefbefehl `quality:beta` enthalten. Das vollstaendige Release-Gate
inklusive Installer wurde hierdurch nicht ausgefuehrt oder freigegeben.
Frontend und der aktivierte Worker muessen gemeinsam aktualisiert werden;
ein noch aktiver alter Worker erhaelt die neuen Regeln nicht durch React-HMR.
Die vorhandene Update-Bestaetigung wird beibehalten. Keine pauschale
Freigabe fuer Offline-Firmentransaktionen, lokalen Datenschutz aller Altformate,
Benachrichtigungen, echten Provider/JWT oder den installierten Desktop.

Inventar: 141 gruppierte Quellen, 105 unterschiedliche Testdateien als
Gruppennachweis, 188 Pflicht- und 80 separate Legacy-Suiten. Importclosure
403 gruen. Worker, Sitzungs-/Clienttests, eigener Browser-Pruefbefehl und
Konfiguration sind exakt dokumentiert. Keine Firmendatenbank oder Migration
geaendert und kein Deployment ausgefuehrt.

Finaler Gesamtlauf dieses Nachlaufs: **188 Suiten / 2.803 Tests vollstaendig
bestanden**, nichts ausgelassen, unveraenderte Zeitlimits, zwei Worker,
559,734 s (`output/session-cache-unit-final-2026-10-28.log`). Typecheck,
regulaeres und gezieltes ESLint, Desktop-Scope, Inventar und Importclosure
403 gruen. Keine erreichbare geaenderte Quelle ausserhalb der Zuordnung;
Artefakthygiene bestanden.

Isolierter Produktionsbuild mit `VITE_USE_API=true`, `VITE_AUTH_MODE=api`
und `VITE_API_URL=/api` erfolgreich: `tmp/session-cache-build-2026-10-28`,
24,95 s. `public/sw.js` und die ausgelieferte Worker-Datei sind SHA256-gleich:
804B9609F4DF0F50F52830EBBAA567072C24A901CD4BAFFED19F362E3C8D5593.
Der normale Dist-Ordner und die bestehenden Installer wurden nicht gebaut.
Die vier bestehenden Artefakte stimmen weiter mit den Ausgangswerten ueberein
(`output/session-cache-artifact-hashes-2026-10-28.json`): Setup-EXE
C8E36367...267A0, beta.yml 7F03CB5D...FF03, dist/index.html
24F89616...463F und app.asar DDB7C462...BBC9. Kein Commit und kein Deployment.

## Ansichten und Fenster je Anmeldung vom 28.10.2026

Der bisherige globale React-Query-Client lebte oberhalb der Anmeldung.
Mehrere Hooks, unter anderem die Angebotssuche, verwenden gemeinsame
Abfrageschluessel ohne Firmenkennung. Damit konnte ein neuer Benutzer trotz
korrekter neuer Netzwerkanfragen zunaechst einen warmen alten Listenstand
sehen. Die bereits vorhandene Schluesselung einzelner Projekthooks allein
deckt diesen gemeinsamen Speicher nicht ab.

`AccountWorkspace` erzeugt nun einen eigenen Query-Client und einen eigenen
Fenstermanager fuer jede angemeldete Identitaet. Der Schluessel enthaelt
Anmeldemodus, Sitzungsgeneration, Firma, Mitarbeiter, bekannte Rolle,
Kontostatus und die normalisierte Berechtigungsmenge. Die alte globale
Instanz in `main.tsx` und der aeussere Fenstermanager in `App.tsx` entfallen.
Bei einem Wechsel wird der komplette untergeordnete Zustand neu aufgebaut,
einschliesslich Filter, Auswahl und geoeffneter Details. Abgehaengte
Query-Clients werden geleert, ihre Abfragebeobachter abgebrochen. Eine
StrictMode-Effektwiederholung darf dagegen den noch aktiven Client nicht
zerstoeren; dies wird direkt geprueft.

Anmeldung und Abmeldung erhoehen die Sitzungsgeneration auch dann, wenn
derselbe Mitarbeiter derselben Firma erneut angemeldet wird. Eine gueltige
Token-Erneuerung veraendert diese Generation nicht und erhaelt laufende
Eingaben. Reine Profilaenderungen sowie umsortierte/doppelte identische
Berechtigungen loesen keinen unnoetigen Neuaufbau aus. Bereits vorhandene
firmeneigene Zwischenentwuerfe bleiben in ihrem getrennten Sitzungsspeicher
erhalten und muessen bewusst wiederhergestellt werden.

Die Mutationsvorgabe wartet bei fehlender Verbindung nicht mehr auf eine
spaetere Anmeldung oder Wiederverbindung: `networkMode: always`, kein
automatischer React-Query-Schreibretry. Ein Schreibversuch erhaelt seinen
Verbindungsfehler sofort. Bestehende ausdrueckliche API-Retry- und
Idempotenzregeln bleiben separat; ein bereits beim Server angekommener
Auftrag wird durch einen UI-Wechsel nicht rueckgaengig gemacht. Die separate
lokale Desktop-Beta wird dadurch nicht in eine zentrale Offline-Buchhaltung
umgewandelt.

Neue direkte Verhaltensnachweise: 14 Workspace-Faelle und zwei erweiterte
AuthProvider-Faelle. Darunter warme Angebotssuche beim Firmen-/Mitarbeiter-/
Rollen-/Berechtigungs-/Statuswechsel, Abmeldung, A-B-A, neue Sitzung bei
gleichen IDs, stabiler Refresh, verspaetete Antworten, StrictMode,
geschlossene Fenster, eigene Entwurfswiederherstellung und kein automatischer
Schreibaufruf beim Wiederverbinden. Der erste gezielte Befehl lief noch vor
Eintragung der neuen Suite nur durch die zwei bestehenden Suiten; er ist
kein Nachweis fuer die neue Workspace-Suite. Diese ist inzwischen explizit
in beiden Inventarlisten erfasst.

Chromium-Nachweis mit echtem AuthProvider, Angebotshook/API-Client,
Fensterkomponente und Entwurfshook: drei Faelle bestanden, final 17,9 s.
Der eigene Vite-Server verwendet synthetische HTTP-Antworten und leere
Supabase-Konfiguration; es wird kein reales Konto angemeldet. Die Worker
sind hier bewusst blockiert, ihr sechsfacher echter Nachweis steht im
vorigen Abschnitt. Der Browser prueft Firmenwechsel mit geschlossenem
Detailfenster und getrenntem Entwurf, Refresh gegen erneute Anmeldung sowie
eine nach dem Wechsel vollstaendig eingetroffene alte Angebotsantwort.
Reproduzierbar mit `npm run test:e2e:workspace-isolation`; im Release-Gate
vor dem Worker-Test ergaenzt. Keine pauschale Freigabe fuer globale Alt-
Singletons, Benachrichtigungen, alle lokalen Datenformate, servergesteuerte
sofortige Rechteerneuerung, echte Provider/JWT oder den installierten Desktop.

Aktuelles Inventar: 142 gruppierte Quellen, 106 verschiedene Testbelege,
189 Pflicht- und 80 Legacy-Suiten. Die Startdatei sowie Browserkonfiguration
und -spezifikation sind exakt dem Kandidaten zugeordnet. Importclosure 404
gruen. Keine Backendquelle, Firmendatenbank oder Migration veraendert.

Gezielter abschliessender Lauf: **5 Suiten / 55 Faelle bestanden** (136,034 s),
einschliesslich bestehender Fenster- und Kontoseitenregressionen. Typecheck,
gezieltes ESLint ohne Warnungen und Desktop-Scope bestanden. Das separate
Browser-Gate `test:e2e:workspace-isolation` steht nun auch in `quality:beta`.

Finaler Gesamtlauf: **189 Suiten / 2.819 Tests bestanden**, nichts
ausgelassen, unveraenderte Zeitlimits, zwei Worker (433,090 s).
Log: `output/workspace-isolation-unit-final-2026-10-28.log`.
Regulaeres und gezieltes Lint, Typecheck, Desktop-Scope, Inventar,
Importclosure 404, Frontend-Diff und Artefakthygiene gruen. Keine pauschale
Freigabe fuer reale Firmen, das gesamte Release-Gate oder den Installer.

Der anschliessende echte App-Start-Nachlauf pruefte zwei bestehende
Browserfaelle. Der erste Versuch stoppte am korrekt geoeffneten
Ersteinrichtungsfenster, das die Dashboard-Ueberschrift vor Zugriff abschirmt.
Der regulare Anmeldefall setzt nun explizit die bereits eingerichtete
synthetische Firma voraus; der getrennte Ersteinrichtungsfall prueft
unveraendert Fenster, Tastaturfokus und Schliessen.

Im zweiten Versuch zeigte sich zusaetzlich ein echter Navigationsfehler:
Beim Scope-Umbau blieb der HashRouter zunaechst innerhalb des nun haeufiger
neu aufgebauten Anmeldebereichs. Der asynchrone alte Login-Handler konnte
danach an einen bereits ersetzten Router navigieren: URL Dashboard, sichtbare
Anmeldeseite. Der HashRouter liegt jetzt ausserhalb des AuthProvider;
Kontodaten, Query-Cache und Fenster liegen weiterhin innerhalb des getrennten
Workspace. Die Navigation bleibt ueber die Anmeldung hinweg stabil.

Nach dieser Korrektur **beide echten App-Startfaelle bestanden** (9,8 s),
einschliesslich regulaerer Anmeldung ohne Laufzeitfehler und kompletter
Tastaturfuehrung des Ersteinrichtungsfensters. Die beiden ersten Fehlversuche
sind keine Freigabenachweise; JSON-/Kontextbelege sind unter
`output/workspace-isolation-app-smoke-first-*` und `...-second-*` erhalten.
Der gruen gepruefte Nachlauf steht in
`output/workspace-isolation-app-smoke-verified-2026-10-28.log`.
Der Vollauf mit 433,090 s und der erste isolierte Build (24,19 s) lagen vor
dieser Navigationskorrektur; der endgueltige Stand wird gesondert geprueft.

Der endgueltige API-Web-Build nach der Navigationskorrektur ist unter
`tmp/workspace-isolation-final-build-2026-10-28` erfolgreich (14,21 s).
Der passende Worker ist hashgleich enthalten. Typecheck, regulaeres Lint,
Desktop-Scope, Importclosure 404 und Diffpruefung des korrigierten Standes
gruen. Die vier bestehenden Release-/Dist-Artefakte bleiben SHA256-gleich
mit den Ausgangswerten aus `output/session-cache-artifact-hashes-2026-10-28.json`.
Der normale Dist-Ordner und die Installer wurden nicht neu gebaut;
kein Commit, Versand, Backend-/Datenbankeingriff oder Deployment.

Endgueltiger Vollauf nach der Routerkorrektur: **189/189 Suiten und
2.819/2.819 Tests bestanden**, nichts ausgelassen, unveraenderte Zeitlimits,
zwei Worker, 276,988 s. Nachweis:
`output/workspace-isolation-unit-verified-2026-10-28.log`.
Damit gehoeren der vollstaendige Pflichtlauf, die drei zentralen
Workspace-Browserfaelle, die zwei regulaeren App-Startfaelle und der finale
isolierte Produktionsbuild zum geprueften Stand. Die erste vollstaendige
Pruefung mit 433,090 s bleibt als Zwischennachweis vor der Routerkorrektur
erhalten. Das gesamte Release-Gate, echte Provider-/Firmenkonten und die
installierte Windows-Version sind weiterhin keine hier erteilte Freigabe.

## Abmeldung bei Verbindungsproblemen vom 28.10.2026

Die lokale Identitaet wurde bisher sofort geloescht, ein Fehler beim
API-Logout oder ein `{ error }`-Ergebnis des Providers aber nicht als fehlende
Bestaetigung ausgewertet. Nach erneutem Laden konnte der Server bzw. der
SDK-Speicher deshalb wieder das alte Konto liefern. Auch ein haengender
Anmelde-/Abmeldeaufruf hatte im eigenen API-Pfad keine verlaessliche Grenze.

Die neue `authSessionBoundary` speichert nur Version, zufaellig ergaenzte
Revisionskennung und Abmeldestatus, keine Zugangsdaten oder Firmeninhalte.
Die Abmeldung schreibt eine gemeinsame Sperre sowie eine eigene Tab-Kopie.
Ist der gemeinsame Speicher voll, schuetzt die Tab-Kopie weiterhin das
Neuladen. Bei Lesefehlern wird keine Sitzung automatisch wiederhergestellt.
Ein Fehler beider Schreibversuche wird sichtbar gemeldet; in diesem Fall
kann ohne bestaetigten Server-Logout kein dauerhaft gespeicherter Schutz
versprochen werden. Andere Entwuerfe, Firmenprofile und Backups werden nicht
durch die neue Sperre geloescht.

Solange die Sperre besteht, ruft die automatische Anmeldung weder `/auth/me`
noch die gespeicherte Provider-Sitzung zur Wiederanmeldung auf. Nur eine
erfolgreich gepruefte, ausdrueckliche Anmeldung kann sie freigeben. Auch der
aktive Zustand erhaelt eine neue Revision: Ein verzoegerter alter Aufruf
darf nach Abmelden und erneutem Anmelden nicht durch einen A-B-A-Vergleich
wieder gueltig werden. Eine in einem anderen Tab erfolgreiche Anmeldung
entfernt die eigene Abmeldekopie des urspruenglichen Tabs nicht.
Speicherereignisse und erneuter Fensterfokus pruefen die Revision und
entfernen eine inzwischen ueberholte lokale Identitaet und deren Workspace.

Die eigenen API-Anfragen fuer Sitzungserkennung, Bootstrap, Anmeldung,
Abmeldung, Token-Erneuerung und Registrierung verwenden `no-store` und eine
Zehn-Sekunden-Grenze einschliesslich des JSON-Lesens. Bei Ablauf wird Fetch
abgebrochen und die Oberflaeche wieder bedienbar. Es gibt keinen automatischen
Schreibretry und keine spaetere Abmeldewiederholung ueber einer neuen Sitzung.
Ein bereits serverseitig ausgefuehrter Vorgang wird hierdurch nicht
zurueckgenommen. Die Zeitgrenze betrifft diese API-Anfragen; die eigenen
Supabase-SDK-Operationen erhalten dadurch keine neue Abbruchgarantie.

HTTP-Fehler und Provider-Fehlerobjekte werden bei Logout ausgewertet. Die
Anmeldeseite unterscheidet eine neutrale Abmeldeinformation von einer roten
Fehlermeldung bei falschen Zugangsdaten. Der Anmeldefehler liegt im
AuthProvider und bleibt damit beim Neuaufbau der Anmeldeansicht sichtbar.
Eine konfigurierte zentrale Anmeldung weicht nicht auf lokale Testkonten
aus. API-Sitzungen werden nur fuer ein aktives, vollstaendiges Firmenkonto
mit bekannter Rolle und gueltiger Berechtigungsmenge uebernommen. Die
gesonderte lokale Entwicklungs-Beta verwendet diese zentrale Sperre nicht.

Gezielte Pruefung: **5 Suiten / 59 Faelle bestanden** (16,294 s), darunter
13 neue Sperr-/Speicherfaelle sowie die erweiterten AuthProvider-Faelle fuer
Server-/Netzfehler, erneutes Mounten, explizite Wiederanmeldung, abgelehnte
Zugangsdaten, Revisionen, andere Fenster, zehnsekundige Netzwerk-/Body-
Zeitueberschreitungen, Provider-Fehlerobjekte und ungueltige API-Konten.
Typecheck und gezieltes ESLint ohne Fehler oder Warnungen bestanden.

Die echte Chromium-Probe `npm run test:e2e:workspace-isolation` umfasst jetzt
**sechs Faelle**, final 15,5 s. Sie verwendet den echten AuthProvider,
API-Client, Fenster-/Entwurfshook sowie die echte Anmeldeseite mit
synthetischem HTTP. Eine frisch geladene Seite bleibt abgemeldet, obwohl
der Testserver erneut das alte Konto liefern wuerde; `/auth/me` wird gar
nicht aufgerufen. Zwei echte Tabs pruefen die gemeinsame Abmeldung und die
getrennte Tab-Sperre. Die echte Anmeldeseite zeigt den Fehler und ermoeglicht
einen bewusst erneut ausgefuellten Versuch. Die bestehenden drei Workspace-
Faelle bleiben gruen. Zusaetzlich regulaerer App-Start und Einrichtungsfenster
**2/2** bestanden (12,5 s). Keine realen Benutzer, Cookies, JWT oder Provider-
Konten verwendet; Worker-Verhalten bleibt der separate vorangehende Nachweis.

Der erste erweiterte Browserlauf erwartete irrtuemlich einen aktivierten
Absenden-Knopf nach dem Formular-Neuaufbau, obwohl die Pflichtfelder leer
waren. Der finale Test prueft zunaechst die bedienbaren Felder und danach
das aktive Absenden erst nach erneutem Ausfuellen; die Pflichtfeldpruefung
bleibt erhalten. Der erste Fehlversuch ist unter
`output/auth-logout-browser-first-2026-10-28.json` und dem zugehoerigen Log
erhalten und zaehlt nicht als Freigabenachweis.

Inventar: 143 gruppierte Quellen, 107 unterschiedliche Testbelege, 190
Pflicht- und 80 Legacy-Suiten, Importclosure 405 gruen. Domain, Pflichtsuite
und die erweiterte Browserprobe sind exakt zugeordnet. Keine Backendquelle,
Migration oder Firmendatenbank geaendert. Reale Provider-/Cookie-Abnahme,
serverweite Abmeldung anderer Geraete, konkurrierende entfernte Sitzungs-
Vorgaenge und installierter Desktop bleiben eigenstaendige Abnahmen.

Abschliessender Pflichtlauf: **190/190 Suiten und 2.845/2.845 Tests
bestanden**, nichts ausgelassen, unveraenderte Zeitlimits, zwei Worker,
406,940 s (`output/auth-logout-unit-final-2026-10-28.log`). Typecheck,
gezieltes/regulaeres Lint, Desktop-Scope, Importclosure 405, Inventar,
Frontend-Diff und Artefakthygiene gruen. Das vollstaendige Release-Gate mit
Installer und die reale Providerabnahme wurden nicht hierdurch freigegeben.

Der isolierte API-Web-Produktionsbuild unter
`tmp/auth-logout-build-2026-10-28` besteht (15,43 s); der ausgelieferte Worker
stimmt per SHA256 mit der Quelle ueberein. Setup-EXE, beta.yml,
dist/index.html und app.asar bleiben hashgleich mit den Ausgangswerten aus
`output/session-cache-artifact-hashes-2026-10-28.json`. Kein neuer Installer,
Commit, Versand, Backend-/Datenbankeingriff oder Deployment.

## Echte lokale Sitzungsabnahme in Web und Windows vom 28.10.2026

Die bisher synthetisch geprueften Sitzungsgrenzen haben jetzt einen eigenen
Opt-in-Nachweis mit echtem lokalem Supabase-Anmeldedienst, echten JWTs,
Produktions-Gateway und Einkaufsrouter. Jeder Lauf legt ausschliesslich eine
neue `auth_gateway_test_*`-Datenbank mit aktuellem Schema und synthetische
Providerkonten an. Die lokale normale Anwendungsdatenbank und entfernte
Projekte werden weder gelesen noch migriert. Externe Browserziele sind gesperrt.

Wiederholbar aus `backend/` nach Start des isolierten Anmeldelabors:

- `pnpm test:auth-session-browser`
- `pnpm build:local-beta-desktop`, danach `pnpm test:auth-session-desktop`

Die separate Windows-Ausgabe liegt unter `release/local-auth-desktop/`;
das normale `dist/`, der normale Installer und dessen Update-Metadaten
werden dabei nicht ersetzt. Der neue Pruefbaustein ist
`backend/scripts/rehearse-auth-session.ts`; bestehender Laboraufbau und
Bereinigung bleiben in `test-local-auth-gateway.ts`.

Neun Faelle bestehen jeweils in Chromium und im frisch gebauten Electron-Paket:
echte Firmen-A-Sitzung wiederherstellen, falsches Passwort sichtbar ablehnen,
ausdruecklich zu Firma B wechseln, beide Fenster abmelden, urspruengliches
Fenster nach Anmeldung des anderen Kontos gesperrt halten, Verbindungsabbruch
bei Provider-Abmeldung behandeln, nach Neuladen gesperrt bleiben, frische Seite
bzw. vollstaendigen nativen Prozessneustart gesperrt ueberstehen und danach nur
mit bewusster echter Anmeldung wieder Firma A oeffnen. Beide Firmen sehen
ausschliesslich ihre eigene zentrale Bestellung.

Der Fehlerfall unterbricht ausschliesslich die echte lokale Logout-Verbindung;
keine Antwort wird erfunden. Anschliessend akzeptiert der echte Gateway das
vorherige Token weiterhin. Trotzdem darf weder Neuladen noch nativer Neustart
einen automatischen Firmenkonto-Bootstrap ausloesen. Dieser Vergleich wird
serverseitig mitgezaehlt. Das ist ein Nachweis der lokalen Sperre, kein
serverweiter Widerruf saemtlicher Geraetesitzungen.

Keine Geschaeftsmutation durch die Oberflaeche; Bestellungen samt Positionen
bleiben unveraendert. Keine unbehandelten Rendererfehler oder Abstuerze.
Die bestehenden Basispruefungen fuer fehlende/ungueltige Tokens, fehlende
Mitgliedschaft, Kontosperre, geaenderte Rolle, falsche Firma und manipulierte
Header bestehen in beiden Laeufen ebenfalls. Windows wird danach nochmals
mit gueltiger eigener Sitzung geschlossen und neu gestartet.

Vorausgehende Browserlaeufe sind keine Abnahmen: einer endete vor der
Anmeldeseite; der naechste hatte eine falsche Textannahme fuer die kombinierte
Bestellueberschrift. Die abschliessende Pruefung adressiert den exakten,
beschrifteten Bestellartikel. Keine Testzeitlimits oder Produktregeln wurden
fuer einen gruenen Lauf geaendert. Protokolle bleiben unter `output/` erhalten.

Nachweise: `output/auth-session-real-browser-third-2026-10-28.log`,
`output/auth-session-real-desktop-first-2026-10-28.log`, die beiden `result.json`
unter `tmp/auth-session-acceptance/` sowie der Artefaktabgleich
`output/auth-session-real-artifact-proof-2026-10-28.json`.
Der kompilierte Abmeldeschutz ist im neuen Testpaket enthalten; Renderer und
Service-Worker stimmen mit dem frischen lokalen Build bzw. `public/sw.js`
ueberein. Vier vorhandene normale Release-/Dist-Artefakte bleiben SHA256-gleich.
Beide Testdatenbanken und alle angelegten Providerkonten wurden entfernt.

Grenzen: lokale Supabase-Anmeldung mit zwei synthetischen Firmen; keine
gehostete Provider-, Cookie-API-, physische Mehrgeraete-, Installer-/Update-
oder allgemeine Rechte-/Offline-Abnahme. Nur Authentifizierung und Einkauf
sind in diesem Labor verdrahtet; nicht montierte optionale Profil-/Agenda-/
Finanz-/Lieferschein-Endpunkte liefern dort bekannte 404-Antworten.
Das ist keine vollstaendige Fachabnahme der Anwendung. Der Paketbau enthaelt
weiter bekannte Abhaengigkeits-/Warnhinweise; kein neuer fehlerfreier
Gesamt-Release behauptet. Kein erneuter Frontend-Gesamttest erforderlich fuer
diese reine Laborerweiterung; der vorherige Gesamtlauf bleibt separat datiert.

## Echte lokale Belegkette vom 29.10.2026

Der Link nach dem Erstellen einer Kunden-Auftragsbestaetigung fuehrt nun mit
`#/invoices?tab=confirmations` direkt zu deren Registerkarte. Die Seite nimmt
nur bekannte Registerkarten an, entfernt den Navigationshinweis danach und
erhaelt Dichte/Hilfetexte aus der eigenen Kontoansicht. Spaetere Registerwahl,
Neuladen und Links innerhalb der bereits geoeffneten Seite sind gezielt
geprueft. Unbekannte Registerhinweise aendern die Ansicht nicht.

`backend/scripts/rehearse-commercial-chain.ts` ergaenzt das bestehende
Anmeldelabor opt-in, ohne dessen regulaeren Ablauf umzuschalten. Wiederholbar
aus `backend/` nach Start von `local-auth`: `pnpm test:commercial-chain-browser`
und, nach `pnpm build:local-beta-desktop`, `pnpm test:commercial-chain-desktop`.
Die Programme laufen nacheinander. PDF-Textpruefung nutzt `pdftotext` oder
`CUSTOMER_REFERENCE_QA_PYTHON` mit `pdfplumber`; keine Produktivschluessel.
Jeder Lauf erstellt nur eine eigene `auth_gateway_test_*`-Datenbank mit
Migrationen und synthetische lokale Providerkonten.

Acht Belegpruefgruppen bestehen je in Chromium und im frisch gebauten
separaten Electron-Paket mit echten lokalen Provider-/JWT-/Gateway-/SQL-Antworten:

- Angebot zentral erstellen, annehmen und ueber den echten Konvertierungsjob
  genau ein passendes Projekt erzeugen.
- AB parallel erstellen: 201/200 und dieselbe Beleg-ID; abweichender Inhalt
  bei gleichem Versuch wird als 409 abgewiesen.
- Freigabe ist wiederholbar; USER erhaelt 403, die fremde Firma 404.
- Vollrechnungsuebernahme parallel: 201/200 und dieselbe Rechnungs-ID.
  Nachtraeglich geaenderte Aussteller-/Kundenstammdaten beeinflussen den
  freigegebenen Belegstand nicht. Vierstelliger interner Einheitspreis bleibt
  gespeichert; geaenderter Wiederholinhalt wird abgewiesen.
- Aeltere allgemeine Rechnungserstellung kann die vorhandene AB-Vollrechnung
  nicht umgehen. Geschuetzte AB-/Rechnungs-PDFs geben fremden Firmen und USER
  keinen Zugriff. Manipulierte Rollen-/Firmenheader ersetzen das JWT nicht.
- AB und Rechnung je in Hoch-/Querformat mit echter Anmeldung herunterladen
  und auf Kundenbestellnummer, Ansprechpartner, Titel und Geldbetraege pruefen.
- Sichtbar ueber Angebotsmenue, AB-Dialog, direkten Erfolgslink, ausdrueckliche
  Freigabe und Quellprojektauswahl genau einen Rechnungsentwurf erzeugen.
- Nach Neuladen die sichtbare Rechnungsverknuepfung wieder oeffnen und den
  exakten Rechnungsversuch erneut senden: derselbe Entwurf, kein zweiter Beleg.

Unabhaengige Referenz mit Python Decimal / ROUND_HALF_UP:
3 x 185,5678 = 556,70 und 2,5 x 72,50 = 181,25 EUR. Positionssumme 737,95,
5 Prozent Nachlass 36,90, netto 701,05, Steuer 133,20 und brutto 834,25 EUR.
Die sichtbaren PDFs zeigen Geldwerte auf zwei Stellen, die interne
Einheitspreispraezision bleibt erhalten. Je Lauf acht authentifizierte PDFs
inhaltlich geprueft; alle zwoelf Seiten der acht UI-Folgebelege beider Laeufe
gerendert und visuell auf lesbare Tabellen, Referenzen, Fortsetzung und Summen
geprueft. Die Querformate verteilen diesen Referenzfall auf zwei Seiten.
Kein E-Mail-Dispatch, Rechnungen bleiben DRAFT. Im Windows-Lauf besteht danach
auch der native Prozessneustart mit eigener Firmen-Anmeldung.

Nachweise: `output/commercial-chain-real-browser-final-2026-10-29.log`,
`output/commercial-chain-real-desktop-2026-10-29.log`, beide `result.json` unter
`tmp/pdfs/commercial-chain-2026-10-29/`,
`output/commercial-chain-reference-2026-10-29.json` und
`output/commercial-chain-artifact-proof-2026-10-29.json`.
Der separate Paketbau liegt nur in `release/local-auth-desktop` und stimmt
mit dem frischen Renderer und Worker ueberein. Der neue Link ist kompiliert
enthalten; vier normale Release-/Dist-Artefakte bleiben SHA256-gleich.
Aktueller Gesamttest und Quellpruefungen stehen im [Beta-Pruefstand](BETA_TEST_GATE.md).
Die aeltere umfassende Service-HTTP-Probe `test:customer-order-chain` bestand
zuvor ebenfalls; sie verwendet Kontextheader und ist ein gesonderter Nachweis.

Vorausgehende Versuche vom 28.10.2026 sind keine Freigaben: ein negativer
PDF-Aufruf ohne verpflichtende Ausrichtung endete korrekt mit 400, bevor die
Eigentuemerpruefung erreicht wurde. Die Pruefung wurde mit gueltiger Option
berichtigt, ohne Rollenregeln zu lockern. Danach zeigte die UI-Probe die
unpassende Zielregisterkarte des Erfolgslinks; der Bedienweg ist korrigiert.
Der erste gezielte Komponentenlauf am 29.10. benoetigte den bereits in anderen
Routertests verwendeten TextEncoder-Ersatz der Testumgebung. Nachlaeufe bestehen;
keine Produktpruefung ausgelassen oder Zeitlimits erhoeht.

Vor dem Start war Docker erneut an zwei alten Laufzeitdateien gescheitert.
Nur der inaktive Laufzeitordner wurde umbenannt und gesichert, ohne
Datenbank-/Containerdaten zurueckzusetzen. Nach den Tests waren keine eigenen
Testdatenbanken oder Providerkonten uebrig (beide Zaehler 0). Nur das eigene
Anmeldelabor wurde gestoppt, mit Sicherungsvolumes; normale Backend-Container
bleiben aktiv.

Grenzen: ein synthetischer lokaler EUR-/19-Prozent-/Vollabrechnungsfall,
keine Fachfreigabe saemtlicher Sondersteuern, Mischsteuern oder Waehrungen.
Gezielte Wiederholung nach Servererfolg belegt keinen tatsaechlichen
Verbindungsabbruch waehrend einer Geschaeftsmutation. Zentrale XML-Ausgabe,
Normvalidierung, Teil-/Abschlags-/Schlussrechnung, Hosted-/Mehrgeraete-/Last-
und Installer-/Update-Abnahme bleiben offen. Keine bestehende Firma migriert,
kein normaler Installer ersetzt, kein Deployment oder externer Versand.

## Unbestaetigte Speichervorgaenge vom 29.10.2026

Die AB-Anlage und das AB-Detail bieten nach einem nicht bestaetigten
Schreibversuch „Gespeicherten Stand prüfen“. Bis dahin bleiben die betroffenen
Eingaben und die Freigabe/Rechnungserstellung gesperrt. Die Aktion liest nur
die zentralen Auftragsbestaetigungen zu diesem Angebot. Sie uebernimmt den
vorhandenen Stand und zeigt eine schon gespeicherte Rechnung an; kein
erneutes Speichern oder automatischer Versand. Eine erfolglose Abfrage laesst
die Sperre stehen. Bei unveraendertem Stand oder leerer Neuanlagenabfrage
ist vor einem weiteren Versuch eine neue bewusste Bestaetigung noetig.
Eingaben und der AB-Versuchsschluessel bleiben erhalten. Eine fruehere
„noch nicht gefunden“-Meldung verschwindet beim naechsten Schreibversuch.

Die Sperre eines bekannten Belegs bleibt im geoeffneten Arbeitsbereich auch
nach Schliessen, Listenaktualisierung und erneutem Oeffnen bestehen.
Firmen-/Rollenwechsel und Demontage verwerfen alte Abfrageantworten.
Ein kompletter Seitenneustart laedt den Serverstand regulaer neu; die neue
Sperrliste speichert keine Geschaeftsdaten oder Offline-Auftraege.

Der bestehende kommerzielle Laborbaustein hat einen ausdruecklich waehlbaren
Zusatzmodus. Befehle aus `backend/`: `pnpm test:commercial-recovery-browser`
und nach `pnpm build:local-beta-desktop` `pnpm test:commercial-recovery-desktop`.
Eigene lokale Providerkonten, frische migrierte Testdatenbank und echter
JWT-/Gateway-/SQL-Weg; kein entferntes Projekt oder Zugriff auf Firmendaten.

Je 13 Pruefgruppen bestehen im Browser und frischen separaten Windows-Paket:
die acht bisherigen Gruppen sowie fuenf ergaenzende Abbruch-/Abgleichgruppen.
Eine AB-Anfrage wird vor Zustellung blockiert: Datenbankzaehler bleibt 0,
lesender Abgleich meldet noch keinen Beleg, Eingaben und Versuchsschluessel
bleiben gleich und eine neue Pruefung ist erforderlich. Anschliessend laufen
AB-Anlage, Freigabe und Rechnung jeweils wirklich auf dem Server bis zum
Commit; erst danach wird die Erfolgsantwort an die Oberflaeche abgebrochen.
Jeder solcher Schreibversuch wird genau einmal gesendet. Keine Antwort oder
Rechnung wird durch die Probe erfunden. Der manuelle Abgleich uebernimmt den
gespeicherten Beleg ohne weiteren Schreibversuch. Eine zusaetzlich gesperrte
Abfrage nach Rechnungsanlage laesst die Uebernahme gesperrt, bis eine spaetere
ausdrueckliche Abfrage erfolgreich ist. Pro Projekt bleibt genau eine Rechnung.
Der vorherige Zahlen-/Snapshot-/Rechte-/Wiederholnachweis bleibt aktiv.

Danach: verknuepfte Rechnung nach Neuladen und exakter Wiederholanfrage
identisch; nativer Prozessneustart mit richtiger Firma bestanden. Kein
E-Mail-Dispatch, kein unbehandelter Rendererabsturz. Gewollte Netzwerkabbrueche
koennen im lokalen Proxy beim Schliessen als ECONNRESET erscheinen; das ist
keine weitere fehlgeschlagene Geschaeftsmutation. Alle eigenen Testdatenbanken
und Providerkonten entfernt, beide Zaehler 0. Das eigene Anmeldelabor wurde
mit Sicherungsvolumes gestoppt, normale Backend-Container bleiben aktiv.

Nachweise: `output/commercial-recovery-real-browser-final-2026-10-29.log`,
`output/commercial-recovery-real-desktop-final-2026-10-29.log`, beide
`result.json` und Fehler-/Erfolgsansichten unter
`tmp/pdfs/commercial-recovery-2026-10-29/` sowie
`output/commercial-recovery-artifact-proof-2026-10-29.json`.
Beide kompilierten Abgleichoberflaechen und Worker sind im frischen separaten
Paket enthalten; vier normale Dist-/Release-Artefakte bleiben SHA256-gleich.
Der erste Nachlauf wurde um das Entfernen einer alten Leerabfrage-Meldung
ergaenzt und fuer den finalen Paketstand erneut ausgefuehrt. Aktueller
Gesamttest und Quellpruefungen stehen im [Beta-Pruefstand](BETA_TEST_GATE.md).

Grenzen: gezielte Unterbrechung im lokalen Testtransport vor Zustellung und
nach Commit, kein universeller Netz-/Serverabsturz-/Datenbankausfallnachweis.
Eine leere lesende Abfrage beweist nicht, dass ein anderer laufender Vorgang
abgebrochen wurde. Serverseitige Wiederhol- und Versionsregeln bleiben daher
verbindlich. Andere Dokumentarten, entfernte Dienste, Mehrgeraete, Offline-
Warteschlangen, Steuer-/Normfreigabe und der normale Installer-/Updateweg
brauchen weiterhin eigene Abnahme. Keine vorhandene Firma migriert oder
installierte Anwendung aktualisiert.

## Technische Steuer- und Zahlenfaelle vom 29.10.2026

Die AB-Anlage sperrt Standard-0-Prozent jetzt bereits im Formular, solange
der erforderliche Steuerhinweis fehlt. Ungueltige Steuersaetze bleiben
ebenfalls vor dem ersten Schreibversuch gesperrt und werden erklaert.
Geaenderte Angaben erfordern eine neue Pruefbestaetigung. Der Server behaelt
seine eigene strikte Eingabepruefung. § 13b wird weiterhin gesondert gewaehlt;
die Rechnungsuebernahme verlangt Nachweisangabe, Anwendbarkeitsbestaetigung
und anschliessende Gesamtbelegpruefung. Ein Freitext wird nicht automatisch
als steuerlich gueltige Bescheinigung oder Steuerbefreiung validiert.

Neuer opt-in Laborbaustein: `backend/scripts/rehearse-commercial-tax-cases.ts`.
Aus `backend/` `pnpm test:commercial-tax-browser` bzw. nach dem isolierten
Neubau `pnpm test:commercial-tax-desktop`. Er verwendet das bestehende
kommerzielle JWT-/Gateway-/SQL-Labor mit eigener migrierter Datenbank und
synthetischen Firmen. Der normale Laborbefehl erhaelt keinen neuen Modus
ohne ausdrueckliches Flag; normale Firmenquellen werden nicht umgeschaltet.
`CUSTOMER_REFERENCE_QA_PYTHON` ist fuer Decimal- und PDF-Pruefung erforderlich.

Sieben API-Referenzfaelle bestehen je in Chromium und im frisch gebauten
separaten Electron-Paket. Die Sollwerte werden unabhaengig mit Python Decimal
und HALF_UP errechnet. Positionen werden auf Cent gerundet; mit Belegkondition
wird die Steuer auf die angepasste Gesamtbasis eines Satzes berechnet, ohne
Kondition gilt fuer diese AB-Kette weiter die bisherige zeilenweise Rundung.

| Technischer Referenzfall | Netto EUR | Steuer EUR | Brutto EUR |
| --- | ---: | ---: | ---: |
| § 13b, 5 Prozent Belegnachlass | 701,05 | 0,00 | 701,05 |
| Standard-0-Prozent mit manuellem Laborhinweis, fester Zuschlag 12,35 | 750,30 | 0,00 | 750,30 |
| 19 Prozent, fester Nachlass 50,00 | 687,95 | 130,71 | 818,66 |
| 7 Prozent, Zuschlag 12,5 Prozent | 830,19 | 58,11 | 888,30 |
| Positionsnachlass/-zuschlag und 5 Prozent Belegnachlass | 277,87 | 52,80 | 330,67 |
| Halb-Cent-Positionswerte mit 10 Prozent Nachlass | 0,07 | 0,01 | 0,08 |
| Halb-Cent-Positionswerte ohne Belegkondition | 0,08 | 0,02 | 0,10 |

Der 7-Prozent-Fall prueft die Rechenfaehigkeit und weist keiner echten
Metallbauleistung einen Steuersatz zu. Alle Steuerbegruendungen sind
synthetische Labortexte. Pro Fall: aktuelles Angebot zentral anlegen,
annehmen und ueber den echten Job zum Projekt konvertieren; AB-Snapshot,
Freigabe und Rechnung mit unveraenderten Einheitspreisen/Mengen pruefen.
Ungueltige Nullsteuer-/§-13b-Angaben und gemischte Steuervorgaben werden
abgewiesen. Nachtraeglicher Steuerkontextwechsel scheitert. Zwei parallele
Rechnungsversuche liefern 201/200 mit derselben ID; genau eine Rechnung je
Projekt, DRAFT und kein E-Mail-Dispatch. Bei § 13b sind Nachweisangabe,
Zeitpunkt und echte gespiegelte Provideridentitaet der eigenen Firma belegt;
Standard-Nullsteuer erhaelt keine solchen §-13b-Bestaetigungsfelder.

Zwei weitere sichtbare Bedienablaeufe je Variante pruefen § 13b und
Standard-0-Prozent vom Angebotsmenue bis zur verknuepften Rechnung.
Leerer Steuerhinweis sperrt das Erstellen; spaetere Eingabe erfordert neue
Pruefung. Bei § 13b reicht weder allein die allgemeine Pruefung noch allein
ein Nachweistext. Die gesonderte Bestaetigung setzt die Gesamtpruefung erneut
zurueck. Die bisherige Belegketten-Grundpruefung bleibt ebenfalls aktiv.
Nach den Sonderfaellen besteht auch der native Neustart mit eigener Sitzung.

16 authentifizierte Sonderfall-PDFs sind inhaltlich geprueft: § 13b und
Standard-Nullsteuer, AB/Rechnung, Hoch-/Querformat, je Browser und Windows.
Die acht Browser-PDFs sind auf allen zwoelf Seiten gerendert und visuell
geprueft. Rechnungs-/Kundenreferenz, Endbetrag und gespeicherter Steuerhinweis
sind enthalten. Der Rechnungsrenderer weist bei Reverse Charge keine
Umsatzsteuer aus. Kein PDF-Renderer oder bestehender Beleg wurde geaendert.
Der Hinweis entspricht dem Wortlaut in
[§ 14a Absatz 5 UStG](https://www.gesetze-im-internet.de/ustg_1980/__14a.html);
Anwendungsbedingungen fuer Bauleistungen sind gesondert zu pruefen, siehe
[Landesamt fuer Steuern Niedersachsen](https://lstn.niedersachsen.de/steuer/steuermerkblaetter_und_broschueren/steuerschuldnerschaft-des-leistungsempfangers-nach-13b-ustg-auf-bauleistungen-87886.html).
Quellen am 29.10.2026 geprueft; keine steuerrechtliche Musterfreigabe.

Die zentrale E-Rechnungsvorpruefung bleibt ausdruecklich gesperrt:
`exportAvailable: false`, `validation: NOT_RUN`. Ein Standard-Nullsteuer-
Freitext fuehrt weiterhin zum fehlenden XML-Steuerkategoriennachweis.
Die vorhandenen gespeicherten AB-Rechenregeln werden nicht nachtraeglich
durch die generische V1-Rechenversion ersetzt. Kategorie-/Versionsvertrag
und externe Normvalidierung sind vor zentraler XML-Ausgabe eigene Aufgaben.

Nachweise: `output/commercial-tax-real-browser-final-2026-10-29.log`,
`output/commercial-tax-real-desktop-2026-10-29.log`, beide `result.json` unter
`tmp/pdfs/commercial-tax-cases-2026-10-29/` und
`output/commercial-tax-artifact-proof-2026-10-29.json`.
Aktueller Gesamttest steht im [Beta-Pruefstand](BETA_TEST_GATE.md).
Die neue Formularsperre ist im separaten Windows-Paket enthalten und stimmt
mit dem Renderer/Worker ueberein; vier normale Release-/Dist-Artefakte bleiben
SHA256-gleich. Alle eigenen Datenbanken/Providerkonten entfernt (beide Zaehler 0),
eigenes Labor mit Sicherungsvolumes gestoppt, normale Backend-Container erhalten.

Vorausgehende Laborversuche sind keine Freigaben: Die erste Pruefung nahm
fuer den Freigabeakteur die interne Datenbank-ID an. Der Gateway uebermittelt
die Provider-ID; der Nachlauf prueft die dazugehoerige gespiegelte Firmen-
Mitgliedschaft/Rolle. Zwei weitere Versuche scheiterten an Windows-Pipe-
Encoding bei Umlauten im PDF-Text, obwohl der Beleg richtig gerendert war.
Die Textpruefung erzwingt nun UTF-8, ohne erwartete Formulierungen zu lockern.
Diese Laboranpassungen aendern keine Produktregeln oder Zeitlimits.

Grenzen: synthetische lokale EUR-Belege mit einem Satz, keine automatische
Steuerentscheidung, keine umfassende fachliche Sonderfallabnahme. Mischsteuer,
weitere Waehrungen, Teil-/Abschlags-/Schlussrechnung, zentrale XML-Validierung,
gehostete/physische Mehrgeraeteabnahme und normale Installation/Updates bleiben
offen. Keine bestehende Firma migriert, kein normaler Installer ersetzt,
keine Veroeffentlichung oder externer Versand.








## Versionierte E-Rechnungs-Grunddaten vom 29.10.2026

Der zentrale Rechnungsweg besitzt jetzt einen getrennten Editor fuer
Leistungsdatum oder vollstaendigen Leistungszeitraum, ausdrueckliche
Kaeuferreferenz / Leitweg-ID und Zahlungsart (Barzahlung, Ueberweisung,
SEPA-Ueberweisung). Keine Ableitung aus Rechnungsdatum, Bestellnummer oder
Ansprechpartner. Eine Ueberweisungs-IBAN muss rechnerisch plausibel sein und
zum gespeicherten Aussteller passen; ein spaeterer Firmenprofilwechsel
veraendert diese Bindung nicht. Barzahlung ist kein Zahlungseingang.

Eine additive Tabelle bewahrt jede Version mit Hash, Akteur und Zeitpunkt.
Der Service verlangt erwartete Version, eindeutigen Versuchsschluessel und
Pruefbestaetigung. Transaktion und SQL-Trigger sichern die Rechnungszeile;
UPDATE/DELETE, Versionsspruenge, falsche Firma und Aenderungen nach einem
Versandauftrag scheitern. Eine parallele Wiederholung liefert 201/200 bei
nur einer gespeicherten Version. Versandauftrag und neue Grunddaten teilen
die Zeilensperre; der Queue-Snapshot friert genau seinen Versionstand ein.
Positionen, Preise, Summen, Kernbeleg und Zahlungsstand bleiben unveraendert.

Die Oberflaeche erhaelt bei unbestaetigter Speicherung die Eingaben und sperrt
weitere Schreibversuche. Auch ein gescheiterter lesender Abgleich entsperrt
nichts. Erfolgreicher ausdruecklicher Abgleich uebernimmt die Serverversion
und verlangt vor spaeteren Aenderungen neue Pruefung. Schliesswarnung sowie
Firmen-/Rollenwechsel und spaete Antworten sind gezielt geprueft. Die neuen
Auswahlfelder haben eindeutige sichtbare/zugreifbare Beschriftungen und
kompakte Abschnittsueberschriften im gemeinsamen Dialograhmen.

Je acht neue Pruefgruppen bestehen in Chromium und dem frisch gebauten
separaten Windows-Paket mit echtem lokalem Supabase/JWT/Gateway/PostgreSQL.
Davor durchlaeuft jede Variante die bestehende Belegketten-Grundprobe.
Nach echtem SQL-Commit wird im sichtbaren Editor die Erfolgsantwort gezielt
verworfen und danach eine GET-Abfrage unterbrochen. Ein einziger POST,
erhaltene gesperrte Eingaben, manueller Abgleich, Version 3, erneutes Oeffnen
und Neuladen sind belegt. Der Versand-/Metadaten-Parallelfall friert Version
3 oder 4 entsprechend der gewonnenen Sperre ein. Windows besteht auch den
Prozessneustart mit eigener Sitzung. Sechs Zustandsbilder wurden gesichtet;
keine neue PDF-Darstellung dieser Felder wurde behauptet oder getestet.

Pro Variante existiert ein rein synthetischer Queue-Auftrag. Das Labor
montiert nur Router; kein Mail-Worker oder externer Versand wird gestartet.
Neue V1-Rechnung liefert drei vorhandene Grunddatenchecks; die unterstuetzte
Rechenversion stimmt. Der bisherige AB-Altpfad bleibt ohne diese Angaben und
mit gesperrtem Rechenversionscheck erhalten. Keine Nachberechnung und kein
Backfill. Elektronische Adressen mit Kennungsschema, verantwortliche
Kontaktstelle, zentrales XML-/Steuerkategorien-/Versionsformat sowie externe
belegspezifische Validierung bleiben offen: exportAvailable false,
validation NOT_RUN. Die neue Grunddatenerfassung ergaenzt das aktuelle PDF
noch nicht; die sichtbare Information dazu ist Teil des Editors.

Befehle: aus backend/ test:invoice-einvoice-details-browser sowie nach
build:local-beta-desktop test:invoice-einvoice-details-desktop (pnpm).
Getrennte Nachweise: output/einvoice-details-real-browser-2026-10-29.log,
output/einvoice-details-real-desktop-2026-10-29.log, beide result.json unter
tmp/invoice-einvoice-details-2026-10-29/ und
output/einvoice-details-artifact-proof-2026-10-29.json. Renderer und Worker
stimmen mit dem separaten ASAR ueberein; vier normale Installer-/Dist-
Artefakte sind SHA256-gleich. Eigene Testdatenbanken und Providerkonten
entfernt (beide Zaehler 0), eigenes Labor mit Sicherungsvolumes gestoppt.
Die beiden normalen Backend-Container bleiben erhalten.

Vorausgehende Versuche sind keine Abnahme: Der Gesamtteststarter verweigerte
zunaechst das noch nicht um die zwei neuen Suiten erweiterte Inventar.
Drei sichtbare Laborversuche scheiterten an einem offen gelassenen
AB-Dialog, einer vor der API-Testanlage geladenen Rechnungsliste und einer
nicht eindeutig zugreifbaren nativen Auswahlbeschriftung. Dialog schliessen,
Liste bewusst neu laden und eindeutige Labels beheben diese Punkte, ohne
Assertions oder Zeitlimits zu lockern. Eine Paketvergleichsprobe erfolgte
vor Abschluss der erneuten Verpackung und wurde nach erfolgreichem Build
vollstaendig wiederholt. Das echte Windows-Ergebnis beendet alle Pruefungen
erfolgreich; ein Verbindungsreset beim anschliessenden Proxy-Abbau ist keine
fehlgeschlagene Fachpruefung. Aktueller Gesamtpruefstand steht ausschliesslich
im Beta-Testgate.

Keine bestehende Firma migriert, kein normaler Installer aktualisiert,
keine Veroeffentlichung. Migration 20261029010000_invoice_einvoice_details,
Datenbankclient, Service und Oberflaeche brauchen ein gemeinsames spaeteres
Upgrade. Fachliche, steuerliche, gehostete und physische Mehrgeraeteabnahme
bleiben vom begrenzten lokalen Nachweis getrennt.

## Elektronische Rechnungsadressen und Kontaktstelle vom 29.10.2026

Der optionale Bereich im Grunddaten-Editor erfasst beide ausdruecklich
vereinbarten elektronischen E-Mail-Adressen und die eigene Kontaktstelle
mit Name/Abteilung, Telefon und E-Mail. Datenformat 2 ist eine vollstaendige
Ergaenzung innerhalb derselben append-only Historie; Datenformat 1 und seine
Hashes bleiben unveraendert lesbar. Der Service weist eine Rueckstufung ohne
bestehende Kontaktdaten ab. Wiederholung eines alten erfolgreichen V1-
Versuchs liest die aktuelle V2-Revision, ohne alte Daten wiederherzustellen.
Keine neue Tabelle, kein Backfill und keine Aenderung der Rechenversionen.

Eingaben werden formal begrenzt und brauchen nach jeder Aenderung neue
Pruefbestaetigung. Unterstuetzt sind einfache ASCII-E-Mail-Adressen mit
Kennung EM; andere Kennungsschemata werden abgewiesen. Das ist keine
Erreichbarkeits-/Peppol-Pruefung und kein Versand. Die Vorpruefung liest nur
den intakten gespeicherten Adress-/Kontaktstand. Die neue Ergaenzung wird
noch nicht im PDF/XML ausgegeben; externe Validierung bleibt NOT_RUN.
Technische Feldzuordnung und Quellen stehen im bestehenden Belegvertrag.

Elf lokale Pruefgruppen je Chromium und frisch gebautem separaten Windows-
Paket bestanden mit echtem Supabase/JWT/Gateway/PostgreSQL. Alte V1-Historie,
ungueltige V2-Versuche ohne neue Revision, Rueckstufungsschutz, alter Replay,
Firmen-/Rollengrenzen und unveraenderte Rechnungs-/Zahlungswerte sind belegt.
Der sichtbare Editor uebersteht echten SQL-Commit mit verworfener Antwort
und anschliessend gescheiterter GET-Abfrage. Eingaben bleiben gesperrt und
erhalten; bewusster Abgleich liest V2 ohne zweiten POST. Der synthetische
Versandauftrag friert die vollstaendige, zur Sperrreihenfolge passende
Kontaktrevision ein. Windows besteht auch den nativen Prozessneustart.

Die 390px-Browseransicht besteht Dialogbreiten-/Ueberlaufpruefung und visuelle
Sichtung. Im ersten erfolgreichen Browserlauf machten globale Touchregeln
die nativen Kontrollkaestchen zu gross. Die beiden lokalen Kaestchen sind
jetzt kompakt; ihre Beschriftungen bleiben mindestens 44px hoch klickbar.
Gezielte Editor-/API-Suiten, Browserablauf und isolierter Windows-Build
wurden nach der Anpassung erneut erfolgreich ausgefuehrt. Keine Assertion,
Zeitgrenze oder Schutzregel gelockert. Die neuen fachlichen Tests sind im
vollstaendigen Gesamtlauf enthalten; aktuelle Testzahlen nur im Beta-Testgate.

Befehle aus backend/: pnpm test:invoice-einvoice-contacts-browser; nach
pnpm build:local-beta-desktop pnpm test:invoice-einvoice-contacts-desktop.
Der zusaetzliche Modus laesst die bisherige Grunddatenprobe unveraendert und
schreibt eigene Nachweise: tmp/invoice-einvoice-contacts-2026-10-29/,
output/einvoice-contacts-real-browser-final-2026-10-29.log,
output/einvoice-contacts-real-desktop-2026-10-29.log und
output/einvoice-contacts-artifact-proof-2026-10-29.json.
Renderer und Worker stimmen mit dem neuen separaten Testpaket ueberein;
vier normale Release-/Dist-Artefakte sind SHA256-gleich. Beide SQL-Zaehler
fuer eigene Testdatenbanken/Konten sind 0. Eigenes Labor mit Sicherungsvolume
gestoppt, die zwei normalen Backend-Container bleiben erhalten. Abbau-
Verbindungsresets nach bestandener nativer Abnahme sind im Log enthalten.

Pro Variante nur ein synthetischer Queue-Auftrag, kein Mail-Worker oder
externer Versand. Keine bestehende Firma migriert, kein normaler Installer
aktualisiert und keine Veroeffentlichung. Shared-Paket, Service und Renderer
brauchen einen abgestimmten spaeteren Upgrade-Stand. Zentrale XML-/Profil-
und steuerliche Freigabe sowie gehostete/physische Mehrgeraeteabnahme offen.
Die vorhandenen Planungs-/Pruefdokumente wurden ergaenzt, keine neue MD-Datei.

## PDF-Ausgabe gespeicherter Rechnungsgrunddaten vom 29.10.2026

Der zentrale Download liest jetzt die letzte intakte Grunddatenrevision.
Neue Versand-Snapshots speichern presentation.invoiceDetailsVersion 1;
aeltere Snapshots ohne Druckmarker behalten ihr bisheriges Ausgabeformat.
Der Renderer prueft Datenhash, unterstuetzte Version und Bindung an die
Aussteller-IBAN. Fehlende/widerspruechliche Angaben werden nicht durch
aktuelle Stammdaten ersetzt. Preise, Positionen, Steuern und Summen bleiben
unveraendert, keine Umschaltung der gespeicherten Rechenversion.

Leistung und Kaeuferreferenz erscheinen vor den Positionen nebeneinander;
Zahlung/Kontakt mit elektronischen Adressen folgen kompakt unter den Summen.
Lange Werte brechen um, Papierabstaende und Fusszeilen bleiben reserviert.
Der normale Hochformat-Musterbeleg umfasst eine Seite. Quer-/Langbelege
haben klare Folgeseiten mit wiederholten Tabellenkoepfen und Seitenzahlen.
Der Editor beschreibt jetzt die tatsaechlich verbundene PDF-Ausgabe und die
weiterhin gesperrte XML-/Normfreigabe.

Der Gesamtlauf, Service-/Commonbuild, Typechecks, gezielter Lint und
Kandidatengrenzen sind im Beta-Testgate dokumentiert. Zwei neue Service-
Faelle pruefen widerspruechliche/unbekannte Druckdaten und unveraenderte
Snapshots bei beiden Formaten/Ausrichtungen/Papiermodi. Die vorhandene
Editor-Suite prueft den geaenderten sichtbaren Hinweis. Keine neue Pflichtsuite.

Die eigenstaendige Probe test:invoice-details-pdf erzeugt ohne Datenbank
20 synthetische Varianten mit 39 Seiten und zwei finale Muster. Abgedeckt
sind beide Datenformate, Zahlung bar/SEPA, alte Audit-Snapshots, fehlende
Grunddaten, lange Referenzen/E-Mails und zulaessige Papierabstaende. Eine
unabhaengige Decimal-Pruefung bestaetigt Summen, Textpruefung alle Fakten,
Geometriepruefung Seitenraender/Fussraum und fehlende Wortueberlagerung.
Legacy-Audit/ohne-Daten haben identische Texte und Wortpositionen.
Alle Seiten sind mit Poppler gerendert und visuell gesichtet.

Je 13 Pruefgruppen bestehen mit echtem lokalem JWT/Gateway/PostgreSQL in
Chromium und frischem separatem Windows-Paket. Die sichtbaren PDF-Knoepfe
liefern je vier Dateien: beide Ausrichtungen und sichtbare Briefpapierwahl.
Native Downloads werden ueber das echte Electron-Downloadereignis erfasst.
Je eine weitere PDF entsteht aus dem eingefrorenen Queue-Snapshot nach
gezieltem Wechsel der laufenden Firmenkontakte. Gespeicherte Angaben bleiben
unveraendert. Diese zehn PDFs / 14 Seiten sind ebenfalls inhaltlich und
geometrisch geprueft, mit Poppler gerendert und gesichtet. Windows besteht
den Prozessneustart. Pro Variante nur ein synthetischer Queue-Auftrag,
kein Mail-Worker oder externer Versand.

Befehle aus backend/: pnpm test:invoice-details-pdf; daneben mit eigenem
Auth-Labor pnpm test:invoice-details-pdf-browser und nach isoliertem Build
pnpm test:invoice-details-pdf-desktop. Nachweise stehen getrennt unter
tmp/pdfs/invoice-details-pdf-2026-10-29/ und
tmp/invoice-einvoice-pdf-2026-10-29/ sowie output/invoice-details-pdf-*.json/log.
Die finalen Muster liegen unter output/pdf/Rechnung-Leistungsdaten-Muster-*.pdf.
Renderer/Worker stimmen mit dem separaten Paket ueberein; vier normale
Installer-/Dist-Artefakte bleiben SHA256-gleich. Eigene SQL-/Provider-Zaehler
sind 0, eigenes Labor mit Sicherungsvolume gestoppt, normale Backend-
Container erhalten.

Erste Muster fuehrten die Adressen noch als zusaetzlichen eigenen Block
auf eine weitere Seite. Die kompakte Spaltenfassung reduziert das normale
Hochformat auf eine Seite und wurde vollstaendig neu gerendert. Der strikte
Labor-Typecheck fand zudem einen unaufgeloesten Shared-Import und einen
unzulaessigen Abstandsschluessel im neuen Korpusskript; beide sind korrigiert.
Vor der finalen Ausgabe wird auch die Gueltigkeit der Vorlagen geprueft.
Assertions/Timeouts wurden nicht gelockert. Proxy-Verbindungsresets nach
bestandener nativer Abnahme betreffen nur den anschliessenden Laborabbau.

Keine neue MD-Datei oder Datenbankmigration, kein Firmen-Backfill und kein
normaler Installer aktualisiert. Source-Service und Renderer brauchen einen
abgestimmten spaeteren Upgrade-Stand. Zentrale XML-/Profilvalidierung,
steuerliche Musterfreigaben, gehostete/physische Mehrgeraete und produktive
Zustellung bleiben gesondert abzunehmen. PDF ist keine XRechnung.

## Temporaere XML-Entwurfspruefung vom 29.10.2026

Die zentrale Vorpruefung erhaelt einen bewussten externen XML-Prueflauf.
Vorbereiten liest nur gespeicherte Fakten. Erst der Klick erzeugt eine
temporaere UBL-XRechnung und startet den vorhandenen hashgeprueften KoSIT-
Adapter. Der enge erste Vertrag umfasst unbenutzte EUR/DE-Entwuerfe mit
generischer V1-Rechnung, positiven Standardsaetzen, format-2-Grunddaten
und gespeicherter deutscher Aussteller-USt-ID. Betraege und Preis-/Mengen-
praezision werden nicht umgerechnet. Nullsteuer, § 13b, AB-/Altberechnungen
und Nachlass-/Zuschlagskontexte bleiben gesperrt.

Nach dem externen Lauf liest der Server denselben Beleg erneut. Der Inhalt
einschliesslich Rechenversion und Grunddatenrevision muss unveraendert sein.
Sonst 409 statt Erfolg. Nur Administrator/Manager der Firma, kein beliebiges
Client-XML, kein Pfad-/Policy-Override. Ein aktiver Lauf pro Serviceprozess,
begrenzte Laufzeit und Berichtsgroesse. UI-Fehler entfernen alte Erfolge und
verlangen erneutes Laden. Schliessen und Kontextwechsel verwerfen Ergebnisse.
Regelmeldungen sind Klartext; Hashdetails bleiben aufklappbar.

Die echte eigenstaendige Probe bestaetigt drei akzeptierte Varianten und
zwei abgewiesene Mutationen. Die echte Browserabnahme prueft auch eine erst
nach beobachtetem Validatorstart gespeicherte Revision und das Verwerfen
des alten Ergebnisses. Kein Pruefergebnis wird dauerhaft gespeichert;
kein endgueltiger Download oder Versand. Bestehende PDF-/Mail-Worker-
Vertraege bleiben erhalten. Feldvertrag und Umfang stehen in
CUSTOMER_ORDER_CONFIRMATION_CHAIN.md und BETA_TEST_GATE.md.

Vorlaeufe bleiben nachvollziehbar: Die erste XML-Fassung mit ausschliesslich
FC-Steuernummer scheiterte an BR-CO-26; der Vertrag verlangt nun explizit
eine gespeicherte deutsche USt-ID. Andere erlaubte Kennungen sind noch
nicht modelliert. Der reale KoSIT-Bericht nutzt VARL-message statt nur
SVRL-failed-assert; der Parser wurde entsprechend korrigiert. Syntax-/Router-
Typfehler und fehlende explizite Suiteninventare wurden behoben. Ein vor
Abschluss der UI-Fehlerkorrektur gestarteter Gesamtlauf blieb rot und wird
nicht als bestanden gezaehlt. Zwei uebergrosse Worker-Laeufe wurden bewusst
abgebrochen: npm hatte das Workerargument in dieser Shell nicht uebergeben.
Der finale Aufruf nutzt den unveraenderten Inventarstarter direkt mit zwei
Workern. Ein Node16-Pruefaufruf passte nicht zur CommonJS-Aufloesung der
Laborquellen; der strikte CommonJS-Typecheck besteht.

Eine native Wiederholung unter Last traf das 15-Sekunden-UI-Standardlimit.
Nur die zwei XML-Antwort-Waits verwenden nun den bestehenden 75-Sekunden-
API-Vertrag; der externe Prozess bleibt auf 60 Sekunden begrenzt. Weder
Assertions noch allgemeine Testlimits oder fachliche Erwartungen gelockert.
Die abschliessende native Probe besteht separat vom grossen Testlauf,
einschliesslich echtem Prozessneustart und gespeicherter Anmeldung.

Final je 13 lokale Pruefgruppen in Chromium und dem frischen separaten
Windows-Paket bestanden; vier finale Erfolgs-/Fehleransichten gesichtet.
Frontend-/CommonJS-Labor-Typecheck, Servicebuild und gezielter Lint gruen.
Der vollstaendige Inventarlauf, seine genaue Testzahl und Laufzeit stehen
zentral in BETA_TEST_GATE.md. Nachweise: output/invoice-xml-preview-final-
2026-10-29.json sowie getrennte echte Berichte und Proben unter tmp/.
Renderer und Worker stimmen mit dem Testpaket ueberein; vier normale
Release-/Dist-Artefakte SHA256-gleich. Eigene SQL-/Provider-Zaehler sind 0,
Testlabor mit Sicherungsvolume gestoppt und beide normalen Backend-
Container erhalten. Proxy-Verbindungsresets betreffen den anschliessenden
Laborabbau nach bestandener Abnahme.

Keine neue MD-Datei oder Migration, keine Produktivdaten oder Veroeffentlichung.
Dieser Nachlauf ist eine temporaere Diagnose und keine dauerhafte XML-/
Normfreigabe, Zustellungs-, Steuerfall- oder Firmenupgrade-Abnahme.

## Bestaetigtes Reverse Charge im XML-Entwurf vom 30.10.2026

Der bestehende Backend-Generator unterstuetzt jetzt ausdruecklich gespeichertes
REVERSE_CHARGE_13B mit Nachweis, Bestaetiger, gueltigem Zeitpunkt und Pflicht-
hinweis. Nur intakte generische V1-Rechnungen mit 0-Steuersaetzen/-betrag und
gespeicherten deutschen USt-IDs beider Seiten. AE je Position und genau eine
AE-Aufschluesselung mit VATEX-EU-AE und gespeichertem Hinweis. Andere
Nullsteuerkategorien, Alt-/AB-Rechenversionen und Konditionskontexte werden
nicht geraten oder umgerechnet. Keine neue Migration oder App-Quelle.

Die vorhandene SQL-Sperre macht die V1-Rechnung samt Steuerbestaetigung
unveraenderbar. Der Fingerprint bindet Nachweis, Benutzer und normalisierten
Zeitpunkt zusaetzlich; direkte Unitproben unterscheiden damit auch identisches
XML. Eine erlaubte neue Grunddatenrevision nach beobachtetem Validatorstart
verwirft das reale Pruefergebnis. Aktuelle Stammdaten ersetzen keine im
Beleg fehlende Kundenkennung. Gewoehnliche Standard-0-Prozent bleiben auch
mit irrefuehrendem Freitext gesperrt. Kein automatischer steuerlicher Entscheid.

Die echte KoSIT-Probe umfasst fuenf akzeptierte und sechs abgewiesene Faelle.
Vier Reverse-Charge-Mutationen pruefen konkrete echte BR-AE-/BR-S-Regelcodes.
Reale lokale JWT-/Gateway-/SQL-Proben bestehen in Chromium und im frischen
separaten Windows-Paket; Windows einschliesslich Prozessneustart/Sitzungs-
wiederherstellung. Vier neue finale Erfolgs-/Fehlerbilder sind gesichtet.
Service-Vollsuite, gezielte bestehende UI-/API-Suiten und strikter CommonJS-
Labor-Typecheck gruen. Exakte Zahlen und die getrennte unveraenderte Frontend-
Gesamtlaufbasis vom Vortag stehen zentral in BETA_TEST_GATE.md.

Vorlaeufe: Ein zu frueh gestarteter Paketbau scheiterte vor der eigentlichen
Erstellung; nach Start des eigenen Auth-Labors bestanden. Der erste neue
Laborzugriff verwendete die Partner-ID ohne den erforderlichen Firmen-
Verbundschluessel; korrigiert. Ein versuchter SQL-Nachweiswechsel traf die
bereits vorhandene invoice_calculation_immutable-Sperre. Die finale Probe
erwartet genau diese Ablehnung und verwendet anschliessend eine erlaubte
Grunddatenrevision fuer den Parallelitaetsnachweis. Kein Trigger deaktiviert.

Der abgebrochene Vorlauf hinterliess eine synthetische Datenbank/Konten und
einen temporaeren Validatorordner. Exakte lokale Endpunkte, Datenbankname,
Firmenmarker, Referenzrechnung und synthetische Konten vor der Bereinigung
geprueft; verwaisten Job aus dem Arbeitsverzeichnis separat archiviert.
Nachweis: output/invoice-reverse-xml-orphan-cleanup-2026-10-30.log.
Die folgende Wiederholung wurde nicht wegen des alten Jobordners als gruen
ausgegeben; erst die bereinigte finale Probe bestanden. Ein ausstehendes
Antwortversprechen wird im Fehlerfall frueh behandelt, damit regulaerer
Laborabbau moeglich bleibt. Assertions und Zeitlimits nicht gelockert.

Nachweise: output/invoice-reverse-xml-final-2026-10-30.json,
tmp/invoice-xml-preview-2026-10-30/ und
tmp/invoice-einvoice-xml-preview-2026-10-30/{browser,desktop}/.
Renderer/Worker stimmen mit dem separaten Paket ueberein. Vier normale
Release-/Dist-Artefakte unveraendert. Eigene SQL-/Provider-Zaehler 0,
Testlabor mit Sicherungsvolume gestoppt, normale Backend-Container erhalten.
Nur ein synthetischer Queue-Auftrag je Variante, kein Mail-Worker/Versand.
Proxy-Verbindungsresets betreffen den Laborabbau nach bestandener Abnahme.

Keine neue MD-Datei oder Datenbankmigration, keine bestehenden Firmendaten,
kein normaler Installer aktualisiert. Temporaerer Prueflauf statt dauerhafter
XML-/Archivierungsfreigabe; steuerliche Muster-/Identitaets-/Zustellungs-
und gehostete Mehrgeraete-Abnahme bleiben offen.

## XML-Entwuerfe aus bestaetigten Auftragsbestaetigungen vom 30.10.2026

Ein eigener Backend-Leseadapter verknuepft die Rechnung mit genau einer
gespeicherten INVOICED-AB im Format 1. Hash, Status/Version, Firma, Kunde,
Projekt, Angebot, Rechnung, eingefrorene Parteien und Referenzen muessen
passen. Jede Position wird mit eindeutiger ID/AB-Position, Titel/Langtext,
Einheit, Menge, Originalpreis und Steuersatz geprueft. Metadaten allein oder
aktuelle Stamm-/Angebotsdaten aktivieren keine Ausgabe. Ein vorhandener
generischer Snapshot wird nicht mit einer AB-Quelle vermischt.

Der Adapter verwendet den unveraenderten AB-Rechenvertrag als Pruefung und
kopiert dessen gespeicherte Zeilen-/Gesamtbetraege in eine temporaere
ORDER_CONFIRMATION_LINE_VAT_V1-Projektion. Zeilenweise Steuer-Rundung bleibt
erhalten. Kein Schreiben eines generischen Snapshots, kein Backfill oder
Korrigieren alter Betraege. Die Vorpruefung benennt den AB-Ursprung und die
beibehaltene Rundung. Der Source-Fingerprint bindet die AB-Revision/Hashes;
nach KoSIT wird dieselbe gespeicherte Quelle erneut geprueft.

Primaerregeln und echte KoSIT-Berichte bestaetigen den relevanten Unterschied:
Ein kleiner AB-Fall mit 0,06 / 0,02 / 0,08 EUR bleibt unveraendert akzeptiert;
der grosse synthetische Fall mit 9,00 / 3,00 / 12,00 EUR bleibt unveraendert
und wird mit BR-S-09 abgewiesen. Die Software schaltet dafuer keine andere
Rundung ein. Nachlass-/Zuschlagskontexte, uneindeutige Altbelege und andere
Nullsteuerkategorien bleiben gesperrt. Keine steuerliche Musterfreigabe.

Die erweiterte vorhandene Service-Suite und gezielte bestehende UI-/API-
Suiten bestehen; genaue Zahlen zentral in BETA_TEST_GATE.md. App-Quellen
unveraendert, letzter voller Frontendlauf bleibt der dokumentierte Vortag.
Der echte Korpus umfasst acht akzeptierte und sieben abgewiesene Faelle.
Sieben aktuelle XML-Dateien wurden byte-/hashgleich mit dem tatsaechlich
validierten Korpus abgeglichen. Neue ausdrueckliche Laborvarianten speichern
ihre Nachweise getrennt; alte XML-/§-13b-/PDF-Berichte bleiben erhalten.

Chromium und frisch gebautes separates Windows-Paket bestehen je 20 reale
lokale JWT-/Gateway-/SQL-Gruppen. Neue Ketten von Angebot ueber AB/Freigabe
zur Rechnung und sichtbarer XML-Pruefung fuer Standardsteuer, § 13b und
kleine Rundung. Rechnung und Quell-AB vorher/nachher identisch, generischer
Snapshot weiterhin NULL. Vorhandene Rollen-/Firmen-/Stale-/Queue-Gruppen
erneut enthalten. Windows besteht Prozessneustart mit eigener Sitzung.
Sechs neue finale Ansichten gesichtet.

Vorlaeufe: Ein PowerShell-Aufruf zum Ergaenzen der neuen Laborparameter war
syntaktisch falsch, bevor Dateizugriffe liefen; korrigiert und strikten
CommonJS-Labor-Typecheck bestanden. Der erste native Lauf traf beim Screenshot
das bestehende 15-Sekunden-Limit nach erfolgreichem fachlichem XML-Schritt.
Unveraenderte Wiederholung mit identischem Paket bestanden. Keine fachliche
Assertion oder Zeitgrenze gelockert, kein Datenbanktrigger deaktiviert.

Nachweise: output/invoice-order-xml-final-2026-10-30.json,
tmp/invoice-order-xml-2026-10-30/ und
tmp/invoice-einvoice-order-xml-2026-10-30/{browser,desktop}/.
Renderer/Worker entsprechen dem separaten Testpaket; vier normale Release-/
Dist-Artefakte SHA256-gleich. Eigene SQL-/Provider-Zaehler 0, eigenes Labor
mit Sicherungsvolume gestoppt, normale Backend-Container erhalten. Ein
synthetischer Queue-Auftrag je Variante, kein Mail-Worker/externer Versand.
Proxy-Verbindungsresets betreffen den Abbau nach bestandener nativer Abnahme.

Eine neue Backend-Quelle exakt zugeordnet; keine neue MD-Datei, App-Suite
oder Migration, keine bestehenden Firmendaten oder normaler Installer
aktualisiert. Endgueltiger XML-Download, dauerhafte Freigabe/Archivierung,
weitere Konditions-/Teilabrechnungsvertraege und gehostete Firmenabnahme offen.

## Firmenkatalog und interne Lohnsaetze vom 30.10.2026

Der Nutzerauftrag zu Lohngruppen, Material, wiederverwendbaren Leistungen,
Kunden-LV aus PDF/X83 und diktierten Rechnungen ist im bestehenden
KALKULATION_ASSISTENT_PLAN.md gestuft ergaenzt und im Masterplan verlinkt.
Keine neue parallele MD-Arbeitsliste. Der erste Anschluss erweitert den
zentralen Kalkulationsassistenten: bewusste Firmenkatalogauswahl ergaenzt
Belegtext/Einheit/Verkaufspreis als neue Position. Interne Kosten bleiben
getrennt. Ein eigener interner Lohnsatz je Position ueberschreibt nur fuer
diese Arbeitsstunden den gemeinsamen Entwurfssatz. Leeres Feld erbt den
Entwurfssatz; ungueltige Werte sperren die Uebernahme. Kein automatischer
Rueckgriff auf interne Katalognamen fuer fehlende Belegueberschriften.

Recovery bleibt Schema 1 und versteht alte Entwuerfe ohne Lohnsatzfeld.
Nur bekannte Eingaben werden wiederhergestellt, weder Kunde noch Pruefflag
oder gespeicherte Quellenbehauptungen. Private Kosten und Lohnsaetze bleiben
aus dem Angebots-POST und den gespeicherten Kundenpositionen heraus. Noch
keine zentral gespeicherten Kostenrezepte, Preisgueltigkeit oder vollstaendige
Lohngruppen-Stammdaten. Der vorhandene 19-%-Angebotsweg wird nicht auf andere
Steuerfaelle erweitert. Diktat und zentrale LV-Verknuepfung bleiben geplant.

Bestehende Suiten um direkte Kopier-, Feld-, Rechen-, Rechte- und Recovery-
Faelle ergaenzt. Gezielte und vollstaendige Pruefungen bestanden; aktuelle
Zahlen ausschliesslich in BETA_TEST_GATE.md. Produkt-/Testinventar und Import-
Closure bleiben unveraendert. Typenpruefung, gezielter Lint, strikter
CommonJS-Laborcheck und Zuordnungs-/Scope-/Artefaktwaechter gruen.

Je sechs neue echte lokale Kataloggruppen in Chromium und frisch gebautem
separatem Windows-Paket bestanden, bestehender Kalkulationsablauf ebenfalls.
Reale Katalog-API, JWT und SQL statt simulierter Fachantworten. Zwei Firmen,
MANAGER/USER/GUEST, private Kostenredaktion und verweigerte Schreib-/Fremd-
Zugriffe. Festes unabhaengiges Beispiel 200/153/47 EUR; kopierter Preis bleibt
nach Katalogaenderung stabil. Eigene Saetze nach Renderer-Neuladen wieder da,
Kunde/Review/Quellenkennzeichnung nicht automatisch uebernommen. Ein neuer
unversendeter Angebotsentwurf je Katalogprobe; vorgeschaltete bestehende
Probe erzeugt ihren eigenen Testentwurf. Keine Zustellung. Windows-Sitzung
nach Prozessneustart ebenfalls bestaetigt. Native Schliesswarnung bleibt
manuell; Wiederherstellung ueber interne Navigation/Renderer-Neuladen belegt.

Vorlaeufe: optionales Recovery-Feld zunaechst als unknown statt string erkannt,
explizite Typpruefung korrigiert. Bestehende Layoutprobe von fuenf auf sechs
zugehoerige Felder erweitert. Stabiler Effect-Ref beseitigt den Lintbefund.
Strikter Einzel-Laborcheck braucht die bestehende Express-Auth-Deklaration.
Erste GUEST-Probe erwartete 403; vorhandener Rechnungs-Kontext lehnt diese
unbekannte Rolle mit 400 ab. Exakter Fehler und fehlende Daten werden jetzt
geprueft, Produktrechte unveraendert. Native HTML-option ist standardmaessig
versteckt; Ladepruefung prueft jetzt das aktive Auswahlfeld und echten Eintrag.
Letzte SQL-Abfrage korrigiert: Bauvorhaben steht in quoteContext-Metadaten,
nicht in einer eigenstaendigen Quote-Spalte. Kein Produkt-Datenvertrag geaendert.

Sichtpruefung zeigte versetzte untere Eingabefelder durch einen nur am
Lohnsatz anhaengenden Hilfstext. Hinweis unter das Raster verlegt und per
aria-describedby zugeordnet; Felder bleiben ausgerichtet. Danach voller
App-Lauf und frisches separates Paket erneut geprueft. Eine schmale native
Aufnahme entstand vor abgeschlossener Fensteranpassung. Labor wartet jetzt
zwei Renderframes, prueft reale sichtbare Feldgrenzen und sichert zusaetzlich
das Fensterbild; keine Produktbreite oder fachliche Assertion gelockert.
Fertige 1440-/390-Ansichten in beiden Varianten ohne horizontalen Ueberstand.

Renderer/Worker stimmen hashgleich mit dem Testpaket ueberein; vier normale
Release-/Dist-Artefakte bleiben unveraendert. SQL-/Provider-Testzaehler 0,
eigenes Labor mit Sicherungsvolume gestoppt, normale Backend-Container erhalten.
Nachweis: output/calculation-catalog-final-2026-10-30.json. Keine Migration,
neue MD-Datei, installierte Beta oder gehostete Veroeffentlichung.

## Freiwillige Starthilfe und E-Mail-Kontakthinweise vom 30.10.2026

Letzter zentraler Firmeneinrichtungsschritt: freiwillig spaeter starten oder
Kunden, Lieferanten, Material/Lohn/Transport vorbereiten. Vorauswahl bleibt
spaeter. Kurze Wegbeschreibung und Navigation in den vorhandenen Bereich,
erst nach echter Bestaetigung des gespeicherten Firmenprofils. Keine Preise
oder Kontaktdatensaetze automatisch anlegen. Der lokale Modus verspricht
keinen Zugriff auf zentrale Firmenkataloge; Rollen-/Firmentrennung bleibt.
Die Auswahl ist Navigation, kein zusaetzliches Firmenstammdatenfeld.

Zentrale Kunden-/Lieferantenverwaltung: ein aufklappbarer E-Mail-Abgleich
nutzt nur die bereits geladenen eigenen Stammdaten. Partner-Hauptadresse
und Ansprechpartner-E-Mail werden beruecksichtigt. Mehrere Hinweise mit
Nummer, Name, Anschrift, Ansprechpartner und lesbarem Status bleiben sichtbar;
keine automatische Wahl, Verknuepfung oder Duplikatanlage. Bestand anzeigen
filtert nur die Liste und ueberschreibt keinen begonnenen Formularentwurf.
Andere Adressen derselben Domain liefern keine erfundene Identitaet.
Ungueltige Adresse und fehlender Treffer werden klar angezeigt. Noch kein
Abruf neuer Firmen im Internet, Signaturimport oder Postfachanschluss.
Der weitere Ausbau steht im bestehenden Kalkulationsplan, keine neue MD-Liste.

Bestehende Onboarding- und Stammdaten-Suiten erweitert: freiwillige
Zielauswahl erst nach Serverbestaetigung, Fehler behalten Auswahl/Eingaben,
mehrdeutige Partner-/Ansprechpartner-Treffer, gesperrter Lieferant und
unbekannte/ungueltige E-Mail ohne Stammdatenmutation. Finale Zahlen und
voller Pruefstand zentral in BETA_TEST_GATE.md.

Chromium und frisch gebautes separates Windows-Paket bestehen je sechs
neue reale lokale Gruppen, plus bestehende Kalkulations-/Sitzungsbaseline.
Eigener Testnutzer in Provider und isolierter Datenbank kurzzeitig ADMIN;
echte Ab-/Anmeldung uebernimmt die geaenderte Rolle. Bestaetigtes Firmenprofil
oeffnet den echten Firmenkatalog. Kunden-/Kontakt-/Lieferantentreffer samt
eingefrorenem Vorher-/Nachher-SQL-Abgleich; bestehende Eingaben bleiben.
Nur ein neuer fachlicher PATCH des geprueften Test-Firmenprofils; keine
Kontakt-/Lieferanten-Schreiboperation, externe Suche, Verbindung oder Mail.
Windows-Sitzung auch nach Prozessneustart geprueft. Native Schliesswarnung
weiterhin manuell; es wird kein weitergehender Schliessschutz behauptet.

Vorlaeufe: erster separater Desktop-Build vor fertigem Laborstart beendet;
nach Start unveraendert wiederholt. Erstes Partner-Fixture benutzte id als
globalen Schluessel; auf tatsaechlichen organizationId/id-Schluessel korrigiert.
Rollenwechsel braucht Provider und SQL sowie ausdrueckliche neue Anmeldung;
ein Reload allein aktualisiert die zwischengespeicherte Clientrolle nicht.
Vorhandene Begrenzung bleibt dokumentiert, keine Rechtepruefung gelockert.
Echtes Auswahlfeld benoetigte einen eindeutigen aria-label, weil umschliessende
Labeltexte bei select auch die Optionen enthalten koennen. Ergaenzt und
strikte Feldsuche beibehalten. Starthilfe-Fotos zeigen nach bewusstem Scrollen
den neuen Abschnitt; Feld-/Fenstergrenzen bei 1440/390 px geprueft.

Nachweise: output/onboarding-contacts-final-2026-10-30.json und
tmp/onboarding-contacts-2026-10-30/{browser,desktop}/. Keine neue Produktquelle,
Pflichtsuite, MD-Datei oder Migration; bestehende Firma, normale Installation
und Veroeffentlichungsstand werden nicht umgestellt. Fremdquellen und
Signatur-/Postfachimport bleiben eigene Ausbaustufen mit Quellenpruefung.

## Textsignatur in einen neuen Kontaktentwurf vom 30.10.2026

Der naechste vereinbarte Ausbau ist als begrenzte lokale Vorschau umgesetzt.
Neue Kunden-/Lieferantenanlage: Textsignatur einfuegen, Vorschlaege und
Fundstellen pruefen, Auswahl in leere Formularfelder uebernehmen. Mehrdeutige
E-Mails/Telefone/Firmen nicht automatisch waehlen. Rechtsform/ausdrueckliche
Firmenzeile statt Namensvermutung aus Mail. Anschrift nur aus benachbarten
Strassen-/fuenfstelligen PLZ-Ortszeilen zusammenhalten; Land bei fehlender
Quelle ausdruecklich eingeben. Teilweise vorhandene Partneranschrift nicht
mischen. Vorhandene Felder bleiben erhalten, Lieferantenanschrift mehrzeilig.
Ansprechpartner-Vollname nur im Lieferantenfeld. Nicht erkannte Formate bleiben
manuell; Quelltext ist Text, keine auszufuehrende Anweisung oder HTML-Ansicht.

Ein eigener Parser mit direkter Suite, bestehende Dialogsuite um echte
Formular-/Payloadfaelle erweitert. Quelle, Auswahl, Land oder Formular
veraendert: Review aufgehoben. Vorschau/Uebernahme speichern keine Stammdaten;
erst die normale bewusste Anlage. Quelltext und Fundstellen/Pruefflag nicht
im API-Datensatz. Originaltext mit explizitem Schluessel in der bestehenden
kontogetrennten Dialogsicherung, abgeleitete Auswahl/Pruefflag explizit davon
ausgeschlossen. Keine neue Behauptung ueber native Schliesswarnungen.

Read-only, Artikel und bestehende Partnerbearbeitung ohne Anlagehilfe.
Bank-/Steuerdaten, private URLs mit Zugangsdaten und zitierte Mailzeilen
werden nicht zu Kontaktdaten gemacht. Begrenzung auf 12.000 Zeichen, 120
Zeilen und zehn Vorschlaege je Feld. Keine externe Suche, kein Postfach,
keine Datei-/Visitenkartenanalyse. Weitere Quellen/Formate im bestehenden
Kalkulationsplan ergaenzt; keine neue MD-Arbeitsliste oder Migration.

Typen, gezielter Lint, zwei direkte Suiten und voller Inventarlauf bestanden;
Zahlen zentral in BETA_TEST_GATE.md. Inventar um genau einen Produktparser
und seine Suite erweitert; keine Guards entfernt. Anfangs-Lint fand eine
unnoetige Regex-Escapesequenz, korrigiert. Inventarwaechter erwartete noch
die alte Quellen-/Suiteanzahl; um die tatsaechlich aufgenommenen Dateien
angepasst, weiter exakt geprueft. Nach Codepruefung Review-Reset auch fuer
spaetere manuelle Formularaenderung ergaenzt; gezielte Suite und echte UI-
Proben pruefen diesen letzten Nachlauf. Kein globales Zeitlimit geaendert.

Je sechs neue lokale reale JWT-/Gateway-/SQL-Gruppen in Chromium und frischem
isoliertem Windows-Paket bestanden; vorhandene Kalkulations-/Onboardingproben
vorher. Genau ein bewusst angelegter Testlieferant und Testkunde pro Variante
mit realen APIs; bestehende SQL-Daten unveraendert, keine Anreicherung/Zustellung.
Mehrdeutige E-Mail bewusst gewaehlt, manuelle Telefonnummer bleibt, Anschrift
bleibt mehrzeilig. Quell-/Review-/Bankinformationen nicht im POST. Acht finale
Fundstellen-/Auswahlansichten bei 1440/390 px gesichtet; sichtbare Feldgrenzen
geprueft. Windows nach Prozessneustart wieder mit eigener zentraler Sitzung.
Neue Nachweise liegen getrennt; aeltere datierte Onboarding-/Kalkulationsbilder
und Berichte bleiben erhalten.

Nachweis: output/contact-signature-final-2026-10-30.json und
tmp/contact-signature-2026-10-30/{browser,desktop}/. Renderer und Worker
hashgleich zum Testpaket, vier normale Release-/Dist-Artefakte unveraendert.
Testdatenbanken/Provider-Testnutzer 0, eigenes Labor mit Sicherungsvolume
gestoppt, normale Backend-Container erhalten. Keine bestehenden Firmendaten,
installierte Beta oder gehostete Umgebung aktualisiert. Reale Firmen-
Signaturen/weitere Formate, physische Zwischenablage und Marktfreigabe offen.

## Vorhandene Kontakte vor weiterer Anlage vom 01.11.2026

Der naechste Anschluss verbindet Signaturentwurf und vorhandenen eigenen
Stamm: gleicher Name oder gleiche E-Mail inklusive Ansprechpartner liefern
Hinweise; Name plus volle Anschrift wird genauer benannt. Kein Treffer aus
gemeinsamer Domain/Adresse allein. Geladene gesperrte/archivierte Datensaetze
bleiben mit Rolle, Status, Nummer und Anschrift sichtbar. Datenquelle und
Stammdatenart trennen auch gleich nummerierte Eintraege. Im reinen Kunden-
editor ist ein Lieferanten-Partner nicht ueber einen unpassenden Filterlink
erreichbar; Rolle in der vollen Stammdatenverwaltung pruefen.

Neue Anlage mit Treffern erst nach ausdruecklicher Pruefung; Save-Button und
Submit-Handler schuetzen denselben Ablauf. Eingaben oder aktualisierte geladene
Trefferrevisionen setzen Review zurueck. Anzeige/Filtern ueberschreiben keine
begonnenen Werte. Keine automatische Zusammenfuehrung oder neue API-Freigabe;
Pruefflag nicht im POST und von generischer Dialogwiederherstellung ausgeschlossen.
Vorhandene Partnerbearbeitung, Status-/Preisaktionen, Artikel und Read-only
erhalten keine zusaetzliche Anlagepflicht. Reine Clientpruefung, keine behauptete
serverweite E-Mail-Eindeutigkeit oder Konkurrenzsperre.

Bestehender Signaturparser und direkte Suite sowie Stammdatendialog/-suite
erweitert; keine neue Produktquelle, Pflichtsuite, MD-Datei oder Migration.
Gezielte und volle Tests, Typen, Lint, strikter Laborcheck und Zuordnungs-/Scope-
waechter gruen; aktuelle Zahlen nur in BETA_TEST_GATE.md. Namen/Adressbloecke,
gemeinsame Domains/Plusadressen, Status, Rollen, Eingabe-/Trefferaenderung und
erzwungenes Formular-Submit abgedeckt. Inventarzahlen bleiben unveraendert.

Je sechs neue reale lokale Gruppen in Chromium und frischem separatem Windows-
Paket; vorhandene Kalkulations-, Onboarding- und Signaturproben davor. Nach dem
Sperren eines eben erzeugten eigenen Testlieferanten zeigt die neue Kundenanlage
die gleichen Kontaktangaben, ohne vorheriges Schreiben. Nach bewusster Pruefung
genau ein weiterer neuer Testkunde. Bestehende SQL-Daten/Links und Sperrstatus
unveraendert; keine Freigabe eines alten Lieferanten, kein Mailversand.
Windows nach Prozessneustart mit eigener Sitzung, acht finale Treffer-/Review-
bilder bei 1440/390 px gesichtet. Native Schliesswarnung bleibt manuell.

Vorlaeufiger Browserlauf bestand alle fachlichen Schritte, scheiterte aber am
zu breiten Payload-Test: die regulaere Testnummer K-DUPLICATE-LAB enthaelt das
Wort duplicate. Die Probe prueft nun rekursiv Feldnamen auf Review-Metadaten,
statt legitime Textwerte abzulehnen. Keine Produktrechte, fachliche SQL-Assertion
oder Zeitgrenze gelockert. Die Wiederholung und native Variante bestehen.
Alte datierte Belege bleiben erhalten; neue Baselines haben eigene Verzeichnisse.

Nachweis: output/contact-duplicates-final-2026-11-01.json und
tmp/contact-duplicates-2026-11-01/{browser,desktop}/. Renderer/Worker stimmen
mit isoliertem Paket ueberein, vier normale Release-/Dist-Artefakte unveraendert.
Eigene SQL-/Provider-Testzaehler 0, Labor mit Sicherungsvolume gestoppt, normale
Backend-Container erhalten. Keine bestehende Firma oder installierte Beta
umgestellt. Serverseitige Vorpruefung/Konkurrenz- und reale Firmenabnahme offen.

## Gespeicherten Kontakt ansehen, ohne die Neuanlage zu ersetzen · 01.11.2026

Bestandsnamen, E-Mail-Hinweise und moegliche Dubletten oeffnen eine gemeinsame
lesende Kontaktansicht im Stammdatenfenster. Sie zeigt Rolle und Status,
Firmenkontakt, alle geladenen Rechnungs-/Lieferanschriften und Ansprechpartner.
Die Auswahl wird ueber Art und ID im jeweils aktuellen geladenen Datenstand
aufgeloest. Ein inzwischen entfernter Eintrag wird nicht aus alten Daten ersetzt.

Das begonnene Formular bleibt samt Signaturtext, Vorschau und Auswahl montiert.
Zurueck uebertraegt keine gespeicherten Daten und bestaetigt keine neue Anlage.
Andere Stammdatenart und Partnerbearbeitung fragen vor dem Ersetzen nach; eine
noch nicht uebernommene Signatur zaehlt als Eingabe. Eine gueltige Preis-/
Statusspeicherung verwirft offene Neuanlagewerte ebenfalls erst nach Zustimmung.
Ablehnen schreibt nichts, Abbrechen der Aktion kehrt zum begonnenen Formular
zurueck. Keine neue Rolle, Verknuepfung oder Serverberechtigung.

Der Stammdatendialog ist nun explizit skalierbar. Die Kontaktkarten richten sich
nach seiner eigenen Breite. Ein dabei gefundener Fehler im gemeinsamen alten
Dialogbaustein ist korrigiert: manuell gesetzte Normalmasse haben keinen Vorrang
mehr vor Maximieren/Minimieren; Wiederherstellen nutzt wieder die Normalmasse.
Die bestehende Fenstersuite prueft den Ablauf mit unveraendertem Formularwert.
Der erweiterte reale Browserlauf deckte danach eine zweite Ursache auf: beim
Wiederherstellen erfasste die Bildschirmbegrenzung ein animiertes Zwischenmass
statt der zuvor eingestellten Breite. Der gemeinsame Baustein animiert deshalb
nur noch Farben und Schatten, keine Geometrie. Die Probe fordert weiterhin
exakt die vorherigen 760 px und prueft auch volle Maximierhoehe, Minimierung
und anschliessend wieder 750 px Normalhoehe; keine Zeitgrenze wurde angehoben.

Gepruefter Umfang und aktuelle Zahlen stehen in BETA_TEST_GATE.md; eigener
Gesamtnachweis: output/contact-review-final-2026-11-01.json. Reale lokale
JWT-/Gateway-/SQL-Belege: tmp/contact-review-2026-11-01/{browser,desktop}/.
Die Browserprobe behandelt eine echte verworfene Wechselbestaetigung; physische
native Dialogknoepfe bleiben Windows-Abnahme. Keine neue dauerhafte Sicherung
oder Synchronisierung und keine Aktualisierung einer installierten Firmen-Beta.

## Web-Start mit verstaendlichem Fehler und bewusstem Neuladen · 01.11.2026

Zwei frische Browser-/Vite-Cachestarts im Vorlauf erreichten die Anmeldung
nach 9.118 und 5.940 ms. Netzwerklisten, Bildschirmbilder und CDP-Performance-
Traces liegen unter tmp/web-startup-diagnosis-LJj9BQ/. Das reproduziert die
zwei vorherigen Entwicklungsabbrueche nicht und klaert deren Ursache nicht.
Die Zeiten sind lokale Laborwerte, keine Feldmessung der Core Web Vitals.

Ein absichtlich fehlgeschlagener Abruf von /src/main.tsx zeigte dagegen einen
konkreten Mangel: auch nach Ende des Dokumentladens blieb nur "App wird geladen..."
ohne Hilfe stehen. Vorherbeleg: tmp/web-startup-diagnosis-ubqLMc/. Die kleine
Startabsicherung in index.html zeigt nun einen verstaendlichen Fehler mit
"Erneut laden"; nach 15 Sekunden ohne Abschluss bietet sie Weiterwarten oder
Neuladen an. Nur ein bewusster Klick laedt neu. Sie schreibt oder loescht
keinen Speicher, ersetzt keinen gemounteten App-Inhalt und beendet ihre Timer/
Beobachter nach dem ersten React-Aufbau. Native Desktop-Wiederherstellung
bleibt beim bestehenden Ablauf. Die alte zeitgesteuerte Reaktionsueberwachung
mit unpassender Warnanzeige, deaktiviertem Ersatz-HTML und automatischem
Neuladen eines leeren React-Roots wurde entfernt.

Vier Verhaltensfaelle in der bestehenden Smoke-Suite sichern Fehler, Wartefall,
bewussten Wiederholungsversuch, unveraenderten Speicher, beendeten Lebenszyklus
und nativen Bypass. Keine neue Produktquelle, Testdatei oder MD-Datei.
Aktuelle Gesamtzahlen stehen in BETA_TEST_GATE.md.

Die lokalen Proben laufen mit separatem leerem Vite-Cache sowie mit dem frisch
gebauten Renderer in einem normalen Chromium-Browser am eigenen Desktop-Server.
Nur die App-Einstiegsdatei wird fuer die Fehler-/Verzoegerungsfaelle gezielt
unterbrochen; API-Antworten bleiben echt. Entwicklungseintraege wie @vite/client
werden explizit ausgeschlossen. Dokumentabrufe werden von internen History-
Wechseln getrennt gezaehlt. Jeweils nachfolgende Sitzungspruefungen nutzen den
echten lokalen Provider/JWT/Gateway und behalten eigene Baselinepfade.
Nachweis: output/web-startup-final-2026-11-01.json. Breite Netzwerk-/Kaltstart-
und Firmenabnahme sowie physische Windows-Bestaetigung bleiben eigene Punkte.

## Entwicklungsstart vom HTML-Archiv getrennt · 02.11.2026

Der installierte Vite-Scanner suchte ohne expliziten Einstieg nach allen HTML-
Dateien im Projekt. Die Watcher-Ausnahmen fuer tmp/release/output begrenzten
diesen gesonderten Abhaengigkeitsscan nicht. Eine eigene archivierte HTML-
Datei mit absichtlich nicht aufloesbarem Paketimport wurde tatsaechlich als
Einstieg erfasst: 41 gescannte HTML-Dateien, fehlgeschlagener Abhaengigkeitsscan,
anschliessend 20-Sekunden-Navigationstimeout. Mit explizitem index.html-Einstieg
wurde nur die App-Datei gescannt; dieselbe Archivdatei blieb ohne Einfluss,
Navigation und Anmeldefeld wurden ohne Fehler erreicht. Kontrollbeleg:
tmp/entry-scan-diagnosis-Wkk9gl/result.json. Die absichtlich fehlerhafte Datei
wurde danach als inaktive .fixture.txt-Datei erhalten.

vite.config.ts legt nun optimizeDeps.entries auf index.html fest. Der neue
Opt-in-Laborlauf verwendet diese normale Konfiguration unveraendert, setzt
einen leeren eigenen Cache und eine fehlerhafte Archivdatei daneben und
protokolliert die vom echten Scanner besuchten HTML-Dateien. Die Archivprobe
wird beim Aufraeumen auch im Fehlerfall aus dem HTML-Suchraum genommen.
Alte Start-/Sitzungsbelege bleiben in ihren bisherigen Verzeichnissen.

Die Konfigurationsaenderung betrifft die Entwicklungsoptimierung. Das neu
gebaute Renderer-Verzeichnis wurde mit den zuvor aufgezeichneten 117 Dateien
bytegenau verglichen; Geschaeftslogik, Oberflaeche und Serviceworker bleiben
unveraendert. Gezielte Verifikation und unveraenderter letzter Gesamtlauf
werden im Testprotokoll getrennt ausgewiesen. Nachweis:
output/entry-scan-final-2026-11-02.json. Dies reproduziert einen konkreten
Stoerpfad mit dem alten Fehlersymptom, beweist aber nicht rueckwirkend den
Ausloeser jedes historischen Startabbruchs. Keine installierte Firmenversion
oder bestehende Firmendaten umgestellt.

## Anbieterantworten begrenzt, Anmeldeformular erhalten · 02.11.2026

Die Anbieter-HTTP-Anfrage hat nun zehn Sekunden bis zur vollstaendig
uebertragenen Antwort. Eine konsumierte Antwortkopie stellt sicher, dass
Sitzungsdaten erst nach kompletter Uebertragung beim SDK ankommen; es erhaelt
die unveraenderte Originalantwort. Ein spaeter eintreffendes Ergebnis wird
nach Abbruch nicht weitergereicht. Caller-Abbruch und no-store werden
beruecksichtigt; andere Urspruenge und Nicht-Auth-Pfade bleiben unveraendert.
Diese Transportgrenze ist keine globale Garantie fuer alle SDK-Locks,
Initialisierungsschritte oder automatische Wiederholungen.

Verbindungsfehler bekommen einen verstaendlichen deutschen Text. Die echte
Probe zeigte ausserdem eine bestehende Formularluecke: bereits der Beginn
jedes Loginversuchs wechselte die Arbeitsplatzgeneration und setzte das
noch abgemeldete Formular zurueck. Die Generation steigt jetzt erst bei
bestaetigter Anmeldung. Das Leeren einer vorher angemeldeten Identitaet und
ihres privaten Arbeitsplatzes geschieht weiterhin sofort; Konto-/Rollenwechsel,
Abmeldung und Tokenpruefung bleiben geschuetzt. Eingaben werden waehrend des
Versuchs nur im laufenden Formular erhalten, nicht zusaetzlich gespeichert.
Ein vorab scheiternder DOM-Verhaltensfall sichert den Fehler; die gezielten
Sitzungs-/Transport-/Login-Suiten pruefen nun zusammen 49 Faelle.

Der lokale Fehlerproxy laesst echte Anbieterantworten durch und haelt zwei
tatsaechlich erfolgreiche Antworten gezielt zurueck: einmal vor den Headern,
einmal nach den ersten Antwortbytes. Nach der Zeitgrenze kein Firmen-Bootstrap,
erneute Anmeldung bei der zweiten Testfirma, Freigabe der alten Antwort und
Neuladen weiterhin bei dieser Firma. Verbindungsabbruch und Wiederholung,
alte Sitzungsgrenzen, zwei Fenster und nativer Neustart bleiben Teil der Probe.
Antwortinhalte und Zugangsdaten werden nicht in die Nachweise geschrieben.
Belege: tmp/auth-network-2026-11-02/{browser,desktop}/ und
output/auth-network-final-2026-11-02.json. Aktuelle Gesamtzahlen nur im Testgate.
Keine neue Produktquelle, Pflichtsuite, MD-Datei oder Migration. Bestehende
Firmen-/Versandfreigabe, hosted Provider und physische Windows-Abnahme bleiben
eigene Grenzen; die installierte Beta wurde nicht aktualisiert.

## Automatische Sitzungspruefung ohne spaeten Kontowechsel · 02.11.2026

Die bisherige Startpruefung gab nach 2,5 Sekunden die Anmeldung frei,
liess aber ihre alte Antwort weiter gelten. Vier vorab scheiternde
Verhaltensfaelle belegen spaete Anbieter-Nutzer-/Sitzungsdaten, einen spaeten
API-Nutzer und den Abschluss einer alten Pruefung waehrend einer neuen
Anmeldung. Jetzt verfaellt dieser initiale Versuch mit einem Hinweis zur
erneuten Anmeldung. Spaete Ergebnisse veroeffentlichen kein Firmenkonto;
sein finally beendet keine neuere ausdrueckliche Anmeldung. Kein Leeren
von Entwuerfen, keine neue dauerhafte Abmeldesperre. Die Provideroperation
selbst wird damit nicht global abgebrochen.

Die bestehende lokale Probe kann echte Erneuerungsantworten getrennt von
Kennwortantworten zurueckhalten. Nur der Ablaufzeitpunkt der eigenen
gespeicherten Testsitzung wird geaendert; Token/Signatur und Gueltigkeit beim
Aussteller werden nicht manipuliert. Nach einem echten Neustart dauert die
Antwort laenger als das UI-Budget. Anmeldung bleibt bedienbar und erhaelt
ihre Eingaben auch nach spaeter erfolgreicher Erneuerung. Beim zweiten Fall
gelingt die ausdrueckliche Anmeldung bei Firma B, waehrend die alte Antwort
von Firma A noch unvollstaendig ist. Nach deren Freigabe und Neuladen bleibt
Firma B. Pruefung ueber vollstaendige Netzwerkanfrage, nicht bereits zuvor
gelieferte Header. Keine erfundene Auth-Antwort oder fachliche Mutation.

Je 18 reale lokale Gruppen in Browser und frischem separatem Windows-Paket:
die bisherigen 14 bleiben aktiv, vier betreffen die initiale Erneuerung.
Native Sitzung auch nach Prozessneustart korrekt; Hinweis in beiden Ansichten
visuell geprueft. Alle 117 Rendererdateien stimmen mit dem Paket ueberein;
Worker und vier normale Release-/Dist-Artefakte bleiben unveraendert.
Neue Befehle: backend/pnpm test:auth-restore-browser und nach separatem Bau
test:auth-restore-desktop. Nachweise: tmp/auth-restore-2026-11-02/{browser,desktop}/,
output/auth-restore-before-fix-2026-11-02.log und
output/auth-restore-final-2026-11-02.json. Aktuelle Gesamtzahlen im Testgate.
Keine neue Produktquelle, Pflichtsuite, MD-Datei oder Migration. Breite
Provider-/Firmenabnahme und physische Windows-Bestaetigungen bleiben getrennt;
die installierte Beta wurde nicht aktualisiert.

## Automatische Provider-Erneuerung im aktiven Arbeitsplatz · 04.11.2026

Der Provider erneuerte seine gespeicherte Sitzung bereits automatisch,
waehrend AuthContext und Firmen-API den alten Token behielten. Ein neuer
Verhaltensfall scheiterte vorab an genau diesem alten API-Token. Der bestehende
Auth-Listener verarbeitet jetzt TOKEN_REFRESHED synchron und ohne SDK-Aufruf.
Er uebernimmt nur den Zugangsschluessel des aktiven gleichen Benutzers mit
gleicher vertrauenswuerdiger Firma/Rolle und unveraenderter Sitzungsrevision.
Login/Logout und entfernte Listener sperren spaete Meldungen. Keine neue
Arbeitsplatzgeneration; Formularinstanz und Query-Client bleiben erhalten.
Bereits gestartete Anfragen unterliegen weiterhin dem konservativen bisherigen
Identitaetsvertrag; ein unbestaetigter Write wird nicht erneut geschickt.

Acht neue Faelle in der bestehenden Sitzungssuite, zusammen sechs gezielte
Suiten mit 90 Faellen. Der echte lokale Ablauf kombiniert die bisherigen
18 Gruppen mit drei neuen: zwei timergetriebene SDK-Erneuerungen, jeweils
unterschiedlicher echter JWT im nachfolgenden API-Lesezugriff, ungespeicherte
Bestellnotiz im offenen Dialog und eigenes Konto nach Neuladen. Uhr vor neuem
Laden installiert, nur Ablaufzeitpunkt des eigenen gespeicherten Testprofils
geaendert. Keine direkte SDK-Anweisung und keine erfundene Provider-Antwort.
Je 21 Gruppen in Browser und frischem separatem Windows-Paket bestanden,
einschliesslich nativem Neustart. Kein fachlicher UI-Schreibvorgang. Fuer das
Bestellformular wurde ein Testartikel im eigenen SQL-Testbestand vorbereitet;
ohne Artikel war das Formular korrekt gesperrt. Zwei Ansichten geprueft.

Ein erster Entwicklungsstart brach vor der Anmeldung ab. Die Ursache ist
weiter offen; erfolgreiche Wiederholung ist kein Ursachenbeweis. Kein neuer
Widerrufs-/Rechtevertrag oder globale Garantie fuer alle SDK-Fehler. Nachweise:
tmp/auth-active-refresh-2026-11-04/{browser,desktop}/ und
output/auth-active-refresh-final-2026-11-04.json; aktuelle Gesamtzahlen im
Testgate. Alle 117 Rendererdateien passen zum separaten Paket, normale
Release-/Dist-Artefakte und Worker unveraendert. Eigene Testdatenbanken und
Testnutzer entfernt, Labor mit Sicherungsvolume gestoppt, normale Dienste
erhalten. Keine neue Produktquelle, Pflichtsuite, MD-Datei oder Migration;
die installierte Beta wurde nicht aktualisiert.

## Entwicklungsstart vorbereitet und Navigation beobachtbar · 04.11.2026

main.tsx und index.css werden im Entwicklungsserver gezielt vorbereitet.
Neun kalte lokale Trace-Laeufe, davon drei abwechselnde Vergleichspaare:
Median bis zur Anmeldung 3.898 ms ohne und 3.478 ms mit Vorbereitung.
Einschliesslich Server-/Browserstart 5.291 bzw. 4.922 ms. Moderate lokale
Differenz bei sichtbarer Streuung, kein Feld-CWV oder Ursachenbeweis fuer
den historischen einzelnen Navigationsabbruch. Dieser trat nicht erneut auf.

Die Laboranmeldung speichert vor Zugangseingabe Ladeereignisse, wartende/
langsame/fehlgeschlagene Dateipfade und begrenzte Laufzeitfehler. Navigation
wirft weiterhin ihren urspruenglichen Fehler; keine Frist verlaengert. Drei
echte Browserproben pruefen wartenden Moduleinstieg bei 20 Sekunden, spaetes
Weiterladen ohne automatische Navigation/Entwurfsloeschung und vollstaendige
Entfernung der Beobachter bei Erfolg und Verbindungsabbruch.

Eine Paketprobe traf eine Test-Uhrenrace: commit/Status-Element konnten vor
Ausfuehrung des spaeteren Inline-Guards vorliegen. Kontrolliert geteilte
Auslieferung des unveraenderten HTML reproduziert das Ausbleiben der
Langsam-Startmeldung bei zu fruehem Vorziehen der Uhr. Nach fertig gelesenem
HTML steht readyState auf interactive, obwohl das Modul noch wartet; jetzt
erzeugt die urspruengliche 15-Sekunden-Frist zuverlaessig den Hinweis. Die
Verzoegerungsprobe wartet auf diesen Parserzustand. Zwei Gegenproben bestanden;
dies erklaert ausschliesslich den beobachteten Testfehler.

Je sechs echte Browser-Startgruppen gegen Entwicklung und gebauten
Windows-Renderer plus je neun lokale Provider-/JWT-/Gateway-Gruppen bestanden,
nativ einschliesslich Neustart. Keine fachliche Mutation. 19 bestehende
Smoke-Faelle, strenge Konfigurations-/Laborhelfer-Typen und Waechter gruen.
Alle 117 neu gebauten Rendererdateien bytegleich mit dem vorigen Stand und
separaten Paket. Kein Frontend-Laufzeitcode geaendert, deshalb gezielter
Nachlauf; letzter Gesamtlauf bleibt im Testgate unveraendert. Neue Befehle:
backend/pnpm test:navigation-startup-browser und test:navigation-startup-packaged.
Nachweise: output/navigation-startup-final-2026-11-04.json und
tmp/navigation-acceptance-2026-11-04/. Normale Artefakte/Worker unveraendert,
eigene Testdaten entfernt und Labor mit Sicherung gestoppt. Keine neue
Produktquelle, Pflichtsuite, MD-Datei oder Migration; installierte Beta
unveraendert.


## AB-Nachlass und Zuschlag im temporaeren XML-Prueflauf · 04.11.2026

Der vorhandene nur lesende AB-Adapter ist um feste und prozentuale
Dokumentkonditionen mit einem Steuersatz erweitert. Gefrorene Quelle,
Verknuepfung, Identitaeten, Positionen, Konditionsmetadaten jeder Zeile und
vollstaendige Zusammenfassung muessen exakt passen. Originalpreise und
Positionsnetto bleiben erhalten. UBL-AllowanceCharge und ausdrueckliche
Header-Summen bilden den gespeicherten Nachlass/Zuschlag ab; die bestehende
Dokument-Steuerberechnung gilt auch bei auf null gerundetem Nachlass.
Kein Umschalten konditionsloser AB-Rechnungen, kein generischer Backfill.

Acht vorher scheiternde positive Regressionen belegen die alte Sperre.
Zehn neue Tests sichern zusaetzlich zwoelf rehashte Quellmanipulationen und
Fingerprint-/Quellgrenzen. Gesamter Rechnungsdienst, gezielte XML-Tests,
strenge Typen und Dienstbau bestanden. Echter KoSIT akzeptiert die acht
neuen Referenzen und verwirft drei neue fehlerhafte XML-Varianten; der
vollstaendige Korpus bleibt einschliesslich bisheriger Negativfaelle aktiv.
Aktuelle zaehlbare Gesamtwerte ausschliesslich im Beta-Testgate.

Browser und separates Windows-Testprogramm durchlaufen den echten lokalen
Provider-/JWT-/Gateway-/SQL-Weg: je sieben AB-XML-Faelle, darunter Festnachlass,
Prozentzuschlag, bestaetigtes AE mit Nachlass und Null-Rundung. Beide behalten
die Belegketten-/PDF-/Grunddaten-/Sperrproben. Rechnungswerte und AB-Quelle
bleiben unveraendert, keine erfundene Validatorantwort und keine externe
Zustellung. Ein lokaler synthetischer Outbox-Eintrag prueft ausschliesslich
das Einfrieren; kein Mail-Worker. Die native Konditions-Pruefansicht ist
visuell kontrolliert. Standalone-Belege unter tmp/invoice-adjustment-xml-2026-11-04/,
UI-Belege unter tmp/invoice-einvoice-adjustment-xml-2026-11-04/{browser,desktop}/.

Der erste Browserversuch fand pdftotext nicht; die bereits vorhandene
gebuendelte Python-Laufzeit mit pdfplumber wird danach nur im Testprozess
verwendet. Eine bisherige Erwartung, jede gueltige AB-Kondition sei gesperrt,
ist fuer den neuen Vertrag korrigiert; fehlende explizite Grunddaten bleiben
weiter gesperrt. Danach kompletter Browserlauf und nativer Lauf bestanden.
Keine Frontend-Laufzeitdatei geaendert; alle Rendererdateien bytegleich zum
vorherigen Bau und Testpaket. Der letzte volle Frontendlauf bleibt unveraendert.
Normale Release-/Dist-Artefakte und Worker unveraendert. Eigene Testnutzer und
Datenbanken entfernt, Labor mit Sicherungsvolume gestoppt, normale Dienste
erhalten. Keine neue Produktquelle, Pflichtsuite, MD-Datei oder Migration.
Keine finale XML-Ausgabe, dauerhafte Freigabe, gehostete Bereitstellung,
steuerliche Musterfreigabe oder Aktualisierung der installierten Beta.
Nachweis: output/invoice-adjustment-xml-final-2026-11-04.json.


## Versionierte XML-Pruefkopien speichern und herunterladen · 04.11.2026

Ein eigener bewusster Speichervorgang validiert den gespeicherten Entwurf
nochmals mit echtem KoSIT. Nur akzeptierte XML wird mit Originalbytes,
XML-/HTML-Berichten, Regelstand, Quellfingerprint, Benutzer und Zeitstempel
als VALIDATED_XML_DRAFT abgelegt. Der bestehende fluechtige Prueflauf bleibt
getrennt. Eine kurze SQL-Transaktion sperrt Rechnung und AB und prueft die
Quelle nach dem externen Lauf erneut. Ein stabiler Idempotenzschluessel
verhindert doppelte Anlage bei Wiederholung derselben Anforderung.

Die neue additive Migration 20261104010000_invoice_xml_artifact speichert
versionierte Kopien mit Firmen-/Rechnungs-Fremdschluessel und Datenbank-
Aenderungs-/Loeschsperre. Downloads pruefen Metadaten und alle gespeicherten
Bytes gegen ihre Hashes, der Client zusaetzlich den XML-Hash. Spaetere
Belegrevisionen veraendern alte Kopien nicht; sie sind sichtbar historische
Staende. Nur ADMIN/MANAGER, keine vom Client hochgeladene XML oder Freigabe.
Der DRAFT-Status, alle Finanzwerte und die generische Vorpruefung bleiben
unveraendert. Kein Mail-Worker oder automatischer Versand.

Browserprobe mit echten lokalen Provider-/JWT-/Gateway-/SQL-Wegen bestanden:
verlorener Speichererfolg, fehlgeschlagene Rueckfrage, Wiederfinden ohne
zweites POST, parallele Wiederholungen, echte SQL-Sperren, Wiederladen und
authentifizierter UI-Download. Geaenderte Quelle waehrend echter Validierung
verhindert Speicherung; neue erfolgreiche Version erhaelt alte Bytes.
AB-Festnachlass und bestaetigtes AE mit Nachlass speichern genau dieselbe
akzeptierte XML. Die bestehende grosse Rundungsabweichung wird von KoSIT
abgewiesen und niemals als Kopie gespeichert oder finanziell korrigiert.
Schmale Webansicht und finale native Ansicht geprueft. Dieselbe vollstaendige
Windows-Probe bestand ebenfalls; der echte native Download liefert exakt
die gespeicherten Bytes. Der erste native Beobachter erwartete irrtuemlich
ein Browserereignis. Der bereits bei PDFs verwendete Electron-will-download/
done-Weg erfasst nun vollstaendiges Speichern und Dateiname im eigenen
Testordner, ohne Produktcode oder Browserfristen zu aendern. Zaehler
ausschliesslich im Beta-Testgate.

Die erste Browserprobe fand eine falsche Schliesswarnung nach erfolgreicher
Pruefung: Die neue spaeter aktivierte Bestaetigungsbox wurde als ungespeicherte
Eingabe erfasst. Der reine Aktionsbereich ist jetzt data-autosave-ignore;
ein echter DocumentDialog-Regressionsfall sichert das Schliessen ohne falsche
Rueckfrage. Neue Quelldaten verlangen eine frische Bestaetigung und einen
passenden Speicherschluessel. Eine alte Seitentest-Erwartung zum vollstaendigen
Fehlen von XML-Export wurde auf Pruefkopie versus endgueltige Freigabe angepasst.
Danach Gesamt- und gezielte Tests bestanden. Die Checkbox hat abschliessend
die uebliche kleine Groesse bei weiterhin grosser anklickbarer Beschriftung.

Keine neue Frontend-Produktquelle, Pflichtsuite oder MD-Datei. Die neue
Domaenen-/Testdatei und Migration sind exakt im Backend-Changeset zugeordnet.
Betriebs-/Aufbewahrungs-/Restore-Abnahme und endgueltige Ausgabe-/Freigabe-/
Versandvertraege bleiben offen. Migration nur in eigenen frischen Labor-
Datenbanken; keine normale Firmendatenbank oder installierte Beta aktualisiert.
Eigene Testdatenbanken und Provider-Nutzer entfernt, Labor mit Sicherungsvolume
gestoppt, normale Backend-Container erhalten. Alle Rendererdateien passen zum
separaten Windows-Paket; normale Release-/Dist-Artefakte und Worker unveraendert.
Nachweis: output/invoice-xml-artifact-final-2026-11-04.json.


## Kleine Auswahlzeichen und ehrlicher Team-Status · 04.11.2026

Nutzer meldet zu grosse Handy-Checkboxen und fragt nach farbigen Mitarbeiter-
Umrandungen am selben Beleg bzw. derselben Planung. Die Groessenursache liegt
in drei globalen Stilquellen: index.css vergroesserte native Checkboxen/Radios
und alle Buttons; der Accessibility-Dienst vergroesserte auch Radix-Buttons;
der mobile Stildienst erzwang nochmals 44px auf allen Inputs. Jetzt sind
Checkbox-/Radio-/Switch-Rollen von den allgemeinen Mindestmassen/Paddings
ausgenommen. Native Zeichen sind standardmaessig 18px, Komponenten behalten
ihre eigenen Masse; Beschriftungen um Auswahlfelder und zugeordnete Labels
in flexiblen Zeilen bleiben mindestens 44px hoch. Textfelder und normale
Aktionen behalten ihre bisherigen groesseren Bedienflaechen.

Die Browserprobe importiert echte UI-Komponenten und beide singletonbasierten
Stildienste; keine kopierte CSS-Simulation. Vorher scheiterten die Layout-
Pruefungen. Nachher bestehen schmale/breite Touch- und Mausansichten inklusive
Labelklick/-tap, Tastatur, deaktiviertem Feld und unveraenderter Notiz ohne
horizontalen Ueberlauf. 320px und 390px visuell kontrolliert. Fruehe Probe-
Abbrueche betrafen ein deaktiviertes Label, Desktop ohne Touch-Stilinjektion
und eine Keyboard-Zustandsprobe vor dem Fix. Fuer den letzten Abbruch ist
keine Ursache nachgewiesen; die abschliessende Tastaturprobe adressiert das
Feld ausdruecklich und besteht nach der Korrektur.
Die stabile Layout-Gegenprobe und anschliessende Interaktionsprobe sind
getrennt gespeichert. Aktuelle Testzahlen nur im Beta-Testgate.

PresenceIndicator enthaelt simulierte Personen und auskommentierten Transport,
TeamPresence gehoert zur Demo, showPresence ist in der Beta deaktiviert.
Keine echte fremde Anwesenheit oder Feldumrandung an Rechnung/Planung
festgestellt. Bestehende Versions-/Konfliktpruefungen einzelner zentraler
Schreibwege sind eine getrennte Schutzfunktion. Ein konkreter Ausbauvertrag
steht jetzt im bestehenden Masterplan: authentifizierte berechtigte Objekt-
Anwesenheit, danach benannte Feldmarkierungen, kurzlebiger gemeinsamer Server-
zustand, sichtbare Ungewissheit bei Ausfall und unveraenderter Versionsschutz.
Keine Demo-Namen aktiviert und keine Mehrbenutzeranzeige als fertig behauptet.

Keine neue Frontend-Produktquelle, Pflichtsuite, MD-Datei oder Migration;
keine Geschaeftsdaten geaendert. Nachweis: output/checkbox-phone-final-2026-11-04.json.


## Echte Anwesenheit an Rechnungsfenstern · 04.11.2026

Erster Team-Baustein in zentraler Rechnungspruefung und Grunddatenfenster:
echte Profilnamen und Ansehen/Grunddatenbearbeitung. Bestehender gepruefter
Gateway-JWT-Weg, aktive Firmenmitgliedschaft und ADMIN/MANAGER. Der Service
loest den Provider-Subject ueber User.supabaseId in die interne Mitarbeiter-ID
auf und prueft nach kurzer User-Sperre erneut. Keine uebermittelte Person,
Firma, Preise oder geaenderte Freitextwerte als Anwesenheitsdaten.

Die additive InvoicePresenceLease-Tabelle bindet Firma/Rechnung/User mit
zusammengesetzten Fremdschluesseln. Datenbankzeit, 30s Gueltigkeit, 5s Erneuerung,
monotone Sequenzen und vier aktive eigene Fenster je Rechnung. Geschlossene
Nonce bleibt geschlossen, auch wenn spaeter ein Join/Heartbeat ankommt.
Kurzlebiger gemeinsamer Zustand statt Prozessspeicher oder Accounting-Historie;
Bereinigung nach 24h bei weiterer Nutzung. Verstecken/Schliessen meldet sich
bestmoeglich ab, Abbruch/Kontowechsel werden spaetestens durch Ablauf entfernt.
Konservative Token-Grenze kann direkte Abmeldung ueberspringen; TTL bleibt
Rueckfallweg. Bei Ausfall/zu alter Bestaetigung zeigt die UI Unsicherheit,
keine erfundene Abwesenheit und keine alten fremden Kontonamen.

Je zwei echte Mitarbeiter in getrennten Browserkonten bzw. Windows und
separatem Browser durchlaufen gemeinsames Ansehen und Editorwechsel. Ein
echter konkurrierender Grunddaten-Write erzeugt 409 und erhaelt den eigenen
ungespeicherten Text. Realer Netzabbruch, natuerliche 30s ohne gekuerzte
Testkonfiguration, Gegenstellen-Ablauf und Wiederverbindung bestanden.
Rollenentzug entfernt den Mitarbeiter; regulaerer Close ist durch DELETE204
und SQL-null aktiver Sitzungen belegt. Richtige Profile statt Demo-Namen,
keine gemockten fachlichen Antworten und keine externe Zustellung. Finanz-
werte unveraendert, bestehende Beleg-/PDF-/Freeze-Proben weiter aktiv.

Die erste reale Probe fand die falsche Gleichsetzung von Provider-ID und
internem User-Schluessel; die Zuordnung ist korrigiert. Die zweite Probe
verlangte irrtuemlich den Einkauf als Loginziel, obwohl die App Dashboard
oeffnet; nur die Erwartung korrigiert. Ein Peer konnte noch eine vor Close
gestartete Antwort erhalten. Die neue Close-Probe wartet nach bestaetigtem
DELETE und SQL-null bis zu 15s auf den Folgeabgleich, passend zu 5s Poll und
8s Requestgrenze; die urspruengliche implizite 5s-Erwartung war zu kurz.
Keine bestehenden Pflichtfristen verlaengert und keine Produktionstimer
verkuerzt. Abschliessende Browser- und Windows-Proben bestanden.

Neue Quell-/Testdateien und Migration sind exakt zugeordnet. Vollstaendiger
Frontendlauf, Rechnungsdienst, Typen, Lint, Waechter und frisches separates
Windows-Paket bestanden; aktuelle Zahlen nur im Beta-Testgate. Schmale
Browser- und native Ansicht visuell geprueft. Normale Artefakte/Worker
unveraendert, eigene Testdaten entfernt, Labor mit Sicherungsvolume gestoppt.
Keine normale Firmendatenbank oder installierte Beta aktualisiert. Alte
Presence-Demo und globales showPresence bleiben deaktiviert. Einzelne
Feldrahmen, Angebote/Planung und gemeinsames Textschreiben sind weitere
Stufen; Anwesenheit ersetzt keine Versionspruefung oder Bearbeitungssperre.
Nachweis: output/invoice-presence-final-2026-11-04.json.


## Benannte Bereiche in Rechnungsgrunddaten · 04.11.2026

Der naechste enge Team-Baustein markiert Leistung, Kaeuferreferenz, Zahlung,
elektronische Adressen und Kontaktstelle mit stabiler Mitarbeiterfarbe und
Profilname. Der gemeinsame Provider umschliesst das bestehende Formular.
Fokus meldet ausschliesslich eine feste Bereichskennung; Blur loescht sie.
Keine Eingabewerte, Cursor- oder Auswahltexte im Anwesenheitskanal und keine
Ersetzung von Eingabeelementen durch wechselnde Markierungen. Fehlende/
veraltete Bestaetigung entfernt die Rahmen. Eigene Formulare bleiben nutzbar.

Die additive nullable activeField-Spalte hat eine SQL-Checkbedingung fuer
fuenf bekannte Kennungen und editing. API validiert dieselbe Grenze;
Omission/null loescht den Bereich. Monotone Sequenzen, geschlossene Nonces,
Rollen-/Firmenpruefung und bestehende 30s/5s-Sitzungen bleiben erhalten.
Antwortformat 1 ist optional erweitert; alte Clients/Antworten ohne Bereiche
bleiben gueltig. Mehrere Fenster einer Person koennen verschiedene Bereiche
mit unabhaengigen Ablaufzeiten anzeigen. Read-only-Belege liefern viewing
ohne Bereichsmetadaten. Migration und passender Dienst vor Client-Rollout.

Erweiterte vorhandene UI-/API-/Domaenentests pruefen unabhaengigen Bereichs-
ablauf, Kontowechsel, Netzfehler, schnelle Fokuswechsel und Metadaten statt
Werten. Echte Zwei-Konto-Proben in Browsern sowie separatem Windows-Programm
und Browser durchlaufen alle fuenf Bereiche, Verlassen, mehrere Bereiche
einer Person und reale SQL-Checkbedingungen. Eingabeknoten, Wert und Auswahl
bleiben bei fremdem Bereichswechsel erhalten. Reale Schreibkonflikte behalten
den eigenen Text. Natuerlicher Ablauf, Wiederverbindung, Rollenentzug und
bestaetigter Close mit SQL-null aktiver Sitzungen bleiben Teil derselben Probe.

Die neue Fokusprobe traf zunaechst die implizite 5s-Pruefgrenze der bereits
bestehenden 5s-Pollabfrage. Der Rahmen war auf der Fehleraufnahme anschliessend
sichtbar. Nur die neuen Bereichserwartungen bekommen daher bis zu 15s,
passend zu 5s Poll plus 8s Anfragegrenze; keine Produktionstimer oder alten
fachlichen Fristen geaendert. Der erste Windows-Lauf erreichte nach
bestandenen Ablaufassertionen die 15s-Grenze einer Compositor-Aufnahme.
Der Nachlauf aktiviert das native Testfenster vor genau dieser Aufnahme
und prueft den unbekannten Zustand erneut; kein Ueberspringen der Aufnahme
oder der fachlichen Assertions. Die genaue Ursache des ersten Capture-
Timeouts ist nicht abschliessend geklaert. Beide Abschlusslaeufe bestanden.

Vollstaendiger Frontendlauf, Rechnungsdienst, Typen, Lint und alle Waechter
gruen; genaue Zahlen nur im Beta-Testgate. Keine neue Produktquelle,
Frontend-Pflichtsuite oder MD-Datei; additive Migration exakt zugeordnet.
Frisches separates Windows-Paket mit allen Rendererdateien abgeglichen,
normale Artefakte und Worker unveraendert. Handy-/native Ansicht visuell
geprueft; nur eigene Testdaten entfernt, Labor mit Sicherungsvolume gestoppt.
Installierte Beta und normale Firmendatenbank nicht aktualisiert.
Angebote/Planung, Positionsfelder und gemeinsame Wertbearbeitung bleiben
offen. Kein exklusiver Lock oder gehostete Freigabe.
Nachweis: output/invoice-presence-fields-final-2026-11-04.json.


## Angebotsentwuerfe mit gemeinsamem Anzeigenkern · 04.11.2026

Die bestehende Rechnungsanzeige ist in einen gemeinsamen DocumentPresence-
Kern und ihren unveraendert begrenzten Rechnungsadapter aufgeteilt.
Der neue Angebotsadapter nutzt denselben Lebenszyklus, Fokus-/Blur-Vertrag,
Farben, Frischepruefung und Schutz vor alten Konto-/Objektantworten.
Drei Bereiche im zentralen Entwurfseditor: Angebotsbezug, Positionen als
ganzen Bereich und Konditionen. Keine Einzelpositions-/Zellanzeige.
Mehrere Personen werden mit ihren Namen benannt; mehrere Fenster einer
Person koennen verschiedene Bereiche mit getrenntem Ablauf markieren.
Nur feste Bereichskennungen im Anwesenheitskanal, keine Eingabewerte.

Die additive QuotePresenceLease-Tabelle bindet Firma, Angebot und User mit
zusammengesetzten Fremdschluesseln. Der Produktionsrouter des Angebotsdienstes
nutzt gepruefte Gateway-Identitaet, Provider-zu-internem-User-Zuordnung und
erneute aktive Rollen-/Firmenpruefung nach der User-Sperre. Bestehende
Angebotsrechte erlauben ADMIN/MANAGER/USER; GUEST bleibt gesperrt. Datenbank-
zeit, 30s Gueltigkeit, 5s Erneuerung, monotone Sequenzen, vier aktive eigene
Fenster pro Angebot und geschlossene Nonces entsprechen dem Rechnungsvertrag.
API und SQL begrenzen Bereiche auf reference/positions/conditions in editing.
Weiterverwendung, Versand, Annahme, Folgerevision und aktive Umwandlung ergeben
viewing ohne Bereich. Vorhandene Quote-Versionspruefung bleibt massgeblich.

Die erste reale Angebotsprobe wies einen ungueltigen Bereich bereits korrekt
mit PostgreSQL 23514 ab. Die neue Assertion erwartete irrtuemlich den
Invoice-aehnlichen Constraintnamen activeField_check; PostgreSQL benannte
die mehrspaltige Quote-Bedingung QuotePresenceLease_check. Nur die Erwartung
ist jetzt auf 23514 plus diesen tatsaechlichen Namen korrigiert, keine
Datenbankregel oder fachliche Frist gelockert. Ein Lint-Hinweis im extrahierten
Kern ist durch die API-Bindung innerhalb des config-abhaengigen Effekts
behoben, ohne Ausnahme oder deaktivierte Regel. Danach fokussierte Tests
und frischer Paketbau; beide Abschlusslaeufe bestanden.

Zwei echte Browserkonten sowie neues separates Windows-Programm und Browser
pruefen alle drei Bereiche, Blur, mehrere Fenster und Handybreite. Input-
Identitaet, Wert und Textauswahl bleiben bei fremdem Bereichswechsel erhalten.
Realer Ausfall entfernt die Markierungen; natuerlicher Ablauf, Rueckkehr,
Rollenentzug und bestaetigter Close mit SQL-null aktiver Sitzungen bestanden.
Ein echter konkurrierender Quote-PATCH erzeugt 409 und behaelt den eigenen
ungespeicherten Text. Vor diesem bewussten Konflikt bleibt die komplette
Quote mitsamt updatedAt und Positionen bytegleich; Preise, Mengen und Summe
bleiben auch danach unveraendert. Keine Quote-Mail angelegt/versendet.

Der gleiche Lauf wiederholt beide Male die bisherige echte Rechnungs-
Bereichsprobe gegen den gemeinsamen Kern und die acht authentifizierten
PDFs der Belegketten-Basis. Keine fachlichen Antworten gemockt. Vollstaendiger
Frontendlauf, beide Diensttests/-bauten, Typen, Lint und alle Waechter gruen;
genaue aktuelle Zahlen nur im Beta-Testgate. Drei neue Produktquellen und
zwei Frontend-Pflichtsuiten exakt zugeordnet; keine neue MD-Datei.
Neues separates Windows-Paket mit allen Rendererdateien abgeglichen;
normale Artefakte und Worker unveraendert. Handy- und native Ansichten
visuell geprueft. Nur eigene Testkonten/-datenbanken entfernt, Labor mit
Sicherungsvolume gestoppt; normale Datenbank und installierte Beta unveraendert.
Planung, Uebersichtsanwesenheit, Positionszellen, exklusive Sperren und
gemeinsame Wertbearbeitung bleiben offen. Kein gehosteter Rollout.
Nachweis: output/quote-presence-final-2026-11-04.json.
