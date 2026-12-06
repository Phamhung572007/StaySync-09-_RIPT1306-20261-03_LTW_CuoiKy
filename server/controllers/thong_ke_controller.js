const mongoose = require('mongoose');
const HoaDon = require('../models/hoa_don');
const PhongTro = require('../models/phong_tro');
const DayTro = require('../models/day_tro');
const NguoiThue = require('../models/nguoi_thue');
const HopDong = require('../models/hop_dong');
const LichXem = require('../models/lich_xem');
const ChiSoDienNuoc = require('../models/chi_so_dien_nuoc');
const { guiThanhCong } = require('../utils/phan_hoi_api');
const { layNguoiDungId, taoLoiHttp } = require('../middleware/yeu_cau_quyen_chu_tro');
const { laySo } = require('../utils/chuan_hoa_so');
const { layPhanTrang } = require('../utils/phan_trang');
const { layPhongMap } = require('../utils/du_lieu_phong');

function layMocThang(nam, thang) {
  return new Date(Date.UTC(nam, thang - 1, 1));
}

async function tongQuan(req, res) {
  const chuTroId = new mongoose.Types.ObjectId(String(layNguoiDungId(req)));
  const batDauThang = layMocThang(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1);
  const ketThucThang = layMocThang(batDauThang.getUTCFullYear(), batDauThang.getUTCMonth() + 2);
  const [rooms, unpaid, paymentTotals, pendingVisits, contracts] = await Promise.all([
    PhongTro.find({ chuTroId }).select('trangThai').lean(),
    HoaDon.find({ chuTroId, trangThai: { $nin: ['DA_THANH_TOAN', 'HUY'] } })
      .select('tongTien daThanhToan')
      .lean(),
    HoaDon.aggregate([
      { $match: { chuTroId, trangThai: { $ne: 'HUY' } } },
      { $unwind: '$lichSuThanhToan' },
      { $match: { 'lichSuThanhToan.thanhToanLuc': { $gte: batDauThang, $lt: ketThucThang } } },
      { $group: { _id: null, doanhThu: { $sum: '$lichSuThanhToan.soTien' } } },
    ]),
    LichXem.countDocuments({ chuTroId, trangThai: 'CHO_XAC_NHAN' }),
    HopDong.find({ chuTroId, trangThai: 'HIEU_LUC' }).select('nguoiThueId danhSachNguoiO').lean(),
  ]);
  const occupiedRooms = rooms.filter((room) => room.trangThai === 'DANG_O').length;
  const tenantIds = new Set(
    contracts.flatMap((contract) =>
      [contract.nguoiThueId, ...(contract.danhSachNguoiO || [])].filter(Boolean).map(String),
    ),
  );
  const outstanding = unpaid.reduce(
    (sum, invoice) => sum + Math.max(0, invoice.tongTien - invoice.daThanhToan),
    0,
  );
  const revenue = paymentTotals[0]?.doanhThu || 0;
  return guiThanhCong(res, {
    message: 'Đã tải thống kê tổng quan.',
    data: {
      tongSoPhong: rooms.length,
      phongDangThue: occupiedRooms,
      phongTrong: rooms.filter((room) => room.trangThai === 'TRONG').length,
      phongBaoTri: rooms.filter((room) => room.trangThai === 'BAO_TRI').length,
      tyLeLapDay: rooms.length ? Math.round((occupiedRooms / rooms.length) * 1000) / 10 : 0,
      tongNguoiThueDangO: tenantIds.size,
      doanhThuThangNay: revenue,
      tongCongNo: outstanding,
      hoaDonConNo: unpaid.length,
      lichXemChoDuyet: pendingVisits,
    },
  });
}

