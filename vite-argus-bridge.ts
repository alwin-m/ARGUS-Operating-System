import dns from 'node:dns/promises';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Plugin } from 'vite';

const execFileAsync = promisify(execFile);

const DEV_STATE_FILE = path.resolve(process.cwd(), 'argus-dev-state.json');
const TRASH_DIR = path.resolve(process.cwd(), '.argus-recycle-bin');

interface DevState {
  preferences: Record<string, unknown>;
  shortcuts: Array<Record<string, unknown>>;
  pinnedApps: string[];
  workspaces: Array<{ id: string; name: string; sortOrder: number }>;
  notifications: Array<Record<string, unknown>>;
  bookmarks: Array<{ id: string; title: string; url: string }>;
}

const DEFAULT_STATE: DevState = {
  preferences: {
    theme: 'argus-dark',
    accentColor: '#9f1239',
    wallpaperId: 'argus-crimson',
    wallpaperMode: 'fill',
    wallpaperCustomPath: null,
    dockPosition: 'left',
    dockSize: 52,
    dockAutohide: false,
    iconSize: 'medium',
    clock24h: true,
    fontSize: 13,
    defaultBrowser: 'firefox',
    searchEngine: 'google',
    homepage: 'https://www.google.com',
    activeWorkspaceId: 'ws-1',
  },
  shortcuts: [
    { id: 'sc-terminal', label: 'Linux Terminal', kind: 'app', target: 'terminal', icon: 'terminal', x: 28, y: 24 },
    { id: 'sc-files', label: 'File Explorer', kind: 'app', target: 'files', icon: 'folder', x: 28, y: 124 },
    { id: 'sc-linux', label: 'Linux Environment', kind: 'app', target: 'linux-manager', icon: 'server', x: 28, y: 224 },
    { id: 'sc-browser', label: 'Firefox Browser', kind: 'app', target: 'browser', icon: 'globe', x: 28, y: 324 },
  ],
  pinnedApps: [
    'files',
    'terminal',
    'browser',
    'linux-manager',
    'system-monitor',
    'security-center',
    'network-manager',
    'settings',
  ],
  workspaces: [
    { id: 'ws-1', name: 'Workspace 1', sortOrder: 0 },
    { id: 'ws-2', name: 'Linux Dev', sortOrder: 1 },
  ],
  notifications: [
    {
      id: 'nt-welcome',
      title: 'ARGUS OS Initialized',
      body: 'Desktop environment loaded. Check Linux Environment for WSL2 status.',
      level: 'info',
      createdAt: new Date().toISOString(),
      read: false,
    },
  ],
  bookmarks: [
    { id: 'bm-1', title: 'Ubuntu Tutorials', url: 'https://ubuntu.com/tutorials' },
    { id: 'bm-2', title: 'Microsoft WSL Documentation', url: 'https://learn.microsoft.com/en-us/windows/wsl/' },
  ],
};

function readDevState(): DevState {
  try {
    if (fs.existsSync(DEV_STATE_FILE)) {
      return JSON.parse(fs.readFileSync(DEV_STATE_FILE, 'utf8')) as DevState;
    }
  } catch {
    // Fallback to defaults if corrupted
  }
  fs.writeFileSync(DEV_STATE_FILE, JSON.stringify(DEFAULT_STATE, null, 2), 'utf8');
  return structuredClone(DEFAULT_STATE);
}

