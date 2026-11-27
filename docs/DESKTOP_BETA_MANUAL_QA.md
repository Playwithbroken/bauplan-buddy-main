# Desktop-Beta Manuelle QA

> **Historische manuelle Abnahmen und Paketbeobachtung.** Ein frueherer Lauf
> ist keine Abnahme des heutigen Quellcodes. Aktueller Einstieg:
> [Dokumentation](README.md).

<!-- bauplan:artifact-observation:v1:start -->
## Vorhandenes Installer-Artefakt: Beobachtung, keine Abnahme

- Paketversion: `0.0.2-beta.17`
- Installer: `release/Bauplan Buddy Setup 0.0.2-beta.17.exe`
- Groesse: `246865569` Bytes
- SHA256: `C8E363671BD0D450B8C8712B280B2716BA9BFC3235B5F080819254AA990267A0`
- SHA512 (Datei und beta.yml): `pza/OA6fj6ryp5BYW5vZBwwW7iaS5rViVHBq7dA7SXVvfaxcJh89nTOhlWy9A5z8/iD2nbO/tZ9p4Uw0QAHxSA==`
- Metadaten-Zeitstempel: `2026-09-30T14:30:40.083Z`
- Freigabestatus: NICHT FREIGEGEBEN.

Dieser Block belegt nur den lokalen Abgleich von Datei und Metadaten.
Der Metadaten-Zeitstempel ist kein QA-Datum. Er beweist weder eine bestandene
Installation noch die Uebereinstimmung mit dem heutigen Quellcode.
Historische Abnahmen und Checklisten unterhalb werden nicht aktualisiert.
Neue Funktionen brauchen ein eigenes isoliertes Paket und eine neue Abnahme.
<!-- bauplan:artifact-observation:v1:end -->

Einordnung vom 12.10.2026: Die folgenden Funktions- und Abnahmeberichte
beschreiben fruehere Staende, nicht eine Freigabe des oben beobachteten Pakets.
Aktuelle Quellcode-Fortschritte und offene Abnahmen: [Masterplan](MARKTREIFE_MASTERPLAN.md).

Diese Checkliste dient fuer die finale interaktive Windows-Abnahme von
`0.0.2-beta.17`. Die automatischen Gates decken Build, Typecheck, Lint,
Unit-Tests, Playwright-Beta-Smoke, Drucklayout-Persistenz,
Druckvorschau-Start, lokale Dokument-Metadaten, unpacked App-Start,
Silent-Installer, installierten App-Start, Login, echten App-Neustart,
Projektpersistenz, Backup-Export, Backup-Import, natives Update-Panel und
Bereinigung bereits ab.

## Testumgebung

- Datum:
- Tester:
- Windows-Version:
- Maschine:
- Installer:

Hinweis: Produktions- und Desktop-Builds desselben Workspaces werden
automatisch serialisiert. Meldet ein Lauf `Another build is active`, den
aktiven Qualitäts- oder Paketierungslauf beenden lassen und nicht parallel
`dist` löschen oder neu erzeugen.

Historische Referenz vom 27.08.2026, nicht der aktuelle Testinstaller:
`release/Bauplan Buddy Setup 0.0.2-beta.17.exe`

- Installer-Groesse:
  `203876625` Bytes
- Installer-SHA256:
  `D61A2D73FE51B7C5C7E2F6027B2AFC31508946D3A0454D42E955BF8FCCC44755`
- Historischer `beta.yml`-Zeitstempel:
  `2026-08-27T15:00:56.608Z` (keine aktuelle Paketabnahme)

## Vorpruefung

- [ ] Es ist keine bestehende Bauplan-Buddy-Installation vorhanden, oder sie
      wurde vor dem Test bewusst gesichert.
- [ ] `npm run quality:desktop-beta:installer` ist fuer den aktuellen
      Release-Kandidaten gruen gelaufen; Datum und Protokoll eintragen.
      Der historische Installer-Gate-Lauf vom 27.08.2026 ist kein
      Nachweis fuer ein anderes Paket.
- [ ] GitHub Actions `CI/CD Pipeline` ist fuer den Release-Kandidaten gruen.
- [ ] Installer, `.blockmap` und `beta.yml` liegen in `release/`.
- [ ] `Get-FileHash "release\Bauplan Buddy Setup 0.0.2-beta.17.exe" -Algorithm SHA256`
      stimmt mit der SHA256 im Beobachtungsblock am Dokumentanfang ueberein.
- [ ] `release\beta.yml` verweist auf den Installer im Beobachtungsblock:
      Version, Groesse, beide SHA512-Felder und Release-Date stimmen mit
      der tatsaechlichen Datei ueberein. Release-Date ist kein QA-Datum.
- [ ] Die im Installer-Gate enthaltene Release-Doku-Aktualisierung mit
      anschliessendem Abgleich ist gruen gelaufen. Bei manuellen
      Doku-/Artefakt-Aenderungen alternativ `npm run release:beta:docs`
      erneut einzeln ausfuehren.
- [ ] `npm run audit:prod` meldet 0 produktive Vulnerabilities, und
      `npm run audit:security` ist gruen. Die einzige erlaubte Ausnahme ist
      die dokumentierte React-Router-RSC-Ausnahme bis `2026-10-31`; Bauplan
      Buddy verwendet keine RSC- oder Server-Action-APIs.
- [ ] `npm run verify:desktop-release:win:unsigned` ist gruen und bestaetigt
      `NotSigned` sowie VersionInfo fuer den Installer.
- [ ] Windows-Dateieigenschaften des Installers zeigen Bauplan-Buddy-
      Metadaten: Produktname `Bauplan Buddy`, Firma `Bauplan Buddy`,
      Dateibeschreibung mit `Bauplan Buddy` und Version `0.0.2-beta.17`.
- [ ] `builder-debug.yml`, falls in `release/` vorhanden, wird nur als lokale
      Build-Diagnose behandelt und nicht verteilt oder gestaged.

Artefakt-Nachkontrolle vom 27.08.2026: Das komplette lokale Installer-Gate
wurde nach Security-Update, Capability-Schicht und deutschem
Wiederherstellungs-Polish erneut ausgefuehrt. `Get-FileHash`,
Installer-Groesse und `release\beta.yml` wurden gegen das lokale Artefakt
geprueft. `npm run release:beta:docs` bestaetigt, dass die Release-Dokus mit
den oben genannten Werten uebereinstimmen. Der lokale unsigned Build nutzt
`CSC_IDENTITY_AUTO_DISCOVERY=false`, damit keine lokalen Zertifikate gesucht
werden, waehrend die EXE-Metadaten trotzdem gesetzt bleiben und der
Beta-Installer unsigned ist.

Nachkontrolle vom 14.06.2026: `npm run quality:beta` laeuft inklusive
`changeset:beta:diff` gruen; der separate Release-Doku-Abgleich laeuft
ebenfalls gruen. Das vollstaendige Installer-Gate aktualisiert die
Doku-Artefaktwerte automatisch als letzten Schritt und prueft sie
anschliessend.

## Interaktiver Installer

- Die aktuelle Windows-Beta nutzt den expliziten NSIS-One-Click-Pfad und keinen
  assistierten mehrseitigen Installer.
- [ ] `Bauplan Buddy Setup 0.0.2-beta.17.exe` normal aus dem Explorer starten.
- [ ] Windows-SmartScreen- oder Trust-Hinweise sind fuer den unsigned
      Beta-Build nachvollziehbar.
- [ ] One-Click-Installation laeuft ohne Crash durch.
- [ ] Der Installationspfad nutzt die Bauplan-Buddy-Paketidentitaet; es wird
      kein `vite_react_shadcn_ts`-Template-Verzeichnis erstellt.
- [ ] Bauplan Buddy startet ueber Shortcut oder installierte EXE.
- [ ] Das App-Fenster oeffnet ohne Crash-Screen.

## Login Und Navigation

- [ ] Mit `admin@bauplan.de` / `admin123` anmelden.
- [ ] Nach dem Login oeffnet das Dashboard.
- [ ] Die Sidebar zeigt nur den Beta-Scope: Dashboard, Projekte, Angebote,
      Rechnungen, Kalender, Kunden, Dokumente, Einstellungen.
- [ ] Sidebar-Schalter und lokaler Betriebsmodus sind deutsch beschriftet.
- [ ] Fenstertitel, Lade-Fallback, Installationshinweis und Manifest-Metadaten
      nutzen deutsche Produkttexte wie `Bauplan Buddy - Baustellenmanagement`.
- [ ] In Login, Dashboard, Navigation, Listen, Einstellungen und
      Fehlermeldungen sind keine sichtbaren Encoding-Schaeden vorhanden.
- [ ] Der interne Ausweichpfad, falls er durch einen absichtlichen
      Wiederherstellungstest sichtbar wird, nutzt deutsche Begriffe wie
      `Desktop-Wiederherstellung`, `Abmelden` und `Versionen`.
- [ ] Dashboard, Projekte, Kunden, Angebote, Rechnungen, Kalender, Dokumente
      und Einstellungen zeigen jeweils eine nutzbare lokale Uebersicht.
- [ ] Status-Badges in Dashboard und Listen sind fuer offen, erledigt, Warnung
      und archiviert visuell unterscheidbar.

## Kern-Datenfluss

- [ ] Einen Kunden anlegen.
- [ ] Kunden bearbeiten und E-Mail, Telefon sowie Anschrift erfassen. Nach
      Reload pruefen, dass diese lokalen Kundendaten sichtbar bleiben.
- [ ] Ein Projekt anlegen und den Kunden verbinden oder referenzieren, wo es
      die Maske anbietet.
- [ ] Nach Reload pruefen, dass das Projekt den ausgewaehlten Kunden zeigt.
- [ ] In `Projektphasen und Wochenlast` ein Projekt ohne Plan auswaehlen und
      `Metallbauplan anlegen` ausfuehren. Es muessen genau zwoelf Phasen von
      Projektstart bis Abnahme entstehen.
- [ ] Eine Phase bearbeiten und Soll-/Ist-Termine, Bereich, Planstunden,
      Verantwortlichen, Status und Meilenstein pruefen.
- [ ] Das Soll-Ende eines Vorgaengers nach hinten verschieben. Abhaengige
      Folgephasen muessen ihre Dauer behalten und nach dem Vorgaenger beginnen.
- [ ] Gantt und Wochenlast oeffnen. Die Wochenlast muss konkrete Stunden fuer
      Konstruktion, Werkstatt und Montage zeigen und nach der Terminverschiebung
      neu berechnet sein.
- [ ] App neu laden. Phasen, Verantwortlicher, Status, Termine, Stunden und
      Meilensteine muessen erhalten bleiben; ein zweiter Initialisierungsbutton
      darf fuer dieses Projekt nicht erscheinen.
- [ ] Unter `Mitarbeiterkapazitaet` je einen Mitarbeiter fuer Konstruktion,
      Werkstatt und Montage mit Qualifikationen und Wochenstunden anlegen.
- [ ] Einen Teilzeitwert und einen planbaren Anteil zwischen 80 und 85 Prozent
      speichern. Werte ausserhalb dieses Bereichs duerfen nicht uebernommen
      werden.
- [ ] Urlaub oder Krankheit fuer einen Mitarbeiter sowie einen Feiertag oder
      Betriebsurlaub fuer einen Bereich erfassen. Netto- und planbare Stunden
      muessen in den betroffenen Kalenderwochen sinken.
- [ ] Zeitlich begrenzte Zusatzkapazitaet erfassen. Sie muss separat sichtbar
      sein und Netto-/Planstunden erhoehen.
- [ ] Wochen mit Projektbedarf oberhalb der planbaren Bereichskapazitaet
      muessen als Engpass mit negativem Saldo erscheinen. Projektbedarf in
      einem Bereich ohne Mitarbeiter muss ebenfalls als Engpass erscheinen.
- [ ] App neu laden. Mitarbeiter, Abwesenheiten, Zusatzzeiten und berechnete
      Engpaesse muessen erhalten bleiben.
- [ ] Unter `Risiken und Puffer` Phasen-, Liefer-, Projekt- und
      Kapazitaetspuffer sowie die separate Managementreserve speichern.
- [ ] Eine Risikovorlage mit Kategorie, Stufe und Standardauswirkung anlegen
      und daraus ein Projektrisiko erzeugen.
- [ ] Pruefen, dass ein Projektrisiko ohne Grund, Gegenmassnahme oder
      Verantwortlichen nicht gespeichert werden kann.
- [ ] Ein Wetter- und ein Fremdleistungsrisiko erfassen. Vor Auswahl einer
      betroffenen Projektphase muss `Risiko erfassen` gesperrt bleiben.
- [ ] Eine Phase blockieren oder einen Ist-Termin hinter den Soll-Termin
      setzen. Die Phase darf erst mit Verzoegerungsgrund, Gegenmassnahme und
      Massnahmenverantwortlichem gespeichert werden.
- [ ] Risikoauswirkungen groesser als die operativen Puffer erfassen. Die
      Anzeige muss den konkreten Pufferverbrauch, die separate
      Managementreserve und gegebenenfalls `Endtermin gefaehrdet` erklaeren.
- [ ] Risiko erledigen und App neu laden. Status, Katalog, Projektpuffer und
      Warnungszustand muessen konsistent erhalten bleiben.
- [ ] Projekttitel, Beschreibung und Betrag bearbeiten. Ein ungueltiger Betrag
      zeigt eine Validierung; `123.456,00` wird als `123.456 EUR` gespeichert.
- [ ] Das ungueltige Betragsfeld ist fuer Assistenztechnik oder Browser-
      Accessibility-Pruefung als ungueltig erkennbar.
- [ ] Projektliste filtern und pruefen, dass das bearbeitete Projekt auffindbar
      bleibt.
- [ ] Gefilterte Listen zeigen eine sichtbare Trefferzahl und koennen mit
      `Filter loeschen` zurueckgesetzt werden.
- [ ] Statusfilter pruefen; `Filter loeschen` setzt Text- und Statusfilter
      gemeinsam zurueck.
- [ ] Nach Name und Status sortieren; der gewaehlte Sortiermodus bleibt
      sichtbar.
- [ ] Ein Angebot anlegen und den Status aendern.
- [ ] Unter `Angebot aus LV vorbereiten` eine GAEB-DA-XML-Datei als `.x83`
      auswaehlen. Projekt/LV, Ordnungszahlen, Kurztexte, Mengen, Einheiten und
      vorhandene LV-Preise muessen vor dem Anlegen sichtbar und korrigierbar
      sein.
- [ ] Eine binaere oder beschaedigte GAEB-Datei auswaehlen. Die App muss das
      Format verstaendlich ablehnen und darf keine geratenen Positionen anlegen.
- [ ] Eine CSV- und eine XLSX-LV-Tabelle mit den Spalten OZ, Kurztext, Langtext,
      Menge, ME, EP, GB und Positionsart importieren. Werte und Bedarfspositionen
      muessen in der normalen LV-Prueftabelle erscheinen.
- [ ] Eine fachfremde Tabelle ohne OZ-/LV-Kopfzeile importieren. Die App muss
      das fehlende Mapping melden und darf keine Positionen raten.
- [ ] Beim Tabellenprofil `Goldbeck-Tabellen-LV` eine Datei mit OZ-Nummer,
      Kurzbeschreibung, Ausschreibungsmenge, ME, Angebots-EP und Angebots-GB
      importieren. Profilname, Werte und Preise muessen im Pruefflow stimmen.
- [ ] Dieselbe Datei bewusst mit `MBN-Tabellen-LV` importieren. Die App muss
      die Profilabweichung melden, den vorherigen LV-Text leeren und `LV
pruefen` sperren.
- [ ] `Automatisch erkennen` mit Standard-, Goldbeck- und MBN-Beispieldateien
      pruefen. Ein Profil darf nur bei einer kontrollierten Kopfzeile gewaehlt
      werden.
- [ ] Unter `Eigene Tabellenprofile` ein Profil mit Name, Auftraggeber und
      eigenen Spaltennamen fuer OZ, Kurztext, Menge, Einheit und EP anlegen.
      Ohne OZ sowie Kurztext oder Menge muss Speichern gesperrt bleiben.
- [ ] Das eigene Profil umbenennen, mit Enter speichern und nach Reload im
      Profil-Selektor wiederfinden. Eine passende XLSX-Datei muss damit in den
      normalen LV-Pruefflow gelangen.
- [ ] Das eigene Profil nach Bestaetigung loeschen. War es ausgewaehlt, muss
      der Selektor auf `Automatisch erkennen` zurueckfallen. Eingebaute Profile
      duerfen nicht loeschbar sein.
- [ ] Backup exportieren, eigene Profile loeschen und Backup wiederherstellen.
      Die Profile muessen ohne LV-Inhalte oder Preisduplikate wieder vorhanden
      sein.
- [ ] Ein LV mit normalen, ungeprueften und Bedarfspositionen pruefen. Nach OZ,
      Kurztext, Langtext und Einheit suchen und die Arbeitsfilter `Ohne
Kalkulation`, `Mit Pruefhinweis`, `Bedarfspositionen` und `Kalkuliert`
      kontrollieren. Trefferzahl, leerer Zustand und `Filter zuruecksetzen`
      muessen stimmen, ohne Positionsdaten zu veraendern.
- [ ] Mehrere sichtbare LV-Positionen auswaehlen und eine lokale
      Kalkulationsvorlage anwenden. Abbruch der Sicherheitsabfrage darf nichts
      aendern. Nach Bestaetigung muessen nur Positionen mit gleicher Einheit
      und Positionsart Werte erhalten; inkompatible Positionen werden gemeldet.
- [ ] Nach Einzel- und Massenveraenderungen an Kalkulationswerten pruefen, dass
      LV-Export, Angebotsanlage und Vorlagenspeicherung bis `Aenderungen
pruefen` gesperrt bleiben. Die neue Entwurfssumme muss danach
      reproduzierbar stimmen.
- [ ] Bei einer LV-Position mit Einheit `m` den Bereich `Planmenge pruefen`
      oeffnen. Planname, Plannummer, Revision, Seite und eine abweichende
      Planmenge erfassen. Vor der ausdruecklichen Bestaetigung muss `Pruefung
erforderlich` sichtbar bleiben; danach muessen absolute und prozentuale
      Abweichung stimmen.
- [ ] Bei bestaetigter Abweichung muss `Planmenge weicht ab` mit
      `Planmenge ins LV uebernehmen` erscheinen. Erst nach Klick darf die
      Planmenge in das LV-Mengenfeld geschrieben werden. Unbestaetigte
      Planmengen duerfen diesen Button nicht freigeben.
- [ ] Zwei bestaetigte Belege derselben Position als `Teilmenge aus diesem
  Planbereich` erfassen, z. B. Haus A-D und Haus E-H. Nur diese Teilmengen
      duerfen addiert werden; Summe und Abweichung muessen reproduzierbar
      stimmen und nach Reload erhalten bleiben.