async function doanhThu(req, res) {
  const nam = laySo(req.query.nam || new Date().getUTCFullYear(), 'Năm', { min: 2000, max: 2200 });
  const chuTroId = new mongoose.Types.ObjectId(String(layNguoiDungId(req)));
  const revenueByMonth = await HoaDon.aggregate([
    { $match: { chuTroId, trangThai: { $ne: 'HUY' } } },
    {
      $project: {
        payments: {
          $cond: [
            { $gt: [{ $size: { $ifNull: ['$lichSuThanhToan', []] } }, 0] },
            {
              $map: {
                input: '$lichSuThanhToan',
                as: 'payment',
                in: {
                  amount: '$$payment.soTien',
                  date: { $ifNull: ['$$payment.thanhToanLuc', '$ngayLap'] },
                  legacy: false,
                },
              },
            },
            {
              $cond: [
                { $gt: [{ $ifNull: ['$daThanhToan', 0] }, 0] },
                [
                  {
                    amount: '$daThanhToan',
                    date: { $ifNull: ['$updatedAt', '$ngayLap'] },
                    legacy: true,
                  },
                ],
                [],
              ],
            },
          ],
        },
      },
    },
    { $unwind: '$payments' },
    { $match: { $expr: { $eq: [{ $year: '$payments.date' }, nam] } } },
    {
      $group: {
        _id: { $month: '$payments.date' },
        doanhThu: { $sum: '$payments.amount' },
        soGiaoDich: { $sum: { $cond: ['$payments.legacy', 0, 1] } },
        hoaDonIds: { $addToSet: '$_id' },
      },
    },
    {
      $project: {
        _id: 0,
        thang: '$_id',
        doanhThu: 1,
        soGiaoDich: 1,
        soHoaDon: { $size: '$hoaDonIds' },
      },
    },
  ]);
  const rows = Array.from({ length: 12 }, (_, index) => ({
    thang: index + 1,
    doanhThu: 0,
    soGiaoDich: 0,
    soHoaDon: 0,
  }));
  for (const item of revenueByMonth)
    rows[item.thang - 1] = {
      thang: item.thang,
      doanhThu: item.doanhThu,
      soGiaoDich: item.soGiaoDich,
      soHoaDon: item.soHoaDon,
    };
  return guiThanhCong(res, {
    message: `Đã tải doanh thu năm ${nam}.`,
    data: rows,
    meta: { nam, donViTien: 'VND' },
  });
}

async function phongNoTien(req, res) {
  const chuTroId = new mongoose.Types.ObjectId(String(layNguoiDungId(req)));
  const byRoom = await HoaDon.aggregate([
    { $match: { chuTroId, trangThai: { $nin: ['DA_THANH_TOAN', 'HUY'] } } },
    {
      $addFields: {
        conNo: { $max: [0, { $subtract: ['$tongTien', { $ifNull: ['$daThanhToan', 0] }] }] },
      },
    },
    { $match: { conNo: { $gt: 0 } } },
    { $sort: { hanThanhToan: 1 } },
    {
      $group: {
        _id: '$phongTroId',
        soHoaDonConNo: { $sum: 1 },
        tongCongNo: { $sum: '$conNo' },
        hoaDons: {
          $push: {
            _id: '$_id',
            thang: '$thang',
            nam: '$nam',
            conNo: '$conNo',
            hanThanhToan: '$hanThanhToan',
            trangThai: '$trangThai',
          },
        },
      },
    },
    { $sort: { tongCongNo: -1 } },
  ]);
  const roomIds = byRoom.map((item) => item._id);
  const [map, tenants, readings] = await Promise.all([
    layPhongMap(roomIds),
    NguoiThue.find({ chuTroId, phongId: { $in: roomIds } })
      .select('phongId hoTen')
      .lean(),
    ChiSoDienNuoc.find({ chuTroId, phongTroId: { $in: roomIds } })
      .sort({ nam: -1, thang: -1 })
      .lean(),
  ]);
  const tenantMap = new Map();
  for (const tenant of tenants) {
    const key = String(tenant.phongId);
    tenantMap.set(key, [...(tenantMap.get(key) || []), tenant.hoTen].filter(Boolean));
  }
  const readingMap = new Map();
  for (const reading of readings) {
    const key = String(reading.phongTroId);
    if (!readingMap.has(key)) readingMap.set(key, reading);
  }
  const data = byRoom.map((item) => {
    const key = String(item._id);
    return {
      phongTroId: item._id,
      phong: map.get(key) || null,
      nguoiThue: tenantMap.get(key) || [],
      chiSoDienNuoc: readingMap.get(key) || null,
      soHoaDonConNo: item.soHoaDonConNo,
      tongCongNo: item.tongCongNo,
      hoaDons: item.hoaDons,
    };
  });
  return guiThanhCong(res, {
    message: 'Đã tải danh sách phòng còn nợ.',
    data,
    meta: { total: data.length },
  });
}

