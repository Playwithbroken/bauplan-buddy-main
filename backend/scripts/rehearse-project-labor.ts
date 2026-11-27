import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

/** Runs only inside the newly-created loopback database of the auth/gateway lab. */
export async function rehearseProjectLabor({ db, base, managerToken, userToken, otherToken }: { db: any; base: string; managerToken: string; userToken: string; otherToken: string }) {
  const path = '/supplier-doc-project/labor';
  async function request(suffix: string, method = 'GET', body?: unknown, token = managerToken) {
    const response = await fetch(base + '/api/projects' + suffix, { method, headers: { authorization: `Bearer ${token}`,
      'content-type': 'application/json', 'x-tenant-id': 'company-b', 'x-role': 'ADMIN', 'x-user-id': 'forged' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30000) });
    return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json() as any };
  }
  const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
  const employee = await db.user.findFirstOrThrow({ where: { organizationId: 'company-a', role: 'USER' } });
  const manager = await db.user.findFirstOrThrow({ where: { organizationId: 'company-a', role: 'MANAGER' } });
  const other = await db.user.findFirstOrThrow({ where: { organizationId: 'company-b', role: 'MANAGER' } });
  await db.user.update({ where: { id: employee.id }, data: { firstName: 'Labor', lastName: 'Monteur' } });
  await db.user.update({ where: { id: manager.id }, data: { firstName: 'Labor', lastName: 'Projektleitung' } });
  const draft = { workDate: day(2), minutes: 485, activity: 'Rahmenfertigung und Montage', requestKey: randomUUID() };
  // USER creation now requires explicit membership, including unlinked time.
  for (const projectId of ['supplier-doc-project', 'supplier-cost-second-project']) {
    assert.equal((await request(`/${projectId}/team/${employee.id}`, 'PUT', { version: null, active: true })).status, 200);
  }
  assert.equal((await request(path, 'GET', undefined, '')).status, 401);
  assert.equal((await request(path, 'GET', undefined, otherToken)).status, 404);
  assert.equal((await request(path + '?company=company-b')).status, 400);
  assert.equal((await request(path + '/people', 'GET', undefined, userToken)).status, 403);
  const people = await request(path + '/people'); assert.equal(people.status, 200);
  assert(people.body.data.some((person: any) => person.id === employee.id)); assert(!people.body.data.some((person: any) => person.id === other.id));
  const empty = await request(path); assert.equal(empty.status, 200); assert.equal(empty.body.data.approvedLaborCost, '0.00');
  assert.equal(empty.cache, 'private, no-store');
  assert.equal((await request(path, 'POST', { ...draft, employeeId: manager.id }, userToken)).status, 403);
  assert.equal((await request(path, 'POST', { ...draft, employeeId: other.id })).status, 409);
  assert.equal((await request(path, 'POST', { ...draft, status: 'APPROVED' }, userToken)).status, 400);
  assert.equal((await request(path, 'POST', { ...draft, workDate: '2026-02-30' }, userToken)).status, 400);
  assert.equal((await request(path, 'POST', { ...draft, workDate: day(-2) }, userToken)).status, 400);
  const copies = await Promise.all([request(path, 'POST', draft, userToken), request(path, 'POST', draft, userToken)]);
  assert.deepEqual(copies.map(copy => copy.status).sort(), [200, 201]);
  const entry = copies[0].body.data; assert.equal(entry.id, copies[1].body.data.id); assert.equal(entry.employeeId, employee.id);
  for (const key of ['hourlyCostRate', 'laborCost', 'currency']) assert(!(key in entry));
  assert.equal((await request(path, 'POST', { ...draft, minutes: 486 }, userToken)).status, 409);
  const approval = { expectedVersion: 1, hourlyCostRate: '35.50', currency: 'EUR' };
  assert.equal((await request(`${path}/${entry.id}/approve`, 'POST', approval, userToken)).status, 403);
  assert.equal((await request(`${path}/${entry.id}/approve`, 'POST', approval, otherToken)).status, 404);
  assert.equal((await request(`${path}/${entry.id}/approve`, 'POST', { ...approval, hourlyCostRate: '35.5678' })).status, 400);
  const approved = await request(`${path}/${entry.id}/approve`, 'POST', approval); assert.equal(approved.status, 200);
  assert.equal(approved.body.data.laborCost, '286.96'); assert.equal(approved.body.data.version, 2);
  assert.equal((await request(`${path}/${entry.id}/approve`, 'POST', approval)).status, 409);
  let report = await request(path); assert.equal(report.body.data.approvedLaborCost, '286.96'); assert.equal(report.body.data.approvedMinutes, 485);
  const self = await request(path, 'GET', undefined, userToken); assert.equal(self.body.data.scope, 'SELF');
  for (const key of ['approvedLaborCost', 'currency']) assert(!(key in self.body.data));
  for (const key of ['hourlyCostRate', 'laborCost', 'currency']) assert(!(key in self.body.data.entries[0]));
  assert.equal((await request(`${path}/${entry.id}/cancel`, 'POST', { expectedVersion: 2, reason: 'Nicht freigegeben' }, userToken)).status, 403);
  // Database-level snapshot and no-delete guards, not only UI buttons.
  await assert.rejects(db.projectLaborEntry.update({ where: { id: entry.id }, data: { hourlyCostRate: '36.00' } }));
  await assert.rejects(db.projectLaborEntry.update({ where: { id: entry.id }, data: { minutes: 486 } }));
  await assert.rejects(db.projectLaborEntry.delete({ where: { id: entry.id } }));
  await assert.rejects(db.projectLaborEntry.create({ data: { organizationId: 'company-b', projectId: 'supplier-doc-project', employeeId: other.id, employeeName: 'Wrong tenant',
    workDate: new Date(day(1)), minutes: 1, activity: 'Forbidden', requestKey: randomUUID(), createdBy: other.id } }));
  const pending = await request(path, 'POST', { ...draft, requestKey: randomUUID(), minutes: 60 }, userToken); assert.equal(pending.status, 201);
  report = await request(path); assert.equal(report.body.data.pendingMinutes, 60); assert.equal(report.body.data.approvedLaborCost, '286.96');
  const cancelled = await request(`${path}/${entry.id}/cancel`, 'POST', { expectedVersion: 2, reason: 'Korrektur: auf anderes Bauvorhaben gebucht' });
  assert.equal(cancelled.status, 200); assert.equal(cancelled.body.data.laborCost, '286.96');
  assert.equal((await request(`${path}/${entry.id}/cancel`, 'POST', { expectedVersion: 2, reason: 'Nochmals' })).status, 409);
  report = await request(path); assert.equal(report.body.data.approvedLaborCost, '0.00'); assert.equal(report.body.data.entries.length, 2);
  // Across-project daily limit must hold when two independent requests race.
  const dayDraft = { ...draft, minutes: 900, workDate: day(3) };
  const race = await Promise.all([request(path, 'POST', { ...dayDraft, requestKey: randomUUID() }, userToken),
    request('/supplier-cost-second-project/labor', 'POST', { ...dayDraft, requestKey: randomUUID() }, userToken)]);
  assert.deepEqual(race.map(result => result.status).sort(), [201, 409]);
  const accepted = race.find(result => result.status === 201)!;
  assert.equal((await request(`/${accepted.body.data.projectId}/labor/${accepted.body.data.id}/cancel`, 'POST', { expectedVersion: 1, reason: 'Tageslimit-Prüfung abgeschlossen' }, userToken)).status, 200);
  // A field user cannot exploit a guessed next version while a manager approves.
  const next = await request(path, 'POST', { ...draft, requestKey: randomUUID(), minutes: 1, workDate: day(1) }, userToken);
  assert.equal(next.status, 201);
  const approvalRace = await Promise.all([request(`${path}/${next.body.data.id}/approve`, 'POST', approval),
    request(`${path}/${next.body.data.id}/cancel`, 'POST', { expectedVersion: 2, reason: 'Concurrent field cancellation forbidden' }, userToken)]);
  assert.equal(approvalRace[0].status, 200); assert([403, 409].includes(approvalRace[1].status));
  assert.equal((await db.projectLaborEntry.findUniqueOrThrow({ where: { id: next.body.data.id } })).status, 'APPROVED');
  assert.equal((await request(`${path}/${next.body.data.id}/cancel`, 'POST', { expectedVersion: 2, reason: 'Race laboratory finished' })).status, 200);
  await db.$executeRawUnsafe('ALTER TABLE "ProjectLaborEntry" RENAME TO "ProjectLaborEntry_lab_unavailable"');
  try { assert.equal((await request(path)).status, 503); }
  finally { await db.$executeRawUnsafe('ALTER TABLE "ProjectLaborEntry_lab_unavailable" RENAME TO "ProjectLaborEntry"'); }
  // Stable synthetic evidence left for manual UI QA; no customer records involved.
  const final = await request(path, 'POST', { ...draft, requestKey: randomUUID(), minutes: 480, workDate: day(1) }); assert.equal(final.status, 201);
  assert.equal((await request(`${path}/${final.body.data.id}/approve`, 'POST', { ...approval, hourlyCostRate: '35.00' })).status, 200);
  report = await request(path); assert.equal(report.body.data.approvedLaborCost, '280.00');
  console.log('Project labor: real gateway roles, tenant boundaries, idempotency, immutable rates, cancellation, missing schema and concurrent daily limits verified.');
}
