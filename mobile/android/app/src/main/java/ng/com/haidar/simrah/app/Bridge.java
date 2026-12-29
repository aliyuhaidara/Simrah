package ng.com.haidar.simrah.app;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.content.SharedPreferences;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import java.io.ByteArrayOutputStream;
import java.util.HashMap;
import java.util.Map;

/** window.SimrahAndroid: what the site can ask the app to do (only this app's pages can reach it). */
public class Bridge {
    private final Activity a;
    private final Map<String, ByteArrayOutputStream> parts = new HashMap<>();
    private final Bio bio;

    Bridge(Activity a, android.webkit.WebView web) { this.a = a; this.bio = new Bio(a, web); }

    /** Whether this phone has a fingerprint the app may use. */
    @JavascriptInterface public boolean bioCan() { return bio.can(); }
    /** kind "add" or "in"; the answer arrives at window.__simrahBio(request, …). */
    @JavascriptInterface public void bio(String kind, String request, String challenge) { bio.run(kind, request, challenge); }

    @JavascriptInterface public String version() { return "3"; }

    /** True while the WebView shows Simrah itself, and not a sign-in or payment page it handed over to. */
    static volatile boolean onSite = false;

    /** Files sent with "Open with" or "Share": [{name, type, size}]. Then sharedRead(n) until "", then sharedDone(). */
    @JavascriptInterface public String sharedList() { return onSite ? Shared.list(a) : "[]"; }
    @JavascriptInterface public String sharedRead(int n) { return onSite ? Shared.read(a, n) : null; }
    @JavascriptInterface public void sharedDone() { if (onSite) Shared.done(); }

    /** The Firebase token of this phone, or "" when the app was built without Firebase or the token hasn't arrived yet. */
    @JavascriptInterface public String pushToken() { return PushService.token(a); }

    @JavascriptInterface public boolean canNotify() { return Notifier.allowed(a); }

    /** Shows a notification now. `path` is the page to open when it is tapped. */
    @JavascriptInterface public void notify(String title, String body, String path) { Notifier.show(a, title, body, path, (int) (System.currentTimeMillis() & 0x7fffffff)); }

    /** Schedules a notification (for example a prayer alarm) at an epoch time in milliseconds. Same id replaces the earlier one. */
    @JavascriptInterface public void schedule(int id, double atMillis, String title, String body, String path) { scheduleWith(id, atMillis, title, body, path, ""); }

    /** The same, with `extra` (JSON) giving the portrait's kind and the buttons, such as the prayer tick. */
    @JavascriptInterface public void scheduleWith(int id, double atMillis, String title, String body, String path, String extra) {
        AlarmManager am = (AlarmManager) a.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = alarmIntent(a, id, title, body, path, extra);
        long at = (long) atMillis;
        if (at <= System.currentTimeMillis() || am == null) return;
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, pi), pi);   // exact, and needs no special permission
        Alarms.remember(a, id, at, title, body, path, extra);            // so they come back after a restart
    }

    @JavascriptInterface public void cancel(int id) {
        AlarmManager am = (AlarmManager) a.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(alarmIntent(a, id, "", "", "", ""));
        Alarms.forget(a, id);
    }

    /** Receives a file from the page in pieces (blob: downloads) and saves it when the last piece arrives. */
    @JavascriptInterface public void saveChunk(String id, String name, String mime, String base64, boolean last) {
        try {
            ByteArrayOutputStream o = parts.get(id);
            if (o == null) { o = new ByteArrayOutputStream(); parts.put(id, o); }
            o.write(Base64.decode(base64, Base64.DEFAULT));
            if (last) { parts.remove(id); Downloads.save(a, o.toByteArray(), name, mime); }
        } catch (Exception e) { parts.remove(id); Downloads.toast(a, "Couldn't save " + name); }
    }

    @JavascriptInterface public void saveFailed(String why) { Downloads.toast(a, "Couldn't save that file."); }

    static PendingIntent alarmIntent(Context c, int id, String title, String body, String path, String extra) {
        Intent i = new Intent(c, AlarmReceiver.class).putExtra("title", title).putExtra("body", body).putExtra("path", path).putExtra("id", id).putExtra("extra", extra);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(c, id, i, flags);
    }
}
