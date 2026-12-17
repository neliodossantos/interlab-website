import { useEffect, useState } from 'react';
import { api, imageUrl } from './api.js';
import { Confirm, shrink } from './comum.jsx';
import Dialog from './Dialog.jsx';

const day = (text) => new Date(`${text.replace(' ', 'T')}Z`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' });
const search = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Lista do painel: carrega ao abrir e fica com a resposta de cada alteração.
function useList(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const call = async (target, method, body) => setData(await api(`admin/${target}`, { method, data: body }));
  const load = () => {
    setError('');
    call(path, 'GET').catch((e) => setError(e.message));
  };
  useEffect(load, [path]);
  const state = error ? (
    <section className="org-card">
      <p className="error" role="alert">{error}</p>
      <button type="button" className="btn btn--outline btn--sm" onClick={load}>Tentar de novo</button>
    </section>
  ) : !data && <p role="status">A carregar…</p>;
  return { data, call, state };
}

// Formulário curto: guarda, mostra o erro no campo certo e fecha.
function SmallForm({ fields, initial = {}, action, onSubmit, children, onCancel }) {
  const [form, setForm] = useState(() => Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? ''])));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit(form);
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  };
  const known = fields.some((f) => f.name === error?.campo);
  return (
    <form onSubmit={submit} noValidate>
      {fields.map(({ name, label, ...props }) => {
        const wrong = error?.campo === name;
        return (
          <div className={`field ${wrong ? 'field--error' : ''}`} key={name}>
            <label htmlFor={`f-${name}`}>{label}</label>
            <input id={`f-${name}`} value={form[name]} onChange={(e) => setForm((f) => ({ ...f, [name]: e.target.value }))}
              aria-invalid={wrong} aria-describedby={wrong ? `f-${name}-erro` : undefined} {...props} />
            {wrong && <p className="error" id={`f-${name}-erro`} role="alert">{error.message}</p>}
          </div>
        );
      })}
      {children}
      {error && !known && <p className="error" role="alert">{error.message}</p>}
      <div className="dialog__actions">
        <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? 'A guardar…' : action}</button>
        {onCancel && <button type="button" className="btn btn--outline" onClick={onCancel}>Cancelar</button>}
      </div>
    </form>
  );
}

export function Inscricoes() {
  const { data, call, state } = useList('inscricoes');
  const [query, setQuery] = useState('');
  const [confirm, setConfirm] = useState(null);
  if (state) return state;
  const { inscricoes } = data;
  const shown = inscricoes.filter((r) =>
    search([r.id, r.estudante, r.nome, r.email, r.faculdade, r.curso, r.equipa].join(' ')).includes(search(query.trim())));
  return (
    <section className="org-card">
      <div className="org-head">
        <h2>{inscricoes.length} {inscricoes.length === 1 ? 'inscrição' : 'inscrições'}</h2>
        {inscricoes.length > 0 && <a className="btn btn--dark btn--sm org-right" href="/api/admin/inscricoes.csv">Descarregar CSV</a>}
      </div>
      {inscricoes.length > 0 && (
        <div className="field org-search">
          <label htmlFor="procurar">Procurar</label>
          <input id="procurar" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nome, ID, email, curso ou equipa" />
        </div>
      )}
      {!inscricoes.length && <p>Ainda não há inscrições.</p>}
      {inscricoes.length > 0 && !shown.length && <p>Nenhuma inscrição corresponde à procura.</p>}
      <ul className="org-list org-list--people">
        {shown.map((r) => (
          <li key={r.id}>
            <div>
              <strong>{r.nome}</strong>
              <span>Inscrição {r.id}, ID {r.estudante}, {day(r.criado_em)}</span>
            </div>
            <div>
              <span>{r.curso}, {r.ano}</span>
              <span>{r.faculdade}</span>
              <span>{r.equipa ? `Equipa ${r.equipa}` : 'Sem equipa'}</span>
            </div>
            <div>
              <a href={`mailto:${r.email}`}>{r.email}</a>
              <span>{r.telefone}</span>
            </div>
            <button type="button" className="link link--danger" onClick={() => setConfirm({
              title: `Apagar a inscrição de ${r.nome}?`, text: 'Os dados são apagados de vez. A pessoa pode voltar a inscrever-se.',
              action: 'Apagar inscrição', danger: true,
              onConfirm: async () => { await call(`inscricoes/${r.id}`, 'DELETE'); setConfirm(null); },
            })}>Apagar</button>
            {r.motivacao && <p className="org-note">{r.motivacao}</p>}
          </li>
        ))}
      </ul>
      {confirm && <Confirm {...confirm} onClose={() => setConfirm(null)} />}
    </section>
  );
}

