import json
meta=json.load(open('/home/user/Kesyzegarra/aura-bar/cut/meta.json'))
html=r'''<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Aura Bar · Salsa y Bachata Night · Flyer animado</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { height: 100%; background: #12041f; overflow: hidden; }
  #wrap { position: fixed; inset: 0; display: grid; place-items: center; }
  /* Escenario en la resolución original del flyer (1449×2576), escalado para entrar */
  #stage { position: absolute; left: 50%; top: 50%; width: 1449px; height: 2576px; overflow: hidden; flex: none; background: #3a0d5c; }
  #cam { position: absolute; inset: 0; transform-origin: 50% 46%; animation: cam 12s ease-in-out infinite; }
  @keyframes cam {
    0%, 100% { transform: scale(1) translateY(0); }
    50% { transform: scale(1.04) translateY(-14px); }
  }
  #kick { position: absolute; inset: 0; transform-origin: 50% 48%; animation: kick 2s cubic-bezier(.2,.8,.2,1) infinite; }
  @keyframes kick { 0% { transform: scale(1.012); } 18%, 100% { transform: scale(1); } }

  .L { position: absolute; display: block; will-change: transform, filter; }
  .L img, .L .fx { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  img.base { position: absolute; left: 0; top: 0; width: 1449px; height: 2576px; }

  /* Brillo recortado exactamente a la forma de cada elemento */
  .fx { pointer-events: none; -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
        -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; }
  .shine { mix-blend-mode: overlay;
           background: linear-gradient(105deg, transparent 38%, rgba(255,255,255,1) 50%, transparent 62%) no-repeat;
           background-size: 300% 100%; animation: shine 4s ease-in-out infinite; }
  .shine.gold { mix-blend-mode: screen; background-image: linear-gradient(105deg, transparent 40%, rgba(255,230,170,.9) 50%, transparent 60%); }
  @keyframes shine { 0%, 40% { background-position: 150% 0; } 80%, 100% { background-position: -50% 0; } }

  /* Palmeras: vaivén con el viento */
  .sway  { animation: sway 4s ease-in-out infinite; }
  .sway2 { animation: sway2 3s ease-in-out infinite; }
  @keyframes sway  { 0%,100% { transform: rotate(-2.2deg); } 50% { transform: rotate(2.2deg); } }
  @keyframes sway2 { 0%,100% { transform: rotate(1.8deg); }  50% { transform: rotate(-1.8deg); } }

  /* Tambores: patrón de golpes tipo tumbao (compás de 2 s) */
  .drum { transform-origin: 50% 100%; animation: 2s linear infinite; }
  #drumL { animation-name: hitL; } #drumC { animation-name: hitC; } #drumR { animation-name: hitR; }
  @keyframes hitL {
    0% { transform: scale(1.05,1.035); filter: brightness(1.18); } 10% { transform: none; filter: none; }
    75% { transform: none; filter: none; } 76% { transform: scale(1.04,1.03); filter: brightness(1.14); } 86%,100% { transform: none; filter: none; }
  }
  @keyframes hitC {
    0%,24% { transform: none; filter: none; } 25% { transform: scale(1.045,1.035); filter: brightness(1.16); } 35% { transform: none; filter: none; }
    49% { transform: none; filter: none; } 50% { transform: scale(1.055,1.045); filter: brightness(1.2); } 60%,100% { transform: none; filter: none; }
  }
  @keyframes hitR {
    0%,37% { transform: none; filter: none; } 38% { transform: scale(1.045,1.035); filter: brightness(1.16); } 48% { transform: none; filter: none; }
    87% { transform: none; filter: none; } 88% { transform: scale(1.04,1.03); filter: brightness(1.14); } 98%,100% { transform: none; filter: none; }
  }

  /* Trompetas: soplido (crecen desde la boquilla) + destello */
  #trumpL { transform-origin: 85% 85%; animation: blow 2s ease-out infinite; }
  #trumpR { transform-origin: 15% 85%; animation: blow 2s ease-out infinite; animation-delay: 1s; }
  @keyframes blow {
    0%,100% { transform: scale(1) rotate(0); filter: brightness(1); }
    12% { transform: scale(1.06); filter: brightness(1.35) drop-shadow(0 0 30px rgba(255,190,90,.9)); }
    45% { transform: scale(1.02); filter: brightness(1.08); }
  }

  /* Título: respira con el ritmo */
  #title { transform-origin: 50% 40%; animation: breathe 2s ease-in-out infinite; }
  @keyframes breathe { 0%,100% { transform: scale(1); } 12% { transform: scale(1.022); } 50% { transform: scale(1.006); } }
  #title img { filter: drop-shadow(0 0 0 rgba(255,255,255,0)); animation: tglow 4s ease-in-out infinite; }
  @keyframes tglow { 0%,100% { filter: drop-shadow(0 6px 10px rgba(40,0,60,.5)); } 50% { filter: drop-shadow(0 0 26px rgba(255,180,255,.75)); } }

  #date { transform-origin: 50% 55%; animation: datep 2s cubic-bezier(.2,.8,.2,1) infinite; }
  @keyframes datep {
    0% { transform: scale(1.1); filter: drop-shadow(0 0 34px rgba(255,210,140,1)) brightness(1.15); }
    30%,100% { transform: scale(1); filter: drop-shadow(0 0 6px rgba(255,210,140,.3)); }
  }
  #domingo { transform-origin: 50% 80%; animation: dom 4s ease-in-out infinite; }
  @keyframes dom { 0%,100% { transform: scale(1.02); } 50% { transform: scale(1.08); filter: drop-shadow(0 0 16px rgba(255,200,120,.8)); } }

  /* Logo: neón que titila */
  #logo img { animation: neon 3s linear infinite; }
  @keyframes neon {
    0%, 17%, 23%, 58%, 100% { filter: brightness(1.15) drop-shadow(0 0 18px rgba(190,90,255,.95)) drop-shadow(0 0 40px rgba(170,60,255,.6)); }
    18%, 22% { filter: brightness(.7); }
    20% { filter: brightness(1.2) drop-shadow(0 0 18px rgba(190,90,255,.9)); }
    60% { filter: brightness(.8); }
  }

  #info img { animation: ipulse 4s ease-in-out infinite; }
  @keyframes ipulse { 0%,100% { filter: none; } 50% { filter: drop-shadow(0 0 14px rgba(255,255,255,.55)); } }

  /* Sponsors: ola de rebotes */
  .sp { transform-origin: 50% 100%; animation: spb 3s cubic-bezier(.3,1.6,.5,1) infinite; }
  @keyframes spb { 0%, 22%, 100% { transform: none; } 8% { transform: translateY(-10px) scale(1.12); } }

  /* Luces, partículas, viñeta */
  .beams { position: absolute; inset: 0; pointer-events: none; mix-blend-mode: screen; }
  .beam { position: absolute; top: -260px; width: 340px; height: 2100px; transform-origin: 50% 0; filter: blur(26px); opacity: .55; }
  .beam.l { left: 140px; background: linear-gradient(to bottom, rgba(255,110,255,.7), rgba(180,70,255,.15) 55%, transparent); animation: swL 6s ease-in-out infinite; }
  .beam.r { right: 140px; background: linear-gradient(to bottom, rgba(255,200,120,.6), rgba(255,140,80,.12) 55%, transparent); animation: swR 6s ease-in-out infinite; }
  @keyframes swL { 0%,100% { transform: rotate(-30deg); } 50% { transform: rotate(16deg); } }
  @keyframes swR { 0%,100% { transform: rotate(30deg); }  50% { transform: rotate(-16deg); } }
  .halo { position: absolute; left: 724px; top: 745px; width: 10px; height: 10px; border-radius: 50%; pointer-events: none;
          mix-blend-mode: screen; box-shadow: 0 0 0 0 rgba(255,200,130,.0); animation: halo 2s ease-out infinite; }
  @keyframes halo { 0% { box-shadow: 0 0 60px 40px rgba(255,190,120,.75); opacity: 1; } 100% { box-shadow: 0 0 200px 210px rgba(220,90,255,0); opacity: 0; } }
  .sparks { position: absolute; inset: 0; pointer-events: none; mix-blend-mode: screen; }
  .spark { position: absolute; border-radius: 50%; background: radial-gradient(circle, #fff7da 0%, #ffc46b 35%, rgba(255,150,60,0) 70%);
           animation: float linear infinite; }
  @keyframes float { 0% { transform: translate(0,0) scale(.4); opacity: 0; } 15% { opacity: 1; } 100% { transform: translate(var(--dx), -1200px) scale(1.1); opacity: 0; } }
  .glint { position: absolute; width: 120px; height: 120px; pointer-events: none; mix-blend-mode: screen;
           background: radial-gradient(circle, #fff 0%, rgba(255,220,150,.8) 12%, transparent 45%),
                       linear-gradient(90deg, transparent 46%, rgba(255,255,255,.9) 50%, transparent 54%),
                       linear-gradient(0deg, transparent 46%, rgba(255,255,255,.9) 50%, transparent 54%);
           animation: glint 2s ease-out infinite; }
  @keyframes glint { 0%,100% { transform: scale(0) rotate(0); opacity: 0; } 10% { transform: scale(1.2) rotate(45deg); opacity: 1; } 35% { transform: scale(0) rotate(90deg); opacity: 0; } }
  .vignette { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse at center, transparent 60%, rgba(20,0,40,.45) 100%); }
</style>
</head>
<body>
<div id="wrap"><div id="stage">
 <div id="cam"><div id="kick">
  <img class="base" src="cut/base.jpg" alt="">
  <div class="beams"><div class="beam l"></div><div class="beam r"></div></div>
  __LAYERS__
  <div class="halo"></div>
  <div class="glint" style="left:70px;top:880px"></div>
  <div class="glint" style="left:1290px;top:860px;animation-delay:1s"></div>
  <div class="sparks" id="sparks"></div>
 </div></div>
 <div class="vignette"></div>
</div></div>
<script>
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sp = document.getElementById('sparks');
  for (let i = 0; i < 55; i++) {
    const e = document.createElement('i'); e.className = 'spark';
    const z = 8 + rnd() * 20, d = [3, 4, 6][i % 3];
    e.style.cssText = `left:${rnd()*1449}px;top:${1300 + rnd()*1250}px;width:${z}px;height:${z}px;--dx:${(rnd()-.5)*300}px;animation-duration:${d}s;animation-delay:${-rnd()*d}s`;
    sp.appendChild(e);
  }
  const LOOP = 12000;
  window.seek = (ms) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = ms; } };
  const stage = document.getElementById('stage');
  const fit = () => { stage.style.transform = `translate(-50%,-50%) scale(${Math.min(innerWidth / 1449, innerHeight / 2576)})`; };
  addEventListener('resize', fit); fit();
  if (!location.search.includes('render')) {
    addEventListener('load', () => { const t0 = performance.now();
      const tick = (n) => { seek((n - t0) % LOOP); requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  } else { seek(0); }
</script>
</body>
</html>'''
def layer(k, cls='', idattr=True, origin=None, extra='', fx=''):
    m=meta[k]; o=f'transform-origin:{origin};' if origin else ''
    f=''
    if fx:
        f=f'<div class="fx {fx}" style="-webkit-mask-image:url(cut/{k}.png);mask-image:url(cut/{k}.png);{extra}"></div>'
    return f'<div {"id=%s "%k if idattr else ""}class="L {cls}" style="left:{m["x"]}px;top:{m["y"]}px;width:{m["w"]}px;height:{m["h"]}px;{o}"><img src="cut/{k}.png" alt="">{f}</div>'
