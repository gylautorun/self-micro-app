import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

function App () {
  const hasBaseApp = Boolean(window.microApp)
  const [message, setMessage] = useState(hasBaseApp ? '等待主应用数据' : '独立运行，未接入基座')
  const [count, setCount] = useState(0)

  useEffect(() => {
    if (!window.microApp) return undefined
    const listener = data => setMessage(data?.name || '收到空数据')
    window.microApp.addDataListener(listener)
    return () => window.microApp.removeDataListener(listener)
  }, [])

  const sendMessage = () => {
    window.microApp?.dispatch({
      framework: 'react',
      version: React.version,
      count,
    })
  }

  return (
    <section className="framework-app react19-app">
      <span className="framework-badge">React 19</span>
      <h2>React {React.version} 子应用</h2>
      <p>使用 React 19 createRoot 的独立示例。</p>
      <div className="metric"><span>主应用消息</span><strong>{message}</strong></div>
      <div className="actions">
        <button onClick={() => setCount(value => value + 1)}>计数 {count}</button>
        <button onClick={sendMessage} disabled={!hasBaseApp}>发送到主应用</button>
      </div>
    </section>
  )
}

createRoot(document.getElementById('react19-root')).render(<App />)
