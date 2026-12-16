// Six round-ended strokes at the same positions and proportions as docs/mark.svg.
(() => {
  const lengths = [12, 46, 76, 30, 52, 16];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const mark = document.querySelector('voice-mark');
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 128 128');
  svg.setAttribute('width','100%');
  svg.setAttribute('height','100%');
  const bars = lengths.map((length,i) => {
    const line = document.createElementNS(svg.namespaceURI,'line');
    line.setAttribute('x1',24 + i*16);
    line.setAttribute('x2',24 + i*16);
    line.setAttribute('stroke','currentColor');
    line.setAttribute('stroke-width','9');
    line.setAttribute('stroke-linecap','round');
    svg.append(line);
    return line;
  });
  mark.append(svg);
  let frame, last, energy=0;
  function draw(now) {
    const phase = mark.dataset.phase;
    const animate = !motion.matches && (phase==='rec' || phase==='busy');
    const dt = Math.min(100,now-last || 16);
    last = now;
    // A native recorder without a level feed gets a gentle listening rhythm.
    const target = mark.dataset.level === undefined ? .34 : Number(mark.dataset.level);
    energy += (target-energy)*(1-Math.exp(-dt/(target>energy ? 42 : 170)));
    const seconds = (performance.timeOrigin + now)/1000;
    bars.forEach((line,i) => {
      let height = lengths[i];
      if (animate && phase==='rec') {
        const ripple = Math.sin(seconds*9-i*1.25) * .6 + Math.sin(seconds*15+i*1.8) * .4;
        height = 4 + lengths[i]*(.28+.64*energy) + (4+energy*38)*(.5+.5*ripple);
      } else if (animate) {
        const peak = (.5+.5*Math.cos(seconds*5.6-i*.87))**4;
        height = 9 + 42*peak;
      }
      line.setAttribute('y1',64-height/2);
      line.setAttribute('y2',64+height/2);
    });
    if (animate) frame = requestAnimationFrame(draw);
  }
  function restart() {
    cancelAnimationFrame(frame);
    energy=0;
    last=0;
    draw(performance.now());
  }
  new MutationObserver(restart).observe(mark,{attributes:true,attributeFilter:['data-phase']});
  motion.addEventListener('change',restart);
  restart();
})();
