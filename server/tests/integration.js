// Optional real-database test. Use a LOCAL test replica set only; no supplied/production secrets.
// Creates a random isolated database, drops only that unique database, mocks external email and payment APIs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const bcrypt=require('bcryptjs');
const uri=process.env.TEST_MONGO_URI;

test('real MongoDB integration: MFA, role guards, duplicate and last-seat concurrency, cancellation and captured payment', {skip: !uri, timeout:120000}, async t=>{
  if (!/^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|\?)/.test(uri)) throw new Error('TEST_MONGO_URI must refer to a local test replica set.');
  const dbName='eventora_test_'+crypto.randomBytes(8).toString('hex');
  process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');
  process.env.OTP_SECRET=crypto.randomBytes(32).toString('hex');
  process.env.BREVO_API_KEY='synthetic-only';
  process.env.BREVO_SENDER_EMAIL='test@example.invalid';
  process.env.RAZORPAY_KEY_ID='rzp_test_synthetic';
  process.env.RAZORPAY_KEY_SECRET='synthetic-secret';
  const sent=new Map();const actualFetch=global.fetch;
  t.mock.method(global,'fetch',async (url,opts)=>{
    if(url==='https://api.brevo.com/v3/smtp/email'){
      const payload=JSON.parse(opts.body);
      const code=payload.htmlContent.match(/<strong>(\d{6})<\/strong>/)?.[1];
      if(code)sent.set(payload.to[0].email,code);
      return {ok:true};
    }
    return actualFetch(url,opts);
  });
  let captured;
  const paymentService=require('../services/payments');
  t.mock.method(paymentService,'provider',()=>({
    orders:{create:async payload=>({id:'order_synthetic',amount:payload.amount,currency:'INR'}),fetchPayments:async()=>({items:captured?[captured]:[]})},
    payments:{fetch:async()=>captured}
  }));
  const User=require('../models/User'), Event=require('../models/Event'), Booking=require('../models/Booking'), OTP=require('../models/OTP'), Session=require('../models/Session');
  await mongoose.connect(uri,{dbName,serverSelectionTimeoutMS:10000});
  let server;
  try{
    const hello=await mongoose.connection.db.admin().command({hello:1});assert.ok(hello.setName);
    await Promise.all([User,Event,Booking,OTP,Session].map(m=>m.init()));
    server=require('../app')().listen(0,'127.0.0.1');
    await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
    const base='http://127.0.0.1:'+server.address().port+'/api';
    async function req(method,path,body,token){
      const res=await fetch(base+path,{method,headers:{'content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
      return {status:res.status,data:await res.json()};
    }
    const pw='test-password-123';
    const adminEmail='admin@example.invalid';
    const a='alice@example.invalid',b='bob@example.invalid';
    await User.create({name:'Admin',email:adminEmail,password:await bcrypt.hash(pw,10),role:'admin'});
    async function auth(email,register=false){
      const challenge=await req('POST',register?'/auth/register':'/auth/login',{name:'Test User',email,password:pw,role:'admin'});
      assert.equal(challenge.status,register?201:200);assert.equal(challenge.data.token,undefined);
      const payload={challengeId:challenge.data.challengeId,purpose:challenge.data.purpose,otp:sent.get(email)};
      const wrong=await req('POST','/auth/verify-otp',{...payload,otp:payload.otp==='000000'?'111111':'000000'});assert.equal(wrong.status,400);
      const verified=await req('POST','/auth/verify-otp',payload);assert.equal(verified.status,200);
      assert.equal(verified.data.role, email===adminEmail?'admin':'user');
      assert.equal((await req('POST','/auth/verify-otp',payload)).status,400);
      return verified.data.token;
    }
    const admin=await auth(adminEmail), first=await auth(a,true), second=await auth(b,true);
    const payload={title:'Paid workshop',description:'Test',date:new Date(Date.now()+86400000).toISOString(),location:'Test',category:'Tech',totalSeats:1,ticketPrice:500,image:''};
    assert.equal((await req('POST','/events',payload,first)).status,403);
    const event=await req('POST','/events',payload,admin);assert.equal(event.status,201);const eventId=event.data._id;
    async function requestBooking(token,email){
      const challenge=await req('POST','/bookings/send-otp',{eventId},token);assert.equal(challenge.status,200);
      const body={eventId,challengeId:challenge.data.challengeId,otp:sent.get(email)};
      const created=await req('POST','/bookings',body,token);assert.equal(created.status,201);
      assert.equal((await req('POST','/bookings/send-otp',{eventId},token)).status,409);
      return created.data.booking._id;
    }
    const one=await requestBooking(first,a),two=await requestBooking(second,b);
    assert.equal((await Event.findById(eventId)).availableSeats,1);
    const approvals=await Promise.all([one,two].map(id=>req('PUT','/bookings/'+id+'/confirm',{},admin)));
    assert.deepEqual(approvals.map(x=>x.status).sort(),[200,409]);
    const winner=approvals[0].status===200?one:two,loser=winner===one?two:one;
    const winnerToken=winner===one?first:second,loserToken=winner===one?second:first;
    assert.equal((await Event.findById(eventId)).availableSeats,0);
    assert.equal(await Booking.countDocuments({eventId,status:'awaiting_payment'}),1);
    assert.equal((await req('POST','/payments/create-order',{bookingId:loser},loserToken)).status,409);
    assert.equal((await req('DELETE','/bookings/'+loser,undefined,winnerToken)).status,403);
    assert.equal((await req('DELETE','/bookings/'+loser,undefined,loserToken)).status,200);
    assert.equal((await req('PUT','/bookings/'+loser+'/confirm',{},admin)).status,409);
    const order=await req('POST','/payments/create-order',{bookingId:winner},winnerToken);assert.equal(order.status,201);
    assert.equal((await req('POST','/payments/create-order',{bookingId:winner},winnerToken)).data.orderId,order.data.orderId);
    assert.equal((await req('DELETE','/bookings/'+winner,undefined,winnerToken)).status,409);
    captured={id:'pay_synthetic',order_id:order.data.orderId,status:'captured',currency:'INR',amount:50000,amount_refunded:0};
    const proof={bookingId:winner,razorpay_order_id:order.data.orderId,razorpay_payment_id:captured.id,razorpay_signature:'0'.repeat(64)};
    assert.equal((await req('POST','/payments/verify',proof,winnerToken)).status,400);
    proof.razorpay_signature=require('../utils/crypto').paymentSignature(proof.razorpay_order_id,proof.razorpay_payment_id);
    assert.equal((await req('POST','/payments/verify',proof,winnerToken)).status,200);
    assert.equal((await req('POST','/payments/verify',proof,winnerToken)).status,200);
    assert.equal((await Booking.findById(winner)).status,'confirmed');
    const dashboard=await req('GET','/bookings/my',undefined,admin);
    assert.equal(dashboard.data.metrics.totalRevenue,500);
    assert.ok(dashboard.data.items.every(b=>!b.userId?.password));
    await req('POST','/auth/logout',{},winnerToken);
    assert.equal((await req('GET','/auth/me',undefined,winnerToken)).status,401);
  }finally{
    if(server) await new Promise(r=>server.close(r));
    if(mongoose.connection.readyState===1)await mongoose.connection.dropDatabase(); // ONLY random test DB selected above
    await mongoose.disconnect();
  }
});
