package ar.laesquina.planillas;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Servidor del "teléfono principal" (modo Wi-Fi)
        registerPlugin(ServidorLocalPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
