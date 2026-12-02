/**
 * อีเมลสรุปผู้สมัครทุนรายวัน + แจ้งผลถึงนักศึกษา — Google Apps Script
 * ระบบทุนการศึกษา ภาควิชาคณิตศาสตร์ มจพ.
 *
 * วิธีใช้ (ดูรายละเอียดใน apps-script/README.md)
 * 1. วางโค้ดนี้ทั้งไฟล์ในไฟล์ "รหัส.gs" ของ Apps Script
 * 2. ตั้ง Script Properties: SUPABASE_URL, SUPABASE_KEY
 * 3. เลือกฟังก์ชัน testConnection แล้วกด "เรียกใช้" (ครั้งแรก Google จะขอสิทธิ์)
 * 4. เลือกฟังก์ชัน setupTrigger แล้วกด "เรียกใช้" ครั้งเดียว
 *
 * เวลาส่ง ผู้รับ และการเปิด/ปิด ตั้งได้จากหน้าเว็บ (แท็บ "แจ้งเตือนอีเมล")
 * แจ้งผลถึงนักศึกษา (อนุมัติทุน / นัดสัมภาษณ์) ต้องรัน supabase/student_result_emails.sql ก่อน
 * สคริปต์ตรวจทุก 10 นาที จึงส่งช้ากว่าเวลาที่ตั้งได้ไม่เกินประมาณ 10 นาที
 */

const SCRIPT_VERSION = '2026-12-02';
const TZ = 'Asia/Bangkok';
const SENDER_NAME = 'ระบบทุนการศึกษา ภาควิชาคณิตศาสตร์ มจพ.';
const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/* ========================= ฟังก์ชันที่กดเรียกใช้เอง ========================= */

/** ตั้งให้ระบบตรวจทุก 10 นาที (รันครั้งเดียว รันซ้ำได้ไม่ซ้อนกัน) */
function setupTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'checkAndSend')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkAndSend').timeBased().everyMinutes(10).create();
  Logger.log('ตั้งเวลาเรียบร้อย: ระบบจะตรวจทุก 10 นาที');
}

/** หยุดการทำงานอัตโนมัติทั้งหมด */
function removeTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'checkAndSend')
    .forEach(t => ScriptApp.deleteTrigger(t));
  Logger.log('ยกเลิกการทำงานอัตโนมัติแล้ว');
}

/** ทดสอบการเชื่อมต่อ Supabase และขอสิทธิ์ครั้งแรก (ไม่ส่งอีเมล) */
function testConnection() {
  const settings = getSettings_();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const apps = fetchApplications_(since, new Date());
  Logger.log('เชื่อมต่อ Supabase สำเร็จ (สคริปต์เวอร์ชัน ' + SCRIPT_VERSION + ')');
  Logger.log('เปิดใช้งาน: ' + settings.enabled + ' | เวลาส่ง: ' + settings.send_time + ' | ผู้รับ: ' + (settings.recipients || []).join(', '));
  Logger.log('ผู้สมัครใน 24 ชม. ที่ผ่านมา: ' + apps.length + ' ใบสมัคร');
  if (settings.student_notify_time !== undefined) {
    Logger.log('แจ้งผลนักศึกษา: ' + settings.student_notify_enabled + ' | เวลาส่ง: ' + settings.student_notify_time +
      ' | อีเมลทดสอบ: ' + (settings.student_test_email || '(ยังไม่ได้ใส่ ใช้ผู้รับสรุปรายวัน)'));
    if (settings.student_script_version === undefined) {
      Logger.log('ยังไม่ได้รัน supabase/student_result_emails_test.sql (ช่องอีเมลทดสอบยังไม่ทำงาน)');
    } else {
      updateSettings_({ student_script_version: SCRIPT_VERSION });
    }
  } else {
    Logger.log('ยังไม่ได้รัน supabase/student_result_emails.sql (ส่วนแจ้งผลนักศึกษายังไม่ทำงาน)');
  }
  Logger.log('โควตาอีเมลคงเหลือวันนี้: ' + MailApp.getRemainingDailyQuota());
}

/* ========================= ทำงานอัตโนมัติทุก 10 นาที ========================= */

