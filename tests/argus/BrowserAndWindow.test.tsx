import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DesktopShell } from '../../src/app/DesktopShell';
import { BrowserApp, buildSearchOrUrl, toEmbeddableYoutubeUrl } from '../../src/apps/BrowserApp';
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
    vi.spyOn(argusBridge, 'searchWeb').mockResolvedValue({
      query: 'Python programming',
      results: [
        {
          title: 'Python (programming language)',
          url: 'https://en.wikipedia.org/wiki/Python_(programming_language)',
          snippet: 'Python is a high-level general-purpose programming language.',
          source: 'Wikipedia (In-Browser Viewable)',
        },
      ],
      googleUrl: 'https://www.google.com/search?q=Python%20programming',
      duckduckgoUrl: 'https://duckduckgo.com/?q=Python%20programming',
    });
    vi.spyOn(argusBridge, 'fetchReaderView').mockResolvedValue({
      url: 'https://github.com',
      title: 'GitHub',
      paragraphs: ['GitHub is where over 100 million developers shape the future of software.'],
      links: [],
      error: null,
    });
  });

  it('builds real search engine queries, preserves URLs, and embeds YouTube watch links', () => {
    expect(buildSearchOrUrl('Python programming', 'google')).toBe(
      'https://www.google.com/search?q=Python%20programming'
    );
    expect(buildSearchOrUrl('Python programming', 'duckduckgo')).toBe(
      'https://duckduckgo.com/?q=Python%20programming'
    );
    expect(buildSearchOrUrl('https://www.youtube.com', 'google')).toBe('https://www.youtube.com');
    expect(buildSearchOrUrl('example.com', 'google')).toBe('https://example.com');
    expect(toEmbeddableYoutubeUrl('https://www.youtube.com/watch?v=rfscVS0vtbw')).toBe(
      'https://www.youtube-nocookie.com/embed/rfscVS0vtbw'
    );
    expect(toEmbeddableYoutubeUrl('https://youtu.be/rfscVS0vtbw')).toBe(
      'https://www.youtube-nocookie.com/embed/rfscVS0vtbw'
    );
  });

  it('supports in-OS search, YouTube embed, Back/Forward history, private mode, and Safe Reader', async () => {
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

    // 1. Live search directly inside ARGUS Browser tab
    fireEvent.change(address, { target: { value: 'Python programming' } });
    fireEvent.click(screen.getByText('Go'));
    await waitFor(() => {
      expect(screen.getByText('Python (programming language)')).toBeInTheDocument();
    });
    expect(backBtn.disabled).toBe(false);

    // 2. YouTube watch URL renders inside the tab via youtube-nocookie.com/embed
    fireEvent.change(address, { target: { value: 'https://www.youtube.com/watch?v=rfscVS0vtbw' } });
    fireEvent.click(screen.getByText('Go'));
    await waitFor(() => {
      const frame = screen.getByTitle('ARGUS Integrated Browser Viewport') as HTMLIFrameElement;
      expect(frame.src).toContain('youtube-nocookie.com/embed/rfscVS0vtbw');
    });

    // 3. Back returns to search results; Forward returns to YouTube embed
    fireEvent.click(backBtn);
    await waitFor(() => {
      expect(screen.getByText('Python (programming language)')).toBeInTheDocument();
    });
    expect(forwardBtn.disabled).toBe(false);
    fireEvent.click(forwardBtn);
    await waitFor(() => {
      const frame = screen.getByTitle('ARGUS Integrated Browser Viewport') as HTMLIFrameElement;
      expect(frame.src).toContain('youtube-nocookie.com/embed/rfscVS0vtbw');
    });

    // 4. Frame-blocked site opens Safe Reader directly inside the tab
    fireEvent.change(address, { target: { value: 'https://github.com' } });
    vi.spyOn(argusBridge, 'probeUrl').mockResolvedValueOnce({
      url: 'https://github.com',
      reachable: true,
      statusCode: 200,
      latencyMs: 40,
      embeddableInIframe: false,
      restrictionReason: 'Site restricts framing via Content-Security-Policy (frame-ancestors)',
      finalUrl: 'https://github.com',
      error: null,
    });
    fireEvent.click(screen.getByText('Go'));
    await waitFor(() => {
      expect(screen.getByText(/Frame Embedding Blocked/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/Read Inside ARGUS Browser/i));
    await waitFor(() => {
      expect(screen.getByText(/over 100 million developers/i)).toBeInTheDocument();
    });

    // 5. Private mode toggle
    fireEvent.click(screen.getByText('Standard'));
    expect(screen.getByText('Private')).toBeInTheDocument();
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
