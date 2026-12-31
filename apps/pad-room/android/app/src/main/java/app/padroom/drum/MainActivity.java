package app.padroom.drum;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        bridgeBuilder.addPluginInstance(new FileExportPlugin());
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
