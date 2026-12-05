// Real wheel/touch regression checks. Run against an isolated local QA server.
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
let chromium;
for (const entry of [process.env.PLAYWRIGHT_PATH, 'playwright', path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')].filter(Boolean)) {
  try { ({chromium} = require(entry)); break; } catch {}
}
if (!chromium) throw new Error('Playwright is required; set PLAYWRIGHT_PATH to its installed location.');
const demo = Boolean(process.env.DEMO_URL);
const root = process.env.DEMO_URL || process.env.QA_URL || 'http://127.0.0.1:5191';
const selector = demo ? '.screens iframe' : '.qa-phone iframe';
const scenarios = process.env.QA_SCENARIOS?.split(',') || ['bar-pair-dice-solo','bar-pair-dice-room','bar-pair-all', 'bar-pair-magic-couple', 'bar-pair-room-shell', 'bar-pair-magic-room', 'bar-pair-shell-solo'];
const chrome = process.env.CHROME_PATH || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined);

(async () => {
  const browser = await chromium.launch({headless:true, ...(chrome ? {executablePath:chrome} : {})});
  try {
    for (const width of [1280, 390, 320]) {
      const mobile = width !== 1280;
      const ctx = await browser.newContext({viewport:{width,height:740},isMobile:mobile,hasTouch:mobile});
      const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      for (const scenario of scenarios) {
        await page.goto(root + (demo ? '/demo.html?' : '/__pair-lab?') + 'scenario=' + scenario);
        const iframe = page.locator(selector).first();
        const frame = await (await iframe.elementHandle()).contentFrame();
        await frame.getByRole('button',{name:'메뉴판 열고 시간 연장',exact:true}).waitFor();
        // Give the host room in both directions without changing any app styles.
        await page.evaluate(() => {for (const where of ['afterbegin','beforeend']) document.body.insertAdjacentHTML(where,'<div data-scroll-test-spacer style="height:600px;pointer-events:none"></div>');});
        const stats = async () => ({outer:await page.evaluate(() => scrollY),inner:await frame.locator('.app').evaluate(e => e.scrollTop)});
        const prepare = async bottom => {
          await frame.locator('.app').evaluate((e,b) => e.scrollTop = b ? e.scrollHeight : 0,bottom);
          await iframe.evaluate(e => {const r=e.getBoundingClientRect();scrollTo(0,scrollY+r.top-30);});
          await page.waitForTimeout(100);
        };
        const canvas = () => frame.locator(['bar-pair-magic-room','bar-pair-room-shell','bar-pair-dice-room'].includes(scenario) ? '.secret-canvas' : '.bar-scene-canvas');
        const point = async () => {const r=await canvas().boundingBox();return {x:Math.round(r.x+r.width-12),y:Math.round(Math.max(180,Math.min(490,r.y+r.height*.45)))};};
        const swipe = async dy => {
          const {x,y}=await point();
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
          for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+dy*i/12}]});await page.waitForTimeout(12);}
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          await page.waitForTimeout(280);
        };
        const wheel = async dy => {const {x,y}=await point();await page.mouse.move(x,y);await page.mouse.wheel(0,dy);await page.waitForTimeout(280);};
        for (const bottom of [false,true]) {
          await prepare(bottom);const before=await stats();await wheel(bottom?250:-250);const after=await stats();
          assert.ok(bottom ? after.outer>before.outer : after.outer<before.outer,`${width} ${scenario} wheel boundary ${JSON.stringify({before,after})}`);
          if(mobile){await prepare(bottom);const before=await stats();await swipe(bottom?-160:160);const after=await stats();assert.ok(bottom?after.outer>before.outer:after.outer<before.outer,`${width} ${scenario} touch boundary ${JSON.stringify({before,after})}`);}
        }
        if(mobile){
          await prepare(false);const before=await stats();await swipe(-160);const down=await stats();await swipe(160);const up=await stats();
          assert.ok(down.inner>before.inner||down.outer>before.outer,`${scenario} touch down ${JSON.stringify({before,down,up})}`);
          assert.ok(up.inner<down.inner||up.outer<down.outer,`${scenario} reverse touch up ${JSON.stringify({before,down,up})}`);
        } else if(scenario.includes('magic')) {
          await prepare(false);const field=frame.locator('.magic-play');const before=await field.evaluate(e=>e.style.getPropertyValue('--magic-notice-y'));const {x,y}=await point();
          await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y+45,{steps:10});await page.mouse.up();await page.waitForTimeout(100);
          assert.notEqual(await field.evaluate(e=>e.style.getPropertyValue('--magic-notice-y')),before,`${scenario} vertical mouse camera`);
        }
        await frame.getByRole('button',{name:'메뉴판 열고 시간 연장',exact:true}).click();
        await frame.locator('.ui-bottom-sheet').waitFor();
        assert.equal(await frame.locator('.app').evaluate(e=>getComputedStyle(e).overscrollBehaviorY),'none');
        await frame.locator('.ui-bottom-sheet').getByRole('button',{name:'닫기',exact:true}).click();
        assert.equal(await frame.locator('.app').evaluate(e=>getComputedStyle(e).overscrollBehaviorY),'auto');
        await prepare(false);const before=await stats();await wheel(-200);const after=await stats();assert.ok(after.outer<before.outer,`${scenario} modal close restores scroll`);
        assert.equal(await frame.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        console.log(`PASS ${demo?'demo':'local QA'} ${width}px ${scenario}: wheel/touch, reversal, modal restore, camera`);
      }
      assert.deepEqual(errors,[]);await ctx.close();
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
