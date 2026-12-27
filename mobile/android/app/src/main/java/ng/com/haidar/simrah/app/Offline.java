package ng.com.haidar.simrah.app;

final class Offline {
    private Offline() {}

    /** Shown when the first page can't be loaded: no internet, and nothing saved yet by the site's offline cache. */
    static String page(String failed) {
        String retry = failed.replace("'", "%27");
        return "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><title>Simrah</title>"
            + "<style>html,body{height:100%;margin:0}body{background:#062a4a;color:#fff;font:16px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;box-sizing:border-box}"
            + "h1{font-size:22px;margin:0 0 8px}p{opacity:.8;margin:0 0 20px;line-height:1.4}button{background:#f5b301;color:#062a4a;border:0;border-radius:999px;padding:12px 28px;font-size:16px;font-weight:700}</style>"
            + "<div><h1>You're offline</h1><p>Simrah can't reach the internet right now.<br>Pages you've opened before work offline. Open one from the back button, or try again.</p>"
            + "<button onclick=\"location.href='" + retry + "'\">Try again</button></div>";
    }
}