async function layBanDieuPhoiPhong(req, res) {
  const chuTroId = new mongoose.Types.ObjectId(String(layNguoiDungId(req)));
  const { page, limit, skip } = layPhanTrang(req.query);
  const filter = { chuTroId };
  if (req.query.dayTroId) {
    if (!mongoose.Types.ObjectId.isValid(req.query.dayTroId))
      throw taoLoiHttp(400, 'Mã dãy trọ không hợp lệ.');
    filter.dayTroId = new mongoose.Types.ObjectId(req.query.dayTroId);
  }
  if (req.query.tuKhoa || req.query['tu-khoa']) {
    const keyword = String(req.query.tuKhoa || req.query['tu-khoa'])
      .trim()
      .slice(0, 80);
    if (keyword) {
      const safeKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.soPhong = { $regex: safeKeyword, $options: 'i' };
    }
  }
  const [rooms, total] = await Promise.all([
    PhongTro.find(filter).sort({ dayTroId: 1, soPhong: 1 }).skip(skip).limit(limit).lean(),
    PhongTro.countDocuments(filter),
  ]);
  const roomIds = rooms.map((room) => room._id);
  if (!roomIds.length) {
    return guiThanhCong(res, {
      message: 'Chưa có phòng để theo dõi.',
      data: [],
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  }
  const dayIds = [
    ...new Map(
      rooms.filter((room) => room.dayTroId).map((room) => [String(room.dayTroId), room.dayTroId]),
    ).values(),
  ];
  const [buildings, tenants, readings, invoices] = await Promise.all([
    DayTro.find({ _id: { $in: dayIds }, chuTroId })
      .select('tenDayTro')
      .lean(),
    NguoiThue.find({ chuTroId, phongId: { $in: roomIds } })
      .select('phongId hoTen')
      .lean(),
    ChiSoDienNuoc.find({ chuTroId, phongTroId: { $in: roomIds } })
      .select('phongTroId thang nam ngayGhi dien.tieuThu nuoc.tieuThu')
      .sort({ nam: -1, thang: -1, ngayGhi: -1 })
      .lean(),
    HoaDon.find({
      chuTroId,
      phongTroId: { $in: roomIds },
      trangThai: { $nin: ['DA_THANH_TOAN', 'HUY'] },
    })
      .sort({ hanThanhToan: 1 })
      .select('phongTroId thang nam hanThanhToan trangThai tongTien daThanhToan')
      .lean(),
  ]);
  const buildingMap = new Map(
    buildings.map((building) => [String(building._id), building.tenDayTro]),
  );
  const tenantMap = new Map();
  for (const tenant of tenants) {
    const key = String(tenant.phongId);
    tenantMap.set(key, [...(tenantMap.get(key) || []), tenant.hoTen].filter(Boolean));
  }
  const readingMap = new Map();
  for (const reading of readings) {
    const key = String(reading.phongTroId);
    if (!readingMap.has(key)) readingMap.set(key, reading);
  }
  const invoiceMap = new Map();
  for (const invoice of invoices) {
    const key = String(invoice.phongTroId);
    const conNo = Math.max(0, invoice.tongTien - invoice.daThanhToan);
    invoiceMap.set(key, [
      ...(invoiceMap.get(key) || []),
      {
        _id: invoice._id,
        thang: invoice.thang,
        nam: invoice.nam,
        conNo,
        hanThanhToan: invoice.hanThanhToan,
        trangThai: invoice.trangThai,
      },
    ]);
  }
  const data = rooms.map((room) => {
    const key = String(room._id);
    const hoaDons = invoiceMap.get(key) || [];
    return {
      phongTroId: room._id,
      phong: room,
      tenDay: buildingMap.get(String(room.dayTroId)) || '',
      nguoiThue: tenantMap.get(key) || [],
      chiSoDienNuoc: readingMap.get(key) || null,
      soHoaDonConNo: hoaDons.length,
      tongCongNo: hoaDons.reduce((totalDue, invoice) => totalDue + invoice.conNo, 0),
      hoaDons,
    };
  });
  return guiThanhCong(res, {
    message: 'Đã tải bàn điều phối phòng.',
    data,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

module.exports = { tongQuan, doanhThu, phongNoTien, layBanDieuPhoiPhong };
