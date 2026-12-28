import { validSampling, type Sampling } from "./sampling";
import type { ChatMessages } from "../chat/chatBackend";
import { modelBase, remoteHttp } from "./modelEndpoint";
import { readUsage, type Usage } from "./usage";
export class ServiceUnavailable extends Error {}
export type ModelInfo = {
  url: string;
  model: string;
  hasKey: boolean;
  streamUsage: boolean;
};
export type ModelInput = {
  id?: string;
  url: string;
  model: string;
  key: string;
  clearKey?: boolean;
  streamUsage?: boolean;
};
export type ModelSettings = {
  url: string;
  model: string;
  secret: string;
  streamUsage?: boolean;
};
export type ProbeResult = {
  models?: string[];
  message: string;
  error?: boolean;
};
export function publicConfig(config: ModelSettings): ModelInfo {
  return {
    url: config.url ?? "",
    model: config.model ?? "",
    hasKey: !!config.secret,
    streamUsage: config.streamUsage !== false,
  };
}
export function endpoint(value: string) {
  try {
    return modelBase(value.trim()).replace(/\/models$/, "");
  } catch {
    throw Error(
      "请填写完整的 HTTPS 或 HTTP 地址，保留服务路径，不要附带账号、密码、查询参数或片段。",
    );
  }
}
export function resolveConfig(
  saved: ModelSettings,
  draft: ModelInput,
  decrypt: (s: string) => string,
  approve?: (url: string) => boolean,
) {
  const url = endpoint(draft.url);
  const plain = remoteHttp(url);
  if (plain && !approve?.(url))
    throw Error("未确认远程 HTTP 地址，已取消请求。");
  const key =
    draft.key.trim() ||
    (!draft.clearKey && url === saved.url && saved.secret
      ? decrypt(saved.secret)
      : "");
  return {
    url,
    ...(plain ? { approvedHttp: url } : {}),
    model: draft.model.trim(),
    key,
    streamUsage: draft.streamUsage !== false,
  };
}
export type Connection = ReturnType<typeof resolveConfig>;
function serviceIssue(status: number, list: boolean) {
  if (status === 401 || status === 403) return "请检查 API 密钥和接口权限。";
  if (status === 404)
    return list
      ? "接口没有提供模型列表，请核对地址或手动填写模型名。"
      : "请检查地址路径和模型名称。";
  if (status === 429) return "请求过多或额度不足，请检查用量后重试。";
  if (status === 402) return "可用额度不足，请检查账户。";
  if (status >= 500) return "服务暂时不可用，请稍后重试。";
  return "请检查模型名称、接口路径和请求参数。";
}
export async function modelFetch(
  c: Connection,
  signal: AbortSignal,
  messages?: ChatMessages,
  stream = false,
  sampling: Sampling = {},
) {
  if (!validSampling(sampling))
    throw Error("生成参数无效，请检查范围或恢复模型默认。");
  if (
    endpoint(c.url) !== c.url ||
    (remoteHttp(c.url) && c.approvedHttp !== c.url)
  )
    throw Error("模型接口地址未确认，请在模型设置中核对。");
  const list = !messages;
  if (!list && !c.model) throw Error("请先填写模型名称。");
  const body = messages
    ? JSON.stringify({
        ...sampling,
        model: c.model,
        messages,
        stream,
        ...(stream &&
          c.streamUsage && { stream_options: { include_usage: true } }),
      })
    : undefined;
  let response: Response;
  try {
    response = await fetch(c.url + (list ? "/models" : "/chat/completions"), {
      method: list ? "GET" : "POST",
      signal,
      redirect: "error",
      headers: {
        ...(c.key && { Authorization: "Bearer " + c.key }),
        ...(!list && { "Content-Type": "application/json" }),
      },
      body,
    });
  } catch {
    if (signal.aborted) throw Error("模型请求超时或已取消。");
    throw new ServiceUnavailable("无法连接模型服务，请检查地址、网络和证书。");
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    const hint =
      stream && c.streamUsage && [400, 422].includes(response.status)
        ? " 若接口不支持 stream_options，可关闭「请求流式用量」后重试。"
        : "";
    const Failure =
      response.status === 429 || response.status >= 500
        ? ServiceUnavailable
        : Error;
    throw new Failure(
      `模型请求失败 HTTP ${response.status}。` +
        serviceIssue(response.status, list) +
        (Object.keys(sampling).length && [400, 422].includes(response.status)
          ? " 当前模型可能不支持某些生成参数，请关闭相关选项或恢复模型默认。"
          : "") +
        hint,
    );
  }
  return response;
}
async function json(response: Response) {
  try {
    return (await response.json()) as any;
  } catch {
    throw Error("接口未返回有效的 JSON，请检查服务地址和接口路径。");
  }
}
export async function modelList(c: Connection, signal: AbortSignal) {
  const result = await json(await modelFetch(c, signal));
  const data = Array.isArray(result) ? result : result?.data;
  if (!Array.isArray(data))
    throw Error("没有识别到模型列表，请手动填写模型名。");
  const ids = new Set<string>();
  for (const item of data) {
    const id = typeof item === "string" ? item : item?.id;
    if (typeof id === "string" && id.trim()) ids.add(id.trim());
  }
  if (!ids.size) throw Error("没有可用模型，请检查权限或手动填写模型名。");
  return [...ids].sort();
}
export async function complete(
  c: Connection,
  signal: AbortSignal,
  messages: ChatMessages,
  usage: (u: Usage) => void,
  sampling?: Sampling,
) {
  const result = await json(
    await modelFetch(c, signal, messages, false, sampling),
  );
  usage(readUsage(result?.usage));
  const choice = result?.choices?.[0];
  if (
    choice?.finish_reason === "length" ||
    choice?.finish_reason === "max_tokens"
  )
    throw Error("模型输出达到长度上限，已取消本次结果。请缩短目标或分段续写。");
  if (choice?.finish_reason && choice.finish_reason !== "stop")
    throw Error("模型未正常完成，请核对模型设置。");
  const text = choice?.message?.content;
  if (result?.error || typeof text !== "string" || !text.trim())
    throw Error("没有收到文本，请检查接口格式。");
  return text.trim();
}
