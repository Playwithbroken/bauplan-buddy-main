# Cloudflare-Staging: tatsächlicher Bestandscheck

> **Datierte Bestandsaufnahme.** Konto-, Verbindungs- und Ressourcenangaben
> gelten fuer den Lesezugriff vom 05.10.2026, nicht als heutiger Live-Nachweis.
> Die [Beta-Entscheidung](BETA_OHNE_EIGENE_DOMAIN.md) und der
> [Rollout-Plan](PRODUCTION_ROLLOUT_BAUPLANBUDDY.md) ordnen den spaeteren Betrieb ein.
> Einstieg: [Dokumentation](README.md).

Prüfdatum: 05.10.2026. Nur lesend geprüft, keine Online-Freigabe.

## Ergebnis

Die Cloudflare-Verbindung ist nutzbar. Im über den Hauptserver zugänglichen
Konto wurde noch kein geeignetes Webhosting-Ziel gefunden. Eine neue Domain,
ein Worker oder eine kostenpflichtige Infrastruktur wurde nicht angelegt.
Der vorhandene AWS-Frankfurt-Plan und die Node-/PostgreSQL-Architektur bleiben erhalten.

| Prüfung | Nachweis | Aussage und Grenze |
| --- | --- | --- |
| Zugängliche Cloudflare-Konten | `GET /accounts`, HTTP 200, genau ein Konto, vollständige erste Seite | Lesezugriff funktioniert; keine Prüfung aller Schreibrechte, Abrechnung oder Kontosicherheit |
| Cloudflare-Domains/Zonen | `GET /zones`, nach diesem Konto gefiltert, HTTP 200, 0 Einträge und Gesamtanzahl 0 | Keine Zone in diesem verbundenen Konto sichtbar; Besitz einer Domain bei einem anderen Anbieter bleibt unbekannt |
| Worker-Skripte | `GET /accounts/{account_id}/workers/scripts`, HTTP 200, 0 Einträge | Kein vorhandener Worker für die App gefunden; keine Aussage über andere Cloudflare-Produkte |
| Worker-Domains | `GET /accounts/{account_id}/workers/domains`, HTTP 200, 0 Einträge und Gesamtanzahl 0 | Kein vorhandener Worker-Domainanschluss gefunden |
| Zero-Trust-Organisation nach Nutzer-Onboarding | `GET /accounts/{account_id}/access/organizations`, HTTP 200, Organisation und Auth-Domain vorhanden | Access-Voraussetzung jetzt aktiv; „Zero Trust Free“ vom Nutzer bestätigt, Abrechnungsvertrag nicht per API geprüft |
| Workers-Konto-Subdomain nach Nutzer-Onboarding | `GET /accounts/{account_id}/workers/subdomain`, HTTP 200, Subdomain vorhanden | Vorheriger Fehler `10007` behoben; kein veröffentlichter Beta-Link |
| Access-Anwendungen und wiederverwendbare Richtlinien | Beide GET-Abfragen HTTP 200, jeweils 0 Einträge und Gesamtanzahl 0 | Noch kein App-Zugangsschutz angelegt oder getestet |
| Access Identity Provider | GET-Abfrage HTTP 200, ein Eintrag vom Typ `cloudflare`, Gesamtanzahl 1 | Vorhandenes Loginverfahren; kein zusätzlicher Provider eingerichtet und kein Beta-Login geprüft |
| Öffentliche Staging-Konfiguration | `infra/cloudflare/staging.public.local.json` fehlt | Keine freigegebene Web-/API-/Auth-Konfiguration |
| Zielinventar | `infra/cloudflare/staging.topology.local.json` fehlt | Keine erklärte Produktions-/Testzielabgrenzung |
| Staging-Backend-Export | `infra/cloudflare/backend.staging.local.env` fehlt | Keine explizite Online-Backend-Konfiguration zum Abgleich |

Es wurden keine Kontonamen, E-Mail-Adressen, Account-IDs oder Schlüssel in
diesem Bericht gespeichert. Die Antworten stammen aus tatsächlichen GET-
Abfragen; hier wurden keine Infrastruktur-Leerstände aus Vorlagen abgeleitet.
Die vollständige Staging-Vorprüfung kann wegen der fehlenden Dateien noch nicht bestehen.

## Vorhandene lokale Dienste sind kein Online-Staging

Nur Dateibestand, entschärfte Konfigurationsmerkmale, Containerstatus und
Listening-Ports geprüft; keine Anmeldung oder Datenbankabfrage ausgeführt.

- Die vorhandenen Root-/Backend-Env-Dateien verweisen auf eine lokale API,
  lokalen PostgreSQL-Port 55432, lokalen RabbitMQ-Port 5672 und dasselbe bereits
  konfigurierte gehostete Supabase-Ziel. Dessen Zweck, Isolation, Rechte und
  Datenbestand sind durch diesen Check **nicht** bestätigt. Es wird nicht als
  neues Staging-Projekt übernommen. Werte und private Schlüssel wurden nicht verändert.
