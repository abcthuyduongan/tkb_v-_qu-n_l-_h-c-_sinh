/* Trang Đánh giá: danh sách "Các tiết hôm nay" của giáo viên, mỗi tiết vào bằng 1 chạm.
   Dữ liệu lấy từ kế hoạch dạy đã có trong v4.js (window.TranPhuLessonGrid.today), mở tiết bằng đúng hàm startLesson. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let queued=false,busy=false;
function render(){
 queued=false;
 const home=$('homePage'),card=home?.querySelector('.current-lesson');if(!card||home.hidden)return;
 const data=window.TranPhuLessonGrid?.today?.();
 let box=$('homeToday');
 if(!data||!data.slots.length){if(box)box.hidden=true;return;}
 if(!box){box=document.createElement('section');box.id='homeToday';box.className='home-today';box.setAttribute('aria-label','Các tiết hôm nay');const after=$('startLesson');after?.parentElement?.insertBefore(box,after.nextSibling);}
 box.hidden=false;
 const rows=data.slots.map(s=>{
  const state=s.end<=data.now?'done':s.start<=data.now?'now':'next';
  const label=state==='now'?'Đang dạy':state==='done'?'Đã qua':'Sắp tới';
  return `<li class="ht-row ht-${state}"><span class="ht-p">T${esc(s.period_no)}</span><span class="ht-main"><b>${esc(s.class_code)} · ${esc(s.subject)}</b><small>${esc(s.start_time)}–${esc(s.end_time)} · ${label}</small></span><button type="button" class="ht-go" data-ht-class="${esc(s.class_code)}" data-ht-period="${esc(s.period_no)}" data-ht-subject="${esc(s.subject)}" ${s.allowed&&!busy?'':'disabled'}>Vào</button></li>`;
 }).join('');
 const html=`<h3>Các tiết hôm nay</h3><ol>${rows}</ol>`;
 if(box.dataset.html!==html){box.innerHTML=html;box.dataset.html=html;}
}
function queue(){if(!queued){queued=true;requestAnimationFrame(render);}}
document.addEventListener('click',async e=>{
 const b=e.target.closest('#homeToday [data-ht-class]');if(!b||b.disabled||busy)return;
 busy=true;queue();
 try{await window.TranPhuLessonGrid.openSlot(b.dataset.htClass,Number(b.dataset.htPeriod),b.dataset.htSubject);}
 finally{busy=false;queue();}
});
const start=()=>{const s=$('homeLessonSummary');if(s)new MutationObserver(queue).observe(s,{childList:true,subtree:true,characterData:true});const h=$('homePage');if(h)new MutationObserver(queue).observe(h,{attributes:true,attributeFilter:['hidden']});queue();};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
setInterval(()=>{if(!document.hidden)queue();},60000);
})();
