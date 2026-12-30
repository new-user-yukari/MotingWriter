import { isStyleGroup } from "./presetStyle";
import { PrivacyButton } from "./PromptExport";
import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Plus,
  Settings2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  blockPositions,
  blockTasks,
  type PromptPreset,
  type PromptBlock,
} from "./prompts";
import {
  assignGroup,
  changeGroup,
  dissolveGroup,
  groupModes,
  setScope,
  textChoices,
  toggleBlock,
  toggleGroup,
  type PromptGroup,
  type Arrangement,
} from "./promptGroups";

function GroupDialog({
  group,
  existing,
  save,
  remove,
  close,
}: {
  group: PromptGroup;
  existing: PromptGroup[];
  save: (group: PromptGroup) => void;
  remove: () => void;
  close: () => void;
}) {
  const [name, rename] = useState(group.name),
    [mode, choose] = useState(group.mode);
  const [mark, setMark] = useState(group.style);
  const style = isStyleGroup({ name, mode, style: mark });
  const editing = existing.some((g) => g.id === group.id);
  const duplicate = existing.some(
    (g) => g.id !== group.id && g.name.trim() === name.trim(),
  );
  return (
    <dialog
      className="promptGroupDialog"
      aria-label="设置提示词分组"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
    >
      <div className="groupTop">
        <strong>{editing ? "编辑分组" : "新建分组"}</strong>
        <button aria-label="关闭分组设置" onClick={close}>
          <X />
        </button>
      </div>
      <label>
        分组名称
        <input
          aria-label="分组名称"
          autoFocus
          maxLength={48}
          placeholder="例如 场景要求"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <div className="groupModes">
        {groupModes.map((k) => (
          <button
            key={k}
            data-mode={k}
            aria-pressed={mode === k}
            onClick={() => choose(k)}
          >
            {k}
          </button>
        ))}
      </div>
      <small>
        {duplicate
          ? "已有同名分组，请更换名称。"
          : mode === "互斥"
            ? "可选一条或全部关闭。切换至互斥时，若有多条开启，将先全部关闭。"
            : mode === "联动"
              ? "同组条目一起开关，适用任务跟随第一条。插入位置可分别设置。原开关不一致时，先全部关闭。"
              : "每条可独立开关，也可整组开启或关闭。"}
      </small>
      {mode === "互斥" && (
        <label className="styleMark">
          <input
            type="checkbox"
            checked={style}
            onChange={(e) => setMark(e.target.checked)}
          />
          作为工坊文风
          <small>
            有内容且适用于创作的条目会出现在「写作工坊 → 叙事设置 →
            文风」，每本书可单独选择。
          </small>
        </label>
      )}
      <div className="groupBottom">
        {editing && (
          <button className="dissolveGroup" onClick={remove}>
            解散分组
          </button>
        )}
        <button onClick={close}>取消</button>
        <button
          disabled={!name.trim() || duplicate}
          className="primary submitGroup"
          onClick={() =>
            save({
              ...group,
              name: name.trim(),
              mode,
              style: mode === "互斥" ? mark : undefined,
            })
          }
        >
          {editing ? "保存分组" : "创建分组"}
        </button>
      </div>
    </dialog>
  );
}

