# <img src="docs/moting-icon.png" width="42" alt=""> MoTing Writer · 墨汀

[简体中文](README.md) · **English**　|　Windows desktop · v0.24.4

MoTing Writer is a local-first editor for long-form fiction. When you reach chapter 80, you can look up what a character knew in chapter 3, trace the last appearance of a missing object, or compare a scene with an earlier draft. Then you can jump back to the line you were writing.

**Writing, search, revision, and export work offline.** Your manuscript, notes, story references, and version history stay on your computer. If you connect a model, the AI assistant opens in a separate window where you can review what it will read.

The interface, in-app tutorials, and detailed manuals are currently in Simplified Chinese. This guide includes the Chinese labels for key controls so you can find them on screen.

[Quick start](#quick-start) · [Writing and revision](#writing-and-revision) · [Shortcuts](#keyboard-shortcuts) · [AI assistant](#ai-assistant) · [Export and backup](#export-and-backup) · [FAQ](#faq) · [Run from source](#run-from-source)

![The writing desk with the chapter list and outline on the left, the manuscript in the center, and tools and writing stats on the right](docs/chat-workspace.png)

## Quick start

### Set up a local bookshelf

1. **If you have the Windows portable package**, extract the entire `MotingWriter` folder and run `MotingWriter.exe`. Keep the supporting files and subfolders together. A GitHub source archive contains the source code only. See [Run from source](#run-from-source) to build it yourself.
2. **Create a local account** (创建账号). Choose a name and enter a password of 8 to 128 characters twice. No email or online verification is required. Each account has its own bookshelf, conversations, presets, and preferences.
3. **Save a recovery code** under Settings → Account recovery (设置 → 账号恢复). Store it separately. If you forget your password, you can use the code on the sign-in screen.

### Choose a starting point

| What you want to do | Where to start |
| --- | --- |
| Explore with a sample novel | Choose 跟着《雾港纪事》练习 on the [welcome screen](docs/tutorial-welcome.png), or press `F1` from the bookshelf or writing desk |
| Start a new book | Go to My bookshelf → New work (我的书架 → 新建作品). Enter a title, open the book, and use the plus sign next to a volume to add a chapter |
| Bring in a text file | Choose Import work → Import TXT (导入作品 → 导入 TXT). Check the [chapter preview](docs/import-novel.png). You can select UTF-8, GB18030, or UTF-16 and turn off automatic chapter splitting. The original file stays intact |
| Continue a MoTing or LoreWeaver project | Choose 导入作品 → 导入 MTW for `.mtw` or `.lw` files. For a library backup, use [Restore backup](#export-and-backup) |

Use the lower-left panel for the chapter outline (本章细纲). In the center, switch between the rough draft (粗稿) and the manuscript (正文). MoTing saves automatically. Press `Ctrl+S` to save immediately and check for 已保存 in the bottom bar before leaving the book.

### Try the sample novel

The [Tutorial Center](docs/tutorial-center.png) includes **8 interactive courses and 30 offline articles**. The nine-step introduction takes you from creating a chapter to exporting your work. You can also go straight to foreshadowing, character knowledge, story summaries, revision, or one of the three AI demonstrations.

Each course has its own copy of *Fog Harbor Chronicles* (《雾港纪事》). You can leave and resume at any time. Restarting the lesson (从头学习) keeps your edits. Resetting the sample (重置示例) clears that course’s edits and history. Practice sessions are separate from your bookshelf, writing stats, and rewards. They make no model requests.

Click the [question mark](docs/tutorial-help.png) next to a supported feature for a short explanation. Search accepts multiple keywords, such as `BTC 钱包` for the wallet or `Token 缓存` for caching.

## Writing and revision

> The ferry must wait for the third bell before casting off. The second bell is still ringing when Lin Chu sees the lights on the shore slip backward. Has the boat moved?

### Draft the scene and leave a question

Put “Lin Chu thinks the ferry left early” in the chapter outline. Block out the action and dialogue in the rough draft, then press `Ctrl+Shift+D` for [split view](docs/split-pair.png). Both panes are editable and have independent undo histories. You can also keep another chapter, a past version, or an AI draft beside the manuscript for reference.

Select the line about the lights, right-click, and choose Add annotation (添加批注). Mark it for review (待核对) and ask “Can Lin Chu see the mooring rope?” You can jump back to that exact passage from the book’s annotation list.

As the book grows, drag chapters to reorder them or move them between volumes. Use [chapter management](docs/chapter-manage.png) to split, merge, or renumber them. When reading a volume straight through, bookmark passages you want to revisit.

### Track what the characters know

| A question that comes up while writing | How to investigate it |
| --- | --- |
| Where did I establish the ferry rules? | Press `Ctrl+Shift+F` for [book-wide search](docs/guide.md#本书资料检索). Look through manuscript text, rough drafts, aliases, worldbuilding notes, and plot records. Click a match to return to the source |
| Could Lin Chu call the captain by name in chapter 2? | In the [character knowledge log](docs/cast-knowledge.png), record that she learns his name from a ticket in chapter 3. Set the cutoff (截至) to chapter 2 to see what she knew at that point |
| Where will the lights make sense to the reader? | Log a clue under Plot management (剧情管理), link it to a storyline, and plan a payoff. When chapter 5 reveals the lamps on a rail cart, record the payoff against the original clue |
| Does a flashback put someone in two places at once? | On the [timeline](docs/plot-timeline.png), record the story day, time, place, and participants. Check the sequence of events, the movement of important objects, and deadlines |
| Which summaries need updating after a rewrite? | Open Story memory (故事记忆). Review chapter summaries first, then volumes and the whole book. Changes to source text or lower-level summaries flag outdated entries. You decide when to summarize |

### Revise in passes

1. Open Annotations → Book annotations and revision → Revision desk (批注 → 全书批注与修订 → 修订工作台). Create a pass called “Check the timeline.” Choose the whole book, a volume, a range, or individual chapters. Save a snapshot (存快照) before major edits.
2. Run the local consistency checks (一致性检查) for repeated passages, similar paragraphs across chapters, and variations in character names. Compare two excerpts to decide whether the repetition is intentional.
3. Resolve notes and check off chapters as you go. Editing a checked chapter flags it for another look (待复核). Checking off a chapter leaves its finalization status and edit protection unchanged.
4. Use the [change overview](docs/revision-overview.png) to review additions and deletions. In Version history (版本历史), compare drafts and restore a passage, a chapter, or the entire book.

| Follow a clue from setup to payoff | Review each chapter in a revision pass |
| --- | --- |
| [![Clues and linked chapters](docs/plot-hooks.png)](docs/plot-hooks.png) | [![Revision passes, chapter status, and annotations](docs/revision-desk.png)](docs/revision-desk.png) |

## Keyboard shortcuts

| Default shortcut | Action | Default shortcut | Action |
| --- | --- | --- | --- |
| `Ctrl+S` | Save the manuscript | `Ctrl+G` | Jump to a chapter |
| `Ctrl+F` | Find text | `Ctrl+H` | Preview replacements |
| `Ctrl+Shift+F` | Search book materials | `Ctrl+Shift+D` | Toggle split view |
| `Ctrl+Tab` | Next chapter tab | `Ctrl+Alt+←` | Return to the last edit |
| `Ctrl+Shift+P` | Clean up formatting | `Ctrl+Shift+T` | Toggle typewriter mode |
| `Ctrl+,` | Editor settings | `F1` | Open the Tutorial Center or contextual help |

Editor settings let you change writing shortcuts, fonts, and paragraph spacing. You can save [themes](docs/appearance-settings.png) and [tool layouts](docs/layout-tools.png). In a practice window, `F1` hides or shows the lesson card.

## AI assistant

**Try it without an API key.** Press `F1` and choose AI chat (AI 对话), AI drafting (AI 创作), or Prompts (提示词). The [offline demonstrations](docs/guide.md#ai-离线演示) use scripted replies and sample drafts. They consume no tokens. The connection test in a lesson is a demonstration only.

### Connect a model

1. From the bookshelf, open Model management → Configure models (模型管理 → 配置模型). You can also use Model settings (模型设置) in the lower-left corner of the writing desk. Enter the base URL of a Chat Completions-compatible service, including any required path such as `/v1`. Supply an API key if the service requires one.
2. Click Fetch models (获取模型) or type a model ID. Outside a lesson, Test connection (测试连接) sends a short request asking for “OK” without attaching your manuscript. Your provider may charge for it. Click Save all settings (保存全部设置) when you are ready.
3. You can [assign different models](docs/model-profiles.png) to conversation and reader feedback, drafting, and summaries. If you enable a fallback model, certain connection failures or service errors may send the same request to the fallback provider.

> **Review the context before sending.** A remote service receives your question, prompts, conversation history, and the manuscript excerpts included in the request. Prefer HTTPS. Remote HTTP exposes your key and text in transit. MoTing [asks for confirmation](docs/model-http.png) before first use or when saving the address. Enter the key again if you change the endpoint.

### Discuss a scene, get feedback, and draft

- **Ask about a passage.** Select text and right-click Send to AI chat (发送至 AI 对话). Review the references and request preview (发送预览) in the separate assistant window. Ask whether Lin Chu has enough evidence to conclude that the boat moved. Follow citations back to the source or [branch the conversation](docs/chat-branch.png) from a message.
- **Limit spoilers.** Under Reading perspective (阅读视角), set the last chapter read to chapter 2. A first-time reader session draws on the manuscript up to that point and leaves out later chapters, author outlines, and private story notes. Your own question can still give away the answer.
- **Review drafts before applying them.** Under Drafting (创作), start with an outline or a rough draft. You can also request a [rewrite of a selection](docs/guide.md#局部改写). Compare alternatives side by side, edit the version you prefer, and decide whether to accept it.
- **Review changes individually.** Press `Ctrl+Shift+E` for [assisted revision](docs/guide.md#协同改稿) (协同改稿). Select a passage or the entire chapter and accept, reject, or edit each suggestion. To keep the voice consistent, [save a passage as a style sample](docs/guide.md#设置文风叙事与偏好) and include it when drafting.
- **Control prompts and usage.** Duplicate a preset, organize instructions by task, and restore earlier versions. The preview estimates the size of the input. Usage under a reply comes from the provider. “未返回” means the service omitted a figure, so the cost cannot be inferred from it.

![Two sample drafts in the offline demonstration. Compare on the left and edit the version to accept on the right](docs/tutorial-compare.png)

**Check the destination before accepting.** Continue from outline (细纲续写) appends to the end of the chapter. Generate from outline (细纲生成), Expand from outline (细纲扩写), and Generate from rough draft (粗稿生成) replace the chapter manuscript. Generate rough draft from outline (细纲生成粗稿) changes only the rough draft. Ordinary conversation leaves the manuscript untouched.

## Export and backup

| Goal | Format and location | What happens |
| --- | --- | --- |
| Submit a manuscript or share a reading copy | Writing desk → Export (导出) → TXT, Markdown, HTML, DOCX, or EPUB | Exports the selected manuscript or rough draft. End-of-chapter annotations are off by default. AI conversations are excluded |
| Move one book to another computer | Export → Complete MoTing project (墨汀完整作品), `.mtw` | Choose 导入作品 → 导入 MTW on the destination bookshelf. Import creates an independent copy with rough drafts, story notes, annotations, conversations, and retained history |
| Move a library or restore selected settings | Bookshelf → Backup management → Library backup (备份管理 → 整库备份), `.mtbak` | Preview the contents under Restore backup (恢复备份). **Selecting the manuscript library (书稿库) replaces the destination account’s entire bookshelf** |

**Keep a backup on a separate drive.** Under 备份管理, enable [automatic `.mtw` backups](docs/external-backup.png) and choose an external folder. MoTing can check on the first close of each day, every time you close a book, or at intervals while you write. A manual export captures the book at the time of export.

- New installations use `%APPDATA%\MotingWriter` by default. Accounts upgraded from LoreWeaver may still use `%APPDATA%\LoreWeaver`. To find your active manuscript folder, open 设置 → 书架偏好 → 打开目录.
- Legacy `.lw` projects and `.lwbak` backups can be imported or restored without renaming. On a new computer, enter API keys again. Backups omit keys and remote HTTP approvals.
- Local accounts keep bookshelves separate. There is no automatic sync. **Manuscripts, conversations, project files, and backups are unencrypted.** An `.mtw` file can include old drafts, deleted text, and private prompts. For a reading copy, choose a format such as DOCX or EPUB.

## Writing stats and optional activities

MoTing counts **non-whitespace characters**, including punctuation. An English word can count as several characters. Click 今日净增 in the status bar to open the [writing calendar](docs/stats-calendar.png). It tracks additions, deletions, and net change separately for the manuscript and rough draft. Adding 500 characters and deleting 700 gives a daily net of **−200**. The Author Center tracks manual typing and active writing time separately. Deleting text leaves earned rewards intact.

Between sessions, you can earn ink by checking in, collect titles, fish, decorate a study, or visit MoTing Town. The [leisure guides](docs/tutorial-leisure.png) cover the in-app markets, blackjack, serialization, and running a publishing house. Readership statistics are calculated locally. Generating AI reader comments requires a separate confirmation.

Turn off 启用休闲娱乐 under Settings → Bookshelf preferences (设置 → 书架偏好) to hide the activities and pause rewards while keeping your progress. To hide the shortcuts alone, use Custom layout (自定义布局). Include 养成进度 in a library backup to move this progress to a new computer.

## FAQ

<details>
<summary>How do I recover deleted text or an entire chapter?</summary>

Try `Ctrl+Z` for a recent deletion. After leaving a chapter, open Version history (版本历史) to preview, copy, or restore an earlier draft. Check the Recycle Bin (回收站) for deleted volumes, chapters, and reference entries. Star versions you want to keep out of automatic rotation.

</details>

<details>
<summary>How do I add one book without replacing the others?</summary>

Export the book as `.mtw` and use Import work (导入作品) on the other computer. Even with a matching title, MoTing creates a separate copy. Before restoring from `.mtbak`, back up the destination account and review which data will be replaced.

</details>

<details>
<summary>Why can I list models but still get an error when sending a message?</summary>

Check the exact model ID, endpoint path, and permissions on the API key. If the service rejects `stream_options`, disable 请求流式用量 and try again. If it rejects a generation parameter, restore the defaults and enable parameters one at a time. See [model configuration and usage](docs/guide.md#配置模型与查看-token-用量) in the Chinese manual.

</details>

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

[User manual (Chinese)](docs/guide.md) · [Writing example (Chinese)](docs/workflow.md#1-把疑问带进对话) · [Changelog (Chinese)](docs/changelog.md) · [简体中文](README.md)