- [ ] Fuer die Teilmengen `Haus A-D, Haus E-H` als erwartete Planbereiche
      erfassen. Nach der ersten Bestaetigung muss `Haus E-H` unter `Offen`
      erscheinen und die Mengenuebernahme gesperrt sein. Erst nach dem zweiten
      eindeutigen Beleg darf `Planumfang vollstaendig` erscheinen.
- [ ] Auf derselben PDF-Seite `Weitere Teilmessung` ausfuehren. PDF,
      Planstand und Kalibrierung muessen wiederverwendet werden, vorhandene
      Messpunkte duerfen im neuen Bereich aber nicht erscheinen. Nach der
      Bestaetigung muessen beide Bereichsbelege mit unterschiedlichen IDs
      erhalten bleiben und gemeinsam genau einmal summiert werden.
- [ ] Einen Teilbereich ohne Namen, denselben Bereich zweimal und einen nicht
      erwarteten Bereich bestaetigen. Die App muss den jeweiligen Konflikt
      anzeigen und darf keine Planmenge freigeben.
- [ ] Zwei Belege derselben Position als `Gesamtmenge der LV-Position`
      bestaetigen. Die App muss `Doppelte Gesamtmenge pruefen` anzeigen, darf
      die Werte nicht addieren und darf keine Uebernahme ins LV anbieten.
- [ ] Eine bestaetigte Gesamtmenge mit einer bestaetigten Teilmenge mischen.
      Die App muss `Mengenart pruefen` anzeigen und die Mengenfreigabe
      blockieren, bis die Mengenarten eindeutig korrigiert wurden.
- [ ] Eine Planmenge ohne Revision erfassen. Die Bestaetigung muss gesperrt
      bleiben. Bei einer pauschalen LV-Einheit wie `psch` muss die App erklaeren,
      dass diese Menge nicht direkt aus dem Plan gemessen wird, statt eine
      Einheit zu raten.
- [ ] Einen neuen Planstand simulieren und pruefen, dass ein Beleg der alten
      Revision nicht als aktuelle Planmenge freigegeben wird. Den Revisionsfall
      zusaetzlich ueber den Unit-Test `src/domain/tenderPlanQuantity.test.ts`
      abnehmen, bis die sichtbare Revisionshistorie umgesetzt ist.
- [ ] Bei einer Position mit Einheit `m` `Im Plan-PDF messen` oeffnen, ein
      lokales mehrseitiges PDF auswaehlen und die Seitensteuerung pruefen. Eine
      bekannte Referenzstrecke mit zwei Punkten und Meterwert kalibrieren;
      `Laenge messen` muss vorher gesperrt und danach bedienbar sein.
- [ ] Bei einem textbasierten Plan-PDF mit expliziter Mengenangabe wie
      `Gesamtlaenge: 10 m` muss `Textvorschlaege aus PDF` erscheinen. Der
      Button `Textvorschlag als Messwert uebernehmen` darf nur den Messwert im
      Dialog setzen; die LV-Zeile muss weiterhin Revision und Bestaetigung
      verlangen.
- [ ] Auf derselben Seite `Bildtext erkennen` starten. Fortschritt muss sichtbar
      sein und `OCR-Vorschlaege aus Planbild` muss die passende Menge anbieten.
      Im Netzwerkprotokoll duerfen keine Anfragen an jsDelivr oder Project
      Naptha erscheinen. `OCR-Vorschlag als Messwert uebernehmen` muss im
      Nachweis `lokale OCR aus Planbild` speichern.
- [ ] Das Werkzeug `OCR-Bereich` waehlen und einen Rahmen um eine Mengenangabe
      ziehen. Nur dieser Ausschnitt darf erkannt werden; der Vorschlag muss eine
      sichtbare Sicherheit zeigen und der Nachweis `markierter OCR-Ausschnitt`
      enthalten. `OCR-Bereich loeschen` muss wieder die ganze Seite aktivieren.
- [ ] Einen seitlich eingescannten Plan mit 90, 180 und 270 Grad pruefen. Die
      gewaehlte `OCR-Ausrichtung` muss im gespeicherten Nachweis stehen.
- [ ] Einen OCR-Lauf sofort ueber `OCR abbrechen` stoppen. Die Meldung
      `OCR wurde abgebrochen` muss erscheinen und es darf kein spaetes Ergebnis
      sichtbar werden. Direkt danach muss ein neuer erfolgreicher Lauf moeglich
      sein.
- [ ] Einen Scan ohne passende Mengenangabe pruefen. Die UI muss verstaendlich
      `keine passende Menge erkannt` melden und darf keinen Messwert setzen.
- [ ] Einen Plan mit mehreren Mengen derselben Einheit pruefen. Ein Treffer mit
      Bauteilbegriffen aus Titel/Langtext der LV-Position muss zuerst stehen und
      `Positionsbezug: Stark` oder `Teilweise` anzeigen. Ein fachlich fremder
      Treffer muss `Kein eindeutiger Positionsbezug` anzeigen und darf nicht
      automatisch uebernommen werden.
- [ ] Eine LV-Position `Gelaender aus Edelstahl` gegen einen Plantreffer
      `Umwehrung Edelstahl` pruefen. Der kontrollierte Gleichbegriff muss einen
      starken Positionsbezug erzeugen. `Gelaender Absturzsicherung` gegen nur
      `Umwehrung` darf wegen derselben Bauteilgruppe nur `Teilweise` ergeben.
- [ ] Zwei unterschiedliche Planmengen mit gleich starkem Positionsbezug
      anbieten. Die UI muss `Mehrere fachlich starke Treffer` melden und darf
      keinen davon automatisch uebernehmen. Nach manueller Auswahl muss der
      gespeicherte Nachweis den sichtbaren `Positionsbezug` enthalten.
- [ ] Nach Uebernahme eines Textvorschlags ohne Bestaetigung pruefen, dass der
      lokale Planbeleg im Workspace `method: ocr`, `review: proposed` und die
      erkannte Konfidenz enthaelt. Er darf nicht als bestaetigte Planmenge in
      die Freigabe eingehen.
- [ ] In der LV-Zelle muss derselbe Beleg sichtbar als
      `Text-/OCR-Vorschlag` und `Vorschlag, nicht geprueft` gekennzeichnet
      sein. Nach ausdruecklicher Bestaetigung muss der Status auf `Geprueft`
      wechseln.
- [ ] Wenn nach einem OCR-/Textvorschlag eine manuelle Messung fuer dieselbe
      Position bestaetigt wird, muss die manuelle Messung als Hauptbeleg
      erscheinen. Der OCR-/Textvorschlag muss unter `Weitere Planbelege`
      sichtbar bleiben und weiter als `Vorschlag, nicht geprueft` markiert sein.
- [ ] Den OCR-/Textvorschlag ueber die Icon-Aktion verwerfen und die
      Sicherheitsabfrage bestaetigen. Der Beleg muss als `Verworfen` sichtbar
      bleiben und im Workspace `review: rejected` tragen; die bestaetigte
      manuelle Messung und ihre Planmenge duerfen sich nicht veraendern.
- [ ] Eine Strecke mit mindestens zwei Punkten nachzeichnen und den Messwert
      uebernehmen. Planname, Plannummer, Revision, Seite, Menge und Dateibeleg
      muessen in der LV-Zeile erscheinen. Abbruch darf vorhandene Werte nicht
      ueberschreiben.
- [ ] Ein textbasiertes PDF mit einer geraden Vektorlinie oeffnen, eine bekannte
      Referenzstrecke kalibrieren und `Gerade Vektorpfade aus Plan` pruefen. Ein
      Pfad darf erst nach Klick auf `Vektorpfad uebernehmen` als blaue Messlinie
      erscheinen und muss als `method: vector` mit `review: proposed` gespeichert
      werden, bis die normale Bestaetigung erfolgt.
- [ ] Kalibrier- und Laengenmesspunkte innerhalb von etwa 12 Pixeln neben einen
      erkannten Vektorendpunkt setzen. Der Punkt muss exakt einrasten; ein weiter
      entfernter Klick darf nicht verschoben werden. Kurven und geschlossene
      Konturen duerfen nicht als gerader Laengenvorschlag erscheinen.
- [ ] Eine `m2`-Position mit einer geschlossenen rechteckigen PDF-Vektorkontur
      pruefen. Nach Kalibrierung muss `Geschlossene Vektorflaechen aus Plan`
      erscheinen. Die bewusste Uebernahme muss Flaeche und vier Eckpunkte als
      `method: vector` speichern; offene Linien, Kurven und selbstschneidende
      Konturen duerfen keinen Flaechenvorschlag erzeugen.
- [ ] Eine `St`-Position mit zwei gleich ausgerichteten, einem um 37 Grad
      gedrehten identischen Vektorsymbol und einer abweichenden Kontur pruefen.
      `Wiederholte Vektorsymbole aus Plan` muss genau drei Vorkommen anbieten.
      Erst `Symbolgruppe uebernehmen` darf
      drei Mittelpunktmarken setzen. Vorkommen 2 abwaehlen: Anzeige und Menge
      muessen auf zwei wechseln. Vorkommen wieder anwaehlen und speichern; der
      Beleg muss `method: vector`, drei Messpunkte und `3 von 3 Vorkommen
  ausgewaehlt` enthalten. Die abweichende Kontur darf nicht mitgezaehlt
      werden.
- [ ] Planstand und Messung bestaetigen, App neu laden und dasselbe LV erneut
      importieren. Planname, Revision, Seite, Menge und Bestaetigungsstatus
      muessen an derselben Ordnungszahl wieder erscheinen; im lokalen Workspace
      darf nur ein aktueller Pruefdatensatz fuer denselben Beleg liegen.
- [ ] Den Plan-PDF-Flow in der Electron-App ausfuehren und unter `Dokumente`
      pruefen, dass der Beleg als importierter Plan mit Plannummer und Revision
      erscheint. Dieselbe PDF erneut verwenden; es darf kein zweiter
      Dokumenteintrag mit abweichender ID entstehen.
- [ ] Nach Reload `Gespeicherte Planmessung bearbeiten` oeffnen. Die lokale
      PDF muss automatisch erscheinen; Revision, Kalibrierstrecke und alle
      Messpunkte muessen sichtbar sein. Einen Punkt ergaenzen, Messwert
      uebernehmen und erneut bestaetigen. Es darf weiterhin nur eine
      Dokument-ID und ein aktueller Beleg fuer diese Position vorhanden sein.
- [ ] In der Planansicht Zoom +/-, Prozentanzeige und `Einpassen` pruefen.
      Die sichtbare PDF muss skaliert werden, der bereits berechnete Messwert
      darf sich dadurch nicht veraendern.
- [ ] Das Werkzeug `Verschieben` aktivieren, die Planflaeche ziehen und einmal
      klicken. Dadurch duerfen keine zusaetzlichen Messpunkte entstehen. Erst
      nach Rueckwechsel auf `Messen` darf ein Klick wieder einen Punkt setzen.
- [ ] Eine Messung speichern und erneut oeffnen. Der gespeicherte
      Arbeitsbereich muss als Markierung sichtbar sein und darf den Messwert
      nicht veraendern.
- [ ] Eine zweite LV-Position mit derselben Plan-PDF, Revision und Seite
      oeffnen. Die vorhandene Referenzstrecke muss automatisch uebernommen
      werden; neue Messpunkte duerfen nur fuer diese zweite Position entstehen.
- [ ] Fuer dieselbe LV-Position eine neue Planrevision mit neuer Plan-PDF
      speichern. Der alte Beleg muss als alter Planstand sichtbar bleiben und
      darf nicht mehr in die aktuelle Planmenge eingerechnet werden.
- [ ] Im Browser oder nach fehlender lokaler Datei eine andere PDF manuell
      auswaehlen. Gespeicherte Messpunkte duerfen nicht auf die abweichende
      Datei uebertragen werden; bei derselben PDF duerfen sie wieder erscheinen.
- [ ] Dieselbe Sichtpruefung fuer eine `m2`-Position mit mindestens drei
      Flaechenpunkten und eine `St`-Position mit mehreren Einzelmarkierungen
      ausfuehren. Ein sich selbst schneidendes Flaechenpolygon darf keinen
      uebernehmbaren Messwert erzeugen.
- [ ] Ein geprueftes LV als JSON- und CSV-Pruefdatei exportieren. Dateiname,
      Projekt-/LV-Kontext, Positionen, Quellenpreise, Kalkulationswerte,
      Summen und Pruefhinweise muessen nachvollziehbar enthalten sein.
- [ ] Eine Position nach der Pruefung aendern. Beide LV-Exportaktionen und das
      Anlegen des Angebots muessen bis `Aenderungen pruefen` gesperrt bleiben.
- [ ] Material, Lohn und Zuschlaege fuer eine LV-Position erfassen und
      `Kalkulation als Vorlage speichern` ausfuehren. Den Materialwert aendern
      und erneut speichern; im lokalen Store darf nur eine aktualisierte
      Vorlage fuer diese Leistungsart vorhanden sein.
- [ ] Nach Reload ein aehnliches LV pruefen. Die lokale Vorlage muss mit
      Quelle, Konfidenz und Score erscheinen und darf erst durch
      `Vorschlag uebernehmen` in die Kalkulation gelangen.
- [ ] Dieselbe Leistungsbezeichnung mit abweichender Einheit oder Positionsart
      pruefen; es darf kein Erfahrungswert erscheinen. Zwei fachlich fremde
      Positionen mit nur `liefern und montieren` sowie gleicher Einheit duerfen
      ebenfalls keinen Vorschlag erzeugen.
- [ ] Erfahrungswerte mit Preisstand bis 180, zwischen 181 und 365 sowie ueber
      365 Tagen pruefen. Die UI muss `aktuell`, `pruefen` bzw. `veraltet`
      inklusive Alter anzeigen; ein veralteter Wert darf keine hohe oder
      mittlere Konfidenz erhalten und nie automatisch uebernommen werden.
- [ ] Drei vergleichbare Erfahrungswerte mit zwei nahen und einem mindestens
      35 Prozent abweichenden Einheitspreis pruefen. Median, Quellenanzahl und
      `Preisausreisser` muessen sichtbar sein; der Ausreisser braucht niedrige
      Konfidenz. Mit nur einer oder zwei Quellen muss die fehlende belastbare
      Preisbandbreite gemeldet werden.
- [ ] In `Kalkulationsvorlagen` Name, Gewerk und Kostenwerte bearbeiten. Mit
      Enter speichern und mit Escape abbrechen; nach Reload muessen
      gespeicherte Aenderungen erhalten bleiben.
- [ ] Vorlagen nach Name, Gewerk, Leistung und Einheit suchen. Eine Vorlage
      erst nach sichtbarer Bestaetigung loeschen und den leeren Zustand
      pruefen.
- [ ] Angebot bearbeiten und Angebotsgueltigkeit, Zahlungsziel nach Rechnung
      sowie Angebotsrabatt erfassen.
- [ ] Angebotspositionen im Format
      `Beschreibung; Menge; Einzelpreis; Einheit` erfassen. Die App berechnet
      daraus den Nettobetrag, zeigt die Positionen in der Liste und nutzt sie
      fuer Rabatt, Export und PDF.
- [ ] Angebotsgueltigkeit vor Angebotsdatum speichern. Die App muss den
      Speichervorgang mit konkreter Meldung blockieren.
- [ ] Pruefen, dass Rabattbetrag und Angebot nach Rabatt sichtbar sind, ohne
      den urspruenglichen Angebotsbetrag still zu ueberschreiben.
- [ ] Angebot mit Kunde und Projekt verbinden; beide Bezuege bleiben nach
      Reload erhalten.
- [ ] Angebot auf `Angenommen` setzen und `Rechnung anlegen` ausfuehren.
      Pruefen, dass eine lokale Entwurfsrechnung mit Kunde, Projekt,
      Zahlungsziel, Betrag nach Rabatt und Angebotsreferenz entsteht.
- [ ] Pruefen, dass die erzeugte Rechnung in Dashboard und Rechnungsliste den
      Bruttobetrag zeigt, waehrend Export, PDF und Druckansicht Netto,
      Umsatzsteuer und Brutto getrennt ausweisen.
- [ ] Pruefen, dass die aus dem Angebot erzeugte Rechnung bekannte Daten
      vorbefuellt, aber unbekannte Pflichtangaben wie Steuernummer/USt-IdNr.
      weiter als unvollstaendig meldet. Wenn beim Kunden eine Anschrift
      gepflegt ist, muss sie als Empfaengeranschrift uebernommen werden.
- [ ] Pruefen, dass fuer dasselbe angenommene Angebot nicht mehrfach eine
      Rechnung ueber denselben sichtbaren Button erzeugt wird.
- [ ] Wiederhergestellte oder importierte angenommene Angebote mit ungueltigem
      Rabatt oder Zahlungsziel pruefen. Die Angebotsansicht muss
      `Konditionen pruefen` zeigen und darf die ungueltigen Werte nicht als
      normale Konditionen darstellen. Die erzeugte Rechnung darf keinen
      negativen Betrag und kein ungueltiges Zahlungsziel uebernehmen. Der
      Angebotsexport muss `requiredConditionsComplete: false` und
      `complianceStatus.conditionsComplete: false` enthalten.
- [ ] Angebotsliste nach dem verknuepften Projektnamen filtern und das Angebot
      ueber seinen Kontext finden.
- [ ] Verknuepftes Projekt loeschen und pruefen, dass das Angebot keine kaputte
      Projektzuordnung zeigt.
- [ ] Verknuepften Kunden loeschen und pruefen, dass Projekt-/Angebotsbezuege
      bereinigt werden.
- [ ] Angebots-Exportdatei exportieren.
- [ ] Pruefen, dass die Angebots-Exportdatei Kunde/Projekt-Kontext
      enthaelt.
- [ ] Pruefen, dass die Angebots-Exportdatei `quoteDetails` mit
      `quoteValidUntil`, `paymentTermsDays`, `discountPercent`,
      `discountAmount`, `amountAfterDiscount`, `conditionWarnings` und
      `requiredConditionsComplete` enthaelt.
- [ ] Pruefen, dass `quoteDetails.quote.lineItems` Beschreibung, Menge,
      Einheit, Einzelpreis, Zeilensumme, Netto-Summe und Quelle enthaelt.
- [ ] Angebots-Druckansicht oeffnen und Logo, Briefkopf/Brieffuss sowie
      Kunde/Projekt-Kontext pruefen.
- [ ] Angebots-PDF herunterladen und Dateiname, Briefkopf, Positionen,
      Konditionen, Kunde/Projekt-Kontext sowie Seitenfuss pruefen.
