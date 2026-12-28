import { dayMs } from "../market/worldV2";
import { titleManuscript } from "./serials";

import { marketSlot, rivalReleases, type Rival } from "./readerMarket";
import {
  launch,
  periods,
  sales,
  rivalSales,
  type Title,
  type Press,
} from "./press";

export type ChartRow = {
  id: string;
  title: string;
  publisher: string;
  genre: number;
  paper: number;
  digital: number;
  score?: number;
  own?: Title;
  rival?: Rival;
  at: number;
};
export type Format = "综合" | "纸书" | "电子版";
export const units = (r: ChartRow, format: Format) =>
  format === "纸书"
    ? r.paper
    : format === "电子版"
      ? r.digital
      : r.paper + r.digital;
// Count sales by report time, not by the day a player returned to the shelf.
// Omit future periods after a clock rollback, including their reviews.
export function chartRows(press: Press, now: number, days: 1 | 7) {
  const start = now - days * dayMs,
    rows: ChartRow[] = [];
  function include(
    entry: Omit<ChartRow, "paper" | "digital" | "score">,
    history: ReturnType<typeof sales>["history"],
  ) {
    let paper = 0,
      digital = 0,
      score;
    for (const h of history) {
      if (h.at > now) break;
      score = h.market?.rating;
      if (h.at <= start) continue;
      paper += h.paper;
      digital += h.digital;
    }
    if (paper + digital) rows.push({ ...entry, paper, digital, score });
  }
  for (const b of press.books) {
    if (!b.edition?.through) continue;
    const at = launch(b.edition);
    if (at > now || at + ((periods - 1) * dayMs) / 4 <= start) continue;
    const m = titleManuscript(b);
    include(
      {
        at,
        id: b.id,
        title: m.title,
        publisher: press.name,
        genre: m.genre,
        own: b,
      },
      sales(b).history,
    );
  }
  for (const r of rivalReleases(
    marketSlot(start) - (periods - 1) + 1,
    marketSlot(now),
  )) {
    include(
      {
        at: r.at,
        id: r.id,
        title: r.title,
        publisher: r.house,
        genre: r.genre,
        rival: r,
      },
      rivalSales(r, now).history,
    );
  }
  return rows;
}
export function ranked(rows: ChartRow[], format: Format, genre = -1) {
  return rows
    .filter((r) => (genre === -1 || r.genre === genre) && units(r, format) > 0)
    .sort(
      (a, b) =>
        units(b, format) - units(a, format) ||
        a.at - b.at ||
        (a.id < b.id ? -1 : a.id === b.id ? 0 : 1),
    );
}
