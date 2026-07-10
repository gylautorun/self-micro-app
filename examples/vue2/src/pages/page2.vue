<template>
  <section class='vue-app-page'>
    <div class='page-heading'>
      <div>
        <span class='app-tag vue-tag'>Vue</span>
        <h1>Vue 2 应用</h1>
        <p>独立服务：<code>{{ windowLocation }}</code></p>
      </div>
      <span class='status'>运行中</span>
    </div>
    <div class='vue-stage'>
      <img alt='Vue logo' src='../assets/logo.png'>
      <HelloWorld :msg="'Vue 应用 @' + version" />
      <p class='text-color'>这是独立运行的 Vue2 子应用。</p>
    </div>
  </section>
</template>

<script>
import Vue from 'vue'
import HelloWorld from '../components/HelloWorld.vue'

export default {
  name: 'VueAppPage',
  components: {
    HelloWorld
  },
  data () {
    return {
      version: Vue.version,
      windowLocation: `${window.location.protocol}//${window.location.hostname}:3006/`
    }
  }
}
</script>

<style>
.vue-app-page {
  overflow: hidden;
  border: 1px solid #dfe3e8;
  border-radius: 6px;
  background: #fff;
}

.page-heading {
  padding: 20px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  border-bottom: 1px solid #e7eaee;
}

.page-heading h1 {
  display: inline;
  margin: 0 0 0 10px;
  font-size: 20px;
}

.page-heading p {
  margin: 8px 0 0;
  color: #687386;
  font-size: 13px;
}

.app-tag,
.status {
  display: inline-block;
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 700;
}

.vue-tag {
  color: #087f5b;
  background: #dff7ed;
}

.status {
  color: #177245;
  background: #e4f5eb;
}

.vue-stage {
  min-height: 480px;
  padding: 48px 24px;
  text-align: center;
  box-sizing: border-box;
}

.vue-stage > img {
  width: 96px;
  height: 96px;
}

.text-color {
  color: #087f5b;
}
</style>
