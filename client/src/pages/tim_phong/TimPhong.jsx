import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  House,
  MapPin,
  Map,
  Maximize2,
  RotateCcw,
  Search,
  Star,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/useAuth.js';
import PublicNavbar from '../../components/PublicNavbar.jsx';
import DiscoveryHeader from '../../components/DiscoveryHeader.jsx';
import DiscoveryLocationFilters from '../../components/DiscoveryLocationFilters.jsx';
import api from '../../services/api.js';
import { layUrlAnh } from '../../services/upload_service.js';
import { EmptyState, Notice, SavingLabel } from '../../components/WorkspaceUI.jsx';
import { errorMessage, formatDate, formatMoney, idOf } from '../../utils/format.js';
import { chuanHoaTinDang } from '../../utils/chuanHoaTinDang.js';
import useDebounce from '../../hooks/useDebounce.js';
import './TimPhong.css';
import '../../components/DiscoveryFilters.css';

const MapView = lazy(() => import('../../components/MapView.jsx'));

function loaiPhongCuaTin(tin) {
  const vanBan = [
    tin?.loaiPhong,
    tin?.loai,
    tin?.kieuPhong,
    tin?.phong?.loaiPhong,
    tin?.phong?.loai,
    tin?.phong?.kieuPhong,
    tin?.tieuDe,
    tin?.moTa,
    tin?.moTaChiTiet,
  ]
    .filter(Boolean)
    .map((giaTri) =>
      String(giaTri)
        .toLowerCase()
        .replaceAll('đ', 'd')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, ''),
    )
    .join(' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  if (
    vanBan.includes('chung cu mini') ||
    vanBan.includes('can ho mini') ||
    vanBan.includes('ccmn')
  ) {
    return 'CHUNG_CU_MINI';
  }
  if (vanBan.includes('gac xep') || vanBan.includes('gac lung') || vanBan.includes('mezzanine')) {
    return 'GAC_XEP';
  }
  if (vanBan.includes('studio')) return 'STUDIO';
  if (
    vanBan.includes('chung cu') ||
    vanBan.includes('can ho') ||
    vanBan.includes('condo') ||
    vanBan.includes('apartment')
  ) {
    return 'CHUNG_CU';
  }
  return '';
}