- [ ] Je ein Angebot und eine Rechnung mit Logo als PDF herunterladen. Die
      Logo-Positionen `Neben dem Briefkopf` und `Über dem Briefkopf` prüfen;
      Logo und Briefkopf dürfen sich in keiner Variante überlagern.
- [ ] `Angebotspipeline` oeffnen und `Serveruebernahme pruefen` ausfuehren.
      Die Vorschau darf lokale Daten nicht veraendern; mehrdeutige Treffer und
      vorhandene Serverwerte muessen gesperrt bleiben.
- [ ] Ein Angebot in der Pipeline auf `Auftrag erhalten` setzen und
      `Als Projekt uebernehmen` oeffnen. Projektnummer, Kunde, Auftragswert,
      Ausfuehrungszeitraum, Kapazitaet und Positionsanzahl in der Vorschau
      pruefen.
- [ ] Die Projektuebernahme bestaetigen. Das neue Projekt muss Angebotswert,
      Kunde, Termine, Bereichsstunden und einen Snapshot der
      Angebotspositionen enthalten; das Angebot bleibt in der Pipeline
      sichtbar.
- [ ] App neu laden und pruefen, dass `Projekt oeffnen` statt einer zweiten
      Uebernahmeaktion erscheint. Fuer dieselbe Angebots-ID darf nur ein
      Projekt vorhanden sein.
- [ ] Einen eindeutigen Fingerprint-Vorschlag bewusst bestaetigen, App neu
      laden und pruefen, dass die manuelle Zuordnung erhalten bleibt und vom
      Server erneut als eindeutige ID-Zuordnung bewertet wird.
- [ ] `Anonymisierte Abnahmedatei` herunterladen und pruefen, dass keine echten
      Namen, IDs, Freitexte, Betraege oder Originaltermine enthalten sind.
- [ ] Die Abnahmedatei ausserhalb des Repositories mit dem in `backend/README.md`
      dokumentierten Wegwerfcluster-Befehl testen. Das Abgleichprotokoll darf
      nur synthetische IDs und Ergebnisse enthalten; ein blockierter oder
      fehlgeschlagener Datensatz muss den Lauf fehlschlagen lassen.
- [ ] Mit `VITE_QUOTE_PIPELINE_ROLLOUT_MODE=shadow` den schreibgeschuetzten
      Server-Schattenabgleich aktivieren. Die Anzeige muss Uebereinstimmungen,
      Abweichungen, fehlende Zuordnungen, serverexklusive Angebote und den
      Einstellungsvergleich ausweisen.
- [ ] Im Schattenmodus das Backend stoppen und die Pipeline neu laden. Die
      lokale Pipeline muss weiter bedienbar bleiben und die Warnung muss
      ausdruecklich bestaetigen, dass keine Serverdaten geschrieben wurden.
- [ ] Nach vollstaendiger Migration
      `VITE_QUOTE_PIPELINE_ROLLOUT_MODE=server` sowie
      `VITE_QUOTE_PIPELINE_SERVER_PILOT_IDS=<aktuelle-benutzer-id>` setzen.
      Die Pipeline muss den gemeinsamen Serverstand anzeigen und `Gemeinsame
  Serverdaten aktiv` melden.
- [ ] Die aktuelle Benutzer-ID aus
      `VITE_QUOTE_PIPELINE_SERVER_PILOT_IDS` entfernen. Nach einem Neustart
      muss `Serverpilot nicht freigegeben` erscheinen, die Pipeline lokal
      bedienbar bleiben und es darf keine Pipeline-Serverabfrage stattfinden.
- [ ] Status, Kalkulator, Termine, Wahrscheinlichkeit, Bereichsstunden,
      Konkurrenz, Absagegrund, Notizen und Kapazitaetseinstellungen aendern.
      Nach Reload muessen die Werte vom Server identisch zurueckkehren.
- [ ] Zwei schnelle Folgeeingaben in demselben Freitextfeld ausfuehren. Beide
      Schreibvorgaenge muessen nacheinander mit dem jeweils aktuellen
      Aenderungsstand gespeichert werden; es darf kein selbst erzeugter
      Konflikt entstehen.
- [ ] `Technische Pilotdiagnose` oeffnen. Ladeerfolg beziehungsweise
      Ladefehler, letzte Ladezeit, Angebotsschreiben, Einstellungen und
      Konflikte muessen als technische Summen erscheinen.
- [ ] Vor 5 Lade- und 10 Schreibvorgaengen muss die Pilotbewertung
      `Datenbasis noch unzureichend` anzeigen. Eine saubere ausreichende Probe
      muss `Go` ergeben.
- [ ] Einen erhoehten Diagnosewert mit einer synthetischen Testprobe
      nachstellen. `Beobachten` beziehungsweise `No-Go` muss den konkreten
      Grund nennen; bei `No-Go` muss die Oberflaeche empfehlen, den Pilot nicht
      auszuweiten.
- [ ] `Diagnoseprotokoll herunterladen` ausfuehren. Das JSON muss
      `schemaVersion: 1`, die aktuelle Go/No-Go-Bewertung,
      Datenschutzhinweise und maximal 20 bekannte
      technische Ereignisse enthalten. Benutzer-ID, Angebotsnummer, Kunde und
      bearbeitete Freitexte duerfen nicht enthalten sein.
- [ ] `Diagnose zuruecksetzen` ausfuehren. Alle Zaehler und Ereignisse muessen
      lokal geleert sein, ohne Pipelinewerte oder Serverdaten zu veraendern.
- [ ] `Pilotzeitraum und Freigaben` oeffnen, einen gueltigen Start- und
      Endtermin speichern und pruefen, dass Status und Protokollrevision
      aktualisiert werden. Ein Endtermin vor dem Start muss abgewiesen werden.
- [ ] Eine Entscheidung mit verantwortlicher Person festhalten. Version,
      Zeitpunkt, Entscheidung, damalige automatische Bewertung und Datenbasis
      muessen in der Historie erscheinen; eine zweite Entscheidung darf die
      erste nicht ersetzen.
- [ ] `Freigabeprotokoll herunterladen` ausfuehren. Der JSON-Export muss den
      Verantwortlichen deklarieren, darf aber keine Angebots-, Kunden- oder
      Freitextdaten enthalten. Zeitraum und Entscheidung duerfen den
      technischen Rollout-Schalter nicht automatisch veraendern.
- [ ] Dieselbe Pipeline mit einem zweiten Pilot-Client desselben Mandanten
      oeffnen. Zeitraum und Entscheidungshistorie muessen zentral identisch
      erscheinen.
- [ ] Auf beiden Clients denselben Protokollstand bearbeiten. Nur der erste
      Write darf erfolgreich sein; der zweite muss als Versionskonflikt
      gesperrt werden und ein bewusstes Neuladen anbieten.
- [ ] Mit der Rolle `USER` das Protokoll oeffnen. Die zentrale Historie muss
      lesbar, Zeitraum- und Entscheidungsaktionen muessen deaktiviert sein.
- [ ] Bei leerem Serverprotokoll einen lokalen Altstand einspielen. Er muss als
      `zentrale Uebernahme erforderlich` erhalten und schreibgeschuetzt bleiben;
      er darf weder automatisch hochgeladen noch vom leeren Serverstand
      ueberschrieben werden.
- [ ] Als `ADMIN` oder `MANAGER` `Zentrale Uebernahme pruefen` ausfuehren. Die
      Vorschau muss Quellrevision, Zeitraumrevision, Zeitraum und Anzahl der
      Entscheidungen zeigen; ein erneutes Lesen des Servers muss weiterhin
      einen leeren Stand liefern.
- [ ] Die explizite Bestaetigung aktivieren und den Altstand zentral
      uebernehmen. Revisionen, Zeitpunkte und Reihenfolge der Entscheidungen
      muessen erhalten bleiben. Eine zweite oder parallele Uebernahme muss mit
      HTTP 409 abgewiesen werden.
- [ ] Den SHA-256-Wert der Vorschau mit dem anschliessend angezeigten zentralen
      Importbeleg vergleichen. Beide Werte muessen identisch sein; Beleg-ID,
      Quellrevisionen, Entscheidungsanzahl und Importzeit muessen nach Reload
      erhalten bleiben.
- [ ] `Importbeleg herunterladen` ausfuehren. Der JSON-Beleg muss Hashverfahren
      und Kanonisierungsstand enthalten, darf aber keine Benutzer-ID, Angebots-,
      Kunden- oder Freitextdaten ausgeben.
- [ ] Vor der bestaetigten Uebernahme den lokalen App-Speicher absichtlich
      unbeschreibbar machen. Der Commit muss vor jeder Servermutation abbrechen,
      weil die getrennte Sicherheitskopie nicht angelegt werden konnte.
- [ ] Beim Commit die Antwort nach erfolgreicher Servermutation unterbrechen.
      Nach erneutem Laden muss die App den zentralen Beleg mit der ausstehenden
      lokalen Quelle versoehnen, den Altstand als verifiziert archivieren und
      erst dann den zentral synchronisierten Zustand anzeigen.
- [ ] In einem Teststand den Hash des zentral gelesenen Belegs gegenueber der
      ausstehenden Quelle veraendern. `Integritaetsabweichung` muss erscheinen,
      der lokale Altstand erhalten bleiben und alle Governance-Schreibaktionen
      muessen gesperrt sein.
- [ ] Als `MANAGER` eine aktuelle Go-Entscheidung speichern. Die zentrale
      Rollout-Freigabe muss sichtbar, Aktivieren und Entziehen muessen aber
      deaktiviert beziehungsweise serverseitig mit HTTP 403 verboten sein.
- [ ] Als `ADMIN` bei aktivem Pilotzeitraum und aktuellem fachlichem sowie
      technischem `Go` die gesonderte Bestaetigung aktivieren und freigeben.
      Protokollrevision und append-only Freigabehistorie muessen steigen; der
      Deployment-Schalter darf sich nicht automatisch aendern.
- [ ] Zwei Admin-Clients mit derselben Revision gleichzeitig aktivieren lassen.
      Genau ein Write muss erfolgreich sein, der andere muss HTTP 409 erhalten.
- [ ] Nach aktiver Freigabe eine neue Entscheidung, insbesondere `No-Go`,
      speichern. Die Freigabe muss in derselben Antwort entzogen sein und die
      Historie `decision recorded` als Grund zeigen.
- [ ] Erneut freigeben, danach Zeitraum veraendern und separat den expliziten
      Entzug pruefen. Zeitraumwechsel und manueller Entzug muessen jeweils als
      eigene unveraenderte Historienversion erscheinen.
- [ ] Dieselbe Uebernahme als `USER` versuchen. Vorschau und Import muessen
      deaktiviert beziehungsweise serverseitig verboten sein.
- [ ] Einen Export vor der Vorschau manipulieren, zum Beispiel eine unbekannte
      Entscheidung, doppelte Versionsnummer oder zusaetzliche Mandanten-ID.
      Vorschau und Import muessen geschlossen und ohne Teilwrite abbrechen.
- [ ] Einen Serverdatensatz ausserhalb der geoeffneten Pipeline aendern und
      anschliessend mit dem veralteten Stand speichern. HTTP 409 muss die
      Bearbeitung sperren und `Serverdaten neu laden` anbieten.
- [ ] Im Servermodus eine Zuordnung entfernen beziehungsweise das Backend
      stoppen. Die Bearbeitung und Projektuebernahme muessen gesperrt sein;
      lokale Pipelinewerte duerfen nicht still als Serverwerte gespeichert
      werden.
- [ ] Beide Rollout-Werte entfernen. Ohne weitere Datenmutation muss wieder
      der unveraenderte lokale Standardmodus aktiv sein.
- [ ] Eine Rechnung anlegen und den Status aendern.
- [ ] Rechnung bearbeiten und Pflichtangaben ausfuellen: leistendes
      Unternehmen, Anschrift, Steuernummer oder USt-IdNr.,
      Rechnungsempfaenger, Empfaengeranschrift, Rechnungsnummer,
      Ausstellungsdatum, Leistungsdatum, Faelligkeitsdatum, Leistungsbeschreibung,
      Nettobetrag und Steuersatz.
- [ ] Rechnungspositionen im Format
      `Beschreibung; Menge; Einzelpreis; Einheit` erfassen. Netto,
      Umsatzsteuer, Brutto und Skonto muessen auf Basis der Positionen
      berechnet und in Liste, Export, Druckansicht und PDF sichtbar sein.
- [ ] Pruefen, dass die normale Rechnungsmaske keine unfertige
      `folgt separat`-Sprache fuer GoBD oder E-Rechnung zeigt, sondern auf die
      rechtlichen Freigabehinweise in den Einstellungen verweist.
- [ ] Datumsfelder pruefen: Ausstellungsdatum, Leistungsdatum und
      Faelligkeitsdatum muessen echte `YYYY-MM-DD`-Daten sein; defekte lokale
      Datumswerte duerfen nicht als vollstaendige Pflichtangaben gelten.
- [ ] Faelligkeitsdatum vor Ausstellungsdatum speichern. Die App muss den
      Speichervorgang mit konkreter Meldung blockieren.
- [ ] Negativen Betrag in einer normalen Rechnung eingeben und speichern.
      Die App muss auf den Gutschrift-Flow verweisen und darf daraus keine
      normale Rechnung speichern.
- [ ] Wiederhergestellte oder importierte Rechnungsdaten mit falschem
      Vorzeichen pruefen: Normale Rechnungen brauchen positives Nettoentgelt,
      Gutschriften brauchen negativen Betrag; sonst darf der
      Pflichtfeldstatus nicht vollstaendig sein.
- [ ] Wiederhergestellte oder importierte Rechnungsdaten mit Steuersatz ueber
      100, Zahlungsziel/Skontofrist ausserhalb des erlaubten Bereichs oder
      Skontofrist groesser als Zahlungsziel pruefen. Der Pflichtfeldstatus darf
      nicht vollstaendig sein. Liste, Druckansicht und Export muessen
      `Rechnungswerte pruefen` zeigen und duerfen ungueltige Zahlungs- oder
      Skontowerte nicht als normale Zahlungskonditionen darstellen. Der Export
      muss `requiredConditionsComplete: false` und
      `complianceStatus.conditionsComplete: false` enthalten.
- [ ] Zahlungsziel in Tagen anpassen und pruefen, dass das
      Faelligkeitsdatum ab Ausstellungsdatum vorbefuellt wird, aber
      anschliessend manuell ueberschrieben werden kann.
- [ ] Zahlungsziel oder Skontofrist groesser als 365 Tage eingeben und
      speichern. Die App muss den Wert ablehnen und eine konkrete Meldung zur
      365-Tage-Grenze anzeigen.
- [ ] Skontofrist groesser als Zahlungsziel speichern. Die App muss den
      Speichervorgang blockieren und die Skontofrist-Zahlungsziel-Regel
      erklaeren.
- [ ] Rabatt/Skonto-Prozent und Skontofrist erfassen und pruefen, dass die
      Werte in Rechnungsliste, Druckansicht und Export sichtbar sind. Die
      Skontofrist muss ab Ausstellungsdatum berechnet werden.
- [ ] Bei Rabatt/Skonto pruefen, dass Skontobetrag und Zahlbetrag bei Skonto
      angezeigt werden, ohne den normalen Bruttobetrag der Rechnung zu
      veraendern.
- [ ] Speichern ohne Pflichtangaben pruefen: Die App zeigt konkrete fehlende
      Angaben und speichert keine unvollstaendige Bearbeitung als vollstaendig.
- [ ] Eine unvollstaendige Rechnung direkt auf `Finalisiert` setzen. Die App
      muss die fehlenden Pflichtangaben nennen, den Status unveraendert lassen
      und darf kein `invoice.finalized`-Ereignis schreiben.
- [ ] Eine noch nicht finalisierte Rechnung auf `Bezahlt` setzen. Die App muss
      zuerst die Finalisierung verlangen, den Status unveraendert lassen und
      darf kein `invoice.payment_confirmed`-Ereignis schreiben.
- [ ] Bei einer vollstaendigen offenen Rechnung einen lokalen Speicherfehler
      simulieren und `Finalisiert` waehlen. Status, gespeicherte Rechnung und
      Audit-Journal muessen unveraendert bleiben; sichtbar sein muss die
      Meldung, dass lokale Daten nicht gespeichert werden konnten.
- [ ] Danach gezielt einen Schreibfehler nur fuer das Audit-Journal simulieren.
      Die Finalisierung muss ebenfalls vollstaendig abgewiesen werden;
      gespeicherte Rechnung, sichtbarer Status und Journal bleiben
      unveraendert. Die Meldung muss das lokale Audit-Journal benennen.
- [ ] Steuersatz `0` ohne Steuerbefreiungs- oder Reverse-Charge-Hinweis
      pruefen: Die App muss `Steuerhinweis bei 0 % Steuersatz` als fehlende
      Pflichtangabe melden.
- [ ] Danach Steuerbefreiungs- oder Reverse-Charge-Hinweis erfassen und
      pruefen, dass die Rechnung mit `0 %` fachlich erklaert gespeichert
      werden kann.
- [ ] Vollstaendig gespeicherte Rechnung zeigt
      `Pflichtangaben vollstaendig erfasst`.
- [ ] Faelligkeitsdatum in die Vergangenheit setzen und pruefen, dass die
      Rechnung als ueberfaellig angezeigt wird.
- [ ] Bei einer ueberfaelligen unbezahlten Rechnung `Mahnung erfassen`
      ausfuehren, Dialog bestaetigen und pruefen, dass Mahnstufe und Mahndatum
      lokal angezeigt werden.
- [ ] Rechnungs- und Audit-Export pruefen: Mahndaten enthalten
      `reminderLevel`, `reminderDate` und ein
      `invoice.reminder_recorded`-Ereignis.
- [ ] Rechnung auf `Finalisiert` setzen und pruefen, dass Bearbeiten,
      Loeschen sowie Kunde-/Projektwechsel fuer diese Rechnung ausgeblendet
      sind.
- [ ] Finalisierte Rechnung exportieren und pruefen, dass `invoiceDetails`
      einen `finalizedAt`-Zeitpunkt enthaelt.
- [ ] Finalisierte Rechnung in der Druckansicht oeffnen und pruefen, dass der
      Finalisierungshinweis sichtbar ist.
- [ ] Fuer eine finalisierte Rechnung `Gutschrift anlegen` ausfuehren.
- [ ] Pruefen, dass die Originalrechnung unveraendert bleibt und die
      Gutschrift als eigener Eintrag mit negativem Betrag erscheint.
- [ ] Gutschrift exportieren und pruefen, dass `invoiceDetails.invoice`
      `correctionOfInvoiceId`, `correctionCreatedAt` und `finalizedAt`
      enthaelt.
