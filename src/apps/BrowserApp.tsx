import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  ExternalLink,
  EyeOff,
  Globe,
  History,
  Home,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  Search,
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
  ReaderPageResult,
  SearchEngine,
  SearchResponse,
  UrlProbeResult,
} from '../types/argus';

interface BrowserTabState {
  id: string;
  title: string;
  history: string[];
  historyIndex: number;
  loading: boolean;
  probe: UrlProbeResult | null;
  searchResults: SearchResponse | null;
  readerPage: ReaderPageResult | null;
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

export function toEmbeddableYoutubeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtube.com') && u.pathname === '/watch') {
      const vid = u.searchParams.get('v');
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return `https://www.youtube-nocookie.com/embed/${vid}`;
      }
    }
    if (u.hostname === 'youtu.be' && u.pathname.length > 1) {
      const vid = u.pathname.slice(1);
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return `https://www.youtube-nocookie.com/embed/${vid}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function buildSearchOrUrl(rawInput: string, engine: SearchEngine): string {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed === 'argus://home') return 'argus://home';
  if (trimmed.startsWith('argus://search?q=')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(trimmed) && !trimmed.includes(' ')) {
    return `https://${trimmed}`;
  }
  const q = encodeURIComponent(trimmed);
  if (engine === 'google') return `https://www.google.com/search?q=${q}`;
  if (engine === 'startpage') return `https://www.startpage.com/do/search?query=${q}`;
  return `https://duckduckgo.com/?q=${q}`;
}

