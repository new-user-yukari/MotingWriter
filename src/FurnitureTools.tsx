import { useRef, type PointerEvent } from "react";
import { Move } from "lucide-react";
import {
  furniture,
  constrain,
  position,
  type Layout,
  type Offset,
  type Piece,
} from "./roomLayout";
export function FurnitureTools({
  layout,
  change,
}: {
  layout: Layout;
  change: (value: Layout) => void;
}) {
  const drag = useRef<{
    piece: Piece;
    start: Offset;
    client: Offset;
    pointer: number;
  } | null>(null);
  function start(e: PointerEvent<HTMLButtonElement>, piece: Piece) {
    if (e.button !== 0 || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      piece,
      start: position(layout, piece),
      client: { x: e.clientX, y: e.clientY },
      pointer: e.pointerId,
    };
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const frame = e.currentTarget.parentElement!.getBoundingClientRect();
    const x = d.start.x + ((e.clientX - d.client.x) * 1000) / frame.width,
      y = d.start.y + ((e.clientY - d.client.y) * 530) / frame.height;
    change({ ...layout, [d.piece]: constrain(d.piece, x, y) });
  }
  return (
    <div className="roomHandles">
      {(Object.keys(furniture) as Piece[]).map((piece) => {
        const {
            label,
            box: [x, y, w, h],
          } = furniture[piece],
          p = position(layout, piece);
        return (
          <button
            key={piece}
            data-piece={piece}
            aria-label={"移动" + label}
            style={{
              left: (x + p.x) / 10 + "%",
              top: (y + p.y) / 5.3 + "%",
              width: w / 10 + "%",
              height: h / 5.3 + "%",
            }}
            onPointerDown={(e) => start(e, piece)}
            onPointerMove={move}
            onPointerUp={(e) => {
              move(e);
              drag.current = null;
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 10 : 2;
              const dx =
                e.key === "ArrowLeft"
                  ? -step
                  : e.key === "ArrowRight"
                    ? step
                    : 0;
              const dy =
                e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
              if (dx || dy) {
                e.preventDefault();
                change({
                  ...layout,
                  [piece]: constrain(piece, p.x + dx, p.y + dy),
                });
              }
            }}
          >
            <span>
              <Move />
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
