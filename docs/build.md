# 墨汀 · MoTing Writer

[中文首页](../README.md) · [English README](../README.en.md) · [Run from source](#run-from-source)

## 从源码运行

在 Windows 上准备 Node.js 24 和 npm，进入含 `package.json` 的仓库根目录。首次安装依赖需要联网下载 Electron。源码启动和免安装版默认共用本机书库，请先关闭正在运行的客户端。测试自己的改动时可另建本地账号。

```powershell
npm ci
npm start
```

项目使用 Electron、React、TypeScript、Tiptap 和 esbuild。`src/` 包含主进程与界面代码，`docs/` 包含手册和教程插图。构建时会引用这些插图，请保留该目录。

| 命令 | 用途 |
| --- | --- |
| `npm run check` | 检查 TypeScript 类型 |
| `npm run test:unit` | 运行单元测试 |
| `npm test -- --tutorial` | 运行单元测试、构建并检查教程流程 |
| `npm test` | 运行单元测试、构建和完整桌面回归 |
| `npm run pack` | 生成 `release/MotingWriter/`，分发时请保留整个目录 |

当前 `package.json` 将许可证标为 `UNLICENSED`。

## Run from source

On Windows, install Node.js 24 and npm. Open the repository root containing `package.json`. The first install needs internet access to download Electron. Close any running copy of MoTing before starting. The source build and portable app use the same local library by default. You can create a separate local account for testing.

```powershell
npm ci
npm start
```

MoTing uses Electron, React, TypeScript, Tiptap, and esbuild. `src/` contains the main process and UI code. Keep the `docs/` folder in the checkout because the build imports tutorial images from it.

| Command | Purpose |
| --- | --- |
| `npm run check` | Check TypeScript types |
| `npm run test:unit` | Run the unit tests |
| `npm test -- --tutorial` | Run unit tests, build the app, and check the tutorial flows |
| `npm test` | Run unit tests, build the app, and run the full desktop regression suite |
| `npm run pack` | Create the Windows portable app in `release/MotingWriter/`. Distribute the whole folder |

The license field in `package.json` is currently set to `UNLICENSED`.