function checkAndSend() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const now = new Date();
    const settings = getSettings_();

    // 1) ปุ่ม "ส่งอีเมลทดสอบ" จากหน้าเว็บ
    if (settings.test_requested_at) {
      sendTest_(settings, now);
    }

    // 2) รอบประจำวัน
    const today = Utilities.formatDate(now, TZ, 'yyyy-MM-dd');
    const nowHHmm = Utilities.formatDate(now, TZ, 'HH:mm');
    const due = settings.enabled && settings.last_digest_date !== today && nowHHmm >= settings.send_time;

    if (due) {
      sendDaily_(settings, now, today);
    } else {
      updateSettings_({ last_run_at: now.toISOString() });
    }

    // 3) แจ้งผลถึงนักศึกษา (มีเมื่อรัน student_result_emails.sql แล้ว)
    if (settings.student_notify_time !== undefined) {
      // บอกหน้าเว็บว่า Apps Script เป็นเวอร์ชันที่รองรับการแจ้งผลนักศึกษาแล้ว
      if (settings.student_script_version !== undefined && settings.student_script_version !== SCRIPT_VERSION) {
        updateSettings_({ student_script_version: SCRIPT_VERSION });
      }
      if (settings.student_preview_requested_at) {
        sendStudentPreview_(settings, now);
      }
      if (settings.student_test_run_requested_at) {
        sendStudentTestRun_(settings, now);
      }
      const studentDue = settings.student_notify_enabled &&
        settings.student_last_notify_date !== today &&
        nowHHmm >= settings.student_notify_time;
      if (studentDue) {
        sendStudentResults_(settings, now, today);
      }
    }
  } finally {
    lock.releaseLock();
  }
}

/* ========================= การส่ง ========================= */

function sendDaily_(settings, now, today) {
  const since = settings.last_window_end
    ? new Date(settings.last_window_end)
    : new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const apps = fetchApplications_(since, now);
  const recipients = cleanRecipients_(settings.recipients);

  let sent = false;
  let status;
  if (apps.length === 0) {
    status = 'ไม่มีผู้สมัครใหม่ จึงไม่ได้ส่งอีเมล';
  } else if (recipients.length === 0) {
    status = 'มีผู้สมัคร ' + apps.length + ' ใบ แต่ยังไม่ได้ตั้งอีเมลผู้รับ';
  } else {
    const mail = buildEmail_(apps, since, now, false);
    MailApp.sendEmail({ to: recipients.join(','), subject: mail.subject, htmlBody: mail.html, body: mail.text, name: SENDER_NAME });
    sent = true;
    status = 'ส่งสรุป ' + apps.length + ' ใบสมัคร ถึง ' + recipients.length + ' คน';
  }

  // ถ้าไม่มีผู้รับ ยังไม่ขยับช่วงเวลา เพื่อให้ใบสมัครเหล่านี้ไปอยู่ในอีเมลรอบถัดไป
  const patch = {
    last_digest_date: today,
    last_run_at: now.toISOString(),
    last_status: status,
    last_sent_count: apps.length
  };
  if (sent || apps.length === 0) patch.last_window_end = now.toISOString();
  if (sent) patch.last_sent_at = now.toISOString();
  updateSettings_(patch);
  insertLog_('daily', sent, apps.length, sent ? recipients.length : 0, status);
}

function sendTest_(settings, now) {
  const recipients = cleanRecipients_(settings.recipients);
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  let status;
  let sent = false;
  let count = 0;

  if (recipients.length === 0) {
    status = 'ทดสอบไม่สำเร็จ: ยังไม่ได้ตั้งอีเมลผู้รับ';
  } else {
    const apps = fetchApplications_(since, now);
    count = apps.length;
    const mail = buildEmail_(apps, since, now, true);
    MailApp.sendEmail({ to: recipients.join(','), subject: mail.subject, htmlBody: mail.html, body: mail.text, name: SENDER_NAME });
    sent = true;
    status = 'ส่งอีเมลทดสอบถึง ' + recipients.length + ' คนแล้ว';
  }

  updateSettings_({ test_requested_at: null, last_status: status, last_run_at: now.toISOString() });
  insertLog_('test', sent, count, sent ? recipients.length : 0, status);
}

/* ========================= สร้างเนื้อหาอีเมล ========================= */

