"use client";

import { useEffect, useRef, useState } from "react";
import {
  createJournalEntry,
  normalizeSymbol,
  type JournalEntry,
  updateJournalEntry,
} from "@/lib/journal";

export interface Mt5AccountInfo {
  id: string;
  server: string;
  currency: string;
  balance: number;
  equity: number;
  tradeMode: "real" | "demo";
  leverage: number;
  updatedAt?: number;
}

export interface Mt5Position {
  positionId: string;
  symbol: string;
  side: "buy" | "sell";
  volume: number;
  openPrice: number;
  currentPrice: number;
  sl: number | null;
  tp: number | null;
  profit: number;
  openTimeUtc: number;
}

export interface Mt5Deal {
  positionId: string;
  symbol: string;
  side: "buy" | "sell";
  volume: number;
  openPrice: number;
  closePrice: number;
  profit: number;
  openTimeUtc: number;
  closeTimeUtc: number;
}

export interface Mt5OpenSymbol {
  symbol: string;
  bid: number | null;
  ask: number | null;
  digits: number;
  tickSize: number;
  tickValue: number;
  contractSize: number;
}

export interface Mt5JournalState {
  enabled: boolean;
  connected: boolean;
  account: Mt5AccountInfo | null;
  positions: Mt5Position[];
  deals: Mt5Deal[];
  openSymbols: Mt5OpenSymbol[];
  syncedCount: number;
}

/** Compute exact USD risk/reward/P&L from MT5 tickSize & tickValue without spread. */
export function computeMt5SymbolMetrics(
  spec: Mt5OpenSymbol,
  input: {
    tradeType: "buy" | "sell";
    lotSize: number;
    openingPrice: number;
    closingPrice: number | null;
    stopLoss: number | null;
    takeProfit: number | null;
    leverage: number;
  }
) {
  const lots = input.lotSize > 0 ? input.lotSize : 0;
  const open = input.openingPrice > 0 ? input.openingPrice : 0;
  const lev = input.leverage > 0 ? input.leverage : 100;
  const perPoint = spec.tickSize > 0 && spec.tickValue > 0 ? spec.tickValue / spec.tickSize : 0;
  const contractUnits = spec.contractSize > 0 ? spec.contractSize : 1;
  const notionalUsd = lots * contractUnits * open;
  const usedMarginUsd = notionalUsd > 0 ? notionalUsd / lev : 0;

  const plannedRiskUsd =
    perPoint > 0 && lots > 0 && open > 0 && input.stopLoss !== null && input.stopLoss > 0
      ? Math.abs(open - input.stopLoss) * perPoint * lots
      : null;

  const plannedRewardUsd =
    perPoint > 0 && lots > 0 && open > 0 && input.takeProfit !== null && input.takeProfit > 0
      ? Math.abs(input.takeProfit - open) * perPoint * lots
      : null;

  const plannedRR =
    plannedRiskUsd !== null && plannedRiskUsd > 0 && plannedRewardUsd !== null
      ? plannedRewardUsd / plannedRiskUsd
      : null;

  let realizedPnlUsd: number | null = null;
  if (perPoint > 0 && lots > 0 && open > 0 && input.closingPrice !== null && input.closingPrice > 0) {
    const diff = input.tradeType === "buy" ? input.closingPrice - open : open - input.closingPrice;
    realizedPnlUsd = diff * perPoint * lots;
  }

  return {
    contractLabel: `MT5 ${spec.symbol} · $${spec.tickValue.toFixed(2)}/tick`,
    notionalUsd,
    usedMarginUsd,
    plannedRiskUsd,
    plannedRewardUsd,
    plannedRR,
    realizedPnlUsd,
  };
}

function findEntryByPositionId(entries: JournalEntry[], positionId: string): JournalEntry | undefined {
  const tag = `[MT5 #${positionId}]`;
  return entries.find((e) => e.notes?.includes(tag));
}

