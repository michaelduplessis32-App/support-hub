const {JSDOM}=require(require('child_process').execSync('npm root -g').toString().trim()+'/jsdom');
const html=require('fs').readFileSync('/home/claude/support-hub/index.html','utf8');
let consultantUpdatedAt=null;
const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',beforeParse(w){ if (!w.__locked) require(require("path").join(__dirname, "../_unlock.js"))(w, html);
 w.localStorage.setItem('sh.staff',JSON.stringify([{id:1,name:'Lerato M.',email:'lerato@x.com',max:8},{id:2,name:'Johan V.',email:'johan@x.com',max:8}]));
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};w.Element.prototype.scrollIntoView=function(){};
 w.confirm=()=>true;w.alert=()=>{};
 w.fetch=async(url,o)=>{const j=(d)=>({ok:true,status:200,headers:{get:()=>'application/json'},json:async()=>d});
  if(url.includes('/_apis/wit/fields'))return j({value:[]});
  if(url.includes('/wiql'))return j({workItems:[{id:7},{id:8}]});
  if(url.includes('workitemsbatch'))return j({value:[
   {id:7,fields:{'System.Title':'Fix bank feed','System.State':'Active','System.TeamProject':'Support','System.ChangedDate':'2026-11-25T10:00:00Z','System.AssignedTo':{id:'g1',displayName:'Lerato M.',uniqueName:'lerato@x.com'}}},
   {id:8,fields:{'System.Title':'Report bug','System.State':'Active','System.TeamProject':'Support','System.ChangedDate':'2026-11-25T10:00:00Z','System.AssignedTo':{id:'g2',displayName:'Johan V.',uniqueName:'johan@x.com'}}}]});
  if(url.includes('/workItems/7/updates'))return j({value:[{revisedBy:{uniqueName:'lerato@x.com'},fields:{'System.ChangedDate':{newValue:'2026-11-20T08:00:00Z'}}}].concat(consultantUpdatedAt?[{revisedBy:{uniqueName:'lerato@x.com'},fields:{'System.ChangedDate':{newValue:consultantUpdatedAt}}}]:[])});
  if(url.includes('/updates'))return j({value:[{revisedBy:{uniqueName:'johan@x.com'},fields:{'System.ChangedDate':{newValue:'2026-11-20T08:00:00Z'}}}]});
  return j({value:[]});};
}});
const w=dom.window,d=w.document;const wait=(n=300)=>new Promise(r=>setTimeout(r,n));
(async()=>{
w.addEventListener('error',e=>console.log('ERR',e.message)); w.addEventListener('unhandledrejection',e=>console.log('REJ',e.reason&&e.reason.message));
 d.getElementById('sOrg').value='contoso';d.getElementById('sPat').value='abc';d.getElementById('connectBtn').click();await wait();
 d.defaultView.eval("show('team')");
 console.log('rows',d.querySelectorAll('#teamItems tr').length, !!d.querySelector('[data-remind="7"]'), d.getElementById('statusText').textContent, d.getElementById('banner').textContent.trim().slice(0,100));
 for(const id of ['7','8']){d.querySelector('[data-remind="'+id+'"]').click(); console.log('dlg',d.getElementById('remind').open, d.querySelectorAll('[data-copy]').length); try{ d.querySelector('[data-copy="0"]').click(); }catch(x){console.log('X',x.message)} await wait(50); console.log('after',w.eval('JSON.stringify(S.reminded)')); d.getElementById('remClose').click();}
console.log('log len',w.eval('S.remlog.length'),'reminded',w.eval('JSON.stringify(S.reminded)'));
 // backdate reminders: item 7 sent 3 days ago, item 8 sent 3 days ago
 w.eval('S.remlog.forEach(e=>e.at=new Date(Date.now()-3*86400000).toISOString())');
 consultantUpdatedAt=new Date(Date.now()-2.9*86400000).toISOString(); // Lerato acted ~2h after
 await w.eval('evaluateFollowUps()'); 
 d.defaultView.eval("show('follow')");
 const t=id=>d.getElementById(id).textContent;
 console.log('sent',t('fuSent'),'acted',t('fuActed'),'late',t('fuLate'),'ignored',t('fuIgnored'),'waiting',t('fuWaiting'),'rate',t('fuRate'),'avg',t('fuAvg'));
 console.log([...d.querySelectorAll('#fuPeople tr')].map(r=>r.textContent.replace(/\s+/g,' ').trim()));
 console.log([...d.querySelectorAll('#fuList tr')].map(r=>r.textContent.replace(/\s+/g,' ').trim()));
 d.defaultView.eval("show('team')");
 console.log('team flag 8:',d.querySelector('[data-remind="8"]').closest('td').textContent.replace(/\s+/g,' ').trim());
 d.defaultView.eval("show('follow')"); d.querySelector('[data-fus=ignored]').click();
 console.log('filtered ignored rows',d.querySelectorAll('#fuList tr').length, t('fuFilter').trim());
 process.exit(0);
})();
