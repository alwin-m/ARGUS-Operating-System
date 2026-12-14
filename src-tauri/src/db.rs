use rusqlite::{params, Connection, Result};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArgusPreferences {
    pub theme: String,
    pub accent_color: String,
    pub wallpaper_id: String,
    pub wallpaper_mode: String,
    pub wallpaper_custom_path: Option<String>,
    pub dock_position: String,
    pub dock_size: i64,
    pub dock_autohide: bool,
    pub icon_size: String,
    pub clock_24h: bool,
    pub font_size: i64,
    pub default_browser: String,
    pub search_engine: String,
    pub homepage: String,
    pub active_workspace_id: String,
}

impl Default for ArgusPreferences {
    fn default() -> Self {
        Self {
            theme: "argus-dark".to_string(),
            accent_color: "#9f1239".to_string(),
            wallpaper_id: "argus-crimson".to_string(),
            wallpaper_mode: "fill".to_string(),
            wallpaper_custom_path: None,
            dock_position: "left".to_string(),
            dock_size: 52,
            dock_autohide: false,
            icon_size: "medium".to_string(),
            clock_24h: true,
            font_size: 13,
            default_browser: "firefox".to_string(),
            search_engine: "google".to_string(),
            homepage: "https://www.google.com".to_string(),
            active_workspace_id: "ws-1".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopShortcut {
    pub id: String,
    pub label: String,
    pub kind: String,
    pub target: String,
    pub icon: String,
    pub x: i64,
    pub y: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceItem {
    pub id: String,
    pub name: String,
    pub sort_order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationItem {
    pub id: String,
    pub title: String,
    pub body: String,
    pub level: String,
    pub created_at: String,
    pub read: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookmarkItem {
    pub id: String,
    pub title: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArgusStateSnapshot {
    pub preferences: ArgusPreferences,
    pub shortcuts: Vec<DesktopShortcut>,
    pub pinned_apps: Vec<String>,
    pub workspaces: Vec<WorkspaceItem>,
    pub notifications: Vec<NotificationItem>,
    pub bookmarks: Vec<BookmarkItem>,
}

pub fn init_db(db_path: &Path) -> Result<Connection> {
    if let Some(parent) = db_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let conn = Connection::open(db_path)?;
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS preferences (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            payload_json TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS shortcuts (
            id TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            kind TEXT NOT NULL,
            target TEXT NOT NULL,
            icon TEXT NOT NULL,
            x INTEGER NOT NULL,
            y INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS pinned_apps (
            app_id TEXT PRIMARY KEY,
            sort_order INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS workspaces (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            sort_order INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notifications (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            level TEXT NOT NULL,
            created_at TEXT NOT NULL,
            read INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS bookmarks (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            url TEXT NOT NULL
        );
        ",
    )?;
    seed_defaults(&conn)?;
    Ok(conn)
}

fn seed_defaults(conn: &Connection) -> Result<()> {
    let pref_count: i64 = conn.query_row("SELECT COUNT(*) FROM preferences", [], |r| r.get(0))?;
    if pref_count == 0 {
        let json = serde_json::to_string(&ArgusPreferences::default()).unwrap_or_default();
        conn.execute("INSERT INTO preferences (id, payload_json) VALUES (1, ?1)", params![json])?;
    }

    let ws_count: i64 = conn.query_row("SELECT COUNT(*) FROM workspaces", [], |r| r.get(0))?;
    if ws_count == 0 {
        conn.execute("INSERT INTO workspaces (id, name, sort_order) VALUES ('ws-1', 'Workspace 1', 0)", [])?;
        conn.execute("INSERT INTO workspaces (id, name, sort_order) VALUES ('ws-2', 'Linux Dev', 1)", [])?;
    }

    let pin_count: i64 = conn.query_row("SELECT COUNT(*) FROM pinned_apps", [], |r| r.get(0))?;
    if pin_count == 0 {
        let defaults = ["files", "terminal", "browser", "linux-manager", "system-monitor", "security-center", "network-manager", "settings"];
        for (idx, app_id) in defaults.iter().enumerate() {
            conn.execute(
                "INSERT INTO pinned_apps (app_id, sort_order) VALUES (?1, ?2)",
                params![app_id, idx as i64],
            )?;
        }
    }

    let sc_count: i64 = conn.query_row("SELECT COUNT(*) FROM shortcuts", [], |r| r.get(0))?;
    if sc_count == 0 {
        let shortcuts = [
            ("sc-terminal", "Linux Terminal", "app", "terminal", "terminal", 24, 24),
            ("sc-files", "File Explorer", "app", "files", "folder", 24, 122),
            ("sc-linux", "Linux Environment", "app", "linux-manager", "server", 24, 220),
            ("sc-browser", "ARGUS Browser", "app", "browser", "globe", 24, 318),
        ];
        for (id, label, kind, target, icon, x, y) in shortcuts {
            conn.execute(
                "INSERT INTO shortcuts (id, label, kind, target, icon, x, y) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![id, label, kind, target, icon, x, y],
            )?;
        }
    }

    let bm_count: i64 = conn.query_row("SELECT COUNT(*) FROM bookmarks", [], |r| r.get(0))?;
    if bm_count == 0 {
        conn.execute(
            "INSERT INTO bookmarks (id, title, url) VALUES ('bm-1', 'Ubuntu Documentation', 'https://ubuntu.com/tutorials')",
            [],
        )?;
        conn.execute(
            "INSERT INTO bookmarks (id, title, url) VALUES ('bm-2', 'Microsoft WSL Docs', 'https://learn.microsoft.com/en-us/windows/wsl/')",
            [],
        )?;
    }

    Ok(())
}

pub fn load_snapshot(conn: &Connection) -> Result<ArgusStateSnapshot> {
    let payload: String = conn.query_row("SELECT payload_json FROM preferences WHERE id = 1", [], |r| r.get(0))?;
    let preferences: ArgusPreferences = serde_json::from_str(&payload).unwrap_or_default();

    let mut sc_stmt = conn.prepare("SELECT id, label, kind, target, icon, x, y FROM shortcuts ORDER BY rowid")?;
    let shortcuts = sc_stmt
        .query_map([], |r| {
            Ok(DesktopShortcut {
                id: r.get(0)?,
                label: r.get(1)?,
                kind: r.get(2)?,
                target: r.get(3)?,
                icon: r.get(4)?,
                x: r.get(5)?,
                y: r.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

    let mut pin_stmt = conn.prepare("SELECT app_id FROM pinned_apps ORDER BY sort_order")?;
    let pinned_apps = pin_stmt.query_map([], |r| r.get(0))?.collect::<Result<Vec<String>>>()?;

    let mut ws_stmt = conn.prepare("SELECT id, name, sort_order FROM workspaces ORDER BY sort_order")?;
    let workspaces = ws_stmt
        .query_map([], |r| {
            Ok(WorkspaceItem {
                id: r.get(0)?,
                name: r.get(1)?,
                sort_order: r.get(2)?,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

    let mut nt_stmt = conn.prepare(
        "SELECT id, title, body, level, created_at, read FROM notifications ORDER BY rowid DESC LIMIT 50",
    )?;
    let notifications = nt_stmt
        .query_map([], |r| {
            Ok(NotificationItem {
                id: r.get(0)?,
                title: r.get(1)?,
                body: r.get(2)?,
                level: r.get(3)?,
                created_at: r.get(4)?,
                read: r.get::<_, i64>(5)? != 0,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

    let mut bm_stmt = conn.prepare("SELECT id, title, url FROM bookmarks ORDER BY rowid")?;
    let bookmarks = bm_stmt
        .query_map([], |r| {
            Ok(BookmarkItem {
                id: r.get(0)?,
                title: r.get(1)?,
                url: r.get(2)?,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

    Ok(ArgusStateSnapshot {
        preferences,
        shortcuts,
        pinned_apps,
        workspaces,
        notifications,
        bookmarks,
    })
}

pub fn save_preferences(conn: &Connection, prefs: &ArgusPreferences) -> Result<()> {
    let json = serde_json::to_string(prefs).unwrap_or_default();
    conn.execute("UPDATE preferences SET payload_json = ?1 WHERE id = 1", params![json])?;
    Ok(())
}

pub fn save_shortcuts(conn: &Connection, shortcuts: &[DesktopShortcut]) -> Result<()> {
    conn.execute("DELETE FROM shortcuts", [])?;
    for sc in shortcuts {
        conn.execute(
            "INSERT INTO shortcuts (id, label, kind, target, icon, x, y) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![sc.id, sc.label, sc.kind, sc.target, sc.icon, sc.x, sc.y],
        )?;
    }
    Ok(())
}

pub fn save_pinned_apps(conn: &Connection, pins: &[String]) -> Result<()> {
    conn.execute("DELETE FROM pinned_apps", [])?;
    for (idx, app_id) in pins.iter().enumerate() {
        conn.execute(
            "INSERT INTO pinned_apps (app_id, sort_order) VALUES (?1, ?2)",
            params![app_id, idx as i64],
        )?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initializes_and_persists_state() {
        let dir = std::env::temp_dir().join("argus_db_test");
        let _ = std::fs::remove_dir_all(&dir);
        let db_path = dir.join("argus.db");
        let conn = init_db(&db_path).expect("db init");
        let mut snap = load_snapshot(&conn).expect("load snapshot");
        assert_eq!(snap.preferences.theme, "argus-dark");
        assert!(!snap.shortcuts.is_empty());

        snap.preferences.theme = "argus-light".to_string();
        save_preferences(&conn, &snap.preferences).expect("save prefs");
        let updated = load_snapshot(&conn).expect("reload");
        assert_eq!(updated.preferences.theme, "argus-light");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
