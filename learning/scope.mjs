import {connect} from '../cycle/engine.mjs'
import {roleStorage} from '../package/src/roles.js'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const db=new DatabaseSync(':memory:'),roles=roleStorage(db)
roles.put('qq-a',{persona:'stable'})
const auth={allow:'offline-deadline-trial',current:()=>({agentPreset:'qq-a',principal:'a',cwd:'/fixture',chatKey:'private:1'}),read:id=>({at:id,session:'one',pair:['2025-01-01T09:00:00+08:00','2025-01-01T02:00:00Z']}),grade:()=>0}
const a=connect(db,auth);a.observe(1)
assert.equal(a.state().events.length,1)
roles.update('qq-a',{displayName:'edit'},1)
assert.throws(()=>a.state(),/scope changed/)
assert.equal(connect(db,auth).state().events.length,0)
console.log('G1 cosmetic edit: visible events 1 -> 0, old binding rejected')
db.close()
