import { TownError } from "../market/contracts";
import { dayMs, draw } from "../market/worldV2";

// Office rules v1. A saved entry is a complete roster at one change or bill.
// Verify each transition from the previous entry on load, never from wall time.
export const offices = [
  { name: "居家书房", seats: 1, rent: 0 },
  { name: "沿街工作室", seats: 3, rent: 6 },
  { name: "江景写字楼", seats: 6, rent: 16 },
] as const;
export const departments = ["编辑部", "印务部", "发行部"] as const;
export const duties = ["提升稿件质量", "降低首印成本", "增加两版需求"] as const;
export type Assignment = { id: number; dept: number };
export type TeamPlan = { room: number; staff: Assignment[]; repeat: number };
export type TeamRequest = TeamPlan & { type: "team"; day: number };
export type Bill = { wages: number; rent: number };
export type Shift = TeamPlan &
  Bill & {
    at: number;
    until: number;
    kind: "plan" | "renew" | "end" | "short" | "debt";
  };
export type Office = { version: 1; log: Shift[] };
export type Crew = {
  index: number;
  quality: number;
  discount: number;
  reach: number;
};
export const recruitmentDay = (at: number) => Math.floor(at / dayMs);
const names = [
  "清和",
  "言",
  "南乔",
  "景行",
  "舒",
  "知夏",
  "宁",
  "望舒",
  "清晖",
];
const surnames = [..."徐袁苏唐夏郑许白"];
export function employee(id: number) {
  if (!Number.isInteger(id) || id < 0 || id >= 72)
    throw new TownError("员工编号无效。");
  const specialty = Math.floor(id / 24),
    level = draw("press/staff/level", id) % 3;
  const points = departments.map((_, i) =>
    i === specialty
      ? 5 + level * 2
      : 2 + (draw("press/staff/skill/" + i, id) % 3),
  );
  return {
    id,
    name: surnames[id % 8] + names[Math.floor(id / 8)],
    specialty,
    level,
    points,
    wage: [4, 7, 10][level],
    genre: draw("press/staff/genre", id) % 6,
  };
}
export function applicants(day: number) {
  return departments.flatMap((_, i) => {
    const a = draw("press/jobs/a/" + i, day) % 24,
      b = (a + 1 + (draw("press/jobs/b/" + i, day) % 23)) % 24;
    return [employee(i * 24 + a), employee(i * 24 + b)];
  });
}
export function currentPlan(office?: Office): TeamPlan {
  const last = office?.log.at(-1);
  return {
    room: last?.room ?? 0,
    staff: last?.staff ?? [],
    repeat: last?.repeat ?? 0,
  };
}
export function charges(p: TeamPlan): Bill {
  if (
    !Number.isInteger(p.room) ||
    !offices[p.room] ||
    !Array.isArray(p.staff) ||
    p.staff.length > offices[p.room].seats
  )
    throw new TownError("办公场所无效或工位不足。");
  const counts = [0, 0, 0],
    ids = new Set<number>();
  let wages = 0;
  for (const a of p.staff) {
    if (
      !a ||
      ids.has(a.id) ||
      !Number.isInteger(a.dept) ||
      !departments[a.dept] ||
      ++counts[a.dept] > 2
    )
      throw new TownError("同一位员工只能任职一次，每个部门最多两人。");
    wages += employee(a.id).wage;
    ids.add(a.id);
  }
  return { wages, rent: offices[p.room].rent };
}
export const totalBill = (b: Bill) => b.wages + b.rent;
export function officeTotals(office?: Office) {
  const totals = { wages: 0, rent: 0 };
  for (const line of office?.log ?? []) {
    totals.wages += line.wages;
    totals.rent += line.rent;
  }
  return totals;
}
export const nextBill = (office?: Office) =>
  office?.log.at(-1)?.until || Infinity;
