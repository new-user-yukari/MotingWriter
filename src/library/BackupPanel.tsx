import { useLayoutEffect, useRef, useState } from "react";
import { Archive, ArchiveRestore, FolderOpen, X } from "lucide-react";
import {
  backupLabels,
  backupGroups,
  type BackupGroup,
  type BackupPreview,
} from "../storage/backupTypes";
import { snapshotPersonal, finishRestore } from "../storage/backupPreferences";
import "./backupPanel.css";

const descriptions: Record<BackupGroup, string> = {
  books: "全部作品、对话、草稿、历史版本、预设与人格",
  progress: "墨水、成就、鱼篓、书房、小镇资产与连载",
  shelf: "含默认页、收藏、视图和休闲娱乐开关",
  editor: "含连续阅读偏好",
  layout: "工具箱、书架侧栏与命名方案",
  appearance: "当前外观及已保存方案，包含图片",
  checks: "检查规则和自定义术语",
  models: "接口地址、模型、路由和生成参数，不含密钥",
  usage: "累计用量及最近 50 条调用记录",
};
const api = window.desk;
const issue = (e: unknown) => String(e).replace(/^.*?Error: (?:Error: )?/, "");
export function BackupPanel({ canLeave }: { canLeave: () => boolean }) {
  const [preview, show] = useState<BackupPreview | null>(null),
    [creating, create] = useState(false),
    [busy, wait] = useState(false),
    [selected, pick] = useState<BackupGroup[]>([]),
    [error, report] = useState(""),
    [message, say] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const available = preview?.groups ?? backupGroups;
  const open = !!preview || creating;
  useLayoutEffect(() => {
    if (open) modal.current?.showModal();
  }, [open]);
  async function start(restore: boolean) {
    if (restore && !canLeave()) return;
    report("");
    say("");
    wait(true);
    try {
      const data = restore ? await api.backupPreview() : null;
      if (restore && !data) return;
      const groups = data?.groups ?? backupGroups;
      pick(
        groups.filter(
          (k) =>
            k !== "usage" &&
            k !== "models" &&
            !(data && k === "books" && !data.books),
        ),
      );
      show(data);
      create(!restore);
    } catch (e) {
      report(issue(e));
    } finally {
      wait(false);
    }
  }
  function close() {
    if (preview) void api.backupCancel(preview.ticket).catch(() => {});
    show(null);
    create(false);
    report("");
  }
  async function proceed() {
    wait(true);
    report("");
    try {
      const personal = await snapshotPersonal(selected);
      if (!preview) {
        const path = await api.backupExport({ groups: selected, personal });
        if (path) {
          close();
          say("备份已保存至 " + path);
        }
        return;
      }
      const plan = await api.backupPrepare(preview.ticket, {
        groups: selected,
        personal,
      });
      if (!plan) return;
      const protect = (event: BeforeUnloadEvent) => event.preventDefault();
      window.addEventListener("beforeunload", protect);
      try {
        await finishRestore(preview.ticket, plan, personal);
      } catch (e) {
        close();
        throw e;
      } finally {
        window.removeEventListener("beforeunload", protect);
      }
      alert(
        `已恢复 ${selected.map((k) => backupLabels[k]).join("、")}。\n恢复前的数据保留在 ${plan.before}\n即将重新载入书架。`,
      );
      api.backupReload(preview.ticket);
    } catch (e) {
      report(issue(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="backupPanel">
      <div className="transferStrip">
        <div>
          <b>整库备份与恢复</b>
          <small>
            按需迁移书稿、养成进度和本机设置。恢复前自动保存所选项目。
          </small>
        </div>
        <div className="libraryActions" data-backup="true">
          <button
            className="createArchive"
            disabled={busy}
            onClick={() => void start(false)}
          >
            <Archive />
            整库备份
          </button>
          <button
            className="restoreArchive"
            disabled={busy}
            onClick={() => void start(true)}
          >
            <ArchiveRestore />
            恢复备份
          </button>
        </div>
      </div>
      <button
        className="restoreFolder"
        disabled={busy}
        onClick={() =>
          void api
            .backupFolder()
            .then(report)
            .catch((e) => report(issue(e)))
        }
      >
        <FolderOpen />
        打开恢复点目录
      </button>
      {!open && (message || error) && (
        <div className={error ? "healthAlert" : "safetyResult"} role="status">
          {error || message}
        </div>
      )}
      {open && (
        <dialog
          className="backupDialog"
          ref={modal}
          aria-label={preview ? "恢复预览" : "选择备份内容"}
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) close();
          }}
        >
          <div className="backupHead">
            <strong>{preview ? "恢复预览" : "选择备份内容"}</strong>
            <button title="关闭备份窗口" onClick={close} disabled={busy}>
              <X />
            </button>
          </div>
          <div className="backupBody">
            {preview && (
              <div className="archiveInfo">
                <b>{preview.file}</b>
                <small>
                  {preview.created
                    ? new Date(preview.created).toLocaleString("zh-CN")
                    : "创建日期未记录"}{" "}
                  ·{" "}
                  {preview.appVersion
                    ? "软件版本 v" + preview.appVersion
                    : "软件版本未记录"}{" "}
                  · 格式 v{preview.version} · {preview.books} 部作品
                </small>
              </div>
            )}
            <div className="backupRow">
              <b>
                {preview ? "选择要替换的内容" : "备份范围"} · {selected.length}{" "}
                / {available.length}
              </b>
              <button
                disabled={busy}
                onClick={() =>
                  pick(selected.length === available.length ? [] : available)
                }
              >
                {selected.length === available.length ? "清空选择" : "全选"}
              </button>
            </div>
            <div className="backupChoices">
              {available.map((k) => (
                <label key={k} data-part={k}>
                  <input
                    type="checkbox"
                    disabled={busy}
                    name={k === "progress" ? "includeProgress" : k}
                    checked={selected.includes(k)}
                    onChange={(e) =>
                      pick(
                        e.target.checked
                          ? [...selected, k]
                          : selected.filter((v) => v !== k),
                      )
                    }
                  />
                  <span>
                    {backupLabels[k]}
                    <small>{preview?.details[k] ?? descriptions[k]}</small>
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="backupBottom">
            {preview && selected.includes("books") && !preview.books && (
              <div className="healthAlert">
                此备份不含作品，勾选书稿库会清空当前书架。
              </div>
            )}
            {error && (
              <div className="healthAlert" role="alert">
                {error}
              </div>
            )}
            <small>
              {preview
                ? "仅覆盖勾选项，其他数据保持原样。"
                : "文件未加密，请妥善保管。"}
              登录凭据和 API 密钥不随备份迁移。
            </small>
            <div className="backupRow">
              <button disabled={busy} onClick={close}>
                取消
              </button>
              <button
                className="primary confirmBackup"
                disabled={busy || !selected.length}
                onClick={() => void proceed()}
              >
                {busy ? "处理中…" : preview ? "确认恢复" : "保存 .mtbak"}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
