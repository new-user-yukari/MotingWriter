import { useRef, useLayoutEffect, useState } from "react";
import { count } from "../../editor/counts";
import type { Action, ChatView } from "./chatModel";
import type { Composition } from "./composition";

function DraftEditor({
  draft,
  close,
  save,
  blocked,
}: {
  blocked: boolean;
  draft: Composition;
  close: () => void;
  save: (text: string, name: string) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(draft.text),
    [name, setName] = useState(draft.name);
  useLayoutEffect(() => modal.current?.showModal(), []);
  const cancel = () => {
    if (
      (name === draft.name && text === draft.text) ||
      confirm("放弃本次未保存的手改？")
    )
      close();
  };
  return (
    <dialog
      ref={modal}
      className="talkModal compositionEditor"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <div className="talkRow">
        <strong>编辑候选稿</strong>
        <small>{count(text)} 字 · 未写入书稿</small>
      </div>
      <div className="talkBody">
        {draft.task === "新章" && (
          <input
            aria-label="新章名"
            maxLength={200}
            placeholder="新章名"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        <textarea
          aria-label="候选稿内容"
          maxLength={500000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {blocked && (
          <small className="talkWarn">
            稿件已切换或内容有变。请先复制需要保留的手改文字。
          </small>
        )}
        <div className="writingLine">
          <button onClick={cancel}>取消</button>
          <button
            className="talkGreen"
            disabled={
              blocked || !text.trim() || (draft.task === "新章" && !name.trim())
            }
            onClick={() => save(text, name)}
          >
            保存候选稿
          </button>
        </div>
      </div>
    </dialog>
  );
}
export function CompositionPreview({
  view,
  dispatch,
}: {
  view: ChatView;
  dispatch: (a: Action) => void;
}) {
  const draft = view.composition!;
  const { task, title, name, rough, text, id } = draft;
  const [editing, edit] = useState(false);
  const blocked = !!view.busy || !!view.writingIssue;
  const kind = rough ? "粗稿" : "正文";
  const destination =
    task === "新章"
      ? `在「${title}」之后插入「${name}」，写入${kind}。后续章名和编号保持不变。`
      : task === "续写"
        ? `追加到「${title}」${kind}末尾，保留原文。`
        : `写入「${title}」的空白${kind}。`;
  return (
    <section
      className="writingReview compositionCard"
      aria-label="对话写作候选稿"
    >
      <div className="writingLine">
        <strong>
          {task} · {name || "未命名章节"}
        </strong>
        <small>
          {kind} · {count(text)} 字 · 待确认
        </small>
      </div>
      <div className="writingDocument">{text}</div>
      <small>{destination}</small>
      <div className="writingActions writingLine">
        <button disabled={blocked} onClick={() => edit(true)}>
          编辑候选稿
        </button>
        <button
          className="compositionDiscard"
          disabled={!!view.busy}
          onClick={() => {
            if (confirm("放弃这份候选稿？书稿保持不变。"))
              dispatch({ op: "compositionDiscard", id });
          }}
        >
          放弃
        </button>
        <button
          className="talkGreen compositionApply"
          disabled={blocked}
          onClick={() => {
            if (
              confirm(
                `${destination}\n写入前会备份，确认使用这 ${count(text)} 字吗？`,
              )
            )
              dispatch({ op: "compositionApply", id });
          }}
        >
          {task === "新章"
            ? "创建新章"
            : task === "续写"
              ? "追加到章末"
              : `写入${kind}`}
        </button>
      </div>
      {editing && (
        <DraftEditor
          blocked={blocked}
          draft={draft}
          close={() => edit(false)}
          save={(text, name) => {
            dispatch({ op: "compositionEdit", id, text, name });
            edit(false);
          }}
        />
      )}
    </section>
  );
}
