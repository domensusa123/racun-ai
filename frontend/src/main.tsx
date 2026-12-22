/// <reference types="vite/client" />
import {Recovery} from "./Recovery"
import {Landing, Platform} from "./SaaS"
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import ClientPortal from "./ClientPortal";
const params=new URLSearchParams(location.search);
// The public homepage is independent of either authenticated workspace.
createRoot(document.getElementById("root")!).render(params.has("recover") ? <Recovery portal={params.has("portal")?"client":"staff"}/> : params.has("platform") ? <Platform /> : params.has("portal") ? <ClientPortal /> : params.has("login") ? <App /> : <Landing />);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load",()=>{navigator.serviceWorker.register("/sw.js").catch(()=>{});});
}
