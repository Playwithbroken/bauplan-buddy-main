// Only invoked after the local auth harness creates its fresh loopback database.
// Real provider, gateway and handlers. Never read hosted credentials or send mail.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

export async function preparePersonalProjectLabor({ db, base, provider, publicAuth, users, managerToken }: any) {
  let activeManagerToken = managerToken;
  const manager = await db.user.findFirstOrThrow({ where: { organizationId: 'company-a', role: 'MANAGER' } });
  await db.user.update({ where: { id: manager.id }, data: { firstName: 'Labor', lastName: 'Leitung' } });
  const actors: any[] = [];
  for (const [name, organizationId] of [['Monteur A', 'company-a'], ['Monteur B', 'company-a'], ['Fremdfirma', 'company-b']]) {
    const email = `personal-labor-${randomUUID()}@example.test`, password = `Test-${randomUUID()}!`;
    const created = await provider.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { organization_id: organizationId, role: 'USER' } });
    assert(!created.error && created.data.user); users.push(created.data.user.id);
    const employee = await db.user.create({ data: { email, supabaseId: created.data.user.id, firstName: 'Labor', lastName: name, organizationId, role: 'USER', status: 'ACTIVE' } });
    const login = await publicAuth.auth.signInWithPassword({ email, password }); assert(!login.error && login.data.session);
    actors.push({ email, password, employeeId: employee.id, token: login.data.session.access_token });
  }
  for (const organizationId of ['company-a', 'company-b']) {
    await db.organization.update({ where: { id: organizationId }, data: { onboardingCompletedAt: new Date(), street: 'Laborweg 1', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'LAB-ONLY' } });
    await db.businessPartner.create({ data: { id: `personal-customer-${organizationId}`, organizationId, number: 'K-SELF', legalName: 'Synthetic customer', roles: ['CUSTOMER'] } });
    await db.project.create({ data: { id: `personal-project-${organizationId}`, organizationId, customerId: `personal-customer-${organizationId}`, number: `SELF-${organizationId}`, name: 'Labor Eigenzeiten', budget: '98765.43', address: 'Testbaustelle 7' } });
  }
  async function request(path: string, method = 'GET', body?: unknown, token = activeManagerToken) {
    const response = await fetch(`${base}/api/projects${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json',
      'x-role': 'ADMIN', 'x-tenant-id': 'company-b', 'x-user-id': 'forged' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(30000) });
    return { status: response.status, body: await response.json() as any };
  }
  const projectId = 'personal-project-company-a';
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  assert.equal((await request(`/${projectId}/my-labor`, 'GET', undefined, actors[0].token)).body.data.canCreate, false);
  assert.equal((await request(`/${projectId}/labor`, 'POST', { workDate: today, minutes: 1, activity: 'No membership', requestKey: randomUUID() }, actors[0].token)).status, 409);
  for (const [index, actor] of actors.slice(0, 2).entries()) {
    assert.equal((await request(`/${projectId}/team/${actor.employeeId}`, 'PUT', { version: null, active: true })).status, 200);
    const task = await request(`/${projectId}/tasks`, 'POST', { title: index ? 'Nur Monteur B' : 'Eigene Montage', description: '', startDate: today, endDate: today,
      bufferDays: 0, plannedMinutes: 240, assigneeId: actor.employeeId, predecessorIds: [], calendarMode: 'CALENDAR_DAYS', requestKey: randomUUID() });
    assert.equal(task.status, 200); actor.taskId = task.body.data.taskId;
  }
  for (const path of ['', `/${projectId}`]) {
    const own = await request(path, 'GET', undefined, actors[0].token); assert.equal(own.status, 200);
    const record = path ? own.body.data : own.body.data[0];
    for (const key of ['budget', 'spent', 'invoices', 'quote', 'deliveryNotes', 'quoteId']) assert(!(key in record), key);
  }
  assert.equal((await request(`/${projectId}/my-labor`, 'GET', undefined, actors[2].token)).status, 404);
  assert.equal((await request(`/${projectId}/my-labor`, 'GET', undefined, '')).status, 401);
  assert.equal((await request(`/${projectId}/my-labor`)).status, 403);
  console.log('PASS: real local JWT personal endpoint, spoofed-header rejection, membership requirement and cost-free general project projection.');
  const authorizeManager = async (email: string, password: string) => {
    const login = await publicAuth.auth.signInWithPassword({ email, password }); assert(!login.error && login.data.session);
    activeManagerToken = login.data.session.access_token;
  };
  return { actors, projectId, today, request, authorizeManager };
}

export async function rehearsePersonalProjectLaborUi({ page, expect, db, root, rendererOrigin, fixture, managerEmail, managerPassword, desktop }: any) {
  const { actors, projectId, request } = fixture;
  const directory = resolve(root, 'tmp/personal-project-labor'); await mkdir(directory, { recursive: true });
  const prefix = desktop ? 'windows' : 'browser';
  const openProject = async () => {
    await page.goto(`${rendererOrigin}/#/projects`);
    await page.getByRole('tab', { name: 'Aufgaben', exact: true }).click();
    await page.getByLabel('Projekt für zentrale Aufgaben').selectOption(projectId);
    await expect(page.getByRole('region', { name: 'Meine Projektzeiten', exact: true })).toBeVisible();
    return page.getByRole('region', { name: 'Meine Projektzeiten', exact: true });
  };
  const logout = async () => {
    await page.goto(`${rendererOrigin}/#/dashboard`);
    await expect(page.getByText('Heute auf Ihrer Agenda', { exact: true })).toBeVisible();
    // Wait for the actual central sidebar, not the transient local-shell logout.
    await page.locator('[data-sidebar="footer"]').getByRole('button', { name: /@example\.test/ }).click();
    await page.getByRole('menuitem', { name: /Abmelden|Logout/ }).click();
    await expect(page).toHaveURL(/#\/login/);
  };
  const login = async (email: string, password: string) => {
    await page.getByLabel('E-Mail', { exact: true }).fill(email); await page.getByLabel('Passwort', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click(); await expect(page).toHaveURL(/#\/dashboard/, { timeout: 20000 });
  };
  await page.goto(`${rendererOrigin}/#/projects`); await expect(page.getByText('Gesamtbudget', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Meine Projektzeiten', exact: true })).toHaveCount(0);
  console.log('Personal UI: manager logout and employee login.');
  await logout(); await login(actors[0].email, actors[0].password);
  let panel = await openProject();
  await expect(page.getByText('Gesamtbudget', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Rechnung', exact: true })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Eigene Arbeitszeit erfassen', exact: true }).click();
  await expect(panel.getByLabel('Meine Arbeitsdauer')).toHaveValue('');
  await expect(panel.getByLabel('Meine Aufgabe').getByRole('option', { name: 'Nur Monteur B' })).toHaveCount(0);
  await panel.getByLabel('Meine Arbeitsdauer').fill('2:30'); await panel.getByLabel('Meine Tätigkeit').fill('Montage nur Monteur A');
  await panel.getByLabel('Meine Aufgabe').selectOption(actors[0].taskId);
  const projectWindow = page.getByRole('dialog');
  const controls = projectWindow.getByRole('group', { name: 'Fenstersteuerung', exact: true });
  assert.deepEqual(await controls.getByRole('button').evaluateAll((buttons: HTMLElement[]) => buttons.map(button => button.getAttribute('aria-label'))),
    ['Fenster minimieren', 'Fenster maximieren', 'Fenster schließen']);
  await expect(projectWindow.getByRole('button', { name: /Detailansicht vergroessern|Detailansicht verkleinern/ })).toHaveCount(0);
  await controls.getByRole('button', { name: 'Fenster maximieren', exact: true }).click();
  await expect.poll(async () => projectWindow.evaluate((node: HTMLElement) => Math.abs(node.getBoundingClientRect().width - window.innerWidth) < 2)).toBe(true);
  await controls.getByRole('button', { name: 'Fenster minimieren', exact: true }).click();
  await expect(panel).not.toBeVisible();
  await controls.getByRole('button', { name: 'Minimiertes Fenster wiederherstellen', exact: true }).click();
  await expect(panel).toBeVisible(); await expect(panel.getByLabel('Meine Tätigkeit')).toHaveValue('Montage nur Monteur A');
  await expect.poll(async () => projectWindow.evaluate((node: HTMLElement) => Math.abs(node.getBoundingClientRect().width - window.innerWidth) < 2)).toBe(true);
  await controls.getByRole('button', { name: 'Fenster wiederherstellen', exact: true }).click();
  console.log('Window UI: shared right-hand minimize/maximize/close, controlled maximize and minimized form restored intact.');
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const [width, columns] of [[540, 1], [900, 2]] as const) {
    console.log(`Window UI: checking project width ${width}, expected ${columns} form column(s).`);
    const box = await projectWindow.boundingBox(), grip = await projectWindow.locator('[data-resize-direction="e"]').boundingBox(); assert(box && grip);
    await page.mouse.move(grip.x + 3, grip.y + 20); await page.mouse.down();
    await page.mouse.move(grip.x + 3 + width - box.width, grip.y + 20); await page.mouse.up();
    await expect.poll(async () => Math.round((await projectWindow.boundingBox())!.width)).toBe(width);
    // Fieldsets have an anonymous layout box: Chromium can return the authored
    // repeat(...) expression instead of resolved tracks. Check actual fields.
    await expect.poll(async () => {
      const date = await panel.getByLabel('Mein Leistungsdatum', { exact: true }).boundingBox();
      const duration = await panel.getByLabel('Meine Arbeitsdauer', { exact: true }).boundingBox(); assert(date && duration);
      return columns === 1 ? Math.abs(date.x - duration.x) <= 1 && duration.y > date.y
        : duration.x > date.x + date.width && Math.abs(date.y - duration.y) <= 1;
    }).toBe(true);
    assert(await projectWindow.locator('[data-dialog-body]').evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), 'Project content overflows its independently resized window');
    await expect(panel.getByLabel('Meine Tätigkeit')).toHaveValue('Montage nur Monteur A');
    await page.screenshot({ path: resolve(directory, `${prefix}-window-${width}.png`) });
  }
  await projectWindow.getByRole('button', { name: 'Größe an Inhalt anpassen', exact: true }).click();
  console.log('Window UI: independently resized 540/900px project reflows at a fixed 1440px app width; reset retains entered work.');
  for (const width of [390, 320, 1440]) {
    console.log(`Personal UI: viewport ${width}.`);
    if (desktop && width === 1440) {
      const nativeWindow = await desktop.browserWindow(page);
      await nativeWindow.evaluate((window: any) => window.setContentSize(1440, 1000));
    }
    await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
    await panel.getByLabel('Meine Tätigkeit').scrollIntoViewIfNeeded();
    await expect.poll(async () => panel.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    const titlebar = projectWindow.locator('[data-window-titlebar]');
    await expect.poll(async () => titlebar.evaluate((node: HTMLElement) => {
      const heading = node.querySelector('h2')!.getBoundingClientRect();
      const controls = node.querySelector('[data-window-controls]')!.getBoundingClientRect();
      const bar = node.getBoundingClientRect();
      return heading.right <= controls.left + 1 && Math.abs(controls.right - bar.right) <= 1 && controls.top >= bar.top && controls.bottom <= bar.bottom;
    })).toBe(true);
    assert(await controls.getByRole('button', { name: 'Fenster schließen', exact: true }).evaluate((node: HTMLElement) => node.clientWidth >= 44 && node.clientHeight >= 44), 'Close target is too small');
    await expect(controls.getByRole('button', { name: 'Fenster maximieren', exact: true })).toHaveCount(width < 640 ? 0 : 1);
    if (width === 1440) await expect.poll(async () => page.getByRole('dialog').evaluate((node: HTMLElement) => node.getBoundingClientRect().width)).toBeGreaterThan(800);
    await page.screenshot({ path: resolve(directory, `${prefix}-${width}-entry.png`) });
  }
  if (desktop) {
    // Native Windows inspection must use the real window viewport, not CDP's
    // phone emulation (which otherwise clips the native surface at high DPI).
    // The app initially maximizes its OS window. setContentSize alone is ignored
    // in that mode; restore it before sizing the native surface.
    const nativeWindow = await desktop.browserWindow(page);
    await nativeWindow.evaluate((window: any) => {
      if (window.isMaximized()) window.unmaximize();
      window.setContentSize(1280, 800);
    });
    await expect.poll(async () => nativeWindow.evaluate((window: any) => window.getContentSize())).toEqual([1280, 800]);
    await page.setViewportSize({ width: 1280, height: 800 });
    const metrics = await page.context().newCDPSession(page);
    await metrics.send('Emulation.clearDeviceMetricsOverride'); await metrics.detach();
    const nativeSize = await nativeWindow.evaluate((window: any) => window.getContentSize());
    await expect.poll(async () => page.evaluate(() => [window.innerWidth, window.innerHeight])).toEqual(nativeSize);
    await expect.poll(async () => page.getByRole('dialog').evaluate((node: HTMLElement) => node.getBoundingClientRect().right <= window.innerWidth + 1)).toBe(true);
    await page.screenshot({ path: resolve(directory, `${prefix}-native-entry.png`) });
  }
  if (desktop && process.argv.includes('--personal-labor-visual-pause')) {
    console.log('Personal UI: run-owned Windows employee form ready for a 30-second visual inspection.');
    await new Promise(done => setTimeout(done, 30000));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  page.once('dialog', (dialog: any) => dialog.dismiss()); await panel.getByRole('button', { name: 'Eigene Erfassung schließen', exact: true }).click();
  await expect(panel.getByLabel('Meine Tätigkeit')).toHaveValue('Montage nur Monteur A');
  // Fault injection drops only the response AFTER the real handler commits.
  let committed = false;
  console.log('Personal UI: committed-response loss and own cancellation.');
  const loseConfirmation = async (route: any) => {
    if (route.request().method() !== 'POST') return route.continue();
    const response = await route.fetch(); assert.equal(response.status(), 201); committed = true; await route.abort('failed');
  };
  await page.route(`**/api/projects/${projectId}/labor`, loseConfirmation);
  try {
    await panel.getByRole('button', { name: 'Meine Zeit speichern', exact: true }).click();
    await expect(panel.getByText(/Speicherung nicht bestätigt/)).toBeVisible(); assert(committed);
    await expect(panel.getByLabel('Meine Tätigkeit')).toBeDisabled();
  } finally { await page.unroute(`**/api/projects/${projectId}/labor`, loseConfirmation); }
  await panel.getByRole('button', { name: 'Meine Zeiten aktualisieren', exact: true }).click();
  await expect(panel.getByText(/Buchung zentral nachgewiesen/)).toBeVisible();
  const rows = await db.projectLaborEntry.findMany({ where: { projectId, employeeId: actors[0].employeeId } });
  assert.equal(rows.length, 1); assert.equal(rows[0].minutes, 150); assert.equal(rows[0].taskId, actors[0].taskId);
  await panel.getByRole('button', { name: `Eigene Buchung ${rows[0].id} prüfen`, exact: true }).click();
  await panel.getByLabel('Mein Stornogrund').fill('Labor: falsche Dauer');
  await panel.getByRole('button', { name: 'Meine offene Zeit stornieren', exact: true }).click();
  await expect(panel.getByText(/Eigene offene Buchung storniert/)).toBeVisible();
  assert.equal((await db.projectLaborEntry.findUniqueOrThrow({ where: { id: rows[0].id } })).status, 'CANCELLED');
  await panel.getByRole('button', { name: 'Eigene Arbeitszeit erfassen', exact: true }).click();
  await panel.getByLabel('Meine Arbeitsdauer').fill('0:45'); await panel.getByLabel('Meine Tätigkeit').fill('Freigegebene Arbeit A');
  await panel.getByRole('button', { name: 'Meine Zeit speichern', exact: true }).click();
  await expect(panel.getByText(/Eigene Arbeitszeit zentral erfasst/)).toBeVisible();
  const pending = await db.projectLaborEntry.findFirstOrThrow({ where: { projectId, employeeId: actors[0].employeeId, status: 'PENDING' } });
  // The real manager UI logout revoked the earlier token; do not bypass auth.
  await fixture.authorizeManager(managerEmail, managerPassword);
  assert.equal((await request(`/${projectId}/labor/${pending.id}/approve`, 'POST', { expectedVersion: 1, hourlyCostRate: '35.50', currency: 'EUR' })).status, 200);
  await panel.getByRole('button', { name: 'Meine Zeiten aktualisieren', exact: true }).click();
  await expect(panel.getByText('Freigegeben', { exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: `Eigene Buchung ${pending.id} prüfen`, exact: true })).toHaveCount(0);
  assert.equal((await request(`/${projectId}/labor/${pending.id}/cancel`, 'POST', { expectedVersion: 2, reason: 'USER forbidden' }, actors[0].token)).status, 403);
  const self = await request(`/${projectId}/my-labor`, 'GET', undefined, actors[0].token); assert.equal(self.body.data.approvedMinutes, 45);
  assert(!JSON.stringify(self.body.data).match(/laborCost|hourlyCostRate|currency|createdBy|taskId/));
  await page.screenshot({ path: resolve(directory, `${prefix}-390-own-evidence.png`) });
  // Keep an unsaved scoped draft, then switch accounts through the real logout.
  await panel.getByRole('button', { name: 'Eigene Arbeitszeit erfassen', exact: true }).click();
  await panel.getByLabel('Meine Tätigkeit').fill('Privater Entwurf A');
  page.once('dialog', (dialog: any) => dialog.accept()); await panel.getByRole('button', { name: 'Eigene Erfassung schließen', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1000 }); await logout(); await login(actors[1].email, actors[1].password);
  console.log('Personal UI: second employee and scoped draft isolation.');
  panel = await openProject(); await expect(panel.getByText('Noch keine eigenen Zeitbuchungen in diesem Projekt.')).toBeVisible();
  await expect(panel.getByText('Montage nur Monteur A', { exact: true })).toHaveCount(0); await expect(panel.getByText('Freigegebene Arbeit A', { exact: true })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Eigene Arbeitszeit erfassen', exact: true }).click();
  await expect(panel.getByLabel('Meine Tätigkeit')).toHaveValue(''); await expect(panel.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).toHaveCount(0);
  await expect(panel.getByLabel('Meine Aufgabe').getByRole('option', { name: 'Eigene Montage' })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Eigene Erfassung schließen', exact: true }).click();
  await logout(); await login(actors[0].email, actors[0].password); panel = await openProject();
  await panel.getByRole('button', { name: 'Eigene Arbeitszeit erfassen', exact: true }).click();
  await panel.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }).click();
  await expect(panel.getByLabel('Meine Tätigkeit')).toHaveValue('Privater Entwurf A');
  page.once('dialog', (dialog: any) => dialog.accept()); await panel.getByRole('button', { name: 'Eigene Erfassung schließen', exact: true }).click();
  await logout(); await login(managerEmail, managerPassword);
  const finance = (await request(`/${projectId}/labor`)).body.data; assert.equal(finance.approvedLaborCost, '26.63'); assert.equal(finance.approvedMinutes, 45);
  assert.equal(await db.projectLaborEntry.count({ where: { projectId } }), 2);
  console.log(`PASS: ${prefix} real USER/manager/account-switch UI, 320/390/1440 viewports, own task privacy, close/restore, committed-response loss without duplicate, own cancellation and approval-only 26.63 EUR cost evidence. No physical-phone acceptance.`);
}
