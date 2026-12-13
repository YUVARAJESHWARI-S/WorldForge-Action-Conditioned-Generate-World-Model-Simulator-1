import assert from 'node:assert'
import { run, initial } from './src/commands.js'
const go = (c, s = initial) => run(c, s).state
assert(!go('hide humans').visible.includes('visitor'))
assert(!go('Hide animals').visible.includes('fox'))
assert(go('show horses', { ...initial, visible: [] }).visible.includes('horse'))
assert.equal(go('show birds', { ...initial, visible: [] }).visible.length, 3)
assert.equal(go('Change climate to rainy').weather, 'rain')
assert.equal(go('Create a thunderstorm').weather, 'storm')
assert.equal(go('Stop rain').weather, 'sunny')
assert.equal(go('Set time to midnight').hour, 0)
assert.equal(go('Change to daytime').hour, 12)
assert.equal(go('show chennai city').focus, 'view:city')
assert.equal(go('show temple').focus, 'view:temple')
for (const p of ['mall', 'bus stand', 'police', 'it park', 'school']) assert.equal(go('show ' + p).focus, 'view:' + p)
const { validate } = await import('./src/worldmodel.js')
assert.equal(validate({ weather: 'sunny', hour: 9, visible: [], focus: 'hospital', msg: '' }, initial).state.focus, 'view:hospital')
console.log('All command tests passed')
