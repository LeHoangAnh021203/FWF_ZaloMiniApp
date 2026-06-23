import { Button } from 'components/Button';

type AlertDialogProps = {
  title?: string;
  message: string;
  actionLabel?: string;
  onClose: () => void;
};

export function AlertDialog({ title = 'Có lỗi xảy ra', message, actionLabel = 'Đã hiểu', onClose }: AlertDialogProps) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="presentation"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 30,
        display: 'grid',
        placeItems: 'center',
        padding: 16,
        background: 'rgba(15, 23, 42, 0.62)'
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="alert-dialog-title"
        aria-describedby="alert-dialog-message"
        style={{
          width: 'min(100%, 360px)',
          background: '#ffffff',
          borderRadius: 18,
          padding: 20,
          border: '1px solid #fecaca',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.34)'
        }}
      >
        <p
          id="alert-dialog-title"
          style={{
            margin: '0 0 8px',
            color: '#dc2626',
            fontSize: 20,
            fontWeight: 900,
            textAlign: 'center'
          }}
        >
          {title}
        </p>
        <p id="alert-dialog-message" style={{ margin: '0 0 16px', color: '#334155', textAlign: 'center' }}>
          {message}
        </p>
        <Button onClick={onClose}>{actionLabel}</Button>
      </div>
    </div>
  );
}
