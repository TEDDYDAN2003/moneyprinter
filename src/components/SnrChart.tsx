import React from "react";

type Candle = [number, number, number, number]; // [open, high, low, close]

export type SnrExampleKind =
  | "resistance"
  | "support"
  | "rbs"
  | "sbr"
  | "openClose"
  | "refinement"
  | "monthlyOcl";

interface Zone {
  from: number; // candle index where zone starts
  to: number; // candle index where zone ends
  low: number;
  high: number;
  label: string;
  color: string;
}

interface SnrDataset {
  data: Candle[];
  zones: Zone[];
  entryIdx: number;
  stop: number;
  target: number;
  bias: "long" | "short";
  formationIdx: [number, number]; // the two candles forming the level
  formationLabel: string;
  note: string;
}

// Weekly ∧ resistance: bullish + bearish candle forms the peak, price returns and rejects.
const resistance: Candle[] = [
  [40, 44, 38, 43], [43, 48, 41, 47], [47, 53, 45, 52], [52, 58, 50, 57],
  [57, 62, 55, 60], [60, 61, 52, 53], [53, 55, 46, 47], [47, 50, 41, 42],
  [42, 46, 37, 38], [38, 41, 33, 34], [34, 37, 29, 30], [30, 33, 25, 26],
];

// Weekly ∨ support: bearish + bullish candle forms the trough, price returns and bounces.
const support: Candle[] = [
  [62, 64, 58, 59], [59, 61, 53, 54], [54, 56, 48, 49], [49, 51, 43, 44],
  [44, 47, 38, 39], [39, 45, 37, 44], [44, 50, 42, 49], [49, 55, 47, 54],
  [54, 60, 52, 59], [59, 65, 57, 64], [64, 70, 62, 69], [69, 75, 67, 74],
];

// RBS: resistance breaks, price retests the broken level as support and continues up.
const rbs: Candle[] = [
  [38, 42, 36, 41], [41, 47, 39, 46], [46, 52, 44, 51], [51, 53, 45, 46],
  [46, 48, 41, 42], [42, 45, 38, 39], [39, 50, 38, 49], [49, 57, 47, 56],
  [56, 58, 50, 51], [51, 53, 46, 47], [47, 55, 46, 54], [54, 62, 52, 61],
  [61, 68, 59, 67], [67, 74, 65, 73],
];

// SBR: support breaks, price retests the broken level as resistance and continues down.
const sbr: Candle[] = [
  [64, 66, 60, 61], [61, 63, 55, 56], [56, 58, 50, 51], [51, 53, 45, 46],
  [46, 48, 40, 41], [41, 47, 39, 46], [46, 44, 38, 39], [39, 41, 34, 35],
  [35, 42, 33, 41], [41, 43, 36, 37], [37, 39, 32, 33], [33, 35, 28, 29],
  [29, 31, 24, 25], [25, 27, 20, 21],
];

// Open-close level: two bullish candles, second close becomes support; price returns and bounces.
const openClose: Candle[] = [
  [36, 40, 34, 39], [39, 44, 37, 43], [43, 49, 41, 48], [48, 54, 46, 53],
  [53, 55, 47, 48], [48, 50, 43, 44], [44, 47, 40, 41], [41, 46, 40, 45],
  [45, 52, 44, 51], [51, 58, 49, 57], [57, 63, 55, 62], [62, 68, 60, 67],
];

// Refinement: weekly zone contains a daily SBR and an H4 resistance; price taps the refined zone.
const refinement: Candle[] = [
  [44, 48, 42, 47], [47, 53, 45, 52], [52, 58, 50, 57], [57, 59, 51, 52],
  [52, 54, 46, 47], [47, 49, 42, 43], [43, 46, 39, 40], [40, 44, 38, 43],
  [43, 49, 41, 48], [48, 54, 46, 53], [53, 56, 47, 48], [48, 50, 43, 44],
  [44, 46, 39, 40], [40, 42, 35, 36], [36, 38, 31, 32], [32, 34, 27, 28],
];

