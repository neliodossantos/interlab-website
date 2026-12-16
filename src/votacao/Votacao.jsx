import { useCallback, useEffect, useMemo, useState } from 'react';
import { Arrow, Check, Footer, Navbar, Trophy } from '../App.jsx';
import { api, imageUrl, votes } from './api.js';
import Dialog from './Dialog.jsx';
import './votacao.css';

/* Cada visitante vê os projetos por uma ordem própria, para nenhum ganhar por estar em primeiro. */
function shuffled(projects) {
  let seed = '';
  try {
    seed = sessionStorage.getItem('interlab:ordem') ?? String(Math.random());
    sessionStorage.setItem('interlab:ordem', seed);
  } catch {
    /* sem armazenamento, fica a ordem alfabética */
  }
  const rank = (slug) => [...(seed + slug)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return seed ? [...projects].sort((a, b) => rank(a.slug) - rank(b.slug)) : projects;
}

function useStatus() {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(
    () =>
      api('votacao').then(
        (data) => {
          setStatus(data);
          setError('');
        },
        (e) => setError(e.message)
      ),
    []
  );
  useEffect(() => {
    load();
    // Abertura, fecho e vencedor aparecem sem recarregar a página.
    const timer = setInterval(() => !document.hidden && load(), 15000);
    const onVisible = () => !document.hidden && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);
  return { status, error, load };
}

// No modo por código, o mesmo telemóvel pode servir várias pessoas.
const canVote = (status) => status.estado === 'aberta' && (status.modo === 'codigo' || !status.meuVoto);

function Cover({ image, name, className = '' }) {
  return image ? (
    <img className={`cover ${className}`} src={imageUrl(image)} alt={image.legenda || `Imagem do projeto ${name}`} />
  ) : (
    <div className={`cover cover--empty ${className}`} aria-hidden="true">
      <img src="/assets/icon-white.svg" alt="" />
    </div>
  );
}

function VoteDialog({ project, status, onClose, onVoted }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const withCode = status.modo === 'codigo';

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (withCode && !code.trim()) {
      setError('Escreve o teu código de votação.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api('votos', { method: 'POST', data: { projeto: project.slug, codigo: code } });
      setDone(true);
    } catch (e) {
      setError(e.message);
    }
    onVoted();
    setBusy(false);
  };

  if (done) {
    return (
      <Dialog title="Voto registado" onClose={onClose}>
        <div role="status">
          <p>
            Votaste em <strong>{project.nome}</strong>. O vencedor do People&apos;s Choice é anunciado nesta
            página depois de a votação fechar.
          </p>
        </div>
        <div className="dialog__actions">
          <a className="btn btn--primary" href="/projetos">Ver todos os projetos</a>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={`Votar em ${project.nome}?`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <p>Tens um voto, e não o podes mudar depois de confirmar.</p>
        {withCode && (
          <div className="field">
            <label htmlFor="codigo">Código de votação</label>
            <input
              id="codigo"
              className="code-input"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setError('');
              }}
              placeholder="XXXX-XXXX"
              maxLength={12}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck="false"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'voto-erro' : 'codigo-ajuda'}
              autoFocus
            />
            <p className="hint" id="codigo-ajuda">Recebes o código da organização, na entrada da final.</p>
          </div>
        )}
        {error && <p className="error" id="voto-erro" role="alert">{error}</p>}
        <div className="dialog__actions">
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'A registar…' : 'Confirmar voto'}
          </button>
          <button type="button" className="btn btn--outline" onClick={onClose}>Voltar</button>
        </div>
      </form>
    </Dialog>
  );
}

const HEADERS = {
  breve: {
    title: 'Conhece os projetos.',
    accent: 'Depois, escolhe um.',
    text: 'A votação abre na final, a 22 de Janeiro. O projeto mais votado pelo público recebe 200.000\u00a0AOA.',
  },
  aberta: {
    title: 'A votação está aberta.',
    accent: 'Escolhe o teu projeto.',
    text: 'Abre um projeto, conhece a equipa e vota. O mais votado pelo público recebe 200.000\u00a0AOA.',
  },
  fechada: {
    title: 'A votação terminou.',
    accent: 'O vencedor vem a seguir.',
    text: 'O projeto escolhido pelo público é anunciado nesta página.',
  },
};

