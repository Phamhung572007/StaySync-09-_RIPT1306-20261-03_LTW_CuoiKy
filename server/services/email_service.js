const nodemailer = require('nodemailer');

function taoLoiCauHinh() {
  const error = new Error('Thiếu cấu hình SMTP trong server/.env.');
  error.code = 'EMAIL_SMTP_CHUA_CAU_HINH';
  return error;
}

async function guiMaXacMinhEmail(email, maXacMinh) {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM;

  if (!host || !user || !pass || !from) throw taoLoiCauHinh();

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    requireTLS: port === 587,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  await transporter.sendMail({
    from,
    to: email,
    subject: 'Mã xác minh email - StaySync',
    text: [
      `Mã xác minh email StaySync của bạn là ${maXacMinh}.`,
      'Mã có hiệu lực trong 10 phút.',
      'Nếu bạn không tạo tài khoản, hãy bỏ qua email này.',
    ].join(' '),
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#18283f;line-height:1.6">
        <h2 style="color:#102b73">Xác minh email StaySync</h2>
        <p>Nhập mã sau vào trang đăng ký để xác minh địa chỉ email:</p>
        <p style="font-size:30px;font-weight:700;letter-spacing:8px;color:#102b73">${maXacMinh}</p>
        <p>Mã có hiệu lực trong <strong>10 phút</strong>. Nếu bạn không tạo tài khoản, hãy bỏ qua email này.</p>
      </div>
    `,
  });
}

module.exports = { guiMaXacMinhEmail };
