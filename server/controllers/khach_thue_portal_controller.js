const mongoose = require('mongoose');
const NguoiThue = require('../models/nguoi_thue');
const HopDong = require('../models/hop_dong');
const PhongTro = require('../models/phong_tro');
const HoaDon = require('../models/hoa_don');
const { guiThanhCong } = require('../utils/phan_hoi_api');
const { taoLoiHttp } = require('../middleware/yeu_cau_quyen_chu_tro');

const truongHoaDon = [
  'phongTroId hopDongId nguoiThueIds thang nam hanThanhToan tienPhong tienDien tienNuoc',
  'chiTietDien chiTietNuoc cacKhoanThu giamTru tongTien daThanhToan',
  'lichSuThanhToan trangThai ngayLap',
].join(' ');

async function layLienKetNguoiThue(req) {
  const nguoiDungId = new mongoose.Types.ObjectId(String(req.user._id));
  const hoSoNguoiThue = await NguoiThue.find({ nguoiDungId })
    .select('_id chuTroId phongId hoTen trangThaiTamTru ngayHetHanTamTru')
    .lean();
  const tenantIds = hoSoNguoiThue.map((item) => item._id);
  const chuTroIds = [...new Set(hoSoNguoiThue.map((item) => String(item.chuTroId)))];
  const hopDongs = tenantIds.length
    ? await HopDong.find({
        chuTroId: { $in: chuTroIds },
        $or: [{ nguoiThueId: { $in: tenantIds } }, { danhSachNguoiO: { $in: tenantIds } }],
      })
        .select(
          'chuTroId phongTroId nguoiThueId danhSachNguoiO ngayBatDau ngayKetThuc giaThueChot tienCoc trangThai',
        )
        .sort({ ngayBatDau: -1 })
        .lean()
    : [];
  return { hoSoNguoiThue, tenantIds, chuTroIds, hopDongs };
}

async function layDuLieuCuaToi(req, res) {
  const { hoSoNguoiThue, tenantIds, chuTroIds, hopDongs } = await layLienKetNguoiThue(req);

  const hopDongHieuLuc = hopDongs.find((item) => item.trangThai === 'HIEU_LUC') || null;
  const tenantChinh =
    hoSoNguoiThue.find(
      (item) =>
        hopDongHieuLuc &&
        (String(item._id) === String(hopDongHieuLuc.nguoiThueId) ||
          (hopDongHieuLuc.danhSachNguoiO || []).some((id) => String(id) === String(item._id))),
    ) ||
    hoSoNguoiThue[0] ||
    null;
  const phongId = hopDongHieuLuc?.phongTroId || tenantChinh?.phongId || null;
  const phong = phongId
    ? await PhongTro.findOne({ _id: phongId, chuTroId: tenantChinh?.chuTroId })
        .select('soPhong tang giaThue dienTich trangThai dayTroId')
        .populate('dayTroId', 'tenDayTro diaChi')
        .lean()
    : null;

  const hopDongIds = hopDongs.map((item) => item._id);
  const dieuKienHoaDon = [];
  if (tenantIds.length) dieuKienHoaDon.push({ nguoiThueIds: { $in: tenantIds } });
  if (hopDongIds.length) dieuKienHoaDon.push({ hopDongId: { $in: hopDongIds } });
  const hoaDon = dieuKienHoaDon.length
    ? await HoaDon.find({ chuTroId: { $in: chuTroIds }, $or: dieuKienHoaDon })
        .select(truongHoaDon)
        .sort({ nam: -1, thang: -1 })
        .lean()
    : [];

  return guiThanhCong(res, {
    message: 'Đã tải thông tin cổng người thuê.',
    data: {
      nguoiThue: tenantChinh,
      phong,
      hopDong: hopDongHieuLuc,
      hoaDon,
    },
  });
}

async function layHoaDonChiTietCuaToi(req, res) {
  const hoaDon = await HoaDon.findById(req.params.maHoaDon).select(truongHoaDon).lean();
  if (!hoaDon) throw taoLoiHttp(404, 'Không tìm thấy hóa đơn.');

  const { tenantIds, chuTroIds, hopDongs } = await layLienKetNguoiThue(req);
  const tenantSet = new Set(tenantIds.map(String));
  const contractSet = new Set(hopDongs.map((item) => String(item._id)));
  const roomSet = new Set(hopDongs.map((item) => String(item.phongTroId)));
  const ownerSet = new Set(chuTroIds);
  const ownsInvoice =
    ownerSet.has(String(hoaDon.chuTroId)) &&
    ((hoaDon.nguoiThueIds || []).some((id) => tenantSet.has(String(id))) ||
      (hoaDon.hopDongId && contractSet.has(String(hoaDon.hopDongId))) ||
      roomSet.has(String(hoaDon.phongTroId)));
  if (!ownsInvoice) throw taoLoiHttp(403, 'Bạn không có quyền xem hóa đơn của phòng này.');

  return guiThanhCong(res, { message: 'Đã tải chi tiết hóa đơn của bạn.', data: hoaDon });
}

module.exports = { layDuLieuCuaToi, layHoaDonChiTietCuaToi };
