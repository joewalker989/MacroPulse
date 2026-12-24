const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict'),D=require('../data'),P=require('../plus'),S=require('../security-sharing');
const root=path.resolve(__dirname,'..'),seed={settings:{cal:2000,p:150,c:180,f:65,goal:180},weight:200,weights:[],meals:[{id:'m1',date:'2026-10-20',name:'Breakfast',cal:400,p:20,c:40,f:10}],workouts:[],foods:[],supplements:{},unknown:{keep:'original'},security:{version:1,shareableReviews:[],reviewShares:[]}};
const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}fs.readFile(file,(e,b)=>{res.writeHead(e?404:200,{'Content-Type':file.endsWith('.js')?'application/javascript':file.endsWith('.html')?'text/html':'application/octet-stream'});res.end(e?'missing':b);});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{browser=await chromium.launch(process.env.MACROPULSE_BROWSER_CHANNEL?{channel:process.env.MACROPULSE_BROWSER_CHANNEL}:{});const ctx=await browser.newContext({viewport:{width:390,height:844}});await ctx.addInitScript(({key,seed})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));},{key:D.KEY,seed});const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.goto(process.env.MACROPULSE_SECURITY_URL||'http://127.0.0.1:'+server.address().port);await page.locator('#remaining').waitFor();await page.locator('.nav [data-page=security]').click();await page.evaluate(()=>document.querySelectorAll('#securityBackup,#securityRotation,#securitySharing,#securityDiagnostics').forEach(el=>el.open=true));const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),D.KEY);
// passphrase
await page.locator('#encryptionForm [name=passphrase]').fill('test encryption passphrase 1234');
await page.locator('#encryptionForm button').click();
a.match(await page.locator('#encryptionStatus').innerText(),/held in memory/);
// backup download
const downloadPromise=page.waitForEvent('download');await page.locator('#secBackup').click();const download=await downloadPromise,file=await download.path(),encrypted=JSON.parse(fs.readFileSync(file,'utf8'));
a.equal(encrypted.format,'MacroPulse encrypted');a.equal(encrypted.version,1);a.equal(encrypted.iterations,310000);
// preview restore
await page.locator('#secImport').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(encrypted))});
await page.locator('#secPreview').click();
await page.waitForFunction(()=>document.getElementById('securityStatus').textContent.includes('Reviewed'));
await page.locator('#secRestore').click();
await page.waitForFunction(()=>document.getElementById('securityStatus').textContent.includes('Backup restored'));
a.match(await page.locator('#securityStatus').innerText(),/Backup restored/);
a.deepEqual((await read()).unknown,{keep:'original'});
// rotation
await page.locator('#rotationForm [name=currentPass]').fill('test encryption passphrase 1234');
await page.locator('#rotationForm [name=newPass]').fill('new rotation passphrase 5678');
await page.locator('#rotationForm [name=confirmPass]').fill('new rotation passphrase 5678');
await page.locator('#rotationForm button').click();
await page.waitForFunction(()=>document.getElementById('rotationStatus').textContent.includes('rotated'));
a.match(await page.locator('#rotationStatus').innerText(),/rotated/);
// share code
await page.locator('#shareForm [name=coachEmail]').fill('coach@example.invalid');
await page.locator('#shareForm [name=expiresDays]').fill('30');
await page.locator('#shareForm button').click();
await page.waitForFunction(()=>document.getElementById('securityStatus').textContent.includes('Share code created'));
a.match(await page.locator('#securityStatus').innerText(),/Share code created/);
const code=await page.evaluate(()=>{const ss=document.querySelectorAll('#shareList .entry strong');return ss[ss.length-1].textContent.trim();});
a.match(code,/^[0-9A-F]{8}$/);
await page.locator('[data-revoke]').click();
await page.waitForFunction(()=>document.getElementById('securityStatus').textContent.includes('revoked'));
a.match(await page.locator('#securityStatus').innerText(),/revoked/);
// diagnostics refresh
await page.locator('#securityDiagnostics #secRefreshDiagnostics').click();
await page.waitForFunction(()=>document.getElementById('diagnosticsContent').textContent.includes('Cloud sync'));
a.deepEqual(errors,[]);console.log('Security backup/restore, rotation and sharing browser passed.');}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
