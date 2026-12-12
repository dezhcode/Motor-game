import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles/game.css";
import "./ui/bitmap-ui.css";
import "./styles/fonts.css";
import "./ui/garage.css";
import "./ui/rally/menu.css";
import "./ui/race-ui.css";
import "./ui/friday-chapter.css";
import "./ui/rally/panels.css";
import "./ui/rally/results.css";
import "./ui/rally/preferences.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
