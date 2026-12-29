import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {persona} from '../src/persona.js'
import {roleStorage} from '../src/roles.js'
import {growth} from '../src/growth.js'
const main={header:{cwd:'/same'}}
const qq={header:{cwd:'/same',agentPreset:'qq-girlfriend'}}
const other={header:{cwd:'/same',agentPreset:'other'}}
const sub={header:{cwd:'/same',origin:'subagent'}}
function setup(){const db=new DatabaseSync(':memory:');return {db,p:persona(db),r:roleStorage(db)}}
test('legacy role service contract',()=>{const {r}=setup(); assert.deepEqual(Object.keys(r).sort(),['get','history','list','put','update']); assert.equal(r.get('qq-girlfriend'),null);const a=r.put('qq-girlfriend',{agentPreset:'qq-girlfriend',persona:'sample',worldbook:{a:1}}); assert.equal(a.revision,1);const b=r.update('qq-girlfriend',{soulState:{m:2}},a.revision);assert.equal(b.revision,2);assert.equal(b.persona,'sample');assert.deepEqual(b.worldbook,{a:1});assert.equal(r.get('other'),null);assert.equal(r.history('qq-girlfriend').length,2);assert.equal(JSON.stringify(r.history('qq-girlfriend')).includes('sample'),false)})
test('preset traits never overwrite main core',()=>{const {p}=setup();p.write(main,'core','MAIN');p.write(qq,'core','QQ');p.write(other,'core','OTHER');assert.equal(p.status(main).core,'MAIN');assert.equal(p.status(qq).core,'QQ');assert.equal(p.status(other).core,'OTHER');p.write(qq,'core','QQ2');assert.equal(p.status(main).core,'MAIN');assert.equal(p.status(qq).core,'QQ2');assert.equal(p.prompt(qq),'');assert.equal(p.prompt(other),'');assert.match(p.prompt(main),/MAIN/)})
test('history role privacy and scoping',()=>{const {p}=setup();const a=p.write(main,'goal','MAIN_GOAL');const b=p.write(qq,'goal','QQ_GOAL');assert.throws(()=>p.write(qq,'hold',String(a.id)));assert.throws(()=>p.write(main,'drop',String(b.id)));assert.equal(p.write(qq,'history',String(a.id)).length,0);assert.equal(p.write(main,'history',String(b.id)).length,0);assert.equal(p.write(qq,'history')[0].scope,'preset');assert.equal(JSON.stringify(p.write(qq,'history')).includes('QQ_GOAL'),false)})
test('hold restore and rejected proposal',()=>{const {p}=setup();const a=p.write(main,'goal','GOAL');p.write(main,'hold',String(a.id));assert.equal(p.status(main).goals.length,0);p.write(main,'restore',String(a.id));assert.equal(p.status(main).goals.length,1);const l=p.write(main,'lesson','PROPOSAL','model-proposal');p.write(main,'drop',String(l.id));assert.throws(()=>p.write(main,'restore',String(l.id)));assert.equal(p.write(main,'lesson','PROPOSAL','model-proposal').state,'rejected');assert.throws(()=>p.write(main,'core','unsafe','model-proposal'))})
test('subagents cannot modify or see prompt',()=>{const {p}=setup();assert.throws(()=>p.write(sub,'goal','goal'));assert.equal(p.prompt(sub),'')})
test('legacy rows retained without fabricated history',()=>{const db=new DatabaseSync(':memory:');db.exec("CREATE TABLE bridge_traits(id INTEGER PRIMARY KEY AUTOINCREMENT,space TEXT,kind TEXT,body TEXT,state TEXT,created INTEGER); INSERT INTO bridge_traits(space,kind,body,state,created) VALUES('profile','core','OLD','active',1),('preset:qq-girlfriend','core','QQ','active',2)");const p=persona(db);assert.equal(p.status(main).core,'OLD');assert.equal(p.status(qq).core,'QQ');assert.equal(p.write(main,'history').length,0);p.write(main,'core','NEW');assert.equal(p.status(qq).core,'QQ');assert.equal(p.status(main).core,'NEW')})
test('role history rollback atomic',()=>{const {db,r}=setup();r.put('qq-girlfriend',{persona:'before'});db.exec("CREATE TRIGGER deny_event BEFORE INSERT ON bridge_role_events BEGIN SELECT RAISE(ABORT,'denied'); END");assert.throws(()=>r.update('qq-girlfriend',{persona:'after'},1),/denied/);assert.equal(r.get('qq-girlfriend').persona,'before');assert.equal(r.get('qq-girlfriend').revision,1)})
test('trait history rollback atomic',()=>{const {db,p}=setup();db.exec("CREATE TRIGGER deny_trait_event BEFORE INSERT ON bridge_trait_events BEGIN SELECT RAISE(ABORT,'denied'); END");assert.throws(()=>p.write(main,'goal','goal'));assert.equal(p.status(main).goals.length,0)})
test('growth operations cannot cross presets or subagent',()=>{const {db,p}=setup();const g=growth(db,p);g.command(main,'skill','private workflow');assert.equal(g.report(main).methods.length,1);assert.throws(()=>g.report(qq));assert.throws(()=>g.command(qq,'schedule','5'));assert.throws(()=>g.command(sub,'skill','bad'));assert.equal(g.prompt(qq),'');assert.equal(g.prompt(sub),'')})
test('old role record upgrade without fake event',()=>{const db=new DatabaseSync(':memory:');const r=roleStorage(db);r.put('qq-girlfriend',{persona:'legacy',agentPreset:'custom'});db.exec('DELETE FROM bridge_role_events');const migrated=roleStorage(db);assert.equal(migrated.history('qq-girlfriend').length,0);assert.equal(migrated.get('qq-girlfriend').persona,'legacy');assert.equal(migrated.put('qq-girlfriend',{persona:'next'},1).agentPreset,'custom')})

test('production settings honor the existing QQ presetScopes config', async()=> {
 const {settings}=await import('../index.js')
 const cfg=settings({profile:'rc-test',memory:{presetScopes:{'qq-girlfriend':'preset:qq-girlfriend','bad key':'bad',other:'invalid scope'}}})
 assert.equal(cfg.memory.presetScopes['qq-girlfriend'],'preset:qq-girlfriend')
 assert.equal(cfg.memory.presetScopes['bad key'],undefined)
 assert.equal(cfg.memory.presetScopes.other,undefined)
 assert.equal(cfg.memory.presetScopes.constructor,undefined)
})

test('graph scoping separates same-directory preset and main',async()=>{
 const {presetMemoryScope}=await import('../src/roles.js')
 const map=Object.assign(Object.create(null),{'qq-girlfriend':'preset:qq-girlfriend'})
 const base={scope:'main-graph',legacyScopes:['previous-project'],branch:'main',gitSha:'sha',repoRoot:'/same'}
 const q=presetMemoryScope(qq,base,map)
 assert.equal(q.scope,'preset:qq-girlfriend');assert.deepEqual(q.legacyScopes,[]);assert.equal(q.repoRoot,null)
 assert.equal(q.gitSha,null);assert.equal(q.branch,'*')
 assert.deepEqual(presetMemoryScope(main,base,map),base)
 assert.notEqual(presetMemoryScope({header:{cwd:'/same',agentPreset:'constructor'}},base,map).scope,base.scope)
 assert.equal(base.scope,'main-graph')
})
