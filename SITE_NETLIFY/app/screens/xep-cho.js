/* Bản 7 — Xếp chỗ (GVCN/quản trị): chạm 1 em rồi chạm chỗ trống để chuyển, chạm em khác để đổi chỗ.
   Mỗi thao tác là một giao dịch nguyên tử có kiểm phiên bản (v4_apply_seating_change, module40). */
(()=>{'use strict';
 const {esc,setTop,toast,sheet}=window.V7,api=window.V7Api;
 const perPage=()=>innerWidth>=1024?5:innerWidth>=600?3:2;
 window.V7.register('xep-cho',{full:true,tab:'lop',async render(view,params,c,{isCurrent}){
  const cls=params.c||'';
  setTop({title:'Xếp chỗ · Lớp '+cls,sub:'Chạm 1 em, rồi chạm chỗ mới',back:()=>window.V7.go('lop',{c:cls})});
  view.innerHTML='<div class="skel"></div><div class="skel"></div>';
  let ws;
  try{ws=await api.seating(c,cls);}catch(error){if(isCurrent())view.innerHTML='<div class="card empty-state"><p>'+esc(/quyền/i.test(error.message||'')?'Mục này dành cho GVCN lớp '+cls+' hoặc quản trị.':api.plain(error))+'</p><a class="btn" href="#/lop">Về Lớp</a></div>';return;}
  if(!isCurrent())return;
  let selected=null,busy=false,lastAction=null,page=0;
  const homeroom=api.homeroom(c).includes(cls);
  const name=id=>ws.students.find(s=>s.id===id)?.full_name||'';
  const cellOf=id=>ws.seats.find(s=>s.student_id===id)||null;
  const at=(g,d,k)=>ws.seats.find(s=>s.group_no===g&&s.desk_no===d&&s.seat_no===k)||null;
  const short=id=>{const n=name(id).trim().split(/\s+/);return n.length>1?n[n.length-2].charAt(0)+'. '+n[n.length-1]:n[0];};
  function cellHtml(g,d,k){
   const seat=at(g,d,k),id=seat?.student_id;
   if(!id)return `<button type="button" class="seat empty" data-cell="${g}|${d}|${k}" aria-label="Chỗ trống tổ ${g} bàn ${d}"><small>${selected?'Đặt vào đây':'Trống'}</small></button>`;
   return `<button type="button" class="seat${selected===id?' excused':''}" data-cell="${g}|${d}|${k}" data-id="${id}" aria-pressed="${selected===id}" aria-label="${esc(name(id))}, tổ ${g} bàn ${d}"><b>${esc(short(id))}</b><small>B${d}</small></button>`;
  }
  function paint(){
   const counts=Array.isArray(ws.desk_counts)?ws.desk_counts:[],n=perPage(),pages=Math.max(1,Math.ceil(counts.length/n));if(page>=pages)page=0;
   const groups=[];
   for(let g=page*n+1;g<=Math.min(counts.length,page*n+n);g++){const rows=[];for(let d=+counts[g-1];d>=1;d--)rows.push('<div class="desk">'+cellHtml(g,d,1)+cellHtml(g,d,2)+'</div>');groups.push('<div class="group"><h3>Tổ '+g+'</h3><div class="desks">'+rows.join('')+'</div></div>');}
   const seated=new Set(ws.seats.map(s=>s.student_id)),loose=ws.students.filter(s=>s.active!==false&&!seated.has(s.id));
   const pager=pages>1?'<div class="pager" role="group" aria-label="Chọn tổ">'+Array.from({length:pages},(_,i)=>{const a=i*n+1,b=Math.min(counts.length,a+n-1);return `<button type="button" data-page="${i}" aria-pressed="${i===page}">Tổ ${a===b?a:a+'–'+b}</button>`;}).join('')+'</div>':'';
   view.innerHTML=`<p class="note">${ws.is_confirmed?'<span class="tag now">Đã chốt</span> ':'<span class="tag warn">Chưa chốt</span> '}${selected?'Đang chọn <b>'+esc(name(selected))+'</b>: chạm chỗ trống để chuyển, chạm em khác để đổi chỗ.':'Chạm tên một em để bắt đầu.'}</p>`+pager+
    `<div class="groups" style="grid-template-columns:repeat(${groups.length},1fr)">${groups.join('')}</div><p class="teacher-desk">Bàn giáo viên</p>`+
    (loose.length?`<section class="card"><h2>Chưa có chỗ <span class="count">(${loose.length})</span></h2><div class="chips">${loose.map(s=>`<button type="button" class="chip" data-loose="${s.id}" aria-pressed="${selected===s.id}">${esc(s.full_name)}</button>`).join('')}</div></section>`:'')+
    `<p class="note">Đổi số tổ, số bàn hoặc luân chuyển hằng tuần: <a href="/giao-vien/?page=homeroom">mở bản đầy đủ</a>.</p>`+
    `<div class="dock"><div class="dock-in" style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button type="button" id="undo" class="btn" ${lastAction&&!busy?'':'disabled'}>Hoàn tác</button><button type="button" id="lock" class="btn primary" ${homeroom&&!busy?'':'disabled'} title="${homeroom?'':'Chỉ GVCN chốt sơ đồ'}">${ws.is_confirmed?'Chốt lại sơ đồ':'Chốt sơ đồ'}</button></div></div>`;
  }
  async function apply(changes,undoOf=null){
   busy=true;paint();
   try{const result=await api.applySeating(c,cls,ws.revision,changes,undoOf);ws=result;lastAction=undoOf?null:(result.undoable?result.action_id:null);selected=null;toast(undoOf?'Đã hoàn tác.':'Đã lưu chỗ ngồi.');}
   catch(error){toast(api.plain(error),5000);try{ws=await api.seating(c,cls);}catch{}selected=null;lastAction=null;}
   busy=false;if(isCurrent())paint();
  }
  view.onclick=async e=>{
   const b=e.target.closest('button');if(!b||b.disabled||busy)return;
   if(b.dataset.page){page=+b.dataset.page;return paint();}
   if(b.dataset.loose){selected=selected===b.dataset.loose?null:b.dataset.loose;return paint();}
   if(b.id==='undo'&&lastAction)return apply(null,lastAction);
   if(b.id==='lock'){if(await sheet({title:'Chốt sơ đồ lớp '+cls+'?',body:'<p>Sơ đồ đã chốt được dùng khi giáo viên vào tiết điểm danh.</p>',actions:[{label:'Chốt sơ đồ',value:'ok',kind:'primary'}]})!=='ok')return;busy=true;paint();try{await api.confirmLayout(c,cls);ws=await api.seating(c,cls);toast('Đã chốt sơ đồ.');}catch(error){toast(api.plain(error),5000);}busy=false;return paint();}
   if(b.dataset.cell){
    const [g,d,k]=b.dataset.cell.split('|').map(Number),occupant=b.dataset.id||null;
    if(!selected){if(occupant){selected=occupant;paint();}return;}
    if(occupant===selected){selected=null;return paint();}
    const from=cellOf(selected),target={group_no:g,desk_no:d,seat_no:k};
    if(occupant&&!from)return toast('Em này chưa có chỗ: chọn một chỗ trống.',4000);
    const changes=[{...target,student_id:selected}];
    if(from)changes.unshift({group_no:from.group_no,desk_no:from.desk_no,seat_no:from.seat_no,student_id:occupant});
    return apply(changes);
   }
  };
  paint();
 }});
})();
