package space.ekza.omoba;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.app.ApplicationExitInfo;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.VideoView;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.Locale;

/**
 * Plays the studio and game films of res/raw, then opens the game. A tap skips one film.
 *
 * It also reads the game's launch journal (client/src/launch_report.rs). When the last run
 * did not reach the menu or stopped with an error, it says why, and offers the text to share
 * and a safe start. The report leaves the phone only if the player shares it.
 */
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
    private boolean safe;
    private File journal;

    private static String say(String spanish, String english) {
        return "es".equals(Locale.getDefault().getLanguage()) ? spanish : english;
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (returnToGame()) {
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
        journal = new File(getFilesDir(), OmobaActivity.JOURNAL);
        String problem = lastProblem();
        if (problem == null) {
            next();
        } else {
            explain(problem);
        }
    }

    /** What stopped the last run, or null when it reached the menu without an error. */
    private String lastProblem() {
        if (!journal.isFile()) {
            return null;
        }
        String text;
        try {
            text = new String(Files.readAllBytes(journal.toPath()), StandardCharsets.UTF_8).trim();
        } catch (IOException error) {
            return null;
        }
        if (text.contains("stage menu") && !text.contains("\nerror ")) {
            return null;
        }
        StringBuilder report = new StringBuilder("Runefall ").append(version()).append('\n')
            .append(Build.MANUFACTURER).append(' ').append(Build.MODEL)
            .append(" · Android ").append(Build.VERSION.RELEASE).append('\n').append(text);
        if (Build.VERSION.SDK_INT >= 30) {
            List<ApplicationExitInfo> exits = getSystemService(ActivityManager.class)
                .getHistoricalProcessExitReasons(getPackageName(), 0, 8);
            for (ApplicationExitInfo exit : exits) {
                if (!exit.getProcessName().endsWith(":game")) {
                    continue;
                }
                report.append("\nexit ").append(exit.getReason()).append('/').append(exit.getStatus())
                    .append(' ').append(exit.getDescription())
                    .append(" · ").append(exit.getRss() / 1024).append(" MB");
                break;
            }
        }
        return report.toString();
    }

    private String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (android.content.pm.PackageManager.NameNotFoundException error) {
            return "?";
        }
    }

    /**
     * Brings back a game that is still running. Being the root of the task says nothing: an
     * installer or a file manager may open this activity inside its own task.
     */
    private boolean returnToGame() {
        for (ActivityManager.AppTask task : getSystemService(ActivityManager.class).getAppTasks()) {
            try {
                ActivityManager.RecentTaskInfo info = task.getTaskInfo();
                if (isGame(info.topActivity) || isGame(info.baseActivity)) {
                    task.moveToFront();
                    return true;
                }
            } catch (RuntimeException gone) {
                // The task ended while it was being read.
            }
        }
        return false;
    }

    private static boolean isGame(ComponentName activity) {
        return activity != null && activity.getClassName().equals(OmobaActivity.class.getName());
    }

    private void explain(String problem) {
        // Shown once: closing it here must not bring it back for ever.
        journal.delete();
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
            .setTitle(say("La última vez el juego se cerró", "The game closed last time"))
            .setMessage(say("Prueba el modo seguro: usa gráficos sencillos. Si vuelve a pasar, comparte este informe.",
                "Try safe mode: it uses simple graphics. If it happens again, share this report.")
                + "\n\n" + problem)
            .setCancelable(false)
            .setPositiveButton(say("Modo seguro", "Safe mode"), (dialog, which) -> {
                safe = true;
                open();
            })
            .setNegativeButton(say("Abrir normal", "Open normally"), (dialog, which) -> next())
            .setNeutralButton(say("Compartir", "Share"), (dialog, which) -> {
                startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_TEXT, problem), null));
                explain(problem);
            })
            .show();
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
        open();
    }

    private void open() {
        if (opened) {
            return;
        }
        opened = true;
        video.stopPlayback();
        startActivity(new Intent(this, OmobaActivity.class).putExtra(OmobaActivity.SAFE_MODE, safe));
        finish();
        overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out);
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        if (event.getActionMasked() == MotionEvent.ACTION_DOWN && video != null && film >= 0) {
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
        if (video != null && !opened && film >= 0 && !video.isPlaying()) {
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
