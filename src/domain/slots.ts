export interface SlotDraft {
  starts_at: string;
  label: string;
}

const HOURS = [
  { hour: 9, minute: 0, label: "9:00 AM" },
  { hour: 11, minute: 0, label: "11:00 AM" },
  { hour: 14, minute: 0, label: "2:00 PM" },
  { hour: 16, minute: 0, label: "4:00 PM" },
];

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function portlandDateParts(date: Date): { year: number; month: number; day: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(date);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    year: Number(read("year")),
    month: Number(read("month")),
    day: Number(read("day")),
    weekday: weekdayMap[read("weekday")] ?? 0,
  };
}

export function addDaysUtc(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function todayPortland(now = new Date()): string {
  const parts = portlandDateParts(now);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function buildUpcomingSlots(now = new Date(), days = 12): SlotDraft[] {
  const slots: SlotDraft[] = [];
  const start = todayPortland(now);
  for (let offset = 1; offset <= days + 4 && slots.length < days * 3; offset += 1) {
    const date = addDaysUtc(start, offset);
    const weekday = new Date(`${date}T12:00:00.000Z`).getUTCDay();
    if (weekday === 0) continue;
    const dayHours = weekday === 6 ? HOURS.slice(0, 2) : HOURS;
    for (const slot of dayHours) {
      const labelDate = new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${date}T12:00:00.000Z`));
      slots.push({
        starts_at: `${date}T${pad(slot.hour)}:${pad(slot.minute)}:00-08:00`,
        label: `${labelDate} at ${slot.label}`,
      });
    }
  }
  return slots;
}

export function matchSlotChoice(text: string, offers: Array<{ id: string; label: string; starts_at: string }>): { id: string; label: string; starts_at: string } | null {
  const lower = text.toLowerCase();
  for (const offer of offers) {
    if (lower.includes(offer.label.toLowerCase())) return offer;
  }
  const ordinals = ["first", "1st", "one", "second", "2nd", "two", "third", "3rd", "three"];
  for (let index = 0; index < Math.min(3, offers.length); index += 1) {
    if (lower.includes(ordinals[index * 3]!) || lower.includes(ordinals[index * 3 + 1]!) || lower.includes(`option ${index + 1}`) || lower.includes(`number ${index + 1}`)) {
      return offers[index] ?? null;
    }
  }
  for (const offer of offers) {
    const day = offer.label.split(" at ")[0]?.toLowerCase() ?? "";
    const time = offer.label.split(" at ")[1]?.toLowerCase() ?? "";
    if (day && lower.includes(day.split(",")[0] ?? day) && time && lower.includes(time.replace(":00", "").replace(" ", ""))) {
      return offer;
    }
    if (time && (lower.includes(time) || lower.includes(time.replace(":00 ", " ")))) return offer;
  }
  if (/\b(yes|that works|book it|sounds good|let's do|lets do|confirm)\b/.test(lower) && offers[0]) {
    return offers[0];
  }
  return null;
}
