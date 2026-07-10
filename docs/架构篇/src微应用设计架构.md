# 微应用设计架构

本文以当前 `src` 目录的实现为准，说明微应用从注册、加载、解析、挂载到卸载的完整流程，并说明沙箱、样式隔离和数据通信如何参与这条主流程。

## 一、设计目标

这个项目是一个用于学习微前端原理的简化实现，核心目标是：

- 基座通过 `<micro-app>` 自定义元素加载微应用。
- 微应用以远程 HTML 地址作为入口。
- 微应用的 HTML、CSS、JS 被加载到基座页面中执行，而不是创建 iframe。
- 微应用 JS 在代理的 `window` 环境中执行。
- 微应用样式增加 `micro-app[name=xxx]` 前缀，限制样式影响范围。
- 基座和微应用之间提供单向、明确的数据通信通道。

整体设计可以概括为：

```text
CustomElement + HTML Entry + JS Sandbox + CSS Scope + Event Center
```

## 二、模块职责

| 模块                  | 主要职责                                                  | 关键对象或方法                                                         |
| --------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------- |
| `src/index.js`      | 对外入口、注册自定义元素、拦截基座向子应用传递的对象数据  | `SimpleMicroApp.start()`、`setAttribute()`                         |
| `src/element.js`    | 定义`<micro-app>`，连接 DOM 生命周期和应用实例          | `connectedCallback()`、`disconnectedCallback()`                    |
| `src/app.js`        | 管理单个微应用实例和应用生命周期                          | `CreateApp`、`mount()`、`unmount()`                              |
| `src/source.js`     | 请求 HTML，提取和缓存 CSS、JS，处理静态资源               | `loadHtml()`、`extractSourceDom()`                                 |
| `src/dom.js`        | 给微应用提供`document` 代理，捕获动态创建的 `<style>` | `createMicroDocument()`                                              |
| `src/sandbox.js`    | 创建微应用`window` 代理，隔离全局变量并包装异步回调     | `SandBox`、`execScript()`                                          |
| `src/scoped-css.js` | 为 CSS 选择器添加微应用前缀                               | `scopedCSS()`                                                        |
| `src/data.js`       | 基座和微应用之间的发布订阅及事件通信                      | `EventCenter`、`EventCenterForBaseApp`、`EventCenterForMicroApp` |
| `src/utils.js`      | 请求远程资源                                              | `fetchSource()`                                                      |

### 模块依赖关系

```mermaid
flowchart TD
    Index["src/index.js<br/>公共入口"]
    Element["src/element.js<br/>Custom Element"]
    App["src/app.js<br/>CreateApp"]
    Source["src/source.js<br/>HTML 资源解析"]
    Dom["src/dom.js<br/>document 代理"]
    Sandbox["src/sandbox.js<br/>JS 沙箱"]
    Scoped["src/scoped-css.js<br/>样式隔离"]
    Data["src/data.js<br/>数据通信"]
    Utils["src/utils.js<br/>fetchSource"]

    Index --> Element
    Index --> Data
    Element --> App
    App --> Source
    App --> Sandbox
    Source --> Utils
    Source --> Scoped
    Sandbox --> Dom
    Sandbox --> Scoped
    Sandbox --> Data
    Data --> App
```

## 三、应用入口

基座先引入 `src/index.js`，调用：

```js
SimpleMicroApp.start()
```

`start()` 会调用 `defineElement()`，注册名为 `micro-app` 的自定义元素。注册完成后，基座可以像使用普通 HTML 元素一样使用微应用：

```jsx
<micro-app
  name="vue3-app"
  url="http://localhost:3004/"
/>
```

这里的 `name` 有两个作用：

1. 作为应用实例和通信事件的唯一标识。
2. 作为 CSS 隔离前缀的一部分，例如 `micro-app[name=vue3-app]`。

### 核心入口代码

入口负责注册自定义元素，元素生命周期负责创建和销毁 `CreateApp`：

```js
// src/app.js
export const appInstanceMap = new Map()
```

```js
// src/index.js
const SimpleMicroApp = {
  start () {
    defineElement()
  },
  SandboxManager,
  runWithoutSandboxContext,
}
```

