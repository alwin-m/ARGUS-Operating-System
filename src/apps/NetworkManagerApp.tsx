import { Globe, Network, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { argusBridge } from '../services/bridge';
import type { DnsResolutionResult, NetworkAdapterInfo, UrlProbeResult } from '../types/argus';

export function NetworkManagerApp() {
  const [adapters, setAdapters] = useState<NetworkAdapterInfo[]>([]);
  const [dnsHost, setDnsHost] = useState('github.com');
  const [dnsResult, setDnsResult] = useState<DnsResolutionResult | null>(null);
  const [probeTarget, setProbeTarget] = useState('https://www.google.com');
  const [probeResult, setProbeResult] = useState<UrlProbeResult | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshAdapters = useCallback(async () => {
    setLoading(true);
    try {
      const list = await argusBridge.getNetworkAdapters();
      setAdapters(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAdapters();
  }, [refreshAdapters]);

  const runDnsTest = async () => {
    const res = await argusBridge.resolveDns(dnsHost);
    setDnsResult(res);
  };

  const runHttpsTest = async () => {
    const res = await argusBridge.probeUrl(probeTarget);
    setProbeResult(res);
  };

  return (
    <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Network size={20} color="var(--argus-accent)" />
          <div>
            <h3 style={{ margin: 0 }}>ARGUS Network Manager</h3>
            <div style={{ fontSize: 11.5, color: 'var(--argus-text-muted)' }}>
              Real Host Network Adapters, DNS Resolution & HTTPS Connectivity Diagnostics
            </div>
          </div>
        </div>
        <button className="argus-btn" onClick={() => void refreshAdapters()} disabled={loading}>
          <RefreshCw size={14} /> Refresh Adapters
        </button>
      </div>

      {/* Real DNS & HTTPS Diagnostics */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong>DNS Resolution Diagnostic</strong>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              aria-label="DNS Hostname"
              className="argus-input"
              value={dnsHost}
              onChange={(e) => setDnsHost(e.target.value)}
              placeholder="Hostname (e.g. ubuntu.com)"
            />
            <button className="argus-btn argus-btn-primary" onClick={() => void runDnsTest()}>
              <Search size={13} /> Resolve
            </button>
          </div>
          {dnsResult && (
            <div style={{ fontSize: 12, color: dnsResult.error ? '#f87171' : '#34d399' }}>
              {dnsResult.error
                ? `Failed (${dnsResult.latencyMs} ms): ${dnsResult.error}`
                : `${dnsResult.hostname} -> ${dnsResult.resolvedIps.join(', ')} (${dnsResult.latencyMs} ms)`}
            </div>
          )}
        </div>

        <div className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong>HTTPS Reachability Diagnostic</strong>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              aria-label="HTTPS URL"
              className="argus-input"
              value={probeTarget}
              onChange={(e) => setProbeTarget(e.target.value)}
              placeholder="https://..."
            />
            <button className="argus-btn argus-btn-primary" onClick={() => void runHttpsTest()}>
              <Globe size={13} /> Probe
            </button>
          </div>
          {probeResult && (
            <div style={{ fontSize: 12, color: probeResult.reachable ? '#34d399' : '#f87171' }}>
              {probeResult.reachable
                ? `Reachable: HTTP ${probeResult.statusCode} · ${probeResult.latencyMs} ms`
                : `Unreachable: ${probeResult.error}`}
            </div>
          )}
        </div>
      </div>

      {/* Host Network Interfaces */}
      <div className="argus-card">
        <strong style={{ display: 'block', marginBottom: 8 }}>
          Windows Host Network Interfaces ({adapters.length})
        </strong>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--argus-text-muted)', borderBottom: '1px solid var(--argus-border)' }}>
              <th style={{ padding: 6 }}>Interface</th>
              <th style={{ padding: 6 }}>Scope</th>
              <th style={{ padding: 6 }}>Addresses</th>
              <th style={{ padding: 6 }}>MAC</th>
            </tr>
          </thead>
          <tbody>
            {adapters.map((a) => (
              <tr key={a.name} style={{ borderBottom: '1px solid var(--argus-border)' }}>
                <td style={{ padding: 6, fontWeight: 600 }}>{a.name}</td>
                <td style={{ padding: 6 }}>{a.internal ? 'Loopback / Internal' : 'External / Host'}</td>
                <td style={{ padding: 6, color: 'var(--argus-text-muted)' }}>{a.addresses.join(', ') || '—'}</td>
                <td style={{ padding: 6, color: 'var(--argus-text-muted)' }}>{a.mac ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
