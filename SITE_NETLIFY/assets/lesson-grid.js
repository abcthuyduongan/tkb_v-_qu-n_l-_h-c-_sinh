/* Chế độ xem Toàn lớp: cả lớp trên một màn hình, nhìn từ bàn giáo viên.
   Chỉ đọc trạng thái và gọi các hàm lưu hiện có qua window.TranPhuLessonGrid (v4.js). */
(()=>{'use strict';
const VIEW_KEY='tranphu-lesson-view',USE_KEY='tranphu-behavior-use:';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:v;}catch{return d;}},set(k,v){try{localStorage.setItem(k,v);}catch{}}};
const BRUSHES=[['absent','Vắng','V'],['late','Muộn','M'],['excused','Có phép','P'],['present','Có mặt','✓']];
const STATUS={present:['Có mặt','✓'],absent:['Vắng','V'],late:['Muộn','M'],excused:['Có phép','P'],auto:['Có mặt (tự động)','✓']};
const CAT={positive:'Nổi bật',concern:'Cần chú ý',health:'Sức khỏe'};
const again=new Set();let reviewOpen=false;let selectedGroup=null,pagerHtml='',brush='absent',groupPage=0,showAllBehaviors=false,showHealth=false,detail=false,last=null,busy=new Set(),message='',messageTimer,lastKey='',renderQueued=false;

const enabled=()=>store.get(VIEW_KEY,'grid')!=='classic';
const page=()=>$('classPage');
const visible=()=>{const p=page();return !!p&&!p.hidden&&!!window.TranPhuLessonGrid;};

function shortNames(students){
 const parts=s=>String(s.full_name||'').trim().split(/\s+/).filter(Boolean);
 const counts=new Map();for(const s of students){const g=parts(s).slice(-1)[0]||'';counts.set(g,(counts.get(g)||0)+1);}
 const out=new Map();
 for(const s of students){const p=parts(s),given=p.slice(-1)[0]||s.full_name||'?';
  out.set(s.id,counts.get(given)>1&&p.length>1?given+' '+p[0][0]+'.':given);}
 return out;
}
function usage(snap){try{return JSON.parse(store.get(USE_KEY+snap.userKey,'{}'))||{};}catch{return {};}}
function countUse(snap,cat,code){const u=usage(snap),k=cat+'|'+code;u[k]=(u[k]||0)+1;store.set(USE_KEY+snap.userKey,JSON.stringify(u));}
function sortedBehaviors(snap,cat){const u=usage(snap);return snap.behaviors.filter(b=>b[0]===cat).map((b,i)=>({code:b[1],i,n:u[cat+'|'+b[1]]||0})).sort((a,b)=>b.n-a.n||a.i-b.i).map(x=>x.code);}
function say(text){message=text;clearTimeout(messageTimer);messageTimer=setTimeout(()=>{message='';paintMessage();},6000);paintMessage();}
function paintMessage(){const n=document.querySelector('#lessonGrid .lg-msg');if(!n)return;n.innerHTML=message?esc(message)+(last?` <button type="button" class="lg-undo" data-lg-undo>Hoàn tác</button>`:''):'';}

function seatTile(st,snap,names){
 if(!st)return '<span class="lg-seat lg-empty" aria-hidden="true"></span>';
 const status=st.status,att=STATUS[status],obs=st.obs||[],pos=obs.filter(o=>o.category==='positive').length,con=obs.filter(o=>o.category==='concern').length;
 const flag=st.day==='notice'||st.day==='attention';
 let sub='';
 if(snap.mode==='attendance')sub=att?`<span class="lg-st">${att[0]}</span>`:'<span class="lg-st lg-none">Chưa</span>';
 else sub=`<span class="lg-st">${pos?'★'+pos+' ':''}${con?'!'+con+' ':''}${!pos&&!con&&!st.health?(att&&status!=='present'&&status!=='auto'?att[0]:''):''}</span>`;
 const cls=['lg-seat','s-'+(status||'none')];if(st.pending)cls.push('is-pending');if(st.blocked)cls.push('is-blocked');if(snap.selected===st.id&&snap.mode==='observe')cls.push('is-selected');if(flag)cls.push('is-flag');if(st.health)cls.push('is-health');if(busy.has(st.id))cls.push('is-busy');
 const label=`${st.full_name}${att?', '+att[0]:', chưa điểm danh'}${flag?', '+st.dayLabel:''}${st.health?', cần theo dõi sức khỏe':''}`;
 const g=st.gender==='Nữ'?'girl':st.gender==='Nam'?'boy':'';const face=g?`<img class="lg-face" src="/assets/students/student-face-${g}.webp" alt="" width="40" height="40" loading="lazy" decoding="async">`:`<span class="lg-face lg-face-x" aria-hidden="true">${esc((names.get(st.id)||'?').slice(0,1))}</span>`;
 return `<button type="button" class="${cls.join(' ')}${g?' g-'+g:''}" data-lg-student="${esc(st.id)}" aria-label="${esc(label)}" title="${esc(st.full_name)}">${flag?'<span class="lg-flag" aria-hidden="true">!</span>':''}${face}<span class="lg-name">${esc(names.get(st.id))}</span>${sub}${st.pending?'<span class="lg-pend" aria-hidden="true">Chờ gửi</span>':''}</button>`;
}

