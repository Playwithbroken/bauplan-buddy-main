import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Client } from 'pg';
import assert from 'node:assert/strict';
import { calculateInvoiceLineAmounts } from '../services/procurement-service/src/domain/invoiceLineAmounts';
import { buildInvoiceReview } from '../services/procurement-service/src/domain/threeWayMatch';

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? '');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('local_database_required');
  const client = new Client({ connectionString: url.toString() });
  const schema = `adjustment_rehearsal_${randomUUID().replaceAll('-', '')}`;
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET LOCAL search_path TO "${schema}"`);
    await client.query('CREATE TABLE "SupplierInvoiceLine" ("id" TEXT PRIMARY KEY, "netAmount" DECIMAL(18,2) NOT NULL)');
    await client.query(`INSERT INTO "SupplierInvoiceLine" VALUES ('existing', 100), ('new', 95)`);
    await client.query(await readFile('prisma/migrations/20260923010000_supplier_invoice_line_adjustments/migration.sql', 'utf8'));
    assert.equal((await client.query('SELECT "netAmount" FROM "SupplierInvoiceLine" WHERE id = $1', ['existing'])).rows[0].netAmount, '100.00');
    await client.query(`INSERT INTO "SupplierInvoiceLineAdjustment" (id, "invoiceLineId", sequence, kind, "netAmount") VALUES ('a', 'new', 1, 'ALLOWANCE', 10), ('b', 'new', 2, 'CHARGE', 5)`);
    assert.equal((await client.query(`SELECT SUM(CASE WHEN kind = 'CHARGE' THEN "netAmount" ELSE -"netAmount" END) AS delta FROM "SupplierInvoiceLineAdjustment"`)).rows[0].delta, '-5.00');
    const stored = await client.query<{ kind: 'ALLOWANCE' | 'CHARGE'; netAmount: string }>('SELECT kind, "netAmount" FROM "SupplierInvoiceLineAdjustment" WHERE "invoiceLineId" = $1 ORDER BY sequence', ['new']);
    const storedLine = { purchaseOrderLineId: 'order-line', quantity: 2, unitPrice: 50,
      adjustments: stored.rows.map((row) => ({ kind: row.kind, amount: Number(row.netAmount) })) };
    const amounts = calculateInvoiceLineAmounts({ ...storedLine, lineNumber: 1, description: '' });
    assert.equal(amounts.netAmount, Number((await client.query('SELECT "netAmount" FROM "SupplierInvoiceLine" WHERE id = $1', ['new'])).rows[0].netAmount));
    const review = buildInvoiceReview([{ id: 'order-line', quantity: 2, receivedQuantity: 2, unitPrice: 50 }], [], [storedLine], true);
    assert.equal(review.currentMatchStatus, 'REVIEW_REQUIRED');
    assert.equal(review.lines[0].priceDeviationPercent, -5);
    assert.equal(review.lines[0].netAmount, 95);
    const failures: Array<[string, unknown[], string]> = [
      ['INSERT INTO "SupplierInvoiceLineAdjustment" (id, "invoiceLineId", sequence, kind, "netAmount") VALUES ($1,$2,$3,$4,$5)', ['negative', 'new', 3, 'CHARGE', -1], '23514'],
      ['INSERT INTO "SupplierInvoiceLineAdjustment" (id, "invoiceLineId", sequence, kind, "netAmount") VALUES ($1,$2,$3,$4,$5)', ['nan', 'new', 3, 'CHARGE', 'NaN'], '23514'],
      ['INSERT INTO "SupplierInvoiceLineAdjustment" (id, "invoiceLineId", sequence, kind, "netAmount") VALUES ($1,$2,$3,$4,$5)', ['duplicate', 'new', 1, 'CHARGE', 1], '23505'],
      ['INSERT INTO "SupplierInvoiceLineAdjustment" (id, "invoiceLineId", sequence, kind, "netAmount") VALUES ($1,$2,$3,$4,$5)', ['orphan', 'missing', 1, 'CHARGE', 1], '23503'],
      ['DELETE FROM "SupplierInvoiceLine" WHERE id = $1', ['new'], '23503'],
    ];
    for (const [sql, params, code] of failures) {
      await client.query('SAVEPOINT invalid_case');
      await assert.rejects(client.query(sql, params), (error: { code?: string }) => error.code === code);
      await client.query('ROLLBACK TO SAVEPOINT invalid_case');
    }
    process.stdout.write('PASS: additive migration, preserved invoice amount, separate adjustments and 5 database safeguards. All test changes rolled back.\n');
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
}
void main().catch(() => { process.stderr.write('Invoice adjustment migration rehearsal failed; check local database configuration and migration.\n'); process.exitCode = 1; });
