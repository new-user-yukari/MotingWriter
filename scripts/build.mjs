import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";

const pack = process.argv.includes("--pack");
const dependencies = new Set();

// Collect only libraries whose code made it into an application bundle.
async function bundle(options) {
  const { metafile } = await build({ ...options, metafile: pack });
  if (!metafile) return;
  for (const output of Object.values(metafile.outputs)) {
    for (const [input, { bytesInOutput }] of Object.entries(output.inputs)) {
      if (!bytesInOutput) continue;
      const match = input.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//);
      if (match) dependencies.add(match[1]);
    }
  }
}

function dependencyNotices(dir) {
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
  const files = fs.readdirSync(dir).filter((name) =>
    /^(LICENSE|LICENCE|NOTICE|COPYING)(\.|$)/i.test(name),
  );
  if (!files.length) throw Error(`找不到 ${pkg.name} 的许可文件，请核对依赖。`);
  return [
    `${pkg.name} ${pkg.version}`,
    ...files.map((name) => fs.readFileSync(path.join(dir, name), "utf8").trim()),
  ].join("\n\n");
}

for (const name of [
  "main",
  "preload",
  "toolPreload",
  "modelPreload",
  "loginPreload",
  "guidePreload",
  "inspectionWorker",
])
  await bundle({
    entryPoints: [`src/desktop/${name}.ts`],
    bundle: true,
    platform: "node",
    external: ["electron"],
    outfile: `build/${name}.cjs`,
  });
await bundle({
  entryPoints: {
    ui: "src/editor/ui.tsx",
    login: "src/library/login.tsx",
    guide: "src/tutorial/guide.tsx",
    tool: "src/tools/tool.tsx",
    models: "src/ai/models/modelWindow.tsx",
    proofWorker: "src/proof/proofWorker.ts",
  },
  bundle: true,
  jsx: "automatic",
  loader: { ".svg": "dataurl", ".png": "dataurl" },
  minify: true,
  outdir: "build",
});
fs.copyFileSync("src/assets/moting.ico", "build/moting.ico");
fs.copyFileSync("src/index.html", "build/index.html");
fs.writeFileSync(
  "build/guide.html",
  fs
    .readFileSync("src/index.html", "utf8")
    .replace("ui.js", "guide.js")
    .replace("ui.css", "guide.css")
    .replace("写作台", "教程中心"),
);
fs.writeFileSync(
  "build/login.html",
  fs
    .readFileSync("src/index.html", "utf8")
    .replace("ui.js", "login.js")
    .replace("ui.css", "login.css")
    .replace("写作台", "本地账号"),
);
fs.writeFileSync(
  "build/tool.html",
  fs
    .readFileSync("src/index.html", "utf8")
    .replace("ui.js", "tool.js")
    .replace("ui.css", "tool.css")
    .replace("写作台", "写作工具"),
);
fs.writeFileSync(
  "build/models.html",
  fs.readFileSync("src/index.html", "utf8")
    .replace("ui.js", "models.js")
    .replace("ui.css", "models.css")
    .replace("写作台", "模型设置"),
);
if (pack) {
  const root = "release/MotingWriter",
    dest = root + "/resources/app";
  const { NtExecutable, NtExecutableResource } = await import("pe-library");
  const { Resource, Data } = await import("resedit");
  const app = JSON.parse(fs.readFileSync("package.json", "utf8"));
  const exe = NtExecutable.from(
    fs.readFileSync("node_modules/electron/dist/electron.exe"),
  );
  const resources = NtExecutableResource.from(exe);
  const icons = Data.IconFile.from(fs.readFileSync("src/assets/moting.ico")).icons.map(
    ({ data }) => data,
  );
  const groups = Resource.IconGroupEntry.fromEntries(resources.entries);
  if (!groups.length) throw Error("无法找到 Windows 程序图标");
  for (const { id, lang } of groups)
    Resource.IconGroupEntry.replaceIconsForResource(
      resources.entries,
      id,
      lang,
      icons,
    );
  const [major, minor, patch] = app.version.split(".").map(Number);
  const [info] = Resource.VersionInfo.fromEntries(resources.entries);
  for (const language of info.getAllLanguagesForStringValues()) {
    info.setProductVersion(major, minor, patch, 0, language.lang);
    info.setFileVersion(major, minor, patch, 0, language.lang);
    info.setStringValues(language, {
      ProductName: "墨汀 · MoTing Writer",
      FileDescription: "墨汀 · 本地小说编辑器",
      CompanyName: "MotingWriter",
      InternalName: app.productName,
      OriginalFilename: app.productName + ".exe",
    });
  }
  info.outputToResourceEntries(resources.entries);
  resources.outputResource(exe);
  fs.cpSync("node_modules/electron/dist", root, {
    recursive: true,
    filter: (p) =>
      !p.endsWith("default_app.asar") && !p.endsWith("electron.exe"),
  });
  fs.writeFileSync(root + "/MotingWriter.exe", Buffer.from(exe.generate()));
  fs.cpSync("build", dest + "/build", { recursive: true });
  fs.copyFileSync("package.json", dest + "/package.json");
  // Electron owns the existing LICENSE in its distribution directory.
  fs.copyFileSync("LICENSE", root + "/LICENSE-MoTing.txt");
  const notices = [
    `Third-party software included in MoTing Writer ${app.version}`,
    "For Electron and Chromium, see LICENSE and LICENSES.chromium.html in the application directory.",
    ...[...dependencies].sort().map(dependencyNotices),
  ];
  fs.writeFileSync(
    root + "/THIRD-PARTY-NOTICES.txt",
    notices.join("\n\n" + "-".repeat(72) + "\n\n") + "\n",
  );
}
