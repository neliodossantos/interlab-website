import { useEffect, useRef, useState } from 'react';

const PEOPLE = ['Investiga', 'Desenha', 'Constrói', 'Apresenta'];

// 0: uma peça sozinha; 1: cai; 2 a 5: entram as quatro; 6: o símbolo fica completo.
const TIMES = [0, 1100, 2700, 3400, 4100, 4800, 5600];
const DONE = 6;
// Tempo com o símbolo completo antes de a animação recomeçar.
const PAUSE = 5000;

export default function TeamScene() {
  const [step, setStep] = useState(0);
  const stage = useRef(null);
  const scene = useRef(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setStep(DONE);
      return undefined;
    }
    let timers = [];
    const stop = () => timers.forEach(clearTimeout);
    const play = () => {
      stop();
      timers = TIMES.map((time, i) => setTimeout(() => setStep(i), time));
      timers.push(setTimeout(play, TIMES[DONE] + PAUSE));
    };
    // Só corre enquanto a secção está visível.
    const observer = new IntersectionObserver(([entry]) => (entry.isIntersecting ? play() : stop()), {
      threshold: 0.5,
    });
    observer.observe(stage.current);
    return () => {
      observer.disconnect();
      stop();
    };
  }, []);

  const onMove = (event) => {
    if (event.pointerType === 'touch') return;
    const box = event.currentTarget.getBoundingClientRect();
    scene.current.style.setProperty('--turn', `${((event.clientX - box.left) / box.width - 0.5) * 24}deg`);
  };

  const joined = (i) => step >= i + 2;

  return (
    <section className="team-scene" aria-labelledby="equipa-titulo" onPointerMove={onMove}>
      <div className="wrap team-scene__inner">
        <div className="team-scene__copy">
          <h2 id="equipa-titulo">
            <strong>Quatro pessoas</strong> pensam melhor que uma.
          </h2>
          <p>
            Sozinha, uma pessoa vê só uma parte do problema. Por isso, cada equipa do InterLab junta quatro
            estudantes de pelo menos duas faculdades.
          </p>
          <ul className="team-scene__sum">
            {PEOPLE.map((person, i) => (
              <li key={person} className={joined(i) ? 'is-in' : ''}>{person}</li>
            ))}
            <li className={`team-scene__total ${step === DONE ? 'is-in' : ''}`}>Uma solução completa</li>
          </ul>
        </div>

        <div
          className={`team-scene__stage ${step === DONE ? 'is-done' : ''}`}
          ref={stage}
          role="img"
          aria-label="Uma peça sozinha cai. Quatro peças ligadas ficam de pé e completam o símbolo do InterLab."
        >
          <div className="team-scene__world" ref={scene}>
            <div className={`team-scene__shadow ${step >= 2 ? 'is-wide' : ''}`} />
            {PEOPLE.map((person, i) => {
              let state = joined(i) ? 'is-joined' : 'is-away';
              if (i === 0 && step === 0) state = 'is-alone';
              if (i === 0 && step === 1) state = 'is-fallen';
              return (
                <div className={`panel ${state}`} key={person} style={{ '--n': i, '--side': i % 2 ? -1 : 1 }}>
                  <span>{person}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
