# Beta ohne eigene Domain

Entscheidungsstand: 05.10.2026. Der Nutzer möchte die Beta zunächst ohne
Domainkauf testen. Das ist möglich; eine eigene Domain ist keine Voraussetzung.
Es gibt noch keinen veröffentlichten Beta-Link.

Aktuelle Entscheidung: Zuerst die vollständigen Abläufe lokal abnehmen, ohne
zusätzliche Hostingkosten. Die Online-Beta samt eventuellen Backend-Kosten
wird bis zur bestandenen Abnahme zurückgestellt. Keine Worker-, Access-Regel-,
Domain-, Tarif- oder kostenpflichtige Diensteinrichtung in dieser Phase.
Das bereits abgeschlossene Zero-Trust-Free-Onboarding bleibt erhalten.

## Gewählter Weg für eine spätere Online-Beta

Die bestehende React-Weboberfläche auf Cloudflare Workers Static Assets mit
einer bereitgestellten `workers.dev`-Adresse, davor Cloudflare Access für eine
ausdrücklich freigegebene Testergruppe. Die eigene Domain wird bis zum späteren
Produktstart verschoben. Die Node-API und PostgreSQL werden dafür nicht nach
D1 oder in einen neuen Workers-Rechenkern migriert.

Cloudflare vergibt Worker-Adressen nach dem Muster
`<Workername>.<Konto-Subdomain>.workers.dev`; ein eigener Domainanschluss ist
dafür nicht erforderlich. Das Muster ist **kein existierender Testlink**.
Nach dem vom Nutzer abgeschlossenen Onboarding bestätigt die erneute
Kontoprüfung am 05.10.2026 die vorhandene `workers.dev`-Konto-Subdomain
(`GET /workers/subdomain`, HTTP 200). Der vorherige Fehler `10007` ist damit
behoben. Die persönliche Konto-Subdomain wird hier nicht gespeichert.
Es existiert weiterhin kein Worker für die App und kein veröffentlichter
Beta-Link; eine Konto-Subdomain allein veröffentlicht noch keine Anwendung.
[Cloudflare: workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)

Eine aktivierte `workers.dev`-Adresse ist ohne zusätzliche Schutzmaßnahmen
öffentlich. Deshalb zuerst Zugriffsschutz und Testerfreigaben prüfen, dann erst
eine erreichbare Beta freigeben. `noindex` oder eine schwer erratbare URL reichen
nicht. Access ersetzt außerdem nicht die Anmeldung, Mandantentrennung und
Fachrechte der App.
[Cloudflare: Schutz für Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)

## Was aktuell noch fehlt

- Zero Trust ist jetzt eingerichtet: Die Organisationsabfrage liefert HTTP 200
  und bestätigt eine Organisation mit Auth-Domain. Der Nutzer bestätigt den
  Tarif „Zero Trust Free“. Der vorherige Fehler `access.api.error.not_enabled`
  ist behoben. Dieser GET-Check prüft nicht den Abrechnungsvertrag.
- Es fehlen weiterhin der konkrete App-Zugangsschutz und die Testerfreigabe:
  Die vollständig gelesenen ersten API-Seiten melden 0 Access-Anwendungen und
  0 wiederverwendbare Richtlinien. Ein Identity Provider vom Typ `cloudflare`
  ist vorhanden. Das ist noch kein getesteter Beta-Anmeldeweg; andere
  Loginverfahren wurden nicht eingerichtet.
- Konkrete HTTPS-Beta-Adresse und App-Schutz fehlen. Der Nutzer hat inzwischen
  genau eine erste Tester-E-Mail ausdrücklich benannt. Die persönliche Adresse
  wird nicht im Repository gespeichert. Noch keine Freigaberichtlinie angelegt.
- Eine von vorhandenen Firmenbeständen getrennte, online erreichbare Test-API,
  Datenbank, RabbitMQ und Auth-Konfiguration fehlen weiterhin. Cloudflare liefert
  hier nur das Webfrontend; die vorhandenen `localhost`-Dienste sind vom Handy
  eines externen Testers nicht über diesen Link erreichbar.