function roomHtml(snap,names,width){
 pagerHtml='';const byId=new Map(snap.students.map(s=>[s.id,s]));
 if(!snap.layoutConfirmed||!snap.order.length){
  return `<div class="lg-back">Lớp chưa có sơ đồ · hiển thị theo danh sách</div><div class="lg-roster">${snap.students.map(s=>seatTile(s,snap,names)).join('')}</div>`;
 }
 const groups=snap.order.filter(g=>Number(snap.layout[g-1]||0)>0);
 // Ô tối thiểu 76px để chữ đủ lớn; không đủ thì chia đôi lớp.
 const per=groups.length>2&&(width-(groups.length-1)*12-groups.length*10)/(groups.length*2)<66?2:groups.length;
 const pages=Math.ceil(groups.length/per);groupPage=Math.min(groupPage,pages-1);
 const shown=groups.slice(groupPage*per,groupPage*per+per);
 const maxDesks=Math.max(...shown.map(g=>Number(snap.layout[g-1]||0)));
 const cols=shown.map(g=>{
  const count=Number(snap.layout[g-1]||0);
  const desks=[];
  for(let d=maxDesks;d>=1;d--){
   if(d>count){desks.push('<div class="lg-desk lg-nodesk" aria-hidden="true"></div>');continue;}
   const seat=pos=>{const m=snap.seats.find(s=>s.group_no===g&&s.desk_no===d&&s.seat_no===pos);return seatTile(m&&byId.get(m.student_id),snap,names);};
   desks.push(`<div class="lg-desk" role="group" aria-label="Tổ ${g}, bàn ${d}">${seat(1)}${seat(2)}<span class="lg-dno" aria-hidden="true">${d}</span></div>`);
  }
  return `<div class="lg-group"><button type="button" class="lg-ghead" data-lg-group="${g}" aria-pressed="${snap.mode==='observe'&&String(selectedGroup)===String(g)&&!snap.selected}" title="Nhận xét cả tổ ${g}">Tổ ${g}</button>${desks.join('')}</div>`;
 }).join('');
 const pager=pages>1?`<div class="lg-pager" role="group" aria-label="Chọn nửa lớp">${Array.from({length:pages},(_,i)=>{const gs=groups.slice(i*per,i*per+per);return `<button type="button" data-lg-page="${i}" aria-pressed="${i===groupPage}">Tổ ${gs[0]}${gs.length>1?'–'+gs[gs.length-1]:''}</button>`;}).join('')}</div>`:'';
 pagerHtml=pager;return `<div class="lg-back" aria-hidden="true">Cuối lớp</div><div class="lg-groups" style="--lg-cols:${shown.length}">${cols}</div>`;
}

