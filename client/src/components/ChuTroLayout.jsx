import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  FileText,
  Gauge,
  Globe,
  House,
  LogOut,
  Menu,
  Megaphone,
  MessageSquareText,
  ReceiptText,
  Settings2,
  Star,
  UserRound,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/useAuth.js';
import api from '../services/api.js';

const groups = [
  {
    label: 'Không gian',
    links: [
      { to: '/thong-ke', label: 'Tổng quan', icon: Gauge },
      { to: '/day-tro', label: 'Dãy trọ', icon: Building2 },
      { to: '/phong-tro', label: 'Phòng trọ', icon: House },
      { to: '/nguoi-thue', label: 'Người thuê', icon: Users },
      { to: '/hop-dong', label: 'Hợp đồng', icon: FileText },
      { to: '/tin-dang', label: 'Tin đăng phòng', icon: Megaphone },
    ],
  },
  {
    label: 'Thu chi',
    links: [
      { to: '/dien-nuoc', label: 'Điện nước', icon: Gauge },
      { to: '/hoa-don', label: 'Hóa đơn', icon: ReceiptText },
      { to: '/dich-vu', label: 'Dịch vụ & đơn giá', icon: Settings2 },
    ],
  },
  {
    label: 'Kết nối',
    links: [
      { to: '/lich-xem', label: 'Lịch xem phòng', icon: CalendarDays },
      { to: '/sua-chua', label: 'Sửa chữa', icon: Wrench },
      { to: '/bang-tin', label: 'Bảng tin & sự kiện', icon: MessageSquareText },
      { to: '/danh-gia-phong', label: 'Đánh giá phòng', icon: Star },
    ],
  },
];

const titles = {
  '/thong-ke': 'Tổng quan',
  '/day-tro': 'Dãy trọ',
  '/phong-tro': 'Phòng trọ',
  '/nguoi-thue': 'Người thuê',
  '/hop-dong': 'Hợp đồng',
  '/tin-dang': 'Tin đăng phòng',
  '/dien-nuoc': 'Điện nước',
  '/hoa-don': 'Hóa đơn',
  '/dich-vu': 'Dịch vụ & đơn giá',
  '/lich-xem': 'Lịch xem phòng',
  '/sua-chua': 'Sửa chữa',
  '/bang-tin': 'Bảng tin & sự kiện',
  '/danh-gia-phong': 'Đánh giá phòng',
  '/thong-bao': 'Thông báo',
};

const roleLabels = { CHU_TRO: 'Chủ trọ', KHACH_THUE: 'Khách thuê', QUAN_TRI: 'Quản trị viên' };
const accountStatusLabels = {
  HOAT_DONG: 'Đang hoạt động',
  NGUNG_HOAT_DONG: 'Ngừng hoạt động',
  BI_KHOA: 'Đã khóa',
};

function tenHienThi(user, authStatus) {
  if (user) return user.hoTen || user.ten || user.name || user.email || 'Tài khoản';
  if (authStatus === 'loading') return 'Đang tải tài khoản…';
  if (authStatus === 'unavailable') return 'Chưa đồng bộ tài khoản';
  return 'Chưa đăng nhập';
}

function chuCaiDaiDien(name) {
  return Array.from(String(name || '').trim())[0]?.toLocaleUpperCase('vi-VN') || '?';
}

function moTaTaiKhoan(user, authStatus) {
  if (!user) {
    if (authStatus === 'loading') return 'Đang đồng bộ hồ sơ';
    if (authStatus === 'unavailable') return 'Chưa kết nối API tài khoản';
    return 'Đăng nhập để đồng bộ hồ sơ';
  }

  const role = roleLabels[user.vaiTro] || user.vaiTro;
  const status =
    accountStatusLabels[user.trangThai] ||
    (user.trangThai ? String(user.trangThai).replaceAll('_', ' ').toLowerCase() : 'Đã đăng nhập');
  return [role, status].filter(Boolean).join(' · ');
}

