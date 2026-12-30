import { taskLabels, type ModelTask } from "./modelPicker";
import { HelpTip } from "../../tutorial/HelpTip";
import { remoteHttp } from "./modelEndpoint";
import { demoName } from "../../tutorial/tutorialDemo";
import { useState } from "react";
import {
  X,
  PlugZap,
  ListRestart,
  Plus,
  Trash2,
  SlidersHorizontal,
  Check,
} from "lucide-react";
import type { ProbeResult } from "./modelClient";
import type { ModelView, ProfileInput, Routes } from "./profiles";
import { UsageButton } from "./UsageButton";
import { ParameterDialog } from "./ParameterDialog";
import { parameterText } from "./sampling";
const slots = [
  ["primary", "默认模型"],
  ["chat", taskLabels.chat],
  ["creation", taskLabels.creation],
  ["summary", taskLabels.summary],
  ["backup", "备用模型"],
] as const;
export function ModelDialog({
  config,
  task,
  close,
  saved,
}: {
  config: ModelView;
  task?: ModelTask;
  close: () => void;
  saved: (next: ModelView) => void;
}) {
  const demo = !!config.demo;
  const [tested, pass] = useState(false);
  const [profiles, set] = useState<ProfileInput[]>(() =>
    config.profiles.map((p) => ({ ...p, key: "", model: demo ? "" : p.model })),
  );
  const [routes, route] = useState<Routes>(config.routes),
    [id, choose] = useState(
      (task && config.routes[task]) || config.routes.primary,
    );
  const [busy, wait] = useState(""),
    [result, report] = useState<ProbeResult>(),
    [models, list] = useState<string[]>([]),
    [params, openParams] = useState(false);
  const current = profiles.find((p) => p.id === id)!;
  const { name, url, key, model, clearKey, streamUsage } = current;
  const original = config.profiles.find((p) => p.id === id),
    same = original?.hasKey && original.url === url.trim();
  function patch(values: Partial<ProfileInput>) {
    set((all) => all.map((p) => (p.id === id ? { ...p, ...values } : p)));
    report(undefined);
  }
  function select(next: string) {
    choose(next);
    report(undefined);
    list([]);
  }
  function create() {
    let i = profiles.length + 1;
    while (profiles.some((p) => p.name === `接口 ${i}`)) i++;
    const next = {
      id: crypto.randomUUID(),
      name: `接口 ${i}`,
      model: "",
      url: "",
      key: "",
      streamUsage: true,
      sampling: {},
    };
    set([...profiles, next]);
    select(next.id);
  }
  function remove() {
    if (
      profiles.length === 1 ||
      !confirm(`从配置中移除「${name}」？保存后生效，相关任务将跟随默认模型。`)
    )
      return;
    const rest = profiles.filter((p) => p.id !== id),
      next = { ...routes };
    for (const [k] of slots)
      if (next[k] === id) next[k] = k === "primary" ? rest[0].id : "";
    set(rest);
    route(next);
    select(next.primary);
  }
  async function apply(action: "list" | "test" | "save") {
    if (busy) return;
    wait(action);
    report(undefined);
    try {
      if (demo) {
        if (action === "list") {
          list([demoName]);
          report({
            message: "从下拉列表选择「雾港 · 教学演示」，再点测试连接。",
          });
        } else if (action === "test" && model === demoName) {
          pass(true);
          report({
            message: "演示测试通过，未连接任何服务。点「保存全部设置」继续。",
          });
        } else if (action === "save" && tested) {
          saved(config);
          close();
        }
        return;
      }
      if (action === "save") {
        const missing = profiles.find(
          (p) => !p.name.trim() || !p.model.trim() || !p.url.trim(),
        );
        if (missing) {
          select(missing.id);
          report({ error: true, message: "请填写配置名称、地址和模型名称。" });
          return;
        }
        if (
          routes.backup &&
          (config.routes.backup !== routes.backup ||
            profiles.find((p) => p.id === routes.backup)?.url !==
              config.profiles.find((p) => p.id === routes.backup)?.url) &&
          !confirm(
            "启用备用模型后，主请求连接失败、限流或服务故障时，本次发送内容可能会交给另一接口，可能产生额外费用。继续保存？",
          )
        )
          return;
        saved(await window.desk.saveModels(profiles, routes));
        close();
        return;
      }
      const r = await window.desk.probe(action, current);
      report(r);
      if (action === "list") list(r.models ?? []);
    } catch (e) {
      report({
        error: true,
        message: e instanceof Error ? e.message : "请求失败",
      });
    } finally {
      wait("");
    }
  }
  return (
    <div
      className={task ? "shade taskSettings" : "shade"}
      data-demo={demo || undefined}
    >
      <form
        className="modelForm profileForm"
        onSubmit={(e) => {
          e.preventDefault();
          void apply("save");
        }}
      >
        <header>
          <h3>
            模型设置{task && ` · ${taskLabels[task]}`}
            {demo ? " · 离线教学演示" : ""}
          </h3>
          <button type="button" aria-label="关闭模型设置" onClick={close}>
            <X />
          </button>
        </header>
        {config.damaged && (
          <div className="probeError">
            无法读取 model.json，已保护原文件。请检查配置后重启。
          </div>
        )}
        <fieldset className="profileGrid" disabled={!!busy || config.damaged}>
          <div className="profileList">
            <div className="profileTitle">
              <b>接口配置</b>
              <button
                type="button"
                className="addProfile"
                disabled={demo}
                onClick={create}
              >
                <Plus />
                新增
              </button>
            </div>
            {profiles.map((p) => (
              <button
                type="button"
                key={p.id}
                className="profileItem"
                aria-pressed={id === p.id}
                onClick={() => select(p.id)}
              >
                <span>
                  {p.name || "未命名"}
                  {p.id === routes.primary && <Check />}
                </span>
                <small>
                  {remoteHttp(p.url) ? "HTTP · " : ""}
                  {p.model || "尚未配置"}
                </small>
              </button>
            ))}
          </div>
          <div className="profileEdit" key={id}>
            <div className="modelRow">
              <input
                aria-label="配置名称"
                readOnly={demo}
                value={name}
                maxLength={48}
                placeholder="配置名称"
                onChange={(e) => patch({ name: e.target.value })}
              />
              <button
                type="button"
                title="删除配置"
                disabled={profiles.length === 1}
                onClick={remove}
              >
                <Trash2 />
              </button>
            </div>
            <label>
              接口地址
              <input
                required
                name="url"
                readOnly={demo}
                type="url"
                placeholder="https://example.com/v1"
                value={url}
                onChange={(e) => {
                  patch({ url: e.target.value, key: "" });
                  list([]);
                }}
              />
            </label>
            {!demo && remoteHttp(url) && (
              <small className="httpWarning" role="status">
                远程 HTTP 未加密，密钥和书稿可能被读取或篡改。请优先使用 HTTPS。
              </small>
            )}
            <label>
              API 密钥
              <input
                name="key"
                disabled={demo}
                type="password"
                autoComplete="off"
                value={key}
                onChange={(e) => {
                  patch({ key: e.target.value, clearKey: false });
                  list([]);
                }}
                placeholder={
                  demo
                    ? "演示无需密钥，请勿输入"
                    : same && !clearKey
                      ? "已加密保存，留空沿用"
                      : "无密钥服务可留空"
                }
              />
            </label>
            {same && !key && (
              <label className="modelCheck">
                <input
                  type="checkbox"
                  checked={!!clearKey}
                  onChange={(e) => {
                    patch({ clearKey: e.target.checked });
                    list([]);
                  }}
                />
                清除已保存的密钥
              </label>
            )}
            <label htmlFor="currentModel">模型名称</label>
            <div className="modelRow">
              <input
                required
                id="currentModel"
                readOnly={demo}
                name="model"
                value={model}
                onChange={(e) => patch({ model: e.target.value })}
                placeholder={
                  demo ? "点右侧获取模型" : "输入模型 ID 或从列表选择"
                }
              />
              <button
                type="button"
                className="fetchModels"
                disabled={!url.trim()}
                onClick={() => apply("list")}
              >
                <ListRestart />
                {busy === "list" ? "获取中…" : "获取模型"}
              </button>
            </div>
            {models.length > 0 && (
              <select
                aria-label="可用模型"
                value={models.includes(model) ? model : ""}
                onChange={(e) => patch({ model: e.target.value })}
              >
                <option disabled value="">
                  选择模型 · {models.length} 个
                </option>
                {models.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            )}
            <label className="modelCheck">
              <input
                type="checkbox"
                disabled={demo}
                checked={streamUsage}
                onChange={(e) => patch({ streamUsage: e.target.checked })}
              />
              请求流式用量
            </label>
            <button
              type="button"
              className="profileParams"
              disabled={demo}
              onClick={() => openParams(true)}
            >
              <SlidersHorizontal />
              模型生成参数 · {Object.keys(current.sampling).length || "默认"}
            </button>
            <small className="profileDetails">
              {parameterText(current.sampling)}
            </small>
            <small>
              {demo
                ? "点「获取模型」并选择演示模型。示例地址已锁定，全程不联网，不会保存接口信息。"
                : "兼容 Chat Completions。更换地址请重新填写密钥。测试只发「仅回复 OK」，可能产生费用。"}
            </small>
            {result && (
              <div
                role="status"
                className={result.error ? "probeError" : "probeOK"}
              >
                {result.message}
              </div>
            )}
            <button
              className="testModel"
              type="button"
              disabled={!url.trim() || !model.trim()}
              onClick={() => apply("test")}
            >
              <PlugZap />
              {busy === "test" ? "测试中…" : "测试连接"}
            </button>
          </div>
          <div className="profileRoutes">
            <b>
              任务分配
              <HelpTip topic="routes" />
            </b>
            {slots.map(([k, title]) => (
              <label
                key={k}
                className={task === k ? "selectedRoute" : undefined}
              >
                {title}
                <select
                  disabled={demo}
                  aria-label={title}
                  value={routes[k]}
                  onChange={(e) => route({ ...routes, [k]: e.target.value })}
                >
                  {k !== "primary" && (
                    <option value="">
                      {k === "backup" ? "不启用" : "跟随默认"}
                    </option>
                  )}
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.model}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <small>
              {task && "右侧任务分配对本账号所有作品生效。"}
              切换默认模型会同步更新所有跟随项。启用备用模型后，连接失败、限流或服务故障可能将同一份资料发给备用接口重试一次，可能另计费。
            </small>
          </div>
        </fieldset>
        <div className="modelRow modelSave">
          <UsageButton api={window.desk} />
          <button
            type="submit"
            disabled={!!busy || config.damaged || (demo && !tested)}
            className="primary"
          >
            保存全部设置
          </button>
        </div>
      </form>
      {params && (
        <ParameterDialog
          title="模型生成参数"
          value={current.sampling}
          apply={(sampling) => {
            patch({ sampling });
            openParams(false);
          }}
          close={() => openParams(false)}
        />
      )}
    </div>
  );
}
