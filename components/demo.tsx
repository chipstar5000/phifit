"use client";
import { Check, Bike, Dumbbell, Footprints, Waves } from "lucide-react";
import { useState } from "react";
import { byId } from "@/lib/workouts";

const preview = [
  ["Mon · Run", "run", "miles", Footprints],
  ["Tue · Lift", "lift", "min", Dumbbell],
  ["Thu · Bike", "bike", "miles", Bike],
  ["Sat · Swim", "swim", "yd", Waves],
  ["Sun · Run", "run", "miles", Footprints],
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
      {preview.map(([name, id, unit, Icon], i) => (
        <button
          className="checkrow"
          key={name}
          aria-pressed={done[i]}
          onClick={() => setDone(done.map((v, j) => (i === j ? !v : v)))}
        >
          <Icon size={21} />
          <span>
            {name} {byId.get(id)!.target.toLocaleString("en-US")} {unit}
          </span>
          <span className="tick">
            {done[i] && <Check size={17} strokeWidth={3} />}
          </span>
        </button>
      ))}
    </section>
  );
}
