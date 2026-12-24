<script setup lang="ts">
import { RouterView } from 'vue-router';
import ToastContainer from '@/componentes/base/ToastContainer.vue';
</script>

<template>
  <div class="min-h-screen bg-canvas font-sans text-texto antialiased">
    <RouterView />
    <ToastContainer />
  </div>
</template>