```js
// src/element.js
connectedCallback () {
  const app = new CreateApp({
    name: this.name,
    url: this.url,
    container: this,
  })

  appInstanceMap.set(this.name, app)
}

export function defineElement () {
  if (!window.customElements.get('micro-app')) {
    window.customElements.define('micro-app', MyElement)
  }
}
```

## 四、加载和挂载流程

### 4.1 生命周期流程

```mermaid
sequenceDiagram
    participant Base as 基座应用
    participant CE as micro-app 自定义元素
    participant App as CreateApp
    participant Source as source.js
    participant Server as 微应用服务
    participant Sandbox as sandbox.js
    participant Child as 微应用 JS

    Base->>CE: 插入 <micro-app name url>
    CE->>App: connectedCallback() 创建实例
    App->>Sandbox: new Sandbox(name)
    App->>Source: loadHtml(app)
    Source->>Server: fetch(url)
    Server-->>Source: 返回 HTML
    Source->>Source: 替换 head/body 标签
    Source->>Source: 提取 link、style、script
    Source->>Server: 请求远程 CSS
    Source->>Server: 请求远程 JS
    Source->>App: 两类资源都完成后触发 mount()
    App->>CE: 克隆并插入微应用 DOM
    App->>Sandbox: start()
    App->>Sandbox: execScript(code)
    Sandbox->>Child: 在代理 window 中执行
    Child-->>CE: 创建组件并渲染
    App-->>CE: status = mounted
```

### 4.2 `CreateApp` 的状态

`src/app.js` 中的应用状态用于描述当前加载阶段：

```mermaid
stateDiagram-v2
    [*] --> created: 创建实例
    created --> loading: 请求 HTML 和资源
    loading --> mounted: CSS、JS 都加载完成并 mount
    mounted --> unmount: 自定义元素被移除
    loading --> unmount: 加载期间被移除
    unmount --> [*]
```

当前实现中，`source.js` 分别处理 CSS 和 JS。`CreateApp.onLoad()` 每完成一类资源就执行一次，只有 `loadCount === 2` 时才真正挂载应用。因此即使其中一类资源不存在，也会通过无资源分支补齐一次完成通知。

对应的资源完成判断位于 `src/app.js`：

```js
onLoad (htmlDom) {
  this.loadCount = this.loadCount ? this.loadCount + 1 : 1

  if (this.loadCount === 2 && this.status !== 'unmount') {
    this.source.html = htmlDom
    this.mount()
  }
}
```

### 4.3 HTML 解析

`loadHtml()` 获得微应用 HTML 后，会进行以下处理：

1. 将 `<head>` 替换为 `<micro-app-head>`。
2. 将 `<body>` 替换为 `<micro-app-body>`。
3. 将字符串转换为临时 DOM。
4. 递归提取 `<link>`、`<style>`、`<script>`。
5. 删除原始资源标签，避免浏览器直接执行或加载。
6. 将 CSS 和 JS 内容放入 `app.source` 缓存。
7. 所有资源完成后交给 `CreateApp.mount()`。

```mermaid
flowchart LR
    HTML[远程 HTML]
    Parse[字符串转 DOM]
    Head[head -> micro-app-head]
    Body[body -> micro-app-body]
    Link[link stylesheet]
    Style[style]
    Script[script]
    CSS[请求并缓存 CSS]
    JS[请求并缓存 JS]
    Mount[CreateApp.mount]

    HTML --> Parse
    Parse --> Head
    Parse --> Body
    Parse --> Link
    Parse --> Style
    Parse --> Script
    Link --> CSS
    Style --> CSS
    Script --> JS
    CSS --> Mount
    JS --> Mount
```

`src/source.js` 在沙箱上下文中请求入口 HTML，再解析并提取资源：

```js
function fetchSourceForApp (app, url) {
  return app.sandbox
    ? app.sandbox.run(fetchSource, undefined, [url])
    : fetchSource(url)
}

const htmlDom = document.createElement('div')
htmlDom.innerHTML = html
extractSourceDom(htmlDom, app)
```

提取完成后，`link`、`style`、`script` 分别进入 CSS 处理或 `app.source` 缓存，原始资源节点会被移除。

最底层的资源请求由 `src/utils.js` 提供：

```js
export function fetchSource (url) {
  return fetch(url).then((res) => res.text())
}
```

远程 CSS 和 JS 资源完成后，分别调用 `app.onLoad()`：

