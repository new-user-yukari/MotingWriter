import { useRef } from "react";
import { Trash2 } from "lucide-react";
import type { Entry, EntryKind } from "./plugins";
import "./entryDelete.css";

export const nouns = { world: "词条", people: "人物", ideas: "随笔" };
export function EntryDelete({
  kind,
  entry,
  compact = false,
  remove,
}: {
  kind: EntryKind;
  entry: Entry;
  compact?: boolean;
  remove: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const noun = nouns[kind];
  const name =
    (compact ? entry : (entry.draft ?? entry)).title.trim() || `未命名${noun}`;
  return (
    <>
      <button
        className="entryDelete"
        title={`删除${noun}`}
        aria-label={`删除${noun}「${name}」`}
        onClick={() => dialog.current?.showModal()}
      >
        <Trash2 />
        {!compact && `删除${noun}`}
      </button>
      <dialog ref={dialog} className="entryDialog" aria-label={`删除${noun}`}>
        <h3>
          删除{noun}「{name}」？
        </h3>
        <p>
          {entry.draft && entry.title ? "已保存的内容和草稿将一起删除。" : ""}
          可从版本历史的回收站恢复。
        </p>
        <div>
          <button
            autoFocus
            className="cancel"
            onClick={() => dialog.current?.close()}
          >
            取消
          </button>
          <button
            className="confirmDelete"
            onClick={() => {
              dialog.current?.close();
              remove();
            }}
          >
            确认删除
          </button>
        </div>
      </dialog>
    </>
  );
}
