<template>
  <section class="framework-app vue3-app">
    <span class="framework-badge">Vue 3</span>
    <h2>Vue {{ version }} 子应用</h2>
    <p>使用 Vue 3 Composition API 的独立示例。</p>
    <div class="metric">
      <span>主应用消息</span>
      <strong>{{ message }}</strong>
    </div>
    <div class="actions">
      <button @click="count += 1">计数 {{ count }}</button>
      <button @click="sendMessage" :disabled="!hasBaseApp">发送到主应用</button>
    </div>
  </section>
</template>

<script setup>
import { getCurrentInstance, onBeforeUnmount, onMounted, ref } from 'vue'

const version = getCurrentInstance().appContext.app.version
const count = ref(0)
const hasBaseApp = Boolean(window.microApp)
const message = ref(hasBaseApp ? '等待主应用数据' : '独立运行，未接入基座')
const listener = data => {
  message.value = data?.name || '收到空数据'
}

onMounted(() => window.microApp?.addDataListener(listener))
onBeforeUnmount(() => window.microApp?.removeDataListener(listener))

function sendMessage () {
  window.microApp?.dispatch({
    framework: 'vue',
    version,
    count: count.value,
  })
}
</script>

<style>
.framework-app {
  min-height: 420px;
  padding: 56px;
  box-sizing: border-box;
  color: #172033;
  background: #fff;
  font-family: Arial, sans-serif;
}

.framework-app h2 {
  margin: 14px 0 8px;
  font-size: 28px;
}

.framework-app p {
  color: #687386;
}

.framework-badge {
  display: inline-block;
  padding: 5px 9px;
  border-radius: 4px;
  color: #087f5b;
  background: #dff7ed;
  font-size: 12px;
  font-weight: 700;
}

.metric {
  max-width: 520px;
  margin: 28px 0;
  padding: 16px;
  display: flex;
  justify-content: space-between;
  gap: 20px;
  border: 1px solid #dfe3e8;
  border-radius: 6px;
  background: #f8fafc;
}

.metric span {
  color: #687386;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.actions button {
  min-height: 38px;
  padding: 0 16px;
  border: 1px solid #087f5b;
  border-radius: 4px;
  color: #fff;
  background: #087f5b;
  cursor: pointer;
}

.actions button:disabled {
  border-color: #b9c1cc;
  color: #687386;
  background: #e7eaee;
  cursor: not-allowed;
}

@media (max-width: 640px) {
  .framework-app {
    padding: 28px 20px;
  }

  .metric {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
