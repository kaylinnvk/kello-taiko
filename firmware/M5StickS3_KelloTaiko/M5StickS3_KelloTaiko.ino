// KELLO TAIKO — M5Stick S3 drum board firmware
//
// One board plays one side of the drum. There is no drum-strike sensor on the
// StickS3, so a "strike" is an acceleration spike while the stick is swung
// down. Holding the board level = DON, rolling it sideways (> KA_TILT_DEG)
// before the strike = KA.
//
// The board shows, color-coded, what it just hit:
//   red   DON        blue   KA        rainbow  DON (both boards)
//   amber ROLL       yellow BALLOON   idle screen shows DON/KA aim
//
// Serial protocol (115200, line based, see docs/hardware.md):
//   board -> host   B,<id>               boot banner (repeats until side is set)
//                   E,<kind>             kind 0 = don, 1 = ka
//                   D,<pitch>,<roll>     calibration telemetry, 5 Hz
//   host -> board   S,<left|right>       side label
//                   L,<mode>[,<a>,<b>]   display mode (0 idle 1 don 2 ka
//                                        3 DON 4 roll 5 balloon hits/required)

#include <M5Unified.h>

namespace {

constexpr int SCREEN_W = 135;
constexpr int SCREEN_H = 240;

// Tuning. No axis is hard-coded: at boot the board records the pose you hold
// it in (CAL_MS) and any later tilt away from that pose past KA_TILT_DEG
// counts as KA. STRIKE_G is the dynamic acceleration spike (1 g = 9.8 m/s^2)
// that counts as a strike. The A button always works as a manual strike.
constexpr float KA_TILT_DEG = 22.0f;
constexpr float STRIKE_G = 0.55f;
constexpr uint32_t REFRACTORY_MS = 130;
constexpr uint32_t LOCAL_HOLD_MS = 300;
constexpr uint32_t HOST_HOLD_MS = 450;
constexpr uint32_t SAMPLE_MS = 5;
constexpr uint32_t DRAW_MS = 40;
constexpr uint32_t DEBUG_MS = 200;
constexpr uint32_t BANNER_MS = 1000;
constexpr uint32_t CAL_MS = 1200;

const uint16_t C_BG = 0x2945;      // deep purple
const uint16_t C_DON = 0xF8AE;     // #ff7180
const uint16_t C_KA = 0x65FD;      // #66bde9
const uint16_t C_ROLL = 0xFEB5;    // #ffd66e
const uint16_t C_CREAM = 0xFF7A;   // #fff4e5
const uint16_t C_INK = 0x61AF;     // #63347c

enum Mode : uint8_t { MODE_IDLE = 0, MODE_DON = 1, MODE_KA = 2, MODE_BIG = 3, MODE_ROLL = 4, MODE_BALLOON = 5 };

char deviceId[9] = "unknown";
char sideName[8] = "";
bool sideKnown = false;

float gravity[3] = {0, 0, 1};
float refG[3] = {0, 0, 1};   // pose captured at boot = "level"
float calSum[3] = {0, 0, 0};
uint32_t calCount = 0;
bool calibrated = false;
uint32_t calStartAt = 0;
float pitchDeg = 0;
float rollDeg = 0;
float tiltDeg = 0;           // angle away from the boot pose (0..180)

uint8_t hostMode = MODE_IDLE;
uint8_t hostBalloonHits = 0;
uint8_t hostBalloonRequired = 0;
uint32_t hostModeUntil = 0;

uint8_t localMode = MODE_IDLE;
uint32_t localModeUntil = 0;

uint32_t lastStrikeAt = 0;
uint32_t lastSampleAt = 0;
uint32_t lastDrawAt = 0;
uint32_t lastDebugAt = 0;
uint32_t lastBannerAt = 0;
uint16_t hitSeq = 0;
uint16_t strikes = 0;

char lineBuf[32];
size_t lineLen = 0;

uint16_t hsv565(float h, float s, float v) {
  float c = v * s;
  float x = c * (1 - fabsf(fmodf(h / 60.0f, 2.0f) - 1));
  float m = v - c;
  float r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return M5.Display.color565((uint8_t)((r + m) * 255), (uint8_t)((g + m) * 255), (uint8_t)((b + m) * 255));
}

void sendLine(const char* fmt, ...) {
  char out[64];
  va_list args;
  va_start(args, fmt);
  vsnprintf(out, sizeof(out), fmt, args);
  va_end(args);
  Serial.println(out);
}

void parseHostLine(char* line) {
  char* tag = strtok(line, ",");
  if (!tag) return;
  if (tag[0] == 'S') {
    const char* side = strtok(nullptr, ",");
    if (!side) return;
    snprintf(sideName, sizeof(sideName), "%s", side[0] == 'l' ? "LEFT" : "RIGHT");
    sideKnown = true;
    return;
  }
  if (tag[0] != 'L') return;
  const char* mode = strtok(nullptr, ",");
  if (!mode) return;
  hostMode = (uint8_t)constrain(atoi(mode), 0, 5);
  const char* a = strtok(nullptr, ",");
  const char* b = strtok(nullptr, ",");
  hostBalloonHits = a ? (uint8_t)constrain(atoi(a), 0, 255) : 0;
  hostBalloonRequired = b ? (uint8_t)constrain(atoi(b), 0, 255) : 0;
  hostModeUntil = millis() + HOST_HOLD_MS;
}

void pollSerial() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      if (lineLen > 0) {
        lineBuf[lineLen] = '\0';
        parseHostLine(lineBuf);
        lineLen = 0;
      }
    } else if (lineLen < sizeof(lineBuf) - 1) {
      lineBuf[lineLen++] = c;
    }
  }
}

