const express = require('express');
const router = express.Router();
const { xacThuc } = require('../middleware/xac_thuc');
const {
  guiMaDangKy,
  xacMinhDangKy,
  dangNhap,
  dangXuat,
} = require('../controllers/dang_nhap_controller');
const { doiMatKhau } = require('../controllers/tai_khoan_controller');
const { body, kiemTraDuLieu } = require('./hung_route_helpers');

const quyTacDangKy = [
  body('hoTen').trim().isLength({ min: 2, max: 120 }).withMessage('Họ tên cần từ 2 đến 120 ký tự.'),
  body('email').trim().isEmail().normalizeEmail().withMessage('Email không hợp lệ.'),
  body('matKhau')
    .isLength({ min: 8 })
    .bail()
    .custom((value) => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('Mật khẩu cần từ 8 ký tự và tối đa 72 byte.'),
  body('soDienThoai')
    .trim()
    .matches(/^(0|\+84)[0-9]{9,10}$/)
    .withMessage('Số điện thoại không hợp lệ.'),
  body('vaiTro')
    .optional()
    .isIn(['CHU_TRO', 'KHACH_THUE'])
    .withMessage('Vai trò đăng ký không hợp lệ.'),
  kiemTraDuLieu,
];

router.post('/dang-ky/gui-ma', quyTacDangKy, guiMaDangKy);
router.post(
  '/dang-ky/xac-minh',
  [
    body('email').trim().isEmail().normalizeEmail().withMessage('Email không hợp lệ.'),
    body('maXacMinh')
      .trim()
      .matches(/^\d{6}$/)
      .withMessage('Mã xác minh cần gồm 6 chữ số.'),
    kiemTraDuLieu,
  ],
  xacMinhDangKy,
);
router.post(
  '/dang-nhap',
  [
    body('email').trim().isEmail().normalizeEmail().withMessage('Email không hợp lệ.'),
    body('matKhau')
      .isLength({ min: 1 })
      .bail()
      .custom((value) => Buffer.byteLength(value, 'utf8') <= 72)
      .withMessage('Mật khẩu không hợp lệ.'),
    kiemTraDuLieu,
  ],
  dangNhap,
);
router.post('/dang-xuat', xacThuc, dangXuat);
router.put(
  '/doi-mat-khau',
  xacThuc,
  [
    body('matKhauCu')
      .isLength({ min: 1 })
      .bail()
      .custom((value) => Buffer.byteLength(value, 'utf8') <= 72),
    body('matKhauMoi')
      .isLength({ min: 8 })
      .bail()
      .custom((value) => Buffer.byteLength(value, 'utf8') <= 72)
      .withMessage('Mật khẩu mới cần từ 8 ký tự và tối đa 72 byte.'),
    kiemTraDuLieu,
  ],
  doiMatKhau,
);

module.exports = router;
