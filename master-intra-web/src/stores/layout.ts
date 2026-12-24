import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { ContadoresInicioDto, GrupoMenuInicioDto } from '@master-intra/contratos';
import { buscarContadores, buscarMenu } from '@/servicos/inicio';

const CHAVE_MENU_COMPACTO = 'mi_menu_compacto';

/** Menu lateral (RF-INI-01..03) e contadores do cabeçalho (RF-INI-04, RN-INI-02). */
export const useLayoutStore = defineStore('layout', () => {
  const menu = ref<GrupoMenuInicioDto[]>([]);
  const menuCarregado = ref(false);
  const menuErro = ref(false);
  const compacto = ref(localStorage.getItem(CHAVE_MENU_COMPACTO) === '1');
  const drawerAberto = ref(false);
  const contadores = ref<ContadoresInicioDto>({ avisos: 0, agenda: 0, notificacoes: 0 });

  async function carregarMenu(): Promise<void> {
    menuErro.value = false;
    try {
      menu.value = await buscarMenu();
    } catch {
      menuErro.value = true;
    } finally {
      menuCarregado.value = true;
    }
  }

  async function atualizarContadores(): Promise<void> {
    try {
      contadores.value = await buscarContadores();
    } catch {
      // Mantém os últimos valores; o cabeçalho não bloqueia a navegação.
    }
  }

  function alternarCompacto(): void {
    compacto.value = !compacto.value;
    localStorage.setItem(CHAVE_MENU_COMPACTO, compacto.value ? '1' : '0');
  }

  function limpar(): void {
    menu.value = [];
    menuCarregado.value = false;
    contadores.value = { avisos: 0, agenda: 0, notificacoes: 0 };
  }

  return { menu, menuCarregado, menuErro, compacto, drawerAberto, contadores, carregarMenu, atualizarContadores, alternarCompacto, limpar };
});
