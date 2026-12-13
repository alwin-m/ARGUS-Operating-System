use crate::sys_info::detect_firefox;
use crate::wsl::{detect_wsl_environment, execute_wsl_command};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FirefoxProfileInfo {
    pub name: String,
    pub path: String,
    pub is_default: bool,
    pub environment: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LinuxFirefoxStatus {
    pub wsl_available: bool,
    pub distro: Option<String>,
    pub installed: bool,
    pub binary_path: Option<String>,
    pub version: Option<String>,
    pub wslg_ready: bool,
    pub is_default_browser: bool,
    pub default_browser_desktop: Option<String>,
    pub mime_http_handler: Option<String>,
    pub guidance: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowsFirefoxStatus {
    pub installed: bool,
    pub executable_path: Option<String>,
    pub version: Option<String>,
    pub guidance: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FirefoxIntegrationStatus {
    pub linux: LinuxFirefoxStatus,
    pub windows: WindowsFirefoxStatus,
    pub preferred_target: String,
    pub profiles: Vec<FirefoxProfileInfo>,
}

pub fn parse_profiles_ini(raw: &str, environment: &str) -> Vec<FirefoxProfileInfo> {
    let mut profiles = Vec::new();
    let mut name: Option<String> = None;
    let mut path: Option<String> = None;
    let mut is_default = false;
    let mut in_profile = false;

    let flush = |profiles: &mut Vec<FirefoxProfileInfo>,
                 name: &mut Option<String>,
                 path: &mut Option<String>,
                 is_default: &mut bool| {
        if let (Some(n), Some(p)) = (name.take(), path.take()) {
            profiles.push(FirefoxProfileInfo {
                name: n,
                path: p,
                is_default: *is_default,
                environment: environment.to_string(),
            });
        }
        *is_default = false;
    };

    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            if in_profile {
                flush(&mut profiles, &mut name, &mut path, &mut is_default);
            }
            in_profile = trimmed.starts_with("[Profile");
            continue;
        }
        if !in_profile {
            continue;
        }
        if let Some((k, v)) = trimmed.split_once('=') {
            match k.trim() {
                "Name" => name = Some(v.trim().to_string()),
                "Path" => path = Some(v.trim().to_string()),
                "Default" => is_default = v.trim() == "1",
                _ => {}
            }
        }
    }
    if in_profile {
        flush(&mut profiles, &mut name, &mut path, &mut is_default);
    }
    profiles
}

pub fn get_full_firefox_status() -> FirefoxIntegrationStatus {
    let win_raw = detect_firefox();
    let windows = WindowsFirefoxStatus {
        installed: win_raw.installed,
        executable_path: win_raw.executable_path,
        version: win_raw.version,
        guidance: win_raw.install_guidance,
    };

    let mut profiles = Vec::new();
    if let Ok(appdata) = std::env::var("APPDATA") {
        let win_ini = Path::new(&appdata).join("Mozilla").join("Firefox").join("profiles.ini");
        if let Ok(raw) = std::fs::read_to_string(win_ini) {
            profiles.extend(parse_profiles_ini(&raw, "windows"));
        }
    }

    let wsl = detect_wsl_environment();
    let linux = if !wsl.wsl_installed || wsl.default_distro.is_none() {
        LinuxFirefoxStatus {
            wsl_available: false,
            distro: wsl.default_distro,
            installed: false,
            binary_path: None,
            version: None,
            wslg_ready: false,
            is_default_browser: false,
            default_browser_desktop: None,
            mime_http_handler: None,
            guidance: "WSL2 Linux environment is not installed yet. Enable WSL2 + Ubuntu first to run native Linux Firefox via WSLg.".to_string(),
        }
    } else {
        let distro = wsl.default_distro.unwrap_or_else(|| "Ubuntu".to_string());
        let probe_cmd = "echo \"BIN=$(command -v firefox 2>/dev/null || true)\"; echo \"VER=$(firefox --version 2>/dev/null || true)\"; echo \"WSLG=$( [ -n \"${WAYLAND_DISPLAY:-}${DISPLAY:-}\" ] && echo yes || echo no )\"; echo \"DEF=$(xdg-settings get default-web-browser 2>/dev/null || true)\"; echo \"MIME=$(xdg-mime query default x-scheme-handler/https 2>/dev/null || true)\"";
        match execute_wsl_command(&distro, probe_cmd) {
            Ok(res) => {
                let mut bin = None;
                let mut ver = None;
                let mut wslg_ready = false;
                let mut def_desk = None;
                let mut mime = None;
                for line in res.stdout.lines() {
                    if let Some(v) = line.strip_prefix("BIN=") {
                        if !v.trim().is_empty() { bin = Some(v.trim().to_string()); }
                    } else if let Some(v) = line.strip_prefix("VER=") {
                        if !v.trim().is_empty() { ver = Some(v.trim().to_string()); }
                    } else if let Some(v) = line.strip_prefix("WSLG=") {
                        wslg_ready = v.trim() == "yes";
                    } else if let Some(v) = line.strip_prefix("DEF=") {
                        if !v.trim().is_empty() { def_desk = Some(v.trim().to_string()); }
                    } else if let Some(v) = line.strip_prefix("MIME=") {
                        if !v.trim().is_empty() { mime = Some(v.trim().to_string()); }
                    }
                }
                let installed = bin.is_some();
                let is_default_browser = def_desk
                    .as_deref()
                    .map(|s| s.to_lowercase().contains("firefox"))
                    .unwrap_or(false);

                if installed {
                    if let Ok(ini_res) = execute_wsl_command(&distro, "cat ~/.mozilla/firefox/profiles.ini 2>/dev/null || true") {
                        profiles.extend(parse_profiles_ini(&ini_res.stdout, "linux"));
                    }
                }

                LinuxFirefoxStatus {
                    wsl_available: true,
                    distro: Some(distro),
                    installed,
                    binary_path: bin,
                    version: ver,
                    wslg_ready,
                    is_default_browser,
                    default_browser_desktop: def_desk,
                    mime_http_handler: mime,
                    guidance: if installed {
                        "Linux Firefox is installed inside WSL2 and ready.".to_string()
                    } else {
                        "Linux Firefox is not installed in this WSL2 distribution. Click 'Install Firefox in Linux' to run the verified installer.".to_string()
                    },
                }
            }
            Err(err) => LinuxFirefoxStatus {
                wsl_available: true,
                distro: Some(distro),
                installed: false,
                binary_path: None,
                version: None,
                wslg_ready: false,
                is_default_browser: false,
                default_browser_desktop: None,
                mime_http_handler: None,
                guidance: format!("Failed probing WSL2 distro for Firefox: {err}"),
            },
        }
    };

    let preferred_target = if linux.installed && linux.wslg_ready {
        "linux-wslg".to_string()
    } else if windows.installed {
        "windows-host".to_string()
    } else {
        "unavailable".to_string()
    };

    FirefoxIntegrationStatus {
        linux,
        windows,
        preferred_target,
        profiles,
    }
}

pub fn launch_firefox_for_environment(
    target: &str,
    url: Option<&str>,
    profile: Option<&str>,
) -> Result<String, String> {
    let valid_url = url.filter(|u| u.starts_with("http://") || u.starts_with("https://"));
    let status = get_full_firefox_status();

    let resolved_target = if target == "auto" {
        status.preferred_target.as_str()
    } else {
        target
    };

    match resolved_target {
        "linux-wslg" => {
            if !status.linux.installed {
                return Err(status.linux.guidance);
            }
            let distro = status.linux.distro.unwrap_or_else(|| "Ubuntu".to_string());
            let mut cmd = Command::new("wsl.exe");
            cmd.args(["-d", &distro, "--", "firefox"]);
            if let Some(p) = profile.filter(|s| !s.trim().is_empty()) {
                cmd.args(["-P", p]);
            }
            if let Some(u) = valid_url {
                cmd.arg(u);
            }
            cmd.spawn().map_err(|e| format!("Failed launching Linux Firefox: {e}"))?;
            Ok(format!("Launched Linux Firefox in {distro} (WSLg)"))
        }
        "windows-host" => {
            let exe = status
                .windows
                .executable_path
                .ok_or_else(|| status.windows.guidance.clone())?;
            let mut cmd = Command::new(exe);
            if let Some(p) = profile.filter(|s| !s.trim().is_empty()) {
                cmd.args(["-P", p]);
            }
            if let Some(u) = valid_url {
                cmd.arg(u);
            }
            cmd.spawn().map_err(|e| format!("Failed launching Windows Firefox: {e}"))?;
            Ok("Launched Mozilla Firefox (Windows Host)".to_string())
        }
        _ => Err("Mozilla Firefox is not installed in WSL2 Linux or on the Windows host.".to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_firefox_profiles_ini() {
        let ini = "[General]\nStartWithLastProfile=1\n\n[Profile0]\nName=default-release\nIsRelative=1\nPath=abcd.default-release\nDefault=1\n";
        let profiles = parse_profiles_ini(ini, "linux");
        assert_eq!(profiles.len(), 1);
        assert_eq!(profiles[0].name, "default-release");
        assert!(profiles[0].is_default);
        assert_eq!(profiles[0].environment, "linux");
    }
}
