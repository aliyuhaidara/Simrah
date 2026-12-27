# Simrah for Android (standalone)

A native Android app with its own WebView that shows the Simrah site. It does not use Chrome or a Trusted Web Activity.
Package `ng.com.haidar.simrah.app`, so it installs next to the older Chrome-based test app (`ng.com.haidar.simrah`).

Build: `ANDROID_HOME=… ./gradlew assembleRelease` (JDK 17, Android platform 35 and build-tools 35). APK: `app/build/outputs/apk/release/app-release.apk`.
Environment: `SIMRAH_URL` (default https://study.haidar.com.ng), `SIMRAH_VERSION_CODE` (raise for each release),
`CM_KEYSTORE_PATH`, `CM_KEYSTORE_PASSWORD`, `CM_KEY_ALIAS`, `CM_KEY_PASSWORD`. Never commit the keystore: later versions only install over this one if signed with the same key.

What it does: sign-in cookies kept, microphone and camera (asks Android first), file and camera upload, downloads to Downloads
(normal links, blob: files such as Simcut exports, data: files), location for prayer times, back button, full-screen video, offline
page, links to other sites open in the browser, fingerprint sign-in (the app answers the site's passkey question itself, see Bio.java;
Android 9 or newer). The page gets `window.SimrahAndroid` (notify, schedule, cancel) and a `Notification`
shim, so local notifications and alarms work without Google services.

Not possible this way: web push from the server (needs Firebase and a google-services.json from Haidar's Firebase project), and alarms
set before a phone restart until the app is opened again.
