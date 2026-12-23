const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const v = require('../utils/validation');
const { digestOTP, paymentSignature, sameHex } = require('../utils/crypto');
const { matchesCapturedPayment } = require('../services/payments');
const User = require('../models/User');
const Event = require('../models/Event');
const Booking = require('../models/Booking');
const OTP = require('../models/OTP');
const future = () => new Date(Date.now()+86400000).toISOString();
const fields = () => ({title:'Workshop',description:'Learn',date:future(),location:'Agra',category:'Tech',totalSeats:5,ticketPrice:123.45,image:''});

test('request validation rejects NoSQL object input and normalizes email', () => {
  assert.throws(()=>v.email({$ne:null}), /Invalid/);
  assert.throws(()=>v.id({$gt:''}), /Invalid/);
  assert.equal(v.email('  User@Example.com '),'user@example.com');
  assert.throws(()=>v.password('short',true), /Password/);
});
test('event numbers, dates, URL and price precision validated', () => {
  assert.equal(v.eventFields(fields()).ticketPrice,123.45);
  for (const bad of [{totalSeats:-1},{totalSeats:1.5},{ticketPrice:-3},{ticketPrice:1.123},{date:'2020-01-01'},{image:'http://example.com'},{totalSeats:''}]) assert.throws(()=>v.eventFields({...fields(),...bad}));
  assert.equal(v.eventFields({...fields(), availableSeats:10000}).availableSeats,undefined);
});
test('literal search metacharacters do not become regex operators', () => {
  assert.equal(v.escapeRegex('a+b.[x]?'), 'a\\+b\\.\\[x\\]\\?');
  assert.match('Prefix a+b.[x]? suffix', new RegExp(v.escapeRegex('a+b.[x]?'),'i'));
  assert.doesNotMatch('axbbb',new RegExp(v.escapeRegex('a+b.[x]?')));
});
test('schema rejects inconsistent inventory and negative booking amount', async () => {
  const id = new mongoose.Types.ObjectId();
  const event = new Event({...fields(),createdBy:id,availableSeats:6});
  await assert.rejects(event.validate(), error => !!error.errors.availableSeats);
  await assert.rejects(new Booking({userId:id,eventId:id,amount:-1}).validate(), error => !!error.errors.amount);
});
test('password excluded at query default and JSON serialization', () => {
  const user = new User({name:'Test',email:'test@example.com',password:'synthetic-hash'});
  assert.equal(User.schema.path('password').options.select,false);
  assert.equal(user.toJSON().password,undefined);
});
test('active-booking uniqueness and explicit expiry index declared', () => {
  assert.ok(Booking.schema.indexes().some(([keys,opt])=>keys.userId===1&&keys.eventId===1&&opt.unique&&opt.partialFilterExpression.active));
  assert.ok(OTP.schema.indexes().some(([keys,opt])=>keys.expiresAt===1&&opt.expireAfterSeconds===0));
});
test('OTP digest is bound to challenge and compared safely', () => {
  const a=digestOTP('c1','123456','test-secret'),b=digestOTP('c2','123456','test-secret');
  assert.ok(sameHex(a,a)); assert.ok(!sameHex(a,b)); assert.ok(!sameHex(a,'broken'));
  assert.notEqual(a,'123456');
});
test('payment signature and captured payment validation require stored order and exact amount',()=>{
  const sig=paymentSignature('order_1','pay_1','test-secret');
  assert.ok(sameHex(sig,paymentSignature('order_1','pay_1','test-secret')));
  assert.ok(!sameHex(sig,paymentSignature('order_2','pay_1','test-secret')));
  const b={amount:500,razorpayOrderId:'order_1'};
  const p={id:'pay_1',amount:50000,currency:'INR',status:'captured',order_id:'order_1',amount_refunded:0};
  assert.ok(matchesCapturedPayment(b,p));
  for(const bad of [{amount:49999},{currency:'USD'},{status:'authorized'},{order_id:'order_2'},{amount_refunded:500}])assert.ok(!matchesCapturedPayment(b,{...p,...bad}));
});
test('app loads and rejects unauthenticated requests without DB or provider calls',async()=>{
  const app=require('../app')();
  const server=app.listen(0,'127.0.0.1');
  try{
    await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
    const base='http://127.0.0.1:'+server.address().port;
    const health=await fetch(base+'/api/health');assert.equal(health.status,503);
    const denied=await fetch(base+'/api/bookings/my');assert.equal(denied.status,401);
    const invalid=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:{$ne:null},password:'fake-test-password'})});assert.equal(invalid.status,400);
    const origin=await fetch(base+'/api/health',{headers:{Origin:'https://untrusted.example'}});assert.equal(origin.status,403);
    const missing=await fetch(base+'/api/missing');assert.equal(missing.status,404);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
