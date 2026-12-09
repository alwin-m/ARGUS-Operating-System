use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Command;
use sysinfo::System;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostMetrics {
    pub hostname: String,
    pub os_name: String,
    pub os_version: String,
    pub cpu_count: usize,
    pub cpu_usage_percent: f32,
    pub memory_used_mb: u64,
    pub memory_total_mb: u64,
    pub user_home: String,
    pub desktop_dir: String,
    pub documents_dir: String,
    pub downloads_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FirefoxStatus {
    pub installed: bool,
    pub executable_path: Option<String>,
    pub version: Option<String>,
    pub install_guidance: String,
}

pub fn collect_host_metrics() -> HostMetrics {
    let mut sys = System::new_all();
    sys.refresh_cpu_usage();
    sys.refresh_memory();

    let user_home = std::env::var("USERPROFILE").unwrap_or_else(|_| "C:\\Users".to_string());
    let home_path = Path::new(&user_home);

    HostMetrics {
        hostname: System::host_name().unwrap_or_else(|| "Windows-Host".to_string()),
        os_name: System::name().unwrap_or_else(|| "Windows".to_string()),
        os_version: System::os_version().unwrap_or_default(),
        cpu_count: sys.cpus().len(),
        cpu_usage_percent: sys.global_cpu_usage(),
        memory_used_mb: sys.used_memory() / (1024 * 1024),
        memory_total_mb: sys.total_memory() / (1024 * 1024),
        user_home: user_home.clone(),
        desktop_dir: home_path.join("Desktop").to_string_lossy().to_string(),
        documents_dir: home_path.join("Documents").to_string_lossy().to_string(),
        downloads_dir: home_path.join("Downloads").to_string_lossy().to_string(),
    }
}

pub fn detect_firefox() -> FirefoxStatus {
    let local_app = std::env::var("LOCALAPPDATA").unwrap_or_default();
    let candidates = [
        "C:\\Program Files\\Mozilla Firefox\\firefox.exe".to_string(),
        "C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe".to_string(),
        format!("{local_app}\\Mozilla Firefox\\firefox.exe"),
    ];

    for path in candidates {
        if Path::new(&path).is_file() {
            let version = Command::new(&path)
                .arg("--version")
                .output()
                .ok()
                .and_then(|o| String::from_utf8(o.stdout).ok())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());

            return FirefoxStatus {
                installed: true,
                executable_path: Some(path),
                version,
                install_guidance: "Mozilla Firefox is installed and ready to launch.".to_string(),
            };
        }
    }

    FirefoxStatus {
        installed: false,
        executable_path: None,
        version: None,
        install_guidance: "Mozilla Firefox is not installed on Windows. Install from https://www.mozilla.org/firefox/ or via 'winget install Mozilla.Firefox'.".to_string(),
    }
}

pub fn launch_firefox(url: Option<&str>) -> Result<(), String> {
    let status = detect_firefox();
    let exe = status
        .executable_path
        .ok_or_else(|| "Mozilla Firefox is not installed on this system.".to_string())?;

    let mut cmd = Command::new(exe);
    if let Some(target) = url.filter(|u| u.starts_with("http://") || u.starts_with("https://")) {
        cmd.arg(target);
    }
    cmd.spawn()
        .map_err(|e| format!("Failed to launch Firefox: {e}"))?;
    Ok(())
}
