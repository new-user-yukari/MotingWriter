import { useLayoutEffect, useMemo, useReducer, useState } from "react";
import type { Answer, Drafts } from "./drafts";

const api = window.desk;

function session(book: string, chapter: string) {
  const state = {
    data: { active: "", versions: [] } as Drafts,
    loaded: false,
    blocked: false,
    busy: false,
    active: false,
    dirty: false,
    failed: false,
    timer: 0,
    save() {
      clearTimeout(state.timer);
      if (!state.dirty) return true;
      const ok = api.draftSave(book, chapter, state.data);
      state.failed = state.dirty = !ok;
      return ok;
    },
  };
  return state;
}

export function useDrafts(
  book: string,
  chapter: string,
  visible: boolean,
  flushDrafts: React.RefObject<() => boolean>,
) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [sessions] = useState(
    () => new Map<string, ReturnType<typeof session>>(),
  );
  const key = JSON.stringify([book, chapter]);
  const current = useMemo(
    () => sessions.get(key) ?? session(book, chapter),
    [book, chapter, key, sessions],
  );
  useLayoutEffect(() => {
    flushDrafts.current = () => {
      let ok = true;
      for (const entry of sessions.values()) if (!entry.save()) ok = false;
      if (!ok) redraw();
      return ok;
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (!flushDrafts.current()) event.preventDefault();
    };
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("beforeunload", unload);
      sessions.clear();
      flushDrafts.current = () => true;
    };
  }, [sessions, flushDrafts]);
  useLayoutEffect(() => {
    sessions.set(key, current);
    current.active = true;
    return () => {
      current.active = false;
      if (current.save() && !current.busy) sessions.delete(key);
    };
  }, [sessions, current, key]);
  useLayoutEffect(() => {
    if (!visible || current.loaded) return;
    const stored = api.draftLoad(book, chapter);
    current.loaded = true;
    current.blocked = stored === null;
    if (stored) current.data = stored;
    redraw();
  }, [book, chapter, current, visible]);
  const { data, blocked, failed, dirty } = current;
  const answer = data.versions.find((v) => v.token === data.active);
  function update(next: Drafts, deferred = false) {
    // A late response may finish after a chapter switch, but never write into a reopened book.
    if (blocked || !current.loaded || sessions.get(key) !== current) return;
    clearTimeout(current.timer);
    current.data = next;
    current.dirty = true;
    if (deferred)
      current.timer = window.setTimeout(() => {
        current.save();
        redraw();
      }, 400);
    else current.save();
    redraw();
  }
  function edit(text: string) {
    const { active, versions } = current.data;
    update(
      {
        active,
        versions: versions.map((v) =>
          v.token === active ? { ...v, text } : v,
        ),
      },
      true,
    );
  }
  function select(token: string) {
    const { versions } = current.data;
    if (versions.some((v) => v.token === token))
      update({ active: token, versions });
  }
  function discard() {
    const { active, versions } = current.data;
    const remaining = versions.filter((v) => v.token !== active);
    update({ active: remaining.at(-1)?.token ?? "", versions: remaining });
  }
  function add(version: Answer) {
    update({
      active: version.token,
      versions: [...current.data.versions, version],
    });
    return current.data.active === version.token && !current.failed;
  }
  function wait(busy: boolean) {
    if (sessions.get(key) !== current) return;
    current.busy = busy;
    if (!current.active && !busy && !current.dirty) sessions.delete(key);
    redraw();
  }
  function flush() {
    current.save();
    redraw();
  }
  return {
    answer,
    versions: data.versions,
    busy: current.busy,
    wait,
    blocked,
    failed,
    edit,
    select,
    discard,
    add,
    flush,
    status: blocked
      ? "本章草稿文件无法读取，已保护原文件。"
      : failed
        ? "草稿保存失败，请重试或复制备份。"
        : dirty
          ? "草稿保存中…"
          : "草稿已自动保存",
  };
}
