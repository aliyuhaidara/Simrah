package ng.com.haidar.simrah.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;


import java.util.ArrayList;
import java.util.List;

/**
 * Simrah as its own Android app: the site runs inside this app's own WebView, so Chrome is not needed.
 * Covers what the site needs on a phone: sign-in cookies, microphone and camera, file pick and camera upload,
 * downloads (including blob: files such as Simcut exports), location for prayer times, the back button,
 * full-screen video, an offline page, and local notifications and alarms through window.SimrahAndroid.
 */
public class MainActivity extends Activity {
    private static final int REQ_RUNTIME = 41, REQ_FILE = 42;

    private WebView web;
    private FrameLayout root;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingWebPermission;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;
    private String host, home;
    private boolean offlineShown;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        host = getString(R.string.site_host);
        home = getString(R.string.site_url) + "/?source=twa";

        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF062A4A);
        web = new WebView(this);
        web.setBackgroundColor(0xFF062A4A);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setGeolocationEnabled(true);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(true);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString().replace("; wv", "") + " SimrahApp-Android");
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(web, true);

        web.addJavascriptInterface(new Bridge(this, web), "SimrahAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener((url, ua, cd, mime, len) -> Downloads.start(this, web, url, ua, cd, mime));

        try {   // Firebase push: fetch this phone's token (does nothing in a build without google-services.json)
            com.google.firebase.messaging.FirebaseMessaging.getInstance().getToken().addOnSuccessListener(t -> PushService.saveToken(this, t));
        } catch (Throwable ignored) { /* built without Firebase */ }
        askNotificationsOnce();
        if (Build.VERSION.SDK_INT <= 28 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, 43);
        if (b != null) web.restoreState(b); else open(getIntent());   // open() also takes files sent from other apps
    }

    @Override public void onBackPressed() {
        if (customView != null) hideCustom();
        else if (web.canGoBack()) { offlineShown = false; web.goBack(); }
        else super.onBackPressed();
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); open(i); }
    @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }
    @Override protected void onResume() { super.onResume(); web.onResume(); CookieManager.getInstance().flush(); }
    @Override protected void onPause() { web.onPause(); CookieManager.getInstance().flush(); super.onPause(); }
    @Override protected void onDestroy() { if (web != null) { root.removeAllViews(); web.destroy(); } super.onDestroy(); }

    /** Opens the launch link, a tapped notification's page, or a simrah link from another app. */
    private void open(Intent i) {
        String target = home;
        if (Shared.take(i)) { web.loadUrl(home + "&shared=phone"); return; }
        if (i != null && Intent.ACTION_SEND.equals(i.getAction())) {   // words or a link shared to Simrah go to the chat
            CharSequence words = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (words != null && words.length() > 0) {
                String q = words.length() > 2000 ? words.subSequence(0, 2000).toString() : words.toString();
                web.loadUrl(withSource(getString(R.string.site_url) + "/chat?q=" + Uri.encode(q)));
                return;
            }
        }
        if (i != null) {
            String p = i.getStringExtra("open");
            Uri d = i.getData();
            if (p != null && p.startsWith("/")) target = getString(R.string.site_url) + p;
            else if (d != null && host.equalsIgnoreCase(d.getHost())) target = d.toString();
        }
        web.loadUrl(withSource(target));
    }

    private static String withSource(String url) {
        return url.contains("source=") ? url : url + (url.contains("?") ? "&" : "?") + "source=twa";
    }

    private boolean online() {
        ConnectivityManager c = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        return c != null && c.getActiveNetwork() != null;
    }

    private void askNotificationsOnce() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 40);
    }

    /* ---------- links, errors, the shim ---------- */

    private class Client extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String sch = u.getScheme() == null ? "" : u.getScheme();
            if (sch.equals("http") || sch.equals("https")) {
                if (host.equalsIgnoreCase(u.getHost()) || u.getHost() != null && u.getHost().endsWith("." + host.substring(host.indexOf('.') + 1))
                        || isAuthOrPay(u.getHost())) return false;   // stays inside the app
            }
            if (sch.equals("blob") || sch.equals("data") || sch.equals("about") || sch.equals("javascript")) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { /* nothing opens it */ }
            return true;
        }
        @Override public void onPageStarted(WebView v, String url, Bitmap f) {
            super.onPageStarted(v, url, f);
            Bridge.onSite = host.equalsIgnoreCase(Uri.parse(url).getHost());
            if (!url.startsWith("data:")) offlineShown = false;
            v.evaluateJavascript(Shim.JS, null);
        }
        @Override public void onPageFinished(WebView v, String url) {
            super.onPageFinished(v, url);
            v.evaluateJavascript(Shim.JS, null);
            CookieManager.getInstance().flush();
        }
        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (r.isForMainFrame()) { offlineShown = true; v.loadDataWithBaseURL(getString(R.string.site_url) + "/", Offline.page(r.getUrl().toString()), "text/html", "utf-8", null); }
        }
    }

    /** Sign-in and payment pages the site hands over to (Google sign-in, Paystack). Opened inside the app so the session returns. */
    private static boolean isAuthOrPay(String h) {
        if (h == null) return false;
        return h.endsWith("paystack.com") || h.endsWith("paystack.co") || h.equals("accounts.google.com") || h.endsWith("google.com") && h.startsWith("accounts.");
    }

    /* ---------- microphone, camera, location, files, full screen ---------- */

    private class Chrome extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest req) {
            runOnUiThread(() -> {
                List<String> need = new ArrayList<>();
                for (String r : req.getResources()) {
                    if (r.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) need.add(Manifest.permission.RECORD_AUDIO);
                    if (r.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) need.add(Manifest.permission.CAMERA);
                }
                List<String> missing = new ArrayList<>();
                for (String p : need) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
                if (missing.isEmpty()) { req.grant(req.getResources()); return; }
                pendingWebPermission = req;
                requestPermissions(missing.toArray(new String[0]), REQ_RUNTIME);
            });
        }
        @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) { cb.invoke(origin, true, false); return; }
            pendingGeoCallback = cb; pendingGeoOrigin = origin;
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_RUNTIME + 1);
        }
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = cb;
            try { startActivityForResult(filePicker(p), REQ_FILE); }
            catch (ActivityNotFoundException e) { fileCallback = null; return false; }
            return true;
        }
        @Override public void onShowCustomView(View view, CustomViewCallback cb) {
            if (customView != null) { cb.onCustomViewHidden(); return; }
            customView = view; customViewCallback = cb;
            root.addView(view, new FrameLayout.LayoutParams(-1, -1));
            web.setVisibility(View.GONE);
            view.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
        @Override public void onHideCustomView() { hideCustom(); }
    }

    private void hideCustom() {
        if (customView == null) return;
        root.removeView(customView); customView = null;
        web.setVisibility(View.VISIBLE);
        root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        if (customViewCallback != null) customViewCallback.onCustomViewHidden();
    }

    /** The picker for a page's file input. FileChooserParams.createIntent() takes only the first kind of file and only one
     *  file, so "several videos and pictures" has to be asked for here. */
    private static Intent filePicker(WebChromeClient.FileChooserParams p) {
        java.util.List<String> types = new java.util.ArrayList<>();
        boolean any = false;
        String[] accept = p.getAcceptTypes();
        if (accept != null) for (String group : accept) for (String t : group.split(",")) {
            t = t.trim().toLowerCase(java.util.Locale.ROOT);
            if (t.isEmpty()) continue;
            if (t.startsWith(".")) { String mime = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(t.substring(1)); if (mime == null) any = true; else t = mime; }
            if (t.contains("/") && !types.contains(t)) types.add(t);
        }
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(!any && types.size() == 1 ? types.get(0) : "*/*");
        if (!any && types.size() > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
        if (p.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        return Intent.createChooser(i, "Choose");
    }

    /** Every file that was picked: several arrive as clip data, one as the intent's data. */
    private static Uri[] chosen(int result, Intent data) {
        if (result != RESULT_OK || data == null) return null;
        android.content.ClipData c = data.getClipData();
        if (c != null && c.getItemCount() > 0) {
            Uri[] all = new Uri[c.getItemCount()];
            for (int n = 0; n < all.length; n++) all[n] = c.getItemAt(n).getUri();
            return all;
        }
        return data.getData() != null ? new Uri[] { data.getData() } : null;
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(chosen(result, data));
            fileCallback = null;
        } else super.onActivityResult(code, result, data);
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        boolean all = res.length > 0;
        for (int r : res) if (r != PackageManager.PERMISSION_GRANTED) all = false;
        if (code == REQ_RUNTIME && pendingWebPermission != null) {
            if (all) pendingWebPermission.grant(pendingWebPermission.getResources()); else pendingWebPermission.deny();
            pendingWebPermission = null;
        } else if (code == REQ_RUNTIME + 1 && pendingGeoCallback != null) {
            pendingGeoCallback.invoke(pendingGeoOrigin, all, false);
            pendingGeoCallback = null;
        }
    }
}
