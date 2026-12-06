import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft, Banknote, Bell, CalendarClock, Check, CheckCheck,
  ExternalLink, FileText, MessageSquareText, RotateCcw, Star,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import api from '../../services/api.js'
import { useAuth } from '../../contexts/useAuth.js'
import PublicNavbar from '../../components/PublicNavbar.jsx'
import { EmptyState, LoadingRows, Notice, PageHeader, Status } from '../../components/WorkspaceUI.jsx'
import { errorMessage, formatDate, idOf } from '../../utils/format.js'
import './ThongBao.css'

// Trang thông báo dùng chung, thay đổi nhãn và đường quay lại theo vai trò tài khoản.
const LOAI_THONG_BAO_LABELS = {
  HOA_DON_MOI: 'Hóa đơn mới',
  THANH_TOAN: 'Thanh toán',
  LICH_XEM: 'Lịch xem phòng',
  DANH_GIA: 'Đánh giá phòng',
  HOP_DONG: 'Hợp đồng',
  TIN_DANG: 'Bảng tin',
  SUA_CHUA: 'Sửa chữa',
  HE_THONG: 'Hệ thống',
}

// Chọn biểu tượng phù hợp với nhóm thông báo (hóa đơn, sửa chữa, tin tức...).
function NotificationIcon({ type }) {
  const Icon = type === 'HOA_DON_MOI' || type === 'THANH_TOAN'
    ? Banknote
    : type === 'LICH_XEM'
      ? CalendarClock
      : type === 'DANH_GIA'
        ? Star
        : type === 'HOP_DONG'
          ? FileText
          : type === 'TIN_DANG'
            ? MessageSquareText
            : Bell
  return <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
}

export default function ThongBao() {
  // State lưu thông báo, số chưa đọc, bộ lọc và trạng thái xử lý.
  const { user } = useAuth()
  const laKhachThue = user?.vaiTro === 'KHACH_THUE'

  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)
  const [onlyUnread, setOnlyUnread] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Tải danh sách thông báo và tổng số chưa đọc cùng lúc.
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const [listResult, unreadResult] = await Promise.allSettled([
      api.get(`/thong-bao?limit=100${onlyUnread ? '&chuaDoc=true' : ''}`),
      api.get('/thong-bao/chua-doc'),
    ])
    if (listResult.status === 'fulfilled') setItems(listResult.value.data || [])
    else setError(errorMessage(listResult.reason, 'Không thể tải thông báo.'))
    if (unreadResult.status === 'fulfilled') setUnread(unreadResult.value.data?.total || 0)
    setLoading(false)
  }, [onlyUnread])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  // Đánh dấu một thông báo đã đọc và báo cho biểu tượng chuông cập nhật số đếm.
  async function markRead(item) {
    setBusyId(item._id)
    setError('')
    setSuccess('')
    try {
      await api.patch(`/thong-bao/${item._id}/da-doc`)
      window.dispatchEvent(new Event('staysync:notifications-updated'))
      setSuccess('Đã đánh dấu thông báo đã đọc.')
      await load()
    } catch (actionError) {
      setError(errorMessage(actionError, 'Không thể cập nhật thông báo.'))
    } finally {
      setBusyId('')
    }
  }

  // Đánh dấu tất cả thông báo đã đọc, rồi đồng bộ lại danh sách và số chưa đọc.
  async function markAll() {
    if (!unread) return
    setBusyId('all')
    setError('')
    setSuccess('')
    try {
      const response = await api.patch('/thong-bao/da-doc-tat-ca')
      window.dispatchEvent(new Event('staysync:notifications-updated'))
      setSuccess(response.message || 'Đã đánh dấu toàn bộ thông báo đã đọc.')
      await load()
    } catch (actionError) {
      setError(errorMessage(actionError, 'Không thể cập nhật thông báo.'))
    } finally {
      setBusyId('')
    }
  }

  // Giao diện gồm thanh tiêu đề, bộ lọc chưa đọc và danh sách liên kết thông báo.
  return (
    <>
      {laKhachThue && <PublicNavbar active="workspace" />}
      <section className={laKhachThue ? 'page tenant-subpage tenant-notifications' : 'page'}>
        {laKhachThue && (
          <Link className="tenant-subpage__back" to="/khach-thue">
            <ArrowLeft size={15} aria-hidden="true" /> Quay lại không gian người thuê
          </Link>
        )}

        <PageHeader
          title="Hộp thư thông báo"
          description="Cập nhật hóa đơn, thanh toán, lịch xem phòng, sửa chữa và tin tức từ chủ trọ."
          actions={
            <>
              <button className="button" type="button" onClick={load}>
                <RotateCcw size={14} /> Tải lại
              </button>
              <button className="button button--primary" type="button" disabled={!unread || busyId === 'all'} onClick={markAll}>
                <CheckCheck size={14} /> Đánh dấu tất cả đã đọc
              </button>
            </>
          }
        />

        {error && <Notice>{error}</Notice>}
        {success && <Notice tone="success" onClose={() => setSuccess('')}>{success}</Notice>}

        <div className="notification-summary">
          <span className="notification-summary__icon"><Bell size={17} /></span>
          <div>
            <b>{unread} thông báo chưa đọc</b>
            <span>Nhấn vào biểu tượng liên kết bên phải từng mục để xem chi tiết</span>
          </div>
          <span className="toolbar-spacer" />
          <label className="toggle-filter">
            <input
              type="checkbox"
              checked={onlyUnread}
              onChange={(event) => setOnlyUnread(event.target.checked)}
            />
            Chỉ chưa đọc
          </label>
        </div>

        <section className="panel">
          <div className="panel__heading">
            <div>
              <h2>{onlyUnread ? 'Thông báo chưa đọc' : 'Tất cả thông báo'}</h2>
              <p>{items.length} mục gần đây</p>
            </div>
          </div>

          <div className="panel__body--flush">
            {loading ? (
              <LoadingRows columns={4} />
            ) : items.length === 0 ? (
              <EmptyState
                title={onlyUnread ? 'Đã đọc hết thông báo' : 'Hộp thư đang trống'}
                detail={onlyUnread ? 'Không có thông báo chưa đọc.' : 'Thông báo hệ thống sẽ xuất hiện tại đây khi có hoạt động mới.'}
              />
            ) : (
              <div className="notification-list">
                {items.map((item) => (
                  <article
                    className={`notification-row${item.daDocLuc ? '' : ' notification-row--unread'}`}
                    key={idOf(item)}
                  >
                    <span className="notification-type"><NotificationIcon type={item.loaiThongBao} /></span>
                    <div className="notification-main">
                      <div className="notification-title">
                        <h3>{item.tieuDe}</h3>
                        {!item.daDocLuc && <Status value="CHUA_THANH_TOAN" label="Mới" />}
                      </div>
                      <p>{item.noiDung}</p>
                      <div className="cell-subtitle">
                        {formatDate(item.createdAt, { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        {' · '}
                        {LOAI_THONG_BAO_LABELS[item.loaiThongBao] || 'Thông báo'}
                      </div>
                    </div>
                    <div className="notification-actions">
                      {item.duongDan && (
                        <Link className="icon-action" aria-label="Mở liên kết" title="Xem chi tiết" to={item.duongDan}>
                          <ExternalLink size={15} />
                        </Link>
                      )}
                      {!item.daDocLuc && (
                        <button
                          className="icon-action"
                          type="button"
                          aria-label="Đánh dấu đã đọc"
                          title="Đánh dấu đã đọc"
                          onClick={() => markRead(item)}
                          disabled={busyId === item._id}
                        >
                          <Check size={15} />
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </section>
    </>
  )
}
