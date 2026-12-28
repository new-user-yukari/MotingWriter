import type { Sampling } from "../models/sampling";
import { readUsage, type Usage } from "../models/usage";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { bookId } from "../../storage/archive";

export type ChatMessages = {
  role: "system" | "user" | "assistant";
  content: string;
}[];
export const modelTimeoutMs = 300_000;

export function chatStore(root: string) {
  return recordStore(root);
}

export function draftStore(
  root: string,
  chapterId: string,
  valid: (data: unknown) => boolean,
) {
  if (typeof chapterId !== "string" || !chapterId)
    return { load: () => null, save: () => false };
  return recordStore(root, chapterId, valid);
}

function recordStore(
  root: string,
  chapterId?: string,
  valid?: (data: unknown) => boolean,
) {
  const folder = path.join(root, chapterId ? "drafts" : "chats");
  // Chapter IDs from imported books need not be short or legal Windows filenames.
  const suffix = chapterId
    ? "." + createHash("sha256").update(chapterId).digest("hex")
    : "";
  const file = (id: string) => path.join(folder, id + suffix + ".json");

  function load(id: string): unknown {
    if (typeof id !== "string" || !bookId.test(id)) return null;
    try {
      const dir = fs.lstatSync(folder, { throwIfNoEntry: false });
      if (!dir) return undefined;
      if (!dir.isDirectory()) return null;
      const entry = fs.lstatSync(file(id), { throwIfNoEntry: false });
      if (!entry) return undefined;
      if (!entry.isFile()) return null;
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        fs.readFileSync(file(id)),
      );
      const record = JSON.parse(text);
      if (
        record?.version !== 1 ||
        record.bookId !== id ||
        record.chapterId !== chapterId ||
        (valid && !valid(record.data))
      )
        return null;
      return record.data ?? null;
    } catch {
      return null;
    }
  }

  function save(id: string, data: unknown): boolean {
    // Recheck the file even if the renderer already loaded it successfully.
    if (data == null || load(id) === null || (valid && !valid(data)))
      return false;
    try {
      const text = JSON.stringify({ version: 1, bookId: id, chapterId, data });
      // Don't replace a good history if JSON would silently discard its contents.
      if (!isDeepStrictEqual(JSON.parse(text).data, data)) return false;
      fs.mkdirSync(folder, { recursive: true });
      const temp = path.join(folder, randomUUID() + ".tmp");
      const fd = fs.openSync(temp, "wx", 0o600);
      try {
        try {
          fs.writeFileSync(fd, text);
          fs.fsyncSync(fd);
        } finally {
          fs.closeSync(fd);
        }
        fs.renameSync(temp, file(id));
      } catch (error) {
        fs.unlinkSync(temp);
        throw error;
      }
      return true;
    } catch {
      return false;
    }
  }
  return { load, save };
}

export { modelBase } from "../models/modelEndpoint";

// Some compatible endpoints ignore stream:true and even omit Content-Type.
// Only a single JSON response may finish at EOF without an SSE terminator.
async function* modelEvents(
  response: Response,
  signal: AbortSignal,
  ended: () => boolean,
) {
  if (!response.body) throw Error("模型没有返回内容");
  const body = response.body.pipeThrough(
    new TextDecoderStream("utf-8", { fatal: true }),
    { signal },
  );
  let json: boolean | undefined;
  let pending = "";
  let endedCR = false;
  const data: string[] = [];
  function field(line: string) {
    if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    if (line.startsWith("event:") && line.slice(6).trim() === "error")
      throw Error("模型返回错误事件");
  }
  for await (let part of body) {
    if (json === undefined) {
      part = part.trimStart();
      if (!part) continue;
      json = part.startsWith("{");
    }
    if (json) {
      pending += part;
      continue;
    }
    // CRLF may straddle two reads. A blank line dispatches one whole event.
    if (endedCR && part.startsWith("\n")) part = part.slice(1);
    endedCR = part.endsWith("\r");
    const lines = (pending + part).split(/\r\n|\r|\n/);
    pending = lines.pop()!;
    for (const line of lines) {
      if (line) field(line);
      else if (data.length) yield data.splice(0).join("\n");
    }
  }
  if (json) {
    yield pending;
    return;
  }
  // Accept the last event even when the server omits its trailing newlines.
  field(pending);
  if (data.length) yield data.join("\n");
  if (!ended()) throw Error("模型响应中断，未收到结束标记");
}

