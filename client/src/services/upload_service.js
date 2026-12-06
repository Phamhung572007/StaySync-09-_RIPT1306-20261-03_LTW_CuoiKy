import api from './api';

// Xin chữ ký từ backend rồi tải ảnh trực tiếp lên Cloudinary.
// API secret không bao giờ được gửi xuống trình duyệt.
export const uploadNhieuAnhApi = async (danhSachFile) => {
  const files = Array.from(danhSachFile || []);
  if (files.length === 0) return { success: true, data: [] };
  if (files.length > 5) throw new Error('Mỗi lần chỉ tải tối đa 5 ảnh.');

  const urls = await Promise.all(
    files.map(async (file) => {
      if (!file.type.startsWith('image/')) throw new Error('Tệp được chọn không phải ảnh.');
      if (file.size > 5 * 1024 * 1024) throw new Error('Mỗi ảnh phải nhỏ hơn hoặc bằng 5 MB.');

      const response = await api.post('/upload/signature');
      const signature = response?.data;
      if (
        !signature?.cloudName ||
        !signature?.apiKey ||
        !signature?.timestamp ||
        !signature?.signature
      ) {
        throw new Error(
          'Backend chưa trả cấu hình tải ảnh hợp lệ. Hãy kiểm tra biến Cloudinary trên backend.',
        );
      }
      const formData = new FormData();
      formData.append('file', file);
      formData.append('api_key', signature.apiKey);
      formData.append('timestamp', String(signature.timestamp));
      formData.append('folder', signature.folder);
      formData.append('signature', signature.signature);

      const uploadResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/image/upload`,
        { method: 'POST', body: formData },
      );
      const uploadResult = await uploadResponse.json().catch(() => ({}));
      if (!uploadResponse.ok) {
        const cloudinaryMessage = uploadResult.error?.message;
        if (uploadResponse.status === 401) {
          throw new Error(
            [
              `Cloudinary từ chối xác thực${cloudinaryMessage ? `: ${cloudinaryMessage}` : '.'}`,
              'Kiểm tra CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY và CLOUDINARY_API_SECRET trong cấu hình backend Vercel,',
              'rồi deploy lại backend.',
            ].join(' '),
          );
        }
        throw new Error(
          cloudinaryMessage || `Cloudinary tải ảnh lên thất bại (HTTP ${uploadResponse.status}).`,
        );
      }
      if (!uploadResult.secure_url)
        throw new Error('Cloudinary không trả về đường dẫn ảnh. Vui lòng thử lại.');
      return uploadResult.secure_url;
    }),
  );

  return { success: true, data: urls };
};

//hàm tiện ích chuyển đường dẫn tương đối (/uploads/...) thành URL đầy đủ để gắn vào thẻ <img>
export const layUrlAnh = (duongDan) => {
  if (!duongDan) return '';
  if (duongDan.startsWith('http')) return duongDan;
  const serverUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(
    '/api',
    '',
  );
  return `${serverUrl}${duongDan}`;
};
