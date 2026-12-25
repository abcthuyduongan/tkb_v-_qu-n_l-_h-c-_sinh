/* Bản 7 — Hôm nay: tiết đang dạy/tiếp theo, các tiết còn lại, việc cần làm. */
(()=>{'use strict';
 const {esc,setTop,go}=window.V7,api=window.V7Api;
 const once=new Map();const memo=(key,make)=>{const x=once.get(key);if(x&&Date.now()-x.at<300000)return x.p;const p=make();once.set(key,{at:Date.now(),p});p.catch(()=>once.delete(key));return p;};
 let timer=0,last=null,stopClock=null; // last: lần tải gần nhất (tiết đã mở, em cần quan tâm) để vẽ ngay khi quay lại màn
 const lessonLink=s=>'#/tiet?'+new URLSearchParams({c:s.class_code,p:s.period_no,s:s.subject,d:s.lesson_date}).toString();
 window.V7.register('hom-nay',{tab:'hom-nay',async render(view,params,c,{isCurrent}){
  clearInterval(timer);stopClock?.();
  const date=api.today(),title=api.weekday(date).replace(/^./,x=>x.toUpperCase())+', '+api.dm(date);
  setTop({title:'Hôm nay',sub:title});
  let plan=api.plan(c),now=api.nowMinutes(),shown=null;
  // Chuẩn bị sẵn để Vào tiết mở tức thì: tải màn Trong tiết và danh sách, sơ đồ các lớp hôm nay.
  window.V7.load('tiet').catch(()=>{});api.prefetchClasses(c,(plan.slots||[]).map(s=>s.class_code));
  const paintWith=async(sessions,alerts,problem,loaded=true)=>{
  shown=[sessions,alerts,problem,loaded];plan=api.plan(c);now=api.nowMinutes(); // giờ và tiết tính lại mỗi lần vẽ
  const opened=new Map(sessions.map(s=>[s.class_code+'|'+s.period_no,s]));
  const slots=plan.slots||[];
  // Đã xong: theo máy chủ, hoặc vừa bấm trên máy này và đang gửi.
  const mine=(await api.pendingOps()).filter(o=>o.userId===c.user.id),sent=(s,kind)=>mine.some(o=>o.kind===kind&&o.state!=='blocked'&&o.lesson.class_code===s.class_code&&o.lesson.lesson_date===date&&+o.lesson.period_no===+s.period_no);
  const doneOf=s=>{const row=opened.get(s.class_code+'|'+s.period_no);return {marked:!!row?.attendance||sent(s,'confirm'),rated:!!row?.reviewed||sent(s,'review')};};
  const current=plan.current,next=!current&&plan.next?.lesson_date===date?plan.next:null,focus=current||next;
  let hero;
  if(focus){
   const d=doneOf(focus),left=current?Math.max(0,focus.end-now):Math.max(0,focus.start-now);
   hero=`<section class="card" aria-label="${current?'Đang dạy':'Tiết tiếp theo'}"><p class="eyebrow">${current?'Đang dạy · còn '+left+' phút':'Tiết tiếp theo · sau '+left+' phút'}</p>
   <p class="big">Tiết ${esc(focus.period_no)} · ${esc(focus.class_code)} · ${esc(focus.subject)}</p><p class="muted">${esc(focus.start_time)}–${esc(focus.end_time)}</p>${d.marked?`<p><span class="tag now">✓ ${d.rated?'Đã xong':'Đã điểm danh'}</span></p>`:''}
   <a id="enterLesson" class="btn ${d.marked&&d.rated?'':'primary '}block" href="${lessonLink(focus)+(d.marked&&!d.rated?'&b=2':'')}">${!d.marked?'Vào tiết':d.rated?'Xem lại tiết':'Đánh giá tiết'}</a></section>`;
  }else{
   const msg=plan.state==='completed'?'Hôm nay đã xong. Bạn đã hết tiết dạy '+plan.shiftLabel+'.':plan.state==='no-today'?'Hôm nay bạn không có tiết.':plan.state==='unlinked'?'Tài khoản chưa được liên kết với giáo viên trong TKB. Báo quản trị kiểm tra.':plan.message||plan.title;
   const later=plan.next?`<p class="muted">Tiết gần nhất: ${esc(api.weekday(plan.next.lesson_date))} ${esc(api.dm(plan.next.lesson_date))} · Tiết ${esc(plan.next.period_no)} · ${esc(plan.next.class_code)} · ${esc(plan.next.subject)}</p>`:'';
   hero=`<section class="card"><p class="big" style="font-size:var(--fs-title)">${esc(msg)}</p>${later}</section>`;
  }
  const rest=slots.filter(s=>s!==focus&&!(focus&&s.period_no===focus.period_no&&s.class_code===focus.class_code));
  const list=rest.length?`<section class="card"><h2>Các tiết khác hôm nay</h2><ul class="list">${rest.map(s=>{const done=s.end<=now,d=doneOf(s),label=d.marked?(d.rated?'✓ Đã xong':'✓ Đã điểm danh'):done?'Đã qua':'Sắp tới';return `<li class="${done?'dim':''}"><span class="p">T${esc(s.period_no)}</span><span class="main"><b>${esc(s.class_code)} · ${esc(s.subject)}</b><small>${esc(s.start_time)}–${esc(s.end_time)} · ${label}</small></span><a class="btn small" href="${lessonLink(s)}">${d.marked?'Xem':'Vào'}</a></li>`;}).join('')}</ul></section>`:'';
  const todo=[];
  for(const s of slots){if(!loaded||s.end>now)continue;const row=opened.get(s.class_code+'|'+s.period_no);if(!row&&!sent(s,'confirm'))todo.push({text:'Tiết '+s.period_no+' · '+s.class_code+' chưa điểm danh',href:lessonLink(s),label:'Mở'});else if(row&&!row.attendance&&!row.ended_at&&!sent(s,'confirm'))todo.push({text:'Tiết '+s.period_no+' · '+s.class_code+' chưa xác nhận điểm danh',href:lessonLink(s),label:'Mở'});}
  for(const a of alerts)if(a.rows.length)todo.push({text:'Lớp '+a.cls+': '+a.rows.length+' lượt cần quan tâm',href:'#/lop?c='+encodeURIComponent(a.cls),label:'Xem'});
  // Vừa bấm xong thì máy đang gửi, không cần báo. Chỉ báo khi mất mạng, gửi quá 20 giây chưa xong hoặc cần kiểm tra.
  const held=mine.filter(o=>o.state==='blocked').length,pend=mine.filter(o=>o.state!=='blocked'&&(navigator.onLine===false||api.net()==='weak'||Date.now()-(+new Date(o.createdAt)||0)>20000));
  if(pend.length)todo.push({text:pend.length+' thao tác đang lưu trên máy, chờ gửi',href:'#/toi',label:'Xem'});
  if(held)todo.push({text:held+' mục cần xử lý',href:'#/toi',label:'Xem'});
  if(!isCurrent())return;
  const todoHtml=todo.length?`<section class="card"><h2>Cần làm <span class="count">(${todo.length})</span></h2><ul class="list">${todo.map(t=>`<li><span class="main"><b>${esc(t.text)}</b></span><a class="btn small" href="${t.href}">${esc(t.label)}</a></li>`).join('')}</ul></section>`:'';
  view.innerHTML='<h2 class="welcome">'+esc(c.profile?.teacher_name?"Xin chào, "+c.profile.teacher_name:"Lịch dạy hôm nay")+"</h2>"+(problem?`<div class="card note" role="status">${esc(problem)}</div>`:'')+`<div class="home-grid"><div>${hero}${list}</div><div>${todoHtml}</div></div>`;
  const cls=api.homeroom(c)[0];
  const aside=view.querySelector('.home-grid>div:last-child');
  if(aside&&!todoHtml)aside.innerHTML='<section class="card desktop-only"><h2>Cần làm</h2><p class="muted">Chưa có việc cần xử lý.</p><a href="#/tkb" class="btn block">Mở thời khóa biểu</a></section>';
  if(aside&&cls&&innerWidth>=1024){
   const monday=api.weekStart(date);
   memo('tuan|'+c.user.id+'|'+cls+'|'+date,()=>Promise.all([api.attendanceReport(c,cls,monday,date),api.observationsRange(c,cls,monday,date)])).then(([report,obs])=>{
    if(!isCurrent()||!aside.isConnected)return;
    const sum=k=>(report||[]).reduce((n,r)=>n+(+r[k]||0),0);
    const values=[['absent','Lượt vắng',sum('absent')],['late','Đi muộn',sum('late')],['positive','Ghi nhận tốt',obs.filter(x=>x.category==='positive').length],['concern','Cần lưu ý',obs.filter(x=>x.category==='concern').length]];
    const link='#/bao-cao?c='+encodeURIComponent(cls)+'&period=week';
    aside.insertAdjacentHTML('beforeend','<section class="card desktop-only"><h2>Lớp '+esc(cls)+' tuần này</h2><div class="tiles">'+values.map(([k,l,n])=>'<a class="tile" data-num="'+k+'" href="'+link+'"><span class="big">'+n+'</span>'+l+'</a>').join('')+'</div><a class="btn ghost block" href="'+link+'">Mở báo cáo tuần</a></section>');
   }).catch(()=>{if(isCurrent())aside.insertAdjacentHTML('beforeend','<a class="btn block" href="#/lop">Xem lớp chủ nhiệm</a>')});
  }
  if(focus&&view.querySelector('#enterLesson')){
   memo('bai|'+c.user.id+'|'+[focus.class_code,focus.period_no,focus.subject,date].join('|'),()=>api.ppct(c,[{...focus,day_no:api.dayNo(date)}])).then(rows=>{
    const title=api.lessonName(rows?.[0]?.ppct);
    if(title&&isCurrent())view.querySelector('#enterLesson')?.insertAdjacentHTML('beforebegin','<p class="note">'+esc(title)+'</p>');
   }).catch(()=>{});
  }

  };
  const fresh=last&&last.user===c.user.id&&last.day===date?last:null;
  await paintWith(fresh?.sessions||[],fresh?.alerts||[],'',!!fresh);
  // Làm mới ngầm, không xóa màn đang hiện; mạng yếu thì giữ nguyên bản đang có.
  const refresh=async()=>{
   try{const [sessions,alerts]=await Promise.all([api.todaySessions(c),Promise.all(api.homeroom(c).map(async cls=>({cls,rows:await api.openAlerts(c,cls)})))]);last={user:c.user.id,day:date,sessions,alerts};if(isCurrent())await paintWith(sessions,alerts,'');}
   catch(error){if(isCurrent()&&!fresh)await paintWith(await api.savedSessions(),[],'Chưa tải được việc cần làm: '+api.plain(error),false);}
  };
  refresh();
  // Gửi xong thì cập nhật lại mục Cần làm ngay.
  const onIdle=()=>{if(isCurrent())refresh();else removeEventListener('v7:pump-idle',onIdle);};addEventListener('v7:pump-idle',onIdle);
  // Mỗi phút và mỗi lần mở lại ứng dụng: vẽ lại theo đồng hồ ngay (kể cả mất mạng), rồi tải số mới. Sang ngày khác thì mở lại màn.
  const tick=()=>{if(!isCurrent())return stop();if(document.hidden)return;if(api.today()!==date)return window.V7.render();if(shown)paintWith(...shown);refresh();};
  const stop=()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick);if(stopClock===stop)stopClock=null;};
  stopClock=stop;timer=setInterval(tick,60000);document.addEventListener('visibilitychange',tick);
 }});
})();
