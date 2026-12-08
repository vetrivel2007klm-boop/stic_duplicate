const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function ordinalSuffix(day: number): string {
  if (day >= 11 && day <= 13) return "th";
  switch (day % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

/** Formats a Date or YYYY-MM-DD string as e.g. "26th November 2026". */
export function formatOrdinalDate(value?: Date | string | null): string {
  if (!value) return "TBD";

  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else {
    const trimmed = String(value).trim();
    const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    date = ymd
      ? new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]))
      : new Date(trimmed);
  }

  if (isNaN(date.getTime())) return String(value);
  const day = date.getDate();
  return `${day}${ordinalSuffix(day)} ${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}

/** Formats a Date or YYYY-MM-DD string as DD.MM.YYYY (e.g. "10.06.2026"). */
export function formatDotDate(value?: Date | string | null): string {
  if (!value) return "";
  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else {
    const trimmed = String(value).trim();
    const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    date = ymd
      ? new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]))
      : new Date(trimmed);
  }
  if (isNaN(date.getTime())) return String(value);
  return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
}
