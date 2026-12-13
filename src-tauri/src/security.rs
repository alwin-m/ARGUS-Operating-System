use serde::{Deserialize, Serialize};
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowsSecurityEvent {
    pub record_id: String,
    pub channel: String,
    pub event_id: u32,
    pub level: String,
    pub provider: String,
    pub computer: String,
    pub time_created: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EventChannelStatus {
    pub channel: String,
    pub accessible: bool,
    pub error: Option<String>,
    pub event_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SecurityEventsResponse {
    pub channels: Vec<EventChannelStatus>,
    pub events: Vec<WindowsSecurityEvent>,
    pub collected_at: String,
}

fn extract_tag_value(xml: &str, tag: &str) -> String {
    let open = format!("<{tag}");
    let Some(start) = xml.find(&open) else {
        return String::new();
    };
    let rest = &xml[start..];
    let Some(gt) = rest.find('>') else {
        return String::new();
    };
    let after_open = &rest[gt + 1..];
    let close = format!("</{tag}>");
    let Some(end) = after_open.find(&close) else {
        return String::new();
    };
    after_open[..end].trim().to_string()
}

fn extract_attr(xml: &str, tag: &str, attr: &str) -> String {
    let open = format!("<{tag}");
    let Some(start) = xml.find(&open) else {
        return String::new();
    };
    let rest = &xml[start..];
    let Some(end) = rest.find('>') else {
        return String::new();
    };
    let tag_slice = &rest[..end];
    for quote in ['\'', '"'] {
        let needle = format!("{attr}={quote}");
        if let Some(pos) = tag_slice.find(&needle) {
            let val_rest = &tag_slice[pos + needle.len()..];
            if let Some(q_end) = val_rest.find(quote) {
                return val_rest[..q_end].to_string();
            }
        }
    }
    String::new()
}

fn map_level(code: &str) -> String {
    match code.trim() {
        "1" => "Critical".to_string(),
        "2" => "Error".to_string(),
        "3" => "Warning".to_string(),
        "4" | "0" => "Information".to_string(),
        "5" => "Verbose".to_string(),
        other => format!("Level {other}"),
    }
}

pub fn parse_wevtutil_xml(xml: &str, channel_fallback: &str) -> Vec<WindowsSecurityEvent> {
    let mut events = Vec::new();
    for chunk in xml.split("<Event ").skip(1) {
        let event_id = extract_tag_value(chunk, "EventID").parse::<u32>().unwrap_or(0);
        let level = map_level(&extract_tag_value(chunk, "Level"));
        let provider = extract_attr(chunk, "Provider", "Name");
        let time_created = extract_attr(chunk, "TimeCreated", "SystemTime");
        let record_id = extract_tag_value(chunk, "EventRecordID");
        let channel = {
            let ch = extract_tag_value(chunk, "Channel");
            if ch.is_empty() { channel_fallback.to_string() } else { ch }
        };
        let computer = extract_tag_value(chunk, "Computer");

        events.push(WindowsSecurityEvent {
            record_id,
            channel,
            event_id,
            level,
            provider,
            computer,
            time_created,
        });
    }
    events
}

pub fn query_windows_events(limit_per_channel: usize) -> SecurityEventsResponse {
    let channels_to_query = ["System", "Application", "Security"];
    let mut channels = Vec::new();
    let mut all_events = Vec::new();

    for channel in channels_to_query {
        let limit_arg = format!("/c:{limit_per_channel}");
        let output = Command::new("wevtutil")
            .args(["qe", channel, &limit_arg, "/rd:true", "/f:xml"])
            .output();

        match output {
            Ok(out) if out.status.success() => {
                let raw = String::from_utf8_lossy(&out.stdout);
                let parsed = parse_wevtutil_xml(&raw, channel);
                let count = parsed.len();
                all_events.extend(parsed);
                channels.push(EventChannelStatus {
                    channel: channel.to_string(),
                    accessible: true,
                    error: None,
                    event_count: count,
                });
            }
            Ok(out) => {
                let err_msg = String::from_utf8_lossy(&out.stderr).trim().to_string();
                let friendly = if err_msg.to_lowercase().contains("access is denied") {
                    "Access denied (requires elevated Administrator privileges)".to_string()
                } else if err_msg.is_empty() {
                    "Query failed".to_string()
                } else {
                    err_msg
                };
                channels.push(EventChannelStatus {
                    channel: channel.to_string(),
                    accessible: false,
                    error: Some(friendly),
                    event_count: 0,
                });
            }
            Err(e) => {
                channels.push(EventChannelStatus {
                    channel: channel.to_string(),
                    accessible: false,
                    error: Some(format!("wevtutil unavailable: {e}")),
                    event_count: 0,
                });
            }
        }
    }

    all_events.sort_by(|a, b| b.time_created.cmp(&a.time_created));
    SecurityEventsResponse {
        channels,
        events: all_events,
        collected_at: chrono::Utc::now().to_rfc3339(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_wevtutil_xml_events() {
        let sample = "<Event xmlns='http://schemas.microsoft.com/win/2004/08/events/event'><System><Provider Name='Service Control Manager'/><EventID>7045</EventID><Level>4</Level><TimeCreated SystemTime='2026-12-13T20:32:08Z'/><EventRecordID>101</EventRecordID><Channel>System</Channel><Computer>HOST1</Computer></System></Event>";
        let parsed = parse_wevtutil_xml(sample, "System");
        assert_eq!(parsed.len(), 1);
        assert_eq!(parsed[0].event_id, 7045);
        assert_eq!(parsed[0].provider, "Service Control Manager");
        assert_eq!(parsed[0].level, "Information");
        assert_eq!(parsed[0].record_id, "101");
    }
}
