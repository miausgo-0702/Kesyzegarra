import json, sys
L = json.load(open(sys.argv[1] + '/layers.json'))['layers']
by = {l['name']: l for l in L}
order = ['panel', 'plato', 'aura', 'tag', 'vianda', 'viernes', 'pure', 'salsa', 'llevar', 'flecha', 'nube', 'boton']
SHINE = {'boton', 'nube', 'viernes'}

def pos(n):
    l = by[n]
    return f"left:{l['x']*100:.4f}%;top:{l['y']*100:.4f}%;width:{l['w']*100:.4f}%;height:{l['h']*100:.4f}%"

items = []
for n in order:
    inner = f'<img src="capas/{n}.png" alt="">'
    if n in SHINE:
        inner += f'<i class="shine" style="-webkit-mask-image:url(capas/{n}.png);mask-image:url(capas/{n}.png)"></i>'
    if n == 'plato':
        steam = ''.join(f'<s class="vapor" style="left:{x}%;animation-delay:{d}s"></s>' for x, d in [(38, 4.0), (50, 4.7), (62, 5.4)])
        items.append(f'<div class="L float" style="{pos(n)}"><div class="L2 plato">{inner}</div>{steam}</div>')
    elif n in ('flecha', 'nube', 'boton'):
        items.append(f'<div class="L {n}-loop" style="{pos(n)}"><div class="L2 {n}">{inner}</div></div>')
    else:
        items.append(f'<div class="L {n}" style="{pos(n)}">{inner}</div>')

