const {JSDOM}=require(require('child_process').execSync('npm root -g').toString().trim()+'/jsdom');
const html=require('fs').readFileSync('/home/claude/support-hub/index.html','utf8');
let liveMode=false;
const mk=(id,state,email,name)=>({id,fields:{'System.Title':'Item '+id,'System.State':state,'System.TeamProject':'P','System.ChangedDate':'2026-11-20T10:00:00Z','System.AssignedTo':{id:'g'+id,displayName:name,uniqueName:email}}});
const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',beforeParse(w){ if (!w.__locked) require(require("path").join(__dirname, "../_unlock.js"))(w, html);
 w.localStorage.setItem('sh.staff',JSON.stringify([{id:1,name:'Lerato M.',email:'lerato@x.com',max:8},{id:2,name:'Johan V.',email:'johan@x.com',max:8}]));
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};w.confirm=()=>true;w.alert=()=>{};
 w.fetch=async(url,o)=>{const j=(d)=>({ok:true,status:200,headers:{get:()=>'application/json'},json:async()=>d});
  if(url.includes('/_apis/wit/fields'))return j({value:[]});
  if(url.includes('/wiql'))return j({workItems:[{id:7},{id:8},{id:9}]});
  if(url.includes('workitemsbatch')){const b=JSON.parse(o.body);
    if(b.fields.length===2) return j({value:[mk(7,'Active','lerato@x.com','Lerato M.'),mk(8,'Closed','lerato@x.com','Lerato M.'),mk(9,'Active','johan@x.com','Johan V.')]});
    return j({value:[mk(7,'Active','lerato@x.com','Lerato M.'),mk(8,'Active','lerato@x.com','Lerato M.'),mk(9,'Active','lerato@x.com','Lerato M.')]});}
  if(url.includes('/updates'))return j({value:[]});
  return j({value:[]});};
}});
const w=dom.window,d=w.document;const wait=(n=300)=>new Promise(r=>setTimeout(r,n));
(async()=>{
 d.getElementById('sOrg').value='contoso';d.getElementById('sPat').value='abc';d.getElementById('connectBtn').click();await wait();
 d.defaultView.eval("show('team')");
 const sel=d.getElementById('pSel');sel.value='lerato@x.com';sel.dispatchEvent(new w.Event('change',{bubbles:true}));
 d.querySelector('[data-remind-person="lerato@x.com"]').click();
 const openBtn=d.querySelector('[data-open="0"]'); console.log('validating flag at open:', w.eval('REM[0].validating'));
 await wait();
 console.log('note:', d.querySelector('[data-warn="0"]').textContent);
 console.log([...d.querySelectorAll('#remGroups li')].map(l=>l.textContent.replace(/\s+/g,' ').trim()));
 console.log('message:\n'+d.querySelector('[data-msg="0"]').value);
 process.exit(0);
})();
