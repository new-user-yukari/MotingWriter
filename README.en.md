# <img src="docs/moting-icon.png" width="42" alt=""> MoTing Writer · 墨汀

[简体中文](README.md) · **English**　|　Windows desktop · Simplified Chinese interface · v0.24.4

**An AI writing workspace for long-form fiction.**

In chapter 2, ask the AI to draft two versions of a scene using your rough draft and what the characters know at that point. To test a twist, let it read only the first two chapters. If you decide to change that clue in chapter 80, have it search the book for passages you may need to revise.

[Quick start](#quick-start) · [Connect a model](#connect-a-model) · [How the AI reads your book](#how-the-ai-reads-your-book) · [Draft and revise](#from-outline-to-final-draft) · [Export and backup](#export-and-backup) · [Run from source](#run-from-source)

## One ferry crossing, two drafts

Imagine writing chapter 2 of *Fog Harbor Chronicles* (《雾港纪事》). Here’s the brief you give the assistant.

> The ferry must wait for the third bell before casting off. The second bell is still ringing when Lin Chu sees the shore lights slip backward. Stay with what she can observe. Save the explanation for chapter 5.

In one draft, Lin Chu braces for a gust of wind. A strand of hair hangs perfectly still against her cheek. In the other, she lines up a lamp with a notch in the gunwale and watches the light slide all the way to the stern. **Which do you want the reader to question first, the boat or the lights?**

![MoTing’s AI draft preview. Compare the first version on the left with the editable second version on the right. Only the accepted version goes into the manuscript.](docs/tutorial-compare.png)

*The screenshot shows two scripted drafts from the offline AI drafting lesson. Press `F1` to try the comparison tools. To generate new prose for your own book, [connect a model](#connect-a-model).*

Already have the dialogue? [Start with your rough draft](docs/guide.md#写粗稿再生成正文) and ask the AI to build the scene around it. Your rough draft survives the rewrite. If you want to sleep on a decision, MoTing saves unaccepted drafts and your edits by chapter so you can compare them again after restarting.

## How the AI reads your book

### What does the character know in chapter 2?

Lin Chu only learns the captain’s name, Shen Yan, from a ticket in chapter 3. One chapter earlier, she should still call him “Captain.”

Record the source and the chapter in the [character knowledge log](docs/cast-knowledge.png). When you include character updates (人物动态) in a drafting request, MoTing separates what each character knows at the start of the chapter from what they learn during it. **Your current instructions, rough draft, and outline take priority.** You can try a new plot direction before updating the log.

### What if you change an early clue in chapter 80?

Open the separate AI assistant window, switch to Book query (作品查询), and ask “If the crew casts off at the second bell instead of the third, which scenes and story notes would I need to change?” The AI can follow leads through several rounds of search. Click the numbered citations in its reply to check the passages behind its answer.

Once you settle on a change, switch to Book management (作品管理). The AI can propose updates to character profiles, worldbuilding notes, outlines, and clues. Edit, accept, or reject each item. MoTing creates a backup before applying changes. These proposals cannot rewrite manuscript text or delete entries.

| [Book query](docs/work-query.png) · Check the sources | [Book management](docs/work-review.png) · Review proposed updates |
| --- | --- |
| [![An answer with numbered sources and a search history](docs/work-query.png)](docs/work-query.png) | [![A checklist of proposed changes to characters and story notes](docs/work-review.png)](docs/work-review.png) |

### Can a reader guess the twist?

Set the [first-time reader’s cutoff](docs/reader-scope.png) to chapter 2. Ask “Do you think the ferry has moved? Which line made you think so?” This mode draws on the manuscript up to the cutoff and excludes later chapters, rough drafts, and author notes. Take care with the question itself, which can still give the twist away.

You can also invite several [simulated readers](docs/reader-comments.png) to comment on individual paragraphs, predict what happens next, or describe a character. Follow up on a reaction in a new conversation or turn it into an annotation beside the passage. Each simulated reader makes a separate model request.

### Inspect the context before you send

- **Choose the evidence.** Type `@` in chat to include a chapter, character profile, worldbuilding entry, or note. To ask about a specific line, select it in the editor and right-click Send to AI chat (发送至 AI 对话).
- **Budget for earlier chapters.** Choose how far back to look and enable [smart context allocation](docs/guide.md#智能分配前文) (智能分配前文). MoTing prioritizes recent prose and can use approved, up-to-date summaries when space runs short. Allocation runs locally. You decide when to generate summaries.
- **Review the request.** Open [Request preview](docs/tokens-chat.png) (发送预览) to inspect instructions, conversation history, selected passages, and estimated token use. A search can miss relevant passages, so check the original text before deciding whether something is a continuity error.

## From outline to final draft

| What you want to do | How MoTing helps |
| --- | --- |
| Turn a few beats into a chapter | Generate a rough draft from an outline, refine the key dialogue, then draft the prose. If the opening is already on the page, continue from the last paragraph |
| Keep the narrative voice consistent | [Save a passage as a style sample](docs/guide.md#设置文风叙事与偏好). Choose when to include it, and set point of view, pacing, intensity, and dialogue preferences |
| Revise a single exchange | Select a passage and press `Ctrl+Shift+E` for [assisted revision](docs/guide.md#协同改稿) (协同改稿). Review the additions and deletions, then accept, reject, or edit individual suggestions |
| Check continuity | Run a [targeted AI review](docs/plot-audit.png) for character knowledge, time, location, objects, world rules, clues, or cause and effect. Check the quoted evidence and turn a finding into a note or mark it as intentional |
| Explore another idea | [Branch a conversation](docs/chat-branch.png) at a message to preserve the original discussion. Send decisions to your outline and save loose ideas as notes |
| Reuse your writing instructions | Create [prompt presets](docs/guide.md#自定义提示词预设) by task. Group instructions, link related entries, or make alternatives mutually exclusive. Save named snapshots to compare or restore earlier versions |

<details>
<summary><strong>Where does the text go when I accept an AI draft?</strong></summary>

| Drafting mode | Starting point | What changes |
| --- | --- | --- |
| Generate from outline (细纲生成) | An outline with the chapter’s key beats | Replaces the chapter manuscript |
| Continue from outline (细纲续写) | An outline and existing prose | Appends new paragraphs at the end |
| Expand from outline (细纲扩写) | A scene that needs more detail | Replaces the chapter with the expanded version |
| Generate from rough draft (粗稿生成) | Actions and dialogue, no separate outline required | Replaces the manuscript and preserves the rough draft |
| Outline to rough draft (细纲生成粗稿) | A sequence of events to try out | Changes only the rough draft |

Ordinary chat leaves your manuscript untouched. MoTing makes a backup before applying a draft. If the source text, annotations, or reference material change, you can still view and copy the old draft, but direct application is disabled. [Draft preview and acceptance](docs/guide.md#预览与写入)

</details>

## Quick start

The tutorials and detailed manuals are in Simplified Chinese. This guide pairs English instructions with the Chinese labels you’ll see on screen.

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

To try AI writing first, open the [Tutorial Center](docs/tutorial-center.png) and choose AI chat (AI 对话), AI drafting (AI 创作), or Prompts (提示词). These three lessons use scripted examples and require no API key or tokens. Each lesson has its own practice manuscript and progress. All [8 courses](docs/tutorial-courses.png) and 30 help articles work offline.

### Connect a model

1. From the bookshelf, open Model management → Configure models (模型管理 → 配置模型). You can also use Model settings (模型设置) in the lower-left corner of the writing desk. Enter the base URL of a Chat Completions-compatible service, including any required path such as `/v1`. Supply an API key if the service requires one.
2. Click Fetch models (获取模型) or type a model ID. Outside a lesson, Test connection (测试连接) sends a short request asking for “OK” without attaching your manuscript. Your provider may charge for it. Click Save all settings (保存全部设置) when you are ready.
3. You can [assign different models](docs/model-profiles.png) to conversation and reader feedback, drafting, and summaries. If you enable a fallback model, certain connection failures or service errors may send the same request to the fallback provider.

> **Review the context before sending.** A remote service receives your question, prompts, conversation history, and the manuscript excerpts included in the request. Prefer HTTPS. Remote HTTP exposes your key and text in transit. MoTing [asks for confirmation](docs/model-http.png) before first use or when saving the address. Enter the key again if you change the endpoint.

Once connected, open a book and write a chapter outline or rough draft. Go to AI assistant → Drafting (AI 助手 → 创作), select a mode, inspect the full request (查看完整发送内容), and click Start drafting (开始创作). [Token usage and cache hits](docs/guide.md#查看每条回复的用量) depend on what the provider reports. Regenerating, requesting further revisions, and searching in multiple rounds can incur additional charges.

## Offline writing and revision

Writing, search, local checks, and export work offline. Press `Ctrl+Shift+D` to edit the rough draft and manuscript side by side, or keep an earlier chapter, outline, saved version, or AI draft in view.

![The writing desk with volumes, chapters, outline, manuscript, annotations, and tools](docs/chat-workspace.png)

- **Organize a long book.** Drag chapters between volumes. Use [chapter management](docs/chapter-manage.png) to split, merge, or renumber them. Track clues, payoffs, character movements, objects, and deadlines with [storylines and a timeline](docs/guide.md#剧情管理).
- **Revise in passes.** Start a pass in the [revision desk](docs/revision-desk.png) for a volume or a selection of chapters. Save a snapshot. Run local checks for repeated passages, similar paragraphs across chapters, and variations in character names. Editing a checked chapter flags it for review.
- **See how much changed.** The [writing calendar](docs/stats-calendar.png) records additions, deletions, and net change for rough drafts and manuscripts separately. Adding 500 characters and deleting 700 gives a daily net of −200. Counts include punctuation and exclude whitespace. An English word can count as several characters.

<details>
<summary>Keyboard shortcuts and workspace settings</summary>

| Default shortcut | Action | Default shortcut | Action |
| --- | --- | --- | --- |
| `Ctrl+S` | Save the manuscript | `Ctrl+G` | Jump to a chapter |
| `Ctrl+F` | Find text | `Ctrl+H` | Preview replacements |
| `Ctrl+Shift+F` | Search book materials | `Ctrl+Shift+D` | Toggle split view |
| `Ctrl+Tab` | Next chapter tab | `Ctrl+Alt+←` | Return to the last edit |
| `Ctrl+Shift+P` | Clean up formatting | `Ctrl+Shift+T` | Toggle typewriter mode |
| `Ctrl+,` | Editor settings | `F1` | Open the Tutorial Center or contextual help |

Editor settings let you change writing shortcuts, fonts, and paragraph spacing. You can save [themes](docs/appearance-settings.png) and [tool layouts](docs/layout-tools.png). In a practice window, `F1` hides or shows the lesson card.

</details>

<details>
<summary>Optional activities between writing sessions</summary>

Visit the Author Center to check in, earn ink, and collect titles. Go fishing, decorate a study, run a publishing house, or try serializing one of your books. Readership statistics run locally. AI reader comments require a separate confirmation. [Explore the leisure guides](docs/tutorial-leisure.png)

Turn off 启用休闲娱乐 under Settings → Bookshelf preferences (设置 → 书架偏好) to hide activities and pause rewards while keeping your progress. Include 养成进度 in a library backup to move that progress to another computer.

</details>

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
