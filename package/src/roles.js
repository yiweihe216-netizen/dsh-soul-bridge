import {createHash} from 'node:crypto'
// Per-agent-preset role records (local fork addition, 2026-12-18).
// The original upstream Bridge has one profile-wide persona core. This module
// adds an explicit, separate role store for consumers such as @local/qq-bridge.
// It is intentionally additive: existing bridge_* tables and commands keep
// their original meaning for the main assistant.

export const QQ_ROLE = 'qq-girlfriend'

export function presetOf(session) {
  const raw = String(session?.header?.agentPreset ?? '').trim()
  if (!raw || raw === 'standard' || raw === 'default') return null
  // Keep legacy ASCII keys. The colon is outside the legacy alphabet.
  if (/^[A-Za-z0-9_-]{1,64}$/.test(raw)) return raw
  return 'v2:'+createHash('sha256').update(raw,'utf16le').digest('hex')
}

/** Role namespace for the main assistant versus preset-bound sessions. */
export function roleForSession(session) {
  const preset = presetOf(session)
  return preset ? `preset:${preset}` : 'main'
}

const parseJson = (text, fallback) => {
  try { return JSON.parse(text) } catch { return fallback }
}
const clone = value => value === undefined ? undefined : parseJson(JSON.stringify(value), value)
const safeRole = value => {
  const role = String(value ?? '').trim()
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(role)) throw new Error('角色名需为 1–64 位字母、数字、下划线或连字符')
  return role
}

/**
 * Small JSON-document store for a separate companion persona. Only the patched
 * QQ bridge writes the `qq-girlfriend` record; the main Bridge core stays in
 * bridge_traits(space='profile').
 */
export function roleStorage(db, { now = Date.now } = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS bridge_roles(
      role TEXT PRIMARY KEY,
      agent_preset TEXT NOT NULL DEFAULT '',
      display_name TEXT NOT NULL DEFAULT '',
      persona TEXT NOT NULL DEFAULT '',
      examples TEXT NOT NULL DEFAULT '',
      output_contract TEXT NOT NULL DEFAULT '',
      worldbook_json TEXT NOT NULL DEFAULT '{}',
      soul_state_json TEXT NOT NULL DEFAULT '{}',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      revision INTEGER NOT NULL DEFAULT 1,
      created INTEGER NOT NULL,
      updated INTEGER NOT NULL
    )
  `)
  function decode(row) {
    if (!row) return null
    return {
      role: row.role,
      agentPreset: row.agent_preset,
      displayName: row.display_name,
      persona: row.persona,
      examples: row.examples,
      outputContract: row.output_contract,
      worldbook: parseJson(row.worldbook_json, {}),
      soulState: parseJson(row.soul_state_json, {}),
      metadata: parseJson(row.metadata_json, {}),
      revision: Number(row.revision),
      created: Number(row.created),
      updated: Number(row.updated),
    }
  }
  function get(role) {
    return decode(db.prepare('SELECT * FROM bridge_roles WHERE role=?').get(safeRole(role)))
  }
  function atomic(fn) {
    db.exec('SAVEPOINT bridge_role_change')
    try { const value=fn(); db.exec('RELEASE bridge_role_change'); return value }
    catch(e) { db.exec('ROLLBACK TO bridge_role_change; RELEASE bridge_role_change'); throw e }
  }
  db.exec(`CREATE TABLE IF NOT EXISTS bridge_role_events(event INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT NOT NULL, revision INTEGER NOT NULL, action TEXT NOT NULL, at INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS bridge_role_events_role ON bridge_role_events(role,event);`)
  function history(role) {return db.prepare('SELECT event, revision, action, at FROM bridge_role_events WHERE role=? ORDER BY event DESC LIMIT 50').all(safeRole(role))}
  function record(role, input, expected) {
    const key = safeRole(role)
    const previous = db.prepare('SELECT revision, created, agent_preset FROM bridge_roles WHERE role=?').get(key)
    if ((previous?.revision ?? 0) !== expected) {
      throw Object.assign(new Error('Role revision mismatch. Reload and reconcile before saving.'),{code:'ROLE_CONFLICT'})
    }
    const at = now()
    const record = {
      agentPreset: String(input.agentPreset ?? previous?.agent_preset ?? key).slice(0, 160),
      displayName: String(input.displayName ?? '').slice(0, 160),
      persona: typeof input.persona === 'string' ? input.persona : '',
      examples: typeof input.examples === 'string' ? input.examples : '',
      outputContract: typeof input.outputContract === 'string' ? input.outputContract : '',
      worldbook: input.worldbook && typeof input.worldbook === 'object' ? clone(input.worldbook) : {},
      soulState: input.soulState && typeof input.soulState === 'object' ? clone(input.soulState) : {},
      metadata: input.metadata && typeof input.metadata === 'object' ? clone(input.metadata) : {},
    }
    db.prepare(`INSERT INTO bridge_roles(
      role,agent_preset,display_name,persona,examples,output_contract,worldbook_json,soul_state_json,metadata_json,revision,created,updated
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(role) DO UPDATE SET
      agent_preset=excluded.agent_preset, display_name=excluded.display_name,
      persona=excluded.persona, examples=excluded.examples, output_contract=excluded.output_contract,
      worldbook_json=excluded.worldbook_json, soul_state_json=excluded.soul_state_json,
      metadata_json=excluded.metadata_json, revision=excluded.revision, updated=excluded.updated`)
      .run(key, record.agentPreset, record.displayName, record.persona, record.examples, record.outputContract,
        JSON.stringify(record.worldbook), JSON.stringify(record.soulState), JSON.stringify(record.metadata),
        previous ? Number(previous.revision) + 1 : 1, previous ? Number(previous.created) : at, at)
    const saved=get(key)
    db.prepare('INSERT INTO bridge_role_events(role,revision,action,at) VALUES(?,?,?,?)').run(key,saved.revision,previous?'update':'create',at)
    return saved
  }
  function put(role, input={}, expected=0) {return atomic(()=>record(role,input,expected))}
  /** Merge top-level fields; caller supplies the complete new object for each replaced field. */
  function update(role, patch = {}, expected) {
    return atomic(()=>{
      const current = get(role) || { role }
      const { revision: _r, created: _c, updated: _u, ...base } = current
      return record(role, { ...base, ...patch }, expected)
    })
  }
  function list() {
    return db.prepare('SELECT role,agent_preset,display_name,revision,updated FROM bridge_roles ORDER BY role').all()
      .map(row => ({ role: row.role, agentPreset: row.agent_preset, displayName: row.display_name, revision: Number(row.revision), updated: Number(row.updated) }))
  }
  return { get, put, update, list, history }
}

// Keep graph scope, repo axioms and branch lineage separate for designated presets.
export function presetMemoryScope(session, git, mapping) {
  const preset=presetOf(session)
  if(!preset)return git
  const raw=String(session.header.agentPreset).trim()
  const configured=mapping && Object.hasOwn(mapping,raw) ? mapping[raw] : null
  // Only canonical mappings can reuse a preset scope. Never alias another preset.
  const canonical='preset:'+preset
  const scope=configured===canonical ? configured : 'preset:auto:'+createHash('sha256').update(raw,'utf16le').digest('hex')
  return {...git,scope,legacyScopes:[],branch:'*',gitSha:null,repoRoot:null}
}
