import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createArgusApiHandler } from '../../server/argus-backend.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(APP_ROOT, 'dist-web');
const PORT = Number(process.env.ARGUS_PORT || 41730);
const DATA_DIR =
  process.env.ARGUS_DATA_DIR ||
  path.join(process.env.LOCALAPPDATA || os.homedir(), 'ARGUS OS');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

function findAppBrowser() {
  const localApp = process.env.LOCALAPPDATA || '';
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

export function createStaticAndApiServer(distDir = DIST_DIR, dataDir = DATA_DIR) {
  const apiHandler = createArgusApiHandler({ dataDir });
  return http.createServer((req, res) => {
    const reqUrl = req.url || '/';
    if (reqUrl.startsWith('/_argus_api/')) {
      void apiHandler(req, res);
      return;
    }

    const cleanUrl = reqUrl.split('?')[0];
    const relPath = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    let filePath = path.resolve(distDir, relPath);
    if (!filePath.startsWith(path.resolve(distDir)) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
      res.statusCode = 404;
      res.end('dist-web/index.html not found. Run npm run build first.');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    fs.createReadStream(filePath).pipe(res);
  });
}

function launchWindow(url, onExit) {
  const exe = findAppBrowser();
  if (!exe) {
    console.error('Microsoft Edge / Google Chrome not found. Open:', url);
    return;
  }
  const profileDir = path.join(DATA_DIR, 'webview-profile');
  fs.mkdirSync(profileDir, { recursive: true });
  const child = spawn(
    exe,
    [`--app=${url}`, `--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check'],
    { stdio: 'ignore' }
  );
  child.on('exit', onExit);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const server = createStaticAndApiServer();
  const appUrl = `http://127.0.0.1:${PORT}/`;

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      // Another ARGUS OS instance is already running; open window against it and exit cleanly.
      launchWindow(appUrl, () => process.exit(0));
      return;
    }
    console.error('ARGUS OS host error:', err);
    process.exit(1);
  });

  server.listen(PORT, '127.0.0.1', () => {
    if (process.argv.includes('--no-browser')) return;
    launchWindow(appUrl, () => {
      server.close(() => process.exit(0));
    });
  });
}
