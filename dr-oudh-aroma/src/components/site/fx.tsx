// Efectos visuales del sitio: tinta de oro fundido (WebGL), brillo del cursor, grano,
// barra de progreso, apariciones al hacer scroll, botones magnéticos y tarjetas con inclinación.
import { useEffect, useState, useRef, type ReactNode } from "react"
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type HTMLMotionProps } from "motion/react"
import { cn } from "@/lib/utils"

/* ------------------------------------------------------------ tinta fundida */
const FRAG = `
precision highp float;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_hover;

vec2 hash(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return -1.0+2.0*fract(sin(p)*43758.5453123);}
float noise(vec2 p){
  const float K1=0.366025404;const float K2=0.211324865;
  vec2 i=floor(p+(p.x+p.y)*K1);vec2 a=p-i+(i.x+i.y)*K2;
  float m=step(a.y,a.x);vec2 o=vec2(m,1.0-m);
  vec2 b=a-o+K2;vec2 c=a-1.0+2.0*K2;
  vec3 h=max(0.5-vec3(dot(a,a),dot(b,b),dot(c,c)),0.0);
  vec3 n=h*h*h*h*vec3(dot(a,hash(i)),dot(b,hash(i+o)),dot(c,hash(i+1.0)));
  return dot(n,vec3(70.0));
}
float fbm(vec2 p){float f=0.0;float a=0.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){f+=a*noise(p);p=m*p;a*=0.5;}return f;}

void main(){
  vec2 uv=gl_FragCoord.xy/u_res.xy;
  vec2 p=(gl_FragCoord.xy-0.5*u_res.xy)/u_res.y;
  float t=u_time*0.06;
  vec2 m=(u_mouse-0.5*u_res.xy)/u_res.y;
  float d=length(p-m);
  // el cursor empuja la tinta
  p+=(p-m)*0.18*u_hover*exp(-d*3.2);
  vec2 q=vec2(fbm(p*1.4+vec2(0.0,t)),fbm(p*1.4+vec2(5.2,1.3)-t));
  vec2 r=vec2(fbm(p*1.6+2.2*q+vec2(1.7,9.2)+t*0.8),fbm(p*1.6+2.2*q+vec2(8.3,2.8)-t*0.6));
  float f=fbm(p*1.2+2.6*r);
  float veins=smoothstep(0.0,0.9,abs(sin((f+r.x)*6.0+t*2.0)));
  vec3 black=vec3(0.30,0.03,0.07);
  vec3 bronze=vec3(0.83,0.16,0.27);
  vec3 gold=vec3(0.95,0.60,0.10);
  vec3 cream=vec3(1.0,0.95,0.85);
  vec3 col=mix(black,bronze,smoothstep(-0.2,0.7,f+0.3*q.y));
  col=mix(col,gold,pow(smoothstep(0.35,0.95,f+0.25*r.y),2.0)*0.9);
  col+=cream*pow(1.0-veins,14.0)*0.35*smoothstep(0.0,0.6,f+0.4);
  col+=gold*0.22*exp(-d*4.0)*u_hover;
  // viñeta y fundido hacia el negro de la página
  col*=mix(0.55,1.0,smoothstep(1.4,0.25,length((uv-vec2(0.5,0.55))*vec2(1.3,1.0))));
  gl_FragColor=vec4(col,1.0);
}`

export function MoltenInk({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const reduce = useReducedMotion()
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false })
    if (!gl) {
      canvas.style.background = "radial-gradient(80% 60% at 60% 40%, #5a4217, #080a07 70%)"
      return
    }
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return s
    }
    const prog = gl.createProgram()!
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}"))
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, "p")
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const uRes = gl.getUniformLocation(prog, "u_res")
    const uTime = gl.getUniformLocation(prog, "u_time")
    const uMouse = gl.getUniformLocation(prog, "u_mouse")
    const uHover = gl.getUniformLocation(prog, "u_hover")

    const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6
    const mouse = { x: 0, y: 0, tx: 0, ty: 0, h: 0, th: 0 }
    const resize = () => {
      const r = canvas.getBoundingClientRect()
      canvas.width = Math.max(1, Math.floor(r.width * scale))
      canvas.height = Math.max(1, Math.floor(r.height * scale))
      gl.viewport(0, 0, canvas.width, canvas.height)
      mouse.tx = mouse.x = canvas.width * 0.62
      mouse.ty = mouse.y = canvas.height * 0.55
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect()
      mouse.tx = (e.clientX - r.left) * scale
      mouse.ty = (r.height - (e.clientY - r.top)) * scale
      mouse.th = e.clientY < r.bottom ? 1 : 0
    }
    window.addEventListener("pointermove", move)

    let raf = 0
    let visible = true
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    io.observe(canvas)
    const start = performance.now()
    const frame = () => {
      raf = requestAnimationFrame(frame)
      if (!visible) return
      mouse.x += (mouse.tx - mouse.x) * 0.06
      mouse.y += (mouse.ty - mouse.y) * 0.06
      mouse.h += (mouse.th - mouse.h) * 0.04
      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform1f(uTime, reduce ? 12 : (performance.now() - start) / 1000)
      gl.uniform2f(uMouse, mouse.x, mouse.y)
      gl.uniform1f(uHover, mouse.h)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    frame()
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener("pointermove", move)
    }
  }, [reduce])
  return <canvas ref={ref} aria-hidden="true" className={cn("block h-full w-full", className)} />
}

