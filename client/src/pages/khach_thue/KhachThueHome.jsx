import { useEffect, useState } from 'react';
import { Fragment } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, FileText, House, MessageSquarePlus, Send, Star, Wrench } from 'lucide-react';
import api from '../../services/api.js';
import {
  EmptyState,
  LoadingRows,
  Notice,
  PageHeader,
  Status,
} from '../../components/WorkspaceUI.jsx';
import PublicNavbar from '../../components/PublicNavbar.jsx';
import { errorMessage, formatDate, formatMoney, formatNumber, idOf } from '../../utils/format.js';
import './KhachThueHome.css';

function apiData(response) {
  return response?.data?.data ?? response?.data ?? response ?? null;
}

function asList(value) {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === 'object') : [];
}

function displayValue(value, fallback = '—') {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (value && typeof value === 'object') {
    for (const key of [
      'tenDayTro',
      'tenDichVu',
      'soPhong',
      'hoTen',
      'ten',
      'name',
      'label',
      'email',
      '_id',
    ]) {
      if (typeof value[key] === 'string' || typeof value[key] === 'number')
        return String(value[key]);
    }
  }
  return fallback;
}

function tenPhongHopDong(hopDong) {
  const phong = hopDong?.phongTroId;
  if (!phong) return 'Phòng đã thuê';
  const soPhong = phong.soPhong || phong.tenPhong || 'chưa có số phòng';
  const tenDay = phong.dayTroId?.tenDayTro;
  return tenDay ? `${tenDay} · Phòng ${soPhong}` : `Phòng ${soPhong}`;
}

const nhanTrangThaiDanhGia = {
  CHO_DUYET: 'Chờ chủ trọ duyệt',
  DA_DUYET: 'Đã công khai',
  DA_AN: 'Đã ẩn',
  TU_CHOI: 'Bị từ chối',
};

const nhanTrangThaiSuaChua = {
  CHO_XU_LY: 'Chờ xử lý',
  DANG_XU_LY: 'Đang xử lý',
  HOAN_THANH: 'Hoàn thành',
  TU_CHOI: 'Từ chối',
};

