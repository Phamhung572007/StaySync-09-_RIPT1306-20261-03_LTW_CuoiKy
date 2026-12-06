import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarDays, FileText, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api.js';
import {
  EmptyState,
  LoadingRows,
  Notice,
  PageHeader,
  Status,
} from '../../components/WorkspaceUI.jsx';
import { errorMessage, formatDate, idOf } from '../../utils/format.js';
import PublicNavbar from '../../components/PublicNavbar.jsx';
import './BangTinNguoiThue.css';

const LOAI_BAI_VIET = {
  TIN_TUC: 'Tin tức',
  SU_KIEN: 'Sự kiện',
  CONG_DONG: 'Cộng đồng',
};

export default function BangTinNguoiThue() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [onlyEvents, setOnlyEvents] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/bai-viet/nguoi-thue?limit=50');
      setItems(Array.isArray(response.data) ? response.data : []);
    } catch (loadError) {
      setError(errorMessage(loadError, 'Không thể tải bảng tin.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const displayedItems = useMemo(
    () => (onlyEvents ? items.filter((item) => item.loaiBaiViet === 'SU_KIEN') : items),
    [items, onlyEvents],
  );

  return (
    <>
      <PublicNavbar active="workspace" />
      <section className="page tenant-subpage tenant-news">
        <Link className="tenant-subpage__back" to="/khach-thue">
          <ArrowLeft size={15} aria-hidden="true" /> Quay lại không gian người thuê
        </Link>
        <PageHeader
          title="Bảng tin & sự kiện"
          description="Tin tức và hoạt động do chủ trọ đang quản lý hồ sơ thuê của bạn đăng."
          actions={
            <button className="button" type="button" onClick={load} disabled={loading}>
              <RotateCcw size={14} /> Tải lại
            </button>
          }
        />
        {error && <Notice>{error}</Notice>}
        <section className="panel">
          <div className="panel__heading">
            <div>
              <h2>
                <FileText size={15} /> Tin mới nhất
              </h2>
              <p>{displayedItems.length} bài viết</p>
            </div>
            <label className="tenant-news__filter">
              <input
                type="checkbox"
                checked={onlyEvents}
                onChange={(event) => setOnlyEvents(event.target.checked)}
              />{' '}
              Chỉ xem sự kiện
            </label>
          </div>
          <div className="panel__body--flush">
            {loading ? (
              <LoadingRows columns={3} rows={3} />
            ) : displayedItems.length === 0 ? (
              <EmptyState
                title={onlyEvents ? 'Chưa có sự kiện' : 'Chưa có tin mới'}
                detail={
                  onlyEvents
                    ? 'Sự kiện do chủ trọ đăng sẽ xuất hiện tại đây.'
                    : 'Khi chủ trọ đăng tin tức hoặc sự kiện, nội dung sẽ xuất hiện tại đây.'
                }
              />
            ) : (
              <div className="tenant-news__list">
                {displayedItems.map((item) => (
                  <article className="tenant-news__item" key={idOf(item)}>
                    <div className="tenant-news__item-heading">
                      <div>
                        <span className="tenant-news__type">
                          {LOAI_BAI_VIET[item.loaiBaiViet] || 'Bài viết'}
                        </span>
                        <h3>{item.tieuDe}</h3>
                      </div>
                      <Status
                        value={item.ghimLenDau ? 'DA_DUYET' : 'DA_DANG'}
                        label={item.ghimLenDau ? 'Được ghim' : 'Đã đăng'}
                      />
                    </div>
                    {item.tomTat && <p className="tenant-news__summary">{item.tomTat}</p>}
                    {item.loaiBaiViet === 'SU_KIEN' &&
                      (item.ngayBatDauSuKien || item.ngayKetThucSuKien) && (
                        <div className="tenant-news__event-date">
                          <CalendarDays size={14} />
                          {item.ngayBatDauSuKien && (
                            <span>Bắt đầu {formatDate(item.ngayBatDauSuKien)}</span>
                          )}
                          {item.ngayKetThucSuKien && (
                            <span>Kết thúc {formatDate(item.ngayKetThucSuKien)}</span>
                          )}
                        </div>
                      )}
                    <details className="tenant-news__content">
                      <summary>{item.tomTat ? 'Đọc nội dung' : 'Xem nội dung'}</summary>
                      <p>{item.noiDung}</p>
                    </details>
                    <div className="cell-subtitle">
                      Đăng ngày {formatDate(item.ngayDang || item.createdAt)}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </section>
    </>
  );
}
