-- Chay sau SQL20. Chi them chuc nang; khong xoa du lieu nao khi chay.
-- Module45: xóa tài khoản giáo viên không còn sử dụng (chỉ quản trị).
-- Tài khoản đã có tiết dạy, điểm danh, nhận xét…: gỡ quyền lớp, tên đăng nhập và ẩn khỏi danh sách; lịch sử giữ nguyên, họ tên thêm "(đã xóa)".
-- Tài khoản chưa ghi gì: máy chủ được phép xóa hẳn. Không xóa học sinh, điểm danh, nhận xét. Chạy lại nhiều lần vẫn an toàn.
BEGIN;
DO $guard$ BEGIN
 IF to_regclass('public.v4_teacher_logins') IS NULL THEN RAISE EXCEPTION 'Cần module19 trước module45'; END IF;
END $guard$;
CREATE TABLE IF NOT EXISTS public.v4_removed_accounts(
 user_id uuid PRIMARY KEY,teacher_code text NOT NULL,teacher_name text NOT NULL,username text NOT NULL DEFAULT '',
 kept_history boolean NOT NULL,removed_by uuid,removed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.v4_removed_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS v4_removed_accounts_read ON public.v4_removed_accounts;
CREATE POLICY v4_removed_accounts_read ON public.v4_removed_accounts FOR SELECT TO authenticated USING(public.v4_admin());
REVOKE ALL ON public.v4_removed_accounts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.v4_removed_accounts TO authenticated;

-- check_only=true: chỉ xem trước, không đổi gì.
CREATE OR REPLACE FUNCTION public.v4_remove_teacher_account(target uuid,check_only boolean DEFAULT true) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.v4_teachers; login text; mail text; r record; found_row boolean; history boolean:=false; lessons integer; classes jsonb; done public.v4_removed_accounts;
BEGIN
 IF NOT public.v4_admin() THEN RAISE EXCEPTION 'Chỉ quản trị được xóa tài khoản' USING ERRCODE='42501'; END IF;
 IF target IS NULL OR check_only IS NULL THEN RAISE EXCEPTION 'Thiếu tài khoản cần xóa'; END IF;
 IF target=auth.uid() THEN RAISE EXCEPTION 'Không thể xóa tài khoản đang đăng nhập'; END IF;
 SELECT * INTO done FROM public.v4_removed_accounts WHERE user_id=target;
 IF FOUND THEN RETURN jsonb_build_object('removed',true,'kept_history',done.kept_history,'teacher_name',done.teacher_name); END IF;
 SELECT * INTO t FROM public.v4_teachers WHERE user_id=target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Không có tài khoản giáo viên này'; END IF;
 SELECT email INTO mail FROM auth.users WHERE id=target;
 IF EXISTS(SELECT 1 FROM public.tkb_admins a WHERE lower(a.email)=lower(mail)) THEN RAISE EXCEPTION 'Đây là tài khoản quản trị, không xóa tại đây'; END IF;
 -- Mọi bảng đang giữ dữ liệu của người này (khóa ngoại không tự xóa theo). Nhật ký cấp tài khoản không tính.
 FOR r IN SELECT c.conrelid::regclass AS tbl,a.attname AS col FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
  WHERE c.contype='f' AND c.confrelid='auth.users'::regclass AND c.confdeltype IN('a','r') AND c.connamespace='public'::regnamespace
   AND c.conrelid<>'public.v4_teacher_account_events'::regclass LOOP
  EXECUTE format('SELECT EXISTS(SELECT 1 FROM %s WHERE %I=$1)',r.tbl,r.col) INTO found_row USING target;
  history:=history OR found_row;
 END LOOP;
 SELECT count(*) INTO lessons FROM public.v4_sessions WHERE teacher_id=target;
 SELECT coalesce(jsonb_agg(DISTINCT e.class_code),'[]') INTO classes FROM public.tkb_entries e JOIN public.tkb_versions v ON v.id=e.version_id
  WHERE v.is_active AND v.status='published' AND e.teacher_code=t.teacher_code;
 SELECT username INTO login FROM public.v4_teacher_logins WHERE user_id=target;
 IF NOT check_only THEN
  INSERT INTO public.v4_removed_accounts(user_id,teacher_code,teacher_name,username,kept_history,removed_by) VALUES(target,t.teacher_code,t.teacher_name,coalesce(login,mail,''),history,auth.uid());
  DELETE FROM public.v4_class_access WHERE user_id=target;
  DELETE FROM public.v4_teacher_logins WHERE user_id=target;
  DELETE FROM public.v4_teacher_profiles WHERE user_id=target;
  IF to_regclass('public.v4_school_report_roles') IS NOT NULL THEN EXECUTE 'DELETE FROM public.v4_school_report_roles WHERE user_id=$1' USING target; END IF;
  -- Nhường lại mã giáo viên để cấp tài khoản mới; báo cáo cũ vẫn đọc được họ tên.
  UPDATE public.v4_teachers SET teacher_code='DA-XOA-'||left(target::text,13),teacher_name=t.teacher_name||' (đã xóa)' WHERE user_id=target;
  IF NOT history THEN DELETE FROM public.v4_teacher_account_events WHERE target_id=target; END IF;
 END IF;
 RETURN jsonb_build_object('removed',NOT check_only,'kept_history',history,'teacher_name',t.teacher_name,'lessons',lessons,'classes',classes);
END $$;
REVOKE ALL ON FUNCTION public.v4_remove_teacher_account(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.v4_remove_teacher_account(uuid,boolean) TO authenticated;

-- Danh sách tài khoản không còn hiện người đã xóa.
DO $dir$ DECLARE def text; BEGIN
 def:=pg_get_functiondef('public.v4_teacher_directory(text)'::regprocedure);
 IF position('v4_removed_accounts' in def)=0 THEN
  IF position('WHERE public.v4_admin() OR t.user_id=auth.uid();' in def)=0 THEN RAISE EXCEPTION 'v4_teacher_directory khác bản đã biết; dừng để kiểm tra.'; END IF;
  EXECUTE replace(def,'WHERE public.v4_admin() OR t.user_id=auth.uid();','WHERE (public.v4_admin() OR t.user_id=auth.uid()) AND NOT EXISTS(SELECT 1 FROM public.v4_removed_accounts x WHERE x.user_id=t.user_id);');
 END IF;
END $dir$;
NOTIFY pgrst,'reload schema';
COMMIT;
