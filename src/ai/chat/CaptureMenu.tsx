import { useLayoutEffect, useRef, useState } from "react";
import { BookmarkPlus, X } from "lucide-react";
import type { CardKind, Origin } from "../../story/studio";
import "./capture.css";
export type Take = "创作" | "细纲" | "随笔" | "追问" | "人物" | "世界观";
export function CaptureMenu({
  text,
  origin,
  close,
  adopt,
  whole,
}: {
  text: string;
  origin: Origin;
  close: () => void;
  whole?: boolean;
  adopt?: (target: Take, title?: string) => void;
}) {
  const box = useRef<HTMLDialogElement>(null),
    [entry, choose] = useState<"人物" | "世界观">(),
    [title, rename] = useState("");
  useLayoutEffect(() => {
    box.current?.showModal();
  }, []);
  function keep(kind: CardKind) {
    const pref = kind === "喜欢" || kind === "避开";
    window.tool.send({
      type: "studioOpen",
      page: pref ? "创作偏好" : kind === "收藏" ? "收藏夹" : "文风样本",
      capture: {
        kind,
        title: text.replace(/\s+/g, " ").slice(0, 26),
        text: pref ? "" : text,
        origin: pref ? { ...origin, quote: text } : origin,
      },
    });
    close();
  }
  return (
    <dialog ref={box} className="takeMenu" onCancel={close}>
      <div className="takeHead">
        <strong>
          {!adopt ? "收进工坊" : whole ? "采纳整条回复" : "采纳选段"}
        </strong>
        <button title="关闭选段操作" onClick={close}>
          <X />
        </button>
      </div>
      <blockquote>{text}</blockquote>
      {entry ? (
        <>
          <label>
            {entry}名称
            <input
              aria-label="资料名称"
              value={title}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <div className="takeGrid">
            <button onClick={() => choose(undefined)}>返回</button>
            <button
              disabled={!title.trim()}
              onClick={() => {
                adopt?.(entry, title);
                close();
              }}
            >
              保存为{entry}
            </button>
          </div>
        </>
      ) : (
        <>
          {adopt && (
            <>
              <small>使用这段内容</small>
              <div className="takeGrid">
                {(
                  ["追问", "创作", "细纲", "随笔", "人物", "世界观"] as const
                ).map((k) => (
                  <button
                    key={k}
                    data-take={k}
                    onClick={() => {
                      if (k === "人物" || k === "世界观") return choose(k);
                      adopt(k);
                      close();
                    }}
                  >
                    {
                      {
                        追问: "引用追问",
                        创作: "送入创作",
                        细纲: "追加细纲",
                        随笔: "存为随笔",
                        人物: "存为人物",
                        世界观: "存为设定",
                      }[k]
                    }
                  </button>
                ))}
              </div>
            </>
          )}
          <small>收进写作工坊</small>
          <div className="takeGrid">
            {(["收藏", "喜欢", "避开", "文风样本"] as const).map((k) => (
              <button key={k} data-keep={k} onClick={() => keep(k)}>
                {
                  {
                    收藏: "加入收藏",
                    喜欢: "喜欢这种写法",
                    避开: "避免这种写法",
                    文风样本: "存为样本",
                  }[k]
                }
              </button>
            ))}
          </div>
        </>
      )}
    </dialog>
  );
}
export function KeepButton({
  text,
  origin,
}: {
  text: () => string;
  origin: Origin;
}) {
  const [part, take] = useState("");
  return (
    <>
      <button title="收藏或记录偏好" onClick={() => take(text().trim())}>
        <BookmarkPlus />
      </button>
      {part && (
        <CaptureMenu text={part} origin={origin} close={() => take("")} />
      )}
    </>
  );
}
