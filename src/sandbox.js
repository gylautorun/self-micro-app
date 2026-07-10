import { EventCenterForMicroApp } from './data'
import { createMicroDocument } from './dom'
import scopedCSS from './scoped-css'

// 记录addEventListener、removeEventListener原生方法
const rawWindowAddEventListener = window.addEventListener
const rawWindowRemoveEventListener = window.removeEventListener
const rawSetTimeout = window.setTimeout
const rawSetInterval = window.setInterval
const rawClearTimeout = window.clearTimeout
const rawClearInterval = window.clearInterval
const rawRequestAnimationFrame = window.requestAnimationFrame
const rawCancelAnimationFrame = window.cancelAnimationFrame
const rawQueueMicrotask = window.queueMicrotask

function isWebpackRuntimeKey (key) {
  return typeof key === 'string' && (
    key.startsWith('webpackJsonp') || key.startsWith('webpackHotUpdate')
  )
}

export const SandboxManager = {
  activeSandbox: null,
  activeAppName: '',
  sandboxStack: [],
}

function syncActiveSandbox () {
  const stack = SandboxManager.sandboxStack
  const top = stack[stack.length - 1]

  SandboxManager.activeSandbox = top || null
  SandboxManager.activeAppName = top?.appName || ''
}

function pushSandboxContext (sandbox) {
  SandboxManager.sandboxStack.push(sandbox)
  syncActiveSandbox()
}

function popSandboxContext (sandbox) {
  const stack = SandboxManager.sandboxStack

  if (stack[stack.length - 1] === sandbox) {
    stack.pop()
  } else {
    const index = stack.lastIndexOf(sandbox)
    if (index > -1) stack.splice(index, 1)
  }

  syncActiveSandbox()
}

export function runInSandboxContext (sandbox, fn, ctx, args = []) {
  pushSandboxContext(sandbox)
  try {
    return fn.apply(ctx, args)
  } finally {
    popSandboxContext(sandbox)
  }
}

export function runWithoutSandboxContext (fn, ctx, args = []) {
  const stack = SandboxManager.sandboxStack
  const prevStack = stack.slice()

  stack.length = 0
  syncActiveSandbox()

  try {
    return fn.apply(ctx, args)
  } finally {
    stack.splice(0, stack.length, ...prevStack)
    syncActiveSandbox()
  }
}

function createWrappedCallback (sandbox, fn) {
  return function (...args) {
    return runInSandboxContext(sandbox, fn, this, args)
  }
}

function createWrappedEventListener (sandbox, listener) {
  if (typeof listener === 'function') {
    return createWrappedCallback(sandbox, listener)
  }

  if (listener && typeof listener.handleEvent === 'function') {
    return {
      handleEvent (event) {
        return runInSandboxContext(sandbox, listener.handleEvent, listener, [event])
      },
    }
  }

  return listener
}

function getCapture (options) {
  return typeof options === 'boolean' ? options : Boolean(options?.capture)
}

function getListenerMapKey (type, options) {
  return `${type}_${getCapture(options)}`
}

/**
 * 重写全局事件的监听和解绑
 * @param microWindow 原型对象
 * @param sandbox 沙箱实例，用于闭包绑定
 */
