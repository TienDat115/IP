package com.cinephim.tv;

import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

/**
 * Activity chính của CinePhim TV.
 *
 * - Ẩn toàn bộ system bar để giao diện TV chiếm trọn màn hình.
 * - Giữ màn hình luôn sáng khi đang xem phim.
 * - Chuyển phím D-pad / OK / media của remote sang {@link TvRemotePlugin}
 *   (điều hướng web + chuột ảo cho iframe trình phát).
 */
public class MainActivity extends BridgeActivity {

    private TvRemotePlugin tvRemote;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(TvRemotePlugin.class);
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        applyImmersiveMode();

        PluginHandle handle = getBridge().getPlugin("TvRemote");
        if (handle != null && handle.getInstance() instanceof TvRemotePlugin) {
            tvRemote = (TvRemotePlugin) handle.getInstance();
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersiveMode();
    }

    @Override
    public void onPause() {
        if (tvRemote != null) tvRemote.onHostPause();
        super.onPause();
    }

    @Override
    public void onDestroy() {
        if (tvRemote != null) tvRemote.onHostDestroy();
        super.onDestroy();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (tvRemote != null && tvRemote.handleHardwareKey(event)) {
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    private void applyImmersiveMode() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.hide(WindowInsetsCompat.Type.systemBars());
            controller.setSystemBarsBehavior(
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        }
    }
}
