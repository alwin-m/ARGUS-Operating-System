import { ArrowLeft, ArrowRight, ExternalLink, Globe, Lock, Plus, RotateCw } from 'lucide-react';
import { useState } from 'react';
import { argusBridge } from '../services/bridge';
import type { ArgusPreferences, BookmarkItem, FirefoxStatus } from '../types/argus';

interface BrowserAppProps {
  preferences: ArgusPreferences;
  bookmarks: BookmarkItem[];
  firefoxStatus: FirefoxStatus | null;
  initialUrl?: string;
}

export function BrowserApp({ preferences, bookmarks, firefoxStatus, initialUrl }: BrowserAppProps) {
  const startUrl = initialUrl ?? preferences.homepage ?? 'https://duckduckgo.com';
  const [tabs, setTabs] = useState([{ id: 'b-1', title: 'New Tab', url: startUrl }]);
  const [activeId, setActiveId] = useState('b-1');
  const [addressInput, setAddressInput] = useState(startUrl);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const activeTab = tabs.find((t) => t.id === activeId) ?? tabs[0];

  const navigate = (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) return;
    let target = trimmed;
    if (!/^https?:\/\//i.test(trimmed)) {
      if (trimmed.includes('.') && !trimmed.includes(' ')) {
        target = `https://${trimmed}`;
      } else {
        target = `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
      }
    }
    setAddressInput(target);
    setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, url: target, title: target } : t)));
  };

  const handleOpenFirefox = async () => {
    setStatusMsg(null);
    try {
      await argusBridge.launchFirefox(activeTab.url);
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '6px 8px',
          borderBottom: '1px solid var(--argus-border)',
          background: 'var(--argus-bg-elevated)',
        }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className="argus-btn"
            style={{
              padding: '4px 10px',
              maxWidth: 180,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              background: tab.id === activeTab.id ? 'var(--argus-accent)' : undefined,
              color: tab.id === activeTab.id ? '#fff' : undefined,
            }}
            onClick={() => {
              setActiveId(tab.id);
              setAddressInput(tab.url);
            }}
          >
            <Globe size={12} /> {tab.title}
          </button>
        ))}
        <button
          className="argus-btn"
          style={{ padding: '4px 8px' }}
          onClick={() => {
            const id = `b-${Date.now()}`;
            setTabs((prev) => [...prev, { id, title: 'Home', url: preferences.homepage }]);
            setActiveId(id);
            setAddressInput(preferences.homepage);
          }}
        >
          <Plus size={13} />
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: 8,
          borderBottom: '1px solid var(--argus-border)',
        }}
      >
        <button className="argus-btn" onClick={() => navigate(activeTab.url)}>
          <ArrowLeft size={14} />
        </button>
        <button className="argus-btn" onClick={() => navigate(activeTab.url)}>
          <ArrowRight size={14} />
        </button>
        <button className="argus-btn" onClick={() => navigate(activeTab.url)}>
          <RotateCw size={14} />
        </button>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Lock size={13} color={activeTab.url.startsWith('https://') ? '#34d399' : '#fbbf24'} />
          <input
            className="argus-input"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') navigate(addressInput);
            }}
            placeholder="Enter URL or search..."
          />
        </div>
        <button className="argus-btn argus-btn-primary" onClick={() => navigate(addressInput)}>
          Go
        </button>
        <button
          className="argus-btn"
          onClick={() => void handleOpenFirefox()}
          title={firefoxStatus?.installGuidance ?? 'Open in Mozilla Firefox'}
        >
          <ExternalLink size={14} /> {firefoxStatus?.installed ? 'Open in Firefox' : 'Firefox Info'}
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 8,
          padding: '5px 10px',
          borderBottom: '1px solid var(--argus-border)',
          fontSize: 12,
          flexWrap: 'wrap',
        }}
      >
        <span style={{ color: 'var(--argus-text-muted)' }}>Bookmarks:</span>
        {bookmarks.map((bm) => (
          <button key={bm.id} className="workspace-pill" onClick={() => navigate(bm.url)}>
            {bm.title}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', color: 'var(--argus-text-muted)' }}>
          Engine: Microsoft WebView2 / Browser Frame
        </span>
      </div>

      {statusMsg && (
        <div style={{ padding: 10, background: 'rgba(245,158,11,0.14)', color: '#fbbf24', fontSize: 12.5 }}>
          {statusMsg}
        </div>
      )}

      {!firefoxStatus?.installed && (
        <div style={{ padding: '6px 12px', fontSize: 11.5, color: 'var(--argus-text-muted)', background: 'var(--argus-bg-elevated)' }}>
          {firefoxStatus?.installGuidance} — Some websites block embedding in frames (`X-Frame-Options`); use external Firefox or a standard browser window for those sites.
        </div>
      )}

      <iframe
        title="ARGUS Integrated WebView"
        src={activeTab.url}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        style={{ flex: 1, border: 'none', background: '#ffffff' }}
      />
    </div>
  );
}