function buildEmail_(apps, since, until, isTest) {
  const prefix = isTest ? '[ทดสอบ] ' : '';
  const periodText = thaiDateTime_(since) + ' – ' + thaiDateTime_(until);
  const subject = apps.length > 0
    ? prefix + '[ระบบทุน] ผู้สมัครใหม่ ' + apps.length + ' ใบสมัคร (' + thaiDate_(until) + ')'
    : prefix + '[ระบบทุน] ไม่มีผู้สมัครใหม่ (' + thaiDate_(until) + ')';

  const items = apps.map(row => {
    const fd = row.form_data || {};
    const st = row.student;
    return {
      name: st ? st.first_name + ' ' + st.last_name : String(fd.fullName || 'ไม่ระบุชื่อ'),
      studentId: (st && st.student_code) || String(fd.studentId || '-'),
      year: st && st.year ? 'ปี ' + st.year : String(fd.year || ''),
      scholarship: cleanScholarshipName_((row.program && row.program.name) || String(fd.scholarshipName || 'ไม่ระบุทุน')),
      time: Utilities.formatDate(new Date(row.created_at), TZ, 'HH:mm')
    };
  });

  const perScholarship = {};
  items.forEach(i => { perScholarship[i.scholarship] = (perScholarship[i.scholarship] || 0) + 1; });
  const summaryHtml = Object.keys(perScholarship)
    .sort((a, b) => perScholarship[b] - perScholarship[a])
    .map(name => '<li>' + esc_(name) + ': <strong>' + perScholarship[name] + '</strong> คน</li>')
    .join('');

  const rowsHtml = items.map((i, idx) =>
    '<tr>' +
      '<td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b">' + (idx + 1) + '</td>' +
      '<td style="padding:8px;border-bottom:1px solid #e2e8f0"><strong>' + esc_(i.name) + '</strong><br>' +
        '<span style="color:#64748b;font-size:12px">' + esc_(i.studentId) + ' ' + esc_(i.year) + '</span></td>' +
      '<td style="padding:8px;border-bottom:1px solid #e2e8f0">' + esc_(i.scholarship) + '</td>' +
      '<td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;white-space:nowrap">' + i.time + ' น.</td>' +
    '</tr>'
  ).join('');

  const siteUrl = PropertiesService.getScriptProperties().getProperty('SITE_URL') || '';
  const button = /^https?:\/\//.test(siteUrl)
    ? '<p style="margin:20px 0"><a href="' + esc_(siteUrl) + '" style="background:#077b38;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">เปิดหน้าจัดการใบสมัคร</a></p>'
    : '';

  const testNote = isTest
    ? '<p style="background:#fffbeb;border:1px solid #fde68a;padding:8px 12px;border-radius:8px">นี่คืออีเมลทดสอบจากปุ่ม "ส่งอีเมลทดสอบ" แสดงผู้สมัครใน 24 ชั่วโมงที่ผ่านมา</p>'
    : '';

  const body = apps.length === 0
    ? '<p>ไม่มีผู้สมัครใหม่ในช่วง ' + esc_(periodText) + '</p>'
    : '<p style="margin-top:0;color:#64748b">ช่วงเวลา ' + esc_(periodText) + '</p>' +
      '<p style="margin-bottom:4px"><strong>แยกตามทุน</strong></p><ul style="margin-top:0">' + summaryHtml + '</ul>' +
      '<table style="border-collapse:collapse;width:100%;font-size:14px">' +
        '<thead><tr style="background:#f1f5f9;text-align:left"><th style="padding:8px">#</th><th style="padding:8px">ผู้สมัคร</th><th style="padding:8px">ทุนที่สมัคร</th><th style="padding:8px">เวลา</th></tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody></table>';

  const html =
    '<div style="font-family:Tahoma,Arial,sans-serif;max-width:680px;color:#0f172a">' +
      testNote +
      '<h2 style="color:#077b38;margin-bottom:4px">' + (apps.length > 0 ? 'มีผู้สมัครทุนใหม่ ' + apps.length + ' ใบสมัคร' : 'ไม่มีผู้สมัครทุนใหม่') + '</h2>' +
      body + button +
      '<p style="color:#94a3b8;font-size:12px">อีเมลนี้ส่งอัตโนมัติจากระบบทุนการศึกษา ภาควิชาคณิตศาสตร์ มจพ. ตั้งเวลาและผู้รับได้ที่หน้าแอดมิน แท็บ "แจ้งเตือนอีเมล"</p>' +
    '</div>';

  const text = (apps.length > 0 ? 'มีผู้สมัครทุนใหม่ ' + apps.length + ' ใบสมัคร' : 'ไม่มีผู้สมัครทุนใหม่') + ' (' + periodText + ')\n\n' +
    items.map((i, idx) => (idx + 1) + '. ' + i.name + ' (' + i.studentId + ') - ' + i.scholarship + ' เวลา ' + i.time + ' น.').join('\n') +
    (siteUrl ? '\n\nเปิดหน้าจัดการใบสมัคร: ' + siteUrl : '');

  return { subject: subject, html: html, text: text };
}

