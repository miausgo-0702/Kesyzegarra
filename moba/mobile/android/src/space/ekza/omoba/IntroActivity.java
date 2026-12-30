package space.ekza.omoba;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.VideoView;

/** Plays the studio and game films of res/raw, then opens the game. A tap skips one film. */
public final class IntroActivity extends Activity {
    private static final String[] FILMS = {"intro_studio", "intro_game"};
    /** A device that cannot start a film in this time goes on without it. */
    private static final long START_TIMEOUT_MS = 4000;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable giveUp = this::next;
    private VideoView video;
    private int film = -1;
    private int position;
    private boolean opened;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (!isTaskRoot()) {
            // The game is already running below: return to it.
            finish();
            return;
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        video = new VideoView(this);
        root.addView(video, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT, Gravity.CENTER));
        setContentView(root);
        video.setOnPreparedListener(player -> handler.removeCallbacks(giveUp));
        video.setOnCompletionListener(player -> next());
        video.setOnErrorListener((player, what, extra) -> {
            next();
            return true;
        });
        next();
    }

    private void next() {
        handler.removeCallbacks(giveUp);
        if (opened) {
            return;
        }
        position = 0;
        while (++film < FILMS.length) {
            int id = getResources().getIdentifier(FILMS[film], "raw", getPackageName());
            if (id != 0) {
                handler.postDelayed(giveUp, START_TIMEOUT_MS);
                video.setVideoURI(Uri.parse("android.resource://" + getPackageName() + "/" + id));
                video.start();
                return;
            }
        }
        opened = true;
        video.stopPlayback();
        startActivity(new Intent(this, OmobaActivity.class));
        finish();
        overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out);
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        if (event.getActionMasked() == MotionEvent.ACTION_DOWN && video != null) {
            next();
        }
        return true;
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override protected void onPause() {
        super.onPause();
        handler.removeCallbacks(giveUp);
        if (video != null && !opened) {
            position = video.getCurrentPosition();
            video.pause();
        }
    }

    @Override protected void onResume() {
        super.onResume();
        if (video != null && !opened && !video.isPlaying()) {
            handler.postDelayed(giveUp, START_TIMEOUT_MS);
            video.seekTo(position);
            video.start();
        }
    }

    @Override protected void onDestroy() {
        handler.removeCallbacks(giveUp);
        super.onDestroy();
    }
}
