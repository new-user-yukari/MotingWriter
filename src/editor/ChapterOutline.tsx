import { useState } from "react";
import { ChevronDown, ChevronRight, Maximize2 } from "lucide-react";
import { count } from "./counts";
import type { Book } from "../library/shelf";
export function ChapterOutline({
  book,
  change,
  open,
}: {
  book: Book;
  change: () => void;
  open: () => void;
}) {
  const [collapsed, fold] = useState(localStorage.outline === "off"),
    [height, resize] = useState(Number(localStorage.outlineHeight) || 196);
  const key = "outline-" + book.chapters[book.index].id,
    value = book.tools?.[key] ?? "";
  return (
    <div className="chapterOutline">
      {!collapsed && (
        <div
          title="拖动调整目录与细纲高度"
          className="outlineGrip"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const size = Math.min(
              Math.max(
                95,
                e.currentTarget.parentElement!.getBoundingClientRect().bottom -
                  e.clientY -
                  44,
              ),
              Math.max(105, innerHeight - 440),
            );
            resize(size);
            localStorage.outlineHeight = String(size);
          }}
        />
      )}
      <header>
        <button
          aria-expanded={!collapsed}
          onClick={() => {
            fold(!collapsed);
            localStorage.outline = collapsed ? "on" : "off";
          }}
        >
          {collapsed ? <ChevronRight /> : <ChevronDown />}本章细纲
        </button>
        <small>{count(value)} 字</small>
        <button title="放大本章细纲" onClick={open}>
          <Maximize2 />
        </button>
      </header>
      {!collapsed && (
        <textarea
          key={key}
          aria-label="本章细纲"
          style={{ height }}
          value={value}
          placeholder="写下本章的场景、冲突和转折…"
          onChange={(e) => {
            (book.tools ??= {})[key] = e.target.value;
            change();
          }}
        />
      )}
    </div>
  );
}
