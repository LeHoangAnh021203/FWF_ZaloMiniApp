import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from 'components/Button';
import { AlertDialog } from 'components/AlertDialog';
import { VoucherCard } from 'components/VoucherCard';
import { useZaloUser } from 'hooks/useZaloUser';
import { getAdminCustomers, getAvailableVouchers, getMyVouchers, syncFollowStatus, upsertAdminVouchers } from 'services/api';
import type { AdminCustomer, ApiError, Voucher } from 'types';

const ADMIN_USER_IDS = ((import.meta.env.VITE_ADMIN_USER_IDS as string | undefined) ?? '')
  .split(',')
  .map((userId) => userId.trim())
  .filter(Boolean);

const REWARD_OPTIONS = ['DVCT sáng da', 'DVCT săn chắc da', 'DVCT chăm sóc mắt', 'DVCT chăm sóc da tay'];
const DEFAULT_DISCOUNT = '299.000đ';
const DEFAULT_EXPIRED_DATE = '2026-07-31';
const DEFAULT_REMAINING_QUANTITY = 1;
const SYSTEM_FILTERS = [
  { label: 'Tất cả', value: 'all' },
  { label: 'Tồn', value: 'stock' },
  { label: 'Còn hạn', value: 'valid' },
  { label: 'Đã sử dụng', value: 'used' },
  { label: 'Hết hạn', value: 'expired' },
  { label: 'Đã hết voucher', value: 'depleted' }
] as const;
const MY_FILTERS = [
  { label: 'Tất cả', value: 'all' },
  { label: 'Còn hạn', value: 'valid' },
  { label: 'Đã dùng', value: 'used' },
  { label: 'Hết hạn', value: 'expired' }
] as const;
const INPUT_STYLE = {
  width: '100%',
  boxSizing: 'border-box',
  border: '1px solid #fed7aa',
  borderRadius: 10,
  padding: 10,
  font: 'inherit'
} as const;
const VOUCHER_SCROLL_STYLE = {
  display: 'grid',
  gap: 12,
  padding: '2px 0 12px'
} as const;
const MY_VOUCHERS_SYNC_INTERVAL_MS = 15_000;
const VOUCHER_USAGE_NOTES = [
  'Không áp dụng kèm dịch vụ 1 (AQUA PEEL) và các CTKM khác, combo trải nghiệm.',
  'Dịch vụ không có giá trị quy đổi thành tiền mặt.',
  'Không áp dụng lễ, tết.',
  'Áp dụng đi kèm khi sử dụng một dịch vụ chính.'
];

type SystemVoucherFilter = (typeof SYSTEM_FILTERS)[number]['value'];
type MyVoucherFilter = (typeof MY_FILTERS)[number]['value'];
type VoucherPageTab = 'mine' | 'system' | 'admin' | 'customers';
type UploadVoucherGroup = {
  rewardName: string;
  codes: string;
  discount: string;
  remainingQuantity: number;
};
type VoucherPeriod = {
  startedDate: string;
  expiredDate: string;
};

function isAdminUser(zaloUserId?: string) {
  return Boolean(zaloUserId && (ADMIN_USER_IDS.includes('*') || ADMIN_USER_IDS.includes(zaloUserId)));
}

function formatCustomerDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

function parseVoucherCodes(rawCodes: string) {
  return [
    ...new Set(
      rawCodes
        .split(/[\s,;]+/)
        .map((code) => code.trim().toUpperCase())
        .filter(Boolean)
    )
  ];
}

function createUploadGroups() {
  return REWARD_OPTIONS.map((rewardName) => ({
    rewardName,
    codes: '',
    discount: DEFAULT_DISCOUNT,
    remainingQuantity: DEFAULT_REMAINING_QUANTITY
  }));
}

function getDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function createVoucherPeriod(): VoucherPeriod {
  return {
    startedDate: getDateInputValue(new Date()),
    expiredDate: DEFAULT_EXPIRED_DATE
  };
}

function distributeVoucherCodes(codes: string[], currentGroups: UploadVoucherGroup[]) {
  const nextGroups = currentGroups.map((group) => ({ ...group, codes: '' }));

  codes.forEach((code, index) => {
    const groupIndex = index % nextGroups.length;
    nextGroups[groupIndex].codes = [nextGroups[groupIndex].codes, code].filter(Boolean).join('\n');
  });

  return nextGroups;
}

function countCodes(rawCodes: string) {
  return parseVoucherCodes(rawCodes).length;
}

function findDuplicateCodes(codes: string[]) {
  const seenCodes = new Set<string>();
  const duplicateCodes = new Set<string>();

  codes.forEach((code) => {
    if (seenCodes.has(code)) {
      duplicateCodes.add(code);
    } else {
      seenCodes.add(code);
    }
  });

  return [...duplicateCodes];
}

