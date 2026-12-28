import { useLayoutEffect, useRef, useState } from "react";
import { Download, FilePlus2, Pencil, Trash2, Upload, X } from "lucide-react";
import {
  blankCheck,
  builtInChecks,
  checkLabel,
  checkLibrary,
  checksKey,
  loadChecks,
  packBytes,
  readCheck,
  type CheckPack,
  type InstalledCheck,
} from "./checkPacks";
import "./checkManager.css";

function detail(e: unknown) {
  return e instanceof SyntaxError
    ? "文件不是有效的 JSON。"
    : e instanceof Error
      ? e.message
      : "无法完成操作。";
}
export function useChecks() {
  const [items, set] = useState<InstalledCheck[] | null>(() => {
    try {
      return loadChecks(localStorage.getItem(checksKey));
    } catch {
      return null;
    }
  });
  function commit(next: InstalledCheck[]) {
    const valid = checkLibrary(next);
    try {
      localStorage.setItem(checksKey, JSON.stringify(valid));
    } catch {
      throw Error("本机无法保存扩展，请检查存储空间。");
    }
    set(valid);
    window.tool.send({ type: "checksChanged" });
  }
  return { items, commit };
}
function PackEditor({
  pack,
  importing,
  existing,
  save,
  close,
}: {
  pack: CheckPack;
  importing: boolean;
  existing?: InstalledCheck;
  save: (item: InstalledCheck) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, rename] = useState(pack.name),
    [pairs, setPairs] = useState(pack.pairs.join(" ")),
    [terms, setTerms] = useState(
      pack.terms.map((t) => t.join(" = ")).join("\n"),
    ),
    [limit, setLimit] = useState(String(pack.maxParagraph || ""));
  const [enabled, enable] = useState(existing?.enabled ?? true),
    [error, report] = useState("");
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  function submit() {
    try {
      const next = readCheck({
        ...pack,
        name: name.trim(),
        pairs: pairs.trim() ? pairs.trim().split(/\s+/) : [],
        maxParagraph: Number(limit),
        terms: terms
          .split("\n")
          .filter((line) => line.trim())
          .map((line) => line.split("=").map((s) => s.trim())),
      });
      if (
        importing &&
        existing &&
        !confirm(`替换同编号扩展「${existing.pack.name}」？`)
      )
        return;
      save({ pack: next, enabled });
      close();
    } catch (e) {
      report(detail(e));
    }
  }
  return (
    <dialog
      ref={dialog}
      className="packEditor"
      onCancel={close}
      aria-label="编辑检查扩展"
    >
      <div className="packTop">
        <h3>
          {importing
            ? "预览导入内容"
            : existing
              ? "编辑检查扩展"
              : "新建检查扩展"}
        </h3>
        <button aria-label="取消编辑扩展" onClick={close}>
          <X />
        </button>
      </div>
      <div className="packFields scroll">
        <label>
          扩展名称
          <input
            aria-label="扩展名称"
            value={name}
            placeholder="例如 雾港纪事 · 专名"
            maxLength={32}
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        <label>
          术语统一{" "}
          <small>每行一条，用等号分隔异名和规范名。只提示，不替换。</small>
          <textarea
            aria-label="术语统一"
            placeholder={"林楚 = 林初\n雾港市 = 雾港"}
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
          />
        </label>
        <div className="packColumns">
          <label>
            成对标点
            <input
              aria-label="成对标点"
              placeholder="“” （） 《》"
              value={pairs}
              onChange={(e) => setPairs(e.target.value)}
            />
          </label>
          <label>
            段落字数上限
            <input
              aria-label="段落字数上限"
              type="number"
              min={0}
              max={10000}
              placeholder="留空关闭"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
            />
          </label>
        </div>
        <small>可只填一类规则。标点用空格分组，段落按非空白字符计数。</small>
      </div>
      {error && (
        <small className="warning" role="alert">
          {error}
        </small>
      )}
      <div className="packBottom">
        <label>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => enable(e.target.checked)}
          />
          启用此扩展
        </label>
        <button onClick={close}>取消</button>
        <button className="primary packSubmit" onClick={submit}>
          {importing ? (existing ? "确认替换" : "确认导入") : "保存扩展"}
        </button>
      </div>
    </dialog>
  );
}
export function CheckManager({ items, commit }: ReturnType<typeof useChecks>) {
  const picker = useRef<HTMLInputElement>(null);
  const [draft, edit] = useState<{ pack: CheckPack; importing: boolean }>();
  const [error, report] = useState("");
  function attempt(fn: () => void) {
    report("");
    try {
      fn();
    } catch (e) {
      report(detail(e));
    }
  }
  async function read(file: File) {
    report("");
    try {
      if (file.size > packBytes) throw Error("检查扩展不能超过 96 KB。");
      const pack = readCheck(JSON.parse(await file.text()));
      edit({ pack, importing: true });
    } catch (e) {
      report(detail(e));
    }
  }
  if (!items)
    return (
      <div role="alert" className="warning">
        未能读取本机扩展。
        <button
          onClick={() =>
            attempt(() => {
              if (confirm("用内置规则替换无法读取的扩展列表？"))
                commit(loadChecks(null));
            })
          }
        >
          重建扩展列表
        </button>
        {error}
      </div>
    );
  function store(entry: InstalledCheck) {
    const next = items!.slice();
    const i = next.findIndex((s) => s.pack.id === entry.pack.id);
    if (i < 0) next.push(entry);
    else next[i] = entry;
    commit(next);
  }
  return (
    <div className="checkManager scroll">
      <div className="packTop">
        <h3>检查扩展</h3>
        <button
          className="packNew"
          onClick={() => {
            report("");
            edit({
              pack: { ...blankCheck, id: crypto.randomUUID() },
              importing: false,
            });
          }}
        >
          <FilePlus2 />
          新建
        </button>
        <button onClick={() => picker.current?.click()}>
          <Upload />
          导入 JSON
        </button>
        <input
          type="file"
          hidden
          ref={picker}
          accept=".json"
          aria-label="导入检查扩展"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void read(file);
          }}
        />
      </div>
      <small>
        当前账号的作品共用这些规则。只有点击「本地检查」时才会运行。
      </small>
      {error && (
        <div role="alert" className="warning">
          {error}
        </div>
      )}
      {items.map(({ pack, enabled }) => {
        const builtin = builtInChecks.find((b) => b.id === pack.id);
        return (
          <div
            key={pack.id}
            className="packRow"
            data-check={pack.id}
            data-enabled={enabled}
          >
            <label>
              <input
                aria-label={"启用" + pack.name}
                type="checkbox"
                checked={enabled}
                onChange={() =>
                  attempt(() => store({ pack, enabled: !enabled }))
                }
              />
              <span>
                <b>{pack.name}</b>
                {builtin && <em>内置</em>}
                <small>{checkLabel(pack)}</small>
              </span>
            </label>
            <div className="packActions">
              <button
                title="编辑规则"
                onClick={() => {
                  report("");
                  edit({ pack, importing: false });
                }}
              >
                <Pencil />
              </button>
              <button
                title="导出扩展"
                onClick={() => {
                  report("");
                  void window.tool
                    .exportCheck(pack)
                    .catch((e) => report(detail(e)));
                }}
              >
                <Download />
              </button>
              {builtin ? (
                JSON.stringify(pack) !== JSON.stringify(builtin) && (
                  <button
                    onClick={() =>
                      attempt(() => {
                        if (confirm("恢复此扩展的内置规则？"))
                          store({ pack: builtin, enabled });
                      })
                    }
                  >
                    恢复
                  </button>
                )
              ) : (
                <button
                  title="移除扩展"
                  onClick={() =>
                    attempt(() => {
                      if (confirm(`从本账号移除「${pack.name}」？`))
                        commit(
                          items.filter((item) => item.pack.id !== pack.id),
                        );
                    })
                  }
                >
                  <Trash2 />
                </button>
              )}
            </div>
          </div>
        );
      })}
      <small>
        可新建术语表来检查人名、地名和专有名词。导出的 JSON
        包含规则和术语，不包含书稿摘录。
      </small>
      {draft && (
        <PackEditor
          {...draft}
          existing={items.find((i) => i.pack.id === draft.pack.id)}
          save={store}
          close={() => edit(undefined)}
        />
      )}
    </div>
  );
}
