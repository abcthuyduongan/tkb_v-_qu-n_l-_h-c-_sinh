/* Bản 7 — Đăng nhập và Đặt mật khẩu riêng. Màn đăng nhập chỉ nói về Thời khóa biểu. */
(()=>{'use strict';
 const {esc}=window.V7,api=window.V7Api;
 const AUTHOR='<p class="author">Tác giả: Đặng Ánh Sáng · <a href="tel:0984956383">0984 956 383</a></p>';
 function pwToggle(root){root.querySelectorAll('.pw button').forEach(b=>b.onclick=()=>{const i=b.previousElementSibling,show=i.type==='password';i.type=show?'text':'password';b.textContent=show?'Ẩn':'Xem';b.setAttribute('aria-pressed',String(show));});}
 window.V7.register('dang-nhap',{full:false,render(view){
  view.innerHTML=`<section class="login"><div class="login-brand"><div class="logo" aria-hidden="true">TP</div><p class="school">Trường TH&amp;THCS Trần Phú</p><h1>Thời khóa biểu</h1></div>
  <form id="loginForm" novalidate><label class="field"><span>Tên đăng nhập</span><input id="username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
  <label class="field"><span>Mật khẩu</span><span class="pw"><input id="password" name="password" type="password" autocomplete="current-password" required><button type="button" aria-pressed="false" aria-label="Xem mật khẩu">Xem</button></span></label>
  <p id="loginError" class="error" role="alert"></p><button id="loginBtn" class="btn primary block">Đăng nhập</button></form>
  <p class="note">Quên mật khẩu? Liên hệ quản trị nhà trường để được cấp lại. Mật khẩu tạm hết hạn sau 24 giờ.</p>
  <a class="btn ghost block" href="/tra-cuu/">Xem TKB không cần đăng nhập</a>${AUTHOR}</section>`;
  pwToggle(view);
  const form=view.querySelector('#loginForm'),err=view.querySelector('#loginError'),btn=view.querySelector('#loginBtn'),user=view.querySelector('#username'),pw=view.querySelector('#password');
  if(!matchMedia('(pointer:coarse)').matches)user.focus();
  form.onsubmit=async e=>{e.preventDefault();if(btn.disabled)return;err.textContent='';
   if(!user.value.trim())return err.textContent='Nhập tên đăng nhập.',user.focus();
   if(!pw.value)return err.textContent='Nhập mật khẩu.',pw.focus();
   btn.disabled=true;btn.textContent='Đang đăng nhập…';
   try{await api.signIn(user.value,pw.value);pw.value='';window.V7.go('hom-nay');}
   catch(error){err.textContent=api.plain(error);pw.value='';pw.focus();}
   finally{btn.disabled=false;btn.textContent='Đăng nhập';}
  };
 }});
 window.V7.register('doi-mat-khau',{full:false,tab:'toi',async render(view,params){
  const forced=params.bat_buoc==='1';
  view.innerHTML=`<section class="login"><div class="login-brand"><div class="logo" aria-hidden="true">TP</div><h1 style="font-size:24px">${forced?'Đặt mật khẩu riêng':'Đổi mật khẩu'}</h1></div>
  ${forced?'<p class="note">Bạn đang dùng mật khẩu tạm. Đặt mật khẩu riêng để tiếp tục. Mật khẩu tạm chỉ dùng được trong 24 giờ.</p>':''}
  <form id="pwForm" novalidate>
  <label class="field"><span>${forced?'Mật khẩu tạm':'Mật khẩu hiện tại'}</span><span class="pw"><input id="cur" type="password" autocomplete="current-password"><button type="button" aria-label="Xem mật khẩu">Xem</button></span></label>
  <label class="field"><span>Mật khẩu mới (từ 8 ký tự)</span><span class="pw"><input id="next" type="password" autocomplete="new-password" minlength="8" maxlength="128"><button type="button" aria-label="Xem mật khẩu">Xem</button></span></label>
  <label class="field"><span>Nhập lại mật khẩu mới</span><span class="pw"><input id="again" type="password" autocomplete="new-password"><button type="button" aria-label="Xem mật khẩu">Xem</button></span></label>
  <p id="pwError" class="error" role="alert"></p><button id="pwBtn" class="btn primary block">Lưu mật khẩu</button></form>
  <button type="button" id="pwLeave" class="btn ghost block" style="margin-top:10px">${forced?'Đăng xuất':'Quay lại'}</button>${AUTHOR}</section>`;
  pwToggle(view);
  const $=s=>view.querySelector(s),err=$('#pwError'),btn=$('#pwBtn');
  $('#pwLeave').onclick=async()=>{if(forced){await api.signOut();window.V7.go('dang-nhap');}else window.V7.go('toi');};
  $('#pwForm').onsubmit=async e=>{e.preventDefault();err.textContent='';
   const cur=$('#cur').value,next=$('#next').value,again=$('#again').value;
   if(!cur)return err.textContent='Nhập mật khẩu hiện tại.';
   if(next.length<8||next.length>128)return err.textContent='Mật khẩu mới cần từ 8 đến 128 ký tự.';
   if(next===cur)return err.textContent='Mật khẩu mới phải khác mật khẩu hiện tại.';
   if(next!==again)return err.textContent='Hai lần nhập mật khẩu mới chưa khớp.';
   btn.disabled=true;btn.textContent='Đang lưu…';
   try{await api.changePassword(cur,next);window.V7.toast('Đã đổi mật khẩu.');window.V7.go('hom-nay');}
   catch(error){err.textContent=api.plain(error);for(const i of view.querySelectorAll('input'))i.value='';}
   finally{btn.disabled=false;btn.textContent='Lưu mật khẩu';}
  };
 }});
})();
