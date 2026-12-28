// Close look at outlines: develop one photo, park the lens at each end of its travel, save the rendered frame.
import { launch } from './browser.mjs'
const [out, f, n, q = ''] = process.argv.slice(2); setTimeout(() => { console.log(n, 'TIMED OUT'); process.exit(1) }, 45000)
const b = await launch([]), p = await b.newPage(), w = ms => new Promise(q => setTimeout(q, ms)); await p.setViewport({ width: 700, height: 1100, deviceScaleFactor: 1.5 }); await p.goto('http://127.0.0.1:4180/' + q); await (await p.$('#pick')).uploadFile(f)
await p.waitForFunction('__state().mode==="view"', { timeout: 40000, polling: 100 }); const z = []
for (const [k, js] of [['l', '__set.motion="Reframe";__want.x=-.045;0'], ['r', '__want.x=.045;0'], ['v', '__want.x=0;__set.motion="Vertigo";0'], ['w', '__set.motion="Wiggle";0']]) { await p.evaluate(js); await w(900); z.push((await p.evaluate('__state().zoom')).toFixed(3)); await (await p.$('#vf')).screenshot({ path: `${out}/e${n}_${k}.png` }) }
console.log(n, JSON.stringify(await p.evaluate('__times')), 'crop l r vertigo wiggle', z.join(' ')); b.close().catch(() => {}); setTimeout(() => process.exit(0), 800)