/* ========================= Supabase ========================= */

function supabase_(method, path, payload, prefer) {
  const props = PropertiesService.getScriptProperties();
  const url = (props.getProperty('SUPABASE_URL') || '').replace(/\/+$/, '');
  const key = props.getProperty('SUPABASE_KEY') || '';
  if (!/^https:\/\//.test(url) || !key) {
    throw new Error('ยังไม่ได้ตั้ง SUPABASE_URL หรือ SUPABASE_KEY ใน Script Properties');
  }
  const options = {
    method: method,
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      Prefer: prefer || 'return=minimal'
    },
    contentType: 'application/json',
    muteHttpExceptions: true
  };
  if (payload !== undefined) options.payload = JSON.stringify(payload);

  const res = UrlFetchApp.fetch(url + '/rest/v1/' + path, options);
  const code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('Supabase ตอบกลับ ' + code + ': ' + res.getContentText().slice(0, 300));
  }
  const text = res.getContentText();
  return text ? JSON.parse(text) : null;
}

function getSettings_() {
  const rows = supabase_('get', 'email_digest_settings?id=eq.1&select=*');
  if (!rows || rows.length === 0) {
    throw new Error('ไม่พบตาราง email_digest_settings กรุณารันไฟล์ supabase/email_digest_settings.sql ก่อน');
  }
  const s = rows[0];
  s.send_time = /^\d{2}:\d{2}$/.test(s.send_time || '') ? s.send_time : '18:00';
  if (s.student_notify_time !== undefined) {
    s.student_notify_time = /^\d{2}:\d{2}$/.test(s.student_notify_time || '') ? s.student_notify_time : '16:00';
  }
  return s;
}

function updateSettings_(patch) {
  patch.updated_at = new Date().toISOString();
  supabase_('patch', 'email_digest_settings?id=eq.1', patch);
}

function insertLog_(kind, sent, appCount, recipientCount, message) {
  try {
    supabase_('post', 'email_digest_logs', {
      kind: kind, sent: sent, application_count: appCount, recipient_count: recipientCount, message: message
    });
  } catch (err) {
    Logger.log('บันทึกประวัติไม่สำเร็จ: ' + err.message);
  }
}

function fetchApplications_(since, until) {
  const query = 'scholarship_applications' +
    '?select=id,created_at,form_data,program:scholarship_programs(name),student:students(student_code,first_name,last_name,year)' +
    '&created_at=gt.' + encodeURIComponent(since.toISOString()) +
    '&created_at=lte.' + encodeURIComponent(until.toISOString()) +
    '&order=created_at.asc';
  return supabase_('get', query) || [];
}

/* ========================= แจ้งผลถึงนักศึกษา (อนุมัติทุน / นัดสัมภาษณ์) ========================= */
/*
 * ทำงานวันละรอบตามเวลา student_notify_time ที่ตั้งในหน้าเว็บ
 * อ่าน "สถานะล่าสุด" ตอนถึงเวลา จึงไม่ส่งผลที่อาจารย์กดผิดแล้วแก้ทันก่อนเวลา
 * ใบที่ส่งแล้วจะบันทึกไว้ในตาราง student_result_emails จึงไม่ส่งซ้ำ
 * ถ้าเลื่อนวัน/เวลา/สถานที่สัมภาษณ์ ระบบจะส่งอีเมลแจ้งนัดใหม่ให้เอง
 */

/** ลายเซ็นของผลที่แจ้ง ต้องตรงกับ src/services/studentResultEmailService.ts */
function resultSignature_(kind, fd) {
  if (kind === 'approved') return 'approved';
  return 'interview|' + String(fd.interviewDate || '') + '|' + String(fd.interviewLocation || '').trim();
}

function resultKindOf_(row) {
  if (row.status === 'approved') return 'approved';
  if (row.status === 'interview_scheduled') return 'interview';
  return null;
}

