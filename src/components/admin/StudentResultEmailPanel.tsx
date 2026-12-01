import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useScholarship } from '../../context/ScholarshipContext';
import {
  studentResultEmailService,
  ResultQueueItem,
  SentResultItem,
  StudentNotifySettings
} from '../../services/studentResultEmailService';
import { formatInterviewDateTime } from '../../utils/interview';

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const h = String(Math.floor(i / 2)).padStart(2, '0');
  const m = i % 2 === 0 ? '00' : '30';
  return `${h}:${m}`;
});

const bangkokNow = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(new Date());
  const get = (type: string) => parts.find(p => p.type === type)?.value || '';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${hour}:${get('minute')}` };
};

const thaiDateTime = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('th-TH', {
        timeZone: 'Asia/Bangkok',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }).format(new Date(iso)) + ' น.'
    : '-';

const card: React.CSSProperties = {
  background: 'var(--surface-card, #ffffff)',
  border: '1px solid var(--border-light, #e2e8f0)',
  borderRadius: 14,
  padding: '18px 20px'
};
const label: React.CSSProperties = { display: 'block', fontSize: '0.84rem', fontWeight: 700, color: 'var(--navy-800, #1e293b)', marginBottom: 6 };
const hint: React.CSSProperties = { fontSize: '0.76rem', color: 'var(--text-muted, #64748b)', marginTop: 4 };

const KIND_META = {
  approved: { text: '✓ อนุมัติทุน', color: '#047857', bg: '#ecfdf5', border: '#a7f3d0' },
  interview: { text: '📅 นัดสัมภาษณ์', color: '#6d28d9', bg: '#f5f3ff', border: '#ddd6fe' }
} as const;

const STATE_TEXT: Record<ResultQueueItem['state'], { text: string; color: string }> = {
  will_send: { text: 'จะส่ง', color: '#047857' },
  skipped: { text: 'ไม่ต้องส่ง (อาจารย์กดข้าม)', color: '#64748b' },
  no_email: { text: '⚠ ไม่มีอีเมลนักศึกษา ส่งไม่ได้', color: '#b45309' },
  past_interview: { text: 'ข้าม: เลยเวลานัดแล้ว', color: '#64748b' }
};

/** ตั้งเวลาส่งอีเมลแจ้งผล (อนุมัติทุน / นัดสัมภาษณ์) ถึงนักศึกษา */
export const StudentResultEmailPanel: React.FC = () => {
  const { showToast } = useScholarship();

  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [settings, setSettings] = useState<StudentNotifySettings | null>(null);
  const [queue, setQueue] = useState<ResultQueueItem[]>([]);
  const [recent, setRecent] = useState<SentResultItem[]>([]);

  const [enabled, setEnabled] = useState(false);
  const [sendTime, setSendTime] = useState('16:00');
  const [notifyApproved, setNotifyApproved] = useState(true);
  const [notifyInterview, setNotifyInterview] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (resetForm: boolean) => {
    const s = await studentResultEmailService.getSettings();
    if (!s) {
      setMissing(true);
      setLoading(false);
      return;
    }
    setMissing(false);
    setSettings(s);
    if (resetForm) {
      setEnabled(s.enabled);
      setSendTime(s.sendTime);
      setNotifyApproved(s.notifyApproved);
      setNotifyInterview(s.notifyInterview);
    }
    const [q, r] = await Promise.all([
      studentResultEmailService.getQueue(s),
      studentResultEmailService.getRecentSent(15)
    ]);
    setQueue(q);
    setRecent(r);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!studentResultEmailService.isAvailable()) {
      setLoading(false);
      return;
    }
    load(true);
  }, [load]);

  useEffect(() => {
    if (!settings?.previewRequestedAt) return;
    const timer = window.setInterval(() => load(false), 30000);
    return () => window.clearInterval(timer);
  }, [settings?.previewRequestedAt, load]);

  const isDirty =
    !!settings &&
    (enabled !== settings.enabled ||
      sendTime !== settings.sendTime ||
      notifyApproved !== settings.notifyApproved ||
      notifyInterview !== settings.notifyInterview);

  const nextSendText = useMemo(() => {
    if (!settings || !settings.enabled) return 'ปิดการส่งอยู่';
    const now = bangkokNow();
    if (settings.lastNotifyDate === now.date) return `พรุ่งนี้ ${settings.sendTime} น.`;
    if (now.time < settings.sendTime) return `วันนี้ ${settings.sendTime} น.`;
    return 'ภายในประมาณ 10 นาที (เลยเวลาที่ตั้งแล้ว)';
  }, [settings]);

  const willSend = queue.filter(item => item.state === 'will_send');
  const others = queue.filter(item => item.state !== 'will_send');

  const handleSave = async () => {
    if (enabled && !notifyApproved && !notifyInterview) {
      showToast('กรุณาเลือกอย่างน้อย 1 ประเภทที่จะแจ้ง', 'warning');
      return;
    }
    setSaving(true);
    const ok = await studentResultEmailService.saveSettings(
      { enabled, sendTime, notifyApproved, notifyInterview },
      settings?.enabled ?? false
    );
    setSaving(false);
    if (ok) {
      showToast('บันทึกการตั้งค่าแจ้งผลนักศึกษาแล้ว', 'success');
      load(true);
    } else {
      showToast('บันทึกไม่สำเร็จ กรุณาลองใหม่', 'error');
    }
  };

  const handlePreview = async () => {
    const ok = await studentResultEmailService.requestPreview();
    if (ok) {
      showToast('ส่งคำขอแล้ว อีเมลตัวอย่างจะถึงอาจารย์ (ผู้รับสรุปรายวัน) ภายในประมาณ 10 นาที', 'success');
      load(false);
    } else {
      showToast('ส่งคำขอไม่สำเร็จ', 'error');
    }
  };

  const handleToggleSkip = async (item: ResultQueueItem) => {
    setBusyId(item.applicationId);
    const ok = item.state === 'skipped'
      ? await studentResultEmailService.unskip(item)
      : await studentResultEmailService.skip(item);
    setBusyId(null);
    if (ok) {
      showToast(item.state === 'skipped' ? `${item.fullName} กลับเข้าคิวส่งแล้ว` : `ไม่ส่งอีเมลถึง ${item.fullName} แล้ว`, 'info');
      load(false);
    } else {
      showToast('ทำรายการไม่สำเร็จ กรุณาลองใหม่', 'error');
    }
  };

  if (!studentResultEmailService.isAvailable() || loading) {
    return loading ? <div style={{ ...card, color: 'var(--text-muted)' }}>กำลังโหลดการแจ้งผลนักศึกษา...</div> : null;
  }

  if (missing) {
    return (
      <div style={{ ...card, borderColor: '#fde68a', background: '#fffbeb' }}>
        <strong>แจ้งผลทางอีเมลถึงนักศึกษา: ยังไม่ได้เปิดใช้</strong>
        <p style={{ margin: '6px 0 0', fontSize: '0.88rem' }}>
          รันไฟล์ <code>supabase/student_result_emails.sql</code> ใน Supabase SQL Editor แล้วรีเฟรชหน้านี้
        </p>
      </div>
    );
  }

  const renderItem = (item: ResultQueueItem) => {
    const kind = KIND_META[item.kind];
    const state = STATE_TEXT[item.state];
    const canToggle = item.state === 'will_send' || item.state === 'skipped';
    return (
      <li
        key={`${item.applicationId}-${item.signature}`}
        style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-light, #e2e8f0)', opacity: item.state === 'will_send' ? 1 : 0.75 }}
      >
        <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '3px 9px', borderRadius: 999, color: kind.color, background: kind.bg, border: `1px solid ${kind.border}`, whiteSpace: 'nowrap' }}>
          {kind.text}{item.isChange ? ' (เปลี่ยนนัด)' : ''}
        </span>
        <div style={{ flex: '1 1 260px', minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
            {item.fullName} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>({item.studentId})</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {item.scholarshipName}
            {item.kind === 'interview' && ` · ${formatInterviewDateTime(item.interviewDate, false) || 'ไม่ระบุเวลา'}${item.interviewLocation ? ` · ${item.interviewLocation}` : ''}`}
          </div>
          <div style={{ fontSize: '0.76rem', color: state.color, marginTop: 2 }}>
            {state.text}{item.state === 'will_send' ? ` → ${item.email}` : ''}
          </div>
        </div>
        {canToggle && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busyId === item.applicationId}
            onClick={() => handleToggleSkip(item)}
            style={{ whiteSpace: 'nowrap' }}
          >
            {item.state === 'skipped' ? 'ส่งให้คนนี้' : 'ไม่ต้องส่ง'}
          </button>
        )}
      </li>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={card}>
        <h3 style={{ margin: '0 0 4px', fontSize: '1.05rem' }}>แจ้งผลทางอีเมลถึงนักศึกษา</h3>
        <p style={{ ...hint, marginTop: 0, marginBottom: 12 }}>
          ส่งอีเมลถึงนักศึกษาที่ <strong>ได้รับอนุมัติทุน</strong> และที่ <strong>ได้รับนัดสัมภาษณ์</strong> (พร้อมวัน เวลา สถานที่)
        </p>

        <div style={{ padding: '10px 14px', borderRadius: 10, background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a', fontSize: '0.84rem', lineHeight: 1.6, marginBottom: 16 }}>
          <strong>ไม่ส่งทันทีที่กด</strong> ระบบรอถึงเวลาที่ตั้ง แล้วดู <strong>สถานะล่าสุด ณ ตอนนั้น</strong> จึงส่ง
          ถ้ากดผลผิด ให้แก้สถานะก่อนถึงเวลา นักศึกษาจะไม่ได้รับอีเมลที่ผิด
          ตรวจรายชื่อได้ในกล่อง "จะส่งรอบถัดไป" ด้านล่าง
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginBottom: 16 }}>
          <input
            type="checkbox"
            checked={enabled}
            onChange={e => setEnabled(e.target.checked)}
            style={{ width: 18, height: 18, accentColor: 'var(--math-green, #077b38)' }}
          />
          <span style={{ fontWeight: 700 }}>เปิดการแจ้งผลถึงนักศึกษา</span>
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 18 }}>
          <div>
            <label htmlFor="student-notify-time" style={label}>เวลาส่ง (เวลาไทย)</label>
            <select
              id="student-notify-time"
              value={sendTime}
              onChange={e => setSendTime(e.target.value)}
              style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1px solid var(--border-light, #cbd5e1)', fontFamily: 'inherit', fontSize: '0.92rem' }}
            >
              {!TIME_OPTIONS.includes(sendTime) && <option value={sendTime}>{sendTime} น.</option>}
              {TIME_OPTIONS.map(t => (
                <option key={t} value={t}>{t} น.</option>
              ))}
            </select>
            <div style={hint}>ส่งวันละ 1 รอบ ช้ากว่าเวลาที่ตั้งได้ไม่เกินประมาณ 10 นาที</div>
          </div>
          <div>
            <span style={label}>แจ้งเรื่องอะไรบ้าง</span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginBottom: 6 }}>
              <input type="checkbox" checked={notifyApproved} onChange={e => setNotifyApproved(e.target.checked)} />
              <span>ได้รับอนุมัติทุน</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input type="checkbox" checked={notifyInterview} onChange={e => setNotifyInterview(e.target.checked)} />
              <span>นัดสัมภาษณ์ (เลื่อนนัดแล้วจะส่งอีเมลแจ้งนัดใหม่ให้เอง)</span>
            </label>
          </div>
        </div>

        {enabled && !settings?.enabled && (
          <div style={{ ...hint, color: '#b45309', marginTop: 12 }}>
            เปิดใช้ครั้งนี้ ระบบจะแจ้งเฉพาะผลที่ตั้งหลังจากกดบันทึก ไม่ส่งย้อนหลังให้ผลเก่าทั้งหมด
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 18, alignItems: 'center' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSave} disabled={saving || !isDirty}>
            {saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handlePreview} disabled={!!settings?.previewRequestedAt}>
            {settings?.previewRequestedAt ? 'รอส่งตัวอย่าง...' : 'ส่งตัวอย่างอีเมลถึงอาจารย์'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => load(false)}>รีเฟรชรายชื่อ</button>
          {isDirty && <span style={{ fontSize: '0.8rem', color: '#b45309' }}>มีการแก้ไขที่ยังไม่ได้บันทึก</span>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginTop: 16 }}>
          <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--surface-ground, #f8fafc)' }}>
            <div style={hint}>ส่งรอบถัดไป</div>
            <div style={{ fontWeight: 700, marginTop: 2, color: settings?.enabled ? 'var(--navy-900)' : '#64748b' }}>{nextSendText}</div>
          </div>
          <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--surface-ground, #f8fafc)' }}>
            <div style={hint}>ทำงานล่าสุด {thaiDateTime(settings?.lastNotifyAt || null)}</div>
            <div style={{ fontSize: '0.84rem', marginTop: 2 }}>{settings?.lastStatus || 'ยังไม่มีประวัติ'}</div>
          </div>
        </div>
      </div>

      <div style={card}>
        <h3 style={{ margin: '0 0 4px', fontSize: '1rem' }}>จะส่งรอบถัดไป ({willSend.length} คน)</h3>
        <p style={{ ...hint, marginTop: 0, marginBottom: 12 }}>
          รายชื่อนี้คำนวณจากสถานะตอนนี้ ถ้าเปลี่ยนผลก่อนเวลาส่ง รายชื่อจะเปลี่ยนตาม · กด "ไม่ต้องส่ง" เพื่อข้ามบางคน
        </p>
        {willSend.length === 0 ? (
          <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>ยังไม่มีผลใหม่ที่ต้องแจ้ง</div>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {willSend.map(renderItem)}
          </ul>
        )}

        {others.length > 0 && (
          <>
            <h4 style={{ margin: '16px 0 8px', fontSize: '0.9rem', color: 'var(--navy-800)' }}>ไม่ได้ส่ง ({others.length} คน)</h4>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {others.map(renderItem)}
            </ul>
          </>
        )}
      </div>

      <div style={card}>
        <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>แจ้งผลไปแล้วล่าสุด</h3>
        {recent.length === 0 ? (
          <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>ยังไม่เคยส่ง</div>
        ) : (
          <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.86rem' }}>
            {recent.map(item => (
              <li key={item.id}>
                {thaiDateTime(item.createdAt)} · <strong>{item.fullName}</strong> — {KIND_META[item.kind].text} · {item.scholarshipName}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};
