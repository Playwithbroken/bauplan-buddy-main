export function wranglerArguments(command, target, extra = []) {
  if (extra.length || !['lab', 'staging'].includes(target)) throw new Error('Unzulässiges CLI-Ziel oder zusätzliche Argumente.');
  const config = target === 'lab' ? 'wrangler.lab.jsonc' : 'wrangler.jsonc';
  if (command === 'dry-run') return ['deploy', '--config', config, '--dry-run'];
  if (command === 'dev' && target === 'lab') {
    return ['dev', '--config', config, '--local', '--ip', '127.0.0.1', '--port', '8787'];
  }
  throw new Error('Nur ein lokaler Probelauf oder das lokale lab ist freigegeben; kein Live-Deployment.');
}
