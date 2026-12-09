import { Plus, Server, Terminal, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { argusBridge } from '../services/bridge';
import type { WslEnvironmentStatus } from '../types/argus';

interface TerminalTab {
  id: string;
  title: string;
  history: string[];
  lines: string[];
}

interface TerminalAppProps {
  wslStatus: WslEnvironmentStatus | null;
  initialDistro?: string;
  onOpenLinuxManager: () => void;
}

export function TerminalApp({ wslStatus, initialDistro, onOpenLinuxManager }: TerminalAppProps) {
  const activeDistro =
    initialDistro ?? wslStatus?.defaultDistro ?? wslStatus?.distros[0]?.name ?? 'Ubuntu';

  const [tabs, setTabs] = useState<TerminalTab[]>([
    {
      id: 'tab-1',
      title: wslStatus?.wslInstalled ? `bash (${activeDistro})` : 'WSL2 Setup Required',
      history: [],
      lines: [
        wslStatus?.wslInstalled
          ? `Connected to WSL2 distribution: ${activeDistro}. Enter any Linux command (e.g. uname -a, ls, pwd).`
          : 'WSL2 / Ubuntu is not installed on this Windows host. Terminal commands are disabled until WSL2 is ready.',
      ],
    },
  ]);
  const [activeTabId, setActiveTabId] = useState('tab-1');
  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);

  const currentTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  const runCommand = async () => {
    const cmd = input.trim();
    if (!cmd || running) return;
    if (cmd === 'clear') {
      setInput('');
      setTabs((prev) => prev.map((t) => (t.id === currentTab.id ? { ...t, lines: [] } : t)));
      return;
    }
    if (!wslStatus?.wslInstalled || !wslStatus.defaultDistro) {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentTab.id
            ? {
                ...t,
                lines: [
                  ...t.lines,
                  `$ ${cmd}`,
                  '[error] Cannot execute Linux command: WSL2 is not installed. Open Linux Environment to install Ubuntu.',
                ],
              }
            : t
        )
      );
      setInput('');
      return;
    }

    setInput('');
    setRunning(true);
    setTabs((prev) =>
      prev.map((t) =>
        t.id === currentTab.id
          ? { ...t, history: [...t.history, cmd], lines: [...t.lines, `${activeDistro}$ ${cmd}`] }
          : t
      )
    );
    try {
      const res = await argusBridge.runWslCommand(activeDistro, cmd);
      const outLines: string[] = [];
      if (res.stdout) outLines.push(res.stdout);
      if (res.stderr) outLines.push(`[stderr] ${res.stderr}`);
      if (res.exitCode !== 0) outLines.push(`[exit ${res.exitCode}]`);
      setTabs((prev) =>
        prev.map((t) => (t.id === currentTab.id ? { ...t, lines: [...t.lines, ...outLines] } : t))
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentTab.id ? { ...t, lines: [...t.lines, `[error] ${message}`] } : t
        )
      );
    } finally {
      setRunning(false);
    }
  };

  const addTab = () => {
    const id = `tab-${Date.now()}`;
    setTabs((prev) => [
      ...prev,
      {
        id,
        title: `bash (${activeDistro})`,
        history: [],
        lines: [`New session targeting ${activeDistro}.`],
      },
    ]);
    setActiveTabId(id);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#0b0f17', color: '#e2e8f0' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '6px 10px',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          background: '#111622',
        }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className="argus-btn"
            style={{
              padding: '4px 10px',
              background: tab.id === currentTab.id ? 'var(--argus-accent)' : 'transparent',
              color: tab.id === currentTab.id ? '#fff' : '#cbd5e1',
            }}
            onClick={() => setActiveTabId(tab.id)}
          >
            <Terminal size={12} /> {tab.title}
          </button>
        ))}
        <button className="argus-btn" style={{ padding: '4px 8px' }} onClick={addTab} title="New Terminal Tab">
          <Plus size={13} />
        </button>
        <div style={{ flex: 1 }} />
        <button
          className="argus-btn"
          style={{ padding: '4px 8px' }}
          onClick={() => setTabs((prev) => prev.map((t) => (t.id === currentTab.id ? { ...t, lines: [] } : t)))}
          title="Clear Screen"
        >
          <Trash2 size={13} />
        </button>
      </div>

      {!wslStatus?.wslInstalled && (
        <div
          style={{
            padding: '10px 14px',
            background: 'rgba(245, 158, 11, 0.14)',
            borderBottom: '1px solid rgba(245, 158, 11, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 12.5,
          }}
        >
          <span>WSL2 is not installed on this Windows machine. No simulated shell output will be shown.</span>
          <button className="argus-btn argus-btn-primary" onClick={onOpenLinuxManager}>
            <Server size={13} /> Open WSL2 Setup Guide
          </button>
        </div>
      )}

      <pre
        className="selectable"
        style={{
          flex: 1,
          margin: 0,
          padding: 14,
          overflowY: 'auto',
          fontFamily: "'Cascadia Mono', 'JetBrains Mono', Consolas, monospace",
          fontSize: 12.5,
          lineHeight: 1.5,
          whiteSpace: 'pre-wrap',
        }}
      >
        {currentTab.lines.join('\n')}
      </pre>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 12px',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          background: '#0f1420',
        }}
      >
        <span style={{ color: '#34d399', fontFamily: 'monospace', fontWeight: 700 }}>{activeDistro}$</span>
        <input
          className="argus-input"
          style={{ flex: 1, fontFamily: 'monospace' }}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void runCommand();
          }}
          placeholder={
            wslStatus?.wslInstalled
              ? 'Type a real Linux Bash command (uname -a, ls -la, pwd, apt list --installed)...'
              : 'Install WSL2 + Ubuntu first to execute real Bash commands'
          }
          disabled={running}
        />
        <button className="argus-btn argus-btn-primary" onClick={() => void runCommand()} disabled={running}>
          {running ? 'Running...' : 'Execute'}
        </button>
      </div>
    </div>
  );
}