```js
Promise.all(fetchLinkPromise).then((res) => {
  res.forEach((code, index) => {
    const style = document.createElement('style')
    style.textContent = code
    scopedCSS(style, app.name)
    microAppHead.appendChild(style)
    linkEntries[index][1].code = code
  })

  app.onLoad(htmlDom)
})
```

JS 资源使用同样的缓存模式，内联脚本直接取 `info.code`，外部脚本才发起请求。

外部 JS 的处理逻辑与 CSS 类似：请求完成后写回 `app.source.scripts`，再调用 `app.onLoad(htmlDom)`。

## 五、DOM 挂载和脚本执行

`CreateApp.mount()` 不会直接使用原始 HTML，而是：

1. 克隆 `source.html`。
2. 将克隆节点放入 `DocumentFragment`。
3. 把 fragment 插入 `<micro-app>` 容器。
4. 启动当前应用的沙箱。
5. 依次执行缓存中的脚本。

脚本执行顺序很重要：必须先把微应用根节点放进容器，再执行 Vue、React 等框架的 mount 代码，否则微应用找不到自己的挂载节点。

```mermaid
flowchart TD
    Cached[缓存的 HTML 和 JS]
    Clone["cloneNode(true)"]
    Fragment[DocumentFragment]
    Container[插入 micro-app 容器]
    Start[Sandbox.start]
    Exec[Sandbox.execScript]
    Render[Vue/React 渲染]

    Cached --> Clone --> Fragment --> Container --> Start --> Exec --> Render
```

对应的 `src/app.js` 核心挂载代码：

```js
mount () {
  const cloneHtml = this.source.html.cloneNode(true)
  const fragment = document.createDocumentFragment()

  Array.from(cloneHtml.childNodes).forEach((node) => {
    fragment.appendChild(node)
  })

  this.container.appendChild(fragment)
  this.sandbox.start(this.name)

  this.source.scripts.forEach((info) => {
    this.sandbox.execScript(info.code)
  })

  this.status = 'mounted'
}
```

## 六、JS 沙箱

### 6.1 代理 window

`SandBox` 使用 `Proxy` 创建 `proxyWindow`：

- 微应用自己设置的变量写入 `microWindow`，不会直接污染真实 `window`。
- 读取不到的属性再回退到真实 `window`。
- `document` 使用 `src/dom.js` 提供的代理。
- `globalThis` 指向当前微应用的代理 window，避免 webpack 运行时绕过代理。
- 微应用的 `microApp` 对象用于数据通信。

```mermaid
flowchart LR
    ChildCode[微应用代码]
    ProxyWindow[proxyWindow]
    MicroWindow[microWindow]
    RawWindow[真实 window]
    MicroDocument[代理 document]
    RealDocument[真实 document]

    ChildCode --> ProxyWindow
    ProxyWindow -->|优先读取| MicroWindow
    ProxyWindow -->|未找到时回退| RawWindow
    MicroWindow -->|document| MicroDocument
    MicroDocument -->|非 createElement 操作| RealDocument
```

`src/sandbox.js` 中的 `proxyWindow` 优先读取 `microWindow`，找不到时才回退到真实 `window`：

```js
this.proxyWindow = new Proxy(this.microWindow, {
  get: (target, key) => {
    if (Reflect.has(target, key)) {
      return Reflect.get(target, key)
    }

    const rawValue = Reflect.get(window, key)
    return typeof rawValue === 'function'
      ? rawValue.bind(window)
      : rawValue
  },
})

this.microWindow.globalThis = this.proxyWindow
```

### 6.2 脚本绑定作用域

`execScript()` 使用 `new Function()` 包装脚本，并通过 `with(window)` 把微应用代码的全局查找指向 `proxyWindow`：

```js
with (window) {
  // 微应用脚本
}
```

实际执行时传入的是当前沙箱的 `proxyWindow`，因此微应用脚本中的 `window`、`self`、`document` 和 `globalThis` 都会优先落到微应用代理环境。

脚本执行的核心代码：

```js
bindScope (code) {
  return `with(window){;${code}\n}`
}

execScript (code) {
  const executor = new Function('window', 'self', this.bindScope(code))

  return this.run(() => {
    return executor.call(
      this.proxyWindow,
      this.proxyWindow,
      this.proxyWindow,
    )
  })
}
```

