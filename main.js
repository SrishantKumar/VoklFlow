const { app, BrowserWindow, Tray, Menu, ipcMain, shell, nativeImage } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
if (!app.requestSingleInstanceLock()) { app.quit(); return; }
let win, tray, quitting = false;
const procs = new Map(); let pid = 0;

function show() { if (!win) return; win.show(); win.focus(); }
app.on('second-instance', show);

// Import only the previous profile, never temporary recordings or generated scripts.
function importPreviousProfile(home) {
  const previous = 'volkflow';
  const source = path.join(home, '.' + previous, previous + '-data.json');
  const folder = path.join(home, '.voklflow');
  const target = path.join(folder, 'voklflow-data.json');
  if (fs.existsSync(target) || !fs.existsSync(source)) return;
  try {
    const profile = JSON.parse(fs.readFileSync(source, 'utf8'));
    if (profile.cfg?.wake?.toLowerCase() === previous) profile.cfg.wake = 'VoklFlow';
    fs.mkdirSync(folder, {recursive:true, mode:0o700});
    fs.writeFileSync(target, JSON.stringify(profile), {flag:'wx', mode:0o600});
  } catch (error) {
    console.warn('Could not import the previous dictation profile.', error.code || error.name);
  }
}

app.whenReady().then(() => {
  importPreviousProfile(os.homedir());
  win = new BrowserWindow({
    ...(mac ? {titleBarStyle:'hiddenInset',trafficLightPosition:{x:16,y:18}} : {}),
    width: 1040, height: 720, minWidth: 380, minHeight: 560, title: 'VoklFlow', autoHideMenuBar: true,
    icon: path.join(__dirname, 'tray.png'),
    webPreferences: { backgroundThrottling: false, preload: path.join(__dirname, 'preload.js'), contextIsolation: false, nodeIntegration: false, sandbox: false }
  });
  if (mac) {
    app.setAboutPanelOptions({applicationName:'VoklFlow',copyright:'A product by Sochworks Studios'});
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {role:'appMenu'}, {role:'editMenu'}, {role:'windowMenu'},
      {role:'help',submenu:[{label:'Sochworks Studios',click:studio}]}
    ]));
  } else win.setMenu(null);
  win.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.loadFile(path.join(__dirname, 'index.html'));
  win.on('close', e => { if (!quitting) { e.preventDefault(); win.hide(); } });
  const icon = nativeImage.createFromPath(path.join(__dirname, 'tray.png'));
  tray = new Tray(mac ? icon.resize({width:18,height:18}) : icon);
  tray.setToolTip('VoklFlow — hold your talk key to dictate');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Floating microphone', click: pinMini },
    { label: 'Open VoklFlow', click: show },
    { label: 'A product by Sochworks Studios', click: studio },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } }
  ]));
  tray.on('click', show);
});

app.on('before-quit', () => { quitting = true; for (const p of procs.values()) { try { p.kill(); } catch {} } });
app.on('window-all-closed', () => {});

const norm = p => p.replace(/^~/, os.homedir());
ipcMain.handle('fs.readFile', async (_, p, enc) => { const b = await fs.promises.readFile(norm(p)); return enc ? b.toString('utf8') : new Uint8Array(b); });
ipcMain.handle('fs.writeFile', async (_, p, d, enc) => { await fs.promises.writeFile(norm(p), typeof d === 'string' ? d : Buffer.from(d), enc || undefined); return true; });
ipcMain.handle('fs.stat', async (_, p) => { const s = await fs.promises.stat(norm(p)); return { size: s.size, mtimeMs: s.mtimeMs }; });
ipcMain.handle('fs.mkdir', async (_, p, o) => { await fs.promises.mkdir(norm(p), o); return true; });
ipcMain.handle('fs.rm', async (_, p, o) => { await fs.promises.rm(norm(p), { force: true, ...(o || {}) }); return true; });
ipcMain.handle('os.platform', () => process.platform === 'win32' ? 'win32' : process.platform);
ipcMain.handle('os.homedir', () => os.homedir());
ipcMain.handle('shell.openPath', async (_, p) => { const r = await shell.openPath(norm(p)); if (r) throw new Error(r); return true; });
ipcMain.handle('win.show', () => { show(); return true; });
ipcMain.handle('exec', (_, cmd, o) => new Promise(res => {
  cp.exec(cmd, { timeout: (o && o.timeout) || 60000, windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
    res({ stdout: stdout || '', stderr: stderr || '', code: err ? (typeof err.code === 'number' ? err.code : 1) : 0 });
  });
}));
ipcMain.handle('spawn', (e, cmd, args) => {
  const id = ++pid, wc = e.sender;
  const p = cp.spawn(cmd, args || [], { windowsHide: true });
  procs.set(id, p);
  const send = (ch, v) => { if (!wc.isDestroyed()) wc.send('proc', id, ch, v); };
  p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8');
  p.stdout.on('data', c => send('stdout', c)); p.stderr.on('data', c => send('stderr', c));
  p.on('error', er => send('error', er.message));
  p.on('exit', c => { procs.delete(id); send('exit', c); });
  return id;
});
ipcMain.handle('proc.write', (_, id, d) => { const p = procs.get(id); if (p && p.stdin.writable) p.stdin.write(d); return true; });
ipcMain.handle('proc.kill', (_, id) => { const p = procs.get(id); if (p) { try { p.kill(); } catch {} } return true; });

