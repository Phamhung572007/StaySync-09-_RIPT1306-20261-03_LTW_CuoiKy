const mongoose = require('mongoose');
const DichVu = require('../models/dich_vu');
const ChiSoDienNuoc = require('../models/chi_so_dien_nuoc');
const HopDong = require('../models/hop_dong');
const NguoiThue = require('../models/nguoi_thue');
const { taoLoiHttp } = require('../middleware/yeu_cau_quyen_chu_tro');

// Dịch vụ gom dữ liệu cần thiết để lập một hóa đơn tháng cho một phòng.
// Tạo bản chụp chỉ số/đơn giá để hóa đơn không đổi khi cấu hình giá được sửa sau này.
function snapshotDongHo(dongHo = {}) {
  return {
    chiSoCu: dongHo.chiSoCu || 0,
    chiSoMoi: dongHo.chiSoMoi || 0,
    tieuThu: dongHo.tieuThu || 0,
    donGia: dongHo.donGia || 0,
    soNguoiSuDung: dongHo.soNguoiSuDung || 0,
    soNguoiDinhMuc: dongHo.soNguoiDinhMuc || 1,
    heSoDinhMuc: dongHo.heSoDinhMuc || 1,
    cachApGia: dongHo.cachApGia || 'BAC_THANG',
    chiTietBac: (dongHo.chiTietBac || []).map((bac) => ({ ...bac.toObject?.() || bac })),
    ngayHieuLucGia: dongHo.ngayHieuLucGia || null,
    nguonGia: dongHo.nguonGia || '',
    giaChuaThue: dongHo.giaChuaThue !== false,
  };
}

// Lấy danh sách người thuê từ hợp đồng; nếu hợp đồng chưa liệt kê thì tìm hồ sơ theo phòng.
async function layNguoiO({ phongTroId, chuTroId, hopDong }) {
  const nguoiThueIds = [...new Set([
    hopDong?.nguoiThueId,
    ...(hopDong?.danhSachNguoiO || []),
  ].filter(Boolean).map(String))];

  if (nguoiThueIds.length) {
    return nguoiThueIds.map((id) => new mongoose.Types.ObjectId(id));
  }

  const hoSo = await NguoiThue.find({ chuTroId, phongId: phongTroId }).select('_id').lean();
  return hoSo.map((item) => item._id);
}

// Kiểm tra hợp đồng/chỉ số, chọn dịch vụ áp dụng và trả về dữ liệu hóa đơn hoàn chỉnh.
async function taoDuLieuHoaDon({ phong, chuTroId, thang, nam, ghiChu = '', hanThanhToan }) {
  // Đọc hợp đồng còn hiệu lực và chỉ số của cùng kỳ song song.
  const [hopDong, chiSo] = await Promise.all([
    HopDong.findOne({ chuTroId, phongTroId: phong._id, trangThai: 'HIEU_LUC' }).lean(),
    ChiSoDienNuoc.findOne({ chuTroId, phongTroId: phong._id, thang, nam }).lean(),
  ]);
  if (!hopDong) throw taoLoiHttp(422, `Phòng ${phong.soPhong || phong.tenPhong || ''} chưa có hợp đồng hiệu lực.`);
  if (!chiSo) throw taoLoiHttp(422, `Chưa có chỉ số điện nước của phòng ${phong.soPhong || phong.tenPhong || ''} trong kỳ này.`);

  const soNguoiSuDung = Math.max(1, Number(chiSo.dien?.soNguoiSuDung || chiSo.nuoc?.soNguoiSuDung || 1));
  // Ưu tiên giá riêng của dãy; dịch vụ chung chỉ dùng khi dãy chưa có cấu hình riêng.
  const dichVus = await DichVu.find({
    chuTroId,
    dangApDung: true,
    $or: [{ dayTroId: phong.dayTroId }, { dayTroId: null }],
  }).sort({ dayTroId: -1 }).lean();
  const daChon = new Map();
  for (const dichVu of dichVus) {
    const khoa = dichVu.maDichVu || String(dichVu._id);
    if (!daChon.has(khoa) || String(dichVu.dayTroId || '') === String(phong.dayTroId)) {
      daChon.set(khoa, dichVu);
    }
  }

  // Tính các dịch vụ khác điện/nước theo phòng hoặc theo số người đang ở.
  const cacKhoanThu = [...daChon.values()]
    .filter((dichVu) => !['DIEN', 'NUOC'].includes(dichVu.loaiDichVu))
    .map((dichVu) => {
      const cachTinh = dichVu.cachTinh || 'THEO_PHONG';
      const soLuong = cachTinh === 'THEO_NGUOI' ? soNguoiSuDung : 1;
      return {
        dichVuId: dichVu._id,
        maDichVu: dichVu.maDichVu,
        tenDichVu: dichVu.tenDichVu,
        donViTinh: dichVu.donViTinh,
        soLuong,
        donGia: dichVu.donGia,
      };
    });

  const tienDien = Number(chiSo.dien?.thanhTien || 0);
  const tienNuoc = Number(chiSo.nuoc?.thanhTien || 0);
  const tienPhong = Number(hopDong.giaThueChot ?? phong.giaThue ?? 0);
  if (tienPhong <= 0) throw taoLoiHttp(422, `Phòng ${phong.soPhong || ''} chưa có giá thuê hợp lệ.`);
  const hanMacDinh = new Date(nam, thang, 10);

  return {
    chuTroId,
    dayTroId: phong.dayTroId,
    phongTroId: phong._id,
    hopDongId: hopDong?._id || null,
    nguoiThueIds: await layNguoiO({ phongTroId: phong._id, chuTroId, hopDong }),
    chiSoDienNuocId: chiSo._id,
    thang,
    nam,
    hanThanhToan: hanThanhToan || hanMacDinh,
    tienPhong,
    tienDien,
    chiTietDien: snapshotDongHo(chiSo.dien),
    tienNuoc,
    chiTietNuoc: snapshotDongHo(chiSo.nuoc),
    cacKhoanThu,
    ghiChu,
    nguoiTaoId: chuTroId,
  };
}

module.exports = { taoDuLieuHoaDon };
