// Animation d'ENTRÉE dans ScaleFlow (demande du propriétaire, 02/12/2026 : « à chaque refresh, une animation, tu rentres
// dans l'appli »). Un voile plein écran posé par-dessus tout (portail dans <body>) : le logo se pose, ses deux barres se
// tracent, le mot « scaleflow » monte lettre par lettre, puis le voile s'ouvre en iris depuis le logo pendant que
// l'application arrive derrière (léger zoom). ~1,9 s en tout, pendant lesquelles l'app se charge déjà dessous.
//   • `ready` = la session est lue : l'iris ne s'ouvre qu'après (sinon on verrait un écran vide).
//   • Un clic passe l'animation ; au bout de 6 s elle se ferme quoi qu'il arrive (elle ne bloque jamais l'app).
//   • « Moins d'animations » demandé par l'appareil → simple fondu court.
// L'état est publié sur <html data-sf-intro="in|out"> : c'est ce que lit le CSS pour faire arriver l'application.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const HOLD = 1150, OUT = 900, MAX = 6000

export default function Intro({ ready }: { ready: boolean }) {
  const [phase, setPhase] = useState<'in' | 'out' | 'done'>('in')
  const [held, setHeld] = useState(false)     // le logo a eu le temps de se poser
  const [forced, setForced] = useState(false) // délai maximum dépassé
  useEffect(() => {
    let reduce = false
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { /* ignore */ }
    const a = window.setTimeout(() => setHeld(true), reduce ? 200 : HOLD)
    const b = window.setTimeout(() => setForced(true), MAX)
    return () => { window.clearTimeout(a); window.clearTimeout(b) }
  }, [])
  useEffect(() => { if (phase === 'in' && ((held && ready) || forced)) setPhase('out') }, [phase, held, ready, forced])
  useEffect(() => {
    if (phase !== 'out') return
    const t = window.setTimeout(() => setPhase('done'), OUT)
    return () => window.clearTimeout(t)
  }, [phase])
  useEffect(() => {
    const h = document.documentElement
    if (phase === 'done') delete h.dataset.sfIntro; else h.dataset.sfIntro = phase
    return () => { delete h.dataset.sfIntro }
  }, [phase])
  if (phase === 'done' || typeof document === 'undefined') return null
  return createPortal(
    <div className={`sfi sfi-${phase}`} aria-hidden="true" onClick={() => setHeld(true)}>
      <style>{CSS}</style>
      <span className="sfi-grid" /><span className="sfi-orb sfi-orb1" /><span className="sfi-orb sfi-orb2" />
      <div className="sfi-core">
        <span className="sfi-ring" /><span className="sfi-ring sfi-ring2" />
        <span className="sfi-logo"><i /><i /></span>
        <span className="sfi-word" data-no-tr>{'scaleflow'.split('').map((c, i) => <i key={i} style={{ animationDelay: `${420 + i * 38}ms` }} className={i >= 5 ? 'dim' : ''}>{c}</i>)}</span>
        <span className="sfi-line"><i /></span>
      </div>
    </div>,
    document.body,
  )
}

