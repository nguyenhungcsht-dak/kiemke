# Ứng dụng kiểm kê GPMB (v1.6)

Ứng dụng web (PWA) hỗ trợ kiểm kê đất đai, tài sản, cây trồng, vật nuôi, mộ phần phục vụ GPMB.

## Tính năng
- Quản lý hộ, tài sản, ảnh, GPS, biên bản và chữ ký
- Quét QR căn cước để điền thông tin hộ
- Bản đồ Leaflet, GeoJSON WGS84, KML VN-2000 (chọn múi TM-3)
- Lọc thửa theo loại đất/trạng thái, nhãn số thửa có màu, chọn thửa và tính tổng diện tích
- Xuất JSON/CSV/ảnh, sao lưu; tùy chọn gửi Google Sheet

## Triển khai GitHub Pages
Settings → Pages → Deploy from a branch → `main` / root → bật Enforce HTTPS.
Camera, GPS và cài PWA yêu cầu HTTPS.

## Bảo mật
Không đưa lên repository: dữ liệu CCCD/hộ thật, ảnh hiện trạng, KML/GeoJSON chứa thông tin cá nhân, token Apps Script, file xuất .json.