function writeDevState(state: DevState): void {
  fs.writeFileSync(DEV_STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function decodeWslBuffer(buf: Buffer): string {
  if (buf.length >= 2 && ((buf[0] === 0xff && buf[1] === 0xfe) || buf.includes(0))) {
    return buf.toString('utf16le').replace(/^\ufeff/, '').replace(/\0/g, '').trim();
  }
  return buf.toString('utf8').trim();
}

function parseWslList(raw: string) {
  const distros: Array<{ name: string; state: string; version: number; isDefault: boolean }> = [];
  for (const line of raw.split(/\r?\n/).slice(1)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const isDefault = trimmed.startsWith('*');
    const parts = trimmed.replace(/^\*/, '').trim().split(/\s+/);
    if (parts.length >= 3) {
      const version = Number.parseInt(parts[parts.length - 1], 10) || 2;
      const state = parts[parts.length - 2];
      const name = parts.slice(0, -2).join(' ');
      distros.push({ name, state, version, isDefault });
    }
  }
  return distros;
}

async function detectWsl() {
  try {
    const res = await execFileAsync('wsl.exe', ['--status'], {
      encoding: 'buffer',
      env: { ...process.env, WSL_UTF8: '1' },
    });
    const outText = decodeWslBuffer(res.stdout as unknown as Buffer);
    if (outText.toLowerCase().includes('is not installed')) {
      return {
        wslExecutableFound: true,
        wslInstalled: false,
        wsl2Supported: false,
        ubuntuInstalled: false,
        defaultDistro: null,
        distros: [],
        statusMessage: outText,
        setupRequiredReason:
          "Run 'wsl --install -d Ubuntu' in an Administrator PowerShell window, reboot Windows if prompted, then click Retry Detection.",
      };
    }
    let distros: Array<{ name: string; state: string; version: number; isDefault: boolean }> = [];
    try {
      const listRes = await execFileAsync('wsl.exe', ['--list', '--verbose'], {
        encoding: 'buffer',
        env: { ...process.env, WSL_UTF8: '1' },
      });
      distros = parseWslList(decodeWslBuffer(listRes.stdout as unknown as Buffer));
    } catch {
      distros = [];
    }
    const defaultDistro = distros.find((d) => d.isDefault)?.name ?? distros[0]?.name ?? null;
    const ubuntuInstalled = distros.some((d) => d.name.toLowerCase().includes('ubuntu'));
    return {
      wslExecutableFound: true,
      wslInstalled: true,
      wsl2Supported: true,
      ubuntuInstalled,
      defaultDistro,
      distros,
      statusMessage: outText || 'WSL2 is active.',
      setupRequiredReason: ubuntuInstalled
        ? null
        : "WSL2 is enabled, but Ubuntu is not installed. Run 'wsl --install -d Ubuntu'.",
    };
  } catch (err: unknown) {
    const e = err as { stdout?: Buffer; stderr?: Buffer; message?: string };
    const msg = decodeWslBuffer(e.stderr ?? e.stdout ?? Buffer.from(e.message ?? 'WSL check failed'));
    return {
      wslExecutableFound: fs.existsSync('C:\\Windows\\System32\\wsl.exe'),
      wslInstalled: false,
      wsl2Supported: false,
      ubuntuInstalled: false,
      defaultDistro: null,
      distros: [],
      statusMessage: msg || 'Windows Subsystem for Linux is not installed.',
      setupRequiredReason:
        "Run 'wsl --install -d Ubuntu' in an Administrator PowerShell window, reboot Windows if prompted, then click Retry Detection.",
    };
  }
}

function detectFirefox() {
  const localApp = process.env.LOCALAPPDATA ?? '';
  const candidates = [
    'C:\\Program Files\\Mozilla Firefox\\firefox.exe',
    'C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe',
    path.join(localApp, 'Mozilla Firefox', 'firefox.exe'),
  ];
  for (const exe of candidates) {
    if (fs.existsSync(exe)) {
      return {
        installed: true,
        executablePath: exe,
        version: null,
        installGuidance: 'Mozilla Firefox is installed and ready to launch.',
      };
    }
  }
  return {
    installed: false,
    executablePath: null,
    version: null,
    installGuidance:
      "Mozilla Firefox is not installed on Windows. Install from https://www.mozilla.org/firefox/ or via 'winget install Mozilla.Firefox'.",
  };
}

function isProtectedPath(target: string): boolean {
  const lower = path.resolve(target).toLowerCase();
  const blocked = ['c:\\windows', 'c:\\program files', 'c:\\program files (x86)', 'c:\\programdata'];
  return blocked.some((p) => lower === p || lower.startsWith(`${p}\\`));
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export function argusDevBridgePlugin(): Plugin {
  return {
    name: 'argus-dev-bridge',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/_argus_api/')) {
          next();
          return;
        }
        const route = req.url.split('?')[0].replace('/_argus_api/', '');
        try {
          const body = req.method === 'POST' ? await readJsonBody(req) : {};
          if (route === 'state' && req.method === 'GET') {
            sendJson(res, 200, readDevState());
            return;
          }
          if (route === 'preferences' && req.method === 'POST') {
            const state = readDevState();
            state.preferences = body.prefs as Record<string, unknown>;
            writeDevState(state);
            sendJson(res, 200, { ok: true });
            return;
          }
          if (route === 'shortcuts' && req.method === 'POST') {
            const state = readDevState();
            state.shortcuts = body.shortcuts as Array<Record<string, unknown>>;
            writeDevState(state);
            sendJson(res, 200, { ok: true });
            return;
          }
          if (route === 'pins' && req.method === 'POST') {
            const state = readDevState();
            state.pinnedApps = body.pins as string[];
            writeDevState(state);
            sendJson(res, 200, { ok: true });
            return;
          }
          if (route === 'workspaces' && req.method === 'POST') {
            const state = readDevState();
            state.workspaces = body.workspaces as Array<{ id: string; name: string; sortOrder: number }>;
            writeDevState(state);
            sendJson(res, 200, { ok: true });
            return;
          }
          if (route === 'wsl/status') {
            sendJson(res, 200, await detectWsl());
            return;
          }
          if (route === 'wsl/exec') {
            const distro = String(body.distro ?? '');
            const command = String(body.command ?? '');
            if (!distro || !command) {
              sendJson(res, 400, { error: 'Distro and command required' });
              return;
            }
            const out = await execFileAsync('wsl.exe', ['-d', distro, '--', 'bash', '-lc', command], {
              encoding: 'buffer',
              env: { ...process.env, WSL_UTF8: '1' },
            });
            sendJson(res, 200, {
              distro,
              command,
              exitCode: 0,
              stdout: decodeWslBuffer(out.stdout as unknown as Buffer),
              stderr: decodeWslBuffer(out.stderr as unknown as Buffer),
            });
            return;
          }
          if (route === 'host/metrics') {
            const home = os.homedir();
            const totalMb = Math.round(os.totalmem() / (1024 * 1024));
            const freeMb = Math.round(os.freemem() / (1024 * 1024));
            sendJson(res, 200, {
              hostname: os.hostname(),
              osName: os.type(),
              osVersion: os.release(),
              cpuCount: os.cpus().length,
              cpuUsagePercent: Number(((os.loadavg()[0] || 0.25) * 10).toFixed(1)),
              memoryUsedMb: totalMb - freeMb,
              memoryTotalMb: totalMb,
              userHome: home,
              desktopDir: path.join(home, 'Desktop'),
              documentsDir: path.join(home, 'Documents'),
              downloadsDir: path.join(home, 'Downloads'),
            });
            return;
          }
          if (route === 'firefox/status') {
            sendJson(res, 200, detectFirefox());
            return;
          }
          if (route === 'firefox/integration') {
            const win = detectFirefox();
            const wsl = await detectWsl();
            const profiles: Array<{ name: string; path: string; isDefault: boolean; environment: 'linux' | 'windows' }> = [];
            const parseIni = (raw: string, env: 'linux' | 'windows') => {
              let name = '';
              let p = '';
              let isDef = false;
              let inProf = false;
              const flush = () => {
                if (name && p) profiles.push({ name, path: p, isDefault: isDef, environment: env });
                name = '';
                p = '';
                isDef = false;
              };
              for (const line of raw.split(/\r?\n/)) {
                const t = line.trim();
                if (t.startsWith('[') && t.endsWith(']')) {
                  if (inProf) flush();
                  inProf = t.startsWith('[Profile');
                } else if (inProf && t.includes('=')) {
                  const [k, ...rest] = t.split('=');
                  const val = rest.join('=').trim();
                  if (k.trim() === 'Name') name = val;
                  if (k.trim() === 'Path') p = val;
                  if (k.trim() === 'Default') isDef = val === '1';
                }
              }
              if (inProf) flush();
            };

            const appdata = process.env.APPDATA ?? '';
            const winIni = path.join(appdata, 'Mozilla', 'Firefox', 'profiles.ini');
            if (appdata && fs.existsSync(winIni)) {
              parseIni(fs.readFileSync(winIni, 'utf8'), 'windows');
            }

            let linux = {
              wslAvailable: false,
              distro: wsl.defaultDistro,
              installed: false,
              binaryPath: null as string | null,
              version: null as string | null,
              wslgReady: false,
              isDefaultBrowser: false,
              defaultBrowserDesktop: null as string | null,
              mimeHttpHandler: null as string | null,
              guidance:
                'WSL2 Linux environment is not installed yet. Enable WSL2 + Ubuntu first to run native Linux Firefox via WSLg.',
            };

            if (wsl.wslInstalled && wsl.defaultDistro) {
              try {
                const probeCmd =
                  'echo "BIN=$(command -v firefox 2>/dev/null || true)"; ' +
                  'echo "VER=$(firefox --version 2>/dev/null || true)"; ' +
                  'echo "WSLG=$( [ -n "${WAYLAND_DISPLAY:-}${DISPLAY:-}" ] && echo yes || echo no )"; ' +
                  'echo "DEF=$(xdg-settings get default-web-browser 2>/dev/null || true)"; ' +
                  'echo "MIME=$(xdg-mime query default x-scheme-handler/https 2>/dev/null || true)"';
                const out = await execFileAsync('wsl.exe', ['-d', wsl.defaultDistro, '--', 'bash', '-lc', probeCmd], {
                  encoding: 'buffer',
                  env: { ...process.env, WSL_UTF8: '1' },
                });
                const text = decodeWslBuffer(out.stdout as unknown as Buffer);
                const map: Record<string, string> = {};
                for (const l of text.split(/\r?\n/)) {
                  const idx = l.indexOf('=');
                  if (idx > 0) map[l.slice(0, idx)] = l.slice(idx + 1).trim();
                }
                const installed = Boolean(map.BIN);
                if (installed) {
                  try {
                    const iniOut = await execFileAsync(
                      'wsl.exe',
                      ['-d', wsl.defaultDistro, '--', 'bash', '-lc', 'cat ~/.mozilla/firefox/profiles.ini 2>/dev/null || true'],
                      { encoding: 'buffer', env: { ...process.env, WSL_UTF8: '1' } }
                    );
                    parseIni(decodeWslBuffer(iniOut.stdout as unknown as Buffer), 'linux');
                  } catch {
                    // ignore missing profiles.ini
                  }
                }
                linux = {
                  wslAvailable: true,
                  distro: wsl.defaultDistro,
                  installed,
                  binaryPath: map.BIN || null,
                  version: map.VER || null,
                  wslgReady: map.WSLG === 'yes',
                  isDefaultBrowser: (map.DEF ?? '').toLowerCase().includes('firefox'),
                  defaultBrowserDesktop: map.DEF || null,
                  mimeHttpHandler: map.MIME || null,
                  guidance: installed
                    ? `Linux Firefox is installed in ${wsl.defaultDistro}.`
                    : `Firefox is not installed in ${wsl.defaultDistro} yet. Use 'Install Firefox in Linux' to run setup-firefox-default.sh.`,
                };
              } catch (err: unknown) {
                linux = {
                  ...linux,
                  wslAvailable: true,
                  guidance: `Failed probing ${wsl.defaultDistro}: ${err instanceof Error ? err.message : String(err)}`,
                };
              }
            }

            const preferredTarget =
              linux.installed && linux.wslgReady ? 'linux-wslg' : win.installed ? 'windows-host' : 'unavailable';

            sendJson(res, 200, {
              linux,
              windows: {
                installed: win.installed,
                executablePath: win.executablePath,
                version: win.version,
                guidance: win.installGuidance,
              },
              preferredTarget,
              profiles,
            });
            return;
          }
          if (route === 'firefox/launch-argus') {
            const requested = String(body.target ?? 'auto');
            const targetUrl = typeof body.url === 'string' && /^https?:\/\//.test(body.url) ? body.url : undefined;
            const profile = typeof body.profile === 'string' && body.profile.trim() ? body.profile.trim() : undefined;
            const win = detectFirefox();
            const wsl = await detectWsl();

            const canLinux = wsl.wslInstalled && Boolean(wsl.defaultDistro);
            let resolved = requested;
            if (resolved === 'auto') {
              resolved = canLinux ? 'linux-wslg' : win.installed ? 'windows-host' : 'unavailable';
            }

            if (resolved === 'linux-wslg') {
              if (!canLinux || !wsl.defaultDistro) {
                sendJson(res, 400, { error: 'WSL2 Linux environment is not available.' });
                return;
              }
              const args = ['-d', wsl.defaultDistro, '--', 'firefox'];
              if (profile) args.push('-P', profile);
              if (targetUrl) args.push(targetUrl);
              execFile('wsl.exe', args);
              sendJson(res, 200, { message: `Launched Linux Firefox in ${wsl.defaultDistro} (WSLg)` });
              return;
            }
            if (resolved === 'windows-host') {
              if (!win.installed || !win.executablePath) {
                sendJson(res, 404, { error: win.installGuidance });
                return;
              }
              const args: string[] = [];
              if (profile) args.push('-P', profile);
              if (targetUrl) args.push(targetUrl);
              execFile(win.executablePath, args);
              sendJson(res, 200, { message: 'Launched Mozilla Firefox (Windows Host)' });
              return;
            }
            sendJson(res, 404, {
              error: 'Mozilla Firefox is not installed in WSL2 Linux or on the Windows host.',
            });
            return;
          }
          if (route === 'firefox/launch') {
            const status = detectFirefox();
            if (!status.installed || !status.executablePath) {
              sendJson(res, 404, { error: status.installGuidance });
              return;
            }
            const url = typeof body.url === 'string' && /^https?:\/\//.test(body.url) ? [body.url] : [];
            execFile(status.executablePath, url);
            sendJson(res, 200, { ok: true });
            return;
          }
          if (route === 'browser/probe') {
            const rawUrl = String(body.url ?? '');
            if (!/^https?:\/\//i.test(rawUrl)) {
              sendJson(res, 400, { error: 'Only http:// and https:// URLs are supported.' });
              return;
            }
            const started = Date.now();
            try {
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), 5000);
              const resp = await fetch(rawUrl, {
                method: 'GET',
                redirect: 'follow',
                signal: controller.signal,
              });
              clearTimeout(timer);
              const xfo = (resp.headers.get('x-frame-options') ?? '').toLowerCase();
              const csp = (resp.headers.get('content-security-policy') ?? '').toLowerCase();
              let reason: string | null = null;
              if (xfo.includes('deny') || xfo.includes('sameorigin')) {
                reason = `Site sets X-Frame-Options: ${resp.headers.get('x-frame-options')}`;
              } else if (csp.includes('frame-ancestors') && !csp.includes('frame-ancestors *')) {
                reason = 'Site restricts framing via Content-Security-Policy (frame-ancestors)';
              }
              sendJson(res, 200, {
                url: rawUrl,
                reachable: true,
                statusCode: resp.status,
                latencyMs: Date.now() - started,
                embeddableInIframe: reason === null,
                restrictionReason: reason,
                finalUrl: resp.url || rawUrl,
                error: null,
              });
            } catch (err: unknown) {
              sendJson(res, 200, {
                url: rawUrl,
                reachable: false,
                statusCode: null,
                latencyMs: Date.now() - started,
                embeddableInIframe: false,
                restrictionReason: null,
                finalUrl: rawUrl,
                error: err instanceof Error ? err.message : 'Network request failed',
              });
            }
            return;
          }
          if (route === 'browser/search') {
            const query = String(body.query ?? '').trim();
            if (!query) {
              sendJson(res, 400, { error: 'Search query required' });
              return;
            }
            const encoded = encodeURIComponent(query);
            const results: Array<{ title: string; url: string; snippet: string; source: string }> = [];

            const [ddgRes, wikiRes] = await Promise.allSettled([
              fetch(`https://api.duckduckgo.com/?q=${encoded}&format=json&no_html=1`),
              fetch(
                `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encoded}&srlimit=8&format=json`
              ),
            ]);

            if (ddgRes.status === 'fulfilled' && ddgRes.value.ok) {
              const dj = (await ddgRes.value.json()) as {
                Heading?: string;
                AbstractText?: string;
                AbstractURL?: string;
                RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
              };
              if (dj.AbstractURL && dj.AbstractText) {
                results.push({
                  title: dj.Heading || query,
                  url: dj.AbstractURL,
                  snippet: dj.AbstractText,
                  source: 'DuckDuckGo Instant Answer',
                });
              }
              for (const topic of (dj.RelatedTopics ?? []).slice(0, 4)) {
                if (topic.FirstURL && topic.Text) {
                  results.push({
                    title: topic.Text.split(' - ')[0] || topic.Text.slice(0, 60),
                    url: topic.FirstURL,
                    snippet: topic.Text,
                    source: 'DuckDuckGo Topic',
                  });
                }
              }
            }

            if (wikiRes.status === 'fulfilled' && wikiRes.value.ok) {
              const wj = (await wikiRes.value.json()) as {
                query?: { search?: Array<{ title: string; snippet: string; pageid: number }> };
              };
              for (const item of wj.query?.search ?? []) {
                const cleanSnippet = item.snippet.replace(/<[^>]+>/g, '');
                const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`;
                if (!results.some((r) => r.url === url)) {
                  results.push({
                    title: item.title,
                    url,
                    snippet: cleanSnippet,
                    source: 'Wikipedia (In-Browser Viewable)',
                  });
                }
              }
            }

            sendJson(res, 200, {
              query,
              results,
              googleUrl: `https://www.google.com/search?q=${encoded}`,
              duckduckgoUrl: `https://duckduckgo.com/?q=${encoded}`,
            });
            return;
          }
          if (route === 'browser/reader') {
            const rawUrl = String(body.url ?? '');
            if (!/^https?:\/\//i.test(rawUrl)) {
              sendJson(res, 400, { error: 'Only http:// and https:// URLs are supported.' });
              return;
            }
            try {
              const resp = await fetch(rawUrl, {
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ARGUS-OS/0.1' },
              });
              const html = await resp.text();
              const decodeHtml = (s: string) =>
                s
                  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
                  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
                  .replace(/<[^>]+>/g, ' ')
                  .replace(/&amp;/g, '&')
                  .replace(/&lt;/g, '<')
                  .replace(/&gt;/g, '>')
                  .replace(/&quot;/g, '"')
                  .replace(/&#39;/g, "'")
                  .replace(/\s+/g, ' ')
                  .trim();

              const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
              const title = titleMatch ? decodeHtml(titleMatch[1]) : rawUrl;
              const pMatches = Array.from(html.matchAll(/<(p|h1|h2|h3|li)[^>]*>([\s\S]*?)<\/\1>/gi))
                .map((m) => decodeHtml(m[2]))
                .filter((t) => t.length > 25)
                .slice(0, 35);

              const linkMatches = Array.from(html.matchAll(/<a[^>]+href=['"]([^'"]+)['"][^>]*>([\s\S]*?)<\/a>/gi))
                .map((m) => {
                  let href = m[1];
                  try {
                    href = new URL(href, rawUrl).toString();
                  } catch {
                    return null;
                  }
                  const text = decodeHtml(m[2]);
                  if (!/^https?:\/\//i.test(href) || text.length < 3) return null;
                  return { text: text.slice(0, 90), url: href };
                })
                .filter((x): x is { text: string; url: string } => x !== null)
                .slice(0, 20);

              sendJson(res, 200, {
                url: rawUrl,
                title,
                paragraphs: pMatches.length > 0 ? pMatches : ['Page returned no readable text blocks (may require JavaScript rendering).'],
                links: linkMatches,
                error: null,
              });
            } catch (err: unknown) {
              sendJson(res, 200, {
                url: rawUrl,
                title: rawUrl,
                paragraphs: [],
                links: [],
                error: err instanceof Error ? err.message : 'Failed fetching page',
              });
            }
            return;
          }
          if (route === 'browser/open-external') {
            const targetUrl = String(body.url ?? '');
            if (!/^https?:\/\//i.test(targetUrl)) {
              sendJson(res, 400, { error: 'Only http:// and https:// URLs are permitted.' });
              return;
            }
            const candidates = [
              detectFirefox().executablePath,
              'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
              'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
              'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            ].filter((p): p is string => Boolean(p && fs.existsSync(p)));
            if (candidates.length === 0) {
              sendJson(res, 404, { error: 'No external browser binary found on this Windows host.' });
              return;
            }
            const exe = candidates[0];
            const args = exe.toLowerCase().includes('firefox') ? [targetUrl] : [`--app=${targetUrl}`];
            execFile(exe, args);
            sendJson(res, 200, { ok: true, launched: path.basename(exe) });
            return;
          }
          if (route === 'security/events') {
            const limit = Number(body.limitPerChannel ?? 20);
            const channelsToQuery = ['System', 'Application', 'Security'];
            const channels: Array<{ channel: string; accessible: boolean; error: string | null; eventCount: number }> = [];
            const events: Array<{
              recordId: string;
              channel: string;
              eventId: number;
              level: string;
              provider: string;
              computer: string;
              timeCreated: string;
            }> = [];

            const extractTag = (chunk: string, tag: string) => {
              const m = chunk.match(new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`));
              return m ? m[1].trim() : '';
            };
            const extractAttr = (chunk: string, tag: string, attr: string) => {
              const m = chunk.match(new RegExp(`<${tag}[^>]*\\s${attr}=['"]([^'"]*)['"]`));
              return m ? m[1] : '';
            };
            const mapLevel = (code: string) =>
              ({ '1': 'Critical', '2': 'Error', '3': 'Warning', '4': 'Information', '0': 'Information', '5': 'Verbose' }[
                code
              ] ?? `Level ${code}`);

            for (const ch of channelsToQuery) {
              try {
                const out = await execFileAsync('wevtutil', ['qe', ch, `/c:${limit}`, '/rd:true', '/f:xml'], {
                  encoding: 'utf8',
                });
                const chunks = out.stdout.split('<Event ').slice(1);
                for (const c of chunks) {
                  events.push({
                    recordId: extractTag(c, 'EventRecordID'),
                    channel: extractTag(c, 'Channel') || ch,
                    eventId: Number.parseInt(extractTag(c, 'EventID'), 10) || 0,
                    level: mapLevel(extractTag(c, 'Level')),
                    provider: extractAttr(c, 'Provider', 'Name'),
                    computer: extractTag(c, 'Computer'),
                    timeCreated: extractAttr(c, 'TimeCreated', 'SystemTime'),
                  });
                }
                channels.push({ channel: ch, accessible: true, error: null, eventCount: chunks.length });
              } catch (err: unknown) {
                const msg = (err as { stderr?: string; message?: string }).stderr ?? (err as Error).message ?? '';
                const friendly = msg.toLowerCase().includes('access is denied')
                  ? 'Access denied (requires elevated Administrator privileges)'
                  : msg.trim() || 'Query failed';
                channels.push({ channel: ch, accessible: false, error: friendly, eventCount: 0 });
              }
            }
            events.sort((a, b) => b.timeCreated.localeCompare(a.timeCreated));
            sendJson(res, 200, { channels, events, collectedAt: new Date().toISOString() });
            return;
          }
          if (route === 'fs/list') {
            const target = String(body.path ?? process.cwd());
            const resolved = path.resolve(target);
            const items = fs.readdirSync(resolved, { withFileTypes: true });
            const entries = items
              .map((dirent) => {
                const full = path.join(resolved, dirent.name);
                try {
                  const st = fs.statSync(full);
                  return {
                    name: dirent.name,
                    path: full,
                    isDir: dirent.isDirectory(),
                    sizeBytes: dirent.isDirectory() ? 0 : st.size,
                    modifiedEpochMs: Math.round(st.mtimeMs),
                  };
                } catch {
                  return null;
                }
              })
              .filter((item): item is NonNullable<typeof item> => item !== null)
              .sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name));

            const parent = path.dirname(resolved);
            sendJson(res, 200, {
              path: resolved,
              parentPath: parent !== resolved ? parent : null,
              entries,
            });
            return;
          }
          if (route === 'fs/mkdir') {
            const parent = String(body.parent ?? '');
            const name = String(body.name ?? '').trim();
            if (!name || /[\\/:]/.test(name)) {
              sendJson(res, 400, { error: 'Invalid folder name' });
              return;
            }
            const target = path.join(parent, name);
            if (isProtectedPath(target)) {
              sendJson(res, 403, { error: 'Protected path refused' });
              return;
            }
            fs.mkdirSync(target);
            sendJson(res, 200, { path: target });
            return;
          }
          if (route === 'fs/rename') {
            const target = String(body.path ?? '');
            const newName = String(body.newName ?? '').trim();
            if (!newName || /[\\/:]/.test(newName)) {
              sendJson(res, 400, { error: 'Invalid target name' });
              return;
            }
            const dst = path.join(path.dirname(target), newName);
            if (isProtectedPath(target) || isProtectedPath(dst)) {
              sendJson(res, 403, { error: 'Protected path refused' });
              return;
            }
            fs.renameSync(target, dst);
            sendJson(res, 200, { path: dst });
            return;
          }
          if (route === 'fs/delete') {
            const target = String(body.path ?? '');
            if (isProtectedPath(target)) {
              sendJson(res, 403, { error: 'Protected path refused' });
              return;
            }
            fs.rmSync(target, { recursive: true, force: false });
            sendJson(res, 200, { ok: true });
            return;
          }
          if (route === 'fs/copy') {
            const src = String(body.srcPath ?? '');
            const destDir = String(body.destDir ?? '');
            const dst = path.join(destDir, path.basename(src));
            if (isProtectedPath(src) || isProtectedPath(dst)) {
              sendJson(res, 403, { error: 'Protected path refused' });
              return;
            }
            if (fs.existsSync(dst)) {
              sendJson(res, 409, { error: `Destination already exists: ${dst}` });
              return;
            }
            fs.cpSync(src, dst, { recursive: true });
            sendJson(res, 200, { path: dst });
            return;
          }
          if (route === 'fs/move') {
            const src = String(body.srcPath ?? '');
            const destDir = String(body.destDir ?? '');
            const dst = path.join(destDir, path.basename(src));
            if (isProtectedPath(src) || isProtectedPath(dst)) {
              sendJson(res, 403, { error: 'Protected path refused' });
              return;
            }
            if (fs.existsSync(dst)) {
              sendJson(res, 409, { error: `Destination already exists: ${dst}` });
              return;
            }
            try {
              fs.renameSync(src, dst);
            } catch {
              fs.cpSync(src, dst, { recursive: true });
              fs.rmSync(src, { recursive: true, force: false });
            }
            sendJson(res, 200, { path: dst });
            return;
          }
          if (route === 'fs/trash/list') {
            const idxPath = path.join(TRASH_DIR, 'index.json');
            const items = fs.existsSync(idxPath) ? JSON.parse(fs.readFileSync(idxPath, 'utf8')) : [];
            sendJson(res, 200, items);
            return;
          }
          if (route === 'fs/trash/move') {
            const target = path.resolve(String(body.path ?? ''));
            if (isProtectedPath(target) || !fs.existsSync(target)) {
              sendJson(res, 400, { error: 'Invalid or protected path' });
              return;
            }
            const st = fs.statSync(target);
            const trashId = `trash_${Date.now()}`;
            const itemsDir = path.join(TRASH_DIR, 'items');
            fs.mkdirSync(itemsDir, { recursive: true });
            const stored = path.join(itemsDir, trashId);
            try {
              fs.renameSync(target, stored);
            } catch {
              fs.cpSync(target, stored, { recursive: true });
              fs.rmSync(target, { recursive: true, force: false });
            }
            const idxPath = path.join(TRASH_DIR, 'index.json');
            const existing = fs.existsSync(idxPath) ? JSON.parse(fs.readFileSync(idxPath, 'utf8')) : [];
            const item = {
              trashId,
              name: path.basename(target),
              originalPath: target,
              isDir: st.isDirectory(),
              sizeBytes: st.isDirectory() ? 0 : st.size,
              deletedAt: new Date().toISOString(),
            };
            fs.writeFileSync(idxPath, JSON.stringify([item, ...existing], null, 2), 'utf8');
            sendJson(res, 200, item);
            return;
          }
          if (route === 'fs/trash/restore') {
            const trashId = String(body.trashId ?? '');
            const idxPath = path.join(TRASH_DIR, 'index.json');
            const existing: Array<{ trashId: string; originalPath: string }> = fs.existsSync(idxPath)
              ? JSON.parse(fs.readFileSync(idxPath, 'utf8'))
              : [];
            const item = existing.find((x) => x.trashId === trashId);
            if (!item) {
              sendJson(res, 404, { error: 'Recycle bin item not found' });
              return;
            }
            const stored = path.join(TRASH_DIR, 'items', trashId);
            if (isProtectedPath(item.originalPath) || fs.existsSync(item.originalPath)) {
              sendJson(res, 409, { error: `Cannot restore: ${item.originalPath} exists or is protected` });
              return;
            }
            fs.mkdirSync(path.dirname(item.originalPath), { recursive: true });
            try {
              fs.renameSync(stored, item.originalPath);
            } catch {
              fs.cpSync(stored, item.originalPath, { recursive: true });
              fs.rmSync(stored, { recursive: true, force: false });
            }
            fs.writeFileSync(
              idxPath,
              JSON.stringify(existing.filter((x) => x.trashId !== trashId), null, 2),
              'utf8'
            );
            sendJson(res, 200, { path: item.originalPath });
            return;
          }
          if (route === 'fs/trash/empty') {
            fs.rmSync(path.join(TRASH_DIR, 'items'), { recursive: true, force: true });
            fs.mkdirSync(TRASH_DIR, { recursive: true });
            fs.writeFileSync(path.join(TRASH_DIR, 'index.json'), '[]', 'utf8');
            sendJson(res, 200, { ok: true });
            return;
          }
          if (route === 'network/adapters') {
            const nets = os.networkInterfaces();
            const adapters = Object.entries(nets).map(([name, infos]) => ({
              name,
              addresses: (infos ?? []).map((i) => `${i.address}/${i.netmask}`),
              internal: Boolean(infos?.every((i) => i.internal)),
              mac: infos?.[0]?.mac ?? null,
            }));
            sendJson(res, 200, adapters);
            return;
          }
          if (route === 'network/dns') {
            const hostname = String(body.hostname ?? '').trim();
            if (!hostname) {
              sendJson(res, 400, { error: 'Hostname required' });
              return;
            }
            const started = Date.now();
            try {
              const records = await dns.lookup(hostname, { all: true });
              sendJson(res, 200, {
                hostname,
                resolvedIps: Array.from(new Set(records.map((r) => r.address))),
                latencyMs: Date.now() - started,
                error: null,
              });
            } catch (err: unknown) {
              sendJson(res, 200, {
                hostname,
                resolvedIps: [],
                latencyMs: Date.now() - started,
                error: err instanceof Error ? err.message : 'DNS lookup failed',
              });
            }
            return;
          }
          sendJson(res, 404, { error: `Unknown API route: ${route}` });
        } catch (err: unknown) {
          sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
        }
      });
    },
  };
}
