/* Desktop dashboard: read-only cards beside the existing Home controls. Phones keep the original layout. */
window.mountDashboard=function({getState,today,escapeHTML:esc}){
 const home=document.getElementById('home'),LB=()=>window.MacroHealth?.LB||2.2046226218;
 const card=(id,title,link)=>{const el=document.createElement('section');el.id=id;el.className='panel dash-card';el.setAttribute('aria-labelledby',id+'Title');el.innerHTML='<div class="row dash-head"><h3 id="'+id+'Title">'+title+'</h3>'+(link||'')+'</div><div class="dash-body"></div>';return el;};
 const open=(page,label)=>'<button type="button" class="dash-link" data-page="'+page+'">'+label+'</button>';
 const cards={
  cal:card('dashCalories','Calories, last 7 days',open('progress','Progress')),
  water:card('dashWater','Water today'),
  weight:card('dashWeight','Weight, last 30 days',open('progress','Record weight')),
  week:card('dashWeek','This week'),
  meals:card('dashMeals','Today’s meals',open('food','Food diary')),
  workouts:card('dashWorkouts','Recent workouts',open('fitness','Fitness'))
 };
 document.getElementById('dailyNext').after(...Object.values(cards));
 const body=k=>cards[k].querySelector('.dash-body'),n=x=>Number(x)||0,whole=x=>Math.round(x).toLocaleString();
 const daysAgo=i=>{const d=new Date(today()+'T12:00:00');d.setDate(d.getDate()-i);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
 const label=(date,opts)=>new Date(date+'T12:00:00').toLocaleDateString('en-US',opts);
 const row=(name,detail,value)=>'<div class="entry row"><div style="min-width:0"><strong class="small">'+esc(name)+'</strong><div class="muted">'+esc(detail)+'</div></div><strong class="small dash-value">'+esc(value)+'</strong></div>';
 function calories(app,days){
  const target=app.settings.cal,max=Math.max(target,...days.map(d=>d.cal),1)*1.12;
  body('cal').innerHTML='<div class="dash-bars" role="img" aria-label="'+esc(days.map(d=>label(d.date,{weekday:'long'})+': '+(d.logged?whole(d.cal)+' kcal':'nothing logged')).join('; ')+'. Target '+whole(target)+' kcal.')+'"><div class="dash-target" style="bottom:'+target/max*100+'%"><span>Target '+whole(target)+'</span></div>'+days.map(d=>'<div class="dash-col" data-tip="'+esc(label(d.date,{weekday:'short',month:'short',day:'numeric'})+' · '+(d.logged?whole(d.cal)+' kcal':'not logged'))+'">'+(d.logged?'<div class="dash-bar" style="height:'+d.cal/max*100+'%"></div>':'')+'</div>').join('')+'</div><div class="dash-axis" aria-hidden="true">'+days.map((d,i)=>'<span>'+(i===6?'Today':label(d.date,{weekday:'short'}))+'</span>').join('')+'</div>';
 }
 function weight(app){
  const metric=app.health?.profile?.units==='metric',show=lb=>Number((metric?lb/LB():lb).toFixed(1)),unit=metric?'kg':'lb',start=daysAgo(29);
  const byDay=new Map();for(const w of app.weights)if(w.date>=start&&w.date<=today())byDay.set(w.date,w.value);
  const points=[...byDay].sort((a,b)=>a[0]<b[0]?-1:1).map(([date,value])=>({date,value:show(value)})),goal='Goal '+show(app.settings.goal)+' '+unit;
  let html='<div class="dash-figure"><span class="big">'+show(app.weight)+'<small> '+unit+'</small></span><span class="muted">'+goal+'</span></div>';
  if(points.length<2)html+='<p class="notice">Record your weight on two or more days to see a trend here.</p>';
  else{
   const values=points.map(p=>p.value),lo=Math.min(...values),hi=Math.max(...values),pad=Math.max((hi-lo)*.15,.5),span=hi-lo+pad*2,first=new Date(start+'T12:00:00');
   for(const p of points){p.x=Math.round((new Date(p.date+'T12:00:00')-first)/864e5)/29*100;p.y=(p.value-lo+pad)/span*100;}
   const change=Number((values.at(-1)-values[0]).toFixed(1));
   html=html.replace('</span></div>',' · '+(change>0?'+':change<0?'−':'')+Math.abs(change)+' '+unit+' since '+label(points[0].date,{month:'short',day:'numeric'})+'</span></div>');
   html+='<div class="dash-line" role="img" aria-label="'+esc(points.map(p=>label(p.date,{month:'long',day:'numeric'})+': '+p.value+' '+unit).join('; '))+'"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="'+points.map(p=>p.x+','+(100-p.y)).join(' ')+'"/></svg>'+points.map(p=>'<span class="dash-dot" style="left:'+p.x+'%;bottom:'+p.y+'%" data-tip="'+esc(label(p.date,{month:'short',day:'numeric'})+' · '+p.value+' '+unit)+'"></span>').join('')+'</div><div class="dash-ends muted" aria-hidden="true"><span>'+label(start,{month:'short',day:'numeric'})+'</span><span>Today</span></div>';
  }
  body('weight').innerHTML=html;
 }
 function render(){
  const app=getState(),date=today(),days=[];
  for(let i=6;i>=0;i--){const d=daysAgo(i),meals=app.meals.filter(m=>m.date===d);days.push({date:d,logged:meals.length,cal:meals.reduce((s,m)=>s+n(m.cal),0),p:meals.reduce((s,m)=>s+n(m.p),0)});}
  calories(app,days);weight(app);
  const ml=(app.upgrade?.water||[]).filter(w=>w.date===date).reduce((s,w)=>s+n(w.ml),0),goal=app.upgrade?.waterGoal??2000;
  body('water').innerHTML='<div class="dash-figure"><span class="big">'+whole(ml)+'<small> ml</small></span><span class="muted">of '+whole(goal)+' ml</span></div><div class="bar"><div class="fill" style="background:#38bdf8;width:'+Math.min(100,ml/goal*100)+'%"></div></div><div class="actions"><button type="button" class="alt" data-upgrade="water" data-value="250" aria-label="+ 250 ml water">+ 250 ml</button><button type="button" class="alt" data-upgrade="water" data-value="500" aria-label="+ 500 ml water">+ 500 ml</button></div><button type="button" class="dash-link" data-upgrade="undo-water">Undo last drink</button>';
  const logged=days.filter(d=>d.logged),avg=k=>logged.length?logged.reduce((s,d)=>s+d[k],0)/logged.length:0,recent=app.workouts.filter(w=>w.date>=days[0].date&&w.date<=date);
  body('week').innerHTML=row('Days with food logged','Last 7 days',logged.length+' / 7')+row('Average calories','On logged days',logged.length?whole(avg('cal'))+' kcal':'—')+row('Average protein','On logged days',logged.length?whole(avg('p'))+' g':'—')+row('Workout entries','Last 7 days',String(recent.length));
  const meals=app.meals.filter(m=>m.date===date).reverse();
  body('meals').innerHTML=meals.slice(0,5).map(m=>row(m.name,whole(m.p)+'g protein · '+whole(m.c)+'g carbs · '+whole(m.f)+'g fat',whole(m.cal)+' kcal')).join('')+(meals.length>5?'<p class="notice">+ '+(meals.length-5)+' more in your food diary</p>':'')||'<p class="notice">No meals logged today.</p><button type="button" class="alt" data-modal="food">Add food</button>';
  body('workouts').innerHTML=recent.slice().sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0).slice(0,5).map(w=>row(w.exercise,w.sets+' × '+w.reps+' · '+w.duration+' min',w.date===date?'Today':label(w.date,{weekday:'short'}))).join('')||'<p class="notice">No workouts logged in the last 7 days.</p><button type="button" class="alt" data-modal="workout">Log a workout</button>';
 }
 return {render};
};
