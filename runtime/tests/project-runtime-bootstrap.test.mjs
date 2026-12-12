import test from 'node:test';
import assert from 'node:assert/strict';
import {createProjectRuntime} from '../server/project-runtime.mjs';
const transport=async()=>{throw Error('network must not run during bootstrap');};
const base={
 WARIS_SUPABASE_URL:'https://example.supabase.co',
 WARIS_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test_key_123456',
 WARIS_PROJECT_SPACE:'WARIS-Agencies-v4.31',
 WARIS_OWNER_USER_ID:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 WARIS_GITHUB_REPOSITORY:'ittepong92-prog/WARIS-Agencies-v4.31',
 WARIS_GITHUB_READ_TOKEN:'github_test_token_1234567890',
 WARIS_OPENAI_API_KEY:'openai_test_key_1234567890',
 WARIS_OPENAI_MODEL:'gpt-5.4-mini',
 WARIS_OPENAI_COST_APPROVED:'true',
 WARIS_OPENAI_BUDGET_USD:'0.05',
 WARIS_OPENAI_MAX_CALL_USD:'0.01',
 WARIS_OPENAI_INPUT_USD_PER_MILLION:'0.375',
 WARIS_OPENAI_OUTPUT_USD_PER_MILLION:'2.25',
 WARIS_OPENAI_MAX_CALLS:'2',
 WARIS_OPENAI_MAX_OUTPUT_TOKENS:'128'
};
test('missing trusted environment keeps every live adapter disabled',()=>{
 const result=createProjectRuntime({},transport);
 assert.equal(result.memoryAccess,null);
 assert.equal(result.planningAccess,null);
 assert.equal(result.githubAccess,null);
 assert.deepEqual(result.status,{supabase:'DISABLED',github:'DISABLED',planning:'DISABLED',execution:'DISABLED',providerCallsApproved:false});
});
test('Supabase scope alone enables only protected memory adapter; no model or GitHub',()=>{
 const result=createProjectRuntime({WARIS_SUPABASE_URL:base.WARIS_SUPABASE_URL,WARIS_SUPABASE_PUBLISHABLE_KEY:base.WARIS_SUPABASE_PUBLISHABLE_KEY,WARIS_PROJECT_SPACE:base.WARIS_PROJECT_SPACE,WARIS_OWNER_USER_ID:base.WARIS_OWNER_USER_ID},transport);
 assert.ok(result.memoryAccess);
 assert.equal(result.memoryAccess.ownerUserId,base.WARIS_OWNER_USER_ID);
 assert.equal(result.status.supabase,'OWNER_SCOPED');
 assert.equal(result.githubAccess,null);
 assert.equal(result.planningAccess,null);
 assert.equal(result.status.execution,'DISABLED');
});
test('complete trusted config assembles read-only adapters and keeps execution disabled',()=>{
 const result=createProjectRuntime(base,transport);
 assert.ok(result.memoryAccess);
 assert.ok(result.githubAccess);
 assert.ok(result.planningAccess);
 assert.equal(result.planningAccess.executionEnabled,false);
 assert.equal(result.status.planning,'CONFIGURED_COST_GATED');
 assert.equal(result.status.execution,'DISABLED');
});
test('provider remains disabled without explicit cost approval or complete pricing ceiling',()=>{
 const noApproval=createProjectRuntime({...base,WARIS_OPENAI_COST_APPROVED:'false'},transport);
 assert.equal(noApproval.planningAccess,null);
 const noPricing=createProjectRuntime({...base,WARIS_OPENAI_OUTPUT_USD_PER_MILLION:''},transport);
 assert.equal(noPricing.planningAccess,null);
});
test('owner identity is mandatory and scopes all adapters to the configured owner',async()=>{
 const missingOwner=createProjectRuntime({...base,WARIS_OWNER_USER_ID:''},transport);
 assert.equal(missingOwner.memoryAccess,null);
 assert.equal(missingOwner.githubAccess,null);
 assert.equal(missingOwner.planningAccess,null);
 const scoped=createProjectRuntime(base,transport);
 await assert.rejects(scoped.memoryAccess.dependencies.readSession('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','cccccccc-cccc-4ccc-8ccc-cccccccccccc',base.WARIS_PROJECT_SPACE),/owner scope required/);
 await assert.rejects(scoped.memoryAccess.dependencies.readSession(base.WARIS_OWNER_USER_ID,'cccccccc-cccc-4ccc-8ccc-cccccccccccc','another-space'),/owner scope required/);
});
test('rejects unexpected GitHub repository and invalid Supabase URL before any network call',()=>{
 const wrongRepo=createProjectRuntime({...base,WARIS_GITHUB_REPOSITORY:'owner/other'},transport);
 assert.equal(wrongRepo.githubAccess,null);
 assert.throws(()=>createProjectRuntime({...base,WARIS_SUPABASE_URL:'http://example.supabase.co'},transport));
});
