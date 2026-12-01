-- =====================================================================
-- แก้ปัญหา: กด "เปิดรอบใหม่" / แก้ไขทุน / เปิด-ปิดรับสมัคร แล้วหน้าเว็บขึ้นว่าบันทึกสำเร็จ
-- แต่นักศึกษายังเห็นข้อมูลเดิม
--
-- สาเหตุ: ตาราง scholarship_programs เปิด RLS ไว้ แต่มีสิทธิ์แค่ "อ่าน" (SELECT)
-- Supabase จึงไม่ยอมให้แก้/เพิ่ม/ลบ และไม่แจ้ง error กลับมา (แก้ได้ 0 แถว)
--
-- รันไฟล์นี้ครั้งเดียวใน Supabase Dashboard > SQL Editor
-- หมายเหตุ: ระบบนี้ล็อกอินเจ้าหน้าที่ด้วยตาราง staff_users เอง (ไม่ใช่ Supabase Auth)
-- จึงต้องเปิดสิทธิ์ให้ anon key แบบเดียวกับตาราง scholarship_applications และ students
-- ถ้าย้ายไปใช้ Supabase Auth ภายหลัง ควรจำกัดสิทธิ์นี้ให้เฉพาะเจ้าหน้าที่
-- =====================================================================

DROP POLICY IF EXISTS "Public insert scholarship_programs" ON public.scholarship_programs;
DROP POLICY IF EXISTS "Public update scholarship_programs" ON public.scholarship_programs;
DROP POLICY IF EXISTS "Public delete scholarship_programs" ON public.scholarship_programs;

CREATE POLICY "Public insert scholarship_programs" ON public.scholarship_programs
  FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update scholarship_programs" ON public.scholarship_programs
  FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Public delete scholarship_programs" ON public.scholarship_programs
  FOR DELETE USING (true);

-- ตรวจสอบ: ควรเห็น 4 แถว (SELECT, INSERT, UPDATE, DELETE)
SELECT policyname, cmd FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'scholarship_programs'
ORDER BY cmd;
