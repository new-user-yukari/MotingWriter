import { ScenarioPractice } from "./ScenarioPractice";
import { scenarioFor } from "./scenarios";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Feather,
  Library,
  Search,
  LifeBuoy,
  Gamepad2,
  Sparkles,
  PenLine,
  RotateCcw,
  Trash2,
  GraduationCap,
} from "lucide-react";
import { isDemoCourse } from "./tutorialDemo";
import { followAppearance } from "../appearance/appearanceStore";
import { MotingMark } from "../assets/MotingMark";
import {
  courses,
  courseIds,
  isCourse,
  type Course,
  type TutorialAction,
  type TutorialState,
} from "./tutorial";
import writing from "../../docs/screenshots/ai/chat-workspace.png";
import plot from "../../docs/screenshots/story/plot-hooks.png";
import revision from "../../docs/screenshots/revision/revision-desk.png";
import memory from "../../docs/screenshots/story/story-memory.png";
import backups from "../../docs/screenshots/library/backup-options.png";
import exportsImage from "../../docs/screenshots/editor/project-export.png";
import knowledge from "../../docs/screenshots/story/cast-knowledge.png";
import presets from "../../docs/screenshots/ai/preset-history.png";
import ai from "../../docs/screenshots/ai/ai-preview.png";
import { articles, searchGuide, matchesGuide } from "./guideContent";
import author from "../../docs/screenshots/leisure/author-center.png";
import fishing from "../../docs/screenshots/leisure/fishing-bite.png";
import room from "../../docs/screenshots/leisure/room-aquarium.png";
import market from "../../docs/screenshots/market/market-overview.png";
import contracts from "../../docs/screenshots/market/contracts-position.png";
import wallet from "../../docs/screenshots/bitcoin/btc-wallet.png";
import cards from "../../docs/screenshots/leisure/card-hall.png";
import serial from "../../docs/screenshots/publishing/serial-debut.png";
import press from "../../docs/screenshots/publishing/press-studio.png";
import "./guide.css";
const images: Record<string, string> = {
  writing,
  plot,
  revision,
  memory,
  backups,
  exportsImage,
  knowledge,
  presets,
  ai,
  author,
  fishing,
  room,
  market,
  contracts,
  wallet,
  cards,
  serial,
  press,
};