// Monthly open-close: monthly support breaks, retests as resistance, large continuation down.
const monthlyOcl: Candle[] = [
  [70, 74, 68, 73], [73, 78, 71, 77], [77, 82, 75, 81], [81, 83, 74, 75],
  [75, 77, 69, 70], [70, 72, 64, 65], [65, 67, 59, 60], [60, 62, 54, 55],
  [55, 58, 50, 57], [57, 59, 51, 52], [52, 54, 46, 47], [47, 49, 41, 42],
  [42, 44, 36, 37], [37, 39, 31, 32], [32, 34, 26, 27], [27, 29, 21, 22],
];

const datasets: Record<SnrExampleKind, SnrDataset> = {
  resistance: {
    data: resistance,
    zones: [{ from: 4, to: 11, low: 57, high: 62, label: "Weekly ∧ resistance", color: "#fb7185" }],
    entryIdx: 6,
    stop: 64,
    target: 34,
    bias: "short",
    formationIdx: [4, 5],
    formationLabel: "Bullish + Bearish = ∧ resistance",
    note: "The peak close (candle 5) is the level. Price returns, taps the close and rejects.",
  },
  support: {
    data: support,
    zones: [{ from: 4, to: 11, low: 37, high: 44, label: "Weekly ∨ support", color: "#34d399" }],
    entryIdx: 6,
    stop: 35,
    target: 64,
    bias: "long",
    formationIdx: [4, 5],
    formationLabel: "Bearish + Bullish = ∨ support",
    note: "The trough close (candle 5) is the level. Price returns, taps the close and bounces.",
  },
  rbs: {
    data: rbs,
    zones: [{ from: 2, to: 13, low: 50, high: 53, label: "RBS — broken resistance → support", color: "#34d399" }],
    entryIdx: 10,
    stop: 44,
    target: 67,
    bias: "long",
    formationIdx: [2, 3],
    formationLabel: "Resistance broken → support",
    note: "The ∧ peak at candle 3 breaks. The same close now acts as support on the retest.",
  },
  sbr: {
    data: sbr,
    zones: [{ from: 2, to: 13, low: 44, high: 47, label: "SBR — broken support → resistance", color: "#fb7185" }],
    entryIdx: 10,
    stop: 49,
    target: 25,
    bias: "short",
    formationIdx: [2, 3],
    formationLabel: "Support broken → resistance",
    note: "The ∨ trough at candle 3 breaks. The same close now acts as resistance on the retest.",
  },
  openClose: {
    data: openClose,
    zones: [{ from: 3, to: 11, low: 52, high: 55, label: "Open-close level (two bullish closes)", color: "#22d3ee" }],
    entryIdx: 7,
    stop: 49,
    target: 62,
    bias: "long",
    formationIdx: [3, 4],
    formationLabel: "Two bullish candles → open-close support",
    note: "The second bullish close (candle 4) is the level. Price returns into it and bounces.",
  },
  refinement: {
    data: refinement,
    zones: [
      { from: 2, to: 15, low: 55, high: 59, label: "Weekly ∧ resistance", color: "#fb7185" },
      { from: 8, to: 15, low: 47, high: 50, label: "Refined: H4 resistance inside weekly zone", color: "#fbbf24" },
    ],
    entryIdx: 11,
    stop: 56,
    target: 32,
    bias: "short",
    formationIdx: [2, 3],
    formationLabel: "Weekly ∧ → refined on H4",
    note: "Entry is taken at the refined H4 level inside the weekly zone, not at the weekly level itself.",
  },
  monthlyOcl: {
    data: monthlyOcl,
    zones: [{ from: 2, to: 15, low: 73, high: 76, label: "Monthly open-close → SBR", color: "#fb7185" }],
    entryIdx: 9,
    stop: 79,
    target: 27,
    bias: "short",
    formationIdx: [2, 3],
    formationLabel: "Monthly close broken → resistance",
    note: "The monthly close breaks and is retested as resistance. Higher-timeframe levels produce the largest reactions.",
  },
};

const Y = (n: number) => 430 - n * 4.6;
const X = (i: number) => 70 + i * 52;

