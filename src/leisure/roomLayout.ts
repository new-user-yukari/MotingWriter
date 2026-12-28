// Displacements in the 1000 x 530 room viewBox. Keep the frame and controls reachable.
export const furniture = {
  books: { label: "书柜", box: [31, 73, 247, 365], bounds: [-26, 695, -4, 51] },
  awards: {
    label: "奖杯架",
    box: [718, 60, 241, 114],
    bounds: [-705, 30, -48, 138],
  },
  tank: {
    label: "水族箱",
    box: [707, 195, 269, 243],
    bounds: [-696, 18, -24, 52],
  },
  desk: {
    label: "书桌",
    box: [300, 211, 399, 265],
    bounds: [-280, 280, -24, 48],
  },
  rug: {
    label: "地毯",
    box: [199, 430, 601, 89],
    bounds: [-186, 186, -31, 10],
  },
  left: { label: "大盆栽", box: [0, 339, 115, 120], bounds: [0, 872, -42, 62] },
  right: {
    label: "小盆栽",
    box: [893, 359, 107, 97],
    bounds: [-880, 0, -40, 64],
  },
} as const;
export type Piece = keyof typeof furniture;
export type Offset = { x: number; y: number };
export type Layout = Partial<Record<Piece, Offset>>;
export function constrain(piece: Piece, x: number, y: number): Offset {
  const [minX, maxX, minY, maxY] = furniture[piece].bounds;
  return {
    x: Math.min(maxX, Math.max(minX, Math.round(x))),
    y: Math.min(maxY, Math.max(minY, Math.round(y))),
  };
}
export function validLayout(layout: Layout) {
  if (!layout || typeof layout !== "object" || Array.isArray(layout))
    return false;
  return Object.entries(layout).every(([id, p]) => {
    if (
      !Object.hasOwn(furniture, id) ||
      !p ||
      !Number.isInteger(p.x) ||
      !Number.isInteger(p.y)
    )
      return false;
    const bounded = constrain(id as Piece, p.x, p.y);
    return p.x === bounded.x && p.y === bounded.y;
  });
}
export function position(layout: Layout | undefined, id: Piece) {
  return layout?.[id] ?? { x: 0, y: 0 };
}
export function displacement(layout: Layout | undefined, id: Piece) {
  const p = position(layout, id);
  return { transform: `translate(${p.x / 10}%,${p.y / 5.3}%)` };
}
export function shift(layout: Layout | undefined, id: Piece) {
  const p = position(layout, id);
  return `translate(${p.x} ${p.y})`;
}
