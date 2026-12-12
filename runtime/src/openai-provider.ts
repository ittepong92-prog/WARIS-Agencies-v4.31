import type {ProviderClient} from './ai-gateway.js';
import {plainDataRecord} from './contract.js';

// Server-only adapter. LivePlanningGateway owns authorization and quota reservation.
export function createOpenAIProvider(apiKey:string,transport:typeof fetch=fetch):ProviderClient {
  if(typeof apiKey!=='string'||!apiKey.trim())throw Error('provider credential required');
  return async(request,signal)=>{
    if(!request.model||typeof request.input!=='string'||request.input.length>8192||!Number.isSafeInteger(request.maxOutputTokens)||request.maxOutputTokens<1||request.maxOutputTokens>4096)throw Error('invalid provider request');
    const response=await transport('https://api.openai.com/v1/responses',{
      method:'POST',redirect:'error',signal,
      headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
      body:JSON.stringify({model:request.model,input:request.input,max_output_tokens:request.maxOutputTokens,store:false})
    });
    if(!response.ok)throw Error('provider HTTP failure');
    const raw:unknown=await response.json();
    if(!plainDataRecord(raw)||raw.status!=='completed'||raw.model!==request.model||typeof raw.id!=='string'||!raw.id||!plainDataRecord(raw.usage)||!Array.isArray(raw.output))throw Error('invalid provider receipt');
    const inputTokens=raw.usage.input_tokens,outputTokens=raw.usage.output_tokens;
    if(typeof inputTokens!=='number'||!Number.isSafeInteger(inputTokens)||inputTokens<0||typeof outputTokens!=='number'||!Number.isSafeInteger(outputTokens)||outputTokens<0||outputTokens>request.maxOutputTokens)throw Error('invalid provider usage');
    const parts:string[]=[];
    for(const item of raw.output){
      if(!plainDataRecord(item)||item.type!=='message'||item.role!=='assistant'||!Array.isArray(item.content))throw Error('unexpected provider output');
      for(const part of item.content){
        if(!plainDataRecord(part)||part.type!=='output_text'||typeof part.text!=='string')throw Error('unexpected provider content');
        parts.push(part.text);
      }
    }
    const output=parts.join('');
    if(!output.trim()||output.length>65536)throw Error('invalid provider output');
    return {requestId:raw.id,model:raw.model,inputTokens,outputTokens,output};
  };
}