function fetchResultCandidates_(since) {
  const query = 'scholarship_applications' +
    '?select=id,status,updated_at,form_data,program:scholarship_programs(name),student:students(student_code,first_name,last_name,email)' +
    '&status=in.(approved,interview_scheduled)' +
    '&updated_at=gte.' + encodeURIComponent(since.toISOString()) +
    '&order=updated_at.asc';
  return supabase_('get', query) || [];
}

/** คืนค่า { application_id: [signature, ...] } ของใบที่ส่งแล้วหรือกดข้ามไว้ */
function fetchHandledSignatures_(appIds) {
  const map = {};
  for (let i = 0; i < appIds.length; i += 80) {
    const chunk = appIds.slice(i, i + 80);
    const rows = supabase_('get', 'student_result_emails?select=application_id,signature,kind,skipped' +
      '&application_id=in.(' + chunk.join(',') + ')') || [];
    rows.forEach(r => {
      (map[r.application_id] = map[r.application_id] || []).push(r);
    });
  }
  return map;
}

function recordResultEmail_(row, kind, signature, skipped) {
  const fd = row.form_data || {};
  supabase_('post', 'student_result_emails?on_conflict=application_id,signature', {
    application_id: row.id,
    tracking_id: String(fd.trackingId || ''),
    kind: kind,
    signature: signature,
    skipped: !!skipped
  }, 'return=minimal,resolution=ignore-duplicates');
}

function studentInfo_(row) {
  const fd = row.form_data || {};
  const st = row.student;
  return {
    name: st ? (st.first_name + ' ' + st.last_name) : String(fd.fullName || 'นักศึกษา'),
    studentId: (st && st.student_code) || String(fd.studentId || ''),
    email: String((st && st.email) || fd.email || '').trim(),
    scholarship: cleanScholarshipName_((row.program && row.program.name) || String(fd.scholarshipName || 'ทุนการศึกษา')),
    trackingId: String(fd.trackingId || '')
  };
}

/** แปลง "2026-12-10T13:15" เป็น Date (เวลาไทย) */
function parseInterviewAt_(value) {
  const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) return null;
  return Utilities.parseDate(m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5], TZ, 'yyyy-MM-dd HH:mm');
}

function thaiInterviewText_(value) {
  const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) return 'ยังไม่ระบุวันเวลา';
  const days = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const wd = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return 'วัน' + days[wd] + 'ที่ ' + Number(m[3]) + ' ' + THAI_MONTHS[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543) +
    ' เวลา ' + m[4] + ':' + m[5] + ' น.';
}

