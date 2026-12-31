/* الكاميرا الموحدة لكل المشاهد: تحوّل موضعاً على الطاولة (سم) إلى موضع على الشاشة.
   وحدة الشاشة الداخلية: عرض القلب 16:9 يساوي 1920، والأصل وسط القلب، وY إلى أسفل.
   القيم هي نفسها التي يصوّر بها Unreal (studio/camera.json). */

export const UNIT = 1920;
export const CORE = { w: 1920, h: 1080 };
export const OVERSCAN = { w: 2580, h: 1480 };      /* مساحة الخلفية المصورة: تغطي من 4:3 إلى 21:9 */

export class Camera {
  /* cam: {focal (بعرض القلب), pitch (درجات إلى أسفل), height, distance} بالسنتيمتر من مركز الصف الأمامي */
  constructor(cam) {
    Object.assign(this, cam);
    const a = cam.pitch * Math.PI / 180;
    this.c = Math.cos(a); this.s = Math.sin(a);
    this.f = cam.focal * UNIT;
  }

  project(x, y, z = 0, out = {}) {
    const dy = y + this.distance, dz = z - this.height;
    const depth = dy * this.c - dz * this.s;
    out.x = this.f * x / depth;
    out.y = -this.f * (dy * this.s + dz * this.c) / depth;
    out.scale = this.f / depth;               /* بكسل لكل سنتيمتر عند هذا العمق */
    out.depth = depth;
    return out;
  }

  /* من الشاشة إلى مستوى أفقي ارتفاعه z */
  unproject(sx, sy, z = 0) {
    const X = sx / this.f, Y = -sy / this.f;
    const dy = this.c + Y * this.s, dz = -this.s + Y * this.c;
    const t = (z - this.height) / dz;
    return { x: X * t, y: dy * t - this.distance };
  }
}
