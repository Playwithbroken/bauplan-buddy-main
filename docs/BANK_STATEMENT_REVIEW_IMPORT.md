# Zentraler Bankimport, Zuordnung und geprüfte neue Eingänge

Stand: 12.11.2026. Implementiert und im isolierten Labor geprüft; noch nicht als
Bankabgleich, Bankverbindung, Buchführung oder produktiver Firmen-Rollout freigegeben.

## Bedienung und Grenzen

In der zentralen Ansicht: Buchhaltung → Rechnungen → **Bankimport · Prüfliste**.
Zugriff nur für aktive ADMIN/MANAGER der angemeldeten Firma. Die Browserprüfung
hat die kompakte Ansicht nach Speicherung beeinflusst: Das Uploadformular tritt
zurück, gespeicherter Nachweis und Buchungen stehen im Vordergrund. Schließen,
erneute Datei und Historie bleiben erreichbar, auch auf 390/320 px.

1. IBAN des Quellkontos und eine geeignete CSV- oder CAMT-Datei wählen.
   Bei CSV das Standardformat oder ein Firmen-Spaltenprofil auswählen.
   Bei Bedarf **Neues Spaltenprofil**: sechs Pflichtspalten exakt zuordnen,
   ausgelassene Zusatzspalten einzeln benennen und nur das Profil bestätigen.
2. Datei prüfen: Zeilen, Beträge und neue/bekannte Buchungs-IDs kontrollieren.
3. Ausdrücklich nur die Speicherung **zur Prüfung** bestätigen.
4. Gespeicherte Datei/Buchungen über die seitenweise Importhistorie öffnen.
   Bei Sammelposten lassen sich vorhandene Einzelumsätze ausklappen und über
   **Beleg zuordnen** einzeln prüfen.
5. Bei einer gespeicherten Einzelbuchung **Zuordnung prüfen** öffnen. Zuerst vorhandene
   passende Kunden-Zahlungseingänge prüfen. Einen davon wählen, Prüfvermerk angeben
   und die Verbindung ausdrücklich bestätigen – keine zweite Zahlung erfassen.
6. Nur für einen tatsächlichen, noch nicht erfassten Eingang **Neue Zahlung aus
   Bankbuchung** öffnen. Genaue Rechnungsnummer prüfen, Kunde, Betrag und Restbetrag
   kontrollieren, Vermerk und ausdrückliche Neuerfassungsbestätigung angeben.
   **Neuen Eingang erfassen und verknüpfen** speichert Zahlung und Banknachweis
   gemeinsam und aktualisiert Restbetrag/Status. Keine Geldüberweisung.
7. Eine Aufhebung benötigt Grund und Bestätigung; sie korrigiert nur die
   Verbindung, nicht den Zahlungseingang. Der Ursprung bleibt erhalten.

Der CSV-Import allein und das Verknüpfen vorhandener Eingänge ändern weder
Rechnungssalden noch Zahlungseinträge oder Managementzahlen. Nur die ausdrücklich
bestätigte Neuerfassung legt eine Zahlung an und mindert offene Kundenposten;
bei vollständigem Ausgleich wird die Rechnung PAID. Fakturierter Umsatz und
Rechnungsbetrag bleiben unverändert. Eine Überweisung wird nie ausgelöst.
Positive/negative Dateisummen schließen doppelte Zeilen aus älteren Importen nicht
aus; sie zeigen die Datei, nicht den Kontostand, Umsatz, Kosten oder Liquidität.
Ein wiederholter Originalimport zeigt dessen ursprüngliche Speicherzahlen und
einen ausdrücklichen Hinweis, dass nichts zusätzlich angelegt wurde.

Der Formatvertrag ist bewusst begrenzt, nicht „beliebige Bank-CSV“:

- UTF-8 (optional BOM), höchstens 256 KiB und 500 Buchungen je Datei.
- Im Standardformat genau sechs eindeutig benannte Spalten in beliebiger Reihenfolge:
  `Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung`.
  Englische Aliase `booking-id`/`transaction-id`, `date`, `counterparty`,
  `purpose`, `amount`, `currency` sind ebenfalls eindeutig zugeordnet.
- Firmenprofile ordnen andere Spaltennamen ausdrücklich denselben sechs Feldern
  zu. Bis zu 26 zusätzliche, explizit benannte Spalten dürfen ausgelassen werden;
  ihr Inhalt bleibt im Original erhalten. Insgesamt höchstens 32 Spalten.
  Kopfzeilen müssen vollständig zum Profil passen: keine unbekannten, fehlenden
  oder doppelt benannten Spalten, kein automatischer Formatwechsel. Zuordnung
  exakt und groß-/kleinschreibungssensitiv, nach Entfernen äußerer Leerzeichen.
- Semikolon, Komma oder Tab; zitierte Texte, doppelte Anführungszeichen und
  mehrzeiliger Verwendungszweck werden unterstützt. Keine heuristischen
  Ersatzspalten, stillen Formatkorrekturen oder fehlenden Währungsannahmen.
- Stabile Buchungs-ID der Bank ist Pflicht; **keine selbst erzeugten Zeilennummern**.
  Gleiche Beträge/Namen/Verwendungszwecke mit unterschiedlichen Bank-IDs bleiben
  unterschiedliche Buchungen. Gleiches Konto + gleiche Bank-ID mit veränderten
  Daten sperrt die gesamte Datei. Konten werden über normalisierte IBAN getrennt;
  die Prüfziffer ist kein Nachweis des Kontoinhabers oder Bankabrufs.
- Datum `TT.MM.JJJJ` oder `JJJJ-MM-TT`, 1900 bis zum heutigen Berliner Datum.
  EUR muss in jeder Zeile ausdrücklich stehen. Positive/negative Beträge mit
  höchstens zwei Dezimalstellen; Komma oder Punkt, deutsche Gruppierung nur
  zusammen mit explizitem Dezimalkomma. `1.234` ist mehrdeutig und wird abgelehnt.
  Keine Gleitkommarundung, Nullbeträge oder automatischen Währungsumrechnungen.
- Fehlerhafte, leere, doppelte oder widersprüchliche Datenzeilen sperren die
  gesamte Datei. Leere physische Zeilen sind erlaubt. Nichts wird teilimportiert.
- Pilotkapazität: höchstens 5.000 eindeutige Buchungen und 1.000 Quelldateien je
  Firma. Keine stille Kürzung. Das ist noch kein skalierter Bankbetrieb.

Weitere Schritte für Zahlungen und CAMT stehen in den Abschnitten unten. Der
lokale CSV/CAMT-Abgleich verwendet eine eigene Datenablage.

## API und Daten

Über den authentifizierten Rechnungs-Gateway:

- `POST /invoices/bank-statement-imports/preview`: reine Prüfung, keine Speicherung.
- `POST /invoices/bank-statement-imports`: explizite Bestätigung
  `IMPORT_BANK_STATEMENT_FOR_REVIEW`, erwarteter Quellenhash und stabiler
  Idempotenzschlüssel; 201 neu oder 200 bereits vorhandener identischer Import.
