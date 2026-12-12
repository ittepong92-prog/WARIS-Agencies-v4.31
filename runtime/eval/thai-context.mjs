import {KnowledgeIndex,hashText} from '../dist/knowledge.js';
import {performance} from 'node:perf_hooks';
// Synthetic pilot, not a representative or independently annotated corpus.
const documents=[['a','การอนุมัติต้องผูกกับบัญชีและอาร์กิวเมนต์ที่แสดง'],['b','งานที่พึ่งพาต้องตรวจหลักฐานของงานก่อนหน้า'],['c','การแก้ไขความจำต้องสร้างฉบับใหม่และรักษาแหล่งที่มา'],['d','เมื่อหมดอายุให้ปฏิเสธการอ่านข้อมูล'],['e','ห้ามส่งข้อมูลลับไปยังเครื่องมือภายนอก'],['f','การกู้คืนงานต้องตรวจสถานะก่อนลองใหม่'],['g','ผลการค้นเอกสารเป็นเพียงหลักฐานที่อาจเกี่ยวข้อง'],['h','ผู้ใช้แก้ไขร่างข้อความและยกเลิกก่อนส่งได้'],['hidden','หมายเลขอ้างอิงเฉพาะผู้ใช้อื่น']];
const rows=await Promise.all(documents.map(async ([id,text])=>({id,text,sha256:await hashText(text),space:'s',collection:'demo',revision:1,sourceUri:'https://example.test/'+id,validFrom:0,validTo:null,expiresAt:null,status:'VERIFIED',evidenceState:'SUPPORTED',readers:[id==='hidden'?'other':'u']})));
const cases=[['อนุมัติบัญชี',['a']],['งานก่อนหน้า',['b']],['แก้ไขความจำ',['c']],['หมดอายุ',['d']],['ข้อมูลลับ',['e']],['กู้คืนงาน',['f']],['ค้นเอกสาร',['g']],['แก้ไขร่างข้อความ',['h']],['วิธีชำระเงิน',[]],['หมายเลขอ้างอิงเฉพาะผู้ใช้อื่น',[]],['เวลารถไฟ',[]],['กู้คืนภาษี',[]]];
const ix=await KnowledgeIndex.build(rows,{space:'s',principal:'u',permissionRevision:'p1'},'demo');
const observations=cases.map(([query,expected])=>{const start=performance.now();const r=ix.search({collection:'demo',query,k:3,maxUnits:4096},1000);return {query,expected,actual:r.hits.map(h=>h.id),status:r.status,ms:performance.now()-start};});
const answerable=observations.filter(o=>o.expected.length),empty=observations.filter(o=>!o.expected.length);
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const recall=mean(answerable.map(o=>o.expected.filter(id=>o.actual.includes(id)).length/o.expected.length));
const mrr=mean(answerable.map(o=>{const i=o.actual.findIndex(x=>o.expected.includes(x));return i<0?0:1/(i+1);}));
const ndcg=mean(answerable.map(o=>o.actual.reduce((v,id,i)=>v+(o.expected.includes(id)?1/Math.log2(i+2):0),0))); // one relevant document per query
const durations=observations.map(o=>o.ms).sort((a,b)=>a-b);
console.log(JSON.stringify({scope:'SYNTHETIC_SMOKE_ONLY',node:process.version,documents:rows.length,queries:cases.length,answerable:answerable.length,recallAt3:recall,mrr,ndcgAt3:ndcg,noAnswer:empty.length,noAnswerAbstained:empty.filter(o=>o.status==='ABSTAIN').length,aclLeaks:observations.filter(o=>o.actual.includes('hidden')).length,p95Ms:durations[Math.ceil(durations.length*.95)-1],observations},null,2));
