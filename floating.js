const {ipcRenderer} = require('electron');
window.addEventListener('DOMContentLoaded', () => {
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