function PartnerForm({ partner, onSave, onClose }) {
  const [logo, setLogo] = useState(partner.logo ?? '');
  const [publicado, setPublicado] = useState(partner.publicado ?? true);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const addLogo = async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    setError('');
    setSending(true);
    try {
      setLogo((await api('admin/imagens', { method: 'POST', file: await shrink(file, 600, 'image/png') })).ficheiro);
    } catch (e) {
      setError(e.message);
    }
    setSending(false);
  };
  return (
    <Dialog title={partner.id ? `Editar ${partner.nome}` : 'Novo parceiro'} onClose={onClose}>
      <SmallForm
        initial={partner}
        action="Guardar parceiro"
        onCancel={onClose}
        onSubmit={(form) => onSave({ ...form, logo, publicado })}
        fields={[
          { name: 'nome', label: 'Nome', maxLength: 100 },
          { name: 'tipo', label: 'Tipo de parceria', maxLength: 60, placeholder: 'Ex.: Parceiro principal, Apoio, Media partner' },
          { name: 'url', label: 'Website (opcional)', maxLength: 300, placeholder: 'empresa.com' },
        ]}
      >
        <fieldset className="org-set">
          <legend>Logótipo (opcional, aparece sobre fundo branco)</legend>
          {logo && <img className="org-logo" src={imageUrl({ ficheiro: logo })} alt="Logótipo escolhido" />}
          <label className="btn btn--outline btn--sm file">
            {sending ? 'A enviar…' : logo ? 'Trocar logótipo' : 'Escolher imagem'}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={addLogo} disabled={sending} />
          </label>
          {logo && <button type="button" className="link link--danger" onClick={() => setLogo('')}>Retirar</button>}
          {error && <p className="error" role="alert">{error}</p>}
        </fieldset>
        <div className="field">
          <label className="checkbox">
            <input type="checkbox" checked={publicado} onChange={(e) => setPublicado(e.target.checked)} />
            <span>Publicar: o parceiro aparece na página inicial.</span>
          </label>
        </div>
      </SmallForm>
    </Dialog>
  );
}