const sections = [
  ["新手入门", Compass],
  ["正文与修订", PenLine],
  ["人物与剧情", BookOpen],
  ["AI 与预设", Sparkles],
  ["作品与备份", Library],
  ["常见问题", LifeBuoy],
  ["休闲娱乐", Gamepad2],
  ["场景练习", GraduationCap],
] as const;
const sceneCategory = 7;
const readKey = "moting.guide.read.v1";
const sceneKey = "moting.guide.scenes.v1";
function loadRead(key: string): string[] {
  try {
    const a = JSON.parse(localStorage.getItem(key) || "[]");
    return articles
      .map((a) => a[0])
      .filter((id) => Array.isArray(a) && a.includes(id));
  } catch {
    return [];
  }
}
function Guide() {
  const [category, select] = useState(0),
    [query, search] = useState(""),
    [read, setRead] = useState(() => loadRead(readKey)),
    [completed, setCompleted] = useState(() => loadRead(sceneKey)),
    [current, choose] = useState("");
  const [selected, pick] = useState<Course>(() => {
    try {
      const key = localStorage.getItem("moting.guide.last");
      return isCourse(key) ? key : "basic";
    } catch {
      return "basic";
    }
  });
  const [states, update] = useState<Partial<Record<Course, TutorialState>>>({}),
    [busy, setBusy] = useState(false),
    [error, tell] = useState("");
  async function act(action: TutorialAction, course: Course) {
    if (action !== "status") setBusy(true);
    try {
      const next = await window.tutorial(action, course);
      update((prev) => ({ ...prev, [course]: next }));
      if (action !== "status") {
        if (action === "start" || action === "restart") {
          pick(course);
          try {
            localStorage.setItem("moting.guide.last", course);
          } catch {}
        }
        tell("");
      }
    } catch (e) {
      tell(
        e instanceof Error
          ? e.message.replace(/^.*Error: /, "")
          : "练习目录无法读取。",
      );
    } finally {
      if (action !== "status") setBusy(false);
    }
  }
  useEffect(() => {
    const refresh = () => courseIds.forEach((c) => void act("status", c));
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  useEffect(
    () =>
      window.onGuideTopic((topic) => {
        const article = articles.find((a) => a[0] === topic);
        if (article) {
          select(article[1]);
          search("");
          choose(topic);
        }
      }),
    [],
  );
  function finishScene() {
    if (completed.includes(current)) return;
    const next = [...completed, current];
    setCompleted(next);
    try {
      localStorage.setItem(sceneKey, JSON.stringify(next));
    } catch {
      tell("练习完成记录暂时只保留在当前窗口。");
    }
  }
  function mark(id: string) {
    const next = read.includes(id)
      ? read.filter((x) => x !== id)
      : [...read, id];
    setRead(next);
    try {
      localStorage.setItem(readKey, JSON.stringify(next));
    } catch {
      tell("阅读记录暂时只保留在当前窗口。");
    }
  }
  const key = query.trim().toLowerCase(),
    start = !category && !key;
  const practicing = !key && category === sceneCategory;
  const scene = scenarioFor(current);
  const result = key
    ? searchGuide(
        key,
        sections.map((section) => section[0]),
      )
    : articles.filter(([id, c]) =>
        practicing ? !!scenarioFor(id) : !category || category === c,
      );
  const item = articles.find((a) => a[0] === current);
  const matchCourse = key
    ? courseIds.find((id) =>
        matchesGuide(key, [
          courses[id].name,
          courses[id].title,
          courses[id].summary,
          ...courses[id].steps.map((l) => l.title),
        ]),
      )
    : undefined;
  const chosen = matchCourse ?? selected;
  const subject = courses[chosen],
    lessons = subject.steps,
    state = states[chosen];
  const step = state?.step ?? 0,
    complete = step === lessons.length;
  const showPractice =
    start ||
    !!matchCourse ||
    (!!key &&
      ["练习", "新手入门", "交互", "基础教程", "雾港纪事"].some((t) =>
        t.includes(key),
      ));
  return (
    <div className="guide">
      <aside>
        <h1>
          <MotingMark />
          教程中心
        </h1>
        <label>
          <Search />
          <input
            type="search"
            aria-label="搜索教程"
            placeholder="搜索教程或功能"
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter" && key && result.length) {
                choose(result[0][0]);
                e.currentTarget.blur();
              }
              if (e.key === "Escape") {
                search("");
                choose("");
              }
            }}
            value={query}
            onChange={(e) => {
              search(e.target.value);
              choose("");
            }}
          />
        </label>
        <nav>
          {[0, sceneCategory, 1, 2, 3, 4, 6, 5].map((i) => {
            const [name, Icon] = sections[i];
            return (
              <button
                key={name}
                aria-pressed={!key && i === category}
                onClick={() => {
                  select(i);
                  search("");
                  choose("");
                }}
              >
                <Icon />
                {name}
              </button>
            );
          })}
        </nav>
        <footer>
          <Check />
          已读 {read.length} / {articles.length} 篇
        </footer>
      </aside>
      <main key={current + category + query}>
        {error && <p role="alert">{error}</p>}
        {item ? (
          <article data-article={item[0]}>
            <button className="return" onClick={() => choose("")}>
              ← 返回列表
            </button>
            <small>{sections[item[1]][0]}</small>
            <h2>{item[2]}</h2>
            {scene && (
              <ScenarioPractice
                scene={scene}
                expanded={practicing || key === "场景练习"}
                onComplete={finishScene}
              />
            )}
            {isCourse(item[0]) && (
              <button
                className="primary articlePractice"
                disabled={busy}
                onClick={() => act("start", item[0] as Course)}
              >
                <GraduationCap />
                跟着练习 · {courses[item[0]].name}
              </button>
            )}
            <ol>
              {item[4].map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
            {item[5] && (
              <img alt={item[2] + "操作示例"} src={images[item[5]]} />
            )}
            <button
              className="primary readAction"
              onClick={() => mark(current)}
            >
              <Check />
              {read.includes(current) ? "标为未读" : "标为已读"}
            </button>
          </article>
        ) : (
          <>
            {showPractice && (
              <>
                <div className="practiceTabs" aria-label="选择练习">
                  {courseIds.map((id) => (
                    <button
                      data-course={id}
                      key={id}
                      disabled={busy}
                      aria-pressed={chosen === id}
                      onClick={() => {
                        pick(id);
                        if (matchCourse) {
                          select(0);
                          search("");
                        }
                      }}
                    >
                      {courses[id].name}
                      {states[id]?.step === courses[id].steps.length ? (
                        <Check aria-label="已完成" />
                      ) : states[id]?.exists ? (
                        <i title="进度已保存" />
                      ) : null}
                    </button>
                  ))}
                </div>
                <section>
                  <div className="illustration" aria-hidden="true">
                    <div />
                    <Feather />
                  </div>
                  <span>
                    <GraduationCap />
                    {isDemoCourse(chosen)
                      ? "离线教学演示"
                      : "交互练习"}　·　约 {subject.minutes} 分钟
                  </span>
                  <h2>{subject.title}</h2>
                  <p>
                    {!state?.exists
                      ? subject.summary
                      : complete
                        ? "已走完引导，可以继续探索练习稿。"
                        : `第 ${step + 1} / ${lessons.length} 步　${lessons[step].title}`}
                  </p>
                  <button
                    disabled={busy || !state}
                    className="start"
                    onClick={() => act("start", chosen)}
                  >
                    {!state?.exists
                      ? "开始练习"
                      : complete
                        ? "打开练习稿"
                        : "继续练习"}
                    <ArrowRight />
                  </button>
                </section>
                <div className="sample">
                  <small>
                    {isDemoCourse(chosen)
                      ? "预写内容 · 不联网 · 不消耗 Token"
                      : "单独保存 · 不计入统计 · 不调用 AI"}
                  </small>
                  {state?.exists && (
                    <>
                      <button
                        disabled={busy}
                        onClick={() => act("restart", chosen)}
                        title="保留稿件，从第一步开始"
                      >
                        从头学习
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => act("reset", chosen)}
                      >
                        <RotateCcw />
                        重置示例
                      </button>
                      <button
                        disabled={busy}
                        title="删除练习副本"
                        aria-label="删除练习副本"
                        onClick={() => act("remove", chosen)}
                      >
                        <Trash2 />
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
            <h3>
              {key ? "搜索结果" : start ? "全部教程" : sections[category][0]}
              <small>
                {practicing
                  ? `已完成 ${result.filter(([id]) => completed.includes(id)).length} / ${result.length} 组`
                  : `${result.length} 篇`}
              </small>
            </h3>
            {practicing && (
              <p>
                用《雾港纪事》的片段试选操作，看看会发生什么。选错可以重试，不会改动书稿或请求模型。
              </p>
            )}
            {!result.length && !showPractice && (
              <div className="noArticles">
                <p>没有找到匹配的文章。试试减少关键词，或用空格分开多个词。</p>
                {["备份", "缓存", "签到", "钓鱼", "AI 连接"].map((term) => (
                  <button key={term} onClick={() => search(term)}>
                    {term}
                  </button>
                ))}
              </div>
            )}
            {result.map(([id, c, title, subtitle]) => {
              const Icon = sections[c][1];
              const practice = practicing ? scenarioFor(id) : undefined;
              return (
                <button
                  className="articleLink"
                  data-article={id}
                  key={id}
                  onClick={() => choose(id)}
                >
                  <i>
                    <Icon />
                  </i>
                  <span>
                    <b>{practice?.name ?? title}</b>
                    <small>
                      {practice
                        ? `${practice.steps.length} 步 · `
                        : key
                          ? `${sections[c][0]} · `
                          : ""}
                      {subtitle}
                    </small>
                  </span>
                  {practicing
                    ? completed.includes(id) && <Check aria-label="已完成" />
                    : read.includes(id) && <Check aria-label="已读" />}
                  <ChevronRight />
                </button>
              );
            })}
          </>
        )}
      </main>
    </div>
  );
}
followAppearance();
createRoot(document.getElementById("root")!).render(<Guide />);
