package ng.com.haidar.simrah.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class AlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        Alarms.forget(c, i.getIntExtra("id", 1));
        Notifier.show(c, i.getStringExtra("title"), i.getStringExtra("body"), i.getStringExtra("path"), i.getIntExtra("id", 1), i.getStringExtra("extra"));
    }
}
