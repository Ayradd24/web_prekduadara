export const WIB_TIMEZONE = 'Asia/Jakarta';

function toValidDate(input?: Date | string | number | null): Date | null {
  if (input === undefined || input === null) return null;
  const d = input instanceof Date ? input : new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getWibParts(input: Date = new Date()): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
} {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: WIB_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(input);
  const pick = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? '00';
  const rawHour = pick('hour');
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: rawHour === '24' ? '00' : rawHour,
    minute: pick('minute'),
    second: pick('second'),
  };
}

export function getWibDateYYYYMMDD(input: Date = new Date()): string {
  const { year, month, day } = getWibParts(input);
  return `${year}-${month}-${day}`;
}

export function getWibTimeHHMM(input: Date = new Date()): string {
  const { hour, minute } = getWibParts(input);
  return `${hour}:${minute}`;
}

export function getWibTimeHHMMSS(input: Date = new Date()): string {
  const { hour, minute, second } = getWibParts(input);
  return `${hour}:${minute}:${second}`;
}

export function isSameWibDay(rawDate?: string | null): boolean {
  if (!rawDate) return true;
  const parsed = toValidDate(rawDate);
  if (!parsed) return true;
  return getWibDateYYYYMMDD(parsed) === getWibDateYYYYMMDD(new Date());
}

export function formatWibDateShort(input: Date | string): string {
  const parsed = toValidDate(input);
  if (!parsed) return typeof input === 'string' ? input : '-';
  return parsed.toLocaleDateString('id-ID', {
    timeZone: WIB_TIMEZONE,
    day: 'numeric',
    month: 'short',
  });
}

export function formatWibDateFull(input: Date | string): string {
  const parsed = toValidDate(input);
  if (!parsed) return typeof input === 'string' ? input : '-';
  return parsed.toLocaleDateString('id-ID', {
    timeZone: WIB_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatWibDateTime(input?: Date | string | null): string {
  if (!input) return '-';
  const parsed = toValidDate(input);
  if (!parsed) return typeof input === 'string' ? input : '-';
  const datePart = formatWibDateFull(parsed);
  const timePart = getWibTimeHHMM(parsed);
  return `${datePart}, ${timePart} WIB`;
}

export function isCurrentlyWibAfternoonBreak(input: Date = new Date()): boolean {
  const { hour, minute } = getWibParts(input);
  const totalMinutes = Number(hour) * 60 + Number(minute);
  return totalMinutes >= 15 * 60 && totalMinutes < 15 * 60 + 30;
}
