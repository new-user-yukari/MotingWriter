<h1 align="center">
  <img src="docs/readme/moting.png" width="100%" alt="墨汀 · MoTing Writer">
</h1>

<p align="center">
  <strong>用对话创作长篇小说。</strong><br>
  和 AI 聊剧情、试写章节、推敲对白。哪些句子写进书里，由你决定。
</p>

<p align="center">⚠️ 本项目完全靠 <strong>xQc 级 Vibe Coding</strong> 写成——你已经被警告过了。</p>

<p align="center">
  <code>Windows</code> <code>v0.25.4</code> <code>书稿本地保存</code> <code>自选 AI 模型</code>
</p>

<p align="center">
  <strong>简体中文</strong> · <a href="README.en.md" lang="en">English</a>　|　<a href="docs/guide.md">手册</a> · <a href="docs/workflow.md">示例</a> · <a href="docs/build.md#从源码运行">源码运行</a>
</p>

## 自由写作，从哪儿开始？

**想写小说，却不知道第一句写什么？** 先和 AI [聊出开场](docs/workflow.md#只有一个念头)，再用同一段对话[起稿、续写或新建章节](docs/workflow.md#从一句灵感写到下一章)。候选稿可以自己改，也可以让 AI 接着改。

**脑子里有画面，落到纸上总差点意思？** 用[对话写作](docs/workflow.md#在对话里改一场戏)把“林初有点怕”改成一个小动作。哪句不对就接着聊，选好后直接写入正文或粗稿。

**粗稿只写了个大概？** 留下情节和关键对白，用[粗稿生成](docs/workflow.md#也可以从粗稿开始)让 AI 补上风声、停顿和人物反应。先看草稿，满意再写进正文。

<p align="center">
  <a href="docs/screenshots/tutorial/tutorial-compare.png">
    <picture>
      <source media="(max-width: 640px)" srcset="docs/readme/compare-stacked.png">
      <img src="docs/readme/compare.png" alt="《雾港纪事》教学样稿，同一场戏的两版开场，第二版可直接编辑">
    </picture>
  </a>
</p>

<p align="center"><em>同一份细纲，两种写法 · 《雾港纪事》第二章教学样稿</em></p>

也可以把聊定的情节追加到细纲，让 AI 参考前文和你的文风样本起稿。并排读两版，挑一版接着改。

## “送玉佩的老船夫，后来又出现过吗？”

墨汀能沿着线索多轮检索全书。点开回答中的编号就能核对引文，也可以从参考资料跳回原章。

<p align="center">
  <a href="docs/screenshots/ai/work-query.png"><img src="docs/readme/citations.png" alt="示例回答引用了周伯的人物档案、第二章赠玉和第三章重逢的原文"></a>
</p>

**作者知道的秘密，角色未必知道。** [人物认知账本](docs/guide.md#动态人物档案)按章节记录谁亲眼见过、谁听过传闻、谁还蒙在鼓里。写新章时，你在粗稿和大纲里的安排优先。

## 伏笔埋得太明显了吗？

让 AI 读者只读到第二章，看看他们在哪一句起了疑心。对同一段文字，推理迷盯上了没干的墨，追更的读者却在意落款的日期。

<p align="center">
  <a href="docs/screenshots/ai/reader-comments.png"><img src="docs/readme/readers.png" alt="模拟段评示例，两位读者分别质疑墨迹和落款日期"></a>
</p>

选中一条段评继续追问，或转成正文批注。用[协同改稿](docs/guide.md#协同改稿)逐句推敲。想统一前几章的人物称呼，可以[跨章改稿](docs/workflow.md#跨章统一人物称呼)，按章审核、一次写入。

## 写作台与模型

- **长篇管理**　双栏对照粗稿与正文，用时间轴、剧情线和伏笔记录跟踪进展。支持跨章检查、版本对比和局部恢复。
- **[接入模型](docs/guide.md#配置模型与查看-token-用量)**　支持兼容 Chat Completions 的本地或远程服务。对话、创作和手动摘要可以分别选模型，也能自定义提示词和生成参数。
- **用量与隐私**　发送前可核对引用资料和预计 Token 数。接口提供数据时，回复下方会显示实际用量和缓存命中率。使用远程模型时，所选内容会发给服务商。

## 导出与备份

书稿保存在本机，离线也能写作、检索、修订和导出。导入 TXT 可自动分章，导出支持 TXT、Markdown、HTML、DOCX 和 EPUB。用 `.mtw` 带走一部完整作品，用 `.mtbak` 备份整座书架或分项恢复。

[写作](docs/workflow.md#写作) · [AI 助手](docs/workflow.md#ai-助手) · [墨水与成就](docs/workflow.md#墨水与成就) · [投资](docs/workflow.md#投资) · [比特币](docs/workflow.md#比特币) · [连载与出版](docs/workflow.md#连载与出版)

[版本记录](docs/changelog.md) · [构建与测试](docs/build.md) · [休息一下，去墨汀湖钓鱼](docs/workflow.md#去墨汀湖钓一竿)

## 许可证

Copyright © 2026 new-user-yukari

墨汀采用 [GNU 通用公共许可证第 3 版](LICENSE)（`GPL-3.0-only`）。第三方组件保留各自的许可证。
