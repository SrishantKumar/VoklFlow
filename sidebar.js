(() => {
  const app = document.querySelector('.app');
  const toggle = document.querySelector('#sidebarToggle');
  const sidebar = document.querySelector('#sidebar');
  const main = document.querySelector('main');
  const narrow = matchMedia('(max-width:740px)');
  const mac = navigator.platform.startsWith('Mac');
  app.classList.toggle('mac', mac);
  const paths = {
    home:'M3 10 12 3l9 7v10H15v-7H9v7H3Z',
    features:'M10 4q0 8 8 8-8 0-8 9 0-9-8-9 8 0 8-8ZM19 2v6m-3-3h6',
    history:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2',
    style:'M3 19l4-1L20 5a2 2 0 0 0-3-3L4 15Zm11-14 3 3M12 20h9',
    dict:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
    snips:'M8 7h11q2 0 2 2v10q0 2-2 2H9q-2 0-2-2V9q0-2 1-2ZM3 16V5q0-2 2-2h11',
    settings:'M3 7h5m5 0h8M3 17h9m5 0h4M13 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm4 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z'
  };
  for (const button of sidebar.querySelectorAll('[data-v]')) {
    button.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[button.dataset.v]+'"/></svg>');
  }
  function show(open) {
    app.classList.toggle('closed', !open);
    sidebar.inert = !open;
    main.inert = narrow.matches && open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label',open?'Hide sidebar':'Show sidebar');
    toggle.title = toggle.getAttribute('aria-label') + (mac?' (⌘B)':' (Ctrl+B)');
    if (!open && sidebar.contains(document.activeElement)) toggle.focus();
  }
  function restore() { show(!narrow.matches && localStorage.getItem('voklflow.sidebar') !== 'hidden'); }
  restore();
  narrow.addEventListener('change', restore);
  toggle.onclick = () => {
    const open = app.classList.contains('closed');
    show(open);
    if (!narrow.matches) localStorage.setItem('voklflow.sidebar', open?'visible':'hidden');
  };
  document.querySelector('#shade').onclick = () => show(false);
  document.addEventListener('keydown', e => {
    if(e.defaultPrevented || e.repeat) return;
    if(e.key==='Escape' && narrow.matches && !sidebar.inert) show(false);
    if((mac?e.metaKey:e.ctrlKey) && !e.altKey && !e.shiftKey && e.code==='KeyB'){
      e.preventDefault();
      toggle.click();
    }
  });
  document.querySelector('#nav').addEventListener('click', e=>{
    const button=e.target.closest('button');
    if(!button)return;
    document.querySelector('#pageTitle').textContent=button.textContent;
    main.scrollTop=0;
    if(narrow.matches)show(false);
  });
  document.querySelector('#allHistory').onclick=()=>document.querySelector('[data-v=history]').click();
})();
