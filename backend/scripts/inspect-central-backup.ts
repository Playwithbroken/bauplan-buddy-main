import { inspectBackupDirectory } from './central-backup-inventory';

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== '--directory' || !args[1]?.trim()) {
    console.error('Usage: pnpm --dir backend backup:inspect --directory <explicit-backup-directory>');
    process.exitCode = 1;
    return;
  }
  const report = await inspectBackupDirectory(args[1]);
  console.log(JSON.stringify(report, null, 2));
  // 0 = clean metadata inventory with candidates, NOT authenticated/restore-tested.
  // 2 = operator attention (including empty directory), 1 = invocation/IO error.
  process.exitCode = report.attentionEntries || !report.archiveCandidates ? 2 : 0;
}

main().catch(() => {
  console.error('backup_inventory_failed: directory could not be inspected completely; no files changed');
  process.exitCode = 1;
});
