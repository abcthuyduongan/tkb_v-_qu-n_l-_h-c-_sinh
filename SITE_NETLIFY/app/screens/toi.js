/* Bản 7 — Tôi: hồ sơ, ứng dụng của trường, cài đặt, thao tác chờ gửi, đăng xuất. */
(()=>{'use strict';
 const {esc,setTop,sheet,toast,go,fontSize}=window.V7,api=window.V7Api;
 let installPrompt=null,draft='';
 // Bảng nhỏ xóa phần tử khi đóng, nên giữ nội dung góp ý khi đang gõ.
 document.addEventListener('input',e=>{if(e.target.id==='fbText')draft=e.target.value;});
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
 const KIND={open:'Mở tiết',attendance:'Điểm danh',observation:'Ghi nhận',withdrawal:'Thu hồi ghi nhận',review:'Nhận định tiết',confirm:'Xác nhận điểm danh'};
 window.V7.register('toi',{tab:'toi',async render(view,params,c){
  setTop({title:'Tôi'});
  const p=c.profile||{},user=String(c.user.email||'').replace(/^tp\./,'').replace(/@accounts\.tranphu\.invalid$/,'');
  const ops=(await api.pendingOps()).filter(o=>o.userId===c.user.id);
  const roles=[...new Set(c.access.filter(a=>a.school_year===c.year).map(a=>(a.role==='gvcn'?'GVCN ':'Dạy ')+a.class_code))];
  view.innerHTML=`<section class="card"><p class="big" style="font-size:var(--fs-title)">${esc(p.teacher_name||(c.admin?'Quản trị':'Giáo viên'))}</p><p class="muted">Tên đăng nhập: ${esc(user)}${p.teacher_code?' · Mã GV: '+esc(p.teacher_code):''}</p>${roles.length?'<p class="small">'+esc(roles.join(' · '))+'</p>':''}</section>
  ${ops.length?`<section class="card"><h2>Đang lưu trên máy <span class="count">(${ops.length})</span></h2><ul class="list">${ops.slice(0,30).map(o=>`<li><span class="main"><b>${esc(KIND[o.kind]||o.kind)} · ${esc(o.lesson.class_code)} · Tiết ${esc(o.lesson.period_no)}</b><small>${esc(o.studentName||'')} ${esc(o.state==='blocked'?'Cần kiểm tra: '+(o.error||''):'Chờ gửi')}</small></span></li>`).join('')}</ul><button type="button" id="sendNow" class="btn block">Gửi lại ngay</button></section>`:''}
  <section class="card"><h2>Ứng dụng của trường · cùng một tài khoản</h2><ul class="list"><li><span class="main"><b>TKB và lớp học</b><small>Đang dùng</small></span><span class="tag now">Đang dùng</span></li><li><span class="main"><b>Đánh giá viên chức</b><small>Đang chuẩn bị, sẽ mở bằng tài khoản này</small></span><span class="tag warn">Sắp có</span></li></ul></section>
  <section class="card"><h2>Cài đặt</h2>
   <label class="toggle"><span><b>Chữ lớn</b><br><small class="muted">Tăng cỡ chữ toàn ứng dụng</small></span><input type="checkbox" id="bigText" ${document.documentElement.classList.contains('chu-lon')?'checked':''}></label>
   <ul class="list"><li><a class="row-btn" href="#/doi-mat-khau"><span class="main"><b>Đổi mật khẩu</b></span>›</a></li>
   <li><button type="button" class="row-btn" id="install"><span class="main"><b>Cài ứng dụng lên màn hình chính</b></span>›</button></li>
   <li><a class="row-btn" href="/giao-vien/huong-dan.html"><span class="main"><b>Hướng dẫn sử dụng</b></span>›</a></li>
   <li><button type="button" class="row-btn" id="feedback"><span class="main"><b>Góp ý cho nhà trường</b></span>›</button></li>
   <li><a class="row-btn" href="/giao-vien/"><span class="main"><b>Mở bản đầy đủ</b><small>Giao diện cũ, đủ mọi chức năng</small></span>›</a></li></ul></section>
  <button type="button" id="logout" class="btn danger block">Đăng xuất</button>
  <p class="author">Tác giả: Đặng Ánh Sáng · <a href="tel:0984956383">0984 956 383</a></p>`;
  view.onchange=e=>{if(e.target.id==='bigText')fontSize(e.target.checked);};
  view.onclick=async e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.id==='logout'){if(ops.length&&await sheet({title:'Còn thao tác chưa gửi',body:'<p>Có '+ops.length+' thao tác đang lưu trên máy. Đăng xuất bây giờ thì chúng chỉ được gửi khi bạn đăng nhập lại trên máy này.</p>',actions:[{label:'Vẫn đăng xuất',value:'go',kind:'danger'}]})!=='go')return;await api.signOut();go('dang-nhap');}
   if(b.id==='sendNow'){b.disabled=true;try{await window.TranPhuOffline?.flush({force:true});}catch{}window.V7.render();}
   if(b.id==='install'){if(installPrompt){installPrompt.prompt();installPrompt=null;}else await sheet({title:'Cài ứng dụng',body:'<p><b>Android (Chrome):</b> bấm ⋮ → <i>Thêm vào màn hình chính</i>.</p><p><b>iPhone (Safari):</b> bấm nút Chia sẻ → <i>Thêm vào MH chính</i>.</p>'});}
   if(b.id==='feedback'){
    draft='';const sent=await sheet({title:'Góp ý',body:'<label class="field"><span>Nội dung (ít nhất 5 ký tự)</span><textarea id="fbText" maxlength="2000"></textarea></label>',actions:[{label:'Gửi góp ý',value:'send',kind:'primary'}]});
    if(sent!=='send')return;const text=draft.trim();if(text.length<5)return toast('Góp ý cần ít nhất 5 ký tự.');
    try{await api.feedback(p.teacher_name||'Giáo viên',text);toast('Đã gửi góp ý. Cảm ơn bạn.');}catch(error){toast(api.plain(error),4000);}
   }
  };
 }});
})();
