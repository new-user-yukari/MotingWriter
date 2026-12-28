import { colors, defaultTheme, parseTheme, type Theme } from "./appearance";

// The editor and its child windows share the account's Electron session. Only
// cache the palette here: a tool window never needs to load the wallpaper.
export const cacheKey = "loreweaver.palette.v1";
function cached() {
  try {
    return parseTheme(JSON.parse(localStorage.getItem(cacheKey) || "null"));
  } catch {
    return defaultTheme;
  }
}
function paint(theme: Theme) {
  const { dark, tokens } = colors(theme);
  const root = document.documentElement;
  root.style.colorScheme = dark ? "dark" : "light";
  for (const [key, value] of Object.entries(tokens))
    root.style.setProperty("--lw-" + key, value);
  root.style.setProperty(
    "--lw-font",
    `"${theme.font}", "Microsoft YaHei UI", sans-serif`,
  );
  for (let i = 11; i <= 18; i++)
    root.style.setProperty(
      "--lw-size-" + i,
      Math.max(11, i + theme.size - 14) + "px",
    );
  root.style.setProperty("--lw-opacity", String(theme.opacity / 100));
  root.style.setProperty("--lw-blur", theme.blur + "px");
  root.style.setProperty(
    "--lw-position",
    `${(theme.anchor % 3) * 50}% ${Math.floor(theme.anchor / 3) * 50}%`,
  );
  if (theme.image !== paintedImage) {
    paintedImage = theme.image;
    root.toggleAttribute("data-wallpaper", !!theme.image);
    root.style.setProperty(
      "--lw-wallpaper",
      theme.image ? `url("${theme.image}")` : "none",
    );
  }
}
let paintedImage = "";
let current = cached();
paint(current);
export function followAppearance() {
  window.addEventListener("storage", (event) => {
    if (event.key === cacheKey || event.key === null) paint(cached());
  });
}

// Keep full images out of the synchronous preferences and book data. The empty
// key holds current settings, 0 its wallpaper. Named keys are snapshots.
let db: Promise<IDBDatabase> | undefined;
async function transaction<T>(
  mode: IDBTransactionMode,
  request: (s: IDBObjectStore) => IDBRequest<T>,
) {
  const database = await (db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("loreweaver.appearance", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("looks");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  }));
  return new Promise<T>((resolve, reject) => {
    const tx = database.transaction("looks", mode);
    const op = request(tx.objectStore("looks"));
    tx.oncomplete = () => resolve(op.result);
    tx.onabort = () => reject(tx.error);
  });
}
export const listLooks = async () =>
  (await transaction("readonly", (s) => s.getAllKeys())).filter(
    (key): key is string => typeof key === "string" && !!key,
  );
export const readLook = async (name: string) =>
  parseTheme(await transaction("readonly", (s) => s.get(name)));
export const storeLook = (name: string, value: Theme) =>
  transaction("readwrite", (s) => s.put(value, name));
export const deleteLook = (name: string) =>
  transaction("readwrite", (s) => s.delete(name));
const subscribers = new Set<() => void>();
export function subscribeLook(callback: () => void) {
  subscribers.add(callback);
  return () => {
    subscribers.delete(callback);
  };
}
function show(theme: Theme) {
  current = theme;
  paint(theme);
  for (const update of subscribers) update();
  try {
    localStorage.setItem(cacheKey, JSON.stringify({ ...theme, image: "" }));
  } catch {
    /* The full theme still lives in IndexedDB. */
  }
}
let storedImage = "";
export async function startAppearance() {
  const initial = current;
  try {
    const [stored, image] = await Promise.all([
      transaction("readonly", (s) => s.get("")),
      transaction("readonly", (s) => s.get(0)),
    ]);
    if (stored && initial === current) {
      const value = parseTheme({ ...stored, image: image ?? "" });
      storedImage = value.image;
      show(value);
    }
  } catch {
    /* Keep the cached palette available even if a record is damaged. */
  }
}
export function activeLook() {
  return current;
}
let pending: Theme | undefined;
let writing = false;
export async function applyLook(theme: Theme) {
  show(theme);
  pending = theme;
  if (writing) return;
  writing = true;
  try {
    // At most one extra image write is queued while dragging a slider.
    while (pending) {
      const value = pending;
      pending = undefined;
      await transaction("readwrite", (s) => {
        // Do not rewrite the picture for every change in opacity or blur.
        if (value.image !== storedImage) {
          if (value.image) s.put(value.image, 0);
          else s.delete(0);
        }
        return s.put({ ...value, image: "" }, "");
      });
      storedImage = value.image;
    }
  } finally {
    writing = false;
  }
}

// Read the active look and all named snapshots. The current look and
// its wallpaper are stored separately, named looks are independent snapshots.
export async function snapshotLooks() {
  const names = await listLooks();
  const [current, image, ...saved] = await Promise.all(
    ["", 0, ...names].map((key) => transaction("readonly", (s) => s.get(key))),
  );
  return {
    current: current
      ? parseTheme({ ...current, image: image ?? "" })
      : activeLook(),
    saved: names.map((name, i) => ({ name, theme: parseTheme(saved[i]) })),
  };
}
export async function replaceLooks(
  data: Awaited<ReturnType<typeof snapshotLooks>>,
) {
  await transaction("readwrite", (s) => {
    s.clear();
    for (const { name, theme } of data.saved) s.put(theme, name);
    if (data.current.image) s.put(data.current.image, 0);
    return s.put({ ...data.current, image: "" }, "");
  });
}
