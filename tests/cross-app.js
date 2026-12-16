// macOS integration test. Run with Electron after building the native module.
// Uses synthetic audio, a local transcript stub and a separate AppKit process.
const { app, clipboard } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const child = require('node:child_process');
const assert = require('node:assert/strict');
const home = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'vokl-test-'));
const draft = path.join(home, 'draft.json');
const bundle = path.join(home,'Draft.app/Contents');
fs.mkdirSync(path.join(bundle,'MacOS'),{recursive:true});
fs.writeFileSync(path.join(bundle,'Info.plist'), '<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>site.sochworks.testdraft</string><key>CFBundleExecutable</key><string>Draft</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>');
const executable = path.join(bundle, 'MacOS/Draft');
child.execFileSync('swiftc', [path.join(__dirname, 'Draft.swift'), '-o', executable]);
require('node:os').homedir = () => home;
app.setPath('userData', home);
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
const cfg = {
  engine:'local', localCmd:'test -s "{file}" && echo "testing VoklFlow new line draft only"',
  aiClean:false, autoPaste:true, holdKeys:['F17']
};
fs.mkdirSync(path.join(home,'.voklflow'));
fs.writeFileSync(path.join(home,'.voklflow','voklflow-data.json'),JSON.stringify({cfg}));
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
const read = () => JSON.parse(fs.readFileSync(draft));
async function until(predicate) {
  for (let i=0;i<100;i++) {
    if (await predicate()) return;
    await wait(100);
  }
  throw Error('Timeout waiting for '+predicate);
}
let main, panel;
app.on('browser-window-created', (_, window) => {
  if (main) {panel=window;return}
  main=window;
  const run = script => window.webContents.executeJavaScript(script);
  const click = () => panel.webContents.executeJavaScript("document.querySelector('#toggle').click()");
  window.webContents.once('did-finish-load', async () => {
    let target;
    const previous=clipboard.readText();
    let exit=1;
    try {
      await until(()=>run("document.querySelector('#anywhere').textContent==='Floating mic'"));
      await run("document.querySelector('#anywhere').click()");
      await until(()=>panel && !panel.webContents.isLoading());
      target=child.spawn(executable,[draft]);
      await until(()=>fs.existsSync(draft) && read().active==='yes');
      assert(!panel.isFocused());await wait(700);
      for (const change of [false,true]) {
        assert.equal(read().active,'yes');
        await click();
        await until(()=>run("document.querySelector('#talk').classList.contains('rec')"));
        await wait(change ? 1600 : 3800);
        for (const view of [main,panel]) {
          const sample = () => view.webContents.executeJavaScript(`(() => {
            const mark = document.querySelector('voice-mark');
            return {phase:mark.dataset.phase, level:Number(mark.dataset.level),
              reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
              bars:Array.from(mark.querySelectorAll('line'),line=>line.getAttribute('y1'))};
          })()`);
          const first = await sample();
          assert.equal(first.phase,'rec');
          assert(first.level>=0 && first.level<=1);
          assert.equal(first.bars.length,6);
          await wait(120);
          const next = await sample();
          if(first.reduced) assert.deepEqual(first.bars,next.bars);
          else assert.notDeepEqual(first.bars,next.bars);
        }
        if (change) {
          fs.writeFileSync(draft+'.switch','');
          await wait(400);
        }
        await click();
        await until(()=>run("document.querySelector('#talk').className==='talk'"));
        await wait(500);
        console.log(read(), await run("document.querySelector('#live').textContent"));
        assert.equal(read().draft,'Draft: Testing VoklFlow\nDraft only.');
        assert.equal(read().other,'');
        if (change) assert.match(await run("document.querySelector('#live').textContent"),/Copied/);
      }
      exit=0;
    } catch(e) { console.error(e); }
    finally {
      target?.kill();
      if(clipboard.readText()==='Testing VoklFlow\nDraft only.') clipboard.writeText(previous);
      app.exit(exit);
    }
  });
});
require('../main');
