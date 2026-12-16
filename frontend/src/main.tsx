/// <reference types="vite/client" />
import {Recovery} from "./Recovery"
import {Platform} from "./SaaS"
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import ClientPortal from "./ClientPortal";
createRoot(document.getElementById("root")!).render(new URLSearchParams(location.search).has("recover") ? <Recovery/> : new URLSearchParams(location.search).has("platform") ? <Platform /> : new URLSearchParams(location.search).has("portal") ? <ClientPortal /> : <App />);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load",()=>{navigator.serviceWorker.register("/sw.js").catch(()=>{});});
}