function Navigation({ onNavigate, repairPending }) {
  return (
    <nav className="side-nav" aria-label="Điều hướng chủ trọ">
      {groups.map((group) => (
        <div className="side-nav__group" key={group.label}>
          <div className="side-nav__label">{group.label}</div>
          {group.links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onNavigate}
              className={({ isActive }) => `side-nav__link${isActive ? ' is-active' : ''}`}
              aria-label={
                to === '/sua-chua' && repairPending > 0
                  ? `${label}, ${repairPending} chờ tiếp nhận`
                  : undefined
              }
            >
              <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
              {to === '/sua-chua' && repairPending > 0 && (
                <span className="side-nav__badge" aria-hidden="true">
                  {repairPending > 99 ? '99+' : repairPending}
                </span>
              )}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

export default function ChuTroLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, authStatus, clearSession } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [accountMenuAnchor, setAccountMenuAnchor] = useState(null);
  const [unread, setUnread] = useState(0);
  const [repairPending, setRepairPending] = useState(0);
  const workspaceMenuRef = useRef(null);
  const accountMenuRef = useRef(null);
  const topbarAccountMenuRef = useRef(null);
  const accountMenuOpen = accountMenuAnchor !== null;
  const pageTitle = titles[location.pathname] || 'Không gian chủ trọ';
  const accountName = tenHienThi(user, authStatus);
  const accountInitial = chuCaiDaiDien(user?.hoTen || user?.ten || user?.name || user?.email);
  const accountDescription = moTaTaiKhoan(user, authStatus);

  useEffect(() => {
    let active = true;
    const taiSoLuong = async () => {
      const [notifications, repairs] = await Promise.allSettled([
        api.get('/thong-bao/chua-doc'),
        api.get('/yeu-cau-sua-chua/cho-xu-ly/dem'),
      ]);
      if (!active) return;
      setUnread(notifications.status === 'fulfilled' ? notifications.value.data?.total || 0 : 0);
      setRepairPending(repairs.status === 'fulfilled' ? repairs.value.data?.total || 0 : 0);
    };
    const refreshOnFocus = () => {
      if (!document.hidden) void taiSoLuong();
    };
    void taiSoLuong();
    const intervalId = window.setInterval(taiSoLuong, 30000);
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnFocus);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnFocus);
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!workspaceMenuOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!workspaceMenuRef.current?.contains(event.target)) setWorkspaceMenuOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setWorkspaceMenuOpen(false);
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [workspaceMenuOpen]);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      const insideSidebarMenu = accountMenuRef.current?.contains(event.target);
      const insideTopbarMenu = topbarAccountMenuRef.current?.contains(event.target);
      if (!insideSidebarMenu && !insideTopbarMenu) setAccountMenuAnchor(null);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setAccountMenuAnchor(null);
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [accountMenuOpen]);

  const xuLyDangXuat = () => {
    clearSession();
    setAccountMenuAnchor(null);
    setMenuOpen(false);
    navigate('/dang-nhap', { replace: true });
  };

  const renderAccountMenu = (id, positionClass = '') => (
    <div className={`account-menu ${positionClass}`.trim()} id={id}>
      <NavLink
        to="/tai-khoan"
        className="account-menu__item"
        onClick={() => {
          setAccountMenuAnchor(null);
          setMenuOpen(false);
        }}
      >
        <UserRound size={16} aria-hidden="true" />
        <span>
          <b>Hồ sơ tài khoản</b>
          <small>Xem và cập nhật thông tin</small>
        </span>
      </NavLink>
      <button
        type="button"
        className="account-menu__item account-menu__item--danger"
        onClick={xuLyDangXuat}
      >
        <LogOut size={16} aria-hidden="true" />
        <span>
          <b>Đăng xuất</b>
          <small>Thoát khỏi tài khoản này</small>
        </span>
      </button>
    </div>
  );

  return (
    <div className="owner-app">
      {menuOpen && (
        <button className="nav-scrim" aria-label="Đóng menu" onClick={() => setMenuOpen(false)} />
      )}
      <aside className={`owner-sidebar${menuOpen ? ' is-open' : ''}`}>
        <div className="brand-lockup">
          <NavLink
            to="/thong-ke"
            className="brand-lockup__link"
            aria-label="StaySync — Tổng quan chủ trọ"
            onClick={() => setMenuOpen(false)}
          >
            <span className="brand-mark" aria-hidden="true">
              S
            </span>
            <span>
              Stay<span className="brand-lockup__accent">Sync</span>
            </span>
          </NavLink>
          <button
            className="icon-button sidebar-close"
            aria-label="Đóng menu"
            onClick={() => setMenuOpen(false)}
          >
            <X size={18} />
          </button>
        </div>
        <div className="workspace-menu-wrap" ref={workspaceMenuRef}>
          <button
            type="button"
            className="workspace-switcher"
            aria-label="Chuyển khu vực"
            aria-expanded={workspaceMenuOpen}
            aria-controls="owner-workspace-menu"
            onClick={() => {
              setAccountMenuAnchor(null);
              setWorkspaceMenuOpen((open) => !open);
            }}
          >
            <span className="workspace-switcher__icon">
              <Building2 size={17} aria-hidden="true" />
            </span>
            <span className="workspace-switcher__text">
              <small>KHÔNG GIAN</small>
              <b>Quản lý nhà trọ</b>
            </span>
            <ChevronDown size={15} className="workspace-switcher__chevron" aria-hidden="true" />
          </button>
          {workspaceMenuOpen && (
            <div className="workspace-menu" id="owner-workspace-menu">
              <NavLink
                to="/thong-ke"
                className={({ isActive }) => `workspace-menu__item${isActive ? ' is-active' : ''}`}
                onClick={() => {
                  setWorkspaceMenuOpen(false);
                  setMenuOpen(false);
                }}
              >
                <Gauge size={16} aria-hidden="true" />
                <span>
                  <b>Khu quản lý</b>
                  <small>Tổng quan chủ trọ</small>
                </span>
              </NavLink>
              <NavLink
                to="/trang-chu"
                className="workspace-menu__item"
                onClick={() => {
                  setWorkspaceMenuOpen(false);
                  setMenuOpen(false);
                }}
              >
                <Globe size={16} aria-hidden="true" />
                <span>
                  <b>Trang chủ công khai</b>
                  <small>Xem website StaySync</small>
                </span>
              </NavLink>
            </div>
          )}
        </div>
        <Navigation onNavigate={() => setMenuOpen(false)} repairPending={repairPending} />
        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span className="sidebar-help__mark">
              <CircleHelp size={16} aria-hidden="true" />
            </span>
            <span>
              <b>Cần hỗ trợ?</b>
              <small>Xem hướng dẫn sử dụng</small>
            </span>
          </div>
          <div className="account-menu-wrap" ref={accountMenuRef}>
            <button
              type="button"
              className={`account-row${accountMenuAnchor === 'sidebar' ? ' is-open' : ''}`}
              aria-label="Mở menu tài khoản"
              aria-expanded={accountMenuAnchor === 'sidebar'}
              aria-controls="owner-account-menu"
              onClick={() => {
                setWorkspaceMenuOpen(false);
                setAccountMenuAnchor((anchor) => (anchor === 'sidebar' ? null : 'sidebar'));
              }}
            >
              <span className="account-avatar" aria-hidden="true">
                {accountInitial}
              </span>
              <span>
                <b title={accountName}>{accountName}</b>
                <small title={accountDescription}>{accountDescription}</small>
              </span>
              <ChevronDown size={15} className="account-row__chevron" aria-hidden="true" />
            </button>
            {accountMenuAnchor === 'sidebar' && renderAccountMenu('owner-account-menu')}
          </div>
        </div>
      </aside>
      <div className="owner-main">
        <header className="owner-topbar">
          <div className="owner-topbar__left">
            <button
              className="icon-button menu-toggle"
              aria-label="Mở menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div className="breadcrumb">
              <span>StaySync</span>
              <span className="breadcrumb__slash">/</span>
              <b>{pageTitle}</b>
            </div>
          </div>
          <div className="owner-topbar__right">
            <span className="today-label">Không gian chủ trọ</span>
            <NavLink
              to="/thong-bao"
              className="icon-button notification-button"
              aria-label={`Thông báo, ${unread} chưa đọc`}
            >
              <Bell size={19} />
              {unread > 0 && <span className="notification-dot">{unread > 9 ? '9+' : unread}</span>}
            </NavLink>
            <span className="topbar-divider" />
            <div className="topbar-account-wrap" ref={topbarAccountMenuRef}>
              <button
                type="button"
                className="account-avatar account-avatar--small account-avatar-button"
                aria-label={`Mở menu tài khoản: ${accountName}`}
                aria-expanded={accountMenuAnchor === 'topbar'}
                aria-controls="topbar-account-menu"
                onClick={() => {
                  setWorkspaceMenuOpen(false);
                  setAccountMenuAnchor((anchor) => (anchor === 'topbar' ? null : 'topbar'));
                }}
              >
                {accountInitial}
              </button>
              {accountMenuAnchor === 'topbar' &&
                renderAccountMenu('topbar-account-menu', 'account-menu--topbar')}
            </div>
          </div>
        </header>
        <main className="owner-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
