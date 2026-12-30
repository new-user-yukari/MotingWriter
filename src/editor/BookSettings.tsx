import { HelpTip } from "../tutorial/HelpTip";
import { MotingMark } from "../assets/MotingMark";
import { useLayoutEffect, useState } from "react";
import {
  PanelsTopLeft,
  Palette,
  SlidersHorizontal,
  HardDrive,
  ShieldCheck,
  KeyRound,
  Info,
  X,
  FolderOpen,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { BackupPanel } from "../library/BackupPanel";
import type { ShelfPrefs } from "../library/shelfModel";
import type { Book } from "../library/shelf";
import type { Inspection } from "../storage/libraryHealth";
import type { Policy, SafetyAction } from "../storage/safety";
import { PasswordField } from "../library/AccountFields";
import "./bookSettings.css";
import { LayoutPanel } from "../appearance/LayoutPanel";
import { useLayouts } from "../appearance/layoutStore";
import { AppearancePanel } from "../appearance/AppearancePanel";
const api = window.desk;
const pages = [
  ["general", "书架偏好", SlidersHorizontal],
  ["appearance", "外观主题", Palette],
  ["layout", "自定义布局", PanelsTopLeft],
  ["health", "书库检查", ShieldCheck],
  ["space", "空间占用", HardDrive],
  ["code", "账号恢复", KeyRound],
  ["about", "关于软件", Info],
] as const;
type Page = (typeof pages)[number][0] | "backup";
type Data = Awaited<ReturnType<typeof api.settings>>;
function size(bytes: number) {
  if (!bytes) return "—";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1048576).toFixed(2) + " MB";
}
function issue(err: unknown) {
  return String(err).split("Error: ").at(-1) ?? "操作失败。";
}
export function BookSettings({
  books,
  close,
  backup,
  guard,
  prefs,
  setPrefs,
}: {
  books: Book[];
  close: () => void;
  backup: boolean;
  guard: React.RefObject<() => boolean>;
  prefs: ShelfPrefs;
  setPrefs: (v: Partial<ShelfPrefs>) => void;
}) {
  const { current: layout } = useLayouts();
  const [page, setPage] = useState<Page>(backup ? "backup" : "general"),
    [info, setInfo] = useState<Data>(),
    [policy, update] = useState<Policy>(),
    [dir, path] = useState("");
  const valid = books.filter((b) => !b.broken);
  const [id, choose] = useState(valid[0]?.id ?? ""),
    [busy, wait] = useState(false),
    [error, tell] = useState(""),
    [message, notify] = useState("");
  const [password, edit] = useState(""),
    [code, show] = useState(""),
    [inspection, report] = useState<Inspection>(),
    [space, measure] = useState<Inspection>();
  const dirty =
    !!info &&
    (dir !== info.directory ||
      JSON.stringify(policy) !== JSON.stringify(info.policy));
  function updatePolicy(value: Partial<Policy>) {
    if (policy) update({ ...policy, ...value });
    tell("");
    notify("");
  }
  async function action(request: SafetyAction) {
    wait(true);
    tell("");
    notify("");
    try {
      const result = await api.settings(request);
      if (request.action === "choose") {
        if (!result.cancelled) path(result.directory);
        return;
      }
      if (request.action === "folder") return;
      setInfo(result);
      update(result.policy);
      path(result.directory);
      if (result.error) tell(result.error);
      else if (request.action === "save") notify("备份设置已保存。");
      else if (request.action === "now") {
        if (result.result?.error) tell(result.result.error);
        else notify("已保存并校验完整作品。");
      }
    } catch (e) {
      tell(issue(e));
    } finally {
      wait(false);
    }
  }
  async function scan(deep: boolean) {
    wait(true);
    tell("");
    notify("");
    try {
      const result = await api.inspect(deep);
      if (deep) report(result);
      measure(result);
    } catch (e) {
      tell(issue(e));
    } finally {
      wait(false);
    }
  }
  function go(to: Page) {
    if (busy || to === page) return;
    if (code && !confirm("离开后将无法再次查看这份恢复码。已妥善保存？"))
      return;
    show("");
    edit("");
    setPage(to);
    notify("");
    tell("");
    if (to === "space" && !space) void scan(false);
  }
  function canLeave() {
    if (
      busy ||
      (code && !confirm("离开后将无法再次查看这份恢复码。已妥善保存？")) ||
      (dirty && !confirm("放弃尚未保存的备份设置？"))
    )
      return false;
    return true;
  }
  async function generate() {
    if (
      !password ||
      !confirm("生成新恢复码后，此账号以前的恢复码将立即失效。继续？")
    )
      return;
    wait(true);
    tell("");
    try {
      show(await api.recoveryCode(password));
      edit("");
    } catch (e) {
      tell(issue(e));
    } finally {
      wait(false);
    }
  }
  useLayoutEffect(() => {
    void action({ action: "info" });
  }, []);
  const title = (key: string) =>
    books.find((b) => b.id === key)?.title || key || "书架";
  const total = space?.books.reduce((sum, b) => sum + b.total, 0) ?? 0;
  useLayoutEffect(() => {
    guard.current = canLeave;
    return () => {
      guard.current = () => true;
    };
  });
  return (
    <div className="bookSettings" data-backup={backup}>
      <div className="hubTitle">
        <h1>
          {backup ? "备份管理" : "设置"}
          {backup && <HelpTip topic="backup" />}
        </h1>
        <button title="关闭设置" onClick={close} disabled={busy}>
          <X />
        </button>
      </div>
      {!backup && (
        <div className="safetyNav">
          {pages.map(([value, label, Icon]) => (
            <button
              key={value}
              data-page={value}
              disabled={busy}
              aria-pressed={value === page}
              onClick={() => go(value)}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="safetyMain">
        <div className="safetyBody" key={page}>
          {page === "layout" && (
            <LayoutPanel initial="shelf" leisureEnabled={prefs.author} />
          )}
          {page === "appearance" && <AppearancePanel />}
          {page === "general" && (
            <>
              <div className="prefBlock">
                <h3>打开书架时</h3>
                <label>
                  默认页面
                  <select
                    aria-label="默认页面"
                    value={prefs.home}
                    onChange={(e) =>
                      setPrefs({ home: e.target.value as ShelfPrefs["home"] })
                    }
                  >
                    <option value="home">我的书架</option>
                    <option
                      disabled={layout.hidden.includes("recent")}
                      value="recent"
                    >
                      最近写作
                      {layout.hidden.includes("recent") ? "（已隐藏）" : ""}
                    </option>
                    <option
                      disabled={layout.hidden.includes("favorites")}
                      value="favorites"
                    >
                      我的收藏
                      {layout.hidden.includes("favorites") ? "（已隐藏）" : ""}
                    </option>
                  </select>
                </label>
                {layout.hidden.includes(prefs.home) && (
                  <small>所选页面已隐藏，启动时先打开「我的书架」。</small>
                )}
                <label>
                  启用休闲娱乐（关闭后隐藏入口并暂停奖励，保留已有进度）
                  <input
                    type="checkbox"
                    name="enableAuthor"
                    checked={prefs.author}
                    onChange={(e) => setPrefs({ author: e.target.checked })}
                  />
                </label>
                <label>
                  解锁成就时显示角落通知
                  <input
                    type="checkbox"
                    name="notifyBadges"
                    disabled={!prefs.author}
                    checked={prefs.notifyBadges}
                    onChange={(e) =>
                      setPrefs({ notifyBadges: e.target.checked })
                    }
                  />
                </label>
              </div>
              <small>
                偏好自动保存在本机当前账号。可在书架顶部的「视图」调整排序、布局和简介。
              </small>
              <div className="prefBlock">
                <h3>本机书库</h3>
                <label>
                  <span className="prefPath">{info?.root}</span>
                  <button onClick={() => api.folder()}>
                    <FolderOpen />
                    打开目录
                  </button>
                </label>
              </div>
            </>
          )}
          {page === "backup" && info && policy && (
            <>
              <BackupPanel canLeave={canLeave} />
              <div className="safetyBox">
                <label className="safetyCheck">
                  <input
                    name="enabled"
                    type="checkbox"
                    checked={policy.enabled}
                    onChange={(e) =>
                      updatePolicy({ enabled: e.target.checked })
                    }
                  />
                  <b>自动备份为 .mtw 作品文件</b>
                </label>
                <small>
                  包含粗稿、私人对话和历史版本，文件未加密。建议使用另一块磁盘。
                </small>
                <div className="safetyRow">
                  <div className="safetyPath" title={dir}>
                    {dir || "尚未选择外部目录"}
                  </div>
                  <button
                    className="pickBackup"
                    disabled={busy}
                    onClick={() => action({ action: "choose" })}
                  >
                    <FolderOpen />
                    选择目录
                  </button>
                </div>
                <div className="safetyRow settingsInputs">
                  <label>
                    备份频率
                    <select
                      aria-label="备份频率"
                      value={policy.mode}
                      onChange={(e) =>
                        updatePolicy({ mode: e.target.value as Policy["mode"] })
                      }
                    >
                      <option value="daily">每天首次关闭作品时</option>
                      <option value="close">每次关闭作品时</option>
                      <option value="interval">按时间间隔</option>
                    </select>
                  </label>
                  {policy.mode === "interval" && (
                    <label>
                      间隔（分钟）
                      <input
                        type="number"
                        name="minutes"
                        min={1}
                        max={1440}
                        value={policy.minutes || ""}
                        onChange={(e) =>
                          updatePolicy({ minutes: Number(e.target.value) })
                        }
                      />
                    </label>
                  )}
                  <label>
                    每部保留（份）
                    <input
                      type="number"
                      name="keep"
                      min={1}
                      max={365}
                      value={policy.keep || ""}
                      onChange={(e) =>
                        updatePolicy({ keep: Number(e.target.value) })
                      }
                    />
                  </label>
                </div>
                <div className="safetyRow checks">
                  <label className="safetyCheck">
                    <input
                      name="changed"
                      type="checkbox"
                      checked={policy.changed}
                      onChange={(e) =>
                        updatePolicy({ changed: e.target.checked })
                      }
                    />
                    仅在内容变化时备份
                  </label>
                  <label className="safetyCheck">
                    <input
                      name="notify"
                      type="checkbox"
                      checked={policy.notify}
                      onChange={(e) =>
                        updatePolicy({ notify: e.target.checked })
                      }
                    />
                    备份失败时提醒
                  </label>
                </div>
                <small>
                  只清理本账号在此目录生成的自动备份。手动备份单独保留。
                </small>
                <div className="safetyRow">
                  <button
                    disabled={busy || !info.directory || dirty}
                    onClick={() => action({ action: "folder" })}
                  >
                    打开备份目录
                  </button>
                  <button
                    className="primary saveBackup"
                    disabled={!dirty || busy || !!info.error}
                    onClick={() =>
                      action({ action: "save", policy, directory: dir })
                    }
                  >
                    保存设置
                  </button>
                </div>
              </div>
              <div className="safetyRow">
                <select
                  aria-label="备份作品"
                  value={id}
                  onChange={(e) => choose(e.target.value)}
                >
                  {valid.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
                <button
                  className="backupNow"
                  disabled={busy || !id || !dir || dirty || !!info.error}
                  onClick={() => action({ action: "now", id })}
                >
                  立即备份
                </button>
              </div>
              <div className="safetyRow">
                <b>备份记录</b>
                <small>最近 {info.log.length} 条</small>
              </div>
              {!info.log.length && (
                <small>保存目录后，可选择作品立即备份。</small>
              )}
              {info.log.map((item, i) => (
                <div className="backupLog" key={i}>
                  <div className="safetyRow">
                    {item.error ? <AlertCircle /> : <CheckCircle2 />}
                    <b>{item.title}</b>
                    <small>
                      {item.manual ? "手动" : "自动"} ·{" "}
                      {new Date(item.at).toLocaleString("zh-CN")}
                    </small>
                  </div>
                  <small
                    title={item.file}
                    className={item.error ? "healthAlert" : ""}
                  >
                    {item.error || item.file?.split(/[\\/]/).at(-1)}
                  </small>
                </div>
              ))}
            </>
          )}
          {page === "health" && (
            <>
              <div className="safetyBox">
                <b>检查当前账号的书库</b>
                <p>
                  核对书稿、目录、人物与剧情关联、批注、摘要、对话、草稿和历史版本。只报告问题，不修改文件，也不会发送
                  AI 请求。
                </p>
                <div className="safetyRow">
                  <small>
                    {inspection
                      ? new Date(inspection.at).toLocaleString("zh-CN")
                      : "包含已归档作品"}
                  </small>
                  <button
                    className="primary runCheck"
                    disabled={busy}
                    onClick={() => scan(true)}
                  >
                    <RefreshCw />
                    {busy ? "检查中…" : inspection ? "重新检查" : "开始检查"}
                  </button>
                </div>
              </div>
              {inspection && (
                <>
                  <strong className="healthSummary">
                    已检查 {inspection.books.length} 部作品 · {inspection.files}{" "}
                    个文件 ·{" "}
                    {inspection.issues.length
                      ? `${inspection.issues.length} 项需核对`
                      : "未发现异常"}
                  </strong>
                  {Array.from(new Set(inspection.issues.map((i) => i.id))).map(
                    (key) => {
                      const findings = inspection.issues.filter(
                        (i) => i.id === key,
                      );
                      return (
                        <details open key={key} className="healthDetails">
                          <summary>
                            {title(key)} · {findings.length} 项
                          </summary>
                          {findings.map((i, j) => (
                            <div key={j}>
                              <b>{i.group}</b>
                              {i.detail}
                            </div>
                          ))}
                        </details>
                      );
                    },
                  )}
                </>
              )}
            </>
          )}
          {page === "space" && (
            <>
              <div className="safetyRow">
                <strong>
                  {space
                    ? `${space.books.length} 部作品 · ${size(total)}`
                    : "正在统计…"}
                </strong>
                <button disabled={busy} onClick={() => scan(false)}>
                  <RefreshCw />
                  刷新
                </button>
              </div>
              <small>
                按本机文件大小统计，包含归档作品。书稿含正文、粗稿和设定，不含外部备份和共享预设。
              </small>
              {space?.books.map((b) => (
                <div key={b.id} className="spaceRow">
                  <div className="safetyRow">
                    <b>{title(b.id)}</b>
                    <strong>{size(b.total)}</strong>
                  </div>
                  <div className="spaceBar">
                    {(
                      ["manuscript", "versions", "chats", "drafts"] as const
                    ).map((k) => (
                      <span
                        key={k}
                        style={{
                          width: `${(b[k] * 100) / Math.max(1, b.total)}%`,
                        }}
                      />
                    ))}
                  </div>
                  <div className="spaceLabels">
                    <span>书稿 {size(b.manuscript)}</span>
                    <span>版本 {size(b.versions)}</span>
                    <span>对话 {size(b.chats)}</span>
                    <span>草稿 {size(b.drafts)}</span>
                  </div>
                </div>
              ))}
              {!!space?.issues.length && (
                <small>部分文件无法统计，请运行书库检查。</small>
              )}
            </>
          )}
          {page === "code" && (
            <>
              <div className="safetyBox">
                <b>本地账号恢复码</b>
                <p>
                  忘记密码时，在登录页选择「忘记密码」，输入账号名和恢复码即可设置新密码。每份恢复码仅可使用一次。
                </p>
                <small>
                  重新生成、修改或重置密码后，旧码会失效。恢复码只用于本机账号，不会随作品和书库备份导出。
                </small>
              </div>
              {code ? (
                <>
                  <b>请现在把恢复码保存到安全的位置</b>
                  <output className="recoveryOutput">{code}</output>
                  <small>
                    关闭后无法再次查看。拿到恢复码的人可以重置这个账号的密码。
                  </small>
                </>
              ) : (
                <>
                  <PasswordField
                    name="recoveryPassword"
                    label="验证当前密码"
                    value={password}
                    change={edit}
                  />
                  <button
                    className="primary generateRecovery"
                    disabled={busy || !password}
                    onClick={generate}
                  >
                    生成新恢复码
                  </button>
                </>
              )}
            </>
          )}
          {page === "about" && (
            <>
              <div className="safetyBox">
                <strong className="safetyLogo">
                  <MotingMark size={36} />
                  墨汀 · MoTing Writer　v{info?.version}
                </strong>
                <p>本地小说编辑器 · 书稿与账号保存在这台电脑上。</p>
                <p>Copyright © 2026 new-user-yukari · GPL-3.0-only</p>
                <p>
                  本软件不提供担保。可依 GNU GPL 第 3 版的条款修改和再分发。
                  许可全文见程序目录的 LICENSE-MoTing.txt 或源码中的 LICENSE。
                </p>
              </div>
              <b>近期更新</b>
              <div>
                0.25.4　工坊按作品选择预设文风、查看完整提示词，创作页显示当前文风
                <br />
                0.25.3　各生成窗口切换模型、局部改写单独选模型和六组离线场景练习
                <br />
                0.25.2　跨章改稿、按章审核、通读已选和整批撤销
                <br />
                0.25.1　从对话起稿、续写或新建章节，支持手改候选稿
                <br />
                0.25.0　对话写作，支持当前章正文与粗稿的逐处审核、多轮改稿和通读
                <br />
                0.24.4　支持远程 HTTP 模型接口，首次使用前确认明文传输风险
                <br />
                0.24.3　休闲娱乐教程、即时帮助、常见问题和多关键词搜索
                <br />
                0.24.2　新增 AI 对话、创作比稿与提示词离线教学演示
                <br />
                0.24.1　新增伏笔、人物认知、故事记忆和长篇修订实操课
                <br />
                0.24.0　教程中心与《雾港纪事》交互式练习，按 F1 打开
                <br />
                0.23.3　精简内置说话人格，兼容旧版选择与作品导入
                <br />
                0.23.2　新增 5 项 BTC 成就和 2 个称号，已有记录可补领
                <br />
                0.23.1　墨汀小镇 · 夜航牌馆，21 点、牌局回放与战绩
                <br />
                0.23.0　更名为墨汀，作品与备份使用 .mtw 和 .mtbak，兼容旧版文件
                <br />
                0.22.2　重复段落、跨章相似、人物称呼与待核对批注
                <br />
                0.22.1　修订范围、变更总览、复核提醒与继续修订
                <br />
                0.22.0　长篇修订工作台、全书任务、轮次进度与快照对比
                <br />
                0.21.4　预设历史、命名快照、版本对比与单条回退
                <br />
                0.21.3　对话与创作输入 Token 估算、预设分组与条目占比
                <br />
                0.21.1　预设选择性导出、私人条目、空白模板与作品预设选项
                <br />
                0.21.0　自定义提示词分组、互斥与联动、分组设置随预设导入导出
                <br />
                0.20.2　长篇增量自动保存、异常恢复与后台标签内存优化
                <br />
                0.20.1　分项备份、设置迁移、恢复预览与自动恢复点
                <br />
                0.20.0　整合书架视图、排版、选词检索、写作统计与助手资料栏
                <br />
                0.19.3　检查扩展、术语统一、标点配对与长段落提醒
                <br />
                0.19.1　自定义工具箱、书架侧栏与布局方案
                <br />
                0.19.0　界面主题、写作背景与外观方案导入导出
                <br />
                0.18.0　长篇目录、关联检索、记忆与预设编排预览
                <br />
                0.16.1　AI 读者评论、粉丝记忆与作者回复
                <br />
                0.16.0　自选作品连载、读者追更、订阅与原创出版
                <br />
                0.15.3　版权交易、影视改编与墨汀文学奖
                <br />
                0.15.2　出版社招聘、部门调配、办公室与日常开支
                <br />
                0.15.1　读者市场、作品口碑、畅销榜与同行竞争
                <br />
                0.15.0　出版社经营、签约发行与手稿竞拍
                <br />
                0.14.9　妖怪之山夜市、地下拍卖行与书房窗景
                <br />
                0.14.8　BTC 现货交易、钱包与资产估值
                <br />
                0.14.7　数字资产异动、K 线标记与事件回看
                <br />
                0.14.6　妖怪之山数字资产交易所、秒级行情与资金费
                <br />
                0.14.5　企业轮换、风险警示、退市清算与重新上市
                <br />
                0.14.4　市场周期、企业经营变化与分红除息
                <br />
                0.14.3　财富统计、个人投资报告与经济成就
                <br />
                0.14.2　杠杆合约、止盈止损、离线强平、还款与破产
                <br />
                0.14.1　市场总览、K 线与均线、企业经营和每周分红
                <br />
                0.14.0　墨汀小镇、公共行情、每日商店与现货交易
                <br />
                0.13.1　养成进度备份、成就通知、渔获纪录与书房布局
                <br />
                0.13.0　我的书房、水族箱、完结作品展示与装饰
                <br />
                0.12.1　新钓场、鱼竿、鱼饵与钓鱼成就
                <br />
                0.12.0　休闲钓鱼、鱼篓收藏、渔获图鉴和墨水收支
                <br />
                0.11.2　新增 24 项成就，隐藏成就解锁前不显示提示
                <br />
                0.11.1　成就图鉴、隐藏成就与专属称号
                <br />
                0.11.0　作者中心、每日签到、码字奖励与称号
                <br />
                0.10.0　侧边栏、书架管理和全局统计
                <br />
                0.9.9　外部备份、书库检查、作品归档与账号恢复
                <br />
                0.9.8　版本差异、局部恢复和星标保留
                <br />
                0.9.7　拆分、合并和批量整理章节
                <br />
                0.9.6　离线账号和独立书架
              </div>
              <b>使用说明</b>
              <p>
                在书架新建作品或导入 TXT。写作台按 Ctrl+S
                保存，用「版本历史」找回旧稿。点作品「编辑」可归档或取消归档。迁移单本作品请导出
                .mtw，再从目标书架导入。恢复 .mtbak
                只替换所选项目，勾选书稿库将替换当前书架。
              </p>
            </>
          )}
        </div>
        {(error || message) && (
          <div
            className={error ? "safetyResult healthAlert" : "safetyResult"}
            role={error ? "alert" : "status"}
          >
            {error || message}
          </div>
        )}
      </div>
    </div>
  );
}
