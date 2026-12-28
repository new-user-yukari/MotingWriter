import type { Book } from "../library/shelf";
import { memoryScopes } from "../story/memory";
import { inReviewScope, reviewView } from "../revision/reviewDesk";
import type { Goal } from "./tutorial";

// Evaluate the edited practice book, so merely opening a window or filling an unsaved form never passes a step.
export function reached(book: Book, goal: Goal) {
  const chapter = (n: string) =>
    book.chapters.find((c) => c.title.startsWith(`第${n}章`));
  const two = chapter("二"),
    third = chapter("三"),
    last = chapter("六");
  switch (goal) {
    case "advance":
    case "resolve": {
      const events = book.plot?.events ?? [];
      const hook = events.find(
        (e) => e.kind === "埋设" && e.title.includes("铜扣"),
      );
      return (
        !!hook &&
        events.some(
          (e) =>
            e.parent === hook.id &&
            e.kind === (goal === "advance" ? "推进" : "回收") &&
            e.chapter === (goal === "advance" ? third : last)?.id,
        )
      );
    }
    case "knows": {
      const person = book.collections?.people.find((c) => c.title === "林初");
      return (
        !!person &&
        !!book.cast?.changes.some(
          (c) =>
            c.kind === "认知" &&
            c.person === person.id &&
            c.chapter === third?.id &&
            c.key.trim() === "船长姓名" &&
            c.way !== "不知情" &&
            c.value.includes("沈砚"),
        )
      );
    }
    case "address":
      return (
        !!two &&
        /船长\s*[，,]\s*船怎么开了/.test(two.text) &&
        !two.text.includes("沈砚")
      );
    case "candidate":
    case "confirmed": {
      if (!two) return false;
      const key = "chapter:" + two.id;
      const pair = book.memories?.[key];
      const entry =
        goal === "candidate"
          ? (pair?.pending ?? pair?.confirmed)
          : pair?.confirmed;
      return (
        !!entry?.fields.剧情摘要?.trim() &&
        entry.stamp === memoryScopes(book).find((s) => s.key === key)?.stamp
      );
    }
    case "round":
    case "checked": {
      const view = reviewView(book),
        round = view.desk.rounds.find((r) => r.id === view.desk.active);
      if (!last?.id || !round || !inReviewScope(round.scope)(last))
        return false;
      return (
        goal === "round" ||
        (round.done.includes(last.id) && !view.recheck.includes(last.id))
      );
    }
    case "rewrite": {
      const lines = last?.text
        .split("\n")
        .map((t) => t.trim())
        .filter(Boolean);
      return (
        !!lines &&
        lines.length >= 3 &&
        lines[1].length >= 5 &&
        !lines.some(
          (t) => t.includes("窗缝里灌进") || t.includes("贴着玻璃烧出一线黑烟"),
        )
      );
    }
  }
}
