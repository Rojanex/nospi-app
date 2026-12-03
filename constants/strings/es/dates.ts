export const DATE_TODAY = 'Hoy'
export const DATE_WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const
export const DATE_WEEKDAYS_LONG = [
  'Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado',
] as const
export const DATE_MONTHS = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
] as const

export const dates = {
  today: DATE_TODAY,
  weekdays: DATE_WEEKDAYS,
  weekdaysLong: DATE_WEEKDAYS_LONG,
  months: DATE_MONTHS,
  am: 'am',
  pm: 'pm',
  postedJustNow: 'hace 1 min',
  postedMinutes: (n: number) => `hace ${n} min`,
  postedHoursOne: 'hace 1 h',
  postedHours: (n: number) => `hace ${n} h`,
  postedDaysOne: 'hace 1 d',
  postedDays: (n: number) => `hace ${n} d`,
  planDateTime: (day: string, date: number, month: string, time: string) =>
    `${day} ${date} ${month} · ${time}`,
  sheetDate: (weekday: string, day: number, month: string) =>
    `${weekday} ${day} ${month}`,
  clockTime: (hour: number, minutePart: string, period: string) =>
    `${hour}${minutePart} ${period}`,
}