function effect (microWindow, sandbox) {
  // 使用Map记录全局事件
  const eventListenerMap = new Map()
  const originalToWrappedMap = new Map()
  const timeoutIds = new Set()
  const intervalIds = new Set()
  const rafIds = new Set()

  // 重写addEventListener
  microWindow.addEventListener = function (type, listener, options) {
    if (!listener) return rawWindowAddEventListener.call(window, type, listener, options)

    let listenerList = eventListenerMap.get(type)
    if (!listenerList) {
      // 当前事件第一次监听，则初始化数据
      listenerList = { wrappeds: new Map() }
      eventListenerMap.set(type, listenerList)
    }

    // 创建包装后的回调，通过闭包绑定沙箱实例
    const listenerMapKey = getListenerMapKey(type, options)
    let listenerMap = originalToWrappedMap.get(listenerMapKey)
    if (!listenerMap) {
      listenerMap = new Map()
      originalToWrappedMap.set(listenerMapKey, listenerMap)
    }

    let wrappedListener = listenerMap.get(listener)

    if (!wrappedListener) {
      wrappedListener = createWrappedEventListener(sandbox, listener)
      listenerMap.set(listener, wrappedListener)
      listenerList.wrappeds.set(wrappedListener, options)
    }

    if (wrappedListener === listener) {
      return rawWindowAddEventListener.call(window, type, listener, options)
    }

    // 执行原生监听函数
    return rawWindowAddEventListener.call(window, type, wrappedListener, options)
  }

  // 重写removeEventListener
  microWindow.removeEventListener = function (type, listener, options) {
    const listenerList = eventListenerMap.get(type)
    if (listenerList?.wrappeds?.size) {
      const listenerMapKey = getListenerMapKey(type, options)
      const listenerMap = originalToWrappedMap.get(listenerMapKey)
      const wrappedListener = listenerMap?.get(listener)
      if (wrappedListener) {
        rawWindowRemoveEventListener.call(window, type, wrappedListener, options)
        listenerList.wrappeds.delete(wrappedListener)
        listenerMap.delete(listener)
        if (!listenerMap.size) originalToWrappedMap.delete(listenerMapKey)
      }
    }
    // 执行原生解绑函数
    return rawWindowRemoveEventListener.call(window, type, listener, options)
  }

  microWindow.setTimeout = function (fn, delay, ...args) {
    const timeoutId = rawSetTimeout.call(window, () => {
      timeoutIds.delete(timeoutId)
      if (typeof fn === 'function') {
        return runInSandboxContext(sandbox, fn, window, args)
      }
    }, delay)

    timeoutIds.add(timeoutId)
    return timeoutId
  }

  microWindow.clearTimeout = function (timeoutId) {
    timeoutIds.delete(timeoutId)
    return rawClearTimeout.call(window, timeoutId)
  }

  microWindow.setInterval = function (fn, delay, ...args) {
    const intervalId = rawSetInterval.call(window, () => {
      if (typeof fn === 'function') {
        return runInSandboxContext(sandbox, fn, window, args)
      }
    }, delay)

    intervalIds.add(intervalId)
    return intervalId
  }

  microWindow.clearInterval = function (intervalId) {
    intervalIds.delete(intervalId)
    return rawClearInterval.call(window, intervalId)
  }

  microWindow.requestAnimationFrame = function (fn) {
    const rafId = rawRequestAnimationFrame.call(window, (time) => {
      rafIds.delete(rafId)
      if (typeof fn === 'function') {
        return runInSandboxContext(sandbox, fn, window, [time])
      }
    })

    rafIds.add(rafId)
    return rafId
  }

  microWindow.cancelAnimationFrame = function (rafId) {
    rafIds.delete(rafId)
    return rawCancelAnimationFrame.call(window, rafId)
  }

  if (rawQueueMicrotask) {
    microWindow.queueMicrotask = function (fn) {
      return rawQueueMicrotask.call(window, () => {
        if (typeof fn === 'function') {
          return runInSandboxContext(sandbox, fn, window)
        }
      })
    }
  }

  // 清空残余事件
  return () => {
    console.log('需要卸载的全局事件', eventListenerMap)
    // 清空window绑定事件
    if (eventListenerMap.size) {
      // 将残余的没有解绑的函数依次解绑
      eventListenerMap.forEach((listenerList, type) => {
        if (listenerList.wrappeds.size) {
          for (const [wrappedListener, options] of listenerList.wrappeds) {
            rawWindowRemoveEventListener.call(window, type, wrappedListener, options)
          }
        }
      })
      eventListenerMap.clear()
      originalToWrappedMap.clear()
    }

    timeoutIds.forEach((timeoutId) => rawClearTimeout.call(window, timeoutId))
    intervalIds.forEach((intervalId) => rawClearInterval.call(window, intervalId))
    rafIds.forEach((rafId) => rawCancelAnimationFrame.call(window, rafId))
    timeoutIds.clear()
    intervalIds.clear()
    rafIds.clear()
  }
}

