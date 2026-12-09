import { ArrowUp, File, Folder, FolderPlus, LayoutGrid, List, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { argusBridge } from '../services/bridge';
import type { DirectoryListing, HostMetrics, WslEnvironmentStatus } from '../types/argus';

interface FileExplorerAppProps {
  hostMetrics: HostMetrics | null;
  wslStatus: WslEnvironmentStatus | null;
  initialPath?: string;
}

export function FileExplorerApp({ hostMetrics, wslStatus, initialPath }: FileExplorerAppProps) {
  const defaultPath = initialPath ?? hostMetrics?.userHome ?? 'C:\\';
  const [currentPath, setCurrentPath] = useState(defaultPath);
  const [listing, setListing] = useState<DirectoryListing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

  const loadDir = async (target: string) => {
    setError(null);
    try {
      const res = await argusBridge.listDirectory(target);
      setListing(res);
      setCurrentPath(res.path);
      setSelectedPath(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void loadDir(defaultPath);
  }, [defaultPath]);

  const handleNewFolder = async () => {
    const name = window.prompt('New folder name:');
    if (!name?.trim()) return;
    try {
      await argusBridge.createFolder(currentPath, name.trim());
      await loadDir(currentPath);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDelete = async () => {
    if (!selectedPath) return;
    if (!window.confirm(`Delete "${selectedPath}"?`)) return;
    try {
      await argusBridge.deleteEntry(selectedPath);
      await loadDir(currentPath);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const filteredEntries =
    listing?.entries.filter((e) => !search.trim() || e.name.toLowerCase().includes(search.toLowerCase())) ?? [];

  const quickPlaces = [
    ...(hostMetrics
      ? [
          { label: 'User Home', path: hostMetrics.userHome },
          { label: 'Desktop', path: hostMetrics.desktopDir },
          { label: 'Documents', path: hostMetrics.documentsDir },
          { label: 'Downloads', path: hostMetrics.downloadsDir },
        ]
      : []),
    ...(wslStatus?.defaultDistro
      ? [{ label: `Linux (${wslStatus.defaultDistro})`, path: `\\\\wsl.localhost\\${wslStatus.defaultDistro}\\home` }]
      : []),
    { label: 'C:\\ Drive', path: 'C:\\' },
  ];

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <aside
        style={{
          width: 180,
          borderRight: '1px solid var(--argus-border)',
          padding: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          background: 'var(--argus-bg-elevated)',
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--argus-text-muted)', marginBottom: 4 }}>
          LOCATIONS
        </div>
        {quickPlaces.map((place) => (
          <button
            key={place.path}
            className="context-item"
            style={{ fontSize: 12 }}
            onClick={() => void loadDir(place.path)}
          >
            <Folder size={13} /> {place.label}
          </button>
        ))}
      </aside>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: 8,
            borderBottom: '1px solid var(--argus-border)',
            alignItems: 'center',
          }}
        >
          <button
            className="argus-btn"
            disabled={!listing?.parentPath}
            onClick={() => listing?.parentPath && void loadDir(listing.parentPath)}
            title="Up"
          >
            <ArrowUp size={14} />
          </button>
          <input
            className="argus-input"
            value={currentPath}
            onChange={(e) => setCurrentPath(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void loadDir(currentPath);
            }}
          />
          <input
            className="argus-input"
            style={{ width: 170 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter..."
          />
          <button className="argus-btn" onClick={() => void handleNewFolder()} title="New Folder">
            <FolderPlus size={14} />
          </button>
          <button className="argus-btn argus-btn-danger" disabled={!selectedPath} onClick={() => void handleDelete()}>
            <Trash2 size={14} />
          </button>
          <button className="argus-btn" onClick={() => setViewMode((v) => (v === 'list' ? 'grid' : 'list'))}>
            {viewMode === 'list' ? <LayoutGrid size={14} /> : <List size={14} />}
          </button>
          <button className="argus-btn" onClick={() => void loadDir(currentPath)} title="Refresh">
            <RefreshCw size={14} />
          </button>
        </div>

        {error && (
          <div style={{ padding: 10, color: '#f87171', background: 'rgba(239,68,68,0.12)', fontSize: 12.5 }}>
            {error}
          </div>
        )}

        <div style={{ flex: 1, overflowY: 'auto', padding: 10 }}>
          {viewMode === 'grid' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
              {filteredEntries.map((entry) => (
                <div
                  key={entry.path}
                  className="argus-card"
                  style={{
                    cursor: 'pointer',
                    textAlign: 'center',
                    borderColor: selectedPath === entry.path ? 'var(--argus-accent)' : undefined,
                  }}
                  onClick={() => setSelectedPath(entry.path)}
                  onDoubleClick={() => entry.isDir && void loadDir(entry.path)}
                >
                  {entry.isDir ? <Folder size={26} color="#60a5fa" /> : <File size={26} color="#94a3b8" />}
                  <div style={{ fontSize: 11.5, marginTop: 6, wordBreak: 'break-word' }}>{entry.name}</div>
                </div>
              ))}
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--argus-text-muted)', borderBottom: '1px solid var(--argus-border)' }}>
                  <th style={{ padding: 6 }}>Name</th>
                  <th style={{ padding: 6 }}>Type</th>
                  <th style={{ padding: 6 }}>Size</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((entry) => (
                  <tr
                    key={entry.path}
                    onClick={() => setSelectedPath(entry.path)}
                    onDoubleClick={() => entry.isDir && void loadDir(entry.path)}
                    style={{
                      cursor: 'pointer',
                      background: selectedPath === entry.path ? 'rgba(59,130,246,0.2)' : 'transparent',
                    }}
                  >
                    <td style={{ padding: '6px 8px', display: 'flex', alignItems: 'center', gap: 8 }}>
                      {entry.isDir ? <Folder size={15} color="#60a5fa" /> : <File size={15} color="#94a3b8" />}
                      {entry.name}
                    </td>
                    <td style={{ padding: 6, color: 'var(--argus-text-muted)' }}>
                      {entry.isDir ? 'Folder' : 'File'}
                    </td>
                    <td style={{ padding: 6, color: 'var(--argus-text-muted)' }}>
                      {entry.isDir ? '—' : `${entry.sizeBytes.toLocaleString()} B`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
