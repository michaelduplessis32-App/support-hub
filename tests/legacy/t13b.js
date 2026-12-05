const {JSDOM}=require(require('child_process').execSync('npm root -g').toString().trim()+'/jsdom');
const html=require('fs').readFileSync('/home/claude/support-hub/index.html','utf8');
const queries=[];
const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',beforeParse(w){
 w.localStorage.setItem('sh.staff',JSON.stringify([{id:1,name:'Lerato Mokoena',email:'lerato@x.com',max:8}]));
 w.localStorage.setItem('sh.autoCrm',JSON.stringify({org:'contoso',at:Date.now(),fields:[{name:'Case Number',ref:'Custom.CaseNumber'}],clientFields:[],productFields:[]}));
 w.localStorage.setItem('sh.crmData',JSON.stringify({fileName:'x.csv',importedAt:new Date(Date.now()-3600e3).toISOString(),count:2,rows:{'500':{status:'Closed',client:'A Co'},'600':{status:'In Progress',client:'B Co',assigned:'Lerato Mokoena'}}}));
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};w.confirm=()=>true;
 w.fetch=async(url,o)=>{const j=(d)=>({ok:true,status:200,headers:{get:()=>'application/json'},json:async()=>d});
  if(url.includes('/wiql')){const q=JSON.parse(o.body).query;queries.push(q);return j({workItems: q.includes("] IN ('Closed'")?[{id:90}]:[{id:10}]});}
  if(url.includes('workitemsbatch')){const ids=JSON.parse(o.body).ids;return j({value:ids.map(id=>id===90?{id:90,fields:{'System.Title':'Dev done','System.State':'Closed','System.TeamProject':'P','Custom.CaseNumber':'600','System.ChangedDate':new Date().toISOString(),'System.AssignedTo':{displayName:'Lerato Mokoena',uniqueName:'lerato@x.com'}}}:{id:10,fields:{'System.Title':'Still open','System.State':'Active','System.TeamProject':'P','Custom.CaseNumber':'500','System.ChangedDate':new Date().toISOString(),'System.AssignedTo':{displayName:'Lerato Mokoena',uniqueName:'lerato@x.com'}}})});}
  return j({value:[]});};
}});
const w=dom.window,d=w.document;const wait=(n=300)=>new Promise(r=>setTimeout(r,n));
(async()=>{
 d.getElementById('sOrg').value='contoso';d.getElementById('sPat').value='abc';d.getElementById('connectBtn').click();await wait();
 console.log('closed query:', queries.find(q=>q.includes("] IN ('Closed'")).slice(0,200));
 d.querySelector('.tab[data-view=crm]').click();
 console.log('A',d.getElementById('ccA').textContent,'B',d.getElementById('ccB').textContent);
 d.querySelector('[data-ccv=B]').click();
 d.querySelector('[data-ccremind="B:600"]').click(); try{d.querySelector('[data-copy="0"]').click();}catch(e){} d.getElementById('remClose').click();
 // newer import shows case 600 closed -> reminder counts as acted
 w.eval(`S.crmData={fileName:'y.csv',importedAt:new Date().toISOString(),count:2,rows:{'500':{status:'Closed'},'600':{status:'Closed'}}}`);
 await w.eval('evaluateFollowUps()');
 console.log('B reminder status:', w.eval('S.remlog.map(e=>e.channel+"="+e.status).join(", ")'));
 process.exit(0);
})();
