const {JSDOM}=require(require('child_process').execSync('npm root -g').toString().trim()+'/jsdom');
const html=require('fs').readFileSync('/home/claude/support-hub/index.html','utf8');
const queries=[];
const it=(id,crm,state,email,name)=>({id,fields:{'System.Title':'Item '+id,'System.State':state,'System.TeamProject':'P','Custom.CaseNumber':crm,'System.ChangedDate':new Date().toISOString(),'System.AssignedTo':{displayName:name,uniqueName:email}}});
const DB={10:it(10,'500','Active','lerato@x.com','Lerato M.'),91:it(91,'600','Closed','dev@x.com','Dev Person'),92:it(92,'700','Active','dev@x.com','Dev Person'),93:it(93,'700','Resolved','lerato@x.com','Lerato M.')};
const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',beforeParse(w){
 w.localStorage.setItem('sh.staff',JSON.stringify([{id:1,name:'Lerato M.',email:'lerato@x.com',max:8}]));
 w.localStorage.setItem('sh.autoCrm',JSON.stringify({org:'contoso',at:Date.now(),fields:[{name:'Case Number',ref:'Custom.CaseNumber',type:'string'}],clientFields:[],productFields:[]}));
 w.localStorage.setItem('sh.crmData',JSON.stringify({fileName:'x.csv',importedAt:new Date().toISOString(),count:4,rows:{'500':{status:'Closed'},'600':{status:'In Progress',assigned:'Lerato M.'},'700':{status:'Not Started'},'800':{status:'In Progress'}}}));
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};w.confirm=()=>true;
 w.fetch=async(url,o)=>{const j=(d)=>({ok:true,status:200,headers:{get:()=>'application/json'},json:async()=>d});
  if(url.includes('/wiql')){const q=JSON.parse(o.body).query;queries.push(q);
    if(q.includes('[Custom.CaseNumber] IN'))return j({workItems:[{id:91},{id:92},{id:93}]});
    if(q.includes("] IN ('Closed'"))return j({workItems:[]});
    return j({workItems:[{id:10}]});}
  if(url.includes('workitemsbatch')){const ids=JSON.parse(o.body).ids;return j({value:ids.map(id=>DB[id])});}
  return j({value:[]});};
}});
const w=dom.window,d=w.document;const wait=(n=400)=>new Promise(r=>setTimeout(r,n));
(async()=>{
 d.getElementById('sOrg').value='contoso';d.getElementById('sPat').value='abc';d.getElementById('connectBtn').click();await wait();
 console.log('lookup query:', queries.find(q=>q.includes('CaseNumber')).slice(0,140));
 d.querySelector('.tab[data-view=crm]').click(); d.querySelector('[data-ccv=B]').click();
 const rows=()=>[...d.querySelectorAll('#ccItems tr')].map(r=>r.textContent.replace(/\s+/g,' ').trim().slice(0,150));
 console.log('B count',d.getElementById('ccB').textContent, rows());
 d.getElementById('ccPartial').checked=true;d.getElementById('ccPartial').dispatchEvent(new w.Event('change',{bubbles:true}));
 console.log('with partial', rows());
 console.log('note:', d.getElementById('ccClosedNote').textContent.slice(0,120));
 process.exit(0);
})();
