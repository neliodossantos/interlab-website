import { useCallback, useEffect, useRef, useState } from 'react';
import { api, imageUrl } from './votacao/api.js';
import HeroVisual from './HeroVisual.jsx';
import TeamScene from './TeamScene.jsx';

/* ------------------------------------------------------------------ */
/*  Ícones                                                            */
/* ------------------------------------------------------------------ */

export const Arrow = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Check = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const MenuIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const CloseIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const Trophy = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M7 4h10v4a5 5 0 0 1-10 0V4Z" stroke="currentColor" strokeWidth="1.5" />
    <path d="M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3M12 13v4M8 20h8M9 17h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const CalendarIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="3.5" y="5" width="17" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
    <path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

const UsersIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="9" cy="8.5" r="3.2" stroke="currentColor" strokeWidth="1.6" />
    <path d="M3.5 19.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5M16 5.6a3 3 0 0 1 0 5.8M17.5 14.8c1.9.5 3 2.1 3 4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

const Instagram = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" />
  </svg>
);

const WhatsApp = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M3.8 20.2l1.2-4.1a8.4 8.4 0 1 1 3.1 3l-4.3 1.1Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M9 8.2c-.9 1-.5 2.700.9 4.300 1.500 1.700 3.300 2.500 4.600 1.900.7-.3.9-1 .8-1.400l-1.700-.9-.9.8c-1-.4-1.800-1.200-2.300-2.200l.8-.9-.8-1.800c-.5-.1-1 0-1.400.2Z" fill="currentColor" />
  </svg>
);

/* ------------------------------------------------------------------ */
/*  Conteúdo                                                          */
/* ------------------------------------------------------------------ */

const INSTAGRAM_URL = 'https://www.instagram.com/coordenacao_feucan?cnvx=dDB1cXpuZDBsY2pq';
const WHATSAPP_URL = 'https://whatsapp.com/channel/0029Vb8yA60LY6cxnqD4m82M';

const NAV_LINKS = [
  { id: 'sobre', label: 'O InterLab' },
  { id: 'calendario', label: 'Calendário' },
  { id: 'regulamento', label: 'Regulamento' },
  { id: 'premios', label: 'Prémios' },
  { id: 'jurados', label: 'Pessoas' },
  { id: 'parceiros', label: 'Parceiros' },
];

const PHASES = [
  {
    key: 'preparar',
    from: 11,
    to: 15,
    dates: '11 a 15 de Janeiro',
    days: '5 dias',
    title: 'Preparar',
    text: 'Cinco sessões de preparação para dar às equipas o método e as ferramentas certas.',
    items: [
      'Problema, pesquisa e validação',
      'Design Thinking e ideação',
      'Produto, negócio e viabilidade',
      'Prototipagem e MVP',
      'Pitch e storytelling',
    ],
  },
  {
    key: 'construir',
    from: 18,
    to: 21,
    dates: '18 a 21 de Janeiro',
    days: '4 dias',
    title: 'Construir',
    text: 'As equipas investigam, testam e desenvolvem a solução, com acompanhamento de mentores.',
    items: ['Trabalho autónomo em equipa', 'Sessões de mentoria', 'Testes com utilizadores', 'Preparação da entrega'],
  },
  {
    key: 'apresentar',
    from: 22,
    to: 22,
    dates: '22 de Janeiro',
    days: '1 dia',
    title: 'Apresentar',
    text: 'Pitch dos projetos perante um júri de académicos, profissionais e representantes de parceiros.',
    items: ['Apresentação ao júri', 'Perguntas e respostas', 'Avaliação dos projetos', 'Anúncio dos vencedores'],
  },
];

const EVENT_DAYS = Array.from({ length: 12 }, (_, i) => {
  const day = 11 + i;
  return { day, phase: PHASES.find((p) => day >= p.from && day <= p.to)?.key };
});

const REQUIREMENTS = [
  {
    title: 'Equipas de 4 estudantes',
    text: 'Cada equipa tem quatro elementos. Forma a tua ou inscreve-te sozinho e junta-te a outros participantes.',
  },
  {
    title: 'Duas faculdades, no mínimo',
    text: 'As equipas devem juntar pelo menos duas faculdades diferentes, para evitar perfis todos iguais.',
  },
  {
    title: 'Não precisas de programar',
    text: 'Soluções podem ser produtos digitais, serviços, processos, protótipos ou modelos de negócio.',
  },
  {
    title: 'Um problema real',
    text: 'O ponto de partida é sempre um problema concreto. Primeiro compreender, depois construir.',
  },
];

const CRITERIA = [
  'Relevância do problema',
  'Pesquisa e validação',
  'Qualidade da solução',
  'Criatividade',
  'Viabilidade',
  'Execução e prototipagem',
  'Potencial de impacto',
  'Pitch e apresentação',
];

const ROLES = [
  {
    key: 'formadores',
    when: '11 a 15 de Janeiro',
    title: 'Formadores',
    text: 'Partilham conhecimento nas sessões de preparação: problema, ideação, produto, prototipagem e pitch.',
  },
  {
    key: 'mentores',
    when: '18 a 21 de Janeiro',
    title: 'Mentores',
    text: 'Acompanham as equipas durante o desenvolvimento, com perguntas certas e experiência de mercado.',
  },
  {
    key: 'juri',
    when: '22 de Janeiro',
    title: 'Júri',
    text: 'Académicos, profissionais e representantes de parceiros avaliam os projetos na apresentação final.',
  },
];

