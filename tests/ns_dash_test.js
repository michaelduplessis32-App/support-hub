const {JSDOM}=require(require('child_process').execSync('npm root -g').toString().trim()+'/jsdom');
const html=require('fs').readFileSync('/home/claude/support-hub/index.html','utf8');
let results=[];const check=(n,ok,i)=>results.push([ok?'PASS':'FAIL',n,i||'']);
let opened=null;
const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://michaelduplessis32-app.github.io/support-hub/',beforeParse(w){ if (!w.__locked) require(require("path").join(__dirname, "./_unlock.js"))(w, html);
 w.localStorage.setItem('sh.staff',JSON.stringify([{id:1,name:'Me',email:'me@x.com',max:5}]));
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.open=(u)=>{opened=u;return {closed:false,close(){this.closed=true}}};
 w.fetch=async(url,o)=>{const j=(d)=>({ok:true,status:200,headers:{get:()=>'application/json'},json:async()=>d});
  if(url.includes('/_apis/wit/fields'))return j({value:[{name:'Case Number',referenceName:'Custom.CaseNumber',type:'string'},{name:'Product Affected',referenceName:'Custom.ProductAffected',type:'string'}]});
  if(url.includes('/wiql'))return j({workItems:[{id:2001},{id:2002}]});
  if(url.includes('workitemsbatch'))return j({value:[
   {id:2001,fields:{'System.Title':'No case nr in DevOps','System.State':'Active','System.TeamProject':'P','System.AssignedTo':{displayName:'Me',uniqueName:'me@x.com'}}},
   {id:2002,fields:{'System.Title':'Has case nr','System.State':'Active','Custom.CaseNumber':'10501','System.TeamProject':'P','System.AssignedTo':{displayName:'Me',uniqueName:'me@x.com'}}}]});
  return j({value:[]});};
}});
const w=dom.window,d=w.document,E=(x)=>w.eval(x),wait=(n=400)=>new Promise(r=>setTimeout(r,n));
(async()=>{
 d.getElementById('sOrg').value='contoso';d.getElementById('sPat').value='abc';d.getElementById('connectBtn').click();
 await wait();
 // AHT's connector link is the default on every computer
 const DEF='https://8589638.app.netsuite.com/app/site/hosting/scriptlet.nl?script=6506&deploy=1';
 check('Default NetSuite link set without saving anything', E('S.nsUrl')===DEF && w.localStorage.getItem('sh.nsUrl')===null && d.getElementById('nsUrl').value===DEF && /default connector link/.test(d.getElementById('nsInfo').textContent));
 // bad link rejected
 d.getElementById('nsUrl').value='https://evil.example.com/x';d.getElementById('nsForm').dispatchEvent(new w.Event('submit',{cancelable:true}));
 check('Non-NetSuite link rejected', E('S.nsUrl')===DEF);
 d.getElementById('nsUrl').value='https://1234.app.netsuite.com/app/site/hosting/scriptlet.nl?script=1&deploy=1';
 d.getElementById('nsForm').dispatchEvent(new w.Event('submit',{cancelable:true}));
 check('Another NetSuite link saved in this browser', w.localStorage.getItem('sh.nsUrl')!==null && E('S.nsUrl').includes('1234'));
 d.getElementById('nsUrl').value='';
 d.getElementById('nsForm').dispatchEvent(new w.Event('submit',{cancelable:true}));
 check('Clearing the box goes back to the default', w.localStorage.getItem('sh.nsUrl')===null && E('S.nsUrl')===DEF);
 d.querySelector('[data-ns-get]').click();
 check('Opens the connector with the dashboard origin', opened && opened.includes('script=6506') && opened.includes('origin=https%3A%2F%2Fmichaelduplessis32-app.github.io'), opened);
 const payload={source:'aht-support-hub',version:1,user:'Michael du Plessis',columns:['Number','Subject','Status','Company','Assigned To','DevOps Number','Product'],
  rows:[['10500','Login fails','In Progress','North-West University','Petunia Thipe','2001','Finance Cloud'],['10501','Report wrong','Closed','UJ','Michael du Plessis','','Payroll']]};
 w.dispatchEvent(new w.MessageEvent('message',{data:{...payload,rows:[['99999','x','Closed','Evil','','','']]},origin:'https://evil.example.com'}));
 await wait(100);
 check('Message from a non-NetSuite site ignored', !E('S.crmData'));
 w.dispatchEvent(new w.MessageEvent('message',{data:payload,origin:'https://8589638.app.netsuite.com'}));
 await wait(600);
 check('Live cases saved without the mapping dialog', E('S.crmData && S.crmData.count')===2 && E('S.crmData.live')===true && !d.getElementById('crmDlg').open, E('S.crmData && S.crmData.fileName'));
 const it=(id)=>JSON.parse(E(`JSON.stringify([...S.items,...S.team].find(i=>i.id===${id})||null)`));
 check('DevOps item linked through the NetSuite DevOps Number field', it(2001) && it(2001).crm==='10500' && it(2001).crmStatus==='In Progress', JSON.stringify(it(2001)&&[it(2001).crm,it(2001).crmStatus]));
 check('DevOps item with its own CRM nr gets the NetSuite status', it(2002) && it(2002).crmStatus==='Closed');
 check('Client filled from NetSuite', it(2001) && /North-West|NWU/.test(it(2001).clientFull+it(2001).client));
 check('Closed CRM with open DevOps shows in CRM check', E('crmCheck().A.map(i=>i.id).join()')==='2002', E('crmCheck().A.map(i=>i.id).join()'));
 check('Top line shows the live source', /CRM: NetSuite \(Michael du Plessis\)/.test(d.getElementById('crmLine').textContent), d.getElementById('crmLine').textContent);
 E("show('admin')"); check('Admin shows last fetch', /Last fetched from NetSuite/.test(d.getElementById('nsInfo').textContent));
 // ---- CRM tab + live mode
 E("show('crmall')"); await wait(100);
 check('CRM tab lists every case with all columns', /2 of 2 cases/.test(d.getElementById('ctCount').textContent) && /DEVOPS NUMBER|DevOps Number/i.test(d.getElementById('ctHead').textContent), d.getElementById('ctHead').textContent);
 d.getElementById('ctGoLive').click();
 check('Go live opens the connector in live mode', /live=1/.test(opened) && /every=2/.test(opened), opened);
 check('Live badge shows', /Live · every 2 min/.test(d.getElementById('ctLive').textContent), d.getElementById('ctLive').textContent);
 w.dispatchEvent(new w.MessageEvent('message',{data:{...payload,live:true,everyMin:5},origin:'https://8589638.app.netsuite.com'}));
 await wait(400);
 const bannersBefore=d.querySelectorAll('.banner').length;
 const upd={...payload,live:true,everyMin:5,rows:[...payload.rows,['10502','New case','Not Started','Clover','Petunia Thipe','','Procure']]};
 upd.rows[0]=['10500','Login fails','Closed','North-West University','Petunia Thipe','2001','Finance Cloud'];
 w.dispatchEvent(new w.MessageEvent('message',{data:upd,origin:'https://8589638.app.netsuite.com'}));
 await wait(400);
 check('Live update arrives silently and updates the tab', /3 of 3 cases/.test(d.getElementById('ctCount').textContent) && E("S.crmData.rows['10500'].status")==='Closed', d.getElementById('ctCount').textContent);
 check('Live update re-links DevOps (2001 now shows CRM closed)', it(2001).crmStatus==='Closed');
 d.getElementById('ctQ').value='clover'; d.getElementById('ctQ').dispatchEvent(new w.Event('input'));
 check('Search any column', /1 of 3 cases/.test(d.getElementById('ctCount').textContent));
 d.getElementById('ctClear').click();
 d.querySelector('[data-ctk="devleft"]').click();
 check('Tile "DevOps left open" filters (closed case, DevOps open)', /2 of 3 cases/.test(d.getElementById('ctCount').textContent), d.getElementById('ctCount').textContent);
 d.getElementById('ctGoLive').click();
 check('Stop live', !E('S.nsLive') && d.getElementById('ctGoLive').textContent==='Go live');
 results.forEach(x=>console.log(x.join('  ')));console.log(results.filter(x=>x[0]==='PASS').length+'/'+results.length+' passed');process.exit(0);
})().catch(e=>{console.log('ERR',e);process.exit(1)});
