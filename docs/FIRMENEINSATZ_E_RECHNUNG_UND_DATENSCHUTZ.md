# Bauplan Buddy bei MB Metallbau Höfelmeyer GmbH

Prüfunterlage für Geschäftsführung, Buchhaltung und Datenschutz. Stand 21.11.2026.
Die Vorlage geht von einem internen Einsatz bei MB Metallbau Höfelmeyer GmbH aus.
Die tatsächlich eingesetzten Dienste, Zuständigkeiten und Speicherorte sind vor Ort einzutragen.

## Rechnungen und Aufbewahrung

| Prüffall | Was die Buchhaltung am Muster prüft | Nachweis im Projekt |
| --- | --- | --- |
| Standardrechnung nach Auftragsbestätigung | Rechnungsnummer, Firmen- und Kundendaten, Leistungszeitraum, Positionen, Bestellbezug, Steuer und Beträge zwischen Auftragsbestätigung, XML, PDF und Buchhaltung vergleichen. | Synthetische Beispiele mit KoSIT geprüft. Muster mit Firmendaten steht aus. |
| Bauleistung nach § 13b UStG | Steuerberatung klärt die Anwendbarkeit am konkreten Auftrag. Kundenkennung, steuerliche Einstufung, Rechnungshinweis sowie PDF und XML prüfen. | Der technische Fall mit hinterlegtem Nachweis ist geprüft. |
| Abschlags- und Schlussrechnung | Zahlungseingänge mit Leistungsdatum abgleichen. Bezahlte, teilweise bezahlte, offene, stornierte und als Entwurf gespeicherte Abschläge getrennt prüfen. Netto-, Steuer- und Bruttobeträge, Restforderung sowie Referenzen im PDF und XML unabhängig nachrechnen. | Zahlungsgebundener Abzug und Restübernahme im Entwicklungsprojekt geprüft. Firmenabnahme und die unten genannten Sonderfälle sind offen. |
| Korrektur/Storno | Originalbezug, Beträge, offene Forderung und Behandlung bereits erfasster Zahlungen prüfen. Ursprungsrechnung und Korrektur müssen im Archiv auffindbar bleiben. | Technische Pilotnachweise für mehrere Fälle vorhanden. Betriebliche Abnahme offen. |
| Lieferantenrechnung | Je eine typische XRechnung und, falls genutzt, ZUGFeRD-Rechnung empfangen. Originaldatei, Belegnummer, Beträge und Buchungsbezug aus Archiv und Buchhaltung wiederfinden. | Isolierte Eingangstests mit synthetischen Belegen. Die Übergabe an die eingesetzte Buchhaltung und das Archiv steht zur Prüfung aus. |
| Öffentlicher Auftrag, falls relevant | Mit den Vorgaben des konkreten Auftraggebers prüfen, welche Käuferreferenz, Anhänge und welcher Übermittlungsweg gefordert sind. Ein Test über den vorgesehenen Empfangsweg dokumentiert die Annahme. | Testversand über lokalen Mailserver liegt vor. Annahme beim konkreten öffentlichen Auftraggeber offen. |
| Versand, Export und Rücksicherung | Freigegebene Datei beim Testempfänger mit dem Original vergleichen. Einen Ausgangs- und einen Eingangsbeleg samt Zuordnung unabhängig aus einer Sicherung wiederherstellen und für die Buchhaltung bereitstellen. | Lokaler Testmailserver mit bytegleichen Anlagen. Firmen-Mailserver, Archivweg und Rücksicherung im vorgesehenen Betrieb offen. |

Das BMF nennt grundsätzlich acht Jahre Aufbewahrung für ein- und ausgehende
Rechnungen. Der strukturierte Originalteil der E-Rechnung muss unversehrt in
seiner ursprünglichen Form erhalten bleiben. Weitere aufbewahrungspflichtige
Informationen in einem PDF oder Anhang sind zusätzlich zu berücksichtigen.
Die Verfahrensdokumentation soll den tatsächlichen Weg vom Eingang oder der
Erstellung bis zum Wiederfinden im Archiv erklären. Angaben zu Fristen und
Übergangsregeln am konkreten Fall prüfen. [BMF-FAQ][bmf] · [§ 14b UStG][ustg14b] · [GoBD][gobd]

### Historischer Befund zur Schlussrechnung (vor den Korrekturen)

