import { type FormEvent, useState } from "react";
import { api } from "./api";
import { Sheet } from "./Sheet";
import type { HouseholdDetail } from "./types";

/** Create a list, or rename / delete an existing one. */
export function ListSheet({
  hid,
  detail,
  editing,
  onClose,
  onDone,
}: {
  hid: string;
  detail: HouseholdDetail;
  editing: { id: string; name: string } | null; // null = new list
  onClose: () => void;
  onDone: (selectListId?: string) => void;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOwner = detail.household.role === "owner";

  const run = async (fn: () => Promise<string | undefined>) => {
    setBusy(true);
    setError(null);
    try {
      onDone(await fn());
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    void run(async () => {
      if (editing) {
        await api.renameList(hid, editing.id, name.trim());
        return editing.id;
      }
      return (await api.createList(hid, name.trim())).id;
    });
  };

  // Only asks first if something on the list still needs getting.
  const deleteList = async (list: { id: string; name: string }) => {
    setBusy(true);
    setError(null);
    try {
      const open = (await api.items(hid, list.id)).filter((i) => !i.checked).length;
      const items = open === 1 ? "1 unchecked item" : `${open} unchecked items`;
      if (open > 0 && !window.confirm(`“${list.name}” still has ${items}. Delete the list anyway?`)) {
        setBusy(false);
        return;
      }
      await api.deleteList(hid, list.id);
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const full = !editing && detail.lists.length >= detail.household.maxLists;

  return (
    <Sheet title={editing ? "Edit list" : "New list"} onClose={onClose}>
      {error && <div className="banner" role="alert">{error}</div>}
      {full ? (
        <p className="sheet-note">
          A household can have up to {detail.household.maxLists} lists. Delete one to make room.
        </p>
      ) : (
        <form className="stack" onSubmit={save}>
          <input
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Costco, Hardware store"
            maxLength={40}
            autoFocus
            autoComplete="off"
            aria-label="List name"
          />
          <button className="btn btn-primary" disabled={busy || !name.trim()}>
            {editing ? "Save" : "Create list"}
          </button>
        </form>
      )}
      {editing && isOwner && detail.lists.length > 1 && (
        <button className="btn btn-danger" disabled={busy} onClick={() => void deleteList(editing)}>
          Delete list
        </button>
      )}
    </Sheet>
  );
}
