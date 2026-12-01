/**
 * Temporary public tunnel for sharing the local preview server.
 *
 *   node scripts/tunnel.mjs [port] [provider]
 *
 * provider:
 *   cf      Cloudflare quick tunnel (default; stable random URL, no interstitial).
 *           Needs .toolchain/cloudflared.exe.
 *   lhr     localhost.run over SSH. No account, but the free domain rotates.
 *   serveo  Serveo over SSH. Stable URL, shows a one-time safety page.
 *   pinggy  Pinggy over SSH.
 *
 * The public URL is printed and also written to `.toolchain/tunnel-url.txt`.
 * Stop with Ctrl+C.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = process.argv[2] ?? '4173';
const provider = (process.argv[3] ?? 'cf').toLowerCase();
const outFile = resolve(root, '.toolchain', 'tunnel-url.txt');
mkdirSync(resolve(root, '.toolchain'), { recursive: true });

const sshBase = [
  '-T',
  '-o', 'StrictHostKeyChecking=accept-new',
  '-o', 'ServerAliveInterval=30',
  '-o', 'ServerAliveCountMax=3',
  '-o', 'ExitOnForwardFailure=yes',
  '-R', `80:127.0.0.1:${port}`,
];

const providers = {
  cf: {
    command: resolve(root, '.toolchain', 'cloudflared.exe'),
    args: [
      'tunnel',
      '--url', `http://127.0.0.1:${port}`,
      '--no-autoupdate',
      '--loglevel', 'info',
    ],
    url: /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i,
    hint: 'Download cloudflared.exe into .toolchain/ first (see BUILD_ANDROID.md).',
  },
  lhr: {
    command: 'ssh',
    args: [...sshBase, 'nokey@localhost.run'],
    url: /https:\/\/[a-z0-9-]+\.app\.lhr\.life/i,
  },
  serveo: {
    command: 'ssh',
    args: [...sshBase, 'serveo.net'],
    url: /https:\/\/[a-z0-9-]+\.serveousercontent\.com/i,
  },
  pinggy: {
    command: 'ssh',
    args: [...sshBase, 'a.pinggy.io'],
    url: /https:\/\/[a-z0-9-]+\.(?:free\.pinggy\.link|pinggy\.link|a\.pinggy\.io)/i,
  },
};

const selected = providers[provider];
if (!selected) {
  console.error(`Unknown provider "${provider}". Use cf, lhr, serveo or pinggy.`);
  process.exit(1);
}
if (provider === 'cf' && !existsSync(selected.command)) {
  console.error(`cloudflared not found at ${selected.command}`);
  if (selected.hint) console.error(selected.hint);
  process.exit(1);
}

const child = spawn(selected.command, selected.args, { stdio: ['ignore', 'pipe', 'pipe'] });

let buffer = '';
let announced = false;

const onData = (chunk) => {
  const text = chunk.toString().replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '');
  buffer += text;
  process.stdout.write(text);
  if (!announced) {
    const match = buffer.match(selected.url);
    if (match) {
      announced = true;
      writeFileSync(outFile, `${match[0]}\n`, 'utf8');
      console.log(`\n[tunnel] ${match[0]}\n[tunnel] written to ${outFile}`);
    }
  }
};

child.stdout.on('data', onData);
child.stderr.on('data', onData);
child.on('error', (err) => {
  console.error(`[tunnel] failed to start ${selected.command}: ${err.message}`);
  process.exit(1);
});
child.on('exit', (code) => {
  console.log(`\n[tunnel] exited with code ${code}`);
  process.exit(code ?? 0);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
