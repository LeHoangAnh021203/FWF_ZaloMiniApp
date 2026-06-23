import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';

function getRootElement() {
  const existingRoot = document.getElementById('root');
  if (existingRoot) {
    return existingRoot;
  }

  const root = document.createElement('div');
  root.id = 'root';
  (document.body ?? document.documentElement).appendChild(root);
  return root;
}

ReactDOM.createRoot(getRootElement()).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>
);
