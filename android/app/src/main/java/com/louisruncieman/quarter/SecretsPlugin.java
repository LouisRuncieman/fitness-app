package com.louisruncieman.quarter;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Keeps a secret text for Garmin and one for the AI, each encrypted with a key that never leaves this phone, in the folder that Android
 * leaves out of its backups. See src/garmin/secrets.ts and src/ai/key.ts.
 */
@CapacitorPlugin(name = "Secrets")
public class SecretsPlugin extends Plugin {

    private static final String ALIAS = "quarter-secrets";
    private static final String CIPHER = "AES/GCM/NoPadding";

    @PluginMethod
    public void read(PluginCall call) {
        JSObject result = new JSObject();
        AtomicFile file = file(call);
        try {
            // Also finds what a write that was cut short left behind.
            String[] parts = new String(file.readFully(), StandardCharsets.UTF_8).split(" ");
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
            result.put("text", new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8));
        } catch (java.io.FileNotFoundException none) {
            // Nothing saved yet.
        } catch (GeneralSecurityException | IOException | RuntimeException problem) {
            call.reject("The saved key could not be read.");
            return;
        }
        call.resolve(result);
    }

    /** Without a text, what was saved is deleted. */
    @PluginMethod
    public void write(PluginCall call) {
        String text = call.getString("text");
        AtomicFile file = file(call);
        if (text == null) {
            file.delete();
            call.resolve();
            return;
        }
        FileOutputStream stream = null;
        try {
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.ENCRYPT_MODE, key());
            byte[] hidden = cipher.doFinal(text.getBytes(StandardCharsets.UTF_8));
            String line = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + " " + Base64.encodeToString(hidden, Base64.NO_WRAP);
            stream = file.startWrite();
            stream.write(line.getBytes(StandardCharsets.UTF_8));
            file.finishWrite(stream);
            call.resolve();
        } catch (GeneralSecurityException | IOException | RuntimeException problem) {
            if (stream != null) file.failWrite(stream);
            call.reject("The key could not be saved.");
        }
    }

    /** Garmin's has the file without a name, as it was there first. */
    private AtomicFile file(PluginCall call) {
        String name = "ai".equals(call.getString("name")) ? "secrets-ai" : "secrets";
        return new AtomicFile(new File(getContext().getNoBackupFilesDir(), name));
    }

    private static SecretKey key() throws GeneralSecurityException, IOException {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        SecretKey known = (SecretKey) store.getKey(ALIAS, null);
        if (known != null) return known;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(
            new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return generator.generateKey();
    }
}