function isSearchQueryInput(rawInput: string): boolean {
  const t = rawInput.trim();
  if (!t || t.startsWith('argus://') || /^https?:\/\//i.test(t)) return false;
  return !(/^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(t) && !t.includes(' '));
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
  const startUrl = initialUrl ?? 'argus://home';

  const [tabs, setTabs] = useState<BrowserTabState[]>([
    {
      id: 'b-1',
      title: 'ARGUS Home',
      history: [startUrl],
      historyIndex: 0,
      loading: false,
      probe: null,
      searchResults: null,
      readerPage: null,
    },
  ]);
  const [activeId, setActiveId] = useState('b-1');
  const [addressInput, setAddressInput] = useState(startUrl === 'argus://home' ? '' : startUrl);
  const [homeQuery, setHomeQuery] = useState('');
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

  const loadTargetForTab = useCallback(async (tabId: string, url: string) => {
    if (url === 'argus://home') {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === tabId
            ? { ...t, title: 'ARGUS Home', loading: false, probe: null, searchResults: null, readerPage: null }
            : t
        )
      );
      return;
    }

    if (url.startsWith('argus://search?q=')) {
      const q = decodeURIComponent(url.slice('argus://search?q='.length));
      setTabs((prev) =>
        prev.map((t) =>
          t.id === tabId
            ? { ...t, title: `Search: ${q}`, loading: true, probe: null, readerPage: null }
            : t
        )
      );
      try {
        const sr = await argusBridge.searchWeb(q);
        setTabs((prev) =>
          prev.map((t) =>
            t.id === tabId ? { ...t, loading: false, searchResults: sr, title: `Search: ${q}` } : t
          )
        );
      } catch (err: unknown) {
        setStatusMsg(err instanceof Error ? err.message : String(err));
        setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, loading: false } : t)));
      }
      return;
    }

    setTabs((prev) =>
      prev.map((t) =>
        t.id === tabId ? { ...t, loading: true, searchResults: null, readerPage: null } : t
      )
    );
    try {
      const ytEmbed = toEmbeddableYoutubeUrl(url);
      if (ytEmbed) {
        setTabs((prev) =>
          prev.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  loading: false,
                  title: 'YouTube Player',
                  probe: {
                    url,
                    reachable: true,
                    statusCode: 200,
                    latencyMs: 0,
                    embeddableInIframe: true,
                    restrictionReason: null,
                    finalUrl: ytEmbed,
                    error: null,
                  },
                }
              : t
          )
        );
        return;
      }

      const probe = await argusBridge.probeUrl(url);
      let hostTitle = url;
      try {
        hostTitle = new URL(url).hostname;
      } catch {
        // keep raw
      }
      setTabs((prev) =>
        prev.map((t) => (t.id === tabId ? { ...t, loading: false, probe, title: hostTitle } : t))
      );
    } catch {
      setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, loading: false } : t)));
    }
  }, []);

  useEffect(() => {
    void loadTargetForTab('b-1', startUrl);
  }, [loadTargetForTab, startUrl]);

  const navigateTab = (rawInput: string, targetTabId = activeTab.id) => {
    const trimmed = rawInput.trim();
    const targetUrl = isSearchQueryInput(trimmed)
      ? `argus://search?q=${encodeURIComponent(trimmed)}`
      : buildSearchOrUrl(trimmed, engine);

    setStatusMsg(null);
    setAddressInput(targetUrl === 'argus://home' ? '' : targetUrl);

    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== targetTabId) return t;
        const truncated = t.history.slice(0, t.historyIndex + 1);
        const nextHistory = [...truncated, targetUrl];
        return {
          ...t,
          history: nextHistory,
          historyIndex: nextHistory.length - 1,
          probe: null,
          searchResults: null,
          readerPage: null,
        };
      })
    );

    if (!privateMode && targetUrl !== 'argus://home') {
      setHistoryItems((prev) => [
        { id: `h-${Date.now()}`, url: targetUrl, title: targetUrl, visitedAt: new Date().toLocaleTimeString() },
        ...prev.slice(0, 49),
      ]);
    }
    void loadTargetForTab(targetTabId, targetUrl);
  };

  const loadReaderInsideTab = async () => {
    setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, loading: true } : t)));
    try {
      const reader = await argusBridge.fetchReaderView(currentUrl);
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTab.id ? { ...t, loading: false, readerPage: reader, title: reader.title } : t
        )
      );
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
      setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, loading: false } : t)));
    }
  };

  const goBack = () => {
    if (!canGoBack) return;
    const nextIdx = activeTab.historyIndex - 1;
    const targetUrl = activeTab.history[nextIdx];
    setAddressInput(targetUrl === 'argus://home' ? '' : targetUrl);
    setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, historyIndex: nextIdx } : t)));
    void loadTargetForTab(activeTab.id, targetUrl);
  };

  const goForward = () => {
    if (!canGoForward) return;
    const nextIdx = activeTab.historyIndex + 1;
    const targetUrl = activeTab.history[nextIdx];
    setAddressInput(targetUrl === 'argus://home' ? '' : targetUrl);
    setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, historyIndex: nextIdx } : t)));
    void loadTargetForTab(activeTab.id, targetUrl);
  };

  const stopLoading = () => {
    setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, loading: false } : t)));
  };

  const closeTab = (tabId: string) => {
    if (tabs.length === 1) {
      navigateTab('argus://home', tabId);
      return;
    }
    const idx = tabs.findIndex((t) => t.id === tabId);
    const remaining = tabs.filter((t) => t.id !== tabId);
    setTabs(remaining);
    if (activeId === tabId) {
      const next = remaining[Math.max(0, idx - 1)];
      setActiveId(next.id);
      const u = next.history[next.historyIndex];
      setAddressInput(u === 'argus://home' ? '' : u);
    }
  };

  const toggleBookmark = () => {
    if (currentUrl.startsWith('argus://')) return;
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

  const openNativeOrExternal = async (preferFirefox = false, overrideUrl?: string) => {
    const target = overrideUrl ?? currentUrl;
    if (!target.startsWith('http://') && !target.startsWith('https://')) return;
    setStatusMsg(null);
    try {
      if (preferFirefox) {
        if (firefoxIntegration?.linux.installed && firefoxIntegration.linux.wslgReady) {
          setStatusMsg(await argusBridge.launchArgusFirefox('linux-wslg', target));
        } else if (firefoxIntegration?.windows.installed || firefoxStatus?.installed) {
          setStatusMsg(await argusBridge.launchArgusFirefox('windows-host', target));
        } else {
          await argusBridge.launchFirefox(target);
        }
      } else {
        await argusBridge.openBrowserWindow(target);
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
  const ytEmbedUrl = toEmbeddableYoutubeUrl(currentUrl);
  const iframeSrc = ytEmbedUrl ?? probe?.finalUrl ?? currentUrl;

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
                const u = tab.history[tab.historyIndex];
                setAddressInput(u === 'argus://home' ? '' : u);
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
            setTabs((prev) => [
              ...prev,
              {
                id,
                title: 'ARGUS Home',
                history: ['argus://home'],
                historyIndex: 0,
                loading: false,
                probe: null,
                searchResults: null,
                readerPage: null,
              },
            ]);
            setActiveId(id);
            setAddressInput('');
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
        <button className="argus-btn" style={{ padding: '4px 8px' }} onClick={() => setShowHistory((v) => !v)} title="History">
          <History size={13} />
        </button>
        <button className="argus-btn" style={{ padding: '4px 8px' }} onClick={() => setFullscreen((v) => !v)} title="Fullscreen">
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
          onClick={() => (activeTab.loading ? stopLoading() : void loadTargetForTab(activeTab.id, currentUrl))}
        >
          {activeTab.loading ? <Square size={13} /> : <RotateCw size={14} />}
        </button>
        <button className="argus-btn" aria-label="Home" onClick={() => navigateTab('argus://home')} title="ARGUS Home">
          <Home size={14} />
        </button>

        <select
          aria-label="Search Engine"
          className="argus-input"
          style={{ width: 112 }}
          value={engine}
          onChange={(e) => setEngine(e.target.value as SearchEngine)}
        >
          <option value="google">Google</option>
          <option value="duckduckgo">DuckDuckGo</option>
          <option value="startpage">Startpage</option>
        </select>

        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Lock size={13} color={currentUrl.startsWith('https://') || currentUrl.startsWith('argus://') ? '#34d399' : '#fbbf24'} />
          <input
            aria-label="Address Bar"
            className="argus-input"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') navigateTab(addressInput);
            }}
            placeholder="Search the web or enter URL (e.g. Python programming, https://en.wikipedia.org)..."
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
      </div>

      {/* Bookmarks + Probe Status Strip */}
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
        <span style={{ color: 'var(--argus-text-muted)' }}>Quick Links:</span>
        <button className="workspace-pill" onClick={() => navigateTab('https://en.wikipedia.org/wiki/Main_Page')}>
          Wikipedia
        </button>
        {bookmarks.map((bm) => (
          <button key={bm.id} className="workspace-pill" onClick={() => navigateTab(bm.url)}>
            {bm.title}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', color: 'var(--argus-text-muted)' }}>
          {activeTab.loading
            ? 'Loading...'
            : probe?.reachable
              ? `HTTPS ${probe.statusCode ?? 200} · ${probe.latencyMs} ms`
              : currentUrl.startsWith('argus://')
                ? 'In-OS Browser Ready'
                : probe?.error
                  ? `Unreachable: ${probe.error}`
                  : 'Ready'}
        </span>
      </div>

      {/* Official Firefox System Integration Banner */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '5px 12px',
          background: 'rgba(159, 18, 57, 0.12)',
          borderBottom: '1px solid var(--argus-border)',
          fontSize: 11.5,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <strong>Default Browser:</strong>{' '}
          {preferences.defaultBrowser === 'integrated' ? 'ARGUS Integrated Browser' : 'Mozilla Firefox'} ·{' '}
          <span style={{ color: 'var(--argus-text-muted)' }}>
            Linux (WSL2):{' '}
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

      {/* Viewport */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
          {currentUrl === 'argus://home' ? (
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 28,
                gap: 16,
              }}
            >
              <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: 3, color: 'var(--argus-text)' }}>
                ARGUS BROWSER
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--argus-text-muted)' }}>
                Search live inside ARGUS OS, watch YouTube embeds, or open interactive sites inside the OS.
              </div>
              <div style={{ display: 'flex', gap: 8, width: 'min(540px, 95%)' }}>
                <input
                  aria-label="Home Search Input"
                  className="argus-input"
                  value={homeQuery}
                  onChange={(e) => setHomeQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && homeQuery.trim()) navigateTab(homeQuery);
                  }}
                  placeholder="Search anything live (e.g. Python programming, Debian Linux)..."
                />
                <button
                  className="argus-btn argus-btn-primary"
                  onClick={() => homeQuery.trim() && navigateTab(homeQuery)}
                >
                  <Search size={14} /> Search
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                <button className="argus-btn" onClick={() => navigateTab('https://en.wikipedia.org/wiki/Main_Page')}>
                  Open Wikipedia (In-OS)
                </button>
                <button className="argus-btn" onClick={() => navigateTab('https://www.openstreetmap.org/export/embed.html')}>
                  Open Map (In-OS)
                </button>
                <button className="argus-btn" onClick={() => navigateTab('https://www.youtube.com/watch?v=rfscVS0vtbw')}>
                  Test YouTube Player (In-OS)
                </button>
              </div>
            </div>
          ) : activeTab.searchResults ? (
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 820 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong>
                  Live Search Results for &ldquo;{activeTab.searchResults.query}&rdquo; ({activeTab.searchResults.results.length})
                </strong>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="argus-btn"
                    onClick={() => void openNativeOrExternal(false, activeTab.searchResults!.googleUrl)}
                  >
                    <ExternalLink size={13} /> Full Google Results
                  </button>
                </div>
              </div>
              {activeTab.searchResults.results.length === 0 ? (
                <div className="argus-card">No live API matches returned. Try another search or open Full Google Results.</div>
              ) : (
                activeTab.searchResults.results.map((item, idx) => (
                  <div key={`${item.url}-${idx}`} className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <button
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                        color: '#60a5fa',
                        fontSize: 14,
                        fontWeight: 600,
                      }}
                      onClick={() => navigateTab(item.url)}
                    >
                      {item.title}
                    </button>
                    <div style={{ fontSize: 11, color: '#34d399' }}>{item.url} · {item.source}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--argus-text-muted)' }}>{item.snippet}</div>
                  </div>
                ))
              )}
            </div>
          ) : activeTab.readerPage ? (
            <div style={{ padding: 24, maxWidth: 820, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h2 style={{ margin: 0 }}>{activeTab.readerPage.title}</h2>
                  <div style={{ fontSize: 11.5, color: 'var(--argus-text-muted)' }}>
                    Safe In-OS Reader Snapshot · {activeTab.readerPage.url}
                  </div>
                </div>
                <button className="argus-btn" onClick={() => void openNativeOrExternal(false)}>
                  <ExternalLink size={13} /> Open Interactive Window
                </button>
              </div>
              {activeTab.readerPage.error ? (
                <div className="argus-card" style={{ color: '#f87171' }}>{activeTab.readerPage.error}</div>
              ) : (
                <>
                  {activeTab.readerPage.paragraphs.map((p, i) => (
                    <p key={i} className="selectable" style={{ margin: 0, lineHeight: 1.6, fontSize: 13.5 }}>
                      {p}
                    </p>
                  ))}
                  {activeTab.readerPage.links.length > 0 && (
                    <div className="argus-card" style={{ marginTop: 10 }}>
                      <strong style={{ display: 'block', marginBottom: 8 }}>Page Links</strong>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {activeTab.readerPage.links.map((lk, i) => (
                          <button
                            key={i}
                            className="context-item"
                            style={{ color: '#60a5fa' }}
                            onClick={() => navigateTab(lk.url)}
                          >
                            {lk.text} — {lk.url}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : probe && !probe.reachable ? (
            <div style={{ padding: 28 }}>
              <div className="argus-card" style={{ maxWidth: 640 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#f87171', fontWeight: 700 }}>
                  <ShieldAlert size={18} /> Network / Navigation Error
                </div>
                <p style={{ margin: '10px 0', fontSize: 13 }}>
                  Could not reach <code>{currentUrl}</code>: {probe.error ?? 'Connection failed'}.
                </p>
                <button className="argus-btn argus-btn-primary" onClick={() => void loadTargetForTab(activeTab.id, currentUrl)}>
                  Retry Connection
                </button>
              </div>
            </div>
          ) : blockedFromIframe ? (
            <div style={{ padding: 28 }}>
              <div className="argus-card" style={{ maxWidth: 680 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
                  <Globe size={18} color="var(--argus-accent)" />
                  Site Reachable (HTTP {probe?.statusCode}) — Frame Embedding Blocked
                </div>
                <p style={{ margin: '10px 0', fontSize: 13, color: 'var(--argus-text-muted)' }}>
                  <code>{currentUrl}</code> is online ({probe?.latencyMs} ms), but blocks nested{' '}
                  <code>&lt;iframe&gt;</code> embedding via <strong>{probe?.restrictionReason}</strong>.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button className="argus-btn argus-btn-primary" onClick={() => void loadReaderInsideTab()}>
                    <BookOpen size={14} /> Read Inside ARGUS Browser (Safe Reader)
                  </button>
                  <button className="argus-btn" onClick={() => void openNativeOrExternal(false)}>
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
              src={iframeSrc}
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
