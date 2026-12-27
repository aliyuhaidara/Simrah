package ng.com.haidar.simrah.app;

/** Script run on every page: gives the site the Notification API (Android's web view has none) through the app's own notifications. */
final class Shim {
    private Shim() {}
    static final String JS = "(function(){try{if(window.__simrahShim||!window.SimrahAndroid)return;window.__simrahShim=1;"
        + "var B=window.SimrahAndroid;document.documentElement.classList.add('in-app','in-android-app','in-native-webview');"
        + "var perm=function(){return B.canNotify()?'granted':'default'};"
        + "function N(t,o){o=o||{};B.notify(String(t),String(o.body||''),(o.data&&o.data.url)||'/');this.title=t;this.close=function(){};}"
        + "Object.defineProperty(N,'permission',{get:perm});"
        + "N.requestPermission=function(cb){var p=perm();if(cb)cb(p);return Promise.resolve(p)};"
        + "window.Notification=N;"
        + "if(window.ServiceWorkerRegistration)ServiceWorkerRegistration.prototype.showNotification=function(t,o){N.call({},t,o);return Promise.resolve()};"
        + "}catch(e){}})();";
}
