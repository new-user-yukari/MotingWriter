import { useModelAccess } from "../ai/models/useModelAccess";
import { remoteHttp } from "../ai/models/modelEndpoint";
import { HelpTip } from "../tutorial/HelpTip";
import { MotingMark } from "../assets/MotingMark";
import { createPortal } from "react-dom";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  SlidersHorizontal,
  BookMarked,
  GraduationCap,
  ExternalLink,
} from "lucide-react";
import type { Book } from "./shelf";
import { AccountMenu } from "./AccountMenu";
import { ModelDialog } from "../ai/models/ModelDialog";
import { usePrompts } from "../ai/prompts/usePrompts";
import { usePersonas } from "../ai/prompts/usePersonas";
import { UsageButton } from "../ai/models/UsageButton";
import { defaultPreset } from "../ai/prompts/prompts";
import { builtInPersonas } from "../ai/prompts/personas";
import { collectMaterials, shelfReport, type ShelfPage } from "./shelfModel";
import { dayDate, type Scope } from "../editor/writingStats";
import { shelfLinks, pageLabel } from "./shelfLinks";
import { groupTitles, railGroups } from "../appearance/workspaceLayout";
import { useLayouts } from "../appearance/layoutStore";
const api = window.desk;
export function ShelfRail({
  page,
  author,
  collapsed,
  toggle,
  navigate,
  guard,
  counts,
}: {
  page: ShelfPage;
  author: boolean;
  collapsed: boolean;
  toggle: () => void;
  navigate: (key: ShelfPage) => void;
  guard: () => boolean;
  counts: Partial<Record<ShelfPage, number>>;
}) {
  const { current } = useLayouts();
  function link(key: ShelfPage) {
    const [label, Icon] = shelfLinks[key];
    return (
      <button
        key={key}
        className={"railItem " + (key === "archive" ? "toggleArchive" : "")}
        data-nav={key}
        title={label}
        aria-label={label}
        aria-current={page === key ? "page" : undefined}
        onClick={() => navigate(key)}
      >
        <Icon />
        <span>{label}</span>
        {!!counts[key] && <small>{counts[key]}</small>}
      </button>
    );
  }
  return (
    <div className="shelfRail" aria-label="书架侧边栏">
      <div className="railBrand">
        <div>
          <MotingMark size={32} />
          <b>
            墨汀<small>MoTing Writer</small>
          </b>
        </div>
        <button
          className="railToggle"
          aria-expanded={!collapsed}
          title={collapsed ? "展开侧边栏" : "收起侧边栏"}
          onClick={toggle}
        >
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </button>
      </div>
      <div className="railScroll" role="navigation" aria-label="书架导航">
        {railGroups(current, author).map(({ group, items }) => (
          <div className="railGroup" key={group} data-group={group}>
            <div className="railLabel">{groupTitles[group]}</div>
            {items.map(link)}
          </div>
        ))}
      </div>
      <div className="railFoot">
        <button
          className="railItem tutorialEntry"
          title="教程中心 (F1)"
          aria-label="教程中心"
          onClick={() => api.tutorialCenter()}
        >
          <GraduationCap />
          <span>教程中心</span>
        </button>
        {link("settings")}
        <AccountMenu canLeave={guard} />
      </div>
    </div>
  );
}
export function ModelManager() {
  const [config, update] = useState(() => api.config()),
    [editing, edit] = useState(false);
  const routes = [
    ["primary", "默认模型"],
    ["chat", "对话与试读"],
    ["creation", "小说创作"],
    ["summary", "记忆与对话摘要"],
    ["backup", "备用模型"],
  ] as const;
  return (
    <>
      <div className="hubTitle">
        <h1>
          模型管理
          <HelpTip topic="model" />
        </h1>
        <button className="primary configureModels" onClick={() => edit(true)}>
          <SlidersHorizontal />
          配置模型
        </button>
      </div>
      {config.damaged && (
        <p className="hubWarning">模型配置无法读取，已保护原文件。</p>
      )}
      <div className="hubColumns">
        <div className="hubPanel">
          <div className="hubPanelTop">
            <h3>接口配置</h3>
            <small>{config.profiles.length} 个配置</small>
          </div>
          {config.profiles.map((p) => (
            <div className="hubProfile" key={p.id}>
              <div className="hubPanelTop">
                <strong>{p.name}</strong>
                {config.routes.primary === p.id && <em>默认</em>}
              </div>
              <div>{p.model || "尚未配置模型"}</div>
              <small>
                {remoteHttp(p.url) && "HTTP 未加密 · "}
                {p.hasKey ? "已保存密钥" : "未设置密钥"} ·{" "}
                {p.streamUsage !== false ? "请求流式用量" : "不请求流式用量"}
              </small>
            </div>
          ))}
        </div>
        <div className="hubPanel">
          <h3>任务分配</h3>
          {routes.map(([key, label]) => {
            const p = config.profiles.find((v) => v.id === config.routes[key]);
            return (
              <div className="hubRoute" key={key}>
                <span>{label}</span>
                <strong>
                  {p ? p.name : key === "backup" ? "不启用" : "跟随默认"}
                </strong>
              </div>
            );
          })}
        </div>
      </div>
      <div className="hubPanel hubPanelTop">
        <h3>本账号用量</h3>
        <UsageButton api={api} />
      </div>
      <small className="hubHint">
        配置与写作台共用。修改接口、模型、生成参数或任务分配后，点「保存全部设置」生效。
      </small>
      {editing &&
        createPortal(
          <ModelDialog
            config={config}
            close={() => edit(false)}
            saved={update}
          />,
          document.body,
        )}
    </>
  );
}
export function SharedManager({
  books,
  kind,
}: {
  books: Book[];
  kind: "prompts" | "personas";
}) {
  const [id, pick] = useState("");
  const target = books.find((b) => b.id === id && !b.broken);
  return (
    <>
      <div className="hubTitle">
        <h1>{pageLabel(kind)}</h1>
        <button
          className="primary sharedEdit"
          onClick={() => api.openTool(kind)}
        >
          <ExternalLink />
          {kind === "prompts" ? "管理预设" : "管理人格"}
        </button>
      </div>
      <div className="hubPanel hubPanelTop assignScope">
        <label>
          应用范围
          <select
            aria-label="应用范围"
            value={id}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">仅管理本账号共享库</option>
            {books
              .filter((b) => !b.broken)
              .map((b, i) => (
                <option key={b.id} value={b.id}>
                  {i + 1} · {b.title}
                  {b.archived ? "（已归档）" : ""}
                </option>
              ))}
          </select>
        </label>
      </div>
      <SharedList key={kind + id} book={target} kind={kind} />
    </>
  );
}
function SharedList({
  book,
  kind,
}: {
  book?: Book;
  kind: "prompts" | "personas";
}) {
  const scope = book ?? { id: "shelf", title: "本账号共享库" };
  const [models, setModels] = useState(() => api.config());
  useModelAccess(models, setModels);
  const prompts = usePrompts(scope, "对话"),
    voices = usePersonas(scope, models);
  const prompt = kind === "prompts";
  const items = prompt
    ? prompts.presets.map((p) => ({
        id: p.id,
        name: p.name,
        detail: p.system,
        built: p.id === defaultPreset.id,
      }))
    : voices.library.personas.map((p) => ({
        id: p.id,
        name: p.name,
        detail: p.voice,
        built: builtInPersonas.some((b) => b.id === p.id),
      }));
  const selected = prompt ? prompts.preset.id : voices.persona.id;
  const error = prompt ? prompts.error : voices.error;
  return (
    <>
      <p className="hubHint">
        {book
          ? "点击「在本书使用」可更改这本作品的选择。"
          : "可直接新建、编辑和删除共享内容。选择一本作品后，可以为它指定要使用的条目。"}
        修改共享内容会影响已选用它的作品。
      </p>
      {error && <p className="hubWarning">{error}</p>}
      <div className="hubCards">
        {items.map((item) => (
          <div
            key={item.id}
            className="hubPanel hubShared"
            data-chosen={!!book && item.id === selected}
          >
            <div className="hubPanelTop">
              <strong>{item.name}</strong>
              <em>{item.built ? "内置" : "自定义"}</em>
            </div>
            <p>{item.detail || "使用默认语气"}</p>
            {book && (
              <button
                disabled={
                  item.id === selected ||
                  (prompt ? prompts.blocked : voices.locked)
                }
                onClick={() => {
                  if (prompt) prompts.update({ action: "select", id: item.id });
                  else voices.select(item.id);
                }}
              >
                {selected === item.id ? (
                  <>
                    <Check />
                    正在使用
                  </>
                ) : (
                  "在本书使用"
                )}
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
export function MaterialLibrary({
  books,
  open,
}: {
  books: Book[];
  open: (b: Book) => void;
}) {
  const materials = useMemo(() => collectMaterials(books), [books]);
  const [query, search] = useState(""),
    [kind, filter] = useState(""),
    [source, choose] = useState(""),
    [id, pick] = useState(""),
    [message, notice] = useState("");
  const rows = materials.filter(
    (m) =>
      (!source || m.book.id === source) &&
      (!kind || m.kind === kind) &&
      [m.title, m.content, m.book.title].some((v) =>
        v.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  const item = rows.find((v) => v.id === id) ?? rows[0];
  return (
    <>
      <div className="hubTitle">
        <h1>素材库</h1>
        <small>{rows.length} 条</small>
      </div>
      <div className="hubControls">
        <div className="search">
          <Search />
          <input
            type="search"
            placeholder="搜索素材或书名"
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <select
          aria-label="素材分类"
          value={kind}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">全部分类</option>
          {["世界观", "人物", "随笔"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select
          aria-label="素材来源"
          value={source}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">全部作品</option>
          {books
            .filter((b) => !b.broken)
            .map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
        </select>
      </div>
      {item ? (
        <div className="materialBrowser">
          <div className="materialList">
            {rows.map((v) => (
              <button
                key={v.id}
                aria-pressed={item === v}
                onClick={() => {
                  pick(v.id);
                  notice("");
                }}
              >
                <b>{v.title || "未命名"}</b>
                <small>
                  {v.kind} · {v.book.title}
                </small>
              </button>
            ))}
          </div>
          <div className="materialRead">
            <div className="hubPanelTop">
              <h3>{item.title || "未命名"}</h3>
              <button
                title="复制内容"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(item.content);
                    notice("已复制");
                  } catch {
                    notice("请选中文字后按 Ctrl+C 复制");
                  }
                }}
              >
                <Copy />
                复制
              </button>
            </div>
            <small>
              {item.kind} · 《{item.book.title}》
            </small>
            <p>{item.content || "暂无内容"}</p>
            <div className="hubPanelTop">
              <small>{message || "只读预览 · 不会自动引用到其他作品"}</small>
              <button onClick={() => open(item.book)}>
                打开原书
                <ArrowRight />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="emptyHub">
          <BookMarked />
          <b>{materials.length ? "没有匹配的素材" : "还没有已保存的素材"}</b>
          <small>在写作台保存的世界观、人物和随笔会按作品汇集到这里。</small>
        </div>
      )}
    </>
  );
}
const num = (n: number) => n.toLocaleString("zh-CN");
const signed = (n: number) => (n > 0 ? "+" : "") + num(n);
export function ShelfStats({
  books,
  day,
  open,
}: {
  books: Book[];
  day: string;
  open: (book: Book) => void;
}) {
  const [scope, setScope] = useState<Scope>("body"),
    [offset, move] = useState(0),
    [include, toggle] = useState(true),
    [picked, pick] = useState("");
  const date = dayDate(day);
  const month = new Date(date.getFullYear(), date.getMonth() + offset, 1);
  const result = useMemo(
    () =>
      shelfReport(
        include ? books : books.filter((b) => !b.archived),
        month,
        scope,
      ),
    [books, day, scope, offset, include],
  );
  const largest = Math.max(1, ...result.daily.map((d) => Math.abs(d.net)));
  const active = result.daily.find((d) => d.date === picked);
  return (
    <>
      <div className="hubTitle">
        <h1>
          写作统计
          <HelpTip topic="stats" />
        </h1>
        <div className="hubSwitch">
          {(["body", "rough", "both"] as const).map((k) => (
            <button
              key={k}
              aria-pressed={scope === k}
              onClick={() => setScope(k)}
            >
              {{ body: "正文", rough: "粗稿", both: "合计" }[k]}
            </button>
          ))}
        </div>
      </div>
      <div className="hubPanel">
        <div className="hubPanelTop">
          <div className="hubMonth">
            <button
              title="上个月"
              onClick={() => {
                move(offset - 1);
                pick("");
              }}
            >
              <ChevronLeft />
            </button>
            <b>
              {month.getFullYear()} 年 {month.getMonth() + 1} 月
            </b>
            <button
              title="下个月"
              disabled={offset === 0}
              onClick={() => {
                move(offset + 1);
                pick("");
              }}
            >
              <ChevronRight />
            </button>
            {offset !== 0 && (
              <button
                onClick={() => {
                  move(0);
                  pick("");
                }}
              >
                本月
              </button>
            )}
          </div>
          <label className="hubCheck">
            <input
              type="checkbox"
              checked={include}
              onChange={(e) => toggle(e.target.checked)}
            />
            包含归档作品
          </label>
        </div>
        <div className="hubFigures">
          {[
            ["本月净增", signed(result.net)],
            ["写入 / 删除", `${num(result.added)} / ${num(result.removed)}`],
            ["写作天数", `${result.days} 天`],
            [
              "码字时间",
              `${Math.floor(result.ms / 3600000)} 时 ${Math.floor(result.ms / 60000) % 60} 分`,
            ],
          ].map(([l, v]) => (
            <div key={l}>
              <small>{l}</small>
              <b data-minus={v.startsWith("-")}>{v}</b>
            </div>
          ))}
        </div>
        <div className="hubChart">
          {result.daily.map((d, i) => {
            const text = `${i + 1} 日 · ${d.active ? `净增 ${signed(d.net)} 字` : "无记录"}`;
            return (
              <button
                title={text}
                aria-label={text}
                aria-pressed={d.date === picked}
                key={d.date}
                onClick={() => pick(d.date)}
              >
                <span className="chartTrack">
                  {d.active && (
                    <span
                      data-sign={Math.sign(d.net)}
                      style={{
                        height:
                          Math.max(2, (Math.abs(d.net) / largest) * 48) + "%",
                      }}
                    />
                  )}
                </span>
                <small>{i + 1}</small>
              </button>
            );
          })}
        </div>
        <div className="hubPanelTop chartLegend">
          <small>绿色为净增，橙色为净减。多本书在同一天写作只计一天。</small>
          <b>
            {active
              ? `${dayDate(active.date).getDate()} 日 · ${active.active ? signed(active.net) + " 字" : "无记录"}`
              : "点击日期查看净增"}
          </b>
        </div>
      </div>
      <div className="hubPanel">
        <h3>各书明细</h3>
        <div className="reportRow reportHeader">
          <span>作品</span>
          <span>净增</span>
          <span>写入</span>
          <span>删除</span>
          <span>写作天数</span>
        </div>
        {result.rows.map(({ book, net, added, removed, days }) => (
          <button
            key={book.id}
            className="reportRow"
            onClick={() => open(book)}
          >
            <strong>
              {book.title}
              {book.archived ? " · 已归档" : ""}
            </strong>
            <b data-minus={net < 0}>{signed(net)}</b>
            <span>{num(added)}</span>
            <span>{num(removed)}</span>
            <span>{days}</span>
          </button>
        ))}
        {!result.rows.length && <p>暂无可统计的作品。</p>}
      </div>
    </>
  );
}
