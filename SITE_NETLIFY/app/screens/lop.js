/* Bản 7 — Lớp: số liệu tuần bấm được, em cần quan tâm, lối tắt. Quản trị dùng làm mục Toàn trường. */
(()=>{'use strict';
 const {esc,setTop,sheet}=window.V7,api=window.V7Api;
 let chosen='';
 
 window.V7.register('lop',{tab:'lop',async render(view,params,c,{isCurrent}){
  const homeroom=api.homeroom(c),mine=api.myClasses(c);
  const all=[...new Set(c.entries.map(e=>e.class_code))].sort((a,b)=>a.localeCompare(b,'vi',{numeric:true}));
  const options=c.admin?all:mine;
  if(params.c&&options.includes(params.c))chosen=params.c;
  if(!options.includes(chosen))chosen=homeroom[0]||options[0]||'';
  const isHome=homeroom.includes(chosen)||c.admin;
  setTop({title:c.admin?'Toàn trường':chosen?'Lớp '+chosen+(homeroom.includes(chosen)?' · chủ nhiệm':''):'Lớp',sub:c.admin?'Chọn lớp để xem':homeroom.includes(chosen)?'':'Lớp tôi dạy'});
  if(!chosen){view.innerHTML='<div class="card empty-state">Tài khoản chưa được phân lớp. Báo quản trị kiểm tra phân công.</div>';return;}
  const pick=options.length>1?`<label class="field"><span class="sr">Chọn lớp</span><select id="pickClass">${options.map(x=>`<option ${x===chosen?'selected':''}>${esc(x)}${homeroom.includes(x)?' · chủ nhiệm':''}</option>`).join('')}</select></label>`:'';
  const slot=[c.year,chosen].join('|'),saved=await api.viewGet('lop',slot);if(!isCurrent())return;
  if(!saved)view.innerHTML=pick+'<div class="skel"></div><div class="skel"></div>';
  view.onchange=e=>{if(e.target.id==='pickClass'){chosen=e.target.value.split(' ·')[0];window.V7.go('lop',{c:chosen});}};
  const today=api.today(),monday=api.weekStart(today);
  let students=[],report=[],daily=null,alerts=[],problem='';
  const show=()=>{
  const name=id=>students.find(s=>s.id===id)?.full_name||'Học sinh';
  const sum=k=>report.reduce((t,r)=>t+Number(r[k]||0),0);
  const day=daily?.students||[];
  const tiles=[['absent','Lượt vắng','tuần này',sum('absent')],['late','Đi muộn','tuần này',sum('late')],['positive','Ghi nhận tốt','hôm nay',day.reduce((t,r)=>t+Number(r.positive||0),0)],['concern','Cần lưu ý','hôm nay',day.reduce((t,r)=>t+Number(r.concern||0),0)]];
  const week=`<section class="card"><h2>Tuần này <span class="count">(${api.dm(monday)}–${api.dm(today)})</span></h2><div class="tiles">${tiles.map(([k,l,s,n])=>`<button type="button" class="tile" data-num="${k}" data-title="${l} ${s}"><span class="big" style="margin:0">${n}</span>${l}<small>${s}</small></button>`).join('')}</div></section>`;
  const care=`<section class="card"><h2>Cần quan tâm <span class="count">(${alerts.length})</span></h2>${alerts.length?`<ul class="list">${alerts.map(a=>`<li><span class="main"><b>${esc(name(a.student_id))}</b><small>${esc(a.behavior_code)} · ${esc(api.dm(String(a.observed_at).slice(0,10)))}</small></span><span class="tag ${a.category==='health'?'bad':'warn'}">${a.category==='health'?'Sức khỏe':'Bất thường'}</span></li>`).join('')}</ul>`:'<p class="empty-state">Không có em nào cần quan tâm.</p>'}</section>`;
  const q=encodeURIComponent(chosen),links=isHome?[['Xếp chỗ ngồi','Chuyển, đổi chỗ, chốt sơ đồ','#/xep-cho?c='+q],['Báo cáo / xuất tệp','Tuần, tháng, học kỳ · Excel, Word, PDF','#/bao-cao?c='+q],['Danh sách học sinh',c.admin?'Thêm, sửa, nhập Excel':'Tìm, thêm, sửa thông tin','#/hoc-sinh?c='+q],['Nhật ký hỗ trợ','Ghi biện pháp, theo dõi kết quả','#/ho-tro?c='+q]]:[['Báo cáo lớp','Tuần, tháng, học kỳ','#/bao-cao?c='+q]];
  const tilesHtml=`<section class="card"><h2>Mở thêm</h2><div class="tiles">${links.map(([t,s,h])=>`<a class="tile" href="${h}">${t}<small>${s}</small></a>`).join('')}</div></section>`;
  view.innerHTML=pick+(problem?`<div class="card note" role="status">${esc(problem)}</div>`:'')+week+care+tilesHtml;
  view.onclick=async e=>{
   const b=e.target.closest('[data-num]');if(!b)return;const k=b.dataset.num;
   let rows;
   if(k==='absent'||k==='late')rows=report.filter(r=>Number(r[k])>0).map(r=>[name(r.student_id),r[k]+' lượt']);
   else rows=day.filter(r=>Number(r[k])>0).map(r=>[name(r.student_id),r[k]+' lượt']);
   rows.sort((a,b)=>parseInt(b[1])-parseInt(a[1]));
   await sheet({title:b.dataset.title,body:rows.length?'<ul class="list">'+rows.map(([n,v])=>`<li><span class="main"><b>${esc(n)}</b></span><span class="tag">${esc(v)}</span></li>`).join('')+'</ul>':'<p class="empty-state">Không có.</p>',actions:[{label:'Mở báo cáo chi tiết',href:'#/bao-cao?c='+encodeURIComponent(chosen)}]});
  };
  };
  // Hiện ngay số liệu của lần xem gần nhất trong ngày, đồng thời tải số mới.
  if(saved){({students,report,daily,alerts}=saved);show();}
  try{
   [students,report,daily,alerts]=await Promise.all([
    api.client().from('v4_students').select('id,full_name,student_code,active').eq('school_year',c.year).eq('class_code',chosen).order('full_name').then(r=>{if(r.error)throw r.error;return r.data;}),
    api.client().rpc('v4_attendance_report',{y:c.year,c:chosen,d1:monday,d2:today}).then(r=>{if(r.error)throw r.error;return r.data||[];}),
    api.client().rpc('v4_daily_learning',{y:c.year,c:chosen}).then(r=>r.error?null:r.data),
    api.openAlerts(c,chosen).catch(()=>[])]);
   api.viewPut('lop',slot,{students,report,daily,alerts});
  }catch(error){problem=(saved?'Đang hiện số liệu lưu lúc '+saved.time+'. ':'')+api.plain(error);}
  if(isCurrent())show();
 }});
})();

