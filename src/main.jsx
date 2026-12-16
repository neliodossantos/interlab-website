import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

const Votacao = lazy(() => import('./votacao/Votacao.jsx'));
const Organizacao = lazy(() => import('./votacao/Organizacao.jsx'));

const path = window.location.pathname.replace(/\/+$/, '');
const project = /^\/projetos\/([a-z0-9-]+)$/.exec(path)?.[1];

let page = <App />;
if (path === '/organizacao') page = <Organizacao />;
else if (path.startsWith('/projetos')) page = <Votacao slug={project} />;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Suspense fallback={null}>{page}</Suspense>
  </React.StrictMode>
);
