export type ThemeMode = 'argus-dark' | 'argus-light';
export type WallpaperMode = 'fill' | 'fit' | 'stretch' | 'center' | 'tile';
export type DockPosition = 'left' | 'bottom';
export type IconSize = 'small' | 'medium' | 'large';
export type SearchEngine = 'google' | 'duckduckgo' | 'startpage';
export type SnapMode = 'none' | 'left' | 'right';

export type AppId =
  | 'terminal'
  | 'files'
  | 'browser'
  | 'linux-manager'
  | 'system-monitor'
  | 'security-center'
  | 'network-manager'
  | 'settings'
  | 'app-center';

export interface ArgusPreferences {
  theme: ThemeMode;
  accentColor: string;
  wallpaperId: string;
  wallpaperMode: WallpaperMode;
  wallpaperCustomPath: string | null;
  dockPosition: DockPosition;
  dockSize: number;
  dockAutohide: boolean;
  iconSize: IconSize;
  clock24h: boolean;
  fontSize: number;
  defaultBrowser: 'firefox' | 'firefox-windows' | 'integrated';
  searchEngine: SearchEngine;
  homepage: string;
  activeWorkspaceId: string;
}

export interface DesktopShortcut {
  id: string;
  label: string;
  kind: 'app' | 'folder' | 'url';
  target: string;
  icon: string;
  x: number;
  y: number;
}

export interface WorkspaceItem {
  id: string;
  name: string;
  sortOrder: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  level: 'info' | 'success' | 'warning' | 'error';
  createdAt: string;
  read: boolean;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
}

export interface ArgusStateSnapshot {
  preferences: ArgusPreferences;
  shortcuts: DesktopShortcut[];
  pinnedApps: string[];
  workspaces: WorkspaceItem[];
  notifications: NotificationItem[];
  bookmarks: BookmarkItem[];
}

export interface WslDistroInfo {
  name: string;
  state: string;
  version: number;
  isDefault: boolean;
}

export interface WslEnvironmentStatus {
  wslExecutableFound: boolean;
  wslInstalled: boolean;
  wsl2Supported: boolean;
  ubuntuInstalled: boolean;
  defaultDistro: string | null;
  distros: WslDistroInfo[];
  statusMessage: string;
  setupRequiredReason: string | null;
}

export interface LinuxCommandResult {
  distro: string;
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface HostMetrics {
  hostname: string;
  osName: string;
  osVersion: string;
  cpuCount: number;
  cpuUsagePercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  userHome: string;
  desktopDir: string;
  documentsDir: string;
  downloadsDir: string;
}

export interface FirefoxStatus {
  installed: boolean;
  executablePath: string | null;
  version: string | null;
  installGuidance: string;
}

export interface FileEntry {
  name: string;
  path: string;
  isDir: boolean;
  sizeBytes: number;
  modifiedEpochMs: number;
}

export interface TrashItem {
  trashId: string;
  name: string;
  originalPath: string;
  isDir: boolean;
  sizeBytes: number;
  deletedAt: string;
}

export interface NetworkAdapterInfo {
  name: string;
  addresses: string[];
  internal: boolean;
  mac: string | null;
}

export interface DnsResolutionResult {
  hostname: string;
  resolvedIps: string[];
  latencyMs: number;
  error: string | null;
}

export interface DirectoryListing {
  path: string;
  parentPath: string | null;
  entries: FileEntry[];
}

export interface FirefoxProfileInfo {
  name: string;
  path: string;
  isDefault: boolean;
  environment: 'linux' | 'windows';
}

export interface LinuxFirefoxStatus {
  wslAvailable: boolean;
  distro: string | null;
  installed: boolean;
  binaryPath: string | null;
  version: string | null;
  wslgReady: boolean;
  isDefaultBrowser: boolean;
  defaultBrowserDesktop: string | null;
  mimeHttpHandler: string | null;
  guidance: string;
}

export interface WindowsFirefoxStatus {
  installed: boolean;
  executablePath: string | null;
  version: string | null;
  guidance: string;
}

export interface FirefoxIntegrationStatus {
  linux: LinuxFirefoxStatus;
  windows: WindowsFirefoxStatus;
  preferredTarget: 'linux-wslg' | 'windows-host' | 'unavailable';
  profiles: FirefoxProfileInfo[];
}

export interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

export interface SearchResponse {
  query: string;
  results: SearchResultItem[];
  googleUrl: string;
  duckduckgoUrl: string;
}

export interface ReaderPageResult {
  url: string;
  title: string;
  paragraphs: string[];
  links: Array<{ text: string; url: string }>;
  error: string | null;
}

export interface UrlProbeResult {
  url: string;
  reachable: boolean;
  statusCode: number | null;
  latencyMs: number;
  embeddableInIframe: boolean;
  restrictionReason: string | null;
  finalUrl: string;
  error: string | null;
}

export interface BrowserHistoryItem {
  id: string;
  url: string;
  title: string;
  visitedAt: string;
}

export interface WindowsSecurityEvent {
  recordId: string;
  channel: string;
  eventId: number;
  level: string;
  provider: string;
  computer: string;
  timeCreated: string;
}

export interface EventChannelStatus {
  channel: string;
  accessible: boolean;
  error: string | null;
  eventCount: number;
}

export interface SecurityEventsResponse {
  channels: EventChannelStatus[];
  events: WindowsSecurityEvent[];
  collectedAt: string;
}

export interface WindowInstance {
  windowId: string;
  appId: AppId;
  title: string;
  workspaceId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  maximized: boolean;
  snap?: SnapMode;
  zIndex: number;
  initialData?: Record<string, string>;
}
