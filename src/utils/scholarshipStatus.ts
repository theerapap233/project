import type { Scholarship } from '../types/scholarship';

/** จำนวนวันก่อนปิดรับที่ให้ขึ้นว่า "ใกล้ปิดรับ" */
export const CLOSING_SOON_DAYS = 7;

/** วันนี้ตามเวลาไทย รูปแบบ YYYY-MM-DD (ใช้เทียบกับวันเปิด/ปิดรับสมัคร) */
export const todayInBangkok = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date());

const toDateKey = (value?: string | null): string | null => {
  const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * คำนวณสถานะรับสมัครจาก "สวิตช์ของอาจารย์" + วันเปิด/ปิดรับสมัคร
 *  - สวิตช์ปิด → ปิดรับ (manual)
 *  - ยังไม่ถึงวันเปิดรับ → ปิดรับ (not_started)
 *  - เลยวันสิ้นสุดรับสมัคร → ปิดรับ (ended)
 *  - เหลือไม่เกิน 7 วัน → ใกล้ปิดรับ
 *  - นอกนั้น → เปิดรับสมัคร
 * วันสิ้นสุดนับรวมทั้งวัน (ปิดหลังเที่ยงคืนของวันนั้น)
 */
export const applyDateStatus = (sch: Scholarship, today: string = todayInBangkok()): Scholarship => {
  const manualOpen = sch.manualOpen ?? sch.status !== 'closed';
  const start = toDateKey(sch.startDate);
  const end = toDateKey(sch.deadline);

  let status: Scholarship['status'] = 'open';
  let statusReason: Scholarship['statusReason'] = 'open';

  if (!manualOpen) {
    status = 'closed';
    statusReason = 'manual';
  } else if (start && today < start) {
    status = 'closed';
    statusReason = 'not_started';
  } else if (end && today > end) {
    status = 'closed';
    statusReason = 'ended';
  } else if (end && daysBetween(today, end) <= CLOSING_SOON_DAYS) {
    status = 'closing_soon';
    statusReason = 'closing_soon';
  }

  return { ...sch, manualOpen, status, statusReason };
};

/** ข้อความสถานะสั้น ๆ สำหรับป้ายบนการ์ด */
export const statusLabel = (sch: Scholarship): string => {
  switch (sch.statusReason) {
    case 'not_started':
      return 'ยังไม่เปิดรับ';
    case 'ended':
      return 'หมดเขตรับสมัคร';
    case 'manual':
      return 'ปิดรับแล้ว';
    case 'closing_soon':
      return 'ใกล้ปิดรับ';
    default:
      return sch.status === 'closed' ? 'ปิดรับแล้ว' : sch.status === 'closing_soon' ? 'ใกล้ปิดรับ' : 'เปิดรับสมัคร';
  }
};
