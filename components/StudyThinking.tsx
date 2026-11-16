"use client";

import { useEffect, useState } from "react";
import styles from "./StudyThinking.module.css";

const quips = [
  "Untangling the academic spaghetti.",
  "The footnotes are having a quick meeting.",
  "Putting the thinking cap on. It has citations.",
  "Convincing the semicolons to cooperate.",
  "A tiny library cart is doing its best.",
  "Turning the brain gears. Quietly, library rules.",
  "Giving this question the good highlighter.",
  "One moment. Even lightbulbs need a warm-up.",
];

export function StudyThinking() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      clearInterval(timer);
      if (!preference.matches) timer = setInterval(() => setIndex(value => (value + 1) % quips.length), 6000);
    };
    update();
    preference.addEventListener("change", update);
    return () => { clearInterval(timer); preference.removeEventListener("change", update); };
  }, []);

  return <div role="status" className={styles.thinking}>
    <span className="sr-only">Study Buddy is thinking. Your answer will appear here.</span>
    <div aria-hidden="true" className={styles.content}>
      <div className={styles.heading}><span className={styles.spark}>✦</span><span>Study Buddy is thinking</span><span className={styles.dots}><i /><i /><i /></span></div>
      <p key={index} className={styles.quip}>{quips[index]}</p>
    </div>
    <span aria-hidden="true" className={styles.shimmer} />
  </div>;
}
