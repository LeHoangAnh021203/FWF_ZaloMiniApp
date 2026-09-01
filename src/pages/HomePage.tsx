import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from 'components/Button';
import { AlertDialog } from 'components/AlertDialog';
import { useZaloUser } from 'hooks/useZaloUser';
import { getMySpinTickets, getMyVouchers, grantFollowSpinTicket, syncFollowStatus } from 'services/api';
import { triggerFollowOA } from 'services/zalo';
import type { ApiError, GrantSpinTicketResponse, SpinTicketSummary, Voucher } from 'types';

const ERROR_MAP: Record<string, string> = {
  USER_REJECTED_FOLLOW: 'Bạn đã từ chối thao tác quan tâm OA.',
  ALREADY_FOLLOWED_OA:
    'Cảm ơn vì bạn đã quan tâm và luôn đồng hành trên chặng đường phát triển của Face Wash Fox. Hãy tiếp tục theo dõi chúng tôi để nhận những thông báo về ưu đãi, sự kiện kèm những phần quà hấp dẫn sắp tới nhé!!!',
  ALREADY_CLAIMED: 'Bạn đã nhận voucher trước đó.',
  CAMPAIGN_EXPIRED: 'Chiến dịch đã kết thúc.',
  OUT_OF_STOCK: 'Voucher đã hết số lượng.',
  OUT_OF_TICKET: 'Bạn không còn vé quay.',
  UNKNOWN_ERROR: 'Đã có lỗi xảy ra. Vui lòng thử lại.'
};

const CAMPAIGN_END_DATE = '30/09/2026';

const FALLBACK_TICKET_SUMMARY: SpinTicketSummary = {
  availableTickets: 0,
  usedTickets: 0
};

const REWARD_PREVIEWS = [
  {
    title: 'Voucher dịch vụ',
    desc: 'Giảm giá, liệu trình chăm da',
    label: 'Phổ biến',
    icon: '%',
    accent: '#ff5a1f',
    bg: '#fff5e8'
  },
  {
    title: 'Ưu đãi giảm giá',
    desc: 'Sản phẩm chăm sóc da',
    label: 'Hấp dẫn',
    icon: '%',
    accent: '#0ea5a6',
    bg: '#e9fbfb'
  },
  {
    title: 'Quà tặng bất ngờ',
    desc: 'Nhiều phần quà thú vị',
    label: 'Bất ngờ',
    icon: '★',
    accent: '#8b5cf6',
    bg: '#f5efff'
  }
];

function formatTwoDigits(value: number) {
  return String(Math.max(value, 0)).padStart(2, '0');
}

function getMaskedId(id?: string) {
  if (!id) {
    return 'N/A';
  }

  if (id.length <= 8) {
    return id;
  }

  return `${id.slice(0, 4)}••••${id.slice(-4)}`;
}