- `GET /invoices/bank-statement-imports?page=0`: 20 Metadatensätze je Seite.
- `GET /invoices/bank-statement-imports/:id`: geprüfte unveränderbare Zeilen.
- `GET /invoices/bank-csv-profiles`: geprüfte Firmenprofile, höchstens 50.
- `POST /invoices/bank-csv-profiles`: Name, vollständige Definition, stabiler
  Idempotenzschlüssel und `SAVE_BANK_CSV_PROFILE`; kein Bankimport. 201 neu,
  200 identische Wiederholung. Keine automatischen Schreib-Retries.

Profilbasierte Vorschau und Import benötigen beide `profileId` und
`expectedProfileSha256`. Antwort/Nachweis benennen Profil und Prüfsumme. Die UI
verwirft Vorschau und Bestätigung bei Profilwechsel und akzeptiert keinen
heimlichen Rückfall auf das Standardformat. API/Web/Desktop müssen wegen des
erweiterten Antwortvertrags gemeinsam aktualisiert werden.

Unbekannte Query-/Body-Felder, gefälschte Firmen-/Bearbeiterangaben und ungeeignete
Rollen werden abgewiesen. Fremde Belege liefern 404; alle Antworten no-store.
Der Bearbeiter wird vom Provider-Login zum aktiven Datenbank-Firmenkonto aufgelöst.
API-Diagnosen enthalten keine CSV, Beträge, Kontodaten, Tokens oder Anbieterantworten.

Migration `20261003020000_bank_statement_review_import` ergänzt nur
`BankStatementImport`, `BankStatementEntry`, `BankStatementImportRow`.
Originaler UTF-8-Inhalt mit BOM/Zeilenenden, SHA-256, Bearbeiter, Zeitpunkt und
Zeilenbezüge werden gespeichert. Tenantscope-FKs und Uniques schützen Konto,
Bank-ID, Quellenhash und Idempotenz; UPDATE/DELETE sind gesperrt. Die komplette
Datei samt Zeilen muss atomar committen; verwaiste neue Buchungen sind verboten.
Die Originalquelle ist kein unabhängig verifiziertes Bankdokument und die
technische Append-only-Sicherung ist keine abgeschlossene GoBD-Abnahme.

Eine Firmen-Zeilensperre serialisiert überlappende Importe und Kapazitätsprüfungen.
Gleiche Quellen werden wiedererkannt; identische Bank-IDs aus neueren Dateien
verweisen auf vorhandene Buchungen. Konflikte rollen alles zurück. Die UI behält
bei unbestätigter Antwort denselben Inhalt, Hash und Schlüssel für Wiederholung;
sie behauptet keinen Erfolg und legt nicht automatisch einen neuen Versuch an.
Beim Lesen werden Originalhash, erneut geparste Daten, Zeilenbezüge, gespeicherte
Beträge und Summen geprüft. Fehler oder fehlende Datenquelle liefern 503, nicht
eine leere erfolgreiche Liste oder scheinbar abgestimmte Zahlen.

## Zuordnung zu bereits erfassten Zahlungen (03.10.2026)

Diese erste manuelle Stufe verknüpft ausschließlich positive EUR-Bankbuchungen
mit einem vorhandenen, nicht korrigierten `BANK_TRANSFER`-Eingang. Betrag und
Buchungs-/Zahlungsdatum müssen exakt gleich sein; Kunde, Original und Belegbezug
prüft der Anwender selbst. Nichts wird automatisch ausgewählt. Nur aktive
ADMIN/MANAGER der Firma dürfen lesen oder bestätigen. Es entsteht weder ein
weiterer Zahlungseintrag noch ein anderer Rechnungs-, Umsatz- oder Reportbetrag.

Migration `20261003030000_bank_existing_receipt_matching` ergänzt
`BankPaymentMatchEvent` mit append-only LINK/UNLINK, Beleg-/Kundensnapshot,
Begründung, Bearbeiter, Zeitpunkt, Idempotenzschlüssel und Quellenbezug.
InvoicePayment und Bankoriginal werden nicht umgeschrieben. Ein Eingang und
eine Bankbuchung dürfen jeweils höchstens eine aktive Verbindung haben.
Invoice- und Bankzeilensperren in fester Reihenfolge schützen gleichzeitige
Versuche auch auf SQL-Ebene. Aktive Zuordnungen müssen vor einer Korrektur der
Zahlungserfassung aufgehoben werden; API und Datenbank erzwingen dies.

API über denselben authentifizierten Rechnungs-Gateway:

- `GET /invoices/bank-statement-entries/:entryId/payment-matches`, optional genaue
  `invoiceNumber`: validierte Originalquelle, Historie und höchstens 50 Kandidaten.
  Eine längere Kandidatenliste wird ausdrücklich als begrenzt angezeigt.
- `POST` auf denselben Pfad: invoiceId/paymentId, reason, idempotencyKey und
  Bestätigung `LINK_EXISTING_BANK_RECEIPT`; 201 neu, 200 bestätigte Wiederholung.
- `POST .../:matchId/reversals`: reason, idempotencyKey und Bestätigung
  `UNLINK_BANK_RECEIPT`. Die ursprüngliche Verbindung bleibt erhalten.

Pilotlimit je Buchung: 100 Verbindungen plus 100 Aufhebungen, höchstens 200
Historieneinträge. Korrekturkapazität bleibt reserviert. Fehlende Historientabelle,
beschädigte Originalquelle oder widersprüchlicher Stand führen zu 503, nicht zu
scheinbar ungeprüften/zugeordneten Nullständen. Ungewisser Schreibausgang hält
denselben Vorgang und Schlüssel fest; keine automatischen Schreibwiederholungen.
Im gespeicherten Import zeigt der Abgleichstand je Buchung den bestätigten
Betrag und den Rest. Die Suche findet Buchungs-IDs, Namen und Verwendungszwecke
einschließlich CAMT-Einzelumsätzen. Über **Mit Restbetrag** lässt sich die Liste
auf noch nicht vollständig bestätigte Beträge eingrenzen. Der Rest kann auch
Buchungen ohne Rechnungsbezug enthalten. Teilbuchungen und Korrekturen wirken
auf den aktuellen Stand. Skonto ist kein Bankbetrag und mindert diesen Rest
nicht zusätzlich. Bei einem Ladefehler bleiben die einzelnen Prüfwege zugänglich.
Der Zuordnungsdialog ersetzt die Importansicht, statt zwei modale Dialoge zu stapeln.

