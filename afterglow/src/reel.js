(function () {
  'use strict';

  // ---------------------------------------------------------------- settings
  var CFG = {
    ramp: ' .:;=+oxX%#@',     // dark -> light. Swap in a denser ramp for more detail.
    cols: 96,                // character columns across the portrait
    glyphAspect: 0.62,       // glyph width / font size for your monospace font
    cellAspect: 1.10,        // cell height / cell width, keeps the portrait from squashing
    gamma: 0.56,             // tone curve. Lower = brighter mid-tones.
    toe: 0.07,               // cut-off below which a cell is left black
    revealMs: 1500,          // how long the decode animation takes
    revealTail: 700,         // random stagger on top of the sweep
    flickerMs: 240,          // how long each cell flickers before it settles
    blinkEveryMin: 2800,
    blinkEveryMax: 6400,
    blinkMs: 160,
    breathe: 0.9,            // px of vertical sway
    wind: 1.6,               // px of horizontal shimmer in the hair
    eyeShiftX: 2.0,          // max pupil travel, in cells
    eyeShiftY: 1.2,
    glow: 0.5,
    glowBlur: 6,
    cursorDot: false,        // show a soft dot where the cursor is (for demo videos)
    bg: '#080706'
  };

  // The demo portrait: a generated character, not a photograph of a person.
  const DEMO_SRC = 'public/portrait.jpg';

  // Where the eyes and chin sit, as fractions of the photo (0..1).
  // Press C in the page to get these numbers for any other photo.
  var FACE = {
    left:  { x: 0.322, y: 0.527 },
    right: { x: 0.605, y: 0.476 },
    chinY: 0.750,
    eyeW: 0.138,   // fraction of photo width
    eyeH: 0.048    // fraction of photo height
  };

  var FONT = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

  // ------------------------------------------------------------------ canvas
  var canvas = document.getElementById('stage');
  var ctx = canvas.getContext('2d', { alpha: false });
  var glowCanvas = document.createElement('canvas');
  var gctx = glowCanvas.getContext('2d');

  var dpr = 1, W = 0, H = 0;
  var img = null;
  var grid = null;          // sampled photo, one entry per cell
  var face = Object.assign({}, FACE);
  var mouse = { x: 0, y: 0, has: false };
  var ripples = [];
  var staticMode = false;
  var startTime = 0;

  // ------------------------------------------------------------ image sampling
  // Downsample in halving steps: a single big drawImage skips pixels and gives
  // blotchy luminance. Halving averages properly, which matters for ASCII.
  function downsample(source, tw, th) {
    var w = source.width, h = source.height;
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var x = c.getContext('2d');
    x.drawImage(source, 0, 0);
    while (w > tw * 2 && h > th * 2) {
      var nw = Math.max(tw, Math.round(w / 2));
      var nh = Math.max(th, Math.round(h / 2));
      var n = document.createElement('canvas');
      n.width = nw; n.height = nh;
      var nx = n.getContext('2d');
      nx.imageSmoothingEnabled = true;
      nx.imageSmoothingQuality = 'high';
      nx.drawImage(c, 0, 0, nw, nh);
      c = n; w = nw; h = nh;
    }
    var out = document.createElement('canvas');
    out.width = tw; out.height = th;
    var ox = out.getContext('2d');
    ox.imageSmoothingEnabled = true;
    ox.imageSmoothingQuality = 'high';
    ox.drawImage(c, 0, 0, tw, th);
    return ox.getImageData(0, 0, tw, th).data;
  }

  function buildGrid() {
    if (!img) return;

    const topPad=0, availW=W*.96, availH=H;
    var scale = Math.min(availW / img.width, availH / img.height);
    var rectW = img.width * scale;
    var rectH = img.height * scale;

    // A monospace glyph is about 0.62em wide and 0.7em tall of ink, so the
    // font is sized from the column width and the rows are spaced so the ink
    // nearly fills each cell. Get this wrong and the portrait looks squashed.
    var cols = Math.min(CFG.cols,Math.max(8,Math.floor(Math.sqrt(30000*img.width/img.height))));
    var cellW = rectW / cols;
    var fs = cellW / CFG.glyphAspect;
    var cellH = cellW * CFG.cellAspect;
    var rows = Math.max(8, Math.round(rectH / cellH));
    cellH = rectH / rows;

    var data = downsample(img, cols, rows);
    var n = cols * rows;
    var R = new Uint8Array(n), G = new Uint8Array(n), B = new Uint8Array(n);
    var L = new Float32Array(n);
    var i;

    for (i = 0; i < n; i++) {
      var r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      R[i] = r; G[i] = g; B[i] = b;
      L[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;   // Rec. 709 luma
    }

    // Auto-levels. Photos are mostly dark background with a few bright areas;
    // without this the whole portrait lands in the sparse end of the ramp and
    // reads as grey noise instead of a face.
    const raw=L.slice();
    for(let j=cols+1;j<n-cols-1;j++){
      if(j%cols===0||j%cols===cols-1)continue;
      const avg=(raw[j-cols]+raw[j+cols]+raw[j-1]+raw[j+1])*.25;
      const boost=(raw[j]-avg)*.82;
      L[j]=Math.max(0,Math.min(1,raw[j]+boost));
      for(const channel of [R,G,B])channel[j]=Math.max(0,Math.min(255,channel[j]+boost*210))
    }
    var sample = [];
    for (i = 0; i < n; i += 2) sample.push(L[i]);
    sample.sort(function (a, b) { return a - b; });
    var black = Math.min(.12,sample[Math.floor(sample.length * 0.21)]*1.03);   // background floor
    var top = sample[Math.floor(sample.length * 0.985)] || 1;
    black=Math.min(black,top*.76);
    var scale = 1 / Math.max(0.18, top - black);
    for (i = 0; i < n; i++) {
      var v = Math.pow(Math.min(1, Math.max(0, (L[i] - black) * scale)), CFG.gamma);
      // Crush the last bit of the background to nothing, so the portrait sits
      // on true black instead of a faint rectangle of dots.
      L[i] = v < CFG.toe ? 0 : v;
    }

    // Per-cell reveal times: a sweep from the top-left with a random tail, so
    // it decodes like a machine waking up rather than a wipe.
    var appear = new Float32Array(n);
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var k = y * cols + x;
        var sweep = (x / cols) * 0.55 + (y / rows) * 0.45;
        appear[k] = sweep * CFG.revealMs + Math.random() * CFG.revealTail;
      }
    }

    grid = {
      cols: cols, rows: rows, cellW: cellW, cellH: cellH,
      fs: fs,
      x: (W - cols * cellW) / 2,
      y: topPad+(availH - rows * cellH) / 2,
      w: cols * cellW, h: rows * cellH,
      R: R, G: G, B: B, L: L, appear: appear
    };


  }

  // ------------------------------------------------------------------- effects
  function eyeBox(e) {
    var g = grid;
    var cx = g.x + e.x * g.w;
    var cy = g.y + e.y * g.h;
    var hw = face.eyeW * g.w * 0.5;
    var hh = face.eyeH * g.h * 0.5;
    return {
      cx: cx, cy: cy,
      c0: Math.max(0, Math.floor((cx - hw - g.x) / g.cellW)),
      c1: Math.min(g.cols - 1, Math.ceil((cx + hw - g.x) / g.cellW)),
      r0: Math.max(0, Math.floor((cy - hh - g.y) / g.cellH)),
      r1: Math.min(g.rows - 1, Math.ceil((cy + hh - g.y) / g.cellH))
    };
  }

  // How far the pupil travels, in cells, toward the cursor.
  function pupilShift(box) {
    if(!mouse.has)return {dc:0,dr:0};
    var dx = (mouse.has ? mouse.x : W / 2) - box.cx;
    var dy = (mouse.has ? mouse.y : H / 2) - box.cy;
    var d = Math.hypot(dx, dy) || 1;
    var k = Math.min(1, d / (grid.w * 0.30));
    return {
      dc: Math.round((dx / d) * k * CFG.eyeShiftX*.58),
      dr: Math.round((dy / d) * k * CFG.eyeShiftY*.62)
    };
  }

  // Blink schedule: a short lid close on a wandering timer.
  var nextBlink = 2200, blinkAt = -1;
  function blinkAmount(t) {
    if (t > nextBlink && blinkAt < 0) blinkAt = t;
    if (blinkAt >= 0 && t - blinkAt > CFG.blinkMs) {
      blinkAt = -1;
      nextBlink = t + CFG.blinkEveryMin + Math.random() * (CFG.blinkEveryMax - CFG.blinkEveryMin);
    }
    if (blinkAt < 0) return 0;
    var p = (t - blinkAt) / CFG.blinkMs;
    return p < 0.5 ? p * 2 : (1 - p) * 2;   // close, then open
  }

  // --------------------------------------------------------------------- draw
  function draw(t) {
    var g = grid;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = CFG.bg;
    ctx.fillRect(0, 0, W, H);
    if (!g) return;

    var cols = g.cols, rows = g.rows, cw = g.cellW, ch = g.cellH;
    var RAMP = CFG.ramp, last = RAMP.length - 1;
    var t0 = t - startTime;

    ctx.font = '600 ' + (g.fs*zoom).toFixed(2) + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    var boxL = eyeBox(face.left), boxR = eyeBox(face.right);
    var shL = pupilShift(boxL), shR = pupilShift(boxR);
    var blink = lid;

    // Buckets by quantised colour: one fillStyle change per bucket instead of
    // one per character. 10k fillText calls stay smooth this way.
    var buckets = new Map();

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var i = r * cols + c;

        // reveal
        var age = t0 - g.appear[i];
        if (age < 0) continue;

        // eyes: read the cell from a nudged position inside the eye box, so
        // the pupil follows the cursor without leaving the eye
        var si = i, inEye = false, box = null, sh = null;
        if (c >= boxL.c0 && c <= boxL.c1 && r >= boxL.r0 && r <= boxL.r1) {
          inEye = true; box = boxL; sh = shL;
        } else if (c >= boxR.c0 && c <= boxR.c1 && r >= boxR.r0 && r <= boxR.r1) {
          inEye = true; box = boxR; sh = shR;
        }
        if(inEye){
          var ex=((c+.5)*cw+g.x-box.cx)/(face.eyeW*g.w*.5),ey=((r+.5)*ch+g.y-box.cy)/(face.eyeH*g.h*.5);
          inEye=calibrated && ex*ex+ey*ey<1;
        }
        if (inEye) {
          var sc = Math.min(box.c1, Math.max(box.c0, c - sh.dc));
          var sr = Math.min(box.r1, Math.max(box.r0, r - sh.dr));
          si = sr * cols + sc;
        }

        var lum = g.L[si];
        var ci = Math.round(lum * last);

        // flicker while the cell is still settling
        if (age < CFG.flickerMs) {
          ci = (Math.random() * (last + 1)) | 0;
        }

        // blink: the lid closes to a line for a moment
        if(inEye && blink>.01){
          var edge=Math.sqrt(1-ex*ex), seam=(ey+.18*ex)/edge, line=1-2*blink;
          if(seam< -line+.28){
            si=Math.max(0,box.r0)*cols+c;
            lum=.72;si=Math.floor(rows*.57)*cols+Math.floor(cols*.54);
            if(Math.abs(seam+line)<.48)lum=.08;
            ci=Math.round(lum*last);
          }
        }
        var u=(c+.5)/cols,v=(r+.5)/rows;
        var dist=Math.hypot(u-.48,(v-.52)*1.52);
        var wave=(time-2.4)*.89-dist;
        var dis=.45*Math.max(0,1-Math.abs(wave)*2.25);
        if(dis>0.24 && (i*77%113)/113<dis*.77)ci=1+((i*17+Math.floor(time*24))%last);
        tone=0;
        for(const [when,hue] of cues)if(time>when+dist*.68)tone=hue;
        var chr = RAMP.charAt(ci);
        if (chr === ' ') continue;

        // colour, lifted a little so the portrait glows on black
        var cr = Math.min(255, g.R[si] * 1.08 + 8);
        var cg = Math.min(255, g.G[si] * 1.08 + 8);
        var cb = Math.min(255, g.B[si] * 1.08 + 8);

        // position: breathing, hair shimmer, click ripple
        if(tone){
          var light=Math.min(255,Math.pow(lum,1.25)*259);
          cr=tone===2?light*(.33+.54*lum):light;
          cg=tone===1?light*(.29+.48*lum):tone===2?light*.88:light;
          cb=tone===1?light*.82:light
        }else{
          cr=cr*1.1+lum*16;cg=cg*1.16+lum*19;cb=cb*1.12+lum*19
        }
        cr=Math.min(255,cr);cg=Math.min(255,cg);cb=Math.min(255,cb);
        var px = g.x + c * cw + cw / 2;
        var py = g.y + r * ch + ch / 2;

        py += Math.sin(t0 / 1450 + c * 0.045) * CFG.breathe;

        if (r < rows * 0.55 && lum < 0.55) {
          var fade = 1 - (r / (rows * 0.55));
          px += Math.sin(t0 / 780 + r * 0.42 + c * 0.06) * CFG.wind * fade;
        }

        for (var q = 0; q < ripples.length; q++) {
          var rp = ripples[q];
          var rad = (t0 - rp.t) * 0.62;
          var ddx = px - rp.x, ddy = py - rp.y;
          var dd = Math.hypot(ddx, ddy) || 1;
          var band = Math.abs(dd - rad);
          if (band < 46) {
            var push = (1 - band / 46) * 10 * Math.max(0, 1 - rad / 900);
            px += (ddx / dd) * push;
            py += (ddy / dd) * push;
          }
        }

        px=540+(px-540)*zoom;
        py=942+(py-960)*zoom;
        if(px< -50||px>1130||py< -50||py>1970)continue;
        px+=dis*dis*(Math.sin(i*34)*125+(u-.5)*190);
        py+=dis*dis*Math.cos(i*7)*170;
        var shine=dis*.52;
        for(const [when,hue] of cues)shine+=Math.max(0,1-Math.abs(time-when-dist*.68)*10)*.57;
        cr+=shine*(255-cr);cg+=shine*(255-cg);cb+=shine*(255-cb);
        var key = ((cr >> 4) << 8) | ((cg >> 4) << 4) | (cb >> 4);
        var bucket = buckets.get(key);
        if (!bucket) {
          bucket = { r: (cr >> 4) * 16 + 8, g: (cg >> 4) * 16 + 8, b: (cb >> 4) * 16 + 8, items: [] };
          buckets.set(key, bucket);
        }
        bucket.items.push(chr, px, py);
      }
    }

    buckets.forEach(function (bucket) {
      ctx.fillStyle = 'rgb(' + bucket.r + ',' + bucket.g + ',' + bucket.b + ')';
      var it = bucket.items;
      for (var k = 0; k < it.length; k += 3) {
        ctx.fillText(it[k], it[k + 1], it[k + 2]);
      }
    });

    // glow: blur a copy of the frame back over itself
    // Glow: blur a quarter-size copy and add it back. Cheap enough to run
    // every frame, unlike blurring the full canvas.
    if (CFG.glow > 0) {
      var gw = Math.max(1, Math.round(W / 4)), gh = Math.max(1, Math.round(H / 4));
      if (glowCanvas.width !== gw || glowCanvas.height !== gh) {
        glowCanvas.width = gw;
        glowCanvas.height = gh;
      }
      gctx.setTransform(1, 0, 0, 1, 0, 0);
      gctx.clearRect(0, 0, gw, gh);
      gctx.filter = 'blur(' + Math.max(1, CFG.glowBlur / 2) + 'px)';
      gctx.drawImage(canvas, 0, 0, gw, gh);
      gctx.filter = 'none';
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = CFG.glow;
      ctx.drawImage(glowCanvas, 0, 0, W, H);
      ctx.restore();
    }

    // optional cursor dot: makes the eye tracking readable in a screen recording
    if (CFG.cursorDot && mouse.has) {
      var gx = mouse.x, gy = mouse.y;
      var grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, 28);
      grad.addColorStop(0, 'rgba(255,244,224,0.5)');
      grad.addColorStop(0.35, 'rgba(255,214,170,0.14)');
      grad.addColorStop(1, 'rgba(255,200,150,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, 28, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,248,236,0.85)';
      ctx.beginPath();
      ctx.arc(gx, gy, 4, 0, 6.2832);
      ctx.fill();
    }

    // guides (press D)
    if (showGuides) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = '#28e07a';
      ctx.lineWidth = 1;
      ctx.strokeRect(g.x, g.y, g.w, g.h);
      [boxL, boxR].forEach(function (b) {
        var bw = (b.c1 - b.c0 + 1) * cw, bh = (b.r1 - b.r0 + 1) * ch;
        ctx.strokeRect(g.x + b.c0 * cw, g.y + b.r0 * ch, bw, bh);
      });
      var cy = g.y + face.chinY * g.h;
      ctx.beginPath();
      ctx.moveTo(g.x, cy);
      ctx.lineTo(g.x + g.w, cy);
      ctx.stroke();
      ctx.restore();
    }
  }

  var showGuides = false;

  // --------------------------------------------------------------------- loop
  var lid=0,time=0,zoom=1,cues=[[4.8,1],[7.2,0]];
  function ease(x){x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
  window.renderFrame=(f)=>{
    const t=time=f/30;
    zoom=2.55-.29*ease(t/1.8)-1.26*ease((t-1.8)/.87)+.13*ease((t-2.67)/5.73)+-.19*ease((t-8.4)/2.2);
    lid=0;
    for(const at of [1.2,4.15,9.52])lid+=ease((t-at+.14)/.12)-ease((t-at-.035)/.17);
    mouse.has=t>2.9&&t<5.1;
    mouse.x=540+360*Math.sin((t-2.9)*1.428);mouse.y=960+0;
    ripples=[4.8,7.2].filter(a=>t>=a&&t<a+1.65).map(a=>({x:540,y:960,t:4000+a*1000}));
    CFG.glow=.43;CFG.breathe=0;CFG.wind=0;
    draw(startTime+4000+t*1000);
    ctx.save();
    for(let k=0;k<95;k++){
      let x=(k*763.7)%1080+19*Math.sin(k+t*Math.PI/3),y=((k*153.7+1920-160*t)%1920);
      ctx.globalAlpha=(.25+.24*Math.sin(k+t*Math.PI/2))*Math.min(1,y/160,(1920-y)/160);
      ctx.fillStyle='#ffcf91';ctx.beginPath();ctx.arc(x,y,k%4*.7+.6,0,7);ctx.fill()
    }
    for(let side of [0,1]){
      ctx.globalAlpha=1;
      let grad=ctx.createLinearGradient(0,side?1920:0,0,side?1500:420);
      grad.addColorStop(0,'#080706');grad.addColorStop(1,'#08070600');
      ctx.fillStyle=grad;ctx.fillRect(0,side?1500:0,1080,420)
    }

    ctx.globalAlpha=1;
    const shade=ctx.createLinearGradient(0,0,0,1920);
    shade.addColorStop(0,'#090504');shade.addColorStop(.217,'#090504f7');shade.addColorStop(.34,'#09050400');shade.addColorStop(.58,'#09050400');shade.addColorStop(.73,'#090504df');shade.addColorStop(1,'#090504');
    ctx.fillStyle=shade;ctx.fillRect(0,0,1080,1920);
    ctx.textAlign='center';ctx.textBaseline='middle';
    function line(str,y,font,color,a,b){
      const f=ease((t-a)/.38);
      ctx.globalAlpha=f*(1-ease((t-b)/.32));ctx.fillStyle=color;ctx.font=font;
      ctx.fillText(str,530,y+18*(1-f),920)
    }
    const cream='#fff2df',pink='#ffb39f',roman='69px Book',it='italic 77px Book';
    line(message[0],300,roman,cream,-1,2.73);
    line(message[1],403,it,pink,.46,2.73);
    line(message[2],355,'italic 74px Book',cream,3,5.08);
    line(message[3],305,roman,cream,5.35,8.05);
    line(message[4],410,'italic 88px Book',pink,5.78,8.05);
    line(message[5],360,it,cream,8.37,12);
    const fade=ease((t-8.45)/1.15);
    if(fade>0){
      ctx.shadowColor='#ff5347';ctx.shadowBlur=11;
      for(let k=0;k<160;k++){
        let a=k*2.4, f=ease((t-8.45-.65*(k%13)/13)/1.15);
        let z=(4.1+Math.sin(t*6)*.25)*(1+.09*Math.sin(k*2.94));
        let x=530+z*16*Math.sin(a)**3,y=1290-z*(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a));
        ctx.globalAlpha=fade*(.62+.35*Math.cos(k+t*5));
        ctx.fillStyle=k%3?'#ff9d92':'#ffead2';ctx.beginPath();
        ctx.arc(x+(1-f)*440*Math.sin(k*41),y-(1-f)*(280+k*3),1.5+k%3,0,7);ctx.fill()
      }
      ctx.shadowBlur=0;
      ctx.save();ctx.beginPath();ctx.rect(220,1370,645*ease((t-9.34)/1.45),220);ctx.clip();
      line(message[6],1470,'136px Hand',pink,9.25,12);
      ctx.restore()
    }
    ctx.restore();

    if (params.has('code')) drawCode(t);
  };
  const params=new URLSearchParams(location.search);
  let tone=0, calibrated=true;
  W=canvas.width=1080;
  H=canvas.height=1920;
  img=new Image();
  img.src=DEMO_SRC;
  Promise.all([img.decode(),document.fonts.load('69px Book'),document.fonts.load('italic 77px Book'),document.fonts.load('136px Hand')]).then(()=>{
    buildGrid();
    window.renderFrame(0);
    window.ready=true;
    if(!params.has('export')) playReel(canvas);
  }).catch(err=>{if(location.protocol==="file:")return;console.error(err.stack);document.querySelector('#error').textContent='Could not load portrait or fonts. '+err});
})();
