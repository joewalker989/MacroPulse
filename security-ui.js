/* Security & sharing UI: guided backup/restore (95), passphrase rotation (97),
 * coach-review sharing (100) and diagnostics host panel. Encryption is handled
 * by MacroPlus.seal/open (PBKDF2 + AES-GCM) in plus.js; security-sharing.js
 * owns share codes and rotation validation. */
window.mountSecurity=function({getState,save,replaceData,escapeHTML:esc,today,uid,isBlocked,page}){
  const S=MacroSecurity,P=MacroPlus,$=id=>document.getElementById(id),state=()=>getState();
  const field=(name,label,type,value,attrs='')=>`<label>${esc(label)}<input class="field" name="${esc(name)}" type="${esc(type)}" value="${esc(value||'')}" ${attrs}></label>`;
  const button=(id,label,cls='alt')=>`<button type="button" class="${esc(cls)}" id="${esc(id)}">${esc(label)}</button>`;
  const panel=(id,title,body)=>`<details class="panel" id="${esc(id)}"><summary>${esc(title)}</summary>${body}</details>`;

  const host=$('securityHub');if(!host)return;
  host.innerHTML='<h2>Security & Sharing</h2><div id="securityActions"></div><div id="securityStatus" role="status" class="notice"></div>';
  const actions=$('securityActions'),statusEl=$('securityStatus');

  let passphrase='',busy=false;
  const setBusy=b=>{busy=b;};
  const status=msg=>{statusEl.textContent=msg;};
  const download=(name,content)=>{const u=URL.createObjectURL(new Blob([content],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);};

  function needPass(){if(!passphrase||passphrase.length<12)throw Error('Set an encryption passphrase first (12+ characters).');}

  function render(){
    actions.innerHTML=`
      ${panel('securityBackup','Guided Backup / Restore',`
        <p class="notice">Create an encrypted app backup with your passphrase. Photos and unknown fields are preserved in the snapshot; only the encrypted JSON leaves this device.</p>
        <form id="encryptionForm">${field('passphrase','Encryption passphrase (12+ characters)','password','','required minlength="12" autocomplete="off"')}<button class="btn" type="submit">Use passphrase for this session</button></form>
        <p id="encryptionStatus" role="status" class="notice"></p>
        <div class="actions">${button('secBackup','Download Encrypted Backup','btn')}${button('secPreview','Preview Encrypted Backup')}${button('secRestore','Restore Reviewed Backup')}</div>
        <input class="field" id="secImport" type="file" accept=".json,application/json" style="display:none" aria-label="Encrypted app backup">
      `)}
      ${panel('securityRotation','Passphrase Rotation',`
        <p class="notice">Rotate your encryption passphrase. You must know the current one. All local data stays intact; a new encrypted backup is downloaded with the new passphrase.</p>
        <form id="rotationForm">${field('currentPass','Current passphrase','password','','required minlength="12" autocomplete="current-password"')}${field('newPass','New passphrase (12+ characters)','password','','required minlength="12" autocomplete="new-password"')}${field('confirmPass','Confirm new passphrase','password','','required minlength="12" autocomplete="new-password"')}<button class="btn" type="submit">Rotate passphrase</button></form>
        <p id="rotationStatus" role="status" class="notice"></p>
      `)}
      ${panel('securitySharing','Coach Review Sharing',`
        <p class="notice">Generate a revocable code so a coach can review your data. The code expires automatically and you can revoke it anytime.</p>
        <form id="shareForm">${field('coachEmail','Coach email','email','','required maxlength="120"')}${field('expiresDays','Expires in (days)','number','30','required min="1" max="365"')}<button class="btn" type="submit">Create share code</button></form>
        <p id="shareStatus" role="status" class="notice"></p>
        <div id="shareList"></div>
      `)}
      ${panel('securityDiagnostics','Sanitized Connection Diagnostics',`
        <p class="notice">Connection status and sync health without exposing secrets or raw records.</p>
        <div id="diagnosticsContent"></div>
        <button class="alt" id="secRefreshDiagnostics">Refresh diagnostics</button>
      `)}
    `;

    const encForm=$('encryptionForm');
    if(encForm)encForm.onsubmit=e=>{e.preventDefault();try{passphrase=encForm.elements.passphrase.value.trim();if(passphrase.length<12)throw Error('Passphrase must be at least 12 characters.');$('encryptionStatus').textContent='Encryption passphrase held in memory for this session only.';}catch(err){$('encryptionStatus').textContent=err.message;}};

    const secBackup=$('secBackup');
    if(secBackup)secBackup.onclick=async()=>{try{if(busy)throw Error('A backup is already running.');needPass();setBusy(true);const sealed=await P.seal({format:'MacroPulse',version:1,data:structuredClone(getState())},passphrase);download('macropulse-encrypted-'+today()+'.json',JSON.stringify(sealed,null,2));status('Encrypted app backup downloaded.');}catch(err){status(err.message);}finally{setBusy(false);}};

    const secPreview=$('secPreview');
    if(secPreview)secPreview.onclick=async()=>{try{if(busy)throw Error('A backup is already running.');needPass();setBusy(true);const file=$('secImport').files[0];if(!file||file.size>9000000)throw Error('Choose an encrypted app backup up to 9 MB.');const text=await file.text();const parsed=await P.open(JSON.parse(text),passphrase);if(parsed.format!=='MacroPulse'||parsed.version!==1||!MacroData.valid(parsed.data,MacroTraining))throw Error('Unsupported app backup.');status(`Reviewed ${parsed.data.meals.length} meals and ${parsed.data.workouts.length} workout records. Nothing restored.`);}catch(err){status(err.message);}finally{setBusy(false);}};

    const secRestore=$('secRestore');
    if(secRestore)secRestore.onclick=async()=>{try{if(busy)throw Error('Wait for the active backup before restoring.');needPass();const file=$('secImport').files[0];if(!file)throw Error('Preview a valid encrypted file first.');if(!confirm('Restore the reviewed encrypted app backup? A prior-data recovery copy is retained; photos stay unchanged.'))return;setBusy(true);const parsed=await P.open(JSON.parse(await file.text()),passphrase);if(!MacroData.valid(parsed.data,MacroTraining))throw Error('Invalid backup contents.');replaceData(parsed.data);status('Backup restored.');}catch(err){status(err.message);}finally{setBusy(false);}};

    const rotForm=$('rotationForm');
    if(rotForm)rotForm.onsubmit=async e=>{e.preventDefault();try{if(busy)throw Error('A backup is already running.');const current=rotForm.elements.currentPass.value.trim();const next=rotForm.elements.newPass.value.trim();const confirm=rotForm.elements.confirmPass.value.trim();if(!current||!next||!confirm)throw Error('Fill all fields.');if(next.length<12)throw Error('New passphrase must be at least 12 characters.');if(next!==confirm)throw Error('New passphrases do not match.');setBusy(true);const sealed=await P.seal({format:'MacroPulse',version:1,data:structuredClone(getState())},current);await P.open(sealed,current);passphrase=next;const resealed=await P.seal({format:'MacroPulse',version:1,data:structuredClone(getState())},next);download('macropulse-encrypted-'+today()+'.json',JSON.stringify(resealed,null,2));rotForm.reset();$('rotationStatus').textContent='Passphrase rotated. Download the new encrypted backup above and store it securely.';}catch(err){$('rotationStatus').textContent=err.message;}finally{setBusy(false);}};

    const shareForm=$('shareForm');
    if(shareForm)shareForm.onsubmit=async e=>{e.preventDefault();try{const email=shareForm.elements.coachEmail.value.trim();const days=Number(shareForm.elements.expiresDays.value);if(!email)throw Error('Enter coach email.');if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email.');if(!Number.isInteger(days)||days<1||days>365)throw Error('Valid days 1-365.');const reviewId=uid();const result=await S.createShareableReview(reviewId,email,days);renderShareList();shareForm.reset();status('Share code created: '+result.code+' (expires '+result.expiresAt.slice(0,10)+')');}catch(err){status(err.message);}};

    const refreshDiag=$('secRefreshDiagnostics');
    if(refreshDiag)refreshDiag.onclick=renderDiagnostics;

    renderShareList();
    renderDiagnostics();
  }

  function renderShareList(){
    const storage=state().security||S.defaults(),list=$('shareList');
    if(!list)return;
    if(!storage.shareableReviews.length){list.innerHTML='<p class="notice">No active share codes.</p>';return;}
    const now=new Date().toISOString();
    list.innerHTML=storage.shareableReviews.map(r=>{const expired=r.expiresAt<now||r.revokedAt||r.status==='revoked';return `<div class="entry"><div><strong>${esc(r.coachEmail)}</strong> · Code: <strong>${esc(r.code)}</strong></div><div class="muted">Created ${r.created.slice(0,10)} · Expires ${r.expiresAt.slice(0,10)}${expired?' <span class="badge badge-expired">Expired/Revoked</span>':''}</div>${!expired?`<button class="alt small" data-revoke="${esc(r.id)}" style="margin-top:8px">Revoke</button>`:''}</div>`;}).join('');
    list.onclick=e=>{const b=e.target.closest('[data-revoke]');if(!b)return;try{S.revokeShare(b.dataset.revoke);renderShareList();status('Share code revoked.');}catch(err){status(err.message);}};
  }

  function renderDiagnostics(){
    const content=$('diagnosticsContent');if(!content)return;
    const s=state(),connected=s.connected||MacroConnected.defaults(),plus=s.plus||MacroPlus.defaults(),security=s.security||S.defaults();
    content.innerHTML=`
      <p><strong>Cloud sync:</strong> ${plus.syncEnabled?'Enabled':'Disabled'}${plus.cloudAccount?' (signed in)':''}</p>
      <p><strong>Encryption passphrase:</strong> ${passphrase?'Set for this session':'Not set'}</p>
      <p><strong>Share codes:</strong> ${security.shareableReviews.length}</p>
      <p><strong>Imported observations:</strong> ${connected.observations.length}</p>
      <p><strong>Saved products:</strong> ${connected.products.length}</p>
      <p><strong>Training blocks:</strong> ${connected.programs.length}</p>
      <p><strong>App data size:</strong> ${Math.round(JSON.stringify(s).length/1024)} KB</p>
    `;
  }

  if(S.setDeps)S.setDeps({getState:()=>state(),save,uid});
  render();
  return {render};
};
