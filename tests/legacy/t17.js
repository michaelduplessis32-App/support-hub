const {JSDOM}=require(require('child_process').execSync('npm root -g').toString().trim()+'/jsdom');
const html=require('fs').readFileSync('/home/claude/support-hub/index.html','utf8');
const posted=[];
const mk=(id,state,crm)=>({id,fields:{'System.Title':'Item '+id,'System.State':state,'System.TeamProject':'P','Custom.CaseNumber':crm,'System.ChangedDate':'2026-12-01T08:00:00Z','System.AssignedTo':{displayName:'Thandi Z.',uniqueName:'thandi@x.com'}}});
const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',beforeParse(w){
 w.localStorage.setItem('sh.autoCrm',JSON.stringify({org:'contoso',at:Date.now(),fields:[{name:'Case Number',ref:'Custom.CaseNumber',type:'string'}],clientFields:[]}));
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.fetch=async(url,o)=>{const j=(d)=>({ok:true,status:200,headers:{get:()=>'application/json'},json:async()=>d});
  if(url.includes('connectionData'))return j({authenticatedUser:{providerDisplayName:'Thandi Z.',properties:{Account:{$value:'thandi@x.com'}}}});
  if(url.includes('/wiql')){const q=JSDOM.fragment?JSON.parse(o.body).query:'';return j({workItems: q.includes("] IN ('Closed'")?[{id:30}]:[{id:20},{id:21}]});}
  if(url.includes('workitemsbatch')){const ids=JSON.parse(o.body).ids;return j({value:ids.map(id=>id===30?mk(30,'Closed','777'):mk(id,'Active',id===21?'500':''))});}
  if(url.includes('/comments')){const id=url.match(/workItems\/(\d+)\/comments/)[1];
    const c={20:[{text:'<b>[Support Hub reminder]</b><br>Reminder from Nomsa for Thandi: please update',createdBy:{displayName:'Nomsa D.',uniqueName:'nomsa@x.com'},createdDate:'2026-12-01T09:00:00Z'}],
             21:[{text:'<b>[Support Hub reminder · close DevOps · CRM 500 CLOSED]</b>',createdBy:{displayName:'Nomsa D.',uniqueName:'nomsa@x.com'},createdDate:'2026-12-01T09:00:00Z'}],
             30:[{text:'<b>[Support Hub reminder · close CRM case 777]</b>',createdBy:{displayName:'Nomsa D.',uniqueName:'nomsa@x.com'},createdDate:'2026-12-01T09:00:00Z'}]}[id]||[];
    return j({comments:c});}
  if(url.includes('/updates'))return j({value:[{revisedBy:{uniqueName:'thandi@x.com'},fields:{'System.ChangedDate':{newValue:'2026-12-01T10:00:00Z'}}}].filter(()=>url.includes('/20/'))});
  return j({value:[]});};
}});
const w=dom.window,d=w.document;
(async()=>{
 d.getElementById('sOrg').value='contoso';d.getElementById('sPat').value='abc';d.getElementById('connectBtn').click();
 await new Promise(r=>setTimeout(r,600));
 d.querySelector('.tab[data-view=mine]').click();
 console.log('me:', w.eval('JSON.stringify(S.me)'));
 console.log('todos:', [...d.querySelectorAll('#todos li')].map(l=>l.textContent.replace(/\s+/g,' ').trim()));
 console.log('closing A:', d.getElementById('closeA').textContent.replace(/\s+/g,' ').trim().slice(0,120));
 console.log('closing B:', d.getElementById('closeB').textContent.replace(/\s+/g,' ').trim().slice(0,120));
 process.exit(0);
})();
