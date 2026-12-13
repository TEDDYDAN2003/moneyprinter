"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Crosshair,
  ExternalLink,
  Info,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { SnrChart, type SnrExampleKind } from "@/components/SnrChart";
import { PartTwoLessons, PartTwoExample, PART_TWO_EXAMPLES } from "@/components/SnrPartTwo";
import { PartThreeLessons, PartThreeExample, PART_THREE_EXAMPLES } from "@/components/SnrPartThree";
import { PartFourExample, PART_FOUR_EXAMPLES } from "@/components/SnrPartFour";
import { PartFiveExample, PART_FIVE_EXAMPLES } from "@/components/SnrPartFive";

const card = "rounded-2xl border border-slate-800 bg-[#0d141e] p-5 sm:p-7";

const TOC = [
  { id: "overview", label: "01 · Framework overview" },
  { id: "timeframes", label: "02 · The five timeframes" },
  { id: "line-chart", label: "03 · Closing prices & the line chart" },
  { id: "levels", label: "04 · Key levels (the units)" },
  { id: "refinement", label: "05 · Refinement workflow" },
  { id: "risk", label: "06 · Risk management" },
  { id: "data", label: "07 · Data & broker notes" },
  { id: "liquidity", label: "08 · The liquidity component" },
  { id: "trend-lines", label: "09 · Trend-line confluence" },
  { id: "timing", label: "10 · Session timing" },
  { id: "storylines", label: "11 · Storylines & direction" },
  { id: "obstacles", label: "12 · Obstacles & conflicting direction" },
  { id: "decision-points", label: "13 · Decision points & confluence" },
  { id: "confirmation", label: "H4 / H1 confirmation" },
  { id: "examples", label: "14 · Worked examples & backtests" },
  { id: "practice", label: "15 · Practice protocol" },
] as const;

interface LevelDef {
  id: string;
  number: string;
  title: string;
  formation: string;
  definition: string;
  mark: string;
  behaviour: string;
  caution: string;
}

const LEVELS: LevelDef[] = [
  {
    id: "resistance",
    number: "01",
    title: "Resistance — the ∧ formation",
    formation: "Bullish candle followed by a bearish candle",
    definition:
      "Resistance is formed when a bullish candle is immediately followed by a bearish candle. On a line chart of closing prices this prints a peak — an inverted-V (∧) shape. The peak is the close of the first (bullish) candle, at the junction with the following bearish candle. Price returning to that close is expected to encounter selling interest.",
    mark: "Locate a bullish candle whose close is followed by a bearish candle. Mark the bullish candle's peak close with the magnet tool so the line snaps to the exact closing price. The level is that single close, not the wick extreme.",
    behaviour: "Price taps the close and rejects, or breaks through it. A break converts the level into support (see RBS).",
    caution: "A wick extreme is not the level. Marking the high instead of the close produces a level price never respected.",
  },
  {
    id: "support",
    number: "02",
    title: "Support — the ∨ formation",
    formation: "Bearish candle followed by a bullish candle",
    definition:
      "Support is formed when a bearish candle is immediately followed by a bullish candle. On a line chart this prints a trough — a V (∨) shape. The trough is the close of the first (bearish) candle, at the junction with the following bullish candle. Price returning to that close is expected to encounter buying interest.",
    mark: "Locate a bearish candle whose close is followed by a bullish candle. Mark the bearish candle's trough close with the magnet tool. The level is that single close, not the wick extreme.",
    behaviour: "Price taps the close and bounces, or breaks through it. A break converts the level into resistance (see SBR).",
    caution: "A wick extreme is not the level. Marking the low instead of the close produces a level price never respected.",
  },
  {
    id: "rbs",
    number: "03",
    title: "RBS — resistance broken becomes support",
    formation: "A ∧ resistance whose close is broken by a later close",
    definition:
      "When a resistance level is broken — a subsequent candle closes beyond it — the level does not disappear. It changes polarity: the former resistance becomes support. This is the RBS (resistance broken → support) flip. The same closing price that previously capped price now floors it.",
    mark: "Identify the original ∧ formation and its close. Confirm a later candle closes beyond that price. The broken close is now marked as support for the retest.",
    behaviour: "Price returns to the broken close and is expected to bounce, continuing in the breakout direction.",
    caution: "The flip is only valid after a closing break. A wick through the level without a close beyond it does not confirm the flip.",
  },
  {
    id: "sbr",
    number: "04",
    title: "SBR — support broken becomes resistance",
    formation: "A ∨ support whose close is broken by a later close",
    definition:
      "When a support level is broken — a subsequent candle closes beyond it — the level changes polarity: the former support becomes resistance. This is the SBR (support broken → resistance) flip. The same closing price that previously floored price now caps it.",
    mark: "Identify the original ∨ formation and its close. Confirm a later candle closes beyond that price. The broken close is now marked as resistance for the retest.",
    behaviour: "Price returns to the broken close and is expected to reject, continuing in the breakdown direction.",
    caution: "The flip is only valid after a closing break. A wick through the level without a close beyond it does not confirm the flip.",
  },
  {
    id: "qml",
    number: "05",
    title: "QML / left shoulder — the extended formation",
    formation: "A multi-candle peak or trough (head-and-shoulders structure)",
    definition:
      "A QML (quasimodo) level, also called a left shoulder or head-and-shoulders formation, is a larger peak or trough built from several candles rather than two. Functionally it is the same unit as resistance or support: a peak is resistance, a trough is support. The name differs; the logic does not.",
    mark: "Identify the dominant peak or trough of the structure and mark its closing price. Treat it exactly as a ∧ resistance or ∨ support at that close.",
    behaviour: "Price taps the close and reacts, or breaks it and flips polarity like any other level.",
    caution: "Do not treat the QML as a separate system. It is resistance or support with a wider formation — the close is still the level.",
  },
  {
    id: "open-close",
    number: "06",
    title: "Open-close levels (OCL)",
    formation: "Two consecutive candles in the same direction",
    definition:
      "An open-close level is formed by two consecutive candles of the same direction. Two bullish candles produce a support; two bearish candles produce a resistance. The level is the junction: the first candle’s close, approximately the next candle’s open on a continuous market. Open-close levels are the primary unit used at decision points, where price must choose a direction.",
    mark: "Find two consecutive bullish candles (support) or two consecutive bearish candles (resistance). Mark the first candle’s close, at the junction with the next candle, with the magnet tool.",
    behaviour: "Price returns to the close and reacts, or breaks it and flips polarity like any other level. Broken open-close levels act as support or resistance in the opposite direction.",
    caution: "Open-close levels appear frequently. Not every one is traded — filtering and refinement (later chapters) decide which ones matter.",
  },
  {
    id: "last-resort",
    number: "07",
    title: "Last resort — the final reversal zone",
    formation: "The last unused level before a reversal",
    definition:
      "The last resort (last reversal zone) is the final key level available in a direction before price reverses. When several levels exist in an area, the last resort is the one closest to the reversal point — the last line of defence. It is typically an unused level that price has never tested.",
    mark: "Within a higher-timeframe zone, identify the unused lower-timeframe level nearest the expected reversal. That level is the last resort.",
    behaviour: "Price reaches the last resort and either reacts or breaks it, confirming the reversal is complete.",
    caution: "The last resort is a refinement concept. It is only meaningful inside a higher-timeframe zone that has already been marked.",
  },
];

