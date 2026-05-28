import { format, startOfMonth, endOfMonth, differenceInCalendarDays } from 'date-fns';
import { ro } from 'date-fns/locale';

export const REF_YEAR = 2017;
export const REF_DATE = new Date(REF_YEAR, 0, 1);

export const USERS = ["ljc1q", "xxtoo", "fras0", "l3hb4"];

export type ShiftType = 'liber' | 'zi' | 'noapte' | 'concediu';

export interface ShiftInfo {
  type: ShiftType;
  label: string;
  color: string;
}

export const SHIFTS: Record<number, ShiftInfo> = {
  0: { type: 'liber', label: 'Liber', color: 'bg-amber-50 text-amber-700 border-amber-100' },
  1: { type: 'liber', label: 'Liber', color: 'bg-amber-50 text-amber-700 border-amber-100' },
  2: { type: 'zi', label: 'Zi', color: 'bg-emerald-50 text-emerald-700 border-emerald-100' },
  3: { type: 'noapte', label: 'Noapte', color: 'bg-indigo-50 text-indigo-700 border-indigo-100' },
};

export const LEAVE_SHIFT: ShiftInfo = {
  type: 'concediu',
  label: 'Concediu',
  color: 'bg-rose-50 text-rose-700 border-rose-100',
};

export function getTura(userParam?: string | null, turaParam?: string | null): number {
  let tura = 2; // Default tura 2 (which becomes 4)
  
  if (turaParam) {
    tura = parseInt(turaParam);
  } else if (userParam) {
    const idx = USERS.indexOf(userParam);
    if (idx >= 0) {
      tura = idx + 1;
    }
  }

  // Original logic: even tura values are swapped (2 <-> 4)
  if (tura % 2 === 0) {
    return 6 - tura;
  }
  return tura;
}

export function getShiftForDate(date: Date, tura: number, leaveDays: string[]): ShiftInfo {
  const dateKey = format(date, 'yyyy-MM-dd');
  if (leaveDays.includes(dateKey)) return LEAVE_SHIFT;

  const daysDiff = differenceInCalendarDays(date, REF_DATE);
  const shiftIndex = ((daysDiff + tura) % 4 + 4) % 4;
  
  return SHIFTS[shiftIndex];
}

export const MONTH_NAMES_RO = [
  "ianuarie", "februarie", "martie", "aprilie", "mai", "iunie",
  "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"
];

export async function getRomanianHolidays(year: number): Promise<string[]> {
  try {
    const response = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/RO`);
    if (!response.ok) throw new Error('Network response was not ok');
    const holidays = await response.json();
    return holidays.map((h: any) => h.date);
  } catch (error) {
    console.error('Error fetching holidays:', error);
    return [];
  }
}

export function optimizeLeaves(year: number, month: number, tura: number, holidays: string[]) {
  const monthStart = new Date(year, month, 1);
  const monthEnd = endOfMonth(monthStart);
  const daysInMonth = monthEnd.getDate();
  
  // Calculate target hours (8h for each non-holiday weekday)
  let targetHours = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    const dayOfWeek = date.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const isHoliday = holidays.includes(format(date, 'yyyy-MM-dd'));
    if (!isWeekend && !isHoliday) targetHours += 8;
  }

  let best = [-Infinity, -Infinity];
  let bestChoice = [-1, -1];

  for (let startDay = 1; startDay <= daysInMonth - 1; startDay++) {
    for (let endDay = startDay + 1; endDay <= daysInMonth; endDay++) {
      let score = [0, 0];
      const leaves: number[] = [];
      for (let d = startDay; d <= endDay; d++) leaves.push(d);

      score[1] = leaves.length;
      let countHours = 0;

      for (let d = 1; d <= daysInMonth; d++) {
        const date = new Date(year, month, d);
        const daysDiff = Math.ceil((date.getTime() - REF_DATE.getTime()) / 86400000);
        const shiftIndex = ((daysDiff + tura) % 4 + 4) % 4;
        const isHoliday = holidays.includes(format(date, 'yyyy-MM-dd'));
        const dayOfWeek = date.getDay();
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

        if (shiftIndex >= 2 && !leaves.includes(d)) {
          countHours += 12;
        } else if (!isHoliday && !isWeekend && leaves.includes(d)) {
          countHours += 8;
        }
      }

      if (countHours === targetHours) {
        for (let d = 1; d <= daysInMonth; d++) {
          const date = new Date(year, month, d);
          const daysDiff = Math.ceil((date.getTime() - REF_DATE.getTime()) / 86400000);
          const shiftIndex = ((daysDiff + tura) % 4 + 4) % 4;
          const isHoliday = holidays.includes(format(date, 'yyyy-MM-dd'));

          if (isHoliday && shiftIndex >= 2 && !leaves.includes(d)) {
            score[0] += 1;
          }
        }
      }

      if (score[0] > best[0] || (score[0] === best[0] && (score[1] > best[1]))) {
        best[0] = score[0];
        best[1] = score[1];
        bestChoice[0] = startDay;
        bestChoice[1] = endDay;
      }
    }
  }

  if (bestChoice[0] !== -1) {
    const optimizedDays: string[] = [];
    for (let d = bestChoice[0]; d <= bestChoice[1]; d++) {
      optimizedDays.push(format(new Date(year, month, d), 'yyyy-MM-dd'));
    }
    return optimizedDays;
  }
  return null;
}
