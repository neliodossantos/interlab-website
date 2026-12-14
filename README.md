# InterLab — website

Site React (Vite) para o hackathon multidisciplinar InterLab, da Coordenação da Faculdade de Engenharia da AEUCAN.

## Correr

```bash
npm install
npm run dev      # ambiente local
npm run build    # versão de produção em dist/
```

## Estrutura

- `src/App.jsx` — todas as secções e o formulário de inscrição.
- `src/styles.css` — identidade visual e layout responsivo.
- `public/assets/` — logótipos oficiais, render 3D e fotografia.

## Conteúdo

Os textos, calendário, prémios e critérios vêm da apresentação da marca e da apresentação de parceiros em `../media/InterLab`. O conteúdo está centralizado no topo de `src/App.jsx` (listas `PHASES`, `CRITERIA`, `ROLES`, etc.).

## Notas

- A tipografia Azo Sans não está disponível como webfont pública; o site usa Sora + Inter, com o mesmo caráter geométrico.
- O formulário valida os campos no navegador e guarda os dados em `localStorage`. Não envia nada para um servidor: liga `onSubmit` em `Register` a um serviço de submissão antes de publicar.
- Os nomes de jurados, mentores, formadores e parceiros não constam do material fornecido, por isso aparecem como "a anunciar".
# inter-lab-website
