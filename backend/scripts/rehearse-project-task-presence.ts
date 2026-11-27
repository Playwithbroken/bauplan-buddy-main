import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

export async function rehearseProjectTaskPresence({ db, base, provider, publicAuth, users, managerToken, page, expect, root, rendererOrigin, desktopMode, overviewRun = false, timelineRun = false, navigationRun = false, rangeRun = false }: any) {
  const [database] = await db.$queryRawUnsafe('SELECT current_database() AS name');
  assert.match(database.name, /^auth_gateway_test_[a-f0-9]{32}$/);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
  const directory = resolve(root, `tmp/project-task-${rangeRun ? 'timeline-range' : navigationRun ? 'timeline-navigation' : timelineRun ? 'timeline-presence' : overviewRun ? 'overview-presence' : 'presence'}-${today}`, desktopMode ? 'desktop' : 'browser');
  await mkdir(directory, { recursive: true });
  const checks: string[] = [];
  const known = await publicAuth.auth.getUser(managerToken);
  assert(!known.error && known.data.user);
  const manager = await db.user.findUniqueOrThrow({ where: { supabaseId: known.data.user.id } });
  await db.user.update({ where: { id: manager.id }, data: { firstName: 'Alex', lastName: 'Planungstest' } });
  async function makeActor(role: string, organizationId: string) {
    const email = `presence-task-${randomUUID()}@example.test`, password = `Test-${randomUUID()}!`;
    const created = await provider.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { organization_id: organizationId, role } });
    assert(!created.error && created.data.user);
    users.push(created.data.user.id);
    const user = await db.user.create({ data: {
      email, supabaseId: created.data.user.id, organizationId, role, status: 'ACTIVE', firstName: 'Mara', lastName: 'Planungstest',
    } });
    const login = await publicAuth.auth.signInWithPassword({ email, password });
    assert(!login.error && login.data.session);
    return { id: user.id, email, password, token: login.data.session.access_token };
  }
  const peer = await makeActor('MANAGER', 'company-a');
  const worker = await makeActor('USER', 'company-a');
  const foreign = await makeActor('MANAGER', 'company-b');
  await db.organization.update({ where: { id: 'company-a' }, data: {
    onboardingCompletedAt: new Date(), street: 'Laborweg 1', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'LAB-ONLY',
  } });
  const customer = await db.businessPartner.create({ data: {
    organizationId: 'company-a', number: 'K-PRESENCE', legalName: 'Planung Labor', roles: ['CUSTOMER'],
  } });
  async function makeProject(number: string) {
    return db.project.create({ data: { number, name: number, organizationId: 'company-a', customerId: customer.id } });
  }
  const project = await makeProject('PLAN-PRESENCE'), otherProject = await makeProject('PLAN-OTHER');
  const path = `/api/projects/${project.id}`;
  async function request(url: string, method = 'GET', body?: unknown, token = managerToken) {
    const reply = await fetch(base + url, {
      method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json',
        'x-user-id': 'forged', 'x-role': 'ADMIN', 'x-tenant-id': 'company-b' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(20_000),
    });
    return { status: reply.status, data: reply.status === 204 ? null : (await reply.json()).data };
  }
  assert.equal((await request(`${path}/team/${worker.id}`, 'PUT', { version: null, active: true })).status, 200);
  const title = 'Montage Labor', created = await request(`${path}/tasks`, 'POST', {
    title, description: 'Gemeinsamer Testfall', startDate: today, endDate: today, bufferDays: 2, plannedMinutes: 240,
    assigneeId: worker.id, calendarMode: 'CALENDAR_DAYS', predecessorIds: [], requestKey: randomUUID(),
  });
  assert.equal(created.status, 200);
  const dayAfterToday = (days: number) => new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
  const laterTitle = 'Späterer Einbau';
  if (rangeRun) {
    const date = dayAfterToday(45);
    assert.equal((await request(`${path}/tasks`, 'POST', {
      title: laterTitle, description: 'Zweiter Termin für den Zeitraumtest', startDate: date, endDate: date,
      bufferDays: 2, plannedMinutes: 120, assigneeId: worker.id, calendarMode: 'CALENDAR_DAYS',
      predecessorIds: [], requestKey: randomUUID(),
    })).status, 200);
  }
  const taskId = created.data.taskId, taskPath = `${path}/tasks/${taskId}`, endpoint = `${taskPath}/presence`;
  const overviewPath = `${path}/tasks/presence-overview`;
  const snapshot = async () => JSON.stringify(await db.projectTask.findUniqueOrThrow({ where: { id: taskId }, include: { changes: true } }));
  const initial = await snapshot();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    ...(overviewRun ? { serviceWorkers: 'block' as const } : {}) });
  const second = await context.newPage();
  second.setDefaultTimeout(15_000);
  const errors: string[] = [], external: string[] = [], sent: unknown[] = [];
  second.on('pageerror', error => errors.push(error.message));
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (['http:', 'https:'].includes(url.protocol) && !['localhost', '127.0.0.1'].includes(url.hostname)) {
      external.push(url.origin);
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  second.on('request', req => {
    if (new URL(req.url()).pathname.startsWith(endpoint) && ['POST', 'PATCH'].includes(req.method())) sent.push(req.postDataJSON());
  });
  let stage = 'authorization';
  try {
    const join = { sessionId: randomUUID(), mode: 'editing', activeField: 'schedule' };
    assert.equal((await request(endpoint, 'POST', join, worker.token)).status, 403);
    assert.equal((await request(endpoint, 'POST', join, foreign.token)).status, 404);
    assert.equal((await request(`/api/projects/${otherProject.id}/tasks/${taskId}/presence`, 'POST', join)).status, 404);
    assert.equal((await request(endpoint, 'POST', { ...join, activeField: 'private text' })).status, 400);
    assert.equal((await request(endpoint, 'POST', { ...join, name: 'spoofed' })).status, 400);
    const active = await request(endpoint, 'POST', join, peer.token);
    assert.equal(active.status, 200);
    if (overviewRun) {
      stage = 'overview-scopes';
      const body = { taskIds: [taskId, randomUUID()] };
      assert.equal((await request(overviewPath, 'POST', body, worker.token)).status, 403);
      assert.deepEqual((await request(overviewPath, 'POST', body, foreign.token)).data.tasks, []);
      assert.deepEqual((await request(`/api/projects/${otherProject.id}/tasks/presence-overview`, 'POST', body)).data.tasks, []);
      assert.deepEqual((await request(overviewPath, 'POST', body, peer.token)).data.tasks, []);
      assert.equal((await request(overviewPath, 'POST', { taskIds: [taskId, taskId] })).status, 400);
      assert.equal((await request(overviewPath, 'POST', { ...body, activeField: 'schedule' })).status, 400);
      const found = await request(overviewPath, 'POST', body);
      assert.equal(found.status, 200);
      assert.equal(found.data.projectId, project.id);
      assert.deepEqual(found.data.tasks.map((task: any) => task.taskId), [taskId]);
      const [editor] = found.data.tasks[0].editors;
      assert.equal(editor.name, 'Mara Planungstest');
      assert.deepEqual(Object.keys(editor).sort(), ['expiresAt', 'name', 'userId']);
      assert.equal(await db.projectTaskPresenceLease.count({ where: { taskId, actorId: manager.id } }), 0);
      await db.project.update({ where: { id: project.id }, data: { archivedAt: new Date() } });
      assert.deepEqual((await request(overviewPath, 'POST', body)).data.tasks, []);
      await db.project.update({ where: { id: project.id }, data: { archivedAt: null } });
      checks.push('overview-is-company-project-task-and-role-scoped-excludes-self-archived-and-field-data');
      stage = 'authorization';
    }
    const sessionPath = `${endpoint}/${join.sessionId}`;
    assert.equal((await request(sessionPath, 'DELETE')).status, 404);
    assert.equal((await request(sessionPath, 'PATCH', { sequence: 3, mode: 'editing', activeField: 'assignment' }, peer.token)).status, 200);
    const late = await request(sessionPath, 'PATCH', { sequence: 2, mode: 'editing', activeField: 'details' }, peer.token);
    assert.equal(late.data.lease.activeField, 'assignment');
    await assert.rejects(db.$executeRawUnsafe('UPDATE "ProjectTaskPresenceLease" SET "activeField"=$1 WHERE "id"=$2', 'private text', join.sessionId), /23514[\s\S]*ProjectTaskPresenceLease_field_check/);
    assert.equal((await request(sessionPath, 'DELETE', undefined, peer.token)).status, 204);
    assert.equal((await request(endpoint, 'POST', join, peer.token)).status, 409);
    const tombstone = randomUUID();
    assert.equal((await request(`${endpoint}/${tombstone}`, 'DELETE')).status, 204);
    assert.equal((await request(endpoint, 'POST', { ...join, sessionId: tombstone })).status, 409);
    await db.project.update({ where: { id: project.id }, data: { archivedAt: new Date() } });
    assert.equal((await request(endpoint, 'POST', { ...join, sessionId: randomUUID() })).status, 403);
    await db.project.update({ where: { id: project.id }, data: { archivedAt: null } });
    checks.push('planner-role-company-project-task-and-session-isolation', 'metadata-SQL-sequence-tombstone-and-archive-guards');

    stage = 'real-task-editors';
    async function openPlanning(target: typeof second) {
      await target.goto(`${rendererOrigin}/#/projects`);
      await target.getByRole('tab', { name: 'Aufgaben', exact: true }).click();
      await target.getByLabel('Projekt für zentrale Aufgaben', { exact: true }).selectOption(project.id);
    }
    const editTask = (target: typeof second) => target.getByRole('button', { name: `Aufgabe ${title} umplanen`, exact: true }).click();
    await openPlanning(page);
    await editTask(page);
    await second.goto(`${rendererOrigin}/#/login`);
    await second.getByLabel('E-Mail', { exact: true }).fill(peer.email);
    await second.getByLabel('Passwort', { exact: true }).fill(peer.password);
    await second.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await expect(second).toHaveURL(/#\/dashboard/, { timeout: 20_000 });
    await openPlanning(second);
    if (overviewRun) {
      stage = 'overview-mobile-recovery';
      const row = (target: typeof second) => target.getByRole('list', { name: 'Geplante Aufgaben', exact: true })
        .getByRole('listitem').filter({ hasText: title });
      const phoneRow = row(second), primaryRow = row(page);
      const timeline = (target: typeof second) => target.getByRole('region', { name: 'Aufgaben-Zeitstrahl', exact: true });
      const bar = (target: typeof second) => timeline(target).getByRole('button', { name: `Zur Aufgabe ${title}`, exact: true });
      const period = (target: typeof second) => timeline(target).getByRole('combobox', { name: 'Zeitraum im Zeitstrahl', exact: true });
      const closeForm = (target: typeof second) => target.getByRole('button', { name: 'Formular schließen', exact: true }).click();
      const projectWindow = (target: typeof second) => target.getByRole('dialog', { name: `Projekt: ${project.name}`, exact: true });
      const menu = (target: typeof second) => projectWindow(target).getByRole('tablist', { name: 'Projektbereiche', exact: true });
      const checkJumpTarget = async (target: typeof second) => {
        const heading = row(target).getByRole('heading', { name: title, exact: true });
        await expect(heading).toBeFocused();
        await expect(heading).toBeInViewport({ ratio: 1 });
        assert(await heading.evaluate(el => {
          const viewport = el.closest('[data-dialog-body]');
          const bounds = viewport?.getBoundingClientRect();
          const headingBounds = el.getBoundingClientRect();
          return !!bounds && headingBounds.top >= bounds.top && headingBounds.bottom <= bounds.bottom;
        }), 'The focused card heading must be visible below the project menu');
      };
      await expect(phoneRow).toContainText('Alex Planungstest bearbeitet die Planung', { timeout: 15_000 });
      assert(await phoneRow.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      const markerHeight = await phoneRow.getByText('Alex Planungstest', { exact: true })
        .evaluate(el => el.closest('p')?.getBoundingClientRect().height ?? Infinity);
      assert(markerHeight < 56, 'The editor hint must fit in two readable lines on a phone');
      if (timelineRun) {
        if (rangeRun) {
          stage = 'timeline-date-range';
          const later = timeline(second).getByRole('button', { name: `Zur Aufgabe ${laterTitle}`, exact: true });
          await expect(later).toBeVisible();
          await period(second).selectOption('30');
          const startDate = timeline(second).getByLabel('Startdatum im Zeitstrahl', { exact: true });
          await expect(startDate).toHaveValue(today);
          await expect(later).toHaveCount(0);
          await expect(second.getByRole('heading', { name: laterTitle, exact: true })).toBeVisible();
          await startDate.fill(dayAfterToday(2));
          await expect(bar(second).locator('span.border-dashed')).toHaveCount(1);
          await expect(bar(second).locator('span.bg-primary')).toHaveCount(0);
          await startDate.fill(dayAfterToday(60));
          await expect(timeline(second).getByText(/keine Aufgaben oder Pufferzeiten/)).toBeVisible();
          await startDate.fill(today);
          await period(second).selectOption('90');
          await expect(later).toBeVisible();
          await period(second).selectOption('30');
          await expect(later).toHaveCount(0);
          checks.push('timeline-range-keeps-buffer-only-rows-lets-users-recover-from-empty-range-and-leaves-task-list-intact');
          stage = 'overview-mobile-recovery';
        }
        await expect(bar(second)).toHaveAccessibleDescription(/Puffer bis .*Alex Planungstest bearbeitet die Planung/);
        await expect(bar(second)).toHaveClass(/\bring-2\b/);
        assert(await timeline(second).evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await timeline(second).scrollIntoViewIfNeeded();
        await second.screenshot({ path: resolve(directory, 'zeitstrahl-handy.png'), timeout: 10_000 });
      } else {
        await phoneRow.scrollIntoViewIfNeeded();
        await second.screenshot({ path: resolve(directory, 'aufgabenliste-handy.png'), timeout: 10_000 });
      }
      if (navigationRun) {
        stage = 'timeline-tap-and-fixed-project-menu';
        const beforeJump = await menu(second).boundingBox();
        assert(beforeJump);
        assert(await menu(second).evaluate(el => {
          const frame = el.closest('[data-dialog-frame]');
          const body = frame?.querySelector('[data-dialog-body]');
          return !!body && !body.contains(el) && el.getBoundingClientRect().bottom <= body.getBoundingClientRect().top;
        }), 'The project menu must be outside and above the scrolling content');
        await bar(second).tap();
        await checkJumpTarget(second);
        const afterJump = await menu(second).boundingBox();
        assert(afterJump && Math.abs(afterJump.y - beforeJump.y) <= 1, 'The menu must stay in the same position during the jump');
        await second.screenshot({ path: resolve(directory, 'aufgabenkarte-nach-sprung-handy.png'), timeout: 10_000 });
        checks.push('mobile-tap-focuses-task-card-and-project-menu-stays-outside-scroll-region');
        stage = 'overview-mobile-recovery';
      }
      assert.equal(await db.projectTaskPresenceLease.count({
        where: { taskId, actorId: peer.id, closedAt: null, expiresAt: { gt: new Date() } },
      }), 0);
      const matchOverview = (url: URL) => url.pathname === overviewPath;
      let intercepted = 0;
      const offline = (route: any) => { intercepted++; return route.abort('failed'); };
      await second.route(matchOverview, offline);
      try {
        await expect(phoneRow).not.toContainText('Alex Planungstest', { timeout: 15_000 });
        if (timelineRun) {
          await expect(bar(second)).not.toHaveAccessibleDescription(/Alex Planungstest/);
          await expect(bar(second)).not.toHaveClass(/\bring-2\b/);
        }
        assert(intercepted > 0);
      } finally {
        await second.unroute(matchOverview, offline);
      }
      await expect(phoneRow).toContainText('Alex Planungstest bearbeitet die Planung', { timeout: 15_000 });
      if (timelineRun) await expect(bar(second)).toHaveAccessibleDescription(/Alex Planungstest bearbeitet die Planung/);
      await closeForm(page);
      await expect(phoneRow).not.toContainText('Alex Planungstest', { timeout: 15_000 });
      checks.push('390px-task-list-hides-unconfirmed-editor-and-restores-on-reconnect-without-creating-a-lease');
      stage = 'overview-primary-client';
      await editTask(second);
      if (desktopMode) await page.bringToFront();
      await expect(primaryRow).toContainText('Mara Planungstest bearbeitet die Planung', { timeout: 15_000 });
      await expect(primaryRow.getByText('Mara Planungstest', { exact: true })).toBeVisible();
      if (timelineRun) await expect(bar(page)).toHaveAccessibleDescription(/Mara Planungstest bearbeitet die Planung/);
      if (navigationRun) {
        stage = 'timeline-keyboard-jump';
        if (rangeRun) {
          await period(page).selectOption('30');
          await expect(timeline(page).getByRole('status')).toContainText('1 von 2 Aufgaben');
        }
        await bar(page).press('Enter');
        await checkJumpTarget(page);
        await page.keyboard.press('Tab');
        await expect(primaryRow.getByRole('button', { name: `Aufgabe ${title} umplanen`, exact: true })).toBeFocused();
        checks.push('keyboard-activation-focuses-matching-card-and-tab-reaches-its-actions');
        stage = 'overview-primary-client';
      }
      await closeForm(second);
      await expect(primaryRow).not.toContainText('Mara Planungstest bearbeitet die Planung', { timeout: 15_000 });
      if (timelineRun) {
        await expect(bar(page)).not.toHaveAccessibleDescription(/Mara Planungstest/);
        await expect(bar(page)).not.toHaveClass(/\bring-2\b/);
        checks.push('timeline-and-list-share-confirmed-editors-mobile-outline-accessible-name-and-clear-together');
      }
      await expect.poll(() => db.projectTaskPresenceLease.count({
        where: { taskId, closedAt: null, expiresAt: { gt: new Date() } },
      })).toBe(0);
      assert.equal(await snapshot(), initial);
      assert.deepEqual(errors, []);
      assert.deepEqual(external, []);
      checks.push('primary-client-list-updates-on-editor-close-and-preserves-plan-and-history');
      await writeFile(resolve(directory, 'result.json'), JSON.stringify({
        mode: desktopMode ? 'windows-and-browser' : 'two-browser-accounts', checks,
        realAccounts: true, mockedResponses: false, activeLeasesAfterClose: 0, taskHistoryUnchanged: true,
      }, null, 2) + '\n');
      await Promise.all(['failure.json', 'failure.png', 'failure-phone.png'].map(file => rm(resolve(directory, file), { force: true })));
      return;
    }
    await editTask(second);
    const roster = (target: typeof second) => target.getByRole('region', { name: 'Mitarbeiter an dieser Aufgabe', exact: true });
    await expect(roster(page).getByText('Mara Planungstest', { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(roster(second).getByText('Alex Planungstest', { exact: true })).toBeVisible({ timeout: 15_000 });
    const primaryTitle = page.getByLabel('Aufgabentitel', { exact: true });
    const primaryNode = await primaryTitle.elementHandle();
    await primaryTitle.focus();
    await primaryTitle.evaluate((input: HTMLInputElement) => input.setSelectionRange(1, 5));
    const marked = (target: typeof second, field: string) => target.locator(`[data-document-presence-field="${field}"][data-presence-active="true"]`);
    for (const [field, label] of [['details', 'Aufgabentitel'], ['schedule', 'Starttermin der Aufgabe'], ['assignment', 'Zuständig für Aufgabe']]) {
      await second.getByLabel(label, { exact: true }).focus();
      await expect(marked(page, field)).toHaveAccessibleName(/Mara Planungstest arbeitet hier/, { timeout: 15_000 });
      await expect(page.locator('[data-presence-active="true"]')).toHaveCount(1, { timeout: 15_000 });
      assert(await primaryNode!.evaluate((input: HTMLInputElement) => input === document.querySelector('input[aria-label="Aufgabentitel"]')));
      await expect(primaryTitle).toHaveValue(title);
      assert.deepEqual(await primaryTitle.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd]), [1, 5]);
    }
    await second.getByLabel('Aufgabentitel', { exact: true }).focus();
    await expect(marked(page, 'details')).toBeVisible({ timeout: 15_000 });
    await marked(second, 'details').scrollIntoViewIfNeeded();
    await primaryTitle.scrollIntoViewIfNeeded();
    await page.screenshot({ path: resolve(directory, 'planung.png') });
    await second.screenshot({ path: resolve(directory, 'planung-handy.png') });
    assert(await second.getByRole('region', { name: 'Zentrale Aufgabenplanung' }).evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await second.getByRole('button', { name: 'Formular schließen', exact: true }).focus();
    await expect(page.locator('[data-presence-active="true"]')).toHaveCount(0, { timeout: 15_000 });
    checks.push('two-real-logins-three-focus-areas-blur-and-mobile-layout', 'same-input-node-value-and-selection');

    stage = 'offline-and-role-change';
    await second.getByLabel('Starttermin der Aufgabe', { exact: true }).focus();
    await expect(marked(page, 'schedule')).toBeVisible({ timeout: 15_000 });
    const match = (url: URL) => url.pathname.startsWith(endpoint);
    const offline = (route: any) => route.abort('failed');
    await page.route(match, offline);
    try {
      await expect(roster(page)).toContainText('Anwesenheit derzeit nicht bestätigt', { timeout: 15_000 });
      await expect(page.locator('[data-presence-active="true"]')).toHaveCount(0);
      await expect(roster(second).getByText('Alex Planungstest', { exact: true })).toHaveCount(0, { timeout: 40_000 });
    } finally {
      await page.unroute(match, offline);
    }
    await expect(roster(page).getByText('Mara Planungstest', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(roster(second).getByText('Alex Planungstest', { exact: true })).toBeVisible({ timeout: 20_000 });
    await db.user.update({ where: { id: peer.id }, data: { role: 'USER' } });
    await expect(roster(page).getByText('Mara Planungstest', { exact: true })).toHaveCount(0, { timeout: 15_000 });
    await db.user.update({ where: { id: peer.id }, data: { role: 'MANAGER' } });
    await expect(roster(page).getByText('Mara Planungstest', { exact: true })).toBeVisible({ timeout: 20_000 });
    assert.equal(await snapshot(), initial);
    checks.push('network-loss-natural-lease-expiry-reconnect-and-role-revocation', 'presence-does-not-change-task-or-history');

    stage = 'stale-save-and-close';
    await second.getByLabel('Aufgabentitel', { exact: true }).fill('MEIN LOKALER ENTWURF');
    await second.getByLabel('Änderungsgrund der Aufgabe', { exact: true }).fill('Planung im zweiten Fenster');
    assert.equal((await request(taskPath, 'PATCH', { version: 1, title: 'Zentrale Änderung', reason: 'Erstes Fenster' })).status, 200);
    const conflict = second.waitForResponse(reply => new URL(reply.url()).pathname === taskPath && reply.request().method() === 'PATCH');
    await second.getByRole('button', { name: 'Aufgabe speichern', exact: true }).click();
    assert.equal((await conflict).status(), 409);
    await expect(second.getByLabel('Aufgabentitel', { exact: true })).toHaveValue('MEIN LOKALER ENTWURF');
    await expect(second.getByText(/Speicherung nicht bestätigt/)).toBeVisible();
    assert(sent.length > 3);
    for (const body of sent) {
      assert(body && typeof body === 'object' && Object.keys(body).every(key => ['mode', 'sequence', 'sessionId', 'activeField'].includes(key)));
    }
    assert(!JSON.stringify(sent).includes('MEIN LOKALER ENTWURF'));
    const close = page.waitForResponse((reply: any) => new URL(reply.url()).pathname.startsWith(endpoint + '/') && reply.request().method() === 'DELETE');
    await page.getByRole('button', { name: 'Formular schließen', exact: true }).click();
    assert.equal((await close).status(), 204);
    await expect(roster(second).getByText('Alex Planungstest', { exact: true })).toHaveCount(0, { timeout: 15_000 });
    second.once('dialog', dialog => dialog.accept());
    await second.getByRole('button', { name: 'Formular schließen', exact: true }).click();
    await expect.poll(() => db.projectTaskPresenceLease.count({ where: { taskId, closedAt: null, expiresAt: { gt: new Date() } } })).toBe(0);
    const saved = await db.projectTask.findUniqueOrThrow({ where: { id: taskId } });
    assert.equal(saved.title, 'Zentrale Änderung');
    assert.equal(saved.bufferDays, 2);
    assert.equal(saved.plannedMinutes, 240);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    checks.push('real-409-keeps-draft-no-edit-values-in-presence', 'confirmed-close-and-central-plan-protected');
    await writeFile(resolve(directory, 'result.json'), JSON.stringify({
      mode: desktopMode ? 'windows-and-browser' : 'two-browser-accounts', checks, areas: 3, ttlMs: 30_000,
      realAccounts: true, mockedResponses: false, activeLeasesAfterClose: 0, externalRequests: external.length, rendererErrors: errors.length,
    }, null, 2) + '\n');
    await Promise.all(['failure.json', 'failure.png', 'failure-phone.png'].map(file => rm(resolve(directory, file), { force: true })));
    console.log('PASS: real project task presence, three focus areas, privacy, expiry, live revocation and optimistic task conflict.');
  } catch (error) {
    await writeFile(resolve(directory, 'failure.json'), JSON.stringify({ stage, message: String(error).replace(/eyJ[\w.-]+/g, '[token]').slice(0, 1700) }, null, 2) + '\n');
    await page.screenshot({ path: resolve(directory, 'failure.png'), timeout: 5000 }).catch(() => undefined);
    await second.screenshot({ path: resolve(directory, 'failure-phone.png'), timeout: 5000 }).catch(() => undefined);
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}
