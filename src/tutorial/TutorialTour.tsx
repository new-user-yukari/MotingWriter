import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  FileUp,
  Feather,
  ChevronRight,
  GraduationCap,
  X,
  Minus,
} from "lucide-react";
import {
  courses,
  practiceStepKey,
  type Course,
  type LessonEvent,
} from "./tutorial";
import type { Book } from "../library/shelf";
import { reached } from "./practiceGoals";
import { plugins } from "../tools/plugins";
import { isDemoCourse } from "./tutorialDemo";
import { MotingMark } from "../assets/MotingMark";
import "./tutorial.css";

const api = window.desk;
export function Welcome({
  create,
  imports,
}: {
  create: () => void;
  imports: () => void;
}) {
  const [open, show] = useState(true),
    [busy, wait] = useState(false),
    [error, tell] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    ref.current?.showModal();
  }, []);
  async function start() {
    wait(true);
    try {
      await api.startTutorial();
      show(false);
    } catch {
      tell("无法打开练习，请检查账号目录的写入权限，或稍后从教程中心重试。");
      wait(false);
    }
  }
  if (!open) return null;
  return createPortal(
    <dialog
      ref={ref}
      className="mtWelcome"
      aria-labelledby="welcomeTitle"
      onCancel={() => show(false)}
    >
      <div className="mtWelcomeHead">
        <MotingMark size={46} />
        <h2 id="welcomeTitle">欢迎来到墨汀</h2>
        <p>从一封来信开始，或带上自己的故事。</p>
      </div>
      <button className="mtWelcomeChoice" disabled={busy} onClick={start}>
        <BookOpen />
        <span>
          <b>跟着《雾港纪事》练习</b>
          <small>约 5 分钟 · 练习单独保存，无需配置 AI</small>
        </span>
        <ChevronRight />
      </button>
      <button
        className="mtWelcomeChoice"
        disabled={busy}
        onClick={() => {
          show(false);
          imports();
        }}
      >
        <FileUp />
        <span>
          <b>导入已有作品</b>
          <small>从 TXT、MTW 或旧版 LW 文件继续写</small>
        </span>
        <ChevronRight />
      </button>
      <button
        className="mtWelcomeChoice"
        disabled={busy}
        onClick={() => {
          show(false);
          create();
        }}
      >
        <Feather />
        <span>
          <b>新建作品</b>
          <small>从空白的第一章开始</small>
        </span>
        <ChevronRight />
      </button>
      {error && <p role="alert">{error}</p>}
      <button className="mtSkip" disabled={busy} onClick={() => show(false)}>
        先逛逛书架，稍后按 F1 查看教程
      </button>
    </dialog>,
    document.body,
  );
}