export function sameTeam(a: TeamPlan, b: TeamPlan) {
  return (
    a.room === b.room &&
    a.repeat === b.repeat &&
    a.staff.length === b.staff.length &&
    a.staff.every((x) =>
      b.staff.some((y) => x.id === y.id && x.dept === y.dept),
    )
  );
}
export function quoteTeam(
  previous: Shift | undefined,
  p: TeamPlan,
  at: number,
): Shift {
  const daily = charges(p),
    active = !!previous?.until;
  if (previous && at < previous.at)
    throw new TownError("当前时间早于上一笔人事记录，暂时不能调整团队。");
  if (active && at >= previous.until)
    throw new TownError("本期已结束，请重新核对团队费用。");
  const pool = new Set(applicants(recruitmentDay(at)).map((x) => x.id));
  const retained = new Set(previous?.staff.map((x) => x.id));
  let wages = 0;
  const staff = p.staff.map(({ id, dept }) => {
    if (!retained.has(id) && !pool.has(id))
      throw new TownError("应聘名单已更新，请重新选择。");
    if (!active || !retained.has(id)) wages += employee(id).wage;
    return { id, dept };
  });
  const rent = Math.max(
    0,
    daily.rent - (active ? offices[previous.room].rent : 0),
  );
  if (
    !Number.isInteger(p.repeat) ||
    (![0, 3, 7].includes(p.repeat) && p.repeat !== previous?.repeat)
  )
    throw new TownError("续费期数无效。");
  const until = totalBill(daily) ? (active ? previous.until : at + dayMs) : 0;
  if (!until && p.repeat) throw new TownError("单人经营无需续费。");
  if (
    (!previous && !until) ||
    (previous && (active || !until) && sameTeam(previous, p))
  )
    throw new TownError("经营方案没有变化。");
  return {
    kind: "plan",
    at,
    until,
    room: p.room,
    staff,
    repeat: p.repeat,
    wages,
    rent,
  };
}
function rollover(old: Shift, kind: Shift["kind"]): Shift {
  if (
    !old.until ||
    kind === "plan" ||
    !old.repeat !== (kind === "end") ||
    !["end", "short", "debt", "renew"].includes(kind)
  )
    throw new TownError("团队结算记录无效。");
  const at = old.until,
    paid = kind === "renew";
  return {
    kind,
    at,
    room: old.room,
    staff: old.staff,
    until: paid ? at + dayMs : 0,
    repeat: paid ? old.repeat - 1 : 0,
    ...(paid ? charges(old) : { wages: 0, rent: 0 }),
  };
}
export function changeTeam(
  office: Office | undefined,
  request: TeamRequest,
  at: number,
  ink: number,
  debt: number,
) {
  if (request.day !== recruitmentDay(at))
    throw new TownError("应聘名单已更新，请重新核对。");
  const previous = office?.log.at(-1),
    line = quoteTeam(previous, request, at);
  if (debt && (totalBill(line) || line.repeat))
    throw new TownError("请先还清合约欠款。仍可关闭续费。");
  if (totalBill(line) > ink) throw new TownError("墨水不足，经营方案未生效。");
  return {
    office: { version: 1 as const, log: [...(office?.log ?? []), line] },
    line,
  };
}
export function renewTeam(office: Office, ink: number, debt: number) {
  const old = office.log.at(-1)!;
  const line = rollover(
    old,
    !old.repeat
      ? "end"
      : debt
        ? "debt"
        : totalBill(charges(old)) > ink
          ? "short"
          : "renew",
  );
  return { office: { ...office, log: [...office.log, line] }, line };
}
export function validOffice(office?: Office) {
  if (office === undefined) return true;
  if (office?.version !== 1 || !Array.isArray(office.log) || !office.log.length)
    return false;
  let previous: Shift | undefined;
  for (const row of office.log) {
    if (
      !Number.isSafeInteger(row.at) ||
      Math.abs(row.at) > 8.64e15 - dayMs ||
      !Number.isInteger(row.repeat)
    )
      return false;
    const expected: Shift | undefined =
      row.kind === "plan"
        ? quoteTeam(previous, row, row.at)
        : previous && rollover(previous, row.kind);
    if (
      !expected ||
      !Array.isArray(row.staff) ||
      row.at !== expected.at ||
      row.until !== expected.until ||
      row.wages !== expected.wages ||
      row.rent !== expected.rent ||
      !sameTeam(expected, row)
    )
      return false;
    previous = row;
  }
  return true;
}
export function staffPoints(a: Assignment, genre: number) {
  const person = employee(a.id);
  return person.points[a.dept] + (person.genre === genre ? 2 : 0);
}
export function effect(
  staff: Assignment[],
  genre: number,
  index: number,
): Crew {
  const values = [0, 0, 0];
  for (const a of staff) values[a.dept] += staffPoints(a, genre);
  return {
    index,
    quality: values[0],
    discount: 2 * values[1],
    reach: 2 * values[2],
  };
}
export function crewAt(
  office: Office | undefined,
  at: number,
  genre: number,
  index = office?.log.length ?? 0,
) {
  const shift = office?.log[index - 1];
  if (!shift || !shift.staff.length || at < shift.at || at >= shift.until)
    return;
  return effect(shift.staff, genre, index);
}
export function validCrew(
  office: Office | undefined,
  at: number,
  genre: number,
  crew: Crew,
) {
  if (!crew || !Number.isSafeInteger(crew.index) || crew.index < 1)
    return false;
  const expected = crewAt(office, at, genre, crew.index),
    next = office?.log[crew.index];
  return (
    !!expected &&
    (!next || next.at >= at) &&
    expected.quality === crew.quality &&
    expected.discount === crew.discount &&
    expected.reach === crew.reach
  );
}
