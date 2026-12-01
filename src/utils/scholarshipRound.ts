import type { Application } from '../types/application';
import type { Scholarship } from '../types/scholarship';
import { getScholarshipPeriodPrefix } from './applicationPeriod';

/** ภาคการศึกษาที่เลือกได้ตอนเปิดรอบใหม่ (แต่ละตัวได้รหัสรอบไม่ซ้ำกัน) */
export const ROUND_TERM_OPTIONS = [
  'ภาคการศึกษาที่ 1',
  'ภาคการศึกษาที่ 2',
  'ภาคการศึกษาที่ 3 (ฤดูร้อน)',
  'ตลอดปีการศึกษา'
] as const;

const termNumberOf = (term: string): string => String(term || '').replace(/\D/g, '').slice(-1);

/** ชื่อรอบแบบสั้น เช่น "เทอม 1/2569", "ฤดูร้อน/2569", "ปี 2569" */
export const formatRoundLabel = (academicYear: string, term: string): string => {
  const year = String(academicYear || '').trim();
  const t = termNumberOf(term);
  if (t === '3') return `ฤดูร้อน/${year}`;
  if (t) return `เทอม ${t}/${year}`;
  return `ปี ${year}`;
};

export const getScholarshipRoundLabel = (sch: Scholarship): string =>
  formatRoundLabel(sch.academicYear, sch.term);

/** รหัสรอบของใบสมัคร (4 ตัวแรกของเลขติดตาม เช่น 6902) หรือ 'legacy' ถ้าเลขรูปแบบเก่า */
export const getApplicationRoundKey = (app: Application): string =>
  /^\d{8}$/.test(app.trackingId) ? app.trackingId.slice(0, 4) : 'legacy';

/** แปลงรหัสรอบเป็นชื่อ เช่น 6902 → "เทอม 2/2569" */
export const formatRoundKey = (key: string): string => {
  if (!/^\d{4}$/.test(key)) return 'ไม่ระบุรอบ';
  const year = `25${key.slice(0, 2)}`;
  const t = String(Number(key.slice(2)));
  if (t === '3') return `ฤดูร้อน/${year}`;
  return `เทอม ${t}/${year}`;
};

export const getApplicationRoundLabel = (app: Application): string =>
  formatRoundKey(getApplicationRoundKey(app));

/** รอบถัดไปของทุน: เทอม 1 → เทอม 2 ปีเดิม, เทอม 2/ฤดูร้อน → เทอม 1 ปีถัดไป, ตลอดปี → ปีถัดไป */
export const getNextRound = (sch: Scholarship): { academicYear: string; term: string } => {
  const year = Number(sch.academicYear) || new Date().getFullYear() + 543;
  const t = termNumberOf(sch.term);
  if (t === '1') return { academicYear: String(year), term: 'ภาคการศึกษาที่ 2' };
  if (t === '2' || t === '3') return { academicYear: String(year + 1), term: 'ภาคการศึกษาที่ 1' };
  return { academicYear: String(year + 1), term: sch.term || 'ตลอดปีการศึกษา' };
};

/** รหัสรอบ (4 หลัก) ของทุนเมื่อใช้ปีและเทอมที่กำหนด */
export const getRoundPrefix = (academicYear: string, term: string): string =>
  getScholarshipPeriodPrefix({ academicYear, term } as Scholarship);
