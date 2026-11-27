# Bauplan Backend

## Company storage selection — 27.11.2026

Apply `20261127120000_company_storage_confirmation` before deploying the new
gateway; readiness now requires that migration. Existing companies retain
their data and are not automatically assigned a storage destination. Newly
registered companies must confirm storage before accessing business APIs.

Set the six `DATA_STORAGE_*` values documented in `.env.example` to public,
accurate descriptions of this installation: stable installation ID, `cloud`
or `self-hosted` mode, operator, database region, document storage and location
of authentication/account data. Do not enter credentials, database URLs or
private filesystem paths. These are operator disclosures, not independent
verification of a provider's physical data location.

`GET /api/auth/storage` reads company-scoped metadata and the stored binding.
`POST /api/auth/storage/confirm` requires an active company administrator and
the exact reviewed installation snapshot. Confirmation is serialized on the
company row, retained on retry and audited in the same transaction. The
immutable company JSON survives deletion of an audit actor. Changed metadata
blocks bound gateway sessions; changing an existing destination requires a
separate reviewed migration. This endpoint does not move data or accept a
customer database URL. A local project folder remains a separate file grant.

`pnpm test:company-storage:isolated` uses a new native Windows PostgreSQL
cluster on an owned temporary path/port, applies only the additive storage
migration to a minimal synthetic company table, verifies persistence,
isolation and immutability, then stops and removes that cluster. It never
uses `DATABASE_URL`. This is not a full company upgrade, real JWT/gateway
acceptance, second-workstation test or deployment.

Backend workspace for Bauplan Buddy with implemented services and shared
packages (`@bauplan/common`, `@bauplan/database`, `@bauplan/messaging`).
Available source code and rehearsal commands do not establish that services
are connected, running or approved for an existing company.

Start with the [documentation index](../docs/README.md),
[product scope](../docs/BETA_PRODUCT_SCOPE.md) and
[latest source verification](../docs/BETA_TEST_GATE.md). Commands below run
from `backend/`; their definitions live in [package.json](package.json).
Database setup: [database guide](../docs/backend-database.md).
Shared event infrastructure: [messaging guide](../docs/backend-messaging.md).
Local authentication setup and dated evidence: [isolated lab](local-auth/README.md).

The following topic notes include dated implementation steps. Later sections
can supersede earlier restrictions; current field contracts are linked from
the documentation index. Historical architecture drafts are listed separately there.