- [ ] Gutschrift in der Druckansicht oeffnen und pruefen, dass die Referenz auf
      die Originalrechnung sichtbar ist.
- [ ] Lokales Audit-Journal pruefen: Rechnung anlegen, bearbeiten,
      finalisieren und Gutschrift anlegen erzeugen Eintraege fuer
      `invoice.created`, `invoice.updated`, `invoice.finalized` und
      `invoice.correction_created`.
- [ ] Einen bestehenden Audit-Eintrag nachtraeglich veraendern, ohne
      `entryHash` neu zu berechnen. Weitere steuerrelevante Aktionen und der
      Backup-Export muessen blockiert werden. Der Supportbericht muss
      weiterhin herunterladbar sein und `chainValid: false` melden.
- [ ] Eine Datensicherung mit hash-manipuliertem oder strukturell ungueltigem
      `auditJournal` importieren. Sie muss vor dem Bestaetigungsdialog und vor
      jeder lokalen Datenveraenderung abgewiesen werden.
- [ ] Nummernkreis pruefen: neue Rechnungen erhalten automatisch eine
      `RE-xxx`-Nummer, Gutschriften eine `GS-xxx`-Nummer.
- [ ] Doppelte Rechnungsnummer pruefen: Eine bestehende Rechnungsnummer in
      einer anderen Rechnung eintragen und speichern. Die App muss mit einer
      konkreten Meldung blockieren und darf die doppelte Nummer nicht
      speichern.
- [ ] Ungueltige Rechnungsnummer pruefen: Platzhalter wie `Bitte ersetzen`
      oder Nummern mit Leerzeichen/Sonderzeichen duerfen nicht als
      vollstaendige Pflichtangabe gelten. Nummern wie `RE/2026-001` bleiben
      zulaessig.
- [ ] Datensicherung exportieren und pruefen, dass `auditJournal` enthalten
      ist.
- [ ] Datensicherung exportieren und pruefen, dass `numbering` mit
      `invoiceNext` und `creditNext` enthalten ist.
- [ ] Datensicherung exportieren und pruefen, dass `billingProfile` mit
      leistendem Unternehmen, Anschrift, Steuernummer/USt-IdNr.,
      Bankname, IBAN, BIC, Zahlungshinweis, Standard-Steuersatz und
      Standard-Zahlungsziel enthalten ist.
- [ ] Datensicherung exportieren und pruefen, dass `conditionCounts`
      Konditionswarnungen fuer Angebote/Rechnungen sowie unvollstaendige
      Rechnungen zusammenfasst.
- [ ] Datensicherung exportieren und pruefen, dass `schemaVersion: 13`
      enthalten ist.
- [ ] Datensicherung importieren und pruefen, dass das Audit-Journal wieder im
      lokalen Speicher vorhanden ist.
- [ ] Datensicherung importieren und pruefen, dass der lokale Nummernkreis
      wiederhergestellt ist.
- [ ] Datensicherung importieren und pruefen, dass die lokalen Rechnungsdaten
      in den Einstellungen wiederhergestellt sind.
- [ ] Datensicherung importieren und pruefen, dass Datensaetze mit
      Konditionswarnungen wieder sichtbar als `Konditionen pruefen` bzw.
      `Rechnungswerte pruefen` markiert sind.
- [ ] Pruefen, dass die Rechnungsausgabe noch als Beta-Pruefdatei behandelt
      wird und nicht als GoBD-/E-Rechnungs- oder steuerlich final freigegebene
      Ausgabe gekennzeichnet ist.
- [ ] Fuer produktive Freigabe separat erfassen, welche Pflichtangaben in der
      Rechnung noch fehlen oder nur als Freitext vorhanden sind: Absender,
      Empfaenger, Steuernummer oder USt-IdNr., Rechnungsnummer,
      Leistungsdatum, Faelligkeitsdatum, Leistungsbeschreibung,
      Netto-/Steuerwerte und Zahlungsdaten.
- [ ] Rechnungs-Exportdatei exportieren.
- [ ] Pruefen, dass die Rechnungs-Exportdatei Kunde/Projekt-Kontext
      enthaelt.
- [ ] Pruefen, dass die Rechnungs-Exportdatei `invoiceDetails` mit
      Pflichtfeldstatus, Lieferanten-/Empfaengerdaten, Rechnungsnummer,
      Leistungsdatum, Faelligkeitsdatum, Leistungsbeschreibung, Netto-,
      Steuer- und Bruttowerten sowie Zahlungsziel, Rabatt/Skonto und
      Skontofrist enthaelt. Bei Skonto muessen auch `discountAmount` und
      `payableWithDiscount` enthalten sein. Zusaetzlich muessen
      `conditionWarnings`, `requiredConditionsComplete` und
      `complianceStatus.conditionsComplete` nachvollziehbar sein.
- [ ] Pruefen, dass `invoiceDetails.invoice.lineItems` Beschreibung, Menge,
      Einheit, Einzelpreis, Zeilensumme, Netto-Summe und Quelle enthaelt.
- [ ] Rechnungs-Druckansicht oeffnen und pruefen, dass sie ueber den nativen
      Windows-Druckdialog druckbar ist und Kunde/Projekt-Kontext sowie die
      Rechnungs-Pflichtangaben zeigt.
- [ ] Rechnungs-PDF herunterladen und Rechnungsnummer, Empfaenger, Positionen,
      Pflichtangaben, Zahlungsdaten, Seitenwechsel und Seitenfuss pruefen.
- [ ] Einen Kalendertermin anlegen.
- [ ] Den Termin bearbeiten.
- [ ] Den Termin loeschen.
- [ ] Einen lokalen Dokumenteintrag anlegen und pruefen, dass er als
      `Ohne Datei` markiert ist und keine Datei-Aktionen wie `Oeffnen` oder
      `Neu zuordnen` zeigt.
- [ ] Eine lokale Datei importieren und pruefen, dass sie als `Importiert`
      markiert ist und die Statusmeldung `Dokument wurde importiert.` zeigt.
- [ ] Importiertes Dokument Kunde und Projekt zuordnen und nach Reload pruefen,
      dass beide Bezuege erhalten bleiben.
- [ ] Importiertes Dokument neu zuordnen und pruefen, dass es nach Reload
      importiert bleibt, aktualisierte Metadaten zeigt und die Statusmeldung
      `Dokument wurde neu zugeordnet.` erscheint.
- [ ] Eine lokale Datei verlinken und pruefen, dass sie als `Verlinkt`
      markiert ist und die Statusmeldung `Dokument wurde verlinkt.` zeigt.
- [ ] Importiertes oder verlinktes Dokument aus der App heraus oeffnen und
      pruefen, dass `Datei wurde geoeffnet.` erscheint.
- [ ] Original einer verlinkten Datei verschieben oder loeschen und pruefen,
      dass die App nach dem Oeffnen eine Statusmeldung mit
      `Die verknuepfte Datei wurde nicht gefunden. Bitte neu zuordnen.` und
      `Datei fehlt` zeigt.
- [ ] Die Statusmeldung per `Schliessen` ausblenden und durch Seitenwechsel
      pruefen, dass alte Meldungen nicht stehen bleiben.
- [ ] Reload durchfuehren und pruefen, dass der Missing-File-Zustand sichtbar
      bleibt und `Neu zuordnen` angeboten wird.
- [ ] Fehlende verlinkte Datei neu zuordnen und pruefen, dass `Datei fehlt`
      nach Reload verschwindet und `Dokument wurde neu zugeordnet.` angezeigt
      wird.
- [ ] Dokumenteintrag loeschen und bestaetigen, dass eine Loeschabfrage
      erscheint.

## Einkauf, Wareneingang und Lieferantenrechnung

- [ ] Projektbestellung einer Projektphase zuordnen, freigeben und als bestellt markieren.
- [ ] Teilwareneingang mit Lieferantenscheinnummer buchen und prüfen, dass
      Restmenge, Bestellstatus und Bestellobligo aktualisiert werden.
- [ ] Projekt-Plan/Ist öffnen und prüfen, dass nur der gebuchte Wareneingang
      als Material-Istkosten mit Referenz `BE-.../WE-...` erscheint.
- [ ] Passende Lieferantenrechnung erfassen und prüfen, dass der
      Drei-Wege-Abgleich Bestellung, Wareneingang und Rechnung als passend
      bewertet.
- [ ] Rechnung über eine nicht gelieferte Menge erfassen und prüfen, dass
      Freigabe und Zahlung gesperrt bleiben.
- [ ] Preisabweichung größer als zwei Prozent erfassen und prüfen, dass eine
      Freigabe der Geschäftsführung erforderlich ist.
- [ ] Freigegebene Rechnung als bezahlt markieren und Eingangsrechnung sowie
      Auszahlung im Geschäftsführungs-Dashboard prüfen.

### Kontrollierter Servermigrations-Pilot

- [ ] Vor der Pilotabnahme im Backend `pnpm test:procurement-db:isolated`
      gegen eine leere Wegwerf-PostgreSQL-Datenbank ausfuehren. Migrationen,
      synthetischer Erstimport, Nachpruefung, Wiederholschutz und
      Mandantentrennung muessen gemeinsam erfolgreich sein.
- [ ] `Anonymisierte Pilotkopie` herunterladen und die JSON-Datei nach
      Lieferantennamen, Personen, Adressen, internen IDs, Belegnummern und
      Freitexten durchsuchen. Diese duerfen nicht enthalten sein; Mengen,
      Preise, Status und synthetische Beziehungen muessen erhalten bleiben.
- [ ] Die Datei ausserhalb des Repositories ueber
      `PROCUREMENT_DB_TEST_REHEARSAL_FIXTURE` im isolierten PostgreSQL-Lauf
      pruefen. Eine manipulierte Datei mit echtem Namen oder Datum vor 2035
      muss vor dem Datenbankstart abgewiesen werden.
- [ ] Nach erfolgreichem Import ohne Pilotfreigabe pruefen, dass der Status
      `Serverbetrieb nicht freigegeben` zeigt und keine automatische
      Datenquellenumschaltung erfolgt.
- [ ] `AUTHORIZE_PROCUREMENT_SERVER_ROLLOUT` exakt bestaetigen. Nur Admin darf
      die revisionsgesicherte Pilotfreigabe anlegen; parallele oder veraltete
      Versuche muessen mit Konflikt abgewiesen werden.
- [ ] `REVOKE_PROCUREMENT_SERVER_ROLLOUT` exakt bestaetigen. Die Freigabe muss
      inaktiv und auditiert sein; lokale sowie importierte Bestellungen,
      Wareneingaenge und Rechnungen muessen vollstaendig erhalten bleiben.
- [ ] Nach aktiver Pilotfreigabe `Serverstatus prüfen` waehlen. Die Einkaufsseite
      muss den zentralen Bestand eindeutig als schreibgeschuetzt anzeigen und
      lokale Erstell-, Freigabe- und Zahlungsaktionen ausblenden.
- [ ] Vor erneuter Serveraktivierung eine lokale Bestellung kontrolliert aendern.
      Hash- beziehungsweise Identitaetsabgleich muss den Servermodus sperren und
      weiterhin die lokalen Daten anzeigen. Danach den lokalen Ausgangsstand
      wiederherstellen und die erfolgreiche Paritaetspruefung wiederholen.
- [ ] Vor der separaten Schreibfreigabe eine Bestellmutation direkt gegen die
      Server-API versuchen. Sie muss mit `procurement_write_rollout_not_active`
      abgewiesen werden, obwohl das Rollenrecht vorhanden ist.
- [ ] `AUTHORIZE_PROCUREMENT_SERVER_WRITES` exakt bestaetigen. Nur Admin darf die
      revisionsgesicherte Schreibphase aktivieren. Danach muessen Rollenrecht,
      Mandant und Belegrevision weiterhin unabhaengig geprueft werden.
- [ ] `REVOKE_PROCUREMENT_SERVER_WRITES` exakt bestaetigen. Jede weitere Mutation
      muss sofort gesperrt sein; Bestellungen, Wareneingaenge, Rechnungen und
      Auditdaten muessen vollstaendig erhalten bleiben.
- [ ] Mit aktiver Schreibphase eine offene Bestellung als Projektleitung
      freigeben, eine Restmenge als Wareneingang buchen und eine passende
      Lieferantenrechnung freigeben. Nach jeder Aktion muss die Serverrevision
      neu geladen werden; Team darf keine Bestell- oder Rechnungsfreigabe sehen.
- [ ] `Wareneingang erfassen` oeffnen: Felder muessen leer beginnen. Teilmenge
      mit Dezimalkomma, Eingangsdatum und Lieferanten-Lieferscheinnummer buchen;
      nicht ausgefuellte Positionen muessen unveraendert offen bleiben.
- [ ] Ueberlieferung, negative Menge, mehr als drei Nachkommastellen und leere
      Buchung pruefen. Es darf keine Anfrage ausgeloest werden. Die Aktion
      `Alle offenen Mengen übernehmen` darf nur ausfuellen, nicht buchen.
- [ ] Verbindung nach erfolgreichem Speichern beim Neuladen unterbrechen.
      `Wareneingang gespeichert` muss sichtbar sein und erneute Buchung bis
      zum manuellen Neuladen gesperrt bleiben. Historie samt Positionsmengen
      und Lieferscheinnummer vor einer erneuten Buchung kontrollieren.
- [ ] `Lieferantenrechnung erfassen` an einer zentralen Bestellung oeffnen:
      Mengen und Faelligkeit muessen leer starten, Nettopreise entsprechen der
      Bestellung. Rechnungsnummer, Datum, Faelligkeit und Teilmenge mit
      Dezimalkomma erfassen. Nur ausgefuellte Positionen duerfen enthalten sein.
- [ ] Abweichenden Nettopreis (bis vier Nachkommastellen) und eine Menge ueber
      dem Wareneingang erfassen. Werte duerfen nicht still korrigiert werden;
      der Server muss die Rechnung mit seinem Drei-Wege-Pruefstatus anzeigen.
      Keine automatische Freigabe oder Zahlungskennzeichnung ausloesen.
- [ ] Dieselbe Rechnungsnummer beim gleichen Lieferanten, auch an anderer
      Bestellung, erneut eingeben: Erfassung muss vor dem Senden blockieren.
      Negative/ungueltige Preise, Nullmengen und Faelligkeit vor Rechnungsdatum
      muessen ebenfalls blockieren. Bereits berechnete Mengen mit mehreren
      Teilrechnungen vergleichen; abgelehnte Belege nicht mitzaehlen.
- [ ] Rechnungsantwort unterbrechen: Eingaben bleiben erhalten, Wiederholung
      ist gesperrt. Dialog schliessen und Serverbestand explizit neu laden,
      Rechnungsnummer pruefen. Bei bestaetigtem Speichern und fehlgeschlagenem
      Nachladen muss `Rechnung gespeichert` erscheinen. Nicht doppelt erfassen.
- [ ] Team darf Lieferantenrechnungen erfassen, aber nicht freigeben. Im
      schreibgeschuetzten Serverpilot darf keine Rechnungserfassung erscheinen.
- [ ] Als Admin/Projektleitung `Zentrale Bestellung anlegen` oeffnen. Nur aktive
      zentrale Lieferanten, eigene Artikel und eigene offene Projekte duerfen
      angeboten werden. Bei fehlenden Stammdaten muss Speichern gesperrt sein;
      bei Ladefehler darf kein lokales Ersatzformular erscheinen.
- [ ] Firmenbestellung und Projektbestellung mit zwei Positionen, Dezimalkomma,
      angepassten Nettopreisen, Liefertermin, Kostenstelle und Notiz anlegen.
      Neue Belege muessen `PENDING_APPROVAL` sein; kein Lieferantenversand.
      Dublettenartikel, Null-/Negativmengen und ungueltige Preise abweisen.
- [ ] API-Aufruf mit fremder oder abgeschlossener Projekt-ID, gesperrtem/fremdem
      Lieferanten oder fremdem Artikel versuchen: kein Beleg und kein
      `ORDER_CREATED`-Ereignis darf angelegt werden. Team/Gast darf weder zentrale
      Bestellstammdaten abrufen noch Bestellungen erstellen.
- [ ] Speicherantwort bei Bestellanlage unterbrechen: Eingaben bleiben erhalten,
      erneute Anlage bleibt bis zum Schliessen/Neuladen gesperrt. Bereits
      bestaetigte Speicherung bei fehlgeschlagenem Nachladen muss ausdruecklich
      als gespeichert gemeldet werden. Serverbestand vor Wiederholung pruefen.
- [ ] Als Admin eine freigegebene Lieferantenrechnung als bezahlt markieren.
      Projektleitung und Team duerfen diese Aktion nicht sehen und erhalten bei
      direktem API-Aufruf HTTP 403.
- [ ] Im freigegebenen zentralen Schreibbetrieb als Admin `Lieferanten und Artikel
      verwalten` oeffnen. Vorhandene Eintraege nach Name/Nummer suchen. Neuen
      Lieferanten mit Kontaktdaten anlegen, erneut oeffnen und neuen Artikel mit
      Einheit, Kategorie, Dezimalpreis und Standardlieferant anlegen. Beide
      muessen anschliessend in der zentralen Bestellauswahl erscheinen.
- [ ] Lieferanten-/Artikelnummer mit anderer Gross-/Kleinschreibung nochmals
      anlegen: Konflikt, kein zweiter Eintrag. Zwei parallele API-Anfragen mit
      gleicher Nummer pruefen: genau eine Anlage und ein Auditereignis.
- [ ] Projektleitung, Team und Gast direkt gegen die Stammdaten-Anlegeendpunkte
      pruefen: HTTP 403. Fremden/gesperrten Standardlieferanten an einem neuen
      Artikel angeben: kein Datensatz. Ohne aktive Schreibfreigabe muss auch
      die Admin-Anlage blockieren. Bestehende Belege und Lagerzahlen vergleichen:
      durch reine Stammdatenanlage darf sich nichts daran aendern.
- [ ] Antwort bei Stammdatenanlage unterbrechen: Eingaben bleiben erhalten,
      erneute Anlage ist gesperrt. Schliessen, Serverbestand neu laden und Nummer
      in der Stammdatenverwaltung pruefen. Bestaetigtes Speichern mit gescheitertem
      Nachladen muss ausdruecklich als gespeichert gemeldet werden.
- [ ] Als Admin in den zentralen Stammdaten `Status ändern` am Lieferanten
      waehlen. Ohne Begruendung/Bestaetigung und bei unveraendertem Zielstatus
      darf nichts gesendet werden. Sperren, inaktiv setzen und wieder aktivieren
      pruefen; andere Profile duerfen den Endpunkt nicht verwenden.
- [ ] Zwei Admin-Dialoge mit demselben Lieferantenstand oeffnen: Nach dem ersten
      Speichern muss der zweite Statuswechsel als veraltet abgewiesen werden.
      Audit pruefen: genau ein Ereignis je erfolgreicher Aenderung, mit Grund
      sowie altem/neuem Status. Bei unbekannter Antwort erst neu laden/pruefen.
