import { useState } from "react";
import { api } from "./api";
import type { Me } from "./types";

/** "Delete account", with a second step that spells out what goes with it. */
export function DeleteAccount({
  owned,
  onDeleted,
}: {
  owned: Me["households"][number] | null; // the household this person owns, if any
  onDeleted: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [others, setOthers] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = () => {
    setConfirming(true);
    if (owned) {
      api
        .household(owned.id)
        .then((h) => setOthers(h.members.length - 1))
        .catch(() => setOthers(null)); // the warning below still covers it
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.deleteAccount();
      onDeleted();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  if (!confirming) {
    return (
      <button className="btn btn-text small" onClick={open}>
        Delete account
      </button>
    );
  }

  const losers = others === null ? "everyone else in it loses" : others === 1 ? "1 other person loses" : `${others} other people lose`;
  return (
    <div className="stack danger-zone" role="group" aria-label="Delete account">
      <p className="sheet-note">
        <strong>This permanently deletes your account and can’t be undone.</strong>
      </p>
      {owned && (
        <p className="sheet-note">
          Your household “{owned.name}” and all of its lists are deleted too{others === 0 ? "." : `, and ${losers} access.`}
        </p>
      )}
      <p className="sheet-note">You’re also removed from any households you joined.</p>
      {error && <div className="banner" role="alert">{error}</div>}
      <button className="btn btn-danger" disabled={busy} onClick={() => void remove()}>
        {busy ? "Deleting…" : "Delete my account"}
      </button>
      <button className="btn btn-text" disabled={busy} onClick={() => setConfirming(false)}>
        Cancel
      </button>
    </div>
  );
}
