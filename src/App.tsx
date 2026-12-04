import { useEffect, useRef } from "react";
import { startGame } from "./game/main.js";

// React используется только как тонкая оболочка: вся игра — на Vanilla JS (см. src/game).
export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const stop = startGame(host);
    return () => stop(); // корректная остановка: без дублирования циклов и обработчиков
  }, []);

  return <div ref={hostRef} style={{ position: "fixed", inset: 0 }} />;
}