- [ ] Lieferanten einer noch nicht freigegebenen Bestellung sperren. Neue
      Bestellungen und Freigabe der offenen Bestellung muessen serverseitig
      scheitern. Nach bewusster Wiederfreigabe des Lieferanten muss die separate
      Bestellfreigabe wieder moeglich sein. Bestehende Belege nicht stornieren.
- [ ] Lieferanten einer bereits bestellten Lieferung sperren: Tatsachlichen
      Wareneingang weiterhin erfassen koennen; vorhandene Rechnungen behalten.
      Schreibfreigabe widerrufen: auch Admin-Statuswechsel muessen blockieren.
- [ ] Als Admin in den zentralen Artikeln `Preis ändern` waehlen. Alten Preis
      und Einheit pruefen, neuen Nettopreis mit Dezimalkomma und Begruendung
      erfassen und bestaetigen. Nullpreis zulassen, unveraenderten/negativen Preis,
      mehr als vier Nachkommastellen oder fehlende Bestaetigung abweisen.
- [ ] Zwei Admin-Dialoge mit derselben Artikelrevision oeffnen: Nach erfolgreicher
      erster Aenderung muss die zweite als veraltet abgewiesen werden. Bei
      unbestaetigter Antwort Eingaben behalten und Wiederholung sperren. Nach
      Schliessen/Neuladen Preis im Serverbestand pruefen.
- [ ] Vor/Nach einer Artikelpreisaenderung bestehende Bestell- und Rechnungszeilen,
      Belegbetraege und Lagerzahlen vergleichen: unveraendert. Neu geoeffnete
      Bestellauswahl muss den neuen Preis liefern; offene Formulare behalten ihre
      Eingaben. Keine automatische Angebots-Neukalkulation ausloesen.
- [ ] Preis-Endpunkt als Projektleitung/Team/Gast, mit fremdem Artikel und nach
      Widerruf der Schreibfreigabe pruefen: keine Aenderung. Audit muss je
      erfolgreichem Wechsel alten/neuen Preis, Revision und Grund enthalten.
- [ ] Als Admin `Historie` an einem Lieferanten/Artikel oeffnen. Anlage sowie
      Status-/Preiswechsel mit Zeitpunkt, Bearbeiter-ID, Rolle, altem/neuem Wert
      und Grund pruefen. Keine Werte fuer nicht protokollierte Altstaende erfinden.
- [ ] Mehr als 20 Ereignisse einschliesslich gleicher Zeitpunkte pruefen:
      `Ältere Einträge laden` muss lueckenlos und ohne doppelte Ereignisse laden.
      Nachladefehler darf bereits sichtbare Eintraege nicht entfernen. Schnell
      zu anderem Datensatz wechseln: keine verspaeteten falschen Eintraege zeigen.
- [ ] Historie als Projektleitung/Team/Gast und fuer einen fremden Firmendatensatz
      direkt aufrufen: Zugriff muss verweigert werden. Fremde oder unpassende
      Seitencursor muessen abgewiesen werden. Abfragen duerfen keine Auditereignisse
      hinzufuegen und keine Roh-Payloads anderer Fachvorgaenge liefern.
- [ ] Im schreibgeschuetzten Serverpilot als Admin `Lieferanten und Artikel ansehen`
      oeffnen: Historie muss lesbar bleiben; Anlegen, Preis- und Statusaendern
      duerfen nicht angeboten werden.
- [ ] An einer zentralen Eingangsrechnung `Abgleich ansehen` oeffnen. Gespeicherten
      Pruefstatus und aktuellen Vergleich getrennt pruefen. Je Position Bestell-,
      Liefer-, andere Rechnungs- und eigene Rechnungsmenge sowie Nettopreise und
      Abweichung vergleichen. Die eigene Rechnung darf nicht doppelt zaehlen.
- [ ] Weitere Teilrechnung bzw. spaeteren Wareneingang im isolierten Testbestand
      erfassen: Der neu geladene Vergleich darf sich aendern, der gespeicherte
      Status/Revision der betrachteten Rechnung durch die Leseabfrage nicht.
      Abgelehnte andere Rechnungen duerfen keine Menge belegen.
- [ ] Rechnung mit abweichender Waehrung, doppelter Bestellpositionszuordnung
      oder Bestellpreis null pruefen. Warnungen statt erfundener Umrechnung,
      sicherem Gesamtergebnis oder irrefuehrendem Prozentwert anzeigen.
- [ ] Team im schreibgeschuetzten Pilot darf den Abgleich lesen, aber aus dem
      Dialog weder freigeben noch zahlen. Gast/fremden Mandanten am API-Endpunkt
      pruefen: Zugriff verweigern. Ladefehler und schneller Rechnungswechsel
      duerfen keine alten Ergebnisse unter der neuen Rechnung anzeigen.
- [ ] Eine Rechnung mit gespeichertem Status `MATCHED` durch eine spaetere,
      nicht abgelehnte Teilrechnung mengenmaessig blockieren. Freigabe als
      Projektleitung muss mit Konflikt abbrechen; Status, Revision, Freigeber
      und Audit muessen unveraendert bleiben. Andere Rechnung ablehnen und mit
      derselben Belegrevision erneut freigeben: Der aktuelle Abgleich muss
      atomar gespeichert und mit alter/neuer Pruefung sowie Bestellrevision
      auditiert werden.
- [ ] Eine zuvor `BLOCKED` gespeicherte Rechnung nach passendem Wareneingang
      erneut pruefen und freigeben. Die UI muss die Serverpruefung anbieten,
      darf Teamprofilen aber keine Freigabe zeigen. Abweichende Waehrung und
      doppelte Bestellpositionszuordnung muessen geschlossen abbrechen; eine
      aktuelle Preisabweichung ueber zwei Prozent darf nur ein Admin freigeben.
- [ ] Als Projektleitung eine zentrale Rechnung mit Pflichtgrund und expliziter
      Bestaetigung ablehnen. Danach muessen Status und Revision aktualisiert,
      der Beleg samt Positionen erhalten und das Audit mit Grund, Bearbeiter,
      altem/neuem Status und Revision vorhanden sein. Ein anderer Rechnungsabgleich
      darf die abgelehnte Menge nicht mehr als belegt zaehlen.
- [ ] Ablehnung ohne Grund, mit falscher Bestaetigung, veralteter Revision,
      fremdem Mandanten oder fuer eine bereits freigegebene/bezahlte/abgelehnte
      Rechnung pruefen: geschlossen ablehnen und keinen Audit-Eintrag erzeugen.
      Team und Gast duerfen die Aktion weder sehen noch direkt aufrufen.
- [ ] Beim Aendern des Ablehnungsgrundes muss die Checkbox zurueckgesetzt werden.
      Netzwerkantwort verlieren: Dialog darf keinen Erfolg behaupten und eine
      Wiederholung muss bis zum expliziten Server-Neuladen gesperrt bleiben.
- [ ] Als Admin und Projektleitung `Historie ansehen` an erfasster, freigegebener,
      abgelehnter und bezahlter Lieferantenrechnung pruefen. Zeitpunkt,
      Bearbeiter-ID/Rolle, Status-/Revisionswechsel, Pruefstatus, Bestellrevision,
      Admin-Preisentscheidung und Ablehnungsgrund nur anzeigen, wenn protokolliert.
      Importierter Altbeleg ohne Einzelereignis darf keine Historie erfinden.
- [ ] Mit mehr als 20 Rechnungsauditereignissen und identischen Zeitpunkten beide
      Seiten laden: keine Luecke oder Dublette. Fremder/fachfremder Cursor muss
      abgewiesen werden. Ladefehler behaelt bereits sichtbare Eintraege; schneller
      Rechnungswechsel darf keine verspaeteten Ereignisse falsch zuordnen.
- [ ] Rechnungshistorie als Team/Gast oder fuer einen fremden Mandanten direkt
      aufrufen: Zugriff verweigern. Antwort darf weder Roh-Payload,
      Mandantenkennung noch fachfremde Auditereignisse enthalten. Lesen darf
      Belegrevision und Auditanzahl nicht veraendern.
- [ ] Als Projektleitung eine zentrale Bestellanforderung mit Pflichtgrund und
      expliziter Bestaetigung ablehnen. Bestellung und Positionen muessen erhalten,
      Status/Revision aktualisiert und Audit mit Grund, Bearbeiter und Wechsel
      vorhanden sein. Es darf keine Lagerbuchung, Rechnung oder Nachricht an den
      Lieferanten entstehen.
- [ ] Bestellablehnung ohne Grund, mit geaendertem aber nicht erneut bestaetigtem
      Grund, falscher Bestaetigung, veralteter Revision, fremdem Mandanten oder
      nach bereits erfolgter Freigabe/Ablehnung pruefen: geschlossen abbrechen.
      Team und Gast duerfen Freigabe und Ablehnung weder sehen noch direkt aufrufen.
- [ ] Per direktem API-Aufruf eine Lieferantenrechnung zu einer beantragten,
      abgelehnten oder stornierten Bestellung anlegen: `order_not_invoiceable`
      erwarten und pruefen, dass weder Rechnung noch Audit angelegt wurden.
      `ORDERED`, `PARTIALLY_RECEIVED` und `RECEIVED` bleiben zulaessig.
- [ ] Freigegebene/Bestellte Bestellung ohne Folgebeleg als Projektleitung mit
      Grund und Bestaetigung stornieren. Bestellung und Positionen bleiben erhalten;
      Status, Revision und Audit muessen aktualisiert werden. Keine Lagerbuchung,
      Rechnung oder Lieferantennachricht darf entstehen.
- [ ] Bestellstorno nach Wareneingang, empfangener Positionsmenge oder vorhandener
      Lieferantenrechnung direkt per API versuchen. Jeder Fall muss geschlossen
      abbrechen, auch wenn die Rechnung spaeter abgelehnt wurde. UI muss das
      bekannte Folgebeleg-Hindernis sichtbar anzeigen und die Aktion deaktivieren.
- [ ] `Historie ansehen` an Bestellungen als Admin/Projektleitung im Schreib- und
      Lesebetrieb pruefen: Anlage, Freigabe, Ablehnung und Storno mit Bearbeiter,
      Status-/Revisionswechsel und Grund. Mehr als 20 Eintraege mit identischen
      Zeitpunkten ohne Luecke/Dublette laden; Roh-Payload und fremde Cursor sperren.
- [ ] Bestellhistorie und Storno als Team/Gast pruefen: UI-Aktionen fehlen und
      direkte API-Aufrufe werden verweigert. Historienlesen darf weder Bestellung
      noch Audit veraendern; Altimport ohne Einzelereignis darf nichts erfinden.
- [ ] Aktive Bestellung als Admin/Projektleitung auf einen neuen erwarteten
      Liefertermin setzen und danach bewusst leeren. Jeweils Grund und erneute
      Bestaetigung verlangen; Revision muss steigen und die Historie muss alten
      sowie neuen Termin zeigen. Status, Mengen, Preise und Folgebelege bleiben gleich.
- [ ] Lieferterminaenderung mit ungueltigem/gleichem Datum, leerem Grund, falscher
      Bestaetigung, veralteter Revision, fremdem Mandanten sowie fuer `RECEIVED`,
      `REJECTED` und `CANCELLED` direkt per API versuchen: geschlossen abbrechen.
      Team/Gast sehen die Aktion nicht und erhalten keine Schreibberechtigung.
- [ ] Bestellung in `ORDERED` ohne Folgebeleg als Projektleitung oeffnen, Menge
      und Nettopreis aendern, Grund angeben und Nachtrag bestaetigen. Neuer
      Positions- und Gesamtwert, hoehere Revision sowie Historieneintrag mit
      Alt-/Neuwerten muessen nach Reload sichtbar sein. Keine Nachricht versenden.
- [ ] Bestellnachtrag mit fehlender/doppelter/fremder Position, Menge null oder
      zu vielen Nachkommastellen, negativem Preis, leerem Grund, falscher
      Bestaetigung, unveraenderten Werten und veralteter Revision per API pruefen:
      geschlossen abbrechen und weder Bestellung noch Audit teilweise veraendern.
- [ ] Nach Wareneingang, empfangener Menge oder vorhandener Lieferantenrechnung
      Menge/Preis aendern: UI muss sperren und der direkte API-Aufruf muss ebenfalls
      abbrechen. Dasselbe fuer `PARTIALLY_RECEIVED`, `RECEIVED`, `REJECTED` und
      `CANCELLED` sowie Team/Gast und fremde Mandanten pruefen.
- [ ] Fuer eine `ORDERED`, `PARTIALLY_RECEIVED` und `RECEIVED` Bestellung jeweils
      eine verknuepfte Nachbestellung mit neuem Artikel/Zusatzmenge anlegen. Der
      neue Beleg muss eigene Nummer, `PENDING_APPROVAL`, geerbten Lieferanten,
      Projekt, Waehrung und Kostenstelle sowie die Parent-ID besitzen. Ausgangs-
      und Kindhistorie muessen Nummern und IDs gegenseitig anzeigen.
- [ ] Zwei Nachbestellungen gleichzeitig mit derselben Ausgangsrevision senden:
      exakt eine darf entstehen. Leerer Grund, falsche Bestaetigung, doppelte oder
      fremde Artikel, ungueltige Dezimalwerte, fremder Mandant, Team/Gast,
      gesperrter Lieferant und unzulaessiger Ausgangsstatus muessen abbrechen.
- [ ] Migration auf einer leeren Wegwerf-Datenbank und einer Kopie des Pilotstands
      anwenden. Parent-Beziehung muss mandantenbezogen sein; bestehende Bestellungen
      bleiben mit leerer Parent-ID unveraendert und es werden keine Daten geloescht.
- [ ] Auf allen Cutover-Arbeitsplaetzen `VITE_PROCUREMENT_SERVER_REQUIRED=true`
      setzen. Serververbindung unterbrechen: Statt lokaler Formulare muss die
      Sperrseite `keine lokale Ersatzbuchung` erscheinen.
- [ ] `Zurück zu lokalen Daten` waehlen und die App neu starten. Die lokale Ansicht
      muss erhalten bleiben. Danach die Serveransicht erneut aktivieren, den Server
      abschalten oder die Freigabe widerrufen und den sicheren lokalen Rueckfall
      pruefen.

- [ ] App ohne `VITE_PROCUREMENT_MIGRATION_PILOT=true` starten. Die Aktion
      `Servermigration prüfen` darf nicht sichtbar sein und es darf keine
      Einkaufs-Serveranfrage stattfinden.
- [ ] Pilotflag aktivieren und mit `Projektleitung` sowie `Team` pruefen. Die
      Aktion bleibt fuer beide Rollen verborgen.
- [ ] Mit lokaler Admin-Rolle, gueltiger zentraler Anmeldung und korrekt
      konfigurierter `VITE_API_URL` die Vorschau starten. Zielzaehler, fehlende
      Projekt-IDs und der SHA-256-Hash muessen sichtbar werden; lokale Daten
      duerfen sich nicht veraendern.
- [ ] Bei vorhandenem Einkaufsbestand im Zielmandanten oder fehlenden zentralen
      Projekten pruefen, dass der Import gesperrt bleibt.
- [ ] Bei leerem Zielmandanten pruefen, dass die Importaktion bis zur exakten
      Eingabe `IMPORT_LOCAL_PROCUREMENT` gesperrt bleibt.
- [ ] Nach erfolgreicher Vorschau einen lokalen Einkaufsdatensatz aendern und
      den Import ausloesen. Der Commit muss abbrechen und eine neue Vorschau
      verlangen.
- [ ] Den freigegebenen Import ausfuehren und pruefen, dass vor der
      Servermutation das exakte Quellpaket mit Serverhash heruntergeladen wird.
- [ ] Importquittung und importierte Zaehler pruefen. Lokale Bestellungen,
      Wareneingaenge und Lieferantenrechnungen muessen unveraendert bleiben;
      die App darf nicht automatisch auf den Servermodus umschalten.
- [ ] Die automatische Nachpruefung muss Quellhash, Quittungszaehler und die
      exakten lokalen Ursprungs-IDs aller drei Belegarten bestaetigen. Erst dann
      darf `Serverimport vollständig nachgeprüft` erscheinen.
- [ ] Die Nachpruefungsanfrage testweise unterbrechen. Der Import muss als
      gespeichert, aber noch nicht nachgeprueft erscheinen; `Import nachprüfen`
      muss die rein lesende Kontrolle erneut starten koennen.
- [ ] Dieselbe Migration erneut versuchen. Der bereits verwendete Mandant muss
      durch Zielbestand beziehungsweise Importquittung gesperrt bleiben.

## Persistenz

- [ ] App vollstaendig schliessen.
- [ ] Installierte App erneut starten.
- [ ] Erneut anmelden.
- [ ] Angelegte Kunden, Projekte, Angebote, Rechnungen und uebrige Eintraege
      sind weiterhin vorhanden.
- [ ] Bearbeiteter Projekttitel und Statusaenderungen sind erhalten.

## Backup Und Support

- [ ] PNG-, JPG- oder WebP-Logo unter Einstellungen > Drucklayout auswaehlen.
- [ ] Logogroesse aendern und pruefen, dass die Vorschau ohne Layout-Overflow
      aktualisiert wird.
- [ ] Logo-Position aendern und pruefen, dass die Vorschau Logo neben und ueber
      dem Briefkopf unterstuetzt.
- [ ] `Logo entfernen` nutzen und pruefen, dass nur das Logo entfernt wird;
      Briefkopf, Brieffuss, Papierformat, Ausrichtung und Raender bleiben
      erhalten.
- [ ] Nicht-Bilddatei und Bild groesser als 1 MB testen; beide werden mit
      klarer Meldung abgelehnt.
- [ ] Briefkopf, Brieffuss, Ausrichtung und Raender unter Einstellungen >
      Drucklayout bearbeiten.
- [ ] `Drucklayout-Vorschau oeffnen` ausfuehren und bestaetigen, dass die
      Vorschau Logo, Briefkopf, Brieffuss, Papierformat, Raender und die native
      Druckdialog-Aktion zeigt.
- [ ] App reloaden und pruefen, dass die Drucklayout-Werte erhalten bleiben.
- [ ] `Drucklayout zuruecksetzen` nutzen: Abbrechen behaelt aktuelle Werte;
      Bestaetigen stellt Standardwerte wieder her, ohne andere lokale Daten zu
      veraendern.
- [ ] Lokale Datensicherung aus Einstellungen exportieren.
- [ ] Rechnungsdaten in Einstellungen pflegen: leistendes Unternehmen,
      Anschrift, Steuernummer/USt-IdNr., Bankname, IBAN, BIC,
      Zahlungshinweis, Standard-Steuersatz und Standard-Zahlungsziel.