const RATINGS=[['positive','Tích cực'],['adequate','Đạt'],['reminder','Nhắc nhở'],['support','Hỗ trợ']];
function reviewState(){
 const panel=$('lessonReviewPanel'),radios=[...document.querySelectorAll('[name="quickLessonRating"]')];
 return {available:!!panel&&!panel.hidden&&radios.length>0,value:radios.find(r=>r.checked)?.value||'',disabled:!radios.length||radios.every(r=>r.disabled),state:$('lessonReviewState')?.textContent.trim()||'',msg:$('lessonReviewMessage')?.textContent.trim()||''};
}
function lessonReviewHtml(){
 const r=reviewState();
 if(!r.available)return `<div class="lg-sec"><div class="lg-sec-h">Đánh giá chung tiết học</div><p class="lg-note">Mở khi có tiết học trong ngày.</p></div>`;
 return `<div class="lg-sec"><div class="lg-sec-h">Đánh giá chung tiết học <span class="lg-badge ${r.state==='Đã xác nhận'?'ok':''}">${esc(r.state||'Chưa xác nhận')}</span></div>
 <div class="lg-grid2">${RATINGS.map(([k,l])=>`<button type="button" class="lg-btn r-${k}" data-lg-rate="${k}" title="${{positive:'Học tập tích cực',adequate:'Cơ bản đạt yêu cầu',reminder:'Cần nhắc nhở',support:'Cần hỗ trợ thêm'}[k]}" aria-pressed="${r.value===k}" ${r.disabled?'disabled':''}>${l}</button>`).join('')}</div>
 <button type="button" class="lg-btn lg-ghost" data-lg-review>Ghi thêm nhận định</button></div>`;
}
// Bài PPCT của tiết: kế hoạch đã công bố + giáo viên xác nhận "Đã dạy bài này" (module41).
const ppct={key:'',plan:null,saved:null,loading:false,editing:false,error:''};
async function loadPpct(){
 const c=window.TranPhuReportsContext?.(),sess=c?.session;if(!sess?.id)return;
 const key=sess.id;if(ppct.key===key)return;Object.assign(ppct,{key,plan:null,saved:null,loading:true,editing:false,error:''});queue();
 try{
  if(c.demo){ppct.plan='Tiết 24 · Bài 7: Hằng đẳng thức (dữ liệu mẫu)';}
  else{
   const r=await window.TranPhuPersonalPpct?.enrich?.({sessions:[{...sess,version:{id:sess.timetable_version_id}}]},c);const p=r?.sessions?.[0]?.ppct;
   if(p?.status==='matched'&&p.title)ppct.plan=(p.period?'Tiết '+p.period+' · ':'')+p.title;
   if(c.client&&!sess._pending){const q=await c.client.from('v4_session_ppct').select('*').eq('session_id',sess.id).maybeSingle();if(!q.error)ppct.saved=q.data||null;}
  }
 }catch{ppct.error='Chưa tải được PPCT.';}
 finally{if(ppct.key===key){ppct.loading=false;queue();}}
}
async function confirmPpct(label){
 const c=window.TranPhuReportsContext?.(),sess=c?.session;label=String(label||'').trim();if(!sess?.id||!label)return;
 ppct.error='';
 try{
  if(c.demo)ppct.saved={lesson_label:label,matches_plan:label===ppct.plan,confirmed_at:new Date().toISOString()};
  else{const r=await c.client.rpc('v4_confirm_session_ppct',{sess:sess.id,label,plan:ppct.plan||null});if(r.error)throw r.error;ppct.saved=r.data;}
  ppct.editing=false;say('Đã xác nhận bài dạy: '+label);
 }catch(e){ppct.error=/Chỉ giáo viên/.test(String(e?.message))?'Chỉ giáo viên của tiết được xác nhận trong ngày học.':'Chưa lưu được bài dạy. Kiểm tra kết nối rồi thử lại.';}
 queue();
}
function ppctHtml(snap){
 loadPpct();
 const head='<div class="lg-sec-h">Bài dạy theo PPCT'+(ppct.saved?' <span class="lg-badge ok">Đã xác nhận</span>':'')+'</div>';
 if(ppct.loading)return `<div class="lg-sec">${head}<p class="lg-note">Đang tải PPCT…</p></div>`;
 const label=ppct.saved?.lesson_label||ppct.plan;
 const body=label?`<p class="lg-ppct">${esc(label)}</p>`:`<p class="lg-note">${esc(ppct.error||'Chưa đối chiếu được bài theo kế hoạch cho tiết này.')}</p>`;
 const edit=ppct.editing?`<div class="lg-ppct-edit"><input id="lgPpctInput" maxlength="300" placeholder="Tên bài đã dạy" value="${esc(ppct.saved?.lesson_label||ppct.plan||'')}"><button type="button" class="lg-btn r-adequate" data-lg-ppct-save>Lưu</button></div>`:'';
 const actions=snap.locked?'':`<div class="lg-grid2">${ppct.plan&&!ppct.saved?'<button type="button" class="lg-btn r-positive" data-lg-ppct-ok>✓ Đã dạy bài này</button>':''}<button type="button" class="lg-btn lg-ghost" data-lg-ppct-edit>${ppct.saved||!ppct.plan?'Ghi bài đã dạy':'Bài khác…'}</button></div>`;
 return `<div class="lg-sec">${head}${body}${ppct.error&&label?`<p class="lg-note">${esc(ppct.error)}</p>`:''}${edit}${actions}</div>`;
}
function chipGrid(snap,cat,done,limit,ids){
 const list=sortedBehaviors(snap,cat),cut=showAllBehaviors?list:list.slice(0,limit);
 return `<div class="lg-grid2">${cut.map(code=>{const k=cat+'|'+code,on=done.has(k);return `<button type="button" class="lg-btn c-${cat}" data-lg-obs="${esc(k)}" ${on||snap.locked?'disabled':''} aria-pressed="${on}">${on?'✓ ':''}${esc(code)}</button>`;}).join('')}</div>`;
}
function endingSoon(snap){
 const st=window.TranPhuAutoLesson?.getStatus?.();if(!st||snap.locked||st.canWrite===false)return null;
 let end=Date.parse(st.scheduledEndAt||'');
 if(!Number.isFinite(end)){const c=window.TranPhuReportsContext?.(),t=(c?.times||[]).find(x=>Number(x.period_no)===Number(c?.session?.period_no));if(t?.end_time&&c?.session?.lesson_date)end=Date.parse(String(c.session.lesson_date).slice(0,10)+'T'+String(t.end_time).slice(0,5)+':00+07:00');}
 if(!Number.isFinite(end))return null;
 const mins=Math.ceil((end-Date.now())/60000);if(mins>5)return null;
 const r=reviewState();if(r.state==='Đã xác nhận')return null;
 return mins>0?'Còn '+mins+' phút · Đánh giá chung tiết học':'Đã hết giờ · Đánh giá chung tiết học';
}
function sideHtml(snap,names){
 const soon=endingSoon(snap),noSelection=snap.mode==='observe'&&!snap.selected&&!selectedGroup;
 const ratingNow=reviewState().available;
 return (soon&&!noSelection?`<div class="lg-soon" role="status">${esc(soon)}</div>${ratingNow?lessonReviewHtml():'<button type="button" class="lg-btn r-adequate" data-lg-goreview>Đánh giá tiết ngay</button>'}`:'')+sideBody(snap,names);
}
function sideBody(snap,names){
 const remaining=snap.students.filter(s=>!s.status||s.status==='auto').length;
 if(snap.mode==='attendance'){
  const b=BRUSHES.find(x=>x[0]===brush);
  return `<div class="lg-hint">Chạm tên học sinh để ghi: <b>${esc(b[1])}</b></div>
  <div class="lg-brushes" role="radiogroup" aria-label="Trạng thái sẽ ghi">${BRUSHES.map(([k,l,s])=>`<button type="button" role="radio" class="lg-brush b-${k}" data-lg-brush="${k}" aria-checked="${k===brush}"><span class="lg-sym" aria-hidden="true">${s}</span><span>${l}</span></button>`).join('')}</div>
  <button type="button" class="lg-rest" data-lg-rest ${remaining&&!snap.locked?'':'disabled'}>✓ Còn lại có mặt (${remaining})</button>`;
 }
 if(selectedGroup&&!snap.selected){
  const ids=groupIds(snap,selectedGroup);
  const done=new Set(snap.behaviors.filter(([c,code])=>ids.length&&ids.every(id=>snap.students.find(s=>s.id===id)?.obs.some(o=>o.category===c&&o.code===code))).map(([c,code])=>c+'|'+code));
  return `<div class="lg-who"><div><b>Tổ ${esc(selectedGroup)}</b><span>${ids.length} học sinh · nhận xét chung cho cả tổ</span></div><button type="button" class="lg-x" data-lg-deselect aria-label="Bỏ chọn tổ">✕</button></div>
  <div class="lg-cat">★ Nổi bật</div>${chipGrid(snap,'positive',done,4)}
  <div class="lg-cat">! Cần chú ý</div>${chipGrid(snap,'concern',done,4)}
  <div class="lg-grid2"><button type="button" class="lg-btn lg-ghost" data-lg-all>${showAllBehaviors?'Thu gọn':'Thêm nội dung'}</button></div>`;
 }
 const st=snap.students.find(s=>s.id===snap.selected);
 if(!st&&window.innerWidth<760&&!reviewOpen){const r=reviewState();return `<div class="lg-mini"><button type="button" class="lg-btn lg-ghost" data-lg-open-review>Đánh giá tiết${r.state==='Đã xác nhận'?' ✓':''}</button><button type="button" class="lg-btn lg-ghost" data-lg-open-review>Bài PPCT${ppct.saved?' ✓':''}</button></div>`;}
 if(!st&&window.innerWidth<760)return `<div class="lg-who"><div><b>Đánh giá tiết học</b><span>Chung cho cả lớp</span></div><button type="button" class="lg-x" data-lg-close-review aria-label="Đóng">✕</button></div>${lessonReviewHtml()}${ppctHtml(snap)}<div class="lg-grid2"><button type="button" class="lg-btn lg-ghost" data-lg-classic>Sơ đồ chi tiết</button><button type="button" class="lg-btn lg-ghost" data-lg-weekly>Báo cáo tuần</button></div>`;
 if(!st)return `${lessonReviewHtml()}${ppctHtml(snap)}<p class="lg-note">Cần nhận xét riêng: chạm <b>tên học sinh</b>. Nhận xét cả tổ: chạm <b>tên tổ</b>.</p>`;
 const done=new Set((st.obs||[]).map(o=>o.category+'|'+o.code));
 return `<div class="lg-who"><div><b>${esc(st.full_name)}</b><span>${esc(st.code)}${st.status&&STATUS[st.status]?' · '+STATUS[st.status][0]:''}${st.day==='notice'||st.day==='attention'?' · '+esc(st.dayLabel):''}</span></div><button type="button" class="lg-x" data-lg-deselect aria-label="Bỏ chọn học sinh">✕</button></div>
 <div class="lg-cat">★ Nổi bật</div>${chipGrid(snap,'positive',done,4)}
 <div class="lg-cat">! Cần chú ý</div>${chipGrid(snap,'concern',done,4)}
 ${showHealth?`<div class="lg-cat">✚ Sức khỏe</div>${chipGrid(snap,'health',done,8)}`:''}
 <div class="lg-grid3"><button type="button" class="lg-btn lg-ghost" data-lg-all>${showAllBehaviors?'Thu gọn':'Thêm'}</button><button type="button" class="lg-btn lg-ghost" data-lg-health aria-pressed="${showHealth}">Sức khỏe</button><button type="button" class="lg-btn lg-ghost" data-lg-detail>Ghi chú</button></div>`;
}
function groupIds(snap,g){return snap.seats.filter(x=>x.group_no===Number(g)&&x.student_id&&snap.students.some(s=>s.id===x.student_id)).map(x=>x.student_id);}