const CSS = `
@property --sfi-r{syntax:'<length>';inherits:false;initial-value:0px}
.sfi{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#060607;cursor:pointer;
  -webkit-mask:radial-gradient(circle at 50% 47%,transparent calc(var(--sfi-r) - 110px),#000 var(--sfi-r));mask:radial-gradient(circle at 50% 47%,transparent calc(var(--sfi-r) - 110px),#000 var(--sfi-r))}
.sfi-out{pointer-events:none;animation:sfiIris ${OUT}ms cubic-bezier(.76,0,.24,1) forwards}
@keyframes sfiIris{0%{--sfi-r:0px;opacity:1}78%{opacity:1}100%{--sfi-r:150vmax;opacity:0}}
.sfi i{font-style:normal}
.sfi-grid{position:absolute;left:-50%;right:-50%;bottom:-14%;height:74%;background-image:linear-gradient(rgba(167,139,250,.18) 1px,transparent 1px),linear-gradient(90deg,rgba(167,139,250,.18) 1px,transparent 1px);background-size:68px 68px;transform:perspective(640px) rotateX(64deg);transform-origin:50% 0;
  -webkit-mask-image:linear-gradient(180deg,transparent,#000 34%,transparent 94%);mask-image:linear-gradient(180deg,transparent,#000 34%,transparent 94%);animation:sfiGrid 1.4s linear infinite,sfiFade .7s ease both}
@keyframes sfiGrid{to{background-position:0 68px,0 0}}
@keyframes sfiFade{from{opacity:0}}
.sfi-orb{position:absolute;border-radius:999px;filter:blur(90px);animation:sfiFade 1s ease both}
.sfi-orb1{width:46vmax;height:46vmax;left:50%;top:44%;margin:-23vmax 0 0 -23vmax;background:radial-gradient(circle,rgba(124,58,237,.55),transparent 62%)}
.sfi-orb2{width:30vmax;height:30vmax;left:62%;top:58%;margin:-15vmax 0 0 -15vmax;background:radial-gradient(circle,rgba(236,72,153,.35),transparent 62%)}
.sfi-core{position:relative;display:flex;flex-direction:column;align-items:center;gap:22px;margin-top:-6vh}
.sfi-out .sfi-core{animation:sfiZoom ${OUT}ms cubic-bezier(.76,0,.24,1) forwards}
@keyframes sfiZoom{to{transform:scale(9);opacity:0;filter:blur(6px)}}
.sfi-logo{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:11px;width:88px;height:88px;border-radius:26px;background:linear-gradient(135deg,#8B7CF6,#6D5AE6);box-shadow:0 24px 70px -14px rgba(124,98,232,.95),0 0 0 1px rgba(255,255,255,.14) inset;animation:sfiLogo .85s cubic-bezier(.2,1.5,.3,1) both}
@keyframes sfiLogo{0%{transform:scale(.2) rotate(-28deg);opacity:0;border-radius:44px}100%{transform:none;opacity:1}}
.sfi-logo i{width:38px;height:8px;border-radius:99px;background:#fff;transform-origin:0 50%;animation:sfiBar .5s cubic-bezier(.16,1,.3,1) both}
.sfi-logo i:nth-child(1){transform:skewX(-14deg);animation-delay:.28s;--sk:-14deg}
.sfi-logo i:nth-child(2){transform:skewX(14deg);animation-delay:.4s;--sk:14deg;transform-origin:100% 50%}
@keyframes sfiBar{from{transform:skewX(var(--sk)) scaleX(0);opacity:0}to{transform:skewX(var(--sk)) scaleX(1);opacity:1}}
.sfi-ring{position:absolute;left:50%;top:44px;width:88px;height:88px;margin:-44px 0 0 -44px;border-radius:26px;border:1.5px solid rgba(167,139,250,.75);animation:sfiRing 1.5s cubic-bezier(.16,1,.3,1) .25s infinite both}
.sfi-ring2{animation-delay:.75s;border-color:rgba(244,114,182,.6)}
@keyframes sfiRing{0%{transform:scale(1);opacity:.9}100%{transform:scale(3.1);opacity:0}}
.sfi-word{display:flex;font-size:30px;font-weight:800;letter-spacing:-0.045em;color:#F4F4F5;overflow:hidden;padding:2px 2px 6px}
.sfi-word i{display:inline-block;transform:translateY(120%);animation:sfiUp .6s cubic-bezier(.16,1,.3,1) forwards}
.sfi-word i.dim{color:#8B8B94}
@keyframes sfiUp{to{transform:none}}
.sfi-line{width:150px;height:2px;border-radius:99px;background:rgba(255,255,255,.09);overflow:hidden}
.sfi-line i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#A78BFA,#F472B6);transform-origin:0 50%;animation:sfiLoad ${HOLD}ms cubic-bezier(.3,0,.2,1) both}
@keyframes sfiLoad{from{transform:scaleX(0)}to{transform:scaleX(1)}}
/* l'application arrive derrière l'iris */
html[data-sf-intro="out"] #root{animation:sfiApp ${OUT}ms cubic-bezier(.16,1,.3,1) both}
@keyframes sfiApp{from{opacity:.25;transform:scale(1.045)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){
  .sfi *,.sfi{animation:none!important}.sfi-word i{transform:none}
  .sfi-out{opacity:0;transition:opacity .3s ease}
  html[data-sf-intro="out"] #root{animation:none}
}
`