Real local session acceptance: `pnpm test:auth-session-browser`; after the
separate `pnpm build:local-beta-desktop`, `pnpm test:auth-session-desktop`.
Requires the owned loopback `local-auth` stack. Both use real provider/JWT
and gateway responses, two synthetic firms, separate windows, an interrupted
logout connection and reload/restart. No business writes or hosted project;
the native test uses only `release/local-auth-desktop`. See
[evidence and limits](../docs/DIALOG_FENSTER_UND_ENTWUERFE.md#echte-lokale-sitzungsabnahme-in-web-und-windows-vom-28102026).

Web startup acceptance: `pnpm test:web-startup-browser`; after the isolated
rebuild, `pnpm test:web-startup-packaged`. The first uses a private empty Vite
cache; the second opens the freshly packaged renderer in a separate Chromium
browser against the owned desktop loopback server. Fresh contexts have empty
storage, disabled HTTP cache and blocked service workers. Six cases cover
initial login readiness, mounted input preservation, an intentionally delayed
entry, a failed entry at 1440/390px, no automatic reload/storage clearing and
deliberate successful retry. Only the module request is delayed/aborted; no API
response is fabricated. Each command then runs the nine existing real local
provider/JWT session checks, with separate baseline evidence. Run serially.
Evidence: `tmp/web-startup-2026-11-01/{dev-web,packaged-web}/` and
`tmp/web-startup-auth-baseline-2026-11-01/{browser,desktop}/`. Local startup
timings are not field Core Web Vitals or proof of the old intermittent cause.

Provider-network acceptance: `pnpm test:auth-network-browser`; after the
isolated rebuild, `pnpm test:auth-network-desktop`. The owned loopback proxy
forwards to the real local provider, disconnects one attempt, then holds real
successful password responses before headers or after the first body bytes.
The browser advances the request deadline; failed attempts must not bootstrap
a tenant. A deliberate login to the other synthetic company, late release
and reload must retain that company. No provider response body or credential
is written to the evidence. Existing session cases remain active; evidence:
`tmp/auth-network-2026-11-02/{browser,desktop}/`. Per-request timeouts do not
claim to bound every SDK initialization/lock/retry operation.

Initial-session restore acceptance: `pnpm test:auth-restore-browser`; after
the isolated rebuild, `pnpm test:auth-restore-desktop`. Includes all fourteen
network/session cases above and four restore cases. Only the expiry timestamp
in the owned profile is changed; access/refresh tokens remain real. The proxy
holds successful refresh responses before headers or within the body. The
initial restore must retire after its existing 2.5-second budget, keep the
login draft, and allow explicit login to the other company. Releasing the old
refresh and reloading must retain the newly selected company. No credentials
or provider response bodies in evidence. Run browser/native serially;
evidence: `tmp/auth-restore-2026-11-02/{browser,desktop}/`. This bounds the
initial UI attempt, not the complete SDK lifecycle or every retry.

Active-provider renewal acceptance: `pnpm test:auth-active-refresh-browser`;
after the isolated rebuild, `pnpm test:auth-active-refresh-desktop`. Includes
the eighteen preceding cases and three active-workspace cases. The browser
clock is installed before reloading so the actual SDK timer is controlled.
Only the owned stored expiry timestamp is changed. Two real provider rotations
must produce distinct tokens that subsequent UI-triggered gateway reads use.
An unsaved purchase-order note must survive the second rotation in its open
dialog. It is cleared before closing; no order is submitted. Reload then
retains only the original company. No direct SDK call or fake auth response
is injected. Evidence: `tmp/auth-active-refresh-2026-11-04/{browser,desktop}/`.

Archive-entry regression: `pnpm test:web-entry-isolation-browser`; after the
isolated rebuild, `pnpm test:web-entry-isolation-packaged`. Development adds
an archived HTML file with a deliberately unresolved dependency beside its
private cache. A scanner plugin records the actual HTML files visited: only
the application's index.html may be scanned, with no dependency error. It
uses the regular Vite configuration, not a test override of optimizeDeps.entries.
The usual six startup cases and nine real session cases also run. The fixture
is renamed to an inactive text file on teardown; it is never a dependency to
install. Packaged mode retains the six startup and nine session cases.
New evidence is separate under `tmp/web-entry-isolation-2026-11-02/` and
`tmp/web-entry-isolation-auth-2026-11-02/`. This does not certify all historical
startup failures or internet cold-start reliability.

Navigation/startup diagnostics: `pnpm test:navigation-startup-browser`; after
the isolated rebuild, `pnpm test:navigation-startup-packaged`. Each runs six
web startup groups and nine real local session groups. Evidence is isolated
under `tmp/navigation-acceptance-2026-11-04/` and
`tmp/navigation-auth-2026-11-04/`. Pre-login navigation also writes
`initial-navigation.json` with lifecycle times, bounded slow/pending/failed
URL paths and runtime errors; no headers or response bodies. It preserves
the original navigation result and timeout. The held-module test waits for
HTML parsing to finish before advancing its clock, so the inline guard has
registered its unchanged 15-second timer. This test race does not establish
the cause of the older intermittent development-navigation failure.

Real local commercial-chain acceptance: `pnpm test:commercial-chain-browser`;
after `pnpm build:local-beta-desktop`, `pnpm test:commercial-chain-desktop`.
Requires the same owned loopback auth stack and PDF text extraction through
`pdftotext` or `CUSTOMER_REFERENCE_QA_PYTHON` pointing to a Python runtime with
`pdfplumber`. The test creates and removes its own migrated database and
synthetic accounts. It uses real JWT/gateway/SQL, quote-to-project conversion,
confirmation and invoice buttons, a fixed independent EUR reference, replay
and concurrent-request guards, frozen party snapshots and authenticated PDFs
in both orientations. No email is sent. Run browser and desktop serially;
ports and the generated Prisma client are shared. This is a bounded local
acceptance, not hosted, tax, XML, physical-device or installer approval.
See the [commercial-chain contract](../docs/CUSTOMER_ORDER_CONFIRMATION_CHAIN.md).

The fault-injection extension uses `pnpm test:commercial-recovery-browser`
and, after rebuilding the isolated package, `pnpm test:commercial-recovery-desktop`.
It blocks one creation request before delivery, then drops real successful
creation/release/invoice responses after SQL commit. Only explicit readback
recovers the saved record; a failed read stays locked. No business response
is fabricated and no commercial POST is automatically retried. Existing
idempotency, fixed amounts and the native restart checks remain active.
Evidence is separate under `tmp/pdfs/commercial-recovery-<date>/`.

Special monetary/tax cases: `pnpm test:commercial-tax-browser` and, after the
isolated rebuild, `pnpm test:commercial-tax-desktop`. Requires the same owned
lab and `CUSTOMER_REFERENCE_QA_PYTHON` with `pdfplumber`/Decimal. Seven real
API reference cases and two real UI chains cover explicit reverse-charge
evidence/review, manual zero-tax notes, fixed/percentage adjustments, combined
position/document terms and half-cent rounding. Python provides an independent
oracle; PDF extraction uses UTF-8 explicitly on Windows. These tests are not a
tax applicability decision or XML conformity approval. No business data is
backfilled and no email is sent. Evidence: `tmp/pdfs/commercial-tax-cases-<date>/`.

Workspace UI rehearsal: `pnpm test:workspace-ui-browser` and, after
`pnpm build:local-beta-desktop`, `pnpm test:workspace-ui-desktop`. Requires the
isolated `local-auth` stack, never a hosted project. Runs real local JWT and
production routers against a newly migrated disposable database, calculation
and personal-time checks, then 11 read-only workspace URLs, 1440/390px layouts,
consistent navigation/branding and unsaved form retention. The tour asserts no
business writes; earlier synthetic scenarios intentionally create only test
records. Run serially on Windows to avoid a Prisma DLL lock. Screenshots/DOM audit
are ignored under `tmp/workspace-ui/`. No production installer is rebuilt.

Company-catalog calculation rehearsal: `pnpm test:calculation-catalog-gateway`
and, after `pnpm build:local-beta-desktop`,
`pnpm test:calculation-catalog-desktop`. Requires the same owned loopback auth
stack; run the two modes serially. Real JWT/gateway/SQL checks cover private
catalog-cost redaction, role/tenant isolation, explicit catalog selection,
manual per-row labor rates, later catalog-price changes and renderer-reload
recovery. An independent fixed example uses EUR 200 selling value, EUR 153
planned costs and EUR 47 difference. One unsent synthetic quote stores selling
values without private labor/catalog costs; the preceding existing calculation
baseline creates its own unsent quote. No external delivery or company-data
migration. Evidence: `tmp/calculation-catalog-2026-10-30/{browser,desktop}/`.
This is not a complete wage-group master, durable central recipe, PDF/X83
integration, dictation, hosted rollout or normal installer acceptance. Native
close-warning acceptance remains manual; this probe tests explicit restoration
after internal navigation and renderer reload.

Optional starter/contact rehearsal: `pnpm test:onboarding-contacts-browser`
and, after `pnpm build:local-beta-desktop`, `pnpm test:onboarding-contacts-desktop`.
Requires the owned loopback auth stack and serial browser/native execution.
The existing calculation baseline runs first. Only the synthetic test user is
temporarily promoted in both provider metadata and the isolated SQL mirror;
explicit logout/login activates the changed role. The real company-profile
acknowledgement precedes catalog navigation. Customer/contact and supplier
email hints use the loaded own-company master data; matching, filtering and
unknown-address handling must leave commercial records unchanged. The only
new business-endpoint write is the reviewed synthetic issuer-profile PATCH.
Source/screenshots: `tmp/onboarding-contacts-2026-10-30/{browser,desktop}/`;
baseline images stay in their own directory. No external enrichment/mailbox
access or automatic links. Externally sourced contact drafts remain planned.

Text-signature contact rehearsal: `pnpm test:contact-signature-browser` and,
after rebuilding the isolated package, `pnpm test:contact-signature-desktop`.
Same owned loopback auth stack; run serially. Calculation and onboarding/
contact baselines run first and write separate evidence directories. The
signature preview itself performs no business writes. Explicit field review
and normal creation buttons then create exactly one synthetic supplier and
one customer through real API/SQL. Existing rows must remain unchanged;
source/review/bank data must not enter the payload. Per-field source view,
ambiguous email choice, preserved manual fields and review invalidation are
checked at 1440/390px in both modes. Evidence:
`tmp/contact-signature-2026-10-30/{browser,desktop}/`. No mailbox, enrichment
service, external mail or migration of an existing firm. This is a bounded
text-format rehearsal, not production identity/registry validation.

Loaded-contact duplicate rehearsal: `pnpm test:contact-duplicates-browser`
and, after rebuilding the isolated package, `pnpm test:contact-duplicates-desktop`.
Same owned loopback auth stack; run modes serially. Calculation, onboarding
and signature baselines use new dated directories. A newly created synthetic
supplier is marked blocked in the isolated fixture. Signature adoption then
shows this existing supplier while a customer is prepared. No create before
explicit review; edits invalidate approval. Exactly one deliberately confirmed
new customer is created, existing rows/links and blocked status unchanged.
This is a client guard over a loaded snapshot, not a server-wide duplicate
identity or uniqueness contract. No automatic merge, external mail or migration.
Evidence: `tmp/contact-duplicates-2026-11-01/{browser,desktop}/`.

Read-only saved-contact inspection: `pnpm test:contact-review-browser` and,
after the isolated rebuild, `pnpm test:contact-review-desktop`. Same owned
loopback stack and serial modes. Prior calculation/onboarding/signature/
duplicate scenarios use separate evidence paths. The final scenario adds
facts only to the original synthetic customer before taking a read-only SQL
snapshot. Contact inspection shows all addresses/contacts, preserves the
new form and signature on return, and never approves creation. Actual mouse
resizing at a fixed 1440px viewport verifies one/two address columns at
520/760px dialog width; maximize (including viewport height), restore,
minimize and restore again retain the resized normal geometry. A 390px
viewport is separate. Browser confirmation
dismissal is real, native confirmation buttons remain physical acceptance.
No final-scenario business write. Evidence:
`tmp/contact-review-2026-11-01/{browser,desktop}/`.

Explicit E-invoice preparation: `pnpm test:invoice-einvoice-details-browser`
and, after the isolated desktop rebuild, `pnpm test:invoice-einvoice-details-desktop`.
Uses the same owned auth stack, fresh migrated database and PDF extraction
dependency. The commercial baseline is followed by versioned service date/period,
buyer-reference and payment facts, immutable SQL history, concurrent replay,
role/tenant boundaries, frozen issuer IBAN and real UI lost-response readback.
A router-only local race queues one synthetic dispatch to freeze the captured
details version; no mail worker is started and no external delivery occurs.
Run the two modes serially. Evidence: `tmp/invoice-einvoice-details-<date>/`.
The additive migration `20261029010000_invoice_einvoice_details`, generated
database client, invoice service and renderer need a coordinated upgrade.
There is no backfill or migration of an existing company. New PDF outputs
now render saved facts using an explicit print policy; central XML export
and external validation stay blocked.

Electronic contact extension: `pnpm test:invoice-einvoice-contacts-browser`
and `pnpm test:invoice-einvoice-contacts-desktop` after the isolated build.
The opt-in flag preserves the original laboratory mode and writes separate
evidence under `tmp/invoice-einvoice-contacts-<date>/`. It retains V1 history,
upgrades explicitly to a complete V2 group (EM seller/buyer endpoints and
designated seller contact), rejects incomplete/unsupported facts and V2-to-V1
downgrades, verifies old-attempt replay reads the latest revision, and freezes
the entire group in the local synthetic dispatch snapshot. The browser also
checks a 390px dialog. No additional database migration, automatic backfill,
Peppol connection, delivery check or external XML validation. PDF output is
covered by the following separate extension.
The old JSON format remains readable; shared package, service and renderer
must be upgraded together. Run browser and desktop serially as above.

PDF details: `pnpm test:invoice-details-pdf` creates a standalone synthetic
20-variant corpus and two sample outputs, without a database or mail service.
`pnpm test:invoice-details-pdf-browser` and, after the isolated rebuild,
`pnpm test:invoice-details-pdf-desktop` extend the owned authentication lab
to four actual UI downloads per mode (both orientations/paper choices), plus
one PDF rendered from the locally queued immutable snapshot. New snapshots
record `presentation.invoiceDetailsVersion: 1`; older captured jobs without
that property keep their previous output. Unknown policy, damaged saved facts
or a mismatched issuer IBAN fail closed. The test changes live company data
after capture and asserts it never enters the queued PDF. No mail worker,
external delivery, company migration or production installer change.
Evidence: `tmp/invoice-einvoice-pdf-<date>/` and `tmp/pdfs/invoice-details-pdf-2026-10-29/`.

Central XML draft diagnostic: `pnpm test:invoice-xml-preview` exercises the
real pinned KoSIT runtime with five accepted synthetic source cases and six
rejected XML mutations, including evidenced reverse charge and its required
buyer identity/reason/zero-tax invariants. `pnpm test:invoice-xml-preview-browser` and, after the
isolated build, `pnpm test:invoice-xml-preview-desktop` exercise the real UI,
role/tenant boundaries and an actual source change after the validator work
file appears. No mocked validator or business response. Evidence is separate
under `tmp/invoice-xml-preview-<Berlin-date>/` (standalone) and
`tmp/invoice-einvoice-xml-preview-<Berlin-date>/` (real UI); prior dated evidence stays separate.

The invoice service reuses the existing standalone hash-verified KoSIT
adapter from procurement security; no procurement server/worker is started.
Production requires the existing explicit EINVOICE_VALIDATOR_RUNTIME_DIR,
EINVOICE_VALIDATOR_MANIFEST_PATH and EINVOICE_VALIDATOR_MODULE_PATH settings.
INVOICE_XML_PREVIEW_WORK_DIR optionally selects a private temporary work root.
The adapter verifies artifact/report hashes and removes temporary job files.
Only one invoice preview runs at a time; client timeout is 75 seconds around
the bounded 60-second Java job. POST retries are disabled.

The route takes only a source fingerprint and confirmation, never arbitrary
XML or validator paths from a client. It reads the saved source again after
validation and discards stale results. Scope: unused DRAFT, EUR, German parties,
frozen German seller VAT ID, complete V2 metadata, exact generic V1 calculation
or the separately verified frozen format-1 AB source described below,
and positive standard VAT rates or explicit REVERSE_CHARGE_13B with saved
evidence, actor, valid confirmation time, required note, zero tax and frozen
German buyer VAT ID. Fingerprints also bind the evidence/actor/time even if
the XML itself does not change. Unclassified zero tax and other calculation/adjustment contexts
stay blocked. No migration, business writes, persisted validation receipt,
final XML download or external delivery. Coordinate service and renderer.

Invoice release pilot. Apply the additive `20261106010000_invoice_release`
migration to an isolated test database. `INVOICE_RELEASE_PILOT_ENABLED=true`
enables the explicit release action for company admins. The action binds the
reviewed invoice, accepted XML copy and chosen PDF orientation. The service
commits the frozen PDF and `RELEASED` status together. The authenticated
download returns the accepted original XML bytes and the stored PDF. The
approval action creates no dispatch job.

To rehearse the pilot with synthetic invoices, append
`--invoice-release-evidence` to `pnpm test:invoice-xml-artifact-browser` or
`pnpm test:invoice-xml-artifact-desktop`. The rehearsal enables approval
only for its isolated database and writes evidence under
`tmp/invoice-einvoice-release-<Berlin-date>/`.

Released invoice email pilot. Apply `20261106020000_released_invoice_email`
and enable `INVOICE_RELEASE_EMAIL_PILOT_ENABLED=true` in the isolated
approval lab with invoice SMTP configured. The queue accepts one envelope
per release and sends the verified stored PDF and XML together. An explicit
temporary SMTP rejection may retry within that job. Unclear acceptance
blocks automatic retries. The acceptance rehearsal uses a loopback-only
SMTP server, compares decoded MIME attachments with the release bytes and
closes the connection after a second message to test ambiguous acceptance.
Append `--invoice-release-email-evidence` to the browser or desktop XML
artifact rehearsal. Evidence is separate under
`tmp/invoice-einvoice-release-email-<Berlin-date>/`.

Full cancellation draft pilot. Apply `20261106030000_invoice_cancellation_draft`
and set `INVOICE_CANCELLATION_PILOT_ENABLED=true` in the isolated lab. An admin
may save one draft reason per sent, frozen and unpaid invoice. The check
rebuilds the original from its verified data, then validates a UBL CreditNote
draft with the original invoice number and issue date. The pilot has no
posting, refund or outgoing cancellation document. Append
`--invoice-cancellation-evidence` to the browser or desktop XML artifact
rehearsal for the role, payment, duplicate and recovery scenarios.

Internal cancellation approval additionally requires
`20261106040000_invoice_cancellation_approval` and
`INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED=true` in the isolated lab.
The action revalidates the XML with its stable internal cancellation number
and archives the bytes and reports once per draft. It neither posts nor
dispatches a correction. Use `--invoice-cancellation-approval-evidence`
with the browser or desktop XML artifact rehearsal to verify this step.

Internal cancellation booking requires
`20261106050000_invoice_cancellation_booking` and
`INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED=true` in the isolated lab. The
database commits one negative counter-entry with the original invoice status
change. The operational report keeps both document dates and the open
balance closes. Use `--invoice-cancellation-booking-evidence` with the
browser or desktop XML artifact rehearsal to verify this step.

Set `INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED=true` in the isolated lab
to allow company admins and managers to download the archived cancellation
XML after booking. The request identifies the cancellation number and the
approved XML digest. The service and the app verify the original bytes.
The same pilot offers an A4 portrait or landscape print PDF after booking.
It renders from the saved invoice and calculation only when they reproduce
the archived XML and match the booked counter-entry. The PDF is rendered
on request and is labelled as a print view of the XRechnung.
Use `--invoice-cancellation-pdf-evidence` with the browser or desktop XML
artifact rehearsal to verify both downloads. The XML-only rehearsal uses
`--invoice-cancellation-export-evidence`.

Cancellation email is a separate, disabled-by-default pilot. It requires
`20261106060000_invoice_cancellation_email`, a configured invoice SMTP worker,
and both the cancellation export and cancellation email pilot switches.
Each booked cancellation has at most one dispatch. That dispatch freezes
the print PDF and binds it to the archived XML and the confirmed recipient.
Uncertain SMTP acceptance is terminal for automatic delivery. Use
`--invoice-cancellation-email-evidence` in the browser or desktop artifact
rehearsal to test the loopback-only send and attachment hashes.

The cancellation pilot supports exactly reversed payment histories after
`20261107010000_cancellation_after_payment_correction`. Each original
receipt must have a matching reversal for amount, date, method and reference.
The original entries remain immutable and readable after cancellation.
A new active receipt blocks the next cancellation action under the invoice lock.
Use `--invoice-cancellation-corrected-payments-evidence` with the artifact
browser or desktop rehearsal to test both the active-payment block and
the complete correction-to-cancellation chain.

The separately disabled `INVOICE_CANCELLATION_PAID_PILOT_ENABLED` pilot requires
`20261108010000_paid_cancellation_credit`. New cancellation drafts store a
versioned customer-balance settlement policy. Booking binds the confirmed
customer credit to the current receipt balance under the invoice lock.
Actual receipts remain intact. The operational report includes all recorded
customer credits across periods as a separate gross amount and count.
This step records a pending refund claim. Actual repayments still need their
own evidence workflow. Existing drafts retain their original settlement policy.
Use `--invoice-cancellation-paid-evidence` in the browser or desktop artifact
rehearsal to verify the partial-payment draft, full-payment booking, stale
credit rejection, preserved receipts and PDF output.

A separately disabled `INVOICE_REFUND_PILOT_ENABLED` pilot requires
`20261108020000_invoice_refund_evidence`. It records already completed refunds
against the frozen cancellation claim, including partial amounts and explained
corrections. No transfer is initiated. Refund evidence is append-only and
actor/tenant bound. Writes require the confirmed current outstanding credit,
serialize on the invoice and reject duplicate or excessive refunds. Unknown
responses use the same idempotency key. Existing receipts, cancellation amounts
and archived documents stay unchanged. Customer-credit totals show the remaining
claim after refunds and corrections, including claims from earlier periods.
Use `--invoice-cancellation-refund-evidence` in the browser or desktop artifact
rehearsal for partial refund, correction, lost-response replay, concurrent final
refund, SQL immutability, retained original evidence and management totals.

A separately disabled `BANK_REFUND_MATCH_PILOT_ENABLED` pilot requires
`20261108030000_bank_refund_matching`. Negative imported EUR entries suggest
existing, uncorrected bank-transfer refunds with the exact opposite amount and
the same booking date. The user must check customer, reference and source and
explicitly select and confirm the match. No refund or transfer is created.
Matching has its own `/refund-matches` endpoints, `refundId` request field and
confirmation namespace. The shared UI normalizes the selected record to
`paymentId`, with an explicit `matchKind: REFUND` response discriminator.
Invoice locks precede bank-entry locks in the API and SQL guards. One refund
cannot be linked to two entries, including concurrent writes. Match history is
append-only. A linked refund cannot be corrected before unlinking; unlinking
retains the refund and its effect on customer credit. Unlink and exact replay
remain possible when new links are disabled. The 100-link/200-event bound
reserves the final unlink. Candidate lists are capped at 50 with exact invoice
number filtering. Different dates, aggregate payments, new refunds from bank
entries and direct bank connections are not supported by this step.
Use `--invoice-refund-bank-match-evidence` in the browser or desktop artifact
rehearsal for negative/positive direction, real imported source, role and tenant
guards, explicit UI selection, lost-response replay, SQL immutability,
competing entries, correction lock, final unlink at capacity, and unchanged
refund ledger and management totals.

The separately disabled `BANK_REFUND_CREATION_PILOT_ENABLED` pilot requires
`20261108040000_bank_refund_creation`, the refund-recording pilot and the
refund-matching pilot. It records an entire negative EUR import entry against
one booked cancellation claim after explicit invoice, source and remaining-credit
review. Target diagnostics never write. `refund-target` and `refunds` below the
refund-match endpoint use `expectedOutstandingAmount`, `expectedSourceSha256`
and `RECORD_AND_LINK_BANK_REFUND`; amount, date, method and actor are never taken
from the request. Refund and LINK commit together, with the same key/hash/actor
and a deferred SQL proof guard. Unknown responses repeat the identical operation;
exact replay remains readable after the flags are disabled.
The immutable `InvoiceRefund.sourceBankEntryId` survives unlinking. Unlinking
alone never frees a bank entry for another refund or another imported origin.
The original refund must first be corrected. A same-invoice/date/amount bank
refund already in the ledger blocks a second bank capture and a concurrent
manual duplicate, even with a different reference. This intentionally requires
review for genuinely separate identical refunds. SQL guards also enforce source
amount, date, reference, unique active origin and paired matching proof.
The UI shows previous and resulting open customer credit, supports partial/full
settlement and protects unfinished or uncertain input when closing.
Use `--invoice-bank-refund-creation-evidence` in the browser or desktop artifact
rehearsal for source proof, stale credit, real UI lost-response replay while
creation is disabled, retained origin after unlink, manual/bank duplicate review,
same-key and competing-entry races, correction/recreation and unchanged original
invoices. This step initiates no bank transfer. Aggregate payments, different
booking dates and direct bank connections remain out of scope.

The separately disabled `BANK_REFUND_ALLOCATION_REVIEW_PILOT_ENABLED` stage
adds a read-only `POST /refund-matches/allocation-review` for 2-20 different
original invoice numbers of the same customer. It requires the existing creation
and matching availability, binds the immutable bank source SHA and reads claims,
refund histories and bank matching history in one repeatable-read transaction.
Every positive cent amount is checked for remaining credit, booking date and
an existing matching refund. Sum mismatch, different customers and blocked
invoices remain explicit diagnostics. A fingerprint binds the source and both
histories; equal balances after a correction do not revive an older review.
`writesPerformed` is always false. Without the separate
`BANK_REFUND_ALLOCATION_BOOKING_PILOT_ENABLED` flag, `bookAvailable` stays false.
The read itself creates no refund, bank link, stored allocation or approval.
When both pilots and the existing refund/creation/matching pilots are enabled,
a ready review can be explicitly booked with `POST /refund-matches/allocations`.
All invoices are locked in sorted order before the bank entry. The source and
full history fingerprint are rechecked under those locks. A single transaction
stores the immutable allocation, every refund and every matching proof.
The entire allocation can be corrected via `POST /allocations/:id/reversals`;
individual corrections and single-match reuse of its refunds are refused.
Whole-batch corrections and identical request replays remain available with the
booking flag disabled. No transfer is initiated. Both write endpoints require
ADMIN/MANAGER, a live company actor, explicit confirmation, a reason and a stable
idempotency key. SQL deferred checks require exact complete totals, a common
customer, correct source/actor/refund proof, and complete correction; partial
results cannot commit. Previous evidence is retained. At most 50 bookings per
bank entry reserve space for all 50 corrections.
The UI clears old results after edits, retains input after failed checks,
protects close with dirty input, and displays previous/allocated/resulting credit.
Use `--invoice-refund-allocation-review-evidence` for real manual invoice ->
KoSIT artifact -> release -> loopback accepted email -> full receipt -> approved
and booked cancellation fixtures, then source/role/tenant guards, hash comparison
of financial tables before and after every review, history-change fingerprints,
mobile reflow, stale-result clearing and close protection. Two additional
synthetic release emails are accepted only by the loopback SMTP fixture; no
external delivery is made.
Add `--invoice-refund-allocation-booking-evidence` with `--commercial-chain`
to verify stale histories even after restored balances, a forced second-line
failure and complete rollback, concurrent booking, exact 50/25 allocation of a
75 EUR outgoing entry, role/tenant guards, immutable/incomplete SQL proofs,
full correction while disabled, historical replays, lost committed responses
for booking and correction, and responsive UI. Only fresh synthetic databases
and loopback authentication/mail are used; there is no production migration.
Chromium supplies the mobile visual evidence. As in the existing packaged
financial acceptance flows, Electron uses semantic interaction, overflow,
database and restart assertions rather than Playwright screenshots: the
Windows screenshot capture can time out after these long financial runs.
The new migration also replaces its guards within an explicit SQL transaction.
A fresh-database rehearsal applies every prior migration, forces a late failure
in the new one, verifies rollback of the new tables/columns and retention of the
old guard, and then verifies installation of the complete corrected migration.

AB-derived draft diagnostics: `pnpm test:invoice-order-xml` adds four source
cases to the existing real KoSIT corpus (eight accepted, seven rejected).
`pnpm test:invoice-order-xml-browser` and the corresponding `-desktop` command
exercise actual quote -> confirmation -> invoice -> explicit XML check chains.
They are separate opt-in modes; older PDF/contact/XML evidence is not replaced.
Evidence uses `tmp/invoice-order-xml-<Berlin-date>/` and
`tmp/invoice-einvoice-order-xml-<Berlin-date>/`.

The output-only adapter reads one hash-verified INVOICED format-1 confirmation
linked to the exact organization/customer/project/invoice. It verifies frozen
parties, references, positions, quantities, prices and original totals. It keeps
the original line VAT policy and leaves calculationSnapshot NULL. Existing
generic V1 calculation/PDF/writer behavior is unchanged. Metadata or live quote
data cannot activate this source. Unknown terms and legacy calculations stay
blocked. A small line/group VAT difference is retained and checked by KoSIT;
larger rejected differences are reported without changing any invoice amount.

AB document terms (04.11.2026): `pnpm test:invoice-adjustment-xml` runs the
extended standalone corpus: 16 accepted and ten deliberately rejected cases.
`pnpm test:invoice-adjustment-xml-browser` and
`pnpm test:invoice-adjustment-xml-desktop` additionally exercise four real
adjusted quote -> AB -> invoice -> KoSIT UI chains alongside the three
unadjusted cases. They retain the full commercial-chain and details guards.
Evidence: `tmp/invoice-adjustment-xml-<Berlin-date>/` and
`tmp/invoice-einvoice-adjustment-xml-<Berlin-date>/{browser,desktop}/`.
PDF baseline checks require an existing Python with pdfplumber via the
shell-scoped CUSTOMER_REFERENCE_QA_PYTHON setting, or pdftotext on PATH.

Only a fully verified frozen format-1 AB with one tax rate can supply fixed
or percentage document discounts/surcharges. Each row's exact term metadata
and the stored reason/base/amount must match the original commercial
calculation. The output-only ORDER_CONFIRMATION_DOCUMENT_ADJUSTMENT_V1
projection keeps original line prices/nets and emits a separate UBL
AllowanceCharge, original LineExtensionAmount and adjusted TaxExclusiveAmount.
Existing document VAT rounding applies even to an explicit term rounded to
zero; the no-term line-VAT path is unchanged. AE still requires the saved
evidence and frozen identities. Unknown keys, forged summaries, mixed-rate AB
terms and generic term metadata remain blocked. No calculation backfill,
invoice/source mutation, persisted validation receipt, final XML download,
mail delivery, migration or client-runtime change.

Durable draft XML copies (04.11.2026): `pnpm test:invoice-xml-artifact-browser`
and `pnpm test:invoice-xml-artifact-desktop` extend the adjustment laboratory.
They apply all migrations only to an owned fresh test database. The separate
additive migration `20261104010000_invoice_xml_artifact` must precede the
coordinated invoice service/client rollout. Evidence stays separate under
`tmp/invoice-einvoice-xml-artifact-<Berlin-date>/{browser,desktop}/`.

POST `/invoices/:id/xml-artifacts` accepts only expectedFingerprint,
idempotencyKey and SAVE_INVOICE_XML_CHECKPOINT. It runs the actual validator
again, then locks/re-reads the source in a short transaction and stores an
accepted immutable draft copy with the exact XML/report bytes and a hash-bound
manifest. No long-running validation inside a SQL transaction. Replays bind
invoice, actor and fingerprint; SQL guards enforce tenant foreign keys,
sequential versions, draft/payment/dispatch scope and append-only history.
GET lists the latest 20 copies or recovers one idempotencyKey. The document
download binds manifestHash and rechecks all bytes; older copies stay explicitly
historical, never silently regenerated. The client checks SHA-256 as well.
Maximum 5 MiB XML and 20 MiB per report. Raw HTML is never rendered.

These are VALIDATED_XML_DRAFT copies, not final issuance or accounting archive
approval. Amounts, calculation, DRAFT status and the generic non-exportable
preflight contract stay unchanged. No finalization, SMTP worker, automatic
delivery or real company migration. Existing temporary preview remains separate
and non-persisted. Hashes do not protect against a database owner rewriting
both content and hashes; backup, operations and retention require separate QA.

Invoice presence: `pnpm test:invoice-presence-browser` and
`pnpm test:invoice-presence-desktop` extend the real contacts/financial lab
with two separately authenticated employees and production presence routes.
Additive migration `20261104020000_invoice_presence` is required before the
coordinated client/service rollout. The existing gateway supplies a verified
Supabase subject; the service resolves User.supabaseId to the internal User id
and rechecks current active membership/role. Do not treat the provider subject
as the internal foreign-key id or expose the internal service outside its gateway.
The additive `20261104030000_invoice_presence_fields` migration must also be
applied before deploying the active-area client/service. Existing leases gain
a nullable column; no financial row is changed.

The invoice overview reads existing editing sessions through
`POST /invoices/presence-overview`. Each request accepts up to 50 invoice IDs
for the verified company. ADMIN and MANAGER can see up to three other
confirmed editors per editable EUR draft. Preflight viewers, locked drafts
and expired sessions are omitted. The overview creates no sessions.
Append `--invoice-overview-presence-evidence` to the invoice presence test
commands to check the cards with two signed-in accounts and a network interruption.

POST `/invoices/:id/presence` joins using a UUID sessionId and viewing/editing
mode. PATCH `/:id/presence/:sessionId` requires a monotonically increasing
sequence and mode. Both accept optional activeField, restricted to service,
buyer_reference, payment, electronic_addresses or seller_contact in editing
mode. Omission/null clears the area; older clients remain valid. API validation
and a SQL constraint reject other keys or viewing with a field. A read-only
invoice normalizes editing to viewing and clears field metadata in responses.
Response format 1 adds optional activeFields per peer with independent expiry
for multiple editing tabs. Older responses without fields remain readable.
DELETE closes even a not-yet-joined nonce so
late join/heartbeat calls cannot resurrect it. Only ADMIN/MANAGER; identity,
tenant and names never come from the body. SQL stores shared ephemeral leases,
using DB time, 30s TTL, 5s renewal and at most four active actor/invoice leases.
Inactive roles, closed/expired rows and self are excluded; multiple tabs are
deduplicated. Read-only invoices cannot advertise editing. Metadata is bounded;
no invoice values or entered text are transmitted. Tombstones expire after 24h.

The client shows uncertainty after failed/stale confirmation and drops prior
scope responses. Close/hide cleanup is best effort with TTL fallback; conservative
token identity changes can skip direct cleanup. Five fixed areas in the invoice
details form show a stable color and employee name while another editor focuses
an input. Focus/blur sends only the fixed key, never input contents. Names and
area outlines require fresh confirmed metadata; each area expires independently.
This is advisory presence in invoice preflight/details only, without exclusive
locks, planning integration or collaborative value editing. Existing write
versions remain mandatory. No financial mutation, business mail, hosted
deployment or installed update. Active-area rehearsal commands:
`pnpm test:invoice-presence-fields-browser` and
`pnpm test:invoice-presence-fields-desktop`; evidence under
`tmp/invoice-einvoice-presence-fields-<Berlin-date>/`.

Quote draft presence uses the same frontend lifecycle/field-outline core,
with a separate quote-bound SQL lease table and production quote-service
router. Apply additive migration `20261104040000_quote_presence` before the
matching service/client rollout. The existing verified gateway subject maps
to the current active User; ADMIN/MANAGER/USER must still hold quote draft
permission. GUEST, other companies, inactive membership and someone else's
nonce are denied. The internal service still belongs behind its gateway.

POST `/quotes/:id/presence`, PATCH `/quotes/:id/presence/:sessionId` and DELETE
follow the invoice lease contract: UUID nonce, increasing sequence, 30s TTL,
5s renewal, four own sessions per quote and irreversible close tombstones.
Editing accepts `reference`, `positions` and `conditions` as activeField.
Omission or null clears focus. For a saved position, `positions` accepts an
optional `activePositionId`. The server validates it against the current
quote and filters deleted positions from responses. The general positions
area remains in version 1 responses for existing clients. The optional
position metadata supplies the precise marker for current clients.
Apply migration `20261105020000_quote_position_presence` before the updated
service. The focused acceptance commands are
`pnpm test:quote-position-presence-browser` and
`pnpm test:quote-position-presence-desktop`.

For an existing position, optional `activePositionField` identifies one of
`title`, `description`, `quantity`, `unit`, `price`, `adjustment` or
`percent`. The response retains the position marker for older clients and
includes optional field expiries for current clients. An independent
row-level session keeps its own expiry. Apply
`20261105030000_quote_position_field_presence` before the matching service.
Append `--quote-field-evidence` to the focused acceptance commands to put
the field screenshots and results in a separate directory.
Quote status, project/AB/dispatch/revision linkage and active conversion
normalize editing to viewing with no active fields. Existing quote version
checks remain authoritative; presence never saves quote values or totals.

The quote overview reads existing editing sessions through
`POST /quotes/presence-overview`. Each read-only request accepts up to
50 quote IDs and returns up to three other active colleagues per editable
draft in the verified company. Responses carry names and expiry times
without quote contents or focus metadata. The overview creates no leases
and uses the existing quote presence migrations. Append
`--quote-overview-presence-evidence` to the focused acceptance commands to
exercise the cards with two signed-in accounts and a connection interruption.

`pnpm test:quote-presence-browser` and `pnpm test:quote-presence-desktop`
first repeat the real invoice field rehearsal against the shared frontend
core, then test a MANAGER and USER in a real quote draft. Evidence is under
`tmp/invoice-einvoice-quote-presence-invoice-baseline-<Berlin-date>/` and
`tmp/quote-presence-<Berlin-date>/`. This does not enable shared value editing,
planning/overview presence, hosted deployment or an installed-app update.

Project task presence is available to ADMIN and MANAGER in the central task
rescheduling form. The project service verifies active membership and the
company, project and task on every request. Archived and cancelled projects
deny new or renewed sessions. Each session expires after 30 seconds and is
renewed every five seconds. The three area keys describe task details,
schedule and buffer, or assignment and predecessors. Task writes continue to
use the existing version check.

The task list reads confirmed editors through
`POST /projects/:id/tasks/presence-overview`. Each read accepts up to 50
task IDs. ADMIN and MANAGER see up to three other editors per task in the
selected editable project. The read-only response contains names and expiry
times. The overview uses the existing task presence migration.
Append `--project-task-overview-presence-evidence` to the local commands to
exercise the list with two signed-in accounts.

Apply additive migration `20261105010000_project_task_presence` before the
matching project service and client. The local acceptance commands are
`pnpm test:project-task-presence-browser` and
`pnpm test:project-task-presence-desktop`.

Project details: [field contracts and rollout limits](../docs/PROJECT_DETAILS_CONTRACT.md).
Read-only project hours comparison (contract 1) now compares full current
non-cancelled task estimates with approved central time, keeps pending/cancelled
separate, and reconciles monthly evidence by work date. Unknown estimates stay
unknown; no inferred task matching, historical baseline, earned value or remaining-
work forecast. USER sees own assigned plan and own time only. Existing models are
read in one Repeatable-Read snapshot; no extra migration or company rollout.

Subsequent explicit task attribution: labor creation accepts an optional immutable
taskId, tenant/project-bound by the additive 20261015010000_project_labor_task
migration. Existing records remain unassigned; approval/cancellation preserve the
source. Financial labor list contract is now 2, SELF projection stays 1 and omits
task IDs. Separate task-hours contract 1 reconciles visible task time, unassigned
time and opaque former-assignment SELF evidence. Two run-owned PostgreSQL checks
cover old data, immutable source/FKs, replay concurrency and role/privacy rules.
No existing company database was migrated. Coordinate migration, service and client;
the management input UI is not yet employee mobile self-service.
`pnpm quality:project-service` checks actual HTTP handlers with synthetic database
fixtures and service types without emitting a build. `pnpm test:project-details:isolated`
uses a newly created native PostgreSQL cluster only, never the application database.
The additive project-details, project-archive and project-team migrations have not
been applied to an existing company. The isolated check covers repeat-safe archive/
restore, versioned team add/remove/rejoin with immutable change history and PROJECT/
SELF appointment/labor/team counts. Physical construction progress remains
unavailable. Team membership does not grant profile or financial permissions.

Follow-up task contract: explicit dates, calendar-day buffer, active project-team
assignment, idempotent create and versioned plan/status changes now have separate
central routes. Statistics version 3 counts task completion, never physical
construction progress. The isolated check uses the project-service source tsconfig,
not an old built database package. The additive task migration has not been applied
to an existing company; see the latest section of the project contract above.

Task-list contract version 2 additionally includes explicit finish-to-start
predecessors, earliest planned start after their calendar buffer, cycle checks
and readiness/status guards. Personal views expose aggregate prerequisites,
not other employees' task IDs or names. The additive dependency migration is
isolated-test-only so far. Automatic scheduling, shift calendars, critical
path and capacity planning are still absent; task statistics remain version 3.

Task-list contract version 3 adds an explicitly configured project work calendar
(weekly weekdays and dated closed/extra-work exceptions), separately versioned
with immutable history. Existing tasks default to CALENDAR_DAYS; WORKING_DAYS is
an explicit per-task choice and plan writes require the current calendar version.
Only buffers/next planned start and non-working-date warnings are calculated;
entered start/end dates are never shifted automatically. There is no automatic
holiday import, personal leave, intraday shift scheduling or real-company rollout.

Task-list contract version 4 adds nullable exact planned minutes (unknown is not
zero). The separate capacity contract compares explicitly configured global
staff day budgets with known open central tasks from all non-archived/non-closed
company projects, for the current project's team. Equal eligible-day distribution
is a stated assumption, not exact shifts or actual labor; buffer is not extra work.
Daily overload, missing estimates and unallocatable plans are explicit. Capacity
profiles are versioned with immutable history; USER sees only own data and cannot
write. Real firm upgrades, JWT/device acceptance and automatic scheduling remain open.

Personal company agenda: the reviewed central routes live in project-service at
`/api/projects/agenda`, not in the legacy calendar-service fallback. See
[personal agenda, permissions and rollout](../docs/PERSONAL_COMPANY_AGENDA.md).
`pnpm test:personal-agenda-gateway` runs an isolated real-auth rehearsal;
`pnpm lab:personal-agenda` opens a disposable UI lab on port 4191 (`finish` to stop).
The additive appointment migration has not been applied to an existing company.

## Isolated upgrade and restore checks

`pnpm test:central-upgrade` (also available as `test:goods-receipt-upgrade`)
creates its own local-lab databases, restores a synthetic previous-schema backup,
and runs the reviewed deploy preflight and all current pending Prisma migrations.
It verifies every legacy table/column/row, actual migration checksums, unchanged
repeat deployment, and new agenda/labor fixtures with the current Prisma client.
`pnpm test:central-backup` restores all 70 current-schema tables independently
twice from encrypted files, including populated agenda/labor records and SQL guards.
Both checks require the existing isolated auth lab on port 46322 and refuse freely
selected targets. They do not upgrade the application database, restore auth-provider
accounts, start mail workers, or certify a production backup/application recovery.
See [backup/recovery scope and outstanding rollout gates](../docs/CENTRAL_BACKUP_RECOVERY.md).

`pnpm test:pilot-upgrade-copy` separately reads only the configured local pilot
on port 55432, creates two run-owned same-container copies, and upgrades only one
(never the source).
An exported PostgreSQL snapshot aligns dump and row fingerprints. Both restores,
legacy column/data preservation, current checksums/Prisma reads and unchanged repeat
deploy are checked; the copies are removed afterwards. `test:pilot-copy-guards`
tests source/target/history/fingerprint boundaries. The current pilot has no
application records, so this is schema-only, not actual-company data acceptance.
No retained backup, service/worker start or auth-provider action. See
[explicit local-pilot copy scope](../docs/LOCAL_PILOT_COPY_REHEARSAL.md).

## Prerequisites

- Node.js 22
- pnpm 10.23.0
- Docker (for local Postgres and RabbitMQ)

## Install

```bash
cd backend
pnpm install --frozen-lockfile
```

Copy the environment template and enter the pilot credentials. Never commit the
resulting `.env` file:

```bash
cp .env.example .env
```

## Central pilot start

The Compose file intentionally starts only the reviewed shared infrastructure.
The application services run from the workspace and all clients use the API
gateway at `http://localhost:4000/api`.

```powershell
Copy-Item .env.example .env
# Existing VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY values from ../.env.local
# are reused at runtime. Explicit backend values still take precedence.
pnpm pilot:check
pnpm pilot:infra:up
$env:MIGRATION_BASELINE_MODE = "fresh"
pnpm prisma:migrate:deploy
pnpm prisma:generate
pnpm pilot:services
```

- Isolated pilot Postgres: `postgresql://bauplan:bauplan@localhost:55432/bauplan`
- RabbitMQ management UI: `http://localhost:15672` (`bauplan` / `bauplan`)
- Gateway liveness: `http://localhost:4000/health`
- Whole-system readiness: `http://localhost:4000/ready`

`/ready` returns success only when authentication is configured and all five
core services can reach PostgreSQL. It exposes status only, never credentials.
The CORS allowlist contains both the local web development origin and the
packaged desktop renderer origin; production web domains must be listed
explicitly in `CORS_ORIGINS`.

When `DATABASE_URL` and/or `RABBITMQ_URL` are present, services automatically switch from the in-memory outbox/publisher to Postgres + RabbitMQ.

## Database (Prisma)

Apply the locked migrations and generate the Prisma client:

```bash
MIGRATION_BASELINE_MODE=fresh pnpm prisma:migrate:deploy
pnpm prisma:generate
```

The Prisma schema lives in `prisma/schema.prisma`; the generated client is emitted to `libs/database/src/generated` and re-exported by `@bauplan/database`.

Migration deployment is fail-closed. `fresh` is accepted only for an empty
schema. A database that existed before `prisma/migrations` must use the
reviewed reconciliation runbook in `docs/backend-database.md`; do not invoke
the Prisma CLI directly. The one-time command is:

```bash
export MIGRATION_BASELINE_MODE=reconcile-existing
export MIGRATION_BACKUP_CONFIRMED=verified
export MIGRATION_BACKUP_REFERENCE=backup-system-id-or-path
export MIGRATION_RECONCILIATION_APPROVED=reviewed

pnpm prisma:migrate:reconcile:baseline
pnpm prisma:migrate:deploy
pnpm prisma:migrate:status
```

The preflight verifies baseline objects, backup approval and duplicate
non-null `Project.organizationId/quoteId` assignments. It never deletes or
merges business data.

## Available Scripts

- `pnpm build` - compile all workspaces.
- `pnpm pilot:check` - fail safely when required central configuration is missing or malformed.
- `pnpm test:pilot-preflight` - test configuration, CORS and gateway readiness behavior.
- `pnpm pilot:infra:up` - start and wait for shared PostgreSQL and RabbitMQ infrastructure.
- `pnpm pilot:services` - run gateway and all five core services with their fixed ports.
- `pnpm --filter <service-name> dev` - run an individual service in watch mode.
- `pnpm quality:quote-service` - validate rehearsal fixtures, generate Prisma, test and build quote-service.
- `pnpm quality:procurement-service` - generate Prisma, test access and matching rules, and build procurement-service.
- `pnpm test:migration-preflight` - test migration mode, baseline and approval checks.
- `pnpm test:quote-rehearsal` - reject raw or unsafe pipeline rehearsal fixtures.
- `pnpm test:quote-db:isolated` - deploy to a disposable local PostgreSQL cluster and test built-service concurrency, tenant constraints and optional anonymized migration fixtures.
- `pnpm test:procurement-db:isolated` - deploy to a separate empty PostgreSQL test database and prove the synthetic admin preview/import/verification flow, repeat protection and tenant isolation.
- `pnpm audit:prod` - block known high/critical production vulnerabilities.

An anonymized rehearsal file exported from the pipeline dialog can be tested
against the disposable cluster without copying it into the repository:

```powershell
$env:QUOTE_DB_TEST_REHEARSAL_FIXTURE = "$HOME\Downloads\angebotspipeline-abnahme-YYYY-MM-DD.json"
$env:QUOTE_DB_TEST_REHEARSAL_REPORT = "$HOME\Downloads\angebotspipeline-abnahmebericht-YYYY-MM-DD.json"
pnpm test:quote-db:isolated
```

Both paths must stay outside the workspace. The fixture is limited to 5 MiB,
validated against the strict synthetic schema and never modified. The optional
report is created without overwrite and contains only synthetic record IDs and
results. Quote records and pipeline capacity settings must both migrate and
match the stored database values. An incomplete migration fails the command.

The procurement pilot dialog can export a separately anonymized rehearsal
fixture. It can be tested against the disposable procurement database without
placing it in the repository:

```powershell
$env:PROCUREMENT_DB_TEST_REHEARSAL_FIXTURE = "$HOME\Downloads\einkauf-pilotkopie-anonymisiert-YYYY-MM-DD.json"
pnpm test:procurement-db:isolated
```

The path must stay outside the workspace and the file is limited to 10 MiB.
The backend rejects unknown fields, raw identities, free text, unshifted dates
and inconsistent counts before starting PostgreSQL. Synthetic projects are
created only inside the disposable tenant used for the rehearsal.

## Shared Libraries

- `@bauplan/common` – DTOs and shared type definitions.
- `@bauplan/database` – Prisma client wrapper.
- `@bauplan/messaging` – RabbitMQ publisher, in-memory publisher, Postgres outbox store, and helper factories.

## Services

| Service | Port | Persistence |
|---------|------|-------------|
| quote-service | 4001 | Prisma (quotes, quote_items) |
| project-service | 4002 | Prisma (projects) |
| procurement-service | 4003 | Prisma (orders, receipts, supplier invoices, audit events) |
| delivery-service | 4004 | Prisma (delivery_notes, delivery_note_items) |
| invoice-service | 4005 | Prisma (invoices, invoice_items) |

Key endpoints remain:
- Quotes: `POST /quotes/:quoteId/convert`, `GET /quotes/conversion-jobs/:jobId`
- Quote pipeline: `GET /quotes/pipeline/overview`, `POST /quotes/pipeline/migration-preview`, `GET|PATCH /quotes/pipeline/settings`, `GET /quotes/pipeline/pilot-protocol`, `POST /quotes/pipeline/pilot-protocol/import-preview`, `POST /quotes/pipeline/pilot-protocol/import`, `PATCH /quotes/pipeline/pilot-protocol/period`, `POST /quotes/pipeline/pilot-protocol/decisions`, `POST /quotes/pipeline/pilot-protocol/rollout-authorization/activate`, `POST /quotes/pipeline/pilot-protocol/rollout-authorization/revoke`, `GET|PATCH /quotes/:quoteId/pipeline`, `GET /quotes/:quoteId/pipeline/history`
- Projects: `POST /projects`, `GET /projects`, `GET /projects/:projectId`
- Delivery notes: `POST /delivery-notes/projects/:projectId`, `PATCH /delivery-notes/:deliveryNoteId/status`, `GET /delivery-notes/projects/:projectId`
- Invoices: `GET /invoices/projects/:projectId/suggestions`, `POST /invoices/projects/:projectId`, `GET /invoices/projects/:projectId`
- Procurement: `GET /procurement/overview`, `GET /procurement/migration-rollout/status`, `POST /procurement/migration-preview`, `POST /procurement/migration-import`, `POST /procurement/migration-verification`, `POST /procurement/migration-rollout/authorize`, `POST /procurement/migration-rollout/revoke`, `POST /procurement/migration-rollout/write-access/authorize`, `POST /procurement/migration-rollout/write-access/revoke`, `POST /procurement/orders`, `GET /procurement/orders/:id/history`, `POST /procurement/orders/:id/approve`, `POST /procurement/orders/:id/reject`, `POST /procurement/orders/:id/cancel`, `POST /procurement/orders/:id/expected-date`, `POST /procurement/orders/:id/commercial-amendment`, `POST /procurement/orders/:id/follow-ups`, `POST /procurement/orders/:id/goods-receipts`, `POST /procurement/supplier-invoices`, `GET /procurement/supplier-invoices/:id/review`, `GET /procurement/supplier-invoices/:id/history`, `POST /procurement/supplier-invoices/:id/approve`, `POST /procurement/supplier-invoices/:id/reject`, `POST /procurement/supplier-invoices/:id/pay`

- Procurement master data: `GET /procurement/master-data`, `POST /procurement/suppliers`, `POST /procurement/inventory-items` (admin-only). `GET /procurement/order-options` provides tenant-scoped order selections to admins/managers.

Master-data creation requires the existing active procurement write rollout and
records its audit event in the same transaction. Supplier codes and item SKUs
are checked case-insensitively within the tenant, including concurrent creates.
An item's optional default supplier must be active and belong to the tenant.
Only whitelisted fields are accepted; tenant, initial status and zero stock
defaults are server-owned. General field updates, deletion and fresh-tenant
bootstrap are not provided. Creating master data does not change historical orders.

`POST /procurement/suppliers/:id/status` is the admin-only exception for status
changes. It requires an active write rollout, `expectedUpdatedAt` (the exact
ISO timestamp returned by master-data reads), `status` (`ACTIVE`, `INACTIVE`,
`BLOCKED`), a nonempty `reason` and `confirmation: CHANGE_SUPPLIER_STATUS`.
The token increases monotonically; stale updates return 409. Changes append
an audit event atomically and share the procurement write lock with order
creation/approval. Both order operations require an active supplier. Receipts
and invoices on existing orders remain operable; status changes never cancel
documents or rewrite their amounts.

`POST /procurement/orders/:id/reject` is a separate admin/manager operation for
orders still in `PENDING_APPROVAL`. It requires the current integer version, a
nonempty reason of at most 500 characters and
`confirmation: REJECT_PURCHASE_ORDER`. The order and lines are retained while
status, revision, actor and reason are audited atomically. No supplier message,
stock movement or downstream document is created. Rejected and merely pending
orders are also rejected by the supplier-invoice creation endpoint; invoices
can only be created for `ORDERED`, `PARTIALLY_RECEIVED` or `RECEIVED` orders.

`POST /procurement/orders/:id/cancel` requires `ORDER_CANCEL`, the current
version, a reason and `confirmation: CANCEL_PURCHASE_ORDER`. It accepts only
`APPROVED` or `ORDERED` orders with no goods receipt, no supplier invoice and
no received line quantity. The retained order is moved to `CANCELLED` and the
transition is audited atomically. Once a downstream document exists, even if
later rejected, cancellation fails closed so history is not silently rewritten.

`POST /procurement/orders/:id/expected-date` lets admins/managers change or
explicitly clear the expected date of `APPROVED`, `ORDERED` and
`PARTIALLY_RECEIVED` orders. The current version, a nonempty reason and
`confirmation: CHANGE_ORDER_EXPECTED_DATE` are required. Unchanged dates and
closed statuses fail with 409. The date and revision change together with an
audit event; status, lines, prices, receipts and invoices remain untouched.

`POST /procurement/orders/:id/commercial-amendment` is the controlled
admin/manager path for quantity and unit-price changes on `APPROVED` or
`ORDERED` orders without any receipt, received quantity or supplier invoice.
It requires the current version, a reason, `confirmation: AMEND_PURCHASE_ORDER`
and exactly one entry for every existing order line. Lines cannot be added,
removed or duplicated. The server validates decimal precision, recalculates
line totals and the order total, updates only changed lines and appends a
whitelist-projected audit event atomically. Unchanged submissions and stale
versions fail with 409; downstream documents permanently close this path.

`POST /procurement/orders/:id/follow-ups` creates additional demand as a new,
separately approved purchase order instead of rewriting the source document.
The source must be `ORDERED`, `PARTIALLY_RECEIVED` or `RECEIVED`; its supplier
must still be active. The current source version, a reason and
`confirmation: CREATE_FOLLOW_UP_ORDER` are mandatory. Supplier, project,
currency and cost center are inherited while date, priority, note and 1-100
new item lines are supplied. A tenant-scoped composite foreign key retains the
parent link. Creating the child and incrementing the source revision happen in
one transaction; both histories receive whitelist-projected cross-references.

`GET /procurement/orders/:id/history` exposes a whitelist-projected, read-only
history of creation, approval, rejection, cancellation, expected-date changes
and commercial amendments to admins/managers.
It uses the same 20-entry stable timestamp/ID cursor rules as invoice history,
remains available without write rollout and never returns raw audit payloads.

`POST /procurement/inventory-items/:id/price` changes only the article price
default. Admins must send `unitPrice` (nonnegative, up to four decimal places),
the exact `expectedUpdatedAt`, a nonempty `reason`, and
`confirmation: CHANGE_INVENTORY_PRICE`. The existing write rollout and tenant
checks apply. Concurrent/stale updates and unchanged prices return 409. The
monotonic revision and old/new prices are audited atomically. Order and invoice
line prices, totals and stock remain unchanged; freshly loaded order options
offer the new price without rewriting already open forms or saved documents.

`GET /procurement/master-data/:kind/:id/history` (`kind`: `supplier` or `item`)
is an admin-only read available independently of write rollout authorization.
It returns `{ entries, nextCursor }` with up to 20 entries ordered by timestamp
and ID descending. Pass the returned cursor as `?cursor=...` to continue.
Entities, actions and cursors are all tenant-/entity-scoped. Entries project
only action, timestamp, actor ID/role, previous/new value and reason; raw audit
payloads are never returned. Missing historical facts remain null, and imports
without individual events correctly return an empty history.

`GET /procurement/supplier-invoices/:id/review` requires `PROCUREMENT_READ` and
reads a tenant-scoped repeatable-read snapshot independently of write rollout.
It returns the saved match status separately from a current diagnostic based
on order lines, received quantities and all other non-rejected invoices; the
inspected invoice is excluded. Response lines explain quantity availability
and price differences using the existing match tolerance. Different currencies
or duplicate invoice/order-line assignments suppress the aggregate result;
zero base prices have no percentage value. This endpoint never updates match
status, approves invoices, writes audit events or reconstructs a past snapshot.

`POST /procurement/supplier-invoices/:id/approve` does not trust that saved
status. After taking the tenant write lock it reloads the invoice and order,
excludes the invoice itself, includes every other non-rejected invoice and
recalculates the same match used by the diagnostic. A currently excessive
quantity is rejected even if the saved status was `MATCHED`; currency mismatch
or duplicate assignments fail closed as `invoice_match_unreliable`. A current
price deviation remains admin-only. A successful approval stores the current
match status and audits both the previous and current status, order revision
and whether the admin price-deviation override was used in the same transaction.

`POST /procurement/supplier-invoices/:id/reject` requires the dedicated
`INVOICE_REJECT` permission, the current invoice version, a nonempty reason of
at most 500 characters and `confirmation: REJECT_SUPPLIER_INVOICE`. Only a
pending invoice can be rejected. The versioned status change and its reason are
audited atomically; the document is retained and no payment is created. Because
the shared matcher excludes rejected invoices, its quantity becomes available
to later invoice checks. Admins and managers may reject; users and guests may not.

`GET /procurement/supplier-invoices/:id/history` is available to admins and
managers independently of write rollout. It returns up to 20 invoice creation,
approval, rejection and payment events in stable timestamp/ID order with a
validated tenant-/invoice-scoped cursor. The response is a whitelist projection:
actor, role, time, status/revision transition, match governance and rejection
reason where recorded. Raw payloads and unrelated audit events are never returned.
Imported legacy invoices correctly return an empty history when no individual
events exist. The read never appends an audit event or modifies the invoice.

All services now persist data via Prisma; messaging events are enqueued through the shared outbox utilities and published via RabbitMQ when configured.

The procurement service derives tenant, actor and platform role exclusively
from gateway headers. Unknown or incomplete contexts fail closed. Users may
record receipts and supplier invoices, managers may additionally create and
approve orders and invoices, and only admins may record payment. A price
deviation above two percent requires admin approval; quantities beyond the
cumulative received quantity remain blocked. Mutations compare integer
versions and return a conflict for stale clients. Every accepted mutation
appends a tenant-scoped `ProcurementAuditEvent` in the same transaction.

Local procurement migration is an admin-only, one-time operation into an empty
tenant target. The read-only preview validates all relationships, derives
received quantities from receipt records, checks cumulative invoice quantities,
reports missing project IDs and returns a SHA-256 source hash. The import
requires the exact preview hash plus `IMPORT_LOCAL_PROCUREMENT`, runs at serializable
isolation and stores a unique `ProcurementImportReceipt`. It never accepts an
organization ID from the source payload.
The read-only verification endpoint independently recalculates the source hash
and compares receipt counts plus the exact imported local source IDs. A client
must not present the migration as accepted until this verification succeeds.
Server-backed procurement additionally requires a separate, revision-checked
admin authorization with `AUTHORIZE_PROCUREMENT_SERVER_ROLLOUT`. Revocation
requires `REVOKE_PROCUREMENT_SERVER_ROLLOUT`, appends a separate audit event
and never deletes imported or local business records.

The API gateway validates bearer tokens with Supabase and forwards tenant and
role only from authenticated `app_metadata`; client-provided organization
headers are not trusted. Missing auth configuration, tenant claims or known
roles fail closed. Stripe checkout, portal and webhook routes intentionally
return HTTP 503 until a reviewed price catalogue and persistent webhook
handling are connected.

The quote pipeline migration stores forecast fields, area-specific capacity
demands, settings and status/probability history as tenant-scoped records.
Clients must not send an organization identifier in pipeline payloads; the
service derives it exclusively from the authenticated `x-tenant-id` context.

Pipeline mutations use the platform role forwarded in `x-role`: `ADMIN` and
`MANAGER` may change pipeline data and settings, `USER` may change pipeline
data, and `GUEST` is read-only. Mutation payloads must include the
`expectedUpdatedAt` value returned by the previous read (`null` for a record
that does not exist yet). A stale revision is rejected with HTTP `409` instead
of overwriting a newer change.

Pilot governance is stored once per tenant. `ADMIN` and `MANAGER` may revise
the pilot period and append decisions; other roles remain read-only. These
mutations compare the integer `expectedRevision` atomically and reject stale
writes with HTTP `409`. Decision records preserve their version, period
revision, responsible person, local assessment snapshot and authenticated
actor header. Composite foreign keys prevent a decision from referencing a
protocol owned by another tenant.

A local pilot protocol may be imported only into an empty tenant target. The
strict preview validates the closed versioned payload without writing data. The
commit additionally requires the exact `IMPORT_LOCAL_PILOT_PROTOCOL`
confirmation and atomically persists the source revisions, timestamps and
append-only decisions. Repeated or concurrent imports are rejected with HTTP
`409`; the authenticated actor and import time are recorded and an outbox event
is emitted. Preview and commit calculate the same SHA-256 hash over canonical
JSON. The commit stores an immutable tenant-scoped import receipt with hash,
canonicalization version, source counters, import time and authenticated actor;
the normal pilot-protocol read returns its privacy-safe representation.

Rollout authorization is a separate explicit governance step and is restricted
to `ADMIN`. Activation requires the exact confirmation, an active pilot period,
and the latest protocol revision to contain both a `GO` decision and `GO`
technical assessment. Activation and revocation increment the protocol revision
and append tenant-scoped history events. Any later period change or decision
appends an automatic revocation in the same transaction. Authorization remains
an auditable prerequisite and never changes a deployment environment switch by
itself.

The versioned migration-preview endpoint performs matching inside the
tenant-scoped service. Exact quote id/number matches are transferable only
when no server forecast exists. Customer/amount/validity fingerprints are
returned as review suggestions and are never accepted automatically.

## Wiederholung einer generischen Rechnungsanlage

`POST /invoices` verlangt jetzt `idempotencyKey` (8–128 ASCII-Zeichen aus
`A-Za-z0-9._:-`, erstes Zeichen alphanumerisch). Der Aufrufer erzeugt und
sichert sie vor dem ersten Speicherversuch und behaelt fuer denselben Vorgang
denselben JSON-Body. Erste Anlage: 201; identischer Wiederholungsversuch im
gleichen Mandanten/Konto: 200 mit derselben Rechnung und `replayed: true`.
Andere Daten/anderes Konto mit derselben Kennung: 409. Ohne Kennung: 400.
Nicht zur Fehlermaskierung nach einem Timeout eine neue Kennung erzeugen.
Automatische Client-Retries bleiben deaktiviert. Kein E-Mail-Versand dadurch.

Die additive Migration `20261018010000_invoice_creation_idempotency` laesst
Bestandsbelege ohne Kennung. Neue Kennungen sind tenantweit eindeutig und
DB-seitig unveraenderlich; damit angelegte Belege nicht loeschen, sondern
stornieren. Frontend, Desktop und Backend vor einem spaeteren Rollout
koordiniert versionieren: Alte generische POST-Aufrufer sind inkompatibel.
Keine normale Anwendungsdatenbank fuer den Test verwenden:
`pnpm run test:invoice-creation` prueft Vorgaengerschema-Upgrade, Parallelitaet,
verlorene Antwort und echten Prozess-Neustart nur in einer eigenen
Loopback-Labordatenbank. `pnpm run test:central-backup` prueft auch den Erhalt
von Kennungen/Schutzregeln in zwei unabhaengigen Wiederherstellungen.

### Ungeklaerte Rechnungsanlage nur lesend abgleichen

`GET /invoices/creation-attempts/:key?projectId=...&customerId=...` liefert
den vorhandenen Beleg nur bei passender Firma, Projekt und Kunde. Erlaubt
sind `ADMIN`/`MANAGER`; die Kennung allein erteilt keine Rechte. Das Leserecht
ist firmenweit wie beim PDF, nicht auf den urspruenglichen POST-Akteur
beschraenkt. POST-Replay bleibt akteurgebunden. Die Antwort enthaelt keine
internen Key-/Hashfelder, verwendet `Cache-Control: private, no-store` und
erzeugt weder Beleg, Nummer noch Versand. `404` kann auch bedeuten, dass
der urspruengliche POST noch laeuft: niemals daraus einen Ersatz-POST mit
neuer Kennung ableiten. `pnpm run test:invoice-creation` prueft genau diesen
Fall mit echter Transaktionssperre und unveraenderten Rechnungen.

## Versionierte Rundung neuer direkter EUR-Rechnungen (19.10.2026)

`POST /invoices` speichert fuer neue direkte EUR-Belege die Version
`LINE_NET_VAT_GROUP_HALF_UP_V1`: Positionsnetto auf Cent HALF_UP, Steuer
auf der Summe je Steuersatzgruppe HALF_UP, Brutto = Netto + Gruppensteuer.
Mengen max. 8, Einzelpreise 4, Saetze 2 Nachkommastellen; maximal 500 Zeilen
und 1 Billion EUR brutto. Ueberpraezise Eingaben werden mit
`invoice_calculation_invalid` abgelehnt; andere neue Waehrungen mit
`invoice_currency_invalid`, nicht als zweistellige EUR-Werte interpretiert.
Nullable `calculationSnapshot` bindet Version/Betrag an konkrete Positions-IDs.
Trigger sperren nachtraegliche Aenderungen; ein deferred Constraint prueft
initiale Positionen, Rundung und Gruppensteuern. Statuswechsel bleiben moeglich.
Alte NULL-Snapshots werden nie geraten oder nachberechnet, auch nicht bei
Idempotenz-Replay. Bestehende AB-/Arbeitszettel-Ketten behalten ihre Politik.
API/PDF/neue Versand-Snapshots lesen gespeicherte Werte; alte Versand-Hashes
bleiben unberuehrt. Gemeinsame pure Rechenquelle: common/src/invoiceCalculation.ts.
`test:invoice-creation` prueft Migration, alte/neue Wiederaufnahme, Mischsteuer,
SQL-Schutz und vier PDF-Varianten; `test:central-backup` zwei echte Restores
mit V1-Snapshot/Trigger-Pruefung. Das ersetzt keine zentrale XML-/Normabnahme.

## Zentrale E-Rechnungs-Vorpruefung

`GET /invoices/:id/e-invoice-preflight` liefert fuer ADMIN/MANAGER einen
rein lesenden Bericht des eigenen gespeicherten Belegs, ohne Query-Overrides,
Cache oder Stammdaten-Fallback. Unterstützte V1-Summen werden exakt aus dem
gebundenen Snapshot gelesen; Altbelege werden nicht nachberechnet.
Immer `exportAvailable: false`, `validation: NOT_RUN`: keine XML-Ausgabe oder
Normfreigabe. Fehlende Leistungs-/Routing-/Kontakt-/Zahlungsangaben sind noch
nicht zentral erfassbar und bleiben im Bericht ausdrücklich fehlend.
`test:invoice-creation` prueft Autorisierung, unveraenderte Belege und
abweichende Felder; Frontend behandelt Fremd-IDs und falsche Export-/
Validierungsbehauptungen als ungueltige Antworten.

## Bestellungen per E-Mail

Der Procurement-Service versendet Bestellungen erst, wenn alle SMTP-Werte gesetzt sind. Bis dahin bleiben Versandaufträge mit Status `QUEUED` erhalten; sie werden nicht fälschlich als gesendet markiert. Nach erfolgreicher Mailserver-Bestätigung speichert der Dienst `SENT`, Versandzeit und Provider-ID. Fehler werden protokolliert und mit begrenztem Backoff bis zu fünfmal wiederholt.

Erforderlich sind `PROCUREMENT_SMTP_HOST`, `PROCUREMENT_SMTP_PORT`, `PROCUREMENT_SMTP_SECURE`, `PROCUREMENT_SMTP_USER`, `PROCUREMENT_SMTP_PASSWORD` und `PROCUREMENT_SMTP_FROM`. Zugangsdaten gehören in das Secret-Management der Zielumgebung, nicht ins Repository.

## Eigene Lieferscheine

Der Delivery-Service führt eigene Kunden-Lieferscheine mandanten- und projektbezogen. Erstellung und Freigabe sind auf `ADMIN` und `MANAGER` beschränkt; `USER` kann die tatsächliche Lieferung und Kundenannahme dokumentieren. Jeder Statuswechsel benötigt die aktuelle Belegrevision und eine aktionsspezifische Bestätigung. Erlaubt ist ausschließlich `draft → sent → delivered → accepted`; eine Stornierung ist nur vor der dokumentierten Lieferung möglich. Nummern werden je Mandant unter einer PostgreSQL-Transaktionssperre vergeben, und alle Änderungen erzeugen Audit-Ereignisse. `GET /delivery-notes/projects/:projectId/options` liefert die Projektpositionen mit bereits gelieferter und noch offener Menge. Verknüpfte Positionen werden serverseitig auf Mandant, Projektquelle und kumulierte Liefermenge geprüft; stornierte Lieferscheine geben ihre Menge wieder frei.
