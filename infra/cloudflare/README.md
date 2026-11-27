# Cloudflare-Webtest: lokale Vorbereitung, keine Veröffentlichung

Stand: 05.10.2026. Getrenntes Hosting-Paket für das vorhandene React/Vite-
Frontend. Node-API, PostgreSQL, RabbitMQ und der AWS-Frankfurt-Produktionsplan
bleiben unverändert. Cloudflare führt hier keine Geschäftslogik oder Datenbank aus.
Web und Desktop sollen dieselbe freigegebene zentrale API nutzen; die lokale
Desktop-Beta ist damit noch nicht auf zentralen Betrieb umgestellt.

Der anschließende [tatsächliche Konto-/Dienst-Bestandscheck vom 05.10.2026](../../docs/CLOUDFLARE_STAGING_BESTAND.md)
bestätigt den Lesezugriff auf ein Cloudflare-Konto, dort aber 0 sichtbare Zonen,
Worker-Skripte und Worker-Domains. Die drei Staging-Dateien fehlen weiterhin.
Lokale Auth-/DB-/Broker-Labore sind vorhanden, aber kein freigegebenes Online-Staging.
Eine eventuell bei einem anderen Anbieter registrierte Domain ist damit nicht ausgeschlossen.

Nutzerentscheidung vom 05.10.2026: [Beta ohne eigene Domain](../../docs/BETA_OHNE_EIGENE_DOMAIN.md)
über eine geschützte `workers.dev`-Adresse planen. Kein Domainkauf nötig;
Nach dem Nutzer-Onboarding sind Zero-Trust-Organisation und Konto-Subdomain
per API bestätigt; der Nutzer bestätigt „Zero Trust Free“. Noch keine Access-
Anwendung, Schutzrichtlinie oder Worker angelegt. Online-Backend mit Auth und
Testdaten sowie Backend-Kostenfreigabe fehlen weiterhin; eine erste Tester-E-Mail wurde
vom Nutzer benannt, aber noch nicht in einer Access-Richtlinie freigegeben.
Die lokalen geschlossenen Hosting-Profile bleiben unverändert; noch kein
erreichbarer Beta-Link.

## Zwei ausdrücklich getrennte Ziele

| Ziel | Inhalt | Freigabe |
| --- | --- | --- |
| `lab` | Echter Frontend-Build, synthetischer öffentlicher Auth-Schlüssel, reservierte `.invalid`-API/Auth-Adressen | Nur lokale Verpackungs-/Startprüfung; keine Anmeldung und keine Geschäftsvorgänge |
| `staging` | Eigene HTTPS-Webadresse, API und Auth-Konfiguration; Abgleich mit explizitem Backend-Export und Produktionsinventar | Build gesperrt, solange Angaben/Abgleich fehlen; noch kein Remote-Deployment |

Ausgabe ausschließlich unter `infra/cloudflare/.build/<Ziel>`. Das vorhandene
Desktop-`dist`, `.env.local`, öffentliche Originaldateien und Firmendaten werden
nicht verändert. Root-Env-Dateien werden nicht geladen; geerbte `VITE_*`-Werte
werden entfernt und nur die erlaubten Frontend-Werte eingesetzt. Service-URLs,
Produktions-Stripe-Konfiguration oder versehentlich `VITE_`-präfixierte private
Schlüssel werden nicht übernommen.

Wrangler ist lokal auf **4.147.0** festgelegt, mit eigenem npm-Lockfile. Kein
globales CLI-Upgrade, keine zusätzliche Wrangler-Anmeldung. Die zuvor
angemeldeten Codex-MCP-Server sind unabhängig von Wrangler-CLI-Zugangsdaten.

## Lokal prüfen

Im Repository-Hauptverzeichnis mit Node 22/npm 11:

```powershell
npm ci --prefix infra/cloudflare
npm --prefix infra/cloudflare test
npm --prefix infra/cloudflare run build:lab
$env:WRANGLER_SEND_METRICS = 'false'
npm --prefix infra/cloudflare run dry-run:lab
npm --prefix infra/cloudflare run smoke:lab
```

Die CLI-Einstiege prüfen zuerst das unveränderte Buildartefakt, verweigern
zusätzliche Routing-/Remote-Argumente und schalten Wrangler-Telemetrie aus.
Frontend-Abhängigkeiten aus dem Root-Lockfile müssen installiert sein; der Build
verwendet die bestehende Vite-Konfiguration und die lokalen deutschen OCR-Assets.
Der Smoke-Test startet mittels Cloudflares `createTestHarness` seine eigene
temporäre lokale Laufzeit, verwendet einen eigenen Port und schließt Server und
Browser danach. Er kontaktiert keine API/Anmeldung, meldet keine Benutzer an und
führt keine Datenbankmigrationen aus. Desktop- und Handy-Ansicht werden in einem
frischen Browserprofil ohne bestehende Sitzungen geprüft.

