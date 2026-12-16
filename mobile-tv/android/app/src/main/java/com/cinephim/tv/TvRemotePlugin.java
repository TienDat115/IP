package com.cinephim.tv;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.WindowManager;
import android.webkit.WebView;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;

/**
 * Cầu nối remote TV ↔ web UI.
 *
 * Chế độ thường: D-pad/OK được ánh xạ sang {@code window.__tvKey(...)} trong web
 * (điều hướng focus, mở bàn phím ảo, phát tập phim).
 *
 * Chế độ chuột ảo: khi iframe trình phát bên thứ ba đang mở, D-pad di chuyển con
 * trỏ và OK gửi touch event vào WebView để bấm trực tiếp vào điều khiển của
 * iframe. Back thoát chế độ chuột ảo (không đóng trình phát).
 */
@CapacitorPlugin(name = "TvRemote")
public class TvRemotePlugin extends Plugin {

    private static final long NAV_REPEAT_INTERVAL_MS = 90L;
    private static final long POINTER_CLICK_HOLD_MS = 70L;

    private final Handler handler = new Handler(Looper.getMainLooper());

    private boolean pointerActive = false;
    private boolean pointerInitialized = false;
    private float pointerX = 0f;
    private float pointerY = 0f;
    private long lastNavAt = 0L;

    /* ------------------------------ JS methods ------------------------------ */

    @PluginMethod
    public void enterPointerMode(PluginCall call) {
        pointerActive = true;
        WebView webView = getBridge().getWebView();
        if (webView != null) {
            webView.requestFocus();
            if (!pointerInitialized) {
                pointerX = webView.getWidth() / 2f;
                pointerY = webView.getHeight() / 2f;
                pointerInitialized = true;
            }
            clampPointer();
            moveJsPointer();
        }
        call.resolve();
    }

    @PluginMethod
    public void exitPointerMode(PluginCall call) {
        pointerActive = false;
        hideJsPointer();
        call.resolve();
    }

    @PluginMethod
    public void isPointerMode(PluginCall call) {
        JSObject result = new JSObject();
        result.put("active", pointerActive);
        call.resolve(result);
    }

    /* --------------------------- Hardware key events ------------------------ */

    /**
     * @return true nếu phím đã được xử lý (Activity không chuyển tiếp tiếp).
     */
    public boolean handleHardwareKey(KeyEvent event) {
        if (event == null) return false;

        final int code = event.getKeyCode();
        final int action = event.getAction();
        final boolean down = action == KeyEvent.ACTION_DOWN;

        if (pointerActive) {
            switch (code) {
                case KeyEvent.KEYCODE_BACK:
                    if (action == KeyEvent.ACTION_UP) exitPointerModeFromNative();
                    return true;
                case KeyEvent.KEYCODE_DPAD_UP:
                case KeyEvent.KEYCODE_DPAD_DOWN:
                case KeyEvent.KEYCODE_DPAD_LEFT:
                case KeyEvent.KEYCODE_DPAD_RIGHT:
                    if (down) movePointer(code, event.getRepeatCount());
                    return true;
                case KeyEvent.KEYCODE_DPAD_CENTER:
                case KeyEvent.KEYCODE_ENTER:
                case KeyEvent.KEYCODE_NUMPAD_ENTER:
                    if (down && event.getRepeatCount() == 0) clickPointer();
                    return true;
                case KeyEvent.KEYCODE_MEDIA_NEXT:
                    if (down && event.getRepeatCount() == 0) sendMediaKey("next");
                    return true;
                case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
                    if (down && event.getRepeatCount() == 0) sendMediaKey("prev");
                    return true;
                default:
                    return false;
            }
        }

        switch (code) {
            case KeyEvent.KEYCODE_BACK:
                // Trả về false để Capacitor App plugin phát sự kiện backButton cho JS
                // (đóng overlay → lùi trang → thoát app).
                return false;
            case KeyEvent.KEYCODE_DPAD_UP:
                handleNavKey("ArrowUp", down, event.getRepeatCount());
                return true;
            case KeyEvent.KEYCODE_DPAD_DOWN:
                handleNavKey("ArrowDown", down, event.getRepeatCount());
                return true;
            case KeyEvent.KEYCODE_DPAD_LEFT:
                handleNavKey("ArrowLeft", down, event.getRepeatCount());
                return true;
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                handleNavKey("ArrowRight", down, event.getRepeatCount());
                return true;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
                if (down && event.getRepeatCount() == 0) sendTvKey("Enter");
                return true;
            case KeyEvent.KEYCODE_ESCAPE:
                if (down && event.getRepeatCount() == 0) sendTvKey("Escape");
                return true;
            case KeyEvent.KEYCODE_MEDIA_NEXT:
                if (down && event.getRepeatCount() == 0) sendMediaKey("next");
                return true;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
                if (down && event.getRepeatCount() == 0) sendMediaKey("prev");
                return true;
            default:
                return false;
        }
    }

    private void handleNavKey(String key, boolean down, int repeatCount) {
        if (!down) return;
        if (repeatCount > 0) {
            long now = SystemClock.uptimeMillis();
            if (now - lastNavAt < NAV_REPEAT_INTERVAL_MS) return;
            lastNavAt = now;
        } else {
            lastNavAt = SystemClock.uptimeMillis();
        }
        sendTvKey(key);
    }

