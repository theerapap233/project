import type { Address } from '../types/application';
import type { StudentPersonalInfo } from '../types/studentAccount';

/**
 * เงื่อนไขการกรอก "ข้อมูลประกอบการพิจารณาทุน"
 * คืนค่า { ชื่อช่อง: ข้อความเตือน } เฉพาะช่องที่ผิด (ว่าง = ผ่านทั้งหมด)
 * ชื่อช่องของที่อยู่เป็นแบบ "idCardAddress.zipCode"
 */
export type PersonalInfoErrors = Record<string, string>;

export const MAX_MONTHLY_INCOME = 10_000_000;
export const MAX_LOAN_PER_YEAR = 500_000;
export const MAX_PART_TIME_INCOME = 200_000;

/** ตัวเลขล้วนจากเบอร์โทร เช่น "089-123-4567" → "0891234567" */
export const phoneDigits = (value: string) => String(value || '').replace(/\D/g, '');

/** จัดรูปแบบเบอร์ระหว่างพิมพ์: มือถือ 0XX-XXX-XXXX, บ้าน 0X-XXX-XXXX (สูงสุด 10 หลัก) */
export const formatThaiPhone = (value: string): string => {
  const d = phoneDigits(value).slice(0, 10);
  const isLandline = /^0[2-57]/.test(d);
  if (isLandline) {
    if (d.length <= 2) return d;
    if (d.length <= 5) return `${d.slice(0, 2)}-${d.slice(2)}`;
    return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
  }
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
};

/** มือถือ 10 หลักขึ้นต้น 06/08/09 หรือเบอร์บ้าน 9 หลักขึ้นต้น 02–05, 07 */
export const isValidThaiPhone = (value: string) => {
  const d = phoneDigits(value);
  return /^0[689]\d{8}$/.test(d) || /^0[2-57]\d{7}$/.test(d);
};

const PHONE_MESSAGE = 'เบอร์มือถือต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 06, 08 หรือ 09 (เบอร์บ้าน 9 หลัก)';

/** ชื่อ-นามสกุล: ตัวอักษรไทย/อังกฤษ มีชื่อและนามสกุลคั่นด้วยเว้นวรรค */
const NAME_PATTERN = /^[ก-๙a-zA-Z.()\s-]+$/;
const isFullName = (value: string) => {
  const v = value.trim().replace(/\s+/g, ' ');
  return NAME_PATTERN.test(v) && !/\d/.test(v) && v.split(' ').filter(Boolean).length >= 2;
};

/** ชื่อสถานที่ (ตำบล อำเภอ อาชีพ ฯลฯ): มีตัวอักษร ห้ามเป็นตัวเลขล้วน */
const hasLetters = (value: string) => /[ก-๙a-zA-Z]/.test(value);

const isBlank = (value: unknown) => String(value ?? '').trim() === '';

/** จำนวนเต็มไม่ติดลบในช่วงที่กำหนด */
const checkAmount = (value: unknown, min: number, max: number): string | null => {
  if (isBlank(value)) return 'กรุณากรอกจำนวนเงิน (ถ้าไม่มีรายได้ให้ใส่ 0)';
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n)) return 'กรุณากรอกเป็นตัวเลขจำนวนเต็ม ไม่มีทศนิยมหรือเครื่องหมาย';
  if (n < min) return min === 0 ? 'จำนวนเงินต้องไม่ติดลบ' : `ต้องไม่น้อยกว่า ${min.toLocaleString('th-TH')} บาท`;
  if (n > max) return `ต้องไม่เกิน ${max.toLocaleString('th-TH')} บาท กรุณาตรวจสอบตัวเลขอีกครั้ง`;
  return null;
};

const validateAddress = (address: Address, prefix: 'address' | 'idCardAddress', errors: PersonalInfoErrors) => {
  const houseNo = address.houseNo.trim();
  if (!houseNo) errors[`${prefix}.houseNo`] = 'กรุณากรอกบ้านเลขที่';
  else if (!/^[0-9][0-9/\-ก-๙a-zA-Z ]{0,19}$/.test(houseNo)) errors[`${prefix}.houseNo`] = 'บ้านเลขที่ต้องขึ้นต้นด้วยตัวเลข เช่น 1518/23';

  const moo = address.moo.trim();
  if (moo && !/^\d{1,3}$/.test(moo)) errors[`${prefix}.moo`] = 'หมู่ที่ต้องเป็นตัวเลขเท่านั้น เช่น 4';

  if (address.soi.trim() && !hasLetters(address.soi) && !/\d/.test(address.soi)) errors[`${prefix}.soi`] = 'กรุณากรอกชื่อซอยให้ถูกต้อง';
  if (address.road.trim() && !hasLetters(address.road)) errors[`${prefix}.road`] = 'ชื่อถนนต้องมีตัวอักษร';

  if (isBlank(address.subDistrict)) errors[`${prefix}.subDistrict`] = 'กรุณากรอกตำบล/แขวง';
  else if (!hasLetters(address.subDistrict) || /\d/.test(address.subDistrict)) errors[`${prefix}.subDistrict`] = 'ตำบล/แขวงต้องเป็นตัวอักษร ไม่มีตัวเลข';

  if (isBlank(address.district)) errors[`${prefix}.district`] = 'กรุณากรอกอำเภอ/เขต';
  else if (!hasLetters(address.district) || /\d/.test(address.district)) errors[`${prefix}.district`] = 'อำเภอ/เขตต้องเป็นตัวอักษร ไม่มีตัวเลข';

  if (isBlank(address.province)) errors[`${prefix}.province`] = 'กรุณาเลือกจังหวัด';

  const zip = address.zipCode.trim();
  if (!zip) errors[`${prefix}.zipCode`] = 'กรุณากรอกรหัสไปรษณีย์';
  else if (!/^[1-9]\d{4}$/.test(zip)) errors[`${prefix}.zipCode`] = 'รหัสไปรษณีย์ต้องเป็นตัวเลข 5 หลัก เช่น 10800';
};

