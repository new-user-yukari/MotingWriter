import { useId, useRef } from "react";
import { CircleHelp, ArrowUpRight } from "lucide-react";
import { helpTopics, type HelpTopic } from "./helpTopics";
import "./helpTip.css";

// A native popover keeps the explanation visible inside scrolling panels and modal dialogs.
export function HelpTip({ topic }: { topic: HelpTopic }) {
  const [name, detail] = helpTopics[topic];
  const id = useId(),
    box = useRef<HTMLSpanElement>(null);
  function close() {
    box.current?.hidePopover();
  }
  return (
    <span
      className="mtHelp"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape" && box.current?.matches(":popover-open")) {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      <button
        type="button"
        data-help={topic}
        aria-label={name + "帮助"}
        title={name + "帮助"}
        aria-controls={id}
        popoverTarget={id}
        onClick={(e) => {
          const panel = box.current;
          if (!panel) return;
          // Position before the next paint, after the browser has opened the popover.
          const r = e.currentTarget.getBoundingClientRect();
          requestAnimationFrame(() => {
            if (!panel.matches(":popover-open")) return;
            const x = Math.max(
              10,
              Math.min(r.left - 10, innerWidth - panel.offsetWidth - 10),
            );
            const y =
              r.bottom + panel.offsetHeight + 18 < innerHeight
                ? r.bottom + 8
                : Math.max(10, r.top - panel.offsetHeight - 8);
            Object.assign(panel.style, { left: `${x}px`, top: `${y}px` });
          });
        }}
      >
        <CircleHelp />
      </button>
      <span
        className="mtHelpBox"
        ref={box}
        popover="auto"
        id={id}
        role="region"
        aria-label={name}
      >
        <b>{name}</b>
        <span>{detail}</span>
        <button
          type="button"
          onClick={() => {
            close();
            (window.tool ?? window.desk).tutorialCenter(topic);
          }}
        >
          查看完整教程
          <ArrowUpRight />
        </button>
      </span>
    </span>
  );
}