type LoadDraft = {
  block: PromptBlock;
  choices: ReturnType<typeof textChoices>;
};
function ImportText({
  source,
  close,
  apply,
}: {
  source: LoadDraft;
  close: () => void;
  apply: (text: string) => void;
}) {
  const [search, filter] = useState("");
  const [selected, pick] = useState(0);
  const rows = source.choices.filter((item) =>
    item.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const entry = rows[selected];
  return (
    <dialog
      className="promptGroupDialog textPicker"
      aria-label="载入条目正文"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
    >
      <div className="groupTop">
        <strong>载入「{source.block.name}」</strong>
        <button aria-label="关闭条目导入" onClick={close}>
          <X />
        </button>
      </div>
      {source.choices.length > 1 && (
        <input
          type="search"
          aria-label="筛选文件条目"
          placeholder="输入名称筛选条目"
          value={search}
          onChange={(e) => {
            filter(e.target.value);
            pick(0);
          }}
        />
      )}
      <select
        aria-label="文件中的条目"
        value={selected}
        onChange={(e) => pick(+e.target.value)}
      >
        {rows.map((r, i) => (
          <option key={i} value={i}>
            {r.name} · {r.text.length.toLocaleString()} 字符
          </option>
        ))}
      </select>
      <pre>{entry?.text ?? "没有匹配的条目。"}</pre>
      <small>
        只替换此条目的正文，保留原开关、适用任务和位置。外部脚本不会执行，请核对后再填入。
      </small>
      <div className="groupBottom">
        <button onClick={close}>取消</button>
        <button
          disabled={!entry}
          className="primary useBlockText"
          onClick={() => entry && apply(entry.text)}
        >
          填入正文
        </button>
      </div>
    </dialog>
  );
}

export function PromptBlocks({
  draft,
  edit,
  expanded,
  expand,
}: {
  expanded: string[];
  expand: Dispatch<SetStateAction<string[]>>;
  draft: PromptPreset;
  edit: (p: Partial<PromptPreset>) => void;
}) {
  const a: Arrangement = {
    groups: draft.groups ?? [],
    blocks: draft.blocks ?? [],
  };
  const { groups, blocks } = a;
  const [groupDraft, configure] = useState<PromptGroup>();
  const [flat, showFlat] = useState(false);
  const [source, load] = useState<LoadDraft>();
  const picker = useRef<HTMLInputElement>(null),
    target = useRef<PromptBlock | null>(null);
  const grouped = groups.length > 0 && !flat;
  const indices = new Map(blocks.map((b, i) => [b.id, i]));
  const bins = new Map<string, PromptBlock[]>();
  for (const b of blocks) {
    const id = b.groupId ?? "";
    if (!bins.has(id)) bins.set(id, []);
    bins.get(id)!.push(b);
  }
  function showGroup(id: string) {
    showFlat(false);
    expand((list) => (list.includes(id) ? list : [...list, id]));
    requestAnimationFrame(() =>
      document
        .getElementById("group-" + id)
        ?.scrollIntoView({ block: "nearest" }),
    );
  }
  function reveal(id: string) {
    requestAnimationFrame(() => {
      const row = document.getElementById("block-" + id);
      row?.scrollIntoView({ block: "nearest" });
      row?.querySelector("textarea")?.focus();
    });
  }
  function update(block: PromptBlock, patch: Partial<PromptBlock>) {
    edit({
      blocks: blocks.map((b) => (b.id === block.id ? { ...b, ...patch } : b)),
    });
  }
  function move(first: PromptBlock, second: PromptBlock) {
    const next = blocks.slice();
    const i = indices.get(first.id)!,
      j = indices.get(second.id)!;
    [next[i], next[j]] = [next[j], next[i]];
    edit({ blocks: next });
  }
  function add(group?: PromptGroup) {
    const linked = group?.mode === "联动" ? bins.get(group.id)?.[0] : undefined;
    const b: PromptBlock = {
      id: crypto.randomUUID(),
      name: `条目 ${blocks.length + 1}`,
      text: "",
      scope: linked?.scope ?? "全部",
      position: "任务后",
      enabled: linked?.enabled ?? group?.mode !== "互斥",
      ...(group && { groupId: group.id }),
    };
    edit({ blocks: [...blocks, b] });
    if (group) showGroup(group.id);
    reveal(b.id);
  }
  function place(b: PromptBlock, id: string) {
    const next = assignGroup(a, b.id, id);
    const changed = next.blocks[indices.get(b.id)!];
    if (
      (changed.enabled !== b.enabled || changed.scope !== b.scope) &&
      !confirm(
        `移动后条目将${changed.enabled ? "开启" : "关闭"}，适用任务为「${changed.scope}」。继续？`,
      )
    )
      return;
    edit(next);
    if (grouped && id) showGroup(id);
    reveal(b.id);
  }
  async function importText(file: File) {
    const block = target.current;
    if (!block) return;
    target.current = null;
    try {
      if (file.size > 16 * 1024 * 1024)
        throw Error("请选择不超过 16 MB 的文本文件。");
      const choices = textChoices(file.name, await file.text());
      if (!choices.length || !choices[0].text.trim())
        throw Error("文件中没有正文。");
      load({ block, choices });
    } catch (e) {
      alert(e instanceof SyntaxError ? "JSON 文件无法解析。" : String(e));
    }
  }
  function renderBlock(b: PromptBlock, i: number, rows: PromptBlock[]) {
    const group = groups.find((g) => g.id === b.groupId);
    const exclusive = group?.mode === "互斥";
    return (
      <div
        key={b.id}
        className="promptBlock"
        id={"block-" + b.id}
        data-active={b.enabled}
      >
        <div className="blockHeading">
          <input
            type={exclusive && grouped ? "radio" : "checkbox"}
            name={exclusive && grouped ? "choice-" + group.id : undefined}
            aria-label="启用条目"
            title={
              exclusive
                ? "选择此项，可在组标题关闭"
                : group?.mode === "联动"
                  ? "同时切换本组全部条目"
                  : "启用条目"
            }
            checked={b.enabled}
            onChange={(e) => edit(toggleBlock(a, b.id, e.target.checked))}
          />
          <input
            aria-label="条目名称"
            value={b.name}
            onChange={(e) => update(b, { name: e.target.value })}
          />
          {groups.length > 0 && (
            <select
              className="groupTarget"
              aria-label="所属分组"
              title={group?.name ?? "未分组"}
              value={b.groupId ?? ""}
              onChange={(e) => place(b, e.target.value)}
            >
              <option value="">未分组</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="适用任务"
            title={group?.mode === "联动" ? "同时修改本组任务范围" : "适用任务"}
            value={b.scope}
            onChange={(e) =>
              edit(setScope(a, b.id, e.target.value as PromptBlock["scope"]))
            }
          >
            {blockTasks.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="注入位置"
            value={b.position}
            onChange={(e) =>
              update(b, { position: e.target.value as PromptBlock["position"] })
            }
          >
            {blockPositions.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <div className="blockActions">
            <PrivacyButton
              active={!!b.private}
              toggle={() => update(b, { private: !b.private })}
            />
            <button
              title="载入条目正文"
              onClick={() => {
                target.current = b;
                picker.current?.click();
              }}
            >
              <Upload />
            </button>
            <button
              title="上移条目"
              disabled={!i}
              onClick={() => move(b, rows[i - 1])}
            >
              <ArrowUp />
            </button>
            <button
              title="下移条目"
              disabled={i === rows.length - 1}
              onClick={() => move(b, rows[i + 1])}
            >
              <ArrowDown />
            </button>
            <button
              title="移除条目"
              onClick={() => {
                if (!b.text || confirm(`移除「${b.name}」？`))
                  edit({ blocks: blocks.filter((x) => x !== b) });
              }}
            >
              <Trash2 />
            </button>
          </div>
        </div>
        <textarea
          aria-label="条目提示词"
          placeholder={
            exclusive
              ? "输入提示词，或用上方的导入按钮选择 TXT / JSON 正文。"
              : "例如，请以 {{char}} 的口吻和 {{user}} 讨论《{{book}}》中的线索。"
          }
          value={b.text}
          onChange={(e) => update(b, { text: e.target.value })}
        />
        {group && (
          <small className="blockMeta">
            编排序号 {indices.get(b.id)! + 1}　·　
            {b.text.length.toLocaleString()} 字符
          </small>
        )}
      </div>
    );
  }
  function renderGroup(g: PromptGroup) {
    const members = bins.get(g.id) ?? [],
      on = members.filter((b) => b.enabled),
      open = expanded.includes(g.id);
    const count = on.reduce((n, b) => n + b.text.length, 0);
    return (
      <div
        key={g.id}
        id={"group-" + g.id}
        className="promptGroup"
        data-kind={g.mode}
      >
        <div className="groupHeader">
          <button
            className="foldGroup"
            aria-expanded={open}
            title={g.name}
            onClick={() =>
              expand(
                open
                  ? expanded.filter((id) => id !== g.id)
                  : [...expanded, g.id],
              )
            }
          >
            {open ? <ChevronDown /> : <ChevronRight />}
            <strong>{g.name}</strong>
            <small>{isStyleGroup(g) ? "工坊文风 · 互斥" : g.mode}</small>
          </button>
          <small title="已启用条目数与原始字符数">
            {on.length}/{members.length} · {count.toLocaleString()} 字符
          </small>
          {g.mode === "互斥" ? (
            <select
              aria-label={g.name + "选项"}
              value={on[0]?.id ?? ""}
              onChange={(e) => {
                const id = e.target.value;
                edit(
                  id ? toggleBlock(a, id, true) : toggleGroup(a, g.id, false),
                );
                if (id && !members.find((b) => b.id === id)?.text.trim()) {
                  showGroup(g.id);
                  reveal(id);
                }
              }}
            >
              <option value="">关闭</option>
              {members.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name || "未命名"}
                </option>
              ))}
            </select>
          ) : (
            <button
              className="flipGroup"
              disabled={!members.length}
              onClick={() => edit(toggleGroup(a, g.id, !on.length))}
            >
              {on.length ? "全部关闭" : "全部开启"}
            </button>
          )}
          <button title="组内新增条目" onClick={() => add(g)}>
            <Plus />
          </button>
          <button title="编辑分组" onClick={() => configure(g)}>
            <Settings2 />
          </button>
        </div>
        {open && (
          <div className="groupInner">
            {g.mode === "联动" && (
              <small>开关与适用任务联动。各条目的插入位置可以不同。</small>
            )}
            {g.mode === "互斥" && (
              <small>同组最多启用一项。在组标题选择「关闭」可停用全部。</small>
            )}
            {!members.length && (
              <small>
                点右上角的加号新建，或在已有条目的「所属分组」中选择本组。
              </small>
            )}
            {members.map(renderBlock)}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="promptBlocks">
      <input
        ref={picker}
        hidden
        type="file"
        aria-label="条目正文文件"
        accept=".txt,.json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void importText(file);
        }}
      />
      <div className="macroBar">
        <label>
          作者称呼
          <input
            aria-label="作者称呼"
            placeholder="作者"
            maxLength={64}
            value={draft.userName ?? ""}
            onChange={(e) => edit({ userName: e.target.value })}
          />
        </label>
        <div className="blockActions">
          <button
            className="addGroup"
            onClick={() =>
              configure({ id: crypto.randomUUID(), name: "", mode: "普通" })
            }
          >
            <FolderPlus />
            新建分组
          </button>
          <button className="addBlock" onClick={() => add()}>
            <Plus />
            新增条目
          </button>
        </div>
      </div>
      <div className="blockModes">
        {groups.length > 0 && (
          <button className="flatToggle" onClick={() => showFlat(!flat)}>
            {flat ? "按组查看" : "按编排顺序查看"}
          </button>
        )}
        <details>
          <summary>适用任务、变量与编排说明</summary>
          <p>
            「对话」包括对话写作、作品查询和作品管理。「创作」指独立创作页的五种任务。想让一条规则在两边都生效，选「全部」。
          </p>
          <p>
            插入位置优先，同一位置按编排序号发送。分组只管理开关。初读对话不带入预设。
          </p>
          <div className="macroNames">
            {Object.entries({
              user: "作者称呼",
              char: "当前人格",
              book: "书名",
              volume: "卷名",
              chapter: "章名",
              task: "当前任务",
            }).map(([k, v]) => (
              <span key={k}>
                <code>{"{{" + k + "}}"}</code> {v}
              </span>
            ))}
          </div>
        </details>
      </div>
      <div className="blockList">
        {grouped && groups.map(renderGroup)}
        {grouped && bins.get("")?.length && <h4>未分组</h4>}
        {(grouped ? (bins.get("") ?? []) : blocks).map(renderBlock)}
        {!groups.length && !blocks.length && (
          <div className="blockEmpty">
            点「新建分组」设置普通、互斥或联动组，也可以直接添加独立条目。
          </div>
        )}
      </div>
      {groupDraft && (
        <GroupDialog
          group={groupDraft}
          existing={groups}
          close={() => configure(undefined)}
          save={(g) => {
            edit(changeGroup(a, g));
            configure(undefined);
            showGroup(g.id);
          }}
          remove={() => {
            if (confirm("解散分组并保留所有条目和当前开关？")) {
              edit(dissolveGroup(a, groupDraft.id));
              configure(undefined);
            }
          }}
        />
      )}
      {source && (
        <ImportText
          source={source}
          close={() => load(undefined)}
          apply={(text) => {
            update(source.block, { text });
            load(undefined);
          }}
        />
      )}
    </div>
  );
}
