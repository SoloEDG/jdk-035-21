import { addCell, directions, sameCell, type Cell, type Direction } from "@/shared/grid";
import type { ScreenSpec } from "@/shared/world";

export interface Point {
  readonly x: number;
  readonly y: number;
}

const opposite: Record<Direction, Direction> = { north: "south", east: "west", south: "north", west: "east" };

/** 铰链所在的角点（连续坐标，格左上角为整数点） */
export function hingePoint(spec: ScreenSpec): Point {
  const { cell, side } = spec.edge;
  const vertical = side === "east" || side === "west";
  const edgeX = side === "east" ? cell.x + 1 : cell.x;
  const edgeY = side === "south" ? cell.y + 1 : cell.y;
  if (vertical) return spec.hinge === "start" ? { x: edgeX, y: cell.y } : { x: edgeX, y: cell.y + 1 };
  return spec.hinge === "start" ? { x: cell.x, y: edgeY } : { x: cell.x + 1, y: edgeY };
}

/** 合上时（0°）屏条从铰链出发的单位方向 */
function closedDir(spec: ScreenSpec): Point {
  const { side } = spec.edge;
  const vertical = side === "east" || side === "west";
  if (vertical) return spec.hinge === "start" ? { x: 0, y: 1 } : { x: 0, y: -1 };
  return spec.hinge === "start" ? { x: 1, y: 0 } : { x: -1, y: 0 };
}

/** 正角度折向的法向（朝 cell+side 那一侧） */
function foldNormal(spec: ScreenSpec): Point {
  return directions[spec.edge.side];
}

/** 屏在某个折转角下的线段（铰链端 + 自由端），长度恒为 1 */
export function screenSegment(spec: ScreenSpec, angle: number) {
  const hinge = hingePoint(spec);
  const rad = (angle * Math.PI) / 180;
  const d0 = closedDir(spec);
  const n = foldNormal(spec);
  const dx = Math.cos(rad) * d0.x + Math.sin(rad) * n.x;
  const dy = Math.cos(rad) * d0.y + Math.sin(rad) * n.y;
  return { x1: hinge.x, y1: hinge.y, x2: hinge.x + dx, y2: hinge.y + dy, dx, dy };
}

/** 屏所跨的两个格（门洞两侧） */
export function edgeCells(spec: ScreenSpec): [Cell, Cell] {
  return [spec.edge.cell, addCell(spec.edge.cell, directions[spec.edge.side])];
}

/** 玩家站在屏的哪一侧：在 cell 侧折向为负，在 cell+side 侧折向为正，不贴屏为 0 */
export function foldSignFor(spec: ScreenSpec, cell: Cell): 1 | -1 | 0 {
  if (sameCell(cell, spec.edge.cell)) return -1;
  if (sameCell(cell, addCell(spec.edge.cell, directions[spec.edge.side]))) return 1;
  return 0;
}

/** 贴着屏时应朝向屏的方向 */
export function facingToward(spec: ScreenSpec, cell: Cell): Direction {
  return sameCell(cell, spec.edge.cell) ? spec.edge.side : opposite[spec.edge.side];
}

/** 屏条在某个角度下占据的格子（用于判断守卫是否挡住转动） */
export function sweptCells(spec: ScreenSpec, angle: number): Cell[] {
  const seg = screenSegment(spec, angle);
  const cells = new Map<string, Cell>();
  for (const t of [0.35, 0.65]) {
    const px = seg.x1 + seg.dx * t;
    const py = seg.y1 + seg.dy * t;
    for (const side of [1, -1]) {
      const x = Math.floor(px - side * seg.dy * 0.03);
      const y = Math.floor(py + side * seg.dx * 0.03);
      cells.set(`${x},${y}`, { x, y });
    }
  }
  return [...cells.values()];
}
