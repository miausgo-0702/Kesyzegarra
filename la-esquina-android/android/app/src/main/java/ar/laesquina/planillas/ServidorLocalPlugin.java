package ar.laesquina.planillas;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * "Teléfono principal" en modo Wi-Fi: levanta un servidor en la red local y le pasa
 * cada pedido a la app (evento "peticion"); la app contesta con responder().
 * Mientras está activo deja la pantalla encendida y el Wi-Fi despierto.
 */
@CapacitorPlugin(name = "ServidorLocal")
public class ServidorLocalPlugin extends Plugin {

    private static class Espera {
        final CountDownLatch listo = new CountDownLatch(1);
        volatile JSObject respuesta;
    }

    private ServidorHttp servidor;
    private final Map<String, Espera> pendientes = new ConcurrentHashMap<>();
    private WifiManager.WifiLock wifiLock;
    private int puerto = 8790;

    private static final String PAGINA = "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
            + "<title>Belgrano</title><body style='font-family:sans-serif;background:#F3F5EA;color:#25300A;padding:32px;text-align:center'>"
            + "<h2 style='color:#5E7A12'>Belgrano · Teléfono principal</h2>"
            + "<p>Este QR se escanea <b>desde la app Belgrano</b>:<br>Inicio → <b>Escanear el QR para unirme</b>.</p></body>";

    @PluginMethod
    public void iniciar(PluginCall call) {
        puerto = call.getInt("puerto", 8790);
        try {
            if (servidor == null || !servidor.estaActivo()) {
                servidor = new ServidorHttp(this::atender);
                servidor.iniciar(puerto);
            }
            mantenerDespierto(true);
            JSObject r = new JSObject();
            r.put("ip", ipLocal());
            r.put("puerto", puerto);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("No se pudo abrir el servidor: " + e.getMessage());
        }
    }

    @PluginMethod
    public void detener(PluginCall call) {
        if (servidor != null) servidor.detener();
        servidor = null;
        mantenerDespierto(false);
        for (Espera e : pendientes.values()) e.listo.countDown();
        pendientes.clear();
        call.resolve();
    }

    @PluginMethod
    public void estado(PluginCall call) {
        JSObject r = new JSObject();
        r.put("activo", servidor != null && servidor.estaActivo());
        r.put("ip", ipLocal());
        r.put("puerto", puerto);
        call.resolve(r);
    }

    @PluginMethod
    public void responder(PluginCall call) {
        String id = call.getString("id", "");
        Espera e = pendientes.remove(id);
        if (e != null) { e.respuesta = call.getData(); e.listo.countDown(); }
        call.resolve();
    }

    /** Lo llama el servidor (en otro hilo) por cada pedido. */
    private ServidorHttp.Respuesta atender(ServidorHttp.Peticion p) throws Exception {
        String ruta = p.ruta.split("\\?")[0];
        if (p.metodo.equals("GET") && (ruta.equals("/") || ruta.equals("/index.html")))
            return new ServidorHttp.Respuesta(200, "text/html; charset=utf-8", PAGINA);
        if (!ruta.startsWith("/api/"))
            return new ServidorHttp.Respuesta(404, "text/plain; charset=utf-8", "No encontrado");

        String id = UUID.randomUUID().toString();
        Espera espera = new Espera();
        pendientes.put(id, espera);
        JSObject ev = new JSObject();
        ev.put("id", id);
        ev.put("metodo", p.metodo);
        ev.put("ruta", p.ruta);
        JSObject h = new JSObject();
        for (String k : new String[]{"x-clave", "x-quien", "x-disp"}) if (p.headers.containsKey(k)) h.put(k, p.headers.get(k));
        ev.put("headers", h);
        ev.put("cuerpo", p.cuerpo);
        notifyListeners("peticion", ev);
        if (!espera.listo.await(45, TimeUnit.SECONDS) || espera.respuesta == null) {
            pendientes.remove(id);
            return new ServidorHttp.Respuesta(503, "application/json; charset=utf-8", "{\"error\":\"La app del teléfono principal no respondió: tiene que estar abierta.\"}");
        }
        JSObject r = espera.respuesta;
        return new ServidorHttp.Respuesta(r.getInteger("estado", 200), "application/json; charset=utf-8", r.getString("cuerpo", ""));
    }

    private void mantenerDespierto(boolean si) {
        if (getActivity() != null) getActivity().runOnUiThread(() -> {
            if (si) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        try {
            if (si && wifiLock == null) {
                WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm != null) {
                    wifiLock = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "belgrano:principal");
                    wifiLock.setReferenceCounted(false);
                    wifiLock.acquire();
                }
            } else if (!si && wifiLock != null) {
                wifiLock.release();
                wifiLock = null;
            }
        } catch (Exception ignored) {
        }
    }

    /** IPv4 del teléfono en la red local (Wi-Fi o hotspot). */
    static String ipLocal() {
        String otra = "";
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || a.isLoopbackAddress()) continue;
                    String ip = a.getHostAddress();
                    if (!a.isSiteLocalAddress()) continue;
                    String nombre = ni.getName().toLowerCase();
                    if (nombre.startsWith("wlan") || nombre.startsWith("ap") || nombre.startsWith("swlan")) return ip;
                    if (otra.isEmpty()) otra = ip;
                }
            }
        } catch (Exception ignored) {
        }
        return otra;
    }

    @Override
    protected void handleOnDestroy() {
        if (servidor != null) servidor.detener();
        mantenerDespierto(false);
    }
}
