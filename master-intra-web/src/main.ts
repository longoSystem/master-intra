import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { roteador } from './roteador';
import { registrarEventosSessao } from './servicos/clienteHttp';
import { useAuthStore } from './stores/auth';
import { useEmpresaStore } from './stores/empresa';
import './assets/main.css';

const app = createApp(App).use(createPinia());

const auth = useAuthStore();
registrarEventosSessao({
  aoRenovar: (token) => auth.aplicarToken(token),
  aoExpirar: () => {
    auth.limparSessao();
    void roteador.replace({ name: 'login', query: { expirada: '1' } });
  },
});

// Tema da empresa (RNF-USA-06) aplicado antes da primeira tela quando o código já é conhecido.
const empresa = useEmpresaStore();
if (empresa.codigo) void empresa.carregar(empresa.codigo).catch(() => undefined);

app.use(roteador).mount('#app');
