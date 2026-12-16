import { useEffect, useState } from 'react';
import { api, imageUrl, votes } from './api.js';
import Dialog from './Dialog.jsx';
import './votacao.css';

const EMPTY = {
  nome: '', equipa: '', resumo: '', descricao: '', imagens: [], publicado: false,
  membros: Array.from({ length: 4 }, () => ({ nome: '', curso: '' })),
};

const STATES = [
  { key: 'breve', label: 'Preparação' },
  { key: 'aberta', label: 'Votação aberta' },
  { key: 'fechada', label: 'Votação fechada' },
  { key: 'divulgada', label: 'Vencedor divulgado' },
];

// Reduz fotografias grandes antes do envio, para pouparem dados a quem vota no telemóvel.
async function shrink(file) {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Não foi possível ler a imagem. Usa um ficheiro JPG, PNG ou WebP.');
  });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((blob) => {
    // O Safari não cria WebP e devolveria um PNG enorme: nesse caso usa JPG.
    if (blob?.type === 'image/webp') resolve(blob);
    else canvas.toBlob((jpg) => resolve(jpg ?? file), 'image/jpeg', 0.84);
  }, 'image/webp', 0.84));
}

function Login({ onLogin }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    try {
      onLogin(await api('admin/login', { method: 'POST', data: { password } }));
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <main className="org-login">
      <form className="register__card" onSubmit={submit}>
        <img src="/assets/logo-color.svg" alt="InterLab" />
        <h1>Painel da organização</h1>
        <div className="field">
          <label htmlFor="password">Palavra-passe</label>
          <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password" aria-invalid={Boolean(error)} aria-describedby={error ? 'login-erro' : undefined} autoFocus />
          {error && <p className="error" id="login-erro" role="alert">{error}</p>}
        </div>
        <button className="btn btn--primary form__submit" type="submit">Entrar</button>
      </form>
    </main>
  );
}

