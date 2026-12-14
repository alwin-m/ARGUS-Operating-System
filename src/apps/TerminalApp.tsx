import { Copy, Plus, Server, Terminal, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { argusBridge } from '../services/bridge';
import type { WslEnvironmentStatus } from '../types/argus';

interface TerminalTab {
  id: string;
  distro: string;
  history: string[];
  historyCursor: number;
  lines: string[];
}

interface TerminalAppProps {
  wslStatus: WslEnvironmentStatus | null;
  initialDistro?: string;
  onOpenLinuxManager: () => void;
}

export function TerminalApp({ wslStatus, initialDistro, onOpenLinuxManager }: TerminalAppProps) {
  const defaultDistro =
    initialDistro ?? wslStatus?.defaultDistro ?? wslStatus?.distros[0]?.name ?? 'Ubuntu';

  const [tabs, setTabs] = useState<TerminalTab[]>([
    {
      id: 'tab-1',
      distro: defaultDistro,
      history: [],
      historyCursor: -1,
      lines: [
        wslStatus?.wslInstalled
          ? `Connected to WSL2 distribution: ${defaultDistro}. Enter any Linux command (e.g. uname -a, ls, pwd).`
          : 'WSL2 / Ubuntu is not installed on this Windows host. Terminal commands are disabled until WSL2 is ready.',
      ],
    },
  ]);
  const [activeTabId, setActiveTabId] = useState('tab-1');
  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);
  const [fontSize, setFontSize] = useState(12.5);

  const currentTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const availableDistros = wslStatus?.distros.map((d) => d.name) ?? [];

  const runCommand = async () => {
    const cmd = input.trim();
    if (!cmd || running) return;
    if (cmd === 'clear') {
      setInput('');
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentTab.id
            ? { ...t, history: [...t.history, cmd], historyCursor: -1, lines: [] }
            : t
        )
      );
      return;
    }
    if (!wslStatus?.wslInstalled || !wslStatus.defaultDistro) {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentTab.id
            ? {
                ...t,
                history: [...t.history, cmd],
                historyCursor: -1,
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
          ? {
              ...t,
              history: [...t.history, cmd],
              historyCursor: -1,
              lines: [...t.lines, `${currentTab.distro}$ ${cmd}`],
            }
          : t
      )
    );
    try {
      const res = await argusBridge.runWslCommand(currentTab.distro, cmd);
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      void runCommand();
      return;
    }
    if (e.key === 'ArrowUp' && currentTab.history.length > 0) {
      e.preventDefault();
      const nextCursor =
        currentTab.historyCursor === -1
          ? currentTab.history.length - 1
          : Math.max(0, currentTab.historyCursor - 1);
      setInput(currentTab.history[nextCursor]);
      setTabs((prev) =>
        prev.map((t) => (t.id === currentTab.id ? { ...t, historyCursor: nextCursor } : t))
      );
    } else if (e.key === 'ArrowDown' && currentTab.historyCursor !== -1) {
      e.preventDefault();
      if (currentTab.historyCursor >= currentTab.history.length - 1) {
        setInput('');
        setTabs((prev) => prev.map((t) => (t.id === currentTab.id ? { ...t, historyCursor: -1 } : t)));
      } else {
        const nextCursor = currentTab.historyCursor + 1;
        setInput(currentTab.history[nextCursor]);
        setTabs((prev) =>
          prev.map((t) => (t.id === currentTab.id ? { ...t, historyCursor: nextCursor } : t))
        );
      }
    }
  };

  const addTab = () => {
    const id = `tab-${Date.now()}`;
    setTabs((prev) => [
      ...prev,
      {
        id,
        distro: defaultDistro,
        history: [],
        historyCursor: -1,
        lines: [`New session targeting ${defaultDistro}.`],
      },
    ]);
    setActiveTabId(id);
  };

  const copyOutput = async () => {
    try {
      await navigator.clipboard.writeText(currentTab.lines.join('\n'));
    } catch {
      // Ignore clipboard permission denial
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#0b0c10', color: '#e2e8f0' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '6px 10px',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          background: '#12141a',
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
            <Terminal size={12} /> {wslStatus?.wslInstalled ? `bash (${tab.distro})` : 'WSL2 Setup Required'}
          </button>
        ))}
        <button className="argus-btn" style={{ padding: '4px 8px' }} onClick={addTab} title="New Terminal Tab">
          <Plus size={13} />
        </button>

        <div style={{ flex: 1 }} />

        {availableDistros.length > 0 && (
          <select
            aria-label="WSL Distribution"
            className="argus-input"
            style={{ width: 130, padding: '3px 6px' }}
            value={currentTab.distro}
            onChange={(e) =>
              setTabs((prev) =>
                prev.map((t) => (t.id === currentTab.id ? { ...t, distro: e.target.value } : t))
              )
            }
          >
            {availableDistros.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        )}

        <button
          className="argus-btn"
          style={{ padding: '3px 7px' }}
          onClick={() => setFontSize((s) => Math.max(10, s - 1))}
          title="Decrease font size"
        >
          A-
        </button>
        <button
          className="argus-btn"
          style={{ padding: '3px 7px' }}
          onClick={() => setFontSize((s) => Math.min(20, s + 1))}
          title="Increase font size"
        >
          A+
        </button>
        <button className="argus-btn" style={{ padding: '4px 8px' }} onClick={() => void copyOutput()} title="Copy Output">
          <Copy size={13} />
        </button>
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
          fontSize,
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
          background: '#0f1218',
        }}
      >
        <span style={{ color: '#34d399', fontFamily: 'monospace', fontWeight: 700 }}>{currentTab.distro}$</span>
        <input
          aria-label="Terminal Command Input"
          className="argus-input"
          style={{ flex: 1, fontFamily: 'monospace' }}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            wslStatus?.wslInstalled
              ? 'Type a Bash command (ArrowUp/ArrowDown for history)...'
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
