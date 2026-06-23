import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from 'components/Button';
import { AlertDialog } from 'components/AlertDialog';
import { useZaloUser } from 'hooks/useZaloUser';
import { getMySpinTickets, spinLuckyWheel } from 'services/api';
import type { ApiError, SpinReward, SpinTicketSummary } from 'types';

const FALLBACK_TICKET_SUMMARY: SpinTicketSummary = {
  availableTickets: 0,
  usedTickets: 0
};

const WHEEL_PRIZES = [
  {
    code: 'COMBO4',
    label: ['Combo 4'],
    name: 'Combo 4: sạch sâu + DVCT săn chắc da + DVCT chăm sóc mắt + DVCT sáng da',
    value: '1.079.000',
    eligible: false,
    color: '#fff7d6'
  },
  {
    code: 'COMBO9',
    label: ['Combo 9'],
    name: 'Combo 9: sạch sâu + cấp ẩm + DVCT sáng da + DVCT săn chắc da + DVCT chăm sóc mắt',
    value: '1.378.000',
    eligible: false,
    color: '#2ec4b6'
  },
  {
    code: 'SANG_DA',
    label: ['DVCT', 'Sáng da'],
    name: 'DVCT sáng da',
    value: '299.000',
    eligible: true,
    color: '#fff7d6'
  },
  {
    code: 'SAN_CHAC_DA',
    label: ['DVCT', 'Săn chắc', 'da'],
    name: 'DVCT săn chắc da',
    value: '299.000',
    eligible: true,
    color: '#f89fc9'
  },
  {
    code: 'CHAM_SOC_MAT',
    label: ['DVCT', 'Chăm sóc', 'mắt'],
    name: 'DVCT chăm sóc mắt',
    value: '299.000',
    eligible: true,
    color: '#fff7d6'
  },
  {
    code: 'CHAM_SOC_DA_TAY',
    label: ['DVCT', 'Chăm sóc', 'da tay'],
    name: 'DVCT chăm sóc da tay',
    value: '299.000',
    eligible: true,
    color: '#f97316'
  }
];

const SEGMENT_DEGREES = 360 / WHEEL_PRIZES.length;
const WHEEL_LIGHT_COUNT = 18;
const ELIGIBLE_PRIZES = WHEEL_PRIZES.filter((prize) => prize.eligible);
const UNLIMITED_SPIN_USER_IDS = ((import.meta.env.VITE_UNLIMITED_SPIN_USER_IDS as string | undefined) ?? '')
  .split(',')
  .map((userId) => userId.trim())
  .filter(Boolean);
const ADMIN_USER_IDS = ((import.meta.env.VITE_ADMIN_USER_IDS as string | undefined) ?? '')
  .split(',')
  .map((userId) => userId.trim())
  .filter(Boolean);

function isAdminUser(zaloUserId?: string) {
  return Boolean(zaloUserId && (ADMIN_USER_IDS.includes('*') || ADMIN_USER_IDS.includes(zaloUserId)));
}

function isUnlimitedSpinUser(zaloUserId?: string) {
  return Boolean(
    zaloUserId &&
      isAdminUser(zaloUserId) &&
      (UNLIMITED_SPIN_USER_IDS.includes('*') || UNLIMITED_SPIN_USER_IDS.includes(zaloUserId))
  );
}

function getPointOnCircle(center: number, radius: number, angleDegrees: number) {
  const angle = angleDegrees * (Math.PI / 180);

  return {
    x: center + radius * Math.cos(angle),
    y: center + radius * Math.sin(angle)
  };
}

function getPrizeSegmentPath(index: number) {
  const center = 50;
  const radius = 47;
  const startAngle = -90 + index * SEGMENT_DEGREES;
  const endAngle = startAngle + SEGMENT_DEGREES;
  const start = getPointOnCircle(center, radius, startAngle);
  const end = getPointOnCircle(center, radius, endAngle);

  return `M ${center} ${center} L ${start.x} ${start.y} A ${radius} ${radius} 0 0 1 ${end.x} ${end.y} Z`;
}

