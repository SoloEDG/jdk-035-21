import { sameCell } from "@/shared/grid";
import type { Command, Footstep, GuardPerception, RunEvent, ScreenState, SightStageKey } from "@/shared/world";
import { archive, facingToward, foldSignFor, sweptCells } from "@/features/map";
import { createActor, resolveCommand, stances, type Actor } from "@/features/player";
import { advanceGuards, createGuards, respondToClues, type Guard } from "@/features/patrol";
import { measure, type SightStage } from "@/features/alert";
import { describeTurn, initialEvent, markObjective, type Objective } from "@/features/mission";

export interface Session {
  readonly turn: number;
  readonly actor: Actor;
  readonly guards: readonly Guard[];
  readonly readings: readonly GuardPerception[];
  readonly objective: Objective;
  readonly log: readonly RunEvent[];
  /** 各屏当前的实际折转角（被挡住时保留停角） */
  readonly screens: readonly ScreenState[];
  /** 用于绘制有效视野的屏角度快照：产生读数那一阶段的几何 */
  readonly vision: { readonly stage: SightStageKey | null; readonly screens: readonly ScreenState[] };
}

export function startSession(): Session {
  const screens = archive.screens.map((spec) => ({ id: spec.id, angle: 0 }));
  return {
    turn: 0,
    actor: createActor(archive.start),
    guards: createGuards(archive),
    readings: [],
    objective: { phase: "retrieve", securedAt: null },
    log: [initialEvent],
    screens,
    vision: { stage: null, screens }
  };
}

const stageOrder: readonly SightStageKey[] = ["start", "mid", "end"];

function resolveTurn(session: Session, actor: Actor, stages: readonly SightStage[], footsteps: readonly Footstep[],
  events: readonly RunEvent[], screens: readonly ScreenState[]): Session {
  const turn = session.turn + 1;
  const contactBefore = session.guards.some((guard) => sameCell(guard.cell, actor.cell));
  const moved = contactBefore ? session.guards : advanceGuards(archive, session.guards);
  const sensors = moved.map((guard) => ({ id: guard.route.id, cell: guard.cell, facing: guard.facing }));
  const readings = measure(archive, sensors, stages, footsteps, session.readings,
    stances[actor.stance].sightGain, actor.stance);
  const guards = respondToClues(moved, readings);
  const caught = contactBefore || moved.some((guard) => sameCell(guard.cell, actor.cell))
    || readings.some((reading) => reading.points >= 100);
  const trace = stages.flatMap((stage) => stage.cells);
  const objective = markObjective(archive, session.objective, trace, caught, turn);
  const identified = guards.filter((guard, index) => guard.mode === "investigate" && moved[index].mode !== guard.mode)
    .map((guard) => guard.route.id);
  const log = describeTurn({ turn, before: session.objective, after: objective, observations: readings, identified });
  // 有效视野要画在产生读数的那个阶段：取所有目击中最早的阶段
  const seenStages = readings.filter((reading) => reading.sawPlayer && reading.stage).map((reading) => reading.stage!);
  const decisive = stageOrder.find((key) => seenStages.includes(key)) ?? null;
  const vision = stages.length > 1 && decisive
    ? { stage: decisive, screens: stages.find((stage) => stage.key === decisive)?.screens ?? screens }
    : { stage: null, screens };
  return { turn, actor, guards, readings, objective, log: [...session.log, ...events, ...log].slice(-24), screens, vision };
}

/** 开合相邻的屏：占一个行动，屏与角色本回合都改变朝向，分起始/转动中/就位三阶段评估 */
function operateScreen(session: Session): Session {
  const { actor } = session;
  const candidates = archive.screens.filter((spec) => foldSignFor(spec, actor.cell) !== 0);
  if (!candidates.length) return session;
  const spec = candidates.find((candidate) => facingToward(candidate, actor.cell) === actor.facing) ?? candidates[0];
  const state = session.screens.find((entry) => entry.id === spec.id);
  if (!state) return session;
  const sign = foldSignFor(spec, actor.cell) || 1;
  const target = Math.abs(state.angle) <= 45 ? 90 * sign : 0;
  // 门边有守卫挡住屏条扫掠的格子时，屏无法转完，停在半程角
  const blockedBy = session.guards.find((guard) => sweptCells(spec, target).some((cell) => sameCell(cell, guard.cell)));
  const final = blockedBy ? (state.angle + target) / 2 : target;
  const mid = (state.angle + final) / 2;
  const atAngle = (angle: number) => session.screens.map((entry) => entry.id === spec.id ? { ...entry, angle } : entry);
  const finalScreens = atAngle(final);
  const stages: SightStage[] = [
    { key: "start", screens: session.screens, cells: [actor.cell] },
    { key: "mid", screens: atAngle(mid), cells: [actor.cell] },
    { key: "end", screens: finalScreens, cells: [actor.cell] }
  ];
  const turned = { ...actor, facing: facingToward(spec, actor.cell) };
  const events: RunEvent[] = [{
    turn: session.turn + 1,
    tone: blockedBy ? "alert" : "neutral",
    text: blockedBy
      ? `${spec.label}被守卫挡住，停在 ${Math.round(final)}°`
      : final === 0 ? `合上${spec.label}` : `转动${spec.label}至 ${Math.round(final)}°`
  }];
  return resolveTurn(session, turned, stages, [], events, finalScreens);
}

export function applyCommand(session: Session, command: Command): Session {
  if (session.objective.phase === "escaped" || session.objective.phase === "caught") return session;
  if (command.type === "screen") return operateScreen(session);

  const movement = resolveCommand(archive, session.actor, command, session.guards.map((guard) => guard.cell));
  if (!movement) return session;
  const trace = movement.crossed.length ? movement.crossed : [movement.actor.cell];
  const stages: SightStage[] = [{ key: "end", screens: session.screens, cells: trace }];
  return resolveTurn(session, movement.actor, stages, movement.footsteps, [], session.screens);
}