Aktueller Entwicklungsstand vom 21.11.2026: Die tatsächliche zentrale
Erstellung prüft Zahlungsnachweise und Leistungsdatum. Vollständig bezahlte
Abschläge sowie belegte Teilzahlungen werden mit dem tatsächlich vereinnahmten
Betrag abgezogen. Bei einem vollständig unbezahlten, versendeten Abschlag
bleibt dieser Abzug null; seine gesamte Forderung wird separat übernommen.
Noch nicht versendete Abschlagsentwürfe bleiben gesperrt. Der unbezahlte Rest eines teilweise bezahlten Abschlags
wird mit Versand der Schlussrechnung in deren Forderung übernommen.
Die ursprünglichen Beträge und Zahlungseinträge bleiben nachvollziehbar.
Zusätzliche Eingänge vor Freigabe benötigen einen erneuten Entwurfsabgleich.
Standard- und §-13b-Muster wurden mit PostgreSQL und KoSIT geprüft;
Rechnungsversand wurde ausschließlich im Testzustand nachgestellt.
Zahlungen zwischen dem Tag nach Leistungsausführung und dem Rechnungsdatum
werden separat ausgewiesen und mindern den offenen Zahlbetrag. Die
Rückabwicklung bereits freigegebener Belege mit dieser Verrechnung bleibt offen.
Die Prüfung mit Buchhaltung/Steuerberatung und das Einspielen in den
Firmenbetrieb sind weiterhin erforderlich.

Der folgende Befund dokumentiert den früheren Rechenkern ohne diese
Zahlungsprüfung und beschreibt nicht den aktuellen zentralen Erstellungsweg.

In der Auftragsabrechnung übernimmt `loadBillingEntries` den Rechnungsstatus
und die fakturierten Beträge. `calculateFinalOrderInvoice` zieht dabei alle
nicht stornierten Abschläge ab. Derselbe Abzug fließt bei der Schlussrechnung
in die XML-Angabe `PrepaidAmount` ein. Der Ablauf liest für diesen Abzug weder
die Zahlungseingänge noch den Zeitpunkt der Leistungsausführung.

Musterauftrag über 10.000,00 € netto zzgl. 1.900,00 € Umsatzsteuer, insgesamt
11.900,00 €. Ein Abschlag beträgt 2.000,00 € netto zzgl. 380,00 € Umsatzsteuer,
insgesamt 2.380,00 €.

| Zustand des Abschlags | Abzug im damaligen Rechentest | Erwartung für diesen Musterfall |
| --- | ---: | --- |
| Vollständig vor Leistungsausführung bezahlt | 2.380,00 € | 2.380,00 € bei bestätigtem Zahlungseingang und entsprechend ausgestellter Rechnung. Rest 9.520,00 €. |
| Versendet, ohne Zahlungseingang | 2.380,00 € | 0,00 € als vereinnahmter Abschlag. Die offene Abschlagsforderung und ihre Behandlung gesondert abstimmen. |
| Entwurf, ohne Zahlungseingang | 2.380,00 € | 0,00 € als vereinnahmter Abschlag. |
| Teilweise vor Leistungsausführung bezahlt | Der Rechenweg übernimmt den vollen Rechnungsbetrag. | Nur der tatsächlich vereinnahmte Betrag einschließlich des zugehörigen Steueranteils kommt für den Abzug in Betracht. |

Die ersten drei Zeilen wurden mit dem gemeinsamen Rechenkern nachgestellt.
37 bestehende Tests zu Auftragsabrechnung, XML-Vorprüfung und XML-Erzeugung
bestanden. Sie decken die fachliche Abweichung beim Zahlungseingang nicht ab.
Vor Nutzung dieses Schlussrechnungswegs müssen Zahlungsnachweise und
Leistungsdatum in Berechnung, Freigabe und Ausgabe berücksichtigt werden.
Anschließend PDF, XML und Rechnungsbetrag mit den Fällen oben abgleichen.
[§ 14 Abs. 5 UStG][ustg14] · [BMF-FAQ zu Endrechnungen][bmf]

## Entwurf für die interne Nutzung

**Konten und Zugriff.** Mitarbeitende nutzen ihr persönliches Firmenkonto.
Zugriff erhalten sie für die Aufgaben, die ihnen zugewiesen sind.
Zugangsdaten bleiben persönlich. Die zuständige Administration überprüft die
Rechte bei Aufgabenwechsel und entzieht sie beim Ausscheiden. Buchhaltung und
Geschäftsführung legen fest, wer Belege prüfen, freigeben und versenden darf.

**Belege und Daten.** Kunden-, Lieferanten- und Beschäftigtendaten werden für
betriebliche Aufgaben verarbeitet. Beschäftigte melden falsch zugeordnete
Belege, falsche Empfänger und vermutete unberechtigte Zugriffe an
`[interne Meldestelle und Kontakt ergänzen]`. Rechnungsoriginale und
Korrekturbelege werden über den festgelegten Weg abgelegt.

