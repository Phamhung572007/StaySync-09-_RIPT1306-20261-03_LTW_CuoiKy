const ChiSoDienNuoc = require('../models/chi_so_dien_nuoc');
const DichVu = require('../models/dich_vu');
const HopDong = require('../models/hop_dong');
const NguoiThue = require('../models/nguoi_thue');
const { taoLoiHttp } = require('../middleware/yeu_cau_quyen_chu_tro');

// Tạo dữ liệu giá điện/nước cho một lần ghi chỉ số theo cấu hình dịch vụ hiện hành.
// Đếm người theo hợp đồng có hiệu lực, rồi dùng hồ sơ người thuê làm phương án dự phòng.
async function demNguoiDangO(phongTroId) {
  const hopDong = await HopDong.findOne({ phongTroId, trangThai: 'HIEU_LUC' })
    .select('nguoiThueId danhSachNguoiO').lean();
  const nguoiThueIds = new Set([
    hopDong?.nguoiThueId,
    ...(hopDong?.danhSachNguoiO || []),
  ].filter(Boolean).map(String));
  const soNguoi = nguoiThueIds.size || await NguoiThue.countDocuments({ phongId: phongTroId });
  return Math.max(1, soNguoi);
}

// Ưu tiên cấu hình riêng của dãy; nếu không có thì lấy cấu hình chung của chủ trọ.
async function layCauHinhDichVu({ chuTroId, dayTroId, loaiDichVu }) {
  const dieuKien = { chuTroId, loaiDichVu, dangApDung: true };
  if (dayTroId) {
    const riengDay = await DichVu.findOne({ ...dieuKien, dayTroId }).lean();
    if (riengDay) return riengDay;
  }
  return DichVu.findOne({ ...dieuKien, dayTroId: null }).lean();
}

// Ghép chỉ số người dùng với đơn giá, bậc giá và hệ số định mức để tính tiền sau đó.
async function taoDongHo({ chuTroId, phongTroId, dayTroId, loaiDichVu, duLieu }) {
  const cauHinh = await layCauHinhDichVu({ chuTroId, dayTroId, loaiDichVu });
  if (!cauHinh) {
    throw taoLoiHttp(422, `Chưa cấu hình đơn giá ${loaiDichVu === 'DIEN' ? 'điện' : 'nước'} áp dụng cho dãy trọ này.`);
  }

  // Hệ số định mức tùy theo cách cấu hình: theo người, hộ hoặc đồng hồ mỗi tháng.
  const soNguoiSuDung = await demNguoiDangO(phongTroId);
  const donViDinhMuc = cauHinh.donViDinhMuc || 'DONG_HO_THANG';
  const heSoDinhMuc = donViDinhMuc === 'NGUOI_THANG'
    ? soNguoiSuDung
    : (loaiDichVu === 'DIEN' && donViDinhMuc === 'HO_DINH_MUC'
      ? Math.max(0.25, soNguoiSuDung / 4)
      : 1);

  return {
    chiSoCu: Number(duLieu?.chiSoCu),
    chiSoMoi: Number(duLieu?.chiSoMoi),
    donGia: Number(cauHinh.donGia) || 0,
    soNguoiSuDung,
    soNguoiDinhMuc: heSoDinhMuc,
    heSoDinhMuc,
    cachApGia: cauHinh.cachApGia || 'BAC_THANG',
    bacGia: (cauHinh.bacGia || []).map((bac) => ({
      bac: bac.bac,
      nguongTu: bac.nguongTu,
      nguongDen: bac.nguongDen,
      donGia: bac.donGia,
    })),
    ngayHieuLucGia: cauHinh.ngayHieuLucGia || null,
    nguonGia: cauHinh.nguonGia || '',
    giaChuaThue: cauHinh.giaChuaThue !== false,
  };
}

module.exports = { taoDongHo, layCauHinhDichVu };
