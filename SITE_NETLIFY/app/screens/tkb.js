/* Bản 7 — TKB: Của tôi (mặc định) · Theo lớp · GV khác; Môn học (mặc định) · Bài học; T2–T7. */
(()=>{'use strict';
 const {esc,setTop,sheet,go}=window.V7,api=window.V7Api;
 const state={who:'me',mode:'subject',day:null,week:0,today:'',cls:'',teacher:''};
 const DAYS=[[2,'T2'],[3,'T3'],[4,'T4'],[5,'T5'],[6,'T6'],[7,'T7']];
 window.V7.register('tkb',{tab:'tkb',async render(view,params,c,{isCurrent}){
  if(!c.version){setTop({title:'Thời khóa biểu'});view.innerHTML='<div class="card empty-state">Chưa có thời khóa biểu được công bố.</div>';return;}
  setTop({title:'Thời khóa biểu',sub:'TKB số '+(c.version.version_no??'')+' · từ '+api.dmy(c.version.effective_date)});
  const today=api.today(),code=c.profile?.teacher_code||'';
  if(c.admin&&state.who==='me')state.who='class';
  if(state.today!==today){state.today=today;state.day=null;state.week=0;} // sang ngày mới thì về hôm nay
  if(state.day===null){const d=api.dayNo(today);state.day=d>=2&&d<=7?d:2;}
  const classes=[...new Set(c.entries.map(e=>e.class_code))].sort((a,b)=>a.localeCompare(b,'vi',{numeric:true}));
  const teachers=[...new Map(c.entries.filter(e=>e.teacher_code).map(e=>[e.teacher_code,e.teacher_name||e.teacher_code])).entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'vi'));
  if(classes.includes(params.class)){state.cls=params.class;state.who='class'}
  else if(teachers.some(([id])=>id===params.teacher)){state.teacher=params.teacher;state.who=params.teacher===code&&!c.admin?'me':'other'}
  if(/^\d{4}-\d{2}-\d{2}$/.test(params.date||'')&&Number.isFinite(Date.parse(params.date))&&api.dayNo(params.date)>=2){
   state.day=api.dayNo(params.date);state.week=Math.round((Date.parse(api.weekStart(params.date))-Date.parse(api.weekStart(today)))/604800000)
  }
  if(!state.cls)state.cls=api.homeroom(c)[0]||api.myClasses(c)[0]||classes[0]||'';
  if(!state.teacher)state.teacher=teachers.find(([k])=>k!==code)?.[0]||'';
  // Tính lại mỗi lần vẽ: bấm Tuần trước/sau là đổi ngày ngay.
  const dateOf=d=>api.addDays(api.weekStart(today),state.week*7+d-2);
  let ppctRows=null,ppctError='';
  async function paint(){
   const date=dateOf(state.day),filter=e=>+e.day_no===state.day&&(!e.status||e.status==='Học')&&(state.who==='me'?e.teacher_code===code:state.who==='class'?e.class_code===state.cls:e.teacher_code===state.teacher);
   const rows=c.entries.filter(filter).map(e=>({...e,period_no:+e.period_no,lesson_date:date,time:api.timeOf(c,e.period_no)})).sort((a,b)=>a.period_no-b.period_no||a.class_code.localeCompare(b.class_code));
   const periods=[...new Set([...c.times.map(t=>+t.period_no),...rows.map(r=>r.period_no)])].sort((a,b)=>a-b).filter(p=>p<=5||rows.some(r=>r.period_no===p));
   const now=api.nowMinutes(),isToday=date===today;
   // Chế độ Bài học: tên bài là dòng chính; môn, lớp, giờ và nội dung của tiết ở dòng dưới.
   const byLesson=state.mode==='lesson'&&state.who==='me';
   const planOf=r=>byLesson?ppctRows?.find(x=>x.class_code===r.class_code&&+x.period_no===r.period_no&&x.lesson_date===r.lesson_date)?.ppct:null;
   const lessonOf=r=>{if(!byLesson)return '';if(!ppctRows)return '<small>'+(ppctError?esc(ppctError):'Đang tải bài PPCT…')+'</small>';const x=planOf(r);if(!x?.title)return '<small>'+esc(x?.notice||'Chưa có bài PPCT.')+'</small>';const n=[x.period?'Tiết PPCT '+x.period:'',api.lessonPart(x)].filter(Boolean).join(' · ');return (x.content?'<small>'+esc(x.content)+'</small>':'')+(n?'<small>'+esc(n)+'</small>':'');};
   const items=periods.map(p=>{const list=rows.filter(r=>r.period_no===p),t=api.timeOf(c,p);
    if(!list.length)return `<li class="dim"><span class="p">${p}</span><span class="main"><b>Trống</b><small>${t?t.start+'–'+t.end:''}</small></span></li>`;
    return list.map(r=>{const tag=isToday&&t?(t.startMin<=now&&now<t.endMin?'<span class="tag now">Đang dạy</span>':now<t.startMin?'<span class="tag">Sắp tới</span>':''):'';
     const head=state.who==='class'?esc(r.subject)+' · '+esc(r.teacher_name||r.teacher_code):esc(r.subject)+' · '+esc(r.class_code);
     return `<li><button type="button" class="row-btn" data-slot="${esc(r.class_code)}|${r.period_no}|${esc(r.subject)}|${esc(r.teacher_code)}"><span class="p">${p}</span><span class="main">${planOf(r)?.title?`<b>${esc(planOf(r).title)}</b><small>${head}${t?' · '+t.start+'–'+t.end:''}</small>`:`<b>${head}</b><small>${t?t.start+'–'+t.end:''}</small>`}${lessonOf(r)}</span>${tag}</button></li>`;}).join('');}).join('');
   const who=`<div class="seg" role="group" aria-label="Xem TKB của">${c.admin?'':`<button type="button" data-who="me" aria-pressed="${state.who==='me'}">Của tôi</button>`}<button type="button" data-who="class" aria-pressed="${state.who==='class'}">Theo lớp</button><button type="button" data-who="other" aria-pressed="${state.who==='other'}">GV khác</button></div>`;
   const pick=state.who==='class'?`<label class="field"><span class="sr">Chọn lớp</span><select id="pickClass">${classes.map(x=>`<option ${x===state.cls?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`:state.who==='other'?`<label class="field"><span class="sr">Chọn giáo viên</span><select id="pickTeacher">${teachers.map(([k,n])=>`<option value="${esc(k)}" ${k===state.teacher?'selected':''}>${esc(n)}</option>`).join('')}</select></label>`:'';
   const mode=state.who==='me'?`<div class="seg" role="group" aria-label="Cách hiện"><button type="button" id="subjectMode" data-mode="subject" aria-pressed="${state.mode==='subject'}">Môn học</button><button type="button" id="lessonMode" data-mode="lesson" aria-pressed="${state.mode==='lesson'}">Bài học</button></div>`:'';
   const days=`<div class="days" role="group" aria-label="Chọn ngày">${DAYS.map(([d,l])=>`<button type="button" data-day="${d}" aria-pressed="${d===state.day}">${l}<small>${api.dm(dateOf(d))}</small></button>`).join('')}</div>`;
   const weekNav=`<div class="seg" role="group" aria-label="Tuần"><button type="button" data-week="-1">‹ Tuần trước</button><button type="button" data-week="0" aria-pressed="${state.week===0}">Tuần này</button><button type="button" data-week="1">Tuần sau ›</button></div>`;
   view.innerHTML=who+pick+mode+days+`<section class="card"><h2>${esc(api.weekday(date).replace(/^./,x=>x.toUpperCase()))}, ${api.dm(date)}</h2>${c.version.effective_date&&date<c.version.effective_date?'<p class="note">Ngày này trước ngày áp dụng TKB ('+api.dmy(c.version.effective_date)+'), chỉ để tham khảo.</p>':''}<ul class="list">${items||'<li class="dim"><span class="main">Không có tiết.</span></li>'}</ul></section>`+weekNav+'<p class="note">In và xuất TKB: mở <a href="/tra-cuu/">trang tra cứu</a>.</p>';
   if(state.mode==='lesson'&&state.who==='me'&&!ppctRows&&!ppctError){
    const all=c.entries.filter(e=>e.teacher_code===code&&(!e.status||e.status==='Học')).map(e=>({...e,period_no:+e.period_no,lesson_date:dateOf(+e.day_no)})).filter(e=>+e.day_no>=2&&+e.day_no<=7);
    const week=state.week;let got=null,failed='';
    try{got=await api.ppct(c,all);}catch(error){failed=api.plain(error);}
    if(week!==state.week)return; // đã sang tuần khác trong lúc tải
    ppctRows=got;ppctError=failed;
    if(isCurrent()&&ppctRows)paint();
   }
  }
  view.onclick=async e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.who){state.who=b.dataset.who;return paint();}
   if(b.dataset.mode){state.mode=b.dataset.mode;return paint();}
   if(b.dataset.day){state.day=+b.dataset.day;return paint();}
   if(b.dataset.week){state.week=b.dataset.week==='0'?0:state.week+(+b.dataset.week);ppctRows=null;ppctError='';return paint();}
   if(b.dataset.slot){
    const [cls,p,subject,teacher]=b.dataset.slot.split('|'),date=dateOf(state.day),mine=teacher===code&&!c.admin;
    const hit=ppctRows?.find(x=>x.class_code===cls&&+x.period_no===+p&&x.lesson_date===date);
    const canEnter=mine&&date===today;
    const body=`<p class="muted">${esc(api.weekday(date))} ${api.dm(date)} · Tiết ${esc(p)} · ${esc(cls)} · ${esc(subject)}</p>`+(mine&&hit?.ppct?`<p>${hit.ppct.title?'<b>Bài theo PPCT:</b> '+esc(api.lessonName(hit.ppct)):esc(hit.ppct.notice)}</p>${hit.ppct.content?'<p>'+esc(hit.ppct.content)+'</p>':''}<p class="note">PPCT là kế hoạch đã công bố, không thay xác nhận bài thực tế đã dạy.</p>`:'');
    const actions=[];if(canEnter)actions.push({label:'Vào tiết',value:'enter',kind:'primary'});
    if(canEnter)actions.push({label:'Đã dạy bài này',value:'taught'});
    if(mine&&!hit)actions.push({label:'Xem bài PPCT',value:'ppct'});
    const choice=await sheet({title:'Tiết '+p+' · '+cls,body,actions});
    if(choice==='enter')go('tiet',{c:cls,p,s:subject,d:date});
    if(choice==='taught')go('tiet',{c:cls,p,s:subject,d:date,b:'2'});
    if(choice==='ppct'){state.mode='lesson';paint();}
   }
  };
  view.onchange=e=>{if(e.target.id==='pickClass'){state.cls=e.target.value;paint();}if(e.target.id==='pickTeacher'){state.teacher=e.target.value;paint();}};
  paint();
 }});
})();
