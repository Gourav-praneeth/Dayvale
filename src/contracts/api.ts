import { validate, type Entry } from "../model.ts";

export type Permission = "view" | "edit" | "remove";
export type Grant = { email: string; role: Exclude<Permission, "remove"> };
export type RemoteRow = {
  id: string;
  owner: string;
  role: "owner" | "view" | "edit";
  shared: boolean;
  version: number;
  data?: Entry;
};
export type Requests = {
  read: { known?: Record<string, number> };
  write: {
    payload: Entry;
    successor?: Entry;
    operation: string;
    deleting: boolean;
    personal: boolean;
    base: number;
  };
  share: { key: string } & (
    | { address?: never; permission?: never }
    | { address: string; permission: Permission }
  );
};
export type Responses = { read: RemoteRow[]; write: number; share: Grant[] };
export type Action = keyof Requests;
type Command = { [K in Action]: { action: K; body: Requests[K] } }[Action];
const record = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const id = (x: unknown): x is string =>
  typeof x === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(x);
const version = (x: unknown): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const access = (x: unknown) => x === "view" || x === "edit";
const only = (obj: Record<string, unknown>, keys: string[]) =>
  Object.keys(obj).every((k) => keys.includes(k));
function invalid(): never {
  throw Error("Invalid planner request.");
}
export function requestFor(action: string, b: unknown): Command {
  if (!record(b)) invalid();
  if (action === "read") {
    if (
      !only(b, ["known"]) ||
      (b.known !== undefined &&
        (!record(b.known) ||
          !Object.entries(b.known).every(([k, v]) => id(k) && version(v))))
    )
      invalid();
    return { action, body: b as Requests["read"] };
  }
  if (action === "share") {
    if (!only(b, ["key", "address", "permission"]) || !id(b.key)) invalid();
    if (b.address === undefined && b.permission === undefined)
      return { action, body: { key: b.key } };
    if (
      typeof b.address !== "string" ||
      !b.address.trim() ||
      (!access(b.permission) && b.permission !== "remove")
    )
      invalid();
    return {
      action,
      body: { key: b.key, address: b.address, permission: b.permission },
    };
  }
  if (
    action !== "write" ||
    !only(b, [
      "payload",
      "successor",
      "operation",
      "base",
      "personal",
      "deleting",
    ]) ||
    !record(b.payload) ||
    !version(b.base) ||
    typeof b.personal !== "boolean" ||
    typeof b.deleting !== "boolean" ||
    typeof b.operation !== "string" ||
    !/^([\da-f]{8}-)([\da-f]{4}-){3}[\da-f]{12}$/i.test(b.operation)
  )
    invalid();
  const payload = validate(b.payload as Entry);
  const successor =
    b.successor === undefined ? undefined : validate(b.successor as Entry);
  if (
    successor &&
    (!b.personal ||
      b.deleting ||
      payload.kind !== "Task" ||
      !payload.done ||
      !payload.repeat ||
      successor.kind !== "Task" ||
      successor.source !== payload.id ||
      successor.pin ||
      successor.done)
  )
    invalid();
  return {
    action,
    body: {
      payload,
      ...(successor ? { successor } : {}),
      base: b.base,
      operation: b.operation,
      personal: b.personal,
      deleting: b.deleting,
    },
  };
}
export function responseFor<K extends Action>(
  name: K,
  value: unknown,
): Responses[K] {
  const error = () => {
    throw Error("Invalid planner response.");
  };
  if (name === "write") {
    if (!version(value) || value === 0) error();
  } else {
    if (!Array.isArray(value)) return error();
    const ids = new Set<string>();
    for (const item of value) {
      if (!record(item)) return error();
      if (name === "share") {
        if (
          !only(item, ["email", "role"]) ||
          typeof item.email !== "string" ||
          !access(item.role)
        )
          error();
        continue;
      }
      if (
        !only(item, ["id", "owner", "role", "shared", "version", "data"]) ||
        !id(item.id) ||
        ids.has(item.id) ||
        !version(item.version) ||
        !item.version ||
        typeof item.shared !== "boolean" ||
        typeof item.owner !== "string" ||
        (item.role !== "owner" && !access(item.role))
      )
        return error();
      ids.add(item.id);
      if (
        item.data !== undefined &&
        validate(item.data as Entry).id !== item.id
      )
        error();
    }
  }
  return value as Responses[K];
}
