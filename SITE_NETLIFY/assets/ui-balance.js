/* Gọn nút lệnh: trên điện thoại, nhóm nhiều lựa chọn được thu thành danh mục xổ ra (select).
   Nút gốc vẫn giữ nguyên trong DOM; chọn trong danh mục sẽ bấm đúng nút gốc nên không đổi nghiệp vụ. */
(()=>{'use strict';
const compactAllowed=(()=>{try{return localStorage.getItem('tranphu-compact-menus')!=='off';}catch{return true;}})();
const PHONE=()=>compactAllowed&&window.innerWidth<760;
document.documentElement.classList.toggle('ub-compact',compactAllowed);
// Nhóm lựa chọn: chuyển thành danh mục khi từ 3 lựa chọn hoặc nhãn quá dài.
const GROUPS=[['#overviewScope','Phạm vi'],['#reportWorkScope','Phạm vi'],['#gvcnReportTabs','Nội dung']];
const label=b=>(b.textContent||'').replace(/\s+/g,' ').trim();
const shown=b=>!b.hidden&&getComputedStyle(b).display!=='none'||b.dataset.ubHidden==='1';
function pressed(b){return b.getAttribute('aria-pressed')==='true'||b.classList.contains('on');}
function enhance(sel,title){
 const g=document.querySelector(sel);if(!g)return;
 const buttons=[...g.querySelectorAll(':scope>button')].filter(b=>!b.hidden);
 const long=buttons.reduce((n,b)=>n+label(b).length,0)>26;
 const collapse=PHONE()&&(buttons.length>=3||long)&&buttons.length>1;
 g.classList.toggle('ub-collapsed',collapse);
 let wrap=g.querySelector(':scope>.ub-select');
 if(!collapse){if(wrap)wrap.hidden=true;return;}
 if(!wrap){wrap=document.createElement('label');wrap.className='ub-select';wrap.innerHTML=`<span>${title}</span><select></select>`;g.prepend(wrap);
  wrap.querySelector('select').addEventListener('change',e=>{const b=buttons2(g)[Number(e.target.value)];if(b&&!b.disabled)b.click();});}
 wrap.hidden=false;
 const select=wrap.querySelector('select'),list=buttons2(g),html=list.map((b,i)=>`<option value="${i}" ${b.disabled?'disabled':''}>${label(b).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}</option>`).join('');
 if(select.dataset.html!==html){select.innerHTML=html;select.dataset.html=html;}
 const idx=list.findIndex(pressed);if(idx>=0&&select.value!==String(idx))select.value=String(idx);
}
function buttons2(g){return [...g.querySelectorAll(':scope>button')].filter(b=>!b.hidden);}

// Công cụ sơ đồ (Xếp chỗ): gom các lệnh phụ vào một danh mục, giữ nút Chốt sơ đồ.
function seatingTools(){
 const bar=document.querySelector('#homeroomPage .layoutConfirmBar');if(!bar)return;
 const page=document.getElementById('homeroomPage');
 const items=[['seatingRosterToggle','Danh sách học sinh chưa xếp'],['seatingExpand','Mở rộng sơ đồ'],['seatingOptions','Số tổ / số bàn'],['seatingRotation','Luân chuyển hằng tuần'],['[data-goto="students"]','Quản lý học sinh']];
 const find=id=>id.startsWith('[')?page.querySelector(id):document.getElementById(id);
 page.classList.toggle('ub-seat-collapsed',PHONE());
 let wrap=bar.querySelector('.ub-tools');
 if(!PHONE()){if(wrap)wrap.hidden=true;return;}
 if(!wrap){wrap=document.createElement('label');wrap.className='ub-select ub-tools';wrap.innerHTML='<span class="ub-sr">Công cụ sơ đồ</span><select><option value="">Công cụ sơ đồ…</option></select>';bar.prepend(wrap);
  wrap.querySelector('select').addEventListener('change',e=>{const el=find(e.target.value);e.target.value='';if(!el)return;
   if(el.tagName==='DETAILS'){el.open=!el.open;el.scrollIntoView({block:'start',behavior:'smooth'});}else el.click();});}
 wrap.hidden=false;
 const select=wrap.querySelector('select'),html='<option value="">Công cụ sơ đồ…</option>'+items.filter(([id])=>{const el=find(id);return el&&!el.hidden;}).map(([id,t])=>{const el=find(id),on=el.tagName==='DETAILS'?el.open:el.getAttribute('aria-pressed')==='true'||el.getAttribute('aria-expanded')==='true';return `<option value='${id}'>${on?'✓ ':''}${t}</option>`;}).join('');
 if(select.dataset.html!==html){select.innerHTML=html;select.dataset.html=html;}
}

// Ẩn nhãn chữ phía trên ô chọn/ô ngày ở các thanh lọc (Lớp, Tiết, Môn, Ngày trong tuần…): giá trị trong ô đã tự nói rõ.
// Nhãn vẫn ở trong DOM (ẩn trực quan) để trình đọc màn hình và nhãn gắn với ô vẫn hoạt động. Không áp dụng cho biểu mẫu nhập liệu, hộp thoại.
const LABEL_SCOPES='#homePage #lessonSelection label,#progressPage label,#overviewPage label,#homeroomPage .seating-context label,.student-manager-filters label,.ub-select';
function hideLabels(){
 for(const label of document.querySelectorAll(LABEL_SCOPES)){
  if(label.closest('dialog,form:not(.report-form),.rotation-form'))continue;
  const control=label.querySelector('select,input:not([type=checkbox]):not([type=radio])');if(!control)continue;
  let text='';
  for(const node of [...label.childNodes]){
   if(node.nodeType===3&&node.textContent.trim()){text+=node.textContent.trim()+' ';const span=document.createElement('span');span.className='ub-sr';span.textContent=node.textContent;label.replaceChild(span,node);}
   else if(node.nodeType===1&&node.tagName==='SPAN'&&!node.contains(control)&&!node.classList.contains('ub-sr')){text+=node.textContent.trim()+' ';node.classList.add('ub-sr');}
  }
  if(text&&!control.getAttribute('aria-label'))control.setAttribute('aria-label',text.trim());
  if(text&&!control.title)control.title=text.trim();
 }
}
// Cỡ chữ Vừa/Lớn: nút ở chân trang, nhớ trên máy. Trang tiết học dạng Toàn lớp tự co giãn nên không phóng to thêm.
const FONT_KEY='tranphu-font-size';
function applyFont(){let large=false;try{large=localStorage.getItem(FONT_KEY)==='large';}catch{}document.documentElement.classList.toggle('tp-large',large);const b=document.getElementById('fontSizeToggle');if(b){b.textContent=large?'Chữ vừa':'Chữ lớn';b.setAttribute('aria-pressed',String(large));}}
function fontToggle(){const links=document.querySelector('.portal-footer .footer-links');if(!links||document.getElementById('fontSizeToggle'))return;const b=document.createElement('button');b.type='button';b.id='fontSizeToggle';b.className=links.querySelector('button')?.className||'';b.addEventListener('click',()=>{let large=false;try{large=localStorage.getItem(FONT_KEY)==='large';localStorage.setItem(FONT_KEY,large?'normal':'large');}catch{}applyFont();});links.prepend(b);applyFont();}
applyFont();
// Xếp chỗ theo kiểu Toàn lớp: tên gọi ngắn (trùng thì thêm chữ đầu của họ), tên đầy đủ ở title/aria.
function seatingNames(){
 const ed=document.getElementById('seatingEditor');if(!ed)return;
 const seats=[...ed.querySelectorAll('.seat .studentName')];if(!seats.length)return;
 const full=n=>n.dataset.full||n.textContent.trim(),parts=t=>t.split(/\s+/).filter(Boolean);
 const count=new Map();for(const n of seats){const g=parts(full(n)).slice(-1)[0]||'';count.set(g,(count.get(g)||0)+1);}
 for(const n of seats){const f=full(n),p=parts(f),g=p.slice(-1)[0]||f,short=count.get(g)>1&&p.length>1?g+' '+p[0][0]+'.':g;
  if(!n.dataset.full){n.dataset.full=f;const b=n.closest('.seat');if(b){b.title=f;if(!b.getAttribute('aria-label'))b.setAttribute('aria-label',f);}}
  if(n.textContent!==short)n.textContent=short;}
 for(const h of ed.querySelectorAll('.group>h3')){const t=h.textContent.replace(/\s*·\s*\d+\s*bàn.*$/,'');if(t!==h.textContent)h.textContent=t;}
}
let queued=false;
function run(){if(compactAllowed)seatingNames();fontToggle();queued=false;for(const [s,t] of GROUPS)enhance(s,t);seatingTools();if(compactAllowed)hideLabels();}
function queue(){if(!queued){queued=true;requestAnimationFrame(run);}}
const mo=new MutationObserver(list=>{if(list.some(m=>!(m.target.closest&&m.target.closest('.ub-select'))))queue();});
function start(){mo.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-pressed','class','hidden','open','aria-expanded']});run();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
window.addEventListener('resize',queue);
})();
