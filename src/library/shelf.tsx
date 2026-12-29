import { HelpTip } from "../tutorial/HelpTip";
import { Welcome } from "../tutorial/TutorialTour";
import { MotingMark } from "../assets/MotingMark";
import { nextHammer, walletState } from "../bitcoin/wallet";
import { BTC, secondOf } from "../bitcoin/mountain";
import { btcHit } from "../market/contracts";
import { nextDeparture } from "../market/town";
import { clock, weekOf } from "../market/world";
import { unreadBadges, type AuthorView } from "../author/author";
import { badges, shelfFacts, emptyShelfFacts } from "../author/achievements";
import { nextReading } from "../publishing/serials";
import { SerialPage } from "../publishing/SerialPage";
import { nextSale } from "../publishing/press";
import { PressPage } from "../publishing/PressPage";
import { TownPage } from "../market/TownPage";
import { RoomPage } from "../leisure/RoomPage";
import { FishingPage } from "../leisure/FishingPage";
import { AuthorCenter } from "../author/AuthorCenter";
import { pageLabel } from "./shelfLinks";
import { useLayouts } from "../appearance/layoutStore";
import { startPage } from "../appearance/workspaceLayout";
import { BookSettings } from "../editor/BookSettings";
import {
  ShelfRail,
  ShelfStats,
  SharedManager,
  MaterialLibrary,
  ModelManager,
} from "./ShelfPages";
import {
  shelfKey,
  lastWriting,
  shelfBooks,
  parseShelf,
  defaultShelf,
  type ShelfPrefs,
  type BookPage,
  type ShelfPage,
} from "./shelfModel";
import "./shelfHub.css";
import { LibraryActions } from "./LibraryActions";
import { reasons } from "../revision/revisions";
import { todayWords } from "../editor/writingStats";
import { bookWords, useDayRollover } from "../editor/counts";
import { useState, useRef, useLayoutEffect, useMemo } from "react";
import {
  Trophy,
  Plus,
  Search,
  Pencil,
  Star,
  List,
  LayoutGrid,
  ChevronDown,
  LibraryBig,
  Archive,
  ArchiveRestore,
  FileUp,
  ImagePlus,
  X,
  ArrowRight,
} from "lucide-react";
import type { JSONContent } from "@tiptap/core";
import "./shelf.css";
export type Manuscript = { text: string; body: JSONContent };
export type Chapter = Manuscript & {
  stage?: import("../editor/chapterProgress").Stage;
  sealed?: boolean;
  id?: string;
  volume?: string;
  title: string;
  rough?: Manuscript;
};
export type Book = {
  revisionDesk?: import("../revision/reviewDesk").RevisionDesk;
  archived?: boolean;
  lastWrittenAt?: number;
  // Only present on a batch deletion checkpoint.
  removedIds?: string[];
  workOrigin?: string;
  batchEdit?: import("../ai/chat/batchWriting").BatchLog;
  workLog?: import("../ai/chat/workData").WorkLog[];
  quickEdits?: import("../ai/creation/quickEdits").QuickEdit[];
  cast?: import("../story/cast").Cast;
  plot?: import("../story/plot").PlotData;
  studio?: import("../story/studio").StudioData;
  memories?: import("../story/memory").Memories;
  tools?: Record<string, string>;
  collections?: import("../tools/plugins").Collections;
  writing?: import("../editor/writingStats").WritingLog;
  daily?: { date: string; baseline: number };
  roughDaily?: { date: string; baseline: number };
  id: string;
  title: string;
  cover?: string;
  summary?: string;
  tags?: string[];
  index: number;
  chapters: Chapter[];
  volumes?: import("../editor/directory").Volume[];
  style?: typeof import("../editor/directory").defaults;
  broken?: boolean;
};
async function thumbnail(file: File) {
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 720;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 480, 720);
  const ratio = Math.max(480 / img.width, 720 / img.height),
    w = img.width * ratio,
    h = img.height * ratio;
  ctx.drawImage(img, (480 - w) / 2, (720 - h) / 2, w, h);
  img.close();
  return canvas.toDataURL("image/jpeg", 0.88);
}
function BookProgress({ book }: { book: Book }) {
  const total = bookWords(book);
  return (
    <small className="bookProgress">
      {book.chapters.length} 章　全书 {total.toLocaleString()} 字<br />
      今日净增 {todayWords(book, total).toLocaleString()} 字
    </small>
  );
}
function Cover({ book }: { book: Book }) {
  return book.cover ? (
    <img className="jacket" alt="作品封面" src={book.cover} />
  ) : (
    <div
      className="jacket defaultCover"
      style={{
        backgroundColor: ["#305c54", "#414f6a", "#884c40", "#725671"][
          book.id.charCodeAt(book.id.length - 1) % 4
        ],
      }}
    >
      <MotingMark size={34} />
      <strong>{book.title || "未命名小说"}</strong>
      <small>MOTING</small>
    </div>
  );
}
function Details({
  initial,
  isNew,
  close,
  commit,
}: {
  initial: Book;
  isNew: boolean;
  close: () => void;
  commit: (book: Book) => void;
}) {
  const [book, set] = useState(initial),
    [tags, setTags] = useState(initial.tags?.join("，") || ""),
    [busy, wait] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    picker = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && book.title.trim())
            commit({
              ...book,
              title: book.title.trim(),
              tags: [
                ...new Set(
                  tags
                    .split(/[,，、;；\n]/)
                    .map((s) => s.trim())
                    .filter(Boolean),
                ),
              ],
            });
        }}
      >
        <header>
          <h3>{isNew ? "新建作品" : "编辑作品"}</h3>
          <button type="button" aria-label="取消" onClick={close}>
            <X />
          </button>
        </header>
        <div className="fields">
          <div>
            <Cover book={book} />
            <input
              hidden
              type="file"
              ref={picker}
              accept="image/jpeg,image/png,image/webp"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                wait(true);
                try {
                  const cover = await thumbnail(file);
                  set((b) => ({ ...b, cover }));
                } catch {
                  alert("图片无法读取，请换一张 JPG、PNG 或 WebP 图片。");
                } finally {
                  wait(false);
                }
              }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => picker.current?.click()}
            >
              <ImagePlus />
              {book.cover ? "更换封面" : "上传封面"}
            </button>
            {book.cover && (
              <button
                type="button"
                disabled={busy}
                onClick={() => set({ ...book, cover: undefined })}
              >
                移除封面
              </button>
            )}
            <small>居中裁剪为 2 ∶ 3</small>
          </div>
          <div>
            <label>
              书名
              <input
                autoFocus
                required
                name="title"
                value={book.title}
                placeholder="给故事起个名字"
                onChange={(e) => set({ ...book, title: e.target.value })}
              />
            </label>
            <label>
              简介
              <textarea
                name="summary"
                value={book.summary ?? ""}
                placeholder="写一段故事简介…"
                onChange={(e) => set({ ...book, summary: e.target.value })}
              />
            </label>
            <label>
              标签
              <input
                name="tags"
                placeholder="例如：奇幻，冒险，连载中"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
              />
            </label>
            <small>多个标签用逗号分隔</small>
          </div>
        </div>
        <div className="actions">
          {!isNew && (
            <label className="archiveChoice">
              <input
                type="checkbox"
                name="archived"
                checked={!!book.archived}
                onChange={(e) => set({ ...book, archived: e.target.checked })}
              />
              归档作品
            </label>
          )}
          <button type="button" onClick={close}>
            取消
          </button>
          <button disabled={busy || !book.title.trim()} className="primary">
            {isNew ? "创建作品" : "保存修改"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
function RecoverCopy({ id, add }: { id: string; add: (book: Book) => void }) {
  const [list] = useState(() => window.desk.versions(id) ?? []);
  const [key, select] = useState(list[0]?.key);
  const [source, preview] = useState(() =>
    key ? window.desk.version(id, key) : null,
  );
  const [done, finish] = useState(false);
  return (
    <div className="volume broken">
      <strong>原书稿缺失或无法读取</strong>
      <small>{id}.json</small>
      {list.length ? (
        <>
          <select
            aria-label="可恢复版本"
            value={key}
            onChange={(e) => {
              select(e.target.value);
              preview(window.desk.version(id, e.target.value));
              finish(false);
            }}
          >
            {list.map((v) => (
              <option key={v.key} value={v.key}>
                {v.label ? `★ ${v.label} · ` : ""}
                {new Date(v.at).toLocaleString("zh-CN")} · {reasons[v.reason]}
              </option>
            ))}
          </select>
          {source ? (
            <>
              <span>
                {source.title || "未命名小说"} · {source.chapters.length} 章
              </span>
              <button
                className="primary rescue"
                disabled={done}
                onClick={() => {
                  const copy = {
                    ...source,
                    id: "book-" + crypto.randomUUID(),
                    title: (source.title || "未命名小说") + "（恢复副本）",
                  };
                  if (!window.desk.save(copy.id, JSON.stringify(copy)))
                    return alert("无法保存副本，请检查书稿目录。");
                  add(copy);
                  finish(true);
                }}
              >
                {done ? "副本已加入书架" : "恢复为新作品"}
              </button>
            </>
          ) : (
            <small>此备份无法读取，请选择其他版本。</small>
          )}
        </>
      ) : (
        <small>未找到可用备份，请检查书稿目录。</small>
      )}
    </div>
  );
}
export function Shelf({
  welcome,
  open,
  blank,
}: {
  welcome: boolean;
  open: (book: Book, review?: boolean) => void;
  blank: (n: number) => Chapter;
}) {
  const day = useDayRollover();
  const [prefs, remember] = useState(() => {
    try {
      return parseShelf(localStorage.getItem(shelfKey));
    } catch {
      return defaultShelf;
    }
  });
  const { current: layout } = useLayouts();
  const [page, setPage] = useState<ShelfPage>(() =>
    startPage(layout, prefs.home),
  );
  const [books, setBooks] = useState<Book[]>(() => window.desk.load().books),
    [draft, edit] = useState<Book | null>(null),
    [search, find] = useState(""),
    [tag, filter] = useState("");
  const [selected, select] = useState(new Set<string>()),
    [notice, tell] = useState("");
  const [last, rescan] = useState(() => window.desk.lastSession());
  const leave = useRef(() => true),
    content = useRef<HTMLDivElement>(null);
  const favorites = new Set(prefs.favorites);
  const interrupted = books.find((b) => b.id === last.interrupted?.id);
  const library = ["home", "recent", "favorites", "archive"].includes(page);
  const managing = page === "manage";
  const current = managing
    ? books.filter((b) => !b.broken)
    : library
      ? shelfBooks(books, page as BookPage, prefs)
      : [];
  const tags = [...new Set(current.flatMap((b) => b.tags ?? []))];
  const visible = current.filter(
    (b) =>
      (!tag || b.tags?.includes(tag)) &&
      [b.title, b.summary, ...(b.tags ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const [authorView, setAuthor] = useState<AuthorView>({});
  const [toast, pop] = useState<string[]>([]);
  function showAuthor(view: AuthorView) {
    setAuthor(view);
    if (prefs.notifyBadges && view.unlocked?.length) pop(view.unlocked);
  }
  useLayoutEffect(() => {
    if (!toast.length) return;
    if (!prefs.author || !prefs.notifyBadges) {
      pop([]);
      return;
    }
    const timer = setTimeout(() => pop([]), 4400);
    return () => clearTimeout(timer);
  }, [toast, prefs.author, prefs.notifyBadges]);
  const newlyEarned = badges.filter((b) => toast.includes(b.id));
  const [sleeping, setSleeping] = useState(document.hidden);
  useLayoutEffect(() => {
    const update = () => setSleeping(document.hidden || !document.hasFocus());
    document.addEventListener("visibilitychange", update);
    window.addEventListener("blur", update);
    window.addEventListener("focus", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("blur", update);
      window.removeEventListener("focus", update);
    };
  }, []);
  const facts = useMemo(
    () => (prefs.author ? shelfFacts(books, day) : emptyShelfFacts),
    [books, day, prefs.author],
  );
  useLayoutEffect(() => {
    if (prefs.author) showAuthor(window.desk.author({ kind: "review", facts }));
  }, [prefs.author, facts]);
  const positions = authorView.data?.town?.contracts?.positions;
  const btc = positions?.find((p) => p.company === BTC);
  const stockPositions = positions?.filter((p) => p.company !== BTC);
  const checkedThrough = stockPositions?.length
    ? Math.min(...stockPositions.map((p) => p.through))
    : undefined;
  const nextExit = useMemo(
    () => nextDeparture(authorView.data?.town?.orders ?? []),
    [authorView.data?.town?.orders],
  );
  const auctionEnd = useMemo(
    () => nextHammer(walletState(authorView.data?.town?.wallet)),
    [authorView.data?.town?.wallet],
  );
  const saleDue = Math.min(
    nextSale(authorView.data?.town?.press),
    nextReading(authorView.data?.town?.serials),
  );
  const paidThrough = authorView.data?.town?.dividends?.through;
  const firstOrder = authorView.data?.town?.orders[0]?.tick;
  useLayoutEffect(() => {
    if (
      !prefs.author ||
      (firstOrder === undefined &&
        checkedThrough === undefined &&
        !btc &&
        !Number.isFinite(saleDue) &&
        !Number.isFinite(auctionEnd))
    )
      return;
    let scanned = btc?.through ?? 0;
    function check() {
      const at = Date.now(),
        tick = clock(at).tick,
        sec = secondOf(at);
      const settleBTC =
        btc &&
        sec > scanned &&
        (sec - btc.through >= 3600 ||
          btcHit(btc, scanned + 1, sec) !== undefined);
      if (!settleBTC) scanned = Math.max(scanned, sec);
      if (
        at >= saleDue ||
        at >= auctionEnd ||
        settleBTC ||
        tick >= nextExit ||
        (firstOrder !== undefined &&
          (paidThrough ?? weekOf(firstOrder)) < weekOf(tick)) ||
        (checkedThrough !== undefined && checkedThrough < tick)
      )
        showAuthor(window.desk.author({ kind: "settle" }));
    }
    const timer = setInterval(
      check,
      checkedThrough === undefined && !btc && !Number.isFinite(auctionEnd)
        ? 10000
        : 1000,
    );
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [
    paidThrough,
    firstOrder,
    checkedThrough,
    btc,
    nextExit,
    auctionEnd,
    saleDue,
    prefs.author,
  ]);
  const counts = {
    author: unreadBadges(authorView.data).length,
    home: books.filter((b) => !b.archived).length,
    favorites: books.filter((b) => !b.archived && favorites.has(b.id)).length,
    archive: books.filter((b) => b.archived).length,
  };
  function preference(v: Partial<ShelfPrefs>) {
    const next = { ...prefs, ...v };
    remember(next);
    try {
      localStorage.setItem(shelfKey, JSON.stringify(next));
    } catch {
      tell("本机偏好未能保存。");
    }
  }
  function star(ids: string[], value: boolean) {
    const updated = new Set(prefs.favorites);
    for (const id of ids)
      if (value) updated.add(id);
      else updated.delete(id);
    preference({ favorites: [...updated] });
  }
  function clear() {
    find("");
    filter("");
    select(new Set());
    tell("");
  }
  const [openRights, setOpenRights] = useState(false);
  const [pressTitle, selectPressTitle] = useState<string>();
  function navigate(key: ShelfPage, rights = false, title?: string) {
    if (page === key || !leave.current()) return;
    clear();
    rescan(window.desk.lastSession());
    setOpenRights(rights);
    selectPressTitle(title);
    setPage(key);
    content.current?.scrollTo(0, 0);
  }
  function refresh() {
    setBooks(window.desk.load().books);
    setPage("home");
    clear();
    rescan(window.desk.lastSession());
  }
  function batchArchive(value: boolean) {
    const targets = books.filter(
      (b) => !b.broken && selected.has(b.id) && !!b.archived !== value,
    );
    if (!targets.length) return;
    if (
      !confirm(
        `${value ? "归档" : "移回常用书架"} ${targets.length} 部作品？原稿和历史版本会保留。`,
      )
    )
      return;
    const failed = new Set<string>();
    for (const b of targets) {
      const updated = { ...b, archived: value };
      if (!window.desk.save(b.id, JSON.stringify(updated))) failed.add(b.id);
    }
    setBooks(window.desk.load().books);
    select(failed);
    tell(
      `已${value ? "归档" : "移回"} ${targets.length - failed.size} 部作品。${failed.size ? `另有 ${failed.size} 部保存失败，已保留勾选。` : ""}`,
    );
  }
  const heading = pageLabel(page);
  function create() {
    const volume = crypto.randomUUID();
    edit({
      volumes: [{ id: volume, title: "第1卷" }],
      title: "",
      id: "book-" + crypto.randomUUID(),
      index: 0,
      chapters: [{ ...blank(1), volume, id: crypto.randomUUID() }],
    });
  }
  return (
    <div
      className="shelf"
      data-collapsed={prefs.collapsed}
      data-sleeping={sleeping}
    >
      {newlyEarned.length > 0 && (
        <div className="achievementToast" role="status">
          <Trophy />
          <div>
            <strong>
              {newlyEarned.length === 1
                ? "解锁「" + newlyEarned[0].name + "」"
                : "解锁 " + newlyEarned.length + " 项成就"}
            </strong>
            <small>
              +{newlyEarned.reduce((s, b) => s + b.ink, 0)} 墨水 ·
              已存入作者中心
            </small>
          </div>
          <button aria-label="关闭成就通知" onClick={() => pop([])}>
            <X />
          </button>
        </div>
      )}
      {welcome && (
        <Welcome create={create} imports={() => navigate("imports")} />
      )}
      <ShelfRail
        author={prefs.author}
        {...{ page, navigate, counts }}
        collapsed={prefs.collapsed}
        toggle={() => preference({ collapsed: !prefs.collapsed })}
        guard={() => leave.current()}
      />
      <div className="shelfMain" ref={content}>
        <div className="collection" key={page}>
          {notice && (
            <div className="hubNotice" role="status">
              {notice}
            </div>
          )}
          {(library || managing) && (
            <>
              {last.interrupted && (
                <div className="safetyBanner">
                  <div>
                    <strong>上次写作未正常结束</strong>
                    <div>
                      《{interrupted?.title || "未能载入的作品"}》 ·{" "}
                      {new Date(last.interrupted.at).toLocaleString("zh-CN")}{" "}
                      打开。
                      {interrupted && !interrupted.broken
                        ? "请核对已保存的稿件和历史版本。"
                        : "请检查书架的可恢复版本或导入外部备份。"}
                    </div>
                  </div>
                  {!!interrupted && !interrupted.broken && (
                    <button
                      className="reviewSession"
                      onClick={() => open(interrupted, true)}
                    >
                      查看版本
                    </button>
                  )}
                  <button
                    onClick={() => {
                      window.desk.writingSession(
                        "dismiss",
                        last.interrupted!.id,
                      );
                      rescan(window.desk.lastSession());
                    }}
                  >
                    忽略
                  </button>
                </div>
              )}
              {last.warning && (
                <div className="safetyBanner">
                  <span>{last.warning}</span>
                  <button onClick={() => navigate("backups")}>查看设置</button>
                </div>
              )}
              <div className="tools hubTitle">
                <h1>{heading}</h1>
                <small>{visible.length} 部</small>
                <i />
                <div className="search">
                  <Search />
                  <input
                    type="search"
                    aria-label="搜索作品"
                    placeholder="搜索书名、简介或标签"
                    value={search}
                    onChange={(e) => {
                      find(e.target.value);
                      select(new Set());
                    }}
                  />
                </div>
                {library && (
                  <>
                    <button
                      className="shelfViewButton"
                      popoverTarget="shelfView"
                      aria-label="书架视图"
                      title="布局、排序和作品简介"
                    >
                      {prefs.list ? <List /> : <LayoutGrid />}视图
                      <ChevronDown />
                    </button>
                    <div
                      id="shelfView"
                      popover="auto"
                      className="quickPanel shelfView"
                      role="group"
                      aria-label="书架显示选项"
                    >
                      <strong>书架视图</strong>
                      <div
                        className="hubSwitch"
                        role="group"
                        aria-label="作品布局"
                      >
                        <button
                          aria-label="封面卡片"
                          aria-pressed={!prefs.list}
                          onClick={() => preference({ list: false })}
                        >
                          <LayoutGrid />
                          封面卡片
                        </button>
                        <button
                          aria-label="紧凑列表"
                          aria-pressed={prefs.list}
                          onClick={() => preference({ list: true })}
                        >
                          <List />
                          紧凑列表
                        </button>
                      </div>
                      {page === "recent" ? (
                        <small>
                          最近写作按正文或粗稿的修改时间排序，显示上次写作日期。
                        </small>
                      ) : (
                        <>
                          <label>
                            作品排序
                            <select
                              aria-label="作品排序"
                              value={prefs.sort}
                              onChange={(e) =>
                                preference({
                                  sort: e.target.value as ShelfPrefs["sort"],
                                })
                              }
                            >
                              <option value="original">原有顺序</option>
                              <option value="time">最近写作优先</option>
                              <option value="name">按书名</option>
                              <option value="length">正文字数从多到少</option>
                            </select>
                          </label>
                          <label>
                            显示作品简介
                            <input
                              type="checkbox"
                              name="showSummary"
                              checked={prefs.summary}
                              onChange={(e) =>
                                preference({ summary: e.target.checked })
                              }
                            />
                          </label>
                        </>
                      )}
                    </div>
                  </>
                )}
                <button className="primary add" onClick={create}>
                  <Plus />
                  新建作品
                </button>
              </div>
              {!!tags.length && (
                <div className="filters">
                  {["", ...tags].map((t) => (
                    <button
                      key={t}
                      className={tag === t ? "current" : ""}
                      onClick={() => {
                        filter(t);
                        select(new Set());
                      }}
                    >
                      {t || "全部"}
                    </button>
                  ))}
                </div>
              )}
              {managing && (
                <div className="hubPanel bookManager">
                  <div className="batchTools">
                    <label className="hubCheck">
                      <input
                        aria-label="全选当前结果"
                        type="checkbox"
                        checked={
                          !!visible.length &&
                          visible.every((b) => selected.has(b.id))
                        }
                        onChange={(e) =>
                          select(
                            new Set(
                              e.target.checked ? visible.map((b) => b.id) : [],
                            ),
                          )
                        }
                      />
                      已选 {selected.size} 部
                    </label>
                    <i />
                    <button
                      disabled={!selected.size}
                      onClick={() =>
                        star(
                          [...selected],
                          ![...selected].every((id) => favorites.has(id)),
                        )
                      }
                    >
                      <Star />
                      {selected.size &&
                      [...selected].every((id) => favorites.has(id))
                        ? "取消收藏"
                        : "收藏"}
                    </button>
                    <button
                      disabled={
                        !visible.some((b) => selected.has(b.id) && !b.archived)
                      }
                      className="batchArchive"
                      onClick={() => batchArchive(true)}
                    >
                      <Archive />
                      归档
                    </button>
                    <button
                      disabled={
                        !visible.some((b) => selected.has(b.id) && b.archived)
                      }
                      className="batchUnarchive"
                      onClick={() => batchArchive(false)}
                    >
                      <ArchiveRestore />
                      移回书架
                    </button>
                  </div>
                  {visible.map((b) => (
                    <div className="managerRow" key={b.id}>
                      <input
                        type="checkbox"
                        aria-label={`选择${b.title}`}
                        checked={selected.has(b.id)}
                        onChange={(e) => {
                          const set = new Set(selected);
                          if (e.target.checked) set.add(b.id);
                          else set.delete(b.id);
                          select(set);
                        }}
                      />
                      <button onClick={() => open(b)} className="managerTitle">
                        {favorites.has(b.id) && <Star />}
                        <b>{b.title || "未命名作品"}</b>
                      </button>
                      <small>{b.chapters.length} 章</small>
                      <small>{bookWords(b).toLocaleString()} 字</small>
                      <em>{b.archived ? "已归档" : "书架"}</em>
                      <button onClick={() => edit(b)}>
                        <Pencil />
                        编辑
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {library && (
                <div className="volumes" data-list={prefs.list}>
                  {visible.map((b) =>
                    b.broken ? (
                      <RecoverCopy
                        key={b.id}
                        id={b.id}
                        add={(copy) => setBooks((prev) => [...prev, copy])}
                      />
                    ) : (
                      <div className="volume" key={b.id}>
                        <button className="openBook" onClick={() => open(b)}>
                          <Cover book={b} />
                          <div className="info">
                            <strong title={b.title}>
                              {b.title || "未命名小说"}
                            </strong>
                            <BookProgress book={b} />
                            {page === "recent" ? (
                              <p>
                                上次写作 ·{" "}
                                {new Date(lastWriting(b)).toLocaleDateString(
                                  "zh-CN",
                                )}
                              </p>
                            ) : (
                              prefs.summary && <p>{b.summary || "暂无简介"}</p>
                            )}
                            <div className="chips">
                              {b.tags?.map((t) => (
                                <span key={t}>{t}</span>
                              ))}
                            </div>
                            <b>
                              进入写作 <ArrowRight />
                            </b>
                          </div>
                        </button>
                        <button
                          className="shelfStar"
                          aria-pressed={favorites.has(b.id)}
                          title={favorites.has(b.id) ? "取消收藏" : "收藏作品"}
                          onClick={() => star([b.id], !favorites.has(b.id))}
                        >
                          <Star />
                        </button>
                        <button
                          className="editBook"
                          title="编辑作品"
                          onClick={() => edit(b)}
                        >
                          <Pencil />
                          编辑
                        </button>
                      </div>
                    ),
                  )}
                </div>
              )}
              {!visible.length && (
                <div className="emptyHub">
                  <LibraryBig />
                  <b>
                    {search || tag
                      ? "没有匹配的作品"
                      : page === "favorites"
                        ? "还没有收藏作品"
                        : page === "recent"
                          ? "还没有写作记录"
                          : page === "archive"
                            ? "暂无归档作品"
                            : "创建你的第一部作品"}
                  </b>
                  <small>
                    {search || tag
                      ? "请更换关键词或标签。"
                      : page === "favorites"
                        ? "点击作品卡片上的星标即可收藏。"
                        : page === "recent"
                          ? "修改正文或粗稿后，作品会出现在这里。"
                          : page === "archive"
                            ? "在作品管理中勾选需要归档的作品。"
                            : "可以从空白书稿开始，也可以导入已有的 TXT、MTW 或旧版 LW 文件。"}
                  </small>
                  <div>
                    {search || tag ? (
                      <button onClick={clear}>清除筛选</button>
                    ) : page === "home" || managing ? (
                      <button onClick={() => navigate("imports")}>
                        <FileUp />
                        导入作品
                      </button>
                    ) : (
                      <button onClick={() => navigate("home")}>
                        返回我的书架
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
          {page === "serial" && prefs.author && (
            <SerialPage
              view={authorView}
              show={showAuthor}
              books={books}
              openPress={(title) => navigate("press", false, title)}
              author={() => navigate("author")}
            />
          )}
          {page === "press" && prefs.author && (
            <PressPage
              initialTitle={pressTitle}
              view={authorView}
              show={showAuthor}
              navigate={(key) => navigate(key, key === "town")}
            />
          )}
          {page === "town" && prefs.author && (
            <TownPage
              openRights={openRights}
              view={authorView}
              show={showAuthor}
              author={() => navigate("author")}
            />
          )}
          {page === "room" && prefs.author && (
            <RoomPage
              view={authorView}
              show={showAuthor}
              books={books}
              open={open}
              navigate={navigate}
            />
          )}
          {page === "fishing" && prefs.author && (
            <FishingPage
              view={authorView}
              show={showAuthor}
              author={() => navigate("author")}
            />
          )}
          {page === "author" && prefs.author && (
            <AuthorCenter
              key={day}
              day={day}
              facts={facts}
              view={authorView}
              show={showAuthor}
            />
          )}
          {page === "stats" && (
            <ShelfStats books={books} open={open} day={day} />
          )}
          {page === "resources" && (
            <MaterialLibrary books={books} open={open} />
          )}
          {page === "models" && <ModelManager />}
          {(page === "prompts" || page === "personas") && (
            <SharedManager books={books} kind={page} />
          )}
          {page === "imports" && (
            <>
              <div className="hubTitle">
                <h1>
                  导入作品
                  <HelpTip topic="export" />
                </h1>
              </div>
              <LibraryActions refresh={refresh} />
              <p className="hubHint">
                整库备份文件 .mtbak 和旧版 .lwbak 请在「备份管理」中恢复。
              </p>
            </>
          )}
          {(page === "backups" || page === "settings") && (
            <BookSettings
              backup={page === "backups"}
              books={books}
              close={() => navigate("home")}
              guard={leave}
              prefs={prefs}
              setPrefs={preference}
            />
          )}
        </div>
      </div>
      {draft && (
        <Details
          initial={draft}
          isNew={!books.includes(draft)}
          close={() => edit(null)}
          commit={(book) => {
            if (!window.desk.save(book.id, JSON.stringify(book)))
              return alert("保存失败，请检查书稿目录是否可写。");
            setBooks(
              books.includes(draft)
                ? books.map((b) => (b === draft ? book : b))
                : [...books, book],
            );
            clear();
            if (
              !books.includes(draft) ||
              (page === "archive" && !book.archived)
            )
              setPage("home");
            edit(null);
          }}
        />
      )}
    </div>
  );
}
