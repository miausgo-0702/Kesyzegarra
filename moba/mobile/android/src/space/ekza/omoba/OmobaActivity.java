package space.ekza.omoba;

import android.app.NativeActivity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Looper;
import android.os.Process;
import android.system.ErrnoException;
import android.system.Os;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileWriter;
import java.io.IOException;
import java.io.InputStream;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.atomic.AtomicReference;

/**
 * The game remains a NativeActivity. Only the platform owns the document picker and URI.
 *
 * It has a process of its own (android:process in the manifest) that ends with it. The engine
 * can start only once in a process, and its thread never answers the activity's destruction:
 * a second start in the same process would show a black screen or stop at once.
 */
public final class OmobaActivity extends NativeActivity {
    static final String SAFE_MODE = "safe";
    static final String JOURNAL = "launch-5.txt";
    private static final int PICK_FACE = 0x0b0a;
    private final AtomicReference<CompletableFuture<Uri>> pending = new AtomicReference<>();

    @Override protected void onCreate(Bundle state) {
        // The engine reads these when super loads its library.
        File journal = new File(getFilesDir(), JOURNAL);
        setenv("RUNEFALL_JOURNAL", journal.getAbsolutePath());
        setenv("RUNEFALL_LANGUAGE", Locale.getDefault().getLanguage());
        if (getIntent().getBooleanExtra(SAFE_MODE, false)) {
            setenv("RUNEFALL_SAFE", "1");
        }
        Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            try (FileWriter out = new FileWriter(journal, true)) {
                out.write("error java " + Log.getStackTraceString(error) + "\n");
            } catch (IOException ignored) {
                // The system report still has it.
            }
            if (previous != null) {
                previous.uncaughtException(thread, error);
            }
        });
        super.onCreate(state);
    }

    private static void setenv(String name, String value) {
        try {
            Os.setenv(name, value, true);
        } catch (ErrnoException error) {
            Log.w("Runefall", name, error);
        }
    }

    // Called from a Bevy system. Never wait for the activity from a worker.
    public void setMatchKeepAwake(boolean enabled) {
        runOnUiThread(() -> {
            if (!isFinishing() && !isDestroyed()) {
                getWindow().getDecorView().setKeepScreenOn(enabled);
            }
        });
    }

    // Called from the game's import worker. Only the picker launch runs on the UI thread.
    public Uri chooseFaceDocument() throws InterruptedException, ExecutionException {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            throw new IllegalStateException("Document picker requires a worker");
        }
        CompletableFuture<Uri> result = new CompletableFuture<>();
        if (!pending.compareAndSet(null, result)) {
            throw new IllegalStateException("Document picker already open");
        }
        try {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) {
                    result.complete(null);
                    return;
                }
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("image/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES, new String[] {"image/png", "image/jpeg"});
                try {
                    startActivityForResult(intent, PICK_FACE);
                } catch (RuntimeException error) {
                    result.completeExceptionally(error);
                }
            });
            return result.get();
        } finally {
            pending.compareAndSet(result, null);
        }
    }

    @Override protected void onActivityResult(int request, int code, Intent data) {
        super.onActivityResult(request, code, data);
        CompletableFuture<Uri> result = pending.get();
        if (request == PICK_FACE && result != null) {
            if (code == RESULT_OK && (data == null || data.getData() == null)) {
                result.completeExceptionally(new IllegalStateException("Missing document URI"));
            } else {
                result.complete(code == RESULT_OK ? data.getData() : null);
            }
        }
    }

    @Override protected void onDestroy() {
        CompletableFuture<Uri> result = pending.getAndSet(null);
        if (result != null) {
            result.complete(null);
        }
        // Not super.onDestroy(): it waits for the engine's thread, which does not stop.
        Process.killProcess(Process.myPid());
    }

    // Called on the same worker. The temporary read grant is sufficient: the game stores a thumbnail.
    public byte[] readFaceDocument(Uri uri, int maxBytes) throws IOException {
        try (InputStream input = getContentResolver().openInputStream(uri)) {
            if (input == null) {
                throw new IOException("Could not open document");
            }
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int count; (count = input.read(buf)) != -1;) {
                if (output.size() + count > maxBytes) {
                    throw new IOException("Image is too large");
                }
                output.write(buf, 0, count);
            }
            return output.toByteArray();
        }
    }
}