- Separates lokales Auth-Labor `bauplan-auth-test` läuft mit API-Port 46321,
  Datenbank-Port 46322 und Test-Mail-Eingang auf Port 46324. Seine Konfiguration
  nennt lokale Redirects. Das ist kein gehostetes, geschütztes Auth-Staging.
- Die vorhandenen PostgreSQL-/RabbitMQ- und lokalen Supabase-Container melden
  einen gesunden Zustand. Das beweist weder den aktuellen Migrationsstand noch
  API-, Fachprozess- oder Rollenbereitschaft.
- Docker veröffentlicht mehrere dieser Laborports auf `0.0.0.0`/`::`, nicht
  ausschließlich auf Loopback. Windows-Firewall und tatsächliche Erreichbarkeit
  im LAN wurden nicht geprüft. Das ist **kein Nachweis einer Internetfreigabe**.
  Kein Tunnel wurde gestartet; die bestehenden Container wurden weder gestoppt
  noch umkonfiguriert. Vor einer Netzwerkfreigabe sind Bindings/Firewall gesondert zu prüfen.
- Für Supabase ist in dieser Sitzung kein Projektverwaltungs-Connector
  verfügbar. Die historische Aussage „mit ChatGPT verbunden“ belegt hier keinen
  nutzbaren Projektzugriff. Dafür werden keine Zugangsdaten im Chat verlangt.

## Nächster notwendiger Entscheid

Nutzerentscheidung vom 05.10.2026: Es gibt noch keine eigene Domain; zuerst
[Beta ohne Domainkauf](BETA_OHNE_EIGENE_DOMAIN.md) über eine geschützte
`workers.dev`-Adresse planen. Eine Domain ist damit **kein Beta-Blocker**.
Nach der Nutzerbestätigung „Zero Trust Free“ wurden Organisation und
Konto-Subdomain erneut gelesen: Beide sind jetzt vorhanden (HTTP 200).
Die vorherigen Fehler `access.api.error.not_enabled` und `10007` sind behoben.
Noch 0 Worker-Skripte, 0 Access-Anwendungen und 0 wiederverwendbare Richtlinien;
vorhandener Identity Provider ist vom Typ `cloudflare`.
Das ist kein Nachweis eines bereits geschützten oder erreichbaren Beta-Links.
Der Nutzer hat eine erste Tester-E-Mail benannt; sie wird nicht im Repository
gespeichert. Schutz, separate Testdienste und Backend-Kostenrahmen bleiben
offen. Der Nutzer fragt zunächst nach Kosten bzw. Gratisoptionen; der
Free-Tarif ist keine allgemeine Kostenfreigabe.
Die im älteren Produktionsplan enthaltene Adresse `bauplanbuddy.de` bleibt
ein Planungswert, kein Eigentumsnachweis. Kein Domainkauf oder DNS-Wechsel.

Falls später eine eigene Domain verwendet wird, nach separater Freigabe deren
aktuellen DNS-/Mailbestand sichern und den Anschluss planen. Ein Nameserver-
Wechsel betrifft die Domain insgesamt; bestehende Website und Mailzustellung
müssen erhalten bleiben. Cloudflare weist darauf hin, dass die automatische
DNS-Suche nicht alle Einträge garantiert findet.
[Offizielle Anleitung zum Domainanschluss](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/)

Auch ohne eigene Domain bleiben erforderlich:

1. Konkrete Staging-Web-/API-Ziele, Backend-Hoster, Region und Kostenrahmen
   freigeben. Keine Umstellung der Produktionsarchitektur allein aufgrund der Verbindung.
2. Eigene API/Datenbank/Broker/Auth sowie kontrollierte Test-Maildienste
   bereitstellen; ausschließlich synthetische oder freigegebene anonymisierte Daten.
3. Die drei Staging-Dateien aus den [Vorlagen](../infra/cloudflare/README.md)
   ausfüllen und mit den tatsächlichen laufenden Diensten vergleichen. Geheimnisse
   nur im freigegebenen lokalen/verwalteten Secrets-Verfahren, nicht in Chat oder Git.
4. Zugangsschutz für Web/API und erreichbare Aliases einrichten und testen.
   Das vorhandene `noindex` ist kein Zugangsschutz.
5. Echte Anmeldung, Firmen-/Rollenabgrenzung und Web-/Desktop-Fachprozesse
   abnehmen. Erst danach einen explizit freigegebenen Online-Test durchführen.

Dieser Bericht ergänzt den lokalen Hosting-Test mit 108 Schutztests; er ersetzt
weder den vorhandenen Backend-Preflight noch die noch offene Online-Abnahme.

## API-Quellen

- [Cloudflare: Konten auflisten](https://developers.cloudflare.com/api/resources/accounts/methods/list/)
- [Cloudflare: Zonen auflisten](https://developers.cloudflare.com/api/resources/zones/methods/list/)
- [Cloudflare: Worker-Skripte auflisten](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/methods/list/)
- [Cloudflare: Worker-Domains auflisten](https://developers.cloudflare.com/api/resources/workers/subresources/domains/methods/list/)
