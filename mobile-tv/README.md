# CinePhim TV (Android TV – Capacitor)

Bọc giao diện 10-foot `cinephim-tv/` thành app Android TV, điều khiển bằng remote
D-pad + bàn phím ảo + chuột ảo native. App **tải web trực tiếp từ GitHub Pages**
(`server.url`), nên chỉ cần push web là app TV cập nhật ngay, không cần build lại APK.

- **appId**: `com.cinephim.tv`
- **appName**: `CinePhim TV`
- **Web online**: `https://tiendat115.github.io/IP/cinephim-tv/` (`server.url`)
- **webDir**: `../cinephim-tv` (bản copy dự phòng khi build, không dùng lúc chạy)
- **minSdk**: 24 (Android 7.0) · **targetSdk/compileSdk**: 34
- **Phiên bản**: 1.0.0 (versionCode 1)
- **Màn hình**: landscape, hỗ trợ Android TV (leanback banner); các feature
  leanback / touchscreen / gamepad đều `required="false"` để cài được cả TV lẫn điện thoại.

## Yêu cầu môi trường

| Thành phần | Đang dùng |
|---|---|
| JDK | 17 (`C:\Program Files\Java\jdk-17.0.1`) — bắt buộc cho AGP 8 |
| Android SDK | `C:\Users\<user>\AppData\Local\Android\Sdk` (platform 34 + build-tools 34) |
| Node/npm | Node 26 / npm 11 |

`android/local.properties` trỏ tới SDK trên máy này. Máy khác cần sửa lại đường dẫn.

## Cấu trúc

```
mobile-tv/
├─ capacitor.config.json      # appId, tên app, server.url, splash
├─ package.json               # Capacitor 6 + plugin app / splash-screen
├─ assets/                    # icon, foreground/background, splash, banner gốc
├─ scripts/make-assets.ps1    # sinh lại assets/*.png + tv_banner mdpi/xhdpi
├─ dist/                      # APK phát hành (không commit)
└─ android/                   # project Android (Gradle)
   ├─ app/src/main/java/com/cinephim/tv/
   │  ├─ MainActivity.java        # immersive fullscreen, giữ sáng màn hình, chuyển phím remote
   │  └─ TvRemotePlugin.java      # cầu nối remote → JS + chế độ chuột ảo
   ├─ app/src/main/AndroidManifest.xml  # banner TV, LEANBACK_LAUNCHER, landscape
   ├─ app/src/main/res/                 # banner TV (drawable-mdpi / drawable-xhdpi)
   ├─ keystore/cinephim-release.jks     # keystore dùng chung với mobile (không commit)
   └─ keystore.properties               # mật khẩu keystore (không commit)
```

## Lệnh thường dùng

```powershell
cd mobile-tv
npm install                 # lần đầu

npm run sync                # copy web + cập nhật plugin vào android/
npm run apk:debug           # build APK debug
npm run apk:release         # build APK release (đã ký)
```

Nếu Gradle không thấy JDK 17, đặt biến môi trường trước khi build:

```powershell
$env:JAVA_HOME="C:\Program Files\Java\jdk-17.0.1"
```

Khi đổi icon / splash / banner:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\make-assets.ps1
npx capacitor-assets generate
npm run sync
```

Lưu ý: `scripts/make-assets.ps1` đang hardcode `$root = "H:\2. Tools\GitHub\IP\mobile-tv"`;
sửa biến này nếu đặt repo ở ổ/thư mục khác.

## Đường dẫn APK

- Bản phát hành (đã ký): `dist/CinePhim-TV-1.0.0.apk` (4.100.403 bytes)
- Bản build thô từ Gradle:
  - Debug: `android/app/build/outputs/apk/debug/app-debug.apk`
  - Release: `android/app/build/outputs/apk/release/app-release.apk`

SHA-256 của `dist/CinePhim-TV-1.0.0.apk`:

```
F646AB541809EFE326B92C8DB0EA9B0E91E492BB2FC307AE86B273D41F833684
```

Cài trên TV / Android box: chép APK vào USB hoặc tải bằng app Downloader, bật
"Cài đặt ứng dụng không rõ nguồn gốc" rồi mở file. Hoặc dùng ADB:

```powershell
adb install -r dist\CinePhim-TV-1.0.0.apk
```

Nếu máy đang có bản debug cùng appId, phải gỡ bản đó trước (khác chữ ký).

## Cập nhật nội dung web

App tải web từ GitHub Pages nên quy trình thường ngày chỉ là: sửa `cinephim-tv/`
→ push lên nhánh `main` → đợi GitHub Pages deploy xong → mở lại app là thấy bản mới.
**Không cần build lại APK.**

> Bắt buộc push `cinephim-tv/` lên `main` trước khi dùng APK. Khi URL
> `https://tiendat115.github.io/IP/cinephim-tv/` chưa live, app sẽ chỉ hiện
> splash/trang lỗi (không có bản offline dự phòng, cần mạng).

