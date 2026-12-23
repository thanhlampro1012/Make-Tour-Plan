import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const root=fileURLToPath(new URL('../',import.meta.url));
const compiled=await build({stdin:{contents:['quick-add','share-link','journey','travel','catalog'].map(x=>`export * from "./lib/${x}.ts";`).join(''),resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'esm',write:false,logLevel:'silent'});
const m=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'));
let passed=0;
async function test(name,fn){await fn();passed++;console.log(`PASS ${name}`);}

await test('a typed line becomes time, name, kind and money',()=>{
  const cases=[
    ['7h30 bánh căn Nhà Chung 55k',['07:30','08:30','Bánh căn Nhà Chung','food',55000,true]],
    ['14:00 nhận phòng',['14:00','15:00','Nhận phòng','stay',0,false]],
    ['chiều 3h cà phê 45k',['15:00','16:00','Cà phê','coffee',45000,true]],
    ['3h chiều cà phê 45k',['15:00','16:00','Cà phê','coffee',45000,true]],
    ['19g30 lẩu gà lá é 300k cả nhóm',['19:30','20:30','Lẩu gà lá é','food',300000,false]],
    ['8h-10h30 hồ Tuyền Lâm',['08:00','10:30','Hồ Tuyền Lâm','visit',0,false]],
    ['từ 8h đến 10h đi dạo hồ Xuân Hương',['08:00','10:00','Đi dạo hồ Xuân Hương','visit',0,false]],
    ['2h-4h chiều bảo tàng 50.000đ/người',['14:00','16:00','Bảo tàng','visit',50000,true]],
    ['thuê xe máy 1tr2',['','','Thuê xe máy','transport',1200000,false]],
    ['thuê xe máy 1,5 triệu',['','','Thuê xe máy','transport',1500000,false]],
    ['resort 2tr250',['','','Resort','stay',2250000,false]],
    ['chợ đêm Đà Lạt 7h tối',['19:00','20:00','Chợ đêm Đà Lạt','shopping',0,false]],
    ['23h30 lên xe về',['23:30','00:30','Lên xe về','transport',0,false]],
    ['5 rưỡi sáng săn mây',['','','5 rưỡi sáng săn mây','visit',0,false]],
    ['5h rưỡi sáng săn mây',['05:30','07:00','Săn mây','visit',0,false]],
    ['12h trưa ăn cơm',['12:00','13:00','Ăn cơm','food',0,false]],
    ['1h trưa ăn cơm',['13:00','14:00','Ăn cơm','food',0,false]],
  ];
  for(const [text,[start,end,title,category,cost,each]] of cases){
    const line=m.readQuickLine(text);
    assert.deepEqual([line.startTime,line.endTime,line.title,line.category,line.cost,line.perPerson],[start,end,title,category,cost,each],text);
    m.activitySchema.parse(m.quickActivity(line,'2026-12-31','Đà Lạt'));
  }
  assert.equal(m.readQuickLine('   '),null);
  assert.equal(m.readQuickLine('55k'),null);
  assert.equal(m.readQuickLine('7h30'),null);
  assert.equal(m.readQuickLine('25h đi chơi').startTime,'','an impossible hour is left in the text');
  assert.equal(m.readQuickLine('Tầng 4 bảo tàng').startTime,'');
  assert.equal(m.readQuickLine('quán 42 Nguyễn Huệ').cost,0);
});

await test('only a proper name is sent to Maps',()=>{
  assert.equal(m.readQuickLine('ăn sáng 7h').place,'');
  assert.equal(m.readQuickLine('9h đi dạo hồ Xuân Hương').place,'Hồ Xuân Hương');
  assert.equal(m.readQuickLine('ăn trưa Cơm niêu Hương Việt').place,'Cơm niêu Hương Việt');
  assert.equal(m.readQuickLine('nghỉ ngơi').place,'');
});

await test('spending lines find the payer and never guess an amount',()=>{
  const crew=['Lan','Minh Anh'];
  assert.deepEqual(m.readSpending('cà phê 90k Lan trả',crew),{title:'Cà phê',category:'coffee',amount:90000,paidBy:'Lan'});
  assert.deepEqual(m.readSpending('minh anh trả gửi xe 10k',crew),{title:'Gửi xe',category:'other',amount:10000,paidBy:'Minh Anh'});
  assert.deepEqual(m.readSpending('200k',crew),{title:'Khoản lặt vặt',category:'other',amount:200000,paidBy:''});
  assert.equal(m.readSpending('cà phê',crew),null);
  assert.equal(m.readSpending('cà phê 0k',crew),null);
  assert.equal(m.readSpending('vé bảo tàng 80k Hùng trả',crew).paidBy,'','an unknown name is not assigned');
});

await test('being late moves this stop and the rest of the day, nothing else',()=>{
  const trip=m.sampleTrip(),day=trip.startDate;
  const late=m.delayFrom(trip,'sample-coffee-1',30);
  for(const before of trip.activities){
    const after=late.activities.find(x=>x.id===before.id);
    if(before.date===day&&before.startTime>='10:00'){assert.equal(m.minutes(after.startTime),m.minutes(before.startTime)+30);assert.equal(m.duration(after),m.duration(before));}
    else assert.deepEqual(after,before);
  }
  const back=m.delayFrom(late,'sample-coffee-1',-30);assert.deepEqual(back.activities,trip.activities);
  assert.throws(()=>m.delayFrom(trip,'sample-night-market',300),/rơi sang ngày khác/);
  assert.throws(()=>m.delayFrom(trip,'sample-coffee-1',0));
  const done={...trip,activities:trip.activities.map(x=>x.id==='sample-lunch-1'?{...x,status:'done'}:x)};
  assert.equal(m.delayFrom(done,'sample-coffee-1',30).activities.find(x=>x.id==='sample-lunch-1').startTime,'11:45');
});

await test('a trip knows how far away it is in its own timezone',()=>{
  const trip={startDate:'2027-01-08',endDate:'2027-01-10',timezone:'Asia/Ho_Chi_Minh'};
  assert.deepEqual(m.tripPhase(trip,new Date('2026-12-22T03:00:00Z')),{kind:'ahead',days:17});
  assert.deepEqual(m.tripPhase(trip,new Date('2027-01-07T17:00:00Z')),{kind:'on',day:1,total:3});
  assert.deepEqual(m.tripPhase({...trip,timezone:'Europe/London'},new Date('2027-01-07T17:00:00Z')),{kind:'ahead',days:1});
  assert.deepEqual(m.tripPhase(trip,new Date('2027-01-12T03:00:00Z')),{kind:'past',days:2});
});

await test('a shared link carries the plan and none of the private parts',async()=>{
  const trip=m.sampleTrip('2027-01-08');
  trip.notes='PRIVATE note';trip.dayNotes['2027-01-08']='PRIVATE day';trip.travelers=['PRIVATE A','PRIVATE B'];
  trip.bookings[0].reference='PRIVATE-CODE';trip.bookings[0].phone='PRIVATE-PHONE';
  trip.activities[1]={...trip.activities[1],notes:'PRIVATE stop',actualCost:12345,paidBy:'PRIVATE A',backup:'PRIVATE backup',url:'https://example.test/PRIVATE'};
  assert.ok(!JSON.stringify(m.shareable(trip)).includes('PRIVATE'));assert.ok(!JSON.stringify(m.shareable(trip)).includes('12345'));
  const code=await m.packTrip(trip);
  assert.match(code,/^1[A-Za-z0-9_-]+$/);assert.ok(code.length<2600,`link is ${code.length} characters`);
  const copy=await m.openPackedTrip(code);
  m.tripSchema.parse(copy);
  assert.deepEqual([copy.title,copy.destination,copy.startDate,copy.endDate,copy.people,copy.budget],[trip.title,trip.destination,trip.startDate,trip.endDate,trip.people,trip.budget]);
  assert.equal(copy.activities.length,trip.activities.length);
  assert.deepEqual(copy.activities.map(x=>[x.date,x.startTime,x.endTime,x.title,x.category,x.address,x.cost,x.perPerson,x.priority]).sort(),trip.activities.map(x=>[x.date,x.startTime,x.endTime,x.title,x.category,x.address,x.bookingId?0:x.cost,x.perPerson,x.priority]).sort());
  assert.notEqual(copy.id,trip.id);assert.equal(copy.sample,false);assert.equal(copy.bookings.length,0);
  for(const bad of ['','2abc',code.slice(0,-9),code.slice(0,40)+'A'+code.slice(41),'1'+'A'.repeat(70000),'0'+Buffer.from('{"v":1,"a":[["x"]]}').toString('base64url')])await assert.rejects(m.openPackedTrip(bad),/bị thiếu một khúc/);
  const huge=Buffer.from(await new Response(new Blob([' '.repeat(5_000_000)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()).toString('base64url');
  await assert.rejects(m.openPackedTrip('1'+huge),/bị thiếu một khúc/,'a decompression bomb stops at the limit');
});

await test('the reminder line only lists what is still open',()=>{
  const trip=m.sampleTrip();assert.deepEqual(m.looseEnds(trip).map(x=>x.id),['booking','pack']);
  const calm={...trip,bookings:[],checklist:[],activities:[]};assert.deepEqual(m.looseEnds(calm),[]);
  assert.deepEqual(m.looseEnds({...calm,budget:1000,expenses:[{...trip.expenses[0]}]}).map(x=>x.id),['money']);
});

await test('the remembered line survives next to ordinary notes',()=>{
  let notes='Mang theo ô';notes=m.writeMemory(notes,'  Ăn kem   lúc trời mưa ');
  assert.equal(notes,'Nhớ nhất: Ăn kem lúc trời mưa\n\nMang theo ô');assert.equal(m.readMemory(notes),'Ăn kem lúc trời mưa');
  notes=m.writeMemory(notes,'Đèo mù sương');assert.equal(notes,'Nhớ nhất: Đèo mù sương\n\nMang theo ô');
  assert.equal(m.writeMemory(notes,''),'Mang theo ô');assert.equal(m.readMemory('Mang theo ô'),'');
});

await test('typing finds real places in the city of the trip',()=>{
  assert.equal(m.cityOf('Đà Lạt, Lâm Đồng'),'Đà Lạt');assert.equal(m.cityOf('Sài Gòn'),'TP.HCM');assert.equal(m.cityOf('Paris'),'');
  assert.equal(m.findPlaces('ga da','Đà Lạt')[0].name,'Ga Đà Lạt');assert.equal(m.findPlaces('','Đà Lạt').length,0);
  assert.equal(new Set(m.catalog.map(x=>x.id)).size,m.catalog.length);
  for(const name of ['Ga Đà Lạt','Phố cổ Hội An','Biển Mỹ Khê'])assert.equal(m.catalog.filter(x=>x.name.startsWith(name)).length,1,name+' appears twice');
  for(const p of m.catalog){m.placeSchema.parse(m.catalogPlace(p));m.activitySchema.parse(m.catalogActivity(p,'2026-12-31','23:30'));}
});
await test('the sample trip always starts on a Friday that is still ahead',()=>{
  for(const day of ['2026-12-22','2026-12-25','2026-12-26','2027-02-28']){
    const friday=m.upcomingFriday(day);assert.equal(new Date(friday+'T00:00:00Z').getUTCDay(),5);
    const gap=(Date.parse(friday)-Date.parse(day))/86400000;assert.ok(gap>=7&&gap<14);
  }
  const moved=m.sampleTrip('2027-01-08');assert.equal(moved.endDate,'2027-01-10');assert.ok(moved.activities.every(x=>x.date>=moved.startDate&&x.date<=moved.endDate));
  for(const day of m.dayList(moved))assert.deepEqual(m.warnings(moved,day),[],'the sample must not start with a clash');
});
console.log(`Journey checks: ${passed} passed.`);