### 6.3 沙箱上下文栈

`SandboxManager.sandboxStack` 支持沙箱嵌套执行。执行脚本、定时器回调和事件回调时，都会把当前沙箱压入栈中；执行完成后再恢复之前的上下文。

```mermaid
sequenceDiagram
    participant Event as 定时器/事件
    participant Manager as SandboxManager
    participant Sandbox as 当前 Sandbox
    participant Code as 微应用回调

    Event->>Manager: pushSandboxContext(sandbox)
    Manager->>Sandbox: activeSandbox = sandbox
    Sandbox->>Code: 执行回调
    Code-->>Sandbox: 返回
    Sandbox->>Manager: popSandboxContext(sandbox)
    Manager->>Manager: 恢复上一个上下文
```

进入和退出环境由 `runInSandboxContext()` 统一管理：

```js
export function runInSandboxContext (sandbox, fn, ctx, args = []) {
  pushSandboxContext(sandbox)

  try {
    return fn.apply(ctx, args)
  } finally {
    popSandboxContext(sandbox)
  }
}
```

### 6.4 JS 染色与微应用环境判断

#### 6.4.1 “染色”的含义

这里的“JS 染色”不是修改 JS 源码，也不是给脚本添加可见标记，而是给当前同步执行栈附加一个运行时环境标记：

```js
SandboxManager.activeSandbox
SandboxManager.activeAppName
```

环境值的含义如下：

| 状态           | `activeSandbox`         | `activeAppName` | 含义                        |
| -------------- | ------------------------- | ----------------- | --------------------------- |
| 基座环境       | `null`                  | `''`            | 当前没有微应用上下文        |
| Vue3 微应用    | Vue3 对应的`Sandbox`    | `vue3-app`      | 当前代码属于 Vue3 微应用    |
| React17 微应用 | React17 对应的`Sandbox` | `react17-app`   | 当前代码属于 React17 微应用 |

业务侧通常使用下面的方式读取当前环境：

```js
const currentEnv = SimpleMicroApp.SandboxManager.activeAppName || 'base'
```

这个值主要用于调试、日志和判断动态资源请求来源。它本身不负责隔离 JS，真正的隔离由 `proxyWindow` 和 `with(window)` 执行作用域共同完成。

#### 6.4.2 环境标记的更新规则

`SandboxManager.sandboxStack` 是一个后进先出栈，栈顶就是当前环境：

```mermaid
flowchart TD
    Empty["sandboxStack = []<br/>activeAppName = base"]
    Push["pushSandboxContext(sandbox)"]
    Sync["syncActiveSandbox()"]
    Active["activeSandbox = 栈顶<br/>activeAppName = 栈顶.appName"]
    Run["执行当前函数"]
    Pop["popSandboxContext(sandbox)"]
    Restore["恢复上一个环境"]

    Empty --> Push --> Sync --> Active --> Run --> Pop --> Restore
    Restore --> Empty
```

进入沙箱时：

```text
sandboxStack: []
        ↓ push react17-app
sandboxStack: [react17-app]
activeAppName: react17-app
```

退出沙箱时必须恢复状态：

```text
sandboxStack: [react17-app]
        ↓ pop
sandboxStack: []
activeAppName: base
```

`runInSandboxContext()` 使用 `try/finally` 完成进入和退出，因此即使微应用代码抛出异常，也不会把微应用环境残留在全局状态中。

#### 6.4.3 同步代码的染色路径

当前有两条主要的同步代码入口：

```mermaid
flowchart LR
    Fetch["source.js<br/>fetchSourceForApp"]
    Run["sandbox.run"]
    Load["请求微应用 HTML/CSS/JS"]
    Mount["app.js<br/>mount"]
    Exec["sandbox.execScript"]
    Context["runInSandboxContext"]
    Child["微应用代码"]

    Fetch --> Run --> Load
    Mount --> Exec --> Context --> Child
```

具体过程是：

1. `source.js` 请求微应用资源时，通过 `app.sandbox.run(fetchSource)` 进入微应用上下文。
2. `app.js` 执行微应用脚本时，通过 `sandbox.execScript()` 再进入微应用上下文。
3. `runInSandboxContext()` 将当前 `Sandbox` 压栈，并同步 `activeAppName`。
4. 函数执行完成后出栈，恢复基座或上一个微应用环境。

