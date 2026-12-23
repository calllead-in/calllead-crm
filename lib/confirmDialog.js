// Accessible replacement for window.confirm / window.prompt, built on <dialog>
// (focus stays inside the dialog and Escape cancels).
function open({ message, okLabel, danger, input }) {
  if (typeof document === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const previous = document.activeElement;
    const dialog = document.createElement("dialog");
    dialog.className = "cl-dialog";

    const text = document.createElement("p");
    text.id = "cl-dialog-text";
    text.textContent = message;
    dialog.setAttribute("aria-labelledby", text.id);
    dialog.appendChild(text);

    let field = null;
    if (input !== undefined) {
      field = document.createElement("input");
      field.type = "text";
      field.value = input;
      field.setAttribute("aria-labelledby", text.id);
      dialog.appendChild(field);
    }

    const actions = document.createElement("div");
    actions.className = "cl-dialog-actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Cancel";
    cancel.onclick = () => dialog.close("");
    const ok = document.createElement("button");
    ok.type = "button";
    ok.textContent = okLabel;
    ok.className = danger ? "is-danger" : "is-primary";
    ok.onclick = () => dialog.close("ok");
    actions.append(cancel, ok);
    dialog.appendChild(actions);

    if (field) {
      field.onkeydown = (e) => {
        if (e.key === "Enter") dialog.close("ok");
      };
    }
    dialog.addEventListener("close", () => {
      const accepted = dialog.returnValue === "ok";
      const value = field ? field.value : "";
      dialog.remove();
      previous?.focus?.();
      resolve(accepted ? { value } : null);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    (field || cancel).focus();
  });
}

export async function confirmDialog(message) {
  const danger = /\b(delete|permanently|replace)\b/i.test(message);
  const result = await open({ message, okLabel: danger ? "Yes, continue" : "OK", danger });
  return result !== null;
}

export async function promptDialog(message, initial = "") {
  const result = await open({ message, okLabel: "Save", danger: false, input: initial });
  return result === null ? null : result.value;
}
