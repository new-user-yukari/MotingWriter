import { count, localDay } from "../editor/counts";
import { parseShelf, shelfKey } from "../library/shelfModel";
import type { WritingCredit } from "./author";
import type { EditorView } from "@tiptap/pm/view";
// Both panes feed one queue. Only committed input counts, never arbitrary editor
// transactions (paste, history, AI, chapter moves or a restored document).
export function authorSession(practice = false) {
  let enabled = false;
  try {
    enabled = !practice && parseShelf(localStorage.getItem(shelfKey)).author;
  } catch {
    /* Keep writing available without preferences. */
  }
  const pending = new Map<string, WritingCredit>();
  function add(date: string, words: number, ms: number) {
    if (!enabled || (!words && !ms)) return;
    const row = pending.get(date) ?? { date, words: 0, ms: 0 };
    if (words && new Date().getHours() === 2) row.night = true;
    row.words += words;
    row.ms += ms;
    pending.set(date, row);
  }
  // Chromium may mark the final compositionend untrusted even after native IME
  // updates. Accept that commit once, using only its final text, not the pinyin.
  const composing = new WeakSet<EditorView>();
  const events = {
    input(view: EditorView, e: Event) {
      const input = e as InputEvent;
      if (!enabled || !view.editable || !input.isTrusted) return false;
      if (input.inputType === "insertCompositionText") composing.add(view);
      if (!input.isComposing && input.inputType === "insertText" && input.data)
        add(localDay(), count(input.data), 0);
      return false;
    },
    compositionend(view: EditorView, e: CompositionEvent) {
      const native = composing.delete(view);
      if (enabled && view.editable && (e.isTrusted || native) && e.data)
        add(localDay(), count(e.data), 0);
      return false;
    },
  };
  function flush() {
    if (!pending.size) return true;
    const saved = window.desk.creditWriting([...pending.values()]);
    pending.clear();
    return saved;
  }
  return {
    events,
    flush,
    typedMark: () => add(localDay(), 1, 0),
    timed: (date: string, ms: number) => add(date, 0, ms),
  };
}
