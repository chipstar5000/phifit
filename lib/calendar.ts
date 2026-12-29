function stamp(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}
// Use one UTC instant per week so the reminder stays at 6 pm Eastern across DST.
export function calendar(
  id: string,
  weeks: { weekIndex: number; endDate: Date; status: string }[],
  now = new Date(),
) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FriendlyFit//Weekly Check-in//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const w of weeks) {
    const start = new Date(+w.endDate + 1 - 6 * 3600000);
    if (start <= now || w.status === "LOCKED") continue;
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + id + "-" + w.weekIndex + "@phifit.vercel.app",
      "DTSTAMP:" + stamp(now),
      "DTSTART:" + stamp(start),
      "DURATION:PT10M",
      "TRANSP:TRANSPARENT",
      "SUMMARY:FriendlyFit check-in · Week " + (w.weekIndex + 1),
      "URL:https://phifit.vercel.app/challenges/" + id + "/week",
      "BEGIN:VALARM",
      "TRIGGER:PT0S",
      "ACTION:DISPLAY",
      "DESCRIPTION:Log your progress for the week",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  return [...lines, "END:VCALENDAR", ""].join("\r\n");
}
