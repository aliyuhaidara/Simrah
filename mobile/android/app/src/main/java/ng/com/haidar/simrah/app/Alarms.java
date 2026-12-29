package ng.com.haidar.simrah.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.util.Map;

/** Keeps the alarms the site asked for, so they can be set again after a restart, an update, or a time or time zone change. */
final class Alarms {
    private static final String FILE = "alarms";
    private Alarms() {}

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(FILE, Context.MODE_PRIVATE); }

    static void remember(Context c, int id, long at, String title, String body, String path, String extra) {
        try {
            JSONObject o = new JSONObject().put("at", at).put("title", title).put("body", body).put("path", path).put("extra", extra);
            prefs(c).edit().putString(String.valueOf(id), o.toString()).apply();
        } catch (Exception ignored) { /* nothing to keep */ }
    }

    static void forget(Context c, int id) { prefs(c).edit().remove(String.valueOf(id)).apply(); }

    /** Sets every kept alarm that is still in the future; drops the ones that have passed. */
    static void restore(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long now = System.currentTimeMillis();
        SharedPreferences p = prefs(c);
        SharedPreferences.Editor e = p.edit();
        for (Map.Entry<String, ?> en : p.getAll().entrySet()) {
            try {
                JSONObject o = new JSONObject(String.valueOf(en.getValue()));
                long at = o.getLong("at");
                if (at <= now) { e.remove(en.getKey()); continue; }
                int id = Integer.parseInt(en.getKey());
                PendingIntent pi = Bridge.alarmIntent(c, id, o.optString("title"), o.optString("body"), o.optString("path"), o.optString("extra"));
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, pi), pi);
            } catch (Exception bad) { e.remove(en.getKey()); }
        }
        e.apply();
    }
}
