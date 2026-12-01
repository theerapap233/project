import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Application } from '../../types/application';
import { Scholarship } from '../../types/scholarship';
import {
  ROUND_TERM_OPTIONS,
  formatRoundLabel,
  getApplicationRoundKey,
  getNextRound,
  getRoundPrefix,
  getScholarshipRoundLabel
} from '../../utils/scholarshipRound';

export interface NewRoundDetails {
  academicYear: string;
  term: string;
  startDate: string;
  deadline: string;
  totalSlots: number;
}

interface NewRoundModalProps {
  scholarship: Scholarship | null;
  /** ใบสมัครทั้งหมดของทุนนี้ (ทุกรอบ) */
  applications: Application[];
  onClose: () => void;
  onSave: (scholarship: Scholarship, details: NewRoundDetails) => Promise<boolean> | boolean;
}

const toInputDate = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** เปิดรับสมัครทุนเดิมในรอบ (เทอม) ใหม่ ใบสมัครรอบก่อนยังอยู่ครบ */
export const NewRoundModal: React.FC<NewRoundModalProps> = ({ scholarship, applications, onClose, onSave }) => {
  const [academicYear, setAcademicYear] = useState('');
  const [term, setTerm] = useState('');
  const [startDate, setStartDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [totalSlots, setTotalSlots] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!scholarship) return;
    const next = getNextRound(scholarship);
    const today = new Date();
    const inMonth = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 30);
    setAcademicYear(next.academicYear);
    setTerm((ROUND_TERM_OPTIONS as readonly string[]).includes(next.term) ? next.term : 'ตลอดปีการศึกษา');
    setStartDate(toInputDate(today));
    setDeadline(toInputDate(inMonth));
    setTotalSlots(String(scholarship.totalSlots || ''));
    setError('');
    setSaving(false);
  }, [scholarship]);

  useEffect(() => {
    if (!scholarship) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [scholarship, onClose]);

  const currentPrefix = scholarship ? getRoundPrefix(scholarship.academicYear, scholarship.term) : '';
  const newPrefix = academicYear && term ? getRoundPrefix(academicYear, term) : '';

  const currentRoundApps = useMemo(
    () => applications.filter(app => getApplicationRoundKey(app) === currentPrefix),
    [applications, currentPrefix]
  );
  const undecided = currentRoundApps.filter(app => app.status === 'submitted' || app.status === 'interview').length;
  const appsInNewRound = applications.filter(app => getApplicationRoundKey(app) === newPrefix).length;

  if (!scholarship) return null;

  const isSameRound = newPrefix === currentPrefix;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const slots = Number(totalSlots);
    if (!/^\d{4}$/.test(academicYear.trim())) {
      setError('กรุณาระบุปีการศึกษาเป็น พ.ศ. 4 หลัก เช่น 2570');
      return;
    }
    if (isSameRound) {
      setError('รอบที่เลือกคือรอบปัจจุบันของทุนนี้อยู่แล้ว กรุณาเลือกปีหรือเทอมใหม่');
      return;
    }
    if (!startDate || !deadline) {
      setError('กรุณาระบุวันเปิดรับและวันปิดรับสมัคร');
      return;
    }
    if (startDate > deadline) {
      setError('วันเปิดรับสมัครต้องไม่อยู่หลังวันปิดรับสมัคร');
      return;
    }
    if (!Number.isFinite(slots) || slots < 1) {
      setError('กรุณาระบุจำนวนทุนอย่างน้อย 1 ทุน');
      return;
    }
    setError('');
    setSaving(true);
    const ok = await onSave(scholarship, {
      academicYear: academicYear.trim(),
      term,
      startDate,
      deadline,
      totalSlots: Math.floor(slots)
    });
    setSaving(false);
    if (!ok) setError('บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
  };

  const label: React.CSSProperties = { display: 'block', fontSize: '0.84rem', fontWeight: 700, color: 'var(--navy-800, #1e293b)', marginBottom: 6 };
  const req = <span style={{ color: '#dc2626' }}>*</span>;

  return createPortal(
    <div
      className="modal-backdrop open"
      style={{ zIndex: 2600 }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <form
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-round-title"
        onSubmit={handleSubmit}
        style={{ maxWidth: 600, width: 'min(100%, 600px)' }}
      >
        <div className="modal-header">
          <div style={{ minWidth: 0 }}>
            <h3 id="new-round-title" style={{ margin: 0 }}>🔁 เปิดรับสมัครรอบใหม่</h3>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted, #64748b)', marginTop: 4 }}>
              {scholarship.title}
            </div>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="ปิดหน้าต่าง" disabled={saving}>&times;</button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* รอบปัจจุบัน → รอบใหม่ */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 14px', borderRadius: 12, background: 'var(--surface-ground, #f8fafc)', border: '1px solid var(--border-light, #e2e8f0)', fontSize: '0.88rem' }}>
            <span style={{ color: 'var(--text-muted, #64748b)' }}>รอบปัจจุบัน</span>
            <strong style={{ color: 'var(--navy-900, #0f172a)' }}>{getScholarshipRoundLabel(scholarship)}</strong>
            <span aria-hidden="true" style={{ color: 'var(--text-muted, #64748b)' }}>→</span>
            <span style={{ color: 'var(--text-muted, #64748b)' }}>รอบใหม่</span>
            <strong style={{ color: 'var(--math-green, #077b38)' }}>{formatRoundLabel(academicYear, term)}</strong>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div>
              <label htmlFor="round-year" style={label}>ปีการศึกษา (พ.ศ.) {req}</label>
              <input
                id="round-year"
                type="number"
                className="form-input-light"
                value={academicYear}
                onChange={e => setAcademicYear(e.target.value)}
                min={2500}
                max={2700}
                required
              />
            </div>
            <div>
              <label htmlFor="round-term" style={label}>ภาคการศึกษา {req}</label>
              <select
                id="round-term"
                className="form-input-light"
                value={term}
                onChange={e => setTerm(e.target.value)}
                required
              >
                {ROUND_TERM_OPTIONS.map(option => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="round-start" style={label}>วันเปิดรับสมัคร {req}</label>
              <input id="round-start" type="date" className="form-input-light" value={startDate} onChange={e => setStartDate(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="round-deadline" style={label}>วันปิดรับสมัคร {req}</label>
              <input id="round-deadline" type="date" className="form-input-light" value={deadline} min={startDate || undefined} onChange={e => setDeadline(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="round-slots" style={label}>จำนวนทุนรอบนี้ {req}</label>
              <input id="round-slots" type="number" className="form-input-light" value={totalSlots} min={1} onChange={e => setTotalSlots(e.target.value)} required />
            </div>
          </div>

          {/* สิ่งที่จะเกิดขึ้น */}
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: '0.82rem', color: 'var(--navy-700, #334155)', lineHeight: 1.7 }}>
            <li>ทุนจะเปลี่ยนเป็น <strong>เปิดรับสมัคร</strong> และนักศึกษาสมัครรอบใหม่ได้ แม้เคยสมัครรอบก่อนแล้ว</li>
            <li>ใบสมัครรอบ {getScholarshipRoundLabel(scholarship)} ({currentRoundApps.length} ใบ) <strong>ยังอยู่ครบ</strong> ดูย้อนหลังได้ในตัวกรอง "รอบ"</li>
          </ul>

          {undecided > 0 && (
            <div style={{ padding: '8px 12px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', fontSize: '0.82rem' }}>
              ⚠ รอบปัจจุบันยังมีใบสมัครที่ยังไม่ตัดสิน {undecided} ใบ (รอพิจารณา/รอสัมภาษณ์) เปิดรอบใหม่ได้ ใบเหล่านี้ยังพิจารณาต่อได้ตามปกติ
            </div>
          )}

          {!isSameRound && appsInNewRound > 0 && (
            <div style={{ padding: '8px 12px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', fontSize: '0.82rem' }}>
              ⚠ รอบ {formatRoundLabel(academicYear, term)} เคยมีใบสมัครทุนนี้แล้ว {appsInNewRound} ใบ นักศึกษาที่เคยสมัครรอบนั้นจะสมัครซ้ำไม่ได้ ตรวจสอบปีและเทอมอีกครั้ง
            </div>
          )}

          {error && (
            <div role="alert" style={{ padding: '8px 12px', borderRadius: 8, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.84rem' }}>
              {error}
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ gap: 10 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} disabled={saving}>ยกเลิก</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving || isSameRound}>
            {saving ? 'กำลังบันทึก…' : `เปิดรอบ ${formatRoundLabel(academicYear, term)}`}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};
