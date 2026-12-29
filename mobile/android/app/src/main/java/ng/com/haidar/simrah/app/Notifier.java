package ng.com.haidar.simrah.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

final class Notifier {
    private static final String CH = "simrah";
    private Notifier() {}

    static boolean allowed(Context c) {
        return Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    static void show(Context c, String title, String body, String path, int id) { show(c, title, body, path, id, ""); }

    /** Simrah's portrait with the kind as a small badge: the same pictures the web notifications use. */
    private static int portrait(String kind) {
        switch (kind) {
            case "study": return R.drawable.portrait_study;
            case "prayer": return R.drawable.portrait_prayer;
            case "quran": return R.drawable.portrait_quran;
            case "azkar": return R.drawable.portrait_azkar;
            case "deen": return R.drawable.portrait_deen;
            case "chat": return R.drawable.portrait_chat;
            case "call": return R.drawable.portrait_call;
            case "business": return R.drawable.portrait_business;
            case "money": return R.drawable.portrait_money;
            default: return R.drawable.portrait_news;
        }
    }

    /** `extra` is JSON: { kind, done, decline, actions: [{ action, title }], doneTitle, doneBody }; "" for none. */
    static void show(Context c, String title, String body, String path, int id, String extra) {
        if (!allowed(c)) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "Simrah reminders and alarms", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("open", path == null ? "/" : path);
        PendingIntent pi = PendingIntent.getActivity(c, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_notification_icon).setContentTitle(title == null ? "Simrah" : title).setContentText(body == null ? "" : body)
                .setStyle(new Notification.BigTextStyle().bigText(body == null ? "" : body)).setContentIntent(pi).setAutoCancel(true);
        JSONObject x;
        try { x = new JSONObject(extra == null || extra.isEmpty() ? "{}" : extra); } catch (Exception bad) { x = new JSONObject(); }
        b.setLargeIcon(BitmapFactory.decodeResource(c.getResources(), portrait(x.optString("kind", "news"))));
        JSONArray actions = x.optJSONArray("actions");
        for (int n = 0; actions != null && n < Math.min(actions.length(), 3); n++) {
            JSONObject a = actions.optJSONObject(n);
            if (a == null) continue;
            String what = a.optString("action"), label = a.optString("title");
            if (label.isEmpty()) continue;
            // "done" (the prayer tick, al-Kahf, Stop) and "decline" tell the server without opening the app.
            String post = what.equals("done") ? x.optString("done") : what.equals("decline") ? x.optString("decline") : "";
            PendingIntent act;
            if (post.startsWith("/api/") || what.equals("dismiss")) {
                Intent t = new Intent(c, ActionReceiver.class).setAction("simrah." + what + "." + id)
                        .putExtra("id", id).putExtra("post", post).putExtra("path", path == null ? "/" : path)
                        .putExtra("doneTitle", x.optString("doneTitle")).putExtra("doneBody", x.optString("doneBody"));
                act = PendingIntent.getBroadcast(c, id, t, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            } else {
                Intent t = new Intent(open).setAction("simrah." + what + "." + id);
                act = PendingIntent.getActivity(c, id, t, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            }
            b.addAction(new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_notification_icon), label, act).build());
        }
        nm.notify(id, b.build());
    }
}
