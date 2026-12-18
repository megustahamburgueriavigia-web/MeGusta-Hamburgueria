import {StrictMode, Component, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

class Recovery extends Component<{children:ReactNode}> {
  declare readonly props: {children:ReactNode};
  state = {failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main role="alert" className="m-auto max-w-md p-6 text-center">
      <h1 className="text-xl font-bold">Não foi possível carregar esta tela</h1>
      <p className="my-4">Confira sua conexão. Se estava enviando um pedido, confirme com o balcão antes de repetir.</p>
      <button className="rounded-xl bg-amber-400 px-4 py-3 font-bold text-black"
        onClick={()=>location.reload()}>Recarregar</button>
    </main>;
  }
}

if (['/cardapio/', '/painel/'].includes(location.pathname)) createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Recovery><App /></Recovery>
  </StrictMode>,
);
