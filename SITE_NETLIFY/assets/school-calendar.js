/* Lịch tuần học dùng chung cho TKB, PPCT và báo cáo.
   week_overrides: {"<tuần>": "ngày bắt đầu", "end": "ngày kết thúc năm học"}. Tuần không ghi thì nối tiếp tuần trước 7 ngày.
   Học kỳ 2 bắt đầu ở tuần có ngày bắt đầu trùng semester2_start. Cấu hình cũ không ghi tuần 20 thì tuần 20 là semester2_start. */
(function(root){
  const DAY=86400000,LAST=37;
  function date(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))throw Error('Ngày không hợp lệ: '+s);const n=Date.parse(s+'T00:00:00Z');if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==s)throw Error('Ngày không hợp lệ: '+s);return n;}
  const iso=n=>new Date(n).toISOString().slice(0,10);
  function today(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-');}
  function weeks(c){
    const a=date(c.semester1_start),b=date(c.semester2_start),o=c.week_overrides||{};
    if(Array.isArray(o)||typeof o!=='object'||Object.keys(o).some(k=>k!=='end'&&!/^([1-9]|[12]\d|3[0-7])$/.test(k)))throw Error('Mốc điều chỉnh chỉ nhận tuần 1–37.');
    if(o[1]&&date(o[1])!==a)throw Error('Tuần 1 phải trùng ngày bắt đầu học kỳ 1.');
    const end=o.end?date(o.end):Infinity,out=[];
    for(let w=1;w<=LAST;w++){const start=w===1?a:o[w]?date(o[w]):w===20?b:date(out[w-2].start)+7*DAY;
      if(w>1&&start<date(out[w-2].start)+7*DAY)throw Error('Tuần '+w+' chồng hoặc đứng trước tuần '+(w-1)+'.');
      out.push({week:w,term:start>=b?2:1,start:iso(start),end:iso(Math.min(start+6*DAY,end))});
    }
    if(!out.some(w=>w.start===iso(b)))throw Error('Ngày bắt đầu học kỳ 2 phải trùng ngày bắt đầu của một tuần.');
    const list=out.filter(w=>date(w.start)<=end);
    if(!list.some(w=>w.term===2))throw Error('Ngày kết thúc năm học phải sau ngày bắt đầu học kỳ 2.');
    return list;
  }
  // Dựng cấu hình để lưu từ ngày bắt đầu của 37 tuần, tuần đầu của học kỳ 2 và ngày kết thúc năm học.
  function build(starts,term2,end){
    const o={};
    for(let w=2;w<=LAST;w++){if(w===20){if(term2!==20)o[20]=starts[20];}else if(date(starts[w])!==date(starts[w-1])+7*DAY)o[w]=starts[w];}
    if(end)o.end=end;
    return {semester1_start:starts[1],semester2_start:starts[term2],week_overrides:o};
  }
  // Đổi ngày bắt đầu một tuần: các tuần sau nối tiếp theo thứ tự, cách nhau 7 ngày.
  function move(starts,week,day){
    const n=date(day),next=[...starts];
    if(week>1&&n<date(starts[week-1])+7*DAY)throw Error('Tuần '+week+' phải bắt đầu từ '+iso(date(starts[week-1])+7*DAY).split('-').reverse().join('/')+' trở đi, sau khi hết tuần '+(week-1)+'.');
    for(let w=week;w<=LAST;w++)next[w]=iso(n+(w-week)*7*DAY);
    return next;
  }
  function current(c,day=today()){const list=weeks(c),n=date(day),hit=list.find(w=>n>=date(w.start)&&n<=date(w.end));if(hit)return {...hit,status:'teaching'};return {week:null,status:n<date(list[0].start)?'before':n>date(list.at(-1).end)?'after':'break'};}
  // Tuần có thể bắt đầu từ thứ bất kỳ: khoảng cách từ ngày đầu tuần tới "Thứ" (2–7, 8 là Chủ nhật).
  const offset=(start,thu)=>((Number(thu)-1)-new Date(date(start)).getUTCDay()+7)%7;
  const dayOf=(start,thu)=>iso(date(start)+offset(start,thu)*DAY);
  function starts(c){const list=weeks(c);return week=>list[week-1]?.start;}
  function version(list,day=today(),year){return list.filter(v=>v.effective_date&&v.effective_date<=day&&(!year||v.school_year.replace(/\D/g,'')===year.replace(/\D/g,''))).sort((a,b)=>b.effective_date.localeCompare(a.effective_date)||(Number(b.version_no)||0)-(Number(a.version_no)||0))[0]||null;}
  const api={date,iso,today,weeks,build,move,current,version,offset,dayOf,starts,LAST};if(typeof module!=='undefined')module.exports=api;else root.SchoolCalendar=api;
})(typeof window==='undefined'?globalThis:window);
