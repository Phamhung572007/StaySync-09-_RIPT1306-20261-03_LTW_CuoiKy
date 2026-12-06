import { useCallback, useEffect, useState } from 'react';
import { FileText, Pencil, Plus, RotateCcw, Send, Trash2, X } from 'lucide-react';
import api from '../../services/api.js';
import {
  EmptyState,
  LoadingRows,
  Notice,
  PageHeader,
  SavingLabel,
  Status,
} from '../../components/WorkspaceUI.jsx';
import { errorMessage, formatDate } from '../../utils/format.js';

// Trang quản lý bài viết và sự kiện do chủ trọ tạo, chỉnh sửa, đăng hoặc xóa.
// BLANK là dữ liệu mặc định cho biểu mẫu tạo mới.
const BLANK = {
  loaiBaiViet: 'TIN_TUC',
  tieuDe: '',
  tomTat: '',
  noiDung: '',
  anhDaiDien: '',
  tags: '',
  trangThai: 'NHAP',
  ngayBatDauSuKien: '',
  ngayKetThucSuKien: '',
};
// Chuyển bài viết từ API sang dạng phù hợp để hiển thị và sửa trong biểu mẫu.
const toForm = (item) =>
  item
    ? {
        ...BLANK,
        ...item,
        trangThai: item.trangThai === 'CHO_DUYET' ? 'DA_DANG' : item.trangThai,
        tags: (item.tags || []).join(', '),
        ngayBatDauSuKien: item.ngayBatDauSuKien
          ? new Date(item.ngayBatDauSuKien).toISOString().slice(0, 10)
          : '',
        ngayKetThucSuKien: item.ngayKetThucSuKien
          ? new Date(item.ngayKetThucSuKien).toISOString().slice(0, 10)
          : '',
      }
    : { ...BLANK };
const LEGACY_STATUS_LABEL = { DA_AN: 'Đã ẩn', TU_CHOI: 'Từ chối' };

