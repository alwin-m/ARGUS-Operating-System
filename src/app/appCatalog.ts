import type { AppId } from '../types/argus';

export interface AppDefinition {
  id: AppId;
  name: string;
  shortName: string;
  category: 'System' | 'Linux' | 'Internet' | 'Utilities';
  description: string;
  icon: 'terminal' | 'folder' | 'globe' | 'server' | 'activity' | 'shield' | 'network' | 'settings' | 'grid';
  defaultSize: { width: number; height: number };
}

export interface BuiltInWallpaper {
  id: string;
  name: string;
  description: string;
  cssBackground: string;
}

export const APP_CATALOG: AppDefinition[] = [
  {
    id: 'files',
    name: 'File Explorer',
    shortName: 'Files',
    category: 'Utilities',
    description: 'Browse Windows drives, user folders, and WSL2 Linux directories.',
    icon: 'folder',
    defaultSize: { width: 820, height: 520 },
  },
  {
    id: 'terminal',
    name: 'Linux Terminal',
    shortName: 'Terminal',
    category: 'Linux',
    description: 'Execute real Bash commands inside WSL2 Ubuntu.',
    icon: 'terminal',
    defaultSize: { width: 780, height: 480 },
  },
  {
    id: 'browser',
    name: 'Firefox Browser',
    shortName: 'Firefox',
    category: 'Internet',
    description: 'Official ARGUS OS default browser (Linux WSLg Firefox, Windows Firefox & WebView fallback).',
    icon: 'globe',
    defaultSize: { width: 940, height: 600 },
  },
  {
    id: 'linux-manager',
    name: 'Linux Environment',
    shortName: 'WSL2 / Ubuntu',
    category: 'Linux',
    description: 'Detect WSL2, Ubuntu status, installed distributions, and setup workflow.',
    icon: 'server',
    defaultSize: { width: 760, height: 520 },
  },
  {
    id: 'system-monitor',
    name: 'System Monitor',
    shortName: 'Monitor',
    category: 'System',
    description: 'Live Windows host CPU, memory charts, and Linux environment telemetry.',
    icon: 'activity',
    defaultSize: { width: 820, height: 540 },
  },
  {
    id: 'security-center',
    name: 'Security Center',
    shortName: 'Security',
    category: 'System',
    description: 'Defensive Windows event visibility (Palantir WEF taxonomy) and isolation posture.',
    icon: 'shield',
    defaultSize: { width: 880, height: 560 },
  },
  {
    id: 'network-manager',
    name: 'Network Manager',
    shortName: 'Network',
    category: 'System',
    description: 'Host adapters, live DNS lookup, and HTTPS connectivity diagnostics.',
    icon: 'network',
    defaultSize: { width: 800, height: 520 },
  },
  {
    id: 'settings',
    name: 'System Settings',
    shortName: 'Settings',
    category: 'System',
    description: 'Wallpapers, themes, dock preferences, workspaces, and About ARGUS.',
    icon: 'settings',
    defaultSize: { width: 840, height: 560 },
  },
];

export const BUILTIN_WALLPAPERS: BuiltInWallpaper[] = [
  {
    id: 'argus-crimson',
    name: 'ARGUS Obsidian Crimson',
    description: 'Deep charcoal and subtle burgundy intelligence workstation backdrop.',
    cssBackground:
      'radial-gradient(circle at 18% 22%, rgba(159, 18, 57, 0.34), transparent 46%), ' +
      'radial-gradient(circle at 82% 76%, rgba(136, 19, 55, 0.28), transparent 50%), ' +
      'radial-gradient(circle at 55% 18%, rgba(30, 41, 59, 0.35), transparent 45%), ' +
      'linear-gradient(145deg, #07080b 0%, #101218 52%, #090a0e 100%)',
  },
  {
    id: 'cosmos-nebula',
    name: 'ARGUS Cosmos',
    description: 'Deep starfield violet-blue gradient inspired by Linux workstations.',
    cssBackground:
      'radial-gradient(circle at 20% 25%, rgba(124, 58, 237, 0.42), transparent 45%), ' +
      'radial-gradient(circle at 80% 70%, rgba(37, 99, 235, 0.36), transparent 50%), ' +
      'radial-gradient(circle at 55% 20%, rgba(236, 72, 153, 0.22), transparent 40%), ' +
      'linear-gradient(135deg, #070914 0%, #0f1029 48%, #090d16 100%)',
  },
  {
    id: 'graphite-obsidian',
    name: 'Graphite Precision',
    description: 'Minimal charcoal and subtle blue studio surface.',
    cssBackground:
      'radial-gradient(circle at 75% 20%, rgba(59, 130, 246, 0.24), transparent 48%), ' +
      'linear-gradient(160deg, #0c0e12 0%, #171b24 55%, #090b0f 100%)',
  },
  {
    id: 'arctic-aurora',
    name: 'Nordic Horizon',
    description: 'Cool slate and indigo depth for low-glare sessions.',
    cssBackground:
      'radial-gradient(circle at 30% 75%, rgba(14, 165, 233, 0.28), transparent 45%), ' +
      'radial-gradient(circle at 75% 25%, rgba(99, 102, 241, 0.28), transparent 45%), ' +
      'linear-gradient(135deg, #06131f 0%, #0f172a 60%, #090d16 100%)',
  },
  {
    id: 'jeen-daylight',
    name: 'Daylight Minimal',
    description: 'Clean neutral silver gradient designed for ARGUS Light.',
    cssBackground:
      'radial-gradient(circle at 80% 15%, rgba(59, 130, 246, 0.2), transparent 45%), ' +
      'linear-gradient(135deg, #dbe4f0 0%, #eef2f7 55%, #cfd8e6 100%)',
  },
];

export function getAppDefinition(id: AppId): AppDefinition {
  return APP_CATALOG.find((a) => a.id === id) ?? APP_CATALOG[0];
}
