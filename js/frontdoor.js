(() => {
  const FIRST_ASK = 8.7, AGAIN = 0.3, DIAL_MAX = 10
  const root = document.querySelector('[data-fd]')
  if (!root) return
  const one = s => root.querySelector(s)
  const all = s => [...root.querySelectorAll(s)]
  const set = (el,key,value) => el?.setAttribute(key,value)
  const fade = (el,v) => set(el,'opacity',v)
  const turn = (el,a) => set(el,'transform',`rotate(${a} ${el?.dataset.pivot || '0 0'})`)
  function ease(t) {
    t=Math.min(1,Math.max(0,t))
    return t*t*(3-2*t)
  }
  const first = one('[data-fd-needle="first"]'), again = one('[data-fd-needle="again"]')
  const dial = (el,v) => turn(el,270*v/DIAL_MAX-135)
  const leds = all('[data-fd-led]'), flows = all('[data-fd-flow]')
  const arm = one('[data-fd-bar]'), pass = one('[data-fd-pass]')
  const digits = all('[data-fd-digit]')
  const cards = all('[data-fd-card]').map(el => {
    const home = document.createComment(''), tick = el.querySelector('[data-fd-tick]')
    el.before(home)
    let path = []
    try {
      path = JSON.parse(el.dataset.stations).map(t=>t.slice(10,-1).split(' ').map(Number))
    } catch { return null }
    return {el,home,tick,path,flat:el.querySelector('[data-flat]'),upright:el.querySelector('[data-upright]'),
      origin:el.dataset.origin,offset:+el.dataset.fdOffset,id:+el.dataset.fdCard,
      rest:el.getAttribute('transform'),mark:tick?.getAttribute('opacity')}
  }).filter(c=>c && c.path.length>1).sort((a,b)=>a.offset-b.offset)
  const prefix = one('[data-fd-prefix]')
  const pickup = one('[data-fd-pickup]')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let raf=0, last, near=false, started=false, hover=false, focus=false
  let clock=0, arrival=0, next=0, index=0, active, total=8621, roll=1
  const state = v => root.dataset.fdState=v
  function pose(c,moving) {
    fade(c.flat,moving?0:1)
    fade(c.upright,moving?1:0)
  }
  function park(c) {
    if (!c) return
    if (c.slot!==c.id) c.home.after(c.el)
    fade(prefix,1)
    fade(pickup,0)
    pose(c,false)
    set(c.el,'transform',c.rest)
    fade(c.el,1)
    fade(c.tick,c.mark)
    active=null
  }
  function start(c,duration) {
    if (!c) return
    active=c
    c.age=0
    c.duration=duration
    c.slot=c.id
  }
  function move(dt) {
    const c=active
    if (!c) return 0
    c.age+=dt
    const age=c.age, t=(age-100)/c.duration
    if (age<100) { fade(c.el,c.id<2?1:1-ease(age/100)); return 0 }
    if (t>=1) {
      if (t>=1+100/c.duration) {park(c);return 0}
      if (c.slot!==c.id) c.home.after(c.el)
      c.slot=c.id
      fade(pickup,0)
      fade(prefix,1)
      pose(c,false)
      set(c.el,'transform',c.rest)
      fade(c.tick,c.mark)
      fade(c.el,ease((age-c.duration-100)/100))
      return 0
    }
    const p=t*(c.path.length-1), i=Math.floor(p), f=ease(p-i)
    const xy=c.path[i].map((a,j)=>a+(c.path[i+1][j]-a)*f)
    // Move between settled paint positions only when crossing assemblies.
    const slot=p<1.55?0:p<2.45?2:p<c.path.length-2?4:5
    if (c.slot!==slot && !(p<1 && c.id===1)) {
      cards.find(a=>a.id===slot)?.home.after(c.el)
      c.slot=slot
    }
    pose(c,true)
    let transform=`translate(${xy.join(' ')})`
    if (p>5 && c.origin) {
      // Preserve the projected width axis while tipping the card down the chute.
      const [x,y]=c.origin.split(' ').map(Number)
      const f=ease((p-5)*4)
      const [a,b,d,e]=c.el.dataset.slope.split(' ').map(Number)
      transform+=` translate(${x} ${y}) matrix(${1+a*f} ${b*f} ${d*f} ${1+e*f} 0 0) translate(${-x} ${-y})`
    }
    set(c.el,'transform',transform)
    fade(c.el,(c.id<2?1:ease(t*14))*ease((1-t)*18))
    if (c.id===1) {
      const acquired=ease((p-2.8)*3)
      fade(prefix,1-.7*acquired*ease(5-p))
      fade(pickup,acquired)
    }
    fade(c.tick,ease(p-c.path.length+2.5))
    return ease(1-Math.abs(p-1.94)*2)
  }
  function count(n,dt) {
    const old=Math.floor(total)
    total+=n
    if (old!==Math.floor(total)) roll=0
    if (roll>=1) return
    roll=Math.min(1,roll+dt/230)
    const value=Math.floor(total).toString().padStart(6,'0')
    digits.forEach(el=>{
      const i=+el.dataset.fdDigit
      if (el.textContent!==value[i] || el.hasAttribute('dy')) {
        if (roll>=.5) el.textContent=value[i]
        set(el,'dy',roll<.5?-25*ease(2*roll):25*ease(2-2*roll))
        if (roll===1) el.removeAttribute('dy')
      }
    })
  }
  function frame(now) {
    const dt=Math.min(33,now-(last??now))
    last=now
    const busy=hover||focus, speed=busy?3.5:1
    clock+=dt*speed
    let add=.000006*dt
    if (root.dataset.fdState==='running') {
      const prev=arrival
      arrival+=dt
      dial(first,FIRST_ASK*ease(arrival/1800))
      dial(again,AGAIN*ease((arrival-1900)/320))
      if (prev<1900 && arrival>=1900) {park(active);start(cards[1],680)}
      if (arrival>=2850) {state('idle');add+=1;next=clock+3100;index=0}
    } else if (clock>=next && cards.length && !active) {
      const c=cards[index]
      index=(index+1)%cards.length
      next=clock+(cards[index].offset-c.offset+cards.length*3100)%(cards.length*3100 || 1)
      if (next===clock) next+=3100
      start(c,c.id===1?740:1700)
    }
    const pulse=move(root.dataset.fdState==='running'?dt:dt*speed)
    turn(arm,-65*pulse)
    leds.forEach((el,i)=>fade(el,(busy ? .85 : .63)+.14*Math.sin(clock/570+i)))
    fade(pass,.48+.52*pulse)
    root.toggleAttribute?.("data-passing",pulse>.45)
    flows.forEach(el=>set(el,'stroke-dashoffset',-(clock/16)%100))
    count(add,dt)
    raf=requestAnimationFrame(frame)
  }
  function sync() {
    cancelAnimationFrame(raf)
    last=undefined
    if (reduced.matches) {
      park(active)
      started=false
      root.removeAttribute("data-passing")
      state('rest')
      dial(first,FIRST_ASK);dial(again,AGAIN);turn(arm,0)
      leds.forEach(el=>fade(el,1))
      flows.forEach(el=>set(el,'stroke-dashoffset',0))
      count(0,240)
    } else if (near && started && !document.hidden) raf=requestAnimationFrame(frame)
  }
  function replay() {
    if (reduced.matches) return
    park(active)
    started=true
    arrival=0
    state('running')
    start(cards[0],1600)
    sync()
  }
  root.removeAttribute("data-passing")
  state('rest')
  if (!root.hasAttribute('tabindex')) root.tabIndex=0
  root.addEventListener('pointerenter',()=>hover=true)
  root.addEventListener('pointerleave',()=>hover=false)
  root.addEventListener('focus',()=>focus=true)
  root.addEventListener('blur',()=>focus=false)
  document.querySelectorAll('[data-fd-replay]').forEach(el=>el.addEventListener('click',replay))
  document.addEventListener('visibilitychange',sync)
  let visible=false
  const check=()=>visible && !started ? replay() : sync()
  reduced.addEventListener('change',check)
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e])=>{near=e.isIntersecting;sync()},{rootMargin:'80px'}).observe(root)
    new IntersectionObserver(([e])=>{visible=e.intersectionRatio>=.5;check()},{threshold:.5}).observe(root)
  } else {near=true;replay()}
})()

// integration: reveal the Replay control once this module has run
;(function () {
  const b = document.querySelector('[data-fd-replay]');
  if (b) b.hidden = false;
})();
