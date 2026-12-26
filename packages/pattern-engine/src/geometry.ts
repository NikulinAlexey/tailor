/**
 * Плоская геометрия лекал.
 * Единицы — сантиметры. Система координат экранная: x вправо, y вниз.
 * Все замкнутые контуры нормализуются так, чтобы площадь была положительной
 * (обход по часовой стрелке на экране); тогда внешняя нормаль ребра (dx, dy)
 * равна (dy, -dx).
 */

export interface Pt {
  x: number;
  y: number;
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const pt = (x: number, y: number): Pt => ({ x, y });

export function add(a: Pt, b: Pt): Pt {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a: Pt, b: Pt): Pt {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(a: Pt, k: number): Pt {
  return { x: a.x * k, y: a.y * k };
}

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function lerp(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function cubicPoint(p0: Pt, c1: Pt, c2: Pt, p3: Pt, t: number): Pt {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * c1.x + c * c2.x + d * p3.x,
    y: a * p0.y + b * c1.y + c * c2.y + d * p3.y,
  };
}

export function quadPoint(p0: Pt, c: Pt, p1: Pt, t: number): Pt {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * c.x + t * t * p1.x,
    y: mt * mt * p0.y + 2 * mt * t * c.y + t * t * p1.y,
  };
}

/** Удаляет подряд идущие почти совпадающие точки. */
export function dedupePoints(points: Pt[], eps = 1e-4): Pt[] {
  const out: Pt[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || dist(last, p) > eps) out.push(p);
  }
  // Замкнутый контур может начинаться и заканчиваться одной и той же точкой
  while (out.length > 1 && dist(out[0]!, out[out.length - 1]!) <= eps) out.pop();
  return out;
}

/** Построитель замкнутого/открытого контура из линий и кривых Безье. */
export class OutlineBuilder {
  private points: Pt[] = [];

  moveTo(p: Pt): this {
    this.points = [p];
    return this;
  }

  lineTo(p: Pt): this {
    this.points.push(p);
    return this;
  }

  curveTo(c1: Pt, c2: Pt, end: Pt, steps = 14): this {
    const start = this.points[this.points.length - 1];
    if (!start) throw new Error('OutlineBuilder: curveTo without moveTo');
    for (let i = 1; i <= steps; i++) {
      this.points.push(cubicPoint(start, c1, c2, end, i / steps));
    }
    return this;
  }

  quadTo(control: Pt, end: Pt, steps = 12): this {
    const start = this.points[this.points.length - 1];
    if (!start) throw new Error('OutlineBuilder: quadTo without moveTo');
    for (let i = 1; i <= steps; i++) {
      this.points.push(quadPoint(start, control, end, i / steps));
    }
    return this;
  }

  build(): Pt[] {
    return dedupePoints(this.points);
  }
}

export function signedArea(poly: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function polygonArea(poly: Pt[]): number {
  return Math.abs(signedArea(poly));
}

/** Нормализует обход: положительная площадь (по часовой стрелке на экране). */
export function normalizeClockwise(poly: Pt[]): Pt[] {
  const clean = dedupePoints(poly);
  if (signedArea(clean) < 0) clean.reverse();
  return clean;
}

export function polygonBBox(poly: Pt[]): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export function polygonCentroid(poly: Pt[]): Pt {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    const cross = p.x * q.y - q.x * p.y;
    a += cross;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  }
  if (Math.abs(a) < 1e-9) {
    const avg = poly.reduce((acc, p) => add(acc, p), pt(0, 0));
    return scale(avg, 1 / Math.max(1, poly.length));
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

export function pointInPolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    const intersects = a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function polylineLength(points: Pt[], closed = false): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1]!, points[i]!);
  if (closed && points.length > 1) total += dist(points[points.length - 1]!, points[0]!);
  return total;
}

/**
 * Смещение замкнутого контура наружу на d см (при d > 0).
 * Вершины сдвигаются по биссектрисе; длина сдвига ограничена, чтобы
 * на острых углах не появлялись длинные «иглы».
 */
