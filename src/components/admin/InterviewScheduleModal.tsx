import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Application } from '../../types/application';
import { InterviewDetails, parseInterviewDateTime } from '../../utils/interview';

const LAST_LOCATION_KEY = 'KMUTNB_ADMIN_LAST_INTERVIEW_LOCATION';

const readLastLocation = () => {
  try {
    return localStorage.getItem(LAST_LOCATION_KEY) || '';
  } catch {
    return '';
  }
};

const todayLocal = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

interface InterviewScheduleModalProps {
  /** ใบสมัครที่จะนัด: 1 ใบ = นัดรายคน, หลายใบ = นัดพร้อมกันด้วยวัน เวลา สถานที่เดียวกัน, ว่าง = ปิด */
  apps: Application[];
  onClose: () => void;
  onSave: (apps: Application[], details: InterviewDetails) => void;
}

/** หน้าต่างนัดสัมภาษณ์: วันที่ เวลา สถานที่ และหมายเหตุถึงนักศึกษา (รายคนหรือหลายคนพร้อมกัน) */
export const InterviewScheduleModal: React.FC<InterviewScheduleModalProps> = ({ apps, onClose, onSave }) => {
  const app = apps.length > 0 ? apps[0] : null;
  const isBulk = apps.length > 1;
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!app) return;
    // นัดหลายคน: ใช้ค่าเดิมเฉพาะเมื่อทุกใบมีนัดเดียวกันอยู่แล้ว
    const sameAsFirst = apps.every(a =>
      a.status === 'interview' &&
      a.interviewDate === app.interviewDate &&
      (a.interviewLocation || '') === (app.interviewLocation || '')
    );
    const useExisting = app.status === 'interview' && (!isBulk || sameAsFirst);
    const existing = useExisting ? parseInterviewDateTime(app.interviewDate) : null;
    setDate(existing?.date || '');
    setTime(existing?.time || '');
    setLocation((useExisting && app.interviewLocation) || readLastLocation());
    setNote((useExisting && app.interviewNote) || '');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apps]);

  useEffect(() => {
    if (!app) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [app, onClose]);

  if (!app) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !time || !location.trim()) {
      setError('กรุณากรอกวันที่ เวลา และสถานที่สัมภาษณ์ให้ครบ');
      return;
    }
    try {
      localStorage.setItem(LAST_LOCATION_KEY, location.trim());
    } catch {
      /* ไม่จำสถานที่ก็ได้ */
    }
    onSave(apps, { date, time, location: location.trim(), note: note.trim() });
  };

  const label: React.CSSProperties = { display: 'block', fontSize: '0.84rem', fontWeight: 700, color: 'var(--navy-800, #1e293b)', marginBottom: 6 };

  return createPortal(
    <div
      className="modal-backdrop open"
      style={{ zIndex: 2600 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="interview-modal-title"
        onSubmit={handleSubmit}
        style={{ maxWidth: 560, width: 'min(100%, 560px)' }}
      >
        <div className="modal-header">
          <div>
            <h3 id="interview-modal-title" style={{ margin: 0 }}>
              📅 {isBulk ? `นัดสัมภาษณ์ ${apps.length} คนพร้อมกัน` : 'นัดสัมภาษณ์'}
            </h3>
            {isBulk ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted, #64748b)', marginTop: 4 }}>
                ทุกคนจะได้วัน เวลา และสถานที่เดียวกัน
              </div>
            ) : (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted, #64748b)', marginTop: 4 }}>
                {app.fullName} · {app.studentId} · {app.scholarshipName}
              </div>
            )}
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="ปิดหน้าต่าง">&times;</button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {isBulk && (
            <div style={{ border: '1px solid #ddd6fe', background: '#f5f3ff', borderRadius: 10, padding: '8px 12px', maxHeight: 150, overflowY: 'auto' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#5b21b6', marginBottom: 4 }}>
                นักศึกษาที่จะนัด ({apps.length} คน)
              </div>
              <ol style={{ margin: 0, paddingLeft: 20, fontSize: '0.8rem', color: '#334155', lineHeight: 1.6 }}>
                {apps.map(a => (
                  <li key={a.trackingId}>
                    {a.fullName} <span style={{ color: '#64748b' }}>· {a.studentId} · {a.scholarshipName}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <div>
              <label htmlFor="interview-date" style={label}>วันที่ <span style={{ color: '#dc2626' }}>*</span></label>
              <input
                id="interview-date"
                type="date"
                className="form-input-light"
                value={date}
                min={todayLocal()}
                onChange={e => setDate(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="interview-time" style={label}>เวลา <span style={{ color: '#dc2626' }}>*</span></label>
              <input
                id="interview-time"
                type="time"
                className="form-input-light"
                value={time}
                onChange={e => setTime(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="interview-location" style={label}>สถานที่ <span style={{ color: '#dc2626' }}>*</span></label>
            <input
              id="interview-location"
              type="text"
              className="form-input-light"
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="เช่น ห้องประชุมภาควิชาคณิตศาสตร์ ชั้น 7 อาคาร 78"
              maxLength={200}
              required
            />
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted, #64748b)', marginTop: 4 }}>
              ระบบจำสถานที่ล่าสุดไว้ให้ ครั้งหน้าไม่ต้องพิมพ์ใหม่
            </div>
          </div>

          <div>
            <label htmlFor="interview-note" style={label}>หมายเหตุถึงนักศึกษา</label>
            <textarea
              id="interview-note"
              className="form-input-light"
              rows={3}
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="เช่น กรุณานำบัตรนักศึกษาและเอกสารตัวจริงมาด้วย / ลิงก์ Zoom (ถ้าสัมภาษณ์ออนไลน์)"
              maxLength={500}
              style={{ resize: 'vertical' }}
            />
          </div>

          {error && (
            <div role="alert" style={{ padding: '8px 12px', borderRadius: 8, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.84rem' }}>
              {error}
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ gap: 10 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>ยกเลิก</button>
          <button type="submit" className="btn btn-primary btn-sm">
            {isBulk ? `บันทึกนัด ${apps.length} คน` : 'บันทึกนัดสัมภาษณ์'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};
