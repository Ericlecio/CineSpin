import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

// Atalhos do app instalado (?tab=lista) abrem direto na aba certa
const tab = new URLSearchParams(location.search).get("tab");
if (tab) {
  try {
    localStorage.setItem("cinespin:tab", JSON.stringify(tab));
  } catch {
    /* ignore */
  }
  history.replaceState(null, "", location.pathname);
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch((e) => console.warn("SW não registrado", e));
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
