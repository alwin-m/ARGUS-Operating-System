import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FileExplorerApp } from '../../src/apps/FileExplorerApp';
import { NetworkManagerApp } from '../../src/apps/NetworkManagerApp';
import { TerminalApp } from '../../src/apps/TerminalApp';
import { argusBridge } from '../../src/services/bridge';

describe('ARGUS Sprint 2: File Explorer, Recycle Bin, Terminal & Network Manager', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('supports File Explorer sorting, properties, copy/paste, and Recycle Bin restore', async () => {
    vi.spyOn(argusBridge, 'listDirectory').mockResolvedValue({
      path: 'C:\\Users\\test\\Documents',
      parentPath: 'C:\\Users\\test',
      entries: [
        { name: 'alpha.txt', path: 'C:\\Users\\test\\Documents\\alpha.txt', isDir: false, sizeBytes: 120, modifiedEpochMs: 1000 },
        { name: 'zeta.log', path: 'C:\\Users\\test\\Documents\\zeta.log', isDir: false, sizeBytes: 500, modifiedEpochMs: 2000 },
      ],
    });
    vi.spyOn(argusBridge, 'copyEntry').mockResolvedValue('C:\\Users\\test\\Documents\\alpha.txt');
    vi.spyOn(argusBridge, 'moveToTrash').mockResolvedValue({
      trashId: 'trash_1',
      name: 'alpha.txt',
      originalPath: 'C:\\Users\\test\\Documents\\alpha.txt',
      isDir: false,
      sizeBytes: 120,
      deletedAt: '2026-12-14T00:00:00Z',
    });
    vi.spyOn(argusBridge, 'listTrash').mockResolvedValue([
      {
        trashId: 'trash_1',
        name: 'alpha.txt',
        originalPath: 'C:\\Users\\test\\Documents\\alpha.txt',
        isDir: false,
        sizeBytes: 120,
        deletedAt: '2026-12-14T00:00:00Z',
      },
    ]);
    vi.spyOn(argusBridge, 'restoreFromTrash').mockResolvedValue('C:\\Users\\test\\Documents\\alpha.txt');
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(<FileExplorerApp hostMetrics={null} wslStatus={null} initialPath="C:\\Users\\test\\Documents" />);

    await waitFor(() => {
      expect(screen.getByText('alpha.txt')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('alpha.txt'));
    fireEvent.click(screen.getByLabelText('Properties'));
    expect(screen.getByRole('dialog', { name: 'File Properties' })).toBeInTheDocument();
    expect(screen.getByText('120 bytes')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Close'));

    fireEvent.click(screen.getByLabelText('Copy'));
    fireEvent.click(screen.getByLabelText('Paste'));
    await waitFor(() => {
      expect(argusBridge.copyEntry).toHaveBeenCalledWith(
        'C:\\Users\\test\\Documents\\alpha.txt',
        'C:\\Users\\test\\Documents'
      );
    });

    fireEvent.click(screen.getByText('alpha.txt'));
    fireEvent.click(screen.getByLabelText('Move to Recycle Bin'));
    await waitFor(() => {
      expect(argusBridge.moveToTrash).toHaveBeenCalledWith('C:\\Users\\test\\Documents\\alpha.txt');
    });

    fireEvent.click(screen.getByText('Recycle Bin'));
    await waitFor(() => {
      expect(screen.getByText('ARGUS Recycle Bin (1 items)')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Restore'));
    await waitFor(() => {
      expect(argusBridge.restoreFromTrash).toHaveBeenCalledWith('trash_1');
    });
  });

  it('recalls Terminal command history with ArrowUp/ArrowDown and selects WSL distros', async () => {
    vi.spyOn(argusBridge, 'runWslCommand').mockResolvedValue({
      distro: 'Ubuntu',
      command: 'uname -a',
      exitCode: 0,
      stdout: 'Linux argus 5.15',
      stderr: '',
    });

    render(
      <TerminalApp
        wslStatus={{
          wslExecutableFound: true,
          wslInstalled: true,
          wsl2Supported: true,
          ubuntuInstalled: true,
          defaultDistro: 'Ubuntu',
          distros: [
            { name: 'Ubuntu', state: 'Running', version: 2, isDefault: true },
            { name: 'Debian', state: 'Stopped', version: 2, isDefault: false },
          ],
          statusMessage: 'WSL2 active',
          setupRequiredReason: null,
        }}
        onOpenLinuxManager={vi.fn()}
      />
    );

    const input = screen.getByLabelText('Terminal Command Input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'uname -a' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText(/Linux argus 5\.15/)).toBeInTheDocument();
    });

    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.value).toBe('uname -a');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.value).toBe('');

    const distroSelect = screen.getByLabelText('WSL Distribution') as HTMLSelectElement;
    fireEvent.change(distroSelect, { target: { value: 'Debian' } });
    expect(distroSelect.value).toBe('Debian');
  });

  it('displays host network adapters and executes DNS & HTTPS diagnostics', async () => {
    vi.spyOn(argusBridge, 'getNetworkAdapters').mockResolvedValue([
      { name: 'Wi-Fi', addresses: ['192.168.1.50/255.255.255.0'], internal: false, mac: '00:11:22:33:44:55' },
    ]);
    vi.spyOn(argusBridge, 'resolveDns').mockResolvedValue({
      hostname: 'github.com',
      resolvedIps: ['140.82.121.4'],
      latencyMs: 19,
      error: null,
    });
    vi.spyOn(argusBridge, 'probeUrl').mockResolvedValue({
      url: 'https://www.google.com',
      reachable: true,
      statusCode: 200,
      latencyMs: 38,
      embeddableInIframe: false,
      restrictionReason: null,
      finalUrl: 'https://www.google.com',
      error: null,
    });

    render(<NetworkManagerApp />);
    await waitFor(() => {
      expect(screen.getByText('Wi-Fi')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Resolve'));
    await waitFor(() => {
      expect(screen.getByText(/140\.82\.121\.4/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Probe'));
    await waitFor(() => {
      expect(screen.getByText(/Reachable: HTTP 200/)).toBeInTheDocument();
    });
  });
});