function isExpiredVoucher(voucher: Voucher) {
  const expiryDate = new Date(voucher.expiredDate);

  if (Number.isNaN(expiryDate.getTime())) {
    return false;
  }

  return expiryDate.getTime() < Date.now() || voucher.status === 'EXPIRED';
}

function isUpcomingVoucher(voucher: Voucher) {
  if (!voucher.startedDate) {
    return false;
  }

  const startedDate = new Date(voucher.startedDate);

  if (Number.isNaN(startedDate.getTime())) {
    return false;
  }

  return startedDate.getTime() > Date.now();
}

function isUsedVoucher(voucher: Voucher) {
  return voucher.status === 'USED';
}

function isDepletedVoucher(voucher: Voucher) {
  return voucher.remainingQuantity === 0 && !isUsedVoucher(voucher);
}

function isStockVoucher(voucher: Voucher) {
  return !isUsedVoucher(voucher) && !isDepletedVoucher(voucher);
}

function filterSystemVouchers(vouchers: Voucher[], filter: SystemVoucherFilter) {
  switch (filter) {
    case 'stock':
      return vouchers.filter(isStockVoucher);
    case 'valid':
      return vouchers.filter(
        (voucher) => !isUsedVoucher(voucher) && !isDepletedVoucher(voucher) && !isExpiredVoucher(voucher) && !isUpcomingVoucher(voucher)
      );
    case 'used':
      return vouchers.filter(isUsedVoucher);
    case 'expired':
      return vouchers.filter(isExpiredVoucher);
    case 'depleted':
      return vouchers.filter(isDepletedVoucher);
    default:
      return vouchers.filter((voucher) => !isUsedVoucher(voucher));
  }
}

function getSystemFilterCount(vouchers: Voucher[], filter: SystemVoucherFilter) {
  return filterSystemVouchers(vouchers, filter).length;
}

function isUsableVoucher(voucher: Voucher) {
  return voucher.status === 'ACTIVE' && !isExpiredVoucher(voucher) && !isUpcomingVoucher(voucher) && !isDepletedVoucher(voucher);
}

function filterMyVouchers(vouchers: Voucher[], filter: MyVoucherFilter) {
  switch (filter) {
    case 'valid':
      return vouchers.filter(isUsableVoucher);
    case 'used':
      return vouchers.filter(isUsedVoucher);
    case 'expired':
      return vouchers.filter(isExpiredVoucher);
    default:
      return vouchers.filter((voucher) => !isUsedVoucher(voucher));
  }
}

function getMyFilterCount(vouchers: Voucher[], filter: MyVoucherFilter) {
  return filterMyVouchers(vouchers, filter).length;
}

function extractVoucherCodesFromRows(rows: unknown[][]) {
  if (rows.length === 0) {
    return [];
  }

  const headerRow = rows[0].map((cell) => String(cell ?? '').trim().toLowerCase());
  const voucherColumnIndex = headerRow.findIndex((header) =>
    ['code', 'voucher', 'voucher_code', 'ma', 'mã', 'mã voucher', 'ma voucher'].includes(header)
  );
  const sourceCells =
    voucherColumnIndex >= 0
      ? rows.slice(1).map((row) => row[voucherColumnIndex])
      : rows.flatMap((row) => row);

  return [
    ...new Set(
      sourceCells
        .map((cell) => String(cell ?? '').trim().toUpperCase())
        .filter((code) => /^[A-Z0-9]{4,24}$/.test(code))
    )
  ];
}

