"use client";

import { useId, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";

import { mixHex, type DistributionSlice } from "@/lib/distribution";

/*
 * Pizza "3D" no estilo do PieChart3D do dashboard de saúde mental (sstech): pizza em pé,
 * sombra suave sob cada fatia, destaque de 8px no hover e rótulos externos com % e nome.
 * A luz é uma só para a pizza inteira (alto à esquerda → borda inferior direita); no sstech
 * cada fatia tem o próprio brilho, o que aqui aparecia como círculos claros dentro das fatias.
 */

const W = 400;
const H = 270;
const CX = W / 2;
const CY = H * 0.54;
// Um pouco maior que os 62% do sstech: nos cards da ficha a pizza ficava pequena.
const R = 92;
const POP = 8;
const START = -Math.PI / 2;
const STEP = Math.PI / 60;
const MIN_ANGLE = (3 * Math.PI) / 180;
// Fonte de luz única, compartilhada por todas as fatias.
const LIGHT = { cx: CX - R * 0.3, cy: CY - R * 0.35, r: R * 1.45 };
const HIGHLIGHT_MIX = 0.14;
const EDGE_MIX = 0.22;
const EDGE_TONE = "#1A1033";
const LABEL_MIN_PCT = 0.04;
const LABEL_GAP = 34;
const INK = "#2F166E";
const LINE = "#002F6B";

type Pt = [number, number];

function point(radius: number, angle: number): Pt {
  return [CX + radius * Math.cos(angle), CY + radius * Math.sin(angle)];
}

function arc(radius: number, a0: number, a1: number): Pt[] {
  const steps = Math.max(2, Math.ceil((a1 - a0) / STEP));
  return Array.from({ length: steps + 1 }, (_, i) => point(radius, a0 + ((a1 - a0) * i) / steps));
}

function toPath(points: Pt[]) {
  return `M${points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join("L")}Z`;
}

/** Ângulos com mínimo de 3° por fatia (como minAngle do ECharts); o resto é redistribuído. */
function sliceAngles(values: number[]) {
  const total = values.reduce((s, v) => s + v, 0);
  const raw = values.map((v) => (v / total) * 2 * Math.PI);
  const small = raw.map((a) => a < MIN_ANGLE);
  const reserved = small.filter(Boolean).length * MIN_ANGLE;
  const rest = raw.reduce((s, a, i) => (small[i] ? s : s + a), 0);
  return raw.map((a, i) => (small[i] ? MIN_ANGLE : (a / rest) * (2 * Math.PI - reserved)));
}

type Label = {
  key: string;
  side: 1 | -1;
  edge: Pt;
  elbow: Pt;
  y: number;
  x: number;
  pct: string;
  name: string;
};

type SliceGeometry = DistributionSlice & {
  index: number;
  pct: number;
  path: string;
  mid: number;
};

/** "2 · Ruim" → "Ruim": no gráfico só o nome; o número fica na legenda. */
function chartName(label: string) {
  return label.replace(/^\d+\s*·\s*/, "");
}

function shortName(label: string) {
  const lower = chartName(label).toLowerCase();
  return lower.length > 20 ? `${lower.slice(0, 20)}...` : lower;
}

/** Posiciona rótulos fora da pizza (linha curta + texto) e afasta os que se sobrepõem em cada lado. */
function layoutLabels(geometry: SliceGeometry[]): Label[] {
  const labels = geometry
    .filter((g) => g.pct >= LABEL_MIN_PCT)
    .map((g): Label => {
      const edge = point(R, g.mid);
      const elbow = point(R + 5, g.mid);
      const side: 1 | -1 = Math.cos(g.mid) >= 0 ? 1 : -1;
      const pct = `${Math.round(g.pct * 100)}%`;
      const name = shortName(g.label);
      const width = Math.max(pct.length * 10.5, name.length * 6.9);
      const end = elbow[0] + side * 2;
      const x =
        side === 1
          ? Math.min(end + 5, W - 2 - width) + width / 2
          : Math.max(end - 5, 2 + width) - width / 2;
      return { key: g.key, side, edge, elbow, y: elbow[1], x, pct, name };
    });

  for (const side of [1, -1] as const) {
    const group = labels.filter((l) => l.side === side).sort((a, b) => a.y - b.y);
    for (let i = 1; i < group.length; i++) {
      group[i].y = Math.max(group[i].y, group[i - 1].y + LABEL_GAP);
    }
    const overflow = group.length ? group[group.length - 1].y - (H - 16) : 0;
    if (overflow > 0) {
      for (const label of group) label.y -= overflow;
      for (let i = group.length - 2; i >= 0; i--) {
        group[i].y = Math.min(group[i].y, group[i + 1].y - LABEL_GAP);
      }
    }
  }
  return labels;
}

// Sem rótulos externos, recorta o viewBox na pizza (+ margem para o destaque e a sombra).
const PAD = 14;
const TIGHT_VIEWBOX = `${CX - R - PAD} ${CY - R - PAD} ${2 * R + 2 * PAD} ${2 * R + PAD + 26}`;

export function Pie3D({
  slices,
  ariaLabel,
  showLabels = true,
  layout = "stacked",
  onSliceSelect,
}: {
  slices: DistributionSlice[];
  ariaLabel: string;
  /** Rótulos com linha fora da pizza; desligue quando a legenda já basta. */
  showLabels?: boolean;
  /** "side": legenda ao lado da pizza quando o card tem largura (container query). */
  layout?: "stacked" | "side";
  /** Clique na fatia ou na legenda (ex.: abrir detalhe inline). */
  onSliceSelect?: (key: string) => void;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const wrapRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  const total = slices.reduce((s, x) => s + x.value, 0);

  const geometry = useMemo<SliceGeometry[]>(() => {
    const visible = slices
      .map((slice, index) => ({ slice, index }))
      .filter(({ slice }) => slice.value > 0);
    if (visible.length === 0) return [];
    const angles = sliceAngles(visible.map(({ slice }) => slice.value));
    let cursor = START;
    return visible.map(({ slice, index }, i) => {
      const a0 = cursor;
      const a1 = cursor + angles[i];
      cursor = a1;
      const outline = visible.length === 1 ? arc(R, a0, a1) : [[CX, CY] as Pt, ...arc(R, a0, a1)];
      return {
        ...slice,
        index,
        pct: slice.value / total,
        path: toPath(outline),
        mid: (a0 + a1) / 2,
      };
    });
  }, [slices, total]);

  const labels = useMemo(() => (showLabels ? layoutLabels(geometry) : []), [geometry, showLabels]);

  if (total <= 0) {
    return <p className="py-8 text-center text-sm text-muted">Sem respostas no período.</p>;
  }

  const activeSlice = geometry.find((g) => g.key === active) ?? null;
  const fill = (g: SliceGeometry) => `url(#${uid}-g-${g.index})`;

  function track(key: string) {
    return (event: MouseEvent<SVGPathElement>) => {
      const box = wrapRef.current?.getBoundingClientRect();
      setActive(key);
      if (box) setTip({ x: event.clientX - box.left, y: event.clientY - box.top });
    };
  }

  function leave() {
    setActive(null);
    setTip(null);
  }

  const side = layout === "side";

  return (
    <div className={side ? "@container" : undefined}>
      <div className={side ? "@sm:grid @sm:grid-cols-2 @sm:items-center @sm:gap-5" : undefined}>
        <div ref={wrapRef} className="relative">
          <svg
            viewBox={showLabels ? `0 0 ${W} ${H}` : TIGHT_VIEWBOX}
            role="img"
            aria-label={ariaLabel}
            className={`pie-rise mx-auto block w-full overflow-visible ${showLabels ? "max-w-100" : "max-w-60"}`}
            onMouseLeave={leave}
          >
            <defs>
              <filter id={`${uid}-shadow`} x="-50%" y="-50%" width="200%" height="220%">
                <feDropShadow dx="0" dy="9" stdDeviation="11" floodColor="#000000" floodOpacity="0.22" />
              </filter>
              <filter id={`${uid}-shadow-hover`} x="-50%" y="-50%" width="200%" height="220%">
                <feDropShadow dx="0" dy="5" stdDeviation="9" floodColor="#000000" floodOpacity="0.35" />
              </filter>
              {geometry.map((g) => (
                <radialGradient
                  key={g.key}
                  id={`${uid}-g-${g.index}`}
                  gradientUnits="userSpaceOnUse"
                  cx={LIGHT.cx}
                  cy={LIGHT.cy}
                  r={LIGHT.r}
                >
                  <stop offset="0" stopColor={mixHex(g.color, "#ffffff", HIGHLIGHT_MIX)} />
                  <stop offset="0.45" stopColor={g.color} />
                  <stop offset="1" stopColor={mixHex(g.color, EDGE_TONE, EDGE_MIX)} />
                </radialGradient>
              ))}
            </defs>

            {geometry.map((g) => (
              <path
                key={g.key}
                d={g.path}
                fill={fill(g)}
                filter={`url(#${uid}-shadow)`}
                className="cursor-pointer"
                onMouseMove={track(g.key)}
                onClick={() => {
                  setActive((cur) => (cur === g.key ? null : g.key));
                  onSliceSelect?.(g.key);
                }}
              />
            ))}

            {activeSlice ? (
              <path
                d={activeSlice.path}
                fill={fill(activeSlice)}
                filter={`url(#${uid}-shadow-hover)`}
                className="pie-pop cursor-pointer"
                style={
                  {
                    "--pop": (R + POP) / R,
                    "--ox": `${CX}px`,
                    "--oy": `${CY}px`,
                  } as CSSProperties
                }
                onMouseMove={track(activeSlice.key)}
              />
            ) : null}

            {labels.map((l) => (
              <g key={l.key} pointerEvents="none">
                <polyline
                  points={`${l.edge.join(",")} ${l.elbow.join(",")} ${l.elbow[0] + l.side * 2},${l.y}`}
                  fill="none"
                  stroke={LINE}
                  strokeWidth={1.2}
                />
                <text x={l.x} y={l.y - 6} textAnchor="middle" fill={INK} fontSize={18} fontWeight={700}>
                  {l.pct}
                </text>
                <text x={l.x} y={l.y + 10} textAnchor="middle" fill={INK} fontSize={12} fontWeight={700}>
                  {l.name}
                </text>
              </g>
            ))}
          </svg>

          {activeSlice && tip ? (
            <div
              className="pointer-events-none absolute z-10 whitespace-nowrap rounded-md border border-[#DAD7FE] bg-white/95 px-2.5 py-1.5 text-xs text-[#002F6B] shadow-[0_2px_10px_rgba(0,0,0,0.12)]"
              style={{ left: tip.x + 14, top: tip.y + 14 }}
            >
              {chartName(activeSlice.label)}: {activeSlice.value} (
              {(activeSlice.pct * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)
            </div>
          ) : null}
        </div>

        <ul className="mt-2 space-y-0.5">
          {slices.map((slice) => {
            const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
            const empty = slice.value === 0;
            return (
              <li key={slice.key}>
                <button
                  type="button"
                  disabled={empty}
                  onMouseEnter={() => setActive(slice.key)}
                  onMouseLeave={leave}
                  onFocus={() => setActive(slice.key)}
                  onBlur={leave}
                  onClick={() => {
                    if (!empty) onSliceSelect?.(slice.key);
                  }}
                  className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-default ${
                    !empty && active === slice.key ? "bg-soft" : "hover:bg-soft/60"
                  } ${empty ? "opacity-45" : ""}`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 wrap-break-word font-medium leading-snug text-text-strong">
                    {slice.label}
                  </span>
                  <span className="tabular-nums text-muted">{slice.value}</span>
                  <span className="w-9 text-right font-semibold tabular-nums text-text-strong">{pct}%</span>
                </button>
                {slice.parts?.length ? (
                  <ul
                    className="mb-1 ml-3.25 space-y-0.5 border-l border-line pl-3"
                    onMouseEnter={() => setActive(slice.key)}
                    onMouseLeave={leave}
                  >
                    {slice.parts.map((part) => (
                      <li key={part.key} className="flex items-center gap-2 px-2 py-0.5 text-[11px] text-muted">
                        <span className="min-w-0 flex-1 wrap-break-word leading-snug">{part.label}</span>
                        <span className="tabular-nums">{part.value}</span>
                        <span className="w-9 text-right font-medium tabular-nums">
                          {Math.round((part.value / total) * 100)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
