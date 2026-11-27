// Opt-in real JWT/SQL acceptance in the owned commercial-chain laboratory only.
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const endpoint = '/api/invoices/customer-order-confirmations';
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
const standardPositions = [
  { title: 'Werkstattbaugruppe', description: 'Synthetischer technischer Referenzfall.', quantity: 3, unit: 'Stk.', unitPrice: 185.5678 },
  { title: 'Montage', description: 'Synthetischer Stundenansatz.', quantity: 2.5, unit: 'Std.', unitPrice: 72.5 },
];
const microPositions = [
  { title: 'Rundungsfall A', description: 'Nur Labor.', quantity: 2, unit: 'Stk.', unitPrice: 0.025 },
  { title: 'Rundungsfall B', description: 'Nur Labor.', quantity: 1, unit: 'Stk.', unitPrice: 0.025 },
];
const term = (type: string, mode: string, value: number) => ({ type, mode, value, reason: 'Labor Belegkondition' });
const cases: any[] = [
  { key: 'reverse', rate: 0, reverse: true, adjustment: term('discount', 'percent', 5), expected: ['737.95','36.90','701.05','0.00','701.05'] },
  { key: 'zero', rate: 0, note: 'Labor Nullsteuer: fachlich gesondert zu pruefen', adjustment: term('surcharge', 'fixed', 12.35), expected: ['737.95','12.35','750.30','0.00','750.30'] },
  { key: 'fixed-discount', rate: 19, adjustment: term('discount', 'fixed', 50), expected: ['737.95','50.00','687.95','130.71','818.66'] },
  { key: 'percent-surcharge', rate: 7, adjustment: term('surcharge', 'percent', 12.5), expected: ['737.95','92.24','830.19','58.11','888.30'] },
  { key: 'position-and-document', rate: 19, adjustment: term('discount', 'percent', 5), positions: [
    { title: 'Positionsnachlass', description: 'Nur Labor.', quantity: 2, unit: 'm', unitPrice: 90, priceAdjustment: { type: 'discount', baseUnitPrice: 100, percent: 10 } },
    { title: 'Positionszuschlag', description: 'Nur Labor.', quantity: 1, unit: 'Psch.', unitPrice: 112.5, priceAdjustment: { type: 'surcharge', baseUnitPrice: 100, percent: 12.5 } },
  ], expected: ['292.50','14.63','277.87','52.80','330.67'] },
  { key: 'half-cent-with-term', rate: 19, positions: microPositions, adjustment: term('discount', 'percent', 10), expected: ['0.08','0.01','0.07','0.01','0.08'] },
  { key: 'half-cent-without-term', rate: 19, positions: microPositions, adjustment: null, expected: ['0.08','0.00','0.08','0.02','0.10'] },
];

