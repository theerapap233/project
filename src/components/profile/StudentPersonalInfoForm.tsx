import React from 'react';
import type { Address } from '../../types/application';
import type { StudentPersonalInfo } from '../../types/studentAccount';
import { PROVINCES } from '../../data/provinces';
import { formatThaiPhone, type PersonalInfoErrors } from '../../utils/personalInfoValidation';

interface StudentPersonalInfoFormProps {
  value: StudentPersonalInfo;
  onChange: (next: StudentPersonalInfo) => void;
  /** ข้อความเตือนของแต่ละช่อง (จาก validatePersonalInfo) แสดงหลังกดบันทึกครั้งแรก */
  errors?: PersonalInfoErrors;
}

/** ข้อความเตือนใต้ช่องที่กรอกไม่ถูกต้อง */
const FieldError: React.FC<{ message?: string }> = ({ message }) =>
  message ? (
    <div className="student-info-error" role="alert">
      {message}
    </div>
  ) : null;

const SPONSOR_OPTIONS = [
  { value: 'father', label: 'บิดา' },
  { value: 'mother', label: 'มารดา' },
  { value: 'guardian', label: 'ญาติ/ผู้ปกครอง' },
  { value: 'other', label: 'อื่น ๆ' }
];

const labelStyle: React.CSSProperties = {
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--navy-800)',
  display: 'block',
  marginBottom: 4
};

/**
 * ฟอร์มข้อมูลส่วนตัวเชิงลึกของนักศึกษา (ย้ายมาจากแบบฟอร์มสมัครทุน)
 * ใช้ทั้งในเมนูโปรไฟล์ของนักศึกษา
 */
