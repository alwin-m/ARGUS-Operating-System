import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { classifyWindowsEvent } from '../../src/app/wefTaxonomy';
import { SecurityCenterApp } from '../../src/apps/SecurityCenterApp';
import { SystemMonitorApp } from '../../src/apps/SystemMonitorApp';
import { argusBridge } from '../../src/services/bridge';

describe('ARGUS Security Center (WEF) & System Monitor Charts', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('classifies Windows Event IDs using Palantir WEF defensive taxonomy', () => {
    const svc = classifyWindowsEvent(7045, 'Information');
    expect(svc.category).toBe('Persistence / Services');
    expect(svc.severity).toBe('high');

    const logClear = classifyWindowsEvent(1102, 'Information');
    expect(logClear.category).toBe('Log Tampering / Integrity');
    expect(logClear.severity).toBe('high');

    const proc = classifyWindowsEvent(4688, 'Information');
    expect(proc.category).toBe('Process Creation');
    expect(proc.severity).toBe('notice');
  });

  it('renders Security Center with accessible events and honest Security channel restriction', async () => {
    vi.spyOn(argusBridge, 'getSecurityEvents').mockResolvedValue({
      channels: [
        { channel: 'System', accessible: true, error: null, eventCount: 1 },
        { channel: 'Application', accessible: true, error: null, eventCount: 1 },
        {
          channel: 'Security',
          accessible: false,
          error: 'Access denied (requires elevated Administrator privileges)',
          eventCount: 0,
        },
      ],
      events: [
        {
          recordId: '101',
          channel: 'System',
          eventId: 7045,
          level: 'Information',
          provider: 'Service Control Manager',
          computer: 'LOQ_2026',
          timeCreated: '2026-12-14T02:00:00Z',
        },
        {
          recordId: '102',
          channel: 'Application',
          eventId: 1000,
          level: 'Error',
          provider: 'Application Error',
          computer: 'LOQ_2026',
          timeCreated: '2026-12-14T01:59:00Z',
        },
      ],
      collectedAt: '2026-12-14T02:00:01Z',
    });

    render(<SecurityCenterApp wslStatus={null} firefoxStatus={null} />);

    await waitFor(() => {
      expect(screen.getByText('Persistence / Services')).toBeInTheDocument();
    });

    expect(screen.getByText(/Access denied \(requires elevated Administrator privileges\)/)).toBeInTheDocument();
    expect(screen.getByText('Service Control Manager')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Event Channel Filter'), { target: { value: 'Application' } });
    expect(screen.queryByText('Service Control Manager')).not.toBeInTheDocument();
    expect(screen.getByText('Application Error')).toBeInTheDocument();
  });

  it('renders CPU & Memory SVG time-series charts and toggles Pause/Resume', () => {
    render(
      <SystemMonitorApp
        hostMetrics={{
          hostname: 'LOQ_2026',
          osName: 'Windows_NT',
          osVersion: '10.0.26300',
          cpuCount: 16,
          cpuUsagePercent: 18.5,
          memoryUsedMb: 8192,
          memoryTotalMb: 16384,
          userHome: 'C:\\Users\\alwin',
          desktopDir: 'C:\\Users\\alwin\\Desktop',
          documentsDir: 'C:\\Users\\alwin\\Documents',
          downloadsDir: 'C:\\Users\\alwin\\Downloads',
        }}
        wslStatus={null}
        onRefresh={vi.fn()}
      />
    );

    expect(screen.getByRole('img', { name: 'Host CPU Utilization time series chart' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Host Memory Utilization time series chart' })).toBeInTheDocument();

    fireEvent.click(screen.getByText('Pause'));
    expect(screen.getByText('Resume')).toBeInTheDocument();
  });
});
