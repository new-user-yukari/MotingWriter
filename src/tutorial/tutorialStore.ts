import fs from "node:fs";
import path from "node:path";
import { courses, isCourse, type Course, type TutorialState } from "./tutorial";
import { practiceBook } from "./practiceBook";

// Never accept an account, book ID or path from a tutorial window.
export function tutorialStore(account: string, course: Course = "basic") {
  if (!isCourse(course)) throw Error("无效的练习课程。");
  const lessons = courses[course].steps;
  const folder = course === "basic" ? "practice-v1" : `practice-v1-${course}`;
  const root = path.join(account, folder);
  const dir = path.join(root, "manuscript");
  const book = path.join(dir, "book.json");
  const progress = path.join(root, "progress");
  const stat = (p: string) => fs.lstatSync(p, { throwIfNoEntry: false });
  function check() {
    for (const p of [account, root, dir]) {
      const s = stat(p);
      if (s && !s.isDirectory()) throw Error("练习目录异常，未修改文件。");
    }
    for (const p of [book, progress]) {
      const s = stat(p);
      if (s && !s.isFile()) throw Error("练习文件异常。");
    }
  }
  function status(): TutorialState {
    check();
    const exists = !!stat(root);
    const n = stat(progress) ? Number(fs.readFileSync(progress, "utf8")) : 0;
    return {
      exists,
      step: Number.isInteger(n) && n >= 0 && n <= lessons.length ? n : 0,
    };
  }
  function advance(n: number) {
    check();
    if (!Number.isInteger(n) || n < 0 || n > lessons.length || !stat(book))
      throw Error("无法记录练习进度。");
    const tmp = progress + "." + crypto.randomUUID() + ".tmp";
    try {
      fs.writeFileSync(tmp, String(n), { flush: true, flag: "wx" });
      fs.renameSync(tmp, progress);
    } finally {
      if (stat(tmp)?.isFile()) fs.unlinkSync(tmp);
    }
  }
  function remove() {
    check();
    if (!stat(root)) return;
    if (
      path.dirname(fs.realpathSync(root)) !== fs.realpathSync(account) ||
      path.basename(fs.realpathSync(root)) !== folder
    )
      throw Error("请检查练习路径。");
    fs.rmSync(root, { recursive: true });
  }
  function prepare(restart = false) {
    check();
    if (!stat(root)) {
      const temp = fs.mkdtempDisposableSync(
        path.join(account, ".new-practice-"),
      );
      try {
        const dest = path.join(temp.path, "manuscript");
        fs.mkdirSync(dest);
        fs.writeFileSync(
          path.join(dest, "book.json"),
          JSON.stringify(practiceBook(course)),
          { flag: "wx", flush: true },
        );
        fs.renameSync(temp.path, root);
      } finally {
        temp.remove();
      }
    }
    if (!stat(book)) throw Error("未找到练习书稿。可在教程中心重置示例。");
    if (restart) advance(0);
    return root;
  }
  return { course, status, prepare, remove, advance };
}