Für eine manuelle lokale Ansicht kann `npm --prefix infra/cloudflare run dev:lab`
gestartet werden: `http://127.0.0.1:8787/#/login`. Dieser Prozess bleibt bis zum
bewussten Beenden aktiv. Es gibt keine funktionsfähige Anmeldung im Verpackungslabor.

## Schutz im Hosting-Build

- Öffentliche `workers.dev`- und Preview-Adressen ausdrücklich deaktiviert;
  keine Route, Konto-ID, produktiven Bindings, Cloud-Ressourcen oder Live-Deploy-Skripte.
- `HashRouter` verwendet `/#/…`. Nur vorhandene Assets werden ausgeliefert;
  unbekannte URLs und `/api/*` geben 404 statt vermeintlich erfolgreichem HTML.
- Nur vier freigegebene Public-Dateien plus ein eigener Service Worker werden
  übernommen. Der Desktop-Updateendpunkt unter `public/api` wird nicht ausgeliefert.
- `_headers`: CSP mit exakten API/Auth-Ursprüngen und Hashes der Inline-Skripte,
  kein pauschales `unsafe-inline`/`unsafe-eval` für Skripte; kein Framing,
  `nosniff`, keine Referrer, keine Indexierung und `no-store`.
- Kamera für mobile Scans und Standort nur auf eigenem Ursprung zulässig;
  kein Mikrofon. Drittanbieter-Inhalte werden nicht pauschal freigegeben.
- Der neue Service Worker hat **keinen** Fetch-Cache und **keine** Offline-
  Schreibwarteschlange. Er löscht keine vorhandenen Browserdaten; für Staging
  trotzdem immer einen neuen Ursprung/frisches Profil verwenden. Supabase-
  Sitzungen können weiterhin im Browser gespeichert werden; das ist kein
  Nachweis, dass sämtliche Anwendungsmodule frei von lokalem Speicher sind.
- Hashbericht außerhalb der öffentlichen Assets erkennt Änderungen an Build,
  Frontend-, Wrangler- und geprüfter Zielkonfiguration. Neue Routen, öffentliche
  Worker-URLs, Bindings, Custom-Build-Befehle und fremde Ausgabeverzeichnisse
  werden auch zur Laufzeit abgewiesen, nicht nur in Unit-Tests.
  Sourcemaps/SQL/Schlüssel-/Env-/lokale Konfigurationsdateien werden abgewiesen.
  Das ist eine Integritätsprüfung, keine Signatur, Geheimniserkennung oder
  vollständige Sicherheitsabnahme.
- Logs/Traces in der Vorlage aktiviert. Bei einem reinen Asset-Worker ist damit
  noch keine komplette Backend-Überwachung, Alarmierung oder Log-Datenschutzabnahme eingerichtet.

## Lokaler Prüfstand vom 05.10.2026

109 Konfigurations-/Schutztests einschließlich HTTPS-Anbieteradressen ohne eigene Domain,
Produktions-Frontend-Build mit 112 Dateien,
Artefakt-Prüfsumme, Wrangler-Dry-Run ohne Upload und Audit des neuen Hosting-
Pakets bestanden (keine Audit-Funde). Der eigenständige lokale Cloudflare-
Smoke-Test prüft Asset/404/Privatdatei-Routing, Sicherheits-Header, Cache-Verzicht
und die Loginseite bei 1440×900 sowie 390×844 ohne Browser-/CSP-Fehler. Beim
CSP-Test erkannte Windows-CRLF-Normalisierung korrigiert und zusätzlich abgesichert.
Server/Browser danach geschlossen. Das ist **keine** echte Anmeldung, Prüfung
des Cloudflare-Accounts, OCR/PDF-Abnahme oder Staging-Geschäftsdatenprüfung.

## Echte Staging-Konfiguration: derzeit offen

Die Beispiel-JSON ist absichtlich unbrauchbar. Nach eigener Freigabe eine
ignorierte `staging.public.local.json` anlegen und ausschließlich öffentliche
Frontend-Werte eintragen. Kein `service_role`, privater Supabase-Schlüssel,
Benutzer-JWT, DB-Passwort oder Cloudflare-API-Token.

Zusätzlich sind zwei **explizite**, ignorierte Dateien notwendig:

| Vorlage → lokale Datei | Zweck |
| --- | --- |
| `staging.topology.example.json` → `staging.topology.local.json` | Alle bekannten produktiven Web-/API-/Auth-/Dienstursprünge und DB-/Broker-/Mailhosts, einschließlich Aliases; separater Test-Mail-Sink und Testpostfach. Nur Kennungen, keine Zugangsdaten. |
| `backend.staging.example.env` → `backend.staging.local.env` | Export der tatsächlich vorgesehenen Staging-Backend-Konfiguration. Private Werte bleiben lokal/Secret Store und dürfen niemals in Chat, Git oder den Frontend-Build gelangen. Nicht aus Produktion kopieren. |

Es werden **keine** Root-Env-Dateien, vorhandenen lokalen Pilotdateien oder
geerbten Backend-Variablen als Ersatz gelesen. Der einzeilige Env-Export wird
nicht ausgeführt und nicht in `process.env` geladen. Doppelte Zuweisungen,
mehrzeilige Werte und Variablen-/Shell-Expansionen werden abgewiesen. Die
Vorlage ist kein vollständiges Start-Env; weitere Pflichtfelder aus
`backend/.env.production.example` und dem vorhandenen Backend-Preflight bleiben nötig.

```powershell
npm --prefix infra/cloudflare run check:staging
npm --prefix infra/cloudflare run build:staging
npm --prefix infra/cloudflare run dry-run:staging
```

Bekannte Produktionsadressen `bauplanbuddy.de`, `app.bauplanbuddy.de`,
`api.bauplanbuddy.de` und `status.bauplanbuddy.de`, lokale Adressen,
Platzhalter, URL-Zugangsdaten und private Schlüssel werden blockiert. Die
Bestätigung `I_CONFIRM_SEPARATE_STAGING_API_DATABASE_AND_AUTH` ist eine
Betreibererklärung, **kein technischer Beweis der Isolation**. Andere
Produktionsaliases außerhalb des Inventars oder falsch angeschlossene
Datenbanken kann auch der neue Konfigurationsabgleich nicht beweisen.
Vor Remote-Freigabe müssen die wirklich gestarteten Dienst-/DB-/Broker-/Auth-
Kennungen, DNS und Zugriffsschutz unabhängig geprüft werden.

### Was der gemeinsame Vorabcheck prüft

- `APP_URL`, `GATEWAY_URL` und `SUPABASE_URL` passen zu den Frontend-Ursprüngen;
  `GATEWAY_URL` ist ohne `/api`, während die Frontend-API-Adresse `/api` enthält.
- CORS erlaubt ausschließlich den konkreten Staging-Webursprung; widersprüchliche
  Altvariablen, Wildcards und zusätzliche Ursprünge sind gesperrt. Ein späterer
  Desktop- oder Preview-Ursprung benötigt einen bewusst angepassten, neu getesteten Check.
- `NODE_ENV=production` und positive `TRUST_PROXY_HOPS` halten die vorhandenen
  Produktions-Sicherheitsbedingungen auch in Staging aktiv.
- Öffentlicher Auth-Schlüssel stimmt überein; serverseitiger Secret-/service_role-
  Schlüssel bleibt privat. Erkennbare Legacy-Projektkennungen werden verglichen.
  Opaque Publishable-/Secret-Schlüssel und JWT-Signaturen werden **nicht** beim
  Provider verifiziert; lokale Formatprüfung ersetzt keine Auth-Abnahme.
- Datenbank, RabbitMQ und alle acht Gateway-Dienstziele sind ausdrücklich
  konfiguriert, nicht lokal und nicht auf einem erfassten Produktionshost.
  Aus Sicherheitsgründen auch kein gemeinsamer Produktionscluster mit lediglich
  anderer DB, Rolle, Port oder Vhost; geteilte Provider-Pooler brauchen eine
  gesonderte Architekturprüfung, keinen stillen Bypass.
- Keine beliebigen DB/Broker-Query-Overrides: PostgreSQL erlaubt hier nur
  `schema`, `sslmode`, `connection_limit`, `pool_timeout`, `connect_timeout`,
  `pgbouncer`; RabbitMQ keine Query-Optionen. Weitere Optionen erst gezielt prüfen.
- Einkauf, Angebote und Rechnungen verwenden den erklärten Test-Mail-Sink;
  IMAP den erklärten Testserver und Testbenutzer. Die Erklärung
  `I_CONFIRM_SMTP_CAPTURES_ONLY_AND_IMAP_CONTAINS_ONLY_TEST_MAIL` ist Pflicht,
  **kein Nachweis**, dass der Mailserver wirklich keinen externen Versand zulässt.
- Stripe bleibt für diese erste Staging-Freigabestufe unkonfiguriert, auch keine
  Testschlüssel; Freigabe von Zahlungsprüfungen ist ein eigenes Folgepaket.

