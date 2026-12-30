import { Settings2 } from "lucide-react";
import { taskLabels, type ModelPicker } from "./modelPicker";
import "./taskModel.css";

export function TaskModel({
  picker,
  disabled,
  label,
  onChange,
  onSettings,
}: {
  picker?: ModelPicker;
  disabled?: boolean;
  label?: string;
  onChange?: (profile: string) => void;
  onSettings?: () => void;
}) {
  if (!picker) return null;
  const { task, options, selected } = picker;
  const name = taskLabels[task];
  const current = options.find((p) => p.id === selected)?.label;
  return (
    <div className="taskModel" data-model-task={task}>
      <small>
        {label ?? (options.length > 2 ? `全局${name} · 立即保存` : name)}
      </small>
      <div>
        {picker.configured && options.length > 2 && (
          <select
            className="fastModel"
            aria-label="切换任务模型"
            title={`${label ?? `切换全局${name}模型，立即保存`} · ${current}`}
            disabled={disabled || picker.damaged}
            value={selected}
            onChange={(e) => {
              const profile = e.target.value;
              if (onChange) onChange(profile);
              else window.tool.send({ type: "selectModel", task, profile });
            }}
          >
            {options.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          title={`打开模型设置 · ${name}`}
          aria-label={`模型设置 · ${name}`}
          disabled={disabled}
          onClick={
            onSettings ??
            (() => window.tool.send({ type: "configureModel", task }))
          }
        >
          <Settings2 />
          {(!picker.configured || options.length <= 2) && (
            <span>
              {picker.configured
                ? `模型设置 · ${options[1]?.label ?? current}`
                : "配置模型"}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}

// An in-panel shortcut for long, scrollable tools whose header might be out of sight.
export function ModelLink({
  task,
  model,
  disabled,
}: {
  task: ModelPicker["task"];
  model: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="inlineModel"
      disabled={disabled}
      title={`打开模型设置 · ${taskLabels[task]} · ${model || "未配置"}`}
      onClick={() => window.tool.send({ type: "configureModel", task })}
    >
      <Settings2 />
      <span>{model || "配置模型"}</span>
    </button>
  );
}
