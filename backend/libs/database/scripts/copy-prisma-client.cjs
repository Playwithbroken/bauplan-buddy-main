const fs = require('node:fs');
const path = require('node:path');

const packageRoot = path.resolve(__dirname, '..');
const source = path.join(packageRoot, 'src', 'generated');
const destination = path.join(packageRoot, 'dist', 'generated');

if (!fs.existsSync(path.join(source, 'package.json'))) {
  throw new Error(
    'Generated Prisma client is missing. Run prisma generate before copying.',
  );
}
if (
  !source.startsWith(`${packageRoot}${path.sep}`) ||
  !destination.startsWith(`${packageRoot}${path.sep}`)
) {
  throw new Error('Refusing to copy Prisma client outside database package.');
}

fs.rmSync(destination, { recursive: true, force: true });
fs.cpSync(source, destination, { recursive: true, force: true });
process.stdout.write('[database-build] Copied generated Prisma client to dist.\n');
