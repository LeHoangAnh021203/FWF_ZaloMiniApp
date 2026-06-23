import type { Voucher } from 'types';

type Props = {
  voucher: Voucher;
};

function formatDate(value?: string) {
  if (!value) {
    return '';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString('vi-VN');
}

function getVoucherPin(voucherCode: string) {
  return voucherCode.match(/\d{4}$/)?.[0] ?? voucherCode;
}

function isExpired(expiredDate: string) {
  const expiryDate = new Date(expiredDate);

  if (Number.isNaN(expiryDate.getTime())) {
    return false;
  }

  return expiryDate.getTime() < Date.now();
}

export function VoucherCard({ voucher }: Props) {
  const expired = voucher.status === 'EXPIRED' || isExpired(voucher.expiredDate);
  const used = voucher.status === 'USED';
  const depleted = voucher.remainingQuantity === 0 && !used;
  const usable = voucher.status === 'ACTIVE' && !expired && !depleted;
  const shortCode = getVoucherPin(voucher.code);
  const leftColor = used ? '#a3a3a3' : expired ? '#fb7185' : voucher.code.charCodeAt(0) % 2 ? '#ff4b10' : '#ffb703';
  const status = used
    ? {
        label: 'Đã dùng',
        background: '#f3f4f6',
        color: '#6b7280',
      }
    : expired
      ? {
          label: 'Hết hạn',
          background: '#ffe4e6',
          color: '#e11d48',
        }
      : depleted
        ? {
            label: 'Đã hết',
            background: '#f3f4f6',
            color: '#6b7280',
          }
        : {
            label: 'Còn hạn',
            background: '#d1fae5',
            color: '#047857',
          };

  return (
    <article
      className="fwf-voucher-card"
      style={{
        position: 'relative',
        display: 'grid',
        gridTemplateColumns: '88px minmax(0, 1fr)',
        minHeight: 176,
        overflow: 'hidden',
        borderRadius: 18,
        border: '1px solid #f5ded1',
        background: used ? '#fafafa' : '#fff',
        boxShadow: usable ? '0 14px 30px rgba(249, 115, 22, 0.13)' : '0 10px 22px rgba(15, 23, 42, 0.05)',
        opacity: used || expired ? 0.82 : 1
      }}
    >
      <style>
        {`
          @media (max-width: 430px) {
            .fwf-voucher-card {
              grid-template-columns: 72px minmax(0, 1fr) !important;
              min-height: 194px !important;
            }

            .fwf-voucher-card-body {
              padding: 14px 10px 12px 16px !important;
            }

            .fwf-voucher-card-title {
              font-size: 16px !important;
            }

            .fwf-voucher-card-code strong {
              font-size: 26px !important;
            }

            .fwf-voucher-card-head {
              min-height: 54px !important;
              padding-right: 82px !important;
            }

            .fwf-voucher-card-status {
              top: 14px !important;
              right: 12px !important;
              padding: 8px 12px !important;
              font-size: 13px !important;
            }

            .fwf-voucher-card-code {
              width: min(100%, 220px) !important;
              margin-top: 8px !important;
              padding: 8px 10px !important;
            }

            .fwf-voucher-card-meta {
              gap: 8px !important;
              font-size: 11px !important;
            }
          }
        `}
      </style>
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          backgroundImage:
            'radial-gradient(circle at 75% 28%, rgba(255, 209, 102, 0.18), transparent 8%), radial-gradient(circle at 88% 58%, rgba(125, 211, 252, 0.16), transparent 9%), radial-gradient(circle at 67% 72%, rgba(251, 113, 133, 0.13), transparent 8%)'
        }}
      />
      <div style={{ display: 'contents' }}>
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'grid',
            placeItems: 'center',
            padding: 12,
            color: '#fff',
            background: `linear-gradient(180deg, ${leftColor}, ${used ? '#737373' : expired ? '#f43f5e' : '#f97316'})`
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: -6,
              top: 0,
              bottom: 0,
              width: 12,
              background:
                'radial-gradient(circle at 50% 8px, #fff 0 5px, transparent 5.5px) 0 0 / 12px 18px repeat-y'
            }}
          />
          <div style={{ display: 'grid', justifyItems: 'center', gap: 8, textAlign: 'center' }}>
            <img
              src="/img/logo.png"
              alt=""
              style={{
                width: 44,
                height: 44,
                objectFit: 'contain',
                filter: used ? 'grayscale(1) brightness(1.5)' : 'brightness(0) invert(1)'
              }}
            />
            <strong style={{ fontSize: 12, lineHeight: 1.15, letterSpacing: 0.5 }}>
              FACE WASH
              <br />
              FOX
            </strong>
          </div>
        </div>

        <div
          className="fwf-voucher-card-body"
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            minWidth: 0,
            padding: '16px 18px 14px 24px'
          }}
        >
          <div className="fwf-voucher-card-head" style={{ minWidth: 0, minHeight: 50, paddingRight: 96 }}>
            <p style={{ margin: 0, color: used ? '#374151' : '#ff4b10', fontWeight: 900, fontSize: 16, lineHeight: 1.1 }}>
              Giảm {voucher.discount}
            </p>
            <h3
              className="fwf-voucher-card-title"
              style={{
                margin: '3px 0 0',
                color: '#111827',
                fontSize: 19,
                lineHeight: 1.16,
                letterSpacing: 0,
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: 2,
                overflow: 'hidden'
              }}
            >
              {voucher.rewardName || 'Voucher Face Wash Fox'}
            </h3>
          </div>

          <span
            className="fwf-voucher-card-status"
            style={{
              position: 'absolute',
              top: 16,
              right: 18,
              borderRadius: 999,
              padding: '9px 16px',
              background: status.background,
              color: status.color,
              fontSize: 14,
              fontWeight: 900,
              whiteSpace: 'nowrap'
            }}
          >
            {status.label}
          </span>

          <div
            className="fwf-voucher-card-code"
            style={{
              display: 'inline-grid',
              gridTemplateColumns: '1fr',
              alignItems: 'center',
              width: 'min(100%, 248px)',
              marginTop: 12,
              borderRadius: 12,
              padding: '9px 12px',
              background: '#fff8ef',
              border: '1px dashed #f3d8c4'
            }}
          >
            <span style={{ display: 'grid', minWidth: 0 }}>
              <span style={{ color: '#6b7280', fontSize: 12, fontWeight: 800 }}>Mã voucher</span>
              <strong
                style={{
                  color: used ? '#4b5563' : '#ff4b10',
                  fontSize: 30,
                  lineHeight: 1,
                  letterSpacing: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {shortCode}
              </strong>
            </span>
          </div>

          <div
            className="fwf-voucher-card-meta"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              marginTop: 10,
              color: '#374151',
              fontSize: 12,
              fontWeight: 700,
              flexWrap: 'wrap'
            }}
          >
            <span>▣ HSD: {formatDate(voucher.expiredDate)}</span>
            <span style={{ color: '#e5e7eb' }}>|</span>
            <span>◇ Điều kiện áp dụng</span>
          </div>
        </div>
      </div>
    </article>
  );
}
