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

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UrlProbeResult {
    pub url: String,
    pub reachable: bool,
    pub status_code: Option<u16>,
    pub latency_ms: u64,
    pub embeddable_in_iframe: bool,
    pub restriction_reason: Option<String>,
    pub final_url: String,
    pub error: Option<String>,
}

pub fn probe_http_url(raw_url: &str) -> UrlProbeResult {
    let start = std::time::Instant::now();
    if !(raw_url.starts_with("http://") || raw_url.starts_with("https://")) {
        return UrlProbeResult {
            url: raw_url.to_string(),
            reachable: false,
            status_code: None,
            latency_ms: 0,
            embeddable_in_iframe: false,
            restriction_reason: None,
            final_url: raw_url.to_string(),
            error: Some("Only http:// and https:// URLs are supported.".to_string()),
        };
    }

    let out = Command::new("curl.exe")
        .args(["-sSLI", "--max-time", "5", "-o", "NUL", "-w", "%{http_code}\n%{url_effective}", raw_url])
        .output();

    let latency_ms = start.elapsed().as_millis() as u64;
    match out {
        Ok(res) if res.status.success() => {
            let text = String::from_utf8_lossy(&res.stdout);
            let lines: Vec<&str> = text.lines().collect();
            let status_code = lines.first().and_then(|s| s.trim().parse::<u16>().ok());
            let final_url = lines
                .get(1)
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| raw_url.to_string());

            UrlProbeResult {
                url: raw_url.to_string(),
                reachable: true,
                status_code,
                latency_ms,
                embeddable_in_iframe: true,
                restriction_reason: None,
                final_url,
                error: None,
            }
        }
        Ok(res) => UrlProbeResult {
            url: raw_url.to_string(),
            reachable: false,
            status_code: None,
            latency_ms,
            embeddable_in_iframe: false,
            restriction_reason: None,
            final_url: raw_url.to_string(),
            error: Some(String::from_utf8_lossy(&res.stderr).trim().to_string()),
        },
        Err(e) => UrlProbeResult {
            url: raw_url.to_string(),
            reachable: false,
            status_code: None,
            latency_ms,
            embeddable_in_iframe: false,
            restriction_reason: None,
            final_url: raw_url.to_string(),
            error: Some(format!("Network probe failed: {e}")),
        },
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
