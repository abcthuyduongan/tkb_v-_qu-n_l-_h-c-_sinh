/* Quản trị: tài khoản giáo viên, đối chiếu quyền lớp, cài đặt, góp ý. Mật khẩu tạm chỉ hiện một lần, không lưu lại. */
(()=>{'use strict';
const root=document.getElementById('adminWorkspace'),sb=window.TkbAdminClient;if(!root||!sb)return;
const $=id=>document.getElementById(id),view=id=>root.querySelector('[data-console="'+id+'"]'),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ID=()=>window.TranPhuTeacherIdentity,D=()=>window.TranPhuDialog,ok=r=>{if(r.error)throw r.error;return r.data;},rpc=(name,args)=>sb.rpc(name,args).then(ok);
const plain=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const why=e=>e?.code==='42501'||e?.status===403?'Tài khoản này không có quyền thực hiện.':e?.code==='23505'?'Nội dung này đã có.':/fetch|network|timeout/i.test(e?.message||'')?'Mất kết nối. Kiểm tra mạng rồi thử lại.':e?.message||'Chưa thực hiện được. Vui lòng thử lại.';
const when=v=>v?new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(v)):'';
const say=(id,text,kind='')=>{const p=$(id);if(p){p.textContent=text;p.className='form-message '+kind;}};
let info=null;
async function active(){const v=ok(await sb.from('tkb_versions').select('id,version_no,school_year').eq('is_active',true).maybeSingle());info=v||{school_year:$('schoolYearInput').value};return info;}

/* ---------- Tài khoản ---------- */
view('tai-khoan').innerHTML=`<section class="admin-card"><div class="section-row"><div><h2>Tài khoản giáo viên</h2><p class="muted" id="accInfo">Đang tải…</p></div><button type="button" class="primary-btn" id="accNew" disabled>Cấp tài khoản</button></div><p id="accMsg" class="form-message" role="status"></p><div id="accPanel" class="panel" hidden></div><div class="filter-row"><label class="field">Tìm tên, môn, lớp<input id="accSearch" type="search"></label><label class="field">Hiện<select id="accFilter"><option value="">Tất cả</option><option value="off">Không có trong TKB</option><option value="never">Chưa từng truy cập</option><option value="idle">Không truy cập 30 ngày</option><option value="temp">Chờ đặt mật khẩu riêng</option><option value="bgh">Ban Giám hiệu</option></select></label></div><div id="accList"></div></section>`;
let people=[],free=[],activity=null,rolesReady=false,service=false,me='',busy=false,accRun=0;
async function call(body){
 const session=(await sb.auth.getSession()).data?.session;if(!session)throw Error('Phiên làm việc đã kết thúc. Đăng nhập lại.');
 let r,data;try{r=await fetch('/.netlify/functions/teacher-accounts',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},cache:'no-store',body:JSON.stringify({...body,year:info?.school_year})});}catch{throw Error('Mất kết nối dịch vụ tài khoản. Kiểm tra mạng rồi thử lại.');}
 try{data=await r.json();}catch{throw Error('Dịch vụ tài khoản chưa được triển khai trên máy chủ.');}
 if(!r.ok)throw Object.assign(Error(data.message||'Không thực hiện được.'),{status:r.status});return data;
}
const taught=t=>(t.teaching_classes||[]).length||(t.homeroom_classes||[]).length,seen=t=>activity?.get(t.user_id)?.last_seen;
const TEST={off:t=>!taught(t),never:t=>activity&&!seen(t),idle:t=>activity&&(!seen(t)||Date.now()-new Date(seen(t))>30*864e5),temp:t=>t.force_password_change,bgh:t=>t.bgh};
async function loadAccounts(keep){
 const run=++accRun;if(!keep)$('accInfo').textContent='Đang tải…';
 try{
  await active();const y=info.school_year;
  const [rows,source,roles,act,status,user]=await Promise.all([rpc('v4_teacher_directory',{y}),rpc('v4_teacher_catalog',{y}),sb.from('v4_school_report_roles').select('user_id,enabled'),sb.rpc('v4_account_activity_summary'),call({action:'status'}).then(()=>'',e=>e.message),sb.auth.getUser()]);
  if(run!==accRun)return;
  service=!status;rolesReady=!roles.error;me=user.data?.user?.id||'';activity=act.error?null:new Map((act.data||[]).map(a=>[a.user_id,a]));
  people=rows.map(t=>({...t,bgh:(roles.data||[]).some(r=>r.user_id===t.user_id&&r.enabled)}));
  free=ID().catalog(source.entries,source.assignments).filter(t=>t.resolved&&!people.some(p=>p.teacher_code===t.teacher_code));
  if(status)say('accMsg',status,'error');else if(!keep)say('accMsg','');
  $('accNew').disabled=!service||!free.length;$('accInfo').textContent=`${people.length} tài khoản · `+(free.length?`${free.length} giáo viên trong TKB chưa có tài khoản`:'mọi giáo viên trong TKB đã có tài khoản');drawAccounts();
 }catch(e){if(run===accRun){$('accInfo').textContent='Chưa tải được danh sách.';say('accMsg',why(e),'error');}}
}
function drawAccounts(){
 const q=plain($('accSearch').value.trim()),f=$('accFilter').value,rows=people.filter(t=>(!f||TEST[f](t))&&(!q||plain([t.teacher_name,t.username,t.email,...(t.subjects||[]),...(t.teaching_classes||[]),...(t.homeroom_classes||[])].join(' ')).includes(q)));
 const lock=t=>!service||t.user_id===me?' disabled':'';
 $('accList').innerHTML=rows.length?`<table class="data-table acc-table"><thead><tr><th>Giáo viên</th><th>Giảng dạy</th><th>Truy cập gần nhất</th><th></th></tr></thead><tbody>${rows.map(t=>`<tr data-user="${esc(t.user_id)}"><td><b>${esc(t.teacher_name)}</b>${t.bgh?' <span class="badge active">Ban Giám hiệu</span>':''}${t.force_password_change?' <span class="badge draft">Chờ đặt mật khẩu</span>':''}<small>${esc(t.username||t.email)}</small></td><td data-l="Dạy">${taught(t)?esc([(t.subjects||[]).join(', '),(t.teaching_classes||[]).join(', ')].filter(Boolean).join(' · '))+((t.homeroom_classes||[]).length?`<small>Chủ nhiệm ${esc(t.homeroom_classes.join(', '))}</small>`:''):'<span class="diff">Không có trong TKB</span>'}</td><td data-l="Truy cập">${!activity?'—':seen(t)?esc(when(seen(t))):'Chưa truy cập'}</td><td><div class="acc-actions"><button type="button" class="secondary-btn" data-act="edit">Hồ sơ</button><button type="button" class="secondary-btn" data-act="reset"${lock(t)}>Cấp lại mật khẩu</button><button type="button" class="secondary-btn danger-btn" data-act="remove"${lock(t)}>Xóa</button></div></td></tr>`).join('')}</tbody></table>`:'<p class="empty-note">Không có tài khoản phù hợp.</p>';
}
$('accSearch').oninput=drawAccounts;$('accFilter').onchange=drawAccounts;
function panel(html){const p=$('accPanel');p.hidden=!html;p.innerHTML=html||'';if(html){p.scrollIntoView({block:'center'});p.querySelector('input:not([readonly]),select,button')?.focus({preventScroll:true});p.querySelector('[data-close]')?.addEventListener('click',()=>panel(''));}}
const head=title=>`<div class="section-row"><h3>${esc(title)}</h3><button type="button" class="secondary-btn" data-close>Đóng</button></div>`;
const bghBox=on=>`<label class="check"><input type="checkbox" id="accBgh"${on?' checked':''}${rolesReady?'':' disabled'}> Ban Giám hiệu (xem báo cáo toàn trường)</label>`;
$('accNew').onclick=()=>{
 say('accMsg','');panel(head('Cấp tài khoản')+`<form id="accForm"><div class="form-grid"><label class="field">Giáo viên<select id="accCode" required><option value="">Chọn giáo viên</option>${free.map(t=>`<option value="${esc(t.teacher_code)}">${esc(t.teacher_name)} · ${esc(t.subjects.join(', '))}</option>`).join('')}</select></label><label class="field">Tên đăng nhập<input id="accUser" required minlength="3" maxlength="40" autocomplete="off" autocapitalize="none" spellcheck="false"></label></div>${bghBox(false)}<div class="actions"><button class="primary-btn">Cấp tài khoản</button></div></form>`);
 $('accCode').onchange=()=>{const t=free.find(x=>x.teacher_code===$('accCode').value);$('accUser').value=t?ID().suggestUsername(t.teacher_name):'';};
 $('accForm').onsubmit=async e=>{e.preventDefault();const username=$('accUser').value.trim().toLowerCase();if(!ID().validUsername(username))return say('accMsg','Tên đăng nhập gồm 3–40 ký tự không dấu: chữ, số, dấu chấm, gạch.','error');await work(e.submitter||e.target.querySelector('.primary-btn'),async()=>issued(await call({action:'create',teacher_code:$('accCode').value,username,school_viewer:$('accBgh').checked})));};
};
async function work(button,fn){if(busy)return;busy=true;if(button)button.disabled=true;try{await fn();}catch(e){say('accMsg',why(e),'error');}finally{busy=false;if(button?.isConnected)button.disabled=false;}}
function issued(r){
 const text=`Thầy/cô ${r.teacher_name}\nTên đăng nhập: ${r.username}\nMật khẩu tạm: ${r.temporary_password}\nĐăng nhập: ${location.origin}\nVui lòng đổi mật khẩu riêng ở lần đăng nhập đầu.`;
 panel(head('Thông tin đăng nhập: '+r.teacher_name)+`<dl class="issued"><div><dt>Tên đăng nhập</dt><dd id="issuedUser">${esc(r.username)}</dd></div><div><dt>Mật khẩu tạm</dt><dd id="issuedPass">${esc(r.temporary_password)}</dd></div></dl><p class="muted">Chỉ hiện lần này, hết hạn ${r.temporary_password_expires_at?esc(when(r.temporary_password_expires_at)):'sau 24 giờ'}. Giao riêng cho đúng giáo viên.</p><div class="actions"><button type="button" class="primary-btn" id="issuedCopy">Chép để gửi</button></div>`);
 $('issuedCopy').onclick=async()=>{try{await navigator.clipboard.writeText(text);say('accMsg','Đã chép. Gửi riêng cho đúng giáo viên.','ok');}catch{say('accMsg','Máy không cho chép. Ghi lại tên đăng nhập và mật khẩu ở trên.','error');}};
 say('accMsg','');loadAccounts(true);
}
$('accList').onclick=e=>{const b=e.target.closest('[data-act]');if(!b)return;const t=people.find(p=>p.user_id===b.closest('[data-user]').dataset.user);if(t)({edit,reset,remove})[b.dataset.act](t,b);};
const reset=(t,b)=>work(b,async()=>{if(!await D().confirm({title:'Cấp lại mật khẩu?',message:t.teacher_name+' · '+(t.username||t.email)+'\nMật khẩu hiện tại sẽ không dùng được nữa.',confirmLabel:'Cấp mật khẩu tạm',tone:'warning'}))return;issued(await call({action:'reset',user_id:t.user_id}));});
const remove=(t,b)=>work(b,async()=>{
 const i=await call({action:'remove',user_id:t.user_id}),lines=[t.teacher_name+' · '+(t.username||t.email)];
 if(i.classes?.length)lines.push('CHÚ Ý: vẫn đang dạy '+i.classes.join(', ')+' trong TKB đang dùng.');
 lines.push(i.kept_history?'Đã có '+(i.lessons?i.lessons+' tiết dạy':'dữ liệu')+'. Người này không đăng nhập được nữa; điểm danh và nhận xét cũ vẫn giữ, họ tên ghi thêm "(đã xóa)".':'Chưa ghi dữ liệu nào nên sẽ được xóa hẳn.','Không hoàn tác được. Muốn dùng lại thì cấp tài khoản mới.');
 if(!await D().confirm({title:'Xóa tài khoản này?',message:lines.join('\n'),confirmLabel:'Xóa tài khoản',tone:'danger'}))return;
 await call({action:'remove',confirm:true,user_id:t.user_id});panel('');people=people.filter(p=>p!==t);drawAccounts();say('accMsg','Đã xóa tài khoản '+t.teacher_name+'.','ok');await loadAccounts(true);
});
function edit(t){
 say('accMsg','');panel(head(t.teacher_name)+`<form id="accForm"><div class="form-grid"><label class="field">Họ và tên<input id="accName" required minlength="2" maxlength="120" value="${esc(t.teacher_name)}"></label><label class="field">Điện thoại<input id="accPhone" type="tel" maxlength="30" value="${esc(t.phone)}"></label><label class="field">Chuyên môn<input id="accSpec" maxlength="150" value="${esc(t.specialty)}"></label></div>${bghBox(t.bgh)}<div class="actions"><button class="primary-btn">Lưu hồ sơ</button><button type="button" class="secondary-btn" id="accVisits">Lịch sử truy cập</button></div></form><div id="accVisitList"></div>`);
 $('accForm').onsubmit=e=>{e.preventDefault();work(e.target.querySelector('.primary-btn'),async()=>{await rpc('v4_update_teacher_profile',{target:t.user_id,fullname:$('accName').value,p_phone:$('accPhone').value,p_specialty:$('accSpec').value});if(rolesReady&&$('accBgh').checked!==t.bgh)await rpc('v4_set_school_report_role',{target:t.user_id,enabled:$('accBgh').checked,expected:t.bgh});panel('');say('accMsg','Đã lưu hồ sơ.','ok');await loadAccounts(true);});};
 $('accVisits').onclick=e=>work(e.currentTarget,async()=>{const rows=await rpc('v4_account_visit_history',{target:t.user_id});$('accVisitList').innerHTML=rows.length?'<ul class="plain-list">'+rows.map(r=>`<li>${esc(when(r.first_seen))} đến ${esc(when(r.last_seen))}</li>`).join('')+'</ul>':'<p class="muted">Chưa có lượt truy cập nào được ghi nhận.</p>';});
}

