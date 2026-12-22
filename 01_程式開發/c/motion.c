#include "api.h"
#include "world.h"
// 預估落地時間，用來準備伸腳姿勢。先驗證未來落點下方有地形。
API(approach) double approach(double x, double y, double w, double h, double vx, double vy) {
    double bottom = y + h;
    double reach = vy * 0.1 + p.gravity * 0.005;
    int row = (int)__builtin_ceil(bottom / p.tile);
    for (; row * p.tile <= bottom + reach; row++) {
        double distance = row * p.tile - bottom;
        double time = 2 * distance / (vy + __builtin_sqrt(vy * vy + 2 * p.gravity * distance));
        double next = x + vx * time;
        if (solid(cell(next + 2), row) || solid(cell(next + w - 2), row)) {
            double value = 1 - time * 10;
            return value > 0 ? value : 0;
        }
    }
    return 0;
}

typedef struct {
    double turnTime, heading, landTime, impact, walkPhase, takeoff, phaseDelta;
} Motion;
static Motion m;
API(motionData) Motion *motionData(void) { return &m; }
static double decay(double value, double dt) { return value > dt ? value - dt : 0; }

API(animate)
void animate(double dt, double dx, int wasGrounded, int grounded, double impact, int hero,
             double vx, int facing, double landing, double turning, double launch) {
    int sign = vx > 0 ? 1 : vx < 0 ? -1 : facing ? facing : (int)m.heading;
    m.turnTime = decay(m.turnTime, dt);
    if (sign && m.heading && sign != m.heading)
        m.turnTime = turning;
    m.heading = sign;
    m.landTime = decay(m.landTime, dt);
    m.phaseDelta = 0;
    if (grounded) {
        m.takeoff = 0;
        if (!wasGrounded && impact > (hero ? 130 : 95)) {
            m.landTime = landing;
            m.impact = impact / (hero ? 660 : 420);
            if (m.impact > 1)
                m.impact = 1;
        }
        m.phaseDelta = __builtin_fabs(dx) / (hero ? 48 : 36);
        m.walkPhase += m.phaseDelta;
        m.walkPhase -= __builtin_trunc(m.walkPhase);
    } else {
        m.landTime = 0;
        m.takeoff = wasGrounded && impact < 0 ? launch - dt : decay(m.takeoff, dt);
    }
}
