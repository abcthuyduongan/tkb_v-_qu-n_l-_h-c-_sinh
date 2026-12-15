/* Bản 7 — Trong tiết: 1 · Điểm danh, 2 · Nhận xét.
   Mọi thao tác ghi dùng V7Api.durable → hàng chờ offline-runtime.js (kiểm tra xung đột, khóa ngày như bản cũ). */
(()=>{'use strict';
 const {esc,setTop,go,toast}=window.V7,api=window.V7Api;
 const LABEL={absent:'Vắng',late:'Muộn',excused:'Có phép',present:'Có mặt'};
 const RATINGS=[['positive','Rất tốt'],['adequate','Tốt'],['reminder','Bình thường'],['support','Cần chú ý']];
 const CATS=[['positive','Tích cực'],['concern','Cần nhắc'],['health','Sức khỏe']];
 const perPage=()=>innerWidth>=1024?5:innerWidth>=600?3:2;
 function shortNames(students){
  const given=s=>String(s.full_name||'').trim().split(/\s+/).pop()||'?',count=new Map();
  for(const s of students)count.set(given(s),(count.get(given(s))||0)+1);
  return new Map(students.map(s=>{const parts=String(s.full_name||'').trim().split(/\s+/),g=given(s);return [s.id,count.get(g)>1&&parts.length>1?parts[parts.length-2]+' '+g:g];}));
 }
 window.V7.register('tiet',{full:true,tab:'hom-nay',async render(view,params,c,{isCurrent}){
  const lesson={class_code:params.c||'',period_no:+params.p||0,subject:params.s||'',lesson_date:params.d||''};
  const time=api.timeOf(c,lesson.period_no);
  setTop({title:'Tiết '+lesson.period_no+' · '+lesson.class_code+' · '+lesson.subject,sub:(time?time.start+'–'+time.end+' · ':'')+api.dm(lesson.lesson_date),back:'hom-nay'});
  const fail=text=>{view.innerHTML='<div class="card empty-state"><p>'+esc(text)+'</p><a class="btn" href="#/hom-nay">Về Hôm nay</a></div>';};
  if(c.admin)return fail('Tài khoản quản trị không điểm danh hay nhận xét thay giáo viên.');
  if(lesson.lesson_date!==api.today())return fail('Chỉ ghi nhận tiết học trong ngày hôm nay. Tiết đã qua xem trong Báo cáo.');
  const day=api.dayNo(lesson.lesson_date),code=c.profile?.teacher_code||'';
  const inTkb=c.entries.some(e=>e.teacher_code===code&&code&&+e.day_no===day&&+e.period_no===lesson.period_no&&e.class_code===lesson.class_code&&e.subject===lesson.subject&&(!e.status||e.status==='Học'));
  if(!inTkb)return fail('Tiết này không có trong TKB của bạn hôm nay. Nếu dạy thay, vào Tôi → Công cụ chuyên sâu để mở tiết thủ công.');
  view.innerHTML='<p class="loading">Đang mở tiết…</p>';
  let session;
  try{const opened=await api.durable('open',api.envelope(c,lesson));session=opened.result?.session||{...opened.op.lesson,_pending:true};}
  catch(error){if(isCurrent())window.V7.errorView(view,error);return;}
  if(!isCurrent())return;
  let cls,st;
  try{[cls,st]=await Promise.all([api.classData(c,lesson,session),api.lessonState(session)]);}catch(error){if(isCurrent())window.V7.errorView(view,error);return;}
  if(!isCurrent())return;
  if(cls.confirmed&&cls.rotation?.enabled){
   const projected=window.TranPhuSeatingRotation.project(cls.layout,cls.seats,cls.rotation,lesson.lesson_date);
   cls={...cls,seats:projected.seats,order:projected.order};
  }
  const env=()=>api.envelope(c,session);
  const readOnly=!!session.ended_at;
  const roster=new Set([...(st.state?.roster_ids||[]),...cls.students.filter(s=>s.active!==false).map(s=>s.id)]);
  const people=cls.students.filter(s=>roster.has(s.id)),names=shortNames(people);
  for(const s of people)c.names.set(s.id,s.full_name);
  const server=new Map(st.attendance.map(a=>[a.student_id,a])),local=new Map(),lastOp=new Map(),chains=new Map();
  let taught=await api.lessonPpct(session),planned=null,taughtBusy=false,typed=null;
  api.ppct(c,[{...lesson,day_no:day}]).then(rows=>{const hit=rows?.[0]?.ppct;planned=hit?.title||'';if(isCurrent()&&step===2)paint();}).catch(()=>{planned='';});
  let review=st.review||null,reviewOp=null,observations=[...st.observations],step=params.b==='2'?2:1,mode='absent',page=0,query='',picked=null;
  const same=o=>o.lesson.school_year===c.year&&o.lesson.class_code===lesson.class_code&&o.lesson.lesson_date===lesson.lesson_date&&+o.lesson.period_no===lesson.period_no;
  for(const op of (await api.pendingOps()).filter(o=>o.userId===c.user.id&&same(o))){
   if(op.kind==='attendance'){local.set(op.payload.student_id,{status:op.payload.status,pending:true});lastOp.set(op.payload.student_id,op.id);}
   if(op.kind==='review'){reviewOp=op;}
   if(op.kind==='observation')observations.push({...op.payload,id:op.id,_pending:true});
  }
  const status=id=>local.get(id)?.status||server.get(id)?.status||'present';
  const marked=()=>people.filter(s=>status(s.id)!=='present');
  const count=k=>people.filter(s=>status(s.id)===k).length;

  function seatHtml(s){if(!s)return '<span class="seat empty" aria-hidden="true"><small>Trống</small></span>';const k=status(s.id),p=local.get(s.id)?.pending;return `<button type="button" class="seat ${k==='present'?'':k}${p?' pending':''}" data-st="${s.id}" aria-label="${esc(s.full_name)}: ${LABEL[k]}${p?', chờ gửi':''}"><b>${esc(names.get(s.id))}</b><small>${k==='present'?(server.has(s.id)?'Có mặt':'&nbsp;'):LABEL[k]}</small></button>`;}
  function mapHtml(){
   const byId=new Map(people.map(s=>[s.id,s])),seated=new Set();
   const groupsCount=Array.isArray(cls.layout)?cls.layout.length:0;
   if(!cls.seats.length||!groupsCount){return '<p class="note">Lớp chưa có sơ đồ chỗ ngồi; hiện theo tên.</p><div class="desks" style="grid-template-columns:repeat(3,1fr);display:grid">'+people.map(seatHtml).join('')+'</div>';}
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
   return (cls.confirmed?'':'<p class="note">Sơ đồ chưa được GVCN chốt.</p>')+pager+'<div class="groups cols-'+Math.min(n,groups.length)+'" style="grid-template-columns:repeat('+groups.length+',1fr)">'+groups.join('')+'</div><p class="teacher-desk">Bàn giáo viên</p>'+(loose.length?'<h3 class="small muted">Chưa có chỗ</h3><div class="desks" style="display:grid;grid-template-columns:repeat(3,1fr)">'+loose.map(seatHtml).join('')+'</div>':'');
  }
  function obsFor(id){return observations.filter(o=>o.student_id===id);}
  function reviewNow(){return reviewOp?{rating:reviewOp.payload.rating_code,_pending:true}:review;}
  function paint(){
   const counts=`<div class="counts" aria-live="polite"><span class="absent">Vắng ${count('absent')}</span><span class="late">Muộn ${count('late')}</span><span class="excused">Có phép ${count('excused')}</span><span>Sĩ số ${people.length}</span></div>`;
   const steps=`<div class="steps"><button type="button" data-step="1" ${step===1?'aria-current="step"':''}>1 · Điểm danh</button><button type="button" data-step="2" ${step===2?'aria-current="step"':''}>2 · Nhận xét</button></div>`;
   const lock=readOnly?'<p class="card note">Tiết đã kết thúc: chỉ xem, không ghi thêm.</p>':'';
   let body,dock;
   if(step===1){
    body=counts+mapHtml();
    const rest=people.length-marked().length;
    dock=readOnly?'':`<p>Chọn kiểu rồi chạm tên học sinh. Chạm lại để bỏ.</p><div class="marks" role="group" aria-label="Kiểu ghi">${['absent','late','excused'].map(k=>`<button type="button" data-mark="${k}" aria-pressed="${mode===k}">${LABEL[k]}</button>`).join('')}</div><button type="button" id="done" class="btn primary block">Xong · còn lại có mặt (${rest})</button>`;
   }else{
    const r=reviewNow();
    const list=query?people.filter(s=>(s.full_name+' '+s.student_code).toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))).slice(0,8):people.filter(s=>status(s.id)!=='present'||obsFor(s.id).length).slice(0,8);
    const who=picked&&people.find(s=>s.id===picked);
    const chips=who?CATS.map(([cat,title])=>{const items=c.behaviors.filter(b=>b.category===cat);if(!items.length)return '';return `<div class="chip-group"><h3>${title}</h3><div class="chips">${items.map(b=>{const done=obsFor(who.id).some(o=>o.behavior_code===b.behavior_code);return `<button type="button" class="chip ${cat}" data-beh="${esc(b.behavior_code)}" data-cat="${cat}" aria-pressed="${done}" ${done||readOnly?'disabled':''}>${esc(b.behavior_code)}</button>`;}).join('')}</div></div>`;}).join(''):'';
    const recorded=observations.length?`<ul class="list">${observations.map(o=>{const s=people.find(x=>x.id===o.student_id);return `<li><span class="main"><b>${esc(s?.full_name||'Học sinh')}</b><small>${esc(o.behavior_code)}${o._pending?' · chờ gửi':''}</small></span></li>`;}).join('')}</ul>`:'<p class="note">Chưa có ghi nhận riêng.</p>';
    body=`<section class="card"><h2>Tiết học hôm nay thế nào?</h2><div class="ratings" role="group" aria-label="Nhận định tiết">${RATINGS.map(([k,t])=>`<button type="button" data-rate="${k}" aria-pressed="${r?.rating===k}" ${readOnly?'disabled':''}>${t}</button>`).join('')}</div>${r?._pending?'<p class="note">Đã lưu trên máy · chờ gửi.</p>':''}</section>
    <section class="card"><h2>Bài đã dạy</h2>${taught?`<p><span class="tag now">Đã xác nhận</span> ${esc(taught.lesson_label)}</p>`:''}
    <label class="field"><span class="sr">Tên bài đã dạy</span><input id="taughtLabel" maxlength="300" placeholder="${planned===null?'Đang tải bài theo PPCT…':'Tên bài đã dạy'}" value="${esc(typed??taught?.lesson_label??planned??'')}" ${readOnly||session._pending?'disabled':''}></label>
    ${planned?'<p class="note">Theo PPCT: '+esc(planned)+'. Sửa nếu thực tế dạy bài khác.</p>':''}
    <button type="button" id="taughtBtn" class="btn block" ${readOnly||session._pending||taughtBusy?'disabled':''}>${taught?'Cập nhật bài đã dạy':'Đã dạy bài này'}</button>${session._pending?'<p class="note">Cần có mạng để xác nhận bài.</p>':''}</section>
    <section class="card"><h2>Ghi nhận học sinh <span class="count">(không bắt buộc)</span></h2>
    <label class="field"><span class="sr">Tìm tên</span><input id="find" type="search" placeholder="Tìm tên học sinh" value="${esc(query)}" autocomplete="off"></label>
    <div class="chips" style="margin-bottom:12px">${list.map(s=>`<button type="button" class="chip" data-pick="${s.id}" aria-pressed="${picked===s.id}">${esc(s.full_name)}</button>`).join('')||'<span class="note">Gõ tên để tìm.</span>'}</div>
    ${who?'<p><b>'+esc(who.full_name)+'</b> — chạm nhãn để lưu ngay</p>'+chips:''}
    <p class="note">Ghi nhận chỉ để theo dõi, không phải điểm hay xếp loại.</p></section>
    <section class="card"><h2>Đã ghi trong tiết <span class="count">(${observations.length})</span></h2>${recorded}</section>`;
    dock='<button type="button" id="finish" class="btn primary block">Lưu và xong tiết</button>';
   }
   view.innerHTML=lock+steps+body+(dock?'<div class="dock"><div class="dock-in">'+dock+'</div></div>':'');
   const f=view.querySelector('#find');if(f&&document.activeElement?.id!=='find'&&query){f.focus();f.setSelectionRange(query.length,query.length);}
  }
  async function mark(id){
   if(readOnly)return;
   const before=status(id),next=before===mode?'present':mode;
   if(next==='present'&&!server.has(id)&&!lastOp.has(id)){local.delete(id);paint();return;}
   local.set(id,{status:next,pending:true});paint();
   const prev=chains.get(id)||Promise.resolve();
   const work=prev.catch(()=>{}).then(async()=>{
    const row=server.get(id),opId=lastOp.get(id);
    const base=opId?{previousOperation:opId,student_id:id}:row?{student_id:id,status:row.status,note:row.note,updated_at:row.updated_at}:null;
    try{
     const saved=await api.durable('attendance',env(),{student_id:id,status:next,note:''},base);
     if(saved.result){server.set(id,saved.result.attendance);lastOp.delete(id);if(local.get(id)?.status===next)local.delete(id);if(saved.result.session?.id)session={...session,...saved.result.session,_pending:false};}
     else{lastOp.set(id,saved.op.id);}
    }catch(error){local.delete(id);toast(api.plain(error),4000);}
    if(isCurrent()&&step===1)paint();
   });
   chains.set(id,work);return work;
  }
  async function confirm(){
   const button=view.querySelector('#done');if(button){button.disabled=true;button.textContent='Đang lưu…';}
   await Promise.all([...chains.values()].map(p=>p.catch(()=>{})));
   const expected=[];
   for(const s of people){const opId=lastOp.get(s.id),row=server.get(s.id);if(opId)expected.push({student_id:s.id,previousOperation:opId});else if(row)expected.push({student_id:s.id,status:row.status,note:row.note,updated_at:row.updated_at});}
   try{
    const saved=await api.durable('confirm',env(),{expected_rows:expected,roster_ids:[...roster]},null);
    if(saved.result){for(const r of saved.result.attendanceRows||[])server.set(r.student_id,r);local.clear();lastOp.clear();toast('Đã xác nhận điểm danh cả tiết.');}
    else toast('Đã lưu trên máy · sẽ gửi khi có mạng.');
    step=2;
   }catch(error){toast(api.plain(error),5000);}
   if(isCurrent())paint();
  }
  async function rate(code){
   if(readOnly)return;
   const content=review?.detail_note??'';
   const base=reviewOp?{previousOperation:reviewOp.id}:review?{confirmed_at:review.confirmed_at}:null;
   reviewOp={id:'local',payload:{rating_code:code,content}};paint();
   try{const saved=await api.durable('review',env(),{rating_code:code,content},base);if(saved.result){review=saved.result.review;reviewOp=null;toast('Đã lưu nhận định tiết.');}else{reviewOp=saved.op;toast('Đã lưu trên máy · chờ gửi.');}}
   catch(error){reviewOp=null;toast(api.plain(error),5000);}
   if(isCurrent())paint();
  }
  async function observe(cat,code){
   const s=people.find(x=>x.id===picked);if(!s||readOnly)return;
   const alert=cat==='health'||code==='Dấu hiệu bất thường';
   const value={student_id:s.id,school_year:c.year,class_code:lesson.class_code,session_id:session.id,category:cat,behavior_code:code,note:'',is_alert:alert,attention_kind:cat==='concern'&&alert?'unusual':null,created_by:c.user.id};
   const temp={...value,id:'tmp-'+Date.now(),_pending:true};observations.push(temp);paint();
   try{const saved=await api.durable('observation',env(),value,null);observations=observations.filter(o=>o!==temp);observations.push(saved.result?saved.result.observation:{...value,id:saved.op.id,_pending:true});toast(saved.result?'Đã ghi: '+code:'Đã lưu trên máy · chờ gửi.');}
   catch(error){observations=observations.filter(o=>o!==temp);toast(api.plain(error),5000);}
   if(isCurrent())paint();
  }
  view.onclick=e=>{
   const t=e.target.closest('button');if(!t||t.disabled)return;
   if(t.dataset.st)return mark(t.dataset.st);
   if(t.dataset.mark){mode=t.dataset.mark;return paint();}
   if(t.dataset.page){page=+t.dataset.page;return paint();}
   if(t.dataset.step){step=+t.dataset.step;return paint();}
   if(t.id==='done')return confirm();
   if(t.dataset.rate)return rate(t.dataset.rate);
   if(t.dataset.pick){picked=picked===t.dataset.pick?null:t.dataset.pick;return paint();}
   if(t.dataset.beh)return observe(t.dataset.cat,t.dataset.beh);
   if(t.id==='taughtBtn'){const label=(view.querySelector('#taughtLabel')?.value||'').trim();typed=null;if(!label)return toast('Nhập tên bài đã dạy.');taughtBusy=true;paint();api.confirmPpct(session,label,planned||null).then(row=>{taught=row;typed=null;toast('Đã xác nhận bài đã dạy.');}).catch(error=>toast(api.plain(error),5000)).finally(()=>{taughtBusy=false;if(isCurrent())paint();});return;}
   if(t.id==='finish'){toast('Đã xong tiết.');return go('hom-nay');}
  };
  view.oninput=e=>{if(e.target.id==='find'){query=e.target.value;paint();}if(e.target.id==='taughtLabel')typed=e.target.value;};
  paint();
 }});
})();
