// Cria projetos de exemplo em "data-demo", sem tocar nos dados reais.
import { rmSync } from 'node:fs';
import { openDb } from './db.mjs';

rmSync('data-demo', { recursive: true, force: true });
const db = await openDb({ path: 'data-demo/votacao.db' });
const add = `INSERT INTO projetos (slug, nome, equipa, resumo, descricao, membros, imagens, publicado)
  VALUES (?, ?, ?, ?, ?, ?, '[]', 1)`;
for (let i = 1; i <= 5; i += 1) {
  await db.run(add, `exemplo-${i}`, `Projeto de exemplo ${i}`, `Exemplo ${i}`,
    'Resumo de exemplo: o problema que a equipa encontrou e a solução que propõe, numa frase.',
    'Texto de exemplo. Aqui a equipa explica o problema, quem é afetado e como o validou.\n\nDepois descreve a solução, o que já foi testado e o que falta para a pôr em prática.',
    JSON.stringify([1, 2, 3, 4].map((n) => ({ nome: `Membro ${n}`, curso: n % 2 ? 'Curso A' : 'Curso B' }))));
}
db.close();
console.log('Pronto. Corre: DATA_DIR=data-demo ADMIN_PASSWORD=demonstracao npm run dev');