- [ ] IBAN und BIC mit Leerzeichen/Kleinschreibung eingeben und nach Reload
      pruefen, dass sie ohne Leerzeichen und in Grossschreibung gespeichert
      sind.
- [ ] Neue Rechnung anlegen und pruefen, dass diese Rechnungsdaten
      vorbefuellt werden.
- [ ] Angenommenes Angebot in Rechnung umwandeln und pruefen, dass
      Rechnungsdaten, Kunde, Kundenanschrift, Projekt, Zahlungsziel und Betrag
      nach Angebotsrabatt uebernommen werden.
- [ ] Rechnungs-Exportdatei und Druckansicht pruefen, dass gepflegte
      Zahlungsdaten sichtbar sind, ohne dass eine automatische Bankanbindung
      behauptet wird.
- [ ] Fehlende oder nicht lesbare verlinkte Dokumentdateien werden als
      sichtbare Backup-Warnungen gezeigt.
- [ ] Lokale Beispieldaten zuruecksetzen: Abbrechen behaelt lokale Daten;
      Bestaetigen ersetzt sie durch Beispieldaten.
- [ ] Backup importieren.
- [ ] Altes Backup ohne `schemaVersion` testweise importieren und pruefen,
      dass es weiterhin eingespielt wird, sofern es einen gueltigen `store`
      enthaelt.
- [ ] Backup mit hoeherer `schemaVersion` testweise importieren und pruefen,
      dass es mit einer klaren Meldung abgelehnt wird und keine lokalen Daten
      veraendert.
- [ ] Abbrechen behaelt aktuelle lokale Daten; Bestaetigen stellt Backup-Daten
      wieder her.
- [ ] Wiederhergestellte Datensaetze sind wieder verfuegbar.
- [ ] Wiederhergestelltes Logo, Logogroesse, Logo-Position, Briefkopf,
      Brieffuss, Ausrichtung und Raender sind wieder verfuegbar.
- [ ] Wiederhergestelltes Logo bleibt optional und kann wieder entfernt werden,
      ohne Briefkopf oder Brieffuss zu veraendern.
- [ ] Dokument-Metadaten, Dateipfade und verfuegbare importierte/verlinkte
      Datei-Inhalte werden korrekt wiederhergestellt.
- [ ] Ein Backup mit bestaetigtem Planbeleg exportieren, lokale Daten
      zuruecksetzen und wiederherstellen. LV-Pruefdatensatz, Kalibrierung,
      Messpunkte und die in Electron importierte Plan-PDF muessen erhalten sein.
- [ ] Manipulierte Backup-Dateieintraege pruefen: unbekannte Dokument-IDs,
      ungueltige Base64-Inhalte und Dateien ueber 25 MB werden beim Restore
      nicht geschrieben; gueltige Dokumentdateien bleiben wiederherstellbar
      und die uebersprungenen Eintraege erscheinen als Dateihinweis.
- [ ] Fehlgeschlagenes Schreiben einer gueltigen Dokumentdatei beim Restore
      pruefen: Der lokale Datensatz bleibt erhalten und der betroffene
      Dokumenteintrag erscheint als Dateihinweis.
- [ ] Supportbericht exportieren.
- [ ] Supportbericht enthaelt keine rohen Kunden-, Projekt-, Angebots-,
      Rechnungs-, Termin- oder Dokumentdatensaetze.
- [ ] Supportbericht enthaelt nur sichere Summen und Drucklayout-Metadaten,
      Audit-Zaehler, keine E-Mail-Adressen, Dateipfade, Dokumenttitel,
      Logo-Dateinamen, Logo-Daten oder rohe Audit-Eintraege.
- [ ] Supportbericht enthaelt `conditionCounts` fuer Angebote/Rechnungen mit
      Konditionswarnungen und unvollstaendige Rechnungen, aber keine Angebots-
      oder Rechnungstitel.
- [ ] Supportbericht enthaelt zu Rechnungsdaten nur sichere Metadaten, keine
      rohe Anschrift, keine Steuernummer/USt-IdNr., keine Bankverbindung und
      keine Absendertexte.

## Compliance Und Bankabgleich

- [ ] In der sichtbaren Beta wird nicht behauptet, dass die App bereits
      GoBD-konform ist.
- [ ] In der sichtbaren Beta wird kein automatischer Bankabruf angeboten, der
      Bankzugangsdaten direkt in der App speichert.
- [ ] Bankabgleich nutzt fuer diese Beta nur lokalen CSV-/CAMT.053-Import, nicht eine
      produktive PSD2-/FinTS-Verbindung.
- [ ] CSV mit Spalten Datum, Name, Verwendungszweck und Betrag importieren.
- [ ] CSV-Import auch mit deutschem Semikolon-Export, gequoteten Feldern,
      Dezimalkomma und Soll-/Minusbetraegen pruefen.
- [ ] Einen CAMT.053-XML-Kontoauszug mit EUR-Gutschrift, Gegenpartei,
      Verwendungszweck und End-to-End-Referenz importieren. Datum, Betrag und
      automatische Rechnungszuordnung muessen mit dem CSV-Flow uebereinstimmen.
- [ ] CAMT.053 mit identischem Betrag und Referenz als `DBIT` importieren und
      pruefen, dass der Ausgang nicht automatisch einer Ausgangsrechnung
      zugeordnet wird.
- [ ] Teilreferenz wie `RE-0010` gegen Rechnung `RE-001` pruefen; der Umsatz
      muss unzugeordnet bleiben.
- [ ] Eine Bankzuordnung manuell setzen, entfernen und erneut setzen. Im
      Rechnungs-/Audit-Export muessen `invoice.bank_match_assigned` und
      `invoice.bank_match_removed` mit gueltiger Audit-Kette enthalten sein.
- [ ] Beim Entfernen einer bestehenden Bankzuordnung einen Schreibfehler nur
      fuer das Audit-Journal simulieren. Auswahl, gespeicherter Bankumsatz und
      Audit-Kette muessen unveraendert bleiben.
- [ ] Den Vorgang mit einem Schreibfehler nur fuer den lokalen Bankumsatz-
      Speicher wiederholen. Der vorbereitete Audit-Eintrag muss zurueckgesetzt
      werden; Auswahl, Umsatz und Journal bleiben auf dem vorherigen Stand.
- [ ] CAMT-XML mit DTD/Entity, falschem Dokumenttyp und Fremdwaehrung pruefen.
      Die App darf daraus keine geratenen EUR-Umsaetze speichern.
- [ ] Dieselbe Bank-CSV erneut importieren. Bereits vorhandene Umsaetze duerfen
      nicht doppelt gespeichert werden; die Importmeldung muss die
      uebersprungenen Duplikate nennen.
- [ ] Den lokalen Bankumsatz-Key mit ungueltigem JSON beschaedigen. Neuer
      CSV-/CAMT-Import, Zahlungsbestaetigung und Backup-Export muessen
      blockiert werden; der beschaedigte Wert darf nicht still durch eine
      leere oder neue Umsatzliste ersetzt werden.
- [ ] Ein Backup mit Fremdwaehrungsumsatz, ungueltigem Umsatz oder doppeltem
      Umsatzfingerabdruck importieren. Es muss vor Bestaetigung und vor jeder
      lokalen Datenveraenderung abgewiesen werden.
- [ ] Umsatz mit Rechnungsnummer und passendem Bruttobetrag wird als
      `Zugeordnet automatisch` angezeigt.
- [ ] Umsatz ohne Rechnungsnummer, aber mit passendem Bruttobetrag importieren
      und im Auswahlfeld `Rechnung zuordnen` manuell einer Rechnung zuordnen.
      Die Meldung `Bankumsatz wurde lokal einer Rechnung zugeordnet.` muss
      sichtbar werden; der Umsatz wird danach als `Zugeordnet manuell`
      angezeigt.
- [ ] Umsatz mit abweichendem Betrag darf keine passende Rechnung zur Auswahl
      anbieten und zeigt `Kein passender Rechnungsbetrag`.
- [ ] Zugeordnete Rechnung auf `Bezahlt` setzen, Dialog bestaetigen und
      pruefen, dass `Zahlung bestaetigt: Bankzuordnung` sichtbar ist.
- [ ] Rechnung ohne passende Bankzuordnung auf `Bezahlt` setzen, Dialog
      bestaetigen und pruefen, dass die Zahlung als manuelle lokale
      Bestaetigung protokolliert wird.
- [ ] Rechnungs- und Audit-Export pruefen: bezahlte Rechnungen enthalten
      `paidAt`, `paymentSource` und ein `invoice.payment_confirmed`-Ereignis.
      Bankumsaetze enthalten die Zuordnungsquelle `matchedBy` mit `auto` oder
      `manual`.
- [ ] Bezahlte Rechnung wieder auf `Finalisiert` setzen, Storno-Dialog
      bestaetigen und pruefen, dass `paymentReversedAt` sowie
      `invoice.payment_reversed` protokolliert werden.
- [ ] Umsatz ohne passende Rechnungsnummer oder Betrag bleibt nicht
      zugeordnet.
- [ ] Datensicherung enthaelt `bankTransactions`, Restore stellt sie wieder
      her.
- [ ] Supportbericht enthaelt nur `bankImport`-Zaehler inklusive automatischer
      und manueller Treffer, keine rohen Bankumsaetze, Namen oder
      Verwendungszwecke.
- [ ] `Rechnungs- und Audit-Export herunterladen` ausfuehren und pruefen, dass
      Rechnungen, Pflichtfeldstatus, Nummernkreis, Audit-Journal und
      Bankzuordnungen enthalten sind. Die Summary muss
      `invoicesWithConditionWarnings` enthalten.
- [ ] Pruefen, dass neue Audit-Eintraege `previousHash` und `entryHash`
      enthalten und der Export `auditChain.valid: true` meldet.
- [ ] Pruefen, dass dieser Export als Beta-Pruefexport gekennzeichnet ist und
      keine GoBD-/E-Rechnungsfreigabe behauptet.
- [ ] In einer Rechnungszeile den Hinweis `E-Rechnung noch nicht bereit`
      pruefen. Der Einzel-Export muss unter `eInvoiceReadiness` dieselben
      offenen Daten- und Technikpunkte ausweisen und `eInvoiceReady: false`
      melden.
- [ ] Unter `Rechnungsdaten` das `E-Rechnungs-Zielprofil` auf
      `EN 16931 Core` stellen, neu laden und die Persistenz pruefen. Bei einer
      steuerpflichtigen Position mit bekannter Einheit darf der Export keinen
      fehlenden Einheiten- oder Steuerkategoriecode mehr melden. Die technische
      Bereitschaft bleibt bis zur erfolgreichen Pruefung des konkreten
      Rechnungsdokuments gesperrt.
- [ ] Das Zielprofil auf `XRechnung (Vorbereitung)` stellen und im
      Rechnungsprofil elektronische Verkaeuferadresse plus Scheme erfassen.
      An einer Entwurfsrechnung Kaeuferreferenz/Leitweg-ID sowie elektronische
      Empfaengeradresse plus Scheme speichern. Nach Reload und Backup/Restore
      muessen die Snapshots im Einzel- und Pruefexport unveraendert vorliegen.
      Als technischer Blocker muss bei sonst vollstaendigen Daten der fehlende
      dokumentbezogene Pruefbeleg verbleiben.
- [ ] In `Einstellungen > Rechnungsdaten` muss der Hinweis zum installierten
      Pruefstand XRechnung 3.0.2, KoSIT Validator 1.6.3 und Konfiguration
      2026-08-31 sichtbar sein. Der Einzel-Export muss dieselbe
      `validationPolicy` enthalten und vor der Pruefung des konkreten Dokuments
      `ready: false` melden.
- [ ] `npm run preflight:einvoice-validator` ausfuehren. Ohne lokal
      bereitgestellte Pakete muss der Zustand klar `nicht installiert` melden;
      `npm run test:einvoice-validator-preflight` muss leeren,
      unvollstaendigen und vollstaendigen Bestand getrennt erkennen.
- [ ] `npm run test:einvoice-validator-download-plan` muss ohne Netzwerkzugriff
      alle drei Zielartefakte nennen und darf keine Dateien anlegen. Nur fuer
      einen bewusst vorbereiteten Compliance-Build
      `npm run prepare:einvoice-validator` ausfuehren und die abschliessende
      Groessen-/SHA-256-Bestaetigung protokollieren.
- [ ] Nach der Bereitstellung muss
      `npm run preflight:einvoice-validator-runtime:release` die gebuendelte
      Temurin-Runtime, den KoSIT-Start und `scenarios.xml` bestaetigen. Ein
      fehlender oder von der Manifest-Policy abweichender `runtime-state.json`
      muss das Release-Gate blockieren.
- [ ] `npm run smoke:einvoice-validator-runtime` muss fuer das bewusst
      unvollstaendige UBL-Testdokument einen XML- und HTML-Pruefbericht erzeugen
      und den KoSIT-Prozess ohne Absturz beenden.
- [ ] Nach `npm run build:desktop:win:unpacked` unter
      `release/win-unpacked/resources/einvoice-validator` Runtime-Marker,
      `java/bin/java.exe`, KoSIT-Standalone-JAR und `configuration/scenarios.xml`
      pruefen. Der Release-Verifier muss beide Programme aus dem Paket starten.
- [ ] Der Einstellungsstatus und der exportierte Policy-Block muessen Temurin
      JRE `21.0.12+8` nennen. Eine abweichende Runtime darf die Readiness nicht
      freigeben.
- [ ] Eine vollstaendige finalisierte Rechnung mit `E-Rechnung pruefen`
      validieren. Danach muessen XML sowie XML- und HTML-Pruefbericht geoeffnet
      werden koennen und der Rechnungsstatus muss den dokumentbezogenen
      Pruefbeleg anzeigen.
- [ ] Eine Datensicherung nach erfolgreicher E-Rechnungspruefung exportieren.
      `schemaVersion: 13` sowie genau drei `eInvoiceFiles` fuer die Rechnung
      pruefen. Sicherung einspielen und anschliessend XML und Pruefbericht
      erneut oeffnen.
- [ ] Je eine Sicherung mit fehlender Pruefdatei, veraendertem `dataBase64`,
      falschem SHA-256 und doppelter Dateiart einspielen. Der Import darf den
      Nachweis nicht weiter als gueltig fuehren; die Rechnung muss wieder
      `E-Rechnung pruefen` anbieten und einen verstaendlichen Dateihinweis
      anzeigen.
- [ ] Ein Backup bis Schema 10 mit gespeicherten alten Pruefpfaden einspielen.
      Die Rechnungsdaten bleiben erhalten, der nicht mitgesicherte
      E-Rechnungsnachweis wird jedoch sicher deaktiviert.
- [ ] Unter `Rechnungsdaten` die Zahlungsart `SEPA-Ueberweisung` auswaehlen.
      Mit einer gueltigen IBAN darf der Einzel-Export weder
      `payment_means_missing` noch `payment_account_invalid` melden. Eine
      absichtlich ungueltige IBAN muss als offener Readiness-Punkt erscheinen.
- [ ] Unter `Rechnungsdaten` die Firmenanschrift getrennt als Strasse, PLZ,
      Ort und zweistelligen ISO-Laendercode erfassen. Nach Reload muessen alle
      vier Felder erhalten bleiben.
- [ ] Einen Kunden mit derselben strukturierten Anschrift erfassen, einem
      angenommenen Angebot zuordnen und daraus eine Rechnung erstellen. Der
      Einzel-Export muss Verkaeufer- und Kaeuferanschrift unter
      `postalAddress` enthalten und darf weder `seller_address_incomplete`
      noch `buyer_address_incomplete` melden.
- [ ] Einen alten Datensatz mit ausschliesslich mehrzeiligem Adressfreitext
      einspielen. Er muss weiter druckbar sein, darf aber ohne manuelle
      Strukturierung nicht als E-Rechnungs-bereit gelten.
- [ ] Die weiteren Anforderungen sind in
      `docs/COMPLIANCE_AND_BANKING_ROADMAP.md` dokumentiert und werden vor
      produktiver Freigabe separat geprueft.

## Update-Panel

- Die automatische Installer-QA startet bereits den nativen Electron-
  Update-Check und erwartet den lokalen Desktop-Version-Hinweis statt eines
  technischen Endpoint-Fehlers.
- [ ] Einstellungen oeffnen.
- [ ] Update-Panel oeffnen oder pruefen.
- [ ] Update-Check ausloesen, falls verfuegbar.
- [ ] Fehlender Update-Endpoint wird als freundliche lokale Einschraenkung
      gezeigt, nicht als JSON-Parse-Fehler oder Crash-Screen.
- [ ] Nach dem Update-Check tritt kein App-Crash auf.

## Responsive Visuelle QA

- [ ] 1366x768 Desktop: Login, Dashboard, Sidebar, Moduluebersichten, Listen,
      Einstellungen, Dialoge.
- [ ] 1920x1080 Desktop: Login, Dashboard, Sidebar, Moduluebersichten, Listen,
      Einstellungen, Dialoge.
- [ ] 768px Tablet: Sidebar/Navigation, Dashboard, Moduluebersichten, Listen,
      Einstellungen, Dialoge.
- [ ] 390px Mobile: Login, Hauptflow, Navigation, Moduluebersichten,
      Einstellungen, Dialoge.
- [ ] Primaertexte und Buttons ueberlappen bei den geprueften Breiten nicht.

## Unternehmenssteuerung Und Freigaben

- [ ] Im Dashboard sicher, erwartet und maximal fuer Konstruktion, Werkstatt
      und Montage gegen die planbaren Mitarbeiterstunden pruefen.
- [ ] Zwei oder mehr offene grosse Angebote im Mehrfachgewinn-Szenario
      auswaehlen und zusaetzliche Engpasswochen nachvollziehen.
- [ ] Monatsvolumen, Monatsbedarf sowie Soll-/Ist-Endtermine mit den
      Quelldaten in Angeboten und Projekten abgleichen.
- [ ] Eine Planungswoche als Vertrieb, Kalkulation und Projektleitung mit
      Verantwortlichem freigeben und nach Reload erneut pruefen.
- [ ] Danach Stunden, Termin, Risiko oder Abwesenheit aendern. Alle betroffenen
      alten Freigaben muessen als `Daten geaendert` erscheinen.
- [ ] Gewonnenes Angebot ohne aktuelle Freigaben als Projekt uebernehmen. Die
      Anlage muss blockiert sein und die fehlenden Rollen nennen.
- [ ] Alle drei Rollen fuer die Ausfuehrungswoche freigeben und die
      Projektuebernahme wiederholen. Es darf genau ein Projekt entstehen.
