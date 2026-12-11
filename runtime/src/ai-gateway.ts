import {plainDataRecord} from './contract.js';
type Result=Readonly<{status:'EXECUTED';output:string}|{status:'BLOCKED'|'FAILED';reason:string}>;
// Scripted, synchronous, trusted fixture only. The meter is UTF-16 units, not tokens or currency.
// No provider credentials, SQL, network adapter, or arbitrary user-selected provider.
export class OfflineGateway {
  private consumed=0;
  constructor(private readonly budget:number){if(!Number.isSafeInteger(budget)||budget<0||budget>65536)throw Error('invalid gateway budget');}
  get used(){return this.consumed;}
  run(input:string,maxOutputUnits:number,script:(input:string)=>unknown):Result {
    if(typeof input!=='string'||input.length>8192||!Number.isSafeInteger(maxOutputUnits)||maxOutputUnits<0||maxOutputUnits>65536)return {status:'BLOCKED',reason:'invalid gateway request'};
    const reserve=input.length+maxOutputUnits;
    if(this.consumed+reserve>this.budget||this.budget===0)return {status:'BLOCKED',reason:'mock budget'};
    this.consumed+=reserve;
    try{
      const result=script(input);
      if(!plainDataRecord(result)||Object.keys(result).length!==1||typeof result.output!=='string'||result.output.length>maxOutputUnits)return {status:'FAILED',reason:'invalid scripted output'};
      this.consumed-=maxOutputUnits-result.output.length;
      return {status:'EXECUTED',output:result.output};
    }catch{return {status:'FAILED',reason:'scripted provider error'};}
  }
}
