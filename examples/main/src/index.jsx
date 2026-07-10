import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import SimpleMicroApp from '../../../src/index'
// import SimpleMicroApp from '../../../lib/index'
import './style.css'

const enableVConsole = process.env.NODE_ENV === 'development' ||
  new URLSearchParams(window.location.search).get('vconsole') === '1'

if (enableVConsole) {
  import(/* webpackChunkName: "vconsole" */ 'vconsole').then(({ default: VConsole }) => {
    new VConsole()
  })
}

const getAppUrl = port => `${window.location.protocol}//${window.location.hostname}:${port}/`

const apps = [
  {
    path: '/vue2/',
    name: 'vue2-app',
    label: 'Vue 2',
    url: getAppUrl(3006),
    theme: 'vue',
  },
  {
    path: '/react17/',
    name: 'react17-app',
    label: 'React 17',
    url: getAppUrl(3001),
    theme: 'react',
  },
  {
    path: '/react18/',
    name: 'react18-app',
    label: 'React 18',
    url: getAppUrl(3002),
    theme: 'react',
  },
  {
    path: '/react19/',
    name: 'react19-app',
    label: 'React 19',
    url: getAppUrl(3003),
    theme: 'react19',
  },
  {
    path: '/vue3/',
    name: 'vue3-app',
    label: 'Vue 3',
    url: getAppUrl(3004),
    theme: 'vue',
  },
]

function findAppByPath () {
  return apps.find(app => window.location.pathname.startsWith(app.path)) || apps[0]
}

function App () {
  const [activeName, setActiveName] = useState(() => findAppByPath().name)
  const [message, setMessage] = useState('等待子应用消息')
  const [verifyStatus, setVerifyStatus] = useState('')
  const [verifyMessage, setVerifyMessage] = useState('等待运行验证')
  const [verifyLogs, setVerifyLogs] = useState([])
  const microAppRef = useRef(null)
  const verifyIndexRef = useRef(0)
  const activeApp = useMemo(
    () => apps.find(app => app.name === activeName) || apps[0],
    [activeName]
  )

  useEffect(() => {
    const handlePopState = () => setActiveName(findAppByPath().name)
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    const microApp = microAppRef.current
    if (!microApp) return undefined
    const handleDataChange = event => {
      setMessage(`子应用回复：${JSON.stringify(event.detail.data || {})}`)
    }
    microApp.addEventListener('datachange', handleDataChange)
    return () => microApp.removeEventListener('datachange', handleDataChange)
  }, [activeApp.name])

  const navigate = (event, app) => {
    event.preventDefault()
    if (app.name === activeApp.name) return
    window.history.pushState({}, '', app.path)
    setMessage('等待子应用消息')
    setActiveName(app.name)
  }

  const sendData = () => {
    microAppRef.current?.setAttribute('data', {
      name: `来自 React ${React.version} 基座的数据 ${new Date().toLocaleTimeString()}`,
    })
  }

  const addVerifyLog = log => {
    setVerifyLogs(logs => [log, ...logs].slice(0, 20))
  }

  const loadBaseDynamicScript = (label, requestEnv) => {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script')
      const id = ++verifyIndexRef.current

      script.src = `/base-dynamic-check.js?id=${id}&env=${encodeURIComponent(requestEnv)}`
      script.dataset.requestEnv = requestEnv
      script.onload = () => {
        addVerifyLog(`${label}: 动态 JS 加载完成，请求环境=${requestEnv}`)
        script.remove()
        resolve(requestEnv)
      }
      script.onerror = () => {
        script.remove()
        reject(new Error('动态 JS 加载失败'))
      }

      document.head.appendChild(script)
    })
  }

  const runDyeVerify = useEscape => {
    const label = useEscape ? '基座逃逸场景' : '复现场景'
    const run = () => {
      const beforeResize = SimpleMicroApp.SandboxManager.activeAppName || 'base'
      addVerifyLog(`${label}: resize 前环境=${beforeResize}`)

      window.dispatchEvent(new Event('resize'))

      const beforeRequest = SimpleMicroApp.SandboxManager.activeAppName || 'base'
      addVerifyLog(`${label}: 动态 JS 请求发起前环境=${beforeRequest}`)

      return loadBaseDynamicScript(label, beforeRequest)
    }

    setVerifyStatus('')
    setVerifyMessage(`${label}运行中`)

    const promise = useEscape
      ? SimpleMicroApp.runWithoutSandboxContext(run)
      : run()

    promise
      .then(requestEnv => {
        if (requestEnv === 'base') {
          setVerifyStatus('pass')
          setVerifyMessage(`${label}通过：基座动态 JS 未被染色`)
        } else {
          setVerifyStatus('fail')
          setVerifyMessage(`${label}失败：基座动态 JS 被标记为 ${requestEnv}`)
        }
      })
      .catch(error => {
        setVerifyStatus('fail')
        setVerifyMessage(`${label}异常：${error.message}`)
      })
  }

  return (
    <>
      <header className="host-header">
        <div className="host-brand">
          <strong>Self Micro App</strong>
          <span>React {React.version} 基座 · {window.location.host}</span>
        </div>
        <nav className="host-nav" aria-label="子应用切换">
          {apps.map(app => (
            <a
              key={app.name}
              href={app.path}
              className={app.name === activeApp.name ? 'active' : ''}
              onClick={event => navigate(event, app)}
            >
              {app.label}
            </a>
          ))}
        </nav>
      </header>
      <main className="host-content">
        <section className="app-panel">
          <div className="panel-heading">
            <div>
              <span className={`app-tag ${activeApp.theme}`}>{activeApp.label}</span>
              <h1>{activeApp.label} 子应用</h1>
            </div>
            <div className="endpoint">
              <span>独立服务</span>
              <code>{activeApp.url}</code>
            </div>
          </div>
          <div className="panel-toolbar">
            <span>{message}</span>
            <button type="button" onClick={sendData}>发送测试数据</button>
          </div>
          <section className="verify-panel" aria-labelledby="verify-title">
            <div className="verify-heading">
              <strong id="verify-title">沙箱染色验证</strong>
              <span className={`verify-result ${verifyStatus}`}>{verifyMessage}</span>
            </div>
            <input
              type="text"
              className="verify-input"
              placeholder="点击后触发 resize + 基座动态 JS"
              onFocus={() => runDyeVerify(false)}
            />
            <div className="verify-actions">
              <button type="button" onClick={() => runDyeVerify(false)}>运行复现场景</button>
              <button type="button" onClick={() => runDyeVerify(true)}>运行基座逃逸场景</button>
              <button type="button" onClick={sendData}>验证通信</button>
            </div>
            {verifyLogs.length > 0 && (
              <ul className="verify-log">
                {verifyLogs.map((log, index) => <li key={`${index}-${log}`}>{log}</li>)}
              </ul>
            )}
          </section>
          <micro-app
            key={activeApp.name}
            ref={microAppRef}
            name={activeApp.name}
            url={activeApp.url}
            className="micro-app-view"
          />
        </section>
      </main>
    </>
  )
}

SimpleMicroApp.start()
if (window.location.pathname === '/') {
  window.history.replaceState({}, '', apps[0].path)
}
createRoot(document.getElementById('host-root')).render(<App />)