function availableHeight(grid){
 const top=grid.getBoundingClientRect().top+window.scrollY,nav=$('nav');
 let bottom=0;if(nav){const r=nav.getBoundingClientRect(),pos=getComputedStyle(nav).position;if(pos==='fixed'&&r.top>window.innerHeight/2)bottom=r.height;}
 return Math.max(window.innerWidth>=760?480:380,window.innerHeight-Math.min(top,140)-bottom-8);
}

function render(){
 renderQueued=false;
 const p=page();if(!p)return;
 const on=enabled()&&visible();
 p.classList.toggle('lg-on',on);
 let grid=$('lessonGrid');
 if(!on){if(grid)grid.hidden=true;classicToggle();return;}
 const snap=window.TranPhuLessonGrid.snapshot();
 if(!snap){if(grid)grid.hidden=true;p.classList.remove('lg-on');return;}
 if(!grid){grid=document.createElement('section');grid.id='lessonGrid';grid.className='lesson-grid';grid.setAttribute('aria-label','Sơ đồ toàn lớp');const anchor=p.querySelector('.seating-layout');p.insertBefore(grid,anchor);}
 grid.hidden=false;grid.dataset.mode=snap.mode;
 {const nav=$('nav'),r=nav?.getBoundingClientRect();grid.style.setProperty('--lg-nav',(nav&&getComputedStyle(nav).position==='fixed'&&r.top>window.innerHeight/2?Math.round(r.height):0)+'px');}
 if(!snap.selected)detail=false;if(snap.mode!=='observe')selectedGroup=null;
 p.classList.toggle('lg-detail',detail&&!!snap.selected);
 if(snap.selected||selectedGroup||snap.mode!=='observe')reviewOpen=false;
 grid.classList.toggle('lg-has-sel',snap.mode==='observe'&&(!!snap.selected||!!selectedGroup||reviewOpen));grid.classList.toggle('lg-mini-on',snap.mode==='observe'&&!snap.selected&&!selectedGroup&&!reviewOpen);
 const key=snap.cls+'|'+snap.period+'|'+snap.date;if(key!==lastKey){lastKey=key;last=null;message='';groupPage=0;selectedGroup=null;showAllBehaviors=false;showHealth=false;}
 const names=shortNames(snap.students),counts={present:0,absent:0,late:0,excused:0,none:0};
 for(const s of snap.students){if(s.status==='auto'||!s.status)counts.none++;else counts[s.status]++;}
 const room=grid.querySelector('.lg-room'),prevBottom=room?room.scrollHeight-room.clientHeight-room.scrollTop:0,hadRoom=!!room;
 const full=Math.min(grid.clientWidth||window.innerWidth,window.innerWidth),ng=Math.max(1,snap.layoutConfirmed?snap.order.filter(g=>Number(snap.layout[g-1]||0)>0).length:1);
 const fits=w=>(w-20-(ng-1)*12-ng*10)/(ng*2)>=66;
 // Bảng thao tác đặt bên phải chỉ khi vẫn thấy được cả lớp; nếu không thì đặt bên dưới để sơ đồ rộng nhất.
 const sideRight=window.innerWidth>=1100||window.innerWidth>=1000&&(fits(full-350)||!fits(full));grid.classList.toggle('lg-side-right',sideRight);
 const roomWidth=Math.max(280,(sideRight?full-350:full)-20);
 const auto=$('lessonAutoStatus'),autoText=auto&&!auto.hidden?auto.textContent.trim():'';
 const roomInner=roomHtml(snap,names,roomWidth),draftInput=$('lgPpctInput'),draft=draftInput?.value,draftFocus=document.activeElement===draftInput;
 grid.innerHTML=`<div class="lg-bar">
  <div class="lg-title"><b>${esc(snap.cls)} · Tiết ${esc(snap.period)} <small class="lg-total">${snap.students.length} HS</small></b><span>${esc(snap.subject||'')}${autoText?'<i class="lg-auto"> · '+esc(autoText)+'</i>':''}${snap.locked?' · Chỉ xem lại':''}</span></div>
  <div class="lg-modes" role="group" aria-label="Chế độ"><button type="button" data-lg-mode="attendance" aria-pressed="${snap.mode==='attendance'}">Điểm danh</button><button type="button" data-lg-mode="observe" aria-pressed="${snap.mode==='observe'}">Nhận xét</button></div>
  <div class="lg-counts" aria-label="Thống kê điểm danh"><span class="k-present">✓ ${counts.present}</span><span class="k-absent">V ${counts.absent}</span><span class="k-late">M ${counts.late}</span><span class="k-excused">P ${counts.excused}</span><span class="k-none">Chưa ${counts.none}</span></div>${pagerHtml}
 </div>
 <div class="lg-main"><div class="lg-room" tabindex="-1">${roomInner}<div class="lg-teacher">Bàn giáo viên</div></div>
 <div class="lg-side">${sideHtml(snap,names)}<p class="lg-msg" role="status" aria-live="polite"></p>
 <div class="lg-foot" data-mode="${snap.mode}"><button type="button" class="lg-btn lg-ghost" data-lg-classic>Sơ đồ chi tiết</button><button type="button" class="lg-btn lg-ghost" data-lg-weekly>Báo cáo tuần</button></div></div></div>`;
 {const i=$('lgPpctInput');if(i&&draft!=null){i.value=draft;if(draftFocus)i.focus();}}
 if(window.innerWidth>=760)grid.style.height=availableHeight(grid)+'px';else grid.style.height='';
 const nr=grid.querySelector('.lg-room');
 // Ô học sinh giãn theo chiều cao còn trống để lấp kín màn hình (máy tính bảng, laptop).
 const rows=Math.max(1,...[...nr.querySelectorAll('.lg-group')].map(g=>g.querySelectorAll('.lg-desk').length)),roster=nr.querySelector('.lg-roster');
 if(!roster){const free=nr.clientHeight-16-24-22-46-rows*16;grid.style.setProperty('--lg-seat-h',Math.round(Math.max(70,Math.min(130,free/rows)))+'px');}
 else grid.style.setProperty('--lg-seat-h','72px');
 const tile=nr.querySelector('.lg-seat:not(.lg-empty)');if(tile){const h=parseFloat(grid.style.getPropertyValue('--lg-seat-h'))||60;grid.style.setProperty('--lg-face',Math.round(Math.max(22,Math.min(46,h*.34)))+'px');grid.style.setProperty('--lg-name-size',Math.round(Math.max(15,Math.min(21,h*.21,(tile.clientWidth-8)/3.6)))+'px');}
 requestAnimationFrame(()=>{nr.scrollTop=nr.scrollHeight-nr.clientHeight-(hadRoom?prevBottom:0);
  if(window.innerWidth<760&&grid.classList.contains('lg-has-sel')){const side=grid.querySelector('.lg-side'),sel=nr.querySelector('.is-selected');if(side&&sel){const gap=sel.getBoundingClientRect().bottom-side.getBoundingClientRect().top+12;if(gap>0)nr.scrollBy({top:gap,behavior:'smooth'});}}});
 paintMessage();
}
function queue(){if(renderQueued)return;renderQueued=true;requestAnimationFrame(render);}

