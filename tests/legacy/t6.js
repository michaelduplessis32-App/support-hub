const {JSDOM}=require(require('child_process').execSync('npm root -g').toString().trim()+'/jsdom');
const html=require('fs').readFileSync('/home/claude/support-hub/index.html','utf8');
const posts=[];let updatedByLerato=false;
const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',beforeParse(w){
 w.localStorage.setItem('sh.staff',JSON.stringify([{id:1,name:'Lerato M.',email:'lerato@x.com',max:8}]));
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.confirm=()=>true;w.alert=(m)=>console.log('ALERT',m);
 w.fetch=async(url,o)=>{const j=(d)=>({ok:true,status:200,headers:{get:()=>'application/json'},json:async()=>d});
  if(url.includes('/_apis/wit/fields'))return j({value:[]});
  if(url.includes('/wiql'))return j({workItems:[{id:7}]});
  if(url.includes('workitemsbatch'))return j({value:[{id:7,fields:{'System.Title':'Fix bank feed','System.State':'Active','System.TeamProject':'Support','System.ChangedDate':'2026-11-25T10:00:00Z','System.AssignedTo':{id:'guid-123',displayName:'Lerato M.',uniqueName:'lerato@x.com'}}}]});
  if(url.includes('/updates'))return j({value:[{revisedBy:{uniqueName:'lerato@x.com'},fields:{'System.AssignedTo':{},'System.ChangedDate':{newValue:'2026-11-20T08:00:00Z'}}}].concat(updatedByLerato?[{revisedBy:{uniqueName:'lerato@x.com'},fields:{'System.ChangedDate':{newValue:new Date(Date.now()+1000).toISOString()}}}]:[])});
  if(url.includes('/comments')){posts.push(JSON.parse(o.body).text);return j({id:1});}
  return j({value:[]});};
}});
const w=dom.window,d=w.document;const tick=(n=200)=>new Promise(r=>setTimeout(r,n));
(async()=>{
 w.localStorage.setItem('sh.staff',JSON.stringify([{id:1,name:'Lerato M.',email:'lerato@x.com',max:8}]));
 d.getElementById('sOrg').value='contoso';d.getElementById('sPat').value='abc';d.getElementById('sRemember').checked=true;d.getElementById('connectBtn').click();await tick(300);
 d.querySelector('.tab[data-view=team]').click();
 console.log('dbg',d.getElementById('teamItems').textContent.trim().slice(0,200),'|',d.getElementById('banner').textContent.trim());d.querySelector('[data-remind="7"]').click();
 d.querySelector('[data-sched="0"]').click();
 console.log('sched open',d.getElementById('sched').open,'who',d.getElementById('schedWho').textContent.trim().replace(/\s+/g,' '));
 d.getElementById('schedNow').checked=true;
 d.getElementById('schedForm').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick(400);
 console.log('posted:',posts);
 console.log('rules UI:',d.getElementById('rules').textContent.replace(/\s+/g,' ').slice(0,260));
 console.log('row flag:',d.querySelector('#teamItems td.stick').textContent.replace(/\s+/g,' ').trim());
 // simulate next day due: move lastRun back 2 days and make all days
 w.eval('S.rules[0].lastRun=new Date(Date.now()-2*86400000).toISOString();S.rules[0].days=[0,1,2,3,4,5,6];S.rules[0].time="00:01";');
 updatedByLerato=true; await w.eval('tick()'); await tick(300);
 console.log('after consultant update posts',posts.length,'status',w.eval('S.rules[0].status'),'|',w.eval('S.rules[0].items[0].doneReason'));
 console.log('dueSlot none now',w.eval('dueSlot(S.rules[0])'));
 process.exit(0);
})();
