/* Bản 7 — Tôi: hồ sơ, ứng dụng của trường, cài đặt, thao tác chờ gửi, đăng xuất. */
(()=>{'use strict';
 const {esc,setTop,sheet,toast,go,fontSize}=window.V7,api=window.V7Api;
 let installPrompt=null,draft='';
 // Bảng nhỏ xóa phần tử khi đóng, nên giữ nội dung góp ý khi đang gõ.
 document.addEventListener('input',e=>{if(e.target.id==='fbText')draft=e.target.value;});
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
 const KIND={open:'Mở tiết',attendance:'Điểm danh',observation:'Ghi nhận',withdrawal:'Thu hồi ghi nhận',review:'Nhận định tiết',confirm:'Xác nhận điểm danh'};
 window.V7.register('toi',{tab:'toi',async render(view,params,c,{isCurrent}){
  setTop({title:'Tôi'});
  const p=c.profile||{},user=String(c.user.email||'').replace(/^tp\./,'').replace(/@accounts\.tranphu\.invalid$/,'');
  const ops=(await api.pendingOps()).filter(o=>o.userId===c.user.id);if(!isCurrent())return; // đã bấm sang màn khác
  const roles=[...new Set(c.access.filter(a=>a.school_year===c.year).map(a=>(a.role==='gvcn'?'GVCN ':'Dạy ')+a.class_code))];
  view.innerHTML=`<section class="card profile-head"><span class="avatar" aria-hidden="true">TP</span><div><p class="big" style="font-size:var(--fs-title)">${esc(p.teacher_name||(c.admin?'Quản trị':'Giáo viên'))}</p><p class="muted">Tên đăng nhập: ${esc(user)}${p.teacher_code?' · Mã GV: '+esc(p.teacher_code):''}</p>${roles.length?'<p class="small">'+esc(roles.join(' · '))+'</p>':''}</div></section>
  ${ops.length?`<section class="card"><h2>Đang lưu trên máy <span class="count">(${ops.length})</span></h2><ul class="list">${ops.slice(0,30).map(o=>`<li><span class="main"><b>${esc(KIND[o.kind]||o.kind)} · ${esc(o.lesson.class_code)} · Tiết ${esc(o.lesson.period_no)}</b><small>${esc(o.studentName||'')} ${esc(o.state==='blocked'?'Cần kiểm tra: '+(o.error||''):'Chờ gửi')}</small></span>${o.state==='blocked'?`<button type="button" class="btn small" data-fix="${esc(o.id)}">Xử lý</button>`:''}</li>`).join('')}</ul><button type="button" id="sendNow" class="btn block">Gửi lại ngay</button></section>`:''}
  <section class="card"><h2>Ứng dụng của trường</h2><ul class="list"><li><span class="main"><b>TKB và lớp học</b><small>Thời khóa biểu Trần Phú</small></span><span class="tag now">Đang dùng</span></li><li><span class="main"><b>Đánh giá viên chức</b><small>Chưa kết nối TP-KPI</small></span><span class="tag warn">Sắp có</span></li></ul></section>
  <section class="card"><h2>Cài đặt</h2>
   <label class="toggle"><span><b>Chữ lớn</b><br><small class="muted">Tăng cỡ chữ toàn ứng dụng</small></span><input type="checkbox" id="bigText" ${document.documentElement.classList.contains('chu-lon')?'checked':''}></label>
   <ul class="list"><li><a class="row-btn" href="#/doi-mat-khau"><span class="main"><b>Đổi mật khẩu</b></span>›</a></li>
   <li><button type="button" class="row-btn" id="install"><span class="main"><b>Cài ứng dụng lên màn hình chính</b></span>›</button></li>
   <li><a class="row-btn" href="#/huong-dan"><span class="main"><b>Hướng dẫn sử dụng</b></span>›</a></li>
   <li><button type="button" class="row-btn" id="reloadData"><span class="main"><b>Tải lại dữ liệu mới</b><small>Xóa bản lưu cũ trên máy; thao tác chưa gửi vẫn giữ</small></span>›</button></li>
   <li><button type="button" class="row-btn" id="feedback"><span class="main"><b>Góp ý cho nhà trường</b></span>›</button></li>
   <li><a class="row-btn" href="/giao-vien/cong-cu.html?page=${c.admin?'admin':'home'}"><span class="main"><b>Công cụ chuyên sâu</b><small>${c.admin?'Quản trị, phân công và báo cáo':'Mở tiết thủ công và ghi nhận ngoài tiết'}</small></span>›</a></li></ul></section>
  <button type="button" id="logout" class="btn danger block">Đăng xuất</button>
  <p class="author">Tác giả: Đặng Ánh Sáng · <a href="tel:0984956383">0984 956 383</a></p>`;
  view.onchange=e=>{if(e.target.id==='bigText')fontSize(e.target.checked);};
  view.onclick=async e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.id==='logout'){if(ops.length&&await sheet({title:'Còn thao tác chưa gửi',body:'<p>Có '+ops.length+' thao tác đang lưu trên máy. Đăng xuất bây giờ thì chúng chỉ được gửi khi bạn đăng nhập lại trên máy này.</p>',actions:[{label:'Vẫn đăng xuất',value:'go',kind:'danger'}]})!=='go')return;draft='';await api.signOut();go('dang-nhap');}
   if(b.dataset.fix){
    const o=ops.find(x=>x.id===b.dataset.fix),l=o.lesson,again=l.lesson_date===api.today();
    const pick=await sheet({title:(KIND[o.kind]||o.kind)+' · '+l.class_code+' · Tiết '+l.period_no,body:'<p>'+esc(o.studentName||'')+'</p><p>'+esc(o.error||'')+'</p><p class="note">Máy chủ chưa nhận mục này. '+(again?'Mở lại tiết để xem và ghi lại. ':'')+'Bỏ mục này chỉ xóa bản đang giữ trên máy, không xóa dữ liệu đã lưu.</p>',
     actions:[...(again?[{label:'Mở lại tiết',href:'#/tiet?'+new URLSearchParams({c:l.class_code,p:l.period_no,s:l.subject,d:l.lesson_date}),kind:'primary'}]:[]),{label:'Bỏ mục này',value:'drop',kind:'danger'}]});
    if(pick==='drop'){await api.discard(o.id);toast('Đã bỏ khỏi máy.');window.V7.render();}
   }
   if(b.id==='sendNow'){b.disabled=true;try{await window.TranPhuOffline?.flush({force:true});}catch{}window.V7.render();}
   if(b.id==='reloadData'){b.disabled=true;toast('Đang tải dữ liệu mới…',8000);try{await api.reloadAll(c.user);toast('Đã xóa bản lưu cũ và tải dữ liệu mới.');window.V7.render();}catch(error){b.disabled=false;toast('Giữ nguyên bản đang có. '+api.plain(error),5000);}}
   if(b.id==='install'){if(installPrompt){installPrompt.prompt();installPrompt=null;}else await sheet({title:'Cài ứng dụng',body:'<p><b>Android (Chrome):</b> bấm ⋮ → <i>Thêm vào màn hình chính</i>.</p><p><b>iPhone (Safari):</b> bấm nút Chia sẻ → <i>Thêm vào MH chính</i>.</p>'});}
   if(b.id==='feedback'){
    const sent=await sheet({title:'Góp ý',body:'<label class="field"><span>Nội dung (ít nhất 5 ký tự)</span><textarea id="fbText" maxlength="2000">'+esc(draft)+'</textarea></label>',actions:[{label:'Gửi góp ý',value:'send',kind:'primary'}]});
    if(sent!=='send')return;const text=draft.trim();if(text.length<5)return toast('Góp ý cần ít nhất 5 ký tự.');
    try{await api.feedback(p.teacher_name||'Giáo viên',text);draft='';toast('Đã gửi góp ý. Cảm ơn bạn.');}catch(error){toast(api.plain(error),4000);}
   }
  };
 }});
})();