function buildStudentEmail_(kind, info, fd, isChange, isPreview) {
  const prefix = isPreview ? '[ตัวอย่าง] ' : '';
  const siteUrl = PropertiesService.getScriptProperties().getProperty('SITE_URL') || '';
  const button = /^https?:\/\//.test(siteUrl)
    ? '<p style="margin:20px 0"><a href="' + esc_(siteUrl) + '" style="background:#077b38;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">ดูสถานะใน "ใบสมัครของฉัน"</a></p>'
    : '';
  const previewNote = isPreview
    ? '<p style="background:#fffbeb;border:1px solid #fde68a;padding:8px 12px;border-radius:8px">นี่คือตัวอย่างอีเมลที่นักศึกษาจะได้รับ ส่งถึงอาจารย์เท่านั้น</p>'
    : '';
  const footer = '<p style="color:#94a3b8;font-size:12px">อีเมลนี้ส่งอัตโนมัติจากระบบทุนการศึกษา ภาควิชาคณิตศาสตร์ มจพ. กรุณาอย่าตอบกลับอีเมลนี้ หากมีข้อสงสัยติดต่อสำนักงานภาควิชา</p>';
  const tracking = info.trackingId ? '<p style="color:#64748b;font-size:13px">รหัสติดตามใบสมัคร: <strong>' + esc_(info.trackingId) + '</strong></p>' : '';

  let subject;
  let inner;
  let text;
  if (kind === 'approved') {
    subject = prefix + '[ระบบทุน] ยินดีด้วย คุณได้รับอนุมัติ' + info.scholarship;
    inner =
      '<h2 style="color:#077b38;margin-bottom:4px">ยินดีด้วย คุณได้รับอนุมัติทุน</h2>' +
      '<p>เรียน ' + esc_(info.name) + '</p>' +
      '<p>ภาควิชาคณิตศาสตร์ขอแจ้งว่าคุณ<strong>ได้รับอนุมัติ' + esc_(info.scholarship) + '</strong></p>' +
      '<p>กรุณาติดตามประกาศและขั้นตอนการรับทุนจากภาควิชา และตรวจสอบรายละเอียดได้ที่หน้า "ใบสมัครของฉัน"</p>';
    text = 'เรียน ' + info.name + '\n\nภาควิชาคณิตศาสตร์ขอแจ้งว่าคุณได้รับอนุมัติ' + info.scholarship +
      '\nกรุณาติดตามประกาศและขั้นตอนการรับทุนจากภาควิชา';
  } else {
    const when = thaiInterviewText_(fd.interviewDate);
    const where = String(fd.interviewLocation || 'ภาควิชาคณิตศาสตร์');
    const note = String(fd.interviewNote || '').trim();
    subject = prefix + '[ระบบทุน] ' + (isChange ? 'เปลี่ยนแปลงนัดสัมภาษณ์ ' : 'นัดสัมภาษณ์ ') + info.scholarship;
    inner =
      '<h2 style="color:#6d28d9;margin-bottom:4px">' + (isChange ? 'แจ้งเปลี่ยนแปลงนัดสัมภาษณ์' : 'คุณได้รับนัดสัมภาษณ์') + '</h2>' +
      '<p>เรียน ' + esc_(info.name) + '</p>' +
      '<p>ใบสมัคร<strong>' + esc_(info.scholarship) + '</strong> ผ่านการพิจารณาเบื้องต้น ' +
        (isChange ? 'นัดสัมภาษณ์ของคุณ<strong>มีการเปลี่ยนแปลง</strong> โปรดใช้นัดล่าสุดนี้' : 'ขอเชิญเข้ารับการสัมภาษณ์') + '</p>' +
      '<table style="border-collapse:collapse;font-size:15px;margin:8px 0">' +
        '<tr><td style="padding:6px 12px 6px 0;color:#64748b">วันเวลา</td><td style="padding:6px 0"><strong>' + esc_(when) + '</strong></td></tr>' +
        '<tr><td style="padding:6px 12px 6px 0;color:#64748b">สถานที่</td><td style="padding:6px 0"><strong>' + esc_(where) + '</strong></td></tr>' +
        (note ? '<tr><td style="padding:6px 12px 6px 0;color:#64748b;vertical-align:top">หมายเหตุ</td><td style="padding:6px 0">' + esc_(note) + '</td></tr>' : '') +
      '</table>' +
      '<p>กรุณามาถึงก่อนเวลานัด 15 นาที และนำบัตรนักศึกษามาด้วย</p>';
    text = 'เรียน ' + info.name + '\n\n' + (isChange ? 'แจ้งเปลี่ยนแปลงนัดสัมภาษณ์ ' : 'นัดสัมภาษณ์ ') + info.scholarship +
      '\nวันเวลา: ' + when + '\nสถานที่: ' + where + (note ? '\nหมายเหตุ: ' + note : '') +
      '\n\nกรุณามาถึงก่อนเวลานัด 15 นาที และนำบัตรนักศึกษามาด้วย';
  }

  const html =
    '<div style="font-family:Tahoma,Arial,sans-serif;max-width:640px;color:#0f172a">' +
      previewNote + inner + tracking + button + footer +
    '</div>';
  if (siteUrl) text += '\n\nตรวจสอบสถานะ: ' + siteUrl;
  if (info.trackingId) text += '\nรหัสติดตามใบสมัคร: ' + info.trackingId;
  return { subject: subject, html: html, text: text };
}

/** รวบรวมรายชื่อที่ต้องแจ้งผลรอบนี้ (ใช้ทั้งรอบจริงและการทดลองส่ง) */
function collectStudentQueue_(settings, now) {
  const since = settings.student_notify_since
    ? new Date(settings.student_notify_since)
    : new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const rows = fetchResultCandidates_(since).filter(row => {
    const kind = resultKindOf_(row);
    return (kind === 'approved' && settings.student_notify_approved) ||
      (kind === 'interview' && settings.student_notify_interview);
  });
  const handled = rows.length ? fetchHandledSignatures_(rows.map(r => r.id)) : {};

  const queue = [];
  rows.forEach(row => {
    const kind = resultKindOf_(row);
    const fd = row.form_data || {};
    const signature = resultSignature_(kind, fd);
    const done = handled[row.id] || [];
    if (done.some(d => d.signature === signature)) return; // ส่งแล้ว หรืออาจารย์กด "ไม่ต้องส่ง"

    const info = studentInfo_(row);
    let state = 'will_send';
    if (kind === 'interview') {
      const at = parseInterviewAt_(fd.interviewDate);
      if (at && at.getTime() < now.getTime()) state = 'past_interview';
    }
    if (state === 'will_send' && !isValidEmail_(info.email)) state = 'no_email';

    queue.push({
      row: row,
      kind: kind,
      fd: fd,
      signature: signature,
      info: info,
      state: state,
      isChange: kind === 'interview' && done.some(d => d.kind === 'interview' && !d.skipped)
    });
  });
  return { total: rows.length, queue: queue };
}

