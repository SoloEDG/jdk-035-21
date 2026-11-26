import { cellKey, type Cell, type Direction } from "@/shared/grid";
import type { Footstep, GuardPerception, Level, ScreenState, SightStageKey, Stance } from "@/shared/world";
import { canSee } from "../lib/vision";
import { soundField } from "../lib/sound";

interface Sensor {
  readonly id: string;
  readonly cell: Cell;
  readonly facing: Direction;
}

/** 回合内的一个视野评估阶段：该阶段生效的屏角度与要检验的玩家位置 */
export interface SightStage {
  readonly key: SightStageKey;
  readonly screens: readonly ScreenState[];
  readonly cells: readonly Cell[];
}

export function measure(level: Level, sensors: readonly Sensor[], stages: readonly SightStage[],
  footsteps: readonly Footstep[], previous: readonly GuardPerception[], sightGain: number,
  stance: Stance): GuardPerception[] {
  const sounds = footsteps.map((step) => ({ step, field: soundField(level, step) }));
  return sensors.map((sensor) => {
    let visible: Cell | undefined;
    let stage: SightStageKey | null = null;
    for (const phase of stages) {
      for (const cell of phase.cells) {
        if (canSee(level, phase.screens, sensor.cell, sensor.facing, cell, stance)) {
          visible = cell;
          stage = phase.key;
          break;
        }
      }
      if (visible) break;
    }

    let heard = 0;
    let soundCell: Cell | undefined;
    for (const { step, field } of sounds) {
      const volume = field.get(cellKey(sensor.cell)) ?? 0;
      if (volume > 0 && volume >= heard) {
        heard = volume;
        soundCell = step.cell;
      }
    }
    const points = previous.find((reading) => reading.id === sensor.id)?.points ?? 0;
    const next = visible || heard > 0 ? points + (visible ? sightGain : 0) + heard * 8 : points - 21;
    const clue = visible ? { cell: visible, source: "sight" } as const
      : soundCell ? { cell: soundCell, source: "sound" } as const : null;
    return { id: sensor.id, points: Math.max(0, Math.min(100, next)), sawPlayer: !!visible, heard, clue, stage };
  });
}

export function strongestExposure(readings: readonly GuardPerception[]) {
  return Math.max(0, ...readings.map((reading) => reading.points));
}

export function visibleCells(level: Level, sensors: readonly Sensor[], screens: readonly ScreenState[],
  stance: Stance) {
  const visible = new Set<string>();
  level.tiles.forEach((_, index) => {
    const cell = { x: index % level.columns, y: Math.floor(index / level.columns) };
    if (sensors.some((sensor) => canSee(level, screens, sensor.cell, sensor.facing, cell, stance))) {
      visible.add(cellKey(cell));
    }
  });
  return visible;
}
