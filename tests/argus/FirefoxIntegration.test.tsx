import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DesktopShell } from '../../src/app/DesktopShell';
import { BrowserApp } from '../../src/apps/BrowserApp';
import { SettingsApp } from '../../src/apps/SettingsApp';
import { argusBridge } from '../../src/services/bridge';
import type { ArgusPreferences, FirefoxIntegrationStatus } from '../../src/types/argus';

const PREFS: ArgusPreferences = {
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
};

const LINUX_READY_FF: FirefoxIntegrationStatus = {
  linux: {
    wslAvailable: true,
    distro: 'Ubuntu',
    installed: true,
    binaryPath: '/usr/bin/firefox',
    version: 'Mozilla Firefox 133.0',
    wslgReady: true,
    isDefaultBrowser: true,
    defaultBrowserDesktop: 'argus-firefox.desktop',
    mimeHttpHandler: 'argus-firefox.desktop',
    guidance: 'Linux Firefox is installed in Ubuntu.',
  },
  windows: {
    installed: false,
    executablePath: null,
    version: null,
    guidance: 'Windows Firefox not installed.',
  },
  preferredTarget: 'linux-wslg',
  profiles: [
    {
      name: 'default-release',
      path: 'abcd1234.default-release',
      isDefault: true,
      environment: 'linux',
    },
  ],
};

describe('ARGUS OS Official Firefox Default Integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(argusBridge, 'probeUrl').mockResolvedValue({
      url: 'https://www.google.com',
      reachable: true,
      statusCode: 200,
      latencyMs: 30,
      embeddableInIframe: false,
      restrictionReason: 'Site sets X-Frame-Options: SAMEORIGIN',
      finalUrl: 'https://www.google.com/',
      error: null,
    });
  });

  it('ships valid Linux Firefox setup script (LF endings) and XDG desktop entry', () => {
    const scriptPath = path.resolve(process.cwd(), 'scripts', 'linux', 'setup-firefox-default.sh');
    const desktopPath = path.resolve(process.cwd(), 'packaging', 'desktop', 'argus-firefox.desktop');

    const scriptBuf = fs.readFileSync(scriptPath);
    expect(scriptBuf.includes('\r\n')).toBe(false);
    const scriptText = scriptBuf.toString('utf8');
    expect(scriptText).toContain('set -euo pipefail');
    expect(scriptText).toContain('packages.mozilla.org');
    expect(scriptText).toContain('xdg-settings set default-web-browser');
    expect(scriptText).toContain('x-scheme-handler/https');

    const desktopText = fs.readFileSync(desktopPath, 'utf8');
    expect(desktopText).toContain('Exec=firefox %u');
    expect(desktopText).toContain('x-scheme-handler/http;x-scheme-handler/https;');
  });

  it('manages default browser, profiles, and XDG defaults in Settings -> Default Applications', async () => {
    const onUpdate = vi.fn();
    vi.spyOn(argusBridge, 'setLinuxDefaultBrowser').mockResolvedValue({
      distro: 'Ubuntu',
      command: 'xdg-settings',
      exitCode: 0,
      stdout: 'argus-firefox.desktop',
      stderr: '',
    });
    vi.spyOn(argusBridge, 'launchArgusFirefox').mockResolvedValue('Launched Linux Firefox');

    render(
      <SettingsApp
        preferences={PREFS}
        hostMetrics={null}
        wslStatus={null}
        firefoxIntegration={LINUX_READY_FF}
        initialTab="default-apps"
        onUpdatePreferences={onUpdate}
        onResetDefaults={vi.fn()}
      />
    );

    expect(screen.getByText('Default Applications & Browser Settings')).toBeInTheDocument();
    expect(screen.getByText('default-release')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Set Firefox as Linux Default (xdg-settings)'));
    await waitFor(() => {
      expect(argusBridge.setLinuxDefaultBrowser).toHaveBeenCalledWith('Ubuntu');
    });

    fireEvent.click(screen.getByText('Launch Profile'));
    expect(argusBridge.launchArgusFirefox).toHaveBeenCalledWith('linux-wslg', undefined, 'default-release');

    fireEvent.click(screen.getByText('ARGUS Integrated WebView'));
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ defaultBrowser: 'integrated' }));
  });

  it('launches Linux WSL2 Firefox from BrowserApp and routes desktop URL shortcuts directly to Firefox', async () => {
    vi.spyOn(argusBridge, 'launchArgusFirefox').mockResolvedValue('Launched Linux Firefox in Ubuntu (WSLg)');
    vi.spyOn(argusBridge, 'getState').mockResolvedValue({
      preferences: PREFS,
      shortcuts: [
        { id: 'sc-url', label: 'Ubuntu Docs', kind: 'url', target: 'https://ubuntu.com', icon: 'globe', x: 28, y: 24 },
      ],
      pinnedApps: ['files', 'terminal', 'browser', 'settings'],
      workspaces: [{ id: 'ws-1', name: 'Workspace 1', sortOrder: 0 }],
      notifications: [],
      bookmarks: [],
    });
    vi.spyOn(argusBridge, 'getHostMetrics').mockResolvedValue({
      hostname: 'TEST',
      osName: 'Windows',
      osVersion: '11',
      cpuCount: 8,
      cpuUsagePercent: 10,
      memoryUsedMb: 4096,
      memoryTotalMb: 16384,
      userHome: 'C:\\Users\\test',
      desktopDir: 'C:\\Users\\test\\Desktop',
      documentsDir: 'C:\\Users\\test\\Documents',
      downloadsDir: 'C:\\Users\\test\\Downloads',
    });
    vi.spyOn(argusBridge, 'checkWslEnvironment').mockResolvedValue({
      wslExecutableFound: true,
      wslInstalled: true,
      wsl2Supported: true,
      ubuntuInstalled: true,
      defaultDistro: 'Ubuntu',
      distros: [{ name: 'Ubuntu', state: 'Running', version: 2, isDefault: true }],
      statusMessage: 'WSL2 ready',
      setupRequiredReason: null,
    });
    vi.spyOn(argusBridge, 'getFirefoxStatus').mockResolvedValue({
      installed: false,
      executablePath: null,
      version: null,
      installGuidance: 'Not installed on Windows',
    });
    vi.spyOn(argusBridge, 'getFirefoxIntegrationStatus').mockResolvedValue(LINUX_READY_FF);

    render(<DesktopShell />);
    await waitFor(() => {
      expect(screen.getByText('Ubuntu Docs')).toBeInTheDocument();
    });

    fireEvent.doubleClick(screen.getByText('Ubuntu Docs'));
    expect(argusBridge.launchArgusFirefox).toHaveBeenCalledWith('auto', 'https://ubuntu.com');
  });

  it('shows honest status in BrowserApp when Linux Firefox is not installed yet', () => {
    render(
      <BrowserApp
        preferences={PREFS}
        bookmarks={[]}
        firefoxStatus={{ installed: false, executablePath: null, version: null, installGuidance: 'Not installed' }}
        firefoxIntegration={{
          ...LINUX_READY_FF,
          linux: {
            ...LINUX_READY_FF.linux,
            installed: false,
            binaryPath: null,
            version: null,
          },
          preferredTarget: 'unavailable',
          profiles: [],
        }}
      />
    );

    expect(screen.getByText(/Not Installed in WSL2/i)).toBeInTheDocument();
    expect(screen.getByText('Install Firefox in Linux')).toBeInTheDocument();
  });
});
