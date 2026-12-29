import { activities, groups, workoutExample } from "@/lib/workouts";

export default function WorkoutGuide() {
  return (
    <div className="stack tight guide">
      <h2>What counts as a workout?</h2>
      <p>
        Pick one full activity or mix smaller amounts to reach 100% in a day.
        Repeat any activity as often as you like.
      </p>
      <p className="notice">{workoutExample}</p>
      {groups.map((group, i) => {
        const rows = (
          <dl>
            {activities
              .filter((a) => a.group === group)
              .map((a) => (
                <div key={a.id} className="row">
                  <dt>{a.name}</dt>
                  <dd>
                    {a.target.toLocaleString("en-US")} {a.unit}
                  </dd>
                </div>
              ))}
          </dl>
        );
        return i === 0 ? (
          <div key={group}>{rows}</div>
        ) : (
          <details key={group}>
            <summary>{group}</summary>
            {rows}
          </details>
        );
      })}
      <p className="muted">
        Stationary bikes and modified push-ups count. Ruck with a weighted pack.
        Walk the golf course with your clubs or a push cart. For swimming, use
        your pool’s units.
      </p>
      <p className="muted">
        For other activities, log active minutes. At a moderate effort you can
        talk but singing is hard. At vigorous effort you can only say a few
        words at a time. Count each effort once.
      </p>
    </div>
  );
}