void triggerStrike(uint32_t now) {
  if (now - lastStrikeAt <= REFRACTORY_MS) return;
  lastStrikeAt = now;
  uint8_t kind = tiltDeg >= KA_TILT_DEG ? 1 : 0; // 0 don, 1 ka
  localMode = kind == 0 ? MODE_DON : MODE_KA;
  localModeUntil = now + LOCAL_HOLD_MS;
  strikes++;
  sendLine("E,%u,%u", (unsigned)hitSeq++, (unsigned)kind);
}

void sampleImu(uint32_t now) {
  if (now - lastSampleAt < SAMPLE_MS) return;
  lastSampleAt = now;

  float ax = 0, ay = 0, az = 1;
  if (!M5.Imu.getAccel(&ax, &ay, &az)) return;

  // Boot calibration: average the resting pose, use it as the level reference.
  if (!calibrated) {
    if (calStartAt == 0) calStartAt = now;
    calSum[0] += ax;
    calSum[1] += ay;
    calSum[2] += az;
    calCount++;
    if (now - calStartAt >= CAL_MS && calCount > 20) {
      float len = sqrtf(calSum[0] * calSum[0] + calSum[1] * calSum[1] + calSum[2] * calSum[2]);
      if (len > 0.001f) {
        refG[0] = calSum[0] / len;
        refG[1] = calSum[1] / len;
        refG[2] = calSum[2] / len;
      }
      gravity[0] = refG[0];
      gravity[1] = refG[1];
      gravity[2] = refG[2];
      calibrated = true;
    }
    return;
  }

  gravity[0] += (ax - gravity[0]) * 0.12f;
  gravity[1] += (ay - gravity[1]) * 0.12f;
  gravity[2] += (az - gravity[2]) * 0.12f;

  float glen = sqrtf(gravity[0] * gravity[0] + gravity[1] * gravity[1] + gravity[2] * gravity[2]);
  float cosT = glen > 0.001f
                   ? (gravity[0] * refG[0] + gravity[1] * refG[1] + gravity[2] * refG[2]) / glen
                   : 1.0f;
  if (cosT > 1.0f) cosT = 1.0f;
  if (cosT < -1.0f) cosT = -1.0f;
  tiltDeg = acosf(cosT) * 180.0f / PI;

  pitchDeg = atan2f(-gravity[1], sqrtf(gravity[0] * gravity[0] + gravity[2] * gravity[2])) * 180.0f / PI;
  rollDeg = atan2f(gravity[0], gravity[2]) * 180.0f / PI;

  float dx = ax - gravity[0];
  float dy = ay - gravity[1];
  float dz = az - gravity[2];
  float dyn = sqrtf(dx * dx + dy * dy + dz * dz);

  if (dyn > STRIKE_G) triggerStrike(now);
}

uint8_t activeMode(uint32_t now) {
  bool hostActive = hostMode != MODE_IDLE && (hostMode == MODE_ROLL || hostMode == MODE_BALLOON || now < hostModeUntil);
  if (hostActive) return hostMode;
  if (localMode != MODE_IDLE && now < localModeUntil) return localMode;
  return MODE_IDLE;
}

