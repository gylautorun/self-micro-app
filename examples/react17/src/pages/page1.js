import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import logo from '../logo.svg';
import './page1.css';

function App() {
  const [size, setSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  })
  const [baseData, setBaseData] = useState('')

  useEffect(() => {
    const handleResize = () => {
      const nextSize = {
        width: window.innerWidth,
        height: window.innerHeight,
      }

      setSize(nextSize)

      if (window.microApp) {
        window.microApp.dispatch({
          type: 'resize-hook',
          size: nextSize,
          time: Date.now(),
        })
      }
    }

    window.addEventListener('resize', handleResize)
    handleResize()

    return () => {
      window.removeEventListener('resize', handleResize)
    }
  }, [])

  useEffect(() => {
    if (!window.microApp) return

    const handleBaseData = (data) => {
      setBaseData(data?.name || '')
      window.microApp.dispatch({
        type: 'base-data-received',
        data,
        time: Date.now(),
      })
    }

    window.microApp.addDataListener(handleBaseData)

    return () => {
      window.microApp.removeDataListener(handleBaseData)
    }
  }, [])

  return (
    <div className="App">
      <header className="App-header">
        <img src={logo} className="App-logo" alt="logo" />
        <p clstag="pageclick|keycount|home2013|08a">
          微应用 React@{React.version}
        </p>
        <p>
          resize hook: {size.width} x {size.height}
        </p>
        <p>
          基座数据: {baseData || '等待通信'}
        </p>
        <a
          className="App-link"
          href="https://reactjs.org"
          target="_blank"
          rel="noopener noreferrer"
        >
          Learn React
        </a>
        <Link to='/page2'>跳转page2</Link>
        <div className='text-color'>我是子应用的文字</div>
      </header>
    </div>
  );
}

export default App;
