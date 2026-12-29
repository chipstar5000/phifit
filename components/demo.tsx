"use client";
import { Check, Bike, Dumbbell, Footprints, Waves } from "lucide-react";
import { useState } from "react";
const preview = [
  ["Mon · Run 2 miles", Footprints],
  ["Tue · Lift 40 min", Dumbbell],
  ["Thu · Bike 5 miles", Bike],
  ["Sat · Swim 1,000 yd", Waves],
  ["Sun · Run 2 miles", Footprints],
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
              Math.min(100, (count * 100) / (count > 3 ? 5 : 3)) +
              "%, #edece5 0)",
          }}
        >
          <b aria-live="polite">
            {count} / {count > 3 ? 5 : 3}
          </b>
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