Keine unabhängige Bankbestätigung: Ein gespeichertes, vom Anwender geprüftes CSV
ist kein authentifizierter Live-Abruf. Die Neuerfassung ist in der nachfolgenden
Stufe beschrieben. Direkte Zuordnung bei abweichenden Zahlungsdaten, Skonto, Teil-/Sammelzuordnung,
Lieferantenzahlungen und CAMT sind in dieser ersten Stufe nicht enthalten. Diese Stufe ist kein vollständiger
Bankabgleich oder Bankbetrieb.

### Pilot für abweichende Zahlungsdaten

Bei aktivem `BANK_RECEIPT_DATE_MATCH_PILOT_ENABLED` zeigt die Suche mit genauer
Rechnungsnummer auch vorhandene, noch nicht verknüpfte Kundenüberweisungen mit
gleichem Betrag und bis zu sieben Kalendertagen Abstand. Treffer mit gleichem
Datum erscheinen zuerst. Bei abweichendem Datum zeigt der Dialog Bankbuchungs-
und erfasstes Zahlungsdatum nebeneinander. Der Bearbeiter prüft Kontoauszug und
Belegbezug, bestätigt denselben Zahlungseingang und erfasst einen Prüfvermerk.

Die Migration `20261109050000_bank_receipt_date_match` speichert das geprüfte
Zahlungsdatum in der Zuordnungshistorie. Server und Datenbank prüfen Betrag,
Zahlungsart, Datum, Bankursprung und aktive Verbindungen. Eine Aufhebung speichert
einen neuen Historieneintrag. Der lokale PostgreSQL-Test deckt fehlende Bestätigung,
parallele Wiederholung und Aufheben nach Abschalten des Piloten ab.

Aktuelle Nachweise:

- Frontend vollständig: 117 Suites / 764 Tests grün; nach abschließender
  Scrollkorrektur fünf betroffene Suites erneut, 29 Tests grün.
- Invoice-Service: 65 Tests grün. Typecheck, gezieltes ESLint und beide Builds grün.
- Echter JWT/Produktionsrouter/frisch migriertes PostgreSQL: Rolle/Firma, gefälschte
  Header, Betrags-/Datumsabweichungen, bereits korrigierte Zahlung, negative Buchung,
  Wiederholung, parallele Konkurrenz, SQL-Unveränderlichkeit/Actor/Snapshot-Sperren,
  vollständige 100-LINK/200-Event-Grenze einschließlich letzter Aufhebung,
  Aufheben vor Zahlungskorrektur sowie fehlende/beschädigte Quelle geprüft.
- Zahlungseinträge, Rechnungssalden und Jahres-/Offene-Posten-/Fälligkeitssummen
  vor/nach Verknüpfung und Aufhebung exakt unverändert.
- Eigener Browser-Testbetrieb: Verknüpfen, begründet aufheben, erneut verknüpfen,
  erneut aufheben; anschließend weiterhin 90,00 EUR erfasst und 29,00 EUR offen.
  390/320 px ohne horizontalen Dialog-/Seitenüberlauf. Der Bildschirmtest führte
  zur Inhalts-Scrollkorrektur: Ergebnis sichtbar, Titel und Zurück-Taste bleiben
  an ihrem Platz. Nachweise: `output/bank-matching-desktop.png` und
  `output/bank-matching-mobile.png` (synthetische Daten, verschiedene Teststände).
- Manueller Laborlauf mit `finish` beendet: ausschließlich dessen drei
  synthetische Testkonten und neu erzeugte Datenbank entfernt. Eigener Testtab
  geschlossen, Browser-Größenüberschreibung zurückgesetzt. Firmendaten unverändert.

Migration ausschließlich auf neuen Wegwerf-Testdatenbanken angewendet. Kein
Firmen-Rollout und kein neuer Windows-Installer. API, Schema und Web/Desktop
müssen beim späteren Rollout gemeinsam aktualisiert und abgenommen werden.

## Prüfnachweise

Die nachfolgenden Zahlen beziehen sich auf die frühere reine Importstufe;
aktuelle Erweiterungsnachweise stehen unter „Geprüfte Neuerfassung“.

- Gesamter Frontend-Regressionslauf: 115 Suites / 752 Tests grün. Nach finaler
  UI-Verschlankung sechs betroffene Suites erneut: 43 Tests grün.
- Invoice-Service: 62 Tests grün; Typecheck, gezieltes ESLint und Builds geprüft.
- Echter JWT → Produktions-Gateway/Router → frische migrierte PostgreSQL-DB:
  Vorschau ohne Schreiben, Original/BOM/Hash, Konto-/Rollen-/Firmentrennung,
  gefälschte Header, Wiederholung, überlappende Dateien, identische Werte mit
  unterschiedlichen Bank-IDs, gleichzeitige gleiche/verschiedene Anfragen,
  Konflikt ohne Teilimport, unveränderbare Zeilen und unvollständiger SQL-Commit.
- Zusätzlicher abschließender Lauf: absichtlich nur im Wegwerflabor beschädigtes
  Original wird mit 503 gesperrt; Wiederherstellung geprüft. Genau 5.000 Buchungen
  in der zweiten synthetischen Firma gespeichert; die nächste wird mit 409
  abgewiesen, Bestand bleibt 5.000. Fehlende Tabelle ebenfalls 503.
- Alle Rechnungseingänge/Restbeträge, Jahreswerte, offene Posten und Fälligkeiten
  vor/nach Bankimport exakt unverändert. Kein Mailversand oder echter Bankabruf.
- Browser: synthetische `output/bank-ui-labor.csv` gewählt, geprüft, gespeichert
  und wiederholt; zweiter Durchlauf zeigt 0 neue / 2 bekannte Buchungen und
  bereits gespeicherten Import. Desktop sowie 390/320 px ohne Querüberlauf.
  Nachweise: `output/bank-import-desktop.png`, `output/bank-import-mobile.png`.
- Eigene Testtab geschlossen, Größenüberschreibung zurückgesetzt. Nach der
  Unterbrechung des manuellen Labors wurde nur die über ihren exakten synthetischen
  Manager und Fixture-Herkunft identifizierte Datenbank mit drei Testkonten
  entfernt; echte Firmendaten unverändert. Abschließender normaler Laborlauf hat
  seine neu erzeugte Datenbank und synthetischen Konten selbst bereinigt.

Wiederholbar im Backend: `pnpm exec tsx scripts/test-local-auth-gateway.ts
--field-documents`. Mit `--manual` ausschließlich das eigene Labor öffnen und
mit `finish` beenden. Niemals produktive Zugangsdaten in diesen Ablauf aufnehmen.

## Geprüfte Neuerfassung (04.10.2026)

Für aktive ADMIN/MANAGER: die gesamte positive EUR-Bankbuchung an genau eine
zugängliche, versendete Kundenrechnung. Eine Teilzahlung der Rechnung ist möglich;
eine Bankbuchung wird noch nicht auf mehrere Belege aufgeteilt. Kein Skonto,
Überzahlungs-, Vorauszahlungs- oder Lieferantenzahlungsablauf.

