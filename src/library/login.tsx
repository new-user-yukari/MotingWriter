import { MotingMark } from "../assets/MotingMark";
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { ArrowRight, HardDrive, Library } from "lucide-react";
import { PasswordField, LoginOptions } from "./AccountFields";
import "./login.css";

function Harbor() {
  return (
    <svg
      className="harbor"
      viewBox="0 0 340 460"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#adc7b5" />
          <stop offset="1" stopColor="#e4ebd9" />
        </linearGradient>
        <linearGradient id="water" x2="0" y2="1">
          <stop stopColor="#d9e6d5" />
          <stop offset="1" stopColor="#87afa1" />
        </linearGradient>
        <path
          id="pine"
          d="M0 0L-3 9L-1 8L-6 16L-2 15L-8 22L-1 21V26H1V21L8 22L2 15L6 16L1 8L3 9Z"
        />
      </defs>
      <circle cx="224" cy="134" r="42" fill="#fff8de" />
      <path
        fill="url(#mist)"
        d="M0 175Q29 162 49 147L62 152L78 147L129 182L157 171L176 175L220 154L249 161L300 123L314 129L340 119V310H0Z"
      />
      <path
        fill="#92b5a8"
        d="M0 156L48 185L59 181L77 196L119 207L168 195L187 197L204 188L214 193L270 164L283 169L340 138V282H0Z"
      />
      <path
        fill="#709e90"
        d="M0 183L25 174L48 187L66 188L90 209L125 213L174 234L215 228L248 213L260 216L310 192L340 191V284H0Z"
      />
      <path fill="url(#water)" d="M0 240H340V460H0Z" />
      <path d="M0 198Q59 210 87 232L149 248L60 254L0 251Z" fill="#477a6c" />
      <path
        fill="#3e7264"
        d="M340 213L314 226L275 238L253 253L191 263L269 268H340Z"
      />
      <g fill="none" stroke="#f6f9e6" opacity=".74" strokeLinecap="round">
        <path d="M89 269H179M149 274H224M31 289H84M207 307H282M161 331H205M37 345H127M194 367H294M105 381H201M148 398H224" />
      </g>
      <g stroke="#365f53" fill="none" strokeWidth="1.6" strokeLinecap="round">
        <path d="M106 119q6 -2 10 4q0 -6 7 -8M134 102q4 -1 7 3q2 -5 8 -5M85 97q4 0 6 3q1 -4 5 -5" />
      </g>
      <g transform="translate(136 310)" fill="#325e52">
        <path d="M-24 -5Q0 -1 25 -6L16 1H-17Z" />
        <path d="M0 -48V-6H-1Z" stroke="#35594e" />
        <path
          d="M-3 -44Q-21 -22 -17 -8L-3 -11ZM3 -34L17 -10H3Z"
          fill="#fff7d9"
        />
      </g>
      <path fill="#386759" d="M0 307Q46 355 100 364L146 388L0 399Z" />
      <path
        fill="#224f45"
        d="M340 300L296 329L271 366L237 377L188 415L58 433L0 411V460H340Z"
      />
      {Array.from({ length: 33 }, (_, i) => {
        const right = i > 13,
          x = right ? 340 - (i - 14) * 6 : i * 7,
          y = right ? 310 + (340 - x) * 0.89 : 324 + x * 0.59,
          k = 0.6 + ((i * 13) % 9) / 6;
        return (
          <use
            key={i}
            href="#pine"
            transform={`translate(${x} ${y - k * 22}) scale(${k})`}
            fill={right ? "#224f45" : "#386759"}
          />
        );
      })}
      <path fill="#173f36" d="M0 371L75 404L142 422L221 443L340 408V460H0Z" />
    </svg>
  );
}
function Login() {
  const [info] = useState(() => window.login.info());
  const [register, mode] = useState(info.first),
    [name, rename] = useState(info.remembered),
    [password, passwordSet] = useState(""),
    [confirm, repeat] = useState("");
  const [remember, setRemember] = useState(!!info.remembered),
    [automatic, setAutomatic] = useState(false),
    [migrate, allow] = useState(false),
    [busy, wait] = useState(false),
    [error, tell] = useState("");
  const [reset, resetting] = useState(false),
    [code, enterCode] = useState(""),
    [message, notify] = useState("");
  function switchReset(value: boolean) {
    resetting(value);
    passwordSet("");
    repeat("");
    enterCode("");
    tell("");
    notify("");
    setAutomatic(false);
  }
  const legacy = info.legacy;
  async function submit() {
    if (busy) return;
    if (!name.trim()) return tell("请填写账号名。");
    if ((register || reset) && password !== confirm)
      return tell("两次输入的密码不一致。");
    if (legacy && !migrate) return tell("请确认迁入旧书架后再继续。");
    wait(true);
    tell("");
    try {
      if (reset) {
        const issue = await window.login.reset(name, code, password);
        if (issue) tell(issue);
        else {
          switchReset(false);
          notify("密码已重置，恢复码已失效。请用新密码登录。");
        }
        return;
      }
      const issue = await window.login.submit({
        action: register ? "register" : "login",
        name,
        password,
        remember,
        automatic,
        migrate,
      });
      if (issue) tell(issue);
    } catch {
      tell("无法进入本地书架，请稍后重试。");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="authPage">
      <div className="authCard">
        <div className="authBrand">
          <div>
            <MotingMark size={48} />
            <span>
              墨汀<small>MoTing Writer</small>
            </span>
          </div>
          <p>一个安放故事的地方。</p>
          <Harbor />
        </div>
        <form
          className="authForm"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <fieldset disabled={busy}>
            <div className="authTitle">
              <HardDrive /> 本地账号
            </div>
            <h1>
              {reset
                ? "重置密码"
                : legacy
                  ? "迁入旧书架"
                  : register
                    ? "创建账号"
                    : "登录书架"}
            </h1>
            {legacy ? (
              <div className="migration">
                <strong>
                  <Library />
                  发现旧版数据
                </strong>
                <span>
                  {legacy.books} 部作品 · {legacy.chats} 份对话存档 ·{" "}
                  {legacy.versions} 份历史版本
                </span>
                <p>
                  创建首个账号时会备份并复制旧书架、模型设置和用量记录。原文件保留在本机。
                </p>
              </div>
            ) : (
              <p>
                {reset
                  ? "使用之前保存的本地恢复码。重置后需要重新生成恢复码。"
                  : register
                    ? "每个账号都有独立的书架，书稿保存在这台电脑上。"
                    : "使用这台电脑上的账号继续写作。"}
              </p>
            )}
            <label className="acctField">
              账号名
              <input
                autoFocus={!name}
                name="username"
                value={name}
                onChange={(e) => rename(e.target.value)}
                required
                maxLength={32}
                autoComplete="username"
                placeholder="输入账号名"
              />
            </label>
            {reset && (
              <label className="acctField">
                恢复码
                <input
                  name="recovery"
                  autoComplete="off"
                  value={code}
                  onChange={(e) => enterCode(e.target.value)}
                  required
                  maxLength={90}
                  placeholder="输入本地恢复码"
                />
              </label>
            )}
            <PasswordField
              label={reset ? "新密码" : "密码"}
              name="password"
              value={password}
              change={passwordSet}
              create={register || reset}
              hint={register || reset ? "8 至 128 个字符" : "输入密码"}
            />
            {(register || reset) && (
              <PasswordField
                label="确认密码"
                name="confirm"
                value={confirm}
                change={repeat}
                create
                hint="再次输入密码"
              />
            )}
            {legacy && (
              <label className="authConsent">
                <input
                  type="checkbox"
                  name="migrate"
                  checked={migrate}
                  onChange={(e) => allow(e.target.checked)}
                />
                将旧书架迁入这个账号
              </label>
            )}
            {!reset && (
              <LoginOptions
                {...{ remember, automatic, setRemember, setAutomatic }}
              />
            )}
            {message && <small role="status">{message}</small>}
            {automatic && (
              <small>开启后，使用这台电脑的人可直接进入你的书架。</small>
            )}
            {error && (
              <div role="alert" className="acctError">
                {error}
              </div>
            )}
            <button
              type="submit"
              className="acctPrimary"
              disabled={busy || (!!legacy && !migrate)}
            >
              {busy
                ? legacy
                  ? "正在备份并迁移…"
                  : "请稍候…"
                : reset
                  ? "重置密码"
                  : legacy
                    ? "创建账号并迁移"
                    : register
                      ? "创建账号"
                      : "登录"}
              <ArrowRight />
            </button>
            <div className="authLinks">
              {!info.first && !register && (
                <button
                  type="button"
                  className="forgot"
                  onClick={() => switchReset(!reset)}
                >
                  {reset ? "返回登录" : "忘记密码"}
                </button>
              )}
              {!info.first && !reset && (
                <button
                  className="authToggle"
                  type="button"
                  onClick={() => {
                    notify("");
                    mode(!register);
                    rename(register ? info.remembered : "");
                    passwordSet("");
                    repeat("");
                    setRemember(register && !!info.remembered);
                    setAutomatic(false);
                    tell("");
                  }}
                >
                  {register ? "已有账号，返回登录" : "注册本地账号"}
                </button>
              )}
            </div>
            {register && (
              <small className="authPrivacy">
                请妥善保存密码。书稿未加密，账号仅用于区分本机书架。
              </small>
            )}
          </fieldset>
        </form>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Login />);
