import { useState, useRef, useLayoutEffect } from "react";
import {
  ChevronDown,
  UserRound,
  KeyRound,
  LogOut,
  ArrowLeftRight,
  X,
} from "lucide-react";
import { PasswordField, LoginOptions } from "./AccountFields";
import type { AccountAction } from "./accounts";
import "./accountMenu.css";
export function AccountMenu({ canLeave }: { canLeave: () => boolean }) {
  const [user, setUser] = useState(() => window.desk.account());
  const [open, toggle] = useState(false),
    [panel, show] = useState<"preferences" | "password">();
  const host = useRef<HTMLDivElement>(null),
    popup = useRef<HTMLDialogElement>(null);
  const [remember, setRemember] = useState(user.remember),
    [automatic, setAutomatic] = useState(user.automatic);
  const [password, current] = useState(""),
    [next, change] = useState(""),
    [confirm, repeat] = useState("");
  const [busy, wait] = useState(false),
    [error, tell] = useState(""),
    [note, notice] = useState("");
  useLayoutEffect(() => {
    if (!open) return;
    function outside(e: MouseEvent) {
      if (!host.current?.contains(e.target as Node)) toggle(false);
    }
    function cancel(e: KeyboardEvent) {
      if (e.key === "Escape") toggle(false);
    }
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", cancel);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", cancel);
    };
  }, [open]);
  useLayoutEffect(() => {
    if (panel) popup.current?.showModal();
  }, [panel]);
  useLayoutEffect(() => {
    if (note) {
      const timer = setTimeout(() => notice(""), 3200);
      return () => clearTimeout(timer);
    }
  }, [note]);
  function close() {
    show(undefined);
    current("");
    change("");
    repeat("");
    tell("");
  }
  function edit(view: typeof panel) {
    toggle(false);
    setRemember(user.remember);
    setAutomatic(user.automatic);
    show(view);
  }
  async function apply(req: AccountAction) {
    if (busy) return;
    if ((req.action === "switch" || req.action === "logout") && !canLeave())
      return;
    if (req.action === "password" && next !== confirm)
      return tell("两次输入的新密码不一致。");
    wait(true);
    tell("");
    try {
      const updated = await window.desk.manageAccount(req);
      setUser(updated);
      close();
      notice(
        req.action === "password"
          ? "密码已修改，自动登录已关闭。"
          : "登录设置已保存。",
      );
    } catch (e) {
      const message = String(e).split("Error: ").at(-1) ?? "操作失败，请重试。";
      if (panel) tell(message);
      else alert(message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="accountMenu" ref={host}>
      <button
        className="accountToggle"
        aria-expanded={open}
        aria-label={`本地账号 · ${user.name}`}
        title={`本地账号 · ${user.name}`}
        onClick={() => toggle(!open)}
      >
        <UserRound />
        <span>{user.name}</span>
        <ChevronDown />
      </button>
      {open && (
        <div className="accountChoices">
          <small>本地账号</small>
          <b>{user.name}</b>
          <button
            disabled={busy}
            data-account="preferences"
            onClick={() => edit("preferences")}
          >
            <UserRound />
            账号管理
          </button>
          <button
            disabled={busy}
            data-account="password"
            onClick={() => edit("password")}
          >
            <KeyRound />
            修改密码
          </button>
          <hr />
          <button
            disabled={busy}
            data-account="switch"
            onClick={() => apply({ action: "switch" })}
          >
            <ArrowLeftRight />
            切换账号
          </button>
          <button
            disabled={busy}
            data-account="logout"
            onClick={() => apply({ action: "logout" })}
          >
            <LogOut />
            退出登录
          </button>
        </div>
      )}
      {note && (
        <div className="acctNotice" role="status">
          {note}
        </div>
      )}
      {panel && (
        <dialog
          ref={popup}
          className="accountDialog"
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) close();
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void apply(
                panel === "password"
                  ? { action: "password", password, next }
                  : { action: "preferences", remember, automatic, password },
              );
            }}
          >
            <fieldset disabled={busy}>
              <div className="acctHeader">
                <b>{panel === "password" ? "修改密码" : "账号管理"}</b>
                <button type="button" onClick={close} title="关闭账号设置">
                  <X />
                </button>
              </div>
              <div className="acctName">
                <UserRound />
                {user.name}
              </div>
              {panel === "password" ? (
                <>
                  <PasswordField
                    name="current"
                    label="当前密码"
                    value={password}
                    change={current}
                  />
                  <PasswordField
                    name="next"
                    label="新密码"
                    hint="8 至 128 个字符"
                    value={next}
                    change={change}
                    create
                  />
                  <PasswordField
                    name="confirm"
                    label="确认新密码"
                    value={confirm}
                    change={repeat}
                    create
                  />
                  <small>修改密码后会关闭自动登录，原恢复码也会失效。</small>
                </>
              ) : (
                <>
                  <LoginOptions
                    {...{ remember, automatic, setRemember, setAutomatic }}
                  />
                  {automatic && !user.automatic && (
                    <PasswordField
                      name="current"
                      label="输入当前密码以启用自动登录"
                      value={password}
                      change={current}
                    />
                  )}
                  <small>
                    {automatic
                      ? "开启后，使用这台电脑的人可直接进入你的书架。"
                      : "记住账号只会填入账号名，登录仍需要密码。"}
                    退出登录或切换账号时会取消自动登录。
                  </small>
                  <small>
                    书稿保存在本机，未加密。整库备份只包含当前账号的书库。
                  </small>
                </>
              )}
              {error && (
                <div role="alert" className="acctError">
                  {error}
                </div>
              )}
              <div className="acctActions">
                <button type="button" onClick={close}>
                  取消
                </button>
                <button type="submit" className="acctPrimary">
                  {busy
                    ? "保存中…"
                    : panel === "password"
                      ? "确认修改"
                      : "保存设置"}
                </button>
              </div>
            </fieldset>
          </form>
        </dialog>
      )}
    </div>
  );
}
