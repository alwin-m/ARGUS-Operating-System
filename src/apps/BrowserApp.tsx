import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ExternalLink,
  EyeOff,
  Globe,
  History,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { argusBridge } from '../services/bridge';
import type {
  ArgusPreferences,
  BookmarkItem,
  BrowserHistoryItem,
  FirefoxIntegrationStatus,
  FirefoxStatus,
  SearchEngine,
  UrlProbeResult,
} from '../types/argus';

interface BrowserTabState {
  id: string;
  title: string;
  history: string[];
  historyIndex: number;
  loading: boolean;
  probe: UrlProbeResult | null;
}

interface BrowserAppProps {
  preferences: ArgusPreferences;
  bookmarks: BookmarkItem[];
  firefoxStatus: FirefoxStatus | null;
  firefoxIntegration?: FirefoxIntegrationStatus | null;
  initialUrl?: string;
  onRefreshFirefox?: () => void;
  onOpenDefaultApps?: () => void;
}

export function buildSearchOrUrl(rawInput: string, engine: SearchEngine): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return 'https://www.google.com';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(trimmed) && !trimmed.includes(' ')) {
    return `https://${trimmed}`;
  }
  const q = encodeURIComponent(trimmed);
  if (engine === 'google') return `https://www.google.com/search?q=${q}`;
  if (engine === 'startpage') return `https://www.startpage.com/do/search?query=${q}`;
  return `https://duckduckgo.com/?q=${q}`;
}