- Exakte Rechnungsnummer statt automatischer Wahl. Vor Schreibfreigabe werden
  Kunde, Bruttobetrag, bisheriger und neuer Restbetrag gezeigt. Betrag und Datum
  stammen unverändert aus der geprüften Quelle; der Client darf sie nicht setzen.
- Bereits aktive Überweisung mit gleichem Betrag/Datum auf der Rechnung sperrt
  eine neue Bankerfassung, auch bei abweichendem Belegbezug. Ein bankbezogener
  Eingang sperrt auch eine nachträgliche identische manuelle Erfassung. Zwei
  tatsächlich verschiedene gleich hohe Eingänge am selben Tag zur selben Rechnung
  benötigen deshalb eine gesonderte fachliche Klärung; keine automatische Ausnahme.
- Bei gleichem Betrag und einem Datumsabstand von bis zu sieben Kalendertagen zeigt die
  Prüfung vorhandene Überweisungen derselben Rechnung mit Datum und Belegbezug.
  Die Neuerfassung erfordert die ausdrückliche Bestätigung eines eigenen Eingangs.
  Der Server prüft die angezeigte Auswahl unter Rechnungssperre erneut und
  verweigert das Speichern bei einem fehlenden oder veralteten Prüfstand.
  Der lokale PostgreSQL- und API-Test deckt eine Änderung der Hinweise bei
  gleichem Restbetrag sowie die parallele Wiederholung der Bestätigung ab.
- Geprüfter Quellenhash und erwarteter Restbetrag müssen beim Speichern noch
  stimmen. Rechnung und Bankzeile werden in gleicher Reihenfolge gesperrt. Zahlung,
  Rechnungsstatus und LINK-Nachweis committen zusammen, sonst nichts davon.
- `InvoicePayment.sourceBankEntryId` bewahrt den unveränderbaren Ursprung nach
  einer Aufhebung. Solange dieser Eingang nicht korrigiert ist, gibt es keine
  zweite Neuerfassung aus der Bankbuchung und keinen Wechsel zu anderer Quelle.
  Zuerst Verbindung aufheben, dann Zahlungserfassung gesondert korrigieren; erst
  danach darf eine ausdrücklich neue, richtige Erfassung stattfinden.
- Ein ungewisser Schreibausgang hält den gleichen Vorgang/Schlüssel fest. Nur
  diese identische Anfrage erneut prüfen, niemals parallel manuell erfassen.
  Wiederholung liefert den aktuellen Stand auch nach Aufhebung/Korrektur.
- UI: kürzerer Dialogkopf nach 320-px-Sichtkontrolle; Datum/Betrag nicht editierbar,
  Prüfvermerk und getrennte Bestätigung. Nach Dialogende wird die Rechnungsliste
  neu geladen. Fremdwährungsrechnungen werden nicht fälschlich mit EUR beschriftet;
  fehlende Beträge/Währungen werden nicht durch vermeintliche EUR-Nullen ersetzt.

Neue Migration `20261003040000_bank_receipt_creation`: nullable Quellen-FK,
gleiche Firma, immutable Ursprung, SQL-Dublettenschutz, Bank-/Zahlungs-Sperren und
deferred Pflichtnachweis mit gleichem Bearbeiter, Schlüssel und Hash. Alte manuelle
Zahlungen erhalten keinen erfundenen Bankursprung. Der API-Writer führt
`SET CONSTRAINTS ALL IMMEDIATE` vor der Erfolgsausgabe aus. Im Labor wurde ein
Commit-Rollback ohne Fehlersignal am interaktiven Treiber beobachtet; deshalb wird
zusätzlich der tatsächliche Bestand geprüft, nicht nur eine Promise-Ablehnung.

Neue API (derselbe authentifizierte Gateway; no-store, keine Schreib-Retries):

- `GET .../payment-matches/receipt-target?invoiceNumber=...`: reine Prüfung mit
  Restbetrag, Ablehnungsgrund, zulässigem Ziel und gegebenenfalls `nearDateReview`,
  keine neue Zahlung.
- `POST .../payment-matches/receipts`: invoiceId, reason, idempotencyKey,
  expectedBalanceAmount, expectedSourceSha256 und
  `RECORD_AND_LINK_BANK_RECEIPT`. Sind mögliche Dubletten vorhanden, muss der
  bestätigte `reviewedNearDateFingerprint` zur aktuellen Prüfung passen.
  Antwort enthält validierte Zahlungshistorie,
  aktuellen Restbetrag und Banknachweis; 201 neu, 200 bestätigte Wiederholung.
- Zuordnungsantwort enthält `originReceiptId` und `canCreateReceipt`; „Verbindung
  aufgehoben“ bedeutet ausdrücklich nicht „Zahlung noch nicht erfasst“.

Prüfnachweise dieser Erweiterung:

- Abschließender vollständiger Frontend-Lauf: 118 Suites / 777 Tests grün.
  Sechs gezielte Abschluss-Suites ebenfalls grün, 42 Tests.
- Invoice-Service: 68 Tests grün; Typecheck, gezieltes ESLint, Datenbank-/Service-
  und Web-Build geprüft. Web-Build meldet nur die bereits bekannte Mischimport-
  Warnung bei `appointmentService`, kein Buildfehler.
- Echter JWT → Produktionsrouter → frisch migriertes PostgreSQL: Rollen/Firma,
  manipulierte Header/Body-Felder, Vorschau ohne Zahlung, Entwurf/Fremdwährung/
  Altdaten-PAID, Überzahlung/Vorauszahlung, Quellenhash und Restbetragssprung,
  vorhandener Eingang trotz anderem Bezug, gleichzeitige Wiederholung sowie
  konkurrierende Rechnungs- und manuelle Erfassung geprüft.
- Teil- und Vollzahlung aktualisieren Brutto-Restbetrag/Status centgenau;
  Jahres-Netto-Umsatz bleibt identisch. Offene-Posten-Evidenz stimmt mit Übersicht.
- Unveränderbarer Ursprung, Aufheben ohne Geldänderung, erneutes Verknüpfen ohne
  zweite Zahlung, Korrektur vor Neuerfassung und aktuelle Replay-Antwort geprüft.
- Direkter SQL-Writer ohne oder mit widersprüchlichem Nachweis darf keine Zahlung/PAID-Zustandsänderung
  hinterlassen. Zusätzlicher gezielter Ausfall beim tatsächlichen API-LINK nach
  bereits geschriebenem Eingang/Status liefert 503 und vollständigen Rollback;
  identischer Schlüssel ist anschließend erfolgreich wiederholbar. Fehlende
  Historientabelle oder beschädigtes Original ebenfalls 503 ohne Teilbuchung.
