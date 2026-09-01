import { Button } from 'components/Button';

type AlertDialogProps = {
  title?: string;
  message: string;
  actionLabel?: string;
  onClose: () => void;
};

export function AlertDialog({ title = 'Thông báo', message, actionLabel = 'Đã hiểu', onClose }: AlertDialogProps) {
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
          padding: '22px 20px 20px',
          border: '1px solid #fed7aa',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.34)'
        }}
      >
        <div
          style={{
            width: 58,
            height: 58,
            margin: '0 auto 10px',
            borderRadius: 18,
            overflow: 'hidden',
            background: '#fff7ed',
            boxShadow: '0 10px 22px rgba(249, 115, 22, 0.16)'
          }}
        >
          <img
            src="/img/logo.png"
            alt="Face Wash Fox"
            width={58}
            height={58}
            style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </div>
        <p
          id="alert-dialog-title"
          style={{
            margin: '0 0 8px',
            color: '#ea580c',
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
