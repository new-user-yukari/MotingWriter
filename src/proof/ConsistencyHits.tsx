import { useMemo } from "react";
import { ArrowUpRight } from "lucide-react";
import { differences } from "../ai/creation/coedit";
import type { ConsistencyKind } from "./consistency";
import type { ProofGroup } from "./proof";
export function ConsistencyHits({
  group,
  index,
  stale,
  token,
  kind,
}: {
  group: ProofGroup;
  index: number;
  stale: boolean;
  token: string;
  kind: ConsistencyKind;
}) {
  const { hits, variants, score, count } = group;
  const bits = useMemo(
    () =>
      score && hits[0].text.length + hits[1].text.length <= 15000
        ? differences(hits[0].text, hits[1].text)
        : null,
    [hits, score],
  );
  const jump = (hit: number, annotate = false) =>
    window.tool.send({ type: "proofJump", token, group: index, hit, annotate });
  return (
    <>
      <div className="proofLine">
        <h3>
          {variants
            ? `${group.text} · ${variants.length} 种称呼`
            : score
              ? `跨章相似 · ${score}%`
              : `${kind} · ${count} 处`}
        </h3>
      </div>
      {variants ? (
        <div className="variantCounts">
          {variants.map((v) => (
            <span key={v.name}>
              {v.name} × {v.count}
            </span>
          ))}
        </div>
      ) : (
        <small>
          {score
            ? "按相邻字对估算相似度。颜色标出原文差异，需结合上下文判断。"
            : "段落可能是有意复现。点击原文定位，或先填入待核对批注。"}
        </small>
      )}
      {count > hits.length && (
        <small>
          共 {count} 处，展示 {hits.length} 处样例。
        </small>
      )}
      <div className="scroll consistencyHits">
        {hits.map((h, i) => (
          <div className="consistencyCard" key={i}>
            <div className="proofLine">
              <small>
                {h.title} · 第 {h.line} 段
              </small>
              <button
                disabled={stale}
                className="proofTask"
                title="跳到原文并预填待核对批注，手动保存后加入修订任务"
                onClick={() => jump(i, true)}
              >
                填入待核对
              </button>
            </div>
            <button
              className="proofHit"
              disabled={stale}
              onClick={() => jump(i)}
            >
              {variants ? (
                <>
                  {h.left}
                  <mark>{h.text}</mark>
                  {h.right}
                </>
              ) : bits ? (
                bits.map(({ kind, text }, j) =>
                  kind === "same" ? (
                    text
                  ) : kind === (i ? "add" : "remove") ? (
                    <mark key={j}>{text}</mark>
                  ) : null,
                )
              ) : (
                h.text
              )}
              <ArrowUpRight />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
