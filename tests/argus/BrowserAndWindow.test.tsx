import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DesktopShell } from '../../src/app/DesktopShell';
import { BrowserApp, buildSearchOrUrl } from '../../src/apps/BrowserApp';
import { argusBridge } from '../../src/services/bridge';
import type { ArgusPreferences } from '../../src/types/argus';

const BASE_PREFS: ArgusPreferences = {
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
  defaultBrowser: 'integrated',
  searchEngine: 'google',
  homepage: 'https://www.google.com',
  activeWorkspaceId: 'ws-1',
};

describe('ARGUS Browser & Window Manager (Sprint 1)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(argusBridge, 'probeUrl').mockImplementation(async (url: string) => {
      const blocked = url.includes('google.com') || url.includes('youtube.com');
      return {
        url,
        reachable: true,
        statusCode: 200,
        latencyMs: 35,
        embeddableInIframe: !blocked,
        restrictionReason: blocked ? 'Site sets X-Frame-Options: SAMEORIGIN' : null,
        finalUrl: url,
        error: null,
      };
    });
    vi.spyOn(argusBridge, 'openBrowserWindow').mockResolvedValue();
  });

  it('builds real search engine queries and preserves URLs', () => {
    expect(buildSearchOrUrl('Python programming', 'google')).toBe(
      'https://www.google.com/search?q=Python%20programming'
    );
    expect(buildSearchOrUrl('Python programming', 'duckduckgo')).toBe(
      'https://duckduckgo.com/?q=Python%20programming'
    );
    expect(buildSearchOrUrl('https://www.youtube.com', 'google')).toBe('https://www.youtube.com');
    expect(buildSearchOrUrl('example.com', 'google')).toBe('https://example.com');
  });

  it('supports working Back/Forward history, private mode, and honest frame restriction fallback', async () => {
    render(
      <BrowserApp
        preferences={BASE_PREFS}
        bookmarks={[{ id: 'bm-1', title: 'Example', url: 'https://example.com' }]}
        firefoxStatus={{ installed: false, executablePath: null, version: null, installGuidance: 'Not installed' }}
      />
    );

    const address = screen.getByLabelText('Address Bar') as HTMLInputElement;
    const backBtn = screen.getByLabelText('Back') as HTMLButtonElement;
    const forwardBtn = screen.getByLabelText('Forward') as HTMLButtonElement;

    expect(backBtn.disabled).toBe(true);

    // Navigate to YouTube -> reachable but iframe-blocked with honest fallback
    fireEvent.change(address, { target: { value: 'https://www.youtube.com' } });
    fireEvent.click(screen.getByText('Go'));

    await waitFor(() => {
      expect(screen.getByText(/Frame Embedding Blocked/i)).toBeInTheDocument();
    });
    expect(backBtn.disabled).toBe(false);

    fireEvent.click(screen.getByText(/Open in Native Browser Window/i));
    expect(argusBridge.openBrowserWindow).toHaveBeenCalledWith('https://www.youtube.com');

    // Back returns to homepage; Forward returns to YouTube
    fireEvent.click(backBtn);
    expect(address.value).toBe('https://www.google.com');
    expect(forwardBtn.disabled).toBe(false);

    fireEvent.click(forwardBtn);
    expect(address.value).toBe('https://www.youtube.com');

    // Private mode skips recording history
    fireEvent.click(screen.getByText('Standard'));
    expect(screen.getByText('Private')).toBeInTheDocument();
    fireEvent.change(address, { target: { value: 'https://example.com' } });
    fireEvent.click(screen.getByText('Go'));
    await waitFor(() => {
      expect(screen.getByTitle('ARGUS Integrated Browser Viewport')).toBeInTheDocument();
    });
  });

  it('supports window snapping, minimize/restore tray, and Alt+Tab switcher', async () => {
    vi.spyOn(argusBridge, 'getState').mockResolvedValue({
      preferences: BASE_PREFS,
      shortcuts: [],
      pinnedApps: ['files', 'terminal', 'browser', 'settings'],
      workspaces: [{ id: 'ws-1', name: 'Workspace 1', sortOrder: 0 }],
      notifications: [],
      bookmarks: [],
    });
    vi.spyOn(argusBridge, 'getHostMetrics').mockResolvedValue({
      hostname: 'WIN-TEST',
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
      wslInstalled: false,
      wsl2Supported: false,
      ubuntuInstalled: false,
      defaultDistro: null,
      distros: [],
      statusMessage: 'Not installed',
      setupRequiredReason: 'Install WSL',
    });
    vi.spyOn(argusBridge, 'getFirefoxStatus').mockResolvedValue({
      installed: false,
      executablePath: null,
      version: null,
      installGuidance: 'Not installed',
    });

    render(<DesktopShell />);
    await waitFor(() => {
      expect(screen.getByTitle('System Settings')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('System Settings'));
    const winSection = screen.getByLabelText('System Settings');
    expect(winSection).toBeInTheDocument();

    // Snap left sets 50% width
    fireEvent.click(screen.getByLabelText('Snap System Settings Left'));
    expect(winSection).toHaveStyle({ width: '50%', left: '0px' });

    // Minimize hides window and adds restore pill in TopBar
    fireEvent.click(screen.getByLabelText('Minimize System Settings'));
    expect(screen.queryByLabelText('System Settings')).not.toBeInTheDocument();

    const restorePill = screen.getByTitle('Restore System Settings');
    fireEvent.click(restorePill);
    expect(screen.getByLabelText('System Settings')).toBeInTheDocument();

    // Alt+Tab opens window switcher
    fireEvent.keyDown(window, { key: 'Tab', altKey: true });
    expect(screen.getByRole('dialog', { name: 'Window Switcher' })).toBeInTheDocument();
  });
});
