import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { ClipboardList, FilePenLine, RotateCcw, Save, Zap } from 'lucide-react';
import api from '../../services/api.js';
import { useSearchParams } from 'react-router-dom';
import {
  EmptyState,
  LoadingRows,
  Notice,
  PageHeader,
  SavingLabel,
} from '../../components/WorkspaceUI.jsx';
import {
  errorMessage,
  formatDate,
  formatMoney,
  formatNumber,
  idOf,
  periodOptions,
} from '../../utils/format.js';
import {
  clearBulkDraft,
  initializeBulkRows,
  setBulkMode,
  setBulkRowErrors,
  setMeterPeriod,
  updateBulkField,
} from '../../store/chiSoDienNuocSlice.js';

// Giá trị ban đầu cho form một phòng và từng hàng nhập chỉ số hàng loạt.
const INITIAL = { dienCu: '', dienMoi: '', nuocCu: '', nuocMoi: '', ghiChu: '' };
const toInput = (value) => (value == null ? '' : String(value));
const BULK_FIELDS = ['dienCu', 'dienMoi', 'nuocCu', 'nuocMoi'];

// Kiểm tra hàng nhập hàng loạt: đủ chỉ số, là số không âm và chỉ số mới không giảm.
function validateBulkRow(row) {
  if (BULK_FIELDS.every((field) => row[field] === '')) return {};
  const errors = {};
  for (const field of BULK_FIELDS) {
    const value = row[field];
    if (value === '') errors[field] = 'Bắt buộc nhập';
    else if (!Number.isFinite(Number(value)) || Number(value) < 0)
      errors[field] = 'Nhập số từ 0 trở lên';
  }
  if (!errors.dienCu && !errors.dienMoi && Number(row.dienMoi) < Number(row.dienCu))
    errors.dienMoi = 'Không nhỏ hơn chỉ số cũ';
  if (!errors.nuocCu && !errors.nuocMoi && Number(row.nuocMoi) < Number(row.nuocCu))
    errors.nuocMoi = 'Không nhỏ hơn chỉ số cũ';
  return errors;
}

// Các hàm dưới đây chuẩn hóa tên phòng/dãy để bộ lọc và bảng hiển thị thống nhất.
function roomName(room) {
  return room?.soPhong || room?.tenPhong || room?.maPhong || `Phòng ${idOf(room).slice(-5)}`;
}

function buildingName(room) {
  return typeof room?.dayTroId === 'object' ? room.dayTroId?.tenDayTro || '' : '';
}

function roomLabel(room) {
  const name = roomName(room);
  return `${buildingName(room) ? `${buildingName(room)} · ` : ''}${name.startsWith('Phòng ') ? name : `Phòng ${name}`}`;
}

