-- =====================================================================
-- ปุ่มซ่อนทุน (ไอคอนรูปตา) ในหน้าจัดการทุน
-- ทุนที่ซ่อนจะไม่แสดงในหน้าทุนของนักศึกษา และเลือกสมัครไม่ได้
-- อาจารย์ยังเห็นและแก้ไขได้ตามปกติ ใบสมัครเดิมของทุนนี้ไม่หาย
-- รันไฟล์นี้ครั้งเดียวใน Supabase Dashboard > SQL Editor
-- =====================================================================

ALTER TABLE public.scholarship_programs
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT false;

-- ตรวจสอบ: ทุกทุนควรเป็น is_hidden = false
SELECT name, is_open, is_hidden FROM public.scholarship_programs ORDER BY created_at;