function classicToggle(){
 const dock=document.querySelector('#classPage .class-primary-actions');if(!dock)return;
 let b=$('lgBackToGrid');
 if(enabled()){if(b)b.remove();return;}
 if(!b){b=document.createElement('button');b.type='button';b.id='lgBackToGrid';b.className='btn outline';b.textContent='Xem toàn lớp';b.onclick=()=>{store.set(VIEW_KEY,'grid');queue();};dock.prepend(b);}
}

async function tapStudent(id){
 const api=window.TranPhuLessonGrid,snap=api.snapshot();if(!snap)return;
 if(snap.mode==='observe'){selectedGroup=null;showAllBehaviors=false;api.select(snap.selected===id?null:id);return;}
 if(snap.locked)return say(snap.hasSession?'Tiết này chỉ được xem lại, không ghi thêm.':'Cần mở tiết học trước khi điểm danh.');
 if(busy.has(id)){again.add(id);return;}
 const st=snap.students.find(s=>s.id===id);if(!st)return;
 const prev=st.status&&st.status!=='auto'?st.status:'';
 const next=prev===brush?(brush==='present'?null:'present'):brush;if(!next)return;
 busy.add(id);queue();
 try{await api.attend(id,next);last=prev?{id,status:prev}:null;say(`${STATUS[next][0]}: ${st.full_name}`);}
 catch{say('Chưa lưu được. Kiểm tra kết nối rồi thử lại.');}
 finally{busy.delete(id);queue();if(again.delete(id))setTimeout(()=>tapStudent(id),0);}
}
async function undo(){
 if(!last)return;const {id,status}=last;last=null;
 busy.add(id);queue();
 try{await window.TranPhuLessonGrid.attend(id,status);say('Đã hoàn tác');last=null;}
 catch{say('Chưa hoàn tác được.');}finally{busy.delete(id);queue();}
}
async function observe(key){
 const api=window.TranPhuLessonGrid,snap=api.snapshot();if(!snap)return;
 const i=key.indexOf('|'),cat=key.slice(0,i),code=key.slice(i+1);
 if(selectedGroup&&!snap.selected){const g=selectedGroup,n=await api.observeGroup(groupIds(snap,g),cat,code,'Tổ '+g);if(n>0){countUse(snap,cat,code);say(`${code}: ${n} học sinh Tổ ${g}`);}else if(n===0)say('Cả tổ đã có nhận xét này.');queue();return;}
 if(!snap.selected)return;const st=snap.students.find(s=>s.id===snap.selected);
 countUse(snap,cat,code);
 try{await api.observe(snap.selected,cat,code);last=null;say(`${code}: ${st?.full_name||''}`);}catch{say('Chưa lưu được nhận xét.');}
 queue();
}
function rate(value){
 const radio=document.querySelector(`[name="quickLessonRating"][value="${value}"]`),form=$('saveLessonReview');
 if(!radio||radio.disabled||!form)return say('Chưa ghi được đánh giá tiết lúc này.');
 radio.checked=true;radio.dispatchEvent(new Event('change',{bubbles:true}));form.requestSubmit();say('Đang lưu đánh giá tiết…');last=null;queue();
}
function openReview(){
 const r=$('lessonReviewPanel');
 if(!r||r.hidden)return say('Đánh giá tiết mở khi có tiết học trong ngày.');
 r.open=true;r.scrollIntoView({behavior:'smooth',block:'start'});
}

