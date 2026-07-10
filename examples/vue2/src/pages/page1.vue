<template>
  <section class='react-app-page'>
    <div class='page-heading'>
      <div>
        <span class='app-tag react-tag'>React</span>
        <h1>React 17 子应用</h1>
        <p>子应用地址：<code>{{ reactAppUrl }}</code></p>
      </div>
      <span class='status'>{{ showapp ? '运行中' : '已隐藏' }}</span>
    </div>
    <div class='react-toolbar'>
      <strong>React 应用控制</strong>
      <button type='button' @click="toggleMicroApp" class='toggle-btn'>
        {{ showapp ? '隐藏应用' : '显示应用' }}
      </button>
    </div>
    <section class='verify-panel'>
      <div class='verify-title'>沙箱染色验证</div>
      <input
        class='verify-input'
        placeholder='点击后触发 resize + 基座动态 JS'
        @focus='runDyeVerify(false)'
      >
      <div class='verify-actions'>
        <button @click='runDyeVerify(false)'>运行复现场景</button>
        <button @click='runDyeVerify(true)'>运行基座逃逸场景</button>
        <button @click='sendBaseData'>验证通信</button>
      </div>
      <div class='verify-result' :class='{ error: verifyStatus === "fail", success: verifyStatus === "pass" }'>
        {{ verifyMessage }}
      </div>
      <ul class='verify-log'>
        <li v-for='(log, index) in verifyLogs' :key='index'>{{ log }}</li>
      </ul>
    </section>
    <micro-app
      name='react17-app'
      :url='reactAppUrl'
      v-if='showapp'
      id='micro-app-react17'
      :data='data'
      @datachange='handleDataChange'
    ></micro-app>
    <div v-else class='empty-state'>React 子应用当前已隐藏</div>
  </section>
</template>

<script>
import SimpleMicroApp from 'self-micro-app'

export default {
  name: 'page1',
  data () {
    return {
      showapp: true,
      reactAppUrl: `${window.location.protocol}//${window.location.hostname}:3001/`,
      data: {},
      verifyStatus: '',
      verifyMessage: '等待运行验证',
      verifyLogs: [],
      verifyIndex: 0,
    }
  },
  mounted () {
    setTimeout(() => {
      this.data = {
        name: '来自基座应用的数据'
      }
    }, 2000)
  },
  methods: {
    toggleMicroApp () {
      this.showapp = !this.showapp
    },
    handleDataChange (e) {
      console.log('接受数据：', e.detail.data)
      const data = e.detail.data || {}
      this.verifyLogs.unshift(`子应用消息：${JSON.stringify(data)}`)
    },
    sendBaseData () {
      this.data = {
        name: `基座通信验证 ${Date.now()}`
      }
      this.verifyLogs.unshift('已向子应用发送 data，等待子应用 data listener 回包')
    },
    runDyeVerify (useEscape) {
      const label = useEscape ? '基座逃逸场景' : '复现场景'
      const run = () => {
        const beforeResize = SimpleMicroApp.SandboxManager.activeAppName || 'base'
        this.verifyLogs.unshift(`${label}: resize 前环境=${beforeResize}`)

        window.dispatchEvent(new Event('resize'))

        const beforeRequest = SimpleMicroApp.SandboxManager.activeAppName || 'base'
        this.verifyLogs.unshift(`${label}: 动态 JS 请求发起前环境=${beforeRequest}`)

        return this.loadBaseDynamicScript(label, beforeRequest)
      }

      this.verifyStatus = ''
      this.verifyMessage = `${label}运行中`

      const promise = useEscape
        ? SimpleMicroApp.runWithoutSandboxContext(run)
        : run()

      promise
        .then((requestEnv) => {
          if (requestEnv === 'base') {
            this.verifyStatus = 'pass'
            this.verifyMessage = `${label}通过：基座动态 JS 未被染色`
          } else {
            this.verifyStatus = 'fail'
            this.verifyMessage = `${label}失败：基座动态 JS 被标记为 ${requestEnv}`
          }
        })
        .catch((error) => {
          this.verifyStatus = 'fail'
          this.verifyMessage = `${label}异常：${error.message}`
        })
    },
    loadBaseDynamicScript (label, requestEnv) {
      return new Promise((resolve, reject) => {
        const script = document.createElement('script')
        const id = ++this.verifyIndex

        script.src = `/base-dynamic-check.js?id=${id}&env=${encodeURIComponent(requestEnv)}`
        script.dataset.requestEnv = requestEnv
        script.onload = () => {
          this.verifyLogs.unshift(`${label}: 动态 JS 加载完成，请求环境=${requestEnv}`)
          script.remove()
          resolve(requestEnv)
        }
        script.onerror = () => {
          script.remove()
          reject(new Error('动态 JS 加载失败'))
        }

        document.head.appendChild(script)
      })
    },
  }
}
</script>

<style>
  .react-app-page {
    overflow: hidden;
    border: 1px solid #dfe3e8;
    border-radius: 6px;
    background: #fff;
  }

  .react-app-page .page-heading {
    padding: 20px 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    border-bottom: 1px solid #e7eaee;
  }

  .react-app-page .page-heading h1 {
    display: inline;
    margin: 0 0 0 10px;
    font-size: 20px;
  }

  .react-app-page .page-heading p {
    margin: 8px 0 0;
    color: #687386;
    font-size: 13px;
  }

  .react-app-page .app-tag,
  .react-app-page .status {
    display: inline-block;
    padding: 3px 8px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 700;
  }

  .react-tag {
    color: #075985;
    background: #dff3fb;
  }

  .react-app-page .status {
    color: #177245;
    background: #e4f5eb;
  }

  .react-toolbar {
    padding: 14px 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid #e7eaee;
    background: #fafbfc;
  }

  #micro-app-react17 {
    display: block;
    min-height: 520px;
    margin: 0;
    background: #fff;
  }

  .toggle-btn {
    min-width: 96px;
    height: 34px;
    padding: 0 14px;
    border: 1px solid #b9c1cc;
    border-radius: 4px;
    color: #263445;
    background: #fff;
    cursor: pointer;
    user-select: none;
  }

  .empty-state {
    min-height: 360px;
    display: grid;
    place-items: center;
    color: #687386;
    background: #f7f8fa;
  }

  .verify-panel {
    width: auto;
    margin: 16px auto;
    padding: 16px;
    border: 1px solid #d6d6d6;
    border-radius: 6px;
    background: #fff;
    text-align: left;
    box-sizing: border-box;
  }

  @media (max-width: 640px) {
    .react-app-page .page-heading,
    .react-toolbar {
      padding: 16px;
    }

    .react-app-page .page-heading p code {
      overflow-wrap: anywhere;
    }

    .verify-panel {
      margin: 12px;
    }
  }

  .verify-title {
    margin-bottom: 10px;
    font-weight: 700;
  }

  .verify-input {
    width: 100%;
    height: 36px;
    padding: 0 10px;
    border: 1px solid #ccc;
    border-radius: 4px;
    box-sizing: border-box;
  }

  .verify-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 12px 0;
  }

  .verify-actions button {
    height: 32px;
    padding: 0 12px;
    border: 1px solid #bbb;
    border-radius: 4px;
    background: #f7f7f7;
    cursor: pointer;
  }

  .verify-result {
    min-height: 22px;
    color: #555;
  }

  .verify-result.success {
    color: #177245;
  }

  .verify-result.error {
    color: #b3261e;
  }

  .verify-log {
    max-height: 180px;
    margin: 10px 0 0;
    padding-left: 18px;
    overflow: auto;
    color: #333;
    font-size: 13px;
    line-height: 1.6;
  }

</style>