function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function sendStudentResults_(settings, now, today) {
  const collected = collectStudentQueue_(settings, now);
  let sent = 0;
  let failed = 0;
  let quotaLeftover = 0;
  const noEmail = collected.queue.filter(q => q.state === 'no_email').map(q => q.info.name);
  const pastInterview = collected.queue.filter(q => q.state === 'past_interview').length;

  collected.queue.filter(q => q.state === 'will_send').forEach(item => {
    if (MailApp.getRemainingDailyQuota() < 1) { quotaLeftover++; return; }
    try {
      const mail = buildStudentEmail_(item.kind, item.info, item.fd, item.isChange, false);
      MailApp.sendEmail({ to: item.info.email, subject: mail.subject, htmlBody: mail.html, body: mail.text, name: SENDER_NAME });
      recordResultEmail_(item.row, item.kind, item.signature, false);
      sent++;
    } catch (err) {
      failed++;
      Logger.log('ส่งถึง ' + item.info.email + ' ไม่สำเร็จ: ' + err.message);
    }
  });

  const parts = [];
  parts.push(sent > 0 ? 'แจ้งผลนักศึกษา ' + sent + ' คน' : 'ไม่มีผลใหม่ที่ต้องแจ้ง');
  if (noEmail.length) parts.push('ไม่มีอีเมล ' + noEmail.length + ' คน (' + noEmail.slice(0, 5).join(', ') + (noEmail.length > 5 ? ' ...' : '') + ')');
  if (pastInterview) parts.push('ข้ามนัดที่เลยเวลาแล้ว ' + pastInterview + ' คน');
  if (quotaLeftover) parts.push('โควตาอีเมลวันนี้หมด ค้างไว้ส่งพรุ่งนี้ ' + quotaLeftover + ' คน');
  if (failed) parts.push('ส่งไม่สำเร็จ ' + failed + ' คน');
  const status = parts.join(' · ');

  updateSettings_({
    student_last_notify_date: today,
    student_last_notify_at: now.toISOString(),
    student_last_notify_status: status,
    last_run_at: now.toISOString()
  });
  insertLog_('student', sent > 0, collected.total, sent, status);
}

/** อีเมลปลายทางของการทดสอบ: ช่อง "อีเมลสำหรับทดสอบ" ถ้าไม่ได้ใส่ ใช้ผู้รับของสรุปรายวัน */
function studentTestRecipients_(settings) {
  const testEmail = String(settings.student_test_email || '').trim();
  if (isValidEmail_(testEmail)) return [testEmail];
  return cleanRecipients_(settings.recipients);
}

/** ปุ่ม "ส่งตัวอย่างอีเมล" ส่งอีเมลตัวอย่างทั้ง 2 แบบ (ข้อมูลสมมติ) ไปที่อีเมลทดสอบ */
function sendStudentPreview_(settings, now) {
  const recipients = studentTestRecipients_(settings);
  let status;
  let sent = false;
  if (recipients.length === 0) {
    status = 'ส่งตัวอย่างไม่สำเร็จ: ยังไม่ได้ใส่อีเมลสำหรับทดสอบ';
  } else {
    const info = { name: 'นายตัวอย่าง ทดสอบระบบ', studentId: '6604022630000', email: '', scholarship: 'ทุนช่วยเหลือนักศึกษาขาดแคลนทุนทรัพย์', trackingId: '69021001' };
    const sampleAt = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const fd = {
      interviewDate: Utilities.formatDate(sampleAt, TZ, 'yyyy-MM-dd') + 'T13:00',
      interviewLocation: 'ห้องประชุมภาควิชาคณิตศาสตร์',
      interviewNote: 'กรุณานำเอกสารตัวจริงมาด้วย'
    };
    ['approved', 'interview'].forEach(kind => {
      const mail = buildStudentEmail_(kind, info, fd, false, true);
      MailApp.sendEmail({ to: recipients.join(','), subject: mail.subject, htmlBody: mail.html, body: mail.text, name: SENDER_NAME });
    });
    sent = true;
    status = 'ส่งตัวอย่างอีเมลแจ้งผล 2 ฉบับไปที่ ' + recipients.join(', ') + ' แล้ว';
  }
  updateSettings_({ student_preview_requested_at: null, student_last_notify_status: status, last_run_at: now.toISOString() });
  insertLog_('student_test', sent, 0, sent ? recipients.length : 0, status);
}