export function Parceiros() {
  const { data, call, state } = useList('parceiros');
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  if (state) return state;
  const remove = (path, title, text, action) => setConfirm({
    title, text, action, danger: true,
    onConfirm: async () => { await call(path, 'DELETE'); setConfirm(null); },
  });
  return (
    <>
      <section className="org-card">
        <div className="org-head">
          <h2>Parceiros no site</h2>
          <p>As alterações demoram até um minuto a aparecer.</p>
          <button type="button" className="btn btn--dark btn--sm" onClick={() => setEditing({})}>Novo parceiro</button>
        </div>
        {!data.parceiros.length && <p>Ainda não há parceiros. Enquanto a lista estiver vazia, esta zona não aparece no site.</p>}
        <ul className="org-list org-list--partners">
          {data.parceiros.map((p) => (
            <li key={p.id}>
              <div>
                <strong>{p.nome}</strong>
                <span>{p.tipo}{p.publicado ? '' : ', não publicado'}</span>
              </div>
              <button type="button" className="link" onClick={() => setEditing(p)}>Editar</button>
              <button type="button" className="link link--danger"
                onClick={() => remove(`parceiros/${p.id}`, `Apagar ${p.nome}?`, 'O parceiro deixa de aparecer no site.', 'Apagar parceiro')}>Apagar</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="org-card">
        <div className="org-head">
          <h2>Pedidos de parceria</h2>
          <p>{data.pedidos.length} no total</p>
        </div>
        {!data.pedidos.length && <p>Ainda não há pedidos.</p>}
        <ul className="org-list org-list--people">
          {data.pedidos.map((r) => (
            <li key={r.id}>
              <div>
                <strong>{r.organizacao}</strong>
                <span>Pedido {r.id}, {day(r.criado_em)}</span>
                <span>{r.participacao || 'Forma de participação por definir'}</span>
              </div>
              <div>
                <span>{r.nome}</span>
                <a href={`mailto:${r.email}`}>{r.email}</a>
                <span>{r.telefone}</span>
              </div>
              <button type="button" className="link"
                onClick={() => setEditing({ nome: r.organizacao, tipo: 'Apoio', url: r.website, publicado: false })}>Criar parceiro</button>
              <button type="button" className="link link--danger"
                onClick={() => remove(`pedidos/${r.id}`, `Apagar o pedido de ${r.organizacao}?`, 'Os dados de contacto são apagados de vez.', 'Apagar pedido')}>Apagar</button>
              {r.mensagem && <p className="org-note">{r.mensagem}</p>}
            </li>
          ))}
        </ul>
      </section>
      {editing && (
        <PartnerForm partner={editing} onClose={() => setEditing(null)} onSave={async (form) => {
          await call(editing.id ? `parceiros/${editing.id}` : 'parceiros', editing.id ? 'PUT' : 'POST', form);
          setEditing(null);
        }} />
      )}
      {confirm && <Confirm {...confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}

export function Organizadores() {
  const { data, call, state } = useList('organizadores');
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [saved, setSaved] = useState(0);
  if (state) return state;
  return (
    <>
      <section className="org-card">
        <div className="org-head">
          <h2>Quem tem acesso</h2>
          <p>Todas as contas têm acesso completo ao painel.</p>
          <button type="button" className="btn btn--dark btn--sm" onClick={() => setAdding(true)}>Nova conta</button>
        </div>
        <ul className="org-list org-list--partners">
          {data.organizadores.map((o) => (
            <li key={o.id}>
              <div>
                <strong>{o.nome}{o.id === data.eu.id ? ' (tu)' : ''}</strong>
                <span>{o.email}</span>
              </div>
              {o.id !== data.eu.id && (
                <button type="button" className="link link--danger" onClick={() => setConfirm({
                  title: `Apagar a conta de ${o.nome}?`, text: 'Perde logo o acesso ao painel.', action: 'Apagar conta', danger: true,
                  onConfirm: async () => { await call(`organizadores/${o.id}`, 'DELETE'); setConfirm(null); },
                })}>Apagar</button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className="org-card org-card--narrow">
        <h2>Mudar a minha palavra-passe</h2>
        <SmallForm
          key={saved}
          action="Mudar palavra-passe"
          onSubmit={async (form) => {
            await api('admin/palavra-passe', { method: 'POST', data: form });
            setSaved((n) => n + 1);
          }}
          fields={[
            { name: 'atual', label: 'Palavra-passe atual', type: 'password', autoComplete: 'current-password' },
            { name: 'nova', label: 'Palavra-passe nova (mínimo 10 caracteres)', type: 'password', autoComplete: 'new-password' },
          ]}
        />
        {saved > 0 && <p role="status">Palavra-passe mudada. As outras sessões desta conta terminaram.</p>}
      </section>
      {adding && (
        <Dialog title="Nova conta" onClose={() => setAdding(false)}>
          <SmallForm
            action="Criar conta"
            onCancel={() => setAdding(false)}
            onSubmit={async (form) => { await call('organizadores', 'POST', form); setAdding(false); }}
            fields={[
              { name: 'nome', label: 'Nome', maxLength: 80, autoComplete: 'off' },
              { name: 'email', label: 'Email', type: 'email', maxLength: 120, autoComplete: 'off' },
              { name: 'password', label: 'Palavra-passe inicial (mínimo 10 caracteres)', type: 'password', autoComplete: 'new-password' },
            ]}
          />
        </Dialog>
      )}
      {confirm && <Confirm {...confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}

export function Login({ onLogin }) {
  const [first, setFirst] = useState(false);
  const account = [
    { name: 'email', label: 'Email', type: 'email', autoComplete: 'username' },
    { name: 'password', label: first ? 'Palavra-passe nova (mínimo 10 caracteres)' : 'Palavra-passe', type: 'password', autoComplete: first ? 'new-password' : 'current-password' },
  ];
  return (
    <main className="org-login">
      <div className="register__card">
        <img src="/assets/logo-color.svg" alt="InterLab" />
        <h1>{first ? 'Criar ou recuperar acesso' : 'Painel da organização'}</h1>
        {first && <p>Precisas da chave de acesso, que só a organização tem. Se já tens conta, usa o mesmo email para definir uma palavra-passe nova.</p>}
        <SmallForm
          key={String(first)}
          action={first ? 'Guardar e entrar' : 'Entrar'}
          onSubmit={async (form) => onLogin(await api(first ? 'admin/conta' : 'admin/login', { method: 'POST', data: form }))}
          fields={first ? [
            { name: 'chave', label: 'Chave de acesso', type: 'password', autoComplete: 'off' },
            { name: 'nome', label: 'Nome', autoComplete: 'name' },
            ...account,
          ] : account}
        />
        <button type="button" className="link" onClick={() => setFirst(!first)}>
          {first ? 'Já tenho conta' : 'Primeiro acesso ou palavra-passe esquecida'}
        </button>
      </div>
    </main>
  );
}
