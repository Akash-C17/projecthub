"use strict";

const STORAGE_KEY = "projecthub.code-snippet-manager.v1";

const storageBanner = document.getElementById("storage-banner");
const storageMessage = document.getElementById("storage-message");
const resetStorageBtn = document.getElementById("reset-storage-btn");

const formHeading = document.getElementById("form-heading");
const form = document.getElementById("snippet-form");
const titleInput = document.getElementById("snippet-title");
const languageInput = document.getElementById("snippet-language");
const codeInput = document.getElementById("snippet-code");
const titleError = document.getElementById("title-error");
const languageError = document.getElementById("language-error");
const codeError = document.getElementById("code-error");
const formError = document.getElementById("form-error");
const saveBtn = document.getElementById("save-btn");
const cancelEditBtn = document.getElementById("cancel-edit-btn");

const searchInput = document.getElementById("search-input");
const languageFilter = document.getElementById("language-filter");
const snippetCount = document.getElementById("snippet-count");
const emptyState = document.getElementById("empty-state");
const snippetList = document.getElementById("snippet-list");
const liveStatus = document.getElementById("live-status");

const confirmDialog = document.getElementById("confirm-dialog");
const confirmTitle = document.getElementById("confirm-title");
const confirmMessage = document.getElementById("confirm-message");
const confirmActionBtn = document.getElementById("confirm-action-btn");

let storageStatus = "ok"; // "ok" | "corrupted" | "unavailable"
let snippets = loadSnippets();
let editingId = null;
let pendingConfirm = null;

function isValidSnippet(item) {
  return (
    item !== null &&
    typeof item === "object" &&
    typeof item.id === "string" &&
    item.id.length > 0 &&
    typeof item.title === "string" &&
    item.title.trim().length > 0 &&
    typeof item.language === "string" &&
    item.language.trim().length > 0 &&
    typeof item.code === "string" &&
    item.code.trim().length > 0
  );
}

function loadSnippets() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      storageStatus = "ok";
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(isValidSnippet)) {
      storageStatus = "corrupted";
      return [];
    }
    storageStatus = "ok";
    return parsed.map((item) => ({
      id: item.id,
      title: item.title,
      language: item.language,
      code: item.code,
    }));
  } catch (error) {
    storageStatus = error instanceof SyntaxError ? "corrupted" : "unavailable";
    return [];
  }
}

function saveSnippets(nextSnippets) {
  if (storageStatus === "corrupted") {
    return { ok: true, mode: "memory" };
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSnippets));
    storageStatus = "ok";
    return { ok: true, mode: "saved" };
  } catch (error) {
    const isQuota =
      error &&
      (error.name === "QuotaExceededError" ||
        error.name === "NS_ERROR_DOM_QUOTA_REACHED");
    if (!isQuota) {
      storageStatus = "unavailable";
    }
    return { ok: false, reason: isQuota ? "quota" : "unavailable" };
  }
}

function getFailureMessage(reason) {
  return reason === "quota"
    ? "Could not save: browser storage is full. Your change was not saved."
    : "Could not save: browser storage is unavailable. Your change was not saved.";
}

function showBanner(message, showReset = false) {
  storageMessage.textContent = message;
  storageBanner.hidden = false;
  resetStorageBtn.hidden = !showReset;
}

function updateStorageBanner() {
  if (storageStatus === "corrupted") {
    showBanner(
      "Saved snippet data could not be read and has not been overwritten. New edits stay in memory for this session until you confirm a reset.",
      true,
    );
  } else if (storageStatus === "unavailable") {
    showBanner(
      "Browser storage is unavailable or blocked. Changes cannot be saved to this browser.",
      false,
    );
  } else {
    storageBanner.hidden = true;
    resetStorageBtn.hidden = true;
  }
}

function announce(message) {
  liveStatus.textContent = "";
  window.setTimeout(() => {
    liveStatus.textContent = message;
  }, 10);
}

function setFieldError(input, errorEl, message) {
  if (message) {
    input.setAttribute("aria-invalid", "true");
    errorEl.textContent = message;
    errorEl.hidden = false;
  } else {
    input.removeAttribute("aria-invalid");
    errorEl.textContent = "";
    errorEl.hidden = true;
  }
}

function setFormError(message) {
  formError.textContent = message;
  formError.hidden = !message;
}

function clearValidationErrors() {
  setFieldError(titleInput, titleError, "");
  setFieldError(languageInput, languageError, "");
  setFieldError(codeInput, codeError, "");
  setFormError("");
}

function resetFormMode() {
  editingId = null;
  form.reset();
  clearValidationErrors();
  formHeading.textContent = "New snippet";
  saveBtn.textContent = "Save snippet";
  cancelEditBtn.hidden = true;
}

