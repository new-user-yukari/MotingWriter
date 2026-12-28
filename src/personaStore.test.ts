import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { personaState } from "./personaStore";
import { builtInPersonas, type Persona, type PersonaChange } from "./personas";

const other = "book-" + randomUUID();
const first: Persona = {
  id: randomUUID(),
  name: "雾港守夜人",
  voice: "用短句说话，像在报潮汐。",
  example: "雾起了，留盏灯。",
};
const second = { ...first, id: randomUUID(), name: "雾港船夫" };

function read(book: string, raw: unknown) {
  return personaState(book, raw, undefined, () => assert.fail("读取不应写入"));
}

function write(book: string, raw: unknown, change: PersonaChange) {
  const writes: string[] = [];
  const state = personaState(book, raw, change, (data) => writes.push(data));
  assert.equal(writes.length, 1);
  const saved = JSON.parse(writes[0]);
  assert.deepEqual(read(book, saved), state);
  return saved;
}

function reject(raw: unknown, change: unknown, book: unknown = "book") {
  let writes = 0;
  assert.throws(() =>
    personaState(book as string, raw, change as PersonaChange, () => writes++),
  );
  assert.equal(writes, 0);
}

test("旧版下架人格回退普通，其他作品、自定义人格和原文件不受影响", () => {
  assert.deepEqual(
    builtInPersonas.map((p) => p.id),
    ["plain", "editor", "reader", "detective"],
  );
  for (const id of ["konata", "beatrice", "shinobu"]) {
    const raw = {
      personas: [first],
      selected: { book: id, [other]: first.id },
    };
    assert.equal(read("book", raw).activeId, "plain");
    assert.equal(read(other, raw).activeId, first.id);
    assert.equal(raw.selected.book, id);
    reject(raw, { action: "select", id });
    const saved = write(other, raw, { action: "select", id: first.id });
    assert.deepEqual(saved.selected, { book: "plain", [other]: first.id });
    assert.deepEqual(saved.personas, [first]);
  }
  reject({ personas: [], selected: { book: "unknown" } }, undefined);
});

test("默认 plain，所有内置人格可按书选择，但不落盘、不可覆盖或删除", () => {
  assert.deepEqual(read("book", undefined), {
    personas: builtInPersonas,
    activeId: "plain",
  });
  for (const { id } of builtInPersonas) {
    const raw = write("book", undefined, { action: "select", id });
    assert.deepEqual(raw, { personas: [], selected: { book: id } });
    assert.equal(read("book", raw).activeId, id);
    assert.equal(read(other, raw).activeId, "plain");
    reject(raw, { action: "save", persona: { ...first, id } });
    reject(raw, { action: "delete", id });
  }
});

test("增改人格全局可见，保存自动选中当前书，切换不影响其他书", () => {
  const draft = { ...first, name: ` ${first.name} ` };
  const raw = write("book", undefined, { action: "save", persona: draft });
  assert.deepEqual(raw, { personas: [first], selected: { book: first.id } });
  assert.equal(draft.name, ` ${first.name} `);
  assert.deepEqual(read(other, raw), {
    personas: [...builtInPersonas, first],
    activeId: "plain",
  });
  const added = write(other, raw, { action: "save", persona: second });
  assert.equal(read("book", added).activeId, first.id);
  assert.equal(read(other, added).activeId, second.id);
  const edit = { ...first, voice: "轻声细语。", example: "今夜风静。" };
  const updated = write(other, added, { action: "save", persona: edit });
  assert.deepEqual(updated.personas, [edit, second]);
  assert.equal(read(other, updated).activeId, edit.id);
  const switched = write(other, updated, { action: "select", id: second.id });
  assert.equal(read(other, switched).activeId, second.id);
  assert.deepEqual(read("book", switched), {
    personas: [...builtInPersonas, edit, second],
    activeId: first.id,
  });
});

