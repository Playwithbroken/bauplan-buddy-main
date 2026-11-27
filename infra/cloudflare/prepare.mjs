import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import {
  infrastructureDirectory, workspaceDirectory, loadSettings, buildOptions,
  isolatedBuildEnvironment, securityHeaders, assertOwnedBuildPath, artifactFingerprint,
  frontendEnvironment, hostingConfigurationFingerprint,
} from './staging.mjs';
import { loadStagingTopology } from './topology.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

const [command, target, ...extra] = process.argv.slice(2);
try {
  if (!['check', 'build', 'check-artifact'].includes(command) || !['lab', 'staging'].includes(target) || extra.length) {
    throw new Error('Aufruf: node prepare.mjs check|build|check-artifact lab|staging. Kein Deployment.');
  }
  const settings = await loadSettings(target);
  const wranglerConfigurationSha256 = await hostingConfigurationFingerprint(target);
  const topology = target === 'staging' ? await loadStagingTopology(settings) : null;
  const options = buildOptions(settings, target);
  await assertOwnedBuildPath(target);
  if (command === 'check') {
    console.log(JSON.stringify({ target, publicConfigurationValid: true,
      ...(topology ? { topology } : {}), backendIsolationVerified: false, deployed: false }));
  } else if (command === 'check-artifact') {
    const report = JSON.parse(await readFile(path.join(infrastructureDirectory, '.build', `${target}-report.json`), 'utf8'));
    const fingerprint = await artifactFingerprint(options.build.outDir);
    if (report.target !== target || fingerprint.sha256 !== report.artifact.sha256 ||
        report.configurationSha256 !== digest(settings) ||
        report.frontendEnvironmentSha256 !== digest(frontendEnvironment(settings, target)) ||
        report.wranglerConfigurationSha256 !== wranglerConfigurationSha256 ||
        report.topologyConfigurationSha256 !== (topology?.topologyConfigurationSha256 ?? null)) {
      throw new Error('Build oder Konfiguration ist verändert: neu bauen, keine alten Artefakte verwenden.');
    }
    console.log(JSON.stringify({ target, artifactVerified: true, deployed: false }));
  } else {
    const environmentBefore = { ...process.env };
    const isolated = isolatedBuildEnvironment(environmentBefore, settings, target);
    for (const key of Object.keys(process.env)) if (key.toUpperCase().startsWith('VITE_')) delete process.env[key];
    Object.assign(process.env, isolated);
    process.chdir(workspaceDirectory);
    try {
      const { build } = await import('vite');
      await build(options);
    } finally {
      for (const key of Object.keys(process.env)) if (key.toUpperCase().startsWith('VITE_')) delete process.env[key];
      Object.assign(process.env, environmentBefore);
    }
    const destination = options.build.outDir;
    await mkdir(destination, { recursive: true });
    for (const file of ['favicon.ico', 'manifest.json', 'placeholder.svg', 'grid.svg']) {
      await copyFile(path.join(workspaceDirectory, 'public', file), path.join(destination, file));
    }
    await copyFile(path.join(infrastructureDirectory, 'staging-sw.js'), path.join(destination, 'sw.js'));
    const html = await readFile(path.join(destination, 'index.html'), 'utf8');
    await writeFile(path.join(destination, '_headers'), securityHeaders(settings, html));
    await writeFile(path.join(destination, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
    await writeFile(path.join(destination, '.assetsignore'), '**/*.map\n.env*\n**/.env*\n**/*.env\n**/*.local.json\n**/*.sql\n**/*.bak\n**/*.pem\n**/*.key\n**/*.p12\n**/*.pfx\napi/\n');
    const artifact = await artifactFingerprint(destination);
    const report = { target, generatedAt: new Date().toISOString(), artifact,
      configurationSha256: digest(settings),
      frontendEnvironmentSha256: digest(frontendEnvironment(settings, target)),
      wranglerConfigurationSha256,
      topologyConfigurationSha256: topology?.topologyConfigurationSha256 ?? null,
      backendIsolationVerified: false, deployed: false };
    await writeFile(path.join(infrastructureDirectory, '.build', `${target}-report.json`), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report));
  }
} catch (error) {
  // Validation messages never include supplied keys, credentials or URL queries.
  console.error(`[cloudflare-staging] ${error.message}`);
  process.exitCode = 1;
}