// Quản lý lớp trên điện thoại. Giữ nguyên kiểm quyền và giao dịch của máy chủ.
(()=>{
 const {register,esc,setTop,sheet,toast,go,render}=window.V7, api=window.V7Api;
 const checked=async task=>{const {data,error}=await task;if(error)throw error;return data};
 const allowed=(c,cls)=>cls&&(c.admin||api.homeroom(c).includes(cls));
 const option=x=>'<option>'+esc(x)+'</option>';
 const button=(label,id)=>'<button class="btn block" type="button" id="'+id+'">'+label+'</button>';
 const status=(el,error)=>el.textContent=api.plain(error);
 const plain=x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
 const genders=['Chưa rõ','Nam','Nữ','Khác'];
 const roster=(c,cls)=>checked(api.client().from('v4_students').select('id,student_code,full_name,gender,birth_date,active').eq('school_year',c.year).eq('class_code',cls).order('full_name'));
 function screen(key,title,start){
  register(key,{tab:'lop',async render(view,{c:cls},c,{isCurrent}){
   setTop({title:title+' · '+(cls||''),back:()=>go('lop',{c:cls})});
   if(!allowed(c,cls)){view.textContent='Chỉ GVCN hoặc quản trị được quản lý lớp này.';return}
   view.innerHTML='<p class="loading">Đang tải…</p>';
   const call=async(name,args={})=>{const result=await checked(api.client().rpc(name,{y:c.year,c:cls,...args}));if(!name.startsWith('v4_get'))await api.dropClass(c,cls);return result};
   await start(view,c,cls,call,isCurrent);
  }});
 }
 screen('hoc-sinh','Học sinh',async(v,c,cls,call,live)=>{
  const list=await roster(c,cls);if(!live())return;
  v.innerHTML='<section class="card"><div class="tiles">'+button('Thêm học sinh','addStudent')+(c.admin?button('Nhập Excel','importStudents'):'')+'</div><label class="field">Tìm theo tên hoặc mã<input type="search" id="searchRoster"></label><p class="note" id="found"></p><ul class="list" id="roster"></ul></section>';
  const find=v.querySelector('#searchRoster');
  function filter(){
   const typed=find.value.trim().toLowerCase(),key=plain(typed),marks=key!==typed.normalize('NFC');
   // Gõ không dấu thì tìm không dấu; gõ có dấu thì phải đúng dấu.
   const rows=list.filter(s=>{const text=(s.full_name+' '+s.student_code).toLowerCase().normalize('NFC');return marks?text.includes(typed.normalize('NFC')):plain(text).includes(key);});
   v.querySelector('#found').textContent=rows.length+' học sinh';
   v.querySelector('#roster').innerHTML=rows.map(s=>'<li><button class="row-btn" data-edit="'+esc(s.id)+'"><span class="main"><b>'+esc(s.full_name)+'</b><small>'+esc(s.student_code)+(s.active?'':' · Đã nghỉ')+'</small></span>Sửa</button></li>').join('');
  }
  find.oninput=filter;filter();
  v.onclick=e=>{
   const btn=e.target.closest('button');if(!btn)return;
   if(btn.id==='importStudents'&&c.admin)return importForm(v,c,cls,list,live);
   if(!btn.dataset.edit&&btn.id!=='addStudent')return;
   const old=list.find(s=>s.id===btn.dataset.edit);
   v.onclick=null;
   v.innerHTML='<form class="card"><h2>'+(old?'Sửa học sinh':'Thêm học sinh')+'</h2><label class="field">Mã học sinh<input required name="code" maxlength="50" '+(old?'readonly':'')+'></label><label class="field">Họ và tên<input required minlength="2" maxlength="120" name="fullname"></label><label class="field">Giới tính<select name="sex">'+genders.map(option).join('')+'</select></label><label class="field">Ngày sinh<input type="date" name="born" min="1900-01-01" max="'+api.today()+'"></label><p role="alert"></p>'+(old&&!old.active?'<p class="note">Em này đã nghỉ. Khôi phục trước khi sửa.</p>':'<button class="btn primary block">Lưu học sinh</button>')+(old?button(old.active?'Cho nghỉ học':'Khôi phục','status'):'')+button('Hủy','cancel')+'</form>';
   const form=v.querySelector('form'),f=form.elements;
   f.code.value=old?.student_code||'';f.fullname.value=old?.full_name||'';f.sex.value=old?.gender||genders[0];f.born.value=old?.birth_date||'';
   f.cancel.onclick=render;
   if(old)f.status.onclick=async()=>{
    const on=!old.active,label=on?'Khôi phục':'Cho nghỉ học';if(form.inert)return;
    if(!await sheet({title:label+': '+old.full_name+'?',body:'<p>'+(on?'Em trở lại danh sách lớp '+esc(cls)+'. Cần xếp chỗ và chốt lại sơ đồ.':'Em ra khỏi danh sách điểm danh và chỗ ngồi. Điểm danh, nhận xét cũ vẫn giữ, có thể khôi phục. Cần chốt lại sơ đồ.')+'</p>',actions:[{label,value:true,kind:on?'primary':'danger'}]})||!live())return;
    form.inert=true;
    try{await call('v4_set_student_active',{student:old.id,enabled:on});if(live()){toast(on?'Đã khôi phục.':'Đã cho nghỉ học.');render()}}
    catch(err){status(form.querySelector('[role=alert]'),err)}finally{form.inert=false}
   };
   form.onsubmit=async e=>{e.preventDefault();if(form.inert)return;form.inert=true;
    try{await call('v4_save_student',{code:f.code.value.trim(),fullname:f.fullname.value.trim(),sex:f.sex.value,born:f.born.value||null,student:old?.id||null,expected:old?{full_name:old.full_name,gender:old.gender,birth_date:old.birth_date||null,active:old.active}:null});
     if(live()){toast('Đã lưu học sinh.');render()}
    }catch(err){status(form.querySelector('[role=alert]'),err)}finally{form.inert=false}
   }
  };
 });
 function importForm(v,c,cls,list,live){
  v.onclick=null;
  v.innerHTML='<section class="card"><h2>Thêm học sinh từ Excel</h2><p class="note">Chọn tệp .xlsx của một lớp. Chỉ nhập mã mới. Giữ nguyên mã có số 0 ở đầu bằng định dạng văn bản.</p>'+button('Tải mẫu Excel','sample')+'<label class="field">Chọn tệp<input id="file" type="file" accept=".xlsx"></label><p role="alert"></p><div id="preview"></div>'+button('Quay lại','cancel')+'</section>';
  const preview=v.querySelector('#preview'),msg=v.querySelector('[role=alert]'),file=v.querySelector('#file');
  const headers=['Mã học sinh','Họ và tên','Giới tính','Ngày sinh (yyyy-mm-dd)','Lớp'];
  v.querySelector('#cancel').onclick=render;
  v.querySelector('#sample').onclick=async()=>{try{await window.V7.excel()}catch(e){return toast(e.message)}const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([headers]),'Danh sach');XLSX.writeFile(wb,'Mau_hoc_sinh.xlsx')};
  file.onchange=async()=>{
   preview.replaceChildren();msg.textContent='';const source=file.files[0];if(!source)return;
   try{
    if(source.size>5000000)throw Error('Tệp lớn hơn 5 MB.');
    await window.V7.excel();const wb=XLSX.read(await source.arrayBuffer(),{type:'array',sheetRows:1502});if(!live()||source!==file.files[0])return;
    if(wb.SheetNames.length!==1)throw Error('Dùng mẫu một trang tính cho một lớp.');
    const [head,...lines]=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false,defval:'',blankrows:false});
    if(!head||headers.some((h,i)=>head[i]!==h)||!lines.length||lines.length>1500)throw Error('Cần 1–1500 học sinh theo đúng mẫu đã tải.');
    const codes=new Set(list.map(s=>s.student_code));
    const rows=lines.map((line,i)=>{
     const [code,name,gender,born,group]=line.map(x=>String(x).trim());
     if(!code||codes.has(code)||!name||name.length<2||group!==cls||!genders.includes(gender||genders[0])||(born&&(!/^\d{4}-\d{2}-\d{2}$/.test(born)||!Number.isFinite(Date.parse(born))||new Date(born).toISOString().slice(0,10)!==born||born>api.today())))throw Error('Kiểm tra dòng '+(i+2)+': mã trùng, thiếu thông tin, sai lớp, giới tính hoặc ngày sinh.');
     codes.add(code);return {school_year:c.year,class_code:cls,student_code:code,full_name:name,gender:gender||genders[0],birth_date:born||null};
    });
    preview.innerHTML='<h3>Lớp '+esc(cls)+' · '+rows.length+' học sinh</h3><ul class="list">'+rows.map(r=>'<li>'+esc(r.student_code)+' · '+esc(r.full_name)+'</li>').join('')+'</ul>'+button('Xác nhận nhập','confirm');
    preview.querySelector('button').onclick=async()=>{if(!live())return;preview.inert=true;file.disabled=true;
     try{await checked(api.client().rpc('v4_import_students',{rows}));await api.dropClass(c,cls);if(live()){toast('Đã nhập danh sách.');render()}}
     catch(e){status(msg,e);preview.replaceChildren();file.disabled=false;preview.inert=false}};
   }catch(e){msg.textContent=e.message}
  };
 }
 screen('ho-tro','Nhật ký hỗ trợ',async(v,c,cls,call,live)=>{
  const [students,alerts]=await Promise.all([roster(c,cls),api.openAlerts(c,cls)]);
  if(!live())return;
  const name=a=>students.find(s=>s.id===a.student_id)?.full_name||'Học sinh';
  v.innerHTML='<section class="card"><h2>Đang theo dõi ('+alerts.length+')</h2><ul class="list">'+alerts.map((a,i)=>'<li><button class="row-btn" data-alert="'+i+'"><span class="main"><b>'+esc(name(a))+'</b><small>'+esc(a.behavior_code)+' · '+esc(api.dmy(a.observed_at.slice(0,10)))+'</small></span>Ghi chú</button></li>').join('')+'</ul>'+(alerts.length?'':'<p>Không có việc cần xử lý.</p>')+'</section>';
  v.onclick=async e=>{
   const b=e.target.closest('[data-alert]');if(!b||b.disabled)return;b.disabled=true;
   const a=alerts[+b.dataset.alert];
   try{
    const logs=await checked(api.client().from('v4_alert_actions').select('action,note,created_at').eq('observation_id',a.id).order('created_at',{ascending:false}));
    if(!live())return;
    const result=sheet({title:name(a),body:'<p>'+esc(a.behavior_code)+'</p>'+logs.map(l=>'<p>'+esc(api.dmy(l.created_at.slice(0,10)))+' · '+esc(l.note)+'</p>').join('')+'<label class="field">Biện pháp hỗ trợ<textarea id="supportNote" maxlength="500" rows="3"></textarea></label>',actions:[{label:'Tiếp tục theo dõi',value:'monitoring'},{label:'Đã xử lý',value:'resolved'}]});
    const field=document.getElementById('supportNote'),action=await result;if(!action||!live())return;
    const note=field.value.trim();if(!note)return toast('Cần ghi biện pháp hỗ trợ trước khi lưu.');
    await checked(api.client().from('v4_alert_actions').insert({observation_id:a.id,action,note}));
    if(live()){toast('Đã ghi nhật ký.');render()}
   }catch(err){toast(api.plain(err))}finally{b.disabled=false}
  }
 });
 screen('so-do','Cấu hình chỗ ngồi',async(v,c,cls,call,live)=>{
  const [ws,state]=await Promise.all([api.seating(c,cls),call('v4_get_seating_rotation')]);if(!live())return;
  const counts=ws.desk_counts||[];
  v.innerHTML='<section class="card"><h2>Sơ đồ gốc</h2><p class="note">Thay số tổ hoặc số bàn sẽ bỏ chốt và đặt lại luân chuyển. Chuyển học sinh ra khỏi bàn cần bỏ trước khi giảm.</p><label class="field">Thay đổi<select id="target"><option value="0">Số tổ</option>'+counts.map((_,i)=>'<option value="'+(i+1)+'">Số bàn tổ '+(i+1)+'</option>').join('')+'</select></label><label class="field">Số lượng<input id="qty" type="number" min="1" value="'+counts.length+'"></label>'+button('Cập nhật sơ đồ','saveLayout')+'</section><section class="card"><h2>Luân chuyển hằng tuần</h2><div id="rotate"></div></section>';
  const target=v.querySelector('#target'),qty=v.querySelector('#qty');
  target.onchange=()=>{qty.value=+target.value?counts[+target.value-1]:counts.length};
  v.querySelector('#saveLayout').onclick=async e=>{
   const g=+target.value,n=+qty.value,btn=e.currentTarget;
   if(!Number.isInteger(n)||n<1||n>(g?20:12))return toast('Chọn từ 1 đến '+(g?20:12)+'.');
   if(n===(g?counts[g-1]:counts.length))return toast('Số lượng chưa thay đổi.');
   if(ws.seats.some(s=>s.student_id&&(g?s.group_no===g&&s.desk_no>n:s.group_no>n)))return toast('Còn học sinh tại vị trí định bỏ.');
   if(!await sheet({title:'Thay đổi sơ đồ lớp '+cls+'?',body:'<p>'+esc(target.selectedOptions[0].text)+' mới: '+n+'. Cần chốt lại sơ đồ sau khi sửa.</p>',actions:[{label:'Xác nhận',value:true}]})||!live())return;
   btn.disabled=true;
   try{await call(g?'v4_set_desks':'v4_set_group_count',g?{g,n}:{n});if(live())render()}catch(err){toast(api.plain(err))}finally{btn.disabled=false}
  };
  window.TranPhuSeatingRotation.mount(v.querySelector('#rotate'),{state:{...state,ready:true},year:c.year,classCode:cls,layout:counts,students:ws.students,seats:ws.seats,confirmed:ws.is_confirmed,onRefresh:render,onSave:async config=>{await call('v4_save_seating_rotation',{p_config:config,p_expected_revision:state.revision,p_expected_layout_updated_at:state.layout_updated_at});if(live()){toast('Đã lưu luân chuyển.');render()}}});
 });
})();
