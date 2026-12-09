import { CheckCheck, Trash2, X } from 'lucide-react';
import type { NotificationItem } from '../types/argus';

interface NotificationCenterProps {
  notifications: NotificationItem[];
  onDismiss: (id: string) => void;
  onClearAll: () => void;
  onMarkAllRead: () => void;
}

export function NotificationCenter({
  notifications,
  onDismiss,
  onClearAll,
  onMarkAllRead,
}: NotificationCenterProps) {
  return (
    <div className="argus-popover" style={{ width: 340 }} role="dialog" aria-label="Notifications">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <strong>Notifications ({notifications.length})</strong>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="argus-btn" style={{ padding: '4px 8px' }} onClick={onMarkAllRead} title="Mark all read">
            <CheckCheck size={13} />
          </button>
          <button className="argus-btn" style={{ padding: '4px 8px' }} onClick={onClearAll} title="Clear all">
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {notifications.length === 0 ? (
        <div style={{ color: 'var(--argus-text-muted)', padding: '18px 0', textAlign: 'center' }}>
          No notifications
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
          {notifications.map((nt) => (
            <div key={nt.id} className="argus-card" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 12.5 }}>{nt.title}</div>
                <div style={{ color: 'var(--argus-text-muted)', fontSize: 12, marginTop: 2 }}>{nt.body}</div>
              </div>
              <button
                className="topbar-btn"
                style={{ alignSelf: 'flex-start', padding: 3 }}
                onClick={() => onDismiss(nt.id)}
                title="Dismiss"
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
