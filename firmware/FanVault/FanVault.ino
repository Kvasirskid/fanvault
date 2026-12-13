#include <WiFi.h>
#include <WebServer.h>
#include "esp_camera.h"
#include "pins.h"
#if __has_include("config.h")
#include "config.h"
#else
#include "config.example.h"
#endif

WebServer server(80);
bool ready = false;
bool configured = false;
bool serving = false;
unsigned long lastReport = 0;
unsigned long lastRetry = 0;
const char *headers[] = {"Authorization","X-Frame-Nonce"};

void handleCamera(bool photo) {
  server.sendHeader("Cache-Control", "no-store");
  if (strlen(CAMERA_TOKEN)<32 || server.header("Authorization") != String("Bearer ")+CAMERA_TOKEN) {
    server.send(401);
    return;
  }
  if (!ready) { server.send(503); return; }
  if (!photo) { server.send(200,"application/json","{\"ready\":true}"); return; }
  String nonce=server.header("X-Frame-Nonce");
  if (nonce.length()!=32 || strspn(nonce.c_str(),"0123456789abcdef")!=32) { server.send(400); return; }
  // Drain a pending buffer, then wait for a fresh exposure.
  camera_fb_t *frame=esp_camera_fb_get();
  if (frame) esp_camera_fb_return(frame);
  frame=esp_camera_fb_get();
  if (!frame) { server.send(503); return; }
  server.sendHeader("X-Frame-Nonce",nonce);
  server.setContentLength(frame->len);
  server.send(200,"image/jpeg","");
  server.client().write(frame->buf,frame->len);
  esp_camera_fb_return(frame);
}

void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println("FANVAULT ESP32-CAM starting");
  configured = strlen(WIFI_NAME) && strlen(CAMERA_TOKEN)>=32;
  if (!configured) {
    Serial.println("Set WIFI_NAME and CAMERA_TOKEN in config.h, then upload again");
    return;
  }
  camera_config_t c={};
  c.pin_d0=D[0]; c.pin_d1=D[1]; c.pin_d2=D[2]; c.pin_d3=D[3];
  c.pin_d4=D[4]; c.pin_d5=D[5]; c.pin_d6=D[6]; c.pin_d7=D[7];
  c.pin_xclk=XCLK; c.pin_pclk=PCLK; c.pin_vsync=VSYNC; c.pin_href=HREF;
  c.pin_sccb_sda=SDA_CAM; c.pin_sccb_scl=SCL_CAM; c.pin_pwdn=PWDN; c.pin_reset=RESET_PIN;
  c.xclk_freq_hz=20000000; c.ledc_timer=LEDC_TIMER_0; c.ledc_channel=LEDC_CHANNEL_0;
  c.pixel_format=PIXFORMAT_JPEG; c.frame_size=psramFound()?FRAMESIZE_SVGA:FRAMESIZE_VGA;
  c.fb_location=psramFound()?CAMERA_FB_IN_PSRAM:CAMERA_FB_IN_DRAM;
  c.jpeg_quality=12; c.fb_count=1;
  esp_err_t cameraError = esp_camera_init(&c);
  ready = cameraError == ESP_OK;
  Serial.printf("Camera init: %s (0x%x)\n", esp_err_to_name(cameraError), (unsigned)cameraError);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_NAME,WIFI_PASSWORD);
  Serial.println("Connecting to Wi-Fi");
  lastRetry = millis();
  server.collectHeaders(headers,2);
  server.on("/status",HTTP_GET,[]{ handleCamera(false); });
  server.on("/capture",HTTP_GET,[]{ handleCamera(true); });
}

void loop() {
  const unsigned long now = millis();
  if (!configured) {
    if (now - lastReport >= 5000) {
      Serial.println("FANVAULT configuration missing. Edit config.h and upload again.");
      lastReport = now;
    }
    delay(50);
    return;
  }
  if (WiFi.status() != WL_CONNECTED) {
    if (serving) {
      server.stop();
      serving = false;
      Serial.println("Wi-Fi disconnected");
    }
    if (now - lastReport >= 5000) {
      Serial.printf("Waiting for Wi-Fi (status %d). Check 2.4 GHz network and password.\n", (int)WiFi.status());
      lastReport = now;
    }
    if (now - lastRetry >= 30000) {
      WiFi.reconnect();
      lastRetry = now;
    }
    delay(50);
    return;
  }
  if (!serving || now - lastReport >= 10000) {
    if (!serving) server.begin();
    serving = true;
    Serial.printf("FANVAULT camera=%s IP=%s\n", ready ? "ready" : "failed", WiFi.localIP().toString().c_str());
    lastReport = now;
  }
  server.handleClient();
  delay(2);
}