function chuanHoaDiaDiem(value) {
  return String(value || '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(tinh|thanh pho|phuong|xa|dac khu|quan|huyen|thi xa|thi tran)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tinKhongGianPhuHop(tin, tinhThanh, phuongXa) {
  const diaChi = tin.dayTro?.diaChi || {};
  const tinhTrongTin = chuanHoaDiaDiem(tin.khuVuc?.tinhThanh || tin.tinhThanh || diaChi.tinhThanh);
  const diaChiText = chuanHoaDiaDiem(
    [
      tin.diaChi,
      typeof tin.khuVuc === 'string' ? tin.khuVuc : '',
      diaChi.phuongXa,
      diaChi.quanHuyen,
      diaChi.tinhThanh,
    ]
      .filter(Boolean)
      .join(' '),
  );
  const tinhCanTim = chuanHoaDiaDiem(tinhThanh);
  const phuongCanTim = chuanHoaDiaDiem(phuongXa);

  if (tinhCanTim && tinhTrongTin && tinhTrongTin !== tinhCanTim) return false;
  if (tinhCanTim && !tinhTrongTin && !phuongCanTim && !diaChiText.includes(tinhCanTim))
    return false;
  if (phuongCanTim && !diaChiText.includes(phuongCanTim)) return false;
  return true;
}

export default function TimPhong() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tinIdBanDau = useRef(searchParams.get('tinId'));

  // Bộ lọc tìm kiếm
  const [tuKhoa, setTuKhoa] = useState(searchParams.get('q') || '');
  const [locTinhThanh, setLocTinhThanh] = useState('');
  const [locPhuongXa, setLocPhuongXa] = useState('');
  const [locLoaiPhong, setLocLoaiPhong] = useState('TAT_CA');
  const [locGia, setLocGia] = useState(searchParams.get('gia') || 'TAT_CA');
  const [locDienTich, setLocDienTich] = useState('TAT_CA');
  const [sapXep, setSapXep] = useState('MOI_NHAT');
  const [viewMode, setViewMode] = useState('list');
  const tuKhoaDebounced = useDebounce(tuKhoa, 250);

  // Danh sách tin đăng & tin đang chọn xem chi tiết
  const [dsTinDang, setDsTinDang] = useState([]);
  const [tinDangChon, setTinDangChon] = useState(null);
  const [anhDangXem, setAnhDangXem] = useState('');
  const [dangTaiList, setDangTaiList] = useState(true);
  const [yeuCauTaiLai, setYeuCauTaiLai] = useState(0);

  // Đánh giá của phòng đang chọn
  const [dsDanhGia, setDsDanhGia] = useState([]);
  const [dangTaiDanhGia, setDangTaiDanhGia] = useState(false);

  // Form đặt lịch xem phòng (API lịch xem của Hùng)
  const [formLichXem, setFormLichXem] = useState({
    hoTenKhach: user?.hoTen || '',
    soDienThoai: user?.soDienThoai || '',
    thoiGianXem: '',
    ghiChu: '',
  });
  const [dangDatLich, setDangDatLich] = useState(false);

  // Thông báo phản hồi
  const [loi, setLoi] = useState('');
  const [thanhCong, setThanhCong] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get('/tin-dang', { params: { limit: 100 } })
      .then((res) => {
        if (!active) return;
        const list = res.data?.items || res.data || [];
        const mangTin = Array.isArray(list) ? list.map(chuanHoaTinDang) : [];
        setDsTinDang(mangTin);

        const tinIdUrl = tinIdBanDau.current;
        const timThay = tinIdUrl ? mangTin.find((t) => idOf(t) === tinIdUrl) : null;
        const danhSachTrong = mangTin.filter((t) => {
          const st = t.trangThaiPhong || t.phong?.trangThai;
          return !st || st === 'TRONG';
        });
        const macDinh = timThay || danhSachTrong[0] || mangTin[0] || null;
        if (macDinh) {
          setTinDangChon(macDinh);
          const danhSachAnh = Array.isArray(macDinh.hinhAnh)
            ? macDinh.hinhAnh
            : macDinh.anhDaiDien
              ? [macDinh.anhDaiDien]
              : [];
          setAnhDangXem(danhSachAnh[0] || '');

          const maPhong = macDinh.maPhong || macDinh.phong?._id || macDinh.phong || idOf(macDinh);
          if (maPhong) {
            setDangTaiDanhGia(true);
            api
              .get('/danh-gia-phong', { params: { 'ma-phong': maPhong, limit: 50 } })
              .then((reviewResponse) => {
                const reviewList = reviewResponse.data?.items || reviewResponse.data || [];
                setDsDanhGia(Array.isArray(reviewList) ? reviewList : []);
              })
              .catch(() => setDsDanhGia([]))
              .finally(() => setDangTaiDanhGia(false));
          } else {
            setDsDanhGia([]);
          }
        }
      })
      .catch((err) => {
        if (active) setLoi(errorMessage(err, 'Không thể tải danh sách tin đăng phòng trọ.'));
      })
      .finally(() => {
        if (active) setDangTaiList(false);
      });
    return () => {
      active = false;
    };
  }, [yeuCauTaiLai]);

  // Tải danh sách đánh giá khi đổi tin đăng được chọn
  async function taiDanhGiaTheoTin(tin) {
    const maPhong = tin?.maPhong || tin?.phong?._id || tin?.phong || idOf(tin);
    if (!maPhong) {
      setDsDanhGia([]);
      return;
    }

    setDangTaiDanhGia(true);
    try {
      const res = await api.get('/danh-gia-phong', { params: { 'ma-phong': maPhong, limit: 50 } });
      const list = res.data?.items || res.data || [];
      setDsDanhGia(Array.isArray(list) ? list : []);
    } catch {
      setDsDanhGia([]);
    } finally {
      setDangTaiDanhGia(false);
    }
  }

  function chonTinDang(tin, capNhatUrl = true) {
    setTinDangChon(tin);
    const danhSachAnh = Array.isArray(tin?.hinhAnh)
      ? tin.hinhAnh
      : tin?.anhDaiDien
        ? [tin.anhDaiDien]
        : [];
    setAnhDangXem(danhSachAnh[0] || '');
    setLoi('');
    setThanhCong('');

    if (capNhatUrl && tin) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('tinId', idOf(tin));
      setSearchParams(nextParams, { replace: true });
    }

    taiDanhGiaTheoTin(tin);
  }

  // Lọc theo phòng trống, giá thuê, diện tích, từ khóa & sắp xếp
  const danhSachLoc = useMemo(() => {
    const kw = tuKhoaDebounced.trim().toLowerCase();
    const ketQua = dsTinDang.filter((tin) => {
      const trangThaiPhong = tin.trangThaiPhong || tin.phong?.trangThai;
      if (trangThaiPhong && trangThaiPhong !== 'TRONG') return false;

      if (!tinKhongGianPhuHop(tin, locTinhThanh, locPhuongXa)) return false;
      if (locLoaiPhong !== 'TAT_CA' && loaiPhongCuaTin(tin) !== locLoaiPhong) return false;

      const gia = Number(tin.giaThue || tin.phong?.giaThue) || 0;
      if (locGia === 'DUOI_2TR' && gia > 2000000) return false;
      if (locGia === '2_DEN_3_5TR' && (gia < 2000000 || gia > 3500000)) return false;
      if (locGia === 'TREN_3_5TR' && gia <= 3500000) return false;

      const dienTich = Number(tin.dienTich || tin.phong?.dienTich) || 0;
      if (locDienTich === 'DUOI_20' && dienTich >= 20) return false;
      if (locDienTich === '20_DEN_30' && (dienTich < 20 || dienTich > 30)) return false;
      if (locDienTich === 'TREN_30' && dienTich <= 30) return false;

      if (!kw) return true;
      const chuoiTim = [
        tin.tieuDe,
        tin.moTa,
        tin.diaChi,
        tin.khuVuc,
        tin.dayTro?.tenDayTro,
        tin.dayTro?.diaChi,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return chuoiTim.includes(kw);
    });

    if (sapXep === 'GIA_TANG') {
      return [...ketQua].sort(
        (a, b) =>
          (Number(a.giaThue || a.phong?.giaThue) || 0) -
          (Number(b.giaThue || b.phong?.giaThue) || 0),
      );
    }
    if (sapXep === 'GIA_GIAM') {
      return [...ketQua].sort(
        (a, b) =>
          (Number(b.giaThue || b.phong?.giaThue) || 0) -
          (Number(a.giaThue || a.phong?.giaThue) || 0),
      );
    }
    return ketQua;
  }, [
    dsTinDang,
    tuKhoaDebounced,
    locTinhThanh,
    locPhuongXa,
    locLoaiPhong,
    locGia,
    locDienTich,
    sapXep,
  ]);

  // Gửi yêu cầu đặt lịch hẹn xem phòng (API /lich-xem của Hùng)
  async function xuLyDatLichXem(e) {
    e.preventDefault();
    if (!tinDangChon) return;
    if (
      !formLichXem.hoTenKhach.trim() ||
      !formLichXem.soDienThoai.trim() ||
      !formLichXem.thoiGianXem
    ) {
      setLoi('Vui lòng nhập họ tên, số điện thoại và thời gian hẹn xem phòng.');
      return;
    }

    setDangDatLich(true);
    setLoi('');
    setThanhCong('');
    try {
      const maPhong = tinDangChon.maPhong || tinDangChon.phong?._id || tinDangChon.phong;
      await api.post('/lich-xem', {
        tinDangId: idOf(tinDangChon),
        phongTroId: maPhong,
        hoTenKhach: formLichXem.hoTenKhach.trim(),
        soDienThoaiKhach: formLichXem.soDienThoai.trim(),
        thoiGianMongMuon: new Date(formLichXem.thoiGianXem).toISOString(),
        ghiChuNguoiDat: formLichXem.ghiChu.trim(),
      });
      setThanhCong('Đã gửi lịch hẹn xem phòng thành công! Chủ trọ sẽ liên hệ xác nhận sớm nhất.');
      setFormLichXem((prev) => ({ ...prev, thoiGianXem: '', ghiChu: '' }));
    } catch (err) {
      setLoi(errorMessage(err, 'Không thể gửi lịch hẹn xem phòng. Vui lòng thử lại.'));
    } finally {
      setDangDatLich(false);
    }
  }

  const danhSachAnhChiTiet = useMemo(() => {
    if (!tinDangChon) return [];
    if (Array.isArray(tinDangChon.hinhAnh) && tinDangChon.hinhAnh.length > 0) {
      return tinDangChon.hinhAnh;
    }
    return tinDangChon.anhDaiDien ? [tinDangChon.anhDaiDien] : [];
  }, [tinDangChon]);

  const tienIchPhong = useMemo(() => {
    if (!tinDangChon) return [];
    const nguon = tinDangChon.tienIch || tinDangChon.phong?.tienIch || [];
    return Array.isArray(nguon) ? nguon : [];
  }, [tinDangChon]);

  const diemTrungBinh = useMemo(() => {
    if (dsDanhGia.length === 0) return null;
    const tong = dsDanhGia.reduce((sum, dg) => sum + (Number(dg.diem ?? dg.soSao) || 5), 0);
    return (tong / dsDanhGia.length).toFixed(1);
  }, [dsDanhGia]);

  const coBoLoc = Boolean(
    tuKhoa ||
      locTinhThanh ||
      locPhuongXa ||
      locLoaiPhong !== 'TAT_CA' ||
      locGia !== 'TAT_CA' ||
      locDienTich !== 'TAT_CA' ||
      sapXep !== 'MOI_NHAT',
  );

  return (
    <>
      <PublicNavbar active="rooms" />
      <section className="page discovery-page">
        <DiscoveryHeader
          icon={Building2}
          eyebrow="KHÁM PHÁ CHỖ Ở"
          title="Tìm phòng trọ"
          description="Tra cứu phòng còn trống theo khu vực, giá thuê, diện tích và đặt lịch hẹn xem phòng trực tiếp với chủ trọ."
          actions={
            <>
              {user && (
                <Link to="/khach-thue" className="button">
                  Cổng người thuê
                </Link>
              )}
              <Link to="/khach-thue/o-ghep" className="button">
                <Users size={14} /> Tìm bạn ở ghép
              </Link>
              <button
                type="button"
                className="button"
                onClick={() => {
                  setLoi('');
                  setDangTaiList(true);
                  setYeuCauTaiLai((key) => key + 1);
                }}
                disabled={dangTaiList}
              >
                <RotateCcw size={14} /> Làm mới
              </button>
            </>
          }
        />

        {loi && <Notice onClose={() => setLoi('')}>{loi}</Notice>}
        {thanhCong && (
          <Notice tone="success" onClose={() => setThanhCong('')}>
            {thanhCong}
          </Notice>
        )}

        {/* Bộ lọc tìm phòng */}
        <section
          className="discovery-filters discovery-filters--rooms"
          aria-label="Bộ lọc tìm phòng trọ"
        >
          <div className="discovery-filters__heading">
            <div>
              <span className="discovery-filters__eyebrow">TÌM KIẾM PHÒNG</span>
              <h2>Chọn tiêu chí phù hợp</h2>
              <p>Lọc nhanh theo loại phòng, khu vực và mức giá.</p>
            </div>
            <span className="discovery-filters__result">
              <strong>{danhSachLoc.length}</strong> phòng còn trống
            </span>
          </div>

          <div className="discovery-filters__search">
            <Search size={16} className="discovery-filters__search-icon" aria-hidden="true" />
            <input
              type="text"
              className="field"
              aria-label="Tìm theo tên phòng hoặc khu vực"
              placeholder="Tìm theo tên phòng, đường, khu vực, dãy trọ..."
              value={tuKhoa}
              onChange={(e) => setTuKhoa(e.target.value)}
            />
          </div>

          <div className="discovery-filters__grid discovery-filters__grid--six">
            <DiscoveryLocationFilters
              province={locTinhThanh}
              ward={locPhuongXa}
              onProvinceChange={setLocTinhThanh}
              onWardChange={setLocPhuongXa}
            />
            <label className="discovery-filters__field">
              <span>Loại phòng</span>
              <select
                className="select"
                value={locLoaiPhong}
                onChange={(e) => setLocLoaiPhong(e.target.value)}
              >
                <option value="TAT_CA">Tất cả loại phòng</option>
                <option value="CHUNG_CU">Chung cư</option>
                <option value="CHUNG_CU_MINI">Chung cư mini</option>
                <option value="GAC_XEP">Phòng gác xép</option>
                <option value="STUDIO">Phòng studio</option>
              </select>
            </label>
            <label className="discovery-filters__field">
              <span>Khoảng giá</span>
              <select className="select" value={locGia} onChange={(e) => setLocGia(e.target.value)}>
                <option value="TAT_CA">Tất cả mức giá</option>
                <option value="DUOI_2TR">Dưới 2 triệu / tháng</option>
                <option value="2_DEN_3_5TR">2 - 3.5 triệu / tháng</option>
                <option value="TREN_3_5TR">Trên 3.5 triệu / tháng</option>
              </select>
            </label>
            <label className="discovery-filters__field">
              <span>Diện tích</span>
              <select
                className="select"
                value={locDienTich}
                onChange={(e) => setLocDienTich(e.target.value)}
              >
                <option value="TAT_CA">Tất cả diện tích</option>
                <option value="DUOI_20">Dưới 20 m²</option>
                <option value="20_DEN_30">20 - 30 m²</option>
                <option value="TREN_30">Trên 30 m²</option>
              </select>
            </label>
            <label className="discovery-filters__field">
              <span>Sắp xếp</span>
              <select className="select" value={sapXep} onChange={(e) => setSapXep(e.target.value)}>
                <option value="MOI_NHAT">Mới đăng nhất</option>
                <option value="GIA_TANG">Giá thấp đến cao</option>
                <option value="GIA_GIAM">Giá cao đến thấp</option>
              </select>
            </label>
          </div>

          <div className="discovery-filters__footer">
            <button
              type="button"
              className="button discovery-filters__reset"
              disabled={!coBoLoc}
              onClick={() => {
                setTuKhoa('');
                setLocTinhThanh('');
                setLocPhuongXa('');
                setLocLoaiPhong('TAT_CA');
                setLocGia('TAT_CA');
                setLocDienTich('TAT_CA');
                setSapXep('MOI_NHAT');
              }}
            >
              <RotateCcw size={13} /> Xóa bộ lọc
            </button>
            <div className="discovery-filters__view">
              <span className="discovery-filters__view-label">Hiển thị</span>
              <div className="segmented" aria-label="Kiểu hiển thị kết quả">
                <button
                  type="button"
                  className={viewMode === 'list' ? 'is-active' : ''}
                  aria-pressed={viewMode === 'list'}
                  onClick={() => setViewMode('list')}
                >
                  <Users size={14} /> Danh sách
                </button>
                <button
                  type="button"
                  className={viewMode === 'map' ? 'is-active' : ''}
                  aria-pressed={viewMode === 'map'}
                  onClick={() => setViewMode('map')}
                >
                  <Map size={14} /> Bản đồ
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Bố cục 2 cột: Danh sách bên trái & Chi tiết bên phải */}
        {dangTaiList ? (
          <div className="panel" style={{ padding: 32, textAlign: 'center', color: '#64758d' }}>
            Đang tải danh sách phòng trọ còn trống...
          </div>
        ) : danhSachLoc.length === 0 ? (
          <section className="panel">
            <EmptyState
              title="Không tìm thấy phòng trống phù hợp"
              detail="Thử đổi từ khóa hoặc nới lỏng bộ lọc loại phòng, giá và diện tích để xem thêm lựa chọn."
              action={
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => {
                    setTuKhoa('');
                    setLocTinhThanh('');
                    setLocPhuongXa('');
                    setLocLoaiPhong('TAT_CA');
                    setLocGia('TAT_CA');
                    setLocDienTich('TAT_CA');
                  }}
                >
                  Xóa bộ lọc
                </button>
              }
            />
          </section>
        ) : (
          <div className={`tp-layout${viewMode === 'map' ? ' tp-layout--map' : ''}`}>
            {/* Cột trái: Danh sách phòng */}
            {viewMode === 'map' ? (
              <aside className="tp-list-col tp-map-col" aria-label="Bản đồ phòng trọ">
                <Suspense fallback={<div className="stay-map-empty">Đang tải bản đồ…</div>}>
                  <MapView
                    items={danhSachLoc}
                    selectedId={idOf(tinDangChon)}
                    onSelect={(tin) => chonTinDang(tin)}
                    label="Bản đồ phòng trọ còn trống"
                  />
                </Suspense>
              </aside>
            ) : (
              <aside className="tp-list-col" aria-label="Danh sách phòng tìm được">
                {danhSachLoc.map((tin) => {
                  const tinId = idOf(tin);
                  const dangChon = tinDangChon && idOf(tinDangChon) === tinId;
                  const anhNho = Array.isArray(tin.hinhAnh) ? tin.hinhAnh[0] : tin.anhDaiDien;
                  const gia = Number(tin.giaThue || tin.phong?.giaThue) || 0;
                  const dienTich = tin.dienTich || tin.phong?.dienTich;
                  const diaChi =
                    tin.diaChi || tin.dayTro?.diaChi || tin.khuVuc || 'Khu vực trung tâm';

                  return (
                    <button
                      type="button"
                      key={tinId}
                      className={`tp-item-card${dangChon ? ' is-selected' : ''}`}
                      onClick={() => chonTinDang(tin)}
                    >
                      <div className="tp-item-thumb">
                        {anhNho ? (
                          <img src={layUrlAnh(anhNho)} alt={tin.tieuDe} />
                        ) : (
                          <House size={26} strokeWidth={1.6} />
                        )}
                      </div>

                      <div className="tp-item-info">
                        <h3 className="tp-item-title">{tin.tieuDe || 'Phòng trọ cho thuê'}</h3>
                        <div className="tp-item-price">
                          {gia > 0 ? `${formatMoney(gia)}/tháng` : 'Thỏa thuận'}
                        </div>
                        <div className="tp-item-meta">
                          {dienTich ? `${dienTich} m² · ` : ''}
                          {diaChi}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </aside>
            )}

            {/* Cột phải: Chi tiết tin đăng, Đặt lịch & Đánh giá */}
            {tinDangChon && (
              <section className="tp-detail-panel">
                {/* Bộ sưu tập ảnh phòng */}
                <div className="tp-gallery">
                  <div className="tp-main-photo">
                    {anhDangXem ? (
                      <img src={layUrlAnh(anhDangXem)} alt={tinDangChon.tieuDe} />
                    ) : (
                      <div style={{ textAlign: 'center' }}>
                        <House size={48} strokeWidth={1.5} />
                        <div style={{ fontSize: 13, marginTop: 6, color: '#64758d' }}>
                          Chưa có hình ảnh chi tiết cho tin đăng này
                        </div>
                      </div>
                    )}
                  </div>

                  {danhSachAnhChiTiet.length > 1 && (
                    <div className="tp-thumb-strip">
                      {danhSachAnhChiTiet.map((url, idx) => (
                        <button
                          type="button"
                          key={idx}
                          className={`tp-thumb-btn${anhDangXem === url ? ' is-active' : ''}`}
                          onClick={() => setAnhDangXem(url)}
                        >
                          <img src={layUrlAnh(url)} alt={`Ảnh ${idx + 1}`} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="tp-detail-body">
                  {/* Tiêu đề, địa chỉ & giá thuê */}
                  <div className="tp-detail-head">
                    <div>
                      <h1 className="tp-detail-title">
                        {tinDangChon.tieuDe || 'Chi tiết phòng trọ'}
                      </h1>
                      <div className="tp-detail-address">
                        <MapPin size={15} color="#2563d9" />
                        <span>
                          {tinDangChon.diaChi ||
                            tinDangChon.dayTro?.diaChi ||
                            tinDangChon.khuVuc ||
                            'Đang cập nhật địa chỉ cụ thể'}
                        </span>
                      </div>
                    </div>

                    <div className="tp-detail-price-box">
                      <div className="tp-detail-price">
                        {Number(tinDangChon.giaThue || tinDangChon.phong?.giaThue) > 0
                          ? formatMoney(tinDangChon.giaThue || tinDangChon.phong?.giaThue)
                          : 'Liên hệ'}
                        <small> / tháng</small>
                      </div>
                      {diemTrungBinh && (
                        <div style={{ fontSize: 12.5, color: '#365170', marginTop: 4 }}>
                          <Star
                            size={13}
                            fill="#ed7622"
                            color="#ed7622"
                            style={{ verticalAlign: '-2px', marginRight: 3 }}
                          />
                          <strong>{diemTrungBinh}</strong> ({dsDanhGia.length} đánh giá)
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Thông số cơ bản */}
                  <div className="tp-specs-row">
                    {(tinDangChon.dienTich || tinDangChon.phong?.dienTich) && (
                      <span className="tp-spec-chip">
                        <Maximize2 size={14} color="#2563d9" />
                        Diện tích: {tinDangChon.dienTich || tinDangChon.phong?.dienTich} m²
                      </span>
                    )}
                    {tinDangChon.dayTro?.tenDayTro && (
                      <span className="tp-spec-chip">
                        <Building2 size={14} color="#2563d9" />
                        Dãy trọ: {tinDangChon.dayTro.tenDayTro}
                      </span>
                    )}
                    <Link to="/khach-thue/o-ghep" className="button">
                      <Users size={14} /> Tìm bạn ở ghép cho phòng này
                    </Link>
                  </div>

                  {/* Mô tả chi tiết */}
                  <div className="tp-section-box">
                    <h2 className="tp-section-title">Mô tả chi tiết phòng trọ</h2>
                    <p className="tp-desc-text">
                      {tinDangChon.moTa ||
                        'Phòng sạch sẽ, thoáng mát, giờ giấc tự do, an ninh đảm bảo. Liên hệ hoặc đặt lịch xem phòng trực tiếp bên dưới.'}
                    </p>
                  </div>

                  {/* Tiện ích đi kèm */}
                  {tienIchPhong.length > 0 && (
                    <div className="tp-section-box">
                      <h2 className="tp-section-title">Tiện nghi & Nội thất</h2>
                      <div className="tp-amenities">
                        {tienIchPhong.map((ti, idx) => (
                          <span className="tp-amenity-pill" key={idx}>
                            {ti}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Khu vực Đặt lịch hẹn xem phòng (API của Hùng) */}
                  <div className="tp-section-box">
                    <div className="tp-booking-box">
                      <h2 className="tp-section-title" style={{ color: '#174ea6' }}>
                        <CalendarClock size={17} /> Đặt lịch hẹn xem phòng / Để lại thông tin liên
                        hệ
                      </h2>
                      <p style={{ margin: '0 0 12px', fontSize: 13, color: '#64758d' }}>
                        Để lại thông tin liên hệ và khung giờ thuận tiện để chủ trọ sắp xếp mở cửa,
                        tư vấn chi tiết.
                      </p>

                      <form onSubmit={xuLyDatLichXem}>
                        <div className="form-grid form-grid--two">
                          <label className="field-label">
                            Họ và tên người xem *
                            <input
                              className="field"
                              type="text"
                              required
                              placeholder="Nguyễn Văn A"
                              value={formLichXem.hoTenKhach}
                              onChange={(e) =>
                                setFormLichXem((p) => ({ ...p, hoTenKhach: e.target.value }))
                              }
                            />
                          </label>

                          <label className="field-label">
                            Số điện thoại liên hệ *
                            <input
                              className="field"
                              type="tel"
                              required
                              placeholder="09xxxxxxxx"
                              value={formLichXem.soDienThoai}
                              onChange={(e) =>
                                setFormLichXem((p) => ({ ...p, soDienThoai: e.target.value }))
                              }
                            />
                          </label>

                          <label className="field-label">
                            Ngày & giờ dự kiến đến xem *
                            <input
                              className="field"
                              type="datetime-local"
                              required
                              value={formLichXem.thoiGianXem}
                              onChange={(e) =>
                                setFormLichXem((p) => ({ ...p, thoiGianXem: e.target.value }))
                              }
                            />
                          </label>

                          <label className="field-label">
                            Ghi chú cho chủ trọ
                            <input
                              className="field"
                              type="text"
                              placeholder="Ví dụ: Mình đi 2 người, đến cổng gọi điện..."
                              value={formLichXem.ghiChu}
                              onChange={(e) =>
                                setFormLichXem((p) => ({ ...p, ghiChu: e.target.value }))
                              }
                            />
                          </label>
                        </div>

                        <div className="form-actions">
                          <button
                            type="submit"
                            className="button button--warm"
                            disabled={dangDatLich}
                          >
                            <CheckCircle2 size={14} /> Gửi thông tin đặt lịch xem
                          </button>
                          <SavingLabel active={dangDatLich} children="Đang gửi lịch..." />
                        </div>
                      </form>
                    </div>
                  </div>

                  {/* Khu vực Đánh giá & Nhận xét phòng (API của Hùng) */}
                  <div className="tp-section-box">
                    <h2 className="tp-section-title">
                      <Star size={17} color="#2563d9" /> Đánh giá từ người thuê ({dsDanhGia.length})
                    </h2>
                    <div className="alert alert--info" style={{ marginBottom: 14 }}>
                      <span>
                        Chỉ người đang hoặc đã thuê phòng theo hợp đồng mới được đánh giá. Gửi đánh
                        giá từ cổng người thuê.
                      </span>
                      <Link to="/khach-thue">Vào cổng người thuê</Link>
                    </div>

                    {dangTaiDanhGia ? (
                      <div className="cell-subtitle">Đang tải đánh giá...</div>
                    ) : dsDanhGia.length === 0 ? (
                      <div className="cell-subtitle">
                        Chưa có đánh giá công khai cho phòng này. Đánh giá sẽ xuất hiện sau khi được
                        duyệt.
                      </div>
                    ) : (
                      <div className="tp-review-list">
                        {dsDanhGia.map((dg) => (
                          <div className="tp-review-item" key={idOf(dg)}>
                            <div className="tp-review-top">
                              <strong style={{ fontSize: 13.5, color: '#1c2b43' }}>
                                {dg.nguoiDanhGia?.hoTen || 'Khách thuê StaySync'}
                              </strong>
                              <span className="tp-stars">
                                {Array.from(
                                  {
                                    length: Math.min(
                                      5,
                                      Math.max(1, Number(dg.diem ?? dg.soSao) || 5),
                                    ),
                                  },
                                  (_, i) => (
                                    <Star key={i} size={13} fill="#ed7622" color="#ed7622" />
                                  ),
                                )}
                              </span>
                            </div>
                            <p style={{ margin: '4px 0', fontSize: 13.5, color: '#365170' }}>
                              {dg.noiDung}
                            </p>
                            <div className="cell-subtitle">
                              {dg.createdAt ? formatDate(dg.createdAt) : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}
          </div>
        )}
      </section>
    </>
  );
}
