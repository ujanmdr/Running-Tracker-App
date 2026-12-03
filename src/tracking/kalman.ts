/**
 * Constant-velocity Kalman filter for GPS fixes.
 * Works in local metres (east/north from the first fix), one independent
 * [position, velocity] filter per axis. Each fix's reported accuracy is the
 * measurement noise, so poor fixes move the estimate less. The acceleration
 * noise (accelSigma) sets how quickly the filter follows turns and pace changes.
 */
class Axis {
  p = 0;
  v = 0;
  // covariance
  a = 0; b = 0; d = 0; // [[a, b], [b, d]]

  init(p: number, r: number) {
    this.p = p; this.v = 0;
    this.a = r; this.b = 0; this.d = 9; // start with 3 m/s velocity uncertainty
  }

  predict(dt: number, q: number) {
    this.p += this.v * dt;
    const dt2 = dt * dt, dt3 = dt2 * dt, dt4 = dt3 * dt;
    const a = this.a + 2 * dt * this.b + dt2 * this.d + (q * dt4) / 4;
    const b = this.b + dt * this.d + (q * dt3) / 2;
    const d = this.d + q * dt2;
    this.a = a; this.b = b; this.d = d;
  }

  update(z: number, r: number) {
    const s = this.a + r;
    const k0 = this.a / s, k1 = this.b / s;
    const y = z - this.p;
    this.p += k0 * y;
    this.v += k1 * y;
    const a = (1 - k0) * this.a;
    const b = (1 - k0) * this.b;
    const d = this.d - k1 * this.b;
    this.a = a; this.b = b; this.d = d;
  }
}

export class KalmanLatLng {
  private x = new Axis();
  private y = new Axis();
  private ready = false;
  private lat0 = 0;
  private lng0 = 0;
  private mLng = 1;
  private tMs = 0;
  private readonly q: number;

  constructor(accelSigma = 0.8) {
    this.q = accelSigma * accelSigma;
  }

  reset() {
    this.ready = false;
  }

  process(lat: number, lng: number, accuracyM: number, tMs: number): { lat: number; lng: number } {
    // reported accuracy is roughly a 68% radius; per-axis std is a bit smaller
    const r = Math.max(accuracyM * 0.7, 1) ** 2;
    if (!this.ready) {
      this.lat0 = lat;
      this.lng0 = lng;
      this.mLng = 111_320 * Math.cos((lat * Math.PI) / 180);
      this.x.init(0, r);
      this.y.init(0, r);
      this.tMs = tMs;
      this.ready = true;
      return { lat, lng };
    }
    const dt = Math.min(Math.max((tMs - this.tMs) / 1000, 0), 30);
    this.tMs = tMs;
    if (dt > 0) {
      this.x.predict(dt, this.q);
      this.y.predict(dt, this.q);
    }
    this.x.update((lng - this.lng0) * this.mLng, r);
    this.y.update((lat - this.lat0) * 110_540, r);
    return { lat: this.lat0 + this.y.p / 110_540, lng: this.lng0 + this.x.p / this.mLng };
  }
}