- Eigener Browser-Laborlauf: 7,00 EUR aus Bankbuchung an RE-BANK-UI-LAB, Restbetrag
  119,00 → 112,00 EUR. Nach Aufheben bleibt genau der vorhandene 7-EUR-Eingang zur
  Auswahl; keine neue Erfassung angeboten. 390/320 px ohne horizontalen Überlauf;
  Titel und Zurück-Taste bleiben sichtbar. Nachweise `output/bank-receipt-desktop.png`
  und `output/bank-receipt-mobile.png` zeigen nur synthetische Daten.
- Nach Unterbrechung wurde nur das über exakten Manager/Fixture geprüfte eigene
  Labor mit drei synthetischen Konten entfernt. Testtab bereits geschlossen,
  Größenüberschreibung zurückgesetzt. Der abschließende normale Laborlauf hat
  seine eigene neue Datenbank und drei Testkonten selbst bereinigt.

## Sammelzahlung prüfen

Im abschaltbaren Pilot `BANK_RECEIPT_ALLOCATION_REVIEW_PILOT_ENABLED` können
Admins und Manager einen unverknüpften positiven EUR-Bankeingang auf zwei bis
zwanzig Rechnungen desselben Kunden aufteilen und vorprüfen. Der Dialog zeigt
die noch zu verteilende Summe und die offenen Beträge vor und nach der geplanten
Verteilung. Ein verbleibender Betrag kann in das letzte freie Feld übernommen
werden. Zu hohe Teilbeträge sowie bereits erfasste oder datumnahe Eingänge
werden je Rechnung angezeigt.

`POST .../payment-matches/allocation-review` prüft das CSV-Original, den
aktuellen Stand der Zahlungshistorie und den Zugang zu allen Rechnungen in
einer konsistenten Lesetransaktion. Im lokalen PostgreSQL-Test mit synthetischen
Daten wurden Centabweichung, verschiedene Kunden, Berechtigung und eine
nachträglich erfasste Zahlung geprüft. Die Vorschau erzeugt keine Buchung.

### Sammelzahlung buchen und aufheben

Der getrennte Schalter `BANK_RECEIPT_ALLOCATION_BOOKING_PILOT_ENABLED` erlaubt
die Buchung nach einem aktuellen Prüfstand und ausdrücklicher Bestätigung mit
Prüfvermerk. Der Server sperrt alle betroffenen Rechnungen und die Bankbuchung
und prüft die Verteilung erneut. Erst dann speichert er den gemeinsamen Nachweis,
alle Teilbeträge und die Rechnungsstatus zusammen. Die Datenbank fordert zwei bis
zwanzig unterschiedliche Rechnungen desselben Kunden und die volle Banksumme.

Die Aufhebung im Bankabgleich erfasst zu jedem Teilbetrag einen Gegenbuchungseintrag.
Beide Vorgänge bleiben mit Datum und Begründung in der Historie. Einzelne Teile
lassen sich nicht separat korrigieren. Vor einem Vollstorno muss eine aktive
Sammelzahlung geklärt werden. Eine gespeicherte Sammelzahlung bleibt auch bei
deaktivierten Schaltern vollständig aufhebbar.

Im lokalen PostgreSQL-Test wurden eine veraltete Vorschau, ein Fehler beim
zweiten Teilbetrag, parallele Bestätigungen und die gemeinsame Aufhebung geprüft.
Die Buchung und das Aufheben wurden mit synthetischen Daten durchgeführt.

In der Zahlungshistorie einer Rechnung öffnet **Sammelzahlung ansehen** den
zugehörigen Nachweis. Das funktioniert auch aus einem Aufhebungseintrag. Im
Bankabgleich öffnet die Rechnungsnummer den ausgewählten Teilbetrag mit dem
aktuellen Restbetrag zur Ansicht. Beim Zurückgehen bleiben Eingaben in der
ursprünglichen Rechnung erhalten. Die Navigation wurde im Browser mit
Testdaten bei 1440, 390 und 320 Pixeln geprüft.

### Teilbeträge als Entwurf speichern

Die Vorschau kann bereits mit einer Rechnung beginnen und zeigt den noch
unverteilten Bankbetrag. Ein geprüfter Stand lässt sich als Entwurf zur
Bankbuchung speichern. Berechtigte Bearbeiter derselben Firma können ihn
erneut laden. Die App übernimmt nur Rechnungsnummern und Teilbeträge. Vor
der Buchung muss die Verteilung erneut geprüft werden und die volle Banksumme
erreichen. Bei einer Einzelrechnung über die volle Banksumme bleibt die
Einzelerfassung der passende Weg.

`GET` und `PUT .../payment-matches/allocation-draft` prüfen die Originalquelle,
die Firma und die Berechtigung. Beim Speichern schützt die erwartete Revision
vor dem Überschreiben eines neueren Entwurfs. Die Verteilungsprüfung bindet
auch diese Revision ein. Mit einer erfolgreichen vollständigen Erfassung oder
Zuordnung wird der Entwurf derselben Bankbuchung entfernt.
Der lokale PostgreSQL-Test deckt wiederholtes Speichern, konkurrierende
Änderungen und die Ablehnung eines Buchungsvorschlags mit älterer Revision ab.

### Teilbetrag buchen und Bankrest weiter zuordnen

Der Schalter `BANK_RECEIPT_PARTIAL_BOOKING_PILOT_ENABLED` ergänzt den
freigeschalteten Buchungspilot um **Teilbetrag buchen**. Jede bestätigte
Teilzuordnung wird auf den ausgewählten Rechnungen erfasst. Der Bankabgleich
zeigt den verfügbaren Restbetrag und bietet **Restbetrag prüfen** an, solange
er positiv ist. Eine weitere aktive Teilzuordnung muss zum selben Kunden
gehören und eine bisher unberücksichtigte Rechnung betreffen.

Die Datenbank prüft die Summe aller aktiven Teilzuordnungen unter Sperre der
Bankbuchung. Eine Aufhebung gibt nur den Betrag der ausgewählten Teilzuordnung
wieder frei. Der lokale PostgreSQL-Test deckt konkurrierende Bestätigungen,
ein Überschreiten des Bankrests bei einem direkten Datenbankversuch sowie die
gezielte Aufhebung ab. Die Aufhebung bleibt nach Abschalten des Piloten möglich.

## Wiederverwendbare Firmen-Spaltenprofile (04.10.2026)

Die Profilauswahl und Anlage stehen im zentralen Bankimport. Einmal zugeordnete
Spalten können bei weiteren geeigneten Exporten wiederverwendet werden. Keine
vorinstallierte oder fachlich bestätigte Bankanbieter-Kompatibilität: echte
anonymisierte Exportbeispiele müssen noch abgenommen werden. Stable Bank-IDs,
explizites EUR, unterstützte Datums-/Betragsformate und alle Importlimits gelten
unverändert. Kein ID-Ersatz, Währungsdefault, Vorzeichenwechsel oder automatisches
Überspringen fehlerhafter Buchungen.

