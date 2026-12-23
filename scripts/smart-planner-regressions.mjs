import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const root=fileURLToPath(new URL('../',import.meta.url));
const places=JSON.parse(readFileSync(new URL('../lib/curated-tour-places.json',import.meta.url),'utf8')).places;
assert.equal(places.length,72);
assert.equal(new Set(places.map(p=>p.city)).size,12);
assert.equal(new Set(places.map(p=>p.city+'|'+p.name)).size,72);
assert.equal(places.filter(p=>p.review).length,12);
for(const p of places){
 assert(['visit','food','coffee'].includes(p.type));
 assert(Number.isSafeInteger(p.cost)&&p.cost>=0&&Number.isSafeInteger(p.minutes)&&p.minutes>0);
 assert(p.address.length>4&&p.sourceUrl.startsWith('https://'));
 if(p.review)assert(p.review.url.startsWith('https://')&&p.review.summary&&p.review.caveat);
}
const compiled=await build({stdin:{contents:'export * from "./lib/auto-plan.ts";export {catalog} from "./lib/catalog.ts";export {tripSchema,summarize,warnings,dayList} from "./lib/travel.ts";',resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'esm',write:false,logLevel:'silent'});
const m=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'));
assert.equal(m.planCities.length,12);
let passed=0;
for(const city of m.planCities)for(const pace of ['slow','normal','full'])for(const [days,people,budget,easyWalk] of [[1,1,150_000,false],[3,2,4_500_000,false],[4,4,3_000_000,true],[10,2,30_000_000,true]]){
 const label=`${city} ${pace} ${days} ngày`;
 const plan=m.makePlan({city,start:'2026-12-29',days,people,budget,pace,easyWalk});
 const trip=m.tripSchema.parse(plan.trip),sum=m.summarize(trip);
 assert.equal(trip.people,people);assert.equal(trip.budget,budget);
 assert(sum.planned<=budget,`${label}: planned ${sum.planned} passes the budget ${budget}`);
 assert.equal(sum.planned,plan.perPerson*people,label);
 assert.equal(trip.expenses.filter(x=>x.category==='stay').length<=Math.max(0,days-1),true,'one bed per night, not per day');
 const sights=trip.activities.filter(x=>x.category==='visit').map(x=>x.title);
 assert.equal(new Set(sights).size,sights.length,label+': a sight is never repeated');
 for(const day of m.dayList(trip))assert.deepEqual(m.warnings(trip,day),[],label+': '+day);
 for(const stop of trip.activities)assert(!stop.endNextDay&&stop.startTime<stop.endTime&&stop.endTime<='21:30',label);
 if(easyWalk)assert(!trip.activities.some(x=>m.catalog.find(p=>p.name===x.title)?.steep),label+': no steep climbs');
 assert(trip.activities.length>0,label+': has at least one stop');
 passed++;
}
const wish={city:'Hà Nội',start:'2026-12-29',days:3,people:2,budget:4_500_000,pace:'normal',easyWalk:false};
for(const city of m.planCities){const plan=m.makePlan({city,start:'2026-12-29',days:3,people:2,budget:4_500_000,pace:'normal',easyWalk:false});
 for(const day of m.dayList(plan.trip)){const kinds=plan.trip.activities.filter(x=>x.date===day).map(x=>x.category);assert.equal(kinds.filter(x=>x==='food').length,2,city+' '+day+': breakfast and lunch every day');assert(kinds.includes('coffee'),city);}
 const named=plan.trip.activities.filter(x=>x.place).map(x=>x.title);assert.equal(new Set(named).size,named.length,city+': no place twice');}
const names=plan=>plan.trip.activities.map(x=>[x.date,x.startTime,x.title]);
assert.deepEqual(names(m.makePlan(wish)),names(m.makePlan(wish)),'the same wish gives the same plan');
for(const bad of [{city:'Paris'},{start:'2026-02-30'},{start:'2199-12-30'},{start:''},{days:0},{days:11},{days:1.5},{people:0},{people:31},{budget:99_999},{budget:NaN}])assert.throws(()=>m.makePlan({...wish,...bad}),Error,JSON.stringify(bad));
assert(m.makePlan({...wish,days:10,budget:60_000_000}).gaps.length>0,'an exhausted list is reported, not hidden');
console.log(`PASS 72 named places, 12 sourced summaries and ${passed} automatic trips inside their budget; rejected invalid wishes.`);