#### 6.4.4 异步回调的环境继承

异步任务真正执行时，原来的同步调用栈已经结束，不能依赖 JS 原生调用栈判断环境。因此 `sandbox.js` 在微应用的代理 window 上包装了定时器、事件和动画 API。

注册阶段记录当前微应用的 `sandbox`，回调执行阶段重新调用 `runInSandboxContext()`：

```mermaid
sequenceDiagram
    participant Child as 微应用代码
    participant Effect as effect 包装层
    participant Browser as 浏览器事件循环
    participant Manager as SandboxManager
    participant Callback as 微应用回调

    Child->>Effect: window.setTimeout(fn)
    Effect->>Effect: 保存 sandbox 和回调关系
    Browser-->>Effect: 定时器到期
    Effect->>Manager: pushSandboxContext(sandbox)
    Manager->>Callback: 执行 fn
    Callback-->>Manager: 返回
    Manager->>Manager: popSandboxContext(sandbox)
```

目前被包装的 API 包括：

- `addEventListener` / `removeEventListener`
- `setTimeout` / `clearTimeout`
- `setInterval` / `clearInterval`
- `requestAnimationFrame` / `cancelAnimationFrame`
- `queueMicrotask`

这样，微应用的 `resize`、滚动、定时器等回调执行期间，`activeAppName` 仍然能正确指向对应微应用。

定时器回调会在执行前重新进入所属沙箱：

```js
microWindow.setTimeout = function (fn, delay, ...args) {
  const timeoutId = rawSetTimeout.call(window, () => {
    if (typeof fn === 'function') {
      return runInSandboxContext(sandbox, fn, window, args)
    }
  }, delay)

  timeoutIds.add(timeoutId)
  return timeoutId
}
```

#### 6.4.5 嵌套环境判断

使用栈而不是单个全局变量，是为了支持嵌套执行：

```text
基座代码
  └─ react17-app 回调
       └─ vue3-app 回调
```

执行过程：

```text
[]
  -> [react17-app]          activeAppName = react17-app
  -> [react17-app, vue3-app] activeAppName = vue3-app
  -> [react17-app]          activeAppName = react17-app
  -> []                     activeAppName = base
```

判断规则始终是读取栈顶，而不是遍历所有微应用：

```js
const stack = SandboxManager.sandboxStack
const currentSandbox = stack[stack.length - 1]
```

#### 6.4.6 基座环境逃逸

基座代码可能在某个微应用回调的调用链中执行。此时如果基座发起动态脚本请求，可能错误地继承当前微应用环境。`runWithoutSandboxContext()` 用于显式声明：这一段逻辑属于基座。

它的处理方式是：

1. 复制当前沙箱栈。
2. 临时清空栈，将环境恢复为 `base`。
3. 执行基座函数。
4. 使用 `finally` 恢复原来的栈。

```mermaid
sequenceDiagram
    participant Base as 基座逻辑
    participant Manager as SandboxManager
    participant Script as 动态基座脚本

    Base->>Manager: runWithoutSandboxContext(fn)
    Manager->>Manager: 保存原 sandboxStack
    Manager->>Manager: 清空 stack，activeAppName = base
    Manager->>Script: 执行 fn
    Script-->>Manager: 返回
    Manager->>Manager: 恢复原 sandboxStack
```

需要注意，`runWithoutSandboxContext()` 是“环境标记逃逸”，不是完整的安全隔离绕过。它只暂时清空上下文栈，不会销毁 `proxyWindow`，也不会撤销已经安装的沙箱 API 包装。

主应用中的验证场景可以简化为：

```js
const requestEnv = SimpleMicroApp.SandboxManager.activeAppName || 'base'
loadBaseDynamicScript('基座脚本', requestEnv)
```

如果这段逻辑位于微应用回调链中，`requestEnv` 可能被标记为微应用名称；使用 `runWithoutSandboxContext()` 后，传入动态脚本的环境值应为 `base`。

基座环境逃逸的核心代码：

```js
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
```

#### 6.4.7 环境判断的边界

环境标记只能代表“当前受框架管理的执行上下文”，不能覆盖所有浏览器执行场景：

