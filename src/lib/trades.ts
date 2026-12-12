import tradesFile from '@/data/trades.json';

export type Trade = {
  id: string;
  name: string;
  category: string;
  /** Nearest UK SIC 2007 code, where one clearly applies. */
  sicCode: string | null;
  keywords?: string[];
};

export const TRADES: Trade[] = tradesFile.trades;

export const OTHER_TRADE = 'Other';

/** Categories in the order they first appear in trades.json. */
export const TRADE_CATEGORIES: string[] = [...new Set(TRADES.map((t) => t.category))];

export function findTrade(name: string | null | undefined): Trade | undefined {
  if (!name) return undefined;
  const lower = name.trim().toLowerCase();
  return TRADES.find((t) => t.name.toLowerCase() === lower);
}

/** Trades matching a search, by name, category or keyword. */
export function searchTrades(query: string): Trade[] {
  const q = query.trim().toLowerCase();
  if (!q) return TRADES;
  return TRADES.filter(
    (t) =>
      t.name.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.keywords?.some((k) => k.includes(q))
  );
}