const PARTNER_WAYS = [
  'Apoio financeiro',
  'Equipamentos e recursos',
  'Cursos e certificações',
  'Alimentação e materiais',
  'Mentoria e profissionais',
  'Visitas e contacto com o mercado',
];

const PARTNER_GAINS = [
  'Aproximação à comunidade universitária',
  'Contacto antecipado com novos talentos',
  'Fortalecimento da marca empregadora',
  'Participação na formação de futuros profissionais',
];

const initialPartner = {
  organizacao: '',
  nome: '',
  email: '',
  telefone: '',
  website: '',
  participacao: '',
  mensagem: '',
};

const initialForm = {
  nome: '',
  estudante: '',
  email: '',
  telefone: '',
  faculdade: '',
  curso: '',
  ano: '',
  equipa: '',
  nomeEquipa: '',
  motivacao: '',
  consent: false,
};

/* ------------------------------------------------------------------ */
/*  Componentes                                                       */
/* ------------------------------------------------------------------ */

// Espera que o React marque os campos inválidos antes de mover o foco.
const focusFirstError = (scope) =>
  window.setTimeout(() => document.querySelector(`${scope} [aria-invalid="true"]`)?.focus(), 0);

// "home" é falso nas páginas da votação: as âncoras passam a apontar para a página inicial.
export function Navbar({ home = true }) {
  const base = home ? '' : '/';
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState('top');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const ids = ['top', ...NAV_LINKS.map((l) => l.id), 'inscricao'];
    const sections = ids.map((id) => document.getElementById(id)).filter(Boolean);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: '-45% 0px -50% 0px', threshold: [0, 0.2, 0.6] }
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    document.body.classList.toggle('menu-open', open);
    return () => document.body.classList.remove('menu-open');
  }, [open]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className={`nav ${scrolled ? 'nav--solid' : ''} ${open ? 'nav--open' : ''}`}>
      <div className="nav__inner wrap">
        <a href={home ? '#top' : '/'} className="nav__logo" aria-label="InterLab — início">
          <img src="/assets/logo-white.svg" alt="InterLab — hackathon multidisciplinar" />
        </a>

        <nav className="nav__links" aria-label="Navegação principal">
          {NAV_LINKS.map((link) => (
            <a
              key={link.id}
              href={`${base}#${link.id}`}
              className={active === link.id ? 'is-active' : ''}
              aria-current={active === link.id ? 'true' : undefined}
              onClick={() => setOpen(false)}
            >
              {link.label}
            </a>
          ))}
          <a href="/projetos" className={home ? '' : 'is-active'} aria-current={home ? undefined : 'page'}>
            Projetos
          </a>
        </nav>

        <a href={`${base}#inscricao`} className="btn btn--sm nav__cta">
          Inscrever-me
          <Arrow size={16} />
        </a>

        <button
          type="button"
          className="nav__toggle"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Fechar menu' : 'Abrir menu'}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <CloseIcon /> : <MenuIcon />}
        </button>
      </div>

      <div className="nav__drawer" id="mobile-menu" hidden={!open}>
        {NAV_LINKS.map((link) => (
          <a key={link.id} href={`${base}#${link.id}`} onClick={() => setOpen(false)}>
            {link.label}
            <Arrow size={18} />
          </a>
        ))}
        <a href="/projetos" onClick={() => setOpen(false)}>
          Projetos
          <Arrow size={18} />
        </a>
        <a href={`${base}#inscricao`} className="btn btn--primary nav__drawer-cta" onClick={() => setOpen(false)}>
          Inscrever-me
          <Arrow size={18} />
        </a>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="hero" id="top">
      <div className="wrap hero__inner">
        <div className="hero__copy">
          <p className="eyebrow">Hackathon multidisciplinar da AEUCAN</p>

          <h1 className="hero__title">
            Uma ideia não chega.{' '}
            <span className="accent">
              <span className="nowrap">Transforma-a</span> numa solução.
            </span>
          </h1>

          <p className="hero__lede">
            Um hackathon multidisciplinar onde ideias se ramificam em soluções reais.
          </p>

          <div className="hero__actions">
            <a href="#inscricao" className="btn btn--primary">
              Inscrever-me
              <Arrow />
            </a>
            <a href="#calendario" className="btn btn--ghost">
              Ver o calendário
            </a>
          </div>

          <div className="hero__meta">
            <div className="hero__meta-item">
              <CalendarIcon />
              <div>
                <span>11 a 22 de Janeiro</span>
                <small>Duas semanas de atividade</small>
              </div>
            </div>
            <div className="hero__meta-item">
              <UsersIcon />
              <div>
                <span>Equipas de 4</span>
                <small>Mínimo de duas faculdades</small>
              </div>
            </div>
          </div>
        </div>

        <HeroVisual />
      </div>

      <div className="hero__footer">
        <div className="wrap hero__footer-inner">
          <span>Coordenação da Faculdade de Engenharia da AEUCAN</span>
          <div className="hero__social">
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
              <WhatsApp />
              Canal no WhatsApp
            </a>
            <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
              <Instagram />
              @coordenacao_feucan
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Marquee() {
  const items = ['Investigar', 'Colaborar', 'Experimentar', 'Construir'];
  // Duas metades iguais, cada uma mais larga do que qualquer ecrã comum, para o ciclo não abrir falhas.
  const row = Array.from({ length: 12 }, () => items).flat();
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee__track">
        {row.map((item, i) => (
          <span key={`${item}-${i}`}>
            {item}
            <b>/</b>
          </span>
        ))}
      </div>
    </div>
  );
}

