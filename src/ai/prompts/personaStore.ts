import { bookId } from "../../storage/archive";
import {
  builtInPersonas,
  personaIssue,
  type Persona,
  type PersonaChange,
  type PersonaState,
} from "./personas";

// Legacy files only store these former built-in keys, never their voice text.
const retiredIds = new Set(["konata", "beatrice", "shinobu"]);
export function storedPersonaId(id: string) {
  return retiredIds.has(id) ? builtInPersonas[0].id : id;
}

const customId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function checkedPersona(value: unknown, others: Persona[]): Persona {
  if (!isRecord(value)) throw Error();
  const { id, name, voice, example } = value;
  if (
    typeof id !== "string" ||
    !customId.test(id) ||
    builtInPersonas.some((p) => p.id === id) ||
    typeof name !== "string" ||
    typeof voice !== "string" ||
    typeof example !== "string"
  )
    throw Error();
  const persona = { id, name, voice, example };
  if (personaIssue(persona, others)) throw Error();
  return persona;
}

// personas.json holds only custom personas and the selections for all books.
export function personaState(
  book: string,
  raw: unknown,
  change: PersonaChange | undefined,
  save: (data: string) => void,
): PersonaState {
  const shared = book === "shelf";
  if (!shared && (typeof book !== "string" || !bookId.test(book)))
    throw Error();
  const library = raw === undefined ? { personas: [], selected: {} } : raw;
  if (
    !isRecord(library) ||
    !Array.isArray(library.personas) ||
    !isRecord(library.selected)
  )
    throw Error();

  // Validate the entire file before applying even a single book's selection.
  const personas = builtInPersonas.map((p) => ({ ...p }));
  const ids = new Set(personas.map((p) => p.id));
  for (const value of library.personas) {
    const persona = checkedPersona(value, personas);
    if (ids.has(persona.id)) throw Error();
    ids.add(persona.id);
    personas.push(persona);
  }
  const selected: Record<string, string> = {};
  for (const [key, id] of Object.entries(library.selected)) {
    if (!bookId.test(key) || typeof id !== "string") throw Error();
    const current = storedPersonaId(id);
    if (!ids.has(current)) throw Error();
    selected[key] = current;
  }

  if (change !== undefined) {
    if (!isRecord(change)) throw Error();
    if (change.action === "save") {
      const persona = checkedPersona(change.persona, personas);
      persona.name = persona.name.trim();
      const index = personas.findIndex((p) => p.id === persona.id);
      if (index < 0) personas.push(persona);
      else personas[index] = persona;
      if (!shared) selected[book] = persona.id;
    } else if (change.action === "select" && !shared && ids.has(change.id)) {
      selected[book] = change.id;
    } else if (change.action === "delete") {
      const index = personas.findIndex((p) => p.id === change.id);
      if (index < builtInPersonas.length) throw Error();
      personas.splice(index, 1);
      for (const key of Object.keys(selected))
        if (selected[key] === change.id) delete selected[key];
    } else throw Error();
    save(
      JSON.stringify({
        ...library,
        personas: personas.slice(builtInPersonas.length),
        selected,
      }),
    );
  }
  return {
    personas,
    activeId:
      shared && change?.action === "save"
        ? change.persona.id
        : (selected[book] ?? builtInPersonas[0].id),
  };
}
