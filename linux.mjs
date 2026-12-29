import fs from 'node:fs';import {pathToFileURL} from 'node:url';import {join} from 'node:path';import assert from 'node:assert/strict';
const stage=import.meta.dirname,root=process.env.DSH_MODULES;
const out=join(stage,'linux-test.json'), result={runtime:process.version,tests:[],status:'started'};
function save(){fs.writeFileSync(out,JSON.stringify(result,null,2))}function pass(name){result.tests.push({name,pass:true});save()}
const load=name=>import(pathToFileURL(join(root,name,'lib','index.js')).href);
const wait=ms=>new Promise(r=>setTimeout(r,ms));let plugin;
try{
 save();const {Context}=await load('cordis');
 const {SessionDataService}=await load('dsh-session-data');
 const {SessionProjectionRegistry}=await load('dsh-session-projection');
 const {SystemPrompt}=await load('dsh-system-prompt');
 const {ToolsService}=await load('dsh-tools');
 const {CommandRuntime}=await load('dsh-commands');
 pass('real RC3 service modules imported');
 const ctx=new Context();
 for(const [label,svc] of [['sessionData',SessionDataService],['sessionProjections',SessionProjectionRegistry],['systemPrompt',SystemPrompt],['tools',ToolsService],['commands',CommandRuntime]]){
  ctx.plugin(svc,{});
  for(let i=0;i<50&&!ctx.get(label);i++)await wait(20);
  assert.ok(ctx.get(label),'service missing: '+label);pass('real service registered: '+label)
 }
 const candidate=await import(pathToFileURL(join(stage,'package','index.js')).href);
 const cfg={profile:'isolated-rc-test',database:':memory:',mode:'lite',injectHarness:false,evolution:{enabled:false},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false,presetScopes:{'qq-girlfriend':'preset:qq-girlfriend'}}};
 plugin=candidate.apply(ctx,cfg);
 const bridge=ctx.get('dshSoulBridge');assert.ok(bridge?.roles&&bridge?.flush);
 bridge.roles.put('qq-girlfriend',{persona:'synthetic role'});
 assert.equal(bridge.roles.get('qq-girlfriend').persona,'synthetic role');
 pass('actual candidate applied in Cordis with authentic DSH registry');
 const a=await bridge.flush({id:'main',header:{cwd:stage},messages:[]});
 const b=await bridge.flush({id:'qq',header:{cwd:stage,agentPreset:'qq-girlfriend'},messages:[]});
 assert.notEqual(a.scope,b.scope);assert.equal(b.scope,'preset:qq-girlfriend');
 pass('actual real-registry memory flush isolated same directory main/QQ');
 const u=await bridge.flush({id:'other',header:{cwd:stage,agentPreset:'other'},messages:[]});assert.notEqual(u.scope,a.scope);assert.notEqual(u.scope,b.scope);pass('unmapped preset isolated')
 await plugin.stop();plugin=null;pass('plugin disposed cleanly');
 result.status='pass'
}catch(e){result.status='failed';result.error=String(e.stack??e).slice(0,4000);process.exitCode=1}finally{if(plugin)try{await plugin.stop()}catch{}save()}
