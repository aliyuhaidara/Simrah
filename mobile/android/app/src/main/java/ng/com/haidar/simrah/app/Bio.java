package ng.com.haidar.simrah.app;

import android.app.Activity;
import android.content.Context;
import android.content.DialogInterface;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.util.Arrays;

/**
 * Fingerprint sign-in. The WebView has no passkeys of its own, so the app makes the same answer a browser would
 * (WebAuthn, ES256) and the server checks it the same way. The private key is made in the phone's keystore, never
 * leaves it, and can only sign after a fingerprint. The site and origin are fixed here, not taken from the page.
 */
final class Bio {
    private static final String PREFS = "bio", STORE = "AndroidKeyStore", PREFIX = "pk_";
    private final Activity a;
    private final WebView web;

    Bio(Activity a, WebView web) { this.a = a; this.web = web; }

    boolean can() {
        if (Build.VERSION.SDK_INT < 28) return false;
        if (Build.VERSION.SDK_INT >= 29) {
            BiometricManager m = (BiometricManager) a.getSystemService(Context.BIOMETRIC_SERVICE);
            if (m == null) return false;
            return (Build.VERSION.SDK_INT >= 30 ? m.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) : m.canAuthenticate()) == BiometricManager.BIOMETRIC_SUCCESS;
        }
        return a.getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT);
    }

    /** kind is "add" or "in". The answer goes to window.__simrahBio(request, json). */
    void run(String kind, String request, String challenge) {
        a.runOnUiThread(() -> {
            try {
                Uri here = Uri.parse(String.valueOf(web.getUrl())), home = Uri.parse(a.getString(R.string.site_url));
                if (!"https".equals(here.getScheme()) || !home.getHost().equalsIgnoreCase(here.getHost()) || !can() || !challenge.matches("[A-Za-z0-9_-]{16,200}")) throw new IllegalStateException();
                if ("add".equals(kind)) add(request, challenge, home);
                else signIn(request, challenge, home);
            } catch (KeyPermanentlyInvalidatedException e) { forget(); fail(request, "changed"); }
            catch (Exception e) { fail(request, "failed"); }
        });
    }

    private void add(String request, String challenge, Uri home) throws Exception {
        byte[] id = new byte[32]; new SecureRandom().nextBytes(id);
        String name = b64(id);
        KeyPairGenerator g = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, STORE);
        g.initialize(new KeyGenParameterSpec.Builder(PREFIX + name, KeyProperties.PURPOSE_SIGN)
                .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256)
                .setUserAuthenticationRequired(true).build());
        KeyPair pair = g.generateKeyPair();
        ECPublicKey pub = (ECPublicKey) pair.getPublic();
        Signature s = Signature.getInstance("SHA256withECDSA"); s.initSign(pair.getPrivate());
        prompt("Set up fingerprint sign-in", request, s, () -> remove(name), signed -> {
            byte[] client = client("webauthn.create", challenge, home);
            ByteArrayOutputStream auth = new ByteArrayOutputStream();
            auth.write(head(home, 0x45));                  // user present, user verified, key included
            auth.write(new byte[16]);                      // no device model
            auth.write(new byte[]{0, 32}); auth.write(id);
            // COSE key: {1: 2, 3: -7, -1: 1, -2: x, -3: y}
            auth.write(new byte[]{(byte) 0xA5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20});
            auth.write(fixed(pub.getW().getAffineX().toByteArray()));
            auth.write(new byte[]{0x22, 0x58, 0x20});
            auth.write(fixed(pub.getW().getAffineY().toByteArray()));
            byte[] data = auth.toByteArray();
            // {"fmt": "none", "attStmt": {}, "authData": bytes}
            ByteArrayOutputStream att = new ByteArrayOutputStream();
            att.write(new byte[]{(byte) 0xA3, 0x63, 'f', 'm', 't', 0x64, 'n', 'o', 'n', 'e', 0x67, 'a', 't', 't', 'S', 't', 'm', 't', (byte) 0xA0, 0x68, 'a', 'u', 't', 'h', 'D', 'a', 't', 'a', 0x59, (byte) (data.length >> 8), (byte) data.length});
            att.write(data);
            a.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("last", name).apply();
            return new JSONObject().put("id", name).put("clientDataJSON", b64(client)).put("attestationObject", b64(att.toByteArray()));
        });
    }

    private void signIn(String request, String challenge, Uri home) throws Exception {
        String name = a.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("last", "");
        KeyStore ks = KeyStore.getInstance(STORE); ks.load(null);
        PrivateKey key = name.isEmpty() ? null : (PrivateKey) ks.getKey(PREFIX + name, null);
        if (key == null) { fail(request, "none"); return; }
        Signature s = Signature.getInstance("SHA256withECDSA"); s.initSign(key);
        prompt("Sign in to Simrah", request, s, () -> { }, signed -> {
            byte[] client = client("webauthn.get", challenge, home), auth = head(home, 0x05);
            signed.update(auth);
            signed.update(MessageDigest.getInstance("SHA-256").digest(client));
            return new JSONObject().put("id", name).put("clientDataJSON", b64(client)).put("authenticatorData", b64(auth)).put("signature", b64(signed.sign()));
        });
    }

    private interface Answer { JSONObject make(Signature signed) throws Exception; }

    private void prompt(String title, String request, Signature s, Runnable cancelled, Answer answer) {
        BiometricPrompt p = new BiometricPrompt.Builder(a).setTitle(title)
                .setNegativeButton("Cancel", a.getMainExecutor(), (DialogInterface d, int w) -> { cancelled.run(); fail(request, "cancelled"); }).build();
        p.authenticate(new BiometricPrompt.CryptoObject(s), new CancellationSignal(), a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                try { send(request, answer.make(r.getCryptoObject().getSignature())); }
                catch (Exception e) { cancelled.run(); fail(request, "failed"); }
            }
            @Override public void onAuthenticationError(int code, CharSequence why) { cancelled.run(); fail(request, "cancelled"); }
        });
    }

    private static byte[] client(String type, String challenge, Uri home) throws Exception {
        String origin = "https://" + home.getAuthority();
        return new JSONObject().put("type", type).put("challenge", challenge).put("origin", origin).toString().replace("\\/", "/").getBytes("UTF-8");
    }

    /** rpIdHash, flags, and a counter that stays 0 (the server then does not compare counts). */
    private static byte[] head(Uri home, int flags) throws Exception {
        byte[] out = Arrays.copyOf(MessageDigest.getInstance("SHA-256").digest(home.getHost().getBytes("UTF-8")), 37);
        out[32] = (byte) flags;
        return out;
    }

    private static byte[] fixed(byte[] n) {
        byte[] out = new byte[32];
        int from = Math.max(0, n.length - 32), len = n.length - from;
        System.arraycopy(n, from, out, 32 - len, len);
        return out;
    }

    private static String b64(byte[] b) { return Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING); }

    private void remove(String name) {
        try { KeyStore ks = KeyStore.getInstance(STORE); ks.load(null); ks.deleteEntry(PREFIX + name); } catch (Exception ignored) { }
    }

    private void forget() {
        SharedPreferences p = a.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        remove(p.getString("last", ""));
        p.edit().remove("last").apply();
    }

    private void fail(String request, String why) {
        try { send(request, new JSONObject().put("error", why)); } catch (Exception ignored) { }
    }

    private void send(String request, JSONObject o) {
        web.post(() -> web.evaluateJavascript("window.__simrahBio&&window.__simrahBio(" + JSONObject.quote(request) + "," + o + ")", null));
    }
}
