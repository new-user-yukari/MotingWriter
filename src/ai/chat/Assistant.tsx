import { useState, useLayoutEffect, useEffectEvent } from "react";
import { usePrompts } from "../prompts/usePrompts";
import { useChat, type Props } from "./useChat";
import { Creation } from "../creation/Creation";
import type { Task } from "../creation/ai";
import "./assistant.css";

export function Assistant(
  props: Props & {
    draftHost: HTMLDivElement | null;
    switchTask: (task: "chat" | "creation", id: string) => void;
    flushDrafts: React.RefObject<() => boolean>;
  },
) {
  const [creating, create] = useState(false);
  const [style, setStyle] = useState<Task["style"]>("细纲生成");
  const [reference, setReference] = useState<{
    token: string;
    text: string;
    chapterId: string;
  }>();
  const { book } = props;
  const changeModel = useEffectEvent(props.switchTask);
  useLayoutEffect(
    () =>
      window.desk.onTool((id, event) => {
        if (id === "chat" && event.type === "selectModel")
          changeModel(event.task, event.profile);
        if (id === "chat" && event.type === "assistantMode")
          create(event.creating);
      }),
    [],
  );
  const prompts = usePrompts(
    book,
    creating ? style : "对话",
    props.models.demo === "prompt",
  );
  const open = useChat({
    ...props,
    show: !creating,
    prompts,
    onQuote: () => {
      create(false);
      window.desk.openTool("chat");
    },
    onCreate: (text) => {
      setReference({
        token: crypto.randomUUID(),
        text,
        chapterId: book.chapters[book.index].id!,
      });
      create(true);
    },
  });
  return (
    <Creation
      {...props}
      model={props.models.creationModel}
      visible={open && creating}
      prompts={prompts}
      reference={reference}
      style={style}
      setStyle={setStyle}
    />
  );
}