document.addEventListener('click',e=>{
 const grid=e.target.closest('#lessonGrid');
 if(!grid){
  if(e.target.closest('#classPage [data-close-panel]')){detail=false;queue();}
  return;
 }
 const t=e.target.closest('button');if(!t||t.disabled)return;
 if(t.dataset.lgStudent)return void tapStudent(t.dataset.lgStudent);
 if(t.dataset.lgBrush){brush=t.dataset.lgBrush;return queue();}
 if(t.dataset.lgMode){showAllBehaviors=false;showHealth=false;return window.TranPhuLessonGrid.setMode(t.dataset.lgMode);}
 if(t.dataset.lgPage!==undefined){groupPage=Number(t.dataset.lgPage);return queue();}
 if(t.hasAttribute('data-lg-rest'))return void window.TranPhuLessonGrid.markRest();
 if(t.hasAttribute('data-lg-undo'))return void undo();
 if(t.dataset.lgObs)return void observe(t.dataset.lgObs);
 if(t.dataset.lgGroup){const api=window.TranPhuLessonGrid,snap=api.snapshot();selectedGroup=String(selectedGroup)===t.dataset.lgGroup&&!snap.selected&&snap.mode==='observe'?null:t.dataset.lgGroup;showAllBehaviors=false;if(snap.mode!=='observe')api.setMode('observe');if(snap.selected)api.select(null);else queue();return;}
 if(t.dataset.lgRate)return void rate(t.dataset.lgRate);
 if(t.hasAttribute('data-lg-open-review')){reviewOpen=true;queue();return;}
 if(t.hasAttribute('data-lg-close-review')){reviewOpen=false;queue();return;}
 if(t.hasAttribute('data-lg-goreview')){reviewOpen=true;window.TranPhuLessonGrid.setMode('observe');return;}
 if(t.hasAttribute('data-lg-ppct-ok'))return void confirmPpct(ppct.plan);
 if(t.hasAttribute('data-lg-ppct-edit')){ppct.editing=!ppct.editing;queue();return;}
 if(t.hasAttribute('data-lg-ppct-save'))return void confirmPpct(document.getElementById('lgPpctInput')?.value);
 if(t.hasAttribute('data-lg-weekly'))return void document.querySelector('#classPage [data-goto="progress"]')?.click();
 if(t.hasAttribute('data-lg-deselect')){selectedGroup=null;return window.TranPhuLessonGrid.select(null);}
 if(t.hasAttribute('data-lg-all')){showAllBehaviors=!showAllBehaviors;return queue();}
 if(t.hasAttribute('data-lg-health')){showHealth=!showHealth;return queue();}
 if(t.hasAttribute('data-lg-detail')){detail=true;queue();return;}
 if(t.hasAttribute('data-lg-review'))return openReview();
 if(t.hasAttribute('data-lg-classic')){store.set(VIEW_KEY,'classic');page()?.classList.remove('lg-on','lg-detail');const g=$('lessonGrid');if(g)g.hidden=true;classicToggle();return;}
});
document.addEventListener('keydown',e=>{
 if(!visible()||!enabled()||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]'))return;
 const snap=window.TranPhuLessonGrid.snapshot();if(!snap||snap.mode!=='attendance')return;
 const i=Number(e.key)-1;if(i>=0&&i<BRUSHES.length){brush=BRUSHES[i][0];queue();e.preventDefault();}
});
document.addEventListener('tranphu:lesson-render',queue);document.addEventListener('tranphu:lesson-status',queue);setInterval(()=>{if(!document.hidden&&visible()&&enabled())queue();},30000);
window.addEventListener('resize',queue);
const watch=()=>{const p=page();if(p)new MutationObserver(queue).observe(p,{attributes:true,attributeFilter:['hidden']});for(const id of ['lessonReviewState','lessonReviewMessage','lessonReviewPanel']){const n=$(id);if(n)new MutationObserver(queue).observe(n,id==='lessonReviewPanel'?{attributes:true,attributeFilter:['hidden']}:{childList:true,characterData:true,subtree:true});}};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();