    /* ------------------------------- Pointer -------------------------------- */

    private void movePointer(int keyCode, int repeatCount) {
        WebView webView = getBridge().getWebView();
        if (webView == null) return;

        float width = webView.getWidth();
        float height = webView.getHeight();
        if (width <= 0 || height <= 0) {
            DisplayMetrics metrics = displayMetrics();
            width = metrics.widthPixels;
            height = metrics.heightPixels;
        }

        float density = getContext().getResources().getDisplayMetrics().density;
        if (density <= 0f) density = 1f;
        float step = 40f * density * (1f + Math.min(repeatCount, 5) * 0.35f);

        switch (keyCode) {
            case KeyEvent.KEYCODE_DPAD_UP:
                pointerY -= step;
                break;
            case KeyEvent.KEYCODE_DPAD_DOWN:
                pointerY += step;
                break;
            case KeyEvent.KEYCODE_DPAD_LEFT:
                pointerX -= step;
                break;
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                pointerX += step;
                break;
            default:
                return;
        }

        clampPointer();
        moveJsPointer();
    }

    private void clampPointer() {
        WebView webView = getBridge().getWebView();
        float width;
        float height;
        if (webView != null && webView.getWidth() > 0 && webView.getHeight() > 0) {
            width = webView.getWidth();
            height = webView.getHeight();
        } else {
            DisplayMetrics metrics = displayMetrics();
            width = metrics.widthPixels;
            height = metrics.heightPixels;
        }
        if (width <= 0) width = 1;
        if (height <= 0) height = 1;
        if (pointerX < 0) pointerX = 0;
        if (pointerY < 0) pointerY = 0;
        if (pointerX > width - 1) pointerX = width - 1;
        if (pointerY > height - 1) pointerY = height - 1;
    }

    private void moveJsPointer() {
        WebView webView = getBridge().getWebView();
        if (webView == null || webView.getWidth() <= 0 || webView.getHeight() <= 0) return;
        float nx = pointerX / webView.getWidth();
        float ny = pointerY / webView.getHeight();
        String js = String.format(Locale.US,
                "window.__tvPointer && window.__tvPointer.move(%.5f, %.5f)", nx, ny);
        evalJs(js);
    }

    private void clickPointer() {
        final WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webView.requestFocus();

        final float x = pointerX;
        final float y = pointerY;
        final long downTime = SystemClock.uptimeMillis();
        dispatchTouch(webView, downTime, downTime, MotionEvent.ACTION_DOWN, x, y);

        handler.postDelayed(() -> {
            WebView current = getBridge() != null ? getBridge().getWebView() : null;
            if (current != null) {
                dispatchTouch(current, downTime, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, x, y);
            }
        }, POINTER_CLICK_HOLD_MS);
    }

    private void dispatchTouch(WebView webView, long downTime, long eventTime, int action, float x, float y) {
        try {
            MotionEvent event = MotionEvent.obtain(downTime, eventTime, action, x, y, 0);
            event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
            webView.dispatchTouchEvent(event);
            event.recycle();
        } catch (Exception ignored) {
            // WebView có thể đã bị huỷ khi người dùng thoát app.
        }
    }

    private void exitPointerModeFromNative() {
        if (!pointerActive) return;
        pointerActive = false;
        hideJsPointer();
        evalJs("window.__tvPointerExit && window.__tvPointerExit()");
    }

    private void hideJsPointer() {
        evalJs("window.__tvPointer && window.__tvPointer.hide && window.__tvPointer.hide()");
    }

    /* -------------------------------- Helpers ------------------------------- */

    private void sendTvKey(String key) {
        evalJs("window.__tvKey && window.__tvKey('" + key + "')");
    }

    private void sendMediaKey(String action) {
        evalJs("window.__tvMediaKey && window.__tvMediaKey('" + action + "')");
    }

    private void evalJs(String js) {
        try {
            if (getBridge() != null) getBridge().eval(js, null);
        } catch (Exception ignored) {
            // Bridge/WebView chưa sẵn sàng.
        }
    }

    private DisplayMetrics displayMetrics() {
        DisplayMetrics metrics = new DisplayMetrics();
        try {
            WindowManager windowManager =
                    (WindowManager) getContext().getSystemService(Context.WINDOW_SERVICE);
            if (windowManager != null) {
                windowManager.getDefaultDisplay().getRealMetrics(metrics);
            }
        } catch (Exception ignored) {
            metrics.widthPixels = 1920;
            metrics.heightPixels = 1080;
            metrics.density = 2f;
        }
        if (metrics.widthPixels <= 0 || metrics.heightPixels <= 0) {
            metrics.widthPixels = 1920;
            metrics.heightPixels = 1080;
            metrics.density = 2f;
        }
        return metrics;
    }

    /* ------------------------------- Lifecycle ------------------------------ */

    public void onHostPause() {
        if (pointerActive) exitPointerModeFromNative();
    }

    public void onHostDestroy() {
        handler.removeCallbacksAndMessages(null);
        pointerActive = false;
    }
}
