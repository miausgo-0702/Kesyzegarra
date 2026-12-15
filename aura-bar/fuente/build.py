import json, sys
L = json.load(open(sys.argv[1] + '/layers.json'))['layers']
order = ['star', 'tray', 'aura', 'bar', 'tag', 'vianda', 'tortilla', 'ensalada', 'valor', 'precio', 'ribbon', 'footer']
by = {l['name']: l for l in L}

def pos(n):
    l = by[n]
    return f"left:{l['x']*100:.4f}%;top:{l['y']*100:.4f}%;width:{l['w']*100:.4f}%;height:{l['h']*100:.4f}%"

items = []
for n in order:
    shine = n in ('tortilla', 'ribbon', 'precio', 'aura')
    inner = f'<img src="capas/{n}.png" alt="">'
    if shine:
        inner += f'<i class="shine" style="-webkit-mask-image:url(capas/{n}.png);mask-image:url(capas/{n}.png)"></i>'
    if n == 'tray':
        items.append(f'<div class="L float" style="{pos(n)}"><div class="L2 {n}">{inner}</div></div>')
    else:
        items.append(f'<div class="L {n}" style="{pos(n)}">{inner}</div>')

sparkles = ''.join(
    f'<b class="spk" style="left:{x}%;top:{y}%;--s:{s};animation-delay:{d}s"></b>'
    for x, y, s, d in [(12, 44, 1, 4.0), (86, 47, .8, 4.4), (90, 70, 1.1, 4.8), (9, 72, .7, 5.2),
                       (50, 39.5, .6, 5.6), (78, 79, .9, 6.0), (24, 80, .75, 6.4)])