interface WorkedExample {
  id: string;
  kind: SnrExampleKind;
  title: string;
  timeframe: string;
  steps: string[];
  outcome: string;
}

const EXAMPLES: WorkedExample[] = [
  {
    id: "ex1",
    kind: "resistance",
    title: "Example 1 — Weekly ∧ resistance: tap and reject",
    timeframe: "Weekly → Daily refinement",
    steps: [
      "Open the weekly chart on the line chart. Find a bullish candle immediately followed by a bearish candle — a ∧ peak.",
      "Mark the bullish candle's peak close with the magnet tool. That close is the weekly resistance.",
      "Price returns to the weekly close and taps it. A refined entry is one alternative to a direct higher-timeframe entry.",
      "Drop to the daily chart. Inside the weekly zone there is a daily SBR (a broken daily support now acting as resistance) and a second daily ∧ resistance.",
      "Refine the entry to the daily resistance inside the weekly zone. Price taps the refined level and rejects.",
      "The weekly level produced the reaction; the daily refinement produced the entry.",
    ],
    outcome: "Short from the refined daily resistance inside the weekly ∧ zone. The weekly level is the context; the daily level is the trigger.",
  },
  {
    id: "ex2",
    kind: "support",
    title: "Example 2 — Weekly ∨ support: tap and bounce",
    timeframe: "Weekly → Daily → H4 refinement",
    steps: [
      "Open the weekly chart on the line chart. Find a bearish candle immediately followed by a bullish candle — a ∨ trough.",
      "Mark the bearish candle's trough close with the magnet tool. That close is the weekly support.",
      "Price returns to the weekly close and taps it. Almost all weekly swing lows are made on ∨ formations like this one.",
      "Drop to the daily chart. The same support is present, followed by a long bullish weekly candle.",
      "Refine further on H4 to the nearest H4 ∨ support inside the weekly zone.",
      "Price taps the refined H4 level and bounces with minimal drawdown. The weekly level is the context; the H4 level is the trigger.",
    ],
    outcome: "Illustrative long from H4 support within the weekly area; refinement does not guarantee low drawdown.",
  },
  {
    id: "ex3",
    kind: "rbs",
    title: "Example 3 — RBS: broken resistance becomes support",
    timeframe: "Weekly",
    steps: [
      "Identify a ∧ resistance and mark its close.",
      "Price closes beyond the resistance. The level is now broken — it does not disappear.",
      "Reclassify the same close as support. This is the RBS flip.",
      "Price returns to the broken close and taps it.",
      "The former resistance now floors price. The bounce confirms the flip.",
    ],
    outcome: "Long on the retest of the broken resistance close, now acting as support.",
  },
  {
    id: "ex4",
    kind: "sbr",
    title: "Example 4 — SBR: broken support becomes resistance",
    timeframe: "Weekly",
    steps: [
      "Identify a ∨ support and mark its close.",
      "Price closes below the support. The level is now broken — it does not disappear.",
      "Reclassify the same close as resistance. This is the SBR flip.",
      "Price returns to the broken close and taps it.",
      "The former support now caps price. The rejection confirms the flip, and price makes a further leg down.",
    ],
    outcome: "Short on the retest of the broken support close, now acting as resistance.",
  },
  {
    id: "ex5",
    kind: "openClose",
    title: "Example 5 — Open-close level: two bullish closes",
    timeframe: "Daily → H4 → H1 refinement",
    steps: [
      "Find two consecutive bullish candles on the daily chart.",
      "Mark the first candle's close at the junction with the second. That close is the open-close support.",
      "Price returns into the daily open-close level and bounces.",
      "Drop to H4. There is a second open-close level very close to the daily level — refine to it.",
      "Drop to H1. There is a third open-close level inside the same area.",
      "Price taps the H4 level first, then the H1 level, and bounces from each. These are illustrative reactions, not automatically valid entries.",
    ],
    outcome: "Long from the refined H4/H1 open-close levels inside the daily open-close zone. One daily level, three precise entries.",
  },
  {
    id: "ex6",
    kind: "refinement",
    title: "Example 6 — The full refinement workflow",
    timeframe: "Weekly → Daily → H4",
    steps: [
      "Mark the weekly ∧ resistance and its close. This is the zone of interest.",
      "Drop to the daily chart. Inside the weekly zone there is a daily SBR — a broken daily support now acting as resistance.",
      "Drop to H4. Inside the same weekly zone there is an H4 ∧ resistance.",
      "Check that the H4 resistance aligns with the weekly area and that the risk remains acceptable.",
      "In this illustration, price taps the refined H4 level and rejects; the example considers the H4 level for entry.",
      "Compare a refined entry with a direct weekly entry: the direct entry may require a wider stop or tolerate more drawdown, depending on structure.",
    ],
    outcome: "Short from the H4 resistance refined inside the weekly zone. Higher-timeframe level = context; lower-timeframe level = entry.",
  },
  {
    id: "ex7",
    kind: "monthlyOcl",
    title: "Example 7 — Monthly open-close: the largest reactions",
    timeframe: "Monthly → Daily refinement",
    steps: [
      "Find two consecutive bullish monthly candles. Mark the first candle's close at the junction — a monthly open-close support.",
      "A monthly bearish candle closes through the level. The monthly support is broken and flips to resistance (SBR).",
      "The following month, price returns to the broken monthly close and taps it.",
      "Refine on the daily chart to the nearest daily level inside the monthly zone.",
      "Price rejects the refined level and drops sharply — a single-day move of several hundred pips on gold.",
      "In the presenter’s framework, monthly levels are important context, but the size of any reaction is uncertain.",
    ],
    outcome: "Short from the refined daily level inside the monthly open-close zone. Higher-timeframe context does not guarantee reaction size.",
  },
];