`check:staging`, `build:staging` und der Artefaktcheck vor `dry-run:staging`
erzwingen denselben Abgleich. Der Bericht enthält nur Prüfergebnisse und
Prüfsummen der Zielkonfiguration, keine URLs, Mailbenutzer oder privaten
Zugangsdaten. Private Credentials fließen auch nicht in diese Prüfsumme ein;
deren Rotation erfordert weiterhin eigene Provider-/Laufzeitprüfung. Änderungen
am DB-Namen/Port/Vhost oder an der Hosting-Konfiguration erfordern einen Neubuild.

Der Check kontaktiert **keinen** Dienst. `backendIsolationVerified` und
`runtimeReadinessVerified` bleiben ausdrücklich `false`; er prüft weder
Migrationen, SMTP/IMAP-Anmeldung, TLS-Zertifikate, RLS noch den Zugriffsschutz.
Ein Export kann von den tatsächlichen laufenden Containern abweichen. Die
Konfigurationsprüfung ist eine zusätzliche Sperre, keine Online-Freigabe.

Noch erforderlich:

1. Zielkonto, gesonderte Staging-Domain, Region/Datenschutz und Kostenrahmen wählen.
   Keine Produktionsarchitektur stillschweigend von AWS auf Cloudflare wechseln.
2. Eigene Staging-API mit separater DB/Auth, aktuellen Migrationen und ausschließlich
   synthetischen/anonymisierten Testdaten; `/ready` prüfen. Kein lokaler Port 55432
   oder bestehendes Supabase-Projekt wird automatisch als Staging benutzt.
3. API-CORS auf die konkrete Staging-Webadresse beschränken; Auth-Redirects,
   Rücksetzen und Einladungen passend konfigurieren. Mail/IMAP/Zahlungen nicht
   an reale Kunden/Postfächer anbinden, sondern gesondert kontrollieren.
4. Staging-Domain vor Freigabe mit Zugangsschutz absichern, einschließlich sämtlicher
   erreichbarer Aliasadressen; `noindex` ist kein Zugangsschutz. Cloudflare Access
   als App-Schutz hier **noch nicht** eingerichtet. Keine Route aktivieren, bevor Schutz und
   explizite Remote-Deployment-Freigabe vorliegen.
5. Rollout-Sperren der App bleiben bestehen: Einkauf verlangt zentrale Freigabe,
   der Angebots-Pipeline-Modus verlangt die vorhandene ausdrückliche Pilot-
   Benutzerfreigabe. Dieses Paket erteilt keine davon. Zentraler Modus allein
   beweist noch keine vollständige Web-/Desktop-Datenparität.
6. Authentifizierte Rollen-/Mandantentests sowie Angebote → AB → Rechnung,
   Einkauf/Teillieferungen, PDF/OCR/Unterschrift, Kalkulation/BWA, Agenda und
   Desktop-Anbindung im echten isolierten Staging prüfen. Der strengere CSP
   muss besonders bei OCR/PDF, CI-Logos, Downloads und zusätzlichen Integrationen
   überprüft werden; ein erfolgreicher Loginseiten-Start genügt nicht.
7. Backup/Wiederherstellung, Überwachung und Installer-Abnahme vervollständigen,
   dann gesonderte fachliche und produktive Freigabe. Rollback von Frontend-Code
   ersetzt keine Datenbank-Wiederherstellung.

## Geprüfte Primärquellen

- [Cloudflare Static Assets: Konfiguration](https://developers.cloudflare.com/workers/static-assets/binding/)
- [Static-Asset-Header](https://developers.cloudflare.com/workers/static-assets/headers/)
- [HTML-Routing](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/)
- [Wrangler Test Harness](https://developers.cloudflare.com/workers/wrangler/api/#createtestharness)
- [Wrangler-Konfiguration: Routing und Umgebungen](https://developers.cloudflare.com/workers/wrangler/configuration/)
- [Supabase: öffentliche und serverseitige API-Schlüssel](https://supabase.com/docs/guides/getting-started/api-keys)
- [Node: Env-Parser ohne Ausführung](https://nodejs.org/api/util.html#utilparseenvcontent)
- [Vite: Env-Dateien ausschalten](https://vite.dev/config/shared-options#envdir)
- [HTML-Parser: Normalisierung der Windows-Zeilenumbrüche für CSP-Hashes](https://html.spec.whatwg.org/multipage/parsing.html#preprocessing-the-input-stream)

Der lokale Teststand und die offenen Freigaben sind zusätzlich im
[Marktreife-Masterplan](../../docs/MARKTREIFE_MASTERPLAN.md) dokumentiert.
