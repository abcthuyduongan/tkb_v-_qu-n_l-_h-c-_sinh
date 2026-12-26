/* Khung quản trị: mỗi mục một màn. Chỉ sắp lại các khối có sẵn, giữ nguyên ID và phần xử lý. */
(()=>{'use strict';
const root=document.getElementById('adminWorkspace');if(!root)return;
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),sb=window.TkbAdminClient;
const embedded=window.parent!==window;
const VIEWS=[['tkb','Thời khóa biểu'],['phan-cong','Phân công'],['ppct','PPCT'],['tuan','Tuần học'],['qr','Mã QR']],PEOPLE=[['tai-khoan','Tài khoản'],['doi-chieu','Đối chiếu quyền'],['cai-dat','Cài đặt'],['gop-y','Góp ý']];
const LINKS=[['/#/viec','Việc cần xử lý'],['/#/lop','Lớp và học sinh']];
const ALIAS={adminCurriculum:'ppct',adminCalendar:'tuan',adminTeacherQr:'qr',versionsList:'tkb',timetableMetadataForm:'nap',validationSummary:'nap'};
root.querySelector('.admin-publish-guide')?.remove();
const nav=document.createElement('nav');nav.className='console-nav';nav.setAttribute('aria-label','Mục quản trị');
const item=([id,label])=>`<a href="#${id}" data-view="${id}">${label}</a>`;
nav.innerHTML='<div>'+VIEWS.map(item).join('')+(embedded?'':'<hr>'+PEOPLE.map(item).join(''))+'</div>'+(embedded?'':'<div class="console-other">'+LINKS.map(([h,l])=>`<a href="${h}">${l}</a>`).join('')+'</div>');
const body=document.createElement('div');body.className='console-body';const views={};
for(const [id] of [...VIEWS,...PEOPLE]){const v=views[id]=document.createElement('section');v.className='console-view';v.dataset.console=id;v.hidden=true;body.append(v);}
root.append(nav,body);root.classList.add('console');

/* Thời khóa biểu: danh sách bản trước, nạp bản mới theo 3 bước */
const grid=root.querySelector(':scope > .admin-grid'),[infoCard,fileCard]=grid.children,previewCard=root.querySelector('.preview-card'),versionCard=$('versionsList').closest('.admin-card');
const wizard=document.createElement('section');wizard.id='importWizard';wizard.className='admin-card wizard';wizard.hidden=true;views.tkb.append(wizard);
wizard.innerHTML='<div class="section-row"><h2>Nạp thời khóa biểu mới</h2><button type="button" class="secondary-btn" id="closeWizard">Đóng</button></div><ol class="stepper"><li data-s="1">Thông tin</li><li data-s="2">Chọn tệp</li><li data-s="3">Kiểm tra và lưu</li></ol>';
[infoCard,fileCard,previewCard].forEach((card,i)=>{card.classList.remove('admin-card');card.classList.add('wizard-step');card.dataset.step=i+1;card.querySelector('.section-kicker')?.remove();wizard.append(card);});grid.remove();
const btn=(label,id,kind='secondary-btn')=>{const b=document.createElement('button');b.type='button';b.id=id;b.className=kind;b.textContent=label;return b;};
const foot=(...nodes)=>{const d=document.createElement('div');d.className='actions wizard-foot';d.append(...nodes);return d;};
infoCard.append(foot(btn('Tiếp: chọn tệp','toFile','primary-btn')));fileCard.append(foot(btn('Quay lại','backInfo')));
previewCard.querySelector('.section-row').append(btn('Chọn tệp khác','backFile'));$('publishBtn').before($('backFile'));$('publishBtn').textContent='Lưu bản nháp';
const byClass=document.createElement('div');byClass.innerHTML='<label class="field class-pick">Xem theo lớp<select id="previewClass"></select></label><div class="table-wrap" id="classPreview"></div>';
const flat=previewCard.querySelector('.table-wrap'),fold=document.createElement('details');fold.className='fold';fold.innerHTML='<summary>Xem dạng danh sách (30 dòng đầu)</summary>';flat.before(byClass,fold);fold.append(flat);
versionCard.querySelector('.section-kicker')?.remove();versionCard.querySelector('.section-row').append(btn('Nạp TKB mới','openWizard','primary-btn'));
$('publishMessage').setAttribute('role','status');versionCard.querySelector('.section-row').after($('publishMessage'));
views.tkb.append(wizard,versionCard);
const wizardMsg=document.createElement('p');wizardMsg.className='form-message';wizardMsg.setAttribute('role','status');wizard.querySelector('.stepper').after(wizardMsg);
let step=1,parsed=[];
function show(n){step=n;for(const s of wizard.querySelectorAll('.wizard-step'))s.hidden=+s.dataset.step!==n;for(const s of wizard.querySelectorAll('.stepper li')){s.classList.toggle('on',+s.dataset.s===n);s.classList.toggle('done',+s.dataset.s<n);if(+s.dataset.s===n)s.setAttribute('aria-current','step');else s.removeAttribute('aria-current');}}
function wizardOpen(on){wizard.hidden=!on;versionCard.hidden=on;if(on){show(1);wizard.scrollIntoView({block:'nearest'});}}
$('openWizard').onclick=()=>wizardOpen(true);$('closeWizard').onclick=()=>wizardOpen(false);
$('toFile').onclick=()=>{if($('timetableMetadataForm').reportValidity())show(2);};$('timetableMetadataForm').addEventListener('submit',e=>{e.preventDefault();$('toFile').click();});
$('backInfo').onclick=()=>show(1);$('backFile').onclick=()=>{$('fileInput').value='';show(2);};
addEventListener('tkb:parsed',e=>{parsed=e.detail.rows;const classes=[...new Set(parsed.map(r=>r.class_code))].sort((a,b)=>a.localeCompare(b,'vi',{numeric:true}));$('previewClass').innerHTML=classes.map(c=>`<option>${esc(c)}</option>`).join('');byClass.hidden=!classes.length;drawClass();if(!wizard.hidden&&step===2&&(parsed.length||e.detail.errors))show(3);});
function drawClass(){const cls=$('previewClass').value,rows=parsed.filter(r=>r.class_code===cls),max=Math.max(5,...rows.map(r=>r.period_no));
 $('classPreview').innerHTML='<table class="week-grid"><thead><tr><th>Tiết</th>'+[2,3,4,5,6,7].map(d=>'<th>Thứ '+d+'</th>').join('')+'</tr></thead><tbody>'+Array.from({length:max},(_,i)=>'<tr><th>'+(i+1)+'</th>'+[2,3,4,5,6,7].map(d=>{const r=rows.find(x=>x.day_no===d&&x.period_no===i+1);return '<td>'+(r?'<b>'+esc(r.subject)+'</b><small>'+esc(r.teacher_name)+'</small>':'')+'</td>';}).join('')+'</tr>').join('')+'</tbody></table>';}
$('previewClass').onchange=drawClass;
// Thông báo lưu hiện ngay trong khung nạp; lưu xong thì về danh sách.
new MutationObserver(()=>{const p=$('publishMessage');wizardMsg.textContent=wizard.hidden?'':p.textContent;wizardMsg.className=p.className;if(!wizard.hidden&&p.classList.contains('ok'))wizardOpen(false);}).observe($('publishMessage'),{childList:true,attributes:true,attributeFilter:['class']});

/* Phân công của TKB đang áp dụng */
views['phan-cong'].innerHTML=`<section class="admin-card"><div class="section-row"><div><h2>Phân công giảng dạy</h2><p class="muted" id="assignInfo">Đang tải…</p></div><a class="secondary-btn" href="#doi-chieu">Đối chiếu tài khoản</a></div><div class="filter-row"><label class="field">Tìm giáo viên, môn, lớp<input id="assignSearch" type="search"></label><label class="field">Hiện<select id="assignFilter"><option value="">Tất cả</option><option value="diff">Số tiết lệch</option><option value="gvcn">Chủ nhiệm</option></select></label></div><div id="assignList"></div></section>`;
let assign=null;const plain=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d'),key=s=>plain(s).replace(/\s+/g,' ').trim();
async function loadAssign(){
 const info=$('assignInfo');
 try{
  const v=await sb.from('tkb_versions').select('id,version_no,school_year,effective_date').eq('is_active',true).maybeSingle();if(v.error)throw v.error;
  if(!v.data){info.textContent='Chưa có TKB đang áp dụng.';return;}
  const all=async t=>{const out=[];for(let i=0;;i+=1000){const r=await sb.from(t).select('*').eq('version_id',v.data.id).order('id').range(i,i+999);if(r.error)throw r.error;out.push(...r.data);if(r.data.length<1000)return out;}};
  const [rows,entries]=await Promise.all([all('tkb_assignments'),all('tkb_entries')]),count=new Map(),names=new Map();
  for(const e of entries)if(e.teacher_name&&e.status!=='Nghỉ'){const k=key(e.teacher_name);count.set(k,(count.get(k)||0)+1);if(!names.has(k))names.set(k,[e.teacher_name,new Map()]);const m=names.get(k)[1];if(!m.has(e.subject))m.set(e.subject,new Set());m.get(e.subject).add(e.class_code);}
  const have=new Set(rows.map(r=>key(r.teacher_name)));
  assign=[...rows.map(r=>({name:r.teacher_name,duty:r.duty,home:r.homeroom_class,work:r.teaching_assignment,plan:r.period_count,real:count.get(key(r.teacher_name))||0})),
   ...[...names].filter(([k])=>!have.has(k)).map(([k,[name,m]])=>({name,duty:'',home:'',work:[...m].map(([s,c])=>s+' ('+[...c].join(', ')+')').join(' + '),plan:null,real:count.get(k)}))];
  info.textContent=`TKB số ${v.data.version_no||'—'} · ${v.data.school_year} · áp dụng từ ${v.data.effective_date?v.data.effective_date.split('-').reverse().join('/'):'—'} · ${assign.length} giáo viên`;drawAssign();
 }catch{assign=null;info.textContent='Chưa tải được phân công. Kiểm tra kết nối rồi mở lại mục này.';}
}
const diff=r=>r.plan!=null&&+r.plan!==r.real;
function drawAssign(){if(!assign)return;const q=plain($('assignSearch').value.trim()),f=$('assignFilter').value,rows=assign.filter(r=>(!q||plain([r.name,r.work,r.home,r.duty].join(' ')).includes(q))&&(f!=='diff'||diff(r))&&(f!=='gvcn'||r.home));
 $('assignList').innerHTML=rows.length?'<table class="data-table"><thead><tr><th>Giáo viên</th><th>Chủ nhiệm</th><th>Phân công dạy</th><th>Nhiệm vụ khác</th><th class="num">Tiết PCCM</th><th class="num">Tiết TKB</th></tr></thead><tbody>'+rows.map(r=>`<tr><td><b>${esc(r.name)}</b></td><td data-l="Chủ nhiệm">${esc(r.home||'')}</td><td data-l="Dạy">${esc(r.work||'')}</td><td data-l="Nhiệm vụ khác">${esc(r.duty||'')}</td><td class="num" data-l="Tiết PCCM">${esc(r.plan??'—')}</td><td class="num${diff(r)?' diff':''}" data-l="Tiết TKB">${r.real}</td></tr>`).join('')+'</tbody></table><p class="muted">Tiết PCCM có thể gồm cả tiết kiêm nhiệm nên không phải lúc nào cũng bằng tiết trên TKB.</p>':'<p class="empty-note">Không có giáo viên phù hợp.</p>';}
$('assignSearch').oninput=drawAssign;$('assignFilter').onchange=drawAssign;

views.ppct.append(document.querySelector('.pdf-admin'));views.tuan.append(document.querySelector('.calendar-admin'));views.qr.append($('qrSchoolYear').closest('.admin-card'));
function route(){let id=decodeURIComponent(location.hash.slice(1));id=ALIAS[id]||id;const load=id==='nap';if(load)id='tkb';if(!views[id])id='tkb';
 for(const [k,v] of Object.entries(views))v.hidden=k!==id;for(const a of nav.querySelectorAll('[data-view]')){const on=a.dataset.view===id;if(on){a.setAttribute('aria-current','page');a.scrollIntoView({block:'nearest',inline:'nearest'});}else a.removeAttribute('aria-current');}
 if(id==='phan-cong')loadAssign();if(load)wizardOpen(true);window.scrollTo(0,0);dispatchEvent(new Event('console:view'));}
addEventListener('hashchange',route);show(1);route();
new MutationObserver(()=>{if(!root.hidden&&!views['phan-cong'].hidden&&!assign)loadAssign();}).observe(root,{attributes:true,attributeFilter:['hidden']});
})();
