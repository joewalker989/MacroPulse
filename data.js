/* Storage compatibility: retain the original key, records and unknown extensions. */
(function(root){
  'use strict';
  const MealTime=typeof module==='object'&&module.exports?require('./meal-time'):root.MacroMealTime;
  const KEY='macropulse_pwa_v1', RECOVERY=KEY+'_recovery', MIGRATION=KEY+'_before_upgrade', COMPLETE_MIGRATION=KEY+'_before_complete';
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const number=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
  const text=x=>typeof x==='string';
  const date=x=>text(x)&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x+'T12:00:00'))&&new Date(x+'T12:00:00').toISOString().slice(0,10)===x;
  function valid(x,training){
    try{return object(x)&&object(x.settings)&&['cal','p','c','f','goal'].every(k=>number(x.settings[k]))&&number(x.weight)&&
      Array.isArray(x.meals)&&x.meals.every(m=>object(m)&&text(m.id)&&date(m.date)&&text(m.name)&&(m.eatenAt===undefined||MealTime.valid(m.eatenAt))&&['cal','p','c','f'].every(k=>number(m[k])))&&
      Array.isArray(x.workouts)&&x.workouts.every(w=>object(w)&&text(w.id)&&date(w.date)&&text(w.exercise)&&(typeof module!=='undefined'&&module.exports?require('./load-model'):root.MacroLoadModel).valid(w)&&['sets','reps','weight','duration','cal'].every(k=>number(w[k])))&&
      Array.isArray(x.weights)&&x.weights.every(w=>object(w)&&date(w.date)&&number(w.value))&&
      Array.isArray(x.foods)&&x.foods.every(f=>Array.isArray(f)&&text(f[0])&&text(f[1])&&[2,3,4,5].every(k=>number(f[k])))&&
      (x.trainingTools===undefined||(typeof module!=='undefined'&&module.exports?require('./training-tools'):root.MacroTrainingTools).valid(x.trainingTools))&&(x.restaurantTools===undefined||(typeof module!=='undefined'&&module.exports?require('./restaurant-tools'):root.MacroRestaurantTools).valid(x.restaurantTools))&&(x.recipeTools===undefined||(typeof module!=='undefined'&&module.exports?require('./recipe-tools'):root.MacroRecipeTools).valid(x.recipeTools))&&(x.foodTools===undefined||(typeof module!=='undefined'&&module.exports?require('./food-tools'):root.MacroFoodTools).valid(x.foodTools))&&object(x.supplements)&&Object.entries(x.supplements).every(([d,a])=>date(d)&&Array.isArray(a)&&a.every(Number.isInteger))&&
      (x.training===undefined||training.validState(x.training))&&(x.upgrade===undefined||validUpgrade(x.upgrade,training))&&(x.complete===undefined||validComplete(x.complete,training));
    }catch{return false;}
  }
  function validUpgrade(u,training){
    if(!object(u)||u.version!==1)return false;
    const arrays=['water','habits','checks','measurements','feedback','schedule','mealPlan','grocery','reviews','hydrationSchedule'];
    if(arrays.some(k=>!Array.isArray(u[k])||u[k].some(x=>!object(x))))return false;
    return number(u.waterGoal)&&u.waterGoal>0&&
      u.water.every(x=>text(x.id)&&date(x.date)&&number(x.ml)&&x.ml>0)&&
      u.hydrationSchedule.every(x=>text(x.id)&&number(x.dayOfWeek)&&x.dayOfWeek>=0&&x.dayOfWeek<7&&number(x.goal)&&x.goal>0&&x.goal<=10000)&&
      u.habits.every(x=>text(x.id)&&text(x.name)&&x.name.trim())&&
      u.checks.every(x=>text(x.habitId)&&date(x.date))&&
      u.measurements.every(x=>text(x.id)&&date(x.date)&&number(x.waist)&&x.waist>0&&text(x.note))&&
      u.feedback.every(x=>text(x.workoutId)&&['easy','right','hard'].includes(x.rating))&&
      u.schedule.every(x=>text(x.id)&&date(x.date)&&text(x.name)&&Number.isInteger(x.day)&&x.day>=0&&x.day<6&&['planned','done','skipped'].includes(x.status)&&number(x.readiness)&&x.readiness<=5&&(x.light===undefined||typeof x.light==='boolean')&&(x.session===undefined||(training&&training.validState({equipment:training.equipment,options:{days:3,minutes:30,goal:'general',core:true,cardio:false},routine:[x.session]}))))&&
      u.mealPlan.every(x=>text(x.id)&&date(x.date)&&text(x.name)&&Array.isArray(x.items)&&x.items.length>0&&x.items.every(f=>text(f.name)&&text(f.serving)&&number(f.qty)&&f.qty>0&&['cal','p','c','f'].every(k=>number(f[k]))))&&
      u.grocery.every(x=>text(x.id)&&text(x.name)&&text(x.serving)&&number(x.qty)&&typeof x.checked==='boolean')&&
      u.reviews.every(x=>text(x.id)&&date(x.date)&&text(x.exercise)&&text(x.note)&&Array.isArray(x.checks)&&x.checks.every(text));
  }
  function defaults(){return {version:1,waterGoal:2000,water:[],hydrationSchedule:[],habits:[],checks:[],measurements:[],feedback:[],schedule:[],mealPlan:[],grocery:[],reviews:[]};}
  function completeDefaults(){return {version:1,goals:[],limitations:[],mealTemplates:[],workoutTemplates:[],restaurants:[],nutrients:[],routineArchive:[],preferences:{largeText:false,highContrast:false,reducedMotion:false,startPage:'home'}};}
  function validComplete(c,training){
    try{
      const named=x=>object(x)&&text(x.id)&&text(x.name)&&x.name.trim().length>0&&x.name.length<=120;
      const macros=x=>object(x)&&['cal','p','c','f'].every(k=>number(x[k]));
      const workout=x=>object(x)&&text(x.exercise)&&['sets','reps','weight','duration','cal'].every(k=>number(x[k]))&&x.sets>=1&&x.reps>=1&&x.duration>=1;
      return object(c)&&c.version===1&&['goals','limitations','mealTemplates','workoutTemplates','restaurants','nutrients','routineArchive'].every(k=>Array.isArray(c[k]))&&
        c.goals.every(x=>named(x)&&['weight','trainingDays'].includes(x.metric)&&number(x.baseline)&&number(x.target)&&date(x.start)&&date(x.due)&&x.due>x.start&&(x.metric!=='trainingDays'||(x.target>=1&&x.target<=7&&Number.isInteger(x.target))))&&
        c.limitations.every(x=>text(x)&&training.library.some(e=>e.id===x))&&
        c.mealTemplates.every(x=>named(x)&&x.items.length>0&&x.items.every(y=>text(y.name)&&macros(y)))&&
        c.workoutTemplates.every(x=>named(x)&&x.entries.length>0&&x.entries.every(workout))&&
        c.restaurants.every(x=>named(x)&&text(x.restaurant)&&text(x.serving)&&text(x.source)&&date(x.verified)&&macros(x))&&
        c.nutrients.every(x=>object(x)&&text(x.id)&&text(x.mealId)&&text(x.source)&&x.source.trim()&&['fiber','sodium','calcium','iron'].some(k=>x[k]!==undefined)&&['fiber','sodium','calcium','iron'].every(k=>x[k]===undefined||number(x[k])))&&
        c.routineArchive.every(x=>object(x)&&text(x.id)&&training.validState(x.training))&&
        (c.visitedMenus===undefined||(object(c.visitedMenus)&&c.visitedMenus.version===1&&Array.isArray(c.visitedMenus.places)&&new Set(c.visitedMenus.places.map(p=>p.id)).size===c.visitedMenus.places.length&&c.visitedMenus.places.every(p=>object(p)&&text(p.id)&&p.id.length>0&&text(p.name)&&p.name.trim()&&p.name.length<=120&&text(p.location)&&p.location.length<=160&&text(p.note)&&p.note.length<=1000&&text(p.menuUrl)&&p.menuUrl.length<=1000&&(p.menuUrl===''||new URL(p.menuUrl).protocol==='https:'))))&&
        object(c.preferences)&&['largeText','highContrast','reducedMotion'].every(k=>typeof c.preferences[k]==='boolean')&&(c.preferences.homeView===undefined||['simple','full'].includes(c.preferences.homeView))&&['home','food','fitness','stack','progress'].includes(c.preferences.startPage);
    }catch{return false;}
  }
  function write(storage,state,training,{replacing=false}={}){
    if(!valid(state,training))throw Error('Data validation failed. Existing saved data has been preserved.');
    const raw=storage.getItem(KEY), encoded=JSON.stringify(state);
    // Write the recovery copy first. If storage is full, abort before replacing any data.
    if(raw!==null){
      if(replacing)storage.setItem(RECOVERY,raw);
      else if(storage.getItem(MIGRATION)===null)storage.setItem(MIGRATION,raw);
      if(state.complete!==undefined&&storage.getItem(COMPLETE_MIGRATION)===null)storage.setItem(COMPLETE_MIGRATION,raw);
    }
    storage.setItem(KEY,encoded);
  }
  const FIVE_MIGRATION=KEY+'_before_five';
  const baseValid=valid,baseWrite=write;
  function supplementsValid(s){
    if(!object(s))return false;
    if(s.products!==undefined||s.intakes!==undefined){
      if(!Array.isArray(s.products)||!Array.isArray(s.intakes))return false;
      for(const p of s.products){
        if(!object(p)||!text(p.id)||!text(p.name)||!p.name.trim())return false;
        if(p.brand!==undefined&&!text(p.brand))return false;
        if(p.serving!==undefined&&!text(p.serving))return false;
        if(Array.isArray(p.ingredients)){
          for(const ing of p.ingredients){
            if(!object(ing)||!text(ing.name)||!ing.name.trim())return false;
            if(ing.amount!==undefined&&!text(ing.amount))return false;
            if(ing.dailyValue!==undefined&&(!number(ing.dailyValue)||ing.dailyValue<0||ing.dailyValue>1000))return false;
          }
        }
        if(p.evidenceReviewed!==undefined&&!date(p.evidenceReviewed))return false;
        if(p.notes!==undefined&&!text(p.notes))return false;
        if(p.source!==undefined&&!text(p.source))return false;
      }
      for(const i of s.intakes){
        if(!object(i)||!text(i.id)||!text(i.productId)||!date(i.date)||!number(i.servings)||i.servings<=0)return false;
        if(i.time!==undefined&&!text(i.time))return false;
        if(i.notes!==undefined&&!text(i.notes))return false;
      }
      return true;
    }
    return Object.entries(s).every(([k,v])=>date(k)&&Array.isArray(v)&&v.every(Number.isInteger));
  }
  function fiveValid(x,training){
    const F=typeof module!=='undefined'&&module.exports?require('./five.js'):root.MacroFive;
    const H=typeof module!=='undefined'&&module.exports?require('./health.js'):root.MacroHealth;
    const S=typeof module!=='undefined'&&module.exports?require('./six.js'):root.MacroSix;const N=typeof module!=='undefined'&&module.exports?require('./seven.js'):root.MacroSeven;
    const C=typeof module!=='undefined'&&module.exports?require('./connected.js'):root.MacroConnected;const P=typeof module!=='undefined'&&module.exports?require('./plus.js'):root.MacroPlus;
    const Su=typeof module!=='undefined'&&module.exports?require('./supplements.js'):root.MacroSupplements;
    const Se=typeof module!=='undefined'&&module.exports?require('./security-sharing.js'):root.MacroSecurity;
    return baseValid(x,training)&&(x.five===undefined||!!F&&F.valid(x.five))&&(x.health===undefined||!!H&&H.valid(x.health))&&(x.six===undefined||!!S&&S.valid(x.six))&&(x.seven===undefined||!!N&&N.valid(x.seven))&&(x.connected===undefined||!!C&&C.valid(x.connected))&&(x.plus===undefined||!!P&&P.valid(x.plus))&&(x.supplements===undefined||(!!Su&&supplementsValid(x.supplements)))&&(x.security===undefined||(!!Se&&securityValid(x.security)));
  }
  function securityValid(s){
    if(!s)return true;
    if(!object(s))return false;
    if(s.shareableReviews!==undefined){
      if(!Array.isArray(s.shareableReviews))return false;
      for(const r of s.shareableReviews){
        if(!object(r)||!text(r.id,80)||!r.id||!text(r.code,32)||!r.code||!/^[A-Z0-9]{4,8}$/.test(r.code)||!text(r.created,20)||r.expiresAt===undefined||!date(r.expiresAt)||!text(r.coachEmail,120))return false;
      }
    }
    if(s.reviewShares!==undefined){
      if(!Array.isArray(s.reviewShares))return false;
      for(const r of s.reviewShares){
        if(!object(r)||!text(r.id,80)||!r.id||!text(r.reviewerId,80)||!text(r.coachId,80)||!date(r.createdAt)||!date(r.expiresAt)||!text(r.status,'approved|revoked'))return false;
      }
    }
    return true;
  }
  function securityWrite(storage,state,training,options){
    if(!fiveValid(state,training))throw Error('Invalid or future app data. Original data preserved.');
    const raw=storage.getItem(KEY);
    if(raw!==null&&state.security!==undefined&&storage.getItem(KEY+'_before_security')===null)storage.setItem(KEY+'_before_security',raw);
    baseWrite(storage,state,training,options);
  }
  function fiveWrite(storage,state,training,options){
    if(!fiveValid(state,training))throw Error('Invalid or future app data. Original data preserved.');
    const raw=storage.getItem(KEY);
    if(raw!==null&&state.plus!==undefined&&storage.getItem(KEY+'_before_9')===null)storage.setItem(KEY+'_before_9',raw);
    if(raw!==null&&state.connected!==undefined&&storage.getItem(CONNECTED_MIGRATION)===null)storage.setItem(CONNECTED_MIGRATION,raw);
    if(raw!==null&&state.five!==undefined&&storage.getItem(FIVE_MIGRATION)===null)storage.setItem(FIVE_MIGRATION,raw);
    if(raw!==null&&state.health!==undefined&&storage.getItem(HEALTH_MIGRATION)===null)storage.setItem(HEALTH_MIGRATION,raw);
    if(raw!==null&&state.six!==undefined&&storage.getItem(SIX_MIGRATION)===null)storage.setItem(SIX_MIGRATION,raw);
    if(raw!==null&&state.seven!==undefined&&storage.getItem(SEVEN_MIGRATION)===null)storage.setItem(SEVEN_MIGRATION,raw);
    if(raw!==null&&state.security!==undefined&&storage.getItem(KEY+'_before_security')===null)storage.setItem(KEY+'_before_security',raw);
    if(raw!==null&&(state.five?.active?.timer||state.five?.sessions.some(s=>s.timer)||state.complete?.visitedMenus)&&storage.getItem(CLOCK_MIGRATION)===null)storage.setItem(CLOCK_MIGRATION,raw);
    if(raw!==null&&state.foodTools!==undefined&&storage.getItem(KEY+'_before_food_tools')===null)storage.setItem(KEY+'_before_food_tools',raw);
    if(raw!==null&&state.recipeTools!==undefined&&storage.getItem(KEY+'_before_recipe_tools')===null)storage.setItem(KEY+'_before_recipe_tools',raw);
    if(raw!==null&&state.restaurantTools!==undefined&&storage.getItem(KEY+'_before_restaurant_tools')===null)storage.setItem(KEY+'_before_restaurant_tools',raw);
    if(raw!==null&&state.trainingTools!==undefined&&storage.getItem(KEY+'_before_training_tools')===null)storage.setItem(KEY+'_before_training_tools',raw);
    baseWrite(storage,state,training,options);
  }
  const HEALTH_MIGRATION=KEY+'_before_5_1';
  const SIX_MIGRATION=KEY+'_before_6';
  const SEVEN_MIGRATION=KEY+'_before_7';
  const CLOCK_MIGRATION=KEY+'_before_7_1';
  const CONNECTED_MIGRATION=KEY+'_before_8';
  const api={KEY,RECOVERY,MIGRATION,COMPLETE_MIGRATION,FIVE_MIGRATION,HEALTH_MIGRATION,SIX_MIGRATION,SEVEN_MIGRATION,CLOCK_MIGRATION,CONNECTED_MIGRATION,valid:fiveValid,securityTo5Valid:securityValid,securityWrite,validUpgrade,defaults,completeDefaults,validComplete,write:fiveWrite,date};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MacroData=api;
})(typeof window!=='undefined'?window:globalThis);
