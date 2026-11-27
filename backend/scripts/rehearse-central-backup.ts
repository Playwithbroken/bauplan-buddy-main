// No dotenv or production target. Current-schema, synthetic local-lab restore drill.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve, dirname, basename } from 'node:path';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { Client } from 'pg';
import { encryptBackupArchive, decryptBackupArchive } from './central-backup-envelope';
import { saveEncryptedBackup, readEncryptedBackup, saveManagedBackup, readManagedBackup } from './central-backup-store';
import { verifyBackupDirectory, verifyManagedBackupDirectory } from './central-backup-verification';
import { laboratoryKeyProvider } from './central-backup-key-provider.fixture';
import { defaultDocumentTemplate } from '../common/src/documentTemplates';
import { chainHash } from '../services/invoice-service/src/domain/customerOrderConfirmation';
import { seedAgendaLabor, verifyAgendaLabor } from './central-backup-agenda-labor.fixture';
import { takeCopySnapshot } from './pilot-copy-rehearsal-core';
import { calculateInvoiceV1 } from '../common/src/invoiceCalculation';
import { freezeInvoiceCalculation } from '../services/invoice-service/src/domain/invoiceCalculation';

const container = 'supabase_db_bauplan-auth-test';
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;
let stage = 'local-status';
const docker = (args: string[], input?: Buffer) => execFileSync('docker', ['exec', ...(input ? ['-i'] : []), container, ...args], {
  input, stdio: ['pipe', 'pipe', 'pipe'], timeout: 60000, maxBuffer: 32 * 1024 * 1024,
});
async function snapshot(client: Client) {
  const result: Record<string, string[]> = {};
  const tables = (await client.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows;
  for (const { tablename } of tables) {
    result[tablename] = (await client.query(`SELECT to_jsonb(t)::text AS row FROM public.${quote(tablename)} t ORDER BY row`)).rows.map(row => row.row);
  }
  return result;
}
async function seed(client: Client) {
  for (const org of ['a', 'b']) {
    await client.query(`INSERT INTO "Organization" (id,name,slug,"updatedAt") VALUES ($1,$1,$1,now())`, [org]);
    await client.query(`INSERT INTO "CommercialPositionTemplate" (id,"organizationId",code,name,description,type,unit,"unitPrice","costPrice","costNote","updatedAt") VALUES ($1,$2,'M1','Synthetic material','Synthetic position','MATERIAL','kg',0.5678,0.4567,'Synthetic private cost basis',now())`, [`catalog-${org}`, org]);
    await client.query('UPDATE "CommercialPositionTemplate" SET "positionTitle"=$2,description=$3 WHERE id=$1', [`catalog-${org}`, `Synthetic customer heading ${org}`, 'Synthetic paragraph.\n'.repeat(160)]);
    await client.query(`INSERT INTO "BusinessPartner" (id,"organizationId",number,"legalName",roles,"updatedAt") VALUES ($1,$2,$1,'Synthetic customer',ARRAY['CUSTOMER']::"BusinessPartnerRole"[],now())`, [`customer-${org}`, org]);
    await client.query(`INSERT INTO "Quote" (id,number,"organizationId","customerId",status,"totalAmount","updatedAt") VALUES ($1,$1,$2,$3,'APPROVED',1.14,now())`, [`quote-${org}`, org, `customer-${org}`]);
    await client.query(`INSERT INTO "QuoteItem" (id,"quoteId",position,description,quantity,unit,"unitPrice") VALUES ($1,$2,1,'Synthetic material',2,'kg',0.5678)`, [`quote-line-${org}`, `quote-${org}`]);
    await client.query(`INSERT INTO "Project" (id,number,"organizationId","customerId","quoteId",name,"updatedAt") VALUES ($1,$1,$2,$3,$4,'Synthetic project',now())`, [`project-${org}`, org, `customer-${org}`, `quote-${org}`]);
    const template = { ...defaultDocumentTemplate('invoice'), beforeText: `Synthetic template ${org}`, afterText: 'Frozen closing text' };
    for (const profileKey of ['company', `customer:customer-${org}`]) await client.query('INSERT INTO "DocumentTemplateProfile" (id,"organizationId","profileKey","customerId",kind,template,"updatedBy","updatedAt") VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,now())', [`template-${org}-${profileKey}`, org, profileKey, profileKey === 'company' ? null : `customer-${org}`, 'invoice', JSON.stringify(template), 'synthetic']);
    await client.query('UPDATE "Quote" SET "documentTemplate"=$2::jsonb WHERE id=$1', [`quote-${org}`, JSON.stringify(template)]);
    const orderSnapshot = { documentTemplate: template, schemaVersion: 1, quote: { id: `quote-${org}`, number: `quote-${org}` }, issuer: { name: 'Synthetic firm' }, customer: { name: 'Synthetic customer', address: { street: 'Frozen synthetic billing street' } }, lines: [{ quantity: '2', unitPrice: '0.5678', netAmount: '1.14' }], subtotalAmount: '1.14', taxAmount: '0.22', totalAmount: '1.36' };
    await client.query(`INSERT INTO "CustomerOrderConfirmation" (id,"organizationId","quoteId","customerId","projectId",number,snapshot,"snapshotHash","sourceHash","idempotencyKey","requestHash","createdBy","updatedAt") VALUES ($1,$2,$3,$4,$5,'AB-2026-00001',$6::jsonb,$7,$7,$1,$7,'synthetic',now())`, [`ab-${org}`, org, `quote-${org}`, `customer-${org}`, `project-${org}`, JSON.stringify(orderSnapshot), chainHash(orderSnapshot)]);
    await client.query(`UPDATE "CustomerOrderConfirmation" SET status='CONFIRMED',version=2,"confirmedAt"=now(),"confirmedBy"='synthetic',"updatedAt"=now() WHERE id=$1`, [`ab-${org}`]);
    await client.query(`INSERT INTO "Invoice" (id,number,"organizationId","customerId","projectId","issueDate","dueDate","subtotalAmount","taxAmount","totalAmount","updatedAt","creationIdempotencyKey","creationRequestHash") VALUES ($1,$1,$2,$3,$4,now(),now(),1.14,0.22,1.36,now(),$5,$6)`, [`outgoing-${org}`, org, `customer-${org}`, `project-${org}`, `synthetic-creation-${org}`, hash(Buffer.from(`synthetic-request-${org}`))]);
    await client.query('UPDATE "Invoice" SET "documentTemplate"=$2::jsonb WHERE id=$1', [`outgoing-${org}`, JSON.stringify(template)]);
    await client.query(`INSERT INTO "InvoiceItem" (id,"invoiceId",description,quantity,unit,"unitPrice","taxRate") VALUES ($1,$2,'Synthetic material',2,'kg',0.5678,19)`, [`outgoing-line-${org}`, `outgoing-${org}`]);
    const calculation = calculateInvoiceV1([{ quantity:1,unitPrice:0.03,taxRate:19 },{ quantity:1,unitPrice:0.03,taxRate:19 }])!;
    const frozen = freezeInvoiceCalculation(calculation,[`v1-line-${org}-1`,`v1-line-${org}-2`]);
    await client.query('BEGIN');
    try {
      await client.query(`INSERT INTO "Invoice" (id,number,"organizationId","customerId","projectId","issueDate","dueDate","subtotalAmount","taxAmount","totalAmount","updatedAt","calculationSnapshot") VALUES ($1,$1,$2,$3,$4,now(),now(),0.06,0.01,0.07,now(),$5::jsonb)`,[`v1-${org}`,org,`customer-${org}`,`project-${org}`,JSON.stringify(frozen)]);
      for (const index of [1,2]) await client.query(`INSERT INTO "InvoiceItem" (id,"invoiceId",description,quantity,unit,"unitPrice","taxRate") VALUES ($1,$2,'Synthetic group rounding',1,'Stk.',0.03,19)`,[`v1-line-${org}-${index}`,`v1-${org}`]);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    await client.query(`UPDATE "CustomerOrderConfirmation" SET status='INVOICED',version=3,"invoiceId"=$2,"invoicedAt"=now(),"invoiceRequestHash"=$3,"updatedAt"=now() WHERE id=$1`, [`ab-${org}`, `outgoing-${org}`, chainHash({ synthetic: true })]);
    await client.query(`INSERT INTO "BusinessPartner" (id,"organizationId",number,"legalName",roles,"updatedAt") VALUES ($1,$2,$1,'Synthetic supplier',ARRAY['SUPPLIER']::"BusinessPartnerRole"[],now())`, [`partner-${org}`, org]);
    await client.query(`INSERT INTO "Supplier" (id,name,code,"organizationId","businessPartnerId","updatedAt") VALUES ($1,'Synthetic supplier',$1,$2,$3,now())`, [`supplier-${org}`, org, `partner-${org}`]);
    await client.query(`INSERT INTO "InventoryItem" (id,sku,name,category,unit,"organizationId","updatedAt") VALUES ($1,$1,'Profil','Test','C62',$2,now())`, [`item-${org}`, org]);
    const mime = Buffer.from(`From: synthetic@example.test\r\nSubject: Synthetic ${org}\r\n\r\nTest attachment\0\xff`);
    await client.query(`INSERT INTO "DocumentInboxEmail" (id,"organizationId","messageId","receivedAt",status,"rawMime","rawSha256","rawByteSize") VALUES ($1,$2,$1,now(),'PROCESSED',$3,$4,$5)`, [`email-${org}`, org, mime, hash(mime), mime.length]);
    const original = Buffer.from(`Synthetic delivery original ${org}\0\xff`);
    await client.query(`INSERT INTO "DocumentInboxItem" (id,"organizationId",source,status,"fileName","mimeType","byteSize",sha256,content,"emailId","emailAttachmentId","createdBy","linkedEntityType","linkedEntityId","updatedAt") VALUES ($1,$2,'EMAIL','LINKED','synthetic.bin','application/octet-stream',$3,$4,$5,$6,'1','test','GOODS_RECEIPT_BATCH',$7,now())`, [`doc-${org}`, org, original.length, hash(original), original, `email-${org}`, `batch-${org}`]);
    await client.query(`INSERT INTO "GoodsReceiptBatch" (id,"organizationId","documentInboxItemId","extractionHash",assignments,"createdBy") VALUES ($1,$2,$3,$4,$5::jsonb,'test')`, [`batch-${org}`, org, `doc-${org}`, hash(original), JSON.stringify([{ order: `order-${org}-1` }, { order: `order-${org}-2` }])]);
    for (const index of [1, 2]) {
      const suffix = `${org}-${index}`;
      await client.query(`INSERT INTO "PurchaseOrder" (id,number,"supplierId","organizationId",status,"totalAmount","updatedAt") VALUES ($1,$1,$2,$3,'PARTIALLY_RECEIVED',125,now())`, [`order-${suffix}`, `supplier-${org}`, org]);
      await client.query(`INSERT INTO "PurchaseOrderLine" (id,"purchaseOrderId","inventoryItemId",quantity,"receivedQuantity","unitPrice","totalPrice") VALUES ($1,$2,$3,5,2.5,25,125)`, [`line-${suffix}`, `order-${suffix}`, `item-${org}`]);
      await client.query(`INSERT INTO "GoodsReceipt" (id,number,"purchaseOrderId","organizationId","receivedBy",status,"supplierDeliveryNoteNumber","batchId","updatedAt") VALUES ($1,$1,$2,$3,'test','COMPLETED','LS-SYNTHETIC',$4,now())`, [`receipt-${suffix}`, `order-${suffix}`, org, `batch-${org}`]);
      await client.query(`INSERT INTO "GoodsReceiptLine" (id,"goodsReceiptId","purchaseOrderLineId","inventoryItemId","receivedQuantity","qualityCheck") VALUES ($1,$2,$3,$4,2.5,'PASSED')`, [`received-${suffix}`, `receipt-${suffix}`, `line-${suffix}`, `item-${org}`]);
    }
    await client.query(`INSERT INTO "SupplierInvoice" (id,number,"invoiceNumber","invoiceDate","dueDate","netAmount","organizationId","supplierId","purchaseOrderId","updatedAt") VALUES ($1,$1,'RE-SYNTHETIC',now(),now(),62.5,$2,$3,$4,now())`, [`invoice-${org}`, org, `supplier-${org}`, `order-${org}-1`]);
    const invoice = Buffer.from(`Synthetic invoice original ${org}\0\x80`);
    await client.query(`INSERT INTO "SupplierInvoiceOriginal" (id,"supplierInvoiceId","organizationId","fileName","mimeType","byteSize",sha256,content,"createdBy") VALUES ($1,$2,$3,'synthetic.bin','application/octet-stream',$4,$5,$6,'test')`, [`original-${org}`, `invoice-${org}`, org, invoice.length, hash(invoice), invoice]);
    const xml = Buffer.from('<synthetic-report accepted="false"/>');
    const html = Buffer.from('<html><body>Synthetic rejected test report</body></html>');
    await client.query(`INSERT INTO "DocumentInboxEInvoiceValidation" (id,"organizationId","documentInboxItemId",sequence,standard,accepted,"documentSha256","reportXmlSha256","reportHtmlSha256","reportXml","reportHtml",policy,"validatedBy") VALUES ($1,$2,$3,1,'SYNTHETIC',false,$4,$5,$6,$7,$8,'{"synthetic":true}'::jsonb,'test')`, [`validation-${org}`, org, `doc-${org}`, hash(original), hash(xml), hash(html), xml, html]);
  }
}
async function verifyOriginals(client: Client) {
  for (const [table, bytesColumn, hashColumn, sizeColumn] of [
    ['DocumentInboxItem', 'content', 'sha256', 'byteSize'],
    ['SupplierInvoiceOriginal', 'content', 'sha256', 'byteSize'],
    ['DocumentInboxEmail', 'rawMime', 'rawSha256', 'rawByteSize'],
    ['DocumentInboxEInvoiceValidation', 'reportXml', 'reportXmlSha256', undefined],
    ['DocumentInboxEInvoiceValidation', 'reportHtml', 'reportHtmlSha256', undefined],
  ]) {
    const rows = (await client.query(`SELECT ${quote(bytesColumn!)} AS bytes, ${quote(hashColumn!)} AS hash${sizeColumn ? `, ${quote(sizeColumn)} AS size` : ''} FROM ${quote(table!)} ORDER BY id`)).rows;
    assert.equal(rows.length, 2);
    for (const row of rows) {
      assert.equal(hash(row.bytes), row.hash);
      if (sizeColumn) assert.equal(row.bytes.length, row.size);
    }
  }
  for (const table of ['DocumentInboxItem', 'SupplierInvoiceOriginal', 'DocumentInboxEInvoiceValidation']) {
    const column = table === 'DocumentInboxEInvoiceValidation' ? 'reportXml' : 'content';
    await assert.rejects(client.query(`UPDATE ${quote(table)} SET ${quote(column)} = '\\x00'::bytea`), (error: any) => error.code === 'P0001');
  }
  await assert.rejects(client.query(`UPDATE "GoodsReceipt" SET "batchId"='batch-b' WHERE id='receipt-a-1'`), (error: any) => error.code === '23503');
  await assert.rejects(client.query(`UPDATE "CommercialPositionTemplate" SET "costPrice" = -1 WHERE id='catalog-a'`), (error: any) => error.code === '23514');
  const catalogTexts = (await client.query('SELECT "positionTitle",description,"organizationId" FROM "CommercialPositionTemplate" ORDER BY id')).rows;
  assert.equal(catalogTexts.length, 2);
  for (const entry of catalogTexts) { assert.equal(entry.positionTitle, `Synthetic customer heading ${entry.organizationId}`); assert.equal(entry.description, 'Synthetic paragraph.\n'.repeat(160)); }
  await assert.rejects(client.query(`UPDATE "CommercialPositionTemplate" SET "positionTitle" = E'Bad\\nheading' WHERE id='catalog-a'`), (error: any) => error.code === '23514');
  const profiles = (await client.query('SELECT template,"profileKey","organizationId","customerId" FROM "DocumentTemplateProfile" ORDER BY id')).rows;
  assert.equal(profiles.length, 4);
  for (const profile of profiles) { assert.equal(profile.template.beforeText, `Synthetic template ${profile.organizationId}`); assert.equal(profile.profileKey, profile.customerId ? `customer:${profile.customerId}` : 'company'); }
  const templates = (await client.query(`SELECT "documentTemplate" FROM "Invoice" WHERE id LIKE 'outgoing-%' ORDER BY id`)).rows;
  assert.equal(templates.length, 2); assert(templates.every(row => row.documentTemplate.afterText === 'Frozen closing text'));
  const attempts = (await client.query(`SELECT "organizationId","creationIdempotencyKey","creationRequestHash" FROM "Invoice" WHERE id LIKE 'outgoing-%' ORDER BY id`)).rows;
  assert.equal(attempts.length, 2);
  for (const attempt of attempts) {
    assert.equal(attempt.creationIdempotencyKey, `synthetic-creation-${attempt.organizationId}`);
    assert.equal(attempt.creationRequestHash, hash(Buffer.from(`synthetic-request-${attempt.organizationId}`)));
  }
  await assert.rejects(client.query(`UPDATE "Invoice" SET "creationRequestHash"=repeat('f',64) WHERE id='outgoing-a'`), (error: any) => error.code === '23514');
  const calculations = (await client.query(`SELECT "organizationId","calculationSnapshot","subtotalAmount"::text,"taxAmount"::text,"totalAmount"::text FROM "Invoice" WHERE id LIKE 'v1-%' ORDER BY id`)).rows;
  assert.equal(calculations.length,2);
  for (const row of calculations) {
    assert.deepEqual(row.calculationSnapshot,freezeInvoiceCalculation(calculateInvoiceV1([{ quantity:1,unitPrice:0.03,taxRate:19 },{ quantity:1,unitPrice:0.03,taxRate:19 }])!,[`v1-line-${row.organizationId}-1`,`v1-line-${row.organizationId}-2`]));
    assert.deepEqual([row.subtotalAmount,row.taxAmount,row.totalAmount].map(Number),[0.06,0.01,0.07]);
  }
  for (const sql of [`UPDATE "Invoice" SET "taxAmount"=0.02 WHERE id='v1-a'`,`UPDATE "InvoiceItem" SET "unitPrice"=0.04 WHERE "invoiceId"='v1-a'`,`DELETE FROM "Invoice" WHERE id='v1-a'`]) await assert.rejects(client.query(sql),(error:any)=>error.code==='23514');
  const orders = (await client.query('SELECT snapshot,"snapshotHash","quoteId","projectId","invoiceId",status,version FROM "CustomerOrderConfirmation" ORDER BY id')).rows;
  assert.equal(orders.length, 2);
  for (const order of orders) { assert.equal(chainHash(order.snapshot), order.snapshotHash); assert.equal(order.status, 'INVOICED'); assert.equal(order.version, 3); assert(order.invoiceId && order.projectId && order.quoteId); }
  await assert.rejects(client.query(`UPDATE "CustomerOrderConfirmation" SET snapshot='{}'::jsonb WHERE id='ab-a'`), (error: any) => error.code === 'P0001');
  await assert.rejects(client.query(`DELETE FROM "CustomerOrderConfirmation" WHERE id='ab-a'`), (error: any) => error.code === 'P0001');
  await assert.rejects(client.query(`UPDATE "Invoice" SET "projectId"='project-b' WHERE id='outgoing-a'`), (error: any) => error.code === '23503');
}
async function main() {
  const require = createRequire(resolve('package.json'));
  const args = ['--yes', 'supabase@2.117.0', 'status', '--workdir', 'local-auth', '-o', 'json'];
  const output = execFileSync('cmd.exe', ['/d', '/s', '/c', `npx ${args.join(' ')}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const url = new URL(JSON.parse(output).DB_URL);
  assert.equal(url.hostname, '127.0.0.1'); assert.equal(url.port, '46322');
  const suffix = randomUUID().replaceAll('-', '');
  const names = ['source', 'restore', 'recovery'].map(role => `central_backup_${role}_${suffix}`);
  const created: string[] = []; const clients: Client[] = [];
  let backupDirectory: string | undefined;
  const admin = new Client({ connectionString: url.toString(), connectionTimeoutMillis: 10000 });
  await admin.connect();
  try {
    for (const name of names) {
      assert(/^central_backup_(source|restore|recovery)_[a-f0-9]{32}$/.test(name));
      await admin.query(`CREATE DATABASE ${quote(name)}`); created.push(name);
    }
    const connect = async (name: string) => {
      assert(created.includes(name));
      const target = new URL(url); target.pathname = `/${name}`;
      const client = new Client({ connectionString: target.toString(), connectionTimeoutMillis: 10000 });
      await client.connect(); clients.push(client); return client;
    };
    stage = 'deploy-current-schema';
    const sourceUrl = new URL(url); sourceUrl.pathname = `/${names[0]}`;
    execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], {
      env: { ...process.env, DATABASE_URL: sourceUrl.toString() }, stdio: 'pipe', timeout: 120000,
    });
    const source = await connect(names[0]);
    stage = 'seed-originals-and-links'; await seed(source); await seedAgendaLabor(source);
    await verifyOriginals(source); await verifyAgendaLabor(source);
    const before = await snapshot(source);
    const fingerprintBefore = await takeCopySnapshot(source);
    stage = 'dump-current-schema';
    const archive = docker(['pg_dump', '-U', 'postgres', '-d', names[0], '--format=custom', '--no-owner', '--no-privileges']);
    const manifest = { sha256: hash(archive), byteSize: archive.length, format: 'postgres-custom', schema: 'current' };
    assert(archive.length > 1000);
    stage = 'encrypted-archive-roundtrip';
    const encryptionKey = randomBytes(32);
    let decryptedArchive: Buffer;
    let managedArchive: Buffer;
    try {
      const encrypted = encryptBackupArchive(archive, encryptionKey);
      assert.throws(() => decryptBackupArchive(encrypted, randomBytes(32)), /backup_authentication_failed/);
      const altered = Buffer.from(encrypted); altered[altered.length - 1] ^= 1;
      assert.throws(() => decryptBackupArchive(altered, encryptionKey), /backup_authentication_failed/);
      backupDirectory = await mkdtemp(resolve(tmpdir(), 'bauplan-backup-drill-'));
      await saveEncryptedBackup(backupDirectory, 'synthetic-archive.bpcb', archive, encryptionKey);
      const wrongKeyReport = await verifyBackupDirectory(backupDirectory, randomBytes(32));
      assert.equal(wrongKeyReport.authenticatedArchives, 0);
      assert.equal(wrongKeyReport.rejectedArchives, 1);
      const verification = await verifyBackupDirectory(backupDirectory, encryptionKey);
      assert.equal(verification.authenticatedArchives, 1);
      assert.equal(verification.attentionEntries, 0);
      assert.equal(verification.restoreVerified, false);
      await assert.rejects(readEncryptedBackup(backupDirectory, 'synthetic-archive.bpcb', randomBytes(32)), /backup_authentication_failed/);
      decryptedArchive = await readEncryptedBackup(backupDirectory, 'synthetic-archive.bpcb', encryptionKey);
      assert.deepEqual(decryptedArchive, archive);
    } finally { encryptionKey.fill(0); }
    stage = 'managed-key-file-recovery';
    const managedDirectory = resolve(backupDirectory!, 'managed');
    await mkdir(managedDirectory);
    const rootKey = randomBytes(32);
    const keyId = 'synthetic-lab-wrapping-key';
    const keyPolicy = { deploymentId: randomUUID(), allowedKeyIds: new Set([keyId]) };
    const writer = laboratoryKeyProvider(new Map([[keyId, rootKey]]));
    try {
      try { await saveManagedBackup(managedDirectory, 'synthetic-managed.bpcb', archive, writer.provider, keyId, keyPolicy); }
      finally { writer.dispose(); }
      // New provider has no retained data key and knows only the independent lab root.
      const reader = laboratoryKeyProvider(new Map([[keyId, rootKey]]));
      try {
        const verified = await verifyManagedBackupDirectory(managedDirectory, reader.provider, keyPolicy);
        assert.equal(verified.authenticatedArchives, 1); assert.equal(verified.attentionEntries, 0);
        assert.equal(verified.restoreVerified, false);
        managedArchive = await readManagedBackup(managedDirectory, 'synthetic-managed.bpcb', reader.provider, keyPolicy);
        assert.deepEqual(managedArchive, archive);
      } finally { reader.dispose(); }
    } finally { writer.dispose(); rootKey.fill(0); }
    const restore = async (name: string, client: Client, bytes: Buffer) => {
      assert(created.includes(name) && name !== names[0]);
      assert.deepEqual(await snapshot(client), {}, 'Restore requires an empty owned test database');
      assert.equal(bytes.length, manifest.byteSize); assert.equal(hash(bytes), manifest.sha256);
      docker(['pg_restore', '-U', 'postgres', '-d', name, '--exit-on-error', '--single-transaction', '--no-owner', '--no-privileges'], bytes);
    };
    const restored = await connect(names[1]);
    stage = 'reject-corrupt-archive';
    const damaged = Buffer.from(archive); damaged[damaged.length - 1] ^= 1;
    await assert.rejects(restore(names[1], restored, damaged));
    assert.deepEqual(await snapshot(restored), {});
    stage = 'first-restore'; await restore(names[1], restored, decryptedArchive);
    assert.deepEqual(await snapshot(restored), before); await verifyOriginals(restored); await verifyAgendaLabor(restored);
    assert.deepEqual(await takeCopySnapshot(restored), fingerprintBefore);
    stage = 'reject-nonempty-target'; await assert.rejects(restore(names[1], restored, archive));
    assert.deepEqual(await snapshot(restored), before);
    const recovered = await connect(names[2]);
    stage = 'reject-truncated-restore';
    assert.throws(() => docker(['pg_restore', '-U', 'postgres', '-d', names[2], '--exit-on-error', '--single-transaction', '--no-owner', '--no-privileges'], archive.subarray(0, Math.floor(archive.length / 2))));
    assert.deepEqual(await snapshot(recovered), {}, 'Failed single-transaction restore left partial tables');
    stage = 'independent-recovery'; await restore(names[2], recovered, managedArchive);
    assert.deepEqual(await snapshot(recovered), before); await verifyOriginals(recovered); await verifyAgendaLabor(recovered);
    assert.deepEqual(await takeCopySnapshot(recovered), fingerprintBefore);
    assert.deepEqual(await snapshot(source), before);
    console.log(`PASS: current schema (${Object.keys(before).length} tables) restored independently twice, including migration history and both synthetic firms.`);
    console.log('PASS: exact V1 calculation snapshots, item bindings/order, group VAT and immutable header/item/delete guards survived both restores; legacy AB invoices retain NULL policy.');
    console.log('PASS: exact original bytes, hashes and sizes for inbox, invoice, raw email and XML/HTML validation reports; batch/receipt links preserved.');
    console.log('PASS: material catalog selling prices, internal costs and private cost notes preserved exactly in both restores; cost validation remains active.');
    console.log('PASS: separate catalog headings and multiline long texts preserved exactly in both restores; heading validation remains active.');
    console.log('PASS: four central user mappings, eight appointments, ten assignments and four audit fixtures restored exactly; appointment tenant/time constraints remain active. No provider accounts restored.');
    console.log('PASS: eight pending/approved/cancelled labor entries, frozen rates/costs and actor/reason metadata restored exactly; tenant FKs, immutable sources, transition and deletion guards remain active.');
    console.log('PASS: customer AB snapshots/hashes, freigabe metadata and quote/project/invoice links preserved exactly; immutable AB and parent-link guards remain active.');
    console.log('PASS: immutable-original triggers and cross-company batch FK active after restore; corrupt archives and nonempty targets rejected without changes.');
    console.log('PASS: truncated archive fails pg_restore without leaving partial tables; valid recovery afterwards succeeds.');
    console.log('PASS: first restore reads v1 encrypted file; second reads v2 managed-key file after writer disposal with a fresh local wrapping provider. Wrong key and modified ciphertext rejected. Lab keys only, not AWS KMS.');
    console.log('PASS: directory verification authenticates the stored archive and rejects a wrong key without claiming SQL restore success; actual restores verified separately.');
    console.log('PASS: bounded read-only cursor fingerprints and column metadata agree on both populated 70-table restores; the local pilot copy comparator is also checked with synthetic business records.');
    console.log('Scope: encrypted archive in owned temporary directory only; plaintext/key in memory; synthetic SQL fixtures, not invoice certification, provider auth backup, external object storage, production key management or scheduled backups.');
  } finally {
    await Promise.all(clients.map(client => client.end()));
    try {
      for (const name of created.reverse()) {
        assert(names.includes(name) && /^central_backup_(source|restore|recovery)_[a-f0-9]{32}$/.test(name));
        await admin.query(`DROP DATABASE ${quote(name)}`);
      }
      assert.equal((await admin.query('SELECT datname FROM pg_database WHERE datname = ANY($1::text[])', [names])).rowCount, 0);
    } finally {
      await admin.end();
      if (backupDirectory) {
        assert.equal(dirname(backupDirectory), resolve(tmpdir()));
        assert(basename(backupDirectory).startsWith('bauplan-backup-drill-'));
        await rm(backupDirectory, { recursive: true });
      }
    }
  }
  console.log('PASS: three owned test databases and temporary encrypted backup directory removed; existing app database untouched.');
}
main().catch((error: any) => {
  console.error(`Central backup drill failed at ${stage}; code=${error.code ?? 'assertion-or-process'}; connection details suppressed.`);
  process.exitCode = 1;
});
