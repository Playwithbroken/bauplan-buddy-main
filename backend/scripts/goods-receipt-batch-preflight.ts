import type { Client } from 'pg';

export const GOODS_RECEIPT_BATCH_MIGRATION = '20260928010000_goods_receipt_batch';

/** Read-only guard for an unapplied migration. Does not repair or mark migrations. */
export async function assertGoodsReceiptBatchUpgradeReady(client: Client, schema: string) {
  const objects = await client.query<{ name: string }>(
    `SELECT c.relname AS name FROM pg_catalog.pg_class c
     JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = $1 AND c.relname = ANY($2::text[])`,
    [schema, ['GoodsReceiptBatch', 'GoodsReceiptBatch_pkey', 'GoodsReceiptBatch_organizationId_id_key',
      'GoodsReceiptBatch_organizationId_documentInboxItemId_key']],
  );
  const columns = await client.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = $1 AND table_name = 'GoodsReceipt' AND column_name = 'batchId'`, [schema],
  );
  if (objects.rows.length || columns.rows.length) {
    throw new Error('[migration-preflight] BLOCKED: goods receipt batch objects already exist without a completed migration. Inspect partial deployment/schema drift; do not overwrite or automatically reconcile.');
  }
}