export function HomePage() {
  const navigate = useNavigate();
  const { user, loading, error, refreshUser } = useZaloUser();
  const [actionLoading, setActionLoading] = useState<'follow' | 'claim' | null>(null);
  const [grantResult, setGrantResult] = useState<GrantSpinTicketResponse | null>(null);
  const [tickets, setTickets] = useState<SpinTicketSummary>(FALLBACK_TICKET_SUMMARY);
  const [myVouchers, setMyVouchers] = useState<Voucher[]>([]);
  const [flowError, setFlowError] = useState('');
  const [popupError, setPopupError] = useState('');
  const [followConfirmed, setFollowConfirmed] = useState(false);
  const availableTickets = grantResult?.totalTickets ?? tickets.availableTickets;
  const hasAvailableTickets = availableTickets > 0;

  useEffect(() => {
    if (error) {
      setPopupError(error);
    }
  }, [error]);

  useEffect(() => {
    if (!user?.id || typeof user.followedOA !== 'boolean' || actionLoading) {
      return;
    }

    void syncFollowStatus({
      zaloUserId: user.id,
      idByOA: user.idByOA ?? user.id,
      name: user.name,
      avatar: user.avatar,
      followedOA: user.followedOA,
      source: 'HOME_PAGE'
    }).catch(() => {
      // Follow status sync should not interrupt the customer journey.
    });
  }, [actionLoading, user?.avatar, user?.followedOA, user?.id, user?.idByOA, user?.name]);

  useEffect(() => {
    if (!user?.id) {
      setTickets(FALLBACK_TICKET_SUMMARY);
      setMyVouchers([]);
      return;
    }

    let isMounted = true;

    Promise.allSettled([getMySpinTickets(user.id), getMyVouchers(user.id)]).then((results) => {
      if (!isMounted) {
        return;
      }

      const [ticketResult, voucherResult] = results;
      if (ticketResult.status === 'fulfilled') {
        setTickets(ticketResult.value);
      }
      if (voucherResult.status === 'fulfilled') {
        setMyVouchers(voucherResult.value);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  const refreshUserWithRetry = async () => {
    let latestUser = await refreshUser({ requestPermission: true });

    for (let attempt = 0; attempt < 3 && latestUser?.id && !latestUser.idByOA; attempt += 1) {
      await new Promise((resolve) => {
        window.setTimeout(resolve, 1000);
      });
      latestUser = await refreshUser({ requestPermission: true });
    }

    return latestUser;
  };

  const grantTicketAndGoToWheel = async (options: { wasAlreadyFollowedOA?: boolean } = {}) => {
    setActionLoading('claim');
    setFlowError('');

    const latestUser = await refreshUserWithRetry();

    if (!latestUser?.id) {
      const message = 'Chưa lấy được định danh Zalo. Vui lòng tải lại app và thử lại.';
      setFlowError(message);
      setPopupError(message);
      return;
    }

    const result = await grantFollowSpinTicket({
      zaloUserId: latestUser.id,
      idByOA: latestUser.idByOA ?? latestUser.id,
      name: latestUser.name,
      avatar: latestUser.avatar,
      followedOA: latestUser.followedOA ?? followConfirmed,
      wasAlreadyFollowedOA: options.wasAlreadyFollowedOA
    });

    setGrantResult(result);
    navigate('/lucky-wheel');
  };

  const handleFollow = async () => {
    setActionLoading('follow');
    setFlowError('');

    try {
      if (user?.followedOA) {
        const message = ERROR_MAP.ALREADY_FOLLOWED_OA;
        setFlowError(message);
        setPopupError(message);
        return;
      }

      await triggerFollowOA();
      setFollowConfirmed(true);
      await grantTicketAndGoToWheel({ wasAlreadyFollowedOA: false });
    } catch (err) {
      const typedError = err as ApiError & Error;
      const message =
        typedError.message === 'Missing VITE_ZALO_OA_ID'
          ? 'Thiếu cấu hình VITE_ZALO_OA_ID.'
          : typedError.message || ERROR_MAP[typedError.code] || ERROR_MAP.USER_REJECTED_FOLLOW;
      setFlowError(message);
      setPopupError(message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleEnterLuckyWheel = async () => {
    try {
      if (hasAvailableTickets) {
        navigate('/lucky-wheel');
        return;
      }

      if (user?.followedOA) {
        const message = ERROR_MAP.ALREADY_FOLLOWED_OA;
        setFlowError(message);
        setPopupError(message);
        return;
      }

      await grantTicketAndGoToWheel({ wasAlreadyFollowedOA: false });
    } catch (err) {
      const typedError = err as ApiError & Error;
      const message = typedError.message || ERROR_MAP[typedError.code] || ERROR_MAP.UNKNOWN_ERROR;
      setFlowError(message);
      setPopupError(message);
    } finally {
      setActionLoading(null);
    }
  };

  const activeVoucherCount = myVouchers.filter((voucher) => voucher.status === 'ACTIVE').length;
  const userName = user?.name || 'bạn';

  return (
    <main
      className="fwf-home-page"
      style={{
        maxWidth: 480,
        width: '100%',
        boxSizing: 'border-box',
        margin: '0 auto',
        padding: '22px 18px 18px',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        color: '#111827',
        background: 'linear-gradient(180deg, #fffdf8 0%, #fffaf3 44%, #ffffff 100%)',
        minHeight: '100vh'
      }}
    >
      <style>
        {`
          html, body, #root {
            margin: 0;
            width: 100%;
            min-height: 100%;
            -webkit-text-size-adjust: 100%;
            text-size-adjust: 100%;
          }

          .fwf-home-nav {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 6px;
            margin: 18px 0;
            padding: 4px;
            border: 1px solid #fee3cd;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.86);
            box-shadow: 0 8px 22px rgba(234, 88, 12, 0.08);
          }

          .fwf-home-nav button {
            min-width: 0;
            border: 0;
            border-radius: 999px;
            background: transparent;
            color: #253044;
            font-size: 14px;
            font-weight: 900;
            min-height: 42px;
            padding: 0 8px;
            white-space: nowrap;
            overflow: hidden;
          }

          .fwf-home-nav-label {
            display: block;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .fwf-home-nav button:first-child {
            color: #fff;
            background: linear-gradient(180deg, #ff6816, #f0440a);
            box-shadow: 0 10px 22px rgba(240, 68, 10, 0.16);
          }

          .fwf-home-hero {
            position: relative;
            overflow: hidden;
            border-radius: 26px;
            padding: 24px 22px 22px;
            border: 1px solid #ffe4d0;
            background:
              radial-gradient(circle at 74% 36%, rgba(255, 126, 39, 0.18), transparent 33%),
              linear-gradient(135deg, #fffaf1 0%, #fff5e9 54%, #ffe8d4 100%);
            box-shadow: 0 20px 42px rgba(249, 115, 22, 0.14);
          }

          .fwf-home-hero::before,
          .fwf-home-hero::after {
            content: '';
            position: absolute;
            width: 8px;
            height: 8px;
            border-radius: 2px;
            background: #67e8f9;
            opacity: 0.78;
            transform: rotate(18deg);
          }

          .fwf-home-hero::before {
            top: 120px;
            right: 48%;
          }

          .fwf-home-hero::after {
            right: 20px;
            bottom: 96px;
            background: #fda4af;
          }

          .fwf-home-hero-grid {
            position: relative;
            z-index: 1;
            display: grid;
            grid-template-columns: 1fr minmax(132px, 42%);
            gap: 10px;
            align-items: center;
          }

          .fwf-home-mascot {
            position: relative;
            min-height: 220px;
            display: grid;
            place-items: end center;
          }

          .fwf-home-mascot::before {
            content: '';
            position: absolute;
            width: 170px;
            height: 170px;
            border-radius: 50%;
            background:
              radial-gradient(circle at 50% 10%, #fff 0 5%, transparent 6%),
              conic-gradient(from -18deg, #ffe9b4, #ffd166, #fff1d6, #ffc65a, #ffe9b4);
            box-shadow: 0 0 34px rgba(251, 146, 60, 0.38);
            opacity: 0.86;
          }

          .fwf-home-mascot img {
            position: relative;
            z-index: 1;
            width: min(175px, 38vw);
            max-width: 100%;
            filter: drop-shadow(0 16px 18px rgba(234, 88, 12, 0.22));
          }

          .fwf-home-cta {
            position: relative;
            z-index: 1;
            margin-top: 22px;
            width: 100%;
            border: 0;
            border-radius: 22px;
            padding: 17px 18px;
            background: linear-gradient(180deg, #ff6a12 0%, #fb3f05 100%);
            color: #fff;
            font-size: 18px;
            font-weight: 950;
            box-shadow: 0 10px 0 #d82f00, 0 18px 28px rgba(251, 78, 8, 0.24);
          }

          .fwf-home-stats {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
            margin-top: 14px;
          }

          .fwf-home-stat,
          .fwf-home-profile,
          .fwf-home-tip {
            border: 1px solid #f4e7dc;
            background: rgba(255, 255, 255, 0.92);
            box-shadow: 0 12px 28px rgba(15, 23, 42, 0.05);
          }

          .fwf-home-rewards {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 10px;
          }

          @media (max-width: 430px) {
            .fwf-home-page {
              padding: 18px 16px 16px !important;
            }

            .fwf-home-hero {
              padding: 20px 18px 20px !important;
              border-radius: 22px !important;
            }

            .fwf-home-hero-grid {
              grid-template-columns: 1fr 38% !important;
            }

            .fwf-home-hero h2 {
              font-size: 30px !important;
              line-height: 1.08 !important;
            }

            .fwf-home-mascot {
              min-height: 184px !important;
            }

            .fwf-home-mascot::before {
              width: 135px !important;
              height: 135px !important;
            }

            .fwf-home-rewards {
              gap: 8px !important;
            }

            .fwf-home-nav {
              gap: 4px !important;
              padding: 4px !important;
            }

            .fwf-home-nav button {
              min-height: 40px !important;
              padding: 0 3px !important;
              font-size: 12px !important;
              letter-spacing: 0 !important;
            }
          }
        `}
      </style>

      <header style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 22 }}>
        <div
          style={{
            width: 54,
            height: 54,
            borderRadius: 16,
            background: '#fff7ed',
            overflow: 'hidden',
            flexShrink: 0
          }}
        >
          <img
            src="/img/logo.png"
            alt="FaceWashFox"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: 22, lineHeight: 1.12, letterSpacing: 0 }}>
            Face Wash <span style={{ color: '#ff4b10' }}>Fox</span> Rewards
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 15, color: '#4b5563' }}>
            Xin chào, {userName} <span aria-hidden="true">👋</span>
          </p>
        </div>
        <div
          style={{
            flexShrink: 0,
            border: '1px solid #f4e2d4',
            borderRadius: 18,
            padding: '10px 12px',
            background: '#fff',
            color: '#7c2d12',
            fontSize: 12,
            lineHeight: 1.18,
            boxShadow: '0 8px 18px rgba(15, 23, 42, 0.05)'
          }}
        >
          <span style={{ color: '#ef4a12', fontWeight: 900 }}>▣</span> Hạn đến
          <br />
          <strong style={{ color: '#111827', fontSize: 13 }}>{CAMPAIGN_END_DATE}</strong>
        </div>
      </header>

      <section className="fwf-home-hero">
        <div className="fwf-home-hero-grid">
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                borderRadius: 999,
                padding: '8px 13px',
                background: '#fff0bd',
                color: '#d94a0a',
                fontWeight: 850,
                fontSize: 14
              }}
            >
              <span aria-hidden="true">★</span>
              Chúc mừng bạn!
            </div>
            <h2 style={{ margin: '20px 0 10px', fontSize: 36, lineHeight: 1.08, letterSpacing: 0 }}>
              Bạn có <span style={{ color: '#ff4b10' }}>{availableTickets}</span> lượt quay may mắn
            </h2>
            <p style={{ margin: 0, color: '#6b7280', fontSize: 16, lineHeight: 1.45 }}>
              Quay ngay để nhận voucher chăm da từ Face Wash Fox
            </p>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 10,
                marginTop: 18,
                padding: '12px 16px',
                borderRadius: 14,
                border: '1px solid #f3d7c0',
                background: 'rgba(255, 255, 255, 0.72)',
                fontWeight: 850
              }}
            >
              <span style={{ color: '#ff4b10', fontSize: 20 }}>▣</span>
              <strong style={{ color: '#ff4b10', fontSize: 20 }}>{formatTwoDigits(availableTickets)}</strong>
              lượt quay khả dụng
            </div>
          </div>
          <div className="fwf-home-mascot" aria-hidden="true">
            <img src="/img/Cao.png" alt="" />
          </div>
        </div>
        <button
          className="fwf-home-cta"
          type="button"
          onClick={hasAvailableTickets || user?.followedOA ? () => void handleEnterLuckyWheel() : handleFollow}
          disabled={Boolean(actionLoading)}
        >
          ◎ {actionLoading ? 'Đang xử lý...' : 'Quay ngay nhận voucher'} ›
        </button>
      </section>

      <nav className="fwf-home-nav" aria-label="Điều hướng chính">
        <button type="button">
          <span className="fwf-home-nav-label">⌂ Trang chủ</span>
        </button>
        <button type="button" onClick={() => navigate('/lucky-wheel')}>
          <span className="fwf-home-nav-label">◉ Vòng quay</span>
        </button>
        <button type="button" onClick={() => navigate('/my-vouchers?tab=mine')}>
          <span className="fwf-home-nav-label">▣ Voucher</span>
        </button>
      </nav>

      <section className="fwf-home-stats" aria-label="Thống kê">
        <div
          className="fwf-home-stat"
          style={{
            minHeight: 94,
            borderRadius: 20,
            padding: 16,
            background: 'linear-gradient(135deg, #fff5e9 0%, #fffdf8 68%)',
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          <p style={{ margin: 0, color: '#5b6472', fontWeight: 700 }}>Lượt quay của bạn</p>
          <strong style={{ display: 'block', marginTop: 8, color: '#ff4b10', fontSize: 38, lineHeight: 1 }}>
            {formatTwoDigits(availableTickets)}
          </strong>
          <p style={{ margin: '7px 0 0', color: '#7b8190' }}>Lượt khả dụng</p>
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: 12,
              bottom: 8,
              color: '#ffd7ad',
              fontSize: 58,
              fontWeight: 900
            }}
          >
            ◎
          </span>
        </div>
        <div
          className="fwf-home-stat"
          style={{
            minHeight: 94,
            borderRadius: 20,
            padding: 16,
            background: 'linear-gradient(135deg, #ecfeff 0%, #f7fffe 70%)',
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          <p style={{ margin: 0, color: '#31515a', fontWeight: 700 }}>Voucher của bạn</p>
          <strong style={{ display: 'block', marginTop: 8, color: '#08a7a4', fontSize: 38, lineHeight: 1 }}>
            {formatTwoDigits(activeVoucherCount)}
          </strong>
          <p style={{ margin: '7px 0 0', color: '#6b7280' }}>Voucher đang có</p>
          <span aria-hidden="true" style={{ position: 'absolute', right: 14, bottom: 12, fontSize: 48 }}>
            🎁
          </span>
        </div>
      </section>

      <section style={{ marginTop: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 20, letterSpacing: 0 }}>🎁 Phần thưởng có thể nhận</h2>
          <button
            type="button"
            onClick={() => navigate('/lucky-wheel')}
            style={{
              border: 0,
              background: 'transparent',
              color: '#6b7280',
              fontWeight: 750,
              whiteSpace: 'nowrap'
            }}
          >
            Xem tất cả ›
          </button>
        </div>
        <div className="fwf-home-rewards" style={{ marginTop: 14 }}>
          {REWARD_PREVIEWS.map((reward) => (
            <article
              key={reward.title}
              style={{
                minHeight: 154,
                borderRadius: 18,
                border: '1px solid #f1e7df',
                background: '#fff',
                overflow: 'hidden',
                boxShadow: '0 10px 22px rgba(15, 23, 42, 0.04)'
              }}
            >
              <div
                style={{
                  height: 72,
                  display: 'grid',
                  placeItems: 'center',
                  background: reward.bg,
                  color: reward.accent,
                  fontSize: 42,
                  fontWeight: 950
                }}
              >
                {reward.icon}
              </div>
              <div style={{ padding: 12 }}>
                <strong style={{ display: 'block', fontSize: 14, lineHeight: 1.2 }}>{reward.title}</strong>
                <p style={{ margin: '5px 0 10px', color: '#7b8190', fontSize: 12, lineHeight: 1.25 }}>
                  {reward.desc}
                </p>
                <span
                  style={{
                    display: 'inline-flex',
                    borderRadius: 999,
                    padding: '5px 8px',
                    background: reward.bg,
                    color: reward.accent,
                    fontSize: 12,
                    fontWeight: 850
                  }}
                >
                  {reward.label}
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section
        className="fwf-home-profile"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          marginTop: 22,
          borderRadius: 20,
          padding: 14
        }}
      >
        {user?.avatar ? (
          <img src={user.avatar} alt={user.name} width={58} height={58} style={{ borderRadius: '50%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: 58, height: 58, borderRadius: '50%', background: '#ffe3cf' }} />
        )}
        <div style={{ minWidth: 0, flex: 1 }}>
          <strong style={{ display: 'block', fontSize: 16 }}>{userName}</strong>
          <p style={{ margin: '5px 0', color: '#6b7280', fontSize: 13 }}>ID Zalo: {getMaskedId(user?.id)}</p>
          <p style={{ margin: 0, color: user?.followedOA || followConfirmed ? '#059669' : '#f0440a', fontSize: 13 }}>
            ● {user?.followedOA || followConfirmed ? 'Đã quan tâm OA Face Wash Fox' : 'Chưa quan tâm OA Face Wash Fox'}
          </p>
        </div>
        <button
          type="button"
          onClick={user?.followedOA ? () => void handleEnterLuckyWheel() : () => void handleFollow()}
          style={{
            border: '1px solid #f1e3d9',
            borderRadius: 14,
            padding: '10px 12px',
            background: '#fff',
            color: '#334155',
            fontWeight: 800,
            whiteSpace: 'nowrap'
          }}
        >
          Xem OA ›
        </button>
      </section>

      {(loading || flowError || popupError || grantResult) && (
        <section style={{ marginTop: 14 }}>
          {loading && <p style={{ margin: 0, color: '#64748b' }}>Đang tải thông tin người dùng...</p>}
          {!loading && error && (
            <Button onClick={() => void refreshUser({ requestPermission: true })} fullWidth={false}>
              Tải lại thông tin
            </Button>
          )}
          {grantResult && (
            <div
              style={{
                marginTop: 12,
                background: '#ecfeff',
                border: '1px solid #a5f3fc',
                borderRadius: 14,
                padding: 12
              }}
            >
              <p style={{ margin: '0 0 4px', fontWeight: 800 }}>Đã nhận 1 vé quay thành công</p>
              <p style={{ margin: 0, color: '#155e75' }}>Tổng vé khả dụng: {grantResult.totalTickets}</p>
            </div>
          )}
        </section>
      )}

      <div
        className="fwf-home-tip"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          marginTop: 18,
          borderRadius: 18,
          padding: '12px 14px',
          background: '#fff8e8',
          color: '#7c2d12',
          fontSize: 13
        }}
      >
        <span style={{ fontSize: 18 }}>☼</span>
        <span>
          <strong style={{ color: '#f0440a' }}>Mẹo:</strong> Quan tâm OA & tham gia thường xuyên để nhận thêm lượt quay nhé!
        </span>
        <img
          src="/img/logo.png"
          alt=""
          style={{
            width: 42,
            height: 42,
            marginLeft: 'auto',
            objectFit: 'contain',
            flexShrink: 0
          }}
        />
      </div>
      <AlertDialog message={popupError} onClose={() => setPopupError('')} />
    </main>
  );
}