Chỉ build APK mới khi thay đổi phần native/cấu hình: icon, splash, banner, tên app,
`server.url`, plugin, code Java, versionCode. Khi đó tăng `versionCode` (và
`versionName`) trong `android/app/build.gradle`, **giữ nguyên keystore** để cài đè
bản cũ:

```powershell
npm run sync
npm run apk:release
```

## Ký ứng dụng

Dùng chung keystore CinePhim với bản `mobile/` (đã đối chiếu trùng file):

- `android/keystore/cinephim-release.jks` + `android/keystore/INFO.txt`
- `android/keystore.properties` — cả hai đều bị `.gitignore`, cần tự backup.
- Chứng chỉ: `CN=CinePhim, OU=Mobile, O=CinePhim, L=Hanoi, ST=Hanoi, C=VN`
  (SHA-256: `c15e977ce19cad2de022f6aca5d698e1e8499676219b07fe3a8d824cd9359bb6`)
- Đã kiểm tra bằng `apksigner verify`: hợp lệ theo APK Signature Scheme v2.

## Điều khiển & cầu nối native ↔ web

- **Phím remote** (`MainActivity.dispatchKeyEvent` → `TvRemotePlugin`):
  - D-pad → `window.__tvKey('ArrowUp|ArrowDown|ArrowLeft|ArrowRight')`
  - OK / Enter → `window.__tvKey('Enter')`, Escape → `window.__tvKey('Escape')`
  - Media Next/Prev → `window.__tvMediaKey('next'|'prev')`
  - Back → trả về Capacitor App plugin (`backButton`) để web đóng overlay / lùi trang / hỏi thoát.
- **Chuột ảo** (trong trình phát, nút "Chuột ảo"):
  - web gọi plugin `TvRemote` (`window.Capacitor.Plugins.TvRemote.enterPointerMode()`);
  - native ẩn thanh công cụ web, D-pad di chuyển con trỏ (`window.__tvPointer.move(x,y)`);
  - OK gửi touch event tổng hợp vào WebView (bấm được điều khiển bên trong iframe trình phát);
  - Back gọi `exitPointerMode` → `window.__tvPointerExit()` và trả focus về web.
  - Trên trình duyệt desktop không có plugin native, nút này hiện thông báo và dùng chuột thật.
- **Fullscreen**: ẩn system bars (immersive), giữ màn hình luôn sáng khi xem phim.
- Hợp đồng JS mà native gọi: `window.__tvKey`, `window.__tvMediaKey`,
  `window.__tvPointer.move(xNorm, yNorm)`, `window.__tvPointer.hide()`,
  `window.__tvPointerExit()`.

## Ghi chú kỹ thuật & giới hạn

- `cap sync` vẫn copy `../cinephim-tv` vào `android/app/src/main/assets/public/`
  (build output, đã ignore) nhưng **không dùng lúc chạy** vì `server.url` trỏ tới GitHub Pages.
- App chạy ở origin `https://tiendat115.github.io`, bắt buộc có mạng.
- Dữ liệu khách (tiếp tục xem, yêu thích, ghim, ghi chú, giờ xem link cố định)
  lưu trong `localStorage` với tiền tố `cine_tv_*` trên origin `tiendat115.github.io`.
  Đăng nhập Firebase sẽ đồng bộ theo đúng schema web/mobile hiện có.
- `sources` và `curatedLinks` đọc công khai; thêm/sửa/xóa yêu cầu đăng nhập
  (theo `firestore.rules`).
- **Đã kiểm thử**: build debug/release, chữ ký, manifest TV (banner, leanback,
  landscape), và toàn bộ luồng web chính ở chế độ khách trên trình duyệt
  (trang chủ, khám phá + bộ lọc, tìm kiếm + bàn phím ảo, chi tiết phim + trình phát
  + server/tập, thư viện + ghi chú, nguồn phim, link cố định + ghi chú giờ xem),
  cùng mock cầu nối chuột ảo/D-pad.
- **Chưa kiểm thử trực tiếp trên Android TV**: môi trường build không có emulator /
  system image Android TV, nên hành vi remote thật và con trỏ chuột ảo mới chỉ được
  xác minh qua build, manifest, chữ ký và mock phía web. Cần cài thử trên TV/box thật.
- **Chưa kiểm thử đăng nhập/đồng bộ Firebase** bằng tài khoản thật (chỉ kiểm thử
  luồng khách); luồng đăng nhập dùng chung cấu hình Firebase với web/mobile.
- Một số nhà cung cấp trong iframe có thể chặn/khác hành vi trên WebView TV; nếu
  iframe không bấm được bằng D-pad, dùng "Chuột ảo" để thao tác trực tiếp.
