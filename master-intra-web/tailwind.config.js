/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,ts}'],
  theme: {
    extend: {
      colors: {
        primaria: {
          DEFAULT: 'rgb(var(--cor-primaria) / <alpha-value>)',
          forte: 'rgb(var(--cor-primaria-forte) / <alpha-value>)',
          suave: 'rgb(var(--cor-primaria-suave) / <alpha-value>)',
        },
        destaque: {
          DEFAULT: 'rgb(var(--cor-destaque) / <alpha-value>)',
          suave: 'rgb(var(--cor-destaque-suave) / <alpha-value>)',
        },
        sucesso: { DEFAULT: 'rgb(var(--cor-sucesso) / <alpha-value>)', suave: 'rgb(var(--cor-sucesso-suave) / <alpha-value>)' },
        alerta: { DEFAULT: 'rgb(var(--cor-alerta) / <alpha-value>)', suave: 'rgb(var(--cor-alerta-suave) / <alpha-value>)' },
        perigo: { DEFAULT: 'rgb(var(--cor-perigo) / <alpha-value>)', suave: 'rgb(var(--cor-perigo-suave) / <alpha-value>)' },
        canvas: 'rgb(var(--cor-canvas) / <alpha-value>)',
        superficie: 'rgb(var(--cor-superficie) / <alpha-value>)',
        borda: 'rgb(var(--cor-borda) / <alpha-value>)',
        texto: {
          DEFAULT: 'rgb(var(--cor-texto) / <alpha-value>)',
          secundario: 'rgb(var(--cor-texto-secundario) / <alpha-value>)',
          apagado: 'rgb(var(--cor-texto-apagado) / <alpha-value>)',
        },
      },
      fontFamily: {
        titulo: ['var(--fonte-titulo)'],
        sans: ['var(--fonte-interface)'],
      },
      height: { cabecalho: 'var(--altura-cabecalho)' },
      width: { menu: 'var(--largura-menu)', 'menu-compacto': 'var(--largura-menu-compacto)' },
      spacing: {
        cabecalho: 'var(--altura-cabecalho)',
        menu: 'var(--largura-menu)',
        'menu-compacto': 'var(--largura-menu-compacto)',
      },
    },
  },
  plugins: [],
};
