const {test}=require('node:test');
const assert=require('node:assert/strict');
const mongoose=require('mongoose');
const Booking=require('../models/Booking');
const Event=require('../models/Event');
const {confirmBooking}=require('../controllers/bookingController');
const {HttpError}=require('../utils/http');
function call(handler,req) {
 let body,status=200;
 const res={status(n){status=n;return this;},json(v){body=v;return this;}};
 return handler(req,res,e=>{throw e;}).then(()=>({status,body}));
}
test('simulated last-seat requests: conditional update rejects the second approval',async t=>{
 const one='100000000000000000000001',two='100000000000000000000002',eventId='100000000000000000000003';
 const rows=new Map([[one,{_id:one,eventId,amount:100,status:'pending',active:true}],[two,{_id:two,eventId,amount:100,status:'pending',active:true}]]);
 let remaining=1;
 const fakeSession={fake:true};
 t.mock.method(mongoose.connection,'transaction',async fn=>fn(fakeSession));
 t.mock.method(Booking,'findOne',filter=>({session:async session=>{assert.equal(session,fakeSession);const row=rows.get(filter._id);return row?.status===filter.status?{...row}:null;}}));
 t.mock.method(Event,'findOneAndUpdate',async (filter,update,opts)=>{
    assert.deepEqual(filter.availableSeats,{$gt:0});assert.equal(opts.session,fakeSession);
    assert.equal(update.$inc.availableSeats,-1);
    if(remaining<=0)return null; remaining--;return {_id:eventId,availableSeats:remaining};
 });
 t.mock.method(Booking,'findOneAndUpdate',async (filter,update,opts)=>{
    assert.equal(opts.session,fakeSession);
    const row=rows.get(filter._id);if(row.status!==filter.status)return null;Object.assign(row,update.$set);return {...row};
 });
 const results=await Promise.allSettled([one,two].map(id=>call(confirmBooking,{params:{id},body:{}})));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 const rejected=results.find(r=>r.status==='rejected');
 assert.ok(rejected.reason instanceof HttpError);
 assert.equal(rejected.reason.status,409);
 assert.equal([...rows.values()].filter(r=>r.status==='awaiting_payment').length,1);
 assert.equal(remaining,0);
});
test('cancelled booking cannot be approved',async t=>{
 t.mock.method(mongoose.connection,'transaction',async fn=>fn({}));
 t.mock.method(Booking,'findOne',()=>({session:async()=>null}));
 await assert.rejects(()=>call(confirmBooking,{params:{id:'100000000000000000000001'},body:{}}),e=>e.status===409);
});