**Bearbeiteranzeige und Arbeitszeiten.** Falls diese Funktionen eingesetzt
werden, beschreibt die Firma den Zweck, die konkret sichtbaren Angaben, den
berechtigten Personenkreis und die Dauer der Speicherung. Besteht ein
Betriebsrat, ist seine Mitbestimmung bei Funktionen zur Verhaltens- oder
Leistungskontrolle zu prüfen. [§ 87 Abs. 1 Nr. 6 BetrVG][betrvg]

## Datenschutzangaben vor dem Start vervollständigen

| Angabe | Für MB Höfelmeyer einzutragen oder abzugleichen |
| --- | --- |
| Verantwortlicher und Kontakt | Firmenkontakt für Datenschutzanfragen und gegebenenfalls Kontakt des Datenschutzbeauftragten. |
| Zwecke und Rechtsgrundlagen | Auftragsbearbeitung und Abrechnung, Benutzerkonten, Zugriffsprotokolle sowie gegebenenfalls Zeit- und Bearbeiteranzeige jeweils einzeln bewerten. |
| Daten und Empfänger | Tatsächliche Beschäftigten-, Kunden- und Lieferantendaten sowie Empfänger je Prozess erfassen. Vorhandene Datenschutzhinweise damit abgleichen. |
| Betrieb und Dienstleister | Speicherorte, Anmeldung, Mail, Sicherung, Wartungszugriff und etwaige Übermittlungen außerhalb des EWR aufnehmen. Prüfen, welcher Dienstleister als Auftragsverarbeiter tätig wird und wo ein Vertrag nach Art. 28 DSGVO erforderlich ist. |
| Schutz und Speicherfristen | Rollen und Zugriffsrechte, Sicherung und Wiederherstellung, Löschfristen nach Datenart und Umgang mit Vorfällen dokumentieren. Gesetzliche Aufbewahrungspflichten für Rechnungen einplanen. |
| Informationen und Rechte | Für die betroffenen Personen verständlich festhalten, welche Daten für welchen Zweck verarbeitet werden, wie lange sie gespeichert werden und wohin sich Beschäftigte und externe Kontakte mit ihren Rechten wenden können. |

Die öffentliche Firmenregistrierung ist in der Beispielkonfiguration
deaktiviert. Der Gateway kann Versionen und URLs der Rechtstexte bei der
Registrierung protokollieren. Für den internen Betrieb sollten die
Datenschutzhinweise den verwendeten Datenflüssen entsprechen. Wenn andere
Unternehmen die App nutzen sollen, kommt die Prüfung von Nutzungsvertrag,
Leistungsumfang, Datenherausgabe und datenschutzrechtlichen Rollen hinzu.
[DSGVO, insbesondere Art. 13, 14, 28 und 32][dsgvo] · [Auftragsverarbeitung][avv] · [§ 305 BGB][agb]

## Angaben für den ersten Firmenmusterfall

- **Buchhaltung** trägt Rechnungsart, anonymisierte Auftragsbestätigung,
  Positions- und Steuerbeträge, Leistungsdatum, Zahlungseingänge und erwartete
  Ergebnisse je Beleg zusammen.
- **IT oder Administration** trägt Betriebsmodus, Testversion, Mailweg,
  vorgesehenes Archiv und Wiederherstellungsziel ein. Zum Test gehören
  Belegdateien, Prüfbericht, Versandnachweis und Ergebnis der Rücksicherung.
- **Geschäftsführung** hält für den jeweiligen Ablauf fest, wer ihn geprüft hat,
  welche Abweichungen offen sind und welchen Umfang die Firma einsetzen will.

Technischer Stand und Befehle für den Ende-zu-Ende-Test stehen im
[Beta-Prüfprotokoll](BETA_TEST_GATE.md). Die Beschreibung der
[Belegkette](CUSTOMER_ORDER_CONFIRMATION_CHAIN.md) und der
[Wiederherstellung](CENTRAL_BACKUP_RECOVERY.md) enthält die bisherigen Nachweise.

[bmf]: https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html
[ustg14]: https://www.gesetze-im-internet.de/ustg_1980/__14.html
[ustg14b]: https://www.gesetze-im-internet.de/ustg_1980/__14b.html
[gobd]: https://ao.bundesfinanzministerium.de/ao/2025/Anhaenge/BMF-Schreiben-und-gleichlautende-Laendererlasse/Anhang-33/inhalt.html
[betrvg]: https://www.gesetze-im-internet.de/betrvg/__87.html
[dsgvo]: https://www.bfdi.bund.de/SharedDocs/Downloads/DE/Broschueren/INFO1.pdf
[avv]: https://www.datenschutz.rlp.de/themen/auftragsverarbeitung
[agb]: https://www.gesetze-im-internet.de/bgb/__305.html
