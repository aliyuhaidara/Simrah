package ng.com.haidar.simrah.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** Saves files the site offers for download into the phone's Downloads folder: normal links, blob: (Simcut exports) and data: files. */
final class Downloads {
    private Downloads() {}

    static void start(Activity a, WebView web, String url, String ua, String disposition, String mime) {
        String name = URLUtil.guessFileName(url, disposition, mime);
        if (url.startsWith("blob:")) { fromBlob(web, url, name, mime); return; }
        if (url.startsWith("data:")) {
            int comma = url.indexOf(',');
            if (comma < 0) return;
            String head = url.substring(0, comma), body = url.substring(comma + 1);
            byte[] bytes = head.contains(";base64") ? Base64.decode(body, Base64.DEFAULT) : Uri.decode(body).getBytes();
            String m = head.substring(5).split(";")[0];
            save(a, bytes, "download".equals(name) ? "simrah-file" : name, m.isEmpty() ? mime : m);
            return;
        }
        try {
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.setMimeType(mime);
            r.addRequestHeader("User-Agent", ua);
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null) r.addRequestHeader("Cookie", cookie);
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            ((DownloadManager) a.getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
            Toast.makeText(a, "Downloading " + name, Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(a, "Couldn't download that file.", Toast.LENGTH_LONG).show();
        }
    }

    /** A blob: address only exists inside the page, so the page reads it and hands the bytes over in pieces. */
    private static void fromBlob(WebView web, String url, String name, String mime) {
        String js = "(async()=>{try{const r=await fetch(" + quote(url) + ");const b=await r.blob();const id=String(Date.now());"
                + "const n=Math.ceil(b.size/196608)||1;"
                + "for(let i=0;i<n;i++){const part=b.slice(i*196608,(i+1)*196608);"
                + "const s=await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(String(f.result).split(',')[1]||'');f.readAsDataURL(part);});"
                + "SimrahAndroid.saveChunk(id," + quote(name) + "," + quote(mime == null || mime.isEmpty() ? "application/octet-stream" : mime) + ",s,i===n-1);}"
                + "}catch(e){SimrahAndroid.saveFailed(String(e));}})();";
        web.evaluateJavascript(js, null);
    }

    private static String quote(String s) { return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", " ") + "\""; }

    /** Writes the bytes into Downloads (MediaStore on Android 10 and later). Returns the saved name or null. */
    static String save(Context c, byte[] bytes, String name, String mime) {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri u = c.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) throw new Exception("no place");
                try (OutputStream o = c.getContentResolver().openOutputStream(u)) { o.write(bytes); }
            } else {
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                dir.mkdirs();
                File f = new File(dir, name);
                try (FileOutputStream o = new FileOutputStream(f)) { o.write(bytes); }
            }
            toast(c, "Saved to Downloads: " + name);
            return name;
        } catch (Exception e) {
            toast(c, "Couldn't save " + name);
            return null;
        }
    }

    static void toast(Context c, String t) {
        if (c instanceof Activity) ((Activity) c).runOnUiThread(() -> Toast.makeText(c, t, Toast.LENGTH_LONG).show());
    }
}
