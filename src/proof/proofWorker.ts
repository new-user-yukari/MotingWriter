import { checkExtensions } from "./checkExtensions";
import { analyze, type ProofOptions, type ProofPart } from "./proof";
self.onmessage = (
  event: MessageEvent<{
    parts: ProofPart[];
    options: ProofOptions;
    ignored: string[];
    checks?: import("./checkPacks").InstalledCheck[];
    patterns?: string;
    names?: import("./consistency").Names;
  }>,
) => {
  const { parts, options, ignored } = event.data;
  try {
    self.postMessage({
      result:
        options.mode === "扩展检查"
          ? checkExtensions(parts, event.data.checks ?? [])
          : analyze(
              parts,
              options,
              ignored,
              event.data.patterns,
              event.data.names,
            ),
    });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
