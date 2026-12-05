const {JSDOM}=require(require('child_process').execSync('npm root -g').toString().trim()+'/jsdom');
const html=require('fs').readFileSync('/home/claude/support-hub/index.html','utf8');
let asked=null;
const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',beforeParse(w){
 // simulate an older cached detection (no clientFields) from the previous version
 w.localStorage.setItem('sh.autoCrm',JSON.stringify({org:'contoso',at:Date.now(),fields:[]}));
 w.localStorage.setItem('sh.crmData',JSON.stringify({fileName:'x.csv',importedAt:new Date().toISOString(),count:1,rows:{'10459':{status:'Escalated',client:'Harbour Pharma Group (Pty) Ltd'}}}));
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.fetch=async(url,o)=>{const j=(d)=>({ok:true,status:200,headers:{get:()=>'application/json'},json:async()=>d});
  if(url.includes('/_apis/wit/fields'))return j({value:[{name:'Client Name',referenceName:'Custom.ClientName',type:'string'},{name:'Customer',referenceName:'Custom.Customer',type:'string'},{name:'Case Number',referenceName:'Custom.CaseNumber',type:'string'}]});
  if(url.includes('/wiql'))return j({workItems:[{id:1},{id:2}]});
  if(url.includes('workitemsbatch')){asked=JSON.parse(o.body).fields;return j({value:[
   {id:1,fields:{'System.Title':'A','Custom.CaseNumber':'10459','Custom.ClientName':'Kgosi Foods (Pty) Ltd','System.TeamProject':'P','System.AssignedTo':{displayName:'Me',uniqueName:'me@x.com'}}},
   {id:2,fields:{'System.Title':'B','Custom.CaseNumber':'10459','System.TeamProject':'P','System.AssignedTo':{displayName:'Me',uniqueName:'me@x.com'}}}]});}
  return j({value:[]});};
}});
const w=dom.window,d=w.document;
(async()=>{
 d.getElementById('sOrg').value='contoso';d.getElementById('sPat').value='abc';d.getElementById('connectBtn').click();
 await new Promise(r=>setTimeout(r,300));
 d.querySelector('.tab[data-view=mine]').click();
 console.log([...d.querySelectorAll('#items tr')].map(r=>r.children[0].innerText||r.children[0].textContent).map((x,i)=>x.trim().split('\n')[0]+' client='+d.querySelectorAll('#items tr')[i].children[4].textContent.trim()+' status='+d.querySelectorAll('#items tr')[i].children[2].textContent.trim()).join(' | '));
 console.log('fields asked include ClientName:',asked.includes('Custom.ClientName'));
 d.querySelector('.tab[data-view=admin]').click(); console.log(d.getElementById('crmFound').textContent);
 process.exit(0);
})();