// Quản lý trạng thái giao diện, tải danh sách và xử lý các thao tác CRUD bài viết.
export default function BangTin() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ ...BLANK });
  const [editingId, setEditingId] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishingId, setPublishingId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Tải các bài viết thuộc tài khoản chủ trọ hiện tại.
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/bai-viet/cua-toi?limit=100');
      setItems(response.data || []);
    } catch (loadError) {
      setError(errorMessage(loadError, 'Không thể tải bài viết.'));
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
  // Mở biểu mẫu trống khi tạo mới hoặc nạp dữ liệu bài viết khi chỉnh sửa.
  function start(item) {
    setEditingId(item?._id || '');
    setForm(toForm(item));
    setOpen(true);
    setError('');
    setSuccess('');
  }
  // Cập nhật trường đang nhập mà vẫn giữ nguyên các trường còn lại.
  function setField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  // Chuẩn hóa dữ liệu biểu mẫu rồi gọi API tạo mới hoặc cập nhật bài viết.
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    const payload = {
      ...form,
      tags: form.tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      ngayBatDauSuKien: form.ngayBatDauSuKien || null,
      ngayKetThucSuKien: form.ngayKetThucSuKien || null,
    };
    try {
      if (editingId) await api.put(`/bai-viet/${editingId}`, payload);
      else await api.post('/bai-viet', payload);
      setSuccess(editingId ? 'Đã cập nhật bài viết.' : 'Đã tạo bài viết.');
      setOpen(false);
      await load();
    } catch (saveError) {
      setError(errorMessage(saveError, 'Không thể lưu bài viết.'));
    } finally {
      setSaving(false);
    }
  }
  // Đổi trạng thái bài viết sang đã đăng để người thuê có thể xem.
  async function publish(item) {
    setPublishingId(item._id);
    setError('');
    setSuccess('');
    try {
      await api.put(`/bai-viet/${item._id}`, { trangThai: 'DA_DANG' });
      setSuccess(`Đã đăng “${item.tieuDe}”. Bài viết đã hiển thị trên bảng tin người thuê.`);
      await load();
    } catch (publishError) {
      setError(errorMessage(publishError, 'Không thể đăng bài viết.'));
    } finally {
      setPublishingId('');
    }
  }
  // Hỏi xác nhận trước khi xóa bài viết khỏi hệ thống.
  async function remove(item) {
    if (!window.confirm(`Xóa bài viết “${item.tieuDe}”?`)) return;
    setError('');
    setSuccess('');
    try {
      await api.delete(`/bai-viet/${item._id}`);
      setSuccess('Đã xóa bài viết.');
      await load();
    } catch (removeError) {
      setError(errorMessage(removeError, 'Không thể xóa bài viết.'));
    }
  }

  // Giao diện gồm khu vực tạo/sửa bài và danh sách bài đã lưu.
  return (
    <section className="page">
      <PageHeader
        title="Bảng tin & sự kiện"
        description="Lưu bài ở dạng nháp hoặc đăng trực tiếp để người thuê trong dãy nhận được tin tức và sự kiện."
        actions={
          <button className="button button--warm" onClick={() => start()}>
            <Plus size={14} /> Viết bài
          </button>
        }
      />
      {error && <Notice>{error}</Notice>}
      {success && (
        <Notice tone="success" onClose={() => setSuccess('')}>
          {success}
        </Notice>
      )}
      {open && (
        <section className="panel editor-panel">
          <div className="panel__heading">
            <div>
              <h2>{editingId ? 'Sửa bài viết' : 'Bài viết mới'}</h2>
              <p>
                Chọn đăng ngay để bài xuất hiện trên bảng tin người thuê; bản nháp chỉ lưu trong khu
                quản lý.
              </p>
            </div>
            <button className="icon-action" onClick={() => setOpen(false)} aria-label="Đóng">
              <X size={16} />
            </button>
          </div>
          <form className="panel__body editor-form" onSubmit={save}>
            <div className="form-grid form-grid--two">
              <label className="field-label">
                Loại bài
                <select
                  className="select"
                  value={form.loaiBaiViet}
                  onChange={(event) => setField('loaiBaiViet', event.target.value)}
                >
                  <option value="TIN_TUC">Tin tức</option>
                  <option value="SU_KIEN">Sự kiện</option>
                  <option value="CONG_DONG">Cộng đồng</option>
                </select>
              </label>
              <label className="field-label">
                Trạng thái
                <select
                  className="select"
                  value={form.trangThai}
                  onChange={(event) => setField('trangThai', event.target.value)}
                >
                  {!['NHAP', 'DA_DANG'].includes(form.trangThai) && (
                    <option value={form.trangThai}>
                      {LEGACY_STATUS_LABEL[form.trangThai] || form.trangThai}
                    </option>
                  )}
                  <option value="NHAP">Bản nháp</option>
                  <option value="DA_DANG">Đăng công khai</option>
                </select>
              </label>
              <label className="field-label form-span-two">
                Tiêu đề
                <input
                  className="field"
                  required
                  minLength="5"
                  maxLength="180"
                  value={form.tieuDe}
                  onChange={(event) => setField('tieuDe', event.target.value)}
                />
              </label>
              <label className="field-label form-span-two">
                Tóm tắt
                <input
                  className="field"
                  maxLength="500"
                  value={form.tomTat}
                  onChange={(event) => setField('tomTat', event.target.value)}
                />
              </label>
              <label className="field-label form-span-two">
                Nội dung
                <textarea
                  className="textarea editor-content"
                  required
                  minLength="10"
                  maxLength="50000"
                  value={form.noiDung}
                  onChange={(event) => setField('noiDung', event.target.value)}
                />
              </label>
              <label className="field-label">
                Ảnh đại diện (URL)
                <input
                  className="field"
                  type="url"
                  value={form.anhDaiDien}
                  onChange={(event) => setField('anhDaiDien', event.target.value)}
                />
              </label>
              <label className="field-label">
                Thẻ, cách nhau bằng dấu phẩy
                <input
                  className="field"
                  value={form.tags}
                  onChange={(event) => setField('tags', event.target.value)}
                  placeholder="thông báo, phòng trọ"
                />
              </label>
              {form.loaiBaiViet === 'SU_KIEN' && (
                <>
                  <label className="field-label">
                    Bắt đầu
                    <input
                      className="field"
                      type="date"
                      value={form.ngayBatDauSuKien || ''}
                      onChange={(event) => setField('ngayBatDauSuKien', event.target.value)}
                    />
                  </label>
                  <label className="field-label">
                    Kết thúc
                    <input
                      className="field"
                      type="date"
                      value={form.ngayKetThucSuKien || ''}
                      onChange={(event) => setField('ngayKetThucSuKien', event.target.value)}
                    />
                  </label>
                </>
              )}
            </div>
            <div className="form-actions">
              <button className="button button--primary" disabled={saving}>
                <Send size={14} />
                {form.trangThai === 'DA_DANG' ? 'Đăng bài' : 'Lưu bản nháp'}
              </button>
              <button type="button" className="button" onClick={() => setOpen(false)}>
                Đóng
              </button>
              <SavingLabel active={saving} />
            </div>
          </form>
        </section>
      )}
      <section className="panel">
        <div className="panel__heading">
          <div>
            <h2>Bài viết của tôi</h2>
            <p>{items.length} bài viết · sắp xếp theo lần cập nhật.</p>
          </div>
          <button className="icon-action" aria-label="Tải lại" onClick={load}>
            <RotateCcw size={15} />
          </button>
        </div>
        <div className="panel__body--flush">
          {loading ? (
            <LoadingRows columns={5} />
          ) : items.length === 0 ? (
            <EmptyState
              title="Chưa có bài viết"
              detail="Tạo bản nháp hoặc đăng trực tiếp tin tức, sự kiện để người thuê đọc."
              action={
                <button className="button button--primary" onClick={() => start()}>
                  <Plus size={14} /> Viết bài
                </button>
              }
            />
          ) : (
            <div className="article-list">
              {items.map((item) => (
                <article className="article-row" key={item._id}>
                  <div className="article-mark">
                    <FileText size={17} />
                  </div>
                  <div className="article-main">
                    <div className="article-title">
                      <h3>{item.tieuDe}</h3>
                      <Status value={item.trangThai} />
                    </div>
                    <p>{item.tomTat || item.noiDung?.slice(0, 180)}</p>
                    <div className="cell-subtitle">
                      {item.loaiBaiViet?.replaceAll('_', ' ')} · Cập nhật{' '}
                      {formatDate(item.updatedAt)}
                      {item.ngayBatDauSuKien
                        ? ` · Sự kiện ${formatDate(item.ngayBatDauSuKien)}`
                        : ''}
                    </div>
                  </div>
                  <div className="row-actions">
                    {['NHAP', 'CHO_DUYET'].includes(item.trangThai) && (
                      <button
                        className="button button--small button--primary"
                        disabled={publishingId === item._id}
                        onClick={() => publish(item)}
                      >
                        <Send size={13} />
                        {publishingId === item._id ? 'Đang đăng…' : 'Đăng bài'}
                      </button>
                    )}
                    <button
                      className="icon-action"
                      aria-label={`Sửa ${item.tieuDe}`}
                      onClick={() => start(item)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      className="icon-action icon-action--danger"
                      aria-label={`Xóa ${item.tieuDe}`}
                      onClick={() => remove(item)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </section>
  );
}
