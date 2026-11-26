import { directions, sameCell, type Cell, type Direction } from "@/shared/grid";
import type { Level, ScreenState, Stance } from "@/shared/world";
import { screenSegment, terrainAt, terrainRules } from "@/features/map";

function occluded(level: Level, start: Cell, end: Cell) {
  let { x, y } = start;
  const dx = Math.abs(end.x - x);
  const dy = Math.abs(end.y - y);
  const sx = Math.sign(end.x - x);
  const sy = Math.sign(end.y - y);
  let crossedX = 0;
  let crossedY = 0;
  const opaque = (x: number, y: number) => terrainRules[terrainAt(level, { x, y })].opaque;
  while (!sameCell({ x, y }, end)) {
    const comparison = (1 + 2 * crossedX) * dy - (1 + 2 * crossedY) * dx;
    if (comparison === 0) {
      if (opaque(x + sx, y) || opaque(x, y + sy)) return true;
      x += sx;
      y += sy;
      crossedX++;
      crossedY++;
    } else if (comparison < 0) {
      x += sx;
      crossedX++;
    } else {
      y += sy;
      crossedY++;
    }
    if (opaque(x, y)) return true;
  }
  return false;
}

/**
 * 姿态与半高屏的关系：
 * - silhouette 身形宽度：决定守卫视锥的半宽，蹲姿收窄、站立展开；
 * - screenCover 屏的有效遮挡比例：半高屏对蹲姿是完整遮挡（系数 1），
 *   站立/疾跑时身影会从屏的边缘露出，每块屏的遮挡区间向中心收缩，
 *   单块完整屏因此盖不住站立者，只有多块屏的区间交叠才仍可能拼成遮挡。
 */
const stanceView: Record<Stance, { silhouette: number; screenCover: number }> = {
  crouch: { silhouette: 0.6, screenCover: 1 },
  walk: { silhouette: 1.2, screenCover: 0.45 },
  dash: { silhouette: 1.4, screenCover: 0.4 }
};

function wrapAngle(angle: number) {
  let wrapped = angle % (2 * Math.PI);
  if (wrapped <= -Math.PI) wrapped += 2 * Math.PI;
  else if (wrapped > Math.PI) wrapped -= 2 * Math.PI;
  return wrapped;
}

/**
 * 屏遮挡判定：以守卫到目标的视线为轴张成一个窄视锥，把每块屏当前线段
 * 对守卫张成的角度区间（按姿态收缩后）并入集合，所有屏区间的并集完整
 * 覆盖视锥才判为遮挡——相邻两块各遮一半的屏拼起来即可挡住整条视线。
 */
function screensCover(level: Level, screens: readonly ScreenState[], origin: Cell, target: Cell, stance: Stance) {
  if (!screens.length) return false;
  const ox = origin.x + 0.5;
  const oy = origin.y + 0.5;
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return false;
  const center = Math.atan2(dy, dx);
  const ux = dx / dist;
  const uy = dy / dist;
  // 视锥半宽：目标身形在观察距离上张开的半角
  const view = stanceView[stance];
  const half = Math.atan(view.silhouette / 2 / dist);
  const keep = view.screenCover;
  const intervals: [number, number][] = [];
  for (const state of screens) {
    const spec = level.screens.find((candidate) => candidate.id === state.id);
    if (!spec) continue;
    const seg = screenSegment(spec, state.angle);
    const ahead = (seg.x1 + seg.x2) / 2 - ox;
    const alongside = (seg.y1 + seg.y2) / 2 - oy;
    if (ahead * ux + alongside * uy >= dist) continue; // 屏在目标身后，挡不住
    const a1 = wrapAngle(Math.atan2(seg.y1 - oy, seg.x1 - ox) - center);
    const delta = wrapAngle(Math.atan2(seg.y2 - oy, seg.x2 - ox) - center - a1);
    const lo = Math.min(a1, a1 + delta);
    const hi = Math.max(a1, a1 + delta);
    const mid = (lo + hi) / 2;
    const reach = ((hi - lo) / 2) * keep;
    const a = Math.max(mid - reach, -half);
    const b = Math.min(mid + reach, half);
    if (a < b - 1e-9) intervals.push([a, b]);
  }
  intervals.sort((first, second) => first[0] - second[0]);
  let covered = -half;
  for (const [a, b] of intervals) {
    if (a > covered + 1e-9) return false;
    covered = Math.max(covered, b);
  }
  return covered >= half - 1e-9;
}

export function canSee(level: Level, screens: readonly ScreenState[], origin: Cell, facing: Direction, target: Cell,
  stance: Stance) {
  const facingVector = directions[facing];
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const forward = dx * facingVector.x + dy * facingVector.y;
  const side = dx * facingVector.y - dy * facingVector.x;
  return forward > 0 && Math.abs(side) <= forward && dx ** 2 + dy ** 2 <= 25
    && !occluded(level, origin, target)
    && !screensCover(level, screens, origin, target, stance);
}
