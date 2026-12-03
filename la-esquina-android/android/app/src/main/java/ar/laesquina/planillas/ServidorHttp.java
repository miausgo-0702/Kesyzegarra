package ar.laesquina.planillas;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;

/**
 * Servidor HTTP mínimo para el "teléfono principal" (modo Wi-Fi).
 * No sabe nada de la app: cada pedido se lo pasa al {@link Manejador}
 * (que en el APK lo resuelve el código JavaScript de la app) y devuelve la respuesta.
 * Java puro, sin dependencias de Android, para poder probarlo en una computadora.
 */
public class ServidorHttp {

    public static class Peticion {
        public String metodo, ruta;
        public Map<String, String> headers = new HashMap<>();
        public String cuerpo = "";
    }

    public static class Respuesta {
        public int estado = 200;
        public String tipo = "application/json; charset=utf-8";
        public String cuerpo = "";
        public Respuesta(int estado, String tipo, String cuerpo) { this.estado = estado; this.tipo = tipo; this.cuerpo = cuerpo; }
    }

    public interface Manejador { Respuesta atender(Peticion p) throws Exception; }

    private static final int MAX_CUERPO = 40 * 1024 * 1024;
    private final Manejador manejador;
    private ServerSocket socket;
    private ExecutorService pool;
    private volatile boolean activo;

    public ServidorHttp(Manejador manejador) { this.manejador = manejador; }

    public synchronized void iniciar(int puerto) throws IOException {
        if (activo) return;
        socket = new ServerSocket();
        socket.setReuseAddress(true);
        socket.bind(new InetSocketAddress(InetAddress.getByName("0.0.0.0"), puerto));
        pool = Executors.newFixedThreadPool(8);
        activo = true;
        Thread t = new Thread(() -> {
            while (activo) {
                try {
                    Socket s = socket.accept();
                    pool.execute(() -> atender(s));
                } catch (IOException e) {
                    if (!activo) break;
                }
            }
        }, "belgrano-servidor");
        t.setDaemon(true);
        t.start();
    }

    public synchronized void detener() {
        activo = false;
        try { if (socket != null) socket.close(); } catch (IOException ignored) {}
        if (pool != null) pool.shutdownNow();
    }

    public boolean estaActivo() { return activo; }

    private void atender(Socket s) {
        try (Socket sock = s) {
            sock.setSoTimeout(30000);
            InputStream in = new BufferedInputStream(sock.getInputStream());
            OutputStream out = sock.getOutputStream();
            String cabecera = leerCabecera(in);
            if (cabecera == null) return;
            String[] lineas = cabecera.split("\r\n");
            String[] primera = lineas[0].split(" ");
            if (primera.length < 2) { escribir(out, new Respuesta(400, "text/plain; charset=utf-8", "pedido inválido"), false); return; }
            Peticion p = new Peticion();
            p.metodo = primera[0].toUpperCase(Locale.ROOT);
            p.ruta = primera[1];
            for (int i = 1; i < lineas.length; i++) {
                int dp = lineas[i].indexOf(':');
                if (dp > 0) p.headers.put(lineas[i].substring(0, dp).trim().toLowerCase(Locale.ROOT), lineas[i].substring(dp + 1).trim());
            }
            boolean aceptaGzip = p.headers.getOrDefault("accept-encoding", "").contains("gzip");
            int largo = 0;
            try { largo = Integer.parseInt(p.headers.getOrDefault("content-length", "0")); } catch (NumberFormatException ignored) {}
            if (largo < 0 || largo > MAX_CUERPO) { escribir(out, new Respuesta(413, "text/plain; charset=utf-8", "demasiado grande"), false); return; }
            byte[] cuerpo = leerExacto(in, largo);
            if (p.headers.getOrDefault("content-encoding", "").contains("gzip") && cuerpo.length > 0) cuerpo = descomprimir(cuerpo);
            p.cuerpo = new String(cuerpo, StandardCharsets.UTF_8);

            if (p.metodo.equals("OPTIONS")) { escribir(out, new Respuesta(204, "text/plain", ""), false); return; }
            Respuesta r;
            try { r = manejador.atender(p); }
            catch (Exception e) { r = new Respuesta(503, "application/json; charset=utf-8", "{\"error\":\"el teléfono principal no respondió\"}"); }
            if (r == null) r = new Respuesta(503, "application/json; charset=utf-8", "{\"error\":\"sin respuesta\"}");
            escribir(out, r, aceptaGzip);
        } catch (IOException ignored) {
        }
    }

    private static String leerCabecera(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int estado = 0, c;
        while ((c = in.read()) != -1) {
            b.write(c);
            if (b.size() > 64 * 1024) return null;
            if (c == '\r' && (estado == 0 || estado == 2)) estado++;
            else if (c == '\n' && (estado == 1 || estado == 3)) { estado++; if (estado == 4) break; }
            else estado = 0;
        }
        if (estado != 4) return null;
        return b.toString("ISO-8859-1");
    }

    private static byte[] leerExacto(InputStream in, int largo) throws IOException {
        byte[] buf = new byte[largo];
        int leido = 0;
        while (leido < largo) {
            int n = in.read(buf, leido, largo - leido);
            if (n < 0) throw new IOException("cuerpo incompleto");
            leido += n;
        }
        return buf;
    }

    private static byte[] descomprimir(byte[] datos) throws IOException {
        try (GZIPInputStream g = new GZIPInputStream(new ByteArrayInputStream(datos))) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = g.read(buf)) > 0) { b.write(buf, 0, n); if (b.size() > MAX_CUERPO) throw new IOException("demasiado grande"); }
            return b.toByteArray();
        }
    }

    private static String textoEstado(int e) {
        switch (e) {
            case 200: return "OK"; case 204: return "No Content"; case 400: return "Bad Request"; case 401: return "Unauthorized";
            case 404: return "Not Found"; case 405: return "Method Not Allowed"; case 409: return "Conflict"; case 413: return "Payload Too Large";
            case 429: return "Too Many Requests"; default: return e >= 500 ? "Service Unavailable" : "OK";
        }
    }

    private static void escribir(OutputStream out, Respuesta r, boolean gzip) throws IOException {
        byte[] cuerpo = r.cuerpo == null ? new byte[0] : r.cuerpo.getBytes(StandardCharsets.UTF_8);
        boolean comprimir = gzip && cuerpo.length > 2048;
        if (comprimir) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            try (GZIPOutputStream g = new GZIPOutputStream(b)) { g.write(cuerpo); }
            cuerpo = b.toByteArray();
        }
        StringBuilder h = new StringBuilder();
        h.append("HTTP/1.1 ").append(r.estado).append(' ').append(textoEstado(r.estado)).append("\r\n");
        h.append("Content-Type: ").append(r.tipo).append("\r\n");
        h.append("Content-Length: ").append(cuerpo.length).append("\r\n");
        if (comprimir) h.append("Content-Encoding: gzip\r\n");
        h.append("Cache-Control: no-store\r\n");
        h.append("Access-Control-Allow-Origin: *\r\n");
        h.append("Access-Control-Allow-Headers: Content-Type, Content-Encoding, X-Clave, X-Quien, X-Disp\r\n");
        h.append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n");
        h.append("Access-Control-Allow-Private-Network: true\r\n");
        h.append("Access-Control-Max-Age: 86400\r\n");
        h.append("Connection: close\r\n\r\n");
        out.write(h.toString().getBytes(StandardCharsets.ISO_8859_1));
        out.write(cuerpo);
        out.flush();
    }
}