const validateParent = (
  info: StudentPersonalInfo,
  who: 'father' | 'mother',
  label: 'บิดา' | 'มารดา',
  errors: PersonalInfoErrors
) => {
  const alive = info[`${who}Alive`] !== 'deceased';
  const name = info[`${who}Name`];
  const phone = info[`${who}Phone`];
  const job = info[`${who}Job`];
  const income = info[`${who}Income`];

  // ชื่อบิดา/มารดาต้องกรอกเสมอ
  if (isBlank(name)) errors[`${who}Name`] = `กรุณากรอกชื่อ-นามสกุล${label}`;
  else if (!isFullName(name)) errors[`${who}Name`] = 'กรอกชื่อและนามสกุล เว้นวรรคคั่น และไม่มีตัวเลข';

  if (!alive) {
    // เสียชีวิต: เบอร์โทรไม่บังคับ แต่ถ้ากรอกต้องถูกรูปแบบ
    if (!isBlank(phone) && !isValidThaiPhone(phone)) errors[`${who}Phone`] = PHONE_MESSAGE;
    return;
  }

  if (isBlank(phone)) errors[`${who}Phone`] = `กรุณากรอกเบอร์โทร${label}`;
  else if (!isValidThaiPhone(phone)) errors[`${who}Phone`] = PHONE_MESSAGE;

  if (isBlank(job)) errors[`${who}Job`] = `กรุณากรอกอาชีพ${label} (ถ้าไม่ได้ทำงานให้ใส่ "ไม่ได้ประกอบอาชีพ")`;
  else if (!hasLetters(job)) errors[`${who}Job`] = 'อาชีพต้องเป็นตัวอักษร';

  const incomeError = checkAmount(income, 0, MAX_MONTHLY_INCOME);
  if (incomeError) errors[`${who}Income`] = incomeError;
};

export const validatePersonalInfo = (info: StudentPersonalInfo): PersonalInfoErrors => {
  const errors: PersonalInfoErrors = {};

  if (info.nickname.trim().length > 30) errors.nickname = 'ชื่อเล่นยาวได้ไม่เกิน 30 ตัวอักษร';
  else if (/\d/.test(info.nickname)) errors.nickname = 'ชื่อเล่นต้องไม่มีตัวเลข';

  validateAddress(info.idCardAddress, 'idCardAddress', errors);
  if (!info.isIdCardAddress) validateAddress(info.address, 'address', errors);

  validateParent(info, 'father', 'บิดา', errors);
  validateParent(info, 'mother', 'มารดา', errors);

  if (isBlank(info.siblings)) errors.siblings = 'กรุณากรอกจำนวนพี่น้อง (นับรวมตัวเองด้วย)';
  else {
    const n = Number(info.siblings);
    if (!Number.isInteger(n) || n < 1 || n > 20) errors.siblings = 'จำนวนพี่น้องต้องเป็นตัวเลข 1–20 (นับรวมตัวเอง)';
  }

  if (info.sponsor.length === 0) errors.sponsor = 'กรุณาเลือกแหล่งเงินทุนอย่างน้อย 1 รายการ';
  if (info.sponsor.includes('other')) {
    if (isBlank(info.sponsorOther)) errors.sponsorOther = 'กรุณาระบุแหล่งเงินทุนอื่น ๆ';
    else if (!hasLetters(info.sponsorOther)) errors.sponsorOther = 'กรุณาระบุเป็นข้อความ';
  }

  if (info.loanStatus !== 'none') {
    const loanError = checkAmount(info.loanAmount, 1, MAX_LOAN_PER_YEAR);
    if (loanError) errors.loanAmount = isBlank(info.loanAmount) ? 'กรุณากรอกยอดกู้ยืมต่อปี' : loanError;
  }

  if (info.hasPartTimeJob) {
    if (isBlank(info.partTimeJobLocation)) errors.partTimeJobLocation = 'กรุณากรอกสถานที่ทำงานหรือประเภทงาน';
    else if (!hasLetters(info.partTimeJobLocation)) errors.partTimeJobLocation = 'กรุณากรอกเป็นข้อความ';
    const partTimeError = checkAmount(info.partTimeJobIncome, 0, MAX_PART_TIME_INCOME);
    if (partTimeError) errors.partTimeJobIncome = partTimeError;
  }

  return errors;
};
