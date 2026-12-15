import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createStaticAndApiServer } from '../../packaging/windows/argus-host.mjs';

describe('ARGUS OS Standalone Windows Production Host', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    for (const fn of cleanups.splice(0)) {
      await fn();
    }
  });

  it('serves production UI and live /_argus_api/* endpoints in an isolated dataDir', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'argus-host-test-'));
    const distDir = path.join(tmpDir, 'dist');
    const dataDir = path.join(tmpDir, 'data');
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><title>ARGUS OS Test</title>', 'utf8');

    const server = createStaticAndApiServer(distDir, dataDir);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;

    cleanups.push(
      () =>
        new Promise<void>((resolve) => {
          server.close(() => {
            fs.rmSync(tmpDir, { recursive: true, force: true });
            resolve();
          });
        })
    );

    const htmlRes = await fetch(`http://127.0.0.1:${port}/`);
    expect(htmlRes.status).toBe(200);
    expect(await htmlRes.text()).toContain('ARGUS OS Test');

    const stateRes = await fetch(`http://127.0.0.1:${port}/_argus_api/state`);
    expect(stateRes.status).toBe(200);
    const stateJson = (await stateRes.json()) as { preferences: { defaultBrowser: string; accentColor: string } };
    expect(stateJson.preferences.defaultBrowser).toBe('firefox');
    expect(stateJson.preferences.accentColor).toBe('#9f1239');
    expect(fs.existsSync(path.join(dataDir, 'argus-dev-state.json'))).toBe(true);

    const hostRes = await fetch(`http://127.0.0.1:${port}/_argus_api/host/metrics`);
    expect(hostRes.status).toBe(200);
    const hostJson = (await hostRes.json()) as { hostname: string; cpuCount: number };
    expect(hostJson.hostname.length).toBeGreaterThan(0);
    expect(hostJson.cpuCount).toBeGreaterThan(0);

    // Path traversal attempt falls back safely to index.html, never reading host files
    const travRes = await fetch(`http://127.0.0.1:${port}/../../package.json`);
    expect(travRes.status).toBe(200);
    expect(await travRes.text()).toContain('ARGUS OS Test');
  });
});
