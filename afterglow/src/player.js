// The lower pane types selected excerpts from the portrait renderer.
const snippets=[
  "const img = new Image();\nimg.src = 'public/portrait.jpg';\nawait img.decode();\nbuildGrid();",
  "const ramp = ' .:;=+oxX%#@';\nconst ci = Math.round(lum * 11);\nconst chr = ramp.charAt(ci);\nctx.fillText(chr, px, py);",
  "const x = 530 + z * 16 * Math.sin(a)**3;\nconst y = 1290 - z * (13*Math.cos(a)\n  - 5*Math.cos(2*a) - 2*Math.cos(3*a)\n  - Math.cos(4*a));",
  "ctx.font = '136px Hand';\nctx.fillStyle = '#ffb39f';\nctx.fillText("+JSON.stringify(message[6])+", 530, 1470);"
];
const buffer=document.createElement('canvas');
buffer.width=1080;buffer.height=1920;
function drawCode(t){
  const stage=document.querySelector('#stage'), c=stage.getContext('2d');
  buffer.getContext('2d').drawImage(stage,0,0);
  c.save();
  c.fillStyle='#0c0a0b';c.fillRect(0,0,1080,1920);
  c.drawImage(buffer,145,105,790,1510,160,0,760,1453);
  c.fillStyle='#221b20';c.fillRect(0,1450,1080,72);
  c.textAlign='left';c.font='31px monospace';c.fillStyle='#ffb39f';
  c.fillText('●  ●  ●       afterglow.js',54,1490);
  const block=snippets[Math.floor(t/3)];
  const typed=block.slice(0,Math.ceil(block.length*(t%3)/2.35));
  c.fillStyle='#ffe4cf';c.font='36px monospace';
  (typed+'▏').split('\n').forEach((line,i)=>c.fillText(line,54,1596+i*58,970));
  c.restore();
}
function playReel(canvas){
  const audio=document.querySelector('audio'),music=document.querySelector('#music'),button=document.querySelector('#pause');
  const code=document.querySelector('#code');
  if(new URLSearchParams(location.search).has('code')){code.href='?reel';code.textContent='Reel'}
  let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,sound=false;
  let elapsed=0,last=performance.now(),frame=-1;
  function sync(){
    button.textContent=playing?'Pause':'Play';
    music.textContent=sound?'Mute':'Sound on';
    if(sound&&playing){
      audio.currentTime=elapsed/1000;
      audio.play().catch(()=>{sound=false;music.textContent='Sound on'});
    }else audio.pause();
  }
  music.onclick=()=>{sound=!sound;sync()};
  button.onclick=canvas.onclick=()=>{playing=!playing;sync()};
  sync();
  function tick(now){
    if(playing){
      elapsed=audio.paused?(elapsed+Math.max(0,now-last))%12000:audio.currentTime*1000%12000;
      const next=Math.floor(elapsed*.03);
      if(next!==frame){renderFrame(next);frame=next}
    }
    last=now;requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick);
}