/* ---------- Đối chiếu quyền lớp ---------- */
view('doi-chieu').innerHTML='<section class="admin-card"><div class="section-row"><div><h2>Đối chiếu quyền lớp</h2><p class="muted" id="syncInfo">Đang tải…</p></div><div class="actions"><button type="button" class="secondary-btn" id="syncReload">Đối chiếu lại</button><button type="button" class="primary-btn" id="syncApply" disabled>Cập nhật quyền lớp</button></div></div><p id="syncMsg" class="form-message" role="status"></p><div id="syncBody"></div></section>';
let preview=null,syncRun=0;
async function allRows(table,version){const out=[];for(let i=0;;i+=1000){const r=ok(await sb.from(table).select('*').eq('version_id',version).order('id').range(i,i+999));out.push(...r);if(r.length<1000)return out;}}
async function loadSync(keep){
 const run=++syncRun;preview=null;$('syncApply').disabled=true;$('syncInfo').textContent='Đang đối chiếu…';if(!keep)say('syncMsg','');
 try{
  await active();if(!info.id){$('syncInfo').textContent='Chưa có TKB đang áp dụng.';$('syncBody').innerHTML='';return;}
  const [entries,assignments,teachers,p]=await Promise.all([allRows('tkb_entries',info.id),allRows('tkb_assignments',info.id),sb.from('v4_teachers').select('user_id,teacher_code,teacher_name').then(ok),rpc('v4_preview_published_tkb')]);if(run!==syncRun)return;
  preview=p;const m=ID().syncSummary(entries,assignments,teachers),name=id=>teachers.find(t=>t.user_id===id)?.teacher_name||'Giáo viên',added=p.added||[],removed=p.removed||[],manual=p.manual||[];
  $('syncInfo').textContent=`TKB số ${info.version_no||'—'} · ${info.school_year}`;
  const line=(x,i)=>`<li><span><b>${esc(name(x.user_id))}</b> ${x.role==='gvcn'?'chủ nhiệm':'dạy'} ${esc(x.class_code)}</span>${i>=0?`<button type="button" class="secondary-btn" data-revoke="${i}">Thu hồi</button>`:''}</li>`;
  const block=(title,rows,open,own)=>rows.length?`<details class="fold"${open?' open':''}><summary>${title} (${rows.length})</summary><ul class="plain-list">${rows.map((x,i)=>line(x,own?i:-1)).join('')}</ul></details>`:'';
  $('syncBody').innerHTML=`<div class="calendar-facts"><div><span>Đã có tài khoản</span><b>${m.linked.length}/${m.people.length}</b><small>giáo viên trong TKB</small></div><div><span>Chủ nhiệm đã có tài khoản</span><b>${m.linkedHomerooms}/${m.homeroomClasses}</b><small>lớp</small></div><div><span>Quyền lớp cần đổi</span><b>${added.length+removed.length}</b><small>thêm ${added.length}, gỡ ${removed.length}</small></div></div>`+
   (p.reason?`<p class="form-message error">${esc(p.reason)}</p>`:'')+(p.partial?'<p class="muted">Chỉ cập nhật giáo viên đã có tài khoản. Quyền cũ chưa gỡ khi còn giáo viên chưa liên kết.</p>':'')+
   (m.issues.length?`<details class="fold" open><summary>Cần sửa tên hoặc phân công (${m.issues.length})</summary><ul class="plain-list">${m.issues.map(x=>`<li><span><b>${esc(x.label)}</b> ${esc(x.reason)}</span></li>`).join('')}</ul></details>`:'')+
   (m.pending.length?`<details class="fold"><summary>Chưa có tài khoản (${m.pending.length})</summary><ul class="plain-list">${m.pending.map(x=>`<li><span><b>${esc(x.label)}</b> ${esc((x.subjects||[]).join(', '))}</span></li>`).join('')}</ul></details>`:'')+
   block('Sẽ thêm',added,true)+block('Sẽ gỡ',removed,true)+block('Quyền cấp tay cần rà soát',manual,false,true)+(!m.issues.length&&!added.length&&!removed.length&&!m.pending.length?'<p class="empty-note">Quyền lớp đã khớp TKB.</p>':'');
  $('syncApply').disabled=!p.ready||!!m.issues.length||!(added.length+removed.length);
 }catch(e){if(run===syncRun){$('syncInfo').textContent='Chưa đối chiếu được.';say('syncMsg',why(e),'error');}}
}
$('syncReload').onclick=()=>loadSync();
$('syncApply').onclick=async()=>{const p=preview;if(!p?.ready||!await D().confirm({title:'Cập nhật quyền lớp theo TKB?',message:`Thêm ${p.added.length}, gỡ ${p.removed.length} quyền lớp. Điểm danh và nhận xét đã ghi vẫn giữ nguyên.`,confirmLabel:'Cập nhật'}))return;$('syncApply').disabled=true;try{const r=await rpc('v4_apply_tkb_preview',{expected_version:p.version_id});say('syncMsg',r?.applied?`Đã thêm ${r.added||0}, gỡ ${r.removed||0} quyền lớp.`:'Chưa cập nhật: '+(r?.reason||'cần đối chiếu lại.'),r?.applied?'ok':'error');if(r?.applied)window.TkbIntegration?.announce?.({versionId:p.version_id});await loadSync(true);}catch(e){say('syncMsg',why(e),'error');$('syncApply').disabled=false;}};
$('syncBody').onclick=async e=>{const b=e.target.closest('[data-revoke]'),x=b&&preview?.manual?.[b.dataset.revoke];if(!x||!await D().confirm({title:'Thu hồi quyền này?',message:'Lớp '+x.class_code+(x.role==='gvcn'?', chủ nhiệm.':', bộ môn.'),confirmLabel:'Thu hồi',tone:'danger'}))return;b.disabled=true;try{const r=ok(await sb.from('v4_class_access').delete().eq('user_id',x.user_id).eq('school_year',x.school_year).eq('class_code',x.class_code).eq('role',x.role).select('user_id'));if(!r?.length)throw Error('Quyền đã thay đổi. Hãy đối chiếu lại.');say('syncMsg','Đã thu hồi quyền.','ok');await loadSync(true);}catch(err){b.disabled=false;say('syncMsg',why(err),'error');}};

