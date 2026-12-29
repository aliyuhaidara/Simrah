package ng.com.haidar.simrah.app;

import android.content.Context;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

/** Firebase Cloud Messaging: the server's reminders and alarms arrive here, even with the app closed. */
public class PushService extends FirebaseMessagingService {
    static final String PREFS = "push", TOKEN = "token";

    static String token(Context c) { return c.getSharedPreferences(PREFS, MODE_PRIVATE).getString(TOKEN, ""); }
    static void saveToken(Context c, String t) { c.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(TOKEN, t == null ? "" : t).apply(); }

    @Override public void onNewToken(String t) { saveToken(this, t); }

    @Override public void onMessageReceived(RemoteMessage m) {
        Map<String, String> d = m.getData();
        String tag = d.get("tag");
        int id = tag != null ? (tag.hashCode() & 0x7fffffff) : (int) (System.currentTimeMillis() & 0x7fffffff);
        Notifier.show(this, d.get("title"), d.get("body"), d.get("url"), id, d.get("extra"));
    }
}