/* --------------------------------------------------------- brillo del cursor */
export function CursorGlow() {
  const x = useMotionValue(-400)
  const y = useMotionValue(-400)
  const sx = useSpring(x, { stiffness: 120, damping: 22 })
  const sy = useSpring(y, { stiffness: 120, damping: 22 })
  useEffect(() => {
    if (window.matchMedia("(pointer: coarse)").matches) return
    const m = (e: PointerEvent) => {
      x.set(e.clientX - 200)
      y.set(e.clientY - 200)
    }
    window.addEventListener("pointermove", m)
    return () => window.removeEventListener("pointermove", m)
  }, [x, y])
  return (
    <motion.div
      aria-hidden="true"
      style={{ x: sx, y: sy }}
      className="pointer-events-none fixed left-0 top-0 z-[1] size-[400px] rounded-full bg-[radial-gradient(circle,rgba(212,42,68,0.10),transparent_65%)]"
    />
  )
}

/* -------------------------------------------------------------------- grano */
export function Grain() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] opacity-[0.06] mix-blend-overlay"
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")",
      }}
    />
  )
}

/* ------------------------------------------------------- progreso de scroll */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30 })
  return <motion.div aria-hidden="true" style={{ scaleX }} className="fixed inset-x-0 top-0 z-[70] origin-left h-[3px] bg-[linear-gradient(90deg,#d42a44,#e8541f,#f2a516)]" />
}

/* ------------------------------------------------------------------ reveal */
export function Reveal({ children, delay = 0, y = 28, className, ...rest }: { children: ReactNode; delay?: number; y?: number; className?: string } & Omit<HTMLMotionProps<"div">, "children">) {
  return (
    <motion.div
      initial={{ opacity: 0, y, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  )
}

/** Título que aparece letra por letra desde abajo. */
export function SplitTitle({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
  let n = 0
  return (
    <span aria-label={text} className={className}>
      {text.split(" ").map((w, wi) => (
        <span key={wi} aria-hidden="true" className="inline-block overflow-hidden pb-[0.12em] align-bottom">
          {[...w].map((c, ci) => {
            const i = n++
            return (
              <motion.span
                key={ci}
                className="inline-block"
                initial={{ y: "110%", rotate: 6 }}
                whileInView={{ y: "0%", rotate: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: delay + i * 0.025 }}
              >
                {c}
              </motion.span>
            )
          })}
          {wi < text.split(" ").length - 1 ? " " : null}
        </span>
      ))}
    </span>
  )
}

/* --------------------------------------------------------------- magnético */
export function Magnetic({ children, strength = 0.3, className }: { children: ReactNode; strength?: number; className?: string }) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const sx = useSpring(x, { stiffness: 220, damping: 18, mass: 0.5 })
  const sy = useSpring(y, { stiffness: 220, damping: 18, mass: 0.5 })
  return (
    <motion.div
      className={cn("inline-block", className)}
      style={{ x: sx, y: sy }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return
        const r = e.currentTarget.getBoundingClientRect()
        x.set((e.clientX - r.left - r.width / 2) * strength)
        y.set((e.clientY - r.top - r.height / 2) * strength)
      }}
      onPointerLeave={() => {
        x.set(0)
        y.set(0)
      }}
    >
      {children}
    </motion.div>
  )
}

/* -------------------------------------------------------------------- tilt */
export function Tilt({ children, className, max = 9 }: { children: ReactNode; className?: string; max?: number }) {
  const rx = useMotionValue(0)
  const ry = useMotionValue(0)
  const gx = useMotionValue(50)
  const gy = useMotionValue(50)
  const srx = useSpring(rx, { stiffness: 180, damping: 20 })
  const sry = useSpring(ry, { stiffness: 180, damping: 20 })
  const shine = useTransform([gx, gy], ([a, b]) => `radial-gradient(420px circle at ${a}% ${b}%, rgba(255,255,255,0.35), transparent 45%)`)
  return (
    <motion.div
      className={cn("relative [transform-style:preserve-3d]", className)}
      style={{ rotateX: srx, rotateY: sry, transformPerspective: 900 }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return
        const r = e.currentTarget.getBoundingClientRect()
        const px = (e.clientX - r.left) / r.width
        const py = (e.clientY - r.top) / r.height
        ry.set((px - 0.5) * max * 2)
        rx.set(-(py - 0.5) * max * 2)
        gx.set(px * 100)
        gy.set(py * 100)
      }}
      onPointerLeave={() => {
        rx.set(0)
        ry.set(0)
      }}
    >
      {children}
      <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit]" style={{ background: shine }} />
    </motion.div>
  )
}

