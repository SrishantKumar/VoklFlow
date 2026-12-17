const {ipcRenderer} = require('electron');
window.addEventListener('DOMContentLoaded', () => {
  const grip = document.getElementById('grip');
  let dragging;
  grip.onpointerdown = e => {
    if (e.button!==0 || !e.isPrimary) return;
    dragging=e.pointerId;
    grip.setPointerCapture(e.pointerId);
    ipcRenderer.send('mini.drag','start',e.clientX,e.clientY);
  };
  // Some non-focusable panels deliver the mouse-up to the window itself.
  function finishDrag(e) {
    if (dragging===undefined || dragging!==e.pointerId) return;
    dragging=undefined;
    ipcRenderer.send('mini.drag','end');
  }
  window.addEventListener('pointermove',e=>{
    if (dragging!==e.pointerId) return;
    if (e.buttons&1) ipcRenderer.send('mini.drag','move');
    else finishDrag(e);
  });
  window.addEventListener('pointerup',finishDrag);
  window.addEventListener('pointercancel',finishDrag);
  grip.onlostpointercapture=finishDrag;

  const button = document.getElementById('toggle');
  const mark=document.querySelector('voice-mark');
  ipcRenderer.on('mini.level',(_,level)=>{mark.dataset.level=level});
  button.onclick = () => ipcRenderer.send('mini.toggle');
  document.getElementById('close').onclick = () => ipcRenderer.send('mini.close');
  ipcRenderer.on('mini.state', (_, state, label, disabled) => {
    document.body.dataset.state = state;
    if(mark.dataset.phase!==state){
      delete mark.dataset.level;
      mark.dataset.phase=state;
    }
    button.disabled = disabled;
    button.setAttribute('aria-label',state==='rec'&&!disabled?'Stop dictation':label);
    button.title=state==='rec'&&!disabled?'Stop dictation':label;
    document.getElementById('label').textContent = label;
    document.getElementById('close').disabled = state !== 'idle';
  });
});