/* ---------- Cài đặt ---------- */
const CAT={positive:'Tích cực',concern:'Cần hỗ trợ',health:'Sức khỏe'};
const DEFAULT=[['07:15','08:00'],['08:00','08:45'],['08:55','09:40'],['09:40','10:25'],['10:30','11:15']].map(([s,e],i)=>({period_no:i+1,start_time:s,end_time:e}));
view('cai-dat').innerHTML=`<section class="admin-card"><div class="section-row"><h2>Khung giờ tiết</h2><button type="button" class="primary-btn" id="timeSave" disabled>Lưu giờ tiết</button></div><p id="timeMsg" class="form-message" role="status"></p><div id="timeList"></div></section><section class="admin-card"><div class="section-row"><h2>Mẫu nhận xét</h2></div><p id="tagMsg" class="form-message" role="status"></p><form id="tagForm" class="tag-form"><label class="field">Nội dung<input id="tagText" required minlength="2" maxlength="120"></label><label class="field">Nhóm<select id="tagCat">${Object.entries(CAT).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label><button class="primary-btn">Thêm mẫu</button></form><div id="tagList"></div></section>`;
let times=[],tags=[];
async function loadSettings(){
 const dirty=[...$('timeList').querySelectorAll('input')].some(i=>i.value!==i.defaultValue);
 try{const [t,b]=await Promise.all([sb.from('v4_lesson_times').select('*').order('period_no').then(ok),sb.from('v4_behaviors').select('*').order('id').then(ok)]);if(!dirty){times=t.length?t:DEFAULT;drawTimes(!t.length);}tags=b;drawTags();}
 catch(e){say('timeMsg',why(e),'error');}
}
function drawTimes(unsaved){$('timeList').innerHTML='<div class="time-grid">'+times.map(r=>`<fieldset><legend>Tiết ${r.period_no}</legend><label class="visually-hidden" for="ts${r.period_no}">Tiết ${r.period_no} bắt đầu</label><input type="time" id="ts${r.period_no}" value="${esc(String(r.start_time).slice(0,5))}"><span aria-hidden="true">–</span><label class="visually-hidden" for="te${r.period_no}">Tiết ${r.period_no} kết thúc</label><input type="time" id="te${r.period_no}" value="${esc(String(r.end_time).slice(0,5))}"></fieldset>`).join('')+'</div>';$('timeSave').disabled=!unsaved;}
$('timeList').oninput=()=>{$('timeSave').disabled=false;say('timeMsg','');};
$('timeSave').onclick=async()=>{const rows=times.map(r=>({period_no:r.period_no,start_time:$('ts'+r.period_no).value,end_time:$('te'+r.period_no).value}));if(rows.some(x=>!x.start_time||!x.end_time||x.start_time>=x.end_time))return say('timeMsg','Giờ bắt đầu phải trước giờ kết thúc.','error');if(rows.some((a,i)=>rows.some((b,j)=>i<j&&a.start_time<b.end_time&&b.start_time<a.end_time)))return say('timeMsg','Giờ các tiết đang chồng nhau.','error');$('timeSave').disabled=true;try{ok(await sb.from('v4_lesson_times').upsert(rows));times=rows;drawTimes();say('timeMsg','Đã lưu giờ tiết.','ok');}catch(e){$('timeSave').disabled=false;say('timeMsg',why(e),'error');}};
function drawTags(){$('tagList').innerHTML=Object.entries(CAT).map(([c,l])=>{const rows=tags.filter(t=>t.category===c).sort((a,b)=>b.active-a.active);return rows.length?`<details class="fold" open><summary>${l} (${rows.filter(r=>r.active).length})</summary><ul class="plain-list">${rows.map(t=>`<li${t.active?'':' class="off"'}><span>${esc(t.behavior_code)}</span><button type="button" class="secondary-btn" data-tag="${esc(t.id)}">${t.active?'Ẩn':'Dùng lại'}</button></li>`).join('')}</ul></details>`:'';}).join('')||'<p class="empty-note">Chưa có mẫu nhận xét.</p>';}
$('tagForm').onsubmit=async e=>{e.preventDefault();const text=$('tagText').value.trim(),b=e.target.querySelector('button');if(text.length<2)return;if(tags.some(t=>plain(t.behavior_code)===plain(text)))return say('tagMsg','Mẫu này đã có.','error');b.disabled=true;try{tags.push(ok(await sb.from('v4_behaviors').insert({category:$('tagCat').value,behavior_code:text,active:true}).select('*').single()));$('tagText').value='';drawTags();say('tagMsg','Đã thêm mẫu nhận xét.','ok');}catch(err){say('tagMsg',why(err),'error');}finally{b.disabled=false;}};
$('tagList').onclick=async e=>{const b=e.target.closest('[data-tag]'),t=b&&tags.find(x=>String(x.id)===b.dataset.tag);if(!t)return;b.disabled=true;try{Object.assign(t,ok(await sb.from('v4_behaviors').update({active:!t.active}).eq('id',t.id).select('*').single()));drawTags();}catch(err){b.disabled=false;say('tagMsg',why(err),'error');}};

