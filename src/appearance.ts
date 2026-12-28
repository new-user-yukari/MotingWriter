export const palettes = [
  { name: "浅色", paper: "#fffefa", accent: "#226854", selection: "#bbddcf" },
  { name: "深色", paper: "#20252e", accent: "#87cfbc", selection: "#415e75" },
  { name: "护眼", paper: "#e2efdd", accent: "#386343", selection: "#aacbad" },
  { name: "羊皮纸", paper: "#f5e7ca", accent: "#884f29", selection: "#e1bd84" },
];
export const anchors = [
  "左上",
  "居上",
  "右上",
  "居左",
  "居中",
  "居右",
  "左下",
  "居下",
  "右下",
];
export const defaultTheme = {
  paper: palettes[0].paper,
  accent: palettes[0].accent,
  selection: palettes[0].selection,
  font: "Microsoft YaHei UI",
  size: 14,
  image: "",
  opacity: 15,
  blur: 0,
  anchor: 4,
};
export type Theme = typeof defaultTheme;
export const maxThemeBytes = 2 * 1024 * 1024;
const hex = /^#[0-9a-f]{6}$/i;
const validNumber = (value: number, min: number, max: number) =>
  Number.isInteger(value) && value >= min && value <= max;
export function validFont(name: string) {
  return (
    typeof name === "string" &&
    /^[\p{L}\p{M}\p{N} ._-]{1,64}$/u.test(name) &&
    !!name.trim()
  );
}
export function parseTheme(value: unknown): Theme {
  if (!value || typeof value !== "object") throw Error("外观数据无效。");
  const { paper, accent, selection, font, size, image, opacity, blur, anchor } =
    value as Theme;
  if (
    ![paper, accent, selection].every(
      (c) => typeof c === "string" && hex.test(c),
    ) ||
    !validFont(font) ||
    !validNumber(size, 13, 17) ||
    !validNumber(opacity, 0, 40) ||
    !validNumber(blur, 0, 24) ||
    !validNumber(anchor, 0, 8) ||
    typeof image !== "string" ||
    image.length > maxThemeBytes - 2048 ||
    (image && !/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+=*$/.test(image))
  )
    throw Error("外观方案格式不正确，或背景图超出限制。");
  return {
    paper,
    accent,
    selection,
    font: font.trim(),
    size,
    image,
    opacity,
    blur,
    anchor,
  };
}
export function themeFile(data: unknown) {
  const file = data as {
    format: string;
    version: number;
    name: string;
    theme: unknown;
  };
  if (
    file?.format !== "LoreWeaverTheme" ||
    file.version !== 1 ||
    typeof file.name !== "string" ||
    !file.name.trim() ||
    file.name.length > 32 ||
    /[\x00-\x1f]/.test(file.name)
  )
    throw Error("请选择墨汀 外观方案 JSON。");
  return {
    format: file.format,
    version: 1,
    name: file.name.trim(),
    theme: parseTheme(file.theme),
  };
}
function components(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function lightness(hex: string) {
  const [r, g, b] = components(hex)
    .map((n) => n / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const x = lightness(a) + 0.05,
    y = lightness(b) + 0.05;
  return Math.max(x / y, y / x);
}
function mix(a: string, b: string, weight: number) {
  const end = components(b);
  return (
    "#" +
    components(a)
      .map((c, i) =>
        Math.round(c + (end[i] - c) * weight)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
function readable(foreground: string, background: string, minimum = 4.5) {
  const target = lightness(background) < 0.179 ? "#ffffff" : "#000000";
  for (let i = 0; i < 20; i++) {
    const result = mix(foreground, target, i / 20);
    if (contrast(result, background) >= minimum) return result;
  }
  return target;
}
export function colors({ paper, accent, selection }: Theme) {
  const dark = lightness(paper) < 0.179;
  const ink = readable(
    mix(dark ? "#f8fafc" : "#202326", accent, 0.14),
    paper,
    10,
  );
  const primary = readable(accent, paper, 5.2);
  const tint = (c: string, amount: number) => mix(paper, c, amount);
  // Keep mid-tone custom surfaces on the same side of the contrast threshold.
  const surface = (amount: number, tone = primary) => {
    const candidate = tint(tone, amount);
    return contrast(ink, candidate) >= 5.5
      ? candidate
      : mix(paper, dark ? "#000000" : "#ffffff", amount);
  };
  const secondary = readable(tint(ink, 0.66), paper, 5.5);
  const gain = readable(dark ? "#88d9af" : "#23694d", paper, 5.2);
  const danger = readable(dark ? "#ffa797" : "#a4402c", paper, 5.2);
  const gold = readable(dark ? "#efc580" : "#885b1f", paper, 5.2);
  const blue = readable(dark ? "#9fcbff" : "#365987", paper, 5.2);
  return {
    dark,
    tokens: {
      paper,
      ink,
      secondary,
      primary,
      selection,
      selected: readable(ink, selection),
      onPrimary: readable(paper, primary),
      field: dark ? surface(0.045, "#ffffff") : mix(paper, "#ffffff", 0.28),
      canvas: surface(0.04),
      rail: surface(0.075),
      soft: surface(0.11),
      hover: surface(0.19),
      line: tint(ink, 0.145),
      border: tint(ink, 0.26),
      edge: tint(primary, 0.56),
      gain,
      danger,
      gold,
      blue,
      warning: surface(0.12, gold),
      error: surface(0.105, danger),
      info: surface(0.1, blue),
    },
  };
}