html = f'''<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Aura Bar · Vianda lunes (animado)</title>
<style>
html,body{{margin:0;height:100%;background:#12052a;display:flex;align-items:center;justify-content:center;overflow:hidden}}
#stage{{position:relative;height:100vh;aspect-ratio:9/16;max-width:100vw;overflow:hidden;background:#2a0b62;container-type:size}}
@media (max-aspect-ratio:9/16){{#stage{{width:100vw;height:auto}}}}
.bg{{position:absolute;inset:-4%;background:url(capas/bg.jpg) center/cover;animation:bgIn 1s ease-out both, bgZoom 10s linear both}}
.L{{position:absolute}} .L img,.L2 img{{display:block;width:100%;height:100%}}
.L2{{position:absolute;inset:0}}
.shine{{position:absolute;inset:0;-webkit-mask-size:100% 100%;mask-size:100% 100%;
  background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.85) 50%,transparent 65%) no-repeat;
  background-size:250% 100%;background-position:150% 0;mix-blend-mode:overlay;animation:shine 1.1s ease-in-out both}}
.aura,.bar,.tag,.vianda,.tortilla,.ensalada,.valor,.precio,.footer{{filter:drop-shadow(0 .35cqh .5cqh rgba(25,0,60,.55))}}
.aura{{animation:drop .9s cubic-bezier(.2,1.4,.4,1) .3s both}}
.aura .shine{{animation-delay:1.3s}}
.bar{{animation:wipe .7s ease-out .9s both}}
.tag{{animation:fadeUp .7s ease-out 1.2s both}}
.vianda{{animation:slideL .8s cubic-bezier(.2,1.3,.4,1) 1.5s both}}
.tortilla{{animation:pop .8s cubic-bezier(.2,1.6,.4,1) 1.9s both}}
.tortilla .shine{{animation:shine 1.2s ease-in-out 2.8s both, shine2 1.2s ease-in-out 7.6s both}}
.ensalada{{animation:wipe .8s ease-out 2.3s both}}
.star{{transform-origin:50% 50%;animation:spinIn 1s cubic-bezier(.2,1.3,.4,1) 2.6s both, wobble 6s ease-in-out 3.6s infinite}}
.float{{animation:float 3s ease-in-out 4.2s infinite}}
.tray{{filter:drop-shadow(0 1.2cqh 1.4cqh rgba(35,0,70,.5));animation:trayIn 1.1s cubic-bezier(.25,1.35,.45,1) 3.0s both}}
.valor{{animation:slideUp .7s cubic-bezier(.2,1.3,.4,1) 4.0s both}}
.precio{{transform-origin:15% 55%;animation:stamp .6s cubic-bezier(.2,1.6,.4,1) 4.5s both, pulse 1.6s ease-in-out 5.3s infinite}}
.precio .shine{{animation-delay:5.0s}}
.ribbon{{animation:ribbon .7s cubic-bezier(.2,1.4,.4,1) 5.0s both}}
.ribbon .shine{{animation:shine 1.1s ease-in-out 6.0s both, shine2 1.1s ease-in-out 8.4s both}}
.footer{{animation:fadeUp .7s ease-out 5.6s both}}
.spk{{position:absolute;width:calc(4.5cqw*var(--s));aspect-ratio:1;margin:calc(-2.25cqw*var(--s));
  background:#fff;clip-path:polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%);
  filter:drop-shadow(0 0 .8cqw #ffe28a);animation:twinkle 2.4s ease-in-out infinite both;opacity:0}}
@keyframes bgIn{{from{{opacity:0}}to{{opacity:1}}}}
@keyframes bgZoom{{from{{transform:scale(1.1)}}to{{transform:scale(1)}}}}
@keyframes drop{{from{{opacity:0;transform:translateY(-40%) scale(1.5);filter:blur(8px)}}to{{opacity:1;transform:none;filter:drop-shadow(0 .35cqh .5cqh rgba(25,0,60,.55))}}}}
@keyframes wipe{{from{{clip-path:inset(0 50% 0 50%);opacity:0}}20%{{opacity:1}}to{{clip-path:inset(0 0 0 0);opacity:1}}}}
@keyframes fadeUp{{from{{opacity:0;transform:translateY(40%)}}to{{opacity:1;transform:none}}}}
@keyframes slideL{{from{{opacity:0;transform:translateX(-110%) skewX(-18deg)}}to{{opacity:1;transform:none}}}}
@keyframes slideUp{{from{{opacity:0;transform:translateY(80%)}}to{{opacity:1;transform:none}}}}
@keyframes pop{{from{{opacity:0;transform:scale(.2)}}to{{opacity:1;transform:none}}}}
@keyframes stamp{{from{{opacity:0;transform:scale(2.6) rotate(-14deg)}}to{{opacity:1;transform:none}}}}
@keyframes pulse{{0%,100%{{transform:scale(1)}}50%{{transform:scale(1.08)}}}}
@keyframes ribbon{{from{{opacity:0;transform:scaleX(0)}}to{{opacity:1;transform:none}}}}
@keyframes spinIn{{from{{opacity:0;transform:scale(0) rotate(-200deg)}}to{{opacity:1;transform:none}}}}
@keyframes wobble{{0%,100%{{transform:rotate(0) scale(1)}}50%{{transform:rotate(3deg) scale(1.025)}}}}
@keyframes trayIn{{from{{opacity:0;transform:translateY(-130%) rotate(-25deg) scale(.8)}}25%{{opacity:1}}to{{opacity:1;transform:none}}}}
@keyframes float{{0%,100%{{transform:translateY(0) rotate(0)}}50%{{transform:translateY(-1.6%) rotate(-1.2deg)}}}}
@keyframes shine{{from{{background-position:150% 0}}to{{background-position:-50% 0}}}}
@keyframes shine2{{from{{background-position:150% 0}}to{{background-position:-50% 0}}}}
@keyframes twinkle{{0%,100%{{opacity:0;transform:scale(.2) rotate(0)}}50%{{opacity:1;transform:scale(1) rotate(90deg)}}}}
</style></head>
<body>
<div id="stage">
<div class="bg"></div>
{chr(10).join(items)}
{sparkles}
</div>
<script>
// Línea de tiempo de 10 s en bucle. ?t=segundos congela un cuadro (para renderizar).
const DUR = 10000;
const q = new URLSearchParams(location.search);
function seek(ms) {{ for (const a of document.getAnimations()) {{ a.pause(); a.currentTime = ms; }} }}
window.seek = seek;
if (!q.has('render')) {{
  const t0 = performance.now();
  (function tick(now) {{ seek((now - t0) % DUR); requestAnimationFrame(tick); }})(t0);
}}
</script>
</body></html>
'''
open(sys.argv[2], 'w').write(html)
