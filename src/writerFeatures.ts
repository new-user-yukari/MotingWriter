import { Extension, type Editor } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { punctuation, pasteText } from "./editorOps";
import { flags, type EditorFlags } from "./editorPrefs";
import { literalPattern } from "./search";

type Mode = { flags: EditorFlags; term: string; exact: boolean };
const key = new PluginKey<Mode>("writerFeatures");
const initial: Mode = { flags, term: "", exact: false };
export function syncFeatures(
  ed: Editor,
  options: EditorFlags,
  term = "",
  exact = false,
) {
  if (ed.isDestroyed) return;
  const before = key.getState(ed.state);
  if (
    !before ||
    (before.flags === options && before.term === term && before.exact === exact)
  )
    return;
  ed.view.dispatch(
    ed.state.tr
      .setMeta(key, { flags: options, term, exact })
      .setMeta("addToHistory", false),
  );
}
export function searchDecorations(
  state: EditorState,
  term: string,
  exact: boolean,
) {
  const out: Decoration[] = [];
  if (!term || /[\r\n]/.test(term)) return out;
  const regex = literalPattern(term, exact);
  state.doc.forEach((block, pos) => {
    const line = block.textBetween(0, block.content.size, "", "\n");
    for (const m of line.matchAll(regex)) {
      const from = pos + 1 + m.index!;
      out.push(
        Decoration.inline(from, from + m[0].length, { class: "writerMatch" }),
      );
    }
  });
  return out;
}
function type(view: EditorView, text: string) {
  if (view.composing || !view.editable) return false;
  const tr = punctuation(view.state, text, key.getState(view.state)!.flags);
  if (!tr) return false;
  if (tr.docChanged && text !== "Backspace") tr.setMeta("typedMark", true);
  view.dispatch(tr);
  return true;
}
export function centerLine(view: EditorView) {
  const dom = view.dom,
    pane = dom.closest<HTMLElement>("article,.compareScroll");
  if (
    !pane ||
    view.isDestroyed ||
    view.composing ||
    !view.hasFocus() ||
    !view.editable ||
    !view.state.selection.empty
  )
    return;
  const size = pane.clientHeight;
  if (!size) return;
  const inset = Math.round(size / 2) + "px";
  if (dom.style.getPropertyValue("--typing-inset") !== inset)
    dom.style.setProperty("--typing-inset", inset);
  const caret = view.coordsAtPos(view.state.selection.head);
  pane.scrollTop +=
    (caret.top + caret.bottom) / 2 -
    pane.getBoundingClientRect().top -
    size / 2;
}
export const writerFeatures = Extension.create({
  name: "writerFeatures",
  priority: 1100,
  addProseMirrorPlugins() {
    let lastDoc: EditorState["doc"] | undefined,
      lastTerm = "",
      lastExact = false;
    let matches: Decoration[] = [];
    return [
      new Plugin<Mode>({
        key,
        state: {
          init: () => initial,
          apply: (tr, prev) => tr.getMeta(key) ?? prev,
        },
        props: {
          attributes: (state) => ({
            class: key.getState(state)!.flags.typewriter ? "typewriterOn" : "",
          }),
          decorations(state) {
            const { flags, term, exact } = key.getState(state)!;
            const query = flags.matches ? term : "";
            if (
              query !== lastTerm ||
              lastExact !== exact ||
              lastDoc !== state.doc
            ) {
              lastDoc = state.doc;
              lastTerm = query;
              lastExact = exact;
              matches = searchDecorations(state, query, exact);
            }
            const items = matches.slice();
            const pos = state.selection.$head;
            if (flags.highlight && pos.depth > 0)
              items.push(
                Decoration.node(pos.before(1), pos.after(1), {
                  class: "writingParagraph",
                }),
              );
            return items.length ? DecorationSet.create(state.doc, items) : null;
          },
          handleDOMEvents: {
            beforeinput(view, event) {
              const e = event as InputEvent;
              if (
                !e.cancelable ||
                e.isComposing ||
                e.inputType !== "insertText" ||
                !e.data ||
                e.data.length !== 1 ||
                e.defaultPrevented
              )
                return false;
              if (!type(view, e.data)) return false;
              e.preventDefault();
              return true;
            },
          },
          handleTextInput(view, from, to, text) {
            return (
              text.length === 1 &&
              from === view.state.selection.from &&
              to === view.state.selection.to &&
              type(view, text)
            );
          },
          handleKeyDown(view, e) {
            if (
              e.isComposing ||
              e.keyCode === 229 ||
              e.key !== "Backspace" ||
              e.altKey ||
              e.ctrlKey ||
              e.shiftKey ||
              e.metaKey
            )
              return false;
            return type(view, "Backspace");
          },
          handlePaste(view, e) {
            if (
              !view.editable ||
              view.composing ||
              !key.getState(view.state)!.flags.plain
            )
              return false;
            const text = e.clipboardData?.getData("text/plain");
            if (text) {
              const tr = pasteText(view.state, text);
              if (tr) view.dispatch(tr.setMeta("uiEvent", "paste"));
            }
            return true;
          },
        },
        view(view) {
          let frame = 0;
          const refresh = () => {
            cancelAnimationFrame(frame);
            if (key.getState(view.state)?.flags.typewriter)
              frame = requestAnimationFrame(() => {
                if (!view.isDestroyed) centerLine(view);
              });
          };
          view.dom.addEventListener("focus", refresh);
          view.dom.addEventListener("compositionend", refresh);
          return {
            update(v, prev) {
              if (
                !v.state.selection.eq(prev.selection) ||
                v.state.doc !== prev.doc ||
                key.getState(v.state)?.flags !== key.getState(prev)?.flags
              )
                refresh();
            },
            destroy() {
              cancelAnimationFrame(frame);
              view.dom.removeEventListener("focus", refresh);
              view.dom.removeEventListener("compositionend", refresh);
            },
          };
        },
      }),
    ];
  },
});
