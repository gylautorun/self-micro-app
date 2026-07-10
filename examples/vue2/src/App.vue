<template>
  <div id="app-vue2">
    <header class='app-header'>
      <div class='app-brand'>
        <strong>Micro App Host</strong>
        <span>选择一个应用独立运行</span>
      </div>
      <nav class='app-nav' aria-label='应用切换'>
        <router-link to='/vue2/'>Vue 2</router-link>
        <router-link to='/react17/'>React 17</router-link>
      </nav>
    </header>
    <main class='app-content'>
      <router-view />
    </main>
  </div>
</template>

<script>

export default {
  name: 'App',
}
</script>

<style>
#app-vue2 {
  min-height: 100vh;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  color: #172033;
  background: #f4f6f8;
  box-sizing: border-box;
}

body {
  margin: 0;
  background: #f4f6f8;
}

.app-header {
  min-height: 64px;
  padding: 0 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  border-bottom: 1px solid #dfe3e8;
  background: #fff;
}

.app-brand {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.app-brand strong {
  font-size: 17px;
}

.app-brand span {
  color: #687386;
  font-size: 13px;
}

.app-nav {
  display: flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid #dfe3e8;
  border-radius: 6px;
  background: #f7f8fa;
}

.app-nav a {
  min-width: 84px;
  padding: 8px 14px;
  color: #526071;
  text-align: center;
  text-decoration: none;
  border-radius: 4px;
}

.app-nav a.router-link-active {
  color: #fff;
  background: #1967d2;
}

.app-content {
  width: min(1180px, calc(100% - 40px));
  margin: 24px auto;
}

@media (max-width: 640px) {
  .app-header {
    padding: 12px 16px;
    align-items: stretch;
    flex-direction: column;
    gap: 10px;
  }

  .app-brand span {
    display: none;
  }

  .app-nav a {
    flex: 1;
  }

  .app-content {
    width: calc(100% - 24px);
    margin: 12px auto;
  }
}
</style>
