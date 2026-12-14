use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub modified_epoch_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectoryListing {
    pub path: String,
    pub parent_path: Option<String>,
    pub entries: Vec<FileEntry>,
}

fn is_protected_path(target: &Path) -> bool {
    let lower = target.to_string_lossy().to_lowercase();
    let blocked = [
        "c:\\windows",
        "c:\\program files",
        "c:\\program files (x86)",
        "c:\\programdata",
    ];
    blocked.iter().any(|prefix| lower == *prefix || lower.starts_with(&format!("{prefix}\\")))
}

pub fn list_directory(path: &str) -> Result<DirectoryListing, String> {
    let target = PathBuf::from(path);
    if !target.is_dir() {
        return Err(format!("Directory does not exist: {path}"));
    }
    let read_dir = fs::read_dir(&target).map_err(|e| format!("Failed to read directory: {e}"))?;
    let mut entries = Vec::new();
    for entry in read_dir.flatten() {
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let modified_epoch_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        entries.push(FileEntry {
            name: entry.file_name().to_string_lossy().to_string(),
            path: entry.path().to_string_lossy().to_string(),
            is_dir: meta.is_dir(),
            size_bytes: if meta.is_dir() { 0 } else { meta.len() },
            modified_epoch_ms,
        });
    }
    entries.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then(a.name.to_lowercase().cmp(&b.name.to_lowercase())));

    Ok(DirectoryListing {
        path: target.to_string_lossy().to_string(),
        parent_path: target.parent().map(|p| p.to_string_lossy().to_string()),
        entries,
    })
}

pub fn create_folder(parent: &str, name: &str) -> Result<String, String> {
    if name.trim().is_empty() || name.contains(['/', '\\', ':']) {
        return Err("Invalid folder name".to_string());
    }
    let target = Path::new(parent).join(name.trim());
    if is_protected_path(&target) {
        return Err("Refused to modify protected system directory".to_string());
    }
    fs::create_dir(&target).map_err(|e| format!("Failed to create folder: {e}"))?;
    Ok(target.to_string_lossy().to_string())
}

pub fn delete_entry(path: &str) -> Result<(), String> {
    let target = Path::new(path);
    if is_protected_path(target) {
        return Err("Refused to delete protected system path".to_string());
    }
    if target.is_dir() {
        fs::remove_dir_all(target).map_err(|e| format!("Failed to remove directory: {e}"))
    } else {
        fs::remove_file(target).map_err(|e| format!("Failed to remove file: {e}"))
    }
}

pub fn rename_entry(path: &str, new_name: &str) -> Result<String, String> {
    if new_name.trim().is_empty() || new_name.contains(['/', '\\', ':']) {
        return Err("Invalid target name".to_string());
    }
    let src = Path::new(path);
    let parent = src.parent().ok_or_else(|| "Path has no parent".to_string())?;
    let dst = parent.join(new_name.trim());
    if is_protected_path(src) || is_protected_path(&dst) {
        return Err("Refused to modify protected system path".to_string());
    }
    fs::rename(src, &dst).map_err(|e| format!("Failed to rename: {e}"))?;
    Ok(dst.to_string_lossy().to_string())
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| format!("Failed to create destination dir: {e}"))?;
    for entry in fs::read_dir(src).map_err(|e| format!("Failed reading dir: {e}"))? {
        let entry = entry.map_err(|e| e.to_string())?;
        let target = dst.join(entry.file_name());
        if entry.file_type().map_err(|e| e.to_string())?.is_dir() {
            copy_dir_recursive(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), &target).map_err(|e| format!("Failed copying file: {e}"))?;
        }
    }
    Ok(())
}

pub fn copy_entry(src_path: &str, dest_dir: &str) -> Result<String, String> {
    let src = Path::new(src_path);
    let name = src.file_name().ok_or_else(|| "Source has no filename".to_string())?;
    let dst = Path::new(dest_dir).join(name);
    if is_protected_path(src) || is_protected_path(&dst) {
        return Err("Refused to copy from/to protected system path".to_string());
    }
    if dst.exists() {
        return Err(format!("Destination already exists: {}", dst.to_string_lossy()));
    }
    if src.is_dir() {
        copy_dir_recursive(src, &dst)?;
    } else {
        fs::copy(src, &dst).map_err(|e| format!("Failed to copy file: {e}"))?;
    }
    Ok(dst.to_string_lossy().to_string())
}