export const StudentPersonalInfoForm: React.FC<StudentPersonalInfoFormProps> = ({ value, onChange, errors = {} }) => {
  /** props สำหรับช่องที่มีเงื่อนไข: กรอบแดง + data-field ไว้เลื่อนไปหาช่องแรกที่ผิด */
  const fieldProps = (key: string) => ({
    'data-field': key,
    'aria-invalid': errors[key] ? true : undefined,
    className: `form-input-light${errors[key] ? ' is-invalid' : ''}`
  });
  const toAmount = (amount: number | string) => {
    const parsed = Number(amount);
    return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
  };

  const update = <K extends keyof StudentPersonalInfo>(key: K, next: StudentPersonalInfo[K]) => {
    onChange({ ...value, [key]: next });
  };

  const updateParentIncome = (field: 'fatherIncome' | 'motherIncome', input: string) => {
    const parsedIncome = Number(input);
    const income = input === '' || !Number.isFinite(parsedIncome)
      ? ''
      : Math.max(0, Math.floor(parsedIncome));
    const fatherIncome = field === 'fatherIncome' ? income : value.fatherIncome;
    const motherIncome = field === 'motherIncome' ? income : value.motherIncome;
    const hasIncome = String(fatherIncome).trim() !== '' || String(motherIncome).trim() !== '';

    onChange({
      ...value,
      [field]: income,
      familyIncome: hasIncome ? toAmount(fatherIncome) + toAmount(motherIncome) : ''
    });
  };

  const familyIncome = String(value.fatherIncome).trim() === '' && String(value.motherIncome).trim() === ''
    ? ''
    : toAmount(value.fatherIncome) + toAmount(value.motherIncome);

  const updateAddress = (which: 'address' | 'idCardAddress', field: keyof Address, next: string) => {
    onChange({
      ...value,
      [which]: { ...value[which], [field]: next },
      // ที่อยู่ปัจจุบันเหมือนทะเบียนบ้าน → เก็บให้ตรงกันอัตโนมัติ
      ...(which === 'idCardAddress' && value.isIdCardAddress
        ? { address: { ...value.address, [field]: next } }
        : {})
    });
  };

  /** ข้อมูลบิดา/มารดา: เลือกสถานะก่อน ถ้าเสียชีวิตจะซ่อนเบอร์โทร อาชีพ และรายได้ */
  const renderParent = (who: 'father' | 'mother', label: 'บิดา' | 'มารดา') => {
    const aliveKey = `${who}Alive` as const;
    const nameKey = `${who}Name` as const;
    const phoneKey = `${who}Phone` as const;
    const jobKey = `${who}Job` as const;
    const incomeKey = `${who}Income` as const;
    const isDeceased = value[aliveKey] === 'deceased';

    const changeAlive = (next: StudentPersonalInfo['fatherAlive']) => {
      if (next !== 'deceased') {
        update(aliveKey, next);
        return;
      }
      // เสียชีวิต: ไม่มีรายได้ คำนวณรายได้รวมครอบครัวใหม่
      const otherIncome = who === 'father' ? value.motherIncome : value.fatherIncome;
      onChange({
        ...value,
        [aliveKey]: next,
        [incomeKey]: '',
        familyIncome: String(otherIncome).trim() === '' ? '' : toAmount(otherIncome)
      });
    };

    return (
      <div className="student-info-parent">
        <div className="student-info-parent-title">{label}</div>
        <div className="student-info-grid">
          <div>
            <label style={labelStyle}>สถานะ{label} <span className="student-info-required">*</span></label>
            <select
              className="form-input-light"
              value={value[aliveKey]}
              onChange={e => changeAlive(e.target.value as StudentPersonalInfo['fatherAlive'])}
            >
              <option value="alive">มีชีวิต</option>
              <option value="deceased">เสียชีวิต</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>ชื่อ-นามสกุล{label} <span className="student-info-required">*</span></label>
            <input
              {...fieldProps(nameKey)}
              value={value[nameKey]}
              onChange={e => update(nameKey, e.target.value)}
              placeholder={`ชื่อ-นามสกุล${label}`}
            />
            <FieldError message={errors[nameKey]} />
          </div>
          {!isDeceased && (
            <>
              <div>
                <label style={labelStyle}>เบอร์โทร{label} <span className="student-info-required">*</span></label>
                <input
                  {...fieldProps(phoneKey)}
                  value={value[phoneKey]}
                  onChange={e => update(phoneKey, formatThaiPhone(e.target.value))}
                  inputMode="tel"
                  maxLength={12}
                  placeholder="เช่น 089-123-4567"
                />
                <FieldError message={errors[phoneKey]} />
              </div>
              <div>
                <label style={labelStyle}>อาชีพ{label} <span className="student-info-required">*</span></label>
                <input
                  {...fieldProps(jobKey)}
                  value={value[jobKey]}
                  onChange={e => update(jobKey, e.target.value)}
                  placeholder={who === 'father' ? 'เช่น เกษตรกร / พนักงานบริษัท' : 'เช่น ค้าขาย / รับจ้าง'}
                />
                <FieldError message={errors[jobKey]} />
              </div>
              <div>
                <label style={labelStyle}>รายได้{label} (บาท/เดือน) <span className="student-info-required">*</span></label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  {...fieldProps(incomeKey)}
                  value={value[incomeKey]}
                  onChange={e => updateParentIncome(incomeKey, e.target.value)}
                  placeholder="เช่น 15000 (ไม่มีรายได้ใส่ 0)"
                />
                <FieldError message={errors[incomeKey]} />
              </div>
            </>
          )}
        </div>
        {isDeceased && (
          <div className="student-info-parent-note">
            {label}เสียชีวิต ไม่ต้องกรอกเบอร์โทร อาชีพ และรายได้
          </div>
        )}
      </div>
    );
  };

  const toggleSponsor = (sponsorValue: string) => {
    const exists = value.sponsor.includes(sponsorValue);
    update('sponsor', exists ? value.sponsor.filter(item => item !== sponsorValue) : [...value.sponsor, sponsorValue]);
  };

  const renderAddressFields = (which: 'address' | 'idCardAddress') => {
    const address = value[which];
    return (
      <>
        <div className="student-info-grid">
          <div>
            <label style={labelStyle}>บ้านเลขที่ <span className="student-info-required">*</span></label>
            <input
              {...fieldProps(`${which}.houseNo`)}
              value={address.houseNo}
              onChange={e => updateAddress(which, 'houseNo', e.target.value)}
              placeholder="เช่น 1518/23"
            />
            <FieldError message={errors[`${which}.houseNo`]} />
          </div>
          <div>
            <label style={labelStyle}>หมู่ที่</label>
            <input
              {...fieldProps(`${which}.moo`)}
              value={address.moo}
              onChange={e => updateAddress(which, 'moo', e.target.value.replace(/\D/g, '').slice(0, 3))}
              inputMode="numeric"
              placeholder="เช่น 4"
            />
            <FieldError message={errors[`${which}.moo`]} />
          </div>
          <div>
            <label style={labelStyle}>ซอย</label>
            <input
              {...fieldProps(`${which}.soi`)}
              value={address.soi}
              onChange={e => updateAddress(which, 'soi', e.target.value)}
              placeholder="เช่น ซอยประชาราษฎร์ 1"
            />
            <FieldError message={errors[`${which}.soi`]} />
          </div>
          <div>
            <label style={labelStyle}>ถนน</label>
            <input
              {...fieldProps(`${which}.road`)}
              value={address.road}
              onChange={e => updateAddress(which, 'road', e.target.value)}
              placeholder="เช่น ถนนประชาราษฎร์"
            />
            <FieldError message={errors[`${which}.road`]} />
          </div>
          <div>
            <label style={labelStyle}>ตำบล / แขวง <span className="student-info-required">*</span></label>
            <input
              {...fieldProps(`${which}.subDistrict`)}
              value={address.subDistrict}
              onChange={e => updateAddress(which, 'subDistrict', e.target.value)}
              placeholder="เช่น วงศ์สว่าง"
            />
            <FieldError message={errors[`${which}.subDistrict`]} />
          </div>
          <div>
            <label style={labelStyle}>อำเภอ / เขต <span className="student-info-required">*</span></label>
            <input
              {...fieldProps(`${which}.district`)}
              value={address.district}
              onChange={e => updateAddress(which, 'district', e.target.value)}
              placeholder="เช่น บางซื่อ"
            />
            <FieldError message={errors[`${which}.district`]} />
          </div>
          <div>
            <label style={labelStyle}>จังหวัด <span className="student-info-required">*</span></label>
            <select
              {...fieldProps(`${which}.province`)}
              value={address.province}
              onChange={e => updateAddress(which, 'province', e.target.value)}
            >
              <option value="">-- เลือกจังหวัด --</option>
              {PROVINCES.map(province => (
                <option key={province} value={province}>{province}</option>
              ))}
            </select>
            <FieldError message={errors[`${which}.province`]} />
          </div>
          <div>
            <label style={labelStyle}>รหัสไปรษณีย์ <span className="student-info-required">*</span></label>
            <input
              {...fieldProps(`${which}.zipCode`)}
              inputMode="numeric"
              maxLength={5}
              value={address.zipCode}
              onChange={e => updateAddress(which, 'zipCode', e.target.value.replace(/\D/g, ''))}
              placeholder="เช่น 10800"
            />
            <FieldError message={errors[`${which}.zipCode`]} />
          </div>
        </div>
      </>
    );
  };

  return (
    <div>
      {/* 1. ข้อมูลทั่วไป */}
      <div className="student-info-section">
        <div className="student-info-section-title">ข้อมูลทั่วไปเพิ่มเติม</div>
        <div>
          <label style={labelStyle}>ชื่อเล่น</label>
          <input
            {...fieldProps('nickname')}
            value={value.nickname}
            onChange={e => update('nickname', e.target.value)}
            placeholder="เช่น มายด์"
          />
          <FieldError message={errors['nickname']} />
        </div>
      </div>

      {/* 2. ที่อยู่ */}
      <div className="student-info-section">
        <div className="student-info-section-title">ที่อยู่ตามทะเบียนบ้าน</div>
        {renderAddressFields('idCardAddress')}

        <label className="student-info-check">
          <input
            type="checkbox"
            checked={value.isIdCardAddress}
            onChange={e => {
              const checked = e.target.checked;
              onChange({
                ...value,
                isIdCardAddress: checked,
                ...(checked ? { address: { ...value.idCardAddress } } : {})
              });
            }}
          />
          <span>ที่อยู่ปัจจุบันเหมือนที่อยู่ในทะเบียนบ้าน</span>
        </label>

        {!value.isIdCardAddress && (
          <>
            <div className="student-info-section-title" style={{ marginTop: 12 }}>ที่อยู่ปัจจุบัน</div>
            {renderAddressFields('address')}
          </>
        )}
      </div>

      {/* 3. ครอบครัว */}
      <div className="student-info-section">
        <div className="student-info-section-title">ข้อมูลครอบครัว</div>
        {renderParent('father', 'บิดา')}
        {renderParent('mother', 'มารดา')}

        <div className="student-info-grid" style={{ marginTop: 8 }}>
          <div>
            <label style={labelStyle}>สถานภาพบิดา-มารดา</label>
            <select
              className="form-input-light"
              value={value.parentsRelation}
              onChange={e => update('parentsRelation', e.target.value as StudentPersonalInfo['parentsRelation'])}
            >
              <option value="together">อยู่ด้วยกัน</option>
              <option value="divorced">แยกกันอยู่ / หย่าร้าง</option>
              <option value="other">อื่น ๆ</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>รายได้รวมครอบครัว (บาท/เดือน)</label>
            <input
              type="number"
              className="form-input-light"
              value={familyIncome}
              readOnly
              aria-label="รายได้รวมครอบครัว คำนวณจากรายได้บิดาและมารดา"
            />
          </div>
          <div>
            <label style={labelStyle}>จำนวนพี่น้อง (รวมตัวท่านเอง) <span className="student-info-required">*</span></label>
            <input
              type="number"
              min="0"
              {...fieldProps('siblings')}
              value={value.siblings}
              onChange={e => update('siblings', e.target.value.replace(/\D/g, '').slice(0, 2))}
              placeholder="เช่น 3"
            />
            <FieldError message={errors['siblings']} />
          </div>
        </div>
      </div>

      {/* 4. แหล่งเงินทุน */}
      <div className="student-info-section">
        <div className="student-info-section-title">แหล่งเงินทุนที่ได้รับ <span className="student-info-required">*</span></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          {SPONSOR_OPTIONS.map(option => (
            <label key={option.value} className="student-info-check" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={value.sponsor.includes(option.value)}
                onChange={() => toggleSponsor(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
        <div data-field="sponsor">
          <FieldError message={errors.sponsor} />
        </div>

        {value.sponsor.includes('other') && (
          <div style={{ marginTop: 10 }}>
            <label style={labelStyle}>ระบุแหล่งเงินทุนอื่น ๆ <span className="student-info-required">*</span></label>
            <input
              {...fieldProps('sponsorOther')}
              value={value.sponsorOther}
              onChange={e => update('sponsorOther', e.target.value)}
              placeholder="เช่น ทุนจากวัด / มูลนิธิ"
            />
            <FieldError message={errors['sponsorOther']} />
          </div>
        )}

        <div className="student-info-grid" style={{ marginTop: 10 }}>
          <div>
            <label style={labelStyle}>การกู้ยืมเพื่อการศึกษา</label>
            <select
              className="form-input-light"
              value={value.loanStatus}
              onChange={e => update('loanStatus', e.target.value as StudentPersonalInfo['loanStatus'])}
            >
              <option value="none">ไม่ได้กู้ยืม</option>
              <option value="กยศ">กองทุนเงินให้กู้ยืมเพื่อการศึกษา (กยศ.)</option>
              <option value="กรอ">กองทุนเงินกู้ยืมที่ผูกกับรายได้ในอนาคต (กรอ.)</option>
            </select>
          </div>
          {value.loanStatus !== 'none' && (
            <div>
              <label style={labelStyle}>ยอดกู้ยืมต่อปี (บาท) <span className="student-info-required">*</span></label>
              <input
                type="number"
                min="0"
                {...fieldProps('loanAmount')}
                value={value.loanAmount}
                onChange={e => update('loanAmount', e.target.value)}
                placeholder="เช่น 60000"
              />
              <FieldError message={errors['loanAmount']} />
            </div>
          )}
        </div>
      </div>

      {/* 5. งานพิเศษ */}
      <div className="student-info-section">
        <div className="student-info-section-title">งานพิเศษระหว่างเรียน</div>
        <label className="student-info-check" style={{ marginTop: 0 }}>
          <input
            type="checkbox"
            checked={value.hasPartTimeJob}
            onChange={e => update('hasPartTimeJob', e.target.checked)}
          />
          <span>ทำงานพิเศษระหว่างเรียน</span>
        </label>

        {value.hasPartTimeJob && (
          <div className="student-info-grid" style={{ marginTop: 10 }}>
            <div>
              <label style={labelStyle}>สถานที่ทำงาน / ประเภทงาน <span className="student-info-required">*</span></label>
              <input
                {...fieldProps('partTimeJobLocation')}
                value={value.partTimeJobLocation}
                onChange={e => update('partTimeJobLocation', e.target.value)}
                placeholder="เช่น ร้านกาแฟ / สอนพิเศษ"
              />
              <FieldError message={errors['partTimeJobLocation']} />
            </div>
            <div>
              <label style={labelStyle}>รายได้ต่อเดือน (บาท) <span className="student-info-required">*</span></label>
              <input
                type="number"
                min="0"
                {...fieldProps('partTimeJobIncome')}
                value={value.partTimeJobIncome}
                onChange={e => update('partTimeJobIncome', e.target.value)}
                placeholder="เช่น 5000"
              />
              <FieldError message={errors['partTimeJobIncome']} />
            </div>
          </div>
        )}
      </div>

      {/* กิจกรรมและจิตอาสา ย้ายไปกรอกในใบสมัครทุน (ขั้นตอน "เหตุผล & กิจกรรม") พร้อมรูปภาพ */}
    </div>
  );
};
