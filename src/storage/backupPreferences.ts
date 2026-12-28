import { cacheKey, replaceLooks, snapshotLooks } from "../appearance/appearanceStore";
import { parseShelf, shelfKey } from "../library/shelfModel";
import { prefsKey, readPrefs } from "../editor/editorPrefs";
import { readerLookKey, readAppearance } from "../edition/edition";
import { layoutKey } from "../appearance/layoutStore";
import { parseLayouts } from "../appearance/workspaceLayout";
import { checksKey, loadChecks } from "../proof/checkPacks";
import type { BackupGroup, PersonalData, RestorePlan } from "./backupTypes";

export async function snapshotPersonal(groups: BackupGroup[]) {
  const data: PersonalData = {};
  if (groups.includes("appearance")) data.appearance = await snapshotLooks();
  if (groups.includes("editor"))
    data.editor = {
      writing: readPrefs(localStorage.getItem(prefsKey)),
      reader: readAppearance(localStorage.getItem(readerLookKey)),
    };
  if (groups.includes("layout"))
    data.layout = parseLayouts(localStorage.getItem(layoutKey));
  if (groups.includes("shelf"))
    data.shelf = parseShelf(localStorage.getItem(shelfKey));
  if (groups.includes("checks"))
    data.checks = loadChecks(localStorage.getItem(checksKey));
  return data;
}
function changes(data: PersonalData) {
  const values = new Map<string, string>();
  const put = (key: string, value: unknown) =>
    values.set(key, JSON.stringify(value));
  if (data.shelf) put(shelfKey, data.shelf);
  if (data.layout) put(layoutKey, data.layout);
  if (data.checks) put(checksKey, data.checks);
  if (data.editor) {
    put(prefsKey, data.editor.writing);
    put(readerLookKey, data.editor.reader);
  }
  if (data.appearance) put(cacheKey, { ...data.appearance.current, image: "" });
  return values;
}
export async function finishRestore(
  ticket: string,
  plan: RestorePlan,
  old: PersonalData,
) {
  const values = changes(plan.personal);
  const previous = new Map<string, string | null>();
  let looksChanged = false;
  try {
    for (const [key, value] of values) {
      const before = localStorage.getItem(key);
      localStorage.setItem(key, value);
      previous.set(key, before);
    }
    if (plan.personal.appearance) {
      await replaceLooks(plan.personal.appearance);
      looksChanged = true;
    }
    if (!(await window.desk.backupCommit(ticket))) throw Error("恢复未完成。");
  } catch (error) {
    let failed = false;
    for (const [key, original] of [...previous].reverse())
      try {
        if (original === null) localStorage.removeItem(key);
        else localStorage.setItem(key, original);
      } catch {
        failed = true;
      }
    if (looksChanged && old.appearance)
      try {
        await replaceLooks(old.appearance);
      } catch {
        failed = true;
      }
    await window.desk.backupCancel(ticket).catch(() => {});
    throw Error(
      `${String(error)}\n${failed ? "部分设置未能回退，请从恢复点重新导入。" : "个人设置已回退。"}\n恢复点位于 ${plan.before}`,
    );
  }
}
