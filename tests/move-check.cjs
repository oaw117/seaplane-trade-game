// Run with the preview server up: npm run build && npx vite preview --port 4173, then npm run check:move
// Regression check: fly by tapping, in several real situations. Exits non-zero on failure.
const { chromium, devices } = require('playwright');
const URL = process.env.URL || 'http://localhost:4173/';
(async()=>{
  const b = await chromium.launch(); const errs=[]; let fails=0;
  for (const mode of ['mouse','touch']) {
    const ctx = await b.newContext(mode==='touch' ? { ...devices['Pixel 7'] } : { viewport: {width:1200,height:800} });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(mode+': '+e.message));
    await p.goto(URL);
    const click = async (sel) => { await p.locator(sel).click({force:true}); };
    await click('#btn-shy'); await p.waitForTimeout(300); await click('#btn-guide-close'); await p.waitForTimeout(800);
    const vw = p.viewportSize();
    const tap = async (x,y) => { if (mode==='touch') await p.touchscreen.tap(x,y); else await p.mouse.click(x,y); };
    const state = () => p.evaluate(()=>{const sc=window.game.scene.getScene('SeaMap'); return {x:sc.s.x,y:sc.s.y,t:!!sc.target,d:sc.s.dockedAt, fuel: sc.s.fuel, chart: sc.chartOpen, ev: sc.eventOpen}});
    // pick a hop in open water, well away from any town or pier, so it can't count as a landing
    const pickOffset = (pref) => p.evaluate(([vw, pref]) => {
      const sc = window.game.scene.getScene('SeaMap'); const cam = sc.cameras.main;
      const cands = [pref, [130,-80], [-130,-80], [130,90], [-130,90], [0,-140], [0,140], [150,0], [-150,0]];
      for (const [dx, dy] of cands) {
        const w = cam.getWorldPoint(vw.width/2+dx, vw.height/2+dy);
        const far = [...sc.harborLabels.keys()].every(id => { const h = sc.harborLabels.get(id); const d = sc.dockPoint({id, x:h.x, y:h.y-34});
          return Math.hypot(w.x-h.x, w.y-h.y+34) > 200 && Math.hypot(w.x-d.x, w.y-d.y) > 200; });
        if (far) return [dx, dy];
      }
      return pref;
    }, [vw, pref]);
    const hop = async (label, pdx, pdy) => {
      const [dx, dy] = await pickOffset([pdx, pdy]);
      const before = await state();
      const want = await p.evaluate(([x,y])=>{const c=window.game.scene.getScene('SeaMap').cameras.main; const w=c.getWorldPoint(x,y); return [w.x,w.y];}, [vw.width/2+dx, vw.height/2+dy]);
      await tap(vw.width/2+dx, vw.height/2+dy);
      // random sea events can pop up mid-flight: answer them like a player would
      for (let k = 0; k < 6; k++) {
        await p.waitForTimeout(500);
        if (await p.isVisible('#event')) { console.log('  (answered a sea event)'); await p.locator('#event button').first().click(); }
      }
      const after = await state();
      const moved = Math.hypot(after.x-before.x, after.y-before.y);
      const off = Math.hypot(after.x-want[0], after.y-want[1]);
      const ok = moved > 20 && (after.d || off < 5) && !after.t;
      if (!ok) fails++;
      console.log(`${ok?'PASS':'FAIL'} ${mode} ${label}: moved ${moved.toFixed(0)}, ${after.d ? 'docked '+after.d : 'off target by '+off.toFixed(1)}, still flying ${after.t}`);
    };
    await click('#btn-takeoff'); await p.waitForTimeout(900);
    await hop('first hop', 90, -90);
    await hop('second hop', -100, 60);
    // chart open and close, then fly
    await click('#btn-chart'); await p.waitForTimeout(500); await click('#btn-chart'); await p.waitForTimeout(500);
    await hop('after chart', 0, 120);
    // land at home, look at the chart from the docks, take off again
    await p.evaluate(()=>{const sc=window.game.scene.getScene('SeaMap'); const h=sc.harborLabels.get('halcyon'); sc.onTap(h.x, h.y-34);});
    await p.waitForTimeout(5000);
    const dk = await state(); console.log(mode, 'docked at', dk.d);
    if (dk.d) {
      await click('#btn-docks-chart'); await p.waitForTimeout(600); await click('#btn-chart'); await p.waitForTimeout(1500);
      await click('#btn-takeoff'); await p.waitForTimeout(900);
      await hop('after docks and chart', 100, 100);
    } else { fails++; console.log('FAIL could not dock'); }
    await ctx.close();
  }
  if (errs.length) { console.log('ERRORS', errs); fails++; }
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
