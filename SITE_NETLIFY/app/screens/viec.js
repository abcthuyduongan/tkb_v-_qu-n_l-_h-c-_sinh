/* Bản 7 — Quản trị trên điện thoại: Việc cần xử lý + lối vào các khu quản trị. */
(()=>{'use strict';
 const {esc,setTop,sheet,toast}=window.V7,api=window.V7Api;
 const ADMIN='/admin.html';
 window.V7.register('viec',{tab:'viec',async render(view,params,c,{isCurrent}){
  setTop({title:'Việc cần xử lý',sub:'Quản trị · năm học '+c.year});
  if(!c.admin){view.innerHTML='<div class="card empty-state">Mục này dành cho quản trị nhà trường.</div>';return;}
  view.innerHTML='<div class="skel"></div><div class="skel"></div>';
  const sb=api.client(),ok=r=>{if(r.error)throw r.error;return r.data;};
  const jobs=[];let summary='',problem='',missing=[],sync=null,names=[];
  try{
   const [directory,versions,layouts,feedback,preview]=await Promise.all([
    sb.rpc('v4_teacher_directory',{y:c.year}).then(ok),
    sb.from('tkb_versions').select('id,version_no,version_name,status,is_active').eq('school_year',c.year).then(ok),
    sb.from('v4_layouts').select('class_code,is_confirmed').eq('school_year',c.year).then(ok),
    sb.rpc('v4_get_feedback',{p_status:'pending'}).then(ok).catch(()=>[]),
    sb.rpc('v4_preview_published_tkb').then(ok).catch(()=>null)]);
   // Đổi TKB xong mà lớp của giáo viên chưa khớp: một nút cập nhật.
   const plus=preview?.added?.length||0,minus=preview?.removed?.length||0;
   if(preview&&(plus||minus)){sync=preview;jobs.push({text:'Lớp của giáo viên chưa khớp TKB mới',sub:preview.ready?'Gỡ '+minus+' lớp cũ, thêm '+plus+' lớp mới':preview.reason,...(preview.ready?{label:'Cập nhật',action:'sync'}:{label:'Xem',href:ADMIN+'#doi-chieu'})});}
   const totalClasses=new Set(c.entries.map(e=>e.class_code).filter(Boolean)).size;
   const cards=[[totalClasses,'Lớp học','#/lop'],[directory.length,'Tài khoản',ADMIN+'#tai-khoan'],[versions.length,'Bản TKB','/admin.html'],[feedback.length,'Góp ý chờ đọc',ADMIN+'#gop-y']];
   summary='<section class="card school-summary"><h2>Toàn trường · '+esc(c.year)+'</h2><div class="summary-grid">'+cards.map(([n,label,h])=>'<a class="tile" href="'+h+'"><b>'+n+'</b>'+label+'</a>').join('')+'</div></section>';
   names=(directory||[]).map(t=>[t.user_id,t.teacher_name]);
   const have=new Set((directory||[]).map(t=>t.teacher_code).filter(Boolean));
   missing=[...new Map(c.entries.filter(e=>e.teacher_code&&!have.has(e.teacher_code)).map(e=>[e.teacher_code,e.teacher_name||e.teacher_code])).entries()];
   if(missing.length)jobs.push({text:missing.length+' giáo viên trong TKB chưa có tài khoản',sub:missing.slice(0,4).map(m=>m[1]).join(', ')+(missing.length>4?'…':''),label:'Cấp',action:'grant'});
   const temp=(directory||[]).filter(t=>t.force_password_change);
   if(temp.length)jobs.push({text:temp.length+' tài khoản chưa đặt mật khẩu riêng',sub:'Mật khẩu tạm hết hạn sau 24 giờ; cấp lại nếu cần',label:'Xem',href:ADMIN+'#tai-khoan'});
   const drafts=(versions||[]).filter(v=>v.status!=='published');
   if(drafts.length)jobs.push({text:drafts.length+' bản TKB đã nhập chưa công bố',sub:drafts.map(v=>v.version_name||'TKB số '+v.version_no).slice(0,3).join(', '),label:'Xem',href:'/admin.html'});
   const open=(layouts||[]).filter(l=>!l.is_confirmed).map(l=>l.class_code);
   if(open.length)jobs.push({text:open.length+' lớp chưa chốt sơ đồ chỗ ngồi',sub:open.slice(0,6).join(', '),label:'Xem',href:'#/lop'});
   if(feedback.length)jobs.push({text:feedback.length+' góp ý mới',sub:String(feedback[0].content||'').slice(0,60),label:'Đọc',href:ADMIN+'#gop-y'});
  }catch(error){problem=api.plain(error);}
  if(!isCurrent())return;
  const tiles=[['Thời khóa biểu','Nạp Excel, kiểm tra, áp dụng','/admin.html#tkb'],['Phân công','Giáo viên, môn, lớp, số tiết','/admin.html#phan-cong'],['PPCT','Nạp và công bố chương trình','/admin.html#ppct'],['Tuần học','Mốc học kỳ và 37 tuần','/admin.html#tuan'],['Lớp và học sinh','Danh sách, sơ đồ lớp','#/lop'],['Tài khoản','Cấp, cấp lại mật khẩu, xóa',ADMIN+'#tai-khoan'],['Cài đặt năm học','Khung giờ tiết, mẫu nhận xét',ADMIN+'#cai-dat']];
  view.innerHTML=summary+(problem?`<div class="card note" role="status">${esc(problem)}</div>`:'')+
   `<section class="card"><h2>Việc cần xử lý <span class="count">(${jobs.length})</span></h2>${jobs.length?`<ul class="list">${jobs.map(j=>`<li><span class="main"><b>${esc(j.text)}</b><small>${esc(j.sub||'')}</small></span>${j.action?`<button type="button" class="btn small" data-job="${j.action}">${esc(j.label)}</button>`:`<a class="btn small" href="${j.href}">${esc(j.label)}</a>`}</li>`).join('')}</ul>`:'<p class="empty-state">Không có việc cần xử lý.</p>'}</section>`+
   `<section class="card"><h2>Khu quản trị</h2><div class="tiles">${tiles.map(([t,s,h])=>`<a class="tile" href="${h}">${t}<small>${s}</small></a>`).join('')}</div><p class="note">Quản trị không điểm danh hay nhận xét thay giáo viên. Sửa bảng lớn nên dùng máy tính.</p></section>`;

  // Cấp tài khoản: Cấp → chọn giáo viên → Cấp tài khoản → thấy mật khẩu tạm (≤ 4 chạm).
  view.onclick=async e=>{
   const s=e.target.closest('[data-job="sync"]');
   if(s&&sync){
    const who=new Map(names),line=x=>'<li><span class="main"><b>'+esc(who.get(x.user_id)||'Giáo viên')+'</b><small>'+(x.role==='gvcn'?'Chủ nhiệm ':'Dạy ')+esc(x.class_code)+'</small></span></li>';
    const list=(title,rows)=>rows.length?'<h3>'+title+' ('+rows.length+')</h3><ul class="list">'+rows.map(line).join('')+'</ul>':'';
    if(await sheet({title:'Cập nhật lớp theo TKB mới',body:list('Gỡ lớp cũ',sync.removed)+list('Thêm lớp mới',sync.added)+'<p class="note">Điểm danh, nhận xét đã ghi vẫn giữ nguyên.</p>',actions:[{label:'Cập nhật',value:'ok',kind:'primary'}]})!=='ok')return;
    s.disabled=true;
    try{const r=await sb.rpc('v4_apply_tkb_preview',{expected_version:sync.version_id}).then(ok);toast(r.applied?'Đã gỡ '+r.removed+' lớp cũ, thêm '+r.added+' lớp mới.':r.reason,6000);window.V7.render();}
    catch(error){s.disabled=false;toast(api.plain(error),6000);}
    return;
   }
   const b=e.target.closest('[data-job="grant"]');if(!b)return;
   const pick=await sheet({title:'Cấp tài khoản giáo viên',body:'<p class="note">Giáo viên có trong TKB đang công bố nhưng chưa có tài khoản.</p>',actions:missing.map(([code,name])=>({label:name+' · '+code,value:code}))});
   if(!pick)return;const teacher=missing.find(m=>m[0]===pick)?.[1]||pick;
   const suggested=window.TranPhuTeacherIdentity.suggestUsername(teacher);let username=suggested;
   const onInput=ev=>{if(ev.target.id==='newUser')username=ev.target.value.trim().toLowerCase();};document.addEventListener('input',onInput);
   const go=await sheet({title:teacher,body:`<label class="field"><span>Tên đăng nhập</span><input id="newUser" value="${esc(suggested)}" autocapitalize="none" spellcheck="false" maxlength="40"></label><p class="note">3–40 ký tự không dấu: chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.</p>`,actions:[{label:'Cấp tài khoản',value:'ok',kind:'primary'}]});
   document.removeEventListener('input',onInput);if(go!=='ok')return;
   if(!window.TranPhuTeacherIdentity.validUsername(username))return toast('Tên đăng nhập chưa hợp lệ.',4000);
   try{
    const made=await api.accounts({action:'create',teacher_code:pick,username,year:c.year});
    const until=made.temporary_password_expires_at?new Date(made.temporary_password_expires_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
    await sheet({title:'Đã cấp tài khoản',body:`<p><b>${esc(made.teacher_name||teacher)}</b></p><p>Tên đăng nhập: <b id="madeUser">${esc(made.username)}</b></p><p>Mật khẩu tạm: <b id="madePassword" style="font-size:22px;letter-spacing:.06em">${esc(made.temporary_password)}</b></p><p class="note">Chỉ hiện lần này, hết hạn sau 24 giờ${until?' ('+esc(until)+')':''}. Giao tận tay giáo viên; lần đầu đăng nhập giáo viên phải đặt mật khẩu riêng.</p>`});
    window.V7.render();
   }catch(error){toast(error.status===409?'Tên đăng nhập hoặc giáo viên này đã có tài khoản.':api.plain(error),5000);}
  };
 }});
})();
