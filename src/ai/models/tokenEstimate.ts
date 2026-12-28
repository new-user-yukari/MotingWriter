import type { promptSequence, PromptTask } from "../prompts/prompts";
import type { ChatSource } from "../chat/chatSources";
import type { Plan } from "../creation/ai";

// Same local approximation as the reader-feedback preview. Count tenths until
// the final display so that small sections don't introduce a rounding bias.
function units(text: string) {
  let size = 0;
  for (let i = 0; i < text.length; i++)
    size += text.charCodeAt(i) < 128 ? 3 : 11;
  return size;
}
type Input = readonly { content: string }[];
export function estimatedInput(messages: Input) {
  return Math.ceil(
    messages.reduce((sum, m) => sum + units(m.content) + 80, 0) / 10,
  );
}
export type TokenRow = { label: string; tokens: number; children?: TokenRow[] };
export type TokenReport = { total: number; rows: TokenRow[] };
type Bucket = { label: string; weight: number; parts: Map<string, Bucket> };
function bucket(label: string): Bucket {
  return { label, weight: 0, parts: new Map() };
}

// Round cumulative boundaries. Every group, including the total, adds up to
// the displayed integer even if many of its entries are just a few characters.
function breakdown(root: Bucket, total: number): TokenRow[] {
  let sum = 0,
    used = 0;
  return [...root.parts.values()]
    .sort((a, b) => b.weight - a.weight)
    .map((part) => {
      sum += part.weight;
      const end = Math.round((total * sum) / root.weight);
      const tokens = end - used;
      used = end;
      return {
        label: part.label,
        tokens,
        ...(part.parts.size && { children: breakdown(part, tokens) }),
      };
    });
}

type Sequence = ReturnType<typeof promptSequence>;
export function promptText(row: Sequence[number], task: PromptTask) {
  return task !== "对话" && !row.tail ? row.text.trim() : row.text;
}
export function presetTokens(rows: Sequence, task: PromptTask) {
  const meter = new InputMeter();
  meter.preset(rows, task, true);
  return meter.report();
}

// A meter belongs to one preview only. It keeps labels and counts, never the
// text itself, and is not part of a request, thread, or saved draft.
export class InputMeter {
  private root = bucket("");
  private record(weight: number, path: string[]) {
    if (weight <= 0) return;
    let node = this.root;
    node.weight += weight;
    for (const label of path) {
      let next = node.parts.get(label);
      if (!next) {
        next = bucket(label);
        node.parts.set(label, next);
      }
      next.weight += weight;
      node = next;
    }
  }
  add(label: string, text: string, detail?: string) {
    this.record(units(text), detail ? [label, detail] : [label]);
  }
  preset(rows: Sequence, task: PromptTask, standalone = false) {
    rows.forEach((row, i) => {
      const group = row.base
        ? "基础提示词"
        : row.group
          ? `分组 · ${row.group}`
          : "未分组";
      const path = [group, `${i + 1} · ${row.name}`];
      if (!standalone) path.unshift("提示词预设");
      this.record(units(promptText(row, task)), path);
    });
  }
  // Called after counting the actual preset, persona and summary, before any user content.
  finishSystem(system: string) {
    this.record(units(system) - this.root.weight, ["系统规则"]);
  }
  source(source: ChatSource, body: string) {
    const category = source.id.startsWith("memory:")
      ? "故事记忆"
      : source.id.startsWith("chapter:") ||
          source.id.startsWith("chapter-index:")
        ? "正文与粗稿"
        : "参考资料";
    this.add(category, body, `${source.kind} · ${source.title}`);
  }
  creation(data: Plan["data"]) {
    for (const [name, value] of Object.entries(data)) {
      if (name === "参考资料") continue;
      if (!value || (Array.isArray(value) && !value.length)) continue;
      const label =
        name === "本章正文" || name === "本章粗稿"
          ? "正文与粗稿"
          : name.endsWith("批注")
            ? "批注"
            : "本次任务";
      this.add(label, JSON.stringify(value, null, 2), name);
    }
    for (const [name, value] of Object.entries(data.参考资料)) {
      if (!value) continue;
      this.add(
        name === "故事记忆" || name === "写作工坊" ? name : "参考资料",
        JSON.stringify(value, null, 2),
        name,
      );
    }
  }
  report(messages?: Input): TokenReport {
    const total = messages
      ? estimatedInput(messages)
      : Math.ceil(this.root.weight / 10);
    const rows = breakdown(this.root, Math.ceil(this.root.weight / 10));
    const extra = total - Math.ceil(this.root.weight / 10);
    if (extra > 0) rows.push({ label: "消息与格式", tokens: extra });
    return { total, rows: rows.sort((a, b) => b.tokens - a.tokens) };
  }
}
