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
