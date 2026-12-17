# CinePhim TV UI

Giao diện web riêng cho Smart TV (Android TV / Google TV / Android box) của CinePhim, thiết kế 10-foot, điều khiển hoàn toàn bằng D-pad + bàn phím ảo + chuột ảo native.

## Cấu trúc

```
cinephim-tv/
├── index.html            Trang chủ: hero, Tiếp tục xem, Đã ghim, Phim mới, hàng thể loại
├── browse.html           Khám phá: lọc Thể loại / Quốc gia / Năm / Loại + phân trang
├── search.html           Tìm kiếm: bàn phím ảo, từ khóa gợi ý, tìm gần đây
├── movie.html            Chi tiết phim: tập, server, trình phát toàn màn hình, ghi chú, liên quan
├── library.html          Thư viện: Xem tiếp, Yêu thích, Đã ghim, Ghi chú thời gian
├── sources.html          Nguồn phim (Firestore `sources`, thêm/sửa/xóa khi đăng nhập)
├── curated-links.html    Link cố định (Firestore `curatedLinks`) + ghi chú giờ xem
├── css/tv.css            Toàn bộ giao diện TV (dark cinema, điểm nhấn vàng, focus D-pad)
└── js/
    ├── firebase-config.js  Cấu hình Firebase dùng chung với web/mobile CinePhim
    ├── api-sources.json    Cấu hình nguồn phim (NguonC)
    ├── config.js           Nguồn phim, chuẩn hóa dữ liệu, helper dùng chung
    ├── store.js            Lưu local (guest) + đồng bộ Firebase (đăng nhập)
    ├── nav.js              Điều hướng không gian D-pad, focus, Back
    ├── ui.js               Header, overlay, confirm, toast, tài khoản
    ├── keyboard.js         Bàn phím ảo (Chữ cái / Số / Ký hiệu)
    ├── cards.js            Render thẻ phim, skeleton, empty/error state
    ├── home.js / browse.js / search.js / movie.js / library.js
    ├── sources.js / curated-links.js
```

Không dùng framework/CSS ngoài: chỉ HTML/CSS/JS thuần + Firebase compat SDK v9.0.0 (CDN) để giữ ứng dụng nhẹ trên TV.

## Điều khiển

- **D-pad**: di chuyển focus theo hình học; mỗi hàng ngang nhớ vị trí focus cũ.
- **OK / Enter**: kích hoạt nút, mở phim/tập, hoặc mở bàn phím ảo ở ô nhập.
- **Back / Esc**: đóng overlay/bàn phím/trình phát → quay lại trang trước → ở trang chủ hỏi thoát ứng dụng.
- **Bàn phím ảo**: chọn ô nhập bất kỳ (readonly, `data-vk`) để mở; có tab Chữ cái / Số / Ký hiệu, nút chuyển chữ hoa/thường, Xóa lùi / Dấu cách / Xóa hết / Xong. Có thể gõ phím vật lý khi đang focus ô nhập.
- **Chuột ảo** (trong trình phát, trên app Android TV): bấm “Chuột ảo” để native chuyển D-pad thành con trỏ chuột trên iframe; nhấn Back để thoát chuột ảo. Trên trình duyệt desktop sẽ hiện thông báo và dùng chuột trực tiếp.
- **Thanh công cụ trình phát**: tự ẩn sau 3 giây khi xem phim; nhấn D-pad/OK hoặc di chuột để hiện lại (phím đầu tiên khi thanh đang ẩn chỉ hiện thanh, không kích hoạt nút). Nút “Ẩn luôn” khóa ẩn thanh — phím mũi tên không làm hiện lại, nhấn OK để mở khóa và hiện thanh, Back vẫn thoát trình phát.
- **Phím media** (nếu remote có): Next/Prev chuyển tập khi đang mở trình phát.

## Lưu ý nghiệp vụ

- Trang chi tiết **không tự tải iframe**. Trình phát chỉ mở khi người dùng bấm “Xem ngay” / “Xem tiếp” / một tập phim, hoặc khi URL có `?play=1` (nút “Xem ngay” ở hero trang chủ).
- Khách chưa đăng nhập: dữ liệu (yêu thích, ghim, lịch sử, ghi chú, giờ xem) lưu riêng trong `localStorage` (`cine_tv_*`) trên thiết bị. Đăng nhập sẽ tải dữ liệu từ Firestore theo đúng schema web/mobile hiện có; đăng xuất sẽ quay lại dữ liệu khách.
- `sources`, `curatedLinks` đọc công khai; thêm/sửa/xóa yêu cầu đăng nhập (theo `firestore.rules`).
- Bộ lọc Khám phá: một nhóm tiêu chí dùng phân trang server chính xác; kết hợp nhiều nhóm sẽ quét tối đa 10 trang từ nhóm ưu tiên (Thể loại > Quốc gia > Năm > Loại) và kiểm tra từng phim qua API chi tiết khi cần, có thông báo số trang đã quét.

## Triển khai

Web TV được app Android TV tải từ GitHub Pages:

```
https://tiendat115.github.io/IP/cinephim-tv/
```

Cần commit/push thư mục `cinephim-tv/` lên nhánh `main` để GitHub Pages triển khai trước khi cài APK.

Xem trước cục bộ (cần chạy qua HTTP để `fetch` hoạt động):

```powershell
cd "H:\2. Tools\GitHub\IP"
python -m http.server 8080
# Mở http://localhost:8080/cinephim-tv/index.html
```
