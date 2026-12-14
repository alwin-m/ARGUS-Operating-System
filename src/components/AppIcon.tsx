import { Activity, Folder, Globe, LayoutGrid, Network, Server, Settings, ShieldCheck, Terminal } from 'lucide-react';

interface AppIconProps {
  name: string;
  size?: number;
}

export function AppIcon({ name, size = 20 }: AppIconProps) {
  switch (name) {
    case 'terminal':
      return <Terminal size={size} />;
    case 'folder':
      return <Folder size={size} />;
    case 'globe':
      return <Globe size={size} />;
    case 'server':
      return <Server size={size} />;
    case 'activity':
      return <Activity size={size} />;
    case 'shield':
      return <ShieldCheck size={size} />;
    case 'network':
      return <Network size={size} />;
    case 'settings':
      return <Settings size={size} />;
    default:
      return <LayoutGrid size={size} />;
  }
}
