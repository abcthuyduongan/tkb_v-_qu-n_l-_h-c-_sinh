/* Bản 7 — Lớp: số liệu tuần bấm được, em cần quan tâm, lối tắt. Quản trị dùng làm mục Toàn trường. */
(()=>{'use strict';
 const {esc,setTop,sheet}=window.V7,api=window.V7Api;
 let chosen='';
 const full=page=>'/giao-vien/?page='+page;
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
  view.innerHTML=pick+'<div class="skel"></div><div class="skel"></div>';
  view.onchange=e=>{if(e.target.id==='pickClass'){chosen=e.target.value.split(' ·')[0];window.V7.render();}};
  const today=api.today(),monday=api.weekStart(today);
  let students=[],report=[],daily=null,alerts=[],problem='';
  try{
   [students,report,daily,alerts]=await Promise.all([
    api.client().from('v4_students').select('id,full_name,student_code,active').eq('school_year',c.year).eq('class_code',chosen).order('full_name').then(r=>{if(r.error)throw r.error;return r.data;}),
    api.client().rpc('v4_attendance_report',{y:c.year,c:chosen,d1:monday,d2:today}).then(r=>{if(r.error)throw r.error;return r.data||[];}),
    api.client().rpc('v4_daily_learning',{y:c.year,c:chosen}).then(r=>r.error?null:r.data),
    api.openAlerts(c,chosen).catch(()=>[])]);
  }catch(error){problem=api.plain(error);}
  if(!isCurrent())return;
  const name=id=>students.find(s=>s.id===id)?.full_name||'Học sinh';
  const sum=k=>report.reduce((t,r)=>t+Number(r[k]||0),0);
  const day=daily?.students||[];
  const tiles=[['absent','Lượt vắng','tuần này',sum('absent')],['late','Đi muộn','tuần này',sum('late')],['positive','Ghi nhận tốt','hôm nay',day.reduce((t,r)=>t+Number(r.positive||0),0)],['concern','Cần lưu ý','hôm nay',day.reduce((t,r)=>t+Number(r.concern||0),0)]];
  const week=`<section class="card"><h2>Tuần này <span class="count">(${api.dm(monday)}–${api.dm(today)})</span></h2><div class="tiles">${tiles.map(([k,l,s,n])=>`<button type="button" class="tile" data-num="${k}" data-title="${l} ${s}"><span class="big" style="margin:0">${n}</span>${l}<small>${s}</small></button>`).join('')}</div></section>`;
  const care=`<section class="card"><h2>Cần quan tâm <span class="count">(${alerts.length})</span></h2>${alerts.length?`<ul class="list">${alerts.slice(0,20).map(a=>`<li><span class="main"><b>${esc(name(a.student_id))}</b><small>${esc(a.behavior_code)} · ${esc(api.dm(String(a.observed_at).slice(0,10)))}</small></span><span class="tag ${a.category==='health'?'bad':'warn'}">${a.category==='health'?'Sức khỏe':'Bất thường'}</span></li>`).join('')}</ul>`:'<p class="empty-state">Không có em nào cần quan tâm.</p>'}</section>`;
  const q=encodeURIComponent(chosen),links=isHome?[['Xếp chỗ ngồi','Chuyển, đổi chỗ, chốt sơ đồ','#/xep-cho?c='+q],['Báo cáo / xuất tệp','Tuần, tháng, học kỳ; Excel','#/bao-cao?c='+q],['Danh sách học sinh','Thêm, sửa, nhập Excel (bản đầy đủ)',full('homeroom')],['Nhật ký hỗ trợ','Theo dõi em cần quan tâm (bản đầy đủ)',full('homeroom')]]:[['Báo cáo lớp','Tuần, tháng, học kỳ','#/bao-cao?c='+q]];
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
 }});
})();
