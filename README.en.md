<h1 align="center">
  <img src="docs/readme/moting.png" width="100%" alt="MoTing Writer · 墨汀">
</h1>

<p align="center">
  <strong>Write a novel through conversation.</strong><br>
  Talk through the plot, draft scenes, and refine dialogue with AI. You decide what makes the final cut.
</p>

<p align="center">⚠️ Built entirely through <strong>xQc-level vibe coding</strong> — you’ve been warned.</p>

<p align="center">
  <code>Windows</code> <code>v0.25.3</code> <code>Local files</code> <code>Your model</code>
</p>

<p align="center">
  <a href="README.md" lang="zh-Hans">简体中文</a> · <strong>English</strong>　|　<a href="docs/guide.md">Guide</a> · <a href="docs/workflow.md">Examples</a> · <a href="docs/build.md#run-from-source">Build</a>
</p>

## Start with whatever you have

**Stuck on the first line?** [Talk it through with AI](docs/workflow.md#只有一个念头). Start with “I want to write about a ferry that was never supposed to leave.” Use the same conversation to [draft the opening, continue a scene, or start a new chapter](docs/workflow.md#从一句灵感写到下一章).

**Know the scene but need the right words?** Ask AI to [revise a scene in chat](docs/workflow.md#在对话里改一场戏). Turn “Lin Chu was scared” into a small gesture, refine one suggestion, and apply the edits you choose to your manuscript or rough draft.

**Is your rough draft a little thin?** Sketch the action and key dialogue, then let AI [flesh out the scene](docs/workflow.md#也可以从粗稿开始) with the sound of the wind, a pause, or a reaction. Review the draft before it goes into your manuscript.

<p align="center">
  <a href="docs/screenshots/tutorial/tutorial-compare.png">
    <picture>
      <source media="(max-width: 640px)" srcset="docs/readme/compare-stacked.png">
      <img src="docs/readme/compare.png" alt="Two openings for the same scene in the tutorial. The second draft is editable.">
    </picture>
  </a>
</p>

<p align="center"><em>One outline, two openings · Prewritten drafts from the <strong>Fog Harbor Chronicles</strong> tutorial</em></p>

You can also send a plot point from chat to your outline. Draft from it with earlier chapters and samples of your prose as references, then compare versions side by side and edit your favorite.

## “Does the boatman who gave Lin Chu the pendant ever return?”

MoTing can follow clues across the book in multiple searches. Open a numbered citation to check the passage, or follow a source link back to the chapter.

<p align="center">
  <a href="docs/screenshots/ai/work-query.png"><img src="docs/readme/citations.png" alt="A sample answer cites Uncle Zhou’s profile, the gift in chapter two, and his return in chapter three."></a>
</p>

**Who knows the secret by chapter three?** [Character records](docs/guide.md#动态人物档案) track what each person witnessed, heard secondhand, or has yet to learn. Your rough draft and outline take priority when the AI writes a scene.

## Did you give the twist away?

Let AI readers see only the first two chapters. See which line makes them suspicious. In this example, a mystery fan notices the wet ink. Another reader wonders why the entry is dated ten years ago.

<p align="center">
  <a href="docs/screenshots/ai/reader-comments.png"><img src="docs/readme/readers.png" alt="Two simulated readers react to the same paragraph, one questioning the ink and the other the date."></a>
</p>

Ask a reader a follow-up question or save a comment as a manuscript note. Review individual edits in [revision view](docs/guide.md#协同改稿), or [revise several chapters together](docs/workflow.md#跨章统一人物称呼) to keep names consistent. Approve changes by chapter and undo the last batch if needed.

## Writing tools and models

- **Long manuscripts** — Keep rough drafts beside finished prose. Track timelines, storylines, and clues. Check for inconsistencies across chapters, compare versions, and restore individual passages.
- **[Model setup](docs/guide.md#配置模型与查看-token-用量)** — Connect a local or remote Chat Completions-compatible service. Choose separate models for chat, drafting, and on-demand summaries. Customize prompts and generation settings.
- **Usage and privacy** — Preview sources and estimated tokens before sending. Replies show usage and cache hit rates when the provider reports them. Remote models receive the material you select.

## Export and backup

Manuscripts stay on your computer. Write, search, revise, and export offline. Import TXT with automatic chapter detection, or export TXT, Markdown, HTML, DOCX, and EPUB. A `.mtw` file holds one complete novel. A `.mtbak` backup lets you migrate the library or restore selected items.

MoTing Writer’s interface and user guides are in Simplified Chinese. [Build and test instructions](docs/build.md#run-from-source) are available in English.

[Writing](docs/workflow.md#写作) · [AI assistant](docs/workflow.md#ai-助手) · [Ink and achievements](docs/workflow.md#墨水与成就) · [Investing](docs/workflow.md#投资) · [Bitcoin](docs/workflow.md#比特币) · [Serialization and publishing](docs/workflow.md#连载与出版)

[Changelog](docs/changelog.md) · [Take a break and go fishing at MoTing Lake](docs/workflow.md#去墨汀湖钓一竿)

## License

Copyright © 2026 new-user-yukari

MoTing Writer is licensed under the [GNU General Public License, version 3 only](LICENSE) (`GPL-3.0-only`). Third-party components retain their respective licenses.
