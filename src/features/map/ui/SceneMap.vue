<script setup lang="ts">
import { computed } from "vue";
import { ChevronUp, Cpu, Flag, Radio, ScanLine } from "lucide-vue-next";
import { cellKey, sameCell, type Cell, type Direction } from "@/shared/grid";
import type { GuardMode, Level, ScreenState } from "@/shared/world";
import { screenSegment } from "../lib/screenGeometry";

const props = defineProps<{
  level: Level;
  player: { cell: Cell; facing: Direction };
  guards: readonly { id: string; cell: Cell; facing: Direction; mode: GuardMode; target: Cell | null }[];
  visibility: Set<string>;
  secured: boolean;
  screens: readonly ScreenState[];
}>();

const facingAngle: Record<Direction, number> = { north: 0, east: 90, south: 180, west: 270 };
const cells = computed(() => props.level.tiles.map((tile, i) => {
  const cell = { x: i % props.level.columns, y: Math.floor(i / props.level.columns) };
  const key = cellKey(cell);
  return {
    key, tile, guard: props.guards.find((guard) => sameCell(guard.cell, cell)),
    signal: props.guards.some((guard) => guard.target && sameCell(guard.target, cell)),
    visible: props.visibility.has(key),
    player: sameCell(props.player.cell, cell),
    objective: !props.secured && sameCell(props.level.objective, cell),
    exit: sameCell(props.level.exit, cell)
  };
}));

// 屏条按视野快照中的角度绘制，使画出的有效视野能解释读数产生于哪个阶段
const screenBars = computed(() => props.level.screens.map((spec) => {
  const angle = props.screens.find((state) => state.id === spec.id)?.angle ?? 0;
  const seg = screenSegment(spec, angle);
  return {
    id: spec.id,
    label: `${spec.label} ${Math.round(angle)}°`,
    open: Math.abs(angle) > 1,
    style: {
      left: `${(seg.x1 / props.level.columns) * 100}%`,
      top: `${(seg.y1 / props.level.rows) * 100}%`,
      "--screen-angle": `${Math.atan2(seg.dy, seg.dx) * 180 / Math.PI}deg`
    }
  };
}));
</script>

<template>
  <div class="map-frame">
    <div class="map-ruler map-ruler-x" aria-hidden="true">
      <span v-for="column in level.columns" :key="column">{{ String(column).padStart(2, '0') }}</span>
    </div>
    <div class="map-ruler map-ruler-y" aria-hidden="true">
      <span v-for="row in level.rows" :key="row">{{ String.fromCharCode(64 + row) }}</span>
    </div>
    <div class="map-grid" :style="{ '--columns': level.columns }" role="img" :aria-label="`行动地图，玩家位于 ${String.fromCharCode(65 + player.cell.y)}${player.cell.x + 1}`">
      <div v-for="cell in cells" :key="cell.key" class="tile" :class="[cell.tile, { 'in-sight': cell.visible }]"
        :data-cell="cell.key" :data-terrain="cell.tile" :data-visible="cell.visible || undefined">
        <i v-if="cell.tile === 'shelf'" class="shelf-lines" aria-hidden="true" />
        <ScanLine v-if="cell.exit" class="tile-icon exit-marker" :class="{ ready: secured }" />
        <Flag v-if="cell.exit" class="tile-icon exit-flag" :class="{ ready: secured }" />
        <Cpu v-if="cell.objective" class="tile-icon objective-marker" />
        <Radio v-if="cell.signal" class="tile-icon clue-marker" />
        <div v-if="cell.guard" class="unit guard" :class="cell.guard.mode" :data-guard="cell.guard.id"
          :style="{ '--facing': `${facingAngle[cell.guard.facing]}deg` }">
          <ChevronUp class="indicator" aria-hidden="true" /><span>{{ cell.guard.id }}</span>
        </div>
        <div v-if="cell.player" class="unit player" :style="{ '--facing': `${facingAngle[player.facing]}deg` }" data-player>
          <ChevronUp class="indicator" aria-hidden="true" /><span />
        </div>
      </div>
      <div class="screen-layer" aria-hidden="true">
        <div v-for="bar in screenBars" :key="bar.id" class="screen-bar" :class="{ open: bar.open }" :style="bar.style"
          :data-screen="bar.id" :data-angle-label="bar.label" />
      </div>
    </div>
  </div>
</template>