Migration `20261004000000_bank_csv_profiles` ergänzt `BankCsvProfile` und nullable
Profil-/Prüfsummenbezüge am Import. Bestehende Quellen bleiben unverändert dem
Standardformat zugeordnet; kein erfundenes Profil und keine Umschreibung alter
Importhashes. Das vollständige Mapping wird im unveränderbaren Firmenprofil
gespeichert und über eine Same-Tenant-FK dauerhaft am Import festgehalten.
Änderungen benötigen ein neues Profil mit neuem Namen. UPDATE/DELETE sind
gesperrt; Historie hängt nicht von editierbaren Einstellungen ab. SQL prüft auch
Mappingstruktur, eindeutige Header, aktive Ersteller, Firma, Profilhash und das
50-Profil-Pilotlimit. Kein Archivierungs-/Löschworkflow in dieser Stufe.

Jeder Detail-/Zuordnungsabruf prüft die Profildefinition gegen deren Hash und
parst das Original erneut mit genau diesem Mapping. Beschädigte oder fehlende
Profile sperren betroffene Nachweise mit 503. Dieselbe Originaldatei am selben
Firmenkonto darf nicht nachträglich mit anderem Profil neu interpretiert werden;
Vorschau und Import liefern einen Konflikt. Idempotenz bindet Profilidentität und
Hash. Der Importwriter erzwingt jetzt ebenfalls `SET CONSTRAINTS ALL IMMEDIATE`
vor Erfolg, damit ein später Vollständigkeitsfehler zuverlässig gemeldet wird.

Prüfnachweise:

- Vollständiger Frontend-Lauf: 120 Suites / 786 Tests grün. Abschließende gezielte
  UI-/API-Prüfung nach den Bedienkorrekturen: sechs Suites / 34 Tests grün.
- Invoice-Service: 73 Tests grün; Datenbank-/Service-Build, Typecheck, gezieltes
  ESLint und Web-Build grün. Bekannte `appointmentService`-Mischimportwarnung bleibt.
- Echter JWT, Produktionsrouter und neue migrierte PostgreSQL-Wegwerf-DB:
  Rollen/Firmen, gefälschte Angaben, parallele identische Profilanlage, Wiederholung,
  sechs exakte Pflichtspalten, deklarierte Zusatzspalten, EUR-/Cent-Ablehnung,
  hashgebundene reine Vorschau und Profil-/Originalkonflikte geprüft.
- Original/BOM bleibt bytegetreu als UTF-8 gespeichert; Profil und Buchungen sind
  unveränderbar. Absichtlich nur im Labor beschädigtes Mapping sperrt Profiliste,
  Importdetail und nachgelagerte Bankzuordnung. SQL-Writer mit falschem Mapping
  oder firmenfremdem Bearbeiter wird abgewiesen. Tatsächliches 50-Profil-Limit in
  der zweiten Testfirma und fehlende Profiltabelle geprüft.
- Absichtlicher deferred Fehler nach Anlage von Import und Zeilen liefert 503,
  tatsächliche Import-/Buchungsbestände bleiben unverändert. Identischer Schlüssel
  funktioniert nach Fehlerbehebung. Keine zusätzlichen Zahlungen oder Änderungen
  an Salden, Jahreswerten, offenen Posten und Fälligkeiten durch Profile/Import.
- Eigener Browser-Laborlauf: Profil anlegen und nach erneutem Öffnen wiederverwenden;
  Vorschau bei Profilwechsel verwerfen; acht Spalten mit zwei ausdrücklich
  ausgelassenen Zusatzspalten prüfen, 12,34 / -5,00 EUR speichern. Wiederholung
  zeigt 0 neu / 2 bekannt und bestätigt, dass nichts doppelt angelegt wurde.
  Gespeicherte Nachweiszahlen bleiben ausdrücklich der ursprüngliche Importstand.
- Desktop 1280×720, Formular/Vorschau 320 px und gespeicherter Nachweis 390 px:
  kein horizontaler Überlauf. Sichtprüfung führte zum kürzeren Kopf und zum
  automatischen Scrollen ausschließlich des Inhaltsbereichs zum gespeicherten
  Ergebnis. Nachweise `output/bank-profile-desktop.png` und
  `output/bank-profile-mobile.png` zeigen den wiederholten synthetischen Import.
- Eigener Testtab geschlossen und Größenüberschreibung zurückgesetzt. Nach
  Unterbrechung wurde nur das über exakten Labor-Manager und Fixture-Herkunft
  identifizierte eigene Labor samt drei Testkonten entfernt. Der normale Lauf
  hatte seine eigene neue Datenbank und Testkonten bereits selbst bereinigt.

Migration nur im Wegwerflabor. Keine echte Firmenmigration, Bankverbindung,
Marktfreigabe oder neue Windows-Installer-Abnahme.

## Lieferantenrechnung zum Bankausgang prüfen

Bei einer gespeicherten Auszahlung können ADMIN und MANAGER in der Importliste
**Lieferantenrechnung prüfen** öffnen. Die App sucht in derselben Firma nach
freigegebenen und als bezahlt erfassten EUR-Rechnungen. Sie schlägt vollständige
Rechnungsnummern aus dem Verwendungszweck vor. Die manuelle Suche akzeptiert
eine genaue Rechnungsnummer, einen genauen Lieferantennamen oder beides.
Empfängername, Rechnungsdatum, Fälligkeit und gespeicherter Zahlungsstatus helfen
bei der Prüfung. Bankbetrag, Rechnungsnetto und bestätigter Zahlbetrag werden
getrennt angezeigt. Die Ansicht zeigt, ob Bankbetrag und Zahlbetrag übereinstimmen.
Ein Bankausgang mit aktiver Zuordnung oder Ursprung in einer Kundenrückzahlung
liefert keine Lieferantenvorschläge.

Bei einer freigegebenen, unbezahlt geführten EUR-Rechnung mit Original können
ADMIN und MANAGER den ausgewiesenen Zahlbetrag erfassen und ausdrücklich
bestätigen. Die Bestätigung ist an die unveränderliche Originaldatei gebunden.
Bei einer Korrektur sind der vorherige Stand und eine Begründung gespeichert.
Gleichzeitige Änderungen überschreiben einander nicht. Bestehende Belege bleiben
bis zur Prüfung ohne bestätigten Zahlbetrag. Das Erfassen löst keine Zahlung aus
und ändert weder das Rechnungsnetto noch den Zahlungsstatus. Die neue Migration
legt die Bestätigungen separat ab. Sie wurde im lokalen Testlabor geprüft.

Bei aktiver Schreibfreigabe im zentralen Einkauf können Administratoren eine
bereits ausgeführte Überweisung zur freigegebenen Lieferantenrechnung erfassen.
Empfänger und voller bestätigter EUR-Zahlbetrag müssen übereinstimmen. Der
Banktag liegt zwischen Rechnungsdatum und heute. Die App prüft Original,
Importdatei und Bestätigungsstand beim Speichern erneut. Die Rechnung wird mit
dem Bankdatum als bezahlt geführt. Jeder Bankausgang und jede Rechnung können
höchstens eine aktive Zuordnung haben. Ein bereits belegter Bankausgang steht
für Kundenrückzahlungen erst nach der Aufhebung wieder zur Verfügung.

