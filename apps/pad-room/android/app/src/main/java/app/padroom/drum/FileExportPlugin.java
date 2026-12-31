package app.padroom.drum;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "FileExport")
public class FileExportPlugin extends Plugin {

    private static final int MAX_CHUNK_BYTES = 256 * 1024;
    private File exportDirectory;
    // Access the active export only on the Capacitor task thread.
    private File stagedFile;
    private boolean saving;

    @Override
    public void load() {
        exportDirectory = new File(getContext().getCacheDir(), "file-exports");
        File[] abandonedFiles = exportDirectory.listFiles();
        if (abandonedFiles != null) {
            for (File file : abandonedFiles) {
                file.delete();
            }
        }
    }

    @PluginMethod
    public void begin(PluginCall call) {
        if (stagedFile != null) {
            call.reject("Another export is already in progress.");
            return;
        }
        try {
            if (!exportDirectory.isDirectory() && !exportDirectory.mkdir()) {
                throw new IOException("Could not create the export cache directory.");
            }
            stagedFile = File.createTempFile("export-", ".tmp", exportDirectory);
            call.resolve(new JSObject().put("id", stagedFile.getName()));
        } catch (IOException error) {
            call.reject("Could not prepare the export file.", error);
        }
    }

    @PluginMethod
    public void append(PluginCall call) {
        if (!isActive(call) || saving) {
            call.reject("The export is no longer accepting data.");
            return;
        }
        String data = call.getString("data");
        if (data == null || data.length() > 4 * ((MAX_CHUNK_BYTES + 2) / 3)) {
            call.reject("Invalid export data chunk.");
            return;
        }
        try {
            byte[] bytes = Base64.decode(data, Base64.NO_WRAP);
            if (bytes.length > MAX_CHUNK_BYTES) {
                call.reject("Invalid export data chunk.");
                return;
            }
            try (OutputStream output = new FileOutputStream(stagedFile, true)) {
                output.write(bytes);
            }
            call.resolve();
        } catch (IOException | IllegalArgumentException error) {
            call.reject("Could not stage the export data.", error);
        }
    }

    @PluginMethod
    public void save(PluginCall call) {
        if (!isActive(call) || saving) {
            call.reject("The export is no longer available.");
            return;
        }
        long size = call.getData().optLong("size", -1);
        if (size <= 0 || stagedFile.length() != size) {
            call.reject("The staged export is incomplete. Please try again.");
            return;
        }
        String filename = call.getString("filename");
        String mimeType = call.getString("mimeType");
        boolean supportedType = "application/json".equals(mimeType) || "audio/wav".equals(mimeType) || "audio/midi".equals(mimeType);
        if (filename == null || filename.trim().isEmpty() || !supportedType) {
            call.reject("Invalid export filename or file type.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(mimeType)
            .putExtra(Intent.EXTRA_TITLE, filename);
        saving = true;
        getBridge().executeOnMainThread(() -> {
            try {
                startActivityForResult(call, intent, "destinationChosen");
            } catch (RuntimeException error) {
                execute(() -> {
                    clearStagedFile();
                    call.reject("Could not open the Android save dialog.", error);
                });
            }
        });
    }

    @ActivityCallback
    private void destinationChosen(PluginCall call, ActivityResult activityResult) {
        execute(() -> completeSave(call, activityResult));
    }

    private void completeSave(PluginCall call, ActivityResult activityResult) {
        Intent data = activityResult.getData();
        Uri destination = activityResult.getResultCode() == Activity.RESULT_OK && data != null ? data.getData() : null;
        if (call == null || !isActive(call)) {
            // The activity can be restored after Android has reclaimed the export session.
            removeIncompleteDocument(destination);
            if (call != null) call.reject("The export was interrupted. Please try again.");
            return;
        }
        try {
            if (activityResult.getResultCode() == Activity.RESULT_CANCELED) {
                call.resolve(new JSObject().put("result", "canceled"));
                return;
            }
            if (destination == null) {
                call.reject("Android did not provide a destination for the export.");
                return;
            }
            writeDocument(destination, call.getData().optLong("size", -1));
            call.resolve(new JSObject().put("result", "saved"));
        } catch (IOException | RuntimeException error) {
            removeIncompleteDocument(destination);
            call.reject("Could not write the export to the selected location.", error);
        } finally {
            clearStagedFile();
        }
    }

    private void writeDocument(Uri destination, long expectedSize) throws IOException {
        try (FileInputStream input = new FileInputStream(stagedFile);
             OutputStream output = getContext().getContentResolver().openOutputStream(destination, "w")) {
            if (output == null) throw new IOException("The selected file could not be opened.");
            byte[] buffer = new byte[64 * 1024];
            long totalBytes = 0;
            int bytesRead;
            while ((bytesRead = input.read(buffer)) != -1) {
                output.write(buffer, 0, bytesRead);
                totalBytes += bytesRead;
            }
            if (totalBytes != expectedSize) throw new IOException("The staged export is incomplete.");
        }
    }

    @PluginMethod
    public void discard(PluginCall call) {
        if (isActive(call) && !saving) clearStagedFile();
        call.resolve();
    }

    private boolean isActive(PluginCall call) {
        return stagedFile != null && stagedFile.getName().equals(call.getString("id"));
    }

    private void clearStagedFile() {
        stagedFile.delete();
        stagedFile = null;
        saving = false;
    }

    private void removeIncompleteDocument(Uri destination) {
        if (destination == null) return;
        try {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), destination);
        } catch (IOException | RuntimeException ignored) {
            // Some providers grant writes but decline deletion.
        }
    }
}
