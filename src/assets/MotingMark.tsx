import mark from "./moting.svg";
export function MotingMark({ size = 28 }: { size?: number }) {
  return (
    <img
      className="motingMark"
      width={size}
      height={size}
      src={mark}
      draggable={false}
      alt=""
    />
  );
}