- [ ] Wochenexport herunterladen und Spaltenfolge, Bereichswerte sowie den
      Freigabestand in der CSV pruefen.
- [ ] Backup mit Wochenfreigaben exportieren, Daten zuruecksetzen und das
      Backup einspielen. Verantwortliche und Freigabestaende muessen erhalten
      bleiben; bei geaenderten Planungsdaten duerfen sie nicht wieder gueltig
      werden.

## Persönliche Arbeitspaketplanung

- [ ] Unter `Projekte` einen Phasenplan öffnen und ein Arbeitspaket bearbeiten.
- [ ] Benötigte Qualifikationen kommagetrennt eintragen. Mitarbeiter ohne alle
      Anforderungen dürfen nicht neu zuweisbar sein.
- [ ] Einen qualifizierten Mitarbeiter auswählen und dessen Planstunden auf
      zwei Mitarbeiter verteilen. Offene und zugewiesene Stunden müssen
      nachvollziehbar angezeigt werden.
- [ ] Mehr Stunden als die Planstunden des Arbeitspakets verteilen. Die
      Überplanung muss sichtbar sein und `Übernehmen` blockieren.
- [ ] Bereich oder Qualifikationen einer bereits zugewiesenen Phase ändern.
      Ungültige Altzuweisungen müssen erklärt und entfernbar sein.
- [ ] Speichern, App neu laden und Phase erneut öffnen. Anforderungen,
      Mitarbeiter und Stunden müssen erhalten bleiben.
- [ ] Im Tab `Personal` dieselbe Zuweisung je Kalenderwoche gegen die planbaren
      Mitarbeiterstunden prüfen.
- [ ] Urlaub oder Krankheit für den Mitarbeiter ergänzen. Planbare Stunden und
      Rest müssen sinken; eine negative Bilanz muss als `Engpass` erscheinen.
- [ ] Bei 768 und 390 Pixeln prüfen: Tabs und Dialogtexte dürfen nicht
      überlaufen, breite Tabellen müssen ausschließlich intern scrollen und
      `Übernehmen` muss erreichbar bleiben.

## Ist-Stunden und Plan-Ist-Nachkalkulation

- [ ] Unter `Projekte > Ist/Kosten` eine Projektphase, einen aktiven
      Mitarbeiter, Leistungsdatum, Stunden und Tätigkeitsnotiz erfassen.
- [ ] Eintrag bearbeiten, App neu laden und prüfen, dass der geänderte Wert
      erhalten bleibt.
- [ ] Im Tab `Plan/Ist` Planstunden, Ist-Stunden, Differenz Ist minus Plan und
      Planverbrauch mit der gewählten Projektphase abgleichen.
- [ ] Im Mitarbeiterstamm einen internen Vollkostensatz pflegen. Neue
      Plan-Zuweisung und neue Ist-Buchung muessen diesen Satz als Snapshot im
      Backup enthalten.
- [ ] Den Mitarbeitersatz danach aendern und bestehende Zuweisung sowie
      Ist-Eintrag bearbeiten. Deren Satz-Snapshots und bisherige Kosten duerfen
      sich nicht rueckwirkend aendern.
- [ ] Eine Phase mit fehlendem Plan- oder Ist-Satz pruefen. Bewertete
      Teilkosten und Stundenabdeckung muessen sichtbar bleiben, die
      Kostenabweichung muss aber `Nicht verfügbar` anzeigen.
- [ ] Eine vollstaendig zugewiesene Phase und alle Ist-Stunden mit Saetzen
      erfassen. Plan-, Ist-Personalkosten und Differenz Ist minus Plan gegen
      eine manuelle Kontrollrechnung pruefen.
- [ ] Für denselben Mitarbeiter und Tag mehrere Einträge mit insgesamt mehr
      als 24 Stunden versuchen. Der Dialog muss die bereits erfassten Stunden
      nennen und `Speichern` blockieren.
- [ ] Ist-Stunden nur mit einem Mitarbeiter eines unpassenden Bereichs
      versuchen. Er darf im Auswahlfeld der Phase nicht angeboten werden.
- [ ] Einen Eintrag löschen, Löschbestätigung abbrechen und erneut öffnen.
      Erst die ausdrückliche Bestätigung darf den Eintrag entfernen.
- [ ] Ein Projekt oder einen Mitarbeiter mit historischen Ist-Stunden löschen.
      Die App muss den Vorgang blockieren und Pausieren, Abschließen oder
      Inaktivsetzen empfehlen.
- [ ] Backup mit Ist-Stunden exportieren, lokale Daten zurücksetzen und
      Backup wieder einspielen. Einträge und Plan-Ist-Auswertung müssen
      vollständig wiederhergestellt werden.
- [ ] Bei 390 Pixeln Tabs, Plan-Ist-Kennzahlen, interne Tabellen und den
      Erfassungsdialog einschließlich Tageslimit-Hinweis prüfen.
- [ ] Sicherstellen, dass die Oberfläche keine Nutzung für Lohnabrechnung,
      gesetzlichen Arbeitszeitnachweis oder GoBD-Konformität behauptet.
- [ ] Sicherstellen, dass Personalkosten nicht als vollstaendige
      Projektergebnis-, Material-, Maschinen-, Fremdleistungs- oder
      Gewinnrechnung bezeichnet werden.
- [ ] Lokales Backup mit internen Saetzen nur an einem geschuetzten Ort
      ablegen; die Beta bietet noch keine Verschluesselung dieser Werte.

## Direktkosten und Gesamtkosten

- [ ] In einer Projektphase Netto-Budgets für Material, Maschinen/Geräte und
      Fremdleistungen pflegen. Leer und ausdrücklich 0 Euro müssen nach Reload
      unterscheidbar bleiben.
- [ ] Unter `Projekte > Ist/Kosten` je Kostenart einen Eintrag mit Phase,
      Leistungsdatum, Beschreibung, Nettobetrag, Lieferant und Referenz
      erfassen, bearbeiten und nach Reload wiederfinden.
- [ ] Einen Direktkosteneintrag löschen. Erst die ausdrückliche Bestätigung
      darf den Eintrag dauerhaft entfernen.
- [ ] Im Tab `Plan/Ist` Plan, Ist und Budgetabdeckung je Kostenart gegen eine
      manuelle Kontrollrechnung prüfen.
- [ ] Bei einer Phase ein Direktkostenbudget leer lassen. Die Kostenabweichung
      und die Gesamtabweichung müssen `Nicht verfügbar` anzeigen.
- [ ] Alle Phasenbudgets und Personalkostensätze vollständig pflegen. Erst dann
      darf die Gesamtabweichung aus Personal- und Direktkosten erscheinen.
- [ ] Ein Projekt mit historischen Direktkosten löschen. Die App muss das
      Löschen blockieren und Pausieren oder Abschließen empfehlen.
- [ ] Backup exportieren, lokale Daten zurücksetzen und wiederherstellen.
      Phasenbudgets und Direktkosteneinträge müssen vollständig erhalten sein.
- [ ] Bei 390 Pixeln Erfassungsdialog und Kostenlisten prüfen. Die Seite darf
      nicht horizontal überlaufen; breite Tabellen scrollen nur intern.
- [ ] Sicherstellen, dass die Oberfläche weder Buchhaltung noch GoBD-konforme
      Belegarchivierung für diese Einträge behauptet.
- [ ] Auftragswert netto, Plankosten und Plan-Deckungsbeitrag gegen eine
      manuelle Kontrollrechnung prüfen. Die angezeigte Marge muss sich auf den
      Netto-Auftragswert beziehen.
- [ ] Einen Planstundensatz oder ein Phasenbudget entfernen. Plankosten müssen
      als `Teilbewertet` erscheinen; Plan-Deckungsbeitrag, Planmarge und
      Kostenverbrauch dürfen nicht berechnet werden.
- [ ] Ein laufendes Projekt mit vollständig bewerteten Ist-Kosten prüfen. Die
      Oberfläche muss `Ist-Kosten bisher` und `Nach Projektabschluss` zeigen,
      nicht einen endgültigen Ist-Gewinn.
- [ ] Projekt und alle Phasen abschließen und sämtliche Ist-Stunden bewerten.
      Ist-Deckungsbeitrag, Istmarge und Kostenverbrauch gegen eine manuelle
      Kontrollrechnung prüfen.
- [ ] Dem Projekt eine finalisierte offene und eine vollständig bezahlte
      Rechnung zuordnen. `Fakturiert netto`, `Bezahlt netto`, `Offen netto`
      und `Noch nicht fakturiert netto` gegen den Auftragswert prüfen.
- [ ] Einen Rechnungsentwurf zum Projekt anlegen. Er darf den
      Abrechnungsstand nicht verändern.
- [ ] Eine Gutschrift zu einer finalisierten Projektrechnung anlegen. Der
      fakturierte und offene Nettostand muss sich um den Gutschriftsbetrag
      verringern.
- [ ] Eine Zahlungsbestätigung stornieren. Der Betrag muss nach Reload wieder
      im offenen Projektstand erscheinen.
- [ ] Eine finalisierte Projektrechnung ohne belastbaren Nettobetrag prüfen.
      Die Ansicht muss eine Warnung zeigen und darf den fehlenden Betrag nicht
      als 0 Euro interpretieren.
- [ ] Bei 768 und 390 Pixeln prüfen, dass die vier Abrechnungskennzahlen lesbar
      bleiben und die Seite nicht horizontal überläuft.
- [ ] Sicherstellen, dass der Hinweis auf noch nicht getrennt geführte
      Teilzahlungen und ausgezahlte Gutschriften sichtbar bleibt.

## Bereinigung

- [ ] Bauplan Buddy ueber Windows Apps oder generierten Uninstaller entfernen.
- [ ] Pruefen, dass keine Testinstallation in
      `%LOCALAPPDATA%\Programs\bauplan-buddy` verbleibt.
- [ ] Exportierte Backups, Angebots-/Rechnungsdateien und Supportbericht
      archivieren, falls sie als Release-Nachweis gebraucht werden.

## Ergebnis

- [ ] Bestanden
- [ ] Bestanden mit bekannten Einschraenkungen
- [ ] Fehlgeschlagen

Notizen:

```text

```

# E-Rechnung

- In `Einstellungen > Rechnungsdaten` Unternehmen, strukturierte Anschrift,
  Steuernummer/USt-IdNr., Telefonnummer, elektronische Adresse und Scheme,
  XRechnung 3.0.2, IBAN und Zahlungsart vollständig erfassen.
- Eine Rechnung mit Empfängeranschrift, elektronischer Adresse und Scheme,
  Leitweg-ID/Käuferreferenz, Leistungsdatum sowie mindestens einer
  kalkulierten Position finalisieren.
- `E-Rechnung prüfen` wählen. Der Status muss erst nach einem akzeptierten
  KoSIT-Bericht grün werden.
- `E-Rechnungs-XML` und `Prüfbericht` öffnen. Rechnungsnummer, Parteien,
  Summen und SHA-256-Dokumentbezug kontrollieren.
- Eine unvollständige Rechnung prüfen. XML-Erzeugung oder KoSIT-Prüfung muss
  blockieren; der Bereitschaftsstatus darf nicht grün werden.
- App schließen und neu starten. Nachweisstatus sowie beide Öffnen-Aktionen
  müssen erhalten bleiben.

# Firmenarchiv und Lernprüfung

- Unter `Angebote` ein Firmenarchiv als ZIP auswählen.
- Dateianzahl, entpackte Größe und erkannte Projektquellen prüfen.
- Unvollständige Projekte dürfen nicht als Lernprüfung vorgemerkt werden.
- Vollständiges Projekt vormerken und Status `Vorgemerkt` prüfen.
- App neu laden und die Lernprüfung unter `Offene Lernprüfungen` öffnen.
- `Quellen analysieren` wählen und dasselbe ZIP erneut auswählen.
- Prüfen, dass nur LV-, Kalkulations- und Auftragsquellen angezeigt werden.
- Eine LV-Position bestätigen, eine andere verwerfen und die App neu laden.
  Beide Entscheidungen müssen erhalten bleiben; kein Angebotspreis darf sich
  automatisch ändern.
- `Quellenprüfung abschließen` muss bei offenen Positionen oder einer
  fehlgeschlagenen Quelle gesperrt bleiben.
- Alle Vorschläge entscheiden und die Quellenprüfung abschließen.
  Positionszuordnung und kaufmännische Freigabe müssen weiterhin offen sein.
- Für jede bestätigte LV-Position eine Kalkulationsquelle auswählen. Prüfen,
  dass der Fortschritt von `0 von n` bis `n von n` nachvollziehbar steigt.
- Dieselbe Kalkulationsquelle zwei Positionen zuordnen und den sichtbaren
  Hinweis auf Mehrfachzuordnung kontrollieren.
- Eine Zuordnung wieder leeren. `Positionszuordnung abschließen` muss sofort
  gesperrt sein.
- Alle bestätigten Positionen zuordnen und die Positionszuordnung abschließen.
  Die kaufmännische Freigabe muss offen bleiben und kein Angebotswert darf sich
  verändern.
- Einen eindeutig beschrifteten Einheitspreis bestätigen und eine erkannte
  Projekt-/Vertragssumme verwerfen. Erst nach Entscheidung aller Prüfwerte darf
  `Kaufmännische Prüfung abschließen` bedienbar sein.
- Prüfen, dass nur der bestätigte Einheitspreis als lokaler Erfahrungswert
  gespeichert wird. Projekt-, Auftrags- und Gesamtsummen dürfen niemals als
  Positionspreis gelernt werden.
- Eine passende Positionssumme bestätigen. Die Oberfläche muss
  `Menge × Einheitspreis` als rechnerisch plausibel ausweisen und genau einen
  Erfahrungswert erzeugen.
- Eine um mehr als 0,5 Prozent abweichende Positionssumme bestätigen. Der
  rechnerische Konflikt muss mit erwartetem und erkanntem Betrag sichtbar sein;
  die Lernprüfung darf abgeschlossen werden, aber keinen Preis lernen.
- Zwei Einheitspreise oder zwei Positionssummen derselben Kalkulationsquelle
  aktiv lassen. Die Mehrdeutigkeit muss sichtbar sein und jeden Lerndatensatz
  aus dieser Quelle sperren.
- Dieselbe Kalkulationsquelle zwei bestätigten LV-Positionen zuordnen. Auch ein
  bestätigter Einheitspreis darf wegen der Mehrfachzuordnung keinen
  Erfahrungswert erzeugen.
- App neu laden und prüfen, dass der Erfahrungswert bei einer fachlich passenden
  Position nur als Vorschlag erscheint. Ohne bewusste Übernahme dürfen sich
  Kalkulation und Angebot nicht ändern.
- Beim Vorschlag Projektquelle, Freigabedatum, Preisalter, Zahl der
  Vergleichsquellen und gegebenenfalls Ausreißerwarnung prüfen.
- `Vorschlag übernehmen` wählen, Änderungen erneut prüfen und den
  Angebotsentwurf anlegen. Am Angebot muss die Kalkulationsherkunft mit OZ,
  Einheitspreis und Firmenarchivquelle sichtbar und nach Reload erhalten sein.
- Vor dem Anlegen einen übernommenen Preis oder die LV-Position manuell ändern.
  Die alte Kalkulationsherkunft darf nicht am Angebot gespeichert werden.
- Nach dem Anlegen die Lernprüfung löschen. Der Preis darf nicht mehr als neuer
  Vorschlag erscheinen; der historische Herkunftssnapshot am bestehenden
  Angebot muss erhalten bleiben.
- Eine Position vollständig mit Material, Lohn, Gerät/Nachunternehmer,
  Gemeinkosten, Risiko und Marge kalkulieren. Am Angebot müssen direkte Kosten,
  Plankosten, Verkauf und Deckungsbeitrag nachvollziehbar erscheinen.
- Eine Position nur mit direktem Einheitspreis anlegen. Die interne Kalkulation
  muss `Deckungsbeitrag nicht belastbar` anzeigen und darf keine Marge erfinden.
- Angebotspositionen nachträglich ändern. Der alte Kalkulationssnapshot und die
  dazugehörige Kalkulationsherkunft dürfen danach nicht weiter angezeigt werden.
- Eine freigegebene Lernprüfung löschen. Der zugehörige
  `archive-experience-*`-Wert muss nach der Bestätigung und nach Reload aus dem
  lokalen Vorschlagsspeicher verschwunden sein.
- Eine freigegebene Lernprüfung zusammen mit ihrem Erfahrungswert sichern,
  löschen und die Sicherung einspielen. Prüfung, Freigabestatus und Preis müssen
  gemeinsam zurückkehren; nach erneutem Löschen müssen beide verschwinden.
- Ein Backup mit einer unvollständigen oder manipulierten Lernprüfung einspielen.
  Der Import muss vor der Bestätigungsfrage blockieren und darf aktuelle lokale
  Daten nicht verändern.
- Ein Backup bis Schema 9 ohne `companyArchiveReviews` einspielen. Es muss
  kompatibel bleiben, darf aber keine darin verwaisten Archivpreise aktivieren.
- Vor der Löschung zusätzlich eine manuelle Kalkulationsvorlage und eine
  reguläre Projekterfahrung speichern. Beide müssen nach der Archivbereinigung
  unverändert verfügbar bleiben.
- App neu laden und Quellenentscheidungen sowie Zuordnungen kontrollieren.
- Eine bestätigte LV-Position nachträglich verwerfen. Quellenprüfung,
  Positionszuordnung und kaufmännische Freigabe müssen zurückgesetzt werden.
- Bei 390 Pixeln prüfen, dass Positionsnavigation und Entscheidungen vollständig
  bedienbar sind, die Kalkulationsauswahl vollständig erreichbar bleibt und die
  Seite nicht horizontal überläuft.
- Quellenprüfung, Positionszuordnung und kaufmännische Freigabe müssen getrennt
  als offen angezeigt werden. Vorhandene Angebots- und Kalkulationsdaten dürfen
  sich nicht automatisch ändern.
- Prüfdatei exportieren und kontrollieren, dass sie Quellenverweise, aber keine
  ungeprüft übernommenen Preise enthält.
- Lernprüfung löschen, Bestätigungsdialog abbrechen und Bestand prüfen. Danach
  erneut löschen, bestätigen und prüfen, dass Quelldateien und Geschäftsdaten
  unverändert bleiben. Ein zuvor aus genau dieser Prüfung freigegebener
  Archiv-Erfahrungswert muss dabei widerrufen werden.

# Dokumentdateien und Löschschutz

- Eine Datei importieren, App neu starten und die Datei aus der Dokumentliste
  öffnen. Status `Importiert`, Dateigröße und Zuordnungen müssen erhalten sein.
- Die importierte Datei neu zuordnen. Die neue Datei muss geöffnet werden; die
  vorherige app-eigene Kopie darf nicht im Ordner `Dokumente\Bauplan Buddy`
  zurückbleiben.
