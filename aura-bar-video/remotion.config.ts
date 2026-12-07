// Configuración de render de Remotion (se aplica a `npx remotion render` y al Studio).
import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(95);
Config.setCodec("h264");
Config.setCrf(16); // menor = más calidad (18 ya es muy bueno para redes)
Config.setPixelFormat("yuv420p"); // máxima compatibilidad (Instagram, TikTok, WhatsApp)
Config.setOverwriteOutput(true);
