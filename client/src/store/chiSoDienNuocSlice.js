import { createSlice } from '@reduxjs/toolkit'

// Redux slice giữ kỳ ghi điện nước và dữ liệu/báo lỗi của chế độ nhập hàng loạt.
const now = new Date()
const taoDongTrong = () => ({ dienCu: '', dienMoi: '', nuocCu: '', nuocMoi: '', ghiChu: '' })

const chiSoDienNuocSlice = createSlice({
  name: 'chiSoDienNuoc',
  initialState: {
    period: { thang: now.getMonth() + 1, nam: now.getFullYear() },
    bulkMode: false,
    bulkRows: {},
    bulkErrors: {},
  },
  reducers: {
    // Đổi tháng/năm thì xóa nháp cũ để tránh nhập nhầm dữ liệu giữa các kỳ.
    setMeterPeriod(state, action) {
      state.period = action.payload
      state.bulkRows = {}
      state.bulkErrors = {}
    },
    // Bật/tắt giao diện nhập hàng loạt.
    setBulkMode(state, action) {
      state.bulkMode = action.payload
    },
    // Tạo hàng nháp cho các phòng mới xuất hiện mà vẫn giữ nội dung đã nhập.
    initializeBulkRows(state, action) {
      const rows = {}
      for (const roomId of action.payload) rows[roomId] = state.bulkRows[roomId] || taoDongTrong()
      state.bulkRows = rows
    },
    // Cập nhật một ô chỉ số trong hàng của phòng tương ứng.
    updateBulkField(state, action) {
      const { roomId, field, value } = action.payload
      state.bulkRows[roomId] ||= taoDongTrong()
      state.bulkRows[roomId][field] = value
    },
    // Lưu hoặc xóa thông báo lỗi gắn riêng với một phòng.
    setBulkRowErrors(state, action) {
      const { roomId, errors } = action.payload
      if (Object.keys(errors).length) state.bulkErrors[roomId] = errors
      else delete state.bulkErrors[roomId]
    },
    // Xóa toàn bộ bản nháp sau khi người dùng hoàn tất hoặc hủy nhập.
    clearBulkDraft(state) {
      state.bulkRows = {}
      state.bulkErrors = {}
    },
  },
})

export const {
  setMeterPeriod,
  setBulkMode,
  initializeBulkRows,
  updateBulkField,
  setBulkRowErrors,
  clearBulkDraft,
} = chiSoDienNuocSlice.actions

export default chiSoDienNuocSlice.reducer
