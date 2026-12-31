import { useState } from "react";
import { createPortal } from "react-dom";
import { InstallIcon, ShareIcon } from "./icons";
import { Sheet } from "./Sheet";
import { useInstallPrompt } from "./useInstallPrompt";

/** A quiet "Add to Home Screen" link that only appears on phones and tablets that can do it. */
export function InstallButton() {
  const { mode, prompt } = useInstallPrompt();
  const [showSteps, setShowSteps] = useState(false);
  if (!mode) return null;

  return (
    <>
      <button className="install-btn" onClick={() => (mode === "prompt" ? void prompt() : setShowSteps(true))}>
        <InstallIcon />
        Add to Home Screen
      </button>
      {showSteps &&
        createPortal(
          <Sheet title="Add to Home Screen" onClose={() => setShowSteps(false)}>
            <ol className="steps">
              <li>
                Tap your browser’s Share button <ShareIcon />
              </li>
              <li>
                Choose <strong>Add to Home Screen</strong>
              </li>
              <li>
                Tap <strong>Add</strong>
              </li>
            </ol>
            <p className="sheet-note">You may need to sign in once more when you open it from the new icon.</p>
            <button className="btn btn-secondary" onClick={() => setShowSteps(false)}>
              Got it
            </button>
          </Sheet>,
          document.body,
        )}
    </>
  );
}
