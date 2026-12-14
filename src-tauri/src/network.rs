use serde::{Deserialize, Serialize};
use std::net::ToSocketAddrs;
use sysinfo::Networks;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkAdapterInfo {
    pub name: String,
    pub addresses: Vec<String>,
    pub internal: bool,
    pub mac: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DnsResolutionResult {
    pub hostname: String,
    pub resolved_ips: Vec<String>,
    pub latency_ms: u64,
    pub error: Option<String>,
}

pub fn list_network_adapters() -> Vec<NetworkAdapterInfo> {
    let networks = Networks::new_with_refreshed_list();
    let mut out = Vec::new();
    for (name, data) in &networks {
        let addresses: Vec<String> = data
            .ip_networks()
            .iter()
            .map(|ip| format!("{}/{}", ip.addr, ip.prefix))
            .collect();
        let internal = name.to_lowercase().contains("loopback");
        out.push(NetworkAdapterInfo {
            name: name.clone(),
            addresses,
            internal,
            mac: Some(data.mac_address().to_string()),
        });
    }
    out.sort_by(|a, b| a.name.cmp(&b.name));
    out
}

pub fn resolve_dns_host(hostname: &str) -> DnsResolutionResult {
    let clean = hostname.trim();
    if clean.is_empty() {
        return DnsResolutionResult {
            hostname: String::new(),
            resolved_ips: vec![],
            latency_ms: 0,
            error: Some("Hostname cannot be empty".to_string()),
        };
    }
    let started = std::time::Instant::now();
    match (clean, 443).to_socket_addrs() {
        Ok(addrs) => {
            let mut ips: Vec<String> = addrs.map(|a| a.ip().to_string()).collect();
            ips.sort();
            ips.dedup();
            DnsResolutionResult {
                hostname: clean.to_string(),
                resolved_ips: ips,
                latency_ms: started.elapsed().as_millis() as u64,
                error: None,
            }
        }
        Err(e) => DnsResolutionResult {
            hostname: clean.to_string(),
            resolved_ips: vec![],
            latency_ms: started.elapsed().as_millis() as u64,
            error: Some(format!("DNS lookup failed: {e}")),
        },
    }
}
