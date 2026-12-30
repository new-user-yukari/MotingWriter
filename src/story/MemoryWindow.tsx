import { ModelLink } from "../ai/models/TaskModel";
import { useState, useLayoutEffect, useEffectEvent } from "react";
import { Sparkles, LibraryBig, Check, Square } from "lucide-react";
import { ToolFrame } from "../tools/ToolFrame";
import type { ToolView } from "../tools/plugins";
import { factKeys, privateKeys, type MemoryEvent, type Fields } from "./memory";
import "./memory.css";
export function MemoryWindow({ view }: { view: ToolView }) {
  const { items, selected, record, busy, notice, batch, model } = view.memory!;
  const item = items.find((s) => s.key === selected)!;
  const initial = record.pending?.fields ?? record.confirmed?.fields ?? {};
  const [fields, edit] = useState<Fields>(initial),
    [query, search] = useState(""),
    [stale, filter] = useState(false);
  const source = JSON.stringify(initial);
  useLayoutEffect(() => edit(initial), [source, selected]);
  const dirty = JSON.stringify(fields) !== source;
  const populated = Object.values(fields).some((v) => v?.trim());
  const expired = items.filter((i) => i.state.includes("过期")).length;
  function leave() {
    return !dirty || confirm("放弃尚未保存的编辑？");
  }
  function send(op: MemoryEvent["op"], key = selected) {
    window.tool.send({ type: "memory", key, stamp: item.stamp, op, fields });
  }
  const close = useEffectEvent(() => {
    if (leave()) window.tool.confirmClose();
  });
  useLayoutEffect(() => window.tool.onCloseRequest(close), []);
  function field(key: keyof Fields) {
    return (
      <label key={key}>
        {key}
        <textarea
          rows={key === "剧情摘要" ? 4 : 2}
          aria-label={key}
          disabled={!!busy}
          value={fields[key] ?? ""}
          onChange={(e) => edit({ ...fields, [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <ToolFrame
      view={view}
      onClose={() => window.close()}
      onSave={() => !busy && dirty && send("save")}
      actions={
        <div className="memoryActions">
          <button
            onClick={() =>
              window.tool.send({ type: "studioOpen", page: "总结设置" })
            }
          >
            总结设置
          </button>
          {busy ? (
            <button onClick={() => send("stop")}>
              <Square />
              停止整理
            </button>
          ) : (
            <button
              className="memoryBatch"
              disabled={!batch || !model || dirty}
              onClick={() => {
                if (
                  confirm(
                    `为 ${batch} 个缺失或过期的非空章节生成候选记忆？每章请求一次模型，已有候选稿会跳过。可能产生费用。`,
                  )
                )
                  send("batch");
              }}
            >
              <LibraryBig />
              批量生成 · {batch} 章
            </button>
          )}
        </div>
      }
      footer={
        <>
          <button
            disabled={!!busy || !dirty || !populated}
            className="memorySave"
            onClick={() => send("save")}
          >
            保存候选稿
          </button>
          <button
            className="primary confirmMemory"
            disabled={!!busy || !populated}
            onClick={() => {
              if (
                !item.state.includes("过期") ||
                confirm("已核对改动后的原文，按当前书稿重新确认这份记忆？")
              )
                send("confirm");
            }}
          >
            <Check />
            确认记忆
          </button>
        </>
      }
    >
      <div className="memoryDesk">
        <div className="memoryNav">
          <input
            type="search"
            placeholder="搜索卷名和章节"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <button aria-pressed={stale} onClick={() => filter(!stale)}>
            只看过期 · {expired}
          </button>
          <div>
            {items
              .filter(
                (i) =>
                  (!stale || i.state.includes("过期")) &&
                  i.title.includes(query.trim()),
              )
              .map((i) => (
                <button
                  key={i.key}
                  data-kind={i.kind}
                  data-current={i.current}
                  aria-pressed={selected === i.key}
                  onClick={() => {
                    if (i.key !== selected && leave()) send("select", i.key);
                  }}
                >
                  <span>{i.kind === "book" ? "全书记忆" : i.title}</span>
                  <small data-state={i.state}>{i.state}</small>
                </button>
              ))}
          </div>
        </div>
        <div className="memoryEditor" key={selected}>
          <div className="memoryHeading">
            <div>
              <small>
                {item.kind === "book"
                  ? "全书记忆"
                  : item.kind === "volume"
                    ? "分卷记忆"
                    : "章节记忆"}{" "}
                · {item.state}
                {dirty ? " · 未保存" : ""}
              </small>
              <h2>{item.title}</h2>
              <ModelLink task="summary" model={model} disabled={!!busy} />
            </div>
            <button
              className="generateMemory"
              disabled={!!busy || !item.size || dirty || !model}
              onClick={() => {
                if (
                  confirm(
                    "请求一次模型生成候选稿？将替换现有候选稿，已确认版本保留。可能产生费用。",
                  )
                )
                  send("generate");
              }}
            >
              <Sparkles />
              {record.pending || record.confirmed ? "重新生成" : "AI 生成"}
            </button>
          </div>
          <p>
            {!model
              ? "请在上方配置模型，或手动填写。"
              : item.kind === "chapter"
                ? "生成只使用本章正文。请逐项核对，尤其留意误传和人物猜测。"
                : "优先汇总已确认且未过期的下级摘要，缺少摘要时使用相应正文。"}{" "}
          </p>
          {record.pending && (
            <div className="candidate">
              候选稿待核对
              <button
                disabled={!!busy}
                onClick={() => {
                  if (confirm("放弃这份候选稿？")) send("discard");
                }}
              >
                放弃候选稿
              </button>
            </div>
          )}
          {record.pending && record.confirmed && (
            <details>
              <summary>对照已确认版本</summary>
              {Object.entries(record.confirmed.fields).map(([k, v]) => (
                <p key={k}>
                  {k}　{v}
                </p>
              ))}
            </details>
          )}
          {item.state.includes("过期") && (
            <p className="expired">原文或下级摘要已变化，请重新核对。</p>
          )}
          <h3>原文事实</h3>
          {field("剧情摘要")}
          <div className="memoryFields">{factKeys.slice(1).map(field)}</div>
          <h3>作者笔记</h3>
          <small>默认不发送，首次阅读与模拟读者始终排除这三项。</small>
          {privateKeys.map(field)}
        </div>
      </div>
    </ToolFrame>
  );
}
