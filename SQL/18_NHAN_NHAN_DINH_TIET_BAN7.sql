-- Sau SQL17/module41. Ban 7: nhan nhan dinh tiet Rat tot/Tot/Binh thuong/Can chu y; giu ma cu, khong sua nhan dinh da luu.
-- Module42 (bản 7): nhãn nhận định tiết theo giao diện mẫu: Rất tốt / Tốt / Bình thường / Cần chú ý.
-- Chỉ đổi chữ hiển thị lưu vào note của các nhận định MỚI. Mã đánh giá (positive/adequate/reminder/support),
-- ràng buộc, quyền và kiểm tra xung đột giữ nguyên như module33. Không sửa nhận định đã lưu trước đó.
-- Chạy sau module33. Chạy lại nhiều lần vẫn an toàn.
BEGIN;
DO $$ BEGIN IF to_regprocedure('public.v4_save_quick_review(uuid,text,text,timestamptz)') IS NULL THEN RAISE EXCEPTION 'Cần cập nhật module33 trước module42'; END IF; END $$;
CREATE OR REPLACE FUNCTION public.v4_save_quick_review(sess uuid,rating_code text,content text,expected_at timestamptz DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE lesson public.v4_sessions; previous public.v4_lesson_reviews; saved public.v4_lesson_reviews; caption text;
BEGIN
 SELECT * INTO lesson FROM public.v4_sessions WHERE id=sess FOR UPDATE;
 IF NOT FOUND OR NOT public.v4_credentials_ready() OR NOT public.v4_check_lesson_writable(sess) THEN
  RAISE EXCEPTION 'Chỉ giáo viên phụ trách được nhận định tiết học trong ngày';
 END IF;
 caption:=CASE rating_code WHEN 'positive' THEN 'Rất tốt' WHEN 'adequate' THEN 'Tốt'
  WHEN 'reminder' THEN 'Bình thường' WHEN 'support' THEN 'Cần chú ý' END;
 IF (rating_code IS NOT NULL AND caption IS NULL) OR content IS NULL OR length(content)>900 OR (rating_code IS NULL AND length(btrim(content))<3) THEN RAISE EXCEPTION 'Chọn nhận định hợp lệ và ghi chú tối đa 900 ký tự'; END IF;
 SELECT * INTO previous FROM public.v4_lesson_reviews WHERE session_id=sess FOR UPDATE;
 IF previous.confirmed_at IS DISTINCT FROM expected_at THEN RAISE EXCEPTION 'Nhận định đã thay đổi ở nơi khác. Hãy làm mới trước khi lưu'; END IF;
 INSERT INTO public.v4_lesson_reviews(session_id,school_year,class_code,lesson_date,teacher_id,note,rating,detail_note)
 VALUES(sess,lesson.school_year,lesson.class_code,lesson.lesson_date,auth.uid(),CASE WHEN caption IS NULL THEN btrim(content) ELSE caption||CASE WHEN btrim(content)<>'' THEN ' — '||btrim(content) ELSE '' END END,rating_code,btrim(content))
 ON CONFLICT(session_id) DO UPDATE SET note=excluded.note,rating=excluded.rating,detail_note=excluded.detail_note,confirmed_at=statement_timestamp()
 RETURNING * INTO saved;
 RETURN to_jsonb(saved);
END $$;
REVOKE ALL ON FUNCTION public.v4_save_quick_review(uuid,text,text,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v4_save_quick_review(uuid,text,text,timestamptz) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
