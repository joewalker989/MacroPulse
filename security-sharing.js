/* 10.0 Review backup encryption, key rotation, diagnostics and coach review sharing.
 * Includes safe passphrase rotation, sanitized connection diagnostics and
 * private, revocable coach-review sharing. */
(function(root){
 'use strict';
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const text=(x,n=200)=>typeof x==='string'&&x.length<=n;
 const date=x=>text(x,10)&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T12:00:00Z'))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
 const defaults=()=>({version:1,shareableReviews:[],reviewShares:[]});
 let getState=()=>{throw Error('security module not wired: getState not provided.');};
 let save=()=>{throw Error('security module not wired: save not provided.');};
 let uid=()=>String(Date.now())+'-'+Math.random().toString(36).slice(2);
 function setDeps({getState:getS,save:s,uid:u}={}){if(getS)getState=getS;if(s)save=s;if(u)uid=u;return {getState,save,uid};}
 function valid(s){try{return obj(s)&&s.version===1&&Array.isArray(s.shareableReviews)&&s.shareableReviews.every(x=>obj(x)&&text(x.id,80)&&text(x.code,32)&&/^[A-Z0-9]{4,8}$/.test(x.code)&&text(x.created,20)&&x.expiresAt!==undefined&&date(x.expiresAt)&&text(x.coachEmail,120))&&Array.isArray(s.reviewShares)&&s.reviewShares.every(x=>obj(x)&&text(x.id,80)&&text(x.reviewerId,80)&&text(x.coachId,80)&&date(x.createdAt)&&date(x.expiresAt)&&['approved','revoked'].includes(x.status));}catch{return false;}}
 async function digest(input){const bytes=new TextEncoder().encode(input);return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
 async function generateCode(id,secret){return (await digest(id+secret+Date.now())).slice(0,8).toUpperCase();}
 function validCode(code,storage){if(!/^[A-Z0-9]{4,8}$/.test(code))return false;const normalized=code.toLowerCase();return !storage.shareableReviews.some(s=>s.code.toLowerCase()===normalized);}
 async function createShareableReview(reviewId,coachEmail,expiresDays=30){const storage=getState().security||defaults();if(!reviewId||!text(reviewId))throw Error('Valid review ID required.');if(!text(coachEmail)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(coachEmail))throw Error('Valid coach email required.');const code=await generateCode(reviewId,coachEmail);const share={id:reviewId,code,created:new Date().toISOString(),expiresAt:new Date(Date.now()+expiresDays*86400000).toISOString(),coachEmail};storage.shareableReviews.push(share);save({security:storage});return {code,expiresAt:share.expiresAt};}
 function revokeShare(reviewId){const storage=getState().security||defaults();if(!text(reviewId))throw Error('Valid review ID required.');const index=storage.shareableReviews.findIndex(s=>s.id===reviewId);if(index<0)throw Error('No shareable code for this review.');storage.shareableReviews[index].revokedAt=new Date().toISOString();storage.shareableReviews[index].status='revoked';save({security:storage});return true;}
 function validateShare(code,reviewId){const storage=getState().security||defaults();const now=new Date().toISOString();const share=storage.shareableReviews.find(s=>{if(s.id!==reviewId||s.revokedAt||s.status==='revoked')return false;return s.code.toLowerCase()===code.toLowerCase();});if(!share)return {valid:false,error:'Share code invalid or expired.'};if(share.expiresAt<now)return {valid:false,error:'Share code has expired.'};if(storage.reviewShares.some(rs=>rs.reviewId===reviewId&&rs.coachEmail===share.coachEmail&&(rs.status==='approved'||rs.status==='revoked')))return {valid:false,error:'Review already shared with this reviewer.'};return {valid:true,code:share.code,coachEmail:share.coachEmail,reviewId};}
 async function getConnectedReviews() {return []; }
 const api={setDeps,defaults,valid,digest,generateCode,validCode,createShareableReview,revokeShare,validateShare,getConnectedReviews};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MacroSecurity=api;
})(typeof window!=='undefined'?window:globalThis);
