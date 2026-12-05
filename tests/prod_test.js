const {JSDOM}=require(require('child_process').execSync('npm root -g').toString().trim()+'/jsdom');
const html=require('fs').readFileSync('/home/claude/support-hub/index.html','utf8');
let asked=null;
const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',beforeParse(w){
 w.localStorage.setItem('sh.autoCrm',JSON.stringify({org:'contoso',at:Date.now(),fields:[],clientFields:[]})); // older cache without productFields
 w.localStorage.setItem('sh.staff',JSON.stringify([{id:1,name:'Me',email:'me@x.com',max:5}]));
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.fetch=async(url,o)=>{const j=(d)=>({ok:true,status:200,headers:{get:()=>'application/json'},json:async()=>d});
  if(url.includes('/_apis/wit/fields'))return j({value:[{name:'Product',referenceName:'Custom.ProductOld',type:'string'},{name:'Product Affected',referenceName:'Custom.ProductAffected',type:'string'},{name:'Client Name',referenceName:'Custom.ClientName',type:'string'},{name:'Case Number',referenceName:'Custom.CaseNumber',type:'string'}]});
  if(url.includes('/wiql'))return j({workItems:[{id:1},{id:2}]});
  if(url.includes('workitemsbatch')){asked=JSON.parse(o.body).fields;return j({value:[
   {id:1,fields:{'System.Title':'A','System.State':'Active','Custom.ProductAffected':'Payroll','Custom.ClientName':'Kgosi','System.TeamProject':'P','System.AssignedTo':{displayName:'Me',uniqueName:'me@x.com'}}},
   {id:2,fields:{'System.Title':'B','System.State':'Active','System.TeamProject':'P','System.AssignedTo':{displayName:'Me',uniqueName:'me@x.com'}}}]});}
  return j({value:[]});};
}});
const w=dom.window,d=w.document;
const col=(tb,head,name)=>{const hs=[...d.querySelectorAll(head+' th')].map(t=>t.textContent.trim());const k=hs.findIndex(h=>/^Product/.test(h));return [...d.querySelectorAll(tb+' tr')].map(r=>r.children[k]&&r.children[k].textContent.trim());};
(async()=>{
 d.getElementById('sOrg').value='contoso';d.getElementById('sPat').value='abc';d.getElementById('connectBtn').click();
 await new Promise(r=>setTimeout(r,400));
 console.log('asked ProductAffected:',asked&&asked.includes('Custom.ProductAffected'));
 d.querySelector('.tab[data-view=mine]').click();
 console.log('mine product col:',col('#items','#items',''), 'headers:',[...d.querySelector('#items').closest('table').querySelectorAll('th')].map(t=>t.textContent.trim()).join('|'));
 d.querySelector('.tab[data-view=team]').click();
 console.log('team headers:',[...d.querySelector('#teamItems').closest('table').querySelectorAll('th')].map(t=>t.textContent.trim()).join('|'));
 const tr=[...d.querySelectorAll('#teamItems tr')].map(r=>[...r.children].map(c=>c.textContent.trim().split('\n')[0]).join(' / '));console.log(tr);
 d.querySelector('.tab[data-view=admin]').click(); console.log(d.getElementById('crmFound').textContent);
 process.exit(0);
})();
