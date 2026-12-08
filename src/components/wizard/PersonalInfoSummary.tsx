import React from 'react';
import type { Address } from '../../types/application';
import type { StudentPersonalInfo } from '../../types/studentAccount';
import { validatePersonalInfo } from '../../utils/personalInfoValidation';

interface PersonalInfoSummaryProps {
  info: StudentPersonalInfo;
  /** เปิดหน้า "ข้อมูลประกอบการพิจารณาทุน" เพื่อแก้ไข */
  onEdit: () => void;
}

const MISSING = 'ยังไม่ได้กรอก';

const isBlank = (value: unknown) => String(value ?? '').trim() === '';

const money = (value: number | string) => {
  if (isBlank(value)) return MISSING;
  const n = Number(value);
  return Number.isFinite(n) ? `${n.toLocaleString('th-TH')} บาท` : String(value);
};

/** ที่อยู่แบบอ่านง่าย: กรุงเทพฯ ใช้ แขวง/เขต, จังหวัดอื่นใช้ ต./อ./จ. */
const formatAddress = (a: Address) => {
  const isBangkok = /กรุงเทพ/.test(a.province);
  const parts = [
    a.houseNo && `บ้านเลขที่ ${a.houseNo}`,
    a.moo && `หมู่ ${a.moo}`,
    a.soi && (/^(ซ\.|ซอย)/.test(a.soi) ? a.soi : `ซ.${a.soi}`),
    a.road && (/^(ถ\.|ถนน)/.test(a.road) ? a.road : `ถ.${a.road}`),
    a.subDistrict && `${isBangkok ? 'แขวง' : 'ต.'}${a.subDistrict}`,
    a.district && `${isBangkok ? 'เขต' : 'อ.'}${a.district}`,
    a.province && (isBangkok ? a.province : `จ.${a.province}`),
    a.zipCode
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : MISSING;
};

const SPONSOR_LABEL: Record<string, string> = {
  father: 'บิดา',
  mother: 'มารดา',
  guardian: 'ญาติ/ผู้ปกครอง',
  other: 'อื่น ๆ'
};

const RELATION_LABEL: Record<StudentPersonalInfo['parentsRelation'], string> = {
  together: 'อยู่ด้วยกัน',
  divorced: 'แยกกันอยู่ / หย่าร้าง',
  other: 'อื่น ๆ'
};

const LOAN_LABEL: Record<StudentPersonalInfo['loanStatus'], string> = {
  none: 'ไม่ได้กู้ยืม',
  'กยศ': 'กยศ.',
  'กรอ': 'กรอ.'
};

/** แถว "หัวข้อ: ค่า" ถ้าค่าว่างแสดง "ยังไม่ได้กรอก" สีส้ม */
const Row: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => {
  const missing = value === MISSING || value === '' || value === null || value === undefined;
  return (
    <div className="pi-summary-row">
      <span className="pi-summary-label">{label}</span>
      <span className={`pi-summary-value${missing ? ' is-missing' : ''}`}>{missing ? MISSING : value}</span>
    </div>
  );
};

const text = (value: string) => (isBlank(value) ? MISSING : value.trim());

/** สรุป "ข้อมูลประกอบการพิจารณาทุน" ในขั้นยืนยันใบสมัคร */
export const PersonalInfoSummary: React.FC<PersonalInfoSummaryProps> = ({ info, onEdit }) => {
  const issueCount = Object.keys(validatePersonalInfo(info)).length;

  const parent = (who: 'father' | 'mother', label: string) => {
    const deceased = info[`${who}Alive`] === 'deceased';
    return (
      <div className="pi-summary-block">
        <div className="pi-summary-block-title">{label}</div>
        <Row label="ชื่อ-นามสกุล" value={text(info[`${who}Name`])} />
        <Row label="สถานะ" value={deceased ? 'เสียชีวิต' : 'มีชีวิต'} />
        {!deceased && (
          <>
            <Row label="เบอร์โทร" value={text(info[`${who}Phone`])} />
            <Row label="อาชีพ" value={text(info[`${who}Job`])} />
            <Row label="รายได้/เดือน" value={money(info[`${who}Income`])} />
          </>
        )}
      </div>
    );
  };

  const sponsors = info.sponsor
    .map(s => (s === 'other' && info.sponsorOther.trim() ? `อื่น ๆ (${info.sponsorOther.trim()})` : SPONSOR_LABEL[s] || s))
    .join(', ');

  return (
    <div className="pi-summary">
      <div className="pi-summary-head">
        <span className="wizard-summary-label" style={{ margin: 0 }}>ข้อมูลประกอบการพิจารณาทุน</span>
        <button type="button" className="wizard-edit-btn" onClick={onEdit}>
          แก้ไข
        </button>
      </div>

      {issueCount > 0 && (
        <div className="pi-summary-warning" role="status">
          ข้อมูลยังไม่ครบหรือไม่ถูกต้อง {issueCount} ช่อง กด "แก้ไข" เพื่อตรวจสอบก่อนส่งใบสมัคร
        </div>
      )}

      <div className="pi-summary-block">
        <div className="pi-summary-block-title">ที่อยู่</div>
        <Row label="ตามทะเบียนบ้าน" value={formatAddress(info.idCardAddress)} />
        <Row label="ที่อยู่ปัจจุบัน" value={info.isIdCardAddress ? 'เหมือนที่อยู่ตามทะเบียนบ้าน' : formatAddress(info.address)} />
        {!isBlank(info.nickname) && <Row label="ชื่อเล่น" value={info.nickname.trim()} />}
      </div>

      <div className="pi-summary-grid">
        {parent('father', 'บิดา')}
        {parent('mother', 'มารดา')}
      </div>

      <div className="pi-summary-grid">
        <div className="pi-summary-block">
          <div className="pi-summary-block-title">ครอบครัว</div>
          <Row label="สถานภาพบิดา-มารดา" value={RELATION_LABEL[info.parentsRelation] || MISSING} />
          <Row label="รายได้รวม/เดือน" value={money(info.familyIncome)} />
          <Row label="จำนวนพี่น้อง" value={isBlank(info.siblings) ? MISSING : `${info.siblings} คน (รวมตัวเอง)`} />
        </div>

        <div className="pi-summary-block">
          <div className="pi-summary-block-title">การเงิน</div>
          <Row label="แหล่งเงินทุน" value={sponsors || MISSING} />
          <Row
            label="กู้ยืมเพื่อการศึกษา"
            value={info.loanStatus === 'none' ? LOAN_LABEL.none : `${LOAN_LABEL[info.loanStatus]} ${isBlank(info.loanAmount) ? '(ยอดกู้ยังไม่ได้กรอก)' : `${money(info.loanAmount)}/ปี`}`}
          />
          <Row
            label="งานพิเศษ"
            value={info.hasPartTimeJob ? `${text(info.partTimeJobLocation)} · ${isBlank(info.partTimeJobIncome) ? 'รายได้ยังไม่ได้กรอก' : `${money(info.partTimeJobIncome)}/เดือน`}` : 'ไม่ได้ทำงานพิเศษ'}
          />
        </div>
      </div>
    </div>
  );
};
