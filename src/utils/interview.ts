const THAI_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

export interface InterviewDetails {
  date: string;      // YYYY-MM-DD
  time: string;      // HH:mm
  location: string;
  note: string;
}

/** แยก interviewDate รูปแบบ "YYYY-MM-DDTHH:mm" (หรือ "YYYY-MM-DD") คืน null ถ้าเป็นข้อความอื่น เช่น "รอประกาศวันสัมภาษณ์" */
export const parseInterviewDateTime = (value: string | undefined | null): { date: string; time: string } | null => {
  const match = (value || '').match(/^(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}:\d{2}))?/);
  if (!match) return null;
  return { date: match[1], time: match[2] || '' };
};

/** "วันพุธที่ 10 ธ.ค. 2569 เวลา 13:15 น." */
export const formatInterviewDateTime = (value: string | undefined | null, withWeekday = true): string | null => {
  const parsed = parseInterviewDateTime(value);
  if (!parsed) return null;
  const [y, m, d] = parsed.date.split('-').map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  const datePart = `${withWeekday ? `วัน${THAI_DAYS[weekday]}ที่ ` : ''}${d} ${THAI_MONTHS[m - 1]} ${y + 543}`;
  return parsed.time ? `${datePart} เวลา ${parsed.time} น.` : datePart;
};
