/* Bản 7 — Báo cáo lớp: tự tải khi mở; Tuần (mặc định) · Tháng · Học kỳ; nút Xuất. */
(()=>{'use strict';
 const {esc,setTop,sheet,toast}=window.V7,api=window.V7Api;
 let period='week';
 function range(cal,today){
  if(period==='week')return [api.weekStart(today),today];
  if(period==='month')return [today.slice(0,8)+'01',today];
  const s1=cal?.semester1_start||(Number(today.slice(5,7))>=8?today.slice(0,4):String(+today.slice(0,4)-1))+'-09-05',s2=cal?.semester2_start;
  return [s2&&today>=s2?s2:s1,today];
 }
 function loadXlsx(){return window.XLSX?Promise.resolve():new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/vendor/xlsx.js';s.onload=resolve;s.onerror=()=>reject(Error('Chưa tải được công cụ Excel.'));document.head.append(s);});}
 window.V7.register('bao-cao',{tab:'lop',async render(view,params,c,{isCurrent}){
  const cls=params.c||api.homeroom(c)[0]||api.myClasses(c)[0]||'';
  setTop({title:'Báo cáo lớp '+cls,back:()=>window.V7.go('lop',{c:cls}),right:'<button type="button" id="export" class="btn small">Xuất ▾</button>'});
  if(!cls){view.innerHTML='<div class="card empty-state">Chưa có lớp để báo cáo.</div>';return;}
  const today=api.today();
  view.innerHTML='<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  let cal=null,students=[],report=[],obs=[],problem='',d1,d2;
  async function load(){
   [d1,d2]=range(cal,today);
   try{
    [students,report,obs]=await Promise.all([
     api.client().from('v4_students').select('id,student_code,full_name,active').eq('school_year',c.year).eq('class_code',cls).order('full_name').then(r=>{if(r.error)throw r.error;return r.data;}),
     api.attendanceReport(c,cls,d1,d2),api.observationsRange(c,cls,d1,d2)]);problem='';
   }catch(error){problem=api.plain(error);}
  }
  cal=await api.calendar(c);await load();if(!isCurrent())return;
  const name=id=>students.find(s=>s.id===id)?.full_name||'Học sinh';
  function paint(){
   const sum=k=>report.reduce((t,r)=>t+Number(r[k]||0),0),confirmed=sum('confirmed'),present=sum('present');
   const rate=confirmed?Math.round(present*1000/confirmed)/10:null;
   const byStudent=(cat)=>{const m=new Map();for(const o of obs)if(o.category===cat){const x=m.get(o.student_id)||{n:0,codes:new Map()};x.n++;x.codes.set(o.behavior_code,(x.codes.get(o.behavior_code)||0)+1);m.set(o.student_id,x);}return [...m.entries()].sort((a,b)=>b[1].n-a[1].n);};
   const top=(cat,label,tag)=>{const list=byStudent(cat);return `<h3 class="small muted" style="margin:10px 0 4px">${label} (${list.reduce((t,[,x])=>t+x.n,0)} lượt)</h3>`+(list.length?`<ul class="list">${list.slice(0,6).map(([id,x])=>`<li><button type="button" class="row-btn" data-student="${id}"><span class="main"><b>${esc(name(id))}</b><small>${esc([...x.codes.entries()].map(([k,n])=>k+(n>1?' ×'+n:'')).join(', '))}</small></span><span class="tag ${tag}">${x.n}</span></button></li>`).join('')}</ul>`:'<p class="note">Không có.</p>');};
   const absent=report.filter(r=>+r.absent||+r.late||+r.excused).sort((a,b)=>(+b.absent)-(+a.absent)||(+b.late)-(+a.late));
   view.innerHTML=`<div class="seg" role="group" aria-label="Kỳ báo cáo">${[['week','Tuần'],['month','Tháng'],['semester','Học kỳ']].map(([k,l])=>`<button type="button" data-period="${k}" aria-pressed="${period===k}">${l}</button>`).join('')}</div>
   <p class="note">Từ ${api.dmy(d1)} đến ${api.dmy(d2)}</p>${problem?`<div class="card note" role="status">${esc(problem)}</div>`:''}
   <section class="card"><h2>Chuyên cần</h2><p class="big" style="margin:0">${rate===null?'Chưa có tiết điểm danh':rate+'% có mặt'}</p>
   ${rate===null?'':`<div style="height:10px;border-radius:6px;background:var(--absent-bg);overflow:hidden;margin:8px 0"><div style="height:100%;width:${rate}%;background:var(--good)"></div></div>`}
   <div class="counts"><span class="absent">Vắng ${sum('absent')}</span><span class="late">Muộn ${sum('late')}</span><span class="excused">Có phép ${sum('excused')}</span><span>${confirmed} lượt điểm danh</span></div>
   ${absent.length?`<ul class="list">${absent.slice(0,15).map(r=>`<li><button type="button" class="row-btn" data-student="${r.student_id}"><span class="main"><b>${esc(name(r.student_id))}</b><small>Vắng ${+r.absent} · Muộn ${+r.late} · Có phép ${+r.excused}</small></span></button></li>`).join('')}</ul>`:'<p class="note">Không em nào vắng hoặc muộn.</p>'}</section>
   <section class="card"><h2>Nổi bật</h2>${top('positive','Ghi nhận tốt','now')}${top('concern','Cần nhắc','warn')}<p class="note">Ghi nhận chỉ để theo dõi, không phải điểm hay xếp loại.</p></section>`;
  }
  view.onclick=async e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.period){period=b.dataset.period;view.insertAdjacentHTML('afterbegin','<div class="skel"></div>');await load();if(isCurrent())paint();return;}
   if(b.dataset.student){const id=b.dataset.student,r=report.find(x=>x.student_id===id),list=obs.filter(o=>o.student_id===id);
    await sheet({title:name(id),body:`<p class="muted">${api.dmy(d1)} – ${api.dmy(d2)}</p>${r?`<p>Có mặt ${+r.present} · Vắng ${+r.absent} · Muộn ${+r.late} · Có phép ${+r.excused} (trên ${+r.confirmed} lượt điểm danh)</p>`:''}${list.length?'<ul class="list">'+list.map(o=>`<li><span class="main"><b>${esc(o.behavior_code)}</b><small>${esc(api.dm(String(o.observed_at).slice(0,10)))}</small></span></li>`).join('')+'</ul>':'<p class="note">Không có ghi nhận.</p>'}`});}
  };
  document.getElementById('export').onclick=async()=>{
   const choice=await sheet({title:'Xuất báo cáo lớp '+cls,body:'<p class="note">Kỳ: '+api.dmy(d1)+' – '+api.dmy(d2)+'</p>',actions:[{label:'Excel chuyên cần',value:'xlsx',kind:'primary'},{label:'Word, In/PDF, tin cho phụ huynh',href:'/giao-vien/?page=progress'}]});
   if(choice!=='xlsx')return;
   try{
    await loadXlsx();
    const rows=[['STT','Mã HS','Họ và tên','Lượt điểm danh','Có mặt','Vắng','Muộn','Có phép','Ghi nhận tốt','Cần nhắc']];
    students.filter(s=>s.active!==false).forEach((s,i)=>{const r=report.find(x=>x.student_id===s.id)||{};rows.push([i+1,s.student_code,s.full_name,+r.confirmed||0,+r.present||0,+r.absent||0,+r.late||0,+r.excused||0,obs.filter(o=>o.student_id===s.id&&o.category==='positive').length,obs.filter(o=>o.student_id===s.id&&o.category==='concern').length]);});
    const wb=window.XLSX.utils.book_new(),ws=window.XLSX.utils.aoa_to_sheet([['Báo cáo lớp '+cls+' · '+api.dmy(d1)+' – '+api.dmy(d2)],[],...rows]);
    ws['!cols']=[{wch:5},{wch:10},{wch:28},{wch:14},{wch:9},{wch:7},{wch:7},{wch:9},{wch:12},{wch:10}];
    window.XLSX.utils.book_append_sheet(wb,ws,'Chuyen can');
    window.XLSX.writeFile(wb,'Bao_cao_'+cls+'_'+d1+'_'+d2+'.xlsx');toast('Đã tạo tệp Excel.');
   }catch(error){toast(api.plain(error),5000);}
  };
  paint();
 }});
})();
