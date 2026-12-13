import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DesktopShell } from '../../src/app/DesktopShell';
import { argusBridge } from '../../src/services/bridge';

describe('ARGUS OS Phase 1 Desktop Shell', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(argusBridge, 'getState').mockResolvedValue({
      preferences: {
        theme: 'argus-dark',
        accentColor: '#3b82f6',
        wallpaperId: 'cosmos-nebula',
        wallpaperMode: 'fill',
        wallpaperCustomPath: null,
        dockPosition: 'left',
        dockSize: 52,
        dockAutohide: false,
        iconSize: 'medium',
        clock24h: true,
        fontSize: 13,
        defaultBrowser: 'integrated',
        searchEngine: 'duckduckgo',
        homepage: 'https://duckduckgo.com',
        activeWorkspaceId: 'ws-1',
      },
      shortcuts: [
        { id: 'sc-terminal', label: 'Linux Terminal', kind: 'app', target: 'terminal', icon: 'terminal', x: 24, y: 24 },
        { id: 'sc-settings', label: 'System Settings', kind: 'app', target: 'settings', icon: 'settings', x: 24, y: 120 },
      ],
      pinnedApps: ['files', 'terminal', 'browser', 'linux-manager', 'system-monitor', 'settings'],
      workspaces: [
        { id: 'ws-1', name: 'Workspace 1', sortOrder: 0 },
        { id: 'ws-2', name: 'Linux Dev', sortOrder: 1 },
      ],
      notifications: [],
      bookmarks: [{ id: 'bm-1', title: 'Ubuntu Docs', url: 'https://ubuntu.com' }],
    });
    vi.spyOn(argusBridge, 'getHostMetrics').mockResolvedValue({
      hostname: 'TEST-WIN11',
      osName: 'Windows',
      osVersion: '11',
      cpuCount: 8,
      cpuUsagePercent: 12.5,
      memoryUsedMb: 4096,
      memoryTotalMb: 16384,
      userHome: 'C:\\Users\\test',
      desktopDir: 'C:\\Users\\test\\Desktop',
      documentsDir: 'C:\\Users\\test\\Documents',
      downloadsDir: 'C:\\Users\\test\\Downloads',
    });
    vi.spyOn(argusBridge, 'checkWslEnvironment').mockResolvedValue({
      wslExecutableFound: true,
      wslInstalled: false,
      wsl2Supported: false,
      ubuntuInstalled: false,
      defaultDistro: null,
      distros: [],
      statusMessage: 'The Windows Subsystem for Linux is not installed.',
      setupRequiredReason: "Run 'wsl --install -d Ubuntu' in Administrator PowerShell.",
    });
    vi.spyOn(argusBridge, 'getFirefoxStatus').mockResolvedValue({
      installed: false,
      executablePath: null,
      version: null,
      installGuidance: 'Mozilla Firefox is not installed.',
    });
    vi.spyOn(argusBridge, 'probeUrl').mockResolvedValue({
      url: 'https://www.google.com',
      reachable: true,
      statusCode: 200,
      latencyMs: 42,
      embeddableInIframe: false,
      restrictionReason: 'Site sets X-Frame-Options: SAMEORIGIN',
      finalUrl: 'https://www.google.com/',
      error: null,
    });
    vi.spyOn(argusBridge, 'savePreferences').mockResolvedValue();
  });

  it('boots desktop, reports WSL2 status honestly, and persists theme switches', async () => {
    render(<DesktopShell />);

    await waitFor(() => {
      expect(screen.getByText('WSL2 Setup Needed')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('System Settings'));
    await waitFor(() => {
      expect(screen.getByText('Wallpaper & Theme')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('ARGUS Light'));
    expect(document.documentElement.getAttribute('data-theme')).toBe('argus-light');
    expect(argusBridge.savePreferences).toHaveBeenCalled();

    fireEvent.click(screen.getByText('About ARGUS OS'));
    expect(screen.getByText(/Alwin Madhu \(Jeen\)/)).toBeInTheDocument();
    expect(screen.getAllByText(/Knowledge Before Action\./).length).toBeGreaterThan(0);
  });

  it('refuses simulated terminal output when WSL2 is absent and opens launcher', async () => {
    render(<DesktopShell />);

    await waitFor(() => {
      expect(screen.getByText('WSL2 Setup Needed')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Linux Terminal'));
    await waitFor(() => {
      expect(screen.getByText(/No simulated shell output will be shown/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Application Launcher (Ctrl+Space)'));
    expect(screen.getByPlaceholderText(/Search ARGUS applications/i)).toBeInTheDocument();
  });
});
