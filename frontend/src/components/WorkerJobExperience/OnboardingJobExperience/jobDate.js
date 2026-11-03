export const DATE_PLACEHOLDER = 'DD/MM/YYYY';
export const DATE_FUTURE_MESSAGE = "Date can't be in the future";
export const DATE_REAL_MESSAGE = 'Enter a real date';
export const DATE_YEAR_MESSAGE = 'Enter a year from 1900 onwards';
export const DATE_PARTIAL_MESSAGE = 'Enter the full date as DD/MM/YYYY';
export const DATE_ORDER_MESSAGE = "End date can't be before the start date";

function padDatePart(value) {
  if (value.length === 1) return `0${value}`;
  return value;
}

/**
 * Keep a typed slash, and insert one when a day or month runs over.
 * A slash after a single digit pads that part: "1/2/2024" becomes "01/02/2024".
 * Digits alone still build "15/01/2", then "15/01/20", then "15/01/202", then "15/01/2024".
 */
export function maskDateInput(raw) {
  const source = String(raw || '').replace(/[^\d/]/g, '');
  let day = '';
  let month = '';
  let year = '';
  let stage = 'day';
  let showDaySlash = false;
  let showMonthSlash = false;

  const enterMonth = (pad) => {
    if (pad) day = padDatePart(day);
    showDaySlash = true;
    stage = 'month';
  };
  const enterYear = (pad) => {
    if (pad) month = padDatePart(month);
    showMonthSlash = true;
    stage = 'year';
  };

  for (const char of source) {
    if (char === '/') {
      if (stage === 'day' && day) enterMonth(true);
      else if (stage === 'month' && month) enterYear(true);
      continue;
    }
    if (stage === 'day') {
      day += char;
      if (day.length > 2) {
        const overflow = day.slice(2);
        day = day.slice(0, 2);
        enterMonth(false);
        month += overflow;
      }
    } else if (stage === 'month') {
      month += char;
      if (month.length > 2) {
        const overflow = month.slice(2);
        month = month.slice(0, 2);
        enterYear(false);
        year = (year + overflow).slice(0, 4);
      }
    } else if (year.length < 4) {
      year += char;
    }
  }

  let out = day;
  if (showDaySlash) out += '/';
  out += month;
  if (showMonthSlash) out += '/';
  out += year;
  return out;
}

export function formatJobDate(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear()).padStart(4, '0');
  return `${day}/${month}/${year}`;
}

/** A finished DD/MM/YYYY string, or null when the user is still typing. */
export function parseJobDate(text) {
  const match = String(text || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  const real = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  if (!real) return { invalid: DATE_REAL_MESSAGE };
  if (year < 1900) return { invalid: DATE_YEAR_MESSAGE, date };
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (date > todayStart) return { invalid: DATE_FUTURE_MESSAGE, date };
  return { date };
}

export function jobDateIssue(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return DATE_REAL_MESSAGE;
  return parseJobDate(formatJobDate(date))?.invalid || '';
}
