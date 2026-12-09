use std::path::{Path, PathBuf};

const ALLOWED_EXTS: &[&str] = &["jpg", "jpeg", "png", "webp"];

pub fn import_wallpaper(source_path: &str, dest_dir: &Path) -> Result<String, String> {
    let src = Path::new(source_path);
    if !src.is_file() {
        return Err(format!("Image file not found: {source_path}"));
    }
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_lowercase())
        .ok_or_else(|| "Wallpaper image must have a valid extension".to_string())?;

    if !ALLOWED_EXTS.contains(&ext.as_str()) {
        return Err(format!("Unsupported wallpaper format '.{ext}'. Use JPG, PNG, or WebP."));
    }

    std::fs::create_dir_all(dest_dir).map_err(|e| format!("Failed to prepare wallpaper dir: {e}"))?;
    let filename = format!(
        "wallpaper_{}.{}",
        chrono::Utc::now().timestamp_millis(),
        ext
    );
    let target: PathBuf = dest_dir.join(filename);
    std::fs::copy(src, &target).map_err(|e| format!("Failed to copy wallpaper: {e}"))?;
    Ok(target.to_string_lossy().to_string())
}