export default function KhachThueHome({ tab = 'overview' }) {
  const { id: invoiceId } = useParams();
  const [portal, setPortal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedInvoiceId, setExpandedInvoiceId] = useState('');
  const [danhGiaTheoHopDong, setDanhGiaTheoHopDong] = useState([]);
  const [dangTaiDanhGia, setDangTaiDanhGia] = useState(true);
  const [loiDanhGia, setLoiDanhGia] = useState('');
  const [thanhCongDanhGia, setThanhCongDanhGia] = useState('');
  const [dangGuiDanhGia, setDangGuiDanhGia] = useState(false);
  const [hopDongDanhGiaId, setHopDongDanhGiaId] = useState('');
  const [diemDanhGia, setDiemDanhGia] = useState(5);
  const [noiDungDanhGia, setNoiDungDanhGia] = useState('');
  const [taiLaiDanhGia, setTaiLaiDanhGia] = useState(0);
  const [yeuCauSuaChua, setYeuCauSuaChua] = useState([]);
  const [dangTaiSuaChua, setDangTaiSuaChua] = useState(true);
  const [loiSuaChua, setLoiSuaChua] = useState('');

  useEffect(() => {
    let active = true;
    async function fetchPortal() {
      try {
        const response = await api.get('/khach-thue/cua-toi');
        if (!active) return;
        const portalData = apiData(response);
        if (invoiceId) {
          const invoiceResponse = await api.get(`/khach-thue/hoa-don/${invoiceId}`);
          const invoice = apiData(invoiceResponse);
          if (active) setPortal({ ...(portalData || {}), hoaDon: invoice ? [invoice] : [] });
          if (active) setExpandedInvoiceId(invoiceId);
        } else {
          setPortal(portalData);
        }
      } catch (loadError) {
        if (active) setError(errorMessage(loadError, 'Không thể tải thông tin người thuê.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    void fetchPortal();
    return () => {
      active = false;
    };
  }, [invoiceId]);

  useEffect(() => {
    let active = true;
    api
      .get('/danh-gia-phong/nguoi-thue/cua-toi')
      .then((response) => {
        if (active) setDanhGiaTheoHopDong(asList(apiData(response)));
      })
      .catch((loadError) => {
        if (active) setLoiDanhGia(errorMessage(loadError, 'Không thể tải đánh giá của bạn.'));
      })
      .finally(() => {
        if (active) setDangTaiDanhGia(false);
      });
    return () => {
      active = false;
    };
  }, [taiLaiDanhGia]);

  useEffect(() => {
    if (tab !== 'overview') return undefined;
    let active = true;
    api
      .get('/yeu-cau-sua-chua?limit=3')
      .then((response) => {
        if (active) setYeuCauSuaChua(asList(apiData(response)));
      })
      .catch((loadError) => {
        if (active) setLoiSuaChua(errorMessage(loadError, 'Không thể tải tiến độ sửa chữa.'));
      })
      .finally(() => {
        if (active) setDangTaiSuaChua(false);
      });
    return () => {
      active = false;
    };
  }, [tab]);

  const isInvoices = tab === 'invoices';
  const invoices = asList(portal?.hoaDon);
  const hopDongChuaDanhGia = danhGiaTheoHopDong.filter((item) => !item.danhGia);
  const hopDongChon =
    hopDongChuaDanhGia.find((item) => String(item.hopDong?._id) === hopDongDanhGiaId) ||
    hopDongChuaDanhGia[0];

  async function xuLyGuiDanhGia(e) {
    e.preventDefault();
    const noiDung = noiDungDanhGia.trim();
    const hopDong = hopDongChon?.hopDong;
    const phongTroId = hopDong?.phongTroId?._id || hopDong?.phongTroId;
    if (!hopDong?._id || !phongTroId) {
      setLoiDanhGia('Không tìm thấy hợp đồng hoặc phòng đủ điều kiện để đánh giá.');
      return;
    }
    if (noiDung.length < 10 || noiDung.length > 5000) {
      setLoiDanhGia('Nhận xét cần có từ 10 đến 5.000 ký tự.');
      return;
    }

    setDangGuiDanhGia(true);
    setLoiDanhGia('');
    setThanhCongDanhGia('');
    try {
      await api.post('/danh-gia-phong', {
        hopDongId: hopDong._id,
        phongTroId,
        diem: Number(diemDanhGia),
        noiDung,
      });
      setThanhCongDanhGia('Đã gửi đánh giá. Đánh giá sẽ được hiển thị sau khi chủ trọ duyệt.');
      setNoiDungDanhGia('');
      setHopDongDanhGiaId('');
      setDangTaiDanhGia(true);
      setTaiLaiDanhGia((value) => value + 1);
    } catch (submitError) {
      setLoiDanhGia(errorMessage(submitError, 'Không thể gửi đánh giá phòng.'));
    } finally {
      setDangGuiDanhGia(false);
    }
  }

  return (
    <>
      <PublicNavbar active="workspace" />
      <section className="page tenant-portal">
        <PageHeader
          title={isInvoices ? 'Hóa đơn cá nhân' : 'Không gian người thuê'}
          description={
            isInvoices
              ? 'Theo dõi các khoản cần thanh toán, hạn thanh toán và lịch sử hóa đơn.'
              : 'Theo dõi phòng đang thuê, hợp đồng và các hóa đơn thuộc tài khoản của bạn.'
          }
          actions={
            <>
              {!isInvoices && (
                <a className="button" href="#danh-gia-cua-toi">
                  <Star size={14} /> Đánh giá phòng
                </a>
              )}
              {!isInvoices && (
                <Link className="button" to="/khach-thue/bang-tin">
                  <FileText size={14} /> Bảng tin
                </Link>
              )}
              <Link className="button button--warm" to="/khach-thue/sua-chua">
                <Wrench size={14} /> Báo sửa chữa
              </Link>
            </>
          }
        />

        {error && <Notice>{error}</Notice>}
        {loading ? (
          <LoadingRows columns={4} rows={3} />
        ) : !portal?.nguoiThue ? (
          <EmptyState
            title="Chưa liên kết hồ sơ người thuê"
            detail="Hãy nhờ chủ trọ liên kết hồ sơ thuê với tài khoản này. Sau khi liên kết, phòng và hóa đơn cá nhân sẽ xuất hiện tại đây."
            action={
              <Link className="button" to="/khach-thue/tai-khoan">
                Mở hồ sơ tài khoản
              </Link>
            }
          />
        ) : (
          <>
            <div className="tenant-portal__cards">
              <article className="panel tenant-portal__card">
                <div className="panel__heading">
                  <h2>
                    <House size={15} /> Phòng hiện tại
                  </h2>
                </div>
                <div className="panel__body">
                  {portal.phong ? (
                    <>
                      <strong>
                        {displayValue(portal.phong.dayTroId?.tenDayTro, 'Dãy trọ')} · Phòng{' '}
                        {displayValue(portal.phong.soPhong)}
                      </strong>
                      <p>
                        {displayValue(portal.phong.dayTroId?.diaChi, 'Chưa có địa chỉ dãy trọ')}
                      </p>
                      {portal.hopDong && (
                        <small>Hợp đồng đến {formatDate(portal.hopDong.ngayKetThuc)}</small>
                      )}
                    </>
                  ) : (
                    <p>Chưa có hợp đồng hiệu lực hoặc phòng được liên kết với hồ sơ.</p>
                  )}
                </div>
              </article>

              <article className="panel tenant-portal__card">
                <div className="panel__heading">
                  <h2>
                    <FileText size={15} /> Hợp đồng
                  </h2>
                </div>
                <div className="panel__body">
                  {portal.hopDong ? (
                    <>
                      <strong>{formatMoney(portal.hopDong.giaThueChot)} / tháng</strong>
                      <p>
                        {formatDate(portal.hopDong.ngayBatDau)} –{' '}
                        {formatDate(portal.hopDong.ngayKetThuc)}
                      </p>
                      <Status value={displayValue(portal.hopDong.trangThai, 'CHUA_CAP_NHAT')} />
                    </>
                  ) : (
                    <p>Hiện không có hợp đồng đang hiệu lực.</p>
                  )}
                </div>
              </article>
            </div>

            {!isInvoices && (
              <section className="panel tenant-portal__repairs">
                <div className="panel__heading">
                  <div>
                    <h2>
                      <Wrench size={15} /> Theo dõi sửa chữa
                    </h2>
                    <p>
                      Chủ trọ cập nhật tiến độ; bạn có thể xem trạng thái và phản hồi mới nhất tại
                      đây.
                    </p>
                  </div>
                  <Link className="text-link" to="/khach-thue/sua-chua">
                    Mở mục sửa chữa <ArrowUpRight size={13} />
                  </Link>
                </div>
                <div className="panel__body--flush">
                  {loiSuaChua ? (
                    <div className="tenant-portal__repair-error">
                      <Notice>{loiSuaChua}</Notice>
                    </div>
                  ) : dangTaiSuaChua ? (
                    <LoadingRows columns={3} rows={2} />
                  ) : yeuCauSuaChua.length === 0 ? (
                    <EmptyState
                      title="Chưa có yêu cầu sửa chữa"
                      detail="Khi bạn gửi báo cáo sự cố, trạng thái xử lý sẽ được theo dõi tại đây."
                      action={
                        <Link className="button button--primary" to="/khach-thue/sua-chua">
                          <Wrench size={14} /> Báo sự cố
                        </Link>
                      }
                    />
                  ) : (
                    <div className="tenant-repair-list">
                      {yeuCauSuaChua.map((item) => (
                        <article className="tenant-repair-row" key={idOf(item)}>
                          <div>
                            <strong>{item.tieuDe || 'Yêu cầu sửa chữa'}</strong>
                            <p>{item.phanHoiChuTro || item.moTa || 'Đang chờ chủ trọ cập nhật.'}</p>
                            <small>Cập nhật {formatDate(item.updatedAt || item.createdAt)}</small>
                          </div>
                          <Status
                            value={item.trangThai}
                            label={
                              nhanTrangThaiSuaChua[item.trangThai] ||
                              item.trangThai ||
                              'Chưa cập nhật'
                            }
                          />
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            <section className="panel tenant-portal__invoices">
              <div className="panel__heading">
                <div>
                  <h2>Hóa đơn của tôi</h2>
                  <p>{invoices.length} hóa đơn thuộc các hợp đồng đã liên kết.</p>
                </div>
                {!isInvoices && (
                  <Link className="text-link" to="/khach-thue/hoa-don">
                    Xem tất cả <ArrowUpRight size={13} />
                  </Link>
                )}
              </div>
              <div className="panel__body--flush">
                {invoices.length === 0 ? (
                  <EmptyState
                    title="Chưa có hóa đơn"
                    detail="Hóa đơn sẽ xuất hiện sau khi chủ trọ phát hành cho phòng của bạn."
                  />
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Kỳ</th>
                          <th>Tiền phòng</th>
                          <th>Điện nước & dịch vụ</th>
                          <th>Tổng</th>
                          <th>Còn nợ</th>
                          <th>Hạn thanh toán</th>
                          <th>Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invoices.map((invoice) => {
                          const charges = asList(invoice.cacKhoanThu);
                          const electricTiers = asList(invoice.chiTietDien?.chiTietBac);
                          const waterTiers = asList(invoice.chiTietNuoc?.chiTietBac);
                          const payments = asList(invoice.lichSuThanhToan);
                          const services = charges.reduce(
                            (sum, item) => sum + (Number(item.thanhTien) || 0),
                            0,
                          );
                          const due = Math.max(
                            0,
                            (Number(invoice.tongTien) || 0) - (Number(invoice.daThanhToan) || 0),
                          );
                          const isExpanded = expandedInvoiceId === invoice._id;
                          return (
                            <Fragment key={invoice._id}>
                              <tr>
                                <td>
                                  <button
                                    className="text-link"
                                    type="button"
                                    aria-expanded={isExpanded}
                                    onClick={() =>
                                      setExpandedInvoiceId(isExpanded ? '' : invoice._id)
                                    }
                                  >
                                    Tháng {displayValue(invoice.thang)}/{displayValue(invoice.nam)}{' '}
                                    {isExpanded ? '−' : '+'}
                                  </button>
                                  <Link
                                    className="text-link tenant-invoice-open"
                                    to={`/khach-thue/hoa-don/${invoice._id}`}
                                  >
                                    Mở hóa đơn
                                  </Link>
                                </td>
                                <td>{formatMoney(invoice.tienPhong)}</td>
                                <td>
                                  {formatMoney(
                                    (Number(invoice.tienDien) || 0) +
                                      (Number(invoice.tienNuoc) || 0) +
                                      services,
                                  )}
                                </td>
                                <td>{formatMoney(invoice.tongTien)}</td>
                                <td>{formatMoney(due)}</td>
                                <td>{formatDate(invoice.hanThanhToan)}</td>
                                <td>
                                  <Status value={invoice.trangThai} />
                                </td>
                              </tr>
                              {isExpanded && (
                                <tr>
                                  <td colSpan={7}>
                                    <div className="tenant-invoice-detail">
                                      <div>
                                        <strong>Tiền phòng</strong>
                                        <span>{formatMoney(invoice.tienPhong)}</span>
                                      </div>
                                      <div>
                                        <strong>Điện</strong>
                                        <span>
                                          {formatNumber(invoice.chiTietDien?.chiSoCu)} →{' '}
                                          {formatNumber(invoice.chiTietDien?.chiSoMoi)} (
                                          {formatNumber(invoice.chiTietDien?.tieuThu, 2)} kWh) ·{' '}
                                          {formatMoney(invoice.tienDien)}
                                        </span>
                                      </div>
                                      {electricTiers.map((tier) => (
                                        <div
                                          className="tenant-invoice-detail__sub"
                                          key={`e-${tier.bac}`}
                                        >
                                          <span>
                                            Bậc {displayValue(tier.bac)} ·{' '}
                                            {formatNumber(tier.soLuong, 2)} kWh ×{' '}
                                            {formatMoney(tier.donGia)}
                                          </span>
                                          <span>{formatMoney(tier.thanhTien)}</span>
                                        </div>
                                      ))}
                                      <div>
                                        <strong>Nước</strong>
                                        <span>
                                          {formatNumber(invoice.chiTietNuoc?.chiSoCu)} →{' '}
                                          {formatNumber(invoice.chiTietNuoc?.chiSoMoi)} (
                                          {formatNumber(invoice.chiTietNuoc?.tieuThu, 2)} m³) ·{' '}
                                          {formatMoney(invoice.tienNuoc)}
                                        </span>
                                      </div>
                                      {waterTiers.map((tier) => (
                                        <div
                                          className="tenant-invoice-detail__sub"
                                          key={`w-${tier.bac}`}
                                        >
                                          <span>
                                            Bậc {displayValue(tier.bac)} ·{' '}
                                            {formatNumber(tier.soLuong, 2)} m³ ×{' '}
                                            {formatMoney(tier.donGia)}
                                          </span>
                                          <span>{formatMoney(tier.thanhTien)}</span>
                                        </div>
                                      ))}
                                      {charges.map((item, index) => (
                                        <div
                                          key={`${displayValue(item.maDichVu || item.tenDichVu)}-${index}`}
                                        >
                                          <strong>{displayValue(item.tenDichVu, 'Dịch vụ')}</strong>
                                          <span>
                                            {formatNumber(item.soLuong)} ×{' '}
                                            {formatMoney(item.donGia)} ={' '}
                                            {formatMoney(item.thanhTien)}
                                          </span>
                                        </div>
                                      ))}
                                      {Number(invoice.giamTru) > 0 && (
                                        <div>
                                          <strong>Giảm trừ</strong>
                                          <span>−{formatMoney(invoice.giamTru)}</span>
                                        </div>
                                      )}
                                      <div className="tenant-invoice-detail__total">
                                        <strong>Đã thanh toán</strong>
                                        <span>
                                          {formatMoney(invoice.daThanhToan)} · Còn nợ{' '}
                                          {formatMoney(due)}
                                        </span>
                                      </div>
                                      {payments.length > 0 && (
                                        <div className="tenant-invoice-detail__payments">
                                          <strong>Lịch sử thanh toán</strong>
                                          {payments.map((payment) => (
                                            <span key={payment._id}>
                                              {formatDate(payment.thanhToanLuc)} ·{' '}
                                              {formatMoney(payment.soTien)} ·{' '}
                                              {displayValue(payment.phuongThuc, 'Khác')}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            {!isInvoices && (
              <section className="panel tenant-portal__reviews" id="danh-gia-cua-toi">
                <div className="panel__heading">
                  <div>
                    <h2>
                      <MessageSquarePlus size={15} /> Đánh giá phòng đã thuê
                    </h2>
                    <p>Chỉ hợp đồng của tài khoản này mới được dùng để gửi đánh giá.</p>
                  </div>
                </div>
                <div className="panel__body">
                  {loiDanhGia && <Notice>{loiDanhGia}</Notice>}
                  {thanhCongDanhGia && (
                    <Notice tone="success" onClose={() => setThanhCongDanhGia('')}>
                      {thanhCongDanhGia}
                    </Notice>
                  )}
                  {dangTaiDanhGia ? (
                    <LoadingRows columns={3} rows={2} />
                  ) : (
                    <>
                      {hopDongChuaDanhGia.length > 0 ? (
                        <form className="tenant-review-form" onSubmit={xuLyGuiDanhGia}>
                          <label className="field-label">
                            Hợp đồng / phòng
                            <select
                              className="select"
                              value={hopDongChon?.hopDong?._id || ''}
                              onChange={(event) => setHopDongDanhGiaId(event.target.value)}
                            >
                              {hopDongChuaDanhGia.map((item) => (
                                <option key={idOf(item.hopDong)} value={idOf(item.hopDong)}>
                                  {tenPhongHopDong(item.hopDong)} ·{' '}
                                  {item.hopDong.trangThai === 'HIEU_LUC' ? 'Đang thuê' : 'Đã thuê'}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="tenant-review-form__row">
                            <label className="field-label">
                              Mức độ hài lòng
                              <select
                                className="select"
                                value={diemDanhGia}
                                onChange={(event) => setDiemDanhGia(Number(event.target.value))}
                              >
                                <option value={5}>5 sao · Rất hài lòng</option>
                                <option value={4}>4 sao · Tốt</option>
                                <option value={3}>3 sao · Bình thường</option>
                                <option value={2}>2 sao · Chưa hài lòng</option>
                                <option value={1}>1 sao · Kém</option>
                              </select>
                            </label>
                            <label className="field-label">
                              Nhận xét của bạn
                              <textarea
                                className="textarea"
                                minLength={10}
                                maxLength={5000}
                                required
                                rows={3}
                                placeholder="Chia sẻ trải nghiệm thực tế về phòng đã thuê (tối thiểu 10 ký tự)."
                                value={noiDungDanhGia}
                                onChange={(event) => setNoiDungDanhGia(event.target.value)}
                              />
                            </label>
                          </div>
                          <button
                            className="button button--primary"
                            type="submit"
                            disabled={dangGuiDanhGia}
                          >
                            <Send size={14} /> {dangGuiDanhGia ? 'Đang gửi…' : 'Gửi đánh giá'}
                          </button>
                        </form>
                      ) : danhGiaTheoHopDong.length === 0 ? (
                        <EmptyState
                          title="Chưa có hợp đồng để đánh giá"
                          detail="Khi tài khoản của bạn được liên kết với hợp đồng thuê, phòng sẽ xuất hiện tại đây."
                        />
                      ) : (
                        <div className="alert alert--info">
                          Bạn đã gửi đánh giá cho tất cả hợp đồng đủ điều kiện.
                        </div>
                      )}

                      {danhGiaTheoHopDong.some((item) => item.danhGia) && (
                        <div className="tenant-review-history">
                          <h3>Đánh giá đã gửi</h3>
                          {danhGiaTheoHopDong
                            .filter((item) => item.danhGia)
                            .map((item) => (
                              <article
                                className="tenant-review-history__item"
                                key={idOf(item.danhGia)}
                              >
                                <div className="tenant-review-history__top">
                                  <strong>{tenPhongHopDong(item.hopDong)}</strong>
                                  <span
                                    className={`tenant-review-status tenant-review-status--${item.danhGia.trangThai?.toLowerCase()}`}
                                  >
                                    {nhanTrangThaiDanhGia[item.danhGia.trangThai] || 'Đã gửi'}
                                  </span>
                                </div>
                                <div
                                  className="tenant-review-history__stars"
                                  aria-label={`${item.danhGia.diem} trên 5 sao`}
                                >
                                  {Array.from({ length: 5 }, (_, index) => (
                                    <Star
                                      key={index}
                                      size={14}
                                      fill={
                                        index < Number(item.danhGia.diem) ? 'currentColor' : 'none'
                                      }
                                    />
                                  ))}
                                  <span>{formatDate(item.danhGia.createdAt)}</span>
                                </div>
                                <p>{item.danhGia.noiDung}</p>
                              </article>
                            ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </section>
    </>
  );
}
