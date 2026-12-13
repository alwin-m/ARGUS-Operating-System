/**
 * Defensive Windows Event Classification derived from Palantir's
 * MIT-licensed windows-event-forwarding (WEF) subscription taxonomy.
 * See THIRD_PARTY_NOTICES.md for attribution.
 */

export interface WefClassification {
  category: string;
  signal: string;
  severity: 'info' | 'notice' | 'high';
}

const WEF_EVENT_MAP: Record<number, WefClassification> = {
  104: { category: 'Log Tampering / Integrity', signal: 'System Log Cleared', severity: 'high' },
  1102: { category: 'Log Tampering / Integrity', signal: 'Security Audit Log Cleared', severity: 'high' },
  4104: { category: 'PowerShell Execution', signal: 'Script Block Logging', severity: 'notice' },
  4624: { category: 'Authentication', signal: 'Successful Account Logon', severity: 'info' },
  4625: { category: 'Authentication', signal: 'Failed Logon Attempt', severity: 'high' },
  4688: { category: 'Process Creation', signal: 'New Process Executed', severity: 'notice' },
  4697: { category: 'Persistence / Services', signal: 'Service Installed (Security)', severity: 'high' },
  4720: { category: 'Account Management', signal: 'User Account Created', severity: 'high' },
  4726: { category: 'Account Management', signal: 'User Account Deleted', severity: 'high' },
  4732: { category: 'Account Management', signal: 'Member Added to Local Group', severity: 'high' },
  7045: { category: 'Persistence / Services', signal: 'New System Service Installed', severity: 'high' },
  1000: { category: 'Application Stability', signal: 'Application Crash / Fault', severity: 'notice' },
  1001: { category: 'Windows Error Reporting', signal: 'Fault Bucket Recorded', severity: 'info' },
  1003: { category: 'Network / Driver Status', signal: 'NIC / Miniport Event', severity: 'info' },
  1074: { category: 'Power & Shutdown', signal: 'System Shutdown / Restart Initiated', severity: 'notice' },
  6005: { category: 'Service Control', signal: 'Event Log Service Started', severity: 'info' },
  6006: { category: 'Service Control', signal: 'Event Log Service Stopped', severity: 'notice' },
  7036: { category: 'Service Control', signal: 'Service State Changed', severity: 'info' },
};

export function classifyWindowsEvent(eventId: number, level: string): WefClassification {
  if (WEF_EVENT_MAP[eventId]) {
    return WEF_EVENT_MAP[eventId];
  }
  const normalizedLevel = level.toLowerCase();
  if (normalizedLevel === 'critical' || normalizedLevel === 'error') {
    return { category: 'System / App Fault', signal: `Event ID ${eventId}`, severity: 'high' };
  }
  if (normalizedLevel === 'warning') {
    return { category: 'System Warning', signal: `Event ID ${eventId}`, severity: 'notice' };
  }
  return { category: 'Operational Telemetry', signal: `Event ID ${eventId}`, severity: 'info' };
}