(()=>{
 const {register,setTop,esc,go}=window.V7;
 register('huong-dan',{tab:'toi',render(view,params,c){
  setTop({title:'Hướng dẫn sử dụng',back:()=>go('toi')});
  const rows=[
   ['Xem thời khóa biểu','tkb','Chọn Của tôi, Theo lớp hoặc GV khác. Chọn một ngày từ thứ Hai đến thứ Bảy.','Chạm vào tiết để xem chi tiết. Với lịch của mình, chọn Bài học để xem phân phối chương trình.'],
   ...(!c.admin?[
   ['Điểm danh và đánh giá tiết','hom-nay','Trong Hôm nay, chọn Vào tiết. Chọn Vắng, Muộn hoặc Có phép rồi chạm tên học sinh. Chạm lại để bỏ chọn.','Chọn Xong để ghi các em còn lại có mặt.','Ở Đánh giá tiết, chạm một trong bốn mức là lưu xong. Muốn ghi riêng cho một em thì chọn Ghi nhận học sinh trước.'],
   ['Khi mất mạng','toi','Các thao tác trong tiết được giữ trên thiết bị và gửi khi có mạng. Vào Tôi để xem các mục chờ gửi; mục nào cần xử lý thì bấm Xử lý.','Chờ đồng bộ xong trước khi đăng xuất, xóa dữ liệu trình duyệt hoặc chuyển thiết bị.']]:[
   ['Cấp tài khoản','viec','Vào Việc, chọn Cấp, tìm giáo viên theo tên hoặc mã. Kiểm tra tên đăng nhập trước khi xác nhận.','Trao mật khẩu tạm trực tiếp cho giáo viên. Mật khẩu tạm hết hạn sau 24 giờ. Giáo viên cần đổi mật khẩu khi đăng nhập lần đầu.'],
   ['Quản trị thời khóa biểu','viec','Chọn TKB và phân công. Nhập tệp Excel, kiểm tra kết quả và lưu bản nháp.','Kiểm tra lại ngày áp dụng và số TKB trước khi công bố. Nên dùng máy tính để đối chiếu bảng lớn.']]),
   ['Quản lý lớp và chỗ ngồi','lop','Chọn lớp được phân công. Nếu có quyền quản lý, chọn Danh sách học sinh để tìm, thêm hoặc sửa thông tin.','Trong Xếp chỗ ngồi, chọn một học sinh rồi chọn chỗ trống hoặc một bạn khác. Chốt sơ đồ trước khi cài quy luật luân chuyển.'],
   ['Báo cáo và liên hệ phụ huynh','lop','Chọn lớp rồi mở Báo cáo. Chọn tuần, tháng hoặc học kỳ và chạm tên học sinh để xem chi tiết.','Chọn Xuất để tải Excel, Word hoặc in và lưu PDF. Người có quyền có thể soạn tin riêng cho một phụ huynh. Kiểm tra người nhận trước khi gửi.'],
   ['Cài đặt và tài khoản','toi','Trong Tôi, bật Chữ lớn để dễ đọc hoặc chọn Đổi mật khẩu.','Để thêm lối tắt trên điện thoại, chọn Cài ứng dụng lên màn hình chính.']
  ];
  view.innerHTML='<section class="card guide"><h2>Thời khóa biểu Trần Phú</h2>'+rows.map(([title,page,...steps],i)=>'<details '+(!i?'open':'')+'><summary>'+esc(title)+'</summary><ol>'+steps.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ol><a class="btn block" href="#/'+page+'">Mở '+esc(({lop:'Lớp',viec:'Việc',toi:'Tôi',tkb:'TKB','hom-nay':'Hôm nay'})[page])+'</a></details>').join('')+'</section>';
 }});
})();
