mod db;
mod firefox;
mod fs_ops;
mod network;
mod security;
mod sys_info;
mod wallpaper;
mod wsl;

use db::{
    init_db, load_snapshot, save_pinned_apps, save_preferences, save_shortcuts,
    ArgusPreferences, ArgusStateSnapshot, DesktopShortcut,
};
use firefox::{
    get_full_firefox_status, launch_firefox_for_environment, FirefoxIntegrationStatus,
};
use fs_ops::{
    copy_entry, move_entry, trash_empty, trash_list, trash_move, trash_restore, DirectoryListing,
    TrashItem,
};
use network::{list_network_adapters, resolve_dns_host, DnsResolutionResult, NetworkAdapterInfo};
use rusqlite::Connection;
use std::path::PathBuf;
use std::sync::Mutex;
use security::{query_windows_events, SecurityEventsResponse};
use sys_info::{
    collect_host_metrics, detect_firefox, fetch_reader_via_curl, launch_firefox, probe_http_url,
    search_web_via_curl, FirefoxStatus, HostMetrics, ReaderPageResult, SearchResponse,
    UrlProbeResult,
};
use tauri::{Manager, State, WebviewUrl, WebviewWindowBuilder};
use wsl::{detect_wsl_environment, execute_wsl_command, LinuxCommandResult, WslEnvironmentStatus};

pub struct AppState {
    pub db: Mutex<Connection>,
    pub data_dir: PathBuf,
}

#[tauri::command]
fn get_argus_state(state: State<'_, AppState>) -> Result<ArgusStateSnapshot, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    load_snapshot(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
fn update_preferences(state: State<'_, AppState>, prefs: ArgusPreferences) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    save_preferences(&conn, &prefs).map_err(|e| e.to_string())
}

#[tauri::command]
fn update_shortcuts(
    state: State<'_, AppState>,
    shortcuts: Vec<DesktopShortcut>,
) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    save_shortcuts(&conn, &shortcuts).map_err(|e| e.to_string())
}

#[tauri::command]
fn update_pinned_apps(state: State<'_, AppState>, pins: Vec<String>) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    save_pinned_apps(&conn, &pins).map_err(|e| e.to_string())
}

#[tauri::command]
fn check_wsl_environment() -> WslEnvironmentStatus {
    detect_wsl_environment()
}

#[tauri::command]
fn run_wsl_command(distro: String, command: String) -> Result<LinuxCommandResult, String> {
    execute_wsl_command(&distro, &command)
}

#[tauri::command]
fn get_host_metrics() -> HostMetrics {
    collect_host_metrics()
}

#[tauri::command]
fn get_firefox_status() -> FirefoxStatus {
    detect_firefox()
}

#[tauri::command]
fn open_firefox(url: Option<String>) -> Result<(), String> {
    launch_firefox(url.as_deref())
}

#[tauri::command]
fn get_firefox_integration_status() -> FirefoxIntegrationStatus {
    get_full_firefox_status()
}

#[tauri::command]
fn launch_argus_firefox(
    target: String,
    url: Option<String>,
    profile: Option<String>,
) -> Result<String, String> {
    launch_firefox_for_environment(&target, url.as_deref(), profile.as_deref())
}

#[tauri::command]
fn probe_url(url: String) -> UrlProbeResult {
    probe_http_url(&url)
}

#[tauri::command]
fn search_web_query(query: String) -> SearchResponse {
    search_web_via_curl(&query)
}

#[tauri::command]
fn fetch_reader_view(url: String) -> ReaderPageResult {
    fetch_reader_via_curl(&url)
}

#[tauri::command]
fn open_native_webview(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let parsed: tauri::Url = url.parse().map_err(|e| format!("Invalid URL: {e}"))?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Only http and https URLs are permitted".to_string());
    }
    let label = format!("argus-browser-{}", chrono::Utc::now().timestamp_millis());
    WebviewWindowBuilder::new(&app, label, WebviewUrl::External(parsed))
        .title("ARGUS Browser — Native WebView2")
        .inner_size(1100.0, 740.0)
        .build()
        .map_err(|e| format!("Failed to open native WebView2 window: {e}"))?;
    Ok(())
}

#[tauri::command]
fn get_security_events(limit_per_channel: Option<usize>) -> SecurityEventsResponse {
    query_windows_events(limit_per_channel.unwrap_or(20))
}

#[tauri::command]
fn fs_list_dir(path: String) -> Result<DirectoryListing, String> {
    fs_ops::list_directory(&path)
}

#[tauri::command]
fn fs_create_folder(parent: String, name: String) -> Result<String, String> {
    fs_ops::create_folder(&parent, &name)
}

#[tauri::command]
fn fs_delete_entry(path: String) -> Result<(), String> {
    fs_ops::delete_entry(&path)
}

#[tauri::command]
fn fs_rename_entry(path: String, new_name: String) -> Result<String, String> {
    fs_ops::rename_entry(&path, &new_name)
}

#[tauri::command]
fn fs_copy_entry(src_path: String, dest_dir: String) -> Result<String, String> {
    copy_entry(&src_path, &dest_dir)
}

#[tauri::command]
fn fs_move_entry(src_path: String, dest_dir: String) -> Result<String, String> {
    move_entry(&src_path, &dest_dir)
}

#[tauri::command]
fn fs_trash_move(state: State<'_, AppState>, path: String) -> Result<TrashItem, String> {
    trash_move(&path, &state.data_dir.join("recycle-bin"))
}

#[tauri::command]
fn fs_trash_list(state: State<'_, AppState>) -> Vec<TrashItem> {
    trash_list(&state.data_dir.join("recycle-bin"))
}

#[tauri::command]
fn fs_trash_restore(state: State<'_, AppState>, trash_id: String) -> Result<String, String> {
    trash_restore(&trash_id, &state.data_dir.join("recycle-bin"))
}

#[tauri::command]
fn fs_trash_empty(state: State<'_, AppState>) -> Result<(), String> {
    trash_empty(&state.data_dir.join("recycle-bin"))
}

#[tauri::command]
fn get_network_adapters() -> Vec<NetworkAdapterInfo> {
    list_network_adapters()
}

#[tauri::command]
fn resolve_dns(hostname: String) -> DnsResolutionResult {
    resolve_dns_host(&hostname)
}

#[tauri::command]
fn import_custom_wallpaper(
    state: State<'_, AppState>,
    source_path: String,
) -> Result<String, String> {
    wallpaper::import_wallpaper(&source_path, &state.data_dir.join("wallpapers"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("argus-os"));
            let conn = init_db(&data_dir.join("argus.db"))?;
            app.manage(AppState {
                db: Mutex::new(conn),
                data_dir,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_argus_state,
            update_preferences,
            update_shortcuts,
            update_pinned_apps,
            check_wsl_environment,
            run_wsl_command,
            get_host_metrics,
            get_firefox_status,
            open_firefox,
            get_firefox_integration_status,
            launch_argus_firefox,
            probe_url,
            search_web_query,
            fetch_reader_view,
            open_native_webview,
            get_security_events,
            fs_list_dir,
            fs_create_folder,
            fs_delete_entry,
            fs_rename_entry,
            fs_copy_entry,
            fs_move_entry,
            fs_trash_move,
            fs_trash_list,
            fs_trash_restore,
            fs_trash_empty,
            get_network_adapters,
            resolve_dns,
            import_custom_wallpaper,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ARGUS OS");
}
