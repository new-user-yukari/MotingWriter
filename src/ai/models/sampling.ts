// Optional Chat Completions fields. An empty object delegates all sampling to the endpoint.
export const controls = {
  temperature: {
    label: "温度",
    min: 0,
    max: 2,
    step: 0.01,
    start: 0.8,
    hint: "低值更集中，高值让措辞和构思更多变。",
  },
  top_p: {
    label: "Top P",
    min: 0,
    max: 1,
    step: 0.01,
    start: 0.9,
    hint: "按累计概率筛选候选词，越低选择范围越窄。",
  },
  frequency_penalty: {
    label: "频率惩罚",
    min: -2,
    max: 2,
    step: 0.01,
    start: 0,
    hint: "正值减少高频重复，负值鼓励重复。",
  },
  presence_penalty: {
    label: "存在惩罚",
    min: -2,
    max: 2,
    step: 0.01,
    start: 0,
    hint: "正值鼓励引入新内容，负值偏向已用过的词。",
  },
  max_tokens: {
    label: "最大输出 Token",
    min: 1,
    max: 1000000,
    step: 1,
    start: 2048,
    hint: "限制单次生成长度，达到上限时回复可能截断。",
  },
  top_k: {
    label: "Top K",
    min: 1,
    max: 200,
    step: 1,
    start: 40,
    hint: "只从概率最高的 K 个候选词中选取。",
  },
  min_p: {
    label: "Min P",
    min: 0,
    max: 1,
    step: 0.01,
    start: 0.05,
    hint: "按最可能候选词的概率设置相对下限。",
  },
  repetition_penalty: {
    label: "重复惩罚",
    min: 0.1,
    max: 2,
    step: 0.01,
    start: 1.1,
    hint: "1 表示中性，高于 1 时抑制重复。",
  },
} as const;
export type SamplingKey = keyof typeof controls;
export type Sampling = Partial<
  Record<SamplingKey | "max_completion_tokens", number>
>;
export function validSampling(value: unknown): value is Sampling {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  if (
    Object.hasOwn(value, "max_completion_tokens") &&
    Object.hasOwn(value, "max_tokens")
  )
    return false;
  return Object.entries(value).every(([key, n]) => {
    const k = key === "max_completion_tokens" ? "max_tokens" : key;
    if (!Object.hasOwn(controls, k)) return false;
    const spec = controls[k as SamplingKey];
    return (
      typeof n === "number" &&
      Number.isFinite(n) &&
      n >= spec.min &&
      n <= spec.max &&
      (spec.step !== 1 || Number.isSafeInteger(n))
    );
  });
}
export function parameterText(settings?: Sampling) {
  return (
    Object.entries(settings ?? {})
      .map(([k, v]) => `${k} = ${v}`)
      .join(" · ") || "模型默认"
  );
}

export function combinedSampling(...layers: (Sampling | undefined)[]) {
  const result: Sampling = {};
  for (const layer of layers) {
    if (!layer) continue;
    if (!validSampling(layer)) throw Error("生成参数无效。");
    if (layer.max_tokens !== undefined) delete result.max_completion_tokens;
    if (layer.max_completion_tokens !== undefined) delete result.max_tokens;
    Object.assign(result, layer);
  }
  return result;
}
