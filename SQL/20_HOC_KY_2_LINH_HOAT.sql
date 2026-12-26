-- Chay sau SQL19 (khong bat buoc thu tu). Cho hoc ky 2 bat dau o tuan bat ky va luu ngay ket thuc nam hoc.
-- Module44: học kỳ 2 được bắt đầu ở tuần bất kỳ (không cố định tuần 20) và lưu ngày kết thúc năm học.
-- Chỉ thay hàm kiểm tra; không đổi bảng, không sửa dữ liệu đang có. Chạy lại nhiều lần vẫn an toàn.
-- week_overrides nhận thêm khóa "end" (ngày kết thúc năm học). Cấu hình cũ vẫn đúng: không ghi tuần 20 thì tuần 20 = semester2_start.
BEGIN;
DO $guard$ BEGIN
 IF to_regclass('public.tkb_school_calendars') IS NULL THEN RAISE EXCEPTION 'Chưa có bảng lịch tuần học (tkb_school_calendars).'; END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.validate_tkb_calendar() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE w integer; k text; start_day date; previous_day date; term2_found boolean:=false;
BEGIN
 FOR k IN SELECT jsonb_object_keys(NEW.week_overrides) LOOP
  IF k<>'end' AND k !~ '^([1-9]|[12][0-9]|3[0-7])$' THEN RAISE EXCEPTION 'Tuần không hợp lệ: %',k; END IF;
  IF (NEW.week_overrides->>k) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Ngày không hợp lệ ở mốc %',k; END IF;
 END LOOP;
 IF NEW.week_overrides ? '1' AND (NEW.week_overrides->>'1')::date<>NEW.semester1_start THEN RAISE EXCEPTION 'Tuần 1 phải trùng ngày bắt đầu học kỳ 1'; END IF;
 FOR w IN 1..37 LOOP
  start_day:=CASE WHEN w=1 THEN NEW.semester1_start
   WHEN NEW.week_overrides ? w::text THEN (NEW.week_overrides->>w::text)::date
   WHEN w=20 THEN NEW.semester2_start ELSE previous_day+7 END;
  IF previous_day IS NOT NULL AND start_day<previous_day+7 THEN RAISE EXCEPTION 'Tuần % chồng tuần trước',w; END IF;
  IF start_day=NEW.semester2_start THEN term2_found:=true; END IF;
  previous_day:=start_day;
 END LOOP;
 IF NOT term2_found THEN RAISE EXCEPTION 'Ngày bắt đầu học kỳ 2 phải trùng ngày bắt đầu của một tuần'; END IF;
 IF NEW.week_overrides ? 'end' AND (NEW.week_overrides->>'end')::date<=NEW.semester2_start THEN RAISE EXCEPTION 'Ngày kết thúc năm học phải sau ngày bắt đầu học kỳ 2'; END IF;
 RETURN NEW;
END $$;
COMMENT ON FUNCTION public.validate_tkb_calendar() IS 'module44: hoc ky 2 linh hoat, ngay ket thuc nam hoc';
COMMIT;
