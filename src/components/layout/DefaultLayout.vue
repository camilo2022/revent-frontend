<script setup>
import AppSidebar from './AppSidebar.vue'
import AppHeader from './AppHeader.vue'
import AppFooter from './AppFooter.vue'
</script>

<template>
  <div>
    <AppSidebar />
    <div class="wrapper d-flex flex-column min-vh-100">
      <AppHeader />
      <div class="body flex-grow-1">
        <!-- Contenido a todo el ancho con los márgenes de Kanri (AppContent) -->
        <div class="px-2 px-sm-3 px-lg-5 mb-4">
          <RouterView />
        </div>
      </div>
      <AppFooter />
    </div>
  </div>
</template>
