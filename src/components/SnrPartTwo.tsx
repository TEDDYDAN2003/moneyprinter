import React from "react";
import { SnrTrendLineChart, type TrendScene } from "@/components/SnrTrendLineChart";

const card = "rounded-2xl border border-slate-800 bg-[#0d141e] p-5 sm:p-7 scroll-mt-6";

type Study = { title: string; scene: TrendScene; time: number; context: string; steps: string[]; outcome: string; limits: string };
export const PART_TWO_EXAMPLES: Study[] = [
  {
    title: "Part 2 · Weekly SBR and H4 left shoulder", scene: "sell", time: 60,
    context: "XAUUSD · weekly → H4 · same-day sell reviewed at the start of the lesson",
    steps: [
      "Start with the weekly SBR: an earlier support has been broken and is now a potential resistance. The presenter still considers this level although it has already been touched.",
      "Move to H4 and identify the left-shoulder resistance in the same higher-timeframe area; this is the refinement, not an independent directional forecast.",
      "On the closing-price chart, check for a trend line converging with that H4 level. The weekly context was bearish, but the storyline framework is developed in Part 3.",
      "Review the subsequent rejection and decline. Treat the convergence as confluence with the level, not as proof that a short must succeed."
    ],
    outcome: "The narrator points to the day's decline from the weekly/H4 area; he does not establish exact executed entry, stop or target prices in this explanation.",
    limits: "The illustration shows the broad sequence, not the video's exact candles or a verified execution."
  },
  {
    title: "Part 2 · Daily open-close and H4 trend-line buy", scene: "buy", time: 136,
    context: "XAUUSD · daily → H1/H4 · counter-move in a bearish weekly context",
    steps: [
      "Mark the daily open-close level previously used as resistance, then examine the H1 open-close / left-shoulder levels in the same area.",
      "Check the H4 line-chart trend line for confluence with that area around the New York trading window. The presenter describes the touch at 6:30 p.m. Sri Lanka time.",
      "He says the actual buy was based on a later-taught confirmation: H4 rejection followed by an H1 break of an open-close level and structure. Do not substitute a trend-line touch as the full confirmation rule.",
      "He points to a rejection, a close above the line and a later retest as a possible re-entry. Evaluate the H4 line on the H4 chart rather than treating every H1 excursion as an H4 break."
    ],
    outcome: "The presenter describes a 120-pip move; his pip convention, fill prices, stop, costs and realised result are not established here.",
    limits: "This is his narrated chart review, not a verified trade record. His claimed confirmation success rate is not independently supported."
  },
  {
    title: "Part 2 · Origin line and New York SBR sell", scene: "sell", time: 755,
    context: "XAUUSD · H4 open-close refined on H1 · New York open",
    steps: [
      "Begin at the H4 open-close above the liquidity. On H1 the presenter identifies an SBR / resistance refinement in that area.",
      "Draw the descending H1 line from the origin of the bearish move through another meaningful close; do not draw a line merely because any two points can be connected.",
      "Mark the New York session reference and observe the approach. The line and horizontal level need only be reasonably close; he does not require perfect overlap.",
      "At the New York open, price reaches the area and declines. The horizontal key level remains primary."
    ],
    outcome: "The replay shows a sell reaction and decline. The segment does not establish a verified entry, stop, target or realised R multiple.",
    limits: "The alignment shown is a conceptual redrawing of the presenter’s chart, not its exact price path."
  },
  {
    title: "Part 2 · Friday resistance and two-line intersection", scene: "eq", time: 2812,
    context: "XAUUSD · H4 resistance, H1/H4 lines · London kill-zone review",
    steps: [
      "The narrator initially expected London to sweep into resistance, but Asia broke and formed a new resistance. He says he did not select that level or draw the H4 line immediately.",
      "As price approached, a swing high fed liquidity into the area. He checked the H4 resistance and then inspected H4 and H1 trend lines for overlap at the session time.",
      "Two lines converge near the key level. He calls their intersection an ‘EQ point’, while noting that the label is not important and later saying that two lines are not automatically double confluence.",
      "At about 11:30 a.m. Sri Lanka time the area is tested and price drops. The decision is explained by resistance, liquidity, lines and timing together."
    ],
    outcome: "He points to a roughly 100-pip decline. Exact executed prices and costs are not documented in this segment.",
    limits: "The source is a retrospective, selected example, not evidence of a reliable win rate."
  },
  {
    title: "Part 2 · Weekly open-close flip and retest", scene: "buy", time: 3180,
    context: "XAUUSD · weekly → H4 · break-and-retest confluence",
    steps: [
      "Identify the weekly open-close resistance that has been broken; the narrator treats it as possible support and looks for a refinement.",
      "He explains that he drew the line only as price approached, rather than assuming in advance where price must go.",
      "After price taps the weekly area and breaks structure, review the nearby support and break-and-retest trend line.",
      "Price tests the area and moves higher. Separate his narrated retrospective analysis from a reproducible, precommitted entry rule."
    ],
    outcome: "A bullish reaction is shown; numerical entry, stop and target are not specified.",
    limits: "Later price movement is visible in the demonstration, so the apparent setup is susceptible to hindsight bias."
  },
  {
    title: "Part 2 · Drawdown and stopped-out retest", scene: "failure", time: 3365,
    context: "XAUUSD · retrospective trend-line retest · risk counterexample",
    steps: [
      "The presenter shows a line that breaks and then acts as potential support on a return.",
      "He also notes that a trader could have been stopped out on the retest because of the drawdown.",
      "Record the adverse move and stop outcome even if price later recovers. A later move in the expected direction does not erase an earlier stopped-out trade."
    ],
    outcome: "He explicitly mentions a stop-out due to drawdown; precise stop placement and trade execution are not given.",
    limits: "This diagram is conceptual and the result is the narrator's observation, not an independently reconstructed fill."
  },
];