html = f'''<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Aura Bar · Vianda viernes (animado)</title>
<style>
html,body{{margin:0;height:100%;background:#12052a;display:flex;align-items:center;justify-content:center;overflow:hidden}}
#stage{{position:relative;height:100vh;aspect-ratio:9/16;max-width:100vw;overflow:hidden;background:#2b0a75;container-type:size}}
@media (max-aspect-ratio:9/16){{#stage{{width:100vw;height:auto}}}}
.bg{{position:absolute;inset:-3%;background:url(capas/bg.jpg) center/cover;animation:bgIn .8s ease-out both, bgZoom 10s linear both}}
.L{{position:absolute}} .L2{{position:absolute;inset:0}}
.L img,.L2 img{{display:block;width:100%;height:100%}}
.shine{{position:absolute;inset:0;-webkit-mask-size:100% 100%;mask-size:100% 100%;
  background:linear-gradient(105deg,transparent 38%,rgba(255,255,255,.9) 50%,transparent 62%) no-repeat;
  background-size:250% 100%;background-position:150% 0;mix-blend-mode:overlay}}
.panel{{filter:drop-shadow(0 0 1.5cqw rgba(15,0,50,.45));animation:panel .9s cubic-bezier(.6,0,.2,1) .15s both}}
.aura{{animation:drop .8s cubic-bezier(.2,1.5,.4,1) .8s both}}
.tag{{animation:fadeUp .6s ease-out 1.15s both}}
.vianda{{animation:fromL .75s cubic-bezier(.2,1.3,.4,1) 1.35s both}}
.viernes{{animation:fromR .75s cubic-bezier(.2,1.3,.4,1) 1.65s both, punch .6s ease-in-out 6.6s both}}
.viernes .shine{{animation:shine 1.1s ease-in-out 2.6s both, shine2 1.1s ease-in-out 7.0s both}}
.pure{{animation:pop .7s cubic-bezier(.2,1.6,.4,1) 2.1s both}}
.salsa{{animation:wipe .7s ease-out 2.4s both}}
.plato{{filter:drop-shadow(0 1.6cqh 1.6cqh rgba(20,0,60,.45));animation:roll 1.3s cubic-bezier(.22,1.25,.4,1) 2.7s both}}
.float{{animation:float 3.2s ease-in-out 4.0s infinite}}
.vapor{{position:absolute;top:22%;width:11%;height:28%;margin-left:-5.5%;border-radius:50%;
  background:radial-gradient(ellipse at center,rgba(255,255,255,.75),rgba(255,255,255,0) 70%);
  filter:blur(.9cqw);opacity:0;animation:vapor 2.8s ease-out infinite}}
.llevar{{animation:write .9s steps(18,end) 3.7s both}}
.flecha{{animation:wipeDown .5s ease-out 4.5s both}}
.flecha-loop{{animation:nudge 1.2s ease-in-out 5.1s infinite}}
.nube{{transform-origin:12% 88%;animation:bubble .8s cubic-bezier(.2,1.6,.4,1) 4.8s both}}
.nube .shine{{animation:shine 1s ease-in-out 5.8s both}}
.nube-loop{{animation:bob 2.6s ease-in-out 5.6s infinite}}
.boton{{animation:rise .8s cubic-bezier(.2,1.5,.4,1) 5.5s both}}
.boton .shine{{animation:shine 1s ease-in-out 6.4s infinite}}
.boton-loop{{animation:pulse 1.4s ease-in-out 6.4s infinite}}
@keyframes bgIn{{from{{opacity:0}}to{{opacity:1}}}}
@keyframes bgZoom{{from{{transform:scale(1.08)}}to{{transform:scale(1)}}}}
@keyframes panel{{from{{clip-path:inset(0 0 100% 0)}}to{{clip-path:inset(0 0 0 0)}}}}
@keyframes drop{{from{{opacity:0;transform:translateY(-120%) scale(1.3)}}to{{opacity:1;transform:none}}}}
@keyframes fadeUp{{from{{opacity:0;transform:translateY(60%)}}to{{opacity:1;transform:none}}}}
@keyframes fromL{{from{{opacity:0;transform:translateX(-90%) skewX(-12deg)}}to{{opacity:1;transform:none}}}}
@keyframes fromR{{from{{opacity:0;transform:translateX(90%) skewX(12deg)}}to{{opacity:1;transform:none}}}}
@keyframes punch{{0%,100%{{transform:scale(1)}}40%{{transform:scale(1.09) rotate(-2deg)}}70%{{transform:scale(.98)}}}}
@keyframes pop{{from{{opacity:0;transform:scale(.2)}}to{{opacity:1;transform:none}}}}
@keyframes wipe{{from{{clip-path:inset(0 50% 0 50%)}}to{{clip-path:inset(0 0 0 0)}}}}
@keyframes wipeDown{{from{{clip-path:inset(0 0 100% 0)}}to{{clip-path:inset(0 0 0 0)}}}}
@keyframes write{{from{{clip-path:inset(0 100% 0 0)}}to{{clip-path:inset(0 0 0 0)}}}}
@keyframes roll{{from{{opacity:0;transform:translateY(75%) rotate(-200deg) scale(.55)}}20%{{opacity:1}}to{{opacity:1;transform:none}}}}
@keyframes float{{0%,100%{{transform:translateY(0)}}50%{{transform:translateY(-1.2%)}}}}
@keyframes vapor{{0%{{opacity:0;transform:translateY(20%) scaleX(.6)}}30%{{opacity:1}}100%{{opacity:0;transform:translateY(-60%) scaleX(1.3) skewX(10deg)}}}}
@keyframes nudge{{0%,100%{{transform:none}}50%{{transform:translate(9%,9%)}}}}
@keyframes bubble{{from{{opacity:0;transform:scale(0)}}to{{opacity:1;transform:none}}}}
@keyframes bob{{0%,100%{{transform:translateY(0) rotate(0)}}50%{{transform:translateY(-3%) rotate(2deg)}}}}
@keyframes rise{{from{{opacity:0;transform:translateY(130%) scale(.7)}}to{{opacity:1;transform:none}}}}
@keyframes pulse{{0%,100%{{transform:scale(1)}}50%{{transform:scale(1.05)}}}}
@keyframes shine{{from{{background-position:150% 0}}to{{background-position:-50% 0}}}}
@keyframes shine2{{from{{background-position:150% 0}}to{{background-position:-50% 0}}}}
</style></head>
<body>
<div id="stage">
<div class="bg"></div>
{chr(10).join(items)}
</div>
<script>
// Línea de tiempo de 10 s en bucle. Con ?render la página queda quieta y se maneja con seek(ms).
const DUR = 10000;
function seek(ms) {{ for (const a of document.getAnimations()) {{ a.pause(); a.currentTime = ms; }} }}
window.seek = seek;
if (!new URLSearchParams(location.search).has('render')) {{
  const t0 = performance.now();
  (function tick(now) {{ seek((now - t0) % DUR); requestAnimationFrame(tick); }})(t0);
}}
</script>
</body></html>
'''
open(sys.argv[2], 'w').write(html)