function getVoucherPin(voucherCode: string) {
  return voucherCode.match(/\d{4}$/)?.[0] ?? voucherCode;
}

function findPrizeByRewardName(rewardName: string) {
  return WHEEL_PRIZES.find((prize) => prize.name.toLowerCase() === rewardName.toLowerCase());
}

export function LuckyWheelPage() {
  const { user, loading: userLoading, refreshUser } = useZaloUser();
  const [tickets, setTickets] = useState<SpinTicketSummary>(FALLBACK_TICKET_SUMMARY);
  const [result, setResult] = useState<SpinReward | null>(null);
  const [loading, setLoading] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [error, setError] = useState('');
  const [popupError, setPopupError] = useState('');
  const [wheelRotation, setWheelRotation] = useState(0);
  const unlimitedSpin = isUnlimitedSpinUser(user?.id);
  const displayedTickets = unlimitedSpin
    ? {
        availableTickets: Math.max(tickets.availableTickets, 999),
        usedTickets: tickets.usedTickets
      }
    : tickets;

  const loadTickets = async () => {
    if (!user?.id) {
      const message = 'Không xác định được người dùng Zalo.';
      setError(message);
      setPopupError(message);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await getMySpinTickets(user.id);
      setTickets(
        isUnlimitedSpinUser(user.id)
          ? {
              ...data,
              availableTickets: Math.max(data.availableTickets, 999)
            }
          : data
      );
    } catch (err) {
      const typedError = err as ApiError;
      if (isUnlimitedSpinUser(user.id)) {
        setTickets({ availableTickets: 999, usedTickets: 0 });
        setError('');
        return;
      }
      const message = typedError.message || 'Không thể tải số vé quay.';
      setError(message);
      setPopupError(message);
    } finally {
      setLoading(false);
    }
  };

  const requestUserAndLoadTickets = async () => {
    setLoading(true);
    setError('');
    const latestUser = await refreshUser({ requestPermission: true });

    if (!latestUser?.id) {
      const message = 'Bạn cần cho phép thông tin Zalo để xem vé quay.';
      setError(message);
      setPopupError(message);
      setLoading(false);
      return;
    }
  };

  const handleSpin = async () => {
    if (!user?.id) {
      await requestUserAndLoadTickets();
      return;
    }

    setSpinning(true);
    setError('');
    setResult(null);

    try {
      const spinResult = await spinLuckyWheel(user.id, { testUnlimited: unlimitedSpin });
      const selectedPrize = findPrizeByRewardName(spinResult.rewardName) ?? ELIGIBLE_PRIZES[0];
      const selectedIndex = WHEEL_PRIZES.findIndex((prize) => prize.code === selectedPrize.code);
      const selectedCenterDegrees = selectedIndex * SEGMENT_DEGREES + SEGMENT_DEGREES / 2;
      const nextRotation = wheelRotation + 1440 + (360 - selectedCenterDegrees);
      setWheelRotation(nextRotation);

      await new Promise((resolve) => {
        window.setTimeout(resolve, 2200);
      });

      setResult({
        rewardCode: spinResult.rewardCode || selectedPrize.code,
        rewardName: spinResult.rewardName || selectedPrize.name,
        rewardValue: spinResult.rewardValue || `${selectedPrize.value}đ`,
        message: spinResult.message
      });
      if (unlimitedSpin) {
        setTickets((currentTickets) => ({
          availableTickets: Math.max(currentTickets.availableTickets, 999),
          usedTickets: currentTickets.usedTickets + 1
        }));
      } else {
        await loadTickets();
      }
    } catch (err) {
      const typedError = err as ApiError;
      const message =
        typedError.code === 'OUT_OF_STOCK'
          ? 'Chương trình đã tạm dừng, quay lại đợt sau nhé.'
          : typedError.message || 'Không thể quay lúc này.';
      setError(message);
      setPopupError(message);
    } finally {
      setSpinning(false);
    }
  };

  useEffect(() => {
    if (!userLoading && user?.id) {
      void loadTickets();
      return;
    }

    if (!userLoading && !user?.id) {
      setLoading(false);
    }
  }, [userLoading, user?.id]);

  return (
    <main
      className="fwf-lucky-page"
      style={{
        maxWidth: 480,
        width: '100%',
        boxSizing: 'border-box',
        margin: '0 auto',
        padding: '22px 18px 24px',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        color: '#111827',
        background:
          'radial-gradient(circle at 48% 22%, rgba(255, 122, 24, 0.11), transparent 30%), linear-gradient(180deg, #fffdf8 0%, #fffaf3 48%, #ffffff 100%)',
        minHeight: '100vh',
        WebkitTextSizeAdjust: '100%'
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

          .fwf-lucky-page {
            --fwf-wheel-size: min(360px, calc(100vw - 76px));
            --fwf-wheel-padding: 15px;
            --fwf-light-size: 11px;
            --fwf-center-size: 70px;
            --fwf-pointer-width: 13px;
            --fwf-pointer-height: 47px;
            --fwf-pointer-inner-width: 9px;
            --fwf-pointer-inner-height: 35px;
            --fwf-cap-size: 54px;
          }

          @keyframes fwfWheelLights {
            0%, 100% {
              opacity: 0.88;
              box-shadow: 0 0 8px #facc15, 0 0 18px rgba(250, 204, 21, 0.92), inset 0 1px 2px #fff7ad;
            }
            50% {
              opacity: 1;
              box-shadow: 0 0 14px #fde047, 0 0 34px rgba(250, 204, 21, 1), inset 0 1px 2px #fff7ad;
            }
          }

          @keyframes fwfWheelPulse {
            0%, 100% {
              transform: translate(-50%, -50%) scale(1);
            }
            50% {
              transform: translate(-50%, -50%) scale(1.06);
            }
          }

          @keyframes fwfPointerTick {
            0%, 100% {
              transform: translate(-50%, 0) rotate(0deg);
            }
            35% {
              transform: translate(-50%, 0) rotate(-4deg);
            }
            70% {
              transform: translate(-50%, 0) rotate(4deg);
            }
          }

          .fwf-lucky-nav {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 6px;
            margin: 18px 0 10px;
            padding: 4px;
            border: 1px solid #fee3cd;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.9);
            box-shadow: 0 8px 22px rgba(234, 88, 12, 0.08);
          }

          .fwf-lucky-nav a {
            display: grid;
            place-items: center;
            min-width: 0;
            min-height: 42px;
            border-radius: 999px;
            border: 0;
            background: transparent;
            color: #253044;
            text-decoration: none;
            font-weight: 900;
            font-size: 14px;
            white-space: nowrap;
            overflow: hidden;
            padding: 0 8px;
          }

          .fwf-lucky-nav-label {
            display: block;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .fwf-lucky-nav a[aria-current="page"] {
            background: linear-gradient(180deg, #ff6816, #f0440a);
            color: #fff;
            box-shadow: 0 10px 22px rgba(240, 68, 10, 0.16);
          }

          .fwf-wheel-stage {
            position: relative;
            display: grid;
            justify-items: center;
            padding: 34px 0 12px;
            overflow: visible;
          }

          .fwf-wheel-shell {
            position: relative;
            width: var(--fwf-wheel-size);
            height: var(--fwf-wheel-size);
            aspect-ratio: 1 / 1;
            box-sizing: border-box;
            border-radius: 50%;
            padding: var(--fwf-wheel-padding);
            background:
              radial-gradient(circle at 50% 48%, rgba(255, 255, 255, 0.64) 0 53%, transparent 54%),
              linear-gradient(145deg, #fff0a8 0%, #ffc225 22%, #ff7a12 56%, #ffd166 83%, #fff6ba 100%);
            box-shadow:
              inset 0 7px 10px rgba(255, 255, 255, 0.58),
              inset 0 -12px 18px rgba(194, 65, 12, 0.22),
              0 18px 36px rgba(249, 115, 22, 0.22),
              0 0 34px rgba(255, 183, 36, 0.22);
          }

          .fwf-wheel-shell::before {
            content: '';
            position: absolute;
            inset: 7px;
            border-radius: 50%;
            border: 4px solid rgba(255, 234, 161, 0.72);
            pointer-events: none;
          }

          .fwf-wheel-base {
            width: min(328px, 82vw);
            height: 86px;
            margin-top: -44px;
            position: relative;
            z-index: 0;
          }

          .fwf-wheel-base::before {
            content: '';
            position: absolute;
            left: 16%;
            right: 16%;
            top: 0;
            height: 44px;
            border-radius: 12px 12px 0 0;
            background: linear-gradient(90deg, #ff6a12, #ffb31a 48%, #d93d05);
            box-shadow: 0 0 28px rgba(255, 178, 24, 0.38);
          }

          .fwf-wheel-base::after {
            content: '';
            position: absolute;
            left: 0;
            right: 0;
            bottom: 10px;
            height: 34px;
            border-top: 5px solid rgba(251, 191, 36, 0.5);
            border-bottom: 3px solid rgba(251, 191, 36, 0.28);
            background: linear-gradient(180deg, rgba(255,255,255,0.72), rgba(236, 220, 197, 0.58));
          }

          .fwf-confetti span {
            position: absolute;
            width: 8px;
            height: 8px;
            border-radius: 2px;
            transform: rotate(24deg);
            opacity: 0.82;
          }

          @media (max-width: 430px) {
            .fwf-lucky-page {
              --fwf-wheel-size: min(330px, calc(100vw - 62px));
              --fwf-wheel-padding: 12px;
              --fwf-light-size: 9px;
              --fwf-center-size: 58px;
              --fwf-pointer-width: 10px;
              --fwf-pointer-height: 38px;
              --fwf-pointer-inner-width: 7px;
              --fwf-pointer-inner-height: 29px;
              --fwf-cap-size: 46px;
              padding: 20px 14px 20px !important;
            }

            .fwf-lucky-title {
              font-size: 30px !important;
              line-height: 1.16 !important;
              margin-bottom: 8px !important;
            }

            .fwf-lucky-subtitle {
              font-size: 16px !important;
              line-height: 1.35 !important;
            }

            .fwf-lucky-nav {
              gap: 4px !important;
            }

            .fwf-lucky-nav a {
              font-size: 12px !important;
              min-height: 40px !important;
              padding: 0 3px !important;
            }

            .fwf-lucky-panel {
              padding: 14px 10px 16px !important;
            }

            .fwf-wheel-stage {
              padding-top: 30px !important;
            }

            .fwf-wheel-button {
              border-width: 5px !important;
            }

            .fwf-lucky-page button:not(.fwf-wheel-button) {
              font-size: 18px !important;
            }

            .fwf-prize-row {
              padding: 12px !important;
            }

            .fwf-prize-row span,
            .fwf-prize-row strong {
              font-size: 14px !important;
              line-height: 1.3 !important;
            }
          }
        `}
      </style>
      <header style={{ display: 'flex', alignItems: 'start', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h1 className="fwf-lucky-title" style={{ margin: 0, fontSize: 34, lineHeight: 1.12, letterSpacing: 0 }}>
            Vòng quay <span style={{ color: '#ff4b10' }}>may mắn</span> FWF
          </h1>
          <p className="fwf-lucky-subtitle" style={{ margin: '10px 0 0', color: '#4b5563', fontSize: 17, lineHeight: 1.4 }}>
            Theo dõi OA thành công sẽ được tặng 1 vé quay.
          </p>
        </div>
        <Link
          to="/my-vouchers?tab=mine"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 40,
            padding: '0 12px',
            borderRadius: 16,
            border: '1px solid #f6d9c3',
            background: '#fff',
            color: '#9a3412',
            textDecoration: 'none',
            fontWeight: 850,
            fontSize: 13,
            whiteSpace: 'nowrap'
          }}
        >
          ◷ Lịch sử quay
        </Link>
      </header>
      <nav className="fwf-lucky-nav" aria-label="Điều hướng">
        <Link to="/">
          <span className="fwf-lucky-nav-label">⌂ Trang chủ</span>
        </Link>
        <Link to="/lucky-wheel" aria-current="page">
          <span className="fwf-lucky-nav-label">◎ Vòng quay</span>
        </Link>
        <Link to="/my-vouchers?tab=mine">
          <span className="fwf-lucky-nav-label">▣ Voucher</span>
        </Link>
      </nav>

      <section
        className="fwf-lucky-panel"
        style={{
          marginTop: 8,
          background:
            'radial-gradient(circle at 50% 34%, rgba(255, 121, 31, 0.12), transparent 42%), linear-gradient(180deg, rgba(255, 252, 246, 0.82), rgba(255, 248, 237, 0.86))',
          borderRadius: 24,
          padding: 16,
          boxSizing: 'border-box',
          border: '1px solid #ffe0c7',
          boxShadow: '0 18px 40px rgba(249, 115, 22, 0.12)'
        }}
      >
        <div className="fwf-wheel-stage">
          <div className="fwf-confetti" aria-hidden="true">
            {[
              ['8%', '18%', '#67e8f9'],
              ['17%', '56%', '#fbbf24'],
              ['87%', '24%', '#fda4af'],
              ['78%', '12%', '#86efac'],
              ['91%', '62%', '#67e8f9'],
              ['9%', '72%', '#fde047']
            ].map(([left, top, color]) => (
              <span key={`${left}-${top}`} style={{ left, top, background: color }} />
            ))}
          </div>
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 16,
              left: '50%',
              zIndex: 5,
              width: 'var(--fwf-cap-size)',
              height: 'var(--fwf-cap-size)',
              borderRadius: '50%',
              border: '6px solid #4b5563',
              background: 'radial-gradient(circle at 35% 28%, #fff7ed 0 8%, #ff3757 9% 46%, #c91d31 76%)',
              boxShadow: '0 8px 15px rgba(194, 65, 12, 0.28), 0 0 0 3px rgba(251, 191, 36, 0.5)',
              transform: 'translateX(-50%)'
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: 'calc(16px + var(--fwf-cap-size) - 2px)',
              left: '50%',
              zIndex: 4,
              width: 0,
              height: 0,
              borderLeft: 'var(--fwf-pointer-width) solid transparent',
              borderRight: 'var(--fwf-pointer-width) solid transparent',
              borderTop: 'var(--fwf-pointer-height) solid #facc15',
              filter: 'drop-shadow(0 4px 5px rgba(194, 65, 12, 0.35))',
              transform: 'translate(-50%, 0)',
              transformOrigin: '50% 0',
              animation: spinning ? 'fwfPointerTick 0.18s linear infinite' : undefined
            }}
          >
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 'calc(var(--fwf-pointer-inner-width) * -1)',
                top: 'calc((var(--fwf-pointer-height) - 5px) * -1)',
                width: 0,
                height: 0,
                borderLeft: 'var(--fwf-pointer-inner-width) solid transparent',
                borderRight: 'var(--fwf-pointer-inner-width) solid transparent',
                borderTop: 'var(--fwf-pointer-inner-height) solid #ff3f3f'
              }}
            />
          </div>
          <div className="fwf-wheel-shell">
            {Array.from({ length: WHEEL_LIGHT_COUNT }).map((_, index) => (
              <span
                key={index}
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  width: 'var(--fwf-light-size)',
                  height: 'var(--fwf-light-size)',
                  margin: 'calc(var(--fwf-light-size) / -2)',
                  borderRadius: '50%',
                  background: 'radial-gradient(circle, #fffde7 0 22%, #fde047 34%, #f59e0b 72%)',
                  border: '2px solid rgba(255, 247, 173, 0.7)',
                  transform: `rotate(${index * (360 / WHEEL_LIGHT_COUNT)}deg) translateY(calc(var(--fwf-wheel-size) / -2 + 11px))`,
                  animation: `fwfWheelLights 1s ease-in-out ${index % 2 ? '0.15s' : '0s'} infinite`
                }}
              />
            ))}
            <svg
              viewBox="0 0 100 100"
              style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                aspectRatio: '1 / 1',
                display: 'block',
                borderRadius: '50%',
                background: '#fff7ed',
                border: '3px solid rgba(146, 64, 14, 0.72)',
                boxShadow:
                  'inset 0 0 0 5px rgba(255, 247, 237, 0.72), inset 0 14px 28px rgba(120, 53, 15, 0.18)',
                transition: spinning ? 'transform 2.2s cubic-bezier(0.16, 0.84, 0.22, 1)' : 'transform 0.35s ease',
                transformOrigin: 'center',
                transform: `rotate(${wheelRotation}deg)`
              }}
            >
              <defs>
                <radialGradient id="wheelCreamGradient" cx="46%" cy="40%" r="62%">
                  <stop offset="0%" stopColor="#fffaf0" />
                  <stop offset="68%" stopColor="#fff2d5" />
                  <stop offset="100%" stopColor="#ead9b7" />
                </radialGradient>
                <radialGradient id="wheelOrangeGradient" cx="42%" cy="32%" r="72%">
                  <stop offset="0%" stopColor="#ff8a1f" />
                  <stop offset="62%" stopColor="#ff5a0a" />
                  <stop offset="100%" stopColor="#d83a05" />
                </radialGradient>
                <radialGradient id="wheelPinkGradient" cx="42%" cy="32%" r="72%">
                  <stop offset="0%" stopColor="#ffd4e7" />
                  <stop offset="62%" stopColor="#f89fc9" />
                  <stop offset="100%" stopColor="#ec6fa8" />
                </radialGradient>
                <radialGradient id="wheelTealGradient" cx="38%" cy="30%" r="76%">
                  <stop offset="0%" stopColor="#c9fff8" />
                  <stop offset="24%" stopColor="#71e4d9" />
                  <stop offset="66%" stopColor="#2ec4b6" />
                  <stop offset="100%" stopColor="#168f85" />
                </radialGradient>
              </defs>
              {WHEEL_PRIZES.map((prize, index) => {
                const centerAngle = -90 + index * SEGMENT_DEGREES + SEGMENT_DEGREES / 2;
                const labelPoint = getPointOnCircle(50, 29, centerAngle);
                const markerPoint = getPointOnCircle(50, 42, centerAngle);
                const isRed = index % 2 === 1;
                const isTeal = prize.code === 'COMBO9';
                const isPink = prize.code === 'SAN_CHAC_DA';
                const highContrastLabel = isRed || isTeal || isPink;

                return (
                  <g key={prize.code}>
                    <path
                      d={getPrizeSegmentPath(index)}
                      fill={
                        isTeal
                          ? 'url(#wheelTealGradient)'
                          : isPink
                            ? 'url(#wheelPinkGradient)'
                            : isRed
                              ? 'url(#wheelOrangeGradient)'
                              : 'url(#wheelCreamGradient)'
                      }
                      stroke="rgba(234, 88, 12, 0.34)"
                      strokeWidth="0.38"
                      style={{
                        filter: isTeal ? 'drop-shadow(0 0 2.5px rgba(46, 196, 182, 0.78))' : undefined
                      }}
                    />
                    <path
                      d={`M ${markerPoint.x - 1.2} ${markerPoint.y} Q ${markerPoint.x} ${markerPoint.y - 3.5} ${markerPoint.x + 1.2} ${markerPoint.y} Q ${markerPoint.x} ${markerPoint.y + 1.6} ${markerPoint.x - 1.2} ${markerPoint.y} Z`}
                      fill="#facc15"
                      stroke="#b45309"
                      strokeWidth="0.25"
                      transform={`rotate(${centerAngle + 90} ${markerPoint.x} ${markerPoint.y})`}
                    />
                    <text
                      x={labelPoint.x}
                      y={labelPoint.y}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={highContrastLabel ? '#fff7ed' : '#f04a0a'}
                      fontSize="3.7"
                      fontWeight="900"
                      transform={`rotate(${centerAngle + 90} ${labelPoint.x} ${labelPoint.y})`}
                      style={{
                        filter: highContrastLabel ? 'drop-shadow(0 0.8px 0.9px rgba(0, 0, 0, 0.38))' : 'none'
                      }}
                    >
                      {prize.label.map((line, lineIndex) => (
                        <tspan
                          key={line}
                          x={labelPoint.x}
                          dy={lineIndex === 0 ? `${-(prize.label.length - 1) * 2.2}` : '4.4'}
                        >
                          {line}
                        </tspan>
                      ))}
                    </text>
                  </g>
                );
              })}
            </svg>
            <button
              className="fwf-wheel-button"
              type="button"
              onClick={user?.id ? handleSpin : requestUserAndLoadTickets}
              disabled={loading || userLoading || spinning || Boolean(user?.id && displayedTickets.availableTickets <= 0)}
              style={{
                position: 'absolute',
                inset: '50% auto auto 50%',
                transform: 'translate(-50%, -50%)',
                width: 'var(--fwf-center-size)',
                height: 'var(--fwf-center-size)',
                borderRadius: '50%',
                border: '7px solid #facc15',
                background: 'linear-gradient(180deg, #27272a 0%, #111827 100%)',
                boxShadow:
                  '0 9px 20px rgba(194, 65, 12, 0.22), 0 0 0 4px rgba(255, 247, 173, 0.72), inset 0 2px 5px rgba(255, 255, 255, 0.18)',
                opacity:
                  loading || userLoading || spinning || Boolean(user?.id && displayedTickets.availableTickets <= 0)
                    ? 0.72
                    : 1,
                padding: 0,
                overflow: 'hidden',
                display: 'grid',
                placeItems: 'center',
                animation: spinning ? 'fwfWheelPulse 0.55s ease-in-out infinite' : undefined
              }}
              aria-label={user?.id ? 'Quay ngay' : 'Cho phép để xem vé quay'}
            >
              <img
                src="/img/logo.png"
                alt=""
                style={{
                  width: '72%',
                  height: '72%',
                  objectFit: 'contain',
                  filter: spinning ? 'drop-shadow(0 0 10px rgba(251, 146, 60, 0.9))' : undefined
                }}
              />
            </button>
          </div>
          <div className="fwf-wheel-base" aria-hidden="true" />
        </div>

        {(loading || userLoading) && <p style={{ color: '#9a3412', textAlign: 'center' }}>Đang tải số vé quay...</p>}
        {!loading && user?.id && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 0,
              alignItems: 'center',
              width: 'min(330px, 88%)',
              margin: '-10px auto 0',
              border: '1px solid #f5ddca',
              borderRadius: 18,
              background: 'rgba(255, 255, 255, 0.9)',
              boxShadow: '0 12px 28px rgba(249, 115, 22, 0.1)',
              overflow: 'hidden'
            }}
          >
            <p style={{ margin: 0, padding: '13px 10px', textAlign: 'center', color: '#6b7280' }}>
              Vé còn lại: <strong style={{ color: '#ff4b10', fontSize: 20 }}>{unlimitedSpin ? '∞' : displayedTickets.availableTickets}</strong>
            </p>
            <p
              style={{
                margin: 0,
                padding: '13px 10px',
                textAlign: 'center',
                color: '#6b7280',
                borderLeft: '1px solid #f5ddca'
              }}
            >
              Hạn sử dụng: <strong style={{ color: '#111827' }}>31/07</strong>
            </p>
          </div>
        )}

        <div style={{ marginTop: 16 }}>
          <Button
            onClick={user?.id ? handleSpin : requestUserAndLoadTickets}
            disabled={loading || userLoading || spinning || Boolean(user?.id && displayedTickets.availableTickets <= 0)}
          >
            ◎ {user?.id ? (spinning ? 'Đang quay...' : 'Quay ngay') : 'Cho phép để xem vé quay'}
          </Button>
        </div>

        <div style={{ marginTop: 26 }}>
          <p style={{ margin: '0 0 12px', fontWeight: 900, color: '#111827', fontSize: 21 }}>🎁 Phần thưởng trên vòng quay</p>
          <div
            style={{
              display: 'grid',
              overflow: 'hidden',
              borderRadius: 20,
              border: '1px solid #f4e4d9',
              background: '#fff',
              boxShadow: '0 12px 28px rgba(15, 23, 42, 0.05)'
            }}
          >
            {WHEEL_PRIZES.map((prize) => (
              <div
                key={prize.code}
                className="fwf-prize-row"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '14px 16px',
                  background: '#fff',
                  borderBottom: '1px solid #f2e5dc'
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 12,
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                    background: prize.eligible ? '#fff0df' : '#f3f4f6',
                    color: prize.eligible ? '#ff4b10' : '#7c3aed',
                    fontSize: 22
                  }}
                >
                  {prize.eligible ? '✦' : '🎁'}
                </span>
                <span style={{ flex: 1, fontSize: 15, lineHeight: 1.35, color: '#334155', fontWeight: 650 }}>
                  {prize.name}
                </span>
                <strong style={{ flexShrink: 0, fontSize: 15, color: '#ff4b10' }}>{prize.value}đ</strong>
              </div>
            ))}
          </div>
        </div>

        {result && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 20,
              display: 'grid',
              placeItems: 'center',
              padding: 16,
              background: 'rgba(15, 23, 42, 0.62)'
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="voucher-result-title"
              style={{
                width: 'min(100%, 380px)',
                background: '#ffffff',
                borderRadius: 18,
                padding: 20,
                border: '1px solid #fed7aa',
                boxShadow: '0 24px 60px rgba(15, 23, 42, 0.34)'
              }}
            >
              <p
                id="voucher-result-title"
                style={{ margin: '0 0 8px', color: '#ea580c', fontSize: 20, fontWeight: 900, textAlign: 'center' }}
              >
                Chúc mừng bạn!
              </p>
              <p style={{ margin: '0 0 14px', color: '#334155', textAlign: 'center' }}>
                Bạn đã nhận được voucher {result.rewardName}.
              </p>
              <div
                style={{
                  display: 'grid',
                  gap: 8,
                  borderRadius: 14,
                  padding: 14,
                  background: '#fff7ed',
                  border: '1px dashed #fb923c',
                  textAlign: 'center'
                }}
              >
                <span style={{ color: '#9a3412', fontSize: 13, fontWeight: 700 }}>Mã voucher</span>
                <strong style={{ color: '#0f172a', fontSize: 30, letterSpacing: 0 }}>
                  {getVoucherPin(result.rewardCode)}
                </strong>
                <span style={{ color: '#64748b', fontSize: 12 }}>{result.rewardCode}</span>
                <span style={{ color: '#166534', fontSize: 14, fontWeight: 700 }}>Giá trị: {result.rewardValue}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 16 }}>
                <Button onClick={() => setResult(null)}>Đóng</Button>
                <Link
                  to="/my-vouchers?tab=mine"
                  style={{
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: 12,
                    background: '#ffedd5',
                    color: '#9a3412',
                    fontWeight: 800,
                    textDecoration: 'none'
                  }}
                >
                  Xem voucher
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>

      <AlertDialog message={popupError} onClose={() => setPopupError('')} />
    </main>
  );
}