void draw(uint32_t now) {
  if (now - lastDrawAt < DRAW_MS) return;
  lastDrawAt = now;
  uint8_t mode = activeMode(now);

  uint16_t bg = C_BG;
  const char* word = "READY";
  const char* sub = sideKnown ? sideName : "NO SIDE";
  uint16_t fg = C_CREAM;
  int textSize = 3;

  switch (mode) {
    case MODE_DON:
      bg = C_DON; word = "DON"; fg = C_CREAM; textSize = 5;
      break;
    case MODE_KA:
      bg = C_KA; word = "KA"; fg = C_CREAM; textSize = 5;
      break;
    case MODE_BIG:
      bg = hsv565(fmodf(now * 0.35f, 360.0f), 0.75f, 0.95f);
      word = "DON!"; fg = C_CREAM; textSize = 5;
      sub = "BOTH BOARDS";
      break;
    case MODE_ROLL:
      bg = C_ROLL; word = "ROLL"; fg = C_INK; textSize = 4;
      sub = "KEEP STRIKING";
      break;
    case MODE_BALLOON: {
      bg = C_ROLL; word = "POP"; fg = C_INK; textSize = 4;
      static char balloonText[16];
      snprintf(balloonText, sizeof(balloonText), "%u/%u", hostBalloonHits, hostBalloonRequired);
      sub = balloonText;
      break;
    }
    default:
      word = tiltDeg >= KA_TILT_DEG ? "KA" : "DON";
      bg = tiltDeg >= KA_TILT_DEG ? (uint16_t)0x1A6D : (uint16_t)0x38A9;
      fg = tiltDeg >= KA_TILT_DEG ? C_KA : C_DON;
      break;
  }

  if (!calibrated) {
    bg = C_BG;
    word = "HOLD STILL";
    sub = "calibrating";
    fg = C_CREAM;
  }

  M5.Display.startWrite();
  M5.Display.fillScreen(bg);

  M5.Display.setTextColor(fg, bg);
  M5.Display.setTextDatum(middle_center);
  M5.Display.setTextSize(2);
  M5.Display.drawString(sideKnown ? sideName : deviceId, SCREEN_W / 2, 24);
  M5.Display.setTextSize(1);
  M5.Display.drawString("KELLO TAIKO", SCREEN_W / 2, 44);

  M5.Display.setTextSize(textSize);
  M5.Display.drawString(word, SCREEN_W / 2, 112);

  M5.Display.setTextSize(1);
  M5.Display.setTextColor(fg, bg);
  M5.Display.drawString(sub, SCREEN_W / 2, 168);

  if (mode == MODE_IDLE && calibrated) {
    M5.Display.setTextSize(2);
    M5.Display.setTextColor(tiltDeg >= KA_TILT_DEG ? C_KA : C_DON, bg);
    M5.Display.drawString(tiltDeg >= KA_TILT_DEG ? "^ TILTED" : "v LEVEL", SCREEN_W / 2, 74);
  }

  M5.Display.setTextSize(1);
  M5.Display.setTextColor(C_CREAM, bg);
  M5.Display.drawString("tilt", 18, 210);
  int barX = 36;
  int barW = 80;
  M5.Display.drawFastHLine(barX, 210, barW, fg);
  int markerX = barX + barW / 2 + (int)constrain(tiltDeg / 45.0f, -1.0f, 1.0f) * (barW / 2);
  M5.Display.fillRect(markerX - 2, 205, 5, 10, fg);

  char debug[28];
  snprintf(debug, sizeof(debug), "%d/%d  #%u", (int)tiltDeg, (int)pitchDeg, (unsigned)strikes);
  M5.Display.drawString(debug, SCREEN_W / 2, 228);
  M5.Display.endWrite();
}

}  // namespace

void setup() {
  auto cfg = M5.config();
  M5.begin(cfg);
  Serial.begin(115200);
  M5.Display.setRotation(0);
  M5.Display.fillScreen(C_BG);
  M5.Display.setTextColor(C_CREAM, C_BG);
  M5.Display.setTextDatum(middle_center);
  M5.Display.setTextSize(2);
  M5.Display.drawString("KELLO", SCREEN_W / 2, 96);
  M5.Display.drawString("TAIKO", SCREEN_W / 2, 128);
  M5.Display.setTextSize(1);
  M5.Display.drawString("starting IMU...", SCREEN_W / 2, 164);

  uint64_t mac = ESP.getEfuseMac();
  snprintf(deviceId, sizeof(deviceId), "%04X", (uint16_t)(mac & 0xFFFF));
  delay(300);
}

void loop() {
  M5.update();
  uint32_t now = millis();

  pollSerial();
  sampleImu(now);

  // Manual strike fallback: press A if a swing was too soft for the IMU.
  if (calibrated && M5.BtnA.wasPressed()) triggerStrike(now);

  if (!sideKnown && now - lastBannerAt >= BANNER_MS) {
    lastBannerAt = now;
    sendLine("B,%s", deviceId);
  }
  if (now - lastDebugAt >= DEBUG_MS) {
    lastDebugAt = now;
    sendLine("D,%d,%d", (int)tiltDeg, (int)pitchDeg);
  }

  draw(now);
}