export function PartTwoExample({ index }: { index: number }) {
  const e = PART_TWO_EXAMPLES[index];
  return <article className="mt-5 rounded-xl border border-slate-800 bg-[#090f17] p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-bold text-white">{e.title}</h3><a className="text-xs font-semibold text-cyan-300 hover:text-white" href={`https://www.youtube.com/watch?v=lqlkspVKt7s&t=${e.time}s`} target="_blank" rel="noopener noreferrer">Watch source segment ↗</a></div>
    <p className="mt-2 text-xs text-slate-400">{e.context}</p>
    <ol className="mt-4 space-y-3">{e.steps.map((s, i) => <li key={i} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 font-mono text-xs text-emerald-300">{i + 1}</span><p className="text-sm leading-7 text-slate-300">{s}</p></li>)}</ol>
    <figure className="mt-5"><SnrTrendLineChart scene={e.scene} /><figcaption className="mt-3 text-xs leading-6 text-slate-400"><strong className="text-slate-200">Reported observation: </strong>{e.outcome}<br /><strong className="text-slate-200">Evidence: </strong>{e.limits}</figcaption></figure>
  </article>;
}

export function PartTwoLessons() {
  return <>
    <section id="trend-lines" className={card}>
      <p className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">Part 2 · Confluence</p>
      <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">Trend lines: subordinate to the key level</h2>
      <p className="mt-3 text-sm leading-7 text-slate-300">The hierarchy is higher-timeframe context → key level → refinement → timing → trend-line confluence. Mark the level first; do not manufacture a level to justify a line. Trend lines are secondary, and a good key level is not automatically invalid because no line is present. Part 3 adds the storyline direction framework; detailed decision-point rules are deferred.</p>
      <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 text-sm leading-7 text-slate-300"><strong className="text-cyan-200">Part 5 · Project a weekly line:</strong> choose the future weekly candle/time under consideration, estimate where the existing weekly trend line intersects that time, and draw a horizontal guide at the intersection. Check for nearby daily and H4 levels in the same area. The horizontal guide is only a snapshot: a sloping line’s price changes as time passes. This projection is discretionary, feed-sensitive confluence—not a separate level that guarantees a reversal. <a href="https://www.youtube.com/watch?v=XvXWWv3gD8k&t=2070s" target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">See the weekly example ↗</a></div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">{[
        ["Continuation", "Connect meaningful closing-price swings supporting the established move. In a rising trend look beneath price; in a falling trend look above it. Repeatedly respected lines are useful to the presenter; a third touch alone is not a complete entry rule."],
        ["Break and retest", "A line previously respected as support may become resistance after a break, or resistance may become support. The presenter favours this polarity flip when it aligns with a key level."],
        ["Reversal line", "At a higher-timeframe level with liquidity developing nearby, a line drawn into the area may add context. The presenter finds these easy to overdraw and says beginners can leave them out."],
        ["Break of a reversal line", "The presenter shows this less-preferred alternative after a powerful momentum move when the preferred lines are absent. Its drawing rules and entry model are not fully formalised in this lesson."]
      ].map(([title, body]) => <div key={title} className="rounded-xl border border-slate-800 bg-[#090f17] p-4"><h3 className="text-sm font-bold text-cyan-300">{title}</h3><p className="mt-2 text-xs leading-6 text-slate-300">{body}</p></div>)}</div>
      <p className="mt-4 text-sm leading-7 text-slate-300">Use the line chart and snap anchors to closes. Begin with H4 and H1 for intraday study; higher-timeframe lines can also matter, but are harder to apply. Prefer lines from the origin of a move and lines already respected, not arbitrary two-point connections. The ray tool is an anchoring convenience, not a separate signal. A near overlap is acceptable in his examples; avoid forcing a line to fit. Multiple lines crossing do not automatically increase probability.</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-2"><figure><SnrTrendLineChart scene="buy" /><figcaption className="mt-2 text-xs text-slate-400">Continuation: the rising line approaches a support area.</figcaption></figure><figure><SnrTrendLineChart scene="flip" /><figcaption className="mt-2 text-xs text-slate-400">Break and retest: prior rising support is retested from below.</figcaption></figure></div>
      <p className="mt-3 text-xs leading-6 text-slate-500">Diagrams are schematic and illustrate geometry, not the narrator's exact historical OHLC data or tradable signals.</p>
    </section>
    <section id="timing" className={card}>
      <p className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-emerald-400">Part 2 · Session context</p>
      <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">Timing and session liquidity</h2>
      <p className="mt-3 text-sm leading-7 text-slate-300">The presenter watches London and New York around his preferred session windows, and usually does not trade Asia. He looks for price to approach a pre-existing level and line around those times, sometimes after a sweep of the Asian high or low. This is a contextual hypothesis, not a rule that a sweep or reversal must occur. He also trades outside those windows.</p>
      <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-xs text-slate-300"><thead className="text-slate-400"><tr><th className="p-2">Presenter’s label</th><th className="p-2">June example · Sri Lanka (UTC+5:30)</th><th className="p-2">Same instant · Nairobi (UTC+3)</th></tr></thead><tbody>{[["London kill zone", "11:30 a.m.", "9:00 a.m."],["London session", "12:30 p.m.", "10:00 a.m."],["New York kill zone", "4:30 p.m.", "2:00 p.m."],["New York session", "5:30 p.m.", "3:00 p.m."]].map(r => <tr key={r[0]} className="border-t border-slate-800">{r.map(c => <td key={c} className="p-2">{c}</td>)}</tr>)}</tbody></table></div>
      <p className="mt-3 text-xs leading-6 text-amber-200">These are the presenter’s labels and June observations, not universal exchange opening hours. London and New York daylight-saving changes do not always occur on the same date; check each historical date and the actual market calendar before converting. The video separately mentions one-hour-later examples in another season.</p>
    </section>
  </>;
}
