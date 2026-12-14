import {
  ArrowUp,
  ClipboardPaste,
  Copy,
  Edit3,
  File,
  Folder,
  FolderPlus,
  Info,
  LayoutGrid,
  List,
  RefreshCw,
  RotateCcw,
  Scissors,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { argusBridge } from '../services/bridge';
import type { DirectoryListing, FileEntry, HostMetrics, TrashItem, WslEnvironmentStatus } from '../types/argus';

interface FileExplorerAppProps {
  hostMetrics: HostMetrics | null;
  wslStatus: WslEnvironmentStatus | null;
  initialPath?: string;
}

type SortKey = 'name' | 'type' | 'size' | 'modified';

export function FileExplorerApp({ hostMetrics, wslStatus, initialPath }: FileExplorerAppProps) {
  const defaultPath = initialPath ?? hostMetrics?.userHome ?? 'C:\\';
  const [currentPath, setCurrentPath] = useState(defaultPath);
  const [listing, setListing] = useState<DirectoryListing | null>(null);
  const [trashItems, setTrashItems] = useState<TrashItem[]>([]);
  const [inTrashView, setInTrashView] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<{ mode: 'copy' | 'cut'; path: string; name: string } | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [propsEntry, setPropsEntry] = useState<FileEntry | null>(null);

  const loadDir = useCallback(async (target: string) => {
    setError(null);
    setInTrashView(false);
    try {
      const res = await argusBridge.listDirectory(target);
      setListing(res);
      setCurrentPath(res.path);
      setSelectedPath(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const loadTrash = useCallback(async () => {
    setError(null);
    setInTrashView(true);
    setSelectedPath(null);
    try {
      const items = await argusBridge.listTrash();
      setTrashItems(items);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void loadDir(defaultPath);
  }, [defaultPath, loadDir]);

  const selectedEntry = listing?.entries.find((e) => e.path === selectedPath) ?? null;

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

  const handleRename = async () => {
    if (!selectedEntry) return;
    const next = window.prompt('Rename to:', selectedEntry.name);
    if (!next?.trim() || next.trim() === selectedEntry.name) return;
    try {
      await argusBridge.renameEntry(selectedEntry.path, next.trim());
      await loadDir(currentPath);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePaste = async () => {
    if (!clipboard || inTrashView) return;
    try {
      if (clipboard.mode === 'copy') {
        await argusBridge.copyEntry(clipboard.path, currentPath);
      } else {
        await argusBridge.moveEntry(clipboard.path, currentPath);
        setClipboard(null);
      }
      await loadDir(currentPath);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleMoveToTrash = async () => {
    if (!selectedEntry) return;
    if (!window.confirm(`Move "${selectedEntry.name}" to Recycle Bin?`)) return;
    try {
      await argusBridge.moveToTrash(selectedEntry.path);
      await loadDir(currentPath);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRestoreTrash = async (trashId: string) => {
    try {
      await argusBridge.restoreFromTrash(trashId);
      await loadTrash();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleEmptyTrash = async () => {
    if (!window.confirm('Permanently delete all items in the ARGUS Recycle Bin? This cannot be undone.')) return;
    try {
      await argusBridge.emptyTrash();
      await loadTrash();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const filteredEntries = (
    listing?.entries.filter((e) => !search.trim() || e.name.toLowerCase().includes(search.toLowerCase())) ?? []
  ).sort((a, b) => {
    // Keep folders grouped first
    if (a.isDir !== b.isDir) return Number(b.isDir) - Number(a.isDir);
    let cmp = 0;
    if (sortKey === 'name') cmp = a.name.localeCompare(b.name);
    else if (sortKey === 'type') cmp = Number(a.isDir) - Number(b.isDir);
    else if (sortKey === 'size') cmp = a.sizeBytes - b.sizeBytes;
    else cmp = a.modifiedEpochMs - b.modifiedEpochMs;
    return sortAsc ? cmp : -cmp;
  });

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

  const isLinuxPath = currentPath.startsWith('\\\\wsl.localhost\\') || currentPath.startsWith('/');

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <aside
        style={{
          width: 185,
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
        <div style={{ height: 1, background: 'var(--argus-border)', margin: '4px 0' }} />
        <button
          className="context-item"
          style={{
            fontSize: 12,
            background: inTrashView ? 'var(--argus-accent)' : undefined,
            color: inTrashView ? '#fff' : undefined,
          }}
          onClick={() => void loadTrash()}
        >
          <Trash2 size={13} /> Recycle Bin
        </button>
      </aside>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: 8,
            borderBottom: '1px solid var(--argus-border)',
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          {!inTrashView ? (
            <>
              <button
                className="argus-btn"
                aria-label="Parent Folder"
                disabled={!listing?.parentPath}
                onClick={() => listing?.parentPath && void loadDir(listing.parentPath)}
                title="Up"
              >
                <ArrowUp size={14} />
              </button>
              <input
                aria-label="Directory Path"
                className="argus-input"
                style={{ flex: 1, minWidth: 160 }}
                value={currentPath}
                onChange={(e) => setCurrentPath(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void loadDir(currentPath);
                }}
              />
              <span
                style={{
                  fontSize: 11,
                  padding: '2px 7px',
                  borderRadius: 99,
                  background: 'var(--argus-bg-elevated)',
                  color: 'var(--argus-text-muted)',
                }}
              >
                {isLinuxPath ? 'Linux Guest FS' : 'Windows Host FS'}
              </span>
              <input
                className="argus-input"
                style={{ width: 130 }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter..."
              />
              <button className="argus-btn" aria-label="New Folder" onClick={() => void handleNewFolder()} title="New Folder">
                <FolderPlus size={14} />
              </button>
              <button
                className="argus-btn"
                aria-label="Rename"
                disabled={!selectedEntry}
                onClick={() => void handleRename()}
                title="Rename"
              >
                <Edit3 size={14} />
              </button>
              <button
                className="argus-btn"
                aria-label="Copy"
                disabled={!selectedEntry}
                onClick={() =>
                  selectedEntry && setClipboard({ mode: 'copy', path: selectedEntry.path, name: selectedEntry.name })
                }
                title="Copy"
              >
                <Copy size={14} />
              </button>
              <button
                className="argus-btn"
                aria-label="Cut"
                disabled={!selectedEntry}
                onClick={() =>
                  selectedEntry && setClipboard({ mode: 'cut', path: selectedEntry.path, name: selectedEntry.name })
                }
                title="Cut"
              >
                <Scissors size={14} />
              </button>
              <button
                className="argus-btn"
                aria-label="Paste"
                disabled={!clipboard}
                onClick={() => void handlePaste()}
                title={clipboard ? `Paste (${clipboard.mode}: ${clipboard.name})` : 'Paste'}
              >
                <ClipboardPaste size={14} />
              </button>
              <button
                className="argus-btn"
                aria-label="Properties"
                disabled={!selectedEntry}
                onClick={() => selectedEntry && setPropsEntry(selectedEntry)}
                title="Properties"
              >
                <Info size={14} />
              </button>
              <button
                className="argus-btn argus-btn-danger"
                aria-label="Move to Recycle Bin"
                disabled={!selectedEntry}
                onClick={() => void handleMoveToTrash()}
                title="Move to Recycle Bin"
              >
                <Trash2 size={14} />
              </button>
              <button className="argus-btn" onClick={() => setViewMode((v) => (v === 'list' ? 'grid' : 'list'))}>
                {viewMode === 'list' ? <LayoutGrid size={14} /> : <List size={14} />}
              </button>
              <button className="argus-btn" onClick={() => void loadDir(currentPath)} title="Refresh">
                <RefreshCw size={14} />
              </button>
            </>
          ) : (
            <>
              <strong style={{ flex: 1 }}>ARGUS Recycle Bin ({trashItems.length} items)</strong>
              <button
                className="argus-btn argus-btn-danger"
                disabled={trashItems.length === 0}
                onClick={() => void handleEmptyTrash()}
              >
                <Trash2 size={14} /> Empty Recycle Bin
              </button>
              <button className="argus-btn" onClick={() => void loadTrash()}>
                <RefreshCw size={14} /> Refresh
              </button>
            </>
          )}
        </div>

        {error && (
          <div style={{ padding: 10, color: '#f87171', background: 'rgba(239,68,68,0.12)', fontSize: 12.5 }}>
            {error}
          </div>
        )}

        <div style={{ flex: 1, overflowY: 'auto', padding: 10 }}>
          {inTrashView ? (
            trashItems.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--argus-text-muted)', padding: 28 }}>
                Recycle Bin is empty.
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--argus-text-muted)', borderBottom: '1px solid var(--argus-border)' }}>
                    <th style={{ padding: 6 }}>Name</th>
                    <th style={{ padding: 6 }}>Original Path</th>
                    <th style={{ padding: 6 }}>Deleted At</th>
                    <th style={{ padding: 6 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {trashItems.map((item) => (
                    <tr key={item.trashId} style={{ borderBottom: '1px solid var(--argus-border)' }}>
                      <td style={{ padding: 6 }}>{item.name}</td>
                      <td style={{ padding: 6, color: 'var(--argus-text-muted)' }}>{item.originalPath}</td>
                      <td style={{ padding: 6, color: 'var(--argus-text-muted)' }}>
                        {new Date(item.deletedAt).toLocaleString()}
                      </td>
                      <td style={{ padding: 6 }}>
                        <button className="argus-btn argus-btn-primary" onClick={() => void handleRestoreTrash(item.trashId)}>
                          <RotateCcw size={12} /> Restore
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : viewMode === 'grid' ? (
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
                  <th style={{ padding: 6, cursor: 'pointer' }} onClick={() => toggleSort('name')}>
                    Name {sortKey === 'name' ? (sortAsc ? '↑' : '↓') : ''}
                  </th>
                  <th style={{ padding: 6, cursor: 'pointer' }} onClick={() => toggleSort('type')}>
                    Type {sortKey === 'type' ? (sortAsc ? '↑' : '↓') : ''}
                  </th>
                  <th style={{ padding: 6, cursor: 'pointer' }} onClick={() => toggleSort('size')}>
                    Size {sortKey === 'size' ? (sortAsc ? '↑' : '↓') : ''}
                  </th>
                  <th style={{ padding: 6, cursor: 'pointer' }} onClick={() => toggleSort('modified')}>
                    Modified {sortKey === 'modified' ? (sortAsc ? '↑' : '↓') : ''}
                  </th>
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
                      background: selectedPath === entry.path ? 'color-mix(in srgb, var(--argus-accent) 26%, transparent)' : 'transparent',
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
                    <td style={{ padding: 6, color: 'var(--argus-text-muted)' }}>
                      {entry.modifiedEpochMs ? new Date(entry.modifiedEpochMs).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {propsEntry && (
        <div className="launcher-backdrop" onClick={() => setPropsEntry(null)}>
          <div className="launcher-card" style={{ width: 420 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="File Properties">
            <h3 style={{ margin: '0 0 12px 0' }}>Properties: {propsEntry.name}</h3>
            <div className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
              <div><strong>Type:</strong> {propsEntry.isDir ? 'Folder' : 'File'}</div>
              <div><strong>Path:</strong> <span className="selectable">{propsEntry.path}</span></div>
              <div><strong>Size:</strong> {propsEntry.sizeBytes.toLocaleString()} bytes</div>
              <div>
                <strong>Modified:</strong>{' '}
                {propsEntry.modifiedEpochMs ? new Date(propsEntry.modifiedEpochMs).toLocaleString() : 'Unknown'}
              </div>
              <div><strong>Environment:</strong> {isLinuxPath ? 'WSL2 Linux Filesystem' : 'Windows Host Filesystem'}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
              <button className="argus-btn argus-btn-primary" onClick={() => setPropsEntry(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
