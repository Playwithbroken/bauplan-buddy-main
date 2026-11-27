import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir,writeFile } from 'node:fs/promises';

export async function mountCalculationServices(service: any, gateway: any, serviceUrl: string) {
  // The disposable rehearsal must never use an inherited external broker.
  process.env.RABBITMQ_URL = '';
  const quote = createRequire(resolve('services/quote-service/package.json'));
  service.use('/quotes', quote('./src/middleware/organization.ts').organizationContext, quote('./src/routes/quotes.ts').default);
  const { createServiceProxy } = await import('../services/api-gateway/src/serviceProxy');
  gateway.use('/api/quotes', createServiceProxy(serviceUrl, '/api/quotes', '/quotes'));
  return quote('./src/messaging/outbox.ts').shutdown as () => Promise<void>;
}

export async function rehearseCalculationHistory({ db, base, managerToken, provider, publicAuth, users }: { db: any; base: string; managerToken: string; provider: any; publicAuth: any; users: string[] }) {
  for (const company of ['a', 'b']) {
    await db.businessPartner.create({ data: { id: `calc-customer-${company}`, number: 'K-CALC', organizationId: `company-${company}`, legalName: `Kalkulationskunde ${company.toUpperCase()}`, roles: ['CUSTOMER'], status: 'ACTIVE' } });
    await db.quote.create({ data: {
      id: `calc-approved-${company}`, number: `ANG-CALC-${company.toUpperCase()}`, organizationId: `company-${company}`, customerId: `calc-customer-${company}`, status: 'APPROVED', totalAmount: 280, createdAt: new Date('2026-10-01T00:00:00Z'),
      items: { create: { id: `calc-item-${company}`, position: 1, description: 'Feuerverzinkt', quantity: 2, unit: 'm', unitPrice: 140, metadata: { positionTitle: 'Geländer Stahl', internalCost: 90, privateNote: 'must-not-be-returned' } } },
    } });
  }
  await db.organization.update({ where: { id: 'company-a' }, data: { onboardingCompletedAt: new Date() } });
  await db.quote.create({ data: { number: 'ANG-CALC-DRAFT', organizationId: 'company-a', customerId: 'calc-customer-a', status: 'DRAFT', totalAmount: 999, items: { create: { position: 1, description: 'Never learn from a draft', quantity: 1, unit: 'm', unitPrice: 999 } } } });
  const request = async (token: string, query = '') => {
    const response = await fetch(base + '/api/quotes/calculation-history' + query, { headers: { authorization: `Bearer ${token}`, 'x-tenant-id': 'company-b', 'x-role': 'ADMIN', 'x-user-id': 'forged' } });
    return { status: response.status, data: await response.json() as any };
  };
  const manager = await request(managerToken, '?organizationId=company-b');
  assert.equal(manager.status, 200);
  assert.deepEqual(manager.data.data.records.map((row: any) => row.sourceProjectName), ['ANG-CALC-A']);
  assert.equal(manager.data.data.records[0].recipe.explicitUnitPrice, 140);
  assert(!JSON.stringify(manager.data).includes('privateNote'));
  assert(!JSON.stringify(manager.data).includes('internalCost'));
  const actor = async (role: string, organizationId: string) => {
    const email = `calculation-${randomUUID()}@example.test`; const password = `Test-${randomUUID()}!`;
    const created = await provider.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { organization_id: organizationId, role } });
    assert(!created.error && created.data.user); users.push(created.data.user.id);
    await db.user.create({ data: { email, supabaseId: created.data.user.id, organizationId, role, status: 'ACTIVE' } });
    const signed = await publicAuth.auth.signInWithPassword({ email, password }); assert(!signed.error && signed.data.session);
    return signed.data.session.access_token;
  };
  assert.equal((await request(await actor('GUEST', 'company-a'))).status, 403);
  assert.equal((await request(await actor('USER', 'company-a'))).status, 200);
  const other = await request(await actor('MANAGER', 'company-b'));
  assert.deepEqual(other.data.data.records.map((row: any) => row.sourceProjectName), ['ANG-CALC-B']);
  console.log('PASS: calculation history uses real JWT/tenant membership; forged role/tenant headers, guest access, draft learning and private cost metadata are blocked.');
}

