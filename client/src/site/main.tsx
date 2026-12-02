import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/site.css";
import "../ui/ui.css";
import SiteApp from "./SiteApp";

createRoot(document.getElementById("root")!).render(<StrictMode><SiteApp /></StrictMode>);
