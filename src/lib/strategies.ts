export type StrategyFamily =
  | "Pullback Strategy"
  | "Volume Profile Strategy"
  | "Liquidity Sweep Strategy"
  | "Moving Average Strategy"
  | "Range-to-Trigger Strategy"
  | "SNR Strategy";

export interface StrategyDefinition {
  id: string;
  family: StrategyFamily;
  label: string;
  shortLabel: string;
  href: string;
  accentHex: string;
}

/**
 * Single source of truth for all strategies currently configured in MoneyPrinter.
 * Used across the Backtesting / Journal strategy selector and Win Probability Pie Charts.
 */
export const STRATEGY_CATALOG: StrategyDefinition[] = [
  // 1. Pullback Strategy (/admin/strategy/pullback-strategy)
  {
    id: "pullback-bullish",
    family: "Pullback Strategy",
    label: "Pullback Strategy — Bullish Market (11-Step Flow)",
    shortLabel: "Pullback · Bullish",
    href: "/admin/strategy/pullback-strategy",
    accentHex: "#10b981",
  },
  {
    id: "pullback-bearish",
    family: "Pullback Strategy",
    label: "Pullback Strategy — Bearish Market (11-Step Flow)",
    shortLabel: "Pullback · Bearish",
    href: "/admin/strategy/pullback-strategy",
    accentHex: "#34d399",
  },
  {
    id: "pullback-break-retest",
    family: "Pullback Strategy",
    label: "Catching Pullbacks #1 — Break & Retest",
    shortLabel: "Pullback · Break & Retest",
    href: "/admin/strategy/pullback-strategy",
    accentHex: "#2dd4bf",
  },
  {
    id: "pullback-fibonacci",
    family: "Pullback Strategy",
    label: "Catching Pullbacks #2 — Fibonacci (50%–61.8%)",
    shortLabel: "Pullback · Fib 50–61.8%",
    href: "/admin/strategy/pullback-strategy",
    accentHex: "#f59e0b",
  },
  {
    id: "pullback-sma",
    family: "Pullback Strategy",
    label: "Catching Pullbacks #3 — 20 & 50 SMA Dynamic S/R",
    shortLabel: "Pullback · 20/50 SMA",
    href: "/admin/strategy/pullback-strategy",
    accentHex: "#60a5fa",
  },
  {
    id: "pullback-trendline",
    family: "Pullback Strategy",
    label: "Catching Pullbacks #4 — Simple Trendline Bounce",
    shortLabel: "Pullback · Trendline",
    href: "/admin/strategy/pullback-strategy",
    accentHex: "#818cf8",
  },
  {
    id: "pullback-distribution",
    family: "Pullback Strategy",
    label: "Catching Pullbacks #5 — Smart Money Distribution",
    shortLabel: "Pullback · Distribution",
    href: "/admin/strategy/pullback-strategy",
    accentHex: "#f43f5e",
  },
  {
    id: "pullback-accumulation",
    family: "Pullback Strategy",
    label: "Catching Pullbacks #6 — Smart Money Accumulation",
    shortLabel: "Pullback · Accumulation",
    href: "/admin/strategy/pullback-strategy",
    accentHex: "#22c55e",
  },
  {
    id: "pullback-fvg",
    family: "Pullback Strategy",
    label: "Catching Pullbacks #7 — Fair Value Gap (FVG)",
    shortLabel: "Pullback · FVG",
    href: "/admin/strategy/pullback-strategy",
    accentHex: "#06b6d4",
  },
  {
    id: "pullback-breaker",
    family: "Pullback Strategy",
    label: "Catching Pullbacks #8 — Breaker Block",
    shortLabel: "Pullback · Breaker Block",
    href: "/admin/strategy/pullback-strategy",
    accentHex: "#a855f7",
  },

  // 2. Volume Profile Strategy (/admin/strategy/volume-profile-strategy)
  {
    id: "vp-poc-bounce",
    family: "Volume Profile Strategy",
    label: "Volume Profile #1 — POC Bounce Strategy",
    shortLabel: "VP · POC Bounce",
    href: "/admin/strategy/volume-profile-strategy",
    accentHex: "#ef4444",
  },
  {
    id: "vp-va-reversal",
    family: "Volume Profile Strategy",
    label: "Volume Profile #2 — Value Area Reversal",
    shortLabel: "VP · VA Reversal",
    href: "/admin/strategy/volume-profile-strategy",
    accentHex: "#38bdf8",
  },
  {
    id: "vp-breakout",
    family: "Volume Profile Strategy",
    label: "Volume Profile #3 — Breakout Strategy",
    shortLabel: "VP · Breakout",
    href: "/admin/strategy/volume-profile-strategy",
    accentHex: "#fbbf24",
  },

  // 3. Liquidity Sweep Strategy (/admin/strategy/liquidity-sweep-strategy)
  {
    id: "liq-bullish-sweep",
    family: "Liquidity Sweep Strategy",
    label: "Liquidity Sweep — Bullish SSL Sweep + Silver Bullet Entry",
    shortLabel: "Liquidity · Bullish Sweep",
    href: "/admin/strategy/liquidity-sweep-strategy",
    accentHex: "#14b8a6",
  },
  {
    id: "liq-bearish-sweep",
    family: "Liquidity Sweep Strategy",
    label: "Liquidity Sweep — Bearish BSL Sweep + Silver Bullet Entry",
    shortLabel: "Liquidity · Bearish Sweep",
    href: "/admin/strategy/liquidity-sweep-strategy",
    accentHex: "#f43f5e",
  },
  {
    id: "liq-bullish-run",
    family: "Liquidity Sweep Strategy",
    label: "Liquidity Run — Bullish Continuation (FVG Over/Above BSL)",
    shortLabel: "Liquidity · Bullish Run",
    href: "/admin/strategy/liquidity-sweep-strategy",
    accentHex: "#2dd4bf",
  },
  {
    id: "liq-bearish-run",
    family: "Liquidity Sweep Strategy",
    label: "Liquidity Run — Bearish Continuation (FVG Over/Below SSL)",
    shortLabel: "Liquidity · Bearish Run",
    href: "/admin/strategy/liquidity-sweep-strategy",
    accentHex: "#fb7185",
  },
  {
    id: "ma-crossover-bullish",
    family: "Moving Average Strategy",
    label: "Moving Average Crossover — Bullish",
    shortLabel: "MA Crossover · Bullish",
    href: "/admin/strategy/moving-average-strategy",
    accentHex: "#34d399",
  },
  {
    id: "ma-crossover-bearish",
    family: "Moving Average Strategy",
    label: "Moving Average Crossover — Bearish",
    shortLabel: "MA Crossover · Bearish",
    href: "/admin/strategy/moving-average-strategy?direction=bearish",
    accentHex: "#fb7185",
  },
  {
    id: "ma-support-resistance-bullish",
    family: "Moving Average Strategy",
    label: "Moving Average Support & Resistance — Bullish",
    shortLabel: "MA Support · Bullish",
    href: "/admin/strategy/moving-average-strategy?approach=support",
    accentHex: "#34d399",
  },
  {
    id: "ma-support-resistance-bearish",
    family: "Moving Average Strategy",
    label: "Moving Average Support & Resistance — Bearish",
    shortLabel: "MA Resistance · Bearish",
    href: "/admin/strategy/moving-average-strategy?approach=support&direction=bearish",
    accentHex: "#fb7185",
  },
  {
    id: "ma-200-indicator-bullish",
    family: "Moving Average Strategy",
    label: "200 EMA with Indicator — Bullish",
    shortLabel: "200 EMA Filter · Bullish",
    href: "/admin/strategy/moving-average-strategy?approach=filter",
    accentHex: "#34d399",
  },
  {
    id: "ma-200-indicator-bearish",
    family: "Moving Average Strategy",
    label: "200 EMA with Indicator — Bearish",
    shortLabel: "200 EMA Filter · Bearish",
    href: "/admin/strategy/moving-average-strategy?approach=filter&direction=bearish",
    accentHex: "#fb7185",
  },
  { id: "rtt-long-v1", family: "Range-to-Trigger Strategy", label: "Range-to-Trigger v1 — Long", shortLabel: "RTT v1 · Long", href: "/admin/strategy/range-to-trigger", accentHex: "#10b981" },
  { id: "rtt-short-v1", family: "Range-to-Trigger Strategy", label: "Range-to-Trigger v1 — Short", shortLabel: "RTT v1 · Short", href: "/admin/strategy/range-to-trigger?direction=bearish", accentHex: "#fb7185" },

  // 6. SNR Strategy (/admin/strategy/snr-strategy)
  {
    id: "snr-resistance",
    family: "SNR Strategy",
    label: "SNR — ∧ Resistance (Bullish + Bearish Close)",
    shortLabel: "SNR · ∧ Resistance",
    href: "/admin/strategy/snr-strategy",
    accentHex: "#fb7185",
  },
  {
    id: "snr-support",
    family: "SNR Strategy",
    label: "SNR — ∨ Support (Bearish + Bullish Close)",
    shortLabel: "SNR · ∨ Support",
    href: "/admin/strategy/snr-strategy",
    accentHex: "#34d399",
  },
  {
    id: "snr-rbs",
    family: "SNR Strategy",
    label: "SNR — RBS (Resistance Broken → Support)",
    shortLabel: "SNR · RBS",
    href: "/admin/strategy/snr-strategy",
    accentHex: "#22d3ee",
  },
  {
    id: "snr-sbr",
    family: "SNR Strategy",
    label: "SNR — SBR (Support Broken → Resistance)",
    shortLabel: "SNR · SBR",
    href: "/admin/strategy/snr-strategy",
    accentHex: "#fbbf24",
  },
  {
    id: "snr-open-close",
    family: "SNR Strategy",
    label: "SNR — Open-Close Level (Two Same-Direction Closes)",
    shortLabel: "SNR · Open-Close",
    href: "/admin/strategy/snr-strategy",
    accentHex: "#a78bfa",
  },
  { id: "snr-h4-h1-confirmation", family: "SNR Strategy", label: "SNR — H4 Rejection + H1 Break Confirmation", shortLabel: "SNR · H4/H1 Confirmation", href: "/admin/strategy/snr-strategy#confirmation", accentHex: "#8b5cf6" },
  { id: "snr-storyline-aligned", family: "SNR Strategy", label: "SNR — Storyline-Aligned Entry", shortLabel: "SNR · Storyline Aligned", href: "/admin/strategy/snr-strategy#storylines", accentHex: "#34d399" },
  { id: "snr-storyline-pullback", family: "SNR Strategy", label: "SNR — Daily Storyline Pullback in Weekly Context", shortLabel: "SNR · Daily Pullback", href: "/admin/strategy/snr-strategy#obstacles", accentHex: "#38bdf8" },
  { id: "snr-obstacle-countertrend", family: "SNR Strategy", label: "SNR — Counter-Direction Obstacle Trade", shortLabel: "SNR · Obstacle", href: "/admin/strategy/snr-strategy#obstacles", accentHex: "#f59e0b" },
  { id: "snr-trend-continuation", family: "SNR Strategy", label: "SNR — Key Level + Continuation Trend Line", shortLabel: "SNR · TL Continuation", href: "/admin/strategy/snr-strategy#trend-lines", accentHex: "#22d3ee" },
  { id: "snr-trend-break-retest", family: "SNR Strategy", label: "SNR — Key Level + Trend-Line Break & Retest", shortLabel: "SNR · TL Break / Retest", href: "/admin/strategy/snr-strategy#trend-lines", accentHex: "#a78bfa" },
  { id: "snr-trend-reversal", family: "SNR Strategy", label: "SNR — Key Level + Reversal Trend Line", shortLabel: "SNR · TL Reversal", href: "/admin/strategy/snr-strategy#trend-lines", accentHex: "#f59e0b" },
  {
    id: "snr-refinement",
    family: "SNR Strategy",
    label: "SNR — HTF Zone Refined to H4/H1 Entry",
    shortLabel: "SNR · Refinement",
    href: "/admin/strategy/snr-strategy",
    accentHex: "#10b981",
  },
];

export const STRATEGY_FAMILIES: StrategyFamily[] = [
  "Pullback Strategy",
  "Volume Profile Strategy",
  "Liquidity Sweep Strategy",
  "Moving Average Strategy",
  "Range-to-Trigger Strategy",
  "SNR Strategy",
];

export const BACKTEST_TIMEFRAMES = [
  "1M",
  "3M",
  "5M",
  "15M",
  "30M",
  "45M",
  "1H",
  "4H",
  "1D",
] as const;

export const BACKTEST_SESSIONS = [
  "Asian (Tokyo/Sydney)",
  "London Session",
  "New York Session",
  "London–NY Overlap",
] as const;

export function getStrategyById(id: string | null | undefined): StrategyDefinition | null {
  if (!id) return null;
  return STRATEGY_CATALOG.find((s) => s.id === id) ?? null;
}

export function formatStrategyLabel(
  id: string | null | undefined,
  short = false
): string {
  if (!id) return "Unspecified Strategy";
  const found = getStrategyById(id);
  if (found) return short ? found.shortLabel : found.label;
  return id;
}
