import {
  endpoint,
  publicConfig,
  type ModelInput,
  type ModelSettings,
  type ModelInfo,
  ServiceUnavailable,
} from "./modelClient";
import { validSampling, type Sampling } from "./sampling";
export type Profile = ModelSettings & {
  id: string;
  name: string;
  sampling: Sampling;
};
export type Routes = {
  primary: string;
  chat: string;
  creation: string;
  summary: string;
  backup: string;
};
export type Profiles = { version: 1; routes: Routes; profiles: Profile[] };
export type PublicProfile = ModelInfo &
  Pick<Profile, "id" | "name" | "sampling">;
export type ProfileInput = ModelInput &
  Pick<Profile, "id" | "name" | "sampling">;
export type ModelView = ModelInfo & {
  demo?: import("../../tutorial/tutorialDemo").DemoCourse;
  routes: Routes;
  profiles: PublicProfile[];
  creationModel: string;
  summaryModel: string;
  sampling: Sampling;
  creationSampling: Sampling;
  damaged?: boolean;
};
const initial: Routes = {
  primary: "main",
  chat: "",
  creation: "",
  summary: "",
  backup: "",
};
function validate(
  profiles: Pick<Profile, "id" | "name" | "sampling">[],
  routes: Routes,
) {
  if (!Array.isArray(profiles) || !profiles.length || !routes)
    throw Error("至少保留一份接口配置。");
  const ids = new Set<string>(),
    names = new Set<string>();
  for (const item of profiles) {
    if (
      !item ||
      typeof item.id !== "string" ||
      !item.id ||
      ids.has(item.id) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      names.has(item.name.trim())
    )
      throw Error("请为每份配置填写不同的名称。");
    if (!validSampling(item.sampling)) throw Error("模型参数超出范围。");
    ids.add(item.id);
    names.add(item.name.trim());
  }
  for (const key of Object.keys(initial) as (keyof Routes)[])
    if (!(key !== "primary" && routes[key] === "") && !ids.has(routes[key]))
      throw Error("任务引用了不存在的模型配置。");
}
export function loadProfiles(raw: any): Profiles {
  if (raw?.version !== undefined || raw?.profiles !== undefined) {
    if (raw.version !== 1) throw Error("未知的模型配置格式");
    validate(raw.profiles, raw.routes);
    for (const p of raw.profiles) {
      if (
        typeof p.secret !== "string" ||
        typeof p.streamUsage !== "boolean" ||
        typeof p.model !== "string" ||
        !p.model.trim() ||
        endpoint(p.url) !== p.url
      )
        throw Error("无效模型配置");
    }
    return raw;
  }
  const { url = "", secret = "", model = "", streamUsage = true } = raw ?? {};
  if (
    [url, secret, model].some((s) => typeof s !== "string") ||
    typeof streamUsage !== "boolean"
  )
    throw Error("无效旧配置");
  return {
    version: 1,
    routes: { ...initial },
    profiles: [
      {
        id: "main",
        name: "默认接口",
        url,
        secret,
        model,
        streamUsage,
        sampling: {},
      },
    ],
  };
}
export function saveProfiles(
  old: Profiles,
  profiles: ProfileInput[],
  routes: Routes,
  encrypt: (s: string) => string,
): Profiles {
  validate(profiles, routes);
  const next = profiles.map((p) => {
    const prior = old.profiles.find((item) => item.id === p.id),
      url = endpoint(p.url),
      model = p.model.trim(),
      key = p.key.trim();
    if (!model) throw Error(`请填写「${p.name}」的模型名称。`);
    const secret = key
      ? encrypt(key)
      : !p.clearKey && prior?.url === url
        ? prior.secret
        : "";
    return {
      id: p.id,
      name: p.name.trim(),
      url,
      model,
      secret,
      sampling: p.sampling,
      streamUsage: p.streamUsage !== false,
    };
  });
  return { version: 1, profiles: next, routes: { ...routes } };
}
export function routeFor(config: Profiles, task: string) {
  const slot =
    task === "创作" || task === "局部改写" || task === "协同改稿"
      ? "creation"
      : [
            "故事记忆",
            "对话摘要",
            "小说分析",
            "剧情提取",
            "连续性审查",
            "人物提取",
          ].includes(task)
        ? "summary"
        : "chat";
  const id = config.routes[slot] || config.routes.primary;
  return config.profiles.find((p) => p.id === id)!;
}
export function modelView(config: Profiles, damaged = false): ModelView {
  const chat = routeFor(config, "对话"),
    creation = routeFor(config, "创作");
  return {
    ...publicConfig(chat),
    profiles: config.profiles.map((p) => ({
      ...publicConfig(p),
      id: p.id,
      name: p.name,
      sampling: p.sampling,
    })),
    routes: config.routes,
    creationModel: creation.model,
    summaryModel: routeFor(config, "故事记忆").model,
    sampling: chat.sampling,
    creationSampling: creation.sampling,
    damaged,
  };
}
export async function routed<T>(
  config: Profiles,
  task: string,
  run: (p: Profile, backup: boolean) => Promise<T>,
) {
  const first = routeFor(config, task),
    alternate = config.profiles.find((p) => p.id === config.routes.backup);
  try {
    return await run(first, false);
  } catch (e) {
    if (
      !(e instanceof ServiceUnavailable) ||
      !alternate ||
      first.id === alternate.id
    )
      throw e;
    return run(alternate, true);
  }
}
