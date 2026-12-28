package ng.com.haidar.simrah.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.webkit.CookieManager;

import org.json.JSONObject;

import java.net.HttpURLConnection;
import java.net.URL;

/** A notification button: "I've prayed" and the like are sent to the site as the signed-in person, without opening the app. */
public class ActionReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent i) {
        final Context c = context.getApplicationContext();
        final int id = i.getIntExtra("id", 1);
        final String post = i.getStringExtra("post"), path = i.getStringExtra("path");
        final String doneTitle = i.getStringExtra("doneTitle"), doneBody = i.getStringExtra("doneBody");
        android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(id);
        if (post == null || !post.startsWith("/api/")) return; // "Not now"
        final String site = c.getString(R.string.site_url);
        final String cookies = CookieManager.getInstance().getCookie(site);
        final PendingResult pending = goAsync();
        new Thread(() -> {
            boolean ok = false;
            try {
                HttpURLConnection h = (HttpURLConnection) new URL(site + post).openConnection();
                h.setRequestMethod("POST");
                h.setConnectTimeout(4000);
                h.setReadTimeout(4000);
                h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/json");
                h.setRequestProperty("Origin", site);
                h.setRequestProperty("Referer", site + "/");
                if (cookies != null) h.setRequestProperty("Cookie", cookies);
                h.getOutputStream().write("{}".getBytes("UTF-8"));
                int status = h.getResponseCode();
                ok = status >= 200 && status < 300;
                h.disconnect();
            } catch (Exception offline) { /* said below */ }
            String title = ok ? (doneTitle == null || doneTitle.isEmpty() ? "Done" : doneTitle) : "Open the app to confirm";
            String body = ok ? (doneBody == null ? "" : doneBody) : "We couldn't reach Simrah just now. Tap to open it and confirm there.";
            String kind = post.startsWith("/api/deen/") ? "prayer" : "news";
            try { Notifier.show(c, title, body, path, id, new JSONObject().put("kind", kind).toString()); } catch (Exception ignored) { }
            pending.finish();
        }).start();
    }
}