const { systemPreferences, clipboard, Notification } = require('electron');
const mac = process.platform === 'darwin';
const studio = () => shell.openExternal('https://sochworks.site/');
ipcMain.handle('studio', studio);
ipcMain.handle('notify', (_, options) => new Notification({title:'VoklFlow',body:options.body}).show());
if (mac) {
  const keys = require(path.join(app.isPackaged ? process.resourcesPath : __dirname,'native/keys.node'));
  const trusted = () => systemPreferences.isTrustedAccessibilityClient(false);
  ipcMain.handle('mac.status', () => ({
    accessibility:trusted(), microphone:systemPreferences.getMediaAccessStatus('microphone')
  }));
  ipcMain.handle('mac.grant', async () => {
    await systemPreferences.askForMediaAccess('microphone');
    systemPreferences.isTrustedAccessibilityClient(true);
  });
  ipcMain.handle('mac.manage', () => shell.openExternal(
    'x-apple.systempreferences:com.apple.preference.security?Privacy_' +
    (trusted() ? 'Microphone' : 'Accessibility')));
  ipcMain.handle('mac.watch', (_, codes) => keys.watch(codes, down => {
    if (!win.isDestroyed()) win.webContents.send('talk-key',down);
  }));
  ipcMain.handle('mac.capture', () => keys.destination(true));
  ipcMain.handle('mac.action', async (_, action, text) => {
    if (!trusted()) throw Error('Allow VoklFlow in System Settings → Privacy & Security → Accessibility.');
    // Let the user release both halves of a chord before posting Cmd+V.
    for(let retry=0; retry<35 && keys.modifiers(); retry++)
      await new Promise(resolve=>setTimeout(resolve,35));
    if(keys.modifiers() || !keys.destination(false)) return false;
    if (action === 'copy') {
      const previous = clipboard.readText();
      clipboard.clear();
      keys.press(8);
      await new Promise(resolve => setTimeout(resolve,200));
      const selected = clipboard.readText();
      clipboard.writeText(previous);
      return selected;
    }
    if (action === 'paste') {
      clipboard.writeText(text);
      keys.press(9);
    }
    if (action === 'enter') keys.press(36);
    return true;
  });
  app.on('before-quit', () => keys.watch([]));
  app.on('activate', show);
}

// This window must never take keyboard focus from the user's editor.
const {screen} = require('electron');
let mini, pinned=false, miniTimer, state='idle', manual=false;
function renderMini(label) {
  if (!mini || mini.isDestroyed()) return;
  mini.webContents.send('mini.state', state, label ||
    (state==='rec' ? 'Listening…' : state==='busy'?'Transcribing…':'Dictate'),
    state==='busy' || (state==='rec' && !manual));
}
function showMini() {
  if (!mini) {
    mini = new BrowserWindow({
      width:202,height:56,frame:false,transparent:true,focusable:false,show:false,
      alwaysOnTop:true,skipTaskbar:true,resizable:false,hasShadow:false,
      ...(mac ? {type:'panel'} : {}),
      webPreferences:{preload:path.join(__dirname,'floating.js'),sandbox:true,contextIsolation:true}
    });
    mini.setAlwaysOnTop(true,'floating');
    if (mac) mini.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true,skipTransformProcessType:true});
    mini.webContents.on('did-finish-load',()=>renderMini());
    mini.on('closed',()=>{mini=null;pinned=false});
    mini.loadFile(path.join(__dirname,'floating.html'));
  }
  if (!mini.isVisible()) {
    const {workArea:r}=screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    mini.setPosition(Math.round(r.x+(r.width-202)/2),r.y+r.height-78);
    mini.showInactive();
  }
  renderMini();
}
function pinMini() {
  if (state!=='idle') return;
  pinned=true;
  win.hide();
  showMini();
}
ipcMain.on('mini.open',pinMini);
ipcMain.on('mini.toggle',()=>{
  if (state==='idle' || (manual && state==='rec')) win.webContents.send('mini.record');
});
ipcMain.on('mini.close',()=>{
  if (state==='idle') { pinned=false; mini?.hide(); }
});
ipcMain.on('mini.level',(event,level)=>{
  if (state==='rec' && event.sender===win.webContents && mini?.isVisible())
    mini.webContents.send('mini.level',level);
});
ipcMain.on('mini.phase',(_,phase,clickMode)=>{
  clearTimeout(miniTimer);
  state=phase;
  manual=clickMode;
  if (mac) tray.setTitle(phase==='rec'?'● Listening':phase==='busy'?'Working…':'');
  if (pinned || (phase!=='idle' && !win.isFocused())) showMini();
  else if (phase==='idle') mini?.hide();
  renderMini();
});
ipcMain.on('mini.feedback',(_,message)=>{
  if (win.isFocused() && !pinned) return;
  clearTimeout(miniTimer);
  showMini();
  renderMini(message);
  miniTimer=setTimeout(()=>{if(pinned)renderMini();else mini?.hide()},3500);
});
ipcMain.handle('copy.transcript',(_,text)=>clipboard.writeText(text));
