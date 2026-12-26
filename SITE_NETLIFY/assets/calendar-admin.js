/* Quản trị · Tuần học: bảng 37 tuần, đổi ngày một tuần thì các tuần sau tự nối tiếp. */
(()=>{
const sb=window.TkbAdminClient,$=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const C=window.SchoolCalendar,dmy=d=>d?d.split('-').reverse().join('/'):'—',DAYS=['CN','T2','T3','T4','T5','T6','T7'],dayName=d=>DAYS[new Date(C.date(d)).getUTCDay()];
const section=document.createElement('section');section.className='admin-card calendar-admin';
section.innerHTML=`<div class="section-row"><div><h2>Tuần học</h2><p class="muted">Bấm <b>Đổi ngày</b> ở một tuần, các tuần sau tự nối tiếp theo thứ tự. Tuần có nghỉ Tết, nghỉ lễ thì đổi ngày tuần học đầu tiên sau kỳ nghỉ.</p></div></div>
<div class="metadata-grid"><label class="field">Năm học<input id="calendarYear" value="2026-2027" pattern="[0-9]{4}-[0-9]{4}" required></label><label class="field">Bắt đầu học kỳ 1<input id="semester1Start" type="date" required></label><label class="field">Học kỳ 2 bắt đầu từ<select id="semester2Week"></select></label><label class="field">Kết thúc năm học<input id="yearEnd" type="date"></label></div>
<div id="calendarFacts" class="calendar-facts"></div>
<div id="calendarBar" class="save-bar" hidden><span>Có thay đổi chưa lưu</span><div class="actions"><button id="undoCalendar" class="secondary-btn" type="button">Hoàn tác</button><button id="saveSchoolCalendar" class="primary-btn" type="button">Lưu tuần học</button></div></div>
<p id="calendarMessage" class="form-message" role="status"></p><div id="calendarPreview" class="week-columns"></div>`;
$('adminWorkspace').append(section);
let starts=null,term2=20,end='',undo=[],saved='',loadedYear=null,loadedRevision=null,editing=0,historyRows=[];
const message=(text,kind='')=>{$('calendarMessage').textContent=text;$('calendarMessage').className='form-message '+kind;};
const payload=()=>({school_year:$('calendarYear').value.trim(),...C.build(starts,term2,end)});
const snap=()=>JSON.stringify([starts,term2,end]);
const dirty=()=>!!starts&&snap()!==saved;
function restore(s){[starts,term2,end]=JSON.parse(s);}
// Mọi thay đổi đi qua đây: sai thì giữ nguyên bảng cũ và nói rõ lý do.
function change(run,note){const before=snap();try{run();if(starts)C.weeks(payload());undo.push(before);editing=0;message(note||'');}catch(error){restore(before);message(error.message,'error');}render();}
function render(){
 $('semester1Start').value=starts?.[1]||'';$('yearEnd').value=end;$('calendarBar').hidden=!dirty();$('undoCalendar').disabled=!undo.length;
 $('semester2Week').disabled=$('yearEnd').disabled=!starts;
 if(!starts){$('semester2Week').innerHTML='<option>Tuần 20</option>';$('calendarFacts').innerHTML='';$('calendarPreview').innerHTML='<p class="empty-note">Chọn ngày bắt đầu học kỳ 1 để tạo bảng tuần.</p>';return;}
 $('semester2Week').innerHTML=starts.slice(2).map((d,i)=>`<option value="${i+2}" ${i+2===term2?'selected':''}>Tuần ${i+2} · ${dmy(d)}</option>`).join('');
 let list;try{list=C.weeks(payload());}catch(error){message(error.message,'error');return;}
 let now=null;try{now=C.current(payload());}catch{}
 const of=t=>list.filter(w=>w.term===t),fact=(label,value,sub)=>`<div><span>${label}</span><b>${value}</b><small>${sub}</small></div>`,term=t=>{const x=of(t);return fact('Học kỳ '+t,x.length+' tuần',dmy(x[0].start)+' – '+dmy(x.at(-1).end));};
 $('calendarFacts').innerHTML=term(1)+term(2)+fact('Hôm nay',now?.week?'Tuần '+now.week:now?.status==='break'?'Đang nghỉ':'Ngoài năm học',dmy(C.today()));
 const row=w=>{const prev=starts[w.week-1],gap=prev?Math.round((C.date(w.start)-C.date(prev))/864e5)-7:0;
  return (gap>0?`<li class="week-gap">Nghỉ ${gap} ngày</li>`:'')+`<li class="week-row${now?.week===w.week?' now':''}" data-week="${w.week}"><b>Tuần ${w.week}</b><span>${now?.week===w.week?'<em>Tuần này</em> ':''}${dayName(w.start)} ${dmy(w.start).slice(0,5)} – ${dmy(w.end).slice(0,5)}<i>${dmy(w.end).slice(5)}</i></span>${editing===w.week?`<form class="week-edit"><label>Ngày bắt đầu tuần ${w.week}<input type="date" id="overrideDate" value="${w.start}" required></label><div class="actions"><button class="primary-btn">Đổi</button><button type="button" class="secondary-btn" data-cancel>Hủy</button></div></form>`:`<button type="button" class="link-btn" data-edit-week="${w.week}" aria-label="Đổi ngày tuần ${w.week}">Đổi ngày</button>`}</li>`;};
 const rest=C.LAST-list.length;
 $('calendarPreview').innerHTML=[1,2].map(t=>`<section><h3>Học kỳ ${t}</h3><ol class="week-list">${of(t).map(row).join('')}</ol>${t===2&&rest?`<p class="muted">${rest} tuần cuối nằm sau ngày kết thúc năm học nên không dùng.</p>`:''}</section>`).join('');
 if(editing)$('overrideDate')?.focus();
}
$('calendarPreview').onclick=e=>{const b=e.target.closest('[data-edit-week]');if(b){editing=+b.dataset.editWeek;render();}else if(e.target.closest('[data-cancel]')){editing=0;render();}};
$('calendarPreview').onsubmit=e=>{e.preventDefault();const w=+e.target.closest('[data-week]').dataset.week,d=$('overrideDate').value,gaps=[];for(let i=w+1;i<=C.LAST;i++)if(C.date(starts[i])-C.date(starts[i-1])>7*864e5)gaps.push(i);
 change(()=>{starts=C.move(starts,w,d);},`Đã đổi tuần ${w}${w<C.LAST?`; tuần ${w+1}–${C.LAST} nối tiếp theo`:''}.${gaps.length?' Kỳ nghỉ trước tuần '+gaps.join(', ')+' đã bỏ, cần đặt lại nếu vẫn nghỉ.':''} ${dayName(d)==='T2'?'':' Lưu ý: ngày này là '+(dayName(d)==='CN'?'Chủ nhật':'thứ '+dayName(d).slice(1))+', mỗi tuần sẽ tính từ thứ đó.'} Kiểm tra bảng rồi bấm Lưu.`);};
$('semester1Start').onchange=e=>{const d=e.target.value;if(!d)return render();if(!starts){starts=C.move([null],1,d);term2=20;end='';editing=0;message('Đã tạo 37 tuần liên tiếp. Kiểm tra rồi bấm Lưu.');return render();}change(()=>{starts=C.move(starts,1,d);},'Đã đổi tuần 1; các tuần sau nối tiếp theo. Kiểm tra bảng rồi bấm Lưu.');};
$('semester2Week').onchange=e=>change(()=>{term2=+e.target.value;},'Học kỳ 2 bắt đầu từ tuần '+e.target.value+'. Bấm Lưu để áp dụng.');
$('yearEnd').onchange=e=>change(()=>{end=e.target.value;},'Đã đổi ngày kết thúc năm học. Bấm Lưu để áp dụng.');
$('undoCalendar').onclick=()=>{if(undo.length)restore(undo.pop());editing=0;message('');render();};
function fill(v){const o=v.week_overrides||{},list=[null];C.weeks({...v,week_overrides:{...o,end:undefined}});for(let w=1;w<=C.LAST;w++)list[w]=w===1?v.semester1_start:o[w]||(w===20?v.semester2_start:C.iso(C.date(list[w-1])+7*864e5));starts=list;term2=list.indexOf(v.semester2_start);end=o.end||'';}
async function load(){const year=$('calendarYear').value.trim();if(!year)return;message('Đang tải…');const{data,error}=await sb.from('tkb_school_calendars').select('*').eq('school_year',year).maybeSingle();
 if(error){message('Chưa đọc được tuần học. Kiểm tra kết nối rồi thử lại.','error');return;}
 loadedYear=year;loadedRevision=data?.updated_at||null;undo=[];editing=0;starts=null;term2=20;end='';
 try{if(data)fill(data);message(data?'':'Năm học này chưa có tuần học.');}catch(e){starts=null;message('Tuần học đã lưu bị sai: '+e.message,'error');}
 saved=starts?snap():'';render();}
$('calendarYear').onchange=load;
const historyBox=document.createElement('details');historyBox.className='fold';historyBox.innerHTML='<summary>Lịch sử thay đổi</summary><div id="calendarHistory"></div>';section.append(historyBox);
historyBox.ontoggle=async()=>{if(!historyBox.open)return;$('calendarHistory').textContent='Đang tải…';try{await window.requireTkbAdmin();const {data,error}=await sb.from('tkb_calendar_history').select('*').eq('school_year',$('calendarYear').value.trim()).order('changed_at',{ascending:false}).limit(30);if(error)throw error;historyRows=data||[];$('calendarHistory').innerHTML=historyRows.map((r,i)=>'<p class="history-row"><span>'+esc(new Date(r.changed_at).toLocaleString('vi-VN'))+'</span><button type="button" class="secondary-btn" data-history="'+i+'">Xem và khôi phục</button></p>').join('')||'<p class="muted">Chưa có lần thay đổi nào.</p>';}catch(e){$('calendarHistory').textContent='Chưa tải được lịch sử.';}};
$('calendarHistory').onclick=e=>{const b=e.target.closest('[data-history]');if(!b)return;const r=historyRows[Number(b.dataset.history)];if(!r||r.school_year!==loadedYear)return;if(!starts)starts=C.move([null],1,r.value.semester1_start);change(()=>fill(r.value),'Đang xem bản cũ. Bấm Lưu để khôi phục, hoặc Hoàn tác.');};
$('saveSchoolCalendar').onclick=async()=>{
 const button=$('saveSchoolCalendar');button.disabled=true;
 try{await window.requireTkbAdmin();const value=payload();if(!/^\d{4}-\d{4}$/.test(value.school_year))throw Error('Năm học dùng dạng 2026-2027.');
 if(loadedYear!==value.school_year)throw Error('Chờ tải xong năm học đã chọn rồi lưu lại.');
 C.weeks(value);
 const query=loadedRevision?sb.from('tkb_school_calendars').update(value).eq('school_year',loadedYear).eq('updated_at',loadedRevision):sb.from('tkb_school_calendars').insert(value);
 const {data,error}=await query.select('updated_at');
 if(error)throw /Week 20 must match|Invalid week: end/.test(error.message||'')?Error('Máy chủ chưa cho đặt học kỳ 2 ở tuần khác 20 hoặc lưu ngày kết thúc năm học. Cần chạy SQL 20 trước, rồi bấm Lưu lại.'):error;
 if(!data.length)throw Error('Tuần học đã được người khác sửa. Tải lại trang trước khi lưu.');
 loadedRevision=data[0].updated_at;saved=snap();undo=[];message('Đã lưu tuần học.','ok');render();
 }catch(e){message(e.message,'error');}finally{button.disabled=false;}
};
addEventListener('beforeunload',e=>{if(dirty())e.preventDefault();});
let calendarAuthUser='';const onSession=session=>{const uid=session?.user?.id||'';if(uid===calendarAuthUser)return;calendarAuthUser=uid;if(uid)setTimeout(load,0);};(window.TkbAuth?.subscribe||((callback)=>sb.auth.onAuthStateChange(callback)))((_event,session)=>onSession(session));sb.auth.getSession().then(({data,error})=>{if(!error)onSession(data.session);});render();
})();