function Winner({ winner }) {
  return (
    <section className="stage stage--winner">
      <div className="wrap stage__grid">
        <div>
          <p className="eyebrow">People&apos;s Choice</p>
          <h1>
            O público escolheu <span className="accent">{winner.nome}.</span>
          </h1>
          <p className="stage__text">
            O projeto da equipa {winner.equipa} recebeu {winner.votos.toLocaleString('pt-PT')} de {votes(winner.total)} e
            ganha 200.000&nbsp;AOA.
          </p>
          <a className="btn btn--primary" href={`/projetos/${winner.slug}`}>
            Conhecer o projeto
            <Arrow />
          </a>
        </div>
        <Cover image={winner.capa} name={winner.nome} className="stage__cover" />
      </div>
    </section>
  );
}

function ProjectList({ status }) {
  const projects = useMemo(() => shuffled(status.projetos), [status.projetos]);
  const header = HEADERS[status.estado];
  const { meuVoto, vencedor } = status;

  return (
    <>
      {vencedor ? (
        <Winner winner={vencedor} />
      ) : (
        <section className="stage">
          <div className="wrap">
            <p className="eyebrow">People&apos;s Choice</p>
            <h1>
              {header.title} <span className="accent">{header.accent}</span>
            </h1>
            <p className="stage__text">{header.text}</p>
            {meuVoto && (
              <p className="my-vote">
                <Check size={20} />
                <span>
                  Votaste em <a href={`/projetos/${meuVoto.slug}`}>{meuVoto.nome}</a>
                </span>
              </p>
            )}
          </div>
        </section>
      )}

      <section className="section--light projects">
        <div className="wrap">
          {projects.length ? (
            <>
              <h2>{status.estado === 'aberta' ? `${projects.length} projetos a votação` : 'Todos os projetos'}</h2>
              <ul className="project-grid">
                {projects.map((p) => (
                  <li key={p.slug} className="project-card">
                    <Cover image={p.capa} name={p.nome} />
                    <h3>
                      <a href={`/projetos/${p.slug}`}>{p.nome}</a>
                    </h3>
                    <p className="project-card__team">Equipa {p.equipa}</p>
                    <p>{p.resumo}</p>
                    {meuVoto?.slug === p.slug && (
                      <p className="tag"><Check size={16} /> O teu voto</p>
                    )}
                    {vencedor?.slug === p.slug && <p className="tag">Vencedor do People&apos;s Choice</p>}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="empty">
              <h2>Os projetos ainda não foram publicados</h2>
              <p>As equipas constroem as soluções de 18 a 21 de Janeiro. Volta nessa altura para as conheceres.</p>
              <a className="btn btn--dark" href="/#calendario">Ver o calendário</a>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function Gallery({ project }) {
  const [current, setCurrent] = useState(0);
  const image = project.imagens[current];
  return (
    <figure className="gallery">
      <Cover image={image} name={project.nome} className="gallery__main" />
      {image?.legenda && <figcaption>{image.legenda}</figcaption>}
      {project.imagens.length > 1 && (
        <div className="gallery__thumbs">
          {project.imagens.map((img, i) => (
            <button
              type="button"
              key={img.ficheiro}
              aria-label={`Ver imagem ${i + 1} de ${project.imagens.length}`}
              aria-pressed={i === current}
              onClick={() => setCurrent(i)}
            >
              <img src={imageUrl(img)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </figure>
  );
}

function VotePanel({ project, status, onVote }) {
  const { estado, meuVoto, vencedor } = status;
  const isMine = meuVoto?.slug === project.slug;
  let text = 'A votação abre na final, a 22 de Janeiro.';
  if (estado === 'aberta') text = status.modo === 'codigo' ? 'Um voto por código. O voto é definitivo.' : 'Um voto por pessoa. O voto é definitivo.';
  if (estado === 'fechada') text = 'A votação terminou. O vencedor é anunciado em breve.';
  if (vencedor) {
    text = vencedor.slug === project.slug
      ? `Vencedor do People's Choice, com ${votes(vencedor.votos)}.`
      : `O People's Choice foi para ${vencedor.nome}.`;
  }

  return (
    <aside className="vote-panel" aria-label="Votação">
      {vencedor?.slug === project.slug && <Trophy />}
      {meuVoto && (
        <p className="vote-panel__mine">
          <Check size={20} />
          <span>
            {isMine ? 'Votaste neste projeto' : <>Votaste em <a href={`/projetos/${meuVoto.slug}`}>{meuVoto.nome}</a></>}
          </span>
        </p>
      )}
      {(canVote(status) || !meuVoto || vencedor) && <p>{text}</p>}
      {canVote(status) && (
        <button type="button" className="btn btn--primary" onClick={onVote}>
          {meuVoto ? 'Votar com outro código' : 'Votar neste projeto'}
        </button>
      )}
    </aside>
  );
}

function ProjectPage({ slug, status, load }) {
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  const [voting, setVoting] = useState(false);

  useEffect(() => {
    api(`projetos/${slug}`).then(
      (data) => {
        setProject(data);
        document.title = `${data.nome} | InterLab`;
      },
      (e) => setError(e.message)
    );
  }, [slug]);

  if (error) return <Problem title="Não conseguimos abrir este projeto" text={error} />;
  if (!project) return <Loading />;

  return (
    <>
      <article className="project section--light">
        <div className="wrap">
          <a className="back" href="/projetos">
            <Arrow size={18} />
            Todos os projetos
          </a>
          <header className="project__head">
            <h1>{project.nome}</h1>
            <p>{project.resumo}</p>
          </header>
          <div className="project__grid">
            <div>
              <Gallery project={project} />
              <section className="project__text" aria-labelledby="sobre-projeto">
                <h2 id="sobre-projeto">Sobre o projeto</h2>
                {project.descricao.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
              </section>
            </div>
            <div className="project__side">
              <VotePanel project={project} status={status} onVote={() => setVoting(true)} />
              <section aria-labelledby="equipa">
                <h2 id="equipa">Equipa {project.equipa}</h2>
                <ul className="members">
                  {project.membros.map((m, i) => (
                    <li key={i}>
                      <strong>{m.nome}</strong>
                      {m.curso && <span>{m.curso}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </div>
      </article>
      {voting && (
        <VoteDialog project={project} status={status} onVoted={load} onClose={() => setVoting(false)} />
      )}
    </>
  );
}

const Loading = () => <div className="page-state" role="status">A carregar…</div>;

const Problem = ({ title, text, onRetry }) => (
  <div className="page-state">
    <h1>{title}</h1>
    <p role="alert">{text}</p>
    {onRetry ? (
      <button type="button" className="btn btn--primary" onClick={onRetry}>Tentar de novo</button>
    ) : (
      <a className="btn btn--primary" href="/projetos">Ver todos os projetos</a>
    )}
  </div>
);

export default function Votacao({ slug }) {
  const { status, error, load } = useStatus();

  useEffect(() => {
    if (!slug) document.title = "People's Choice | InterLab";
  }, [slug]);

  let content = <Loading />;
  if (status) content = slug ? <ProjectPage slug={slug} status={status} load={load} /> : <ProjectList status={status} />;
  else if (error) content = <Problem title="A votação não carregou" text={error} onRetry={load} />;

  return (
    <>
      <a className="skip" href="#conteudo">Saltar para o conteúdo</a>
      <Navbar home={false} />
      <main id="conteudo" className="voting">{content}</main>
      <Footer home={false} />
    </>
  );
}
