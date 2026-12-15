/* Bản 7 — mọi lời gọi dữ liệu của giao diện mới nằm ở đây.
   Không đổi CSDL: chỉ dùng bảng/RPC đang có. Mọi thao tác ghi trong tiết đi qua hàng chờ
   của offline-runtime.js (cùng bộ kiểm tra xung đột, khóa ngày, không ghi bù như bản cũ). */
(()=>{'use strict';
 const zone='Asia/Ho_Chi_Minh',CONFIRMED='tranphu-auth-confirmed-v1',BOOT='v7-boot';
 const sb=()=>window.TkbAuth?.client,off=()=>window.TranPhuOffline;
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const parts=(d=new Date())=>Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
 const today=()=>{const p=parts();return p.year+'-'+p.month+'-'+p.day;};
 const nowMinutes=()=>{const p=parts();return +p.hour*60+(+p.minute);};
 const addDays=(date,n)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const dayNo=date=>{const n=new Date(date+'T12:00:00Z').getUTCDay();return n===0?8:n+1;};
 const weekStart=date=>addDays(date,-((new Date(date+'T12:00:00Z').getUTCDay()+6)%7));
 const dm=date=>date?date.slice(8,10)+'/'+date.slice(5,7):'';
 const dmy=date=>date?dm(date)+'/'+date.slice(0,4):'';
 const weekday=date=>new Intl.DateTimeFormat('vi-VN',{weekday:'long',timeZone:zone}).format(new Date(date+'T12:00:00Z'));
 const minutes=v=>{const m=String(v||'').match(/^(\d{2}):(\d{2})/);return m?+m[1]*60+(+m[2]):null;};
 async function data(query){const r=await query;if(r.error)throw Object.assign(r.error,{status:r.status});return r.data;}
 async function readAll(make){const rows=[];for(let from=0;from<50000;from+=1000){const page=await data(make().range(from,from+999));rows.push(...(page||[]));if(!page||page.length<1000)break;}return rows;}
 const plain=error=>{const m=String(error?.message||error||'');if(error?.code==='invalid_credentials'||/invalid login|invalid_credentials|email or password/i.test(m))return 'Sai tên đăng nhập hoặc mật khẩu.';if(/fetch|network|kết nối|timeout|quá lâu/i.test(m))return 'Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';return m||'Có lỗi xảy ra. Thử lại.';};

 /* ---------- Đăng nhập ---------- */
 async function session(){
  const auth=window.TkbAuth;if(!auth)return null;
  try{await (off()?off().timeout(auth.ready,10000):auth.ready);}catch{}
  let user=null;try{const r=await (off()?off().timeout(sb().auth.getSession(),10000):sb().auth.getSession());user=r.data?.session?.user||null;}catch{user=auth.cachedUser?.()||null;}
  if(!user)return null;
  let confirmed='';try{confirmed=localStorage.getItem(CONFIRMED)||'';}catch{}
  if(confirmed!==user.id)return null; // Bắt buộc đăng nhập tường minh, giống bản cũ.
  return user;
 }
 async function signIn(username,password){
  const email=window.TranPhuTeacherIdentity.loginEmail(username);
  const r=await sb().auth.signInWithPassword({email,password});if(r.error)throw r.error.status===400?Error('Sai tên đăng nhập hoặc mật khẩu.'):r.error;
  const user=r.data?.user||r.data?.session?.user;try{localStorage.setItem(CONFIRMED,user.id);}catch{}
  return user;
 }
 async function signOut(){try{localStorage.removeItem(CONFIRMED);}catch{}cache=null;await sb()?.auth.signOut();}
 async function accounts(payload){
  const s=await sb().auth.getSession(),token=s.data?.session?.access_token;if(!token)throw Error('Phiên đăng nhập đã hết. Đăng nhập lại.');
  const response=await fetch('/.netlify/functions/teacher-accounts',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(payload)});
  let body={};try{body=await response.json();}catch{}
  if(!response.ok)throw Object.assign(Error(body.error||body.message||'Máy chủ chưa xử lý được yêu cầu.'),{status:response.status});
  return body;
 }
 async function changePassword(current,next){
  const body=await accounts({action:'change_password',current_password:current,new_password:next});
  const login=await sb().auth.signInWithPassword({email:body.email,password:next});
  if(login.error)throw Error('Đã đổi mật khẩu. Hãy đăng nhập lại bằng mật khẩu mới.');
  try{localStorage.setItem(CONFIRMED,login.data.user.id);}catch{}
  return login.data.user;
 }

 /* ---------- Dữ liệu khởi động ---------- */
 let cache=null;
 async function timetable(){
  const version=await data(sb().from('tkb_versions').select('id,school_year,version_name,version_no,effective_date,is_active,status,published_at,updated_at').eq('status','published').eq('is_active',true).order('published_at',{ascending:false}).limit(1).maybeSingle());
  if(!version)return {version:null,entries:[],assignments:[]};
  const [entries,assignments]=await Promise.all([
   readAll(()=>sb().from('tkb_entries').select('day_no,period_no,class_code,subject,teacher_code,teacher_name,status').eq('version_id',version.id).order('id')),
   readAll(()=>sb().from('tkb_assignments').select('teacher_name,homeroom_class,teaching_assignment').eq('version_id',version.id).order('id'))]);
  return {version,entries:window.TranPhuTeacherIdentity.enrich(entries,assignments),assignments};
 }
 async function boot(user,{force=false}={}){
  if(cache&&cache.user.id===user.id&&!force&&Date.now()-cache.at<60000)return cache;
  off()?.configure(user.id,()=>({studentName:id=>cache?.names?.get(id)||''}));
  try{
   const [admin,profile,access,times,behaviors,serverDay,tkb]=await Promise.all([
    data(sb().rpc('v4_admin')),data(sb().from('v4_teachers').select('*').eq('user_id',user.id).maybeSingle()),
    data(sb().from('v4_class_access').select('school_year,class_code,role').eq('user_id',user.id)),
    data(sb().from('v4_lesson_times').select('*').order('period_no')),data(sb().from('v4_behaviors').select('*').order('sort_order').order('id')),
    data(sb().rpc('v4_school_today')),timetable()]);
   const year=window.TranPhuSchoolYear.normalize(tkb.version?.school_year||access?.[0]?.school_year||'2026-2027');
   cache={user,admin:!!admin,profile:profile||null,access:access||[],times:times||[],behaviors:(behaviors||[]).filter(b=>b.active!==false),serverDay:String(serverDay).slice(0,10),year,...tkb,at:Date.now(),offline:false,names:new Map()};
   try{await off()?.cachePut(BOOT,{...cache,user:{id:user.id,email:user.email},names:null});}catch{}
   off()?.networkOk?.();
   return cache;
  }catch(error){
   const saved=await off()?.cacheGet(BOOT).catch(()=>null);
   if(saved&&off()?.retryable(error)){cache={...saved,user,offline:true,names:new Map()};return cache;}
   throw error;
  }
 }
 const ctx=()=>cache;
 const homeroom=c=>c.access.filter(a=>a.school_year===c.year&&a.role==='gvcn').map(a=>a.class_code);
 const myClasses=c=>[...new Set(c.access.filter(a=>a.school_year===c.year).map(a=>a.class_code))].sort((a,b)=>a.localeCompare(b,'vi',{numeric:true}));
 function plan(c){return window.TranPhuTeacherLessonPlan.resolve({entries:c.entries,teacherCode:c.profile?.teacher_code||'',times:c.times,hasVersion:!!c.version,effectiveDate:c.version?.effective_date||''});}
 function timeOf(c,period){const t=c.times.find(t=>+t.period_no===+period);return t?{start:t.start_time.slice(0,5),end:t.end_time.slice(0,5),startMin:minutes(t.start_time),endMin:minutes(t.end_time)}:null;}

 /* ---------- Hôm nay ---------- */
 async function todaySessions(c){
  if(c.offline)return [];
  const rows=await data(sb().from('v4_sessions').select('id,class_code,period_no,lesson_date,subject,ended_at').eq('teacher_id',c.user.id).eq('lesson_date',today()));
  if(!rows.length)return [];
  const att=await data(sb().from('v4_attendance').select('session_id').in('session_id',rows.map(r=>r.id)));
  const marked=new Set(att.map(a=>a.session_id));return rows.map(r=>({...r,attendance:marked.has(r.id)}));
 }
 async function openAlerts(c,cls){const rows=await data(sb().rpc('v4_open_alerts',{y:c.year,c:cls}));return rows||[];}

 /* ---------- Trong tiết ---------- */
 const envelope=(c,l)=>({id:l.id||crypto.randomUUID(),school_year:l.school_year||c.year,class_code:l.class_code,lesson_date:l.lesson_date,period_no:+l.period_no,subject:l.subject,timetable_version_id:l.timetable_version_id??(c.version?.id==null?null:String(c.version.id)),source:l.source||'tkb',override_reason:l.override_reason||'',teacher_id:c.user.id});
 // Ghi qua hàng chờ rồi gửi ngay bằng chính bộ áp dụng của offline-runtime.js.
 async function durable(kind,lesson,payload={},base=null){
  const O=off();if(!O)throw Error('Thiếu bộ lưu tạm. Tải lại trang.');
  const c=cache;if(c&&c.serverDay!==today())throw Error('Dữ liệu chưa được xác minh cho ngày học hôm nay. Kết nối mạng rồi mở lại.');
  const queued=await O.run(kind,lesson,payload,base,async()=>{throw Object.assign(Error('queued'),{retryable:true});},{queue:true});
  const op=queued.op,deadline=Date.now()+15000;
  while(Date.now()<deadline){
   if(navigator.onLine===false)return {pending:true,op};
   try{await O.flush({force:true});}catch{}
   const ack=await O.cacheGet('ack:'+op.id);if(ack)return {result:ack,op};
   const row=(await O.list()).find(o=>o.id===op.id);
   if(!row){const again=await O.cacheGet('ack:'+op.id);return again?{result:again,op}:{pending:true,op};}
   if(row.state==='blocked')throw Object.assign(Error(row.error||'Cần kiểm tra lại bản ghi.'),{blocked:true});
   if(row.attempts>0&&row.state==='pending'&&/kết nối/i.test(row.error||''))return {pending:true,op};
   await sleep(200);
  }
  return {pending:true,op};
 }
 async function classData(c,lesson,session){
  const key='v7-class:'+c.year+'|'+lesson.class_code;
  try{
   const [students,layout,seats]=await Promise.all([
    data(sb().from('v4_students').select('id,student_code,full_name,gender,active').eq('school_year',c.year).eq('class_code',lesson.class_code).order('full_name')),
    data(sb().from('v4_layouts').select('desk_counts,is_confirmed,updated_at,rotation_config').eq('school_year',c.year).eq('class_code',lesson.class_code).maybeSingle()),
    data(sb().from('v4_seats').select('group_no,desk_no,seat_no,student_id').eq('school_year',c.year).eq('class_code',lesson.class_code))]);
   const value={students,rotation:layout?.rotation_config,layout:layout?.desk_counts||[4,4,4,4],confirmed:layout?.is_confirmed===true,seats};
   try{await off()?.cachePut(key,value);}catch{}
   return value;
  }catch(error){const saved=await off()?.cacheGet(key).catch(()=>null);if(saved&&off()?.retryable(error))return saved;throw error;}
 }
 async function lessonState(session){
  if(!session?.id||session._pending)return {attendance:[],state:null,review:null,observations:[]};
  const [attendance,state,review,observations]=await Promise.all([
   data(sb().from('v4_attendance').select('*').eq('session_id',session.id)),
   data(sb().rpc('v4_attendance_state',{sess:session.id})),
   data(sb().from('v4_lesson_reviews').select('*').eq('session_id',session.id).maybeSingle()).catch(()=>null),
   data(sb().from('v4_observations').select('*').eq('session_id',session.id).is('withdrawn_at',null)).catch(()=>[])]);
  return {attendance,state,review,observations};
 }
 async function pendingOps(){try{return await off()?.list()||[];}catch{return [];}}

 /* ---------- TKB ---------- */
 async function ppct(c,rows){
  if(!window.TranPhuPersonalPpct)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/assets/personal-ppct.js?v=97';s.onload=resolve;s.onerror=()=>reject(Error('Chưa tải được PPCT.'));document.head.append(s);});
  const context={userId:c.user.id,client:sb(),year:c.year,profile:c.profile,timetableVersion:c.version,timetableEntries:c.entries,classes:myClasses(c),homeroomClasses:homeroom(c)};
  const report=await window.TranPhuPersonalPpct.enrich({sessions:[],scheduled:rows.map(r=>({...r,version:{id:c.version?.id},version_id:c.version?.id,timetable_version_id:c.version?.id,source:'tkb'}))},context);
  return report.scheduled||[];
 }

 /* ---------- Bài đã dạy (module41) ---------- */
 async function lessonPpct(session){if(!session?.id||session._pending)return null;return data(sb().from('v4_session_ppct').select('*').eq('session_id',session.id).maybeSingle()).catch(()=>null);}
 async function confirmPpct(session,label,plan){return data(sb().rpc('v4_confirm_session_ppct',{sess:session.id,label,plan:plan||null}));}

 /* ---------- Xếp chỗ (module40: giao dịch nguyên tử + kiểm phiên bản) ---------- */
 async function seating(c,cls){return data(sb().rpc('v4_get_seating_workspace',{y:c.year,c:cls}));}
 async function applySeating(c,cls,revision,changes,undoOf=null){return data(sb().rpc('v4_apply_seating_change',{y:c.year,c:cls,p_action_id:crypto.randomUUID(),p_expected_revision:revision,p_changes:undoOf?null:changes,p_undo_of:undoOf}));}
 async function confirmLayout(c,cls){return data(sb().rpc('v4_confirm_layout',{y:c.year,c:cls}));}

 /* ---------- Báo cáo ---------- */
 async function calendar(c){const rows=await data(sb().from('tkb_school_calendars').select('school_year,semester1_start,semester2_start').eq('school_year',c.year)).catch(()=>[]);return rows?.[0]||null;}
 async function attendanceReport(c,cls,d1,d2){return data(sb().rpc('v4_attendance_report',{y:c.year,c:cls,d1,d2}));}
 async function observationsRange(c,cls,d1,d2){return readAll(()=>sb().from('v4_observations').select('student_id,category,behavior_code,observed_at,session_id').eq('school_year',c.year).eq('class_code',cls).is('withdrawn_at',null).gte('observed_at',d1+'T00:00:00+07:00').lt('observed_at',addDays(d2,1)+'T00:00:00+07:00').order('observed_at'));}

 async function feedback(name,text){return data(sb().rpc('v4_submit_feedback',{p_sender_name:name,p_sender_role:'Giáo viên',p_contact_info:'',p_category:'other',p_content:text}));}

 window.V7Api=Object.freeze({today,nowMinutes,addDays,dayNo,weekStart,dm,dmy,weekday,minutes,plain,session,signIn,signOut,changePassword,boot,ctx,homeroom,myClasses,plan,timeOf,todaySessions,openAlerts,envelope,durable,classData,lessonState,pendingOps,ppct,feedback,client:sb,accounts,lessonPpct,confirmPpct,seating,applySeating,confirmLayout,calendar,attendanceReport,observationsRange});
})();
