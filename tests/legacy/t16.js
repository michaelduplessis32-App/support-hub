const {JSDOM}=require(require('child_process').execSync('npm root -g').toString().trim()+'/jsdom');
const html=require('fs').readFileSync('/home/claude/support-hub/index.html','utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',beforeParse(w){w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};w.confirm=()=>true;w.alert=()=>{};w.open=()=>({});w.Element.prototype.scrollIntoView=function(){};}});
const w=dom.window,d=w.document;const wait=(n=200)=>new Promise(r=>setTimeout(r,n));
(async()=>{
 d.getElementById('demoBtn').click();d.querySelector('.tab[data-view=team]').click();
 const sel=d.getElementById('pSel');sel.value='lerato@example.com';sel.dispatchEvent(new w.Event('change',{bubbles:true}));
 d.querySelector('[data-remind-person="lerato@example.com"]').click(); await wait();
 d.querySelector('[data-sched="0"]').click(); d.getElementById('schedTeamsNow').checked=false;
 d.getElementById('schedForm').dispatchEvent(new w.Event('submit',{cancelable:true})); await wait();
 console.log('buttons:', [...d.querySelectorAll('#rules button')].map(b=>b.textContent.trim()).join(' | '));
 d.querySelector('[data-rule-teams]').click(); await wait();
 console.log('teams dialog open:', d.getElementById('remind').open, 'items:', d.querySelectorAll('#remGroups li').length);
 d.getElementById('remClose').click();
 w.eval('S.demoStaff.find(p=>p.email==="lerato@example.com").leave=true');
 d.getElementById('runAllRules').click(); await wait(400);
 console.log('history:', w.eval('S.rules[S.rules.length-1].log.slice(0,2).map(l=>l.msg).join(" / ")'));
 process.exit(0);
})();
