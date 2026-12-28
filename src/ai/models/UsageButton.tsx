import { HelpTip } from "../../tutorial/HelpTip";
import { useRef, useState, useLayoutEffect } from "react";
import { ChartNoAxesCombined, X } from "lucide-react";
import { hitRate, type UsageLog } from "./usage";
import "./model.css";
const show = (value?: number) =>
  value === undefined ? "未返回" : value.toLocaleString();
export function UsageButton({
  api,
}: {
  api: Pick<typeof window.desk, "usage" | "onUsage">;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [log, set] = useState<UsageLog>(() => api.usage());
  useLayoutEffect(() => {
    const off = api.onUsage(set);
    set(api.usage());
    return off;
  }, [api]);
  const last = log.recent[0];
  return (
    <>
      <button
        type="button"
        className="usageButton"
        title="查看 Token 消耗和缓存命中率"
        onClick={() => dialog.current?.showModal()}
      >
        <ChartNoAxesCombined />{" "}
        {last
          ? `最近 · ${last.task}　${last.total === undefined ? "Token 未返回" : show(last.total) + " Token"}　缓存 ${hitRate(last.cached, last.input)}`
          : "Token 用量"}
      </button>
      <dialog
        ref={dialog}
        className="usagePanel"
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="usageHeading">
          <h3>
            Token 用量
            <HelpTip topic="tokens" />
          </h3>
          <button
            type="button"
            title="关闭用量"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        <div className="usageStats">
          {[
            ["累计输入", log.inputCalls ? show(log.input) : "未返回"],
            ["累计输出", log.outputCalls ? show(log.output) : "未返回"],
            ["累计总量", log.reported ? show(log.total) : "未返回"],
            ["缓存命中率", hitRate(log.cached, log.cacheInput)],
          ].map(([label, value]) => (
            <div key={label}>
              {label}
              <b>{value}</b>
            </div>
          ))}
        </div>
        <p>
          本机共 {log.calls} 次请求，{log.reported} 次返回总量。
          {log.cacheCalls
            ? `缓存统计覆盖 ${log.cacheCalls} 次请求，命中 ${show(log.cached)} / ${show(log.cacheInput)} 个输入 Token。`
            : "尚未收到可计算命中率的缓存数据。"}
          各项只累加接口提供的数据。
        </p>
        {log.unsaved && (
          <p role="alert">用量记录无法读写，本次仅在内存中统计。</p>
        )}
        <strong>最近 50 次请求</strong>
        <div className="usageList">
          <table>
            <thead>
              <tr>
                {[
                  "时间",
                  "任务 / 模型",
                  "输入",
                  "输出",
                  "总量",
                  "缓存命中",
                  "命中率",
                ].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {log.recent.map((r, i) => (
                <tr key={i}>
                  <td>
                    {new Date(r.at).toLocaleString("zh-CN", {
                      month: "2-digit",
                      day: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </td>
                  <td>
                    {r.task}
                    {!r.ok && " · 未完成"}
                    <small title={r.model}>{r.model}</small>
                  </td>
                  <td>{show(r.input)}</td>
                  <td>{show(r.output)}</td>
                  <td>{show(r.total)}</td>
                  <td>{show(r.cached)}</td>
                  <td>{hitRate(r.cached, r.input)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!last && <p>完成一次模型调用后，可在这里查看服务端返回的用量。</p>}
        </div>
        <p>
          缓存命中率按命中的输入 Token
          占比计算。中止或接口不支持时可能缺少数据，实际计费以服务商为准。
        </p>
      </dialog>
    </>
  );
}
