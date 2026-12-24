<script setup lang="ts">
import { onBeforeUnmount, useId, watch, type Component } from 'vue';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/vue-3';
import StarterKit from '@tiptap/starter-kit';
import { Bold, Heading2, Italic, List, ListOrdered, Quote, Redo2, Undo2 } from 'lucide-vue-next';
import { useMensagens } from '@/composables/useMensagens';

/**
 * LAC-09: o editor rico existe só no web. Emite HTML (v-model) e o documento
 * ProseMirror em JSON (`json`); a sanitização definitiva ocorre na API.
 */
const props = withDefaults(defineProps<{ rotulo?: string; erro?: string; desabilitado?: boolean }>(), {
  rotulo: undefined,
  erro: undefined,
  desabilitado: false,
});
const emit = defineEmits<{ json: [documento: JSONContent] }>();
const modelo = defineModel<string>({ required: true });
const t = useMensagens();
const id = useId();

const editor = useEditor({
  content: modelo.value,
  editable: !props.desabilitado,
  extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, code: false, codeBlock: false })],
  editorProps: {
    attributes: {
      class: 'prose-editor min-h-[160px] px-3 py-2 focus:outline-none',
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-labelledby': `${id}-rotulo`,
    },
  },
  onUpdate: ({ editor: instancia }) => {
    modelo.value = instancia.getHTML();
    emit('json', instancia.getJSON());
  },
});

watch(modelo, (valor) => {
  const instancia = editor.value;
  if (instancia && valor !== instancia.getHTML()) instancia.commands.setContent(valor, false);
});
watch(
  () => props.desabilitado,
  (valor) => editor.value?.setEditable(!valor),
);
onBeforeUnmount(() => editor.value?.destroy());

interface AcaoBarra {
  readonly chave: string;
  readonly rotulo: string;
  readonly icone: Component;
  readonly executar: () => void;
  readonly ativo: () => boolean;
}

const acoes: readonly AcaoBarra[] = [
  { chave: 'b', rotulo: t.editor.negrito, icone: Bold, executar: () => editor.value?.chain().focus().toggleBold().run(), ativo: () => editor.value?.isActive('bold') ?? false },
  { chave: 'i', rotulo: t.editor.italico, icone: Italic, executar: () => editor.value?.chain().focus().toggleItalic().run(), ativo: () => editor.value?.isActive('italic') ?? false },
  { chave: 'h', rotulo: t.editor.titulo, icone: Heading2, executar: () => editor.value?.chain().focus().toggleHeading({ level: 2 }).run(), ativo: () => editor.value?.isActive('heading', { level: 2 }) ?? false },
  { chave: 'ul', rotulo: t.editor.listaMarcadores, icone: List, executar: () => editor.value?.chain().focus().toggleBulletList().run(), ativo: () => editor.value?.isActive('bulletList') ?? false },
  { chave: 'ol', rotulo: t.editor.listaNumerada, icone: ListOrdered, executar: () => editor.value?.chain().focus().toggleOrderedList().run(), ativo: () => editor.value?.isActive('orderedList') ?? false },
  { chave: 'q', rotulo: t.editor.citacao, icone: Quote, executar: () => editor.value?.chain().focus().toggleBlockquote().run(), ativo: () => editor.value?.isActive('blockquote') ?? false },
  { chave: 'u', rotulo: t.editor.desfazer, icone: Undo2, executar: () => editor.value?.chain().focus().undo().run(), ativo: () => false },
  { chave: 'r', rotulo: t.editor.refazer, icone: Redo2, executar: () => editor.value?.chain().focus().redo().run(), ativo: () => false },
];
</script>

<template>
  <div>
    <span :id="`${id}-rotulo`" class="rotulo-campo">{{ rotulo ?? t.editor.rotulo }}</span>
    <div
      class="overflow-hidden rounded-lg border bg-superficie focus-within:ring-2 focus-within:ring-primaria/20"
      :class="erro ? 'border-perigo' : 'border-borda focus-within:border-primaria'"
    >
      <div role="toolbar" :aria-label="rotulo ?? t.editor.rotulo" class="flex flex-wrap gap-0.5 border-b border-borda bg-canvas px-1 py-1">
        <button
          v-for="acao in acoes"
          :key="acao.chave"
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-md text-texto-secundario hover:bg-superficie hover:text-texto disabled:opacity-50"
          :class="acao.ativo() ? 'bg-primaria-suave text-primaria' : ''"
          :aria-label="acao.rotulo"
          :aria-pressed="acao.ativo()"
          :disabled="desabilitado"
          @click="acao.executar"
        >
          <component :is="acao.icone" class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <EditorContent :editor="editor" />
    </div>
    <p v-if="erro" class="mt-1 text-sm text-perigo" role="alert">{{ erro }}</p>
  </div>
</template>
