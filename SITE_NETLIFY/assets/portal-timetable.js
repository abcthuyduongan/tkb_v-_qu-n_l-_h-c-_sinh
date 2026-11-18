/* Keep the original timetable renderer; place its actions in the portal title bar. */
(()=>{'use strict';
 const frame=document.getElementById('schoolTimetableFrame');
 const share=document.getElementById('timetableShare'),print=document.getElementById('timetablePrint');
 if(!frame||!share||!print)return;
 const observers=new WeakMap();
 function theme(target){
  const doc=target.contentDocument;if(!doc?.querySelector('.page-shell,.admin-shell'))return;
  doc.documentElement.classList.add('portal-embedded');
  doc.documentElement.classList.toggle('portal-management',!!window.TranPhuReportsContext?.().admin);
  if(!doc.getElementById('portalFrameTokens')){const tokens=doc.createElement('link');tokens.id='portalFrameTokens';tokens.rel='stylesheet';tokens.href='/assets/portal-tokens.css?v=62';doc.head.append(tokens);}
  if(!doc.getElementById('portalFrameTheme')){const css=doc.createElement('link');css.id='portalFrameTheme';css.rel='stylesheet';css.href='/assets/portal-timetable.css?v=102';doc.head.append(css);}
  if(!observers.has(doc)){const content=doc.querySelector('.page-shell,.admin-shell');const resize=()=>{if(!target.getClientRects().length)return;const h=Math.ceil(content.getBoundingClientRect().height+16);if(h>0&&target.style.height!==h+'px'){target.style.minHeight='0';target.style.height=h+'px';}};const observer=new ResizeObserver(resize);observer.observe(content);observers.set(doc,observer);resize();}
  if(target===frame){markToday(doc);mineByDefault(doc);try{doc.documentElement.classList.toggle('portal-compact',localStorage.getItem('tranphu-compact-menus')!=='off');}catch{}}
  if(target===frame){share.disabled=!doc.getElementById('shareBtn');print.disabled=!doc.getElementById('printBtn');}
 }
 // Giáo viên mở TKB lần đầu trong phiên: mặc định "TKB giáo viên" của chính mình, xem theo Bài học (PPCT).
 // Chỉ chọn qua các ô chọn sẵn có của TKB gốc; người dùng đổi lại thì giữ lựa chọn đó.
 function mineByDefault(doc){
  const store=k=>{try{return sessionStorage.getItem(k);}catch{return '1';}},legacy=(()=>{try{return localStorage.getItem('tranphu-compact-menus')==='off';}catch{return false;}})();
  const c=window.TranPhuReportsContext?.();if(legacy||!c||c.admin||store('tranphu-tkb-mine')==='1')return;
  const view=doc.getElementById('viewSelect'),entity=doc.getElementById('entitySelect'),name=String(c.profile?.teacher_name||'').trim();
  if(!view||!entity||!name||![...view.options].some(o=>o.value==='teacher'))return;
  try{sessionStorage.setItem('tranphu-tkb-mine','1');}catch{}
  const norm=v=>String(v||'').normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
  view.value='teacher';view.dispatchEvent(new Event('change',{bubbles:true}));
  setTimeout(()=>{const opt=[...entity.options].find(o=>norm(o.textContent)===norm(name));if(opt){entity.value=opt.value;entity.dispatchEvent(new Event('change',{bubbles:true}));}
   const lesson=doc.getElementById('lessonMode');if(lesson&&lesson.getAttribute('aria-pressed')!=='true'&&!lesson.closest('[hidden]'))lesson.click();},60);
 }
 // Làm nổi bật ngày hôm nay trong TKB (chỉ thêm lớp CSS, không đổi dữ liệu TKB) và đưa thẻ hôm nay vào tầm nhìn trên điện thoại.
 const marked=new WeakSet();
 function markToday(doc){
  const names=['Chủ Nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'];
  const wd=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date()));
  let todayCardRow=null;
  const todayText=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date());
  const apply=()=>{
   for(const td of doc.querySelectorAll('.lesson-mobile-table td'))td.classList.toggle('portal-nolesson',/^\s*Chưa có bài học\s*$/i.test(td.querySelector('strong')?.textContent||''));
   for(const th of doc.querySelectorAll('.lesson-mobile-table th[rowspan]')){const on=th.textContent.includes(todayText);th.classList.toggle('portal-today',on);let row=th.parentElement,n=Number(th.getAttribute('rowspan'))||1;while(row&&n-->0){row.classList.toggle('portal-today',on);if(on&&!todayCardRow)todayCardRow=row;row=row.nextElementSibling;}}
   const norm=v=>String(v||'').trim().toLowerCase();
   let todayCard=null;
   for(const card of doc.querySelectorAll('.day-card')){const on=norm(card.querySelector('h4')?.textContent)===norm(names[wd]);card.classList.toggle('portal-today',on);if(on)todayCard=card;}
   const heads=[...doc.querySelectorAll('.desktop-grid .day-head')],col=heads.findIndex(h=>{const t=norm(h.textContent).replace(/\s+/g,' ');return t===('thứ '+(wd+1))||t.startsWith('thứ '+(wd+1)+' ')||t.includes(todayText);});
   heads.forEach((h,i)=>h.classList.toggle('portal-today',i===col));
   const cells=[...doc.querySelectorAll('.desktop-grid .schedule-cell')];cells.forEach((c,i)=>c.classList.toggle('portal-today',col>=0&&heads.length&&i%heads.length===col));
   todayCard=todayCard||todayCardRow;
   if(todayCard&&!todayCard.dataset.portalScrolled&&window.innerWidth<760&&!frame.hidden&&frame.getClientRects().length){todayCard.dataset.portalScrolled='1';const top=frame.getBoundingClientRect().top+window.scrollY+todayCard.offsetTop-90;if(top>window.innerHeight/2)window.scrollTo({top,behavior:'smooth'});}
  };
  apply();
  if(!marked.has(doc)){marked.add(doc);for(const id of ['mobileSchedule','desktopSchedule']){const n=doc.getElementById(id);if(n)new MutationObserver(apply).observe(n,{childList:true,subtree:false});}}
 }
 for(const target of [frame,document.getElementById('timetableAdminFrame')].filter(Boolean)){target.addEventListener('load',()=>theme(target));theme(target);}
 function notify(message){const node=document.getElementById('toast');node.textContent=message;node.classList.add('show');setTimeout(()=>{if(node.textContent===message)node.classList.remove('show');},3500);}
 share.addEventListener('click',async()=>{
  const doc=frame.contentDocument;if(!doc)return;
  const url=new URL('/tra-cuu/',location.origin);
  for(const [key,id] of [['mode','viewSelect'],['id','entitySelect'],['version','versionSelect']]){const value=doc.getElementById(id)?.value;if(value&&value!=='demo')url.searchParams.set(key,value);}
  try{if(navigator.share)await navigator.share({title:doc.title,text:'Thời khóa biểu Trần Phú',url:url.href});else{await navigator.clipboard.writeText(url.href);notify('Đã sao chép liên kết TKB');}}
  catch(error){if(error.name!=='AbortError')notify('Chưa thể chia sẻ. Vui lòng thử lại.');}
 });
 print.addEventListener('click',()=>frame.contentDocument?.getElementById('printBtn')?.click());
})();
