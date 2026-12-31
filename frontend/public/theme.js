try {
  globalThis.document.documentElement.dataset.theme =
    globalThis.localStorage.getItem("patient-registry-theme") === "dark"
      ? "dark"
      : "light";
} catch {
  globalThis.document.documentElement.dataset.theme = "light";
}