export function useMt5JournalSync(
  entries: JournalEntry[],
  loading: boolean,
  onSynced: () => Promise<void>
): Mt5JournalState {
  const [state, setState] = useState<Mt5JournalState>({
    enabled: false,
    connected: false,
    account: null,
    positions: [],
    deals: [],
    openSymbols: [],
    syncedCount: 0,
  });
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const loadingRef = useRef(loading);
  loadingRef.current = loading;
  const syncingRef = useRef(false);
  const onSyncedRef = useRef(onSynced);
  onSyncedRef.current = onSynced;
  const disabledRef = useRef(false);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      if (disabledRef.current || syncingRef.current) return;
      try {
        const res = await fetch("/api/local-mt5-journal", {
          cache: "no-store",
          headers: { "x-mp-monitor": "same-origin" },
        });
        if (!res.ok) {
          if (res.status === 404 || res.status === 403) disabledRef.current = true;
          return;
        }
        const data = await res.json();
        if (!active) return;

        const positions: Mt5Position[] = Array.isArray(data.positions) ? data.positions : [];
        const deals: Mt5Deal[] = Array.isArray(data.deals) ? data.deals : [];
        const openSymbols: Mt5OpenSymbol[] = Array.isArray(data.openSymbols) ? data.openSymbols : [];
        const account: Mt5AccountInfo | null = data.account || null;

        let changed = false;
        if (data.connected && account && !loadingRef.current) {
          syncingRef.current = true;
          try {
            const currentEntries = entriesRef.current;
            const dealtIds = new Set(deals.map((d) => d.positionId));

            // 1. Sync open positions (skip if already closed in deals)
            for (const pos of positions) {
              if (!pos.positionId || dealtIds.has(pos.positionId)) continue;
              if (findEntryByPositionId(currentEntries, pos.positionId)) continue;
              await createJournalEntry({
                accountType: "real",
                symbol: normalizeSymbol(pos.symbol),
                tradeType: pos.side,
                lotSize: pos.volume,
                openingPrice: pos.openPrice,
                closingPrice: null,
                stopLoss: pos.sl,
                takeProfit: pos.tp,
                leverage: account.leverage || 100,
                tradedAt: new Date((pos.openTimeUtc || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
                notes: `[MT5 #${pos.positionId}] Auto-synced live position`,
              });
              changed = true;
            }

            // 2. Sync closed deals (update open entry or create closed entry)
            for (const deal of deals) {
              if (!deal.positionId) continue;
              const existing = findEntryByPositionId(currentEntries, deal.positionId);
              const pnlText = `MT5 P&L: ${deal.profit >= 0 ? "+" : ""}${deal.profit.toFixed(2)} ${account.currency}`;
              if (existing) {
                if (existing.closingPrice === null) {
                  await updateJournalEntry(existing.id, {
                    accountType: "real",
                    symbol: existing.symbol,
                    tradeType: deal.side,
                    lotSize: deal.volume,
                    openingPrice: deal.openPrice,
                    closingPrice: deal.closePrice,
                    stopLoss: existing.stopLoss ?? null,
                    takeProfit: existing.takeProfit ?? null,
                    leverage: existing.leverage || account.leverage || 100,
                    tradedAt: existing.tradedAt,
                    notes: `[MT5 #${deal.positionId}] Auto-synced closed trade (${pnlText})`,
                  });
                  changed = true;
                }
              } else {
                await createJournalEntry({
                  accountType: "real",
                  symbol: normalizeSymbol(deal.symbol),
                  tradeType: deal.side,
                  lotSize: deal.volume,
                  openingPrice: deal.openPrice,
                  closingPrice: deal.closePrice,
                  stopLoss: null,
                  takeProfit: null,
                  leverage: account.leverage || 100,
                  tradedAt: new Date((deal.openTimeUtc || deal.closeTimeUtc || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
                  notes: `[MT5 #${deal.positionId}] Auto-synced closed trade (${pnlText})`,
                });
                changed = true;
              }
            }
          } finally {
            syncingRef.current = false;
          }
        }

        if (changed && active) {
          await onSyncedRef.current();
        }

        if (active) {
          const syncedCount = entriesRef.current.filter(
            (e) => e.accountType === "real" && e.notes?.includes("[MT5 #")
          ).length;
          setState({
            enabled: !!data.enabled,
            connected: !!data.connected,
            account,
            positions,
            deals,
            openSymbols,
            syncedCount,
          });
        }
      } catch {
        // Silently ignore when not on local monitoring server
      }
    };

    void poll();
    const timer = setInterval(() => void poll(), 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return state;
}