export async function rehearseCalculationAssistantUi({ page, expect, db, root, rendererOrigin, desktop,catalogMode=false,onboardingMode=false,signatureMode=false,duplicatesMode=false,reviewMode=false }: { page: any; expect: any; db: any; root: string; rendererOrigin: string; desktop?: any;catalogMode?:boolean;onboardingMode?:boolean;signatureMode?:boolean;duplicatesMode?:boolean;reviewMode?:boolean }) {
  const [database] = await db.$queryRawUnsafe('SELECT current_database() AS name');
  assert.match(database.name, /^auth_gateway_test_[a-f0-9]{32}$/);
  // Synthetic approved offers in this disposable database only. These are
  // independent offer sources, not evidence of three different real projects.
  for (const [index, price] of [130, 400].entries()) {
    await db.quote.create({ data: {
      id: `calc-comparison-${index}`, number: `ANG-CALC-VERGLEICH-${index}`, organizationId: 'company-a', customerId: 'calc-customer-a', status: 'APPROVED', totalAmount: price * 2,
      items: { create: { id: `calc-comparison-item-${index}`, position: 1, description: 'Feuerverzinkt', quantity: 2, unit: 'm', unitPrice: price, metadata: { positionTitle: 'Geländer Stahl' } } },
    } });
  }
  const commercialSnapshot = async () => JSON.stringify(await db.quote.findMany({ where: { organizationId: 'company-a' }, orderBy: { id: 'asc' }, include: { items: { orderBy: { id: 'asc' } } } }));
  const beforeComparison = await commercialSnapshot();
  await page.goto(`${rendererOrigin}/#/quotes`);
  if (process.argv.includes('--quote-overview-ui')) await rehearseQuoteOverviewUi({ page, expect, db, root, desktop });
  await page.getByRole('tab', { name: 'Kalkulation', exact: true }).click();
  await expect(page.getByText('3 historische Positionen dieser Firma geladen.')).toBeVisible({ timeout: 20000 });
  await page.getByLabel('Positionsüberschrift 1', { exact: true }).fill('Geländer Stahl');
  await page.getByLabel('Leistungsbeschreibung 1', { exact: true }).fill('Feuerverzinkt');
  await page.getByLabel('Menge 1', { exact: true }).fill('2');
  const card = page.getByRole('heading', { name: 'Kalkulationsassistent', exact: true }).locator('../..');
  const comparison = page.getByRole('article', { name: 'Preisvergleich ANG-CALC-A · Position 1', exact: true });
  await expect(comparison).toBeVisible();
  await expect(page.getByText(/ANG-CALC-B/)).toHaveCount(0);
  for (const name of ['Kunde und Bauvorhaben', 'Positionen kalkulieren', 'Prüfen und speichern']) await expect(card.getByRole('region', { name, exact: true })).toBeVisible();
  const referenceDetails = comparison.locator('[data-price-reference-details]');
  await expect(referenceDetails).not.toHaveAttribute('open', '');
  await expect(comparison.getByText('Textähnlichkeit 100/100 Punkte')).toBeHidden();
  await expect(comparison.getByText('Angebot erstellt am')).toBeHidden();
  await expect(comparison.getByText(/Vergleichsmedian: 140,00\s*€ je m/)).toBeVisible();
  await expect(page.getByRole('article', { name: 'Preisvergleich ANG-CALC-VERGLEICH-1 · Position 1', exact: true }).getByText(/Preisausreißer: absolute Abweichung 185,7 %/)).toBeVisible();
  const comparisonImages = resolve(root, reviewMode?'tmp/contact-review-calculation-baseline-2026-11-01/comparison':duplicatesMode?'tmp/contact-duplicates-calculation-baseline-2026-11-01/comparison':signatureMode?'tmp/contact-signature-calculation-baseline-2026-10-30/comparison':onboardingMode?'tmp/onboarding-contacts-baseline-2026-10-30/comparison':catalogMode?'tmp/calculation-catalog-baseline-2026-10-30/comparison':'tmp/calculation-reference-comparison', desktop ? 'desktop' : 'browser'); await mkdir(comparisonImages, { recursive: true });
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert(await card.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), `Calculation card overflows at ${width}px`);
    assert(await comparison.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), `Comparison overflows at ${width}px`);
    // Windows may reserve a classic scrollbar where Chromium uses an overlay.
    // Check nesting loss separately from that measured platform gutter; the
    // original 164px mobile card still fails this guard even with a scrollbar.
    const measuredComparison = await comparison.evaluate((node: HTMLElement) => ({ width: node.clientWidth, gutter: Math.max(0, window.innerWidth - document.documentElement.clientWidth) }));
    assert(measuredComparison.width + measuredComparison.gutter >= 200, `Comparison loses too much width to nested padding at ${width}px (${measuredComparison.width}px plus ${measuredComparison.gutter}px platform gutter)`);
    assert(await comparison.evaluate((node: HTMLElement) => {
      const bounds = node.getBoundingClientRect();
      return Array.from(node.querySelectorAll('button, summary')).every(control => { const box = control.getBoundingClientRect(); return box.width === 0 || box.left >= bounds.left - 1 && box.right <= bounds.right + 1; });
    }), `Comparison controls clipped at ${width}px`);
    await comparison.screenshot({ path: resolve(comparisonImages, `reference-compact-${width}.png`) });
    await card.screenshot({ path: resolve(comparisonImages, `workspace-compact-${width}.png`) });
    const closedHeight = await comparison.evaluate((node: HTMLElement) => node.getBoundingClientRect().height);
    const summary = comparison.getByText('Originalposition vergleichen', { exact: true });
    await summary.focus(); await summary.press('Enter');
    await expect(referenceDetails).toHaveAttribute('open', '');
    await expect(comparison.getByText('Textähnlichkeit 100/100 Punkte')).toBeVisible();
    await expect(comparison.getByText('Angebot erstellt am')).toBeVisible();
    await expect(comparison.getByText('Original · Position 1', { exact: true })).toBeVisible();
    await expect(comparison.getByText('Feuerverzinkt', { exact: true })).toHaveCount(2);
    assert(await comparison.evaluate((node: HTMLElement) => node.getBoundingClientRect().height) > closedHeight + 40, 'Comparison expansion did not reveal additional content');
    assert(await card.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), `Expanded calculation card overflows at ${width}px`);
    assert(await comparison.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), `Expanded comparison overflows at ${width}px`);
    await comparison.screenshot({ path: resolve(comparisonImages, `reference-${width}.png`) });
    await summary.press('Space');
    await expect(referenceDetails).not.toHaveAttribute('open', '');
    await expect(comparison.getByText('Textähnlichkeit 100/100 Punkte')).toBeHidden();
  }
  assert.equal(await commercialSnapshot(), beforeComparison, 'Reading/comparing references mutated an offer');
  await page.setViewportSize({ width: 1440, height: 1100 });
  await comparison.getByRole('button', { name: 'Als Preisreferenz übernehmen' }).click();
  await expect(comparison.getByText('Preisreferenz für diese Position übernommen')).toBeVisible();
  console.log('PASS: real own-company offer sources, original wording comparison, date semantics, 140 EUR median, 185.7 percent outlier and 1440/390/320px layout; pure comparison leaves stored offers unchanged.');
  console.log('PASS: named context/positions/review sections, compact default references, visible outlier warning and native Enter/Space disclosure at all three widths; no offer mutation from disclosure.');
  await expect(page.getByText('Kostenbasis unvollständig', { exact: true })).toBeVisible();
  await expect(page.getByText('Nicht belastbar berechenbar', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Angebotsentwurf speichern', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Stattdessen aus Kosten berechnen' }).click();
  await page.getByLabel('Material €/Einheit · 1', { exact: true }).fill('100');
  await page.getByLabel('Arbeitsstunden/Einheit · 1', { exact: true }).fill('0,5');
  await page.getByLabel('Interner Lohnkostensatz €/h', { exact: true }).fill('60');
  await page.getByLabel('Gemeinkosten %', { exact: true }).fill('10');
  await page.getByLabel('Risiko %', { exact: true }).fill('5');
  await page.getByLabel('Gewinnzuschlag auf Kosten %', { exact: true }).fill('12');
  await page.getByLabel('Bauvorhaben', { exact: true }).fill('Kalkulationslabor Halle');
  await page.getByRole('combobox', { name: 'Kunde aus Firmendaten auswählen' }).click();
  await page.getByRole('option', { name: /Kalkulationskunde A/ }).click();
  await expect(page.getByText('336,34 €', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Angebotsentwurf speichern', exact: true })).toBeDisabled();
  await card.getByRole('button', { name: 'Position hinzufügen', exact: true }).click();
  await page.getByLabel('Positionsüberschrift 2', { exact: true }).fill('Transport Entwurfsprüfung');
  await page.getByLabel('Material €/Einheit · 2', { exact: true }).fill('20,50');
  await card.getByRole('checkbox').check();
  const countBeforeRestore = await db.quote.count();
  if (desktop) {
    // Native unload automation is incompatible with this driver. Keep the
    // limitation explicit; the helper has unit tests, not a native UI acceptance.
    // Internal navigation unmounts the dirty form; reload with no active form,
    // then prove that its full session draft survives this real renderer reload.
    await page.evaluate(() => { window.location.hash = '/operations'; }); await expect(card).toHaveCount(0);
    await page.reload(); await page.goto(`${rendererOrigin}/#/quotes`);
    console.log('PASS: real packaged recovery reload after internal navigation. Native unload/button acceptance is not exercised and remains manual.');
  } else {
    let reloadWarning = false;
    let promptError: unknown;
    const handlePrompt = async (prompt: any) => {
      try { assert.equal(prompt.type(), 'beforeunload'); reloadWarning = true; await prompt.accept(); }
      catch (error) { promptError = error; }
    };
    page.once('dialog', handlePrompt);
    try { await page.reload(); if (promptError) throw promptError; assert(reloadWarning, 'Changed calculation did not warn before renderer reload'); }
    finally { page.off('dialog', handlePrompt); }
  }
  await page.getByRole('tab', { name: 'Kalkulation', exact: true }).click();
  await expect(page.getByLabel('Positionsüberschrift 1', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Positionsüberschrift 2', { exact: true })).toHaveCount(0);
  await card.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }).click();
  await expect(page.getByLabel('Positionsüberschrift 1', { exact: true })).toHaveValue('Geländer Stahl');
  await expect(page.getByLabel('Positionsüberschrift 2', { exact: true })).toHaveValue('Transport Entwurfsprüfung');
  await expect(page.getByLabel('Material €/Einheit · 2', { exact: true })).toHaveValue('20,50');
  await expect(page.getByLabel('Interner Lohnkostensatz €/h', { exact: true })).toHaveValue('60');
  await expect(card.getByRole('checkbox')).not.toBeChecked();
  await card.getByRole('checkbox').check();
  await expect(page.getByRole('button', { name: 'Angebotsentwurf speichern', exact: true })).toBeDisabled();
  assert.equal(await db.quote.count(), countBeforeRestore, 'Recovery unexpectedly saved a business document');
  await card.getByRole('button', { name: 'Position 2 entfernen', exact: true }).click();
  await page.getByRole('combobox', { name: 'Kunde aus Firmendaten auswählen' }).click();
  await page.getByRole('option', { name: /Kalkulationskunde A/ }).click();
  await expect(page.getByText('336,34 €', { exact: true }).first()).toBeVisible();
  console.log('PASS: two calculation rows/rates restore explicitly after renderer reload without customer/review or an API write.');
  const images = resolve(root, reviewMode?'tmp/contact-review-calculation-baseline-2026-11-01/inputs':duplicatesMode?'tmp/contact-duplicates-calculation-baseline-2026-11-01/inputs':signatureMode?'tmp/contact-signature-calculation-baseline-2026-10-30/inputs':onboardingMode?'tmp/onboarding-contacts-baseline-2026-10-30/inputs':catalogMode?'tmp/calculation-catalog-baseline-2026-10-30/inputs':'tmp/calculation-assistant-2026-10-06',...(catalogMode||onboardingMode||signatureMode||duplicatesMode||reviewMode?[desktop?'desktop':'browser']:[])); await mkdir(images, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await card.screenshot({ path: resolve(images, 'desktop.png') });
  await page.setViewportSize({ width: 390, height: 900 });
  assert(await card.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), 'Calculation card overflows at mobile width');
  await card.screenshot({ path: resolve(images, 'mobile.png') });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await card.getByRole('checkbox').check();
  const saved = page.waitForResponse((response: any) => response.url().endsWith('/api/quotes') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Angebotsentwurf speichern', exact: true }).click();
  assert.equal((await saved).status(), 201);
  await expect(page.getByRole('status').filter({ hasText: /Angebotsentwurf.*gespeichert/ })).toBeVisible();
  const drafts = await db.quote.findMany({ where: { organizationId: 'company-a', status: 'DRAFT', items: { some: { description: 'Feuerverzinkt' } } }, include: { items: true } });
  assert.equal(drafts.length, 1); assert.equal(Number(drafts[0].totalAmount), 336.34);
  assert.equal(Number(drafts[0].items[0].unitPrice), 168.17);
  assert.equal(await db.quoteDispatch.count(), 0);
  assert(!JSON.stringify(drafts[0].items[0].metadata).includes('laborRate'));
  assert.equal(await page.evaluate(() => Object.keys(window.sessionStorage).filter(key => key.endsWith('form%3Acalculation-assistant')).length), 0, 'Successful save recreated the transient calculation draft');
  console.log('PASS: real browser suggests only own accepted quotes, shows unknown cost basis, calculates 336.34 EUR from reviewed inputs, validates mobile layout and saves one unsent draft.');
  await page.goto(`${rendererOrigin}/#/operations`);
}

export async function rehearseCalculationCatalogUi({page,expect,db,root,rendererOrigin,desktop,base,managerToken,provider,publicAuth,users}:any){
  const [database]=await db.$queryRawUnsafe('SELECT current_database() AS name');assert.match(database.name,/^auth_gateway_test_[a-f0-9]{32}$/);
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date()),directory=resolve(root,`tmp/calculation-catalog-${day}`,desktop?'desktop':'browser');await mkdir(directory,{recursive:true});const checks:string[]=[];
  const request=async(path:string,method='GET',body?:unknown,bearer=managerToken)=>{const response=await fetch(base+path,{method,headers:{authorization:`Bearer ${bearer}`,'content-type':'application/json','x-tenant-id':'company-b','x-role':'ADMIN'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});return{status:response.status,body:await response.json() as any};};
  const actor=async(role:string,organizationId:string)=>{const email=`calculation-${randomUUID()}@example.test`,password=`Test-${randomUUID()}!`;const created=await provider.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{organization_id:organizationId,role}});assert(!created.error&&created.data.user);users.push(created.data.user.id);await db.user.create({data:{email,supabaseId:created.data.user.id,organizationId,role,status:'ACTIVE'}});const signed=await publicAuth.auth.signInWithPassword({email,password});assert(!signed.error&&signed.data.session);return signed.data.session.access_token;};
  const templates=[];
  for(const [code,title,type,unit,unitPrice,costPrice]of [['LAB-H','Helferarbeiten','labor','Std.',45,35],['LAB-M','Meisterarbeiten','labor','Std.',80,65],['LAB-MAT','Material Profil','material','kg',10,6]] as const){const reply=await request('/api/invoices/position-templates','POST',{code,name:`Interner Katalog ${code}`,title,description:`Kundenlesbare Leistung ${code}`,type,unit,unitPrice,costPrice,costNote:'PRIVATE-CATALOG-COST-NOTE',taxRate:19});assert.equal(reply.status,201);templates.push(reply.body.data);}
  const user=await actor('USER','company-a'),foreign=await actor('MANAGER','company-b'),guest=await actor('GUEST','company-a');
  const employee=await request('/api/invoices/position-templates','GET',undefined,user);assert.equal(employee.status,200);for(const item of employee.body.data)for(const key of ['unitPrice','taxRate','costPrice','costNote'])assert(!(key in item));
  assert.equal((await request('/api/invoices/position-templates','POST',{code:'NO'},user)).status,403);
  // Invoice context accepts only ADMIN/MANAGER/USER; GUEST is rejected there.
  const deniedGuest=await request('/api/invoices/position-templates','GET',undefined,guest);assert.equal(deniedGuest.status,400);assert.equal(deniedGuest.body.error,'Invoice context is invalid');assert(!('data' in deniedGuest.body));
  assert.equal((await request(`/api/invoices/position-templates/${templates[0].id}`,'PATCH',{expectedVersion:1,unitPrice:999},foreign)).status,404);
  assert(!(await request('/api/invoices/position-templates','GET',undefined,foreign)).body.data.some((item:any)=>item.code==='LAB-H'));checks.push('real-catalog-API-separates-tenants-roles-and-private-costs');
  await page.goto(`${rendererOrigin}/#/quotes`);await page.getByRole('tab',{name:'Kalkulation',exact:true}).click();
  const card=page.getByRole('heading',{name:'Kalkulationsassistent',exact:true}).locator('../..');await expect(card.getByRole('button',{name:'Firmenkatalog öffnen',exact:true})).toBeVisible();
  await page.getByLabel('Positionsüberschrift 1',{exact:true}).fill('Bestehender Entwurf');await page.getByLabel('Verkaufspreis direkt €/Einheit · 1',{exact:true}).fill('100');
  let catalogReads=0;const watch=(req:any)=>{if(new URL(req.url()).pathname==='/api/invoices/position-templates'&&req.method()==='GET')catalogReads++;};page.on('request',watch);
  await card.getByRole('button',{name:'Firmenkatalog öffnen',exact:true}).click();await expect(page.getByLabel('Firmenposition einsetzen',{exact:true})).toBeEnabled();await expect(page.getByLabel('Firmenposition einsetzen',{exact:true}).locator('option').filter({hasText:'LAB-H'})).toHaveCount(1);
  for(const entry of templates)await page.getByLabel('Firmenposition einsetzen',{exact:true}).selectOption(entry.id);
  page.off('request',watch);assert.equal(catalogReads,1);await expect(page.getByLabel('Positionsüberschrift 1',{exact:true})).toHaveValue('Bestehender Entwurf');await expect(page.getByLabel('Abweichender Lohnkostensatz €/h · 2',{exact:true})).toHaveValue('');await expect(page.getByLabel('Material €/Einheit · 4',{exact:true})).toHaveValue('');assert(!(await card.textContent()).includes('PRIVATE-CATALOG-COST-NOTE'));
  checks.push('catalog-loads-on-explicit-request-and-appends-sales-values-without-costs-or-overwrite');
  await page.getByRole('button',{name:'Position 1 entfernen',exact:true}).click();await page.getByLabel('Menge 1',{exact:true}).fill('2');await page.getByLabel('Arbeitsstunden/Einheit · 1',{exact:true}).fill('1');await page.getByLabel('Abweichender Lohnkostensatz €/h · 1',{exact:true}).fill('35');await page.getByLabel('Arbeitsstunden/Einheit · 2',{exact:true}).fill('1');await page.getByLabel('Abweichender Lohnkostensatz €/h · 2',{exact:true}).fill('65');await page.getByLabel('Menge 3',{exact:true}).fill('3');await page.getByLabel('Material €/Einheit · 3',{exact:true}).fill('6');await page.getByLabel('Interner Lohnkostensatz €/h',{exact:true}).fill('70');await page.getByLabel('Bauvorhaben',{exact:true}).fill('Katalog und Lohngruppen Labor');
  await expect(card.getByText('200,00 €',{exact:true})).toBeVisible();await expect(card.getByText('153,00 €',{exact:true})).toBeVisible();await expect(card.getByText('47,00 €',{exact:true})).toBeVisible();
  assert.equal((await request(`/api/invoices/position-templates/${templates[2].id}`,'PATCH',{expectedVersion:1,unitPrice:999})).status,200);await expect(page.getByLabel('Verkaufspreis direkt €/Einheit · 3',{exact:true})).toHaveValue('10');checks.push('per-position-labor-rates-and-manual-costs-calculate-200-sales-153-costs-without-following-later-catalog-price-changes');
  await expect.poll(async()=>page.evaluate(()=>Object.entries(window.sessionStorage).some(([key,value])=>key.endsWith('form%3Acalculation-assistant')&&value.includes('Katalog und Lohngruppen Labor')&&value.includes('35')&&value.includes('65')))).toBe(true);
  await page.evaluate(()=>{window.location.hash='/operations';});await expect(card).toHaveCount(0);await page.reload();await page.goto(`${rendererOrigin}/#/quotes`);await page.getByRole('tab',{name:'Kalkulation',exact:true}).click();await page.getByRole('button',{name:'Zwischenentwurf wiederherstellen',exact:true}).click();
  await expect(page.getByLabel('Abweichender Lohnkostensatz €/h · 1',{exact:true})).toHaveValue('35');await expect(page.getByLabel('Abweichender Lohnkostensatz €/h · 2',{exact:true})).toHaveValue('65');await expect(page.getByLabel('Verkaufspreis direkt €/Einheit · 3',{exact:true})).toHaveValue('10');await expect(card.getByRole('checkbox')).not.toBeChecked();await expect(card.getByText(/Aus Firmenkatalog LAB-/)).toHaveCount(0);await expect(card.getByText('153,00 €',{exact:true})).toBeVisible();checks.push('renderer-reload-restores-row-rates-and-inputs-without-customer-review-or-catalog-source-claims');
  const layouts=[];
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:1000});
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert(await card.evaluate((node:HTMLElement)=>node.scrollWidth<=node.clientWidth+1),'Calculation catalog card overflows');
    const position=card.getByRole('region',{name:'Kalkulationsposition 1',exact:true});
    const layout=await position.evaluate((node:HTMLElement)=>{const box=node.getBoundingClientRect();return{width:window.innerWidth,clientWidth:document.documentElement.clientWidth,x:box.x,right:box.right,positionWidth:box.width,scrollWidth:node.scrollWidth,clientPositionWidth:node.clientWidth};});
    layouts.push(layout);await writeFile(resolve(directory,'layout.json'),JSON.stringify(layouts,null,2)+'\n');
    assert(layout.x>=-1&&layout.right<=layout.clientWidth+1,'Calculation position extends outside the visible page');
    await position.screenshot({path:resolve(directory,`labor-${width}.png`)});
    if(width===390)await page.screenshot({path:resolve(directory,'viewport-390.png')});
  }
  await page.setViewportSize({width:1440,height:1100});checks.push('new-labor-input-and-catalog-flow-fit-desktop-and-390-pixel-view');
  await page.getByRole('combobox',{name:'Kunde aus Firmendaten auswählen',exact:true}).click();await page.getByRole('option',{name:/Kalkulationskunde A/}).click();await card.getByRole('checkbox').check();
  const saving=page.waitForResponse((response:any)=>new URL(response.url()).pathname==='/api/quotes'&&response.request().method()==='POST');void saving.catch(()=>undefined);await card.getByRole('button',{name:'Angebotsentwurf speichern',exact:true}).click();const saved=await saving;assert.equal(saved.status(),201);const payload=saved.request().postDataJSON();assert(!/laborRate|costPrice|costNote|PRIVATE-CATALOG-COST-NOTE|catalogSources/.test(JSON.stringify(payload)));assert.deepEqual(payload.positions.map((row:any)=>row.unitPrice),[45,80,10]);
  await expect(card.getByRole('status').filter({hasText:/Angebotsentwurf.*gespeichert/})).toBeVisible();const drafts=await db.quote.findMany({where:{organizationId:'company-a',items:{some:{metadata:{path:['quoteContext','projectName'],equals:'Katalog und Lohngruppen Labor'}}}},include:{items:true}});assert.equal(drafts.length,1);assert.equal(drafts[0].status,'DRAFT');assert.equal(drafts[0].totalAmount.toFixed(2),'200.00');assert(!/laborRate|costPrice|costNote|PRIVATE-CATALOG-COST-NOTE/.test(JSON.stringify(drafts[0].items)));assert.equal(await db.quoteDispatch.count(),0);checks.push('one-unsent-quote-stores-selling-values-without-private-catalog-or-labor-cost-data');
  await writeFile(resolve(directory,'result.json'),JSON.stringify({mode:desktop?'packaged-electron':'chromium',responsesMocked:false,checks,salesNet:'200.00',plannedCost:'153.00',plannedResult:'47.00',quotesCreated:1,externalDeliveries:0,privateCatalogCostsAutoCopied:false,wageGroupMasterDataImplemented:false},null,2)+'\n');console.log('PASS: real company catalog selection, independent row labor rates, 200/153/47 calculation, renderer recovery and one unsent quote without private costs.');await page.goto(`${rendererOrigin}/#/operations`);
}

