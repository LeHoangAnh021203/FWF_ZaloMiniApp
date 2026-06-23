import { Link, useLocation } from 'react-router-dom';

const tabs = [
  { to: '/', label: 'Trang chủ' },
  { to: '/lucky-wheel', label: 'Vòng quay' },
  { to: '/my-vouchers', label: 'Voucher' }
];

export function NavTabs() {
  const location = useLocation();

  return (
    <nav style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
      {tabs.map((tab) => {
        const isActive = location.pathname === tab.to;
        return (
          <Link
            key={tab.to}
            to={tab.to}
            style={{
              textDecoration: 'none',
              padding: '8px clamp(10px, 3vw, 12px)',
              borderRadius: 999,
              fontSize: 'clamp(13px, 3.4vw, 14px)',
              fontWeight: 700,
              color: isActive ? '#fff' : '#c2410c',
              background: isActive ? '#ea580c' : '#ffedd5'
            }}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
