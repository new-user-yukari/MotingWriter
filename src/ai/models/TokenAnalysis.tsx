import type { TokenReport, TokenRow } from "./tokenEstimate";
import "./tokenAnalysis.css";

function ShareRow({ row, total }: { row: TokenRow; total: number }) {
  const ratio = total ? row.tokens / total : 0;
  const content = (
    <>
      <span className="tokenLabel">{row.label}</span>
      <progress max={1} value={ratio} aria-hidden="true" />
      <span className="tokenCount">{row.tokens.toLocaleString()}</span>
      <span className="tokenPercent">
        {ratio > 0 && ratio < 0.001 ? "<0.1" : (100 * ratio).toFixed(1)}%
      </span>
    </>
  );
  if (!row.children) return <div className="tokenLine">{content}</div>;
  return (
    <details className="tokenSection">
      <summary className="tokenLine">{content}</summary>
      <div className="tokenChildren">
        {row.children.map((item) => (
          <ShareRow key={item.label} row={item} total={total} />
        ))}
      </div>
    </details>
  );
}
export function TokenAnalysis({
  report,
  scope,
}: {
  report: TokenReport;
  scope: "预设" | "对话" | "创作";
}) {
  if (!report.total) return null;
  return (
    <details className="tokenAnalysis" open={scope === "对话"}>
      <summary>
        <span>{scope === "预设" ? "预设占用" : "预计输入"}</span>
        <strong>约 {report.total.toLocaleString()} Token</strong>
      </summary>
      <div className="tokenRows">
        {report.rows.map((row) => (
          <ShareRow key={row.label} row={row} total={report.total} />
        ))}
      </div>
      <small>
        各项占{scope === "预设" ? "预设文本" : "本次输入"}
        的比例。按中英文字符粗估
        {scope === "预设"
          ? "，只统计启用项。"
          : "，含消息格式，实际用量以接口返回为准。"}
      </small>
    </details>
  );
}