function parseChoice(raw: string, observe?: (u: Usage) => void) {
  let result;
  try {
    result = JSON.parse(raw);
  } catch {
    throw Error("模型返回的数据不完整或格式错误");
  }
  if (result?.error) throw Error("模型返回错误，请检查模型设置或稍后重试");
  if (result?.usage) observe?.(readUsage(result.usage));
  if (result?.usage && !result.choices) return;
  const choices = result?.choices;
  if (!Array.isArray(choices)) throw Error("模型返回格式错误");
  if (!choices.length) return; // usage-only event
  const choice = choices[0];
  if (!choice || typeof choice !== "object") throw Error("模型返回格式错误");
  const reason = choice.finish_reason;
  const truncated = reason === "length" || reason === "max_tokens";
  if (reason === "content_filter") throw Error("模型回复被内容过滤器拦截");
  if (reason && !truncated && reason !== "stop")
    throw Error("模型未能正常完成回复");
  const content = choice.delta?.content ?? choice.message?.content;
  if (content != null && typeof content !== "string")
    throw Error("模型返回的文本格式错误");
  return { content, done: reason === "stop" || truncated, truncated };
}

export function chatRequests(
  request: (
    messages: ChatMessages,
    signal: AbortSignal,
    sampling?: Sampling,
  ) => Promise<Response>,
  send: (id: string, delta: string) => void,
) {
  const active = new Map<string, AbortController>();
  async function ask(
    id: string,
    messages: ChatMessages,
    observe?: (u: Usage) => void,
    sampling?: Sampling,
    transport: typeof request = request,
  ): Promise<string> {
    if (typeof id !== "string" || !id.trim()) throw Error("无效的对话请求");
    if (active.has(id)) throw Error("对话请求正在进行中");
    if (!Array.isArray(messages) || !messages.length)
      throw Error("缺少对话消息");
    const input = Array.from(messages, (message) => {
      if (
        !["system", "user", "assistant"].includes(message?.role) ||
        typeof message.content !== "string"
      )
        throw Error("对话消息格式错误");
      return { role: message.role, content: message.content };
    });
    const controller = new AbortController();
    active.set(id, controller);
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(modelTimeoutMs),
    ]);
    try {
      const response = await transport(input, signal, sampling);
      let text = "";
      // Some providers send an empty choices array with usage after finish_reason.
      const tail = new AbortController();
      let finished = false,
        truncated = false,
        timer: ReturnType<typeof setTimeout> | undefined;
      try {
        for await (const raw of modelEvents(
          response,
          AbortSignal.any([signal, tail.signal]),
          () => finished,
        )) {
          signal.throwIfAborted();
          if (raw.trim() === "[DONE]") break;
          if (!raw.trim()) continue;
          const choice = parseChoice(raw, observe);
          if (finished) continue;
          if (choice?.content) {
            text += choice.content;
            send(id, choice.content);
          }
          if (choice?.done) {
            truncated = choice.truncated;
            if (!observe) break;
            finished = true;
            timer = setTimeout(() => tail.abort(), 1500);
          }
        }
      } catch (e) {
        if (!tail.signal.aborted) throw e;
      } finally {
        clearTimeout(timer);
      }
      signal.throwIfAborted();
      if (truncated) throw Error("模型输出达到长度上限，回复已截断。");
      if (!text.trim()) throw Error("没有收到文本，请检查接口格式");
      return text;
    } catch (error) {
      if (controller.signal.aborted) throw Error("对话已取消");
      if (signal.aborted) throw Error("模型请求超时");
      throw error;
    } finally {
      active.delete(id);
    }
  }
  function stop(id: string) {
    active.get(id)?.abort();
  }
  function stopAll() {
    for (const controller of active.values()) controller.abort();
  }
  return { ask, stop, stopAll };
}
