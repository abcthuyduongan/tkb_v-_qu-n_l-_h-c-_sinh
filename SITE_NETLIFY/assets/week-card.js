/* Thẻ tuần cho GVCN: em nổi bật, em có vấn đề lặp lại, em vắng/muộn nhiều, em chưa được ghi nhận.
   Chỉ đọc số liệu báo cáo tuần đã tải (TranPhuReports.parentContext); không tự xếp loại học sinh. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let lastKey='',queued=false;
function occurrence(o){if(o.session_id)return 'lesson:'+o.session_id;const d=new Date(o.observed_at||'');return Number.isFinite(d.getTime())?'day:'+new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}).format(d):'';}
function build(r){
 const data=r.data||{},students=(data.students||[]).filter(s=>s&&s.id),obs=data.observations||[];
 const byStudent=new Map(students.map(s=>[String(s.id),{s,pos:0,repeat:new Map(),any:0}]));
 for(const o of obs){const row=byStudent.get(String(o.student_id));if(!row)continue;row.any++;
  if(o.category==='positive')row.pos++;
  if(o.category==='concern'&&o.behavior_code){const k=o.behavior_code,set=row.repeat.get(k)||new Set(),oc=occurrence(o);if(oc)set.add(oc);row.repeat.set(k,set);}}
 const rows=[...byStudent.values()];
 const top=rows.filter(x=>x.pos>0).sort((a,b)=>b.pos-a.pos).slice(0,6).map(x=>[x.s,'★ '+x.pos+' lượt tích cực']);
 const repeat=rows.map(x=>[x.s,[...x.repeat].filter(([,v])=>v.size>=2).map(([k,v])=>k+' ('+v.size+' tiết)')]).filter(([,l])=>l.length).map(([s,l])=>[s,l.join(', ')]);
 const att=students.map(s=>[s,Number(s.absent||0),Number(s.late||0)]).filter(([,a,l])=>a+l>=2).sort((a,b)=>b[1]+b[2]-a[1]-a[2]).map(([s,a,l])=>[s,[a?a+' vắng':'',l?l+' muộn':''].filter(Boolean).join(' · ')]);
 const none=rows.filter(x=>!x.any).map(x=>[x.s,'']);
 const list=(title,cls,items,empty)=>`<div class="wk-col ${cls}"><h4>${title} <span>${items.length}</span></h4>${items.length?`<ul>${items.slice(0,6).map(([s,t])=>`<li><button type="button" data-wk-student="${esc(s.id)}"><b>${esc(s.full_name)}</b>${t?`<small>${esc(t)}</small>`:''}</button></li>`).join('')}</ul>${items.length>6?`<p>và ${items.length-6} em khác (xem tab Theo học sinh).</p>`:''}`:`<p>${empty}</p>`}</div>`;
 return `<h3>Tóm tắt tuần</h3><div class="wk-grid">${list('Nổi bật','wk-pos',top,'Chưa có ghi nhận tích cực.')}${list('Cần chú ý lặp lại','wk-con',repeat,'Không có nội dung lặp lại từ 2 tiết.')}${list('Vắng / muộn nhiều','wk-att',att,'Không có em vắng hoặc muộn từ 2 lượt.')}${list('Chưa được ghi nhận','wk-none',none,'Em nào cũng đã có ghi nhận.')}</div><p class="wk-note">Số lượt chỉ để GVCN xem lại; không tự kết luận về học sinh. Chạm tên để xem chi tiết.</p>`;
}
function render(){
 queued=false;
 const host=$('reportResult');if(!host)return;
 const r=window.TranPhuReports?.parentContext?.();
 let card=$('weekCard');
 if(!r||r.selected){if(card)card.remove();lastKey='';return;}
 const key=[r.from,r.to,r.classLabel,(r.data?.observations||[]).length,(r.data?.students||[]).length].join('|');
 if(card&&key===lastKey&&host.firstElementChild===card)return;
 lastKey=key;
 if(!card){card=document.createElement('section');card.id='weekCard';card.className='week-card box';}
 card.innerHTML=build(r);if(host.firstElementChild!==card)host.prepend(card);
}
function queue(){if(!queued){queued=true;requestAnimationFrame(render);}}
document.addEventListener('click',e=>{const b=e.target.closest('#weekCard [data-wk-student]');if(!b)return;const sel=$('reportStudent');if(!sel)return;
 if(![...sel.options].some(o=>o.value===b.dataset.wkStudent))return;sel.value=b.dataset.wkStudent;sel.dispatchEvent(new Event('change',{bubbles:true}));window.TranPhuReports?.make?.();});
const start=()=>{const h=$('reportResult');if(h)new MutationObserver(m=>{if(m.some(x=>[...x.addedNodes,...x.removedNodes].some(n=>n.id!=='weekCard')))queue();}).observe(h,{childList:true});document.addEventListener('tranphu:report-scope',queue);queue();};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