export async function prepareCommercialTaxCases({ db, fixture, root, desktopMode, base, managerToken }: any) {
  const [database] = await db.$queryRawUnsafe('SELECT current_database() AS name'); assert.match(database.name, /^auth_gateway_test_[a-f0-9]{32}$/);
  const python = process.env.CUSTOMER_REFERENCE_QA_PYTHON; assert(python, 'This optional laboratory requires the configured PDF/Decimal Python runtime');
  const oracle = JSON.parse(execFileSync(python, ['-c', `import sys,json
from decimal import Decimal,ROUND_HALF_UP
D=lambda x:Decimal(str(x))
C=lambda x:x.quantize(D('0.01'),rounding=ROUND_HALF_UP)
result=[]
for case in json.load(sys.stdin):
 lines=[C(D(p['quantity'])*D(p['unitPrice'])) for p in case['positions']]
 base=sum(lines); term=case['adjustment']; amount=D(0)
 if term: amount=C(base*D(term['value'])/100) if term['mode']=='percent' else D(term['value'])
 net=base-amount if term and term['type']=='discount' else base+amount
 tax=C(net*D(case['rate'])/100) if term else sum(C(n*D(case['rate'])/100) for n in lines)
 result.append([format(C(x),'.2f') for x in [base,amount,net,tax,net+tax]])
print(json.dumps(result))`], { input: JSON.stringify(cases.map(row => ({ ...row, positions: row.positions || standardPositions }))), encoding: 'utf8', stdio: ['pipe','pipe','ignore'] }));
  assert.deepEqual(oracle, cases.map(row => row.expected), 'Independent Python Decimal reference');
  const directory = resolve(root, `tmp/pdfs/commercial-tax-cases-${today()}`, desktopMode ? 'desktop' : 'browser'); await mkdir(directory, { recursive: true });
  const results: any[] = [], pdfs: any[] = [], uiOrders: any[] = []; const request = fixture.request;
  const createOrder = (row: any, label: string) => fixture.createQuoteProject(`Steuerfall ${label} ${row.key}`, { positions: row.positions || standardPositions, documentAdjustment: row.adjustment }, row.expected[2]);
  const createInput = (row: any, order: any) => ({ quoteId: order.quote.id, expectedQuoteUpdatedAt: order.quote.updatedAt, issueDate: today(), deliveryDate: null, projectId: null,
    customerOrderNumber: `LAB-${row.key}`, customerReference: 'Labor Bauleitung', paymentTerms: 'Nur Labor', deliveryTerms: '', taxTreatment: row.reverse ? 'REVERSE_CHARGE_13B' : 'STANDARD',
    taxRate: row.rate, taxNote: row.note || null, idempotencyKey: randomUUID(), confirmation: 'CREATE_CUSTOMER_ORDER_CONFIRMATION' });
  const checkSnapshot = (row: any, record: any) => {
    assert.deepEqual([record.snapshot.documentAdjustment?.baseAmount || row.expected[0], record.snapshot.documentAdjustment?.amount || '0.00', record.snapshot.subtotalAmount, record.snapshot.taxAmount, record.snapshot.totalAmount], row.expected);
    assert.equal(record.snapshot.taxTreatment, row.reverse ? 'REVERSE_CHARGE_13B' : 'STANDARD'); assert.equal(Number(record.snapshot.taxRate), row.rate);
    assert.equal(record.snapshot.taxNote, row.reverse ? 'Steuerschuldnerschaft des Leistungsempfängers' : row.note || null);
    assert.deepEqual(record.snapshot.lines.map((line: any) => Number(line.unitPrice)), (row.positions || standardPositions).map((line: any) => line.unitPrice));
  };
  const checkInvoice = async (row: any, record: any) => {
    const saved = await db.invoice.findUniqueOrThrow({ where: { id: record.invoice.id }, include: { items: true } });
    assert.deepEqual([saved.subtotalAmount,saved.taxAmount,saved.totalAmount].map((n: any) => n.toFixed(2)), row.expected.slice(2));
    assert.equal(saved.taxTreatment, row.reverse ? 'REVERSE_CHARGE_13B' : 'STANDARD'); assert(saved.items.every((line: any) => Number(line.taxRate) === row.rate));
    const ordered = [...saved.items].sort((a: any,b: any) => a.metadata.customerOrderPosition - b.metadata.customerOrderPosition);
    const positions = row.positions || standardPositions;
    assert.deepEqual(ordered.map((line: any) => line.unitPrice.toFixed(4)), positions.map((line: any) => line.unitPrice.toFixed(4)), 'Saved invoice keeps original calculation prices');
    assert.deepEqual(ordered.map((line: any) => line.quantity.toFixed(8)), positions.map((line: any) => line.quantity.toFixed(8)), 'Saved invoice keeps original quantities');
    assert.equal(saved.taxNote, row.reverse ? 'Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)' : row.note || null); assert.equal(saved.status, 'DRAFT');
    assert.equal(await db.invoice.count({ where: { projectId: saved.projectId } }), 1);
    if (row.reverse) {
      assert.equal(saved.taxEvidence, 'LAB ONLY: bewusst gepruefte Anwendbarkeit'); assert(saved.taxConfirmedAt && saved.taxConfirmedBy && saved.taxConfirmedBy !== 'forged');
      const actor = await db.user.findUniqueOrThrow({ where: { supabaseId: saved.taxConfirmedBy } }); assert.equal(actor.organizationId, 'company-a'); assert(['ADMIN','MANAGER'].includes(actor.role));
    } else assert.deepEqual([saved.taxEvidence,saved.taxConfirmedAt,saved.taxConfirmedBy], [null,null,null]);
    const preflight = await request(`/api/invoices/${saved.id}/e-invoice-preflight`); assert.equal(preflight.status, 200); assert.equal(preflight.body.data.exportAvailable, false); assert.equal(preflight.body.data.validation, 'NOT_RUN');
    assert.equal(preflight.body.data.checks.find((check: any) => check.code === 'tax_category')?.state, row.key === 'zero' ? 'missing' : 'present', 'A manual zero-tax note does not establish an XML tax category');
    assert.equal(await db.invoiceDispatch.count(), 0); return saved;
  };
  for (const row of cases) {
    console.log(`Commercial monetary reference: ${row.key}`);
    const order = await createOrder(row, 'API'); const input = createInput(row, order);
    if (row.reverse) assert.equal((await request(endpoint, 'POST', { ...input, taxRate: 19 })).status, 400);
    if (row.key === 'zero') assert.equal((await request(endpoint, 'POST', { ...input, taxNote: '' })).status, 400);
    assert.equal((await request(endpoint, 'POST', { ...input, taxRates: [19,7] })).status, 400, 'Mixed VAT is not silently accepted by a single-rate AB contract');
    assert.equal(await db.customerOrderConfirmation.count({ where: { quoteId: order.quote.id } }), 0);
    const created = await request(endpoint, 'POST', input); assert.equal(created.status, 201); const record = created.body.data; checkSnapshot(row, record);
    assert.equal((await request(`${endpoint}/${record.id}/confirm`, 'POST', { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' })).status, 200);
    const invoiceInput = { expectedVersion: 2, projectId: order.projectId, issueDate: today(), dueDate: today(), taxTreatment: input.taxTreatment,
      ...(row.reverse ? { taxEvidence: 'LAB ONLY: bewusst gepruefte Anwendbarkeit', reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B' } : {}), confirmation: 'CREATE_FULL_ORDER_INVOICE' };
    if (row.reverse) {
      const { taxEvidence: _evidence, reverseChargeConfirmation: _review, ...missing } = invoiceInput;
      assert.equal((await request(`${endpoint}/${record.id}/create-invoice`, 'POST', missing)).status, 400);
      assert.equal((await request(`${endpoint}/${record.id}/create-invoice`, 'POST', { ...invoiceInput, taxEvidence: '' })).status, 400);
    }
    assert.equal((await request(`${endpoint}/${record.id}/create-invoice`, 'POST', { ...invoiceInput, taxTreatment: row.reverse ? 'STANDARD' : 'REVERSE_CHARGE_13B',
      taxEvidence: row.reverse ? null : 'LAB ONLY: bewusst gepruefte Anwendbarkeit', reverseChargeConfirmation: row.reverse ? null : 'CONFIRM_REVERSE_CHARGE_13B' })).status, 409);
    assert.equal(await db.invoice.count({ where: { projectId: order.projectId } }), 0);
    const race = await Promise.all([request(`${endpoint}/${record.id}/create-invoice`, 'POST', invoiceInput),request(`${endpoint}/${record.id}/create-invoice`, 'POST', invoiceInput)]);
    assert.deepEqual(race.map((reply: any) => reply.status).sort(), [200,201]); assert.equal(race[0].body.data.invoice.id, race[1].body.data.invoice.id);
    await checkInvoice(row, race[0].body.data); results.push({ case: row.key, expected: row.expected, realGatewaySql: true, oneInvoice: true, checks: 'amounts/tax-context/negative-inputs/concurrent-retry/preflight-still-blocked' });
  }
  for (const row of cases.slice(0,2)) uiOrders.push({ row, order: await createOrder(row, 'UI') });
  const savePdf = async (row: any, record: any) => {
    for (const kind of ['ab','invoice']) for (const orientation of ['portrait','landscape']) {
      const path = kind === 'ab' ? `${endpoint}/${record.id}/pdf` : `/api/invoices/${record.invoice.id}/pdf`;
      const response = await fetch(`${base}${path}?orientation=${orientation}&paper=digital`, { headers: { authorization: `Bearer ${managerToken}` }, signal: AbortSignal.timeout(20000) }); assert.equal(response.status, 200);
      const bytes = Buffer.from(await response.arrayBuffer()); const text = execFileSync(python, ['-X', 'utf8', '-c', 'import io,sys,pdfplumber;d=pdfplumber.open(io.BytesIO(sys.stdin.buffer.read()));print("\\n".join(p.extract_text() or "" for p in d.pages));d.close()'], { input: bytes,encoding:'utf8',stdio:['pipe','pipe','ignore'] });
      const filename = `${row.key}-${kind}-${orientation}.pdf`; await writeFile(resolve(directory,filename),bytes);
      await writeFile(resolve(directory,filename+'.txt'),text);
      assert(text.includes(row.expected[4].replace('.',',')), `${filename}: stored gross amount`); assert(text.includes(`LAB-${row.key}`), `${filename}: customer PO`); assert(text.includes(row.reverse ? 'Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)' : row.note), `${filename}: saved tax note`);
      pdfs.push({ filename,sha256:createHash('sha256').update(bytes).digest('hex') });
    }
  };
  console.log('PASS: seven real JWT special monetary cases, independent Decimal references, tax-context guards and concurrent invoice replay.');
  return { directory, results, pdfs, uiOrders, checkSnapshot, checkInvoice, savePdf };
}

export async function rehearseCommercialTaxCasesUi({ page, expect, fixture, rendererOrigin, desktopMode }: any) {
  let stage = 'start';
  try {
    for (const { row, order } of fixture.uiOrders) {
      stage = `create-${row.key}`; await page.goto(`${rendererOrigin}/#/quotes`);
      const article = page.getByRole('article').filter({ hasText: `Steuerfall UI ${row.key}` }); await article.getByRole('button',{name:/^Weitere Aktionen/}).click(); await page.getByRole('menuitem',{name:'Auftragsbestätigung',exact:true}).click();
      const create = page.getByRole('dialog',{name:'Kunden-Auftragsbestätigung aus Angebot',exact:true});
      await create.getByLabel('Bestellnummer des Kunden (optional)',{exact:true}).fill(`LAB-${row.key}`);
      await create.getByLabel('Steuerbehandlung der Auftragsbestätigung',{exact:true}).selectOption(row.reverse?'REVERSE_CHARGE_13B':'STANDARD');
      const check = create.getByRole('checkbox',{name:/^Angebotsstand, Kundenreferenzen/}); const button = create.getByRole('button',{name:'Auftragsbestätigung zentral erstellen',exact:true});
      if(row.reverse) { await expect(create.getByLabel('Steuersatz (%)',{exact:true})).toHaveValue('0'); await expect(create.getByLabel('Steuersatz (%)',{exact:true})).toBeDisabled(); }
      else { await create.getByLabel('Steuersatz (%)',{exact:true}).fill('0'); await check.check(); await expect(button).toBeDisabled(); await expect(create.getByText(/Für 0 % ist ein zutreffender Steuerhinweis erforderlich/)).toBeVisible(); await create.getByLabel('Steuerhinweis (bei Standard 0 % erforderlich)',{exact:true}).fill(row.note); await expect(check).not.toBeChecked(); }
      await check.check(); const creation = page.waitForResponse((reply:any)=>new URL(reply.url()).pathname===endpoint && reply.request().method()==='POST'); await button.click(); const response=await creation; assert.equal(response.status(),201); const record=(await response.json()).data; fixture.checkSnapshot(row,record);
      await create.getByRole('link',{name:'Auftragsbestätigung prüfen, freigeben und zur Rechnung übernehmen',exact:true}).click();
      await page.getByRole('group',{name:`Aktionen für Auftragsbestätigung ${record.number}`,exact:true}).getByRole('button',{name:'Prüfen / weiterführen',exact:true}).click();
      let detail=page.getByRole('dialog',{name:`${record.number} – Entwurf`,exact:true}); await detail.getByRole('checkbox',{name:/^Belegstand, Kundenreferenzen/}).check(); await detail.getByRole('button',{name:'Auftragsbestätigung freigeben',exact:true}).click();
      detail=page.getByRole('dialog',{name:`${record.number} – Freigegeben`,exact:true}); await detail.getByLabel('Zugehöriges Projekt',{exact:true}).selectOption(order.projectId);
      const review=detail.getByRole('checkbox',{name:/^Gesamten bestätigten Auftrag/}); const invoiceButton=detail.getByRole('button',{name:'Vollständigen Rechnungsentwurf erstellen',exact:true});
      if(row.reverse) { await review.check(); await expect(invoiceButton).toBeDisabled(); await detail.getByLabel('Grundlage / Nachweis für § 13b',{exact:true}).fill('LAB ONLY: bewusst gepruefte Anwendbarkeit'); await review.check(); await expect(invoiceButton).toBeDisabled(); await detail.getByRole('checkbox',{name:'Anwendbarkeit von § 13b für diesen Auftrag geprüft.',exact:true}).check(); await expect(review).not.toBeChecked(); }
      else await expect(detail.getByLabel('Grundlage / Nachweis für § 13b',{exact:true})).toHaveCount(0);
      await review.check(); const invoicing=page.waitForResponse((reply:any)=>new URL(reply.url()).pathname.endsWith(`/${record.id}/create-invoice`)); await invoiceButton.click(); const reply=await invoicing; assert.equal(reply.status(),201); const invoiced=(await reply.json()).data; const saved=await fixture.checkInvoice(row,invoiced);
      const linked=page.getByRole('region',{name:'Verknüpfte Rechnung',exact:true}); await linked.scrollIntoViewIfNeeded(); await expect(linked).toContainText(saved.number); await page.screenshot({path:resolve(fixture.directory,`${row.key}-linked.png`)}); await fixture.savePdf(row,invoiced);
      fixture.results.push({case:`ui-${row.key}`,expected:row.expected,realUiGatewaySql:true,reviewRequired:true,oneInvoice:true}); await page.getByRole('dialog').getByRole('button',{name:'Schließen',exact:true}).click();
    }
    await writeFile(resolve(fixture.directory,'result.json'),JSON.stringify({mode:desktopMode?'packaged-electron':'chromium',provider:'real-local-supabase',responsesMocked:false,results:fixture.results,pdfs:fixture.pdfs,taxApplicabilityAutomaticallyDecided:false,xmlExportAvailable:false,emailDispatches:0},null,2)+'\n');
    console.log('PASS: real UI §13b evidence/review and standard-zero-note gates; nine special cases and eight authenticated PDFs.');
  } catch(error:any) { await writeFile(resolve(fixture.directory,'failure.json'),JSON.stringify({stage,message:String(error.message).replace(/eyJ[\w.-]+/g,'[token]').slice(0,700)},null,2)+'\n'); await page.screenshot({path:resolve(fixture.directory,'failure.png')}).catch(()=>undefined); console.error(`Commercial tax UI failed at ${stage}; credentials omitted.`); throw error; }
}