/* ------------------------------------------------------------------ marquee */
export function Marquee({ items, className, speed = 40 }: { items: string[]; className?: string; speed?: number }) {
  const row = [...items, ...items]
  return (
    <div className={cn("relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]", className)}>
      <motion.div className="flex w-max gap-10 whitespace-nowrap" animate={{ x: ["0%", "-50%"] }} transition={{ duration: speed, ease: "linear", repeat: Infinity }}>
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-10 font-display text-2xl uppercase text-current sm:text-4xl">
            {t}
            <span className="text-saffron">✦</span>
          </span>
        ))}
      </motion.div>
    </div>
  )
}

/** Humo/partículas doradas flotando (CSS + motion, sin canvas). */
export function GoldDust({ count = 18, className }: { count?: number; className?: string }) {
  const reduce = useReducedMotion()
  if (reduce) return null
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {Array.from({ length: count }, (_, i) => {
        const left = (i * 53) % 100
        const size = 2 + ((i * 7) % 4)
        const dur = 9 + ((i * 13) % 9)
        return (
          <motion.span
            key={i}
            className="absolute bottom-[-10px] rounded-full bg-saffron shadow-[0_0_10px_rgba(242,165,22,0.9)]"
            style={{ left: `${left}%`, width: size, height: size }}
            animate={{ y: [0, -700], x: [0, (i % 2 ? 1 : -1) * 40], opacity: [0, 0.8, 0] }}
            transition={{ duration: dur, repeat: Infinity, delay: (i * 0.7) % dur, ease: "easeOut" }}
          />
        )
      })}
    </div>
  )
}

/* ---------------------------------------------------- cursor personalizado */
/** Punto + anillo que sigue al mouse; crece sobre links y muestra una etiqueta (data-cursor). */
export function Cursor() {
  const x = useMotionValue(-100)
  const y = useMotionValue(-100)
  const rx = useSpring(x, { stiffness: 260, damping: 26, mass: 0.6 })
  const ry = useSpring(y, { stiffness: 260, damping: 26, mass: 0.6 })
  const [state, setState] = useState<{ on: boolean; hover: boolean; label: string; down: boolean }>({ on: false, hover: false, label: "", down: false })
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    document.documentElement.classList.add("has-cursor")
    const move = (e: PointerEvent) => {
      x.set(e.clientX)
      y.set(e.clientY)
      const el = (e.target as HTMLElement | null)?.closest?.("a,button,[role=button],input,textarea,select,label,[data-cursor]") as HTMLElement | null
      const label = el?.closest<HTMLElement>("[data-cursor]")?.dataset.cursor ?? ""
      setState((s) => (s.on && s.hover === !!el && s.label === label ? s : { ...s, on: true, hover: !!el, label }))
    }
    const down = () => setState((s) => ({ ...s, down: true }))
    const up = () => setState((s) => ({ ...s, down: false }))
    const leave = () => setState((s) => ({ ...s, on: false }))
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerdown", down)
    window.addEventListener("pointerup", up)
    document.addEventListener("pointerleave", leave)
    return () => {
      document.documentElement.classList.remove("has-cursor")
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerdown", down)
      window.removeEventListener("pointerup", up)
      document.removeEventListener("pointerleave", leave)
    }
  }, [x, y])
  const size = state.label ? 92 : state.hover ? 54 : 34
  return (
    <div aria-hidden="true" className={cn("pointer-events-none fixed inset-0 z-[110] transition-opacity duration-300", state.on ? "opacity-100" : "opacity-0")}>
      <motion.div style={{ x: rx, y: ry }} className="absolute left-0 top-0">
        <motion.div
          animate={{ width: size, height: size, scale: state.down ? 0.8 : 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 22 }}
          className={cn("grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-primary", state.label ? "bg-primary" : state.hover ? "bg-primary/15" : "bg-transparent")}
        >
          {state.label ? <span className="font-display text-[11px] uppercase tracking-wide text-primary-foreground">{state.label}</span> : null}
        </motion.div>
      </motion.div>
      <motion.div style={{ x, y }} className="absolute left-0 top-0">
        <div className="size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" />
      </motion.div>
    </div>
  )
}