/* ---------- Góp ý ---------- */
const FB={pending:['Chờ xử lý','draft'],reviewed:['Đã tiếp nhận','plainb'],resolved:['Đã giải quyết','active']},KIND={feature:'Đề xuất',timetable:'Thời khóa biểu',bug:'Báo lỗi',other:'Ý kiến khác'};
view('gop-y').innerHTML='<section class="admin-card"><div class="section-row"><div><h2>Góp ý</h2><p class="muted" id="fbInfo">Đang tải…</p></div><label class="field">Hiện<select id="fbFilter"><option value="pending">Chờ xử lý</option><option value="reviewed">Đã tiếp nhận</option><option value="resolved">Đã giải quyết</option><option value="">Tất cả</option></select></label></div><p id="fbMsg" class="form-message" role="status"></p><div id="fbList"></div></section>';
let notes=[];
async function loadFeedback(){try{notes=await rpc('v4_get_feedback',{p_status:null})||[];drawFeedback();}catch(e){$('fbInfo').textContent='Chưa tải được góp ý.';say('fbMsg',why(e),'error');}}
function drawFeedback(){const f=$('fbFilter').value,rows=notes.filter(n=>!f||n.status===f),wait=notes.filter(n=>n.status==='pending').length;$('fbInfo').textContent=wait?wait+' góp ý chờ xử lý':'Không còn góp ý chờ xử lý';
 $('fbList').innerHTML=rows.map(n=>`<article class="note-item"><p class="note-head"><b>${esc(n.sender_name||'Người dùng')}</b> <span class="badge ${FB[n.status]?.[1]||''}">${FB[n.status]?.[0]||''}</span><small>${esc([KIND[n.category],when(n.created_at),n.contact_info].filter(Boolean).join(' · '))}</small></p><p class="note-text">${esc(n.content)}</p>${n.status==='resolved'?'':`<div class="actions">${n.status==='pending'?`<button type="button" class="secondary-btn" data-fb="reviewed" data-id="${esc(n.id)}">Đã tiếp nhận</button>`:''}<button type="button" class="secondary-btn" data-fb="resolved" data-id="${esc(n.id)}">Đã giải quyết</button></div>`}</article>`).join('')||'<p class="empty-note">Không có góp ý nào.</p>';}
$('fbFilter').onchange=drawFeedback;
$('fbList').onclick=async e=>{const b=e.target.closest('[data-fb]');if(!b)return;b.disabled=true;try{await rpc('v4_update_feedback',{p_id:b.dataset.id,p_status:b.dataset.fb});say('fbMsg','Đã cập nhật góp ý.','ok');await loadFeedback();}catch(err){b.disabled=false;say('fbMsg',why(err),'error');}};

const LOAD={'tai-khoan':()=>loadAccounts(),'doi-chieu':()=>loadSync(),'cai-dat':loadSettings,'gop-y':loadFeedback};
const load=()=>{if(root.hidden){panel('');return;}const id=[...root.querySelectorAll('[data-console]')].find(v=>!v.hidden)?.dataset.console;if(id!=='tai-khoan')panel('');for(const m of ['accMsg','syncMsg','timeMsg','tagMsg','fbMsg'])say(m,'');LOAD[id]?.();};
addEventListener('console:view',load);let was=root.hidden;new MutationObserver(()=>{if(root.hidden!==was){was=root.hidden;load();}}).observe(root,{attributes:true,attributeFilter:['hidden']});load();
})();
