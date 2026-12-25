/* Bản 7 — Báo cáo lớp: tự tải khi mở; Tuần (mặc định) · Tháng · Học kỳ; nút Xuất. */
(()=>{'use strict';
 const {esc,setTop,sheet,toast}=window.V7,api=window.V7Api;
 let period='week',back=0; // back: lùi mấy tuần hoặc mấy tháng so với hiện tại
 function range(cal,today){
  if(period==='week'){const d=api.addDays(api.weekStart(today),-7*back);return [d,back?api.addDays(d,6):today];}
  if(period==='month'){const m=n=>{const d=new Date(Date.UTC(+today.slice(0,4),+today.slice(5,7)-1-back+n,1));return d.toISOString().slice(0,10);};return [m(0),back?api.addDays(m(1),-1):today];}
  const s1=cal?.semester1_start||(Number(today.slice(5,7))>=8?today.slice(0,4):String(+today.slice(0,4)-1))+'-09-05',s2=cal?.semester2_start;
  return [s2&&today>=s2?s2:s1,today];
 }
 const loadXlsx=()=>window.V7.excel();
 window.V7.register('bao-cao',{tab:'lop',async render(view,params,c,{isCurrent}){
  const cls=params.c||api.homeroom(c)[0]||api.myClasses(c)[0]||'';
  setTop({title:'Báo cáo lớp '+cls,back:()=>window.V7.go('lop',{c:cls}),right:'<button type="button" id="export" class="btn small">Xuất ▾</button>'});
  if(!cls){view.innerHTML='<div class="card empty-state">Chưa có lớp để báo cáo.</div>';return;}
  if(params.period==='week')period='week';back=0;const today=api.today();
  view.innerHTML='<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  let cal=null,students=[],report=[],obs=[],lessons=[],problem='',d1,d2;
  async function load(){
   [d1,d2]=range(cal,today);
   try{
    [students,report,obs,lessons]=await Promise.all([
     api.client().from('v4_students').select('id,student_code,full_name,active').eq('school_year',c.year).eq('class_code',cls).order('full_name').then(r=>{if(r.error)throw r.error;return r.data;}),
     api.attendanceReport(c,cls,d1,d2),api.observationsRange(c,cls,d1,d2),api.completion(c,cls,d1,d2)]);problem='';
   }catch(error){students=[];report=[];obs=[];lessons=[];problem=api.plain(error);}
  }
  cal=await api.calendar(c);await load();if(!isCurrent())return;
  const name=id=>students.find(s=>s.id===id)?.full_name||'Học sinh';
  function paint(){
   const sum=k=>report.reduce((t,r)=>t+Number(r[k]||0),0),
    // Tỉ lệ chỉ tính tiết đã bấm Xong: tiết mới ghi vài em vắng mà tính vào sẽ ra 0%.
    closed=lessons.filter(api.finished),open=lessons.filter(l=>!api.finished(l)&&+l.confirmed>0).length,confirmed=closed.reduce((t,l)=>t+Number(l.confirmed),0),present=closed.reduce((t,l)=>t+Number(l.confirmed)-Number(l.absent)-Number(l.late)-Number(l.excused),0);
   const rate=confirmed?Math.round(present*1000/confirmed)/10:null;
   const byStudent=(cat)=>{const m=new Map();for(const o of obs)if(o.category===cat){const x=m.get(o.student_id)||{n:0,codes:new Map()};x.n++;x.codes.set(o.behavior_code,(x.codes.get(o.behavior_code)||0)+1);m.set(o.student_id,x);}return [...m.entries()].sort((a,b)=>b[1].n-a[1].n);};
   const top=(cat,label,tag)=>{const list=byStudent(cat);return `<h3 class="small muted" style="margin:10px 0 4px">${label} (${list.reduce((t,[,x])=>t+x.n,0)} lượt)</h3>`+(list.length?`<ul class="list">${list.map(([id,x])=>`<li><button type="button" class="row-btn" data-student="${id}"><span class="main"><b>${esc(name(id))}</b><small>${esc([...x.codes.entries()].map(([k,n])=>k+(n>1?' ×'+n:'')).join(', '))}</small></span><span class="tag ${tag}">${x.n}</span></button></li>`).join('')}</ul>`:'<p class="note">Không có.</p>');};
   const absent=report.filter(r=>+r.absent||+r.late||+r.excused).sort((a,b)=>(+b.absent)-(+a.absent)||(+b.late)-(+a.late));
   view.innerHTML=`<div class="seg" role="group" aria-label="Kỳ báo cáo">${[['week','Tuần'],['month','Tháng'],['semester','Học kỳ']].map(([k,l])=>`<button type="button" data-period="${k}" aria-pressed="${period===k}">${l}</button>`).join('')}</div>
   ${period==='semester'?'':`<div class="seg" role="group" aria-label="Chọn kỳ"><button type="button" data-move="-1">‹ ${period==='week'?'Tuần':'Tháng'} trước</button><button type="button" data-move="1" ${back?'':'disabled'}>${period==='week'?'Tuần':'Tháng'} sau ›</button></div>`}
   <p class="note">Từ ${api.dmy(d1)} đến ${api.dmy(d2)}</p>${problem?`<div class="card note" role="status">${esc(problem)}</div>`:''}
   <section class="card"><h2>Chuyên cần</h2><p class="big" style="margin:0">${rate===null?'Chưa có tiết điểm danh xong':rate+'% có mặt'}</p>
   ${rate===null?'':`<div style="height:10px;border-radius:6px;background:var(--absent-bg);overflow:hidden;margin:8px 0"><div style="height:100%;width:${rate}%;background:var(--good)"></div></div>`}
   <div class="counts"><span class="absent">Vắng ${sum('absent')}</span><span class="late">Muộn ${sum('late')}</span><span class="excused">Có phép ${sum('excused')}</span><span>${confirmed} lượt điểm danh</span></div>${open?`<p class="note">Còn ${open} tiết chưa bấm Xong, chưa tính vào tỉ lệ.</p>`:''}
   ${absent.length?`<ul class="list">${absent.map(r=>`<li><button type="button" class="row-btn" data-student="${r.student_id}"><span class="main"><b>${esc(name(r.student_id))}</b><small>Vắng ${+r.absent} · Muộn ${+r.late} · Có phép ${+r.excused}</small></span></button></li>`).join('')}</ul>`:'<p class="note">Không em nào vắng hoặc muộn.</p>'}</section>
   <section class="card"><h2>Nổi bật</h2>${top('positive','Ghi nhận tốt','now')}${top('concern','Cần nhắc','warn')}<p class="note">Ghi nhận chỉ để theo dõi, không phải điểm hay xếp loại.</p></section>`;
  }
  view.onclick=async e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.period||b.dataset.move){if(view.getAttribute('aria-busy')==='true')return;view.setAttribute('aria-busy','true');document.getElementById('export').disabled=true;if(b.dataset.period){period=b.dataset.period;back=0;}else back=Math.max(0,back-Number(b.dataset.move));view.insertAdjacentHTML('afterbegin','<div class="skel"></div>');await load();view.removeAttribute('aria-busy');if(isCurrent()){document.getElementById('export').disabled=false;paint()}return;}
   if(b.dataset.student){const id=b.dataset.student,r=report.find(x=>x.student_id===id),list=obs.filter(o=>o.student_id===id);
    await sheet({title:name(id),body:`<p class="muted">${api.dmy(d1)} – ${api.dmy(d2)}</p>${r?`<p>Có mặt ${+r.present} · Vắng ${+r.absent} · Muộn ${+r.late} · Có phép ${+r.excused} (trên ${+r.confirmed} lượt điểm danh)</p>`:''}${list.length?'<ul class="list">'+list.map(o=>`<li><span class="main"><b>${esc(o.behavior_code)}</b><small>${esc(api.dm(String(o.observed_at).slice(0,10)))}</small></span></li>`).join('')+'</ul>':'<p class="note">Không có ghi nhận.</p>'}`});}
  };
  document.getElementById('export').onclick=async()=>{
   if(problem)return toast("Tải lại báo cáo trước khi xuất.");const choice=await sheet({title:'Xuất báo cáo lớp '+cls,body:'<p class="note">Kỳ: '+api.dmy(d1)+' – '+api.dmy(d2)+'</p>',actions:[{label:'Excel chuyên cần',value:'xlsx',kind:'primary'},{label:'Word (.docx)',value:'word'},{label:'In hoặc lưu PDF',value:'print'},...((c.admin||api.homeroom(c).includes(cls))?[{label:'Soạn tin cho phụ huynh',value:'parent'}]:[])]});
      if(!choice||!isCurrent())return;
   const active=students.filter(s=>s.active!==false);
   const details=s=>{
    const r=report.find(x=>x.student_id===s.id)||{};
    return (+r.confirmed?'Có mặt '+(+r.present||0)+' lượt, vắng '+(+r.absent||0)+', muộn '+(+r.late||0)+', có phép '+(+r.excused||0)+'.':'Chưa có lượt điểm danh.')+' Ghi nhận tốt: '+obs.filter(o=>o.student_id===s.id&&o.category==='positive').length+'. Cần nhắc: '+obs.filter(o=>o.student_id===s.id&&o.category==='concern').length+'.';
   };
   const dates=api.dmy(d1)+' – '+api.dmy(d2);
   if(choice==='parent'){
    const ask=sheet({title:'Chọn học sinh',body:'<label class="field">Lớp '+esc(cls)+'<select id="child">'+active.map((s,i)=>'<option value="'+i+'">'+esc(s.full_name)+' · '+esc(s.student_code)+'</option>').join('')+'</select></label>',actions:[{label:'Soạn tin',value:true,disabled:!active.length}]});
    const select=document.getElementById('child');if(!await ask||!isCurrent())return;
    const s=active[+select.value],msg='Kính gửi phụ huynh em '+s.full_name+' (lớp '+cls+'), nhà trường xin gửi thông tin từ '+dates+'. '+details(s)+' Xin cảm ơn gia đình đã phối hợp.';
    const answer=sheet({title:'Tin nhắn cho phụ huynh',body:'<label class="field">Kiểm tra trước khi sao chép<textarea rows="8" id="parentText">'+esc(msg)+'</textarea></label><p class="note">Tin nhắn chưa được gửi.</p>',actions:[{label:'Sao chép',value:true}]});
    const box=document.getElementById('parentText');if(await answer&&isCurrent())try{await navigator.clipboard.writeText(box.value);toast('Đã sao chép.')}catch{await sheet({title:'Chọn và sao chép nội dung',body:'<textarea class="field" rows="9" readonly>'+esc(box.value)+'</textarea>'})}
    return;
   }
   if(choice==='print'||choice==='word'){
    const lines=['Báo cáo lớp '+cls,dates,...active.map((s,i)=>(i+1)+'. '+s.full_name+' ('+s.student_code+') — '+details(s))];
    if(choice==='print'){
     const doc=document.createElement('article');doc.id='printReport';doc.innerHTML=lines.map((x,i)=>i?'<p>'+esc(x)+'</p>':'<h1>'+esc(x)+'</h1>').join('');document.body.append(doc);
     try{window.print()}finally{doc.remove()}return;
    }
    try{
     await loadXlsx();const cf=XLSX.CFB,zip=cf.utils.cfb_new(),add=(name,xml)=>cf.utils.cfb_add(zip,name,new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+xml));
     add('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
     add('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
     add('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+lines.map((x,i)=>'<w:p><w:pPr><w:keepLines/><w:spacing w:after="180"/></w:pPr><w:r><w:rPr>'+(i===0?'<w:b/><w:color w:val="0B57C4"/><w:sz w:val="32"/>':'<w:sz w:val="23"/>')+'</w:rPr><w:t>'+esc(x)+'</w:t></w:r></w:p>').join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>');
     const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([cf.write(zip,{fileType:'zip',type:'array'})],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}));a.download='Bao_cao_'+cls+'_'+d2+'.docx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    }catch(error){toast(api.plain(error),5000)}return;
   }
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
