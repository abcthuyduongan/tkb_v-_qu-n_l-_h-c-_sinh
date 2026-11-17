-- Sau SQL16/module40. Them bang xac nhan bai PPCT da day theo tiet; khong doi du lieu cu.
-- Module41: giáo viên xác nhận bài PPCT đã dạy trong tiết (nhẹ, chỉ thêm).
-- Không suy ra bài thực tế từ kế hoạch; chỉ lưu khi chủ tiết bấm xác nhận trong ngày học.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.v4_check_lesson_writable(uuid)') IS NULL OR to_regprocedure('public.v4_credentials_ready()') IS NULL THEN
  RAISE EXCEPTION 'Cần cập nhật module14 và module19 trước module41';
 END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.v4_session_ppct(
 session_id uuid PRIMARY KEY REFERENCES public.v4_sessions(id) ON DELETE CASCADE,
 school_year text NOT NULL, class_code text NOT NULL, lesson_date date NOT NULL,
 teacher_id uuid NOT NULL REFERENCES auth.users(id),
 lesson_label text NOT NULL CHECK(length(btrim(lesson_label)) BETWEEN 1 AND 300),
 plan_label text CHECK(plan_label IS NULL OR length(plan_label)<=300),
 matches_plan boolean NOT NULL DEFAULT false,
 confirmed_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX IF NOT EXISTS v4_session_ppct_class_idx ON public.v4_session_ppct(school_year,class_code,lesson_date);
ALTER TABLE public.v4_session_ppct ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS v4_session_ppct_read ON public.v4_session_ppct;
CREATE POLICY v4_session_ppct_read ON public.v4_session_ppct FOR SELECT TO authenticated USING(
 teacher_id=auth.uid() OR public.v4_admin() OR public.v4_actual_homeroom(school_year,class_code));
REVOKE ALL ON public.v4_session_ppct FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.v4_session_ppct TO authenticated;

CREATE OR REPLACE FUNCTION public.v4_confirm_session_ppct(sess uuid,label text,plan text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE lesson public.v4_sessions; saved public.v4_session_ppct; clean text:=btrim(coalesce(label,'')); planned text:=nullif(btrim(coalesce(plan,'')),'');
BEGIN
 SELECT * INTO lesson FROM public.v4_sessions WHERE id=sess FOR UPDATE;
 IF NOT FOUND OR NOT public.v4_credentials_ready() OR lesson.teacher_id<>auth.uid() OR NOT public.v4_check_lesson_writable(sess) THEN
  RAISE EXCEPTION 'Chỉ giáo viên của tiết được xác nhận bài dạy trong ngày học';
 END IF;
 IF length(clean) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Tên bài cần từ 1 đến 300 ký tự'; END IF;
 IF planned IS NOT NULL AND length(planned)>300 THEN planned:=left(planned,300); END IF;
 INSERT INTO public.v4_session_ppct(session_id,school_year,class_code,lesson_date,teacher_id,lesson_label,plan_label,matches_plan)
 VALUES(lesson.id,lesson.school_year,lesson.class_code,lesson.lesson_date,auth.uid(),clean,planned,planned IS NOT NULL AND clean=planned)
 ON CONFLICT(session_id) DO UPDATE SET lesson_label=excluded.lesson_label,plan_label=excluded.plan_label,matches_plan=excluded.matches_plan,confirmed_at=statement_timestamp()
 RETURNING * INTO saved;
 RETURN to_jsonb(saved);
END $$;
REVOKE ALL ON FUNCTION public.v4_confirm_session_ppct(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v4_confirm_session_ppct(uuid,text,text) TO authenticated;

-- Tiến độ của giáo viên theo lớp/môn: số tiết đã xác nhận và số tiết khác kế hoạch (chỉ dữ liệu của chính mình).
CREATE OR REPLACE FUNCTION public.v4_my_ppct_progress(y text,c text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
 SELECT jsonb_build_object('confirmed',count(*),'off_plan',count(*) FILTER(WHERE plan_label IS NOT NULL AND NOT matches_plan),
  'last_label',(array_agg(lesson_label ORDER BY lesson_date DESC,confirmed_at DESC))[1])
 FROM public.v4_session_ppct WHERE school_year=y AND class_code=c AND teacher_id=auth.uid()
$$;
REVOKE ALL ON FUNCTION public.v4_my_ppct_progress(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v4_my_ppct_progress(text,text) TO authenticated;
COMMIT;