Die Historie steht im Bankabgleich und in den Belegdetails. Sie enthält Betrag,
Bankdatum, erfassende Person sowie Zeitpunkt und Grund einer Aufhebung. Ein
Administrator kann die Zuordnung im Bankabgleich begründet aufheben. Die App
führt die Rechnung anschließend wieder offen. Die Aufhebung bleibt auch nach
Entzug der Schreibfreigabe möglich.

### Teil- und Sammelzahlungen prüfen und buchen

Bei einem noch verfügbaren Bankausgang öffnet **Teil- und Sammelzahlung prüfen**
eine Vorschau für bis zu 20 Rechnungen. Administratoren und Manager können
Belegvorschläge übernehmen und weitere Rechnungen über ihre genaue Nummer
suchen. Pro Rechnung werden geplanter Teilbetrag, bestätigter offener Betrag
und voraussichtlicher Rest angezeigt. Der unverteilte oder überschrittene
Bankbetrag steht separat darüber. Die App prüft unter anderem, ob alle Belege
zum selben Lieferanten gehören und ob eine Rechnung bereits bezahlt ist.

Ist der Bankbetrag vollständig verteilt und bleibt ein Rechnungsrest offen,
weist die Vorschau auf die Prüfung der Zahlungsbedingungen hin. Ein möglicher
Skontoabzug wird als offener Rest behandelt.

Administratoren können die geprüfte Verteilung bei aktiver Schreibfreigabe im
zentralen Einkauf buchen, sobald der Bankausgang vollständig zugeteilt ist.
Die App prüft vor der Buchung erneut den Bankbeleg, die bestätigten Zahlbeträge
und den aktuellen Stand aller Rechnungen. Die Verteilung wird gemeinsam
gespeichert. Eine Rechnung gilt erst als bezahlt, wenn alle aktiven Teilbeträge
zusammen ihren Zahlbetrag erreichen. Weitere Überweisungen können den Rest
decken. Die Historie ist im Bankabgleich und in den Belegdetails sichtbar.

Administratoren können eine gesamte Verteilung begründet aufheben. Die App
berechnet die Rechnungsreste aus den weiterhin aktiven Teilbeträgen neu. In
der Geschäftsführungsübersicht ist die Summe der offenen Lieferantenbelege als
Nettobelegwert beschriftet. Der tatsächliche Zahlrest steht je Rechnung in den
Belegdetails.

### Skonto anhand des Originals prüfen

Bei einer geplanten Zuordnung kannst du je Rechnung **Skonto prüfen** öffnen.
Übernimm Satz, Bemessungsgrundlage und Frist aus dem Original und bestätige
die Angaben. Die Vorschau berechnet den Abzug auf Cent und vergleicht den
zugeteilten Betrag mit dem Zahlbetrag nach Skonto. Sie zeigt eine Abweichung
und prüft die eingegebene Frist gegen das Bankdatum aus dem Import. Der
Zahlbetrag der Rechnung muss bereits am Original bestätigt sein.

Fälle mit bereits erfassten Teilzahlungen werden zur gesonderten Prüfung
gekennzeichnet. Administratoren können bei aktiver Schreibfreigabe die
Verteilung mit Skonto ausdrücklich buchen, wenn die Bedingungen passen und
der Bankbetrag vollständig verteilt ist. Der Server prüft die Verteilung vor
dem Speichern erneut. Überweisung und Skontoabzug stehen getrennt in der
Historie. Die Rechnung ist ausgeglichen, wenn beide Beträge zusammen den
bestätigten Zahlbetrag ergeben. Die begründete Aufhebung der Verteilung hebt
beide Bestandteile auf und berechnet den offenen Zahlbetrag neu.