function VoucherUsageNotes() {
  return (
    <div
      style={{
        display: 'grid',
        gap: 8,
        border: '1px solid #fed7aa',
        borderRadius: 22,
        padding: 16,
        background:
          'radial-gradient(circle at 86% 68%, rgba(251, 191, 36, 0.22), transparent 22%), linear-gradient(135deg, #fff7ed, #fffdf8)',
        color: '#334155'
      }}
    >
      <strong style={{ color: '#9a3412', fontSize: 16 }}>ⓘ Lưu ý khi sử dụng voucher</strong>
      <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 7 }}>
        {VOUCHER_USAGE_NOTES.map((note) => (
          <li key={note} style={{ fontSize: 13, lineHeight: 1.45 }}>
            {note}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MyVouchersPage() {
  const navigate = useNavigate();
  const { user, loading: userLoading, refreshUser } = useZaloUser();
  const isAdmin = isAdminUser(user?.id);
  const [activeTab, setActiveTab] = useState<VoucherPageTab>('mine');
  const [systemVouchers, setSystemVouchers] = useState<Voucher[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [systemFilter, setSystemFilter] = useState<SystemVoucherFilter>('all');
  const [myFilter, setMyFilter] = useState<MyVoucherFilter>('all');
  const [showUsageGuide, setShowUsageGuide] = useState(false);
  const [myVouchers, setMyVouchers] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [popupError, setPopupError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [voucherCodes, setVoucherCodes] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [voucherPeriod, setVoucherPeriod] = useState<VoucherPeriod>(() => createVoucherPeriod());
  const [uploadGroups, setUploadGroups] = useState<UploadVoucherGroup[]>(() => createUploadGroups());

  const loadVouchers = async () => {
    setLoading(true);
    setError('');

    try {
      if (isAdmin) {
        const [systemData, customerData] = await Promise.all([
          getAvailableVouchers(),
          user?.id ? getAdminCustomers(user.id) : Promise.resolve([])
        ]);
        setSystemVouchers(systemData);
        setCustomers(customerData);
      } else {
        setSystemVouchers([]);
        setCustomers([]);
      }

      if (user?.id) {
        const myData = await getMyVouchers(user.id);
        setMyVouchers(myData);
      } else {
        setMyVouchers([]);
      }
    } catch (err) {
      const typedError = err as ApiError;
      const message = typedError.message || 'Không thể tải danh sách voucher của tôi.';
      setError(message);
      setPopupError(message);
    } finally {
      setLoading(false);
    }
  };

  const refreshMyVouchersSilently = async () => {
    if (!user?.id) {
      return;
    }

    try {
      const myData = await getMyVouchers(user.id);
      setMyVouchers(myData);
    } catch {
      // Silent sync should not interrupt the customer while they are viewing vouchers.
    }
  };

  useEffect(() => {
    if (!userLoading) {
      void loadVouchers();
    }
  }, [isAdmin, userLoading, user?.id]);

  useEffect(() => {
    if (!isAdmin && activeTab !== 'mine') {
      setActiveTab('mine');
    }
  }, [activeTab, isAdmin]);

  useEffect(() => {
    if (!user?.id || typeof user.followedOA !== 'boolean') {
      return;
    }

    void syncFollowStatus({
      zaloUserId: user.id,
      idByOA: user.idByOA ?? user.id,
      name: user.name,
      avatar: user.avatar,
      followedOA: user.followedOA,
      source: 'MY_VOUCHERS_PAGE'
    }).catch(() => {
      // Follow status sync should not block voucher management.
    });
  }, [user?.avatar, user?.followedOA, user?.id, user?.idByOA, user?.name]);

  useEffect(() => {
    if (userLoading || activeTab !== 'mine' || !user?.id) {
      return;
    }

    let syncing = false;
    const sync = async () => {
      if (syncing) {
        return;
      }

      syncing = true;
      await refreshMyVouchersSilently();
      syncing = false;
    };
    const intervalId = window.setInterval(() => {
      void sync();
    }, MY_VOUCHERS_SYNC_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [activeTab, userLoading, user?.id]);

  const requestUserForMyVouchers = async () => {
    setLoading(true);
    setError('');
    const latestUser = await refreshUser({ requestPermission: true });

    if (!latestUser?.id) {
      const message = 'Bạn cần cho phép thông tin Zalo để xem voucher của tôi.';
      setError(message);
      setPopupError(message);
    }

    setLoading(false);
  };

  const updateVoucherCodes = (rawCodes: string) => {
    const codes = parseVoucherCodes(rawCodes);

    setVoucherCodes(rawCodes);
    setUploadGroups((currentGroups) => distributeVoucherCodes(codes, currentGroups));
  };

  const updateUploadGroup = (index: number, changes: Partial<UploadVoucherGroup>) => {
    setUploadGroups((currentGroups) =>
      currentGroups.map((group, groupIndex) => (groupIndex === index ? { ...group, ...changes } : group))
    );
  };

  const updateVoucherPeriod = (changes: Partial<VoucherPeriod>) => {
    setVoucherPeriod((currentPeriod) => ({ ...currentPeriod, ...changes }));
  };

  const handleUploadVouchers = async () => {
    if (!user?.id) {
      const message = 'Bạn cần cho phép thông tin Zalo để cập nhật voucher.';
      setPopupError(message);
      return;
    }

    const items = uploadGroups
      .map((group) => ({
        codes: parseVoucherCodes(group.codes),
        rewardName: group.rewardName,
        discount: group.discount,
        startedDate: voucherPeriod.startedDate,
        expiredDate: voucherPeriod.expiredDate,
        remainingQuantity: DEFAULT_REMAINING_QUANTITY
      }))
      .filter((group) => group.codes.length > 0);
    const uploadedCodes = items.flatMap((item) => item.codes);
    const codes = [...new Set(uploadedCodes)];
    const duplicateInUploadCodes = findDuplicateCodes(uploadedCodes);
    const existingCodeSet = new Set(systemVouchers.map((voucher) => voucher.code.toUpperCase()));
    const duplicateExistingCodes = codes.filter((code) => existingCodeSet.has(code));

    if (codes.length === 0) {
      setPopupError('Vui lòng nhập ít nhất 1 mã voucher.');
      return;
    }

    if (!voucherPeriod.startedDate || !voucherPeriod.expiredDate) {
      setPopupError('Vui lòng chọn ngày bắt đầu và ngày kết thúc sử dụng voucher.');
      return;
    }

    if (new Date(voucherPeriod.startedDate).getTime() > new Date(voucherPeriod.expiredDate).getTime()) {
      setPopupError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
      return;
    }

    if (duplicateInUploadCodes.length > 0) {
      setPopupError(`Có mã bị lặp trong file upload: ${duplicateInUploadCodes.join(', ')}.`);
      return;
    }

    if (duplicateExistingCodes.length > 0) {
      setPopupError(`Các mã này đã tồn tại trong hệ thống: ${duplicateExistingCodes.join(', ')}.`);
      return;
    }

    setLoading(true);
    setError('');
    setPopupError('');
    setSuccessMessage('');

    try {
      const result = await upsertAdminVouchers(user.id, {
        startedDate: voucherPeriod.startedDate,
        expiredDate: voucherPeriod.expiredDate,
        items
      });
      setSuccessMessage(result.message ?? `Đã cập nhật ${result.upserted} voucher.`);
      setVoucherCodes('');
      setVoucherPeriod(createVoucherPeriod());
      setUploadGroups(createUploadGroups());
      if (isAdmin) {
        const systemData = await getAvailableVouchers();
        setSystemVouchers(systemData);
      }
    } catch (err) {
      const typedError = err as ApiError;
      const message = typedError.message || 'Không thể cập nhật voucher.';
      setError(message);
      setPopupError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleVoucherFileChange = async (file?: File) => {
    if (!file) {
      return;
    }

    setPopupError('');
    setSuccessMessage('');
    setUploadedFileName(file.name);

    try {
      const data = await file.arrayBuffer();
      const XLSX = await import('xlsx');
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];

      if (!firstSheetName) {
        setPopupError('File không có sheet dữ liệu.');
        return;
      }

      const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[firstSheetName], {
        header: 1,
        blankrows: false,
        raw: false
      });
      const codes = extractVoucherCodesFromRows(rows);

      if (codes.length === 0) {
        setPopupError('Không tìm thấy mã voucher hợp lệ trong file.');
        return;
      }

      updateVoucherCodes(codes.join('\n'));
      setSuccessMessage(`Đã đọc ${codes.length} mã từ file ${file.name}.`);
    } catch {
      setPopupError('Không thể đọc file Excel. Vui lòng kiểm tra định dạng file.');
    }
  };

  const displayedSystemVouchers = filterSystemVouchers(systemVouchers, systemFilter);
  const displayedMyVouchers = filterMyVouchers(myVouchers, myFilter);
  const newCustomerCount = customers.length;
  const usableVoucherCount = myVouchers.filter(isUsableVoucher).length;
  const uploadCodes = uploadGroups.flatMap((group) => parseVoucherCodes(group.codes));
  const duplicateInUploadCodes = findDuplicateCodes(uploadCodes);
  const existingCodeSet = new Set(systemVouchers.map((voucher) => voucher.code.toUpperCase()));
  const duplicateExistingCodes = [...new Set(uploadCodes)].filter((code) => existingCodeSet.has(code));

  return (
    <main
      className="fwf-vouchers-page"
      style={{
        maxWidth: 480,
        width: '100%',
        boxSizing: 'border-box',
        margin: '0 auto',
        padding: '22px 18px 24px',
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

          .fwf-voucher-top-nav {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 6px;
            margin: 18px 0 16px;
            padding: 4px;
            border: 1px solid #fee3cd;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.9);
            box-shadow: 0 8px 22px rgba(234, 88, 12, 0.08);
          }

          .fwf-admin-tabs {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 8px;
          }

          .fwf-voucher-top-nav.fwf-voucher-top-nav-admin {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }

          .fwf-admin-tabs button {
            min-height: 54px;
            border: 0;
            border-radius: 16px;
            padding: 10px 12px;
            font-weight: 850;
            line-height: 1.15;
          }

          .fwf-voucher-summary {
            display: grid;
            grid-template-columns: 64px minmax(0, 1fr) auto;
            align-items: center;
            gap: 14px;
            border: 1px solid #ffe4d0;
            border-radius: 24px;
            padding: 16px;
            background:
              radial-gradient(circle at 92% 20%, rgba(255, 107, 18, 0.1), transparent 22%),
              linear-gradient(135deg, #fffaf5, #fff0e6);
            box-shadow: 0 16px 34px rgba(249, 115, 22, 0.08);
          }

          .fwf-voucher-summary-icon {
            width: 62px;
            height: 62px;
            border-radius: 50%;
            display: grid;
            place-items: center;
            background: #fff1bf;
            color: #ff4b10;
            font-size: 34px;
            font-weight: 950;
          }

          .fwf-voucher-guide-button {
            justify-self: end;
            min-height: 42px;
            border: 1px solid #fb6b26;
            border-radius: 999px;
            padding: 0 14px;
            background: #fff;
            color: #f0440a;
            font-weight: 900;
            white-space: nowrap;
          }

          .fwf-voucher-top-nav button,
          .fwf-voucher-filter button {
            border: 0;
            white-space: nowrap;
            font-weight: 900;
          }

          .fwf-voucher-top-nav button {
            min-width: 0;
            border-radius: 999px;
            padding: 12px 8px;
            background: transparent;
            color: #253044;
            font-size: 14px;
            min-height: 42px;
            overflow: hidden;
          }

          .fwf-voucher-nav-label {
            display: block;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .fwf-voucher-top-nav button[aria-current="page"] {
            background: linear-gradient(180deg, #ff6816, #f0440a);
            color: #fff;
            box-shadow: 0 10px 22px rgba(240, 68, 10, 0.16);
          }

          .fwf-voucher-filter {
            display: grid;
            grid-template-columns: repeat(4, max-content);
            gap: 8px;
            overflow-x: auto;
            padding: 2px 0 10px;
            scrollbar-width: none;
          }

          .fwf-voucher-filter::-webkit-scrollbar {
            display: none;
          }

          @media (max-width: 430px) {
            .fwf-vouchers-page {
              padding: 20px 16px 22px !important;
            }

            .fwf-voucher-title {
              font-size: 34px !important;
            }

            .fwf-voucher-top-nav button {
              font-size: 12px !important;
              min-height: 40px !important;
              padding: 0 3px !important;
            }

            .fwf-admin-tabs {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
              gap: 6px !important;
            }

            .fwf-admin-tabs button {
              min-height: 58px !important;
              padding: 8px 7px !important;
              font-size: 12px !important;
            }

            .fwf-voucher-summary {
              grid-template-columns: 54px minmax(0, 1fr) !important;
              gap: 12px !important;
              padding: 14px !important;
            }

            .fwf-voucher-summary-icon {
              width: 52px !important;
              height: 52px !important;
              font-size: 28px !important;
            }

            .fwf-voucher-guide-button {
              grid-column: 2 !important;
              justify-self: start !important;
              margin-top: 2px !important;
              min-height: 38px !important;
              padding: 0 12px !important;
              font-size: 13px !important;
            }

            .fwf-voucher-filter {
              gap: 6px !important;
            }

            .fwf-voucher-filter button {
              padding: 10px 12px !important;
              font-size: 12px !important;
            }
          }
        `}
      </style>

      <header
        style={{
          position: 'relative',
          display: 'grid',
          gridTemplateColumns: '1fr 128px',
          gap: 10,
          alignItems: 'center',
          minHeight: 122,
          marginBottom: 4
        }}
      >
        <div>
          <h1 className="fwf-voucher-title" style={{ margin: 0, fontSize: 38, lineHeight: 1.08, letterSpacing: 0 }}>
            Voucher của tôi
          </h1>
          <p style={{ margin: '14px 0 0', color: '#4b5563', fontSize: 16, lineHeight: 1.38 }}>
            Xin chào, <strong style={{ color: '#111827' }}>{user?.name || 'bạn'}</strong> <span aria-hidden="true">👋</span>
            <br />
            Quản lý và sử dụng voucher tại đây
          </p>
        </div>
        <div
          aria-hidden="true"
          style={{
            position: 'relative',
            height: 122,
            overflow: 'hidden'
          }}
        >
          <img
            src="/img/Cao.png"
            alt=""
            style={{
              position: 'absolute',
              right: -28,
              bottom: -18,
              width: 156,
              filter: 'drop-shadow(0 12px 16px rgba(249, 115, 22, 0.22))'
            }}
          />
        </div>
      </header>

      <nav className={`fwf-voucher-top-nav${isAdmin ? ' fwf-voucher-top-nav-admin' : ''}`} aria-label="Điều hướng">
        <button type="button" onClick={() => navigate('/')}>
          <span className="fwf-voucher-nav-label">⌂ Trang chủ</span>
        </button>
        <button type="button" onClick={() => navigate('/lucky-wheel')}>
          <span className="fwf-voucher-nav-label">◎ Vòng quay</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('mine')}
          aria-current={activeTab !== 'customers' ? 'page' : undefined}
        >
          <span className="fwf-voucher-nav-label">▣ Voucher</span>
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('customers')}
            aria-current={activeTab === 'customers' ? 'page' : undefined}
          >
            <span className="fwf-voucher-nav-label">◌ Khách hàng</span>
          </button>
        )}
      </nav>

      <section style={{ marginTop: 16, display: 'grid', gap: 10 }}>
        {isAdmin && (
          <div
            className="fwf-admin-tabs"
          >
            <button
              type="button"
              onClick={() => setActiveTab('mine')}
              style={{
                background: activeTab === 'mine' ? '#ea580c' : '#ffedd5',
                color: activeTab === 'mine' ? '#fff' : '#9a3412',
              }}
            >
              Voucher của tôi
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('system')}
              style={{
                background: activeTab === 'system' ? '#ea580c' : '#ffedd5',
                color: activeTab === 'system' ? '#fff' : '#9a3412',
              }}
            >
              Voucher trong hệ thống
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              style={{
                background: activeTab === 'admin' ? '#ea580c' : '#ffedd5',
                color: activeTab === 'admin' ? '#fff' : '#9a3412',
              }}
            >
              Upload voucher
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('customers')}
              style={{
                background: activeTab === 'customers' ? '#ea580c' : '#ffedd5',
                color: activeTab === 'customers' ? '#fff' : '#9a3412',
              }}
            >
              Khách hàng ({newCustomerCount})
            </button>
          </div>
        )}

        {activeTab === 'mine' && (
          <section
            className="fwf-voucher-summary"
          >
            <div
              className="fwf-voucher-summary-icon"
            >
              %
            </div>
            <div>
              <p style={{ margin: 0, color: '#334155', fontSize: 16, fontWeight: 800 }}>Voucher khả dụng</p>
              <strong style={{ display: 'block', marginTop: 4, color: '#ff4b10', fontSize: 38, lineHeight: 1 }}>
                {String(usableVoucherCount).padStart(2, '0')}
              </strong>
              <p style={{ margin: '2px 0 0', color: '#6b7280' }}>voucher có thể dùng ngay</p>
            </div>
            <button
              type="button"
              onClick={() => setShowUsageGuide((current) => !current)}
              className="fwf-voucher-guide-button"
            >
              ▤ {showUsageGuide ? 'Ẩn hướng dẫn' : 'Xem cách sử dụng'}
            </button>
          </section>
        )}

        {activeTab === 'mine' && showUsageGuide && <VoucherUsageNotes />}

        {(loading || userLoading) && <p>Đang tải voucher...</p>}
        {!loading && error && (
          <>
            <Button onClick={() => void loadVouchers()} fullWidth={false}>
              Thử lại
            </Button>
          </>
        )}
        {!loading && !error && activeTab === 'mine' && !user?.id && (
          <Button onClick={() => void requestUserForMyVouchers()} fullWidth={false}>
            Cho phép để xem voucher của tôi
          </Button>
        )}
        {!loading && !error && activeTab === 'mine' && user?.id && myVouchers.length === 0 && (
          <>
            <p>Bạn chưa có voucher nào.</p>
          </>
        )}
        {!loading && !error && activeTab === 'mine' && user?.id && myVouchers.length > 0 && (
          <div className="fwf-voucher-filter">
            {MY_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setMyFilter(filter.value)}
                style={{
                  minWidth: 92,
                  borderRadius: 999,
                  padding: '11px 14px',
                  background: myFilter === filter.value ? 'linear-gradient(180deg, #ff6816, #f0440a)' : '#fff3e7',
                  color: myFilter === filter.value ? '#fff' : '#7c2d12',
                  fontSize: 14,
                  boxShadow: myFilter === filter.value ? '0 10px 22px rgba(240, 68, 10, 0.16)' : 'none'
                }}
              >
                {filter.label} ({getMyFilterCount(myVouchers, filter.value)})
              </button>
            ))}
          </div>
        )}
        {!loading && !error && activeTab === 'system' && isAdmin && systemVouchers.length === 0 && (
          <p>Hệ thống chưa có voucher nào.</p>
        )}
        {!loading && !error && activeTab === 'system' && isAdmin && !user?.id && (
          <Button onClick={() => void requestUserForMyVouchers()} fullWidth={false}>
            Cho phép để kiểm tra quyền quản trị
          </Button>
        )}
        {!loading && !error && activeTab === 'system' && isAdmin && systemVouchers.length > 0 && (
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
            {SYSTEM_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setSystemFilter(filter.value)}
                style={{
                  flex: '0 0 auto',
                  border: 0,
                  borderRadius: 999,
                  padding: '8px 12px',
                  background: systemFilter === filter.value ? '#ea580c' : '#ffedd5',
                  color: systemFilter === filter.value ? '#fff' : '#9a3412',
                  fontWeight: 800,
                  fontSize: 13,
                  whiteSpace: 'nowrap'
                }}
              >
                {filter.label} ({getSystemFilterCount(systemVouchers, filter.value)})
              </button>
            ))}
          </div>
        )}
        {!loading &&
          !error &&
          activeTab === 'system' &&
          isAdmin &&
          systemVouchers.length > 0 &&
          displayedSystemVouchers.length === 0 && <p>Không có voucher trong bộ lọc này.</p>}
        {!loading && !error && activeTab === 'admin' && isAdmin && (
          <div
            style={{
              display: 'grid',
              gap: 12,
              background: '#fff',
              border: '1px solid #fed7aa',
              borderRadius: 14,
              padding: 14
            }}
          >
            <div style={{ display: 'grid', gap: 8 }}>
              <strong style={{ color: '#334155' }}>Upload mã voucher</strong>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(event) => void handleVoucherFileChange(event.target.files?.[0])}
                style={INPUT_STYLE}
              />
              {uploadedFileName && (
                <span style={{ color: '#64748b', fontSize: 13, fontWeight: 500 }}>
                  File đã chọn: {uploadedFileName}
                </span>
              )}
              <textarea
                value={voucherCodes}
                onChange={(event) => updateVoucherCodes(event.target.value)}
                placeholder="Z5AN&#10;5RKO&#10;LYJ2"
                rows={4}
                style={INPUT_STYLE}
              />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span
                  style={{
                    borderRadius: 999,
                    padding: '5px 10px',
                    background: '#ffedd5',
                    color: '#9a3412',
                    fontSize: 13,
                    fontWeight: 800
                  }}
                >
                  Tổng {parseVoucherCodes(voucherCodes).length} mã
                </span>
                <span style={{ color: '#64748b', fontSize: 13, fontWeight: 600 }}>
                  Tự chia đều vào các phần quà bên dưới
                </span>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 10,
                  border: '1px solid #fed7aa',
                  borderRadius: 12,
                  padding: 12,
                  background: '#fff7ed'
                }}
              >
                <label style={{ display: 'grid', gap: 5, color: '#334155', fontSize: 13, fontWeight: 700 }}>
                  Bắt đầu sử dụng
                  <input
                    type="date"
                    value={voucherPeriod.startedDate}
                    onChange={(event) => updateVoucherPeriod({ startedDate: event.target.value })}
                    style={{ ...INPUT_STYLE, background: '#fff' }}
                  />
                </label>
                <label style={{ display: 'grid', gap: 5, color: '#334155', fontSize: 13, fontWeight: 700 }}>
                  Kết thúc sử dụng
                  <input
                    type="date"
                    value={voucherPeriod.expiredDate}
                    onChange={(event) => updateVoucherPeriod({ expiredDate: event.target.value })}
                    style={{ ...INPUT_STYLE, background: '#fff' }}
                  />
                </label>
              </div>
              {duplicateExistingCodes.length > 0 && (
                <div
                  style={{
                    border: '1px solid #fecaca',
                    borderRadius: 10,
                    padding: 10,
                    background: '#fef2f2',
                    color: '#991b1b',
                    fontSize: 13,
                    fontWeight: 700
                  }}
                >
                  Mã đã tồn tại trong hệ thống: {duplicateExistingCodes.join(', ')}
                </div>
              )}
              {duplicateInUploadCodes.length > 0 && (
                <div
                  style={{
                    border: '1px solid #fed7aa',
                    borderRadius: 10,
                    padding: 10,
                    background: '#fff7ed',
                    color: '#9a3412',
                    fontSize: 13,
                    fontWeight: 700
                  }}
                >
                  Mã bị lặp trong danh sách mới: {duplicateInUploadCodes.join(', ')}
                </div>
              )}
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              <strong style={{ color: '#334155' }}>Phân bổ & chỉnh nhanh</strong>
              {uploadGroups.map((group, index) => (
                <div
                  key={`${group.rewardName}-${index}`}
                  style={{
                    display: 'grid',
                    gap: 10,
                    border: '1px solid #fed7aa',
                    borderRadius: 12,
                    padding: 12,
                    background: '#fff7ed'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ color: '#9a3412' }}>{group.rewardName}</strong>
                    <span
                      style={{
                        borderRadius: 999,
                        padding: '4px 8px',
                        background: '#fed7aa',
                        color: '#9a3412',
                        fontWeight: 800,
                        fontSize: 12
                      }}
                    >
                      {countCodes(group.codes)} mã được phân
                    </span>
                  </div>
                  <div style={{ display: 'grid', gap: 8 }}>
                    <label style={{ display: 'grid', gap: 5, color: '#334155', fontSize: 13, fontWeight: 700 }}>
                      Giá trị
                      <input
                        value={group.discount}
                        onChange={(event) => updateUploadGroup(index, { discount: event.target.value })}
                        style={INPUT_STYLE}
                      />
                    </label>
                  </div>
                  <details>
                    <summary style={{ color: '#ea580c', cursor: 'pointer', fontWeight: 800 }}>
                      Sửa mã của nhóm
                    </summary>
                    <textarea
                      value={group.codes}
                      onChange={(event) => updateUploadGroup(index, { codes: event.target.value })}
                      rows={3}
                      style={{ ...INPUT_STYLE, marginTop: 8, background: '#fff' }}
                    />
                  </details>
                </div>
              ))}
            </div>
            <Button onClick={() => void handleUploadVouchers()} disabled={loading}>
              {loading ? 'Đang cập nhật...' : 'Cập nhật voucher'}
            </Button>
            {successMessage && <p style={{ margin: 0, color: '#166534', fontWeight: 700 }}>{successMessage}</p>}
          </div>
        )}
        {!loading && !error && activeTab === 'customers' && isAdmin && customers.length === 0 && (
          <p>Chưa có khách hàng mới nào.</p>
        )}
        {!loading && !error && activeTab === 'customers' && isAdmin && customers.length > 0 && (
          <div style={{ display: 'grid', gap: 10 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                border: '1px solid #fed7aa',
                borderRadius: 16,
                padding: 12,
                background: '#fff7ed'
              }}
            >
              <div>
                <strong style={{ display: 'block', color: '#9a3412', fontSize: 16 }}>Khách hàng mới</strong>
                <span style={{ color: '#64748b', fontSize: 13, fontWeight: 650 }}>
                  Sắp xếp theo thời gian ghi nhận mới nhất
                </span>
              </div>
              <strong style={{ color: '#ff4b10', fontSize: 28, lineHeight: 1 }}>{newCustomerCount}</strong>
            </div>
            {customers.map((customer) => (
              <article
                key={customer.zaloUserId}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '54px minmax(0, 1fr)',
                  gap: 12,
                  alignItems: 'center',
                  border: '1px solid #f4e7dc',
                  borderRadius: 16,
                  padding: 12,
                  background: '#fff',
                  boxShadow: '0 10px 22px rgba(15, 23, 42, 0.04)'
                }}
              >
                {customer.avatar ? (
                  <img
                    src={customer.avatar}
                    alt={customer.name}
                    width={54}
                    height={54}
                    style={{ borderRadius: '50%', objectFit: 'cover' }}
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    style={{ width: 54, height: 54, borderRadius: '50%', background: '#ffe3cf' }}
                  />
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <strong
                      style={{
                        display: 'block',
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontSize: 16
                      }}
                    >
                      {customer.name || 'Khách hàng Zalo'}
                    </strong>
                    {customer.followedOA && (
                      <span
                        style={{
                          flex: '0 0 auto',
                          borderRadius: 999,
                          padding: '3px 8px',
                          background: '#dcfce7',
                          color: '#166534',
                          fontSize: 11,
                          fontWeight: 850
                        }}
                      >
                        Đã quan tâm
                      </span>
                    )}
                  </div>
                  <p
                    style={{
                      margin: '6px 0 0',
                      color: '#475569',
                      fontSize: 13,
                      fontWeight: 650,
                      wordBreak: 'break-all'
                    }}
                  >
                    Zalo ID: {customer.zaloUserId || 'Chưa có'}
                  </p>
                  <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 13, wordBreak: 'break-all' }}>
                    ID theo OA: {customer.idByOA || 'Chưa có'}
                  </p>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                    <span
                      style={{
                        borderRadius: 999,
                        padding: '4px 8px',
                        background: '#ecfeff',
                        color: '#155e75',
                        fontSize: 12,
                        fontWeight: 850
                      }}
                    >
                      Quan tâm: {customer.followCount}
                    </span>
                    <span
                      style={{
                        borderRadius: 999,
                        padding: '4px 8px',
                        background: '#fff7ed',
                        color: '#9a3412',
                        fontSize: 12,
                        fontWeight: 850
                      }}
                    >
                      Hủy: {customer.unfollowCount}
                    </span>
                  </div>
                  {customer.lastFollowedAt && (
                    <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: 12 }}>
                      Quan tâm gần nhất: {formatCustomerDate(customer.lastFollowedAt)}
                    </p>
                  )}
                  {customer.lastUnfollowedAt && (
                    <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 12 }}>
                      Hủy gần nhất: {formatCustomerDate(customer.lastUnfollowedAt)}
                    </p>
                  )}
                  <p style={{ margin: '4px 0 0', color: '#94a3b8', fontSize: 12 }}>
                    Ghi nhận: {formatCustomerDate(customer.createdAt)}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
        {!loading && activeTab === 'mine' && myVouchers.length > 0 && displayedMyVouchers.length === 0 && (
          <p>Không có voucher trong bộ lọc này.</p>
        )}
        {!loading && activeTab === 'mine' && displayedMyVouchers.length > 0 && (
          <div style={VOUCHER_SCROLL_STYLE}>
            {displayedMyVouchers.map((voucher) => (
              <VoucherCard key={voucher.id || voucher.code} voucher={voucher} />
            ))}
          </div>
        )}
        {!loading && activeTab === 'system' && isAdmin && displayedSystemVouchers.length > 0 && (
          <div style={VOUCHER_SCROLL_STYLE}>
            {displayedSystemVouchers.map((voucher) => (
              <VoucherCard key={voucher.id || voucher.code} voucher={voucher} />
            ))}
          </div>
        )}
      </section>
      <AlertDialog message={popupError} onClose={() => setPopupError('')} />
    </main>
  );
}