const REFINEMENT_STEPS = [
  {
    title: "Mark the higher-timeframe level",
    body: "On the monthly, weekly or daily chart, identify the key level (∧, ∨, RBS, SBR, QML or open-close) and mark its closing price with the magnet tool. This level is the zone of interest — the context for any trade.",
  },
  {
    title: "Drop to the next timeframe down",
    body: "Move from monthly to weekly, weekly to daily, daily to H4, or H4 to H1. Look for a meaningful lower-timeframe level within the relevant higher-timeframe area; location depends on the setup and direction.",
  },
  {
    title: "Refine again if needed",
    body: "Continue down the chain (daily → H4 → H1) where a meaningful level exists. Refinement alone does not validate an entry.",
  },
  {
    title: "Consider the refined level",
    body: "A lower-timeframe level can improve precision; a direct higher-timeframe entry is another approach the narrator discusses, but can expose the trade to more drawdown. Part 4 demonstrates one H4/H1 confirmation workflow; its full entry rules remain for later lessons.",
  },
  {
    title: "Confirm the stop fits the plan",
    body: "Place the stop beyond the relevant invalidation and account for nearby levels. Size the position for the planned monetary loss; skip a setup that does not fit the risk budget.",
  },
];

export default function SnrStrategyPage() {
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [activeExample, setActiveExample] = useState(0);
  const done = Object.values(checked).filter(Boolean).length;
  const example = EXAMPLES[Math.min(activeExample, EXAMPLES.length - 1)];

  return (
    <div className="mx-auto max-w-6xl space-y-7 pb-16">
      {/* Header */}
      <header className="overflow-hidden rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-emerald-950/35 via-[#0e151c] to-[#0b1018] p-6 sm:p-9">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[.2em] text-emerald-300">
            Price action · strategy study
          </span>
          <span className="rounded-full border border-cyan-500/20 px-3 py-1 text-[10px] uppercase tracking-wider text-cyan-300">
            Parts 1–5 · Levels, direction & confirmation
          </span>
        </div>
        <h1 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl">
          SNR Strategy — Support &amp; Resistance on Closing Prices
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300">
          A five-timeframe framework for identifying key levels from candle closing prices, refining
          higher-timeframe zones into precise entries, and managing risk around them. This chapter
          covers the framework, the key-level units, the refinement workflow and worked examples.
          Parts 2–3 add trend-line confluence, timing and storylines. Parts 4–5 develop H4/H1 confirmation and replay practice; detailed decision-point filters and entry classifications remain deferred.
        </p>
        <div className="mt-6 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-4 sm:flex sm:items-center sm:justify-between sm:gap-5">
          <div><p className="text-sm font-bold text-emerald-100">Need a clearer entry process?</p><p className="mt-1 text-xs leading-5 text-slate-400">Study the M5 sweep, reclaim, structure break and retest sequence.</p></div>
          <Link href="/admin/strategy/snr-strategy/entry-guide" className="mt-3 inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-xs font-bold text-[#071711] transition hover:bg-emerald-300 sm:mt-0">Open entry guide <ArrowRight className="h-3.5 w-3.5"/></Link>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-[#090f17] p-4">
            <p className="text-xs uppercase tracking-wider text-slate-500">Direction timeframes</p>
            <p className="mt-2 text-sm font-semibold text-white">Monthly · Weekly · Daily</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#090f17] p-4">
            <p className="text-xs uppercase tracking-wider text-slate-500">Confirmation timeframes</p>
            <p className="mt-2 text-sm font-semibold text-white">H4 · H1</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#090f17] p-4">
            <p className="text-xs uppercase tracking-wider text-slate-500">Level basis</p>
            <p className="mt-2 text-sm font-semibold text-white">Candle closing prices</p>
          </div>
        </div>
      </header>

      {/* Table of contents */}
      <nav className={`${card} !p-4`}>
        <div className="flex flex-wrap gap-2">
          {TOC.map((t) => (
            <a
              key={t.id}
              href={`#${t.id}`}
              className="rounded-lg border border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
            >
              {t.label}
            </a>
          ))}
        </div>
      </nav>

      {/* 01 Overview */}
      <section id="overview" className={`${card} scroll-mt-6`}>
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">
          Chapter 01
        </div>
        <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">Framework overview</h2>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          The SNR framework is a support-and-resistance method built entirely on candle{" "}
          <strong className="text-white">closing prices</strong>. Every key level in the system is a
          close: the close of a candle that completes a two-candle formation, the close of a second
          same-direction candle, or a close that breaks a previous level. The mark is a precise closing price, but a reaction is uncertain and price can move through it. Marks can be placed with the magnet tool on a line chart.
        </p>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          The framework is instrument-agnostic. It applies to gold (XAUUSD), currency pairs, indices
          and crypto. Gold is the primary instrument in these examples. The presenter applies the framework to other markets, but performance and execution conditions must be assessed separately for each instrument.
        </p>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          The method is approximately <strong className="text-white">95% SNR and 5% liquidity</strong>.
          The liquidity component is limited to session liquidity and previous-period extremes
          (previous day, week and month highs and lows). These are potential targets, not guaranteed destinations. No inducement concepts are used.
        </p>
        <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 text-xs leading-6 text-cyan-100">
          <strong>Core principle:</strong> the presenter looks for closing-price formations near swing highs and lows. This is a working hypothesis, not a guarantee that a level will hold or a reversal will occur.
        </div>
      </section>

      {/* 02 Timeframes */}
      <section id="timeframes" className={`${card} scroll-mt-6`}>
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">
          Chapter 02
        </div>
        <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">The five timeframes</h2>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          The core framework uses five timeframes. In the introductory lessons, lower timeframes
          (M1, M5, M15) are removed from the chart. Lower timeframes can be noisy: inside a
          single higher-timeframe candle there can be multiple countertrend breakouts that fail
          because price is still travelling from one higher-timeframe level to the next. The lower
          H4 and H1 are used for entries and refinement; the presenter focuses beginners on these five timeframes rather than M15/M30 trend lines.
        </p>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-emerald-700/50 bg-emerald-950/20 p-4">
            <h3 className="text-sm font-bold text-emerald-300">Direction — Monthly · Weekly · Daily</h3>
            <p className="mt-2 text-xs leading-6 text-slate-300">
              Direction is determined on the three highest timeframes. A daily bearish candle, for
              example, is a single candle travelling from a daily resistance to a daily support.
              Lower-timeframe bullish breakouts inside that candle are countertrend noise, not
              reversals. Storylines are read on these three timeframes only; see the direction model below.
            </p>
          </div>
          <div className="rounded-xl border border-cyan-700/50 bg-cyan-950/20 p-4">
            <h3 className="text-sm font-bold text-cyan-300">Confirmation &amp; entry — H4 · H1</h3>
            <p className="mt-2 text-xs leading-6 text-slate-300">
              Entries come from H4 and H1. These timeframes refine higher-timeframe zones and can provide confirmation. Setups may not occur on every day, and confirmation does not guarantee a reaction. H4 candle closes are important intraday decision points in this framework.
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm leading-7 text-slate-300">
          The five timeframes are the standard set available on MT4. In one volatile Part 4 replay he examines M30 as a discretionary refinement rather than a new direction timeframe. The core framework can be
          traded from a phone. Simplicity is deliberate: mastering five timeframes removes the need
          for a multi-monitor setup.
        </p>
      </section>

      {/* 03 Line chart */}
      <section id="line-chart" className={`${card} scroll-mt-6`}>
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">
          Chapter 03
        </div>
        <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">
          Closing prices &amp; the line chart
        </h2>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          SNR levels are closing prices, so the primary chart is the <strong className="text-white">line chart</strong> —
          which prints only closes. On a line chart, a bullish candle followed by a bearish candle
          prints a ∧ peak; a bearish candle followed by a bullish candle prints a ∨ trough. The
          formations are visible at a glance, and the magnet tool snaps the level line directly to
          the close.
        </p>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          If switching between line and candle charts is inconvenient, a moving average with length
          set to <strong className="text-white">1</strong> overlaid on the candle chart reproduces the
          line chart exactly. This is a practice aid: with time, the formations can be spotted
          directly on candles without the overlay.
        </p>
        <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs leading-6 text-amber-200">
          <strong>Common error:</strong> marking a level at a wick extreme or an opening price. A
          wick is not a close. The line chart prints only closes — if a mark does not sit on the
          line, it is not an SNR level.
        </div>
      </section>

      {/* 04 Key levels */}
      <section id="levels" className={`${card} scroll-mt-6`}>
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">
          Chapter 04
        </div>
        <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">Key levels — the units</h2>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          There are seven key-level units. Each is a closing price. The names are secondary — the
          logic is what matters: a peak close is resistance, a trough close is support, and a broken
          close flips polarity.
        </p>
        <div className="mt-5 space-y-4">
          {LEVELS.map((l) => (
            <article key={l.id} className="rounded-xl border border-slate-800 bg-[#090f17] p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">
                  Level {l.number}
                </span>
                <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-400">
                  {l.formation}
                </span>
              </div>
              <h3 className="mt-2 text-base font-bold text-white">{l.title}</h3>
              <p className="mt-2 text-sm leading-7 text-slate-300">{l.definition}</p>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                <div className="rounded-lg border border-slate-800 bg-[#0d141e] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">How to mark it</p>
                  <p className="mt-1 text-xs leading-6 text-slate-400">{l.mark}</p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0d141e] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Expected behaviour</p>
                  <p className="mt-1 text-xs leading-6 text-slate-400">{l.behaviour}</p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0d141e] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Caution</p>
                  <p className="mt-1 text-xs leading-6 text-slate-400">{l.caution}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 05 Refinement */}
      <section id="refinement" className={`${card} scroll-mt-6`}>
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">
          Chapter 05
        </div>
        <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">The refinement workflow</h2>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          A higher-timeframe level is context; a lower-timeframe level can refine the entry.
          A direct higher-timeframe entry can involve more drawdown. Refinement seeks greater
          precision, but does not guarantee it. Work through
          the steps in order — {done} of {REFINEMENT_STEPS.length} reviewed.
        </p>
        <div className="mt-5 space-y-3">
          {REFINEMENT_STEPS.map((s, i) => (
            <article key={s.title} className="flex gap-3 rounded-xl border border-slate-800 bg-[#090f17] p-4">
              <button
                type="button"
                role="checkbox"
                aria-checked={!!checked[i]}
                aria-label={`Mark step ${i + 1} reviewed: ${s.title}`}
                onClick={() => setChecked((v) => ({ ...v, [i]: !v[i] }))}
                className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded border ${
                  checked[i]
                    ? "border-emerald-400 bg-emerald-500 text-slate-950"
                    : "border-slate-600 text-transparent"
                }`}
              >
                <Check className="h-4 w-4" />
              </button>
              <div>
                <p className="font-mono text-xs text-cyan-400">{String(i + 1).padStart(2, "0")}</p>
                <h3 className="mt-1 text-sm font-bold text-white">{s.title}</h3>
                <p className="mt-1 text-xs leading-6 text-slate-400">{s.body}</p>
              </div>
            </article>
          ))}
        </div>
        <button
          onClick={() => setChecked({})}
          className="mt-4 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <RotateCcw className="h-4 w-4" /> Reset checklist
        </button>
        <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 text-xs leading-6 text-cyan-100">
          <strong>Refinement:</strong> assess lower-timeframe levels in the context of the higher-timeframe area. Part 2 allows for nearby levels and variable drawdown; the direction of a valid refinement is not a universal above/below rule.
        </div>
      </section>

      {/* 06 Risk */}
      <section id="risk" className={`${card} scroll-mt-6`}>
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">
          Chapter 06
        </div>
        <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">Risk management</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-[#090f17] p-4"><p className="text-xs uppercase tracking-wider text-slate-500">Stop placement</p><p className="mt-2 text-sm font-semibold text-white">Structure first, not a fixed pip rule</p><p className="mt-1 text-xs leading-6 text-slate-400">In Part 2 the narrator says stops depend on the setup and nearby zones. He describes roughly 20–30 pips in his examples, around 25 for higher-timeframe entries and 20 for some confirmation entries. These are not universal or guaranteed to contain drawdown.</p></div>
          <div className="rounded-xl border border-slate-800 bg-[#090f17] p-4"><p className="text-xs uppercase tracking-wider text-slate-500">Target &amp; R</p><p className="mt-2 text-sm font-semibold text-white">Plan against the next relevant level</p><p className="mt-1 text-xs leading-6 text-slate-400">He often discusses 100-pip moves and paying himself at that point. A 20-pip stop against a 100-pip target is 5R before costs; 30 against 100 is about 3.33R, not 4R. Neither target nor outcome is assured.</p></div>
          <div className="rounded-xl border border-slate-800 bg-[#090f17] p-4"><p className="text-xs uppercase tracking-wider text-slate-500">Capital at risk</p><p className="mt-2 text-sm font-semibold text-white">Size to a defined monetary loss</p><p className="mt-1 text-xs leading-6 text-slate-400">Confirm instrument pip size, contract value and broker specifications. Account for spreads, commissions, slippage and gaps; a stop is not a guarantee. Use demo while learning and obey account drawdown rules.</p></div>
        </div>
        <p className="mt-4 text-sm leading-7 text-slate-300">The presenter distinguishes direct higher-timeframe entries from confirmation entries, and says he uses the latter for prop-firm accounts. Those categories are his preferences, not a guarantee of low drawdown or profitability. He advises waiting out unclear consolidation and sometimes takes no trade.</p>
        <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 text-xs leading-6 text-cyan-100"><strong>Part 4 risk example, not a recommendation:</strong> He describes dividing a 0.30% high-risk budget equally among three direct entries (approximately 0.10% planned loss each); two reportedly stopped, while the third was still open. Aggregate risk must include every open and pending position, correlation, spread and slippage. He also models 1% risk on confirmation examples and 0.5% in a volatile discretionary example; those are his choices, not suitable defaults. He personally stops after three consecutive losses. Use limits appropriate to your own account and prop-firm rules; never trade to recover a loss.</div>
        <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs leading-6 text-amber-200"><strong>Part 5 · Stops and breakeven:</strong> The presenter suggests example pip ranges for some FX pairs but admits he does not know NASDAQ or crypto contract values; those numbers are not universal stop rules. Establish the invalidation and volatility buffer first, check tick size, contract multiplier and account currency, then calculate position size from permitted monetary loss. A tighter stop does not by itself reduce money at risk if position size is increased. A wider stop at unchanged size increases risk. He sometimes moves to breakeven or takes partials; both can reduce exposure but may exit before the intended move. Breakeven after fees and slippage is not necessarily zero.</div>
        <p className="mt-3 text-xs leading-6 text-slate-400">A 20-pip risk and 100-pip reward is 5R before costs. A fully filled 5R win equals approximately 5% of starting equity only if the position actually risks 1% of that equity; a 0.5% risk would be approximately 2.5%. His retrospective weekly return calculations assume particular fills and risk sizes and are not a reliable performance forecast. Confirmation entries can also stop out.</p>
      </section>

      {/* 07 Data */}
      <section id="data" className={`${card} scroll-mt-6`}>
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">
          Chapter 07
        </div>
        <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">Data &amp; broker notes</h2>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          Because levels are closing prices, the data feed matters. Different brokers close H4
          candles at different times — some at 1–5–9–13–17–21, others at 2–6–10–14–18–22 — which
          changes the closes and therefore the levels. For gold, the feed closest to MT4 is used for
          analysis. For MT4 execution, IC Markets and RoboForex are used. For forex pairs, OANDA is
          accurate; for gold it is not, because its H4 candles differ from MT4.
        </p>
        <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs leading-6 text-amber-200">
          <strong>Rule:</strong> always mark levels on closing prices from a feed consistent with
          your execution broker. If the analysis feed and the execution feed close candles
          differently, the levels will not match.
        </div>
      </section>

      {/* 08 Liquidity */}
      <section id="liquidity" className={`${card} scroll-mt-6`}>
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">
          Chapter 08
        </div>
        <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">The liquidity component</h2>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          The framework is approximately 95% SNR and 5% liquidity. The liquidity component is
          deliberately narrow: session liquidity, the previous day high and low, the previous week
          high and low, and the previous month high and low. These are the only liquidity references
          used. Inducement concepts are not used. Liquidity sits above or below key levels as
          context for potential targets and reactions, not a promise price will reach or reverse at them. Part 5 discusses an Asian-high sweep near a resistance and equal highs/lows as potential liquidity. A slow session does not establish that a news event is scheduled; verify an economic calendar and consider spread and gap risk.
        </p>
      </section>

      <PartTwoLessons />
      <PartThreeLessons />

      {/* Shared worked-example and backtest library */}
      <section id="examples" className={`${card} scroll-mt-6`}>
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">
          Examples · Parts 1–5
        </div>
        <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">Worked examples &amp; video backtests</h2>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          Each example below recreates a chart scenario step by step. Read the steps in order, then
          check the chart. Part 2–5 examples link to their source segments and are appended to the same library. Candles are simplified, synthetic reconstructions informed by the video frames and narration, not recovered historical OHLC or verified trades. Do not infer exact fills or stops from them.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          {EXAMPLES.map((ex, i) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => setActiveExample(i)}
              aria-pressed={activeExample === i}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                activeExample === i
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200"
              }`}
            >
              {ex.title.split(" — ")[0]}
            </button>
          ))}
          {PART_TWO_EXAMPLES.map((ex, i) => (
            <button key={ex.title} type="button" onClick={() => setActiveExample(EXAMPLES.length + i)} aria-pressed={activeExample === EXAMPLES.length + i} className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${activeExample === EXAMPLES.length + i ? "border-cyan-500 bg-cyan-500/15 text-cyan-300" : "border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200"}`}>Part 2 · {i + 1}</button>
          ))}
          {PART_THREE_EXAMPLES.map((ex, i) => (
            <button key={ex.title} type="button" onClick={() => setActiveExample(EXAMPLES.length + PART_TWO_EXAMPLES.length + i)} aria-pressed={activeExample === EXAMPLES.length + PART_TWO_EXAMPLES.length + i} className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${activeExample === EXAMPLES.length + PART_TWO_EXAMPLES.length + i ? "border-amber-500 bg-amber-500/15 text-amber-300" : "border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200"}`}>Part 3 · {i + 1}</button>
          ))}
          {PART_FOUR_EXAMPLES.map((ex, i) => (
            <button key={ex.title} type="button" title={ex.title} aria-label={`Part 4 example ${i + 1}: ${ex.title}`} onClick={() => setActiveExample(EXAMPLES.length + PART_TWO_EXAMPLES.length + PART_THREE_EXAMPLES.length + i)} aria-pressed={activeExample === EXAMPLES.length + PART_TWO_EXAMPLES.length + PART_THREE_EXAMPLES.length + i} className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${activeExample === EXAMPLES.length + PART_TWO_EXAMPLES.length + PART_THREE_EXAMPLES.length + i ? "border-violet-500 bg-violet-500/15 text-violet-300" : "border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200"}`}>Part 4 · {i + 1}</button>
          ))}
          {PART_FIVE_EXAMPLES.map((ex, i) => (
            <button key={ex.title} type="button" title={ex.title} aria-label={`Part 5 example ${i + 1}: ${ex.title}`} onClick={() => setActiveExample(EXAMPLES.length + PART_TWO_EXAMPLES.length + PART_THREE_EXAMPLES.length + PART_FOUR_EXAMPLES.length + i)} aria-pressed={activeExample === EXAMPLES.length + PART_TWO_EXAMPLES.length + PART_THREE_EXAMPLES.length + PART_FOUR_EXAMPLES.length + i} className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${activeExample === EXAMPLES.length + PART_TWO_EXAMPLES.length + PART_THREE_EXAMPLES.length + PART_FOUR_EXAMPLES.length + i ? "border-fuchsia-500 bg-fuchsia-500/15 text-fuchsia-300" : "border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200"}`}>Part 5 · {i + 1}</button>
          ))}
        </div>

        {activeExample < EXAMPLES.length ? <article key={example.id} className="mt-5 rounded-xl border border-slate-800 bg-[#090f17] p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-white">{example.title}</h3>
            <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-400">
              {example.timeframe}
            </span>
          </div>
          <ol className="mt-4 space-y-3">
            {example.steps.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 font-mono text-[11px] font-bold text-emerald-300">
                  {i + 1}
                </span>
                <p className="text-sm leading-7 text-slate-300">{step}</p>
              </li>
            ))}
          </ol>
          <figure className="mt-5">
            <SnrChart kind={example.kind} />
            <figcaption className="mt-3 text-xs leading-6 text-slate-400">
              <strong className="text-slate-300">Outcome: </strong>
              {example.outcome}
            </figcaption>
          </figure>
        </article> : activeExample < EXAMPLES.length + PART_TWO_EXAMPLES.length ? <PartTwoExample index={activeExample - EXAMPLES.length} /> : activeExample < EXAMPLES.length + PART_TWO_EXAMPLES.length + PART_THREE_EXAMPLES.length ? <PartThreeExample index={activeExample - EXAMPLES.length - PART_TWO_EXAMPLES.length} /> : activeExample < EXAMPLES.length + PART_TWO_EXAMPLES.length + PART_THREE_EXAMPLES.length + PART_FOUR_EXAMPLES.length ? <PartFourExample index={activeExample - EXAMPLES.length - PART_TWO_EXAMPLES.length - PART_THREE_EXAMPLES.length} /> : <PartFiveExample index={activeExample - EXAMPLES.length - PART_TWO_EXAMPLES.length - PART_THREE_EXAMPLES.length - PART_FOUR_EXAMPLES.length} />}
      </section>

      {/* 11 Practice */}
      <section id="practice" className={`${card} scroll-mt-6`}>
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">
          Chapter 15
        </div>
        <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">Practice protocol</h2>
        <p className="mt-3 text-sm leading-7 text-slate-300">
          The basics are only useful once they can be seen instantly on any chart. Before moving to
          the next chapter, complete the following drill on your own charts:
        </p>
        <ol className="mt-4 space-y-3">
          {[
            "Switch to the line chart (or the MA-1 overlay) on the weekly timeframe.",
            "Mark 50 ∧ resistances and 50 ∨ supports. For each, note whether price tapped, bounced or broke the close.",
            "Mark 50 open-close levels. For each, note the direction of the two candles and the reaction at their junction.",
            "Mark 50 RBS and SBR flips. For each, confirm the break was a close beyond the level, then note the retest reaction.",
            "Record whether a level has been tested before. The presenter still considers previously used levels; freshness alone does not decide validity.",
            "At each monthly, weekly and daily close, record the rejection, one-timeframe-lower structure break, date and confirmed or provisional storyline. Do not use an unfinished higher-timeframe candle as a completed close.",
            "Map the next lower-timeframe obstacle and first realistic target. Record whether a proposed entry is aligned or counter to the daily and weekly storylines.",
            "On H1, mark session reference times for the historical date and identify the key level before seeking a meaningful H4/H1 trend line.",
            "For each confirmation, record the H4 rejection close, the H1 break within that H4 candle, and the order expiry at the end of the next H4 candle; record delayed or unfilled signals as no-trades.",
            "Prepare a scenario before each H4 close; after it closes, check the confirmation, mark the H4 area then any H1 refinement, stop, target and size. Do not assume a near-miss filled without bid/ask order evidence.",
            "First study historical examples; then use replay with future candles hidden. Record every setup, including misses, stop-outs, costs and no-trades, before evaluating performance.",
          ].map((step, i) => (
            <li key={i} className="flex gap-3 rounded-xl border border-slate-800 bg-[#090f17] p-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 font-mono text-xs font-bold text-emerald-300">
                {i + 1}
              </span>
              <p className="text-sm leading-7 text-slate-300">{step}</p>
            </li>
          ))}
        </ol>
        <div className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs leading-6 text-amber-200"><strong>Part 5 replay audit:</strong> The presenter’s roughly 17% weekly calculation is an illustrative, selected replay, not an independently verified return. It includes a near-miss he assumes filled via spread, variable risk and partials, breakevens, one stop-out and unfilled orders. Do not sum full-position targets and partial percentages without the actual remaining position size; include each planned order and expiry, fill side, spread, costs and any unexecuted opportunity. Hiding future candles and documenting decisions before advancing reduces hindsight bias, but one replay cannot establish an edge.</div>
        <div className="mt-5 flex gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 text-xs leading-6 text-cyan-100">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <p>
            This chapter is educational, not financial advice. No key level guarantees a reaction,
            profit or limited loss; stops can slip, and market conditions change. Backtest the
            framework across a meaningful sample before trading it live.
          </p>
        </div>
      </section>

      {/* References */}
      <section className={card}>
        <h2 className="text-lg font-bold text-white">References &amp; further reading</h2>
        <p className="mt-2 text-xs leading-6 text-slate-400">
          The examples above are original illustrations. The following references explain the
          underlying tools and terminology; conventions can differ between sources.
        </p>
        <ul className="mt-4 space-y-3">
          {[
            ["MR.R · Alchemist SNR Part 1", "https://www.youtube.com/watch?v=Bwktah4s79k"],
            ["MR.R · Alchemist SNR Part 2", "https://www.youtube.com/watch?v=lqlkspVKt7s"],
            ["MR.R · Alchemist SNR Part 3", "https://www.youtube.com/watch?v=CH9iW5caHHk"],
            ["MR.R · Alchemist SNR Part 4", "https://www.youtube.com/watch?v=QbyhRLF53RI"],
            ["MR.R · Alchemist SNR Part 5", "https://www.youtube.com/watch?v=XvXWWv3gD8k"],
          ].map(([title, url]) => (
            <li key={url}>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300 hover:text-white"
              >
                {title}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* Footer nav */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a
          href="/admin/strategy/range-to-trigger"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:border-slate-500"
        >
          <ArrowRight className="h-3.5 w-3.5 rotate-180" /> Previous strategy
        </a>
        <a
          href="/admin/journal"
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-2.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/10"
        >
          <Crosshair className="h-3.5 w-3.5" /> Log an SNR backtest in the journal
        </a>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-slate-800 bg-[#090f17] p-4 text-xs leading-6 text-slate-500">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Parts 1–5 cover levels, trend-line confluence, storylines, obstacles and the H4/H1 confirmation demonstration, including the next-candle expiry. Detailed decision-point filtering and the full entry taxonomy remain for later lessons.
        </p>
      </div>
    </div>
  );
}
