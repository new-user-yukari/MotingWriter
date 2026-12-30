import { TaskModel } from "../ai/models/TaskModel";
import { HelpTip } from "../tutorial/HelpTip";
import { toolTopics } from "../tutorial/helpTopics";
import { isDemoCourse } from "../tutorial/tutorialDemo";
import { courses, practiceStepKey, type Course } from "../tutorial/tutorial";
import {
  useState,
  useLayoutEffect,
  useEffectEvent,
  type ReactNode,
} from "react";
import { GraduationCap, BookOpen, Check } from "lucide-react";
import { plugins, type ToolView } from "./plugins";
import { toolIcons } from "./toolIcons";

// Only a practice writer and its own tools share this in-memory Chromium partition.
function PracticeHint({ course, id }: { course: Course; id: ToolView["id"] }) {
  const [step, setStep] = useState(() => {
    try {
      return Number(localStorage.getItem(practiceStepKey));
    } catch {
      return -1;
    }
  });
  useLayoutEffect(() => {
    function refresh(e: StorageEvent) {
      if (e.key === practiceStepKey) setStep(Number(e.newValue));
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  const info = courses[course],
    item = info.steps[step];
  const demo =
    isDemoCourse(course) && ["chat", "prompts", "draft"].includes(id);
  if (!demo && (!item || !info.steps.some((s) => s.tool === id))) return null;
  const hint =
    id === "prompts" && item?.event === "verifyPrompt"
      ? "已保存。关闭预设窗口，回到对话里再问一次。"
      : item?.hint;
  return (
    <div
      className="practiceHint"
      role="status"
      data-goal={item?.goal ?? item?.event ?? "return"}
    >
      <GraduationCap />
      <strong>
        {demo ? "教学演示 · 预写内容" : info.name}
        {item ? ` · ${step + 1}/${info.steps.length}` : ""}
      </strong>
      <span>
        {hint ??
          (demo && !item
            ? "不联网，不消耗 Token。"
            : "关闭此窗口，回到练习稿继续。")}
      </span>
    </div>
  );
}
export function ToolFrame({
  view,
  children,
  actions,
  footer,
  draft,
  onSave,
  onClose = () => window.close(),
}: {
  view: ToolView;
  children: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  draft?: boolean;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { id, chapter, book, status } = view;
  const title = plugins[id][1],
    Icon = toolIcons[id];
  const topic =
    view.creation && id === "chat"
      ? "create"
      : id === "chat" && view.chat?.thread.reading
        ? "readers"
        : toolTopics[id];
  const keydown = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "F1" && !e.isComposing && !e.repeat && !view.practiceCourse) {
      e.preventDefault();
      window.tool.tutorialCenter(topic);
      return;
    }
    if (e.key === "Escape" && document.querySelector(".mtHelpBox:popover-open"))
      return;
    if (
      e.isComposing ||
      e.defaultPrevented ||
      document.querySelector("dialog[open]")
    )
      return;
    if (e.ctrlKey && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (onSave) onSave();
      else window.tool.send({ type: "save" });
    }
    if (e.key === "Escape") onClose();
  });
  useLayoutEffect(() => {
    document.title = `${title} · 墨汀`;
    window.tool.present();
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);
  return (
    <div
      className="toolWindow"
      data-id={id}
      data-practice={!!view.practiceCourse}
    >
      <header>
        <div className="badge">
          <Icon />
        </div>
        <div className="heading">
          <h1>
            {title}
            {topic && !view.practiceCourse && <HelpTip topic={topic} />}
          </h1>
          <div title={[book, chapter].filter(Boolean).join(" / ")}>
            <BookOpen />
            <span>
              {book}
              {chapter && `　/　${chapter}`}
            </span>
          </div>
        </div>
        {id !== "chat" && !view.practiceCourse && (
          <TaskModel
            picker={view.modelPicker}
            disabled={
              !!(
                view.draft?.busy ||
                view.memory?.busy ||
                view.plot?.busy ||
                view.cast?.busy ||
                view.studio?.busy ||
                view.personas?.refining
              )
            }
          />
        )}
        {actions}
      </header>
      {view.practiceCourse && view.practiceCourse !== "basic" && (
        <PracticeHint course={view.practiceCourse} id={id} />
      )}
      <div className="body">{children}</div>
      <footer>
        <small className={status.includes("失败") ? "warning" : ""}>
          {status === "已保存" && <Check />}
          {draft && status === "已保存" ? "草稿已保存" : status}
        </small>
        {footer}
        <button className="close" onClick={onClose}>
          关闭
        </button>
      </footer>
    </div>
  );
}
