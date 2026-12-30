import { createRoot } from "react-dom/client";
import { followAppearance } from "../../appearance/appearanceStore";
import "../../editor/ui.css";
import { ModelDialog } from "./ModelDialog";
import { taskLabels, type ModelTask } from "./modelPicker";

followAppearance();
const task = new URLSearchParams(location.search).get("task") as ModelTask;
if (Object.hasOwn(taskLabels, task)) {
  createRoot(document.getElementById("root")!).render(
    <ModelDialog
      config={window.desk.config()}
      task={task}
      close={() => window.close()}
      saved={() => {}}
    />,
  );
}
