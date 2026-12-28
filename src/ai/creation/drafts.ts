import { validSampling } from "../models/sampling";
import { validOptions } from "../../story/memory";
import type { Plan, Task } from "./ai";

export type Snapshot = {
  plan: Plan;
  task: Task;
  originals: string;
  // Reproduce the original reference budget after a preset-free project export.
  referenceSystemLength?: number;
};
export type Answer = Snapshot & { token: string; text: string };
export type Drafts = { active: string; versions: Answer[] };

// The main process must reject damaged files before reading or replacing them.
export function validDrafts(value: unknown): value is Drafts {
  const d = value as Drafts;
  if (!Array.isArray(d?.versions) || typeof d.active !== "string") return false;
  const seen = new Set<string>();
  const strings = (xs: unknown) =>
    Array.isArray(xs) && xs.every((x) => typeof x === "string");
  for (const version of d.versions) {
    const plan = version?.plan,
      data = plan?.data,
      task = version?.task;
    if (
      !task ||
      !data ||
      !strings([
        version.token,
        version.text,
        version.originals,
        plan.system,
        plan.presetName,
        plan.label,
        data.章名,
        data.本章正文,
        data.参考资料?.本章细纲,
        task.requirement,
      ]) ||
      (version.referenceSystemLength !== undefined &&
        (!Number.isSafeInteger(version.referenceSystemLength) ||
          version.referenceSystemLength < 0)) ||
      !version.token ||
      seen.has(version.token) ||
      (task.smartLimit !== undefined &&
        (!Number.isSafeInteger(task.smartLimit) ||
          task.smartLimit < 0 ||
          task.smartLimit > 1000000)) ||
      (plan.sampling !== undefined && !validSampling(plan.sampling)) ||
      (task.studio !== undefined && typeof task.studio !== "boolean") ||
      !validOptions(task.memory) ||
      !strings(task.refs) ||
      !strings(task.picked) ||
      !Number.isSafeInteger(task.previous) ||
      task.previous < 0 ||
      !Number.isInteger(task.goal) ||
      task.goal < 1 ||
      task.goal > 100000 ||
      ![5, 10, 15, 20].includes(task.tolerance) ||
      task.goal !== data.目标全章字数 ||
      task.tolerance !== data.允许偏差百分比 ||
      ![
        "细纲生成",
        "细纲续写",
        "细纲扩写",
        "粗稿生成",
        "细纲生成粗稿",
      ].includes(task.style) ||
      task.style !== data.任务 ||
      plan.append !== (task.style === "细纲续写") ||
      plan.toRough !== (task.style === "细纲生成粗稿") ||
      ((plan.toRough || task.style === "粗稿生成") &&
        typeof data.本章粗稿 !== "string") ||
      !Array.isArray(data.本章批注)
    )
      return false;
    seen.add(version.token);
  }
  return seen.size ? seen.has(d.active) : d.active === "";
}