export default function DienNuoc() {
  // Dữ liệu nhập hàng loạt nằm trong Redux để giữ bản nháp khi chuyển đổi giao diện.
  const dispatch = useDispatch();
  const {
    period,
    bulkMode: bulk,
    bulkRows,
    bulkErrors,
  } = useSelector((state) => state.chiSoDienNuoc);
  const [searchParams] = useSearchParams();
  const requestedRoomId = searchParams.get('phongTroId') || '';
  const [rooms, setRooms] = useState([]);
  const [records, setRecords] = useState([]);
  const [roomId, setRoomId] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('');
  const [form, setForm] = useState({ ...INITIAL });
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [roomError, setRoomError] = useState('');
  const [success, setSuccess] = useState('');

  // Lấy đồng thời danh sách chỉ số của kỳ và phòng hiện có.
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [readingResult, roomResult] = await Promise.allSettled([
      api.get(`/chi-so-dien-nuoc?thang=${period.thang}&nam=${period.nam}&limit=100`),
      api.get('/phong-tro?limit=100'),
    ]);
    if (readingResult.status === 'fulfilled') setRecords(readingResult.value.data || []);
    else setError(errorMessage(readingResult.reason, 'Không thể tải chỉ số điện nước.'));
    if (roomResult.status === 'fulfilled') {
      const list = roomResult.value.data || [];
      setRooms(list);
      setRoomError('');
      dispatch(initializeBulkRows(list.map(idOf)));
    } else {
      setRoomError(
        'Danh sách phòng chưa khả dụng. Cần API GET /phong-tro của module phòng trọ để nhập chỉ số theo phòng.',
      );
    }
    setLoading(false);
  }, [dispatch, period.nam, period.thang]);

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timerId);
  }, [load]);
  // Tạo tra cứu nhanh theo phòng và danh sách phòng/dãy phù hợp bộ lọc.
  const existing = useMemo(
    () => new Map(records.map((record) => [String(record.phongTroId), record])),
    [records],
  );
  const buildings = useMemo(() => {
    const unique = new Map();
    rooms.forEach((room) => {
      const id = idOf(room?.dayTroId);
      const name = buildingName(room);
      if (id && name) unique.set(id, name);
    });
    return [...unique]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [rooms]);
  const visibleRooms = useMemo(
    () =>
      buildingFilter ? rooms.filter((room) => idOf(room?.dayTroId) === buildingFilter) : rooms,
    [rooms, buildingFilter],
  );
  // Khi chọn phòng, nạp chỉ số đã lưu hoặc để trống form nếu chưa có bản ghi.
  const selectRoom = useCallback(
    (value) => {
      setRoomId(value);
      const room = rooms.find((item) => idOf(item) === value);
      if (room && idOf(room.dayTroId)) setBuildingFilter(idOf(room.dayTroId));
      const found = existing.get(value);
      setEditingId(found?._id || '');
      setForm(
        found
          ? {
              dienCu: toInput(found.dien?.chiSoCu),
              dienMoi: toInput(found.dien?.chiSoMoi),
              nuocCu: toInput(found.nuoc?.chiSoCu),
              nuocMoi: toInput(found.nuoc?.chiSoMoi),
              ghiChu: found.ghiChu || '',
            }
          : { ...INITIAL },
      );
    },
    [existing, rooms],
  );
  // Tự chọn phòng nếu trang được mở từ liên kết có tham số phongTroId.
  useEffect(() => {
    if (!requestedRoomId || !rooms.some((room) => idOf(room) === requestedRoomId)) return undefined;
    const timerId = window.setTimeout(() => selectRoom(requestedRoomId), 0);
    return () => window.clearTimeout(timerId);
  }, [requestedRoomId, rooms, records, selectRoom]);
  // Cập nhật form đơn; khi sửa hàng loạt thì lưu vào Redux và kiểm tra lại hàng đó.
  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updateBulk = (id, key, value) => {
    const nextRow = { ...(bulkRows[id] || INITIAL), [key]: value };
    dispatch(updateBulkField({ roomId: id, field: key, value }));
    dispatch(setBulkRowErrors({ roomId: id, errors: validateBulkRow(nextRow) }));
  };

  // Lưu chỉ số cho một phòng bằng cách tạo mới hoặc cập nhật bản ghi kỳ đó.
  async function submitSingle(event) {
    event.preventDefault();
    if (!roomId) return setError('Chọn phòng trước khi lưu chỉ số.');
    const payload = {
      phongTroId: roomId,
      ...period,
      ghiChu: form.ghiChu,
      dien: { chiSoCu: Number(form.dienCu), chiSoMoi: Number(form.dienMoi) },
      nuoc: { chiSoCu: Number(form.nuocCu), chiSoMoi: Number(form.nuocMoi) },
    };
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      if (editingId) await api.put(`/chi-so-dien-nuoc/${editingId}`, payload);
      else await api.post('/chi-so-dien-nuoc', payload);
      setSuccess(editingId ? 'Đã cập nhật chỉ số.' : 'Đã ghi chỉ số cho phòng.');
      await load();
    } catch (saveError) {
      setError(errorMessage(saveError, 'Không thể lưu chỉ số.'));
    } finally {
      setSaving(false);
    }
  }

  // Kiểm tra và gửi các hàng nhập hợp lệ; lỗi theo từng phòng được giữ lại để sửa.
  async function submitBulk(event) {
    event.preventDefault();
    const eligibleRooms = visibleRooms.filter((room) => !existing.has(idOf(room)));
    let hasErrors = false;
    eligibleRooms.forEach((room) => {
      const roomId = idOf(room);
      const errors = validateBulkRow(bulkRows[roomId] || INITIAL);
      dispatch(setBulkRowErrors({ roomId, errors }));
      if (Object.keys(errors).length) hasErrors = true;
    });
    if (hasErrors) {
      setError(
        'Kiểm tra các dòng được đánh dấu đỏ. Mỗi phòng cần đủ bốn chỉ số và chỉ số mới không được thấp hơn chỉ số cũ.',
      );
      return;
    }
    const items = eligibleRooms
      .filter((room) => {
        const row = bulkRows[idOf(room)] || INITIAL;
        return BULK_FIELDS.some((field) => row[field] !== '');
      })
      .map((room) => {
        const row = bulkRows[idOf(room)];
        return {
          phongTroId: idOf(room),
          ghiChu: row.ghiChu,
          dien: { chiSoCu: Number(row.dienCu), chiSoMoi: Number(row.dienMoi) },
          nuoc: { chiSoCu: Number(row.nuocCu), chiSoMoi: Number(row.nuocMoi) },
        };
      });
    if (!items.length) return setError('Nhập ít nhất một phòng trước khi lưu hàng loạt.');
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const response = await api.post('/chi-so-dien-nuoc/nhap-hang-loat', { ...period, items });
      setSuccess(response.message || `Đã nhập chỉ số cho ${items.length} phòng.`);
      dispatch(clearBulkDraft());
      await load();
    } catch (saveError) {
      const rowErrors = saveError.response?.data?.data?.errors || [];
      rowErrors.forEach((rowError) => {
        const roomId = rowError.phongTroId || idOf(eligibleRooms[(rowError.row || 0) - 1]);
        if (roomId) dispatch(setBulkRowErrors({ roomId, errors: { _row: rowError.message } }));
      });
      setError(errorMessage(saveError, 'Không thể nhập hàng loạt.'));
    } finally {
      setSaving(false);
    }
  }

  // Giao diện có bộ lọc kỳ/dãy, form nhập hàng loạt, form từng phòng và lịch sử.
  return (
    <section className="page">
      <PageHeader
        title="Chỉ số điện nước"
        description="Ghi nhận công tơ theo kỳ; đơn giá và tiền bậc thang được tính tại backend từ cấu hình trong Atlas."
        actions={
          <button className="button" onClick={load}>
            <RotateCcw size={14} /> Tải lại
          </button>
        }
      />
      {error && <Notice>{error}</Notice>}
      {success && (
        <Notice tone="success" onClose={() => setSuccess('')}>
          {success}
        </Notice>
      )}
      <div className="toolbar meter-toolbar">
        <label className="field-label">
          Kỳ ghi
          <select
            className="select"
            value={`${period.thang}-${period.nam}`}
            onChange={(event) => {
              const [thang, nam] = event.target.value.split('-').map(Number);
              dispatch(setMeterPeriod({ thang, nam }));
              setEditingId('');
              setRoomId('');
              setForm({ ...INITIAL });
            }}
          >
            {periodOptions(18).map((option) => (
              <option key={`${option.thang}-${option.nam}`} value={`${option.thang}-${option.nam}`}>
                Tháng {option.thang}/{option.nam}
              </option>
            ))}
          </select>
        </label>
        <label className="field-label">
          Dãy trọ
          <select
            className="select filter-select"
            value={buildingFilter}
            onChange={(event) => {
              const nextBuildingId = event.target.value;
              setBuildingFilter(nextBuildingId);
              if (
                nextBuildingId &&
                roomId &&
                idOf(rooms.find((room) => idOf(room) === roomId)?.dayTroId) !== nextBuildingId
              )
                selectRoom('');
            }}
          >
            <option value="">Tất cả dãy trọ</option>
            {buildings.map((building) => (
              <option key={building.id} value={building.id}>
                {building.name}
              </option>
            ))}
          </select>
        </label>
        <span className="toolbar-spacer" />
        <div className="segmented">
          <button
            type="button"
            className={!bulk ? 'is-active' : ''}
            onClick={() => dispatch(setBulkMode(false))}
          >
            <FilePenLine size={14} /> Từng phòng
          </button>
          <button
            type="button"
            className={bulk ? 'is-active' : ''}
            onClick={() => dispatch(setBulkMode(true))}
          >
            <ClipboardList size={14} /> Nhập hàng loạt
          </button>
        </div>
      </div>
      {roomError && <Notice tone="info">{roomError}</Notice>}
      <section className="panel meter-entry">
        <div className="panel__heading">
          <div>
            <h2>
              {bulk ? 'Nhập nhiều phòng' : editingId ? 'Cập nhật chỉ số phòng' : 'Ghi chỉ số phòng'}
            </h2>
            <p>Chỉ số mới phải lớn hơn hoặc bằng chỉ số cũ. Mỗi phòng chỉ ghi một lần trong kỳ.</p>
          </div>
          <span className="meter-heading-icon">
            <Zap size={17} />
          </span>
        </div>
        {bulk ? (
          <form className="panel__body" onSubmit={submitBulk}>
            {rooms.length === 0 ? (
              <EmptyState
                title="Chưa có phòng để nhập"
                detail="Kết nối API quản lý phòng trọ để tải danh sách phòng thuộc chủ trọ."
              />
            ) : (
              <>
                <p className="meter-filter-note">
                  Hiển thị {visibleRooms.length}/{rooms.length} phòng. Lưu hàng loạt chỉ áp dụng cho
                  các phòng đang hiển thị.
                </p>
                <div className="bulk-meter-table">
                  <div className="bulk-meter-head">
                    <span>Dãy trọ</span>
                    <span>Phòng</span>
                    <span>Điện cũ</span>
                    <span>Điện mới</span>
                    <span>Nước cũ</span>
                    <span>Nước mới</span>
                  </div>
                  {visibleRooms.map((room) => {
                    const id = idOf(room);
                    const values = bulkRows[id] || INITIAL;
                    const errors = bulkErrors[id] || {};
                    const alreadyRecorded = existing.has(id);
                    return (
                      <div
                        className={`bulk-meter-row${alreadyRecorded ? ' is-recorded' : ''}`}
                        key={id}
                      >
                        <div className="bulk-meter-location">
                          <b>{buildingName(room) || 'Chưa gán dãy'}</b>
                        </div>
                        <div className="bulk-meter-room">
                          <b>{roomName(room)}</b>
                          {alreadyRecorded && (
                            <small>Đã ghi kỳ này · dùng chế độ từng phòng để sửa</small>
                          )}
                          {errors._row && <small className="field-error">{errors._row}</small>}
                        </div>
                        {[
                          ['dienCu', 'Điện cũ'],
                          ['dienMoi', 'Điện mới'],
                          ['nuocCu', 'Nước cũ'],
                          ['nuocMoi', 'Nước mới'],
                        ].map(([key, label]) => (
                          <label className="meter-cell" key={key}>
                            <span className="sr-only">{label}</span>
                            <input
                              className="field"
                              aria-label={`${roomLabel(room)} · ${label}`}
                              aria-invalid={Boolean(errors[key] || errors._row)}
                              aria-describedby={errors[key] ? `${id}-${key}-error` : undefined}
                              type="number"
                              min="0"
                              step="any"
                              value={values[key]}
                              disabled={alreadyRecorded}
                              onChange={(event) => updateBulk(id, key, event.target.value)}
                            />
                            {errors[key] && (
                              <small className="field-error" id={`${id}-${key}-error`}>
                                {errors[key]}
                              </small>
                            )}
                          </label>
                        ))}
                      </div>
                    );
                  })}
                </div>
                <div className="form-actions">
                  <button className="button button--primary" disabled={saving}>
                    <Save size={14} /> Lưu chỉ số đã nhập
                  </button>
                  <SavingLabel active={saving} />
                </div>
              </>
            )}
          </form>
        ) : (
          <form className="panel__body meter-form" onSubmit={submitSingle}>
            <label className="field-label">
              Phòng
              <select
                className="select"
                value={roomId}
                onChange={(event) => selectRoom(event.target.value)}
                required
              >
                <option value="">Chọn phòng…</option>
                {visibleRooms.map((room) => (
                  <option key={idOf(room)} value={idOf(room)}>
                    {roomLabel(room)}
                    {existing.has(idOf(room)) ? ' · đã ghi' : ''}
                  </option>
                ))}
              </select>
            </label>
            <div className="meter-input-grid">
              <div className="meter-kind">
                <span className="meter-kind__title">
                  <Zap size={14} /> Điện (kWh)
                </span>
                <label className="field-label">
                  Chỉ số cũ
                  <input
                    className="field"
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.dienCu}
                    onChange={(event) => updateForm('dienCu', event.target.value)}
                  />
                </label>
                <label className="field-label">
                  Chỉ số mới
                  <input
                    className="field"
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.dienMoi}
                    onChange={(event) => updateForm('dienMoi', event.target.value)}
                  />
                </label>
              </div>
              <div className="meter-kind meter-kind--water">
                <span className="meter-kind__title">Nước (m³)</span>
                <label className="field-label">
                  Chỉ số cũ
                  <input
                    className="field"
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.nuocCu}
                    onChange={(event) => updateForm('nuocCu', event.target.value)}
                  />
                </label>
                <label className="field-label">
                  Chỉ số mới
                  <input
                    className="field"
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.nuocMoi}
                    onChange={(event) => updateForm('nuocMoi', event.target.value)}
                  />
                </label>
              </div>
            </div>
            <label className="field-label">
              Ghi chú
              <textarea
                className="textarea"
                maxLength={1000}
                value={form.ghiChu}
                onChange={(event) => updateForm('ghiChu', event.target.value)}
                placeholder="Ghi chú tình trạng đồng hồ…"
              />
            </label>
            <div className="form-actions">
              <button className="button button--primary" disabled={saving || !rooms.length}>
                <Save size={14} />
                {editingId ? 'Cập nhật chỉ số' : 'Lưu chỉ số'}
              </button>
              <SavingLabel active={saving} />
            </div>
          </form>
        )}
      </section>
      <section className="panel meter-history">
        <div className="panel__heading">
          <div>
            <h2>
              Lịch sử kỳ {period.thang}/{period.nam}
            </h2>
            <p>{records.length} phòng đã ghi nhận</p>
          </div>
        </div>
        <div className="panel__body--flush">
          {loading ? (
            <LoadingRows columns={7} />
          ) : records.length === 0 ? (
            <EmptyState
              title="Chưa có chỉ số trong kỳ"
              detail="Các bản ghi đã lưu trên MongoDB Atlas sẽ xuất hiện tại đây."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Phòng</th>
                    <th>Điện tiêu thụ</th>
                    <th>Tiền điện</th>
                    <th>Nước tiêu thụ</th>
                    <th>Tiền nước</th>
                    <th>Ngày ghi</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => {
                    const room = rooms.find((item) => idOf(item) === String(record.phongTroId)) ||
                      record.phong || { _id: record.phongTroId };
                    return (
                      <tr key={record._id}>
                        <td>
                          <div className="cell-title">{roomName(room)}</div>
                          {buildingName(room) && (
                            <small className="meter-history-building">{buildingName(room)}</small>
                          )}
                        </td>
                        <td>{formatNumber(record.dien?.tieuThu, 2)} kWh</td>
                        <td className="numeric">{formatMoney(record.dien?.thanhTien)}</td>
                        <td>{formatNumber(record.nuoc?.tieuThu, 2)} m³</td>
                        <td className="numeric">{formatMoney(record.nuoc?.thanhTien)}</td>
                        <td>{formatDate(record.ngayGhi)}</td>
                        <td>
                          <button
                            className="button button--small"
                            onClick={() => {
                              selectRoom(String(record.phongTroId));
                              document
                                .querySelector('.meter-entry')
                                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                          >
                            <FilePenLine size={13} /> Sửa
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </section>
  );
}
