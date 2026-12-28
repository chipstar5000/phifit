"use client";
import {
  Check,
  Bike,
  Dumbbell,
  Footprints,
  StretchHorizontal,
  Waves,
} from "lucide-react";
import { useState } from "react";
const preview = [
  ["Run 2 miles", Footprints],
  ["Lift twice", Dumbbell],
  ["Bike 10 miles", Bike],
  ["Take a recovery walk", Waves],
  ["Stretch after training", StretchHorizontal],
] as const;
export default function Demo() {
  const [done, setDone] = useState([true, true, false, false, false]);
  const count = done.filter(Boolean).length;
  return (
    <section className="demo panel">
      <div className="row">
        <div>
          <p className="tag">Try a sample week</p>
          <h2>
            {count === 5
              ? "Perfect week"
              : count >= 3
                ? "Goal reached"
                : "Weekly goal"}
          </h2>
        </div>
        <div
          className="ring"
          style={{
            background:
              "conic-gradient(var(--orange) " +
              Math.min(100, (count * 100) / 3) +
              "%, #edece5 0)",
          }}
        >
          <b aria-live="polite">{count} / 3</b>
        </div>
      </div>
      {preview.map(([name, Icon], i) => (
        <button
          className="checkrow"
          key={name}
          aria-pressed={done[i]}
          onClick={() => setDone(done.map((v, j) => (i === j ? !v : v)))}
        >
          <Icon size={21} />
          <span>{name}</span>
          <span className="tick">
            {done[i] && <Check size={17} strokeWidth={3} />}
          </span>
        </button>
      ))}
    </section>
  );
}
