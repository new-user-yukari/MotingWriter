import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { BookOpen, FileUp, X } from "lucide-react";
import { decodeText, parseNovel } from "../storage/importText";
import type { Book } from "./shelf";
import { bookWords } from "../editor/counts";
export function LibraryActions({ refresh }: { refresh: () => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; data: ArrayBuffer }>();
  const [busy, wait] = useState(false);
  async function transfer() {
    wait(true);
    try {
      const outcome = await window.desk.transfer("project");
      if (outcome) {
        refresh();
        alert(outcome);
      }
    } catch (e) {
      alert(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="libraryActions" data-backup="false">
      <div className="shelfPanelIntro">
        选择本机文件，导入后会在当前账号下新建作品。
      </div>
      <input
        hidden
        type="file"
        accept=".txt,text/plain"
        ref={picker}
        onChange={async (e) => {
          const src = e.target.files?.[0];
          e.target.value = "";
          if (!src) return;
          try {
            setFile({
              name: src.name.replace(/\.txt$/i, ""),
              data: await src.arrayBuffer(),
            });
          } catch {
            alert("无法读取文件。");
          }
        }}
      />
      <button disabled={busy} onClick={() => picker.current?.click()}>
        <FileUp />
        <span>
          <b>导入 TXT</b>
          <small>识别卷章、选择编码并预览正文</small>
        </span>
      </button>
      <button
        className="importProject"
        title="导入完整作品，保留书架已有内容"
        disabled={busy}
        onClick={transfer}
      >
        <BookOpen />
        <span>
          <b>导入 MTW</b>
          <small>支持 .mtw 和旧版 .lw，保留现有作品</small>
        </span>
      </button>
      {file && (
        <ImportPreview
          {...file}
          close={() => setFile(undefined)}
          refresh={refresh}
        />
      )}
    </div>
  );
}
function ImportPreview({
  name,
  data,
  close,
  refresh,
}: {
  name: string;
  data: ArrayBuffer;
  close: () => void;
  refresh: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    ref.current?.showModal();
  }, []);
  const [title, rename] = useState(name),
    [encoding, decode] = useState("auto"),
    [split, toggle] = useState(true),
    [index, select] = useState(0);
  const result = useMemo(() => {
    try {
      return { book: parseNovel(decodeText(data, encoding), name, split) };
    } catch {
      return { error: "没有可用的文本，请尝试其他编码。" };
    }
  }, [data, name, encoding, split]);
  const { book } = result;
  function commit(book: Book) {
    if (
      !window.desk.save(
        book.id,
        JSON.stringify({ ...book, title: title.trim() }),
      )
    )
      return alert("导入失败，未覆盖其他作品。");
    refresh();
    close();
  }
  return (
    <dialog className="importPreview" ref={ref} onCancel={close}>
      <header>
        <h3>导入 TXT</h3>
        <button onClick={close}>
          <X />
        </button>
      </header>
      <div className="importSettings">
        <input
          aria-label="导入书名"
          value={title}
          onChange={(e) => rename(e.target.value)}
        />
        <select
          aria-label="文本编码"
          value={encoding}
          onChange={(e) => {
            decode(e.target.value);
            select(0);
          }}
        >
          <option value="auto">自动识别编码</option>
          {["utf-8", "gb18030", "utf-16le", "utf-16be"].map((v) => (
            <option key={v} value={v}>
              {v.toUpperCase()}
            </option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={split}
            onChange={() => {
              toggle(!split);
              select(0);
            }}
          />
          自动分卷分章
        </label>
      </div>
      {book ? (
        <>
          <small>
            {book.volumes!.length} 卷 · {book.chapters.length} 章 ·{" "}
            {bookWords(book).toLocaleString()} 字　确认后新建作品
          </small>
          <div className="importPages">
            <div>
              {book.chapters.map((c, i) => (
                <div key={c.id}>
                  {c.volume !== book.chapters[i - 1]?.volume && (
                    <strong>
                      {book.volumes!.find((v) => v.id === c.volume)?.title}
                    </strong>
                  )}
                  <button aria-pressed={index === i} onClick={() => select(i)}>
                    {c.title}
                  </button>
                </div>
              ))}
            </div>
            <pre>
              {book.chapters[index]?.text.slice(0, 5000) || "本章暂无正文"}
            </pre>
          </div>
        </>
      ) : (
        <p>{result.error}</p>
      )}
      <div className="actions">
        <button onClick={close}>取消</button>
        <button
          className="primary"
          disabled={!title.trim() || !book}
          onClick={() => book && commit(book)}
        >
          确认导入
        </button>
      </div>
    </dialog>
  );
}
