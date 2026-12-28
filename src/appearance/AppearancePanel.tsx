import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Check,
  Download,
  ImagePlus,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import {
  anchors,
  colors,
  defaultTheme,
  maxThemeBytes,
  palettes,
  parseTheme,
  themeFile,
  validFont,
  type Theme,
} from "./appearance";
import {
  activeLook,
  subscribeLook,
  applyLook,
  deleteLook,
  listLooks,
  readLook,
  storeLook,
} from "./appearanceStore";
import "./themePanel.css";

const fonts = [
  "Microsoft YaHei UI",
  "Microsoft YaHei",
  "DengXian",
  "SimSun",
  "KaiTi",
  "FangSong",
  "SimHei",
  "Segoe UI",
];
const labels = { paper: "界面底色", accent: "强调色", selection: "选区颜色" };
async function wallpaper(file: File) {
  if (
    !["image/webp", "image/jpeg", "image/png"].includes(file.type) ||
    file.size > 16 * 1024 * 1024
  )
    throw Error("请选择不超过 16 MB 的 PNG、JPG 或 WebP 图片。");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("图片无法读取，请尝试其他文件。");
  });
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.87, 0.72, 0.55, 0.38]) {
      const image = canvas.toDataURL("image/webp", quality);
      if (
        image.length < maxThemeBytes - 2048 &&
        image.startsWith("data:image/webp;base64,")
      )
        return image;
    }
    throw Error("图片压缩后仍过大，请缩小尺寸。");
  } finally {
    bitmap.close();
  }
}
async function importLook(file: File) {
  if (file.size > maxThemeBytes) throw Error("方案文件超过 2 MB。");
  const data = themeFile(JSON.parse(await file.text()));
  if (data.theme.image) {
    const preview = new Image();
    preview.src = data.theme.image;
    await preview.decode().catch(() => {
      throw Error("方案中的背景图片无法读取。");
    });
    if (Math.max(preview.naturalHeight, preview.naturalWidth) > 2560)
      throw Error("方案中的背景图片过大。");
  }
  return data;
}
export function AppearancePanel() {
  const look = useSyncExternalStore(subscribeLook, activeLook);
  const [font, setFont] = useState(look.font);
  const [names, setNames] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [notice, say] = useState("");
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  const picture = useRef<HTMLInputElement>(null),
    scheme = useRef<HTMLInputElement>(null);
  const { tokens } = colors(look);
  const key = name.trim();
  useEffect(() => {
    listLooks()
      .then(setNames)
      .catch(() => report("未能读取本机方案。"));
  }, []);
  async function task(fn: () => Promise<void>) {
    wait(true);
    say("");
    report("");
    try {
      await fn();
    } catch (e) {
      report(
        e instanceof SyntaxError
          ? "请选择有效的 JSON 文件。"
          : String(e).split("Error: ").at(-1) || "操作未完成。",
      );
    } finally {
      wait(false);
    }
  }
  function change(patch: Partial<Theme>) {
    const next = { ...activeLook(), ...patch };

    if (patch.font) setFont(next.font);
    say("");
    report("");
    void applyLook(next).catch(() =>
      report("本次外观更改无法保存。请检查本机存储空间。"),
    );
  }
  async function save(label: string, value: Theme) {
    if (
      !label ||
      (names.includes(label) && !confirm(`要替换已有方案「${label}」吗？`))
    )
      return false;
    await storeLook(label, parseTheme(value));
    setNames(await listLooks());
    setName(label);
    return true;
  }
  const chosen = palettes.find(
    (p) =>
      p.paper === look.paper &&
      p.accent === look.accent &&
      p.selection === look.selection,
  );
  return (
    <div className="lookPanel">
      <div className="lookBlock">
        <div className="lookHeading">
          <strong>界面配色</strong>
          <button
            type="button"
            className="lookReset"
            onClick={() => {
              change(defaultTheme);
              setName("");
            }}
          >
            <RotateCcw />
            恢复默认
          </button>
        </div>
        <div className="lookCards">
          {palettes.map((p) => (
            <button
              key={p.name}
              data-palette={p.name}
              aria-pressed={chosen === p}
              onClick={() =>
                change({
                  paper: p.paper,
                  accent: p.accent,
                  selection: p.selection,
                })
              }
            >
              <span
                className="lookSwatch"
                style={{ background: p.paper, color: p.accent }}
              >
                <span>文</span>
                <span style={{ background: p.selection }} />
              </span>
              <span>
                {p.name}
                {chosen === p && <Check />}
              </span>
            </button>
          ))}
        </div>
        <div className="lookColors">
          {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
            <label key={k}>
              {labels[k]}
              <input
                type="color"
                aria-label={labels[k]}
                value={look[k]}
                onChange={(e) => change({ [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        {tokens.primary !== look.accent && (
          <small>为保持文字清晰，强调色已自动调整明暗。</small>
        )}
        <div className="lookFonts">
          <label>
            界面字体
            <input
              list="lookFonts"
              maxLength={64}
              value={font}
              aria-label="界面字体"
              onChange={(e) => setFont(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing)
                  e.currentTarget.blur();
              }}
              onBlur={() => {
                if (validFont(font)) change({ font: font.trim() });
                else {
                  setFont(look.font);
                  report("请填写本机字体名称。");
                }
              }}
            />
          </label>
          <datalist id="lookFonts">
            {fonts.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
          <label>
            字号
            <select
              aria-label="界面字号"
              value={look.size}
              onChange={(e) => change({ size: +e.target.value })}
            >
              {[13, 14, 15, 16, 17].map((n) => (
                <option key={n} value={n}>
                  {n} px
                </option>
              ))}
            </select>
          </label>
        </div>
        <small>可输入本机字体名称。正文排版与连续阅读设置保持独立。</small>
      </div>
      <div className="lookBlock">
        <div className="lookHeading">
          <strong>写作背景</strong>
          <div className="lookActions">
            {look.image && (
              <button
                className="removeWallpaper"
                onClick={() => change({ image: "" })}
              >
                移除
              </button>
            )}
            <button disabled={busy} onClick={() => picture.current?.click()}>
              <ImagePlus />
              {look.image ? "更换图片" : "选择图片"}
            </button>
            <input
              hidden
              type="file"
              ref={picture}
              aria-label="导入背景图片"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file)
                  void task(async () =>
                    change({ image: await wallpaper(file) }),
                  );
              }}
            />
          </div>
        </div>
        <div className="lookPreview">
          <b>雾港纪事</b>
          <span>
            岸边的灯次第亮起，<span>第一艘渡船</span>正从雾里驶来。
          </span>
        </div>
        {look.image && (
          <div className="lookSliders">
            <label>
              不透明度 {look.opacity}%
              <input
                type="range"
                aria-label="背景不透明度"
                min={0}
                max={40}
                value={look.opacity}
                onChange={(e) => change({ opacity: +e.target.value })}
              />
            </label>
            <label>
              模糊 {look.blur} px
              <input
                type="range"
                aria-label="背景模糊"
                min={0}
                max={24}
                value={look.blur}
                onChange={(e) => change({ blur: +e.target.value })}
              />
            </label>
            <label>
              位置
              <select
                aria-label="背景位置"
                value={look.anchor}
                onChange={(e) => change({ anchor: +e.target.value })}
              >
                {anchors.map((v, i) => (
                  <option key={v} value={i}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>
      <div className="lookBlock">
        <div className="lookHeading">
          <strong>我的方案</strong>
          <div className="lookActions">
            <button disabled={busy} onClick={() => scheme.current?.click()}>
              <Upload />
              导入
            </button>
            <input
              hidden
              type="file"
              ref={scheme}
              aria-label="导入外观方案"
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file)
                  void task(async () => {
                    const data = await importLook(file);
                    if (await save(data.name, data.theme)) {
                      change(data.theme);
                      say("已导入并应用方案。");
                    }
                  });
              }}
            />
            <button
              className="exportLook"
              disabled={busy}
              onClick={() =>
                void task(async () => {
                  const file = themeFile({
                    format: "LoreWeaverTheme",
                    version: 1,
                    name: key || chosen?.name || "我的外观",
                    theme: look,
                  });
                  if (await window.desk.exportLook(file))
                    say("已导出当前外观。");
                })
              }
            >
              <Download />
              导出当前
            </button>
          </div>
        </div>
        <div className="lookActions">
          <input
            aria-label="方案名称"
            placeholder="输入方案名称"
            maxLength={32}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="saveLook"
            disabled={!key || busy}
            onClick={() =>
              void task(async () => {
                if (await save(key, look)) say("已保存当前外观。");
              })
            }
          >
            保存方案
          </button>
        </div>
        {names.length > 0 && (
          <div className="lookSaved">
            {names.map((label) => (
              <div key={label}>
                <button
                  data-look={label}
                  disabled={busy}
                  onClick={() =>
                    void task(async () => {
                      const saved = await readLook(label);
                      setName(label);
                      change(saved);
                      say("已应用「" + label + "」。");
                    })
                  }
                >
                  {label}
                </button>
                <button
                  title={"删除方案「" + label + "」"}
                  disabled={busy}
                  onClick={() =>
                    void task(async () => {
                      if (!confirm(`删除「${label}」？当前外观会保留。`))
                        return;
                      await deleteLook(label);
                      setNames(await listLooks());
                      if (key === label) setName("");
                      say("已删除方案。");
                    })
                  }
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
        )}
        <small>更改自动保存到本机当前账号。导出的 JSON 会包含背景图片。</small>
      </div>
      {(error || notice) && (
        <div className="lookNotice" role="status" data-error={!!error}>
          {error || notice}
        </div>
      )}
    </div>
  );
}
