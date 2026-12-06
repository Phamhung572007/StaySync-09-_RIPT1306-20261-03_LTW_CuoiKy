const mongoose = require('mongoose');
const ThongBao = require('../models/thong_bao');
const NguoiThue = require('../models/nguoi_thue');

async function guiThongBao({
  nguoiNhanIds,
  nguoiGuiId = null,
  loaiThongBao,
  tieuDe,
  noiDung,
  duongDan,
  doiTuongModel,
  doiTuongId,
}) {
  const ids = [...new Set((nguoiNhanIds || []).filter(Boolean).map(String))].filter((id) =>
    mongoose.Types.ObjectId.isValid(id),
  );
  if (!ids.length) return;
  try {
    await ThongBao.insertMany(
      ids.map((id) => ({
        nguoiNhanId: id,
        nguoiGuiId,
        loaiThongBao,
        tieuDe,
        noiDung,
        duongDan: duongDan || '',
        doiTuongModel,
        doiTuongId,
      })),
      { ordered: false },
    );
  } catch (error) {
    console.error('Không thể lưu thông báo liên quan:', error.message);
  }
}

async function layTaiKhoanNguoiThue(nguoiThueIds = []) {
  const ids = nguoiThueIds
    .map((id) =>
      mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(String(id)) : null,
    )
    .filter(Boolean);
  if (!ids.length) return [];
  const records = await NguoiThue.find({ _id: { $in: ids }, nguoiDungId: { $ne: null } })
    .select('nguoiDungId')
    .lean();
  return records.map((record) => record.nguoiDungId);
}

module.exports = { guiThongBao, layTaiKhoanNguoiThue };
