import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
export async function rehearsePersonalAgenda({ db, base, managerToken, userToken, otherToken }: { db: any; base: string; managerToken: string; userToken: string; otherToken: string }) {
  async function request(path = '', method = 'GET', body?: unknown, token = managerToken) {
    const response = await fetch(`${base}/api/projects/agenda${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json',
      'x-tenant-id': 'company-b', 'x-role': 'ADMIN', 'x-user-id': 'forged' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30000) });
    return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json() as any };
  }
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const employee = await db.user.findFirstOrThrow({ where: { organizationId: 'company-a', role: 'USER' } });
  const manager = await db.user.findFirstOrThrow({ where: { organizationId: 'company-a', role: 'MANAGER' } });
  const other = await db.user.findFirstOrThrow({ where: { organizationId: 'company-b', role: 'MANAGER' } });
  await db.user.update({ where: { id: employee.id }, data: { firstName: 'Labor', lastName: 'Monteur' } });
  await db.user.update({ where: { id: manager.id }, data: { firstName: 'Labor', lastName: 'Projektleitung' } });
  const draft = { title: 'Projektbesprechung', description: 'Echte zentrale Testbuchung, keine Demo im Login.', location: 'Laborbüro', date: today,
    startTime: '08:30', endTime: '09:00', projectId: 'supplier-doc-project', assigneeIds: [manager.id], requestKey: randomUUID() };
  assert.equal((await request('', 'GET', undefined, '')).status, 401);
  const ownOptions = await request('/options', 'GET', undefined, userToken); assert.equal(ownOptions.status, 200); assert.equal(ownOptions.body.data.people.length, 1);
  assert.equal(ownOptions.body.data.people[0].id, employee.id); assert.equal(ownOptions.body.data.canReadCompany, false);
  assert.equal((await request('?scope=company', 'GET', undefined, userToken)).status, 403);
  assert.equal((await request('?scope=self&userId=' + manager.id, 'GET', undefined, userToken)).status, 400);
  assert.equal((await request('?date=2026-02-30')).status, 400);
  assert.equal((await request('/options?user=other')).status, 400);
  assert.equal((await request('', 'POST', { ...draft, assigneeIds: [manager.id] }, userToken)).status, 403);
  assert.equal((await request('', 'POST', { ...draft, assigneeIds: [other.id] })).status, 409);
  assert.equal((await request('', 'POST', { ...draft, organizationId: 'company-b' })).status, 400);
  assert.equal((await request('', 'POST', { ...draft, endTime: '08:00' })).status, 400);
  assert.equal((await request('', 'POST', { ...draft, projectId: 'other-project' })).status, 409);
  const copies = await Promise.all([request('', 'POST', draft), request('', 'POST', draft)]);
  assert.deepEqual(copies.map(result => result.status).sort(), [200, 201]);
  const entry = copies[0].body.data; assert.equal(entry.id, copies[1].body.data.id); assert.equal(entry.project.name, 'Laborbauvorhaben');
  assert.equal((await request('', 'POST', { ...draft, title: 'Changed' })).status, 409);
  const privateEmployee = await request('', 'POST', { ...draft, title: 'Eigener Mitarbeitertermin', assigneeIds: [employee.id], requestKey: randomUUID(), startTime: '10:00', endTime: '10:30' }, userToken);
  assert.equal(privateEmployee.status, 201);
  const shared = await request('', 'POST', { ...draft, title: 'Gemeinsame Baustellenbegehung', assigneeIds: [employee.id, manager.id], requestKey: randomUUID(), startTime: '11:00', endTime: '12:00' }); assert.equal(shared.status, 201);
  const assigned = await request('', 'POST', { ...draft, title: 'Montage prüfen', assigneeIds: [employee.id], requestKey: randomUUID(), startTime: null, endTime: null }); assert.equal(assigned.status, 201);
  const foreign = await request('', 'POST', { ...draft, title: 'FOREIGN COMPANY PRIVATE', projectId: null, assigneeIds: [other.id], requestKey: randomUUID() }, otherToken); assert.equal(foreign.status, 201);
  const own = await request('', 'GET', undefined, userToken); assert.equal(own.status, 200); assert.equal(own.cache, 'private, no-store');
  assert.deepEqual(own.body.data.entries.map((item: any) => item.title).sort(), ['Eigener Mitarbeitertermin', 'Gemeinsame Baustellenbegehung', 'Montage prüfen'].sort());
  assert.equal(own.body.data.entries.find((item: any) => item.id === assigned.body.data.id).canManage, false);
  const managerSelf = await request(); assert.equal(managerSelf.body.data.entries.length, 3);
  assert(!managerSelf.body.data.entries.some((item: any) => item.id === privateEmployee.body.data.id));
  const company = await request('?scope=company'); assert.equal(company.body.data.entries.length, 4); assert(!JSON.stringify(company.body).includes('FOREIGN COMPANY PRIVATE'));
  const change = { expectedVersion: 1, status: 'COMPLETED', reason: 'Termin erledigt' };
  assert.equal((await request(`/${entry.id}/status`, 'POST', change, otherToken)).status, 404);
  assert.equal((await request(`/${assigned.body.data.id}/status`, 'POST', change, userToken)).status, 404);
  assert.equal((await request(`/${privateEmployee.body.data.id}/status`, 'POST', change, userToken)).status, 200);
  assert.equal((await request(`/${privateEmployee.body.data.id}/status`, 'POST', change, userToken)).status, 409);
  const cancel = { expectedVersion: 1, status: 'CANCELLED', reason: 'Laborabsage' };
  assert.equal((await request(`/${entry.id}/status`, 'POST', { ...cancel, reason: '' })).status, 400);
  const statusRace = await Promise.all([request(`/${entry.id}/status`, 'POST', cancel), request(`/${entry.id}/status`, 'POST', change)]);
  assert.deepEqual(statusRace.map(result => result.status).sort(), [200, 409]);
  const audits = await db.auditLog.count(); const entries = await db.companyAppointment.count();
  await request(); await request('?scope=company'); assert.equal(await db.auditLog.count(), audits); assert.equal(await db.companyAppointment.count(), entries);
  await db.$executeRawUnsafe('ALTER TABLE "CompanyAppointment" RENAME TO "CompanyAppointment_lab_unavailable"');
  try { assert.equal((await request()).status, 503); assert.equal((await request('/options')).status, 503); }
  finally { await db.$executeRawUnsafe('ALTER TABLE "CompanyAppointment_lab_unavailable" RENAME TO "CompanyAppointment"'); }
  console.log('Personal agenda passed: real JWT roles, own/assigned versus company scope, no foreign data, Berlin dates, idempotency, audited status races and missing-source failure.');
}
