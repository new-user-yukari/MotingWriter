export type Usage = {
  input?: number;
  output?: number;
  total?: number;
  cached?: number;
};
export type UsageRecord = Usage & {
  at: number;
  model: string;
  task: string;
  ok: boolean;
};
export type UsageLog = {
  recent: UsageRecord[];
  calls: number;
  reported: number;
  inputCalls: number;
  outputCalls: number;
  input: number;
  output: number;
  total: number;
  cacheInput: number;
  cached: number;
  cacheCalls: number;
  unsaved?: boolean;
};
export function emptyUsage(): UsageLog {
  return {
    recent: [],
    calls: 0,
    reported: 0,
    inputCalls: 0,
    outputCalls: 0,
    input: 0,
    output: 0,
    total: 0,
    cacheInput: 0,
    cached: 0,
    cacheCalls: 0,
  };
}
function amount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}
export function validUsage(value: unknown): value is Usage {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([key, n]) =>
        ["input", "output", "total", "cached"].includes(key) &&
        amount(n) !== undefined,
    )
  );
}
export type ReplyResult = {
  text?: string;
  usage: Usage;
  error?: string;
  model: string;
  sampling: import("./sampling").Sampling;
};
export function readUsage(value: any): Usage {
  const hit = amount(value?.prompt_cache_hit_tokens),
    miss = amount(value?.prompt_cache_miss_tokens);
  const input =
    amount(value?.prompt_tokens) ??
    amount(value?.input_tokens) ??
    (hit !== undefined && miss !== undefined ? amount(hit + miss) : undefined);
  const output =
    amount(value?.completion_tokens) ?? amount(value?.output_tokens);
  const total =
    amount(value?.total_tokens) ??
    (input !== undefined && output !== undefined
      ? amount(input + output)
      : undefined);
  const cached =
    amount(value?.prompt_tokens_details?.cached_tokens) ??
    amount(value?.input_tokens_details?.cached_tokens) ??
    hit;
  return {
    ...(input !== undefined && { input }),
    ...(output !== undefined && { output }),
    ...(total !== undefined && { total }),
    ...(cached !== undefined &&
      input !== undefined &&
      cached <= input && { cached }),
  };
}
export function addUsage(log: UsageLog, record: UsageRecord) {
  log.calls++;
  log.recent = [record, ...log.recent.slice(0, 49)];
  if (record.total !== undefined) {
    log.reported++;
    log.total += record.total;
  }
  if (record.input !== undefined) log.inputCalls++;
  if (record.output !== undefined) log.outputCalls++;
  log.input += record.input ?? 0;
  log.output += record.output ?? 0;
  if (record.cached !== undefined && record.input) {
    log.cacheCalls++;
    log.cacheInput += record.input;
    log.cached += record.cached;
  }
}
export function hitRate(cached?: number, input?: number) {
  return cached === undefined || !input
    ? "未返回"
    : ((100 * cached) / input).toFixed(1) + "%";
}
export function validLog(data: unknown): data is UsageLog {
  const l = data as UsageLog;
  return (
    !!l &&
    Array.isArray(l.recent) &&
    l.recent.length <= 50 &&
    Object.keys(emptyUsage()).every(
      (k) => k === "recent" || amount(l[k as keyof UsageLog]) !== undefined,
    ) &&
    l.recent.every(
      (r) =>
        r &&
        typeof r.model === "string" &&
        typeof r.task === "string" &&
        amount(r.at) !== undefined &&
        ["input", "output", "total", "cached"].every(
          (k) =>
            r[k as keyof UsageRecord] === undefined ||
            amount(r[k as keyof UsageRecord]) !== undefined,
        ),
    )
  );
}
