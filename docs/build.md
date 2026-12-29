# 墨汀 · MoTing Writer

[中文首页](../README.md) · [English README](../README.en.md) · [Run from source](#run-from-source)

## 从源码运行

在 Windows 上准备 Node.js 24 和 npm，进入含 `package.json` 的仓库根目录。首次安装依赖需要联网下载 Electron。源码启动和免安装版默认共用本机书库，请先关闭正在运行的客户端。测试自己的改动时可另建本地账号。

```powershell
npm ci
npm start
```

项目使用 Electron、React、TypeScript、Tiptap 和 esbuild。构建入口在 `scripts/build.mjs`。内置教程会引用 `docs/screenshots/` 的图片，构建时请保留该目录。

| 目录 | 内容 |
| --- | --- |
| `src/desktop/`、`src/assets/` | Electron 主进程、预加载脚本、工具窗口和应用图标 |
| `src/library/`、`src/storage/` | 本地账号、书架、书稿读写与备份 |
| `src/editor/`、`src/story/`、`src/tools/` | 写作台、人物、剧情、故事记忆与工具箱 |
| `src/ai/` | 对话、创作、模型接入与提示词 |
| `src/proof/`、`src/revision/`、`src/edition/` | 文字检查、修订、通读与导出 |
| `src/appearance/`、`src/tutorial/` | 外观、布局、教程与练习 |
| `src/author/`、`src/leisure/` | 作者成长、成就、钓鱼、书房与牌馆 |
| `src/market/`、`src/bitcoin/`、`src/publishing/` | 小镇市场、数字资产、连载与出版社 |

| 命令 | 用途 |
| --- | --- |
| `npm run check` | 检查 TypeScript 类型 |
| `npm run build` | 编译到 `build/` |
| `npm test` | 依次运行类型检查和构建 |
| `npm run pack` | 生成 `release/MotingWriter/`，分发时请保留整个目录 |

墨汀采用 [GPL-3.0-only](../LICENSE)。打包时，构建脚本将项目许可文本复制为 `LICENSE-MoTing.txt`，保留 Electron 的 `LICENSE` 和 Chromium 的 `LICENSES.chromium.html`，并将打包依赖的许可汇总到 `THIRD-PARTY-NOTICES.txt`。分发 Windows 包时，请在同一下载位置提供对应版本的源码和构建说明。

## Run from source

On Windows, install Node.js 24 and npm. Open the repository root containing `package.json`. The first install needs internet access to download Electron. Close any running copy of MoTing before starting. The source build and portable app use the same local library by default. You can create a separate local account for testing.

```powershell
npm ci
npm start
```

MoTing uses Electron, React, TypeScript, Tiptap, and esbuild. `scripts/build.mjs` builds the app. Keep `docs/screenshots/` in the checkout because the built-in tutorials import images from it.

| Directory | Contents |
| --- | --- |
| `src/desktop/`, `src/assets/` | Electron main process, preload scripts, tool windows and app icons |
| `src/library/`, `src/storage/` | Local accounts, bookshelf, manuscript storage and backups |
| `src/editor/`, `src/story/`, `src/tools/` | Editor, characters, plot, story memory and writing tools |
| `src/ai/` | Chat, drafting, models and prompts |
| `src/proof/`, `src/revision/`, `src/edition/` | Proofing, revision, reading and export |
| `src/appearance/`, `src/tutorial/` | Themes, layouts, tutorials and practice sessions |
| `src/author/`, `src/leisure/` | Author progress, achievements, fishing, study and card games |
| `src/market/`, `src/bitcoin/`, `src/publishing/` | Town market, digital assets, serialization and publishing |

| Command | Purpose |
| --- | --- |
| `npm run check` | Check TypeScript types |
| `npm run build` | Compile the app into `build/` |
| `npm test` | Run the type check and build |
| `npm run pack` | Create the Windows portable app in `release/MotingWriter/`. Distribute the whole folder |

MoTing Writer uses [GPL-3.0-only](../LICENSE). The Windows build includes `LICENSE-MoTing.txt` for the app, `LICENSE` for Electron, `LICENSES.chromium.html` for Chromium, and `THIRD-PARTY-NOTICES.txt` for bundled dependencies. When distributing the Windows build, provide its corresponding source and build instructions alongside the download.
