import { useEffect, useRef, useState } from 'react';

// Medidas em pixels do ficheiro hero-render.webp.
const W = 928;
const H = 958;
const HUB = { x: 300, y: 372 };

// Os dizeres ligados aos vértices, pela ordem em que acendem. "pill" é a altura a que a linha
// encontra a etiqueta e "shift" desloca a etiqueta na horizontal em relação a essa linha.
const AREAS = [
  { name: 'Ideias', x: 205, y: 88, pill: -62, shift: -50 },
  { name: 'Soluções', x: 690, y: 34, pill: -112, shift: -50 },
  { name: 'Transformações', x: 34, y: 596, pill: 846, shift: -42 },
  { name: 'Impacto real', x: 893, y: 650, pill: 850, shift: -82 },
];

const STEP = 2800;
const PERSPECTIVE = 1500;
const rad = Math.PI / 180;
const ease = (t) => 1 - (1 - t) ** 3;

// Mesma conta que o CSS faz em "perspective() rotateX() rotateY() rotateZ()",
// para as linhas acompanharem os vértices durante o movimento.
function project({ x, y }, pose) {
  const [a, b, c] = [pose.x * rad, pose.y * rad, pose.z * rad];
  const px = x - W / 2;
  const py = y - H / 2;
  const x1 = px * Math.cos(c) - py * Math.sin(c);
  const y1 = px * Math.sin(c) + py * Math.cos(c);
  const x2 = x1 * Math.cos(b);
  const z2 = -x1 * Math.sin(b);
  const y3 = y1 * Math.cos(a) - z2 * Math.sin(a);
  const z3 = y1 * Math.sin(a) + z2 * Math.cos(a);
  const k = PERSPECTIVE / (PERSPECTIVE - z3);
  return { x: x2 * k + W / 2, y: y3 * k + H / 2 };
}

export default function HeroVisual() {
  const [active, setActive] = useState(0);
  const stage = useRef(null);
  const glass = useRef(null);
  const light = useRef(null);
  const lines = useRef([]);
  const dots = useRef([]);

  useEffect(() => {
    const el = stage.current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    const pose = { x: 0, y: 0, z: still ? 0 : -24 };
    const target = { x: 0, y: 0 };
    let current = 0;
    let since = start + (still ? 0 : 900);
    let pointed = false;
    let frame = 0;

    const choose = (index, now) => {
      if (index === current) return;
      current = index;
      since = now;
      setActive(index);
    };

    const draw = (now) => {
      const size = el.offsetWidth / W;
      if (!still) {
        const t = (now - start) / 1000;
        pose.x += (target.x + Math.sin(t * 0.7) * 2.5 - pose.x) * 0.06;
        pose.y += (target.y + Math.sin(t * 0.5) * 5 - pose.y) * 0.06;
        pose.z += (Math.sin(t * 0.35) * 2 - pose.z) * 0.05;
        if (!pointed && now - since > STEP) choose((current + 1) % AREAS.length, now);
      }
      const transform = `perspective(${PERSPECTIVE * size}px) rotateX(${pose.x}deg) rotateY(${pose.y}deg) rotateZ(${pose.z}deg)`;
      glass.current.style.transform = transform;
      light.current.style.transform = transform;

      AREAS.forEach((area, i) => {
        const p = project(area, pose);
        lines.current[i].setAttribute('x1', p.x);
        lines.current[i].setAttribute('y1', p.y);
        dots.current[i].setAttribute('cx', p.x);
        dots.current[i].setAttribute('cy', p.y);
      });

      // A luz entra pelo vértice, corre pelo vidro até ao centro e apaga-se.
      const age = still ? 0.35 : Math.max(0, (now - since) / STEP);
      const travel = ease(Math.min(1, age / 0.6));
      const from = AREAS[current];
      const strength = Math.min(1, age * 9) * (pointed ? 1 : Math.min(1, Math.max(0, (1 - age) * 4)));
      light.current.style.setProperty('--lx', `${((from.x + (HUB.x - from.x) * travel) / W) * 100}%`);
      light.current.style.setProperty('--ly', `${((from.y + (HUB.y - from.y) * travel) / H) * 100}%`);
      light.current.style.opacity = strength;
    };

    const loop = (now) => {
      draw(now);
      frame = requestAnimationFrame(loop);
    };

    const onMove = (event) => {
      if (event.pointerType === 'touch') return;
      const box = el.getBoundingClientRect();
      const x = ((event.clientX - box.left) / box.width) * W;
      const y = ((event.clientY - box.top) / box.height) * H;
      target.x = Math.max(-1, Math.min(1, (H / 2 - y) / H)) * 12;
      target.y = Math.max(-1, Math.min(1, (x - W / 2) / W)) * 14;
      // Perto do símbolo, acende o vértice mais próximo do cursor.
      pointed = x > -200 && x < W + 200 && y > -200 && y < H + 200;
      if (!pointed) return;
      const distance = (a) => Math.min(Math.hypot(a.x - x, a.y - y), Math.hypot(a.x - x, a.pill - y));
      const nearest = AREAS.reduce((best, a, i) => (distance(a) < distance(AREAS[best]) ? i : best), 0);
      choose(nearest, performance.now());
      if (still) draw(performance.now());
    };
    const onLeave = () => {
      pointed = false;
      target.x = 0;
      target.y = 0;
      since = performance.now() - STEP * 0.75;
    };

    const hero = el.closest('.hero');
    hero.addEventListener('pointermove', onMove);
    hero.addEventListener('pointerleave', onLeave);

    // Fora do ecrã, a animação pára e não gasta bateria.
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (!entry.isIntersecting) return;
      if (still) draw(performance.now());
      else frame = requestAnimationFrame(loop);
    });
    observer.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      hero.removeEventListener('pointermove', onMove);
      hero.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div className="hero__visual" aria-hidden="true">
      <div className="hero__stage" ref={stage}>
        <img
          ref={glass}
          src="/assets/hero-render.webp"
          alt=""
          width={W}
          height={H}
          fetchpriority="high"
          className="hero__image"
        />
        <div className="hero__light" ref={light} />
        <svg className="hero__lines" viewBox={`0 0 ${W} ${H}`}>
          {AREAS.map((area, i) => (
            <g key={area.name} className={i === active ? 'is-active' : ''} style={{ '--i': i }}>
              <line
                ref={(node) => { lines.current[i] = node; }}
                x1={area.x} y1={area.y} x2={area.x} y2={area.pill} pathLength="1"
              />
              <circle ref={(node) => { dots.current[i] = node; }} cx={area.x} cy={area.y} r="7" />
            </g>
          ))}
        </svg>
        {AREAS.map((area, i) => (
          <span
            key={area.name}
            className={`hero__pill ${area.pill < area.y ? 'hero__pill--top' : ''} ${i === active ? 'is-active' : ''}`}
            style={{ '--i': i, '--s': `${area.shift}%`, left: `${(area.x / W) * 100}%`, top: `${(area.pill / H) * 100}%` }}
          >
            {area.name}
          </span>
        ))}
      </div>
    </div>
  );
}