export function offsetPolygon(poly: Pt[], d: number): Pt[] {
  const p = normalizeClockwise(poly);
  if (Math.abs(d) < 1e-9) return p.map((q) => ({ ...q }));
  const n = p.length;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const prev = p[(i - 1 + n) % n]!;
    const cur = p[i]!;
    const next = p[(i + 1) % n]!;
    const d1raw = sub(cur, prev);
    const d2raw = sub(next, cur);
    const l1 = Math.hypot(d1raw.x, d1raw.y);
    const l2 = Math.hypot(d2raw.x, d2raw.y);
    if (l1 < 1e-9 || l2 < 1e-9) {
      out.push({ ...cur });
      continue;
    }
    const d1 = scale(d1raw, 1 / l1);
    const d2 = scale(d2raw, 1 / l2);
    const n1 = pt(d1.y, -d1.x);
    const n2 = pt(d2.y, -d2.x);
    const dot = n1.x * n2.x + n1.y * n2.y;
    if (1 + dot < 1e-4) {
      out.push(add(cur, scale(n2, d)));
      continue;
    }
    let v = pt(((n1.x + n2.x) * d) / (1 + dot), ((n1.y + n2.y) * d) / (1 + dot));
    const lv = Math.hypot(v.x, v.y);
    const maxLen = Math.max(Math.abs(d) * 2.5, 1e-6);
    if (lv > maxLen) v = scale(v, maxLen / lv);
    out.push(add(cur, v));
  }
  return out;
}

/** Прямоугольник со скруглёнными углами, центр в (cx, cy). */
export function roundedRectPoints(w: number, h: number, r: number, cx = 0, cy = 0, cornerSteps = 8): Pt[] {
  const rr = Math.max(0.01, Math.min(r, Math.min(w, h) / 2 - 0.001));
  const left = cx - w / 2;
  const right = cx + w / 2;
  const top = cy - h / 2;
  const bottom = cy + h / 2;
  const b = new OutlineBuilder();
  b.moveTo(pt(left + rr, top));
  b.lineTo(pt(right - rr, top));
  for (let i = 1; i <= cornerSteps; i++) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (i / cornerSteps);
    b.lineTo(pt(right - rr + rr * Math.cos(a), top + rr + rr * Math.sin(a)));
  }
  b.lineTo(pt(right, bottom - rr));
  for (let i = 1; i <= cornerSteps; i++) {
    const a = 0 + (Math.PI / 2) * (i / cornerSteps);
    b.lineTo(pt(right - rr + rr * Math.cos(a), bottom - rr + rr * Math.sin(a)));
  }
  b.lineTo(pt(left + rr, bottom));
  for (let i = 1; i <= cornerSteps; i++) {
    const a = Math.PI / 2 + (Math.PI / 2) * (i / cornerSteps);
    b.lineTo(pt(left + rr + rr * Math.cos(a), bottom - rr + rr * Math.sin(a)));
  }
  b.lineTo(pt(left, top + rr));
  for (let i = 1; i <= cornerSteps; i++) {
    const a = Math.PI + (Math.PI / 2) * (i / cornerSteps);
    b.lineTo(pt(left + rr + rr * Math.cos(a), top + rr + rr * Math.sin(a)));
  }
  return dedupePoints(b.build());
}

/** Прямоугольник с центром в (cx, cy). */
export function rectPoints(w: number, h: number, cx = 0, cy = 0): Pt[] {
  const hw = w / 2;
  const hh = h / 2;
  return [pt(cx - hw, cy - hh), pt(cx + hw, cy - hh), pt(cx + hw, cy + hh), pt(cx - hw, cy + hh)];
}

/** Эллипс (при необходимости повёрнутый на angleRad). */
export function ellipsePoints(cx: number, cy: number, rx: number, ry: number, steps = 44, angleRad = 0): Pt[] {
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const pts: Pt[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const x = rx * Math.cos(a);
    const y = ry * Math.sin(a);
    pts.push(pt(cx + x * cosA - y * sinA, cy + x * sinA + y * cosA));
  }
  return pts;
}

/** Яйцевидная форма: эллипс с меняющейся шириной (для туловища игрушки). */
export function eggPoints(
  cx: number,
  cy: number,
  rxTop: number,
  rxBottom: number,
  ry: number,
  steps = 48,
): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const sy = Math.sin(a);
    const t = (sy + 1) / 2;
    const rx = rxTop + (rxBottom - rxTop) * t;
    pts.push(pt(cx + rx * Math.cos(a), cy + ry * sy));
  }
  return pts;
}
