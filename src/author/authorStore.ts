import {
  creditWriting,
  unreadBadges,
  grantAchievements,
  newAuthor,
  updateAuthor,
  settleTown,
  updateTown,
  validAuthor,
  type Author,
  type AuthorAction,
  type AuthorView,
  type WritingCredit,
} from "./author";
import { localDay } from "../editor/counts";
import { emptyShelfFacts } from "./achievements";
import { TownError } from "../market/town";
import { RoomError } from "../leisure/room";
import { FishingError } from "../leisure/fishing";
import type { SerialSource } from "../publishing/serials";
import {
  validDiscussion,
  type Discussion,
  type FanRef,
  type WriterReply,
} from "../publishing/fanClub";
export function authorStore(
  load: () => unknown,
  save: (a: Author) => void,
  source?: SerialSource,
) {
  let data: Author | undefined,
    pending = false;
  try {
    const raw = load();
    if (raw === undefined) data = newAuthor();
    else if (validAuthor(raw as Author)) data = raw as Author;
  } catch {
    /* Do not replace a damaged file with a blank ledger. */
  }
  function commit(next: Author) {
    save(next);
    data = next;
    pending = false;
  }
  function economicAwards(a: Author, now: number) {
    return grantAchievements(
      a,
      emptyShelfFacts,
      localDay(new Date(now)),
      "economy",
    );
  }
  function view(action?: AuthorAction): AuthorView {
    if (!data)
      return {
        error: "作者数据无法读取，已保护原文件。书稿和写作统计不受影响。",
      };
    try {
      if (pending) commit(data);
      const before = new Set(unreadBadges(data));
      let next: Author;
      if (action?.kind === "town") {
        // An automatic exit must survive even when it invalidates a pending order.
        const now = Date.now();
        const settled = settleTown(data, now);
        const current = settled !== data ? economicAwards(settled, now) : data;
        if (current !== data) commit(current);
        next = updateTown(current, action, now, source);
        if (action.op !== "contract" || action.request.type !== "bankrupt")
          next = economicAwards(next, now);
      } else next = action ? updateAuthor(data, action) : data;
      if (
        action?.kind === "sign" ||
        action?.kind === "goal" ||
        action?.kind === "fish"
      )
        next = grantAchievements(next);
      if (action?.kind === "settle" && next.town !== data.town)
        next = economicAwards(next, Date.now());
      if (next === data) return { data };
      const unlocked = unreadBadges(next).filter((id) => !before.has(id));
      commit(next);
      return unlocked.length ? { data, unlocked } : { data };
    } catch (err) {
      if (
        err instanceof FishingError ||
        err instanceof RoomError ||
        err instanceof TownError
      )
        return { data, error: err.message };
      return { data, error: "作者数据未能保存，请检查本机目录后重试。" };
    }
  }
  function record(batch: WritingCredit[]) {
    if (!data) return false;
    try {
      data = creditWriting(data, batch);
    } catch {
      return false;
    }
    // Retain unsaved credits in memory for a retry without blocking manuscript saves.
    try {
      commit(data);
      return true;
    } catch {
      pending = true;
      return false;
    }
  }
  // Merge into the latest account state. A model may return after unrelated
  // earnings, new chapters, or a sale have already been committed.
  function saveThread(ref: FanRef, change: Discussion | WriterReply) {
    const town = data?.town,
      series = town?.serials?.find((s) => s.book === ref.book),
      episode = series?.episodes.find((e) => e.id === ref.chapter);
    if (!data || !town?.serials || !series || !episode)
      throw Error("找不到已发布的章节。");
    const old = episode.discussion;
    let discussion: Discussion;
    if ("posts" in change) {
      if (old) throw Error("本章已生成评论。");
      discussion = change;
    } else {
      if (!old) throw Error("本章暂无可回复的留言。");
      discussion = { ...old, replies: [...old.replies, change] };
    }
    if (!validDiscussion(discussion))
      throw Error("评论或回复无效，每章最多保留 100 条作者回复。");
    const episodes = series.episodes.map((e) =>
      e === episode ? { ...e, discussion } : e,
    );
    const serials = town.serials.map((s) =>
      s === series ? { ...series, episodes } : s,
    );
    try {
      commit({ ...data, town: { ...town, serials } });
    } catch {
      throw Error("评论未能写入本机，请检查存储位置。");
    }
  }
  return { view, record, saveThread };
}