export function SnrChart({ kind }: { kind: SnrExampleKind }) {
  const d = datasets[kind];
  const e = d.data[d.entryIdx][3];
  const rr =
    d.bias === "long"
      ? (d.target - e) / (e - d.stop)
      : (e - d.target) / (d.stop - e);
  const linePoints = d.data
    .map((c, i) => `${X(i)},${Y(c[3])}`)
    .join(" ");

  return (
    <>
      <div
        className="overflow-x-auto rounded-xl border border-slate-800 bg-[#080e16]"
        tabIndex={0}
        aria-label={`SNR worked example chart: ${d.formationLabel}`}
      >
        <svg
          viewBox="0 0 960 470"
          role="img"
          aria-label={`${d.formationLabel}. Illustrative ${d.bias} setup with entry ${e}, stop ${d.stop} and target ${d.target}.`}
          className="h-auto min-w-[760px] w-full"
        >
          <rect width="960" height="470" rx="12" fill="#080e16" />
          {[20, 40, 60, 80].map((n) => (
            <line
              key={n}
              x1="40"
              x2="930"
              y1={Y(n)}
              y2={Y(n)}
              stroke="#1e293b"
              strokeDasharray="3 7"
            />
          ))}

          {/* Zones */}
          {d.zones.map((z, zi) => (
            <g key={zi}>
              <rect
                x={X(z.from) - 14}
                y={Y(z.high)}
                width={X(z.to) - X(z.from) + 28}
                height={Math.max(5, Y(z.low) - Y(z.high))}
                fill={z.color}
                opacity="0.13"
                stroke={z.color}
                strokeDasharray="5 4"
              />
              <text x={X(z.from) - 10} y={Y(z.high) - 8} fill={z.color} fontSize="12" fontWeight="600">
                {z.label}
              </text>
            </g>
          ))}

          {/* Target / stop lines */}
          <line x1={X(d.entryIdx)} x2="923" y1={Y(d.target)} y2={Y(d.target)} stroke="#34d399" strokeDasharray="6 4" />
          <text x="800" y={Y(d.target) - 8} fill="#6ee7b7" fontSize="12">Target {d.target}</text>
          <line x1={X(d.entryIdx)} x2="923" y1={Y(d.stop)} y2={Y(d.stop)} stroke="#fb7185" strokeDasharray="6 4" />
          <text x="800" y={Y(d.stop) + 18} fill="#fda4af" fontSize="12">Stop {d.stop}</text>

          {/* Candles */}
          {d.data.map(([o, h, l, c], i) => {
            const col = c >= o ? "#34d399" : "#fb7185";
            return (
              <g key={i}>
                <line x1={X(i)} x2={X(i)} y1={Y(h)} y2={Y(l)} stroke={col} strokeWidth="2" />
                <rect
                  x={X(i) - 8}
                  y={Y(Math.max(o, c))}
                  width="16"
                  height={Math.max(3, Y(Math.min(o, c)) - Y(Math.max(o, c)))}
                  rx="1"
                  fill={col}
                />
              </g>
            );
          })}

          {/* Closing-price line (the SNR line chart) */}
          <polyline points={linePoints} fill="none" stroke="#f8fafc" strokeWidth="1.6" strokeOpacity="0.85" />

          {/* Formation markers */}
          {d.formationIdx.map((fi) => (
            <circle key={fi} cx={X(fi)} cy={Y(d.data[fi][3])} r="7" fill="none" stroke="#fbbf24" strokeWidth="2" />
          ))}
          <text x={X(d.formationIdx[0]) - 30} y={Y(d.data[d.formationIdx[0]][3]) - 16} fill="#fde68a" fontSize="11">
            {d.formationLabel}
          </text>

          {/* Entry marker */}
          <circle cx={X(d.entryIdx)} cy={Y(e)} r="11" fill="none" stroke="#fbbf24" strokeWidth="2" />
          <path d={`M ${X(d.entryIdx) + 12} ${Y(e)} L 770 ${Y(e)}`} stroke="#fbbf24" strokeDasharray="4 4" />
          <text x="790" y={Y(e) + 4} fill="#fde68a" fontSize="12">Example entry {e}</text>

          <text x="40" y="456" fill="#64748b" fontSize="12">
            Synthetic price units · white line = closing prices (the SNR line chart) · plotted after the fact
          </text>
        </svg>
      </div>
      <p className="mt-2 text-xs leading-6 text-slate-400">
        Hypothetical {d.bias} · entry {e}, stop {d.stop}, target {d.target} · planned reward-to-risk ≈{" "}
        {rr.toFixed(2)}R before costs. {d.note} Price may not reach the target, and stops can slip.
      </p>
    </>
  );
}