function About() {
  return (
    <section className="section section--light" id="sobre">
      <div className="wrap">
        <div className="section-head">
          <p className="eyebrow eyebrow--dark">
            O InterLab
          </p>
          <div className="section-head__row">
            <h2>
              Um hackathon multidisciplinar.
              <span className="accent"> Não só de tecnologia.</span>
            </h2>
            <p className="section-head__note">
              Promovido pela Coordenação da Faculdade de Engenharia da AEUCAN, durante duas semanas.
            </p>
          </div>
        </div>

        <div className="about">
          <div className="about__text" data-reveal>
            <p className="lead">
              Durante duas semanas, estudantes de diferentes áreas identificam problemas reais,
              investigam, desenvolvem soluções e apresentam-nas perante um júri.
            </p>
            <p>
              Não é uma competição exclusivamente tecnológica. As soluções podem assumir a forma de
              produtos digitais, serviços, processos, protótipos, modelos de negócio ou outras respostas
              adequadas ao problema identificado.
            </p>
            <p>
              Um mesmo problema pode exigir tecnologia, negócio, comunicação, comportamento, direito e
              outras perspetivas. É nesse encontro que o InterLab acontece.
            </p>

            <ul className="pillars">
              {['Investigação', 'Colaboração', 'Experimentação', 'Construção'].map((p) => (
                <li key={p} className="pillar">{p}</li>
              ))}
            </ul>
          </div>

          <figure className="about__media" data-reveal>
            <img
              src="/assets/evento.webp"
              width="900"
              height="600"
              loading="lazy"
              alt="Sessão do InterLab com um participante a apresentar"
            />
            <figcaption>
              Mais do que ter uma ideia, o desafio é transformá-la numa solução.
            </figcaption>
          </figure>
        </div>

        <div className="stats" data-reveal>
          <div className="stat">
            <strong>4</strong>
            <span>Estudantes por equipa</span>
          </div>
          <div className="stat">
            <strong>2+</strong>
            <span>Faculdades por equipa</span>
          </div>
          <div className="stat">
            <strong>10</strong>
            <span>Dias de atividade</span>
          </div>
          <div className="stat">
            <strong>5</strong>
            <span>Sessões de formação</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function Schedule() {
  return (
    <section className="section section--dark" id="calendario">
      <div className="section-grid" aria-hidden="true" />
      <div className="wrap">
        <div className="section-head">
          <p className="eyebrow">
            Calendário
          </p>
          <div className="section-head__row">
            <h2>
              Três fases.
              <span className="accent"> Uma solução.</span>
            </h2>
            <p className="section-head__note">
              Da formação ao pitch final, cada fase prepara a seguinte. Guarda estas datas.
            </p>
          </div>
        </div>

        <div className="days" aria-hidden="true" data-reveal>
          {EVENT_DAYS.map(({ day, phase }) => (
            <span className={`day ${phase ? `day--${phase}` : 'day--off'}`} key={day}>
              {day}
            </span>
          ))}
          {PHASES.map((phase) => (
            <span
              className={`days__label days__label--${phase.key}`}
              style={{ gridColumn: `${phase.from - 10} / ${phase.to - 9}` }}
              key={phase.key}
            >
              {phase.title}
            </span>
          ))}
        </div>

        <div className="timeline">
          {PHASES.map((phase) => (
            <article className={`phase phase--${phase.key}`} key={phase.key} data-reveal>
              <h3>{phase.title}</h3>
              <p className="phase__dates">
                {phase.dates}
                <span>{phase.days}</span>
              </p>
              <p className="phase__text">{phase.text}</p>
              <ul className="phase__list">
                {phase.items.map((item) => (
                  <li key={item}>
                    <Check size={15} />
                    {item}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <div className="schedule-note" data-reveal>
          <CalendarIcon />
          <p>
            <strong>A final, a 22 de Janeiro, é aberta à comunidade universitária.</strong> Vem assistir
            aos pitches e <a href="/projetos">votar no People&apos;s Choice</a>.
          </p>
        </div>
      </div>
    </section>
  );
}

function Rules() {
  return (
    <section className="section section--light" id="regulamento">
      <div className="wrap">
        <div className="section-head">
          <p className="eyebrow eyebrow--dark">
            Regulamento
          </p>
          <div className="section-head__row">
            <h2>
              Quem pode participar
              <span className="accent"> e&nbsp;como.</span>
            </h2>
            <p className="section-head__note">
              Regras simples. O que conta é a vontade de investigar, colaborar e construir.
            </p>
          </div>
        </div>

        <div className="requirements">
          {REQUIREMENTS.map((req) => (
            <article className="req" key={req.title} data-reveal>
              <h3>{req.title}</h3>
              <p>{req.text}</p>
            </article>
          ))}
        </div>

        <div className="criteria" data-reveal>
          <div className="criteria__intro">
            <h3>Como os projetos são avaliados</h3>
            <p>Oito critérios, olhados em conjunto. Não há uma fórmula única para ganhar.</p>
            <div className="callout">
              <span className="callout__icon"><Check size={16} /></span>
              <p>
                Não é necessário saber programar para participar.
                <strong> Saber pensar, sim.</strong>
              </p>
            </div>
          </div>

          <ul className="criteria__list">
            {CRITERIA.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>

        <p className="rules-foot" data-reveal>
          O regulamento completo é partilhado com todos os participantes inscritos antes do início da
          atividade.
        </p>
      </div>
    </section>
  );
}

function Prizes() {
  return (
    <section className="section section--dark" id="premios">
      <div className="section-grid" aria-hidden="true" />
      <div className="wrap">
        <div className="section-head">
          <p className="eyebrow">
            Prémios
          </p>
          <div className="section-head__row">
            <h2>
              O trabalho merece
              <span className="accent"> reconhecimento.</span>
            </h2>
            <p className="section-head__note">
              Estão previstos <strong>1.200.000 AOA</strong> em prémios monetários, além de formação e
              oportunidades para continuar o projeto.
            </p>
          </div>
        </div>

        <div className="prizes">
          <article className="prize prize--first" data-reveal>
            <div className="prize__head">
              <span className="prize__badge">Primeiro lugar</span>
              <Trophy />
            </div>
            <p className="prize__amount">
              1.000.000<span> AOA</span>
            </p>
            <p className="prize__desc">
              Para a equipa com a solução mais completa e relevante.
            </p>
            <ul className="prize__perks">
              {['Medalhas', 'Certificados', 'Troféu', 'Formações', 'Estágio', 'Continuidade do projeto'].map(
                (perk) => (
                  <li key={perk}>
                    <Check size={14} />
                    {perk}
                  </li>
                )
              )}
            </ul>
          </article>

          <div className="prizes__side">
            <article className="prize prize--people" data-reveal>
              <span className="prize__badge prize__badge--soft">People&apos;s Choice</span>
              <p className="prize__amount">
                200.000<span> AOA</span>
              </p>
              <p className="prize__desc">Escolhido pelo público durante a final.</p>
              <a className="prize__link" href="/projetos">
                Ver os projetos e votar
                <Arrow size={16} />
              </a>
            </article>

            <article className="prize prize--others" data-reveal>
              <h3>Segundo e terceiro lugares</h3>
              <p className="prize__desc">
                Podem ainda receber equipamentos, formações, vouchers, certificações ou outras
                oportunidades dos parceiros.
              </p>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}

function People() {
  return (
    <section className="section section--light" id="jurados">
      <div className="wrap">
        <div className="section-head">
          <p className="eyebrow eyebrow--dark">
            Pessoas
          </p>
          <div className="section-head__row">
            <h2>
              Jurados, mentores
              <span className="accent"> e&nbsp;formadores.</span>
            </h2>
            <p className="section-head__note">
              Profissionais e académicos que acompanham os participantes em todo o processo. Os nomes são anunciados em breve.
            </p>
          </div>
        </div>

        <div className="roles">
          {ROLES.map((role) => (
            <article className="role" key={role.key} data-reveal>
              <h3>{role.title}</h3>
              <p className="role__when">{role.when}</p>
              <p className="role__text">{role.text}</p>
            </article>
          ))}
        </div>

        <div className="people-cta" data-reveal>
          <div>
            <h3>Queres partilhar o teu conhecimento?</h3>
            <p>Formadores, mentores e jurados: a organização está a receber manifestações de interesse.</p>
          </div>
          <a
            className="btn btn--dark"
            href="https://instagram.com/inter.lab"
            target="_blank"
            rel="noreferrer"
          >
            <Instagram />
            Falar com a organização
          </a>
        </div>
      </div>
    </section>
  );
}

function PartnerDialog({ onClose }) {
  const panelRef = useRef(null);
  const [form, setForm] = useState(initialPartner);
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !panelRef.current) return;
      // Mantém o foco dentro do diálogo enquanto está aberto.
      const items = panelRef.current.querySelectorAll('button, input, select, textarea, a[href]');
      const first = items[0];
      const last = items[items.length - 1];
      const inside = panelRef.current.contains(document.activeElement);
      if (event.shiftKey && (!inside || document.activeElement === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
    };
  }, [onClose]);

  const update = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  };

  const validate = () => {
    const next = {};
    if (form.organizacao.trim().length < 2) next.organizacao = 'Indica o nome da organização.';
    if (form.nome.trim().length < 3) next.nome = 'Escreve o nome do responsável.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim()))
      next.email = 'Escreve um email válido.';
    if (form.telefone.trim() && !/^[+\d][\d\s-]{7,16}$/.test(form.telefone.trim()))
      next.telefone = 'Escreve um número de telefone válido.';
    return next;
  };

  // Valida cada campo preenchido ao sair dele, sem esperar pela submissão.
  const onBlur = (event) => {
    const { name, value, type } = event.target;
    if (!name || type === 'radio' || type === 'checkbox' || !value.trim()) return;
    const message = validate()[name];
    if (message) setErrors((current) => ({ ...current, [name]: message }));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstError('.modal');
      return;
    }
    setBusy(true);
    setFailure('');
    try {
      await api('parcerias', { method: 'POST', data: form });
      setSubmitted(form);
    } catch (error) {
      if (error.campo in form) {
        setErrors({ [error.campo]: error.message });
        focusFirstError('.modal');
      } else setFailure(error.message);
      return;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal__panel"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="parceiro-titulo"
      >
        <button type="button" className="modal__close" onClick={onClose} aria-label="Fechar">
          <CloseIcon />
        </button>

        {submitted ? (
          <div className="success" role="status">
            <span className="success__icon">
              <Check size={26} />
            </span>
            <p className="eyebrow eyebrow--dark">
              Pedido registado
            </p>
            <h3 id="parceiro-titulo">Obrigado, {submitted.nome.split(' ')[0]}.</h3>
            <p>
              Registámos o interesse de <strong>{submitted.organizacao}</strong>. A organização do
              InterLab entra em contacto através de <strong>{submitted.email}</strong>.
            </p>
            <button type="button" className="btn btn--dark" onClick={onClose}>
              Fechar
            </button>
          </div>
        ) : (
          <form className="form" onSubmit={onSubmit} onBlur={onBlur} noValidate>
            <div className="modal__head">
              <p className="eyebrow eyebrow--dark">
                Parceria
              </p>
              <h3 id="parceiro-titulo">Quero ser parceiro</h3>
              <p>
                Diz-nos quem és e como gostarias de participar. A organização responde em poucos
                dias.
              </p>
            </div>

            <div className="form__grid">
              <div className={`field ${errors.organizacao ? 'field--error' : ''}`}>
                <label htmlFor="organizacao">Organização *</label>
                <input
                  id="organizacao"
                  name="organizacao"
                  value={form.organizacao}
                  onChange={update}
                  placeholder="Nome da empresa ou instituição"
                  aria-invalid={Boolean(errors.organizacao)}
                  aria-describedby={errors.organizacao ? 'organizacao-error' : undefined}
                  autoFocus
                />
                {errors.organizacao && (
                  <p className="error" id="organizacao-error">{errors.organizacao}</p>
                )}
              </div>

              <div className={`field ${errors.nome ? 'field--error' : ''}`}>
                <label htmlFor="parceiro-nome">Nome do responsável *</label>
                <input
                  id="parceiro-nome"
                  name="nome"
                  value={form.nome}
                  onChange={update}
                  placeholder="Primeiro e último nome"
                  aria-invalid={Boolean(errors.nome)}
                  aria-describedby={errors.nome ? 'parceiro-nome-error' : undefined}
                  autoComplete="name"
                />
                {errors.nome && (
                  <p className="error" id="parceiro-nome-error">{errors.nome}</p>
                )}
              </div>

              <div className={`field ${errors.email ? 'field--error' : ''}`}>
                <label htmlFor="parceiro-email">Email *</label>
                <input
                  id="parceiro-email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={update}
                  placeholder="nome@empresa.com"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'parceiro-email-error' : undefined}
                  autoComplete="email"
                />
                {errors.email && (
                  <p className="error" id="parceiro-email-error">{errors.email}</p>
                )}
              </div>

              <div className={`field ${errors.telefone ? 'field--error' : ''}`}>
                <label htmlFor="parceiro-telefone">
                  Telefone <span className="optional">(opcional)</span>
                </label>
                <input
                  id="parceiro-telefone"
                  name="telefone"
                  type="tel"
                  value={form.telefone}
                  onChange={update}
                  placeholder="+244 900 000 000"
                  aria-invalid={Boolean(errors.telefone)}
                  aria-describedby={errors.telefone ? 'parceiro-telefone-error' : undefined}
                  autoComplete="tel"
                />
                {errors.telefone && (
                  <p className="error" id="parceiro-telefone-error">{errors.telefone}</p>
                )}
              </div>

              <div className="field">
                <label htmlFor="parceiro-website">
                  Website <span className="optional">(opcional)</span>
                </label>
                <input
                  id="parceiro-website"
                  name="website"
                  value={form.website}
                  onChange={update}
                  placeholder="empresa.com"
                />
              </div>

              <div className="field">
                <label htmlFor="parceiro-participacao">
                  Forma de participação <span className="optional">(opcional)</span>
                </label>
                <select
                  id="parceiro-participacao"
                  name="participacao"
                  value={form.participacao}
                  onChange={update}
                >
                  <option value="">Ainda não sei</option>
                  {PARTNER_WAYS.map((way) => (
                    <option key={way} value={way}>
                      {way}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field field--full">
                <label htmlFor="parceiro-mensagem">
                  Mensagem <span className="optional">(opcional)</span>
                </label>
                <textarea
                  id="parceiro-mensagem"
                  name="mensagem"
                  rows="3"
                  value={form.mensagem}
                  onChange={update}
                  placeholder="Conta-nos o que a tua organização pode trazer ao InterLab."
                />
              </div>
            </div>

            {failure && <p className="error" role="alert">{failure}</p>}
            <button type="submit" className="btn btn--primary form__submit" disabled={busy}>
              {busy ? 'A enviar…' : 'Enviar pedido de parceria'}
              <Arrow />
            </button>
            <p className="form__note">* Campos obrigatórios</p>
          </form>
        )}
      </div>
    </div>
  );
}

function Partners() {
  const [open, setOpen] = useState(false);
  const [partners, setPartners] = useState([]);
  const triggerRef = useRef(null);

  // Sem parceiros publicados (ou sem ligação), esta zona não aparece.
  useEffect(() => {
    api('parceiros').then((data) => setPartners(data.parceiros), () => {});
  }, []);

  const openDialog = (event) => {
    triggerRef.current = event.currentTarget;
    setOpen(true);
  };
  const closeDialog = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  return (
    <section className="section section--dark" id="parceiros">
      <div className="section-grid" aria-hidden="true" />
      <div className="wrap">
        <div className="section-head">
          <p className="eyebrow">
            Parceiros
          </p>
          <div className="section-head__row">
            <h2>
              Não procuramos apenas patrocinadores.
              <span className="accent"> Procuramos parceiros do processo.</span>
            </h2>
            <p className="section-head__note">
              Procuramos organizações interessadas em construir esta experiência com os estudantes.
            </p>
          </div>
        </div>

        <div className="partners">
          <div className="partners__col" data-reveal>
            <h3>Porquê ser parceiro</h3>
            <p className="partners__text">
              Ver os estudantes em ação — a investigar, colaborar, resolver problemas e comunicar ideias
              — diz mais do que qualquer currículo.
            </p>
            <ul className="gain-list">
              {PARTNER_GAINS.map((gain) => (
                <li key={gain}>
                  <Check size={16} />
                  {gain}
                </li>
              ))}
            </ul>
          </div>

          <div className="partners__col" data-reveal>
            <h3>Formas de participar</h3>
            <div className="way-grid">
              {PARTNER_WAYS.map((way) => (
                <span key={way} className="way">
                  {way}
                </span>
              ))}
            </div>
            <p className="partners__small">
              Cada parceiro escolhe a forma que melhor se enquadra nos seus objetivos e recursos.
            </p>
          </div>
        </div>

        {partners.length > 0 && (
          <ul className="logos">
            {partners.map((partner) => {
              const brand = partner.logo ? (
                <img src={imageUrl({ ficheiro: partner.logo })} alt={partner.nome} loading="lazy" />
              ) : (
                <strong>{partner.nome}</strong>
              );
              return (
                <li className="logo-slot" key={partner.id}>
                  {partner.url ? (
                    <a href={partner.url} target="_blank" rel="noopener noreferrer">{brand}</a>
                  ) : (
                    brand
                  )}
                  <small>{partner.tipo}</small>
                </li>
              );
            })}
          </ul>
        )}

        <div className="partners__foot" data-reveal>
          <p>
            O teu logotipo pode estar aqui. Fala com a organização e junta-te ao InterLab.
          </p>
          <button type="button" className="btn btn--primary" onClick={openDialog}>
            Quero ser parceiro
            <Arrow />
          </button>
        </div>
      </div>

      {open && <PartnerDialog onClose={closeDialog} />}
    </section>
  );
}

/* --------------------------- Inscrição ---------------------------- */

function Register() {
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  const update = (e) => {
    const { name, type, checked } = e.target;
    // O ID só aceita algarismos: o resto é ignorado ao escrever ou colar.
    const value = name === 'estudante' ? e.target.value.replace(/\D/g, '').slice(0, 12) : e.target.value;
    setForm((f) => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const validate = () => {
    const next = {};
    if (form.nome.trim().length < 3) next.nome = 'Escreve o teu nome completo.';
    if (!/^\d{3,12}$/.test(form.estudante)) next.estudante = 'Escreve o teu ID, só com números (3 a 12 algarismos).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) next.email = 'Escreve um email válido.';
    if (!/^[+\d][\d\s-]{7,16}$/.test(form.telefone.trim())) next.telefone = 'Escreve um número de telefone válido.';
    if (!form.faculdade.trim()) next.faculdade = 'Indica a tua faculdade.';
    if (!form.curso.trim()) next.curso = 'Indica o teu curso.';
    if (!form.ano) next.ano = 'Seleciona o ano que frequentas.';
    if (!form.equipa) next.equipa = 'Diz-nos se já tens equipa.';
    if (form.equipa === 'sim' && form.nomeEquipa.trim().length < 2)
      next.nomeEquipa = 'Escreve o nome da equipa.';
    if (!form.consent) next.consent = 'Precisamos do teu consentimento para continuar.';
    return next;
  };

  // Valida cada campo preenchido ao sair dele, sem esperar pela submissão.
  const onBlur = (event) => {
    const { name, value, type } = event.target;
    if (!name || type === 'radio' || type === 'checkbox' || !value.trim()) return;
    const message = validate()[name];
    if (message) setErrors((current) => ({ ...current, [name]: message }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstError('#inscricao');
      return;
    }
    setBusy(true);
    setFailure('');
    try {
      const { id } = await api('inscricoes', { method: 'POST', data: form });
      setSubmitted({ ...form, id });
    } catch (error) {
      if (error.campo in form) {
        setErrors({ [error.campo]: error.message });
        focusFirstError('#inscricao');
      } else setFailure(error.message);
      return;
    } finally {
      setBusy(false);
    }
    window.setTimeout(() => {
      document.getElementById('inscricao')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const reset = () => {
    setForm(initialForm);
    setErrors({});
    setSubmitted(null);
  };

  return (
    <section className="section section--light register" id="inscricao">
      <div className="wrap register__inner">
        <div className="register__copy" data-reveal>
          <p className="eyebrow eyebrow--dark">
            Inscrição
          </p>
          <h2>
            Dá o primeiro passo.
            <span className="accent"> O laboratório abre aqui.</span>
          </h2>
          <p>
            A inscrição é individual. Se já tens equipa completa, indica o nome. Se não, junta-te a
            outros participantes durante a formação.
          </p>

          <ul className="register__list">
            <li>
              <Check size={16} />
              Inscrições para estudantes universitários
            </li>
            <li>
              <Check size={16} />
              Equipas de 4, com pelo menos 2 faculdades
            </li>
            <li>
              <Check size={16} />
              Todas as áreas de conhecimento são bem-vindas
            </li>
          </ul>

          <div className="register__contact">
            <span>Dúvidas?</span>
            <a className="handle-link" href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
              <Instagram size={18} />
              @coordenacao_feucan
            </a>
          </div>
        </div>

        <div className="register__card" data-reveal>
          {submitted ? (
            <div className="success" role="status">
              <span className="success__icon">
                <Check size={26} />
              </span>
              <p className="eyebrow eyebrow--dark">
                Inscrição submetida
              </p>
              <h3>Bem-vindo ao InterLab, {submitted.nome.split(' ')[0]}.</h3>
              <p>
                A tua inscrição é a número <strong>{submitted.id}</strong>{submitted.equipa === 'sim' ? `, na equipa ${submitted.nomeEquipa}` : ''}.
                Vais receber os próximos passos no email <strong>{submitted.email}</strong>.
              </p>
              <button type="button" className="btn btn--dark" onClick={reset}>
                Nova inscrição
                <Arrow size={16} />
              </button>
            </div>
          ) : (
            <form className="form" onSubmit={onSubmit} onBlur={onBlur} noValidate>
              <div className="form__head">
                <h3>Formulário de inscrição</h3>
                <span>Demora cerca de 3 minutos</span>
              </div>

              <div className="form__grid">
                <div className={`field ${errors.nome ? 'field--error' : ''}`}>
                  <label htmlFor="nome">Nome completo *</label>
                  <input
                    id="nome"
                    name="nome"
                    value={form.nome}
                    onChange={update}
                    placeholder="Primeiro e último nome"
                    aria-invalid={Boolean(errors.nome)}
                    aria-describedby={errors.nome ? 'nome-error' : undefined}
                    autoComplete="name"
                  />
                  {errors.nome && <p className="error" id="nome-error">{errors.nome}</p>}
                </div>

                <div className={`field ${errors.estudante ? 'field--error' : ''}`}>
                  <label htmlFor="estudante">ID de estudante *</label>
                  <input
                    id="estudante"
                    name="estudante"
                    value={form.estudante}
                    onChange={update}
                    inputMode="numeric"
                    placeholder="Só números"
                    aria-invalid={Boolean(errors.estudante)}
                    aria-describedby={errors.estudante ? 'estudante-error' : undefined}
                    autoComplete="off"
                  />
                  {errors.estudante && <p className="error" id="estudante-error">{errors.estudante}</p>}
                </div>

                <div className={`field ${errors.email ? 'field--error' : ''}`}>
                  <label htmlFor="email">Email *</label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={update}
                    placeholder="nome@exemplo.com"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                    autoComplete="email"
                  />
                  {errors.email && <p className="error" id="email-error">{errors.email}</p>}
                </div>

                <div className={`field ${errors.telefone ? 'field--error' : ''}`}>
                  <label htmlFor="telefone">Telefone *</label>
                  <input
                    id="telefone"
                    name="telefone"
                    type="tel"
                    value={form.telefone}
                    onChange={update}
                    inputMode="tel"
                    placeholder="+244 900 000 000"
                    aria-invalid={Boolean(errors.telefone)}
                    aria-describedby={errors.telefone ? 'telefone-error' : undefined}
                    autoComplete="tel"
                  />
                  {errors.telefone && <p className="error" id="telefone-error">{errors.telefone}</p>}
                </div>

                <div className={`field ${errors.faculdade ? 'field--error' : ''}`}>
                  <label htmlFor="faculdade">Faculdade *</label>
                  <input
                    id="faculdade"
                    name="faculdade"
                    value={form.faculdade}
                    onChange={update}
                    placeholder="Ex.: Faculdade de Engenharia"
                    aria-invalid={Boolean(errors.faculdade)}
                    aria-describedby={errors.faculdade ? 'faculdade-error' : undefined}
                  />
                  {errors.faculdade && <p className="error" id="faculdade-error">{errors.faculdade}</p>}
                </div>

                <div className={`field ${errors.curso ? 'field--error' : ''}`}>
                  <label htmlFor="curso">Curso *</label>
                  <input
                    id="curso"
                    name="curso"
                    value={form.curso}
                    onChange={update}
                    placeholder="Ex.: Engenharia Informática"
                    aria-invalid={Boolean(errors.curso)}
                    aria-describedby={errors.curso ? 'curso-error' : undefined}
                  />
                  {errors.curso && <p className="error" id="curso-error">{errors.curso}</p>}
                </div>

                <div className={`field ${errors.ano ? 'field--error' : ''}`}>
                  <label htmlFor="ano">Ano de frequência *</label>
                  <select
                    id="ano"
                    name="ano"
                    value={form.ano}
                    onChange={update}
                    aria-invalid={Boolean(errors.ano)}
                    aria-describedby={errors.ano ? 'ano-error' : undefined}
                  >
                    <option value="">Seleciona</option>
                    <option value="1.º ano">1.º ano</option>
                    <option value="2.º ano">2.º ano</option>
                    <option value="3.º ano">3.º ano</option>
                    <option value="4.º ano">4.º ano</option>
                    <option value="5.º ano">5.º ano</option>
                  </select>
                  {errors.ano && <p className="error" id="ano-error">{errors.ano}</p>}
                </div>
              </div>

              <fieldset className={`field field--full team ${errors.equipa ? 'field--error' : ''}`}>
                <legend>Já tens equipa? *</legend>
                <div className="team__options">
                  <label className={`radio ${form.equipa === 'sim' ? 'is-checked' : ''}`}>
                    <input
                      type="radio"
                      name="equipa"
                      value="sim"
                      checked={form.equipa === 'sim'}
                      onChange={update}
                      aria-invalid={Boolean(errors.equipa)}
                      aria-describedby={errors.equipa ? 'equipa-escolha-error' : undefined}
                    />
                    Sim, já tenho equipa
                  </label>
                  <label className={`radio ${form.equipa === 'nao' ? 'is-checked' : ''}`}>
                    <input
                      type="radio"
                      name="equipa"
                      value="nao"
                      checked={form.equipa === 'nao'}
                      onChange={update}
                      aria-invalid={Boolean(errors.equipa)}
                      aria-describedby={errors.equipa ? 'equipa-escolha-error' : undefined}
                    />
                    Ainda não, quero juntar-me
                  </label>
                </div>
                {errors.equipa && <p className="error" id="equipa-escolha-error">{errors.equipa}</p>}
              </fieldset>

              {form.equipa === 'sim' && (
                <div className={`field field--full ${errors.nomeEquipa ? 'field--error' : ''}`}>
                  <label htmlFor="nomeEquipa">Nome da equipa *</label>
                  <input
                    id="nomeEquipa"
                    name="nomeEquipa"
                    value={form.nomeEquipa}
                    onChange={update}
                    placeholder="Ex.: Equipa Horizonte"
                    aria-invalid={Boolean(errors.nomeEquipa)}
                    aria-describedby={errors.nomeEquipa ? 'equipa-error' : undefined}
                  />
                  {errors.nomeEquipa && <p className="error" id="equipa-error">{errors.nomeEquipa}</p>}
                </div>
              )}

              <div className="field field--full">
                <label htmlFor="motivacao">Porque queres participar? <span className="optional">(opcional)</span></label>
                <textarea
                  id="motivacao"
                  name="motivacao"
                  rows="3"
                  value={form.motivacao}
                  onChange={update}
                  placeholder="Conta-nos o que te interessa e o que gostarias de construir."
                />
              </div>

              <div className={`field field--full consent ${errors.consent ? 'field--error' : ''}`}>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    name="consent"
                    checked={form.consent}
                    onChange={update}
                    aria-invalid={Boolean(errors.consent)}
                    aria-describedby={errors.consent ? 'consent-error' : undefined}
                  />
                  <span>
                    Autorizo o uso dos meus dados para a organização do InterLab e aceito o regulamento
                    de participação.&nbsp;*
                  </span>
                </label>
                {errors.consent && <p className="error" id="consent-error">{errors.consent}</p>}
              </div>

              {failure && <p className="error" role="alert">{failure}</p>}
              <button type="submit" className="btn btn--primary form__submit" disabled={busy}>
                {busy ? 'A enviar…' : 'Submeter inscrição'}
                <Arrow />
              </button>
              <p className="form__note">* Campos obrigatórios</p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

export function Footer({ home = true }) {
  const base = home ? '' : '/';
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer__top">
          <div className="footer__brand">
            <img src="/assets/logo-white.svg" alt="InterLab — hackathon multidisciplinar" />
            <p>
              Um hackathon multidisciplinar promovido pela Coordenação da Faculdade de Engenharia da
              AEUCAN.
            </p>
          </div>

          <div className="footer__nav">
            <h4>Navegar</h4>
            {NAV_LINKS.map((link) => (
              <a key={link.id} href={`${base}#${link.id}`}>{link.label}</a>
            ))}
            <a href="/projetos">Projetos e votação</a>
            <a href={`${base}#inscricao`}>Inscrição</a>
          </div>

          <div className="footer__nav">
            <h4>Contacto</h4>
            <a className="handle-link" href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
              <Instagram size={18} />
              @coordenacao_feucan
            </a>
            <span>Coordenação da Faculdade de Engenharia · AEUCAN</span>
            <span>Luanda, Angola</span>
          </div>
        </div>

        <div className="footer__bottom">
          <span>© {new Date().getFullYear()} InterLab · AEUCAN</span>
          <span>Identidade visual: Crhisvan</span>
          <a href="#top">Voltar ao topo</a>
        </div>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ */
/*  App                                                               */
/* ------------------------------------------------------------------ */

export default function App() {
  // Quem chega de outra página com uma âncora (/#calendario) cai na secção certa.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
  }, []);

  useEffect(() => {
    const els = Array.from(document.querySelectorAll('[data-reveal]'));
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('in'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <a className="skip" href="#conteudo">Saltar para o conteúdo</a>
      <Navbar />
      <main id="conteudo">
        <Hero />
        <Marquee />
        <About />
        <TeamScene />
        <Schedule />
        <Rules />
        <Prizes />
        <People />
        <Partners />
        <Register />
      </main>
      <Footer />
    </>
  );
}
