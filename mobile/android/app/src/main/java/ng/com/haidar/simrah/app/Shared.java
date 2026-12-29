package ng.com.haidar.simrah.app;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Files other apps hand to Simrah through "Open with" and "Share". They wait here until the page asks for them and
 * reads them piece by piece through window.SimrahAndroid (public/js/fileInbox.js).
 */
final class Shared {
    private Shared() {}

    private static final int PIECE = 768 * 1024;
    private static List<Uri> waiting = new ArrayList<>();
    private static InputStream stream;
    private static int streaming = -1;

    /** Keeps the files an intent carries. True when it carried at least one. */
    @SuppressWarnings("deprecation")
    static synchronized boolean take(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;
        List<Uri> found = new ArrayList<>();
        String action = i.getAction();
        if (Intent.ACTION_VIEW.equals(action)) add(found, i.getData());
        else if (Intent.ACTION_SEND.equals(action)) add(found, (Uri) i.getParcelableExtra(Intent.EXTRA_STREAM));
        else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<android.os.Parcelable> all = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (all != null) for (android.os.Parcelable p : all) add(found, (Uri) p);
        }
        if (found.isEmpty()) return false;
        done();
        waiting = found;
        return true;
    }

    /** Only content: addresses. A file: address from another app could point at this app's own private files. */
    private static void add(List<Uri> to, Uri u) {
        if (u != null && ContentResolver.SCHEME_CONTENT.equals(u.getScheme()) && to.size() < 30) to.add(u);
    }

    static synchronized String list(Context c) {
        JSONArray out = new JSONArray();
        for (Uri u : waiting) {
            String name = "shared file", type = c.getContentResolver().getType(u);
            long size = 0;
            try (Cursor q = c.getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
                if (q != null && q.moveToFirst()) {
                    if (q.getString(0) != null) name = q.getString(0);
                    size = q.getLong(1);
                }
            } catch (Exception unnamed) { /* keep the plain name */ }
            try { out.put(new JSONObject().put("name", name).put("type", type == null ? "" : type).put("size", size)); } catch (Exception ignored) { }
        }
        return out.toString();
    }

    /** The next piece of file n as base64; "" at its end, null when it can't be read. */
    static synchronized String read(Context c, int n) {
        if (n < 0 || n >= waiting.size()) return null;
        try {
            if (n != streaming) { close(); stream = c.getContentResolver().openInputStream(waiting.get(n)); streaming = n; }
            byte[] b = new byte[PIECE];
            int got = stream.read(b);
            if (got < 0) { close(); return ""; }
            return Base64.encodeToString(b, 0, got, Base64.NO_WRAP);
        } catch (Exception gone) { close(); return null; }
    }

    static synchronized void done() { close(); waiting = new ArrayList<>(); }

    private static void close() {
        try { if (stream != null) stream.close(); } catch (Exception ignored) { }
        stream = null;
        streaming = -1;
    }
}
