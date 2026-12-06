import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import './DiscoveryLocationFilters.css';

const API_GEO = 'https://provinces.open-api.vn/api/v2';
let danhSachTinhRequest;

function tenNgan(ten) {
  return String(ten || '')
    .replace(/^(tỉnh|thành phố)\s+/i, '')
    .trim();
}

async function layJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Không thể tải danh sách địa điểm.');
  return response.json();
}

function layDanhSachTinh() {
  if (!danhSachTinhRequest) {
    danhSachTinhRequest = layJson(`${API_GEO}/?depth=2`).catch((error) => {
      danhSachTinhRequest = null;
      throw error;
    });
  }
  return danhSachTinhRequest;
}

export default function DiscoveryLocationFilters({
  province,
  ward,
  onProvinceChange,
  onWardChange,
}) {
  const [provinces, setProvinces] = useState([]);
  const [loadingProvinces, setLoadingProvinces] = useState(true);
  const [provinceLoadFailed, setProvinceLoadFailed] = useState(false);
  const selectedProvince = provinces.find((item) => tenNgan(item.name) === province);
  const wards = selectedProvince?.wards || [];
  const loadingWards = Boolean(province && loadingProvinces);
  const loadError = provinceLoadFailed;

  useEffect(() => {
    let active = true;
    layDanhSachTinh()
      .then((items) => {
        if (active) setProvinces(Array.isArray(items) ? items : []);
      })
      .catch(() => {
        if (active) setProvinceLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoadingProvinces(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <label className="discovery-filters__field discovery-location-field">
        <span>Tỉnh / Thành phố</span>
        <MapPin size={15} aria-hidden="true" />
        <select
          className="select"
          aria-label="Tỉnh / Thành phố"
          value={province}
          disabled={loadingProvinces || (provinceLoadFailed && !provinces.length)}
          onChange={(event) => {
            onProvinceChange(event.target.value);
            onWardChange('');
          }}
        >
          <option value="">
            {loadingProvinces ? 'Đang tải tỉnh/thành...' : 'Tất cả tỉnh/thành'}
          </option>
          {provinces.map((item) => (
            <option key={item.code} value={tenNgan(item.name)}>
              {tenNgan(item.name)}
            </option>
          ))}
        </select>
      </label>
      <label className="discovery-filters__field discovery-location-field">
        <span>Phường / Xã</span>
        <MapPin size={15} aria-hidden="true" />
        <select
          className="select"
          aria-label="Phường / Xã"
          value={ward}
          disabled={!province || loadingWards || (loadError && !wards.length)}
          onChange={(event) => onWardChange(event.target.value)}
        >
          <option value="">{loadingWards ? 'Đang tải phường/xã...' : 'Tất cả phường/xã'}</option>
          {wards.map((item) => (
            <option key={item.code} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {loadError && (
        <p className="discovery-location-error" role="status">
          Không tải được danh sách địa điểm. Bạn vẫn có thể tìm trong ô từ khóa.
        </p>
      )}
    </>
  );
}
