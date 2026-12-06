const express = require('express');
const c = require('../controllers/lich_xem_controller');
const {
  body,
  param,
  kiemTraDuLieu,
  yeuCauDangNhap,
  xacThucTuyChon,
} = require('./hung_route_helpers');

const router = express.Router();
router.get('/', yeuCauDangNhap, c.layDanhSach);
router.get(
  '/:maLichXem',
  yeuCauDangNhap,
  [param('maLichXem').isMongoId().withMessage('Mã lịch xem không hợp lệ.'), kiemTraDuLieu],
  c.layChiTiet,
);
router.post(
  '/',
  xacThucTuyChon,
  [
    body('phongTroId').isMongoId().withMessage('Mã phòng không hợp lệ.'),
    body('tinDangId').optional().isMongoId().withMessage('Mã tin đăng không hợp lệ.'),
    body('thoiGianMongMuon').isISO8601().withMessage('Thời gian mong muốn không hợp lệ.'),
    body('hoTenKhach').optional().trim().isLength({ min: 2, max: 120 }),
    body('soDienThoaiKhach')
      .optional()
      .trim()
      .matches(/^[0-9+() .-]{8,20}$/),
    body('ghiChuNguoiDat').optional().isString().isLength({ max: 1000 }),
    kiemTraDuLieu,
  ],
  c.taoMoi,
);
router.patch(
  '/:maLichXem/duyet',
  yeuCauDangNhap,
  [
    param('maLichXem').isMongoId().withMessage('Mã lịch xem không hợp lệ.'),
    body('thoiGianDaDuyet').optional().isISO8601(),
    kiemTraDuLieu,
  ],
  c.duyet,
);
router.patch(
  '/:maLichXem/doi-lich',
  yeuCauDangNhap,
  [
    param('maLichXem').isMongoId().withMessage('Mã lịch xem không hợp lệ.'),
    body('thoiGianDeXuat').optional().isISO8601(),
    body('thoiGianMongMuon').optional().isISO8601(),
    body('xacNhan').optional().isBoolean(),
    kiemTraDuLieu,
  ],
  c.doiLich,
);
router.patch(
  '/:maLichXem/huy',
  yeuCauDangNhap,
  [param('maLichXem').isMongoId().withMessage('Mã lịch xem không hợp lệ.'), kiemTraDuLieu],
  c.huy,
);

module.exports = router;
