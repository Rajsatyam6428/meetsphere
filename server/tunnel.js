import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { bin as defaultCloudflaredBin, install as installCloudflared, Tunnel, use as useCloudflared } from 'cloudflared';
import { getTunnelConfig } from './store.js';

export const DEFAULT_PUBLIC_ORIGIN = 'https://meetsphere.com';

let activeTunnel = null;
let tunnelKind = null;
let publicUrl = null;
let startingPromise = null;
let lastError = null;

const SSH_TUNNEL_URL_REGEX = /https:\/\/[a-z0-9.-]+\.(?:lhr\.life|localhost\.run)/i;

function resolveCloudflaredBinPath() {
  const unpacked = defaultCloudflaredBin.replace('app.asar', 'app.asar.unpacked');
  if (fs.existsSync(unpacked)) return unpacked;
  if (fs.existsSync(defaultCloudflaredBin)) return defaultCloudflaredBin;
  const fallbackDir = process.env.MEETSPHERE_DATA_DIR || os.tmpdir();
  const exeName = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
  return path.join(fallbackDir, exeName);
}

export function getTunnelStatus() {
  const cfg = getTunnelConfig();
  const token = process.env.CLOUDFLARED_TUNNEL_TOKEN || cfg.namedTunnelToken || '';
  const canonicalUrl = cfg.customDomain || DEFAULT_PUBLIC_ORIGIN;
  return {
    active: Boolean(activeTunnel && publicUrl),
    starting: Boolean(startingPromise),
    publicUrl: publicUrl || (token ? canonicalUrl : null),
    canonicalUrl,
    namedTunnelConfigured: Boolean(token),
    provider: tunnelKind,
    error: lastError,
  };
}

export function stopTunnel() {
  if (activeTunnel) {
    try {
      if (typeof activeTunnel.stop === 'function') {
        activeTunnel.stop();
      } else if (typeof activeTunnel.kill === 'function') {
        activeTunnel.kill('SIGTERM');
      }
    } catch {
      // ignore
    }
    activeTunnel = null;
  }
  tunnelKind = null;
  publicUrl = null;
  startingPromise = null;
  lastError = null;
  return getTunnelStatus();
}

async function ensureCloudflaredBin() {
  const binPath = resolveCloudflaredBinPath();
  if (!fs.existsSync(binPath)) {
    fs.mkdirSync(path.dirname(binPath), { recursive: true });
    await installCloudflared(binPath);
  }
  useCloudflared(binPath);
  return binPath;
}

async function startNamedCloudflareTunnel(token, canonicalUrl) {
  const binPath = await ensureCloudflaredBin();
  return new Promise((resolve, reject) => {
    const child = spawn(
      binPath,
      ['tunnel', '--no-autoupdate', 'run', '--token', token],
      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
    );
    activeTunnel = child;
    tunnelKind = 'cloudflare-named';
    publicUrl = canonicalUrl || DEFAULT_PUBLIC_ORIGIN;

    let settled = false;
    const readyTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(getTunnelStatus());
      }
    }, 3000);

    const onLog = (chunk) => {
      const txt = chunk.toString('utf8');
      if (/Registered tunnel connection/i.test(txt) && !settled) {
        settled = true;
        clearTimeout(readyTimer);
        resolve(getTunnelStatus());
      }
    };
    child.stdout.on('data', onLog);
    child.stderr.on('data', onLog);

    child.on('error', (err) => {
      clearTimeout(readyTimer);
      if (!settled) {
        settled = true;
        stopTunnel();
        reject(err);
      }
    });

    child.on('exit', (code) => {
      clearTimeout(readyTimer);
      if (activeTunnel === child) {
        activeTunnel = null;
        publicUrl = null;
        tunnelKind = null;
      }
      if (!settled) {
        settled = true;
        reject(new Error(`Named tunnel exited (code ${code ?? 'unknown'}). Check tunnel token.`));
      }
    });
  });
}

