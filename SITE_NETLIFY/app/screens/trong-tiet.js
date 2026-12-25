/* Bản 7 — Trong tiết: 1 · Điểm danh, 2 · Đánh giá tiết.
   "Lưu trên máy trước": mọi thao tác vào hàng chờ đã mã hóa rồi hiện ngay, bộ gửi ngầm đẩy lên máy chủ bằng
   chính bộ áp dụng của offline-runtime.js (kiểm xung đột, khóa ngày, không ghi bù). Không chờ mạng để đi tiếp.
   Luồng nhanh nhất: Vào tiết → Xong (cả lớp có mặt) → chạm 1 nhãn đánh giá = lưu và xong tiết. */
(()=>{'use strict';
 const {esc,setTop,go,toast}=window.V7,api=window.V7Api;
 const LABEL={absent:'Vắng',late:'Muộn',excused:'Có phép',present:'Có mặt'};
 const RATINGS=[['positive','Rất tốt'],['adequate','Tốt'],['reminder','Bình thường'],['support','Cần chú ý']];
 const CATS=[['positive','Tích cực'],['concern','Cần nhắc'],['health','Sức khỏe']];
 const perPage=()=>innerWidth>=1024?5:innerWidth>=600?3:2;
 const $title=document.getElementById('title');
 window.V7.register('tiet',{full:true,tab:'hom-nay',async render(view,params,c,{isCurrent}){
  const lesson={class_code:params.c||'',period_no:+params.p||0,subject:params.s||'',lesson_date:params.d||''};
  const time=api.timeOf(c,lesson.period_no),title='Tiết '+lesson.period_no+' · '+lesson.class_code;
  const headSub=(size=0)=>(time?time.start+'–'+time.end+' · ':'')+api.dm(lesson.lesson_date)+(size?' · Sĩ số '+size:'');
  let up=()=>go('hom-nay');
  setTop({title:title+' · '+lesson.subject,sub:headSub(),back:()=>up()});
  const fail=text=>{view.innerHTML='<div class="card empty-state"><p>'+esc(text)+'</p><a class="btn" href="#/hom-nay">Về Hôm nay</a></div>';};
  if(c.admin)return fail('Tài khoản quản trị không điểm danh hay nhận xét thay giáo viên.');
  if(lesson.lesson_date!==api.today())return fail('Chỉ ghi nhận tiết học trong ngày hôm nay. Tiết đã qua xem trong Báo cáo.');
  const day=api.dayNo(lesson.lesson_date),code=c.profile?.teacher_code||'';
  const inTkb=c.entries.some(e=>e.teacher_code===code&&code&&+e.day_no===day&&+e.period_no===lesson.period_no&&e.class_code===lesson.class_code&&e.subject===lesson.subject&&(!e.status||e.status==='Học'));
  if(!inTkb)return fail('Tiết này không có trong TKB của bạn hôm nay. Nếu cần ghi tiết ngoài TKB, vào Tôi → Công cụ chuyên sâu.');

  // Luân chuyển chỗ hằng tuần (v108): chiếu sơ đồ gốc theo ngày học.
  const project=raw=>{if(!raw.confirmed||!raw.rotation?.enabled||!window.TranPhuSeatingRotation)return raw;const x=window.TranPhuSeatingRotation.project(raw.layout,raw.seats,raw.rotation,lesson.lesson_date);return {...raw,seats:x.seats,order:x.order};};
  // 1. Mở tiết: lưu trên máy ngay, không chờ máy chủ. Lấy danh sách/sơ đồ lớp từ bản đã lưu (đã tải sẵn ở Hôm nay).
  const known=await api.knownSession(lesson); // undefined: chưa biết; null: tiết mới hôm nay; object: tiết đã mở trước đó
  // Tiết chưa tới giờ (sớm hơn 15 phút) và chưa mở: hỏi trước, vì vào tiết là máy chủ ghi nhận tiết đã mở.
  if(!known&&time&&api.nowMinutes()<time.startMin-15&&!(await api.pendingOps()).some(o=>o.kind==='open'&&o.userId===c.user.id&&o.lesson.class_code===lesson.class_code&&o.lesson.lesson_date===lesson.lesson_date&&+o.lesson.period_no===lesson.period_no)){
   if(!isCurrent())return;
   view.innerHTML='<div class="card empty-state"><p><b>Tiết '+esc(lesson.period_no)+' bắt đầu lúc '+esc(time.start)+'.</b></p><p>Bạn muốn mở tiết ngay bây giờ?</p><button type="button" id="openEarly" class="btn primary block">Mở tiết</button><a class="btn block" style="margin-top:10px" href="#/hom-nay">Về Hôm nay</a></div>';
   await new Promise(resolve=>{view.querySelector('#openEarly').onclick=resolve;});
   if(!isCurrent())return;
  }
  let openOp,cls;
  try{[openOp,cls]=await Promise.all([api.queue('open',api.envelope(c,lesson)),api.classData(c,lesson,{onUpdate:fresh=>{cls=project(fresh);setPeople();if(isCurrent())paint();}})]);}
  catch(error){if(isCurrent())window.V7.errorView(view,error);return;}
  if(!isCurrent())return;
  cls=project(cls);
  let session=known||{...openOp.lesson,_pending:true};
  const env=()=>api.envelope(c,session);
  const lessonKey='v7-lesson:'+c.year+'|'+lesson.class_code+'|'+lesson.lesson_date+'|'+lesson.period_no;
  const server=new Map(),local=new Map(),lastOp=new Map(),opStarted=new Map(),chains=new Map();
  let roster=new Set(),people=[],names=new Map();
  let review=null,reviewOp=null,observations=[],taught=null,planned=null,plannedPart='',taughtOn=false,typed=null;
  let ready=known===null,loadError='',readOnly=!!session.ended_at;
  let mode='absent',page=0,cat='positive',editTaught=false,leaving=false,partial=false;
  // Mỗi bước vào sâu là một nấc lịch sử, nên nút Back của điện thoại lùi đúng một bước: nhãn → chọn em → đánh giá → điểm danh → Hôm nay.
  const here=location.hash,start={step:params.b==='2'?2:1,notesOpen:false,picked:null,n:0};
  let {step,notesOpen,picked,n:depth}=history.state?.v7tiet||start;
  const place=next=>{({step,notesOpen,picked,n:depth}=next);editTaught=false;paint();};
  function deeper(next){const to={step,notesOpen,picked,...next,n:depth+1};history.pushState({v7tiet:to},'',here);place(to);}
  function back(count,next){if(depth>=count)history.go(-count);else place({step,notesOpen,picked,...next,n:0});}
  up=()=>{if(picked)return back(1,{picked:null});if(notesOpen)return back(1,{notesOpen:false});if(step===2&&start.step===1)return back(1,{step:1});leave();};
  // Rời tiết: bỏ các nấc đã thêm để Back ở Hôm nay không quay lại từng bước cũ.
  function leave(){
   const out=()=>location.replace('#/hom-nay');if(!depth)return out();
   leaving=true;let done=false;const once=()=>{if(done)return;done=true;removeEventListener('popstate',once);out();};
   addEventListener('popstate',once);setTimeout(once,400);history.go(-depth);
  }
  const onPop=()=>{if(!leaving&&isCurrent()&&location.hash===here)place(history.state?.v7tiet||start);};
  function setPeople(state){
   roster=new Set([...(state?.roster_ids||[...roster]),...cls.students.filter(s=>s.active!==false).map(s=>s.id)]);
   people=cls.students.filter(s=>roster.has(s.id));names=api.shortNames(people);for(const s of people)c.names.set(s.id,s.full_name);
  }
  setPeople();
  const gone=new Set(); // ghi nhận đã gỡ, kể cả khi máy chủ chưa nhận
  const same=o=>o.lesson.school_year===c.year&&o.lesson.class_code===lesson.class_code&&o.lesson.lesson_date===lesson.lesson_date&&+o.lesson.period_no===lesson.period_no;
  for(const op of (await api.pendingOps()).filter(o=>o.userId===c.user.id&&same(o))){
   if(op.kind==='attendance'){local.set(op.payload.student_id,{status:op.payload.status});lastOp.set(op.payload.student_id,op.id);opStarted.set(op.id,op.createdAt?Date.parse(op.createdAt)||Date.now():Date.now());}
   if(op.kind==='review')reviewOp=op;
   if(op.kind==='observation')observations.push({...op.payload,id:op.id,observed_at:new Date(op.createdAt).toISOString(),_pending:true});
   if(op.kind==='withdrawal')gone.add(op.payload.id);
  }
  observations=observations.filter(o=>!gone.has(o.id));
  const status=id=>local.get(id)?.status||server.get(id)?.status||'present';
  const marked=()=>people.filter(s=>status(s.id)!=='present');
  const count=k=>people.filter(s=>status(s.id)===k).length;
  function applyState(state,{fromCache=false}={}){
   for(const a of state.attendance||[])server.set(a.student_id,a);
   if(state.state)setPeople(state.state);
   if(state.review&&!reviewOp)review=state.review;
   const ids=new Set(observations.map(o=>o.id));for(const o of state.observations||[])if(!ids.has(o.id)&&!gone.has(o.id))observations.push(o);
   if(state.state)lastState=state.state;
   if(!fromCache)saveLocal();
  }
  let lastState=null,saveTimer=0;
  // Giữ bản sao dữ liệu đã được máy chủ xác nhận của tiết này, để vào lại khi mạng yếu vẫn làm tiếp được.
  function saveLocal(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{try{api.saveLesson(lessonKey,{attendance:[...server.values()],state:lastState,review,observations:observations.filter(o=>!o._pending&&!String(o.id).startsWith('tmp-'))});}catch{}},400);}
  // 2. Tiết đã mở trước đó: cần dữ liệu đã ghi (để không ghi đè). Tải ngay nếu đã biết mã tiết, chưa biết thì đợi máy chủ xác nhận mở tiết.
  async function loadState(){
   try{
    const target=session.id&&!session._pending?session:navigator.onLine===false||c.offline?null:(await api.ack(openOp.id,8000))?.session;
    if(!target)throw Object.assign(Error('Mạng yếu: chưa tải được dữ liệu đã ghi của tiết.'),{retryable:true});
    session={...session,...target,_pending:false};readOnly=!!session.ended_at;
    const [state,ppct]=await Promise.all([api.lessonState(session),api.lessonPpct(session)]);
    applyState(state);taught=ppct;ready=true;partial=false;loadError='';
   }catch(error){
    const saved=await window.TranPhuOffline?.cacheGet(lessonKey).catch(()=>null);
    if(saved){applyState(saved,{fromCache:true});ready=true;loadError='Đang dùng dữ liệu đã lưu trên máy của tiết này.';}
    // Mất mạng, máy này chưa có phần đã ghi: vẫn cho ghi. Nếu máy khác đã ghi khác đi, máy chủ không ghi đè mà giữ lại để kiểm tra.
    else if(navigator.onLine===false||window.TranPhuOffline?.retryable(error)){ready=true;partial=true;loadError=known?'Chưa tải được phần đã ghi trước đó của tiết này. Chỉ ghi phần còn thiếu.':'';}
    else loadError=api.plain(error);
   }
   if(isCurrent())paint();
  }
  if(!ready)loadState();
  // Bài theo PPCT để đánh dấu "Đã dạy bài này" (tải ngầm).
  api.ppct(c,[{...lesson,day_no:day}]).then(rows=>{planned=rows?.[0]?.ppct?.title||'';plannedPart=api.lessonPart(rows?.[0]?.ppct);if(isCurrent()&&step===2&&!editTaught)paint();}).catch(()=>{planned='';});
  // Máy chủ xác nhận từng thao tác: cập nhật bản gốc, không vẽ lại cả màn nếu không cần.
  const onApplied=e=>{
   const {op,result}=e.detail||{};if(!op||!result||!same(op)||!isCurrent())return;
   if(result.session?.id){const wasPending=session._pending;session={...session,...result.session,_pending:false};if(partial){partial=false;loadState();}if(wasPending&&known===null&&!taught)api.lessonPpct(session).then(p=>{taught=p;}).catch(()=>{});}
   if(result.attendance){server.set(result.attendance.student_id,result.attendance);if(lastOp.get(result.attendance.student_id)===op.id){lastOp.delete(result.attendance.student_id);if(local.get(result.attendance.student_id)?.status===result.attendance.status)local.delete(result.attendance.student_id);}}
   for(const r of result.attendanceRows||[])server.set(r.student_id,r);
   if(result.review&&reviewOp?.id===op.id){review=result.review;reviewOp=null;}
   if(result.observation){const at=observations.findIndex(o=>o.id===op.id);if(at>=0)observations[at]=result.observation;}
   if(result.withdrawnObservation)gone.add(result.withdrawnObservation.id);
   opStarted.delete(op.id);syncPill();saveLocal();
  };
  // Máy chủ báo danh sách lớp đã đổi khi đang ở trong tiết: hiện danh sách mới để giáo viên xem lại rồi bấm Xong.
  const onClass=e=>{if(e.detail?.cls!==lesson.class_code||!isCurrent())return;cls=project(e.detail.value);roster=new Set();setPeople(lastState);if(session.id&&!session._pending)loadState();else paint();};
  addEventListener('v7:class-changed',onClass);
  addEventListener('tranphu:sync-applied',onApplied);addEventListener('popstate',onPop);
  const cleanup=()=>{removeEventListener('tranphu:sync-applied',onApplied);removeEventListener('popstate',onPop);removeEventListener('v7:class-changed',onClass);removeEventListener('hashchange',cleanup);clearInterval(ticker);document.body.classList.remove('fit');};
  addEventListener('hashchange',cleanup);
  const ticker=setInterval(()=>{if(!isCurrent())return cleanup();syncPill();},1000);
  // Chỉ báo "chờ gửi" khi mất mạng hoặc gửi lâu hơn 4 giây; bình thường giáo viên không phải đợi gì.
  function syncPill(){
   const el=view.querySelector('#syncPill');if(!el)return;
   const waiting=[...opStarted.values()],slow=waiting.filter(t=>Date.now()-t>4000).length;
   el.hidden=!(waiting.length&&(navigator.onLine===false||slow));
   el.textContent='Đã lưu trên máy · chờ gửi '+waiting.length+' thao tác';
  }
  const track=op=>{opStarted.set(op.id,Date.now());return op;};

  function seatHtml(s){if(!s)return '<span class="seat empty" aria-hidden="true"><small>Trống</small></span>';const k=status(s.id);return `<button type="button" class="seat ${k==='present'?'':k}" data-st="${s.id}" aria-label="${esc(s.full_name)}: ${LABEL[k]}" ${ready&&!readOnly?'':'disabled'}><b>${esc(names.get(s.id))}</b><small>${k==='present'?(server.has(s.id)?'Có mặt':'&nbsp;'):LABEL[k]}</small></button>`;}
  function mapHtml(){
   const byId=new Map(people.map(s=>[s.id,s])),seated=new Set();
   const groupsCount=Array.isArray(cls.layout)?cls.layout.length:0;
   if(!cls.seats.length||!groupsCount)return '<p class="note">Lớp chưa có sơ đồ chỗ ngồi; hiện theo tên.</p><div class="desks" style="grid-template-columns:repeat(3,1fr);display:grid">'+people.map(seatHtml).join('')+'</div>';
   const n=perPage(),pages=Math.ceil(groupsCount/n);if(page>=pages)page=0;
   const from=page*n,groups=[];
   for(let i=from+1;i<=Math.min(groupsCount,from+n);i++){const g=cls.order?.[i-1]||i;
    const desks=+cls.layout[g-1]||0,rows=[];
    for(let d=desks;d>=1;d--){const at=k=>{const seat=cls.seats.find(x=>x.group_no===g&&x.desk_no===d&&x.seat_no===k),s=seat&&byId.get(seat.student_id);if(s)seated.add(s.id);return s;};rows.push('<div class="desk">'+seatHtml(at(1))+seatHtml(at(2))+'</div>');}
    groups.push('<div class="group"><h3>Tổ '+g+'</h3><div class="desks">'+rows.join('')+'</div></div>');
   }
   for(const seat of cls.seats)seated.add(seat.student_id);
   const loose=people.filter(s=>!seated.has(s.id));
   const pager=pages>1?'<div class="pager" role="group" aria-label="Chọn tổ">'+Array.from({length:pages},(_,i)=>{const a=i*n+1,b=Math.min(groupsCount,a+n-1);return `<button type="button" data-page="${i}" aria-pressed="${i===page}">${cls.order?'Dãy':'Tổ'} ${a===b?a:a+'–'+b}</button>`;}).join('')+'</div>':'';
   return pager+'<div class="groups cols-'+Math.min(n,groups.length)+'" style="grid-template-columns:repeat('+groups.length+',1fr)">'+groups.join('')+'</div><p class="teacher-desk">Bàn giáo viên'+(cls.confirmed?'':' · sơ đồ chưa chốt')+'</p>'+(loose.length?'<h3 class="small muted">Chưa có chỗ</h3><div class="desks" style="display:grid;grid-template-columns:repeat(3,1fr)">'+loose.map(seatHtml).join('')+'</div>':'');
  }
  const obsFor=id=>observations.filter(o=>o.student_id===id);
  const reviewNow=()=>reviewOp?{rating:reviewOp.payload.rating_code}:review;
  // Ghi nhận riêng: lưới tên cả lớp → chạm 1 em → chạm nhãn. Mỗi bước gói trong một màn hình, không phải gõ tìm.
  function notesHtml(){
   const who=picked&&people.find(s=>s.id===picked);
   if(!who)return `<h2 class="fit-title">Chọn học sinh</h2><div class="name-grid${innerWidth<768&&people.length>32?' dense':''}" style="grid-template-columns:repeat(${innerWidth>=768?8:people.length>32?5:4},minmax(0,1fr))">${people.map(s=>{const n=obsFor(s.id).length;return `<button type="button" data-pick="${s.id}" class="${n?'has':''}" aria-label="${esc(s.full_name)}${n?', đã ghi '+n:''}">${esc(names.get(s.id))}</button>`;}).join('')}</div>`;
   const items=c.behaviors.filter(b=>b.category===cat);
   return `<div class="who"><b>${esc(who.full_name)}</b><button type="button" class="btn small ghost" data-pick="${who.id}">Em khác</button></div>
    <div class="seg" role="group" aria-label="Loại ghi nhận">${CATS.map(([k,t])=>`<button type="button" data-tab-cat="${k}" aria-pressed="${cat===k}">${t}</button>`).join('')}</div>
    <div class="label-grid">${items.map(b=>{const done=obsFor(who.id).find(o=>o.behavior_code===b.behavior_code),mine=!done||done.created_by===c.user.id;return `<button type="button" class="chip ${cat}" data-beh="${esc(b.behavior_code)}" data-cat="${cat}" aria-pressed="${!!done}" ${readOnly||!mine?'disabled':''}>${done?'✓ ':''}${esc(b.behavior_code)}</button>`;}).join('')}</div><p class="hint" style="margin-top:10px">Chạm để ghi, chạm lại để gỡ.</p>`;
  }
  // Một dòng "Bài đã dạy": chạm để đánh dấu theo PPCT, bấm Sửa nếu dạy bài khác.
  function taughtHtml(){
   if(editTaught)return `<div class="line"><label class="field" style="flex:1;margin:0"><span class="sr">Tên bài đã dạy</span><input id="taughtLabel" maxlength="300" placeholder="Tên bài đã dạy" value="${esc(typed??taught?.lesson_label??planned??'')}"></label><button type="button" id="taughtBtn" class="btn small">Lưu</button></div>`;
   const on=!!taught||taughtOn,label=taught?.lesson_label||planned;
   return `<div class="line"><button type="button" id="taughtToggle" class="chip one" aria-pressed="${on}" ${taught||readOnly?'disabled':''}>${label?(on?'✓ ':'')+'Đã dạy: '+esc(label+(plannedPart&&label===planned?' ('+plannedPart+')':'')):'Bài đã dạy'}</button>${readOnly?'':'<button type="button" id="taughtEdit" class="btn small ghost">'+(label?'Sửa':'Nhập')+'</button>'}</div>`;
  }
  function paint(){
   $title.querySelector('.sub')?.replaceChildren(headSub(people.length));
   const pill='<p id="syncPill" class="sync-pill" role="status" hidden></p>';
   const steps=notesOpen?'':`<div class="steps"><button type="button" data-step="1" ${step===1?'aria-current="step"':''}>1 · Điểm danh</button><button type="button" data-step="2" ${step===2?'aria-current="step"':''} ${ready?'':'disabled'}>2 · Đánh giá tiết</button></div>`;
   const lock=readOnly?'<p class="card note">Tiết đã kết thúc: chỉ xem, không ghi thêm.</p>':'';
   const waitNote=!ready?`<div class="card note" role="status">${loadError?esc(loadError)+' <button type="button" id="retryState" class="btn small">Thử lại</button>':'Đang tải điểm danh đã ghi của tiết này…'}</div>`:loadError?`<p class="note">${esc(loadError)}</p>`:'';
   let body,dock;
   if(step===1){
    body=(readOnly?'':'<p class="hint">Chạm tên để ghi <b>'+LABEL[mode]+'</b>, chạm lại để bỏ.</p>')+mapHtml();
    const rest=people.length-marked().length;
    dock=readOnly?'':`<div class="marks" role="group" aria-label="Kiểu ghi">${['absent','late','excused'].map(k=>`<button type="button" data-mark="${k}" aria-pressed="${mode===k}" ${ready?'':'disabled'}>${LABEL[k]} <b>${count(k)}</b></button>`).join('')}</div><button type="button" id="done" class="btn primary block" ${ready?'':'disabled'}>Xong · còn lại có mặt (${rest})</button>`;
   }else{
    const r=reviewNow();
    if(notesOpen){body=notesHtml();dock='<button type="button" id="moreNotes" class="btn primary block">Xong ghi nhận</button>';}
    else{
     body=taughtHtml()+`<button type="button" id="moreNotes" class="btn ghost block">Ghi nhận học sinh${observations.length?' ('+observations.length+')':''}</button>`;
     dock=readOnly?'<a class="btn primary block" href="#/hom-nay">Về Hôm nay</a>':`<p class="ask">Tiết học thế nào?</p><div class="ratings" role="group" aria-label="Đánh giá tiết">${RATINGS.map(([k,t])=>`<button type="button" data-rate="${k}" aria-pressed="${r?.rating===k}">${t}</button>`).join('')}</div>`;
    }
   }
   view.innerHTML=pill+lock+waitNote+steps+body+(dock?'<div class="dock"><div class="dock-in">'+dock+'</div></div>':'');
   document.body.classList.toggle('fit',step===2);syncPill();
   if(editTaught)view.querySelector('#taughtLabel')?.focus();
  }
  function mark(id){
   if(readOnly||!ready)return;
   const before=status(id),next=before===mode?'present':mode;
   if(next==='present'&&!server.has(id)&&!lastOp.has(id)){local.delete(id);return paint();}
   local.set(id,{status:next});paint();
   // Mỗi em một chuỗi: chạm liên tiếp vẫn nối đúng thao tác trước (vài mili giây, chỉ ghi trên máy).
   const work=(chains.get(id)||Promise.resolve()).catch(()=>{}).then(()=>{
    const opId=lastOp.get(id),row=server.get(id);
    const base=opId?{previousOperation:opId,student_id:id}:row?{student_id:id,status:row.status,note:row.note,updated_at:row.updated_at}:null;
    return api.queue('attendance',env(),{student_id:id,status:next,note:''},base).then(op=>{lastOp.set(id,track(op).id);});
   }).catch(error=>{local.delete(id);toast(api.plain(error),4000);if(isCurrent())paint();});
   chains.set(id,work);
  }
  // Xong: lưu xác nhận cả lớp vào hàng chờ và sang bước đánh giá ngay, không chờ máy chủ.
  async function confirm(){
   await Promise.all([...chains.values()]); // đợi các chạm vừa xong vào hàng chờ trên máy
   const expected=[];
   for(const s of people){const opId=lastOp.get(s.id),row=server.get(s.id);if(opId)expected.push({student_id:s.id,previousOperation:opId});else if(row)expected.push({student_id:s.id,status:row.status,note:row.note,updated_at:row.updated_at});}
   try{const op=await api.queue('confirm',env(),{expected_rows:expected,roster_ids:[...roster]},null);track(op);toast('Đã ghi điểm danh: vắng '+count('absent')+', muộn '+count('late')+'.');if(isCurrent()&&step===1)return deeper({step:2});}
   catch(error){toast(api.plain(error),5000);}
   if(isCurrent())paint();
  }
  // Chạm nhãn đánh giá = lưu và xong tiết.
  async function rate(code){
   if(readOnly||leaving)return;leaving=true;
   const content=review?.detail_note??'';
   const base=reviewOp?{previousOperation:reviewOp.id}:review?{confirmed_at:review.confirmed_at}:null;
   try{
    reviewOp=await api.queue('review',env(),{rating_code:code,content},base);track(reviewOp);
    if(taughtOn&&!taught&&planned)api.queueTaught(c,lesson,planned);
    toast('Đã lưu '+title+' · '+RATINGS.find(r=>r[0]===code)[1]+'.');leave();
   }catch(error){leaving=false;toast(api.plain(error),5000);}
  }
  let lastTap='';
  function observe(kind,codeName){
   const s=people.find(x=>x.id===picked);if(!s||readOnly)return;
   // Chạm đúp do lỡ tay trong 0,6 giây không được tính là gỡ.
   const tap=s.id+'|'+codeName;if(lastTap===tap)return;lastTap=tap;setTimeout(()=>{if(lastTap===tap)lastTap='';},600);
   const had=observations.find(o=>o.student_id===s.id&&o.behavior_code===codeName);
   if(had){
    observations=observations.filter(o=>o!==had);paint();
    Promise.resolve(had._saving).then(()=>{gone.add(had.id);return api.withdraw(env(),had);}).then(op=>{track(op);saveLocal();toast('Đã gỡ: '+codeName);})
     .catch(error=>{gone.delete(had.id);observations.push(had);toast(api.plain(error),5000);if(isCurrent())paint();});
    return;
   }
   const alert=kind==='health'||codeName==='Dấu hiệu bất thường';
   const value={student_id:s.id,school_year:c.year,class_code:lesson.class_code,session_id:session.id||null,category:kind,behavior_code:codeName,note:'',is_alert:alert,attention_kind:kind==='concern'&&alert?'unusual':null,created_by:c.user.id};
   const temp={...value,id:'tmp-'+Date.now(),_pending:true};observations.push(temp);paint();
   temp._saving=api.queue('observation',env(),value,null).then(op=>{temp.id=op.id;temp.observed_at=new Date(op.createdAt).toISOString();track(op);toast('Đã ghi: '+codeName);}).catch(error=>{observations=observations.filter(o=>o!==temp);toast(api.plain(error),5000);if(isCurrent())paint();});
  }
  view.onclick=e=>{
   const t=e.target.closest('button');if(!t||t.disabled)return;
   if(t.dataset.st)return mark(t.dataset.st);
   if(t.dataset.mark){mode=t.dataset.mark;return paint();}
   if(t.dataset.page){page=+t.dataset.page;return paint();}
   if(t.dataset.step){const to=+t.dataset.step;if(to===step)return;return to===2?deeper({step:2}):back(1,{step:1});}
   if(t.id==='done')return confirm();
   if(t.id==='retryState'){loadError='';paint();return loadState();}
   if(t.dataset.rate)return rate(t.dataset.rate);
   if(t.id==='taughtToggle'){if(!planned){editTaught=true;return paint();}taughtOn=!taughtOn;return paint();}
   if(t.id==='moreNotes'){if(notesOpen)return back(picked?2:1,{notesOpen:false,picked:null});return deeper({notesOpen:true,picked:null});}
   if(t.id==='taughtEdit'){editTaught=true;return paint();}
   if(t.dataset.tabCat){cat=t.dataset.tabCat;return paint();}
   if(t.dataset.pick){if(picked)return back(1,{picked:null});cat='positive';return deeper({picked:t.dataset.pick});}
   if(t.dataset.beh)return observe(t.dataset.cat,t.dataset.beh);
   if(t.id==='taughtBtn'){
    const label=(view.querySelector('#taughtLabel')?.value||'').trim();typed=null;if(!label)return toast('Nhập tên bài đã dạy.');
    t.disabled=true;(async()=>{const target=session._pending?(await api.ack(openOp.id,15000))?.session:session;if(!target?.id)throw Error('Mạng yếu: chưa lưu được tên bài, thử lại sau.');session={...session,...target,_pending:false};return api.confirmPpct(session,label,planned||null);})()
     .then(row=>{taught=row;editTaught=false;toast('Đã xác nhận bài đã dạy.');}).catch(error=>toast(api.plain(error),5000)).finally(()=>{if(isCurrent())paint();});
   }
  };
  view.oninput=e=>{if(e.target.id==='taughtLabel')typed=e.target.value;};
  paint();
 }});
})();
