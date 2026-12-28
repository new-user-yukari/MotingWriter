import { useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { SamplingPanel } from "./SamplingPanel";
import type { Sampling } from "./sampling";
export function ParameterDialog({
  title,
  value,
  apply,
  close,
}: {
  title: string;
  value: Sampling;
  apply: (s: Sampling) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="parameterDialog"
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="talk">
        <div className="talkModal parameterBody">
          <div className="talkRow">
            <strong>{title}</strong>
            <button type="button" title="关闭参数" onClick={close}>
              <X />
            </button>
          </div>
          <div className="talkBody">
            <SamplingPanel value={value} apply={apply} context={title} />
          </div>
        </div>
      </div>
    </dialog>
  );
}