export default class SandBox {
  active = false // 沙箱是否在运行
  microWindow = {} // 代理的对象
  injectedKeys = new Set() // 新添加的属性，在卸载时清空
  escapedGlobalKeys = new Set() // 动态chunk必须访问的webpack运行时全局变量
  appName = '' // 微应用名称，用于标识环境

  constructor (appName) {
    this.appName = appName
    // 让style-loader创建的样式进入微应用的样式隔离流程
    this.microWindow.document = createMicroDocument((styleElement) => {
      scopedCSS(styleElement, appName)
    })
    // 创建数据通信对象
    this.microWindow.microApp = new EventCenterForMicroApp(appName)
    // 卸载钩子，传入沙箱实例用于闭包绑定
    this.releaseEffect = effect(this.microWindow, this)

    this.proxyWindow = new Proxy(this.microWindow, {
      // 取值
      get: (target, key) => {
        // 优先从代理对象上取值
        if (Reflect.has(target, key)) {
          return Reflect.get(target, key)
        }

        // 否则兜底到window对象上取值
        const rawValue = Reflect.get(window, key)

        // 如果兜底的值为函数，则需要绑定window对象，如：console、alert等
        if (typeof rawValue === 'function') {
          const valueStr = rawValue.toString()
          // 排除构造函数
          if (!/^function\s+[A-Z]/.test(valueStr) && !/^class\s+/.test(valueStr)) {
            return rawValue.bind(window)
          }
        }

        // 其它情况直接返回
        return rawValue
      },
      // 设置变量
      set: (target, key, value) => {
        // 沙箱只有在运行时可以设置变量
        if (this.active) {
          Reflect.set(target, key, value)

          // 记录添加的变量，用于后续清空操作
          this.injectedKeys.add(key)

          // 异步chunk由浏览器在真实window执行，需要共享唯一的webpack回调注册表
          if (isWebpackRuntimeKey(key)) {
            Reflect.set(window, key, value)
            this.escapedGlobalKeys.add(key)
          }
        }

        return true
      },
      deleteProperty: (target, key) => {
        // 当前key存在于代理对象上时才满足删除条件
        if (target.hasOwnProperty(key)) {
          if (this.escapedGlobalKeys.has(key)) {
            Reflect.deleteProperty(window, key)
            this.escapedGlobalKeys.delete(key)
          }
          return Reflect.deleteProperty(target, key)
        }
        return true
      },
    })

    // webpack运行时可能通过globalThis获取document，避免绕过微应用代理。
    this.microWindow.globalThis = this.proxyWindow
  }

  run (fn, ctx, args) {
    return runInSandboxContext(this, fn, ctx, args)
  }

  // 激活沙箱环境（轻量级，栈式管理支持重入）
  activate () {
    pushSandboxContext(this)
  }

  // 失活沙箱环境（轻量级，栈式管理支持重入）
  deactivate () {
    popSandboxContext(this)
  }

  // 启动
  start () {
    if (!this.active) {
      this.active = true
    }
  }

  // 停止
  stop () {
    if (this.active) {
      this.active = false

      // 清理动态chunk注册到真实window的webpack运行时变量
      this.escapedGlobalKeys.forEach((key) => {
        Reflect.deleteProperty(window, key)
      })
      this.escapedGlobalKeys.clear()

      // 清空变量
      this.injectedKeys.forEach((key) => {
        Reflect.deleteProperty(this.microWindow, key)
      })
      this.injectedKeys.clear()

      // 卸载全局事件
      this.releaseEffect()

      // 清空所有绑定函数
      this.microWindow.microApp.clearDataListener()
    }
  }

  // 生成绑定js作用域后的代码
  bindScope (code) {
    return `with(window){;${code}\n}`
  }

  // 执行子应用js
  execScript (code) {
    const executor = new Function('window', 'self', this.bindScope(code))
    return this.run(() => {
      return executor.call(this.proxyWindow, this.proxyWindow, this.proxyWindow)
    })
  }
}