L=[]
L.append(layer('trumpL').replace('style="','style="--r:-2deg;'))
L.append(layer('trumpR').replace('style="','style="--r:2deg;'))
L.append(layer('drumL','drum')); L.append(layer('drumR','drum')); L.append(layer('drumC','drum'))
L.append(layer('palmL','sway2',origin='0% 50%'))
L.append(layer('palmR','sway',origin='100% 50%'))
L.append(layer('title',fx='shine',extra='animation-delay:1s'))
L.append(layer('shows',fx='shine gold',extra='animation-delay:2.5s'))
L.append(layer('info',fx='shine',extra='animation-delay:3.2s;opacity:.7'))
L.append(layer('domingo',fx='shine gold'))
L.append(layer('date',fx='shine',extra='animation-delay:2s'))
L.append(layer('logo',fx='shine',extra='animation-delay:.5s'))
for i in range(5):
    L.append(layer(f'sp{i}','sp').replace('class="L sp" style="',f'class="L sp" style="animation-delay:{i*0.18:.2f}s;'))
L.append(layer('palmTL','sway',origin='0% 0%'))
L.append(layer('palmTR','sway2',origin='100% 0%'))
open('/home/user/Kesyzegarra/aura-bar/index.html','w').write(html.replace('__LAYERS__','\n  '.join(L)))
