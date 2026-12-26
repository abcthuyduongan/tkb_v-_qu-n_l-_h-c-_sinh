/* Bản 7 — vỏ ứng dụng: định tuyến, thanh dưới, dải mất mạng, chữ lớn, thông báo. */
(()=>{'use strict';
 const $=id=>document.getElementById(id),api=()=>window.V7Api;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const VERSION='116';
 const FILES={'huong-dan':'toi','hoc-sinh':'lop','ho-tro':'lop','so-do':'lop','dang-nhap':'dang-nhap','doi-mat-khau':'dang-nhap','hom-nay':'hom-nay','tiet':'trong-tiet','tkb':'tkb','lop':'lop','toi':'toi','viec':'viec','xep-cho':'xep-cho','bao-cao':'bao-cao'};
 const screens={},loading=new Map();
 const ICONS={
  'hom-nay':'<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  viec:'<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',
  tkb:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M8 13h3M8 17h3M14 13h3"/>',
  lop:'<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2A5 5 0 0 1 21 19"/>',
  toi:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'};
 const TEACHER_TABS=[['hom-nay','Hôm nay'],['tkb','TKB'],['lop','Lớp'],['toi','Tôi']];
 const ADMIN_TABS=[['viec','Việc'],['tkb','TKB'],['lop','Toàn trường'],['toi','Tôi']];


 const initial=new URLSearchParams(location.search);
 const legacy=initial.get('page');
 if(!location.hash&&(legacy||initial.has('mode'))){
  const screen=({timetable:'tkb',schoolTimetable:'tkb',home:'hom-nay',admin:'viec',progress:'lop',homeroom:'lop',students:'lop',overview:'hom-nay',class:'hom-nay'})[legacy]||'tkb';
  const query=new URLSearchParams();
  for(const k of ['class','teacher','date'])if(initial.has(k))query.set(k,initial.get(k));
  if(initial.has('class'))query.set('c',initial.get('class'));
  history.replaceState(null,'',location.pathname+'#/'+screen+(query.size?'?'+query:''));
 }
 let afterLogin='';
 function route(){const raw=location.hash.replace(/^#\/?/,'')||'';const [name,query='']=raw.split('?');return {name:name||'',params:Object.fromEntries(new URLSearchParams(query))};}
 function go(name,params){const q=params?new URLSearchParams(params).toString():'';const next='#/'+name+(q?'?'+q:'');if(location.hash===next)render();else location.hash=next;}
 function load(name){
  const file=FILES[name];if(!file)return Promise.reject(Error('Không có màn này.'));
  if(screens[name])return Promise.resolve(screens[name]);
  if(!loading.has(file))loading.set(file,new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/app/screens/'+file+'.js?v='+VERSION;s.onload=resolve;s.onerror=()=>{loading.delete(file);reject(Error('Chưa tải được màn hình. Kiểm tra mạng rồi thử lại.'));};document.head.append(s);}));
  return loading.get(file).then(()=>{if(!screens[name])throw Error('Màn hình chưa sẵn sàng.');return screens[name];});
 }
 // Bộ thư viện Excel (gần 900 KB) chỉ tải khi thật sự nhập/xuất tệp.
 let excelLoading=null;
 function excel(){if(window.XLSX)return Promise.resolve();if(!excelLoading)excelLoading=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/vendor/xlsx.js';s.onload=resolve;s.onerror=()=>{excelLoading=null;reject(Error('Chưa tải được công cụ Excel. Kiểm tra mạng rồi thử lại.'));};document.head.append(s);});return excelLoading;}
 function toast(text,ms=2600){const t=$('toast');t.textContent=text;t.classList.add('on');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('on'),ms);}
 function sheet({title,body='',actions=[]}){
  return new Promise(resolve=>{
   const back=document.createElement('div');back.className='sheet-back';back.innerHTML='<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle"><h2 id="sheetTitle">'+esc(title)+'</h2><div class="sheet-body">'+body+'</div><div class="actions"></div></div>';
   const box=back.querySelector('.actions'),close=value=>{window.removeEventListener('hashchange',cancel);back.remove();document.removeEventListener('keydown',onKey);resolve(value);};
   const cancel=()=>close(null);window.addEventListener('hashchange',cancel,{once:true});const onKey=e=>{if(e.key==='Escape')close(null);};
   for(const a of [...actions,{label:'Đóng',value:null,kind:'ghost'}]){const b=document.createElement(a.href?'a':'button');if(a.href)b.href=a.href;else b.type='button';b.className='btn block '+(a.kind||'');b.textContent=a.label;if(a.disabled)b.setAttribute('disabled','');b.onclick=()=>close(a.value);box.append(b);}
   back.addEventListener('click',e=>{if(e.target===back)close(null);});document.addEventListener('keydown',onKey);
   document.body.append(back);box.querySelector('button,a')?.focus();
  });
 }
 function setTop({title='',sub='',back=null,right=''}){
  $('top').hidden=false;$('title').innerHTML=esc(title)+(sub?'<span class="sub">'+esc(sub)+'</span>':'');
  const b=$('back');b.hidden=!back;b.onclick=back?()=>(typeof back==='function'?back():go(back)):null;$('topRight').innerHTML=right;
 }
 function tabs(ctx,active){
  const nav=$('tabs'),list=ctx?.admin?ADMIN_TABS:TEACHER_TABS;
  nav.innerHTML=list.map(([id,label])=>'<a href="#/'+id+'" data-tab="'+id+'"'+(id===active?' aria-current="page"':'')+'><svg viewBox="0 0 24 24" aria-hidden="true">'+ICONS[id]+'</svg><span>'+label+'</span></a>').join('');
 }
 function band(){
  const lost=navigator.onLine===false,weak=!lost&&(api()?.net?.()==='weak'||api()?.ctx()?.offline);
  $('offlineBand').hidden=!lost&&!weak;
  $('offlineBand').textContent=lost?'Đang mất mạng · thao tác được lưu trên máy, có mạng sẽ tự gửi':'Mạng yếu · dùng dữ liệu đã lưu, thao tác vẫn lưu trên máy';
 }
 function fontSize(on){if(on===undefined){try{on=localStorage.getItem('v7-chu-lon')==='1';}catch{on=false;}}else try{localStorage.setItem('v7-chu-lon',on?'1':'0');}catch{}document.documentElement.classList.toggle('chu-lon',!!on);return !!on;}
 function errorView(view,error,retry){view.innerHTML='<div class="card empty-state"><p>'+esc(api().plain(error))+'</p><button type="button" class="btn" id="retry">Thử lại</button></div>';$('retry').onclick=retry||render;}

 // Bản phần mềm mới đã cài xong: tự nạp lại ở lần chuyển màn kế tiếp, không cắt ngang khi đang trong tiết.
 let updateReady=false;const SAFE=['hom-nay','tkb','lop','toi','viec','bao-cao'];
 function applyUpdate(name){if(!updateReady||!SAFE.includes(name)||document.querySelector('.sheet-back')||navigator.onLine===false)return false;updateReady=false;location.reload();return true;}
 let generation=0,shownDay='';
 async function render(){
  const {name,params}=route();if(applyUpdate(name))return;const id=++generation,view=$('view');
  try{
   const user=await api().session();if(id!==generation)return;
   if(!user){if(name!=='dang-nhap'){afterLogin=['tkb','lop','huong-dan','viec'].includes(name)?location.hash:'';return go('dang-nhap')}}else if(afterLogin&&!user.app_metadata?.force_password_change){const dest=afterLogin;afterLogin='';if(location.hash!==dest){location.hash=dest;return}}
   else if(user.app_metadata?.force_password_change&&name!=='doi-mat-khau')return go('doi-mat-khau',{bat_buoc:'1'});
   else if(name==='dang-nhap'||!name)return go('hom-nay');
   let ctx=null;
   if(user&&name!=='doi-mat-khau'){
    ctx=await api().boot(user);if(id!==generation)return;
    if(!ctx.admin&&name==='viec')return go('hom-nay');if(ctx.admin&&name==='hom-nay')return go('viec');
   }
   const screen=await load(name);if(id!==generation)return;shownDay=api().today();
   document.body.classList.toggle('full',!!screen.full);document.body.classList.toggle('no-auth',!user);
   $('tabs').hidden=!user||!!screen.full||name==='doi-mat-khau';if(user&&ctx)tabs(ctx,screen.tab||name);
   if(!user||name==='doi-mat-khau')$('top').hidden=true;
   view.removeAttribute('aria-busy');view.dataset.page=name;band();view.onclick=view.oninput=view.onchange=null;view.focus({preventScroll:true});window.scrollTo(0,0);
   await screen.render(view,params,ctx,{isCurrent:()=>id===generation});
  }catch(error){if(id===generation){$('top').hidden=true;errorView(view,error);}}
 }
 window.V7={excel,screens,load,go,render,toast,sheet,setTop,esc,fontSize,band,errorView,register:(name,screen)=>{screens[name]=screen;}};
 fontSize();
 window.addEventListener('hashchange',render);
 // Mở lại ứng dụng sang ngày khác: vẽ lại màn đang xem theo ngày mới (trừ khi đang trong tiết hoặc đang nhập).
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&shownDay&&api().today()!==shownDay&&['tkb','lop','bao-cao'].includes(route().name)&&!document.querySelector('.sheet-back'))render();});
 window.addEventListener('online',band);window.addEventListener('offline',band);
 // Thao tác máy chủ không nhận (xung đột, quá ngày): báo ngay một lần, chi tiết ở mục Tôi. Bản ghi vẫn giữ trên máy.
 let blockedSeen=new Set();window.addEventListener('v7:pump-idle',e=>{const fresh=(e.detail?.blocked||[]).filter(o=>!blockedSeen.has(o.id));for(const o of fresh)blockedSeen.add(o.id);if(fresh.length)toast(fresh.length+' mục chưa lưu được. Vào Tôi để xử lý.',5000);});
 window.addEventListener('tranphu:outbox-changed',band);window.addEventListener('v7:net',band);
 // Dữ liệu làm mới ngầm có thay đổi (TKB mới, phân lớp mới) thì vẽ lại màn đang xem, trừ màn Trong tiết.
 window.addEventListener('v7:boot-refreshed',e=>{band();const {name}=route();if(e.detail?.changed&&['hom-nay','tkb','lop','viec','toi'].includes(name))render();});
 window.addEventListener('v7:notice',e=>toast(e.detail.text,7000));
 if('serviceWorker'in navigator&&location.protocol==='https:'){
  const had=!!navigator.serviceWorker.controller;let checked=Date.now();
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)updateReady=true;});
  navigator.serviceWorker.register('/sw.js').then(reg=>{document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-checked>30*60000){checked=Date.now();reg.update().catch(()=>{});}});}).catch(()=>{});
 }
 render();
})();