test("删除时一次写入清理所有引用，保留其他人格与选择", () => {
  const third = "book-" + randomUUID();
  const raw = {
    personas: [first, second],
    selected: { book: first.id, [other]: first.id, [third]: second.id },
  };
  const saved = write("book", raw, { action: "delete", id: first.id });
  assert.deepEqual(saved, {
    personas: [second],
    selected: { [third]: second.id },
  });
  assert.equal(read("book", saved).activeId, "plain");
  assert.equal(read(other, saved).activeId, "plain");
  assert.equal(read(third, saved).activeId, second.id);
  reject(saved, { action: "select", id: first.id });
  reject(saved, { action: "delete", id: first.id });
});

test("拒绝无效书 ID、未知操作、错误类型和不存在的选择", () => {
  const select = { action: "select", id: "plain" };
  for (const book of ["", "../book", "book-123", ["book"], null]) {
    reject(undefined, undefined, book);
    reject(undefined, select, book);
  }
  for (const change of [
    null,
    false,
    {},
    { action: "reset", id: "plain" },
    { action: "save" },
    { action: "select", id: ["plain"] },
    { action: "select", id: randomUUID() },
    { action: "delete", id: randomUUID() },
  ])
    reject(undefined, change);
});

test("存档和新增都只接受规范的小写 UUID v4，校验字段类型、内容及重名", () => {
  const raw = { personas: [first], selected: {} };
  for (const persona of [
    null,
    [],
    { ...second, id: [second.id] },
    { ...second, id: "custom" },
    { ...second, id: "-".repeat(36) },
    { ...second, id: "12345678-1234-1abc-8def-123456789abc" },
    { ...second, id: "12345678-1234-4abc-7def-123456789abc" },
    { ...second, id: "12345678-1234-4ABC-8DEF-123456789ABC" },
    { ...second, id: "plain" },
    { ...second, name: 1 },
    { ...second, voice: null },
    { ...second, example: [] },
    { ...second, name: "  " },
    { ...second, name: builtInPersonas[0].name },
    { ...second, name: ` ${first.name} ` },
    { ...second, name: `${second.name}${" ".repeat(100)}` },
    { ...second, voice: "  " },
    { ...second, voice: "风".repeat(10_000) },
    { ...second, example: "雾".repeat(10_000) },
  ]) {
    reject(raw, { action: "save", persona });
    reject(
      { ...raw, personas: [first, persona] },
      { action: "select", id: "plain" },
    );
  }
  reject(
    { ...raw, personas: [first, second] },
    {
      action: "save",
      persona: { ...first, name: second.name },
    },
  );
});

test("损坏的库、重复 ID 或任一本书的无效选择均禁止读取和覆盖", () => {
  const valid = { personas: [first], selected: { book: first.id } };
  for (const raw of [
    null,
    {},
    [],
    { selected: {} },
    { personas: [] },
    { ...valid, personas: {} },
    { ...valid, personas: [first, { ...second, id: first.id }] },
    { ...valid, selected: null },
    { ...valid, selected: [] },
    { ...valid, selected: { "../book": first.id } },
    { ...valid, selected: { [other]: [first.id] } },
    { ...valid, selected: { book: first.id, [other]: second.id } },
  ]) {
    reject(raw, undefined);
    reject(raw, { action: "save", persona: second });
  }
});

test("保存失败原样抛出，编辑、切换和删除都不污染原始存档", () => {
  const raw = {
    personas: [first, second],
    selected: { book: second.id, [other]: second.id },
  };
  const before = structuredClone(raw);
  const failure = Error("写入失败");
  const changes: PersonaChange[] = [
    { action: "save", persona: { ...first, name: "新名字" } },
    { action: "select", id: first.id },
    { action: "delete", id: second.id },
  ];
  for (const change of changes) {
    assert.throws(
      () =>
        personaState("book", raw, change, () => {
          throw failure;
        }),
      (error) => error === failure,
    );
    assert.deepEqual(raw, before);
  }
});