- `activeAppName` 为空只能说明当前没有上下文，不代表代码一定来自基座。
- 通过真实 `window`、原生异步 API 或未代理的 Promise 链执行的代码，可能无法自动继承环境。
- 动态 `<script>` 由浏览器加载和执行时，可能已经脱离原始同步调用栈，因此应在发起请求处记录环境。
- `runWithoutSandboxContext()` 需要由框架或基座明确调用，不能自动推断一段代码是否属于基座。

因此环境判断的推荐原则是：

```text
执行时使用上下文栈
异步时使用沙箱包装回调
动态资源在请求点记录环境
基座逻辑通过 runWithoutSandboxContext 显式声明
```

### 6.5 沙箱停止与清理

微应用卸载时调用 `sandbox.stop()`，停止当前沙箱并清理运行期间留下的环境数据：

1. 将 `active` 设置为 `false`。
2. 删除动态 chunk 注册到真实 `window` 的 webpack 运行时变量。
3. 清空微应用通过代理 window 注入的变量。
4. 移除没有主动解绑的事件监听器。
5. 清除未完成的定时器、定时任务和动画帧。
6. 清空微应用的数据监听器。

```mermaid
flowchart TD
    Unmount["CreateApp.unmount"]
    Stop["Sandbox.stop"]
    Active["active = false"]
    Runtime["清理 webpack 运行时变量"]
    Globals["清理 microWindow 注入变量"]
    Events["清理事件、定时器和动画帧"]
    Data["清理微应用数据监听"]
    Done["沙箱环境释放"]

    Unmount --> Stop
    Stop --> Active
    Stop --> Runtime
    Stop --> Globals
    Stop --> Events
    Stop --> Data
    Active --> Done
    Runtime --> Done
    Globals --> Done
    Events --> Done
    Data --> Done
```

如果卸载发生在普通生命周期调用中，当前上下文会在外层 `runInSandboxContext()` 的 `finally` 中退出，随后 `SandboxManager` 回到基座状态：

```js
SandboxManager.activeSandbox === null
SandboxManager.activeAppName === ''
```

`Sandbox.stop()` 的核心清理逻辑：

```js
stop () {
  if (this.active) {
    this.active = false
    this.escapedGlobalKeys.forEach(key => {
      Reflect.deleteProperty(window, key)
    })
    this.injectedKeys.forEach(key => {
      Reflect.deleteProperty(this.microWindow, key)
    })
    this.releaseEffect()
    this.microWindow.microApp.clearDataListener()
  }
}
```

## 七、样式隔离

当前样式隔离有两条入口：

### 7.1 静态样式

HTML 中的 `<style>` 和远程 `<link rel="stylesheet">` 会在 `source.js` 中进入 `scopedCSS()`：

```text
.actions button { ... }
```

转换为：

```css
micro-app[name=vue3-app] .actions button { ... }
```

静态样式在 `src/source.js` 中直接交给 `scopedCSS()`：

```js
} else if (dom instanceof HTMLStyleElement) {
  scopedCSS(dom, app.name)
}
```

### 7.2 style-loader 动态样式

Vue3、React 等开发构建通常使用 `style-loader`。它不会把 CSS 直接放进 HTML，而是在 JS 执行期间动态创建 `<style>`：

```mermaid
sequenceDiagram
    participant Child as 微应用 JS
    participant Dom as dom.js
    participant CSS as scoped-css.js
    participant Style as 动态 style

    Child->>Dom: document.createElement('style')
    Dom->>CSS: scopedCSS(style, appName)
    CSS->>Style: 注册内容变化监听
    Child->>Style: 写入 CSS 文本
    CSS->>Style: 读取 cssRules 并增加前缀
```

`src/scoped-css.js` 使用临时 `templateStyle` 让浏览器先解析 CSS，再遍历 `CSSRuleList` 修改选择器。目前重点处理：

- 普通样式规则。
- `@media` 规则。
- `@supports` 规则。
- `html`、`body`、`:root` 和 `*` 等顶层选择器。

动态样式由 `src/dom.js` 捕获：

