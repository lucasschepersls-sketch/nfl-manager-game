import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

/* Overlay de diagnóstico global: um erro real nunca vira "tela branca" silenciosa.
   Erros de ambiente (HMR/WebSocket/Vite) são ignorados. */
function isEnvNoise(msg: string): boolean {
  const m = msg.toLowerCase();
  return (
    m.includes("websocket") ||
    m.includes("hot update") ||
    m.includes("hmr") ||
    m.includes("failed to fetch") ||
    m.includes("networkerror") ||
    m.includes("loading chunk") ||
    m.includes("import.meta") ||
    m.includes("vite")
  );
}

function showFatal(title: string, detail: string) {
  if (document.getElementById("fatal-overlay")) return;
  const el = document.createElement("div");
  el.id = "fatal-overlay";
  el.style.cssText =
    "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(242,245,248,0.94);padding:24px;";
  el.innerHTML =
    '<div style="max-width:560px;width:100%;border:1px solid #c6d0dc;border-radius:3px;background:#fff;padding:28px;font-family:Archivo,Arial,sans-serif;color:#16223a;">' +
    '<div style="font-family:Kalam,cursive;font-size:30px;font-weight:700;color:#d21f3c;">' + title + "</div>" +
    '<p style="color:#46546d;font-size:14px;margin:10px 0 16px;">Um erro interrompeu o jogo. Seu save automático está intacto.</p>' +
    '<pre style="color:#16223a;font-size:11px;white-space:pre-wrap;word-break:break-word;background:#f8fafc;border:1px solid #e1e7ee;padding:12px;max-height:160px;overflow:auto;">' + detail + "</pre>" +
    '<button onclick="window.location.reload()" style="margin-top:18px;font-family:Archivo,Arial,sans-serif;font-weight:650;font-size:14px;color:#fff;background:#2457d6;border:1px solid #1a44b2;border-radius:3px;box-shadow:0 2px 0 #12328a;padding:9px 22px;cursor:pointer;">Voltar ao jogo</button>' +
    "</div>";
  document.body.appendChild(el);
}

window.addEventListener("error", (e) => {
  const msg = e.message || (e.error && e.error.message) || "erro desconhecido";
  if (!isEnvNoise(msg)) showFatal("Falha no pontapé inicial", msg);
});
window.addEventListener("unhandledrejection", (e) => {
  const msg = e.reason ? String(e.reason.message || e.reason) : "rejeição desconhecida";
  if (!isEnvNoise(msg)) showFatal("Falha no pontapé inicial", msg);
});

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