pub fn move_entry(src_path: &str, dest_dir: &str) -> Result<String, String> {
    let src = Path::new(src_path);
    let name = src.file_name().ok_or_else(|| "Source has no filename".to_string())?;
    let dst = Path::new(dest_dir).join(name);
    if is_protected_path(src) || is_protected_path(&dst) {
        return Err("Refused to move protected system path".to_string());
    }
    if dst.exists() {
        return Err(format!("Destination already exists: {}", dst.to_string_lossy()));
    }
    if fs::rename(src, &dst).is_err() {
        copy_entry(src_path, dest_dir)?;
        delete_entry(src_path)?;
    }
    Ok(dst.to_string_lossy().to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashItem {
    pub trash_id: String,
    pub name: String,
    pub original_path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub deleted_at: String,
}

fn load_trash_index(trash_dir: &Path) -> Vec<TrashItem> {
    let idx_path = trash_dir.join("index.json");
    if let Ok(raw) = fs::read_to_string(idx_path) {
        if let Ok(items) = serde_json::from_str::<Vec<TrashItem>>(&raw) {
            return items;
        }
    }
    vec![]
}

fn save_trash_index(trash_dir: &Path, items: &[TrashItem]) -> Result<(), String> {
    fs::create_dir_all(trash_dir).map_err(|e| e.to_string())?;
    let json = serde_json::to_string_pretty(items).map_err(|e| e.to_string())?;
    fs::write(trash_dir.join("index.json"), json).map_err(|e| e.to_string())
}

pub fn trash_move(path: &str, trash_dir: &Path) -> Result<TrashItem, String> {
    let src = Path::new(path);
    if !src.exists() {
        return Err(format!("Path does not exist: {path}"));
    }
    if is_protected_path(src) {
        return Err("Refused to recycle protected system path".to_string());
    }
    let meta = fs::metadata(src).map_err(|e| e.to_string())?;
    let name = src
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "item".to_string());
    let trash_id = format!("trash_{}", chrono::Utc::now().timestamp_millis());
    let items_dir = trash_dir.join("items");
    fs::create_dir_all(&items_dir).map_err(|e| e.to_string())?;
    let stored = items_dir.join(&trash_id);

    if fs::rename(src, &stored).is_err() {
        if meta.is_dir() {
            copy_dir_recursive(src, &stored)?;
            fs::remove_dir_all(src).map_err(|e| e.to_string())?;
        } else {
            fs::copy(src, &stored).map_err(|e| e.to_string())?;
            fs::remove_file(src).map_err(|e| e.to_string())?;
        }
    }

    let item = TrashItem {
        trash_id,
        name,
        original_path: src.to_string_lossy().to_string(),
        is_dir: meta.is_dir(),
        size_bytes: if meta.is_dir() { 0 } else { meta.len() },
        deleted_at: chrono::Utc::now().to_rfc3339(),
    };
    let mut index = load_trash_index(trash_dir);
    index.insert(0, item.clone());
    save_trash_index(trash_dir, &index)?;
    Ok(item)
}

pub fn trash_list(trash_dir: &Path) -> Vec<TrashItem> {
    load_trash_index(trash_dir)
}

pub fn trash_restore(trash_id: &str, trash_dir: &Path) -> Result<String, String> {
    let mut index = load_trash_index(trash_dir);
    let pos = index
        .iter()
        .position(|i| i.trash_id == trash_id)
        .ok_or_else(|| "Recycle bin item not found".to_string())?;
    let item = index[pos].clone();
    let stored = trash_dir.join("items").join(&item.trash_id);
    let dst = Path::new(&item.original_path);
    if is_protected_path(dst) {
        return Err("Refused restoring into protected path".to_string());
    }
    if dst.exists() {
        return Err(format!("Original location already exists: {}", item.original_path));
    }
    if let Some(parent) = dst.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    if fs::rename(&stored, dst).is_err() {
        if item.is_dir {
            copy_dir_recursive(&stored, dst)?;
            fs::remove_dir_all(&stored).map_err(|e| e.to_string())?;
        } else {
            fs::copy(&stored, dst).map_err(|e| e.to_string())?;
            fs::remove_file(&stored).map_err(|e| e.to_string())?;
        }
    }
    index.remove(pos);
    save_trash_index(trash_dir, &index)?;
    Ok(item.original_path)
}

pub fn trash_empty(trash_dir: &Path) -> Result<(), String> {
    let items_dir = trash_dir.join("items");
    if items_dir.exists() {
        fs::remove_dir_all(&items_dir).map_err(|e| e.to_string())?;
    }
    save_trash_index(trash_dir, &[])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recycles_and_restores_file() {
        let root = std::env::temp_dir().join("argus_fs_trash_test");
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).expect("create root");
        let file = root.join("note.txt");
        fs::write(&file, b"argus-recycle-test").expect("write");

        let trash_dir = root.join("trash");
        let item = trash_move(&file.to_string_lossy(), &trash_dir).expect("trash move");
        assert!(!file.exists());
        assert_eq!(trash_list(&trash_dir).len(), 1);

        trash_restore(&item.trash_id, &trash_dir).expect("restore");
        assert!(file.exists());
        assert_eq!(trash_list(&trash_dir).len(), 0);
        let _ = fs::remove_dir_all(&root);
    }
}
