import fs from 'node:fs'
import { initial } from './src/commands.js'
import { step, llmStep } from './src/worldmodel.js'
const cases = [['make it rainy','weather','rain'],['start heavy rain','weather','heavy'],['create a thunderstorm','weather','storm'],['make the forest foggy','weather','fog'],['change weather to snowy','weather','snow'],['make it sunny','weather','sunny'],['set time to midnight','hour',0],['make it sunset','hour',18],['make it sunrise','hour',6],['change to daytime','hour',12],['wait 3 hours','hour',15],['hide humans','n',5],['hide animals','n',2],['I want to see snowfall','weather','snow'],['let the sun go down','hour',18],['the sky opens up and pours','weather','heavy'],['send the people home','n',5],['it is getting chilly, flakes are falling','weather','snow']]
const key = process.env.ANTHROPIC_API_KEY
let out = '# Model evaluation results\n\nStarting state: sunny, 12:00, all 7 groups visible. Cases include paraphrases.\n'
for (const [name, fn] of [['Local rules', step], ...(key ? [['LLM', (s, a) => llmStep(s, a, key)]] : [])]) {
  let pass = 0; const fail = []
  for (const [a, f, want] of cases) {
    try { const s = (await fn(initial, a)).state; (f === 'n' ? s.visible.length : s[f]) === want ? pass++ : fail.push(a) } catch { fail.push(a) }
  }
  out += `\n## ${name}: ${pass}/${cases.length} (${Math.round(pass / cases.length * 100)}%)\nFailed: ${fail.join('; ') || 'none'}\n`
}
if (!key) out += '\nLLM mode was not evaluated (no API key). Set ANTHROPIC_API_KEY and run `npm run eval`.\n'
fs.writeFileSync('evaluation/results.md', out); console.log(out)