function startEdit(snippet) {
  editingId = snippet.id;
  clearValidationErrors();
  titleInput.value = snippet.title;
  languageInput.value = snippet.language;
  codeInput.value = snippet.code;
  formHeading.textContent = "Edit snippet";
  saveBtn.textContent = "Save changes";
  cancelEditBtn.hidden = false;
  titleInput.focus();
}

function createId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return `snippet-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function validateForm() {
  let firstInvalid = null;

  if (titleInput.value.trim() === "") {
    setFieldError(titleInput, titleError, "Enter a title for the snippet.");
    firstInvalid = firstInvalid || titleInput;
  } else {
    setFieldError(titleInput, titleError, "");
  }

  if (languageInput.value.trim() === "") {
    setFieldError(
      languageInput,
      languageError,
      "Enter a language tag (for example, JavaScript or Python).",
    );
    firstInvalid = firstInvalid || languageInput;
  } else {
    setFieldError(languageInput, languageError, "");
  }

  if (codeInput.value.trim() === "") {
    setFieldError(codeInput, codeError, "Paste or type some code.");
    firstInvalid = firstInvalid || codeInput;
  } else {
    setFieldError(codeInput, codeError, "");
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return false;
  }
  return true;
}

function updateLanguageOptions() {
  const previous = languageFilter.value;
  const languages = new Map();

  for (const snippet of snippets) {
    const key = snippet.language.toLowerCase();
    if (!languages.has(key)) {
      languages.set(key, snippet.language);
    }
  }

  const sorted = Array.from(languages.entries()).sort((a, b) =>
    a[1].localeCompare(b[1]),
  );

  const fragment = document.createDocumentFragment();
  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = "All languages";
  fragment.appendChild(allOption);

  for (const [key, label] of sorted) {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = label;
    fragment.appendChild(option);
  }

  languageFilter.replaceChildren(fragment);
  languageFilter.value = languages.has(previous) ? previous : "";
}

function createActionButton(label, hiddenLabel, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  if (className) {
    button.className = className;
  }
  button.textContent = label;
  const sr = document.createElement("span");
  sr.className = "visually-hidden";
  sr.textContent = ` ${hiddenLabel}`;
  button.appendChild(sr);
  button.addEventListener("click", onClick);
  return button;
}

async function copyCode(snippet, button) {
  let copied = false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(snippet.code);
      copied = true;
    } catch {
      copied = false;
    }
  }

  if (!copied) {
    const helper = document.createElement("textarea");
    helper.value = snippet.code;
    helper.setAttribute("readonly", "");
    helper.style.position = "fixed";
    helper.style.top = "-9999px";
    document.body.appendChild(helper);
    helper.select();
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    helper.remove();
    button.focus();
  }

  if (button._resetTimer) {
    window.clearTimeout(button._resetTimer);
  }

  const label = copied ? "Copied!" : "Copy failed";
  button.textContent = label;
  const sr = document.createElement("span");
  sr.className = "visually-hidden";
  sr.textContent = ` ${snippet.title}`;
  button.appendChild(sr);
  button.classList.toggle("copied", copied);
  announce(copied ? `Copied "${snippet.title}".` : `Could not copy "${snippet.title}".`);

  button._resetTimer = window.setTimeout(() => {
    button.textContent = "Copy";
    const resetSr = document.createElement("span");
    resetSr.className = "visually-hidden";
    resetSr.textContent = ` ${snippet.title}`;
    button.appendChild(resetSr);
    button.classList.remove("copied");
    button._resetTimer = null;
  }, 2000);
}

function openDeleteDialog(snippet) {
  pendingConfirm = { type: "delete", id: snippet.id, title: snippet.title };
  confirmTitle.textContent = "Delete snippet?";
  confirmMessage.textContent = `Are you sure you want to delete "${snippet.title}"?`;
  confirmActionBtn.textContent = "Delete";
  confirmDialog.showModal();
}

function openResetDialog() {
  pendingConfirm = { type: "reset" };
  confirmTitle.textContent = "Reset saved storage?";
  confirmMessage.textContent =
    snippets.length > 0
      ? `This will overwrite the unreadable saved data with your ${snippets.length} current session snippet${snippets.length === 1 ? "" : "s"}.`
      : "This will overwrite the unreadable saved data with an empty list.";
  confirmActionBtn.textContent = "Reset storage";
  confirmDialog.showModal();
}

function renderSnippets() {
  updateLanguageOptions();

  const query = searchInput.value.trim().toLowerCase();
  const selectedLang = languageFilter.value;

  const filtered = snippets.filter((snippet) => {
    const matchesTitle = snippet.title.toLowerCase().includes(query);
    const matchesLang =
      selectedLang === "" || snippet.language.toLowerCase() === selectedLang;
    return matchesTitle && matchesLang;
  });

  const totalLabel = `${snippets.length} snippet${snippets.length === 1 ? "" : "s"}`;
  snippetCount.textContent =
    query || selectedLang ? `${filtered.length} of ${totalLabel}` : totalLabel;

  const fragment = document.createDocumentFragment();
  for (const snippet of filtered) {
    const item = document.createElement("li");
    item.className = "snippet-card";

    const header = document.createElement("div");
    header.className = "card-header";

    const titleGroup = document.createElement("div");
    titleGroup.className = "card-title-group";

    const title = document.createElement("h3");
    title.className = "card-title";
    title.textContent = snippet.title;

    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = snippet.language;

    titleGroup.append(title, tag);

    const actions = document.createElement("div");
    actions.className = "card-actions";

    const copyBtn = createActionButton("Copy", snippet.title, "", () => {
      copyCode(snippet, copyBtn);
    });
    const editBtn = createActionButton("Edit", snippet.title, "", () => {
      startEdit(snippet);
    });
    const deleteBtn = createActionButton("Delete", snippet.title, "danger", () => {
      openDeleteDialog(snippet);
    });

    actions.append(copyBtn, editBtn, deleteBtn);
    header.append(titleGroup, actions);

    const pre = document.createElement("pre");
    pre.className = "snippet-code";
    const code = document.createElement("code");
    code.textContent = snippet.code;
    pre.appendChild(code);

    item.append(header, pre);
    fragment.appendChild(item);
  }

  snippetList.replaceChildren(fragment);

  if (snippets.length === 0) {
    emptyState.textContent = "No snippets yet. Add your first snippet using the form.";
    emptyState.hidden = false;
  } else if (filtered.length === 0) {
    emptyState.textContent = "No snippets match your current search or language filter.";
    emptyState.hidden = false;
  } else {
    emptyState.hidden = true;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  setFormError("");

  if (!validateForm()) {
    return;
  }

  const entry = {
    id: editingId || createId(),
    title: titleInput.value.trim(),
    language: languageInput.value.trim(),
    code: codeInput.value,
  };

  const isEditing = editingId !== null;
  const nextSnippets = isEditing
    ? snippets.map((item) => (item.id === editingId ? entry : item))
    : [entry, ...snippets];

  const result = saveSnippets(nextSnippets);
  if (!result.ok) {
    const message = getFailureMessage(result.reason);
    setFormError(message);
    updateStorageBanner();
    announce(message);
    return;
  }

  snippets = nextSnippets;
  resetFormMode();
  updateStorageBanner();
  renderSnippets();

  if (result.mode === "memory") {
    announce(
      isEditing
        ? "Snippet updated in memory only (not saved to storage)."
        : "Snippet added in memory only (not saved to storage).",
    );
  } else {
    announce(isEditing ? "Snippet updated." : "Snippet saved.");
  }
});

titleInput.addEventListener("input", () => {
  if (titleInput.value.trim() !== "") {
    setFieldError(titleInput, titleError, "");
  }
});

languageInput.addEventListener("input", () => {
  if (languageInput.value.trim() !== "") {
    setFieldError(languageInput, languageError, "");
  }
});

codeInput.addEventListener("input", () => {
  if (codeInput.value.trim() !== "") {
    setFieldError(codeInput, codeError, "");
  }
});

cancelEditBtn.addEventListener("click", () => {
  resetFormMode();
  titleInput.focus();
});

searchInput.addEventListener("input", renderSnippets);
languageFilter.addEventListener("change", renderSnippets);
resetStorageBtn.addEventListener("click", openResetDialog);

confirmDialog.addEventListener("close", () => {
  const action = confirmDialog.returnValue;
  confirmDialog.returnValue = "";
  const request = pendingConfirm;
  pendingConfirm = null;

  if (action !== "confirm" || !request) {
    return;
  }

  if (request.type === "delete") {
    const nextSnippets = snippets.filter((item) => item.id !== request.id);
    const result = saveSnippets(nextSnippets);
    if (!result.ok) {
      const message = getFailureMessage(result.reason);
      showBanner(message, false);
      announce(message);
      return;
    }

    snippets = nextSnippets;
    if (editingId === request.id) {
      resetFormMode();
    }
    updateStorageBanner();
    renderSnippets();
    announce(
      result.mode === "memory"
        ? `Deleted "${request.title}" from this session only (not saved to storage).`
        : `Deleted "${request.title}".`,
    );
  } else if (request.type === "reset") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snippets));
      storageStatus = "ok";
      updateStorageBanner();
      announce("Saved storage has been reset.");
    } catch (error) {
      const isQuota =
        error &&
        (error.name === "QuotaExceededError" ||
          error.name === "NS_ERROR_DOM_QUOTA_REACHED");
      const message = getFailureMessage(isQuota ? "quota" : "unavailable");
      showBanner(message, true);
      announce(message);
    }
  }
});

updateStorageBanner();
renderSnippets();
