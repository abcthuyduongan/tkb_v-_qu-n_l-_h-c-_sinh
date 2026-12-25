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
 // Theo dõi chất lượng mạng: yêu cầu chậm (> 3,5 giây) hoặc hết giờ thì báo "Mạng yếu" để giao diện dùng bản đã lưu.
 let net='ok';
 function setNet(next){if(next===net)return;net=next;window.dispatchEvent(new CustomEvent('v7:net',{detail:{net}}));}
 // Máy chủ vừa nhận một thao tác hoặc có mạng lại: coi như mạng đã ổn.
 addEventListener('tranphu:sync-applied',()=>setNet('ok'));addEventListener('online',()=>setNet('ok'));
 const isRetryable=error=>off()?.retryable(error)||/fetch|network|timeout|quá lâu|kết nối/i.test(String(error?.message||''));
 async function data(query){
  const started=Date.now();let r;
  try{r=await query;}catch(error){if(isRetryable(error))setNet('weak');throw error;}
  if(r.error){const e=Object.assign(r.error,{status:r.status});if(isRetryable(e))setNet('weak');throw e;}
  setNet(Date.now()-started>3500?'weak':'ok');return r.data;
 }
 async function readAll(make){const rows=[];for(let from=0;from<50000;from+=1000){const page=await data(make().range(from,from+999));rows.push(...(page||[]));if(!page||page.length<1000)break;}return rows;}
 const plain=error=>{const m=String(error?.message||error||'');if(error?.code==='invalid_credentials'||/invalid login|invalid_credentials|email or password/i.test(m))return 'Sai tên đăng nhập hoặc mật khẩu.';if(/fetch|network|kết nối|timeout|quá lâu/i.test(m))return 'Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';return m||'Có lỗi xảy ra. Thử lại.';};

 /* ---------- Đăng nhập ---------- */
 async function session(){
  const auth=window.TkbAuth;if(!auth)return null;
  // Phiên đăng nhập đã lưu trên máy: không đợi tải hồ sơ (auth.ready) vì mất mạng sẽ phải thử lại khoảng 7 giây.
  // Mạng yếu mà phiên cần gia hạn thì sau 2,5 giây dùng tạm người dùng đã lưu; máy chủ vẫn kiểm quyền khi gửi.
  const saved=auth.cachedUser?.()||null,ask=sb().auth.getSession();ask.catch(()=>{});
  let user=null;try{const r=await (off()?off().timeout(ask,saved?2500:10000):ask);user=r.data?.session?.user||(isRetryable(r.error)?saved:null);}catch{user=saved;}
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
 async function signOut(){const old=cache?.user?.id;try{localStorage.removeItem(CONFIRMED);}catch{}if(old)await purgeOld(old);cache=null;await sb()?.auth.signOut();}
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
 async function timetable(previous){
  const version=await data(sb().from('tkb_versions').select('id,school_year,version_name,version_no,effective_date,is_active,status,published_at,updated_at').eq('status','published').eq('is_active',true).order('published_at',{ascending:false}).limit(1).maybeSingle());
  if(!version)return {version:null,entries:[],assignments:[]};
  // TKB chỉ tải lại toàn bộ khi phiên bản đổi; còn lại dùng bản đã lưu (tiết kiệm nhiều lượt tải).
  if(previous?.version&&String(previous.version.id)===String(version.id)&&previous.version.updated_at===version.updated_at&&previous.entries?.length&&Date.now()-(previous.entriesAt||0)<6*3600000)return {version,entries:previous.entries,assignments:previous.assignments||[],entriesAt:previous.entriesAt};
  const [entries,assignments]=await Promise.all([
   readAll(()=>sb().from('tkb_entries').select('day_no,period_no,class_code,subject,teacher_code,teacher_name,status').eq('version_id',version.id).order('id')),
   readAll(()=>sb().from('tkb_assignments').select('teacher_name,homeroom_class,teaching_assignment').eq('version_id',version.id).order('id'))]);
  return {version,entries:window.TranPhuTeacherIdentity.enrich(entries,assignments),assignments,entriesAt:Date.now()};
 }
 // Có dữ liệu mới (TKB, phân lớp, giờ học, danh mục nhãn) thì xóa hết bản lưu cũ của tài khoản này trên máy.
 // Thao tác chưa gửi nằm ở kho riêng (queue) nên KHÔNG bị xóa.
 async function purgeOld(userId){classMemory.clear();sessionsMemory=null;try{await off()?.clearSnapshots(userId);}catch{}}
 const signature=b=>b?JSON.stringify([b.year,b.version?.id,b.version?.updated_at,b.access,b.admin,b.profile?.teacher_code,b.times,b.behaviors]):'';
 // Bản lưu theo từng tiết chỉ dùng trong ngày: sang ngày mới thì xóa của ngày cũ.
 // Danh sách lớp vẫn giữ (tự làm mới ngầm) để đầu giờ mạng yếu vẫn vào tiết được.
 async function saveLesson(key,value){
  const O=off();if(!O)return;await O.cachePut(key,value).catch(()=>{});
  const index=await O.cacheGet('v7-lesson-index').catch(()=>null)||[];
  if(!index.includes(key))await O.cachePut('v7-lesson-index',[...index,key]).catch(()=>{});
 }
 async function dropOldDays(){
  const O=off(),index=await O?.cacheGet('v7-lesson-index').catch(()=>null);if(!index?.length)return;
  const keep=index.filter(k=>k.includes('|'+today()+'|'));if(keep.length===index.length)return;
  for(const k of index)if(!keep.includes(k))await O.cacheRemove(k).catch(()=>{});
  await O.cachePut('v7-lesson-index',keep).catch(()=>{});
 }
 // Bản xem gần nhất của một màn (số liệu lớp), chỉ dùng trong ngày.
 async function viewGet(name,slot){const x=await off()?.cacheGet('v7-view:'+name).catch(()=>null);return x&&x.slot===slot&&x.day===today()?x:null;}
 function viewPut(name,slot,value){const p=parts();off()?.cachePut('v7-view:'+name,{...value,slot,day:today(),time:p.hour+':'+p.minute}).catch(()=>{});}
 // Lớp của giáo viên theo đúng TKB đang áp dụng. Máy chủ có thể còn giữ lớp của TKB cũ;
 // chỉ bỏ khi chắc chắn: mã giáo viên có trong TKB mới (lớp dạy), họ tên có trong PCCM mới (chủ nhiệm).
 function currentAccess(access,profile,tkb,year){
  const norm=v=>String(v||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('vi'),code=profile?.teacher_code,name=norm(profile?.teacher_name);
  if(!tkb.version||!code)return access;
  const taught=new Set(tkb.entries.filter(e=>e.teacher_code===code).map(e=>e.class_code)),listed=!!name&&tkb.assignments.some(a=>norm(a.teacher_name)===name);
  const homes=new Set(tkb.assignments.filter(a=>norm(a.teacher_name)===name).map(a=>String(a.homeroom_class||'').trim()).filter(Boolean));
  return access.filter(a=>a.school_year!==year||(a.role==='gvcn'?!listed||homes.has(a.class_code):!taught.size||taught.has(a.class_code)));
 }
 let refreshing=null;
 async function fetchBoot(user,previous){
  const [admin,profile,access,times,behaviors,serverDay,tkb]=await Promise.all([
   data(sb().rpc('v4_admin')),data(sb().from('v4_teachers').select('*').eq('user_id',user.id).maybeSingle()),
   data(sb().from('v4_class_access').select('school_year,class_code,role').eq('user_id',user.id)),
   data(sb().from('v4_lesson_times').select('*').order('period_no')),data(sb().from('v4_behaviors').select('*').order('sort_order').order('id')),
   data(sb().rpc('v4_school_today')),timetable(previous)]);
  const year=window.TranPhuSchoolYear.normalize(tkb.version?.school_year||access?.[0]?.school_year||'2026-2027');
  const next={user,admin:!!admin,profile:profile||null,access:currentAccess(access||[],profile,tkb,year),times:times||[],behaviors:(behaviors||[]).filter(b=>b.active!==false),serverDay:String(serverDay).slice(0,10),year,...tkb,at:Date.now(),offline:false,stale:false,names:previous?.names||new Map()};
  // Chỉ xóa bản cũ sau khi đã tải xong bản mới: mạng đứt giữa chừng thì vẫn còn bản cũ để dùng.
  if(!previous||signature(previous)!==signature(next)||JSON.stringify(previous.entries)!==JSON.stringify(next.entries))await purgeOld(user.id);else await dropOldDays();
  try{await off()?.cachePut(BOOT,{...next,user:{id:user.id,email:user.email},names:null});}catch{}
  return next;
 }
 let lastTry=0;
 function refreshBoot(user){
  if(refreshing)return refreshing;
  lastTry=Date.now();
  refreshing=(async()=>{
   const saved=cache||await off()?.cacheGet(BOOT).catch(()=>null),previous=saved?.user?.id===user.id?saved:null;
   return fetchBoot(user,previous);
  })().then(next=>{const changed=!cache||cache.offline||signature(cache)!==signature(next)||JSON.stringify(cache.entries)!==JSON.stringify(next.entries);cache=next;window.dispatchEvent(new CustomEvent('v7:boot-refreshed',{detail:{changed}}));return next;})
   .catch(error=>{if(cache)cache.offline=isRetryable(error);throw error;}).finally(()=>{refreshing=null;});
  return refreshing;
 }
 // Mở nhanh: có bản lưu của chính tài khoản này trong ngày thì dùng ngay, làm mới ngầm sau.
 async function boot(user,{force=false}={}){
  off()?.configure(user.id,()=>({studentName:id=>cache?.names?.get(id)||''}));
  if(cache&&cache.user.id===user.id&&!force){if(Date.now()-cache.at>5*60000||cache.offline&&Date.now()-lastTry>20000)refreshBoot(user).catch(()=>{});return cache;}
  if(!cache&&!force){
   const saved=await off()?.cacheGet(BOOT).catch(()=>null);
   if(saved&&saved.user?.id===user.id&&saved.serverDay===today()){cache={...saved,user,stale:true,offline:false,names:new Map()};refreshBoot(user).catch(()=>{});return cache;}
  }
  const saved=await off()?.cacheGet(BOOT).catch(()=>null),mine=saved?.user?.id===user.id?saved:null,loading=refreshBoot(user);
  // Ngày mới mà mạng yếu hoặc mất mạng: chờ tối đa 3 giây rồi dùng bản lưu gần nhất, tiếp tục tải ngầm.
  const fallback=()=>{if(!cache)cache={...mine,user,offline:true,names:new Map()};return cache;};
  if(!mine||force)try{return await loading;}catch(error){if(mine&&isRetryable(error))return fallback();throw error;}
  loading.catch(()=>{});
  return Promise.race([loading.catch(error=>{if(isRetryable(error))return fallback();throw error;}),sleep(navigator.onLine===false?0:3000).then(fallback)]);
 }
 // Có mạng trở lại thì tải dữ liệu của ngày mới ngay.
 const recover=()=>{if(cache?.offline&&navigator.onLine!==false&&Date.now()-lastTry>3000)refreshBoot(cache.user).catch(()=>{});};
 addEventListener('online',()=>setTimeout(recover,500));addEventListener('tranphu:sync-applied',recover);
 // Trước khi ghi: ngày trên máy phải khớp ngày máy chủ. Mất mạng thì cho ghi trên máy theo ngày của điện thoại;
 // lúc gửi, máy chủ kiểm lại ngày học, sai ngày thì không nhận và báo giáo viên.
 const OFFLINE_DAYS=7;
 async function checkDay(){
  if(!cache||cache.serverDay===today())return;
  const user=cache.user;
  if(navigator.onLine!==false){try{await Promise.race([refreshBoot(user),sleep(3000).then(()=>{throw Object.assign(Error('timeout'),{retryable:true});})]);if(cache.serverDay===today())return;throw Error('Ngày trên điện thoại khác ngày của máy chủ. Chỉnh lại ngày giờ điện thoại rồi thử lại.');}catch(error){if(!isRetryable(error))throw error;}}
  if(Date.now()-(cache.at||0)>OFFLINE_DAYS*86400000)throw Error('Dữ liệu trên máy đã quá '+OFFLINE_DAYS+' ngày. Cần có mạng một lần để tải TKB mới.');
 }
 // Nút "Tải lại dữ liệu mới" ở mục Tôi: có mạng mới xóa, rồi tải lại toàn bộ.
 async function reloadAll(user){
  if(refreshing)await refreshing.catch(()=>{});
  await data(sb().rpc('v4_school_today')); // chưa có mạng thì dừng ở đây, giữ nguyên bản cũ
  if(cache)cache.entriesAt=0;
  const next=await refreshBoot(user);await purgeOld(user.id);
  try{await off()?.cachePut(BOOT,{...next,user:{id:user.id,email:user.email},names:null});}catch{}
  return next;
 }
 const ctx=()=>cache;
 const homeroom=c=>c.access.filter(a=>a.school_year===c.year&&a.role==='gvcn').map(a=>a.class_code);
 const myClasses=c=>[...new Set(c.access.filter(a=>a.school_year===c.year).map(a=>a.class_code))].sort((a,b)=>a.localeCompare(b,'vi',{numeric:true}));
 function plan(c){return window.TranPhuTeacherLessonPlan.resolve({entries:c.entries,teacherCode:c.profile?.teacher_code||'',times:c.times,hasVersion:!!c.version,effectiveDate:c.version?.effective_date||''});}
 function timeOf(c,period){const t=c.times.find(t=>+t.period_no===+period);return t?{start:t.start_time.slice(0,5),end:t.end_time.slice(0,5),startMin:minutes(t.start_time),endMin:minutes(t.end_time)}:null;}

 /* ---------- Tên gọi trên ô ghế ---------- */
 // Người Kinh: tên gọi là chữ cuối. Người Ê Đê: tên đứng ngay sau Y (nam) hoặc H’ (nữ), chữ cuối là họ
 // (Y Khương Niê Kđăm → "Y Khương"; H’ Nguyệt Ayũn → "H’ Nguyệt"). Trùng tên thì thêm chữ cho phân biệt.
 function nameForms(full){
  const w=String(full||'').trim().replace(/\s+/g,' ').split(' ');if(!w[0])return ['?'];
  const lone=/^(y|h['’‘ʼ`´]?)$/i.test(w[0]),joined=/^(h['’‘ʼ`´]|y[-.])./i.test(w[0]),n=lone&&w.length>1?2:joined?1:0;
  if(n){const own=w.slice(0,n).join(' '),clan=w.slice(n);return [own,...(clan.length?[own+' '+clan.map(x=>x[0]+'.').join(''),own+' '+clan.join(' ')]:[])];}
  const last=w.at(-1),mid=w.at(-2);
  return w.length<2?[last]:[last,mid+' '+last,...(w.length>2?[w[0][0]+'. '+mid+' '+last]:[]),w.join(' ')];
 }
 function shortNames(students){
  const rows=students.map(s=>({s,forms:nameForms(s.full_name),i:0}));
  for(let pass=0;pass<4;pass++){const n=new Map();for(const r of rows)n.set(r.forms[r.i],(n.get(r.forms[r.i])||0)+1);let moved=false;for(const r of rows)if(n.get(r.forms[r.i])>1&&r.i<r.forms.length-1){r.i++;moved=true;}if(!moved)break;}
  const n=new Map();for(const r of rows)n.set(r.forms[r.i],(n.get(r.forms[r.i])||0)+1);
  return new Map(rows.map(r=>[r.s.id,n.get(r.forms[r.i])>1?r.forms[0]+' '+String(r.s.student_code||'').slice(-3):r.forms[r.i]]));
 }

 /* ---------- Hôm nay ---------- */
 let sessionsLoading=null;
 function todaySessions(c){if(!sessionsLoading)sessionsLoading=loadSessions(c).finally(()=>{sessionsLoading=null;});return sessionsLoading;}
 async function loadSessions(c){
  if(c.offline)return [];
  const rows=await data(sb().from('v4_sessions').select('id,class_code,period_no,lesson_date,subject,ended_at').eq('teacher_id',c.user.id).eq('lesson_date',today()));
  if(!rows.length){rememberSessions([]);return [];}
  // Máy chủ tính tiết nào đã điểm danh đủ sĩ số, đã đánh giá; ghi vài em mà chưa bấm Xong thì chưa tính là xong.
  const done=new Map((await completion(c,'',today(),today(),'own')).map(r=>[r.id,r]));
  const out=rows.map(r=>({...r,attendance:finished(done.get(r.id)),reviewed:!!done.get(r.id)?.review_confirmed}));rememberSessions(out);return out;
 }
 const finished=r=>!!r&&(r.attendance_state==='confirmed'||r.attendance_state==='legacy_unknown'&&+r.confirmed>0);
 async function completion(c,cls,d1,d2,scope='class'){return (await data(sb().rpc('v4_report_completion',{y:c.year,c:cls,d1,d2,scope_kind:scope})))?.completion||[];}
 async function openAlerts(c,cls){const rows=await data(sb().rpc('v4_open_alerts',{y:c.year,c:cls}));return rows||[];}

 /* ---------- Trong tiết ---------- */
 const envelope=(c,l)=>({id:l.id||crypto.randomUUID(),school_year:l.school_year||c.year,class_code:l.class_code,lesson_date:l.lesson_date,period_no:+l.period_no,subject:l.subject,timetable_version_id:l.timetable_version_id??(c.version?.id==null?null:String(c.version.id)),source:l.source||'tkb',override_reason:l.override_reason||'',teacher_id:c.user.id});
 // Ghi qua hàng chờ rồi gửi ngay bằng chính bộ áp dụng của offline-runtime.js.
 async function durable(kind,lesson,payload={},base=null){
  const O=off();if(!O)throw Error('Thiếu bộ lưu tạm. Tải lại trang.');
  await checkDay();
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
 const classMemory=new Map();
 async function fetchClass(c,cls){
  const [students,layout,seats]=await Promise.all([
   data(sb().from('v4_students').select('id,student_code,full_name,gender,active').eq('school_year',c.year).eq('class_code',cls).order('full_name')),
   data(sb().from('v4_layouts').select('desk_counts,is_confirmed,updated_at,rotation_config').eq('school_year',c.year).eq('class_code',cls).maybeSingle()),
   data(sb().from('v4_seats').select('group_no,desk_no,seat_no,student_id').eq('school_year',c.year).eq('class_code',cls))]);
  const value={students,rotation:layout?.rotation_config||null,layout:layout?.desk_counts||[4,4,4,4],confirmed:layout?.is_confirmed===true,seats,at:Date.now()};
  classMemory.set(c.year+'|'+cls,value);try{await off()?.cachePut('v7-class:'+c.year+'|'+cls,value);}catch{}
  return value;
 }
 // Danh sách lớp, sơ đồ: trả bản đã lưu ngay (bộ nhớ hoặc máy), làm mới ngầm; onUpdate nhận bản mới nếu khác.
 async function classData(c,lesson,{onUpdate}={}){
  const cls=lesson.class_code,key=c.year+'|'+cls;
  let saved=classMemory.get(key)||null;
  if(!saved){saved=await off()?.cacheGet('v7-class:'+key).catch(()=>null)||null;if(saved)classMemory.set(key,saved);}
  if(saved){
   if(Date.now()-(saved.at||0)>60000)fetchClass(c,cls).then(fresh=>{if(onUpdate&&JSON.stringify([fresh.students,fresh.rotation,fresh.layout,fresh.seats,fresh.confirmed])!==JSON.stringify([saved.students,saved.rotation,saved.layout,saved.seats,saved.confirmed]))onUpdate(fresh);}).catch(()=>{});
   return saved;
  }
  return fetchClass(c,cls);
 }
 function prefetchClasses(c,classes){for(const cls of new Set(classes))if(!classMemory.has(c.year+'|'+cls))classData(c,{class_code:cls}).catch(()=>{});}
 async function lessonState(session){
  if(!session?.id||session._pending)return {attendance:[],state:null,review:null,observations:[]};
  const [attendance,state,review,observations]=await Promise.all([
   data(sb().from('v4_attendance').select('*').eq('session_id',session.id)),
   data(sb().rpc('v4_attendance_state',{sess:session.id})),
   data(sb().from('v4_lesson_reviews').select('*').eq('session_id',session.id).maybeSingle()).catch(()=>null),
   data(sb().from('v4_observations').select('*').eq('session_id',session.id).is('withdrawn_at',null)).catch(()=>[])]);
  return {attendance,state,review,observations};
 }
 // Ghi kiểu "lưu trên máy trước": thao tác vào hàng chờ đã mã hóa (IndexedDB) rồi trả về ngay;
 // bộ gửi ngầm đẩy lên máy chủ bằng chính bộ áp dụng/kiểm xung đột của offline-runtime.js.
 let pumping=null,again=0,retryTimer=0;
 function pump(){
  if(pumping){again++;return pumping;}
  clearTimeout(retryTimer);
  pumping=(async()=>{
   let stuck=0;
   for(let pass=0;pass<60;pass++){
    if(navigator.onLine===false)return 'offline';
    const before=(await off().list().catch(()=>[])).filter(o=>o.userId===cache?.user?.id&&o.state!=='blocked').map(o=>o.id+':'+o.attempts).join(',');
    if(!before)return 'empty';
    try{await off().flush({force:true});}catch{}
    const after=(await off().list().catch(()=>[])).filter(o=>o.userId===cache?.user?.id&&o.state!=='blocked').map(o=>o.id+':'+o.attempts).join(',');
    if(!after)return 'empty';
    // Không thay đổi gì sau một lượt gửi: có thể đang có lượt gửi khác chạy hoặc mạng yếu; thử lại vài lần rồi nghỉ.
    if(after===before){if(++stuck>=3){setNet('weak');return 'stuck';}await sleep(400*stuck);}else stuck=0;
    await sleep(100);
   }
   return 'more';
  })().then(async state=>{
   const blocked=(await off().list().catch(()=>[])).filter(o=>o.userId===cache?.user?.id&&o.state==='blocked');
   // Máy chủ báo danh sách lớp đã đổi: lấy ngay danh sách mới để lần điểm danh lại không dùng bản cũ trên máy.
   for(const o of blocked)if(o.kind==='confirm'&&!rosterSeen.has(o.id)&&/^Danh sách học sinh/.test(o.error||'')&&cache){
    rosterSeen.add(o.id);const cls=o.lesson.class_code;
    try{const value=await fetchClass(cache,cls);window.dispatchEvent(new CustomEvent('v7:class-changed',{detail:{cls,value}}));}catch{rosterSeen.delete(o.id);}
   }
   window.dispatchEvent(new CustomEvent('v7:pump-idle',{detail:{blocked,state}}));
   return state;
  }).finally(()=>{
   pumping=null;
   // Có thao tác mới trong lúc đang gửi, hoặc còn việc mà mạng chưa ổn: tự gửi tiếp (giãn dần, tối đa 30 giây).
   if(again){again=0;setTimeout(pump,0);}
   else off().list().then(rows=>{if(rows.some(o=>o.userId===cache?.user?.id&&o.state!=='blocked')&&navigator.onLine!==false){retryTimer=setTimeout(pump,Math.min(30000,3000*(1+(pump.backoff=(pump.backoff||0)+1))));}else pump.backoff=0;}).catch(()=>{});
  });
  return pumping;
 }
 // Điểm danh lại đã được máy chủ nhận: lần "Xong" cũ của cùng tiết đang báo lỗi không còn ý nghĩa, bỏ khỏi máy.
 const rosterSeen=new Set(),lessonOf=o=>[o.userId,o.lesson.school_year,o.lesson.class_code,o.lesson.lesson_date,o.lesson.period_no].join('|');
 addEventListener('tranphu:sync-applied',async e=>{
  const op=e.detail?.op;if(op?.kind!=='confirm')return;
  for(const o of await pendingOps())if(o.kind==='confirm'&&o.state==='blocked'&&o.id!==op.id&&lessonOf(o)===lessonOf(op))await off().discard(o.id).catch(()=>{});
 });
 async function queue(kind,lesson,payload={},base=null){
  const O=off();if(!O)throw Error('Thiếu bộ lưu tạm. Tải lại trang.');
  await checkDay();
  const queued=await O.run(kind,lesson,payload,base,async()=>{throw Object.assign(Error('queued'),{retryable:true});},{queue:true});
  setTimeout(pump,0);
  return queued.op;
 }
 // Chờ máy chủ xác nhận một thao tác (không chặn giao diện).
 function ack(id,ms=120000){
  return new Promise(resolve=>{
   let done=false,timer=0,poll=0;
   const finish=v=>{if(done)return;done=true;removeEventListener('tranphu:sync-applied',on);clearInterval(poll);clearTimeout(timer);resolve(v);};
   const on=e=>{if(e.detail?.op?.id===id)finish(e.detail.result);};
   const check=async()=>{const v=await off()?.cacheGet('ack:'+id).catch(()=>null);if(v)finish(v);};
   addEventListener('tranphu:sync-applied',on);check();poll=setInterval(check,2000);timer=setTimeout(()=>finish(null),ms);
  });
 }
 // Tương thích: chờ tối đa vài giây, quá thì trả "đang chờ gửi".
 async function durable(kind,lesson,payload={},base=null){const op=await queue(kind,lesson,payload,base);const result=await Promise.race([ack(op.id),sleep(4000).then(()=>null)]);return result?{result,op}:{pending:true,op};}
 // Các tiết hôm nay đã mở (để biết khi vào lại tiết cần tải dữ liệu đã ghi).
 // Lưu cả trên máy (theo ngày) để mở lại ứng dụng vẫn biết tiết nào đã mở.
 let sessionsMemory=null;
 function rememberSessions(rows){sessionsMemory={day:today(),user:cache?.user?.id,rows};try{off()?.cachePut('v7-sessions',sessionsMemory);}catch{}}
 addEventListener('tranphu:sync-applied',e=>{const s=e.detail?.result?.session;if(!s?.id||!sessionsMemory||s.lesson_date!==sessionsMemory.day)return;if(!sessionsMemory.rows.some(r=>r.id===s.id))rememberSessions([...sessionsMemory.rows,{id:s.id,class_code:s.class_code,period_no:s.period_no,lesson_date:s.lesson_date,subject:s.subject,ended_at:s.ended_at||null,attendance:false}]);});
 // Các tiết hôm nay theo lần tải gần nhất trên máy này (dùng khi mất mạng).
 async function savedSessions(){const m=sessionsMemory||await off()?.cacheGet('v7-sessions').catch(()=>null);return m&&m.day===today()&&m.user===cache?.user?.id?m.rows:[];}
 // undefined: chưa biết; null: tiết mới hôm nay; object: tiết đã mở trước đó.
 async function knownSession(lesson){
  const pick=m=>m.rows.find(r=>r.class_code===lesson.class_code&&+r.period_no===+lesson.period_no)||null;
  if(sessionsMemory&&sessionsMemory.day===lesson.lesson_date&&sessionsMemory.user===cache?.user?.id)return pick(sessionsMemory);
  // Bản lưu trên máy trong ngày có trước thì dùng ngay (không đợi mạng); chưa có thì đợi lần tải đang chạy tối đa 2,5 giây.
  const saved=await off()?.cacheGet('v7-sessions').catch(()=>null);
  if(saved&&saved.day===lesson.lesson_date&&saved.user===cache?.user?.id){if(!sessionsMemory)sessionsMemory=saved;return pick(saved);}
  if(sessionsLoading){const got=await Promise.race([sessionsLoading.then(()=>true,()=>false),sleep(2500).then(()=>false)]);if(got&&sessionsMemory)return pick(sessionsMemory);}
  return undefined;
 }
 // Gỡ ghi nhận nhầm: bản gốc và lý do vẫn giữ trong lịch sử của máy chủ (v4_withdraw_observation).
 const withdraw=(lesson,row)=>queue('withdrawal',lesson,{id:row.id,student_id:row.student_id,behavior_code:row.behavior_code,reason:'Chạm nhầm',expected_at:row.edited_at||row.observed_at});
 async function pendingOps(){try{return await off()?.list()||[];}catch{return [];}}

 /* ---------- TKB ---------- */
 async function ppct(c,rows){
  if(!window.TranPhuPersonalPpct)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/assets/personal-ppct.js?v=113';s.onload=resolve;s.onerror=()=>reject(Error('Chưa tải được PPCT.'));document.head.append(s);});
  const context={userId:c.user.id,client:sb(),year:c.year,profile:c.profile,timetableVersion:c.version,timetableEntries:c.entries,classes:myClasses(c),homeroomClasses:homeroom(c)};
  const report=await window.TranPhuPersonalPpct.enrich({sessions:[],scheduled:rows.map(r=>({...r,version:{id:c.version?.id},version_id:c.version?.id,timetable_version_id:c.version?.id,source:'tkb'}))},context);
  return report.scheduled||[];
 }

 // Bài dạy nhiều tiết thì ghi rõ tiết thứ mấy, để hai tiết không hiện y hệt nhau.
 const lessonPart=p=>p?.title&&p.parts>1&&p.part?'tiết '+p.part+'/'+p.parts:'';
 const lessonName=p=>p?.title?p.title+(lessonPart(p)?' ('+lessonPart(p)+')':''):'';

 /* ---------- Bài đã dạy (module41) ---------- */
 async function lessonPpct(session){if(!session?.id||session._pending)return null;return data(sb().from('v4_session_ppct').select('*').eq('session_id',session.id).maybeSingle()).catch(()=>null);}
 async function confirmPpct(session,label,plan){return data(sb().rpc('v4_confirm_session_ppct',{sess:session.id,label,plan:plan||null}));}

 // "Đã dạy bài này" bấm lúc mạng yếu: giữ trên máy, gửi khi máy chủ đã có tiết. Chỉ gồm lớp, tiết, tên bài.
 const taughtKey=()=>'v7-taught:'+(cache?.user?.id||'');
 const readTaught=()=>{try{return JSON.parse(localStorage.getItem(taughtKey())||'[]');}catch{return [];}};
 const writeTaught=rows=>{try{rows.length?localStorage.setItem(taughtKey(),JSON.stringify(rows)):localStorage.removeItem(taughtKey());}catch{}};
 const taughtId=x=>[x.year,x.class_code,x.lesson_date,x.period_no].join('|');
 function queueTaught(c,lesson,label){const item={year:c.year,class_code:lesson.class_code,lesson_date:lesson.lesson_date,period_no:+lesson.period_no,label};writeTaught([...readTaught().filter(x=>taughtId(x)!==taughtId(item)),item]);sendTaught();}
 let sendingTaught=null;
 function sendTaught(){
  if(sendingTaught||!cache||navigator.onLine===false||!readTaught().length)return sendingTaught;
  sendingTaught=(async()=>{for(const x of readTaught()){
   const drop=()=>writeTaught(readTaught().filter(y=>!(taughtId(y)===taughtId(x)&&y.label===x.label)));
   try{
    const row=await data(sb().from('v4_sessions').select('id').eq('teacher_id',cache.user.id).eq('school_year',x.year).eq('class_code',x.class_code).eq('lesson_date',x.lesson_date).eq('period_no',x.period_no).maybeSingle());
    if(!row){if(x.lesson_date===today())continue;throw Error('Đã qua ngày học.');}
    await confirmPpct(row,x.label,x.label);drop();
   }catch(error){if(isRetryable(error))break;drop();window.dispatchEvent(new CustomEvent('v7:notice',{detail:{text:'Chưa lưu được "Đã dạy bài này" tiết '+x.period_no+' lớp '+x.class_code+': '+plain(error)}}));}
  }})().finally(()=>{sendingTaught=null;});
  return sendingTaught;
 }
 addEventListener('v7:pump-idle',()=>sendTaught());addEventListener('v7:boot-refreshed',()=>sendTaught());addEventListener('online',()=>setTimeout(sendTaught,1500));

 /* ---------- Xếp chỗ (module40: giao dịch nguyên tử + kiểm phiên bản) ---------- */
 async function seating(c,cls){return data(sb().rpc('v4_get_seating_workspace',{y:c.year,c:cls}));}
 // Sơ đồ vừa đổi: bỏ bản lưu cũ của lớp để màn Trong tiết lấy sơ đồ mới.
 async function dropClass(c,cls){const key=c.year+'|'+cls;classMemory.delete(key);try{await off()?.cacheRemove('v7-class:'+key);}catch{}}
 async function applySeating(c,cls,revision,changes,undoOf=null){const result=await data(sb().rpc('v4_apply_seating_change',{y:c.year,c:cls,p_action_id:crypto.randomUUID(),p_expected_revision:revision,p_changes:undoOf?null:changes,p_undo_of:undoOf}));await dropClass(c,cls);return result;}
 async function confirmLayout(c,cls){const result=await data(sb().rpc('v4_confirm_layout',{y:c.year,c:cls}));await dropClass(c,cls);return result;}

 /* ---------- Báo cáo ---------- */
 async function calendar(c){const rows=await data(sb().from('tkb_school_calendars').select('school_year,semester1_start,semester2_start').eq('school_year',c.year)).catch(()=>[]);return rows?.[0]||null;}
 async function attendanceReport(c,cls,d1,d2){return data(sb().rpc('v4_attendance_report',{y:c.year,c:cls,d1,d2}));}
 async function observationsRange(c,cls,d1,d2){return readAll(()=>sb().from('v4_observations').select('student_id,category,behavior_code,observed_at,session_id').eq('school_year',c.year).eq('class_code',cls).is('withdrawn_at',null).gte('observed_at',d1+'T00:00:00+07:00').lt('observed_at',addDays(d2,1)+'T00:00:00+07:00').order('observed_at'));}

 async function feedback(name,text){return data(sb().rpc('v4_submit_feedback',{p_sender_name:name,p_sender_role:'Giáo viên',p_contact_info:'',p_category:'other',p_content:text}));}

 window.V7Api=Object.freeze({today,nowMinutes,addDays,dayNo,weekStart,dm,dmy,weekday,minutes,plain,session,signIn,signOut,changePassword,boot,ctx,homeroom,myClasses,plan,timeOf,todaySessions,openAlerts,envelope,durable,classData,lessonState,pendingOps,ppct,feedback,client:sb,accounts,lessonPpct,confirmPpct,seating,applySeating,confirmLayout,calendar,attendanceReport,completion,finished,observationsRange,discard:id=>off().discard(id),queue,pump,ack,shortNames,withdraw,reloadAll,queueTaught,saveLesson,lessonPart,lessonName,savedSessions,viewGet,viewPut,dropClass,knownSession,prefetchClasses,net:()=>net});
})();
