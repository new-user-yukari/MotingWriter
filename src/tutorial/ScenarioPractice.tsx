import { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Check, RotateCcw } from "lucide-react";
import type { Scenario } from "./scenarios";

export function ScenarioPractice({
  scene,
  expanded,
  onComplete,
}: {
  scene: Scenario;
  expanded: boolean;
  onComplete: () => void;
}) {
  const [step, setStep] = useState(0);
  const [choice, select] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const task = scene.steps[step];
  const correct = task?.answer === choice;
  useLayoutEffect(() => {
    if (step > 0) heading.current?.focus();
  }, [step]);
  function move(next: number) {
    if (next === scene.steps.length) onComplete();
    select("");
    setStep(next);
  }
  return (
    <details className="scene" open={expanded}>
      <summary>场景练习 · {scene.name}</summary>
      <small>《雾港纪事》示例 · 不改书稿，不调用模型</small>
      <h3 ref={heading} tabIndex={-1}>
        {task
          ? `${step + 1} / ${scene.steps.length}　${task.goal}`
          : "练习完成，下面可以回看操作步骤。"}
      </h3>
      {task ? (
        <>
          <p>{task.example}</p>
          <div className="sceneOptions">
            {Object.keys(task.outcomes).map((name) => (
              <button
                key={name}
                aria-pressed={choice === name}
                onClick={() => select(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <div role="status" className="sceneFeedback">
            {choice && (
              <>
                <b>{correct ? "选对了。" : "再试一次。"}</b>
                {task.outcomes[choice]}
              </>
            )}
          </div>
          {correct && (
            <button
              className="primary sceneNext"
              onClick={() => move(step + 1)}
            >
              {step + 1 === scene.steps.length ? (
                <>
                  完成练习 <Check />
                </>
              ) : (
                <>
                  下一步 <ArrowRight />
                </>
              )}
            </button>
          )}
        </>
      ) : (
        <button className="primary" onClick={() => move(0)}>
          <RotateCcw />
          重新练习
        </button>
      )}
    </details>
  );
}
