import { addDays, addMonths, format, parseISO } from "date-fns";
import type { AppStore, Reminder } from "./types";
import { datePart, daysBetween, todayISO } from "./format";

const DATE_FORMAT = "yyyy-MM-dd";

function safeDate(value: string): Date | null {
  const parsed = parseISO(datePart(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Tanggal jatuh tempo berikutnya untuk sebuah pengingat.
 * Pengingat berulang dihitung dari due_date sebagai jangkar.
 */
export function nextReminderDue(reminder: Reminder, fromDate: string = todayISO()): string {
  const from = datePart(fromDate);
  const base = datePart(reminder.due_date);
  if (reminder.repeat === "none") return base;
  const baseDate = safeDate(base);
  const fromDateObj = safeDate(from);
  if (!baseDate || !fromDateObj) return base;
  if (base >= from) return base;

  if (reminder.repeat === "daily") return from;

  if (reminder.repeat === "weekly") {
    const diff = daysBetween(base, from);
    const weeks = Math.max(1, Math.ceil(diff / 7));
    return format(addDays(baseDate, weeks * 7), DATE_FORMAT);
  }

  let next = baseDate;
  let guard = 0;
  while (format(next, DATE_FORMAT) < from && guard < 600) {
    guard += 1;
    next = addMonths(next, 1);
  }
  return format(next, DATE_FORMAT);
}

export function daysUntilReminder(reminder: Reminder, fromDate: string = todayISO()): number {
  return daysBetween(fromDate, nextReminderDue(reminder, fromDate));
}

export interface UpcomingReminder {
  reminder: Reminder;
  next_due: string;
  days_left: number;
  is_due: boolean;
}

export function getUpcomingReminders(store: AppStore, fromDate: string = todayISO()): UpcomingReminder[] {
  return store.reminders
    .filter((reminder) => reminder.is_active)
    .map((reminder) => {
      const nextDue = nextReminderDue(reminder, fromDate);
      const daysLeft = daysBetween(fromDate, nextDue);
      return {
        reminder,
        next_due: nextDue,
        days_left: daysLeft,
        is_due: daysLeft <= reminder.remind_before_days,
      };
    })
    .sort((a, b) => a.next_due.localeCompare(b.next_due) || a.reminder.title.localeCompare(b.reminder.title));
}

export function getDueReminders(store: AppStore, fromDate: string = todayISO()): UpcomingReminder[] {
  return getUpcomingReminders(store, fromDate).filter((item) => item.is_due);
}

export function reminderStatusLabel(daysLeft: number): string {
  if (daysLeft < 0) return `Terlambat ${Math.abs(daysLeft)} hari`;
  if (daysLeft === 0) return "Jatuh tempo hari ini";
  if (daysLeft === 1) return "Besok";
  return `${daysLeft} hari lagi`;
}