```js
export function createMicroDocument (onStyleCreated) {
  const rawDocument = window.document

  return new Proxy(rawDocument, {
    get (target, key) {
      if (key === 'createElement') {
        return function createElement (tagName, ...args) {
          const element = target.createElement(tagName, ...args)

          if (
            typeof tagName === 'string' &&
            tagName.toLowerCase() === 'style'
          ) {
            onStyleCreated?.(element)
          }

          return element
        }
      }

      const value = Reflect.get(target, key, target)
      return typeof value === 'function'
        ? value.bind(target)
        : value
    },
  })
}
```

空的动态 `<style>` 会先注册内容变化监听：

```js
const observer = new MutationObserver(() => {
  observer.disconnect()
  styleElement.textContent = scopedRule(
    Array.from(styleElement.sheet?.cssRules ?? []),
    prefix,
  )
})

observer.observe(styleElement, { childList: true })
```

CSS 规则改写的核心是递归处理普通规则、`@media` 和 `@supports`：

```js
function scopedRule (rules, prefix) {
  let result = ''

  for (const rule of rules) {
    switch (rule.type) {
      case 1:
        result += scopedStyleRule(rule, prefix)
        break
      case 4:
        result += scopedPackRule(rule, prefix, 'media')
        break
      case 12:
        result += scopedPackRule(rule, prefix, 'supports')
        break
      default:
        result += rule.cssText
    }
  }

  return result
}
```

样式隔离的边界是“子应用样式不影响基座”。基座的全局样式仍可能影响子应用，因为当前实现没有使用 Shadow DOM 或 iframe。

## 八、数据通信

### 8.1 基座向微应用发送数据

基座调用：

```js
microAppElement.setAttribute('data', {
  name: '来自基座的数据',
})
```

`src/index.js` 重写了 `Element.prototype.setAttribute()`。当目标是 `<micro-app>` 且属性名为 `data` 时，不再把对象转换成 `[object Object]`，而是交给 `EventCenterForBaseApp` 发布。

微应用通过以下方法接收：

```js
window.microApp.addDataListener(callback)
window.microApp.removeDataListener(callback)
```

### 8.2 微应用向基座发送数据

微应用调用：

```js
window.microApp.dispatch({
  framework: 'vue',
})
```

`EventCenterForMicroApp.dispatch()` 会找到当前应用的 `<micro-app>` 容器，并派发 `datachange` 自定义事件。基座监听这个事件即可获取数据。

```mermaid
sequenceDiagram
    participant Base as 基座
    participant Element as micro-app 元素
    participant Center as EventCenter
    participant Child as 微应用

    Base->>Element: setAttribute('data', object)
    Element->>Center: setData(appName, data)
    Center->>Child: addDataListener callback

    Child->>Center: microApp.dispatch(data)
    Center->>Element: dispatch CustomEvent('datachange')
    Element-->>Base: event.detail.data
```

通信方向保持为：

```text
基座 -> 指定微应用
微应用 -> 基座
微应用之间不直接通信，由基座负责中转
```

`src/data.js` 内部使用 `Map + Set` 实现发布订阅：

```js
class EventCenter {
  eventList = new Map()

  on (name, callback) {
    let eventInfo = this.eventList.get(name)
    if (!eventInfo) {
      eventInfo = {
        data: undefined,
        hasData: false,
        callbacks: new Set(),
      }
      this.eventList.set(name, eventInfo)
    }

    eventInfo.callbacks.add(callback)
    if (eventInfo.hasData) callback(eventInfo.data)
  }

  dispatch (name, data) {
    const eventInfo = this.eventList.get(name)
    if (!eventInfo || eventInfo.data === data) return

    eventInfo.data = data
    eventInfo.hasData = true
    eventInfo.callbacks.forEach(callback => callback(data))
  }
}
```

基座和微应用通过格式化后的事件名隔离通信通道：

```js
function formatEventName (appName, fromBaseApp) {
  return fromBaseApp
    ? `__from_base_app_${appName}__`
    : `__from_micro_app_${appName}__`
}
```

## 九、卸载流程

当 `<micro-app>` 从 DOM 中移除时，浏览器触发 `disconnectedCallback()`：

```mermaid
sequenceDiagram
    participant Base as 基座
    participant Element as micro-app
    participant App as CreateApp
    participant Sandbox as Sandbox
    participant Data as EventCenter

    Base->>Element: 移除节点
    Element->>App: disconnectedCallback()
    App->>App: status = unmount
    App->>App: container = null
    App->>Sandbox: stop()
    Sandbox->>Sandbox: 清理变量、定时器、事件
    Sandbox->>Data: 清除微应用数据监听
    App->>App: destory=true 时删除实例缓存
```

