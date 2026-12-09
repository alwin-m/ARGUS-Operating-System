use serde::{Deserialize, Serialize};
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WslDistroInfo {
    pub name: String,
    pub state: String,
    pub version: u8,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WslEnvironmentStatus {
    pub wsl_executable_found: bool,
    pub wsl_installed: bool,
    pub wsl2_supported: bool,
    pub ubuntu_installed: bool,
    pub default_distro: Option<String>,
    pub distros: Vec<WslDistroInfo>,
    pub status_message: String,
    pub setup_required_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LinuxCommandResult {
    pub distro: String,
    pub command: String,
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
}

/// Windows wsl.exe outputs UTF-16LE when piped without WSL_UTF8=1; decode cleanly either way.
fn decode_wsl_output(bytes: &[u8]) -> String {
    if bytes.is_empty() {
        return String::new();
    }
    // Check for UTF-16LE BOM or null-interleaved ASCII typical of wsl.exe output.
    if bytes.len() >= 2 && (bytes[0] == 0xFF && bytes[1] == 0xFE || bytes.iter().skip(1).step_by(2).take(8).any(|&b| b == 0)) {
        let u16s: Vec<u16> = bytes
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        return String::from_utf16_lossy(&u16s)
            .trim_start_matches('\u{feff}')
            .replace('\0', "")
            .trim()
            .to_string();
    }
    String::from_utf8_lossy(bytes).trim().to_string()
}

pub fn parse_wsl_list_verbose(raw: &str) -> Vec<WslDistroInfo> {
    let mut distros = Vec::new();
    for line in raw.lines().skip(1) {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let is_default = trimmed.starts_with('*');
        let cleaned = trimmed.trim_start_matches('*').trim();
        let parts: Vec<&str> = cleaned.split_whitespace().collect();
        if parts.len() >= 3 {
            let version = parts[parts.len() - 1].parse::<u8>().unwrap_or(2);
            let state = parts[parts.len() - 2].to_string();
            let name = parts[..parts.len() - 2].join(" ");
            distros.push(WslDistroInfo {
                name,
                state,
                version,
                is_default,
            });
        }
    }
    distros
}

pub fn detect_wsl_environment() -> WslEnvironmentStatus {
    let status_out = Command::new("wsl.exe")
        .arg("--status")
        .env("WSL_UTF8", "1")
        .output();

    let status_output = match status_out {
        Ok(out) => out,
        Err(err) => {
            return WslEnvironmentStatus {
                wsl_executable_found: false,
                wsl_installed: false,
                wsl2_supported: false,
                ubuntu_installed: false,
                default_distro: None,
                distros: vec![],
                status_message: format!("wsl.exe not found: {err}"),
                setup_required_reason: Some(
                    "Windows Subsystem for Linux (wsl.exe) is unavailable on this Windows installation.".to_string(),
                ),
            };
        }
    };

    let status_text = format!(
        "{}\n{}",
        decode_wsl_output(&status_output.stdout),
        decode_wsl_output(&status_output.stderr)
    )
    .trim()
    .to_string();

    if !status_output.status.success() || status_text.to_lowercase().contains("is not installed") {
        return WslEnvironmentStatus {
            wsl_executable_found: true,
            wsl_installed: false,
            wsl2_supported: false,
            ubuntu_installed: false,
            default_distro: None,
            distros: vec![],
            status_message: if status_text.is_empty() {
                "Windows Subsystem for Linux is not installed.".to_string()
            } else {
                status_text
            },
            setup_required_reason: Some(
                "Run 'wsl --install -d Ubuntu' in an Administrator PowerShell window, reboot Windows if prompted, then click Retry Detection."
                    .to_string(),
            ),
        };
    }

    let list_out = Command::new("wsl.exe")
        .args(["--list", "--verbose"])
        .env("WSL_UTF8", "1")
        .output();

    let distros = match list_out {
        Ok(out) if out.status.success() => parse_wsl_list_verbose(&decode_wsl_output(&out.stdout)),
        _ => vec![],
    };

    let default_distro = distros
        .iter()
        .find(|d| d.is_default)
        .map(|d| d.name.clone())
        .or_else(|| distros.first().map(|d| d.name.clone()));

    let ubuntu_installed = distros
        .iter()
        .any(|d| d.name.to_lowercase().contains("ubuntu"));

    WslEnvironmentStatus {
        wsl_executable_found: true,
        wsl_installed: true,
        wsl2_supported: true,
        ubuntu_installed,
        default_distro,
        distros,
        status_message: status_text,
        setup_required_reason: if ubuntu_installed {
            None
        } else {
            Some("WSL2 is enabled, but Ubuntu is not installed yet. Run 'wsl --install -d Ubuntu'.".to_string())
        },
    }
}

pub fn execute_wsl_command(distro: &str, command: &str) -> Result<LinuxCommandResult, String> {
    if distro.trim().is_empty() || command.trim().is_empty() {
        return Err("Distribution and command must be non-empty".to_string());
    }

    let output = Command::new("wsl.exe")
        .args(["-d", distro, "--", "bash", "-lc", command])
        .env("WSL_UTF8", "1")
        .output()
        .map_err(|e| format!("Failed to invoke wsl.exe: {e}"))?;

    Ok(LinuxCommandResult {
        distro: distro.to_string(),
        command: command.to_string(),
        exit_code: output.status.code().unwrap_or(-1),
        stdout: decode_wsl_output(&output.stdout),
        stderr: decode_wsl_output(&output.stderr),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_wsl_list_verbose_output() {
        let sample = "  NAME            STATE           VERSION\n* Ubuntu-24.04    Running         2\n  Debian          Stopped         2\n";
        let parsed = parse_wsl_list_verbose(sample);
        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed[0].name, "Ubuntu-24.04");
        assert!(parsed[0].is_default);
        assert_eq!(parsed[0].state, "Running");
        assert_eq!(parsed[0].version, 2);
        assert_eq!(parsed[1].name, "Debian");
        assert!(!parsed[1].is_default);
    }
}