Die Funktion erfasst den Ausgleich des offenen Belegs im Bankabgleich. Die
steuerliche Verarbeitung gehört zur Finanzbuchhaltung. [§ 17 UStG](https://www.gesetze-im-internet.de/ustg_1980/__17.html).

### CAMT-Kontoauszug prüfen und speichern

Der zentrale Bankimport unterstützt UTF-8-Dateien in `camt.053.001.08`.
Die im Auszug hinterlegte IBAN muss für jeden enthaltenen Auszug zum gewählten
Konto passen. Die Vorschau zeigt gebuchte EUR-Einzel- und Sammelposten mit
Buchungsdatum, Bankreferenz und Betrag. Der Import speichert das Original
einschließlich Prüfsumme. Gespeicherte Einzelposten stehen in den bestehenden
Prüfwegen für Kunden- und Lieferantenzahlungen bereit.

Ein Sammelposten zählt einmal mit dem gebuchten Gesamtbetrag. Die Vorschau
und der gespeicherte Import zeigen die Anzahl laut Bank, soweit vorhanden,
und die verfügbaren Einzelumsätze mit Betrag, Name und Verwendungszweck.
Die Aufschlüsselung kann vollständig, teilweise oder auf die Gesamtsumme
beschränkt sein. Fehlende Einzelbeträge bleiben offen.

Aktive Administratoren und Manager können einen Einzelumsatz mit ausgewiesenem
Betrag mit einer Rechnung der eigenen Firma verbinden. Für Eingänge stehen
freigegebene Kundenrechnungen und für Ausgänge geprüfte Lieferantenrechnungen
zur Auswahl. Die Suche verwendet ganze Rechnungsnummern aus dem Verwendungszweck
oder eine eingegebene Rechnungsnummer. Bankname, Betrag, Verwendungszweck und
Rechnungsdaten bleiben beim Prüfen sichtbar. Die App übernimmt jeden Treffer erst
nach Auswahl und Bestätigung mit Begründung. Pro Einzelumsatz ist eine Zuordnung
aktiv. Aufhebungen bleiben im Verlauf mit Bearbeiter, Zeitpunkt und Grund erhalten.
Für Lieferantenrechnungen zeigt die Suche den Nettobetrag. Rechnungsstatus,
Zahlungsdaten und Auswertungen ändern sich durch die Zuordnung nicht.

Nach der Zuordnung eines positiven Einzelumsatzes kann ein Administrator oder
Manager **Zahlung erfassen**. Die Prüfung zeigt Bankdatum, Einzelbetrag und
offenen Rechnungsbetrag vor und nach der Buchung. Betrag und Datum stammen aus
dem gespeicherten Bankoriginal. Teilzahlungen lassen den Rest offen. Ist der
Betrag vollständig gedeckt, erhält die Rechnung den Status **Bezahlt**.

Die Buchung wird blockiert, wenn der Betrag den offenen Betrag überschreitet,
das Bankdatum vor der Rechnung liegt oder bereits eine Überweisung mit gleichem
Betrag am Buchungstag oder in den sieben Tagen davor oder danach vorliegt.
Zahlungseintrag und Bezug zum Einzelumsatz werden gemeinsam gespeichert. Eine
Korrektur erzeugt einen Gegenbuchungseintrag und berechnet den offenen Betrag neu.
Erst danach lässt sich die Belegzuordnung aufheben.

Für einen negativen Einzelumsatz kann ein Administrator nach der
Belegzuordnung eine bereits ausgeführte Lieferantenzahlung erfassen.
Voraussetzung sind die aktive Firmenfreigabe, die geprüfte Eingangsrechnung
mit Original und bestätigtem Zahlbetrag sowie ein passender Bankempfänger,
Betrag und Buchungstag. Der Ablauf übernimmt Bankdatum und Betrag aus dem
Einzelumsatz. Teilzahlungen lassen den Rest offen. Weitere Einzelumsätze
können den Restbetrag ausgleichen. Mehrere Einzelumsätze desselben
Sammelpostens lassen sich unabhängig erfassen.

Über **Skonto erfassen** werden Satz, Berechnungsbasis und Frist aus dem
Rechnungsoriginal bestätigt. Die Prüfung vergleicht den Bankbetrag am
Buchungstag centgenau mit dem Zahlbetrag nach Skonto. Diese Buchungsart
setzt voraus, dass für die Rechnung noch keine Teilzahlung vorliegt und
dass Überweisung und Skonto zusammen den bestätigten Betrag decken.

Die Zahlungshistorie zeigt Bankreferenz, Einzelumsatznummer, Bearbeiter und
Begründung. Überwiesener Betrag und Skonto sind getrennt ausgewiesen. Eine
Korrektur berechnet den Rest neu und bleibt in der Historie erhalten.

Die Buchungs-ID stammt aus `AcctSvcrRef`. Gleiche Bankreferenz und identische
Inhalte werden auch formatübergreifend als bekannt erkannt. Bei abweichender
Referenz werden mögliche Überschneidungen am selben Buchungstag gesperrt.
Das gilt für gleiche Beträge im anderen Format sowie für Einzelposten, die
zum Betrag eines belegten Einzelumsatzes oder zum offenen Betrag eines
unvollständig aufgeschlüsselten Sammelpostens passen könnten. Widersprüche
bei Summen, Anzahl oder Buchungsrichtung sowie unvollständige Auszugsseiten,
Fremdwährungen und Reversal-Posten führen zu einer Fehlermeldung für die
gesamte Datei.

Das öffentliche Beispiel der Deutschen Kreditwirtschaft enthält Sammelposten
und wiederholte Platzhalter für Bankreferenzen. Die Laborprüfung mit eindeutigen
Referenzen umfasst sechs Einzelposten, einen vollständig aufgeschlüsselten
Sammelposten und zwei Sammelposten, für die nur die Gesamtsummen vorliegen.
[Beispiele und Spezifikation der Deutschen Kreditwirtschaft](https://www.ebics.de/de/datenformate/ergaenzende-dokumente).

### Bankzahlungen in der Geschäftsführung

Unter **Geschäftsführung → Bestätigte Bankzahlungen** stehen Kunden- und
Lieferantenzahlungen sowie Kundenrückzahlungen nach Bankdatum zur Verfügung.
Die Monats- und Jahressummen enthalten aktive Zahlungen mit Banknachweis.
Skonto ist separat ausgewiesen. Bei neu aus einem Bankumsatz erfassten
Zahlungen bleibt der Originalnachweis auch nach Aufheben einer
Belegverknüpfung erhalten. Bei nachträglich zugeordneten manuellen
Überweisungen zählt die aktive Bankzuordnung. Korrekturen entfernen den
betroffenen Zahlungseintrag aus seinem ursprünglichen Bankmonat.
Die Übersicht bildet den aktuellen Stand der abgeglichenen EUR-Auszüge ab.

Über einen Betrag in der Monats- oder Jahresansicht sowie im Vorjahresvergleich
öffnet sich der Zahlungsnachweis. Er verwendet denselben Buchungszeitraum und
dieselben Zahlungsregeln wie die Übersicht. Jeder Eintrag zeigt Bankdatum,
Bankreferenz und die zugehörige Rechnung. Aufgeschlüsselte CAMT-Sammelzahlungen
zeigen auch die Nummer des Einzelumsatzes. Beim Skonto stehen Abzug und
tatsächlich überwiesener Betrag getrennt. Die Summe im Nachweis umfasst alle
Seiten. Bei einer Abweichung kann die Übersicht direkt aktualisiert werden.
**Bankbuchung ansehen** öffnet die ausgewählte Buchung aus dem gespeicherten
Kontoauszug mit Absender oder Empfänger, Verwendungszweck und Originalbetrag.
Bei einer aufgeschlüsselten Sammelbuchung stehen Gesamtbetrag und Einzelumsatz
nebeneinander. Der Importnachweis zeigt Datei, Kontokürzel, Importzeit und
Prüfsumme. Vor der Anzeige prüft die App die Buchung gegen die Quelldatei.

**Zahlungsnachweise als CSV** lädt alle bestätigten Nachweise der geöffneten
Zahlungsart für den gewählten Monat oder das Jahr herunter. Bankbetrag und
Skonto stehen in getrennten Spalten. Je Download sind bis zu 5.000 Nachweise
möglich. Die CSV dient der Prüfung und Übergabe an die Buchhaltung.

## Nächster freizugebender Schritt

Konkrete Bankexportprofile, den Sieben-Tage-Pilot und Sammelzahlungen mit
anonymisiertem Referenzkorpus fachlich abnehmen. Teilbuchungen in diese Abnahme
aufnehmen. Lieferantenzahlungen mit anonymisierten Bankauszügen und Originalen
fachlich abnehmen. Teil- und Sammelbuchungen einschließlich Aufhebung in diese
Abnahme aufnehmen. Skontoprüfung, Buchung und Aufhebung mit echten anonymisierten
Zahlungsbedingungen abnehmen. Den CAMT-Import, die Belegzuordnung sowie
Kunden- und Lieferantenzahlungen einschließlich Teilzahlungen, Skonto
und Korrekturen mit anonymisierten Bankexporten abnehmen. Die Monats- und
Jahreswerte dabei mit den tatsächlich abgeglichenen Auszügen vergleichen.
Keine automatische
Zahlungs-, Skonto- oder Zuordnungsentscheidung als Ersatz für die Fachprüfung.

Vor Firmeneinsatz: fachlicher Referenzkorpus echter anonymisierter Bankexporte,
Backup/Restore, Datenexport/Aufbewahrungsregeln, neue Migration nur auf gesicherter
Kopie, gemeinsam aktualisierte API/Web/Desktop und frischer Windows-Installer mit
Abnahme. In diesem Arbeitsschritt wurde nichts auf einer echten Firmendatenbank
ausgerollt und kein neuer Installer gebaut.
