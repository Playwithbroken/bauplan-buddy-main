# Desktop-Beta Manuelle QA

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
  `release/Bauplan Buddy Setup 0.0.2-beta.17.exe`
- Installer-Groesse:
  `120014740` Bytes
- Installer-SHA256:
  `1F1FE43DDBAB787A260840FEFC9B4D96529A8EDB19D9B3E9E95496E72DEB80A0`

## Vorpruefung

- [ ] Es ist keine bestehende Bauplan-Buddy-Installation vorhanden, oder sie
      wurde vor dem Test bewusst gesichert.
- [ ] `npm run quality:desktop-beta:installer` ist fuer den aktuellen
      Release-Kandidaten gruen gelaufen. Letzter kompletter lokaler
      Installer-Gate-Lauf fuer das oben genannte Artefakt: 08.07.2026.
- [ ] GitHub Actions `CI/CD Pipeline` ist fuer den Release-Kandidaten gruen.
- [ ] Installer, `.blockmap` und `beta.yml` liegen in `release/`.
- [ ] `Get-FileHash "release\Bauplan Buddy Setup 0.0.2-beta.17.exe" -Algorithm SHA256`
      stimmt mit der oben genannten SHA256 ueberein.
- [ ] `release\beta.yml` verweist auf `Bauplan Buddy Setup 0.0.2-beta.17.exe`,
      Version `0.0.2-beta.17`, Groesse `120014740` und Release-Date
      `2026-07-08T13:29:44.664Z`.
- [ ] Die im Installer-Gate enthaltene Release-Doku-Aktualisierung mit
      anschliessendem Abgleich ist gruen gelaufen. Bei manuellen
      Doku-/Artefakt-Aenderungen alternativ `npm run release:beta:docs`
      erneut einzeln ausfuehren.
- [ ] `npm audit --omit=dev --audit-level=moderate` meldet 0 produktive
      Vulnerabilities, und `npm run audit:security` ist gruen. Die einzige
      erlaubte Ausnahme ist die dokumentierte dev-only Jest/Istanbul-
      `js-yaml`-Kette bis `2026-07-31`.
- [ ] `npm run verify:desktop-release:win:unsigned` ist gruen und bestaetigt
      `NotSigned` sowie VersionInfo fuer den Installer.
- [ ] Windows-Dateieigenschaften des Installers zeigen Bauplan-Buddy-
      Metadaten: Produktname `Bauplan Buddy`, Firma `Bauplan Buddy`,
      Dateibeschreibung mit `Bauplan Buddy` und Version `0.0.2-beta.17`.
- [ ] `builder-debug.yml`, falls in `release/` vorhanden, wird nur als lokale
      Build-Diagnose behandelt und nicht verteilt oder gestaged.

Artefakt-Nachkontrolle vom 08.07.2026: Das komplette lokale Installer-Gate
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
- [ ] Angebot bearbeiten und Angebotsgueltigkeit, Zahlungsziel nach Rechnung
      sowie Angebotsrabatt erfassen.
- [ ] Angebotsgueltigkeit vor Angebotsdatum speichern. Die App muss den
      Speichervorgang mit konkreter Meldung blockieren.
- [ ] Pruefen, dass Rabattbetrag und Angebot nach Rabatt sichtbar sind, ohne
      den urspruenglichen Angebotsbetrag still zu ueberschreiben.
- [ ] Angebot mit Kunde und Projekt verbinden; beide Bezuege bleiben nach
      Reload erhalten.
- [ ] Angebot auf `Angenommen` setzen und `Rechnung anlegen` ausfuehren.
      Pruefen, dass eine lokale Entwurfsrechnung mit Kunde, Projekt,
      Zahlungsziel, Betrag nach Rabatt und Angebotsreferenz entsteht.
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
- [ ] Angebots-Druckansicht oeffnen und Logo, Briefkopf/Brieffuss sowie
      Kunde/Projekt-Kontext pruefen.
- [ ] Eine Rechnung anlegen und den Status aendern.
- [ ] Rechnung bearbeiten und Pflichtangaben ausfuellen: leistendes
      Unternehmen, Anschrift, Steuernummer oder USt-IdNr.,
      Rechnungsempfaenger, Empfaengeranschrift, Rechnungsnummer,
      Ausstellungsdatum, Leistungsdatum, Faelligkeitsdatum, Leistungsbeschreibung,
      Nettobetrag und Steuersatz.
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
- [ ] Datensicherung exportieren und pruefen, dass `schemaVersion: 2`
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
- [ ] Rechnungs-Druckansicht oeffnen und pruefen, dass sie ueber den nativen
      Windows-Druckdialog druckbar ist und Kunde/Projekt-Kontext sowie die
      Rechnungs-Pflichtangaben zeigt.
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
- [ ] Bankabgleich nutzt fuer diese Beta nur lokalen CSV-Import, nicht eine
      produktive PSD2-/FinTS-Verbindung.
- [ ] CSV mit Spalten Datum, Name, Verwendungszweck und Betrag importieren.
- [ ] CSV-Import auch mit deutschem Semikolon-Export, gequoteten Feldern,
      Dezimalkomma und Soll-/Minusbetraegen pruefen.
- [ ] Dieselbe Bank-CSV erneut importieren. Bereits vorhandene Umsaetze duerfen
      nicht doppelt gespeichert werden; die Importmeldung muss die
      uebersprungenen Duplikate nennen.
- [ ] Umsatz mit Rechnungsnummer und passendem Bruttobetrag wird als
      zugeordnet angezeigt.
- [ ] Zugeordnete Rechnung auf `Bezahlt` setzen, Dialog bestaetigen und
      pruefen, dass `Zahlung bestaetigt: Bankzuordnung` sichtbar ist.
- [ ] Rechnung ohne passende Bankzuordnung auf `Bezahlt` setzen, Dialog
      bestaetigen und pruefen, dass die Zahlung als manuelle lokale
      Bestaetigung protokolliert wird.
- [ ] Rechnungs- und Audit-Export pruefen: bezahlte Rechnungen enthalten
      `paidAt`, `paymentSource` und ein `invoice.payment_confirmed`-Ereignis.
- [ ] Bezahlte Rechnung wieder auf `Finalisiert` setzen, Storno-Dialog
      bestaetigen und pruefen, dass `paymentReversedAt` sowie
      `invoice.payment_reversed` protokolliert werden.
- [ ] Umsatz ohne passende Rechnungsnummer oder Betrag bleibt nicht
      zugeordnet.
- [ ] Datensicherung enthaelt `bankTransactions`, Restore stellt sie wieder
      her.
- [ ] Supportbericht enthaelt nur `bankImport`-Zaehler, keine rohen
      Bankumsaetze, Namen oder Verwendungszwecke.
- [ ] `Rechnungs- und Audit-Export herunterladen` ausfuehren und pruefen, dass
      Rechnungen, Pflichtfeldstatus, Nummernkreis, Audit-Journal und
      Bankzuordnungen enthalten sind. Die Summary muss
      `invoicesWithConditionWarnings` enthalten.
- [ ] Pruefen, dass neue Audit-Eintraege `previousHash` und `entryHash`
      enthalten und der Export `auditChain.valid: true` meldet.
- [ ] Pruefen, dass dieser Export als Beta-Pruefexport gekennzeichnet ist und
      keine GoBD-/E-Rechnungsfreigabe behauptet.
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
