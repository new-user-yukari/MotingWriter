import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import "./account.css";
export function PasswordField({
  label,
  name,
  value,
  change,
  create = false,
  hint,
}: {
  label: string;
  name: string;
  value: string;
  change: (v: string) => void;
  create?: boolean;
  hint?: string;
}) {
  const [visible, toggle] = useState(false);
  return (
    <label className="acctField">
      {label}
      <div className="acctPassword">
        <input
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={create ? "new-password" : "current-password"}
          value={value}
          placeholder={hint}
          onChange={(e) => change(e.target.value)}
          required
          maxLength={128}
        />
        <button
          type="button"
          title={visible ? "隐藏密码" : "显示密码"}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </label>
  );
}
export function LoginOptions({
  remember,
  automatic,
  setRemember,
  setAutomatic,
}: {
  remember: boolean;
  automatic: boolean;
  setRemember: (v: boolean) => void;
  setAutomatic: (v: boolean) => void;
}) {
  return (
    <div className="acctOptions">
      <label>
        <input
          name="remember"
          type="checkbox"
          checked={remember}
          onChange={(e) => {
            setRemember(e.target.checked);
            if (!e.target.checked) setAutomatic(false);
          }}
        />
        记住账号
      </label>
      <label>
        <input
          name="automatic"
          type="checkbox"
          checked={automatic}
          onChange={(e) => {
            setAutomatic(e.target.checked);
            if (e.target.checked) setRemember(true);
          }}
        />
        自动登录
      </label>
    </div>
  );
}