/** Explicit company setup and read-only contact hints against the disposable real stack. */
export async function rehearseOnboardingContactsUi({page,expect,db,root,rendererOrigin,desktop,managerToken,provider,email,password,signatureMode=false,duplicatesMode=false,reviewMode=false}:any){
  const [database]=await db.$queryRawUnsafe('SELECT current_database() AS name');assert.match(database.name,/^auth_gateway_test_[a-f0-9]{32}$/);
  const {sub}=JSON.parse(Buffer.from(managerToken.split('.')[1],'base64url').toString('utf8'));
  const user=await db.user.findUniqueOrThrow({where:{supabaseId:sub}});assert.equal(user.organizationId,'company-a');assert.equal(user.role,'MANAGER');
  const directory=resolve(root,reviewMode?'tmp/contact-review-onboarding-baseline-2026-11-01':duplicatesMode?'tmp/contact-duplicates-onboarding-baseline-2026-11-01':signatureMode?'tmp/contact-signature-onboarding-baseline-2026-10-30':'tmp/onboarding-contacts-2026-10-30',desktop?'desktop':'browser');await mkdir(directory,{recursive:true});
  assert(!(await provider.auth.admin.updateUserById(sub,{app_metadata:{organization_id:'company-a',role:'ADMIN'}})).error);
  await db.user.update({where:{id:user.id},data:{role:'ADMIN'}});
  await db.organization.update({where:{id:'company-a'},data:{onboardingCompletedAt:null}});
  await db.businessPartner.update({where:{organizationId_id:{organizationId:'company-a',id:'calc-customer-a'}},data:{email:'office@contact-lab.test'}});
  await db.businessPartnerContact.create({data:{organizationId:'company-a',businessPartnerId:'calc-customer-a',firstName:'Anna',lastName:'Muster',email:'anna@contact-lab.test',isPrimary:true}});
  await db.businessPartnerAddress.create({data:{organizationId:'company-a',businessPartnerId:'calc-customer-a',type:'BILLING',street:'Pruefstrasse 8',postalCode:'12345',city:'Berlin'}});
  await db.supplier.update({where:{id:'supplier-company-a'},data:{email:'einkauf@contact-lab.test',address:'Lieferstrasse 5\n12345 Berlin'}});
  const commercialSnapshot=async()=>JSON.stringify({partners:await db.businessPartner.findMany({orderBy:{id:'asc'},include:{addresses:{orderBy:{id:'asc'}},contacts:{orderBy:{id:'asc'}}}}),suppliers:await db.supplier.findMany({orderBy:{id:'asc'}}),quotes:await db.quote.findMany({orderBy:{id:'asc'}})});
  const before=await commercialSnapshot();
  const relogin=async()=>{
    await page.setViewportSize({width:1440,height:1100});
    await page.locator('[data-sidebar="footer"]').getByRole('button',{name:/@example\.test/}).click();await page.getByRole('menuitem',{name:/Abmelden|Logout/}).click();
    await page.getByLabel('E-Mail',{exact:true}).fill(email);await page.getByLabel('Passwort',{exact:true}).fill(password);
    const session=page.waitForResponse((res:any)=>new URL(res.url()).pathname==='/api/auth/session');void session.catch(()=>undefined);await page.getByRole('button',{name:'Anmelden',exact:true}).click();assert.equal((await session).status(),200);
  };
  const writes:string[]=[];const watch=(req:any)=>{const url=new URL(req.url());if(url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/api/auth/')&&!['GET','HEAD','OPTIONS'].includes(req.method()))writes.push(req.method()+' '+url.pathname);};page.on('request',watch);
  let accepted=false;
  try{
    await relogin();await expect(page.getByRole('heading',{name:'Firma einrichten',exact:true})).toBeVisible();
    for(const [label,value] of [['Firmenname einschließlich Rechtsform *','Kontakt Labor GmbH'],['Geschäftliche E-Mail *','firma@contact-lab.test'],['Straße und Hausnummer *','Laborstrasse 1'],['Postleitzahl *','12345'],['Ort *','Berlin']])await page.getByLabel(label,{exact:true}).fill(value);
    for(let i=0;i<3;i++)await page.getByRole('button',{name:'Weiter',exact:true}).click();
    await expect(page.getByLabel('Nach der Firmeneinrichtung starten mit',{exact:true})).toHaveValue('later');
    await page.getByLabel('Nach der Firmeneinrichtung starten mit',{exact:true}).selectOption('catalog');
    for(const width of [1440,390]){await page.setViewportSize({width,height:1000});const dialog=page.getByRole('dialog');await expect.poll(async()=>dialog.evaluate((node:HTMLElement)=>{const b=node.getBoundingClientRect();return b.x>=-1&&b.right<=document.documentElement.clientWidth+1&&node.scrollWidth<=node.clientWidth+1;})).toBe(true);const starter=page.getByRole('region',{name:'Freiwillige Starthilfe',exact:true});await starter.scrollIntoViewIfNeeded();await expect.poll(async()=>starter.evaluate((node:HTMLElement)=>{const b=node.getBoundingClientRect();return b.x>=-1&&b.right<=document.documentElement.clientWidth+1&&node.scrollWidth<=node.clientWidth+1;})).toBe(true);await starter.screenshot({path:resolve(directory,`starter-${width}.png`)});await dialog.screenshot({path:resolve(directory,`setup-window-${width}.png`)});}
    await page.setViewportSize({width:1440,height:1100});assert.equal(writes.length,0);
    await page.getByLabel('Firmenangaben und Logo bestätigen',{exact:true}).check();
    const saved=page.waitForResponse((res:any)=>new URL(res.url()).pathname==='/api/invoices/issuer-profile'&&res.request().method()==='PATCH');void saved.catch(()=>undefined);
    await page.getByRole('button',{name:'Einrichtung abschließen',exact:true}).click();assert.equal((await saved).status(),200);
    await expect(page.getByRole('tab',{name:'Firmenkatalog',exact:true})).toHaveAttribute('data-state','active');
    await expect(page.getByRole('button',{name:'Neue Firmenposition',exact:true})).toBeVisible();
    assert((await db.organization.findUniqueOrThrow({where:{id:'company-a'}})).onboardingCompletedAt);
    await page.goto(`${rendererOrigin}/#/customers`);await page.getByRole('button',{name:'Kunden verwalten',exact:true}).click();
    await page.getByText('Mit E-Mail vorhandene Kontakte finden',{exact:true}).click();
    await page.getByLabel('Rechtlicher Firmenname',{exact:true}).fill('Unfertiger neuer Kunde');
    await page.getByLabel('E-Mail für Kontaktsuche',{exact:true}).fill(' ANNA@contact-lab.test ');await page.getByRole('button',{name:'Kontakte prüfen',exact:true}).click();
    await expect(page.getByRole('article',{name:'Kontakthinweis K-CALC',exact:true})).toContainText('Pruefstrasse 8');
    await expect(page.getByRole('article',{name:'Kontakthinweis K-CALC',exact:true})).toContainText('Anna Muster');
    await page.getByRole('button',{name:'Kontakthinweis K-CALC ansehen',exact:true}).click();await expect(page.getByRole('region',{name:'Gespeicherten Kontakt prüfen',exact:true})).toContainText('Pruefstrasse 8');await page.getByRole('button',{name:'Zum begonnenen Formular zurück',exact:true}).click();await expect(page.getByLabel('Rechtlicher Firmenname',{exact:true})).toHaveValue('Unfertiger neuer Kunde');
    for(const width of [1440,390]){await page.setViewportSize({width,height:1000});const hint=page.getByRole('article',{name:'Kontakthinweis K-CALC',exact:true});await expect.poll(async()=>hint.evaluate((node:HTMLElement)=>{const b=node.getBoundingClientRect();return b.x>=-1&&b.right<=document.documentElement.clientWidth+1&&node.scrollWidth<=node.clientWidth+1;})).toBe(true);await hint.screenshot({path:resolve(directory,`contact-${width}.png`)});}
    await page.getByLabel('E-Mail für Kontaktsuche',{exact:true}).fill('niemand@contact-lab.test');await page.getByRole('button',{name:'Kontakte prüfen',exact:true}).click();await expect(page.getByText(/Kein Treffer im geladenen Bestand/)).toBeVisible();await expect(page.getByRole('article',{name:/Kontakthinweis/})).toHaveCount(0);
    await page.evaluate(()=>{window.location.hash='/operations';});await expect(page.getByRole('heading',{name:'Zentrale Kundenstammdaten',exact:true})).toHaveCount(0);
    await page.setViewportSize({width:1440,height:1100});await page.getByRole('button',{name:'Firmen, Lieferanten und Artikel verwalten',exact:true}).click();await page.getByText('Mit E-Mail vorhandene Kontakte finden',{exact:true}).click();await page.getByLabel('E-Mail für Kontaktsuche',{exact:true}).fill('einkauf@contact-lab.test');await page.getByRole('button',{name:'Kontakte prüfen',exact:true}).click();await expect(page.getByRole('article',{name:'Kontakthinweis S1',exact:true})).toContainText('Lieferstrasse 5');
    assert.equal(await commercialSnapshot(),before,'Contact search changed commercial records');assert.deepEqual(writes,['PATCH /api/invoices/issuer-profile']);
    await writeFile(resolve(directory,'result.json'),JSON.stringify({mode:desktop?'packaged-electron':'chromium',responsesMocked:false,checks:['optional-starter-with-no-preparatory-writes','real-profile-ack-before-catalog-navigation','exact-primary-or-contact-email-shows-review-source','no-overwrite-or-same-domain-identity-inference','real-supplier-hint-without-commercial-mutation','starter-and-contact-hints-fit-1440-and-390'],writes,commercialRecordsUnchanged:true,externalEnrichmentRequests:0,automaticLinks:0,externalDeliveries:0},null,2)+'\n');
    console.log('PASS: optional onboarding starter follows real profile acknowledgement; contact/supplier email hints preserve existing inputs and SQL records without external lookup.');
    if(signatureMode)await rehearseSignatureContactUi({page,expect,db,root,rendererOrigin,desktop,duplicatesMode,reviewMode});
    accepted=true;
  }catch(error:any){
    await page.screenshot({path:resolve(directory,'failure.png')});
    await writeFile(resolve(directory,'failure.json'),JSON.stringify({message:String(error.message).replace(/eyJ[\w.-]+/g,'[token]').slice(0,1200),site:String(error.stack).split('\n').find(line=>/rehearse-calculation-assistant\.ts:\d+/.test(line))},null,2)+'\n');
    throw error;
  }finally{
    page.off('request',watch);await page.evaluate(()=>{window.location.hash='/operations';});assert(!(await provider.auth.admin.updateUserById(sub,{app_metadata:{organization_id:'company-a',role:'MANAGER'}})).error);await db.user.update({where:{id:user.id},data:{role:'MANAGER'}});if(accepted){await relogin();await page.goto(`${rendererOrigin}/#/operations`);}
  }
}

async function rehearseSignatureContactUi({page,expect,db,root,rendererOrigin,desktop,duplicatesMode=false,reviewMode=false}:any){
  const directory=resolve(root,reviewMode?'tmp/contact-review-signature-baseline-2026-11-01':duplicatesMode?'tmp/contact-duplicates-signature-baseline-2026-11-01':'tmp/contact-signature-2026-10-30',desktop?'desktop':'browser');await mkdir(directory,{recursive:true});
  const snapshot=async()=>({partners:await db.businessPartner.findMany({orderBy:{id:'asc'},include:{addresses:{orderBy:{id:'asc'}},contacts:{orderBy:{id:'asc'}}}}),suppliers:await db.supplier.findMany({orderBy:{id:'asc'}}),quotes:await db.quote.findMany({orderBy:{id:'asc'}})});
  const before=await snapshot(),writes:string[]=[],payloads:any[]=[];
  const watch=(req:any)=>{const url=new URL(req.url());if(url.pathname.startsWith('/api/')&&!['GET','HEAD','OPTIONS'].includes(req.method())){writes.push(req.method()+' '+url.pathname);payloads.push(req.postDataJSON());}};page.on('request',watch);
  const signature=['Signatur Labor GmbH','Werkstraße 7','12345 Berlin','Deutschland','neu@signature-lab.test','Tel: +49 30 123456','Ansprechpartner: Anna Muster','IBAN: DE02120300000000202051'].join('\n');
  const open=async(text:string)=>{await page.getByText('Neue Kontaktdaten aus einer Signatur vorbereiten',{exact:true}).click();await page.getByLabel('E-Mail-Signatur als Text',{exact:true}).fill(text);await page.getByRole('button',{name:'Signatur prüfen',exact:true}).click();};
  const adopt=async()=>{await page.getByLabel('Angaben aus der Signatur geprüft',{exact:true}).check();await page.getByRole('button',{name:'Auswahl in den Entwurf übernehmen',exact:true}).click();};
  const capture=async(field:string,prefix:string)=>{for(const width of [1440,390]){await page.setViewportSize({width,height:1000});const card=page.getByLabel(`Vorschlag für ${field}`,{exact:true}).locator('../..');await expect.poll(async()=>card.evaluate((node:HTMLElement)=>{const b=node.getBoundingClientRect();return b.x>=-1&&b.right<=document.documentElement.clientWidth+1&&node.scrollWidth<=node.clientWidth+1;})).toBe(true);await card.screenshot({path:resolve(directory,`${prefix}-${width}.png`)});}await page.setViewportSize({width:1440,height:1100});};
  try{
    // Existing supplier management dialog is open; matching a contact did not populate the creation form.
    await page.getByLabel('Telefon (optional)',{exact:true}).fill('+49 30 765432');await open(signature);
    await expect(page.getByLabel('Vorschlag für Telefon',{exact:true})).toBeDisabled();await expect(page.getByLabel('Land für diese Anschrift',{exact:true})).toHaveValue('DE');await expect(page.getByRole('button',{name:'Auswahl in den Entwurf übernehmen',exact:true})).toBeDisabled();
    await page.getByLabel('Angaben aus der Signatur geprüft',{exact:true}).check();await page.getByLabel('Telefon (optional)',{exact:true}).fill('+49 30 765432-9');await expect(page.getByLabel('Angaben aus der Signatur geprüft',{exact:true})).not.toBeChecked();
    const address=page.getByLabel('Vorschlag für Anschrift',{exact:true}).locator('../..');await address.getByText(/Fundstelle · Zeile/).click();await expect(address).toContainText('Werkstraße 7');await capture('Anschrift','supplier-address');assert.equal(writes.length,0);await adopt();
    await expect(page.getByLabel('Telefon (optional)',{exact:true})).toHaveValue('+49 30 765432-9');await expect(page.getByLabel('Anschrift (optional)',{exact:true})).toHaveValue('Werkstraße 7\n12345 Berlin\nDE');assert.equal(writes.length,0);
    await page.getByLabel('Lieferantennummer',{exact:true}).fill('S-SIGNATURE-LAB');const supplierSaved=page.waitForResponse((res:any)=>new URL(res.url()).pathname==='/api/procurement/suppliers'&&res.request().method()==='POST');void supplierSaved.catch(()=>undefined);await page.getByRole('button',{name:'Lieferant zentral anlegen',exact:true}).click();assert.equal((await supplierSaved).status(),201);
    const suppliers=await db.supplier.findMany({where:{organizationId:'company-a',code:'S-SIGNATURE-LAB'}});assert.equal(suppliers.length,1);const supplier=suppliers[0];assert.equal(supplier.name,'Signatur Labor GmbH');assert.equal(supplier.email,'neu@signature-lab.test');assert.equal(supplier.phone,'+49 30 765432-9');assert.equal(supplier.address,'Werkstraße 7\n12345 Berlin\nDE');assert.equal(supplier.contactPerson,'Anna Muster');
    await page.goto(`${rendererOrigin}/#/customers`);await page.getByRole('button',{name:'Kunden verwalten',exact:true}).click();await open('Firma: Zweiter Signatur Kunde GmbH\nKundenstraße 4\n54321 Kassel\nDeutschland\nkunde@signature-lab.test\nservice@signature-lab.test\nwww.signature-lab.test');
    await expect(page.getByLabel('Vorschlag für E-Mail',{exact:true})).toHaveValue('');await page.getByLabel('Vorschlag für E-Mail',{exact:true}).selectOption('0');await expect(page.getByLabel('Angaben aus der Signatur geprüft',{exact:true})).not.toBeChecked();await capture('E-Mail','customer-email');assert.equal(writes.length,1);await adopt();
    await page.getByLabel('Partnernummer',{exact:true}).fill('K-SIGNATURE-LAB');const customerSaved=page.waitForResponse((res:any)=>new URL(res.url()).pathname==='/api/procurement/business-partners'&&res.request().method()==='POST');void customerSaved.catch(()=>undefined);await page.getByRole('button',{name:'Geschäftspartner anlegen',exact:true}).click();assert.equal((await customerSaved).status(),201);
    const customers=await db.businessPartner.findMany({where:{organizationId:'company-a',number:'K-SIGNATURE-LAB'},include:{addresses:true,contacts:true}});assert.equal(customers.length,1);const customer=customers[0];assert.equal(customer.legalName,'Zweiter Signatur Kunde GmbH');assert.equal(customer.email,'kunde@signature-lab.test');assert.equal(customer.website,'www.signature-lab.test');assert.equal(customer.taxNumber,null);assert.equal(customer.vatId,null);assert.equal(customer.addresses.length,1);assert.equal(customer.addresses[0].street,'Kundenstraße 4');assert.equal(customer.addresses[0].postalCode,'54321');assert.equal(customer.addresses[0].city,'Kassel');assert.equal(customer.addresses[0].countryCode,'DE');
    const newPartners=[customer.id,...(supplier.businessPartnerId?[supplier.businessPartnerId]:[])];for(const id of newPartners)assert(!before.partners.some((entry:any)=>entry.id===id));const after=await snapshot();after.partners=after.partners.filter((entry:any)=>!newPartners.includes(entry.id));after.suppliers=after.suppliers.filter((entry:any)=>entry.id!==supplier.id);assert.deepEqual(after,before,'Signature adoption changed an existing commercial record');
    assert.deepEqual(writes,['POST /api/procurement/suppliers','POST /api/procurement/business-partners']);assert(!/DE021203|signature|source|reviewed|Fundstelle/.test(JSON.stringify(payloads).replace(/signature-lab/gi,'contact-lab')),'Source/review/bank fields escaped into the commercial payload');assert.equal(await db.quoteDispatch.count(),0);
    await writeFile(resolve(directory,'result.json'),JSON.stringify({mode:desktop?'packaged-electron':'chromium',responsesMocked:false,checks:['source-backed-preview-and-explicit-review','no-automatic-business-write-from-parse-or-adoption','existing-field-preserved-and-address-block-kept-multiline','ambiguous-email-requires-choice','one-supplier-and-one-customer-created-through-real-API-with-existing-records-unchanged','1440-and-390-preview-fields-fit-visible-page'],writes,suppliersCreated:1,customersCreated:1,existingRecordsUnchanged:true,sourceAndReviewStored:false,bankOrTaxDataImported:false,externalEnrichmentRequests:0,externalDeliveries:0},null,2)+'\n');
    console.log('PASS: reviewed signature preview creates exactly one local test supplier and customer; existing data, private source and bank/tax boundaries preserved.');
    await page.goto(`${rendererOrigin}/#/operations`);
    if(duplicatesMode){page.off('request',watch);await rehearseContactDuplicatesUi({page,expect,db,root,rendererOrigin,desktop,reviewMode});}
  }catch(error:any){await page.screenshot({path:resolve(directory,'failure.png')});await writeFile(resolve(directory,'failure.json'),JSON.stringify({message:String(error.message).replace(/eyJ[\w.-]+/g,'[token]').slice(0,1600),site:String(error.stack).split('\n').find(line=>/rehearse-calculation-assistant\.ts:\d+/.test(line))},null,2)+'\n');await page.evaluate(()=>{window.location.hash='/dashboard';});throw error;}
  finally{page.off('request',watch);}
}

async function rehearseContactDuplicatesUi({page,expect,db,root,rendererOrigin,desktop,reviewMode=false}:any){
  const [database]=await db.$queryRawUnsafe('SELECT current_database() AS name');assert.match(database.name,/^auth_gateway_test_[a-f0-9]{32}$/);
  const directory=resolve(root,reviewMode?'tmp/contact-review-duplicates-baseline-2026-11-01':'tmp/contact-duplicates-2026-11-01',desktop?'desktop':'browser');await mkdir(directory,{recursive:true});
  const supplier=await db.supplier.findFirstOrThrow({where:{organizationId:'company-a',code:'S-SIGNATURE-LAB'}});assert.equal(supplier.email,'neu@signature-lab.test');
  // Only the synthetic supplier created by the immediately preceding signature scenario is changed.
  await db.supplier.update({where:{id:supplier.id},data:{status:'BLOCKED'}});
  const snapshot=async()=>({partners:await db.businessPartner.findMany({orderBy:{id:'asc'},include:{addresses:{orderBy:{id:'asc'}},contacts:{orderBy:{id:'asc'}}}}),suppliers:await db.supplier.findMany({orderBy:{id:'asc'}}),quotes:await db.quote.findMany({orderBy:{id:'asc'}})});
  const before=await snapshot(),writes:string[]=[],payloads:any[]=[];
  const watch=(req:any)=>{const url=new URL(req.url());if(url.pathname.startsWith('/api/')&&!['GET','HEAD','OPTIONS'].includes(req.method())){writes.push(req.method()+' '+url.pathname);payloads.push(req.postDataJSON());}};page.on('request',watch);
  try{
    await page.goto(`${rendererOrigin}/#/customers`);await page.getByRole('button',{name:'Kunden verwalten',exact:true}).click();await page.getByLabel('Partnernummer',{exact:true}).fill('K-DUPLICATE-LAB');
    await page.getByText('Neue Kontaktdaten aus einer Signatur vorbereiten',{exact:true}).click();await page.getByLabel('E-Mail-Signatur als Text',{exact:true}).fill('Signatur Labor GmbH\nWerkstraße 7\n12345 Berlin\nDeutschland\nneu@signature-lab.test');await page.getByRole('button',{name:'Signatur prüfen',exact:true}).click();await page.getByLabel('Angaben aus der Signatur geprüft',{exact:true}).check();await page.getByRole('button',{name:'Auswahl in den Entwurf übernehmen',exact:true}).click();
    const region=page.getByRole('group',{name:'Vorhandene Kontakte vor Neuanlage prüfen',exact:true}),approval=page.getByLabel('Vorhandene Kontakthinweise geprüft und neue Anlage bestätigen',{exact:true}),save=page.getByRole('button',{name:'Geschäftspartner anlegen',exact:true});
    const match=region.getByRole('article',{name:'Möglicher vorhandener Kontakt S-SIGNATURE-LAB · Einkauf',exact:true});await expect(match).toContainText('Gesperrt');await expect(match).toContainText('Gleiche E-Mail');await expect(match).toContainText('Gleicher Firmenname und gleiche Anschrift');await expect(approval).not.toBeChecked();await expect(save).toBeDisabled();
    await page.getByLabel('Firmen-E-Mail (optional)',{exact:true}).press('Enter');assert.equal(writes.length,0);assert.deepEqual(await snapshot(),before,'Blocked duplicate attempt changed SQL records');
    await approval.check();await expect(save).toBeEnabled();await page.getByLabel('Telefon (optional)',{exact:true}).fill('+49 30 123456');await expect(approval).not.toBeChecked();await expect(save).toBeDisabled();
    for(const width of [1440,390]){await page.setViewportSize({width,height:1000});for(const [node,prefix] of [[match,'match'],[approval.locator('..'),'approval']] as const){await expect.poll(async()=>node.evaluate((element:HTMLElement)=>{const b=element.getBoundingClientRect();return b.x>=-1&&b.right<=document.documentElement.clientWidth+1&&element.scrollWidth<=element.clientWidth+1;})).toBe(true);await node.screenshot({path:resolve(directory,`${prefix}-${width}.png`)});}}
    await page.setViewportSize({width:1440,height:1100});await page.getByLabel('Rechtlicher Firmenname',{exact:true}).fill('Bewusst neuer Kundenkontakt GmbH');await expect(approval).not.toBeChecked();await expect(match).toContainText('Gleiche E-Mail');await expect(match).not.toContainText('Gleicher Firmenname und gleiche Anschrift');
    assert.equal(writes.length,0);await approval.check();const saved=page.waitForResponse((res:any)=>new URL(res.url()).pathname==='/api/procurement/business-partners'&&res.request().method()==='POST');void saved.catch(()=>undefined);await save.click();assert.equal((await saved).status(),201);
    const records=await db.businessPartner.findMany({where:{organizationId:'company-a',number:'K-DUPLICATE-LAB'}});assert.equal(records.length,1);const created=records[0];assert.equal(created.legalName,'Bewusst neuer Kundenkontakt GmbH');assert.equal(created.email,'neu@signature-lab.test');assert(!before.partners.some((entry:any)=>entry.id===created.id));const after=await snapshot();after.partners=after.partners.filter((entry:any)=>entry.id!==created.id);assert.deepEqual(after,before,'Acknowledged new contact changed an existing record or link');
    const hasReviewKey=(value:any):boolean=>Array.isArray(value)?value.some(hasReviewKey):value&&typeof value==='object'?Object.entries(value).some(([key,nested])=>/duplicate|duplicateConfirmed|duplicateHints/i.test(key)||hasReviewKey(nested)):false;
    assert.deepEqual(writes,['POST /api/procurement/business-partners']);assert(!payloads.some(hasReviewKey),'Duplicate review metadata entered the API payload');assert.equal((await db.supplier.findUniqueOrThrow({where:{id:supplier.id}})).status,'BLOCKED');assert.equal(await db.quoteDispatch.count(),0);
    await writeFile(resolve(directory,'result.json'),JSON.stringify({mode:desktop?'packaged-electron':'chromium',responsesMocked:false,checks:['signature-adoption-detects-existing-cross-kind-contact','blocked-status-email-and-name-address-evidence-visible','no-creation-before-explicit-duplicate-review','form-edits-invalidate-duplicate-approval','only-one-deliberate-new-contact-with-existing-records-and-links-unchanged','1440-and-390-review-controls-fit-visible-page'],writes,customersCreated:1,existingRecordsUnchanged:true,blockedSupplierRemainsBlocked:true,automaticLinks:0,externalDeliveries:0,serverWideDuplicateUniquenessImplemented:false},null,2)+'\n');
    console.log('PASS: possible duplicate contact is reviewed before creation; edits reset approval, one deliberate new contact saves and existing records/blocked status remain unchanged.');await page.goto(`${rendererOrigin}/#/operations`);
    if(reviewMode){page.off('request',watch);await rehearseContactReviewUi({page,expect,db,root,rendererOrigin,desktop});}
  }catch(error:any){await page.screenshot({path:resolve(directory,'failure.png')});await writeFile(resolve(directory,'failure.json'),JSON.stringify({message:String(error.message).replace(/eyJ[\w.-]+/g,'[token]').slice(0,1600),site:String(error.stack).split('\n').find(line=>/rehearse-calculation-assistant\.ts:\d+/.test(line))},null,2)+'\n');await page.evaluate(()=>{window.location.hash='/dashboard';});throw error;}
  finally{page.off('request',watch);}
}

async function rehearseContactReviewUi({page,expect,db,root,rendererOrigin,desktop}:any){
  const [database]=await db.$queryRawUnsafe('SELECT current_database() AS name');assert.match(database.name,/^auth_gateway_test_[a-f0-9]{32}$/);
  const directory=resolve(root,'tmp/contact-review-2026-11-01',desktop?'desktop':'browser');await mkdir(directory,{recursive:true});
  await db.businessPartner.findUniqueOrThrow({where:{organizationId_id:{organizationId:'company-a',id:'calc-customer-a'}}});
  // Add facts only to the original synthetic calculation customer, before the read-only snapshot.
  await db.businessPartnerContact.create({data:{organizationId:'company-a',businessPartnerId:'calc-customer-a',firstName:'Paul',lastName:'Pruefung',role:'Werkstatt',email:'paul@contact-lab.test',phone:'+49 30 222222'}});
  await db.businessPartnerAddress.create({data:{organizationId:'company-a',businessPartnerId:'calc-customer-a',type:'DELIVERY',label:'Baustelle',street:'Baustellenstraße 14',postalCode:'54321',city:'Kassel',countryCode:'DE'}});
  const snapshot=async()=>JSON.stringify({partners:await db.businessPartner.findMany({orderBy:{id:'asc'},include:{addresses:{orderBy:{id:'asc'}},contacts:{orderBy:{id:'asc'}}}}),suppliers:await db.supplier.findMany({orderBy:{id:'asc'}}),quotes:await db.quote.findMany({orderBy:{id:'asc'}})});
  const before=await snapshot(),writes:string[]=[];const watch=(req:any)=>{const url=new URL(req.url());if(url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/api/auth/')&&!['GET','HEAD','OPTIONS'].includes(req.method()))writes.push(req.method()+' '+url.pathname);};page.on('request',watch);
  const raw='Firma: Neuer Kunde aus Signatur GmbH\nWerkstraße 7\n12345 Berlin\nDeutschland\noffice@contact-lab.test\nTel: +49 30 123456';
  let browserDiscardDismissed=false;
  try{
    await page.goto(`${rendererOrigin}/#/customers`);await page.getByRole('button',{name:'Kunden verwalten',exact:true}).click();await page.getByLabel('Partnernummer',{exact:true}).fill('K-REVIEW-UNSAVED');await page.getByText('Neue Kontaktdaten aus einer Signatur vorbereiten',{exact:true}).click();await page.getByLabel('E-Mail-Signatur als Text',{exact:true}).fill(raw);await page.getByRole('button',{name:'Signatur prüfen',exact:true}).click();await page.getByLabel('Angaben aus der Signatur geprüft',{exact:true}).check();await page.getByRole('button',{name:'Auswahl in den Entwurf übernehmen',exact:true}).click();
    const duplicateApproval=page.getByLabel('Vorhandene Kontakthinweise geprüft und neue Anlage bestätigen',{exact:true});await duplicateApproval.check();await page.getByRole('button',{name:'Vorhandenen Kontakt K-CALC prüfen · Geschäftspartner',exact:true}).click();
    const review=page.getByRole('region',{name:'Gespeicherten Kontakt prüfen',exact:true});await expect(review).toBeVisible();await expect(review).toContainText('Pruefstrasse 8');await expect(review).toContainText('Baustellenstraße 14');await expect(review).toContainText('Anna Muster');await expect(review).toContainText('Paul Pruefung');assert.equal(await review.locator('input,textarea,select').count(),0);await expect(page.getByRole('button',{name:'Geschäftspartner anlegen',exact:true})).toHaveCount(0);
    const dialog=page.getByRole('dialog'),grid=review.getByRole('region',{name:'Gespeicherte Anschriften',exact:true}).locator('div.grid').first();
    const resize=async(width:number,height:number)=>{const box=await dialog.boundingBox(),grip=await dialog.locator('span.cursor-nwse-resize').last().boundingBox();assert(box&&grip);await page.mouse.move(grip.x+5,grip.y+5);await page.mouse.down();await page.mouse.move(grip.x+5+width-box.width,grip.y+5+height-box.height);await page.mouse.up();await expect.poll(async()=>Math.round((await dialog.boundingBox())!.width)).toBe(width);};
    await page.setViewportSize({width:1440,height:1100});for(const [width,columns] of [[520,1],[760,2]]){await resize(width,750);await expect.poll(async()=>grid.evaluate((node:HTMLElement)=>getComputedStyle(node).gridTemplateColumns.split(/\s+/).length)).toBe(columns);await expect.poll(async()=>review.evaluate((node:HTMLElement)=>node.scrollWidth<=node.clientWidth+1)).toBe(true);await review.getByRole('region',{name:'Gespeicherte Anschriften',exact:true}).screenshot({path:resolve(directory,`window-${width}.png`)});}
    await dialog.getByRole('button',{name:'Fenster maximieren',exact:true}).click();await expect.poll(async()=>(await dialog.boundingBox())!.width).toBeGreaterThan(1000);await expect.poll(async()=>Math.round((await dialog.boundingBox())!.height)).toBe(page.viewportSize().height);await dialog.getByRole('button',{name:'Fenster wiederherstellen',exact:true}).click();await expect.poll(async()=>Math.round((await dialog.boundingBox())!.width)).toBe(760);
    await dialog.getByRole('button',{name:'Fenster minimieren',exact:true}).click();await expect.poll(async()=>(await dialog.boundingBox())!.height).toBeLessThan(100);await dialog.getByRole('button',{name:'Fenster wiederherstellen',exact:true}).click();await expect.poll(async()=>Math.round((await dialog.boundingBox())!.height)).toBe(750);
    await page.setViewportSize({width:390,height:1000});await expect.poll(async()=>review.evaluate((node:HTMLElement)=>{const b=node.getBoundingClientRect();return b.x>=-1&&b.right<=document.documentElement.clientWidth+1&&node.scrollWidth<=node.clientWidth+1;})).toBe(true);await review.getByRole('region',{name:'Gespeicherte Anschriften',exact:true}).screenshot({path:resolve(directory,'phone-addresses.png')});await review.getByRole('region',{name:'Gespeicherte Ansprechpartner',exact:true}).screenshot({path:resolve(directory,'phone-contacts.png')});
    await page.setViewportSize({width:1440,height:1100});await resize(760,900);await page.getByRole('button',{name:'Zum begonnenen Formular zurück',exact:true}).click();await expect(page.getByLabel('Rechtlicher Firmenname',{exact:true})).toHaveValue('Neuer Kunde aus Signatur GmbH');await expect(page.getByLabel('Partnernummer',{exact:true})).toHaveValue('K-REVIEW-UNSAVED');await expect(page.getByLabel('Rechnungsadresse: Straße und Hausnummer',{exact:true})).toHaveValue('Werkstraße 7');await expect(page.getByLabel('E-Mail-Signatur als Text',{exact:true})).toHaveValue(raw);await expect(duplicateApproval).not.toBeChecked();await expect(page.getByLabel('Vorschlag für E-Mail',{exact:true})).toHaveValue('0');
    if(!desktop){const prompt=page.waitForEvent('dialog',{timeout:5000});void prompt.catch(()=>undefined);const click=page.getByRole('button',{name:'Bearbeiten K-CALC',exact:true}).click();void click.catch(()=>undefined);const confirmation=await prompt;assert.equal(confirmation.type(),'confirm');assert.match(confirmation.message(),/Neuanlage/);await confirmation.dismiss();await click;browserDiscardDismissed=true;await expect(page.getByLabel('Rechtlicher Firmenname',{exact:true})).toHaveValue('Neuer Kunde aus Signatur GmbH');await expect(page.getByLabel('E-Mail-Signatur als Text',{exact:true})).toHaveValue(raw);}
    assert.equal(writes.length,0);assert.equal(await snapshot(),before,'Contact inspection changed stored commercial data');assert.equal(await db.quoteDispatch.count(),0);
    await writeFile(resolve(directory,'result.json'),JSON.stringify({mode:desktop?'packaged-electron':'chromium',responsesMocked:false,checks:['stored-facts-and-all-addresses-contacts-visible-read-only','view-and-return-preserve-new-fields-and-source-preview','view-does-not-approve-duplicate-creation','actual-dialog-resize-reflows-addresses-at-fixed-desktop-viewport','390-pixel-review-fits-visible-page','zero-business-writes-and-stored-records-unchanged'],writes,existingRecordsUnchanged:true,formAndSourcePreserved:true,browserDiscardDismissed,nativeDiscardPromptPhysicalAccepted:false,resizeMaximizeMinimizeRestoreAccepted:true,dialogWidthColumns:[{width:520,columns:1},{width:760,columns:2}],externalDeliveries:0},null,2)+'\n');
    console.log('PASS: contact review preserves the unsaved form/signature, shows saved addresses/contacts, reflows when its own window resizes and performs no business write.');
    await page.evaluate(()=>{window.location.hash='/dashboard';});await expect(page.getByLabel('E-Mail-Signatur als Text',{exact:true})).toHaveCount(0);await page.goto(`${rendererOrigin}/#/operations`);
  }catch(error:any){await page.screenshot({path:resolve(directory,'failure.png')});await writeFile(resolve(directory,'failure.json'),JSON.stringify({message:String(error.message).replace(/eyJ[\w.-]+/g,'[token]').slice(0,1600),site:String(error.stack).split('\n').find(line=>/rehearse-calculation-assistant\.ts:\d+/.test(line))},null,2)+'\n');await page.evaluate(()=>{window.location.hash='/dashboard';});throw error;}
  finally{page.off('request',watch);}
}

/** Real page, real Radix menu and local API; no mail, conversion or approval writes. */
async function rehearseQuoteOverviewUi({ page, expect, db, root, desktop }: any) {
  const [database] = await db.$queryRawUnsafe('SELECT current_database() AS name'); assert.match(database.name, /^auth_gateway_test_[a-f0-9]{32}$/);
  const images = resolve(root, 'tmp/quote-overview-ui', desktop ? 'desktop' : 'browser'); await mkdir(images, { recursive: true });
  const snapshot = async () => JSON.stringify({ quotes: await db.quote.findMany({ orderBy: { id: 'asc' }, include: { items: { orderBy: { id: 'asc' } } } }), dispatches: await db.quoteDispatch.count(), projects: await db.project.count() });
  const before = await snapshot();
  const mutations: string[] = [];
  const watch = (request: any) => { if (request.url().includes('/api/quotes') && !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) mutations.push(request.method()); };
  page.on('request', watch);
  try {
    const list = page.getByRole('region', { name: 'Angebotsliste', exact: true });
    const accepted = list.getByRole('article', { name: 'Angebot ANG-CALC-A', exact: true });
    await expect(accepted).toBeVisible({ timeout: 20000 });
    await expect(list.getByRole('article')).toHaveCount(4);
    await expect(list.getByText('ANG-CALC-B', { exact: true })).toHaveCount(0);
    await expect(accepted.getByRole('button', { name: 'Bearbeiten', exact: true })).toBeDisabled();
    const actionGroup = accepted.getByRole('group', { name: 'Aktionen für ANG-CALC-A', exact: true });
    await expect(actionGroup.getByRole('button')).toHaveCount(3);
    await expect(accepted.getByRole('button', { name: 'Auftragsbestätigung', exact: true })).toHaveCount(0);
    const details = accepted.locator('details'); const summary = accepted.getByText('Kontakt und Belegdetails', { exact: true });
    await expect(details).not.toHaveAttribute('open', '');
    const search = page.getByRole('textbox', { name: 'Angebote durchsuchen', exact: true });
    await search.fill('ANG-CALC-A'); await expect(list.getByRole('article')).toHaveCount(1);
    await search.fill('KEIN-TREFFER-IM-LOKALEN-LABOR'); await expect(list.getByText('Keine passenden Angebote', { exact: true })).toBeVisible();
    await search.fill(''); await expect(list.getByRole('article')).toHaveCount(4);
    const selection = accepted.getByRole('checkbox', { name: 'Angebot ANG-CALC-A auswählen', exact: true });
    await selection.check(); await expect(page.getByRole('button', { name: 'Auswahl bearbeiten (1)', exact: true })).toBeVisible();
    await selection.uncheck(); await expect(page.getByRole('button', { name: 'Auswahl bearbeiten (1)', exact: true })).toHaveCount(0);
    for (const width of [1440, 900, 540, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert(await list.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), `Quote list overflows at ${width}px`);
      assert(await accepted.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), `Quote card overflows at ${width}px`);
      assert(await selection.evaluate((node: HTMLElement) => { const box = node.getBoundingClientRect(); const hit = node.closest('label')?.getBoundingClientRect(); return box.width <= 26 && box.height <= 26 && hit && hit.width >= 43 && hit.height >= 43; }), `Quote selection is not compact with a separate touch target at ${width}px`);
      assert(await actionGroup.evaluate((node: HTMLElement) => {
        const bounds = node.getBoundingClientRect();
        return Array.from(node.querySelectorAll('button')).every(button => { const box = button.getBoundingClientRect(); return box.left >= bounds.left - 1 && box.right <= bounds.right + 1 && box.height >= 43; });
      }), `Quote actions clipped or too small at ${width}px`);
      await accepted.screenshot({ path: resolve(images, `card-${width}.png`) });
      await summary.focus(); await summary.press('Enter'); await expect(details).toHaveAttribute('open', '');
      await expect(accepted.getByText('Ansprechpartner', { exact: true })).toBeVisible();
      await accepted.screenshot({ path: resolve(images, `details-${width}.png`) });
      await summary.press('Space'); await expect(details).not.toHaveAttribute('open', '');
      const trigger = accepted.getByRole('button', { name: 'Weitere Aktionen für ANG-CALC-A', exact: true });
      await trigger.focus(); await trigger.press('Enter');
      const menu = page.getByRole('menu'); await expect(menu).toBeVisible();
      for (const name of ['Versenden', 'Versandstatus', 'Auftragsbestätigung', 'In Projekt umwandeln']) await expect(menu.getByRole('menuitem', { name, exact: true })).toBeVisible();
      const bounds = await menu.boundingBox(); assert(bounds && bounds.x >= -1 && bounds.y >= -1 && bounds.x + bounds.width <= width + 1 && bounds.y + bounds.height <= 901, `Quote menu outside viewport at ${width}px`);
      await menu.screenshot({ path: resolve(images, `menu-${width}.png`) });
      await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0); await expect(trigger).toBeFocused();
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await accepted.getByRole('button', { name: 'Weitere Aktionen für ANG-CALC-A', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Versenden', exact: true }).click();
    const send = page.getByRole('dialog'); await expect(send.getByRole('button', { name: 'Verbindlich versenden', exact: true })).toBeVisible();
    await send.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(send).toHaveCount(0);
    const draft = list.getByRole('article', { name: 'Angebot ANG-CALC-DRAFT', exact: true });
    await draft.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
    const edit = page.getByRole('dialog'); await expect(edit.getByRole('heading', { name: 'ANG-CALC-DRAFT – Entwurf bearbeiten', exact: true })).toBeVisible();
    await edit.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await expect(edit).toHaveCount(0);
    assert.deepEqual(mutations, [], 'Overview reading or preparation unexpectedly wrote a quote');
    assert.equal(await snapshot(), before, 'Overview changed quotes, dispatches or projects');
    console.log('PASS: real quote overview has three direct actions, collapsed contacts, search/empty result and selection; real menu keyboard/Escape/focus and bounds at 1440/900/540/390/320px; edit/send preparation only, no quote/project/dispatch writes.');
  } finally { page.off('request', watch); }
}
