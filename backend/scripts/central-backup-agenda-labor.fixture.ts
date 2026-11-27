// Synthetic SQL fixtures only. No auth-provider accounts or application requests.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';

const manager = (org: string) => `backup-manager-${org}`;
const employee = (org: string) => `backup-employee-${org}`;
const appointment = (org: string, kind: string) => `backup-appointment-${org}-${kind}`;
const labor = (org: string, kind: string) => `backup-labor-${org}-${kind}`;
const code = (expected: string) => (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === expected;

// Call only after projects project-a/project-b and organizations a/b exist.
export async function seedAgendaLabor(client: Client) {
  for (const org of ['a', 'b']) {
    for (const role of ['MANAGER', 'USER']) {
      const id = role === 'MANAGER' ? manager(org) : employee(org);
      await client.query(`INSERT INTO "User" (id,email,"firstName","lastName",role,status,"organizationId","supabaseId","updatedAt")
        VALUES ($1,$2,'Synthetic',$3,$4::"UserRole",'ACTIVE',$5,$6,now())`,
      [id, `${id}@example.test`, `${role} ${org}`, role, org, randomUUID()]);
    }
    for (const kind of ['shared', 'all-day', 'completed', 'cancelled']) {
      const id = appointment(org, kind);
      const allDay = kind === 'all-day';
      await client.query(`INSERT INTO "CompanyAppointment" (id,"organizationId","projectId","creatorId",title,description,location,date,"startMinute","endMinute","requestKey","updatedAt")
        VALUES ($1,$2,$3,$4,$5,$6,'Werkhalle – Tor 3','2026-10-04',$7,$8,$1,now())`,
      [id, org, allDay ? null : `project-${org}`, manager(org), `Montage ${org} – ${kind}`,
        'Prüfung und Abstimmung\nPuffer für die Montage', allDay ? null : 1080, allDay ? null : 1110]);
      const assigned = kind === 'shared' ? [manager(org), employee(org)]
        : [kind === 'completed' ? manager(org) : employee(org)];
      for (const userId of assigned) {
        await client.query(`INSERT INTO "CompanyAppointmentAssignee" ("organizationId","appointmentId","userId",name)
          VALUES ($1,$2,$3,$4)`, [org, id, userId, `Frozen name – ${userId}`]);
      }
      if (kind === 'completed' || kind === 'cancelled') {
        await client.query(`UPDATE "CompanyAppointment" SET status=$2::"CompanyAppointmentStatus",version=2,
          "changedBy"=$3,"changeReason"='Synthetic reviewed change',"updatedAt"=now() WHERE id=$1`,
        [id, kind === 'completed' ? 'COMPLETED' : 'CANCELLED', manager(org)]);
      }
    }
    for (const kind of ['pending', 'approved', 'cancelled-pending', 'cancelled-approved']) {
      const id = labor(org, kind);
      const minutes = kind === 'approved' ? 485 : kind === 'cancelled-approved' ? 60 : 30;
      await client.query(`INSERT INTO "ProjectLaborEntry" (id,"organizationId","projectId","employeeId","employeeName","workDate",minutes,activity,"requestKey","createdBy")
        VALUES ($1,$2,$3,$4,$5,'2026-10-03',$6,'Montage\nPrüfung',$1,$7)`,
      [id, org, `project-${org}`, employee(org), `Frozen employee – ${org}`, minutes, employee(org)]);
      if (kind === 'approved' || kind === 'cancelled-approved') {
        await client.query(`UPDATE "ProjectLaborEntry" SET status='APPROVED',version=2,"hourlyCostRate"=35.50,
          "laborCost"=round(35.50 * minutes / 60,2),currency='EUR',"approvedBy"=$2,"approvedAt"=now() WHERE id=$1`,
        [id, manager(org)]);
      }
      if (kind.startsWith('cancelled')) {
        await client.query(`UPDATE "ProjectLaborEntry" SET status='CANCELLED',version=version+1,
          "cancelledBy"=$2,"cancelledAt"=now(),"cancellationReason"='Synthetic duplicate entry' WHERE id=$1`, [id, manager(org)]);
      }
    }
    for (const [resource, resourceId, action] of [
      ['CompanyAppointment', appointment(org, 'shared'), 'CREATE'],
      ['ProjectLaborEntry', labor(org, 'approved'), 'APPROVE'],
    ]) {
      await client.query(`INSERT INTO "AuditLog" (id,"userId",action,resource,"resourceId",changes,"organizationId")
        VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)`,
      [`backup-audit-${org}-${resource}`, manager(org), action, resource, resourceId,
        JSON.stringify({ synthetic: true, resourceId, snapshot: 'Prüfung\nFreigabe' }), org]);
    }
  }
}

export async function verifyAgendaLabor(client: Client) {
  const users = (await client.query(`SELECT id,"organizationId","supabaseId",role,status FROM "User"
    WHERE id LIKE 'backup-%' ORDER BY id`)).rows;
  assert.equal(users.length, 4);
  assert.equal(new Set(users.map(row => row.supabaseId)).size, 4);
  for (const user of users) {
    assert.match(user.supabaseId, /^[a-f0-9-]{36}$/);
    assert.equal(user.status, 'ACTIVE');
    assert.equal(user.role, user.id === manager(user.organizationId) ? 'MANAGER' : 'USER');
  }
  const agenda = (await client.query(`SELECT *,date::text AS day FROM "CompanyAppointment" ORDER BY id`)).rows;
  assert.equal(agenda.length, 8);
  const assignments = (await client.query('SELECT * FROM "CompanyAppointmentAssignee" ORDER BY "appointmentId","userId"')).rows;
  assert.equal(assignments.length, 10);
  for (const row of agenda) {
    const org = row.organizationId;
    const kind = row.id.slice(`backup-appointment-${org}-`.length);
    assert.equal(row.creatorId, manager(org));
    assert.equal(row.day, '2026-10-04');
    assert.equal(row.title, `Montage ${org} – ${kind}`);
    assert.equal(row.description, 'Prüfung und Abstimmung\nPuffer für die Montage');
    assert.equal(row.location, 'Werkhalle – Tor 3');
    assert.equal(row.requestKey, row.id);
    assert.equal(row.projectId, kind === 'all-day' ? null : `project-${org}`);
    assert.equal(row.startMinute, kind === 'all-day' ? null : 1080);
    assert.equal(row.endMinute, kind === 'all-day' ? null : 1110);
    const changed = kind === 'completed' || kind === 'cancelled';
    assert.equal(row.status, changed ? kind.toUpperCase() : 'SCHEDULED');
    assert.equal(row.version, changed ? 2 : 1);
    assert.equal(row.changedBy, changed ? manager(org) : null);
    assert.equal(row.changeReason, changed ? 'Synthetic reviewed change' : null);
    const expected = kind === 'shared' ? [manager(org), employee(org)]
      : [kind === 'completed' ? manager(org) : employee(org)];
    const actual = assignments.filter(entry => entry.appointmentId === row.id);
    assert.deepEqual(actual.map(entry => entry.userId).sort(), expected.sort());
    for (const entry of actual) {
      assert.equal(entry.organizationId, org);
      assert.equal(entry.name, `Frozen name – ${entry.userId}`);
    }
  }
  const entries = (await client.query(`SELECT *,"workDate"::text AS day FROM "ProjectLaborEntry" ORDER BY id`)).rows;
  assert.equal(entries.length, 8);
  for (const row of entries) {
    const org = row.organizationId;
    const kind = row.id.slice(`backup-labor-${org}-`.length);
    const approved = kind === 'approved' || kind === 'cancelled-approved';
    const cancelled = kind.startsWith('cancelled');
    assert.equal(row.projectId, `project-${org}`);
    assert.equal(row.employeeId, employee(org));
    assert.equal(row.createdBy, employee(org));
    assert.equal(row.requestKey, row.id);
    assert.equal(row.employeeName, `Frozen employee – ${org}`);
    assert.equal(row.day, '2026-10-03');
    assert.equal(row.activity, 'Montage\nPrüfung');
    assert.equal(row.minutes, kind === 'approved' ? 485 : kind === 'cancelled-approved' ? 60 : 30);
    assert.equal(row.version, 1 + Number(approved) + Number(cancelled));
    assert.equal(row.status, cancelled ? 'CANCELLED' : approved ? 'APPROVED' : 'PENDING');
    assert.equal(row.hourlyCostRate, approved ? '35.50' : null);
    assert.equal(row.laborCost, kind === 'approved' ? '286.96' : approved ? '35.50' : null);
    assert.equal(row.currency, approved ? 'EUR' : null);
    assert.equal(row.approvedBy, approved ? manager(org) : null);
    assert.equal(Boolean(row.approvedAt), approved);
    assert.equal(row.cancelledBy, cancelled ? manager(org) : null);
    assert.equal(Boolean(row.cancelledAt), cancelled);
    assert.equal(row.cancellationReason, cancelled ? 'Synthetic duplicate entry' : null);
  }
  const totals = (await client.query(`SELECT "organizationId",sum("laborCost")::text AS cost,sum(minutes)::int AS minutes
    FROM "ProjectLaborEntry" WHERE status='APPROVED' GROUP BY "organizationId" ORDER BY "organizationId"`)).rows;
  assert.deepEqual(totals, [{ organizationId: 'a', cost: '286.96', minutes: 485 }, { organizationId: 'b', cost: '286.96', minutes: 485 }]);
  const audit = (await client.query(`SELECT * FROM "AuditLog" WHERE id LIKE 'backup-audit-%' ORDER BY id`)).rows;
  assert.equal(audit.length, 4);
  for (const row of audit) {
    assert.equal(row.userId, manager(row.organizationId));
    assert.deepEqual(row.changes, { synthetic: true, resourceId: row.resourceId, snapshot: 'Prüfung\nFreigabe' });
    assert.equal(row.action, row.resource === 'CompanyAppointment' ? 'CREATE' : 'APPROVE');
  }

  // Failed statements must not alter the fixture, including on both restored databases.
  await assert.rejects(client.query(`UPDATE "CompanyAppointment" SET "projectId"='project-b' WHERE id=$1`, [appointment('a', 'shared')]), code('23503'));
  await assert.rejects(client.query(`UPDATE "CompanyAppointment" SET "creatorId"=$2 WHERE id=$1`, [appointment('a', 'shared'), manager('b')]), code('23503'));
  await assert.rejects(client.query(`UPDATE "CompanyAppointmentAssignee" SET "userId"=$2 WHERE "appointmentId"=$1 AND "userId"=$3`,
    [appointment('a', 'shared'), employee('b'), employee('a')]), code('23503'));
  await assert.rejects(client.query(`UPDATE "CompanyAppointmentAssignee" SET "appointmentId"=$2 WHERE "appointmentId"=$1 AND "userId"=$3`,
    [appointment('a', 'all-day'), appointment('b', 'all-day'), employee('a')]), code('23503'));
  await assert.rejects(client.query(`UPDATE "CompanyAppointment" SET "endMinute"="startMinute" WHERE id=$1`, [appointment('a', 'shared')]), code('23514'));
  for (const [column, foreignId] of [['projectId', 'project-b'], ['employeeId', employee('b')]]) {
    await assert.rejects(client.query(`INSERT INTO "ProjectLaborEntry" (id,"organizationId","projectId","employeeId","employeeName","workDate",minutes,activity,"requestKey","createdBy")
      SELECT 'invalid-labor','a',${column === 'projectId' ? '$1' : '"projectId"'},${column === 'employeeId' ? '$1' : '"employeeId"'},
        "employeeName","workDate",minutes,activity,'invalid-labor',"createdBy" FROM "ProjectLaborEntry" WHERE id=$2`,
    [foreignId, labor('a', 'pending')]), code('23503'));
  }
  for (const statement of [
    `UPDATE "ProjectLaborEntry" SET "hourlyCostRate"=40,"laborCost"=323.33 WHERE id='${labor('a', 'approved')}'`,
    `UPDATE "ProjectLaborEntry" SET status='CANCELLED',version=version+1,"hourlyCostRate"=40,"laborCost"=323.33,
      "cancelledBy"='synthetic',"cancelledAt"=now(),"cancellationReason"='Invalid repricing during cancellation' WHERE id='${labor('a', 'approved')}'`,
    `UPDATE "ProjectLaborEntry" SET minutes=486 WHERE id='${labor('a', 'approved')}'`,
    `UPDATE "ProjectLaborEntry" SET status='PENDING',version=version+1 WHERE id='${labor('a', 'cancelled-approved')}'`,
    `UPDATE "ProjectLaborEntry" SET version=version+1 WHERE id='${labor('a', 'pending')}'`,
    `DELETE FROM "ProjectLaborEntry" WHERE id='${labor('a', 'pending')}'`,
  ]) await assert.rejects(client.query(statement), code('P0001'));
  await assert.rejects(client.query('DELETE FROM "User" WHERE id=$1', [employee('a')]), code('23503'));
}