function locate(target: string, card: HTMLElement) {
  const el = document.querySelector<HTMLElement>(target);
  const visible = el?.checkVisibility({ visibilityProperty: true });
  const r = visible ? el!.getBoundingClientRect() : null;
  const pad = 16,
    w = card.offsetWidth,
    h = card.offsetHeight;
  let x = innerWidth - w - pad,
    y = innerHeight - h - pad,
    spot;
  if (
    r &&
    r.width > 0 &&
    r.height > 0 &&
    r.right > 0 &&
    r.left < innerWidth &&
    r.bottom > 0 &&
    r.top < innerHeight
  ) {
    const left = Math.max(4, r.left - 4),
      top = Math.max(4, r.top - 4),
      right = Math.min(innerWidth - 4, r.right + 4),
      bottom = Math.min(innerHeight - 4, r.bottom + 4);
    spot = { left, top, width: right - left, height: bottom - top };
    const clamp = (v: number, max: number) =>
      Math.max(pad, Math.min(v, max - pad));
    if (right + w + 2 * pad <= innerWidth || left >= w + 2 * pad) {
      x = right + w + 2 * pad <= innerWidth ? right + pad : left - w - pad;
      y = clamp((top + bottom - h) / 2, innerHeight - h);
    } else if (bottom + h + pad * 2 <= innerHeight || top >= h + pad * 2) {
      x = clamp((left + right - w) / 2, innerWidth - w);
      y = bottom + h + pad * 2 <= innerHeight ? bottom + pad : top - h - pad;
    }
  }
  return { left: x, top: y, spot };
}
export function TutorialTour({
  initial,
  course,
  book,
  revision,
  save,
  chapters,
  noteTarget,
  prepare,
}: {
  initial: number;
  course: Course;
  book: Book;
  revision: number;
  save: () => boolean;
  chapters: number;
  noteTarget: string;
  prepare: (step?: LessonEvent) => void;
}) {
  const [step, move] = useState(initial),
    [hidden, hide] = useState(false),
    [warning, warn] = useState(false);
  const courseInfo = courses[course],
    lessons = courseInfo.steps;
  const item = lessons[step],
    event = item && "event" in item ? item.event : undefined;
  const target = event === "note" ? noteTarget : item?.target;
  const ref = useRef<HTMLDivElement>(null),
    [pos, setPos] = useState<ReturnType<typeof locate>>();
  function go(n: number) {
    warn(!api.tutorialStep(n));
    move(n);
  }
  useLayoutEffect(() => {
    if (hidden || !item) return;
    prepare(event);
  }, [step, hidden]);
  useLayoutEffect(() => {
    if (hidden || !item) return;
    const update = () => {
      if (ref.current) setPos(locate(target, ref.current));
    };
    const active = document.querySelector<HTMLElement>(target);
    active?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const observer = new ResizeObserver(update);
    if (active) observer.observe(active);
    if (ref.current) observer.observe(ref.current);
    update();
    window.addEventListener("resize", update);
    document.addEventListener("scroll", update, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      document.removeEventListener("scroll", update, true);
    };
  }, [target, step, hidden, chapters]);
  useLayoutEffect(() => {
    if (course === "basic") return;
    try {
      localStorage.setItem(practiceStepKey, hidden ? "-1" : String(step));
    } catch {
      /* the writer still shows instructions */
    }
  }, [course, step, hidden]);
  const achieved = !!item?.goal && reached(book, item.goal);
  const last = useRef({ step, achieved });
  useEffect(() => {
    const previous = last.current;
    last.current = { step, achieved };
    if (!hidden && previous.step === step && !previous.achieved && achieved) {
      if (save()) go(step + 1);
      else warn(true);
    }
  }, [step, revision, hidden, achieved]);
  const prev = useRef(chapters);
  useLayoutEffect(() => {
    if (!hidden && event === "chapter" && chapters > prev.current) go(step + 1);
    prev.current = chapters;
  }, [chapters]);
  useEffect(() => {
    function toggle(e: KeyboardEvent) {
      if (e.key === "F1" && !e.repeat) {
        e.preventDefault();
        hide((x) => !x);
      }
    }
    function action(e: Event) {
      if (!hidden && event && (e as CustomEvent).detail === event) go(step + 1);
    }
    const off = api.onTool((id, value) => {
      if (!hidden && value.type === "closed" && id === event) go(step + 1);
      if (
        !hidden &&
        course === "create" &&
        id === "draft" &&
        value.type === "demoCompared" &&
        event === "compare"
      )
        go(step + 1);
    });
    window.addEventListener("keydown", toggle);
    window.addEventListener("practice-action", action);
    return () => {
      off();
      window.removeEventListener("keydown", toggle);
      window.removeEventListener("practice-action", action);
    };
  }, [step, hidden]);
  return createPortal(
    hidden ? (
      <button className="mtResume" onClick={() => hide(false)}>
        <GraduationCap />
        练习 · {item ? "继续引导" : "已完成"} (F1)
      </button>
    ) : (
      <>
        {item && pos?.spot && <div className="mtTarget" style={pos.spot} />}
        <div
          className="mtCoach"
          ref={ref}
          data-step={step}
          style={
            item && pos
              ? { left: pos.left, top: pos.top }
              : { right: 18, bottom: 18 }
          }
        >
          <div className="mtCoachTop">
            <GraduationCap />
            {courseInfo.name}　{Math.min(step + 1, lessons.length)} /{" "}
            {lessons.length}
            <button title="收起引导 (F1)" onClick={() => hide(true)}>
              <Minus />
            </button>
            <button title="保存并退出练习" onClick={() => window.close()}>
              <X />
            </button>
          </div>
          <progress max={lessons.length} value={step} />
          {isDemoCourse(course) && (
            <small className="demoNotice">教学演示 · 预写内容 · 不联网</small>
          )}
          <div aria-live="polite">
            <b>{item?.title ?? `${courseInfo.name}练习已完成`}</b>
            <p>{item?.text ?? courseInfo.result}</p>
          </div>
          {item?.tool && !achieved && (
            <button
              className="mtPrimary mtOpenCourse"
              onClick={() => api.openTool(item.tool!)}
            >
              打开{plugins[item.tool][1]}
              <ChevronRight />
            </button>
          )}
          {warning && (
            <small role="alert">进度保存失败，请检查本机磁盘。</small>
          )}
          <div className="mtCoachBottom">
            <button disabled={!step} onClick={() => go(step - 1)}>
              上一步
            </button>
            {item ? (
              <button
                className={event || (item.goal && !achieved) ? "" : "mtPrimary"}
                onClick={() => go(step + 1)}
              >
                {event || (item.goal && !achieved)
                  ? "跳过此步"
                  : step === lessons.length - 1
                    ? "完成练习"
                    : "下一步"}
                <ChevronRight />
              </button>
            ) : (
              <button className="mtPrimary" onClick={() => window.close()}>
                退出练习
              </button>
            )}
          </div>
        </div>
      </>
    ),
    document.body,
  );
}
