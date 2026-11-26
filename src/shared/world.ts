import type { Cell, Direction } from "./grid";

export type Terrain = "floor" | "wall" | "shelf" | "metal" | "mat";

export interface GuardRoute {
  readonly id: string;
  readonly label: string;
  readonly facing: Direction;
  readonly points: readonly Cell[];
}

export interface ScreenSpec {
  readonly id: string;
  readonly label: string;
  /** 屏合上时所在的格边：cell 与 cell+side 之间的那条边 */
  readonly edge: { readonly cell: Cell; readonly side: Direction };
  /** 铰链所在的角：竖边 start=北端 / end=南端，横边 start=西端 / end=东端 */
  readonly hinge: "start" | "end";
}

export interface ScreenState {
  readonly id: string;
  /** 折转角（度）：0=合上横在门洞，±90=完全折向一侧 */
  readonly angle: number;
}

/** 回合内的视野评估阶段：起始 / 转动中 / 就位 */
export type SightStageKey = "start" | "mid" | "end";

export interface Level {
  readonly name: string;
  readonly columns: number;
  readonly rows: number;
  readonly tiles: readonly Terrain[];
  readonly start: Cell;
  readonly objective: Cell;
  readonly exit: Cell;
  readonly routes: readonly GuardRoute[];
  readonly screens: readonly ScreenSpec[];
}

export type Stance = "crouch" | "walk" | "dash";
export type Command = { type: "move"; direction: Direction } | { type: "wait" } | { type: "screen" };
export type GuardMode = "patrol" | "investigate" | "search" | "return";

export interface Clue {
  readonly cell: Cell;
  readonly source: "sight" | "sound";
}

export interface Footstep {
  readonly cell: Cell;
  readonly volume: number;
}

export interface GuardPerception {
  readonly id: string;
  readonly points: number;
  readonly sawPlayer: boolean;
  readonly heard: number;
  readonly clue: Clue | null;
  /** 目击产生于哪个阶段（仅转屏回合有意义；移动回合为 null） */
  readonly stage: SightStageKey | null;
}

export type MissionPhase = "retrieve" | "extract" | "escaped" | "caught";

export interface RunEvent {
  readonly turn: number;
  readonly tone: "neutral" | "alert" | "objective";
  readonly text: string;
}