- CORS, Supabase-Redirects, E-Mail-Einladungen und Passwortzurücksetzen müssen
  die tatsächliche Beta-Adresse verwenden. Kein ungeprüftes Übernehmen der
  bestehenden Supabase-Konfiguration oder Öffnen der lokalen Datenbankports.
- Kontrollierte Mail-Sinks und synthetische Testdaten verwenden; keine reale
  Kundenmail oder Zahlungsintegration unbemerkt aktivieren.

Das Zero-Trust-Onboarding wurde vom Kontoinhaber abgeschlossen und die
Organisation anschließend per API bestätigt. Tarifwahl und Zahlungsangaben
wurden nicht durch den Agenten geändert. Keine Zahlungsangaben in Chat oder
Repository eintragen. Der Free-Tarif ist keine Kostenfreigabe für neue
Backend-, Datenbank-, Auth- oder sonstige kostenpflichtige Ressourcen.
[Cloudflare: Zero Trust einrichten](https://developers.cloudflare.com/cloudflare-one/setup/)

Reine statische Assets sind laut Cloudflare kostenlos auslieferbar und haben
keine zusätzlichen Asset-Speicherkosten. Daraus folgt **keine Kostenfreiheit
der gesamten Beta**: Backend, Auth, Datenbank, Mail, Schutzplan und weitere
Funktionen müssen unabhängig auf Tarif/Limits geprüft werden.
[Cloudflare: Static-Asset-Abrechnung](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)

## Reihenfolge

Die folgenden Online-Schritte sind zurückgestellt. Vorrang hat die lokale
Fach-, Rollen-, Web-/Windows- und Wiederherstellungsabnahme nach dem
[Finanz- und Kalkulationsgate](PRE_RELEASE_FINANCE_CALCULATION_GATE.md).

1. Konto-Onboarding ist abgeschlossen: Zero-Trust-Organisation und
   Konto-Subdomain sind per API bestätigt. Die benannte erste Tester-E-Mail
   ausschließlich für die spätere auf diesen Tester beschränkte
   Freigaberichtlinie verwenden. Der Backend-Kostenrahmen bleibt offen; der
   Nutzer bittet zunächst um Preis- und Gratisoptionen. Noch kein App-Schutz
   oder Worker angelegt.
2. Separate Beta-Backend-/Auth-/Datendienste mit kontrolliertem Kostenrahmen
   vorbereiten und ihre Isolation unabhängig nachweisen.
3. Testerbezogene Access-Richtlinie vorbereiten, Schutz auch für Assets und
   sämtliche erreichbaren Aliasadressen testen. Keine breite Kontofreigabe.
4. Hosting-Profil gezielt für die geschützte `workers.dev`-Beta erweitern und
   neu prüfen. Die derzeitigen lokalen Profile bleiben absichtlich geschlossen:
   `workers_dev=false`, `preview_urls=false`, keine Live-Deploy-Skripte. Der
   Wunsch nach einer Beta-Adresse hat diese Sperren noch nicht aufgehoben.
5. Frontend-/Backend-Konfiguration abgleichen, `/ready`, echte Anmeldung,
   Fremdtester-Ausschluss, Rollen/Firmen und Fachprozesse testen. Erst danach
   explizit freigegebenen Online-Test und Beta-Link ausgeben.

Wer zunächst nur am eigenen Windows-PC testet, benötigt weder Domain noch
Cloudflare-Onboarding. Der lokale Hosting-Smoke-Test prüft jedoch nur Oberfläche,
Routing und Header, **keine** vollständigen Geschäftsvorgänge. Eine fachliche
Beta verlangt das echte isolierte Anwendungslabor mit Anmeldung und Testdaten.

Der bestehende [Hosting-Preflight](../infra/cloudflare/README.md) akzeptiert
bereits HTTPS-Anbieteradressen ohne eigene Domain; ein Regressionstest sichert
dies ausdrücklich ab. Keine Konfiguration, API oder Firmendaten wurden für
eine Veröffentlichung verändert.