- Den importierten Dokumenteintrag löschen und bestätigen. Metadaten und
  app-eigene Dateikopie müssen entfernt sein.
- Eine Datei außerhalb des Bauplan-Buddy-Ordners verlinken und anschließend
  den Dokumenteintrag löschen. Die Originaldatei muss unverändert vorhanden
  und weiterhin außerhalb der App zu öffnen sein.
- Eine verlinkte Datei verschieben, in der App öffnen und den Zustand
  `Datei fehlt` prüfen. Danach neu zuordnen; die App darf die Originaldatei
  weder kopieren noch löschen.
- Bei absichtlich vollem lokalen Speicher einen Import versuchen. Es darf kein
  Dokumenteintrag erscheinen und keine neue Dateikopie im app-eigenen Ordner
  zurückbleiben.
- Einen Reset mit einem importierten Dokument zuerst abbrechen. Eintrag und
  app-eigene Kopie müssen erhalten bleiben. Danach bestätigen; beide müssen
  entfernt werden, verlinkte Originaldateien bleiben unangetastet.
- Einen Restore mit Dokumentdatei bei absichtlich blockierter
  Workspace-Speicherung ausführen. Die während des Restore erzeugte Kopie muss
  wieder entfernt werden und der vorherige Workspace muss sichtbar bleiben.

# Atomarer Restore und E-Rechnungsdateien

- Vor dem Restore in Workspace, Nummernkreis, Drucklayout, Rechnungsprofil,
  Kalkulationsprofil, Audit-Journal und Bankimport jeweils erkennbare lokale
  Werte anlegen. Einen Schreibfehler beim Einspielen simulieren; danach muessen
  alle alten Werte erhalten sein und kein Bereich darf bereits den neuen Stand
  zeigen.
- Eine Sicherung mit vollstaendigem E-Rechnungsnachweis einspielen. Rechnung,
  XML, XML-Pruefbericht und HTML-Pruefbericht muessen danach erneut verfuegbar
  und aus der App zu oeffnen sein.
- Beim selben Restore den zweiten Dateischreibvorgang fehlschlagen lassen. Die
  erste Teilkopie darf nicht im app-eigenen Ordner zurueckbleiben; die Rechnung
  bleibt erhalten, der unvollstaendige Nachweis wird deaktiviert und die App
  zeigt einen konkreten Dateihinweis.
- Einen bestaetigten Reset mit importiertem Dokument und lokalem
  E-Rechnungsnachweis ausfuehren. Erst nach erfolgreicher Datenumstellung duerfen
  die app-eigenen Dateien entfernt werden. Verlinkte Originaldateien bleiben
  unveraendert.
- Einen Loeschversuch fuer einen Pfad ausserhalb von `Dokumente\Bauplan Buddy`
  und ausserhalb des E-Rechnungs-Pruefordners pruefen. Die Desktop-IPC muss den
  Zugriff ablehnen; Ordnerwurzeln, Verzeichnisse und Symlinks duerfen ebenfalls
  nicht geloescht werden.

# IPC und Fenstergrenzen

- Hauptfenster starten und Update-Status, Dateiauswahl, Dokumentoeffnung,
  Supportbericht sowie E-Rechnungsvalidator aufrufen. Die normalen
  Hauptframe-Aufrufe muessen weiter funktionieren.
- Eine unterstuetzte Auslagerungsansicht oeffnen und deren erlaubte
  Desktop-Aktion pruefen. Das registrierte Bauplan-Buddy-Fenster muss Zugriff
  behalten.
- Navigation zu einer fremden Origin und ein neues Browserfenster versuchen.
  Die App darf die fremde Seite nicht intern laden; erlaubte HTTPS-Ziele werden
  nur extern geoeffnet.
- In einem eingebetteten Frame oder fremden WebContents einen IPC-Aufruf
  simulieren. Der Handler muss vor jeder Nebenwirkung mit
  `untrusted_sender` ablehnen.

# Lokaler Renderer-Server

- Die Desktop-App mehrfach nacheinander starten und beenden. Jeder Start muss
  ohne Portkonflikt bis zur normalen Oberflaeche gelangen.
- Nach einem nativen App-Neustart muessen Login und zuvor angelegte lokale
  Projekte erhalten bleiben. Dieser Fall wird zusaetzlich im isolierten
  Electron-Profil des Installer-Smokes automatisiert geprueft.
- Testweise Port `43877` mit einem anderen lokalen Prozess belegen und die App
  ohne gesetzte `BAUPLAN_DESKTOP_RENDERER_PORT`-Variable starten. Sie muss eine
  konkrete Startfehlermeldung zum belegten lokalen Port zeigen und darf nicht
  mit einem scheinbar leeren Datenstand auf eine andere Origin ausweichen.
- `npm run smoke:desktop:win:unpacked` ausfuehren. Das Gate muss erfolgreichen
  IPC-Ping sowie blockierte `POST`- und Fremd-Host-Anfragen melden.

# Renderer-Berechtigungen

- `npm run smoke:desktop:win:unpacked` ausfuehren und pruefen, dass neben IPC
  und HTTP auch die Permission-Grenze erfolgreich gemeldet wird.
- Eine normale Kopieraktion aus der sichtbaren App ausfuehren. Sicheres
  Schreiben in die Zwischenablage muss weiter funktionieren.
- Kamera, Mikrofon, Standort und Browser-Benachrichtigung aus dem Renderer
  testweise anfordern. Es darf kein unkontrollierter Systemdialog erscheinen;
  die Berechtigung muss abgewiesen werden.
- Eine Auslagerungsansicht oeffnen und pruefen, dass sie normal rendert, aber
  weder Node-`require` noch eingebettete WebViews verwenden kann.

# Lokale Dateifreigaben

- Eine Datei ausserhalb von `Dokumente\Bauplan Buddy` ueber "Datei verlinken"
  auswaehlen, oeffnen, die App neu starten und erneut oeffnen. Nur diese exakte
  Datei muss ohne erneuten Dialog verfuegbar bleiben.
- Eine Nachbardatei im selben Ordner ohne Dateidialog ueber die IPC anzufragen
  versuchen. Lesen, Existenzpruefung und Oeffnen muessen mit
  `path_not_allowed` abgewiesen werden.
- Eine Verknuepfung aus einer aelteren Beta ohne gespeicherte Freigabe oeffnen.
  Die App muss zur einmaligen Neu-Zuordnung auffordern; nach der Auswahl muss
  die Freigabe auch nach Neustart bestehen.
- Einen Ordner und einen Symlink als Lese-/Oeffnungsziel pruefen. Beide duerfen
  nicht als regulaere Dokumentdatei akzeptiert werden.
- Eine verlinkte Datei neu zuordnen und anschliessend den Dokumenteintrag
  loeschen. Die jeweils alte Pfadfreigabe muss danach auch ueber direkten IPC-
  Zugriff mit `path_not_allowed` abgewiesen werden.
- Im nativen Dateidialog und ueber direkte IPC pruefen, dass `.exe`, `.cmd`,
  `.bat`, `.ps1`, `.js`, `.url` und `.lnk` weder freigegeben noch geschrieben
  oder ueber `openPath` gestartet werden. PDF, DOCX, XLSX, Bilder, GAEB sowie
  app-eigene XML-/HTML-Pruefberichte muessen weiter funktionieren.

# Content Security Policy

- `npm run smoke:desktop:win:unpacked` ausfuehren. Das Gate muss auch die
  CSP-/Nonce-Grenze erfolgreich melden.
- Login, Dashboard und Einstellungen aus der gepackten App oeffnen. Es darf
  keine leere Startseite und keinen Hinweis auf blockierte notwendige
  Inline-Skripte geben.
- Den Renderer-CSP-Header pruefen: `script-src` muss einen Nonce enthalten und
  darf dort kein `unsafe-inline` mehr erlauben.
- Start-/Recovery-Aktionen sowie die Drucker-Einstellungen in der Druckansicht
  separat pruefen. Alle Aktionen muessen ohne Inline-Eventattribute
  funktionieren; `script-src-attr` muss auf `none` stehen.
- Die App einmal ohne Netzwerk starten. Login, Navigation und Druckansicht
  muessen mit der lokalen Systemschrift ohne Layoutsprung funktionieren. Im
  CSP-Header und Netzwerkprotokoll duerfen keine Google-Font-Ziele erscheinen.

# Datenschutz der Desktop-Diagnostik

- Unter `Einstellungen > Desktop-Update und Diagnose` die Diagnose laden. Als
  Logdatei darf nur `bauplan-buddy-desktop.log`, kein absoluter Benutzerpfad,
  erscheinen.
- In der Entwicklerkonsole testweise eine E-Mail-Adresse, IBAN und einen URL-
  Parameter ausgeben. Diese Renderer-Meldung darf nicht im Hauptprozess-Log
  erscheinen.
- Einen technischen Startfehler mit einem lokalen Pfad simulieren. Im Log muss
  der Pfad als `[local-path]` erscheinen; E-Mail-, IBAN- und URL-Geheimnisse
  muessen entsprechend bereinigt sein.

# Renderer-Startgrenze

- Die gepackte EXE einmal mit gesetzter Umgebungsvariable
  `ELECTRON_START_URL=https://example.com/renderer` starten. Die App muss
  weiterhin von `http://127.0.0.1:43877` laden und die Diagnose
  muss `Runtime: Gepackt` anzeigen.
- Im ungepackten Entwicklungsmodus sind nur `http://localhost:<Port>` und
  `http://127.0.0.1:<Port>` zulaessig. Fremde Hosts, HTTPS, `file://`, URLs ohne
  Port und URLs mit Benutzername oder Passwort duerfen nicht als Renderer-
  Ursprung akzeptiert werden.

# Auslagerungsfenster und Benachrichtigungen

- Denselben Dialog zweimal als eigenes Programmfenster oeffnen. Der zweite
  Aufruf muss das vorhandene Fenster fokussieren und darf kein Duplikat
  erzeugen.
- Vier unterschiedliche Auslagerungsfenster oeffnen und ein fuenftes anfordern.
  Der Ursprungsdialog muss offen bleiben und die Meldung zum Schliessen eines
  vorhandenen Fensters anzeigen.
- Mehr als drei Desktop-Benachrichtigungen innerhalb von zehn Sekunden
  anfordern. Weitere Aufrufe muessen mit `rate_limited` abgewiesen werden; nach
  Ablauf des Zeitfensters muss eine neue Benachrichtigung wieder moeglich sein.

# Desktop-Updater

- Ohne vorher erfolgreich erkanntes Update muss `Update herunterladen`
  deaktiviert sein. Direkte IPC-Aufrufe muessen `no_update_available` liefern.
- Zwei parallele Update-Checks oder Downloads ausloesen. Der zweite Aufruf muss
  mit `operation_in_progress` enden und darf keinen zweiten Netzwerkauftrag
  starten.
- Updater-Testmetadaten mit Download-URL und HTML-Release-Notes einspeisen. Im
  Renderer duerfen nur Version und optionales ISO-Freigabedatum ankommen.
- Fehler vom Update-Server duerfen in der UI keine URL, lokale Pfade oder rohe
  Serverantwort zeigen. Das bereinigte Hauptprozess-Log darf ebenfalls keine
  URL-Parameter enthalten.
- `npm run release:beta:docs` muss fehlschlagen, sobald Provider oder URL in
  `package.json` von `https://updates.bauplanbuddy.com/desktop` abweichen.

# E-Rechnungsdateien und lokale Grenzen

- Eine vom KoSIT-Validator abgelehnte Rechnung pruefen. Es darf kein positiver
  Nachweis am Rechnungsdatensatz entstehen; die drei temporaeren Dateien des
  Laufs muessen entfernt werden. Die Meldung darf nicht behaupten, ein Bericht
  sei dauerhaft gespeichert.
- Einen erfolgreichen Lauf bei simuliert vollem LocalStorage ausfuehren. Der
  Rechnungsstand und das Audit-Journal muessen unveraendert bleiben und die neu
  erzeugten XML-/Berichtsdateien muessen bereinigt werden.
- Eine bereits erfolgreich gepruefte Rechnung erneut pruefen. Erst nach dem
  erfolgreichen neuen Daten-/Audit-Commit muessen die drei alten Dateien
  entfernt werden; bei einem Commit-Fehler muessen die alten erhalten bleiben.
- Leere, symbolisch verlinkte oder ueber 20 MiB grosse XML-/HTML-Pruefberichte
  muessen den Lauf mit einer technischen Fehlermeldung verwerfen.
- Das Hauptprozess-Log waehrend eines langen Testlaufs beobachten. Es darf
  512 KiB nicht ueberschreiten und muss beim Begrenzen eine technische
  Markierungszeile hinterlassen.
- Im entpackten Testbuild eine Datei unter `resources/einvoice-validator`
  veraendern oder hinzufuegen und die App neu starten. Der Validatorstatus muss
  die Runtime als nicht verfuegbar melden und darf keinen Java-Prozess starten.
- `runtime-state.json` testweise mit einer anderen KoSIT-Version oder einem
  Pfadwert versehen. Die Policy-Pruefung muss geschlossen fehlschlagen; nach
  Wiederherstellung des unveraenderten Release-Verzeichnisses muss der
  offizielle Runtime-Smoke wieder gruen laufen.

# Arbeitslisten und responsive Hierarchie

- [ ] Bei Projekte, Kunden, Angebote, Rechnungen, Kalender und Dokumente
  kontrollieren: Nach Anlegen/Suche/Filter muss die konkrete Datensatzliste
  vor Status-, Summen- oder Kontextauswertungen erscheinen.
- [ ] Angebote bei 390 Pixeln öffnen: Der erste vorhandene Angebotsdatensatz
  muss ohne Durchscrollen der Firmenarchiv-, LV- und Kalkulationswerkzeuge
  erreichbar sein. Die Spezialwerkzeuge müssen weiter unterhalb der
  Angebotsauswertung vorhanden sein.
- [ ] Rechnungen bei 390 Pixeln öffnen: Der erste Beleg, Überfälligkeit und
  fehlende Pflichtangaben müssen vor der Rechnungsstatus-Auswertung sichtbar
  werden. Es darf kein horizontaler Seitenüberlauf entstehen.
- [ ] Unter `Einstellungen > Drucklayout` bei 1366, 768 und 390 Pixeln Logo,
  Briefkopf, Brieffuß, Papierformat, Ausrichtung und Ränder prüfen. Vorschau
  und Druckaktion müssen mit und ohne Logo bedienbar bleiben.
- [ ] In der installierten Electron-App Drucklayout-Vorschau, Angebotsdruck und
  Rechnungsdruck öffnen. Der automatisierte Installer-Smoke prüft Fenster,
  Inhalt und Druckbefehl; hier zusätzlich den sichtbaren nativen Windows-
  Druckdialog, Druckerauswahl, Papierfach und Skalierung manuell kontrollieren.

# Rechnungs-Audit bei Datensicherungen

- Eine finalisierte Rechnung inklusive passendem Audit-Ereignis sichern und
  wiederherstellen. Rechnung, Nummer, Finalisierungszeitpunkt und Journal
  muessen erhalten bleiben.
- In einer Kopie der Sicherung das Ereignis `invoice.finalized` entfernen,
  ohne die Rechnung zu aendern. Der Import muss vor dem Bestaetigungsdialog
  mit einem Hinweis auf unvollstaendige Audit-Nachweise abbrechen und darf
  keine Dokument- oder E-Rechnungsdatei schreiben.
- Eine Sicherung mit doppelter Rechnungsnummer, zwei Gutschriften zur selben
  Ausgangsrechnung oder einem Zahlungszeitpunkt ohne
  `invoice.payment_confirmed` einspielen. Jeder Fall muss fail-closed enden.
- Nach mehr als 1.000 protokollierten Rechnungsereignissen eine Sicherung
  erstellen und kontrollieren, dass alte Eintraege nicht abgeschnitten wurden.
- Einen Altbestand mit gueltigen `fnv1a`-Audit-Eintraegen laden und eine neue
  Rechnungsaktion ausfuehren. Der historische Teil muss unveraendert bleiben,
  der neue Kopf muss mit `sha256-v2-` beginnen und die gemischte Kette muss im
  Support- und Audit-Export als gueltig erscheinen.
- Bei einem `sha256-v2`-Eintrag Nummer, Zeitstempel oder Details veraendern.
  Sicherung, Rechnungsaktion und Restore muessen wegen der ungueltigen Kette
  geschlossen abbrechen.
- [ ] Desktop mit vorhandenem Rechnungs-Audit-Journal starten: keine
  Prüfpunkt-Warnung; neue Rechnungsänderung schreibt Journal und geschützten
  Prüfpunkt gemeinsam vorwärts.
- [ ] Audit-Journal in den lokalen App-Daten testweise durch einen älteren oder
  neu berechneten Stand ersetzen: Beim nächsten Start erscheint die dauerhafte
  Prüfpunkt-Warnung und Rechnungs- sowie Bankzuordnungsänderungen bleiben
  gesperrt.
- [ ] Bei aktivem Prüfpunkt-Konflikt müssen `Daten sichern` und der
  Rechnungs-/Audit-Export blockieren. Der Supportbericht muss weiterhin
  herunterladbar sein, `protectedAnchor.valid: false` melden und darf weder
  `sha256-v2-`, `fnv1a-`, `invoice-audit-anchor.bin` noch einen lokalen Pfad
  enthalten.
- [ ] Gültiges Backup mit abweichender Audit-Historie einspielen: Der explizite
  Restore-Pfad ersetzt den geschützten Prüfpunkt und die App startet danach ohne
  Konfliktwarnung. Abbruch oder simulierter Speicherfehler darf weder Daten noch
  Prüfpunkt halb umstellen.
- [ ] Bei Ankerkonflikt ein gültiges Backup auswählen: Zuerst normalen Restore,
  danach die separate Prüfpunkt-Wiederherstellung bestätigen. Nach Reload müssen
  Backup-Daten und Prüfpunkt zusammenpassen. Zweite Bestätigung ablehnen: keine
  lokalen Daten ersetzen und Konfliktsperre beibehalten.
- [ ] Recovery gegen einen bereits passenden Prüfpunkt direkt per IPC versuchen:
  muss mit `anchor_not_in_conflict` abgewiesen werden. Die Antwort bei
  `mismatch` oder `anchor_conflict` darf keinen gespeicherten Kopf-Hash liefern.
- [ ] `npm run smoke:desktop:win:unpacked` ausführen und danach im Windows-
  Temp-Verzeichnis prüfen: kein `bauplan-buddy-smoke-*`-Profil bleibt zurück.
  Bestehende produktive lokale App-Daten und deren Prüfpunkt dürfen durch den
  Smoke weder initialisiert noch verändert werden.
