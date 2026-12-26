(()=>{
 const page=new URLSearchParams(location.search);
 const focus=page.get('focus');
 let done=false;
 function ready(){
  if(!document.getElementById('loginView')?.hidden&&document.getElementById('sessionGate')?.hidden&&!document.getElementById('loginView')?.hasAttribute('hidden')){location.replace('/#/dang-nhap');return}
  if(done||document.body.dataset.page!=='admin')return;
  const group={accounts:'accounts',times:'settings',feedback:'settings',permissions:'timetable'}[focus];
  if(!group)return;
  const tab=document.querySelector('[data-admin-group="'+group+'"]');
  const target=document.querySelector(({accounts:'#openTeacherAccounts',times:'[data-admin-panel="adminTimesPanel"]',feedback:'[data-admin-panel="adminFeedbackPanel"]',permissions:'[data-admin-panel="adminSyncPanel"]'})[focus]);
  if(!tab||!target)return;
  done=true;tab.click();requestAnimationFrame(()=>target.click());
 }
 const observer=new MutationObserver(ready);observer.observe(document.body,{attributes:true,attributeFilter:['data-page','hidden'],childList:true,subtree:true});ready();
 document.addEventListener('click',e=>{
  const link=e.target.closest('[data-page],[data-goto]');if(!link||e.defaultPrevented)return;
  const name=link.dataset.page||link.dataset.goto;
  const to={overview:'hom-nay',timetable:'tkb',homeroom:'lop',students:'lop'}[name];
  if(to){e.preventDefault();e.stopImmediatePropagation();location.assign('/#/'+to)}
 },true);
})();