当前实现的 `destory` 拼写与 DOM 属性保持一致。如果希望完全销毁缓存，需要在元素上使用：

```html
<micro-app name="vue3-app" url="http://localhost:3004/" destory></micro-app>
```

卸载入口和实例清理代码：

```js
// src/element.js
disconnectedCallback () {
  const app = appInstanceMap.get(this.name)
  app.unmount(this.hasAttribute('destory'))
}

// src/app.js
unmount (destory) {
  this.status = 'unmount'
  this.container = null
  this.sandbox.stop()

  if (destory) {
    appInstanceMap.delete(this.name)
  }
}
```

## 十、完整架构图

```mermaid
flowchart TB
    Host[基座应用]
    Start[SimpleMicroApp.start]
    Custom["micro-app 自定义元素"]
    Instance[CreateApp]
    Load[loadHtml]
    Parse[HTML 解析与资源提取]
    CSS[scopedCSS 样式隔离]
    DOM[挂载微应用 DOM]
    Sandbox[Sandbox 代理 window]
    Script[execScript]
    Child[Vue/React 微应用]
    Data[EventCenter 数据通信]
    Unmount[unmount / stop]

    Host --> Start --> Custom
    Custom --> Instance
    Instance --> Load --> Parse
    Parse --> CSS
    Parse --> DOM
    DOM --> Sandbox --> Script --> Child
    Host <--> Data <--> Child
    Custom --> Unmount
    Unmount --> Sandbox
```

## 十一、当前实现的边界

这个项目定位是教学型简化实现，使用时需要注意：

- 样式隔离依赖 CSS 规则改写，不等同于 Shadow DOM 隔离。
- 基座全局 CSS 仍可能影响微应用。
- `fetch`、DOM、Promise 等浏览器能力没有全部代理，复杂微应用可能出现沙箱逃逸。
- 应用缓存和样式清理仍比较基础，生产环境需要补充资源生命周期管理。
- 同名 `micro-app` 实例会共享 `appInstanceMap` 的键，应保证 `name` 唯一。
- 远程微应用服务必须允许跨域访问。

## 十二、阅读源码建议顺序

建议按照下面的顺序阅读：

1. `src/index.js`：了解公共入口和基座数据入口。
2. `src/element.js`：了解自定义元素生命周期。
3. `src/app.js`：了解单个微应用实例如何加载、挂载和卸载。
4. `src/source.js`：了解 HTML、CSS、JS 的提取和缓存。
5. `src/sandbox.js`：了解代理 window、作用域绑定和异步上下文。
6. `src/dom.js` 与 `src/scoped-css.js`：了解动态样式和 CSS 规则改写。
7. `src/data.js`：了解基座和微应用之间的数据流。

## 十三、源码索引

前面的各个流程节点已经就地给出了对应核心代码。需要从源码回看时，可以按下面的顺序阅读：

| 阅读目标 | 文件 | 入口方法 |
| --- | --- | --- |
| 注册微应用 | `src/index.js`、`src/element.js` | `start()`、`defineElement()`、`connectedCallback()` |
| 创建和挂载实例 | `src/app.js` | `CreateApp`、`onLoad()`、`mount()` |
| 请求和解析 HTML | `src/source.js`、`src/utils.js` | `loadHtml()`、`fetchSource()` |
| JS 环境染色 | `src/sandbox.js` | `runInSandboxContext()`、`syncActiveSandbox()` |
| 基座环境逃逸 | `src/sandbox.js` | `runWithoutSandboxContext()` |
| 代理 window 执行 | `src/sandbox.js` | `proxyWindow`、`execScript()` |
| 动态 CSS 隔离 | `src/dom.js`、`src/scoped-css.js` | `createMicroDocument()`、`scopedCSS()` |
| 数据通信 | `src/index.js`、`src/data.js` | `setAttribute()`、`dispatch()` |
| 应用卸载 | `src/element.js`、`src/app.js` | `disconnectedCallback()`、`unmount()` |

建议先阅读第 3 至第 9 章的流程和代码，再使用本节索引定位完整实现。
