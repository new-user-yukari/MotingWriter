# <img src="docs/moting-icon.png" width="42" alt=""> MoTing Writer · 墨汀

[简体中文](README.md) · **English**　|　Windows · Simplified Chinese interface · v0.24.4

**MoTing Writer is an AI writing workspace for novelists.** You set the plot and key dialogue. The AI can draft scenes using earlier chapters, what each character knows, and samples of your prose. Compare versions side by side and decide what goes into the manuscript.

## AI writing

| Feature | What it does |
| --- | --- |
| **Drafting** | Start, continue, or expand a chapter from an outline. Turn the action and dialogue in a rough draft into finished scenes |
| **Book-wide search** | Ask which chapters a change to a story detail might affect. The AI can follow leads through multiple searches and cite the original passages |
| **Character knowledge** | Track when each character learns a secret to help the AI avoid revealing it too soon. Your rough draft and outline take priority |
| **Voice and revision** | Use your own prose as a style reference. Review edits to a passage or chapter and accept, reject, or rewrite each suggestion |
| **Simulated readers** | Set a reading cutoff and compare reactions, character impressions, and predictions to see if a twist is too easy to guess |
| **Story notes** | Turn decisions from a conversation into proposed updates to character profiles, worldbuilding, outlines, and clues. Review each change before applying it |

| Book-wide search with citations | Side-by-side drafts from the offline demo |
| --- | --- |
| [![An AI response with links to the source passages](docs/work-query.png)](docs/work-query.png) | [![Two versions of the same scene in the draft preview](docs/tutorial-compare.png)](docs/tutorial-compare.png) |

MoTing supports local and remote Chat Completions-compatible services, separate models for chat, drafting, and summaries, and custom prompts and generation settings. A request preview shows the selected material and estimated token count. Replies show actual usage and cache hits when the provider reports them.

## Tools for long manuscripts

- **Writing desk** · Chapter tabs, split view for rough drafts and prose, full-text search, annotations, and a writing calendar.
- **Story planning** · Character profiles, relationship maps, multiple storylines, timelines, clue tracking, and summaries you control.
- **Revision and recovery** · Revision passes, cross-chapter checks for repeated passages and inconsistent names, version comparisons, and selective restoration.

## Export and backup

Import TXT files with automatic chapter detection. Export reading copies as TXT, Markdown, HTML, DOCX, or EPUB. A `.mtw` project contains one complete book. A `.mtbak` backup supports library migration and selective restoration.

Manuscripts stay on your computer. Writing, search, revision, and export work offline. When you use a remote model, the selected content goes to that provider.

[User manual (Chinese)](docs/guide.md) · [AI writing example (Chinese)](docs/workflow.md#1-把疑问带进对话) · [Model setup (Chinese)](docs/guide.md#配置模型与查看-token-用量) · [Run from source](docs/build.md#run-from-source) · [Changelog (Chinese)](docs/changelog.md)
