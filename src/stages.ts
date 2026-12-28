import type { PlotLine, PlotEvent, PlotData, Chapters } from "./plot";

// Plans belong to the line. A reference to an actual event is the only completion marker.
export type StageNode = {
  id: string;
  title: string;
  chapter: string;
  event: string;
};
export type Stage = {
  id: string;
  title: string;
  goal: string;
  nodes: StageNode[];
};
export type PlanLink = { line: string; node: string };
export function validateStages(line: PlotLine, events: PlotEvent[]) {
  if (line.stages === undefined) return true;
  if (!Array.isArray(line.stages)) return false;
  const ids = new Set<string>(),
    linked = new Set<string>();
  function named(value: { id: string; title: string }) {
    if (
      !value ||
      typeof value.id !== "string" ||
      !value.id ||
      ids.has(value.id) ||
      typeof value.title !== "string" ||
      !value.title.trim()
    )
      return false;
    ids.add(value.id);
    return true;
  }
  return line.stages.every(
    (stage) =>
      named(stage) &&
      typeof stage.goal === "string" &&
      Array.isArray(stage.nodes) &&
      stage.nodes.every((n) => {
        if (
          !named(n) ||
          typeof n.chapter !== "string" ||
          typeof n.event !== "string"
        )
          return false;
        if (!n.event) return true;
        if (
          linked.has(n.event) ||
          !events.some((e) => e.id === n.event && e.lines.includes(line.id))
        )
          return false;
        linked.add(n.event);
        return true;
      }),
  );
}
export function updatePlanLinks(d: PlotData, eventId: string, link?: PlanLink) {
  const event = d.events.find((e) => e.id === eventId);
  let attached = false;
  const lines = d.lines.map((line) => {
    if (!line.stages) return line;
    const belongs = event?.lines.includes(line.id);
    return {
      ...line,
      stages: line.stages.map((stage) => ({
        ...stage,
        nodes: stage.nodes.map((n) => {
          if (link?.line === line.id && link.node === n.id) {
            if (!belongs || n.event)
              throw Error("请保留对应剧情线，并确认该节点仍待写。");
            attached = true;
            return { ...n, event: eventId };
          }
          return n.event === eventId && !belongs ? { ...n, event: "" } : n;
        }),
      })),
    };
  });
  if (link && !attached) throw Error("计划节点已变动，请重新打开。");
  return lines;
}
export function stageProgress(
  line: PlotLine,
  events: PlotEvent[],
  chapters: Chapters,
) {
  const present = new Set(chapters.map((c) => c.id));
  const recorded = new Set(
    events
      .filter(
        (e) =>
          present.has(e.chapter) &&
          !e.rough &&
          !e.dropped &&
          e.lines.includes(line.id),
      )
      .map((e) => e.id),
  );
  const stages = (line.stages ?? []).map((stage) => {
    const done = stage.nodes.filter((n) => recorded.has(n.event)).length;
    return {
      stage,
      done,
      total: stage.nodes.length,
      complete: done > 0 && done === stage.nodes.length,
    };
  });
  return {
    stages,
    recorded,
    done: stages.reduce((n, s) => n + s.done, 0),
    total: stages.reduce((n, s) => n + s.total, 0),
    current: stages.find((s) => s.total && !s.complete)?.stage.id,
  };
}
