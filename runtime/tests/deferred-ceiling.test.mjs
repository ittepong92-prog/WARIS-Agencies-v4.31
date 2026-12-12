import test from 'node:test';
import assert from 'node:assert/strict';
import {createProjectRuntime} from '../server/project-runtime.mjs';
const env={WARIS_SUPABASE_URL:'https://example.supabase.co',WARIS_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test_fixture_123456789',WARIS_PROJECT_SPACE:'WARIS-Agencies-v4.31',WARIS_OWNER_USER_ID:'12345678-1234-4234-8234-123456789abc',WARIS_OPENAI_API_KEY:'test-api-key-123456789012345',WARIS_OPENAI_MODEL:'test-model',WARIS_OPENAI_COST_APPROVED:'true',WARIS_OPENAI_MAX_CALLS:'2',WARIS_OPENAI_MAX_OUTPUT_TOKENS:'128'};
const transport=()=>{throw Error('unexpected network');};
test('approved bounded planning does not require deferred USD ceiling',()=>{assert.ok(createProjectRuntime(env,transport).planningAccess);});
test('planning still requires approval and bounded calls',()=>{assert.equal(createProjectRuntime({...env,WARIS_OPENAI_COST_APPROVED:'false'},transport).planningAccess,null);assert.equal(createProjectRuntime({...env,WARIS_OPENAI_MAX_CALLS:'0'},transport).planningAccess,null);});
