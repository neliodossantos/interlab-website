# InterLab — website

Site React (Vite) para o hackathon multidisciplinar InterLab, da Coordenação da Faculdade de Engenharia da AEUCAN.

## Correr

```bash
npm install
npm run dev      # ambiente local
npm run build    # versão de produção em dist/
```

## Estrutura

- `src/App.jsx` — todas as secções da página inicial e o formulário de inscrição.
- `src/votacao/` — páginas da votação e painel da organização.
- `server/` — API, base de dados e testes: `app.mjs` (rotas e votação), `contas.mjs` (acesso ao painel), `registos.mjs` (inscrições e parceiros), `db.mjs` (tabelas).
- `src/styles.css` — identidade visual e layout responsivo.
- `public/assets/` — logótipos oficiais, render 3D e fotografia.

## Votação (People's Choice)

| Página | Para quê |
| --- | --- |
| `/projetos` | Lista de projetos, estado da votação e vencedor |
| `/projetos/<nome>` | Descrição, imagens, equipa e botão de voto |
| `/organizacao` | Painel protegido: projetos e votação, inscrições, parceiros e organizadores |

Precisa de Node 22.13 ou superior. Não usa pacotes adicionais: a API está em `server/`. No computador, os dados ficam em SQLite, na pasta `data/`; no Vercel, numa base de dados Turso.

### Pôr a funcionar

1. Copia `.env.example` para `.env` e define `ADMIN_PASSWORD`.
2. Em desenvolvimento, corre `npm run dev`. A API corre junto com o site.
3. Em produção, corre `npm run build` e depois `npm start`.

Para experimentar com projetos fictícios, sem tocar nos dados reais:

```bash
npm run demo
DATA_DIR=data-demo ADMIN_PASSWORD=demonstracao npm run dev
```

`npm test` corre os testes do servidor.

### Acesso ao painel

Cada organizador tem a sua conta. Para criar a primeira, abre `/organizacao`, escolhe "Primeiro acesso ou palavra-passe esquecida" e usa o valor de `ADMIN_PASSWORD` como chave do servidor. As outras contas criam-se no separador Organizadores. A mesma chave serve para recuperar o acesso, por isso não a partilhes.

### No dia da final

1. Cria e publica os projetos em `/organizacao`.
2. Escolhe quem pode votar (ver abaixo) antes de abrir. Depois de abrir, o modo e a lista de projetos ficam fixos.
3. Abre a votação, fecha-a e divulga o vencedor. Em caso de empate, o painel pede uma escolha.

As contagens só são visíveis no painel até à divulgação.

- **Qualquer pessoa:** um voto por navegador. Quem limpar os cookies consegue votar outra vez. Aceita até 300 votos por hora a partir da mesma rede.
- **Quem tem código:** cada código vale um voto. Gera os códigos no painel, descarrega o CSV e entrega um por pessoa.

### Alojamento

#### Vercel

O `vercel.json` liga as páginas e a API (`api/index.mjs`). No Vercel o disco não guarda nada, por isso os dados e as imagens ficam numa base de dados Turso. Enquanto ela não estiver ligada, `/projetos` mostra "em breve" e o painel avisa que falta configurar.

1. No projeto do Vercel, abre **Storage**, cria uma base de dados **Turso** e liga-a ao projeto, só no ambiente Production. A função corre em `iad1` (Virgínia), junto da base de dados em `us-east-1`. Se mudares a região de uma, muda a da outra no `vercel.json`.
2. Em **Settings → Environment Variables**, confirma que existem `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`, e acrescenta `ADMIN_PASSWORD` (mínimo 10 caracteres).
3. Faz **Redeploy**. As tabelas são criadas sozinhas no primeiro pedido.

#### Servidor próprio

Também corre num servidor Node com disco permanente, com `npm run build` e `npm start`. Faz cópias de segurança da pasta `data/`.

## Conteúdo

Os textos, calendário, prémios e critérios vêm da apresentação da marca e da apresentação de parceiros em `../media/InterLab`. O conteúdo está centralizado no topo de `src/App.jsx` (listas `PHASES`, `CRITERIA`, `ROLES`, etc.).

## Notas

- A tipografia Azo Sans não está disponível como webfont pública; o site usa Sora + Inter, com o mesmo caráter geométrico. Os ficheiros estão em `public/fonts/`, sem depender do Google Fonts.
- As inscrições e os pedidos de parceria ficam na base de dados e só se veem no painel. Contêm dados pessoais: apaga-os quando deixarem de ser precisos.
- Os nomes de jurados, mentores e formadores não constam do material fornecido, por isso aparecem como "a anunciar".
- Os parceiros gerem-se no painel. A zona só aparece no site quando houver pelo menos um publicado.
# inter-lab-website
