import { Lock, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { classifyWindowsEvent } from '../app/wefTaxonomy';
import { argusBridge } from '../services/bridge';
import type { FirefoxStatus, SecurityEventsResponse, WslEnvironmentStatus } from '../types/argus';

interface SecurityCenterAppProps {
  wslStatus: WslEnvironmentStatus | null;
  firefoxStatus: FirefoxStatus | null;
}

export function SecurityCenterApp({ wslStatus, firefoxStatus }: SecurityCenterAppProps) {
  const [data, setData] = useState<SecurityEventsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await argusBridge.getSecurityEvents(20);
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const filteredEvents =
    data?.events.filter((ev) => {
      if (channelFilter !== 'ALL' && ev.channel !== channelFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const cls = classifyWindowsEvent(ev.eventId, ev.level);
      return (
        String(ev.eventId).includes(q) ||
        ev.provider.toLowerCase().includes(q) ||
        cls.category.toLowerCase().includes(q) ||
        cls.signal.toLowerCase().includes(q)
      );
    }) ?? [];

  return (
    <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14, height: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={20} color="var(--argus-accent)" />
          <div>
            <h3 style={{ margin: 0 }}>ARGUS Security Center</h3>
            <div style={{ fontSize: 11.5, color: 'var(--argus-text-muted)' }}>
              Defensive Windows Event Visibility (Palantir WEF MIT Taxonomy) & Boundary Posture
            </div>
          </div>
        </div>
        <button className="argus-btn argus-btn-primary" onClick={() => void loadEvents()} disabled={loading}>
          <RefreshCw size={14} /> {loading ? 'Querying...' : 'Refresh Events'}
        </button>
      </div>

      {/* Isolation & Security Boundaries Posture */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        <div className="argus-card">
          <div style={{ fontSize: 11, color: 'var(--argus-text-muted)' }}>Filesystem & Process Guard</div>
          <div style={{ marginTop: 4, fontWeight: 700, color: '#34d399' }}>Active (Protected Roots Blocked)</div>
          <div style={{ fontSize: 11, color: 'var(--argus-text-muted)', marginTop: 2 }}>
            No silent privilege elevation
          </div>
        </div>
        <div className="argus-card">
          <div style={{ fontSize: 11, color: 'var(--argus-text-muted)' }}>WSL2 Sandbox Boundary</div>
          <div style={{ marginTop: 4, fontWeight: 700 }}>
            {wslStatus?.wslInstalled ? 'WSL2 Active' : 'WSL2 Not Installed'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--argus-text-muted)', marginTop: 2 }}>
            {wslStatus?.ubuntuInstalled ? 'Ubuntu isolated guest' : 'Ubuntu setup pending'}
          </div>
        </div>
        <div className="argus-card">
          <div style={{ fontSize: 11, color: 'var(--argus-text-muted)' }}>Browser & TLS Policy</div>
          <div style={{ marginTop: 4, fontWeight: 700, color: '#34d399' }}>HTTPS + CSP Preserved</div>
          <div style={{ fontSize: 11, color: 'var(--argus-text-muted)', marginTop: 2 }}>
            Firefox: {firefoxStatus?.installed ? 'Installed' : 'Not Installed'}
          </div>
        </div>
      </div>

      {/* Channel Access Matrix */}
      {data && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {data.channels.map((ch) => (
            <div key={ch.channel} className="argus-card" style={{ fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{ch.channel} Log</strong>
                {ch.accessible ? (
                  <span style={{ color: '#34d399' }}>{ch.eventCount} loaded</span>
                ) : (
                  <span style={{ color: '#fbbf24', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Lock size={12} /> Restricted
                  </span>
                )}
              </div>
              {ch.error && (
                <div style={{ marginTop: 4, fontSize: 11, color: 'var(--argus-text-muted)' }}>{ch.error}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="argus-card" style={{ color: '#f87171', display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldAlert size={16} /> Failed querying Windows Event Logs: {error}
        </div>
      )}

      {/* Event Filters */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <select
          aria-label="Event Channel Filter"
          className="argus-input"
          style={{ width: 160 }}
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
        >
          <option value="ALL">All Accessible Channels</option>
          <option value="System">System</option>
          <option value="Application">Application</option>
          <option value="Security">Security</option>
        </select>
        <input
          className="argus-input"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by Event ID, provider, or WEF category (e.g. 7045, Process, Service)..."
        />
      </div>

      {/* Event Table */}
      <div style={{ flex: 1, overflowY: 'auto' }} className="argus-card">
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--argus-text-muted)', borderBottom: '1px solid var(--argus-border)' }}>
              <th style={{ padding: 6 }}>Channel</th>
              <th style={{ padding: 6 }}>Event ID</th>
              <th style={{ padding: 6 }}>WEF Category / Signal</th>
              <th style={{ padding: 6 }}>Level</th>
              <th style={{ padding: 6 }}>Provider</th>
              <th style={{ padding: 6 }}>Time (UTC)</th>
            </tr>
          </thead>
          <tbody>
            {filteredEvents.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: 14, color: 'var(--argus-text-muted)', textAlign: 'center' }}>
                  {loading ? 'Loading live Windows event logs...' : 'No matching events found.'}
                </td>
              </tr>
            ) : (
              filteredEvents.map((ev, i) => {
                const cls = classifyWindowsEvent(ev.eventId, ev.level);
                const sevColor =
                  cls.severity === 'high' ? '#f87171' : cls.severity === 'notice' ? '#fbbf24' : '#94a3b8';
                return (
                  <tr key={`${ev.channel}-${ev.recordId}-${i}`} style={{ borderBottom: '1px solid var(--argus-border)' }}>
                    <td style={{ padding: 6 }}>{ev.channel}</td>
                    <td style={{ padding: 6, fontWeight: 700 }}>{ev.eventId}</td>
                    <td style={{ padding: 6 }}>
                      <span style={{ color: sevColor, fontWeight: 600 }}>{cls.category}</span>
                      <div style={{ fontSize: 11, color: 'var(--argus-text-muted)' }}>{cls.signal}</div>
                    </td>
                    <td style={{ padding: 6 }}>{ev.level}</td>
                    <td style={{ padding: 6 }}>{ev.provider}</td>
                    <td style={{ padding: 6, color: 'var(--argus-text-muted)' }}>{ev.timeCreated}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
