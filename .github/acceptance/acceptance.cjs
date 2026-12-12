const assert = require('node:assert/strict');
const fs = require('node:fs');
const {app,BrowserWindow,Menu}=require('electron');
let popup;
Menu.prototype.popup=function(){popup=this};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const run=(w,s)=>w.webContents.executeJavaScript(s);
const find=hash=>BrowserWindow.getAllWindows().find(w=>!w.isDestroyed()&&(hash?w.webContents.getURL().endsWith(hash):/\/index.html$/.test(w.webContents.getURL())));
async function until(fn,label){const end=Date.now()+15000;do{const v=await fn();if(v)return v;await sleep(50)}while(Date.now()<end);throw Error(label);}
const checks=[];
require(process.env.NAGISA_QA_ENTRY);
app.whenReady().then(async()=>{
  const pet=await until(()=>find(),'Pet not open');
  await until(()=>run(pet,'!!document.querySelector(".pet")'),'Pet not loaded');
  function menu(label){pet.webContents.emit('context-menu',{},{});popup.items.find(i=>i.label===label).click()}
  menu('打开手账');
  const book=await until(()=>find('#journal'),'Journal not open');
  await until(()=>run(book,'!!document.querySelector(".care-stats")'),'Journal not loaded');
  const snapshot=await run(book,'window.pet.readCare()');
  assert(snapshot.ok);
  assert.equal(snapshot.state.coins,30);assert.equal(snapshot.state.studyPoints,6);
  assert.equal(snapshot.state.affection,27);assert.equal(snapshot.state.inventory.bread,1);
  const labels=['今日','背包','打工','学习','游戏','商店','关系','记录'];
  async function page(i){
    await until(async()=>await run(book,'document.querySelector(".journal-page-title")?.textContent')===labels[i],'Wrong page: '+labels[i]);
    assert.equal(await run(book,'document.querySelector(".journal-page-number").textContent'),(i+1)+' / 8');
  }
  await page(0);
  for(let i=1;i<8;i++){ await run(book,'document.querySelector(".journal-footer button:last-child").click()');await page(i); }
  assert(await run(book,'document.querySelector(".journal-footer button:last-child").disabled'));
  book.minimize();
  menu('温习功课'); await page(3);assert(!book.isMinimized());
  menu('喂食');await page(1);
  menu('面包店帮工');await page(2);assert.equal(find('#journal').id,book.id);
  await sleep(10500);await page(2);assert(!book.isDestroyed());
  checks.push('Official upgrade preserves data and opens all eight pages; existing and minimized journal route correctly and remain open after ten seconds.');
  fs.writeFileSync(process.env.NAGISA_QA_RECEIPT,JSON.stringify({ok:true,checks}));
  app.quit();
}).catch(error=>{fs.writeFileSync(process.env.NAGISA_QA_RECEIPT,JSON.stringify({ok:false,error:error.stack,checks}));app.exit(1)});
