'use strict';
/* Entirely authored character fixtures; no game scripts, portraits or private MOD data. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), vm = require('node:vm');
const W = require('./native-workspace.js'), X = require('./native-characters.js'), C = require('./core.js'), P = require('./project.js'), N = require('./native-import.js');
const { readZip } = require('./test-state.cjs');
const clone = value => JSON.parse(JSON.stringify(value));
const sourceA = '\ufeff# Authored characters: retain BOM, CRLF, comments and unknown branches\r\ncharacters = {\r\n AAA_alex = {\r\n  name = "Alex Example" # root name\r\n  portraits = { civilian = { large = "GFX_FF_ALEX" small = "GFX_FF_ALEX_SMALL" ff_portrait = keep } army = { large = "GFX_FF_ALEX_ARMY" } ff_custom = { x = yes } }\r\n  country_leader = { ideology = neutrality expire = "1965.1.1.1" traits = { ff_civic # trait comment\r\n } ff_role_probe = root }\r\n  advisor = { slot = political_advisor idea_token = AAA_alex_advisor cost = 150 can_be_fired = yes traits = { ff_economist } allowed = { original_tag = AAA } visible = { always = yes } on_add = { ff_unreviewed = yes } }\r\n  corps_commander = { skill = 3 attack_skill = 2 defense_skill = 3 planning_skill = 4 logistics_skill = 5 traits = { ff_general } ff_army_probe = keep }\r\n  field_marshal = { skill = 4 attack_skill = 3 defense_skill = 4 planning_skill = 5 logistics_skill = 6 traits = { ff_marshal } }\r\n  instance = { allowed = { has_dlc = "Authored A" } name = AAA_ALEX_A country_leader = { ideology = democratic expire = 1970.1.1 traits = { ff_civic } } ff_instance_probe = first }\r\n  instance = { allowed = { has_dlc = "Authored B" } name = AAA_ALEX_B advisor = { slot = theorist idea_token = AAA_alex_theorist cost = 100 traits = {} } ff_instance_probe = second }\r\n  ff_unknown = { country_leader = { ideology = 123 } advisor = { cost = -99 } text = "中文 😀" }\r\n }\r\n AAA_briar = { name = AAA_BRIAR navy_leader = { skill = 2 attack_skill = 3 defense_skill = 4 maneuvering_skill = 5 coordination_skill = 6 traits = { ff_naval } legacy_id = 900001 visible = { always = yes } } }\r\n}\r\nff_root_probe = { retain = yes }\r\n';
const sourceB = '# Authored second country characters\ncharacters={ BBB_bell={name="Bell Example" advisor={slot=political_advisor idea_token=BBB_bell_role cost=75 traits={ff_civic}} country_leader={ideology=democratic traits={}} } }\n';
const historyA = '\ufeff# Authored country appointments; preserve exact CRLF\r\ncapital = 900001\r\nrecruit_character = AAA_alex\r\nactivate_advisor = AAA_alex_advisor\r\npromote_character = { character = AAA_alex ideology = neutrality ff_promotion = keep }\r\n1939.1.1 = { retire_character = AAA_briar ff_date_probe = first }\r\n1939.1.1 = { recruit_character = AAA_briar ff_date_probe = second }\r\nIF = { limit = { recruit_character = not_an_executed_reference has_dlc = "Authored A" } activate_advisor = AAA_alex_theorist }\r\nBBB = { recruit_character = BBB_bell }\r\nff_future = { recruit_character = { opaque = yes } promote_character = invalid }\r\n';
const historyPath = 'history/countries/AAA - Character Example.txt';
const fixtureMap = Object.freeze({
 'common/characters/ff_AAA.txt': sourceA,
 'common/characters/ff_BBB.txt': sourceB,
 [historyPath]: historyA,
 'history/countries/BBB - Character Neighbor.txt': 'capital=900002 recruit_character=BBB_bell activate_advisor=BBB_bell_role promote_character=BBB_bell\n',
 'localisation/english/ff_characters_l_english.yml': '\ufeffl_english:\n AAA_ALEX_A:0 "Alex A"\n AAA_ALEX_B:0 "Alex B"\n AAA_BRIAR:0 "Briar"\n',
 'localisation/simp_chinese/ff_characters_l_simp_chinese.yml': '\ufeffl_simp_chinese:\n AAA_ALEX_A:0 "亚历克斯甲"\n AAA_ALEX_B:0 "亚历克斯乙"\n AAA_BRIAR:0 "布莱尔"\n'
});
function fixtureProject() {
 const r = N.inspectNativeFiles(fixtureMap, { mode: 'workspace', id: 'character_sample', name: 'Authored character workspace', tag: 'AAA' });
 assert.equal(r.ok, true, JSON.stringify(r.errors)); return r.project;
}
const character = (text = sourceA, id = 'AAA_alex') => X.describe(text).characters.find(c => c.id === id);
const role = (text, kind, branch = 0) => character(text).branches[branch].roles.find(r => r.kind === kind).indices;
const report = text => W.inspectFiles([{ id: 'character_probe', path: 'common/characters/ff_AAA.txt', content: text }]);
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }
function runTests() {
 test('all original files load losslessly and expose explicit repeated instances and five roles', () => {
  const p = fixtureProject(), r = W.inspectFiles(p.nativeFiles); assert.equal(r.characters.length, 3); assert.equal(r.ok, true);
  assert.equal(character().branches.length, 3); assert.equal(character().branches[0].roles.length, 4);
  assert.equal(X.describe(sourceA).characters[1].branches[0].roles[0].kind, 'navy_leader');
  for (const f of p.nativeFiles) assert.equal(f.content, fixtureMap[f.path]);
  assert.ok(r.characterWarnings.some(w => w.code === 'character_baseline')); assert.ok(!r.warnings.some(w => w.code.startsWith('character_')));
 });
 test('root and instance names update only their selected value span', () => {
  const c = character(); assert.equal(X.setName(sourceA, c.indices, 'New Alex'), sourceA.replace('"Alex Example"', '"New Alex"'));
  assert.equal(X.setName(sourceA, c.branches[2].indices, 'Alex Variant'), sourceA.replace('name = AAA_ALEX_B', 'name = "Alex Variant"'));
  assert.throws(() => X.setName(sourceA, [0], 'Wrong scope')); for (const bad of ['', '\n', null, {}, 'x'.repeat(513)]) assert.throws(() => X.setName(sourceA, c.indices, bad));
 });
 test('all civilian and army portrait channels edit references and preserve other text', () => {
  let text = sourceA; for (const kind of X.catalogs.portraitKinds) for (const size of X.catalogs.portraitSizes) text = X.setPortrait(text, character(text).indices, kind, size, 'GFX_FF_'+kind+'_'+size);
  assert.ok(text.includes('ff_portrait = keep')); assert.ok(text.includes('ff_custom = { x = yes }')); assert.ok(text.includes('ff_instance_probe = second')); assert.equal(report(text).ok, true);
  assert.throws(() => X.setPortrait(sourceA, character().indices, 'navy', 'large', 'GFX_X'));
 });
 test('every finite role field compiles as native source without changing siblings', () => {
  for (const kind of X.catalogs.roleKinds) {
   const id = kind === 'navy_leader' ? 'AAA_briar' : 'AAA_alex', c = character(sourceA, id), r = c.branches[0].roles.find(r => r.kind === kind);
   let text = sourceA; for (const key of X.catalogs.fields[kind]) text = X.setRoleField(text, r.indices, key, key === 'ideology' ? 'democratic' : key === 'expire' ? '1972.2.29.23' : key === 'slot' ? 'theorist' : key === 'idea_token' ? 'AAA_changed_role' : key === 'can_be_fired' ? 'no' : key === 'cost' ? 175 : 7);
   assert.equal(report(text).ok, true, kind); assert.ok(text.includes('ff_unknown = { country_leader = { ideology = 123 }'));
  }
 });
 test('repeated same-kind roles remain separate and selected role alone is edited or removed', () => {
  const s = sourceA.replace('ff_role_probe = root }', 'ff_role_probe = root } country_leader={ideology=fascism traits={}}');
  const rs = character(s).branches[0].roles.filter(r => r.kind === 'country_leader'); assert.equal(rs.length, 2);
  assert.equal(X.setRoleField(s, rs[1].indices, 'ideology', 'communism'), s.replace('ideology=fascism', 'ideology=communism'));
  const n = W.getNode(s, rs[1].indices); assert.equal(X.removeRole(s, rs[1].indices), s.slice(0,n.start)+s.slice(n.end));
 });
 test('role and character creation retain existing branches while duplicate character IDs fail', () => {
  let s = X.addCharacter(sourceA, 'AAA_new'); const branch = character(s, 'AAA_new').indices;
  for (const kind of X.catalogs.roleKinds) s = X.addRole(s, branch, kind, { ideology: 'neutrality', slot: 'political_advisor', idea_token: 'AAA_new_role' });
  assert.equal(report(s).ok, true); assert.equal(character(s,'AAA_new').branches[0].roles.length,5); assert.ok(s.includes('ff_root_probe = { retain = yes }'));
  assert.throws(() => X.addCharacter(sourceA, 'AAA_alex')); for (const bad of ['__proto__','1bad','x y','x/y','x#y']) assert.throws(() => X.addCharacter(sourceA,bad));
  const fresh = X.addCharacter('# authored empty file\n', 'AAA_first'); assert.equal(X.describe(fresh).characters[0].id,'AAA_first');
 });
 test('trait addition survives trailing comments with BOM and CRLF intact', () => {
  const at = role(sourceA,'country_leader'), next = X.addTrait(sourceA,at,'ff_new');
  const list = W.getNode(next,at).children.find(n=>n.key==='traits'); assert.deepEqual(list.children.map(n=>n.value),['ff_civic','ff_new']);
  assert.ok(next.includes('# trait comment\r\n')); assert.ok(next.startsWith('\ufeff')); assert.ok(!next.replaceAll('\r\n','').includes('\n')); assert.ok(next.includes('ff_role_probe = root')); assert.equal(report(next).ok,true);
  assert.throws(()=>X.addTrait(next,at,'ff_new'));
 });
 test('trait edits and removals use exact list indices and retain untouched comments', () => {
  const at=role(sourceA,'country_leader'), traits=W.getNode(sourceA,at).children.findIndex(n=>n.key==='traits'), item=at.concat(traits,0);
  assert.equal(X.setTrait(sourceA,at,item,'ff_changed'),sourceA.replace('ff_civic # trait comment','ff_changed # trait comment'));
  const n=W.getNode(sourceA,item); assert.equal(X.removeTrait(sourceA,at,item),sourceA.slice(0,n.valueStart)+sourceA.slice(n.valueEnd));
  for(const bad of [null,[],at,at.concat(0)]) {assert.throws(()=>X.setTrait(sourceA,at,bad,'ff_x'));assert.throws(()=>X.removeTrait(sourceA,at,bad));}
 });
 test('missing trait and portrait blocks are added without replacing other definitions', () => {
  const s='characters={AAA_x={name=X advisor={slot=political_advisor idea_token=AAA_role}}} ff_future=yes',at=[0,0,1];
  const t=X.addTrait(s,at,'ff_civic'); assert.equal(report(t).ok,true); const p=X.setPortrait(t,[0,0],'army','small','GFX_FF_SMALL'); assert.ok(p.endsWith(' ff_future=yes')); assert.ok(p.includes('AAA_role'));
 });
 test('finite numbers dates booleans and operators reject invalid source and inputs', () => {
  for(const bad of ['',null,false,{},'0x10','1.5',-1,101,Infinity,'1 # hide']) assert.throws(()=>X.setRoleField(sourceA,role(sourceA,'corps_commander'),'skill',bad));
  for(const bad of ['0000.1.1','1939.2.29','1965.13.1','1965.1.1.24']) assert.throws(()=>X.setRoleField(sourceA,role(sourceA,'country_leader'),'expire',bad));
  assert.throws(()=>X.setRoleField(sourceA,role(sourceA,'advisor'),'can_be_fired',true));
  for(const op of ['>','<','>=','<=','!=','?=']) {const s=sourceA.replace('cost = 150','cost '+op+' 150');assert.equal(report(s).ok,false);assert.throws(()=>X.setRoleField(s,role(s,'advisor'),'cost',10));}
  assert.throws(()=>X.setRoleField(sourceA,role(sourceA,'advisor'),'on_add','yes'));
 });
 test('duplicate scalar fields warn and forms never choose an occurrence silently', () => {
  const s=sourceA.replace('cost = 150','cost=99 cost = 150'); assert.ok(report(s).characterWarnings.some(w=>w.code==='character_ambiguous'));assert.throws(()=>X.setRoleField(s,role(s,'advisor'),'cost',100));
  const n=sourceA.replace('name = "Alex Example"','name=X name = "Alex Example"');assert.throws(()=>X.setName(n,character(n).indices,'Y'));
 });
 test('global character collisions fail and shared advisor tokens retain all candidates', () => {
  const p=fixtureProject();p.nativeFiles.push({id:'dup',path:'common/characters/dup.txt',content:'characters={AAA_alex={name=X}}'});assert.equal(C.validateProject(p).ok,false);
  const q=fixtureProject();q.nativeFiles.find(f=>f.path.includes('ff_BBB')).content=sourceB.replace('BBB_bell_role','AAA_alex_advisor');assert.equal(C.validateProject(q).ok,true);const r=W.inspectFiles(q.nativeFiles),shared=r.characterWarnings.find(w=>w.code==='character_ambiguous'&&w.candidates?.length===2);assert.ok(shared);assert.deepEqual(shared.candidates.map(c=>c.id),['AAA_alex','BBB_bell']);const ref=r.characterReferences.find(r=>r.command==='activate_advisor'&&r.id==='AAA_alex_advisor');assert.equal(ref.candidates.length,2);const deps=JSON.parse(C.compileProject(q).files['focus_forge_'+q.id+'/focus-forge-dependencies.json']);assert.equal(deps.characterReferences.find(r=>r.command==='activate_advisor'&&r.id==='AAA_alex_advisor').candidates.length,2);
 });
 test('history selectors preserve repeated dates uppercase IF and TAG identities but leave limit unknown blocks opaque', () => {
  const scopes=X.historyScopes(historyA,historyPath);assert.equal(scopes.length,5);assert.equal(scopes.filter(s=>s.label.includes('1939.1.1')).length,2);assert.equal(scopes.find(s=>s.label.includes('BBB')).tag,'BBB');
  assert.ok(!scopes.some(s=>s.label.includes('limit')||s.label.includes('ff_future')));assert.throws(()=>X.addHistoryReference(historyA,historyPath,[999],'recruit_character','AAA_x'));
  const dated=scopes.find(s=>s.label.includes('1939.1.1')); const next=X.addHistoryReference(historyA,historyPath,dated.indices,'recruit_character','AAA_alex');assert.ok(next.includes('ff_date_probe = second'));assert.ok(next.includes('not_an_executed_reference'));
 });
 test('all five country commands use character IDs or advisor idea_tokens as distinct references', () => {
  let s='capital=900001\n';for(const cmd of X.catalogs.commands)s=X.addHistoryReference(s,historyPath,[],cmd,cmd.includes('advisor')?'AAA_alex_advisor':'AAA_alex',cmd==='promote_character'?'neutrality':'');
  const p=fixtureProject();p.nativeFiles.find(f=>f.path===historyPath).content=s;assert.equal(C.validateProject(p).ok,true);const refs=W.inspectFiles(p.nativeFiles).characterReferences.filter(r=>r.path===historyPath);assert.equal(refs.length,5);
  assert.throws(()=>X.addHistoryReference(s,historyPath,[],'recruit_character','AAA_alex'));assert.throws(()=>X.addHistoryReference(s,historyPath,[],'activate_advisor','AAA_x','democratic'));
 });
 test('promotion preserves absent ideology argument and deletes explicitly empty ideology only', () => {
  const index=W.parseScript(historyA).findIndex(n=>n.key==='promote_character'),at=[index];
  assert.equal(X.setHistoryReference(historyA,historyPath,[],at,'AAA_briar'),historyA.replace('promote_character = { character = AAA_alex','promote_character = { character = AAA_briar'));
  const next=X.setHistoryReference(historyA,historyPath,[],at,'AAA_alex','');const block=W.getNode(next,at);assert.ok(!block.children.some(n=>n.key==='ideology'));assert.ok(next.includes('ff_promotion = keep'));
  const set=X.setHistoryReference(next,historyPath,[],at,'AAA_alex','democratic');assert.equal(W.getNode(set,at).children.find(n=>n.key==='ideology').value,'democratic');
 });
 test('history edit remove and scalar promotion conversion retain every other statement', () => {
  const i=W.parseScript(historyA).findIndex(n=>n.key==='recruit_character'),n=W.getNode(historyA,[i]);assert.equal(X.setHistoryReference(historyA,historyPath,[],[i],'AAA_briar'),historyA.replace('recruit_character = AAA_alex','recruit_character = AAA_briar'));
  assert.equal(X.removeHistoryReference(historyA,historyPath,[],[i]),historyA.slice(0,n.start)+historyA.slice(n.end));
  const s='promote_character=AAA_alex # retain\n',next=X.setHistoryReference(s,historyPath,[],[0],'AAA_alex','neutrality');assert.ok(next.includes('ideology = neutrality'));assert.ok(next.includes('# retain\n'));
 });
 test('ambiguous promotion blocks current export while external definitions remain declared dependencies', () => {
  const p=fixtureProject(),f=p.nativeFiles.find(f=>f.path===historyPath);f.content=f.content.replace(' ideology = neutrality ff_promotion',' ff_promotion');assert.equal(C.validateProject(p).ok,false);assert.throws(()=>C.compileProject(p));
  f.content=historyA+'recruit_character=AAA_external\nactivate_advisor=AAA_external_role\n';assert.equal(C.validateProject(p).ok,true);assert.ok(W.inspectFiles(p.nativeFiles).characterWarnings.some(w=>w.message.includes('AAA_external_role')));
 });
 test('known character references reject comparison and non-promotion block syntax', () => {
  for(const cmd of X.catalogs.commands)for(const op of ['>','<','>=','<=','!=','?=']) {const p=fixtureProject();p.nativeFiles.find(f=>f.path===historyPath).content=cmd+op+'AAA_alex';assert.equal(C.validateProject(p).ok,false);}
  const p=fixtureProject();p.nativeFiles.find(f=>f.path===historyPath).content='activate_advisor={character=AAA_alex}';assert.equal(C.validateProject(p).ok,false);
 });
 test('malformed leader role with promotion returns diagnostics preserves JSON draft and blocks current export', () => {
   for(const invalid of ['country_leader = yes','country_leader > { ideology = neutrality }','country_leader = rgb { 1 2 3 }']) {
    const p=fixtureProject(),f=p.nativeFiles.find(f=>f.path.includes('ff_AAA'));f.content='characters={AAA_alex={name=X '+invalid+'}}';
    p.nativeFiles.find(f=>f.path===historyPath).content='promote_character=AAA_alex';
    const r=W.inspectFiles(p.nativeFiles);assert.equal(r.ok,false);assert.ok(r.errors.some(e=>e.code==='native_semantic'&&e.message.includes('普通块')));
    assert.equal(C.validateProject(p).ok,false);const doc=P.newDocument(p);assert.deepEqual(P.importDocument(clone(doc)).project,p);assert.throws(()=>C.compileProject(p));
    assert.equal(N.inspectNativeFiles(Object.fromEntries(p.nativeFiles.map(f=>[f.path,f.content])),{mode:'workspace'}).ok,false);
   }
  });
 test('opaque variables and unknown role-extension blocks survive without guessed evaluation', () => {
  const s=sourceA.replace('cost = 150','cost = @advisor_cost');const r=report(s);assert.equal(r.ok,true);assert.ok(r.characterWarnings.some(w=>w.code==='character_opaque'));assert.ok(s.includes('advisor = { cost = -99 }'));
 });
 test('project save restore UID identity and whole-file merge semantics are unchanged', () => {
  const p=fixtureProject(),base=P.newDocument(p),edit=clone(p);edit.nativeFiles[0].content=X.setName(edit.nativeFiles[0].content,character(edit.nativeFiles[0].content).indices,'Saved name');const doc=P.reconcileDocument(base,edit);assert.deepEqual(P.importDocument(clone(doc)),doc);assert.deepEqual(doc.identities.nativeFiles,base.identities.nativeFiles);
  const other=clone(p);other.nativeFiles[0].content=X.setRoleField(sourceA,role(sourceA,'advisor'),'cost',200);const plan=P.planMerge(base,doc,P.reconcileDocument(base,other));assert.ok(plan.conflicts.some(c=>c.kind==='nativeFile'));
 });
 test('character warnings profile and references reach compilation metadata', () => {
  const p=fixtureProject(),out=C.compileProject(p),root='focus_forge_'+p.id;assert.ok(C.validateProject(p).warnings.some(w=>w.code==='character_baseline'));
  const marker=JSON.parse(out.files[root+'/focus-forge-character-workspace.json']),deps=JSON.parse(out.files[root+'/focus-forge-dependencies.json']);assert.equal(marker.validationProfile,'character-role-v1');assert.equal(marker.files.length,4);assert.equal(marker.engineVerified,false);assert.equal(deps.characters.length,3);assert.ok(deps.characterReferences.some(r=>r.id==='AAA_alex_advisor'));assert.equal(deps.engineVerified,false);
 });
 test('actual ZIP CRC map import re-edit re-export preserves unknown bytes', () => {
  const p=fixtureProject(),f=p.nativeFiles.find(f=>f.path.includes('ff_AAA'));f.content=X.setName(sourceA,character().indices,'Roundtrip name');const out=C.compileProject(p),map=readZip(Buffer.from(C.zipStore(out.files)));assert.deepEqual(map,out.files);const r=N.inspectNativeFiles(map);assert.equal(r.ok,true,JSON.stringify(r.errors));assert.deepEqual(r.project,p);
  const target=r.project.nativeFiles.find(x=>x.id===f.id);target.content=X.setRoleField(target.content,role(target.content,'advisor'),'cost',176);const again=N.inspectNativeFiles(readZip(Buffer.from(C.zipStore(C.compileProject(r.project).files))));assert.equal(again.ok,true);assert.deepEqual(again.project,r.project);assert.ok(target.content.includes('ff_instance_probe = second'));
 });
 test('current marker missing modified native changed and extra files all fail exact package verification', () => {
  const p=fixtureProject(),root='focus_forge_'+p.id,out=C.compileProject(p).files;for(const mutate of [f=>delete f[root+'/focus-forge-character-workspace.json'],f=>f[root+'/focus-forge-character-workspace.json']+=' ',f=>f[root+'/common/characters/ff_AAA.txt']+='\n# tampered',f=>f[root+'/common/characters/extra.txt']='characters={}']) {const map=clone(out);mutate(map);assert.equal(N.inspectNativeFiles(map).ok,false);}
 });
 test('invalid character source persists as complete JSON draft and blocks export and native workspace import', () => {
  const p=fixtureProject(),f=p.nativeFiles.find(f=>f.path.includes('ff_AAA'));f.content=f.content.replace('cost = 150','cost = -1');const doc=P.newDocument(p);assert.deepEqual(P.importDocument(clone(doc)).project,p);assert.equal(C.validateProject(p).ok,false);assert.throws(()=>C.compileProject(p));assert.equal(N.inspectNativeFiles(Object.fromEntries(p.nativeFiles.map(f=>[f.path,f.content])),{mode:'workspace'}).ok,false);
 });
 test('browser UMD character adapter loads without CommonJS cycles', () => {
  const ctx=vm.createContext({TextEncoder});for(const file of ['native-states.js','native-characters.js','native-workspace.js','core.js','native-import.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,file),'utf8'),ctx,{filename:file});assert.equal(vm.runInContext('FocusForgeNative.inspectNativeFiles('+JSON.stringify(fixtureMap)+',{mode:"workspace"}).ok',ctx),true);
 });
 test('Unicode dotted hyphenated and decomposed IDs retain exact code points through create recruit save and ZIP reimport', () => {
  const ids=['AAA_Élan.v-1','AAA_E\u0301lan.v-1','示例_人物.甲-1','\u{10400}_example'],p=fixtureProject(),f=p.nativeFiles.find(f=>f.path==='common/characters/ff_AAA.txt'),h=p.nativeFiles.find(f=>f.path===historyPath);
  for(const escaped of ids){const id=JSON.parse('"'+escaped+'"');assert.equal(X.validId(id),true);f.content=X.addCharacter(f.content,id);h.content=X.addHistoryReference(h.content,h.path,[],'recruit_character',id);assert.ok(X.describe(f.content).characters.some(c=>c.id===id));assert.ok(h.content.includes('recruit_character = '+id));}
  assert.equal(X.describe(f.content).characters.filter(c=>c.id.normalize('NFC')==='AAA_Élan.v-1').length,2);const doc=P.newDocument(p);assert.deepEqual(P.importDocument(clone(doc)).project,p);const out=C.compileProject(p),imported=N.inspectNativeFiles(readZip(Buffer.from(C.zipStore(out.files))));assert.equal(imported.ok,true,JSON.stringify(imported.errors));assert.deepEqual(imported.project,p);
  const added=ids.map(x=>JSON.parse('"'+x+'"'));for(const id of added)assert.ok(imported.project.nativeFiles.find(f=>f.path===historyPath).content.includes(id));for(const bad of ['',null,{},'1x','x y','x/y','x#y','x\u202Ey','x\u200Dy','x😀','a'.repeat(129),'constructor','__proto__'])assert.equal(X.validId(bad),false,String(bad));
 });
 test('advisor decimal costs retain their native spelling and reject coercion separators and overflow', () => {
  const at=role(sourceA,'advisor');for(const value of ['50.000','100.000','1.5','.25','0.0000001','1000000.000']){const next=X.setRoleField(sourceA,at,'cost',value);assert.equal(next,sourceA.replace('cost = 150','cost = '+value));assert.equal(report(next).ok,true);}
  assert.ok(X.setRoleField(sourceA,at,'cost',1e-7).includes('cost = 0.0000001'));for(const bad of [true,false,null,{},[],NaN,Infinity,'0x10','1e2','1,5','1_000','1000000.001','-0.1','1 # hide','1\nfoo=yes'])assert.throws(()=>X.setRoleField(sourceA,at,'cost',bad));
 });
 test('comma or variable trait lists remain opaque and every form mutation is atomic', () => {
  for(const value of ['ff_civic, ff_other','ff_civic , ff_other','ff_civic @extra']){const source=sourceA.replace('ff_civic # trait comment',value+' # trait comment'),at=role(source,'country_leader'),index=W.getNode(source,at).children.findIndex(n=>n.key==='traits');const r=report(source);assert.equal(r.ok,true);assert.ok(r.characterWarnings.some(w=>w.code==='character_opaque'));for(const act of [()=>X.addTrait(source,at,'ff_new'),()=>X.setTrait(source,at,at.concat(index,0),'ff_changed'),()=>X.removeTrait(source,at,at.concat(index,0))])assert.throws(act);assert.ok(source.includes(value+' # trait comment'));const p=fixtureProject();p.nativeFiles.find(f=>f.path==='common/characters/ff_AAA.txt').content=source;const out=C.compileProject(p),back=N.inspectNativeFiles(readZip(Buffer.from(C.zipStore(out.files))));assert.equal(back.ok,true,JSON.stringify(back.errors));assert.deepEqual(back.project,p);}
 });
 test('shared advisor candidates keep role and instance identity without inferring mutual exclusion', () => {
  const p=fixtureProject(),f=p.nativeFiles.find(f=>f.path==='common/characters/ff_AAA.txt');f.content=f.content.replace('AAA_alex_theorist','AAA_alex_advisor');const r=W.inspectFiles(p.nativeFiles),ref=r.characterReferences.find(x=>x.command==='activate_advisor'&&x.id==='AAA_alex_advisor');assert.equal(r.ok,true);assert.equal(ref.candidates.length,2);assert.notDeepEqual(ref.candidates[0].indices,ref.candidates[1].indices);assert.deepEqual(ref.candidates.map(x=>x.id),['AAA_alex','AAA_alex']);assert.ok(ref.candidates.every(x=>x.conditional));const original=f.content,out=C.compileProject(p),back=N.inspectNativeFiles(readZip(Buffer.from(C.zipStore(out.files))));assert.equal(back.ok,true);assert.equal(back.project.nativeFiles.find(f=>f.id===ref.candidates[0].fileId).content,original);
 });
 test('new Unicode native keys are separate from stable file IDs and AST renames guard delimiters', () => {
  const source='characters={AAA_original={name=X}}',next=W.renameNode(source,[0,0],'AAA_Élan.v-1');assert.equal(next,'characters={AAA_Élan.v-1={name=X}}');for(const key of ['x y','x/y','x#y','x"y','x=y'])assert.throws(()=>W.renameNode(source,[0,0],key));const p=fixtureProject();p.nativeFiles[0].id='人物文件';assert.equal(C.validateProject(p).ok,false);
 });
 test('actual 0.4 historical package stays byte-identical and revalidates intact character drafts', () => {
  const old=JSON.parse(fs.readFileSync(path.join(__dirname,'test-fixtures/characters-legacy-v040.json'),'utf8'));assert.equal(old.sourceCommit,'9c88c2dee4d9635563103d1c490df5e21c579097');assert.equal(crypto.createHash('sha256').update(C.zipStore(old.files)).digest('hex'),old.zipSha256);assert.deepEqual(C.statePackageForVerification(old.project).files,old.files);
  const imported=N.inspectNativeFiles(old.files);assert.equal(imported.ok,true,JSON.stringify(imported.errors));assert.deepEqual(imported.project,old.project);assert.ok(imported.warnings.some(w=>w.code==='legacy_character_revalidation'));assert.equal(C.validateProject(imported.project).ok,false);assert.throws(()=>C.compileProject(imported.project));const altered=clone(old.files);altered['focus_forge_'+old.project.id+'/common/characters/ff_AAA.txt']+='\n# tampered';assert.equal(N.inspectNativeFiles(altered).ok,false);
 });
}
if(require.main===module){runTests();console.log(JSON.stringify({passed,engineVerified:false}));if(process.argv.includes('--write-example')){const file=path.join(__dirname,'examples','character-workspace.focus-forge.json');fs.writeFileSync(file,JSON.stringify(P.newDocument(fixtureProject()),null,2)+'\n',{flag:'wx'});console.log('Authored character example written');}}
module.exports={fixtureMap,fixtureProject,sourceA,sourceB,historyA,historyPath,character,role,readZip,runTests};