async function startCloudflareTunnel(port) {
  await ensureCloudflaredBin();

  return new Promise((resolve, reject) => {
    const cfTunnel = Tunnel.quick(`http://127.0.0.1:${port}`);
    activeTunnel = cfTunnel;
    tunnelKind = 'cloudflare';

    let settled = false;
    let urlFound = null;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        stopTunnel();
        reject(new Error('Timed out starting Cloudflare Quick Tunnel.'));
      }
    }, 25000);

    cfTunnel.on('url', (url) => {
      urlFound = url;
      publicUrl = url;
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(getTunnelStatus());
      }
    });

    cfTunnel.on('error', (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        stopTunnel();
        reject(err);
      }
    });

    cfTunnel.on('exit', (code) => {
      clearTimeout(timer);
      if (activeTunnel === cfTunnel) {
        activeTunnel = null;
        publicUrl = null;
        tunnelKind = null;
      }
      if (!settled && !urlFound) {
        settled = true;
        reject(new Error(`Cloudflare tunnel exited (code ${code ?? 'unknown'}).`));
      }
    });
  });
}

function startSshFallbackTunnel(port) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'ssh',
      [
        '-T',
        '-o',
        'StrictHostKeyChecking=no',
        '-o',
        'ExitOnForwardFailure=yes',
        '-o',
        'ServerAliveInterval=30',
        '-o',
        'ConnectTimeout=10',
        '-R',
        `80:127.0.0.1:${port}`,
        'nokey@localhost.run',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
    );

    activeTunnel = child;
    tunnelKind = 'ssh';
    let settled = false;
    let errBuf = '';

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        stopTunnel();
        reject(new Error('Timed out waiting for public tunnel URL.'));
      }
    }, 18000);

    const handleOutput = (chunk) => {
      const text = chunk.toString('utf8');
      const match = text.match(SSH_TUNNEL_URL_REGEX);
      if (match && !match[0].includes('admin.localhost.run') && !settled) {
        settled = true;
        clearTimeout(timer);
        publicUrl = match[0];
        resolve(getTunnelStatus());
      }
    };

    child.stdout.on('data', handleOutput);
    child.stderr.on('data', (chunk) => {
      errBuf += chunk.toString('utf8');
      handleOutput(chunk);
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        stopTunnel();
        reject(err);
      }
    });

    child.on('exit', (code) => {
      clearTimeout(timer);
      if (activeTunnel === child) {
        activeTunnel = null;
        publicUrl = null;
        tunnelKind = null;
      }
      if (!settled) {
        settled = true;
        reject(new Error(errBuf.trim() || `SSH tunnel closed (code ${code ?? 'unknown'}).`));
      }
    });
  });
}

export function startTunnel(port) {
  if (activeTunnel && publicUrl) {
    return Promise.resolve(getTunnelStatus());
  }
  if (startingPromise) {
    return startingPromise;
  }

  lastError = null;

  startingPromise = (async () => {
    const cfg = getTunnelConfig();
    const token = process.env.CLOUDFLARED_TUNNEL_TOKEN || cfg.namedTunnelToken || '';
    const canonicalUrl = cfg.customDomain || DEFAULT_PUBLIC_ORIGIN;

    if (token) {
      try {
        const status = await startNamedCloudflareTunnel(token, canonicalUrl);
        startingPromise = null;
        return status;
      } catch (err) {
        startingPromise = null;
        lastError = err?.message || 'Unable to start fixed named tunnel.';
        throw new Error(lastError);
      }
    }

    try {
      const status = await startCloudflareTunnel(port);
      startingPromise = null;
      return status;
    } catch (cfErr) {
      try {
        const fallback = await startSshFallbackTunnel(port);
        startingPromise = null;
        return fallback;
      } catch (sshErr) {
        startingPromise = null;
        lastError = cfErr?.message || sshErr?.message || 'Unable to start public tunnel.';
        throw new Error(lastError);
      }
    }
  })();

  return startingPromise;
}

process.on('exit', () => {
  stopTunnel();
});