export function BrowserApp({
  preferences,
  bookmarks: initialBookmarks,
  firefoxStatus,
  firefoxIntegration,
  initialUrl,
  onRefreshFirefox,
  onOpenDefaultApps,
}: BrowserAppProps) {
  const startUrl = initialUrl ?? preferences.homepage ?? 'https://www.google.com';

  const [tabs, setTabs] = useState<BrowserTabState[]>([
    { id: 'b-1', title: 'New Tab', history: [startUrl], historyIndex: 0, loading: false, probe: null },
  ]);
  const [activeId, setActiveId] = useState('b-1');
  const [addressInput, setAddressInput] = useState(startUrl);
  const [engine, setEngine] = useState<SearchEngine>(preferences.searchEngine ?? 'google');
  const [privateMode, setPrivateMode] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyItems, setHistoryItems] = useState<BrowserHistoryItem[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(initialBookmarks);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [installingLinuxFf, setInstallingLinuxFf] = useState(false);

  const activeTab = tabs.find((t) => t.id === activeId) ?? tabs[0];
  const currentUrl = activeTab.history[activeTab.historyIndex] ?? startUrl;
  const canGoBack = activeTab.historyIndex > 0;
  const canGoForward = activeTab.historyIndex < activeTab.history.length - 1;

  const runProbeForTab = useCallback(async (tabId: string, url: string) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, loading: true } : t)));
    try {
      const probe = await argusBridge.probeUrl(url);
      setTabs((prev) =>
        prev.map((t) => (t.id === tabId ? { ...t, loading: false, probe, title: new URL(url).hostname } : t))
      );
    } catch {
      setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, loading: false } : t)));
    }
  }, []);

  useEffect(() => {
    void runProbeForTab('b-1', startUrl);
  }, [runProbeForTab, startUrl]);

  const navigateTab = (rawInput: string, targetTabId = activeTab.id) => {
    const targetUrl = buildSearchOrUrl(rawInput, engine);
    setStatusMsg(null);
    setAddressInput(targetUrl);

    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== targetTabId) return t;
        const truncated = t.history.slice(0, t.historyIndex + 1);
        const nextHistory = [...truncated, targetUrl];
        return {
          ...t,
          title: targetUrl,
          history: nextHistory,
          historyIndex: nextHistory.length - 1,
          probe: null,
        };
      })
    );

    if (!privateMode) {
      setHistoryItems((prev) => [
        { id: `h-${Date.now()}`, url: targetUrl, title: targetUrl, visitedAt: new Date().toLocaleTimeString() },
        ...prev.slice(0, 49),
      ]);
    }
    void runProbeForTab(targetTabId, targetUrl);
  };

  const goBack = () => {
    if (!canGoBack) return;
    const nextIdx = activeTab.historyIndex - 1;
    const targetUrl = activeTab.history[nextIdx];
    setAddressInput(targetUrl);
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTab.id ? { ...t, historyIndex: nextIdx, title: targetUrl } : t))
    );
    void runProbeForTab(activeTab.id, targetUrl);
  };

  const goForward = () => {
    if (!canGoForward) return;
    const nextIdx = activeTab.historyIndex + 1;
    const targetUrl = activeTab.history[nextIdx];
    setAddressInput(targetUrl);
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTab.id ? { ...t, historyIndex: nextIdx, title: targetUrl } : t))
    );
    void runProbeForTab(activeTab.id, targetUrl);
  };

  const stopLoading = () => {
    setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, loading: false } : t)));
  };

  const closeTab = (tabId: string) => {
    if (tabs.length === 1) {
      navigateTab(preferences.homepage || 'https://www.google.com', tabId);
      return;
    }
    const idx = tabs.findIndex((t) => t.id === tabId);
    const remaining = tabs.filter((t) => t.id !== tabId);
    setTabs(remaining);
    if (activeId === tabId) {
      const next = remaining[Math.max(0, idx - 1)];
      setActiveId(next.id);
      setAddressInput(next.history[next.historyIndex]);
    }
  };

  const toggleBookmark = () => {
    const exists = bookmarks.some((b) => b.url === currentUrl);
    if (exists) {
      setBookmarks((prev) => prev.filter((b) => b.url !== currentUrl));
    } else {
      let label = currentUrl;
      try {
        label = new URL(currentUrl).hostname;
      } catch {
        // fallback to full URL
      }
      setBookmarks((prev) => [...prev, { id: `bm-${Date.now()}`, title: label, url: currentUrl }]);
    }
  };

  const openNativeOrExternal = async (preferFirefox = false) => {
    setStatusMsg(null);
    try {
      if (preferFirefox) {
        if (firefoxIntegration?.linux.installed && firefoxIntegration.linux.wslgReady) {
          const msg = await argusBridge.launchArgusFirefox('linux-wslg', currentUrl);
          setStatusMsg(msg);
        } else if (firefoxIntegration?.windows.installed || firefoxStatus?.installed) {
          const msg = await argusBridge.launchArgusFirefox('windows-host', currentUrl);
          setStatusMsg(msg);
        } else {
          await argusBridge.launchFirefox(currentUrl);
        }
      } else {
        await argusBridge.openBrowserWindow(currentUrl);
      }
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleInstallLinuxFirefox = async () => {
    const distro = firefoxIntegration?.linux.distro;
    if (!distro) return;
    setInstallingLinuxFf(true);
    setStatusMsg(null);
    try {
      const res = await argusBridge.installLinuxFirefox(distro);
      setStatusMsg(res.stdout || res.stderr || 'Firefox installation finished.');
      onRefreshFirefox?.();
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setInstallingLinuxFf(false);
    }
  };

  const isBookmarked = bookmarks.some((b) => b.url === currentUrl);
  const probe = activeTab.probe;
  const blockedFromIframe = Boolean(probe && probe.reachable && !probe.embeddableInIframe);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        ...(fullscreen ? { position: 'fixed', inset: 0, zIndex: 950, background: 'var(--argus-bg-window)' } : {}),
      }}
    >
      {/* Tabs Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '6px 8px',
          borderBottom: '1px solid var(--argus-border)',
          background: 'var(--argus-bg-elevated)',
          overflowX: 'auto',
        }}
      >
        {tabs.map((tab) => {
          const isCurrent = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 8px',
                borderRadius: 7,
                background: isCurrent ? 'var(--argus-accent)' : 'var(--argus-bg-window)',
                color: isCurrent ? '#fff' : 'var(--argus-text)',
                border: '1px solid var(--argus-border)',
                cursor: 'pointer',
                fontSize: 12,
                maxWidth: 200,
              }}
              onClick={() => {
                setActiveId(tab.id);
                setAddressInput(tab.history[tab.historyIndex]);
              }}
            >
              <Globe size={12} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tab.title}</span>
              <button
                aria-label={`Close tab ${tab.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'inline-flex',
                }}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}
        <button
          className="argus-btn"
          aria-label="New Tab"
          style={{ padding: '4px 8px' }}
          onClick={() => {
            const id = `b-${Date.now()}`;
            const home = preferences.homepage || 'https://www.google.com';
            setTabs((prev) => [
              ...prev,
              { id, title: 'New Tab', history: [home], historyIndex: 0, loading: false, probe: null },
            ]);
            setActiveId(id);
            setAddressInput(home);
            void runProbeForTab(id, home);
          }}
        >
          <Plus size={13} />
        </button>
        <div style={{ flex: 1 }} />
        <button
          className={`argus-btn ${privateMode ? 'argus-btn-primary' : ''}`}
          style={{ padding: '4px 8px' }}
          onClick={() => setPrivateMode((v) => !v)}
          title="Private Browsing (does not record history)"
        >
          <EyeOff size={13} /> {privateMode ? 'Private' : 'Standard'}
        </button>
        <button
          className="argus-btn"
          style={{ padding: '4px 8px' }}
          onClick={() => setShowHistory((v) => !v)}
          title="History"
        >
          <History size={13} />
        </button>
        <button
          className="argus-btn"
          style={{ padding: '4px 8px' }}
          onClick={() => setFullscreen((v) => !v)}
          title="Toggle Fullscreen"
        >
          {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        </button>
      </div>

      {/* Navigation & Address Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: 8,
          borderBottom: '1px solid var(--argus-border)',
        }}
      >
        <button className="argus-btn" aria-label="Back" disabled={!canGoBack} onClick={goBack}>
          <ArrowLeft size={14} />
        </button>
        <button className="argus-btn" aria-label="Forward" disabled={!canGoForward} onClick={goForward}>
          <ArrowRight size={14} />
        </button>
        <button
          className="argus-btn"
          aria-label={activeTab.loading ? 'Stop Loading' : 'Refresh'}
          onClick={() => (activeTab.loading ? stopLoading() : void runProbeForTab(activeTab.id, currentUrl))}
        >
          {activeTab.loading ? <Square size={13} /> : <RotateCw size={14} />}
        </button>

        <select
          aria-label="Search Engine"
          className="argus-input"
          style={{ width: 118 }}
          value={engine}
          onChange={(e) => setEngine(e.target.value as SearchEngine)}
        >
          <option value="google">Google</option>
          <option value="duckduckgo">DuckDuckGo</option>
          <option value="startpage">Startpage</option>
        </select>

        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Lock size={13} color={currentUrl.startsWith('https://') ? '#34d399' : '#fbbf24'} />
          <input
            aria-label="Address Bar"
            className="argus-input"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') navigateTab(addressInput);
            }}
            placeholder="Search Google/DuckDuckGo or enter https:// URL..."
          />
        </div>

        <button className="argus-btn argus-btn-primary" onClick={() => navigateTab(addressInput)}>
          Go
        </button>
        <button
          className={`argus-btn ${isBookmarked ? 'argus-btn-primary' : ''}`}
          aria-label="Bookmark Current Page"
          onClick={toggleBookmark}
        >
          <Bookmark size={14} />
        </button>
        <button
          className="argus-btn"
          onClick={() => void openNativeOrExternal(Boolean(firefoxStatus?.installed))}
          title="Open in Native WebView / External Browser Window"
        >
          <ExternalLink size={14} /> {firefoxStatus?.installed ? 'Firefox' : 'Native Window'}
        </button>
      </div>

      {/* Bookmarks + Real Probe Status Strip */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          padding: '5px 10px',
          borderBottom: '1px solid var(--argus-border)',
          fontSize: 11.5,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ color: 'var(--argus-text-muted)' }}>Bookmarks:</span>
        {bookmarks.map((bm) => (
          <button key={bm.id} className="workspace-pill" onClick={() => navigateTab(bm.url)}>
            {bm.title}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', color: 'var(--argus-text-muted)' }}>
          {activeTab.loading
            ? 'Checking connectivity...'
            : probe?.reachable
              ? `HTTPS/HTTP ${probe.statusCode ?? 200} · ${probe.latencyMs} ms`
              : probe?.error
                ? `Unreachable: ${probe.error}`
                : 'Ready'}
        </span>
      </div>

      {/* Official Firefox System Integration Banner (Honest Linux vs Windows vs WebView Status) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '6px 12px',
          background: 'rgba(159, 18, 57, 0.12)',
          borderBottom: '1px solid var(--argus-border)',
          fontSize: 11.5,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <strong>Default Browser:</strong>{' '}
          {preferences.defaultBrowser === 'integrated'
            ? 'ARGUS Integrated WebView'
            : 'Mozilla Firefox'}{' '}
          ·{' '}
          <span style={{ color: 'var(--argus-text-muted)' }}>
            Linux Guest (WSL2):{' '}
            {firefoxIntegration?.linux.installed
              ? `Ready (${firefoxIntegration.linux.version ?? firefoxIntegration.linux.distro})`
              : firefoxIntegration?.linux.wslAvailable
                ? 'Not Installed in WSL2'
                : 'WSL2 Unavailable'}{' '}
            | Windows Host:{' '}
            {firefoxIntegration?.windows.installed || firefoxStatus?.installed ? 'Installed' : 'Not Installed'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(firefoxIntegration?.linux.installed || firefoxIntegration?.windows.installed || firefoxStatus?.installed) && (
            <button className="argus-btn argus-btn-primary" style={{ padding: '3px 9px' }} onClick={() => void openNativeOrExternal(true)}>
              Launch Firefox
            </button>
          )}
          {firefoxIntegration?.linux.wslAvailable && !firefoxIntegration.linux.installed && (
            <button
              className="argus-btn argus-btn-primary"
              style={{ padding: '3px 9px' }}
              disabled={installingLinuxFf}
              onClick={() => void handleInstallLinuxFirefox()}
            >
              {installingLinuxFf ? 'Installing in Linux...' : 'Install Firefox in Linux'}
            </button>
          )}
          {onOpenDefaultApps && (
            <button className="argus-btn" style={{ padding: '3px 9px' }} onClick={onOpenDefaultApps}>
              Default Apps Settings
            </button>
          )}
          {onRefreshFirefox && (
            <button className="argus-btn" style={{ padding: '3px 9px' }} onClick={onRefreshFirefox}>
              Re-check Firefox
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div style={{ padding: 10, background: 'rgba(245,158,11,0.14)', color: '#fbbf24', fontSize: 12.5 }}>
          {statusMsg}
        </div>
      )}

      {/* Main Content Area + Optional History Drawer */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {probe && !probe.reachable ? (
            <div style={{ padding: 28 }}>
              <div className="argus-card" style={{ maxWidth: 640 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#f87171', fontWeight: 700 }}>
                  <ShieldAlert size={18} /> Network / Navigation Error
                </div>
                <p style={{ margin: '10px 0', fontSize: 13 }}>
                  Could not reach <code>{currentUrl}</code>: {probe.error ?? 'Connection failed'}.
                </p>
                <button className="argus-btn argus-btn-primary" onClick={() => void runProbeForTab(activeTab.id, currentUrl)}>
                  Retry Connection
                </button>
              </div>
            </div>
          ) : blockedFromIframe ? (
            <div style={{ padding: 28 }}>
              <div className="argus-card" style={{ maxWidth: 680 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
                  <Globe size={18} color="var(--argus-accent)" />
                  Site Verified Reachable (HTTP {probe?.statusCode}) — Frame Embedding Blocked
                </div>
                <p style={{ margin: '10px 0', fontSize: 13, color: 'var(--argus-text-muted)' }}>
                  <code>{currentUrl}</code> is online ({probe?.latencyMs} ms), but cannot render inside a nested web{' '}
                  <code>&lt;iframe&gt;</code> because of its security header: <strong>{probe?.restrictionReason}</strong>.
                </p>
                <p style={{ margin: '0 0 14px 0', fontSize: 12.5, color: 'var(--argus-text-muted)' }}>
                  ARGUS OS never weakens TLS/CSP security or fakes search results. Open this URL in a native standalone
                  browser window where Google Search, YouTube, and web apps run with full browser support:
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button className="argus-btn argus-btn-primary" onClick={() => void openNativeOrExternal(false)}>
                    <ExternalLink size={14} /> Open in Native Browser Window
                  </button>
                  {firefoxStatus?.installed && (
                    <button className="argus-btn" onClick={() => void openNativeOrExternal(true)}>
                      Launch in Firefox
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <iframe
              title="ARGUS Integrated Browser Viewport"
              src={currentUrl}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              style={{ flex: 1, border: 'none', background: '#ffffff' }}
            />
          )}
        </div>

        {showHistory && (
          <aside
            style={{
              width: 260,
              borderLeft: '1px solid var(--argus-border)',
              background: 'var(--argus-bg-elevated)',
              padding: 10,
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong>Browsing History ({historyItems.length})</strong>
              <button className="argus-btn" style={{ padding: '2px 7px' }} onClick={() => setHistoryItems([])}>
                Clear
              </button>
            </div>
            {historyItems.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--argus-text-muted)' }}>
                {privateMode ? 'Private mode active — history is not recorded.' : 'No visited URLs in this session.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {historyItems.map((h) => (
                  <button
                    key={h.id}
                    className="context-item"
                    style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
                    onClick={() => navigateTab(h.url)}
                  >
                    <span style={{ fontSize: 11.5, wordBreak: 'break-all' }}>{h.title}</span>
                    <span style={{ fontSize: 10, color: 'var(--argus-text-muted)' }}>{h.visitedAt}</span>
                  </button>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
