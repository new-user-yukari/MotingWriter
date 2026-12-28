import type { ModelView } from "../ai/models/profiles";
import type { PromptPreset } from "../ai/prompts/prompts";
import type { Course } from "./tutorial";

export type DemoCourse = "model" | "create" | "prompt";
export function isDemoCourse(id?: Course): id is DemoCourse {
  return id === "model" || id === "create" || id === "prompt";
}
export const demoName = "雾港 · 教学演示";
export function demoView(course: DemoCourse): ModelView {
  const profile = {
    streamUsage: false,
    id: "demo",
    name: "墨汀教学演示",
    model: demoName,
    url: "https://demo.invalid/v1",
    hasKey: false,
    sampling: {},
  };
  return {
    ...profile,
    profiles: [profile],
    routes: {
      primary: "demo",
      creation: "",
      chat: "",
      summary: "",
      backup: "",
    },
    creationModel: demoName,
    summaryModel: "",
    creationSampling: {},
    demo: course,
  };
}
export type DemoAction =
  | "connected"
  | "refs"
  | "reply"
  | "draftOne"
  | "draftTwo"
  | "compare"
  | "acceptDemo"
  | "preset"
  | "verifyPrompt";
export const demoDrafts = [
  "第二声钟还在水面上打着转，岸灯就往后退了一步。\n林初攥住船舷。她等着迎面撞上一阵凉风，连眼睛都眯了起来。可鬓边那根落下的碎发始终垂在原处。\n「船长，船怎么开了？」\n船长没应声，只朝岸边努了努嘴。石桩上那圈麻绳还松松地垂着。",
  "钟响了两次。\n林初把指尖按在船舷的缺口上，盯住正对着缺口的那盏灯。一眨眼，灯已经退到了船尾。\n「这么急着走？」她问。\n船长蹲下身，把手伸到舷外。一截湿漉漉的麻绳被他捞了起来，另一头还拴在岸边的石桩上。\n第三声钟，这才响了。",
];
export function splitFacts(preset: PromptPreset) {
  return (
    preset.id !== "default" &&
    ((!preset.systemOff && preset.system.includes("事实和推测分段")) ||
      (!preset.taskOff?.includes("对话") &&
        preset.tasks.对话.includes("事实和推测分段")))
  );
}
export function demoReply(preset: PromptPreset, outline: boolean) {
  const text = splitFacts(preset)
    ? "事实\n林初看到岸灯往后退，系缆的麻绳还搭在石桩上。\n\n推测\n灯可能在移动。林初还没有足够的证据断定船已经离岸。"
    : "岸灯在后退，船却未必开了。林初只要低头看一眼系在石桩上的麻绳，就有理由怀疑自己的判断。";
  return (
    "【教学演示 · 预写回复】\n" +
    text +
    (outline
      ? "\n\n结合本章细纲，可以先让她问出那句话，再让船长指向水面。"
      : "")
  );
}