/**
 * ปุ่ม "ทดลองส่งรายชื่อจริงไปที่อีเมลทดสอบ"
 * ส่งอีเมลของนักศึกษาในคิวจริง (เนื้อหาจริง) แต่ส่งไปที่อีเมลทดสอบแทน ไม่ถึงนักศึกษา
 * ไม่บันทึกว่าส่งแล้ว ดังนั้นรอบจริงยังส่งถึงนักศึกษาตามปกติ
 */
function sendStudentTestRun_(settings, now) {
  const recipients = studentTestRecipients_(settings);
  const MAX_TEST = 10;
  let status;
  let count = 0;
  if (recipients.length === 0) {
    status = 'ทดลองส่งไม่สำเร็จ: ยังไม่ได้ใส่อีเมลสำหรับทดสอบ';
  } else {
    const collected = collectStudentQueue_(settings, now);
    const items = collected.queue.filter(q => q.state === 'will_send');
    items.slice(0, MAX_TEST).forEach(item => {
      const mail = buildStudentEmail_(item.kind, item.info, item.fd, item.isChange, false);
      const banner =
        '<p style="background:#fffbeb;border:1px solid #fde68a;padding:8px 12px;border-radius:8px;font-family:Tahoma,Arial,sans-serif">' +
        'ทดลองส่ง: อีเมลจริงฉบับนี้จะส่งถึง <strong>' + esc_(item.info.email) + '</strong> ในรอบส่งจริง (ตอนนี้ยังไม่ได้ส่งถึงนักศึกษา)</p>';
      MailApp.sendEmail({
        to: recipients.join(','),
        subject: '[ทดลองส่ง → ' + item.info.email + '] ' + mail.subject,
        htmlBody: banner + mail.html,
        body: '(ทดลองส่ง: ฉบับจริงจะส่งถึง ' + item.info.email + ')\n\n' + mail.text,
        name: SENDER_NAME
      });
      count++;
    });
    if (items.length === 0) {
      status = 'ทดลองส่ง: ตอนนี้ไม่มีรายชื่อในคิว จึงไม่ได้ส่ง (ลองกด "ส่งตัวอย่างอีเมล" แทน)';
    } else {
      status = 'ทดลองส่ง ' + count + ' ฉบับไปที่ ' + recipients.join(', ') +
        (items.length > MAX_TEST ? ' (คิวมี ' + items.length + ' คน ทดลองส่งแค่ ' + MAX_TEST + ' คนแรก)' : '') +
        ' · ยังไม่ได้ส่งถึงนักศึกษา';
    }
  }
  updateSettings_({ student_test_run_requested_at: null, student_last_notify_status: status, last_run_at: now.toISOString() });
  insertLog_('student_test', count > 0, 0, count, status);
}

/* ========================= ตัวช่วย ========================= */

function cleanRecipients_(list) {
  const seen = {};
  return (list || [])
    .map(e => String(e || '').trim().toLowerCase())
    .filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    .filter(e => (seen[e] ? false : (seen[e] = true)));
}

function cleanScholarshipName_(name) {
  return String(name).replace(/\s*\([A-Z0-9-]+\)\s*$/, '').trim();
}

function esc_(value) {
  return String(value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function thaiDate_(date) {
  const d = Number(Utilities.formatDate(date, TZ, 'd'));
  const m = Number(Utilities.formatDate(date, TZ, 'M'));
  const y = Number(Utilities.formatDate(date, TZ, 'yyyy')) + 543;
  return d + ' ' + THAI_MONTHS[m - 1] + ' ' + y;
}

function thaiDateTime_(date) {
  return thaiDate_(date) + ' ' + Utilities.formatDate(date, TZ, 'HH:mm') + ' น.';
}