function ProjectForm({ project, locked, onSave, onClose }) {
  const [form, setForm] = useState(project ?? EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const change = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const changeItem = (key, i, patch) =>
    setForm((f) => ({ ...f, [key]: f[key].map((item, j) => (j === i ? { ...item, ...patch } : item)) }));

  const addImages = async (event) => {
    const files = [...event.target.files].slice(0, 8 - form.imagens.length);
    event.target.value = '';
    setError('');
    setBusy('A enviar imagens…');
    try {
      for (const file of files) {
        const { ficheiro } = await api('admin/imagens', { method: 'POST', file: await shrink(file) });
        setForm((f) => ({ ...f, imagens: [...f.imagens, { ficheiro, legenda: '' }] }));
      }
    } catch (e) {
      setError(e.message);
    }
    setBusy('');
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy('A guardar…');
    setError('');
    try {
      await onSave(form);
    } catch (e) {
      setError(e.message);
      setBusy('');
    }
  };

  const input = (key, label, props = {}) => (
    <div className={`field ${props.full ? 'field--full' : ''}`}>
      <label htmlFor={`p-${key}`}>{label}</label>
      <input id={`p-${key}`} value={form[key]} onChange={(e) => change(key, e.target.value)} maxLength={props.max} />
    </div>
  );

  return (
    <Dialog title={project ? `Editar ${project.nome}` : 'Novo projeto'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="form__grid">
          {input('nome', 'Nome do projeto', { max: 80 })}
          {input('equipa', 'Nome da equipa', { max: 80 })}
          {input('resumo', 'Resumo (uma frase, até 180 caracteres)', { max: 180, full: true })}
          <div className="field field--full">
            <label htmlFor="p-descricao">Descrição (deixa uma linha vazia entre parágrafos)</label>
            <textarea id="p-descricao" rows="7" value={form.descricao} onChange={(e) => change('descricao', e.target.value)} maxLength={6000} />
          </div>
        </div>

        <fieldset className="org-set">
          <legend>Membros da equipa</legend>
          {form.membros.map((m, i) => (
            <div className="org-row" key={i}>
              <input aria-label={`Nome do membro ${i + 1}`} placeholder="Nome" value={m.nome} onChange={(e) => changeItem('membros', i, { nome: e.target.value })} />
              <input aria-label={`Curso do membro ${i + 1}`} placeholder="Curso ou faculdade" value={m.curso} onChange={(e) => changeItem('membros', i, { curso: e.target.value })} />
            </div>
          ))}
        </fieldset>

        <fieldset className="org-set">
          <legend>Imagens (a primeira é a capa)</legend>
          {form.imagens.map((img, i) => (
            <div className="org-row org-row--image" key={img.ficheiro}>
              <img src={imageUrl(img)} alt="" />
              <input aria-label={`Descrição da imagem ${i + 1}`} placeholder="O que se vê na imagem" value={img.legenda} maxLength={140}
                onChange={(e) => changeItem('imagens', i, { legenda: e.target.value })} />
              {i > 0 && (
                <button type="button" className="link" onClick={() => change('imagens', [img, ...form.imagens.filter((x) => x !== img)])}>Usar como capa</button>
              )}
              <button type="button" className="link link--danger" onClick={() => change('imagens', form.imagens.filter((x) => x !== img))}>Retirar</button>
            </div>
          ))}
          {form.imagens.length < 8 && (
            <label className="btn btn--outline btn--sm file">
              Adicionar imagens
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addImages} />
            </label>
          )}
        </fieldset>

        <div className="field">
          <label className="checkbox">
            <input type="checkbox" checked={form.publicado} disabled={locked} onChange={(e) => change('publicado', e.target.checked)} />
            <span>{locked ? 'A lista de projetos fica fixa depois de a votação abrir.' : 'Publicar: o projeto aparece no site e entra na votação.'}</span>
          </label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog__actions">
          <button type="submit" className="btn btn--primary" disabled={Boolean(busy)}>{busy || 'Guardar projeto'}</button>
          <button type="button" className="btn btn--outline" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Dialog>
  );
}

function Confirm({ title, text, action, danger, word, tied, onConfirm, onClose }) {
  const [typed, setTyped] = useState('');
  const [chosen, setChosen] = useState(null);
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    try {
      await onConfirm(chosen);
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <p>{text}</p>
        {tied && (
          <fieldset className="org-set">
            <legend>Projetos empatados</legend>
            {tied.map((p) => (
              <label className={`radio ${chosen === p.id ? 'is-checked' : ''}`} key={p.id}>
                <input type="radio" name="vencedor" checked={chosen === p.id} onChange={() => setChosen(p.id)} />
                {p.nome}
              </label>
            ))}
          </fieldset>
        )}
        {word && (
          <div className="field">
            <label htmlFor="confirmar">Escreve {word} para confirmar</label>
            <input id="confirmar" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog__actions">
          <button type="submit" className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`}
            disabled={(word && typed !== word) || (tied && !chosen)}>{action}</button>
          <button type="button" className="btn btn--outline" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Dialog>
  );
}

function Panel({ data, setData, onLogout }) {
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [quantity, setQuantity] = useState('100');
  const [error, setError] = useState('');
  const { estado, modo, projetos, total, codigos } = data;
  const published = projetos.filter((p) => p.publicado);
  const draft = estado === 'breve';

  const call = async (path, method, body) => setData(await api(`admin/${path}`, { method, data: body }));
  const run = (...args) => {
    setError('');
    call(...args).catch((e) => setError(e.message));
  };
  const ask = (options, path, body) =>
    setConfirm({
      ...options,
      onConfirm: async (vencedor) => {
        await call(path, 'POST', vencedor ? { ...body, vencedor } : body);
        setConfirm(null);
      },
    });

  const open = () => ask({
    title: draft ? 'Abrir a votação?' : 'Reabrir a votação?',
    text: `O público passa a poder votar em ${published.length} projetos. Depois de abrir, a lista de projetos e o modo de votação ficam fixos.`,
    action: draft ? 'Abrir votação' : 'Reabrir votação',
  }, 'estado', { estado: 'aberta' });
  const close = () => ask({
    title: 'Fechar a votação?', text: 'Nenhum voto novo é aceite. O resultado continua visível só para a organização.', action: 'Fechar votação',
  }, 'estado', { estado: 'fechada' });
  const unpublish = () => ask({
    title: 'Retirar a divulgação?', text: 'O vencedor deixa de aparecer no site. Os votos mantêm-se.', action: 'Retirar divulgação',
  }, 'estado', { estado: 'fechada' });
  const publish = () => {
    const tied = published.filter((p) => p.votos === published[0]?.votos);
    ask({
      title: 'Divulgar o vencedor?',
      text: tied.length > 1
        ? `Há ${tied.length} projetos empatados com ${votes(tied[0].votos)}. Escolhe o vencedor segundo o regulamento.`
        : `${published[0].nome} tem ${votes(published[0].votos)} e aparece como vencedor na página pública.`,
      action: 'Divulgar vencedor',
      tied: tied.length > 1 ? tied : undefined,
    }, 'estado', { estado: 'divulgada' });
  };
  const restart = () => ask({
    title: 'Apagar todos os votos?',
    text: `${votes(total)} são apagados de vez e a votação volta à preparação. Os projetos e os códigos mantêm-se.`,
    action: 'Apagar votos', danger: true, word: 'APAGAR',
  }, 'recomecar', { confirmar: 'APAGAR' });

  return (
    <>
      <header className="org-bar">
        <div className="wrap">
          <img src="/assets/logo-white.svg" alt="InterLab" />
          <a href="/projetos" target="_blank" rel="noreferrer">Ver página pública</a>
          <button type="button" className="link" onClick={onLogout}>Sair</button>
        </div>
      </header>
      <main className="wrap org">
        <h1>People&apos;s Choice</h1>
        {error && <p className="error" role="alert">{error}</p>}

        <section className="org-card">
          <ol className="org-steps">
            {STATES.map((s) => (
              <li key={s.key} aria-current={s.key === estado ? 'step' : undefined}>{s.label}</li>
            ))}
          </ol>
          <div className="org-actions">
            {draft && <button type="button" className="btn btn--primary" onClick={open} disabled={published.length < 2}>Abrir votação</button>}
            {estado === 'aberta' && <button type="button" className="btn btn--primary" onClick={close}>Fechar votação</button>}
            {estado === 'fechada' && (
              <>
                <button type="button" className="btn btn--primary" onClick={publish} disabled={!total}>Divulgar vencedor</button>
                <button type="button" className="btn btn--outline" onClick={open}>Reabrir votação</button>
              </>
            )}
            {estado === 'divulgada' && <button type="button" className="btn btn--outline" onClick={unpublish}>Retirar divulgação</button>}
            {draft && published.length < 2 && <p>Publica pelo menos dois projetos para abrir a votação.</p>}
            {!draft && <button type="button" className="link link--danger" onClick={restart}>Apagar votos e recomeçar</button>}
          </div>
        </section>

        <section className="org-card">
          <div className="org-head">
            <h2>Projetos</h2>
            <p>{votes(total)} no total</p>
            <button type="button" className="btn btn--dark btn--sm" onClick={() => setEditing({})}>Novo projeto</button>
          </div>
          {projetos.length ? (
            <ul className="org-list">
              {projetos.map((p) => (
                <li key={p.id}>
                  <div>
                    <strong>{p.nome}</strong>
                    <span>Equipa {p.equipa}{p.publicado ? '' : ', rascunho'}{data.vencedor === p.id ? ', vencedor' : ''}</span>
                  </div>
                  <div className="org-result">
                    <span>{votes(p.votos)}</span>
                    <meter min="0" max={Math.max(total, 1)} value={p.votos} aria-label={`Votos em ${p.nome}`} />
                  </div>
                  <button type="button" className="link" onClick={() => setEditing({ project: p })}>Editar</button>
                  {(draft || !p.publicado) && (
                    <button type="button" className="link link--danger" onClick={() => setConfirm({
                      title: `Apagar ${p.nome}?`, text: 'O projeto é apagado de vez.', action: 'Apagar projeto', danger: true,
                      onConfirm: async () => { await call(`projetos/${p.id}`, 'DELETE'); setConfirm(null); },
                    })}>Apagar</button>
                  )}
                </li>
              ))}
            </ul>
          ) : <p>Ainda não há projetos. Cria o primeiro para começar.</p>}
        </section>

        <section className="org-card">
          <h2>Quem pode votar</h2>
          <div className="org-modes">
            <label className={`radio ${modo === 'aberto' ? 'is-checked' : ''}`}>
              <input type="radio" name="modo" checked={modo === 'aberto'} disabled={!draft} onChange={() => run('modo', 'POST', { modo: 'aberto' })} />
              <span><strong>Qualquer pessoa</strong>Um voto por navegador. É mais simples, mas quem limpar os cookies consegue votar outra vez.</span>
            </label>
            <label className={`radio ${modo === 'codigo' ? 'is-checked' : ''}`}>
              <input type="radio" name="modo" checked={modo === 'codigo'} disabled={!draft} onChange={() => run('modo', 'POST', { modo: 'codigo' })} />
              <span><strong>Quem tem código</strong>Cada código vale um voto. Entrega um por pessoa, por exemplo na pulseira da final.</span>
            </label>
          </div>
          {modo === 'codigo' && (
            <form className="org-codes" onSubmit={(e) => { e.preventDefault(); run('codigos', 'POST', { quantidade: Number(quantity) }); }}>
              <p>{codigos.total} códigos gerados, {codigos.usados} usados.</p>
              <div className="field">
                <label htmlFor="quantidade">Novos códigos</label>
                <input id="quantidade" type="number" min="1" max="2000" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
              </div>
              <button type="submit" className="btn btn--dark btn--sm">Gerar códigos</button>
              {codigos.total > 0 && <a className="link" href="/api/admin/codigos.csv">Descarregar CSV para imprimir</a>}
            </form>
          )}
        </section>
      </main>
      {editing && (
        <ProjectForm
          project={editing.project}
          locked={!draft}
          onClose={() => setEditing(null)}
          onSave={async (form) => {
            await call(editing.project ? `projetos/${editing.project.id}` : 'projetos', editing.project ? 'PUT' : 'POST', form);
            setEditing(null);
          }}
        />
      )}
      {confirm && <Confirm {...confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}

export default function Organizacao() {
  const [data, setData] = useState(undefined);

  useEffect(() => {
    document.title = 'Organização | InterLab';
    const meta = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' });
    document.head.append(meta);
    return () => meta.remove();
  }, []);

  const signedIn = Boolean(data);
  useEffect(() => {
    const load = () => api('admin/estado').then(setData, (e) => setData((old) => (e.status === 401 ? null : old ?? null)));
    if (!signedIn) {
      load();
      return undefined;
    }
    const timer = setInterval(() => !document.hidden && load(), 5000);
    return () => clearInterval(timer);
  }, [signedIn]);

  if (data === undefined) return <div className="page-state" role="status">A carregar…</div>;
  if (!data) return <Login onLogin={setData} />;
  return <Panel data={data} setData={setData} onLogout={() => api('admin/logout', { method: 'POST' }).finally(() => setData(null))} />;
}
