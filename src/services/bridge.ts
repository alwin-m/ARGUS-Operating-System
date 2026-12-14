import type {
  ArgusPreferences,
  ArgusStateSnapshot,
  DesktopShortcut,
  DirectoryListing,
  DnsResolutionResult,
  FirefoxIntegrationStatus,
  FirefoxStatus,
  HostMetrics,
  LinuxCommandResult,
  NetworkAdapterInfo,
  ReaderPageResult,
  SearchResponse,
  SecurityEventsResponse,
  TrashItem,
  UrlProbeResult,
  WorkspaceItem,
  WslEnvironmentStatus,
} from '../types/argus';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

async function apiPost<T>(endpoint: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`/_argus_api/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

async function apiGet<T>(endpoint: string): Promise<T> {
  const res = await fetch(`/_argus_api/${endpoint}`);
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export const argusBridge = {
  runtimeLabel(): string {
    return isTauriRuntime() ? 'Tauri 2 Native (Rust + SQLite)' : 'Vite Dev Bridge (Local Node + WSL2 IPC)';
  },

  async getState(): Promise<ArgusStateSnapshot> {
    if (isTauriRuntime()) return tauriInvoke<ArgusStateSnapshot>('get_argus_state');
    return apiGet<ArgusStateSnapshot>('state');
  },

  async savePreferences(prefs: ArgusPreferences): Promise<void> {
    if (isTauriRuntime()) return tauriInvoke<void>('update_preferences', { prefs });
    await apiPost('preferences', { prefs });
  },

  async saveShortcuts(shortcuts: DesktopShortcut[]): Promise<void> {
    if (isTauriRuntime()) return tauriInvoke<void>('update_shortcuts', { shortcuts });
    await apiPost('shortcuts', { shortcuts });
  },

  async savePinnedApps(pins: string[]): Promise<void> {
    if (isTauriRuntime()) return tauriInvoke<void>('update_pinned_apps', { pins });
    await apiPost('pins', { pins });
  },

  async saveWorkspaces(workspaces: WorkspaceItem[]): Promise<void> {
    if (isTauriRuntime()) return; // Phase 9 Rust table hook
    await apiPost('workspaces', { workspaces });
  },

  async checkWslEnvironment(): Promise<WslEnvironmentStatus> {
    if (isTauriRuntime()) return tauriInvoke<WslEnvironmentStatus>('check_wsl_environment');
    return apiGet<WslEnvironmentStatus>('wsl/status');
  },

  async runWslCommand(distro: string, command: string): Promise<LinuxCommandResult> {
    if (isTauriRuntime()) return tauriInvoke<LinuxCommandResult>('run_wsl_command', { distro, command });
    return apiPost<LinuxCommandResult>('wsl/exec', { distro, command });
  },

  async getHostMetrics(): Promise<HostMetrics> {
    if (isTauriRuntime()) return tauriInvoke<HostMetrics>('get_host_metrics');
    return apiGet<HostMetrics>('host/metrics');
  },

  async getFirefoxStatus(): Promise<FirefoxStatus> {
    if (isTauriRuntime()) return tauriInvoke<FirefoxStatus>('get_firefox_status');
    return apiGet<FirefoxStatus>('firefox/status');
  },

  async launchFirefox(url?: string): Promise<void> {
    if (isTauriRuntime()) return tauriInvoke<void>('open_firefox', { url: url ?? null });
    await apiPost('firefox/launch', { url });
  },

  async getFirefoxIntegrationStatus(): Promise<FirefoxIntegrationStatus> {
    if (isTauriRuntime()) {
      return tauriInvoke<FirefoxIntegrationStatus>('get_firefox_integration_status');
    }
    return apiGet<FirefoxIntegrationStatus>('firefox/integration');
  },

  async launchArgusFirefox(
    target: 'auto' | 'linux-wslg' | 'windows-host',
    url?: string,
    profile?: string
  ): Promise<string> {
    if (isTauriRuntime()) {
      return tauriInvoke<string>('launch_argus_firefox', {
        target,
        url: url ?? null,
        profile: profile ?? null,
      });
    }
    const res = await apiPost<{ message: string }>('firefox/launch-argus', { target, url, profile });
    return res.message;
  },

  async installLinuxFirefox(distro: string): Promise<LinuxCommandResult> {
    const cmd = 'bash scripts/linux/setup-firefox-default.sh';
    return this.runWslCommand(distro, cmd);
  },

  async setLinuxDefaultBrowser(distro: string): Promise<LinuxCommandResult> {
    const cmd =
      'xdg-settings set default-web-browser argus-firefox.desktop || xdg-settings set default-web-browser firefox.desktop; ' +
      'xdg-mime default argus-firefox.desktop x-scheme-handler/http x-scheme-handler/https text/html application/xhtml+xml || true; ' +
      'xdg-settings get default-web-browser';
    return this.runWslCommand(distro, cmd);
  },

  async probeUrl(url: string): Promise<UrlProbeResult> {
    if (isTauriRuntime()) return tauriInvoke<UrlProbeResult>('probe_url', { url });
    return apiPost<UrlProbeResult>('browser/probe', { url });
  },

  async openBrowserWindow(url: string): Promise<void> {
    if (isTauriRuntime()) return tauriInvoke<void>('open_native_webview', { url });
    await apiPost('browser/open-external', { url });
  },

  async searchWeb(query: string): Promise<SearchResponse> {
    if (isTauriRuntime()) return tauriInvoke<SearchResponse>('search_web_query', { query });
    return apiPost<SearchResponse>('browser/search', { query });
  },

  async fetchReaderView(url: string): Promise<ReaderPageResult> {
    if (isTauriRuntime()) return tauriInvoke<ReaderPageResult>('fetch_reader_view', { url });
    return apiPost<ReaderPageResult>('browser/reader', { url });
  },

  async getSecurityEvents(limitPerChannel = 20): Promise<SecurityEventsResponse> {
    if (isTauriRuntime()) {
      return tauriInvoke<SecurityEventsResponse>('get_security_events', { limitPerChannel });
    }
    return apiPost<SecurityEventsResponse>('security/events', { limitPerChannel });
  },

  async listDirectory(path: string): Promise<DirectoryListing> {
    if (isTauriRuntime()) return tauriInvoke<DirectoryListing>('fs_list_dir', { path });
    return apiPost<DirectoryListing>('fs/list', { path });
  },

  async createFolder(parent: string, name: string): Promise<string> {
    if (isTauriRuntime()) return tauriInvoke<string>('fs_create_folder', { parent, name });
    const out = await apiPost<{ path: string }>('fs/mkdir', { parent, name });
    return out.path;
  },

  async renameEntry(path: string, newName: string): Promise<string> {
    if (isTauriRuntime()) return tauriInvoke<string>('fs_rename_entry', { path, newName });
    const out = await apiPost<{ path: string }>('fs/rename', { path, newName });
    return out.path;
  },

  async deleteEntry(path: string): Promise<void> {
    if (isTauriRuntime()) return tauriInvoke<void>('fs_delete_entry', { path });
    await apiPost('fs/delete', { path });
  },

  async copyEntry(srcPath: string, destDir: string): Promise<string> {
    if (isTauriRuntime()) return tauriInvoke<string>('fs_copy_entry', { srcPath, destDir });
    const out = await apiPost<{ path: string }>('fs/copy', { srcPath, destDir });
    return out.path;
  },

  async moveEntry(srcPath: string, destDir: string): Promise<string> {
    if (isTauriRuntime()) return tauriInvoke<string>('fs_move_entry', { srcPath, destDir });
    const out = await apiPost<{ path: string }>('fs/move', { srcPath, destDir });
    return out.path;
  },

  async moveToTrash(path: string): Promise<TrashItem> {
    if (isTauriRuntime()) return tauriInvoke<TrashItem>('fs_trash_move', { path });
    return apiPost<TrashItem>('fs/trash/move', { path });
  },

  async listTrash(): Promise<TrashItem[]> {
    if (isTauriRuntime()) return tauriInvoke<TrashItem[]>('fs_trash_list');
    return apiGet<TrashItem[]>('fs/trash/list');
  },

  async restoreFromTrash(trashId: string): Promise<string> {
    if (isTauriRuntime()) return tauriInvoke<string>('fs_trash_restore', { trashId });
    const out = await apiPost<{ path: string }>('fs/trash/restore', { trashId });
    return out.path;
  },

  async emptyTrash(): Promise<void> {
    if (isTauriRuntime()) return tauriInvoke<void>('fs_trash_empty');
    await apiPost('fs/trash/empty', {});
  },

  async getNetworkAdapters(): Promise<NetworkAdapterInfo[]> {
    if (isTauriRuntime()) return tauriInvoke<NetworkAdapterInfo[]>('get_network_adapters');
    return apiGet<NetworkAdapterInfo[]>('network/adapters');
  },

  async resolveDns(hostname: string): Promise<DnsResolutionResult> {
    if (isTauriRuntime()) return tauriInvoke<DnsResolutionResult>('resolve_dns', { hostname });
    return apiPost<DnsResolutionResult>('network/dns', { hostname });
  },
};
