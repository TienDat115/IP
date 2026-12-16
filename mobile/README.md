# CinePhim Mobile (Capacitor)

Bọc website CinePhim thành app Android (WebView) và xuất APK cài trực tiếp.
App **tải web trực tiếp từ GitHub Pages**, nên sửa web + deploy là app cập nhật ngay,
không cần build lại APK.

- **appId**: `com.cinephim.app`
- **appName**: `CinePhim`
- **Web online**: `https://tiendat115.github.io/IP/cinephim/` (`server.url`)
- **webDir**: `../cinephim` (bản copy dự phòng khi build, không dùng lúc chạy)
- **minSdk**: 22 (Android 5.1) · **targetSdk/compileSdk**: 34
- **Phiên bản**: 1.0.1 (versionCode 2)

## Yêu cầu môi trường

| Thành phần | Đang dùng |
|---|---|
| JDK | 17 (`C:\Program Files\Java\jdk-17.0.1`) — bắt buộc cho AGP 8 |
| Android SDK | `C:\Users\<user>\AppData\Local\Android\Sdk` (platform 34 + build-tools 34) |
| Node/npm | Node 26 / npm 11 |

`android/local.properties` đã trỏ tới SDK trên máy này. Máy khác cần sửa lại đường dẫn.

## Cấu trúc

```
mobile/
├─ capacitor.config.json      # cấu hình app + server.url + splash
├─ package.json               # Capacitor 6 + plugin app/splash
├─ assets/                    # icon & splash gốc (1024 / 2732 px)
├─ scripts/make-assets.ps1    # sinh lại assets/*.png
└─ android/                   # project Android (Gradle)
   ├─ keystore/cinephim-release.jks   # keystore ký release (không commit)
   └─ keystore.properties             # mật khẩu keystore (không commit)
```

## Lệnh thường dùng

```powershell
cd mobile
npm install                 # lần đầu

npm run sync                # copy web + cập nhật plugin vào android/
npm run apk:debug           # build APK debug
npm run apk:release         # build APK release (đã ký)
```

Nếu Gradle không thấy JDK 17, đặt biến môi trường trước khi build:

```powershell
$env:JAVA_HOME="C:\Program Files\Java\jdk-17.0.1"
```

## Đường dẫn APK

- Bản phát hành (đã ký): `dist/CinePhim-1.0.1.apk`
- Bản build thô từ Gradle:
  - Debug: `android/app/build/outputs/apk/debug/app-debug.apk`
  - Release: `android/app/build/outputs/apk/release/app-release.apk`

SHA-256 của `dist/CinePhim-1.0.1.apk`:

```
D361ABB211AE59ED4A660D6BFCF56FDD725ECA0CC702045045242954318118EA
```

Cài trên điện thoại: chép APK sang máy, bật "Cài đặt ứng dụng không rõ nguồn gốc"
cho trình quản lý file/trình duyệt rồi mở file. Nếu máy đang có bản debug cùng
appId, phải gỡ bản đó trước (khác chữ ký).

## Cập nhật nội dung web

Vì app tải web từ GitHub Pages, quy trình thường ngày chỉ là: sửa `cinephim/` →
push lên nhánh `main` → đợi GitHub Pages deploy xong → mở lại app là thấy bản mới.
**Không cần build lại APK.**

Chỉ build APK mới khi thay đổi phần native/cấu hình: icon, splash, tên app,
`server.url`, plugin, versionCode. Khi đó tăng `versionCode` (và `versionName`)
trong `android/app/build.gradle`, **giữ nguyên keystore** để cài đè được bản cũ:

```powershell
npm run sync
npm run apk:release
```

Lưu ý: nếu cần đăng nhập Google/OAuth sau này, phải thêm
`tiendat115.github.io` vào **Authorized domains** trong Firebase Console
(đăng nhập email/mật khẩu hiện tại không bắt buộc).

## Ký ứng dụng

Thông tin keystore (alias/mật khẩu) nằm ở `android/keystore/INFO.txt`.
File này bị `.gitignore` — cần tự backup keystore + mật khẩu.

## Ghi chú kỹ thuật

- `cap sync` vẫn copy `cinephim/` vào `android/app/src/main/assets/public/`
  (build output, đã ignore) nhưng **không dùng lúc chạy** vì `server.url` trỏ
  tới GitHub Pages.
- App chạy ở origin `https://tiendat115.github.io`, bắt buộc có mạng. Không có
  mạng thì app chỉ hiện splash/trang lỗi (không có bản offline dự phòng).
- `localStorage` (yêu thích/lịch sử khi chưa đăng nhập) gắn với origin
  `tiendat115.github.io`, không dùng chung với bản web cũ ở origin khác.
- Nút Back Android: đóng modal đang mở → lùi trang → thoát app (xử lý trong
  `cinephim/js/layout.js`, chỉ chạy khi `window.Capacitor` có mặt).
- `cinephim/js/firebase-config.js` là bản copy của `js/firebase-config.js` ở gốc
  repo, để thư mục `cinephim/` tự chứa đủ file khi đóng gói. Khi đổi cấu hình
  Firebase phải cập nhật cả hai file.
