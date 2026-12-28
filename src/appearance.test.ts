import assert from "node:assert/strict";
import test from "node:test";
import {
  colors,
  contrast,
  defaultTheme,
  palettes,
  parseTheme,
  themeFile,
} from "./appearance";

test("内置与自定义配色保持文字、主按钮和选区可读", () => {
  for (const input of [
    ...palettes,
    ...["#ffffff", "#010101", "#888888", "#777777", "#333333", "#e6d9ef"].map(
      (paper) => ({ paper, accent: paper, selection: paper }),
    ),
  ]) {
    const { tokens: t } = colors({ ...defaultTheme, ...input });
    for (const color of [
      t.ink,
      t.secondary,
      t.primary,
      t.gain,
      t.gold,
      t.danger,
      t.blue,
    ])
      assert.ok(contrast(color, t.paper) >= 4.5, `${color} on ${t.paper}`);
    for (const surface of [
      t.canvas,
      t.field,
      t.rail,
      t.hover,
      t.soft,
      t.warning,
      t.error,
      t.info,
    ])
      assert.ok(contrast(t.ink, surface) >= 4.5, `${t.ink} on ${surface}`);
    assert.ok(contrast(t.onPrimary, t.primary) >= 4.5);
    assert.ok(contrast(t.selected, t.selection) >= 4.5);
  }
});
test("方案往返只保留白名单字段，拒绝脚本、外链和无效参数", () => {
  const file = {
    format: "LoreWeaverTheme",
    version: 1,
    name: "书斋",
    theme: { ...defaultTheme, font: "思源宋体 SC", size: 17, blur: 12 },
  };
  assert.deepEqual(
    themeFile({
      ...file,
      account: "test",
      theme: { ...file.theme, secret: 1 },
    }),
    file,
  );
  for (const patch of [
    { font: 'a";background:red;' },
    { size: 0 },
    { size: 18 },
    { opacity: 42 },
    { blur: 2.1 },
    { anchor: 9 },
    { image: "https://example.org" },
    { image: "data:image/svg+xml,abc" },
    { accent: "var(--red)" },
    { paper: "#fff" },
    { selection: [] },
  ])
    assert.throws(() => parseTheme({ ...file.theme, ...patch }));
  for (const patch of [
    { version: 2 },
    { name: "  " },
    { format: "LW" },
    { name: "x".repeat(33) },
  ])
    assert.throws(() => themeFile({ ...file, ...patch }));
});
