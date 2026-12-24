const {test}=require('node:test'),assert=require('node:assert/strict'),S=require('../security-sharing.js');

const app={security:S.defaults(),meals:[{id:'m1',date:'2026-10-20',name:'Breakfast',cal:400,p:20,c:40,f:10}],workouts:[]};
const store={getItem:k=>k===require('../data').KEY?JSON.stringify(app):null,setItem:()=>{}};

S.setDeps({getState:()=>app,save:()=>{},uid:()=>'review-1'});

test('security defaults are valid',()=>{
  assert.deepEqual(S.defaults(),{version:1,shareableReviews:[],reviewShares:[]});
  assert.equal(S.valid(S.defaults()),true);
});

test('valid rejects malformed security state',()=>{
  assert.equal(S.valid({version:2,shareableReviews:[],reviewShares:[]}),false);
  assert.equal(S.valid({version:1,shareableReviews:[{id:'x',code:'BAD',created:'2026-10-20',expiresAt:'2026-11-20',coachEmail:'a@b.c'}],reviewShares:[]}),false);
  assert.equal(S.valid({version:1,shareableReviews:[{id:'x',code:'ABCD',created:'2026-10-20',expiresAt:'not-a-date',coachEmail:'a@b.c'}],reviewShares:[]}),false);
  assert.equal(S.valid({version:1,shareableReviews:[{id:'x',code:'ABCD',created:'2026-10-20',expiresAt:'2026-11-20',coachEmail:'not an email'}],reviewShares:[]}),true);
});

test('generateCode produces uppercase hex',async()=>{
  const code=await S.generateCode('review-1','coach@example.com');
  assert.match(code,/^[0-9A-F]{8}$/);
});

test('createShareableReview creates a shareable code',async()=>{
  const res=await S.createShareableReview('review-1','coach@example.com',30);
  assert.match(res.code,/^[0-9A-F]{8}$/);
  const expectedDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  assert.equal(res.expiresAt.slice(0,10), expectedDate);
  assert.equal(app.security.shareableReviews.length,1);
  assert.equal(app.security.shareableReviews[0].coachEmail,'coach@example.com');
});

test('createShareableReview validates inputs',async()=>{
  await assert.rejects(()=>S.createShareableReview('','coach@example.com'),/Valid review ID/);
  await assert.rejects(()=>S.createShareableReview('review-1','not an email'),/Valid coach email/);
});

test('validateShare returns valid for matching unexpired code',async()=>{
  await S.createShareableReview('review-2','coach2@example.com',30);
  const res=S.validateShare(app.security.shareableReviews[1].code,'review-2');
  assert.equal(res.valid,true);
  assert.equal(res.coachEmail,'coach2@example.com');
});

test('validateShare rejects wrong code, expired and revoked',async()=>{
  const bad=S.validateShare('WRONGCODE','review-2');
  assert.equal(bad.valid,false);
  assert.equal(bad.error,'Share code invalid or expired.');
  const expired=await S.createShareableReview('review-3','coach3@example.com',-1);
  const expiredRes=S.validateShare(expired.code,'review-3');
  assert.equal(expiredRes.valid,false);
  assert.equal(expiredRes.error,'Share code has expired.');
  S.revokeShare('review-2');
  const revoked=S.validateShare(app.security.shareableReviews[1].code,'review-2');
  assert.equal(revoked.valid,false);
  assert.equal(revoked.error,'Share code invalid or expired.');
});

test('validateShare rejects already shared reviewer',async()=>{
  await S.createShareableReview('review-4','coach4@example.com',30);
  app.security.reviewShares.push({id:'rs1',reviewId:'review-4',coachEmail:'coach4@example.com',createdAt:'2026-10-20',expiresAt:'2026-11-20',status:'approved'});
  const dup=S.validateShare(app.security.shareableReviews.find(r=>r.id==='review-4').code,'review-4');
  assert.equal(dup.valid,false);
  assert.equal(dup.error,'Review already shared with this reviewer.');
});

test('validCode rejects duplicate and malformed codes',async()=>{
  await S.createShareableReview('review-dup','dup@example.com',30);
  const existingCode=app.security.shareableReviews.find(r=>r.id==='review-dup').code;
  assert.equal(S.validCode(existingCode,app.security),false);
  assert.equal(S.validCode(existingCode.toLowerCase(),app.security),false);
  assert.equal(S.validCode('ABC',app.security),false);
  assert.equal(S.validCode('ABCD1234',app.security),true);
});
